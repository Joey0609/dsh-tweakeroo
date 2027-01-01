import { apiPost, serviceOf, hostHasNativeSessionActions } from '../../core/services.js'
import { t, useLocaleRevision } from '../../core/i18n.js'

// The menu unmounts on dismissal. Own the dialog independently of that row.
export function confirmArchiveDelete(doc, sessionId, name, request = apiPost) {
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
    const key = code === 'busy' && result?.reason === 'lease'
      ? 'archive.delete.busyLease'
      : code === 'failed' && result?.reason === 'lease'
        ? 'archive.delete.leaseFailed'
        : `archive.delete.${code}`
    error.textContent = t(key)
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

export function installArchiveDelete(ctx, R, settingsStore) {
  let unmount
  const list = serviceOf(ctx, 'workspaces')?.list
  function sync() {
    if (settingsStore.getSnapshot().archiveDelete === true && !hostHasNativeSessionActions(ctx)) {
      unmount ??= mountArchiveDelete(ctx, R)
    } else if (unmount) {
      unmount()
      unmount = undefined
    }
  }
  const unsubscribe = settingsStore.subscribe(sync)
  const unsubscribeList = list?.subscribe?.(sync)
  sync()
  return () => { unsubscribe(); unsubscribeList?.(); unmount?.() }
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
  const archived = id => active && !hostHasNativeSessionActions(ctx) && list.getSnapshot()?.archivedSessionIds?.includes(id) === true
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
        onClick, style: { flex: 'none', display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
          width: 24, height: 24, margin: -4, padding: 0, border: 0, background: 'transparent',
          cursor: 'pointer', color: 'var(--dsw-alias-text-error,#d74a4a)',
          fontSize: 13, borderRadius: 'var(--dsw-radius-xs,4px)' } },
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
