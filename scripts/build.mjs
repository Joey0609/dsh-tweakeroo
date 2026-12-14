// Zero-dependency build script for dsh-tweakeroo.
// - Copies src/host/*.js -> lib/host/*.js and generates lib/index.js
// - Bundles src/client/**/*.js -> lib/client.js in DSH __ModuleLoader__ format

import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = dirname(dirname(fileURLToPath(import.meta.url)))
const libDir = join(root, 'lib')

const CLIENT_MODULES = [
  'src/client/services.js',
  'src/client/locales/zh.js',
  'src/client/locales/en.js',
  'src/client/i18n.js',
  'src/client/stores/host-pref-sync.js',
  'src/client/stores/settings-store.js',
  'src/client/stores/pinned-store.js',
  'src/client/tweaks/workspace-sort.js',
  'src/client/tweaks/workspace-pin-ui.js',
  'src/client/tweaks/temp-workspace-ui.js',
  'src/client/tweaks/smooth-stream-engine.js',
  'src/client/tweaks/paste-dock-engine.js',
  'src/client/tweaks/effort-slider-engine.js',
  'src/client/tweaks/notify-sound-engine.js',
  'src/client/tweaks/prompt-polish-engine.js',
  'src/client/tweaks/prompt-presets-engine.js',
  'src/client/tweaks/quick-attach-engine.js',
  'src/client/ui/primitives.js',
  'src/client/ui/SmoothStreamTab.js',
  'src/client/ui/ArchiveCleanerTab.js',
  'src/client/ui/LanAccessCard.js',
  'src/client/ui/PromptPolishCard.js',
  'src/client/ui/PromptPresetsCard.js',
  'src/client/ui/GeneralTab.js',
  'src/client/ui/NotifySoundTab.js',
  'src/client/ui/ContextRulesTab.js',
  'src/client/ui/AboutDshTab.js',
  'src/client/ui/SettingsApp.js',
  'src/client/index.js',
]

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
  const chunks = CLIENT_MODULES.map((relPath) => {
    const absPath = join(root, relPath)
    const raw = readFileSync(absPath, 'utf8')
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
