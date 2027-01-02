// Chart colors and reservation stripes adapted from dsh-context 0.101.1.
// Copyright 2025 bowenliang123 (Apache-2.0). Modified for the Tweakeroo dock and legend.
import { serviceOf } from '../../core/services.js'
import { t, useLocaleRevision } from '../../core/i18n.js'
import { createContextCache } from './context-cache.js'
import { contextComposition, contextMessageWeights, contextReading, contextUsagePercent } from './context-meter.js'

// Only swap the native header, bar and legend while our content is mounted.
// DSH owns the dialog surface, positioning and all trigger states.
export const METER_STYLES = `
  div[role="dialog"]:has(> .tw-context-popover) {
    width: max-content; min-width: min(300px, calc(100vw - 24px)); max-width: min(440px, calc(100vw - 24px));
    padding: 16px;
  }
  div[role="dialog"]:has(> .tw-context-popover) > :is(div:nth-child(-n+2), dl:first-of-type) { display: none; }
  div[role="dialog"]:has(> .tw-context-popover:empty) { visibility: hidden; }
  .tw-context-popover {
    --tw-free: color-mix(in srgb, var(--color-neutral-500, oklch(55.6% 0 none)) 18%, transparent);
    font-size: 12px; line-height: 18px; font-variant-numeric: tabular-nums;
    color: var(--dsw-alias-label-secondary); overflow-wrap: anywhere;
  }
  body[data-ds-dark-theme] .tw-context-popover {
    --tw-free: color-mix(in srgb, var(--color-neutral-500, oklch(55.6% 0 none)) 32%, transparent);
  }
  .tw-meter-title {
    display: flex; align-items: center; flex-wrap: wrap; gap: 2px 16px;
    padding-bottom: 8px; border-bottom: 0.5px solid var(--dsw-alias-border-l2);
    font-weight: 500; color: var(--dsw-alias-label-primary);
  }
  .tw-meter-label { display: inline-flex; align-items: center; gap: 6px; min-width: 0; }
  .tw-meter-label svg { flex: none; }
  .tw-meter-total { margin-inline-start: auto; text-align: end; min-width: 0; }
  .tw-meter-track { position: relative; overflow: hidden; height: 8px; margin: 10px 0; border-radius: 3px; background-color: var(--tw-free); }
  .tw-meter-reserve { position: absolute; inset-block: 0; right: 0; border-left: 2px solid var(--dsw-alias-state-warn-primary);
    background-image: repeating-linear-gradient(45deg, color-mix(in srgb, var(--dsw-alias-state-warn-primary) 24%, transparent) 0 5px, transparent 5px 10px); }
  .tw-meter-list { display: grid; grid-template-columns: minmax(min(76px, 35%), 1fr) auto auto; gap: 6px 16px; margin: 0; }
  .tw-meter-list > div { display: grid; grid-column: 1 / -1; grid-template-columns: subgrid; align-items: baseline; }
  .tw-meter-list dt { display: flex; gap: 6px; min-width: 0; color: var(--dsw-alias-label-tertiary, var(--dsw-alias-label-secondary)); }
  .tw-meter-list dt::before { content: ''; flex: none; width: 8px; height: 8px; margin-top: 5px; border-radius: 2px; background: var(--tw-chip); }
  .tw-meter-list dd { min-width: 0; margin: 0; text-align: end; }
  .tw-meter-list dd:last-child { grid-column: 3; }
  .tw-meter-list .tw-meter-excess, .tw-meter-excess dt { color: var(--dsw-alias-state-error-primary); }
  @media (max-width: 320px) {
    .tw-meter-title, .tw-meter-list { column-gap: 8px; }
  }
  @keyframes tw-meter-arrive { from { transform: translateY(5px) scale(.99); opacity: .72; } }
  @media (prefers-reduced-motion: no-preference) {
    /* The section survives refreshes, even when the fallback legend is replaced. */
    .tw-context-popover:not(:empty) {
      transform-origin: center bottom;
      animation: tw-meter-arrive 180ms cubic-bezier(.2, .8, .2, 1);
    }
  }
`

export const METER_LAYER_PATH = 'M8 1.5 14.5 5 8 8.5 1.5 5Z M1.5 8 8 11.5 14.5 8 M1.5 11 8 14.5 14.5 11'

// Scope the standard 500-level chart palette to our marks. The fallbacks also
// work when the surrounding document doesn't publish the palette variables.
export const METER_PALETTE = {
  system: 'var(--color-indigo-500, oklch(58.5% .233 277.117))',
  tools: 'var(--color-amber-500, oklch(76.9% .188 70.08))',
  user: 'var(--color-green-500, oklch(72.3% .219 149.579))',
  injected: 'var(--color-purple-500, oklch(62.7% .265 303.9))',
  skills: 'var(--color-orange-500, oklch(70.5% .213 47.604))',
  assistant: 'var(--color-blue-500, oklch(62.3% .214 259.815))',
  results: 'var(--color-teal-500, oklch(70.4% .14 182.503))',
  free: 'var(--tw-free)', over: 'var(--dsw-alias-state-error-primary)',
  occupied: 'var(--dsw-alias-label-tertiary)',
}

// One gradient, one paint. Category changes never animate through invented widths.
export function meterTrack({ rows, missing }, { used, capacity }) {
  const priced = rows.reduce((sum, row) => sum + row.band, 0)
  const width = Math.max(capacity, priced, missing ? used : 0)
  const stops = []
  let edge = 0
  function paint(key, size) {
    if (size <= 0) return
    const start = 100 * edge / width
    edge += size
    stops.push(`${METER_PALETTE[key]} ${start}% ${100 * edge / width}%`)
  }
  for (const row of rows) paint(row.key, row.band)
  if (missing) paint('occupied', used - priced)
  return stops.length ? `linear-gradient(to right, ${stops.join(', ')}, transparent ${100 * edge / width}%)` : 'none'
}

// Like the native usage breakdown, show grouped counts without rounding to k/M.
export function meterAmount(tokens, format, estimated = true) {
  return `${estimated ? '≈' : ''}${format(tokens)} tok`
}

export function meterTotal({ used, capacity, projected }, format) {
  return `${projected ? '≈' : ''}${format(used)} / ${format(capacity)} tok`
}

function MeterLegend({ composition, reading, format, reserve, waiting, fallback }) {
  const el = React.createElement
  const { capacity, free, over, projected } = reading
  const { rows, missing } = composition
  const status = t(waiting ? 'meter.pending' : fallback ?? 'meter.partial')
  const entries = rows.map(({ key, tokens, share }) => el('div', { key, style: { '--tw-chip': METER_PALETTE[key] } },
    el('dt', null, t(`meter.${key}`)),
    el('dd', { title: t('meter.ofUsed'), 'aria-label': tokens == null ? undefined : `${t('meter.ofUsed')} ${share}%` },
      tokens == null ? '' : `${share}%`),
    el('dd', { title: tokens == null ? status : undefined }, tokens == null ? (waiting ? '…' : '—') : meterAmount(tokens, format))))
  const balance = over ? 'over' : 'free'
  const remaining = over || free
  const reserveLabel = reserve?.capacity === capacity
    ? `${t('meter.trigger')} · ${format(reserve.trigger)}\n${t('meter.headroom')} · ${format(capacity - reserve.trigger)}`
    : undefined
  return el(React.Fragment, null,
    el('div', { className: 'tw-meter-track', style: { backgroundImage: meterTrack(composition, reading) } },
      reserveLabel && el('span', { className: 'tw-meter-reserve', role: 'img', 'aria-label': reserveLabel, title: reserveLabel,
        style: { left: `${100 * reserve.trigger / capacity}%` } })),
    el('dl', { className: 'tw-meter-list', 'aria-label': waiting ? status : undefined }, entries,
      !waiting && missing > 0 && el('div', { role: 'status', style: { '--tw-chip': METER_PALETTE.occupied } },
        el('dt', null, status), el('dd', null, meterAmount(missing, format))),
      el('div', { className: over ? 'tw-meter-excess' : undefined, style: { '--tw-chip': METER_PALETTE[balance] } },
        el('dt', null, t(`meter.${balance}`)),
        el('dd', { title: t('meter.ofWindow') }, `${Math.round(remaining / capacity * 1000) / 10}%`),
        el('dd', null, meterAmount(remaining, format, projected)))))
}

// Only subscribe to the paged Chat store when the numeric endpoint failed.
function MeterChatLegend({ hooks, reading, breakdown, format, timedOut }) {
  const order = hooks.useChat(view => view?.order)
  const nodes = hooks.useChat(view => view?.nodes)
  const weights = React.useMemo(() => contextMessageWeights(nodes), [order, nodes])
  return React.createElement(MeterLegend, { composition: contextComposition(reading, breakdown, weights), reading, format,
    fallback: timedOut ? 'meter.timeout' : 'meter.unavailable' })
}

function MeterReport({ hooks, reading, cache }) {
  useLocaleRevision(React)
  const el = React.createElement
  const breakdown = hooks.useProjection('contextBreakdown')
  const [frame, setFrame] = React.useState(() => cache.peek(breakdown))
  const [slow, setSlow] = React.useState(false)
  const current = frame?.breakdown === breakdown ? frame : null
  const waiting = !current
  React.useLayoutEffect(() => cache.watch(breakdown, setFrame), [cache, breakdown])
  // On a cold open, wait briefly before showing placeholders. Once mounted,
  // keep the seven rows in place, even during a slow refresh.
  React.useEffect(() => {
    if (!waiting) { setSlow(false); return }
    const timer = setTimeout(() => setSlow(true), 120)
    return () => clearTimeout(timer)
  }, [waiting])
  const locale = t('demo.locale')
  const format = React.useMemo(() => new Intl.NumberFormat(locale).format, [locale])
  const section = { className: 'tw-context-popover', 'aria-busy': waiting }
  if (waiting && !frame && !slow) return el('section', section)
  let legend
  if (current?.state === 'chat') {
    legend = el(MeterChatLegend, { hooks, reading, breakdown, format, timedOut: current.timedOut })
  } else {
    const composition = contextComposition(reading, breakdown, current?.weights)
    legend = el(MeterLegend, { reading, composition, format, reserve: current?.reserve, waiting })
  }
  return el('section', section,
    el('div', { className: 'tw-meter-title' },
      el('span', { className: 'tw-meter-label' },
        el('svg', { width: 14, height: 14, viewBox: '0 0 16 16', fill: 'none', stroke: 'currentColor',
          strokeWidth: 1.3, strokeLinejoin: 'round', strokeLinecap: 'round', 'aria-hidden': true },
          el('path', { d: METER_LAYER_PATH })),
        t('meter.usage', { percent: contextUsagePercent(reading) })),
      el('span', { className: 'tw-meter-total' }, meterTotal(reading, format))),
    legend)
}

// The native meter and its portalled dialog share a per-instance CSS anchor.
// Never fall back to the first open dialog or to a prefix match across sessions.
export function contextDialogIndex(anchor, positions) {
  if (typeof anchor !== 'string' || !/^--dsh-context-[\w-]+$/.test(anchor)) return -1
  const index = positions.indexOf(anchor)
  return index === positions.lastIndexOf(anchor) ? index : -1
}

function nativeContextDialog(doc, anchor) {
  const dialogs = doc.querySelectorAll('div[role="dialog"][style*="--dsh-context-"]')
  const index = contextDialogIndex(anchor, Array.from(dialogs, node => node.style.positionAnchor))
  const dialog = dialogs[index]
  return dialog?.querySelector(':scope > div:first-child + div') ? dialog : null
}

// Observe only this dock. A synchronous store update lets the report join the
// native dialog before paint without intercepting clicks, focus or Escape.
function useContextDialog(marker) {
  const current = React.useRef(null)
  const subscribe = React.useCallback(notify => {
    const dock = marker.current?.closest('[data-composer-dock]')
    const win = dock?.ownerDocument.defaultView
    if (!win?.MutationObserver || !win.CSS?.supports('selector(:has(*))')) return () => {}
    let retry
    const sync = (allowRetry = true) => {
      if (retry != null) win.cancelAnimationFrame(retry)
      const root = dock.querySelector(':scope > span[style*="--dsh-context-"]:has(button[aria-haspopup="dialog"][aria-expanded="true"])')
      const anchor = root?.style.anchorName
      const next = anchor ? nativeContextDialog(dock.ownerDocument, anchor) : null
      if (anchor && !next && allowRetry) retry = win.requestAnimationFrame(() => sync(false))
      if (current.current !== next) {
        current.current = next
        notify()
      }
    }
    const observer = new win.MutationObserver(records => {
      if (records.some(record => record.target === dock || record.attributeName === 'aria-expanded')) sync()
    })
    observer.observe(dock, { subtree: true, childList: true, attributeFilter: ['aria-expanded'] })
    sync()
    return () => {
      observer.disconnect()
      if (retry != null) win.cancelAnimationFrame(retry)
    }
  }, [marker])
  return React.useSyncExternalStore(subscribe, () => current.current)
}

function ContextPanel({ hooks, reading }) {
  const el = React.createElement
  const marker = React.useRef(null)
  const [cache] = React.useState(() => createContextCache(hooks.sessionId))
  const dialog = useContextDialog(marker)
  return el('span', { hidden: true, ref: marker },
    dialog && el('style', null, METER_STYLES),
    dialog && ReactDOM.createPortal(el(MeterReport, { hooks, reading, cache }), dialog))
}

function ContextMeterSlot(hooks) {
  const reading = contextReading(hooks.useProjection?.('contextPressure'))
  if (!reading || !hooks.useChat || typeof ReactDOM === 'undefined' || !ReactDOM?.createPortal) return null
  return React.createElement(ContextPanel, { hooks, reading, key: hooks.sessionId })
}

export function installContextPanel(ctx, store) {
  const slots = serviceOf(ctx, 'slots')
  if (!slots?.inject || !slots.register) return () => {}
  const dock = 'conversation.composer.dock'
  const bind = () => {
    let remove, changing = false
    function reconcile() {
      if (changing) return // slot registration may notify subscribers synchronously
      changing = true
      try {
        const occupied = slots.entries?.(dock)?.some(item => item.options?.id === 'context-meter')
        if (occupied) { remove?.(); remove = undefined }
        else remove ??= slots.register({ name: dock, order: 2, id: 'tweakeroo-context-panel' }, ContextMeterSlot)
      } finally { changing = false }
    }
    reconcile()
    const off = slots.subscribe?.(dock, reconcile)
    return () => { off?.(); remove?.() }
  }
  let release
  const sync = () => {
    if (store.getSnapshot().contextPanel === true) release ??= slots.inject(dock, bind)
    else { release?.(); release = undefined }
  }
  const unsubscribe = store.subscribe(sync)
  sync()
  return () => { unsubscribe(); release?.() }
}
