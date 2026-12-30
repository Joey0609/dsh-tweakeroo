<div align="center">

<img src="./assets/poster.jpg" alt="dsh-tweakeroo — All-in-One Quality-of-Life Plugin for DeepSeek Harness" width="100%" />

<br />

# dsh-tweakeroo

**DeepSeek Harness 的一站式体验增强插件——30+ 顺手微调，默认关闭，按需开启。**

*An all-in-one quality-of-life plugin for DeepSeek Harness — 30+ thoughtful tweaks, all off by default, yours to enable.*

![awesome · DSH plugin](https://awesome-dsh-plugin.com/badge.svg) 
[![License: MIT](https://img.shields.io/badge/License-MIT-3b82f6.svg)](./LICENSE)
[![CI](https://github.com/Joey0609/dsh-tweakeroo/actions/workflows/ci.yml/badge.svg)](https://github.com/Joey0609/dsh-tweakeroo/actions/workflows/ci.yml)
[![Node.js](https://img.shields.io/badge/Node.js-%3E%3D20-22c55e.svg)](https://nodejs.org/)
[![DSH](https://img.shields.io/badge/DeepSeek%20Harness-%3E%3D0.3.0--rc.1-7c3aed.svg)](https://github.com/deepseek-ai/deepseek-harness)

[快速安装](#-快速安装) · [设计与特性](#-设计与特性) · [功能动图](#-功能动图) · [功能总览](#-功能总览) · [致谢](#-致谢与上游参考)

</div>

---

## ✨ 设计与特性

所有功能都默认关闭、按需开启，不强行改变你原有的 DSH 使用习惯；打开 **「设置 → 更多设置」**，直接搜索功能名就能找到对应开关，想用什么再开什么。

## 🎬 功能动图

点击分类标题可折叠或展开动图。

<details open>
<summary><strong>工作区排序与外观</strong></summary>

<table>
<tbody>
<tr>
  <td width="50%" align="center"><strong>工作区按最新会话排序</strong><br><img src="./assets/demos/sort-recency.gif" alt="工作区按最新会话排序演示" width="360"></td>
  <td width="50%" align="center"><strong>运行中的工作区优先</strong><br><img src="./assets/demos/sort-running.gif" alt="运行中的工作区优先演示" width="360"></td>
</tr>
</tbody>
<tbody>
<tr>
  <td width="50%" align="center"><strong>工作区文件夹置顶按钮</strong><br><img src="./assets/demos/folder-pin.gif" alt="工作区文件夹置顶按钮演示" width="360"></td>
  <td width="50%" align="center"><strong>无预设工作区启动对话</strong><br><img src="./assets/demos/temp-workspace.gif" alt="无预设工作区启动对话演示" width="360"></td>
</tr>
</tbody>
<tbody>
<tr>
  <td width="50%" align="center"><strong>工作区背景颜色</strong><br><img src="./assets/demos/workspace-colors.gif" alt="工作区背景颜色演示" width="360"></td>
  <td width="50%" align="center"><strong>工作区自定义图标</strong><br><img src="./assets/demos/workspace-icons.gif" alt="工作区自定义图标演示" width="360"></td>
</tr>
</tbody>
</table>

</details>

<details open>
<summary><strong>搜索与归档</strong></summary>

<table>
<tbody>
<tr>
  <td width="50%" align="center"><strong>增强会话搜索</strong>（仅 DSH 0.4.0-alpha.1 及更早版本）<br><img src="./assets/demos/session-search.gif" alt="增强会话搜索演示" width="360"></td>
  <td width="50%" align="center"><strong>会话内快速搜索</strong><br><img src="./assets/demos/session-find.gif" alt="会话内快速搜索演示" width="360"></td>
</tr>
</tbody>
<tbody>
<tr>
  <td width="50%" align="center"><strong>侧边栏已归档会话增加永久删除选项</strong><br><img src="./assets/demos/archive-delete.gif" alt="侧边栏已归档会话增加永久删除选项演示" width="360"></td>
  <td width="50%" align="center"><strong>归档会话自动清理</strong><br><img src="./assets/demos/archive-cleaner.gif" alt="归档会话自动清理演示" width="360"></td>
</tr>
</tbody>
</table>

</details>

<details open>
<summary><strong>输入与附件</strong></summary>

<table>
<tbody>
<tr>
  <td width="50%" align="center"><strong>智能列表续写</strong><br><img src="./assets/demos/smart-list.gif" alt="智能列表续写演示" width="360"></td>
  <td width="50%" align="center"><strong>交换发送和换行快捷键</strong><br><img src="./assets/demos/enter-newline.gif" alt="交换发送和换行快捷键演示" width="360"></td>
</tr>
</tbody>
<tbody>
<tr>
  <td width="50%" align="center"><strong>输入框回形针上传按钮</strong><br><img src="./assets/demos/quick-attach.gif" alt="输入框回形针上传按钮演示" width="360"></td>
  <td width="50%" align="center"><strong>文件引用转附件卡片</strong><br><img src="./assets/demos/attach-cards.gif" alt="文件引用转附件卡片演示" width="360"></td>
</tr>
</tbody>
<tbody>
<tr>
  <td width="50%" align="center"><strong>大段粘贴转附件</strong><br><img src="./assets/demos/paste-dock.gif" alt="大段粘贴转附件演示" width="360"></td>
  <td width="50%" align="center"><strong>编辑 AGENTS.md</strong><br><img src="./assets/demos/instructions.gif" alt="编辑 AGENTS.md演示" width="360"></td>
</tr>
</tbody>
<tbody>
<tr>
  <td width="50%" align="center"><strong>提示词暂存</strong><br><img src="./assets/demos/prompt-stash.gif" alt="提示词暂存演示" width="360"></td>
  <td width="50%" align="center"><strong>拖拽调整输入框高度</strong><br><img src="./assets/demos/composer-fullscreen.gif" alt="拖拽调整输入框高度演示" width="360"></td>
</tr>
</tbody>
</table>

</details>

<details open>
<summary><strong>提示词与追问</strong></summary>

<table>
<tbody>
<tr>
  <td width="50%" align="center"><strong>提示词预设</strong><br><img src="./assets/demos/prompt-presets.gif" alt="提示词预设演示" width="360"></td>
  <td width="50%" align="center"><strong>提示词润色</strong><br><img src="./assets/demos/prompt-polish.gif" alt="提示词润色演示" width="360"></td>
</tr>
</tbody>
<tbody>
<tr>
  <td width="50%" align="center"><strong>智能追问建议</strong><br><img src="./assets/demos/followup-suggestions.gif" alt="智能追问建议演示" width="360"></td>
  <td width="50%" align="center"><strong>划词追问</strong><br><img src="./assets/demos/selection-followup.gif" alt="划词追问演示" width="360"></td>
</tr>
</tbody>
</table>

</details>

<details open>
<summary><strong>模型与输出</strong></summary>

<table>
<tbody>
<tr>
  <td width="50%" align="center"><strong>模型列表折叠分组与收藏</strong><br><img src="./assets/demos/model-groups.gif" alt="模型列表折叠分组与收藏演示" width="360"></td>
  <td width="50%" align="center"><strong>推理等级连续滑条</strong><br><img src="./assets/demos/effort-slider.gif" alt="推理等级连续滑条演示" width="360"></td>
</tr>
</tbody>
<tbody>
<tr>
  <td width="50%" align="center"><strong>丝滑流式输出</strong><br><img src="./assets/demos/smooth-stream.gif" alt="丝滑流式输出演示" width="360"></td>
  <td width="50%" align="center"><strong>缓存命中率精度</strong><br><img src="./assets/demos/cache-hit.gif" alt="缓存命中率精度演示" width="360"></td>
</tr>
</tbody>
</table>

</details>

<details open>
<summary><strong>权限、连接与存储</strong></summary>

<table>
<tbody>
<tr>
  <td width="50%" align="center"><strong>移除启用完全权限提示</strong><br><img src="./assets/demos/full-access.gif" alt="移除启用完全权限提示演示" width="360"></td>
  <td width="50%" align="center"><strong>连接器状态与日志</strong><br><img src="./assets/demos/connector-monitor.gif" alt="连接器状态与日志演示" width="360"></td>
</tr>
</tbody>
<tbody>
<tr>
  <td width="50%" align="center"><strong>局域网访问</strong><br><img src="./assets/demos/lan-access.gif" alt="局域网访问演示" width="360"></td>
  <td width="50%" align="center"><strong>磁盘空间分析（示意）</strong><br><img src="./assets/demos/storage.gif" alt="磁盘空间分析演示" width="360"></td>
</tr>
</tbody>
</table>

</details>

<details open>
<summary><strong>通知与提示音</strong></summary>

<table>
<tbody>
<tr>
  <td width="50%" align="center"><strong>桌面通知（示意）</strong><br><img src="./assets/demos/desktop.gif" alt="桌面通知演示" width="360"></td>
  <td width="50%" align="center"><strong>任务栏未读数量角标</strong><br><img src="./assets/demos/taskbar-badge.gif" alt="任务栏未读数量角标演示" width="360"></td>
</tr>
</tbody>
<tbody>
<tr>
  <td width="50%" align="center"><strong>后台任务栏闪烁（示意）</strong><br><img src="./assets/demos/flash.gif" alt="后台任务栏闪烁演示" width="360"></td>
  <td width="50%" align="center"><strong>提示音与自定义音频库（示意）</strong><br><img src="./assets/demos/sound.gif" alt="提示音与自定义音频库演示" width="360"></td>
</tr>
</tbody>
</table>

</details>

<details open>
<summary><strong>上下文与设置</strong></summary>

<table>
<tbody>
<tr>
  <td width="50%" align="center"><strong>时间上下文控制</strong><br><img src="./assets/demos/time-context.gif" alt="时间上下文控制演示" width="360"></td>
  <td width="50%" align="center"><strong>设置项实时搜索（示意）</strong><br><img src="./assets/demos/settings.gif" alt="设置项实时搜索演示" width="360"></td>
</tr>
</tbody>
</table>

</details>

---

## 🧩 功能总览

### 工作区与会话

| 功能 | 设置位置 | 使用说明 | 默认状态 |
| --- | --- | --- | --- |
| **工作区按最新会话排序** | 基础微调 | 按最新活跃会话时间给工作区排序，空工作区自动沉底。切回手动排序不受影响。 | 关闭 |
| **运行中的工作区优先** | 基础微调 | 把有会话正在运行的工作区排到前面（手动置顶的除外），跑完自动归位。 | 关闭 |
| **工作区文件夹置顶按钮** | 基础微调 | 悬停工作区行或打开右键菜单，点击图钉就能把常用工作区固定在顶部。 | 关闭 |
| **工作区背景颜色** | 基础微调 | 右键打开「工作区外观」或 Alt + 单击工作区行，统一设置工作区标题、所属会话和展开/收起行的背景颜色。 | 关闭 |
| **当前会话高亮** | 基础微调 | 给当前会话添加独立高亮边框，支持自定义颜色或跟随主题，不覆盖工作区背景色。 | 关闭 |
| **工作区自定义图标** | 基础微调 | Alt + 单击工作区，选择 24 个矢量图标或 8 个预设 Emoji。最后一行有 8 个「＋」，可分别保存自定义 Emoji，供各工作区选用。再次点击选中的 Emoji 可修改或清空该格。 | 关闭 |
| **查看消息的准确发送时间** | 基础微调 | 点击消息旁的时间，查看发送日期和精确到秒的本地时间。再次点击恢复原样。 | 关闭 |
| **无预设工作区启动对话** | 基础微调 | 在工作区菜单里新增「不在工作区中工作」，用临时目录直接开聊，省去新建项目的麻烦。 | 关闭 |
| **增强会话搜索** | 基础微调 | DSH 0.4.0-alpha.1 及更早版本可点放大镜或按 `Ctrl+K` 搜索历史会话，按「我的消息 / AI / 图片文件名」筛选并跳转原文。自 0.4.0-alpha.2 起使用 DSH 原生搜索。 | 关闭 |
| **会话内快速搜索** | 基础微调 | 按 `Ctrl+F` / `⌘F` 在当前对话里查文字，`Enter` / `Shift+Enter` 跳转，`Esc` 关闭。 | 关闭 |
| **侧边栏已归档会话增加永久删除选项** | 基础微调 | 在已归档会话的右键菜单里直接「永久删除」，不用再先取消归档。 | 关闭 |
| **归档会话自动清理** | 基础微调 | 定期清理超过宽限期的已归档会话，可随时查看占用空间并先做一次演练预览。 | 关闭 |

### 输入与附件

| 功能 | 设置位置 | 使用说明 | 默认状态 |
| --- | --- | --- | --- |
| **提示词暂存** | 基础微调 | `Ctrl/Cmd+S` 暂存或恢复纯文本。每次暂存成功后，本机会保留该会话最近 10 条草稿。若输入框更新或暂存箱清理失败，会保留恢复副本，条数可能暂时超过 10 条。含附件或粘贴卡片时不清空草稿。与独立暂存插件同时使用时请只启用一套快捷键。 | 关闭 |
| **拖拽调整输入框高度** | 基础微调 | 点击输入框右上角的展开按钮，再上下拖动顶部横条调整高度。 | 关闭 |
| **智能列表续写** | 基础微调 | 换行时自动续写编号或项目符号。 | 关闭 |
| **交换发送和换行快捷键** | 基础微调 | 改成 `Enter` 换行、`Shift+Enter` 发送。 | 关闭 |
| **输入框回形针上传按钮** | 基础微调 | 在输入框工具栏放一个回形针按钮，一键唤起文件上传。 | 关闭 |
| **文件引用转附件卡片** | 基础微调 | 把拖入文件产生的 `@文件` 文字变成输入框上方的附件卡片，支持竖版卡片和横向胶囊两种样式。 | 关闭 |
| **大段粘贴转附件** | 基础微调 | 粘贴长文本或代码时自动收成附件卡片，支持预览、编辑和自动识别后缀。发送时可选择展开原文或只传文件路径。 | 关闭 |

### 提示词与追问

| 功能 | 设置位置 | 使用说明 | 默认状态 |
| --- | --- | --- | --- |
| **提示词预设** | 基础微调 | 输入框旁一键打开预设面板，内置 24 条常用模板（思考 / 学习 / 工程 / 执行），支持搜索、收藏和增删改。 | 关闭 |
| **提示词润色** | 基础微调 | 点击「润色」自动优化当前草稿，支持「自然表达 / 要点清单 / 开发任务」三种风格，可指定模型、微调和一键撤销。 | 关闭 |
| **智能追问建议** | 基础微调 | 回复完成后自动生成 1–3 条下一步提问建议，可显示在回复下方或空输入框内（按 `Tab` 填入），只填草稿不自动发送。 | 关闭 |
| **划词追问** | 基础微调 | 选中回复里的任意文字点「追问」，在浮窗里独立展开提问和流式回答，不打断主对话、不执行工具。 | 关闭 |

> 两项追问功能都支持「精简模式」（默认，只带少量上下文）、「独立模型」和「缓存优先」（沿用主会话完整上下文，长对话可能更耗费额度），在设置里按需切换即可。

### 模型与输出

| 功能 | 设置位置 | 使用说明 | 默认状态 |
| --- | --- | --- | --- |
| **模型列表折叠分组与收藏** | 基础微调 | 按供应商折叠模型菜单，把常用模型收藏到顶部，自动记住展开状态。 | 关闭 |
| **推理等级连续滑条** | 基础微调 | 用可点击拖拽的连续滑条代替下拉菜单，内置星云、马赛克、霓虹、极光 4 种风格和多种滑块/配色。 | 关闭 |
| **丝滑流式输出** | 基础微调 | 让 AI 回复逐字流畅吐出，保留代码高亮、公式和图表，支持实时 / 均衡 / 丝滑三档节奏与自动滚动。 | 关闭 |
| **缓存命中率精度** | 基础微调 | 统计栏和用量详情里的缓存命中率多显示到两位小数。 | 关闭 |

### 权限、连接与存储

| 功能 | 设置位置 | 使用说明 | 默认状态 |
| --- | --- | --- | --- |
| **移除启用完全权限提示** | 基础微调 | 手动切换「完全权限」时直接生效，跳过每次弹出的确认框。 | 关闭 |
| **连接器状态与日志** | 基础微调 | 查看 MCP 服务器的连接状态和运行日志。 | 关闭 |
| **局域网访问** | 基础微调 | 生成二维码和访问密码，手机连同一个 Wi-Fi 扫码就能直接用 DSH。 | 关闭 |
| **编辑 AGENTS.md** | 基础微调 | 在设置里直接编辑全局或 DSH 专用的 `AGENTS.md`，支持预览和字节统计。 | 本机按需 |
| **磁盘空间分析** | 存储空间 | 看看 DSH 和工作区到底是谁占了硬盘，按分类和大文件排行，支持一键打开或定位文件夹。 | 本机只读 |

### 通知与提示音

| 功能 | 设置位置 | 使用说明 | 默认状态 |
| --- | --- | --- | --- |
| **桌面通知** | 通知与提示音 | 完成、请求权限、等待回复三类事件可分别设通知时机，点击通知直接跳回对应会话。 | 关闭 |
| **任务栏未读数量角标** | 通知与提示音 | （仅 Windows）在任务栏图标右上角显示未读和待处理会话总数（`1–9` / `9+`），支持现场演示预览。 | 关闭 |
| **后台任务栏闪烁** | 通知与提示音 | （仅 Windows）完成、请求权限、等待回复三类事件可分别控制任务栏闪烁提醒。 | 关闭 |
| **提示音与自定义音频库** | 通知与提示音 | 为三类事件分别挑提示音、调音量；内置 6 款合成音效，也支持上传自己的音频文件。 | 无 |

### 上下文与设置

| 功能 | 设置位置 | 使用说明 | 默认状态 |
| --- | --- | --- | --- |
| **时间上下文控制** | 基础微调 | 决定给模型传完整时间、精简成单行日期，还是干脆去掉以省 Token、提高缓存命中率。 | 默认 |
| **上下文注入规则管理** | 上下文注入 | 查看每次请求塞了哪些系统提示和运行时上下文（带 Token 估算），支持逐项开关和添加自定义规则。 | 按需启用 |
| **设置项实时搜索** | 全局效率 | 设置页顶部搜索框，输入中英文关键词即可直达并高亮对应开关。 | 常驻 |
| **版本检测与更新记录** | 关于 DSH | 查看当前 DSH 版本与运行环境，检查新版本、阅读双语更新日志，一键复制更新命令。 | 常驻 |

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

- [dsh-prompt-stash](https://github.com/Wine-Red/dsh-prompt-stash) 的分会话暂存栈与恢复操作；[dsh-workspace-style](https://github.com/moonmoonCL/dsh-workspace-style) 的工作区图标定位与蒙版方案。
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
