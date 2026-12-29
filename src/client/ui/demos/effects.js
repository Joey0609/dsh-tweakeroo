import {
  DEFAULT_EFFORT_SLIDER_SETTINGS, buildStarfieldWidget, createEffortPainter,
  effortIndexFromRatio, effortSliderCss, effortStarRates, triggerMaxBurst,
} from '../../features/composer/effort-slider.js'
import {
  advanceRevealCount, STREAM_FADE_CHARS, streamFadeAlpha, streamFadeBucket,
} from '../../features/smooth-stream.js'
import { demoPointer } from './shared.js'

function effortDemoSeek(root, en) {
  const menu = document.createElement('div')
  menu.style.cssText = 'position:absolute;inset:47px 24px auto;padding:6px;border-radius:14px;background:var(--dsw-specific-menu,var(--dsw-alias-bg-layer-2,transparent));border:1px solid var(--dsw-alias-border-l1,rgba(128,128,128,.2));pointer-events:none'
  root.append(menu)
  // Keep both the widget and its CSS out of live menu scans / engine cleanup.
  const shadow = menu.attachShadow({ mode: 'open' })
  const style = document.createElement('style')
  style.textContent = effortSliderCss() + '\n*,*::after{transition:none!important;animation-play-state:paused!important}'
  const row = document.createElement('div')
  row.style.cssText = 'display:flex;justify-content:space-between;padding:0 10px;font-size:14px;line-height:34px'
  const value = document.createElement('span')
  row.append(en ? 'Reasoning effort' : '推理等级', value)
  const widget = buildStarfieldWidget(true)
  shadow.append(style, row, widget)
  const efforts = ['off', 'low', 'medium', 'high', 'max']
  const labels = en ? { low: 'Low', medium: 'Medium', high: 'High', max: 'Max' }
    : { low: '低', medium: '中', high: '高', max: '最高' }
  const paint = createEffortPainter(() => DEFAULT_EFFORT_SLIDER_SETTINGS, true)
  const pointer = demoPointer(root)
  const sparks = []
  triggerMaxBurst(widget._parts.burst, 1, (spark, frames, duration) => {
    const anim = spark.animate(frames, duration)
    anim.pause()
    sparks.push(anim)
  })
  widget._parts.burst.style.left = 'var(--tces-live-knob)'
  // Integrate star & sweep clocks across the full 0..300 loop (no end-of-loop freeze),
  // showing drag Low->Max (frames 24..132) then clicking the Codex ∞ button (frame 207).
  const samples = []
  const PERSISTENT_CLICK_FRAME = 207
  let near = 0, far = 0, burstAt = null
  for (let frame = 0; frame <= 300; frame++) {
    const t = Math.max(0, Math.min(1, (frame - 24) / 108))
    const ratio = .25 + .75 * t * t * (3 - 2 * t)
    const idx = effortIndexFromRatio(efforts, ratio)
    const persistent = frame >= PERSISTENT_CLICK_FRAME
    const ms = frame * 1000 / 60
    if (idx === efforts.length - 1 && burstAt === null) burstAt = ms
    samples.push({ ratio, idx, persistent, ms, near, far })
    const { rate, farRate } = effortStarRates(ratio)
    near += rate * 1000 / 60
    far += farRate * 1000 / 60
  }
  let animations = [], previousKey
  return (p) => {
    const clampedP = Math.max(0, Math.min(1, p))
    const frame = Math.round(clampedP * 300)
    const sample = samples[frame]
    const { ratio, idx, persistent, ms } = sample
    const key = `${ratio}|${persistent ? 1 : 0}`
    if (previousKey !== key) {
      if (persistent) value.textContent = 'Persistent'
      paint(
        widget,
        value,
        efforts,
        idx,
        persistent ? undefined : ratio,
        labels,
        { available: true, active: persistent, label: 'Persistent' },
      )
      previousKey = key
    }
    // CSS starts paused at zero. Wait for playback before querying live animations.
    if (frame > 0 && !animations.length) {
      animations = widget.getAnimations({ subtree: true }).filter(a => a.animationName).map(anim => {
        const target = anim.effect.target
        const clock = target.classList.contains('tces-star') ? 'near' : target.classList.contains('tces-far-star') ? 'far' : 'ms'
        return { anim, clock }
      })
    }
    for (const { anim, clock } of animations) anim.currentTime = sample[clock]
    for (const spark of sparks) spark.currentTime = Math.max(0, ms - burstAt)

    // Pointer path: approach Low knob (x=107) -> drag to Max (x=263) -> glide to ∞ button (x=301) -> click -> leave.
    const knobX = 55 + 208 * ratio
    const infinityX = 301
    let px, py, press, opacity
    if (frame <= 156) {
      const approach = Math.max(0, 1 - clampedP / .08) ** 2
      px = knobX - 28 * approach
      py = 104 + 34 * approach
      press = Math.max(0, Math.min(1, (clampedP - .07) / .03, (.47 - clampedP) / .03))
      opacity = 1 - approach * .85
    } else if (frame <= 228) {
      const moveT = Math.max(0, Math.min(1, (frame - 156) / 36))
      const smoothMove = moveT * moveT * (3 - 2 * moveT)
      px = 263 + (infinityX - 263) * smoothMove
      py = 104 - 5 * Math.sin(smoothMove * Math.PI)
      const clickDist = Math.abs(frame - PERSISTENT_CLICK_FRAME)
      press = clickDist <= 10 ? 1 - clickDist / 10 : 0
      opacity = 1
    } else {
      const leave = Math.max(0, Math.min(1, (frame - 228) / 36))
      const ease = leave * leave
      px = infinityX + 14 * ease
      py = 104 + 34 * ease
      press = 0
      opacity = 1 - ease
    }
    pointer(px, py, press, opacity)
  }
}

function streamDemoSeek(root, en) {
  const chunks = en
    ? ['The moon ', 'reflects sunlight. ', 'As it orbits Earth, ', 'we see different parts ', 'of its sunlit side.']
    : ['月亮本身并不发光，', '我们看到的是它反射的阳光。', '随着月亮绕地球运行，', '我们看到的亮面大小会变化，', '于是就有了月相。']
  const text = chunks.join('')
  const rows = document.createElement('div')
  rows.style.cssText = 'position:absolute;inset:6px 16px;display:grid;grid-template-rows:1fr 1fr;pointer-events:none;font-size:13px;line-height:19px;white-space:normal'
  root.append(rows)
  function output(label) {
    const block = document.createElement('div')
    const mode = document.createElement('div')
    mode.style.cssText = 'font-size:12px;font-weight:500;line-height:24px;color:var(--dsw-alias-label-secondary,inherit)'
    mode.textContent = label
    const body = document.createElement('div')
    block.append(mode, body)
    rows.append(block)
    return body
  }
  const raw = output(en ? 'Original' : '原始输出')
  const smooth = output(en ? 'Smoothed' : '平滑输出')
  const prefix = document.createTextNode('')
  // Local spans keep the fades isolated from document-wide CSS.highlights.
  const tail = Array.from({ length: STREAM_FADE_CHARS }, () => document.createElement('span'))
  smooth.append(prefix, ...tail)
  // Replay one synthetic delivery schedule through the real adaptive reveal function.
  const deliveries = [0, 32, 85, 120, 175]
  const samples = []
  const revealed = []
  const clock = {}
  let target = 0, shown = 0
  for (let frame = 0; frame <= 222; frame++) {
    const delivery = deliveries.indexOf(frame)
    if (delivery >= 0) target += chunks[delivery].length
    const next = advanceRevealCount(shown, target, 1000 / 60, clock)
    while (revealed.length < next) revealed.push(frame)
    shown = next
    samples.push({ target, shown, frame })
  }
  return (p) => {
    const sample = samples[Math.round(p * 300)]
    const split = Math.max(0, sample.shown - STREAM_FADE_CHARS)
    if (raw.textContent.length !== sample.target) raw.textContent = text.slice(0, sample.target)
    if (prefix.data.length !== split) prefix.data = text.slice(0, split)
    tail.forEach((span, i) => {
      const index = split + i
      const char = index < sample.shown ? text[index] : ''
      if (span.textContent !== char) span.textContent = char
      const elapsed = (sample.frame - revealed[index]) * 1000 / 60
      span.style.opacity = index < sample.shown ? String(streamFadeAlpha(streamFadeBucket(elapsed))) : ''
    })
  }
}

export function createEffectsScene(root, id, en) {
  const isEffort = id === 'effort-slider'
  const render = isEffort ? effortDemoSeek(root, en) : streamDemoSeek(root, en)
  const cap = isEffort ? 1 : .74
  let last
  const seek = p => {
    const time = Math.max(0, Math.min(cap, p))
    if (last !== time) render(time)
    last = time
  }
  seek(0)
  return { seek, destroy: () => root.replaceChildren() }
}
