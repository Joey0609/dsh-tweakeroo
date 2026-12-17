import { t } from '../../core/i18n.js'
import { localPluginRequest } from '../../core/services.js'
import { renderInlineMarkdown } from './about/markdown.js'

const INSTRUCTIONS_API_ROUTE = '/plugins/tweakeroo/instructions'

// Render React text nodes only: instruction files cannot execute HTML or load images.
export function instructionPreview(R, text) {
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

export function InstructionsTab({ ui, draft, R = React }) {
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
