import { t } from '../../core/i18n.js'
import {
  EFFORT_KNOB_SHAPES, buildStarfieldWidget, createEffortPainter, effortIndexFromRatio, effortSliderCss, resolveEffortColor,
} from '../../features/composer/effort-slider.js'

// The track and thumb have the same height. Measure both in client coordinates so
// the thumb centre stays under the pointer even when the settings panel is zoomed.
export function effortShapePointerRatio(clientX, { left, width, height }) {
  const travel = Math.max(1, width - height)
  const ratio = Math.max(0, Math.min(1, (clientX - left - height / 2) / travel))
  const stop = effortIndexFromRatio(EFFORT_KNOB_SHAPES, ratio) / 2
  return Math.abs(stop - ratio) * travel <= height / 4 ? stop : ratio
}

export function effortShapeKeyIndex(index, key) {
  switch (key) {
    case 'Home': return 0
    case 'End': return 2
    case 'ArrowLeft': case 'ArrowDown': return Math.max(0, index - 1)
    case 'ArrowRight': case 'ArrowUp': return Math.min(2, index + 1)
    default: return null
  }
}

// Match the actual three knob geometries. Turn the square only while circular,
// so its orientation changes invisibly as the pointer crosses the centre.
export function effortShapeFrame(ratio) {
  const square = Math.max(0, 1 - 2 * ratio)
  const diamond = Math.max(0, 2 * ratio - 1)
  const width = 28 - 8 * diamond
  const height = width - 2 * square
  return {
    index: effortIndexFromRatio(EFFORT_KNOB_SHAPES, ratio),
    // The painter normally fills to the thumb centre. At the stops, expose
    // the entire rounded end behind the diamond, or none behind the squircle.
    fillEdge: ratio === 0 ? '0%' : ratio === 1 ? '100%' : null,
    knobStyle: {
      width: `${width}px`, height: `${height}px`,
      margin: `${-height / 2}px 0 0 ${-width / 2}px`,
      borderRadius: `${14 - 4 * square - 9 * diamond}px`,
      transform: diamond ? 'rotate(45deg)' : 'none',
    },
  }
}

function mountEffortShapePreview(host) {
  // The menu engine removes its own widgets on disable. Isolate this one, like
  // the settings demo, so the preview also works with the main switch off.
  const root = host.shadowRoot || host.attachShadow({ mode: 'open' })
  const style = document.createElement('style')
  style.textContent = effortSliderCss() + `
    .dsh-tweakeroo-effort-widget { padding:0; pointer-events:none }
    .tces-knob-motion { transition:none }
    .tces-visuals { overflow:hidden }
    .dsh-tweakeroo-effort-widget[data-stars-off="1"] .tces-track { box-shadow:none }
    @media (prefers-reduced-motion:reduce) {
      *,*::after { transition:none!important; animation-play-state:paused!important }
    }`
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)')
  const widget = buildStarfieldWidget(reduced?.matches)
  root.replaceChildren(style, widget)
  const { knob, visuals } = widget._parts
  let current = null, frame
  function update(target, dragging, accent, starfield) {
    cancelAnimationFrame(frame)
    const paint = createEffortPainter(() => ({ knobShape: 'circle', accent, starfield }), reduced?.matches)
    function render(ratio) {
      current = ratio
      const { index, knobStyle, fillEdge } = effortShapeFrame(ratio)
      paint(widget, null, EFFORT_KNOB_SHAPES, index, ratio)
      Object.assign(knob.style, knobStyle)
      if (fillEdge) visuals.style.setProperty('--tces-fill-edge', fillEdge)
    }
    if (current === null || current === target || dragging || reduced?.matches) {
      render(target)
      return
    }
    const from = current, start = performance.now()
    function step(now) {
      const progress = Math.max(0, Math.min(1, (now - start) / 170))
      render(progress === 1 ? target : target + (from - target) * (1 - progress) ** 3)
      if (progress < 1) frame = requestAnimationFrame(step)
    }
    frame = requestAnimationFrame(step)
  }
  return { update, dispose() { cancelAnimationFrame(frame); root.replaceChildren() } }
}

const EFFORT_SHAPE_CSS = `
  [data-tweakeroo-row]:has(> .dsh-tk-shapes) { flex-wrap:wrap; row-gap:8px!important }
  [data-tweakeroo-row]:has(> .dsh-tk-shapes) > div:first-child { flex-basis:130px!important }
  .dsh-tk-shapes { flex:0 1 230px; min-width:0; max-width:100%; margin-inline-start:auto; user-select:none }
  .dsh-tk-shapes [role=slider] { height:28px; border-radius:14px; cursor:grab; touch-action:pan-y }
  .dsh-tk-shapes [role=slider]:active { cursor:grabbing }
  .dsh-tk-shapes [aria-hidden] { pointer-events:none }
  .dsh-tk-shapes :focus-visible { outline:2px solid var(--dsw-alias-brand-primary); outline-offset:2px }
  .dsh-tk-shape-labels { display:grid; grid-template-columns:1fr auto 1fr; margin-top:3px }
  .dsh-tk-shape-labels button { display:flex; align-items:center; gap:4px; font:inherit; font-size:11px;
    min-height:26px; padding:0; border:0; background:none; cursor:pointer; color:var(--dsw-alias-label-secondary) }
  .dsh-tk-shape-labels button:first-child { justify-self:start }
  .dsh-tk-shape-labels button:last-child { justify-self:end }
  .dsh-tk-shape-labels button:hover { color:var(--dsw-alias-label-primary) }
  .dsh-tk-shape-labels button[aria-pressed=true] { font-weight:600; color:var(--dsw-alias-brand-primary);
    color:color-mix(in srgb, var(--tk-shape-accent) 72%, var(--dsw-alias-label-primary)) }
  .dsh-tk-shape-labels button::before { content:''; width:9px; height:9px; box-sizing:border-box;
    border:1px solid currentColor; border-radius:2.5px; flex:none }
  .dsh-tk-shape-labels button:nth-child(2)::before { border-radius:50% }
  .dsh-tk-shape-labels button:last-child::before { transform:rotate(45deg); border-radius:2px }
  .dsh-tk-shape-labels button[aria-pressed=true]::before { background:currentColor }
  @media (any-pointer:coarse) {
    .dsh-tk-shapes [role=slider] { position:relative }
    .dsh-tk-shapes [role=slider]::before { content:''; position:absolute; inset:-8px 0 }
    .dsh-tk-shape-labels { margin-top:8px }
    .dsh-tk-shape-labels button { min-height:44px; min-width:44px; justify-content:center }
  }
`

export function createEffortShapeSlider(R) {
  const h = R.createElement
  const useLayout = R.useLayoutEffect || R.useEffect
  return function EffortShapeSlider({ open, settings, onChange }) {
    const host = R.useRef(null), preview = R.useRef(null), pointer = R.useRef(null)
    const [draft, setDraft] = R.useState(null)
    const saved = Math.max(0, EFFORT_KNOB_SHAPES.indexOf(settings.knobShape))
    const ratio = draft ?? saved / 2
    const active = effortIndexFromRatio(EFFORT_KNOB_SHAPES, ratio)
    const labels = EFFORT_KNOB_SHAPES.map(shape => t(`general.effort.knob.${shape}`))

    useLayout(() => {
      if (!open) { setDraft(null); return }
      preview.current = mountEffortShapePreview(host.current)
      return () => {
        pointer.current = null
        preview.current.dispose()
        preview.current = null
      }
    }, [open])
    useLayout(() => {
      preview.current?.update(ratio, draft !== null, settings.accent, settings.starfield)
    }, [open, ratio, draft, settings.accent, settings.starfield])

    function select(index) {
      pointer.current = null
      setDraft(null)
      if (index !== saved) onChange(EFFORT_KNOB_SHAPES[index])
    }
    function cancel(e) {
      if (pointer.current !== e.pointerId) return
      pointer.current = null
      setDraft(null)
    }
    const at = e => effortShapePointerRatio(e.clientX, e.currentTarget.getBoundingClientRect())
    return h('div', {
      className: 'dsh-tk-shapes',
      style: { '--tk-shape-accent': resolveEffortColor('medium', .5, settings.accent) },
    },
      h('style', null, EFFORT_SHAPE_CSS),
      h('div', {
        role: 'slider', tabIndex: 0, 'aria-label': t('general.effort.knob'),
        'aria-valuemin': 0, 'aria-valuemax': 2, 'aria-valuenow': active, 'aria-valuetext': labels[active],
        onPointerDown(e) {
          if (e.button !== 0 || pointer.current !== null) return
          e.currentTarget.setPointerCapture(e.pointerId)
          pointer.current = e.pointerId
          setDraft(at(e))
        },
        onPointerMove(e) { if (pointer.current === e.pointerId) setDraft(at(e)) },
        onPointerUp(e) {
          if (pointer.current === e.pointerId) select(effortIndexFromRatio(EFFORT_KNOB_SHAPES, at(e)))
        },
        onPointerCancel: cancel, onLostPointerCapture: cancel,
        onKeyDown(e) {
          const index = effortShapeKeyIndex(active, e.key)
          if (index === null) return
          e.preventDefault()
          select(index)
        },
      }, h('div', { ref: host, 'aria-hidden': true })),
      h('div', { className: 'dsh-tk-shape-labels' }, labels.map((label, i) =>
        h('button', { key: EFFORT_KNOB_SHAPES[i], type: 'button', 'aria-pressed': active === i, onClick: () => select(i) }, label),
      )),
    )
  }
}
