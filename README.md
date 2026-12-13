# dsh-tweakeroo

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)
[![CI](https://github.com/Joey0609/dsh-tweakeroo/actions/workflows/ci.yml/badge.svg)](https://github.com/Joey0609/dsh-tweakeroo/actions/workflows/ci.yml)
[![Node.js](https://img.shields.io/badge/Node.js-%3E%3D20-339933.svg)](https://nodejs.org/)
[![DSH](https://img.shields.io/badge/DeepSeek%20Harness-%3E%3D0.2.0--rc.1-4b6bfb.svg)](https://github.com/deepseek-ai)

**一个插件，实现一整套 DeepSeek Harness（DSH）体验增强。**
受 *Tweakeroo* 启发，`dsh-tweakeroo` 将日常高频的侧边栏整理、无工作区对话、大段粘贴转附件、星空推理等级滑条、丝滑流式输出、局域网扫码访问、桌面通知与提示音、上下文注入规则、归档自动清理与设置搜索等功能全部**独立内置**在一个零外部依赖的插件中，统一收口到 **「设置 → 更多设置 / More Settings」**。

> **All-in-one modular quality-of-life tweaks for DeepSeek Harness.**
> Every feature is built-in (zero external plugin dependencies), **defaults to OFF with zero runtime overhead**, and supports live Chinese / English (`ctx.locale`) switching.

---

## 核心设计原则

- **一个插件搞定全部常用微调**：无需同时安装和维护 7–8 个分散插件，避免槽位冲突与重复开销。
- **全部默认关闭、零开销**：未开启的功能不挂 DOM 监听、不包装渲染插槽、不订阅会话状态；关闭开关立即无痕还原原生行为。
- **完全自包含、零外部插件依赖**：流式引擎、Paste Dock、星空推理滑条、局域网代理与内置二维码、通知与提示音、上下文注入、归档清理均为独立实现。
- **原生级交互与双语体验**：接入 DSH 官方 `ctx.locale`（中/英实时切换），内置跨标签设置搜索，设置页采用可拖拽 Q 弹滑块与平滑折叠展开卡片。

---

## 功能总览

| 分类 | 功能 | 核心能力 | 默认状态 |
| --- | --- | --- | --- |
| **侧边栏微调** | 工作区按最新会话排序 | 按最近活跃会话自动重排工作区，空/不常用工作区沉底，手动排序模式保持原样 | 关闭 |
| **侧边栏微调** | 工作区文件夹置顶按钮 | 文件夹行置顶图标 + 右键菜单置顶/取消置顶，置顶项固定列表顶部 | 关闭 |
| **会话增强** | 无预设工作区启动对话 | 下拉菜单新增「× 不在工作区中工作」，自动分配隔离临时目录、解锁输入框直接发送，支持自定义/重置目录 | 关闭 |
| **输入增强** | 大段粘贴转附件（Paste Dock） | 超长文本自动存至 `~/.dsh/tweakeroo/paste/`，自动识别 15+ 后缀，草稿用 `【字段1】` 占位，提交自动替换为原文或 `【字段1：文件地址】` | 关闭 |
| **模型控制** | 推理等级连续滑条（Effort Slider） | 复刻 `dsh-codex-effort-slider` 28px 星空胶囊滑条：22 颗前景星尘 + 8 颗远景视差星连续滑动、扫光/流星/最高档星尘爆发与 4 套星云配色 | 关闭 |
| **阅读体验** | 丝滑流式输出（Smooth Stream） | 自适应 `rAF` 打字机缓冲（实时/均衡/丝滑）、CSS Custom Highlight 对数渐入、弹簧跟随滚动、思考过程折叠策略 | 关闭 |
| **数据维护** | 归档会话自动清理（Archive Cleaner） | 定时扫描并清理超过宽限期的已归档会话，支持演练模式（Dry-run）、宽限期/间隔配置与手动清理 | 关闭 |
| **局域网访问** | 局域网扫码访问（LAN Access） | 仅开放至本地局域网，默认端口 `3081` 自动回退 `3082–3090`，内置二维码、可选页面密码，验证后免配对直达 DSH | 关闭 |
| **提醒与音效** | 桌面通知（Desktop Notifications） | 轮次完成、申请权限、等待回复三类通知统一支持「关闭 / 仅在未聚焦时 / 始终」三档滑块，内置「测试通知」按钮，点击通知直达会话 | 关闭 |
| **提醒与音效** | 提示音管理（Sound Manager） | **任务完成 / 请求权限 / 提问** 三个事件独立选音效（默认无），内置 6 款纯 Web Audio 合成音效 + 自定义本地音频上传管理 | 无 |
| **提示词控制** | 移除 `time-context` 注入 | 在 `agent/pre-step` 最外层拦截剥离时间上下文注入，减少提示词前缀抖动 | 关闭 |
| **提示词控制** | 上下文注入规则管理 | 查看所有系统提示词分段与运行时上下文（含 Token 估算），单独启停并追加自定义 `system` / `runtime-context` 规则 | 按需启用 |
| **效率体验** | 设置项实时搜索 | 「更多设置」顶部跨标签搜索框，支持中英文标题与关键词检索，点击一键跳转并高亮定位目标卡片 | 常驻 |

---

## 详细功能说明

### 一、基础微调（General）

1. **工作区按最新会话排序**
   - 当侧边栏排序方式处于「最近更新」时，根据每个工作区下最新可见会话的活动时间排序，长期未用的空工作区自动沉底。
   - 切换回「手动排序」时自动恢复并保持原有手动顺序。

2. **工作区文件夹置顶按钮**
   - 在侧边栏工作区文件夹行与右键上下文菜单中提供置顶/取消置顶操作。
   - 置顶的工作区按置顶顺序固定在最上方，不受沉底排序影响。

3. **移除 `time-context` 注入**
   - 自动在 `agent/pre-step` 洋葱中间件最外层（`dsh-time-context` 之外）剥离每次对话步骤注入的时间上下文，提升提示词前缀缓存命中率。

4. **允许无预设工作区启动对话**
   - 在工作区选择下拉菜单的 `+ 添加工作区...` 正下方新增 **`× 不在工作区中工作`**。
   - 点击后自动在临时目录分配独立子文件夹，以未分组方式启动对话，顶部芯片显示「不在工作区中工作」并直接解锁输入框，不再强制弹出工作区选择器。
   - 支持自定义临时目录（支持系统目录选择器「浏览」、保存、重置默认），输入框与当前/默认目录一致时自动禁用对应按钮。

5. **大段粘贴转附件（Paste Dock）**
   - 粘贴达到字符数（300 / 800 / 1500 / 3000）或行数（8 / 15 / 30 / 50 行）阈值的纯文本时，自动保存至 `~/.dsh/tweakeroo/paste/`，不污染项目工作区。
   - **自动内容格式识别**：自动识别 `json / html / svg / xml / sql / py / ts / js / css / ps1 / sh / yml / md / log / csv` 并设置对应后缀，普通文本默认 `.txt`。
   - **精简占位与双提交模式**：草稿内统一插入 `【字段1】`、`【字段2】`… 占位符，顶部展示对应字段卡片（可预览/编辑/展开/删除）；支持两种提交替换模式：
     - **替换为原文（默认）**：提交时自动替换为完整粘贴文本，直接送入提示词，无需模型额外读文件；
     - **替换为文件地址**：提交时自动替换为 `【字段1：文件地址】`。

6. **推理等级连续滑条（Effort Slider）**
   - 复刻 `dsh-codex-effort-slider` 视觉与动效，在模型菜单「推理等级」行下方渲染 28px 星空胶囊滑条，支持点击定位与连续拖拽（Off 档保持官方灰）。
   - **连续流动星空与能量特效**：22 颗前景星尘 + 8 颗远景视差小星按黄金比分布从右向左持续滑动，通过 Web Animations `playbackRate` 随档位平滑加速，辅以能量扫光、四角星光微闪、偶发流星与最高档星尘爆发。
   - 支持 **4 套星云配色方案**（默认星云 / 清透青蓝 / 暖色星芒 / 落日琥珀）、**3 种滑块形状**（圆角方块 / 圆形 / 菱形）及星空粒子开关。

7. **丝滑流式输出（Smooth Stream）**
   - 原地包装 `assistant-step` 渲染器，完整保留 DSH 原生 Markdown、代码高亮、公式、Mermaid 与工具卡片。
   - 支持 **实时 / 均衡 / 丝滑** 三档节奏预设。
   - 基于浏览器原生 **CSS Custom Highlight API** 实现零 DOM 改写的对数渐入效果。
   - 支持弹簧阻尼底部跟随滚动（用户上滑立即让权）、思考过程输出中/完成后策略（保持默认 / 折叠 / 展开）及系统减弱动画偏好（跟随系统 / 强制平滑 / 强制关闭）。

8. **定时自动清理已归档会话（Archive Cleaner）**
   - 实时统计已归档会话数量、可清理数量与预计释放空间。
   - 支持**演练模式（Dry-run）**（仅统计不真删）、**宽限期**（1 小时 / 24 小时 / 3 天 / 7 天）、**检查间隔**（10 / 30 / 60 分钟）以及一键演练扫描 / 立即清理。

9. **局域网访问（LAN Access）**
   - 纯本地局域网 HTTP / SSE / WebSocket 反向代理（不含公网隧道），默认关闭不占用端口。
   - **自定义端口与自动回退**：默认 `3081`，若端口被占用则依次自动顺延 `3082–3090`。
   - **可选页面密码 + 免配对直入**：支持设置/清除页面访问密码（加盐 `scrypt` 哈希 + HMAC 签名 Cookie），通过验证后自动换取本机 DSH 会话，无需额外设备配对。
   - 内置零依赖矢量二维码与一键复制地址，支持多网卡 IP 切换。

---

### 二、通知与提示音（Notifications & Sounds）

1. **桌面通知**
   - **轮次完成通知** / **申请权限通知** / **等待回复通知** 三项均统一提供「关闭 / 仅在未聚焦时 / 始终」三档滑块。
   - 标题栏内置**「测试通知」**按钮，一键验证桌面通知权限与弹窗效果；点击通知可自动聚焦窗口并跳转至对应会话。

2. **提示音管理（三类事件独立配置，默认均为「无」）**
   - **任务完成提示音** / **请求权限提示音** / **提问提示音** 各自独立选择音效，均带一键**试听**按钮。
   - 内置 6 款纯 Web Audio API 合成音效：**清脆叮咚 / 双音提示 / 轻点水滴 / 柔和木琴 / 清晰警示 / 悠扬铃声**。
   - 支持**提示音触发时机**（始终播放 / 仅未聚焦时）与 **0%–100% 音量滑块**。

3. **自定义提示音库**
   - 支持上传本地 `.mp3 / .wav / .ogg / .m4a / .webm` 音频（≤ 5 MB），持久化保存在 `~/.dsh/tweakeroo/sounds/`，可随时试听、绑定或删除。

---

### 三、上下文注入（Context Injection）

- 实时检视每次请求装配的 **系统提示词分段（System Sections）** 与 **运行时上下文（Runtime Contexts）**，展示预估 Token 数并支持逐项开关。
- 支持添加、启用/停用、删除自定义注入规则，可选注入目标为 `system` 或 `runtime-context`。

---

## 安装与开发

### 通过 npm 安装（发布到 npm 后）

```bash
dsh plugin --profile web add dsh-tweakeroo
```

### 通过 GitHub Release 压缩包安装

```bash
dsh plugin --profile web add https://github.com/Joey0609/dsh-tweakeroo/releases/latest/download/dsh-tweakeroo.tgz
```

### 从本地源码安装

```bash
git clone https://github.com/Joey0609/dsh-tweakeroo.git
cd dsh-tweakeroo
npm run build
dsh plugin --profile web add ./
```

### 常用脚本

```bash
npm run build           # 构建 lib/index.js 与 lib/client.js（零第三方构建依赖）
npm run check           # 语法校验
npm test                # 构建并运行全部单元测试（node:test）
npm run upstreams:check # 对比 upstreams.json 与本地市场目录，检查上游灵感插件是否有更新
```

### 本地数据目录

所有持久化数据均保存在用户主目录 `~/.dsh/` 下，绝不污染项目工作区：

- `~/.dsh/tweakeroo.json`：宿主端设置（`removeTimeContext`、上下文注入规则、自定义临时目录、归档清理配置）
- `~/.dsh/tweakeroo/temp-workspaces/`：默认的无工作区临时对话目录
- `~/.dsh/tweakeroo/paste/`：Paste Dock 自动保存的大段粘贴文本（自动识别后缀）
- `~/.dsh/tweakeroo/sounds/`：用户上传的自定义提示音文件
- `~/.dsh/tweakeroo/lan-access.json`：局域网访问端口与加密密码配置

---

## 致谢与上游参考

`dsh-tweakeroo` 的部分功能灵感来自 DeepSeek Harness 社区优秀插件，详见 [`upstreams.json`](./upstreams.json)：

- `dsh-smooth-stream` (Laplace-bit) & `dsh-plugin-smooth-stream` (SpookySandwich)
- `dsh-injection-manager` (AkiNoYo-desu)
- `dsh-auto-archive-cleaner` (jhy20030306)
- `dsh-paste-dock` (drscrewdriver)
- `dsh-codex-effort-slider` (Microqian2th)

---

## 开源协议

本项目遵循 [MIT License](./LICENSE) 开源协议。
