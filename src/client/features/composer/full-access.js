import { t } from '../../core/i18n.js'
import { serviceOf } from '../../core/services.js'

// Keep this opt-in local: host preference sync must not opt in other clients.
const fullAccessKey = 'dsh-tweakeroo:skip-full-access-confirmation'
const fullAccessId = 'danger-full-access'
const permissionSlot = 'conversation.input.permission'
const fullAccessListeners = new Set()

// DSH 0.4.1+ injects `confirm` into the permission slot and owns the native
// confirmation flow. Never replace its picker with the legacy skip wrapper.
export function hostManagesFullAccess(props) {
  return typeof props?.confirm === 'function'
}

export function hostHasNativeFullAccessConfirmation(ctx) {
  return Boolean(serviceOf(ctx, 'permissionModes'))
}

export function skipFullAccess() {
  try { return localStorage.getItem(fullAccessKey) === 'true' } catch { return false }
}

export function setSkipFullAccess(enabled) {
  try { localStorage.setItem(fullAccessKey, String(enabled === true)) } catch {
    window.alert(t('general.fullAccess.saveError'))
    return
  }
  for (const listener of fullAccessListeners) listener()
}

export function subscribeFullAccess(listener) {
  fullAccessListeners.add(listener)
  const sync = e => { if (!e.key || e.key === fullAccessKey) listener() }
  window.addEventListener('storage', sync)
  return () => {
    fullAccessListeners.delete(listener)
    window.removeEventListener('storage', sync)
  }
}

// Never hide a genuine Custom mode outside this specific transition.
export function fullAccessDisplay(selection, phase, available) {
  if (!selection || !available || (phase !== 'submitting' && phase !== 'settling')) return selection
  return { ...selection, currentValue: fullAccessId }
}

export function createPermissionPicker(R, renderNative) {
  function Picker(props) {
    if (hostManagesFullAccess(props)) return renderNative(props)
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
    if (hostManagesFullAccess(props) || typeof props.useProjection !== 'function' || typeof props.usePermissionCatalog !== 'function'
      || typeof props.select !== 'function') return R.createElement(renderNative, props)
    return R.createElement(Picker, { ...props, key: props.sessionId })
  }
}

export function installFullAccessShortcut(slots, R, nativeManaged = false) {
  if (nativeManaged) return () => {}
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
