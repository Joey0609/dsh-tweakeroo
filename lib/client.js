// Built entry for dsh-tweakeroo browser client half (DSH __ModuleLoader__ format).
// Do not edit directly — edit files under src/client/ and run `node scripts/build.mjs`.
window.__ModuleLoader__.load({
  id: "dsh-tweakeroo",
  factory: (require) => {
    var module = { exports: {} };
    var exports = module.exports;
    const TWEAKEROO_VERSION = "1.1.3";

    let React = null;
    try {
      const mod = typeof require === "function" ? require("react") : null;
      React = mod && mod.default ? mod.default : mod;
    } catch {
      React = null;
    }

    let ReactDOM = null;
    try {
      const domMod = typeof require === "function" ? require("react-dom") : null;
      ReactDOM = domMod && domMod.default ? domMod.default : domMod;
    } catch {
      ReactDOM = null;
    }

    // --- src/client/core/services.js ---
    // Shared Cordis service resolution and HTTP helpers for dsh-tweakeroo client.

    // React.memo / React.forwardRef components are objects with $$typeof/type/render,
    // not plain functions; treat both function and memo/forwardRef components as wrappable.
    function isReactComponent(value) {
      if (typeof value === 'function') return true
      if (value !== null && typeof value === 'object') {
        return '$$typeof' in value || typeof value.type === 'function' || typeof value.render === 'function'
      }
      return false
    }

    /**
     * Safely resolve a Cordis service from `ctx.reflect`, `ctx.get`, or direct property access.
     */
    function serviceOf(ctx, serviceName) {
      if (ctx === null || ctx === undefined) return undefined
      try {
        const reflected = ctx.reflect?.get?.(serviceName, false)
        if (reflected !== undefined && reflected !== null) return reflected
      } catch {
        // Fall through to ctx.get / direct property lookup.
      }
      try {
        const fetched = ctx.get?.(serviceName)
        if (fetched !== undefined && fetched !== null) return fetched
      } catch {
        // Fall through to direct property lookup.
      }
      try {
        return ctx[serviceName]
      } catch {
        return undefined
      }
    }

    /**
     * Return the current window origin when valid, or an empty string for relative requests.
     */
    function apiOrigin(win) {
      const w = win ?? (typeof window !== 'undefined' ? window : undefined)
      return typeof w?.location?.origin === 'string' && w.location.origin !== 'null'
        ? w.location.origin
        : ''
    }

    /**
     * POST JSON to a local-only plugin endpoint, optionally consuming streamed NDJSON progress frames.
     */
    // Local-only editor and storage routes can be absent while the Host still runs an older bundle.
    async function localPluginRequest(path, body, english, signal, onProgress) {
      const response = await fetch(`${apiOrigin()}${path}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal,
      })
      const label = (zh, en) => english ? en : zh
      function fail(message) {
        const error = new Error(message)
        error.status = response.status
        throw error
      }
      if ([404, 405].includes(response.status)) fail(label('插件接口未加载，请完全退出并重启 DSH。', 'Plugin endpoint unavailable. Quit and restart DSH.'))
      if (response.status === 401) fail(label('登录已失效，请重新连接 DSH。', 'Authentication expired. Reconnect to DSH.'))
      if (response.status === 403) fail(label('仅限本机访问', 'Local access only'))
      const streaming = onProgress && response.ok && response.headers.get('content-type')?.startsWith('application/x-ndjson')
      const result = await (streaming ? readPluginProgress(response, onProgress) : response.json()).catch(error => {
        if (signal?.aborted) throw error
        return null
      })
      if (typeof result?.ok !== 'boolean') throw new Error(label(`插件响应无效（HTTP ${response.status}）`, `Invalid plugin response (HTTP ${response.status})`))
      if (!response.ok && result.ok) throw new Error(`HTTP ${response.status}`)
      return result
    }

    async function readPluginProgress(response, onProgress) {
      const reader = response.body.getReader()
      const decoder = new TextDecoder()
      let pending = ''
      try {
        while (true) {
          const { done, value } = await reader.read()
          pending += decoder.decode(value, { stream: !done })
          const frames = pending.split('\n')
          pending = done ? '' : frames.pop()
          for (const line of frames) {
            if (!line.trim()) continue
            const frame = JSON.parse(line)
            if (typeof frame?.ok === 'boolean') return frame
            if (frame?.progress) onProgress(frame.progress)
          }
          if (done) return null
        }
      } finally {
        await reader.cancel().catch(() => {})
        reader.releaseLock()
      }
    }

    /**
     * Send a GET request to a plugin API route and return parsed JSON, or `null` on failure.
     */
    async function apiGet(path, fetchFn, win) {
      const w = win ?? (typeof window !== 'undefined' ? window : undefined)
      const fetcher = typeof fetchFn === 'function'
        ? fetchFn
        : (typeof w?.fetch === 'function' ? w.fetch.bind(w) : (typeof fetch === 'function' ? fetch : null))
      if (!fetcher) return null
      try {
        const res = await fetcher(`${apiOrigin(w)}${path}`, { method: 'GET' })
        if (!res || !res.ok) return null
        return await res.json()
      } catch {
        return null
      }
    }

    /**
     * Send a JSON POST request to a plugin API route and return parsed JSON, or `null` on failure.
     */
    async function apiPost(path, body, fetchFn, win) {
      const w = win ?? (typeof window !== 'undefined' ? window : undefined)
      const fetcher = typeof fetchFn === 'function'
        ? fetchFn
        : (typeof w?.fetch === 'function' ? w.fetch.bind(w) : (typeof fetch === 'function' ? fetch : null))
      if (!fetcher) return null
      try {
        const res = await fetcher(`${apiOrigin(w)}${path}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body ?? {}),
        })
        if (!res || !res.ok) return null
        return await res.json()
      } catch {
        return null
      }
    }

    // --- src/client/locales/zh.js ---
    // Chinese (zh) locale dictionary for dsh-tweakeroo.

    const LOCALE_ZH = Object.freeze({
      'section.label': '更多设置',
      'history.name': '增强会话搜索',
      'history.desc': '在侧栏按标题、消息正文和图片文件名查找会话。',
      'history.includeUser': '搜索我的消息',
      'history.includeAssistant': '搜索 AI 回复',
      'history.includeTools': '搜索工具输出',
      'history.includeArchived': '包含已归档会话',
      'history.highlight': '关键词高亮',
      'history.scope': '搜索范围',
      'history.allWorkspaces': '全部工作区',
      'history.current': '当前工作区',
      'history.index': '本机搜索索引',
      'history.rebuild': '重建索引',
      'history.cleared': '已重置，搜索时重建',
      'history.all': '综合',
      'history.user': '我的消息',
      'history.title': '标题',
      'history.assistant': 'AI',
      'history.tool': '工具',
      'history.image': '图片',
      'history.archived': '已归档',
      'history.busy': '搜索中…',
      'history.empty': '没有匹配结果',
      'history.noWorkspace': '当前会话未关联工作区',
      'history.partial': '部分会话未能读取',
      'history.error': '增强搜索暂不可用',
      'history.notLoaded': '增强搜索未加载，请重启 DSH',
      'history.auth': '增强搜索登录已失效，请重新连接 DSH',
      'history.localOnly': '增强搜索仅限本机使用',
      'history.native': '当前显示原生搜索结果',
      'history.more': '显示更多',
      'history.matches': '{n} 处匹配',
      'history.untitled': '未命名会话',
      'history.jumpError': '无法打开会话',
      'section.expand': '展开「{title}」',
      'section.collapse': '收起「{title}」',
      'tab.general': '基础微调',
      'tab.notify': '通知与提示音',
      'tab.notifyCompact': '通知音效',
      'tab.contextCompact': '上下文',
      'tab.smooth': '流式体验',
      'tab.context': '上下文注入',
      'tab.instructions': '编辑 AGENTS.md',
      'tab.storage': '存储空间',
      'instructions.index': '共享指令与 DSH 专用指令',
      'storage.index': '磁盘空间分析',
      'storage.copy': '复制完整路径',
      'storage.open': '打开文件',
      'storage.folder': '打开文件夹',
      'storage.folderDone': '已打开文件夹',
      'storage.folderError': '打开文件夹失败',
      'storage.restartHost': '插件宿主版本过旧，请更新并重启 DSH',
      'storage.reveal': '打开所在文件夹',
      'storage.copyDone': '已复制完整路径',
      'storage.openDone': '已打开文件',
      'storage.revealDone': '已打开所在文件夹',
      'storage.copyError': '复制失败',
      'storage.openError': '打开文件失败',
      'storage.revealError': '打开文件夹失败',
      'storage.noDesktop': '当前环境不支持打开本机文件',
      'storage.confirmOpen': '该文件可能运行程序，确认打开？',
      'storage.cancelled': '扫描已取消',
      'storage.cumulative': '累计',
      'storage.lastScan': '上次扫描',
      'storage.unsaved': '扫描结果未能保存到本机',
      'storage.partial': '仅统计已扫描部分',
      'storage.homeUnavailable': '无法访问 DSH 主目录',
      'storage.workspaceUnavailable': '无法访问工作区目录',
      'storage.skip.links': '链接',
      'storage.skip.special': '特殊文件',
      'storage.skip.permission': '权限不足',
      'storage.skip.changed': '路径已变更或消失',
      'storage.skip.unreadable': '读取失败',
      'storage.skip.limit': '达到 100 万项上限',
      'storage.skip.depth': '超过 24 层目录',
      'followups.title': '智能追问建议',
      'followups.position': '显示位置',
      'followups.tail': '回复下方',
      'followups.input': '输入框',
      'followups.count': '建议数量',
      'followups.mode': '追问模式',
      'followups.compact': '精简模式',
      'followups.cache': '缓存优先',
      'followups.custom': '独立模型',
      'followups.warning': '额外发送完整会话上下文，缓存未命中时费用可能较高',
      'followups.model': '追问模型',
      'followups.choose': '选择模型',
      'followups.context': '默认上下文',
      'followups.selection': '仅选中',
      'followups.recent': '近五轮',
      'followups.all': '全部',
      'followups.effort': '推理强度',
      'followups.lowest': '最低可用',
      'followups.inherit': '跟随模型',
      'followups.low': '低',
      'followups.medium': '中',
      'followups.high': '高',
      'followups.contextSide': '单侧上下文（字符）',
      'followups.contextTotal': '历史上下文（字符）',
      'followups.maxTokens': '最大输出 Token',
      'followups.timeout': '请求超时（秒）',
      'followups.dismiss': '隐藏本轮追问建议',
      'followups.effortShort': '推理',
      'followups.lowestShort': '最低',
      'followups.inheritShort': '跟随',
      'followups.unknown': '缓存未报告',
      'followups.hit': '缓存命中',
      'followups.copy': '复制原文',
      'followups.copied': '已复制',
      'followups.copyFailed': '复制失败',
      'followups.cost': '每轮完成后额外调用模型',
      'selection.title': '划词追问',
      'selection.cost': '发送追问时额外调用模型',
      'selection.index': '选区浮窗问答',
      'tab.about': '关于 DSH',
      'tab.archive': '归档清理',

      'demo.locale': 'zh',
      'demo.label': '查看「{title}」演示',
      'demo.sort-recency': '最近活跃的工作区排在前面。',
      'demo.sort-running': '会话运行时工作区前移，结束后归位。',
      'demo.folder-pin': '将常用文件夹固定在顶部。',
      'demo.quick-attach': '点击回形针直接选取文件。',
      'demo.enter-newline': 'Enter 换行，Shift + Enter 发送。',
      'demo.smart-list': '换行时自动续写列表。',
      'demo.time-context': '保留、精简或移除日期信息。',
      'demo.session-search': '搜索会话正文和图片文件名。',
      'demo.followup-suggestions': '选择追问建议，填入草稿。',
      'demo.selection-followup': '选中文字，在浮窗中追问。',
      'demo.instructions': '预览并保存指令修改。',
      'demo.archive-cleaner': '定时清理已过宽限期的归档。',
      'demo.attach-cards': '将输入框里的 @文件 引用转为独立附件卡片。',
      'demo.temp-workspace': '无需选择项目，直接开始临时对话。',
      'demo.paste-dock': '把粘贴的长文本转为可编辑附件。',
      'demo.prompt-presets': '一键插入常用提示词。',
      'demo.prompt-polish': '润色草稿，预览后再填入。',
      'demo.effort-slider': '拖动滑条切换推理等级。',
      'demo.smooth-stream': '让回复文字更平稳地显示。',
      'demo.lan-access': '同一 Wi-Fi 下扫码访问 DSH。',
      'demo.taskbar-badge': '在 Windows 任务栏图标右上角显示未读会话数。',

      // General tab
      'general.recentSort.title': '工作区按最新会话排序',
      'general.runningFirst.title': '运行中的工作区优先',
      'general.runningFirst.desc': '有会话运行的工作区排在手动置顶项之后，结束后恢复原排序。',
      'general.recentSort.desc': '最近更新模式下按最新会话排序，手动排序不受影响。',
      'general.pinButton.title': '工作区文件夹置顶按钮',
      'general.pinButton.desc': '在文件夹行和右键菜单添加置顶按钮，置顶项固定顶部。',
      'general.quickAttach.title': '输入框回形针上传按钮',
      'general.quickAttach.desc': '在输入框「+」按钮右侧添加同款圆形回形针按钮，点击直接选择文件上传。',
      'general.quickAttach.tooltip': '上传文件',
      'general.smartList.title': '智能列表续写',
      'general.cacheHit.title': '缓存命中率精度',
      'general.fullAccess.title': '移除启用完全权限提示',
      'general.fullAccess.saveError': '无法在本机保存完全权限提示设置。',
      'general.fullAccess.switchError': '未能切换到完全权限。',
      'general.fullAccess.desc': '在本机输入栏的权限菜单中选择完全权限时，跳过风险确认弹窗。',
      'demo.full-access': '从输入栏直接切换到完全权限。',
      'general.cacheHit.desc': '根据实际输入量计算会话缓存命中率，在统计栏和用量详情中保留两位小数。',
      'general.archiveDelete.title': '侧边栏已归档会话增加永久删除选项',
      'general.archiveDelete.desc': '在左侧边栏的已归档会话上显示删除按钮和菜单项，删除前需确认。',
      'demo.archive-delete': '在“取消归档”下方增加“永久删除”。',
      'demo.cache-hit': '会话缓存命中率保留两位小数。',
      'general.connectorMonitor.title': '连接器状态与日志',
      'general.connectorMonitor.desc': '在插件的连接器列表中显示 MCP 服务器的实时连接状态和运行日志入口。',
      'demo.connector-monitor': '在连接器列表中查看 MCP 状态和日志。',
      'general.sessionFind.title': '会话内快速搜索',
      'general.sessionFind.desc': '按 Ctrl+F 搜索当前会话，Enter 跳到下一处，Shift+Enter 跳到上一处，Esc 关闭搜索栏。',
      'demo.session-find': '按 Ctrl+F 在当前会话中查找并高亮匹配内容。',
      'general.smartList.desc': '在列表项后换行，自动补上下一个编号或项目符号。',
      'general.enterForNewline.title': '交换发送和换行快捷键',
      'general.enterForNewline.desc': '在消息输入框中按 Enter 换行，按 Shift + Enter 发送消息。',
      'general.attachCards.title': '文件引用转附件卡片',
      'general.attachCards.desc': '拖入文件或文件夹时，将原本行内的 @文件 引用显示为输入框上方的独立附件卡片。可选竖向文档卡片或横向紧凑胶囊。',
      'general.attachCards.styleLabel': '卡片样式',
      'general.attachCards.styleDesc': '选择输入框上方附件卡片的展示外观，切换后实时生效。',
      'general.attachCards.styleClaude': '竖向文档卡片',
      'general.attachCards.styleCompact': '横向紧凑胶囊',
      'general.attachCards.dropTitle': '文件或图片拖动到此处即可添加',
      'general.attachCards.dropLimits': '图片限制：最多 {count} 张，每张 {size}',
      'general.attachCards.dropDisabled': '当前无法添加附件',
      'general.attachCards.uploading': '上传中…',
      'general.attachCards.failed': '上传失败，点击重试',
      'general.attachCards.localRef': '本地文件',
      'general.attachCards.folderRef': '文件夹',
      'general.attachCards.remove': '移除附件',
      'general.attachCards.previewClose': '关闭预览',
      'general.tempWs.title': '允许无预设工作区启动对话',
      'general.tempWs.desc': '下拉菜单新增「不在工作区中工作」，自动创建临时目录并直接对话。',
      'general.tempWs.newBtn': '新建临时对话',
      'general.tempWs.creating': '创建中…',
      'general.tempWs.customActive': '当前使用自定义临时目录',
      'general.tempWs.defaultDir': '默认目录：{dir}',
      'general.tempWs.saved': '已保存临时目录',
      'general.tempWs.reset': '已重置为默认目录',
      'general.tempWs.browse': '浏览',
      'general.tempWs.save': '保存',
      'general.tempWs.resetBtn': '重置默认',

      'general.paste.title': '大段粘贴转附件',
      'general.paste.desc': '超长粘贴自动存至 ~/.dsh/tweakeroo/paste/，并显示可编辑附件卡片。',
      'general.paste.minChars': '字符数阈值',
      'general.paste.minCharsDesc': '达到此字符数时转为附件。',
      'general.paste.minLines': '行数阈值',
      'general.paste.minLinesDesc': '达到此行数时转为附件。',
      'general.paste.linesUnit': '{n} 行',
      'general.paste.badgeFormat': '草稿内徽标格式',
      'general.paste.badgeFormatDesc': '@路径 可直接作为文件引用；方括号更紧凑。',
      'general.paste.submitMode': '提交替换模式',
      'general.paste.submitModeDesc': '草稿内用【字段1】占位；提交时直接替换为原文或文件地址。',
      'general.paste.submitMode.inline': '替换为原文',
      'general.paste.submitMode.filePath': '替换为文件地址',

      'general.effort.title': '推理等级连续滑条',
      'general.effort.desc': '在模型菜单推理等级下方展示星空胶囊滑条，支持点击与拖拽切换。',
      'general.effort.style': '滑轨视觉风格',
      'general.effort.styleDesc': '切换星空胶囊风格。',
      'general.effort.style.codex': '默认星云',
      'general.effort.style.mosaic': '马赛克',
      'general.effort.style.neon': '霓虹',
      'general.effort.style.aurora': '极光',
      'general.effort.knob': '滑块形状',
      'general.effort.knobDesc': '调整白色滑块的外形。',
      'general.effort.knob.pill': '圆角方块',
      'general.effort.knob.circle': '圆形',
      'general.effort.knob.diamond': '菱形',
      'general.effort.accent': '星云配色方案',
      'general.effort.accentDesc': '切换星云胶囊渐变与档位配色。',
      'general.effort.accent.violet': '默认星云',
      'general.effort.accent.cyan': '清透青蓝',
      'general.effort.accent.pink': '暖色星芒',
      'general.effort.accent.amber': '落日琥珀',
      'general.effort.starfield': '星空粒子与星芒',
      'general.effort.starfieldDesc': '在渐变轨道内显示远景小星、四角星芒与高档位光晕。',

      'general.timeCtx.title': '时间上下文',
      'general.timeCtx.desc': '默认保留原文，简化为单行紧凑日期（约 46 字符），或完全移除。',
      'general.timeCtx.modeDefault': '默认',
      'general.timeCtx.modeCompact': '简化',
      'general.timeCtx.modeRemove': '移除',

      // Smooth stream tab
      'smooth.enabled.title': '丝滑流式输出',
      'smooth.enabled.desc': '自适应打字机缓冲，减少流式输出跳动感。',
      'smooth.preset.title': '平滑节奏预设',
      'smooth.preset.desc': '实时低延迟，均衡推荐，丝滑更柔和。',
      'smooth.preset.realtime': '实时',
      'smooth.preset.balanced': '均衡',
      'smooth.preset.silky': '丝滑',
      'smooth.fade.title': '对数渐入效果',
      'smooth.fade.desc': '新输出文字以柔和渐入方式显现。',
      'smooth.scroll.title': '接管底部平滑跟随滚动',
      'smooth.scroll.desc': '弹簧阻尼跟随底部，上滑自动让权。',
      'smooth.thinkRunning.title': '思考过程（输出中）',
      'smooth.thinkRunning.desc': '输出中默认展开或折叠。',
      'smooth.thinkSettled.title': '思考过程（完成后）',
      'smooth.thinkSettled.desc': '输出结束后保持展开或自动折叠。',
      'smooth.fold.expanded': '展开',
      'smooth.fold.collapsed': '折叠',
      'smooth.fold.keepExpanded': '保持展开',
      'smooth.fold.autoCollapse': '自动折叠',
      'smooth.motion.title': '系统减弱动画偏好',
      'smooth.motion.desc': '跟随系统或强制启停平滑动画。',
      'smooth.motion.auto': '跟随系统',
      'smooth.motion.forceSmooth': '强制平滑',
      'smooth.motion.forceReduced': '强制关闭',

      // Context rules tab
      'context.loading': '正在读取上下文注入列表…',
      'context.timeCtx.desc': '控制 time-context：默认保留、简化为紧凑日期行或完全移除。',
      'context.runtimeHeading': '运行时上下文（{n}）',
      'context.systemHeading': '系统提示词段落（{n}）',
      'context.customHeading': '自定义注入规则（{n}）',
      'context.refresh': '刷新',
      'context.raw': '原文',
      'context.collapse': '收起',
      'context.empty': '（空内容）',
      'context.noRuntime': '暂无已捕获的运行时上下文',
      'context.noRuntimeDesc': '发送一条消息或点击刷新后即可列出当前装配的上下文段落。',
      'context.noSystem': '暂无已捕获的系统提示词段落',
      'context.noSystemDesc': '发送一条消息或点击刷新后即可列出全部系统提示词段落。',
      'context.delete': '删除',
      'context.ruleNamePlaceholder': '规则名称（如：中文简洁回复）',
      'context.ruleTextPlaceholder': '要注入到上下文的规则正文…',
      'context.addRule': '添加注入规则',

      // Archive cleaner tab
      'archive.loading': '正在读取归档会话状态…',
      'archive.total': '已归档 {n}',
      'archive.eligible': '可清理 {n}',
      'archive.inGrace': '宽限期保护 {n}',
      'archive.reclaimable': '可释放 {size}',
      'archive.rescan': '刷新扫描',
      'archive.delete.action': '永久删除',
      'archive.delete.title': '你确定要删除这个会话吗？',
      'archive.delete.warning': '‘{name}’ 将会永久失去！（真的很久！）',
      'archive.delete.cancel': '取消',
      'archive.delete.pending': '正在删除…',
      'archive.delete.busy': '会话仍被占用，请在任务结束并重启 DSH 后重试。',
      'archive.delete.stale': '会话已更改或已取消归档，请刷新后重试。',
      'archive.delete.unsupported': '无法安全删除此会话的存储格式。',
      'archive.delete.cleanup': '会话日志已删除，部分索引未清理，请重启 DSH。',
      'archive.delete.failed': '无法确认删除结果，请刷新后检查。',
      'archive.enabled.title': '定时自动清理已归档会话',
      'archive.enabled.desc': '按间隔清理过期归档，不触碰活跃会话。',
      'archive.dryRun.title': '演练模式',
      'archive.dryRun.desc': '仅统计不删文件，确认无误后再关闭。',
      'archive.grace.title': '后悔期（宽限时间）',
      'archive.grace.desc': '归档满指定时长后才允许清理。',
      'archive.grace.1h': '1 小时',
      'archive.grace.24h': '24 小时',
      'archive.grace.72h': '3 天',
      'archive.grace.168h': '7 天',
      'archive.interval.title': '定时检查间隔',
      'archive.interval.desc': '后台检查归档集合的周期。',
      'archive.interval.10m': '10 分钟',
      'archive.interval.30m': '30 分钟',
      'archive.interval.60m': '60 分钟',
      'archive.manual.title': '手动执行',
      'archive.manual.desc': '可先演练预览，再立即清理。',
      'archive.manual.dryRunBtn': '演练预览',
      'archive.manual.cleanBtn': '立即清理过期归档',
      'archive.notice.dryRun': '演练完成：发现 {count} 个已过宽限期的归档会话（预计可释放 {size}）。',
      'archive.notice.cleaned': '清理完成：已删除 {count} 个过期归档会话，释放 {size}。',

      // DOM enhancers
      'pin.action': '置顶工作区',
      'pin.unpin': '取消置顶工作区',
      'tempWs.menuItem': '不在工作区中工作',
      'paste.close': '关闭',
      'paste.save': '保存修改',
      'paste.expand': '展开回输入框原文',
      'paste.remove': '移除附件',
      'paste.meta': '{chars}字·{lines}行',
      'paste.subtitle': '粘贴的文本',
      'paste.fieldName': '字段{n}',

      // Notifications & Sounds tab
      'notify.defaultSessionTitle': '当前对话',
      'notify.desktop.sectionTitle': '桌面通知',
      'notify.desktop.requestPerm': '授权桌面通知',
      'notify.desktop.permDenied': '桌面通知权限已被拒绝，请在浏览器/系统设置中允许',
      'notify.desktop.turnComplete': '轮次完成通知',
      'notify.desktop.turnCompleteDesc': '本轮回复完成后发送桌面提醒的时机。',
      'notify.desktop.modeOff': '关闭',
      'notify.desktop.modeUnfocused': '仅在未聚焦时',
      'notify.desktop.modeAlways': '始终',
      'notify.desktop.approval': '申请权限通知',
      'notify.desktop.approvalDesc': '需要批准工具或命令时提醒。',
      'notify.desktop.question': '等待回复通知',
      'notify.desktop.questionDesc': '模型提问等待回复时提醒。',
      'notify.desktop.testBtn': '测试通知',
      'notify.desktop.testTitle': '测试通知 · dsh-tweakeroo',
      'notify.desktop.testBody': '桌面通知工作正常。',
      'notify.desktop.testSent': '已发送测试通知',
      'notify.desktop.testUnsupported': '当前环境不支持桌面通知',
      'notify.badge.title': '任务栏未读数量角标',
      'notify.badge.desc': '在 Windows 任务栏图标右上角叠加深黑数字角标，复用 DSH 原生未读与待处理交互并按会话数去重（超过 9 显示 9+）。',
      'notify.badge.demoBtn': '演示角标',
      'notify.badge.demoRunning': '演示中…',
      'notify.badge.demoPlaying': '正在任务栏依次演示 1 → 2 → 3…',
      'notify.badge.demoDone': '已完成任务栏角标演示',
      'notify.badge.demoUnsupported': '当前环境不支持任务栏角标',
      'notify.flash.title': '后台任务栏闪烁',
      'notify.flash.turnComplete': '轮次完成',
      'notify.flash.approval': '申请权限',
      'notify.flash.question': '等待回复',
      'notify.desktop.turnCompleteTitle': '对话回复已完成',
      'notify.desktop.turnCompleteBody': '「{session}」已完成本轮回复',
      'notify.desktop.approvalTitle': '需要权限批准',
      'notify.desktop.approvalBody': '「{session}」正在等待你的操作批准',
      'notify.desktop.questionTitle': '等待你的回复',
      'notify.desktop.questionBody': '「{session}」向你提出了一个问题',

      'notify.sounds.sectionTitle': '提示音管理',
      'notify.sounds.turnComplete': '任务完成提示音',
      'notify.sounds.turnCompleteDesc': '本轮回复完成时播放。',
      'notify.sounds.approval': '请求权限提示音',
      'notify.sounds.approvalDesc': '请求工具或命令批准时播放。',
      'notify.sounds.question': '提问提示音',
      'notify.sounds.questionDesc': '模型提问等待回复时播放。',
      'notify.sounds.trigger': '提示音触发时机',
      'notify.sounds.triggerDesc': '关闭、仅在未聚焦时或始终播放。',
      'notify.sounds.volume': '提示音量',
      'notify.sounds.volumeDesc': '调节提示音播放音量。',
      'notify.sounds.preview': '试听',
      'notify.sounds.customGroup': '自定义音频',
      'notify.sounds.libraryTitle': '自定义提示音库',
      'notify.sounds.libraryDesc': '支持 mp3 / wav / ogg / m4a / webm（≤ 5 MB），存于 ~/.dsh/tweakeroo/sounds/。',
      'notify.sounds.uploadBtn': '上传音频',
      'notify.sounds.uploading': '上传中…',
      'notify.sounds.uploaded': '已上传：{name}',
      'notify.sounds.uploadFailed': '音频上传失败，请检查文件格式与大小。',
      'notify.sounds.tooLarge': '音频文件不能超过 5 MB。',
      'notify.sounds.empty': '暂未上传自定义音频，点击右上角「上传音频」即可添加。',

      'notify.soundPreset.none': '无',
      'notify.soundPreset.chime': '清脆叮咚',
      'notify.soundPreset.ding-dong': '双音提示',
      'notify.soundPreset.droplet': '轻点水滴',
      'notify.soundPreset.marimba': '柔和木琴',
      'notify.soundPreset.alert': '清晰警示',
      'notify.soundPreset.bell': '悠扬铃声',

      // LAN Access card
      'lan.title': '局域网访问',
      'lan.desc': '开放到局域网，设备连接同一 Wi-Fi 扫码即可访问。',
      'lan.scanHint': '设备扫码打开',
      'lan.copyTip': '点击复制地址',
      'lan.copied': '已复制',
      'lan.portTitle': '监听端口',
      'lan.portDesc': '默认 3081，被占用时依次顺延（{range}）。',
      'lan.portFallbackUsed': '端口 {preferred} 已被占用，已自动回退到 {bound}。',
      'lan.applyPort': '保存',
      'lan.portSaved': '端口已更新为 {port}',
      'lan.passwordTitle': '页面密码',
      'lan.passwordEnabled': '页面进入密码',
      'lan.passwordDisabled': '未设置密码，扫码后直接进入主页。',
      'lan.passwordPlaceholder': '输入密码（至少 {min} 位）',
      'lan.showPassword': '显示密码',
      'lan.hidePassword': '隐藏密码',
      'lan.savePassword': '保存',
      'lan.clearPassword': '清除',
      'lan.passwordTooShort': '密码至少需要 {min} 位。',
      'lan.passwordSaved': '访问密码已更新，旧会话需重新验证。',
      'lan.passwordCleared': '已清除密码，现在可直接扫码进入主页。',

      // Prompt Polish
      'polish.title': '提示词润色',
      'polish.desc': '在输入框工具栏添加一键润色按钮，支持预览微调、填入与一键撤销。',
      'polish.styleTitle': '默认润色风格',
      'polish.styleDesc': '可在结果预览栏随时一键切换重新生成。',
      'polish.style.concise': '自然表达',
      'polish.style.structured': '要点清单',
      'polish.style.engineering': '开发任务',
      'polish.modelTitle': '润色所用模型',
      'polish.modelDesc': '默认跟随 DSH 当前默认模型，也可单独指定更快的模型。',
      'polish.modelAuto': '跟随默认模型',
      'polish.modelAutoNamed': '跟随默认（{model}）',
      'polish.customTitle': '附加偏好指令（可选）',
      'polish.customDesc': '附加在润色系统指令末尾，如固定输出语言或语气要求。',
      'polish.customPlaceholder': '例如：优先使用中文，保持简短直接',
      'polish.btnLabel': '润色',
      'polish.btnTooltip': '润色当前输入框草稿',
      'polish.loadingShort': '润色中',
      'polish.undo': '撤销润色',
      'polish.undoTooltip': '恢复润色前的原始草稿',
      'polish.sheetTitle': '提示词润色预览',
      'polish.loading': '正在调用模型润色草稿…',
      'polish.cancel': '取消',
      'polish.close': '关闭',
      'polish.retry': '重试',
      'polish.regenerate': '重新生成',
      'polish.copy': '复制',
      'polish.copied': '已复制',
      'polish.apply': '填入输入框',
      'polish.errorUnavailable': '润色服务暂不可用',
      'polish.errorGeneric': '润色失败，原草稿未被改动。',

      // Prompt Presets
      'presets.title': '提示词预设',
      'presets.desc': '在输入框「+」按钮旁添加同款圆形快捷按钮，一键选择内置或自定义提示词预设并插入草稿。',
      'presets.insertModeTitle': '插入方式',
      'presets.insertModeDesc': '选择点击预设时是追加到当前草稿末尾，还是直接替换草稿。',
      'presets.mode.append': '追加到末尾',
      'presets.mode.replace': '替换草稿',
      'presets.showBuiltinsTitle': '显示内置精选模板',
      'presets.showBuiltinsDesc': '附带 {n} 条来自 dsh-prompt 的思考、学习、工程与执行结构化模板。',
      'presets.customHeading': '我的自定义预设（{n}）',
      'presets.categoryLabel': '预设分类',
      'presets.searchPlaceholder': '搜索提示词预设…',
      'presets.newBtn': '新建',
      'presets.newTitle': '新建提示词预设',
      'presets.editTitle': '编辑提示词预设',
      'presets.editBtn': '编辑',
      'presets.deleteBtn': '删除',
      'presets.save': '保存',
      'presets.cancel': '取消',
      'presets.addCustomBtn': '添加预设',
      'presets.namePlaceholder': '预设名称（如：代码审查清单）',
      'presets.bodyPlaceholder': '输入可复用的提示词正文…',
      'presets.empty': '未找到匹配的提示词预设。',
      'presets.pin': '收藏置顶',
      'presets.unpin': '取消收藏',
      'presets.hideBuiltins': '隐藏内置',
      'presets.showBuiltins': '显示内置',
      'presets.count': '共 {n} 条',
      'presets.cat.all': '全部',
      'presets.cat.pinned': '收藏',
      'presets.cat.mine': '我的',
      'presets.cat.thinking': '思考',
      'presets.cat.learning': '学习',
      'presets.cat.engineering': '工程',
      'presets.cat.execution': '执行',
      'presets.cat.writing': '写作',
      'presets.cat.custom': '自定义',

      // About DSH tab
      'about.subtitle': 'DeepSeek 官方 AI 智能体工作台',
      'about.currentVersion': '当前版本',
      'about.platform': '平台',
      'about.homepage': '项目主页',
      'about.checkUpdate': '检查更新',
      'about.checking': '检查中…',
      'about.changelogTitle': '版本更新记录',
      'about.refresh': '刷新',
      'about.badgeLatest': '最新',
      'about.badgeCurrent': '当前',
      'about.badgePrerelease': '预览版',
      'about.badgeAlpha': '开发者预览版',
      'about.badgeBeta': 'Beta',
      'about.desktopManagedHint': '当前 DSH 由桌面应用托管，请使用主界面更新提示升级或下载官方安装包。',
      'about.restartRequiredHint': '宿主尚未加载最新版本服务，重启一次 DeepSeek Harness 后即可显示本机版本与完整检查更新。',
      'about.upToDate': '已是最新版本',
      'about.updateAvailable': '有新版本 {version}',
      'about.modalTitle': '选择版本',
      'about.close': '关闭',
      'about.viewOnGithub': '在 GitHub 查看',
      'about.copyCmd': '复制更新命令',
      'about.copiedCmd': '已复制',
      'about.fetchError': '拉取更新记录失败：{error}',
      'about.noReleases': '暂无版本更新记录。',
      'about.emptyNotes': '该版本未附带更新说明。',

      // Settings search
      'search.placeholder': '搜索设置项…',
      'search.clear': '清除搜索',
      'search.empty': '未找到与「{query}」匹配的设置项。',
    })

    // --- src/client/locales/en.js ---
    // English (en) locale dictionary for dsh-tweakeroo.

    const LOCALE_EN = Object.freeze({
      'section.label': 'More Settings',
      'history.name': 'Enhanced session search',
      'history.desc': 'Find sessions by title, message text and image filename in the sidebar.',
      'history.includeUser': 'Search my messages',
      'history.includeAssistant': 'Search AI replies',
      'history.includeTools': 'Search tool output',
      'history.includeArchived': 'Include archived sessions',
      'history.highlight': 'Highlight matches',
      'history.scope': 'Search scope',
      'history.allWorkspaces': 'All workspaces',
      'history.current': 'Current workspace',
      'history.index': 'Local search index',
      'history.rebuild': 'Rebuild index',
      'history.cleared': 'Reset; rebuilds on search',
      'history.all': 'Top',
      'history.user': 'Mine',
      'history.title': 'Titles',
      'history.assistant': 'AI',
      'history.tool': 'Tools',
      'history.image': 'Images',
      'history.archived': 'Archived',
      'history.busy': 'Searching…',
      'history.empty': 'No matches',
      'history.noWorkspace': 'No workspace for this session',
      'history.partial': 'Some sessions could not be read',
      'history.error': 'Enhanced search unavailable',
      'history.notLoaded': 'Enhanced search not loaded. Restart DSH.',
      'history.auth': 'Authentication expired. Reconnect to DSH.',
      'history.localOnly': 'Enhanced search is only available locally.',
      'history.native': 'Showing built-in results',
      'history.more': 'Show more',
      'history.matches': '{n} matches',
      'history.untitled': 'Untitled session',
      'history.jumpError': 'Could not open session',
      'section.expand': 'Expand {title}',
      'section.collapse': 'Collapse {title}',
      'tab.general': 'General',
      'tab.notify': 'Alerts',
      'tab.notifyCompact': 'Alerts',
      'tab.contextCompact': 'Context',
      'tab.smooth': 'Smooth Stream',
      'tab.context': 'Context',
      'tab.instructions': 'Edit AGENTS.md',
      'tab.storage': 'Storage',
      'instructions.index': 'Shared and DSH-specific instructions',
      'storage.index': 'Disk usage analysis',
      'storage.copy': 'Copy full path',
      'storage.open': 'Open file',
      'storage.reveal': 'Show in folder',
      'storage.copyDone': 'Full path copied',
      'storage.openDone': 'File opened',
      'storage.revealDone': 'Folder opened',
      'storage.copyError': 'Copy failed',
      'storage.openError': 'Could not open file',
      'storage.folder': 'Open folder',
      'storage.folderDone': 'Folder opened',
      'storage.folderError': 'Could not open folder',
      'storage.restartHost': 'Outdated plugin host. Update and restart DSH.',
      'storage.revealError': 'Could not open folder',
      'storage.noDesktop': 'Opening local files is unavailable',
      'storage.confirmOpen': 'Opening this file may run a program. Continue?',
      'storage.cancelled': 'Scan cancelled',
      'storage.cumulative': 'Total so far',
      'storage.lastScan': 'Last scan',
      'storage.unsaved': 'Could not save this scan locally',
      'storage.partial': 'Partial results',
      'storage.homeUnavailable': 'Cannot access DSH home',
      'storage.workspaceUnavailable': 'Cannot access workspace folder',
      'storage.skip.links': 'Links',
      'storage.skip.special': 'Special files',
      'storage.skip.permission': 'Access denied',
      'storage.skip.changed': 'Moved or missing',
      'storage.skip.unreadable': 'Read errors',
      'storage.skip.limit': '1,000,000 entry limit reached',
      'storage.skip.depth': 'Deeper than 24 levels',
      'followups.title': 'Follow-up suggestions',
      'followups.position': 'Display position',
      'followups.tail': 'Below reply',
      'followups.input': 'Input box',
      'followups.count': 'Suggestions per reply',
      'followups.mode': 'Follow-up mode',
      'followups.compact': 'Compact',
      'followups.cache': 'Prefer cache',
      'followups.custom': 'Separate model',
      'followups.warning': 'Extra full-context request. Cache misses may cost more.',
      'followups.model': 'Follow-up model',
      'followups.choose': 'Select model',
      'followups.context': 'Default context',
      'followups.selection': 'Selection only',
      'followups.recent': 'Last five turns',
      'followups.all': 'All',
      'followups.effort': 'Reasoning effort',
      'followups.lowest': 'Lowest available',
      'followups.inherit': 'Inherit',
      'followups.low': 'Low',
      'followups.medium': 'Medium',
      'followups.high': 'High',
      'followups.contextSide': 'Characters per side',
      'followups.contextTotal': 'History characters',
      'followups.maxTokens': 'Max output tokens',
      'followups.timeout': 'Timeout (s)',
      'followups.dismiss': 'Hide suggestions for this turn',
      'followups.effortShort': 'Effort',
      'followups.lowestShort': 'Min',
      'followups.inheritShort': 'Auto',
      'followups.unknown': 'Cache not reported',
      'followups.hit': 'Cache hit',
      'followups.copy': 'Copy original',
      'followups.copied': 'Copied',
      'followups.copyFailed': 'Copy failed',
      'followups.cost': 'Extra model call after each completed turn',
      'selection.title': 'Ask about selection',
      'selection.cost': 'Extra model call per question',
      'selection.index': 'Floating Q&A',
      'tab.about': 'About DSH',
      'tab.archive': 'Archive Cleaner',

      'demo.locale': 'en',
      'demo.label': 'View demo: {title}',
      'demo.sort-recency': 'Show recently updated workspaces first.',
      'demo.sort-running': 'Workspaces move up while sessions run and return when finished.',
      'demo.folder-pin': 'Keep favorite folders at the top.',
      'demo.quick-attach': 'Pick files with the paperclip.',
      'demo.enter-newline': 'Enter for a new line, Shift + Enter to send.',
      'demo.smart-list': 'Continue lists on a new line.',
      'demo.time-context': 'Keep, shorten or omit the date.',
      'demo.session-search': 'Search messages and image filenames.',
      'demo.followup-suggestions': 'Add a suggested question to your draft.',
      'demo.selection-followup': 'Ask about selected text in a pop-up.',
      'demo.instructions': 'Preview and save your edits.',
      'demo.archive-cleaner': 'Clear archives after the grace period.',
      'demo.attach-cards': 'Show inline @file references as separate attachment cards.',
      'demo.temp-workspace': 'Start a temporary chat without picking a project.',
      'demo.paste-dock': 'Turn long pastes into editable attachments.',
      'demo.prompt-presets': 'Insert saved prompts in one click.',
      'demo.prompt-polish': 'Preview edits before applying them to your draft.',
      'demo.effort-slider': 'Drag to adjust reasoning effort.',
      'demo.smooth-stream': 'Make replies appear more smoothly.',
      'demo.lan-access': 'Scan to open DSH on the same Wi-Fi.',
      'demo.taskbar-badge': 'Show unread session count on the Windows taskbar icon.',

      // General tab
      'general.recentSort.title': 'Sort Workspaces by Latest Session',
      'general.runningFirst.title': 'Prioritize Running Workspaces',
      'general.runningFirst.desc': 'Show workspaces with running sessions below pinned ones, then restore the usual order when finished.',
      'general.recentSort.desc': 'Sort by latest session in "Recently updated" mode; manual order unchanged.',
      'general.pinButton.title': 'Workspace Folder Pin Button',
      'general.pinButton.desc': 'Add pin controls to folder rows and context menus.',
      'general.quickAttach.title': 'Quick File Upload Button',
      'general.quickAttach.desc': 'Add a matching circular paperclip button right after "+" in the composer to pick files directly.',
      'general.quickAttach.tooltip': 'Upload files',
      'general.smartList.title': 'Smart List Continuation',
      'general.cacheHit.title': 'Cache Hit Precision',
      'general.fullAccess.title': 'Skip full access confirmation',
      'general.fullAccess.saveError': 'Could not save the full access preference on this device.',
      'general.fullAccess.switchError': 'Could not switch to Full access.',
      'general.fullAccess.desc': 'Skip the confirmation dialog when selecting Full access from the composer menu on this device.',
      'demo.full-access': 'Switch to Full access directly from the composer.',
      'general.cacheHit.desc': 'Calculate the session cache hit rate from input tokens and show two decimal places in the stats bar and usage details.',
      'general.archiveDelete.title': 'Add a permanent delete option to archived sessions in the sidebar',
      'general.archiveDelete.desc': 'Show a delete button and menu item for archived sessions in the left sidebar. Requires confirmation.',
      'demo.archive-delete': 'Add “Delete permanently” below “Unarchive”.',
      'demo.cache-hit': 'Show the session cache hit rate to two decimal places.',
      'general.connectorMonitor.title': 'Connector Status and Logs',
      'general.connectorMonitor.desc': 'Show live MCP server connection status and a button to open runtime logs in the Connectors list under Plugins.',
      'demo.connector-monitor': 'View MCP status and logs in the Connectors list.',
      'general.sessionFind.title': 'Quick Find in Session',
      'general.sessionFind.desc': 'Press Ctrl+F to search the current session, Enter for the next match, Shift+Enter for the previous match, and Esc to close.',
      'demo.session-find': 'Press Ctrl+F to find and highlight matches in this session.',
      'general.smartList.desc': 'Automatically insert the next number or bullet on a new line after a list item.',
      'general.enterForNewline.title': 'Swap Send and Newline Shortcuts',
      'general.enterForNewline.desc': 'In the message composer, press Enter for a new line and Shift + Enter to send the message.',
      'general.attachCards.title': 'File References as Attachment Cards',
      'general.attachCards.desc': 'Show dropped files and folders as individual cards above the composer instead of inline @file references. Choose vertical cards or compact horizontal pills.',
      'general.attachCards.styleLabel': 'Card Style',
      'general.attachCards.styleDesc': 'Choose how attachment cards appear above the composer; applies immediately.',
      'general.attachCards.styleClaude': 'Vertical Cards',
      'general.attachCards.styleCompact': 'Compact Horizontal Pills',
      'general.attachCards.dropTitle': 'Drop files or images here to add',
      'general.attachCards.dropLimits': 'Images: up to {count}, max {size} each',
      'general.attachCards.dropDisabled': 'Attachments unavailable right now',
      'general.attachCards.uploading': 'Uploading…',
      'general.attachCards.failed': 'Failed, click to retry',
      'general.attachCards.localRef': 'Local file',
      'general.attachCards.folderRef': 'Folder',
      'general.attachCards.remove': 'Remove attachment',
      'general.attachCards.previewClose': 'Close preview',
      'general.tempWs.title': 'Allow Starting Chat Without a Preset Workspace',
      'general.tempWs.desc': 'Add "Work without workspace" to the picker with an isolated temp folder.',
      'general.tempWs.newBtn': 'New Temp Chat',
      'general.tempWs.creating': 'Creating…',
      'general.tempWs.customActive': 'Using custom temp directory',
      'general.tempWs.defaultDir': 'Default directory: {dir}',
      'general.tempWs.saved': 'Temp directory saved',
      'general.tempWs.reset': 'Reset to default directory',
      'general.tempWs.browse': 'Browse',
      'general.tempWs.save': 'Save',
      'general.tempWs.resetBtn': 'Reset Default',

      'general.paste.title': 'Large Paste to Attachment (Paste Dock)',
      'general.paste.desc': 'Save large pastes to ~/.dsh/tweakeroo/paste/ as editable attachment cards.',
      'general.paste.minChars': 'Character Threshold',
      'general.paste.minCharsDesc': 'Convert pastes at or above this length.',
      'general.paste.minLines': 'Line Threshold',
      'general.paste.minLinesDesc': 'Convert pastes at or above this line count.',
      'general.paste.linesUnit': '{n} lines',
      'general.paste.badgeFormat': 'Draft Badge Format',
      'general.paste.badgeFormatDesc': '@path acts as a file reference; brackets are more compact.',
      'general.paste.submitMode': 'Submit Replacement Mode',
      'general.paste.submitModeDesc': 'Uses 【字段1】 placeholder in draft; expands to raw text or file path on submit.',
      'general.paste.submitMode.inline': 'Inline Text',
      'general.paste.submitMode.filePath': 'File Path',

      'general.effort.title': 'Reasoning Effort Slider',
      'general.effort.desc': 'Render a nebula starfield capsule slider under the model effort menu row.',
      'general.effort.style': 'Track Visual Style',
      'general.effort.styleDesc': 'Starfield nebula capsule style.',
      'general.effort.style.codex': 'Nebula',
      'general.effort.style.mosaic': 'Mosaic',
      'general.effort.style.neon': 'Neon',
      'general.effort.style.aurora': 'Aurora',
      'general.effort.knob': 'Thumb Shape',
      'general.effort.knobDesc': 'Choose the white slider thumb shape.',
      'general.effort.knob.pill': 'Squircle',
      'general.effort.knob.circle': 'Circle',
      'general.effort.knob.diamond': 'Diamond',
      'general.effort.accent': 'Nebula Color Scheme',
      'general.effort.accentDesc': 'Gradient theme for the slider bar and effort badge.',
      'general.effort.accent.violet': 'Nebula',
      'general.effort.accent.cyan': 'Ocean',
      'general.effort.accent.pink': 'Warm Star',
      'general.effort.accent.amber': 'Sunset',
      'general.effort.starfield': 'Starfield & Sparkles',
      'general.effort.starfieldDesc': 'Show distant stars, 4-point sparkles, and glow.',

      'general.timeCtx.title': 'Time Context (time-context)',
      'general.timeCtx.desc': 'Keep default, compact to a ~46-char date line, or remove completely.',
      'general.timeCtx.modeDefault': 'Default',
      'general.timeCtx.modeCompact': 'Compact',
      'general.timeCtx.modeRemove': 'Remove',

      // Smooth stream tab
      'smooth.enabled.title': 'Smooth Streaming',
      'smooth.enabled.desc': 'Adaptive typewriter buffering to reduce streaming jitter.',
      'smooth.preset.title': 'Smoothing Preset',
      'smooth.preset.desc': 'Realtime: low latency; Balanced: default; Silky: softer.',
      'smooth.preset.realtime': 'Realtime',
      'smooth.preset.balanced': 'Balanced',
      'smooth.preset.silky': 'Silky',
      'smooth.fade.title': 'Logarithmic Fade-in',
      'smooth.fade.desc': 'Softly fade in newly revealed text.',
      'smooth.scroll.title': 'Spring Bottom-Follow Scroll',
      'smooth.scroll.desc': 'Glide to bottom while streaming; yields on scroll up.',
      'smooth.thinkRunning.title': 'Thinking Block (Streaming)',
      'smooth.thinkRunning.desc': 'Expand or collapse while streaming.',
      'smooth.thinkSettled.title': 'Thinking Block (Completed)',
      'smooth.thinkSettled.desc': 'Keep open or auto-fold after completion.',
      'smooth.fold.expanded': 'Expanded',
      'smooth.fold.collapsed': 'Collapsed',
      'smooth.fold.keepExpanded': 'Keep Open',
      'smooth.fold.autoCollapse': 'Auto Fold',
      'smooth.motion.title': 'Reduced Motion Preference',
      'smooth.motion.desc': 'Follow OS or force smooth / off.',
      'smooth.motion.auto': 'Follow OS',
      'smooth.motion.forceSmooth': 'Force Smooth',
      'smooth.motion.forceReduced': 'Force Off',

      // Context rules tab
      'context.loading': 'Loading context injections…',
      'context.timeCtx.desc': 'Control time-context: keep default, compact date line, or remove.',
      'context.runtimeHeading': 'Runtime Contexts ({n})',
      'context.systemHeading': 'System Prompt Sections ({n})',
      'context.customHeading': 'Custom Injection Rules ({n})',
      'context.refresh': 'Refresh',
      'context.raw': 'Raw',
      'context.collapse': 'Hide',
      'context.empty': '(empty)',
      'context.noRuntime': 'No runtime contexts captured yet',
      'context.noRuntimeDesc': 'Send a message or click Refresh to inspect currently assembled runtime contexts.',
      'context.noSystem': 'No system prompt sections captured yet',
      'context.noSystemDesc': 'Send a message or click Refresh to inspect all assembled system sections.',
      'context.delete': 'Delete',
      'context.ruleNamePlaceholder': 'Rule name (e.g., Concise Replies)',
      'context.ruleTextPlaceholder': 'Context rule text to inject…',
      'context.addRule': 'Add Injection Rule',

      // Archive cleaner tab
      'archive.delete.action': 'Delete permanently',
      'archive.delete.title': 'Are you sure you want to delete this session?',
      'archive.delete.warning': '‘{name}’ will be lost forever! (A long time!)',
      'archive.delete.cancel': 'Cancel',
      'archive.delete.pending': 'Deleting…',
      'archive.delete.busy': 'Session in use. Wait for tasks to finish, then restart DSH and try again.',
      'archive.delete.stale': 'The session changed or was restored. Refresh and try again.',
      'archive.delete.unsupported': 'This session storage format cannot be safely deleted.',
      'archive.delete.cleanup': 'Session log deleted. Restart DSH to refresh incomplete indexes.',
      'archive.delete.failed': 'Could not confirm deletion. Refresh to check the result.',
      'archive.loading': 'Loading archived session status…',
      'archive.total': 'Archived {n}',
      'archive.eligible': 'Eligible {n}',
      'archive.inGrace': 'In Grace {n}',
      'archive.reclaimable': 'Reclaimable {size}',
      'archive.rescan': 'Rescan',
      'archive.enabled.title': 'Scheduled Archived-Session Cleanup',
      'archive.enabled.desc': 'Periodically remove expired archives; active sessions untouched.',
      'archive.dryRun.title': 'Dry-Run Mode (dryRun)',
      'archive.dryRun.desc': 'Preview eligible items without deleting files.',
      'archive.grace.title': 'Grace Period (Undo Window)',
      'archive.grace.desc': 'Minimum archived age before deletion.',
      'archive.grace.1h': '1h',
      'archive.grace.24h': '24h',
      'archive.grace.72h': '3d',
      'archive.grace.168h': '7d',
      'archive.interval.title': 'Check Interval',
      'archive.interval.desc': 'Background scan frequency.',
      'archive.interval.10m': '10 min',
      'archive.interval.30m': '30 min',
      'archive.interval.60m': '60 min',
      'archive.manual.title': 'Manual Run',
      'archive.manual.desc': 'Preview with Dry Run, or clean immediately.',
      'archive.manual.dryRunBtn': 'Dry Run',
      'archive.manual.cleanBtn': 'Clean Expired Archives',
      'archive.notice.dryRun': 'Dry run complete: {count} expired archived session(s) eligible ({size} reclaimable).',
      'archive.notice.cleaned': 'Cleanup complete: removed {count} expired archived session(s), reclaimed {size}.',

      // DOM enhancers
      'pin.action': 'Pin workspace',
      'pin.unpin': 'Unpin workspace',
      'tempWs.menuItem': 'Work without workspace',
      'paste.close': 'Close',
      'paste.save': 'Save',
      'paste.expand': 'Expand back to inline text',
      'paste.remove': 'Remove attachment',
      'paste.meta': '{chars}ch · {lines}L',
      'paste.subtitle': 'Pasted text',
      'paste.fieldName': 'Field {n}',

      // Notifications & Sounds tab
      'notify.defaultSessionTitle': 'Current chat',
      'notify.desktop.sectionTitle': 'Desktop Notifications',
      'notify.desktop.requestPerm': 'Grant Permission',
      'notify.desktop.permDenied': 'Notification permission denied — enable it in browser/OS settings',
      'notify.desktop.turnComplete': 'Turn Completion Notice',
      'notify.desktop.turnCompleteDesc': 'When to notify after a turn finishes.',
      'notify.desktop.modeOff': 'Off',
      'notify.desktop.modeUnfocused': 'Unfocused Only',
      'notify.desktop.modeAlways': 'Always',
      'notify.desktop.approval': 'Permission Request Notice',
      'notify.desktop.approvalDesc': 'Notify when awaiting tool/command approval.',
      'notify.desktop.question': 'Awaiting Reply Notice',
      'notify.desktop.questionDesc': 'Notify when the assistant asks a question.',
      'notify.desktop.testBtn': 'Test Notification',
      'notify.desktop.testTitle': 'Test Notification · dsh-tweakeroo',
      'notify.desktop.testBody': 'Desktop notifications are working.',
      'notify.desktop.testSent': 'Test notification sent',
      'notify.desktop.testUnsupported': 'Desktop notifications are not supported here',
      'notify.badge.title': 'Taskbar Unread Count Badge',
      'notify.badge.desc': 'Overlay a dark count badge on the Windows taskbar icon for native unread sessions and pending interactions, deduplicated per session (9+ above 9).',
      'notify.badge.demoBtn': 'Preview Badge',
      'notify.badge.demoRunning': 'Previewing…',
      'notify.badge.demoPlaying': 'Previewing 1 → 2 → 3 on the taskbar…',
      'notify.badge.demoDone': 'Taskbar badge preview finished',
      'notify.badge.demoUnsupported': 'Taskbar badge is unavailable in this environment',
      'notify.flash.title': 'Flash taskbar when unfocused',
      'notify.flash.turnComplete': 'Turn completed',
      'notify.flash.approval': 'Permission requested',
      'notify.flash.question': 'Waiting for reply',
      'notify.desktop.turnCompleteTitle': 'Response Completed',
      'notify.desktop.turnCompleteBody': '"{session}" finished responding',
      'notify.desktop.approvalTitle': 'Approval Required',
      'notify.desktop.approvalBody': '"{session}" is waiting for your approval',
      'notify.desktop.questionTitle': 'Input Needed',
      'notify.desktop.questionBody': '"{session}" asked you a question',

      'notify.sounds.sectionTitle': 'Sound Manager',
      'notify.sounds.turnComplete': 'Turn Complete Sound',
      'notify.sounds.turnCompleteDesc': 'Played when a turn completes.',
      'notify.sounds.approval': 'Permission Request Sound',
      'notify.sounds.approvalDesc': 'Played when approval is requested.',
      'notify.sounds.question': 'Question Sound',
      'notify.sounds.questionDesc': 'Played when the assistant asks a question.',
      'notify.sounds.trigger': 'Sound Trigger',
      'notify.sounds.triggerDesc': 'Play never, only when unfocused, or always.',
      'notify.sounds.volume': 'Volume',
      'notify.sounds.volumeDesc': 'Playback volume for notification sounds.',
      'notify.sounds.preview': 'Preview',
      'notify.sounds.customGroup': 'Custom Audio',
      'notify.sounds.libraryTitle': 'Custom Audio Library',
      'notify.sounds.libraryDesc': 'mp3 / wav / ogg / m4a / webm (≤ 5 MB) in ~/.dsh/tweakeroo/sounds/.',
      'notify.sounds.uploadBtn': 'Upload Audio',
      'notify.sounds.uploading': 'Uploading…',
      'notify.sounds.uploaded': 'Uploaded: {name}',
      'notify.sounds.uploadFailed': 'Audio upload failed. Check file format and size.',
      'notify.sounds.tooLarge': 'Audio file must be 5 MB or smaller.',
      'notify.sounds.empty': 'No custom audio uploaded yet. Click "Upload Audio" above to add one.',

      'notify.soundPreset.none': 'None',
      'notify.soundPreset.chime': 'Crisp Chime',
      'notify.soundPreset.ding-dong': 'Double Ding',
      'notify.soundPreset.droplet': 'Water Drop',
      'notify.soundPreset.marimba': 'Soft Marimba',
      'notify.soundPreset.alert': 'Clear Alert',
      'notify.soundPreset.bell': 'Gentle Bell',

      // LAN Access card
      'lan.title': 'LAN Access',
      'lan.desc': 'Expose to local Wi-Fi for device access via QR code.',
      'lan.scanHint': 'Scan with device to open',
      'lan.copyTip': 'Click to copy URL',
      'lan.copied': 'Copied',
      'lan.portTitle': 'Listen Port',
      'lan.portDesc': 'Defaults to 3081, auto-fallback across {range} if busy.',
      'lan.portFallbackUsed': 'Port {preferred} was busy; automatically fell back to {bound}.',
      'lan.applyPort': 'Save',
      'lan.portSaved': 'Port updated to {port}',
      'lan.passwordTitle': 'Page Password',
      'lan.passwordEnabled': 'Page entry password',
      'lan.passwordDisabled': 'No password set; scan opens the home page directly.',
      'lan.passwordPlaceholder': 'Password (min {min})',
      'lan.showPassword': 'Show password',
      'lan.hidePassword': 'Hide password',
      'lan.savePassword': 'Save',
      'lan.clearPassword': 'Clear',
      'lan.passwordTooShort': 'Password must be at least {min} characters.',
      'lan.passwordSaved': 'Password updated; existing sessions must re-verify.',
      'lan.passwordCleared': 'Password cleared; direct entry enabled.',

      // Prompt Polish
      'polish.title': 'Prompt Polish',
      'polish.desc': 'Add a one-click polish button in the composer toolbar with editable preview and undo.',
      'polish.styleTitle': 'Default Polish Style',
      'polish.styleDesc': 'Switch styles anytime right inside the preview sheet.',
      'polish.style.concise': 'Natural',
      'polish.style.structured': 'Structured',
      'polish.style.engineering': 'Dev Spec',
      'polish.modelTitle': 'Model Selection',
      'polish.modelDesc': 'Follows DSH default model, or pick a dedicated fast model.',
      'polish.modelAuto': 'Follow Default Model',
      'polish.modelAutoNamed': 'Follow Default ({model})',
      'polish.customTitle': 'Extra Preference (Optional)',
      'polish.customDesc': 'Appended to the polish instruction, e.g. tone or language preference.',
      'polish.customPlaceholder': 'e.g. Keep it concise and direct',
      'polish.btnLabel': 'Polish',
      'polish.btnTooltip': 'Polish current composer draft',
      'polish.loadingShort': 'Polishing',
      'polish.undo': 'Undo',
      'polish.undoTooltip': 'Restore draft before polishing',
      'polish.sheetTitle': 'Prompt Polish Preview',
      'polish.loading': 'Refining draft with model…',
      'polish.cancel': 'Cancel',
      'polish.close': 'Close',
      'polish.retry': 'Retry',
      'polish.regenerate': 'Regenerate',
      'polish.copy': 'Copy',
      'polish.copied': 'Copied',
      'polish.apply': 'Apply to Input',
      'polish.errorUnavailable': 'Prompt polish service unavailable',
      'polish.errorGeneric': 'Polish failed; your draft was not modified.',

      // Prompt Presets
      'presets.title': 'Prompt Presets',
      'presets.desc': 'Add a matching circular button next to "+" in the composer toolbar for one-click prompt preset insertion.',
      'presets.insertModeTitle': 'Insert Mode',
      'presets.insertModeDesc': 'Append the preset to the current draft or replace the draft directly.',
      'presets.mode.append': 'Append',
      'presets.mode.replace': 'Replace',
      'presets.showBuiltinsTitle': 'Show Built-in Templates',
      'presets.showBuiltinsDesc': 'Include {n} structured templates from dsh-prompt covering thinking, learning, engineering, and execution.',
      'presets.customHeading': 'Custom Presets ({n})',
      'presets.categoryLabel': 'Preset Category',
      'presets.searchPlaceholder': 'Search prompt presets…',
      'presets.newBtn': 'New',
      'presets.newTitle': 'New Prompt Preset',
      'presets.editTitle': 'Edit Prompt Preset',
      'presets.editBtn': 'Edit',
      'presets.deleteBtn': 'Delete',
      'presets.save': 'Save',
      'presets.cancel': 'Cancel',
      'presets.addCustomBtn': 'Add Preset',
      'presets.namePlaceholder': 'Preset title (e.g. Code Review)',
      'presets.bodyPlaceholder': 'Enter reusable prompt text…',
      'presets.empty': 'No matching prompt presets.',
      'presets.pin': 'Pin favorite',
      'presets.unpin': 'Unpin',
      'presets.hideBuiltins': 'Hide built-ins',
      'presets.showBuiltins': 'Show built-ins',
      'presets.count': '{n} presets',
      'presets.cat.all': 'All',
      'presets.cat.pinned': 'Pinned',
      'presets.cat.mine': 'Mine',
      'presets.cat.thinking': 'Thinking',
      'presets.cat.learning': 'Learning',
      'presets.cat.engineering': 'Engineering',
      'presets.cat.execution': 'Execution',
      'presets.cat.writing': 'Writing',
      'presets.cat.custom': 'Custom',

      // About DSH tab
      'about.subtitle': 'Official AI Agent Workbench by DeepSeek',
      'about.currentVersion': 'Current Version',
      'about.platform': 'Platform',
      'about.homepage': 'Homepage',
      'about.checkUpdate': 'Check for Updates',
      'about.checking': 'Checking…',
      'about.changelogTitle': 'Release Notes',
      'about.refresh': 'Refresh',
      'about.badgeLatest': 'Latest',
      'about.badgeCurrent': 'Current',
      'about.badgePrerelease': 'Pre-release',
      'about.badgeAlpha': 'Dev Preview',
      'about.badgeBeta': 'Beta',
      'about.desktopManagedHint': 'Managed by DeepSeek Harness Desktop. Use the app updater or download the official installer.',
      'about.restartRequiredHint': 'Host service not loaded yet. Restart DeepSeek Harness once to display local version and full update checks.',
      'about.upToDate': 'Up to date',
      'about.updateAvailable': 'Update {version}',
      'about.modalTitle': 'Select Version',
      'about.close': 'Close',
      'about.viewOnGithub': 'View on GitHub',
      'about.copyCmd': 'Copy Command',
      'about.copiedCmd': 'Copied',
      'about.fetchError': 'Failed to load releases: {error}',
      'about.noReleases': 'No release notes available yet.',
      'about.emptyNotes': 'No release notes provided for this version.',

      // Settings search
      'search.placeholder': 'Search settings…',
      'search.clear': 'Clear search',
      'search.empty': 'No settings matching "{query}".',
    })

    // --- src/client/core/i18n.js ---
    // Official DSH ctx.locale i18n bridge for dsh-tweakeroo.
    // Registers 'tweakeroo' namespace with { zh, en } and subscribes reactively to locale switches.



    const LOCALE_NS = 'tweakeroo'

    let activeLocaleService = null
    let boundTranslate = null

    function interpolate(template, vars) {
      if (!vars || typeof vars !== 'object') return template
      return String(template).replace(/\{(\w+)\}/g, (_, k) => (k in vars ? String(vars[k]) : `{${k}}`))
    }

    /**
     * Register the `tweakeroo` zh/en dictionaries with `ctx.locale` and return a disposer.
     */
    function bindLocale(ctx) {
      const locale = serviceOf(ctx, 'locale')
      activeLocaleService = locale ?? null
      boundTranslate = null
      if (!locale || typeof locale.register !== 'function') return () => {}

      let disposeReg = () => {}
      try {
        const d = locale.register(LOCALE_NS, { zh: LOCALE_ZH, en: LOCALE_EN })
        if (typeof d === 'function') disposeReg = d
      } catch (err) {
        if (!/already has locale/i.test(String(err?.message || err))) {
          try {
            const dZh = locale.register(LOCALE_NS, 'zh', LOCALE_ZH)
            const dEn = locale.register(LOCALE_NS, 'en', LOCALE_EN)
            disposeReg = () => {
              try { dEn?.() } catch { /* ignore */ }
              try { dZh?.() } catch { /* ignore */ }
            }
          } catch {
            // Ignore duplicate registration on hot reload.
          }
        }
      }

      if (typeof locale.bind === 'function') {
        try {
          boundTranslate = locale.bind(LOCALE_NS)
        } catch {
          boundTranslate = null
        }
      }

      return () => {
        boundTranslate = null
        activeLocaleService = null
        try { disposeReg() } catch { /* ignore */ }
      }
    }

    /**
     * Translate a locale key via the bound DSH locale service with local dictionary fallback.
     */
    function t(key, vars) {
      if (typeof boundTranslate === 'function') {
        try {
          const translated = boundTranslate(key, vars)
          if (typeof translated === 'string' && translated !== '' && translated !== key) {
            return interpolate(translated, vars)
          }
        } catch {
          // Fall through to local dictionary fallback.
        }
      }
      const snap = activeLocaleService?.getSnapshot?.()
      const lang = String(snap?.locale ?? snap?.active ?? snap?.language ?? 'zh').toLowerCase()
      const dict = lang.startsWith('en') ? LOCALE_EN : LOCALE_ZH
      const raw = dict[key] ?? LOCALE_ZH[key] ?? key
      return interpolate(raw, vars)
    }

    /**
     * Subscribe a React component to locale revision changes so translated labels re-render live.
     */
    function useLocaleRevision(R) {
      if (!R || typeof R.useSyncExternalStore !== 'function') {
        return 0
      }
      const service = activeLocaleService
      const hasService = Boolean(service && typeof service.subscribe === 'function')
      return R.useSyncExternalStore(
        (cb) => (hasService ? service.subscribe(cb) : () => {}),
        () => (hasService ? (service.getSnapshot?.()?.revision ?? 0) : 0),
      )
    }

    // --- src/client/core/host-pref-sync.js ---
    // Cross-origin client preference sync backed by Host ~/.dsh/tweakeroo.json.
    // Ensures Desktop Electron, localhost, and LAN/mobile browsers all share the same
    // tweak switches, pinned workspaces, custom prompt presets, and sound/UI settings.

    const HOST_PREFS_ROUTE = '/plugins/tweakeroo/settings'

    const SYNCED_PREF_KEYS = Object.freeze([
      'dsh-tweakeroo:settings',
      'dsh-tweakeroo:pinned-workspaces',
      'dsh-tweakeroo:smooth-stream',
      'dsh-tweakeroo:paste-dock',
      'dsh-tweakeroo:effort-slider',
      'dsh-tweakeroo:notify-sound',
      'dsh-tweakeroo:prompt-polish',
      'dsh-tweakeroo:prompt-presets',
    ])

    const SYNCED_KEY_SET = new Set(SYNCED_PREF_KEYS)

    // Detect whether a serialized local preference snapshot is strictly default/empty,
    // so a fresh or upgraded origin never seeds all-OFF defaults into Host clientPrefs.
    function isAllDefaultPrefSnapshot(key, rawValue) {
      if (typeof rawValue !== 'string' || rawValue.trim() === '') return true
      try {
        const parsed = JSON.parse(rawValue)
        if (key === 'dsh-tweakeroo:pinned-workspaces') {
          return !Array.isArray(parsed) || parsed.length === 0
        }
        if (!parsed || typeof parsed !== 'object') return true
        if (key === 'dsh-tweakeroo:settings') {
          return parsed.workspaceRecentSort !== true
            && parsed.workspaceRunningFirst !== true
            && parsed.workspacePinButton !== true
            && parsed.tempWorkspaceSession !== true
            && parsed.quickAttachButton !== true
            && parsed.smartList !== true
            && parsed.preciseCacheHit !== true
            && parsed.archiveDelete !== true
            && parsed.connectorMonitor !== true
            && parsed.sessionFind !== true
            && parsed.followupSuggestions !== true
            && parsed.followupPosition !== 'input'
            && parsed.enterForNewline !== true
            && parsed.claudeAttachmentCards !== true
            && (parsed.attachmentCardStyle === undefined || parsed.attachmentCardStyle === 'claude')
            && parsed.removeTimeContext !== true
            && (parsed.timeContextMode === undefined || parsed.timeContextMode === 'default')
        }
        if (key === 'dsh-tweakeroo:notify-sound') {
          return (parsed.turnCompleteNotify === undefined || parsed.turnCompleteNotify === 'off')
            && (parsed.approvalNotify === undefined || parsed.approvalNotify === 'off')
            && (parsed.questionNotify === undefined || parsed.questionNotify === 'off')
            && !parsed.turnCompleteFlash && !parsed.approvalFlash && !parsed.questionFlash
            && !parsed.taskbarBadge
            && (parsed.soundTurnComplete === undefined || parsed.soundTurnComplete === 'none')
            && (parsed.soundApproval === undefined || parsed.soundApproval === 'none')
            && (parsed.soundQuestion === undefined || parsed.soundQuestion === 'none')
        }
        if (key === 'dsh-tweakeroo:prompt-presets') {
          return parsed.enabled !== true
            && (!Array.isArray(parsed.customPresets) || parsed.customPresets.length === 0)
            && (!Array.isArray(parsed.pinnedIds) || parsed.pinnedIds.length === 0)
        }
        if (typeof parsed.enabled === 'boolean') {
          return parsed.enabled !== true
        }
        return false
      } catch {
        return true
      }
    }

    function mergeHostTimeContextIntoSettingsRaw(raw, hostSettings) {
      if (!hostSettings || typeof hostSettings !== 'object') return raw
      const hasMode = hostSettings.timeContextMode === 'default'
        || hostSettings.timeContextMode === 'compact'
        || hostSettings.timeContextMode === 'remove'
      const hasBool = typeof hostSettings.removeTimeContext === 'boolean'
      if (!hasMode && !hasBool) return raw
      const mode = hasMode ? hostSettings.timeContextMode : (hostSettings.removeTimeContext ? 'remove' : 'default')
      let base = {}
      if (typeof raw === 'string' && raw.trim() !== '') {
        try {
          const parsed = JSON.parse(raw)
          if (parsed && typeof parsed === 'object') base = parsed
        } catch { /* ignore */ }
      }
      const merged = {
        workspaceRecentSort: base.workspaceRecentSort === true,
        workspaceRunningFirst: base.workspaceRunningFirst === true,
        workspacePinButton: base.workspacePinButton === true,
        tempWorkspaceSession: base.tempWorkspaceSession === true,
        quickAttachButton: base.quickAttachButton === true,
        smartList: base.smartList === true,
        preciseCacheHit: base.preciseCacheHit === true,
        archiveDelete: base.archiveDelete === true,
        connectorMonitor: base.connectorMonitor === true,
        sessionFind: base.sessionFind === true,
        enterForNewline: base.enterForNewline === true,
        ...base,
        timeContextMode: mode,
        removeTimeContext: mode === 'remove',
      }
      return JSON.stringify(merged)
    }

    /**
     * Wrap browser `localStorage` so tweakeroo preference keys stay synchronized
     * with the Host while isolating listeners and quota failures.
     */
    function createHostSyncedStorage(rawStorage, rawWin, fetchFn) {
      const memoryFallback = new Map()
      const storageListeners = new Set()
      const pendingPatch = new Map()
      const userDirtyKeys = new Set()
      let hydrated = false
      let suppressPush = false
      let disposed = false
      let flushTimer = null
      let inflightHydrate = null

      function safeGet(key) {
        if (rawStorage && typeof rawStorage.getItem === 'function') {
          try {
            const val = rawStorage.getItem(key)
            if (val !== null && val !== undefined) return val
          } catch { /* fallback to memory */ }
        }
        return memoryFallback.has(key) ? memoryFallback.get(key) : null
      }

      function safeSetLocal(key, value) {
        const str = String(value)
        memoryFallback.set(key, str)
        if (rawStorage && typeof rawStorage.setItem === 'function') {
          try { rawStorage.setItem(key, str) } catch { /* ignore storage quota/privacy errors */ }
        }
      }

      function notifyStorage(key, newValue) {
        const event = { key, newValue }
        for (const fn of [...storageListeners]) {
          try { fn(event) } catch { /* isolate listener failures */ }
        }
      }

      let lastHydrateFailAt = 0
      let retryTimer = null
      let retryCount = 0

      function clearRetryTimer() {
        if (retryTimer !== null) {
          clearTimeout(retryTimer)
          retryTimer = null
        }
      }

      function scheduleRetry(delayMs) {
        if (disposed || retryTimer !== null) return
        retryTimer = setTimeout(() => {
          retryTimer = null
          if (disposed) return
          if (!hydrated) {
            void hydrateFromHost()
          } else if (pendingPatch.size > 0) {
            void flushPending()
          }
        }, Math.max(100, delayMs))
        if (typeof retryTimer?.unref === 'function') retryTimer.unref()
      }

      async function flushPending() {
        if (disposed || pendingPatch.size === 0) return
        const patch = {}
        for (const [k, v] of pendingPatch.entries()) {
          patch[k] = v
          userDirtyKeys.delete(k)
        }
        pendingPatch.clear()
        const res = await apiPost(HOST_PREFS_ROUTE, { clientPrefsPatch: patch }, fetchFn, rawWin)
        if (!res || !res.ok) {
          for (const [k, v] of Object.entries(patch)) {
            if (!pendingPatch.has(k)) {
              pendingPatch.set(k, v)
              if (!hydrated) userDirtyKeys.add(k)
            }
          }
          if (retryCount < 3) {
            retryCount += 1
            scheduleRetry(5000 * retryCount)
          }
          return
        }
        retryCount = 0
        clearRetryTimer()
      }

      function scheduleFlush() {
        if (disposed) return
        if (!hydrated) {
          // Retry hydration with a cooldown timer so pending edits sync once Host recovers without spamming GET.
          const elapsed = Date.now() - lastHydrateFailAt
          if (elapsed >= 5000) {
            void hydrateFromHost()
          } else {
            scheduleRetry(5000 - elapsed)
          }
          return
        }
        if (flushTimer !== null) return
        flushTimer = setTimeout(() => {
          flushTimer = null
          void flushPending()
        }, 40)
      }

      const syncedStorage = {
        __isHostSynced: true,
        getItem(key) {
          return safeGet(key)
        },
        setItem(key, value) {
          const str = String(value)
          safeSetLocal(key, str)
          if (!suppressPush && SYNCED_KEY_SET.has(key)) {
            if (!hydrated) userDirtyKeys.add(key)
            pendingPatch.set(key, str)
            scheduleFlush()
          }
        },
        setItemSilent(key, value) {
          safeSetLocal(key, String(value))
        },
      }

      const syncedWin = {
        get location() { return rawWin?.location },
        get fetch() { return typeof rawWin?.fetch === 'function' ? rawWin.fetch.bind(rawWin) : undefined },
        addEventListener(type, fn, opts) {
          if (type === 'storage' && typeof fn === 'function') {
            storageListeners.add(fn)
          }
          rawWin?.addEventListener?.(type, fn, opts)
        },
        removeEventListener(type, fn, opts) {
          if (type === 'storage' && typeof fn === 'function') {
            storageListeners.delete(fn)
          }
          rawWin?.removeEventListener?.(type, fn, opts)
        },
      }

      function noteHydrateFailure() {
        lastHydrateFailAt = Date.now()
        if (!hydrated && pendingPatch.size > 0 && retryCount < 3) {
          retryCount += 1
          scheduleRetry(5000 * retryCount)
        }
      }

      function hydrateFromHost() {
        if (disposed) return Promise.resolve()
        if (inflightHydrate) return inflightHydrate
        inflightHydrate = (async () => {
          try {
            const payload = await apiGet(HOST_PREFS_ROUTE, fetchFn, rawWin)
            if (disposed) return
            const hostSettings = payload && payload.ok && payload.settings && typeof payload.settings === 'object'
              ? payload.settings
              : null
            if (!hostSettings) {
              // Do not seed local preferences or mark hydrated when Host state could not be fetched.
              noteHydrateFailure()
              return
            }
            lastHydrateFailAt = 0
            retryCount = 0
            clearRetryTimer()
            const hostPrefs = hostSettings.clientPrefs && typeof hostSettings.clientPrefs === 'object'
              ? hostSettings.clientPrefs
              : {}

            const seedPatch = {}
            suppressPush = true
            try {
              for (const key of SYNCED_PREF_KEYS) {
                if (userDirtyKeys.has(key) || pendingPatch.has(key)) continue
                const hostVal = typeof hostPrefs[key] === 'string' && hostPrefs[key].trim() !== ''
                  ? hostPrefs[key]
                  : null
                const localVal = safeGet(key)
                if (hostVal !== null) {
                  const effectiveHostVal = key === 'dsh-tweakeroo:settings'
                    ? mergeHostTimeContextIntoSettingsRaw(hostVal, hostSettings)
                    : hostVal
                  if (effectiveHostVal !== localVal) {
                    safeSetLocal(key, effectiveHostVal)
                    notifyStorage(key, effectiveHostVal)
                  }
                } else if (!hydrated && localVal !== null && localVal.trim() !== '' && !isAllDefaultPrefSnapshot(key, localVal)) {
                  seedPatch[key] = localVal
                } else if (key === 'dsh-tweakeroo:settings' && hostSettings) {
                  // Host has top-level timeContextMode (e.g. upgraded from v1.0.1) without clientPrefs yet:
                  // reflect it locally without seeding all-OFF booleans back to Host.
                  const mergedLocal = mergeHostTimeContextIntoSettingsRaw(localVal, hostSettings)
                  if (mergedLocal !== localVal && !isAllDefaultPrefSnapshot(key, mergedLocal)) {
                    safeSetLocal(key, mergedLocal)
                    notifyStorage(key, mergedLocal)
                  }
                }
              }
            } finally {
              suppressPush = false
            }

            hydrated = true
            for (const [k, v] of Object.entries(seedPatch)) {
              if (!pendingPatch.has(k)) pendingPatch.set(k, v)
            }
            if (pendingPatch.size > 0) {
              await flushPending()
            }
          } catch {
            // Leave hydrated false so transient errors never trigger stale local seeding.
            noteHydrateFailure()
          } finally {
            inflightHydrate = null
          }
        })()
        return inflightHydrate
      }

      function dispose() {
        disposed = true
        if (flushTimer !== null) {
          clearTimeout(flushTimer)
          flushTimer = null
        }
        clearRetryTimer()
        storageListeners.clear()
        pendingPatch.clear()
        userDirtyKeys.clear()
      }

      return {
        storage: syncedStorage,
        win: syncedWin,
        hydrateFromHost,
        flushPending,
        dispose,
      }
    }

    // --- src/host/services/followup-options.js ---
    // Pure client/host contract. Never infer an opt-in to sending the full prefix.
    function followupOptions(raw, selection = false) {
      const number = (value, fallback, min, max) => Number.isSafeInteger(value) ? Math.max(min, Math.min(value, max)) : fallback
      const id = value => typeof value === 'string' && value.length <= 256 ? value.trim() : ''
      const effort = typeof raw?.effort === 'string' ? raw.effort.trim() : ''
      return {
        mode: ['cache', 'custom'].includes(raw?.mode) ? raw.mode : 'compact',
        provider: id(raw?.provider), model: id(raw?.model),
        effort: /^[a-zA-Z0-9_-]{1,64}$/.test(effort) ? effort : 'lowest',
        maxTokens: number(raw?.maxTokens, selection ? 4096 : 320, 64, selection ? 32768 : 8192),
        timeoutMs: number(raw?.timeoutMs, selection ? 120000 : 30000, 5000, 300000),
        maxContextChars: number(raw?.maxContextChars, selection ? 24000 : 1200, 128, selection ? 48000 : 12000),
        context: selection && ['recent', 'all'].includes(raw?.context) ? raw.context : 'selection',
      }
    }

    // --- src/host/services/followup-requests.js ---
    // Shared by the browser and Host. A single closed tab must not cancel a
    // generation that is still being displayed by another consumer.
    function shareSuggestion(pending, key, signal, run) {
      signal?.throwIfAborted()
      let job = pending.get(key)
      if (!job) {
        const controller = new AbortController()
        job = { controller, users: 0 }
        pending.set(key, job)
        job.promise = Promise.resolve().then(() => {
          controller.signal.throwIfAborted()
          return run(controller.signal)
        }).finally(() => {
          if (pending.get(key) === job) pending.delete(key)
        })
      }
      job.users++
      return new Promise((resolve, reject) => {
        const leave = () => {
          if (--job.users === 0 && pending.get(key) === job) {
            pending.delete(key)
            job.controller.abort()
          }
          reject(signal.reason)
        }
        signal?.addEventListener('abort', leave, { once: true })
        job.promise.then(resolve, reject).finally(() => signal?.removeEventListener('abort', leave))
      })
    }

    // --- src/client/core/settings-store.js ---
    // Local + host-synced settings store for dsh-tweakeroo.


    const WORKSPACE_VIEW_STORAGE_KEY = 'dsh.workspace.view.v5'
    const TWEAKEROO_SETTINGS_STORAGE_KEY = 'dsh-tweakeroo:settings'
    const HOST_SETTINGS_ROUTE = '/plugins/tweakeroo/settings'

    const DEFAULT_VIEW_STATE = Object.freeze({
      groupBy: 'workspace',
      orderBy: 'updated',
      archivedFilter: 'default',
    })

    function normalizeSessionSearch(value) {
      return {
        enabled: value?.enabled === true,
        includeUser: value?.includeUser !== false,
        includeAssistant: value?.includeAssistant === true,
        includeTools: value?.includeTools === true,
        includeArchived: value?.includeArchived === true,
        highlight: value?.highlight !== false,
        currentWorkspace: value?.currentWorkspace === true,
      }
    }

    const DEFAULT_TWEAKS = Object.freeze({
      sessionSearch: Object.freeze(normalizeSessionSearch()),
      workspaceRecentSort: false,
      workspaceRunningFirst: false,
      workspacePinButton: false,
      removeTimeContext: false,
      timeContextMode: 'default',
      tempWorkspaceSession: false,
      quickAttachButton: false,
      smartList: false,
      preciseCacheHit: false,
      archiveDelete: false,
      connectorMonitor: false,
      sessionFind: false,
      enterForNewline: false,
      claudeAttachmentCards: false,
      attachmentCardStyle: 'claude',
      followupSuggestions: false,
      followupCount: 3,
      followupPosition: 'tail',
      selectionFollowup: false,
      suggestionOptions: Object.freeze(followupOptions()),
      selectionOptions: Object.freeze(followupOptions(null, true)),
    })

    function sanitizeAttachmentCardStyle(value) {
      return value === 'compact' ? 'compact' : 'claude'
    }

    function sanitizeTimeContextMode(parsed) {
      if (!parsed || typeof parsed !== 'object') return DEFAULT_TWEAKS.timeContextMode
      if (parsed.timeContextMode === 'default' || parsed.timeContextMode === 'compact' || parsed.timeContextMode === 'remove') {
        return parsed.timeContextMode
      }
      if (typeof parsed.removeTimeContext === 'boolean') {
        return parsed.removeTimeContext ? 'remove' : 'default'
      }
      return DEFAULT_TWEAKS.timeContextMode
    }

    function parseWorkspaceViewState(raw) {
      if (typeof raw !== 'string' || raw.trim() === '') return DEFAULT_VIEW_STATE
      try {
        const parsed = JSON.parse(raw)
        const state = parsed && typeof parsed === 'object' && parsed.state && typeof parsed.state === 'object'
          ? parsed.state
          : parsed
        if (!state || typeof state !== 'object') return DEFAULT_VIEW_STATE
        const groupBy = state.groupBy === 'workspace' || state.groupBy === 'workspace-tree' || state.groupBy === 'flat'
          ? state.groupBy
          : DEFAULT_VIEW_STATE.groupBy
        const orderBy = state.orderBy === 'manual' || state.orderBy === 'updated'
          ? state.orderBy
          : DEFAULT_VIEW_STATE.orderBy
        const archivedFilter = state.archivedFilter === 'default' || state.archivedFilter === 'show' || state.archivedFilter === 'only'
          ? state.archivedFilter
          : DEFAULT_VIEW_STATE.archivedFilter
        return { groupBy, orderBy, archivedFilter }
      } catch {
        return DEFAULT_VIEW_STATE
      }
    }

    function readWorkspaceViewState(storage) {
      if (!storage || typeof storage.getItem !== 'function') return DEFAULT_VIEW_STATE
      try {
        return parseWorkspaceViewState(storage.getItem(WORKSPACE_VIEW_STORAGE_KEY))
      } catch {
        return DEFAULT_VIEW_STATE
      }
    }

    function parseTweakerooSettings(raw) {
      if (typeof raw !== 'string' || raw.trim() === '') return { ...DEFAULT_TWEAKS }
      try {
        const parsed = JSON.parse(raw)
        if (!parsed || typeof parsed !== 'object') return { ...DEFAULT_TWEAKS }
        const timeContextMode = sanitizeTimeContextMode(parsed)
        return {
          workspaceRecentSort: typeof parsed.workspaceRecentSort === 'boolean'
            ? parsed.workspaceRecentSort
            : DEFAULT_TWEAKS.workspaceRecentSort,
          workspaceRunningFirst: parsed.workspaceRunningFirst === true,
          workspacePinButton: typeof parsed.workspacePinButton === 'boolean'
            ? parsed.workspacePinButton
            : DEFAULT_TWEAKS.workspacePinButton,
          removeTimeContext: timeContextMode === 'remove',
          timeContextMode,
          sessionSearch: normalizeSessionSearch(parsed.sessionSearch),
          tempWorkspaceSession: typeof parsed.tempWorkspaceSession === 'boolean'
            ? parsed.tempWorkspaceSession
            : DEFAULT_TWEAKS.tempWorkspaceSession,
          quickAttachButton: typeof parsed.quickAttachButton === 'boolean'
            ? parsed.quickAttachButton
            : DEFAULT_TWEAKS.quickAttachButton,
          smartList: parsed.smartList === true,
          preciseCacheHit: parsed.preciseCacheHit === true,
          archiveDelete: parsed.archiveDelete === true,
          connectorMonitor: parsed.connectorMonitor === true,
          sessionFind: parsed.sessionFind === true,
          enterForNewline: parsed.enterForNewline === true,
          claudeAttachmentCards: typeof parsed.claudeAttachmentCards === 'boolean'
            ? parsed.claudeAttachmentCards
            : DEFAULT_TWEAKS.claudeAttachmentCards,
          attachmentCardStyle: sanitizeAttachmentCardStyle(parsed.attachmentCardStyle),
          followupSuggestions: parsed.followupSuggestions === true,
          followupCount: [1, 2, 3].includes(parsed.followupCount) ? parsed.followupCount : DEFAULT_TWEAKS.followupCount,
          followupPosition: parsed.followupPosition === 'input' ? 'input' : 'tail',
          selectionFollowup: parsed.selectionFollowup === true,
          suggestionOptions: followupOptions(parsed.suggestionOptions),
          selectionOptions: followupOptions(parsed.selectionOptions, true),
        }
      } catch {
        return { ...DEFAULT_TWEAKS }
      }
    }

    function createSettingsStore(storage, win, fetchFn) {
      let current = (() => {
        if (!storage || typeof storage.getItem !== 'function') return { ...DEFAULT_TWEAKS }
        try {
          return parseTweakerooSettings(storage.getItem(TWEAKEROO_SETTINGS_STORAGE_KEY))
        } catch {
          return { ...DEFAULT_TWEAKS }
        }
      })()
      const listeners = new Set()
      let disposed = false

      function persistLocal(next, silent = false) {
        if (storage && typeof storage.setItem === 'function') {
          try {
            const serialized = JSON.stringify(next)
            if (silent && typeof storage.setItemSilent === 'function') {
              storage.setItemSilent(TWEAKEROO_SETTINGS_STORAGE_KEY, serialized)
            } else {
              storage.setItem(TWEAKEROO_SETTINGS_STORAGE_KEY, serialized)
            }
          } catch {
            // Ignore storage quota / privacy mode errors.
          }
        }
      }

      function emit() {
        for (const fn of [...listeners]) {
          try { fn() } catch { /* isolate */ }
        }
      }

      function applyPartial(partial, silent = false) {
        if (disposed || !partial || typeof partial !== 'object') return
        const hasMode = partial.timeContextMode === 'default' || partial.timeContextMode === 'compact' || partial.timeContextMode === 'remove'
        const hasRemoveBool = typeof partial.removeTimeContext === 'boolean'
        const nextTimeMode = hasMode
          ? partial.timeContextMode
          : (hasRemoveBool ? (partial.removeTimeContext ? 'remove' : 'default') : current.timeContextMode)
        const next = {
          sessionSearch: partial.sessionSearch ? normalizeSessionSearch(partial.sessionSearch) : current.sessionSearch,
          suggestionOptions: partial.suggestionOptions ? followupOptions(partial.suggestionOptions) : current.suggestionOptions,
          selectionOptions: partial.selectionOptions ? followupOptions(partial.selectionOptions, true) : current.selectionOptions,
          followupSuggestions: typeof partial.followupSuggestions === 'boolean' ? partial.followupSuggestions : current.followupSuggestions,
          selectionFollowup: typeof partial.selectionFollowup === 'boolean' ? partial.selectionFollowup : current.selectionFollowup,
          followupCount: [1, 2, 3].includes(partial.followupCount) ? partial.followupCount : current.followupCount,
          followupPosition: ['tail', 'input'].includes(partial.followupPosition) ? partial.followupPosition : current.followupPosition,
          workspaceRecentSort: typeof partial.workspaceRecentSort === 'boolean'
            ? partial.workspaceRecentSort
            : current.workspaceRecentSort,
          workspaceRunningFirst: typeof partial.workspaceRunningFirst === 'boolean' ? partial.workspaceRunningFirst : current.workspaceRunningFirst,
          workspacePinButton: typeof partial.workspacePinButton === 'boolean'
            ? partial.workspacePinButton
            : current.workspacePinButton,
          removeTimeContext: nextTimeMode === 'remove',
          timeContextMode: nextTimeMode,
          tempWorkspaceSession: typeof partial.tempWorkspaceSession === 'boolean'
            ? partial.tempWorkspaceSession
            : current.tempWorkspaceSession,
          quickAttachButton: typeof partial.quickAttachButton === 'boolean'
            ? partial.quickAttachButton
            : current.quickAttachButton,
          smartList: typeof partial.smartList === 'boolean' ? partial.smartList : current.smartList,
          preciseCacheHit: typeof partial.preciseCacheHit === 'boolean' ? partial.preciseCacheHit : current.preciseCacheHit,
          archiveDelete: typeof partial.archiveDelete === 'boolean' ? partial.archiveDelete : current.archiveDelete,
          connectorMonitor: typeof partial.connectorMonitor === 'boolean' ? partial.connectorMonitor : current.connectorMonitor,
          sessionFind: typeof partial.sessionFind === 'boolean' ? partial.sessionFind : current.sessionFind,
          enterForNewline: typeof partial.enterForNewline === 'boolean' ? partial.enterForNewline : current.enterForNewline,
          claudeAttachmentCards: typeof partial.claudeAttachmentCards === 'boolean'
            ? partial.claudeAttachmentCards
            : current.claudeAttachmentCards,
          attachmentCardStyle: partial.attachmentCardStyle !== undefined
            ? sanitizeAttachmentCardStyle(partial.attachmentCardStyle)
            : current.attachmentCardStyle,
        }
        if (
          next.workspaceRecentSort === current.workspaceRecentSort
          && next.workspaceRunningFirst === current.workspaceRunningFirst
          && JSON.stringify(next.sessionSearch) === JSON.stringify(current.sessionSearch)
          && next.workspacePinButton === current.workspacePinButton
          && next.removeTimeContext === current.removeTimeContext
          && next.timeContextMode === current.timeContextMode
          && next.tempWorkspaceSession === current.tempWorkspaceSession
          && next.quickAttachButton === current.quickAttachButton
          && next.smartList === current.smartList
          && next.preciseCacheHit === current.preciseCacheHit
          && next.archiveDelete === current.archiveDelete
          && next.connectorMonitor === current.connectorMonitor
          && next.sessionFind === current.sessionFind
          && next.enterForNewline === current.enterForNewline
          && next.claudeAttachmentCards === current.claudeAttachmentCards
          && next.attachmentCardStyle === current.attachmentCardStyle
          && next.followupSuggestions === current.followupSuggestions
          && next.followupCount === current.followupCount
          && next.followupPosition === current.followupPosition
          && next.selectionFollowup === current.selectionFollowup
          && JSON.stringify(next.suggestionOptions) === JSON.stringify(current.suggestionOptions)
          && JSON.stringify(next.selectionOptions) === JSON.stringify(current.selectionOptions)
        ) {
          return
        }
        current = next
        persistLocal(current, silent)
        emit()
      }

      async function syncFromHost() {
        const payload = await apiGet(HOST_SETTINGS_ROUTE, fetchFn, win)
        if (payload && payload.ok && payload.settings && typeof payload.settings === 'object') {
          const hostPrefsRaw = payload.settings.clientPrefs?.[TWEAKEROO_SETTINGS_STORAGE_KEY]
          const merged = typeof hostPrefsRaw === 'string' && hostPrefsRaw.trim() !== ''
            ? { ...parseTweakerooSettings(hostPrefsRaw), ...payload.settings }
            : payload.settings
          applyPartial(merged, true)
        }
      }

      async function pushHostSetting(patch) {
        const payload = await apiPost(HOST_SETTINGS_ROUTE, patch, fetchFn, win)
        if (payload && payload.ok && payload.settings && typeof payload.settings === 'object') {
          applyPartial(payload.settings, true)
        }
      }

      function setSetting(key, value) {
        if (key === 'suggestionOptions' || key === 'selectionOptions' || key === 'sessionSearch') {
          applyPartial({ [key]: { ...current[key], ...value } })
          return
        }
        if (key === 'followupPosition' || key === 'followupCount' || key === 'followupSuggestions' || key === 'selectionFollowup') {
          applyPartial({ [key]: value })
          return
        }
        if (key === 'timeContextMode') {
          const mode = value === 'compact' || value === 'remove' ? value : 'default'
          const removeFlag = mode === 'remove'
          if (current.timeContextMode === mode && current.removeTimeContext === removeFlag) return
          current = { ...current, timeContextMode: mode, removeTimeContext: removeFlag }
          persistLocal(current)
          emit()
          void pushHostSetting({ timeContextMode: mode, removeTimeContext: removeFlag })
          return
        }
        if (key === 'removeTimeContext') {
          const removeFlag = Boolean(value)
          const mode = removeFlag ? 'remove' : 'default'
          if (current.removeTimeContext === removeFlag && current.timeContextMode === mode) return
          current = { ...current, removeTimeContext: removeFlag, timeContextMode: mode }
          persistLocal(current)
          emit()
          void pushHostSetting({ removeTimeContext: removeFlag, timeContextMode: mode })
          return
        }
        if (key === 'attachmentCardStyle') {
          const style = sanitizeAttachmentCardStyle(value)
          if (current.attachmentCardStyle === style) return
          current = { ...current, attachmentCardStyle: style }
          persistLocal(current)
          emit()
          return
        }
        if (current[key] === value) return
        current = { ...current, [key]: value }
        persistLocal(current)
        emit()
      }

      const onStorage = (event) => {
        if (event?.key !== TWEAKEROO_SETTINGS_STORAGE_KEY) return
        applyPartial(parseTweakerooSettings(event.newValue), true)
      }
      win?.addEventListener?.('storage', onStorage)

      // When backed by createHostSyncedStorage, hydrateFromHost() performs the single
      // authoritative initial pull so syncFromHost() never races and writes defaults first.
      if (!(storage && storage.__isHostSynced === true)) {
        void syncFromHost()
      }

      return {
        getSnapshot: () => current,
        subscribe: (fn) => {
          listeners.add(fn)
          return () => { listeners.delete(fn) }
        },
        setSetting,
        syncFromHost,
        dispose: () => {
          disposed = true
          win?.removeEventListener?.('storage', onStorage)
          listeners.clear()
        },
      }
    }

    // --- src/client/core/pinned-store.js ---
    // Pinned workspaces local store for dsh-tweakeroo.

    const TWEAKEROO_PINNED_WORKSPACES_KEY = 'dsh-tweakeroo:pinned-workspaces'

    /**
     * Parse a JSON array of pinned workspace IDs, preserving order and dropping duplicates.
     */
    function parsePinnedWorkspaces(raw) {
      if (typeof raw !== 'string' || raw.trim() === '') return []
      try {
        const parsed = JSON.parse(raw)
        if (!Array.isArray(parsed)) return []
        const seen = new Set()
        const out = []
        for (const item of parsed) {
          if (typeof item === 'string' && item !== '' && !seen.has(item)) {
            seen.add(item)
            out.push(item)
          }
        }
        return out
      } catch {
        return []
      }
    }

    /**
     * Create a reactive store for pinned workspace IDs backed by storage and `storage` events.
     */
    function createPinnedWorkspacesStore(storage, win) {
      let pinned = (() => {
        if (!storage || typeof storage.getItem !== 'function') return []
        try {
          return parsePinnedWorkspaces(storage.getItem(TWEAKEROO_PINNED_WORKSPACES_KEY))
        } catch {
          return []
        }
      })()
      const listeners = new Set()

      function emit() {
        for (const fn of [...listeners]) {
          try { fn() } catch { /* isolate */ }
        }
      }

      function persist(next) {
        if (storage && typeof storage.setItem === 'function') {
          try {
            storage.setItem(TWEAKEROO_PINNED_WORKSPACES_KEY, JSON.stringify(next))
          } catch {
            // Ignore storage errors.
          }
        }
      }

      function isPinned(workspaceId) {
        return typeof workspaceId === 'string' && pinned.includes(workspaceId)
      }

      function togglePin(workspaceId) {
        if (typeof workspaceId !== 'string' || workspaceId === '') return false
        const currentlyPinned = pinned.includes(workspaceId)
        pinned = currentlyPinned
          ? pinned.filter(id => id !== workspaceId)
          : [workspaceId, ...pinned]
        persist(pinned)
        emit()
        return !currentlyPinned
      }

      const onStorage = (event) => {
        if (event?.key !== TWEAKEROO_PINNED_WORKSPACES_KEY) return
        const next = parsePinnedWorkspaces(event.newValue)
        if (next.length === pinned.length && next.every((id, i) => id === pinned[i])) return
        pinned = next
        emit()
      }
      win?.addEventListener?.('storage', onStorage)

      return {
        getSnapshot: () => pinned,
        isPinned,
        togglePin,
        subscribe: (fn) => {
          listeners.add(fn)
          return () => { listeners.delete(fn) }
        },
        dispose: () => {
          win?.removeEventListener?.('storage', onStorage)
          listeners.clear()
        },
      }
    }

    // --- src/client/features/connector-monitor.js ---
    const connectorLabels = {
      connected: ['已连接', 'Connected', 'ok'],
      connecting: ['连接中', 'Connecting', 'busy'],
      reconnecting: ['重连中', 'Reconnecting', 'busy'],
      failed: ['连接失败', 'Failed', 'error'],
      'waiting-authorization': ['等待授权', 'Awaiting authorization', 'wait'],
      'waiting-credentials': ['等待凭据', 'Awaiting credentials', 'wait'],
      closed: ['已关闭', 'Closed', 'idle'],
      disabled: ['已停用', 'Disabled', 'idle'],
      unknown: ['状态未知', 'Unknown', 'idle'],
    }

    function connectorSummary(value, en) {
      const label = connectorLabels[value?.state] ?? connectorLabels.unknown
      const parts = [label[en ? 1 : 0]]
      if (value?.connectedAt) parts.push(new Date(value.connectedAt).toLocaleString())
      if (value?.toolCount != null) parts.push(`${value.toolCount} ${en ? 'tools' : '个工具'}`)
      if (value?.maxAttempts) parts.push(`${value.attempt}/${value.maxAttempts}`)
      if (value?.error) parts.push(value.error)
      return parts.join(' · ')
    }

    const connectorCss = `
    .tw-mcp {display:inline-flex;align-items:center;gap:3px;margin-inline-end:6px;position:relative;z-index:1;color:var(--dsw-alias-label-secondary)}
    .tw-mcp [data-tone]{display:grid;place-items:center;width:18px;height:28px;cursor:help;transition:color .18s}
    .tw-mcp [data-tone]::before{content:'';width:8px;height:8px;border-radius:50%;background:currentColor}
    .tw-mcp [data-tone=idle]{color:var(--dsw-alias-label-tertiary,#9399a3)}
    .tw-mcp [data-tone=ok]{color:var(--dsw-alias-state-success-primary,#15945e)}
    .tw-mcp [data-tone=busy],.tw-mcp [data-tone=wait]{color:var(--dsw-alias-state-warning-primary,#c17e12)}
    .tw-mcp [data-tone=error],.tw-mcp-log [data-failed=true]{color:var(--dsw-alias-state-error-primary,#df4848)}
    .tw-mcp button,.tw-mcp-log button{display:inline-flex;align-items:center;justify-content:center;min-width:28px;min-height:28px;border:none;background:none;color:inherit;font-size:13px;border-radius:7px;cursor:pointer;transition:background .15s}
    .tw-mcp button:hover,.tw-mcp-log button:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(128,128,128,.15))}
    .tw-mcp-log{position:fixed;inset:0;margin:auto;padding:0;width:min(680px,94vw);max-height:85vh;border:1px solid var(--dsw-alias-border-l2);border-radius:14px;background:var(--dsw-alias-bg-layer-2,Canvas);color:var(--dsw-alias-label-primary,CanvasText);box-shadow:var(--dsw-elevation-prominent)}
    .tw-mcp-log::backdrop{background:rgba(0,0,0,.32)}
    .tw-mcp-log header{display:flex;align-items:center;flex-wrap:wrap;gap:6px;padding:12px;font-size:14px}
    .tw-mcp-log strong{flex:1;min-width:100px;overflow-wrap:anywhere}
    .tw-mcp-log pre{height:min(50vh,360px);overflow:auto;white-space:pre-wrap;overflow-wrap:anywhere;user-select:text;margin:0;padding:16px;font:13px/1.75 Consolas,monospace;background:var(--dsw-alias-interactive-bg-hover,rgba(128,128,128,.08))}
    @media(prefers-reduced-motion:no-preference){.tw-mcp [data-tone=busy]{animation:tw-mcp-pulse 1s infinite alternate}.tw-mcp-log[open]{animation:tw-mcp-enter .16s ease-out}}
    @keyframes tw-mcp-pulse{to{opacity:.45}}@keyframes tw-mcp-enter{from{opacity:0;transform:translateY(5px)}}`

    // No row slot is published. Limit the DOM adapter to the mounted Connectors list.
    function mountConnectorMonitor(root, en) {
      const doc = root.ownerDocument
      const text = (zh, english) => en ? english : zh
      function add(parent, tag, content) {
        const node = doc.createElement(tag)
        if (content) node.textContent = content
        parent.append(node)
        return node
      }
      function button(parent, title, click) {
        const node = add(parent, 'button', title)
        node.type = 'button'
        node.onclick = click
        return node
      }
      function terminalIcon(parent) {
        const svg = doc.createElementNS('http://www.w3.org/2000/svg', 'svg')
        svg.innerHTML = '<rect x="2.5" y="4" width="19" height="16" rx="3"/><path d="M7 9l3 3-3 3m6 0h4"/>'
        for (const [key, value] of Object.entries({ viewBox: '0 0 24 24', width: 16, height: 16, fill: 'none', stroke: 'currentColor', 'stroke-width': 2, 'stroke-linecap': 'round', 'aria-hidden': true })) svg.setAttribute(key, value)
        parent.replaceChildren(svg)
      }
      const style = add(doc.head, 'style', connectorCss)
      const controls = new Map()
      let dialog, timer, request, stopped = false, servers = {}, failure = ''
      const logTitle = text('运行日志', 'Runtime logs')
      function open(name) {
        const box = add(doc.body, 'dialog')
        box.className = 'tw-mcp-log'
        box.setAttribute('aria-label', `${name} · ${logTitle}`)
        const header = add(box, 'header')
        add(header, 'strong', `${name} · ${logTitle}`)
        const resume = text('继续滚动', 'Resume'), pause = text('暂停滚动', 'Pause scroll')
        const follow = button(header, pause, () => {
          view.follow = !view.follow
          follow.textContent = view.follow ? pause : resume
          if (view.follow) pre.scrollTop = pre.scrollHeight
        })
        const copy = button(header, text('复制', 'Copy'), async () => {
          try {
            await doc.defaultView.navigator.clipboard.writeText(pre.textContent)
            copy.textContent = text('已复制', 'Copied')
          } catch { copy.textContent = text('复制失败', 'Copy failed') }
          setTimeout(() => { copy.textContent = text('复制', 'Copy') }, 1400)
        })
        const clear = button(header, text('清空', 'Clear'), () => poll(true))
        button(header, text('关闭', 'Close'), () => box.close())
        copy.disabled = clear.disabled = true
        const pre = add(box, 'pre', text('加载中…', 'Loading…'))
        pre.tabIndex = 0
        const view = dialog = { name, box, pre, copy, clear, follow: true }
        box.onclick = event => {
          if (event.target !== box) return
          const rect = box.getBoundingClientRect()
          if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) box.close()
        }
        box.onclose = () => { box.remove(); if (dialog === view) dialog = null }
        box.showModal()
        poll()
      }
      function renderLog(view, lines) {
        const { pre, copy, clear } = view
        copy.disabled = clear.disabled = !lines.length
        const rows = lines.map(item => {
          const failed = item.failed || item.state === 'failed' || !!item.error
          const detail = item.tool ? `${item.tool} · ${failed ? text('调用失败', 'Failed') : text('调用成功', 'Succeeded')}` : connectorSummary(item, en)
          return { failed, line: `[${new Date(item.time).toLocaleTimeString()}] ${failed ? 'ERROR' : 'INFO '}  ${detail}\n` }
        })
        const empty = failure || text('暂无日志', 'No logs')
        if (pre.textContent === (rows.map(row => row.line).join('') || empty)) return
        const top = pre.scrollTop
        pre.replaceChildren()
        if (!rows.length) pre.textContent = empty
        for (const { failed, line } of rows) add(pre, 'span', line).dataset.failed = String(failed)
        pre.scrollTop = view.follow ? pre.scrollHeight : top
      }
      function refresh() {
        for (const [row, entry] of controls) {
          if (!root.contains(row) || !row.contains(entry.node) || entry.name !== (row.dataset.customServer ?? row.dataset.connector)) {
            entry.node.remove(); controls.delete(row)
          }
        }
        for (const row of root.querySelectorAll('li[data-custom-server],li[data-connector]')) {
          const name = row.dataset.customServer ?? row.dataset.connector
          const actions = row.lastElementChild
          const toggle = actions?.querySelector('[role="switch"],input[type="checkbox"],[aria-checked]')
          if (!name || !actions) continue
          if (row.hasAttribute('data-connector') && !toggle) {
            controls.get(row)?.node.remove(); controls.delete(row); continue
          }
          if (!controls.has(row)) {
            const node = doc.createElement('span')
            node.className = 'tw-mcp'
            const badge = add(node, 'span')
            badge.setAttribute('role', 'img')
            badge.tabIndex = 0
            const show = button(node, '', () => open(name))
            show.title = `${name} · ${logTitle}`
            show.setAttribute('aria-label', show.title)
            terminalIcon(show)
            actions.prepend(node)
            controls.set(row, { name, node, badge })
          }
          const { badge } = controls.get(row)
          const off = toggle?.getAttribute('aria-checked') === 'false' || toggle?.checked === false
          const value = Object.hasOwn(servers, name) ? servers[name] : { state: off ? 'disabled' : 'unknown' }
          const label = connectorLabels[value.state] ?? connectorLabels.unknown
          const title = failure || connectorSummary(value, en)
          if (badge.title !== title) {
            badge.title = title
            badge.setAttribute('aria-label', title)
            badge.dataset.tone = label[2]
          }
        }
      }
      async function poll(clear = false) {
        if (stopped) return
        clearTimeout(timer)
        if (doc.hidden && !clear && !dialog) return
        request?.abort()
        const current = request = new AbortController()
        const view = dialog
        try {
          const data = await localPluginRequest('/plugins/tweakeroo/connector-monitor', { name: view?.name, clear }, en, current.signal)
          if (current.signal.aborted) return
          if (!data.ok || !data.enabled) throw new Error(data.error || text('监控尚未启用', 'Monitor inactive'))
          servers = data.servers
          failure = ''
          if (view && dialog === view) renderLog(view, data.lines)
        } catch (error) {
          if (current.signal.aborted) return
          failure = error.message
          servers = {}
          if (view && dialog === view) renderLog(view, [])
        }
        refresh()
        if (!doc.hidden || dialog) {
          timer = setTimeout(poll, failure ? 4000 : (dialog ? 1000 : 3000))
        }
      }
      const onVisibility = () => {
        if (!stopped && !doc.hidden) poll()
      }
      doc.addEventListener?.('visibilitychange', onVisibility)
      const observer = new MutationObserver(refresh)
      observer.observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-custom-server', 'data-connector', 'aria-checked'] })
      refresh()
      poll()
      return () => {
        stopped = true
        doc.removeEventListener?.('visibilitychange', onVisibility)
        observer.disconnect()
        request?.abort()
        clearTimeout(timer)
        dialog?.box.remove()
        style.remove()
        for (const entry of controls.values()) entry.node.remove()
      }
    }

    function connectorAvailability(ctx) {
      const slots = serviceOf(ctx, 'slots')
      const key = 'connectors.actions'
      return {
        getSnapshot: () => !!slots?.spec?.(key),
        subscribe: notify => slots?.subscribe?.(key, notify) ?? (() => {}),
      }
    }

    function installConnectorMonitor(ctx, store) {
      const slots = serviceOf(ctx, 'slots')
      if (!slots?.register) return () => {}
      function ConnectorAnchor() {
        const ref = React.useRef(null)
        const locale = useLocaleRevision(React)
        React.useEffect(() => {
          const root = ref.current?.closest('[data-connectors]')
          if (root) return mountConnectorMonitor(root, t('demo.locale') === 'en')
        }, [locale])
        return React.createElement('span', { hidden: true, ref })
      }
      const name = 'connectors.actions'
      const register = () => slots.register({ name, id: 'tweakeroo-connector-monitor' }, ConnectorAnchor)
      let release
      function sync() {
        if (!store.getSnapshot().connectorMonitor) { release?.(); release = undefined }
        else if (!release) release = slots.inject ? slots.inject(name, register) : register()
      }
      const unsubscribe = store.subscribe(sync)
      sync()
      return () => { unsubscribe(); release?.() }
    }

    // --- src/client/features/workspace/sort.js ---
    // One snapshot wrapper: explicit pins > running workspaces > underlying order.


    function currentRowSessionId(list) {
      const byId = list?.byId
      if (!byId || typeof byId !== 'object') return undefined
      let session = Object.values(byId).find(row => (row?.retainedBy?.mainView ?? 0) > 0)
      const seen = new Set()
      while (
        session
        && (session.origin === 'subagent' || session.origin === 'side')
        && session.parentId !== undefined
        && !seen.has(session.id)
      ) {
        seen.add(session.id)
        const parent = byId[session.parentId]
        if (parent === undefined) break
        session = parent
      }
      return session?.id
    }

    function isSessionVisible(session, currentId, archivedSet, archivedFilter) {
      if (!session) return false
      if (session.origin === 'subagent' || session.origin === 'side') return false
      if (session.blank && session.id !== currentId) return false
      if (archivedFilter === 'show') return true
      if (archivedFilter === 'only') return archivedSet.has(session.id)
      return !archivedSet.has(session.id)
    }

    function normalizeFolderPath(folderPath) {
      if (typeof folderPath !== 'string') return ''
      const isWindows = /^[A-Za-z]:[/\\]/.test(folderPath) || folderPath.startsWith('\\\\')
      return (isWindows ? folderPath.replaceAll('\\', '/') : folderPath).replace(/\/+$/, '')
    }

    function owningParentFolder(path, parents) {
      const child = normalizeFolderPath(path)
      if (child === '') return undefined
      let owner
      let bestLength = -1
      for (const parent of parents) {
        const root = normalizeFolderPath(parent)
        if (root.length > bestLength && child !== root && child.startsWith(`${root}/`)) {
          owner = parent
          bestLength = root.length
        }
      }
      return owner
    }

    function sortWorkspacesByRecency(items, sessionList, archivedSessionIds, viewState, settings = { workspaceRecentSort: true }) {
      if (!Array.isArray(items) || items.length <= 1) return items
      const recent = settings.workspaceRecentSort === true && viewState?.orderBy === 'updated'
      const runningFirst = settings.workspaceRunningFirst === true
      if (!recent && !runningFirst) return items
      const byId = sessionList?.byId
      if (!byId || typeof byId !== 'object') return items

      const archivedSet = new Set(Array.isArray(archivedSessionIds) ? archivedSessionIds : [])
      const archivedFilter = viewState.archivedFilter ?? 'default'
      const currentId = currentRowSessionId(sessionList)

      const rankByWorkspaceId = new Map()
      const running = new Set()
      for (const workspace of items) {
        let latest = Number.NEGATIVE_INFINITY
        const sessionIds = Array.isArray(workspace?.sessionIds) ? workspace.sessionIds : []
        for (const id of sessionIds) {
          const summary = byId[id]
          if (!isSessionVisible(summary, currentId, archivedSet, archivedFilter)) continue
          if (runningFirst && summary.running === true && !archivedSet.has(id)) {
            running.add(workspace.workspaceId)
            if (!recent) break
          }
          if (!recent) continue
          const updatedAt = typeof summary.updatedAt === 'number' && Number.isFinite(summary.updatedAt)
            ? summary.updatedAt
            : Number.NEGATIVE_INFINITY
          if (updatedAt > latest) latest = updatedAt
        }
        rankByWorkspaceId.set(workspace.workspaceId, latest)
      }

      if (!recent && running.size === 0) return items
      if (viewState.groupBy === 'workspace-tree') {
        const idByPath = new Map()
        for (const workspace of items) {
          if (typeof workspace?.path === 'string' && workspace.path !== '') {
            idByPath.set(workspace.path, workspace.workspaceId)
          }
        }
        const paths = [...idByPath.keys()]
        const parentById = new Map()
        for (const workspace of items) {
          const parentPath = owningParentFolder(workspace.path, paths)
          if (parentPath !== undefined) {
            parentById.set(workspace.workspaceId, idByPath.get(parentPath))
          }
        }
        for (const workspace of items) {
          const ownRank = rankByWorkspaceId.get(workspace.workspaceId) ?? Number.NEGATIVE_INFINITY
          const active = running.has(workspace.workspaceId)
          if (!active && !Number.isFinite(ownRank)) continue
          const visited = new Set([workspace.workspaceId])
          let parentId = parentById.get(workspace.workspaceId)
          while (parentId !== undefined && !visited.has(parentId)) {
            visited.add(parentId)
            if (active) running.add(parentId)
            const currentParentRank = rankByWorkspaceId.get(parentId) ?? Number.NEGATIVE_INFINITY
            if (ownRank > currentParentRank) {
              rankByWorkspaceId.set(parentId, ownRank)
            }
            parentId = parentById.get(parentId)
          }
        }
      }

      const indexed = items.map((workspace, index) => ({
        workspace,
        index,
        running: running.has(workspace.workspaceId),
        rank: rankByWorkspaceId.get(workspace.workspaceId) ?? Number.NEGATIVE_INFINITY,
      }))

      indexed.sort((a, b) => {
        if (a.running !== b.running) return a.running ? -1 : 1
        if (a.rank !== b.rank) return b.rank - a.rank
        return a.index - b.index
      })

      let changed = false
      for (let i = 0; i < indexed.length; i++) {
        if (indexed[i].workspace !== items[i]) {
          changed = true
          break
        }
      }
      if (!changed) return items
      return indexed.map(entry => entry.workspace)
    }

    function applyPinnedWorkspaceOrder(items, pinnedWorkspaceIds) {
      if (!Array.isArray(items) || items.length <= 1) return items
      if (!Array.isArray(pinnedWorkspaceIds) || pinnedWorkspaceIds.length === 0) return items
      const pinRank = new Map()
      for (let i = 0; i < pinnedWorkspaceIds.length; i++) {
        pinRank.set(pinnedWorkspaceIds[i], i)
      }
      const pinned = []
      const rest = []
      for (const item of items) {
        if (pinRank.has(item?.workspaceId)) pinned.push(item)
        else rest.push(item)
      }
      if (pinned.length === 0) return items
      pinned.sort((a, b) => (pinRank.get(a.workspaceId) ?? 0) - (pinRank.get(b.workspaceId) ?? 0))
      const combined = [...pinned, ...rest]
      let changed = false
      for (let i = 0; i < combined.length; i++) {
        if (combined[i] !== items[i]) {
          changed = true
          break
        }
      }
      return changed ? combined : items
    }

    function orderKeyOf(items) {
      if (!Array.isArray(items) || items.length === 0) return ''
      return items.map(item => item?.workspaceId ?? '').join('\u0000')
    }

    function installWorkspaceRecencySort(ctx, settingsStore, pinnedStore, env = {}) {
      const workspaces = serviceOf(ctx, 'workspaces')
      const sessions = serviceOf(ctx, 'sessions')
      const workspaceList = workspaces?.list
      const sessionList = sessions?.list

      if (
        !workspaceList
        || typeof workspaceList.getSnapshot !== 'function'
        || typeof workspaceList.subscribe !== 'function'
        || !sessionList
        || typeof sessionList.getSnapshot !== 'function'
        || typeof sessionList.subscribe !== 'function'
      ) {
        return () => {}
      }

      const win = env.window ?? (typeof window !== 'undefined' ? window : undefined)
      const storage = env.localStorage ?? (typeof localStorage !== 'undefined' ? localStorage : undefined)
      const storageProto = env.storageProto ?? (typeof Storage !== 'undefined' ? Storage.prototype : undefined)

      let disposed = false
      let activeCleanup = null

      function shouldBeActive() {
        const s = settingsStore.getSnapshot()
        return s.workspaceRecentSort === true || s.workspaceRunningFirst === true || s.workspacePinButton === true
      }

      function mountPatch() {
        if (activeCleanup || disposed) return

        const originalGetSnapshot = workspaceList.getSnapshot.bind(workspaceList)
        const originalSubscribe = workspaceList.subscribe.bind(workspaceList)
        const hadOwnGetSnapshot = Object.prototype.hasOwnProperty.call(workspaceList, 'getSnapshot')
        const hadOwnSubscribe = Object.prototype.hasOwnProperty.call(workspaceList, 'subscribe')
        const prevOwnGetSnapshot = hadOwnGetSnapshot ? workspaceList.getSnapshot : undefined
        const prevOwnSubscribe = hadOwnSubscribe ? workspaceList.subscribe : undefined

        const extraListeners = new Set()
        let currentViewState = readWorkspaceViewState(storage)
        let notifyTimer = null
        let sessionTimer = null
        let patchDisposed = false

        let cachedRawSnapshot = null
        let cachedOrderKey = ''
        let cachedResultSnapshot = null

        function computeSnapshot() {
          const raw = originalGetSnapshot()
          if (!raw || !Array.isArray(raw.items) || raw.items.length <= 1) {
            cachedRawSnapshot = raw
            cachedOrderKey = orderKeyOf(raw?.items)
            cachedResultSnapshot = raw
            return raw
          }

          const s = settingsStore.getSnapshot()
          let orderedItems = raw.items
          if (s.workspaceRunningFirst || (s.workspaceRecentSort && currentViewState.orderBy === 'updated')) {
            orderedItems = sortWorkspacesByRecency(
              orderedItems,
              sessionList.getSnapshot(),
              raw.archivedSessionIds,
              currentViewState,
              s,
            )
          }
          if (s.workspacePinButton === true && pinnedStore) {
            orderedItems = applyPinnedWorkspaceOrder(orderedItems, pinnedStore.getSnapshot())
          }

          const nextOrderKey = orderKeyOf(orderedItems)
          if (orderedItems === raw.items) {
            cachedRawSnapshot = raw
            cachedOrderKey = nextOrderKey
            cachedResultSnapshot = raw
            return raw
          }
          if (cachedRawSnapshot === raw && cachedOrderKey === nextOrderKey && cachedResultSnapshot !== null) {
            return cachedResultSnapshot
          }

          const nextSnapshot = { ...raw, items: orderedItems }
          cachedRawSnapshot = raw
          cachedOrderKey = nextOrderKey
          cachedResultSnapshot = nextSnapshot
          return nextSnapshot
        }

        function flushListeners() {
          notifyTimer = null
          const targets = new Set(extraListeners)
          const internalListeners = workspaceList.listeners
          if (internalListeners && typeof internalListeners[Symbol.iterator] === 'function') {
            for (const listener of internalListeners) {
              if (typeof listener === 'function') targets.add(listener)
            }
          }
          for (const listener of targets) {
            try { listener() } catch { /* isolate */ }
          }
        }

        function scheduleNotify() {
          if (patchDisposed || notifyTimer !== null) return
          notifyTimer = setTimeout(flushListeners, 0)
        }

        workspaceList.getSnapshot = function getSortedSnapshot() {
          return computeSnapshot()
        }

        workspaceList.subscribe = function subscribeWithRecency(listener) {
          extraListeners.add(listener)
          const unsubscribe = originalSubscribe(listener)
          return () => {
            extraListeners.delete(listener)
            unsubscribe()
          }
        }

        const unsubSessions = sessionList.subscribe(() => {
          const s = settingsStore.getSnapshot()
          if (patchDisposed || (!s.workspaceRunningFirst && !(s.workspaceRecentSort && currentViewState.orderBy === 'updated'))) return
          if (sessionTimer !== null) return
          sessionTimer = setTimeout(() => {
            sessionTimer = null
            if (patchDisposed) return
            const prevKey = cachedOrderKey
            const prevResult = cachedResultSnapshot
            const next = computeSnapshot()
            if (next !== prevResult || cachedOrderKey !== prevKey) {
              scheduleNotify()
            }
          }, 400)
        })

        const unsubPinned = pinnedStore ? pinnedStore.subscribe(() => {
          if (patchDisposed || settingsStore.getSnapshot().workspacePinButton !== true) return
          scheduleNotify()
        }) : () => {}

        function syncViewStateFromRaw(rawValue) {
          if (patchDisposed) return
          const next = parseWorkspaceViewState(rawValue)
          if (
            next.orderBy === currentViewState.orderBy
            && next.groupBy === currentViewState.groupBy
            && next.archivedFilter === currentViewState.archivedFilter
          ) {
            return
          }
          currentViewState = next
          scheduleNotify()
        }

        let restoreSetItem = () => {}
        if (storageProto && typeof storageProto.setItem === 'function') {
          const prevSetItem = storageProto.setItem
          const wrappedSetItem = function wrappedWorkspaceViewSetItem(key, value) {
            const result = prevSetItem.call(this, key, value)
            if (key === WORKSPACE_VIEW_STORAGE_KEY && (!storage || this === storage)) {
              syncViewStateFromRaw(String(value))
            }
            return result
          }
          try {
            storageProto.setItem = wrappedSetItem
            restoreSetItem = () => {
              if (storageProto.setItem === wrappedSetItem) {
                storageProto.setItem = prevSetItem
              }
            }
          } catch {
            // Non-writable Storage.prototype.
          }
        }

        const onStorageEvent = (event) => {
          if (event?.key === WORKSPACE_VIEW_STORAGE_KEY) {
            syncViewStateFromRaw(event.newValue)
          }
        }
        win?.addEventListener?.('storage', onStorageEvent)

        scheduleNotify()

        activeCleanup = {
          notify: scheduleNotify,
          dispose() {
            if (patchDisposed) return
            patchDisposed = true
            if (notifyTimer !== null) { clearTimeout(notifyTimer); notifyTimer = null }
            if (sessionTimer !== null) { clearTimeout(sessionTimer); sessionTimer = null }
            unsubSessions()
            unsubPinned()
            restoreSetItem()
            win?.removeEventListener?.('storage', onStorageEvent)
            if (hadOwnGetSnapshot) workspaceList.getSnapshot = prevOwnGetSnapshot
            else delete workspaceList.getSnapshot
            if (hadOwnSubscribe) workspaceList.subscribe = prevOwnSubscribe
            else delete workspaceList.subscribe
            extraListeners.clear()
            flushListeners()
          },
        }
      }

      function syncActiveState() {
        if (disposed) return
        if (shouldBeActive()) {
          if (!activeCleanup) mountPatch()
          else activeCleanup.notify()
        } else if (activeCleanup) {
          const c = activeCleanup
          activeCleanup = null
          c.dispose()
        }
      }

      const unsubSettings = settingsStore.subscribe(syncActiveState)
      syncActiveState()

      return () => {
        if (disposed) return
        disposed = true
        unsubSettings()
        if (activeCleanup) {
          const c = activeCleanup
          activeCleanup = null
          c.dispose()
        }
      }
    }

    // --- src/client/features/workspace/pin-ui.js ---
    // Workspace folder pin button DOM enhancer and context menu registration.
    //
    // Zero-cost when disabled: attaches NO MutationObserver while `workspacePinButton` is OFF.
    // Uses debounced macrotask scheduling and pauses observer during own writes so it can never freeze UI.


    // Match the Session row's 14px icon, 16px layout slot and 24px hit target.
    const WORKSPACE_PIN_BOX = 'display:inline-flex;flex:none;align-items:center;justify-content:center;width:24px;height:24px;margin:-4px;padding:0;border:none;border-radius:var(--dsw-radius-xs,4px);background:transparent;'
    const WORKSPACE_PIN_IDLE = 'var(--dsw-alias-label-tertiary,currentColor)'
    const WORKSPACE_PIN_HOVER = 'var(--dsw-alias-label-primary,#17191c)'

    function workspacePinSvg(pinned, doc) {
      const id = `dsw-icon-pin-${pinned ? 'fill' : 'outline'}-regular`
      if (doc?.getElementById?.(id)) {
        return `<svg width="14" height="14" data-icon="${id}" aria-hidden="true"><use href="#${id}"></use></svg>`
      }
      // Standalone previews have no DSH theme sprite.
      return `<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-linejoin="round" aria-hidden="true"><path d="M10 1.7l3.2 2.2-2.3 4.2.6 3.5-.8 1.1-8.2-5.7.8-1.1 3.5-.6Z" fill="${pinned ? 'currentColor' : 'none'}"></path><path d="M6.6 9.9l-3 4.3" stroke-linecap="round" stroke-width="1.3"></path></svg>`
    }

    function installWorkspacePinButtons(settingsStore, pinnedStore) {
      if (typeof document === 'undefined' || !document.body) return () => {}

      const STYLE_ATTR = 'data-dsh-tweakeroo-pin-style'
      const BTN_CLASS = 'dsh-tweakeroo-pin-btn'
      let observer = null
      let syncTimer = null
      let disposed = false

      function ensureStyle() {
        if (document.head?.querySelector(`style[${STYLE_ATTR}]`)) return
        const style = document.createElement('style')
        style.setAttribute(STYLE_ATTR, '1')
        style.textContent = [
          // Outside the native action strip, the row gap is 6px smaller. Keep the trailing edge fixed.
          `.${BTN_CLASS} { ${WORKSPACE_PIN_BOX} margin-inline-start:2px; order:1; cursor:pointer; color:${WORKSPACE_PIN_IDLE}; }`,
          // Keep the hit target in the tab order without stealing clicks while hidden.
          `@media (hover:hover) { [data-row-key^="workspace:"]:not(:hover) > .${BTN_CLASS}[aria-pressed="false"]:not(:focus-visible) { opacity:0; pointer-events:none; } }`,
          `.${BTN_CLASS}:focus-visible { color:${WORKSPACE_PIN_HOVER}; outline:2px solid var(--dsw-focus-ring-color,currentColor); outline-offset:-2px; }`,
          `@media (hover:hover) { .${BTN_CLASS}:hover { color:${WORKSPACE_PIN_HOVER}; } }`,
          `@media (prefers-reduced-motion:no-preference) { .${BTN_CLASS} { transition:color 120ms ease; } }`,
        ].join('\n')
        document.head?.appendChild(style)
      }

      function removeStyle() {
        document.head?.querySelectorAll(`style[${STYLE_ATTR}]`).forEach(el => el.remove())
      }

      function removeAllInjected() {
        document.querySelectorAll(`.${BTN_CLASS}`).forEach(el => el.remove())
      }

      function observeRoot() {
        if (!observer || disposed || settingsStore.getSnapshot().workspacePinButton !== true) return
        // The panel navigation and workspace list are siblings in the scrollport.
        const target = document.querySelector('[data-sidebar-scrollport]') || document.body
        if (!target) return
        try {
          observer.observe(target, { childList: true, subtree: true, attributeFilter: ['data-row-key'] })
        } catch {
          // Ignore observer attach errors.
        }
      }

      function syncRows() {
        syncTimer = null
        if (disposed) return
        if (settingsStore.getSnapshot().workspacePinButton !== true) {
          observer?.disconnect()
          removeAllInjected()
          removeStyle()
          return
        }
        observer?.disconnect()
        try {
          ensureStyle()
          const rows = document.querySelectorAll('[data-row-key^="workspace:"]')
          for (const row of rows) {
            const rowKey = row.getAttribute('data-row-key') || ''
            const workspaceId = rowKey.slice('workspace:'.length)
            let btn = row.querySelector(`:scope > .${BTN_CLASS}`)
            if (!workspaceId) {
              btn?.remove()
              continue
            }
            const pinned = pinnedStore.isPinned(workspaceId)
            if (!btn) {
              btn = document.createElement('button')
              btn.type = 'button'
              btn.className = BTN_CLASS
              btn.addEventListener('click', (event) => {
                event.stopPropagation()
                event.preventDefault()
                const id = btn.getAttribute('data-workspace-id')
                if (id) pinnedStore.togglePin(id)
              })
              // Keep the pin outside the native hover-only More/New Session strip.
              row.appendChild(btn)
            }
            const pinnedStr = pinned ? 'true' : 'false'
            if (btn.getAttribute('data-workspace-id') !== workspaceId) {
              btn.setAttribute('data-workspace-id', workspaceId)
            }
            if (btn.getAttribute('aria-pressed') !== pinnedStr) {
              btn.setAttribute('aria-pressed', pinnedStr)
              btn.innerHTML = workspacePinSvg(pinned, row.ownerDocument)
            }
            const label = pinned ? t('pin.unpin') : t('pin.action')
            if (btn.getAttribute('aria-label') !== label) {
              btn.setAttribute('aria-label', label)
              btn.setAttribute('title', label)
            }
          }
        } finally {
          observeRoot()
        }
      }

      function scheduleSync(delayMs = 150) {
        if (disposed || syncTimer !== null) return
        syncTimer = setTimeout(syncRows, delayMs)
      }

      function syncEnabled() {
        if (disposed) return
        if (settingsStore.getSnapshot().workspacePinButton === true) {
          if (!observer && typeof MutationObserver === 'function') {
            const isWorkspaceMutation = (records) => {
              if (!Array.isArray(records) || records.length === 0) return true
              for (const rec of records) {
                if (rec.target && rec.target.nodeType === 1) {
                  const targetKey = rec.target.getAttribute?.('data-row-key') || ''
                  if (targetKey.startsWith('workspace:')) return true
                }
                const checkList = (nodes) => {
                  if (!nodes || nodes.length === 0) return false
                  for (const n of nodes) {
                    if (!n || n.nodeType !== 1) continue
                    const rk = n.getAttribute?.('data-row-key') || ''
                    if (rk.startsWith('workspace:')) return true
                    if (typeof n.querySelector === 'function' && n.querySelector('[data-row-key^="workspace:"]')) {
                      return true
                    }
                  }
                  return false
                }
                if (checkList(rec.addedNodes) || checkList(rec.removedNodes)) return true
              }
              return false
            }
            observer = new MutationObserver((records) => {
              if (isWorkspaceMutation(records)) scheduleSync(180)
            })
          }
          scheduleSync(30)
        } else {
          if (syncTimer !== null) { clearTimeout(syncTimer); syncTimer = null }
          observer?.disconnect()
          removeAllInjected()
          removeStyle()
        }
      }

      const unsubSettings = settingsStore.subscribe(syncEnabled)
      const unsubPinned = pinnedStore.subscribe(() => {
        if (settingsStore.getSnapshot().workspacePinButton === true) scheduleSync(20)
      })
      syncEnabled()

      return () => {
        if (disposed) return
        disposed = true
        if (syncTimer !== null) { clearTimeout(syncTimer); syncTimer = null }
        observer?.disconnect()
        observer = null
        unsubSettings()
        unsubPinned()
        removeAllInjected()
        removeStyle()
      }
    }

    function registerWorkspacePinContextMenu(ctx, settingsStore, pinnedStore) {
      const contextMenus = serviceOf(ctx, 'contextMenus')
      if (!contextMenus || typeof contextMenus.register !== 'function') return
      ctx.effect(() => {
        try {
          return contextMenus.register({
            id: 'tweakeroo.workspace-pin',
            target: 'workspace',
            order: 50,
            resolve: ({ workspaceId }) => {
              if (settingsStore.getSnapshot().workspacePinButton !== true || !workspaceId) return []
              const pinned = pinnedStore.isPinned(workspaceId)
              return [{
                id: 'tweakeroo-pin',
                label: pinned ? t('pin.unpin') : t('pin.action'),
                icon: { key: pinned ? 'workspace.unpin' : 'workspace.pin' },
                run: () => { pinnedStore.togglePin(workspaceId) },
              }]
            },
          })
        } catch (error) {
          console.warn('[dsh-tweakeroo] failed to register workspace pin context menu:', error)
          return () => {}
        }
      }, 'tweakeroo: workspace-pin-context-menu')
    }

    // --- src/client/features/workspace/temp-workspace.js ---
    // Start an ungrouped session backed by a dedicated per-session temp workspace
    // under ~/.dsh/tweakeroo/temp-workspaces/<chat-id> (or user-configured dir).
    //
    // Zero-cost when disabled: attaches NO listeners and performs NO slot swaps while
    // `tempWorkspaceSession` is OFF.
    // When enabled:
    // 1. Appends a native-looking "× 不在工作区中工作" menu item right below
    //    "+ 添加工作区..." inside the Workspace Picker dropdown.
    // 2. Wraps `conversation.content` (and `conversation.composer.bar` as a backstop)
    //    so temp-workspace sessions display "不在工作区中工作" on the workspace chip
    //    and never lock the composer or force-open the workspace picker.


    const TEMP_WORKSPACE_API_ROUTE = '/plugins/tweakeroo/temp-workspace'
    const VIRTUAL_TEMP_WORKSPACE_ID = '__dsh_tweakeroo_temp__'

    const CLOSE_ICON_SVG = '<svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><path d="M4.25 4.25 11.75 11.75M11.75 4.25 4.25 11.75"/></svg>'
    const CHECK_ICON_SVG = '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 8.5 6.5 11.5 12.5 4.5"/></svg>'

    function tempWorkspaceCloseSvg() { return CLOSE_ICON_SVG }

    const knownTempSessionIds = new Set()
    const knownTempRoots = new Set()

    function normalizePathForMatch(p) {
      if (typeof p !== 'string') return ''
      let s = p.trim().replace(/\\/g, '/')
      if (!s) return ''
      while (s.length > 1 && s.endsWith('/') && !/^[a-zA-Z]:\/$/.test(s)) {
        s = s.slice(0, -1)
      }
      if (/^[a-zA-Z]:(\/|$)/.test(s)) {
        s = s.toLowerCase()
      }
      return s
    }

    function rememberTempWorkspaceRoot(rootDir) {
      const norm = normalizePathForMatch(rootDir)
      if (norm) knownTempRoots.add(norm)
    }

    /**
     * Return true if the session row belongs to a temporary workspace managed by tweakeroo.
     */
    function isTempWorkspaceSessionRow(row, sessionId) {
      const id = sessionId || row?.id
      if (id && knownTempSessionIds.has(id)) return true
      const cwd = typeof row?.cwd === 'string' ? normalizePathForMatch(row.cwd) : ''
      if (!cwd) return false
      if (cwd.includes('/tweakeroo/temp-workspaces/')) return true
      for (const root of knownTempRoots) {
        if (root && (cwd === root || cwd.startsWith(`${root}/`))) return true
      }
      return false
    }

    function getCurrentMainSessionRow(ctx) {
      const sessions = serviceOf(ctx, 'sessions')
      const byId = sessions?.list?.getSnapshot?.()?.byId
      if (!byId || typeof byId !== 'object') return null
      return Object.values(byId).find((row) => (row?.retainedBy?.mainView ?? 0) > 0) || null
    }

    function isCurrentSessionTempWorkspace(ctx) {
      const current = getCurrentMainSessionRow(ctx)
      return Boolean(current && isTempWorkspaceSessionRow(current, current.id))
    }

    function rowTimestampMs(row) {
      const raw = row?.updatedAt ?? row?.createdAt
      if (typeof raw === 'number' && Number.isFinite(raw)) return raw
      if (typeof raw === 'string' && raw) {
        const ms = Date.parse(raw)
        if (Number.isFinite(ms)) return ms
      }
      return 0
    }

    function findReusableBlankTempSession(ctx) {
      const sessions = serviceOf(ctx, 'sessions')
      const byId = sessions?.list?.getSnapshot?.()?.byId
      if (!byId || typeof byId !== 'object') return null

      const wsSnap = serviceOf(ctx, 'workspaces')?.list?.getSnapshot?.()
      const archivedRaw = wsSnap?.archivedSessionIds
      const archivedSet = archivedRaw instanceof Set
        ? archivedRaw
        : new Set(Array.isArray(archivedRaw) ? archivedRaw : [])
      const ownedSessionIds = new Set()
      if (Array.isArray(wsSnap?.items)) {
        for (const ws of wsSnap.items) {
          if (Array.isArray(ws?.sessionIds)) {
            for (const sid of ws.sessionIds) ownedSessionIds.add(sid)
          }
        }
      }

      let best = null
      let bestTs = -1
      for (const row of Object.values(byId)) {
        if (!row || typeof row.id !== 'string' || !row.id) continue
        if (row.blank !== true) continue
        if (row.origin === 'subagent' || row.origin === 'side') continue
        if (archivedSet.has(row.id) || ownedSessionIds.has(row.id)) continue
        if (!isTempWorkspaceSessionRow(row, row.id)) continue
        const ts = rowTimestampMs(row)
        if (!best || ts > bestTs) {
          best = row
          bestTs = ts
        }
      }
      return best
    }

    async function startTempWorkspaceSession(ctx, fetchFn, win, { reuseBlank = true } = {}) {
      const uiWorkspace = serviceOf(ctx, 'uiWorkspace')
      if (reuseBlank && uiWorkspace && typeof uiWorkspace.openSession === 'function') {
        const reusable = findReusableBlankTempSession(ctx)
        if (reusable && typeof reusable.cwd === 'string' && reusable.cwd.trim() !== '') {
          const ensured = await apiPost(
            TEMP_WORKSPACE_API_ROUTE,
            { action: 'ensure-dir', dir: reusable.cwd },
            fetchFn,
            win,
          )
          if (ensured && ensured.ok) {
            knownTempSessionIds.add(reusable.id)
            uiWorkspace.openSession(reusable.id)
            return {
              sessionId: reusable.id,
              cwd: ensured.cwd || reusable.cwd,
              reused: true,
              createdDir: ensured.created === true,
            }
          }
        }
      }

      const allocated = await apiPost(TEMP_WORKSPACE_API_ROUTE, {}, fetchFn, win)
      if (!allocated || !allocated.ok || typeof allocated.cwd !== 'string' || allocated.cwd === '') {
        throw new Error(allocated?.error || '创建临时工作区目录失败')
      }
      if (typeof allocated.rootDir === 'string' && allocated.rootDir) {
        rememberTempWorkspaceRoot(allocated.rootDir)
      }
      const sessions = serviceOf(ctx, 'sessions')
      if (!sessions || typeof sessions.create !== 'function') {
        throw new Error('未检测到 sessions 服务')
      }
      // Passing `cwd` without `workspaceId` creates a session in DSH's "未分组" (Ungrouped) bucket.
      const sessionId = await sessions.create({ cwd: allocated.cwd })
      if (sessionId) knownTempSessionIds.add(sessionId)
      if (uiWorkspace && typeof uiWorkspace.openSession === 'function') {
        uiWorkspace.openSession(sessionId)
      }
      return { sessionId, cwd: allocated.cwd, reused: false }
    }

    function createTempWorkspaceContentWrapper(Inner, settingsStore) {
      if (!React || typeof React.createElement !== 'function') return Inner
      const h = React.createElement
      return function TweakerooTempWorkspaceContentWrapper(props) {
        const sessionId = props?.sessionId
        const origUseWorkspaces = props?.useWorkspaces
        const origUseSessions = props?.useSessions
        const enabled = settingsStore.getSnapshot().tempWorkspaceSession === true
        const cacheRef = React.useRef(null)

        const sessionRow = typeof origUseSessions === 'function'
          ? origUseSessions((s) => (sessionId ? s?.byId?.[sessionId] : undefined))
          : undefined

        const wrappedUseWorkspaces = React.useCallback((selector) => {
          const raw = origUseWorkspaces((s) => s)
          let effective = raw
          if (
            enabled
            && sessionId
            && raw
            && Array.isArray(raw.items)
            && !raw.items.some((w) => Array.isArray(w?.sessionIds) && w.sessionIds.includes(sessionId))
            && isTempWorkspaceSessionRow(sessionRow, sessionId)
          ) {
            const label = t('tempWs.menuItem')
            const prev = cacheRef.current
            if (prev && prev.raw === raw && prev.sessionId === sessionId && prev.label === label) {
              effective = prev.value
            } else {
              effective = {
                ...raw,
                items: [
                  ...raw.items,
                  {
                    workspaceId: VIRTUAL_TEMP_WORKSPACE_ID,
                    title: label,
                    sessionIds: [sessionId],
                  },
                ],
              }
              cacheRef.current = { raw, sessionId, label, value: effective }
            }
          }
          return typeof selector === 'function' ? selector(effective) : effective
        }, [origUseWorkspaces, sessionId, sessionRow, enabled])

        if (typeof origUseWorkspaces !== 'function') {
          return h(Inner, props)
        }
        return h(Inner, { ...props, useWorkspaces: wrappedUseWorkspaces })
      }
    }

    function createComposerBarBackstopWrapper(Inner, ctx, settingsStore) {
      if (!React || typeof React.createElement !== 'function') return Inner
      const h = React.createElement
      return function TweakerooComposerBarBackstop(props) {
        if (
          props
          && props.disabled === true
          && typeof props.onRequestWorkspace === 'function'
          && props.sessionId
          && settingsStore.getSnapshot().tempWorkspaceSession === true
        ) {
          const sessions = serviceOf(ctx, 'sessions')
          const row = sessions?.list?.getSnapshot?.()?.byId?.[props.sessionId]
          if (isTempWorkspaceSessionRow(row, props.sessionId)) {
            const nextProps = { ...props, disabled: false, workspacePickerOpen: false }
            delete nextProps.onRequestWorkspace
            return h(Inner, nextProps)
          }
        }
        return h(Inner, props)
      }
    }

    function installTempWorkspaceButton(ctx, settingsStore) {
      const slots = serviceOf(ctx, 'slots')
      const ITEM_ATTR = 'data-dsh-tweakeroo-no-workspace'
      let disposed = false
      let listenerBound = false
      let scanTimer = null
      let busy = false
      let rootsLoaded = false
      let restoreContentSwap = null
      let restoreComposerSwap = null

      function removeInjectedItems() {
        if (typeof document === 'undefined') return
        document.querySelectorAll(`[${ITEM_ATTR}]`).forEach((el) => el.remove())
      }

      function findAddWorkspaceMenuItem() {
        if (typeof document === 'undefined') return null
        // Fast-path: scope to open menus/listboxes/popovers instead of scanning every button on the page.
        const candidates = document.querySelectorAll(
          '[role="menuitem"], [role="option"], [role="menu"] button, [role="listbox"] button, [data-radix-popper-content-wrapper] button',
        )
        if (candidates.length === 0) return null
        for (const el of candidates) {
          if (el.hasAttribute(ITEM_ATTR)) continue
          const text = (el.textContent || '').trim()
          if (text === '添加工作区...' || text === '添加工作区…' || text === 'Add workspace...' || text === 'Add workspace…') {
            return el
          }
        }
        return null
      }

      function injectMenuOption() {
        scanTimer = null
        if (disposed || settingsStore.getSnapshot().tempWorkspaceSession !== true) return
        const addItem = findAddWorkspaceMenuItem()
        if (!addItem || !addItem.parentElement) return
        if (addItem.parentElement.querySelector(`[${ITEM_ATTR}]`)) return

        const active = isCurrentSessionTempWorkspace(ctx)
        const item = document.createElement('button')
        item.type = 'button'
        item.setAttribute('role', addItem.getAttribute('role') || 'menuitem')
        item.setAttribute(ITEM_ATTR, '1')
        item.className = addItem.className
        item.style.cssText = [
          'display:flex;align-items:center;justify-content:space-between;gap:8px;',
          'width:100%;text-align:left;cursor:pointer;',
        ].join('')

        const left = document.createElement('span')
        left.style.cssText = 'display:inline-flex;align-items:center;gap:8px;min-width:0;'
        const iconSpan = document.createElement('span')
        iconSpan.style.cssText = 'display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;opacity:0.85;'
        iconSpan.innerHTML = tempWorkspaceCloseSvg()
        const labelSpan = document.createElement('span')
        labelSpan.textContent = t('tempWs.menuItem')
        left.appendChild(iconSpan)
        left.appendChild(labelSpan)
        item.appendChild(left)

        if (active) {
          const checkSpan = document.createElement('span')
          checkSpan.style.cssText = 'display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;opacity:0.85;'
          checkSpan.innerHTML = CHECK_ICON_SVG
          item.appendChild(checkSpan)
        }

        item.addEventListener('click', (event) => {
          event.stopPropagation()
          event.preventDefault()
          if (busy) return
          // Dismiss the open picker popover cleanly.
          try {
            document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
          } catch { /* ignore */ }
          // Already in a blank temp-workspace session -> ensure its directory exists on disk without spawning a duplicate.
          const current = getCurrentMainSessionRow(ctx)
          if (current && current.blank === true && isTempWorkspaceSessionRow(current, current.id)) {
            if (typeof current.cwd === 'string' && current.cwd.trim() !== '') {
              void apiPost(TEMP_WORKSPACE_API_ROUTE, { action: 'ensure-dir', dir: current.cwd })
            }
            return
          }
          busy = true
          item.style.opacity = '0.6'
          startTempWorkspaceSession(ctx)
            .catch((err) => { console.warn('[dsh-tweakeroo] temp workspace session failed:', err) })
            .finally(() => {
              busy = false
              item.style.opacity = '1'
            })
        })

        addItem.insertAdjacentElement('afterend', item)
      }

      function onDocumentInteraction() {
        if (disposed || settingsStore.getSnapshot().tempWorkspaceSession !== true) return
        if (scanTimer !== null) clearTimeout(scanTimer)
        scanTimer = setTimeout(injectMenuOption, 40)
      }

      function installSlotWrappers() {
        if (!slots) return
        if (!restoreContentSwap) {
          try {
            const factoryDef = slots._core?.factory?.('conversation.content')
            if (factoryDef && isReactComponent(factoryDef.component)) {
              const originalComponent = factoryDef.component
              const wrapped = createTempWorkspaceContentWrapper(originalComponent, settingsStore)
              factoryDef.component = wrapped
              restoreContentSwap = () => {
                if (factoryDef.component === wrapped) factoryDef.component = originalComponent
              }
            }
          } catch { /* ignore */ }
        }
        if (!restoreComposerSwap && typeof slots.entries === 'function') {
          try {
            const entries = slots.entries('conversation.composer.bar') || []
            const target = entries.find((entry) => isReactComponent(entry?.component))
            if (target) {
              const originalComponent = target.component
              const wrapped = createComposerBarBackstopWrapper(originalComponent, ctx, settingsStore)
              target.component = wrapped
              restoreComposerSwap = () => {
                if (target.component === wrapped) target.component = originalComponent
              }
            }
          } catch { /* ignore */ }
        }
      }

      function uninstallSlotWrappers() {
        if (restoreContentSwap) {
          const r = restoreContentSwap
          restoreContentSwap = null
          r()
        }
        if (restoreComposerSwap) {
          const r = restoreComposerSwap
          restoreComposerSwap = null
          r()
        }
      }

      function loadKnownRootsOnce() {
        if (rootsLoaded || typeof fetch !== 'function') return
        rootsLoaded = true
        apiGet(TEMP_WORKSPACE_API_ROUTE).then((res) => {
          if (res && res.ok) {
            if (res.rootDir) rememberTempWorkspaceRoot(res.rootDir)
            if (res.defaultRootDir) rememberTempWorkspaceRoot(res.defaultRootDir)
          }
        }).catch(() => {})
      }

      function syncEnabled() {
        if (disposed) return
        const enabled = settingsStore.getSnapshot().tempWorkspaceSession === true
        if (enabled) {
          loadKnownRootsOnce()
          installSlotWrappers()
          if (!listenerBound && typeof document !== 'undefined' && document.body) {
            document.addEventListener('click', onDocumentInteraction, true)
            listenerBound = true
          }
        } else {
          uninstallSlotWrappers()
          if (listenerBound && typeof document !== 'undefined') {
            document.removeEventListener('click', onDocumentInteraction, true)
            listenerBound = false
          }
          if (scanTimer !== null) { clearTimeout(scanTimer); scanTimer = null }
          removeInjectedItems()
        }
      }

      const offChanged = typeof ctx?.on === 'function'
        ? ctx.on('slots/changed', (key) => {
          if (
            settingsStore.getSnapshot().tempWorkspaceSession === true
            && (key === 'factory:conversation.content' || key === 'conversation.composer.bar')
          ) {
            installSlotWrappers()
          }
        })
        : () => {}

      const unsub = settingsStore.subscribe(syncEnabled)
      syncEnabled()

      return () => {
        if (disposed) return
        disposed = true
        if (typeof offChanged === 'function') offChanged()
        unsub()
        uninstallSlotWrappers()
        if (listenerBound && typeof document !== 'undefined') {
          document.removeEventListener('click', onDocumentInteraction, true)
          listenerBound = false
        }
        if (scanTimer !== null) { clearTimeout(scanTimer); scanTimer = null }
        removeInjectedItems()
      }
    }

    // --- src/client/features/workspace/search-jump.js ---
    // Search navigation owns neither the main Session reference nor its shared history request.
    // Resolve the event against that binding, never an embedded conversation or the composer.
    function createSearchJump(ctx) {
      let disposed = false
      let active
      const resolve = name => typeof ctx.get === 'function' ? ctx.get(name) : ctx[name]

      // DSH 0.3 ChatNodeSeat exposes conversationContextKey(kind, id) as data-chat-node-key.
      function eventKey(event) {
        const data = event?.data
        if (event?.type === 'user/message' && data?.id != null) return `13:input-message${data.id}`
        if (event?.type === 'assistant/message' && data?.turn != null && data.step != null) return `14:assistant-step${data.turn}:${data.step}`
        const callId = event?.type === 'tool/result' ? data?.message?.source?.callId : event?.type === 'tool/call' ? data?.callId : null
        return callId == null ? null : `9:tool-call${callId}`
      }

      function locate(root, hit, key) {
        const kinds = hit.role === 'user' ? ['user', 'steering'] : hit.role === 'assistant' ? ['assistant-step'] : ['tool-call']
        const rows = [...root.querySelectorAll('[data-chat-node-key]')].filter(row => {
          if (key) return row.getAttribute('data-chat-node-key') === key
          return Number.isSafeInteger(hit.turn) && row.getAttribute('data-chat-turn') === String(hit.turn)
            && kinds.includes(row.getAttribute('data-chat-flow-kind'))
        })
        const norm = text => String(text || '').toLowerCase().replace(/\s+/g, ' ').trim()
        const snippet = norm(hit.snippet).replace(/^…|…$/g, '')
        const query = norm(hit.query)
        for (const term of [snippet, query]) {
          if (!term) continue
          const found = rows.filter(row => norm(row.textContent).includes(term))
          if (found.length === 1) return found[0]
        }
        return key ? rows.find(row => row.getAttribute('data-chat-group-part') === 'response') || rows[0] : null
      }

      // Use a DOM Range rather than rewriting React-owned text or replacing the reader's selection.
      function textRange(doc, row, query) {
        if (!query || !doc.createTreeWalker || !doc.createRange) return
        const walker = doc.createTreeWalker(row, 4)
        const needle = query.toLowerCase()
        const parts = []
        let text = ''
        for (let node = walker.nextNode(); node; node = walker.nextNode()) {
          if (node.parentElement?.closest('[hidden], [aria-hidden="true"], button, style, script')) continue
          parts.push({ node, offset: text.length })
          text += node.data
        }
        const index = text.toLowerCase().indexOf(needle)
        if (index < 0) return
        const start = parts.findLast(part => part.offset <= index)
        const end = parts.findLast(part => part.offset < index + needle.length)
        const range = doc.createRange()
        range.setStart(start.node, index - start.offset)
        range.setEnd(end.node, index + needle.length - end.offset)
        return range
      }

      function reveal(doc, root, row, hit, signal) {
        const win = doc.defaultView
        const reduced = win?.matchMedia?.('(prefers-reduced-motion: reduce)').matches
        row.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' })
        let range
        try { range = textRange(doc, row, hit.query?.trim()) } catch { /* formatted or unmounted text */ }
        const rect = range?.getBoundingClientRect?.()
        if (rect?.height) {
          // The Chat view can use its own scrollport or the conversation's outer one.
          for (let el = row.parentElement; el && el !== root; el = el.parentElement) {
            if (el.scrollHeight <= el.clientHeight || !/^(auto|scroll)$/.test(win?.getComputedStyle?.(el)?.overflowY)) continue
            const port = el.getBoundingClientRect()
            el.scrollTop += rect.top + rect.height / 2 - port.top - port.height / 2
            break
          }
        }
        if (hit.highlight === false) return
        const registry = win?.CSS?.highlights
        if (range && registry && win.Highlight && doc.head) {
          const name = 'tweakeroo-search-hit'
          const paint = new win.Highlight(range)
          const style = doc.createElement('style')
          style.textContent = `::highlight(${name}) { background-color: #ffd354; color: #201800; }`
          doc.head.appendChild(style)
          registry.set(name, paint)
          signal.addEventListener('abort', () => {
            if (registry.get(name) === paint) registry.delete(name)
            style.remove()
          }, { once: true })
        } else {
          const color = 'rgba(246, 180, 29, .30)'
          const animation = row.animate?.([{ backgroundColor: color }, { backgroundColor: color, offset: .72 },
            { backgroundColor: reduced ? color : 'transparent' }], 2200)
          signal.addEventListener('abort', () => animation?.cancel(), { once: true })
        }
      }

      async function open(hit) {
        if (disposed || !hit?.sessionId) return false
        active?.abort()
        const task = active = new AbortController()
        const { signal } = task
        const cancel = () => task.abort()
        const { sessionId, seq } = hit
        let opened = false
        let highlighted = false
        let timer
        try {
          const navigation = resolve('uiWorkspace')
          if (!navigation?.openSession) return false
          navigation.openSession(sessionId)
          opened = true
          if (hit.role === 'title' || typeof document === 'undefined' || signal.aborted) return true
          const doc = document
          const sessions = resolve('sessions')
          const deadline = setTimeout(cancel, 15000)
          signal.addEventListener('abort', () => clearTimeout(deadline), { once: true })
          const stopped = new Promise(done => signal.addEventListener('abort', () => { clearTimeout(timer); done() }, { once: true }))
          const wait = ms => Promise.race([stopped, new Promise(done => { timer = setTimeout(done, ms) })])
          const input = new AbortController()
          signal.addEventListener('abort', () => input.abort(), { once: true })
          for (const type of ['wheel', 'pointerdown', 'keydown']) doc.addEventListener?.(type, cancel, { capture: true, passive: true, signal: input.signal })
          let requested = false
          let lastEntries
          let key
          let mounted = false
          let attempts = 0
          const expanded = new Set()
          while (!signal.aborted) {
            const root = [...doc.querySelectorAll('[data-conversation-content][data-conversation-session]')].find(el =>
              el.getAttribute('data-conversation-session') === sessionId && el.getAttribute('data-conversation-variant') !== 'embedded')
            if (!root) {
              if (mounted) break
              await wait(60)
              continue
            }
            mounted = true
            const binding = sessions?.binding?.(sessionId)
            const session = binding?.session
            const state = session?.getSnapshot?.()
            if (state?.openState === 'error' || state?.removed) break
            if (state?.openState === 'loading' || state?.openState === 'cold' || state?.loadingOlder) { await wait(70); continue }
            if (Number.isSafeInteger(seq) && seq >= 0 && session && !requested) {
              requested = true
              if (session.loadThrough && state?.hasMore !== false) {
                await Promise.race([stopped, session.loadThrough(seq)])
                continue
              }
            }
            if (!key && binding?.eventSource && Number.isSafeInteger(seq)) {
              const entries = binding.eventSource.getSnapshot().entries
              if (entries !== lastEntries) {
                lastEntries = entries
                key = eventKey(entries.find(entry => entry.type === 'event' && entry.event.seq === seq)?.event)
              }
            }
            const row = locate(root, hit, key)
            if (row) {
              const turn = row.getAttribute('data-chat-turn')
              const toggle = row.hasAttribute('data-turn-process-hidden') && /^\d+$/.test(turn)
                ? root.querySelector(`button[data-turn-process="${turn}"][aria-expanded="false"]`)
                : row.closest?.('[data-step-process]')?.querySelector('button[data-process-activity][aria-expanded="false"]')
              if (toggle && !expanded.has(toggle)) { expanded.add(toggle); toggle.click(); await wait(180); continue }
              // Let the native viewport finish restoring the reading position before centering the hit.
              await wait(48)
              if (signal.aborted || row.isConnected === false || root.isConnected === false) break
              reveal(doc, root, row, hit, signal)
              highlighted = hit.highlight !== false
              break
            }
            if (++attempts >= 40) break
            await wait(65)
          }
          input.abort()
          clearTimeout(deadline)
          if (highlighted) timer = setTimeout(cancel, 2400)
        } catch { /* Navigation can succeed even when the host has discarded the requested event. */ }
        finally { if (!highlighted) cancel() }
        return opened
      }
      return { open, dispose() { disposed = true; active?.abort() } }
    }

    // --- src/client/features/workspace/session-search.js ---
    const HISTORY_FIELD = '[data-sidebar-workspace-header] input[type="text"][maxlength]'
    const HISTORY_CSS = `
    [data-sidebar-list-area][data-twk-history-active] > :not([data-twk-history]) {display:none!important}
    [data-twk-history] {min-width:0;width:100%;box-sizing:border-box;padding:0 4px 10px;font-size:13px;line-height:1.45;color:var(--dsw-alias-label-primary,inherit);--hover:var(--dsw-alias-interactive-bg-hover,#8882);--accent:var(--ds-accent-primary,#4d6bfe)}
    [data-twk-history] button {display:block;background:none;border:0;margin:0;box-sizing:border-box;border-radius:8px;cursor:pointer;font:inherit;color:inherit;text-align:start;padding:6px 8px;min-height:30px;min-width:0;max-width:100%}
    [data-twk-history] button:enabled:hover {background:var(--hover)}
    [data-twk-history] button:focus-visible {outline:2px solid var(--accent);outline-offset:-2px}
    [data-twk-history] button:disabled {opacity:.72;cursor:default}
    [data-twk-history] nav {display:flex;gap:2px;flex-wrap:wrap;padding:4px 0 7px}
    [data-twk-history] nav button {font-size:12px;padding:4px 7px;border-radius:12px}
    [data-twk-history] button[aria-pressed=true] {background:color-mix(in srgb,var(--accent) 13%,transparent);color:var(--dsw-alias-label-primary,inherit);font-weight:600}
    [data-twk-history] section {padding:4px 0;border-top:1px solid var(--dsw-alias-border-l2,#8882)}
    [data-twk-history] header {display:flex;align-items:center;gap:2px}
    [data-twk-history] header button:first-child {flex:1;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;font-size:14px;font-weight:550}
    [data-twk-history] header button[aria-expanded] {font-size:12px;white-space:nowrap;flex-shrink:0}
    [data-twk-history] [data-hit] {width:100%;overflow-wrap:anywhere}
    [data-twk-history] [data-hit] span {display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:3;overflow:hidden;white-space:normal}
    [data-twk-history] small,[data-twk-history] [role=status] {font-size:12px;color:var(--dsw-alias-label-secondary,inherit)}
    [data-twk-history] small {margin-inline-end:7px}
    [data-twk-history] [role=status]:not(:empty) {padding:8px}
    [data-twk-history] mark {background:color-mix(in srgb,var(--dsw-alias-state-business-primary,var(--accent)) 25%,transparent);color:inherit;border-radius:3px}
    @keyframes twk-history-in {from{opacity:0;transform:translateY(3px)}}
    @media(prefers-reduced-motion:no-preference){[data-twk-history] section {animation:twk-history-in 140ms ease-out} [data-twk-history] button {transition:background-color 120ms ease}}
    @media(pointer:coarse){[data-twk-history] button{min-height:44px}}
    `

    async function requestSessionSearch(body, signal, onProgress) {
      const payload = onProgress ? { ...body, streamFormat: 'ndjson' } : body
      const data = await localPluginRequest('/plugins/tweakeroo/session-search', payload, t('demo.locale') === 'en', signal, onProgress)
      if (!data.ok) throw new Error(data.error || t('history.error'))
      return data
    }

    function sameSearchOptions(a, b) {
      if (a === b) return true
      if (!a || !b) return false
      return a.enabled === b.enabled && a.includeUser === b.includeUser &&
        a.includeAssistant === b.includeAssistant && a.includeTools === b.includeTools &&
        a.includeArchived === b.includeArchived && a.highlight === b.highlight &&
        a.currentWorkspace === b.currentWorkspace
    }

    function historyFailureKey(error) {
      if (error?.status === 401) return 'auth'
      if (error?.status === 403) return 'localOnly'
      return error?.status === 404 || error?.status === 405 ? 'notLoaded' : 'error'
    }

    function historyQuery(ctx, options, query, mode) {
      const { includeUser, includeAssistant, includeTools, includeArchived } = options
      const body = { action: 'search', query, mode, includeUser, includeAssistant, includeTools, includeArchived }
      if (options.currentWorkspace) {
        const current = currentRowSessionId(serviceOf(ctx, 'sessions')?.list?.getSnapshot?.())
        const rows = serviceOf(ctx, 'workspaces')?.list?.getSnapshot?.()?.items
        body.workspaceId = current && rows?.find(row => row.sessionIds?.includes(current))?.workspaceId
        if (!body.workspaceId) return null
      }
      return body
    }

    // No HTML interpolation: snippets are arbitrary user or model output.
    function appendHistoryText(parent, text, query) {
      if (!query) { parent.append(text); return }
      const pattern = new RegExp(query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'giu')
      let from = 0
      for (const match of text.matchAll(pattern)) {
        const mark = parent.ownerDocument.createElement('mark')
        mark.textContent = match[0]
        parent.append(text.slice(from, match.index), mark)
        from = match.index + match[0].length
      }
      parent.append(text.slice(from))
    }

    function installSessionSearch(ctx, store, {
      doc = globalThis.document, request = requestSessionSearch, createJump = createSearchJump, delay = 180,
      page = doc?.defaultView?.location,
    } = {}) {
      if (!doc?.head || !doc.addEventListener || !store?.subscribe) return () => {}
      let options, enabled = false, focus, style, jump
      const win = doc.defaultView
      // Desktop proxies dsh-app://app requests to its own Host. Do not allow an HTTP host named app.
      const desktop = page?.protocol === 'dsh-app:' && page.host === 'app'
      const loopback = (page?.protocol === 'http:' || page?.protocol === 'https:') &&
        ['localhost', '127.0.0.1', '[::1]'].includes(page.hostname)
      if (!desktop && !loopback) return () => {}
      const label = key => t('history.' + key)
      function node(tag, text) {
        const el = doc.createElement(tag)
        if (text) el.textContent = text
        return el
      }
      function button(text, click) {
        const el = node('button', text)
        el.type = 'button'
        el.addEventListener('click', click)
        return el
      }
      function end() {
        focus?.dispose()
        focus = null
      }
      function attach(input) {
        if (!input?.matches?.(HISTORY_FIELD) || focus?.input === input) return
        const header = input.closest('[data-sidebar-workspace-header]')
        end()
        let area, query = '', mode = 'all', timer, active, composing = false, scope
        const panel = node('div'), nav = node('nav'), list = node('div'), status = node('div')
        panel.setAttribute('data-twk-history', '')
        panel.setAttribute('aria-label', label('name'))
        status.setAttribute('role', 'status')
        panel.append(nav, list, status)
        const filters = ['all', 'title', 'user', 'assistant', 'image']
        if (options.includeTools) filters.push('tool')
        for (const key of filters) {
          const chip = button(label(key), () => {
            mode = key
            search(true)
            // Native outside-click detection blurs the input in the same event.
            queueMicrotask(() => { if (focus?.input === input) input.focus({ preventScroll: true }) })
          })
          chip.dataset.mode = key
          nav.append(chip)
        }
        const dismiss = () => {
          // DSH owns the controlled value, input focus, native clear button and Escape handler.
          input.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
          if (focus?.input === input) end()
        }
        function go(group, hit) {
          if (group.archived) return
          const token = active
          const target = { ...hit, sessionId: group.sessionId, query, highlight: options.highlight }
          Promise.resolve().then(() => jump.open(target)).then(opened => {
            if (opened === false) throw new Error('Navigation unavailable')
            if (token === active) dismiss()
          }).catch(() => { if (token === active) status.textContent = label('jumpError') })
        }
        function renderGroup(group, expanded = false) {
          const block = node('section'), head = node('header')
          const hits = group.hits.filter(hit => hit.role !== 'title')
          const title = button('', () => go(group, hits[0] || { role: 'title' }))
          title.title = group.title || label('untitled')
          title.disabled = group.archived
          appendHistoryText(title, title.title, options.highlight && query)
          head.append(title)
          if (group.archived) head.append(node('small', label('archived')))
          block.append(head)
          if (hits.length > 1 || group.hasMore) {
            const toggle = button(`${expanded ? '▴' : '▾'} ${group.total}`, () => {
              const replacement = renderGroup(group, !expanded)
              block.replaceWith(replacement)
              replacement.querySelector('[aria-expanded]')?.focus({ preventScroll: true })
            })
            toggle.setAttribute('aria-label', t('history.matches', { n: group.total }))
            toggle.setAttribute('aria-expanded', String(expanded))
            head.append(toggle)
          }
          for (const hit of expanded ? hits : hits.slice(0, 1)) {
            const line = button('', () => go(group, hit))
            line.setAttribute('data-hit', '')
            line.disabled = group.archived
            const snippet = node('span')
            snippet.append(node('small', label(hit.hasImage ? 'image' : hit.role)))
            appendHistoryText(snippet, hit.snippet, options.highlight && query)
            line.append(snippet)
            block.append(line)
          }
          if (expanded && group.hasMore) {
            const more = button(label('more'), () => load({ sessionId: group.sessionId, hitOffset: group.nextHitOffset }, more, page => {
              const next = page.groups[0]
              if (!next) { more.remove(); return }
              const replacement = renderGroup({ ...next, hits: group.hits.concat(next.hits) }, true)
              block.replaceWith(replacement)
              replacement.querySelectorAll('[data-hit]')[hits.length]?.focus({ preventScroll: true })
            }))
            block.append(more)
          }
          return block
        }
        function appendPage(page) {
          for (const group of page.groups) list.append(renderGroup(group))
          if (page.hasMore) {
            const more = button(label('more'), () => load({ offset: page.nextOffset }, more, next => {
              more.remove()
              appendPage(next)
            }))
            list.append(more)
          }
          if (!list.childElementCount && !page.partial) status.textContent = label('empty')
        }
        async function load(extra, trigger, apply) {
          const token = active
          if (trigger) trigger.disabled = true
          try {
            if (!trigger) scope = historyQuery(ctx, options, query, mode)
            if (!scope) { status.textContent = label('noWorkspace'); return }
            let streamed = 0
            const stream = !extra?.sessionId
            const onProgress = stream ? progress => {
              if (token !== active || !progress?.group) return
              if (streamed === 0 && trigger) trigger.remove()
              streamed++
              list.append(renderGroup(progress.group))
            } : undefined
            const page = await request({ ...scope, ...extra }, token.signal, onProgress)
            if (token !== active) return
            status.textContent = page.partial ? label('partial') : ''
            apply(streamed > 0 ? { ...page, groups: [] } : page)
          } catch (error) {
            if (token !== active) return
            // Native search has no workspace restriction or role filters.
            const fallback = !trigger && !options.currentWorkspace && mode === 'all'
            status.textContent = label(historyFailureKey(error)) + (fallback ? ' · ' + label('native') : '')
            if (fallback) area.removeAttribute('data-twk-history-active')
          } finally { if (trigger) trigger.disabled = false }
        }
        function cancel() {
          clearTimeout(timer)
          active?.abort()
          active = null
        }
        function search(immediate = false) {
          cancel()
          query = input.value.replace(/\s+/gu, ' ').trim()
          list.replaceChildren()
          if (!area || !query || composing) {
            panel.remove()
            area?.removeAttribute('data-twk-history-active')
            return
          }
          for (const chip of nav.children) chip.setAttribute('aria-pressed', String(chip.dataset.mode === mode))
          active = new AbortController()
          status.textContent = label('busy')
          if (!panel.isConnected) area.prepend(panel)
          area.setAttribute('data-twk-history-active', '')
          area.scrollTop = 0
          timer = setTimeout(() => load({}, null, appendPage), immediate ? 0 : delay)
        }
        const edit = event => { composing = event.isComposing === true; search() }
        const keydown = event => {
          if (composing || event.isComposing || event.keyCode === 229) return
          if (event.key === 'Escape') {
            if (event.target !== input) dismiss()
            else end()
            return
          }
          if (!['ArrowDown', 'ArrowUp', 'Enter'].includes(event.key) || !query) return
          const rows = [...list.querySelectorAll('button:enabled')]
          if (!rows.length) return
          if (event.key === 'Enter') {
            if (event.target === input) { event.preventDefault(); rows[0].click() }
            return
          }
          event.preventDefault()
          const i = rows.indexOf(event.target)
          const next = event.key === 'ArrowDown' ? Math.min(i + 1, rows.length - 1) : i - 1
          ;(rows[next] || input).focus()
        }
        const outside = event => {
          if (!header.contains(event.target) && !area?.contains(event.target) && query) dismiss()
        }
        // React can replace the list in two commits. Keep the input, filter and IME state alive.
        const listObserver = new win.MutationObserver(() => {
          if (active && panel.parentNode !== area) area.prepend(panel)
        })
        function bindList() {
          if (area?.isConnected) return
          listObserver.disconnect()
          area?.removeAttribute('data-twk-history-active')
          area = header.parentElement?.querySelector(':scope > [data-sidebar-list-area]')
          if (area) listObserver.observe(area, { childList: true })
          search()
        }
        const observer = new win.MutationObserver(() => {
          if (!input.isConnected || input.tabIndex < 0) { end(); return }
          bindList()
        })
        observer.observe(input, { attributes: true, attributeFilter: ['tabindex'] })
        // Only watch ancestor edges. Streaming tokens in the conversation never trigger this observer.
        for (let owner = input.parentElement; owner; owner = owner.parentElement) observer.observe(owner, { childList: true })
        input.addEventListener('input', edit)
        input.addEventListener('compositionend', edit)
        input.addEventListener('keydown', keydown)
        panel.addEventListener('keydown', keydown)
        doc.addEventListener('pointerdown', outside, true)
        focus = { input, dispose() {
          cancel()
          observer.disconnect()
          listObserver.disconnect()
          input.removeEventListener('input', edit)
          input.removeEventListener('compositionend', edit)
          input.removeEventListener('keydown', keydown)
          panel.removeEventListener('keydown', keydown)
          doc.removeEventListener('pointerdown', outside, true)
          panel.remove()
          area?.removeAttribute('data-twk-history-active')
        } }
        bindList()
      }
      const discover = event => attach(event.target)
      function disable() {
        if (!enabled) return
        enabled = false
        doc.removeEventListener('focusin', discover, true)
        doc.removeEventListener('input', discover, true)
        end()
        jump.dispose()
        style.remove()
      }
      function sync() {
        const next = store.getSnapshot()?.sessionSearch
        if (sameSearchOptions(next, options)) return
        options = next
        const input = focus?.input || doc.activeElement
        disable()
        if (!options?.enabled || !win?.MutationObserver) return
        enabled = true
        style = node('style', HISTORY_CSS)
        doc.head.append(style)
        jump = createJump(ctx)
        doc.addEventListener('focusin', discover, true)
        doc.addEventListener('input', discover, true)
        attach(input)
      }
      const unsub = store.subscribe(sync)
      sync()
      return () => { unsub?.(); disable() }
    }

    // --- src/client/features/workspace/session-find.js ---
    const findConversation = '[data-conversation-content][data-conversation-session]:not([data-conversation-variant="embedded"])'
    const findCss = `
    ::highlight(tw-find-all){background:#ffe28c;color:#342500}
    ::highlight(tw-find-current){background:#ffad42;color:#261500}
    .tw-find{position:fixed;z-index:1050;display:flex;align-items:center;gap:3px;box-sizing:border-box;padding:5px 6px 5px 12px;border:1px solid var(--dsw-alias-border-l2);border-radius:12px;background:var(--dsw-specific-menu,var(--dsw-alias-bg-layer-2,Canvas));color:var(--dsw-alias-label-primary,CanvasText);box-shadow:var(--dsw-elevation-prominent,0 4px 18px #0002);font:13px/1.5 system-ui}
    .tw-find input{flex:1;min-width:0;background:none;border:0;outline:none;font:inherit;color:inherit;padding:3px 0}
    .tw-find:focus-within{border-color:var(--dsw-alias-border-l3,Highlight)}
    .tw-find output{font-variant-numeric:tabular-nums;font-size:12px;padding-inline:5px;white-space:nowrap;color:var(--dsw-alias-label-secondary)}
    .tw-find output[data-empty=true]{color:var(--dsw-alias-state-error-primary,#cd4242)}
    .tw-find button{display:grid;place-items:center;background:none;border:none;border-radius:7px;width:28px;height:28px;padding:0;cursor:pointer;color:inherit;transition:background .15s}
    .tw-find button:disabled{opacity:.35;cursor:default}
    .tw-find button:enabled:hover{background:var(--dsw-alias-interactive-bg-hover,#8882)}
    @media(prefers-reduced-motion:no-preference){.tw-find{animation:tw-find-in .15s ease-out}}
    @keyframes tw-find-in{from{opacity:0;transform:translateY(-5px)}}`

    function sessionFindShortcut(event) {
      return !event.defaultPrevented && !event.isComposing && !event.shiftKey && !event.altKey &&
        (event.ctrlKey === true || event.metaKey === true) && (event.code === 'KeyF' || event.key?.toLowerCase() === 'f')
    }

    // Search rendered text across inline Markdown boundaries, never across two messages.
    function sessionFindMatches(parts, query) {
      if (!query || !parts.length) return []
      const pattern = new RegExp(query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'giu')
      const text = parts.map(node => node.data).join('')
      const hits = []
      let cursor = 0, base = 0
      for (const match of text.matchAll(pattern)) {
        while (base + parts[cursor].data.length <= match.index) base += parts[cursor++].data.length
        const start = parts[cursor], from = match.index - base
        const end = match.index + match[0].length
        while (base + parts[cursor].data.length < end) base += parts[cursor++].data.length
        hits.push({ start, from, end: parts[cursor], to: end - base })
      }
      return hits
    }

    function collectSessionRanges(root, query) {
      const doc = root.ownerDocument, ranges = []
      if (!query) return ranges
      const EXCLUDE = 'script,style,textarea,button,[hidden],[aria-hidden="true"],[inert]'
      for (const row of root.querySelectorAll('[data-chat-node-key]')) {
        if (row.closest('[data-conversation-content]') !== root || row.closest('[data-turn-process-hidden],[hidden]')) continue
        const walker = doc.createTreeWalker(row, 5, {
          acceptNode(node) {
            if (node.nodeType === 1) {
              if (node === row) return 3
              if (node.hasAttribute('data-chat-node-key') || node.matches?.(EXCLUDE)) return 2
              return 3
            }
            if (!node.data) return 3
            const parent = node.parentElement
            if (parent?.checkVisibility && !parent.checkVisibility({ visibilityProperty: true })) return 3
            return 1
          },
        })
        const parts = []
        for (let node = walker.nextNode(); node; node = walker.nextNode()) parts.push(node)
        for (const hit of sessionFindMatches(parts, query)) {
          const range = doc.createRange()
          range.setStart(hit.start, hit.from)
          range.setEnd(hit.end, hit.to)
          ranges.push(range)
        }
      }
      return ranges
    }

    function installSessionFind(ctx, store, doc = globalThis.document) {
      const win = doc?.defaultView
      if (!win?.CSS?.highlights || !win.Highlight || !doc.head) return () => {}
      let current, enabled = false
      function show(root) {
        const sessionId = root.dataset.conversationSession
        const previous = doc.activeElement
        const en = t('demo.locale') === 'en'
        const label = (zh, english) => en ? english : zh
        const style = doc.createElement('style')
        style.textContent = findCss
        doc.head.append(style)
        const bar = doc.createElement('div')
        bar.className = 'tw-find'
        bar.setAttribute('role', 'search')
        const input = doc.createElement('input')
        input.placeholder = label('在此会话中查找', 'Find in conversation')
        input.setAttribute('aria-label', input.placeholder)
        input.spellcheck = false
        input.autocomplete = 'off'
        input.maxLength = 256
        const count = doc.createElement('output')
        count.setAttribute('aria-live', 'polite')
        bar.append(input, count)
        function button(title, path, action) {
          const node = doc.createElement('button')
          node.type = 'button'
          node.title = title
          node.setAttribute('aria-label', title)
          node.innerHTML = `<svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="${path}"/></svg>`
          node.onclick = action
          bar.append(node)
          return node
        }
        const up = button(label('上一个', 'Previous') + ' (Shift+Enter)', 'M3 10l5-5 5 5', () => move(-1))
        const down = button(label('下一个', 'Next') + ' (Enter)', 'M3 6l5 5 5-5', () => move(1))
        button(label('关闭', 'Close') + ' (Esc)', 'M4 4l8 8M4 12l8-8', () => close(true))
        doc.body.append(bar)
        const registry = win.CSS.highlights
        const all = new win.Highlight(), active = new win.Highlight()
        active.priority = 1
        registry.set('tw-find-all', all)
        registry.set('tw-find-current', active)
        let hits = [], index = 0, query = '', timer, editTimer, loading = false, partial = false, closed = false
        const session = serviceOf(ctx, 'sessions')?.binding?.(sessionId)?.session
        function position() {
          if (!root.isConnected || root.dataset.conversationSession !== sessionId || !root.getClientRects().length) return close(false)
          const rect = root.getBoundingClientRect()
          const width = Math.min(360, rect.width - 24, win.innerWidth - 24)
          bar.style.width = `${width}px`
          bar.style.left = `${Math.max(12, Math.min(rect.right, win.innerWidth) - width - 12)}px`
          bar.style.top = `${Math.max(8, rect.top + 8)}px`
        }
        function paint(scroll) {
          active.clear()
          up.disabled = down.disabled = !hits.length
          count.dataset.empty = String(!!query && !hits.length && !loading)
          count.textContent = !query ? '' : `${hits.length ? index + 1 : 0}/${hits.length}${loading ? ' …' : partial ? ' *' : ''}`
          count.title = partial ? label('部分历史未加载', 'Some history could not be loaded') : ''
          const range = hits[index]
          if (!range) return
          active.add(range)
          if (!scroll) return
          const parent = range.startContainer.parentElement
          parent?.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' })
          for (let el = parent; el && root.contains(el); el = el.parentElement) {
            const rect = range.getBoundingClientRect(), viewport = el.getBoundingClientRect()
            const css = win.getComputedStyle(el)
            if (el.scrollHeight > el.clientHeight && /auto|scroll/.test(css.overflowY)) el.scrollTop += rect.top - viewport.top + (rect.height - el.clientHeight) / 2
            if (el.scrollWidth > el.clientWidth && /auto|scroll/.test(css.overflowX)) el.scrollLeft += rect.left - viewport.left + (rect.width - el.clientWidth) / 2
          }
        }
        function scan(reset) {
          clearTimeout(timer); timer = undefined
          if (closed) return
          const before = hits[index]
          query = input.value
          hits = collectSessionRanges(root, query)
          const retained = !reset && before ? hits.findIndex(r => r.startContainer === before.startContainer && r.startOffset === before.startOffset) : -1
          index = retained >= 0 ? retained : 0
          all.clear()
          for (const range of hits) all.add(range)
          paint(reset || (!before && hits.length))
        }
        async function edit() {
          clearTimeout(editTimer); editTimer = undefined
          scan(true)
          // Only page back after a non-empty query, through the active session's own binding.
          if (!query || loading || !session?.loadThrough || !session.getSnapshot?.().hasMore) return
          loading = true; paint(false)
          try {
            await session.loadThrough(0)
            partial = !!session.getSnapshot().hasMore
          } catch { partial = true }
          finally { loading = false; if (!closed && input.value === query) scan(false) }
        }
        function move(step) {
          input.focus({ preventScroll: true })
          if (input.value !== query) { void edit(); if (step > 0) return }
          if (timer) scan(false)
          if (!hits.length) return
          index = (index + step + hits.length) % hits.length
          paint(true)
        }
        const changes = new win.MutationObserver(() => {
          if (root.dataset.conversationSession !== sessionId) return close(false)
          if (query && !timer && !editTimer && input.value === query) timer = setTimeout(() => scan(false), 180)
        })
        changes.observe(root, { childList: true, characterData: true, subtree: true, attributes: true, attributeFilter: ['data-conversation-session', 'data-turn-process-hidden', 'hidden', 'aria-hidden'] })
        const resize = new win.ResizeObserver(position)
        resize.observe(root)
        win.addEventListener('resize', position)
        input.oninput = event => {
          clearTimeout(timer); timer = undefined
          clearTimeout(editTimer); editTimer = undefined
          if (!event.isComposing) editTimer = setTimeout(edit, 100)
        }
        input.oncompositionend = () => { clearTimeout(editTimer); editTimer = setTimeout(edit, 100) }
        function close(restore) {
          if (closed) return
          closed = true
          clearTimeout(timer)
          clearTimeout(editTimer)
          changes.disconnect(); resize.disconnect()
          win.removeEventListener('resize', position)
          registry.delete('tw-find-all'); registry.delete('tw-find-current')
          bar.remove(); style.remove(); current = null
          if (restore && previous?.isConnected) previous.focus({ preventScroll: true })
        }
        current = { bar, root, input, close, move }
        position()
        const selection = win.getSelection?.()
        if (selection && root.contains(selection.anchorNode) && !selection.isCollapsed) input.value = selection.toString().slice(0, 256)
        input.focus(); input.select()
        if (input.value) void edit()
      }
      function keydown(event) {
        if (event.defaultPrevented || event.isComposing || event.keyCode === 229) return
        const target = event.target
        const inBar = current?.bar.contains(target)
        if (!inBar && target?.closest?.('[data-sidebar-right-tab],[data-document-preview],.xterm,[role="dialog"],dialog,[data-conversation-variant="embedded"]')) return
        if (sessionFindShortcut(event)) {
          const root = target?.closest?.(findConversation) ?? [...doc.querySelectorAll(findConversation)].find(el => el.getClientRects().length && !el.closest('[hidden],[inert]'))
          if (!root || (!inBar && target !== doc.body && !root.contains(target) && target?.closest?.('input,textarea,[contenteditable="true"]'))) return
          event.preventDefault(); event.stopPropagation()
          if (current?.root !== root) { current?.close(false); show(root) }
          else { current.input.focus(); current.input.select() }
        } else if (current && event.key === 'Escape' && (inBar || current.root.contains(target) || target === doc.body)) {
          event.preventDefault(); event.stopPropagation(); current.close(inBar)
        } else if (inBar && target === current.input && event.key === 'Enter') {
          event.preventDefault(); event.stopPropagation(); current.move(event.shiftKey ? -1 : 1)
        }
      }
      function disable() {
        doc.removeEventListener('keydown', keydown, true)
        current?.close(false)
        enabled = false
      }
      function sync() {
        const next = store.getSnapshot().sessionFind === true
        if (next === enabled) return
        if (!next) return disable()
        enabled = true
        doc.addEventListener('keydown', keydown, true)
      }
      const unsubscribe = store.subscribe(sync)
      sync()
      return () => { unsubscribe(); disable() }
    }

    // --- src/client/features/workspace/archive-delete.js ---
    // The menu unmounts on dismissal. Own the dialog independently of that row.
    function confirmArchiveDelete(doc, sessionId, name, request = apiPost) {
      const dialog = doc.createElement('dialog')
      dialog.setAttribute('role', 'alertdialog')
      dialog.setAttribute('aria-labelledby', 'tweakeroo-delete-title')
      dialog.setAttribute('aria-describedby', 'tweakeroo-delete-warning')
      dialog.style.cssText = 'margin:auto;width:min(420px,90vw);max-height:85vh;padding:0;border:1px solid #8884;border-radius:16px;color:inherit;background:var(--dsw-alias-bg-base,Canvas);box-shadow:0 16px 60px #0003'
      function add(parent, tag, text, css) {
        const el = doc.createElement(tag)
        el.textContent = text
        el.style.cssText = css
        parent.appendChild(el)
        return el
      }
      const panel = add(dialog, 'div', '', 'padding:22px;line-height:1.55;overflow-wrap:anywhere')
      add(panel, 'div', t('archive.delete.title'), 'font-size:16px;font-weight:600').id = 'tweakeroo-delete-title'
      add(panel, 'div', t('archive.delete.warning', { name }), 'margin-top:8px;font-size:14px;unicode-bidi:plaintext').id = 'tweakeroo-delete-warning'
      const error = add(panel, 'div', '', 'color:var(--dsw-alias-text-error,#cf4242);font-size:13px')
      error.setAttribute('role', 'alert')
      const actions = add(panel, 'div', '', 'display:flex;justify-content:flex-end;gap:10px;margin-top:22px')
      const css = 'min-height:36px;padding:0 16px;border:0;border-radius:9px;cursor:pointer;font:inherit;font-size:14px;'
      const cancel = add(actions, 'button', t('archive.delete.cancel'), css + 'background:#8882;color:inherit')
      const confirm = add(actions, 'button', t('archive.delete.action'), css + 'background:#bf2929;color:white')
      cancel.autofocus = true
      dialog.onclose = () => dialog.remove()
      dialog.oncancel = e => { if (cancel.disabled) e.preventDefault() }
      dialog.onclick = e => { if (e.target === dialog && !cancel.disabled) dialog.close() }
      cancel.onclick = () => dialog.close()
      confirm.onclick = async () => {
        if (confirm.disabled) return
        confirm.disabled = cancel.disabled = true
        confirm.textContent = t('archive.delete.pending')
        let result
        try { result = await request('/plugins/tweakeroo/archive-delete', { sessionId, confirmed: true }) } catch { /* unknown outcome */ }
        if (result?.ok && result.deleted && !result.error) return dialog.close()
        const code = ['busy', 'stale', 'unsupported', 'cleanup'].includes(result?.error) ? result.error : 'failed'
        error.textContent = t(`archive.delete.${code}`)
        confirm.remove()
        cancel.disabled = false
        cancel.focus()
      }
      doc.body.appendChild(dialog)
      dialog.showModal()
      cancel.focus()
      if (!doc.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
        dialog.animate?.([{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], { duration: 150 })
      }
      return dialog
    }

    function installArchiveDelete(ctx, R, settingsStore) {
      let unmount
      function sync() {
        if (settingsStore.getSnapshot().archiveDelete === true) {
          unmount ??= mountArchiveDelete(ctx, R)
        } else if (unmount) {
          unmount()
          unmount = undefined
        }
      }
      const unsubscribe = settingsStore.subscribe(sync)
      sync()
      return () => { unsubscribe(); unmount?.() }
    }

    function mountArchiveDelete(ctx, R) {
      const slots = serviceOf(ctx, 'slots')
      const list = serviceOf(ctx, 'workspaces')?.list
      const page = typeof window === 'undefined' ? null : window.location
      const desktop = page?.protocol === 'dsh-app:' && page.host === 'app'
      const loopback = (page?.protocol === 'http:' || page?.protocol === 'https:') &&
        ['localhost', '127.0.0.1', '[::1]'].includes(page.hostname)
      if (!list?.subscribe || !(desktop || loopback)) return () => {}
      let dialog
      let active = true
      const archived = id => active && list.getSnapshot()?.archivedSessionIds?.includes(id) === true
      function open({ sessionId, displayTitle }) {
        if (dialog?.open || !archived(sessionId)) return
        dialog = confirmArchiveDelete(window.document, sessionId, displayTitle?.trim() || sessionId,
          (path, body) => archived(sessionId) ? apiPost(path, body) : { ok: false, error: 'stale' })
      }
      // DSH's sidebar context menu renders the native restore action in the footer at 600.
      // Use that same target for both right-click and the ellipsis, never sessionHeader.
      const register = sub => sub.contextMenus.register({
        id: 'tweakeroo.delete-archived', target: 'session', order: 610,
        observe: () => [list],
        resolve: target => archived(target.sessionId) ? [{
          id: 'delete-archived', label: t('archive.delete.action'), icon: { key: 'workspace.delete' },
          danger: true, afterContent: true, run: () => open(target),
        }] : [],
      })
      const stopMenu = typeof ctx.inject === 'function' ? ctx.inject(['contextMenus'], register)
        : ctx.contextMenus?.register ? register(ctx) : null
      const name = 'sidebar.workspaces.session.row.action'
      const stopRow = R && slots?.inject?.(name, () => {
        const h = R.createElement
        function DeleteAction({ sessionId, displayTitle, useSessionAccess }) {
          useLocaleRevision(R)
          const visible = R.useSyncExternalStore(cb => list.subscribe(cb), () => archived(sessionId))
          const allowed = useSessionAccess?.(sessionId, 'workspace/unarchiveSession')
          if (!visible || allowed === false) return null
          const label = t('archive.delete.action')
          const onClick = () => open({ sessionId, displayTitle })
          return h('button', { type: 'button', title: label, 'aria-label': label,
            onClick, style: { display: 'flex', alignItems: 'center', gap: 8, border: 0, background: 'transparent',
              cursor: 'pointer', color: 'var(--dsw-alias-text-error,#d74a4a)', padding: 4,
              width: 22, fontSize: 13, borderRadius: 6 } },
          h('svg', { width: 14, height: 14, viewBox: '0 0 24 24', 'aria-hidden': true, stroke: 'currentColor', fill: 'none', strokeWidth: 1.8, strokeLinecap: 'round' },
            h('path', { d: 'M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7' })))
        }
        return slots.register({ name, id: 'tweakeroo-delete-archived', order: 150 }, DeleteAction)
      })
      return () => {
        active = false
        if (dialog?.open) dialog.close()
        for (const stop of [stopRow, stopMenu]) {
          if (typeof stop === 'function') stop()
          else stop?.dispose?.()
        }
      }
    }

    // --- src/client/features/composer/quick-attach.js ---
    // Quick Attach (Paperclip) circular button engine for dsh-tweakeroo (MIT).
    // - Default OFF (`quickAttachButton: false`): zero slot registrations, zero style tags, zero listeners.
    // - Registers a circular paperclip button in `conversation.input.left`, ordered directly to the LEFT
    //   of DSH's `+` button (`order: -3` vs `+` at `order: -2`), sized identically to `+`, and wired to
    //   trigger DSH's native hidden `<input type="file" multiple>` upload flow on click.


    const ATTACH_STYLE_ID = 'dsh-tweakeroo-quick-attach-style'
    const ATTACH_GLOBAL_CLEANUP_KEY = '__dshTweakerooQuickAttachCleanup'

    function ensureAttachStyles() {
      if (typeof document === 'undefined' || !document.head) return
      if (document.getElementById(ATTACH_STYLE_ID)) return
      const style = document.createElement('style')
      style.id = ATTACH_STYLE_ID
      style.textContent = [
        // Keep DSH's `+` button first (-3), paperclip upload right after `+` (-2), and prompt presets at (-1).
        'div:has(> input[type="file"]):has(.dsh-tk-attach-btn) > button:first-of-type { order: -3; }',
        '.dsh-tk-attach-btn {',
        '  order: -2;',
        '  display: grid;',
        '  place-items: center;',
        '  flex: none;',
        '  width: 32px;',
        '  height: 32px;',
        '  padding: 0;',
        '  border: none;',
        '  border-radius: 999px;',
        '  corner-shape: round;',
        '  background: var(--dsw-specific-selector, rgba(128, 128, 128, 0.12));',
        '  color: var(--dsw-alias-label-primary, inherit);',
        '  cursor: pointer;',
        '  transition: background-color 140ms ease, transform 140ms cubic-bezier(0.22, 1, 0.36, 1), box-shadow 180ms ease, opacity 140ms ease;',
        '}',
        '@media (hover: hover) {',
        '  .dsh-tk-attach-btn:hover:not(:disabled) {',
        '    background: var(--dsw-alias-interactive-bg-hover-solid, rgba(128, 128, 128, 0.2));',
        '  }',
        '}',
        '.dsh-tk-attach-btn:active:not(:disabled) { transform: scale(0.93); }',
        '.dsh-tk-attach-btn:disabled { opacity: 0.5; cursor: default; }',
        '.dsh-tk-attach-btn:focus-visible { outline: none; box-shadow: 0 0 0 2px var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary, #2563eb)); }',
      ].join('\n')
      document.head.appendChild(style)
    }

    function removeAttachStyles() {
      if (typeof document === 'undefined') return
      const el = document.getElementById(ATTACH_STYLE_ID)
      if (el && el.parentNode) el.parentNode.removeChild(el)
    }

    const QUICK_ATTACH_ICON_PATH = 'M11.75 5.75V10.25A3.75 3.75 0 0 1 4.25 10.25V4.75A2.5 2.5 0 0 1 9.25 4.75V10.25A1.25 1.25 0 0 1 6.75 10.25V5.75'

    function PaperclipGlyph(R) {
      const h = R.createElement
      // Upright vertical paperclip matching DSH's native attachment icon geometry.
      return h(
        'svg',
        {
          width: 15,
          height: 15,
          viewBox: '0 0 16 16',
          fill: 'none',
          'aria-hidden': 'true',
          style: { display: 'block', flexShrink: 0 },
        },
        h('path', {
          d: QUICK_ATTACH_ICON_PATH,
          stroke: 'currentColor',
          strokeWidth: 1.5,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
        }),
      )
    }

    function findComposerFileInput(btnEl) {
      if (!btnEl) return null
      const parent = btnEl.parentElement
      const direct = parent?.querySelector?.('input[type="file"]')
      if (direct) return direct
      const card = btnEl.closest?.('[data-composer-card]')
      return card?.querySelector?.('input[type="file"]') || null
    }

    function findSiblingPlusButton(btnEl) {
      const parent = btnEl?.parentElement
      if (!parent || typeof parent.querySelectorAll !== 'function') return null
      const buttons = parent.querySelectorAll('button')
      for (const cand of buttons) {
        if (
          cand !== btnEl
          && !cand.classList?.contains('dsh-tk-attach-btn')
          && !cand.classList?.contains('dsh-tk-preset-btn')
        ) {
          return cand
        }
      }
      return null
    }

    function installQuickAttachButton(ctx, settingsStore) {
      if (!ctx || !settingsStore) return () => {}

      if (typeof window !== 'undefined' && typeof window[ATTACH_GLOBAL_CLEANUP_KEY] === 'function') {
        try { window[ATTACH_GLOBAL_CLEANUP_KEY]() } catch { /* ignore */ }
        window[ATTACH_GLOBAL_CLEANUP_KEY] = null
      }

      const slots = serviceOf(ctx, 'slots')
      let disposed = false
      let disposeSlotReg = null

      function createAttachButtonComponent() {
        const R = React
        const h = R.createElement

        return function QuickAttachToolbarButton() {
          useLocaleRevision(R)
          const state = typeof R.useSyncExternalStore === 'function'
            ? R.useSyncExternalStore(settingsStore.subscribe, settingsStore.getSnapshot)
            : settingsStore.getSnapshot()

          const triggerRef = R.useRef ? R.useRef(null) : { current: null }
          const [inputDisabled, setInputDisabled] = R.useState(false)

          const useEffectOrLayout = typeof R.useLayoutEffect === 'function' ? R.useLayoutEffect : R.useEffect
          if (typeof useEffectOrLayout === 'function') {
            // Mirror exact computed dimensions of DSH's sibling `+` button and track file input disabled state.
            useEffectOrLayout(() => {
              const btn = triggerRef.current
              if (!btn || typeof window === 'undefined') return

              const syncSize = () => {
                if (typeof window.getComputedStyle !== 'function') return
                const plusBtn = findSiblingPlusButton(btn)
                if (!plusBtn) return
                const cs = window.getComputedStyle(plusBtn)
                const w = parseFloat(cs.width)
                const hPx = parseFloat(cs.height)
                if (Number.isFinite(w) && w >= 20 && w <= 64) btn.style.width = `${w}px`
                if (Number.isFinite(hPx) && hPx >= 20 && hPx <= 64) btn.style.height = `${hPx}px`
                if (cs.borderRadius) btn.style.borderRadius = cs.borderRadius
              }
              syncSize()

              let ro = null
              const plusBtn = findSiblingPlusButton(btn)
              if (plusBtn && typeof ResizeObserver === 'function') {
                ro = new ResizeObserver(syncSize)
                ro.observe(plusBtn)
              }

              const fileInput = findComposerFileInput(btn)
              const syncDisabled = () => {
                const cur = findComposerFileInput(btn)
                setInputDisabled(Boolean(cur && cur.disabled))
              }
              syncDisabled()

              let mo = null
              if (fileInput && typeof MutationObserver === 'function') {
                mo = new MutationObserver(syncDisabled)
                mo.observe(fileInput, { attributes: true, attributeFilter: ['disabled'] })
              }

              return () => {
                if (ro) ro.disconnect()
                if (mo) mo.disconnect()
              }
            }, [state.quickAttachButton])
          }

          if (state.quickAttachButton !== true) return null

          const handleClick = (e) => {
            e.preventDefault()
            e.stopPropagation()
            const fileInput = findComposerFileInput(triggerRef.current)
            if (!fileInput || fileInput.disabled) return
            try {
              fileInput.click()
            } catch { /* ignore */ }
          }

          const label = t('general.quickAttach.tooltip')

          return h(
            'button',
            {
              ref: triggerRef,
              type: 'button',
              className: 'dsh-tk-attach-btn',
              disabled: inputDisabled,
              'aria-label': label,
              title: label,
              onMouseDown: (e) => e.preventDefault(),
              onClick: handleClick,
            },
            PaperclipGlyph(R),
          )
        }
      }

      function installSlot() {
        if (disposeSlotReg || !slots || typeof slots.register !== 'function' || !React) return
        ensureAttachStyles()
        const Btn = createAttachButtonComponent()
        const registerNow = () => {
          try {
            return slots.register(
              {
                name: 'conversation.input.left',
                id: 'tweakeroo-quick-attach',
                order: -20,
              },
              Btn,
            )
          } catch {
            return () => {}
          }
        }
        if (typeof slots.inject === 'function') {
          disposeSlotReg = slots.inject('conversation.input.left', registerNow)
        } else {
          disposeSlotReg = registerNow()
        }
      }

      function uninstallSlot() {
        if (disposeSlotReg) {
          const d = disposeSlotReg
          disposeSlotReg = null
          try { d() } catch { /* ignore */ }
        }
        removeAttachStyles()
      }

      const sync = () => {
        if (disposed) return
        if (settingsStore.getSnapshot().quickAttachButton === true) {
          installSlot()
        } else {
          uninstallSlot()
        }
      }

      const unsubStore = settingsStore.subscribe(sync)
      sync()

      const dispose = () => {
        if (disposed) return
        disposed = true
        unsubStore()
        uninstallSlot()
        if (typeof window !== 'undefined' && window[ATTACH_GLOBAL_CLEANUP_KEY] === dispose) {
          window[ATTACH_GLOBAL_CLEANUP_KEY] = null
        }
      }

      if (typeof window !== 'undefined') {
        window[ATTACH_GLOBAL_CLEANUP_KEY] = dispose
      }

      return dispose
    }

    // --- src/client/features/composer/smart-list.js ---
    // Alphabetic numbering follows spreadsheet columns (z -> aa, AZ -> BA).
    function advanceListToken(token) {
      if (/^\d/.test(token)) return String(BigInt(token) + 1n).padStart(token.length, '0')
      const first = token === token.toUpperCase() ? 'A' : 'a'
      const last = first === 'A' ? 'Z' : 'z'
      let i = token.length - 1
      while (i >= 0 && token[i] === last) i--
      if (i < 0) return first.repeat(token.length + 1)
      return token.slice(0, i) + String.fromCharCode(token.charCodeAt(i) + 1) + first.repeat(token.length - i - 1)
    }

    function smartListPrefix(line) {
      const bullet = /^(\s*[-+*•]\s+)(?:\[[ xX]\](\s+))?(.*)$/u.exec(line)
      if (bullet) {
        if (!bullet[3].trim() || /^\[[ xX]\]$/.test(bullet[3])) return null
        return bullet[1] + (bullet[2] ? '[ ]' + bullet[2] : '')
      }
      const match = /^(\s*)([(（]?)(\d{1,32}|[a-z]{1,2}|[A-Z]{1,2})([)）.．、])(\s*)(\S)/u.exec(line)
      if (!match) return null
      const [, indent, open, token, end, gap, body] = match
      if (open && end !== (open === '(' ? ')' : '）')) return null
      // Avoid decimals, filenames, domains and member access. CJK needs no separator.
      if (!gap && /[.．]/.test(end) && !/^[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u.test(body)) return null
      return indent + open + advanceListToken(token) + end + gap
    }

    // Walk back only to the last soft break or paragraph, including split inline spans.
    function smartListLine(root, node, offset) {
      let text = ''
      while (node) {
        if (node.nodeType === 3) {
          const part = node.data.slice(0, offset)
          const breakAt = part.lastIndexOf('\n')
          text = part.slice(breakAt + 1) + text
          if (breakAt >= 0) break
          offset = 0
        }
        if (offset > 0) node = node.childNodes[offset - 1]
        else {
          while (node !== root && !node.previousSibling && !/^(P|DIV)$/.test(node.nodeName)) node = node.parentNode
          if (node === root || /^(P|DIV)$/.test(node.nodeName)) break
          node = node.previousSibling
        }
        if (/^(BR|P|DIV)$/.test(node.nodeName)) break
        offset = node.nodeType === 3 ? node.data.length : node.childNodes.length
      }
      return text
    }

    /**
     * Intercept Enter inside a contenteditable composer for smart-list continuation
     * and optional Enter-for-newline swapping.
     */
    function handleSmartListKey(event, card, actions, phase, { smartList, enterForNewline }) {
      if (event.defaultPrevented || event.key !== 'Enter' || event.ctrlKey || event.altKey || event.metaKey
        || event.isComposing || event.keyCode === 229 || (phase && phase !== 'plain')) return
      const root = event.target?.closest?.('[contenteditable="true"]')
      if (!root || !card.contains(root) || root.getAttribute?.('aria-activedescendant')) return
      if (enterForNewline) {
        // Keep the original trusted event and let the editor handle send, queue and undo.
        // Only shadow this event's modifier, never the KeyboardEvent prototype.
        try {
          Object.defineProperty(event, 'shiftKey', { configurable: true, value: !event.shiftKey })
        } catch {
          // A frozen Enter event must not accidentally send the user's draft.
          event.preventDefault()
          event.stopPropagation()
          return
        }
      }
      if (!event.shiftKey || !smartList || !actions) return
      const selection = root.ownerDocument.getSelection()
      if (!selection?.isCollapsed || !selection.anchorNode || !root.contains(selection.anchorNode)) return
      const prefix = smartListPrefix(smartListLine(root, selection.anchorNode, selection.anchorOffset))
      if (!prefix) return
      const span = actions.captureInsertion?.()
      if (!span || span.start !== span.end || !actions.insertText?.('\n' + prefix, span)) return
      event.preventDefault()
      event.stopPropagation()
    }

    function ComposerKeyAnchor({ useInput, inputActions, store }) {
      const ref = React.useRef(null)
      const phase = useInput?.(state => state.phase)
      React.useEffect(() => {
        const card = ref.current?.closest('[data-composer-card]')
        if (!card) return
        const listener = event => {
          if (event.key === 'Enter') handleSmartListKey(event, card, inputActions, phase, store.getSnapshot())
        }
        card.addEventListener('keydown', listener, true)
        return () => card.removeEventListener('keydown', listener, true)
      }, [inputActions, phase, store])
      return React.createElement('span', { ref, hidden: true })
    }

    function installSmartList(ctx, store) {
      const slots = serviceOf(ctx, 'slots')
      if (!slots?.register) return () => {}
      const name = 'conversation.input.overlay'
      const register = () => slots.register({ name, id: 'tweakeroo-smart-list', order: 60 },
        props => React.createElement(ComposerKeyAnchor, { ...props, store }))
      let release
      function sync() {
        const { smartList, enterForNewline } = store.getSnapshot()
        if (!smartList && !enterForNewline) {
          release?.()
          release = undefined
        } else if (!release) {
          release = slots.inject ? slots.inject(name, register) : register()
        }
      }
      const unsubscribe = store.subscribe(sync)
      sync()
      return () => {
        unsubscribe()
        release?.()
        release = undefined
      }
    }

    // --- src/client/features/composer/cache-hit.js ---
    // Match the session UsagePill's disjoint input buckets, excluding generated tokens.
    function preciseCachePercent(usage) {
      if (!usage) return null
      const { uncachedInputTokens, cacheReadTokens, cacheWriteTokens } = usage
      const buckets = [uncachedInputTokens, cacheReadTokens, cacheWriteTokens]
      if (!buckets.every(n => Number.isSafeInteger(n) && n >= 0)) return null
      const total = buckets.reduce((sum, n) => sum + BigInt(n), 0n)
      if (!total) return null
      // Exact half-up rounding. Keep 100.00 exclusive to full hits, as in DSH.
      const units = (BigInt(cacheReadTokens) * 10000n + total / 2n) / total
      if (units === 10000n && (uncachedInputTokens || cacheWriteTokens)) return '99.99'
      return `${units / 100n}.${String(units % 100n).padStart(2, '0')}`
    }

    // The detailed dialog has a raw percentage in its first <dt>/<dd> fragment;
    // unlike the pill label, tooltip and accessible name, it bypasses translation.
    function cacheHitDetails(R, pill, percent, nativePercent) {
      const list = pill?.props?.children
      if (!list?.props?.['data-session-stats-usage']) return pill
      const rows = list.props.children
      const first = rows?.[0]
      const pair = first?.props?.children
      if (!Array.isArray(rows) || !Array.isArray(pair) || pair[1]?.type !== 'dd'
          || pair[1].props.children !== `${nativePercent}%`) return pill
      const value = R.cloneElement(pair[1], null, `${percent}%`)
      const row = R.cloneElement(first, null, pair[0], value)
      return R.cloneElement(pill, null, R.cloneElement(list, null, row, ...rows.slice(1)))
    }

    function createPreciseUsagePill(R, renderUsage) {
      return function PreciseUsagePill(props) {
        let percent = null
        let nativePercent
        // Delegate the native memo render unchanged on every render (including its
        // hooks). Read the very same projection, scoped to this dock's session.
        const pill = renderUsage({
          ...props,
          useProjection(key, ...args) {
            const value = props.useProjection(key, ...args)
            if (key === 'tokenUsage') percent = preciseCachePercent(value)
            return value
          },
          t(key, params, ...args) {
            if (key === 'stats.cacheHit' && percent !== null) {
              nativePercent = params.percent
              return props.t(key, { ...params, percent }, ...args)
            }
            return props.t(key, params, ...args)
          },
        })
        return nativePercent === undefined ? pill : cacheHitDetails(R, pill, percent, nativePercent)
      }
    }

    function installCacheHitPrecision(ctx, store, R = typeof React === 'undefined' ? null : React) {
      const slots = serviceOf(ctx, 'slots')
      if (!R?.cloneElement || !slots?.entries || !slots.register || !slots.subscribe) return () => {}
      const name = 'conversation.composer.dock'
      let current
      let unregister
      function sync() {
        const native = store.getSnapshot().preciseCacheHit === true
          ? slots.entries(name).find(entry => entry.options?.id === 'usage' && entry.locale === 'chat'
            && (entry.options.priority ?? 0) === 0 && typeof entry.component?.type === 'function')
          : undefined
        if (native === current) return
        current = native
        unregister?.()
        unregister = undefined
        if (!native) return
        // Register an override only while enabled. No changes to the original entry,
        // so disabling immediately restores it and leaves other dock entries intact.
        if (slots.entries(name).some(e => e.options?.id === 'usage' && e.options.priority === -1)) {
          current = undefined
          return
        }
        unregister = slots.register({
          name, id: 'usage', priority: -1, order: native.options.order,
          locale: native.locale, inject: native.inject,
        }, createPreciseUsagePill(R, native.component.type))
      }
      const stopDock = slots.subscribe(name, sync)
      const stopSettings = store.subscribe(sync)
      sync()
      return () => {
        stopSettings()
        stopDock()
        unregister?.()
      }
    }

    // --- src/client/features/composer/full-access.js ---
    // Keep this opt-in local: host preference sync must not opt in other clients.
    const fullAccessKey = 'dsh-tweakeroo:skip-full-access-confirmation'
    const fullAccessId = 'danger-full-access'
    const permissionSlot = 'conversation.input.permission'
    const fullAccessListeners = new Set()

    function skipFullAccess() {
      try { return localStorage.getItem(fullAccessKey) === 'true' } catch { return false }
    }

    function setSkipFullAccess(enabled) {
      try { localStorage.setItem(fullAccessKey, String(enabled === true)) } catch {
        window.alert(t('general.fullAccess.saveError'))
        return
      }
      for (const listener of fullAccessListeners) listener()
    }

    function subscribeFullAccess(listener) {
      fullAccessListeners.add(listener)
      const sync = e => { if (!e.key || e.key === fullAccessKey) listener() }
      window.addEventListener('storage', sync)
      return () => {
        fullAccessListeners.delete(listener)
        window.removeEventListener('storage', sync)
      }
    }

    // Never hide a genuine Custom mode outside this specific transition.
    function fullAccessDisplay(selection, phase, available) {
      if (!selection || !available || (phase !== 'submitting' && phase !== 'settling')) return selection
      return { ...selection, currentValue: fullAccessId }
    }

    function createPermissionPicker(R, renderNative) {
      function Picker(props) {
        const selection = props.useProjection('permissions')
        const catalog = props.usePermissionCatalog(state => state.value)
        const [phase, setPhase] = R.useState('idle')
        const busy = R.useRef(false)
        const available = catalog?.options?.some(option => option.value === fullAccessId)
        const current = selection?.currentValue
        const display = fullAccessDisplay(selection, phase, available)
        const pending = display !== selection
        const acknowledged = current === fullAccessId
        R.useEffect(() => {
          if (phase !== 'failed') return
          const timer = setTimeout(() => {
            window.alert(t('general.fullAccess.switchError'))
            setPhase('idle')
          }, 0)
          return () => clearTimeout(timer)
        }, [phase])
        R.useEffect(() => {
          if (phase !== 'settling') return
          const finish = () => { busy.current = false; setPhase('idle') }
          if (!pending || acknowledged) return finish()
          // The command response can precede the final permission projection.
          const timer = setTimeout(finish, 2000)
          return () => clearTimeout(timer)
        }, [phase, pending, acknowledged])

        // DSH 0.3's slot renderer returns a Fragment with Menu and optional
        // RiskConfirmation. Reuse its hooks, icons, localization and portal intact.
        const view = renderNative({
          ...props,
          locked: props.locked || pending,
          useProjection: (key, ...args) => key === 'permissions' && !args.length
            ? display
            : props.useProjection(key, ...args),
        })
        const children = view?.props?.children
        const menu = Array.isArray(children) && children[0]
        const options = menu?.props
        if (!available || !selection || !options?.open || !Array.isArray(options.items) || !options.items.some(item => item.id === fullAccessId)
          || typeof options.onSelect !== 'function' || typeof options.onClose !== 'function') return view

        function choose(id) {
          if (busy.current || props.locked || options.anchor?.props?.disabled) return
          if (id !== fullAccessId || current === id || !skipFullAccess()) return options.onSelect(id)
          busy.current = true
          options.onClose()
          setPhase('submitting')
          void submit()
        }
        async function submit() {
          try {
            if (await props.select(fullAccessId) === false) throw new Error('Permission switch rejected')
            setPhase('settling')
          } catch {
            busy.current = false
            setPhase('failed')
          }
        }
        return R.cloneElement(view, null, R.cloneElement(menu, { onSelect: choose }), ...children.slice(1))
      }
      return function TweakerooPermission(props) {
        if (typeof props.useProjection !== 'function' || typeof props.usePermissionCatalog !== 'function'
          || typeof props.select !== 'function') return R.createElement(renderNative, props)
        return R.createElement(Picker, { ...props, key: props.sessionId })
      }
    }

    function installFullAccessShortcut(slots, R) {
      if (!slots?.entries || !slots.inject || !slots.register || !slots.subscribe || !R?.cloneElement) return () => {}
      return slots.inject(permissionSlot, () => {
        let source, unregister, updating = false
        function sync() {
          if (updating) return
          const entries = slots.entries(permissionSlot)
          const native = skipFullAccess() ? entries.find(entry => (entry.options.priority ?? 0) === 0
            && entry.locale === 'permission.access' && typeof entry.component === 'function' && typeof entry.inject === 'function') : undefined
          if (source === native) return
          updating = true
          try {
            unregister?.()
            source = unregister = undefined
            if (!native || slots.entries(permissionSlot).some(entry => entry.options.priority < 0)) return
            unregister = slots.register({
              name: permissionSlot, priority: -1, locale: native.locale, inject: native.inject,
            }, createPermissionPicker(R, native.component))
            source = native
          } catch (error) {
            console.warn('[dsh-tweakeroo] permission slot unavailable', error)
          } finally { updating = false }
        }
        const unsubscribe = slots.subscribe(permissionSlot, sync)
        const off = subscribeFullAccess(sync)
        sync()
        return () => { unsubscribe(); off(); unregister?.() }
      })
    }

    // --- src/client/features/composer/attachment-cards.js ---
    // Native-Pipeline Attachment Cards UI for dsh-tweakeroo (MIT).
    // - Default OFF (`claudeAttachmentCards: false`): zero listeners, zero CSS, zero DOM changes.
    // - When ON:
    //   1. In Electron Desktop (`__DSH_HOST_PATHS__` is frozen by contextBridge), native dropped/picked
    //      non-image `File` handles resolve to disk paths via `webUtils.getPathForFile`, which causes
    //      DSH to insert inline `@file` text chips instead of attachment cards.
    //      By cloning regular non-image `File` objects (`new File([f], f.name, ...)`) in capture-phase
    //      `drop` / `change` handlers before DSH's listeners run, `pathFor(clonedFile)` returns `''`,
    //      so DSH routes them through its EXACT native `attachments` upload pipeline & `AttachmentRail`
    //      side-by-side with images — zero editor placeholders, exact 12px spacing, real file size &
    //      progress, and 100% untouched native DropOverlay. Dropped directories pass through untouched.
    //   2. Pure CSS styles DSH's native `FileCard` inside `AttachmentRail` for both presets:
    //      - `claude`: 88px vertical document cards with color-tinted 44x52 icon tile
    //      - `compact`: sleek 56px horizontal pill cards (DeepSeek Chat style)

    const ATTACH_CARDS_STYLE_ID = 'dsh-tweakeroo-attach-cards-style'
    const ATTACH_CARDS_ATTR = 'data-dsh-tk-ac-style'
    const CLONED_DROP_MARK = '__dshTweakerooClonedDrop'

    const CODE_EXTS = new Set([
      'js', 'mjs', 'cjs', 'jsx', 'ts', 'tsx', 'py', 'go', 'rs', 'java', 'kt',
      'c', 'cc', 'cpp', 'h', 'hpp', 'cs', 'rb', 'php', 'swift', 'html', 'htm',
      'css', 'scss', 'less', 'sql', 'sh', 'bash', 'zsh', 'ps1', 'xml', 'toml',
    ])
    const ARCHIVE_EXTS = new Set(['zip', 'rar', '7z', 'tar', 'gz', 'tgz', 'bz2', 'xz'])
    const IMAGE_EXTS = new Set(['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'bmp', 'ico', 'avif'])
    const NATIVE_IMAGE_MIMES = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif'])

    function resolveAttachmentBadge(name) {
      const raw = typeof name === 'string' ? name.trim() : ''
      if (raw.endsWith('/') || raw.endsWith('\\')) return { bg: '#D97706', ext: 'DIR' }
      const dot = raw.lastIndexOf('.')
      const rawExt = dot > 0 && dot < raw.length - 1 ? raw.slice(dot + 1) : ''
      const lower = rawExt.toLowerCase()
      const ext = rawExt.toUpperCase().slice(0, 4)
      if (lower === 'pdf') return { bg: '#C93B2E', ext: 'PDF' }
      if (lower === 'doc' || lower === 'docx' || lower === 'rtf') return { bg: '#2B579A', ext: 'DOC' }
      if (lower === 'xls' || lower === 'xlsx') return { bg: '#217346', ext: 'XLS' }
      if (lower === 'csv' || lower === 'tsv') return { bg: '#217346', ext: lower.toUpperCase() }
      if (lower === 'ppt' || lower === 'pptx') return { bg: '#D24726', ext: 'PPT' }
      if (ARCHIVE_EXTS.has(lower)) return { bg: '#7A5BB0', ext: ext || 'ZIP' }
      if (lower === 'json' || lower === 'jsonl') return { bg: '#B8860B', ext: 'JSON' }
      if (lower === 'yml' || lower === 'yaml') return { bg: '#B8860B', ext: 'YAML' }
      if (lower === 'txt' || lower === 'md' || lower === 'markdown' || lower === 'log') {
        return { bg: '#64748B', ext: lower === 'markdown' ? 'MD' : (ext || 'TXT') }
      }
      if (IMAGE_EXTS.has(lower)) return { bg: '#2E7D6B', ext: 'IMG' }
      if (CODE_EXTS.has(lower)) return { bg: '#2563EB', ext: ext || 'CODE' }
      return { bg: '#5B7DB1', ext: ext || 'FILE' }
    }

    function formatAttachmentSize(bytes) {
      const n = Number(bytes)
      if (!Number.isFinite(n) || n < 0) return ''
      if (n < 1024) return `${Math.round(n)} B`
      if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`
      return `${(n / (1024 * 1024)).toFixed(1)} MB`
    }

    function isLikelyDroppedDirectory(file) {
      if (!file || typeof file !== 'object') return false
      const size = Number(file.size ?? 0)
      const type = typeof file.type === 'string' ? file.type.trim() : ''
      const name = typeof file.name === 'string' ? file.name.trim() : ''
      return size === 0 && type === '' && !/\.[^/\\]+$/.test(name)
    }

    function hasAnyDirectoryInTransfer(dt) {
      const items = dt?.items
      if (!items) return false
      for (let i = 0; i < items.length; i++) {
        const item = items[i]
        if (!item || item.kind !== 'file') continue
        if (typeof item.webkitGetAsEntry === 'function') {
          try {
            if (item.webkitGetAsEntry()?.isDirectory === true) return true
          } catch { /* ignore */ }
        }
      }
      return false
    }

    function cloneFileForAttachmentPipeline(file, FileCtor = typeof File !== 'undefined' ? File : null) {
      if (!file || !FileCtor) return file
      if (NATIVE_IMAGE_MIMES.has(file.type)) return file
      if (isLikelyDroppedDirectory(file)) return file
      try {
        return new FileCtor([file], file.name || 'file', {
          type: file.type || '',
          lastModified: typeof file.lastModified === 'number' ? file.lastModified : Date.now(),
        })
      } catch {
        return file
      }
    }

    function shouldRewriteFileList(files, hostGlobal) {
      if (!files || files.length === 0) return false
      const bridge = hostGlobal && hostGlobal.__DSH_HOST_PATHS__
      const hasDesktopBridge = Boolean(bridge && typeof bridge.pathFor === 'function')
      if (!hasDesktopBridge) return false
      for (let i = 0; i < files.length; i++) {
        const f = files[i]
        if (!f || NATIVE_IMAGE_MIMES.has(f.type) || isLikelyDroppedDirectory(f)) continue
        try {
          if (bridge.pathFor(f)) return true
        } catch { /* ignore */ }
      }
      return false
    }

    function ensureAttachCardsStyles() {
      if (typeof document === 'undefined' || !document.head) return
      if (document.getElementById(ATTACH_CARDS_STYLE_ID)) return
      const style = document.createElement('style')
      style.id = ATTACH_CARDS_STYLE_ID
      const cardSel = '[data-composer-card] [role="group"] > div > div[title]'
      style.textContent = [
        // Allow rail items to grow vertically for Claude cards and stay centered in compact mode
        // (DSH's AttachmentRail `.item` hardcodes `height: 64px` with `overflow-y: hidden`).
        `html[${ATTACH_CARDS_ATTR}] [data-composer-card] [role="group"] { align-items: center; padding-top: 2px; padding-bottom: 2px; }`,
        `html[${ATTACH_CARDS_ATTR}] [data-composer-card] [role="group"] > div { height: auto; display: flex; align-items: center; }`,
        `html[${ATTACH_CARDS_ATTR}="claude"] [data-composer-card] [role="group"] { align-items: stretch; }`,
        `html[${ATTACH_CARDS_ATTR}="claude"] [data-composer-card] [role="group"] > div { align-items: flex-start; }`,

        // --- Style 1: Compact Horizontal Pills (DeepSeek Chat style) ---
        `html[${ATTACH_CARDS_ATTR}="compact"] ${cardSel} {`,
        '  width: auto;',
        '  min-width: 172px;',
        '  max-width: 236px;',
        '  height: 56px;',
        '  padding: 0 12px;',
        '  gap: 10px;',
        '  border-radius: 12px;',
        '  border: 1px solid var(--dsw-alias-border-l1, rgba(127, 127, 127, 0.14));',
        '  background: var(--dsw-alias-surface-2, rgba(127, 127, 127, 0.08));',
        '  transition: border-color 140ms ease, background-color 140ms ease;',
        '}',
        `html[${ATTACH_CARDS_ATTR}="compact"] ${cardSel}:hover {`,
        '  border-color: var(--dsw-alias-border-l2, rgba(127, 127, 127, 0.28));',
        '}',
        `html[${ATTACH_CARDS_ATTR}="compact"] ${cardSel} > :nth-child(2) {`,
        '  padding: 6px 0;',
        '}',
        `html[${ATTACH_CARDS_ATTR}="compact"] ${cardSel} > :nth-child(2) > span:first-child {`,
        '  padding-right: 0;',
        '  font-size: 13px;',
        '  line-height: 18px;',
        '}',
        `html[${ATTACH_CARDS_ATTR}="compact"] ${cardSel} > :nth-child(2) > span:last-child {`,
        '  font-size: 11.5px;',
        '  line-height: 15px;',
        '}',

        // --- Style 2: Vertical Document Cards (Claude style) ---
        // Match composer image thumbnail height exactly to the 112px Claude file card height.
        `html[${ATTACH_CARDS_ATTR}="claude"] [data-composer-card] [role="group"] > div > div:not([title]) > button:first-child {`,
        '  width: 112px;',
        '  height: 112px;',
        '}',
        `html[${ATTACH_CARDS_ATTR}="claude"] ${cardSel} {`,
        '  flex-direction: column;',
        '  align-items: center;',
        '  justify-content: flex-start;',
        '  width: 88px;',
        '  height: 112px;',
        '  min-height: 112px;',
        '  padding: 10px 7px 8px;',
        '  gap: 5px;',
        '  border-radius: 12px;',
        '  border: 1px solid var(--dsw-alias-border-l2, rgba(127, 127, 127, 0.22));',
        '  background: var(--dsw-specific-input-major, var(--dsw-alias-surface-2, rgba(127, 127, 127, 0.08)));',
        '  box-shadow: none;',
        '  text-align: center;',
        '  transition: border-color 140ms ease, background-color 140ms ease;',
        '}',
        `html[${ATTACH_CARDS_ATTR}="claude"] ${cardSel}:hover {`,
        '  border-color: var(--dsw-alias-border-l3, rgba(127, 127, 127, 0.42));',
        '  background: var(--dsw-alias-surface-2, rgba(127, 127, 127, 0.06));',
        '}',
        `html[${ATTACH_CARDS_ATTR}="claude"] ${cardSel} > span[aria-hidden] {`,
        '  width: 44px;',
        '  height: 52px;',
        '  border-radius: 8px;',
        '  background: color-mix(in srgb, var(--dsh-tk-ac-tint, #5B7DB1) 14%, var(--dsw-specific-input-major, #ffffff));',
        '  border: 1px solid color-mix(in srgb, var(--dsh-tk-ac-tint, #5B7DB1) 28%, transparent);',
        '}',
        `html[${ATTACH_CARDS_ATTR}="claude"] ${cardSel} > span[aria-hidden] svg {`,
        '  width: 26px;',
        '  height: 26px;',
        '}',
        `html[${ATTACH_CARDS_ATTR}="claude"] ${cardSel}[title$=".pdf" i] { --dsh-tk-ac-tint: #C93B2E; }`,
        `html[${ATTACH_CARDS_ATTR}="claude"] ${cardSel}[title$=".doc" i], html[${ATTACH_CARDS_ATTR}="claude"] ${cardSel}[title$=".docx" i] { --dsh-tk-ac-tint: #2B579A; }`,
        `html[${ATTACH_CARDS_ATTR}="claude"] ${cardSel}[title$=".xls" i], html[${ATTACH_CARDS_ATTR}="claude"] ${cardSel}[title$=".xlsx" i], html[${ATTACH_CARDS_ATTR}="claude"] ${cardSel}[title$=".csv" i] { --dsh-tk-ac-tint: #217346; }`,
        `html[${ATTACH_CARDS_ATTR}="claude"] ${cardSel}[title$=".ppt" i], html[${ATTACH_CARDS_ATTR}="claude"] ${cardSel}[title$=".pptx" i] { --dsh-tk-ac-tint: #D24726; }`,
        `html[${ATTACH_CARDS_ATTR}="claude"] ${cardSel}[title$=".zip" i], html[${ATTACH_CARDS_ATTR}="claude"] ${cardSel}[title$=".rar" i], html[${ATTACH_CARDS_ATTR}="claude"] ${cardSel}[title$=".7z" i] { --dsh-tk-ac-tint: #7A5BB0; }`,
        `html[${ATTACH_CARDS_ATTR}="claude"] ${cardSel}[title$=".json" i], html[${ATTACH_CARDS_ATTR}="claude"] ${cardSel}[title$=".yaml" i], html[${ATTACH_CARDS_ATTR}="claude"] ${cardSel}[title$=".yml" i] { --dsh-tk-ac-tint: #B8860B; }`,
        `html[${ATTACH_CARDS_ATTR}="claude"] ${cardSel} > :nth-child(2) {`,
        '  width: 100%;',
        '  padding: 0;',
        '  align-items: center;',
        '  text-align: center;',
        '  gap: 2px;',
        '}',
        `html[${ATTACH_CARDS_ATTR}="claude"] ${cardSel} > :nth-child(2) > span:first-child {`,
        '  width: 100%;',
        '  padding-right: 0;',
        '  font-size: 11.5px;',
        '  line-height: 15px;',
        '  white-space: normal;',
        '  display: -webkit-box;',
        '  -webkit-line-clamp: 2;',
        '  -webkit-box-orient: vertical;',
        '  word-break: break-all;',
        '}',
        `html[${ATTACH_CARDS_ATTR}="claude"] ${cardSel} > :nth-child(2) > span:last-child {`,
        '  font-size: 10.5px;',
        '  line-height: 13px;',
        '}',
        `html[${ATTACH_CARDS_ATTR}="claude"] ${cardSel} > button[aria-label] {`,
        '  top: 4px;',
        '  right: 4px;',
        '}',

        // --- Submitted user message attachments (`[data-message-attachments]`) ---
        // Keep sent file cards compact and flush with adjacent sent image thumbnails.
        `html[${ATTACH_CARDS_ATTR}] [data-message-attachments] {`,
        '  align-items: center;',
        '}',
        `html[${ATTACH_CARDS_ATTR}] [data-message-attachments] > span[title] {`,
        '  width: auto;',
        '  flex: 0 1 auto;',
        '  min-width: 164px;',
        '  max-width: 240px;',
        '  height: 64px;',
        '  min-height: 64px;',
        '  padding: 6px 12px;',
        '  border-radius: 12px;',
        '}',
        `html[${ATTACH_CARDS_ATTR}] [data-message-attachments]:has([data-variant="thumbnail"]) > span[title] {`,
        '  height: 48px;',
        '  min-height: 48px;',
        '}',
        `html[${ATTACH_CARDS_ATTR}] [data-message-attachments] > span[title] > svg {`,
        '  width: 24px;',
        '  height: 24px;',
        '}',
        `html[${ATTACH_CARDS_ATTR}] [data-message-attachments] > span[title] > span > span:first-child {`,
        '  font-size: 13px;',
        '  line-height: 18px;',
        '}',
        `html[${ATTACH_CARDS_ATTR}] [data-message-attachments] > span[title] > span > span:last-child {`,
        '  font-size: 11.5px;',
        '  line-height: 15px;',
        '}',
      ].join('\n')
      document.head.appendChild(style)
    }

    function removeAttachCardsStyles() {
      if (typeof document === 'undefined') return
      const el = document.getElementById(ATTACH_CARDS_STYLE_ID)
      if (el) el.remove()
      if (document.documentElement) {
        document.documentElement.removeAttribute(ATTACH_CARDS_ATTR)
      }
    }

    function installClaudeAttachmentCards(_ctx, settingsStore, hostGlobal = globalThis) {
      if (!settingsStore || typeof settingsStore.getSnapshot !== 'function') {
        return () => {}
      }

      const doc = hostGlobal && hostGlobal.document ? hostGlobal.document : (typeof document !== 'undefined' ? document : null)
      const DataTransferCtor = hostGlobal && typeof hostGlobal.DataTransfer === 'function'
        ? hostGlobal.DataTransfer
        : (typeof DataTransfer === 'function' ? DataTransfer : null)
      const DragEventCtor = hostGlobal && typeof hostGlobal.DragEvent === 'function'
        ? hostGlobal.DragEvent
        : (typeof DragEvent === 'function' ? DragEvent : null)
      const FileCtor = hostGlobal && typeof hostGlobal.File === 'function'
        ? hostGlobal.File
        : (typeof File === 'function' ? File : null)

      let disposed = false
      let listenersActive = false

      const onDropCapture = (e) => {
        if (!e || e[CLONED_DROP_MARK]) return
        const dt = e.dataTransfer
        if (!dt || !dt.files || dt.files.length === 0) return
        if (hasAnyDirectoryInTransfer(dt)) return
        const files = Array.from(dt.files)
        if (!shouldRewriteFileList(files, hostGlobal)) return
        if (!DataTransferCtor || !FileCtor) return

        try {
          const nextDt = new DataTransferCtor()
          for (const f of files) {
            nextDt.items.add(cloneFileForAttachmentPipeline(f, FileCtor))
          }
          e.preventDefault()
          e.stopImmediatePropagation()

          const target = e.target && typeof e.target.dispatchEvent === 'function' ? e.target : doc
          let synthetic = null
          if (DragEventCtor) {
            try {
              synthetic = new DragEventCtor('drop', {
                bubbles: true,
                cancelable: true,
                dataTransfer: nextDt,
              })
            } catch {
              synthetic = null
            }
          }
          if (!synthetic && typeof Event === 'function') {
            synthetic = new Event('drop', { bubbles: true, cancelable: true })
          }
          if (!synthetic) return
          if (synthetic.dataTransfer !== nextDt) {
            try {
              Object.defineProperty(synthetic, 'dataTransfer', { value: nextDt, configurable: true })
            } catch { /* ignore */ }
          }
          synthetic[CLONED_DROP_MARK] = true
          target.dispatchEvent(synthetic)
        } catch { /* fallback to native drop */ }
      }

      const onChangeCapture = (e) => {
        const input = e?.target
        if (!input || input.tagName !== 'INPUT' || input.type !== 'file') return
        if (typeof input.closest === 'function' && !input.closest('[data-composer-card]')) return
        const files = input.files ? Array.from(input.files) : []
        if (!shouldRewriteFileList(files, hostGlobal)) return
        if (!DataTransferCtor || !FileCtor) return

        try {
          const nextDt = new DataTransferCtor()
          for (const f of files) {
            nextDt.items.add(cloneFileForAttachmentPipeline(f, FileCtor))
          }
          input.files = nextDt.files
        } catch { /* ignore */ }
      }

      function detachListeners() {
        if (!listenersActive || !doc || typeof doc.removeEventListener !== 'function') return
        doc.removeEventListener('drop', onDropCapture, true)
        doc.removeEventListener('change', onChangeCapture, true)
        listenersActive = false
      }

      function attachListeners() {
        if (listenersActive || !doc || typeof doc.addEventListener !== 'function') return
        doc.addEventListener('drop', onDropCapture, true)
        doc.addEventListener('change', onChangeCapture, true)
        listenersActive = true
      }

      function sync() {
        if (disposed) return
        const snap = settingsStore.getSnapshot()
        const enabled = snap.claudeAttachmentCards === true
        if (!enabled) {
          detachListeners()
          removeAttachCardsStyles()
          return
        }
        const style = snap.attachmentCardStyle === 'compact' ? 'compact' : 'claude'
        attachListeners()
        ensureAttachCardsStyles()
        if (doc && doc.documentElement) {
          doc.documentElement.setAttribute(ATTACH_CARDS_ATTR, style)
        }
      }

      const unsubSettings = settingsStore.subscribe(sync)
      sync()

      return () => {
        if (disposed) return
        disposed = true
        unsubSettings()
        detachListeners()
        removeAttachCardsStyles()
      }
    }

    // --- src/client/features/composer/paste-dock.js ---
    // Built-in Paste Dock engine for dsh-tweakeroo.
    //
    // - Default OFF (`enabled: false`): zero slot swap, zero listeners, zero DOM until enabled.
    // - Integrates natively with DSH's Lexical composer (`conversation.composer.bar` -> `inputActions`
    //   and `accessory` prop) so large plain-text pastes are saved to `~/.dsh/tweakeroo/paste/`
    //   with auto-detected extension, inserted cleanly into Lexical without breaking editor state,
    //   and displayed as native-feeling attachment cards inside the composer card.


    const TWEAKEROO_PASTE_DOCK_KEY = 'dsh-tweakeroo:paste-dock'
    const PASTE_DOCK_API = '/plugins/tweakeroo/paste-dock'

    const DEFAULT_PASTE_DOCK_SETTINGS = Object.freeze({
      enabled: false,
      minChars: 800,
      minLines: 15,
      badgeFormat: 'at-path',
      submitMode: 'inline', // 'inline' (replace 【字段N】 with pasted text on submit) | 'file-path' (replace with 【字段N：filePath】)
    })

    function normalizePasteDockSettings(p) {
      if (!p || typeof p !== 'object') return { ...DEFAULT_PASTE_DOCK_SETTINGS }
      const minChars = typeof p.minChars === 'number' && Number.isFinite(p.minChars) && p.minChars >= 50
        ? Math.round(p.minChars)
        : DEFAULT_PASTE_DOCK_SETTINGS.minChars
      const minLines = typeof p.minLines === 'number' && Number.isFinite(p.minLines) && p.minLines >= 2
        ? Math.round(p.minLines)
        : DEFAULT_PASTE_DOCK_SETTINGS.minLines
      return {
        enabled: p.enabled === true,
        minChars,
        minLines,
        badgeFormat: p.badgeFormat === 'bracket' ? 'bracket' : 'at-path',
        submitMode: p.submitMode === 'file-path' ? 'file-path' : 'inline',
      }
    }

    /**
     * Parse serialized paste-dock preferences, falling back to defaults.
     */
    function parsePasteDockSettings(raw) {
      if (typeof raw !== 'string' || raw.trim() === '') return { ...DEFAULT_PASTE_DOCK_SETTINGS }
      try {
        return normalizePasteDockSettings(JSON.parse(raw))
      } catch {
        return { ...DEFAULT_PASTE_DOCK_SETTINGS }
      }
    }

    function createPasteDockStore(storage, win) {
      let current = (() => {
        if (!storage || typeof storage.getItem !== 'function') return { ...DEFAULT_PASTE_DOCK_SETTINGS }
        try {
          return parsePasteDockSettings(storage.getItem(TWEAKEROO_PASTE_DOCK_KEY))
        } catch {
          return { ...DEFAULT_PASTE_DOCK_SETTINGS }
        }
      })()
      const listeners = new Set()

      function emit() {
        for (const fn of [...listeners]) {
          try { fn() } catch { /* isolate */ }
        }
      }

      function update(patch) {
        if (!patch || typeof patch !== 'object') return
        const next = normalizePasteDockSettings({ ...current, ...patch })
        const changed = Object.keys(DEFAULT_PASTE_DOCK_SETTINGS).some((k) => next[k] !== current[k])
        if (!changed) return
        current = next
        if (storage && typeof storage.setItem === 'function') {
          try { storage.setItem(TWEAKEROO_PASTE_DOCK_KEY, JSON.stringify(current)) } catch { /* ignore */ }
        }
        emit()
      }

      const onStorage = (event) => {
        if (event?.key !== TWEAKEROO_PASTE_DOCK_KEY) return
        const next = parsePasteDockSettings(event.newValue)
        const changed = Object.keys(DEFAULT_PASTE_DOCK_SETTINGS).some((k) => next[k] !== current[k])
        if (!changed) return
        current = next
        emit()
      }
      win?.addEventListener?.('storage', onStorage)

      return {
        getSnapshot: () => current,
        subscribe: (fn) => {
          listeners.add(fn)
          return () => { listeners.delete(fn) }
        },
        update,
        dispose: () => {
          win?.removeEventListener?.('storage', onStorage)
          listeners.clear()
        },
      }
    }

    function shouldInterceptPaste(text, settings) {
      if (!settings || settings.enabled !== true) return false
      if (typeof text !== 'string' || text.length === 0) return false
      const lines = text.split(/\r?\n/).length
      return text.length >= (settings.minChars ?? 800) || lines >= (settings.minLines ?? 15)
    }

    function formatPasteBadge(item, badgeFormat) {
      if (badgeFormat === 'bracket') {
        return `[paste: ${item.filename} (${item.lines}L)]`
      }
      return `@${item.relPath}`
    }

    function formatFieldPlaceholder(fieldIndex) {
      return `【字段${fieldIndex}】`
    }

    function wrapKeyboardForSubmit(kb, onBeforeSubmit) {
      if (!kb || typeof kb.submit !== 'function') return kb
      // Lexical Enter/Ctrl+Enter handlers run inside an active editor update.
      // Calling inputActions.setDraft() there throws/defer the nested discrete
      // update, so the submit would read the unexpanded draft. Defer both the
      // expansion and the submit to the next microtask after that update commits.
      const submit = (target, mode, trigger) => {
        let updating = false
        try { updating = target?.editor?._updating === true } catch { /* ignore */ }
        if (updating) {
          queueMicrotask(() => {
            try { onBeforeSubmit?.() } catch { /* never block send */ }
            target.submit(mode, trigger)
          })
          return
        }
        try { onBeforeSubmit?.() } catch { /* never block send */ }
        return target.submit(mode, trigger)
      }
      if (typeof Proxy === 'function') {
        return new Proxy(kb, {
          get(target, prop) {
            if (prop === 'submit') {
              return (mode, trigger) => submit(target, mode, trigger)
            }
            const value = Reflect.get(target, prop, target)
            return typeof value === 'function' ? value.bind(target) : value
          },
        })
      }
      const wrapped = Object.create(kb)
      wrapped.submit = (mode, trigger) => submit(kb, mode, trigger)
      return wrapped
    }

    function expandPastePlaceholders(draft, entries, submitMode = 'inline') {
      if (typeof draft !== 'string' || !Array.isArray(entries) || entries.length === 0) return draft
      const replacements = new Map()
      for (const entry of entries) {
        if (!entry || typeof entry.badge !== 'string' || entry.badge === '') continue
        if (!draft.includes(entry.badge)) continue
        const replacement = submitMode === 'file-path'
          ? `【字段${entry.fieldIndex ?? 1}：${entry.filePath || entry.relPath || entry.filename}】`
          : String(entry.text ?? '')
        replacements.set(entry.badge, replacement)
      }
      if (replacements.size === 0) return draft
      const pattern = [...replacements.keys()]
        .sort((a, b) => b.length - a.length)
        .map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
        .join('|')
      return draft.replace(new RegExp(pattern, 'g'), (match) => replacements.get(match))
    }

    /**
     * Expand paste placeholders immediately before a composer submit.
     *
     * The React `useInput` draft can lag one render behind the live Lexical
     * projection. A fast interjection (Ctrl/Cmd+Enter or queue-row Steer) can
     * therefore submit the placeholder `【字段N】` before React refreshes the
     * wrapper. Read `keyboard.snapshot.draft` synchronously when available and
     * only fall back to the React draft for older hosts.
     */
    function expandPasteDraftBeforeSubmit(keyboard, inputActions, fallbackDraft, entries, submitMode = 'inline') {
      let liveDraft = fallbackDraft
      try {
        const snapshotDraft = keyboard?.snapshot?.draft
        if (typeof snapshotDraft === 'string') liveDraft = snapshotDraft
      } catch { /* fall back to the React draft */ }
      const expanded = expandPastePlaceholders(liveDraft, entries, submitMode)
      if (expanded !== liveDraft && inputActions && typeof inputActions.setDraft === 'function') {
        inputActions.setDraft(expanded)
      }
      return expanded
    }

    function currentSessionCwd(ctx) {
      const sessions = serviceOf(ctx, 'sessions')
      const byId = sessions?.list?.getSnapshot?.()?.byId
      if (!byId || typeof byId !== 'object') return ''
      const active = Object.values(byId).find((row) => (row?.retainedBy?.mainView ?? 0) > 0)
      return typeof active?.cwd === 'string' ? active.cwd : ''
    }

    function isChatComposerTarget(target) {
      if (!target || typeof target.closest !== 'function') return null
      if (target.closest('[role="dialog"], [aria-modal="true"], [data-dsh-tweakeroo-paste-modal]')) return null
      const dshInput = target.closest('[data-composer-input]')
      if (dshInput) return dshInput
      if (target.tagName === 'TEXTAREA') return target
      const editable = target.closest('[contenteditable="true"]')
      if (editable) return editable
      return null
    }

    function setTextareaValue(el, nextValue, cursorPos) {
      const proto = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')
      if (proto && typeof proto.set === 'function') {
        proto.set.call(el, nextValue)
      } else {
        el.value = nextValue
      }
      if (typeof cursorPos === 'number' && typeof el.setSelectionRange === 'function') {
        try { el.setSelectionRange(cursorPos, cursorPos) } catch { /* ignore */ }
      }
      el.dispatchEvent(new Event('input', { bubbles: true }))
    }

    function insertTextFallback(composer, snippet) {
      if (!composer) return
      if (composer.tagName === 'TEXTAREA') {
        const start = composer.selectionStart ?? composer.value.length
        const end = composer.selectionEnd ?? composer.value.length
        const before = composer.value.slice(0, start)
        const after = composer.value.slice(end)
        const needsLeadSpace = before.length > 0 && !/\s$/.test(before)
        const inserted = `${needsLeadSpace ? ' ' : ''}${snippet} `
        const nextValue = `${before}${inserted}${after}`
        setTextareaValue(composer, nextValue, start + inserted.length)
        return
      }
      composer.focus()
      try {
        document.execCommand('insertText', false, `${snippet} `)
      } catch { /* ignore */ }
    }

    function replaceTextFallback(composer, badge, replacement) {
      if (!composer) return
      if (composer.tagName === 'TEXTAREA') {
        const val = composer.value || ''
        const idx = val.indexOf(badge)
        if (idx === -1) return
        const next = val.slice(0, idx) + replacement + val.slice(idx + badge.length)
        setTextareaValue(composer, next, idx + replacement.length)
      }
    }

    function formatCharCount(n) {
      if (n >= 1000) return `${(n / 1000).toFixed(1)}k`
      return String(n)
    }

    function installPasteDockEngine(ctx, pasteStore) {
      if (typeof document === 'undefined' || !document.body) return () => {}

      // Singleton guard: if a previous instance leaked across hot-reload or failed sync,
      // tear down its paste listener and stray DOM nodes before installing this one.
      const win = typeof window !== 'undefined' ? window : null
      if (win && typeof win.__dshTweakerooPasteDockCleanup === 'function') {
        try { win.__dshTweakerooPasteDockCleanup() } catch { /* ignore */ }
      }
      try {
        for (const stale of document.querySelectorAll('[data-dsh-tweakeroo-paste-dock="1"]')) {
          if (!stale.parentElement?.className?.includes('accessory')) {
            stale.remove()
          }
        }
      } catch { /* ignore */ }

      const slots = serviceOf(ctx, 'slots')
      const MODAL_ATTR = 'data-dsh-tweakeroo-paste-modal'
      let disposed = false
      let listenerBound = false
      let restoreComposerSwap = null
      let activeComposerEl = null
      let modalEl = null
      let lastPasteText = ''
      let lastPasteAt = 0

      // Per-session entries & reactive bridge to DSH's Lexical InputBar
      const entriesBySession = new Map() // sessionKey -> Array<entry>
      const entryListeners = new Set()
      let activeBridge = null // { sessionKey, inputActions, getDraft }

      function emitEntries() {
        for (const fn of [...entryListeners]) {
          try { fn() } catch { /* isolate */ }
        }
      }

      function getEntries(sessionKey) {
        return entriesBySession.get(sessionKey) || []
      }

      function setEntries(sessionKey, nextList) {
        if (!nextList || nextList.length === 0) {
          entriesBySession.delete(sessionKey)
        } else {
          entriesBySession.set(sessionKey, nextList)
        }
        emitEntries()
      }

      function closeModal() {
        if (modalEl) {
          modalEl.remove()
          modalEl = null
        }
      }

      function insertIntoComposer(snippet, capturedSpan, composerEl) {
        const bridge = activeBridge
        if (bridge && bridge.inputActions) {
          const actions = bridge.inputActions
          const draft = typeof bridge.getDraft === 'function' ? bridge.getDraft() : ''
          const needsLeadSpace = draft.length > 0 && !/\s$/.test(draft)
          const textToInsert = `${needsLeadSpace ? ' ' : ''}${snippet} `
          if (typeof actions.insertText === 'function') {
            if (capturedSpan && actions.insertText(textToInsert, capturedSpan)) {
              return true
            }
            const freshSpan = typeof actions.captureInsertion === 'function' ? actions.captureInsertion() : null
            if (freshSpan && actions.insertText(textToInsert, freshSpan)) {
              return true
            }
          }
          if (typeof actions.setDraft === 'function') {
            actions.setDraft(`${draft}${textToInsert}`)
            return true
          }
        }
        insertTextFallback(composerEl || activeComposerEl, snippet)
        return false
      }

      function replaceBadgeInActiveComposer(sessionKey, badge, replacement) {
        const bridge = activeBridge
        if (bridge && (bridge.sessionKey || '__default__') !== sessionKey) return false
        if (bridge && bridge.inputActions && typeof bridge.inputActions.setDraft === 'function' && typeof bridge.getDraft === 'function') {
          const cur = bridge.getDraft()
          const idx = cur.indexOf(badge)
          if (idx !== -1) {
            const next = cur.slice(0, idx) + replacement + cur.slice(idx + badge.length)
            bridge.inputActions.setDraft(next)
            return true
          }
        }
        if (!bridge) {
          replaceTextFallback(activeComposerEl, badge, replacement)
        }
        return false
      }

      function removeEntry(sessionKey, entry) {
        if (!replaceBadgeInActiveComposer(sessionKey, `${entry.badge} `, '')) {
          replaceBadgeInActiveComposer(sessionKey, entry.badge, '')
        }
        setEntries(sessionKey, getEntries(sessionKey).filter((item) => item.id !== entry.id))
        void apiPost(PASTE_DOCK_API, { action: 'delete', filePath: entry.filePath })
      }

      function openPreviewModal(sessionKey, entry) {
        closeModal()
        const overlay = document.createElement('div')
        overlay.setAttribute(MODAL_ATTR, '1')
        overlay.style.cssText = [
          'position:fixed;inset:0;z-index:2147480000;display:flex;align-items:center;justify-content:center;',
          'background:rgba(0,0,0,0.42);backdrop-filter:blur(3px);padding:20px;',
        ].join('')
        overlay.addEventListener('click', (e) => {
          if (e.target === overlay) closeModal()
        })

        const panel = document.createElement('div')
        panel.style.cssText = [
          'width:min(680px, 92vw);max-height:80vh;display:flex;flex-direction:column;gap:10px;',
          'padding:16px;border-radius:14px;box-shadow:0 16px 40px rgba(0,0,0,0.28);',
          'background:var(--dsw-alias-bg-layer-2, var(--ds-surface-card, #ffffff));',
          'color:var(--dsw-alias-label-primary, var(--ds-text-primary, inherit));',
          'border:1px solid var(--dsw-alias-border-l2, var(--ds-border-subtle, rgba(128,128,128,0.22)));',
        ].join('')

        const header = document.createElement('div')
        header.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:12px;'
        const title = document.createElement('div')
        title.style.cssText = 'font-size:14px;font-weight:600;'
        title.textContent = `${entry.filename} (${t('paste.meta', { chars: entry.chars, lines: entry.lines })})`
        const closeBtn = document.createElement('button')
        closeBtn.type = 'button'
        closeBtn.textContent = t('paste.close')
        closeBtn.style.cssText = 'padding:4px 10px;border-radius:7px;border:1px solid var(--dsw-alias-border-l2, rgba(128,128,128,0.28));background:transparent;color:inherit;cursor:pointer;font-size:12px;'
        closeBtn.addEventListener('click', closeModal)
        header.appendChild(title)
        header.appendChild(closeBtn)

        const textarea = document.createElement('textarea')
        textarea.value = entry.text
        textarea.style.cssText = [
          'width:100%;height:320px;box-sizing:border-box;padding:10px;border-radius:8px;',
          'font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:12px;line-height:1.5;',
          'resize:vertical;color:inherit;background:var(--dsw-alias-interactive-bg-hover, rgba(128,128,128,0.08));',
          'border:1px solid var(--dsw-alias-border-l2, rgba(128,128,128,0.22));',
        ].join('')

        const footer = document.createElement('div')
        footer.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:8px;'
        const pathInfo = document.createElement('span')
        pathInfo.style.cssText = 'font-size:11.5px;opacity:0.7;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;'
        pathInfo.textContent = entry.relPath

        const actions = document.createElement('div')
        actions.style.cssText = 'display:flex;gap:8px;'

        const expandBtn = document.createElement('button')
        expandBtn.type = 'button'
        expandBtn.textContent = t('paste.expand')
        expandBtn.style.cssText = 'padding:5px 12px;border-radius:7px;border:1px solid var(--dsw-alias-border-l2, rgba(128,128,128,0.28));background:transparent;color:inherit;cursor:pointer;font-size:12px;'
        expandBtn.addEventListener('click', () => {
          replaceBadgeInActiveComposer(sessionKey, entry.badge, textarea.value)
          setEntries(sessionKey, getEntries(sessionKey).filter((item) => item.id !== entry.id))
          void apiPost(PASTE_DOCK_API, { action: 'delete', filePath: entry.filePath })
          closeModal()
        })

        const saveBtn = document.createElement('button')
        saveBtn.type = 'button'
        saveBtn.textContent = t('paste.save')
        saveBtn.style.cssText = 'padding:5px 12px;border-radius:7px;border:none;background:var(--ds-accent-primary, #2563eb);color:#fff;cursor:pointer;font-size:12px;font-weight:500;'
        saveBtn.addEventListener('click', async () => {
          const nextText = textarea.value
          const res = await apiPost(PASTE_DOCK_API, { action: 'update', filePath: entry.filePath, text: nextText })
          if (disposed) return
          if (res && res.ok && res.item) {
            const currentList = getEntries(sessionKey)
            if (currentList.some((item) => item.id === entry.id)) {
              const updated = currentList.map((item) =>
                item.id === entry.id
                  ? {
                    ...item,
                    text: nextText,
                    title: res.item.title || item.title,
                    chars: res.item.chars,
                    lines: res.item.lines,
                    preview: res.item.preview,
                  }
                  : item,
              )
              setEntries(sessionKey, updated)
            }
            if (modalEl === overlay) closeModal()
          }
        })

        actions.appendChild(expandBtn)
        actions.appendChild(saveBtn)
        footer.appendChild(pathInfo)
        footer.appendChild(actions)

        panel.appendChild(header)
        panel.appendChild(textarea)
        panel.appendChild(footer)
        overlay.appendChild(panel)
        document.body.appendChild(overlay)
        modalEl = overlay
      }

      function renderDockReactElement(R, sessionKey, list) {
        if (!R || typeof R.createElement !== 'function' || !list || list.length === 0) return null
        const h = R.createElement
        return h(
          'div',
          {
            'data-dsh-tweakeroo-paste-dock': '1',
            style: {
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              gap: 8,
              padding: 0,
              width: '100%',
              boxSizing: 'border-box',
            },
          },
          list.map((entry) =>
            h(
              'div',
              {
                key: entry.id,
                title: `${entry.filePath}\n${t('paste.meta', { chars: formatCharCount(entry.chars), lines: entry.lines })}\n${entry.preview || ''}`,
                onClick: () => openPreviewModal(sessionKey, entry),
                style: {
                  position: 'relative',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 10,
                  minWidth: 176,
                  maxWidth: 248,
                  padding: '8px 28px 8px 8px',
                  borderRadius: 12,
                  background: 'var(--dsw-alias-bg-layer-2, var(--ds-surface-card, rgba(128,128,128,0.08)))',
                  border: '1px solid var(--dsw-alias-border-l2, var(--ds-border-subtle, rgba(128,128,128,0.22)))',
                  color: 'var(--dsw-alias-label-primary, var(--ds-text-primary, inherit))',
                  cursor: 'pointer',
                  boxSizing: 'border-box',
                },
              },
              h(
                'div',
                {
                  style: {
                    width: 36,
                    height: 36,
                    borderRadius: 8,
                    flexShrink: 0,
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    background: 'var(--dsw-alias-interactive-bg-hover, rgba(128,128,128,0.1))',
                    color: 'var(--dsw-alias-text-secondary, currentColor)',
                  },
                },
                h(
                  'svg',
                  {
                    width: 18,
                    height: 18,
                    viewBox: '0 0 20 20',
                    fill: 'none',
                    stroke: 'currentColor',
                    strokeWidth: 1.6,
                    strokeLinecap: 'round',
                    strokeLinejoin: 'round',
                    'aria-hidden': 'true',
                  },
                  h('path', { d: 'M6.5 3.5H5a2 2 0 0 0-2 2v1.5M13.5 3.5H15a2 2 0 0 1 2 2v1.5M6.5 16.5H5a2 2 0 0 1-2-2V13M13.5 16.5H15a2 2 0 0 0 2-2V13' }),
                  h('path', { d: 'M7.5 8h5M7.5 12h3.5' }),
                ),
              ),
              h(
                'div',
                { style: { display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0, flex: 1 } },
                h(
                  'div',
                  {
                    style: {
                      fontSize: 13,
                      fontWeight: 500,
                      lineHeight: '18px',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    },
                  },
                  entry.title || entry.filename,
                ),
                h(
                  'div',
                  {
                    style: {
                      fontSize: 11.5,
                      lineHeight: '16px',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                      color: 'var(--dsw-alias-text-secondary, rgba(128,128,128,0.85))',
                    },
                  },
                  entry.fieldIndex
                    ? `${t('paste.fieldName', { n: entry.fieldIndex })} · ${entry.ext && entry.ext !== 'txt' ? `.${entry.ext}` : t('paste.subtitle')}`
                    : (entry.ext && entry.ext !== 'txt'
                      ? `${t('paste.subtitle')} · .${entry.ext}`
                      : t('paste.subtitle')),
                ),
              ),
              h(
                'button',
                {
                  type: 'button',
                  'aria-label': t('paste.remove'),
                  title: t('paste.remove'),
                  onClick: (e) => {
                    e.stopPropagation()
                    removeEntry(sessionKey, entry)
                  },
                  style: {
                    position: 'absolute',
                    top: 6,
                    right: 6,
                    width: 18,
                    height: 18,
                    padding: 0,
                    border: 'none',
                    borderRadius: '50%',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    background: 'rgba(115,115,125,0.72)',
                    color: '#ffffff',
                    fontSize: 12,
                    lineHeight: 1,
                    cursor: 'pointer',
                  },
                },
                '×',
              ),
            ),
          ),
        )
      }

      function createComposerWrapper(Inner) {
        if (!React || typeof React.createElement !== 'function') return Inner
        const R = React
        const h = R.createElement
        return function TweakerooPasteDockComposerWrapper(props) {
          const sessionKey = props?.sessionId || '__default__'
          const draft = typeof props?.useInput === 'function'
            ? (props.useInput((s) => s?.draft) ?? '')
            : ''

          const [, setRev] = R.useState ? R.useState(0) : [0, () => {}]
          if (typeof R.useEffect === 'function') {
            R.useEffect(() => {
              const bump = () => setRev((n) => n + 1)
              entryListeners.add(bump)
              return () => { entryListeners.delete(bump) }
            }, [])
          }

          const draftRef = R.useRef ? R.useRef(draft) : { current: draft }
          const prevDraftRef = R.useRef ? R.useRef(draft) : { current: draft }
          draftRef.current = draft

          if (props?.inputActions) {
            activeBridge = {
              sessionKey,
              inputActions: props.inputActions,
              getDraft: () => draftRef.current || '',
            }
          }

          if (typeof R.useEffect === 'function') {
            R.useEffect(() => {
              const prevNonEmpty = (prevDraftRef.current || '').trim() !== ''
              prevDraftRef.current = draft
              const list = getEntries(sessionKey)
              if (list.length > 0 && prevNonEmpty && draft.trim() === '') {
                setEntries(sessionKey, [])
              }
            }, [sessionKey, draft])
          }

          const wrappedKeyboard = typeof R.useMemo === 'function'
            ? R.useMemo(() => wrapKeyboardForSubmit(props?.keyboard, () => {
              const curList = getEntries(sessionKey)
              if (curList.length > 0) {
                const modeSetting = pasteStore.getSnapshot().submitMode
                const expanded = expandPasteDraftBeforeSubmit(
                  props?.keyboard,
                  props?.inputActions,
                  draftRef.current || '',
                  curList,
                  modeSetting,
                )
                draftRef.current = expanded
              }
            }), [props?.keyboard, props?.inputActions, sessionKey])
            : props?.keyboard

          const list = pasteStore.getSnapshot().enabled === true ? getEntries(sessionKey) : []
          if (list.length === 0) {
            return h(Inner, wrappedKeyboard === props?.keyboard ? props : { ...props, keyboard: wrappedKeyboard })
          }

          const dockNode = renderDockReactElement(R, sessionKey, list)
          const combinedAccessory = props.accessory !== undefined && props.accessory !== null
            ? h(R.Fragment, null, props.accessory, dockNode)
            : dockNode
          return h(Inner, { ...props, keyboard: wrappedKeyboard, accessory: combinedAccessory })
        }
      }

      function installComposerWrapper() {
        if (restoreComposerSwap || !slots || typeof slots.entries !== 'function') return
        const entries = slots.entries('conversation.composer.bar') || []
        const target = entries.find((entry) => isReactComponent(entry?.component))
        if (!target) return
        const original = target.component
        const wrapped = createComposerWrapper(original)
        target.component = wrapped
        restoreComposerSwap = () => {
          if (target.component === wrapped) target.component = original
        }
      }

      function uninstallComposerWrapper() {
        if (restoreComposerSwap) {
          const r = restoreComposerSwap
          restoreComposerSwap = null
          r()
        }
        activeBridge = null
      }

      async function onPaste(event) {
        if (disposed) return
        if (event.__dshTweakerooPasteHandled) return
        const settings = pasteStore.getSnapshot()
        if (settings.enabled !== true) return
        const composer = isChatComposerTarget(event.target)
        if (!composer) return
        const cd = event.clipboardData
        if (!cd) return
        // Never intercept image/file pastes.
        if (cd.files && cd.files.length > 0) return
        const text = cd.getData('text/plain')
        if (!shouldInterceptPaste(text, settings)) return

        event.__dshTweakerooPasteHandled = true
        event.preventDefault()
        event.stopPropagation()
        if (typeof event.stopImmediatePropagation === 'function') {
          event.stopImmediatePropagation()
        }

        // Dedup rapid duplicate paste events (e.g. duplicate dispatch or accidental key-repeat).
        const now = Date.now()
        if (text === lastPasteText && now - lastPasteAt < 350) {
          return
        }
        lastPasteText = text
        lastPasteAt = now

        activeComposerEl = composer
        const capturedSpan = activeBridge?.inputActions?.captureInsertion?.() ?? null
        const startSessionKey = activeBridge?.sessionKey || null
        const sessionKey = startSessionKey || '__default__'
        const cwd = currentSessionCwd(ctx)
        const res = await apiPost(PASTE_DOCK_API, { action: 'save', text, cwd })
        const liveSessionKey = activeBridge?.sessionKey || null
        const switchedSession = Boolean(startSessionKey && liveSessionKey !== startSessionKey)
        if (disposed || switchedSession) {
          // Disposed or session changed while saving; delete the orphaned temp file and leave the new composer alone.
          if (res?.ok && res.item?.filePath) {
            void apiPost(PASTE_DOCK_API, { action: 'delete', filePath: res.item.filePath })
          }
          return
        }
        const targetSessionKey = liveSessionKey || sessionKey
        if (!res || !res.ok || !res.item) {
          // Fallback: insert raw text if host save fails so the user never loses clipboard data.
          insertIntoComposer(text, capturedSpan, composer)
          return
        }
        const existing = getEntries(targetSessionKey)
        const usedIndices = new Set(existing.map((e) => e.fieldIndex).filter((n) => typeof n === 'number'))
        let fieldIndex = 1
        while (usedIndices.has(fieldIndex)) fieldIndex++
        const badge = formatFieldPlaceholder(fieldIndex)
        insertIntoComposer(badge, capturedSpan, composer)
        setEntries(targetSessionKey, [...existing, { ...res.item, fieldIndex, badge, text }])
      }

      function syncEnabled() {
        if (disposed) return
        const enabled = pasteStore.getSnapshot().enabled === true
        if (enabled) {
          installComposerWrapper()
          if (!listenerBound) {
            document.addEventListener('paste', onPaste, true)
            listenerBound = true
          }
        } else {
          uninstallComposerWrapper()
          if (listenerBound) {
            document.removeEventListener('paste', onPaste, true)
            listenerBound = false
          }
          entriesBySession.clear()
          emitEntries()
          closeModal()
        }
      }

      const unsubInject = slots && typeof slots.inject === 'function'
        ? slots.inject('conversation.composer.bar', () => {
          syncEnabled()
          return () => { uninstallComposerWrapper() }
        })
        : () => {}
      const offChanged = typeof ctx?.on === 'function'
        ? ctx.on('slots/changed', (key) => {
          if (key === 'conversation.composer.bar') syncEnabled()
        })
        : () => {}
      const unsub = pasteStore.subscribe(syncEnabled)
      syncEnabled()

      const cleanup = () => {
        if (disposed) return
        disposed = true
        if (win && win.__dshTweakerooPasteDockCleanup === cleanup) {
          try { delete win.__dshTweakerooPasteDockCleanup } catch { win.__dshTweakerooPasteDockCleanup = null }
        }
        unsub()
        if (typeof offChanged === 'function') offChanged()
        if (typeof unsubInject === 'function') unsubInject()
        uninstallComposerWrapper()
        if (listenerBound) {
          document.removeEventListener('paste', onPaste, true)
          listenerBound = false
        }
        entriesBySession.clear()
        entryListeners.clear()
        activeComposerEl = null
        closeModal()
      }
      if (win) win.__dshTweakerooPasteDockCleanup = cleanup
      return cleanup
    }

    // --- src/client/features/composer/effort-slider.js ---
    // Reasoning Effort Slider engine adopting dsh-codex-effort-slider (MIT) visual & starfield design:
    // - 28px rounded capsule track with 28px circular white knob and clip-path visual reveal
    // - 22 golden-ratio low-discrepancy stars + 8 parallax far-field stars continuously sweeping right-to-left
    // - Web Animations playbackRate speed scaling (faster on High/Max without phase jumps)
    // - Nebula energy gradient, shimmering light sweep, 4-point starlight glint, shooting meteor, and Max-tier burst
    // - Default OFF (`enabled: false`): zero slot swap, zero listeners, zero CSS injected.

    const TWEAKEROO_EFFORT_SLIDER_KEY = 'dsh-tweakeroo:effort-slider'

    const DEFAULT_EFFORT_SLIDER_SETTINGS = Object.freeze({
      enabled: false,
      style: 'codex',      // kept for backward compatibility
      knobShape: 'pill',
      accent: 'violet',    // 'violet' (default nebula) | 'cyan' | 'pink' | 'amber'
      starfield: true,
    })

    const STYLE_ATTR = 'data-dsh-tweakeroo-effort-style'
    const TRACK_ATTR = 'data-dsh-tweakeroo-effort-track'
    const PERSISTENT_TRIGGER_ATTR = 'data-tweakeroo-persistent-trigger'
    const PERSISTENT_VALUE_ATTR = 'data-tweakeroo-persistent-val'
    const WIDGET_CLASS = 'dsh-tweakeroo-effort-widget'

    const INFINITY_PATH_D = 'M17.5 8C22.8 8 22.8 16 17.5 16C13.5 16 10.5 8 6.5 8C1.2 8 1.2 16 6.5 16C10.5 16 13.5 8 17.5 8Z'
    const INFINITY_MASK_URL = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cpath d='${INFINITY_PATH_D}' fill='none' stroke='%23000' stroke-width='2.3' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E")`

    const TRACK_HEIGHT = 28
    const KNOB_SIZE = TRACK_HEIGHT
    const KNOB_RADIUS = KNOB_SIZE / 2
    const GOLDEN_RATIO = 0.6180339887498949
    const STAR_DURATION_FIXED = 2.0
    const STAR_DURATION_SPREAD = 0.08
    const STAR_MIN_BRIGHTNESS = 0.5
    const ENERGY_START = 1 / 3
    const ENERGY_END = 2 / 3

    const ACCENT_PALETTES = Object.freeze({
      violet: {
        start: [77, 147, 248],   // #4d93f8
        mid: [147, 51, 234],     // #9333ea
        end: [76, 29, 149],      // #4c1d95
        low: '#4f46e5',
        midHex: '#7c3aed',
        high: '#a855f7',
        glowRgb: '168, 85, 247',
        energyGrad: 'linear-gradient(90deg, #3b1178 0%, #6d28d9 30%, #9333ea 62%, #c084fc 100%)',
      },
      cyan: {
        start: [20, 184, 166],   // #14b8a6
        mid: [14, 165, 233],     // #0ea5e9
        end: [59, 130, 246],     // #3b82f6
        low: '#14b8a6',
        midHex: '#0ea5e9',
        high: '#3b82f6',
        glowRgb: '14, 165, 233',
        energyGrad: 'linear-gradient(90deg, #0d9488 0%, #06b6d4 45%, #3b82f6 100%)',
      },
      pink: {
        start: [251, 146, 60],   // #fb923c
        mid: [244, 63, 94],      // #f43f5e
        end: [192, 38, 211],     // #c026d3
        low: '#f97316',
        midHex: '#ec4899',
        high: '#c026d3',
        glowRgb: '236, 72, 153',
        energyGrad: 'linear-gradient(90deg, #fb923c 0%, #f43f5e 48%, #c026d3 100%)',
      },
      amber: {
        start: [245, 158, 11],   // #f59e0b
        mid: [251, 113, 133],    // #fb7185
        end: [168, 85, 247],     // #a855f7
        low: '#f59e0b',
        midHex: '#fb7185',
        high: '#a855f7',
        glowRgb: '245, 158, 11',
        energyGrad: 'linear-gradient(90deg, #f59e0b 0%, #fb7185 52%, #a855f7 100%)',
      },
    })

    const VALID_STYLES = new Set(['codex', 'mosaic', 'neon', 'aurora'])
    const EFFORT_KNOB_SHAPES = Object.freeze(['pill', 'circle', 'diamond'])
    const VALID_ACCENTS = new Set(['violet', 'cyan', 'pink', 'amber'])

    function parseEffortSliderSettings(raw) {
      if (typeof raw !== 'string' || raw.trim() === '') return { ...DEFAULT_EFFORT_SLIDER_SETTINGS }
      try {
        const p = JSON.parse(raw)
        if (!p || typeof p !== 'object') return { ...DEFAULT_EFFORT_SLIDER_SETTINGS }
        return {
          enabled: p.enabled === true,
          style: VALID_STYLES.has(p.style) ? p.style : DEFAULT_EFFORT_SLIDER_SETTINGS.style,
          knobShape: EFFORT_KNOB_SHAPES.includes(p.knobShape) ? p.knobShape : DEFAULT_EFFORT_SLIDER_SETTINGS.knobShape,
          accent: VALID_ACCENTS.has(p.accent) ? p.accent : DEFAULT_EFFORT_SLIDER_SETTINGS.accent,
          starfield: typeof p.starfield === 'boolean' ? p.starfield : DEFAULT_EFFORT_SLIDER_SETTINGS.starfield,
        }
      } catch {
        return { ...DEFAULT_EFFORT_SLIDER_SETTINGS }
      }
    }

    function createEffortSliderStore(storage, win) {
      let current = (() => {
        if (!storage || typeof storage.getItem !== 'function') return { ...DEFAULT_EFFORT_SLIDER_SETTINGS }
        try {
          return parseEffortSliderSettings(storage.getItem(TWEAKEROO_EFFORT_SLIDER_KEY))
        } catch {
          return { ...DEFAULT_EFFORT_SLIDER_SETTINGS }
        }
      })()
      const listeners = new Set()

      function emit() {
        for (const fn of [...listeners]) {
          try { fn() } catch { /* isolate */ }
        }
      }

      function update(patch) {
        if (!patch || typeof patch !== 'object') return
        const next = parseEffortSliderSettings(JSON.stringify({ ...current, ...patch }))
        const changed = Object.keys(DEFAULT_EFFORT_SLIDER_SETTINGS).some((k) => next[k] !== current[k])
        if (!changed) return
        current = next
        if (storage && typeof storage.setItem === 'function') {
          try { storage.setItem(TWEAKEROO_EFFORT_SLIDER_KEY, JSON.stringify(current)) } catch { /* ignore */ }
        }
        emit()
      }

      const onStorage = (event) => {
        if (event?.key !== TWEAKEROO_EFFORT_SLIDER_KEY) return
        const next = parseEffortSliderSettings(event.newValue)
        const changed = Object.keys(DEFAULT_EFFORT_SLIDER_SETTINGS).some((k) => next[k] !== current[k])
        if (!changed) return
        current = next
        emit()
      }
      win?.addEventListener?.('storage', onStorage)

      return {
        getSnapshot: () => current,
        subscribe: (fn) => {
          listeners.add(fn)
          return () => { listeners.delete(fn) }
        },
        update,
        dispose: () => {
          win?.removeEventListener?.('storage', onStorage)
          listeners.clear()
        },
      }
    }

    function isOffEffort(effort) {
      const s = String(effort ?? '').trim().toLowerCase()
      return s === 'off' || s === 'none' || s === 'disabled' || s === '关闭' || s === '无'
    }

    function isPersistentEffort(effort) {
      return String(effort ?? '').trim().toLowerCase() === 'persistent'
    }

    /**
     * Separate a model's `persistent` effort tier (if advertised) from its regular
     * linear reasoning slider tiers so it can render as a Codex-style ∞ toggle.
     */
    function splitPersistentEffort(efforts, effortLabels = null) {
      const list = Array.isArray(efforts) ? efforts : []
      let persistentEffort = null
      const sliderEfforts = []
      for (const item of list) {
        if (persistentEffort === null && isPersistentEffort(item)) {
          persistentEffort = item
        } else if (!isPersistentEffort(item)) {
          sliderEfforts.push(item)
        }
      }
      const persistentLabel = persistentEffort
        ? (effortLabels?.[persistentEffort] || 'Persistent')
        : ''
      return { sliderEfforts, persistentEffort, persistentLabel }
    }

    /**
     * Resolve the target reasoning effort when clicking the Codex-style ∞ button.
     * Enables `persistent` when inactive; restores the remembered prior effort
     * (falling back to the model default or last regular tier) when active.
     */
    function resolvePersistentToggleTarget({
      currentEffort,
      sliderEfforts,
      persistentEffort,
      previousEffort,
      defaultEffort,
    } = {}) {
      if (!persistentEffort) return null
      if (!isPersistentEffort(currentEffort)) return persistentEffort
      const regular = Array.isArray(sliderEfforts) ? sliderEfforts.filter((e) => !isPersistentEffort(e)) : []
      if (regular.length === 0) return null
      const findCanonical = (candidate) => {
        if (!candidate || isPersistentEffort(candidate)) return null
        const target = String(candidate).trim().toLowerCase()
        return regular.find((item) => String(item).trim().toLowerCase() === target) ?? null
      }
      return findCanonical(previousEffort) ?? findCanonical(defaultEffort) ?? regular[regular.length - 1]
    }

    function resolveEffortColor(effort, progress, accent = 'violet') {
      if (isOffEffort(effort)) return null
      const pal = ACCENT_PALETTES[accent] ?? ACCENT_PALETTES.violet
      const t = Math.max(0, Math.min(1, Number.isFinite(progress) ? progress : 0.5))
      if (t < 0.34) return pal.low
      if (t < 0.67) return pal.midHex
      return pal.high
    }

    function resolveEffortIndex(efforts, currentEffort) {
      if (!Array.isArray(efforts) || efforts.length === 0) return -1
      const target = String(currentEffort ?? '').trim().toLowerCase()
      const idx = efforts.findIndex((e) => String(e ?? '').trim().toLowerCase() === target)
      return idx >= 0 ? idx : 0
    }

    function effortIndexFromRatio(efforts, ratio) {
      if (!Array.isArray(efforts) || efforts.length <= 1) return 0
      const clamped = Math.max(0, Math.min(1, Number.isFinite(ratio) ? ratio : 0))
      return Math.round(clamped * (efforts.length - 1))
    }

    function clamp01(v) {
      return !(v > 0) ? 0 : (v > 1 ? 1 : v)
    }

    function progressForIndex(index, total, effort) {
      if (isOffEffort(effort)) return 0
      if (total <= 1) return 1
      return clamp01(index / (total - 1))
    }

    function starHash01(index, salt) {
      const value = ((index + 1) * salt * 2654435761) % 4294967296
      return ((value >>> 8) % 1000) / 1000
    }

    function starBrightnessFor(index) {
      return STAR_MIN_BRIGHTNESS + (1 - STAR_MIN_BRIGHTNESS) * starHash01(index, 61)
    }

    function starDurationFor(index) {
      const spread = 1 - STAR_DURATION_SPREAD + 2 * STAR_DURATION_SPREAD * starHash01(index, 29)
      return STAR_DURATION_FIXED * spread
    }

    // 22 deterministic golden-ratio stars decoupled in height & phase (from dsh-codex-effort-slider)
    const PARTICLES = (() => {
      const count = 22
      const out = []
      for (let i = 0; i < count; i++) {
        out.push({ y: 0, phase: ((i + 1) * GOLDEN_RATIO) % 1 })
      }
      const byPhase = out.map((_, i) => i).sort((a, b) => out[a].phase - out[b].phase)
      let slots = null
      for (let salt = 71; salt < 4000 && slots === null; salt++) {
        const cand = out.map((_, i) => i).sort((a, b) => {
          const ha = starHash01(a, salt)
          const hb = starHash01(b, salt)
          return ha === hb ? a - b : ha - hb
        })
        let ok = true
        for (let k = 1; k < count && ok; k++) {
          if (Math.abs(cand[k] - cand[k - 1]) < 3) ok = false
        }
        if (ok) slots = cand
      }
      if (!slots) slots = out.map((_, i) => (i * 5) % count)
      for (let rank = 0; rank < count; rank++) {
        out[byPhase[rank]].y = 8 + (slots[rank] / (count - 1)) * 84
      }
      return out
    })()

    function starDelayFor(index, duration) {
      const p = PARTICLES[index]
      const phase = p ? p.phase : (((index + 1) * GOLDEN_RATIO) % 1)
      const jitter = starHash01(index, 53) * 0.03
      return -((phase + jitter) % 1) * duration
    }

    function mixRgb(from, to, t) {
      const k = clamp01(t)
      return [
        Math.round(from[0] + (to[0] - from[0]) * k),
        Math.round(from[1] + (to[1] - from[1]) * k),
        Math.round(from[2] + (to[2] - from[2]) * k),
      ]
    }

    function rgbStr(c) {
      return `rgb(${c[0]}, ${c[1]}, ${c[2]})`
    }

    function fillBackgroundFor(pct, pal) {
      const t = clamp01(pct)
      let endRgb
      if (t <= ENERGY_START) endRgb = pal.start
      else if (t <= ENERGY_END) endRgb = mixRgb(pal.start, pal.mid, (t - ENERGY_START) / (ENERGY_END - ENERGY_START))
      else endRgb = mixRgb(pal.mid, pal.end, (t - ENERGY_END) / (1 - ENERGY_END))
      return `linear-gradient(90deg, ${rgbStr(pal.start)}, ${rgbStr(endRgb)})`
    }

    function energyFor(pct) {
      return clamp01((clamp01(pct) - ENERGY_START) / (1 - ENERGY_START))
    }

    function speedFor(pct) {
      return Math.min(2, Math.max(0.55, 3 * clamp01(pct) - 1))
    }

    function knobOffsetOf(pct) {
      const t = Math.round(clamp01(pct) * 10000) / 10000
      return `calc(${KNOB_RADIUS}px + ${t} * (100% - ${KNOB_RADIUS * 2}px))`
    }

    function ensureEffortStyles() {
      if (typeof document === 'undefined' || !document.head) return
      if (document.head.querySelector(`style[${STYLE_ATTR}]`)) return
      const style = document.createElement('style')
      style.setAttribute(STYLE_ATTR, '1')
      style.textContent = effortSliderCss()
      document.head.appendChild(style)
    }

    function effortSliderCss() {
      const fillRadius = `border-radius:${KNOB_RADIUS}px 0 0 ${KNOB_RADIUS}px`
      return [
        `.${WIDGET_CLASS}{box-sizing:border-box;width:100%;padding:2px 10px 8px 10px;user-select:none;-webkit-user-select:none;touch-action:none}`,
        `.tces-row{display:flex;align-items:center;gap:6px;width:100%}`,
        `.tces-track{position:relative;flex:1;min-width:0;box-sizing:border-box;height:${TRACK_HEIGHT}px;border-radius:999px;background:var(--dsw-alias-border-l1,rgba(32,34,44,.86));cursor:pointer;touch-action:none;user-select:none;transition:box-shadow 200ms ease,opacity 180ms ease}`,
        `.${WIDGET_CLASS}[data-persistent-active="1"] .tces-track{opacity:.42}`,
        `.${WIDGET_CLASS}[data-persistent-active="1"] .tces-track:hover{opacity:.86}`,
        `.tces-persistent-btn{position:relative;flex:none;display:inline-flex;align-items:center;justify-content:center;width:36px;height:${TRACK_HEIGHT}px;padding:0;border:0;border-radius:999px;background:var(--dsw-alias-border-l1,rgba(32,34,44,.86));color:var(--dsw-alias-label-secondary,rgba(156,164,180,.92));cursor:pointer;overflow:hidden;transition:background-color 180ms ease,color 180ms ease,box-shadow 200ms ease,transform 140ms ease}`,
        `.tces-persistent-btn[hidden]{display:none}`,
        `.tces-persistent-btn:hover{color:var(--dsw-alias-label-primary,#fff);background:color-mix(in srgb,var(--dsw-alias-border-l1,rgba(32,34,44,.86)) 78%,rgba(var(--tces-glow,168,85,247),.32))}`,
        `.tces-persistent-btn:active{transform:scale(.95)}`,
        `.tces-persistent-btn:focus-visible{outline:2px solid rgba(var(--tces-glow,168,85,247),.85);outline-offset:1px}`,
        `.tces-persistent-btn svg{position:relative;z-index:1;width:18px;height:18px;display:block;pointer-events:none}`,
        `.tces-persistent-sweep{position:absolute;inset:0;opacity:0;background:linear-gradient(105deg,transparent 20%,rgba(255,255,255,.34) 50%,transparent 80%);transform:translateX(100%);animation:tces-sweep 2.4s linear infinite;pointer-events:none;transition:opacity 180ms ease}`,
        `.${WIDGET_CLASS}[data-persistent-active="1"] .tces-persistent-btn{color:#fff;background-image:var(--tces-energy-grad,linear-gradient(90deg,#3b1178 0%,#6d28d9 30%,#9333ea 62%,#c084fc 100%));box-shadow:0 0 12px rgba(var(--tces-glow,168,85,247),.58)}`,
        `.${WIDGET_CLASS}[data-persistent-active="1"] .tces-persistent-btn svg{filter:drop-shadow(0 0 4px rgba(255,255,255,.55))}`,
        `.${WIDGET_CLASS}[data-persistent-active="1"]:not([data-stars-off="1"]) .tces-persistent-sweep{opacity:1}`,
        `.${WIDGET_CLASS}[data-stars-off="1"] .tces-persistent-sweep{animation-play-state:paused;opacity:0}`,
        `[${PERSISTENT_VALUE_ATTR}="1"]::before{content:'∞ ';font-weight:700}`,
        `[${PERSISTENT_TRIGGER_ATTR}="1"]{display:inline-flex;align-items:center;justify-content:center;font-size:0 !important;line-height:1;color:var(--tces-persistent-color,#a855f7) !important}`,
        `[${PERSISTENT_TRIGGER_ATTR}="1"]::before{content:'';display:inline-block;width:15px;height:15px;background-color:currentColor;-webkit-mask:${INFINITY_MASK_URL} center/contain no-repeat;mask:${INFINITY_MASK_URL} center/contain no-repeat;filter:drop-shadow(0 0 4px color-mix(in srgb,currentColor 55%,transparent))}`,
        `.${WIDGET_CLASS}[data-energy="1"] .tces-track{box-shadow:0 0 calc(var(--tces-energy,0) * 16px) rgba(var(--tces-glow,168,85,247),.52)}`,
        `.tces-visuals{position:absolute;inset:0;clip-path:inset(0 calc(100% - var(--tces-fill-edge,14px)) 0 0);pointer-events:none;border-radius:999px}`,
        `.tces-fill{position:absolute;inset:0;${fillRadius};background-size:var(--tces-fill-edge,14px) 100%;background-repeat:no-repeat}`,
        `.tces-energy{position:absolute;inset:0;${fillRadius};overflow:hidden;opacity:var(--tces-energy,0);transition:opacity .2s ease;background-size:var(--tces-fill-edge,14px) 100%;background-repeat:no-repeat}`,
        `.tces-energy-sweep{position:absolute;inset:0;background:linear-gradient(100deg,transparent 18%,rgba(255,255,255,.30) 50%,transparent 82%);transform:translateX(100%);animation:tces-sweep 2.4s linear infinite}`,
        `.tces-stars{position:absolute;inset:0;${fillRadius};overflow:hidden;transition:opacity .2s ease}`,
        `.tces-star{position:absolute;left:0;right:0;height:3px;margin-top:-1.5px;pointer-events:none;animation-name:tces-star-sweep;animation-timing-function:linear;animation-iteration-count:infinite}`,
        `.tces-star-dot{position:absolute;left:100%;top:0;width:3px;height:3px;margin-left:-1.5px;border-radius:50%;background:#fff;box-shadow:0 0 4px rgba(255,255,255,.9);opacity:var(--tces-b,1);transform:scale(var(--tces-b,1));transition:opacity .14s linear}`,
        `.tces-far-field{position:absolute;inset:0;opacity:calc(.18 + .42 * var(--tces-energy,0));pointer-events:none}`,
        `.tces-far-star{position:absolute;left:0;right:0;height:2px;pointer-events:none;animation-name:tces-star-sweep;animation-timing-function:linear;animation-iteration-count:infinite}`,
        `.tces-far-star::after{content:'';position:absolute;left:100%;width:2px;height:2px;border-radius:50%;background:#ded9ff;box-shadow:0 0 2px #dad2ff}`,
        `.tces-meteor{position:absolute;left:0;right:0;height:3px;opacity:0;pointer-events:none}`,
        `.tces-meteor::before{content:'';position:absolute;left:100%;width:4px;height:4px;margin:-.5px 0 0 -1px;border-radius:50%;background:#fff8e9;box-shadow:0 0 4px #ffefda}`,
        `.tces-meteor::after{content:'';position:absolute;left:100%;width:clamp(14px,12%,30px);height:3px;border-radius:100% 55% 55% 100%;background:linear-gradient(90deg,#fff9ec 5%,rgba(245,202,255,.68) 28%,transparent)}`,
        `.${WIDGET_CLASS}[data-twinkle="1"] .tces-glint>.tces-star-dot{animation:tces-glint var(--tces-glint-period,2.4s) ease-in-out var(--tces-glint-delay,0s) infinite}`,
        `.${WIDGET_CLASS}[data-twinkle="1"] .tces-glint>.tces-star-dot::after{content:'';position:absolute;left:50%;top:50%;width:7px;height:7px;transform:translate(-50%,-50%);background:#fff8ff;clip-path:polygon(50% 0,57% 42%,100% 50%,57% 58%,50% 100%,43% 58%,0 50%,43% 42%);animation:tces-glint-rays var(--tces-glint-period,2.4s) ease-in-out var(--tces-glint-delay,0s) infinite}`,
        `.${WIDGET_CLASS}[data-stars-off="1"] .tces-star,.${WIDGET_CLASS}[data-stars-off="1"] .tces-far-star,.${WIDGET_CLASS}[data-stars-off="1"] .tces-energy-sweep,.${WIDGET_CLASS}[data-stars-off="1"] .tces-glint>.tces-star-dot,.${WIDGET_CLASS}[data-stars-off="1"] .tces-glint>.tces-star-dot::after{animation-play-state:paused}`,
        `.${WIDGET_CLASS}[data-stars-off="1"] .tces-stars,.${WIDGET_CLASS}[data-stars-off="1"] .tces-energy-sweep{opacity:0}`,
        `.${WIDGET_CLASS}[data-particle-shape="diamond"] .tces-star-dot{border-radius:0;transform:scale(var(--tces-b,1)) rotate(45deg)}`,
        `.${WIDGET_CLASS}[data-particle-shape="spark"] .tces-star-dot{width:6px;height:6px;margin:-1.5px 0 0 -3px;border-radius:0;clip-path:polygon(50% 0,62% 38%,100% 50%,62% 62%,50% 100%,38% 62%,0 50%,38% 38%)}`,
        `.tces-tick{position:absolute;top:50%;width:3px;height:3px;margin:-1.5px 0 0 -1.5px;border-radius:50%;background:rgba(128,128,128,.36);pointer-events:none}`,
        `.tces-burst-plane{position:absolute;inset:0;overflow:hidden;border-radius:inherit;pointer-events:none}`,
        `.tces-burst{position:absolute;left:var(--tces-live-knob,14px);margin-left:${-KNOB_RADIUS}px;top:50%}`,
        `.tces-burst i{position:absolute;width:6px;height:6px;margin:-3px;background:radial-gradient(circle,#fffef4 20%,#ffdf99 55%,#ffb961 100%);clip-path:polygon(50% 0,61% 37%,100% 50%,61% 61%,50% 100%,39% 61%,0 50%,39% 37%);opacity:0}`,
        `.tces-burst i:nth-child(3){width:8px;height:8px;margin:-4px}`,
        `.tces-knob-motion{position:absolute;inset:0 ${KNOB_RADIUS}px;pointer-events:none;transition:transform 170ms cubic-bezier(0.25,1.15,0.5,1)}`,
        `.tces-knob{position:absolute;top:50%;left:0;width:${KNOB_SIZE}px;height:${KNOB_SIZE}px;margin:${-KNOB_RADIUS}px 0 0 ${-KNOB_RADIUS}px;border-radius:50%;background:#ffffff;box-shadow:0 1px 5px rgba(0,0,0,.34),0 0 0 .5px rgba(0,0,0,.06);pointer-events:none}`,
        `.${WIDGET_CLASS}[data-knob="pill"] .tces-knob{width:${KNOB_SIZE}px;height:${KNOB_SIZE - 2}px;margin:${-(KNOB_RADIUS - 1)}px 0 0 ${-KNOB_RADIUS}px;border-radius:10px}`,
        `.${WIDGET_CLASS}[data-knob="diamond"] .tces-knob{width:20px;height:20px;margin:-10px 0 0 -10px;border-radius:5px;transform:rotate(45deg)}`,
        '@keyframes tces-star-sweep{0%{transform:translate3d(0,0,0);opacity:0}6%{opacity:1}94%{opacity:1}100%{transform:translate3d(-100%,0,0);opacity:0}}',
        '@keyframes tces-sweep{0%{transform:translateX(100%)}100%{transform:translateX(-100%)}}',
        '@keyframes tces-glint{0%,68%,100%{scale:1;filter:brightness(.92)}84%{scale:1.45;filter:brightness(1.35) drop-shadow(0 0 2px #fff)}}',
        '@keyframes tces-glint-rays{0%,68%,100%{opacity:0}84%{opacity:.78}}',
      ].join('\n')
    }

    function removeEffortStyles() {
      if (typeof document === 'undefined') return
      document.head?.querySelectorAll(`style[${STYLE_ATTR}]`).forEach((el) => el.remove())
      document.querySelectorAll(`.${WIDGET_CLASS}`).forEach((el) => el.remove())
      document.querySelectorAll(`[${TRACK_ATTR}]`).forEach((el) => el.removeAttribute(TRACK_ATTR))
      document.querySelectorAll(`[${PERSISTENT_TRIGGER_ATTR}]`).forEach((el) => {
        el.removeAttribute(PERSISTENT_TRIGGER_ATTR)
        el.style.removeProperty('--tces-persistent-color')
      })
      document.querySelectorAll(`[${PERSISTENT_VALUE_ATTR}]`).forEach((el) => {
        el.removeAttribute(PERSISTENT_VALUE_ATTR)
        el.style.color = ''
        el.style.fontWeight = ''
      })
    }

    function extractCurrentModelAndEfforts(directory) {
      const snap = directory?.getSnapshot?.()
      if (!snap || typeof snap !== 'object') return null
      const sel = snap.current ?? snap.selection ?? snap.selected
      if (!sel || !sel.provider || !sel.model) return null

      const groups = Array.isArray(snap.groups)
        ? snap.groups
        : (Array.isArray(snap.providers) ? snap.providers : (Array.isArray(snap.catalog?.providers) ? snap.catalog.providers : []))
      let efforts = null
      const effortLabels = {}
      let defaultEffort
      for (const g of groups) {
        if (g?.id !== sel.provider) continue
        const models = Array.isArray(g.models) ? g.models : []
        const m = models.find((item) => item?.id === sel.model)
        defaultEffort = m?.reasoning?.defaultEffort
        const rawEfforts = m?.reasoning?.efforts ?? m?.reasoning?.levels ?? m?.efforts
        if (Array.isArray(rawEfforts) && rawEfforts.length > 1) {
          const normalized = []
          for (const e of rawEfforts) {
            const id = typeof e === 'string' ? e : (e?.id ?? e?.value ?? '')
            if (!id) continue
            normalized.push(id)
            effortLabels[id] = typeof e === 'string' ? e : (e?.name ?? e?.label ?? id)
          }
          if (normalized.length > 1) efforts = normalized
        }
        break
      }
      if (!efforts || efforts.length < 2) return null

      const currentEffort = sel.reasoningEffort ?? sel.effort ?? defaultEffort ?? efforts[0]
      const { sliderEfforts, persistentEffort, persistentLabel } = splitPersistentEffort(efforts, effortLabels)
      return {
        provider: sel.provider,
        model: sel.model,
        currentEffort,
        defaultEffort,
        efforts,
        sliderEfforts,
        persistentEffort,
        persistentLabel,
        effortLabels,
      }
    }

    const EFFORT_ROW_LABEL_RE = /^(推理等级|推理深度|思考等级|思考深度|Reasoning effort|Thinking effort|Effort|強度|推論の強さ|Esfuerzo)$/i
    const EFFORT_ROW_PREFIX_RE = /^(推理等级|推理深度|思考等级|思考深度|Reasoning effort|Thinking effort|Effort|強度|推論の強さ|Esfuerzo)/i

    function findEffortMenuRow() {
      // Fast-path: only scan menu/listbox items so clicks anywhere else do not walk every button on the page.
      const menus = document.querySelectorAll('[role="menu"], [role="listbox"], [data-radix-menu-content]')
      const items = menus.length > 0
        ? document.querySelectorAll('[role="menu"] [role="menuitem"], [role="menu"] button, [role="listbox"] [role="option"], [role="listbox"] button, [data-radix-menu-content] [role="menuitem"], [data-radix-menu-content] button')
        : document.querySelectorAll('[role="menuitem"]')
      if (items.length === 0) return null
      for (const el of items) {
        if (!el.isConnected) continue
        const firstSpan = el.querySelector('span')
        const labelText = (firstSpan?.textContent || '').trim()
        if (labelText && EFFORT_ROW_LABEL_RE.test(labelText)) return el
        const text = (el.textContent || '').trim()
        if (!text || text.length > 60) continue
        if (EFFORT_ROW_PREFIX_RE.test(text)) return el
      }
      return null
    }

    function findValueSpan(row) {
      const spans = [...row.querySelectorAll('span')].filter((s) => !s.closest(`.${WIDGET_CLASS}`) && (s.textContent || '').trim() !== '')
      if (spans.length < 2) return null
      return spans[spans.length - 1]
    }

    function setElementAnimRate(entry, el, rate) {
      if (!el || typeof el.getAnimations !== 'function') return
      try {
        const anims = entry.anims || (entry.anims = el.getAnimations())
        for (let i = 0; i < anims.length; i++) {
          if (anims[i].playbackRate !== rate) anims[i].playbackRate = rate
        }
      } catch { /* ignore */ }
    }

    function playOneShotAnim(el, keyframes, duration) {
      if (!el || typeof el.animate !== 'function') return
      try {
        el.getAnimations?.().forEach((a) => a.cancel())
        el.animate(keyframes, { duration, easing: 'linear' })
      } catch { /* ignore */ }
    }

    function triggerMaxBurst(burstEl, pct, play = playOneShotAnim) {
      if (!burstEl) return
      burstEl.style.left = knobOffsetOf(pct)
      const sparks = burstEl.children
      for (let i = 0; i < sparks.length; i++) {
        const y = (i - 2) * 5
        const x = -42 + Math.abs(i - 2) * 12
        play(sparks[i], [
          { transform: 'translate(0,0) scale(.55)', opacity: 0 },
          { transform: `translate(${x * 0.22}px,${y * 0.22}px) scale(1)`, opacity: 1, offset: 0.1 },
          { transform: `translate(${x * 0.76}px,${y * 0.76}px) scale(.88)`, opacity: 0.95, offset: 0.48 },
          { transform: `translate(${x}px,${y}px) scale(.38)`, opacity: 0 },
        ], 520 - 16 * Math.abs(i - 2))
      }
    }

    function buildStarfieldWidget(manual = false) {
      const widget = document.createElement('div')
      widget.className = WIDGET_CLASS
      widget.setAttribute(TRACK_ATTR, '1')
      widget.setAttribute('data-twinkle', '1')

      const track = document.createElement('div')
      track.className = 'tces-track'
      track.setAttribute('role', 'slider')
      track.setAttribute('aria-label', 'Reasoning effort')

      const visuals = document.createElement('div')
      visuals.className = 'tces-visuals'

      const fill = document.createElement('div')
      fill.className = 'tces-fill'

      const energy = document.createElement('div')
      energy.className = 'tces-energy'
      const sweep = document.createElement('div')
      sweep.className = 'tces-energy-sweep'
      energy.appendChild(sweep)

      const starsLayer = document.createElement('div')
      starsLayer.className = 'tces-stars'

      // Far-field parallax layer (8 slower distant stars)
      const farField = document.createElement('span')
      farField.className = 'tces-far-field'
      const farStars = []
      for (let i = 0; i < 8; i++) {
        const fs = document.createElement('span')
        fs.className = 'tces-far-star'
        const dur = starDurationFor(i)
        fs.style.top = `${8 + 83 * starHash01(i, 113)}%`
        fs.style.animationDuration = `${dur.toFixed(3)}s`
        fs.style.animationDelay = `${starDelayFor(i, dur).toFixed(3)}s`
        farField.appendChild(fs)
        farStars.push({ el: fs, anims: null })
      }
      starsLayer.appendChild(farField)

      // Periodic shooting meteor
      const meteor = document.createElement('span')
      meteor.className = 'tces-meteor'
      starsLayer.appendChild(meteor)

      // 22 foreground sweeping stars (every 3rd gets 4-point glint)
      const stars = []
      let lapCount = 0
      for (let i = 0; i < PARTICLES.length; i++) {
        const p = PARTICLES[i]
        const dur = starDurationFor(i)
        const starEl = document.createElement('span')
        starEl.className = i % 3 === 0 ? 'tces-star tces-glint' : 'tces-star'
        starEl.style.top = `${p.y.toFixed(2)}%`
        starEl.style.animationDuration = `${dur.toFixed(3)}s`
        starEl.style.animationDelay = `${starDelayFor(i, dur).toFixed(3)}s`
        starEl.style.setProperty('--tces-glint-period', `${(1.7 + 1.4 * starHash01(i, 47)).toFixed(2)}s`)
        starEl.style.setProperty('--tces-glint-delay', `${(-3 * starHash01(i, 79)).toFixed(2)}s`)

        const dot = document.createElement('span')
        dot.className = 'tces-star-dot'
        const baseBrightness = starBrightnessFor(i)
        dot.style.setProperty('--tces-b', baseBrightness.toFixed(3))
        starEl.appendChild(dot)
        starsLayer.appendChild(starEl)
        stars.push({ el: starEl, dot, rank: i, baseBrightness, anims: null, lastOpacity: '' })
      }

      if (!manual) starsLayer.addEventListener('animationiteration', (ev) => {
        if (ev.target === stars[0]?.el) {
          lapCount++
          if (widget.getAttribute('data-energy') === '1' && widget.getAttribute('data-stars-off') !== '1' && lapCount % 3 === 1) {
            meteor.style.top = `${30 + 40 * starHash01(lapCount, 45)}%`
            playOneShotAnim(meteor, [
              { transform: 'translateX(0%)', opacity: 0 },
              { transform: 'translateX(-12%)', opacity: 1, offset: 0.12 },
              { transform: 'translateX(-85%)', opacity: 1, offset: 0.85 },
              { transform: 'translateX(-100%)', opacity: 0 },
            ], 780)
          }
        }
      })

      visuals.appendChild(fill)
      visuals.appendChild(energy)
      visuals.appendChild(starsLayer)
      track.appendChild(visuals)

      const burstPlane = document.createElement('span')
      burstPlane.className = 'tces-burst-plane'
      const burst = document.createElement('span')
      burst.className = 'tces-burst'
      for (let i = 0; i < 5; i++) burst.appendChild(document.createElement('i'))
      burstPlane.appendChild(burst)
      track.appendChild(burstPlane)

      const knobMotion = document.createElement('div')
      knobMotion.className = 'tces-knob-motion'
      const knob = document.createElement('div')
      knob.className = 'tces-knob'
      knobMotion.appendChild(knob)
      track.appendChild(knobMotion)

      const row = document.createElement('div')
      row.className = 'tces-row'
      row.appendChild(track)

      const persistentBtn = document.createElement('button')
      persistentBtn.type = 'button'
      persistentBtn.className = 'tces-persistent-btn'
      persistentBtn.hidden = true
      persistentBtn.setAttribute('aria-pressed', 'false')
      persistentBtn.setAttribute('aria-label', 'Persistent')
      const persistentSweep = document.createElement('span')
      persistentSweep.className = 'tces-persistent-sweep'
      persistentBtn.appendChild(persistentSweep)
      if (typeof document.createElementNS === 'function') {
        const svgNS = 'http://www.w3.org/2000/svg'
        const svg = document.createElementNS(svgNS, 'svg')
        svg.setAttribute('viewBox', '0 0 24 24')
        svg.setAttribute('aria-hidden', 'true')
        const path = document.createElementNS(svgNS, 'path')
        path.setAttribute('d', INFINITY_PATH_D)
        path.setAttribute('fill', 'none')
        path.setAttribute('stroke', 'currentColor')
        path.setAttribute('stroke-width', '2.15')
        path.setAttribute('stroke-linecap', 'round')
        path.setAttribute('stroke-linejoin', 'round')
        svg.appendChild(path)
        persistentBtn.appendChild(svg)
      } else {
        persistentBtn.textContent = '∞'
      }
      row.appendChild(persistentBtn)

      widget.appendChild(row)
      widget._parts = {
        row,
        track,
        persistentBtn,
        visuals,
        fill,
        energy,
        starsLayer,
        stars,
        farStars,
        burstPlane,
        burst,
        knobMotion,
        knob,
        ticks: [],
        lastEffortsKey: '',
        lastAccent: '',
        lastFillBg: '',
        lastRate: -1,
        lastValueKey: '',
        lastIdx: null,
      }
      return widget
    }

    function effortStarRates(pct) {
      const rate = speedFor(pct)
      const tFar = clamp01((pct - ENERGY_END) / (1 - ENERGY_END))
      return { rate, farRate: rate * (0.32 + 0.28 * tFar * tFar * (3 - 2 * tFar)) }
    }

    function createEffortPainter(getSettings, manual = false) {
      const setAttr = (el, name, value) => {
        if (el.getAttribute(name) !== value) el.setAttribute(name, value)
      }
      return function paintWidget(widget, valueSpan, efforts, idx, ratioOverride, effortLabels, persistentOpt = null) {
        const parts = widget._parts
        if (!parts) return
        const cfg = getSettings()
        const accent = cfg.accent || 'violet'
        const pal = ACCENT_PALETTES[accent] ?? ACCENT_PALETTES.violet
        const hasPersistent = Boolean(persistentOpt?.available)
        const persistentActive = hasPersistent && persistentOpt?.active === true && typeof ratioOverride !== 'number'
        const effort = efforts[idx]
        const pct = typeof ratioOverride === 'number'
          ? clamp01(ratioOverride)
          : progressForIndex(idx, efforts.length, effort)
        const isOff = isOffEffort(effort) && pct < 0.05
        const energy = isOff ? 0 : energyFor(pct)
        const starsEnabled = cfg.starfield !== false && !isOff && pct > 0.05
        const offset = knobOffsetOf(pct)

        setAttr(widget, 'data-energy', energy > 0 && !persistentActive ? '1' : '0')
        setAttr(widget, 'data-stars-off', starsEnabled ? '0' : '1')
        setAttr(widget, 'data-twinkle', starsEnabled ? '1' : '0')
        setAttr(widget, 'data-knob', cfg.knobShape || 'circle')
        setAttr(widget, 'data-persistent-active', persistentActive ? '1' : '0')
        widget.style.setProperty('--tces-energy', energy.toFixed(3))
        if (parts.lastAccent !== accent) {
          parts.lastAccent = accent
          widget.style.setProperty('--tces-glow', pal.glowRgb)
          widget.style.setProperty('--tces-energy-grad', pal.energyGrad)
          parts.energy.style.backgroundImage = pal.energyGrad
        }
        if (parts.persistentBtn) {
          parts.persistentBtn.hidden = !hasPersistent
          if (hasPersistent) {
            const label = persistentOpt.label || 'Persistent'
            setAttr(parts.persistentBtn, 'aria-pressed', persistentActive ? 'true' : 'false')
            setAttr(parts.persistentBtn, 'aria-label', `${label} (∞)`)
            parts.persistentBtn.title = `${label} (∞)`
          }
        }

        parts.visuals.style.setProperty('--tces-fill-edge', isOff ? '0px' : offset)
        parts.burstPlane.style.setProperty('--tces-live-knob', offset)
        const fillBg = fillBackgroundFor(pct, pal)
        if (parts.lastFillBg !== fillBg) {
          parts.lastFillBg = fillBg
          parts.fill.style.backgroundImage = fillBg
        }
        parts.knobMotion.style.transform = `translateX(${(pct * 100).toFixed(3)}%)`

        // Tick marks for each effort level: build once per efforts list, toggle visibility in-place.
        const effortsKey = efforts.join('|')
        if (parts.lastEffortsKey !== effortsKey) {
          parts.lastEffortsKey = effortsKey
          for (const old of parts.ticks) old.el.remove()
          parts.ticks = []
          if (efforts.length > 1) {
            for (let i = 0; i < efforts.length; i++) {
              const p = i / (efforts.length - 1)
              const tick = document.createElement('span')
              tick.className = 'tces-tick'
              tick.style.left = knobOffsetOf(p)
              parts.track.insertBefore(tick, parts.burstPlane)
              parts.ticks.push({ el: tick, p })
            }
          }
        }
        for (let i = 0; i < parts.ticks.length; i++) {
          const t = parts.ticks[i]
          const hidden = t.p <= pct + 0.01 ? 'none' : ''
          if (t.el.style.display !== hidden) t.el.style.display = hidden
        }

        // Dynamic starfield density + playbackRate speed scaling (continuous right->left sweep!)
        const starOpacity = starsEnabled ? (0.62 + 0.38 * energy).toFixed(3) : '0'
        if (parts.starsLayer.style.opacity !== starOpacity) parts.starsLayer.style.opacity = starOpacity
        const progress = clamp01((pct - 0.15) / 0.85)
        const glow = 0.45 + 0.55 * progress
        if (starsEnabled) {
          const { rate, farRate } = effortStarRates(pct)
          const updateRate = !manual && Math.abs(rate - parts.lastRate) >= 0.04
          if (updateRate) {
            parts.lastRate = rate
            for (let k = 0; k < parts.farStars.length; k++) {
              const f = parts.farStars[k]
              setElementAnimRate(f, f.el, farRate)
            }
          }
          for (let i = 0; i < parts.stars.length; i++) {
            const s = parts.stars[i]
            const vis = clamp01((progress - s.rank / parts.stars.length) / 0.24)
            const nextOpacity = (s.baseBrightness * glow * vis).toFixed(2)
            if (s.lastOpacity !== nextOpacity) {
              s.lastOpacity = nextOpacity
              s.dot.style.opacity = nextOpacity
            }
            if (updateRate) setElementAnimRate(s, s.el, rate)
          }
        }

        // Starburst on entering top tier
        if (!manual && starsEnabled && parts.lastIdx !== null && parts.lastIdx !== idx && idx === efforts.length - 1 && efforts.length > 1) {
          triggerMaxBurst(parts.burst, pct)
        }
        parts.lastIdx = idx

        if (valueSpan) {
          const labelText = typeof ratioOverride === 'number' && effortLabels && effortLabels[effort] ? effortLabels[effort] : ''
          const tint = persistentActive ? pal.high : resolveEffortColor(effort, pct, accent)
          const rawValText = String(valueSpan.textContent || '').trim().toLowerCase()
          const persistentLabelLower = String(persistentOpt?.label || 'Persistent').trim().toLowerCase()
          const showInfinityPrefix = persistentActive && (rawValText === persistentLabelLower || rawValText === 'persistent')
          const valueKey = `${persistentActive ? 'persistent' : effort}|${showInfinityPrefix ? '1' : '0'}|${labelText}|${tint ?? ''}`
          if (parts.lastValueKey !== valueKey) {
            parts.lastValueKey = valueKey
            if (labelText) valueSpan.textContent = labelText
            if (showInfinityPrefix) valueSpan.setAttribute(PERSISTENT_VALUE_ATTR, '1')
            else valueSpan.removeAttribute(PERSISTENT_VALUE_ATTR)
            valueSpan.style.color = tint ?? ''
            valueSpan.style.fontWeight = tint ? '600' : ''
          }
        }
      }
    }

    /**
     * Sync the composer model trigger button's effort badge to a Codex-style ∞ icon
     * when the active model is in Persistent mode, without mutating React text nodes.
     */
    function syncPersistentTriggerElements(root, { active = false, persistentLabel = 'Persistent', color = '#a855f7' } = {}) {
      if (!root || typeof root.querySelectorAll !== 'function') return 0
      const targetLabel = String(persistentLabel || 'Persistent').trim().toLowerCase()
      const triggers = root.querySelectorAll('button[aria-haspopup="menu"] [class*="triggerEffort"]')
      const touched = new Set()
      let matched = 0
      for (const el of triggers) {
        const text = String(el.textContent || '').trim().toLowerCase()
        const isMatch = active && (text === targetLabel || text === 'persistent')
        if (isMatch) {
          el.setAttribute(PERSISTENT_TRIGGER_ATTR, '1')
          el.style?.setProperty?.('--tces-persistent-color', color)
          touched.add(el)
          matched += 1
        } else if (el.hasAttribute?.(PERSISTENT_TRIGGER_ATTR)) {
          el.removeAttribute(PERSISTENT_TRIGGER_ATTR)
          el.style?.removeProperty?.('--tces-persistent-color')
        }
      }
      root.querySelectorAll(`[${PERSISTENT_TRIGGER_ATTR}]`).forEach((el) => {
        if (!touched.has(el)) {
          el.removeAttribute(PERSISTENT_TRIGGER_ATTR)
          el.style?.removeProperty?.('--tces-persistent-color')
        }
      })
      return matched
    }

    function installEffortSliderEngine(ctx, effortStore) {
      const slots = serviceOf(ctx, 'slots')
      if (!slots || typeof slots.inject !== 'function' || typeof slots.entries !== 'function') {
        return () => {}
      }

      let disposed = false
      let restoreSwap = null
      let activeBindings = null
      let unsubDirectory = null
      let clickListenerBound = false
      let scanTimer = null
      let scanTimerLate = null
      const effortBeforePersistent = new Map()
      const paintWidget = createEffortPainter(() => effortStore.getSnapshot())

      function modelKey(info) {
        return `${info.provider}::${info.model}`
      }

      function rememberRegularEffort(info) {
        if (!info || !info.currentEffort || isPersistentEffort(info.currentEffort)) return
        effortBeforePersistent.set(modelKey(info), info.currentEffort)
      }

      function persistentPaintOptions(info) {
        if (!info?.persistentEffort) return null
        return {
          available: true,
          active: isPersistentEffort(info.currentEffort),
          label: info.persistentLabel || 'Persistent',
        }
      }

      function trackEffortsFor(info) {
        return info.sliderEfforts && info.sliderEfforts.length > 0 ? info.sliderEfforts : info.efforts
      }

      function sliderIndexFor(info, trackEfforts) {
        if (!isPersistentEffort(info.currentEffort)) {
          return resolveEffortIndex(trackEfforts, info.currentEffort)
        }
        const fallback = resolvePersistentToggleTarget({
          currentEffort: info.currentEffort,
          sliderEfforts: trackEfforts,
          persistentEffort: info.persistentEffort,
          previousEffort: effortBeforePersistent.get(modelKey(info)),
          defaultEffort: info.defaultEffort,
        })
        return resolveEffortIndex(trackEfforts, fallback ?? trackEfforts[trackEfforts.length - 1])
      }

      function syncTriggerBadge(info) {
        if (typeof document === 'undefined') return
        const cfg = effortStore.getSnapshot()
        const pal = ACCENT_PALETTES[cfg.accent || 'violet'] ?? ACCENT_PALETTES.violet
        const active = Boolean(cfg.enabled === true && info && isPersistentEffort(info.currentEffort))
        if (active) ensureEffortStyles()
        syncPersistentTriggerElements(document, {
          active,
          persistentLabel: info?.persistentLabel || 'Persistent',
          color: pal.high,
        })
      }

      function resolveLiveBindings() {
        if (activeBindings && activeBindings.directory) return activeBindings
        try {
          const sessions = serviceOf(ctx, 'sessions')
          const modelDirs = serviceOf(ctx, 'modelDirectories')
          if (!sessions || !modelDirs || typeof modelDirs.directoryFor !== 'function') return null
          const byId = sessions.list?.getSnapshot?.()?.byId
          if (!byId || typeof byId !== 'object') return null
          const mainRow = Object.values(byId).find((row) => (row?.retainedBy?.mainView ?? 0) > 0)
          if (!mainRow?.id) return null
          const dir = modelDirs.directoryFor(mainRow.id)
          if (!dir || !dir.store) return null
          bindDirectory(dir.store)
          activeBindings = {
            directory: dir.store,
            select: (selection) => dir.select(selection),
            locked: false,
          }
          return activeBindings
        } catch {
          return null
        }
      }

      function enhanceOpenEffortRow() {
        scanTimer = null
        if (disposed || effortStore.getSnapshot().enabled !== true) return
        const bindings = resolveLiveBindings()
        if (!bindings) return
        const info = extractCurrentModelAndEfforts(bindings.directory)
        if (!info) {
          syncTriggerBadge(null)
          return
        }
        rememberRegularEffort(info)
        syncTriggerBadge(info)
        const row = findEffortMenuRow()
        if (!row || !row.parentElement) return

        ensureEffortStyles()
        const trackEfforts = trackEffortsFor(info)
        const currentIdx = sliderIndexFor(info, trackEfforts)

        const nextEl = row.nextElementSibling
        let widget = nextEl && nextEl.classList?.contains(WIDGET_CLASS) ? nextEl : null
        if (!widget) {
          row.parentElement.querySelectorAll(`.${WIDGET_CLASS}`).forEach((el) => el.remove())
          widget = buildStarfieldWidget()
          row.insertAdjacentElement('afterend', widget)

          widget.addEventListener('mousedown', (e) => { e.preventDefault(); e.stopPropagation() })
          widget.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation() })

          const parent = row.parentElement
          if (typeof MutationObserver === 'function' && parent) {
            const obs = new MutationObserver(() => {
              if (!row.isConnected) {
                widget.remove()
                obs.disconnect()
              }
            })
            obs.observe(parent, { childList: true })
          }

          const { track, knobMotion, persistentBtn } = widget._parts
          let dragState = null
          const pctFromClientX = (clientX, rect) => {
            const usable = Math.max(1, rect.width - KNOB_SIZE)
            return clamp01((clientX - rect.left - KNOB_RADIUS) / usable)
          }

          persistentBtn?.addEventListener('click', (e) => {
            e.preventDefault()
            e.stopPropagation()
            if (activeBindings?.locked) return
            const latest = extractCurrentModelAndEfforts(activeBindings.directory)
            if (!latest?.persistentEffort) return
            const key = modelKey(latest)
            const latestTrackEfforts = trackEffortsFor(latest)
            const nextEffort = resolvePersistentToggleTarget({
              currentEffort: latest.currentEffort,
              sliderEfforts: latestTrackEfforts,
              persistentEffort: latest.persistentEffort,
              previousEffort: effortBeforePersistent.get(key),
              defaultEffort: latest.defaultEffort,
            })
            if (!nextEffort || nextEffort === latest.currentEffort) return
            if (!isPersistentEffort(latest.currentEffort)) {
              effortBeforePersistent.set(key, latest.currentEffort)
            }
            const optimistic = { ...latest, currentEffort: nextEffort }
            paintWidget(
              widget,
              findValueSpan(row),
              latestTrackEfforts,
              sliderIndexFor(optimistic, latestTrackEfforts),
              undefined,
              latest.effortLabels,
              persistentPaintOptions(optimistic),
            )
            syncTriggerBadge(optimistic)
            if (typeof activeBindings?.select === 'function') {
              void activeBindings.select({
                provider: latest.provider,
                model: latest.model,
                reasoningEffort: nextEffort,
              })
            }
          })

          track.addEventListener('pointerdown', (e) => {
            if (e.button !== undefined && e.button !== 0) return
            e.preventDefault()
            e.stopPropagation()
            if (activeBindings?.locked) return
            const latest = extractCurrentModelAndEfforts(activeBindings.directory)
            if (!latest) return
            const latestTrackEfforts = trackEffortsFor(latest)
            const rect = track.getBoundingClientRect()
            const ratio = pctFromClientX(e.clientX, rect)
            const nextIdx = effortIndexFromRatio(latestTrackEfforts, ratio)
            const valueSpan = findValueSpan(row)
            dragState = {
              active: true,
              pointerId: e.pointerId,
              rect,
              info: latest,
              trackEfforts: latestTrackEfforts,
              chosenIdx: nextIdx,
              valueSpan,
              rafId: 0,
              latestClientX: e.clientX,
            }
            widget.setAttribute('data-dragging', '1')
            try { track.setPointerCapture?.(e.pointerId) } catch { /* ignore */ }
            knobMotion.style.transition = 'none'
            paintWidget(
              widget,
              valueSpan,
              latestTrackEfforts,
              nextIdx,
              ratio,
              latest.effortLabels,
              persistentPaintOptions(latest),
            )
          })

          track.addEventListener('pointermove', (e) => {
            if (!dragState || !dragState.active) return
            dragState.latestClientX = e.clientX
            if (dragState.rafId) return
            const flush = () => {
              if (!dragState || !dragState.active) return
              dragState.rafId = 0
              const ratio = pctFromClientX(dragState.latestClientX, dragState.rect)
              const nextIdx = effortIndexFromRatio(dragState.trackEfforts, ratio)
              dragState.chosenIdx = nextIdx
              paintWidget(
                widget,
                dragState.valueSpan,
                dragState.trackEfforts,
                nextIdx,
                ratio,
                dragState.info.effortLabels,
                persistentPaintOptions(dragState.info),
              )
            }
            dragState.rafId = typeof requestAnimationFrame === 'function'
              ? requestAnimationFrame(flush)
              : (flush(), 0)
          })

          const finish = () => {
            if (!dragState || !dragState.active) return
            const d = dragState
            dragState = null
            if (d.rafId && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(d.rafId)
            widget.removeAttribute('data-dragging')
            try { track.releasePointerCapture?.(d.pointerId) } catch { /* ignore */ }
            knobMotion.style.transition = 'transform 170ms cubic-bezier(0.25,1.15,0.5,1)'
            const chosenEffort = d.trackEfforts[d.chosenIdx]
            if (chosenEffort && !isPersistentEffort(chosenEffort)) {
              effortBeforePersistent.set(modelKey(d.info), chosenEffort)
            }
            const optimistic = { ...d.info, currentEffort: chosenEffort ?? d.info.currentEffort }
            paintWidget(
              widget,
              d.valueSpan,
              d.trackEfforts,
              d.chosenIdx,
              undefined,
              d.info.effortLabels,
              persistentPaintOptions(optimistic),
            )
            syncTriggerBadge(optimistic)
            if (chosenEffort && chosenEffort !== d.info.currentEffort && typeof activeBindings?.select === 'function') {
              void activeBindings.select({
                provider: d.info.provider,
                model: d.info.model,
                reasoningEffort: chosenEffort,
              })
            }
          }
          track.addEventListener('pointerup', finish)
          track.addEventListener('pointercancel', finish)
        }

        if (widget.getAttribute('data-dragging') !== '1') {
          paintWidget(
            widget,
            findValueSpan(row),
            trackEfforts,
            currentIdx,
            undefined,
            info.effortLabels,
            persistentPaintOptions(info),
          )
        }
      }

      function scheduleScan() {
        if (disposed || effortStore.getSnapshot().enabled !== true) return
        if (scanTimer !== null) clearTimeout(scanTimer)
        if (scanTimerLate !== null) clearTimeout(scanTimerLate)
        scanTimer = setTimeout(enhanceOpenEffortRow, 30)
        scanTimerLate = setTimeout(() => {
          scanTimerLate = null
          enhanceOpenEffortRow()
        }, 160)
      }

      function clearScanTimers() {
        if (scanTimer !== null) { clearTimeout(scanTimer); scanTimer = null }
        if (scanTimerLate !== null) { clearTimeout(scanTimerLate); scanTimerLate = null }
      }

      function bindDirectory(directory) {
        if (activeBindings?.directory === directory && unsubDirectory) return
        if (unsubDirectory) {
          try { unsubDirectory() } catch { /* ignore */ }
          unsubDirectory = null
        }
        if (directory && typeof directory.subscribe === 'function') {
          unsubDirectory = directory.subscribe(() => {
            if (!disposed && effortStore.getSnapshot().enabled === true) {
              scheduleScan()
            }
          })
        }
      }

      function onDocClick() {
        scheduleScan()
      }

      function createModelWrapper(Inner) {
        if (typeof React === 'undefined' || !React || typeof React.createElement !== 'function') return Inner
        const h = React.createElement
        return function TweakerooModelSelectWrapper(props) {
          if (props && props.directory && typeof props.select === 'function') {
            const directoryChanged = activeBindings?.directory !== props.directory
            bindDirectory(props.directory)
            activeBindings = { directory: props.directory, select: props.select, locked: Boolean(props.locked) }
            if (directoryChanged) scheduleScan()
          }
          return h(Inner, props)
        }
      }

      function syncTakeover() {
        if (disposed) return
        const enabled = effortStore.getSnapshot().enabled === true
        if (!enabled) {
          if (clickListenerBound && typeof document !== 'undefined') {
            document.removeEventListener('click', onDocClick, true)
            clickListenerBound = false
          }
          clearScanTimers()
          if (unsubDirectory) {
            try { unsubDirectory() } catch { /* ignore */ }
            unsubDirectory = null
          }
          if (restoreSwap) {
            const r = restoreSwap
            restoreSwap = null
            r()
          }
          activeBindings = null
          removeEffortStyles()
          return
        }
        if (!clickListenerBound && typeof document !== 'undefined') {
          document.addEventListener('click', onDocClick, true)
          clickListenerBound = true
        }
        if (!restoreSwap) {
          const entries = slots.entries('conversation.input.model') || []
          const target = entries.find((entry) => isReactComponent(entry?.component))
          if (target) {
            const originalComponent = target.component
            const wrapped = createModelWrapper(originalComponent)
            target.component = wrapped
            restoreSwap = () => {
              if (target.component === wrapped) target.component = originalComponent
            }
          }
        }
        scheduleScan()
      }

      const unsubInject = slots.inject('conversation.input.model', () => {
        syncTakeover()
        return () => {
          if (restoreSwap) {
            const r = restoreSwap
            restoreSwap = null
            r()
          }
        }
      })
      const offChanged = typeof ctx?.on === 'function'
        ? ctx.on('slots/changed', (key) => {
          if (key === 'conversation.input.model') syncTakeover()
        })
        : () => {}
      const unsubStore = effortStore.subscribe(syncTakeover)
      syncTakeover()

      return () => {
        if (disposed) return
        disposed = true
        unsubStore()
        if (typeof offChanged === 'function') offChanged()
        if (typeof unsubInject === 'function') unsubInject()
        if (clickListenerBound && typeof document !== 'undefined') {
          document.removeEventListener('click', onDocClick, true)
          clickListenerBound = false
        }
        clearScanTimers()
        if (unsubDirectory) {
          try { unsubDirectory() } catch { /* ignore */ }
          unsubDirectory = null
        }
        if (restoreSwap) {
          const r = restoreSwap
          restoreSwap = null
          r()
        }
        activeBindings = null
        removeEffortStyles()
      }
    }

    // --- src/client/features/prompts/builtin-presets.js ---
    // Built-in 24 structured prompt preset templates for dsh-tweakeroo (MIT).
    // Adapted from FeatherHunter/dsh-prompt (MIT).

    const PROMPT_PRESET_CATEGORIES = Object.freeze([
      'thinking',
      'learning',
      'engineering',
      'execution',
      'custom',
    ])

    const VALID_CATEGORIES = new Set([...PROMPT_PRESET_CATEGORIES, 'writing'])
    const VALID_INSERT_MODES = new Set(['append', 'replace'])

    // All 24 curated built-in templates from FeatherHunter/dsh-prompt (MIT License).
    const BUILTIN_PROMPT_PRESETS = Object.freeze([
      // 思考框架 (10)
      {
        id: 'builtin:fp',
        category: 'thinking',
        builtin: true,
        nameZh: '第一性原理拆解',
        nameEn: 'First Principles',
        body: [
          '请用第一性原理分析以下主题，按编号结构化输出，结论先行：',
          '1. 这个问题的基本组成单元是什么？',
          '2. 哪些是真正不可改变的真理（而非假设）？',
          '3. 如果去掉所有既有假设，问题本身还剩下什么？',
          '4. 有哪些被大多数人默认为常识、但其实可以颠覆的？',
          '5. 基于以上推演给出你的原创见解，并说明它与主流看法的差异。',
          '主题：',
        ].join('\n'),
      },
      {
        id: 'builtin:socratic',
        category: 'thinking',
        builtin: true,
        nameZh: '苏格拉底式追问',
        nameEn: 'Socratic Questioning',
        body: [
          '请用苏格拉底式追问帮助我思考，按编号结构化输出：',
          '1. 先复述我当前的观点或核心假设；',
          '2. 提出 3 个最有力的质疑；',
          '3. 找出一个我尚未考虑到的视角；',
          '4. 如果你是深思熟虑的对话者，你会问我哪几个我没想到的问题？',
          '5. 追问结束后，把整个过程浓缩成一个更精准的问题。',
          '主题：',
        ].join('\n'),
      },
      {
        id: 'builtin:deep',
        category: 'thinking',
        builtin: true,
        nameZh: '深度多维分析',
        nameEn: 'Deep Analysis',
        body: [
          '请从多个维度深度分析以下主题，按编号结构化输出，结论先行：',
          '1. 本质是什么？',
          '2. 有哪些常见的误解？',
          '3. 支持和反对的证据分别是什么？',
          '4. 这个问题的边界在哪里（什么情况下它不再成立）？',
          '5. 如果你必须做出一个判断，会是什么？',
          '6. 你最强的那个结论，弱点在哪里？',
          '主题：',
        ].join('\n'),
      },
      {
        id: 'builtin:adversarial',
        category: 'thinking',
        builtin: true,
        nameZh: '对抗式审查',
        nameEn: 'Adversarial Review',
        body: [
          '请对以下方案/结论做对抗式审查（红队角色），先给一段结论摘要，再按编号展开：',
          '1. 找出其中最强的 5 个假设，逐一论证它们可能如何失效；',
          '2. 构造最可能推翻它的 3 个反例或失败场景；',
          '3. 指出其中隐藏的认知偏差与利益相关方视角的盲区；',
          '4. 给出「如果这个方案失败，最可能的原因是什么」的排序清单；',
          '5. 最后给出：在何种条件下你才会认为它是错的——以及何种证据能让你改变立场。',
          '方案 / 结论：',
        ].join('\n'),
      },
      {
        id: 'builtin:decision',
        category: 'thinking',
        builtin: true,
        nameZh: '决策博弈分析',
        nameEn: 'Decision Analysis',
        body: [
          '你是一位冷静的决策分析师。请分析我的处境，按编号结构化输出（你的选择仅作参考，重点是分析过程）：',
          '1. 列出每个选项最坏的结果是什么；',
          '2. 每个选项最好的结果是什么；',
          '3. 最可能的结果是什么；',
          '4. 如果 10 年后回头看，我可能会后悔什么；',
          '5. 有没有哪条路是「没有回头路」的；',
          '6. 给出你本人的选择并说明理由；再指出我可能忽略的第三个选项。',
          '我的处境（选项与背景）：',
        ].join('\n'),
      },
      {
        id: 'builtin:premortem',
        category: 'thinking',
        builtin: true,
        nameZh: '事前验尸',
        nameEn: 'Pre-mortem',
        body: [
          '假设以下方案/项目已经在一年后彻底失败。请以「事后回溯」的方式写失败分析，按编号结构化输出：',
          '1. 按可能性从高到低列出 8 个失败原因；',
          '2. 对前 3 个原因，给出现在就能做的预防措施；',
          '3. 指出哪些早期信号现在就该监控；',
          '4. 最后说明：这个方案是否从一开始就有致命缺陷。',
          '方案描述：',
        ].join('\n'),
      },
      {
        id: 'builtin:feynman',
        category: 'thinking',
        builtin: true,
        nameZh: '费曼技巧',
        nameEn: 'Feynman Technique',
        body: [
          '请用费曼技巧确认我是否真正理解了以下概念，按编号结构化输出：',
          '1. 用最简单的语言、面向完全不懂的人解释这个概念（禁止术语）；',
          '2. 给出 2 个生动类比和 2 个反例；',
          '3. 指出我理解中的错误或不准确之处；',
          '4. 设计 3 个判断题检验我是否真的懂了。',
          '概念：',
          '我的理解（可选）：',
        ].join('\n'),
      },
      {
        id: 'builtin:fivewhys',
        category: 'thinking',
        builtin: true,
        nameZh: '五个为什么',
        nameEn: 'Five Whys',
        body: [
          '针对以下问题，请连续追问五个「为什么」，每层基于上一层的事实回答，最后区分根本原因与表层触发因素并给出解决方向：',
          '问题描述：',
        ].join('\n'),
      },
      {
        id: 'builtin:mece',
        category: 'thinking',
        builtin: true,
        nameZh: 'MECE 拆解',
        nameEn: 'MECE Decomposition',
        body: [
          '请用 MECE 原则拆解以下问题，按编号结构化输出：',
          '1. 给出 3~6 个相互独立（Mutually Exclusive）的分类维度；',
          '2. 每个维度下列出所有子项，确保完全穷尽（Collectively Exhaustive）；',
          '3. 指出拆解中可能的遗漏与重叠；',
          '4. 给出按重要性排序后的关键子问题清单。',
          '问题：',
        ].join('\n'),
      },
      {
        id: 'builtin:bias',
        category: 'thinking',
        builtin: true,
        nameZh: '认知偏差检查',
        nameEn: 'Cognitive Bias Check',
        body: [
          '请审查以下推理/计划/结论中的认知偏差，按编号结构化输出：',
          '1. 列出可能影响它的偏差（确认偏误、沉没成本、可得性、锚定、乐观/悲观偏差、群体思维等），并指出具体证据；',
          '2. 对每条偏差，给出「如何检验是否真的受影响」的方法；',
          '3. 给出一个反事实检验：如果结论被证明是错的，最可能因为哪条偏差？',
          '推理 / 计划 / 结论：',
        ].join('\n'),
      },
      // 学习 (3)
      {
        id: 'builtin:learnpath',
        category: 'learning',
        builtin: true,
        nameZh: '学习路线设计',
        nameEn: 'Learning Path',
        body: [
          '请为以下领域/技能设计一条从零到可实战的学习路线，按编号结构化输出：',
          '1. 按阶段拆分（入门→进阶→实战），每个阶段给出学习目标；',
          '2. 每个阶段推荐 2~3 个核心主题和练习方式；',
          '3. 指出常见的「伪学习陷阱」（只收藏不练习等）；',
          '4. 给出一个 30 天内可完成的最小闭环，以及检验掌握程度的基准。',
          '领域 / 技能：',
          '当前水平（可选）：',
          '目标（可选）：',
        ].join('\n'),
      },
      {
        id: 'builtin:concept',
        category: 'learning',
        builtin: true,
        nameZh: '概念澄清',
        nameEn: 'Concept Clarification',
        body: [
          '请帮我彻底理解以下概念，按编号结构化输出：',
          '1. 一句话定义 + 一个最小例子；',
          '2. 它与常见相近概念的本质区别（各给一个对比场景）；',
          '3. 这个概念在什么情况下不适用（边界）；',
          '4. 给出 3 个由浅入深的练习场景让我检验理解。',
          '概念：',
          '相近概念（可选，不知道可留空，AI 自行选常见相近概念对比）：',
        ].join('\n'),
      },
      {
        id: 'builtin:quiz',
        category: 'learning',
        builtin: true,
        nameZh: 'AI 反向考验',
        nameEn: 'AI Quiz',
        body: [
          '请通过出题检验我是否真正理解了以下主题/交付内容：',
          '1. 设计选择题/判断题/简答题/案例题（由浅入深）；',
          '2. 我作答后指出错误与盲区；',
          '3. 直到回答正确、知识点无盲区后再确认交付。',
          '主题 / 交付内容：',
        ].join('\n'),
      },
      // 工程 (4)
      {
        id: 'builtin:codereview',
        category: 'engineering',
        builtin: true,
        nameZh: '代码审查',
        nameEn: 'Code Review',
        body: [
          '请审查以下代码，先给总体结论，再按严重程度排序输出，每个问题附具体修改建议（含示例代码）：',
          '1. 正确性：潜在 bug、边界条件、并发/异步问题；',
          '2. 安全：注入、鉴权、敏感信息、依赖风险；',
          '3. 可维护性：命名、结构、重复、可读性；',
          '4. 性能：明显的低效点。',
          '代码过长时可分段审查，但最终汇总为一页结论。',
          '代码 / 文件 / 技术栈：',
        ].join('\n'),
      },
      {
        id: 'builtin:testdesign',
        category: 'engineering',
        builtin: true,
        nameZh: '测试用例设计',
        nameEn: 'Test Design',
        body: [
          '请为以下功能设计测试用例，按编号结构化输出：',
          '1. 正常路径用例（含输入/预期输出）；',
          '2. 边界与极端值用例；',
          '3. 异常与错误处理用例；',
          '4. 并发/重复/幂等场景（如适用）；',
          '5. 指出哪些用例最容易漏、以及对应的风险。',
          '功能描述：',
        ].join('\n'),
      },
      {
        id: 'builtin:refactor',
        category: 'engineering',
        builtin: true,
        nameZh: '重构方案',
        nameEn: 'Refactoring Plan',
        body: [
          '请为以下代码提出重构方案，按编号结构化输出：',
          '1. 指出当前结构的主要问题（职责、耦合、可测试性）；',
          '2. 给出目标结构（抽象与拆分建议，含示例）；',
          '3. 按「小步重构」顺序列出步骤，每一步可独立提交且行为不变；',
          '4. 指出哪些重构有风险、需要测试保护。',
          '代码 / 模块：',
        ].join('\n'),
      },
      {
        id: 'builtin:explain',
        category: 'engineering',
        builtin: true,
        nameZh: '解释代码',
        nameEn: 'Explain Code',
        body: [
          '请解释以下代码，按编号结构化输出：',
          '1. 这段代码做什么（一句话）；',
          '2. 逐段讲解执行流程与关键数据结构；',
          '3. 指出其中「为什么这样写」的设计取舍；',
          '4. 指出潜在问题与改进点；',
          '5. 用一句话概括它在我更大的系统里扮演的角色。',
          '代码：',
        ].join('\n'),
      },
      // 执行 (7)
      {
        id: 'builtin:blindspot',
        category: 'execution',
        builtin: true,
        nameZh: '盲区检查',
        nameEn: 'Blind Spot Pass',
        body: [
          '在我开始以下任务之前，请帮我做一次盲区检查，按编号结构化输出：',
          '1. 我可能遗漏的关键变量有哪些？',
          '2. 潜在的风险与最容易忽略的影响因素？',
          '3. 哪些点需要提前决策、哪些可以后置？',
          '4. 给我一个 3 分钟内可完成的快速检查清单。',
          '我的计划（目标 / 约束）：',
        ].join('\n'),
      },
      {
        id: 'builtin:snapshot',
        category: 'execution',
        builtin: true,
        nameZh: '零丢失快照',
        nameEn: 'Zero-loss Snapshot',
        body: [
          '请执行一次「零丢失快照」：',
          '1. 把我们从会话开始至今的关键信息，按「目的地 / 约束与偏好 / 已确认的决定 / 待决问题 / 雾区（隐约可见但还不清晰）」五类逐条列出——不压缩、不合并，宁可啰嗦不可省略；',
          '2. 每条标注出处（引用我原话）；',
          '3. 单独列一节「可疑遗漏」：凡是我提过但你觉得与主线无关、太模糊或像执行细节而没纳入的，全部摆出并写明理由；',
          '4. 列完后停下等我逐条核对，确认后再落盘。',
        ].join('\n'),
      },
      {
        id: 'builtin:kickoff',
        category: 'execution',
        builtin: true,
        nameZh: '任务启动',
        nameEn: 'Task Kickoff',
        body: [
          '在开始以下任务之前，请先确认起点并澄清细节，按编号结构化输出：',
          '1. 最终目标（要做什么）；',
          '2. 当前进度（目前想到哪一步）；',
          '3. 经验水平（新手 / 有经验 / 专家）；',
          '4. 不熟悉的地方；',
          '5. 成功的标准；',
          '6. 通过提问澄清细节（成功标准之外还有哪些约束、有哪些风险现在就该知道）。',
          '最终目标：',
          '当前进度（可选）：',
          '经验水平（新手 / 有经验 / 专家）：',
          '不熟悉的地方（可选）：',
        ].join('\n'),
      },
      {
        id: 'builtin:prototype',
        category: 'execution',
        builtin: true,
        nameZh: '原型验证',
        nameEn: 'Prototype Validate',
        body: [
          '请为以下主题/想法做原型验证，每轮输出保持克制（方向概要即可，不要太长）：',
          '1. 给出 2~4 个方向差距很大的候选方案；',
          '2. 每个方向给出最小的验证方式（怎么快速试错）；',
          '3. 由我选择和反馈，几轮后逐步收敛到满意的方向；',
          '4. 收敛后给出下一步的执行计划要点。',
          '主题 / 想法：',
        ].join('\n'),
      },
      {
        id: 'builtin:plan',
        category: 'execution',
        builtin: true,
        nameZh: '执行计划',
        nameEn: 'Execution Plan',
        body: [
          '请为以下目标制定执行计划，按编号结构化输出（时间安排是可调整的草案）：',
          '1. 明确步骤（含顺序与依赖）；',
          '2. 时间安排（每步预计时长/里程碑）；',
          '3. 所需资源和工具；',
          '4. 交付物和验收标准；',
          '5. 风险和应对方案。',
          '目标：',
          '约束（可选）：',
        ].join('\n'),
      },
      {
        id: 'builtin:deviation',
        category: 'execution',
        builtin: true,
        nameZh: '记录偏离',
        nameEn: 'Deviation Log',
        body: [
          '请担任我的过程记录员（多轮持续角色）：从现在起，在每次交互后更新一份简洁的偏离记录，按编号结构化：',
          '1. 遇到了什么新的情况？',
          '2. 为什么改变了方案？',
          '3. 做了哪些关键决定？',
          '4. 对结果有什么影响？',
          '每次只输出「新增/变更」条目，不要重复已记录内容。',
        ].join('\n'),
      },
      {
        id: 'builtin:retro',
        category: 'execution',
        builtin: true,
        nameZh: '过程复盘',
        nameEn: 'Retrospective',
        body: [
          '请帮我复盘刚刚完成的以下任务/项目，按编号结构化输出：',
          '1. 整体步骤回顾（实际 vs 计划的差异）；',
          '2. 使用的资料和工具；',
          '3. 遇到的困难；',
          '4. 解决思路与可复用经验；',
          '5. 如果重来一次，哪些地方会做得不同？',
          '任务 / 项目：',
        ].join('\n'),
      },
    ])

    // --- src/client/features/prompts/presets-engine.js ---
    // Clean-room Prompt Presets engine & circular composer toolbar button for dsh-tweakeroo (MIT).
    // Built-in 24 templates adapted from FeatherHunter/dsh-prompt (MIT).
    // - Default OFF (`enabled: false`): zero slot registrations, zero style tags, zero listeners.
    // - Registers a circular icon button in `conversation.input.left` sized identically
    //   to DSH's `+` attach button and placed right beside `+`, opening an animated frosted-glass
    //   popover picker for built-in and custom prompt presets with FLIP reorder animations.


    const TWEAKEROO_PROMPT_PRESETS_KEY = 'dsh-tweakeroo:prompt-presets'

    const PRESET_STYLE_ID = 'dsh-tweakeroo-prompt-presets-style'
    const PRESET_GLOBAL_CLEANUP_KEY = '__dshTweakerooPromptPresetsCleanup'

    function normalizeCustomPreset(raw, idx) {
      if (!raw || typeof raw !== 'object') return null
      const name = typeof raw.name === 'string' ? raw.name.trim().slice(0, 80) : ''
      const body = typeof raw.body === 'string' ? raw.body.trim().slice(0, 12000) : ''
      if (!name || !body) return null
      const id = typeof raw.id === 'string' && raw.id.trim()
        ? raw.id.trim().slice(0, 80)
        : `custom:${Date.now()}-${idx}`
      const category = VALID_CATEGORIES.has(raw.category) ? raw.category : 'custom'
      const createdAt = typeof raw.createdAt === 'number' && Number.isFinite(raw.createdAt)
        ? raw.createdAt
        : Date.now()
      return { id, name, category, body, builtin: false, createdAt }
    }

    function normalizePromptPresetsSettings(parsed) {
      const defaults = {
        enabled: false,
        showBuiltins: true,
        insertMode: 'append',
        customPresets: [],
        pinnedIds: [],
      }
      if (!parsed || typeof parsed !== 'object') return defaults
      const customPresets = Array.isArray(parsed.customPresets)
        ? parsed.customPresets.map(normalizeCustomPreset).filter(Boolean).slice(0, 200)
        : []
      const pinnedIds = Array.isArray(parsed.pinnedIds)
        ? [...new Set(parsed.pinnedIds.filter((v) => typeof v === 'string' && v.trim()).map((v) => v.trim()))].slice(0, 200)
        : []
      return {
        enabled: parsed.enabled === true,
        showBuiltins: parsed.showBuiltins !== false,
        insertMode: VALID_INSERT_MODES.has(parsed.insertMode) ? parsed.insertMode : 'append',
        customPresets,
        pinnedIds,
      }
    }

    /**
     * Parse serialized prompt-presets preferences, falling back to defaults.
     */
    function parsePromptPresetsSettings(raw) {
      if (!raw || typeof raw !== 'string') return normalizePromptPresetsSettings(null)
      try {
        return normalizePromptPresetsSettings(JSON.parse(raw))
      } catch {
        return normalizePromptPresetsSettings(null)
      }
    }

    function createPromptPresetsStore(storage, win) {
      const read = () => {
        try {
          return parsePromptPresetsSettings(storage?.getItem?.(TWEAKEROO_PROMPT_PRESETS_KEY) ?? null)
        } catch {
          return parsePromptPresetsSettings(null)
        }
      }

      let current = read()
      const listeners = new Set()

      const emit = () => {
        for (const fn of [...listeners]) {
          try { fn(current) } catch { /* isolate */ }
        }
      }

      const persist = (next) => {
        current = next
        try {
          storage?.setItem?.(TWEAKEROO_PROMPT_PRESETS_KEY, JSON.stringify(current))
        } catch { /* ignore */ }
        emit()
        return current
      }

      const update = (patch) => {
        const merged = normalizePromptPresetsSettings({ ...current, ...(patch || {}) })
        if (JSON.stringify(merged) === JSON.stringify(current)) return current
        return persist(merged)
      }

      const addPreset = ({ name, category, body }) => {
        const clean = normalizeCustomPreset({
          id: `custom:${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          name,
          category: category || 'custom',
          body,
          createdAt: Date.now(),
        }, 0)
        if (!clean) return null
        update({ customPresets: [clean, ...current.customPresets] })
        return clean
      }

      const updatePreset = (id, patch) => {
        if (!id) return false
        let changed = false
        const nextList = current.customPresets.map((item, idx) => {
          if (item.id !== id) return item
          const next = normalizeCustomPreset({ ...item, ...(patch || {}), id: item.id, createdAt: item.createdAt }, idx)
          if (!next) return item
          changed = true
          return next
        })
        if (changed) update({ customPresets: nextList })
        return changed
      }

      const deletePreset = (id) => {
        if (!id) return false
        const nextList = current.customPresets.filter((item) => item.id !== id)
        if (nextList.length === current.customPresets.length) return false
        const nextPins = current.pinnedIds.filter((pid) => pid !== id)
        update({ customPresets: nextList, pinnedIds: nextPins })
        return true
      }

      const togglePin = (id) => {
        if (!id) return false
        const has = current.pinnedIds.includes(id)
        const nextPins = has
          ? current.pinnedIds.filter((pid) => pid !== id)
          : [id, ...current.pinnedIds]
        update({ pinnedIds: nextPins })
        return !has
      }

      const onStorage = (event) => {
        if (!event || event.key === TWEAKEROO_PROMPT_PRESETS_KEY || event.key === null) {
          const next = read()
          if (JSON.stringify(next) !== JSON.stringify(current)) {
            current = next
            emit()
          }
        }
      }

      win?.addEventListener?.('storage', onStorage)

      return {
        getSnapshot: () => current,
        subscribe: (fn) => {
          listeners.add(fn)
          return () => { listeners.delete(fn) }
        },
        update,
        addPreset,
        updatePreset,
        deletePreset,
        togglePin,
        dispose: () => {
          win?.removeEventListener?.('storage', onStorage)
          listeners.clear()
        },
      }
    }

    function resolvePresetDisplayName(preset, isEn) {
      if (!preset) return ''
      if (preset.builtin) {
        return isEn ? (preset.nameEn || preset.nameZh || '') : (preset.nameZh || preset.nameEn || '')
      }
      return preset.name || ''
    }

    function buildMergedPresetList(cfg, isEn = false) {
      const custom = Array.isArray(cfg?.customPresets) ? cfg.customPresets : []
      const builtins = cfg?.showBuiltins !== false ? BUILTIN_PROMPT_PRESETS : []
      const pinSet = new Set(Array.isArray(cfg?.pinnedIds) ? cfg.pinnedIds : [])
      const combined = [...custom, ...builtins].map((item) => ({
        ...item,
        displayName: resolvePresetDisplayName(item, isEn),
        pinned: pinSet.has(item.id),
      }))
      combined.sort((a, b) => {
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1
        if (a.builtin !== b.builtin) return a.builtin ? 1 : -1
        return 0
      })
      return combined
    }

    function filterPromptPresets(items, { query = '', tab = 'all' } = {}) {
      const q = String(query || '').trim().toLowerCase()
      return items.filter((item) => {
        if (tab === 'pinned' && !item.pinned) return false
        if (tab === 'mine' && item.builtin) return false
        if (tab !== 'all' && tab !== 'pinned' && tab !== 'mine' && item.category !== tab) return false
        if (!q) return true
        const hay = `${item.displayName || ''} ${item.nameZh || ''} ${item.nameEn || ''} ${item.body || ''}`.toLowerCase()
        return hay.includes(q)
      })
    }

    function ensurePresetStyles() {
      if (typeof document === 'undefined' || !document.head) return
      if (document.getElementById(PRESET_STYLE_ID)) return
      const style = document.createElement('style')
      style.id = PRESET_STYLE_ID
      style.textContent = [
        // Keep DSH's `+` button first (-3), optional paperclip at (-2), and Prompt Presets at (-1),
        // before the permission/plan mode chips inside InputBar's `.tools` flex row.
        'div:has(> input[type="file"]):has(.dsh-tk-preset-btn) > button:first-of-type { order: -3; }',
        '.dsh-tk-preset-btn {',
        '  order: -1;',
        '  display: grid;',
        '  place-items: center;',
        '  flex: none;',
        '  width: 32px;',
        '  height: 32px;',
        '  padding: 0;',
        '  border: none;',
        '  border-radius: 999px;',
        '  corner-shape: round;',
        '  background: var(--dsw-specific-selector, rgba(128, 128, 128, 0.12));',
        '  color: var(--dsw-alias-label-primary, inherit);',
        '  cursor: pointer;',
        '  transition: background-color 140ms ease, transform 140ms cubic-bezier(0.22, 1, 0.36, 1), box-shadow 180ms ease, color 140ms ease;',
        '}',
        '@media (hover: hover) {',
        '  .dsh-tk-preset-btn:hover:not(:disabled) {',
        '    background: var(--dsw-alias-interactive-bg-hover-solid, rgba(128, 128, 128, 0.2));',
        '  }',
        '}',
        '.dsh-tk-preset-btn:active:not(:disabled) { transform: scale(0.93); }',
        '.dsh-tk-preset-btn:focus-visible { outline: none; box-shadow: 0 0 0 2px var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary, #2563eb)); }',
        '.dsh-tk-preset-btn[data-open="true"] {',
        '  background: var(--dsw-alias-interactive-bg-hover-solid, rgba(128, 128, 128, 0.22));',
        '  color: var(--dsw-alias-state-business-primary, #2563eb);',
        '  box-shadow: 0 0 0 2px color-mix(in srgb, var(--dsw-alias-state-business-primary, #2563eb) 22%, transparent);',
        '}',
        '.dsh-tk-preset-pop-list { scrollbar-width: thin; scrollbar-color: var(--dsw-alias-scrollbar-bg-l2, rgba(128,128,128,0.28)) transparent; }',
        '.dsh-tk-preset-pop-list::-webkit-scrollbar { width: 6px; }',
        '.dsh-tk-preset-pop-list::-webkit-scrollbar-thumb { background: var(--dsw-alias-scrollbar-bg-l2, rgba(128,128,128,0.28)); border-radius: 999px; }',
        '.dsh-tk-preset-row { position: relative; transition: background-color 140ms ease; will-change: transform; }',
        '.dsh-tk-preset-row:hover { background-color: var(--dsw-alias-interactive-bg-hover, rgba(128, 128, 128, 0.1)) !important; }',
        '.dsh-tk-preset-row[data-flash="1"] { background-color: color-mix(in srgb, var(--dsw-static-amber-500, #f59e0b) 14%, transparent) !important; }',
        '.dsh-tk-preset-star {',
        '  transition: background-color 130ms ease, color 160ms ease, transform 160ms cubic-bezier(0.22, 1.35, 0.36, 1);',
        '}',
        '.dsh-tk-preset-star:hover { background-color: var(--dsw-alias-interactive-bg-hover, rgba(128, 128, 128, 0.14)) !important; transform: scale(1.08); }',
        '.dsh-tk-preset-star:active { transform: scale(0.88); }',
        '@keyframes dsh-tk-star-pop {',
        '  0% { transform: scale(0.75) rotate(-14deg); }',
        '  55% { transform: scale(1.25) rotate(8deg); }',
        '  100% { transform: scale(1) rotate(0deg); }',
        '}',
        '.dsh-tk-preset-star[data-pinned="1"] svg { animation: dsh-tk-star-pop 280ms cubic-bezier(0.22, 1.35, 0.36, 1); }',
        '.dsh-tk-preset-chip { transition: background-color 130ms ease, color 130ms ease, transform 110ms ease; }',
        '.dsh-tk-preset-chip:hover { background-color: var(--dsw-alias-interactive-bg-hover, rgba(128, 128, 128, 0.12)); }',
        '.dsh-tk-preset-chip:active { transform: scale(0.96); }',
      ].join('\n')
      document.head.appendChild(style)
    }

    function removePresetStyles() {
      if (typeof document === 'undefined') return
      const el = document.getElementById(PRESET_STYLE_ID)
      if (el && el.parentNode) el.parentNode.removeChild(el)
    }

    function PresetGlyph(R) {
      const h = R.createElement
      // Clean 15x15 bookmark-lines / prompt template icon matching DSH `+` optical weight.
      return h(
        'svg',
        {
          width: 15,
          height: 15,
          viewBox: '0 0 16 16',
          fill: 'none',
          'aria-hidden': 'true',
          style: { display: 'block', flexShrink: 0 },
        },
        h('path', {
          d: 'M3.5 2.75C3.5 2.06 4.06 1.5 4.75 1.5H11.25C11.94 1.5 12.5 2.06 12.5 2.75V14.1L8 11.45L3.5 14.1V2.75Z',
          stroke: 'currentColor',
          strokeWidth: 1.55,
          strokeLinejoin: 'round',
        }),
        h('path', {
          d: 'M6 5.25H10M6 7.75H8.8',
          stroke: 'currentColor',
          strokeWidth: 1.4,
          strokeLinecap: 'round',
        }),
      )
    }

    function StarGlyph(R, filled) {
      const h = R.createElement
      return h(
        'svg',
        {
          width: 18,
          height: 18,
          viewBox: '0 0 20 20',
          fill: filled ? 'currentColor' : 'none',
          'aria-hidden': 'true',
          style: { display: 'block', flexShrink: 0 },
        },
        h('path', {
          d: 'M10 2.5L12.32 7.2L17.5 7.96L13.75 11.61L14.64 16.77L10 14.33L5.36 16.77L6.25 11.61L2.5 7.96L7.68 7.2L10 2.5Z',
          stroke: 'currentColor',
          strokeWidth: 1.55,
          strokeLinejoin: 'round',
          strokeLinecap: 'round',
        }),
      )
    }

    function applyPresetToComposer(inputActions, currentDraft, body, insertMode, savedSpan) {
      if (!inputActions || !body) return false
      const draft = typeof currentDraft === 'string' ? currentDraft : ''
      const isEmpty = draft.trim().length === 0
      if (insertMode === 'replace' || isEmpty) {
        if (typeof inputActions.setDraft === 'function') {
          inputActions.setDraft(body)
          return true
        }
      }
      if (savedSpan && typeof inputActions.insertText === 'function') {
        const prefix = draft.endsWith('\n') || draft.endsWith(' ') ? '' : '\n\n'
        try {
          if (inputActions.insertText(`${prefix}${body}`, savedSpan)) {
            return true
          }
        } catch { /* fall through to setDraft */ }
      }
      if (typeof inputActions.setDraft === 'function') {
        const sep = draft.endsWith('\n') ? '\n' : '\n\n'
        inputActions.setDraft(`${draft}${sep}${body}`)
        return true
      }
      return false
    }

    function installPromptPresetsEngine(ctx, presetsStore) {
      if (!ctx || !presetsStore) return () => {}

      if (typeof window !== 'undefined' && typeof window[PRESET_GLOBAL_CLEANUP_KEY] === 'function') {
        try { window[PRESET_GLOBAL_CLEANUP_KEY]() } catch { /* ignore */ }
        window[PRESET_GLOBAL_CLEANUP_KEY] = null
      }

      const slots = serviceOf(ctx, 'slots')
      const createPortal = typeof ReactDOM !== 'undefined' && ReactDOM && typeof ReactDOM.createPortal === 'function'
        ? ReactDOM.createPortal
        : null

      let disposed = false
      let disposeSlotReg = null

      function createToolbarPresetButton() {
        const R = React
        const h = R.createElement

        return function PromptPresetToolbarButton(props) {
          useLocaleRevision(R)
          const cfg = typeof R.useSyncExternalStore === 'function'
            ? R.useSyncExternalStore(presetsStore.subscribe, presetsStore.getSnapshot)
            : presetsStore.getSnapshot()

          const liveDraft = typeof props?.useInput === 'function'
            ? (props.useInput((s) => s?.draft ?? '') || '')
            : ''

          const triggerRef = R.useRef ? R.useRef(null) : { current: null }
          const popRef = R.useRef ? R.useRef(null) : { current: null }
          const listRef = R.useRef ? R.useRef(null) : { current: null }
          const rowElsRef = R.useRef ? R.useRef(new Map()) : { current: new Map() }
          const flipRectsRef = R.useRef ? R.useRef(null) : { current: null }
          const toggledIdRef = R.useRef ? R.useRef(null) : { current: null }
          const flashTimerRef = R.useRef ? R.useRef(null) : { current: null }
          const searchRef = R.useRef ? R.useRef(null) : { current: null }
          const savedSpanRef = R.useRef ? R.useRef(null) : { current: null }
          const closeTimerRef = R.useRef ? R.useRef(null) : { current: null }
          const rafRef = R.useRef ? R.useRef({ a: null, b: null }) : { current: { a: null, b: null } }

          const [open, setOpen] = R.useState(false)
          const [mounted, setMounted] = R.useState(false)
          const [visible, setVisible] = R.useState(false)
          const [query, setQuery] = R.useState('')
          const [activeTab, setActiveTab] = R.useState('all')
          const [editorMode, setEditorMode] = R.useState(null) // null | { id?: string, name, category, body }
          const [pos, setPos] = R.useState({ left: 16, bottom: 72, maxHeight: 420 })
          const [flashId, setFlashId] = R.useState(null)

          const isEn = t('tab.general') === 'General'

          // Sync exact pixel dimensions with DSH's sibling `+` button so both circles match across all versions/DPIs.
          const useEffectOrLayout = typeof R.useLayoutEffect === 'function' ? R.useLayoutEffect : R.useEffect
          if (typeof useEffectOrLayout === 'function') {
            useEffectOrLayout(() => {
              const btn = triggerRef.current
              if (!btn || typeof window === 'undefined' || typeof window.getComputedStyle !== 'function') return
              const parent = btn.parentElement
              if (!parent) return
              const findPlusButton = () => {
                const buttons = parent.querySelectorAll('button')
                for (const cand of buttons) {
                  if (
                    cand !== btn
                    && !cand.classList.contains('dsh-tk-preset-btn')
                    && !cand.classList.contains('dsh-tk-attach-btn')
                  ) {
                    return cand
                  }
                }
                return null
              }
              const syncSize = () => {
                const plusBtn = findPlusButton()
                if (!plusBtn) return
                const cs = window.getComputedStyle(plusBtn)
                const w = parseFloat(cs.width)
                const hPx = parseFloat(cs.height)
                if (Number.isFinite(w) && w >= 20 && w <= 64) btn.style.width = `${w}px`
                if (Number.isFinite(hPx) && hPx >= 20 && hPx <= 64) btn.style.height = `${hPx}px`
                if (cs.borderRadius) btn.style.borderRadius = cs.borderRadius
              }
              syncSize()
              const plusBtn = findPlusButton()
              let ro = null
              if (plusBtn && typeof ResizeObserver === 'function') {
                ro = new ResizeObserver(syncSize)
                ro.observe(plusBtn)
              }
              return () => { if (ro) ro.disconnect() }
            }, [cfg.enabled])
          }

          const computePosition = () => {
            if (typeof window === 'undefined') return
            const btn = triggerRef.current
            if (!btn || typeof btn.getBoundingClientRect !== 'function') return
            const rect = btn.getBoundingClientRect()
            const vw = window.innerWidth || 1024
            const vh = window.innerHeight || 768
            const popW = Math.min(388, vw - 24)
            const left = Math.max(12, Math.min(rect.left, vw - popW - 12))
            const bottom = Math.max(12, vh - rect.top + 8)
            const maxHeight = Math.max(240, Math.min(460, rect.top - 24))
            setPos({ left: Math.round(left), bottom: Math.round(bottom), width: Math.round(popW), maxHeight: Math.round(maxHeight) })
          }

          R.useEffect(() => {
            if (closeTimerRef.current) {
              clearTimeout(closeTimerRef.current)
              closeTimerRef.current = null
            }
            if (rafRef.current.a && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(rafRef.current.a)
            if (rafRef.current.b && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(rafRef.current.b)

            if (open) {
              computePosition()
              setMounted(true)
              if (typeof requestAnimationFrame === 'function') {
                rafRef.current.a = requestAnimationFrame(() => {
                  rafRef.current.b = requestAnimationFrame(() => {
                    setVisible(true)
                    try { searchRef.current?.focus?.() } catch { /* ignore */ }
                  })
                })
              } else {
                setVisible(true)
              }
            } else if (mounted) {
              setVisible(false)
              closeTimerRef.current = setTimeout(() => {
                setMounted(false)
                setEditorMode(null)
                closeTimerRef.current = null
              }, 155)
            }

            return () => {
              if (closeTimerRef.current) clearTimeout(closeTimerRef.current)
              if (rafRef.current.a && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(rafRef.current.a)
              if (rafRef.current.b && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(rafRef.current.b)
            }
          }, [open])

          R.useEffect(() => {
            if (!open || typeof document === 'undefined') return
            const onPointerDown = (event) => {
              const target = event.target
              if (triggerRef.current && triggerRef.current.contains(target)) return
              if (popRef.current && popRef.current.contains(target)) return
              setOpen(false)
            }
            const onKeyDown = (event) => {
              if (event.key === 'Escape') {
                event.preventDefault()
                event.stopPropagation()
                if (editorMode) {
                  setEditorMode(null)
                } else {
                  setOpen(false)
                }
              }
            }
            const onResize = () => computePosition()
            document.addEventListener('pointerdown', onPointerDown, true)
            document.addEventListener('keydown', onKeyDown, true)
            window.addEventListener('resize', onResize)
            return () => {
              document.removeEventListener('pointerdown', onPointerDown, true)
              document.removeEventListener('keydown', onKeyDown, true)
              window.removeEventListener('resize', onResize)
            }
          }, [open, editorMode])

          const allItems = buildMergedPresetList(cfg, isEn)
          const filteredItems = filterPromptPresets(allItems, { query, tab: activeTab })
          const orderSignature = filteredItems.map((it) => `${it.id}:${it.pinned ? 1 : 0}`).join('|')

          // FLIP animation: smoothly glide rows to their new sorted positions after pinning/unpinning.
          if (typeof useEffectOrLayout === 'function') {
            useEffectOrLayout(() => {
              const prevRects = flipRectsRef.current
              if (!prevRects || prevRects.size === 0) return
              flipRectsRef.current = null
              const toggledId = toggledIdRef.current
              toggledIdRef.current = null
              if (typeof window === 'undefined') return

              const moved = []
              for (const [id, el] of rowElsRef.current.entries()) {
                if (!el || typeof el.getBoundingClientRect !== 'function') continue
                const prevTop = prevRects.get(id)
                if (prevTop === undefined) continue
                const nextTop = el.getBoundingClientRect().top
                const dy = prevTop - nextTop
                if (Math.abs(dy) < 1) continue
                el.style.transition = 'none'
                el.style.transform = `translate3d(0, ${dy}px, 0)`
                if (id === toggledId) el.style.zIndex = '2'
                moved.push(el)
              }
              if (moved.length === 0) return

              // Force layout flush so the inverted position is painted before transitioning to 0.
              void (listRef.current || moved[0]).getBoundingClientRect()

              const play = () => {
                for (const el of moved) {
                  el.style.transition = 'transform 320ms cubic-bezier(0.22, 1, 0.36, 1), background-color 180ms ease'
                  el.style.transform = 'translate3d(0, 0, 0)'
                }
                setTimeout(() => {
                  for (const el of moved) {
                    el.style.transition = ''
                    el.style.transform = ''
                    el.style.zIndex = ''
                  }
                }, 340)
              }

              if (typeof requestAnimationFrame === 'function') {
                requestAnimationFrame(play)
              } else {
                play()
              }
            }, [orderSignature])
          }

          const handleTogglePinAnimated = (id) => {
            const snapshot = new Map()
            for (const [rowId, el] of rowElsRef.current.entries()) {
              if (el && typeof el.getBoundingClientRect === 'function') {
                snapshot.set(rowId, el.getBoundingClientRect().top)
              }
            }
            flipRectsRef.current = snapshot
            toggledIdRef.current = id
            const nowPinned = presetsStore.togglePin(id)
            if (flashTimerRef.current) clearTimeout(flashTimerRef.current)
            if (nowPinned) {
              setFlashId(id)
              flashTimerRef.current = setTimeout(() => {
                setFlashId(null)
                flashTimerRef.current = null
              }, 420)
            } else {
              setFlashId(null)
            }
          }

          if (!cfg.enabled) return null

          const tabs = [
            { id: 'all', label: t('presets.cat.all') },
            { id: 'pinned', label: t('presets.cat.pinned') },
            { id: 'mine', label: t('presets.cat.mine') },
            { id: 'thinking', label: t('presets.cat.thinking') },
            { id: 'learning', label: t('presets.cat.learning') },
            { id: 'engineering', label: t('presets.cat.engineering') },
            { id: 'execution', label: t('presets.cat.execution') },
          ]

          const handleToggleOpen = () => {
            if (!open) {
              try {
                savedSpanRef.current = props?.inputActions?.captureInsertion?.() ?? null
              } catch {
                savedSpanRef.current = null
              }
              setQuery('')
            }
            setOpen((prev) => !prev)
          }

          const handlePickPreset = (preset) => {
            applyPresetToComposer(props?.inputActions, liveDraft, preset.body, cfg.insertMode, savedSpanRef.current)
            setOpen(false)
            // Return focus to composer contenteditable right after insertion.
            if (typeof document !== 'undefined') {
              setTimeout(() => {
                const composer = triggerRef.current?.closest?.('[class*="card"], [class*="composer"], form')?.querySelector?.('[contenteditable="true"]')
                  || document.querySelector('[contenteditable="true"]')
                try { composer?.focus?.() } catch { /* ignore */ }
              }, 30)
            }
          }

          const handleSaveEditor = () => {
            if (!editorMode) return
            const name = (editorMode.name || '').trim()
            const body = (editorMode.body || '').trim()
            if (!name || !body) return
            if (editorMode.id) {
              presetsStore.updatePreset(editorMode.id, { name, category: editorMode.category || 'custom', body })
            } else {
              presetsStore.addPreset({ name, category: editorMode.category || 'custom', body })
            }
            setEditorMode(null)
          }

          const categoryLabel = (cat) => t(`presets.cat.${cat}`) || cat

          const popoverNode = mounted
            ? h(
              'div',
              {
                ref: popRef,
                role: 'dialog',
                'aria-label': t('presets.title'),
                onClick: (e) => e.stopPropagation(),
                style: {
                  position: 'fixed',
                  left: `${pos.left}px`,
                  bottom: `${pos.bottom}px`,
                  width: `${pos.width || 360}px`,
                  maxHeight: `${pos.maxHeight || 420}px`,
                  zIndex: 2147483000,
                  display: 'flex',
                  flexDirection: 'column',
                  borderRadius: 14,
                  overflow: 'hidden',
                  background: 'var(--dsw-alias-menu-group-header-fill, var(--dsw-specific-menu, var(--dsw-alias-bg-layer-2, #ffffff)))',
                  backdropFilter: 'var(--dsw-menu-backdrop-filter, blur(20px) saturate(1.4))',
                  WebkitBackdropFilter: 'var(--dsw-menu-backdrop-filter, blur(20px) saturate(1.4))',
                  border: '1px solid var(--dsw-alias-border-l2, rgba(128, 128, 128, 0.2))',
                  boxShadow: 'var(--dsw-elevation-prominent, 0 14px 36px rgba(0, 0, 0, 0.16), 0 2px 8px rgba(0, 0, 0, 0.06))',
                  color: 'var(--dsw-alias-label-primary, inherit)',
                  transformOrigin: 'bottom left',
                  opacity: visible ? 1 : 0,
                  transform: visible ? 'translate3d(0, 0, 0) scale(1)' : 'translate3d(0, 8px, 0) scale(0.95)',
                  transition: visible
                    ? 'opacity 170ms ease-out, transform 220ms cubic-bezier(0.22, 1.28, 0.36, 1)'
                    : 'opacity 135ms ease-in, transform 140ms ease-in',
                  pointerEvents: visible ? 'auto' : 'none',
                  willChange: 'transform, opacity',
                },
              },
              editorMode
                ? h(
                  'div',
                  { style: { display: 'flex', flexDirection: 'column', gap: 10, padding: 12 } },
                  h(
                    'div',
                    { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between' } },
                    h('span', { style: { fontSize: 13, fontWeight: 600 } }, editorMode.id ? t('presets.editTitle') : t('presets.newTitle')),
                    h(
                      'button',
                      {
                        type: 'button',
                        onClick: () => setEditorMode(null),
                        style: {
                          border: 'none',
                          background: 'transparent',
                          color: 'var(--dsw-alias-label-secondary, rgba(128,128,128,0.85))',
                          cursor: 'pointer',
                          fontSize: 12,
                          padding: '2px 6px',
                          borderRadius: 6,
                        },
                      },
                      t('presets.cancel'),
                    ),
                  ),
                  h('input', {
                    type: 'text',
                    value: editorMode.name,
                    placeholder: t('presets.namePlaceholder'),
                    onChange: (e) => setEditorMode((prev) => ({ ...prev, name: e.target.value })),
                    style: {
                      width: '100%',
                      boxSizing: 'border-box',
                      padding: '6px 9px',
                      borderRadius: 8,
                      fontSize: 12.5,
                      color: 'var(--dsw-alias-label-primary, inherit)',
                      backgroundColor: 'var(--dsw-alias-interactive-bg-hover, rgba(128,128,128,0.08))',
                      border: '1px solid var(--dsw-alias-border-l2, rgba(128,128,128,0.22))',
                      outline: 'none',
                    },
                  }),
                  h(
                    'div',
                    { style: { display: 'flex', flexWrap: 'wrap', gap: 4 } },
                    PROMPT_PRESET_CATEGORIES.map((cat) => {
                      const active = (editorMode.category || 'custom') === cat
                      return h(
                        'button',
                        {
                          key: cat,
                          type: 'button',
                          className: 'dsh-tk-preset-chip',
                          onClick: () => setEditorMode((prev) => ({ ...prev, category: cat })),
                          style: {
                            padding: '3px 8px',
                            borderRadius: 999,
                            border: 'none',
                            fontSize: 11,
                            fontWeight: active ? 600 : 400,
                            cursor: 'pointer',
                            backgroundColor: active
                              ? 'color-mix(in srgb, var(--dsw-alias-state-business-primary, #2563eb) 16%, transparent)'
                              : 'var(--dsw-alias-interactive-bg-hover, rgba(128,128,128,0.08))',
                            color: active
                              ? 'var(--dsw-alias-state-business-primary, #2563eb)'
                              : 'var(--dsw-alias-label-secondary, rgba(128,128,128,0.9))',
                          },
                        },
                        categoryLabel(cat),
                      )
                    }),
                  ),
                  h('textarea', {
                    value: editorMode.body,
                    placeholder: t('presets.bodyPlaceholder'),
                    rows: 5,
                    onChange: (e) => setEditorMode((prev) => ({ ...prev, body: e.target.value })),
                    style: {
                      width: '100%',
                      boxSizing: 'border-box',
                      padding: '7px 9px',
                      borderRadius: 8,
                      fontSize: 12.5,
                      lineHeight: 1.5,
                      resize: 'vertical',
                      fontFamily: 'inherit',
                      color: 'var(--dsw-alias-label-primary, inherit)',
                      backgroundColor: 'var(--dsw-alias-interactive-bg-hover, rgba(128,128,128,0.08))',
                      border: '1px solid var(--dsw-alias-border-l2, rgba(128,128,128,0.22))',
                      outline: 'none',
                    },
                  }),
                  h(
                    'div',
                    { style: { display: 'flex', justifyContent: 'flex-end', gap: 6 } },
                    h(
                      'button',
                      {
                        type: 'button',
                        onClick: () => setEditorMode(null),
                        style: {
                          padding: '5px 11px',
                          borderRadius: 8,
                          fontSize: 12,
                          border: '1px solid var(--dsw-alias-border-l2, rgba(128,128,128,0.22))',
                          background: 'transparent',
                          color: 'inherit',
                          cursor: 'pointer',
                        },
                      },
                      t('presets.cancel'),
                    ),
                    h(
                      'button',
                      {
                        type: 'button',
                        disabled: !editorMode.name.trim() || !editorMode.body.trim(),
                        onClick: handleSaveEditor,
                        style: {
                          padding: '5px 12px',
                          borderRadius: 8,
                          fontSize: 12,
                          fontWeight: 500,
                          border: 'none',
                          background: 'var(--dsw-static-deepseek-500, #2563eb)',
                          color: '#ffffff',
                          cursor: !editorMode.name.trim() || !editorMode.body.trim() ? 'not-allowed' : 'pointer',
                          opacity: !editorMode.name.trim() || !editorMode.body.trim() ? 0.5 : 1,
                        },
                      },
                      t('presets.save'),
                    ),
                  ),
                )
                : h(
                  R.Fragment || 'div',
                  null,
                  // Header search + quick new button
                  h(
                    'div',
                    {
                      style: {
                        flexShrink: 0,
                        display: 'flex',
                        alignItems: 'center',
                        gap: 6,
                        padding: '10px 10px 6px',
                      },
                    },
                    h('input', {
                      ref: searchRef,
                      type: 'text',
                      value: query,
                      placeholder: t('presets.searchPlaceholder'),
                      onChange: (e) => setQuery(e.target.value),
                      style: {
                        flex: 1,
                        minWidth: 0,
                        padding: '6px 9px',
                        borderRadius: 8,
                        fontSize: 12.5,
                        lineHeight: '18px',
                        color: 'var(--dsw-alias-label-primary, inherit)',
                        backgroundColor: 'var(--dsw-alias-interactive-bg-hover, rgba(128,128,128,0.08))',
                        border: '1px solid var(--dsw-alias-border-l2, rgba(128,128,128,0.2))',
                        outline: 'none',
                      },
                    }),
                    h(
                      'button',
                      {
                        type: 'button',
                        className: 'dsh-tk-preset-chip',
                        onClick: () => setEditorMode({ name: '', category: 'custom', body: liveDraft.trim() || '' }),
                        style: {
                          flexShrink: 0,
                          padding: '6px 9px',
                          borderRadius: 8,
                          border: 'none',
                          fontSize: 12,
                          lineHeight: '18px',
                          fontWeight: 500,
                          cursor: 'pointer',
                          backgroundColor: 'color-mix(in srgb, var(--dsw-alias-state-business-primary, #2563eb) 14%, transparent)',
                          color: 'var(--dsw-alias-state-business-primary, #2563eb)',
                        },
                      },
                      `+ ${t('presets.newBtn')}`,
                    ),
                  ),
                  // Category filter row (flexShrink: 0 + flexWrap: wrap prevents clipping under header)
                  h(
                    'div',
                    {
                      style: {
                        flexShrink: 0,
                        display: 'flex',
                        alignItems: 'center',
                        flexWrap: 'wrap',
                        gap: 4,
                        padding: '2px 10px 8px',
                        borderBottom: '1px solid var(--dsw-alias-border-l1, rgba(128,128,128,0.14))',
                      },
                    },
                    tabs.map((tab) => {
                      const active = activeTab === tab.id
                      return h(
                        'button',
                        {
                          key: tab.id,
                          type: 'button',
                          className: 'dsh-tk-preset-chip',
                          onClick: () => setActiveTab(tab.id),
                          style: {
                            flexShrink: 0,
                            padding: '4px 9px',
                            borderRadius: 999,
                            border: 'none',
                            fontSize: 11.5,
                            lineHeight: '16px',
                            fontWeight: active ? 600 : 400,
                            cursor: 'pointer',
                            backgroundColor: active
                              ? 'var(--dsw-alias-button-elevated-fill, rgba(128,128,128,0.18))'
                              : 'transparent',
                            boxShadow: active ? '0 1px 2px rgba(0,0,0,0.1)' : 'none',
                            color: active
                              ? 'var(--dsw-alias-label-primary, inherit)'
                              : 'var(--dsw-alias-label-secondary, rgba(128,128,128,0.9))',
                          },
                        },
                        tab.label,
                      )
                    }),
                  ),
                  // Presets list (minHeight: 0 ensures flex scrolling without crushing header/tabs)
                  h(
                    'div',
                    {
                      ref: listRef,
                      className: 'dsh-tk-preset-pop-list',
                      style: {
                        flex: 1,
                        minHeight: 0,
                        overflowY: 'auto',
                        padding: 6,
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 2,
                      },
                    },
                    filteredItems.length === 0
                      ? h(
                        'div',
                        {
                          style: {
                            padding: '22px 12px',
                            textAlign: 'center',
                            fontSize: 12,
                            color: 'var(--dsw-alias-label-tertiary, rgba(128,128,128,0.85))',
                          },
                        },
                        t('presets.empty'),
                      )
                      : filteredItems.map((item) =>
                        h(
                          'div',
                          {
                            key: item.id,
                            ref: (el) => {
                              if (el) rowElsRef.current.set(item.id, el)
                              else rowElsRef.current.delete(item.id)
                            },
                            className: 'dsh-tk-preset-row',
                            'data-flash': flashId === item.id ? '1' : '0',
                            role: 'button',
                            tabIndex: 0,
                            onClick: () => handlePickPreset(item),
                            onKeyDown: (e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault()
                                handlePickPreset(item)
                              }
                            },
                            style: {
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              gap: 8,
                              padding: '7px 8px 7px 10px',
                              borderRadius: 9,
                              cursor: 'pointer',
                              backgroundColor: 'transparent',
                            },
                          },
                          h(
                            'div',
                            { style: { minWidth: 0, flex: 1, display: 'flex', flexDirection: 'column', gap: 2 } },
                            h(
                              'div',
                              { style: { display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 } },
                              h(
                                'span',
                                {
                                  style: {
                                    fontSize: 12.5,
                                    fontWeight: 500,
                                    overflow: 'hidden',
                                    textOverflow: 'ellipsis',
                                    whiteSpace: 'nowrap',
                                  },
                                },
                                item.displayName,
                              ),
                              h(
                                'span',
                                {
                                  style: {
                                    flexShrink: 0,
                                    fontSize: 10.5,
                                    lineHeight: '14px',
                                    padding: '1px 5px',
                                    borderRadius: 999,
                                    backgroundColor: item.builtin
                                      ? 'var(--dsw-alias-interactive-bg-hover, rgba(128,128,128,0.1))'
                                      : 'color-mix(in srgb, var(--dsw-alias-state-business-primary, #2563eb) 14%, transparent)',
                                    color: item.builtin
                                      ? 'var(--dsw-alias-label-tertiary, rgba(128,128,128,0.85))'
                                      : 'var(--dsw-alias-state-business-primary, #2563eb)',
                                  },
                                },
                                item.builtin ? categoryLabel(item.category) : t('presets.cat.mine'),
                              ),
                            ),
                            h(
                              'div',
                              {
                                style: {
                                  fontSize: 11.5,
                                  lineHeight: '16px',
                                  color: 'var(--dsw-alias-label-tertiary, rgba(128,128,128,0.85))',
                                  overflow: 'hidden',
                                  textOverflow: 'ellipsis',
                                  whiteSpace: 'nowrap',
                                },
                              },
                              String(item.body || '').replace(/\s+/g, ' ').trim(),
                            ),
                          ),
                          h(
                            'div',
                            {
                              style: { display: 'inline-flex', alignItems: 'center', gap: 2, flexShrink: 0 },
                              onClick: (e) => e.stopPropagation(),
                            },
                            h(
                              'button',
                              {
                                type: 'button',
                                className: 'dsh-tk-preset-star',
                                'data-pinned': item.pinned ? '1' : '0',
                                'aria-label': item.pinned ? t('presets.unpin') : t('presets.pin'),
                                title: item.pinned ? t('presets.unpin') : t('presets.pin'),
                                onClick: () => handleTogglePinAnimated(item.id),
                                style: {
                                  width: 32,
                                  height: 32,
                                  display: 'grid',
                                  placeItems: 'center',
                                  border: 'none',
                                  borderRadius: 8,
                                  background: 'transparent',
                                  cursor: 'pointer',
                                  padding: 0,
                                  color: item.pinned
                                    ? 'var(--dsw-static-amber-500, #f59e0b)'
                                    : 'var(--dsw-alias-label-caption, rgba(128,128,128,0.72))',
                                },
                              },
                              StarGlyph(R, item.pinned),
                            ),
                            !item.builtin
                              ? h(
                                'button',
                                {
                                  type: 'button',
                                  className: 'dsh-tk-preset-chip',
                                  title: t('presets.editBtn'),
                                  onClick: () => setEditorMode({ id: item.id, name: item.name, category: item.category, body: item.body }),
                                  style: {
                                    width: 28,
                                    height: 28,
                                    display: 'grid',
                                    placeItems: 'center',
                                    border: 'none',
                                    borderRadius: 7,
                                    background: 'transparent',
                                    cursor: 'pointer',
                                    fontSize: 13,
                                    color: 'var(--dsw-alias-label-secondary, rgba(128,128,128,0.85))',
                                  },
                                },
                                '✎',
                              )
                              : null,
                            !item.builtin
                              ? h(
                                'button',
                                {
                                  type: 'button',
                                  className: 'dsh-tk-preset-chip',
                                  title: t('presets.deleteBtn'),
                                  onClick: () => presetsStore.deletePreset(item.id),
                                  style: {
                                    width: 28,
                                    height: 28,
                                    display: 'grid',
                                    placeItems: 'center',
                                    border: 'none',
                                    borderRadius: 7,
                                    background: 'transparent',
                                    cursor: 'pointer',
                                    fontSize: 15,
                                    color: 'var(--dsw-alias-state-error-primary, #dc2626)',
                                  },
                                },
                                '×',
                              )
                              : null,
                          ),
                        ),
                      ),
                  ),
                  // Compact footer
                  h(
                    'div',
                    {
                      style: {
                        flexShrink: 0,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 8,
                        padding: '7px 10px',
                        borderTop: '1px solid var(--dsw-alias-border-l1, rgba(128,128,128,0.14))',
                        fontSize: 11,
                        color: 'var(--dsw-alias-label-tertiary, rgba(128,128,128,0.85))',
                      },
                    },
                    h(
                      'button',
                      {
                        type: 'button',
                        className: 'dsh-tk-preset-chip',
                        onClick: () => presetsStore.update({
                          insertMode: cfg.insertMode === 'replace' ? 'append' : 'replace',
                        }),
                        style: {
                          padding: '2px 7px',
                          borderRadius: 6,
                          border: '1px solid var(--dsw-alias-border-l2, rgba(128,128,128,0.2))',
                          background: 'transparent',
                          color: 'inherit',
                          fontSize: 11,
                          cursor: 'pointer',
                        },
                      },
                      cfg.insertMode === 'replace' ? t('presets.mode.replace') : t('presets.mode.append'),
                    ),
                    h(
                      'div',
                      { style: { display: 'inline-flex', alignItems: 'center', gap: 8 } },
                      h(
                        'button',
                        {
                          type: 'button',
                          className: 'dsh-tk-preset-chip',
                          onClick: () => presetsStore.update({ showBuiltins: !cfg.showBuiltins }),
                          style: {
                            padding: '2px 7px',
                            borderRadius: 6,
                            border: 'none',
                            background: 'transparent',
                            color: 'inherit',
                            fontSize: 11,
                            cursor: 'pointer',
                          },
                        },
                        cfg.showBuiltins ? t('presets.hideBuiltins') : t('presets.showBuiltins'),
                      ),
                      h('span', null, t('presets.count', { n: filteredItems.length })),
                    ),
                  ),
                ),
            )
            : null

          const portalPop = popoverNode
            ? (createPortal && typeof document !== 'undefined' && document.body
              ? createPortal(popoverNode, document.body)
              : popoverNode)
            : null

          return h(
            R.Fragment || 'div',
            null,
            h(
              'button',
              {
                ref: triggerRef,
                type: 'button',
                className: 'dsh-tk-preset-btn',
                'data-open': open ? 'true' : 'false',
                'aria-label': t('presets.title'),
                'aria-haspopup': 'dialog',
                'aria-expanded': open,
                title: t('presets.title'),
                onMouseDown: (e) => e.preventDefault(),
                onClick: handleToggleOpen,
              },
              PresetGlyph(R),
            ),
            portalPop,
          )
        }
      }

      function installSlot() {
        if (disposeSlotReg || !slots || typeof slots.register !== 'function' || !React) return
        ensurePresetStyles()
        const Btn = createToolbarPresetButton()
        const registerNow = () => {
          try {
            return slots.register(
              {
                name: 'conversation.input.left',
                id: 'tweakeroo-prompt-presets',
                order: -10,
              },
              Btn,
            )
          } catch {
            return () => {}
          }
        }
        if (typeof slots.inject === 'function') {
          disposeSlotReg = slots.inject('conversation.input.left', registerNow)
        } else {
          disposeSlotReg = registerNow()
        }
      }

      function uninstallSlot() {
        if (disposeSlotReg) {
          const d = disposeSlotReg
          disposeSlotReg = null
          try { d() } catch { /* ignore */ }
        }
        removePresetStyles()
      }

      const sync = () => {
        if (disposed) return
        if (presetsStore.getSnapshot().enabled === true) {
          installSlot()
        } else {
          uninstallSlot()
        }
      }

      const unsubStore = presetsStore.subscribe(sync)
      sync()

      const dispose = () => {
        if (disposed) return
        disposed = true
        unsubStore()
        uninstallSlot()
        if (typeof window !== 'undefined' && window[PRESET_GLOBAL_CLEANUP_KEY] === dispose) {
          window[PRESET_GLOBAL_CLEANUP_KEY] = null
        }
      }

      if (typeof window !== 'undefined') {
        window[PRESET_GLOBAL_CLEANUP_KEY] = dispose
      }

      return dispose
    }

    // --- src/client/features/prompts/polish-engine.js ---
    // Clean-room Prompt Polish engine & original Composer UI for dsh-tweakeroo (MIT).
    // - Default OFF (`enabled: false`): zero slot registrations, zero style tags, zero listeners.
    // - Registers a native toolbar pill button in `conversation.input.right` + a floating
    //   editable preview sheet in `conversation.input.overlay` with 3-style switching, Copy,
    //   Regenerate, Apply-to-input, and one-click Undo.


    const TWEAKEROO_PROMPT_POLISH_KEY = 'dsh-tweakeroo:prompt-polish'
    const PROMPT_POLISH_API = '/plugins/tweakeroo/prompt-polish'

    const VALID_POLISH_STYLES = new Set(['concise', 'structured', 'engineering'])
    const POLISH_STYLE_EL_ID = 'dsh-tweakeroo-prompt-polish-style'
    const POLISH_GLOBAL_CLEANUP_KEY = '__dshTweakerooPromptPolishCleanup'

    const DEFAULT_PROMPT_POLISH_SETTINGS = Object.freeze({
      enabled: false,
      style: 'concise',
      provider: '',
      model: '',
      customInstruction: '',
    })

    function normalizePromptPolishSettings(parsed) {
      if (!parsed || typeof parsed !== 'object') return { ...DEFAULT_PROMPT_POLISH_SETTINGS }
      return {
        enabled: parsed.enabled === true,
        style: VALID_POLISH_STYLES.has(parsed.style) ? parsed.style : DEFAULT_PROMPT_POLISH_SETTINGS.style,
        provider: typeof parsed.provider === 'string' ? parsed.provider.trim() : '',
        model: typeof parsed.model === 'string' ? parsed.model.trim() : '',
        customInstruction: typeof parsed.customInstruction === 'string' ? parsed.customInstruction.slice(0, 800) : '',
      }
    }

    /**
     * Parse serialized prompt-polish preferences, falling back to defaults.
     */
    function parsePromptPolishSettings(raw) {
      if (typeof raw !== 'string' || raw.trim() === '') return { ...DEFAULT_PROMPT_POLISH_SETTINGS }
      try {
        return normalizePromptPolishSettings(JSON.parse(raw))
      } catch {
        return { ...DEFAULT_PROMPT_POLISH_SETTINGS }
      }
    }

    function createPromptPolishStore(storage, win) {
      let current = (() => {
        if (!storage || typeof storage.getItem !== 'function') return { ...DEFAULT_PROMPT_POLISH_SETTINGS }
        try {
          return parsePromptPolishSettings(storage.getItem(TWEAKEROO_PROMPT_POLISH_KEY))
        } catch {
          return { ...DEFAULT_PROMPT_POLISH_SETTINGS }
        }
      })()
      const listeners = new Set()
      let disposed = false

      const emit = () => {
        for (const fn of [...listeners]) {
          try { fn() } catch { /* isolate */ }
        }
      }

      function update(patch) {
        if (disposed || !patch || typeof patch !== 'object') return current
        const next = normalizePromptPolishSettings({ ...current, ...patch })
        if (JSON.stringify(next) === JSON.stringify(current)) return current
        current = next
        if (storage && typeof storage.setItem === 'function') {
          try { storage.setItem(TWEAKEROO_PROMPT_POLISH_KEY, JSON.stringify(current)) } catch { /* ignore */ }
        }
        emit()
        return current
      }

      const onStorage = (event) => {
        if (event?.key !== TWEAKEROO_PROMPT_POLISH_KEY) return
        const next = parsePromptPolishSettings(event.newValue)
        if (JSON.stringify(next) === JSON.stringify(current)) return
        current = next
        emit()
      }
      win?.addEventListener?.('storage', onStorage)

      return {
        getSnapshot: () => current,
        subscribe(fn) {
          listeners.add(fn)
          return () => { listeners.delete(fn) }
        },
        update,
        dispose() {
          disposed = true
          win?.removeEventListener?.('storage', onStorage)
          listeners.clear()
        },
      }
    }

    function injectPolishStyles() {
      if (typeof document === 'undefined' || !document.head) return
      if (document.getElementById(POLISH_STYLE_EL_ID)) return
      const style = document.createElement('style')
      style.id = POLISH_STYLE_EL_ID
      style.textContent = `
    @keyframes dsh-twk-polish-spin {
      to { transform: rotate(360deg); }
    }
    @keyframes dsh-twk-polish-shimmer {
      0% { background-position: 200% 0; }
      100% { background-position: -200% 0; }
    }
    @keyframes dsh-twk-polish-pop {
      from { opacity: 0; transform: translateY(6px) scale(0.985); }
      to { opacity: 1; transform: translateY(0) scale(1); }
    }
    .dsh-twk-polish-btn {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      height: 26px;
      padding: 0 9px;
      border-radius: 999px;
      border: 1px solid var(--dsw-alias-border-l2, rgba(128, 128, 128, 0.24));
      background: transparent;
      color: var(--dsw-alias-label-secondary, inherit);
      font-size: 12px;
      font-weight: 500;
      line-height: 1;
      cursor: pointer;
      transition: background 140ms ease, color 140ms ease, border-color 140ms ease, opacity 140ms ease;
      white-space: nowrap;
    }
    .dsh-twk-polish-btn:hover:not(:disabled) {
      background: rgba(99, 102, 241, 0.12);
      border-color: rgba(99, 102, 241, 0.45);
      color: var(--dsw-alias-label-primary, inherit);
    }
    .dsh-twk-polish-btn:disabled {
      opacity: 0.42;
      cursor: not-allowed;
    }
    .dsh-twk-polish-spinner {
      width: 12px;
      height: 12px;
      border-radius: 50%;
      border: 1.6px solid currentColor;
      border-top-color: transparent;
      animation: dsh-twk-polish-spin 0.7s linear infinite;
    }
    .dsh-twk-polish-overlay {
      position: absolute;
      bottom: calc(100% + 8px);
      left: 0;
      right: 0;
      z-index: 120;
      transform-origin: bottom center;
      animation: dsh-twk-polish-pop 160ms cubic-bezier(0.22, 1.2, 0.36, 1);
    }
    .dsh-twk-polish-sheet {
      width: 100%;
      box-sizing: border-box;
      border-radius: 12px;
      border: 1px solid rgba(99, 102, 241, 0.32);
      background: var(--dsw-alias-menu-group-header-fill, var(--dsw-alias-bg-layer-2, rgba(255, 255, 255, 0.96)));
      backdrop-filter: blur(18px);
      -webkit-backdrop-filter: blur(18px);
      box-shadow: var(--dsw-elevation-prominent, 0 8px 28px rgba(15, 23, 42, 0.16));
      overflow: hidden;
      color: var(--dsw-alias-label-primary, var(--ds-text-primary, inherit));
    }
    .dsh-twk-polish-shimmer {
      height: 12px;
      border-radius: 6px;
      background: linear-gradient(90deg, rgba(99,102,241,0.08) 25%, rgba(99,102,241,0.20) 50%, rgba(99,102,241,0.08) 75%);
      background-size: 200% 100%;
      animation: dsh-twk-polish-shimmer 1.3s ease-in-out infinite;
    }
    `
      document.head.appendChild(style)
    }

    function removePolishStyles() {
      if (typeof document === 'undefined') return
      const el = document.getElementById(POLISH_STYLE_EL_ID)
      if (el && el.parentNode) el.parentNode.removeChild(el)
    }

    function SparkleIcon(R) {
      const h = R.createElement
      return h(
        'svg',
        {
          width: 13,
          height: 13,
          viewBox: '0 0 16 16',
          fill: 'none',
          stroke: 'currentColor',
          strokeWidth: 1.5,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
          'aria-hidden': 'true',
          style: { flexShrink: 0 },
        },
        h('path', { d: 'M8 1.5L9.55 6.45L14.5 8L9.55 9.55L8 14.5L6.45 9.55L1.5 8L6.45 6.45L8 1.5Z' }),
      )
    }

    function installPromptPolishEngine(ctx, polishStore, fetchFn) {
      if (typeof window !== 'undefined' && typeof window[POLISH_GLOBAL_CLEANUP_KEY] === 'function') {
        try { window[POLISH_GLOBAL_CLEANUP_KEY]() } catch { /* ignore */ }
        window[POLISH_GLOBAL_CLEANUP_KEY] = null
      }

      const slots = serviceOf(ctx, 'slots')
      const stateBySession = new Map() // sessionKey -> { phase, style, originalDraft, polished, modelLabel, elapsedMs, error, undoDraft, copied }
      const bridgesBySession = new Map() // sessionKey -> { getDraft, setDraft }
      const abortBySession = new Map() // sessionKey -> AbortController
      const uiListeners = new Set()
      let activeSessionKey = '__default__'
      let disposed = false
      let disposeOverlayReg = null
      let disposeToolbarReg = null

      const emitUi = () => {
        for (const fn of [...uiListeners]) {
          try { fn() } catch { /* isolate */ }
        }
      }

      const getSessionState = (sessionKey) => {
        const key = sessionKey || '__default__'
        return stateBySession.get(key) || {
          phase: 'idle', // 'idle' | 'loading' | 'ready' | 'error'
          style: polishStore.getSnapshot().style || 'concise',
          originalDraft: '',
          polished: '',
          modelLabel: '',
          elapsedMs: 0,
          error: '',
          undoDraft: '',
          copied: false,
        }
      }

      const setSessionState = (sessionKey, patch) => {
        const key = sessionKey || '__default__'
        const prev = getSessionState(key)
        stateBySession.set(key, { ...prev, ...patch })
        emitUi()
      }

      const cancelInFlight = (sessionKey) => {
        const key = sessionKey || '__default__'
        const ctrl = abortBySession.get(key)
        if (ctrl) {
          abortBySession.delete(key)
          try { ctrl.abort() } catch { /* ignore */ }
        }
      }

      async function requestPolish(sessionKey, styleOverride, explicitDraft) {
        const key = sessionKey || activeSessionKey || '__default__'
        const bridge = bridgesBySession.get(key)
        const curState = getSessionState(key)
        const liveDraft = typeof explicitDraft === 'string' && explicitDraft.trim() !== ''
          ? explicitDraft.trim()
          : (bridge?.getDraft?.() ?? '').trim()
        const sourceDraft = styleOverride && curState.originalDraft && curState.phase !== 'idle'
          ? curState.originalDraft
          : liveDraft

        if (!sourceDraft) return

        cancelInFlight(key)
        const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null
        if (ctrl) abortBySession.set(key, ctrl)

        const cfg = polishStore.getSnapshot()
        const targetStyle = VALID_POLISH_STYLES.has(styleOverride) ? styleOverride : (cfg.style || 'concise')
        setSessionState(key, {
          phase: 'loading',
          style: targetStyle,
          originalDraft: sourceDraft,
          error: '',
          copied: false,
        })

        const fetcher = typeof fetchFn === 'function'
          ? fetchFn
          : (typeof fetch === 'function' ? fetch : null)

        if (!fetcher) {
          setSessionState(key, { phase: 'error', error: t('polish.errorUnavailable') })
          return
        }

        try {
          const res = await fetcher(`${apiOrigin()}${PROMPT_POLISH_API}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              sessionId: key === '__default__' ? undefined : key,
              draft: sourceDraft,
              style: targetStyle,
              provider: cfg.provider || undefined,
              model: cfg.model || undefined,
              customInstruction: cfg.customInstruction || undefined,
            }),
            ...(ctrl ? { signal: ctrl.signal } : {}),
          })
          const payload = await res.json().catch(() => null)
          if (abortBySession.get(key) === ctrl) abortBySession.delete(key)
          if (!res.ok || !payload || !payload.ok || typeof payload.polished !== 'string') {
            setSessionState(key, {
              phase: 'error',
              error: payload?.error || t('polish.errorGeneric'),
            })
            return
          }
          const modelLabel = payload.model?.model
            ? (payload.model.provider ? `${payload.model.provider}/${payload.model.model}` : payload.model.model)
            : ''
          setSessionState(key, {
            phase: 'ready',
            style: payload.style || targetStyle,
            polished: payload.polished,
            modelLabel,
            elapsedMs: Number(payload.elapsedMs) || 0,
            error: '',
            copied: false,
          })
        } catch (err) {
          if (abortBySession.get(key) === ctrl) abortBySession.delete(key)
          if (err && err.name === 'AbortError') {
            setSessionState(key, { phase: 'idle', error: '' })
            return
          }
          setSessionState(key, {
            phase: 'error',
            error: err instanceof Error ? err.message : t('polish.errorGeneric'),
          })
        }
      }

      function applyPolished(sessionKey, fallbackInputActions) {
        const key = sessionKey || '__default__'
        const st = getSessionState(key)
        const bridge = bridgesBySession.get(key)
        const setDraftFn = bridge?.setDraft || (typeof fallbackInputActions?.setDraft === 'function' ? (next) => fallbackInputActions.setDraft(next) : null)
        if (!st.polished || !setDraftFn) return
        const before = bridge?.getDraft?.() || st.originalDraft
        setDraftFn(st.polished)
        setSessionState(key, {
          phase: 'idle',
          undoDraft: before,
          copied: false,
        })
      }

      function undoPolished(sessionKey, fallbackInputActions) {
        const key = sessionKey || '__default__'
        const st = getSessionState(key)
        const bridge = bridgesBySession.get(key)
        const setDraftFn = bridge?.setDraft || (typeof fallbackInputActions?.setDraft === 'function' ? (next) => fallbackInputActions.setDraft(next) : null)
        if (!st.undoDraft || !setDraftFn) return
        setDraftFn(st.undoDraft)
        setSessionState(key, { undoDraft: '' })
      }

      function closeSheet(sessionKey) {
        const key = sessionKey || '__default__'
        cancelInFlight(key)
        setSessionState(key, { phase: 'idle', error: '', copied: false })
      }

      async function copyPolished(sessionKey) {
        const key = sessionKey || '__default__'
        const st = getSessionState(key)
        if (!st.polished) return
        try {
          await navigator?.clipboard?.writeText?.(st.polished)
          setSessionState(key, { copied: true })
          setTimeout(() => {
            if (!disposed) setSessionState(key, { copied: false })
          }, 1500)
        } catch { /* ignore */ }
      }

      function createToolbarButtonComponent() {
        const R = React
        const h = R.createElement
        return function TweakerooPromptPolishToolbarButton(props) {
          useLocaleRevision(R)
          const sessionKey = props?.sessionId || activeSessionKey || '__default__'
          const liveDraft = typeof props?.useInput === 'function'
            ? (props.useInput((s) => s?.draft ?? '') || '')
            : (bridgesBySession.get(sessionKey)?.getDraft?.() || '')

          const [, setRev] = R.useState ? R.useState(0) : [0, () => {}]
          if (typeof R.useEffect === 'function') {
            R.useEffect(() => {
              const bump = () => setRev((n) => n + 1)
              uiListeners.add(bump)
              return () => { uiListeners.delete(bump) }
            }, [])
          }

          const draftRef = R.useRef ? R.useRef(liveDraft) : { current: liveDraft }
          const prevDraftRef = R.useRef ? R.useRef(liveDraft) : { current: liveDraft }
          draftRef.current = liveDraft
          activeSessionKey = sessionKey

          if (props?.inputActions && typeof props.inputActions.setDraft === 'function') {
            bridgesBySession.set(sessionKey, {
              getDraft: () => draftRef.current || '',
              setDraft: (next) => props.inputActions.setDraft(next),
            })
          } else if (typeof props?.useInput === 'function') {
            const existing = bridgesBySession.get(sessionKey)
            bridgesBySession.set(sessionKey, {
              getDraft: () => draftRef.current || '',
              setDraft: existing?.setDraft || null,
            })
          }

          // Clear undo chip once user submits or clears the composer draft.
          if (typeof R.useEffect === 'function') {
            R.useEffect(() => {
              const hasNow = liveDraft.trim().length > 0
              const prevNonEmpty = (prevDraftRef.current || '').trim() !== ''
              prevDraftRef.current = liveDraft
              const cur = getSessionState(sessionKey)
              if (cur.undoDraft && prevNonEmpty && !hasNow) {
                setSessionState(sessionKey, { undoDraft: '' })
              }
            }, [sessionKey, liveDraft])
          }

          if (polishStore.getSnapshot().enabled !== true) return null
          const st = getSessionState(sessionKey)
          const hasDraft = liveDraft.trim().length > 0
          const isLoading = st.phase === 'loading'

          return h(
            'span',
            { style: { display: 'inline-flex', alignItems: 'center', gap: 4 } },
            st.undoDraft
              ? h(
                'button',
                {
                  type: 'button',
                  className: 'dsh-twk-polish-btn',
                  title: t('polish.undoTooltip'),
                  onMouseDown: (e) => { e.preventDefault() },
                  onClick: (e) => {
                    e.preventDefault()
                    e.stopPropagation()
                    undoPolished(sessionKey, props?.inputActions)
                  },
                },
                t('polish.undo'),
              )
              : null,
            h(
              'button',
              {
                type: 'button',
                className: 'dsh-twk-polish-btn',
                disabled: !isLoading && !hasDraft,
                title: t('polish.btnTooltip'),
                onMouseDown: (e) => { e.preventDefault() },
                onClick: (e) => {
                  e.preventDefault()
                  e.stopPropagation()
                  if (isLoading) cancelInFlight(sessionKey)
                  else void requestPolish(sessionKey, undefined, liveDraft)
                },
              },
              isLoading
                ? h('span', { className: 'dsh-twk-polish-spinner' })
                : SparkleIcon(R),
              h('span', null, isLoading ? t('polish.loadingShort') : t('polish.btnLabel')),
            ),
          )
        }
      }

      function renderPolishSheet(R, sessionKey, st, inputActions) {
        if (!R || typeof R.createElement !== 'function' || st.phase === 'idle') return null
        const h = R.createElement
        const styles = [
          { id: 'concise', label: t('polish.style.concise') },
          { id: 'structured', label: t('polish.style.structured') },
          { id: 'engineering', label: t('polish.style.engineering') },
        ]
        const latencyStr = st.elapsedMs > 0 ? `${(st.elapsedMs / 1000).toFixed(1)}s` : ''
        const metaLabel = [st.modelLabel, latencyStr].filter(Boolean).join(' · ')

        return h(
          'div',
          {
            className: 'dsh-twk-polish-sheet',
            'data-dsh-tweakeroo-polish-sheet': '1',
          },
          // Top accent strip
          h('div', {
            style: {
              height: 2,
              background: 'linear-gradient(90deg, #3b82f6, #6366f1, #06b6d4)',
            },
          }),
          // Header bar
          h(
            'div',
            {
              style: {
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
                padding: '8px 12px',
                borderBottom: '1px solid var(--dsw-alias-border-l2, rgba(128,128,128,0.16))',
                flexWrap: 'wrap',
              },
            },
            h(
              'div',
              { style: { display: 'inline-flex', alignItems: 'center', gap: 8 } },
              h(
                'span',
                {
                  style: {
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 5,
                    fontSize: 12.5,
                    fontWeight: 600,
                    color: '#6366f1',
                  },
                },
                SparkleIcon(R),
                t('polish.sheetTitle'),
              ),
              // 3-mode quick switcher
              h(
                'div',
                {
                  style: {
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 2,
                    padding: 2,
                    borderRadius: 7,
                    background: 'rgba(128,128,128,0.10)',
                  },
                },
                styles.map((item) => {
                  const active = st.style === item.id
                  return h(
                    'button',
                    {
                      key: item.id,
                      type: 'button',
                      disabled: st.phase === 'loading',
                      onClick: () => {
                        if (st.style !== item.id) void requestPolish(sessionKey, item.id)
                      },
                      style: {
                        padding: '2px 8px',
                        borderRadius: 5,
                        border: 'none',
                        fontSize: 11.5,
                        fontWeight: active ? 600 : 400,
                        cursor: st.phase === 'loading' ? 'wait' : 'pointer',
                        background: active ? 'var(--dsw-alias-button-elevated-fill, var(--dsw-alias-bg-layer-3, #ffffff))' : 'transparent',
                        color: active ? 'var(--dsw-alias-label-primary, inherit)' : 'var(--dsw-alias-label-secondary, rgba(128,128,128,0.9))',
                        boxShadow: active ? '0 1px 2px rgba(0,0,0,0.08)' : 'none',
                      },
                    },
                    item.label,
                  )
                }),
              ),
            ),
            h(
              'div',
              { style: { display: 'inline-flex', alignItems: 'center', gap: 8 } },
              metaLabel
                ? h('span', { style: { fontSize: 11, opacity: 0.65 } }, metaLabel)
                : null,
              h(
                'button',
                {
                  type: 'button',
                  'aria-label': t('polish.close'),
                  onClick: () => closeSheet(sessionKey),
                  style: {
                    width: 22,
                    height: 22,
                    borderRadius: 6,
                    border: 'none',
                    background: 'transparent',
                    color: 'inherit',
                    opacity: 0.65,
                    cursor: 'pointer',
                    fontSize: 15,
                    lineHeight: 1,
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  },
                },
                '×',
              ),
            ),
          ),
          // Content area
          st.phase === 'loading'
            ? h(
              'div',
              { style: { padding: '14px 12px', display: 'flex', flexDirection: 'column', gap: 8 } },
              h('div', { className: 'dsh-twk-polish-shimmer', style: { width: '92%' } }),
              h('div', { className: 'dsh-twk-polish-shimmer', style: { width: '76%' } }),
              h(
                'div',
                { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 4 } },
                h('span', { style: { fontSize: 12, opacity: 0.72 } }, t('polish.loading')),
                h(
                  'button',
                  {
                    type: 'button',
                    onClick: () => closeSheet(sessionKey),
                    style: {
                      padding: '3px 10px',
                      borderRadius: 6,
                      border: '1px solid var(--dsw-alias-border-l2, rgba(128,128,128,0.28))',
                      background: 'transparent',
                      color: 'inherit',
                      fontSize: 12,
                      cursor: 'pointer',
                    },
                  },
                  t('polish.cancel'),
                ),
              ),
            )
            : (st.phase === 'error'
              ? h(
                'div',
                {
                  style: {
                    padding: '10px 12px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 10,
                    fontSize: 12,
                    color: '#dc2626',
                  },
                },
                h('span', { style: { flex: 1, wordBreak: 'break-word' } }, st.error || t('polish.errorGeneric')),
                h(
                  'button',
                  {
                    type: 'button',
                    onClick: () => void requestPolish(sessionKey, st.style),
                    style: {
                      padding: '4px 10px',
                      borderRadius: 6,
                      border: '1px solid rgba(220,38,38,0.35)',
                      background: 'transparent',
                      color: '#dc2626',
                      fontSize: 12,
                      cursor: 'pointer',
                      flexShrink: 0,
                    },
                  },
                  t('polish.retry'),
                ),
              )
              : h(
                'div',
                { style: { display: 'flex', flexDirection: 'column' } },
                h('textarea', {
                  value: st.polished,
                  rows: Math.min(9, Math.max(3, st.polished.split('\n').length + 1)),
                  onChange: (e) => setSessionState(sessionKey, { polished: e.target.value }),
                  style: {
                    width: '100%',
                    boxSizing: 'border-box',
                    padding: '10px 12px',
                    border: 'none',
                    outline: 'none',
                    resize: 'vertical',
                    background: 'transparent',
                    color: 'inherit',
                    fontFamily: 'inherit',
                    fontSize: 13,
                    lineHeight: 1.55,
                  },
                }),
                // Footer actions
                h(
                  'div',
                  {
                    style: {
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 8,
                      padding: '8px 12px',
                      borderTop: '1px solid var(--dsw-alias-border-l2, rgba(128,128,128,0.14))',
                      background: 'rgba(128,128,128,0.04)',
                    },
                  },
                  h(
                    'div',
                    { style: { display: 'inline-flex', alignItems: 'center', gap: 6 } },
                    h(
                      'button',
                      {
                        type: 'button',
                        onClick: () => void requestPolish(sessionKey, st.style),
                        style: {
                          padding: '4px 10px',
                          borderRadius: 7,
                          border: '1px solid var(--dsw-alias-border-l2, rgba(128,128,128,0.26))',
                          background: 'transparent',
                          color: 'inherit',
                          fontSize: 12,
                          cursor: 'pointer',
                        },
                      },
                      t('polish.regenerate'),
                    ),
                    h(
                      'button',
                      {
                        type: 'button',
                        onClick: () => void copyPolished(sessionKey),
                        style: {
                          padding: '4px 10px',
                          borderRadius: 7,
                          border: '1px solid var(--dsw-alias-border-l2, rgba(128,128,128,0.26))',
                          background: 'transparent',
                          color: 'inherit',
                          fontSize: 12,
                          cursor: 'pointer',
                        },
                      },
                      st.copied ? t('polish.copied') : t('polish.copy'),
                    ),
                    h(
                      'span',
                      { style: { fontSize: 11, opacity: 0.6, marginLeft: 4 } },
                      `${st.originalDraft.length} → ${st.polished.length}`,
                    ),
                  ),
                  h(
                    'button',
                    {
                      type: 'button',
                      onClick: () => applyPolished(sessionKey, inputActions),
                      style: {
                        padding: '5px 13px',
                        borderRadius: 7,
                        border: 'none',
                        background: 'linear-gradient(135deg, #3b82f6, #6366f1)',
                        color: '#ffffff',
                        fontSize: 12,
                        fontWeight: 600,
                        cursor: 'pointer',
                      },
                    },
                    t('polish.apply'),
                  ),
                ),
              )),
        )
      }

      function createOverlaySheetComponent() {
        const R = React
        const h = R.createElement
        return function TweakerooPromptPolishOverlay(props) {
          useLocaleRevision(R)
          const sessionKey = props?.sessionId || activeSessionKey || '__default__'
          const [, setRev] = R.useState ? R.useState(0) : [0, () => {}]
          if (typeof R.useEffect === 'function') {
            R.useEffect(() => {
              const bump = () => setRev((n) => n + 1)
              uiListeners.add(bump)
              return () => { uiListeners.delete(bump) }
            }, [])
          }

          if (polishStore.getSnapshot().enabled !== true) return null
          const st = getSessionState(sessionKey)

          if (typeof R.useEffect === 'function') {
            R.useEffect(() => {
              if (st.phase === 'idle' || typeof document === 'undefined') return
              const onKeyDown = (event) => {
                if (event.key === 'Escape') {
                  event.preventDefault()
                  event.stopPropagation()
                  closeSheet(sessionKey)
                }
              }
              document.addEventListener('keydown', onKeyDown, true)
              return () => { document.removeEventListener('keydown', onKeyDown, true) }
            }, [sessionKey, st.phase])
          }

          if (st.phase === 'idle') return null
          return h(
            'div',
            { className: 'dsh-twk-polish-overlay' },
            renderPolishSheet(R, sessionKey, st, props?.inputActions),
          )
        }
      }

      function installOverlaySheet() {
        if (disposeOverlayReg || !slots || typeof slots.register !== 'function' || !React) return
        const Overlay = createOverlaySheetComponent()
        const registerNow = () => {
          try {
            return slots.register(
              {
                name: 'conversation.input.overlay',
                id: 'tweakeroo-prompt-polish-sheet',
                order: 20,
              },
              Overlay,
            )
          } catch {
            return () => {}
          }
        }
        if (typeof slots.inject === 'function') {
          disposeOverlayReg = slots.inject('conversation.input.overlay', registerNow)
        } else {
          disposeOverlayReg = registerNow()
        }
      }

      function uninstallOverlaySheet() {
        if (disposeOverlayReg) {
          const d = disposeOverlayReg
          disposeOverlayReg = null
          try { d() } catch { /* ignore */ }
        }
      }

      function installToolbarButton() {
        if (disposeToolbarReg || !slots || typeof slots.register !== 'function' || !React) return
        const Btn = createToolbarButtonComponent()
        const registerNow = () => {
          try {
            return slots.register(
              {
                name: 'conversation.input.right',
                id: 'tweakeroo-prompt-polish',
                order: 20,
              },
              Btn,
            )
          } catch {
            return () => {}
          }
        }
        if (typeof slots.inject === 'function') {
          disposeToolbarReg = slots.inject('conversation.input.right', registerNow)
        } else {
          disposeToolbarReg = registerNow()
        }
      }

      function uninstallToolbarButton() {
        if (disposeToolbarReg) {
          const d = disposeToolbarReg
          disposeToolbarReg = null
          try { d() } catch { /* ignore */ }
        }
      }

      function syncActive() {
        if (disposed) return
        const cfg = polishStore.getSnapshot()
        if (cfg.enabled) {
          injectPolishStyles()
          installOverlaySheet()
          installToolbarButton()
        } else {
          uninstallToolbarButton()
          uninstallOverlaySheet()
          for (const k of [...abortBySession.keys()]) cancelInFlight(k)
          stateBySession.clear()
          removePolishStyles()
        }
      }

      const unsubStore = polishStore.subscribe(syncActive)
      syncActive()

      const disposeAll = () => {
        if (disposed) return
        disposed = true
        unsubStore()
        uninstallToolbarButton()
        uninstallOverlaySheet()
        for (const k of [...abortBySession.keys()]) cancelInFlight(k)
        stateBySession.clear()
        bridgesBySession.clear()
        uiListeners.clear()
        removePolishStyles()
        if (typeof window !== 'undefined' && window[POLISH_GLOBAL_CLEANUP_KEY] === disposeAll) {
          window[POLISH_GLOBAL_CLEANUP_KEY] = null
        }
      }

      if (typeof window !== 'undefined') {
        window[POLISH_GLOBAL_CLEANUP_KEY] = disposeAll
      }

      return disposeAll
    }

    // --- src/client/features/prompts/followup-suggestions.js ---
    // Follow-up suggestions for the newest closed Turn in the native Turn-tail slot.




    const FOLLOWUP_SUGGESTIONS_API = '/plugins/tweakeroo/followup-suggestions'
    const FOLLOWUP_SUGGESTIONS_DEFAULTS = Object.freeze({ followupSuggestions: false, followupCount: 3 })
    const FOLLOWUP_CACHE_LIMIT = 40
    const FOLLOWUP_CACHE = new Map()
    const FOLLOWUP_IN_FLIGHT = new Map()

    function normalizeFollowupCount(value) {
      const count = Number(value)
      return Number.isFinite(count) ? Math.max(1, Math.min(3, Math.trunc(count))) : FOLLOWUP_SUGGESTIONS_DEFAULTS.followupCount
    }

    function isLatestClosedTurn(turnRecord, timeline) {
      const turn = turnRecord?.turn
      const order = timeline?.turnOrder
      return turnRecord?.status === 'closed'
        && Number.isInteger(turn)
        && Array.isArray(order)
        && order.length > 0
        && order[order.length - 1] === turn
    }

    function followupRequestKey(sessionId, turn, seq) {
      return `${String(sessionId ?? '')}|${String(turn ?? '')}|${String(seq ?? '')}`
    }

    function mergeSuggestionIntoDraft(draft, suggestion) {
      const current = typeof draft === 'string' ? draft : ''
      const next = typeof suggestion === 'string' ? suggestion.trim() : ''
      if (!next) return current
      if (!current) return next
      return `${current}${/\s$/.test(current) ? '' : '\n'}${next}`
    }

    function createFollowupRequest({ sessionId, turn, seq, count, refresh = false }) {
      if (!sessionId || !Number.isInteger(turn) || !Number.isFinite(seq)) return null
      return { sessionId, turn, seq, count: normalizeFollowupCount(count), refresh: refresh === true }
    }

    function readSettings(store) {
      try {
        const value = store?.get?.() ?? store?.getSnapshot?.() ?? {}
        return { enabled: value?.followupSuggestions === true }
      } catch {
        return { enabled: false }
      }
    }

    function cacheGet(key) {
      const value = FOLLOWUP_CACHE.get(key)
      if (!value) return undefined
      FOLLOWUP_CACHE.delete(key)
      FOLLOWUP_CACHE.set(key, value)
      return value
    }

    function cacheSet(key, result) {
      if (!result.items.length) return
      FOLLOWUP_CACHE.delete(key)
      FOLLOWUP_CACHE.set(key, { items: result.items, reused: true })
      while (FOLLOWUP_CACHE.size > FOLLOWUP_CACHE_LIMIT) FOLLOWUP_CACHE.delete(FOLLOWUP_CACHE.keys().next().value)
    }

    function dedupeItems(items, count) {
      const seen = new Set()
      return items.flatMap((item) => {
        if (typeof item !== 'string') return []
        const text = item.trim()
        const normalized = text.toLocaleLowerCase()
        if (!text || seen.has(normalized)) return []
        seen.add(normalized)
        return [text]
      }).slice(0, count)
    }

    function followupUsageLabel(usage, reused) {
      if (reused) return ''
      if (!Number.isSafeInteger(usage?.read) || !Number.isSafeInteger(usage?.total)) return t('followups.unknown')
      const ratio = usage.total ? ` · ${(100 * usage.read / usage.total).toFixed(1)}%` : ''
      return `${t('followups.hit')} ${usage.read.toLocaleString()} / ${usage.total.toLocaleString()} tokens${ratio}`
    }

    function suggestionCacheKey(request) {
      return JSON.stringify([request.sessionId, request.turn, request.seq, request.count, request.options])
    }

    function suggestionFailure(reason, request, status) {
      const en = t('demo.locale') === 'en'
      const detail = String(reason || '').trim()
      const contextErrors = {
        'Invalid turn coordinates': '轮次或事件序号无效',
        'Closing event not found': '未读取到本轮结尾事件',
        'Turn ended without a closing reply': '本轮没有可用的结尾回复（turn/end）',
        'Closing reply interrupted': '本轮回复已中断',
        'No assistant message in session context': '会话上下文中没有助手消息',
        'Closing reply differs from latest assistant message': '本轮结尾回复与上下文中最后一条助手消息的 ID 不一致',
        'New user message after closing reply': '本轮回复后已有新的用户消息',
        'Closing reply contains no text': '本轮助手回复没有可提取的正文',
      }
      const known = {
        'No valid suggestions': en ? 'No valid suggestions in the model output' : '模型输出中没有可解析的追问建议',
        'Empty model response': en ? 'Model returned no text' : '模型没有返回正文',
        'Tool calls are disabled for follow-ups': en ? 'Model requested a tool instead of suggestions' : '模型请求调用工具，追问建议不支持工具调用',
        'Session unavailable': en ? 'Session unavailable' : '无法读取当前会话',
        'Session prefix unavailable': en ? 'Session prefix unavailable' : '无法获取会话前缀',
        'No configured model': en ? 'No configured model' : '未找到可用的追问模型',
        'Too many requests': en ? 'Too many concurrent requests' : '同时生成追问的请求过多',
      }
      let message = Object.hasOwn(known, detail) ? known[detail] : detail
      if (Object.hasOwn(contextErrors, detail) || /^(Expected assistant\/message, received |Closing reply belongs to turn )/.test(detail)) {
        const cause = en ? detail : contextErrors[detail] ?? detail.replace('Expected assistant/message, received ', '预期助手回复，实际事件为 ').replace('Closing reply belongs to turn ', '结尾回复实际所属轮次：')
        message = `${cause} (turn=${request.turn}, seq=${request.seq})`
      } else if (/^max-tokens: \d+$/.test(detail)) {
        message = `${en ? 'Output limit reached' : '已达到输出上限'} (${detail})`
      } else if (/^The operation was aborted due to timeout\.?$/i.test(detail)) {
        const seconds = request.options.timeoutMs / 1000
        message = en ? `Request timed out after ${seconds}s` : `请求超时（${seconds} 秒）`
      }
      // Provider diagnostics may include a credential or a signed request URL.
      message = message.replace(/\bBearer\s+\S+|\bsk-[\w-]{8,}/gi, '[redacted]')
        .replace(/(\b(?:api[-_]?key|access_token|token|secret|password|authorization)\b["']?\s*[:=]\s*["']?)[^\s&"',}]+/gi, '$1[redacted]')
        .replace(/\s+/g, ' ').slice(0, 500)
      const prefix = en ? 'Follow-up failed' : '追问生成失败'
      return { error: `${prefix}${status ? ` (HTTP ${status})` : ''}: ${message}` }
    }

    async function requestSuggestions(fetcher, request, signal) {
      const key = suggestionCacheKey(request)
      const flightKey = request.refresh ? `${key}|refresh` : key
      if (!request.refresh) {
        const cached = cacheGet(key)
        if (cached) return cached
      }
      try {
        return await shareSuggestion(FOLLOWUP_IN_FLIGHT, flightKey, signal, async sharedSignal => {
          const response = await fetcher(`${apiOrigin()}${FOLLOWUP_SUGGESTIONS_API}`, {
            method: 'POST',
            signal: sharedSignal,
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(request),
          })
          const en = t('demo.locale') === 'en'
          let payload
          try { payload = await response.json() } catch (error) {
            const detail = error?.name === 'SyntaxError' ? (en ? 'Invalid JSON response' : '接口未返回有效 JSON') : error.message
            return suggestionFailure(detail, request, response.status)
          }
          sharedSignal.throwIfAborted()
          if (!response.ok || payload?.ok !== true || !Array.isArray(payload.items)) {
            const reason = payload?.error?.message || (typeof payload?.error === 'string' && payload.error) || payload?.message
            return suggestionFailure(reason || (en ? 'Invalid suggestion response' : '追问接口响应结构异常'), request, response.status)
          }
          const items = dedupeItems(payload.items, request.count)
          if (!items.length) return suggestionFailure(`${en ? 'No usable suggestions in response' : '接口未返回有效建议'} (items=${payload.items.length}, turn=${request.turn}, seq=${request.seq})`, request)
          const result = { items, usage: payload.usage, reused: payload.reused === true }
          cacheSet(key, result)
          return result
        })
      } catch (error) { return suggestionFailure(error?.message || String(error), request) }
    }

    function localeStrings() {
      return t('demo.locale') === 'en'
        ? { label: 'Suggested', refresh: 'Refresh suggestions', loading: 'Loading suggestions…' }
        : { label: '追问建议', refresh: '刷新建议', loading: '正在生成建议…' }
    }

    // DSH puts a 16px flex gap between turn-tail entries. Offset only our own
    // adjacent edges, leaving the host, the meter and other slot items untouched.
    function compactSuggestionEdges(row) {
      const parent = row?.parentElement
      if (!parent?.matches('[data-turn-tail]')) return
      const gap = parseFloat(row.ownerDocument.defaultView.getComputedStyle(parent).rowGap)
      if (!(gap > 6)) return
      const offset = `${-Math.min(10, gap - 6)}px`
      row.style.marginBlockStart = row.previousElementSibling ? offset : ''
      row.style.marginBlockEnd = row.nextElementSibling ? offset : ''
    }

    function handleFollowupKey(event, editor, ghost, actions, text, dismiss) {
      if (event.defaultPrevented || event.target !== editor || event.isComposing || event.keyCode === 229 ||
          event.shiftKey || event.altKey || event.ctrlKey || event.metaKey || !['Tab', 'Escape'].includes(event.key) ||
          !ghost.isConnected || editor.hasAttribute('data-composer-composing') || editor.getAttribute('aria-disabled') === 'true' ||
          editor.getAttribute('contenteditable') !== 'true' || editor.textContent?.replace(/[\u200b\ufeff]/g, '') ||
          ghost.checkVisibility?.({ visibilityProperty: true, opacityProperty: true }) === false) return
      if (event.key === 'Tab') {
        if (!actions?.captureInsertion || !actions.insertText?.(text, actions.captureInsertion())) return
      }
      event.preventDefault()
      event.stopPropagation()
      dismiss()
    }

    function installFollowupSuggestions(ctx, settingsStore, fetchFn, R = React) {
      const slots = serviceOf(ctx, 'slots')
      if (!slots || typeof slots.register !== 'function' || !R?.createElement || !settingsStore) return () => {}

      let disposed = false
      let disposeRegistration = null
      const fetcher = fetchFn || globalThis.fetch
      const dismissed = new Set()
      const mounted = new Set()
      function cancelRows() {
        for (const controller of mounted) controller.abort()
        mounted.clear()
      }

      function FollowupTail(props) {
        useLocaleRevision(R)
        const settingsSnapshot = typeof R.useSyncExternalStore === 'function'
          ? R.useSyncExternalStore(
            (notify) => typeof settingsStore.subscribe === 'function' ? settingsStore.subscribe(notify) : () => {},
            () => settingsStore.getSnapshot?.() ?? settingsStore.get?.() ?? {},
          )
          : (settingsStore.getSnapshot?.() ?? settingsStore.get?.() ?? {})
        const chatLatest = typeof props?.useChat === 'function'
          ? props.useChat((snapshot) => isLatestClosedTurn(props.turn, snapshot?.timeline)) === true
          : false
        const inline = settingsSnapshot?.followupPosition === 'input'
        const settings = {
          enabled: settingsSnapshot?.followupSuggestions === true,
          count: inline ? 1 : normalizeFollowupCount(settingsSnapshot?.followupCount),
        }
        const turn = props?.turn?.turn
        const seq = props?.seq
        const sessionId = props?.sessionId
        const request = createFollowupRequest({ sessionId, turn, seq, count: settings.count })
        const active = settings.enabled && chatLatest && request !== null
        if (!active || typeof props.useInput !== 'function') return null
        request.options = followupOptions(settingsSnapshot.suggestionOptions)
        // Changing several preferences must not launch a series of paid requests for an
        // already visible turn. Refresh uses the latest settings, as does the next turn.
        const key = followupRequestKey(sessionId, turn, seq)
        if (dismissed.has(key)) return null
        return R.createElement(SuggestionRow, { key, cacheKey: key, request, inline, inputActions: props.inputActions, useInput: props.useInput })
      }

      // Register only while a suggestion exists. The native placeholder owns layout,
      // and falls back to the ordinary prompt on dismissal or when the turn changes.
      function InputSuggestion({ sessionId, text, dismiss }) {
        R.useEffect(() => {
          const name = 'conversation.input.placeholder'
          const register = () => slots.register({ name, select: owner => owner.sessionId === sessionId ? text : null }, Ghost)
          function Ghost({ inputActions }) {
            const ref = R.useRef(null)
            R.useEffect(() => {
              const ghost = ref.current
              const editor = ghost?.closest('[data-input-scroll]')?.querySelector('[data-composer-input]')
              if (!editor) return
              const keydown = event => handleFollowupKey(event, editor, ghost, inputActions, text, dismiss)
              editor.addEventListener('keydown', keydown, true)
              return () => editor.removeEventListener('keydown', keydown, true)
            }, [inputActions])
            return R.createElement('span', { ref, style: { display: 'flex', alignItems: 'center', gap: 8 } },
              R.createElement('span', { style: { minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis' } }, text),
              R.createElement('kbd', { style: { flex: 'none', font: 'inherit', fontSize: 11, lineHeight: '16px', border: '1px solid currentColor', borderRadius: 5, paddingInline: 4 } }, 'Tab'))
          }
          return slots.inject ? slots.inject(name, register) : register()
        }, [sessionId, text])
        return null
      }

      function SuggestionTimer() {
        const [seconds, setSeconds] = R.useState(0)
        R.useEffect(() => {
          const start = Date.now()
          const timer = setInterval(() => setSeconds(Math.max(0, Math.floor((Date.now() - start) / 1000))), 1000)
          return () => clearInterval(timer)
        }, [])
        return R.createElement('span', { 'aria-hidden': true, style: { fontVariantNumeric: 'tabular-nums' } }, ` ${seconds}s`)
      }

      function SuggestionRow({ cacheKey: key, request, inline, inputActions, useInput }) {
        const draft = useInput(snapshot => snapshot?.draft)
        const canSuggest = useInput(state => state?.phase === 'plain' && !state.occurrences?.length && !state.attachmentIds?.length)
        const [initialKey] = R.useState(() => suggestionCacheKey(request))
        const [batch, setBatch] = R.useState(() => cacheGet(initialKey))
        const items = batch?.items || []
        const needsModel = request.options.mode === 'custom' && (!request.options.provider || !request.options.model)
        const [loading, setLoading] = R.useState(() => !batch)
        const [refreshing, setRefreshing] = R.useState(false)
        const [error, setError] = R.useState('')
        const [hidden, setHidden] = R.useState(false)
        const lifetime = R.useRef(null)

        R.useEffect(() => {
          const controller = new AbortController()
          lifetime.current = controller
          mounted.add(controller)
          return () => {
            mounted.delete(controller)
            controller.abort()
          }
        }, [key])

        R.useEffect(() => {
          if (needsModel || typeof fetcher !== 'function') {
            setLoading(false)
            return undefined
          }
          const { signal } = lifetime.current
          const cached = cacheGet(initialKey)
          if (cached) {
            setBatch(cached)
            setLoading(false)
            return undefined
          }
          setLoading(true)
          setError('')
          void requestSuggestions(fetcher, request, signal).then((next) => {
            if (signal.aborted) return
            setLoading(false)
            if (next.error) setError(next.error)
            else setBatch(next)
          })
        }, [key])

        const strings = localeStrings()
        if (hidden) return null
        if (needsModel) return R.createElement('span', { role: 'status', style: { fontSize: 12 } }, t('followups.choose'))
        const insert = (text) => {
          if (typeof draft !== 'string') return
          inputActions?.setDraft?.(mergeSuggestionIntoDraft(draft, text))
        }
        const refresh = async () => {
          if (!request || typeof fetcher !== 'function' || refreshing) return
          setRefreshing(true)
          setError('')
          const nextRequest = { ...request, refresh: true }
          const { signal } = lifetime.current
          const next = await requestSuggestions(fetcher, nextRequest, signal)
          if (signal.aborted) return
          setRefreshing(false)
          if (next.error) setError(next.error)
          else setBatch(next)
        }
        const hide = () => {
          lifetime.current?.abort()
          dismissed.add(key)
          if (dismissed.size > FOLLOWUP_CACHE_LIMIT) dismissed.delete(dismissed.values().next().value)
          setHidden(true)
        }
        if (inline && !error && !refreshing) {
          return items[0] && draft === '' && canSuggest
            ? R.createElement(InputSuggestion, { sessionId: request.sessionId, text: items[0], dismiss: hide })
            : null
        }
        const usage = batch && followupUsageLabel(batch.usage, batch.reused)
        const icon = (label, path, onClick, disabled = false, detail = '') => R.createElement('button', {
          type: 'button', onClick, disabled, 'aria-label': label, 'aria-description': detail || undefined,
          title: detail ? `${label} · ${detail}` : label,
          style: { display: 'grid', placeItems: 'center', width: 28, height: 32, padding: 0, border: 0, borderRadius: 8, background: 'transparent', color: 'var(--dsw-alias-label-secondary, inherit)', cursor: disabled ? 'wait' : 'pointer' },
        }, R.createElement('svg', { width: 15, height: 15, viewBox: '0 0 16 16', fill: 'none', stroke: 'currentColor', strokeWidth: 1.45, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true }, R.createElement('path', { d: path })))
        return R.createElement('div', { ref: compactSuggestionEdges, style: { display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6, padding: 0 }, 'aria-label': strings.label },
          ...(inline ? [] : items).map((item, index) => R.createElement('button', {
            key: `${key}:${index}`, type: 'button', disabled: typeof draft !== 'string', onClick: () => insert(item),
            style: { minHeight: 32, maxWidth: '100%', overflowWrap: 'anywhere', borderRadius: 10, padding: '5px 11px', border: '1px solid var(--dsw-alias-border-l2, rgba(128,128,128,.25))', background: 'var(--dsw-alias-bg-layer-1, transparent)', color: 'var(--dsw-alias-label-primary, inherit)', cursor: 'pointer', fontSize: 13, textAlign: 'left' },
          }, item)),
          loading && !items.length ? R.createElement('span', { role: 'status', style: { fontSize: 12, color: 'var(--dsw-alias-label-secondary, inherit)' } }, strings.loading, R.createElement(SuggestionTimer)) : null,
          R.createElement('div', { style: { display: 'inline-flex', alignItems: 'center' } },
            icon(strings.refresh, 'M13.5 2.5v4h-4M13.3 6.5a5.5 5.5 0 1 0 0 3', refresh, refreshing || loading, usage),
            icon(t('followups.dismiss'), 'M3.5 3.5l9 9m0-9-9 9', hide),
          ),
          refreshing ? R.createElement('span', { role: 'status', style: { fontSize: 12 } }, strings.loading, R.createElement(SuggestionTimer)) : null,
          error ? R.createElement('span', { role: 'status', style: { fontSize: 12, minWidth: 0, overflowWrap: 'anywhere' } }, error) : null,
        )
      }

      const sync = () => {
        if (disposed) return
        const enabled = readSettings(settingsStore).enabled
        if (enabled && !disposeRegistration) {
          const register = () => slots.register({ name: 'conversation.chat.turnTail', id: 'tweakeroo-followup-suggestions', order: 50 }, FollowupTail)
          try { disposeRegistration = typeof slots.inject === 'function' ? slots.inject('conversation.chat.turnTail', register) : register() } catch { disposeRegistration = null }
        } else if (!enabled && disposeRegistration) {
          cancelRows()
          try { disposeRegistration() } catch { /* ignore */ }
          disposeRegistration = null
        }
      }
      const unsubscribe = typeof settingsStore.subscribe === 'function' ? settingsStore.subscribe(sync) : () => {}
      sync()
      return () => {
        if (disposed) return
        disposed = true
        cancelRows()
        try { unsubscribe() } catch { /* ignore */ }
        try { disposeRegistration?.() } catch { /* ignore */ }
        disposeRegistration = null
        FOLLOWUP_CACHE.clear()
        dismissed.clear()
      }
    }

    // --- src/client/ui/primitives/select.js ---
    // Custom animated SelectDropdown primitive for dsh-tweakeroo.

    const SELECT_STYLE_ID = 'dsh-tweakeroo-select-styles'

    function ensureSelectDropdownStyles(doc = typeof document !== 'undefined' ? document : null) {
      if (!doc || !doc.head) return
      if (doc.getElementById?.(SELECT_STYLE_ID)) return
      const style = doc.createElement('style')
      style.id = SELECT_STYLE_ID
      style.textContent = [
        '.dsh-tk-select-trigger{transition:background-color 150ms ease,border-color 150ms ease,box-shadow 180ms ease,transform 120ms cubic-bezier(0.22,1,0.36,1);}',
        '.dsh-tk-select-trigger:hover:not(:disabled){background-color:var(--dsw-alias-interactive-bg-hover,var(--ds-surface-muted,rgba(128,128,128,0.13)))!important;border-color:var(--dsw-alias-border-l2,rgba(128,128,128,0.34))!important;}',
        '.dsh-tk-select-trigger:active:not(:disabled){transform:scale(0.985);}',
        '.dsh-tk-select-trigger:focus-visible{outline:none;box-shadow:0 0 0 2px var(--dsw-focus-ring-color,var(--ds-accent-primary,rgba(37,99,235,0.45)))!important;}',
        '.dsh-tk-select-trigger[data-open="true"]{border-color:var(--dsw-alias-state-business-primary,var(--ds-accent-primary,#2563eb))!important;box-shadow:0 0 0 2.5px rgba(37,99,235,0.14)!important;}',
        '.dsh-tk-select-menu{scrollbar-width:thin;scrollbar-color:var(--dsw-alias-scrollbar-bg-l2,rgba(128,128,128,0.28)) transparent;}',
        '.dsh-tk-select-menu::-webkit-scrollbar{width:6px;}',
        '.dsh-tk-select-menu::-webkit-scrollbar-track{background:transparent;}',
        '.dsh-tk-select-menu::-webkit-scrollbar-thumb{background:var(--dsw-alias-scrollbar-bg-l2,rgba(128,128,128,0.28));border-radius:999px;}',
        '.dsh-tk-select-option{transition:color 130ms ease,transform 110ms ease,background-color 140ms ease;}',
        '.dsh-tk-select-option:active{transform:scale(0.988);}',
        '.dsh-tk-action-btn{transition:background-color 140ms ease,border-color 140ms ease,opacity 140ms ease,transform 110ms ease;}',
        '.dsh-tk-action-btn:hover:not(:disabled){background-color:var(--dsw-alias-interactive-bg-hover,rgba(128,128,128,0.1))!important;}',
        '.dsh-tk-action-btn[data-tone="primary"]:hover:not(:disabled){filter:brightness(1.07);background-color:var(--ds-accent-primary,#2563eb)!important;}',
        '.dsh-tk-action-btn:active:not(:disabled){transform:scale(0.97);}',
        '@keyframes dsh-tk-check-pop{0%{opacity:0;transform:scale(0.55);}65%{opacity:1;transform:scale(1.12);}100%{opacity:1;transform:scale(1);}}',
      ].join('\n')
      doc.head.appendChild(style)
    }

    function computeSelectMenuPosition(trigger, flatCount, groupHeaders, minWidth, win) {
      const vw = win?.innerWidth || 1024
      const vh = win?.innerHeight || 768
      const rect = typeof trigger?.getBoundingClientRect === 'function'
        ? trigger.getBoundingClientRect()
        : { left: 12, right: 160, top: 100, bottom: 132, width: minWidth || 148 }
      const margin = 12
      const gap = 6
      const estimatedHeight = Math.min(280, flatCount * 34 + groupHeaders * 28 + 14)
      const spaceBelow = vh - rect.bottom - margin - gap
      const spaceAbove = rect.top - margin - gap
      const placement = (spaceBelow < estimatedHeight && spaceAbove > spaceBelow) ? 'top' : 'bottom'
      const availHeight = placement === 'bottom' ? spaceBelow : spaceAbove
      const maxHeight = Math.max(112, Math.min(280, availHeight))
      const desiredWidth = Math.max(rect.width || 0, minWidth || 148)
      const width = Math.min(desiredWidth, Math.max(140, vw - margin * 2))

      let left = rect.left
      let originX = 'left'
      if (left + width > vw - margin) {
        left = Math.max(margin, rect.right - width)
        originX = 'right'
      }
      if (left < margin) left = margin

      return placement === 'bottom'
        ? { top: Math.round(rect.bottom + gap), bottom: undefined, left: Math.round(left), width: Math.round(width), maxHeight: Math.round(maxHeight), placement, originX }
        : { top: undefined, bottom: Math.round(vh - rect.top + gap), left: Math.round(left), width: Math.round(width), maxHeight: Math.round(maxHeight), placement, originX }
    }

    // Imperative DOM SelectDropdown matching the React SelectDropdown visual design.
    function createDomSelect(doc, win, {
      ariaLabel = '',
      minWidth = 0,
      maxWidth = 112,
      menuMinWidth = 148,
      size = 'sm',
      zIndex = 2147483600,
      onChange,
    } = {}) {
      ensureSelectDropdownStyles(doc)
      const isSm = size === 'sm'
      let normalizedGroups = []
      let flatOptions = []
      let value = ''
      let disabled = false
      let open = false
      let activeIdx = -1
      let menu = null
      let highlightEl = null
      let optionButtons = []
      let closeTimer = null
      let rafA = 0
      let rafB = 0
      let listenersBound = false

      const wrap = doc.createElement('div')
      wrap.style.cssText = 'position:relative;display:inline-flex;max-width:100%;min-width:0'
      const trigger = doc.createElement('button')
      trigger.type = 'button'
      trigger.setAttribute('role', 'combobox')
      trigger.setAttribute('aria-expanded', 'false')
      trigger.setAttribute('aria-haspopup', 'listbox')
      if (ariaLabel) trigger.setAttribute('aria-label', ariaLabel)
      trigger.setAttribute('data-open', 'false')
      trigger.className = 'dsh-tk-select-trigger'
      trigger.style.cssText = [
        'display:inline-flex;align-items:center;justify-content:space-between;gap:6px;box-sizing:border-box;user-select:none',
        `min-width:${minWidth}px;max-width:${typeof maxWidth === 'number' ? `${maxWidth}px` : maxWidth}`,
        `padding:${isSm ? '4px 8px 4px 9px' : '5px 10px 5px 11px'}`,
        `border-radius:${isSm ? 8 : 9}px`,
        `font-size:${isSm ? 12 : 12.5}px;line-height:18px;font-weight:500`,
        'color:var(--dsw-alias-label-primary,var(--ds-text-primary,inherit))',
        'background-color:var(--ds-surface-input,var(--ds-surface-muted,rgba(128,128,128,0.08)))',
        'border:1px solid var(--dsw-alias-border-l2,var(--ds-border-subtle,rgba(128,128,128,0.24)))',
        'cursor:pointer;height:34px',
      ].join(';')

      const labelSpan = doc.createElement('span')
      labelSpan.style.cssText = 'min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;text-align:left'
      const chevronWrap = doc.createElement('span')
      chevronWrap.setAttribute('aria-hidden', 'true')
      chevronWrap.style.cssText = 'display:inline-flex;flex-shrink:0;color:var(--dsw-alias-label-caption,var(--ds-text-secondary,rgba(128,128,128,0.85)));transition:transform 220ms cubic-bezier(0.32,1.45,0.56,1)'
      chevronWrap.innerHTML = '<svg width="13" height="13" viewBox="0 0 16 16" fill="none"><path d="M4 6.25L8 10.25L12 6.25" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"/></svg>'
      trigger.append(labelSpan, chevronWrap)
      wrap.append(trigger)

      function updateTriggerLabel() {
        const selected = flatOptions.find(o => o.value === value) || flatOptions[0]
        const text = selected ? String(selected.label ?? selected.value ?? '') : ''
        labelSpan.textContent = text
        trigger.title = text
      }

      function syncHighlight(idx) {
        if (!highlightEl) return
        const el = idx >= 0 ? optionButtons[idx] : null
        if (el && typeof el.offsetTop === 'number' && el.offsetHeight > 0) {
          highlightEl.style.height = `${el.offsetHeight}px`
          highlightEl.style.opacity = '1'
          highlightEl.style.transform = `translate3d(0, ${el.offsetTop}px, 0)`
        } else {
          highlightEl.style.opacity = '0'
        }
      }

      function setActive(idx) {
        activeIdx = idx
        syncHighlight(idx)
      }

      function unbindMenuListeners() {
        if (!listenersBound) return
        listenersBound = false
        doc.removeEventListener('pointerdown', onOutsidePointer, true)
        doc.removeEventListener('keydown', onMenuKeyDown, true)
        win?.removeEventListener?.('resize', repositionMenu)
        win?.removeEventListener?.('scroll', onScroll, true)
      }

      function destroyMenu() {
        if (closeTimer) { clearTimeout(closeTimer); closeTimer = null }
        if (rafA && typeof cancelAnimationFrame === 'function') { cancelAnimationFrame(rafA); rafA = 0 }
        if (rafB && typeof cancelAnimationFrame === 'function') { cancelAnimationFrame(rafB); rafB = 0 }
        unbindMenuListeners()
        menu?.remove()
        menu = null
        highlightEl = null
        optionButtons = []
      }

      function repositionMenu() {
        if (!menu) return
        const groupHeaders = normalizedGroups.filter(g => Boolean(g.label)).length
        const pos = computeSelectMenuPosition(trigger, flatOptions.length, groupHeaders, menuMinWidth, win)
        menu.style.top = pos.top !== undefined ? `${pos.top}px` : ''
        menu.style.bottom = pos.bottom !== undefined ? `${pos.bottom}px` : ''
        menu.style.left = `${pos.left}px`
        menu.style.minWidth = `${pos.width}px`
        menu.style.maxHeight = `${pos.maxHeight}px`
        menu.style.transformOrigin = `${pos.placement === 'top' ? 'bottom' : 'top'} ${pos.originX}`
        return pos
      }

      function closeMenu(immediate = false) {
        if (!open && !menu) return
        open = false
        trigger.setAttribute('aria-expanded', 'false')
        trigger.setAttribute('data-open', 'false')
        chevronWrap.style.transform = 'rotate(0deg)'
        unbindMenuListeners()
        if (immediate || !menu) {
          destroyMenu()
          return
        }
        const pos = repositionMenu()
        const slideOffset = pos?.placement === 'top' ? 6 : -6
        menu.style.transition = 'opacity 135ms ease-in, transform 140ms ease-in'
        menu.style.opacity = '0'
        menu.style.transform = `translate3d(0, ${slideOffset}px, 0) scale(0.95)`
        menu.style.pointerEvents = 'none'
        closeTimer = setTimeout(() => { destroyMenu() }, 155)
      }

      function selectIndex(idx) {
        const opt = flatOptions[idx]
        if (!opt) return
        const prev = value
        value = opt.value
        updateTriggerLabel()
        closeMenu()
        if (opt.value !== prev && typeof onChange === 'function') onChange(opt.value)
        trigger.focus?.()
      }

      function onOutsidePointer(event) {
        const target = event.target
        if (trigger.contains?.(target) || menu?.contains?.(target)) return
        closeMenu()
      }

      function onMenuKeyDown(event) {
        if (event.key === 'Escape') {
          event.preventDefault()
          event.stopPropagation()
          closeMenu()
          trigger.focus?.()
        } else if (event.key === 'Tab') {
          closeMenu()
        }
      }

      function onScroll(event) {
        if (menu && event.target && menu.contains?.(event.target)) return
        repositionMenu()
      }

      function renderMenuContent() {
        if (!menu) return
        const inner = doc.createElement('div')
        inner.style.cssText = 'position:relative;display:flex;flex-direction:column;gap:0'
        highlightEl = doc.createElement('div')
        highlightEl.setAttribute('aria-hidden', 'true')
        highlightEl.style.cssText = 'position:absolute;left:0;right:0;top:0;height:0;border-radius:7px;pointer-events:none;background-color:var(--dsw-alias-interactive-bg-hover,var(--ds-surface-muted,rgba(128,128,128,0.12)));opacity:0;transform:translate3d(0,0,0);transition:transform 155ms cubic-bezier(0.22,1.18,0.36,1),height 155ms ease,opacity 120ms ease;will-change:transform,height,opacity'
        inner.append(highlightEl)
        optionButtons = []
        let optionCursor = 0

        normalizedGroups.forEach((grp, grpIdx) => {
          if (grpIdx > 0) {
            const div = doc.createElement('div')
            div.style.cssText = 'height:1px;margin:4px 6px;background-color:var(--dsw-alias-border-l1,var(--ds-border-subtle,rgba(128,128,128,0.16)))'
            inner.append(div)
          }
          if (grp.label) {
            const hdr = doc.createElement('div')
            hdr.textContent = grp.label
            hdr.style.cssText = 'padding:4px 10px 3px;font-size:11px;font-weight:600;letter-spacing:0.02em;color:var(--dsw-alias-label-caption,var(--ds-text-secondary,rgba(128,128,128,0.85)));user-select:none'
            inner.append(hdr)
          }
          for (const opt of grp.options) {
            const idx = optionCursor++
            const isSelected = opt.value === value
            const btn = doc.createElement('button')
            btn.type = 'button'
            btn.setAttribute('role', 'option')
            btn.setAttribute('aria-selected', String(isSelected))
            btn.className = 'dsh-tk-select-option'
            btn.title = String(opt.label ?? '')
            btn.style.cssText = [
              'position:relative;z-index:1;display:flex;align-items:center;justify-content:space-between;gap:8px;width:100%;border:none;border-radius:7px;text-align:left;cursor:pointer',
              `padding:${isSm ? '4px 8px' : '5px 9px'};font-size:${isSm ? 12 : 12.5}px;line-height:17px;font-weight:${isSelected ? 600 : 400}`,
              `background-color:${isSelected ? 'color-mix(in srgb,var(--dsw-alias-state-business-primary,#2563eb) 12%,transparent)' : 'transparent'}`,
              `color:${isSelected ? 'var(--dsw-alias-state-business-primary,var(--ds-accent-primary,#2563eb))' : 'var(--dsw-alias-label-primary,var(--ds-text-primary,inherit))'}`,
            ].join(';')
            const textSpan = doc.createElement('span')
            textSpan.textContent = String(opt.label ?? '')
            textSpan.style.cssText = 'min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap'
            btn.append(textSpan)
            if (isSelected) {
              const check = doc.createElement('span')
              check.setAttribute('aria-hidden', 'true')
              check.style.cssText = 'display:inline-flex;flex-shrink:0;animation:dsh-tk-check-pop 220ms cubic-bezier(0.32,1.45,0.56,1)'
              check.innerHTML = '<svg width="14" height="14" viewBox="0 0 16 16" fill="none"><path d="M3.25 8.4L6.55 11.65L12.75 4.75" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>'
              btn.append(check)
            }
            btn.addEventListener('pointerenter', () => setActive(idx))
            btn.addEventListener('pointermove', () => { if (activeIdx !== idx) setActive(idx) })
            btn.addEventListener('click', (e) => { e.stopPropagation(); selectIndex(idx) })
            optionButtons.push(btn)
            inner.append(btn)
          }
        })
        menu.replaceChildren(inner)
      }

      function openMenu() {
        if (disabled || flatOptions.length === 0) return
        destroyMenu()
        open = true
        trigger.setAttribute('aria-expanded', 'true')
        trigger.setAttribute('data-open', 'true')
        chevronWrap.style.transform = 'rotate(180deg)'

        menu = doc.createElement('div')
        menu.setAttribute('role', 'listbox')
        if (ariaLabel) menu.setAttribute('aria-label', ariaLabel)
        menu.className = 'dsh-tk-select-menu'
        menu.addEventListener('click', e => e.stopPropagation())
        menu.addEventListener('pointerleave', () => {
          const idx = flatOptions.findIndex(o => o.value === value)
          setActive(idx)
        })
        renderMenuContent()
        const pos = repositionMenu()
        const slideOffset = pos?.placement === 'top' ? 6 : -6
        menu.style.cssText = [
          'position:fixed;overflow-y:auto;overflow-x:hidden;box-sizing:border-box;padding:4px;border-radius:11px;max-width:min(320px,calc(100vw - 24px))',
          `z-index:${zIndex}`,
          pos?.top !== undefined ? `top:${pos.top}px` : '',
          pos?.bottom !== undefined ? `bottom:${pos.bottom}px` : '',
          `left:${pos?.left ?? 12}px;min-width:${pos?.width ?? 148}px;max-height:${pos?.maxHeight ?? 260}px`,
          'background:var(--dsw-alias-menu-group-header-fill,var(--dsw-specific-menu,var(--dsw-alias-bg-layer-2,#ffffff)))',
          'backdrop-filter:var(--dsw-menu-backdrop-filter,blur(18px) saturate(1.4));-webkit-backdrop-filter:var(--dsw-menu-backdrop-filter,blur(18px) saturate(1.4))',
          'border:1px solid var(--dsw-alias-border-l1,var(--ds-border-subtle,rgba(128,128,128,0.2)))',
          'box-shadow:var(--dsw-elevation-prominent,0 12px 32px rgba(0,0,0,0.14),0 2px 6px rgba(0,0,0,0.06))',
          'color:var(--dsw-alias-label-primary,var(--ds-text-primary,inherit))',
          `transform-origin:${pos?.placement === 'top' ? 'bottom' : 'top'} ${pos?.originX ?? 'left'}`,
          `opacity:0;transform:translate3d(0,${slideOffset}px,0) scale(0.95)`,
          'transition:opacity 170ms ease-out,transform 220ms cubic-bezier(0.22,1.28,0.36,1)',
          'pointer-events:none;will-change:transform,opacity',
        ].filter(Boolean).join(';')
        doc.body.append(menu)

        const initialIdx = Math.max(0, flatOptions.findIndex(o => o.value === value))
        activeIdx = initialIdx
        const reveal = () => {
          if (!menu || !open) return
          menu.style.opacity = '1'
          menu.style.transform = 'translate3d(0,0,0) scale(1)'
          menu.style.pointerEvents = 'auto'
          syncHighlight(initialIdx)
          optionButtons[initialIdx]?.scrollIntoView?.({ block: 'nearest' })
        }
        if (typeof requestAnimationFrame === 'function') {
          rafA = requestAnimationFrame(() => { rafB = requestAnimationFrame(reveal) })
        } else {
          reveal()
        }

        listenersBound = true
        doc.addEventListener('pointerdown', onOutsidePointer, true)
        doc.addEventListener('keydown', onMenuKeyDown, true)
        win?.addEventListener?.('resize', repositionMenu)
        win?.addEventListener?.('scroll', onScroll, true)
      }

      trigger.addEventListener('click', () => {
        if (disabled) return
        if (open) closeMenu()
        else openMenu()
      })
      trigger.addEventListener('keydown', (event) => {
        if (disabled || flatOptions.length === 0) return
        const count = flatOptions.length
        if (event.key === 'ArrowDown') {
          event.preventDefault()
          if (!open) openMenu()
          else setActive((activeIdx + 1) % count)
        } else if (event.key === 'ArrowUp') {
          event.preventDefault()
          if (!open) openMenu()
          else setActive(activeIdx <= 0 ? count - 1 : activeIdx - 1)
        } else if (event.key === 'Home' && open) {
          event.preventDefault(); setActive(0)
        } else if (event.key === 'End' && open) {
          event.preventDefault(); setActive(count - 1)
        } else if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault()
          if (!open) openMenu()
          else if (activeIdx >= 0 && activeIdx < count) selectIndex(activeIdx)
          else closeMenu()
        }
      })

      return {
        el: wrap,
        trigger,
        setGroups(groups, nextValue, nextLabel) {
          if (nextLabel) {
            ariaLabel = nextLabel
            trigger.setAttribute('aria-label', nextLabel)
          }
          normalizedGroups = (Array.isArray(groups) ? groups : [])
            .filter(g => g && Array.isArray(g.options) && g.options.length > 0)
          flatOptions = normalizedGroups.flatMap(g => g.options.filter(o => o && typeof o === 'object'))
          if (nextValue !== undefined) value = String(nextValue)
          updateTriggerLabel()
          if (open && menu) { renderMenuContent(); repositionMenu() }
        },
        setValue(nextValue) {
          value = String(nextValue)
          updateTriggerLabel()
          if (open && menu) renderMenuContent()
        },
        get value() { return value },
        get options() { return flatOptions },
        set disabled(flag) {
          disabled = Boolean(flag)
          trigger.disabled = disabled
          trigger.style.cursor = disabled ? 'not-allowed' : 'pointer'
          trigger.style.opacity = disabled ? '0.5' : '1'
          if (disabled && open) closeMenu(true)
        },
        get disabled() { return disabled },
        dispose: () => destroyMenu(),
      }
    }

    function createSelectDropdown(R, RDOM) {
      const h = R.createElement
      const createPortal = RDOM && typeof RDOM.createPortal === 'function' ? RDOM.createPortal : null

      function SelectDropdown({
        value,
        options,
        groups,
        onChange,
        disabled,
        ariaLabel,
        minWidth = 148,
        maxWidth,
        size = 'md',
      }) {
        const triggerRef = R.useRef ? R.useRef(null) : { current: null }
        const menuRef = R.useRef ? R.useRef(null) : { current: null }
        const optionRefs = R.useRef ? R.useRef([]) : { current: [] }
        const closeTimerRef = R.useRef ? R.useRef(null) : { current: null }
        const rafRef = R.useRef ? R.useRef({ a: null, b: null }) : { current: { a: null, b: null } }

        const [open, setOpen] = R.useState ? R.useState(false) : [false, () => {}]
        const [mounted, setMounted] = R.useState ? R.useState(false) : [false, () => {}]
        const [visible, setVisible] = R.useState ? R.useState(false) : [false, () => {}]
        const [activeIdx, setActiveIdx] = R.useState ? R.useState(-1) : [-1, () => {}]
        const [highlightBox, setHighlightBox] = R.useState ? R.useState(null) : [null, () => {}]
        const [menuPos, setMenuPos] = R.useState
          ? R.useState({ top: 0, left: 0, width: minWidth, maxHeight: 260, placement: 'bottom', originX: 'left' })
          : [{ top: 0, left: 0, width: minWidth, maxHeight: 260, placement: 'bottom', originX: 'left' }, () => {}]

        // Normalize flat `options` and structured `groups` into a single render plan.
        const normalizedGroups = Array.isArray(groups) && groups.length > 0
          ? groups.filter((g) => g && Array.isArray(g.options) && g.options.length > 0)
          : [{ label: '', options: Array.isArray(options) ? options : [] }]

        const flatOptions = []
        for (const grp of normalizedGroups) {
          for (const opt of grp.options) {
            if (opt && typeof opt === 'object') flatOptions.push(opt)
          }
        }
        optionRefs.current.length = flatOptions.length

        const selectedIdx = flatOptions.findIndex((o) => o.value === value)
        const selectedOption = selectedIdx >= 0 ? flatOptions[selectedIdx] : flatOptions[0]
        const selectedLabel = selectedOption ? String(selectedOption.label ?? selectedOption.value ?? '') : ''

        const computeMenuPosition = () => {
          if (typeof window === 'undefined') return
          const trigger = triggerRef.current
          if (!trigger || typeof trigger.getBoundingClientRect !== 'function') return
          const rect = trigger.getBoundingClientRect()
          const vw = window.innerWidth || 1024
          const vh = window.innerHeight || 768
          const margin = 12
          const gap = 6
          const groupHeaders = normalizedGroups.filter((g) => Boolean(g.label)).length
          const estimatedHeight = Math.min(280, flatOptions.length * 34 + groupHeaders * 28 + 14)
          const spaceBelow = vh - rect.bottom - margin - gap
          const spaceAbove = rect.top - margin - gap
          const placement = (spaceBelow < estimatedHeight && spaceAbove > spaceBelow) ? 'top' : 'bottom'
          const availHeight = placement === 'bottom' ? spaceBelow : spaceAbove
          const maxHeight = Math.max(112, Math.min(280, availHeight))
          const desiredWidth = Math.max(rect.width, minWidth || 148)
          const width = Math.min(desiredWidth, Math.max(140, vw - margin * 2))

          let left = rect.left
          let originX = 'left'
          if (left + width > vw - margin) {
            left = Math.max(margin, rect.right - width)
            originX = 'right'
          }
          if (left < margin) left = margin

          const pos = placement === 'bottom'
            ? { top: Math.round(rect.bottom + gap), bottom: undefined, left: Math.round(left), width: Math.round(width), maxHeight: Math.round(maxHeight), placement, originX }
            : { top: undefined, bottom: Math.round(vh - rect.top + gap), left: Math.round(left), width: Math.round(width), maxHeight: Math.round(maxHeight), placement, originX }
          setMenuPos(pos)
        }

        const syncHighlightToIndex = (idx) => {
          if (idx < 0) {
            setHighlightBox(null)
            return
          }
          const el = optionRefs.current[idx]
          if (el && typeof el.offsetTop === 'number' && el.offsetHeight > 0) {
            setHighlightBox({ top: el.offsetTop, height: el.offsetHeight })
          }
        }

        if (typeof R.useEffect === 'function') {
          R.useEffect(() => {
            ensureSelectDropdownStyles()
          }, [])

          R.useEffect(() => {
            if (closeTimerRef.current) {
              clearTimeout(closeTimerRef.current)
              closeTimerRef.current = null
            }
            if (rafRef.current.a && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(rafRef.current.a)
            if (rafRef.current.b && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(rafRef.current.b)

            if (open) {
              computeMenuPosition()
              setMounted(true)
              const initialIdx = selectedIdx >= 0 ? selectedIdx : 0
              setActiveIdx(initialIdx)
              if (typeof requestAnimationFrame === 'function') {
                rafRef.current.a = requestAnimationFrame(() => {
                  rafRef.current.b = requestAnimationFrame(() => {
                    setVisible(true)
                    syncHighlightToIndex(initialIdx)
                    const selEl = optionRefs.current[initialIdx]
                    if (selEl && typeof selEl.scrollIntoView === 'function') {
                      try { selEl.scrollIntoView({ block: 'nearest' }) } catch { /* ignore */ }
                    }
                  })
                })
              } else {
                setVisible(true)
              }
            } else if (mounted) {
              setVisible(false)
              closeTimerRef.current = setTimeout(() => {
                setMounted(false)
                setHighlightBox(null)
                closeTimerRef.current = null
              }, 155)
            }

            return () => {
              if (closeTimerRef.current) {
                clearTimeout(closeTimerRef.current)
                closeTimerRef.current = null
              }
              if (rafRef.current.a && typeof cancelAnimationFrame === 'function') {
                cancelAnimationFrame(rafRef.current.a)
                rafRef.current.a = null
              }
              if (rafRef.current.b && typeof cancelAnimationFrame === 'function') {
                cancelAnimationFrame(rafRef.current.b)
                rafRef.current.b = null
              }
            }
          }, [open])

          R.useEffect(() => {
            if (!mounted) return
            syncHighlightToIndex(activeIdx)
          }, [activeIdx, mounted])

          R.useEffect(() => {
            if (!open || typeof document === 'undefined') return
            const onPointerDown = (event) => {
              const target = event.target
              if (triggerRef.current && triggerRef.current.contains(target)) return
              if (menuRef.current && menuRef.current.contains(target)) return
              setOpen(false)
            }
            const onKeyDown = (event) => {
              if (event.key === 'Escape') {
                event.preventDefault()
                event.stopPropagation()
                setOpen(false)
                triggerRef.current?.focus?.()
              } else if (event.key === 'Tab') {
                setOpen(false)
              }
            }
            const onViewportChange = (event) => {
              if (event.type === 'scroll' && menuRef.current && event.target && menuRef.current.contains(event.target)) {
                return
              }
              computeMenuPosition()
            }
            document.addEventListener('pointerdown', onPointerDown, true)
            document.addEventListener('keydown', onKeyDown, true)
            window.addEventListener('resize', onViewportChange)
            window.addEventListener('scroll', onViewportChange, true)
            return () => {
              document.removeEventListener('pointerdown', onPointerDown, true)
              document.removeEventListener('keydown', onKeyDown, true)
              window.removeEventListener('resize', onViewportChange)
              window.removeEventListener('scroll', onViewportChange, true)
            }
          }, [open])
        }

        const selectOptionAt = (idx) => {
          const opt = flatOptions[idx]
          if (!opt) return
          setOpen(false)
          if (opt.value !== value && typeof onChange === 'function') {
            onChange(opt.value)
          }
          triggerRef.current?.focus?.()
        }

        const onTriggerKeyDown = (event) => {
          if (disabled) return
          const count = flatOptions.length
          if (count === 0) return
          if (event.key === 'ArrowDown') {
            event.preventDefault()
            if (!open) {
              setOpen(true)
            } else {
              setActiveIdx((prev) => (prev + 1) % count)
            }
          } else if (event.key === 'ArrowUp') {
            event.preventDefault()
            if (!open) {
              setOpen(true)
            } else {
              setActiveIdx((prev) => (prev <= 0 ? count - 1 : prev - 1))
            }
          } else if (event.key === 'Home' && open) {
            event.preventDefault()
            setActiveIdx(0)
          } else if (event.key === 'End' && open) {
            event.preventDefault()
            setActiveIdx(count - 1)
          } else if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault()
            if (!open) {
              setOpen(true)
            } else if (activeIdx >= 0 && activeIdx < count) {
              selectOptionAt(activeIdx)
            } else {
              setOpen(false)
            }
          }
        }

        const isSm = size === 'sm'
        const slideOffset = menuPos.placement === 'top' ? 6 : -6

        let optionCursor = 0
        const menuContent = mounted
          ? h(
            'div',
            {
              ref: menuRef,
              role: 'listbox',
              'aria-label': ariaLabel || undefined,
              className: 'dsh-tk-select-menu',
              onClick: (e) => e.stopPropagation(),
              onPointerLeave: () => setActiveIdx(selectedIdx >= 0 ? selectedIdx : -1),
              style: {
                position: 'fixed',
                top: menuPos.top !== undefined ? `${menuPos.top}px` : undefined,
                bottom: menuPos.bottom !== undefined ? `${menuPos.bottom}px` : undefined,
                left: `${menuPos.left}px`,
                minWidth: `${menuPos.width}px`,
                maxWidth: 'min(320px, calc(100vw - 24px))',
                maxHeight: `${menuPos.maxHeight}px`,
                overflowY: 'auto',
                overflowX: 'hidden',
                zIndex: 2147483600,
                boxSizing: 'border-box',
                padding: 4,
                borderRadius: 11,
                background: 'var(--dsw-alias-menu-group-header-fill, var(--dsw-specific-menu, var(--dsw-alias-bg-layer-2, #ffffff)))',
                backdropFilter: 'var(--dsw-menu-backdrop-filter, blur(18px) saturate(1.4))',
                WebkitBackdropFilter: 'var(--dsw-menu-backdrop-filter, blur(18px) saturate(1.4))',
                border: '1px solid var(--dsw-alias-border-l1, var(--ds-border-subtle, rgba(128, 128, 128, 0.2)))',
                boxShadow: 'var(--dsw-elevation-prominent, 0 12px 32px rgba(0, 0, 0, 0.14), 0 2px 6px rgba(0, 0, 0, 0.06))',
                color: 'var(--dsw-alias-label-primary, var(--ds-text-primary, inherit))',
                transformOrigin: `${menuPos.placement === 'top' ? 'bottom' : 'top'} ${menuPos.originX}`,
                opacity: visible ? 1 : 0,
                transform: visible
                  ? 'translate3d(0, 0, 0) scale(1)'
                  : `translate3d(0, ${slideOffset}px, 0) scale(0.95)`,
                transition: visible
                  ? 'opacity 170ms ease-out, transform 220ms cubic-bezier(0.22, 1.28, 0.36, 1)'
                  : 'opacity 135ms ease-in, transform 140ms ease-in',
                pointerEvents: visible ? 'auto' : 'none',
                willChange: 'transform, opacity',
              },
            },
            h(
              'div',
              { style: { position: 'relative', display: 'flex', flexDirection: 'column', gap: 0 } },
              h('div', {
                'aria-hidden': 'true',
                style: {
                  position: 'absolute',
                  left: 0,
                  right: 0,
                  top: 0,
                  height: highlightBox ? `${highlightBox.height}px` : 0,
                  borderRadius: 7,
                  pointerEvents: 'none',
                  backgroundColor: 'var(--dsw-alias-interactive-bg-hover, var(--ds-surface-muted, rgba(128, 128, 128, 0.12)))',
                  opacity: highlightBox ? 1 : 0,
                  transform: highlightBox ? `translate3d(0, ${highlightBox.top}px, 0)` : 'translate3d(0, 0, 0)',
                  transition: 'transform 155ms cubic-bezier(0.22, 1.18, 0.36, 1), height 155ms ease, opacity 120ms ease',
                  willChange: 'transform, height, opacity',
                },
              }),
              normalizedGroups.map((grp, grpIdx) => {
                const items = grp.options.map((opt) => {
                  const idx = optionCursor++
                  const isSelected = opt.value === value
                  return h(
                    'button',
                    {
                      key: `${grpIdx}:${String(opt.value)}`,
                      ref: (el) => { optionRefs.current[idx] = el },
                      type: 'button',
                      role: 'option',
                      'aria-selected': isSelected,
                      className: 'dsh-tk-select-option',
                      onPointerEnter: () => setActiveIdx(idx),
                      onPointerMove: () => { if (activeIdx !== idx) setActiveIdx(idx) },
                      onClick: () => selectOptionAt(idx),
                      title: String(opt.label ?? ''),
                      style: {
                        position: 'relative',
                        zIndex: 1,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 8,
                        width: '100%',
                        padding: isSm ? '4px 8px' : '5px 9px',
                        borderRadius: 7,
                        border: 'none',
                        textAlign: 'left',
                        fontSize: isSm ? 12 : 12.5,
                        lineHeight: '17px',
                        fontWeight: isSelected ? 600 : 400,
                        cursor: 'pointer',
                        backgroundColor: isSelected && activeIdx !== idx
                          ? 'color-mix(in srgb, var(--dsw-alias-state-business-primary, #2563eb) 12%, transparent)'
                          : 'transparent',
                        color: isSelected
                          ? 'var(--dsw-alias-state-business-primary, var(--ds-accent-primary, #2563eb))'
                          : 'var(--dsw-alias-label-primary, var(--ds-text-primary, inherit))',
                      },
                    },
                    h(
                      'span',
                      {
                        style: {
                          minWidth: 0,
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        },
                      },
                      opt.label,
                    ),
                    isSelected
                      ? h(
                        'svg',
                        {
                          width: 14,
                          height: 14,
                          viewBox: '0 0 16 16',
                          fill: 'none',
                          'aria-hidden': 'true',
                          style: {
                            flexShrink: 0,
                            animation: 'dsh-tk-check-pop 220ms cubic-bezier(0.32, 1.45, 0.56, 1)',
                          },
                        },
                        h('path', {
                          d: 'M3.25 8.4L6.55 11.65L12.75 4.75',
                          stroke: 'currentColor',
                          strokeWidth: 2,
                          strokeLinecap: 'round',
                          strokeLinejoin: 'round',
                        }),
                      )
                      : null,
                  )
                })

                return h(
                  R.Fragment || 'div',
                  { key: `grp:${grpIdx}` },
                  grpIdx > 0
                    ? h('div', {
                      style: {
                        height: 1,
                        margin: '4px 6px',
                        backgroundColor: 'var(--dsw-alias-border-l1, var(--ds-border-subtle, rgba(128, 128, 128, 0.16)))',
                      },
                    })
                    : null,
                  grp.label
                    ? h(
                      'div',
                      {
                        style: {
                          padding: '4px 10px 3px',
                          fontSize: 11,
                          fontWeight: 600,
                          letterSpacing: '0.02em',
                          color: 'var(--dsw-alias-label-caption, var(--ds-text-secondary, rgba(128, 128, 128, 0.85)))',
                          userSelect: 'none',
                        },
                      },
                      grp.label,
                    )
                    : null,
                  items,
                )
              }),
            ),
          )
          : null

        const portalMenu = menuContent
          ? (createPortal && typeof document !== 'undefined' && document.body
            ? createPortal(menuContent, document.body)
            : menuContent)
          : null

        return h(
          'div',
          { style: { position: 'relative', display: 'inline-flex', maxWidth: '100%' } },
          h(
            'button',
            {
              ref: triggerRef,
              type: 'button',
              role: 'combobox',
              disabled: Boolean(disabled),
              'aria-expanded': open,
              'aria-haspopup': 'listbox',
              'aria-label': ariaLabel || undefined,
              'data-open': open ? 'true' : 'false',
              className: 'dsh-tk-select-trigger',
              title: selectedLabel,
              onClick: () => {
                if (!disabled) setOpen((prev) => !prev)
              },
              onKeyDown: onTriggerKeyDown,
              style: {
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
                minWidth,
                maxWidth: maxWidth || '100%',
                padding: isSm ? '4px 9px 4px 10px' : '5px 10px 5px 11px',
                borderRadius: isSm ? 8 : 9,
                fontSize: isSm ? 12 : 12.5,
                lineHeight: '18px',
                fontWeight: 500,
                color: 'var(--dsw-alias-label-primary, var(--ds-text-primary, inherit))',
                backgroundColor: 'var(--ds-surface-input, var(--ds-surface-muted, rgba(128, 128, 128, 0.08)))',
                border: '1px solid var(--dsw-alias-border-l2, var(--ds-border-subtle, rgba(128, 128, 128, 0.24)))',
                cursor: disabled ? 'not-allowed' : 'pointer',
                opacity: disabled ? 0.5 : 1,
                userSelect: 'none',
                boxSizing: 'border-box',
              },
            },
            h(
              'span',
              {
                style: {
                  minWidth: 0,
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                  textAlign: 'left',
                },
              },
              selectedLabel,
            ),
            h(
              'svg',
              {
                width: 13,
                height: 13,
                viewBox: '0 0 16 16',
                fill: 'none',
                'aria-hidden': 'true',
                style: {
                  flexShrink: 0,
                  color: 'var(--dsw-alias-label-caption, var(--ds-text-secondary, rgba(128, 128, 128, 0.85)))',
                  transform: open ? 'rotate(180deg)' : 'rotate(0deg)',
                  transition: 'transform 220ms cubic-bezier(0.32, 1.45, 0.56, 1)',
                },
              },
              h('path', {
                d: 'M4 6.25L8 10.25L12 6.25',
                stroke: 'currentColor',
                strokeWidth: 1.75,
                strokeLinecap: 'round',
                strokeLinejoin: 'round',
              }),
            ),
          ),
          portalMenu,
        )
      }

      return SelectDropdown
    }

    // --- src/client/features/prompts/selection-followup.js ---
    // Selection follow-up entry point and floating composer (MIT).






    const SELECTION_FOLLOWUP_API = '/plugins/tweakeroo/selection-followup'
    const SELECTION_FOLLOWUP_MODES = Object.freeze(['selection', 'recent', 'all', 'cache'])
    const SELECTION_FOLLOWUP_LIMITS = Object.freeze({ chars: 24000, turns: 80 })
    const STYLE_ID = 'dsh-tweakeroo-selection-followup-style'
    const CLEANUP_KEY = '__dshTweakerooSelectionFollowupCleanup'
    const MESSAGES = {
      zh: { ask: '追问', title: '划词追问', selection: '仅选中', recent: '近五轮', all: '全部', send: '发送', cancel: '取消', close: '关闭', pin: '固定窗口', unpin: '取消固定', modelLabel: '追问模型', modelAuto: '跟随', placeholder: '继续追问…', loading: '正在回答…', failed: '请求失败', empty: '请输入问题' },
      en: { ask: 'Follow up', title: 'Ask about selection', selection: 'Selection', recent: 'Last 5 turns', all: 'All', send: 'Send', cancel: 'Stop', close: 'Close', pin: 'Pin window', unpin: 'Unpin window', modelLabel: 'Follow-up model', modelAuto: 'Auto', placeholder: 'Ask a follow-up…', loading: 'Answering…', failed: 'Request failed', empty: 'Enter a question' },
    }
    const sfPinIconSvg = pinned => `<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round" aria-hidden="true"><path d="M10 1.7l3.2 2.2-2.3 4.2.6 3.5-.8 1.1-8.2-5.7.8-1.1 3.5-.6Z" fill="${pinned ? 'currentColor' : 'none'}"/><path d="M6.6 9.9l-3 4.3" stroke-linecap="round"/></svg>`
    const SF_CLOSE_ICON_SVG = '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8"/></svg>'
    const SF_SEND_ICON_SVG = '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14.2 1.8L7.3 8.7"/><path d="M14.2 1.8L9.6 14.2l-2.3-5.5L1.8 6.4l12.4-4.6Z"/></svg>'

    function clampSelectionText(value, maxChars = 2000) {
      return typeof value === 'string' ? value.trim().slice(0, Math.max(0, maxChars)) : ''
    }

    function createSelectionFollowupRequest({ sessionId, selection, question, contextMode, history }) {
      return {
        sessionId: String(sessionId || ''),
        selection: clampSelectionText(selection),
        question: clampSelectionText(question, 4000),
        contextMode: SELECTION_FOLLOWUP_MODES.includes(contextMode) ? contextMode : 'selection',
        history: (Array.isArray(history) ? history : []).flatMap((turn) => (
          turn && (turn.role === 'user' || turn.role === 'assistant') && typeof turn.text === 'string'
            ? [{ role: turn.role, text: turn.text.slice(-4000) }]
            : []
        )).slice(-20),
      }
    }

    function localeMessages() {
      return MESSAGES[t('demo.locale') === 'en' ? 'en' : 'zh']
    }

    async function consumeSelectionStream(response, append) {
      const framed = response.headers?.get?.('content-type')?.includes('application/x-ndjson')
      let pending = '', usage = null, done = false
      function consume(text) {
        if (!framed) return append(text)
        const lines = (pending + text).split('\n')
        pending = lines.pop()
        for (const line of lines) {
          if (!line.trim()) continue
          const event = JSON.parse(line)
          if (event.done) { usage = event.usage; done = true }
          else if (typeof event.text === 'string') append(event.text)
        }
      }
      if (response.body?.getReader) {
        const reader = response.body.getReader()
        const decoder = new TextDecoder()
        try {
          while (true) {
            const chunk = await reader.read()
            if (chunk.done) break
            consume(decoder.decode(chunk.value, { stream: true }))
          }
          consume(decoder.decode())
        } finally { reader.releaseLock() }
      } else consume(await response.text())
      if (framed && (!done || pending.trim())) throw new Error(localeMessages().failed)
      return usage
    }

    // No HTML injection, remote images or clickable model-supplied URLs.
    function renderSelectionMarkdown(doc, target, text) {
      target.replaceChildren()
      let code = null
      for (const line of text.split(/\r?\n/)) {
        if (/^\s*```/.test(line)) {
          code = code ? null : doc.createElement('pre')
          if (code) target.appendChild(code)
          continue
        }
        if (code) { code.append(line + '\n'); continue }
        const header = /^#{1,6}\s+/.test(line)
        const row = doc.createElement(header ? 'strong' : 'div')
        row.style.display = 'block'
        const value = line.replace(/^#{1,6}\s+/, '').replace(/^\s*[-*+]\s+/, '• ')
        if (!value) row.style.minHeight = '0.5em'
        for (const part of value.split(/(`[^`]+`|\*\*[^*]+\*\*)/g)) {
          const tag = part.startsWith('`') && part.endsWith('`') ? 'code' : part.startsWith('**') && part.endsWith('**') ? 'strong' : null
          if (!tag) { row.append(part); continue }
          const span = doc.createElement(tag)
          const trim = tag === 'code' ? 1 : 2
          span.textContent = part.slice(trim, -trim)
          row.appendChild(span)
        }
        target.appendChild(row)
      }
    }

    function ensureStyles(doc) {
      if (!doc.head || doc.getElementById(STYLE_ID)) return
      const style = doc.createElement('style')
      style.id = STYLE_ID
      style.textContent = `
    @keyframes dsh-twk-sf-in { from { opacity:0; transform:translateY(5px) scale(.98) } to { opacity:1; transform:translateY(0) scale(1) } }
    .dsh-twk-sf { position:fixed; z-index:2147483000; box-sizing:border-box; width:min(420px,calc(100vw - 24px)); max-height:calc(100vh - 24px); overflow:auto; padding:16px; border:1px solid var(--dsw-alias-border-l2,rgba(128,128,128,.24)); border-radius:20px; color:var(--dsw-alias-label-primary,inherit); background:var(--dsw-alias-bg-layer-2,#fff); box-shadow:var(--dsw-shadow-lv3,0 12px 32px rgba(0,0,0,.16)); font:14px/1.5 var(--dsw-font-family,system-ui,sans-serif); animation:dsh-twk-sf-in 150ms cubic-bezier(.22,1,.36,1); }
    .dsh-twk-sf[hidden],.dsh-twk-sf [hidden] { display:none; }
    .dsh-twk-sf header { display:flex; align-items:center; justify-content:space-between; gap:8px; font-weight:600; cursor:grab; user-select:none; touch-action:none }
    .dsh-twk-sf header:active { cursor:grabbing }
    .dsh-twk-sf [data-head-actions] { display:inline-flex; align-items:center; gap:6px; flex-shrink:0 }
    .dsh-twk-sf header button { width:28px; height:28px; min-height:28px; padding:0; border-radius:50%; display:inline-grid; place-items:center; cursor:pointer; color:var(--dsw-alias-label-secondary,inherit); transition:background-color 140ms ease,color 140ms ease,border-color 140ms ease }
    .dsh-twk-sf header button:hover { background:var(--dsw-alias-interactive-bg-hover,rgba(128,128,128,.12)); color:var(--dsw-alias-label-primary,inherit) }
    .dsh-twk-sf [data-pin][aria-pressed="true"] { color:var(--ds-accent-primary,#4d6bfe); border-color:color-mix(in srgb,var(--ds-accent-primary,#4d6bfe) 45%,transparent); background:color-mix(in srgb,var(--ds-accent-primary,#4d6bfe) 13%,transparent) }
    .dsh-twk-sf [data-usage] { font-size:11.5px; margin-top:6px; color:var(--dsw-alias-label-secondary,inherit); font-variant-numeric:tabular-nums }
    .dsh-twk-sf pre,.dsh-twk-sf code { font:12.5px/1.5 ui-monospace,monospace; background:#8882; padding:2px 4px; border-radius:5px }
    .dsh-twk-sf pre { padding:8px; overflow:auto }
    .dsh-twk-sf [data-quote] { max-height:74px; overflow:auto; margin:10px 0; padding:2px 10px; border-inline-start:3px solid var(--ds-accent-primary,#4d6bfe); font-size:13px; overflow-wrap:anywhere; white-space:pre-wrap }
    .dsh-twk-sf nav,.dsh-twk-sf footer { display:flex; flex-wrap:wrap; gap:6px; margin-top:10px }
    .dsh-twk-sf footer { flex-wrap:nowrap; justify-content:flex-end; align-items:center; gap:5px }
    .dsh-twk-sf [data-options] { display:flex; flex:1 1 auto; gap:5px; margin-inline-end:auto; min-width:0; flex-wrap:nowrap; align-items:center }
    .dsh-twk-sf select:hover:not(:disabled) { background-color:var(--dsw-alias-interactive-bg-hover,#8882) }
    .dsh-twk-sf option { background:var(--dsw-alias-bg-layer-2,Canvas); color:var(--dsw-alias-label-primary,CanvasText) }
    .dsh-twk-sf select:disabled { opacity:.6; cursor:default }
    .dsh-twk-sf button[data-send] { display:inline-flex; align-items:center; justify-content:center; gap:5px; flex-shrink:0; white-space:nowrap; color:white; background:var(--ds-accent-primary,#3655dd); border-color:transparent }
    .dsh-twk-sf button[data-stop] { flex-shrink:0; white-space:nowrap }
    .dsh-twk-sf nav button { font-size:12px; padding:4px 10px; min-height:30px }
    .dsh-twk-sf [data-error] { font-size:12px; overflow-wrap:anywhere }
    .dsh-twk-sf button { min-height:36px; padding:6px 11px; border:1px solid var(--dsw-alias-border-l2,rgba(128,128,128,.24)); border-radius:10px; color:inherit; background:transparent; cursor:pointer; font:inherit; }
    .dsh-twk-sf :is(button,textarea,select):focus-visible { outline:2px solid var(--dsw-focus-ring-color,#5686fe); outline-offset:2px; }
    .dsh-twk-sf textarea { display:block; box-sizing:border-box; width:100%; min-height:76px; max-height:180px; resize:vertical; padding:10px 12px; border:1px solid var(--dsw-alias-border-l2,rgba(128,128,128,.24)); border-radius:12px; color:inherit; background:transparent; font:inherit; }
    .dsh-twk-sf [data-answer] { max-height:210px; overflow:auto; white-space:pre-wrap; overflow-wrap:anywhere; margin:10px 0; }
    .dsh-twk-sf [data-speaker=user] { margin:8px 0 6px auto; padding:6px 10px; width:fit-content; max-width:88%; border-radius:10px; background:var(--dsw-alias-interactive-bg-hover,#8882); }
    .dsh-twk-sf [data-error] { color:var(--dsw-alias-state-error-primary,#b42318); }
    .dsh-twk-sf [data-active="true"] { color:var(--dsw-alias-label-primary,inherit); background:var(--dsw-alias-interactive-bg-hover,rgba(128,128,128,.12)); }
    @media(prefers-reduced-motion:reduce){.dsh-twk-sf{animation:none}.dsh-twk-sf select{transition:none}}
    `
      doc.head.appendChild(style)
    }

    function selectionAnchor(win) {
      const selection = win?.getSelection?.()
      if (!selection?.rangeCount) return null
      const range = selection.getRangeAt(0)
      const rects = range.getClientRects?.()
      const rect = rects?.length ? rects[rects.length - 1] : range.getBoundingClientRect?.()
      if (!rect || !(rect.width || rect.height)) return null
      return { left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom }
    }

    function sessionIdFrom(ctx) {
      const byId = serviceOf(ctx, 'sessions')?.list?.getSnapshot?.()?.byId
      const current = byId && Object.values(byId).find((row) => (row?.retainedBy?.mainView ?? 0) > 0)
      return typeof current?.id === 'string' ? current.id : ''
    }

    function readModelCatalog(ctx, sessionId) {
      const dirSnap = serviceOf(ctx, 'modelDirectories')?.directoryFor?.(sessionId)?.store?.getSnapshot?.()
      if (!dirSnap || typeof dirSnap !== 'object') return null
      const sel = dirSnap.current ?? dirSnap.selection ?? dirSnap.selected
      const current = sel?.provider && sel?.model ? { provider: sel.provider, model: sel.model } : null
      const groups = Array.isArray(dirSnap.groups)
        ? dirSnap.groups
        : (Array.isArray(dirSnap.providers) ? dirSnap.providers : (Array.isArray(dirSnap.catalog?.providers) ? dirSnap.catalog.providers : []))
      const models = []
      for (const g of groups) {
        const provider = g?.id || g?.provider
        if (!provider) continue
        const providerName = g?.name || provider
        for (const m of (Array.isArray(g?.models) ? g.models : [])) {
          const model = m?.id || m?.model
          if (!model) continue
          const rawEfforts = m?.reasoning?.efforts ?? m?.reasoning?.levels ?? m?.efforts
          const efforts = Array.isArray(rawEfforts)
            ? rawEfforts.flatMap((e) => {
              const id = typeof e === 'string' ? e : (e?.id ?? e?.value ?? '')
              return id ? [{ id, name: typeof e === 'string' ? id : (e?.name ?? e?.label ?? id) }] : []
            })
            : null
          models.push({ provider, providerName, model, name: m?.name || model, efforts })
        }
      }
      return { current, models }
    }

    function formatEffortLabel(id, customName) {
      if (id === 'lowest') return t('followups.lowestShort')
      if (id === 'inherit') return t('followups.inheritShort')
      if (customName) return customName
      const fallback = { low: t('followups.low'), medium: t('followups.medium'), high: t('followups.high') }
      return fallback[id] || id
    }

    function position(element, anchor, win, gap = 10, others = []) {
      const margin = 12
      const width = Math.min(420, Math.max(0, win.innerWidth - margin * 2))
      const height = Math.min(560, Math.max(0, win.innerHeight - margin * 2))
      let left = Math.max(margin, Math.min((anchor?.right ?? win.innerWidth - width - margin) + gap, win.innerWidth - width - margin))
      let top = Math.max(margin, Math.min((anchor?.bottom ?? win.innerHeight - height - margin) + gap, win.innerHeight - height - margin))
      for (let i = 0; i < 6; i++) {
        const clash = others.some((other) => {
          const ox = parseFloat(other.style.left)
          const oy = parseFloat(other.style.top)
          return Number.isFinite(ox) && Number.isFinite(oy) && Math.abs(ox - left) < 18 && Math.abs(oy - top) < 18
        })
        if (!clash) break
        left = Math.max(margin, Math.min(left + 24, win.innerWidth - width - margin))
        top = Math.max(margin, Math.min(top + 24, win.innerHeight - height - margin))
      }
      element.style.left = `${left}px`
      element.style.top = `${top}px`
      element.style.maxHeight = `${height}px`
    }

    function installSelectionFollowup(ctx, settingsStore, R = React) {
      if (!ctx || !settingsStore || typeof document === 'undefined' || !document.body || typeof serviceOf(ctx, 'slots')?.inject !== 'function') return () => {}
      const doc = document
      const win = window
      if (typeof win[CLEANUP_KEY] === 'function') { try { win[CLEANUP_KEY]() } catch { /* stale hot reload */ } }
      const slots = serviceOf(ctx, 'slots')
      let enabled = false
      let disposed = false
      let registration = null
      let topOrder = 0
      let remoteCatalog = null
      let remoteFetch = null
      const windows = new Set()
      const settings = () => followupOptions((settingsStore.getSnapshot?.() ?? settingsStore.get?.())?.selectionOptions, true)
      function strings() { return localeMessages() }

      function resolveCatalog(sessionId) {
        const local = readModelCatalog(ctx, sessionId)
        if (local?.models?.length) return local
        return remoteCatalog ? { current: local?.current || null, models: remoteCatalog } : local
      }

      function ensureRemoteCatalog() {
        if (remoteCatalog || remoteFetch || typeof win.fetch !== 'function') return
        remoteFetch = apiGet(PROMPT_POLISH_API, win.fetch.bind(win), win).then((res) => {
          if (Array.isArray(res?.models) && res.models.length) {
            remoteCatalog = res.models
            for (const w of windows) w.refreshModelChoices?.()
          }
        }).catch(() => {}).finally(() => { remoteFetch = null })
      }

      function createWindow(sessionId, selected, rect) {
        const text = clampSelectionText(selected)
        if (!sessionId || !text || !enabled || disposed) return null
        const opts = settings()
        const initialModelValue = opts.mode === 'custom' && opts.provider && opts.model
          ? JSON.stringify([opts.provider, opts.model])
          : ''
        const state = {
          sessionId, selection: text,
          contextMode: 'selection', history: [], controller: null, requestId: 0,
          phase: 'idle', error: '', asked: false, pinned: false, dragged: false,
          options: opts, effort: opts.effort, maxTokens: opts.maxTokens, modelValue: initialModelValue,
          effortSupported: true, anchor: rect,
        }
        state.contextMode = state.options.mode === 'cache' ? 'cache' : state.options.context

        const panel = doc.createElement('section')
        panel.className = 'dsh-twk-sf'
        panel.hidden = false
        panel.setAttribute('role', 'dialog')
        panel.style.zIndex = String(2147483000 + (++topOrder))
        panel.innerHTML = '<header data-header><span data-title></span><span data-head-actions><button data-pin type="button"></button><button data-close type="button"></button></span></header><div data-quote></div><nav data-modes></nav><div data-answer aria-live="polite"></div><textarea maxlength="4000" data-question></textarea><div data-usage></div><div data-error role="status"></div><footer data-actions></footer>'
        const $ = (selector) => panel.querySelector(selector)
        const header = $('[data-header]')
        const input = $('[data-question]')
        const thread = $('[data-answer]')
        const error = $('[data-error]')
        const stats = $('[data-usage]')
        const pinBtn = $('[data-pin]')
        const closeBtn = $('[data-close]')
        closeBtn.innerHTML = SF_CLOSE_ICON_SVG
        const overrides = doc.createElement('div')
        overrides.setAttribute('data-options', '')
        const modelCtrl = createDomSelect(doc, win, {
          ariaLabel: strings().modelLabel,
          maxWidth: 112,
          menuMinWidth: 210,
          size: 'sm',
          onChange: (val) => {
            state.modelValue = val
            syncEffortChoices(resolveCatalog(state.sessionId))
            renderLabels()
          },
        })
        modelCtrl.el.setAttribute('data-model', '')
        const effortCtrl = createDomSelect(doc, win, {
          ariaLabel: t('followups.effort'),
          maxWidth: 82,
          menuMinWidth: 136,
          size: 'sm',
          onChange: (val) => { state.effort = val },
        })
        effortCtrl.el.setAttribute('data-effort', '')
        const limitCtrl = createDomSelect(doc, win, {
          ariaLabel: t('followups.maxTokens'),
          maxWidth: 102,
          menuMinWidth: 132,
          size: 'sm',
          onChange: (val) => { state.maxTokens = Number(val) },
        })
        limitCtrl.el.setAttribute('data-limit', '')
        overrides.append(modelCtrl.el, effortCtrl.el, limitCtrl.el)

        function bringToFront() {
          panel.style.zIndex = String(2147483000 + (++topOrder))
        }

        function syncEffortChoices(catalog) {
          let target = catalog?.current || null
          if (state.modelValue) {
            try {
              const [provider, model] = JSON.parse(state.modelValue)
              if (provider && model) target = { provider, model }
            } catch { /* ignore */ }
          }
          const entry = target && catalog?.models?.find(m => m.provider === target.provider && m.model === target.model)
          let rawChoices
          if (entry && Array.isArray(entry.efforts)) {
            if (entry.efforts.length === 0) {
              state.effortSupported = false
              rawChoices = [['inherit', formatEffortLabel('inherit')]]
            } else {
              state.effortSupported = true
              const seen = new Set(['inherit'])
              rawChoices = [
                ['inherit', formatEffortLabel('inherit')],
                ...entry.efforts.flatMap(e => {
                  if (seen.has(e.id)) return []
                  seen.add(e.id)
                  return [[e.id, formatEffortLabel(e.id, e.name)]]
                }),
              ]
            }
          } else {
            state.effortSupported = true
            rawChoices = ['inherit', 'low', 'medium', 'high'].map(id => [id, formatEffortLabel(id)])
          }
          const ids = rawChoices.map(([id]) => id)
          if (!ids.includes(state.effort)) state.effort = ids.includes(state.options.effort) ? state.options.effort : 'inherit'
          effortCtrl.setGroups(
            [{ label: '', options: rawChoices.map(([id, label]) => ({ value: id, label })) }],
            state.effort,
            t('followups.effort'),
          )
        }

        function refreshModelChoices() {
          const words = strings()
          const catalog = resolveCatalog(state.sessionId)
          const currentEntry = catalog?.current && catalog.models?.find(m => m.provider === catalog.current.provider && m.model === catalog.current.model)
          const autoLabel = currentEntry ? `${words.modelAuto} (${currentEntry.name})` : words.modelAuto
          const groups = [{ label: '', options: [{ value: '', label: autoLabel }] }]
          const byProvider = new Map()
          const knownValues = new Set([''])
          for (const m of (catalog?.models || [])) {
            const value = JSON.stringify([m.provider, m.model])
            knownValues.add(value)
            const groupKey = m.providerName || m.provider
            let grp = byProvider.get(groupKey)
            if (!grp) {
              grp = { label: groupKey, options: [] }
              byProvider.set(groupKey, grp)
            }
            grp.options.push({ value, label: m.name || m.model })
          }
          for (const grp of byProvider.values()) groups.push(grp)
          if (state.modelValue && !knownValues.has(state.modelValue)) {
            try {
              const [, m] = JSON.parse(state.modelValue)
              groups[0].options.push({ value: state.modelValue, label: m })
            } catch { state.modelValue = '' }
          }
          modelCtrl.setGroups(groups, state.modelValue, words.modelLabel)
          syncEffortChoices(catalog)
          if (!catalog?.models?.length) ensureRemoteCatalog()
        }

        function resetOverrides() {
          refreshModelChoices()
          const caps = new Set([256, 512, 1024, 2048, 4096, 8192, 16384, 32768, state.options.maxTokens])
          limitCtrl.setGroups(
            [{ label: '', options: [...caps].sort((a, b) => a - b).map(n => ({ value: String(n), label: `${n} tokens` })) }],
            String(state.maxTokens),
            t('followups.maxTokens'),
          )
        }

        function renderLabels() {
          const words = strings()
          panel.setAttribute('aria-label', words.title)
          $('[data-title]').textContent = words.title
          input.placeholder = words.placeholder
          input.setAttribute('aria-label', words.placeholder)
          input.readOnly = state.phase === 'loading'
          const lockedByCache = state.contextMode === 'cache'
          modelCtrl.disabled = input.readOnly || lockedByCache
          modelCtrl.setValue(lockedByCache ? '' : state.modelValue)
          effortCtrl.disabled = input.readOnly || lockedByCache || !state.effortSupported
          effortCtrl.setValue(lockedByCache || !state.effortSupported ? 'inherit' : state.effort)
          limitCtrl.disabled = input.readOnly
          for (const button of $('[data-modes]').querySelectorAll('button')) {
            const mode = button.getAttribute('data-mode')
            button.hidden = mode === 'cache' && state.options?.mode !== 'cache'
            button.textContent = mode === 'cache' ? t('followups.cache') : words[mode]
            button.disabled = state.phase === 'loading'
            button.setAttribute('data-active', String(state.contextMode === mode))
            button.setAttribute('aria-pressed', String(state.contextMode === mode))
          }
          const actions = $('[data-actions]')
          const stop = actions.querySelector('[data-stop]')
          const send = actions.querySelector('[data-send]')
          stop.textContent = words.cancel
          stop.hidden = state.phase !== 'loading'
          send.hidden = !stop.hidden
          error.style.color = state.error ? '' : 'inherit'
          sendText.textContent = words.send
          send.setAttribute('aria-label', words.send)
          const pinLabel = state.pinned ? words.unpin : words.pin
          pinBtn.setAttribute('aria-pressed', String(state.pinned))
          pinBtn.setAttribute('title', pinLabel)
          pinBtn.setAttribute('aria-label', pinLabel)
          pinBtn.innerHTML = sfPinIconSvg(state.pinned)
          closeBtn.setAttribute('title', words.close)
          closeBtn.setAttribute('aria-label', words.close)
          error.textContent = state.phase === 'loading' ? words.loading : (state.error || '')
        }

        function cancel() {
          state.requestId++
          if (state.controller) state.controller.abort()
          state.controller = null
          if (state.phase === 'loading') state.phase = 'idle'
          renderLabels()
        }

        let dragCleanup = null
        function close() {
          dragCleanup?.()
          dragCleanup = null
          modelCtrl.dispose()
          effortCtrl.dispose()
          limitCtrl.dispose()
          cancel()
          panel.hidden = true
          panel.remove()
          windows.delete(winEntry)
        }

        const nav = $('[data-modes]')
        for (const mode of SELECTION_FOLLOWUP_MODES) {
          const button = doc.createElement('button')
          button.type = 'button'
          button.setAttribute('data-mode', mode)
          button.addEventListener('click', () => {
            if (state.phase === 'loading') return
            state.contextMode = mode
            renderLabels()
          })
          nav.appendChild(button)
        }
        const actions = $('[data-actions]')
        const stop = doc.createElement('button'); stop.type = 'button'; stop.setAttribute('data-stop', ''); stop.addEventListener('click', cancel)
        const send = doc.createElement('button'); send.type = 'button'; send.setAttribute('data-send', ''); send.addEventListener('click', () => { void submit() })
        const sendText = doc.createElement('span')
        const sendIcon = doc.createElement('span')
        sendIcon.setAttribute('aria-hidden', 'true')
        sendIcon.style.cssText = 'display:inline-flex;align-items:center'
        sendIcon.innerHTML = SF_SEND_ICON_SVG
        send.append(sendText, sendIcon)
        actions.append(overrides, stop, send)

        pinBtn.addEventListener('click', () => {
          state.pinned = !state.pinned
          renderLabels()
        })
        closeBtn.addEventListener('click', close)
        panel.addEventListener('pointerdown', bringToFront, true)

        header.addEventListener('pointerdown', (event) => {
          if (event.button !== 0 || event.target?.closest?.('button')) return
          event.preventDefault()
          bringToFront()
          const rectNow = panel.getBoundingClientRect?.()
          const parsedLeft = parseFloat(panel.style.left)
          const parsedTop = parseFloat(panel.style.top)
          const origLeft = Number.isFinite(parsedLeft) ? parsedLeft : (rectNow?.left ?? 0)
          const origTop = Number.isFinite(parsedTop) ? parsedTop : (rectNow?.top ?? 0)
          const startX = event.clientX
          const startY = event.clientY
          const width = rectNow?.width || Math.min(420, win.innerWidth - 24)
          const height = rectNow?.height || 200
          const onMove = (moveEvent) => {
            const margin = 12
            const maxLeft = Math.max(margin, win.innerWidth - width - margin)
            const maxTop = Math.max(margin, win.innerHeight - height - margin)
            const nextLeft = Math.max(margin, Math.min(origLeft + (moveEvent.clientX - startX), maxLeft))
            const nextTop = Math.max(margin, Math.min(origTop + (moveEvent.clientY - startY), maxTop))
            panel.style.left = `${nextLeft}px`
            panel.style.top = `${nextTop}px`
            state.dragged = true
          }
          const onUp = () => {
            dragCleanup?.()
            dragCleanup = null
          }
          dragCleanup = () => {
            doc.removeEventListener('pointermove', onMove, true)
            doc.removeEventListener('pointerup', onUp, true)
            doc.removeEventListener('pointercancel', onUp, true)
          }
          doc.addEventListener('pointermove', onMove, true)
          doc.addEventListener('pointerup', onUp, true)
          doc.addEventListener('pointercancel', onUp, true)
        })

        input.addEventListener('keydown', (event) => {
          if (event.key === 'Enter' && !event.shiftKey && !event.isComposing && event.keyCode !== 229) {
            event.preventDefault()
            void submit()
          }
        })

        async function submit() {
          if (state.phase === 'loading') return
          const words = strings()
          const request = createSelectionFollowupRequest({
            sessionId: state.sessionId,
            selection: state.selection,
            question: input.value,
            contextMode: state.contextMode,
            history: state.history,
          })
          if (!request.question) { state.error = words.empty; renderLabels(); return }
          if (!request.sessionId || !enabled) return
          if (state.contextMode === 'cache') {
            request.options = followupOptions({ ...state.options, mode: 'cache', effort: 'inherit', maxTokens: state.maxTokens }, true)
          } else if (state.modelValue) {
            let provider = '', model = ''
            try { [provider, model] = JSON.parse(state.modelValue) } catch { /* ignore */ }
            request.options = followupOptions({
              ...state.options, mode: 'custom', provider, model,
              effort: state.effortSupported ? state.effort : 'inherit',
              maxTokens: state.maxTokens,
            }, true)
          } else {
            request.options = followupOptions({
              ...state.options,
              mode: state.options.mode === 'custom' ? 'compact' : state.options.mode,
              provider: '', model: '',
              effort: state.effortSupported ? state.effort : 'inherit',
              maxTokens: state.maxTokens,
            }, true)
          }
          if (request.options.mode === 'custom' && (!request.options.provider || !request.options.model)) {
            state.error = t('followups.choose'); renderLabels(); return
          }
          request.streamFormat = 'ndjson'
          cancel()
          state.asked = true
          const requestId = ++state.requestId
          const controller = new AbortController()
          state.controller = controller
          state.phase = 'loading'
          stats.textContent = ''
          state.error = ''
          thread.replaceChildren()
          for (const entry of [...state.history, { role: 'user', text: request.question }]) {
            const row = doc.createElement('div')
            row.setAttribute('data-speaker', entry.role)
            if (entry.role === 'assistant') renderSelectionMarkdown(doc, row, entry.text)
            else row.textContent = entry.text
            thread.appendChild(row)
          }
          const answer = doc.createElement('div')
          thread.appendChild(answer)
          thread.scrollTop = thread.scrollHeight
          renderLabels()
          try {
            const fetcher = win.fetch?.bind(win) || globalThis.fetch
            if (typeof fetcher !== 'function') throw new Error(words.failed)
            const response = await fetcher(`${apiOrigin(win)}${SELECTION_FOLLOWUP_API}`, {
              method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(request), signal: controller.signal,
            })
            if (requestId !== state.requestId || state.sessionId !== request.sessionId) return
            if (!response.ok) {
              const payload = await response.json().catch(() => null)
              throw new Error(payload?.error || words.failed)
            }
            const usage = await consumeSelectionStream(response, text => {
              if (requestId !== state.requestId || !text) return
              const follow = thread.scrollHeight - thread.scrollTop - thread.clientHeight < 24
              answer.append(text)
              if (follow) thread.scrollTop = thread.scrollHeight
            })
            if (requestId !== state.requestId || state.sessionId !== request.sessionId) return
            state.history = [...state.history, { role: 'user', text: request.question }, { role: 'assistant', text: answer.textContent }].slice(-20)
            stats.textContent = followupUsageLabel(usage)
            renderSelectionMarkdown(doc, answer, answer.textContent)
            state.phase = 'idle'
            state.controller = null
            input.value = ''
            renderLabels()
          } catch (cause) {
            if (requestId !== state.requestId) return
            state.controller = null
            state.phase = cause?.name === 'AbortError' ? 'idle' : 'error'
            state.error = cause?.name === 'AbortError' ? '' : (cause?.message || words.failed)
            renderLabels()
          }
        }

        function reposition() {
          if (state.dragged) {
            const margin = 12
            const width = Math.min(420, Math.max(0, win.innerWidth - margin * 2))
            const height = Math.min(560, Math.max(0, win.innerHeight - margin * 2))
            const left = parseFloat(panel.style.left) || margin
            const top = parseFloat(panel.style.top) || margin
            panel.style.left = `${Math.max(margin, Math.min(left, win.innerWidth - width - margin))}px`
            panel.style.top = `${Math.max(margin, Math.min(top, win.innerHeight - height - margin))}px`
            panel.style.maxHeight = `${height}px`
          } else {
            position(panel, state.anchor, win)
          }
        }

        $('[data-quote]').textContent = text
        resetOverrides()
        const winEntry = { panel, state, input, close, reposition, refreshModelChoices }
        const otherPanels = [...windows].map(w => w.panel)
        doc.body.append(panel)
        position(panel, state.anchor, win, 10, otherPanels)
        windows.add(winEntry)
        renderLabels()
        input.focus({ preventScroll: true })
        return winEntry
      }

      const isSticky = w => w.state.asked || w.state.pinned

      function presentSelection(sessionId, selected, rect) {
        for (const w of [...windows]) {
          if (!isSticky(w) && w.state.phase !== 'loading' && !w.input.value.trim()) w.close()
        }
        createWindow(sessionId, selected, rect)
      }

      function onPointerDown(event) {
        if (event.target?.closest?.('.dsh-tk-select-menu')) return
        for (const w of [...windows]) {
          if (!isSticky(w) && !w.panel.contains(event.target) && w.state.phase !== 'loading' && !w.input.value.trim()) {
            w.close()
          }
        }
      }
      function repositionAll() {
        for (const w of windows) w.reposition()
      }
      function onKeyDown(event) {
        if (event.key !== 'Escape') return
        if (doc.querySelector?.('.dsh-tk-select-menu')) return
        for (const w of [...windows]) {
          if (!isSticky(w)) w.close()
        }
      }
      function SelectionAction(props) {
        return R.createElement('button', {
          type: 'button', 'aria-label': strings().title,
          style: { background: 'transparent', border: 0, cursor: 'pointer', color: 'inherit', padding: '5px 10px', fontSize: 13 },
          onPointerDown: event => event.preventDefault(),
          onClick: () => {
            const text = props.readText()
            const rect = selectionAnchor(win)
            props.clearSelection()
            props.dismiss()
            if (text) presentSelection(props.sessionId, text, rect)
          },
        }, strings().ask)
      }
      function enableEntry() {
        ensureStyles(doc)
        const name = 'conversation.chat.selection-actions'
        try {
          registration = slots.inject(name, () => slots.register({ name, id: 'tweakeroo-selection-followup', order: 30 }, SelectionAction))
        } catch {
          doc.getElementById(STYLE_ID)?.remove()
          return
        }
        doc.addEventListener('pointerdown', onPointerDown, true)
        doc.addEventListener('keydown', onKeyDown, true)
        win.addEventListener('resize', repositionAll)
      }
      function disableEntry() {
        if (typeof registration === 'function') registration()
        registration = null
        doc.removeEventListener('pointerdown', onPointerDown, true)
        doc.removeEventListener('keydown', onKeyDown, true)
        win.removeEventListener('resize', repositionAll)
        for (const w of [...windows]) w.close()
        doc.getElementById(STYLE_ID)?.remove()
      }
      function sameOptions(a, b) {
        if (a === b) return true
        if (!a || !b) return false
        return a.mode === b.mode && a.context === b.context && a.effort === b.effort &&
          a.maxTokens === b.maxTokens && a.timeout === b.timeout &&
          a.provider === b.provider && a.model === b.model
      }
      function sync() {
        const snapshot = settingsStore.get?.() ?? settingsStore.getSnapshot?.()
        const nextEnabled = snapshot?.selectionFollowup === true
        const nextOpts = settings()
        for (const w of [...windows]) {
          if (!isSticky(w) && !sameOptions(w.state.options, nextOpts)) w.close()
        }
        if (nextEnabled === enabled || disposed) return
        enabled = nextEnabled
        if (enabled) enableEntry()
        else disableEntry()
      }
      const unsubscribe = settingsStore.subscribe?.(sync) || (() => {})
      const sessions = serviceOf(ctx, 'sessions')
      const unsubscribeSessions = sessions?.list?.subscribe?.(() => {
        const activeId = sessionIdFrom(ctx)
        for (const w of [...windows]) {
          if (!isSticky(w) && w.state.sessionId && activeId !== w.state.sessionId) w.close()
        }
      }) || (() => {})
      const dispose = () => {
        if (disposed) return
        disposed = true
        unsubscribe()
        unsubscribeSessions()
        if (enabled) disableEntry()
        else for (const w of [...windows]) w.close()
        doc.getElementById(STYLE_ID)?.remove()
        if (win[CLEANUP_KEY] === dispose) win[CLEANUP_KEY] = null
      }
      sync()
      win[CLEANUP_KEY] = dispose
      return dispose
    }

    // --- src/client/features/smooth-stream.js ---
    // Standalone built-in smooth-streaming engine for dsh-tweakeroo.
    // Assistant-step takeover and restoration: see THIRD_PARTY_NOTICES.md.
    // - Adaptive rAF typewriter pacing on `conversation.chat.node` (`assistant-step`)
    // - CSS Custom Highlight API logarithmic fade-in (zero DOM mutation)
    // - Optional spring-damped bottom follow scroll (yields immediately when user scrolls up)
    // - Thinking block running/settled fold control & reduced-motion preference
    // - Default OFF (`enabled: false`): zero cost and zero slot swap until enabled.

    const TWEAKEROO_SMOOTH_STREAM_KEY = 'dsh-tweakeroo:smooth-stream'

    const DEFAULT_SMOOTH_STREAM_SETTINGS = Object.freeze({
      enabled: false,
      preset: 'balanced',
      logarithmicFade: true,
      controlScroll: false,
      thinkRunning: 'expanded',
      thinkSettled: 'collapsed',
      motionPreference: 'auto',
    })

    const PRESET_CPS = Object.freeze({
      realtime: 240,
      balanced: 115,
      silky: 65,
    })

    const FADE_BUCKETS = 12
    const FADE_DURATION_MS = 280
    const FADE_STYLE_ATTR = 'data-dsh-tweakeroo-fade-style'

    function normalizeSmoothStreamSettings(p) {
      if (!p || typeof p !== 'object') return { ...DEFAULT_SMOOTH_STREAM_SETTINGS }
      return {
        enabled: p.enabled === true,
        preset: p.preset === 'realtime' || p.preset === 'balanced' || p.preset === 'silky'
          ? p.preset
          : DEFAULT_SMOOTH_STREAM_SETTINGS.preset,
        logarithmicFade: typeof p.logarithmicFade === 'boolean'
          ? p.logarithmicFade
          : DEFAULT_SMOOTH_STREAM_SETTINGS.logarithmicFade,
        controlScroll: p.controlScroll === true,
        thinkRunning: p.thinkRunning === 'collapsed' ? 'collapsed' : 'expanded',
        thinkSettled: p.thinkSettled === 'expanded' ? 'expanded' : 'collapsed',
        motionPreference: p.motionPreference === 'force-smooth' || p.motionPreference === 'force-reduced'
          ? p.motionPreference
          : 'auto',
      }
    }

    /**
     * Parse serialized smooth-stream preferences, falling back to defaults.
     */
    function parseSmoothStreamSettings(raw) {
      if (typeof raw !== 'string' || raw.trim() === '') return { ...DEFAULT_SMOOTH_STREAM_SETTINGS }
      try {
        return normalizeSmoothStreamSettings(JSON.parse(raw))
      } catch {
        return { ...DEFAULT_SMOOTH_STREAM_SETTINGS }
      }
    }

    function createSmoothStreamStore(storage, win) {
      let current = (() => {
        if (!storage || typeof storage.getItem !== 'function') return { ...DEFAULT_SMOOTH_STREAM_SETTINGS }
        try {
          return parseSmoothStreamSettings(storage.getItem(TWEAKEROO_SMOOTH_STREAM_KEY))
        } catch {
          return { ...DEFAULT_SMOOTH_STREAM_SETTINGS }
        }
      })()
      const listeners = new Set()

      function emit() {
        for (const fn of [...listeners]) {
          try { fn() } catch { /* isolate */ }
        }
      }

      function update(patch) {
        if (!patch || typeof patch !== 'object') return
        const next = normalizeSmoothStreamSettings({ ...current, ...patch })
        const changed = Object.keys(DEFAULT_SMOOTH_STREAM_SETTINGS).some((k) => next[k] !== current[k])
        if (!changed) return
        current = next
        if (storage && typeof storage.setItem === 'function') {
          try { storage.setItem(TWEAKEROO_SMOOTH_STREAM_KEY, JSON.stringify(current)) } catch { /* ignore */ }
        }
        emit()
      }

      const onStorage = (event) => {
        if (event?.key !== TWEAKEROO_SMOOTH_STREAM_KEY) return
        const next = parseSmoothStreamSettings(event.newValue)
        const changed = Object.keys(DEFAULT_SMOOTH_STREAM_SETTINGS).some((k) => next[k] !== current[k])
        if (!changed) return
        current = next
        emit()
      }
      win?.addEventListener?.('storage', onStorage)

      return {
        getSnapshot: () => current,
        subscribe: (fn) => {
          listeners.add(fn)
          return () => { listeners.delete(fn) }
        },
        update,
        dispose: () => {
          win?.removeEventListener?.('storage', onStorage)
          listeners.clear()
        },
      }
    }

    function advanceRevealCount(shown, target, dtMs, preset) {
      if (shown >= target) return target
      const baseCps = PRESET_CPS[preset] ?? PRESET_CPS.balanced
      const backlog = target - shown
      // Adaptive catch-up pressure: smoothly accelerates when network chunks burst.
      const adaptiveCps = baseCps + Math.min(720, backlog * 2.4)
      const step = Math.max(1, Math.round((adaptiveCps * Math.min(50, Math.max(4, dtMs))) / 1000))
      return Math.min(target, shown + step)
    }

    const STREAM_FADE_CHARS = 18

    function streamFadeBucket(elapsed) {
      return Math.floor(Math.min(1, elapsed / FADE_DURATION_MS) * (FADE_BUCKETS - 1))
    }

    function streamFadeAlpha(bucket) {
      return Math.log1p(bucket / (FADE_BUCKETS - 1) * 9) / Math.log(10)
    }

    function ensureFadeStylesheet() {
      if (typeof document === 'undefined' || !document.head) return
      if (document.head.querySelector(`style[${FADE_STYLE_ATTR}]`)) return
      const rules = []
      for (let i = 0; i < FADE_BUCKETS; i++) {
        // Logarithmic ease-out alpha curve for silky word emergence.
        const alphaPct = (streamFadeAlpha(i) * 100).toFixed(2)
        rules.push(
          `.dsh-tweakeroo-smooth-scope::highlight(tweakeroo-fade-${i}), .dsh-tweakeroo-smooth-scope *::highlight(tweakeroo-fade-${i}) { color: color-mix(in srgb, currentColor ${alphaPct}%, transparent); }`,
        )
      }
      const style = document.createElement('style')
      style.setAttribute(FADE_STYLE_ATTR, '1')
      style.textContent = rules.join('\n')
      document.head.appendChild(style)
    }

    function removeFadeStylesheet() {
      if (typeof document === 'undefined' || !document.head) return
      document.head.querySelectorAll(`style[${FADE_STYLE_ATTR}]`).forEach((el) => el.remove())
      if (typeof CSS !== 'undefined' && CSS.highlights) {
        for (let i = 0; i < FADE_BUCKETS; i++) {
          try { CSS.highlights.delete(`tweakeroo-fade-${i}`) } catch { /* ignore */ }
        }
      }
    }

    function findScrollContainer(el) {
      let cur = el?.parentElement
      while (cur) {
        const style = typeof getComputedStyle === 'function' ? getComputedStyle(cur) : null
        if (style && /(auto|scroll)/.test(style.overflowY) && cur.scrollHeight > cur.clientHeight + 8) {
          return cur
        }
        cur = cur.parentElement
      }
      return null
    }

    function findLastTextNode(root) {
      let node = root
      while (node) {
        if (node.nodeType === 3) {
          if (node.nodeValue && node.nodeValue.length > 0) return node
        } else if (node.lastChild) {
          node = node.lastChild
          continue
        }
        while (node && node !== root && !node.previousSibling) {
          node = node.parentNode
        }
        if (!node || node === root) return null
        node = node.previousSibling
      }
      return null
    }

    function isMotionReduced(preference) {
      if (preference === 'force-smooth') return false
      if (preference === 'force-reduced') return true
      return typeof window !== 'undefined'
        && typeof window.matchMedia === 'function'
        && window.matchMedia('(prefers-reduced-motion: reduce)').matches === true
    }

    function createSmoothedAssistantWrapper(Inner, smoothStore) {
      if (!React || typeof React.createElement !== 'function') return Inner
      const h = React.createElement

      return function TweakerooSmoothedAssistantStep(props) {
        const prefs = typeof React.useSyncExternalStore === 'function'
          ? React.useSyncExternalStore(smoothStore.subscribe, smoothStore.getSnapshot)
          : smoothStore.getSnapshot()

        const node = props?.node
        const data = node?.data
        const blocks = Array.isArray(data?.blocks) ? data.blocks : null
        const streaming = data?.status === 'streaming'
        const tailIndex = blocks && blocks.length > 0 ? blocks.length - 1 : -1
        const tailBlock = tailIndex >= 0 ? blocks[tailIndex] : null
        const isTextTail = tailBlock && (tailBlock.kind === 'text' || tailBlock.kind === 'reasoning') && typeof tailBlock.text === 'string'
        const targetText = isTextTail ? tailBlock.text : ''

        const reduced = isMotionReduced(prefs.motionPreference)
        const activeSmoothing = prefs.enabled === true && !reduced && isTextTail && streaming

        const shownRef = React.useRef(targetText.length)
        const targetLenRef = React.useRef(targetText.length)
        const tailIdRef = React.useRef(`${node?.id ?? ''}:${tailIndex}`)
        const [, setTick] = React.useState(0)
        const rootRef = React.useRef(null)
        const scrollerRef = React.useRef(null)
        const rafRunningRef = React.useRef(false)
        const activeFadeBucketRef = React.useRef(-1)
        const prevStreamingRef = React.useRef(streaming)
        const fadeStartRef = React.useRef(0)
        const fadeTextNodeRef = React.useRef(null)
        const fadeWakeRef = React.useRef(null)
        const lastFadeShownRef = React.useRef(-1)

        targetLenRef.current = targetText.length
        const currentTailId = `${node?.id ?? ''}:${tailIndex}`
        if (tailIdRef.current !== currentTailId) {
          tailIdRef.current = currentTailId
          shownRef.current = activeSmoothing ? 0 : targetText.length
          scrollerRef.current = null
        } else if (!activeSmoothing || targetText.length < shownRef.current) {
          shownRef.current = targetText.length
        }

        // 1. Adaptive rAF typewriter pacing (single continuous loop while catching up;
        //    caches scroll container to avoid getComputedStyle() per frame).
        const needsCatchUp = activeSmoothing && shownRef.current < targetText.length
        React.useEffect(() => {
          if (!needsCatchUp) return
          let rafId = 0
          let lastTs = performance.now()
          let lastRenderTs = 0
          rafRunningRef.current = true
          // Cap React re-renders to ~45fps on very long messages to keep Markdown/highlight snappy.
          const minFrameMs = targetLenRef.current > 4000 ? 28 : 16

          const step = (ts) => {
            const dt = ts - lastTs
            lastTs = ts
            const targetLen = targetLenRef.current
            const nextShown = advanceRevealCount(shownRef.current, targetLen, dt, prefs.preset)
            if (nextShown !== shownRef.current && (ts - lastRenderTs >= minFrameMs || nextShown >= targetLen)) {
              shownRef.current = nextShown
              lastRenderTs = ts
              setTick((n) => (n + 1) % 1000000)
            }
            if (prefs.controlScroll && rootRef.current) {
              let scroller = scrollerRef.current
              if (!scroller || !scroller.isConnected) {
                scroller = findScrollContainer(rootRef.current)
                scrollerRef.current = scroller
              }
              if (scroller) {
                const distFromBottom = scroller.scrollHeight - scroller.clientHeight - scroller.scrollTop
                // Only glide if the user hasn't scrolled away (> 140px up).
                if (distFromBottom > 2 && distFromBottom < 140) {
                  scroller.scrollTop += Math.max(1, distFromBottom * 0.25)
                }
              }
            }
            if (shownRef.current < targetLenRef.current) {
              rafId = requestAnimationFrame(step)
            } else {
              rafRunningRef.current = false
            }
          }

          rafId = requestAnimationFrame(step)
          return () => {
            rafRunningRef.current = false
            if (rafId) cancelAnimationFrame(rafId)
          }
        }, [needsCatchUp, prefs.preset, prefs.controlScroll])

        // 2. Logarithmic fade via CSS Custom Highlight API on tail text node.
        //    Single persistent rAF loop while streaming; wakes on reveal progress and
        //    goes idle after FADE_DURATION_MS without tearing down useEffect per tick.
        const fadeEnabled = activeSmoothing && prefs.logarithmicFade
        if (fadeEnabled && lastFadeShownRef.current !== shownRef.current) {
          lastFadeShownRef.current = shownRef.current
          fadeStartRef.current = typeof performance !== 'undefined' ? performance.now() : Date.now()
          fadeTextNodeRef.current = null
          fadeWakeRef.current?.()
        } else if (!fadeEnabled) {
          lastFadeShownRef.current = -1
        }
        React.useEffect(() => {
          if (!fadeEnabled) return
          if (typeof CSS === 'undefined' || !CSS.highlights || typeof Highlight !== 'function') return
          const root = rootRef.current
          if (!root) return
          ensureFadeStylesheet()

          let rafId = 0
          let running = false
          const range = typeof document !== 'undefined' && document.createRange ? document.createRange() : null
          const clearPrevBucket = () => {
            if (activeFadeBucketRef.current >= 0) {
              try { CSS.highlights.delete(`tweakeroo-fade-${activeFadeBucketRef.current}`) } catch { /* ignore */ }
              activeFadeBucketRef.current = -1
            }
          }

          const animateFade = (ts) => {
            running = false
            let lastTextNode = fadeTextNodeRef.current
            if (!lastTextNode || !lastTextNode.isConnected) {
              lastTextNode = findLastTextNode(root)
              fadeTextNodeRef.current = lastTextNode
            }
            const len = lastTextNode?.nodeValue?.length || 0
            const fadeChars = Math.min(len, STREAM_FADE_CHARS)
            const elapsed = ts - fadeStartRef.current
            if (lastTextNode && fadeChars > 0 && elapsed < FADE_DURATION_MS && lastTextNode.isConnected) {
              const bucket = streamFadeBucket(elapsed)
              if (bucket !== activeFadeBucketRef.current) {
                clearPrevBucket()
                try {
                  const r = range || document.createRange()
                  r.setStart(lastTextNode, Math.max(0, len - fadeChars))
                  r.setEnd(lastTextNode, len)
                  CSS.highlights.set(`tweakeroo-fade-${bucket}`, new Highlight(r))
                  activeFadeBucketRef.current = bucket
                } catch {
                  // Ignore detached range errors.
                }
              }
              running = true
              rafId = requestAnimationFrame(animateFade)
            } else {
              clearPrevBucket()
            }
          }

          const wake = () => {
            if (!running) {
              running = true
              rafId = requestAnimationFrame(animateFade)
            }
          }
          fadeWakeRef.current = wake
          wake()
          return () => {
            fadeWakeRef.current = null
            if (rafId) cancelAnimationFrame(rafId)
            clearPrevBucket()
          }
        }, [fadeEnabled])

        // 3. Thinking disclosure fold policy on stream start/end.
        React.useEffect(() => {
          const wasStreaming = prevStreamingRef.current
          prevStreamingRef.current = streaming
          if (!prefs.enabled || !rootRef.current) return
          const desired = streaming
            ? (!wasStreaming ? prefs.thinkRunning : null)
            : (wasStreaming ? prefs.thinkSettled : null)
          if (!desired) return
          const triggers = rootRef.current.querySelectorAll('button[aria-expanded]')
          for (const btn of triggers) {
            const isExpanded = btn.getAttribute('aria-expanded') === 'true'
            if ((desired === 'expanded' && !isExpanded) || (desired === 'collapsed' && isExpanded)) {
              btn.click()
            }
          }
        }, [streaming, prefs.enabled, prefs.thinkRunning, prefs.thinkSettled])

        const effectiveProps = React.useMemo(() => {
          if (!activeSmoothing || shownRef.current >= targetText.length || !blocks) return props
          const nextBlocks = blocks.slice()
          nextBlocks[tailIndex] = { ...tailBlock, text: targetText.slice(0, shownRef.current) }
          return {
            ...props,
            node: {
              ...node,
              data: { ...data, blocks: nextBlocks },
            },
          }
        }, [props, activeSmoothing, blocks, tailIndex, tailBlock, targetText, shownRef.current, node, data])

        return h(
          'div',
          { ref: rootRef, className: prefs.logarithmicFade ? 'dsh-tweakeroo-smooth-scope' : undefined },
          h(Inner, effectiveProps),
        )
      }
    }

    function installSmoothStreamEngine(ctx, smoothStore) {
      const slots = serviceOf(ctx, 'slots')
      if (!slots || typeof slots.inject !== 'function' || typeof slots.entries !== 'function') {
        return () => {}
      }

      let disposed = false
      let restoreSwap = null

      function syncTakeover() {
        if (disposed) return
        const enabled = smoothStore.getSnapshot().enabled === true
        if (!enabled) {
          if (restoreSwap) {
            const r = restoreSwap
            restoreSwap = null
            r()
          }
          removeFadeStylesheet()
          return
        }
        if (restoreSwap) return
        const entries = slots.entries('conversation.chat.node') || []
        const target = entries.find((entry) => entry?.options?.key === 'assistant-step' && isReactComponent(entry.component))
        if (!target) return

        const originalComponent = target.component
        const wrappedComponent = createSmoothedAssistantWrapper(originalComponent, smoothStore)
        target.component = wrappedComponent
        restoreSwap = () => {
          if (target.component === wrappedComponent) {
            target.component = originalComponent
          }
        }
      }

      const unsubSlotInject = slots.inject('conversation.chat.node', () => {
        syncTakeover()
        return () => {
          if (restoreSwap) {
            const r = restoreSwap
            restoreSwap = null
            r()
          }
        }
      })
      const offChanged = typeof ctx?.on === 'function'
        ? ctx.on('slots/changed', (key) => {
          if (key === 'conversation.chat.node') syncTakeover()
        })
        : () => {}
      const unsubStore = smoothStore.subscribe(syncTakeover)
      syncTakeover()

      return () => {
        if (disposed) return
        disposed = true
        unsubStore()
        if (typeof offChanged === 'function') offChanged()
        if (typeof unsubSlotInject === 'function') unsubSlotInject()
        if (restoreSwap) {
          const r = restoreSwap
          restoreSwap = null
          r()
        }
        removeFadeStylesheet()
      }
    }

    // --- src/client/features/notify-sound.js ---
    // Desktop Notifications & Sound Manager engine for dsh-tweakeroo.
    //
    // - Default OFF: all desktop notifications disabled and all 3 sound slots set to 'none'.
    // - Zero-cost when disabled: does not subscribe to uiSession.sessionStatus until at least
    //   one notification or sound slot is active.
    // - Monitors DSH `uiSession.sessionStatus` for:
    //   1. Turn completion (`running: true -> false`)
    //   2. Permission approval requests (`pendingInteraction` kind approval)
    //   3. User questions (`pendingInteraction` kind question)
    // - Built-in Web Audio API synthesized chimes + custom local audio files (~/.dsh/tweakeroo/sounds/).


    const TWEAKEROO_NOTIFY_SOUND_KEY = 'dsh-tweakeroo:notify-sound'
    const SOUNDS_API_ROUTE = '/plugins/tweakeroo/sounds'
    const TASKBAR_BADGE_API_ROUTE = '/plugins/tweakeroo/taskbar-badge'

    function supportsTaskbarFlash(win = globalThis.window) {
      return !!win?.__DSH_HOST_PATHS__ && /^Win/i.test(win.navigator?.platform ?? '')
    }

    function requestTaskbarFlash(event) {
      if (supportsTaskbarFlash()) void apiPost('/plugins/tweakeroo/taskbar-flash', { event }).catch(() => {})
    }

    function requestTaskbarBadge(count, cancelDemo = false) {
      if (!supportsTaskbarFlash()) return Promise.resolve({ ok: false, supported: false })
      return apiPost(TASKBAR_BADGE_API_ROUTE, { action: 'set', count, cancelDemo }).catch(() => null)
    }

    function requestTaskbarBadgeDemo() {
      if (!supportsTaskbarFlash()) return Promise.resolve({ ok: false, supported: false })
      return apiPost(TASKBAR_BADGE_API_ROUTE, { action: 'demo' }).catch(() => ({ ok: false, supported: false }))
    }

    const BUILTIN_SOUND_IDS = Object.freeze([
      'none',
      'chime',
      'ding-dong',
      'droplet',
      'marimba',
      'alert',
      'bell',
    ])

    const DEFAULT_NOTIFY_SOUND_SETTINGS = Object.freeze({
      taskbarBadge: false,
      turnCompleteFlash: false,
      approvalFlash: false,
      questionFlash: false,
      turnCompleteNotify: 'off', // 'off' | 'unfocused' | 'always'
      approvalNotify: 'off',     // 'off' | 'unfocused' | 'always'
      questionNotify: 'off',     // 'off' | 'unfocused' | 'always'
      soundTrigger: 'always', // 'off' | 'unfocused' | 'always'
      soundVolume: 0.7,
      soundTurnComplete: 'none',
      soundApproval: 'none',
      soundQuestion: 'none',
    })

    function sanitizeNotifyMode(val) {
      if (val === 'unfocused' || val === 'always') return val
      if (val === true) return 'always'
      return 'off'
    }

    function sanitizeSoundTrigger(val) {
      if (val === 'off' || val === 'unfocused' || val === 'always') return val
      return 'always'
    }

    function sanitizeSoundId(val) {
      if (typeof val !== 'string') return 'none'
      const s = val.trim()
      if (BUILTIN_SOUND_IDS.includes(s)) return s
      if (s.startsWith('custom:') && s.length > 7) return s
      return 'none'
    }

    function normalizeNotifySoundSettings(parsed) {
      if (!parsed || typeof parsed !== 'object') return { ...DEFAULT_NOTIFY_SOUND_SETTINGS }
      const vol = Number(parsed.soundVolume)
      return {
        taskbarBadge: parsed.taskbarBadge === true,
        turnCompleteNotify: sanitizeNotifyMode(parsed.turnCompleteNotify),
        approvalNotify: sanitizeNotifyMode(parsed.approvalNotify),
        questionNotify: sanitizeNotifyMode(parsed.questionNotify),
        turnCompleteFlash: parsed.turnCompleteFlash === true,
        approvalFlash: parsed.approvalFlash === true,
        questionFlash: parsed.questionFlash === true,
        soundTrigger: sanitizeSoundTrigger(parsed.soundTrigger),
        soundVolume: Number.isFinite(vol) ? Math.max(0, Math.min(1, vol)) : 0.7,
        soundTurnComplete: sanitizeSoundId(parsed.soundTurnComplete),
        soundApproval: sanitizeSoundId(parsed.soundApproval),
        soundQuestion: sanitizeSoundId(parsed.soundQuestion),
      }
    }

    /**
     * Parse serialized notification and sound preferences, falling back to defaults.
     */
    function parseNotifySoundSettings(raw) {
      if (!raw || typeof raw !== 'string') return { ...DEFAULT_NOTIFY_SOUND_SETTINGS }
      try {
        return normalizeNotifySoundSettings(JSON.parse(raw))
      } catch {
        return { ...DEFAULT_NOTIFY_SOUND_SETTINGS }
      }
    }

    function hasAnyNotifyOrSoundEnabled(cfg) {
      if (!cfg) return false
      const soundActive = cfg.soundTrigger !== 'off' && (
        cfg.soundTurnComplete !== 'none'
        || cfg.soundApproval !== 'none'
        || cfg.soundQuestion !== 'none'
      )
      return cfg.taskbarBadge === true
        || cfg.turnCompleteNotify !== 'off'
        || cfg.approvalNotify !== 'off'
        || cfg.questionNotify !== 'off'
        || cfg.turnCompleteFlash || cfg.approvalFlash || cfg.questionFlash
        || soundActive
    }

    function createNotifySoundStore(storage, win) {
      let current = (() => {
        if (!storage || typeof storage.getItem !== 'function') return { ...DEFAULT_NOTIFY_SOUND_SETTINGS }
        try {
          return parseNotifySoundSettings(storage.getItem(TWEAKEROO_NOTIFY_SOUND_KEY))
        } catch {
          return { ...DEFAULT_NOTIFY_SOUND_SETTINGS }
        }
      })()

      const listeners = new Set()
      const notify = () => {
        for (const fn of listeners) {
          try { fn() } catch { /* ignore */ }
        }
      }

      function update(patch) {
        const merged = normalizeNotifySoundSettings({ ...current, ...(patch || {}) })
        if (JSON.stringify(merged) === JSON.stringify(current)) return current
        current = merged
        if (storage && typeof storage.setItem === 'function') {
          try { storage.setItem(TWEAKEROO_NOTIFY_SOUND_KEY, JSON.stringify(current)) } catch { /* ignore */ }
        }
        notify()
        return current
      }

      function onStorage(event) {
        if (event?.key !== TWEAKEROO_NOTIFY_SOUND_KEY) return
        const next = parseNotifySoundSettings(event.newValue)
        if (JSON.stringify(next) === JSON.stringify(current)) return
        current = next
        notify()
      }

      if (win && typeof win.addEventListener === 'function') {
        win.addEventListener('storage', onStorage)
      }

      return {
        getSnapshot() { return current },
        subscribe(fn) {
          listeners.add(fn)
          return () => { listeners.delete(fn) }
        },
        update,
        dispose() {
          if (win && typeof win.removeEventListener === 'function') {
            win.removeEventListener('storage', onStorage)
          }
          listeners.clear()
        },
      }
    }

    function classifyPendingInteraction(interaction) {
      if (!interaction || typeof interaction !== 'object') return null
      const kind = String(interaction.kind || '').toLowerCase()
      const ctor = String(interaction.constructor?.name || '').toLowerCase()
      if (kind.includes('approval') || ctor.includes('approval') || typeof interaction.toolName === 'string') {
        return 'approval'
      }
      if (kind.includes('question') || kind.includes('plan') || ctor.includes('question') || Array.isArray(interaction.questions)) {
        return 'question'
      }
      return null
    }

    function resolveViewingMainSessionId(byId) {
      if (!byId || typeof byId !== 'object') return null
      let session = Object.values(byId).find((row) => (row?.retainedBy?.mainView ?? 0) > 0)
      const seen = new Set()
      while (
        session
        && (session.origin === 'subagent' || session.origin === 'side')
        && session.parentId !== undefined
        && !seen.has(session.id)
      ) {
        seen.add(session.id)
        const parent = byId[session.parentId]
        if (parent === undefined) break
        session = parent
      }
      return session?.id ?? null
    }

    /**
     * Count distinct visible main sessions that are natively unread (`completionUnread`)
     * or awaiting a pending interaction (`approval` / `question`), excluding archived,
     * subagent/side sessions, and pending interactions in the currently focused session.
     */
    function computeUnreadBadgeCount({
      statusSnapshot,
      sessionList = null,
      archivedSessionIds = null,
      focused = false,
    } = {}) {
      if (!statusSnapshot || typeof statusSnapshot.forEach !== 'function') return 0
      const byId = sessionList?.byId && typeof sessionList.byId === 'object' ? sessionList.byId : null
      const listReady = sessionList?.phase === 'ready' && byId !== null
      const viewingId = resolveViewingMainSessionId(byId)
      const archivedSet = archivedSessionIds instanceof Set
        ? archivedSessionIds
        : new Set(Array.isArray(archivedSessionIds) ? archivedSessionIds : [])

      let count = 0
      statusSnapshot.forEach((st, sessionId) => {
        if (!st || typeof st !== 'object') return
        if (archivedSet.has(sessionId)) return
        const row = byId?.[sessionId]
        if (row && (row.origin === 'subagent' || row.origin === 'side')) return
        if (listReady && !row) return

        const hasNativeUnread = st.completionUnread === true
        const pendingKind = classifyPendingInteraction(st.pendingInteraction)
        const hasPending = (pendingKind === 'approval' || pendingKind === 'question')
          && !(focused && viewingId !== null && sessionId === viewingId)

        if (hasNativeUnread || hasPending) count += 1
      })
      return count
    }

    let sharedAudioCtx = null
    let unlockBound = false
    const activeHtmlAudios = new Set()

    function getAudioContext() {
      if (typeof window === 'undefined') return null
      const Ctor = window.AudioContext || window.webkitAudioContext
      if (!Ctor) return null
      if (!sharedAudioCtx || sharedAudioCtx.state === 'closed') {
        try { sharedAudioCtx = new Ctor() } catch { return null }
      }
      return sharedAudioCtx
    }

    function ensureAudioUnlocked() {
      if (unlockBound || typeof window === 'undefined') return
      unlockBound = true
      const unlock = () => {
        const ctx = getAudioContext()
        if (!ctx) return
        if (ctx.state === 'running') {
          window.removeEventListener('pointerdown', unlock, true)
          window.removeEventListener('keydown', unlock, true)
          unlockBound = false
          return
        }
        if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
          ctx.resume().then(() => {
            if (ctx.state === 'running') {
              window.removeEventListener('pointerdown', unlock, true)
              window.removeEventListener('keydown', unlock, true)
              unlockBound = false
            }
          }).catch(() => {})
        }
      }
      window.addEventListener('pointerdown', unlock, { capture: true, passive: true })
      window.addEventListener('keydown', unlock, { capture: true, passive: true })
    }

    function playTone(audioCtx, { freq, freqEnd, start, duration, type = 'sine', gain = 0.25 }) {
      const osc = audioCtx.createOscillator()
      const amp = audioCtx.createGain()
      osc.type = type
      osc.frequency.setValueAtTime(freq, start)
      if (freqEnd !== undefined) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), start + duration)
      }
      amp.gain.setValueAtTime(0.0001, start)
      amp.gain.linearRampToValueAtTime(Math.max(0.0001, gain), start + 0.012)
      amp.gain.exponentialRampToValueAtTime(0.0001, start + duration)
      osc.connect(amp)
      amp.connect(audioCtx.destination)
      osc.start(start)
      osc.stop(start + duration + 0.02)
    }

    function scheduleBuiltinSound(audioCtx, soundId, vol) {
      const now = (Number.isFinite(audioCtx.currentTime) ? audioCtx.currentTime : 0) + 0.015
      const g = 0.36 * vol

      switch (soundId) {
        case 'chime':
          playTone(audioCtx, { freq: 1046.5, start: now, duration: 0.22, type: 'sine', gain: g })
          playTone(audioCtx, { freq: 1318.5, start: now + 0.09, duration: 0.32, type: 'sine', gain: g * 0.9 })
          return true
        case 'ding-dong':
          playTone(audioCtx, { freq: 783.99, start: now, duration: 0.24, type: 'triangle', gain: g })
          playTone(audioCtx, { freq: 1046.5, start: now + 0.14, duration: 0.34, type: 'triangle', gain: g * 0.95 })
          return true
        case 'droplet':
          playTone(audioCtx, { freq: 520, freqEnd: 1280, start: now, duration: 0.14, type: 'sine', gain: g })
          return true
        case 'marimba':
          playTone(audioCtx, { freq: 659.25, start: now, duration: 0.14, type: 'triangle', gain: g * 0.85 })
          playTone(audioCtx, { freq: 783.99, start: now + 0.08, duration: 0.14, type: 'triangle', gain: g * 0.9 })
          playTone(audioCtx, { freq: 987.77, start: now + 0.16, duration: 0.24, type: 'triangle', gain: g })
          return true
        case 'alert':
          playTone(audioCtx, { freq: 880, start: now, duration: 0.11, type: 'sine', gain: g })
          playTone(audioCtx, { freq: 1174.66, start: now + 0.13, duration: 0.18, type: 'sine', gain: g })
          return true
        case 'bell':
          playTone(audioCtx, { freq: 1174.66, start: now, duration: 0.55, type: 'sine', gain: g * 0.9 })
          playTone(audioCtx, { freq: 2349.32, start: now, duration: 0.35, type: 'sine', gain: g * 0.25 })
          return true
        default:
          return false
      }
    }

    /**
     * Play a built-in Web Audio chime or uploaded custom sound file at the given volume.
     */
    function playNotificationSound(soundId, volume = 0.7) {
      if (!soundId || soundId === 'none') return false
      const vol = Math.max(0, Math.min(1, Number.isFinite(Number(volume)) ? Number(volume) : 0.7))
      if (vol <= 0) return false

      if (soundId.startsWith('custom:')) {
        if (typeof Audio === 'undefined') return false
        const filename = soundId.slice('custom:'.length)
        if (!filename) return false
        try {
          const audio = new Audio(`${apiOrigin()}${SOUNDS_API_ROUTE}?file=${encodeURIComponent(filename)}`)
          audio.volume = vol
          activeHtmlAudios.add(audio)
          const cleanup = () => { activeHtmlAudios.delete(audio) }
          audio.addEventListener?.('ended', cleanup, { once: true })
          audio.addEventListener?.('error', cleanup, { once: true })
          const p = audio.play()
          if (p && typeof p.catch === 'function') p.catch(cleanup)
          return true
        } catch {
          return false
        }
      }

      if (!BUILTIN_SOUND_IDS.includes(soundId)) return false
      const audioCtx = getAudioContext()
      if (!audioCtx) return false

      if (audioCtx.state === 'suspended' && typeof audioCtx.resume === 'function') {
        audioCtx.resume().then(() => {
          scheduleBuiltinSound(audioCtx, soundId, vol)
        }).catch(() => {})
        return true
      }
      return scheduleBuiltinSound(audioCtx, soundId, vol)
    }

    function isWindowUnfocused() {
      if (typeof document === 'undefined') return false
      if (document.hidden === true) return true
      if (typeof document.hasFocus === 'function') {
        try { return !document.hasFocus() } catch { /* ignore */ }
      }
      return false
    }

    function sendDesktopNotification({ title, body, sessionId, ctx }) {
      if (typeof Notification === 'undefined') return false
      if (Notification.permission !== 'granted') return false
      try {
        const n = new Notification(title, { body, silent: true })
        n.onclick = () => {
          try { window.focus?.() } catch { /* ignore */ }
          if (sessionId) {
            const uiWorkspace = serviceOf(ctx, 'uiWorkspace')
            if (uiWorkspace && typeof uiWorkspace.openSession === 'function') {
              try { uiWorkspace.openSession(sessionId) } catch { /* ignore */ }
            }
          }
          try { n.close() } catch { /* ignore */ }
        }
        return true
      } catch {
        return false
      }
    }

    function installNotifySoundEngine(ctx, notifyStore, hooks = {}) {
      const sessions = serviceOf(ctx, 'sessions')
      const workspaces = serviceOf(ctx, 'workspaces')
      const listSource = sessions?.list && typeof sessions.list.subscribe === 'function' && typeof sessions.list.getSnapshot === 'function'
        ? sessions.list
        : null
      const workspaceSource = workspaces?.list && typeof workspaces.list.subscribe === 'function' && typeof workspaces.list.getSnapshot === 'function'
        ? workspaces.list
        : null

      function resolveUiSessionStatus(targetCtx) {
        for (const candidate of [
          () => serviceOf(targetCtx, 'uiSession.sessionStatus'),
          () => serviceOf(targetCtx, 'uiSession')?.sessionStatus,
        ]) {
          try {
            const src = candidate()
            if (src && typeof src.subscribe === 'function' && typeof src.getSnapshot === 'function') {
              return src
            }
          } catch {
            // Cordis throws when accessing uiSession.sessionStatus on a context without inject.
          }
        }
        return null
      }

      let statusSource = resolveUiSessionStatus(ctx)

      const playFn = typeof hooks.playSound === 'function' ? hooks.playSound : playNotificationSound
      const notifyFn = typeof hooks.sendNotification === 'function' ? hooks.sendNotification : sendDesktopNotification
      const unfocusedFn = typeof hooks.isUnfocused === 'function' ? hooks.isUnfocused : isWindowUnfocused
      const flashFn = hooks.flashTaskbar ?? requestTaskbarFlash
      const badgeFn = hooks.setTaskbarBadge ?? requestTaskbarBadge
      const supportsBadgeFn = typeof hooks.supportsTaskbarBadge === 'function'
        ? hooks.supportsTaskbarBadge
        : (typeof hooks.setTaskbarBadge === 'function' ? () => true : supportsTaskbarFlash)

      let disposed = false
      let unsubStatus = null
      let unsubList = null
      let unsubWorkspaces = null
      let unsubFocus = null
      let unsubRemote = null
      let remoteSource = null
      let lastBadgeCount = null
      const prevRunning = new Map() // sessionId -> boolean
      const prevPending = new Map() // sessionId -> string | null

      function syncTaskbarBadge({ forceClear = false, cancelDemo = false } = {}) {
        if (!supportsBadgeFn()) return
        const cfg = notifyStore.getSnapshot()
        if (forceClear || disposed || cfg.taskbarBadge !== true) {
          if (lastBadgeCount !== null && (lastBadgeCount > 0 || cancelDemo)) {
            lastBadgeCount = 0
            badgeFn(0, cancelDemo)
          }
          return
        }
        const nextCount = computeUnreadBadgeCount({
          statusSnapshot: statusSource?.getSnapshot?.(),
          sessionList: listSource?.getSnapshot?.(),
          archivedSessionIds: workspaceSource?.getSnapshot?.()?.archivedSessionIds,
          focused: !unfocusedFn(),
        })
        if (nextCount === lastBadgeCount) return
        lastBadgeCount = nextCount
        const res = badgeFn(nextCount, false)
        if (res && typeof res.then === 'function') {
          res.then((payload) => {
            if (!disposed && (!payload || payload.ok === false) && lastBadgeCount === nextCount) {
              lastBadgeCount = null
            }
          }).catch(() => {
            if (!disposed && lastBadgeCount === nextCount) lastBadgeCount = null
          })
        }
      }

      function detachBadgeWatchers() {
        if (unsubWorkspaces) { try { unsubWorkspaces() } catch { /* ignore */ } unsubWorkspaces = null }
        if (unsubFocus) { try { unsubFocus() } catch { /* ignore */ } unsubFocus = null }
      }

      function attachBadgeWatchers() {
        if (!supportsBadgeFn() || disposed) return
        if (workspaceSource && !unsubWorkspaces) {
          unsubWorkspaces = workspaceSource.subscribe(() => {
            if (!disposed) syncTaskbarBadge()
          })
        }
        if (!unsubFocus && typeof window !== 'undefined' && typeof document !== 'undefined') {
          const onVisibilityOrFocus = () => {
            if (!disposed) syncTaskbarBadge()
          }
          window.addEventListener?.('focus', onVisibilityOrFocus)
          window.addEventListener?.('blur', onVisibilityOrFocus)
          document.addEventListener?.('visibilitychange', onVisibilityOrFocus)
          unsubFocus = () => {
            window.removeEventListener?.('focus', onVisibilityOrFocus)
            window.removeEventListener?.('blur', onVisibilityOrFocus)
            document.removeEventListener?.('visibilitychange', onVisibilityOrFocus)
          }
        }
      }

      function sessionTitle(sessionId) {
        const row = sessions?.list?.getSnapshot?.()?.byId?.[sessionId]
        const raw = typeof row?.title === 'string' ? row.title.trim() : ''
        return raw || t('notify.defaultSessionTitle')
      }

      function handleEvent(eventType, sessionId) {
        const cfg = notifyStore.getSnapshot()
        const unfocused = unfocusedFn()
        if (unfocused && cfg[`${eventType}Flash`] === true) flashFn(eventType)

        // 1. Desktop Notification
        const notifyMode = eventType === 'turnComplete'
          ? cfg.turnCompleteNotify
          : (eventType === 'approval' ? cfg.approvalNotify : cfg.questionNotify)
        const shouldNotify = notifyMode === 'always' || (notifyMode === 'unfocused' && unfocused)

        if (shouldNotify) {
          const sTitle = sessionTitle(sessionId)
          const titleKey = eventType === 'turnComplete'
            ? 'notify.desktop.turnCompleteTitle'
            : (eventType === 'approval' ? 'notify.desktop.approvalTitle' : 'notify.desktop.questionTitle')
          const bodyKey = eventType === 'turnComplete'
            ? 'notify.desktop.turnCompleteBody'
            : (eventType === 'approval' ? 'notify.desktop.approvalBody' : 'notify.desktop.questionBody')
          notifyFn({
            title: t(titleKey),
            body: t(bodyKey, { session: sTitle }),
            sessionId,
            ctx,
          })
        }

        // 2. Notification Sound
        const soundId = eventType === 'turnComplete'
          ? cfg.soundTurnComplete
          : (eventType === 'approval' ? cfg.soundApproval : cfg.soundQuestion)
        const shouldPlay = soundId && soundId !== 'none'
          && (cfg.soundTrigger === 'always' || (cfg.soundTrigger === 'unfocused' && unfocused))
        if (shouldPlay) {
          playFn(soundId, cfg.soundVolume)
        }
      }

      function observeRunningState(sessionId, nextRunning) {
        const prev = prevRunning.get(sessionId)
        prevRunning.set(sessionId, nextRunning === true)
        if (prev === true && nextRunning === false) {
          handleEvent('turnComplete', sessionId)
        }
      }

      function seedFromList() {
        if (!listSource) return
        const byId = listSource.getSnapshot()?.byId
        if (!byId || typeof byId !== 'object') return
        for (const [id, row] of Object.entries(byId)) {
          if (!prevRunning.has(id)) {
            prevRunning.set(id, row?.running === true)
          }
        }
      }

      function onListChange() {
        if (disposed || !listSource) return
        const byId = listSource.getSnapshot()?.byId
        if (!byId || typeof byId !== 'object') return
        for (const [sessionId, row] of Object.entries(byId)) {
          observeRunningState(sessionId, row?.running === true)
        }
        syncTaskbarBadge()
      }

      function seedFromStatus() {
        if (!statusSource) return
        const snap = statusSource.getSnapshot()
        if (!snap || typeof snap.forEach !== 'function') return
        snap.forEach((st, sessionId) => {
          if (typeof st?.running === 'boolean') {
            prevRunning.set(sessionId, st.running === true)
          }
          prevPending.set(sessionId, st?.pendingInteraction?.key ?? null)
        })
      }

      function onStatusChange() {
        if (disposed || !statusSource) return
        const snap = statusSource.getSnapshot()
        if (!snap || typeof snap.forEach !== 'function') return
        snap.forEach((st, sessionId) => {
          if (typeof st?.running === 'boolean') {
            observeRunningState(sessionId, st.running === true)
          }
          const prevKey = prevPending.get(sessionId)
          const nextPending = st?.pendingInteraction
          const nextKey = nextPending?.key ?? null
          if (nextPending && nextKey && nextKey !== prevKey) {
            const kind = classifyPendingInteraction(nextPending)
            if (kind === 'approval') handleEvent('approval', sessionId)
            else if (kind === 'question') handleEvent('question', sessionId)
          }
          prevPending.set(sessionId, nextKey)
        })
        syncTaskbarBadge()
      }

      function unsubscribeAllSources() {
        if (unsubStatus) { try { unsubStatus() } catch { /* ignore */ } unsubStatus = null }
        if (unsubList) { try { unsubList() } catch { /* ignore */ } unsubList = null }
        if (unsubRemote) { try { unsubRemote() } catch { /* ignore */ } unsubRemote = null }
        detachBadgeWatchers()
        prevRunning.clear()
        prevPending.clear()
      }

      function syncSubscription() {
        if (disposed) return
        const cfg = notifyStore.getSnapshot()
        const active = hasAnyNotifyOrSoundEnabled(cfg)
        if (active) {
          ensureAudioUnlocked()
          if (listSource && !unsubList) {
            seedFromList()
            unsubList = listSource.subscribe(onListChange)
          }
          if (statusSource && !unsubStatus) {
            seedFromStatus()
            unsubStatus = statusSource.subscribe(onStatusChange)
          }
          if (remoteSource && typeof remoteSource.$on === 'function' && !unsubRemote) {
            try {
              unsubRemote = remoteSource.$on('api-session/status', (sessionId, running) => {
                if (!disposed && sessionId) observeRunningState(sessionId, running === true)
              })
            } catch { unsubRemote = null }
          }
          if (cfg.taskbarBadge === true) attachBadgeWatchers()
          else detachBadgeWatchers()
          syncTaskbarBadge()
        } else {
          unsubscribeAllSources()
          syncTaskbarBadge({ forceClear: true })
        }
      }

      const unsubStore = notifyStore.subscribe(syncSubscription)
      syncSubscription()

      // Attach late-injected uiSession.sessionStatus (DSH >= 0.3) and remote services.
      const extraDisposers = []
      function attachStatusSource(src, sub) {
        if (!src || disposed || statusSource === src) return
        if (unsubStatus) { try { unsubStatus() } catch { /* ignore */ } unsubStatus = null }
        statusSource = src
        syncSubscription()
        if (typeof sub?.effect === 'function') {
          sub.effect(() => () => {
            if (unsubStatus) { try { unsubStatus() } catch { /* ignore */ } unsubStatus = null }
            if (statusSource === src) {
              statusSource = null
              syncTaskbarBadge()
            }
          })
        }
      }
      function pushDisposer(handle) {
        if (typeof handle === 'function') extraDisposers.push(handle)
        else if (handle && typeof handle.dispose === 'function') extraDisposers.push(() => handle.dispose())
      }
      if (!statusSource && typeof ctx?.inject === 'function') {
        try {
          pushDisposer(ctx.inject(['uiSession', 'uiSession.sessionStatus'], (sub) => {
            attachStatusSource(resolveUiSessionStatus(sub), sub)
          }))
        } catch { /* ignore */ }
      }
      if (typeof ctx?.inject === 'function') {
        try {
          pushDisposer(ctx.inject(['remote'], (sub) => {
            const rem = serviceOf(sub, 'remote')
            if (!rem || typeof rem.$on !== 'function' || disposed) return
            remoteSource = rem
            syncSubscription()
            if (typeof sub?.effect === 'function') {
              sub.effect(() => () => {
                if (unsubRemote) { try { unsubRemote() } catch { /* ignore */ } unsubRemote = null }
                if (remoteSource === rem) remoteSource = null
              })
            }
          }))
        } catch { /* ignore */ }
      }

      return () => {
        if (disposed) return
        disposed = true
        unsubStore()
        unsubscribeAllSources()
        syncTaskbarBadge({ forceClear: true, cancelDemo: true })
        for (const d of extraDisposers) {
          try { d() } catch { /* ignore */ }
        }
      }
    }

    // --- src/client/ui/demos/shared.js ---
    // Deliberately local to the preview. The pointer never dispatches input.
    function demoPointer(root) {
      const pointer = root.ownerDocument.createElement('div')
      pointer.style.cssText = 'position:absolute;left:0;top:0;z-index:20;pointer-events:none;width:0;height:0;opacity:0'
      const ring = root.ownerDocument.createElement('span')
      ring.style.cssText = 'position:absolute;left:-14px;top:-14px;width:28px;height:28px;border-radius:50%;box-sizing:border-box;border:1.5px solid var(--ds-accent-primary,#4d6bfe);background:color-mix(in srgb,var(--ds-accent-primary,#4d6bfe) 14%,transparent)'
      const arrow = root.ownerDocument.createElementNS('http://www.w3.org/2000/svg', 'svg')
      arrow.setAttribute('viewBox', '0 0 20 25')
      arrow.style.cssText = 'position:absolute;left:-1px;top:-1px;width:17px;height:21px;filter:drop-shadow(0 1px 1px #0004);transform-origin:1px 1px'
      const shape = root.ownerDocument.createElementNS(arrow.namespaceURI, 'path')
      shape.setAttribute('d', 'M1 1 3 21 8 16 12 24 16 22 12 14 19 13Z')
      shape.setAttribute('fill', '#151821')
      shape.setAttribute('stroke', 'white')
      shape.setAttribute('stroke-linejoin', 'round')
      shape.setAttribute('stroke-width', '1.5')
      arrow.appendChild(shape)
      pointer.append(ring, arrow)
      root.appendChild(pointer)
      return (x, y, press = 0, opacity = 1) => {
        pointer.style.transform = `translate3d(${x}px,${y}px,0)`
        pointer.style.opacity = String(opacity)
        arrow.style.transform = `scale(${1 - press * 0.14})`
        ring.style.transform = `scale(${0.68 + 0.44 * press})`
        ring.style.opacity = String(press)
      }
    }

    // --- src/client/ui/demos/effects.js ---
    function effortDemoSeek(root, en) {
      const menu = document.createElement('div')
      menu.style.cssText = 'position:absolute;inset:47px 24px auto;padding:6px;border-radius:14px;background:var(--dsw-specific-menu,var(--dsw-alias-bg-layer-2,transparent));border:1px solid var(--dsw-alias-border-l1,rgba(128,128,128,.2));pointer-events:none'
      root.append(menu)
      // Keep both the widget and its CSS out of live menu scans / engine cleanup.
      const shadow = menu.attachShadow({ mode: 'open' })
      const style = document.createElement('style')
      style.textContent = effortSliderCss() + '\n*,*::after{transition:none!important;animation-play-state:paused!important}'
      const row = document.createElement('div')
      row.style.cssText = 'display:flex;justify-content:space-between;padding:0 10px;font-size:14px;line-height:34px'
      const value = document.createElement('span')
      row.append(en ? 'Reasoning effort' : '推理等级', value)
      const widget = buildStarfieldWidget(true)
      shadow.append(style, row, widget)
      const efforts = ['off', 'low', 'medium', 'high', 'max']
      const labels = en ? { low: 'Low', medium: 'Medium', high: 'High', max: 'Max' }
        : { low: '低', medium: '中', high: '高', max: '最高' }
      const paint = createEffortPainter(() => DEFAULT_EFFORT_SLIDER_SETTINGS, true)
      const pointer = demoPointer(root)
      const sparks = []
      triggerMaxBurst(widget._parts.burst, 1, (spark, frames, duration) => {
        const anim = spark.animate(frames, duration)
        anim.pause()
        sparks.push(anim)
      })
      widget._parts.burst.style.left = 'var(--tces-live-knob)'
      // Integrate star & sweep clocks across the full 0..300 loop (no end-of-loop freeze),
      // showing drag Low->Max (frames 24..132) then clicking the Codex ∞ button (frame 207).
      const samples = []
      const PERSISTENT_CLICK_FRAME = 207
      let near = 0, far = 0, burstAt = null
      for (let frame = 0; frame <= 300; frame++) {
        const t = Math.max(0, Math.min(1, (frame - 24) / 108))
        const ratio = .25 + .75 * t * t * (3 - 2 * t)
        const idx = effortIndexFromRatio(efforts, ratio)
        const persistent = frame >= PERSISTENT_CLICK_FRAME
        const ms = frame * 1000 / 60
        if (idx === efforts.length - 1 && burstAt === null) burstAt = ms
        samples.push({ ratio, idx, persistent, ms, near, far })
        const { rate, farRate } = effortStarRates(ratio)
        near += rate * 1000 / 60
        far += farRate * 1000 / 60
      }
      let animations, previousKey
      return (p) => {
        const clampedP = Math.max(0, Math.min(1, p))
        const frame = Math.round(clampedP * 300)
        const sample = samples[frame]
        const { ratio, idx, persistent, ms } = sample
        const key = `${ratio}|${persistent ? 1 : 0}`
        if (previousKey !== key) {
          if (persistent) value.textContent = 'Persistent'
          paint(
            widget,
            value,
            efforts,
            idx,
            persistent ? undefined : ratio,
            labels,
            { available: true, active: persistent, label: 'Persistent' },
          )
          previousKey = key
        }
        if (!animations?.length) {
          animations = widget.getAnimations({ subtree: true }).filter(a => a.animationName).map(anim => {
            const target = anim.effect.target
            const clock = target.classList.contains('tces-star') ? 'near' : target.classList.contains('tces-far-star') ? 'far' : 'ms'
            return { anim, clock }
          })
        }
        for (const { anim, clock } of animations) anim.currentTime = sample[clock]
        for (const spark of sparks) spark.currentTime = Math.max(0, ms - burstAt)

        // Pointer path: approach Low knob (x=107) -> drag to Max (x=263) -> glide to ∞ button (x=301) -> click -> leave.
        const knobX = 55 + 208 * ratio
        const infinityX = 301
        let px, py, press, opacity
        if (frame <= 156) {
          const approach = Math.max(0, 1 - clampedP / .08) ** 2
          px = knobX - 28 * approach
          py = 104 + 34 * approach
          press = Math.max(0, Math.min(1, (clampedP - .07) / .03, (.47 - clampedP) / .03))
          opacity = 1 - approach * .85
        } else if (frame <= 228) {
          const moveT = Math.max(0, Math.min(1, (frame - 156) / 36))
          const smoothMove = moveT * moveT * (3 - 2 * moveT)
          px = 263 + (infinityX - 263) * smoothMove
          py = 104 - 5 * Math.sin(smoothMove * Math.PI)
          const clickDist = Math.abs(frame - PERSISTENT_CLICK_FRAME)
          press = clickDist <= 10 ? 1 - clickDist / 10 : 0
          opacity = 1
        } else {
          const leave = Math.max(0, Math.min(1, (frame - 228) / 36))
          const ease = leave * leave
          px = infinityX + 14 * ease
          py = 104 + 34 * ease
          press = 0
          opacity = 1 - ease
        }
        pointer(px, py, press, opacity)
      }
    }

    function streamDemoSeek(root, en) {
      const chunks = en
        ? ['The moon ', 'reflects sunlight. ', 'As it orbits Earth, ', 'we see different parts ', 'of its sunlit side.']
        : ['月亮本身并不发光，', '我们看到的是它反射的阳光。', '随着月亮绕地球运行，', '我们看到的亮面大小会变化，', '于是就有了月相。']
      const text = chunks.join('')
      const rows = document.createElement('div')
      rows.style.cssText = 'position:absolute;inset:6px 16px;display:grid;grid-template-rows:1fr 1fr;pointer-events:none;font-size:13px;line-height:19px;white-space:normal'
      root.append(rows)
      function output(label) {
        const block = document.createElement('div')
        const mode = document.createElement('div')
        mode.style.cssText = 'font-size:12px;font-weight:500;line-height:24px;color:var(--dsw-alias-label-secondary,inherit)'
        mode.textContent = label
        const body = document.createElement('div')
        block.append(mode, body)
        rows.append(block)
        return body
      }
      const raw = output(en ? 'Original' : '原始输出')
      const smooth = output(en ? 'Smoothed' : '平滑输出')
      const prefix = document.createTextNode('')
      // Local spans keep the fades isolated from document-wide CSS.highlights.
      const tail = Array.from({ length: STREAM_FADE_CHARS }, () => document.createElement('span'))
      smooth.append(prefix, ...tail)
      // Replay one synthetic delivery schedule through the real adaptive reveal function.
      const deliveries = [0, 32, 85, 120, 175]
      const samples = []
      const revealed = []
      let target = 0, shown = 0
      for (let frame = 0; frame <= 222; frame++) {
        const delivery = deliveries.indexOf(frame)
        if (delivery >= 0) target += chunks[delivery].length
        const next = advanceRevealCount(shown, target, 1000 / 60, 'silky')
        while (revealed.length < next) revealed.push(frame)
        shown = next
        samples.push({ target, shown, frame })
      }
      return (p) => {
        const sample = samples[Math.round(p * 300)]
        const split = Math.max(0, sample.shown - STREAM_FADE_CHARS)
        if (raw.textContent.length !== sample.target) raw.textContent = text.slice(0, sample.target)
        if (prefix.data.length !== split) prefix.data = text.slice(0, split)
        tail.forEach((span, i) => {
          const index = split + i
          const char = index < sample.shown ? text[index] : ''
          if (span.textContent !== char) span.textContent = char
          const elapsed = (sample.frame - revealed[index]) * 1000 / 60
          span.style.opacity = index < sample.shown ? String(streamFadeAlpha(streamFadeBucket(elapsed))) : ''
        })
      }
    }

    function createEffectsScene(root, id, en) {
      const isEffort = id === 'effort-slider'
      const render = isEffort ? effortDemoSeek(root, en) : streamDemoSeek(root, en)
      const cap = isEffort ? 1 : .74
      let last
      const seek = p => {
        const time = Math.max(0, Math.min(cap, p))
        if (last !== time) render(time)
        last = time
      }
      seek(0)
      return { seek, destroy: () => root.replaceChildren() }
    }

    // --- src/client/ui/demos/composer.js ---
    function composerDemoPart(parent, css, text = '') {
      const node = parent.ownerDocument.createElement('div')
      node.style.cssText = `box-sizing:border-box;${css}`
      node.textContent = text
      parent.appendChild(node)
      return node
    }

    function composerDemoEase(p, start, end) {
      const t = Math.max(0, Math.min(1, (p - start) / (end - start)))
      return t * t * (3 - 2 * t)
    }

    function composerDemoGlyph(parent, size, view, stroke, d) {
      const svg = parent.ownerDocument.createElementNS('http://www.w3.org/2000/svg', 'svg')
      svg.setAttribute('viewBox', `0 0 ${view} ${view}`)
      svg.style.cssText = `display:block;width:${size}px;height:${size}px;fill:none;stroke:currentColor;stroke-width:${stroke};stroke-linecap:round;stroke-linejoin:round`
      const path = parent.ownerDocument.createElementNS(svg.namespaceURI, 'path')
      path.setAttribute('d', d)
      svg.appendChild(path)
      parent.appendChild(svg)
    }

    // DSH 0.3.0-rc.2 ui-primitives/FileTypeIcon.tsx (MIT). Inline geometry keeps
    // the offline capture independent of the host's React and icon registries.
    function composerDemoFileIcon(tile, sheet, tint) {
      const svg = tile.ownerDocument.createElementNS('http://www.w3.org/2000/svg', 'svg')
      svg.setAttribute('viewBox', '0 0 28 28')
      svg.style.color = `var(--dsh-file-type-icon-color,var(--dsw-static-${sheet ? 'green' : 'amber'}-500,${tint}))`
      const path = (d, fill) => {
        const shape = tile.ownerDocument.createElementNS(svg.namespaceURI, 'path')
        shape.setAttribute('d', d)
        shape.setAttribute('fill', fill)
        svg.appendChild(shape)
        return shape
      }
      const white = 'var(--dsw-static-neutral-00,#fff)'
      path('M8.48924 28H19.5108C21.6479 28 22.7165 28 23.5594 27.6509C24.6833 27.1853 25.5762 26.2924 26.0417 25.1685C26.3909 24.3256 26.3909 23.257 26.3909 21.1199V8.79443C26.3909 8.32877 26.3909 8.09593 26.3471 7.87507C26.2887 7.58058 26.173 7.30042 26.0067 7.05048C25.882 6.86303 25.7177 6.69799 25.3893 6.36792L20.0611 1.01354C19.7304 0.681235 19.5651 0.515081 19.3769 0.38885C19.126 0.220541 18.8443 0.103463 18.5481 0.0443412C18.3259 0 18.0915 0 17.6226 0H8.48924C6.35209 0 5.28351 0 4.4406 0.349145C3.31672 0.814671 2.4238 1.70759 1.95828 2.83147C1.60913 3.67438 1.60913 4.74296 1.60913 6.88011V21.1199C1.60913 23.257 1.60913 24.3256 1.95828 25.1685C2.4238 26.2924 3.31672 27.1853 4.4406 27.6509C5.28351 28 6.35209 28 8.48924 28Z', 'currentColor')
      path('M26.3909 7.37445L19.0525 0V3.77445C19.0525 4.89271 19.0525 5.45184 19.2352 5.89289C19.4788 6.48096 19.946 6.94818 20.5341 7.19176C20.9751 7.37445 21.5342 7.37445 22.6525 7.37445H26.3909Z', white).setAttribute('fill-opacity', '.7')
      if (sheet) {
        const grid = path('M14 11.5H11.4C10.5599 11.5 10.1399 11.5 9.81901 11.6635C9.53677 11.8073 9.3073 12.0368 9.16349 12.319C9 12.6399 9 13.0599 9 13.9V16.5M14 11.5H16.6C17.4401 11.5 17.8601 11.5 18.181 11.6635C18.4632 11.8073 18.6927 12.0368 18.8365 12.319C19 12.6399 19 13.0599 19 13.9V16.5M14 11.5V21.5M14 21.5H16.6C17.4401 21.5 17.8601 21.5 18.181 21.3365C18.4632 21.1927 18.6927 20.9632 18.8365 20.681C19 20.3601 19 19.9401 19 19.1V16.5M14 21.5H11.4C10.5599 21.5 10.1399 21.5 9.81901 21.3365C9.53677 21.1927 9.3073 20.9632 9.16349 20.681C9 20.3601 9 19.9401 9 19.1V16.5M19 16.5H9', 'none')
        grid.setAttribute('stroke', white)
        grid.setAttribute('stroke-width', '1.2')
      } else {
        const mark = path('M11.0132 20.5V13.5H14.2132C14.8532 13.5 15.4032 13.6033 15.8632 13.81C16.3299 14.0167 16.6899 14.3167 16.9432 14.71C17.1966 15.0967 17.3232 15.5567 17.3232 16.09C17.3232 16.6167 17.1966 17.0733 16.9432 17.46C16.6899 17.8467 16.3299 18.1467 15.8632 18.36C15.4032 18.5667 14.8532 18.67 14.2132 18.67H12.1132L12.9932 17.81V20.5H11.0132ZM12.9932 18.02L12.1132 17.11H14.0932C14.5066 17.11 14.8132 17.02 15.0132 16.84C15.2199 16.66 15.3232 16.41 15.3232 16.09C15.3232 15.7633 15.2199 15.51 15.0132 15.33C14.8132 15.15 14.5066 15.06 14.0932 15.06H12.1132L12.9932 14.15V18.02Z', white)
        mark.setAttribute('transform', 'translate(14 16) scale(1.22) translate(-14 -16)')
      }
      tile.appendChild(svg)
      return svg
    }

    // The quick-attach preview uses the same cards at the compact endpoint (t = 1).
    function composerDemoCards(rail, files) {
      return files.map(([name, kb]) => {
        const { bg: tint, ext } = resolveAttachmentBadge(name)
        const card = composerDemoPart(rail, 'position:relative;border-radius:12px;border:1px solid;flex:none')
        const tile = composerDemoPart(card, 'position:absolute;display:grid;place-items:center;border-radius:8px')
        const icon = composerDemoFileIcon(tile, ext === 'CSV', tint)
        const label = composerDemoPart(card, 'position:absolute;white-space:nowrap;color:var(--dsw-alias-label-primary,inherit);font-weight:500', name)
        const size = composerDemoPart(card, 'position:absolute;white-space:nowrap;color:var(--dsw-alias-label-tertiary,inherit)', `${ext} ${kb}KB`)
        return (t) => {
          card.style.width = `${88 + 84 * t}px`
          card.style.height = `${112 - 56 * t}px`
          card.style.background = t < 0.5 ? 'var(--dsw-specific-input-major,var(--dsw-alias-surface-2,rgba(127,127,127,.08)))' : 'var(--dsw-alias-surface-2,rgba(127,127,127,.08))'
          card.style.borderColor = t < 0.5 ? 'var(--dsw-alias-border-l2,rgba(127,127,127,.22))' : 'var(--dsw-alias-border-l1,rgba(127,127,127,.14))'
          tile.style.left = `${21 - 9 * t}px`
          tile.style.top = `${10 + 3 * t}px`
          tile.style.width = `${44 - 16 * t}px`
          tile.style.height = `${52 - 24 * t}px`
          icon.style.width = icon.style.height = `${26 + 2 * t}px`
          tile.style.background = `color-mix(in srgb,color-mix(in srgb,${tint} 14%,var(--dsw-specific-input-major,#fff)) ${100 * (1 - t)}%,transparent)`
          tile.style.border = t === 1 ? 'none' : `1px solid color-mix(in srgb,${tint} ${28 * (1 - t)}%,transparent)`
          for (const line of [label, size]) {
            // Crossfade the label between layouts so it never passes through the tile.
            line.style.opacity = 1 - composerDemoEase(t, 0, 0.17) + composerDemoEase(t, 0.78, 1)
            line.style.left = t < 0.5 ? '43px' : '50px'
            line.style.transform = t < 0.5 ? 'translateX(-50%)' : 'none'
          }
          label.style.top = `${67 - 57 * t}px`
          label.style.fontSize = `${11.5 + 1.5 * t}px`
          label.style.lineHeight = `${15 + 3 * t}px`
          size.style.top = `${84 - 56 * t}px`
          size.style.fontSize = `${11 + 0.5 * t}px`
          size.style.lineHeight = `${13 + 2 * t}px`
        }
      })
    }

    function composerDemoRail(stage, en) {
      const files = [[en ? 'Report.ppt' : '报告.ppt', 84], [en ? 'Sales.csv' : '销售.csv', 15]]
      const draft = composerDemoPart(stage, 'position:absolute;top:68px;left:2px;right:2px;height:44px;padding:0 13px;display:flex;align-items:center;gap:8px;white-space:nowrap;border-radius:14px;border:1px solid var(--dsw-alias-border-l2,rgba(128,128,128,.3));background:var(--dsw-specific-input-major,transparent);font-size:14px')
      composerDemoPart(draft, '', en ? 'Compare' : '帮我对比')
      const refs = composerDemoPart(draft, 'display:flex;gap:8px;font-weight:500;color:var(--dsw-alias-state-business-primary,var(--ds-accent-primary,#4d6bfe))')
      for (const [name] of files) composerDemoPart(refs, '', `@${name}`)
      // Keep the same draft and filenames while moving the references above the text.
      const rail = composerDemoPart(stage, 'position:absolute;inset:6px 0 auto;display:flex;align-items:center;justify-content:center;gap:12px;transform-origin:50% 100%')
      const cards = composerDemoCards(rail, files)
      return (p) => {
        const lift = composerDemoEase(p, .20, .32)
        const fade = composerDemoEase(p, .20, .28)
        const reveal = composerDemoEase(p, .25, .34)
        const compact = composerDemoEase(p, .62, .74)
        refs.style.opacity = String(1 - fade)
        refs.style.transform = `translateY(${-48 * fade}px)`
        draft.style.transform = `translateY(${lift * (62 - 28 * compact)}px)`
        rail.style.opacity = String(reveal)
        rail.style.transform = `translateY(${28 * compact + 10 * (1 - reveal)}px) scale(${.88 + .12 * reveal})`
        cards.forEach(draw => draw(compact))
      }
    }

    function composerDemoPaste(stage, en) {
      const locale = en ? LOCALE_EN : LOCALE_ZH
      const title = en ? 'Release notes' : '版本更新记录'
      const suffix = ' v2.1'
      const body = en
        ? '\nSearch now includes archived drafts.\nPin a folder to the sidebar.\nExport tables as CSV.\nRestore closed tabs.'
        : '\n搜索结果包含已归档的草稿。\n支持将文件夹置顶到侧边栏。\n表格可以导出为 CSV 文件。\n恢复最近关闭的标签页。'
      const prompt = en ? 'Summarize the changes: ' : '请总结这些改动：'
      const draft = composerDemoPart(stage, 'position:absolute;left:40px;right:24px;top:26px;font-size:14px;line-height:22px;white-space:pre-wrap;overflow:hidden;height:132px', prompt)
      const paste = composerDemoPart(draft, 'display:inline', `\n${title}${body}`)
      const marker = composerDemoPart(draft, 'display:inline', formatFieldPlaceholder(1))
      // Only the inline placeholder is a fixed protocol token.
      const card = composerDemoPart(stage, 'position:absolute;top:42px;left:40px;display:inline-flex;align-items:center;gap:10px;min-width:176px;max-width:248px;padding:8px 28px 8px 8px;border-radius:12px;background:var(--dsw-alias-bg-layer-2,var(--ds-surface-card,rgba(128,128,128,.08)));border:1px solid var(--dsw-alias-border-l2,var(--ds-border-subtle,rgba(128,128,128,.22)));color:var(--dsw-alias-label-primary,var(--ds-text-primary,inherit))')
      const icon = composerDemoPart(card, 'width:36px;height:36px;border-radius:8px;flex:none;display:grid;place-items:center;background:var(--dsw-alias-interactive-bg-hover,rgba(128,128,128,.1));color:var(--dsw-alias-text-secondary,currentColor)')
      composerDemoGlyph(icon, 18, 20, 1.6, 'M6.5 3.5H5a2 2 0 0 0-2 2v1.5M13.5 3.5H15a2 2 0 0 1 2 2v1.5M6.5 16.5H5a2 2 0 0 1-2-2V13M13.5 16.5H15a2 2 0 0 0 2-2V13M7.5 8h5M7.5 12h3.5')
      const info = composerDemoPart(card, 'display:flex;flex-direction:column;gap:2px;min-width:0;flex:1;white-space:nowrap')
      const heading = composerDemoPart(info, 'font-size:13px;font-weight:500;line-height:18px', title)
      composerDemoPart(info, 'font-size:11.5px;line-height:16px;color:var(--dsw-alias-text-secondary,rgba(128,128,128,.85))', `${locale['paste.fieldName'].replace('{n}', '1')} · ${locale['paste.subtitle']}`)
      composerDemoPart(card, 'position:absolute;top:6px;right:6px;width:18px;height:18px;border-radius:50%;display:grid;place-items:center;background:rgba(115,115,125,.72);color:#fff;font-size:12px;line-height:1', '×')

      // Crop the preview to its editor and footer. No real textarea, buttons or overlay.
      const panel = composerDemoPart(stage, 'position:absolute;inset:0;padding:16px;display:flex;flex-direction:column;gap:10px;background:var(--dsw-alias-bg-layer-2,var(--ds-surface-card,var(--dsw-specific-input-major)));color:var(--dsw-alias-label-primary,var(--ds-text-primary,inherit))')
      const editor = composerDemoPart(panel, 'flex:1;overflow:hidden;padding:10px;border-radius:8px;font:12px/1.5 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;white-space:pre-wrap;background:var(--dsw-alias-interactive-bg-hover,rgba(128,128,128,.08));border:1px solid var(--dsw-alias-border-l2,rgba(128,128,128,.22))', title)
      const edit = composerDemoPart(editor, 'display:inline;border-right:1px solid currentColor')
      composerDemoPart(editor, 'display:inline', body)
      const footer = composerDemoPart(panel, 'display:flex;align-items:center;gap:8px;white-space:nowrap;font-size:12px;line-height:16px')
      composerDemoPart(footer, 'flex:1;overflow:hidden;text-overflow:ellipsis;opacity:.7;font-size:11.5px', '/home/demo/.dsh/tweakeroo/paste/paste-20260513-093000-1abc.txt')
      composerDemoPart(footer, 'padding:5px 12px;border-radius:7px;border:1px solid var(--dsw-alias-border-l2,rgba(128,128,128,.28))', locale['paste.expand'])
      composerDemoPart(footer, 'padding:5px 12px;border-radius:7px;background:var(--ds-accent-primary,#2563eb);color:#fff;font-weight:500', locale['paste.save'])
      const pointer = demoPointer(stage)
      return (p) => {
        const dock = composerDemoEase(p, 0.13, 0.22)
        const preview = composerDemoEase(p, 0.34, 0.39) - composerDemoEase(p, 0.67, 0.73)
        draft.style.transform = `translateY(${84 * dock}px)`
        paste.style.display = p < 0.17 ? 'inline' : 'none'
        paste.style.opacity = 1 - composerDemoEase(p, 0.12, 0.17)
        marker.style.display = p < 0.17 ? 'none' : 'inline'
        draft.style.opacity = 1 - preview
        card.style.opacity = dock * (1 - preview)
        card.style.transform = `translateY(${8 * (1 - dock)}px)`
        panel.style.opacity = preview
        const typed = suffix.slice(0, Math.floor(suffix.length * composerDemoEase(p, 0.42, 0.56)))
        if (edit.textContent !== typed) edit.textContent = typed
        const saved = p < 0.67 ? title : title + suffix
        if (heading.textContent !== saved) heading.textContent = saved
        const enter = composerDemoEase(p, 0.2, 0.31)
        const save = composerDemoEase(p, 0.53, 0.64)
        const press = Math.max(0, 1 - Math.min(Math.abs(p - 0.33), Math.abs(p - 0.66)) / 0.035)
        pointer(266 - 117 * enter + (en ? 165 : 154) * save, 126 - 58 * enter + 82 * save, press,
          enter - composerDemoEase(p, 0.36, 0.41) + save - composerDemoEase(p, 0.68, 0.73))
      }
    }

    function createComposerScene(root, id, en) {
      const stage = composerDemoPart(root, 'position:absolute;inset:0;pointer-events:none;user-select:none')
      stage.setAttribute('aria-hidden', 'true')
      const seek = id === 'paste-dock' ? composerDemoPaste(stage, en) : composerDemoRail(stage, en)
      seek(0)
      return { seek, destroy: () => stage.remove() }
    }

    // --- src/client/ui/demos/prompts.js ---
    // Render the engines' own SVG glyphs without mounting a toolbar or a React root.
    const promptDemoSvg = {
      createElement(tag, { style, ...attrs }, ...children) {
        const el = document.createElementNS('http://www.w3.org/2000/svg', tag)
        for (const [key, value] of Object.entries(attrs)) {
          el.setAttribute(key.replace(/^stroke([A-Z])/, (_, c) => `stroke-${c.toLowerCase()}`), value)
        }
        if (style) Object.assign(el.style, style)
        el.append(...children)
        return el
      },
    }

    function promptDemoNode(parent, css, ...children) {
      const el = document.createElement('div')
      el.style.cssText = `box-sizing:border-box;${css}`
      el.append(...children)
      parent.append(el)
      return el
    }

    function promptDemoProgress(p, start, duration) {
      return Math.min(1, Math.max(0, (p - start) / duration))
    }

    function promptDemoPresets(stage, en, labels) {
      // Custom templates keep both the list excerpts and inserted bodies in the selected language.
      const customPresets = [
        { name: en ? 'Meeting notes' : '会议纪要', body: en ? 'Summarize decisions and list action items.' : '总结会议决策，列出待办事项与负责人。' },
        { name: en ? 'Code review' : '代码审查', body: en
          ? 'Review the current changes.\n1. List issues by severity.\n2. Cite the file and line for each issue.\n3. Suggest a fix and a regression test.'
          : '请审查当前改动。\n1. 按严重程度列出问题。\n2. 标明每个问题所在的文件和行号。\n3. 给出修复建议和回归测试用例。' },
      ]
      const items = buildMergedPresetList({ customPresets, showBuiltins: false }, en)
      const add = promptDemoNode
      const accent = 'var(--dsw-alias-state-business-primary,#2563eb)'
      const muted = 'var(--dsw-alias-label-tertiary,rgba(128,128,128,.85))'
      const draft = add(stage, 'position:absolute;left:18px;right:18px;top:10px;white-space:pre-wrap;font-size:14px;line-height:1.5', en ? 'Focus on the login form.' : '重点关注登录表单。')
      const inserted = add(draft, '', `\n${items[1].body}`)
      add(inserted, 'display:inline-block;height:1.1em;vertical-align:text-bottom;border-left:1px solid currentColor')
      const trigger = add(stage, 'position:absolute;left:18px;bottom:3px;width:32px;height:32px;display:grid;place-items:center;border-radius:999px', PresetGlyph(promptDemoSvg))
      // Crop at the list divider: the search field and filters sit above this viewport.
      const menu = add(stage, 'position:absolute;bottom:39px;left:6px;right:6px;border-radius:14px;overflow:hidden;background:var(--dsw-alias-menu-group-header-fill,var(--dsw-specific-menu,var(--dsw-alias-bg-layer-2,Canvas)));backdrop-filter:var(--dsw-menu-backdrop-filter,blur(20px) saturate(1.4));border:1px solid var(--dsw-alias-border-l2,rgba(128,128,128,.2));box-shadow:var(--dsw-elevation-prominent,0 14px 36px rgba(0,0,0,.16),0 2px 8px rgba(0,0,0,.06));color:var(--dsw-alias-label-primary,inherit);transform-origin:bottom left')
      const list = add(menu, 'padding:6px;display:grid;gap:2px')
      const rows = items.map(item => {
        const row = add(list, 'display:flex;align-items:center;gap:8px;padding:7px 8px 7px 10px;border-radius:9px;min-width:0')
        const info = add(row, 'min-width:0;flex:1;display:grid;gap:2px')
        const name = add(info, 'display:flex;align-items:center;gap:6px;font-size:12.5px;font-weight:500;line-height:17px', item.displayName)
        add(name, `font-size:11px;font-weight:400;line-height:14px;padding:1px 5px;border-radius:999px;background:color-mix(in srgb,${accent} 14%,transparent);color:${accent}`, labels['presets.cat.mine'])
        add(info, `min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:11.5px;line-height:16px;color:${muted}`, item.body.replace(/\s+/g, ' '))
        const actions = add(row, 'display:flex;align-items:center;gap:2px;line-height:28px;text-align:center')
        add(actions, 'display:grid;place-items:center;width:32px;height:32px;color:var(--dsw-alias-label-caption,rgba(128,128,128,.72))', StarGlyph(promptDemoSvg, false))
        add(actions, 'width:28px;font-size:13px;color:var(--dsw-alias-label-secondary,inherit)', '✎')
        add(actions, 'width:28px;font-size:15px;color:var(--dsw-alias-state-error-primary,#dc2626)', '×')
        return row
      })
      const footer = add(menu, `display:flex;align-items:center;gap:8px;padding:7px 10px;border-top:1px solid var(--dsw-alias-border-l1,rgba(128,128,128,.14));font-size:11px;line-height:14px;color:${muted}`)
      add(footer, 'margin-right:auto;padding:2px 7px;border-radius:6px;border:1px solid var(--dsw-alias-border-l2,rgba(128,128,128,.2))', labels['presets.mode.append'])
      add(footer, 'padding:2px 7px', labels['presets.showBuiltins'])
      add(footer, '', labels['presets.count'].replace('{n}', items.length))
      return (p, pointer) => {
        const opened = p >= .19 && p < .55
        const reveal = 1 - (1 - promptDemoProgress(p, .19, .044)) ** 3
        const visible = reveal * (1 - promptDemoProgress(p, .55, .028) ** 2)
        menu.style.opacity = String(visible)
        menu.style.transform = `translateY(${8 * (1 - visible)}px) scale(${.95 + .05 * visible})`
        inserted.style.display = p >= .55 ? 'block' : 'none'
        trigger.style.background = opened ? 'var(--dsw-alias-interactive-bg-hover-solid,rgba(128,128,128,.22))' : 'var(--dsw-specific-selector,rgba(128,128,128,.12))'
        trigger.style.color = opened ? accent : 'var(--dsw-alias-label-primary,inherit)'
        trigger.style.boxShadow = opened ? `0 0 0 2px color-mix(in srgb,${accent} 22%,transparent)` : 'none'
        rows[1].style.background = p >= .38 ? 'var(--dsw-alias-interactive-bg-hover,rgba(128,128,128,.1))' : 'transparent'
        const approach = (1 - promptDemoProgress(p, .02, .15)) ** 2
        const pick = 1 - (1 - promptDemoProgress(p, .26, .21)) ** 2
        pointer(34 + 108 * approach + 78 * pick, 161 - 71 * approach - 91 * pick,
          Math.max(0, 1 - Math.min(Math.abs(p - .19), Math.abs(p - .55)) / .035), 1 - promptDemoProgress(p, .57, .055))
      }
    }

    function promptDemoPolish(stage, en, labels) {
      const add = promptDemoNode
      const draft = en ? 'Help me test the login page' : '帮我测一下登录页'
      const result = en ? 'Goal: Test the login page.\nCases: Valid, wrong and blank passwords.\nOutput: Steps and expected results.' : '目标：测试登录页。\n场景：正确、错误和空白的账号密码。\n输出：逐项列出操作步骤和预期结果。'
      const primary = 'var(--dsw-alias-label-primary,inherit)'
      const secondary = 'var(--dsw-alias-label-secondary,inherit)'
      const composer = add(stage, 'position:absolute;inset:0')
      add(composer, 'position:absolute;top:47px;left:18px;font-size:14px;line-height:1.55', draft)
      const button = add(composer, `position:absolute;left:18px;top:104px;display:inline-flex;align-items:center;gap:4px;height:26px;padding:0 9px;border-radius:999px;border:1px solid var(--dsw-alias-border-l2,rgba(128,128,128,.24));color:${secondary};font-size:12px;font-weight:500;line-height:1`, SparkleIcon(promptDemoSvg), labels['polish.btnLabel'])
      // Frame the sheet above the composer; keep the original draft untouched behind it.
      const sheet = add(stage, `position:absolute;left:5px;right:5px;top:50%;border-radius:12px;border:1px solid rgba(99,102,241,.32);background:var(--dsw-alias-menu-group-header-fill,var(--dsw-alias-bg-layer-2,Canvas));box-shadow:var(--dsw-elevation-prominent,0 8px 28px rgba(15,23,42,.16));overflow:hidden;color:${primary};transform-origin:bottom center;font-size:12px;line-height:14px`)
      add(sheet, 'height:2px;background:linear-gradient(90deg,#3b82f6,#6366f1,#06b6d4)')
      const header = add(sheet, 'display:flex;align-items:center;gap:5px;padding:8px;border-bottom:1px solid var(--dsw-alias-border-l2,rgba(128,128,128,.16))')
      add(header, 'display:flex;align-items:center;gap:4px;font-size:12.5px;font-weight:600;color:#6366f1;text-wrap:balance', SparkleIcon(promptDemoSvg), labels['polish.sheetTitle'])
      const tabs = add(header, 'display:flex;align-items:center;gap:2px;padding:2px;border-radius:7px;background:rgba(128,128,128,.10);white-space:nowrap')
      for (const style of ['concise', 'structured', 'engineering']) {
        const active = style === 'structured'
        add(tabs, `padding:2px 5px;border-radius:5px;font-size:11.5px;color:${active ? primary : secondary};${active ? 'font-weight:600;background:var(--dsw-alias-button-elevated-fill,var(--dsw-alias-bg-layer-3,Canvas));box-shadow:0 1px 2px rgba(0,0,0,.08)' : ''}`, labels[`polish.style.${style}`])
      }
      add(header, 'margin-left:auto;opacity:.65;font-size:15px', '×')
      const loading = add(sheet, 'padding:14px 12px;display:flex;flex-direction:column;gap:8px')
      const bars = [92, 76].map(width => add(loading, `width:${width}%;height:12px;border-radius:6px;background:linear-gradient(90deg,rgba(99,102,241,.08) 25%,rgba(99,102,241,.20) 50%,rgba(99,102,241,.08) 75%);background-size:200% 100%`))
      const status = add(loading, 'display:flex;align-items:center;justify-content:space-between;margin-top:4px')
      add(status, 'opacity:.72', labels['polish.loading'])
      add(status, 'padding:3px 10px;border-radius:6px;border:1px solid var(--dsw-alias-border-l2,rgba(128,128,128,.28))', labels['polish.cancel'])
      const preview = add(sheet, '')
      add(preview, 'padding:10px 12px;white-space:pre-wrap;font-size:13px;line-height:1.55', result)
      const footer = add(preview, 'display:flex;align-items:center;gap:6px;padding:8px 12px;border-top:1px solid var(--dsw-alias-border-l2,rgba(128,128,128,.14));background:rgba(128,128,128,.04);white-space:nowrap')
      for (const key of ['regenerate', 'copy']) add(footer, 'padding:4px 10px;border-radius:7px;border:1px solid var(--dsw-alias-border-l2,rgba(128,128,128,.26))', labels[`polish.${key}`])
      add(footer, 'font-size:11px;opacity:.6;margin-left:4px', `${draft.length} → ${result.length}`)
      add(footer, 'margin-left:auto;padding:5px 13px;border-radius:7px;background:linear-gradient(135deg,#3b82f6,#6366f1);color:#fff;font-weight:600', labels['polish.apply'])
      return (p, pointer) => {
        const approach = (1 - promptDemoProgress(p, .09, .19)) ** 2
        const hover = p > .21 && p < .32
        button.style.background = hover ? 'rgba(99,102,241,.12)' : 'transparent'
        button.style.borderColor = hover ? 'rgba(99,102,241,.45)' : 'var(--dsw-alias-border-l2,rgba(128,128,128,.24))'
        button.style.color = hover ? primary : secondary
        pointer(47 + 145 * approach, 117 - 57 * approach, Math.max(0, 1 - Math.abs(p - .29) / .03), 1 - promptDemoProgress(p, .30, .03))
        const open = 1 - (1 - promptDemoProgress(p, .32, .032)) ** 3
        composer.style.opacity = String(1 - open)
        sheet.style.opacity = String(open)
        sheet.style.transform = `translateY(calc(-50% + ${6 * (1 - open)}px)) scale(${.985 + .015 * open})`
        loading.style.display = p < .58 ? 'flex' : 'none'
        preview.style.display = p < .58 ? 'none' : 'block'
        const shimmer = Math.cos(Math.PI * promptDemoProgress(p, .32, .26)) * 200
        for (const bar of bars) bar.style.backgroundPosition = `${shimmer}% 0`
      }
    }

    function createPromptsScene(root, id, en) {
      const stage = promptDemoNode(root, 'position:absolute;inset:0;pointer-events:none;user-select:none;text-align:left;white-space:normal;font-weight:400')
      stage.setAttribute('aria-hidden', 'true')
      const setup = id === 'prompt-presets' ? promptDemoPresets : promptDemoPolish
      const draw = setup(stage, en, en ? LOCALE_EN : LOCALE_ZH)
      const pointer = demoPointer(root)
      const seek = p => draw(p, pointer)
      seek(0)
      return { seek, destroy() { root.replaceChildren() } }
    }

    // --- src/client/ui/demos/workspace.js ---
    // DSH ui-workspace Rows, WorkspacePicker and ui-conversation WorkspaceChip.
    // Keep the preview out of the live row/menu selectors used by the enhancers.
    function createWorkspaceScene(root, id, en) {
      const document = root.ownerDocument
      const hover = 'var(--dsw-alias-interactive-bg-hover,rgba(128,128,128,.14))'
      const muted = 'var(--dsw-alias-label-tertiary,currentColor)'
      const flex = 'display:flex;align-items:center;box-sizing:border-box;'
      const radius = 'border-radius:var(--dsw-radius-md,8px);'
      const stage = add(root, 'position:absolute;inset:0;pointer-events:none;white-space:nowrap;font-size:14px;line-height:20px;font-weight:400;color:var(--dsw-alias-label-primary,inherit);')
      const seek = id === 'temp-workspace' ? picker() : sidebar(id === 'folder-pin')
      const pointer = demoPointer(root)
      seek(0)
      return { seek, destroy() { root.replaceChildren() } }

      function add(parent, css, text = '') {
        const el = document.createElement('div')
        el.style.cssText = css
        el.textContent = text
        parent.appendChild(el)
        return el
      }

      function ease(p, from, to) {
        const v = Math.min(1, Math.max(0, (p - from) / (to - from)))
        return v * v * (3 - 2 * v)
      }

      // Use the theme sprite when mounted; standalone playback has no icon sheet.
      function icon(parent, name, path, size = 16) {
        const el = add(parent, `display:flex;color:inherit;width:${size}px;height:${size}px;`)
        const symbol = `dsw-icon-${name}-regular`
        el.innerHTML = document.getElementById?.(symbol)
          ? `<svg width="${size}" height="${size}" aria-hidden="true"><use href="#${symbol}"/></svg>`
          : `<svg width="${size}" height="${size}" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${path}"/></svg>`
        return el
      }

      function folder(parent, open, size) {
        const outline = 'M1.5 12V4Q1.5 2.5 3 2.5H6L8 4.5H13Q14.5 4.5 14.5 6'
        return icon(parent, open ? 'folder-open' : 'folder-close', outline + (open
          ? 'M1.5 12L3.5 7.5H15L13 13H2Q1.5 13 1.5 12Z'
          : 'V12Q14.5 13 13 13H3Q1.5 13 1.5 12Z'), size)
      }

      function sidebar(pin) {
        const running = id === 'sort-running'
        stage.style.background = 'var(--dsw-specific-sidebar-fill,transparent)'
        const names = pin ? ['atlas-web', 'lumen-api', 'paper-kit', 'orbit-notes', 'mint-ui'] : ['atlas-web', 'orbit-notes']
        const items = names.map(workspaceId => ({ workspaceId, sessionIds: [workspaceId] }))
        const target = pin ? 3 : 1
        const ordered = pin ? applyPinnedWorkspaceOrder(items, [names[target]]) : sortWorkspacesByRecency(items, {
          byId: { 'atlas-web': { updatedAt: 1 }, 'orbit-notes': { updatedAt: running ? 0 : 2, running } },
        }, [], { orderBy: 'updated' }, { workspaceRecentSort: true, workspaceRunningFirst: running })
        const height = pin ? 32 : 64
        const top = (180 - items.length * height) / 2
        const row = flex + radius + 'height:32px;padding:0 8px 0 12px;gap:var(--dsh-sidebar-label-gap,8px);'
        const groups = items.map((item, i) => {
          const group = add(stage, `position:absolute;left:10px;right:10px;top:${top + i * height}px;background:var(--dsw-specific-sidebar-fill,transparent);`)
          const header = add(group, row)
          const glyph = folder(header, !pin)
          glyph.style.color = !pin && i === target ? 'var(--dsw-alias-state-business-primary,#2563eb)' : muted
          add(header, 'flex:1;', item.workspaceId)
          const delta = (ordered.indexOf(item) - i) * height
          return { group, header, glyph, delta }
        })
        const { header, glyph, group } = groups[target]
        group.style.zIndex = '1'
        let update
        if (pin) {
          const arrow = icon(header, 'triangle-right-fill', 'M6 4L11 8L6 12Z')
          arrow.style.cssText += `order:-1;color:${muted};fill:currentColor;`
          // All three action centers are 28px apart, independent of the sidebar label gap.
          const actions = add(header, `display:grid;grid-template-columns:repeat(2,16px);place-items:center;gap:12px;margin-inline-end:calc(12px - var(--dsh-sidebar-label-gap,8px));color:${WORKSPACE_PIN_IDLE};`)
          icon(actions, 'ellipsis-outline', 'M3 8h.5M7.75 8h.5M12.5 8h.5', 16)
          icon(actions, 'new-chat-outline', 'M8 2H3Q2 2 2 3V13Q2 14 3 14H13Q14 14 14 13V8M6 10L6.5 8L13 1.5L14.5 3L8 9.5Z', 14)
          const outline = workspacePinSvg(false, document)
          const filled = workspacePinSvg(true, document)
          const buttons = groups.map(entry => {
            const pinButton = add(entry.header, WORKSPACE_PIN_BOX)
            pinButton.style.color = WORKSPACE_PIN_IDLE
            pinButton.style.opacity = '0'
            pinButton.innerHTML = outline
            return pinButton
          })
          const button = buttons[target]
          let wasPinned = false
          update = p => {
            const move = ease(p, .06, .31)
            const x = 208 + 126 * move
            const y = 157 - 35 * move
            const over = y < top + (target + 1) * height && p < .43
            const pinned = p >= .39
            button.style.opacity = over || pinned ? '1' : '0'
            if (pinned !== wasPinned) {
              button.innerHTML = pinned ? filled : outline
              wasPinned = pinned
            }
            glyph.style.display = over ? 'none' : 'flex'
            arrow.style.display = over ? 'flex' : 'none'
            actions.style.display = over ? 'grid' : 'none'
            header.style.background = over ? hover : 'transparent'
            button.style.color = over && x >= 334 - 12 ? WORKSPACE_PIN_HOVER : WORKSPACE_PIN_IDLE
            // Right inset 8px + half the 16px slot, independent of the hover actions.
            pointer(x, y, Math.max(0, 1 - Math.abs(p - .39) / .045), 1 - ease(p, .39, .43))
          }
        } else {
          const titles = en ? ['Refine navigation', 'Sync offline notes'] : ['调整导航布局', '同步离线笔记']
          const times = groups.map((entry, i) => {
            const session = add(entry.group, row)
            if (i === target) session.style.background = hover
            add(session, 'width:16px;')
            add(session, 'flex:1;', titles[i])
            return add(session, `font-size:11px;line-height:16px;color:${muted};`, en ? '5m' : '5 分钟前')
          })
          update = p => {
            const text = p < .34 ? (en ? '1h' : '1 小时前')
              : running ? (p < .78 ? (en ? 'Running' : '运行中') : (en ? 'Done' : '已完成'))
              : (en ? 'Just now' : '刚刚')
            if (times[target].textContent !== text) times[target].textContent = text
            pointer(0, 0, 0, 0)
          }
        }
        return p => {
          update(p)
          const move = ease(p, .43, .56) - (running ? ease(p, .8, .94) : 0)
          for (const entry of groups) {
            entry.group.style.transform = `translateY(${entry.delta * move}px)`
            if (entry.group !== group && entry.delta) entry.group.style.opacity = String(1 - .92 * Math.sin(move * Math.PI))
          }
        }
      }

      function picker() {
        const label = (en ? LOCALE_EN : LOCALE_ZH)['tempWs.menuItem']
        const chip = add(stage, flex + 'position:absolute;top:10px;left:60px;gap:4px;height:28px;padding:0 8px;font-size:13px;font-weight:500;border-radius:var(--dsw-radius-sm,6px);')
        const closed = folder(chip, false)
        const opened = folder(chip, true)
        const title = add(chip, '')
        icon(chip, 'chevron-down-outline', 'M4 6L8 10L12 6', 12).style.color = 'var(--dsw-alias-label-caption,currentColor)'
        const menu = add(stage, 'position:absolute;left:60px;top:42px;width:232px;padding:4px;box-sizing:border-box;font-size:13px;border-radius:var(--dsw-radius-lg,12px);background:var(--dsw-menu-surface-fill,var(--ds-surface,Canvas));box-shadow:var(--dsw-elevation-prominent,0 2px 12px #0002);')
        const item = flex + radius + 'height:34px;padding:6px 8px;gap:6px;'
        const project = add(menu, item)
        folder(project, false, 14)
        add(project, '', 'atlas-web')
        add(menu, 'height:1px;margin:4px 8px;background:var(--dsw-alias-border-l1,rgba(128,128,128,.2));')
        const create = add(menu, item)
        icon(create, 'plus-outline', 'M3 8H13M8 3V13', 14)
        add(create, '', en ? 'Add workspace...' : '添加工作区...')
        const temp = add(menu, item + 'gap:8px;')
        add(temp, 'display:flex;opacity:.85;').innerHTML = tempWorkspaceCloseSvg()
        add(temp, '', label)
        return p => {
          const selected = p >= .54
          const show = ease(p, .14, .19) - ease(p, .49, .54)
          const move = ease(p, .2, .4)
          const text = selected ? label : (en ? 'Choose workspace' : '选择工作区')
          if (title.textContent !== text) title.textContent = text
          closed.style.display = selected ? 'none' : 'flex'
          opened.style.display = selected ? 'flex' : 'none'
          chip.style.background = show > 0 ? hover : 'transparent'
          chip.style.transform = `translateY(${62 * ease(p, .54, .66)}px)`
          menu.style.opacity = String(show)
          menu.style.transform = `translateY(${(show - 1) * 5}px)`
          temp.style.background = move > .85 ? hover : 'transparent'
          const press = Math.max(0, 1 - Math.min(Math.abs(p - .14), Math.abs(p - .49)) / .04)
          pointer(134 + 51 * move, 25 + 115 * move, press, 1 - ease(p, .5, .55))
        }
      }
    }

    // --- src/client/ui/demos/lan.js ---
    function createLanScene(root, id, en) {
      const accent = 'var(--dsw-static-deepseek-500, var(--ds-accent-primary, #2563eb))'
      const border = 'var(--dsw-alias-border-l2, var(--ds-border-subtle, rgba(128,128,128,.2)))'
      const divider = 'var(--dsw-alias-border-l1, var(--ds-border-subtle, rgba(128,128,128,.16)))'
      const doc = root.ownerDocument
      function box(parent, css, text) {
        const node = doc.createElement('div')
        node.style.cssText = `box-sizing:border-box;${css}`
        if (text) node.textContent = text
        parent.appendChild(node)
        return node
      }
      function icon(parent, size, path, stroke = 1.8) {
        const svg = doc.createElementNS('http://www.w3.org/2000/svg', 'svg')
        svg.setAttribute('viewBox', '0 0 24 24')
        svg.setAttribute('width', size)
        svg.setAttribute('height', size)
        const lines = doc.createElementNS(svg.namespaceURI, 'path')
        lines.setAttribute('fill', 'none')
        lines.setAttribute('stroke', 'currentColor')
        lines.setAttribute('stroke-width', stroke)
        lines.setAttribute('stroke-linecap', 'round')
        lines.setAttribute('stroke-linejoin', 'round')
        lines.setAttribute('d', path)
        svg.appendChild(lines)
        parent.appendChild(svg)
      }

      const stage = box(root, 'position:absolute;inset:0;pointer-events:none;user-select:none;font-size:12px;line-height:18px;text-align:left')
      stage.setAttribute('aria-hidden', 'true')
      const card = box(stage, `position:absolute;left:100px;top:10px;width:160px;height:160px;border:1px solid ${border};border-radius:12px;background:var(--ds-surface-card,transparent)`)
      const row = box(card, 'height:44px;padding:0 12px;display:flex;align-items:center;justify-content:space-between;font-size:13.5px;font-weight:500;line-height:20px', en ? 'LAN Access' : '局域网访问')
      const toggle = box(row, `width:40px;height:22px;border-radius:99px;background:${accent};padding:2px`)
      box(toggle, 'width:18px;height:18px;margin-left:18px;border-radius:50%;background:white;box-shadow:0 1px 2px rgba(0,0,0,.22)')
      box(card, `height:1px;margin:0 16px;background:${divider}`)
      const tile = box(card, 'position:relative;margin:11px auto;width:90px;height:90px;display:grid;place-items:center;border-radius:14px;background:white;border:1px solid rgba(128,128,128,.2);box-shadow:0 2px 10px rgba(0,0,0,.05);color:#171717')
      // A 24x24 stencil (an impossible QR size), never an encoded URL or credential.
      let pattern = ''
      for (let y = 0; y < 24; y++) {
        for (let x = 0; x < 24; x++) {
          const corner = x < 8 && y < 8 || x >= 16 && y < 8 || x < 8 && y >= 16
          const radius = Math.max(Math.abs(x - (x >= 16 ? 20 : 3)), Math.abs(y - (y >= 16 ? 20 : 3)))
          if (corner ? radius === 3 || radius <= 1 : Math.sin(13 * y + 7 * x + x * y) > 0) {
            pattern += `M${x} ${y + .5}h1`
          }
        }
      }
      icon(tile, 72, pattern, 1)
      tile.firstElementChild.firstElementChild.setAttribute('stroke-linecap', 'butt')
      const scanner = box(tile, `position:absolute;left:4px;right:4px;top:6px;height:2px;background:${accent};box-shadow:0 0 6px ${accent};border-radius:2px`)

      const phone = box(stage, `position:absolute;left:182px;top:10px;width:168px;height:240px;border:3px solid color-mix(in srgb,currentColor 65%,transparent);border-radius:22px;background:var(--dsw-alias-bg-layer-2,var(--ds-surface-card,transparent));overflow:hidden`)
      box(phone, 'width:40px;height:5px;margin:7px auto 5px;background:currentColor;border-radius:5px;opacity:.8')
      const header = box(phone, `height:30px;display:flex;align-items:center;justify-content:space-between;padding:0 10px;border-bottom:1px solid ${divider};font-weight:500`)
      icon(header, 16, 'M3 6H21 M3 12H16 M3 18H21')
      box(header, '', en ? 'Code review' : '代码审查')
      icon(header, 16, 'M13 5H5Q3 5 3 7V19Q3 21 5 21H17Q19 21 19 19V11 M9 15L10 11L19 2L22 5L13 14Z')
      const message = box(phone, 'width:fit-content;margin:10px 9px 8px auto;padding:5px 10px;border-radius:14px;background:var(--dsw-alias-surface-2,rgba(128,128,128,.13))', en ? 'Did the tests pass?' : '测试通过了吗？')
      const reply = box(phone, 'margin:0 12px 12px', en ? 'All 12 tests passed.' : '12 项测试全部通过。')
      const composer = box(phone, `margin:0 8px;border:1px solid ${border};border-radius:15px;height:56px;display:flex;justify-content:space-between;padding:10px;background:var(--dsw-specific-input-major,transparent)`)
      icon(composer, 16, 'M4 12H20 M12 4V20')
      icon(composer, 16, 'M5 11L12 4L19 11 M12 4V20')

      function seek(p) {
        const progress = (a, b) => Math.max(0, Math.min(1, (p - a) / (b - a)))
        const enter = (a, b) => 1 - (1 - progress(a, b)) ** 3
        scanner.style.opacity = String(progress(.09, .13) * (1 - progress(.36, .41)))
        scanner.style.transform = `translateY(${74 * progress(.1, .39)}px)`
        const slide = enter(.39, .56)
        card.style.transform = `translateX(${-90 * slide}px)`
        phone.style.opacity = String(progress(.43, .53))
        phone.style.transform = `translateY(${170 * (1 - enter(.43, .59))}px)`
        message.style.opacity = String(progress(.54, .61))
        reply.style.opacity = String(progress(.66, .74))
        reply.style.transform = `translateY(${6 * (1 - enter(.66, .74))}px)`
      }
      seek(0)
      return { seek, destroy() { stage.remove() } }
    }

    // --- src/client/ui/demos/general.js ---
    // Miniatures use only fixed sample data. Playback never mounts the live feature,
    // opens a picker, reads a draft, calls a model or touches the filesystem.
    function createGeneralScene(stage, id, en) {
      const accent = 'var(--ds-accent-primary,#4d6bfe)'
      const tint = `color-mix(in srgb,${accent} 15%,transparent)`
      const muted = 'color:var(--dsw-alias-label-secondary,inherit);font-size:12px;'
      const surface = 'background:var(--dsw-alias-bg-layer-2,Canvas);'
      const box = 'border:1px solid var(--dsw-alias-border-l2,#8884);border-radius:12px;'
      const popup = `${surface}${box}box-shadow:0 5px 20px #0002;`
      const primary = `color:white;background:var(--dsw-static-deepseek-500,#3162da);border-radius:8px;`
      const center = 'display:grid;place-items:center;'
      const pointer = demoPointer(stage)
      const root = add(stage, 'position:absolute;inset:0;white-space:nowrap;')
      const scenes = {
        'enter-newline': enterNewline,
        'cache-hit': cacheHit,
        'archive-delete': archiveDeletePreview,
        'full-access': fullAccessPreview,
        'connector-monitor': connectorMonitor,
        'session-find': sessionFind,
        'quick-attach': attach, 'time-context': time, 'session-search': search, 'followup-suggestions': suggestions,
        'selection-followup': selection, instructions, 'archive-cleaner': archive, 'smart-list': smartList,
        'taskbar-badge': taskbarBadge,
      }
      return { seek: scenes[id]() }

      function add(parent, css, text = '') {
        const node = stage.ownerDocument.createElement('div')
        node.style.cssText = `box-sizing:border-box;${css}`
        node.textContent = text
        parent.appendChild(node)
        return node
      }
      function at(parent, x, y, css, text) {
        return add(parent, `position:absolute;left:${x}px;top:${y}px;${css}`, text)
      }
      function ease(p, a, b) {
        const t = Math.max(0, Math.min(1, (p - a) / (b - a)))
        return t * t * (3 - 2 * t)
      }
      function reveal(node, amount) {
        node.style.opacity = String(amount)
        node.style.transform = `translateY(${(1 - amount) * 7}px)`
      }
      function press(p, when) {
        return ease(p, when - .05, when) - ease(p, when, when + .08)
      }
      function tabs(x, y, width, labels) {
        const bar = at(root, x, y, 'display:flex;padding:3px;background:#8882;border-radius:9px;font-size:12px')
        const cell = `${center}width:${width}px;height:25px;`
        const pill = at(bar, 3, 3, `${cell}${surface}border-radius:6px;box-shadow:0 1px 3px #0002`)
        for (const label of labels) add(bar, `${cell}position:relative`, label)
        return index => { pill.style.transform = `translateX(${index * width}px)` }
      }

      function enterNewline() {
        const draft = at(root, 20, 20, `${box}width:320px;padding:12px 16px;font-size:14px;line-height:25px`)
        add(draft, '', en ? 'Check the changes' : '检查改动')
        const next = add(draft, 'min-height:25px')
        const key = at(root, 180, 120, `${box}${surface}padding:5px 12px;font-size:12px;border-radius:7px`)
        const text = en ? 'Then run tests' : '再运行测试'
        return p => {
          const sent = ease(p, .72, .85)
          const down = press(p, .18) + press(p, .72)
          next.textContent = text.slice(0, Math.floor(text.length * ease(p, .24, .55))) + (p >= .18 && p < .72 ? '▏' : '')
          key.textContent = p < .58 ? 'Enter' : 'Shift + Enter'
          key.style.transform = `translateX(-50%) scale(${1 - .08 * down})`
          draft.style.transform = `translateY(${-8 * sent}px)`
          draft.style.background = sent > .5 ? tint : 'var(--dsw-alias-bg-layer-2,Canvas)'
          key.style.opacity = String(1 - sent)
        }
      }

      function cacheHit() {
        const pill = at(root, 40, 57, `${surface}${box}${center}width:280px;height:66px;display:flex;justify-content:center;gap:12px`)
        add(pill, muted, en ? 'Cache hit' : '缓存命中')
        const value = add(pill, 'font-size:19px;font-weight:600;font-variant-numeric:tabular-nums')
        return p => {
          const progress = ease(p, .28, .48)
          value.textContent = progress < .5 ? '96%' : '96.35%'
          value.style.transform = `scale(${1 + .08 * Math.sin(progress * Math.PI)})`
          value.style.color = progress < .5 ? 'inherit' : accent
        }
      }

      function sessionFind() {
        const term = en ? 'cache' : '缓存'
        const bar = at(root, 110, 12, `${popup}display:flex;align-items:center;gap:10px;padding:8px 10px;width:238px`)
        composerDemoGlyph(bar, 16, 16, 1.5, 'M11 6.5a4.5 4.5 0 1 1-9 0 4.5 4.5 0 1 1 9 0M10 10l4 4')
        const query = add(bar, `flex:1;border-left:2px solid ${accent};padding-left:4px`)
        const count = add(bar, `${muted}font-variant-numeric:tabular-nums`)
        composerDemoGlyph(bar, 16, 16, 1.5, 'M3 10l5-5 5 5')
        const down = add(bar, `${center}width:22px;height:22px;border-radius:5px`)
        composerDemoGlyph(down, 16, 16, 1.5, 'M3 6l5 5 5-5')
        composerDemoGlyph(bar, 16, 16, 1.5, 'M4 4l8 8M12 4l-8 8')
        const lines = en ? [['How do I clear the ', '?'], ['Open the ', ' settings.']] : [['如何清除', '？'], ['打开', '设置。']]
        const hits = lines.map(([before, after], i) => {
          const row = at(root, i ? 20 : 336, 66 + i * 52, `display:flex;white-space:pre;padding:9px 12px;${i ? '' : `${box}background:${tint};transform:translateX(-100%);`}`)
          add(row, '', before)
          const hit = add(row, 'border-radius:3px', term)
          add(row, '', after)
          return hit
        })
        return p => {
          reveal(bar, ease(p, 0, .14))
          const ready = p >= .34
          const index = p < .64 ? 0 : 1
          query.textContent = term.slice(0, Math.floor(ease(p, .14, .34) * term.length))
          count.textContent = ready ? `${index + 1}/2` : '0/0'
          hits.forEach((hit, i) => {
            hit.style.background = !ready ? 'transparent' : i === index ? accent : 'color-mix(in srgb,orange 35%,transparent)'
            hit.style.color = ready && i === index ? 'white' : 'inherit'
          })
          const move = ease(p, .36, .64)
          down.style.background = move === 1 ? tint : 'transparent'
          pointer(210 + 90 * move, 90 - 58 * move, press(p, .64), 1 - ease(p, .7, .84))
        }
      }

      function connectorMonitor() {
        const row = at(root, 18, 18, `${surface}${box}width:324px;height:52px;display:flex;align-items:center;padding:0 12px;gap:8px`)
        add(row, 'flex:1;font-weight:600', 'LCEDA-MCP')
        const dot = add(row, 'width:8px;height:8px;border-radius:50%;background:currentColor')
        const terminal = add(row, `${center}${box}width:30px;height:28px;border-radius:7px`)
        composerDemoGlyph(terminal, 16, 16, 1.5, 'M1 2h14v12H1z M4 6l2 2-2 2M8 10h4')
        const logs = at(root, 18, 80, `${popup}width:324px;padding:12px 14px;font:12px/24px monospace`)
        add(logs, muted, en ? '10:24:01  Connecting…' : '10:24:01  正在连接…')
        add(logs, '', en ? '10:24:02  Connected · 12 tools' : '10:24:02  已连接 · 12 个工具')
        return p => {
          const connected = p >= .24
          dot.style.color = connected ? 'var(--ds-success,#16965a)' : 'var(--dsw-alias-state-warning-primary,#c17e12)'
          const move = ease(p, .24, .5)
          pointer(220 + 96 * move, 110 - 65 * move, press(p, .5), 1 - ease(p, .56, .7))
          terminal.style.background = move === 1 ? tint : 'transparent'
          reveal(logs, ease(p, .5, .64))
        }
      }

      function smartList() {
        const draft = at(root, 20, 18, `${box}width:320px;padding:12px 16px;font-size:14px;line-height:25px;white-space:pre`)
        const first = add(draft, 'width:max-content', en ? '1. Review changes' : '1. 检查改动')
        const second = add(draft, 'width:max-content')
        const third = add(draft, `width:max-content;color:${accent}`, '3. ')
        const key = at(root, 180, 132, `${box}${surface}padding:4px 12px;font-size:12px;border-radius:7px`, en ? 'New line' : '换行')
        const text = en ? 'Run tests' : '运行测试'
        return p => {
          const down = press(p, .20) + press(p, .72)
          key.style.transform = `translateX(-50%) scale(${1 - .08 * down})`
          key.style.background = down > .2 ? tint : 'var(--dsw-alias-bg-layer-2,Canvas)'
          const line = '2. ' + text.slice(0, Math.floor(text.length * ease(p, .33, .61)))
          if (second.textContent !== line) second.textContent = line
          reveal(second, ease(p, .20, .26))
          reveal(third, ease(p, .72, .78))
          const active = p < .20 ? first : p < .72 ? second : third
          for (const row of [first, second, third]) row.style.borderRight = row === active ? `2px solid ${accent}` : ''
        }
      }

      function attach() {
        const name = en ? 'Sales.csv' : '销售数据.csv'
        const composer = at(root, 12, 14, `${box}width:336px;height:156px;border-radius:18px;padding:10px 12px;display:flex;flex-direction:column;justify-content:space-between`)
        const rail = add(composer, 'display:flex')
        const [drawCard] = composerDemoCards(rail, [[name, 24]])
        drawCard(1)
        add(composer, 'line-height:20px', en ? 'Summarize the sales trends.' : '总结一下销售趋势。')
        const toolbar = add(composer, 'display:flex;align-items:center;gap:8px')
        const fill = 'var(--dsw-specific-selector,rgba(128,128,128,.12))'
        const circle = `${center}flex:none;width:32px;height:32px;line-height:0;border-radius:50%;corner-shape:round;background:${fill};`
        const plus = add(toolbar, circle)
        const clip = add(toolbar, circle)
        composerDemoGlyph(plus, 16, 16, 1.5, 'M8 2.5v11M2.5 8h11')
        composerDemoGlyph(clip, 16, 16, 1.5, QUICK_ATTACH_ICON_PATH)
        const picker = at(root, 52, 10, `${popup}width:248px;padding:10px`)
        add(picker, `${muted}margin:0 6px 6px`, en ? 'Documents' : '文档')
        const file = add(picker, 'border-radius:6px;padding:6px 10px', name)
        add(picker, `${muted}padding:6px 10px`, en ? 'Notes.md' : '笔记.md')
        return p => {
          const enter = ease(p, 0, .2), pick = ease(p, .3, .53)
          pointer(196 - 115 * enter + 63 * pick, 112 + 31 * enter - 83 * pick, press(p, .21) + press(p, .55), 1 - ease(p, .64, .76))
          clip.style.background = p > .12 && p < .6 ? tint : fill
          file.style.background = p > .46 ? tint : ''
          reveal(picker, ease(p, .2, .3) - ease(p, .56, .65))
          reveal(rail, ease(p, .61, .75))
        }
      }

      function time() {
        const slide = tabs(57, 10, 80, en ? ['Default', 'Compact', 'Remove'] : ['默认', '简化', '移除'])
        const panel = at(root, 12, 54, `${box}width:336px;height:116px;background:#8881`)
        at(panel, 12, 9, `${muted}font-family:monospace`, 'time-context')
        const full = at(panel, 12, 36, 'line-height:22px;white-space:pre-line', en
          ? 'Current date: 2026-06-01\nTime zone: UTC\nDay of week: Monday' : '当前日期：2026-06-01\n时区：UTC\n星期一')
        const compact = at(panel, 12, 55, 'font:12px monospace', 'Current date: 2026-06-01 UTC Monday')
        const removed = at(panel, 12, 52, `${center}width:310px;${muted}`, en ? 'No date included' : '未注入时间信息')
        return p => {
          const first = ease(p, .28, .4), last = ease(p, .64, .76)
          slide(first + last)
          pointer(100 + 80 * (ease(p, .08, .28) + ease(p, .46, .64)), 28, press(p, .28) + press(p, .64), 1 - ease(p, .71, .85))
          reveal(full, 1 - first); reveal(compact, first - last); reveal(removed, last)
        }
      }

      function search() {
        const query = en ? 'palette' : '配色'
        const field = at(root, 12, 10, `${box}width:336px;padding:7px 12px;display:flex;gap:9px;align-items:center`)
        const lens = add(field, 'position:relative;width:12px;height:12px;border:1.5px solid currentColor;border-radius:50%;opacity:.7')
        at(lens, 8, 10, 'width:6px;height:1.5px;transform:rotate(45deg);background:currentColor')
        const input = add(field, `min-height:19px;border-right:1px solid ${accent}`)
        const rows = [en ? 'Design review' : '设计评审', en ? 'UI mockups' : '界面草图'].map((title, i) => {
          const row = at(root, 12, 54 + i * 59, 'width:336px;padding:6px 12px;border-radius:9px', title)
          const snippet = add(row, `display:flex;white-space:pre;margin-top:3px;${muted}`)
          add(snippet, '', i ? 'UI-' : en ? 'Try a warmer ' : '试试更暖的')
          add(snippet, 'background:#fbbf2455;border-radius:3px', query)
          add(snippet, '', i ? '.png' : en ? ' for the page.' : '方案。')
          return row
        })
        return p => {
          const text = query.slice(0, Math.ceil(query.length * ease(p, .05, .33)))
          if (input.textContent !== text) input.textContent = text
          reveal(rows[0], ease(p, .29, .44)); reveal(rows[1], ease(p, .4, .55))
          const move = ease(p, .46, .72)
          rows[1].style.background = move > .75 ? tint : ''
          pointer(140 + 44 * move, 30 + 102 * move, 0, 1 - ease(p, .76, .9))
        }
      }

      function suggestions() {
        const question = en ? 'Show an example' : '给我一个示例'
        at(root, 12, 14, 'font-size:14px', en ? 'Caching avoids repeated requests.' : '使用缓存可以减少重复请求。')
        const chips = at(root, 12, 54, 'display:flex;gap:8px;align-items:center')
        const chip = `${box}padding:7px 12px;`
        const first = add(chips, chip, question)
        const second = add(chips, chip, en ? 'When does it expire?' : '缓存何时过期？')
        add(chips, 'font-size:17px', '↻')
        const composer = at(root, 10, 103, `${box}width:340px;height:66px;border-radius:16px`)
        const draft = at(composer, 14, 13, `border-right:1.5px solid ${accent};padding-right:2px`, question)
        const arrow = at(composer, 296, 23, `${center}${primary}width:32px;height:32px;border-radius:50%;font-size:18px`, '↑')
        return p => {
          const move = ease(p, .23, .49), insert = ease(p, .49, .62)
          reveal(first, ease(p, .05, .18)); reveal(second, ease(p, .12, .25))
          first.style.background = p > .39 && p < .64 ? tint : ''
          reveal(draft, insert); arrow.style.opacity = String(.3 + .7 * insert)
          pointer(232 - 158 * move, 122 - 50 * move, press(p, .49), 1 - ease(p, .56, .72))
        }
      }

      function selection() {
        const line = at(root, 14, 18, 'display:flex;gap:5px;font-size:14px')
        const term = add(line, 'position:relative;font-weight:600', 'TTL')
        const highlight = at(term, 0, 0, `inset:0;background:color-mix(in srgb,${accent} 24%,transparent);transform-origin:left`)
        add(line, '', en ? 'controls cache expiry.' : '决定缓存的有效期。')
        const ask = at(root, 14, 47, `${primary}padding:5px 12px`, en ? 'Follow up' : '追问')
        const panel = at(root, 14, 46, `${popup}width:332px;height:122px;padding:10px 14px`)
        add(panel, `${muted}padding-left:8px;border-left:2px solid ${accent}`, 'TTL')
        const query = at(panel, 12, 37, `padding:5px 10px;background:${tint};border-radius:8px`, en ? 'What does it mean?' : '这个缩写是什么意思？')
        const send = at(panel, 256, 37, `${primary}padding:5px 10px`, en ? 'Send' : '发送')
        const answer = at(panel, 14, 80, '', en ? 'Time to live — how long a cache entry lasts.' : 'Time to Live，指缓存条目的存活时间。')
        return p => {
          const select = ease(p, .03, .17), open = ease(p, .32, .44), submit = ease(p, .48, .69)
          highlight.style.transform = `scaleX(${select})`
          reveal(ask, ease(p, .15, .22) - open); reveal(panel, open)
          reveal(query, ease(p, .42, .54)); reveal(answer, ease(p, .71, .83))
          send.style.opacity = String(1 - ease(p, .69, .76))
          pointer(14 + 28 * select + 254 * submit, 28 + 33 * ease(p, .18, .3) + 36 * submit, press(p, .32) + press(p, .69), 1 - ease(p, .7, .83))
        }
      }

      function instructions() {
        const slide = tabs(8, 8, 68, en ? ['Edit', 'Preview'] : ['编辑', '预览'])
        const cancel = at(root, 200, 9, `${center}${box}width:72px;height:29px;border-radius:8px`, en ? 'Cancel' : '取消')
        const save = at(root, 278, 9, `${center}${primary}width:72px;height:29px`, en ? 'Save' : '保存')
        const done = at(root, 278, 9, `${center}width:72px;height:29px;border-radius:8px;background:#16a34a22`, en ? 'Saved' : '已保存')
        at(root, 12, 46, muted, '~/.agents/AGENTS.md')
        const next = en ? 'Use bullet points.' : '使用项目符号。'
        const pane = `${box}height:96px;padding:10px;background:#8881;`
        const edit = at(root, 8, 71, `${pane}width:344px;font-family:monospace`, en ? '# Replies' : '# 回答格式')
        const text = add(edit, `margin-top:10px;width:max-content;border-right:1px solid ${accent}`)
        const preview = at(root, 8, 71, `${pane}width:344px;${surface}`)
        add(preview, 'font-size:17px;font-weight:600', en ? 'Replies' : '回答格式')
        add(preview, 'margin-top:6px', next)
        return p => {
          const show = ease(p, .4, .51), move = ease(p, .52, .72), saved = ease(p, .73, .83)
          const content = next.slice(0, Math.round(next.length * ease(p, .02, .27)))
          if (text.textContent !== content) text.textContent = content
          slide(show); reveal(edit, 1 - show); reveal(preview, show)
          cancel.style.opacity = content && !saved ? '1' : '.5'
          save.style.opacity = String(1 - saved)
          reveal(done, saved)
          pointer(120 - 7 * ease(p, .22, .4) + 201 * move, 108 - 85 * ease(p, .22, .4), press(p, .4) + press(p, .73), 1 - saved)
        }
      }

      function fullAccessPreview() {
        const labels = en ? ['Read Only', 'Workspace Write', 'Full access'] : ['仅可查看', '工作区内修改', '完全权限']
        const menu = at(root, 86, 12, `${popup}width:188px;padding:5px;`)
        const rows = labels.map(label => add(menu, 'padding:5px 12px;border-radius:7px;', label))
        const current = at(root, 86, 125, `${box}${center}width:188px;height:36px;`)
        return p => {
          current.textContent = labels[p < .55 ? 1 : 2] + '  ▾'
          rows[2].style.background = p > .35 ? tint : ''
          pointer(222, 147 - 58 * ease(p, .15, .45), press(p, .53), 1 - ease(p, .56, .7))
          reveal(menu, ease(p, .05, .2) - ease(p, .55, .65))
        }
      }

      function archiveDeletePreview() {
        const row = at(root, 6, 3, `${muted}width:285px;height:26px;line-height:26px;padding-left:22px;background:#8882;border-radius:8px`, en ? 'Sample conversation' : '示例会话')
        at(row, 233, -3, 'font-size:16px', '…')
        function icon(parent, path) {
          const svg = stage.ownerDocument.createElementNS('http://www.w3.org/2000/svg', 'svg')
          svg.setAttribute('viewBox', '0 0 24 24')
          svg.style.cssText = 'width:13px;height:13px;stroke:currentColor;stroke-width:1.8;fill:none;stroke-linecap:round;stroke-linejoin:round'
          const shape = stage.ownerDocument.createElementNS('http://www.w3.org/2000/svg', 'path')
          shape.setAttribute('d', path)
          svg.appendChild(shape)
          parent.appendChild(svg)
        }
        const archiveIcon = 'M3 4h18v5H3zM5 9v11h14V9M10 13h4'
        icon(at(row, 262, 6, 'line-height:1'), archiveIcon)
        for (let i = 0; i < 5; i++) at(root, 28, 40 + 27 * i, `height:8px;width:${[140, 94, 124, 82, 117][i]}px;background:#8882;border-radius:4px`)
        const menu = at(root, 128, 28, `${popup}width:218px;padding:4px 8px;overflow:hidden;font-size:12px`)
        function entry(label, path, shortcut = '') {
          const line = add(menu, 'display:flex;align-items:center;gap:6px;height:21px;padding:0 4px')
          icon(line, path)
          add(line, '', label)
          if (shortcut) add(line, `${muted}font-size:11px;margin-left:auto`, shortcut)
          return line
        }
        const divider = () => add(menu, 'height:1px;margin:2px 4px;background:#8884')
        entry(en ? 'Rename' : '重命名', 'M12 5H5v14h14v-7M10 14l1-4 8-8 3 3-8 8z', 'Ctrl + Alt + G')
        entry(en ? 'Fork session' : '分叉会话', 'M6 4v16M6 12h5q7 0 7-7m-3 2 3-4 3 4', 'Ctrl + Alt + F')
        divider()
        entry(en ? 'Copy Session ID' : '复制 Session ID', 'M8 8h12v12H8zM4 16V4h12')
        entry(en ? 'Open in app' : '在应用中打开', 'M5 19 19 5M6 5h13v13', '❯')
        divider()
        entry(en ? 'Unarchive' : '取消归档', archiveIcon)
        const item = entry(en ? 'Delete permanently' : '永久删除', 'M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7')
        item.style.color = 'var(--dsw-alias-text-error,#d04444)'
        return p => {
          const show = ease(p, .32, .58)
          menu.style.height = `${125 + 21 * show}px`
          item.style.opacity = String(show)
          item.style.transform = `translateY(${(show - 1) * 7}px)`
        }
      }

      function archive() {
        const panel = at(root, 12, 10, `${box}width:336px;height:160px`)
        at(panel, 14, 12, 'font-weight:600', en ? 'Archived' : '已归档会话')
        at(panel, 196, 12, `${muted}width:124px;text-align:right`, en ? 'Grace period · 3d' : '宽限期 · 3 天')
        const track = at(panel, 14, 41, `height:3px;width:306px;background:${accent};border-radius:4px;transform-origin:left`)
        const row = 'display:flex;align-items:center;justify-content:space-between;width:306px;padding:9px 10px;border-radius:8px;'
        const expired = at(panel, 14, 54, `${row}background:#d977061c`, en ? 'Old draft · 7d' : '旧版草稿 · 7 天前')
        add(expired, muted, en ? 'Expired' : '已过期')
        const recent = at(panel, 14, 101, `${row}background:#8881`, en ? 'Weekly report · 1d' : '本周报告 · 1 天前')
        add(recent, muted, en ? 'Protected' : '保护中')
        const result = at(panel, 24, 112, muted, en ? '1 archive removed · 2.4 MB freed' : '已清理 1 个归档 · 释放 2.4 MB')
        return p => {
          const scan = ease(p, .03, .4), clean = ease(p, .42, .58)
          track.style.transform = `scaleX(${scan})`; track.style.opacity = String(1 - clean)
          expired.style.opacity = String(1 - clean); expired.style.transform = `translateX(${-30 * clean}px)`
          recent.style.transform = `translateY(${-47 * ease(p, .52, .68)}px)`
          reveal(result, ease(p, .66, .78))
        }
      }

      function taskbarBadge() {
        const whalePath = 'M48.8354 10.0479C48.3232 9.79199 48.1025 10.2798 47.8032 10.5278C47.7007 10.6079 47.6143 10.7119 47.5273 10.8076C46.7793 11.624 45.9048 12.1597 44.7622 12.0957C43.0923 12 41.666 12.5356 40.4058 13.8398C40.1377 12.2319 39.2476 11.272 37.8926 10.6558C37.1836 10.3359 36.4668 10.0156 35.9702 9.31982C35.6235 8.82373 35.5293 8.27197 35.356 7.72754C35.2456 7.3999 35.1353 7.06396 34.7651 7.00781C34.3633 6.94385 34.2056 7.2876 34.0479 7.57568C33.418 8.75195 33.1733 10.0479 33.1973 11.3599C33.2524 14.312 34.4736 16.6641 36.8999 18.3359C37.1758 18.5278 37.2466 18.7197 37.1597 19C36.9946 19.5757 36.7974 20.1357 36.624 20.7119C36.5137 21.0801 36.3486 21.1597 35.9624 21C34.6309 20.4321 33.481 19.5918 32.4644 18.5757C30.7393 16.8721 29.1792 14.9917 27.2334 13.52C26.7764 13.1758 26.3193 12.856 25.8467 12.5518C23.8618 10.584 26.1069 8.96777 26.627 8.77588C27.1704 8.57568 26.8159 7.8877 25.0591 7.896C23.3022 7.90381 21.6953 8.50391 19.647 9.30371C19.3477 9.42383 19.0322 9.51172 18.7095 9.58398C16.8501 9.22363 14.9199 9.14355 12.9033 9.37598C9.10596 9.80762 6.07275 11.6396 3.84326 14.7681C1.16455 18.5278 0.53418 22.7998 1.30664 27.2559C2.11768 31.9521 4.46582 35.8398 8.07373 38.8799C11.8159 42.0322 16.1255 43.5762 21.041 43.2803C24.0269 43.104 27.3516 42.6963 31.1016 39.4561C32.0469 39.936 33.0396 40.1279 34.686 40.272C35.9546 40.3921 37.1758 40.208 38.1211 40.0078C39.6021 39.688 39.4995 38.2881 38.9639 38.0322C34.623 35.9678 35.5762 36.8081 34.71 36.1279C36.9155 33.4639 40.2402 30.6958 41.54 21.728C41.6426 21.0161 41.5557 20.5679 41.54 19.9917C41.5322 19.6396 41.6108 19.5039 42.0049 19.4639C43.0923 19.3359 44.1479 19.0317 45.1167 18.4878C47.9292 16.9199 49.064 14.3438 49.3315 11.2559C49.3711 10.7837 49.3237 10.2959 48.8354 10.0479ZM24.3262 37.8398C20.1196 34.4639 18.0791 33.3521 17.2358 33.3999C16.4482 33.4482 16.5898 34.3682 16.7632 34.9678C16.9443 35.5601 17.1812 35.9683 17.5117 36.4878C17.7402 36.832 17.8979 37.3442 17.2832 37.728C15.9282 38.584 13.5728 37.4399 13.4624 37.3838C10.7207 35.7358 8.42822 33.5601 6.81348 30.584C5.25342 27.7197 4.34766 24.6479 4.19775 21.3677C4.1582 20.5757 4.38672 20.2959 5.15869 20.1519C6.17529 19.96 7.22314 19.9199 8.23926 20.0718C12.5327 20.7119 16.1885 22.6719 19.2529 25.7759C21.002 27.5439 22.3252 29.6558 23.6885 31.7202C25.1377 33.9121 26.6978 36 28.6831 37.7119C29.3843 38.312 29.9434 38.7681 30.479 39.104C28.8643 39.2881 26.1699 39.3281 24.3262 37.8398Z'
        const feeds = [
          { y: 14, dot: '#16a34a', label: en ? 'Session A · Reply finished' : '会话 A · 本轮回复已完成' },
          { y: 50, dot: '#d97706', label: en ? 'Session B · Approval needed' : '会话 B · 等待权限批准' },
        ].map(({ y, dot, label }) => {
          const card = at(root, 42, y, `${surface}${box}width:276px;height:30px;padding:0 12px;border-radius:9px;display:flex;align-items:center;gap:8px;font-size:12px`)
          add(card, `width:7px;height:7px;border-radius:50%;background:${dot};flex:none`)
          add(card, 'overflow:hidden;text-overflow:ellipsis', label)
          return card
        })

        // Miniature Windows 11 taskbar strip along the bottom of the stage.
        const bar = at(root, 18, 102, `${surface}${box}width:324px;height:66px;border-radius:14px;display:flex;align-items:center;justify-content:center;gap:22px;background:color-mix(in srgb,var(--dsw-alias-bg-layer-2,Canvas) 82%,rgba(128,128,128,.16))`)

        // Left neighbor: Windows Start icon
        const winBtn = add(bar, 'display:grid;grid-template-columns:10px 10px;gap:2px;opacity:.72')
        for (let i = 0; i < 4; i++) add(winBtn, 'width:10px;height:10px;border-radius:1.5px;background:#3894ee')

        // Center focal button: DeepSeek Harness taskbar tile
        const appBtn = add(bar, `${center}position:relative;width:54px;height:52px;border-radius:10px;background:color-mix(in srgb,var(--dsw-alias-bg-layer-3,Canvas) 80%,rgba(128,128,128,.14));border:1px solid var(--dsw-alias-border-l2,#8883)`)
        const tile = add(appBtn, `${center}width:36px;height:36px;border-radius:9px;background:#ffffff;box-shadow:0 1px 4px rgba(0,0,0,.14);margin-top:-3px`)
        const svg = stage.ownerDocument.createElementNS('http://www.w3.org/2000/svg', 'svg')
        svg.setAttribute('viewBox', '0 0 50 50')
        svg.style.cssText = 'width:26px;height:26px;display:block;color:#18181b'
        const shape = stage.ownerDocument.createElementNS('http://www.w3.org/2000/svg', 'path')
        shape.setAttribute('d', whalePath)
        shape.setAttribute('fill', 'currentColor')
        svg.appendChild(shape)
        tile.appendChild(svg)

        // Running indicator pill under the icon
        at(appBtn, 20, 44, 'width:14px;height:3px;border-radius:99px;background:var(--dsw-alias-label-tertiary,#888)')

        // Expanding pop ripple behind the badge
        const pulse = at(appBtn, 32, 0, 'width:22px;height:22px;border-radius:50%;border:2px solid #1c1d22;opacity:0;transform-origin:center')

        // Top-right unread count badge (dark charcoal + crisp 1.5px light border + centered white digit)
        const badge = at(appBtn, 32, 0, `${center}width:22px;height:22px;border-radius:50%;background:#1c1d22;color:#ffffff;border:1.5px solid rgba(255,255,255,.88);box-shadow:0 2px 6px rgba(0,0,0,.28);font-size:12px;font-weight:700;line-height:1;font-variant-numeric:tabular-nums;transform-origin:center`, '1')

        // Right neighbor: Folder icon
        add(bar, 'width:24px;height:18px;border-radius:4px;background:#f5bd41;opacity:.75')

        function springPop(t) {
          if (t <= 0) return 0
          if (t >= 1) return 1
          return 1 - Math.exp(-6.5 * t) * Math.cos(t * Math.PI * 2.2)
        }

        return p => {
          const firstIn = ease(p, .12, .24)
          const secondIn = ease(p, .50, .62)
          reveal(feeds[0], firstIn)
          reveal(feeds[1], secondIn)

          const pop1 = Math.max(0, Math.min(1, (p - .14) / .24))
          const pop2 = Math.max(0, Math.min(1, (p - .52) / .22))

          if (p < .14) {
            badge.style.opacity = '0'
            badge.style.transform = 'scale(0.3)'
            badge.textContent = '1'
            pulse.style.opacity = '0'
            pulse.style.transform = 'scale(0.8)'
            return
          }

          const showSecond = p >= .52
          const nextText = showSecond ? '2' : '1'
          if (badge.textContent !== nextText) badge.textContent = nextText

          const scale = showSecond
            ? (1 + 0.24 * Math.sin(Math.min(1, pop2) * Math.PI) * Math.exp(-2.2 * pop2))
            : springPop(pop1)
          badge.style.opacity = String(Math.min(1, pop1 * 3.5))
          badge.style.transform = `scale(${scale.toFixed(3)})`

          const wave = showSecond ? pop2 : pop1
          const waveAlpha = wave > 0 && wave < 0.85 ? (1 - wave / 0.85) * 0.45 : 0
          pulse.style.opacity = waveAlpha.toFixed(3)
          pulse.style.transform = `scale(${(0.95 + wave * 0.85).toFixed(3)})`
        }
      }
    }

    // --- src/client/ui/demos/player.js ---
    const DEMO_LOOP_MS = 2500

    const FEATURE_SCENES = Object.freeze({
      'effort-slider': createEffectsScene,
      'smooth-stream': createEffectsScene,
      'paste-dock': createComposerScene,
      'attach-cards': createComposerScene,
      'prompt-presets': createPromptsScene,
      'prompt-polish': createPromptsScene,
      'sort-recency': createWorkspaceScene,
      'sort-running': createWorkspaceScene,
      'folder-pin': createWorkspaceScene,
      'temp-workspace': createWorkspaceScene,
      'lan-access': createLanScene,
      'quick-attach': createGeneralScene,
      'smart-list': createGeneralScene,
      'cache-hit': createGeneralScene,
      'archive-delete': createGeneralScene,
      'full-access': createGeneralScene,
      'connector-monitor': createGeneralScene,
      'session-find': createGeneralScene,
      'enter-newline': createGeneralScene,
      'time-context': createGeneralScene,
      'session-search': createGeneralScene,
      'followup-suggestions': createGeneralScene,
      'selection-followup': createGeneralScene,
      instructions: createGeneralScene,
      'archive-cleaner': createGeneralScene,
      'taskbar-badge': createGeneralScene,
    })

    // A fixed logical viewport keeps the aspect ratio even on a narrow screen.
    // Scene creation and all timers are deferred until a preview is actually open.
    function mountFeatureDemo(container, id, english) {
      if (!Object.hasOwn(FEATURE_SCENES, id)) return () => {}
      const doc = container.ownerDocument
      const win = doc.defaultView
      const stage = doc.createElement('div')
      stage.style.cssText = 'position:absolute;inset:0 auto auto 0;width:360px;height:180px;transform-origin:0 0;overflow:hidden;pointer-events:none;user-select:none;isolation:isolate;font-size:13px;font-weight:400;line-height:1.5;text-align:left'
      stage.setAttribute('aria-hidden', 'true')
      stage.setAttribute('inert', '')
      container.appendChild(stage)
      const resize = () => { stage.style.transform = `scale(${container.clientWidth / 360})` }
      resize()
      let scene
      try {
        scene = FEATURE_SCENES[id](stage, id, english)
        scene.seek(0)
      } catch (error) {
        scene?.destroy?.()
        stage.remove()
        throw error
      }
      const observer = win.ResizeObserver ? new win.ResizeObserver(resize) : null
      observer?.observe(container)
      if (!observer) win.addEventListener('resize', resize)
      const motion = win.matchMedia?.('(prefers-reduced-motion: reduce)')
      let lastTime = null
      let elapsed = 0
      let handle = null
      let disposed = false
      const frame = (now) => {
        handle = null
        if (disposed || doc.hidden) return
        if (lastTime !== null) elapsed += now - lastTime
        lastTime = now
        const once = motion?.matches
        const progress = (once ? Math.min(elapsed, DEMO_LOOP_MS) : elapsed % DEMO_LOOP_MS) / DEMO_LOOP_MS
        scene.seek(progress)
        if (!once || elapsed < DEMO_LOOP_MS) handle = win.requestAnimationFrame(frame)
      }
      const sync = () => {
        lastTime = null
        if (handle !== null) win.cancelAnimationFrame(handle)
        handle = null
        if (!doc.hidden && !disposed) handle = win.requestAnimationFrame(frame)
      }
      doc.addEventListener('visibilitychange', sync)
      motion?.addEventListener?.('change', sync)
      sync()
      return () => {
        if (disposed) return
        disposed = true
        if (handle !== null) win.cancelAnimationFrame(handle)
        observer?.disconnect()
        if (!observer) win.removeEventListener('resize', resize)
        motion?.removeEventListener?.('change', sync)
        doc.removeEventListener('visibilitychange', sync)
        scene.destroy?.()
        stage.remove()
      }
    }

    // --- src/client/ui/demos/tooltip.js ---
    const demoSurface = 'var(--dsw-alias-bg-layer-2, var(--ds-surface-card, Canvas))'
    const demoBorder = '1px solid var(--dsw-alias-border-l2, var(--ds-border-subtle, ButtonBorder))'
    const demoAccent = 'var(--dsw-alias-state-business-primary, var(--ds-accent-primary, Highlight))'

    // Prefer the space above the trigger, keeping the pointer near the leading third.
    function featureDemoPlacement(anchor, width, height, viewportWidth, viewportHeight) {
      const edge = 10
      const gap = 10
      const center = anchor.left + anchor.width / 2
      const left = Math.max(edge, Math.min(center - width * 0.28, viewportWidth - width - edge))
      const above = anchor.top - gap - edge
      const below = viewportHeight - anchor.bottom - gap - edge
      const up = height <= above || above >= below
      const maxHeight = Math.max(0, up ? above : below)
      return {
        left,
        top: up ? anchor.top - gap - Math.min(height, maxHeight) : anchor.bottom + gap,
        pointer: Math.max(16, Math.min(center - left, width - 16)),
        up,
        maxHeight,
      }
    }

    function createFeatureDemoButton(R) {
      const h = R.createElement
      return function FeatureDemoButton({ id, title, description }) {
        const [open, setOpen] = R.useState(false)
        const triggerRef = R.useRef(null)
        const popoverRef = R.useRef(null)
        const stageRef = R.useRef(null)
        const tooltipId = R.useId()
        const english = t('demo.locale') === 'en'

        R.useLayoutEffect(() => {
          if (!open) return
          const button = triggerRef.current
          const panel = popoverRef.current
          const content = stageRef.current.parentElement
          const arrow = panel.firstElementChild
          const doc = button.ownerDocument
          const win = doc.defaultView
          const close = () => setOpen(false)
          const position = () => {
            const anchor = button.getBoundingClientRect()
            const { left, top, pointer, up, maxHeight } = featureDemoPlacement(
              anchor, panel.offsetWidth, content.scrollHeight + 2, doc.documentElement.clientWidth, win.innerHeight,
            )
            content.style.maxHeight = `${Math.max(0, maxHeight - 2)}px`
            panel.style.left = `${left}px`
            panel.style.top = `${top}px`
            arrow.style.left = `${pointer - 1}px`
            arrow.style.top = up ? '100%' : '0'
            arrow.style.transform = `translate(-50%, -50%) rotate(${up ? 135 : -45}deg)`
          }
          const outside = (event) => !button.contains(event.target) && !panel.contains(event.target)
          const onClick = (event) => {
            if (!outside(event)) return
            if (event.target.closest?.('[data-tweakeroo-switch]')) {
              event.preventDefault()
              event.stopPropagation()
            }
            close()
          }
          const onKey = (event) => {
            if (event.key === 'Escape') {
              event.preventDefault()
              event.stopPropagation()
              close()
              button.focus({ preventScroll: true })
            } else if (event.key === 'Tab') {
              close()
            } else if (event.target === button && content.scrollHeight > content.clientHeight &&
              (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
              event.preventDefault()
              content.scrollTop += event.key === 'ArrowDown' ? 40 : -40
            }
          }

          // The top layer escapes the settings cards' overflow and stacking contexts.
          panel.showPopover?.()
          position()
          const unmount = mountFeatureDemo(stageRef.current, id, english)
          if (!win.matchMedia('(prefers-reduced-motion: reduce)').matches) {
            panel.animate?.([{ opacity: 0, transform: 'scale(.98)' }, { opacity: 1, transform: 'scale(1)' }],
              { duration: 150, easing: 'ease-out' })
          }
          const visibility = new win.IntersectionObserver(([entry]) => {
            if (!entry.isIntersecting) close()
          })
          visibility.observe(button)
          const resize = new win.ResizeObserver(position)
          resize.observe(panel)
          resize.observe(button)
          win.addEventListener('scroll', position, true)
          win.addEventListener('resize', position)
          win.addEventListener('click', onClick, true)
          win.addEventListener('keydown', onKey, true)
          return () => {
            win.removeEventListener('scroll', position, true)
            win.removeEventListener('resize', position)
            win.removeEventListener('click', onClick, true)
            win.removeEventListener('keydown', onKey, true)
            resize.disconnect()
            visibility.disconnect()
            unmount()
            panel.hidePopover?.()
          }
        }, [open, id, english])

        return h(R.Fragment, null,
          h('button', {
            type: 'button', ref: triggerRef, 'data-tweakeroo-demo': id,
            'aria-label': t('demo.label', { title }), 'aria-expanded': open,
            'aria-describedby': open ? tooltipId : undefined,
            onClick: (event) => {
              event.stopPropagation()
              event.currentTarget.focus({ preventScroll: true })
              setOpen(!open)
            },
            style: {
              display: 'inline-grid', flexShrink: 0, placeItems: 'center', verticalAlign: 'middle',
              width: 24, height: 24, margin: '-3px -3px -2px 3px', padding: 0,
              cursor: 'pointer', touchAction: 'manipulation', border: 0, borderRadius: '50%',
              color: demoAccent, outlineOffset: 1,
              background: open ? 'color-mix(in srgb, currentColor 12%, transparent)' : undefined,
            },
          }, h('svg', { width: 16, height: 16, viewBox: '0 0 16 16', 'aria-hidden': true },
            h('circle', { cx: 8, cy: 8, r: 6.7, stroke: 'currentColor', strokeWidth: 1.3, fill: open ? 'currentColor' : 'none' }),
            h('path', { d: 'M6.3 4.6 11.5 8l-5.2 3.4Z', fill: open ? demoSurface : 'currentColor' }),
          )),
          open && h('span', {
            ref: popoverRef, id: tooltipId, popover: 'manual', role: 'tooltip', 'data-tweakeroo-popover': id,
            style: {
              position: 'fixed', inset: 'auto', margin: 0, padding: 0, overflow: 'visible', zIndex: 1000,
              width: 'min(382px, 100vw - 20px)', boxSizing: 'border-box', borderRadius: 12,
              background: demoSurface, border: demoBorder, color: 'var(--dsw-alias-label-primary, CanvasText)',
              boxShadow: '0 6px 24px rgba(0,0,0,.16)',
            },
          },
          h('span', { 'aria-hidden': true, style: {
            position: 'absolute', width: 12, height: 12, boxSizing: 'border-box',
            background: demoSurface, borderTop: demoBorder, borderRight: demoBorder,
          } }),
          h('span', { style: {
            display: 'block', boxSizing: 'border-box', overflowY: 'auto', overscrollBehavior: 'contain',
            padding: 10, borderRadius: 'inherit',
          } },
          h('span', { ref: stageRef, 'aria-hidden': true, style: {
            display: 'block', position: 'relative', overflow: 'hidden', width: '100%', aspectRatio: '360 / 180', borderRadius: 8,
          } }),
          h('span', { style: {
            display: 'block', margin: '10px 4px 2px', fontSize: 13, lineHeight: 1.55, overflowWrap: 'anywhere',
          } }, description))),
        )
      }
    }

    // --- src/client/ui/primitives/controls.js ---
    // Core UI control primitives for dsh-tweakeroo "更多设置" pages.



    function createBasicPrimitives(R) {
      const h = R.createElement
      const FeatureDemoButton = createFeatureDemoButton(R)

      function ToggleSwitch({ checked, onChange, disabled, ariaLabel }) {
        return h(
          'button',
          {
            type: 'button',
            role: 'switch',
            'data-tweakeroo-switch': '',
            disabled: Boolean(disabled),
            'aria-checked': Boolean(checked),
            'aria-label': ariaLabel,
            onClick: () => { if (!disabled) onChange(!checked) },
            style: {
              position: 'relative',
              display: 'inline-flex',
              alignItems: 'center',
              width: 40,
              height: 22,
              padding: 2,
              borderRadius: 999,
              border: 'none',
              cursor: disabled ? 'not-allowed' : 'pointer',
              opacity: disabled ? 0.5 : 1,
              flexShrink: 0,
              transition: 'background-color 160ms ease',
              backgroundColor: checked
                ? 'var(--dsw-static-deepseek-500, var(--ds-accent-primary, #2563eb))'
                : 'var(--dsw-alias-state-idle-primary, rgba(128, 128, 128, 0.35))',
            },
          },
          h('span', {
            style: {
              display: 'block',
              width: 18,
              height: 18,
              borderRadius: '50%',
              backgroundColor: '#ffffff',
              boxShadow: '0 1px 2px rgba(0, 0, 0, 0.22)',
              transition: 'transform 160ms ease',
              transform: checked ? 'translateX(18px)' : 'translateX(0px)',
            },
          }),
        )
      }

      function PillTabs({ tabs, activeId, onChange, searching }) {
        const trackRef = R.useRef ? R.useRef(null) : { current: null }
        const indicatorRef = R.useRef ? R.useRef(null) : { current: null }
        const dragRef = R.useRef
          ? R.useRef({
            active: false,
            dragging: false,
            pointerId: null,
            startX: 0,
            baseLeft: 0,
            currentLeft: 0,
            slotWidth: 0,
            innerWidth: 0,
            lastX: 0,
            velocity: 0,
          })
          : { current: { active: false, dragging: false } }
        const [draggingUi, setDraggingUi] = R.useState ? R.useState(false) : [false, () => {}]
        const count = Math.max(1, tabs.length)
        const activeIndex = Math.max(0, tabs.findIndex((t) => t.id === activeId))

        const SPRING_TRANSITION = 'transform 260ms cubic-bezier(0.32, 1.45, 0.56, 1), box-shadow 180ms ease'

        const clampWithRubberBand = (val, min, max) => {
          if (val < min) return min - Math.min(16, (min - val) * 0.25)
          if (val > max) return max + Math.min(16, (val - max) * 0.25)
          return val
        }

        const onPointerDown = (event) => {
          if (event.button !== undefined && event.button !== 0) return
          const track = trackRef.current
          if (!track || typeof track.getBoundingClientRect !== 'function') return
          const rect = track.getBoundingClientRect()
          const innerWidth = Math.max(1, rect.width - 8)
          const slotWidth = innerWidth / count
          const relX = event.clientX - (rect.left + 4)
          const pressedIndex = Math.max(0, Math.min(count - 1, Math.floor(relX / slotWidth)))
          // Start dragging from where the pointer is: if grabbing the active pill, keep its exact
          // offset (no jump); if dragging from another tab, start from that tab's slot without center-snapping.
          const baseLeft = pressedIndex === activeIndex ? activeIndex * slotWidth : pressedIndex * slotWidth
          dragRef.current = {
            active: true,
            dragging: false,
            pointerId: event.pointerId,
            startX: event.clientX,
            lastX: event.clientX,
            velocity: 0,
            baseLeft,
            currentLeft: baseLeft,
            slotWidth,
            innerWidth,
          }
        }

        const onPointerMove = (event) => {
          const d = dragRef.current
          if (!d.active) return
          const dx = event.clientX - d.startX
          if (!d.dragging) {
            if (Math.abs(dx) < 3) return
            d.dragging = true
            setDraggingUi(true)
            try { trackRef.current?.setPointerCapture?.(d.pointerId) } catch { /* ignore */ }
          }
          const stepDx = event.clientX - d.lastX
          d.lastX = event.clientX
          d.velocity = d.velocity * 0.6 + stepDx * 0.4

          const maxLeft = d.innerWidth - d.slotWidth
          const rawLeft = d.baseLeft + dx
          const nextLeft = clampWithRubberBand(rawLeft, 0, maxLeft)
          d.currentLeft = nextLeft

          // Subtle velocity-driven Q-bounce squash & stretch at 60/120fps with zero React re-renders.
          const stretch = Math.min(0.08, Math.abs(d.velocity) * 0.004)
          const sx = 1.02 + stretch
          const sy = 0.98 - stretch * 0.6
          const el = indicatorRef.current
          if (el) {
            el.style.transition = 'none'
            el.style.width = `${d.slotWidth}px`
            el.style.transform = `translate3d(${nextLeft}px, 0, 0) scaleX(${sx.toFixed(3)}) scaleY(${sy.toFixed(3)})`
            el.style.boxShadow = '0 3px 10px rgba(0, 0, 0, 0.16)'
          }
        }

        const finishDrag = () => {
          const d = dragRef.current
          if (!d.active) return
          const wasDragging = d.dragging
          d.active = false
          d.dragging = false
          if (wasDragging) {
            try { trackRef.current?.releasePointerCapture?.(d.pointerId) } catch { /* ignore */ }
            // Snap to whichever slot the pill visually occupies (with slight velocity throw).
            const projectedLeft = d.currentLeft + d.velocity * 2.2
            const targetIdx = Math.max(0, Math.min(count - 1, Math.round(projectedLeft / Math.max(1, d.slotWidth))))
            const targetTab = tabs[targetIdx]
            const el = indicatorRef.current
            if (el) {
              el.style.transition = SPRING_TRANSITION
              el.style.width = `calc((100% - 8px) / ${count})`
              el.style.transform = `translate3d(${targetIdx * 100}%, 0, 0) scaleX(1) scaleY(1)`
              el.style.boxShadow = '0 1px 4px rgba(0, 0, 0, 0.12)'
            }
            setDraggingUi(false)
            if (targetTab && targetTab.id !== activeId) {
              onChange(targetTab.id)
            }
          }
        }

        const indicatorStyle = {
          position: 'absolute',
          top: 4,
          bottom: 4,
          left: 4,
          width: `calc((100% - 8px) / ${count})`,
          borderRadius: 8,
          boxSizing: 'border-box',
          pointerEvents: 'none',
          backgroundColor: 'var(--dsw-alias-button-elevated-fill, var(--dsw-alias-bg-layer-3, #ffffff))',
          border: '1px solid var(--dsw-alias-border-l2, rgba(128, 128, 128, 0.14))',
          boxShadow: '0 1px 4px rgba(0, 0, 0, 0.14)',
          transform: `translate3d(${activeIndex * 100}%, 0, 0) scaleX(1) scaleY(1)`,
          transition: SPRING_TRANSITION,
          willChange: 'transform',
        }

        return h(
          'div',
          {
            ref: trackRef,
            role: 'tablist',
            onPointerDown,
            onPointerMove,
            onPointerUp: finishDrag,
            onPointerCancel: finishDrag,
            style: {
              position: 'relative',
              display: 'grid',
              gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))`,
              padding: 4,
              borderRadius: 11,
              userSelect: 'none',
              touchAction: 'none',
              cursor: draggingUi ? 'grabbing' : 'pointer',
              backgroundColor: 'var(--dsw-alias-interactive-bg-hover, var(--ds-surface-muted, rgba(128, 128, 128, 0.11)))',
              border: '1px solid var(--dsw-alias-border-l2, var(--ds-border-subtle, rgba(128, 128, 128, 0.15)))',
            },
          },
          h('div', { ref: indicatorRef, 'aria-hidden': 'true', style: indicatorStyle }),
          tabs.map((tab) => {
            const active = tab.id === activeId
            return h(
              'button',
              {
                key: tab.id,
                type: 'button',
                role: 'tab',
                title: tab.label,
                'aria-label': tab.label,
                'aria-selected': active,
                onClick: () => {
                  if (searching || tab.id !== activeId) onChange(tab.id)
                },
                style: {
                  position: 'relative',
                  zIndex: 1,
                  minWidth: 0,
                  padding: '6px 8px',
                  borderRadius: 8,
                  border: 'none',
                  fontSize: 13,
                  fontWeight: active ? 600 : 500,
                  lineHeight: '18px',
                  cursor: draggingUi ? 'grabbing' : 'pointer',
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  backgroundColor: 'transparent',
                  transition: 'color 150ms ease, transform 220ms cubic-bezier(0.32, 1.45, 0.56, 1)',
                  transform: active && !draggingUi ? 'scale(1.02)' : 'scale(1)',
                  color: active
                    ? 'var(--dsw-alias-label-primary, var(--ds-text-primary, inherit))'
                    : 'var(--dsw-alias-label-secondary, var(--ds-text-secondary, rgba(128, 128, 128, 0.9)))',
                },
              },
              tab.shortLabel && tab.shortLabel !== tab.label
                ? [h('span', { key: 'full', 'data-full-label': '' }, tab.label), h('span', { key: 'short', 'data-short-label': '' }, tab.shortLabel)]
                : tab.label,
            )
          }),
        )
      }

      function SegmentedControl({ options, value, onChange, disabled }) {
        const trackRef = R.useRef ? R.useRef(null) : { current: null }
        const indicatorRef = R.useRef ? R.useRef(null) : { current: null }
        const btnRefs = R.useRef ? R.useRef([]) : { current: [] }
        const dragRef = R.useRef
          ? R.useRef({
            active: false,
            dragging: false,
            pointerId: null,
            startX: 0,
            lastX: 0,
            velocity: 0,
            baseLeft: 0,
            currentLeft: 0,
            pillWidth: 0,
            maxLeft: 0,
            slots: [],
          })
          : { current: { active: false, dragging: false } }
        const [draggingUi, setDraggingUi] = R.useState ? R.useState(false) : [false, () => {}]
        const [pillBox, setPillBox] = R.useState ? R.useState(null) : [null, () => {}]

        const count = Math.max(1, options.length)
        const activeIndex = Math.max(0, options.findIndex((o) => o.value === value))
        const SPRING_TRANSITION = 'transform 260ms cubic-bezier(0.32, 1.45, 0.56, 1), width 260ms cubic-bezier(0.32, 1.45, 0.56, 1), box-shadow 180ms ease'

        const measureSlots = () => {
          const track = trackRef.current
          if (track && typeof track.offsetWidth === 'number' && track.offsetWidth <= 0) return null
          const slots = []
          for (let i = 0; i < options.length; i++) {
            const btn = btnRefs.current[i]
            if (btn && typeof btn.offsetLeft === 'number' && btn.offsetWidth > 0) {
              slots.push({ left: Math.max(0, btn.offsetLeft - 2), width: btn.offsetWidth })
            }
          }
          return slots.length === options.length ? slots : null
        }

        const syncPillBox = () => {
          const slots = measureSlots()
          if (slots && slots[activeIndex]) {
            const target = slots[activeIndex]
            setPillBox((prev) => (prev && prev.left === target.left && prev.width === target.width ? prev : target))
          }
        }

        if (typeof R.useEffect === 'function') {
          R.useEffect(() => {
            syncPillBox()
            let rafId = null
            if (typeof requestAnimationFrame === 'function') {
              rafId = requestAnimationFrame(syncPillBox)
            }
            let ro = null
            const track = trackRef.current
            if (track && typeof ResizeObserver === 'function') {
              ro = new ResizeObserver(syncPillBox)
              ro.observe(track)
            }
            return () => {
              if (rafId !== null && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(rafId)
              if (ro) ro.disconnect()
            }
          }, [activeIndex, options.map((o) => String(o.label)).join('|')])
        }

        const clampWithRubberBand = (val, min, max) => {
          if (val < min) return min - Math.min(10, (min - val) * 0.25)
          if (val > max) return max + Math.min(10, (val - max) * 0.25)
          return val
        }

        const findNearestSlotIndex = (left, pillWidth, slots) => {
          const center = left + pillWidth * 0.5
          let bestIdx = 0
          let bestDist = Infinity
          for (let i = 0; i < slots.length; i++) {
            const slotCenter = slots[i].left + slots[i].width * 0.5
            const dist = Math.abs(center - slotCenter)
            if (dist < bestDist) {
              bestDist = dist
              bestIdx = i
            }
          }
          return bestIdx
        }

        const onPointerDown = (event) => {
          if (disabled) return
          if (event.button !== undefined && event.button !== 0) return
          const track = trackRef.current
          if (!track || typeof track.getBoundingClientRect !== 'function') return
          const slots = measureSlots()
          if (!slots || slots.length === 0) return
          const rect = track.getBoundingClientRect()
          const relX = event.clientX - (rect.left + 2)
          let pressedIndex = activeIndex
          for (let i = 0; i < slots.length; i++) {
            if (relX >= slots[i].left && relX <= slots[i].left + slots[i].width) {
              pressedIndex = i
              break
            }
          }
          const startSlot = slots[pressedIndex] || slots[activeIndex] || slots[0]
          const lastSlot = slots[slots.length - 1]
          const maxLeft = Math.max(0, lastSlot.left + lastSlot.width - startSlot.width)
          dragRef.current = {
            active: true,
            dragging: false,
            pointerId: event.pointerId,
            startX: event.clientX,
            lastX: event.clientX,
            velocity: 0,
            baseLeft: startSlot.left,
            currentLeft: startSlot.left,
            pillWidth: startSlot.width,
            maxLeft,
            slots,
          }
        }

        const onPointerMove = (event) => {
          const d = dragRef.current
          if (!d.active || disabled) return
          const dx = event.clientX - d.startX
          if (!d.dragging) {
            if (Math.abs(dx) < 3) return
            d.dragging = true
            setDraggingUi(true)
            try { trackRef.current?.setPointerCapture?.(d.pointerId) } catch { /* ignore */ }
          }
          const stepDx = event.clientX - d.lastX
          d.lastX = event.clientX
          d.velocity = d.velocity * 0.6 + stepDx * 0.4

          const nextLeft = clampWithRubberBand(d.baseLeft + dx, 0, d.maxLeft)
          d.currentLeft = nextLeft

          const stretch = Math.min(0.08, Math.abs(d.velocity) * 0.0045)
          const sx = 1.02 + stretch
          const sy = 0.98 - stretch * 0.6
          const el = indicatorRef.current
          if (el) {
            el.style.transition = 'none'
            el.style.width = `${d.pillWidth}px`
            el.style.transform = `translate3d(${nextLeft}px, 0, 0) scaleX(${sx.toFixed(3)}) scaleY(${sy.toFixed(3)})`
            el.style.boxShadow = '0 2px 8px rgba(0, 0, 0, 0.16)'
          }
        }

        const finishDrag = () => {
          const d = dragRef.current
          if (!d.active) return
          const wasDragging = d.dragging
          d.active = false
          d.dragging = false
          if (wasDragging) {
            try { trackRef.current?.releasePointerCapture?.(d.pointerId) } catch { /* ignore */ }
            const projectedLeft = d.currentLeft + d.velocity * 2.0
            const targetIdx = findNearestSlotIndex(projectedLeft, d.pillWidth, d.slots)
            const targetSlot = d.slots[targetIdx]
            const targetOpt = options[targetIdx]
            const el = indicatorRef.current
            if (el && targetSlot) {
              el.style.transition = SPRING_TRANSITION
              el.style.width = `${targetSlot.width}px`
              el.style.transform = `translate3d(${targetSlot.left}px, 0, 0) scaleX(1) scaleY(1)`
              el.style.boxShadow = '0 1px 3px rgba(0, 0, 0, 0.12)'
            }
            if (targetSlot) setPillBox(targetSlot)
            setDraggingUi(false)
            if (targetOpt && targetOpt.value !== value) {
              onChange(targetOpt.value)
            }
          }
        }

        const indicatorStyle = pillBox
          ? {
            position: 'absolute',
            top: 2,
            bottom: 2,
            left: 2,
            width: `${pillBox.width}px`,
            borderRadius: 6,
            boxSizing: 'border-box',
            pointerEvents: 'none',
            backgroundColor: 'var(--dsw-alias-button-elevated-fill, var(--dsw-alias-bg-layer-3, #ffffff))',
            border: '1px solid var(--dsw-alias-border-l2, rgba(128, 128, 128, 0.14))',
            boxShadow: '0 1px 3px rgba(0, 0, 0, 0.14)',
            transform: `translate3d(${pillBox.left}px, 0, 0) scaleX(1) scaleY(1)`,
            transition: SPRING_TRANSITION,
            willChange: 'transform, width',
          }
          : {
            position: 'absolute',
            top: 2,
            bottom: 2,
            left: 2,
            width: `calc((100% - 4px) / ${count})`,
            borderRadius: 6,
            boxSizing: 'border-box',
            pointerEvents: 'none',
            backgroundColor: 'var(--dsw-alias-button-elevated-fill, var(--dsw-alias-bg-layer-3, #ffffff))',
            border: '1px solid var(--dsw-alias-border-l2, rgba(128, 128, 128, 0.14))',
            boxShadow: '0 1px 3px rgba(0, 0, 0, 0.14)',
            transform: `translate3d(${activeIndex * 100}%, 0, 0) scaleX(1) scaleY(1)`,
            transition: SPRING_TRANSITION,
            willChange: 'transform',
          }

        return h(
          'div',
          {
            ref: trackRef,
            onPointerDown,
            onPointerMove,
            onPointerUp: finishDrag,
            onPointerCancel: finishDrag,
            style: {
              position: 'relative',
              display: 'inline-flex',
              gap: 2,
              padding: 2,
              borderRadius: 8,
              userSelect: 'none',
              touchAction: 'none',
              flexShrink: 0,
              cursor: disabled ? 'not-allowed' : (draggingUi ? 'grabbing' : 'pointer'),
              backgroundColor: 'var(--dsw-alias-interactive-bg-hover, var(--ds-surface-muted, rgba(128, 128, 128, 0.12)))',
              border: '1px solid var(--dsw-alias-border-l1, rgba(128, 128, 128, 0.12))',
              opacity: disabled ? 0.5 : 1,
            },
          },
          h('div', { ref: indicatorRef, 'aria-hidden': 'true', style: indicatorStyle }),
          options.map((opt, idx) => {
            const active = opt.value === value
            return h(
              'button',
              {
                key: opt.value,
                ref: (el) => { btnRefs.current[idx] = el },
                type: 'button',
                disabled: Boolean(disabled),
                onClick: () => {
                  if (!disabled && opt.value !== value) onChange(opt.value)
                },
                style: {
                  position: 'relative',
                  zIndex: 1,
                  padding: '4px 10px',
                  borderRadius: 6,
                  border: 'none',
                  fontSize: 12,
                  fontWeight: active ? 600 : 400,
                  whiteSpace: 'nowrap',
                  cursor: disabled ? 'not-allowed' : (draggingUi ? 'grabbing' : 'pointer'),
                  backgroundColor: 'transparent',
                  transition: 'color 150ms ease, transform 200ms cubic-bezier(0.32, 1.45, 0.56, 1)',
                  transform: active && !draggingUi ? 'scale(1.02)' : 'scale(1)',
                  color: active
                    ? 'var(--dsw-alias-label-primary, var(--ds-text-primary, inherit))'
                    : 'var(--dsw-alias-label-secondary, var(--ds-text-secondary, rgba(128, 128, 128, 0.9)))',
                },
              },
              opt.label,
            )
          }),
        )
      }

      function SettingCard({ children }) {
        return h(
          'div',
          {
            style: {
              display: 'flex',
              flexDirection: 'column',
              borderRadius: 12,
              border: '1px solid var(--dsw-alias-border-l2, var(--ds-border-subtle, rgba(128, 128, 128, 0.2)))',
              backgroundColor: 'var(--ds-surface-card, transparent)',
              overflow: 'hidden',
            },
          },
          children,
        )
      }

      function Divider() {
        return h('div', {
          style: {
            height: 1,
            backgroundColor: 'var(--dsw-alias-border-l1, var(--ds-border-subtle, rgba(128, 128, 128, 0.16)))',
            margin: '0 16px',
          },
        })
      }

      function SettingRow({ title, description, notice, badge, control, demoId, onToggleDetails }) {
        const titleText = h('span', { style: { fontSize: 13.5, fontWeight: 500, lineHeight: '20px' } }, title)
        return h(
          'div',
          {
            'data-tweakeroo-row': '',
            // The arrow remains the keyboard-accessible control. Let its row share the hit area.
            onClick: onToggleDetails && ((event) => {
              if (event.defaultPrevented || event.target.closest('button, [data-tweakeroo-popover]')) return
              onToggleDetails()
            }),
            style: {
              cursor: onToggleDetails ? 'pointer' : undefined,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 16,
              padding: '13px 16px',
            },
          },
          h(
            'div',
            { style: { display: 'flex', flexDirection: 'column', gap: 3, minWidth: 0, flex: 1 } },
            h(
              'div',
              { style: { display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' } },
              demoId
                ? h('span', { style: { display: 'inline-flex', minWidth: 0, alignItems: 'center' } }, titleText, h(FeatureDemoButton, { id: demoId, title, description: description || t(`demo.${demoId}`) }))
                : titleText,
              badge || null,
            ),
            notice || description
              ? h(
                'div',
                {
                  style: {
                    fontSize: 12,
                    lineHeight: '17px',
                    ...(demoId && !notice ? { whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' } : {}),
                    color: 'var(--dsw-alias-label-tertiary, var(--ds-text-secondary, rgba(128, 128, 128, 0.85)))',
                  },
                },
                notice || (demoId ? t(`demo.${demoId}`) : description),
              )
              : null,
          ),
          control,
        )
      }

      function Badge({ text, tone }) {
        const color = tone === 'accent'
          ? 'var(--dsw-alias-state-business-primary, var(--ds-accent-primary, #2563eb))'
          : 'var(--dsw-alias-label-secondary, rgba(128, 128, 128, 0.9))'
        const bg = tone === 'accent'
          ? 'color-mix(in srgb, var(--dsw-alias-state-business-primary, #2563eb) 14%, transparent)'
          : 'var(--dsw-alias-interactive-bg-hover, rgba(128, 128, 128, 0.12))'
        return h(
          'span',
          {
            style: {
              display: 'inline-flex',
              alignItems: 'center',
              padding: '1px 6px',
              borderRadius: 999,
              fontSize: 11,
              lineHeight: '16px',
              fontWeight: 500,
              color,
              backgroundColor: bg,
            },
          },
          text,
        )
      }

      function SearchInput({ value, onChange, placeholder }) {
        return h('input', {
          type: 'text',
          value,
          onChange: (e) => onChange(e.target.value),
          placeholder,
          style: {
            width: '100%',
            boxSizing: 'border-box',
            padding: '7px 10px',
            borderRadius: 8,
            fontSize: 13,
            color: 'var(--ds-text-primary, inherit)',
            backgroundColor: 'var(--ds-surface-input, var(--ds-surface-muted, rgba(128, 128, 128, 0.08)))',
            border: '1px solid var(--ds-border-subtle, rgba(128, 128, 128, 0.22))',
            outline: 'none',
          },
        })
      }

      function ActionButton({ label, onClick, tone, disabled }) {
        return h(
          'button',
          {
            type: 'button',
            className: 'dsh-tk-action-btn',
            'data-tone': tone || 'default',
            disabled: Boolean(disabled),
            onClick,
            style: {
              padding: '5px 10px',
              borderRadius: 8,
              fontSize: 12,
              fontWeight: 500,
              cursor: disabled ? 'not-allowed' : 'pointer',
              opacity: disabled ? 0.5 : 1,
              border: '1px solid var(--dsw-alias-border-l2, var(--ds-border-subtle, rgba(128, 128, 128, 0.24)))',
              backgroundColor: tone === 'primary'
                ? 'var(--dsw-static-deepseek-500, var(--ds-accent-primary, #2563eb))'
                : 'transparent',
              color: tone === 'primary'
                ? '#ffffff'
                : (tone === 'danger' ? 'var(--dsw-alias-state-error-primary, #dc2626)' : 'var(--dsw-alias-label-primary, var(--ds-text-primary, inherit))'),
            },
          },
          label,
        )
      }

      function ExpandableCard({ disclosure, title, description, notice, checked, onChange, disabled, action, children }) {
        const { id, open, setOpen } = disclosure
        const detailsId = `tweakeroo-details-${R.useId()}`
        const label = t(open ? 'section.collapse' : 'section.expand', { title })
        const toggleDetails = () => setOpen(!open)
        return h(SettingCard, null,
          h(SettingRow, {
            title, description, notice, onToggleDetails: toggleDetails,
            demoId: Object.hasOwn(FEATURE_SCENES, id) ? id : undefined,
            control: h('div', { style: { display: 'flex', alignItems: 'center', gap: 8 } },
              action,
              typeof onChange === 'function' && h(ToggleSwitch, {
                checked, disabled, ariaLabel: title,
                // Only explicit switch clicks drive expansion, never initial/remote hydration.
                onChange: (next) => { setOpen(next); onChange(next) },
              }),
              h('button', {
                type: 'button', 'data-tweakeroo-arrow': id,
                'aria-label': label, 'aria-expanded': open, 'aria-controls': detailsId,
                onClick: toggleDetails,
              }, h('svg', {
                width: 16, height: 16, viewBox: '0 0 16 16', 'aria-hidden': true,
                fill: 'none', stroke: 'currentColor', strokeWidth: 1.65,
                strokeLinecap: 'round', strokeLinejoin: 'round',
              }, h('path', { d: 'M3.5 6 8 10.5 12.5 6' }))),
            ),
          }),
          // Keep only the boundary below the heading, never rules between sub-options.
          h(Collapsible, { open, detailsId }, Array.isArray(children)
            ? children.filter((child, index) => index === 0 || child?.type !== Divider)
            : children),
        )
      }

      function Collapsible({ open, children, detailsId }) {
        return h(
          'div',
          {
            id: detailsId,
            ref: node => { if (node) node.inert = !open },
            'aria-hidden': !open,
            style: {
              display: 'grid',
              gridTemplateRows: open ? '1fr' : '0fr',
              opacity: open ? 1 : 0,
              transition: 'grid-template-rows 280ms cubic-bezier(0.22, 1, 0.36, 1), opacity 220ms ease',
              pointerEvents: open ? 'auto' : 'none',
            },
          },
          h(
            'div',
            {
              style: {
                overflow: 'hidden',
                minHeight: 0,
                paddingInlineStart: detailsId ? 16 : 0,
                transform: open ? 'translateY(0px)' : 'translateY(-4px)',
                transition: 'transform 280ms cubic-bezier(0.22, 1, 0.36, 1)',
              },
            },
            children,
          ),
        )
      }

      return {
        ToggleSwitch,
        PillTabs,
        SegmentedControl,
        SettingCard,
        ExpandableCard,
        Divider,
        SettingRow,
        Badge,
        SearchInput,
        ActionButton,
        Collapsible,
      }
    }

    // --- src/client/ui/primitives/EffortShapeSlider.js ---
    // The track and thumb have the same height. Measure both in client coordinates so
    // the thumb centre stays under the pointer even when the settings panel is zoomed.
    function effortShapePointerRatio(clientX, { left, width, height }) {
      const travel = Math.max(1, width - height)
      const ratio = Math.max(0, Math.min(1, (clientX - left - height / 2) / travel))
      const stop = effortIndexFromRatio(EFFORT_KNOB_SHAPES, ratio) / 2
      return Math.abs(stop - ratio) * travel <= height / 4 ? stop : ratio
    }

    function effortShapeKeyIndex(index, key) {
      switch (key) {
        case 'Home': return 0
        case 'End': return 2
        case 'ArrowLeft': case 'ArrowDown': return Math.max(0, index - 1)
        case 'ArrowRight': case 'ArrowUp': return Math.min(2, index + 1)
        default: return null
      }
    }

    // Match the actual three knob geometries. Turn the square only while circular,
    // so its orientation changes invisibly as the pointer crosses the centre.
    function effortShapeFrame(ratio) {
      const square = Math.max(0, 1 - 2 * ratio)
      const diamond = Math.max(0, 2 * ratio - 1)
      const width = 28 - 8 * diamond
      const height = width - 2 * square
      return {
        index: effortIndexFromRatio(EFFORT_KNOB_SHAPES, ratio),
        // The painter normally fills to the thumb centre. At the stops, expose
        // the entire rounded end behind the diamond, or none behind the squircle.
        fillEdge: ratio === 0 ? '0%' : ratio === 1 ? '100%' : null,
        knobStyle: {
          width: `${width}px`, height: `${height}px`,
          margin: `${-height / 2}px 0 0 ${-width / 2}px`,
          borderRadius: `${14 - 4 * square - 9 * diamond}px`,
          transform: diamond ? 'rotate(45deg)' : 'none',
        },
      }
    }

    function mountEffortShapePreview(host) {
      // The menu engine removes its own widgets on disable. Isolate this one, like
      // the settings demo, so the preview also works with the main switch off.
      const root = host.shadowRoot || host.attachShadow({ mode: 'open' })
      const style = document.createElement('style')
      style.textContent = effortSliderCss() + `
        .dsh-tweakeroo-effort-widget { padding:0; pointer-events:none }
        .tces-knob-motion { transition:none }
        .tces-visuals { overflow:hidden }
        .dsh-tweakeroo-effort-widget[data-stars-off="1"] .tces-track { box-shadow:none }
        @media (prefers-reduced-motion:reduce) {
          *,*::after { transition:none!important; animation-play-state:paused!important }
        }`
      const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)')
      const widget = buildStarfieldWidget(reduced?.matches)
      root.replaceChildren(style, widget)
      const { knob, visuals } = widget._parts
      let current = null, frame
      function update(target, dragging, accent, starfield) {
        cancelAnimationFrame(frame)
        const paint = createEffortPainter(() => ({ knobShape: 'circle', accent, starfield }), reduced?.matches)
        function render(ratio) {
          current = ratio
          const { index, knobStyle, fillEdge } = effortShapeFrame(ratio)
          paint(widget, null, EFFORT_KNOB_SHAPES, index, ratio)
          Object.assign(knob.style, knobStyle)
          if (fillEdge) visuals.style.setProperty('--tces-fill-edge', fillEdge)
        }
        if (current === null || current === target || dragging || reduced?.matches) {
          render(target)
          return
        }
        const from = current, start = performance.now()
        function step(now) {
          const progress = Math.max(0, Math.min(1, (now - start) / 170))
          render(progress === 1 ? target : target + (from - target) * (1 - progress) ** 3)
          if (progress < 1) frame = requestAnimationFrame(step)
        }
        frame = requestAnimationFrame(step)
      }
      return { update, dispose() { cancelAnimationFrame(frame); root.replaceChildren() } }
    }

    const EFFORT_SHAPE_CSS = `
      [data-tweakeroo-row]:has(> .dsh-tk-shapes) { flex-wrap:wrap; row-gap:8px!important }
      [data-tweakeroo-row]:has(> .dsh-tk-shapes) > div:first-child { flex-basis:130px!important }
      .dsh-tk-shapes { flex:0 1 230px; min-width:0; max-width:100%; margin-inline-start:auto; user-select:none }
      .dsh-tk-shapes [role=slider] { height:28px; border-radius:14px; cursor:grab; touch-action:pan-y }
      .dsh-tk-shapes [role=slider]:active { cursor:grabbing }
      .dsh-tk-shapes [aria-hidden] { pointer-events:none }
      .dsh-tk-shapes :focus-visible { outline:2px solid var(--dsw-alias-brand-primary); outline-offset:2px }
      .dsh-tk-shape-labels { display:grid; grid-template-columns:1fr auto 1fr; margin-top:3px }
      .dsh-tk-shape-labels button { display:flex; align-items:center; gap:4px; font:inherit; font-size:11px;
        min-height:26px; padding:0; border:0; background:none; cursor:pointer; color:var(--dsw-alias-label-secondary) }
      .dsh-tk-shape-labels button:first-child { justify-self:start }
      .dsh-tk-shape-labels button:last-child { justify-self:end }
      .dsh-tk-shape-labels button:hover { color:var(--dsw-alias-label-primary) }
      .dsh-tk-shape-labels button[aria-pressed=true] { font-weight:600; color:var(--dsw-alias-brand-primary);
        color:color-mix(in srgb, var(--tk-shape-accent) 72%, var(--dsw-alias-label-primary)) }
      .dsh-tk-shape-labels button::before { content:''; width:9px; height:9px; box-sizing:border-box;
        border:1px solid currentColor; border-radius:2.5px; flex:none }
      .dsh-tk-shape-labels button:nth-child(2)::before { border-radius:50% }
      .dsh-tk-shape-labels button:last-child::before { transform:rotate(45deg); border-radius:2px }
      .dsh-tk-shape-labels button[aria-pressed=true]::before { background:currentColor }
      @media (any-pointer:coarse) {
        .dsh-tk-shapes [role=slider] { position:relative }
        .dsh-tk-shapes [role=slider]::before { content:''; position:absolute; inset:-8px 0 }
        .dsh-tk-shape-labels { margin-top:8px }
        .dsh-tk-shape-labels button { min-height:44px; min-width:44px; justify-content:center }
      }
    `

    function createEffortShapeSlider(R) {
      const h = R.createElement
      const useLayout = R.useLayoutEffect || R.useEffect
      return function EffortShapeSlider({ open, settings, onChange }) {
        const host = R.useRef(null), preview = R.useRef(null), pointer = R.useRef(null)
        const [draft, setDraft] = R.useState(null)
        const saved = Math.max(0, EFFORT_KNOB_SHAPES.indexOf(settings.knobShape))
        const ratio = draft ?? saved / 2
        const active = effortIndexFromRatio(EFFORT_KNOB_SHAPES, ratio)
        const labels = EFFORT_KNOB_SHAPES.map(shape => t(`general.effort.knob.${shape}`))

        useLayout(() => {
          if (!open) { setDraft(null); return }
          preview.current = mountEffortShapePreview(host.current)
          return () => {
            pointer.current = null
            preview.current.dispose()
            preview.current = null
          }
        }, [open])
        useLayout(() => {
          preview.current?.update(ratio, draft !== null, settings.accent, settings.starfield)
        }, [open, ratio, draft, settings.accent, settings.starfield])

        function select(index) {
          pointer.current = null
          setDraft(null)
          if (index !== saved) onChange(EFFORT_KNOB_SHAPES[index])
        }
        function cancel(e) {
          if (pointer.current !== e.pointerId) return
          pointer.current = null
          setDraft(null)
        }
        const at = e => effortShapePointerRatio(e.clientX, e.currentTarget.getBoundingClientRect())
        return h('div', {
          className: 'dsh-tk-shapes',
          style: { '--tk-shape-accent': resolveEffortColor('medium', .5, settings.accent) },
        },
          h('style', null, EFFORT_SHAPE_CSS),
          h('div', {
            role: 'slider', tabIndex: 0, 'aria-label': t('general.effort.knob'),
            'aria-valuemin': 0, 'aria-valuemax': 2, 'aria-valuenow': active, 'aria-valuetext': labels[active],
            onPointerDown(e) {
              if (e.button !== 0 || pointer.current !== null) return
              e.currentTarget.setPointerCapture(e.pointerId)
              pointer.current = e.pointerId
              setDraft(at(e))
            },
            onPointerMove(e) { if (pointer.current === e.pointerId) setDraft(at(e)) },
            onPointerUp(e) {
              if (pointer.current === e.pointerId) select(effortIndexFromRatio(EFFORT_KNOB_SHAPES, at(e)))
            },
            onPointerCancel: cancel, onLostPointerCapture: cancel,
            onKeyDown(e) {
              const index = effortShapeKeyIndex(active, e.key)
              if (index === null) return
              e.preventDefault()
              select(index)
            },
          }, h('div', { ref: host, 'aria-hidden': true })),
          h('div', { className: 'dsh-tk-shape-labels' }, labels.map((label, i) =>
            h('button', { key: EFFORT_KNOB_SHAPES[i], type: 'button', 'aria-pressed': active === i, onClick: () => select(i) }, label),
          )),
        )
      }
    }

    // --- src/client/ui/primitives/index.js ---
    // Shared UI primitives aggregator for dsh-tweakeroo "更多设置" pages.


    function createUiPrimitives(R, RDOM) {
      return {
        ...createBasicPrimitives(R),
        SelectDropdown: createSelectDropdown(R, RDOM),
      }
    }

    // --- src/client/ui/cards/SmoothStreamCard.js ---
    // Standalone expandable card for Smooth Stream (full i18n via ctx.locale).

    function createSmoothStreamCard(R, ui, smoothStore) {
      const h = R.createElement
      const { SettingRow, Divider, ToggleSwitch, SegmentedControl, ExpandableCard } = ui

      return function SmoothStreamCard({ disclosure }) {
        useLocaleRevision(R)
        const s = smoothStore && typeof R.useSyncExternalStore === 'function'
          ? R.useSyncExternalStore(smoothStore.subscribe, smoothStore.getSnapshot)
          : (smoothStore ? smoothStore.getSnapshot() : { enabled: false, preset: 'balanced' })

        const patch = R.useCallback((partial) => {
          smoothStore?.update(partial)
        }, [])

        return h(
          ExpandableCard,
          {
            disclosure,
            title: t('smooth.enabled.title'),
            description: t('smooth.enabled.desc'),
            checked: s.enabled === true,
            onChange: (enabled) => patch({ enabled }),
          },
          h(Divider),
          h(SettingRow, {
            title: t('smooth.preset.title'),
            description: t('smooth.preset.desc'),
            control: h(SegmentedControl, {
              value: s.preset ?? 'balanced',
              options: [
                { value: 'realtime', label: t('smooth.preset.realtime') },
                { value: 'balanced', label: t('smooth.preset.balanced') },
                { value: 'silky', label: t('smooth.preset.silky') },
              ],
              onChange: (preset) => patch({ preset }),
            }),
          }),
          h(Divider),
          h(SettingRow, {
            title: t('smooth.fade.title'),
            description: t('smooth.fade.desc'),
            control: h(ToggleSwitch, {
              checked: s.logarithmicFade !== false,
              ariaLabel: t('smooth.fade.title'),
              onChange: (logarithmicFade) => patch({ logarithmicFade }),
            }),
          }),
          h(Divider),
          h(SettingRow, {
            title: t('smooth.scroll.title'),
            description: t('smooth.scroll.desc'),
            control: h(ToggleSwitch, {
              checked: s.controlScroll === true,
              ariaLabel: t('smooth.scroll.title'),
              onChange: (controlScroll) => patch({ controlScroll }),
            }),
          }),
          h(Divider),
          h(SettingRow, {
            title: t('smooth.thinkRunning.title'),
            description: t('smooth.thinkRunning.desc'),
            control: h(SegmentedControl, {
              value: s.thinkRunning ?? 'expanded',
              options: [
                { value: 'expanded', label: t('smooth.fold.expanded') },
                { value: 'collapsed', label: t('smooth.fold.collapsed') },
              ],
              onChange: (thinkRunning) => patch({ thinkRunning }),
            }),
          }),
          h(Divider),
          h(SettingRow, {
            title: t('smooth.thinkSettled.title'),
            description: t('smooth.thinkSettled.desc'),
            control: h(SegmentedControl, {
              value: s.thinkSettled ?? 'collapsed',
              options: [
                { value: 'expanded', label: t('smooth.fold.keepExpanded') },
                { value: 'collapsed', label: t('smooth.fold.autoCollapse') },
              ],
              onChange: (thinkSettled) => patch({ thinkSettled }),
            }),
          }),
          h(Divider),
          h(SettingRow, {
            title: t('smooth.motion.title'),
            description: t('smooth.motion.desc'),
            control: h(SegmentedControl, {
              value: s.motionPreference ?? 'auto',
              options: [
                { value: 'auto', label: t('smooth.motion.auto') },
                { value: 'force-smooth', label: t('smooth.motion.forceSmooth') },
                { value: 'force-reduced', label: t('smooth.motion.forceReduced') },
              ],
              onChange: (motionPreference) => patch({ motionPreference }),
            }),
          }),
        )
      }
    }

    // --- src/client/ui/cards/ArchiveCleanerCard.js ---
    // Standalone expandable card for Archive Cleaner (full i18n via ctx.locale).


    const ARCHIVE_CLEANER_API = '/plugins/tweakeroo/archive-cleaner'

    function formatBytes(bytes) {
      if (!Number.isFinite(bytes) || bytes <= 0) return '0 B'
      if (bytes < 1024) return `${bytes} B`
      if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
      return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
    }

    function createArchiveCleanerCard(R, ui) {
      const h = R.createElement
      const { SettingRow, Divider, ToggleSwitch, SegmentedControl, Badge, ActionButton, ExpandableCard } = ui

      return function ArchiveCleanerCard({ disclosure }) {
        useLocaleRevision(R)
        const [data, setData] = R.useState(null)
        const [busy, setBusy] = R.useState(false)
        const [noticeInfo, setNoticeInfo] = R.useState(null)

        const rescan = async () => {
          setBusy(true)
          const res = await apiGet(`${ARCHIVE_CLEANER_API}?force=1`)
          if (res?.ok) setData(res)
          setBusy(false)
        }

        // Initial mount fetches config only (zero synchronous disk scan while card is collapsed).
        R.useEffect(() => {
          let alive = true
          apiGet(`${ARCHIVE_CLEANER_API}?configOnly=1`).then((res) => {
            if (!alive || !res || !res.ok) return
            setData(res)
          })
          return () => { alive = false }
        }, [])

        const showPreview = disclosure.open && data?.config?.enabled === true
        R.useEffect(() => {
          if (!showPreview) return
          let alive = true
          apiGet(ARCHIVE_CLEANER_API).then(res => {
            if (alive && res?.ok) setData(prev => prev === data ? res : prev)
          })
          return () => { alive = false }
        }, [showPreview])

        const updateConfig = R.useCallback((patch) => {
          setBusy(true)
          apiPost(ARCHIVE_CLEANER_API, { action: 'update', config: patch }).then((res) => {
            if (res && res.ok) setData(res)
            setBusy(false)
          })
        }, [])

        const runNow = R.useCallback((force) => {
          if (force) {
            const list = Array.isArray(data?.preview?.eligible) ? data.preview.eligible : []
            const count = data?.preview?.eligibleCount ?? list.length
            const size = formatBytes(data?.preview?.reclaimableBytes ?? 0)
            const sample = list.slice(0, 8).map((item) => `• ${item.sessionId}`).join('\n')
            const extra = count > 8 ? `\n... (+${count - 8})` : ''
            const message = `${t('archive.manual.cleanBtn')} (${count}, ${size})\n\n${sample}${extra}`
            if (typeof globalThis.confirm !== 'function' || !globalThis.confirm(message)) return
          }
          setBusy(true)
          setNoticeInfo(null)
          apiPost(ARCHIVE_CLEANER_API, { action: 'run', force, dryRun: !force }).then((res) => {
            if (res && res.ok) {
              setData(res)
              const r = res.report
              if (r) {
                setNoticeInfo({
                  dryRun: r.dryRun,
                  count: r.dryRun ? r.eligibleCount : r.deletedCount,
                  size: formatBytes(r.dryRun ? r.reclaimableBytes : r.reclaimedBytes),
                })
              }
            }
            setBusy(false)
          })
        }, [data?.preview])

        const cfg = data?.config ?? { enabled: false, dryRun: true, graceHours: 24, intervalMinutes: 10 }
        const preview = data?.preview ?? { totalArchived: 0, eligibleCount: 0, inGraceCount: 0, reclaimableBytes: 0, eligible: [] }

        const noticeText = noticeInfo
          ? t(noticeInfo.dryRun ? 'archive.notice.dryRun' : 'archive.notice.cleaned', {
            count: noticeInfo.count,
            size: noticeInfo.size,
          })
          : t('archive.manual.desc')

        return h(
          ExpandableCard,
          {
            disclosure,
            title: t('archive.enabled.title'),
            description: t('archive.enabled.desc'),
            checked: cfg.enabled === true,
            disabled: busy || !data,
            onChange: (enabled) => updateConfig({ enabled }),
          },
          h(Divider),
          cfg.enabled && h(
            'div',
            {
              style: {
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
                flexWrap: 'wrap',
                padding: '10px 16px',
              },
            },
            h(
              'div',
              { style: { display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' } },
              h(Badge, { text: t('archive.total', { n: preview.totalArchived }), tone: 'accent' }),
              h(Badge, { text: t('archive.eligible', { n: preview.eligibleCount }) }),
              h(Badge, { text: t('archive.inGrace', { n: preview.inGraceCount }) }),
              h(Badge, { text: t('archive.reclaimable', { size: formatBytes(preview.reclaimableBytes) }) }),
            ),
            h(ActionButton, { label: t('archive.rescan'), disabled: busy, onClick: rescan }),
          ),
          cfg.enabled && h(Divider),
          h(SettingRow, {
            title: t('archive.dryRun.title'),
            description: t('archive.dryRun.desc'),
            control: h(ToggleSwitch, {
              checked: cfg.dryRun !== false,
              disabled: busy || !data,
              ariaLabel: t('archive.dryRun.title'),
              onChange: (dryRun) => updateConfig({ dryRun }),
            }),
          }),
          h(Divider),
          h(SettingRow, {
            title: t('archive.grace.title'),
            description: t('archive.grace.desc'),
            control: h(SegmentedControl, {
              disabled: busy || !data,
              value: cfg.graceHours ?? 24,
              options: [
                { value: 1, label: t('archive.grace.1h') },
                { value: 24, label: t('archive.grace.24h') },
                { value: 72, label: t('archive.grace.72h') },
                { value: 168, label: t('archive.grace.168h') },
              ],
              onChange: (graceHours) => updateConfig({ graceHours }),
            }),
          }),
          h(Divider),
          h(SettingRow, {
            title: t('archive.interval.title'),
            description: t('archive.interval.desc'),
            control: h(SegmentedControl, {
              disabled: busy || !data,
              value: cfg.intervalMinutes ?? 10,
              options: [
                { value: 10, label: t('archive.interval.10m') },
                { value: 30, label: t('archive.interval.30m') },
                { value: 60, label: t('archive.interval.60m') },
              ],
              onChange: (intervalMinutes) => updateConfig({ intervalMinutes }),
            }),
          }),
          cfg.enabled && h(Divider),
          cfg.enabled && h(SettingRow, {
            title: t('archive.manual.title'),
            description: noticeText,
            control: h(
              'div',
              { style: { display: 'flex', gap: 8 } },
              h(ActionButton, { label: t('archive.manual.dryRunBtn'), disabled: busy, onClick: () => runNow(false) }),
              h(ActionButton, {
                label: t('archive.manual.cleanBtn'),
                tone: 'danger',
                disabled: busy || preview.eligibleCount === 0,
                onClick: () => runNow(true),
              }),
            ),
          }),
        )
      }
    }

    // --- src/client/ui/cards/LanAccessCard.js ---
    // Standalone expandable LAN Access card inside General tab (full i18n via ctx.locale).


    const LAN_ACCESS_API = '/plugins/tweakeroo/lan-access'

    function createLanAccessCard(R, ui) {
      const h = R.createElement
      const { SettingRow, Divider, SelectDropdown, ExpandableCard } = ui

      return function LanAccessCard({ disclosure }) {
        useLocaleRevision(R)
        const [status, setStatus] = R.useState(null)
        const [busy, setBusy] = R.useState(false)
        const [portDraft, setPortDraft] = R.useState('3081')
        const [pwDraft, setPwDraft] = R.useState('')
        const [showPassword, setShowPassword] = R.useState(false)
        const [notice, setNotice] = R.useState('')
        const [copied, setCopied] = R.useState(false)

        const applyStatus = (next) => {
          if (!next || typeof next !== 'object') return
          setStatus(next)
          if (typeof next.preferredPort === 'number') {
            setPortDraft(String(next.preferredPort))
          }
          setPwDraft(next.hasPassword && typeof next.displayPassword === 'string' ? next.displayPassword : '')
        }

        R.useEffect(() => {
          let alive = true
          apiGet(LAN_ACCESS_API).then((res) => {
            if (alive && res && res.ok && res.status) {
              applyStatus(res.status)
            }
          })
          return () => { alive = false }
        }, [])

        const onToggle = async (nextEnabled) => {
          if (busy) return
          setBusy(true)
          setNotice('')
          try {
            const res = await apiPost(LAN_ACCESS_API, { action: 'toggle', enabled: nextEnabled })
            if (res && res.ok && res.status) {
              applyStatus(res.status)
            } else if (res && res.error) {
              setNotice(res.error)
            }
          } finally {
            setBusy(false)
          }
        }

        const parsedPort = Number(portDraft)
        const validPort = Number.isInteger(parsedPort) && parsedPort >= 1024 && parsedPort <= 65535
        const portDirty = validPort && status && parsedPort !== status.preferredPort

        const onSavePort = async () => {
          if (busy || !portDirty) return
          setBusy(true)
          setNotice('')
          try {
            const res = await apiPost(LAN_ACCESS_API, { action: 'set-port', port: parsedPort })
            if (res && res.ok && res.status) {
              applyStatus(res.status)
              setNotice(t('lan.portSaved', { port: res.status.boundPort ?? res.status.preferredPort }))
            } else if (res && res.error) {
              setNotice(res.error)
            }
          } finally {
            setBusy(false)
          }
        }

        const minPwLen = status?.minPasswordLength || 4
        const savedPassword = status?.hasPassword && typeof status?.displayPassword === 'string' ? status.displayPassword : ''
        const pwDirty = pwDraft.trim() !== savedPassword
        const pwCanSave = !!status && !busy && pwDirty && pwDraft.trim().length >= minPwLen

        const onSavePassword = async () => {
          const trimmed = pwDraft.trim()
          if (busy || !pwDirty || trimmed === '') return
          if (trimmed.length < minPwLen) {
            setNotice(t('lan.passwordTooShort', { min: minPwLen }))
            return
          }
          setBusy(true)
          setNotice('')
          try {
            const res = await apiPost(LAN_ACCESS_API, { action: 'set-password', password: trimmed })
            if (res && res.ok && res.status) {
              applyStatus(res.status)
              setNotice(t('lan.passwordSaved'))
            } else if (res && res.error) {
              setNotice(res.error)
            }
          } finally {
            setBusy(false)
          }
        }

        const onClearPassword = async () => {
          if (busy || !status?.hasPassword) return
          setBusy(true)
          setNotice('')
          try {
            const res = await apiPost(LAN_ACCESS_API, { action: 'clear-password' })
            if (res && res.ok && res.status) {
              applyStatus(res.status)
              setNotice(t('lan.passwordCleared'))
            }
          } finally {
            setBusy(false)
          }
        }

        const onSelectIp = async (ip) => {
          if (busy || !ip) return
          const res = await apiPost(LAN_ACCESS_API, { action: 'select-ip', ip })
          if (res && res.ok && res.status) applyStatus(res.status)
        }

        const onCopyUrl = () => {
          const url = status?.url
          if (!url || !navigator?.clipboard?.writeText) return
          navigator.clipboard.writeText(url).then(() => {
            setCopied(true)
            setTimeout(() => setCopied(false), 1600)
          }, () => {})
        }

        const enabled = status?.enabled === true
        const running = status?.running === true
        const qrSrc = status?.qrSvg ? `data:image/svg+xml;utf8,${encodeURIComponent(status.qrSvg)}` : ''
        const fallbackNote = running && status?.boundPort && status.boundPort !== status.preferredPort
          ? t('lan.portFallbackUsed', { preferred: status.preferredPort, bound: status.boundPort })
          : t('lan.portDesc', { range: status?.fallbackRange || '3081–3090' })

        const inputStyle = {
          padding: '5px 9px',
          borderRadius: 7,
          border: '1px solid var(--dsw-alias-border-l2, var(--ds-border-subtle, rgba(128,128,128,0.28)))',
          background: 'var(--ds-surface-input, rgba(128,128,128,0.08))',
          color: 'var(--dsw-alias-label-primary, inherit)',
          fontSize: 12,
          outline: 'none',
        }
        const btnStyle = (disabled, primary) => ({
          padding: '5px 10px',
          borderRadius: 8,
          border: primary ? 'none' : '1px solid var(--dsw-alias-border-l2, var(--ds-border-subtle, rgba(128,128,128,0.28)))',
          background: primary
            ? (disabled ? 'rgba(37, 99, 235, 0.38)' : 'var(--dsw-static-deepseek-500, var(--ds-accent-primary, #2563eb))')
            : 'transparent',
          color: primary ? '#fff' : 'var(--dsw-alias-label-primary, inherit)',
          cursor: disabled ? 'not-allowed' : 'pointer',
          opacity: disabled ? 0.55 : 1,
          fontSize: 12,
          fontWeight: primary ? 500 : 400,
        })

        return h(
          ExpandableCard,
          {
            disclosure,
            title: t('lan.title'),
            description: t('lan.desc'),
            checked: enabled,
            disabled: busy || !status,
            onChange: onToggle,
          },
          h(Divider),
          running && qrSrc
            ? h(
              'div',
              {
                style: {
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: 10,
                  padding: '16px 16px 14px',
                },
              },
              h(
                'div',
                {
                  style: {
                    padding: 12,
                    borderRadius: 14,
                    background: '#ffffff',
                    border: '1px solid rgba(128, 128, 128, 0.2)',
                    boxShadow: '0 2px 10px rgba(0, 0, 0, 0.05)',
                    lineHeight: 0,
                  },
                },
                h('img', {
                  src: qrSrc,
                  alt: status.url,
                  width: 176,
                  height: 176,
                  style: { display: 'block', width: 176, height: 176, imageRendering: 'pixelated' },
                }),
              ),
              h(
                'button',
                {
                  type: 'button',
                  onClick: onCopyUrl,
                  title: t('lan.copyTip'),
                  style: {
                    border: 'none',
                    background: 'transparent',
                    color: 'inherit',
                    cursor: 'pointer',
                    fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
                    fontSize: 13.5,
                    fontWeight: 500,
                    padding: '2px 8px',
                    borderRadius: 6,
                  },
                },
                copied ? `${status.url} · ${t('lan.copied')}` : status.url,
              ),
              h(
                'div',
                {
                  style: {
                    fontSize: 12,
                    color: 'var(--ds-text-secondary, rgba(128, 128, 128, 0.85))',
                    textAlign: 'center',
                  },
                },
                t('lan.scanHint'),
              ),
              Array.isArray(status.ips) && status.ips.length > 1
                ? h(SelectDropdown, {
                  value: status.primaryIp || '',
                  size: 'sm',
                  minWidth: 164,
                  maxWidth: 240,
                  options: status.ips.map((item) => ({
                    value: item.address,
                    label: `${item.address} (${item.name})`,
                  })),
                  onChange: (ip) => onSelectIp(ip),
                })
                : null,
            )
            : null,
          status?.error || notice
            ? h(
              'div',
              {
                style: {
                  padding: '0 16px 12px',
                  fontSize: 12,
                  textAlign: 'center',
                  color: status?.error
                    ? 'var(--dsw-alias-state-error-primary, #dc2626)'
                    : 'var(--dsw-alias-state-business-primary, #2563eb)',
                },
              },
              status?.error || notice,
            )
            : null,
          running && qrSrc ? h(Divider) : null,
          h(SettingRow, {
            title: t('lan.portTitle'),
            description: fallbackNote,
            control: h(
              'div',
              { style: { display: 'flex', alignItems: 'center', gap: 6 } },
              h('input', {
                type: 'number',
                min: 1024,
                max: 65535,
                value: portDraft,
                disabled: !status || busy,
                onChange: (e) => setPortDraft(e.target.value),
                style: { ...inputStyle, width: 84 },
              }),
              h(
                'button',
                {
                  type: 'button',
                  disabled: busy || !portDirty,
                  onClick: onSavePort,
                  style: btnStyle(busy || !portDirty, true),
                },
                t('lan.applyPort'),
              ),
            ),
          }),
          h(Divider),
          h(SettingRow, {
            title: t('lan.passwordTitle'),
            description: status?.hasPassword
              ? t('lan.passwordEnabled')
              : t('lan.passwordDisabled'),
            control: h(
              'div',
              { style: { display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', justifyContent: 'flex-end' } },
              h(
                'div',
                { style: { position: 'relative', display: 'inline-flex', alignItems: 'center' } },
                h('input', {
                  type: showPassword ? 'text' : 'password',
                  value: pwDraft,
                  disabled: !status || busy,
                  placeholder: t('lan.passwordPlaceholder', { min: minPwLen }),
                  onChange: (e) => setPwDraft(e.target.value),
                  style: {
                    ...inputStyle,
                    width: 148,
                    paddingRight: 30,
                    fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
                    letterSpacing: showPassword ? '0.04em' : 'normal',
                  },
                }),
                h(
                  'button',
                  {
                    type: 'button',
                    'aria-label': showPassword ? t('lan.hidePassword') : t('lan.showPassword'),
                    title: showPassword ? t('lan.hidePassword') : t('lan.showPassword'),
                    onClick: () => setShowPassword((prev) => !prev),
                    style: {
                      position: 'absolute',
                      right: 4,
                      width: 24,
                      height: 24,
                      display: 'grid',
                      placeItems: 'center',
                      border: 'none',
                      borderRadius: 6,
                      background: 'transparent',
                      color: 'var(--dsw-alias-label-secondary, rgba(128,128,128,0.85))',
                      cursor: 'pointer',
                      padding: 0,
                    },
                  },
                  showPassword
                    ? h(
                      'svg',
                      { width: 15, height: 15, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.9, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': 'true' },
                      h('path', { d: 'M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94' }),
                      h('path', { d: 'M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19' }),
                      h('path', { d: 'M14.12 14.12a3 3 0 1 1-4.24-4.24' }),
                      h('line', { x1: 1, y1: 1, x2: 23, y2: 23 }),
                    )
                    : h(
                      'svg',
                      { width: 15, height: 15, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.9, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': 'true' },
                      h('path', { d: 'M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z' }),
                      h('circle', { cx: 12, cy: 12, r: 3 }),
                    ),
                ),
              ),
              h(
                'button',
                {
                  type: 'button',
                  disabled: !pwCanSave,
                  onClick: onSavePassword,
                  style: btnStyle(!pwCanSave, true),
                },
                t('lan.savePassword'),
              ),
              status?.hasPassword
                ? h(
                  'button',
                  {
                    type: 'button',
                    disabled: busy,
                    onClick: onClearPassword,
                    style: btnStyle(busy, false),
                  },
                  t('lan.clearPassword'),
                )
                : null,
            ),
          }),
        )
      }
    }

    // --- src/client/ui/cards/PromptPolishCard.js ---
    // Standalone expandable Prompt Polish card inside General tab (full i18n via ctx.locale).



    function createPromptPolishCard(R, ui, polishStore) {
      const h = R.createElement
      const { SettingRow, Divider, SegmentedControl, SelectDropdown, ExpandableCard } = ui

      return function PromptPolishCard({ disclosure }) {
        useLocaleRevision(R)
        const cfg = polishStore && typeof R.useSyncExternalStore === 'function'
          ? R.useSyncExternalStore(polishStore.subscribe, polishStore.getSnapshot)
          : (polishStore ? polishStore.getSnapshot() : {
            enabled: false,
            style: 'concise',
            provider: '',
            model: '',
            customInstruction: '',
          })

        const [catalog, setCatalog] = R.useState({ available: true, defaultModel: null, models: [] })
        const [instrInput, setInstrInput] = R.useState(cfg.customInstruction || '')

        R.useEffect(() => {
          setInstrInput(cfg.customInstruction || '')
        }, [cfg.customInstruction])

        R.useEffect(() => {
          if (!disclosure.open) return
          let alive = true
          apiGet(PROMPT_POLISH_API).then((res) => {
            if (!alive || !res || !res.ok) return
            setCatalog({
              available: res.available !== false,
              defaultModel: res.defaultModel || null,
              models: Array.isArray(res.models) ? res.models : [],
            })
          })
          return () => { alive = false }
        }, [disclosure.open])

        const selectedModelKey = cfg.provider && cfg.model ? `${cfg.provider}::${cfg.model}` : ''
        const defaultLabel = catalog.defaultModel
          ? t('polish.modelAutoNamed', { model: `${catalog.defaultModel.provider}/${catalog.defaultModel.model}` })
          : t('polish.modelAuto')

        return h(
          ExpandableCard,
          {
            disclosure,
            title: t('polish.title'),
            description: t('polish.desc'),
            checked: cfg.enabled === true,
            onChange: (enabled) => polishStore?.update({ enabled }),
          },
          h(Divider),
          h(SettingRow, {
            title: t('polish.styleTitle'),
            description: t('polish.styleDesc'),
            control: h(SegmentedControl, {
              value: cfg.style || 'concise',
              options: [
                { value: 'concise', label: t('polish.style.concise') },
                { value: 'structured', label: t('polish.style.structured') },
                { value: 'engineering', label: t('polish.style.engineering') },
              ],
              onChange: (style) => polishStore?.update({ style }),
            }),
          }),
          h(Divider),
          h(SettingRow, {
            title: t('polish.modelTitle'),
            description: t('polish.modelDesc'),
            control: h(SelectDropdown, {
              value: selectedModelKey,
              ariaLabel: t('polish.modelTitle'),
              minWidth: 184,
              maxWidth: 240,
              options: [
                { value: '', label: defaultLabel },
                ...catalog.models.map((m) => ({
                  value: `${m.provider}::${m.model}`,
                  label: `${m.providerName || m.provider} / ${m.name || m.model}`,
                })),
              ],
              onChange: (val) => {
                if (!val) {
                  polishStore?.update({ provider: '', model: '' })
                } else {
                  const idx = val.indexOf('::')
                  if (idx > 0) {
                    polishStore?.update({
                      provider: val.slice(0, idx),
                      model: val.slice(idx + 2),
                    })
                  }
                }
              },
            }),
          }),
          h(Divider),
          h(
            'div',
            { style: { display: 'flex', flexDirection: 'column', gap: 6, padding: '12px 16px 14px' } },
            h('div', { style: { fontSize: 13, fontWeight: 500 } }, t('polish.customTitle')),
            h('div', { style: { fontSize: 12, color: 'var(--ds-text-secondary, rgba(128, 128, 128, 0.85))' } }, t('polish.customDesc')),
            h('input', {
              type: 'text',
              value: instrInput,
              placeholder: t('polish.customPlaceholder'),
              onChange: (e) => setInstrInput(e.target.value),
              onBlur: () => polishStore?.update({ customInstruction: instrInput }),
              onKeyDown: (e) => {
                if (e.key === 'Enter') {
                  polishStore?.update({ customInstruction: instrInput })
                }
              },
              style: {
                width: '100%',
                boxSizing: 'border-box',
                padding: '6px 10px',
                borderRadius: 7,
                fontSize: 12.5,
                color: 'var(--ds-text-primary, inherit)',
                backgroundColor: 'var(--ds-surface-input, rgba(128, 128, 128, 0.08))',
                border: '1px solid var(--ds-border-subtle, rgba(128, 128, 128, 0.22))',
              },
            }),
          ),
        )
      }
    }

    // --- src/client/ui/cards/PromptPresetsCard.js ---
    // Standalone expandable Prompt Presets card inside General tab (full i18n via ctx.locale).


    function createPromptPresetsCard(R, ui, presetsStore) {
      const h = R.createElement
      const { SettingRow, Divider, ToggleSwitch, SegmentedControl, ActionButton, SelectDropdown, Badge, ExpandableCard } = ui

      return function PromptPresetsCard({ disclosure }) {
        useLocaleRevision(R)
        const cfg = presetsStore && typeof R.useSyncExternalStore === 'function'
          ? R.useSyncExternalStore(presetsStore.subscribe, presetsStore.getSnapshot)
          : (presetsStore ? presetsStore.getSnapshot() : {
            enabled: false,
            showBuiltins: true,
            insertMode: 'append',
            customPresets: [],
            pinnedIds: [],
          })

        const [nameDraft, setNameDraft] = R.useState('')
        const [catDraft, setCatDraft] = R.useState('custom')
        const [bodyDraft, setBodyDraft] = R.useState('')

        const onAddCustom = () => {
          const name = nameDraft.trim()
          const body = bodyDraft.trim()
          if (!name || !body) return
          presetsStore?.addPreset({ name, category: catDraft, body })
          setNameDraft('')
          setBodyDraft('')
        }

        const customPresets = Array.isArray(cfg.customPresets) ? cfg.customPresets : []

        return h(
          ExpandableCard,
          {
            disclosure,
            title: t('presets.title'),
            description: t('presets.desc'),
            checked: cfg.enabled === true,
            onChange: (enabled) => presetsStore?.update({ enabled }),
          },
          h(Divider),
          h(SettingRow, {
            title: t('presets.insertModeTitle'),
            description: t('presets.insertModeDesc'),
            control: h(SegmentedControl, {
              value: cfg.insertMode || 'append',
              options: [
                { value: 'append', label: t('presets.mode.append') },
                { value: 'replace', label: t('presets.mode.replace') },
              ],
              onChange: (insertMode) => presetsStore?.update({ insertMode }),
            }),
          }),
          h(Divider),
          h(SettingRow, {
            title: t('presets.showBuiltinsTitle'),
            description: t('presets.showBuiltinsDesc', { n: BUILTIN_PROMPT_PRESETS.length }),
            control: h(ToggleSwitch, {
              checked: cfg.showBuiltins !== false,
              ariaLabel: t('presets.showBuiltinsTitle'),
              onChange: (showBuiltins) => presetsStore?.update({ showBuiltins }),
            }),
          }),
          h(Divider),
          h(
            'div',
            { style: { display: 'flex', flexDirection: 'column', gap: 10, padding: '13px 16px 15px' } },
            h(
              'div',
              { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 } },
              h('span', { style: { fontSize: 13, fontWeight: 500 } }, t('presets.customHeading', { n: customPresets.length })),
            ),
            customPresets.length > 0
              ? h(
                'div',
                { style: { display: 'flex', flexDirection: 'column', gap: 6 } },
                customPresets.map((item) =>
                  h(
                    'div',
                    {
                      key: item.id,
                      style: {
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 10,
                        padding: '8px 10px',
                        borderRadius: 9,
                        border: '1px solid var(--dsw-alias-border-l2, rgba(128,128,128,0.18))',
                        backgroundColor: 'var(--dsw-alias-interactive-bg-hover, rgba(128,128,128,0.06))',
                      },
                    },
                    h(
                      'div',
                      { style: { minWidth: 0, flex: 1, display: 'flex', flexDirection: 'column', gap: 2 } },
                      h(
                        'div',
                        { style: { display: 'flex', alignItems: 'center', gap: 6 } },
                        h('span', { style: { fontSize: 12.5, fontWeight: 500 } }, item.name),
                        h(Badge, { text: t(`presets.cat.${item.category}`) || item.category }),
                      ),
                      h(
                        'div',
                        {
                          style: {
                            fontSize: 11.5,
                            color: 'var(--dsw-alias-label-tertiary, rgba(128,128,128,0.85))',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          },
                        },
                        String(item.body || '').replace(/\s+/g, ' ').trim(),
                      ),
                    ),
                    h(ActionButton, {
                      label: t('presets.deleteBtn'),
                      tone: 'danger',
                      onClick: () => presetsStore?.deletePreset(item.id),
                    }),
                  ),
                ),
              )
              : null,
            h(
              'div',
              { style: { display: 'flex', gap: 6, flexWrap: 'wrap' } },
              h('input', {
                type: 'text',
                value: nameDraft,
                placeholder: t('presets.namePlaceholder'),
                onChange: (e) => setNameDraft(e.target.value),
                style: {
                  flex: 1,
                  minWidth: 160,
                  padding: '6px 10px',
                  borderRadius: 8,
                  fontSize: 12.5,
                  color: 'var(--dsw-alias-label-primary, inherit)',
                  backgroundColor: 'var(--ds-surface-input, rgba(128,128,128,0.08))',
                  border: '1px solid var(--dsw-alias-border-l2, rgba(128,128,128,0.22))',
                  outline: 'none',
                },
              }),
              h(SelectDropdown, {
                value: catDraft,
                ariaLabel: t('presets.categoryLabel'),
                minWidth: 116,
                options: PROMPT_PRESET_CATEGORIES.map((cat) => ({
                  value: cat,
                  label: t(`presets.cat.${cat}`),
                })),
                onChange: (nextCat) => setCatDraft(nextCat),
              }),
            ),
            h('textarea', {
              value: bodyDraft,
              placeholder: t('presets.bodyPlaceholder'),
              rows: 3,
              onChange: (e) => setBodyDraft(e.target.value),
              style: {
                width: '100%',
                boxSizing: 'border-box',
                padding: '7px 10px',
                borderRadius: 8,
                fontSize: 12.5,
                lineHeight: 1.5,
                resize: 'vertical',
                fontFamily: 'inherit',
                color: 'var(--dsw-alias-label-primary, inherit)',
                backgroundColor: 'var(--ds-surface-input, rgba(128,128,128,0.08))',
                border: '1px solid var(--dsw-alias-border-l2, rgba(128,128,128,0.22))',
                outline: 'none',
              },
            }),
            h(
              'div',
              { style: { display: 'flex', justifyContent: 'flex-end' } },
              h(ActionButton, {
                label: t('presets.addCustomBtn'),
                tone: 'primary',
                disabled: !nameDraft.trim() || !bodyDraft.trim(),
                onClick: onAddCustom,
              }),
            ),
          ),
        )
      }
    }

    // --- src/client/ui/cards/FollowupCard.js ---
    function createFollowupCard(R, ui, store) {
      const h = R.createElement
      function NumberField({ value, min, max, label, onChange }) {
        const [text, setText] = R.useState(String(value))
        R.useEffect(() => setText(String(value)), [value])
        return h('input', {
          'aria-label': label, type: 'number', inputMode: 'numeric', value: text, min, max,
          onChange: e => setText(e.target.value),
          onKeyDown: e => { if (e.key === 'Enter') e.currentTarget.blur() },
          onBlur: () => {
            const n = text === '' ? value : Math.min(max, Math.max(min, Math.round(Number(text))))
            setText(String(n))
            if (n !== value) onChange(n)
          },
          style: { width: 100, boxSizing: 'border-box', background: 'var(--ds-surface-input,#8881)', color: 'inherit', fontSize: 13, padding: '6px 8px', borderRadius: 8, border: '1px solid var(--dsw-alias-border-l2,#8884)' },
        })
      }
      return function FollowupCard({ disclosure, state, selection = false }) {
        const enabledKey = selection ? 'selectionFollowup' : 'followupSuggestions'
        const optionsKey = selection ? 'selectionOptions' : 'suggestionOptions'
        const options = followupOptions(state[optionsKey], selection)
        const update = patch => store.setSetting(optionsKey, patch)
        const [models, setModels] = R.useState([])
        const custom = options.mode === 'custom'
        const cached = options.mode === 'cache'
        R.useEffect(() => {
          if (!disclosure.open || !custom) return
          let live = true
          void apiGet(PROMPT_POLISH_API).then(result => {
            if (live && Array.isArray(result?.models)) setModels(result.models)
          })
          return () => { live = false }
        }, [custom, disclosure.open])
        const rows = []
        const row = (label, control, description) => rows.push(
          h(ui.Divider, { key: label + '-divider' }), h(ui.SettingRow, { key: label, title: t(label), control, description }),
        )
        const select = (label, key, values, disabled = false) => row(label, h(ui.SelectDropdown, {
          value: disabled ? 'inherit' : options[key], ariaLabel: t(label), disabled, minWidth: 138, maxWidth: 185,
          options: values.map(value => ({ value, label: t(`followups.${value}`) })), onChange: value => update({ [key]: value }),
        }))
        const number = (label, key, min, max, unit = 1) => row(label, h(NumberField, {
          value: options[key] / unit, min, max, label: t(label), onChange: value => update({ [key]: value * unit }),
        }))
        if (!selection) {
          const inline = state.followupPosition === 'input'
          row('followups.position', h(ui.SegmentedControl, {
            value: inline ? 'input' : 'tail',
            options: ['tail', 'input'].map(value => ({ value, label: t(`followups.${value}`) })),
            onChange: value => store.setSetting('followupPosition', value),
          }))
          row('followups.count', h(ui.SegmentedControl, {
            value: inline ? 1 : state.followupCount, disabled: inline,
            options: [1, 2, 3].map(value => ({ value, label: String(value) })),
            onChange: count => { if (!inline) store.setSetting('followupCount', count) },
          }))
        }
        select('followups.mode', 'mode', ['compact', 'cache', 'custom'])
        if (custom) {
          const key = options.provider && options.model ? JSON.stringify([options.provider, options.model]) : ''
          const routes = models.map(m => ({ value: JSON.stringify([m.provider, m.model]), label: `${m.providerName || m.provider} / ${m.name || m.model}` }))
          if (key && !routes.some(route => route.value === key)) routes.unshift({ value: key, label: `${options.provider} / ${options.model}` })
          row('followups.model', h(ui.SelectDropdown, {
            value: key, ariaLabel: t('followups.model'), minWidth: 138, maxWidth: 215,
            options: [{ value: '', label: t('followups.choose') }, ...routes],
            onChange: value => { const [provider, model] = value ? JSON.parse(value) : ['', '']; update({ provider, model }) },
          }))
        }
        const selectedModel = custom && options.provider && options.model
          ? models.find(m => m.provider === options.provider && m.model === options.model)
          : null
        const effortValues = selectedModel && Array.isArray(selectedModel.efforts) && selectedModel.efforts.length > 0
          ? [...new Set(['lowest', 'inherit', ...selectedModel.efforts.map(e => e.id)])]
          : ['lowest', 'inherit', 'low', 'medium', 'high']
        const effortDisabled = cached || (selectedModel && Array.isArray(selectedModel.efforts) && selectedModel.efforts.length === 0)
        const effortLabel = id => {
          const customName = selectedModel?.efforts?.find?.(e => e.id === id)?.name
          const map = { lowest: t('followups.lowest'), inherit: t('followups.inherit'), low: t('followups.low'), medium: t('followups.medium'), high: t('followups.high') }
          return map[id] || customName || id
        }
        if (selection && !cached) select('followups.context', 'context', ['selection', 'recent', 'all'])
        row('followups.effort', h(ui.SelectDropdown, {
          value: effortDisabled ? 'inherit' : (effortValues.includes(options.effort) ? options.effort : 'lowest'),
          ariaLabel: t('followups.effort'), disabled: effortDisabled, minWidth: 138, maxWidth: 185,
          options: effortValues.map(value => ({ value, label: effortLabel(value) })),
          onChange: value => update({ effort: value }),
        }))
        if (!cached) number(selection ? 'followups.contextTotal' : 'followups.contextSide', 'maxContextChars', 128, selection ? 48000 : 12000)
        number('followups.maxTokens', 'maxTokens', 64, selection ? 32768 : 8192)
        number('followups.timeout', 'timeoutMs', 5, 300, 1000)
        return h(ui.ExpandableCard, {
          disclosure, checked: state[enabledKey], onChange: next => store.setSetting(enabledKey, next),
          title: t(selection ? 'selection.title' : 'followups.title'),
          notice: cached ? t('followups.warning') : t(selection ? 'selection.cost' : 'followups.cost'),
        }, ...rows)
      }
    }

    // --- src/client/ui/cards/SessionSearchCard.js ---
    function createSessionSearchCard(R, ui, store) {
      const h = R.createElement
      return function SessionSearchCard({ disclosure, options = {} }) {
        const [notice, setNotice] = R.useState('')
        const update = patch => store.setSetting('sessionSearch', patch)
        const controls = []
        const row = (key, control, description) => controls.push(
          h(ui.Divider, { key: key + '-sep' }),
          h(ui.SettingRow, { key, title: t('history.' + key), control, description }),
        )
        for (const key of ['includeUser', 'includeAssistant', 'includeTools', 'includeArchived', 'highlight']) {
          row(key, h(ui.ToggleSwitch, {
            checked: options[key], ariaLabel: t('history.' + key), onChange: value => update({ [key]: value }),
          }))
        }
        row('scope', h(ui.SelectDropdown, {
          ariaLabel: t('history.scope'), value: options.currentWorkspace ? 'current' : 'allWorkspaces',
          options: ['allWorkspaces', 'current'].map(value => ({ value, label: t('history.' + value) })),
          onChange: value => update({ currentWorkspace: value === 'current' }),
        }))
        row('index', h(ui.ActionButton, {
          label: t('history.rebuild'), disabled: notice === 'busy',
          onClick: async () => {
            setNotice('busy')
            try { await requestSessionSearch({ action: 'rebuild' }); setNotice('cleared') }
            catch (error) { setNotice(historyFailureKey(error)) }
          },
        }), notice && t('history.' + notice))
        return h(ui.ExpandableCard, {
          disclosure, title: t('history.name'), description: t('history.desc'),
          checked: options.enabled === true, onChange: enabled => update({ enabled }),
        }, ...controls)
      }
    }

    // --- src/client/ui/tabs/GeneralTab.js ---
    // Tab 1: General Tweaks — simple toggles in one card, and every expandable feature in its own dedicated card.
    // Includes Smooth Stream and Archive Cleaner as standalone expandable cards.













    const TEMP_WS_ROUTE = '/plugins/tweakeroo/temp-workspace'

    function normalizeDirPath(p) {
      if (typeof p !== 'string') return ''
      let s = p.trim().replace(/\\/g, '/')
      if (!s) return ''
      const isUnc = s.startsWith('//')
      s = (isUnc ? '//' : '') + s.slice(isUnc ? 2 : 0).replace(/\/+/g, '/')
      while (s.length > 1 && s.endsWith('/') && !/^[a-zA-Z]:\/$/.test(s)) {
        s = s.slice(0, -1)
      }
      if (/^[a-zA-Z]:(\/|$)/.test(s)) {
        s = s.toLowerCase()
      }
      return s
    }

    /**
     * Compute disabled states for the temp-workspace Save and Reset directory buttons.
     */
    function getTempDirButtonStates({ dirInput, currentDir, defaultDir, dirSaving, dirLoaded = true }) {
      if (dirSaving || !dirLoaded) {
        return { saveDisabled: true, resetDisabled: true }
      }
      const normDefault = normalizeDirPath(defaultDir)
      const normCurrent = normalizeDirPath(currentDir) || normDefault
      const trimmed = typeof dirInput === 'string' ? dirInput.trim() : ''
      const normInput = trimmed ? normalizeDirPath(trimmed) : normDefault

      const isSameAsCurrent = normInput === normCurrent
      const isSameAsDefault = normInput === normDefault && normCurrent === normDefault

      return {
        saveDisabled: isSameAsCurrent,
        resetDisabled: isSameAsDefault,
      }
    }

    function createGeneralTab(R, ui, settingsStore, smoothStore, ctx, pasteStore, effortStore, polishStore, presetsStore) {
      const h = R.createElement
      const { SettingCard, SettingRow, Divider, ToggleSwitch, SegmentedControl, ActionButton, ExpandableCard, SelectDropdown } = ui
      const SmoothStreamCard = createSmoothStreamCard(R, ui, smoothStore)
      const ArchiveCleanerCard = createArchiveCleanerCard(R, ui)
      const LanAccessCard = createLanAccessCard(R, ui)
      const PromptPolishCard = createPromptPolishCard(R, ui, polishStore)
      const PromptPresetsCard = createPromptPresetsCard(R, ui, presetsStore)
      const FollowupCard = createFollowupCard(R, ui, settingsStore)
      const SessionSearchCard = createSessionSearchCard(R, ui, settingsStore)
      const EffortShapeSlider = createEffortShapeSlider(R)
      // Keep edits across tab changes without writing drafts to preferences.
      const instructionDraft = { current: null }

      return function GeneralTab({ state, disclose, hasConnectors }) {
        useLocaleRevision(R)
        const directAccess = R.useSyncExternalStore?.(subscribeFullAccess, skipFullAccess) ?? false
        const pasteState = pasteStore && typeof R.useSyncExternalStore === 'function'
          ? R.useSyncExternalStore(pasteStore.subscribe, pasteStore.getSnapshot)
          : (pasteStore ? pasteStore.getSnapshot() : { enabled: false, minChars: 800, minLines: 15, badgeFormat: 'at-path' })
        const effortState = effortStore && typeof R.useSyncExternalStore === 'function'
          ? R.useSyncExternalStore(effortStore.subscribe, effortStore.getSnapshot)
          : (effortStore ? effortStore.getSnapshot() : { enabled: false, style: 'codex', knobShape: 'pill', accent: 'violet', starfield: true })

        const [starting, setStarting] = R.useState(false)
        const [dirInput, setDirInput] = R.useState('')
        const [currentDir, setCurrentDir] = R.useState('')
        const [defaultDir, setDefaultDir] = R.useState('')
        const [customDir, setCustomDir] = R.useState('')
        const [dirLoaded, setDirLoaded] = R.useState(false)
        const [dirSaving, setDirSaving] = R.useState(false)
        const [dirNoticeKey, setDirNoticeKey] = R.useState('')

        const loadTempDir = R.useCallback(() => {
          apiGet(TEMP_WS_ROUTE).then((res) => {
            if (res && res.ok) {
              const defDir = res.defaultRootDir || ''
              const curDir = res.rootDir || res.customDir || defDir
              setDefaultDir(defDir)
              setCustomDir(res.customDir || '')
              setCurrentDir(curDir)
              setDirInput(res.customDir || curDir)
              setDirLoaded(true)
              if (defDir) rememberTempWorkspaceRoot(defDir)
              if (curDir) rememberTempWorkspaceRoot(curDir)
            }
          })
        }, [])

        const tempDir = disclose('temp-workspace')
        R.useEffect(() => {
          if (tempDir.open && !dirLoaded) loadTempDir()
        }, [tempDir.open, dirLoaded, loadTempDir])

        const onStartTemp = R.useCallback(() => {
          if (starting) return
          setStarting(true)
          startTempWorkspaceSession(ctx)
            .catch((err) => { console.warn('[dsh-tweakeroo] temp chat failed:', err) })
            .finally(() => { setStarting(false) })
        }, [starting])

        const { saveDisabled, resetDisabled } = getTempDirButtonStates({
          dirInput,
          currentDir,
          defaultDir,
          dirSaving,
          dirLoaded,
        })

        const onSaveDir = R.useCallback(() => {
          if (saveDisabled) return
          setDirSaving(true)
          setDirNoticeKey('')
          apiPost(TEMP_WS_ROUTE, { action: 'set-dir', dir: dirInput.trim() }).then((res) => {
            if (res && res.ok) {
              const defDir = res.defaultRootDir || ''
              const curDir = res.rootDir || res.customDir || defDir
              setDefaultDir(defDir)
              setCustomDir(res.customDir || '')
              setCurrentDir(curDir)
              setDirInput(res.customDir || curDir)
              setDirNoticeKey('general.tempWs.saved')
              if (curDir) rememberTempWorkspaceRoot(curDir)
            }
            setDirSaving(false)
          })
        }, [dirInput, saveDisabled])

        const onResetDir = R.useCallback(() => {
          if (resetDisabled) return
          setDirSaving(true)
          setDirNoticeKey('')
          apiPost(TEMP_WS_ROUTE, { action: 'reset-dir' }).then((res) => {
            if (res && res.ok) {
              const defDir = res.defaultRootDir || ''
              const curDir = res.rootDir || defDir
              setDefaultDir(defDir)
              setCustomDir('')
              setCurrentDir(curDir)
              setDirInput(curDir)
              setDirNoticeKey('general.tempWs.reset')
            }
            setDirSaving(false)
          })
        }, [resetDisabled])

        const onBrowseDir = R.useCallback(() => {
          const uiWorkspace = serviceOf(ctx, 'uiWorkspace')
          if (!uiWorkspace || typeof uiWorkspace.pickDirectory !== 'function') return
          uiWorkspace.pickDirectory().then((picked) => {
            if (typeof picked === 'string' && picked.trim() !== '') {
              setDirInput(picked.trim())
              setDirNoticeKey('')
            }
          }).catch(() => {})
        }, [])

        const canBrowse = Boolean(serviceOf(ctx, 'uiWorkspace')?.pickDirectory)
        const instructions = disclose('instructions')
        const effortDisclosure = disclose('effort-slider')
        const dirStatusText = dirNoticeKey
          ? t(dirNoticeKey)
          : (customDir ? t('general.tempWs.customActive') : t('general.tempWs.defaultDir', { dir: defaultDir || '~/.dsh/tweakeroo/temp-workspaces' }))

        return h(
          'div',
          { style: { display: 'flex', flexDirection: 'column', gap: 12 } },
          h('style', null, `
            button[data-tweakeroo-arrow] {
              display: grid; place-items: center; width: 30px; height: 30px; flex: none;
              margin-inline-end: -5px; border: 0; padding: 0; border-radius: 8px;
              cursor: pointer; background: transparent;
              color: var(--dsw-alias-label-secondary, var(--ds-text-secondary, #80858f));
            }
            button[data-tweakeroo-arrow][aria-expanded="true"] svg { transform: rotate(180deg); }
            button[data-tweakeroo-arrow]:focus-visible { outline: 2px solid var(--ds-accent-primary, #2563eb); }
            button[data-tweakeroo-arrow]:active { background: var(--dsw-alias-interactive-bg-hover, #80808026); }
            button[data-tweakeroo-demo] { background: transparent; }
            button[data-tweakeroo-demo]:focus-visible { outline: 2px solid currentColor; }
            @media (hover: hover) {
              button[data-tweakeroo-arrow]:hover { background: var(--dsw-alias-interactive-bg-hover, #80808018); color: inherit; }
              button[data-tweakeroo-demo]:hover { background: color-mix(in srgb, currentColor 9%, transparent); }
            }
            @media (prefers-reduced-motion: no-preference) {
              button[data-tweakeroo-arrow] { transition: background-color 150ms ease, color 150ms ease; }
              button[data-tweakeroo-arrow] svg { transition: transform 200ms ease; }
              button[data-tweakeroo-demo] { transition: background-color 150ms ease; }
            }
            @media (prefers-reduced-motion: reduce) {
              [id^="tweakeroo-details-"], [id^="tweakeroo-details-"] > div { transition: none !important; }
            }
          `),

          // Card 1: Simple single-toggle tweaks
          h(
            SettingCard,
            null,
            h(SettingRow, {
              title: t('general.recentSort.title'),
              demoId: 'sort-recency',
              description: t('general.recentSort.desc'),
              control: h(ToggleSwitch, {
                checked: state.workspaceRecentSort === true,
                ariaLabel: t('general.recentSort.title'),
                onChange: (next) => settingsStore.setSetting('workspaceRecentSort', next),
              }),
            }),
            h(Divider),
            h(SettingRow, {
              title: t('general.runningFirst.title'),
              demoId: 'sort-running',
              description: t('general.runningFirst.desc'),
              control: h(ToggleSwitch, {
                checked: state.workspaceRunningFirst === true,
                ariaLabel: t('general.runningFirst.title'),
                onChange: (next) => settingsStore.setSetting('workspaceRunningFirst', next),
              }),
            }),
            h(Divider),
            h(SettingRow, {
              title: t('general.pinButton.title'),
              demoId: 'folder-pin',
              description: t('general.pinButton.desc'),
              control: h(ToggleSwitch, {
                checked: state.workspacePinButton === true,
                ariaLabel: t('general.pinButton.title'),
                onChange: (next) => settingsStore.setSetting('workspacePinButton', next),
              }),
            }),
            h(Divider),
            h(SettingRow, {
              title: t('general.quickAttach.title'),
              demoId: 'quick-attach',
              description: t('general.quickAttach.desc'),
              control: h(ToggleSwitch, {
                checked: state.quickAttachButton === true,
                ariaLabel: t('general.quickAttach.title'),
                onChange: (next) => settingsStore.setSetting('quickAttachButton', next),
              }),
            }),
            h(Divider),
            h(SettingRow, {
              title: t('general.enterForNewline.title'),
              demoId: 'enter-newline',
              description: t('general.enterForNewline.desc'),
              control: h(ToggleSwitch, {
                checked: state.enterForNewline === true,
                ariaLabel: t('general.enterForNewline.title'),
                onChange: (next) => settingsStore.setSetting('enterForNewline', next),
              }),
            }),
            h(Divider),
            h(SettingRow, {
              title: t('general.smartList.title'),
              demoId: 'smart-list',
              description: t('general.smartList.desc'),
              control: h(ToggleSwitch, {
                checked: state.smartList === true,
                ariaLabel: t('general.smartList.title'),
                onChange: (next) => settingsStore.setSetting('smartList', next),
              }),
            }),
            h(Divider),
            h(SettingRow, {
              title: t('general.cacheHit.title'),
              demoId: 'cache-hit',
              description: t('general.cacheHit.desc'),
              control: h(ToggleSwitch, {
                checked: state.preciseCacheHit === true,
                ariaLabel: t('general.cacheHit.title'),
                onChange: (next) => settingsStore.setSetting('preciseCacheHit', next),
              }),
            }),
            h(Divider),
            h(SettingRow, {
              title: t('general.fullAccess.title'),
              demoId: 'full-access',
              description: t('general.fullAccess.desc'),
              control: h(ToggleSwitch, {
                checked: directAccess,
                ariaLabel: t('general.fullAccess.title'),
                onChange: setSkipFullAccess,
              }),
            }),
            h(Divider),
            h(SettingRow, {
              title: t('general.archiveDelete.title'),
              demoId: 'archive-delete',
              description: t('general.archiveDelete.desc'),
              control: h(ToggleSwitch, {
                checked: state.archiveDelete === true,
                ariaLabel: t('general.archiveDelete.title'),
                onChange: next => settingsStore.setSetting('archiveDelete', next),
              }),
            }),
            hasConnectors && h(Divider),
            hasConnectors && h(SettingRow, {
              title: t('general.connectorMonitor.title'),
              demoId: 'connector-monitor',
              description: t('general.connectorMonitor.desc'),
              control: h(ToggleSwitch, {
                checked: state.connectorMonitor === true,
                ariaLabel: t('general.connectorMonitor.title'),
                onChange: (next) => settingsStore.setSetting('connectorMonitor', next),
              }),
            }),
            h(Divider),
            h(SettingRow, {
              title: t('general.sessionFind.title'),
              demoId: 'session-find',
              description: t('general.sessionFind.desc'),
              control: h(ToggleSwitch, {
                checked: state.sessionFind === true,
                ariaLabel: t('general.sessionFind.title'),
                onChange: next => settingsStore.setSetting('sessionFind', next),
              }),
            }),
            h(Divider),
            h(SettingRow, {
              title: t('general.timeCtx.title'),
              demoId: 'time-context',
              description: t('general.timeCtx.desc'),
              control: h(SegmentedControl, {
                value: state.timeContextMode || (state.removeTimeContext === true ? 'remove' : 'default'),
                options: [
                  { value: 'default', label: t('general.timeCtx.modeDefault') },
                  { value: 'compact', label: t('general.timeCtx.modeCompact') },
                  { value: 'remove', label: t('general.timeCtx.modeRemove') },
                ],
                onChange: (mode) => settingsStore.setSetting('timeContextMode', mode),
              }),
            }),
          ),

          h(SessionSearchCard, { disclosure: disclose('session-search'), options: state.sessionSearch }),
          h(FollowupCard, { disclosure: disclose('followup-suggestions'), state }),
          h(FollowupCard, { disclosure: disclose('selection-followup'), state, selection: true }),
          h(ExpandableCard, { disclosure: instructions, title: t('tab.instructions') },
            h(Divider),
            instructions.open && h(InstructionsTab, { ui, draft: instructionDraft, R }),
          ),

          // Card 1.5: Attachment Card Style (standalone expandable card)
          h(
            ExpandableCard,
            {
              disclosure: disclose('attach-cards'),
              title: t('general.attachCards.title'),
              description: t('general.attachCards.desc'),
              checked: state.claudeAttachmentCards === true,
              onChange: (next) => settingsStore.setSetting('claudeAttachmentCards', next),
            },
            h(Divider),
            h(SettingRow, {
              title: t('general.attachCards.styleLabel'),
              description: t('general.attachCards.styleDesc'),
              control: h(SelectDropdown, {
                value: state.attachmentCardStyle === 'compact' ? 'compact' : 'claude',
                ariaLabel: t('general.attachCards.styleLabel'),
                minWidth: 152,
                maxWidth: 210,
                options: [
                  { value: 'claude', label: t('general.attachCards.styleClaude') },
                  { value: 'compact', label: t('general.attachCards.styleCompact') },
                ],
                onChange: (style) => settingsStore.setSetting('attachmentCardStyle', style),
              }),
            }),
          ),

          // Card 2: Temp Workspace (standalone expandable card)
          h(
            ExpandableCard,
            {
              disclosure: tempDir,
              title: t('general.tempWs.title'),
              description: t('general.tempWs.desc'),
              checked: state.tempWorkspaceSession === true,
              onChange: (next) => settingsStore.setSetting('tempWorkspaceSession', next),
              action: state.tempWorkspaceSession === true
                ? h(ActionButton, { label: starting ? t('general.tempWs.creating') : t('general.tempWs.newBtn'), disabled: starting, onClick: onStartTemp })
                : null,
            },
            h(Divider),
            h(
              'div',
              { style: { display: 'flex', flexDirection: 'column', gap: 8, padding: '12px 16px 14px' } },
              h('div', { style: { fontSize: 12, color: 'var(--ds-text-secondary, rgba(128, 128, 128, 0.85))' } }, dirStatusText),
              h(
                'div',
                { style: { display: 'flex', alignItems: 'center', gap: 6 } },
                h('input', {
                  type: 'text',
                  value: dirInput,
                  disabled: !dirLoaded || dirSaving,
                  onChange: (e) => { setDirInput(e.target.value); setDirNoticeKey('') },
                  placeholder: defaultDir || '~/.dsh/tweakeroo/temp-workspaces',
                  style: {
                    flex: 1,
                    minWidth: 0,
                    padding: '6px 10px',
                    borderRadius: 7,
                    fontSize: 12.5,
                    color: 'var(--ds-text-primary, inherit)',
                    backgroundColor: 'var(--ds-surface-input, rgba(128, 128, 128, 0.08))',
                    border: '1px solid var(--ds-border-subtle, rgba(128, 128, 128, 0.22))',
                  },
                }),
                canBrowse ? h(ActionButton, { label: t('general.tempWs.browse'), disabled: !dirLoaded || dirSaving, onClick: onBrowseDir }) : null,
                h(ActionButton, { label: t('general.tempWs.save'), tone: 'primary', disabled: saveDisabled, onClick: onSaveDir }),
                h(ActionButton, { label: t('general.tempWs.resetBtn'), disabled: resetDisabled, onClick: onResetDir }),
              ),
            ),
          ),

          // Card 3: Paste Dock (standalone expandable card)
          h(
            ExpandableCard,
            {
              disclosure: disclose('paste-dock'),
              title: t('general.paste.title'),
              description: t('general.paste.desc'),
              checked: pasteState.enabled === true,
              onChange: (enabled) => pasteStore?.update({ enabled }),
            },
            h(Divider),
            h(SettingRow, {
              title: t('general.paste.minChars'),
              description: t('general.paste.minCharsDesc'),
              control: h(SegmentedControl, {
                value: pasteState.minChars ?? 800,
                options: [
                  { value: 300, label: '300' },
                  { value: 800, label: '800' },
                  { value: 1500, label: '1500' },
                  { value: 3000, label: '3000' },
                ],
                onChange: (minChars) => pasteStore?.update({ minChars }),
              }),
            }),
            h(Divider),
            h(SettingRow, {
              title: t('general.paste.minLines'),
              description: t('general.paste.minLinesDesc'),
              control: h(SegmentedControl, {
                value: pasteState.minLines ?? 15,
                options: [
                  { value: 8, label: t('general.paste.linesUnit', { n: 8 }) },
                  { value: 15, label: t('general.paste.linesUnit', { n: 15 }) },
                  { value: 30, label: t('general.paste.linesUnit', { n: 30 }) },
                  { value: 50, label: t('general.paste.linesUnit', { n: 50 }) },
                ],
                onChange: (minLines) => pasteStore?.update({ minLines }),
              }),
            }),
            h(Divider),
            h(SettingRow, {
              title: t('general.paste.submitMode'),
              description: t('general.paste.submitModeDesc'),
              control: h(SegmentedControl, {
                value: pasteState.submitMode ?? 'inline',
                options: [
                  { value: 'inline', label: t('general.paste.submitMode.inline') },
                  { value: 'file-path', label: t('general.paste.submitMode.filePath') },
                ],
                onChange: (submitMode) => pasteStore?.update({ submitMode }),
              }),
            }),
          ),

          // Card 4: Prompt Presets (standalone expandable card)
          h(PromptPresetsCard, { disclosure: disclose('prompt-presets') }),

          // Card 5: Prompt Polish (standalone expandable card)
          h(PromptPolishCard, { disclosure: disclose('prompt-polish') }),

          // Card 5: Effort Slider (standalone expandable card)
          h(
            ExpandableCard,
            {
              disclosure: effortDisclosure,
              title: t('general.effort.title'),
              description: t('general.effort.desc'),
              checked: effortState.enabled === true,
              onChange: (enabled) => effortStore?.update({ enabled }),
            },
            h(Divider),
            h(SettingRow, {
              title: t('general.effort.accent'),
              description: t('general.effort.accentDesc'),
              control: h(SegmentedControl, {
                value: effortState.accent ?? 'violet',
                options: [
                  { value: 'violet', label: t('general.effort.accent.violet') },
                  { value: 'cyan', label: t('general.effort.accent.cyan') },
                  { value: 'pink', label: t('general.effort.accent.pink') },
                  { value: 'amber', label: t('general.effort.accent.amber') },
                ],
                onChange: (accent) => effortStore?.update({ accent }),
              }),
            }),
            h(Divider),
            h(SettingRow, {
              title: t('general.effort.knob'),
              description: t('general.effort.knobDesc'),
              control: h(EffortShapeSlider, {
                open: effortDisclosure.open,
                settings: effortState,
                onChange: (knobShape) => effortStore?.update({ knobShape }),
              }),
            }),
            h(Divider),
            h(SettingRow, {
              title: t('general.effort.starfield'),
              description: t('general.effort.starfieldDesc'),
              control: h(ToggleSwitch, {
                checked: effortState.starfield !== false,
                ariaLabel: t('general.effort.starfield'),
                onChange: (starfield) => effortStore?.update({ starfield }),
              }),
            }),
          ),

          // Card 5: Smooth Stream (standalone expandable card)
          h(SmoothStreamCard, { disclosure: disclose('smooth-stream') }),

          // Card 6: Archive Cleaner (standalone expandable card)
          h(ArchiveCleanerCard, { disclosure: disclose('archive-cleaner') }),

          // Card 7: LAN Access (standalone expandable card)
          h(LanAccessCard, { disclosure: disclose('lan-access') }),
        )
      }
    }

    // --- src/client/ui/tabs/NotifySoundTab.js ---
    // Tab: Desktop Notifications & Sound Manager (full i18n via ctx.locale).



    function formatSize(bytes) {
      if (!Number.isFinite(bytes) || bytes <= 0) return '0 B'
      if (bytes < 1024) return `${bytes} B`
      if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
      return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
    }

    function getNotificationPermission() {
      if (typeof Notification === 'undefined') return 'unsupported'
      return Notification.permission || 'default'
    }

    function createNotifySoundTab(R, ui, notifyStore) {
      const h = R.createElement
      const { SettingCard, SettingRow, Divider, ToggleSwitch, SegmentedControl, ActionButton, SelectDropdown } = ui

      return function NotifySoundTab() {
        useLocaleRevision(R)
        const cfg = notifyStore && typeof R.useSyncExternalStore === 'function'
          ? R.useSyncExternalStore(notifyStore.subscribe, notifyStore.getSnapshot)
          : (notifyStore ? notifyStore.getSnapshot() : {
            taskbarBadge: false,
            turnCompleteNotify: 'off',
            approvalNotify: 'off',
            questionNotify: 'off',
            soundTrigger: 'always',
            soundVolume: 0.7,
            soundTurnComplete: 'none',
            soundApproval: 'none',
            soundQuestion: 'none',
          })

        const [perm, setPerm] = R.useState(getNotificationPermission)
        const [testNotice, setTestNotice] = R.useState('')
        const [badgeDemoing, setBadgeDemoing] = R.useState(false)
        const [badgeNotice, setBadgeNotice] = R.useState('')
        const [customSounds, setCustomSounds] = R.useState([])
        const [uploading, setUploading] = R.useState(false)
        const [uploadNotice, setUploadNotice] = R.useState('')
        const fileInputRef = R.useRef(null)
        const badgeDemoTimerRef = R.useRef(null)
        const badgeNoticeTimerRef = R.useRef(null)

        R.useEffect(() => () => {
          if (badgeDemoTimerRef.current !== null) clearTimeout(badgeDemoTimerRef.current)
          if (badgeNoticeTimerRef.current !== null) clearTimeout(badgeNoticeTimerRef.current)
        }, [])

        const loadSounds = R.useCallback(() => {
          apiGet(SOUNDS_API_ROUTE).then((res) => {
            if (res && res.ok && Array.isArray(res.items)) {
              setCustomSounds(res.items)
            }
          })
        }, [])

        R.useEffect(() => { loadSounds() }, [loadSounds])

        const ensurePermission = R.useCallback(() => {
          if (typeof Notification === 'undefined') return
          if (Notification.permission === 'default' && typeof Notification.requestPermission === 'function') {
            Notification.requestPermission().then((res) => {
              setPerm(res || getNotificationPermission())
            }).catch(() => {})
          } else {
            setPerm(Notification.permission)
          }
        }, [])

        const patch = R.useCallback((next) => {
          notifyStore?.update(next)
        }, [])

        const onUploadChange = R.useCallback((e) => {
          const file = e?.target?.files?.[0]
          if (e?.target) e.target.value = ''
          if (!file) return
          if (file.size > 5 * 1024 * 1024) {
            setUploadNotice(t('notify.sounds.tooLarge'))
            return
          }
          setUploading(true)
          setUploadNotice('')
          const reader = new FileReader()
          reader.onload = () => {
            const dataBase64 = typeof reader.result === 'string' ? reader.result : ''
            apiPost(SOUNDS_API_ROUTE, {
              action: 'upload',
              name: file.name,
              mimeType: file.type,
              dataBase64,
            }).then((res) => {
              if (res && res.ok) {
                if (Array.isArray(res.items)) setCustomSounds(res.items)
                setUploadNotice(t('notify.sounds.uploaded', { name: res.item?.filename || file.name }))
              } else {
                setUploadNotice(res?.error || t('notify.sounds.uploadFailed'))
              }
              setUploading(false)
            })
          }
          reader.onerror = () => {
            setUploading(false)
            setUploadNotice(t('notify.sounds.uploadFailed'))
          }
          reader.readAsDataURL(file)
        }, [])

        const onDeleteSound = R.useCallback((filename) => {
          apiPost(SOUNDS_API_ROUTE, { action: 'delete', filename }).then((res) => {
            if (res && res.ok) {
              if (Array.isArray(res.items)) setCustomSounds(res.items)
              const id = `custom:${filename}`
              const resetPatch = {}
              if (cfg.soundTurnComplete === id) resetPatch.soundTurnComplete = 'none'
              if (cfg.soundApproval === id) resetPatch.soundApproval = 'none'
              if (cfg.soundQuestion === id) resetPatch.soundQuestion = 'none'
              if (Object.keys(resetPatch).length > 0) patch(resetPatch)
            }
          })
        }, [cfg.soundTurnComplete, cfg.soundApproval, cfg.soundQuestion, patch])

        const soundOptions = [
          { value: 'none', label: t('notify.soundPreset.none') },
          ...customSounds.map((item) => ({
            value: item.id,
            label: item.filename,
          })),
          ...BUILTIN_SOUND_IDS
            .filter((id) => id !== 'none')
            .map((id) => ({
              value: id,
              label: t(`notify.soundPreset.${id}`),
            })),
        ]

        function renderSoundSelect(value, fieldKey, ariaLabel) {
          return h(
            'div',
            { style: { display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 } },
            h(SelectDropdown, {
              value: value || 'none',
              options: soundOptions,
              ariaLabel,
              minWidth: 152,
              maxWidth: 200,
              onChange: (nextVal) => patch({ [fieldKey]: nextVal }),
            }),
            h(ActionButton, {
              label: t('notify.sounds.preview'),
              disabled: !value || value === 'none',
              onClick: () => playNotificationSound(value, cfg.soundVolume),
            }),
          )
        }

        const onTestNotification = R.useCallback(async () => {
          setTestNotice('')
          if (typeof Notification === 'undefined') {
            setTestNotice(t('notify.desktop.testUnsupported'))
            return
          }
          let currentPerm = Notification.permission
          if (currentPerm === 'default' && typeof Notification.requestPermission === 'function') {
            try {
              currentPerm = await Notification.requestPermission()
              setPerm(currentPerm || getNotificationPermission())
            } catch {
              currentPerm = getNotificationPermission()
            }
          } else {
            setPerm(currentPerm)
          }
          if (currentPerm !== 'granted') {
            setTestNotice(t('notify.desktop.permDenied'))
            return
          }
          const ok = sendDesktopNotification({
            title: t('notify.desktop.testTitle'),
            body: t('notify.desktop.testBody'),
          })
          setTestNotice(ok ? t('notify.desktop.testSent') : t('notify.desktop.testUnsupported'))
        }, [])

        const onDemoBadge = R.useCallback(async () => {
          if (badgeDemoing) return
          if (badgeDemoTimerRef.current !== null) {
            clearTimeout(badgeDemoTimerRef.current)
            badgeDemoTimerRef.current = null
          }
          if (badgeNoticeTimerRef.current !== null) {
            clearTimeout(badgeNoticeTimerRef.current)
            badgeNoticeTimerRef.current = null
          }
          setBadgeDemoing(true)
          setBadgeNotice(t('notify.badge.demoPlaying'))
          const res = await requestTaskbarBadgeDemo()
          if (!res || !res.ok || res.supported === false) {
            setBadgeDemoing(false)
            setBadgeNotice(t('notify.badge.demoUnsupported'))
            badgeNoticeTimerRef.current = setTimeout(() => {
              badgeNoticeTimerRef.current = null
              setBadgeNotice('')
            }, 2400)
            return
          }
          const durationMs = Number.isFinite(res.durationMs) && res.durationMs > 0 ? res.durationMs : 2700
          badgeDemoTimerRef.current = setTimeout(() => {
            badgeDemoTimerRef.current = null
            setBadgeDemoing(false)
            setBadgeNotice(t('notify.badge.demoDone'))
            badgeNoticeTimerRef.current = setTimeout(() => {
              badgeNoticeTimerRef.current = null
              setBadgeNotice('')
            }, 2200)
          }, durationMs)
        }, [badgeDemoing])

        const notifyModeOptions = [
          { value: 'off', label: t('notify.desktop.modeOff') },
          { value: 'unfocused', label: t('notify.desktop.modeUnfocused') },
          { value: 'always', label: t('notify.desktop.modeAlways') },
        ]

        const volumePct = Math.round((cfg.soundVolume ?? 0.7) * 100)

        return h(
          'div',
          { style: { display: 'flex', flexDirection: 'column', gap: 12 } },

          // Card 1: Desktop Notifications
          h(
            SettingCard,
            null,
            h(
              'div',
              {
                style: {
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 8,
                  padding: '12px 16px 6px',
                },
              },
              h('div', { style: { fontSize: 13, fontWeight: 600 } }, t('notify.desktop.sectionTitle')),
              h(
                'div',
                { style: { display: 'flex', alignItems: 'center', gap: 8 } },
                testNotice
                  ? h('span', { style: { fontSize: 11.5, color: perm === 'denied' ? '#dc2626' : 'var(--ds-accent-primary, #2563eb)' } }, testNotice)
                  : (perm === 'denied'
                    ? h('span', { style: { fontSize: 11.5, color: '#dc2626' } }, t('notify.desktop.permDenied'))
                    : null),
                perm === 'default'
                  ? h(ActionButton, { label: t('notify.desktop.requestPerm'), onClick: ensurePermission })
                  : null,
                h(ActionButton, { label: t('notify.desktop.testBtn'), onClick: onTestNotification }),
              ),
            ),
            h(SettingRow, {
              title: t('notify.desktop.turnComplete'),
              description: t('notify.desktop.turnCompleteDesc'),
              control: h(SegmentedControl, {
                value: cfg.turnCompleteNotify ?? 'off',
                options: notifyModeOptions,
                onChange: (turnCompleteNotify) => {
                  if (turnCompleteNotify !== 'off') ensurePermission()
                  patch({ turnCompleteNotify })
                },
              }),
            }),
            h(Divider),
            h(SettingRow, {
              title: t('notify.desktop.approval'),
              description: t('notify.desktop.approvalDesc'),
              control: h(SegmentedControl, {
                value: cfg.approvalNotify ?? 'off',
                options: notifyModeOptions,
                onChange: (approvalNotify) => {
                  if (approvalNotify !== 'off') ensurePermission()
                  patch({ approvalNotify })
                },
              }),
            }),
            h(Divider),
            h(SettingRow, {
              title: t('notify.desktop.question'),
              description: t('notify.desktop.questionDesc'),
              control: h(SegmentedControl, {
                value: cfg.questionNotify ?? 'off',
                options: notifyModeOptions,
                onChange: (questionNotify) => {
                  if (questionNotify !== 'off') ensurePermission()
                  patch({ questionNotify })
                },
              }),
            }),
          ),

          supportsTaskbarFlash() && h(SettingCard, null,
            h(SettingRow, {
              title: t('notify.badge.title'),
              description: t('notify.badge.desc'),
              notice: badgeNotice || undefined,
              demoId: 'taskbar-badge',
              control: h(
                'div',
                { style: { display: 'flex', alignItems: 'center', gap: 10, flexShrink: 0 } },
                h(ActionButton, {
                  label: badgeDemoing ? t('notify.badge.demoRunning') : t('notify.badge.demoBtn'),
                  disabled: badgeDemoing,
                  onClick: onDemoBadge,
                }),
                h(ToggleSwitch, {
                  checked: cfg.taskbarBadge === true,
                  ariaLabel: t('notify.badge.title'),
                  onChange: (value) => patch({ taskbarBadge: value }),
                }),
              ),
            }),
          ),

          supportsTaskbarFlash() && h(SettingCard, null,
            h('div', { style: { padding: '12px 16px 6px', fontSize: 13, fontWeight: 600 } }, t('notify.flash.title')),
            ...['turnComplete', 'approval', 'question'].map((event, index) => {
              const title = t(`notify.flash.${event}`)
              const key = `${event}Flash`
              return h(R.Fragment, { key }, index > 0 && h(Divider), h(SettingRow, {
                title,
                control: h(ToggleSwitch, { checked: cfg[key] === true, ariaLabel: title, onChange: value => patch({ [key]: value }) }),
              }))
            }),
          ),

          // Card 2: Sound Manager (3 separate per-event sound selectors)
          h(
            SettingCard,
            null,
            h(
              'div',
              { style: { padding: '12px 16px 6px', fontSize: 13, fontWeight: 600 } },
              t('notify.sounds.sectionTitle'),
            ),
            h(SettingRow, {
              title: t('notify.sounds.turnComplete'),
              description: t('notify.sounds.turnCompleteDesc'),
              control: renderSoundSelect(cfg.soundTurnComplete, 'soundTurnComplete', t('notify.sounds.turnComplete')),
            }),
            h(Divider),
            h(SettingRow, {
              title: t('notify.sounds.approval'),
              description: t('notify.sounds.approvalDesc'),
              control: renderSoundSelect(cfg.soundApproval, 'soundApproval', t('notify.sounds.approval')),
            }),
            h(Divider),
            h(SettingRow, {
              title: t('notify.sounds.question'),
              description: t('notify.sounds.questionDesc'),
              control: renderSoundSelect(cfg.soundQuestion, 'soundQuestion', t('notify.sounds.question')),
            }),
            h(Divider),
            h(SettingRow, {
              title: t('notify.sounds.trigger'),
              description: t('notify.sounds.triggerDesc'),
              control: h(SegmentedControl, {
                value: cfg.soundTrigger ?? 'always',
                options: notifyModeOptions,
                onChange: (soundTrigger) => patch({ soundTrigger }),
              }),
            }),
            h(Divider),
            h(SettingRow, {
              title: t('notify.sounds.volume'),
              description: t('notify.sounds.volumeDesc'),
              control: h(
                'div',
                { style: { display: 'flex', alignItems: 'center', gap: 10, minWidth: 180 } },
                h('input', {
                  type: 'range',
                  min: 0,
                  max: 100,
                  step: 5,
                  value: volumePct,
                  onChange: (e) => patch({ soundVolume: Number(e.target.value) / 100 }),
                  style: { flex: 1, cursor: 'pointer', accentColor: 'var(--ds-accent-primary, #2563eb)' },
                }),
                h('span', { style: { fontSize: 12, minWidth: 34, textAlign: 'right', opacity: 0.85 } }, `${volumePct}%`),
              ),
            }),
          ),

          // Card 3: Custom Audio Library (~/.dsh/tweakeroo/sounds/)
          h(
            SettingCard,
            null,
            h(SettingRow, {
              title: t('notify.sounds.libraryTitle'),
              description: uploadNotice || t('notify.sounds.libraryDesc'),
              control: h(
                'div',
                { style: { display: 'flex', alignItems: 'center', gap: 6 } },
                h('input', {
                  ref: fileInputRef,
                  type: 'file',
                  accept: 'audio/*,.mp3,.wav,.ogg,.m4a,.webm',
                  onChange: onUploadChange,
                  style: { display: 'none' },
                }),
                h(ActionButton, {
                  label: uploading ? t('notify.sounds.uploading') : t('notify.sounds.uploadBtn'),
                  tone: 'primary',
                  disabled: uploading,
                  onClick: () => fileInputRef.current?.click(),
                }),
              ),
            }),
            customSounds.length > 0
              ? h(
                'div',
                null,
                customSounds.map((item) =>
                  h(
                    'div',
                    { key: item.id },
                    h(Divider),
                    h(SettingRow, {
                      title: item.filename,
                      description: formatSize(item.size),
                      control: h(
                        'div',
                        { style: { display: 'flex', alignItems: 'center', gap: 6 } },
                        h(ActionButton, {
                          label: t('notify.sounds.preview'),
                          onClick: () => playNotificationSound(item.id, cfg.soundVolume),
                        }),
                        h(ActionButton, {
                          label: t('context.delete'),
                          tone: 'danger',
                          onClick: () => onDeleteSound(item.filename),
                        }),
                      ),
                    }),
                  ),
                ),
              )
              : h(
                'div',
                null,
                h(Divider),
                h(
                  'div',
                  {
                    style: {
                      padding: '12px 16px 14px',
                      fontSize: 12,
                      color: 'var(--ds-text-secondary, rgba(128, 128, 128, 0.85))',
                    },
                  },
                  t('notify.sounds.empty'),
                ),
              ),
          ),
        )
      }
    }

    // --- src/client/ui/tabs/ContextRulesTab.js ---
    // Tab 3: Context Injection Rules (full i18n via ctx.locale).


    const CONTEXT_API_ROUTE = '/plugins/tweakeroo/context'

    function createContextRulesTab(R, ui, settingsStore) {
      const h = R.createElement
      const { SettingCard, SettingRow, Divider, ToggleSwitch, SegmentedControl, Badge, ActionButton } = ui

      return function ContextRulesTab() {
        useLocaleRevision(R)
        const [data, setData] = R.useState(null)
        const [loading, setLoading] = R.useState(true)
        const [expandedKey, setExpandedKey] = R.useState(null)
        const [ruleName, setRuleName] = R.useState('')
        const [ruleTarget, setRuleTarget] = R.useState('runtime-context')
        const [ruleText, setRuleText] = R.useState('')

        const load = R.useCallback(() => {
          setLoading(true)
          apiGet(CONTEXT_API_ROUTE).then((res) => {
            if (res && res.ok) setData(res)
            setLoading(false)
          })
        }, [])

        R.useEffect(() => { load() }, [load])

        const runAction = R.useCallback((payload) => {
          apiPost(CONTEXT_API_ROUTE, payload).then((res) => {
            if (res && res.ok) {
              setData(res)
              if (payload.action === 'toggle-time-context') {
                settingsStore.setSetting('removeTimeContext', payload.removeTimeContext)
              } else if (payload.action === 'set-time-context-mode') {
                settingsStore.setSetting('timeContextMode', payload.timeContextMode)
              }
            }
          })
        }, [])

        const addCustomRule = R.useCallback(() => {
          const name = ruleName.trim()
          const text = ruleText.trim()
          if (!name || !text) return
          runAction({
            action: 'upsert-rule',
            rule: { name, target: ruleTarget, enabled: true, text },
          })
          setRuleName('')
          setRuleText('')
        }, [ruleName, ruleTarget, ruleText, runAction])

        if (loading && !data) {
          return h('div', { style: { fontSize: 13, opacity: 0.7, padding: '12px 2px' } }, t('context.loading'))
        }

        const sections = data?.sections ?? []
        const contexts = data?.contexts ?? []
        const customRules = data?.customRules ?? []
        const timeContextMode = data?.timeContextMode || (data?.removeTimeContext === true ? 'remove' : 'default')

        function renderEntryRow(item, kind, idx) {
          const key = `${kind}:${item.name}`
          const isExpanded = expandedKey === key
          return h(
            'div',
            { key },
            idx > 0 ? h(Divider) : null,
            h(SettingRow, {
              title: item.name,
              badge: h(Badge, { text: `≈${item.tokens} tok` }),
              description: item.preview ? `${item.preview.slice(0, 96)}${item.preview.length > 96 ? '…' : ''}` : t('context.empty'),
              control: h(
                'div',
                { style: { display: 'flex', alignItems: 'center', gap: 8 } },
                h(ActionButton, {
                  label: isExpanded ? t('context.collapse') : t('context.raw'),
                  onClick: () => setExpandedKey(isExpanded ? null : key),
                }),
                h(ToggleSwitch, {
                  checked: item.enabled !== false,
                  ariaLabel: item.name,
                  onChange: (next) => runAction({
                    action: kind === 'section' ? 'toggle-section' : 'toggle-context',
                    name: item.name,
                    enabled: next,
                  }),
                }),
              ),
            }),
            isExpanded
              ? h(
                'pre',
                {
                  style: {
                    margin: '0 16px 12px',
                    padding: 10,
                    borderRadius: 8,
                    fontSize: 11.5,
                    lineHeight: '17px',
                    maxHeight: 200,
                    overflow: 'auto',
                    whiteSpace: 'pre-wrap',
                    wordBreak: 'break-word',
                    backgroundColor: 'var(--ds-surface-muted, rgba(128, 128, 128, 0.08))',
                  },
                },
                item.text || t('context.empty'),
              )
              : null,
          )
        }

        return h(
          'div',
          { style: { display: 'flex', flexDirection: 'column', gap: 14 } },
          h(
            SettingCard,
            null,
            h(SettingRow, {
              title: t('general.timeCtx.title'),
              badge: h(Badge, { text: 'pre-step', tone: 'accent' }),
              description: t('context.timeCtx.desc'),
              control: h(SegmentedControl, {
                value: timeContextMode,
                options: [
                  { value: 'default', label: t('general.timeCtx.modeDefault') },
                  { value: 'compact', label: t('general.timeCtx.modeCompact') },
                  { value: 'remove', label: t('general.timeCtx.modeRemove') },
                ],
                onChange: (mode) => runAction({ action: 'set-time-context-mode', timeContextMode: mode }),
              }),
            }),
          ),
          h(
            'div',
            { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center' } },
            h('div', { style: { fontSize: 12.5, fontWeight: 600, opacity: 0.8 } }, t('context.runtimeHeading', { n: contexts.length })),
            h(ActionButton, { label: t('context.refresh'), onClick: load }),
          ),
          h(
            SettingCard,
            null,
            contexts.length > 0
              ? contexts.map((item, idx) => renderEntryRow(item, 'context', idx))
              : h(SettingRow, { title: t('context.noRuntime'), description: t('context.noRuntimeDesc') }),
          ),
          h('div', { style: { fontSize: 12.5, fontWeight: 600, opacity: 0.8 } }, t('context.systemHeading', { n: sections.length })),
          h(
            SettingCard,
            null,
            sections.length > 0
              ? sections.map((item, idx) => renderEntryRow(item, 'section', idx))
              : h(SettingRow, { title: t('context.noSystem'), description: t('context.noSystemDesc') }),
          ),
          h('div', { style: { fontSize: 12.5, fontWeight: 600, opacity: 0.8 } }, t('context.customHeading', { n: customRules.length })),
          h(
            SettingCard,
            null,
            customRules.map((rule, idx) => h(
              'div',
              { key: rule.id },
              idx > 0 ? h(Divider) : null,
              h(SettingRow, {
                title: rule.name,
                badge: h(Badge, { text: rule.target === 'system' ? 'System' : 'Runtime', tone: 'accent' }),
                description: rule.text.slice(0, 120),
                control: h(
                  'div',
                  { style: { display: 'flex', alignItems: 'center', gap: 8 } },
                  h(ActionButton, {
                    label: t('context.delete'),
                    tone: 'danger',
                    onClick: () => runAction({ action: 'delete-rule', id: rule.id }),
                  }),
                  h(ToggleSwitch, {
                    checked: rule.enabled !== false,
                    ariaLabel: rule.name,
                    onChange: (next) => runAction({ action: 'toggle-rule', id: rule.id, enabled: next }),
                  }),
                ),
              }),
            )),
            customRules.length > 0 ? h(Divider) : null,
            h(
              'div',
              { style: { display: 'flex', flexDirection: 'column', gap: 8, padding: '12px 16px' } },
              h(
                'div',
                { style: { display: 'flex', gap: 8, alignItems: 'center' } },
                h('input', {
                  type: 'text',
                  value: ruleName,
                  onChange: (e) => setRuleName(e.target.value),
                  placeholder: t('context.ruleNamePlaceholder'),
                  style: {
                    flex: 1,
                    padding: '6px 10px',
                    borderRadius: 7,
                    fontSize: 12.5,
                    color: 'var(--ds-text-primary, inherit)',
                    backgroundColor: 'var(--ds-surface-input, rgba(128, 128, 128, 0.08))',
                    border: '1px solid var(--ds-border-subtle, rgba(128, 128, 128, 0.22))',
                  },
                }),
                h(SegmentedControl, {
                  value: ruleTarget,
                  options: [
                    { value: 'runtime-context', label: 'Runtime' },
                    { value: 'system', label: 'System' },
                  ],
                  onChange: setRuleTarget,
                }),
              ),
              h('textarea', {
                value: ruleText,
                onChange: (e) => setRuleText(e.target.value),
                rows: 3,
                placeholder: t('context.ruleTextPlaceholder'),
                style: {
                  width: '100%',
                  boxSizing: 'border-box',
                  padding: '7px 10px',
                  borderRadius: 7,
                  fontSize: 12.5,
                  resize: 'vertical',
                  color: 'var(--ds-text-primary, inherit)',
                  backgroundColor: 'var(--ds-surface-input, rgba(128, 128, 128, 0.08))',
                  border: '1px solid var(--ds-border-subtle, rgba(128, 128, 128, 0.22))',
                },
              }),
              h(
                'div',
                { style: { display: 'flex', justifyContent: 'flex-end' } },
                h(ActionButton, {
                  label: t('context.addRule'),
                  tone: 'primary',
                  disabled: !ruleName.trim() || !ruleText.trim(),
                  onClick: addCustomRule,
                }),
              ),
            ),
          ),
        )
      }
    }

    // --- src/client/ui/tabs/InstructionsTab.js ---
    const INSTRUCTIONS_API_ROUTE = '/plugins/tweakeroo/instructions'

    // Render React text nodes only: instruction files cannot execute HTML or load images.
    function instructionPreview(R, text) {
      const h = R.createElement
      const lines = text.split(/\r?\n/)
      const nodes = []
      for (let i = 0; i < lines.length; i++) {
        const line = lines[i]
        const key = i
        if (/^\s*```/.test(line)) {
          const start = ++i
          while (i < lines.length && !/^\s*```/.test(lines[i])) i++
          nodes.push(h('pre', { key, style: { padding: 10, overflow: 'auto', borderRadius: 8, background: 'var(--ds-surface-muted,#8881)' } }, lines.slice(start, i).join('\n')))
          continue
        }
        const header = /^(#{1,6})\s+(.+)/.exec(line)
        const item = /^\s*[-*+]\s+(.+)/.exec(line)
        const style = header ? { fontSize: Math.max(14, 21 - 2 * header[1].length), fontWeight: 600, marginBlock: '10px 4px' } : { minHeight: line ? 0 : 9 }
        nodes.push(h('div', { key, style }, item ? '•  ' : null, renderInlineMarkdown(R, header?.[2] || item?.[1] || line)))
      }
      return nodes
    }

    function InstructionsTab({ ui, draft, R = React }) {
      const h = R.createElement
      const zh = t('demo.locale') !== 'en'
      const label = (cn, en) => zh ? cn : en
      const [scopes, setScopes] = R.useState([])
      const [target, setTarget] = R.useState(draft.current?.target || { scope: 'shared', name: 'AGENTS.md' })
      const [doc, setDoc] = R.useState(draft.current?.doc || null)
      const [text, setText] = R.useState(draft.current?.text || '')
      const [mode, setMode] = R.useState('edit')
      const [busy, setBusy] = R.useState(false)
      const [status, setStatus] = R.useState('')
      const [error, setError] = R.useState('')
      const generation = R.useRef(0)
      const active = scopes.find(s => s.id === target.scope)
      const bytes = new TextEncoder().encode(text).length
      const dirty = !!doc && text !== doc.text
      const row = { display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }
      const border = '1px solid var(--dsw-alias-border-l2, #8884)'
      const pane = { minWidth: 0, height: 'clamp(245px, 41vh, 520px)', boxSizing: 'border-box', border, borderRadius: 10, padding: 14, overflow: 'auto', fontSize: 13, lineHeight: 1.65, overflowWrap: 'anywhere', color: 'inherit' }
      const code = { ...pane, whiteSpace: 'pre-wrap', fontFamily: 'ui-monospace, Consolas, monospace', margin: 0, background: 'var(--ds-surface-muted,#8881)' }
      async function request(body) {
        const result = await localPluginRequest(INSTRUCTIONS_API_ROUTE, body, !zh)
        if (result.conflict) throw new Error(label('磁盘内容已变化，未覆盖。请复制草稿后重新载入。', 'File changed on disk. Copy your draft before reloading.'))
        if (!result.ok) throw new Error(result.error || label('操作失败', 'Request failed'))
        if ((body.action === 'read' && (typeof result.text !== 'string' || !(result.revision === null || typeof result.revision === 'string'))) ||
            (body.action === 'save' && typeof result.revision !== 'string')) throw new Error(label('指令文件响应无效', 'Invalid instruction file response'))
        return result
      }
      async function load(next, refresh = false) {
        if (dirty && !window.confirm(label('放弃未保存的修改？', 'Discard unsaved changes?'))) return
        draft.current = null
        const id = ++generation.current
        setBusy(true); setError(''); setStatus('')
        try {
          if (refresh) {
            const result = await request({ action: 'list' })
            if (id !== generation.current) return
            const allowed = Array.isArray(result.scopes) ? result.scopes.filter(s => ['shared', 'global'].includes(s?.id)) : []
            if (!allowed.length) throw new Error(label('指令文件不可用', 'No instruction files available'))
            setScopes(allowed)
            if (!allowed.some(scope => scope.id === next.scope)) next = { scope: allowed[0].id, name: 'AGENTS.md' }
          }
          setTarget(next); setDoc(null); setText('')
          const result = await request({ action: 'read', ...next })
          if (id !== generation.current) return
          setDoc(result); setText(result.text); setMode('edit')
        } catch (e) { if (id === generation.current) setError(e.message) }
        finally { if (id === generation.current) setBusy(false) }
      }
      R.useEffect(() => {
        if (draft.current) setScopes(draft.current.scopes)
        else void load(target, true)
        return () => { generation.current++ }
      }, [])
      async function save() {
        if (busy || !doc) return
        setBusy(true); setError(''); setStatus('')
        try {
          const result = await request({ action: 'save', ...target, text, revision: doc.revision })
          if (draft.current?.text === text && draft.current?.doc === doc) draft.current = null
          setDoc({ ...doc, text, revision: result.revision })
          setStatus(label('已保存', 'Saved'))
        } catch (e) { setError(e.message) }
        finally { setBusy(false) }
      }
      function cancel() {
        if (busy || !dirty) return
        draft.current = null
        setText(doc.text)
        setMode('edit')
        setError('')
        setStatus('')
      }
      const tabs = [
        { value: 'edit', label: label('编辑', 'Edit') },
        { value: 'preview', label: label('预览', 'Preview') },
      ]
      const group = { ...row, minWidth: 0, gap: 6 }
      return h('section', { 'aria-busy': busy, style: { display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 8, padding: '12px 16px 14px' } },
        h('div', { style: { ...row, justifyContent: 'space-between', gap: 6 } },
          h('div', { style: group },
            active && h(ui.SelectDropdown, {
              value: target.scope, disabled: busy || scopes.length < 2, ariaLabel: label('指令文件', 'File'), minWidth: 126, maxWidth: 144,
              options: scopes.map(s => ({ value: s.id, label: s.id === 'global' ? label('DSH 专用', 'DSH only') : label('共享 · .agents', 'Shared · .agents') })),
              onChange: scope => load({ scope, name: 'AGENTS.md' }),
            }),
            h(ui.ActionButton, { label: label('重新载入', 'Reload'), disabled: busy, onClick: () => load(target, true) }),
          ),
          doc && h('div', { style: group },
            h(ui.SegmentedControl, { options: tabs, value: mode, onChange: setMode }),
            h('div', { style: { ...group, flexWrap: 'nowrap' } },
              h(ui.ActionButton, { label: label('取消', 'Cancel'), disabled: busy || !dirty, onClick: cancel }),
              h(ui.ActionButton, { tone: 'primary', disabled: busy || !dirty || bytes > 262144, onClick: save,
                label: doc.revision === null ? label('创建并保存', 'Create & save') : label('保存', 'Save') }),
            ),
          ),
        ),
        active && h('div', { style: { fontSize: 12, overflowWrap: 'anywhere', color: 'var(--dsw-alias-label-secondary,inherit)' } }, `${active.root}${active.root.includes('\\') ? '\\' : '/'}AGENTS.md`),
        doc && h('div', { key: mode, 'data-tweakeroo-pane': '', style: { minWidth: 0 } },
          mode === 'preview' ? h('article', { style: pane }, instructionPreview(R, text)) :
            h('textarea', { value: text, readOnly: busy, spellCheck: false, 'aria-label': target.name,
              style: { ...code, display: 'block', resize: 'vertical', width: '100%' },
              onChange: event => {
                const value = event.target.value
                const next = doc.text.includes('\r\n') ? value.replace(/\r?\n/g, '\r\n') : value
                draft.current = next === doc.text ? null : { target, scopes, doc, text: next }
                setText(next)
                setStatus('')
              },
            }),
        ),
        doc && h('div', { style: { ...row, fontSize: 12, fontVariantNumeric: 'tabular-nums' } },
          h('span', null, `${bytes.toLocaleString()} B · ${Array.from(text).length.toLocaleString()} ${label('字符', 'characters')}`),
          h('span', { style: { marginLeft: 'auto', color: bytes > 65536 ? 'var(--dsw-alias-state-error-primary,#c55328)' : 'inherit' } },
            bytes > 262144 ? label('超过 256 KiB 保存上限', 'Exceeds 256 KiB file limit') : `${label('注入预算参考', 'Budget estimate')} ${(bytes / 1024).toFixed(1)} / 64 KiB`),
        ),
        error && h('div', { role: 'alert', style: { fontSize: 13, overflowWrap: 'anywhere', color: 'var(--dsw-alias-state-error-primary,#c55328)' } }, error),
        h('div', { role: 'status', style: { fontSize: 12 } }, busy ? label('处理中…', 'Working…') : dirty ? label('未保存', 'Unsaved') : status),
      )
    }

    // --- src/client/ui/tabs/StorageTab.js ---
    const STORAGE_TAB_ENDPOINT = '/plugins/tweakeroo/storage-inspector'
    const CATEGORY_COLORS = ['#4d6bfe', '#14b8a6', '#f59e0b', '#8b5cf6', '#ef4444', '#06b6d4', '#84cc16', '#64748b', '#d946ef']
    const STORAGE_CATEGORY_ORDER = ['sessions', 'attachments', 'cache', 'storage', 'logs', 'models', 'plugins', 'projectionCache', 'other', 'source', 'tests', 'build', 'dependencies', 'assets', 'metadata']

    const STORAGE_ICONS = {
      copy: 'M9 8h10a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2V10a2 2 0 0 1 2-2ZM16 5V4a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2',
      open: 'M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9l-6-6ZM14 3v6h6M9 17l6-6m-5 0h5v5',
      reveal: 'M3 18V6a2 2 0 0 1 2-2h5l2 3h6a2 2 0 0 1 2 2v1M3 18l2.5-7H22l-2.6 7.5A2 2 0 0 1 17.5 20H5a2 2 0 0 1-2-2Z',
      done: 'm4 12 5 5L20 6',
    }

    function StorageFileActions({ ctx, path, folder = false, home = false, R = React }) {
      const h = R.createElement
      const [notice, setNotice] = R.useState(null)
      const task = R.useRef(null)
      const timer = R.useRef(null)
      R.useEffect(() => () => { clearTimeout(timer.current); task.current?.abort() }, [])
      const act = async action => {
        if (task.current) return
        if (action === 'open' && /\.(exe|com|bat|cmd|msi|scr|ps1|vbs|js|jse|wsf|hta|lnk|url|sh|command|desktop|appimage|jar)$/i.test(path) &&
            !globalThis.confirm?.(`${t('storage.confirmOpen')}\n${path}`)) return
        clearTimeout(timer.current)
        const controller = new AbortController()
        task.current = controller
        setNotice({ action, pending: true })
        let error = ''
        let detail = ''
        try {
          let useDesktop = true
          if (home && action === 'folder') {
            const result = await localPluginRequest(STORAGE_TAB_ENDPOINT, { action: 'open-home' }, t('storage.folder') === 'Open folder', controller.signal)
            useDesktop = result.error === 'use_desktop'
            if (!useDesktop && !result.opened) {
              error = result.error === 'invalid_action' ? 'storage.restartHost'
                : result.error === 'home_unavailable' ? 'storage.homeUnavailable' : 'storage.folderError'
              detail = result.code || ''
            }
          }
          if (action === 'copy') await navigator.clipboard.writeText(path)
          else if (useDesktop) {
            const desktop = serviceOf(ctx, 'remote')?.desktopFiles
            if (!desktop?.open) error = 'storage.noDesktop'
            else {
              const result = await desktop.open(action === 'reveal' ? { path, action: 'reveal' } : { path }, controller.signal)
              if ((result?.opened ?? result?.ok) !== true) error = `storage.${action}Error`
            }
          }
        } catch (err) {
          error = `storage.${action}Error`
          if (home) detail = String(err?.code ?? err?.message ?? '').slice(0, 120)
        }
        if (controller.signal.aborted) return
        task.current = null
        setNotice({ action, error, detail })
        timer.current = setTimeout(() => setNotice(null), error ? 4000 : 1600)
      }
      const actions = folder ? ['folder'] : ['copy', 'open', 'reveal']
      return h('div', { className: folder ? 'twk-file-tools twk-folder-tools' : 'twk-file-tools', role: 'group', 'aria-label': path },
        ...actions.map(action => {
          const done = notice?.action === action && !notice.pending && !notice.error
          const label = t(`storage.${action}`)
          return h('button', { key: action, type: 'button', 'aria-label': label, title: done ? t(`storage.${action}Done`) : label,
            disabled: !!notice?.pending, onClick: () => act(action), 'data-done': done || undefined,
          }, h('svg', { width: 16, height: 16, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.7, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true },
            h('path', { d: STORAGE_ICONS[done ? 'done' : folder ? 'reveal' : action] })))
        }),
        h('span', { role: 'status', className: notice?.error ? 'twk-file-error' : 'twk-file-live' },
          notice && !notice.pending ? t(notice.error || `storage.${notice.action}Done`) + (notice.detail ? ` · ${notice.detail}` : '') : ''),
      )
    }

    function StorageTab({ ui, ctx, R = React }) {
      const h = R.createElement
      useLocaleRevision(R)
      const english = t('demo.locale') === 'en'
      const words = english
        ? { title: 'Storage inspector', scan: 'Scan', cancel: 'Cancel', scanning: 'Scanning…', error: 'Scan failed', busy: 'A scan is already running', dsh: 'DSH_HOME', workspace: 'Workspace', sessions: 'Session details', logs: 'Logs', projections: 'Projections', files: 'Files', dirs: 'Directories', skipped: 'Skipped', total: 'Total', details: 'Details', categories: { sessions: 'Sessions', attachments: 'Attachments', cache: 'Cache', storage: 'Storage', logs: 'Logs', models: 'Models', plugins: 'Plugins', projectionCache: 'Projection cache', other: 'Other', source: 'Code', tests: 'Tests', build: 'Build', dependencies: 'Dependencies', assets: 'Assets', metadata: 'Metadata' } }
        : { title: '存储分析', scan: '扫描', cancel: '取消', scanning: '扫描中…', error: '扫描失败', busy: '已有扫描正在进行', dsh: 'DSH_HOME', workspace: '工作区', sessions: '会话明细', logs: '日志', projections: '投影缓存', files: '文件', dirs: '目录', skipped: '跳过', total: '总计', details: '明细', categories: { sessions: '会话', attachments: '附件', cache: '缓存', storage: '存储', logs: '日志', models: '模型', plugins: '插件', projectionCache: '投影缓存', other: '其他', source: '代码', tests: '测试', build: '构建', dependencies: '依赖', assets: '资源', metadata: '元数据' } }
      const { SelectDropdown, ActionButton } = ui
      const [result, setResult] = R.useState(null)
      const [workspaceId, setWorkspaceId] = R.useState('')
      const [busy, setBusy] = R.useState(false)
      const [progress, setProgress] = R.useState(null)
      const [cancelled, setCancelled] = R.useState(false)
      const [error, setError] = R.useState('')
      const [workspaceOptions, setWorkspaceOptions] = R.useState([])
      const listingRef = R.useRef(null)
      const controllerRef = R.useRef(null)
      R.useEffect(() => {
        const controller = new AbortController()
        listingRef.current = controller
        localPluginRequest(STORAGE_TAB_ENDPOINT, { action: 'list' }, english, controller.signal).then(payload => {
          if (controller.signal.aborted) return
          if (payload.ok) {
            setWorkspaceOptions(payload.workspaceOptions || [])
            if (payload.lastScan?.dshHome) {
              setResult(payload.lastScan)
              if (!controllerRef.current && payload.workspaceOptions?.some(w => w.id === payload.lastScan.workspace?.id)) setWorkspaceId(payload.lastScan.workspace.id)
            }
          } else if (!controllerRef.current) setError(words.error)
        }).catch(err => { if (!controller.signal.aborted && !controllerRef.current) setError(err.message || words.error) })
        return () => { controller.abort(); controllerRef.current?.abort(); controllerRef.current = null }
      }, [])
      const run = async (action) => {
        if (action === 'cancel') { controllerRef.current?.abort(); return }
        if (busy || controllerRef.current) return
        const controller = new AbortController()
        controllerRef.current = controller
        setBusy(true); setError(''); setProgress(null); setCancelled(false)
        try {
          const payload = await localPluginRequest(STORAGE_TAB_ENDPOINT, { action: 'scan', streamFormat: 'ndjson', ...(workspaceId ? { workspaceId } : {}) }, english, controller.signal, snapshot => {
            if (controllerRef.current === controller && !controller.signal.aborted) setProgress(snapshot)
          })
          controller.signal.throwIfAborted()
          if (!payload.ok) {
            const messages = { scan_in_progress: words.busy, home_unavailable: t('storage.homeUnavailable'), workspace_unavailable: t('storage.workspaceUnavailable'), workspace_not_registered: t('storage.workspaceUnavailable') }
            throw new Error(messages[payload.error] || words.error)
          }
          if (payload.workspaceOptions) {
            listingRef.current?.abort()
            setWorkspaceOptions(payload.workspaceOptions)
          }
          setResult(payload)
        } catch (err) {
          if (controllerRef.current !== controller) return
          if (controller.signal.aborted) setCancelled(true)
          else setError(err?.message || words.error)
        } finally {
          if (controllerRef.current === controller) { controllerRef.current = null; setBusy(false); setProgress(null) }
        }
      }
      const format = (n) => {
        const value = Number(n || 0)
        if (value < 1024) return `${value} B`
        const units = ['KiB', 'MiB', 'GiB', 'TiB']; let amount = value; let index = -1
        do { amount /= 1024; index++ } while (amount >= 1024 && index < units.length - 1)
        return `${amount.toFixed(amount < 10 ? 1 : 0)} ${units[index]}`
      }
      const section = (label, data, home = false) => {
        // Anchor colours and positions to categories, not their changing size rank.
        const entries = STORAGE_CATEGORY_ORDER.filter(key => data.totals?.[key] > 0).map(key => [key, data.totals[key]])
        const total = Number(data.totalBytes ?? entries.reduce((sum, [, bytes]) => sum + bytes, 0))
        const colors = Object.fromEntries(entries.map(([key]) => [key, CATEGORY_COLORS[STORAGE_CATEGORY_ORDER.indexOf(key) % CATEGORY_COLORS.length]]))
        const percent = bytes => !total || !bytes ? '0.0%' : bytes / total < .001 ? '<0.1%' : `${(bytes / total * 100).toFixed(1)}%`
        const reasons = Object.entries(data.reasons || {}).filter(([, count]) => count > 0)
        const reasonLabel = ([key, count]) => key === 'limit' ? t('storage.skip.limit') : `${t(`storage.skip.${key}`)} ${count.toLocaleString()}`
        const intentional = ([key]) => key === 'links' || key === 'special'
        const normal = reasons.filter(intentional).map(reasonLabel)
        const issues = reasons.filter(pair => !intentional(pair)).map(reasonLabel)
        const chart = entries.map(([key, bytes]) => {
          const width = total ? Math.max(0, bytes / total * 100) : 0
          return h('span', { key, className: 'twk-scan-part', title: `${words.categories[key] || key}: ${percent(bytes)}`, style: { display: 'block', width: `${width}%`, height: '100%', background: colors[key] } })
        })
        const colorLabel = (key) => h('span', { style: { display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 11.5, minWidth: 0 } }, h('i', { 'aria-hidden': 'true', style: { width: 9, height: 9, borderRadius: 3, background: colors[key], flexShrink: 0 } }), h('span', { style: { overflowWrap: 'anywhere' } }, words.categories[key] || key))
        const sizes = entries.map(([key, bytes]) => h('div', { key, style: { display: 'grid', gridTemplateColumns: 'minmax(0,1fr) auto', gap: 8, alignItems: 'center', padding: '4px 0', borderTop: '1px solid var(--ds-border-subtle, rgba(128,128,128,.12))', fontSize: 11.5 } }, colorLabel(key), h('span', { style: { textAlign: 'right', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' } }, `${format(bytes)} · ${percent(bytes)}`)))
        return h('section', { style: { border: '1px solid var(--ds-border-subtle, rgba(128,128,128,.2))', borderRadius: 10, padding: 14, background: 'var(--ds-surface-muted, rgba(128,128,128,.05))', minWidth: 0 } },
          h('div', { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 10, flexWrap: 'wrap' } },
            h('div', { style: { display: 'flex', alignItems: 'center', gap: 4, minWidth: 0 } },
              h('h3', { style: { fontSize: 14, margin: 0, overflowWrap: 'anywhere' } }, label),
              data.fullPath ? h(StorageFileActions, { key: data.fullPath, ctx, path: data.fullPath, folder: true, home }) : null),
            h('strong', { style: { fontSize: 12, whiteSpace: 'nowrap' } }, `${words.total}: ${format(total)}`)),
          h('div', { role: 'img', 'aria-label': `${label}: ${format(total)}`, style: { display: 'flex', height: 12, width: '100%', overflow: 'hidden', borderRadius: 6, background: 'var(--ds-border-subtle, rgba(128,128,128,.18))' } }, ...chart),
          h('div', { style: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%,190px),1fr))', columnGap: 16, marginTop: 10 } }, ...sizes),
          h('div', { style: { display: 'flex', gap: '4px 14px', flexWrap: 'wrap', fontSize: 11.5, opacity: .8, marginTop: 10 } }, h('span', null, `${data.files.toLocaleString()} ${words.files}`), h('span', null, `${data.directories.toLocaleString()} ${words.dirs}`), normal.length || !reasons.length ? h('span', null, `${words.skipped}: ${normal.join(' · ') || data.skipped || 0}`) : null),
          data.incomplete ? h('div', { role: 'status', style: { fontSize: 12, marginTop: 6, color: 'var(--ds-color-warning, #a65b00)' } }, [t('storage.partial'), ...issues].join(' · ')) : null,
          (data.largest?.length || data.sessions?.length) ? h('details', { style: { marginTop: 12 } }, h('summary', { style: { cursor: 'pointer', fontSize: 12, fontWeight: 600, padding: '5px 0' } }, words.details),
            data.largest?.length ? h('div', { className: 'twk-file-list' }, ...data.largest.slice(0, 20).map(item =>
              h('div', { key: item.fullPath || item.path, className: 'twk-file-row' },
                h('bdi', { title: item.fullPath || item.path }, item.path),
                h('span', { style: { whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' } }, format(item.bytes)),
                item.fullPath ? h(StorageFileActions, { ctx, path: item.fullPath }) : null,
              ))) : null,
            data.sessions?.length ? h('div', { style: { marginTop: 12 } }, h('div', { style: { fontSize: 12, fontWeight: 600, marginBottom: 6 } }, words.sessions), ...data.sessions.map((item) => h('div', { key: item.id, style: { display: 'grid', gridTemplateColumns: 'minmax(0,1fr) auto', gap: 8, padding: '6px 0', borderTop: '1px solid var(--ds-border-subtle, rgba(128,128,128,.12))', fontSize: 11.5 } }, h('span', { style: { overflowWrap: 'anywhere', minWidth: 0 } }, item.id), h('span', { style: { whiteSpace: 'nowrap', textAlign: 'right' } }, `${words.logs} ${format(item.logBytes)} · ${words.projections} ${format(item.projectionBytes)}`)))) : null,
          ) : null,
        )
      }
      const stage = progress?.phase === 2 ? workspaceOptions.find(w => w.id === workspaceId)?.name || words.workspace : words.dsh
      const display = busy ? progress : result
      return h('div', { className: 'storage-tab-in', style: { display: 'flex', flexDirection: 'column', gap: 14, minWidth: 0 } },
        h('style', null, `
          @keyframes storage-tab-in{from{opacity:0;transform:translateY(4px)}to{opacity:1;transform:translateY(0)}}
          @keyframes twk-scan{from{transform:translateX(-100%)}to{transform:translateX(300%)}}
          .storage-tab-in{animation:storage-tab-in 180ms ease-out}
          .twk-scan-track{height:5px;border-radius:5px;overflow:hidden;background:var(--dsw-alias-border-l2,#8883);margin-bottom:8px}
          .twk-scan-track::before{content:'';display:block;width:34%;height:100%;border-radius:inherit;background:var(--ds-accent-primary,#4d6bfe);animation:twk-scan 1.35s ease-in-out infinite}
          .twk-scan-part{transition:width 150ms ease-out}
          .twk-file-list{container-type:inline-size;margin-top:8px}
          .twk-file-row{display:grid;grid-template-columns:minmax(0,1fr) auto auto;align-items:center;gap:3px 10px;padding:4px 0;font-size:12px;border-top:1px solid var(--ds-border-subtle,#8882)}
          .twk-file-row bdi{overflow-wrap:anywhere;min-width:0;white-space:pre-wrap}
          .twk-file-tools{display:grid;grid-template-columns:repeat(3,30px);gap:2px;position:relative}
          .twk-file-tools.twk-folder-tools{display:flex;align-items:center;min-width:30px;flex-wrap:wrap}
          .twk-folder-tools button{aspect-ratio:1}
          .twk-file-tools button{display:grid;place-items:center;border:none;border-radius:7px;padding:0;height:30px;cursor:pointer;background:transparent;color:var(--dsw-alias-label-secondary,inherit);transition:color 140ms,background-color 140ms}
          .twk-file-tools button:hover,.twk-file-tools button:focus-visible{background:var(--dsw-alias-interactive-bg-hover,#8882);color:var(--dsw-alias-label-primary,inherit)}
          .twk-file-tools button:focus-visible{outline:2px solid var(--dsw-focus-ring-color,#5686fe);outline-offset:-2px}
          .twk-file-tools button:disabled{opacity:.55;cursor:wait}
          .twk-file-tools button[data-done]{color:var(--ds-accent-primary,#4d6bfe)}
          .twk-file-live{position:absolute;clip-path:inset(50%);width:1px;height:1px;overflow:hidden}
          .twk-file-error{grid-column:1/-1;overflow-wrap:anywhere;color:var(--ds-color-danger,#c33);font-size:11.5px}
          @container(max-width:360px){.twk-file-row{grid-template-columns:1fr auto}.twk-file-row bdi{grid-column:1/-1}}
          @media(pointer:coarse){.twk-file-tools{grid-template-columns:repeat(3,44px)}.twk-file-tools button{height:44px}}
          @media(prefers-reduced-motion:reduce){.storage-tab-in,.twk-scan-track::before{animation:none}.twk-file-tools button,.twk-scan-part{transition:none}.twk-scan-track::before{width:100%;opacity:.55}}
        `),
        h('div', { style: { display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' } },
          h('h2', { style: { fontSize: 16, margin: 0, flex: '1 1 100%' } }, words.title),
          h(SelectDropdown, { value: workspaceId, disabled: busy, options: [{ value: '', label: words.dsh }, ...workspaceOptions.map((item) => ({ value: item.id, label: item.name }))], ariaLabel: words.workspace, minWidth: 180, maxWidth: '100%', onChange: id => { setWorkspaceId(id); setError(''); setCancelled(false) } }),
          ActionButton ? h(ActionButton, { label: busy ? words.cancel : words.scan, disabled: false, tone: busy ? 'danger' : 'primary', onClick: () => run(busy ? 'cancel' : 'scan') }) : h('button', { type: 'button', onClick: () => run(busy ? 'cancel' : 'scan') }, busy ? words.cancel : words.scan),
          busy || cancelled ? h('span', { role: 'status', style: { fontSize: 12 } }, busy ? words.scanning : t('storage.cancelled')) : null,
        ),
        busy ? h('div', { style: { fontSize: 12, minWidth: 0, fontVariantNumeric: 'tabular-nums' } },
          h('div', { className: 'twk-scan-track', role: 'progressbar', 'aria-label': words.scanning, 'aria-valuetext': progress ? `${stage} · ${progress.files} ${words.files} · ${format(progress.totalBytes)}` : words.scanning }),
          progress ? h('div', { style: { display: 'flex', alignItems: 'baseline', gap: '4px 12px', flexWrap: 'wrap' } },
            h('strong', { style: { overflowWrap: 'anywhere' } }, `${progress.phases > 1 ? `${progress.phase}/${progress.phases} · ` : ''}${stage}`),
            h('span', null, `${progress.phases > 1 ? `${t('storage.cumulative')} ` : ''}${progress.files.toLocaleString()} ${words.files}`),
            h('span', null, `${progress.directories.toLocaleString()} ${words.dirs}`),
            h('span', null, format(progress.totalBytes)),
          ) : null,
          progress?.directory ? h('div', { title: progress.directory, style: { whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', marginTop: 5, color: 'var(--dsw-alias-label-secondary,inherit)' } }, progress.directory) : null,
        ) : null,
        error ? h('div', { role: 'alert', style: { color: 'var(--ds-color-danger, #c33)', fontSize: 12 } }, error) : null,
        !busy && result?.scannedAt ? h('div', { style: { fontSize: 12, color: 'var(--dsw-alias-label-secondary,inherit)' } }, `${t('storage.lastScan')} · ${new Date(result.scannedAt).toLocaleString(english ? 'en' : 'zh-CN')}`) : null,
        !busy && result?.saved === false ? h('div', { role: 'alert', style: { fontSize: 12, color: 'var(--ds-color-warning, #a65b00)' } }, t('storage.unsaved')) : null,
        display?.dshHome ? section(words.dsh, display.dshHome, true) : null,
        display?.workspace ? section(`${words.workspace} · ${display.workspace.name || stage}`, display.workspace) : null,
      )
    }

    // --- src/client/ui/tabs/about/markdown.js ---
    // Markdown parser, inline renderer, styles & SVG icons for About DSH tab.

    const ABOUT_DSH_API = '/plugins/tweakeroo/about-dsh'
    const ABOUT_STYLE_ID = 'dsh-tweakeroo-about-dsh-style'

    function ensureAboutStyles() {
      if (typeof document === 'undefined' || !document.head) return
      if (document.getElementById(ABOUT_STYLE_ID)) return
      const style = document.createElement('style')
      style.id = ABOUT_STYLE_ID
      style.textContent = [
        '@keyframes dsh-tk-about-spin { to { transform: rotate(360deg); } }',
        '@keyframes dsh-tk-about-shimmer { 0% { background-position: 200% 0; } 100% { background-position: -200% 0; } }',
        '@keyframes dsh-tk-about-modal-in { from { opacity: 0; transform: translateY(8px) scale(0.97); } to { opacity: 1; transform: translateY(0) scale(1); } }',
        '.dsh-tk-about-spin { animation: dsh-tk-about-spin 0.8s linear infinite; }',
        '.dsh-tk-about-shimmer {',
        '  border-radius: 6px;',
        '  background: linear-gradient(90deg, rgba(128,128,128,0.08) 25%, rgba(128,128,128,0.16) 50%, rgba(128,128,128,0.08) 75%);',
        '  background-size: 200% 100%;',
        '  animation: dsh-tk-about-shimmer 1.3s ease-in-out infinite;',
        '}',
        '.dsh-tk-about-release-head { transition: background-color 130ms ease; }',
        '.dsh-tk-about-release-head:hover { background-color: var(--dsw-alias-interactive-bg-hover, rgba(128,128,128,0.06)) !important; }',
        '.dsh-tk-about-ver-row { transition: background-color 120ms ease, border-color 120ms ease; }',
        '.dsh-tk-about-ver-row:hover { background-color: var(--dsw-alias-interactive-bg-hover, rgba(128,128,128,0.08)) !important; }',
        '.dsh-tk-about-link { transition: opacity 120ms ease; text-decoration: none; }',
        '.dsh-tk-about-link:hover { opacity: 0.78; text-decoration: underline; }',
      ].join('\n')
      document.head.appendChild(style)
    }

    function extractLocalizedReleaseBody(rawBody, isEn = false) {
      if (typeof rawBody !== 'string' || !rawBody.trim()) return ''
      let text = rawBody.replace(/\r\n/g, '\n').trim()
      // Strip bilingual anchor navigation header like "[中文](#cn-...) | [English](#en-...)"
      text = text.replace(/^\s*\[[^\]]*中文[^\]]*\]\(#[^)]+\)\s*\|\s*\[[^\]]*English[^\]]*\]\(#[^)]+\)\s*\n+/i, '')

      const enAnchorMatch = text.match(/\n(?:---\s*\n+)?<h[23]\s+id=["']en-[^"']*["'][^>]*>/i)
      if (enAnchorMatch && typeof enAnchorMatch.index === 'number') {
        const splitIdx = enAnchorMatch.index
        if (isEn) {
          text = text.slice(splitIdx).replace(/^\s*---\s*\n+/, '').trim()
        } else {
          text = text.slice(0, splitIdx).replace(/\n+---\s*$/, '').trim()
        }
      }
      return text
    }

    function parseReleaseMarkdown(rawText) {
      if (typeof rawText !== 'string' || !rawText.trim()) return []
      const lines = rawText.replace(/\r\n/g, '\n').split('\n')
      const blocks = []
      let currentList = null

      const flushList = () => {
        if (currentList && currentList.items.length > 0) {
          blocks.push(currentList)
        }
        currentList = null
      }

      for (const rawLine of lines) {
        const line = rawLine.trim()
        if (!line || line === '---' || line === '***') {
          flushList()
          continue
        }
        // HTML headings like <h3 id="cn-v0.3.0-rc.1">新增功能</h3>
        const htmlHeading = line.match(/^<h([2-4])(?:\s+[^>]*)?>([\s\S]*?)<\/h\1>$/i)
        if (htmlHeading) {
          flushList()
          const title = htmlHeading[2].replace(/<[^>]+>/g, '').trim()
          if (title) blocks.push({ type: 'heading', text: title })
          continue
        }
        // Markdown headings
        const mdHeading = line.match(/^#{2,4}\s+(.+)$/)
        if (mdHeading) {
          flushList()
          blocks.push({ type: 'heading', text: mdHeading[1].trim() })
          continue
        }
        // Bullet list items
        const bullet = line.match(/^[-*•]\s+(.+)$/)
        if (bullet) {
          if (!currentList) currentList = { type: 'list', items: [] }
          currentList.items.push(bullet[1].trim())
          continue
        }
        // Plain paragraph (skip raw HTML tags or GitHub full changelog footer if noisy)
        flushList()
        const cleaned = line.replace(/<[^>]+>/g, '').trim()
        if (cleaned) blocks.push({ type: 'paragraph', text: cleaned })
      }
      flushList()
      return blocks
    }

    function renderInlineMarkdown(R, text) {
      const h = R.createElement
      if (!text) return null
      // Separate trailing GitHub @author attributions like " @user1, @user2" for subtle styling.
      let mainText = text
      let authors = ''
      const authorMatch = text.match(/\s+((?:@[A-Za-z0-9_-]+(?:,\s*)?)+)$/)
      if (authorMatch && authorMatch[1]) {
        mainText = text.slice(0, authorMatch.index).trimEnd()
        authors = authorMatch[1].trim()
      }

      const tokens = []
      const tokenRe = /(`[^`]+`|\*\*[^*]+\*\*|\[[^\]]+\]\(https?:\/\/[^)\s]+\))/g
      let lastIdx = 0
      let match
      let keyIdx = 0

      while ((match = tokenRe.exec(mainText)) !== null) {
        if (match.index > lastIdx) {
          tokens.push(mainText.slice(lastIdx, match.index))
        }
        const raw = match[0]
        if (raw.startsWith('`') && raw.endsWith('`')) {
          tokens.push(
            h(
              'code',
              {
                key: `c-${keyIdx++}`,
                style: {
                  fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
                  fontSize: '0.9em',
                  padding: '1px 5px',
                  margin: '0 1px',
                  borderRadius: 5,
                  backgroundColor: 'var(--dsw-alias-interactive-bg-hover, rgba(128,128,128,0.12))',
                  border: '1px solid var(--dsw-alias-border-l1, rgba(128,128,128,0.14))',
                  color: 'var(--dsw-alias-label-primary, inherit)',
                },
              },
              raw.slice(1, -1),
            ),
          )
        } else if (raw.startsWith('**') && raw.endsWith('**')) {
          tokens.push(
            h('strong', { key: `b-${keyIdx++}`, style: { fontWeight: 600 } }, raw.slice(2, -2)),
          )
        } else if (raw.startsWith('[')) {
          const lm = raw.match(/^\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)$/)
          if (lm) {
            tokens.push(
              h(
                'a',
                {
                  key: `a-${keyIdx++}`,
                  href: lm[2],
                  target: '_blank',
                  rel: 'noopener noreferrer',
                  className: 'dsh-tk-about-link',
                  style: { color: 'var(--dsw-alias-state-business-primary, #2563eb)' },
                },
                lm[1],
              ),
            )
          } else {
            tokens.push(raw)
          }
        }
        lastIdx = tokenRe.lastIndex
      }
      if (lastIdx < mainText.length) {
        tokens.push(mainText.slice(lastIdx))
      }
      if (authors) {
        tokens.push(
          h(
            'span',
            {
              key: 'authors',
              style: {
                marginLeft: 6,
                fontSize: 11,
                color: 'var(--dsw-alias-label-tertiary, rgba(128,128,128,0.75))',
              },
            },
            authors,
          ),
        )
      }
      return tokens
    }

    // Official DeepSeek whale emblem path (same path as DSH favicon / YannZhou/dsh-about MIT).
    const DEEPSEEK_LOGO_PATH =
      'M48.8354 10.0479C48.3232 9.79199 48.1025 10.2798 47.8032 10.5278C47.7007 10.6079 47.6143 10.7119 47.5273 10.8076C46.7793 11.624 45.9048 12.1597 44.7622 12.0957C43.0923 12 41.666 12.5356 40.4058 13.8398C40.1377 12.2319 39.2476 11.272 37.8926 10.6558C37.1836 10.3359 36.4668 10.0156 35.9702 9.31982C35.6235 8.82373 35.5293 8.27197 35.356 7.72754C35.2456 7.3999 35.1353 7.06396 34.7651 7.00781C34.3633 6.94385 34.2056 7.2876 34.0479 7.57568C33.418 8.75195 33.1733 10.0479 33.1973 11.3599C33.2524 14.312 34.4736 16.6641 36.8999 18.3359C37.1758 18.5278 37.2466 18.7197 37.1597 19C36.9946 19.5757 36.7974 20.1357 36.624 20.7119C36.5137 21.0801 36.3486 21.1597 35.9624 21C34.6309 20.4321 33.481 19.5918 32.4644 18.5757C30.7393 16.8721 29.1792 14.9917 27.2334 13.52C26.7764 13.1758 26.3193 12.856 25.8467 12.5518C23.8618 10.584 26.1069 8.96777 26.627 8.77588C27.1704 8.57568 26.8159 7.8877 25.0591 7.896C23.3022 7.90381 21.6953 8.50391 19.647 9.30371C19.3477 9.42383 19.0322 9.51172 18.7095 9.58398C16.8501 9.22363 14.9199 9.14355 12.9033 9.37598C9.10596 9.80762 6.07275 11.6396 3.84326 14.7681C1.16455 18.5278 0.53418 22.7998 1.30664 27.2559C2.11768 31.9521 4.46582 35.8398 8.07373 38.8799C11.8159 42.0322 16.1255 43.5762 21.041 43.2803C24.0269 43.104 27.3516 42.6963 31.1016 39.4561C32.0469 39.936 33.0396 40.1279 34.686 40.272C35.9546 40.3921 37.1758 40.208 38.1211 40.0078C39.6021 39.688 39.4995 38.2881 38.9639 38.0322C34.623 35.9678 35.5762 36.8081 34.71 36.1279C36.9155 33.4639 40.2402 30.6958 41.54 21.728C41.6426 21.0161 41.5557 20.5679 41.54 19.9917C41.5322 19.6396 41.6108 19.5039 42.0049 19.4639C43.0923 19.3359 44.1479 19.0317 45.1167 18.4878C47.9292 16.9199 49.064 14.3438 49.3315 11.2559C49.3711 10.7837 49.3237 10.2959 48.8354 10.0479ZM24.3262 37.8398C20.1196 34.4639 18.0791 33.3521 17.2358 33.3999C16.4482 33.4482 16.5898 34.3682 16.7632 34.9678C16.9443 35.5601 17.1812 35.9683 17.5117 36.4878C17.7402 36.832 17.8979 37.3442 17.2832 37.728C15.9282 38.584 13.5728 37.4399 13.4624 37.3838C10.7207 35.7358 8.42822 33.5601 6.81348 30.584C5.25342 27.7197 4.34766 24.6479 4.19775 21.3677C4.1582 20.5757 4.38672 20.2959 5.15869 20.1519C6.17529 19.96 7.22314 19.9199 8.23926 20.0718C12.5327 20.7119 16.1885 22.6719 19.2529 25.7759C21.002 27.5439 22.3252 29.6558 23.6885 31.7202C25.1377 33.9121 26.6978 36 28.6831 37.7119C29.3843 38.312 29.9434 38.7681 30.479 39.104C28.8643 39.2881 26.1699 39.3281 24.3262 37.8398ZM26.3433 24.6001C26.3433 24.248 26.6191 23.9678 26.9658 23.9678C27.0444 23.9678 27.1152 23.9839 27.1782 24.0078C27.2651 24.04 27.3438 24.0879 27.4067 24.1602C27.5171 24.272 27.5801 24.4321 27.5801 24.6001C27.5801 24.9521 27.3042 25.2319 26.9575 25.2319C26.6108 25.2319 26.3433 24.9521 26.3433 24.6001ZM32.6064 27.8799C32.2046 28.0479 31.8027 28.1919 31.4165 28.208C30.8179 28.2397 30.1641 27.9922 29.8096 27.688C29.2583 27.2158 28.8643 26.9521 28.6987 26.1279C28.6279 25.7759 28.6675 25.2319 28.7305 24.9199C28.8721 24.248 28.7144 23.8159 28.2495 23.4238C27.8716 23.104 27.3911 23.0161 26.8633 23.0161C26.666 23.0161 26.4849 22.9277 26.3511 22.856C26.1304 22.7441 25.9492 22.4639 26.1226 22.1201C26.1777 22.0078 26.4458 21.7358 26.5088 21.688C27.2256 21.272 28.0527 21.4077 28.8169 21.7197C29.5259 22.0161 30.0615 22.5601 30.834 23.3281C31.6216 24.2559 31.7632 24.5117 32.2124 25.208C32.5669 25.752 32.8901 26.312 33.1104 26.9521C33.2446 27.3521 33.0713 27.6802 32.6064 27.8799Z'

    function DeepSeekWhaleLogo(R) {
      const h = R.createElement
      return h(
        'svg',
        {
          width: 28,
          height: 28,
          viewBox: '0 0 50 50',
          fill: 'none',
          'aria-hidden': 'true',
          style: { display: 'block' },
        },
        h('path', { d: DEEPSEEK_LOGO_PATH, fill: 'currentColor' }),
      )
    }

    /**
     * Fetch recent DSH releases directly from the GitHub API when the Host route fails.
     */
    async function fetchReleasesDirectFallback() {
      if (typeof fetch !== 'function') return []
      try {
        const res = await fetch('https://api.github.com/repos/deepseek-ai/deepseek-harness/releases?per_page=10', {
          headers: { Accept: 'application/vnd.github+json' },
        })
        if (!res || !res.ok) return []
        const arr = await res.json()
        if (!Array.isArray(arr)) return []
        return arr
          .filter((r) => r && r.draft !== true && typeof r.tag_name === 'string')
          .slice(0, 10)
          .map((r) => {
            const rawVer = (r.name || r.tag_name || '').trim().replace(/^dsh-/i, '')
            const version = /^\d+\.\d+\.\d+/.test(rawVer) ? `v${rawVer}` : rawVer
            const kind = /-alpha/i.test(version) ? 'alpha' : (/-beta/i.test(version) ? 'beta' : (/-/.test(version) ? 'rc' : 'stable'))
            return {
              tag: r.tag_name,
              version,
              prerelease: r.prerelease === true || kind !== 'stable',
              prereleaseKind: kind,
              date: typeof r.published_at === 'string' ? r.published_at.slice(0, 10) : '',
              url: r.html_url || `https://github.com/deepseek-ai/deepseek-harness/releases/tag/${encodeURIComponent(r.tag_name)}`,
              body: typeof r.body === 'string' ? r.body : '',
            }
          })
      } catch {
        return []
      }
    }

    function RefreshIcon(R, spinning) {
      const h = R.createElement
      return h(
        'svg',
        {
          width: 13,
          height: 13,
          viewBox: '0 0 16 16',
          fill: 'none',
          'aria-hidden': 'true',
          className: spinning ? 'dsh-tk-about-spin' : undefined,
          style: { display: 'block', flexShrink: 0 },
        },
        h('path', {
          d: 'M13.5 8a5.5 5.5 0 1 1-1.45-3.72M13.5 2.5v2.75H10.75',
          stroke: 'currentColor',
          strokeWidth: 1.5,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
        }),
      )
    }

    function ExternalArrowIcon(R) {
      const h = R.createElement
      return h(
        'svg',
        {
          width: 14,
          height: 14,
          viewBox: '0 0 16 16',
          fill: 'currentColor',
          'aria-hidden': 'true',
          style: { display: 'block', flexShrink: 0 },
        },
        h('path', {
          fillRule: 'evenodd',
          clipRule: 'evenodd',
          d: 'M8 0.2a8 8 0 0 0-2.53 15.59c0.4 0.07 0.55-0.17 0.55-0.38 0-0.19-0.01-0.82-0.01-1.49-2.01 0.37-2.53-0.49-2.69-0.94-0.09-0.23-0.48-0.94-0.82-1.13-0.28-0.15-0.68-0.52-0.01-0.53 0.63-0.01 1.08 0.58 1.23 0.82 0.72 1.21 1.87 0.87 2.33 0.66 0.07-0.52 0.28-0.87 0.51-1.07-1.78-0.2-3.64-0.89-3.64-3.95 0-0.87 0.31-1.59 0.82-2.15-0.08-0.2-0.36-1.02 0.08-2.12 0 0 0.67-0.21 2.2 0.82a7.42 7.42 0 0 1 4 0c1.53-1.04 2.2-0.82 2.2-0.82 0.44 1.1 0.16 1.92 0.08 2.12 0.51 0.56 0.82 1.27 0.82 2.15 0 3.07-1.87 3.75-3.65 3.95 0.29 0.25 0.54 0.73 0.54 1.48 0 1.07-0.01 1.93-0.01 2.2 0 0.21 0.15 0.46 0.55 0.38A8.01 8.01 0 0 0 8 0.2z',
        }),
      )
    }

    function headingDotColor(title) {
      const s = String(title || '').toLowerCase()
      if (s.includes('新增') || s.includes('feature') || s.includes('new')) return '#10b981'
      if (s.includes('修复') || s.includes('fix') || s.includes('bug')) return '#f59e0b'
      if (s.includes('优化') || s.includes('improv') || s.includes('enhanc') || s.includes('体验')) return '#4d6bfe'
      return '#8b5cf6'
    }

    // --- src/client/ui/tabs/about/UpdateModal.js ---
    // Interactive Update Check & version picker modal for About DSH tab.


    function renderAboutUpdateModal(R, props) {
      const h = R.createElement
      const {
        modalOpen,
        setModalOpen,
        info,
        releases,
        selectedVer,
        setSelectedVer,
        selectedRelease,
        currentVersion,
        pillBadge,
        renderPrereleaseBadge,
        copiedCmd,
        handleCopyCommand,
      } = props

      const modalNode = modalOpen
        ? h(
          'div',
          {
            role: 'dialog',
            'aria-modal': 'true',
            'aria-label': t('about.checkUpdate'),
            onClick: (e) => {
              if (e.target === e.currentTarget) setModalOpen(false)
            },
            style: {
              position: 'fixed',
              inset: 0,
              zIndex: 2147483200,
              backgroundColor: 'rgba(0, 0, 0, 0.36)',
              backdropFilter: 'blur(4px)',
              WebkitBackdropFilter: 'blur(4px)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: 16,
            },
          },
          h(
            'div',
            {
              style: {
                width: 'min(440px, 100%)',
                maxHeight: 'min(520px, 84vh)',
                display: 'flex',
                flexDirection: 'column',
                borderRadius: 16,
                overflow: 'hidden',
                background: 'var(--dsw-alias-menu-group-header-fill, var(--dsw-specific-menu, var(--dsw-alias-bg-layer-2, #ffffff)))',
                backdropFilter: 'var(--dsw-menu-backdrop-filter, blur(22px) saturate(1.4))',
                WebkitBackdropFilter: 'var(--dsw-menu-backdrop-filter, blur(22px) saturate(1.4))',
                border: '1px solid var(--dsw-alias-border-l2, rgba(128,128,128,0.22))',
                boxShadow: 'var(--dsw-elevation-prominent, 0 20px 48px rgba(0,0,0,0.22))',
                color: 'var(--dsw-alias-label-primary, inherit)',
                animation: 'dsh-tk-about-modal-in 170ms cubic-bezier(0.22, 1.2, 0.36, 1)',
              },
            },
            // Modal header
            h(
              'div',
              {
                style: {
                  flexShrink: 0,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 10,
                  padding: '14px 16px 12px',
                  borderBottom: '1px solid var(--dsw-alias-border-l1, rgba(128,128,128,0.14))',
                },
              },
              h(
                'div',
                { style: { display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' } },
                h('span', { style: { fontSize: 14.5, fontWeight: 600 } }, t('about.modalTitle')),
                info?.hasUpdate
                  ? pillBadge(t('about.updateAvailable', { version: info.latestVersion }), 'current')
                  : pillBadge(t('about.upToDate'), 'latest'),
              ),
              h(
                'button',
                {
                  type: 'button',
                  'aria-label': t('about.close'),
                  onClick: () => setModalOpen(false),
                  style: {
                    width: 26,
                    height: 26,
                    display: 'grid',
                    placeItems: 'center',
                    border: 'none',
                    borderRadius: 7,
                    background: 'transparent',
                    color: 'var(--dsw-alias-label-secondary, rgba(128,128,128,0.85))',
                    cursor: 'pointer',
                    fontSize: 16,
                  },
                },
                '×',
              ),
            ),
            // Version list
            h(
              'div',
              {
                style: {
                  flex: 1,
                  minHeight: 0,
                  overflowY: 'auto',
                  padding: 8,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 4,
                },
              },
              releases.length === 0
                ? h(
                  'div',
                  {
                    style: {
                      padding: '24px 12px',
                      textAlign: 'center',
                      fontSize: 12.5,
                      color: 'var(--dsw-alias-label-tertiary, rgba(128,128,128,0.85))',
                    },
                  },
                  info?.error || t('about.noReleases'),
                )
                : releases.map((rel, idx) => {
                  const isSelected = rel.version === selectedVer
                  const isCurrent = currentVersion !== '—' && rel.version === currentVersion
                  return h(
                    'button',
                    {
                      key: rel.tag || rel.version,
                      type: 'button',
                      className: 'dsh-tk-about-ver-row',
                      onClick: () => {
                        setSelectedVer(rel.version)
                      },
                      style: {
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 10,
                        width: '100%',
                        padding: '9px 11px',
                        borderRadius: 10,
                        textAlign: 'left',
                        cursor: 'pointer',
                        color: 'inherit',
                        border: isSelected
                          ? '1px solid color-mix(in srgb, var(--dsw-alias-state-business-primary, #2563eb) 48%, transparent)'
                          : '1px solid transparent',
                        backgroundColor: isSelected
                          ? 'color-mix(in srgb, var(--dsw-alias-state-business-primary, #2563eb) 10%, transparent)'
                          : 'transparent',
                      },
                    },
                    h(
                      'div',
                      { style: { display: 'flex', alignItems: 'center', gap: 8, minWidth: 0, flexWrap: 'wrap' } },
                      h('span', {
                        style: {
                          width: 14,
                          height: 14,
                          borderRadius: '50%',
                          flexShrink: 0,
                          boxSizing: 'border-box',
                          border: isSelected
                            ? '4px solid var(--dsw-alias-state-business-primary, #2563eb)'
                            : '1.5px solid var(--dsw-alias-border-l3, rgba(128,128,128,0.45))',
                        },
                      }),
                      h(
                        'span',
                        {
                          style: {
                            fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
                            fontSize: 13,
                            fontWeight: 600,
                          },
                        },
                        rel.version,
                      ),
                      idx === 0 ? pillBadge(t('about.badgeLatest'), 'latest') : null,
                      isCurrent ? pillBadge(t('about.badgeCurrent'), 'current') : null,
                      renderPrereleaseBadge(rel),
                    ),
                    h(
                      'span',
                      {
                        style: {
                          fontSize: 11.5,
                          color: 'var(--dsw-alias-label-tertiary, rgba(128,128,128,0.85))',
                          flexShrink: 0,
                        },
                      },
                      rel.date,
                    ),
                  )
                }),
            ),
            info?.desktopManaged
              ? h(
                'div',
                {
                  style: {
                    flexShrink: 0,
                    padding: '8px 14px',
                    fontSize: 11.5,
                    lineHeight: 1.5,
                    color: 'var(--dsw-alias-label-secondary, rgba(128,128,128,0.9))',
                    backgroundColor: 'var(--dsw-alias-interactive-bg-hover, rgba(128,128,128,0.05))',
                    borderTop: '1px solid var(--dsw-alias-border-l1, rgba(128,128,128,0.12))',
                  },
                },
                t('about.desktopManagedHint'),
              )
              : null,
            // Modal footer actions
            h(
              'div',
              {
                style: {
                  flexShrink: 0,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 8,
                  padding: '10px 14px',
                  borderTop: '1px solid var(--dsw-alias-border-l1, rgba(128,128,128,0.14))',
                  flexWrap: 'wrap',
                },
              },
              selectedRelease
                ? h(
                  'a',
                  {
                    href: selectedRelease.url,
                    target: '_blank',
                    rel: 'noopener noreferrer',
                    className: 'dsh-tk-about-link',
                    style: {
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 4,
                      fontSize: 12,
                      color: 'var(--dsw-alias-state-business-primary, #2563eb)',
                    },
                  },
                  t('about.viewOnGithub'),
                  ExternalArrowIcon(R),
                )
                : h('span'),
              selectedVer
                ? h(
                  'button',
                  {
                    type: 'button',
                    onClick: () => handleCopyCommand(selectedVer),
                    style: {
                      padding: '6px 11px',
                      borderRadius: 8,
                      border: '1px solid var(--dsw-alias-border-l2, rgba(128,128,128,0.24))',
                      background: 'transparent',
                      color: 'inherit',
                      fontSize: 12,
                      cursor: 'pointer',
                    },
                  },
                  copiedCmd ? t('about.copiedCmd') : t('about.copyCmd'),
                )
                : null,
            ),
          ),
        )
        : null

      return modalNode
    }

    // --- src/client/ui/tabs/about/AboutDshTab.js ---
    // Tab 4: About DSH — refined brand header, version/platform/repo info,
    // interactive Update Check & version picker modal, and clean Markdown release notes.




    function createAboutDshTab(R, ui) {
      const h = R.createElement
      const { SettingCard, Divider, Collapsible } = ui
      const createPortal = typeof ReactDOM !== 'undefined' && ReactDOM && typeof ReactDOM.createPortal === 'function'
        ? ReactDOM.createPortal
        : null

      return function AboutDshTab() {
        useLocaleRevision(R)
        const isEn = t('tab.general') === 'General'

        const [info, setInfo] = R.useState(null)
        const [hostUnavailable, setHostUnavailable] = R.useState(false)
        const [loading, setLoading] = R.useState(true)
        const [refreshing, setRefreshing] = R.useState(false)
        const [checking, setChecking] = R.useState(false)
        const [checkedOnce, setCheckedOnce] = R.useState(false)
        const [expandedMap, setExpandedMap] = R.useState({ 0: true })
        const [modalOpen, setModalOpen] = R.useState(false)
        const [selectedVer, setSelectedVer] = R.useState('')
        const [copiedCmd, setCopiedCmd] = R.useState(false)

        R.useEffect(() => {
          ensureAboutStyles()
        }, [])

        const loadInfo = R.useCallback(async (forceRefresh = false) => {
          if (forceRefresh) setRefreshing(true)
          else setLoading(true)
          try {
            const res = await apiGet(`${ABOUT_DSH_API}${forceRefresh ? '?refresh=1' : ''}`)
            if (res && res.ok) {
              setHostUnavailable(false)
              setInfo(res)
              if (Array.isArray(res.releases) && res.releases.length > 0 && !selectedVer) {
                setSelectedVer(res.releases[0].version)
              }
            } else {
              // Host process hasn't restarted to load /plugins/tweakeroo/about-dsh yet:
              // gracefully fall back to browser GitHub Releases fetch so changelog still renders.
              setHostUnavailable(true)
              const directReleases = await fetchReleasesDirectFallback()
              setInfo((prev) => ({
                version: prev?.version || 'unknown',
                platformLabel: prev?.platformLabel || (typeof navigator !== 'undefined' ? (navigator.platform || '—') : '—'),
                repoUrl: 'https://github.com/deepseek-ai/deepseek-harness',
                desktopManaged: true,
                isDesktop: true,
                latestVersion: directReleases[0]?.version || '',
                hasUpdate: false,
                releases: directReleases,
                error: '',
              }))
              if (directReleases.length > 0 && !selectedVer) {
                setSelectedVer(directReleases[0].version)
              }
            }
          } finally {
            setLoading(false)
            setRefreshing(false)
          }
        }, [selectedVer])

        R.useEffect(() => {
          void loadInfo(false)
        }, [])

        R.useEffect(() => {
          if (!modalOpen || typeof document === 'undefined') return
          const onKey = (e) => {
            if (e.key === 'Escape') {
              e.preventDefault()
              setModalOpen(false)
            }
          }
          document.addEventListener('keydown', onKey, true)
          return () => document.removeEventListener('keydown', onKey, true)
        }, [modalOpen])

        const handleCheckUpdates = async () => {
          if (checking) return
          setChecking(true)
          try {
            const res = await apiPost(ABOUT_DSH_API, { action: 'check' })
            if (res && res.ok) {
              setHostUnavailable(false)
              setInfo(res)
              setCheckedOnce(true)
              if (Array.isArray(res.releases) && res.releases.length > 0) {
                setSelectedVer(res.releases[0].version)
              }
              setModalOpen(true)
            } else {
              setHostUnavailable(true)
              const directReleases = await fetchReleasesDirectFallback()
              setInfo((prev) => ({
                ...(prev || {}),
                version: prev?.version || 'unknown',
                platformLabel: prev?.platformLabel || (typeof navigator !== 'undefined' ? (navigator.platform || '—') : '—'),
                repoUrl: 'https://github.com/deepseek-ai/deepseek-harness',
                desktopManaged: true,
                isDesktop: true,
                latestVersion: directReleases[0]?.version || '',
                releases: directReleases,
              }))
              if (directReleases.length > 0) setSelectedVer(directReleases[0].version)
              setModalOpen(true)
            }
          } finally {
            setChecking(false)
          }
        }

        const handleCopyCommand = (version) => {
          const clean = String(version || '').replace(/^v/i, '')
          if (!clean || !navigator?.clipboard?.writeText) return
          const cmd = `npm i -g @deepseek-ai/dsh@${clean}`
          navigator.clipboard.writeText(cmd).then(() => {
            setCopiedCmd(true)
            setTimeout(() => setCopiedCmd(false), 1600)
          }, () => {})
        }

        const toggleRelease = (idx) => {
          setExpandedMap((prev) => ({ ...prev, [idx]: !prev[idx] }))
        }

        const releases = Array.isArray(info?.releases) ? info.releases : []
        const currentVersion = info?.version && info.version !== 'unknown' ? info.version : '—'
        const platformLabel = info?.platformLabel || '—'
        const repoUrl = info?.repoUrl || 'https://github.com/deepseek-ai/deepseek-harness'
        const selectedRelease = releases.find((r) => r.version === selectedVer) || releases[0] || null

        const pillBadge = (text, tone = 'neutral') => {
          const stylesByTone = {
            latest: {
              backgroundColor: 'rgba(16, 185, 129, 0.14)',
              color: '#059669',
            },
            current: {
              backgroundColor: 'rgba(77, 107, 254, 0.14)',
              color: 'var(--dsw-alias-state-business-primary, #2563eb)',
            },
            prerelease: {
              backgroundColor: 'rgba(14, 165, 233, 0.13)',
              color: '#0284c7',
            },
            alpha: {
              backgroundColor: 'rgba(207, 34, 46, 0.12)',
              color: '#dc2626',
            },
            beta: {
              backgroundColor: 'rgba(217, 119, 6, 0.14)',
              color: '#b45309',
            },
            neutral: {
              backgroundColor: 'var(--dsw-alias-interactive-bg-hover, rgba(128,128,128,0.12))',
              color: 'var(--dsw-alias-label-secondary, rgba(128,128,128,0.9))',
            },
          }
          const palette = stylesByTone[tone] || stylesByTone.neutral
          return h(
            'span',
            {
              style: {
                display: 'inline-flex',
                alignItems: 'center',
                height: 20,
                padding: '0 7px',
                borderRadius: 999,
                fontSize: 11,
                fontWeight: 500,
                lineHeight: 1,
                whiteSpace: 'nowrap',
                ...palette,
              },
            },
            text,
          )
        }

        const renderPrereleaseBadge = (rel) => {
          if (!rel || !rel.prerelease) return null
          const kind = rel.prereleaseKind || (/-alpha/i.test(rel.version) ? 'alpha' : (/-beta/i.test(rel.version) ? 'beta' : 'rc'))
          if (kind === 'alpha') return pillBadge(t('about.badgeAlpha'), 'alpha')
          if (kind === 'beta') return pillBadge(t('about.badgeBeta'), 'beta')
          return pillBadge(t('about.badgePrerelease'), 'prerelease')
        }

        const metaRow = (label, valueNode) => h(
          'div',
          {
            style: {
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
              padding: '11px 16px',
              fontSize: 13,
            },
          },
          h('span', { style: { color: 'var(--dsw-alias-label-secondary, rgba(128,128,128,0.9))' } }, label),
          valueNode,
        )

        const modalNode = renderAboutUpdateModal(R, {
          modalOpen,
          setModalOpen,
          info,
          releases,
          selectedVer,
          setSelectedVer,
          selectedRelease,
          currentVersion,
          pillBadge,
          renderPrereleaseBadge,
          copiedCmd,
          handleCopyCommand,
        })

        const portalModal = modalNode
          ? (createPortal && typeof document !== 'undefined' && document.body
            ? createPortal(modalNode, document.body)
            : modalNode)
          : null

        return h(
          'div',
          { style: { display: 'flex', flexDirection: 'column', gap: 14 } },

          // Card 1: Brand Hero + Version/Platform/Homepage + Check Update action
          h(
            SettingCard,
            null,
            h(
              'div',
              {
                style: {
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 14,
                  padding: '16px 16px 14px',
                  background: 'linear-gradient(135deg, rgba(77, 107, 254, 0.08) 0%, rgba(77, 107, 254, 0.01) 58%, transparent 100%)',
                  flexWrap: 'wrap',
                },
              },
              h(
                'div',
                { style: { display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 } },
                h(
                  'div',
                  {
                    style: {
                      width: 44,
                      height: 44,
                      borderRadius: 12,
                      flexShrink: 0,
                      display: 'grid',
                      placeItems: 'center',
                      background: 'linear-gradient(135deg, #4D6BFE 0%, #2563EB 100%)',
                      color: '#ffffff',
                      boxShadow: '0 6px 16px rgba(77, 107, 254, 0.28)',
                    },
                  },
                  DeepSeekWhaleLogo(R),
                ),
                h(
                  'div',
                  { style: { display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 } },
                  h(
                    'div',
                    { style: { fontSize: 16, fontWeight: 700, letterSpacing: '-0.01em', lineHeight: '22px' } },
                    'DeepSeek Harness',
                  ),
                  h(
                    'div',
                    {
                      style: {
                        fontSize: 12.5,
                        lineHeight: '17px',
                        color: 'var(--dsw-alias-label-secondary, rgba(128,128,128,0.88))',
                      },
                    },
                    t('about.subtitle'),
                  ),
                ),
              ),
              h(
                'button',
                {
                  type: 'button',
                  disabled: checking,
                  onClick: handleCheckUpdates,
                  style: {
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    height: 32,
                    padding: '0 14px',
                    borderRadius: 9,
                    border: 'none',
                    background: 'linear-gradient(135deg, #4D6BFE 0%, #2563EB 100%)',
                    color: '#ffffff',
                    fontSize: 12.5,
                    fontWeight: 500,
                    cursor: checking ? 'wait' : 'pointer',
                    opacity: checking ? 0.72 : 1,
                    boxShadow: '0 2px 8px rgba(77, 107, 254, 0.26)',
                    flexShrink: 0,
                  },
                },
                checking ? RefreshIcon(R, true) : null,
                checking ? t('about.checking') : t('about.checkUpdate'),
              ),
            ),
            h(Divider),
            metaRow(
              t('about.currentVersion'),
              h(
                'div',
                { style: { display: 'inline-flex', alignItems: 'center', gap: 8 } },
                info?.hasUpdate
                  ? pillBadge(t('about.updateAvailable', { version: info.latestVersion }), 'current')
                  : (checkedOnce ? pillBadge(t('about.upToDate'), 'latest') : null),
                h(
                  'span',
                  {
                    style: {
                      fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
                      fontSize: 12.5,
                      fontWeight: 500,
                      padding: '2px 9px',
                      borderRadius: 6,
                      backgroundColor: 'var(--dsw-alias-interactive-bg-hover, rgba(128,128,128,0.1))',
                      color: 'var(--dsw-alias-label-primary, inherit)',
                    },
                  },
                  currentVersion,
                ),
              ),
            ),
            h(Divider),
            metaRow(
              t('about.platform'),
              h(
                'span',
                {
                  style: {
                    fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
                    fontSize: 12.5,
                    fontWeight: 500,
                    padding: '2px 9px',
                    borderRadius: 6,
                    backgroundColor: 'var(--dsw-alias-interactive-bg-hover, rgba(128,128,128,0.1))',
                    color: 'var(--dsw-alias-label-primary, inherit)',
                  },
                },
                platformLabel,
              ),
            ),
            h(Divider),
            metaRow(
              t('about.homepage'),
              h(
                'a',
                {
                  href: repoUrl,
                  target: '_blank',
                  rel: 'noopener noreferrer',
                  className: 'dsh-tk-about-link',
                  style: {
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 4,
                    fontSize: 13,
                    fontWeight: 500,
                    color: 'var(--dsw-alias-state-business-primary, #2563eb)',
                  },
                },
                'GitHub · deepseek-harness',
                ExternalArrowIcon(R),
              ),
            ),
          ),

          hostUnavailable
            ? h(
              'div',
              {
                style: {
                  padding: '9px 12px',
                  borderRadius: 10,
                  fontSize: 12,
                  backgroundColor: 'rgba(77, 107, 254, 0.08)',
                  border: '1px solid rgba(77, 107, 254, 0.22)',
                  color: 'var(--dsw-alias-label-primary, inherit)',
                },
              },
              t('about.restartRequiredHint'),
            )
            : null,

          // Section 2: Release Notes (clean header without redundant parenthetical hint)
          h(
            'div',
            {
              style: {
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 10,
                padding: '2px 2px 0',
              },
            },
            h(
              'div',
              { style: { display: 'inline-flex', alignItems: 'center', gap: 8 } },
              h('span', { style: { fontSize: 14, fontWeight: 600 } }, t('about.changelogTitle')),
              releases.length > 0 ? pillBadge(String(releases.length), 'neutral') : null,
            ),
            h(
              'button',
              {
                type: 'button',
                disabled: refreshing || loading,
                onClick: () => void loadInfo(true),
                style: {
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 5,
                  height: 28,
                  padding: '0 10px',
                  borderRadius: 8,
                  border: '1px solid var(--dsw-alias-border-l2, rgba(128,128,128,0.22))',
                  background: 'var(--dsw-alias-button-elevated-fill, transparent)',
                  color: 'var(--dsw-alias-label-primary, inherit)',
                  fontSize: 12,
                  fontWeight: 500,
                  cursor: refreshing || loading ? 'wait' : 'pointer',
                  opacity: refreshing || loading ? 0.65 : 1,
                },
              },
              RefreshIcon(R, refreshing || loading),
              t('about.refresh'),
            ),
          ),

          info?.error
            ? h(
              'div',
              {
                style: {
                  padding: '9px 12px',
                  borderRadius: 10,
                  fontSize: 12,
                  backgroundColor: 'rgba(220, 38, 38, 0.08)',
                  border: '1px solid rgba(220, 38, 38, 0.22)',
                  color: 'var(--dsw-alias-state-error-primary, #dc2626)',
                },
              },
              t('about.fetchError', { error: info.error }),
            )
            : null,

          // Releases card list
          loading && releases.length === 0
            ? h(
              SettingCard,
              null,
              h(
                'div',
                { style: { padding: 16, display: 'flex', flexDirection: 'column', gap: 10 } },
                h('div', { className: 'dsh-tk-about-shimmer', style: { height: 18, width: '38%' } }),
                h('div', { className: 'dsh-tk-about-shimmer', style: { height: 13, width: '92%' } }),
                h('div', { className: 'dsh-tk-about-shimmer', style: { height: 13, width: '84%' } }),
                h('div', { className: 'dsh-tk-about-shimmer', style: { height: 13, width: '70%' } }),
              ),
            )
            : (releases.length === 0
              ? h(
                SettingCard,
                null,
                h(
                  'div',
                  {
                    style: {
                      padding: '22px 16px',
                      textAlign: 'center',
                      fontSize: 12.5,
                      color: 'var(--dsw-alias-label-tertiary, rgba(128,128,128,0.85))',
                    },
                  },
                  t('about.noReleases'),
                ),
              )
              : h(
                SettingCard,
                null,
                releases.map((rel, idx) => {
                  const isExpanded = Boolean(expandedMap[idx])
                  const isCurrent = currentVersion !== '—' && rel.version === currentVersion
                  const localizedBody = isExpanded ? extractLocalizedReleaseBody(rel.body, isEn) : ''
                  const blocks = isExpanded ? parseReleaseMarkdown(localizedBody) : []
                  return h(
                    R.Fragment || 'div',
                    { key: rel.tag || rel.version || idx },
                    idx > 0 ? h(Divider) : null,
                    h(
                      'div',
                      {
                        role: 'button',
                        tabIndex: 0,
                        className: 'dsh-tk-about-release-head',
                        'aria-expanded': isExpanded,
                        onClick: () => toggleRelease(idx),
                        onKeyDown: (e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault()
                            toggleRelease(idx)
                          }
                        },
                        style: {
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 10,
                          padding: '12px 16px',
                          cursor: 'pointer',
                          userSelect: 'none',
                        },
                      },
                      h(
                        'div',
                        { style: { display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap', minWidth: 0 } },
                        h(
                          'span',
                          {
                            style: {
                              fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
                              fontSize: 13.5,
                              fontWeight: 700,
                            },
                          },
                          rel.version,
                        ),
                        idx === 0 ? pillBadge(t('about.badgeLatest'), 'latest') : null,
                        isCurrent ? pillBadge(t('about.badgeCurrent'), 'current') : null,
                        renderPrereleaseBadge(rel),
                        rel.date
                          ? h(
                            'span',
                            {
                              style: {
                                fontSize: 12,
                                color: 'var(--dsw-alias-label-tertiary, rgba(128,128,128,0.85))',
                              },
                            },
                            rel.date,
                          )
                          : null,
                      ),
                      h(
                        'div',
                        { style: { display: 'inline-flex', alignItems: 'center', gap: 8, flexShrink: 0 } },
                        rel.url
                          ? h(
                            'a',
                            {
                              href: rel.url,
                              target: '_blank',
                              rel: 'noopener noreferrer',
                              title: t('about.viewOnGithub'),
                              onClick: (e) => e.stopPropagation(),
                              style: {
                                width: 24,
                                height: 24,
                                display: 'grid',
                                placeItems: 'center',
                                borderRadius: 6,
                                color: 'var(--dsw-alias-label-tertiary, rgba(128,128,128,0.8))',
                              },
                            },
                            ExternalArrowIcon(R),
                          )
                          : null,
                        h(
                          'svg',
                          {
                            width: 14,
                            height: 14,
                            viewBox: '0 0 16 16',
                            fill: 'none',
                            'aria-hidden': 'true',
                            style: {
                              color: 'var(--dsw-alias-label-tertiary, rgba(128,128,128,0.85))',
                              transform: isExpanded ? 'rotate(180deg)' : 'rotate(0deg)',
                              transition: 'transform 180ms cubic-bezier(0.22, 1, 0.36, 1)',
                            },
                          },
                          h('path', {
                            d: 'M4 6l4 4 4-4',
                            stroke: 'currentColor',
                            strokeWidth: 1.6,
                            strokeLinecap: 'round',
                            strokeLinejoin: 'round',
                          }),
                        ),
                      ),
                    ),
                    h(
                      Collapsible,
                      { open: isExpanded },
                      h(
                        'div',
                        {
                          style: {
                            padding: '0 16px 14px',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: 8,
                            fontSize: 12.5,
                            lineHeight: 1.62,
                            color: 'var(--dsw-alias-label-primary, inherit)',
                          },
                        },
                        blocks.length === 0
                          ? h(
                            'div',
                            { style: { color: 'var(--dsw-alias-label-tertiary, rgba(128,128,128,0.85))', fontSize: 12 } },
                            t('about.emptyNotes'),
                          )
                          : blocks.map((block, bIdx) => {
                            if (block.type === 'heading') {
                              return h(
                                'div',
                                {
                                  key: `h-${bIdx}`,
                                  style: {
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: 6,
                                    marginTop: bIdx === 0 ? 2 : 6,
                                    fontSize: 12.5,
                                    fontWeight: 600,
                                  },
                                },
                                h('span', {
                                  style: {
                                    width: 6,
                                    height: 6,
                                    borderRadius: '50%',
                                    flexShrink: 0,
                                    backgroundColor: headingDotColor(block.text),
                                  },
                                }),
                                block.text,
                              )
                            }
                            if (block.type === 'list') {
                              return h(
                                'ul',
                                {
                                  key: `ul-${bIdx}`,
                                  style: {
                                    margin: 0,
                                    paddingLeft: 18,
                                    display: 'flex',
                                    flexDirection: 'column',
                                    gap: 5,
                                  },
                                },
                                block.items.map((itemText, iIdx) =>
                                  h(
                                    'li',
                                    {
                                      key: `li-${iIdx}`,
                                      style: {
                                        color: 'var(--dsw-alias-label-primary, inherit)',
                                        wordBreak: 'break-word',
                                      },
                                    },
                                    renderInlineMarkdown(R, itemText),
                                  ),
                                ),
                              )
                            }
                            return h(
                              'p',
                              {
                                key: `p-${bIdx}`,
                                style: {
                                  margin: 0,
                                  color: 'var(--dsw-alias-label-secondary, rgba(128,128,128,0.92))',
                                  wordBreak: 'break-word',
                                },
                              },
                              renderInlineMarkdown(R, block.text),
                            )
                          }),
                      ),
                    ),
                  )
                }),
              )),

          portalModal,
        )
      }
    }

    // --- src/client/ui/SettingsApp.js ---
    // Main "更多设置" (More Settings) shell with Q-bounce draggable top pill slider tabs
    // and instant cross-tab settings search.










    const SETTINGS_SEARCH_INDEX = Object.freeze([
      // General tab
      { id: 'full-access', tab: 'general', titleKey: 'general.fullAccess.title', descKey: 'general.fullAccess.desc', keywords: '权限 确认 弹窗 风险 提示 跳过 full access permission confirmation dialog' },
      { id: 'session-search', tab: 'general', titleKey: 'history.name', descKey: 'history.desc', keywords: '聊天 历史 全文 搜索 查找 对话 会话 绘画 图片 search sessions history sidebar find messages' },
      { id: 'instructions', tab: 'general', titleKey: 'tab.instructions', descKey: 'instructions.index', keywords: 'AGENTS.md .agents .dsh Markdown 全局 共享 指令文件 规则 编辑 预览 rules editor' },
      { id: 'followup-suggestions', tab: 'general', titleKey: 'followups.title', descKey: 'followups.cost', keywords: '智能 后续 追问 建议 followup suggestions next prompt' },
      { id: 'selection-followup', tab: 'general', titleKey: 'selection.title', descKey: 'selection.index', keywords: '划词 追问 选中 selection followup floating question' },
      { id: 'sort-recency', tab: 'general', titleKey: 'general.recentSort.title', descKey: 'general.recentSort.desc', keywords: 'workspace sort recency 工作区 排序 最近更新 侧边栏' },
      { id: 'sort-running', tab: 'general', titleKey: 'general.runningFirst.title', descKey: 'general.runningFirst.desc', keywords: 'workspace running active priority 工作区 运行 工作中 置顶 侧边栏 排序' },
      { id: 'folder-pin', tab: 'general', titleKey: 'general.pinButton.title', descKey: 'general.pinButton.desc', keywords: 'pin folder bookmark 置顶 文件夹 侧边栏' },
      { id: 'quick-attach', tab: 'general', titleKey: 'general.quickAttach.title', descKey: 'general.quickAttach.desc', keywords: 'upload file attach paperclip image composer 上传 文件 附件 回形针 图片 输入框 按钮' },
      { id: 'enter-newline', tab: 'general', titleKey: 'general.enterForNewline.title', descKey: 'general.enterForNewline.desc', keywords: 'enter shift+enter newline send swap shortcut 回车 换行 发送 提交 交换 快捷键 输入框' },
      { id: 'smart-list', tab: 'general', titleKey: 'general.smartList.title', descKey: 'general.smartList.desc', keywords: 'smart list auto numbering bullets markdown composer shift+enter 输入框 列表 自动续号 编号 序号 项目符号 换行' },
      { id: 'archive-delete', tab: 'general', titleKey: 'general.archiveDelete.title', descKey: 'general.archiveDelete.desc', keywords: 'sidebar permanently delete archived session 左侧边栏 已归档 会话 永久删除 垃圾桶' },
      { id: 'cache-hit', tab: 'general', titleKey: 'general.cacheHit.title', descKey: 'general.cacheHit.desc', keywords: 'cache hit rate percentage tokens precision 缓存 命中率 百分比 精度 两位小数 统计' },
      { id: 'connector-monitor', tab: 'general', titleKey: 'general.connectorMonitor.title', descKey: 'general.connectorMonitor.desc', keywords: 'mcp connector status logs terminal server plugin 连接器 状态 日志 运行 终端 服务器 插件' },
      { id: 'session-find', tab: 'general', titleKey: 'general.sessionFind.title', descKey: 'general.sessionFind.desc', keywords: 'ctrl+f ctrl f find in session search conversation highlight next previous 当前会话 对话 查找 搜索 高亮 跳转 快捷键' },
      { id: 'attach-cards', tab: 'general', titleKey: 'general.attachCards.title', descKey: 'general.attachCards.desc', keywords: 'claude attachment cards drop overlay pdf doc xls zip json preview 附件 卡片 拖拽 遮罩 预览' },
      { id: 'time-context', tab: 'general', titleKey: 'general.timeCtx.title', descKey: 'general.timeCtx.desc', keywords: 'time-context date wrapper compact prompt inject 时间 日期 上下文 注入 简化 压缩 移除' },
      { id: 'temp-workspace', tab: 'general', titleKey: 'general.tempWs.title', descKey: 'general.tempWs.desc', keywords: 'temp workspace chat folder 无工作区 临时 对话 目录' },
      { id: 'paste-dock', tab: 'general', titleKey: 'general.paste.title', descKey: 'general.paste.desc', keywords: 'paste dock attachment txt 大段 粘贴 附件 卡片' },
      { id: 'prompt-presets', tab: 'general', titleKey: 'presets.title', descKey: 'presets.desc', keywords: 'prompt presets template snippet library toolbar 提示词 预设 模板 快捷 输入框 按钮' },
      { id: 'prompt-polish', tab: 'general', titleKey: 'polish.title', descKey: 'polish.desc', keywords: 'prompt polish refine enhance rewrite draft 提示词 润色 优化 增强 改写 草稿' },
      { id: 'effort-slider', tab: 'general', titleKey: 'general.effort.title', descKey: 'general.effort.desc', keywords: 'effort slider starfield 推理 等级 滑块 滑条 星空' },
      { id: 'smooth-stream', tab: 'general', titleKey: 'smooth.enabled.title', descKey: 'smooth.enabled.desc', keywords: 'smooth stream typewriter fade scroll 丝滑 流式 打字机 渐变' },
      { id: 'archive-cleaner', tab: 'general', titleKey: 'archive.enabled.title', descKey: 'archive.enabled.desc', keywords: 'archive cleaner expired auto delete 归档 清理 过期 定时' },
      { id: 'lan-access', tab: 'general', titleKey: 'lan.title', descKey: 'lan.desc', keywords: 'lan wifi qr code port 3081 password device 局域网 二维码 扫码 端口 密码 设备 手机' },
      { id: 'lan-port', group: 'lan-access', tab: 'general', titleKey: 'lan.portTitle', descKey: 'lan.portDesc', keywords: 'lan port 3081 3082 3090 fallback 局域网 端口 回退' },
      { id: 'lan-password', group: 'lan-access', tab: 'general', titleKey: 'lan.passwordTitle', descKey: 'lan.passwordEnabled', keywords: 'lan password auth lock 局域网 密码 验证 保护' },
      // Notifications & Sounds tab
      ...(supportsTaskbarFlash() ? [
        { id: 'taskbar-badge', tab: 'notify', titleKey: 'notify.badge.title', descKey: 'notify.badge.desc', keywords: 'badge unread count taskbar windows overlay 任务栏 未读 数量 角标 黑点 数字 演示' },
        { id: 'taskbar-flash', tab: 'notify', titleKey: 'notify.flash.title', descKey: 'notify.flash.turnComplete', keywords: 'flash taskbar windows 任务栏 闪烁 轮次完成 申请权限 等待回复' },
      ] : []),
      { id: 'notify-turn', tab: 'notify', titleKey: 'notify.desktop.turnComplete', descKey: 'notify.desktop.turnCompleteDesc', keywords: 'notification desktop turn complete 桌面 通知 完成 提醒' },
      { id: 'notify-approval', tab: 'notify', titleKey: 'notify.desktop.approval', descKey: 'notify.desktop.approvalDesc', keywords: 'notification permission approval 权限 批准 审批 通知' },
      { id: 'notify-question', tab: 'notify', titleKey: 'notify.desktop.question', descKey: 'notify.desktop.questionDesc', keywords: 'notification question plan 提问 问题 通知' },
      { id: 'sound-complete', tab: 'notify', titleKey: 'notify.sounds.turnComplete', descKey: 'notify.sounds.turnCompleteDesc', keywords: 'sound audio chime complete 提示音 声音 音效 完成' },
      { id: 'sound-approval', tab: 'notify', titleKey: 'notify.sounds.approval', descKey: 'notify.sounds.approvalDesc', keywords: 'sound audio permission approval 提示音 声音 权限 审批' },
      { id: 'sound-question', tab: 'notify', titleKey: 'notify.sounds.question', descKey: 'notify.sounds.questionDesc', keywords: 'sound audio question 提示音 声音 提问' },
      { id: 'sound-volume', tab: 'notify', titleKey: 'notify.sounds.volume', descKey: 'notify.sounds.volumeDesc', keywords: 'volume audio loud 音量 提示音' },
      { id: 'sound-library', tab: 'notify', titleKey: 'notify.sounds.libraryTitle', descKey: 'notify.sounds.libraryDesc', keywords: 'custom sound upload mp3 wav ogg 自定义 音频 上传 提示音库' },
      // Context Rules tab
      { id: 'context-time', tab: 'context', titleKey: 'general.timeCtx.title', descKey: 'context.timeCtx.desc', keywords: 'time-context date compact prompt inject 时间 日期 上下文 注入 简化 移除' },
      { id: 'context-runtime', tab: 'context', titleKey: 'context.runtimeHeading', descKey: 'context.noRuntimeDesc', keywords: 'runtime context injection 运行时 上下文 注入' },
      { id: 'context-sections', tab: 'context', titleKey: 'context.systemHeading', descKey: 'context.noSystemDesc', keywords: 'system prompt sections context 系统 提示词 分段 上下文' },
      { id: 'context-custom', tab: 'context', titleKey: 'context.customHeading', descKey: 'context.ruleTextPlaceholder', keywords: 'custom rules prompt append prepend 自定义 注入 规则' },
      // About DSH tab
      { id: 'storage', tab: 'storage', titleKey: 'tab.storage', descKey: 'storage.index', keywords: '存储 磁盘 空间 分析 占用 大文件 缓存 附件 工作区 会话 storage disk usage files' },
      { id: 'about-dsh', tab: 'about', titleKey: 'tab.about', descKey: 'about.subtitle', keywords: 'about dsh version update release changelog github platform 关于 版本 更新 检查更新 更新记录 平台' },
    ])

    // Also match the labels that disappear when a group is closed.
    const FOLLOWUP_LABELS = ['followups.mode', 'followups.cache', 'followups.compact', 'followups.custom', 'followups.model', 'followups.effort', 'followups.maxTokens', 'followups.timeout']
    const DETAIL_LABELS = {
      'session-search': ['history.includeUser', 'history.includeAssistant', 'history.includeTools', 'history.includeArchived', 'history.highlight', 'history.scope', 'history.rebuild'],
      'followup-suggestions': ['followups.position', 'followups.tail', 'followups.input', 'followups.count', 'followups.contextSide', ...FOLLOWUP_LABELS],
      'selection-followup': ['followups.context', 'followups.contextTotal', ...FOLLOWUP_LABELS],
      'attach-cards': ['general.attachCards.styleLabel'],
      'paste-dock': ['general.paste.minChars', 'general.paste.minLines', 'general.paste.submitMode'],
      'prompt-presets': ['presets.insertModeTitle', 'presets.showBuiltinsTitle'],
      'prompt-polish': ['polish.styleTitle', 'polish.modelTitle', 'polish.customTitle'],
      'effort-slider': ['general.effort.accent', 'general.effort.knob', 'general.effort.starfield'],
      'smooth-stream': ['smooth.preset.title', 'smooth.fade.title', 'smooth.scroll.title', 'smooth.thinkRunning.title', 'smooth.thinkSettled.title', 'smooth.motion.title'],
      'archive-cleaner': ['archive.dryRun.title', 'archive.grace.title', 'archive.interval.title'],
    }

    const searchIndexCache = new WeakMap()

    function getSearchEntries(translate) {
      const locale = translate('demo.locale')
      const cached = searchIndexCache.get(translate)
      if (cached && cached.locale === locale) return cached.entries
      const entries = SETTINGS_SEARCH_INDEX.map((item) => {
        const title = translate(item.titleKey, { range: '3081–3090', n: '' }).replace(/（\s*）|\(\s*\)/g, '').trim()
        const desc = translate(item.descKey, { range: '3081–3090', n: '' })
        const summary = Object.hasOwn(FEATURE_SCENES, item.id) ? translate(`demo.${item.id}`) : ''
        const labels = (DETAIL_LABELS[item.id] || []).map(key => translate(key))
        const haystack = `${title} ${desc} ${summary} ${item.keywords} ${labels.join(' ')}`.toLowerCase()
        return { item, title, desc: summary || desc, labels, haystack }
      })
      searchIndexCache.set(translate, { locale, entries })
      return entries
    }

    /**
     * Filter registered settings search entries by whitespace-separated tokens.
     */
    function filterSettingsSearch(query, translate = t, hasConnectors = true) {
      const raw = typeof query === 'string' ? query.trim().toLowerCase() : ''
      if (!raw) return []
      const tokens = raw.split(/\s+/).filter(Boolean)
      const results = []
      for (const { item, title, desc, labels, haystack } of getSearchEntries(translate)) {
        if (item.id === 'connector-monitor' && !hasConnectors) continue
        if (tokens.every((tok) => haystack.includes(tok))) {
          const targetTitle = labels.find(label => label.toLowerCase() === raw)
          results.push({ ...item, title, desc, targetTitle: targetTitle || title })
        }
      }
      return results
    }

    function highlightMatchingSetting(container, targetTitle) {
      if (!container || !targetTitle || typeof container.querySelectorAll !== 'function') return
      const nodes = container.querySelectorAll('div, span, button')
      let match = null
      for (const node of nodes) {
        if (node.children.length === 0 && (node.textContent || '').trim() === targetTitle) {
          match = node
          break
        }
      }
      if (!match) return
      const row = match.closest('[data-tweakeroo-row]')
      const target = row || match.closest('[style*="border-radius"]') || match.parentElement || match
      const header = container.querySelector('[data-tweakeroo-header]')
      target.style.scrollMarginTop = `${header ? header.offsetHeight + 28 : 0}px`
      const reduced = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches
      target.scrollIntoView?.({ behavior: reduced ? 'instant' : 'smooth', block: 'center' })
      const prevTransition = target.style.transition
      const prevShadow = target.style.boxShadow
      target.style.transition = 'box-shadow 220ms ease'
      target.style.boxShadow = `${row ? 'inset ' : ''}0 0 0 2px var(--ds-accent-primary, #2563eb)`
      setTimeout(() => {
        target.style.boxShadow = prevShadow
        setTimeout(() => { target.style.transition = prevTransition }, 240)
      }, 1400)
    }

    function createSettingsPanel(settingsStore, smoothStore, ctx, pasteStore, effortStore, notifyStore, polishStore, presetsStore, hostSync) {
      const connectors = connectorAvailability(ctx)
      if (!React || typeof React.createElement !== 'function') {
        return () => null
      }
      const h = React.createElement
      const ui = createUiPrimitives(React, typeof ReactDOM !== 'undefined' ? ReactDOM : null)
      const GeneralTab = createGeneralTab(React, ui, settingsStore, smoothStore, ctx, pasteStore, effortStore, polishStore, presetsStore)
      const NotifySoundTab = createNotifySoundTab(React, ui, notifyStore)
      const ContextRulesTab = createContextRulesTab(React, ui, settingsStore)
      const AboutDshTab = createAboutDshTab(React, ui)
      const useLayout = React.useLayoutEffect || React.useEffect

      return function TweakerooSettingsPanel() {
        useLocaleRevision(React)
        if (typeof React.useEffect === 'function') {
          React.useEffect(() => {
            hostSync?.hydrateFromHost?.()
          }, [])
        }
        const panelRef = typeof React.useRef === 'function' ? React.useRef(null) : { current: null }
        const [activeTab, setActiveTab] = typeof React.useState === 'function'
          ? React.useState('general')
          : ['general', () => {}]
        const [query, setQuery] = typeof React.useState === 'function'
          ? React.useState('')
          : ['', () => {}]
        // This panel survives internal navigation, but unmounts on leaving More Settings.
        const [expanded, setExpanded] = React.useState({})
        const disclose = (id) => ({
          id, open: expanded[id] === true,
          setOpen: (open) => setExpanded(prev => ({ ...prev, [id]: open })),
        })
        const jumpRef = React.useRef(null)
        const [storageVisited, setStorageVisited] = React.useState(false)
        const navigate = id => {
          if (id === 'storage') setStorageVisited(true)
          setQuery('')
          setActiveTab(id)
        }

        const state = typeof React.useSyncExternalStore === 'function'
          ? React.useSyncExternalStore(settingsStore.subscribe, settingsStore.getSnapshot)
          : settingsStore.getSnapshot()

        const tabs = [
          { id: 'general', label: t('tab.general') },
          { id: 'notify', label: t('tab.notify'), shortLabel: t('tab.notifyCompact') },
          { id: 'context', label: t('tab.context'), shortLabel: t('tab.contextCompact') },
          { id: 'storage', label: t('tab.storage') },
          { id: 'about', label: t('tab.about') },
        ]
        const tabLabelById = Object.fromEntries(tabs.map(tab => [tab.id, tab.label]))

        const trimmedQuery = query.trim()
        const isSearching = trimmedQuery.length > 0
        const hasConnectors = React.useSyncExternalStore
          ? React.useSyncExternalStore(connectors.subscribe, connectors.getSnapshot)
          : connectors.getSnapshot()
        const searchResults = isSearching ? filterSettingsSearch(trimmedQuery, t, hasConnectors) : []

        // Use the host's existing scroll column; adding another would trap wheel events.
        useLayout(() => {
          const panel = panelRef.current
          if (!panel) return
          const header = panel.querySelector('[data-tweakeroo-header]')
          let column = panel.parentElement
          while (column && !/^(auto|scroll|overlay)$/.test(getComputedStyle(column).overflowY)) {
            column = column.parentElement
          }
          if (!column) return
          const updateFade = () => header.toggleAttribute('data-scrolled', column.scrollTop > 0)
          if (!jumpRef.current) column.scrollTop = 0
          updateFade()
          column.addEventListener('scroll', updateFade, { passive: true })
          return () => column.removeEventListener('scroll', updateFade)
        }, [activeTab, isSearching])

        useLayout(() => {
          if (isSearching || !jumpRef.current) return
          highlightMatchingSetting(panelRef.current, jumpRef.current.targetTitle)
          jumpRef.current = null
        }, [activeTab, isSearching])

        const jumpToItem = (item) => {
          jumpRef.current = item
          if (item.tab === 'general') disclose(item.group || item.id).setOpen(true)
          navigate(item.tab)
        }

        const body = isSearching
          ? h(
            ui.SettingCard,
            null,
            searchResults.length === 0
              ? h(
                'div',
                {
                  style: {
                    padding: '18px 8px',
                    textAlign: 'center',
                    fontSize: 12.5,
                    color: 'var(--ds-text-secondary, rgba(128, 128, 128, 0.85))',
                  },
                },
                t('search.empty', { query: trimmedQuery }),
              )
              : h(
                'div',
                { style: { display: 'flex', flexDirection: 'column', gap: 4 } },
                searchResults.map((item) =>
                  h(
                    'button',
                    {
                      key: item.id,
                      type: 'button',
                      onClick: () => jumpToItem(item),
                      style: {
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 12,
                        width: '100%',
                        padding: '9px 10px',
                        borderRadius: 9,
                        border: 'none',
                        background: 'transparent',
                        color: 'inherit',
                        cursor: 'pointer',
                        textAlign: 'left',
                      },
                    },
                    h(
                      'div',
                      { style: { display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0, flex: 1 } },
                      h('div', { style: { fontSize: 13, fontWeight: 500, lineHeight: '18px' } }, item.title),
                      h(
                        'div',
                        {
                          style: {
                            fontSize: 11.5,
                            lineHeight: '16px',
                            color: 'var(--ds-text-secondary, rgba(128, 128, 128, 0.85))',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          },
                        },
                        item.desc,
                      ),
                    ),
                    h(ui.Badge, { text: tabLabelById[item.tab] || item.tab }),
                  ),
                ),
              ),
          )
          : ({ about: h(AboutDshTab), context: h(ContextRulesTab), notify: h(NotifySoundTab), general: h(GeneralTab, { state, disclose, hasConnectors }) })[activeTab]

        return h(
          'div',
          {
            ref: panelRef,
            style: {
              display: 'flex',
              flexDirection: 'column',
              paddingBottom: 4,
              color: 'var(--ds-text-primary, inherit)',
            },
          },
          h('style', null, `
            [data-tweakeroo-header] {
              container: tweakeroo-tabs / inline-size;
              position: sticky; top: 0; z-index: 5; display: flex; flex-direction: column;
              gap: 14px; padding-top: 4px; margin-bottom: 14px; background: var(--dsw-alias-bg-layer-2, Canvas);
            }
            [data-tweakeroo-header]::after {
              content: ''; position: absolute; inset: 100% 0 auto; height: 28px; pointer-events: none;
              background: inherit; transform-origin: top; transform: scaleY(.5);
              mask-image: linear-gradient(to bottom, #000, rgba(0,0,0,.9) 20%, rgba(0,0,0,.5) 50%, rgba(0,0,0,.1) 80%, transparent);
            }
            [data-tweakeroo-header][data-scrolled]::after { transform: scaleY(1); }
            [data-tweakeroo-header] [data-short-label] { display: none; }
            @container tweakeroo-tabs (max-width: 500px) {
              [data-tweakeroo-header] [role=tab] { padding-inline: 2px !important; font-size: clamp(11px, 3cqi, 13px) !important; }
            }
            @container tweakeroo-tabs (max-width: 415px) {
              [data-tweakeroo-header] [data-full-label] { display: none; }
              [data-tweakeroo-header] [data-short-label] { display: inline; }
            }
            @media (prefers-reduced-motion: reduce) {
              [data-tweakeroo-header] [role=tablist] > * { transition: none !important; }
            }
            [data-tweakeroo-header] [role=tab]:focus-visible { outline: 2px solid var(--ds-accent-primary, #4d6bfe); }
            @keyframes tweakeroo-pane-in { from { opacity: 0; transform: translateY(3px); } }
            @media (prefers-reduced-motion: no-preference) {
              [data-tweakeroo-pane]:not([hidden]) { animation: tweakeroo-pane-in .16s ease-out; }
              [data-tweakeroo-header]::after { transition: transform 180ms ease-out; }
            }
          `),
          h('div', { 'data-tweakeroo-header': '' },
            h('div',
              {
                style: {
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 12,
                  flexWrap: 'wrap',
                },
              },
              h(
                'div',
                {
                  style: {
                    display: 'flex',
                    alignItems: 'baseline',
                    gap: 8,
                    flexWrap: 'wrap',
                  },
                },
                h('div', { style: { fontSize: 16, fontWeight: 600, lineHeight: '22px' } }, t('section.label')),
                h(
                  'span',
                  {
                    style: {
                      fontSize: 11.5,
                      fontWeight: 400,
                      lineHeight: '16px',
                      color: 'var(--dsw-alias-label-tertiary, var(--ds-text-secondary, rgba(128, 128, 128, 0.72)))',
                      letterSpacing: '0.01em',
                    },
                  },
                  'powered by ',
                  h(
                    'a',
                    {
                      href: 'https://github.com/Joey0609/dsh-tweakeroo',
                      target: '_blank',
                      rel: 'noopener noreferrer',
                      style: {
                        color: 'inherit',
                        textDecoration: 'none',
                        borderBottom: '1px dashed currentColor',
                        cursor: 'pointer',
                        transition: 'color 150ms ease, opacity 150ms ease',
                      },
                      onMouseEnter: (e) => {
                        e.currentTarget.style.color = 'var(--ds-accent-primary, #4d6bfe)'
                      },
                      onMouseLeave: (e) => {
                        e.currentTarget.style.color = 'inherit'
                      },
                    },
                    'dsh-tweakeroo',
                  ),
                  typeof TWEAKEROO_VERSION === 'string' ? ` v${TWEAKEROO_VERSION}` : null,
                ),
              ),
              h(
                'div',
                {
                  style: {
                    position: 'relative',
                    display: 'inline-flex',
                    alignItems: 'center',
                    width: 'min(240px, 100%)',
                  },
                },
                h(
                  'svg',
                  {
                    width: 14,
                    height: 14,
                    viewBox: '0 0 20 20',
                    fill: 'none',
                    stroke: 'currentColor',
                    strokeWidth: 1.8,
                    strokeLinecap: 'round',
                    strokeLinejoin: 'round',
                    'aria-hidden': 'true',
                    style: {
                      position: 'absolute',
                      left: 9,
                      opacity: 0.55,
                      pointerEvents: 'none',
                    },
                  },
                  h('circle', { cx: 9, cy: 9, r: 5.5 }),
                  h('path', { d: 'M13.5 13.5L17 17' }),
                ),
                h('input', {
                  type: 'text',
                  value: query,
                  placeholder: t('search.placeholder'),
                  'aria-label': t('search.placeholder'),
                  onChange: (e) => setQuery(e.target.value),
                  onKeyDown: (e) => {
                    if (e.key === 'Escape') {
                      setQuery('')
                    } else if (e.key === 'Enter' && searchResults.length > 0) {
                      e.preventDefault()
                      jumpToItem(searchResults[0])
                    }
                  },
                  style: {
                    width: '100%',
                    boxSizing: 'border-box',
                    padding: '6px 26px 6px 28px',
                    borderRadius: 9,
                    border: '1px solid var(--ds-border-subtle, rgba(128, 128, 128, 0.25))',
                    background: 'var(--ds-surface-muted, rgba(128, 128, 128, 0.08))',
                    color: 'inherit',
                    fontSize: 12.5,
                    lineHeight: '18px',
                    outline: 'none',
                  },
                }),
                isSearching
                  ? h(
                    'button',
                    {
                      type: 'button',
                      'aria-label': t('search.clear'),
                      onClick: () => setQuery(''),
                      style: {
                        position: 'absolute',
                        right: 6,
                        width: 18,
                        height: 18,
                        padding: 0,
                        border: 'none',
                        borderRadius: '50%',
                        background: 'rgba(128, 128, 128, 0.24)',
                        color: 'inherit',
                        fontSize: 12,
                        lineHeight: 1,
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                      },
                    },
                    '×',
                  )
                  : null,
              ),
            ),
            h(ui.PillTabs, {
              tabs,
              activeId: activeTab,
              onChange: navigate,
              searching: isSearching,
            }),
          ),
          body && h('div', { key: isSearching ? 'search' : activeTab, 'data-tweakeroo-pane': '' }, body),
          storageVisited && h('div', { key: 'storage', hidden: isSearching || activeTab !== 'storage', 'data-tweakeroo-pane': '' }, h(StorageTab, { ui, ctx })),
        )
      }
    }

    // --- src/client/index.js ---
    // Client composition root for dsh-tweakeroo.




























    /**
     * Cordis client plugin entry point. Creates host-synced stores, installs enabled
     * UI/composer/workspace features, registers settings and context menu entries,
     * and returns a best-effort disposer.
     */
    function apply(ctx) {
      const rawStorage = typeof localStorage !== 'undefined' ? localStorage : undefined
      const rawWin = typeof window !== 'undefined' ? window : undefined
      const hostSync = createHostSyncedStorage(rawStorage, rawWin)
      const storage = hostSync.storage
      const win = hostSync.win
      const settingsStore = createSettingsStore(storage, win)
      const pinnedStore = createPinnedWorkspacesStore(storage, win)
      const smoothStore = createSmoothStreamStore(storage, win)
      const pasteStore = createPasteDockStore(storage, win)
      const effortStore = createEffortSliderStore(storage, win)
      const notifyStore = createNotifySoundStore(storage, win)
      const polishStore = createPromptPolishStore(storage, win)
      const presetsStore = createPromptPresetsStore(storage, win)

      // Hydrate all client preferences from Host ~/.dsh/tweakeroo.json (or seed Host on first upgrade)
      // so Desktop Electron, localhost, and LAN/mobile browsers always share identical settings.
      void hostSync.hydrateFromHost()

      ctx.effect(() => bindLocale(ctx), 'tweakeroo: locale')
      ctx.effect(() => installFullAccessShortcut(serviceOf(ctx, 'slots'), React), 'tweakeroo: permission slot')

      ctx.effect(() => {
        const disposeSort = installWorkspaceRecencySort(ctx, settingsStore, pinnedStore)
        const disposeSearch = installSessionSearch(ctx, settingsStore)
        const disposeFind = installSessionFind(ctx, settingsStore)
        const disposeArchiveDelete = installArchiveDelete(ctx, React, settingsStore)
        const disposeButtons = installWorkspacePinButtons(settingsStore, pinnedStore)
        const disposeTempBtn = installTempWorkspaceButton(ctx, settingsStore)
        const disposeSmooth = installSmoothStreamEngine(ctx, smoothStore)
        const disposePaste = installPasteDockEngine(ctx, pasteStore)
        const disposeEffort = installEffortSliderEngine(ctx, effortStore)
        const disposeNotify = installNotifySoundEngine(ctx, notifyStore)
        const disposePolish = installPromptPolishEngine(ctx, polishStore)
        const disposeSuggestions = installFollowupSuggestions(ctx, settingsStore)
        const disposeSelection = installSelectionFollowup(ctx, settingsStore)
        const disposePresets = installPromptPresetsEngine(ctx, presetsStore)
        const disposeQuickAttach = installQuickAttachButton(ctx, settingsStore)
        const disposeSmartList = installSmartList(ctx, settingsStore)
        const disposeMonitor = installConnectorMonitor(ctx, settingsStore)
        const disposeCacheHit = installCacheHitPrecision(ctx, settingsStore)
        const disposeAttachCards = installClaudeAttachmentCards(ctx, settingsStore)
        const safeDispose = (fn) => {
          if (typeof fn !== 'function') return
          try { fn() } catch { /* isolate disposer failures so remaining listeners always clean up */ }
        }
        return () => {
          safeDispose(disposeAttachCards)
          safeDispose(disposeQuickAttach)
          safeDispose(disposeSmartList)
          safeDispose(disposeMonitor)
          safeDispose(disposeCacheHit)
          safeDispose(disposePresets)
          safeDispose(disposePolish)
          safeDispose(disposeSelection)
          safeDispose(disposeSuggestions)
          safeDispose(disposeNotify)
          safeDispose(disposeEffort)
          safeDispose(disposePaste)
          safeDispose(disposeSmooth)
          safeDispose(disposeTempBtn)
          safeDispose(disposeButtons)
          safeDispose(disposeSort)
          safeDispose(disposeSearch)
          safeDispose(disposeFind)
          safeDispose(disposeArchiveDelete)
          safeDispose(() => presetsStore.dispose())
          safeDispose(() => polishStore.dispose())
          safeDispose(() => notifyStore.dispose())
          safeDispose(() => effortStore.dispose())
          safeDispose(() => pasteStore.dispose())
          safeDispose(() => smoothStore.dispose())
          safeDispose(() => pinnedStore.dispose())
          safeDispose(() => settingsStore.dispose())
          safeDispose(() => hostSync.dispose())
        }
      }, 'tweakeroo: workspace-tweaks')

      registerWorkspacePinContextMenu(ctx, settingsStore, pinnedStore)

      const slots = serviceOf(ctx, 'slots')
      if (slots && typeof slots.inject === 'function' && typeof slots.register === 'function') {
        const SettingsPanel = createSettingsPanel(settingsStore, smoothStore, ctx, pasteStore, effortStore, notifyStore, polishStore, presetsStore, hostSync)

        slots.inject('settings.section', () => {
          try {
            return slots.register(
              {
                name: 'settings.section',
                id: 'tweakeroo',
                order: 9999,
                label: () => t('section.label'),
                locale: LOCALE_NS,
              },
              SettingsPanel,
            )
          } catch (error) {
            console.warn('[dsh-tweakeroo] failed to register settings.section:', error)
            return () => {}
          }
        })

        slots.inject('plugins.bundle.config', () => {
          try {
            return slots.register(
              {
                name: 'plugins.bundle.config',
                key: 'dsh-tweakeroo',
                locale: LOCALE_NS,
              },
              (ownerProps) => {
                if (ownerProps && ownerProps.view === 'summary') return null
                return React && typeof React.createElement === 'function'
                  ? React.createElement(SettingsPanel)
                  : null
              },
            )
          } catch (error) {
            console.warn('[dsh-tweakeroo] failed to register plugins.bundle.config:', error)
            return () => {}
          }
        })
      }
    }

    exports.name = 'tweakeroo-client'
    exports.inject = ['workspaces', 'sessions', 'slots']
    exports.apply = apply
    exports.WORKSPACE_VIEW_STORAGE_KEY = WORKSPACE_VIEW_STORAGE_KEY
    exports.TWEAKEROO_SETTINGS_STORAGE_KEY = TWEAKEROO_SETTINGS_STORAGE_KEY
    exports.TWEAKEROO_PINNED_WORKSPACES_KEY = TWEAKEROO_PINNED_WORKSPACES_KEY
    exports.parseWorkspaceViewState = parseWorkspaceViewState
    exports.parseTweakerooSettings = parseTweakerooSettings
    exports.parsePinnedWorkspaces = parsePinnedWorkspaces
    exports.createSettingsStore = createSettingsStore
    exports.createPinnedWorkspacesStore = createPinnedWorkspacesStore
    exports.sortWorkspacesByRecency = sortWorkspacesByRecency
    exports.applyPinnedWorkspaceOrder = applyPinnedWorkspaceOrder
    exports.installWorkspaceRecencySort = installWorkspaceRecencySort
    exports.startTempWorkspaceSession = startTempWorkspaceSession
    exports.installTempWorkspaceButton = installTempWorkspaceButton
    exports.isTempWorkspaceSessionRow = isTempWorkspaceSessionRow
    exports.rememberTempWorkspaceRoot = rememberTempWorkspaceRoot
    exports.VIRTUAL_TEMP_WORKSPACE_ID = VIRTUAL_TEMP_WORKSPACE_ID
    exports.TWEAKEROO_SMOOTH_STREAM_KEY = TWEAKEROO_SMOOTH_STREAM_KEY
    exports.parseSmoothStreamSettings = parseSmoothStreamSettings
    exports.createSmoothStreamStore = createSmoothStreamStore
    exports.advanceRevealCount = advanceRevealCount
    exports.installSmoothStreamEngine = installSmoothStreamEngine
    exports.TWEAKEROO_PASTE_DOCK_KEY = TWEAKEROO_PASTE_DOCK_KEY
    exports.parsePasteDockSettings = parsePasteDockSettings
    exports.createPasteDockStore = createPasteDockStore
    exports.shouldInterceptPaste = shouldInterceptPaste
    exports.formatPasteBadge = formatPasteBadge
    exports.formatFieldPlaceholder = formatFieldPlaceholder
    exports.expandPastePlaceholders = expandPastePlaceholders
    exports.expandPasteDraftBeforeSubmit = expandPasteDraftBeforeSubmit
    exports.wrapKeyboardForSubmit = wrapKeyboardForSubmit
    exports.installPasteDockEngine = installPasteDockEngine
    exports.TWEAKEROO_EFFORT_SLIDER_KEY = TWEAKEROO_EFFORT_SLIDER_KEY
    exports.parseEffortSliderSettings = parseEffortSliderSettings
    exports.createEffortSliderStore = createEffortSliderStore
    exports.isOffEffort = isOffEffort
    exports.isPersistentEffort = isPersistentEffort
    exports.splitPersistentEffort = splitPersistentEffort
    exports.resolvePersistentToggleTarget = resolvePersistentToggleTarget
    exports.syncPersistentTriggerElements = syncPersistentTriggerElements
    exports.resolveEffortColor = resolveEffortColor
    exports.resolveEffortIndex = resolveEffortIndex
    exports.effortIndexFromRatio = effortIndexFromRatio
    exports.installEffortSliderEngine = installEffortSliderEngine
    exports.LOCALE_NS = LOCALE_NS
    exports.bindLocale = bindLocale
    exports.t = t
    exports.normalizeDirPath = normalizeDirPath
    exports.getTempDirButtonStates = getTempDirButtonStates
    exports.TWEAKEROO_NOTIFY_SOUND_KEY = TWEAKEROO_NOTIFY_SOUND_KEY
    exports.BUILTIN_SOUND_IDS = BUILTIN_SOUND_IDS
    exports.parseNotifySoundSettings = parseNotifySoundSettings
    exports.hasAnyNotifyOrSoundEnabled = hasAnyNotifyOrSoundEnabled
    exports.createNotifySoundStore = createNotifySoundStore
    exports.classifyPendingInteraction = classifyPendingInteraction
    exports.computeUnreadBadgeCount = computeUnreadBadgeCount
    exports.installNotifySoundEngine = installNotifySoundEngine
    exports.playNotificationSound = playNotificationSound
    exports.requestTaskbarBadgeDemo = requestTaskbarBadgeDemo
    exports.filterSettingsSearch = filterSettingsSearch
    exports.SETTINGS_SEARCH_INDEX = SETTINGS_SEARCH_INDEX
    exports.TWEAKEROO_PROMPT_POLISH_KEY = TWEAKEROO_PROMPT_POLISH_KEY
    exports.parsePromptPolishSettings = parsePromptPolishSettings
    exports.createPromptPolishStore = createPromptPolishStore
    exports.installPromptPolishEngine = installPromptPolishEngine
    exports.BUILTIN_PROMPT_PRESETS = BUILTIN_PROMPT_PRESETS
    exports.TWEAKEROO_PROMPT_PRESETS_KEY = TWEAKEROO_PROMPT_PRESETS_KEY
    exports.parsePromptPresetsSettings = parsePromptPresetsSettings
    exports.createPromptPresetsStore = createPromptPresetsStore
    exports.buildMergedPresetList = buildMergedPresetList
    exports.filterPromptPresets = filterPromptPresets
    exports.installPromptPresetsEngine = installPromptPresetsEngine
    exports.installQuickAttachButton = installQuickAttachButton
    exports.resolveAttachmentBadge = resolveAttachmentBadge
    exports.formatAttachmentSize = formatAttachmentSize
    exports.installClaudeAttachmentCards = installClaudeAttachmentCards
    exports.extractLocalizedReleaseBody = extractLocalizedReleaseBody
    exports.parseReleaseMarkdown = parseReleaseMarkdown
    exports.createHostSyncedStorage = createHostSyncedStorage
    exports.SYNCED_PREF_KEYS = SYNCED_PREF_KEYS

    return module.exports;
  }
});
