import { t, useLocaleRevision } from '../../core/i18n.js'
import { localPluginRequest, serviceOf } from '../../core/services.js'

const STORAGE_TAB_ENDPOINT = '/plugins/tweakeroo/storage-inspector'
const CATEGORY_COLORS = ['#4d6bfe', '#14b8a6', '#f59e0b', '#8b5cf6', '#ef4444', '#06b6d4', '#84cc16', '#64748b', '#d946ef']
const STORAGE_CATEGORY_ORDER = ['sessions', 'attachments', 'cache', 'storage', 'logs', 'models', 'plugins', 'projectionCache', 'other', 'source', 'tests', 'build', 'dependencies', 'assets', 'metadata']

const STORAGE_ICONS = {
  copy: 'M9 8h10a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2V10a2 2 0 0 1 2-2ZM16 5V4a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2',
  open: 'M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9l-6-6ZM14 3v6h6M9 17l6-6m-5 0h5v5',
  reveal: 'M3 18V6a2 2 0 0 1 2-2h5l2 3h6a2 2 0 0 1 2 2v1M3 18l2.5-7H22l-2.6 7.5A2 2 0 0 1 17.5 20H5a2 2 0 0 1-2-2Z',
  done: 'm4 12 5 5L20 6',
}

export function StorageFileActions({ ctx, path, folder = false, home = false, R = React }) {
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
        // Resolve the optional Cordis namespace directly; nested remote access requires inject.
        const desktop = serviceOf(ctx, 'remote.desktopFiles')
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

export function StorageTab({ ui, ctx, R = React }) {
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
