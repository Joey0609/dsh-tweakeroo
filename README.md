<div align="center">

<img src="./assets/poster.jpg" alt="dsh-tweakeroo — All-in-One Quality-of-Life Plugin for DeepSeek Harness" width="100%" />

<br />

# dsh-tweakeroo

**为 DeepSeek Harness（DSH）添加会话搜索、输入快捷键、工作区整理和通知选项。**

![awesome · DSH plugin](https://awesome-dsh-plugin.com/badge.svg) 
[![License: MIT](https://img.shields.io/badge/License-MIT-3b82f6.svg)](./LICENSE)
[![CI](https://github.com/Joey0609/dsh-tweakeroo/actions/workflows/ci.yml/badge.svg)](https://github.com/Joey0609/dsh-tweakeroo/actions/workflows/ci.yml)
[![Node.js](https://img.shields.io/badge/Node.js-%3E%3D20-22c55e.svg)](https://nodejs.org/)
[![DSH](https://img.shields.io/badge/DeepSeek%20Harness-%3E%3D0.3.0--rc.1-7c3aed.svg)](https://github.com/deepseek-ai/deepseek-harness)

*Search conversations, customize keyboard shortcuts, organize workspaces, and manage notifications in DeepSeek Harness.*

[快速安装](#-快速安装) · [设计与特性](#-设计与特性) · [功能总览](#-功能总览) · [详细说明](#-详细功能说明) · [致谢](#-致谢与上游参考)

</div>

---

## ✨ 设计与特性

- **按需开启**：打开 **「设置 → 更多设置」**，搜索功能名称，点击结果即可跳到对应选项。各项微调默认关闭。
- **配置多端同步**：大部分开关、置顶工作区与自定义提示词预设保存在宿主 `~/.dsh/tweakeroo.json`，供桌面端、本机浏览器与局域网访问共用。「移除启用完全权限提示」仅保存在当前客户端。
- **语言与外观**：跟随 DSH 切换中英文和深浅色主题。
- **先预览，再开启**：在「基础微调」中，点击功能标题旁的播放按钮查看离线演示，点击开关右侧的箭头提前调整子选项。

---

## 🧩 功能总览

| 页签 | 功能模块 | 核心能力 | 默认状态 |
| --- | --- | --- | --- |
| **基础微调** | **工作区按最新会话排序** | 「最近更新」模式下按最新活跃会话排序，空工作区自动沉底，手动排序不受影响 | 关闭 |
| **基础微调** | **运行中的工作区优先** | 手动置顶优先，其次为有运行中主会话的工作区。组内沿用原排序，最后一个会话结束后自动归位，不修改手动顺序 | 关闭 |
| **基础微调** | **工作区文件夹置顶按钮** | 文件夹行置顶图标 + 右键菜单置顶/取消置顶，置顶项固定列表顶部 | 关闭 |
| **基础微调** | **增强会话搜索** | 原侧栏放大镜搜标题、我的消息、图片文件名或 AI 回复，按会话分组、定位原文 | 关闭 |
| **基础微调** | **会话内快速搜索** | 按 `Ctrl+F` / `⌘F` 查找当前会话，按 `Enter` 跳到下一处，`Shift+Enter` 返回上一处 | 关闭 |
| **基础微调** | **侧边栏已归档会话增加永久删除选项** | 在已归档会话菜单中，点击「取消归档」下方的「永久删除」。确认后删除，操作不可撤销 | 关闭 |
| **基础微调** | **智能列表续写** | 换行时续写编号或项目符号 | 关闭 |
| **基础微调** | **交换发送和换行快捷键** | `Enter` 换行，`Shift+Enter` 发送 | 关闭 |
| **基础微调** | **移除启用完全权限提示** | 手动选择「完全权限」时跳过风险确认弹窗，仅当前客户端生效 | 关闭 |
| **基础微调** | **缓存命中率精度** | 统计栏及用量详情显示两位小数 | 关闭 |
| **基础微调** | **连接器状态与日志** | 查看 MCP 服务器连接状态和运行日志 | 关闭 |
| **基础微调** | **输入框回形针上传按钮** | 在输入框 `+` 按钮右侧添加同尺寸圆形回形针按钮，一键唤起原生文件选择上传 | 关闭 |
| **基础微调** | **文件引用转附件卡片** | 将桌面端拖入文件产生的行内 `@文件` 引用转为输入框上方的附件卡片，支持竖向卡片与横向胶囊样式 | 关闭 |
| **基础微调** | **时间上下文控制** | `默认 / 简化（~46 字符单行日期）/ 移除` 三档切换，在 `agent/pre-step` 外层生效，减少缓存前缀抖动 | 默认 |
| **基础微调** | **无预设工作区启动对话** | 下拉菜单新增「× 不在工作区中工作」，自动分配隔离临时目录并直接解锁输入框，支持自定义/重置目录 | 关闭 |
| **基础微调** | **大段粘贴转附件** | 超长粘贴存至 `~/.dsh/tweakeroo/paste/`，自动识别 15+ 后缀，草稿以 `【字段1】` 占位，提交时替换为原文或文件地址 | 关闭 |
| **基础微调** | **提示词预设** | 输入框 `+` 右侧圆形快捷按钮，内置 **24 条**来自 `dsh-prompt` 的模板，支持自定义增删改查与收藏置顶 | 关闭 |
| **基础微调** | **提示词润色** | 输入框工具栏「润色」按钮，支持自然表达 / 要点清单 / 开发任务 3 种风格、指定模型、附加指令与浮层预览撤销 | 关闭 |
| **基础微调** | **智能追问建议** | 在回复下方显示 1–3 条建议，或在空输入框中显示 1 条，按 `Tab` 填入、`Esc` 隐藏 | 关闭 |
| **基础微调** | **划词追问** | 选中消息后在原生工具条打开浮窗，支持流式回答、连续追问与取消 | 关闭 |
| **基础微调** | **编辑 AGENTS.md** | 编辑共享与 DSH 专用指令；支持预览、取消修改、字节统计与保存冲突检测 | 本机按需 |
| **存储空间** | **磁盘空间分析** | 分析 DSH 与可选工作区的分类占用、会话日志、投影缓存及大文件排行 | 本机只读 |
| **基础微调** | **推理等级连续滑条** | 28px 星空胶囊滑条（默认星云 / 马赛克 / 霓虹 / 极光 4 种风格、3 种滑块、4 套星云配色），支持点击与连续拖拽 | 关闭 |
| **基础微调** | **丝滑流式输出** | 自适应 `rAF` 缓冲（实时 / 均衡 / 丝滑）、CSS Custom Highlight 渐入、跟随滚动与思考过程折叠策略 | 关闭 |
| **基础微调** | **归档会话自动清理** | 按设定的时间间隔清理超过宽限期的已归档会话，可先演练查看清理范围 | 关闭 |
| **基础微调** | **局域网访问** | 仅开放至本地局域网，默认端口 `3081` 自动回退 `3082–3090`，内置矢量二维码与 6 位默认密码（支持显隐与修改） | 关闭 |
| **通知与提示音** | **桌面通知** | 轮次完成 / 申请权限 / 等待回复支持「关闭 / 仅未聚焦时 / 始终」三档，内置「测试通知」，点击直达会话 | 关闭 |
| **通知与提示音** | **任务栏未读数量角标** | Windows 桌面端在任务栏图标右上角显示未读/待处理会话数（`1–9` / `9+`），附离线动效预览与实机「演示角标」 | 关闭 |
| **通知与提示音** | **后台任务栏闪烁** | Windows 桌面端支持三类事件独立开关 | 关闭 |
| **通知与提示音** | **提示音与自定义音频库** | 三类事件独立选音效（默认无），内置 6 款 Web Audio 合成音效与本地 `.mp3/.wav/.ogg/.m4a/.webm` 上传管理 | 无 |
| **上下文注入** | **上下文注入规则管理** | 实时查看每次请求装配的系统提示词与运行时上下文（含 Token 估算），逐项启停并追加 `system` / `runtime-context` 规则 | 按需启用 |
| **关于 DSH** | **版本检测与更新记录** | 探测本机 DSH 版本与平台，npm 双源（`npmmirror`/`npmjs`）+ GitHub 检查更新，按日缓存双语更新日志与版本选择 | 常驻 |
| **全局效率** | **设置项实时搜索** | 顶部跨页签搜索框，支持中英文标题与关键词检索，点击跳转并高亮定位目标卡片 | 常驻 |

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

安装完成后重启 DeepSeek Harness，在 **「设置 → 更多设置」** 按需开启功能。

---

## 📖 详细功能说明

<details open>
<summary><strong>一、基础微调（General）</strong></summary>

1. **工作区按最新会话排序**
   - 侧边栏处于「最近更新」排序时，按各工作区最新可见会话的活动时间排序，长期未用的空工作区自动沉底；切回「手动排序」时保持原序。
2. **工作区文件夹置顶按钮**
   - 鼠标悬停或键盘聚焦工作区行时显示空心图钉，触屏设备直接显示。置顶后实心图钉常显，工作区按置顶顺序固定在顶部，右键菜单同样支持置顶与取消置顶。
3. **输入框回形针上传按钮**
   - 在输入框 `+` 按钮右侧与提示词预设按钮左侧添加同尺寸圆形回形针按钮，点击直接唤起 DSH 原生文件上传，并同步当前会话的禁用状态。
4. **时间上下文（默认 / 简化 / 移除）**
   - 在 `agent/pre-step` 中间件最外层（`dsh-time-context` 之外）接管时间上下文：支持保留原文、压缩为约 46 字符单行日期，或完全移除以提升提示词前缀缓存命中率。
5. **允许无预设工作区启动对话**
   - 在工作区下拉菜单 `+ 添加工作区...` 下方新增 **`× 不在工作区中工作`**，自动分配隔离临时目录并以未分组方式开始对话；支持自定义、浏览或重置默认临时目录。
6. **大段粘贴转附件（Paste Dock）**
   - 粘贴达到字符数（300 / 800 / 1500 / 3000）或行数（8 / 15 / 30 / 50 行）阈值时保存至 `~/.dsh/tweakeroo/paste/`，自动识别 `json / html / svg / xml / sql / py / ts / js / css / ps1 / sh / yml / md / log / csv` 后缀。
   - 草稿内以 `【字段1】` 占位并在顶部展示可预览、编辑、展开和删除的附件卡片；提交时支持 **替换为原文（默认）** 或 **替换为文件地址**。
7. **提示词预设（Prompt Presets）**
   - 在输入框左侧工具栏添加圆形按钮，点击打开带搜索与分类筛选的预设面板。
   - 内置改编自 `FeatherHunter/dsh-prompt`（MIT）的 **24 条**模板（思考 10 / 学习 3 / 工程 4 / 执行 7），支持自定义模板新建、编辑、删除、追加或替换插入，以及星标收藏置顶。
8. **提示词润色（Prompt Polish）**
   - 在输入框右侧工具栏添加「润色」按钮，随草稿内容实时启用；点击后在原生浮层（`conversation.input.overlay`）展示润色结果。
   - 支持 **自然表达 / 要点清单 / 开发任务** 三种风格切换重新生成，支持指定模型、附加偏好指令、在线微调、复制、填入与一键撤销。
9. **推理等级连续滑条（Effort Slider）**
   - 在模型菜单「推理等级」行下方渲染 28px 连续可拖拽滑条（Off 档保持原生灰）。
   - 提供 **默认星云 / 马赛克 / 霓虹 / 极光** 4 种风格、**圆角方块 / 圆形 / 菱形** 3 种滑块外形与 **4 套星云配色**，支持星空粒子与高档位光晕开关。
10. **丝滑流式输出（Smooth Stream）**
    - 包装原生 `assistant-step` 渲染器，保留 Markdown、代码高亮、公式、Mermaid 与工具卡片；支持实时 / 均衡 / 丝滑三档节奏、CSS Custom Highlight 渐入、跟随滚动及思考块折叠策略。
11. **归档会话自动清理（Archive Cleaner）**
    - 实时统计已归档会话数、可清理数与可释放空间，支持演练模式、宽限期（1 小时 / 24 小时 / 3 天 / 7 天）、检查间隔（10 / 30 / 60 分钟）与手动演练或清理。
    - 删除不可撤销。建议先演练，确认哪些已归档会话超过了宽限期。
12. **局域网访问（LAN Access）**
    - 在同一局域网内用手机扫码访问 DSH。可切换网卡 IP，默认使用端口 `3081`，占用时依次尝试 `3082–3090`。
    - 首次加载自动生成 6 位随机默认密码并预填输入框（支持显隐切换与手动修改或清除）；验证通过后自动换取本机 DSH 会话，免额外配对直达主页，设置与桌面端同步。
13. **增强会话搜索**
    - 点击侧边栏放大镜或按 `Ctrl+K`，输入标题或自己发过的一段话。也可以选择「我的消息」「AI」或「图片」缩小搜索范围。
    - 结果按会话分组。展开分组，点击匹配的消息即可跳到原文。已归档会话以只读方式打开。
    - 搜索在本机运行。可在设置中调整搜索来源、工作区、归档范围和关键词高亮。选择「重建索引」后，下次搜索会重新读取历史记录。
14. **会话内快速搜索**
    - 在当前会话中按 `Ctrl+F` / `⌘F` 查找文本。按 `Enter` 跳到下一处，`Shift+Enter` 返回上一处，`Esc` 关闭搜索栏。
15. **移除启用完全权限提示**
    - 默认关闭。开启后，在输入栏的权限菜单中手动选择「完全权限」会直接切换，不再弹出风险确认。打开这个开关本身不会授予权限。
    - 该选项只在当前客户端生效，不同步到其他浏览器或设备。关闭后恢复原有确认流程。

</details>

<details>
<summary><strong>二、通知与提示音（Notifications & Sounds）</strong></summary>

- **桌面通知**：轮次完成、申请权限、等待回复三类通知统一支持「关闭 / 仅在未聚焦时 / 始终」三档滑块；内置「测试通知」按钮，点击通知可聚焦窗口并直达会话。
- **任务栏未读数量角标**：仅 Windows 桌面端可见，复用 DSH 原生未读完成标记与待处理交互（待审批 / 计划待审 / 待回答）按可见主会话去重计数，通过原生 `ITaskbarList3::SetOverlayIcon` 在任务栏图标右上角渲染深色圆底数字（`1–9` / `9+`）；支持标题旁离线动效预览与实机「演示角标」（`1 → 2 → 3`），关闭与零未读闲置时零后台常驻进程。
- **后台任务栏闪烁**：仅 Windows 桌面端可见，支持轮次完成、申请权限、等待回复三类事件独立开关。
- **提示音管理**：任务完成 / 请求权限 / 提问三类事件各自独立选音效（默认无），支持试听、触发时机与 0%–100% 音量调节；内置 6 款 Web Audio 合成音效（清脆叮咚 / 双音提示 / 轻点水滴 / 柔和木琴 / 清晰警示 / 悠扬铃声）。
- **自定义提示音库**：支持上传 `.mp3 / .wav / .ogg / .m4a / .webm`（≤ 5 MB）至 `~/.dsh/tweakeroo/sounds/`，随时试听、绑定或删除。

</details>

<details>
<summary><strong>三、上下文注入（Context Rules）</strong></summary>

- 实时检视每次请求装配的 **系统提示词段落（System Sections）** 与 **运行时上下文（Runtime Contexts）**，展示预估 Token 数并支持逐项开关。
- 支持添加、启停与删除自定义注入规则，可选注入目标为 `system` 或 `runtime-context`，并与基础微调中的「时间上下文」三档开关双向联动。

</details>

<details>
<summary><strong>四、追问、指令文件与存储空间</strong></summary>

- **智能追问建议**：在「基础微调 → 智能追问建议 → 显示位置」选择建议出现的位置。两种方式都只填入草稿，不会自动发送。
  - **回复下方（默认）**：在最近完成的回复下显示 1–3 条建议。点击建议可追加到现有草稿，点击刷新按钮可换一批，点击 `×` 隐藏本轮建议。
  - **输入框**：输入框为空且没有附件或引用时，显示 1 条浅色建议。按 `Tab` 填入，按 `Esc` 隐藏本轮建议。已有草稿不会被覆盖。
  - **用量与缓存**：精简模式默认从提问与回复各取最多 1,200 字符，输出上限 320 Token，超时 30 秒。自动生成及手动刷新可能产生模型调用费用。建议仅缓存在内存中，复用时不再请求模型。可在回复下方的刷新按钮查看缓存统计。隐藏建议后，若没有其他页面等待同一结果，未完成的请求会被取消。
- **划词追问**：选中会话文本后点「追问」。默认发送选区（最多 2,000 字符）及浮窗近期问答，可附带最近 5 轮或可用历史（最多 80 条，默认 24,000 字符）。支持流式回答、基础 Markdown 与复制原文，默认输出上限 4,096 Token，超时 120 秒。发送栏可临时调整推理强度和输出上限，重新打开浮窗时恢复设置值；缓存优先时推理强度跟随主会话。
- **追问模式**：两项功能分别设置。默认「精简模式」跟随会话模型；「独立模型」将精简内容发送给所选模型提供商，两者均可调整推理强度与历史长度。「缓存优先」沿用主会话模型及推理强度，重发当前完整模型上下文（含系统消息、工具声明、历史工具结果及附件）并在末尾追加问题；划词浮窗可临时改用精简范围。追问均不写入主会话、不执行工具。
- **缓存统计**：命中率按模型报告的缓存读取量除以总输入量计算，复用本地建议另计。选择「缓存优先」会重发完整上下文，长会话在缓存命中率较低时可能产生较高费用。
- **编辑 AGENTS.md**：在基础微调中展开，默认打开 `~/.agents/AGENTS.md`，可切换到 DSH 专用的 `~/.dsh/AGENTS.md`，分别遵循 `DSH_AGENTS_HOME` 与 `DSH_HOME`。仅本机可用，点击保存才写入，原文已变化时拒绝覆盖。64 KiB 为注入预算参考值，编辑上限为 256 KiB；草稿仅保留在当前插件实例内存中。
- **存储空间**：在本机查看各目录的空间占用。展开分类可复制路径、打开文件或定位到所在文件夹。扫描仅读取文件元数据，按逻辑大小统计，链接与特殊文件单独计数。每个根目录最多扫描 100 万项、24 层。最近一次成功扫描的统计、路径和会话明细保存在本机 `DSH_HOME/tweakeroo-storage-v1.json`。

</details>

<details>
<summary><strong>五、关于 DSH（About DSH）</strong></summary>

- 探测当前运行中的 DeepSeek Harness 版本、平台架构与托管形态（官方桌面端 / CLI）。
- 支持 npm 双源（`npmmirror` / `npmjs` 自动回退）与 GitHub 联合检查更新，清晰标注 `最新 / 当前 / 预览版 / Beta / 开发者预览版` 标签；可选择版本查看 GitHub 发布页或复制 CLI 更新命令。
- 本地磁盘按日缓存 GitHub Releases，按当前界面语言拆分并渲染双语更新记录。

</details>

---

## 🛠️ 开发与脚本

```bash
npm run build           # 构建 lib/index.js 与 lib/client.js（无第三方构建依赖）
npm run check           # 语法校验
npm test                # 构建并运行全部单元与集成测试（node:test）
npm run upstreams:check # 在源码仓库中检查复用来源与本机目录的版本差异
```

---

## 🙏 致谢与上游参考

### 复用与改编

随包分发的代码、模板与图形的具体来源及 MIT 许可见 [第三方声明](./THIRD_PARTY_NOTICES.md)。源码仓库的 `upstreams.json` 仅用于追踪这些来源，不随 npm 包发布。

- [dsh-smooth-stream](https://github.com/Laplace-bit/dsh-smooth-stream) 的流式组件接管与恢复逻辑；[dsh-codex-effort-slider](https://github.com/Microqian2th/dsh-codex-effort-slider) 的星空动效。
- [dsh-prompt](https://github.com/FeatherHunter/dsh-prompt) 的预设模板；[dsh-about](https://github.com/YannZhou/dsh-about) 的鲸鱼图标路径和版本识别逻辑。
- [dsh-file-upload](https://github.com/HongMing-Huang/dsh-file-upload) 的附件类型配色映射和大小格式；[DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) 的文件图标路径用于离线演示。

### 功能与交互参考

以下项目提供了功能设计或接口使用参考：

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
