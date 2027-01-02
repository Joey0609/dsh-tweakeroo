// Zero-dependency build script for dsh-tweakeroo.
// - Copies src/host/**/*.js -> lib/host/**/*.js and generates lib/index.js
// - Bundles src/client/**/*.js -> lib/client.js in DSH __ModuleLoader__ format
// - Verifies every .js file under src/client/ is listed in CLIENT_MODULES (prevents silent omissions)

import { cpSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = dirname(dirname(fileURLToPath(import.meta.url)))
const libDir = join(root, 'lib')

const CLIENT_MODULES = [
  // 1. Locales & core infrastructure
  'src/client/core/services.js',
  'src/client/locales/zh.js',
  'src/client/locales/en.js',
  'src/client/core/i18n.js',
  'src/client/core/tweak-options.js',
  'src/client/core/host-pref-sync.js',
  'src/host/services/context-weights.js',
  'src/host/services/followup-options.js',
  'src/host/services/followup-requests.js',
  'src/client/core/settings-store.js',
  'src/client/core/pinned-store.js',

  // 2. Feature engines
  'src/client/features/connector-monitor.js',
  'src/client/features/workspace/sort.js',
  'src/client/features/workspace/pin-ui.js',
  'src/client/features/workspace/appearance.js',
  'src/client/features/message-time.js',
  'src/client/features/answer-stats.js',
  'src/client/features/composer/prompt-stash.js',
  'src/client/features/composer/composer-tools.js',
  'src/client/features/workspace/temp-workspace.js',
  'src/client/features/workspace/session-find.js',
  'src/client/features/workspace/archive-delete.js',
  'src/client/features/composer/quick-attach.js',
  'src/client/features/composer/skill-search.js',
  'src/client/features/composer/skill-picker.js',
  'src/client/features/composer/smart-list.js',
  'src/client/features/composer/easter-eggs.js',
  'src/client/features/composer/cache-hit.js',
  'src/client/features/composer/context-meter.js',
  'src/client/features/composer/context-cache.js',
  'src/client/features/composer/context-panel.js',
  'src/client/features/composer/full-access.js',
  'src/client/features/composer/attachment-cards.js',
  'src/client/features/composer/paste-dock.js',
  'src/client/features/composer/effort-slider.js',
  'src/client/features/composer/model-groups.js',
  'src/client/features/prompts/builtin-presets.js',
  'src/client/features/prompts/presets-engine.js',
  'src/client/features/prompts/polish-engine.js',
  'src/client/features/prompts/followup-suggestions.js',
  'src/client/ui/primitives/select.js',
  'src/client/features/prompts/selection-followup.js',
  'src/client/features/stream-pacing.js',
  'src/client/features/smooth-stream.js',
  'src/client/features/notify-sound.js',

  // The same offline scenes are used in settings and the release video.
  'src/client/ui/demos/shared.js',
  'src/client/ui/demos/effects.js',
  'src/client/ui/demos/composer.js',
  'src/client/ui/demos/prompts.js',
  'src/client/ui/demos/workspace.js',
  'src/client/ui/demos/lan.js',
  'src/client/ui/demos/general.js',
  'src/client/ui/demos/skill-picker.js',
  'src/client/ui/demos/answer-stats.js',
  'src/client/ui/demos/player.js',
  'src/client/ui/demos/tooltip.js',

  // 3. UI primitives
  'src/client/ui/primitives/controls.js',
  'src/client/ui/primitives/EffortShapeSlider.js',
  'src/client/ui/primitives/index.js',

  // 4. General tab expandable cards
  'src/client/ui/cards/SmoothStreamCard.js',
  'src/client/ui/cards/ArchiveCleanerCard.js',
  'src/client/ui/cards/LanAccessCard.js',
  'src/client/ui/cards/PromptPolishCard.js',
  'src/client/ui/cards/PromptPresetsCard.js',
  'src/client/ui/cards/FollowupCard.js',

  // 5. Top-level settings tabs & shell
  'src/client/ui/tabs/GeneralTab.js',
  'src/client/ui/tabs/NotifySoundTab.js',
  'src/client/ui/tabs/ContextRulesTab.js',
  'src/client/ui/tabs/InstructionsTab.js',
  'src/client/ui/tabs/StorageTab.js',
  'src/client/ui/tabs/about/markdown.js',
  'src/client/ui/tabs/about/UpdateModal.js',
  'src/client/ui/tabs/about/AboutDshTab.js',
  'src/client/ui/SettingsApp.js',

  // 6. Client composition root
  'src/client/index.js',
]

function walkJsFiles(dir) {
  const out = []
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name)
    if (entry.isDirectory()) out.push(...walkJsFiles(full))
    else if (entry.isFile() && entry.name.endsWith('.js')) out.push(relative(root, full).replace(/\\/g, '/'))
  }
  return out.sort()
}

function assertClientModuleListComplete() {
  const listed = new Set()
  for (const mod of CLIENT_MODULES) {
    if (listed.has(mod)) throw new Error(`Duplicate entry in CLIENT_MODULES: ${mod}`)
    listed.add(mod)
  }
  const actual = walkJsFiles(join(root, 'src', 'client'))
  const missing = actual.filter((f) => !listed.has(f))
  if (missing.length > 0) {
    throw new Error(`Unlisted client modules in scripts/build.mjs: ${missing.join(', ')}`)
  }
}

function stripModuleSyntax(source) {
  return source
    // Remove relative static imports (single-line or multi-line).
    .replace(/^\s*import\s+[\s\S]*?\s+from\s+['"]\.[^'"]+['"]\s*;?\s*$/gm, '')
    // Convert `export function|const|let|class` into local declarations.
    .replace(/^export\s+(?=(?:async\s+)?(?:function|const|let|var|class)\b)/gm, '')
    // Remove bare `export { ... }` blocks.
    .replace(/^\s*export\s*\{[\s\S]*?\}\s*;?\s*$/gm, '')
}

export function build() {
  assertClientModuleListComplete()
  mkdirSync(libDir, { recursive: true })

  // 1. Host half: copy modular ESM files into lib/host and emit lib/index.js entry.
  const hostDest = join(libDir, 'host')
  rmSync(hostDest, { recursive: true, force: true })
  cpSync(join(root, 'src', 'host'), hostDest, { recursive: true })
  writeFileSync(
    join(libDir, 'index.js'),
    "// Built entry for dsh-tweakeroo host half.\nexport * from './host/index.js'\n",
    'utf8',
  )

  // 2. Client half: bundle ordered client modules into DSH __ModuleLoader__ IIFE.
  const { version } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
  const chunks = CLIENT_MODULES.map((relPath) => {
    const absPath = join(root, relPath)
    // Normalize before stripping imports and indenting, including Windows checkouts.
    const raw = readFileSync(absPath, 'utf8').replace(/\r\n/g, '\n')
    const body = stripModuleSyntax(raw).trim()
    return `    // --- ${relPath} ---\n${body.split('\n').map((line) => (line ? `    ${line}` : '')).join('\n')}`
  })

  const clientBundle = [
    '// Built entry for dsh-tweakeroo browser client half (DSH __ModuleLoader__ format).',
    '// Do not edit directly — edit files under src/client/ and run `node scripts/build.mjs`.',
    'window.__ModuleLoader__.load({',
    '  id: "dsh-tweakeroo",',
    '  factory: (require) => {',
    '    var module = { exports: {} };',
    '    var exports = module.exports;',
    `    const TWEAKEROO_VERSION = ${JSON.stringify(version)};`,
    '',
    '    let React = null;',
    '    try {',
    '      const mod = typeof require === "function" ? require("react") : null;',
    '      React = mod && mod.default ? mod.default : mod;',
    '    } catch {',
    '      React = null;',
    '    }',
    '',
    '    let ReactDOM = null;',
    '    try {',
    '      const domMod = typeof require === "function" ? require("react-dom") : null;',
    '      ReactDOM = domMod && domMod.default ? domMod.default : domMod;',
    '    } catch {',
    '      ReactDOM = null;',
    '    }',
    '',
    chunks.join('\n\n'),
    '',
    '    return module.exports;',
    '  }',
    '});',
    '',
  ].join('\n')

  writeFileSync(join(libDir, 'client.js'), clientBundle, 'utf8')
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  build()
  console.log('Built lib/index.js and lib/client.js')
}
