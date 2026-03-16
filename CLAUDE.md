# web-highlighter-local — 项目配置与完整 Plan

## 项目目标

为用户 Amber（非程序员，Mac + Chrome 用户）构建一个**本地专用的 Chrome 高亮扩展**，替代 Web Highlights 插件的付费管理功能。

**核心原则：**
- 纯本地，无云同步，无需登录
- 轻量，无外部框架依赖（Vanilla JS + HTML/CSS）
- 用户不参与代码，只在 Chrome 里加载测试

---

## 需要实现的功能

### 必须实现（MVP）

1. **网页高亮**
   - 选中文字 → 弹出小菜单 → 点颜色保存
   - 4 种颜色：黄 / 绿 / 蓝 / 粉
   - 高亮内容持久化（页面刷新后仍可见）

2. **本地管理 Dashboard**（扩展内嵌页面，`dashboard.html`）
   - 列出所有高亮，按来源 URL 分组
   - 搜索高亮内容
   - 删除单条 / 批量删除
   - 显示高亮时间戳

3. **多色高亮**（4 色，默认黄色）

4. **导出**
   - 导出为 JSON（完整数据备份）
   - 导出为 Markdown（方便导入 Obsidian）

### 可选（MVP 之后）

- 每条高亮添加笔记备注
- 标签（Tags）
- PDF 支持

---

## 不做的功能

- 云同步
- AI 摘要
- 账号系统
- 跨设备同步

---

## 技术规格

| 项目 | 决策 |
|------|------|
| Chrome Extension 版本 | Manifest V3（当前标准） |
| 语言 | Vanilla JS + HTML + CSS（无框架） |
| 数据存储 | `chrome.storage.local` |
| 高亮核心逻辑 | 自实现（基于 Range API + DOM 操作） |
| 构建工具 | 无（直接加载源码） |

---

## 文件结构（目标）

```
web-highlighter-local/
├── CLAUDE.md                  ← 本文件
├── manifest.json              ← Chrome Extension 配置（MV3）
├── content/
│   ├── content.js             ← 注入网页的核心脚本（高亮逻辑）
│   └── content.css            ← 高亮样式
├── popup/
│   ├── popup.html             ← 扩展图标点击后的小弹窗
│   ├── popup.js
│   └── popup.css
├── dashboard/
│   ├── dashboard.html         ← 管理界面（主功能）
│   ├── dashboard.js
│   └── dashboard.css
├── background/
│   └── service-worker.js      ← MV3 background service worker
├── icons/
│   ├── icon16.png
│   ├── icon48.png
│   └── icon128.png
└── utils/
    ├── storage.js             ← 封装 chrome.storage 操作
    └── highlight-engine.js   ← 高亮/反高亮核心逻辑
```

---

## 数据结构

每条高亮存储格式（存在 `chrome.storage.local`）：

```json
{
  "id": "uuid-v4",
  "url": "https://example.com/article",
  "pageTitle": "Article Title",
  "text": "被高亮的文字内容",
  "color": "yellow",
  "note": "",
  "createdAt": "2026-03-16T10:00:00Z",
  "xpath": "...",
  "startOffset": 0,
  "endOffset": 42
}
```

存储 key 结构：`highlights_{url_hash}` → 数组，方便按页面查询。

---

## 实现要点（给 Agent 的技术备注）

### 高亮持久化的难点

网页高亮最难的部分是**页面刷新后重新渲染高亮**。需要：
1. 保存选区的位置信息（XPath + offset）
2. 页面加载时重新找到对应文字节点并包裹 `<mark>` 元素

推荐方案：
- 用 `document.createTreeWalker` 遍历文本节点
- 用 XPath 定位节点（`document.evaluate`）
- 用 `Range` API 包裹文字

参考开源实现：https://github.com/alienzhou/web-highlighter（可以学习其 serialization 逻辑，但不直接引入，保持零依赖）

### Manifest V3 注意事项

- background 必须用 `service_worker`，不能用 `background page`
- `content_scripts` 的 `matches` 用 `"<all_urls>"`
- `chrome.storage.local` 读写都是异步（Promise）
- popup 和 dashboard 之间通信用 `chrome.runtime.sendMessage`

### 弹出菜单（Selection Menu）

- 监听 `mouseup` 事件
- `window.getSelection()` 获取选区
- 选区非空时在选区末尾显示悬浮菜单
- 点击颜色后调用高亮函数并存储

---

## 开发顺序（建议）

**第一阶段：核心高亮（先跑通最小闭环）**
1. `manifest.json`
2. `content/content.js` + `content/content.css`：实现选中 → 弹出菜单 → 高亮 → 存储
3. `utils/storage.js`：封装 storage 操作
4. `utils/highlight-engine.js`：高亮 + 页面加载时重渲染

**第二阶段：管理 Dashboard**
5. `dashboard/dashboard.html` + `dashboard.js` + `dashboard.css`
6. 按 URL 分组展示所有高亮
7. 搜索 + 删除功能

**第三阶段：Popup + 导出**
8. `popup/popup.html` + `popup.js`：显示当前页高亮数量，跳转 dashboard
9. 导出 JSON / Markdown

---

## 用户信息

- **用户：** Amber，Mac 用户，使用 Chrome，非程序员
- **测试方式：** Chrome → 扩展程序 → 开发者模式 → 加载已解压的扩展程序 → 选择项目文件夹
- **语言偏好：** 与用户沟通用中文；代码注释可英文
- **工作习惯：** 每完成一个阶段 git commit 一次，commit message 清楚描述做了什么

---

## 仓库信息

- **本地路径：** `/Users/amberdrolma/Documents/Claude Code/web-highlighter-local/`
- **GitHub：** https://github.com/Kemuda/web-highlighter-local
- **远程已配置：** `origin` → `https://github.com/Kemuda/web-highlighter-local.git`
- **分支：** `main`

---

## 启动任务

从**第一阶段**开始，完成后 commit，再继续第二阶段。优先让核心高亮功能跑通，而不是追求完整性。
