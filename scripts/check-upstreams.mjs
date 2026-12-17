// Compare local upstreams.json tracked versions against the local DSH market catalog.
// Usage: node scripts/check-upstreams.mjs

import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = dirname(dirname(fileURLToPath(import.meta.url)))
const upstreamsDoc = JSON.parse(readFileSync(join(root, 'upstreams.json'), 'utf8'))

function loadMarketCatalog() {
  const v1Dir = join(homedir(), '.dsh', 'dsh-market', 'catalog-served', 'v1')
  if (!existsSync(v1Dir)) return new Map()
  const map = new Map()
  for (const file of readdirSync(v1Dir)) {
    if (!file.endsWith('.json')) continue
    try {
      const parsed = JSON.parse(readFileSync(join(v1Dir, file), 'utf8'))
      const plugins = parsed?.data?.plugins
      if (!Array.isArray(plugins)) continue
      for (const p of plugins) {
        if (p?.name) map.set(p.name, p)
        if (p?.npm) map.set(p.npm, p)
      }
    } catch {
      // Ignore unreadable catalog shards.
    }
  }
  return map
}

const catalog = loadMarketCatalog()
let updates = 0

for (const u of upstreamsDoc.upstreams) {
  const latest = catalog.get(u.npm) ?? catalog.get(u.name)
  const latestVer = latest?.version ?? 'unknown'
  const drifted = latestVer !== 'unknown' && latestVer !== u.trackedVersion
  if (drifted) updates++
  const tag = latestVer === 'unknown' ? 'not in catalog' : drifted ? 'version differs' : 'up-to-date'
  console.log(`[${tag}] ${u.name} (${u.owner}): tracked=${u.trackedVersion} latest=${latestVer} | ${u.repo}`)
}

console.log(`\nChecked ${upstreamsDoc.upstreams.length} upstreams (${updates} with different versions in local catalog).`)
