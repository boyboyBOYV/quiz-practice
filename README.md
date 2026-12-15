# 答题 · 题库练习

<p align="left"><img src="icon-192.png" width="88" alt="App 图标"></p>


一个**单文件**的开源刷题应用：把自己的 PDF / Word 试题导进来，就能像 App 一样在 **iPhone 和 Windows** 上练习，两端数据通过云端互通。

纯前端、零后端依赖：所有代码都在 `index.html` 里，题库存在本地（localStorage），可选启用云同步（Supabase）。

![桌面端](screenshots/desktop.png)

## 功能

- **导入自己的题**：`.pdf` / `.docx` / `.txt` / `.json` 直接解析；或把 AI 提示词发给任意大模型，让它把题目整理成标准 JSON 再粘贴回来（最稳）。
- **练习 / 考试两种模式**：练习即时批改，考试交卷后统一批改，可设 10 / 30 / 60 分钟限时。
- **顺序 / 乱序 / 倒序**：开始前自选。
- **计时**：手机顶部计时条，桌面端右侧计时面板。
- **单选圆形、多选方形**选项，答错同时显示「正确答案」和「你的答案」。
- **长按选项排除**：长按（或桌面端右键）把某个选项划掉，帮助排除法思考；再长按恢复。排除只影响显示，不参与判分，切题再回来仍然保留。
- **确认后才提交**：单选 / 判断 / 多选 / 填空都是先选（或先输入），再点「确认作答」才判分，不会点一下就出答案；没选答案时按钮保持禁用。
- **长解析可完整滚动**，判题后自动滚到解析位置。
- **错题本**：答错自动收录，连续答对自动移出。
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

默认开启，用的是公共 Supabase 项目里的一张表，**不同空间码之间的数据互不可见**（行级隔离）。想完全自建：

1. 建一个 Supabase 项目，新建表 `qn_notes`：`id text primary key`、`space text`、`payload jsonb`、`updated_at text`。
2. 打开 RLS 并给 `anon` 放开 `select / insert / update / delete`。
3. 改 `index.html` 里的 `SUPABASE_URL`、`SUPABASE_KEY` 和默认空间码（搜索 `qz7m3k9x2r5t`）。

不想同步就在「设置」里关掉云同步，数据只留在这台设备。

## 自己部署

```bash
git clone https://github.com/<you>/<repo>.git
cd <repo>
# 直接把 index.html 丢到任意静态托管即可：GitHub Pages / Vercel / Netlify / 自己服务器
```

GitHub Pages：仓库 Settings → Pages → Source 选 `Deploy from a branch` → `main` / `root`。

## 目录

```
index.html              # 全部代码（HTML + CSS + 原生 JS）
manifest.webmanifest    # PWA 配置
icon-192.png / icon-512.png / apple-touch-icon.png / favicon.ico
screenshots/
```

## 说明

- 题库数据默认只存在浏览器本地，清缓存会丢；重要题库建议在电脑端点「导出全部题库」备份。
- PDF 解析用 pdf.js，Word 解析用 fflate，都是运行时按需从 CDN 加载，首次使用需要联网。
- 本项目只处理「导入—练习—复习」流程，不提供题库内容本身。

## License

MIT