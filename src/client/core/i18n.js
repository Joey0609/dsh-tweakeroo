// Official DSH ctx.locale i18n bridge for dsh-tweakeroo.
// Registers 'tweakeroo' namespace with { zh, en } and subscribes reactively to locale switches.

import { serviceOf } from './services.js'
import { LOCALE_ZH } from '../locales/zh.js'
import { LOCALE_EN } from '../locales/en.js'

export const LOCALE_NS = 'tweakeroo'

let activeLocaleService = null
let boundTranslate = null

function interpolate(template, vars) {
  if (!vars || typeof vars !== 'object') return template
  return String(template).replace(/\{(\w+)\}/g, (_, k) => (k in vars ? String(vars[k]) : `{${k}}`))
}

/**
 * Register the `tweakeroo` zh/en dictionaries with `ctx.locale` and return a disposer.
 */
export function bindLocale(ctx) {
  const locale = serviceOf(ctx, 'locale')
  activeLocaleService = locale ?? null
  boundTranslate = null
  if (!locale || typeof locale.register !== 'function') return () => {}

  let disposeReg = () => {}
  try {
    const d = locale.register(LOCALE_NS, { zh: LOCALE_ZH, en: LOCALE_EN })
    if (typeof d === 'function') disposeReg = d
  } catch (err) {
    if (!/already has locale/i.test(String(err?.message || err))) {
      try {
        const dZh = locale.register(LOCALE_NS, 'zh', LOCALE_ZH)
        const dEn = locale.register(LOCALE_NS, 'en', LOCALE_EN)
        disposeReg = () => {
          try { dEn?.() } catch { /* ignore */ }
          try { dZh?.() } catch { /* ignore */ }
        }
      } catch {
        // Ignore duplicate registration on hot reload.
      }
    }
  }

  if (typeof locale.bind === 'function') {
    try {
      boundTranslate = locale.bind(LOCALE_NS)
    } catch {
      boundTranslate = null
    }
  }

  return () => {
    boundTranslate = null
    activeLocaleService = null
    try { disposeReg() } catch { /* ignore */ }
  }
}

/**
 * Translate a locale key via the bound DSH locale service with local dictionary fallback.
 */
export function t(key, vars) {
  if (typeof boundTranslate === 'function') {
    try {
      const translated = boundTranslate(key, vars)
      if (typeof translated === 'string' && translated !== '' && translated !== key) {
        return interpolate(translated, vars)
      }
    } catch {
      // Fall through to local dictionary fallback.
    }
  }
  const snap = activeLocaleService?.getSnapshot?.()
  const lang = String(snap?.locale ?? snap?.active ?? snap?.language ?? 'zh').toLowerCase()
  const dict = lang.startsWith('en') ? LOCALE_EN : LOCALE_ZH
  const raw = dict[key] ?? LOCALE_ZH[key] ?? key
  return interpolate(raw, vars)
}

/**
 * Subscribe a React component to locale revision changes so translated labels re-render live.
 */
export function useLocaleRevision(R) {
  if (!R || typeof R.useSyncExternalStore !== 'function') {
    return 0
  }
  const service = activeLocaleService
  const hasService = Boolean(service && typeof service.subscribe === 'function')
  return R.useSyncExternalStore(
    (cb) => (hasService ? service.subscribe(cb) : () => {}),
    () => (hasService ? (service.getSnapshot?.()?.revision ?? 0) : 0),
  )
}
