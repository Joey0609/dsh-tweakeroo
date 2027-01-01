// Main "更多设置" (More Settings) shell with Q-bounce draggable top pill slider tabs
// and instant cross-tab settings search.

import { t, useLocaleRevision } from '../core/i18n.js'
import { serviceOf, hostHasNativeSessionActions } from '../core/services.js'
import { createUiPrimitives } from './primitives/index.js'
import { FEATURE_SCENES } from './demos/player.js'
import { createGeneralTab, GENERAL_TAB_CSS } from './tabs/GeneralTab.js'
import { EFFORT_SHAPE_CSS } from './primitives/EffortShapeSlider.js'
import { TWEAK_OPTIONS } from '../core/tweak-options.js'
import { createNotifySoundTab } from './tabs/NotifySoundTab.js'
import { supportsTaskbarFlash } from '../features/notify-sound.js'
import { connectorAvailability } from '../features/connector-monitor.js'
import { createContextRulesTab } from './tabs/ContextRulesTab.js'
import { StorageTab } from './tabs/StorageTab.js'
import { createAboutDshTab } from './tabs/about/AboutDshTab.js'
import { hostHasNativeFullAccessConfirmation } from '../features/composer/full-access.js'

export const SETTINGS_SEARCH_INDEX = Object.freeze([
  // General tab
  ...TWEAK_OPTIONS.map(([key, id, keywords]) => ({
    id, tab: 'general', titleKey: `general.${key}.title`, descKey: `general.${key}.desc`, keywords,
  })),
  { id: 'full-access', tab: 'general', titleKey: 'general.fullAccess.title', descKey: 'general.fullAccess.desc', keywords: '权限 确认 弹窗 风险 提示 跳过 full access permission confirmation dialog' },
  { id: 'instructions', tab: 'general', titleKey: 'tab.instructions', descKey: 'instructions.index', keywords: 'AGENTS.md .agents .dsh Markdown 全局 共享 指令文件 规则 编辑 预览 rules editor' },
  { id: 'followup-suggestions', tab: 'general', titleKey: 'followups.title', descKey: 'followups.cost', keywords: '智能 后续 追问 建议 followup suggestions next prompt' },
  { id: 'selection-followup', tab: 'general', titleKey: 'selection.title', descKey: 'selection.index', keywords: '划词 追问 选中 selection followup floating question' },
  { id: 'sort-recency', tab: 'general', titleKey: 'general.recentSort.title', descKey: 'general.recentSort.desc', keywords: 'workspace sort recency 工作区 排序 最近更新 侧边栏' },
  { id: 'sort-running', tab: 'general', titleKey: 'general.runningFirst.title', descKey: 'general.runningFirst.desc', keywords: 'workspace running active priority 工作区 运行 工作中 置顶 侧边栏 排序' },
  { id: 'folder-pin', tab: 'general', titleKey: 'general.pinButton.title', descKey: 'general.pinButton.desc', keywords: 'pin folder bookmark 置顶 文件夹 侧边栏' },
  { id: 'quick-attach', tab: 'general', titleKey: 'general.quickAttach.title', descKey: 'general.quickAttach.desc', keywords: 'upload file attach paperclip image composer 上传 文件 附件 回形针 图片 输入框 按钮' },
  { id: 'enter-newline', tab: 'general', titleKey: 'general.enterForNewline.title', descKey: 'general.enterForNewline.desc', keywords: 'enter shift+enter newline send swap shortcut 回车 换行 发送 提交 交换 快捷键 输入框' },
  { id: 'smart-list', tab: 'general', titleKey: 'general.smartList.title', descKey: 'general.smartList.desc', keywords: 'smart list auto numbering bullets markdown composer shift+enter 输入框 列表 自动续号 编号 序号 项目符号 换行' },
  { id: 'easter-eggs', tab: 'general', titleKey: 'general.easterEggs.title', descKey: 'general.easterEggs.desc', keywords: 'easter egg swarm it zerg it megacook animation composer 彩蛋 动效 特效 输入框 动画 趣味' },
  { id: 'archive-delete', tab: 'general', titleKey: 'general.archiveDelete.title', descKey: 'general.archiveDelete.desc', keywords: 'sidebar permanently delete archived session 左侧边栏 已归档 会话 永久删除 垃圾桶' },
  { id: 'cache-hit', tab: 'general', titleKey: 'general.cacheHit.title', descKey: 'general.cacheHit.desc', keywords: 'cache hit rate percentage tokens precision 缓存 命中率 百分比 精度 两位小数 统计' },
  { id: 'connector-monitor', tab: 'general', titleKey: 'general.connectorMonitor.title', descKey: 'general.connectorMonitor.desc', keywords: 'mcp connector status logs terminal server plugin 连接器 状态 日志 运行 终端 服务器 插件' },
  { id: 'session-find', tab: 'general', titleKey: 'general.sessionFind.title', descKey: 'general.sessionFind.desc', keywords: 'ctrl+f ctrl f find in session search conversation highlight next previous 当前会话 对话 查找 搜索 高亮 跳转 快捷键' },
  { id: 'attach-cards', tab: 'general', titleKey: 'general.attachCards.title', descKey: 'general.attachCards.desc', keywords: 'claude attachment cards drop overlay pdf doc xls zip json preview 附件 卡片 拖拽 遮罩 预览' },
  { id: 'temp-workspace', tab: 'general', titleKey: 'general.tempWs.title', descKey: 'general.tempWs.desc', keywords: 'temp workspace chat folder 无工作区 临时 对话 目录' },
  { id: 'paste-dock', tab: 'general', titleKey: 'general.paste.title', descKey: 'general.paste.desc', keywords: 'paste dock attachment txt 大段 粘贴 附件 卡片' },
  { id: 'prompt-presets', tab: 'general', titleKey: 'presets.title', descKey: 'presets.desc', keywords: 'prompt presets template snippet library toolbar 提示词 预设 模板 快捷 输入框 按钮' },
  { id: 'prompt-polish', tab: 'general', titleKey: 'polish.title', descKey: 'polish.desc', keywords: 'prompt polish refine enhance rewrite draft 提示词 润色 优化 增强 改写 草稿' },
  { id: 'effort-slider', tab: 'general', titleKey: 'general.effort.title', descKey: 'general.effort.desc', keywords: 'effort slider starfield 推理 等级 滑块 滑条 星空' },
  { id: 'model-groups', tab: 'general', titleKey: 'general.modelGroups.title', descKey: 'general.modelGroups.desc', keywords: 'model groups accordion collapse provider favorite star pin 模型 列表 分组 折叠 收起 展开 手风琴 收藏 置顶 星标 供应商' },
  { id: 'smooth-stream', tab: 'general', titleKey: 'smooth.enabled.title', descKey: 'smooth.enabled.desc', keywords: 'smooth stream typewriter fade scroll reasoning fold 丝滑 流式 打字机 渐变 思考过程 折叠' },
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
  // Context management
  { id: 'context-panel', tab: 'context', titleKey: 'context.panelTitle', descKey: 'demo.context-panel', keywords: '增强 上下文管理 面板 百分比 占用 用量 令牌 context management panel enhanced usage percentage token meter breakdown' },
  { id: 'time-context', tab: 'context', titleKey: 'general.timeCtx.title', descKey: 'context.timeCtx.desc', keywords: 'time-context date wrapper compact prompt inject 时间 日期 上下文 注入 简化 压缩 移除' },
  { id: 'context-runtime', tab: 'context', titleKey: 'context.runtimeHeading', descKey: 'context.noRuntimeDesc', keywords: 'runtime context injection 运行时 上下文注入' },
  { id: 'context-sections', tab: 'context', titleKey: 'context.systemHeading', descKey: 'context.noSystemDesc', keywords: 'system prompt sections context 系统 提示词 分段 上下文' },
  { id: 'context-custom', tab: 'context', titleKey: 'context.customHeading', descKey: 'context.ruleTextPlaceholder', keywords: 'custom rules prompt append prepend 自定义 注入 规则' },
  // About DSH tab
  { id: 'storage', tab: 'storage', titleKey: 'tab.storage', descKey: 'storage.index', keywords: '存储 磁盘 空间 分析 占用 大文件 缓存 附件 工作区 会话 storage disk usage files' },
  { id: 'about-dsh', tab: 'about', titleKey: 'tab.about', descKey: 'about.subtitle', keywords: 'about dsh version update release changelog github platform 关于 版本 更新 检查更新 更新记录 平台' },
])

// Also match the labels that disappear when a group is closed.
const FOLLOWUP_LABELS = ['followups.mode', 'followups.cache', 'followups.compact', 'followups.custom', 'followups.model', 'followups.effort', 'followups.maxTokens', 'followups.timeout']
const DETAIL_LABELS = {
  'active-session-highlight': ['general.activeSessionColor.title', 'general.activeSessionColor.reset'],
  'followup-suggestions': ['followups.position', 'followups.tail', 'followups.input', 'followups.count', 'followups.contextSide', ...FOLLOWUP_LABELS],
  'selection-followup': ['followups.context', 'followups.contextTotal', ...FOLLOWUP_LABELS],
  'attach-cards': ['general.attachCards.styleLabel'],
  'paste-dock': ['general.paste.minChars', 'general.paste.minLines', 'general.paste.submitMode'],
  'prompt-presets': ['presets.insertModeTitle', 'presets.showBuiltinsTitle'],
  'prompt-polish': ['polish.styleTitle', 'polish.modelTitle', 'polish.customTitle'],
  'effort-slider': ['general.effort.accent', 'general.effort.knob', 'general.effort.starfield'],
  'model-groups': ['general.modelGroups.favorites', 'general.modelGroups.remember', 'general.modelGroups.resetStates'],
  'smooth-stream': ['smooth.fade.title', 'smooth.scroll.title', 'smooth.thinkRunning.title', 'smooth.thinkSettled.title', 'smooth.motion.title'],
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
export function filterSettingsSearch(query, translate = t, hasConnectors = true, nativeFullAccess = false, nativeSessionActions = false) {
  const raw = typeof query === 'string' ? query.trim().toLowerCase() : ''
  if (!raw) return []
  const tokens = raw.split(/\s+/).filter(Boolean)
  const results = []
  for (const { item, title, desc, labels, haystack } of getSearchEntries(translate)) {
    if (item.id === 'connector-monitor' && !hasConnectors) continue
    if (item.id === 'full-access' && nativeFullAccess) continue
    if (nativeSessionActions && (item.id === 'archive-delete' || item.id === 'enter-newline')) continue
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

export function createSettingsPanel(settingsStore, smoothStore, ctx, pasteStore, effortStore, notifyStore, polishStore, presetsStore, hostSync, modelGroupsStore) {
  const connectors = connectorAvailability(ctx)
  const readNativeSessionActions = () => hostHasNativeSessionActions(ctx)
  const subscribeNativeSessionActions = fn => serviceOf(ctx, 'workspaces')?.list?.subscribe?.(fn) ?? (() => {})
  if (!React || typeof React.createElement !== 'function') {
    return () => null
  }
  const h = React.createElement
  const ui = createUiPrimitives(React, typeof ReactDOM !== 'undefined' ? ReactDOM : null)
  const GeneralTab = createGeneralTab(React, ui, settingsStore, smoothStore, ctx, pasteStore, effortStore, polishStore, presetsStore, modelGroupsStore)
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
    const scrollColumn = React.useRef(null)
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
    const nativeFullAccess = hostHasNativeFullAccessConfirmation(ctx)
    const nativeSessionActions = React.useSyncExternalStore
      ? React.useSyncExternalStore(subscribeNativeSessionActions, readNativeSessionActions)
      : readNativeSessionActions()
    const searchResults = isSearching ? filterSettingsSearch(trimmedQuery, t, hasConnectors, nativeFullAccess, nativeSessionActions) : []

    // Use the host's existing scroll column; adding another would trap wheel events.
    useLayout(() => {
      const panel = panelRef.current
      if (!panel) return
      const header = panel.querySelector('[data-tweakeroo-header]')
      let column = scrollColumn.current
      const sameColumn = column?.contains(panel)
      if (!sameColumn) {
        column = panel.parentElement
        while (column && !/^(auto|scroll|overlay)$/.test(getComputedStyle(column).overflowY)) {
          column = column.parentElement
        }
        scrollColumn.current = column
      }
      if (!column) return
      const updateFade = () => header.toggleAttribute('data-scrolled', column.scrollTop > 0)
      // The header tracks scroll state already. Even assigning zero to a
      // column at the top forces synchronous layout of the just-swapped tab.
      if (jumpRef.current) updateFade()
      else if (!sameColumn || header.hasAttribute('data-scrolled')) {
        column.scrollTop = 0
        header.toggleAttribute('data-scrolled', false)
      }
      const invalidate = () => { scrollColumn.current = null }
      const win = panel.ownerDocument.defaultView
      win.addEventListener('resize', invalidate)
      column.addEventListener('scroll', updateFade, { passive: true })
      return () => {
        win.removeEventListener('resize', invalidate)
        column.removeEventListener('scroll', updateFade)
      }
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
      : ({ about: h(AboutDshTab), context: h(ContextRulesTab, { state }), notify: h(NotifySoundTab), general: h(GeneralTab, { state, disclose, hasConnectors, nativeSessionActions }) })[activeTab]

    return h(
      'div',
      {
        ref: panelRef,
        'data-tweakeroo-settings': '',
        style: {
          display: 'flex',
          flexDirection: 'column',
          paddingBottom: 4,
          color: 'var(--ds-text-primary, inherit)',
        },
      },
      // Keep these rules mounted when General unmounts for tabs or search.
      h('style', null, `
        ${GENERAL_TAB_CSS}
        ${EFFORT_SHAPE_CSS}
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
