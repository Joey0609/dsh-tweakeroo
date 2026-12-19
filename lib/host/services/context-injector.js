// Context injection & prompt assembly controller:
// - Controls `time-context` in `agent/pre-step` & runtime-context snapshot:
//   - 'default': untouched
//   - 'compact': strips verbose ~280-char time-context and injects ~46-char compact date line
//   - 'remove': strips time-context completely
// - Inspects & filters `system-prompt/assemble` sections, runtime-contexts, tools
// - Injects user-defined custom context rules

export const COMPACT_DATE_CONTEXT_NAME = 'tweakeroo:compact-date'

export function resolveTimeContextMode(settings) {
  if (!settings || typeof settings !== 'object') return 'default'
  if (settings.timeContextMode === 'default' || settings.timeContextMode === 'compact' || settings.timeContextMode === 'remove') {
    return settings.timeContextMode
  }
  return settings.removeTimeContext === true ? 'remove' : 'default'
}

/**
 * Format a compact single-line date header (e.g., `2026-12-19 (Saturday)`) in the given timezone.
 */
export function formatCompactDateLine(now = new Date(), explicitTimeZone) {
  const date = now instanceof Date && !Number.isNaN(now.getTime()) ? now : new Date()
  let tz = typeof explicitTimeZone === 'string' && explicitTimeZone.trim() !== ''
    ? explicitTimeZone.trim()
    : ''
  if (!tz) {
    try {
      tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
    } catch {
      tz = 'UTC'
    }
  }
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      weekday: 'long',
    }).formatToParts(date)
    const map = Object.create(null)
    for (const p of parts) map[p.type] = p.value
    const ymd = `${map.year}-${map.month}-${map.day}`
    const weekday = map.weekday || ''
    return weekday ? `Current date: ${ymd} ${tz} ${weekday}` : `Current date: ${ymd} ${tz}`
  } catch {
    const y = date.getUTCFullYear()
    const m = String(date.getUTCMonth() + 1).padStart(2, '0')
    const d = String(date.getUTCDate()).padStart(2, '0')
    const weekdays = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
    return `Current date: ${y}-${m}-${d} UTC ${weekdays[date.getUTCDay()]}`
  }
}

export function estimateTokens(text) {
  if (typeof text !== 'string' || text.length === 0) return 0
  return Math.max(1, Math.ceil(text.length / 4))
}

export function stripTimeContextFromDecision(decision) {
  if (!decision || decision.kind === 'reject' || !Array.isArray(decision.messages)) {
    return decision
  }
  const isTimeContext = (msg) => {
    if (msg?.source?.kind === 'time-context') return true
    const sections = msg?.source?.sections
    if (Array.isArray(sections) && sections.length > 0 && sections.every((s) => s?.name === 'time-context')) {
      return true
    }
    return false
  }
  const filtered = decision.messages.filter((msg) => !isTimeContext(msg))
  if (filtered.length === decision.messages.length) return decision
  return { ...decision, messages: filtered }
}

function summarizeEntry(entry) {
  const text = typeof entry?.text === 'string' ? entry.text : ''
  return {
    name: String(entry?.name ?? ''),
    order: typeof entry?.order === 'number' ? entry.order : 0,
    chars: text.length,
    tokens: estimateTokens(text),
    preview: text.slice(0, 280),
    text,
  }
}

export function applyAssemblyRules(assembly, settings, recordSnapshot) {
  if (!assembly || typeof assembly !== 'object') return assembly

  const rawSections = Array.isArray(assembly.sections) ? assembly.sections : []
  const rawContexts = Array.isArray(assembly.contexts) ? assembly.contexts : []
  const rawTools = Array.isArray(assembly.tools) ? assembly.tools : null

  if (typeof recordSnapshot === 'function') {
    recordSnapshot({
      sections: rawSections
        .filter((s) => !String(s?.name ?? '').startsWith('tweakeroo:custom:'))
        .map(summarizeEntry),
      contexts: rawContexts
        .filter((c) => {
          const n = String(c?.name ?? '')
          return !n.startsWith('tweakeroo:custom:') && n !== COMPACT_DATE_CONTEXT_NAME
        })
        .map(summarizeEntry),
    })
  }

  const disabledSections = new Set(settings.disabledSections ?? [])
  const disabledContexts = new Set(settings.disabledContexts ?? [])
  const disabledTools = new Set(settings.disabledTools ?? [])
  const customRules = Array.isArray(settings.customRules) ? settings.customRules : []

  let nextSections = disabledSections.size > 0
    ? rawSections.filter((s) => !disabledSections.has(s?.name))
    : [...rawSections]

  let nextContexts = disabledContexts.size > 0
    ? rawContexts.filter((c) => !disabledContexts.has(c?.name))
    : [...rawContexts]

  if (resolveTimeContextMode(settings) === 'compact') {
    const hasCompact = nextContexts.some((c) => c?.name === COMPACT_DATE_CONTEXT_NAME)
    if (!hasCompact) {
      nextContexts.push({
        name: COMPACT_DATE_CONTEXT_NAME,
        text: formatCompactDateLine(),
        interpolate: false,
      })
    }
  }

  let customOrder = 950
  for (const rule of customRules) {
    if (!rule?.enabled || typeof rule.text !== 'string' || rule.text.trim() === '') continue
    const entryName = `tweakeroo:custom:${rule.id}`
    if (rule.target === 'system') {
      nextSections.push({
        name: entryName,
        order: customOrder++,
        text: rule.text,
        interpolate: false,
      })
    } else {
      nextContexts.push({
        name: entryName,
        text: rule.text,
        interpolate: false,
      })
    }
  }

  let nextTools = rawTools
  if (rawTools && disabledTools.size > 0) {
    nextTools = rawTools.filter((t) => !disabledTools.has(t?.name))
  }

  return {
    ...assembly,
    sections: nextSections,
    contexts: nextContexts,
    ...(nextTools !== null ? { tools: nextTools } : {}),
  }
}

export function createContextController(ctx, getSettings) {
  let latestSnapshot = { sections: [], contexts: [] }

  const recordSnapshot = (snap) => {
    latestSnapshot = snap
  }

  // 1. Outermost pre-step listener for time-context stripping.
  // dsh-time-context registers `agent/pre-step` with `{ prepend: true }` asynchronously.
  // Listening to Cordis's built-in `internal/listener` event lets us re-prepend immediately
  // after any other plugin registers on `agent/pre-step`, guaranteeing we stay at index 0.
  if (typeof ctx?.on === 'function') {
    let disposePreStep = null
    let rePrepending = false
    let queued = false

    const installOutermostPreStep = () => {
      if (rePrepending) return
      rePrepending = true
      try {
        if (typeof disposePreStep === 'function') {
          try { disposePreStep() } catch { /* ignore */ }
          disposePreStep = null
        }
        disposePreStep = ctx.on('agent/pre-step', async (_args, next) => {
          const decision = await next()
          const mode = resolveTimeContextMode(getSettings())
          if (mode === 'default') return decision
          return stripTimeContextFromDecision(decision)
        }, { prepend: true })
      } finally {
        rePrepending = false
      }
    }

    installOutermostPreStep()
    ctx.on('internal/listener', (eventName) => {
      if (eventName !== 'agent/pre-step' || rePrepending || queued) return
      queued = true
      queueMicrotask(() => {
        queued = false
        try {
          installOutermostPreStep()
        } catch {
          // Ignore if plugin fiber was disposed before microtask ran.
        }
      })
    })
    ctx.on('ready', () => { installOutermostPreStep() })
    if (typeof ctx.inject === 'function') {
      ctx.inject(['agents', 'sessionProjections'], () => {
        installOutermostPreStep()
        return () => {
          if (typeof disposePreStep === 'function') {
            try { disposePreStep() } catch { /* ignore */ }
            disposePreStep = null
          }
        }
      })
    }

    // 2. Prompt assembly waterfall for section/context/tool filtering and custom rules.
    ctx.on('system-prompt/assemble', async (assembly, _context, next) => {
      const resolved = await next()
      return applyAssemblyRules(resolved ?? assembly, getSettings(), recordSnapshot)
    }, { prepend: true })
  }

  async function inspectInventory() {
    if (latestSnapshot.sections.length === 0 && latestSnapshot.contexts.length === 0) {
      const sp = ctx?.get?.('systemPrompt') ?? ctx?.systemPrompt
      if (sp && typeof sp.assemble === 'function') {
        try {
          await sp.assemble({})
        } catch {
          // Best-effort dry-run inspection; fall back to empty until first real turn.
        }
      }
    }
    const settings = getSettings()
    const disabledSections = new Set(settings.disabledSections ?? [])
    const disabledContexts = new Set(settings.disabledContexts ?? [])
    const timeContextMode = resolveTimeContextMode(settings)
    return {
      removeTimeContext: timeContextMode === 'remove',
      timeContextMode,
      sections: latestSnapshot.sections.map((s) => ({
        ...s,
        enabled: !disabledSections.has(s.name),
      })),
      contexts: latestSnapshot.contexts.map((c) => ({
        ...c,
        enabled: !disabledContexts.has(c.name),
      })),
      customRules: settings.customRules ?? [],
    }
  }

  return { inspectInventory }
}
