import { createEffectsScene } from './effects.js'
import { createComposerScene } from './composer.js'
import { createPromptsScene } from './prompts.js'
import { createWorkspaceScene } from './workspace.js'
import { createLanScene } from './lan.js'
import { createGeneralScene } from './general.js'
import { createSkillPickerScene } from './skill-picker.js'
import { createAnswerStatsScene } from './answer-stats.js'

const DEMO_LOOP_MS = 2500

export const FEATURE_SCENES = Object.freeze({
  'workspace-colors': createGeneralScene,
  'workspace-icons': createGeneralScene,
  'prompt-stash': createGeneralScene,
  'composer-fullscreen': createGeneralScene,
  'message-timestamp': createGeneralScene,
  'skill-picker': createSkillPickerScene,
  'answer-stats': createAnswerStatsScene,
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
  'context-panel': createGeneralScene,
  'time-context': createGeneralScene,
  'followup-suggestions': createGeneralScene,
  'selection-followup': createGeneralScene,
  instructions: createGeneralScene,
  'archive-cleaner': createGeneralScene,
  'taskbar-badge': createGeneralScene,
})

// Most scenes scale as a unit. Dense reports can reflow at the available width.
// Scene creation and all timers are deferred until a preview is actually open.
export function mountFeatureDemo(container, id, english, { position, targets = [] } = {}) {
  if (!Object.hasOwn(FEATURE_SCENES, id)) return () => {}
  const doc = container.ownerDocument
  const win = doc.defaultView
  const stage = doc.createElement('div')
  stage.style.cssText = 'position:absolute;inset:0 auto auto 0;width:360px;height:180px;transform-origin:0 0;overflow:hidden;pointer-events:none;user-select:none;contain:strict;font-size:13px;font-weight:400;line-height:1.5;text-align:left'
  stage.setAttribute('aria-hidden', 'true')
  stage.setAttribute('inert', '')
  // Assemble frame zero off-document. Keep frame mutations out of page observers;
  // the sidebar scenes alone need <use> references to the document's icon sprite.
  const create = FEATURE_SCENES[id]
  const root = create === createWorkspaceScene ? stage : stage.attachShadow?.({ mode: 'open' }) ?? stage
  const scene = create(root, id, english)
  const minHeight = container.style.minHeight
  if (scene.resize) {
    stage.style.width = '100%'
    stage.style.height = `${scene.height ?? 180}px`
    container.style.minHeight = stage.style.height
  }
  const duration = scene.duration ?? DEMO_LOOP_MS
  const motion = win.matchMedia?.('(prefers-reduced-motion: reduce)')
  let ready = false
  let lastTime = null
  let elapsed = 0
  let rendered = 0
  let handle = null
  let disposed = false
  const draw = progress => {
    if (progress === rendered) return
    scene.seek(progress)
    rendered = progress
  }
  const frame = (now) => {
    handle = null
    if (disposed || doc.hidden) return
    if (lastTime !== null) elapsed += now - lastTime
    lastTime = now
    const once = motion?.matches
    draw((once ? Math.min(elapsed, duration) : elapsed % duration) / duration)
    if (!once || elapsed < duration) handle = win.requestAnimationFrame(frame)
  }
  const sync = () => {
    lastTime = null
    if (handle !== null) win.cancelAnimationFrame(handle)
    handle = null
    if (!ready || doc.hidden || disposed) return
    if (motion?.matches && scene.still != null) return draw(scene.still)
    handle = win.requestAnimationFrame(frame)
  }
  // One pre-paint pass positions and scales the popup. Don't charge opening
  // layout to the playback clock, or the first visible motion can jump ahead.
  const layout = width => {
    if (disposed || (!ready && !width)) return
    position?.()
    if (width != null) {
      if (scene.resize) scene.resize(width)
      else stage.style.transform = width === 360 ? '' : `scale(${width / 360})`
    }
    if (!ready) {
      ready = true
      sync()
    }
  }
  const observer = win.ResizeObserver ? new win.ResizeObserver(entries => {
    layout(entries.find(entry => entry.target === container)?.contentRect.width)
  }) : null
  const resize = () => layout(container.clientWidth)
  if (observer) {
    observer.observe(container)
    for (const target of targets) observer.observe(target)
  } else {
    resize()
    win.addEventListener('resize', resize)
  }
  container.appendChild(stage)
  doc.addEventListener('visibilitychange', sync)
  motion?.addEventListener?.('change', sync)
  return () => {
    if (disposed) return
    disposed = true
    if (handle !== null) win.cancelAnimationFrame(handle)
    observer?.disconnect()
    if (!observer) win.removeEventListener('resize', resize)
    motion?.removeEventListener?.('change', sync)
    doc.removeEventListener('visibilitychange', sync)
    stage.remove()
    if (scene.resize) container.style.minHeight = minHeight
    scene.destroy?.()
  }
}
