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

[快速安装](#-快速安装) · [核心亮点](#-核心设计原则) · [功能总览](#-功能总览) · [详细说明](#-详细功能说明) · [致谢](#-致谢与上游参考)

</div>

---

## ✨ 核心设计原则

- **一个插件替代十余个分散插件**：将输入增强、提示词预设与润色、星空推理滑条、丝滑流式输出、侧边栏整理、无工作区临时对话、局域网扫码访问、通知与提示音、上下文注入、归档清理与关于 DSH 全部收口到 **「设置 → 更多设置 / More Settings」**，彻底告别槽位冲突。
- **全部默认关闭、零运行时开销**：未启用的微调不注册插槽、不挂 DOM 监听、不开启本地端口；关闭开关立即无痕还原原生行为。
- **桌面端 ↔ 局域网多端自动同步**：所有客户端微调开关、置顶工作区与自定义提示词预设统一持久化至宿主 `~/.dsh/tweakeroo.json`，桌面端、本机浏览器与手机局域网扫码访问自动保持一致。
- **原生级视觉与双语体验**：完整接入 `ctx.locale`（中/英实时切换），内置跨页签实时设置搜索、Q 弹可拖拽顶部标签滑块、自定义动画下拉框与深浅色自适应主题。
- **先预览，再启用**：基础微调的每个一级功能均可点击标题旁的播放按钮查看离线演示。点击开关右侧的箭头，即使功能关闭也能提前配置子选项。

---

## 🧩 功能总览

| 页签 | 功能模块 | 核心能力 | 默认状态 |
| --- | --- | --- | --- |
| **基础微调** | **工作区按最新会话排序** | 「最近更新」模式下按最新活跃会话排序，空工作区自动沉底，手动排序不受影响 | 关闭 |
| **基础微调** | **工作区文件夹置顶按钮** | 文件夹行置顶图标 + 右键菜单置顶/取消置顶，置顶项固定列表顶部 | 关闭 |
| **基础微调** | **增强会话搜索** | 原侧栏放大镜搜标题、我的消息、图片文件名或 AI 回复，按会话分组、定位原文 | 关闭 |
| **基础微调** | **输入框回形针上传按钮** | 在输入框 `+` 按钮右侧添加像素等大的圆形回形针按钮，一键唤起原生文件选择上传 | 关闭 |
| **基础微调** | **文件引用转附件卡片** | 将桌面端拖入文件时产生的行内 `@文件` 引用转为输入框上方的独立附件卡片，支持竖向文档卡片和横向紧凑胶囊 | 关闭 |
| **基础微调** | **时间上下文控制** | `默认 / 简化（~46 字符单行日期）/ 移除` 三档切换，在 `agent/pre-step` 最外层生效，减少缓存前缀抖动 | 默认 |
| **基础微调** | **无预设工作区启动对话** | 下拉菜单新增「× 不在工作区中工作」，自动分配隔离临时目录并直接解锁输入框，支持自定义/重置目录 | 关闭 |
| **基础微调** | **大段粘贴转附件** | 超长粘贴自动存至 `~/.dsh/tweakeroo/paste/`，自动识别 15+ 后缀，草稿以 `【字段1】` 占位，提交自动替换为原文或文件地址 | 关闭 |
| **基础微调** | **提示词预设** | 输入框 `+` 右侧圆形快捷按钮，内置 **24 条**来自 `dsh-prompt` 的精选模板 + 自定义增删改查、收藏置顶与 FLIP 排序动画 | 关闭 |
| **基础微调** | **提示词润色** | 输入框工具栏一键「润色」，支持自然表达 / 要点清单 / 开发任务 3 种风格、自定义模型与附加指令、原生浮层预览与一键撤销 | 关闭 |
| **基础微调** | **智能追问建议** | 最新完成的回复下显示 1–3 条建议，可刷新；点击追加到草稿，不自动发送 | 关闭 |
| **基础微调** | **划词追问** | 选中消息后在原生工具条打开浮窗，支持流式回答、连续追问与取消 | 关闭 |
| **基础微调** | **编辑 AGENTS.md** | 共享与 DSH 专用指令；预览、取消修改、字节统计与保存冲突检测 | 本机按需 |
| **存储空间** | **磁盘空间分析** | DSH 与可选工作区的分类占用、会话日志、投影缓存及大文件排行 | 本机只读 |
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

内置功能无须另装同类插件。增强会话搜索适配 DSH 0.3.0-rc.2 的侧栏和会话查询服务；追问入口依赖 `conversation.chat.turnTail` 与 `conversation.chat.selection-actions` 槽位。

---

## 📖 详细功能说明

### 增强会话搜索

在「更多设置 → 基础微调」开启后，使用原侧栏放大镜或 `Ctrl+K`。综合搜索默认匹配标题和自己发过的消息，支持中文句中片段。设置中可调整综合搜索来源、工作区、归档范围和关键词高亮。单独选择「我的消息」「AI」「图片」等筛选项时，仅检索该类别。「图片」查找带图片的用户消息及其附件名，不读取图片文件，不做 OCR 或画面识别。

结果按会话分组，展开后可逐条定位。旧消息无法渲染时只打开会话；已归档结果只读，不自动取消归档。搜索限本机，首次查询按需读取历史并缓存在宿主内存，后续复用未变的记录；「重建索引」清空缓存，下次查询重新建立。不调用模型，不新建磁盘索引。关闭增强后恢复原生搜索。

「更多设置」的标题、搜索框和页签会固定在顶部。每次进入时，基础微调的子选项默认收起；切换内部页签会保留展开状态。开启功能会自动展开，关闭会自动收起。搜索子选项并点击结果，会展开对应分组并定位。

<details open>
<summary><strong>一、基础微调（General）</strong></summary>

1. **工作区按最新会话排序**
   - 当侧边栏处于「最近更新」排序时，根据各工作区最新可见会话的活动时间排序，长期未用的空工作区自动沉底；切回「手动排序」时原样保持。
2. **工作区文件夹置顶按钮**
   - 鼠标悬停在工作区行或用键盘聚焦按钮时显示空心图钉，不支持悬浮的触屏设备会直接显示。置顶后实心图钉常显，工作区按置顶顺序固定顶部。右键菜单也可置顶或取消置顶。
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
   - 内置改编自 `FeatherHunter/dsh-prompt`（MIT）的 **24 条**结构化模板（思考 10 / 学习 3 / 工程 4 / 执行 7），支持自定义模板新建/编辑/删除、追加或替换插入、以及带 **FLIP 位移动画**的星标收藏置顶。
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
<summary><strong>四、追问、指令文件与存储空间</strong></summary>

- **智能追问建议**：查看最近完成的一轮时生成 1–3 条建议。精简模式默认从提问与回复各取最多 1,200 字符，输出上限 320 Token，超时 30 秒。自动生成及手动刷新可能产生费用。建议仅在内存中缓存，复用时不再请求模型。刷新按钮可查看当次缓存统计。点击 × 隐藏本轮建议；没有其他页面等待同一结果时，插件会取消尚未完成的请求。
- **划词追问**：选中会话文本后点「追问」。默认发送选区（最多 2,000 字符）及浮窗近期问答，可附带最近 5 轮或可用历史（最多 80 条，默认 24,000 字符）。支持流式回答、基础 Markdown 和复制原文。默认输出上限 4,096 Token，超时 120 秒。发送栏可临时调整推理强度和输出上限，重新打开浮窗时恢复设置值；缓存优先时推理强度跟随主会话。
- **追问模式**：两项分别设置。默认「精简模式」跟随会话模型；「独立模型」将精简内容发送给所选模型提供商。两者可调整推理强度、历史长度。可选的「缓存优先」沿用主会话模型及推理强度，重新发送当前完整模型上下文（含系统消息、工具声明、历史工具结果和可能的附件），仅在末尾追加问题。划词浮窗可临时改用精简范围。追问均不写入主会话、不执行工具。
- **缓存统计**：命中率为本次模型报告的缓存读取量占总输入量的比例，无法判断命中来源。未报告读取量时不推算；复用已有建议不计作模型命中。缓存优先不保证命中，长会话未命中时可能产生较高费用。
- **编辑 AGENTS.md**：在基础微调中展开，默认打开 `~/.agents/AGENTS.md`，可切换到 DSH 专用的 `~/.dsh/AGENTS.md`。分别遵循 `DSH_AGENTS_HOME` 与 `DSH_HOME`。仅本机可用，点击保存才写入，原文已变化时拒绝覆盖。64 KiB 为注入预算参考值，编辑上限为 256 KiB。草稿仅保留在当前插件实例内存中。
- **存储空间**：扫描时实时更新当前目录、累计大小和分类图。各分类占比以对应目录已扫描的总容量计算。展开明细可复制完整路径、用系统默认应用打开文件或在文件夹中定位。仅本机保留最近一次扫描的统计、文件路径和会话明细（`DSH_HOME/tweakeroo-storage-v1.json`），取消或失败不覆盖。扫描只读取文件元数据，按逻辑大小统计，不读取文件正文或删除文件。链接与特殊文件单独计数；无权限、路径变动、读取失败和达到上限（每个根目录 100 万项、24 层）分别提示。局域网代理不开放这两个文件功能。

</details>

<details>
<summary><strong>五、关于 DSH（About DSH）</strong></summary>

- 多锚点探测当前运行中的 DeepSeek Harness 版本、平台架构与托管形态（官方桌面端 / CLI）。
- 支持 npm 双源（`npmmirror` / `npmjs` 自动回退）+ GitHub 联合检查更新，清晰标识 `最新 / 当前 / 预览版 / Beta / 开发者预览版` 标签，CLI 环境支持选择版本直接安装或一键复制更新命令。
- 本地磁盘按日缓存 GitHub Releases，自动按当前界面语言拆分并精致渲染双语更新记录。

</details>

---

## 🛠️ 开发与脚本

```bash
npm run build           # 构建 lib/index.js 与 lib/client.js（零第三方构建依赖）
npm run check           # 语法校验
npm test                # 构建并运行全部单元与集成测试（node:test）
npm run upstreams:check # 在源码仓库中检查复用来源与本机目录的版本差异
```

---

## 🙏 致谢与上游参考

### 复用与改编

随包分发的代码、模板与图形的具体来源及 MIT 许可见 [第三方声明](./THIRD_PARTY_NOTICES.md)。源码仓库的 `upstreams.json` 只追踪这些来源，不随 npm 包发布。

- [dsh-smooth-stream](https://github.com/Laplace-bit/dsh-smooth-stream) 的流式组件接管与恢复逻辑；[dsh-codex-effort-slider](https://github.com/Microqian2th/dsh-codex-effort-slider) 的星空动效。
- [dsh-prompt](https://github.com/FeatherHunter/dsh-prompt) 的预设模板；[dsh-about](https://github.com/YannZhou/dsh-about) 的鲸鱼图标路径和版本识别逻辑。
- [dsh-file-upload](https://github.com/HongMing-Huang/dsh-file-upload) 的附件类型配色映射和大小格式；[DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) 的文件图标路径用于离线演示。

### 功能与交互参考

以下项目提供功能设计或接口使用参考，未发现需随包分发的实现或素材。增强会话搜索独立实现，未移植第三方工作区组件。

- 侧栏搜索与定位：[dsh-session-search-plus](https://github.com/LeeKai233/dsh-session-search-plus)、[dsh-session-finder](https://www.npmjs.com/package/@shellraining/dsh-session-finder)、[dsh-find-in-sessions](https://github.com/ChengGuanjin666/dsh-find-in-sessions)。
- [`dsh-plugin-smooth-stream`](https://github.com/SpookySandwich/dsh-plugin-smooth-stream) (SpookySandwich)
- [`dsh-injection-manager`](https://github.com/IWHBIWHB/dsh-injection-manager) (IWHB)
- [`dsh-auto-archive-cleaner`](https://github.com/dafeiyu-dev-coder/dsh-auto-archive-cleaner) (dafeiyu-dev-coder)
- [`dsh-paste-dock`](https://github.com/drscrewdriver/dsh-paste-dock) (drscrewdriver)
- [`dsh-effort-mosaic`](https://github.com/xiaobaga281/dsh-effort-mosaic) (xiaobaga281)
- [`dsh-followup-suggestions`](https://github.com/YubaiLoving/dsh-followup-suggestions) (YubaiLoving, 1.1.0, MIT)
- [`dsh-selection-followup`](https://github.com/M0rningBreeze/dsh-selection-followup) (M0rningBreeze, 1.5.0, MIT)
- [`dsh-agents-visualization`](https://github.com/LINGTIAN303/dsh-agents-visualization) (LINGTIAN303, 0.2.3, MIT)
- [`dsh-plugin-storage-inspector`](https://github.com/Siom126/dsh-plugin-storage-inspector) (Siom126, 1.1.1, MIT)

---

## 📄 开源协议

本项目遵循 [MIT License](./LICENSE) 开源协议。
