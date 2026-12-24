import { createEffectsScene } from './effects.js'
import { createComposerScene } from './composer.js'
import { createPromptsScene } from './prompts.js'
import { createWorkspaceScene } from './workspace.js'
import { createLanScene } from './lan.js'
import { createGeneralScene } from './general.js'

const DEMO_LOOP_MS = 2500

export const FEATURE_SCENES = Object.freeze({
  'effort-slider': createEffectsScene,
  'model-groups': createComposerScene,
  'smooth-stream': createEffectsScene,
  'paste-dock': createComposerScene,
  'attach-cards': createComposerScene,
  'easter-eggs': createComposerScene,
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
export function mountFeatureDemo(container, id, english) {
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
