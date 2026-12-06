import { useEffect } from 'react'
import type { Locale } from '../../domain/types'

/**
 * Unattended exhibition mode. `#/?kiosk=1` opens the presenter, plays the stories in a loop and
 * recovers on its own. Every option has a default, so the bare flag is enough:
 *
 * - `stories=riyadh,khobar`  stories to rotate, in order (default: riyadh,khobar)
 * - `langs=ar,en`            languages to alternate, one full round of stories each (default: ar,en)
 * - `voice=1`                read the narration aloud (default: captions only)
 * - `idle=60`                seconds without a touch before a paused tour restarts (default: 60)
 * - `reload=10`              reload the page every N loops to clear slow memory growth (default: 10, 0 = never)
 * - `tour=1`                 duration multiplier, mainly for tests (0.2 = five times faster)
 */
export interface KioskConfig {
  stories: string[]
  langs: Locale[]
  voice: boolean
  idleMs: number
  reloadEvery: number
  tourScale: number
}

export const STORY_IDS = ['riyadh', 'khobar', 'jeddah', 'abha'] as const

const list = (v: string | null) => (v ?? '').split(',').map((x) => x.trim()).filter(Boolean)
const num = (v: string | null, fallback: number, min: number, max: number) => {
  const n = Number(v)
  return v !== null && v !== '' && Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback
}

export function parseKiosk(params: URLSearchParams): KioskConfig | undefined {
  const flag = params.get('kiosk')
  if (!flag || flag === '0' || flag === 'false') return undefined
  const stories = list(params.get('stories')).filter((s) => (STORY_IDS as readonly string[]).includes(s))
  const langs = list(params.get('langs')).filter((l): l is Locale => l === 'ar' || l === 'en')
  return {
    stories: stories.length ? stories : ['riyadh', 'khobar'],
    langs: langs.length ? langs : ['ar', 'en'],
    voice: params.get('voice') === '1',
    idleMs: num(params.get('idle'), 60, 5, 3600) * 1000,
    reloadEvery: Math.round(num(params.get('reload'), 10, 0, 1000)),
    tourScale: num(params.get('tour'), 1, 0.05, 4),
  }
}

/** Loop n plays every story once per language: riyadh·ar, khobar·ar, riyadh·en, khobar·en, … */
export function loopPlan(cfg: Pick<KioskConfig, 'stories' | 'langs'>, n: number): { storyId: string; locale: Locale } {
  const storyId = cfg.stories[n % cfg.stories.length]
  const locale = cfg.langs[Math.floor(n / cfg.stories.length) % cfg.langs.length]
  return { storyId, locale }
}

const LOOP_KEY = 'se-grid-intel:kiosk-loop'
export function savedLoop(): number {
  try {
    return Number(sessionStorage.getItem(LOOP_KEY)) || 0
  } catch {
    return 0
  }
}
export function saveLoop(n: number) {
  try {
    sessionStorage.setItem(LOOP_KEY, String(n))
  } catch {
    /* storage unavailable */
  }
}

/** Screen wake lock, a hidden idle cursor and the kiosk attribute that hides controls a visitor should not reach. */
export function useKioskScreen(on: boolean) {
  useEffect(() => {
    if (!on) return
    const root = document.documentElement
    root.dataset.kiosk = 'true'
    type Sentinel = { release: () => Promise<void> }
    const nav = navigator as Navigator & { wakeLock?: { request: (t: 'screen') => Promise<Sentinel> } }
    let lock: Sentinel | undefined
    const acquire = () => {
      if (document.visibilityState !== 'visible' || !nav.wakeLock) return
      nav.wakeLock.request('screen').then((l) => (lock = l)).catch(() => undefined)
    }
    acquire()
    document.addEventListener('visibilitychange', acquire)
    let hide: ReturnType<typeof setTimeout> | undefined
    const moved = () => {
      root.classList.remove('kiosk-cursor-hidden')
      clearTimeout(hide)
      hide = setTimeout(() => root.classList.add('kiosk-cursor-hidden'), 3000)
    }
    moved()
    window.addEventListener('pointermove', moved)
    return () => {
      delete root.dataset.kiosk
      root.classList.remove('kiosk-cursor-hidden')
      clearTimeout(hide)
      window.removeEventListener('pointermove', moved)
      document.removeEventListener('visibilitychange', acquire)
      void lock?.release().catch(() => undefined)
    }
  }, [on])
}
