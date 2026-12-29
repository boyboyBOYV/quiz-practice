# 答题 · 题库练习

<p align="left"><img src="icon-192.png" width="88" alt="App 图标"></p>


一个**单文件**的开源刷题应用：把自己的 PDF / Word 试题导进来，就能像 App 一样在 **iPhone 和 Windows** 上练习，两端数据通过云端互通。

纯前端、零后端依赖：所有代码都在 `index.html` 里，题库与进度优先存储在本地 IndexedDB（兼容 `localStorage` 回退），可选启用云同步（Supabase `quiz_docs` 分行存储）。

![桌面端](screenshots/desktop.png)

## 功能

- **导入自己的题**：`.pdf` / `.docx` / `.txt` / `.json` 直接解析；或把 AI 提示词发给任意大模型，让它把题目整理成标准 JSON 再粘贴回来（最稳）。
- **每题库独立进度**：同时刷多个题库互不覆盖，切走或关掉页面都会记住每个题库停在第几题、已作答/排除/高亮/用时；并随云同步按题库时间戳独立合并。
- **错题档案（双状态保留）**：只要实际作答做错（跳过/留空不误记），立即记入对应题库的错题档案，记录累计错题次数、上次误选答案与出错时间；连续答对指定次数（默认 2 次，设置可选 1/2/3 次或仅手动移出）自动从「待攻克」归档到「历史已攻克」，永久保留历史记录。
- **按题库错题明细**：题库详情页和「错题」Tab 都可查看错题明细，支持按高频错题/最近出错排序重刷、手动移入/移出、导出全部/本库/单题到 `cuoti` 错题本。
- **练习 / 考试 / 背题三种模式**：支持按范围筛选（全部 / 未做 / 错题 / 收藏）、顺序 / 乱序 / 倒序；考试可设 10 / 30 / 60 分钟限时。
- **收藏夹与个人笔记**：星标收藏跨轮次保留，解析下方可记录自己的错因或口诀笔记。
- **学习统计看板**：首页展示今日刷题数、连续打卡天数、总正确率与待攻克错题数；题库列表与详情展示做题进度条与掌握率。
- **长按选项排除 & iOS 防误触**：长按（或桌面端右键）划掉选项排除，屏蔽系统长按选字弹窗。
- **5 秒撤销 & 无损备份**：删除题库/文件夹/题目/错题记录或重置进度支持 5 秒撤销；「导出全部题库」为 v4 完整备份，包含各库进度、错题档案、收藏、笔记、打卡统计与历史记录。
- **答题卡**：手机端点顶部「答题卡」按钮从底部抽屉唤出（像粉笔那样），桌面端常驻在右侧栏；可一键跳题、标记待回看。
- **长按题库删除**（桌面端也可右键）。
- **双端云同步**：手机和电脑填同一个「空间码」即可互通；不填就纯本地。
- **响应式**：手机上就是原生 App 的样子；桌面端自动切换为侧边栏 + 双栏布局，支持 `←` `→` 翻题、数字键选选项、回车确认作答。

<p align="center">
  <img src="screenshots/mobile.png" width="300" alt="手机端">
</p>

## 在线使用

直接打开 GitHub Pages 站点即可（就是本仓库的 `index.html`）。想装成 App：

- **iPhone / iPad**：Safari 打开 → 分享 → 添加到主屏幕。
- **Windows**：Edge / Chrome 打开 → 地址栏右侧「安装」图标，或菜单 → 应用 → 安装此站点。

## 导入题库

### 方式一：直接传文件

「导入」→ 选择文件，支持 PDF（需有文字层）、`.docx`、`.txt`、`.json`。扫描件请先 OCR。

### 方式二：让 AI 整理（推荐，最稳）

「导入」页有一键复制的提示词，发给任意 AI，附上你的题目文本，它会返回这样的 JSON：

```json
{
  "name": "2026 国考行测 · 判断推理",
  "questions": [
    {
      "type": "single",
      "stem": "题干文字",
      "options": [
        { "key": "A", "text": "选项内容" },
        { "key": "B", "text": "选项内容" }
      ],
      "answer": ["B"],
      "analysis": "解析，没有就写空字符串"
    }
  ]
}
```

规则：`type` 只能是 `single` / `multiple` / `judge` / `fill`；`answer` 一律是数组；判断题写成 A 正确、B 错误；填空题不写 `options`，多个可接受答案用 `|` 分隔。

### 方式三：纯文本

也可以直接粘贴这种格式，程序会自动切题：

```
1. 题干
A. 选项　B. 选项　C. 选项　D. 选项
答案：A
解析：……
```

## 云同步（可选）

v3.1.0 起**默认关闭云同步**以保护隐私，并采用 `public.quiz_docs` **分行增量同步**（`doc_id = 'state'` 保存文件夹/错题/进度/收藏/笔记/打卡/墓碑，`doc_id = 'bank:<id>'` 按题库独立存储与墓碑删除）：

- 仅允许符合 `/^[A-Za-z0-9_-]{6,64}$/` 的空间码；手机和电脑填入同一个空间码即可互通。
- 仅推送有变动的文档（`dirtyState` / `dirtyBanks`），主题/字号/震动等本地偏好不触发云端推送。
- 删除题库、重置进度、清空数据、取消收藏、删除笔记均带墓碑时间戳（90 天清理），避免旧设备回写复活。
- 启动时先完成 IndexedDB 水合后再进行示例初始化与自动同步，并在页面 `pagehide`/`beforeunload` 时刷新当前题时与本地状态。

> 安全提示：如需完全私有部署，建议自建 Supabase 项目：
> 1. 新建表 `public.quiz_docs (space text, doc_id text, payload jsonb, updated_at bigint)`，复合主键 `(space, doc_id)`，索引 `(space, updated_at)`。
> 2. 启用 RLS 并校验请求头 `x-space-code`（生产环境可进一步接入 Auth JWT）。
> 3. 在 `index.html` 的 `CLOUD` 对象中配置你的 `url` 和 `key`（请勿硬编码或提交私人空间码）。

## 自己部署

```bash
git clone https://github.com/<you>/<repo>.git
cd <repo>
# 直接把 index.html 丢到任意静态托管即可：GitHub Pages / Vercel / Netlify / 自己服务器
```

GitHub Pages：仓库 Settings → Pages → Source 选 `Deploy from a branch` → `main` / `root`。

## 目录

```
index.html                   # 全部代码（HTML + CSS + 原生 JS，v3.1.0）
sw.js                        # 离线缓存 Service Worker（联网优先 HTML）
manifest.webmanifest         # PWA 配置
tests/test_quiz_practice.mjs # 解析器 / XSS / 墓碑合并 / 分行同步 / SW 单元测试
.github/workflows/ci.yml     # GitHub Actions 语法检查与测试工作流
icon-192.png / icon-512.png / apple-touch-icon.png / favicon.ico
screenshots/
```

## 验证与测试

```bash
node --check sw.js
node tests/test_quiz_practice.mjs
```

## 说明

- 题库数据默认只存在浏览器本地，清缓存会丢；重要题库建议在电脑端点「导出全部题库」备份。
- PDF 解析用 pdf.js，Word 解析用 fflate，都是运行时按需从 CDN 加载，首次使用需要联网。
- 本项目只处理「导入—练习—复习」流程，不提供题库内容本身。

## License

MIT