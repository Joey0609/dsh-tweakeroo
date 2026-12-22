// Clean-room Prompt Polish host service for dsh-tweakeroo (MIT, zero dependencies).
// Uses DSH's official `ctx.llm` and `ctx.agentDefaultModel` services to refine user drafts.

import { randomUUID } from 'node:crypto'

export const PROMPT_POLISH_STYLES = Object.freeze(['concise', 'structured', 'engineering'])

const MAX_DRAFT_CHARS = 32000
const DEFAULT_TIMEOUT_MS = 45000
const LIGHTEST_REASONING_EFFORTS = ['none', 'minimal', 'low']

export function pickLightestReasoningEffort(modelInfo) {
  const efforts = modelInfo?.reasoning?.efforts
  if (!Array.isArray(efforts) || efforts.length === 0) return undefined
  for (const preferred of LIGHTEST_REASONING_EFFORTS) {
    const match = efforts.find((e) => String(e?.id || '').toLowerCase() === preferred)
    if (match?.id) return match.id
  }
  return undefined
}

export function sanitizePolishStyle(style) {
  if (style === 'structured' || style === 'engineering') return style
  return 'concise'
}

export function buildPolishSystemPrompt(style, customInstruction = '') {
  const mode = sanitizePolishStyle(style)
  let base = ''
  if (mode === 'structured') {
    base = [
      'You rewrite a user draft into a clear, directly sendable structured prompt.',
      'Rules:',
      '1. Keep the user\'s exact language, intent, technical names, paths, and facts.',
      '2. Organize into concise Markdown headings only where supported by the draft (e.g. Objective, Steps, Constraints, Expected Output — translated to match the draft language). Omit sections that have no content.',
      '3. Never invent requirements, tools, or constraints not present in the draft. If essential context is clearly missing, insert a short placeholder like [TBD: ...] or [待补充：...].',
      '4. Output ONLY the rewritten prompt text with no preamble, explanation, or surrounding code fences.',
    ].join('\n')
  } else if (mode === 'engineering') {
    base = [
      'You refine a rough software engineering request into an actionable, unambiguous developer prompt.',
      'Rules:',
      '1. Preserve every file path, identifier, command, error message, and version verbatim.',
      '2. Clarify scope, target behavior, edge cases/constraints mentioned by the user, and how to verify completion.',
      '3. Match the user\'s language. Do not fabricate files, APIs, or requirements. Mark missing critical details concisely with [TBD: ...] or [待补充：...].',
      '4. Output ONLY the refined prompt text with no preamble or surrounding code fences.',
    ].join('\n')
  } else {
    base = [
      'You rewrite a rough user draft into one clear, natural, ready-to-send prompt.',
      'Rules:',
      '1. Stay faithful to the user\'s original meaning and tone while removing ambiguity and filler.',
      '2. Keep the same language as the draft. Produce cohesive prose (not a heavy template) unless the draft itself lists discrete items.',
      '3. Never fabricate requirements or details. Where key info is missing, briefly note [TBD: ...] or [待补充：...].',
      '4. Output ONLY the rewritten prompt text with no commentary or outer code fences.',
    ].join('\n')
  }

  const extra = typeof customInstruction === 'string' ? customInstruction.trim() : ''
  if (extra) {
    return `${base}\n\nAdditional user preference:\n${extra.slice(0, 800)}`
  }
  return base
}

export function stripOuterCodeFence(text) {
  if (typeof text !== 'string') return ''
  const trimmed = text.trim()
  const match = trimmed.match(/^```(?:markdown|md|text|prompt)?\s*\r?\n([\s\S]*?)\r?\n```$/i)
  return match ? match[1].trim() : trimmed
}

export function createPromptPolishService({ getLlm, getDefaultModel } = {}) {
  function resolveLlm() {
    if (typeof getLlm !== 'function') return null
    try { return getLlm() || null } catch { return null }
  }

  function resolveDefaultModel() {
    if (typeof getDefaultModel !== 'function') return null
    try {
      const sel = getDefaultModel()
      if (sel && typeof sel.provider === 'string' && sel.provider && typeof sel.model === 'string' && sel.model) {
        return { provider: sel.provider, model: sel.model }
      }
    } catch { /* ignore */ }
    return null
  }

  async function listModels() {
    const llm = resolveLlm()
    const defaultModel = resolveDefaultModel()
    if (!llm) {
      return { available: false, defaultModel, models: [] }
    }
    const models = []
    try {
      const providers = typeof llm.listProviders === 'function' ? llm.listProviders() : []
      for (const p of providers) {
        const providerId = p?.id || p?.provider
        if (!providerId) continue
        const providerName = p?.name || providerId
        if (typeof llm.listModels !== 'function') continue
        try {
          const list = await llm.listModels(providerId)
          for (const m of (Array.isArray(list) ? list : [])) {
            const modelId = m?.id || m?.model
            if (!modelId) continue
            const rawEfforts = m?.reasoning?.efforts ?? m?.reasoning?.levels ?? m?.efforts
            const efforts = Array.isArray(rawEfforts)
              ? rawEfforts.flatMap((e) => {
                const id = typeof e === 'string' ? e : (e?.id ?? e?.value ?? '')
                return id ? [{ id, name: typeof e === 'string' ? id : (e?.name ?? e?.label ?? id) }] : []
              })
              : null
            models.push({
              provider: providerId,
              providerName,
              model: modelId,
              name: m?.name || modelId,
              ...(efforts ? { efforts, defaultEffort: m?.reasoning?.defaultEffort } : {}),
            })
          }
        } catch {
          // Skip provider that failed model discovery.
        }
      }
    } catch {
      // Best-effort discovery.
    }
    return {
      available: true,
      defaultModel,
      models,
    }
  }

  async function resolveRoute(explicitProvider, explicitModel) {
    const p = typeof explicitProvider === 'string' ? explicitProvider.trim() : ''
    const m = typeof explicitModel === 'string' ? explicitModel.trim() : ''
    if (p && m) return { provider: p, model: m }
    const def = resolveDefaultModel()
    if (def) return def
    const catalog = await listModels()
    if (catalog.models.length > 0) {
      return { provider: catalog.models[0].provider, model: catalog.models[0].model }
    }
    return null
  }

  async function polish(input = {}) {
    const draft = typeof input.draft === 'string' ? input.draft.trim() : ''
    if (!draft) {
      throw new Error('Draft text is empty')
    }
    if (draft.length > MAX_DRAFT_CHARS) {
      throw new Error(`Draft exceeds ${MAX_DRAFT_CHARS} characters`)
    }

    const llm = resolveLlm()
    if (!llm || (typeof llm.prepareCall !== 'function' && typeof llm.stream !== 'function')) {
      throw new Error('DSH LLM runtime is not available')
    }

    const route = await resolveRoute(input.provider, input.model)
    if (!route) {
      throw new Error('No configured LLM model found in DSH')
    }

    const style = sanitizePolishStyle(input.style)
    const system = buildPolishSystemPrompt(style, input.customInstruction)
    const timeoutMs = Number.isFinite(Number(input.timeoutMs)) && Number(input.timeoutMs) > 0
      ? Math.min(120000, Number(input.timeoutMs))
      : DEFAULT_TIMEOUT_MS

    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(new Error('Prompt polish timed out')), timeoutMs)
    const startedAt = Date.now()

    try {
      const messages = [{
        id: randomUUID(),
        role: 'user',
        content: [{ type: 'text', text: draft }],
        source: { kind: 'dsh-tweakeroo-prompt-polish' },
      }]
      // OpenCode routes by session header. Isolate drafts without a usable session ID.
      const sessionId = typeof input.sessionId === 'string' && input.sessionId !== '__default__'
        && /^[\x21-\x7e]{1,200}$/.test(input.sessionId) ? input.sessionId : randomUUID()
      const request = { sessionId, messages, system, purpose: 'prompt-polish', signal: controller.signal }
      let streamIterable = null

      if (typeof llm.prepareCall === 'function') {
        const prepared = await llm.prepareCall(
          { provider: route.provider, model: route.model, maxTokens: 4096 },
          controller.signal,
          (controls, modelInfo) => {
            const effort = pickLightestReasoningEffort(modelInfo)
            return effort !== undefined ? { ...controls, reasoningEffort: effort } : controls
          },
        )
        streamIterable = prepared.stream({ ...(prepared?.config || route), ...request })
      } else {
        streamIterable = llm.stream({
          provider: route.provider,
          model: route.model,
          maxTokens: 4096,
          ...request,
        })
      }

      let deltaText = ''
      let blockText = ''
      for await (const chunk of streamIterable) {
        if (!chunk || typeof chunk !== 'object') continue
        if (chunk.type === 'text-delta' && typeof chunk.text === 'string') {
          deltaText += chunk.text
        } else if (chunk.type === 'block-end' && chunk.block?.type === 'text' && typeof chunk.block.text === 'string') {
          blockText += chunk.block.text
        } else if (chunk.type === 'finish') {
          const kind = chunk.reason?.kind
          if (kind === 'error' || kind === 'aborted') {
            throw new Error(chunk.reason?.failure?.message || `Model request ${kind}`)
          }
        }
      }

      const polished = stripOuterCodeFence(deltaText || blockText)
      if (!polished) {
        throw new Error('Model returned an empty result')
      }

      return {
        polished,
        style,
        model: route,
        elapsedMs: Date.now() - startedAt,
      }
    } finally {
      clearTimeout(timer)
    }
  }

  return {
    listModels,
    polish,
  }
}
