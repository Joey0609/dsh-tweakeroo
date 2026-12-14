<div align="center">

<img src="./assets/poster.jpg" alt="dsh-tweakeroo — All-in-One Quality-of-Life Plugin for DeepSeek Harness" width="100%" />

<br />

# dsh-tweakeroo

**一个插件，解锁 DeepSeek Harness（DSH）全部高阶体验**

[![License: MIT](https://img.shields.io/badge/License-MIT-3b82f6.svg)](./LICENSE)
[![CI](https://github.com/Joey0609/dsh-tweakeroo/actions/workflows/ci.yml/badge.svg)](https://github.com/Joey0609/dsh-tweakeroo/actions/workflows/ci.yml)
[![Node.js](https://img.shields.io/badge/Node.js-%3E%3D20-22c55e.svg)](https://nodejs.org/)
[![DSH](https://img.shields.io/badge/DeepSeek%20Harness-%3E%3D0.2.0--rc.1-7c3aed.svg)](https://github.com/deepseek-ai/deepseek-harness)

*All-in-one modular quality-of-life tweaks for DeepSeek Harness — zero external dependencies, all tweaks default OFF with zero overhead, live zh/en switching, and cross-device Host settings sync.*

[快速安装](#-快速安装) · [核心亮点](#-核心设计原则) · [功能总览](#-功能总览) · [详细说明](#-详细功能说明) · [本地数据](#-本地数据目录) · [致谢](#-致谢与上游参考)

</div>

---

## ✨ 核心设计原则

- **一个插件替代十余个分散插件**：将输入增强、提示词预设与润色、星空推理滑条、丝滑流式输出、侧边栏整理、无工作区临时对话、局域网扫码访问、通知与提示音、上下文注入、归档清理与关于 DSH 全部收口到 **「设置 → 更多设置 / More Settings」**，彻底告别槽位冲突。
- **全部默认关闭、零运行时开销**：未启用的微调不注册插槽、不挂 DOM 监听、不开启本地端口；关闭开关立即无痕还原原生行为。
- **桌面端 ↔ 局域网多端自动同步**：所有客户端微调开关、置顶工作区与自定义提示词预设统一持久化至宿主 `~/.dsh/tweakeroo.json`，桌面端、本机浏览器与手机局域网扫码访问自动保持一致。
- **原生级视觉与双语体验**：完整接入 `ctx.locale`（中/英实时切换），内置跨页签实时设置搜索、Q 弹可拖拽顶部标签滑块、自定义动画下拉框与深浅色自适应主题。

---

## 🧩 功能总览

| 页签 | 功能模块 | 核心能力 | 默认状态 |
| --- | --- | --- | --- |
| **基础微调** | **工作区按最新会话排序** | 「最近更新」模式下按最新活跃会话排序，空工作区自动沉底，手动排序不受影响 | 关闭 |
| **基础微调** | **工作区文件夹置顶按钮** | 文件夹行置顶图标 + 右键菜单置顶/取消置顶，置顶项固定列表顶部 | 关闭 |
| **基础微调** | **输入框回形针上传按钮** | 在输入框 `+` 按钮右侧添加像素等大的圆形回形针按钮，一键唤起原生文件选择上传 | 关闭 |
| **基础微调** | **时间上下文控制** | `默认 / 简化（~46 字符单行日期）/ 移除` 三档切换，在 `agent/pre-step` 最外层生效，减少缓存前缀抖动 | 默认 |
| **基础微调** | **无预设工作区启动对话** | 下拉菜单新增「× 不在工作区中工作」，自动分配隔离临时目录并直接解锁输入框，支持自定义/重置目录 | 关闭 |
| **基础微调** | **大段粘贴转附件** | 超长粘贴自动存至 `~/.dsh/tweakeroo/paste/`，自动识别 15+ 后缀，草稿以 `【字段1】` 占位，提交自动替换为原文或文件地址 | 关闭 |
| **基础微调** | **提示词预设** | 输入框 `+` 右侧圆形快捷按钮，内置 **24 条**来自 `dsh-prompt` 的精选模板 + 自定义增删改查、收藏置顶与 FLIP 排序动画 | 关闭 |
| **基础微调** | **提示词润色** | 输入框工具栏一键「润色」，支持自然表达 / 要点清单 / 开发任务 3 种风格、自定义模型与附加指令、原生浮层预览与一键撤销 | 关闭 |
| **基础微调** | **推理等级连续滑条** | 28px 星空胶囊滑条（默认星云 / 马赛克 / 霓虹 / 极光 4 种风格、3 种滑块、4 套星云配色），支持点击与连续拖拽 | 关闭 |
| **基础微调** | **丝滑流式输出** | 自适应 `rAF` 打字机缓冲（实时 / 均衡 / 丝滑）、CSS Custom Highlight 对数渐入、弹簧跟随滚动、思考过程折叠策略 | 关闭 |
| **基础微调** | **归档会话自动清理** | 定时清理超宽限期的已归档会话，严格白名单不触碰活跃会话，支持演练模式、宽限期/间隔配置与手动执行 | 关闭 |
| **基础微调** | **局域网访问** | 仅开放至本地局域网，默认端口 `3081` 自动回退 `3082–3090`，内置矢量二维码、首次加载自动生成 6 位默认密码（支持显隐与手动修改）、验证后免配对直达 | 关闭 |
| **通知与提示音** | **桌面通知** | 轮次完成 / 申请权限 / 等待回复三类通知统一支持「关闭 / 仅未聚焦时 / 始终」三档，内置「测试通知」，点击直达会话 | 关闭 |
| **通知与提示音** | **提示音与自定义音频库** | 三类事件独立选音效（默认无），内置 6 款 Web Audio 合成音效 + 本地 `.mp3/.wav/.ogg/.m4a/.webm` 上传试听管理 | 无 |
| **上下文注入** | **上下文注入规则管理** | 实时检视每次请求装配的系统提示词段落与运行时上下文（含 Token 估算），逐项启停并追加自定义 `system` / `runtime-context` 规则 | 按需启用 |
| **关于 DSH** | **版本检测与更新记录** | 多锚点探测本机 DSH 版本与平台，npm 双源（`npmmirror`/`npmjs`）+ GitHub 联合检查更新，按日缓存双语更新日志与版本选择器 | 常驻 |
| **全局效率** | **设置项实时搜索** | 顶部跨页签搜索框，支持中英文标题与关键词检索，点击一键跳转并高亮定位目标卡片 | 常驻 |

---

## ⚡ 快速安装

### 方式一：通过 GitHub Release 压缩包安装（推荐）

```bash
dsh plugin --profile web add https://github.com/Joey0609/dsh-tweakeroo/releases/latest/download/dsh-tweakeroo.tgz
```

### 方式二：通过 npm 安装

```bash
dsh plugin --profile web add dsh-tweakeroo
```

### 方式三：从源码构建安装

```bash
git clone https://github.com/Joey0609/dsh-tweakeroo.git
cd dsh-tweakeroo
npm run build
dsh plugin --profile web add ./
```

安装完成后重启 DeepSeek Harness，在 **「设置 → 更多设置」** 按需开启所需功能即可。

---

## 📖 详细功能说明

<details open>
<summary><strong>一、基础微调（General）</strong></summary>

1. **工作区按最新会话排序**
   - 当侧边栏处于「最近更新」排序时，根据各工作区最新可见会话的活动时间排序，长期未用的空工作区自动沉底；切回「手动排序」时原样保持。
2. **工作区文件夹置顶按钮**
   - 在侧边栏文件夹行与右键上下文菜单中提供置顶 / 取消置顶操作，置顶工作区按置顶顺序固定顶部。
3. **输入框回形针上传按钮**
   - 在输入框 `+` 按钮右侧与提示词预设按钮左侧新增像素等大的圆形回形针按钮，点击直接唤起 DSH 原生文件上传，并自动同步当前会话的禁用状态。
4. **时间上下文（默认 / 简化 / 移除）**
   - 自动在 `agent/pre-step` 洋葱中间件最外层（`dsh-time-context` 之外）接管时间上下文：支持保留原文、压缩为约 46 字符单行紧凑日期，或完全剥离以最大化提示词前缀缓存命中率。
5. **允许无预设工作区启动对话**
   - 在工作区下拉菜单 `+ 添加工作区...` 正下方新增 **`× 不在工作区中工作`**，自动分配独立临时目录并以未分组方式直接开始对话；支持自定义/浏览/重置默认临时目录。
6. **大段粘贴转附件（Paste Dock）**
   - 粘贴达到字符数（300 / 800 / 1500 / 3000）或行数（8 / 15 / 30 / 50 行）阈值时自动保存至 `~/.dsh/tweakeroo/paste/`，自动识别 `json / html / svg / xml / sql / py / ts / js / css / ps1 / sh / yml / md / log / csv` 后缀。
   - 草稿内以 `【字段1】` 精简占位并附带顶部可预览/编辑/展开/删除的附件卡片；提交时支持 **替换为原文（默认）** 或 **替换为文件地址**。
7. **提示词预设（Prompt Presets）**
   - 在输入框左侧工具栏添加同款圆形按钮，点击弹出带搜索、分类筛选与丝滑动画的预设面板。
   - 内置同步自 `FeatherHunter/dsh-prompt`（MIT）的全部 **24 条**结构化模板（思考 10 / 学习 3 / 工程 4 / 执行 7），支持自定义模板新建/编辑/删除、追加或替换插入、以及带 **FLIP 位移动画**的星标收藏置顶。
8. **提示词润色（Prompt Polish）**
   - 在输入框右侧工具栏添加「润色」按钮，随草稿内容实时启用；点击后直接在原生浮层（`conversation.input.overlay`）展示润色结果。
   - 支持 **自然表达 / 要点清单 / 开发任务** 三种风格即时切换重新生成、指定模型、附加偏好指令、在线微调、复制、填入与一键撤销。
9. **推理等级连续滑条（Effort Slider）**
   - 在模型菜单「推理等级」行下方渲染 28px 连续可拖拽滑条（Off 档保持官方灰）。
   - 提供 **默认星云 / 马赛克 / 霓虹 / 极光** 4 种视觉风格、**圆角方块 / 圆形 / 菱形** 3 种滑块外形与 **4 套星云配色**，并支持星空粒子与高档位光晕开关。
10. **丝滑流式输出（Smooth Stream）**
    - 原地包装 `assistant-step` 渲染器，完整保留 DSH 原生 Markdown、代码高亮、公式、Mermaid 与工具卡片；支持实时 / 均衡 / 丝滑三档节奏、CSS Custom Highlight 对数渐入、弹簧阻尼跟底滚动及思考块折叠策略。
11. **定时自动清理已归档会话（Archive Cleaner）**
    - 实时统计已归档会话数、可清理数与可释放空间，支持演练模式、宽限期（1 小时 / 24 小时 / 3 天 / 7 天）、检查间隔（10 / 30 / 60 分钟）与手动演练/清理。
12. **局域网访问（LAN Access）**
    - 纯本地局域网 HTTP / SSE / WebSocket 反向代理（不含公网隧道），默认端口 `3081` 自动回退 `3082–3090`，内置零依赖矢量二维码与多网卡 IP 切换。
    - 首次加载自动生成 6 位随机默认密码并预填输入框（带眼睛图标随时切换显隐，可手动修改或清除）；验证通过后自动换取本机 DSH 会话，免额外设备配对直达主页，且所有插件设置自动与桌面端同步。

</details>

<details>
<summary><strong>二、通知与提示音（Notifications & Sounds）</strong></summary>

- **桌面通知**：轮次完成、申请权限、等待回复三类通知统一支持「关闭 / 仅在未聚焦时 / 始终」三档滑块；内置「测试通知」按钮，点击通知可聚焦窗口并直达会话。
- **提示音管理**：任务完成 / 请求权限 / 提问三类事件各自独立选音效（默认无），带一键试听、触发时机与 0%–100% 音量调节；内置 6 款纯 Web Audio 合成音效（清脆叮咚 / 双音提示 / 轻点水滴 / 柔和木琴 / 清晰警示 / 悠扬铃声）。
- **自定义提示音库**：支持上传 `.mp3 / .wav / .ogg / .m4a / .webm`（≤ 5 MB）至 `~/.dsh/tweakeroo/sounds/`，随时试听、绑定或删除。

</details>

<details>
<summary><strong>三、上下文注入（Context Rules）</strong></summary>

- 实时检视每次请求装配的 **系统提示词段落（System Sections）** 与 **运行时上下文（Runtime Contexts）**，展示预估 Token 数并支持逐项开关。
- 支持添加、启停与删除自定义注入规则，可选注入目标为 `system` 或 `runtime-context`，并与基础微调中的「时间上下文」三档开关双向联动。

</details>

<details>
<summary><strong>四、关于 DSH（About DSH）</strong></summary>

- 多锚点探测当前运行中的 DeepSeek Harness 版本、平台架构与托管形态（官方桌面端 / CLI）。
- 支持 npm 双源（`npmmirror` / `npmjs` 自动回退）+ GitHub 联合检查更新，清晰标识 `最新 / 当前 / 预览版 / Beta / 开发者预览版` 标签，CLI 环境支持选择版本直接安装或一键复制更新命令。
- 本地磁盘按日缓存 GitHub Releases，自动按当前界面语言拆分并精致渲染双语更新记录。

</details>

---

## 🛠️ 开发与脚本

```bash
npm run build           # 构建 lib/index.js 与 lib/client.js（零第三方构建依赖）
npm run check           # 语法校验
npm test                # 构建并运行全部单元测试（node:test，34 项覆盖）
npm run upstreams:check # 对比 upstreams.json 检查上游参考插件版本
```

---

## 📁 本地数据目录

所有持久化数据均保存在用户主目录 `~/.dsh/` 下，绝不污染项目工作区：

- `~/.dsh/tweakeroo.json`：宿主设置与跨端客户端偏好同步（`clientPrefs`、时间上下文模式、上下文注入规则、自定义临时目录、归档清理配置）
- `~/.dsh/tweakeroo/temp-workspaces/`：默认的无工作区临时对话目录
- `~/.dsh/tweakeroo/paste/`：大段粘贴转附件保存目录（自动识别后缀）
- `~/.dsh/tweakeroo/sounds/`：用户上传的自定义提示音文件
- `~/.dsh/tweakeroo/lan-access.json`：局域网访问端口与加密密码配置
- `~/.dsh/tweakeroo/dsh-releases-cache.json`：关于 DSH 每日 GitHub Releases 更新日志缓存

---

## 🙏 致谢与上游参考

`dsh-tweakeroo` 的部分功能设计与实现受到 DeepSeek Harness 社区优秀开源插件的启发，详见 [`upstreams.json`](./upstreams.json)：

- [`dsh-smooth-stream`](https://github.com/Laplace-bit/dsh-smooth-stream) (Laplace-bit) & [`dsh-plugin-smooth-stream`](https://github.com/SpookySandwich/dsh-plugin-smooth-stream) (SpookySandwich)
- `dsh-injection-manager` (community)
- [`dsh-auto-archive-cleaner`](https://github.com/dafeiyu-dev-coder/dsh-auto-archive-cleaner) (dafeiyu-dev-coder)
- [`dsh-paste-dock`](https://github.com/drscrewdriver/dsh-paste-dock) (drscrewdriver)
- [`dsh-codex-effort-slider`](https://github.com/Microqian2th/dsh-codex-effort-slider) (Microqian2th) & [`dsh-effort-mosaic`](https://github.com/xiaobaga281/dsh-effort-mosaic) (xiaobaga281)
- [`dsh-prompt`](https://github.com/FeatherHunter/dsh-prompt) (FeatherHunter, MIT)
- [`dsh-about`](https://github.com/YannZhou/dsh-about) (YannZhou, MIT)

---

## 📄 开源协议

本项目遵循 [MIT License](./LICENSE) 开源协议。
