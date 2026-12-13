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

import { serviceOf } from '../services.js'
import { t } from '../i18n.js'

export const TWEAKEROO_NOTIFY_SOUND_KEY = 'dsh-tweakeroo:notify-sound'
export const SOUNDS_API_ROUTE = '/plugins/tweakeroo/sounds'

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
  turnCompleteNotify: 'off', // 'off' | 'unfocused' | 'always'
  approvalNotify: false,
  questionNotify: false,
  soundTrigger: 'always', // 'always' | 'unfocused'
  soundVolume: 0.7,
  soundTurnComplete: 'none',
  soundApproval: 'none',
  soundQuestion: 'none',
})

function sanitizeSoundId(val) {
  if (typeof val !== 'string') return 'none'
  const s = val.trim()
  if (BUILTIN_SOUND_IDS.includes(s)) return s
  if (s.startsWith('custom:') && s.length > 7) return s
  return 'none'
}

export function parseNotifySoundSettings(raw) {
  if (!raw || typeof raw !== 'string') return { ...DEFAULT_NOTIFY_SOUND_SETTINGS }
  try {
    const parsed = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object') return { ...DEFAULT_NOTIFY_SOUND_SETTINGS }
    const vol = Number(parsed.soundVolume)
    return {
      turnCompleteNotify: parsed.turnCompleteNotify === 'unfocused' || parsed.turnCompleteNotify === 'always'
        ? parsed.turnCompleteNotify
        : 'off',
      approvalNotify: parsed.approvalNotify === true,
      questionNotify: parsed.questionNotify === true,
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

export function hasAnyNotifyOrSoundEnabled(cfg) {
  if (!cfg) return false
  return cfg.turnCompleteNotify !== 'off'
    || cfg.approvalNotify === true
    || cfg.questionNotify === true
    || cfg.soundTurnComplete !== 'none'
    || cfg.soundApproval !== 'none'
    || cfg.soundQuestion !== 'none'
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

let sharedAudioCtx = null
function getAudioContext() {
  if (typeof window === 'undefined') return null
  const Ctor = window.AudioContext || window.webkitAudioContext
  if (!Ctor) return null
  if (!sharedAudioCtx) {
    try { sharedAudioCtx = new Ctor() } catch { return null }
  }
  if (sharedAudioCtx && sharedAudioCtx.state === 'suspended') {
    sharedAudioCtx.resume().catch(() => {})
  }
  return sharedAudioCtx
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

export function playNotificationSound(soundId, volume = 0.7) {
  if (!soundId || soundId === 'none') return false
  const vol = Math.max(0, Math.min(1, Number.isFinite(Number(volume)) ? Number(volume) : 0.7))
  if (vol <= 0) return false

  if (soundId.startsWith('custom:')) {
    if (typeof Audio === 'undefined') return false
    const filename = soundId.slice('custom:'.length)
    if (!filename) return false
    try {
      const audio = new Audio(`${SOUNDS_API_ROUTE}?file=${encodeURIComponent(filename)}`)
      audio.volume = vol
      audio.play().catch(() => {})
      return true
    } catch {
      return false
    }
  }

  const audioCtx = getAudioContext()
  if (!audioCtx) return false
  const now = audioCtx.currentTime
  const g = 0.32 * vol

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

export function isWindowUnfocused() {
  if (typeof document === 'undefined') return false
  if (document.hidden === true) return true
  if (typeof document.hasFocus === 'function') {
    try { return !document.hasFocus() } catch { /* ignore */ }
  }
  return false
}

export function sendDesktopNotification({ title, body, sessionId, ctx }) {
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

export function installNotifySoundEngine(ctx, notifyStore, hooks = {}) {
  const uiSession = serviceOf(ctx, 'uiSession')
  const sessions = serviceOf(ctx, 'sessions')
  let statusSource = null
  try {
    statusSource = uiSession?.sessionStatus ?? null
  } catch {
    return () => {}
  }
  if (!statusSource || typeof statusSource.subscribe !== 'function' || typeof statusSource.getSnapshot !== 'function') {
    return () => {}
  }

  const playFn = typeof hooks.playSound === 'function' ? hooks.playSound : playNotificationSound
  const notifyFn = typeof hooks.sendNotification === 'function' ? hooks.sendNotification : sendDesktopNotification
  const unfocusedFn = typeof hooks.isUnfocused === 'function' ? hooks.isUnfocused : isWindowUnfocused

  let disposed = false
  let unsubStatus = null
  const prevState = new Map() // sessionId -> { running: boolean, pendingKey: string | null }

  function sessionTitle(sessionId) {
    const row = sessions?.list?.getSnapshot?.()?.byId?.[sessionId]
    const raw = typeof row?.title === 'string' ? row.title.trim() : ''
    return raw || t('notify.defaultSessionTitle')
  }

  function handleEvent(eventType, sessionId) {
    const cfg = notifyStore.getSnapshot()
    const unfocused = unfocusedFn()

    // 1. Desktop Notification
    let shouldNotify = false
    if (eventType === 'turnComplete') {
      shouldNotify = cfg.turnCompleteNotify === 'always' || (cfg.turnCompleteNotify === 'unfocused' && unfocused)
    } else if (eventType === 'approval') {
      shouldNotify = cfg.approvalNotify === true
    } else if (eventType === 'question') {
      shouldNotify = cfg.questionNotify === true
    }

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

  function seedSnapshot() {
    prevState.clear()
    const snap = statusSource.getSnapshot()
    if (!snap || typeof snap.forEach !== 'function') return
    snap.forEach((st, sessionId) => {
      prevState.set(sessionId, {
        running: st?.running === true,
        pendingKey: st?.pendingInteraction?.key ?? null,
      })
    })
  }

  function onStatusChange() {
    if (disposed) return
    const snap = statusSource.getSnapshot()
    if (!snap || typeof snap.forEach !== 'function') return
    snap.forEach((st, sessionId) => {
      const prev = prevState.get(sessionId)
      const nextRunning = st?.running === true
      const nextPending = st?.pendingInteraction
      const nextPendingKey = nextPending?.key ?? null

      if (prev) {
        if (prev.running === true && nextRunning === false) {
          handleEvent('turnComplete', sessionId)
        }
        if (nextPending && nextPendingKey && nextPendingKey !== prev.pendingKey) {
          const kind = classifyPendingInteraction(nextPending)
          if (kind === 'approval') handleEvent('approval', sessionId)
          else if (kind === 'question') handleEvent('question', sessionId)
        }
      }
      prevState.set(sessionId, { running: nextRunning, pendingKey: nextPendingKey })
    })
  }

  function syncSubscription() {
    if (disposed) return
    const active = hasAnyNotifyOrSoundEnabled(notifyStore.getSnapshot())
    if (active && !unsubStatus) {
      seedSnapshot()
      unsubStatus = statusSource.subscribe(onStatusChange)
    } else if (!active && unsubStatus) {
      try { unsubStatus() } catch { /* ignore */ }
      unsubStatus = null
      prevState.clear()
    }
  }

  const unsubStore = notifyStore.subscribe(syncSubscription)
  syncSubscription()

  return () => {
    if (disposed) return
    disposed = true
    unsubStore()
    if (unsubStatus) {
      try { unsubStatus() } catch { /* ignore */ }
      unsubStatus = null
    }
    prevState.clear()
  }
}
