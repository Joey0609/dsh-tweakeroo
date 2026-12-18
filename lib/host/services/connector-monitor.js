// Keep only status metadata and tool names. Never retain MCP payloads or OAuth attempts.
function summarize(status) {
  const { state, connectedAt, toolCount, attempt, maxAttempts } = status
  const message = status.lastError || status.result?.cleanupError || ''
  const error = String(message).split(/[\r\n]/, 1)[0]
    .replace(/https?:\/\/\S+/gi, '[URL]')
    .replace(/(?:bearer|authorization|cookie|password|secret|token|api[-_]?key)\b.*/i, '[redacted]')
    .slice(0, 320)
  return { state, connectedAt, toolCount, attempt, maxAttempts, error }
}

export function createConnectorMonitor(ctx) {
  let enabled = false, manager, controller, retry
  const latest = new Map()
  const history = new Map()
  function record(name, event) {
    if (!history.has(name)) {
      if (history.size >= 128) history.delete(history.keys().next().value)
      history.set(name, [])
    }
    const lines = history.get(name)
    lines.push({ time: Date.now(), ...event })
    if (lines.length > 200) lines.shift()
  }
  function snapshot(rows) {
    const current = new Set()
    for (const { name, status } of rows) {
      current.add(name)
      const value = summarize(status)
      if (JSON.stringify(latest.get(name)) !== JSON.stringify(value)) record(name, value)
      latest.set(name, value)
    }
    for (const name of latest.keys()) if (!current.has(name)) latest.delete(name)
  }
  async function watch(source, signal) {
    try {
      for await (const rows of source.watch(signal)) {
        if (signal.aborted) return
        snapshot(rows)
      }
    } catch { /* A replaced manager may terminate its stream. */ }
    if (!signal.aborted) {
      latest.clear()
      retry = setTimeout(() => watch(source, signal), 5000)
    }
  }
  function restart() {
    controller?.abort()
    clearTimeout(retry)
    latest.clear()
    if (enabled && manager) {
      controller = new AbortController()
      void watch(manager, controller.signal)
    }
  }
  ctx?.inject?.(['connectors', 'mcpManager'], sub => {
    manager = sub.get?.('mcpManager') ?? sub.mcpManager
    restart()
    return () => { manager = undefined; restart(); history.clear() }
  })
  ctx?.on?.('tools/result', (exec, result) => {
    if (!enabled || !exec.name.startsWith('mcp__')) return
    let server = ''
    for (const name of latest.keys()) {
      if (name.length > server.length && exec.name.startsWith(`mcp__${name}__`)) server = name
    }
    if (server) record(server, { tool: exec.name.slice(server.length + 7, server.length + 135), failed: result.isError })
  })
  return {
    sync(settings) {
      let next = false
      try { next = JSON.parse(settings.clientPrefs?.['dsh-tweakeroo:settings'] || '{}')?.connectorMonitor === true } catch { /* invalid preferences */ }
      if (enabled === next) return
      enabled = next
      if (!enabled) history.clear()
      restart()
    },
    read({ name, clear }) {
      if (clear === true && typeof name === 'string') history.delete(name)
      return { enabled: enabled && !!manager, servers: Object.fromEntries(latest), lines: history.get(name) ?? [] }
    },
  }
}
