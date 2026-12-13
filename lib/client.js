// Built entry for dsh-tweakeroo browser client half (DSH __ModuleLoader__ format).
// Do not edit directly — edit files under src/client/ and run `node scripts/build.mjs`.
window.__ModuleLoader__.load({
  id: "dsh-tweakeroo",
  factory: (require) => {
    var module = { exports: {} };
    var exports = module.exports;

    let React = null;
    try {
      const mod = typeof require === "function" ? require("react") : null;
      React = mod && mod.default ? mod.default : mod;
    } catch {
      React = null;
    }

    // --- src/client/services.js ---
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

    function apiOrigin(win) {
      const w = win ?? (typeof window !== 'undefined' ? window : undefined)
      return typeof w?.location?.origin === 'string' && w.location.origin !== 'null'
        ? w.location.origin
        : ''
    }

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
      'tab.general': '基础微调',
      'tab.notify': '通知与提示音',
      'tab.smooth': '流式体验',
      'tab.context': '上下文注入',
      'tab.archive': '归档清理',

      // General tab
      'general.recentSort.title': '工作区按最新会话排序',
      'general.recentSort.desc': '最近更新模式下按最新会话排序，手动排序不受影响。',
      'general.pinButton.title': '工作区文件夹置顶按钮',
      'general.pinButton.desc': '在文件夹行和右键菜单添加置顶按钮，置顶项固定顶部。',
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

      'general.paste.title': '大段粘贴转附件（Paste Dock）',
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

      'general.effort.title': '推理等级连续滑条（Effort Slider）',
      'general.effort.desc': '在模型菜单推理等级下方展示星空胶囊滑条，支持点击与拖拽切换。',
      'general.effort.style': '滑轨视觉风格',
      'general.effort.styleDesc': '切换星空胶囊风格。',
      'general.effort.style.codex': '默认星云',
      'general.effort.style.mosaic': '马赛克',
      'general.effort.style.neon': '霓虹',
      'general.effort.style.aurora': '极光',
      'general.effort.knob': '滑块形状',
      'general.effort.knobDesc': '切换白色滑块块体的外形。',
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

      'general.timeCtx.title': '移除 time-context 注入',
      'general.timeCtx.desc': '移除每步自动注入的时间上下文，稳定提示词前缀缓存。',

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
      'context.timeCtx.desc': '阻止每步注入时间上下文，减少提示词前缀抖动。',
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
      'archive.enabled.title': '定时自动清理已归档会话',
      'archive.enabled.desc': '按间隔清理过期归档，不触碰活跃会话。',
      'archive.dryRun.title': '演练模式（dryRun）',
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
      'notify.sounds.triggerDesc': '始终播放或仅窗口未聚焦时播放。',
      'notify.sounds.triggerAlways': '始终播放',
      'notify.sounds.triggerUnfocused': '仅未聚焦时',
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
      'lan.desc': '开放到局域网，手机连接同一 Wi-Fi 扫码即可访问。',
      'lan.scanHint': '手机扫码打开',
      'lan.copyTip': '点击复制地址',
      'lan.copied': '已复制',
      'lan.portTitle': '监听端口',
      'lan.portDesc': '默认 3081，被占用时依次顺延（{range}）。',
      'lan.portFallbackUsed': '端口 {preferred} 已被占用，已自动回退到 {bound}。',
      'lan.applyPort': '保存',
      'lan.portSaved': '端口已更新为 {port}',
      'lan.passwordTitle': '页面密码',
      'lan.passwordEnabled': '已开启密码验证，访问页面前需先输入密码。',
      'lan.passwordDisabled': '未设置密码，扫码后直接进入。',
      'lan.passwordPlaceholder': '输入新密码',
      'lan.savePassword': '设置',
      'lan.clearPassword': '清除',
      'lan.passwordSaved': '访问密码已更新，旧会话需重新验证。',
      'lan.passwordCleared': '已清除访问密码。',

      // Settings search
      'search.placeholder': '搜索设置项…',
      'search.clear': '清除搜索',
      'search.empty': '未找到与「{query}」匹配的设置项。',
    })

    // --- src/client/locales/en.js ---
    // English (en) locale dictionary for dsh-tweakeroo.

    const LOCALE_EN = Object.freeze({
      'section.label': 'More Settings',
      'tab.general': 'General',
      'tab.notify': 'Notifications & Sounds',
      'tab.smooth': 'Smooth Stream',
      'tab.context': 'Context Rules',
      'tab.archive': 'Archive Cleaner',

      // General tab
      'general.recentSort.title': 'Sort Workspaces by Latest Session',
      'general.recentSort.desc': 'Sort by latest session in "Recently updated" mode; manual order unchanged.',
      'general.pinButton.title': 'Workspace Folder Pin Button',
      'general.pinButton.desc': 'Add pin controls to folder rows and context menus.',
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

      'general.timeCtx.title': 'Remove time-context Injection',
      'general.timeCtx.desc': 'Strip per-step time-context to keep prompt prefixes stable.',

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
      'context.timeCtx.desc': 'Strip per-step time-context to reduce prompt churn.',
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
      'notify.sounds.triggerDesc': 'Play always or only when unfocused.',
      'notify.sounds.triggerAlways': 'Always',
      'notify.sounds.triggerUnfocused': 'Unfocused Only',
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
      'lan.desc': 'Expose to local Wi-Fi for phone/tablet access via QR code.',
      'lan.scanHint': 'Scan with phone to open',
      'lan.copyTip': 'Click to copy URL',
      'lan.copied': 'Copied',
      'lan.portTitle': 'Listen Port',
      'lan.portDesc': 'Defaults to 3081, auto-fallback across {range} if busy.',
      'lan.portFallbackUsed': 'Port {preferred} was busy; automatically fell back to {bound}.',
      'lan.applyPort': 'Save',
      'lan.portSaved': 'Port updated to {port}',
      'lan.passwordTitle': 'Page Password',
      'lan.passwordEnabled': 'Password protection active before opening the page.',
      'lan.passwordDisabled': 'No password set; scan opens directly.',
      'lan.passwordPlaceholder': 'New password',
      'lan.savePassword': 'Set',
      'lan.clearPassword': 'Clear',
      'lan.passwordSaved': 'Password updated; existing sessions must re-verify.',
      'lan.passwordCleared': 'Page password cleared.',

      // Settings search
      'search.placeholder': 'Search settings…',
      'search.clear': 'Clear search',
      'search.empty': 'No settings matching "{query}".',
    })

    // --- src/client/i18n.js ---
    // Official DSH ctx.locale i18n bridge for dsh-tweakeroo.
    // Registers 'tweakeroo' namespace with { zh, en } and subscribes reactively to locale switches.



    const LOCALE_NS = 'tweakeroo'

    let activeLocaleService = null
    let boundTranslate = null

    function interpolate(template, vars) {
      if (!vars || typeof vars !== 'object') return template
      return String(template).replace(/\{(\w+)\}/g, (_, k) => (k in vars ? String(vars[k]) : `{${k}}`))
    }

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

    function useLocaleRevision(R) {
      if (!R || typeof R.useSyncExternalStore !== 'function' || !activeLocaleService || typeof activeLocaleService.subscribe !== 'function') {
        return 0
      }
      return R.useSyncExternalStore(
        (cb) => activeLocaleService.subscribe(cb),
        () => activeLocaleService.getSnapshot?.()?.revision ?? 0,
      )
    }

    // --- src/client/stores/settings-store.js ---
    // Local + host-synced settings store for dsh-tweakeroo.

    const WORKSPACE_VIEW_STORAGE_KEY = 'dsh.workspace.view.v5'
    const TWEAKEROO_SETTINGS_STORAGE_KEY = 'dsh-tweakeroo:settings'
    const HOST_SETTINGS_ROUTE = '/plugins/tweakeroo/settings'

    const DEFAULT_VIEW_STATE = Object.freeze({
      groupBy: 'workspace',
      orderBy: 'updated',
      archivedFilter: 'default',
    })

    const DEFAULT_TWEAKS = Object.freeze({
      workspaceRecentSort: false,
      workspacePinButton: false,
      removeTimeContext: false,
      tempWorkspaceSession: false,
    })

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
        return {
          workspaceRecentSort: typeof parsed.workspaceRecentSort === 'boolean'
            ? parsed.workspaceRecentSort
            : DEFAULT_TWEAKS.workspaceRecentSort,
          workspacePinButton: typeof parsed.workspacePinButton === 'boolean'
            ? parsed.workspacePinButton
            : DEFAULT_TWEAKS.workspacePinButton,
          removeTimeContext: typeof parsed.removeTimeContext === 'boolean'
            ? parsed.removeTimeContext
            : DEFAULT_TWEAKS.removeTimeContext,
          tempWorkspaceSession: typeof parsed.tempWorkspaceSession === 'boolean'
            ? parsed.tempWorkspaceSession
            : DEFAULT_TWEAKS.tempWorkspaceSession,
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

      function persistLocal(next) {
        if (storage && typeof storage.setItem === 'function') {
          try {
            storage.setItem(TWEAKEROO_SETTINGS_STORAGE_KEY, JSON.stringify(next))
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

      function applyPartial(partial) {
        if (disposed || !partial || typeof partial !== 'object') return
        const next = {
          workspaceRecentSort: typeof partial.workspaceRecentSort === 'boolean'
            ? partial.workspaceRecentSort
            : current.workspaceRecentSort,
          workspacePinButton: typeof partial.workspacePinButton === 'boolean'
            ? partial.workspacePinButton
            : current.workspacePinButton,
          removeTimeContext: typeof partial.removeTimeContext === 'boolean'
            ? partial.removeTimeContext
            : current.removeTimeContext,
          tempWorkspaceSession: typeof partial.tempWorkspaceSession === 'boolean'
            ? partial.tempWorkspaceSession
            : current.tempWorkspaceSession,
        }
        if (
          next.workspaceRecentSort === current.workspaceRecentSort
          && next.workspacePinButton === current.workspacePinButton
          && next.removeTimeContext === current.removeTimeContext
          && next.tempWorkspaceSession === current.tempWorkspaceSession
        ) {
          return
        }
        current = next
        persistLocal(current)
        emit()
      }

      async function syncFromHost() {
        const payload = await apiGet(HOST_SETTINGS_ROUTE, fetchFn, win)
        if (payload && payload.ok && payload.settings && typeof payload.settings === 'object') {
          applyPartial(payload.settings)
        }
      }

      async function pushHostSetting(patch) {
        const payload = await apiPost(HOST_SETTINGS_ROUTE, patch, fetchFn, win)
        if (payload && payload.ok && payload.settings && typeof payload.settings === 'object') {
          applyPartial(payload.settings)
        }
      }

      function setSetting(key, value) {
        if (current[key] === value) return
        current = { ...current, [key]: value }
        persistLocal(current)
        emit()
        if (key === 'removeTimeContext') {
          void pushHostSetting({ removeTimeContext: Boolean(value) })
        }
      }

      const onStorage = (event) => {
        if (event?.key !== TWEAKEROO_SETTINGS_STORAGE_KEY) return
        applyPartial(parseTweakerooSettings(event.newValue))
      }
      win?.addEventListener?.('storage', onStorage)

      void syncFromHost()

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

    // --- src/client/stores/pinned-store.js ---
    // Pinned workspaces local store for dsh-tweakeroo.

    const TWEAKEROO_PINNED_WORKSPACES_KEY = 'dsh-tweakeroo:pinned-workspaces'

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

    // --- src/client/tweaks/workspace-sort.js ---
    // Workspace recency sorting + pinned workspace ordering wrapper on workspaces.list.
    //
    // Zero-cost when disabled: when both `workspaceRecentSort` and `workspacePinButton`
    // are OFF (the default), nothing is patched and no subscriptions are held.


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

    function sortWorkspacesByRecency(items, sessionList, archivedSessionIds, viewState) {
      if (!Array.isArray(items) || items.length <= 1) return items
      if (viewState?.orderBy !== 'updated') return items
      const byId = sessionList?.byId
      if (!byId || typeof byId !== 'object') return items

      const archivedSet = new Set(Array.isArray(archivedSessionIds) ? archivedSessionIds : [])
      const archivedFilter = viewState.archivedFilter ?? 'default'
      const currentId = currentRowSessionId(sessionList)

      const rankByWorkspaceId = new Map()
      for (const workspace of items) {
        let latest = Number.NEGATIVE_INFINITY
        const sessionIds = Array.isArray(workspace?.sessionIds) ? workspace.sessionIds : []
        for (const id of sessionIds) {
          const summary = byId[id]
          if (!isSessionVisible(summary, currentId, archivedSet, archivedFilter)) continue
          const updatedAt = typeof summary.updatedAt === 'number' && Number.isFinite(summary.updatedAt)
            ? summary.updatedAt
            : Number.NEGATIVE_INFINITY
          if (updatedAt > latest) latest = updatedAt
        }
        rankByWorkspaceId.set(workspace.workspaceId, latest)
      }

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
          if (!Number.isFinite(ownRank)) continue
          const visited = new Set([workspace.workspaceId])
          let parentId = parentById.get(workspace.workspaceId)
          while (parentId !== undefined && !visited.has(parentId)) {
            visited.add(parentId)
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
        rank: rankByWorkspaceId.get(workspace.workspaceId) ?? Number.NEGATIVE_INFINITY,
      }))

      indexed.sort((a, b) => {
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
        return s.workspaceRecentSort === true || s.workspacePinButton === true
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
          if (s.workspaceRecentSort === true && currentViewState.orderBy === 'updated') {
            orderedItems = sortWorkspacesByRecency(
              orderedItems,
              sessionList.getSnapshot(),
              raw.archivedSessionIds,
              currentViewState,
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
          if (patchDisposed || settingsStore.getSnapshot().workspaceRecentSort !== true || currentViewState.orderBy !== 'updated') {
            return
          }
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
          }, 150)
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

    // --- src/client/tweaks/workspace-pin-ui.js ---
    // Workspace folder pin button DOM enhancer and context menu registration.
    //
    // Zero-cost when disabled: attaches NO MutationObserver while `workspacePinButton` is OFF.
    // Uses debounced macrotask scheduling and pauses observer during own writes so it can never freeze UI.


    const PIN_ICON_OUTLINE_SVG = '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5.5 2.5h5l-.6 3.7 1.85 1.85a.5.5 0 0 1-.35.85H4.6a.5.5 0 0 1-.35-.85L6.1 6.2 5.5 2.5Z"/><path d="M8 8.9V13.8"/></svg>'
    const PIN_ICON_FILLED_SVG = '<svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor" stroke="currentColor" stroke-width="1.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5.5 2.5h5l-.6 3.7 1.85 1.85a.5.5 0 0 1-.35.85H4.6a.5.5 0 0 1-.35-.85L6.1 6.2 5.5 2.5Z"/><path d="M8 8.9V13.8" fill="none" stroke-width="1.4"/></svg>'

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
          `.${BTN_CLASS} {`,
          '  display: inline-flex; align-items: center; justify-content: center;',
          '  width: 22px; height: 22px; padding: 0; border: none; border-radius: 6px;',
          '  background: transparent; color: var(--ds-text-secondary, currentColor);',
          '  cursor: pointer; flex-shrink: 0; transition: background-color 120ms ease, color 120ms ease;',
          '}',
          `.${BTN_CLASS}:hover { background: var(--ds-surface-hover, rgba(128, 128, 128, 0.14)); color: var(--ds-text-primary, currentColor); }`,
          `.${BTN_CLASS}[data-pinned="true"] { color: var(--ds-accent-primary, var(--ds-color-primary, #2563eb)); }`,
          '[data-row-key^="workspace:"][data-tweakeroo-pinned="true"] { position: relative; }',
          '[data-row-key^="workspace:"][data-tweakeroo-pinned="true"]::before {',
          '  content: ""; position: absolute; left: 2px; top: 50%; transform: translateY(-50%);',
          '  width: 3px; height: 12px; border-radius: 99px;',
          '  background: var(--ds-accent-primary, var(--ds-color-primary, #2563eb));',
          '}',
        ].join('\n')
        document.head?.appendChild(style)
      }

      function removeStyle() {
        document.head?.querySelectorAll(`style[${STYLE_ATTR}]`).forEach(el => el.remove())
      }

      function removeAllInjected() {
        document.querySelectorAll(`.${BTN_CLASS}`).forEach(el => el.remove())
        document.querySelectorAll('[data-tweakeroo-pinned]').forEach(el => el.removeAttribute('data-tweakeroo-pinned'))
      }

      function observeRoot() {
        if (!observer || disposed || settingsStore.getSnapshot().workspacePinButton !== true) return
        const target = document.querySelector('aside, nav') || document.body
        if (!target) return
        try {
          observer.observe(target, { childList: true, subtree: true })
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
            if (!workspaceId) continue

            const pinned = pinnedStore.isPinned(workspaceId)
            if (pinned) row.setAttribute('data-tweakeroo-pinned', 'true')
            else row.removeAttribute('data-tweakeroo-pinned')

            const spans = [...row.children].filter(el => el.tagName === 'SPAN')
            const actionsSpan = spans.length > 0 ? spans[spans.length - 1] : null
            if (!actionsSpan) continue

            let btn = actionsSpan.querySelector(`.${BTN_CLASS}`)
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
              actionsSpan.insertBefore(btn, actionsSpan.firstChild)
            }
            btn.setAttribute('data-workspace-id', workspaceId)
            btn.setAttribute('data-pinned', pinned ? 'true' : 'false')
            const label = pinned ? t('pin.unpin') : t('pin.action')
            btn.setAttribute('aria-label', label)
            btn.setAttribute('title', label)
            const expectedSvg = pinned ? PIN_ICON_FILLED_SVG : PIN_ICON_OUTLINE_SVG
            if (btn.innerHTML !== expectedSvg) btn.innerHTML = expectedSvg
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
            observer = new MutationObserver(() => { scheduleSync(180) })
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

    // --- src/client/tweaks/temp-workspace-ui.js ---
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

    function isTempWorkspaceSessionRow(row, sessionId) {
      const id = sessionId || row?.id
      if (id && knownTempSessionIds.has(id)) return true
      const cwd = typeof row?.cwd === 'string' ? normalizePathForMatch(row.cwd) : ''
      if (!cwd) return false
      if (cwd.includes('/.dsh/tweakeroo/temp-workspaces/')) return true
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

    async function startTempWorkspaceSession(ctx, fetchFn, win) {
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
      const uiWorkspace = serviceOf(ctx, 'uiWorkspace')
      if (uiWorkspace && typeof uiWorkspace.openSession === 'function') {
        uiWorkspace.openSession(sessionId)
      }
      return { sessionId, cwd: allocated.cwd }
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
        const candidates = document.querySelectorAll('[role="menuitem"], [role="option"], button')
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
        iconSpan.innerHTML = CLOSE_ICON_SVG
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
          // Already in a blank temp-workspace session -> keep it active without spawning a duplicate.
          const current = getCurrentMainSessionRow(ctx)
          if (current && current.blank === true && isTempWorkspaceSessionRow(current, current.id)) {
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

    // --- src/client/tweaks/smooth-stream-engine.js ---
    // Standalone built-in smooth-streaming engine for dsh-tweakeroo.
    // Inspired by dsh-smooth-stream & SpookySandwich/dsh-plugin-smooth-stream:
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

    function parseSmoothStreamSettings(raw) {
      if (typeof raw !== 'string' || raw.trim() === '') return { ...DEFAULT_SMOOTH_STREAM_SETTINGS }
      try {
        const p = JSON.parse(raw)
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
        const next = parseSmoothStreamSettings(JSON.stringify({ ...current, ...patch }))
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

    function ensureFadeStylesheet() {
      if (typeof document === 'undefined' || !document.head) return
      if (document.head.querySelector(`style[${FADE_STYLE_ATTR}]`)) return
      const rules = []
      for (let i = 0; i < FADE_BUCKETS; i++) {
        const t = i / (FADE_BUCKETS - 1)
        // Logarithmic ease-out alpha curve for silky word emergence.
        const alphaPct = (Math.log1p(t * 9) / Math.log(10) * 100).toFixed(2)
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
        const tailIdRef = React.useRef(`${node?.id ?? ''}:${tailIndex}`)
        const [, setTick] = React.useState(0)
        const rootRef = React.useRef(null)
        const prevStreamingRef = React.useRef(streaming)

        const currentTailId = `${node?.id ?? ''}:${tailIndex}`
        if (tailIdRef.current !== currentTailId) {
          tailIdRef.current = currentTailId
          shownRef.current = activeSmoothing ? 0 : targetText.length
        } else if (!activeSmoothing || targetText.length < shownRef.current) {
          shownRef.current = targetText.length
        }

        // 1. Adaptive rAF typewriter pacing.
        React.useEffect(() => {
          if (!activeSmoothing || shownRef.current >= targetText.length) return
          let rafId = 0
          let lastTs = performance.now()

          const step = (ts) => {
            const dt = ts - lastTs
            lastTs = ts
            const nextShown = advanceRevealCount(shownRef.current, targetText.length, dt, prefs.preset)
            if (nextShown !== shownRef.current) {
              shownRef.current = nextShown
              setTick((n) => (n + 1) % 1000000)
            }
            if (prefs.controlScroll && rootRef.current) {
              const scroller = findScrollContainer(rootRef.current)
              if (scroller) {
                const distFromBottom = scroller.scrollHeight - scroller.clientHeight - scroller.scrollTop
                // Only glide if the user hasn't scrolled away (> 140px up).
                if (distFromBottom > 2 && distFromBottom < 140) {
                  scroller.scrollTop += Math.max(1, distFromBottom * 0.25)
                }
              }
            }
            if (shownRef.current < targetText.length) {
              rafId = requestAnimationFrame(step)
            }
          }

          rafId = requestAnimationFrame(step)
          return () => { if (rafId) cancelAnimationFrame(rafId) }
        }, [activeSmoothing, targetText, prefs.preset, prefs.controlScroll])

        // 2. Logarithmic fade via CSS Custom Highlight API on tail text node.
        React.useEffect(() => {
          if (!activeSmoothing || !prefs.logarithmicFade) return
          if (typeof CSS === 'undefined' || !CSS.highlights || typeof Highlight !== 'function') return
          const root = rootRef.current
          if (!root) return
          ensureFadeStylesheet()

          // Find the last non-empty text node inside the streamed block.
          const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
          let lastTextNode = null
          let cur = walker.nextNode()
          while (cur) {
            if (cur.nodeValue && cur.nodeValue.length > 0) lastTextNode = cur
            cur = walker.nextNode()
          }
          if (!lastTextNode) return

          const len = lastTextNode.nodeValue.length
          const fadeChars = Math.min(len, 18)
          if (fadeChars <= 0) return

          const start = performance.now()
          let rafId = 0
          const animateFade = (ts) => {
            const elapsed = ts - start
            const progress = Math.min(1, elapsed / FADE_DURATION_MS)
            for (let b = 0; b < FADE_BUCKETS; b++) {
              try { CSS.highlights.delete(`tweakeroo-fade-${b}`) } catch { /* ignore */ }
            }
            if (progress < 1 && lastTextNode.isConnected) {
              const bucket = Math.min(FADE_BUCKETS - 1, Math.floor(progress * (FADE_BUCKETS - 1)))
              try {
                const range = document.createRange()
                range.setStart(lastTextNode, Math.max(0, len - fadeChars))
                range.setEnd(lastTextNode, len)
                CSS.highlights.set(`tweakeroo-fade-${bucket}`, new Highlight(range))
              } catch {
                // Ignore detached range errors.
              }
              rafId = requestAnimationFrame(animateFade)
            }
          }
          rafId = requestAnimationFrame(animateFade)
          return () => { if (rafId) cancelAnimationFrame(rafId) }
        }, [activeSmoothing, prefs.logarithmicFade, shownRef.current])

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

    // --- src/client/tweaks/paste-dock-engine.js ---
    // Built-in Paste Dock engine for dsh-tweakeroo (inspired by drscrewdriver/dsh-paste-dock).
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

    function parsePasteDockSettings(raw) {
      if (typeof raw !== 'string' || raw.trim() === '') return { ...DEFAULT_PASTE_DOCK_SETTINGS }
      try {
        const p = JSON.parse(raw)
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
        const next = parsePasteDockSettings(JSON.stringify({ ...current, ...patch }))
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
      if (typeof Proxy === 'function') {
        return new Proxy(kb, {
          get(target, prop) {
            if (prop === 'submit') {
              return (mode, trigger) => {
                try { onBeforeSubmit?.() } catch { /* never block send */ }
                return target.submit(mode, trigger)
              }
            }
            const value = Reflect.get(target, prop, target)
            return typeof value === 'function' ? value.bind(target) : value
          },
        })
      }
      const wrapped = Object.create(kb)
      wrapped.submit = (mode, trigger) => {
        try { onBeforeSubmit?.() } catch { /* never block send */ }
        return kb.submit(mode, trigger)
      }
      return wrapped
    }

    function expandPastePlaceholders(draft, entries, submitMode = 'inline') {
      if (typeof draft !== 'string' || !Array.isArray(entries) || entries.length === 0) return draft
      let result = draft
      for (const entry of entries) {
        if (!entry || typeof entry.badge !== 'string' || entry.badge === '') continue
        if (!result.includes(entry.badge)) continue
        const replacement = submitMode === 'file-path'
          ? `【字段${entry.fieldIndex ?? 1}：${entry.filePath || entry.relPath || entry.filename}】`
          : String(entry.text ?? '')
        result = result.split(entry.badge).join(replacement)
      }
      return result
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

      function replaceBadgeInActiveComposer(badge, replacement) {
        const bridge = activeBridge
        if (bridge && bridge.inputActions && typeof bridge.inputActions.setDraft === 'function' && typeof bridge.getDraft === 'function') {
          const cur = bridge.getDraft()
          const idx = cur.indexOf(badge)
          if (idx !== -1) {
            const next = cur.slice(0, idx) + replacement + cur.slice(idx + badge.length)
            bridge.inputActions.setDraft(next)
            return true
          }
        }
        replaceTextFallback(activeComposerEl, badge, replacement)
        return false
      }

      function removeEntry(sessionKey, entry) {
        if (!replaceBadgeInActiveComposer(`${entry.badge} `, '')) {
          replaceBadgeInActiveComposer(entry.badge, '')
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
          'color:var(--dsw-alias-text-primary, var(--ds-text-primary, #111827));',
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
          replaceBadgeInActiveComposer(entry.badge, textarea.value)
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
          if (res && res.ok && res.item) {
            const updated = getEntries(sessionKey).map((item) =>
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
            closeModal()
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
                  color: 'var(--dsw-alias-text-primary, var(--ds-text-primary, inherit))',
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
                    ? `字段${entry.fieldIndex} · ${entry.ext && entry.ext !== 'txt' ? `.${entry.ext}` : t('paste.subtitle')}`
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
              if (curList.length > 0 && props?.inputActions && typeof props.inputActions.setDraft === 'function') {
                const curDraft = draftRef.current || ''
                const modeSetting = pasteStore.getSnapshot().submitMode
                const expanded = expandPastePlaceholders(curDraft, curList, modeSetting)
                if (expanded !== curDraft) {
                  props.inputActions.setDraft(expanded)
                }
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
        const sessionKey = activeBridge?.sessionKey || '__default__'
        const cwd = currentSessionCwd(ctx)
        const res = await apiPost(PASTE_DOCK_API, { action: 'save', text, cwd })
        if (!res || !res.ok || !res.item) {
          // Fallback: insert raw text if host save fails so the user never loses clipboard data.
          insertIntoComposer(text, capturedSpan, composer)
          return
        }
        const existing = getEntries(sessionKey)
        const usedIndices = new Set(existing.map((e) => e.fieldIndex).filter((n) => typeof n === 'number'))
        let fieldIndex = 1
        while (usedIndices.has(fieldIndex)) fieldIndex++
        const badge = formatFieldPlaceholder(fieldIndex)
        insertIntoComposer(badge, capturedSpan, composer)
        setEntries(sessionKey, [...existing, { ...res.item, fieldIndex, badge, text }])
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

    // --- src/client/tweaks/effort-slider-engine.js ---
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
      knobShape: 'pill',   // particle / knob style option: 'pill' (dot) | 'circle' (spark) | 'diamond'
      accent: 'violet',    // 'violet' (default nebula) | 'cyan' | 'pink' | 'amber'
      starfield: true,
    })

    const STYLE_ATTR = 'data-dsh-tweakeroo-effort-style'
    const TRACK_ATTR = 'data-dsh-tweakeroo-effort-track'
    const WIDGET_CLASS = 'dsh-tweakeroo-effort-widget'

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
    const VALID_KNOBS = new Set(['pill', 'circle', 'diamond'])
    const VALID_ACCENTS = new Set(['violet', 'cyan', 'pink', 'amber'])

    function parseEffortSliderSettings(raw) {
      if (typeof raw !== 'string' || raw.trim() === '') return { ...DEFAULT_EFFORT_SLIDER_SETTINGS }
      try {
        const p = JSON.parse(raw)
        if (!p || typeof p !== 'object') return { ...DEFAULT_EFFORT_SLIDER_SETTINGS }
        return {
          enabled: p.enabled === true,
          style: VALID_STYLES.has(p.style) ? p.style : DEFAULT_EFFORT_SLIDER_SETTINGS.style,
          knobShape: VALID_KNOBS.has(p.knobShape) ? p.knobShape : DEFAULT_EFFORT_SLIDER_SETTINGS.knobShape,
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
      const fillRadius = `border-radius:${KNOB_RADIUS}px 0 0 ${KNOB_RADIUS}px`
      const style = document.createElement('style')
      style.setAttribute(STYLE_ATTR, '1')
      style.textContent = [
        `.${WIDGET_CLASS}{box-sizing:border-box;width:100%;padding:2px 10px 8px 10px;user-select:none;-webkit-user-select:none;touch-action:none}`,
        `.tces-track{position:relative;box-sizing:border-box;width:100%;height:${TRACK_HEIGHT}px;border-radius:999px;background:var(--dsw-alias-border-l1,rgba(32,34,44,.86));cursor:pointer;touch-action:none;user-select:none;transition:box-shadow 200ms ease}`,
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
        `.${WIDGET_CLASS}[data-stars-off="1"] .tces-stars,.${WIDGET_CLASS}[data-stars-off="1"] .tces-energy-sweep{opacity:0 !important}`,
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
      document.head.appendChild(style)
    }

    function removeEffortStyles() {
      if (typeof document === 'undefined') return
      document.head?.querySelectorAll(`style[${STYLE_ATTR}]`).forEach((el) => el.remove())
      document.querySelectorAll(`.${WIDGET_CLASS}`).forEach((el) => el.remove())
      document.querySelectorAll(`[${TRACK_ATTR}]`).forEach((el) => el.removeAttribute(TRACK_ATTR))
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
      return { provider: sel.provider, model: sel.model, currentEffort, efforts, effortLabels }
    }

    const EFFORT_ROW_LABEL_RE = /^(推理等级|推理深度|思考等级|思考深度|Reasoning effort|Thinking effort|Effort|強度|推論の強さ|Esfuerzo)$/i
    const EFFORT_ROW_PREFIX_RE = /^(推理等级|推理深度|思考等级|思考深度|Reasoning effort|Thinking effort|Effort|強度|推論の強さ|Esfuerzo)/i

    function findEffortMenuRow() {
      const items = document.querySelectorAll('[role="menuitem"], button')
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

    function setElementAnimRate(el, rate) {
      if (!el || typeof el.getAnimations !== 'function') return
      try {
        const anims = el.getAnimations()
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

    function triggerMaxBurst(burstEl, pct) {
      if (!burstEl) return
      burstEl.style.left = knobOffsetOf(pct)
      const sparks = burstEl.children
      for (let i = 0; i < sparks.length; i++) {
        const y = (i - 2) * 5
        const x = -42 + Math.abs(i - 2) * 12
        playOneShotAnim(sparks[i], [
          { transform: 'translate(0,0) scale(.55)', opacity: 0 },
          { transform: `translate(${x * 0.22}px,${y * 0.22}px) scale(1)`, opacity: 1, offset: 0.1 },
          { transform: `translate(${x * 0.76}px,${y * 0.76}px) scale(.88)`, opacity: 0.95, offset: 0.48 },
          { transform: `translate(${x}px,${y}px) scale(.38)`, opacity: 0 },
        ], 520 - 16 * Math.abs(i - 2))
      }
    }

    function buildStarfieldWidget() {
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
        farStars.push(fs)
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
        stars.push({ el: starEl, dot, rank: i, baseBrightness })
      }

      starsLayer.addEventListener('animationiteration', (ev) => {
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

      widget.appendChild(track)
      widget._parts = {
        track,
        visuals,
        fill,
        energy,
        starsLayer,
        stars,
        farStars,
        burstPlane,
        burst,
        knobMotion,
        lastIdx: null,
      }
      return widget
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

      function paintWidget(widget, valueSpan, efforts, idx, ratioOverride, effortLabels) {
        const parts = widget._parts
        if (!parts) return
        const cfg = effortStore.getSnapshot()
        const pal = ACCENT_PALETTES[cfg.accent] ?? ACCENT_PALETTES.violet
        const effort = efforts[idx]
        const pct = typeof ratioOverride === 'number'
          ? clamp01(ratioOverride)
          : progressForIndex(idx, efforts.length, effort)
        const isOff = isOffEffort(effort) && pct < 0.05
        const energy = isOff ? 0 : energyFor(pct)
        const starsEnabled = cfg.starfield !== false && !isOff && pct > 0.05
        const offset = knobOffsetOf(pct)

        widget.setAttribute('data-energy', energy > 0 ? '1' : '0')
        widget.setAttribute('data-stars-off', starsEnabled ? '0' : '1')
        widget.setAttribute('data-twinkle', starsEnabled ? '1' : '0')
        widget.setAttribute('data-knob', cfg.knobShape || 'circle')
        widget.style.setProperty('--tces-energy', energy.toFixed(3))
        widget.style.setProperty('--tces-glow', pal.glowRgb)

        parts.visuals.style.setProperty('--tces-fill-edge', isOff ? '0px' : offset)
        parts.burstPlane.style.setProperty('--tces-live-knob', offset)
        parts.fill.style.backgroundImage = fillBackgroundFor(pct, pal)
        parts.energy.style.backgroundImage = pal.energyGrad
        parts.knobMotion.style.transform = `translateX(${(pct * 100).toFixed(3)}%)`

        // Tick marks for each effort level (only show unreached ticks subtly)
        parts.track.querySelectorAll('.tces-tick').forEach((n) => n.remove())
        if (efforts.length > 1) {
          for (let i = 0; i < efforts.length; i++) {
            const p = i / (efforts.length - 1)
            if (p <= pct + 0.01) continue
            const tick = document.createElement('span')
            tick.className = 'tces-tick'
            tick.style.left = knobOffsetOf(p)
            parts.track.insertBefore(tick, parts.burstPlane)
          }
        }

        // Dynamic starfield density + playbackRate speed scaling (continuous right->left sweep!)
        const starOpacity = starsEnabled ? (0.62 + 0.38 * energy) : 0
        parts.starsLayer.style.opacity = starOpacity.toFixed(3)
        const rate = speedFor(pct)
        const progress = clamp01((pct - 0.15) / 0.85)
        const glow = 0.45 + 0.55 * progress
        if (starsEnabled) {
          const tFar = clamp01((pct - ENERGY_END) / (1 - ENERGY_END))
          const farRate = rate * (0.32 + 0.28 * tFar * tFar * (3 - 2 * tFar))
          for (let k = 0; k < parts.farStars.length; k++) {
            setElementAnimRate(parts.farStars[k], farRate)
          }
          for (let i = 0; i < parts.stars.length; i++) {
            const s = parts.stars[i]
            const vis = clamp01((progress - s.rank / parts.stars.length) / 0.24)
            s.dot.style.opacity = (s.baseBrightness * glow * vis).toFixed(3)
            setElementAnimRate(s.el, rate)
          }
        }

        // Starburst on entering top tier
        if (starsEnabled && parts.lastIdx !== null && parts.lastIdx !== idx && idx === efforts.length - 1 && efforts.length > 1) {
          triggerMaxBurst(parts.burst, pct)
        }
        parts.lastIdx = idx

        if (valueSpan) {
          if (typeof ratioOverride === 'number' && effortLabels && effortLabels[effort]) {
            valueSpan.textContent = effortLabels[effort]
          }
          const tint = resolveEffortColor(effort, pct, cfg.accent)
          valueSpan.style.color = tint ?? ''
          valueSpan.style.fontWeight = tint ? '600' : ''
        }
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
        if (!info) return
        const row = findEffortMenuRow()
        if (!row || !row.parentElement) return

        ensureEffortStyles()
        const { efforts, currentEffort } = info
        const currentIdx = resolveEffortIndex(efforts, currentEffort)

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

          const { track, knobMotion } = widget._parts
          let dragState = null
          const pctFromClientX = (clientX, rect) => {
            const usable = Math.max(1, rect.width - KNOB_SIZE)
            return clamp01((clientX - rect.left - KNOB_RADIUS) / usable)
          }

          track.addEventListener('pointerdown', (e) => {
            if (e.button !== undefined && e.button !== 0) return
            e.preventDefault()
            e.stopPropagation()
            if (activeBindings?.locked) return
            const latest = extractCurrentModelAndEfforts(activeBindings.directory)
            if (!latest) return
            const rect = track.getBoundingClientRect()
            const ratio = pctFromClientX(e.clientX, rect)
            const nextIdx = effortIndexFromRatio(latest.efforts, ratio)
            dragState = {
              active: true,
              pointerId: e.pointerId,
              rect,
              info: latest,
              chosenIdx: nextIdx,
            }
            try { track.setPointerCapture?.(e.pointerId) } catch { /* ignore */ }
            knobMotion.style.transition = 'none'
            paintWidget(widget, findValueSpan(row), latest.efforts, nextIdx, ratio, latest.effortLabels)
          })

          track.addEventListener('pointermove', (e) => {
            if (!dragState || !dragState.active) return
            const ratio = pctFromClientX(e.clientX, dragState.rect)
            const nextIdx = effortIndexFromRatio(dragState.info.efforts, ratio)
            dragState.chosenIdx = nextIdx
            paintWidget(widget, findValueSpan(row), dragState.info.efforts, nextIdx, ratio, dragState.info.effortLabels)
          })

          const finish = () => {
            if (!dragState || !dragState.active) return
            const d = dragState
            dragState = null
            try { track.releasePointerCapture?.(d.pointerId) } catch { /* ignore */ }
            knobMotion.style.transition = 'transform 170ms cubic-bezier(0.25,1.15,0.5,1)'
            const chosenEffort = d.info.efforts[d.chosenIdx]
            paintWidget(widget, findValueSpan(row), d.info.efforts, d.chosenIdx, undefined, d.info.effortLabels)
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

        paintWidget(widget, findValueSpan(row), efforts, currentIdx)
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
        if (!React || typeof React.createElement !== 'function') return Inner
        const h = React.createElement
        return function TweakerooModelSelectWrapper(props) {
          if (props && props.directory && typeof props.select === 'function') {
            bindDirectory(props.directory)
            activeBindings = { directory: props.directory, select: props.select, locked: Boolean(props.locked) }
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

    // --- src/client/tweaks/notify-sound-engine.js ---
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
      turnCompleteNotify: 'off', // 'off' | 'unfocused' | 'always'
      approvalNotify: 'off',     // 'off' | 'unfocused' | 'always'
      questionNotify: 'off',     // 'off' | 'unfocused' | 'always'
      soundTrigger: 'always', // 'always' | 'unfocused'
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

    function sanitizeSoundId(val) {
      if (typeof val !== 'string') return 'none'
      const s = val.trim()
      if (BUILTIN_SOUND_IDS.includes(s)) return s
      if (s.startsWith('custom:') && s.length > 7) return s
      return 'none'
    }

    function parseNotifySoundSettings(raw) {
      if (!raw || typeof raw !== 'string') return { ...DEFAULT_NOTIFY_SOUND_SETTINGS }
      try {
        const parsed = JSON.parse(raw)
        if (!parsed || typeof parsed !== 'object') return { ...DEFAULT_NOTIFY_SOUND_SETTINGS }
        const vol = Number(parsed.soundVolume)
        return {
          turnCompleteNotify: sanitizeNotifyMode(parsed.turnCompleteNotify),
          approvalNotify: sanitizeNotifyMode(parsed.approvalNotify),
          questionNotify: sanitizeNotifyMode(parsed.questionNotify),
          soundTrigger: parsed.soundTrigger === 'unfocused' ? 'unfocused' : 'always',
          soundVolume: Number.isFinite(vol) ? Math.max(0, Math.min(1, vol)) : 0.7,
          soundTurnComplete: sanitizeSoundId(parsed.soundTurnComplete),
          soundApproval: sanitizeSoundId(parsed.soundApproval),
          soundQuestion: sanitizeSoundId(parsed.soundQuestion),
        }
      } catch {
        return { ...DEFAULT_NOTIFY_SOUND_SETTINGS }
      }
    }

    function hasAnyNotifyOrSoundEnabled(cfg) {
      if (!cfg) return false
      return cfg.turnCompleteNotify !== 'off'
        || cfg.approvalNotify !== 'off'
        || cfg.questionNotify !== 'off'
        || cfg.soundTurnComplete !== 'none'
        || cfg.soundApproval !== 'none'
        || cfg.soundQuestion !== 'none'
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
        const merged = parseNotifySoundSettings(JSON.stringify({ ...current, ...(patch || {}) }))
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
      const listSource = sessions?.list && typeof sessions.list.subscribe === 'function' && typeof sessions.list.getSnapshot === 'function'
        ? sessions.list
        : null

      function resolveUiSessionStatus(targetCtx) {
        const uis = targetCtx?.uiSession ?? serviceOf(targetCtx, 'uiSession')
        if (!uis) return null
        try {
          const src = uis.sessionStatus
          if (src && typeof src.subscribe === 'function' && typeof src.getSnapshot === 'function') return src
        } catch { /* uiSession not injected on this context */ }
        return null
      }

      let statusSource = resolveUiSessionStatus(ctx)

      const playFn = typeof hooks.playSound === 'function' ? hooks.playSound : playNotificationSound
      const notifyFn = typeof hooks.sendNotification === 'function' ? hooks.sendNotification : sendDesktopNotification
      const unfocusedFn = typeof hooks.isUnfocused === 'function' ? hooks.isUnfocused : isWindowUnfocused

      let disposed = false
      let unsubStatus = null
      let unsubList = null
      let unsubRemote = null
      let remoteSource = null
      const prevRunning = new Map() // sessionId -> boolean
      const prevPending = new Map() // sessionId -> string | null

      function sessionTitle(sessionId) {
        const row = sessions?.list?.getSnapshot?.()?.byId?.[sessionId]
        const raw = typeof row?.title === 'string' ? row.title.trim() : ''
        return raw || t('notify.defaultSessionTitle')
      }

      function handleEvent(eventType, sessionId) {
        const cfg = notifyStore.getSnapshot()
        const unfocused = unfocusedFn()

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
        const shouldPlay = soundId && soundId !== 'none' && (cfg.soundTrigger === 'always' || unfocused)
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
      }

      function unsubscribeAllSources() {
        if (unsubStatus) { try { unsubStatus() } catch { /* ignore */ } unsubStatus = null }
        if (unsubList) { try { unsubList() } catch { /* ignore */ } unsubList = null }
        if (unsubRemote) { try { unsubRemote() } catch { /* ignore */ } unsubRemote = null }
        prevRunning.clear()
        prevPending.clear()
      }

      function syncSubscription() {
        if (disposed) return
        const active = hasAnyNotifyOrSoundEnabled(notifyStore.getSnapshot())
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
        } else {
          unsubscribeAllSources()
        }
      }

      const unsubStore = notifyStore.subscribe(syncSubscription)
      syncSubscription()

      // Attach late-injected uiSession / remote services if available via ctx.inject
      const extraDisposers = []
      if (!statusSource && typeof ctx?.inject === 'function') {
        try {
          const stopUi = ctx.inject(['uiSession'], (sub) => {
            const src = resolveUiSessionStatus(sub)
            if (!src || disposed) return
            statusSource = src
            syncSubscription()
            if (typeof sub?.effect === 'function') {
              sub.effect(() => () => {
                if (unsubStatus) { try { unsubStatus() } catch { /* ignore */ } unsubStatus = null }
                if (statusSource === src) statusSource = null
              })
            }
          })
          if (typeof stopUi === 'function') extraDisposers.push(stopUi)
          else if (stopUi && typeof stopUi.dispose === 'function') extraDisposers.push(() => stopUi.dispose())
        } catch { /* ignore */ }
      }
      if (typeof ctx?.inject === 'function') {
        try {
          const stopRemote = ctx.inject(['remote'], (sub) => {
            const rem = sub?.remote ?? serviceOf(sub, 'remote')
            if (!rem || typeof rem.$on !== 'function' || disposed) return
            remoteSource = rem
            syncSubscription()
            if (typeof sub?.effect === 'function') {
              sub.effect(() => () => {
                if (unsubRemote) { try { unsubRemote() } catch { /* ignore */ } unsubRemote = null }
                if (remoteSource === rem) remoteSource = null
              })
            }
          })
          if (typeof stopRemote === 'function') extraDisposers.push(stopRemote)
          else if (stopRemote && typeof stopRemote.dispose === 'function') extraDisposers.push(() => stopRemote.dispose())
        } catch { /* ignore */ }
      }

      return () => {
        if (disposed) return
        disposed = true
        unsubStore()
        unsubscribeAllSources()
        for (const d of extraDisposers) {
          try { d() } catch { /* ignore */ }
        }
      }
    }

    // --- src/client/ui/primitives.js ---
    // Shared UI primitives for dsh-tweakeroo "更多设置" pages.

    function createUiPrimitives(R) {
      const h = R.createElement

      function ToggleSwitch({ checked, onChange, disabled, ariaLabel }) {
        return h(
          'button',
          {
            type: 'button',
            role: 'switch',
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
                ? 'var(--ds-accent-primary, var(--ds-color-primary, #2563eb))'
                : 'var(--ds-surface-control-muted, var(--ds-border-default, rgba(128, 128, 128, 0.35)))',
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

      function PillTabs({ tabs, activeId, onChange }) {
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
          pointerEvents: 'none',
          backgroundColor: 'var(--ds-surface-card, var(--ds-surface-elevated, #ffffff))',
          boxShadow: '0 1px 4px rgba(0, 0, 0, 0.12)',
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
              backgroundColor: 'var(--ds-surface-muted, rgba(128, 128, 128, 0.11))',
              border: '1px solid var(--ds-border-subtle, rgba(128, 128, 128, 0.15))',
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
                'aria-selected': active,
                onClick: () => {
                  if (tab.id !== activeId) onChange(tab.id)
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
                    ? 'var(--ds-text-primary, inherit)'
                    : 'var(--ds-text-secondary, rgba(128, 128, 128, 0.9))',
                },
              },
              tab.label,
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
            pointerEvents: 'none',
            backgroundColor: 'var(--ds-surface-card, var(--ds-surface-elevated, #ffffff))',
            boxShadow: '0 1px 3px rgba(0, 0, 0, 0.12)',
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
            pointerEvents: 'none',
            backgroundColor: 'var(--ds-surface-card, var(--ds-surface-elevated, #ffffff))',
            boxShadow: '0 1px 3px rgba(0, 0, 0, 0.12)',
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
              backgroundColor: 'var(--ds-surface-muted, rgba(128, 128, 128, 0.12))',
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
                    ? 'var(--ds-text-primary, inherit)'
                    : 'var(--ds-text-secondary, rgba(128, 128, 128, 0.9))',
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
              border: '1px solid var(--ds-border-subtle, var(--ds-border-default, rgba(128, 128, 128, 0.2)))',
              backgroundColor: 'var(--ds-surface-card, var(--ds-surface-elevated, transparent))',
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
            backgroundColor: 'var(--ds-border-subtle, var(--ds-border-default, rgba(128, 128, 128, 0.16)))',
            margin: '0 16px',
          },
        })
      }

      function SettingRow({ title, description, badge, control }) {
        return h(
          'div',
          {
            style: {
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
              h('span', { style: { fontSize: 13.5, fontWeight: 500, lineHeight: '20px' } }, title),
              badge || null,
            ),
            description
              ? h(
                'div',
                {
                  style: {
                    fontSize: 12,
                    lineHeight: '17px',
                    color: 'var(--ds-text-secondary, var(--ds-text-muted, rgba(128, 128, 128, 0.85)))',
                  },
                },
                description,
              )
              : null,
          ),
          control,
        )
      }

      function Badge({ text, tone }) {
        const color = tone === 'accent'
          ? 'var(--ds-accent-primary, #2563eb)'
          : 'var(--ds-text-secondary, rgba(128, 128, 128, 0.9))'
        const bg = tone === 'accent'
          ? 'rgba(37, 99, 235, 0.12)'
          : 'var(--ds-surface-muted, rgba(128, 128, 128, 0.12))'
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
            disabled: Boolean(disabled),
            onClick,
            style: {
              padding: '5px 10px',
              borderRadius: 7,
              fontSize: 12,
              fontWeight: 500,
              cursor: disabled ? 'not-allowed' : 'pointer',
              opacity: disabled ? 0.5 : 1,
              border: '1px solid var(--ds-border-subtle, rgba(128, 128, 128, 0.24))',
              backgroundColor: tone === 'primary'
                ? 'var(--ds-accent-primary, #2563eb)'
                : 'transparent',
              color: tone === 'primary'
                ? '#ffffff'
                : (tone === 'danger' ? '#dc2626' : 'var(--ds-text-primary, inherit)'),
            },
          },
          label,
        )
      }

      function Collapsible({ open, children }) {
        return h(
          'div',
          {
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
        Divider,
        SettingRow,
        Badge,
        SearchInput,
        ActionButton,
        Collapsible,
      }
    }

    // --- src/client/ui/SmoothStreamTab.js ---
    // Standalone expandable card for Smooth Stream (full i18n via ctx.locale).

    function createSmoothStreamCard(R, ui, smoothStore) {
      const h = R.createElement
      const { SettingCard, SettingRow, Divider, ToggleSwitch, SegmentedControl, Collapsible } = ui

      return function SmoothStreamCard() {
        useLocaleRevision(R)
        const s = smoothStore && typeof R.useSyncExternalStore === 'function'
          ? R.useSyncExternalStore(smoothStore.subscribe, smoothStore.getSnapshot)
          : (smoothStore ? smoothStore.getSnapshot() : { enabled: false, preset: 'balanced' })

        const patch = R.useCallback((partial) => {
          smoothStore?.update(partial)
        }, [])

        return h(
          SettingCard,
          null,
          h(SettingRow, {
            title: t('smooth.enabled.title'),
            description: t('smooth.enabled.desc'),
            control: h(ToggleSwitch, {
              checked: s.enabled === true,
              ariaLabel: t('smooth.enabled.title'),
              onChange: (enabled) => patch({ enabled }),
            }),
          }),
          h(
            Collapsible,
            { open: s.enabled === true },
            h(
              'div',
              null,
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
            ),
          ),
        )
      }
    }

    // --- src/client/ui/ArchiveCleanerTab.js ---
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
      const { SettingCard, SettingRow, Divider, ToggleSwitch, SegmentedControl, Badge, ActionButton, Collapsible } = ui

      return function ArchiveCleanerCard() {
        useLocaleRevision(R)
        const [data, setData] = R.useState(null)
        const [busy, setBusy] = R.useState(false)
        const [noticeInfo, setNoticeInfo] = R.useState(null)

        const load = R.useCallback(() => {
          apiGet(ARCHIVE_CLEANER_API).then((res) => {
            if (res && res.ok) setData(res)
          })
        }, [])

        R.useEffect(() => { load() }, [load])

        const updateConfig = R.useCallback((patch) => {
          setBusy(true)
          apiPost(ARCHIVE_CLEANER_API, { action: 'update', config: patch }).then((res) => {
            if (res && res.ok) setData(res)
            setBusy(false)
          })
        }, [])

        const runNow = R.useCallback((force) => {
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
        }, [])

        const cfg = data?.config ?? { enabled: false, dryRun: true, graceHours: 24, intervalMinutes: 10 }
        const preview = data?.preview ?? { totalArchived: 0, eligibleCount: 0, inGraceCount: 0, reclaimableBytes: 0, eligible: [] }

        const noticeText = noticeInfo
          ? t(noticeInfo.dryRun ? 'archive.notice.dryRun' : 'archive.notice.cleaned', {
            count: noticeInfo.count,
            size: noticeInfo.size,
          })
          : t('archive.manual.desc')

        return h(
          SettingCard,
          null,
          h(SettingRow, {
            title: t('archive.enabled.title'),
            description: t('archive.enabled.desc'),
            control: h(ToggleSwitch, {
              checked: cfg.enabled === true,
              disabled: busy,
              ariaLabel: t('archive.enabled.title'),
              onChange: (enabled) => updateConfig({ enabled }),
            }),
          }),
          h(
            Collapsible,
            { open: cfg.enabled === true },
            h(
              'div',
              null,
              h(Divider),
              h(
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
                h(ActionButton, { label: t('archive.rescan'), disabled: busy, onClick: load }),
              ),
              h(Divider),
              h(SettingRow, {
                title: t('archive.dryRun.title'),
                description: t('archive.dryRun.desc'),
                control: h(ToggleSwitch, {
                  checked: cfg.dryRun !== false,
                  disabled: busy,
                  ariaLabel: t('archive.dryRun.title'),
                  onChange: (dryRun) => updateConfig({ dryRun }),
                }),
              }),
              h(Divider),
              h(SettingRow, {
                title: t('archive.grace.title'),
                description: t('archive.grace.desc'),
                control: h(SegmentedControl, {
                  disabled: busy,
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
                  disabled: busy,
                  value: cfg.intervalMinutes ?? 10,
                  options: [
                    { value: 10, label: t('archive.interval.10m') },
                    { value: 30, label: t('archive.interval.30m') },
                    { value: 60, label: t('archive.interval.60m') },
                  ],
                  onChange: (intervalMinutes) => updateConfig({ intervalMinutes }),
                }),
              }),
              h(Divider),
              h(SettingRow, {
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
            ),
          ),
        )
      }
    }

    // --- src/client/ui/LanAccessCard.js ---
    // Standalone expandable LAN Access card inside General tab (full i18n via ctx.locale).


    const LAN_ACCESS_API = '/plugins/tweakeroo/lan-access'

    function createLanAccessCard(R, ui) {
      const h = R.createElement
      const { SettingCard, SettingRow, ToggleSwitch, Divider, Collapsible } = ui

      return function LanAccessCard() {
        useLocaleRevision(R)
        const [status, setStatus] = R.useState(null)
        const [busy, setBusy] = R.useState(false)
        const [portDraft, setPortDraft] = R.useState('3081')
        const [pwDraft, setPwDraft] = R.useState('')
        const [notice, setNotice] = R.useState('')
        const [copied, setCopied] = R.useState(false)

        const applyStatus = (next) => {
          if (!next || typeof next !== 'object') return
          setStatus(next)
          if (typeof next.preferredPort === 'number') {
            setPortDraft(String(next.preferredPort))
          }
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

        const onSavePassword = async () => {
          const trimmed = pwDraft.trim()
          if (busy || trimmed === '') return
          setBusy(true)
          setNotice('')
          try {
            const res = await apiPost(LAN_ACCESS_API, { action: 'set-password', password: trimmed })
            if (res && res.ok && res.status) {
              applyStatus(res.status)
              setPwDraft('')
              setNotice(t('lan.passwordSaved'))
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
              setPwDraft('')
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
          if (!url) return
          try {
            navigator?.clipboard?.writeText?.(url)
            setCopied(true)
            setTimeout(() => setCopied(false), 1600)
          } catch { /* ignore */ }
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
          border: '1px solid var(--ds-border-subtle, rgba(128,128,128,0.28))',
          background: 'var(--ds-surface-input, transparent)',
          color: 'inherit',
          fontSize: 12,
          outline: 'none',
        }
        const btnStyle = (disabled, primary) => ({
          padding: '5px 10px',
          borderRadius: 7,
          border: primary ? 'none' : '1px solid var(--ds-border-subtle, rgba(128,128,128,0.28))',
          background: primary
            ? (disabled ? 'rgba(37, 99, 235, 0.38)' : 'var(--ds-accent-primary, #2563eb)')
            : 'transparent',
          color: primary ? '#fff' : 'inherit',
          cursor: disabled ? 'not-allowed' : 'pointer',
          opacity: disabled ? 0.55 : 1,
          fontSize: 12,
          fontWeight: primary ? 500 : 400,
        })

        return h(
          SettingCard,
          null,
          h(SettingRow, {
            title: t('lan.title'),
            description: t('lan.desc'),
            control: h(ToggleSwitch, {
              checked: enabled,
              disabled: busy,
              ariaLabel: t('lan.title'),
              onChange: onToggle,
            }),
          }),
          h(
            Collapsible,
            { open: enabled },
            h(
              'div',
              { style: { display: 'flex', flexDirection: 'column', gap: 12, paddingTop: 12 } },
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
                      padding: '6px 0 4px',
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
                    ? h(
                      'select',
                      {
                        value: status.primaryIp || '',
                        onChange: (e) => onSelectIp(e.target.value),
                        style: { ...inputStyle, fontSize: 11.5, padding: '3px 8px' },
                      },
                      status.ips.map((item) =>
                        h('option', { key: item.address, value: item.address }, `${item.address} (${item.name})`),
                      ),
                    )
                    : null,
                )
                : null,
              status?.error || notice
                ? h(
                  'div',
                  {
                    style: {
                      fontSize: 12,
                      color: status?.error ? '#dc2626' : 'var(--ds-accent-primary, #2563eb)',
                    },
                  },
                  status?.error || notice,
                )
                : null,
              h(Divider),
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
                description: status?.hasPassword ? t('lan.passwordEnabled') : t('lan.passwordDisabled'),
                control: h(
                  'div',
                  { style: { display: 'flex', alignItems: 'center', gap: 6 } },
                  h('input', {
                    type: 'password',
                    value: pwDraft,
                    placeholder: t('lan.passwordPlaceholder'),
                    onChange: (e) => setPwDraft(e.target.value),
                    style: { ...inputStyle, width: 136 },
                  }),
                  h(
                    'button',
                    {
                      type: 'button',
                      disabled: busy || pwDraft.trim() === '',
                      onClick: onSavePassword,
                      style: btnStyle(busy || pwDraft.trim() === '', true),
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
            ),
          ),
        )
      }
    }

    // --- src/client/ui/GeneralTab.js ---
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

    function createGeneralTab(R, ui, settingsStore, smoothStore, ctx, pasteStore, effortStore) {
      const h = R.createElement
      const { SettingCard, SettingRow, Divider, ToggleSwitch, SegmentedControl, ActionButton, Collapsible } = ui
      const SmoothStreamCard = createSmoothStreamCard(R, ui, smoothStore)
      const ArchiveCleanerCard = createArchiveCleanerCard(R, ui)
      const LanAccessCard = createLanAccessCard(R, ui)

      return function GeneralTab({ state }) {
        useLocaleRevision(R)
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

        R.useEffect(() => {
          if (state.tempWorkspaceSession === true) loadTempDir()
        }, [state.tempWorkspaceSession, loadTempDir])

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
        const dirStatusText = dirNoticeKey
          ? t(dirNoticeKey)
          : (customDir ? t('general.tempWs.customActive') : t('general.tempWs.defaultDir', { dir: defaultDir || '~/.dsh/tweakeroo/temp-workspaces' }))

        return h(
          'div',
          { style: { display: 'flex', flexDirection: 'column', gap: 12 } },

          // Card 1: Simple single-toggle tweaks
          h(
            SettingCard,
            null,
            h(SettingRow, {
              title: t('general.recentSort.title'),
              description: t('general.recentSort.desc'),
              control: h(ToggleSwitch, {
                checked: state.workspaceRecentSort === true,
                ariaLabel: t('general.recentSort.title'),
                onChange: (next) => settingsStore.setSetting('workspaceRecentSort', next),
              }),
            }),
            h(Divider),
            h(SettingRow, {
              title: t('general.pinButton.title'),
              description: t('general.pinButton.desc'),
              control: h(ToggleSwitch, {
                checked: state.workspacePinButton === true,
                ariaLabel: t('general.pinButton.title'),
                onChange: (next) => settingsStore.setSetting('workspacePinButton', next),
              }),
            }),
            h(Divider),
            h(SettingRow, {
              title: t('general.timeCtx.title'),
              description: t('general.timeCtx.desc'),
              control: h(ToggleSwitch, {
                checked: state.removeTimeContext === true,
                ariaLabel: t('general.timeCtx.title'),
                onChange: (next) => settingsStore.setSetting('removeTimeContext', next),
              }),
            }),
          ),

          // Card 2: Temp Workspace (standalone expandable card)
          h(
            SettingCard,
            null,
            h(SettingRow, {
              title: t('general.tempWs.title'),
              description: t('general.tempWs.desc'),
              control: h(
                'div',
                { style: { display: 'flex', alignItems: 'center', gap: 8 } },
                state.tempWorkspaceSession === true
                  ? h(ActionButton, { label: starting ? t('general.tempWs.creating') : t('general.tempWs.newBtn'), disabled: starting, onClick: onStartTemp })
                  : null,
                h(ToggleSwitch, {
                  checked: state.tempWorkspaceSession === true,
                  ariaLabel: t('general.tempWs.title'),
                  onChange: (next) => settingsStore.setSetting('tempWorkspaceSession', next),
                }),
              ),
            }),
            h(
              Collapsible,
              { open: state.tempWorkspaceSession === true },
              h(
                'div',
                null,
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
                    canBrowse ? h(ActionButton, { label: t('general.tempWs.browse'), disabled: dirSaving, onClick: onBrowseDir }) : null,
                    h(ActionButton, { label: t('general.tempWs.save'), tone: 'primary', disabled: saveDisabled, onClick: onSaveDir }),
                    h(ActionButton, { label: t('general.tempWs.resetBtn'), disabled: resetDisabled, onClick: onResetDir }),
                  ),
                ),
              ),
            ),
          ),

          // Card 3: Paste Dock (standalone expandable card)
          h(
            SettingCard,
            null,
            h(SettingRow, {
              title: t('general.paste.title'),
              description: t('general.paste.desc'),
              control: h(ToggleSwitch, {
                checked: pasteState.enabled === true,
                ariaLabel: t('general.paste.title'),
                onChange: (enabled) => pasteStore?.update({ enabled }),
              }),
            }),
            h(
              Collapsible,
              { open: pasteState.enabled === true },
              h(
                'div',
                null,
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
            ),
          ),

          // Card 4: Effort Slider / Mosaic (standalone expandable card)
          h(
            SettingCard,
            null,
            h(SettingRow, {
              title: t('general.effort.title'),
              description: t('general.effort.desc'),
              control: h(ToggleSwitch, {
                checked: effortState.enabled === true,
                ariaLabel: t('general.effort.title'),
                onChange: (enabled) => effortStore?.update({ enabled }),
              }),
            }),
            h(
              Collapsible,
              { open: effortState.enabled === true },
              h(
                'div',
                null,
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
                  control: h(SegmentedControl, {
                    value: effortState.knobShape ?? 'pill',
                    options: [
                      { value: 'pill', label: t('general.effort.knob.pill') },
                      { value: 'circle', label: t('general.effort.knob.circle') },
                      { value: 'diamond', label: t('general.effort.knob.diamond') },
                    ],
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
            ),
          ),

          // Card 5: Smooth Stream (standalone expandable card)
          h(SmoothStreamCard),

          // Card 6: Archive Cleaner (standalone expandable card)
          h(ArchiveCleanerCard),

          // Card 7: LAN Access (standalone expandable card)
          h(LanAccessCard),
        )
      }
    }

    // --- src/client/ui/NotifySoundTab.js ---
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
      const { SettingCard, SettingRow, Divider, ToggleSwitch, SegmentedControl, ActionButton } = ui

      return function NotifySoundTab() {
        useLocaleRevision(R)
        const cfg = notifyStore && typeof R.useSyncExternalStore === 'function'
          ? R.useSyncExternalStore(notifyStore.subscribe, notifyStore.getSnapshot)
          : (notifyStore ? notifyStore.getSnapshot() : {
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
        const [customSounds, setCustomSounds] = R.useState([])
        const [uploading, setUploading] = R.useState(false)
        const [uploadNotice, setUploadNotice] = R.useState('')
        const fileInputRef = R.useRef(null)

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

        function renderSoundSelect(value, fieldKey) {
          return h(
            'div',
            { style: { display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 } },
            h(
              'select',
              {
                value: value || 'none',
                onChange: (e) => patch({ [fieldKey]: e.target.value }),
                style: {
                  padding: '5px 8px',
                  borderRadius: 7,
                  fontSize: 12.5,
                  minWidth: 148,
                  color: 'var(--ds-text-primary, inherit)',
                  backgroundColor: 'var(--ds-surface-input, rgba(128, 128, 128, 0.08))',
                  border: '1px solid var(--ds-border-subtle, rgba(128, 128, 128, 0.24))',
                  cursor: 'pointer',
                },
              },
              BUILTIN_SOUND_IDS.map((id) =>
                h('option', { key: id, value: id }, t(`notify.soundPreset.${id}`)),
              ),
              customSounds.length > 0
                ? h(
                  'optgroup',
                  { label: t('notify.sounds.customGroup') },
                  customSounds.map((item) =>
                    h('option', { key: item.id, value: item.id }, item.filename),
                  ),
                )
                : null,
            ),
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
              control: renderSoundSelect(cfg.soundTurnComplete, 'soundTurnComplete'),
            }),
            h(Divider),
            h(SettingRow, {
              title: t('notify.sounds.approval'),
              description: t('notify.sounds.approvalDesc'),
              control: renderSoundSelect(cfg.soundApproval, 'soundApproval'),
            }),
            h(Divider),
            h(SettingRow, {
              title: t('notify.sounds.question'),
              description: t('notify.sounds.questionDesc'),
              control: renderSoundSelect(cfg.soundQuestion, 'soundQuestion'),
            }),
            h(Divider),
            h(SettingRow, {
              title: t('notify.sounds.trigger'),
              description: t('notify.sounds.triggerDesc'),
              control: h(SegmentedControl, {
                value: cfg.soundTrigger ?? 'always',
                options: [
                  { value: 'always', label: t('notify.sounds.triggerAlways') },
                  { value: 'unfocused', label: t('notify.sounds.triggerUnfocused') },
                ],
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

    // --- src/client/ui/ContextRulesTab.js ---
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
        const removeTimeContext = data?.removeTimeContext === true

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
              control: h(ToggleSwitch, {
                checked: removeTimeContext,
                ariaLabel: t('general.timeCtx.title'),
                onChange: (next) => runAction({ action: 'toggle-time-context', removeTimeContext: next }),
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

    // --- src/client/ui/SettingsApp.js ---
    // Main "更多设置" (More Settings) shell with Q-bounce draggable top pill slider tabs
    // and instant cross-tab settings search.





    const SETTINGS_SEARCH_INDEX = Object.freeze([
      // General tab
      { id: 'sort-recency', tab: 'general', titleKey: 'general.recentSort.title', descKey: 'general.recentSort.desc', keywords: 'workspace sort recency 工作区 排序 最近更新 侧边栏' },
      { id: 'folder-pin', tab: 'general', titleKey: 'general.pinButton.title', descKey: 'general.pinButton.desc', keywords: 'pin folder bookmark 置顶 文件夹 侧边栏' },
      { id: 'time-context', tab: 'general', titleKey: 'general.timeCtx.title', descKey: 'general.timeCtx.desc', keywords: 'time-context prompt inject 时间 上下文 注入 移除' },
      { id: 'temp-workspace', tab: 'general', titleKey: 'general.tempWs.title', descKey: 'general.tempWs.desc', keywords: 'temp workspace chat folder 无工作区 临时 对话 目录' },
      { id: 'paste-dock', tab: 'general', titleKey: 'general.paste.title', descKey: 'general.paste.desc', keywords: 'paste dock attachment txt 大段 粘贴 附件 卡片' },
      { id: 'effort-slider', tab: 'general', titleKey: 'general.effort.title', descKey: 'general.effort.desc', keywords: 'effort slider mosaic neon aurora starfield 推理 等级 滑块 滑条 马赛克 星空' },
      { id: 'smooth-stream', tab: 'general', titleKey: 'smooth.enabled.title', descKey: 'smooth.enabled.desc', keywords: 'smooth stream typewriter fade scroll 丝滑 流式 打字机 渐变' },
      { id: 'archive-cleaner', tab: 'general', titleKey: 'archive.enabled.title', descKey: 'archive.enabled.desc', keywords: 'archive cleaner expired auto delete 归档 清理 过期 定时' },
      { id: 'lan-access', tab: 'general', titleKey: 'lan.title', descKey: 'lan.desc', keywords: 'lan wifi qr code port 3081 password 局域网 二维码 扫码 端口 密码 手机' },
      { id: 'lan-port', tab: 'general', titleKey: 'lan.portTitle', descKey: 'lan.portDesc', keywords: 'lan port 3081 3082 3090 fallback 局域网 端口 回退' },
      { id: 'lan-password', tab: 'general', titleKey: 'lan.passwordTitle', descKey: 'lan.passwordEnabled', keywords: 'lan password auth lock 局域网 密码 验证 保护' },
      // Notifications & Sounds tab
      { id: 'notify-turn', tab: 'notify', titleKey: 'notify.desktop.turnComplete', descKey: 'notify.desktop.turnCompleteDesc', keywords: 'notification desktop turn complete 桌面 通知 完成 提醒' },
      { id: 'notify-approval', tab: 'notify', titleKey: 'notify.desktop.approval', descKey: 'notify.desktop.approvalDesc', keywords: 'notification permission approval 权限 批准 审批 通知' },
      { id: 'notify-question', tab: 'notify', titleKey: 'notify.desktop.question', descKey: 'notify.desktop.questionDesc', keywords: 'notification question plan 提问 问题 通知' },
      { id: 'sound-complete', tab: 'notify', titleKey: 'notify.sounds.turnComplete', descKey: 'notify.sounds.turnCompleteDesc', keywords: 'sound audio chime complete 提示音 声音 音效 完成' },
      { id: 'sound-approval', tab: 'notify', titleKey: 'notify.sounds.approval', descKey: 'notify.sounds.approvalDesc', keywords: 'sound audio permission approval 提示音 声音 权限 审批' },
      { id: 'sound-question', tab: 'notify', titleKey: 'notify.sounds.question', descKey: 'notify.sounds.questionDesc', keywords: 'sound audio question 提示音 声音 提问' },
      { id: 'sound-volume', tab: 'notify', titleKey: 'notify.sounds.volume', descKey: 'notify.sounds.volumeDesc', keywords: 'volume audio loud 音量 提示音' },
      { id: 'sound-library', tab: 'notify', titleKey: 'notify.sounds.libraryTitle', descKey: 'notify.sounds.libraryDesc', keywords: 'custom sound upload mp3 wav ogg 自定义 音频 上传 提示音库' },
      // Context Rules tab
      { id: 'context-time', tab: 'context', titleKey: 'general.timeCtx.title', descKey: 'context.timeCtx.desc', keywords: 'time-context prompt inject 时间 上下文 注入 移除' },
      { id: 'context-runtime', tab: 'context', titleKey: 'context.runtimeHeading', descKey: 'context.noRuntimeDesc', keywords: 'runtime context injection 运行时 上下文 注入' },
      { id: 'context-sections', tab: 'context', titleKey: 'context.systemHeading', descKey: 'context.noSystemDesc', keywords: 'system prompt sections context 系统 提示词 分段 上下文' },
      { id: 'context-custom', tab: 'context', titleKey: 'context.customHeading', descKey: 'context.ruleTextPlaceholder', keywords: 'custom rules prompt append prepend 自定义 注入 规则' },
    ])

    function filterSettingsSearch(query, translate = t) {
      const raw = typeof query === 'string' ? query.trim().toLowerCase() : ''
      if (!raw) return []
      const tokens = raw.split(/\s+/).filter(Boolean)
      const results = []
      for (const item of SETTINGS_SEARCH_INDEX) {
        const title = translate(item.titleKey, { range: '3081–3090', n: '' }).replace(/（\s*）|\(\s*\)/g, '').trim()
        const desc = translate(item.descKey, { range: '3081–3090', n: '' })
        const haystack = `${title} ${desc} ${item.keywords}`.toLowerCase()
        if (tokens.every((tok) => haystack.includes(tok))) {
          results.push({ ...item, title, desc })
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
      const target = match.closest('[style*="border-radius"]') || match.parentElement || match
      try {
        target.scrollIntoView?.({ behavior: 'smooth', block: 'center' })
      } catch { /* ignore */ }
      const prevTransition = target.style.transition
      const prevShadow = target.style.boxShadow
      target.style.transition = 'box-shadow 220ms ease'
      target.style.boxShadow = '0 0 0 2px var(--ds-accent-primary, #2563eb)'
      setTimeout(() => {
        target.style.boxShadow = prevShadow
        setTimeout(() => { target.style.transition = prevTransition }, 240)
      }, 1400)
    }

    function createSettingsPanel(settingsStore, smoothStore, ctx, pasteStore, effortStore, notifyStore) {
      if (!React || typeof React.createElement !== 'function') {
        return () => null
      }
      const h = React.createElement
      const ui = createUiPrimitives(React)
      const GeneralTab = createGeneralTab(React, ui, settingsStore, smoothStore, ctx, pasteStore, effortStore)
      const NotifySoundTab = createNotifySoundTab(React, ui, notifyStore)
      const ContextRulesTab = createContextRulesTab(React, ui, settingsStore)

      return function TweakerooSettingsPanel() {
        useLocaleRevision(React)
        const panelRef = typeof React.useRef === 'function' ? React.useRef(null) : { current: null }
        const [activeTab, setActiveTab] = typeof React.useState === 'function'
          ? React.useState('general')
          : ['general', () => {}]
        const [query, setQuery] = typeof React.useState === 'function'
          ? React.useState('')
          : ['', () => {}]

        const state = typeof React.useSyncExternalStore === 'function'
          ? React.useSyncExternalStore(settingsStore.subscribe, settingsStore.getSnapshot)
          : settingsStore.getSnapshot()

        const tabs = [
          { id: 'general', label: t('tab.general') },
          { id: 'notify', label: t('tab.notify') },
          { id: 'context', label: t('tab.context') },
        ]
        const tabLabelById = {
          general: t('tab.general'),
          notify: t('tab.notify'),
          context: t('tab.context'),
        }

        const trimmedQuery = query.trim()
        const isSearching = trimmedQuery.length > 0
        const searchResults = isSearching ? filterSettingsSearch(trimmedQuery, t) : []

        const jumpToItem = (item) => {
          setQuery('')
          setActiveTab(item.tab)
          setTimeout(() => {
            highlightMatchingSetting(panelRef.current, item.title)
          }, 60)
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
          : (activeTab === 'context'
            ? h(ContextRulesTab)
            : (activeTab === 'notify' ? h(NotifySoundTab) : h(GeneralTab, { state })))

        return h(
          'div',
          {
            ref: panelRef,
            style: {
              display: 'flex',
              flexDirection: 'column',
              gap: 14,
              padding: '4px 0',
              color: 'var(--ds-text-primary, inherit)',
            },
          },
          h(
            'div',
            {
              style: {
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 12,
                flexWrap: 'wrap',
              },
            },
            h('div', { style: { fontSize: 16, fontWeight: 600, lineHeight: '22px' } }, t('section.label')),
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
          isSearching
            ? null
            : h(ui.PillTabs, {
              tabs,
              activeId: activeTab,
              onChange: setActiveTab,
            }),
          body,
        )
      }
    }

    // --- src/client/index.js ---
    // Client composition root for dsh-tweakeroo.













    function apply(ctx) {
      const storage = typeof localStorage !== 'undefined' ? localStorage : undefined
      const win = typeof window !== 'undefined' ? window : undefined
      const settingsStore = createSettingsStore(storage, win)
      const pinnedStore = createPinnedWorkspacesStore(storage, win)
      const smoothStore = createSmoothStreamStore(storage, win)
      const pasteStore = createPasteDockStore(storage, win)
      const effortStore = createEffortSliderStore(storage, win)
      const notifyStore = createNotifySoundStore(storage, win)

      ctx.effect(() => bindLocale(ctx), 'tweakeroo: locale')

      ctx.effect(() => {
        const disposeSort = installWorkspaceRecencySort(ctx, settingsStore, pinnedStore)
        const disposeButtons = installWorkspacePinButtons(settingsStore, pinnedStore)
        const disposeTempBtn = installTempWorkspaceButton(ctx, settingsStore)
        const disposeSmooth = installSmoothStreamEngine(ctx, smoothStore)
        const disposePaste = installPasteDockEngine(ctx, pasteStore)
        const disposeEffort = installEffortSliderEngine(ctx, effortStore)
        const disposeNotify = installNotifySoundEngine(ctx, notifyStore)
        const safeDispose = (fn) => {
          if (typeof fn !== 'function') return
          try { fn() } catch { /* isolate disposer failures so remaining listeners always clean up */ }
        }
        return () => {
          safeDispose(disposeNotify)
          safeDispose(disposeEffort)
          safeDispose(disposePaste)
          safeDispose(disposeSmooth)
          safeDispose(disposeTempBtn)
          safeDispose(disposeButtons)
          safeDispose(disposeSort)
          safeDispose(() => notifyStore.dispose())
          safeDispose(() => effortStore.dispose())
          safeDispose(() => pasteStore.dispose())
          safeDispose(() => smoothStore.dispose())
          safeDispose(() => pinnedStore.dispose())
          safeDispose(() => settingsStore.dispose())
        }
      }, 'tweakeroo: workspace-tweaks')

      registerWorkspacePinContextMenu(ctx, settingsStore, pinnedStore)

      const slots = serviceOf(ctx, 'slots')
      if (slots && typeof slots.inject === 'function' && typeof slots.register === 'function') {
        const SettingsPanel = createSettingsPanel(settingsStore, smoothStore, ctx, pasteStore, effortStore, notifyStore)

        slots.inject('settings.section', () => {
          try {
            return slots.register(
              {
                name: 'settings.section',
                id: 'tweakeroo',
                order: 90,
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
    exports.wrapKeyboardForSubmit = wrapKeyboardForSubmit
    exports.installPasteDockEngine = installPasteDockEngine
    exports.TWEAKEROO_EFFORT_SLIDER_KEY = TWEAKEROO_EFFORT_SLIDER_KEY
    exports.parseEffortSliderSettings = parseEffortSliderSettings
    exports.createEffortSliderStore = createEffortSliderStore
    exports.isOffEffort = isOffEffort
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
    exports.installNotifySoundEngine = installNotifySoundEngine
    exports.playNotificationSound = playNotificationSound
    exports.filterSettingsSearch = filterSettingsSearch
    exports.SETTINGS_SEARCH_INDEX = SETTINGS_SEARCH_INDEX

    return module.exports;
  }
});
