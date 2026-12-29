import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'manifest.webmanifest'), 'utf8'));

const scriptMatches = html.match(/<script>([\s\S]*?)<\/script>/g);
assert.ok(scriptMatches && scriptMatches.length === 1, 'Expected exactly one inline <script> block');
const rawCode = scriptMatches[0].replace(/^<script>|<\/script>$/g, '');

// Check syntax of raw inline script and sw.js via vm.Script compilation
new vm.Script(rawCode, { filename: 'index.html (inline)' });
new vm.Script(sw, { filename: 'sw.js' });

// Inject test exports before the closing })(); in memory only
const closeIdx = rawCode.lastIndexOf('})();');
assert.ok(closeIdx > 0, 'Expected closing IIFE })(); in index.html');
const hookSnippet = `
globalThis.__Q = {
  APP_VER,
  esc,
  sanitizeId,
  sanitizeKey,
  validSpaceCode,
  normalizeOptions,
  normalizeQuestion,
  parsePlainText,
  sanitizeBankForMerge,
  mergeRemote,
  buildStatePayload,
  renderStemWithHl,
  decodeEnt,
  defaultDB,
  getDB: function () { return DB; },
  setDB: function (next) { DB = next; }
};
`;
const instrumented = rawCode.slice(0, closeIdx) + hookSnippet + rawCode.slice(closeIdx);

const lsStore = new Map();
const noop = () => {};
const fakeEl = () => ({
  innerHTML: '',
  textContent: '',
  value: '',
  style: { setProperty: noop },
  dataset: {},
  classList: { add: noop, remove: noop, toggle: noop, contains: () => false },
  setAttribute: noop,
  getAttribute: () => null,
  addEventListener: noop,
  removeEventListener: noop,
  querySelector: () => null,
  querySelectorAll: () => [],
  focus: noop,
  setSelectionRange: noop,
  closest: () => null,
  appendChild: noop,
  remove: noop,
  contains: () => false,
  getBoundingClientRect: () => ({ top: 0, left: 0, right: 0, bottom: 0, width: 0, height: 0 })
});

const sandbox = {
  console,
  setTimeout: () => 0,
  clearTimeout: noop,
  setInterval: () => 0,
  clearInterval: noop,
  Promise,
  Date,
  Math,
  JSON,
  Array,
  Object,
  String,
  Number,
  Boolean,
  RegExp,
  Map,
  Set,
  Error,
  encodeURIComponent,
  decodeURIComponent,
  parseInt,
  parseFloat,
  isNaN,
  location: { protocol: 'file:', href: 'file:///index.html', reload: noop },
  navigator: { userAgent: 'NodeTest', onLine: false },
  document: {
    hidden: false,
    documentElement: { dataset: {}, style: { setProperty: noop } },
    body: fakeEl(),
    getElementById: () => fakeEl(),
    querySelector: (sel) => (String(sel).includes('modal-mask') || String(sel).includes('sheet-mask') ? null : fakeEl()),
    querySelectorAll: () => [],
    createElement: () => fakeEl(),
    addEventListener: noop
  },
  window: {
    matchMedia: () => ({ matches: false, addEventListener: noop, addListener: noop }),
    addEventListener: noop,
    removeEventListener: noop,
    scrollTo: noop,
    innerWidth: 1024,
    innerHeight: 768
  },
  localStorage: {
    getItem: (k) => (lsStore.has(k) ? lsStore.get(k) : null),
    setItem: (k, v) => lsStore.set(k, String(v)),
    removeItem: (k) => lsStore.delete(k)
  },
  sessionStorage: {
    getItem: () => null,
    setItem: noop,
    removeItem: noop
  },
  fetch: () => Promise.reject(new Error('network disabled in unit test'))
};
sandbox.globalThis = sandbox;
sandbox.window.localStorage = sandbox.localStorage;
sandbox.window.sessionStorage = sandbox.sessionStorage;

vm.runInNewContext(instrumented, sandbox, { filename: 'index.html (test)' });
const Q = sandbox.__Q;
assert.ok(Q, 'Test exports hook should be initialized');

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log(`PASS: ${name}`);
}

// 1. Version, SW, and manifest consistency
test('version consistency (index.html APP_VER === v3.1.0, sw.js CACHE matches)', () => {
  assert.equal(Q.APP_VER, 'v3.1.0');
  assert.match(sw, /const CACHE = 'quiz-practice-v3\.1\.0';/);
});

test('sw.js attaches event.waitUntil(netPromise) synchronously and bypasses ?t=', () => {
  assert.match(sw, /url\.searchParams\.has\('t'\)/);
  assert.match(sw, /event\.waitUntil\(netPromise\);/);
  const timerIdx = sw.indexOf('setTimeout(');
  const waitUntilIdx = sw.indexOf('event.waitUntil(netPromise);');
  assert.ok(waitUntilIdx > 0 && timerIdx > waitUntilIdx, 'waitUntil(netPromise) must be called before setTimeout');
});

test('manifest.webmanifest settings', () => {
  assert.equal(manifest.theme_color, '#F2F2F7');
  assert.equal(manifest.id, './');
  assert.equal(manifest.orientation, undefined, 'portrait-primary orientation lock should be removed');
});

// 2. Parser tests
test('normalizeOptions preserves GDP/AI/DNA/CPI/HTTP/B站 inside option text', () => {
  const opts = Q.normalizeOptions('A. GDP增速达到5% B. AI赋能制造业 C. DNA双螺旋结构 D. CPI与HTTP及B站生态');
  assert.equal(opts.length, 4);
  assert.deepEqual(Array.from(opts.map((o) => o.key)), ['A', 'B', 'C', 'D']);
  assert.match(opts[0].text, /GDP/);
  assert.match(opts[1].text, /AI/);
  assert.match(opts[2].text, /DNA/);
  assert.match(opts[3].text, /CPI与HTTP及B站生态/);
});

test('normalizeOptions sanitizes crafted option keys', () => {
  const opts = Q.normalizeOptions([{ key: 'a"><script>', text: '示例' }]);
  assert.equal(opts.length, 1);
  assert.equal(opts[0].key, 'ASCRIPT');
});

test('normalizeQuestion distinguishes 多选一 vs 多选 / multiple', () => {
  const q1 = Q.normalizeQuestion({
    type: '多选一',
    stem: '请选择正确一项',
    options: [{ key: 'A', text: '甲' }, { key: 'B', text: '乙' }],
    answer: ['A']
  });
  assert.equal(q1.type, 'single');

  const q2 = Q.normalizeQuestion({
    type: '多选',
    stem: '请选择多项',
    options: [{ key: 'A', text: '甲' }, { key: 'B', text: '乙' }, { key: 'C', text: '丙' }],
    answer: ['A', 'B']
  });
  assert.equal(q2.type, 'multiple');

  const q3 = Q.normalizeQuestion({
    type: 'multiple',
    stem: 'Multiple choice',
    options: [{ key: 'A', text: '1' }, { key: 'B', text: '2' }],
    answer: ['A']
  });
  assert.equal(q3.type, 'multiple');
});

test('parsePlainText does not split numbered analysis lines and handles 4-digit numbers', () => {
  const txt = [
    '1001. 关于行政处罚，下列说法正确的是：',
    'A. 警告属于行政处罚',
    'B. 记过属于行政处罚',
    '答案：A',
    '解析：',
    '1. 警告属于行政处罚。',
    '2. 记过属于行政处分。',
    '',
    '1002. 宪法规定一切权力属于：',
    'A. 人民',
    'B. 公民',
    '答案：A'
  ].join('\n');
  const qs = Q.parsePlainText(txt);
  assert.equal(qs.length, 2);
  assert.match(qs[0].analysis, /1\. 警告/);
  assert.match(qs[0].analysis, /2\. 记过/);
  assert.equal(qs[1].answer[0], 'A');
});

test('decodeEnt decodes hex/decimal entities and renderStemWithHl runs cleanly', () => {
  assert.equal(Q.decodeEnt('&#x4E2D;&#22269;&amp;A'), '中国&A');
  const out = Q.renderStemWithHl('<b>GDP</b>增长最快的是GDP', ['GDP', 'GDP增']);
  assert.equal(out, '&lt;b&gt;<mark class="stem-hl">GDP</mark>&lt;/b&gt;增长最快的是<mark class="stem-hl">GDP</mark>');
});

// 3. XSS escaping & sanitization
test('esc / sanitizeId / sanitizeKey / sanitizeBankForMerge', () => {
  assert.equal(Q.esc(`<script>"'&`), '&lt;script&gt;&quot;&#39;&amp;');
  assert.equal(Q.sanitizeId(`b1" onclick='x'<>\x01`), 'b1 onclick=x');
  assert.equal(Q.sanitizeKey(`a"<>'\``), 'A');
  const cleaned = Q.sanitizeBankForMerge({
    id: 'b<1>"',
    folderId: 'f<1>',
    name: 'Test',
    updatedAt: 100,
    questions: [{ id: 'q"1', stem: 's', options: [{ key: 'a<1>', text: 't' }], answer: ['A'] }]
  });
  assert.equal(cleaned.id, 'b1');
  assert.equal(cleaned.folderId, 'f1');
  assert.equal(cleaned.questions[0].id, 'q1');
  assert.equal(cleaned.questions[0].options[0].key, 'A1');
});

// 4. Tombstone merge semantics
test('mergeRemote honors resetBankAt, deletedProgress, deletedFavs, deletedNotes, wipedAt, deleted', () => {
  const db = Q.defaultDB();
  db.banks = [{ id: 'b1', name: 'Bank 1', updatedAt: 1000, questions: [] }];
  db.progress = { 'b1|q1': { status: 'ok', lastAns: 'A', count: 1, okCount: 1, t: 900 } };
  db.sessions = { b1: { bankId: 'b1', updatedAt: 900, ids: ['q1'], idx: 0 } };
  db.deletedProgress = { 'b1|q2': 1500 };
  db.deletedFavs = { 'b1|q1': 1500 };
  db.deletedNotes = { 'b1|q1': 1500 };
  db.resetBankAt = { b1: 1000 };
  db.deleted = { bOld: 2000 };
  Q.setDB(db);

  Q.mergeRemote({
    banks: [
      { id: 'bOld', name: 'Old', updatedAt: 1999, questions: [] },
      { id: 'bNew', name: 'New', updatedAt: 2500, questions: [] }
    ],
    progress: {
      'b1|q1': { status: 'ok', lastAns: 'A', count: 2, okCount: 2, t: 1000 }, // blocked by resetBankAt=1000
      'b1|q2': { status: 'no', lastAns: 'B', count: 1, okCount: 0, t: 1400 }, // blocked by deletedProgress=1500
      'b1|q3': { status: 'ok', lastAns: 'C', count: 1, okCount: 1, t: 1600 }  // newer -> kept
    },
    favs: {
      'b1|q1': { on: true, t: 1400 }, // blocked by deletedFavs=1500
      'b1|q3': { on: true, t: 1600 }
    },
    notes: {
      'b1|q1': { text: 'old note', t: 1400 }, // blocked by deletedNotes=1500
      'b1|q3': { text: 'new note', t: 1600 }
    },
    sessions: {
      b1: { bankId: 'b1', updatedAt: 999, ids: ['q1'], idx: 0 } // blocked by resetBankAt=1000
    }
  });

  const cur = Q.getDB();
  assert.equal(cur.banks.some((b) => b.id === 'bOld'), false, 'deleted bank must not resurrect');
  assert.equal(cur.banks.some((b) => b.id === 'bNew'), true);
  assert.equal(cur.progress['b1|q1'], undefined, 'old progress blocked by resetBankAt');
  assert.equal(cur.progress['b1|q2'], undefined, 'deleted progress must not resurrect');
  assert.equal(cur.progress['b1|q3'].status, 'ok');
  assert.equal(cur.favs['b1|q1'], undefined, 'deleted fav must not resurrect');
  assert.equal(cur.favs['b1|q3'].on, true);
  assert.equal(cur.notes['b1|q1'], undefined, 'deleted note must not resurrect');
  assert.equal(cur.notes['b1|q3'].text, 'new note');
  assert.equal(cur.sessions['b1'], undefined, 'old session blocked by resetBankAt');

  // Now verify wipedAt blocks older records across collections
  Q.mergeRemote({
    wipedAt: 3000,
    banks: [{ id: 'bAfter', name: 'After', updatedAt: 3500, questions: [] }]
  });
  const wiped = Q.getDB();
  assert.equal(wiped.banks.some((b) => b.id === 'b1'), false);
  assert.equal(wiped.banks.some((b) => b.id === 'bNew'), false);
  assert.equal(wiped.banks.some((b) => b.id === 'bAfter'), true);
  assert.equal(Object.keys(wiped.progress).length, 0);
  assert.equal(Object.keys(wiped.favs).length, 0);
  assert.equal(Object.keys(wiped.notes).length, 0);
});

// 5. Split-row payload builder
test('buildStatePayload includes tombstone fields and excludes banks', () => {
  Q.setDB(Q.defaultDB());
  const payload = Q.buildStatePayload(123456);
  assert.equal(payload.v, 3);
  assert.equal(payload.at, 123456);
  assert.equal('banks' in payload, false, 'banks must be split into bank:<id> rows');
  for (const k of ['folders', 'wrong', 'progress', 'sessions', 'deletedSessions', 'deletedProgress', 'deletedFavs', 'deletedNotes', 'resetBankAt', 'wipedAt', 'favs', 'notes', 'daily', 'deleted', 'deletedFolders', 'history']) {
    assert.ok(k in payload, `missing key ${k} in state payload`);
  }
});

// 6. Space code validation
test('validSpaceCode enforces /^[A-Za-z0-9_-]{6,64}$/', () => {
  assert.equal(Q.validSpaceCode('demo_space-01'), true);
  assert.equal(Q.validSpaceCode('Ab12_-'), true);
  assert.equal(Q.validSpaceCode('short'), false);
  assert.equal(Q.validSpaceCode('a'.repeat(65)), false);
  assert.equal(Q.validSpaceCode('bad space'), false);
  assert.equal(Q.validSpaceCode('bad;DROP'), false);
  assert.equal(Q.validSpaceCode('中文空间码123'), false);
});

// 7. Boot / lifecycle / interaction invariants
test('index.html contains boot hydration gate, unload flush, IME guard, modifier guard, pointerId', () => {
  assert.match(html, /hydrateFromIDB\(\)\.then\(/);
  assert.match(html, /window\.addEventListener\('pagehide', flushOnUnload\)/);
  assert.match(html, /window\.addEventListener\('beforeunload', flushOnUnload\)/);
  assert.match(html, /compositionstart/);
  assert.match(html, /compositionend/);
  assert.match(html, /e\.ctrlKey \|\| e\.metaKey \|\| e\.altKey/);
  assert.match(html, /lpPointerId/);
  assert.match(html, /opPointerId/);
});

console.log(`\nAll ${passed} checks passed.`);
