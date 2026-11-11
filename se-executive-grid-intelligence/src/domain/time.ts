import type { Locale } from './types'

export const RIYADH_TZ = 'Asia/Riyadh'
export const RIYADH_OFFSET_MS = 3 * 3600_000
export const HOUR = 3600_000
export const MINUTE = 60_000

export type TimeWindow = 'today' | '6h' | '24h'

export const toMs = (iso: string) => Date.parse(iso)
export const toIso = (ms: number) => new Date(ms).toISOString().replace('.000Z', 'Z')

/** Start of the Riyadh calendar day containing the clock, as UTC ms. */
export function startOfRiyadhDay(clockMs: number): number {
  const local = clockMs + RIYADH_OFFSET_MS
  return Math.floor(local / 86_400_000) * 86_400_000 - RIYADH_OFFSET_MS
}

export function windowStartMs(clockMs: number, window: TimeWindow): number {
  if (window === 'today') return startOfRiyadhDay(clockMs)
  if (window === '6h') return clockMs - 6 * HOUR
  return clockMs - 24 * HOUR
}

/** Riyadh local hour of day as a fractional number (0–24). */
export function riyadhHour(ms: number): number {
  const local = (ms + RIYADH_OFFSET_MS) % 86_400_000
  return local / HOUR
}

const fmtCache = new Map<string, Intl.DateTimeFormat>()
function fmt(locale: Locale, opts: Intl.DateTimeFormatOptions) {
  const key = locale + JSON.stringify(opts)
  let f = fmtCache.get(key)
  if (!f) {
    f = new Intl.DateTimeFormat(locale === 'ar' ? 'ar-SA-u-nu-latn-ca-gregory' : 'en-GB', { timeZone: RIYADH_TZ, ...opts })
    fmtCache.set(key, f)
  }
  return f
}

export const zoneLabel = (locale: Locale) => (locale === 'ar' ? 'بتوقيت الرياض' : 'AST')

export function formatTime(iso: string | number, locale: Locale, withZone = true): string {
  const ms = typeof iso === 'number' ? iso : toMs(iso)
  const s = fmt(locale, { hour: '2-digit', minute: '2-digit', hour12: false }).format(ms)
  return withZone ? `${s} ${zoneLabel(locale)}` : s
}

export function formatDateTime(iso: string | number, locale: Locale): string {
  const ms = typeof iso === 'number' ? iso : toMs(iso)
  const d = fmt(locale, { day: 'numeric', month: 'short' }).format(ms)
  return `${d} · ${formatTime(ms, locale)}`
}

export function formatDate(iso: string | number, locale: Locale): string {
  const ms = typeof iso === 'number' ? iso : toMs(iso)
  return fmt(locale, { day: 'numeric', month: 'long', year: 'numeric' }).format(ms)
}

export function formatDuration(ms: number, locale: Locale): string {
  const totalMin = Math.max(0, Math.round(ms / MINUTE))
  const h = Math.floor(totalMin / 60)
  const m = totalMin % 60
  if (locale === 'ar') return h > 0 ? `${h} س ${m} د` : `${m} د`
  return h > 0 ? `${h}h ${m}m` : `${m}m`
}

export function formatHoursRange(range: [number, number], locale: Locale): string {
  const [a, b] = range
  if (a >= 336) {
    const wa = Math.round(a / 168)
    const wb = Math.round(b / 168)
    return locale === 'ar' ? `${wa}–${wb} أسبوعاً` : `${wa}–${wb} weeks`
  }
  return locale === 'ar' ? `${a}–${b} ساعة` : `${a}–${b} h`
}
