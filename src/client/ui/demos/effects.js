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
  // Integrate both native speed curves once, so reversing time never shifts star phases.
  const samples = []
  let near = 0, far = 0, burstAt = null
  for (let frame = 0; frame <= 222; frame++) {
    const t = Math.max(0, Math.min(1, (frame - 42) / 138))
    const ratio = .25 + .75 * t * t * (3 - 2 * t)
    const idx = effortIndexFromRatio(efforts, ratio)
    const ms = frame * 1000 / 60
    if (idx === efforts.length - 1 && burstAt === null) burstAt = ms
    samples.push({ ratio, idx, ms, near, far })
    const { rate, farRate } = effortStarRates(ratio)
    near += rate * 1000 / 60
    far += farRate * 1000 / 60
  }
  let animations, previous
  return (p) => {
    const sample = samples[Math.round(p * 300)]
    const { ratio, idx, ms } = sample
    if (previous !== ratio) paint(widget, value, efforts, idx, ratio, labels)
    previous = ratio
    if (!animations?.length) {
      animations = widget.getAnimations({ subtree: true }).filter(a => a.animationName).map(anim => {
        const target = anim.effect.target
        const clock = target.classList.contains('tces-star') ? 'near' : target.classList.contains('tces-far-star') ? 'far' : 'ms'
        return { anim, clock }
      })
    }
    for (const { anim, clock } of animations) anim.currentTime = sample[clock]
    for (const spark of sparks) spark.currentTime = Math.max(0, ms - burstAt)
    const approach = Math.max(0, 1 - p / .11) ** 2
    const leave = Math.max(0, (p - .62) / .12) ** 2
    const press = Math.max(0, Math.min(1, (p - .1) / .04, (.64 - p) / .04))
    pointer(55 + 250 * ratio - 32 * approach + 12 * leave, 104 + 41 * (approach + leave), press, 1 - leave)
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
  let target = 0, shown = 0
  for (let frame = 0; frame <= 222; frame++) {
    const delivery = deliveries.indexOf(frame)
    if (delivery >= 0) target += chunks[delivery].length
    const next = advanceRevealCount(shown, target, 1000 / 60, 'silky')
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
  const render = id === 'effort-slider' ? effortDemoSeek(root, en) : streamDemoSeek(root, en)
  let last
  const seek = p => {
    const time = Math.max(0, Math.min(.74, p))
    if (last !== time) render(time)
    last = time
  }
  seek(0)
  return { seek, destroy: () => root.replaceChildren() }
}
