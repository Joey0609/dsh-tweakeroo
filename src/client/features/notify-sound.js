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

import { apiOrigin, apiPost, serviceOf } from '../core/services.js'
import { t } from '../core/i18n.js'

export const TWEAKEROO_NOTIFY_SOUND_KEY = 'dsh-tweakeroo:notify-sound'
export const SOUNDS_API_ROUTE = '/plugins/tweakeroo/sounds'
export const TASKBAR_BADGE_API_ROUTE = '/plugins/tweakeroo/taskbar-badge'

export function supportsTaskbarFlash(win = globalThis.window) {
  return !!win?.__DSH_HOST_PATHS__ && /^Win/i.test(win.navigator?.platform ?? '')
}

function requestTaskbarFlash(event) {
  if (supportsTaskbarFlash()) void apiPost('/plugins/tweakeroo/taskbar-flash', { event }).catch(() => {})
}

function requestTaskbarBadge(count, cancelDemo = false) {
  if (!supportsTaskbarFlash()) return Promise.resolve({ ok: false, supported: false })
  return apiPost(TASKBAR_BADGE_API_ROUTE, { action: 'set', count, cancelDemo }).catch(() => null)
}

export function requestTaskbarBadgeDemo() {
  if (!supportsTaskbarFlash()) return Promise.resolve({ ok: false, supported: false })
  return apiPost(TASKBAR_BADGE_API_ROUTE, { action: 'demo' }).catch(() => ({ ok: false, supported: false }))
}

export const BUILTIN_SOUND_IDS = Object.freeze([
  'none',
  'chime',
  'ding-dong',
  'droplet',
  'marimba',
  'alert',
  'bell',
])

export const DEFAULT_NOTIFY_SOUND_SETTINGS = Object.freeze({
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
export function parseNotifySoundSettings(raw) {
  if (!raw || typeof raw !== 'string') return { ...DEFAULT_NOTIFY_SOUND_SETTINGS }
  try {
    return normalizeNotifySoundSettings(JSON.parse(raw))
  } catch {
    return { ...DEFAULT_NOTIFY_SOUND_SETTINGS }
  }
}

export function hasAnyNotifyOrSoundEnabled(cfg) {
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

export function createNotifySoundStore(storage, win) {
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

export function classifyPendingInteraction(interaction) {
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

function resolveMainSessionId(byId, sessionId) {
  if (!sessionId || !byId || typeof byId !== 'object') return sessionId ?? null
  let session = byId[sessionId]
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
  return session?.id ?? sessionId
}

function resolveViewingMainSessionId(byId) {
  if (!byId || typeof byId !== 'object') return null
  const session = Object.values(byId).find((row) => (row?.retainedBy?.mainView ?? 0) > 0)
  return session ? resolveMainSessionId(byId, session.id) : null
}

/**
 * Count distinct visible main sessions that are natively unread (`completionUnread`)
 * or awaiting a pending interaction (`approval` / `question`), excluding archived,
 * subagent/side sessions, and pending interactions in the currently focused session.
 */
export function computeUnreadBadgeCount({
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
export function playNotificationSound(soundId, volume = 0.7) {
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

export function isWindowUnfocused() {
  if (typeof document === 'undefined') return false
  if (document.hidden === true) return true
  if (typeof document.hasFocus === 'function') {
    try { return !document.hasFocus() } catch { /* ignore */ }
  }
  return false
}

const activeNotifications = new Set()

function openSessionFromNotification(ctx, sessionId, uiWorkspaceOverride = null) {
  if (!sessionId) return false
  const byId = serviceOf(ctx, 'sessions')?.list?.getSnapshot?.()?.byId
  const targetId = resolveMainSessionId(byId, sessionId)
  const uiWorkspace = uiWorkspaceOverride ?? serviceOf(ctx, 'uiWorkspace')
  if (uiWorkspace && typeof uiWorkspace.openSession === 'function') {
    try {
      uiWorkspace.openSession(targetId)
      return true
    } catch { /* ignore */ }
  }
  return false
}

export function sendDesktopNotification({ title, body, sessionId, ctx, uiWorkspace = null, onClick = null }) {
  if (typeof Notification === 'undefined') return false
  if (Notification.permission !== 'granted') return false
  try {
    const n = new Notification(title, { body, silent: true })
    activeNotifications.add(n)
    const release = () => { activeNotifications.delete(n) }
    n.onclose = release
    n.onerror = release
    n.onclick = () => {
      release()
      // Renderer focus alone cannot restore a minimized or tray-hidden BrowserWindow.
      // Launch in parallel: session navigation must not depend on Host availability.
      if (supportsTaskbarFlash()) {
        void apiPost('/plugins/tweakeroo/notification-activate', {}).then(result => {
          if (!result?.ok) console.warn('[tweakeroo] Desktop activation endpoint unavailable; restart Desktop after updating.')
        })
      }
      try { window.focus?.() } catch { /* ignore */ }
      if (typeof onClick === 'function') {
        try { onClick(sessionId) } catch { /* ignore */ }
      } else {
        openSessionFromNotification(ctx, sessionId, uiWorkspace)
      }
      try { n.close?.() } catch { /* ignore */ }
    }
    return true
  } catch {
    return false
  }
}

export function installNotifySoundEngine(ctx, notifyStore, hooks = {}) {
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
  let uiWorkspaceSource = serviceOf(ctx, 'uiWorkspace') ?? null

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
        uiWorkspace: uiWorkspaceSource,
        onClick: (id) => openSessionFromNotification(ctx, id, uiWorkspaceSource),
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
      // Remote status may arrive after a child has left the session list.
      const byId = sessions?.list?.getSnapshot?.()?.byId
      const row = byId?.[sessionId]
      if ((byId && !row) || row?.origin === 'subagent' || row?.origin === 'side') return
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
  if (!uiWorkspaceSource && typeof ctx?.inject === 'function') {
    try {
      pushDisposer(ctx.inject(['uiWorkspace'], (sub) => {
        const ws = serviceOf(sub, 'uiWorkspace')
        if (!ws || disposed) return
        uiWorkspaceSource = ws
        if (typeof sub?.effect === 'function') {
          sub.effect(() => () => {
            if (uiWorkspaceSource === ws) uiWorkspaceSource = null
          })
        }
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
