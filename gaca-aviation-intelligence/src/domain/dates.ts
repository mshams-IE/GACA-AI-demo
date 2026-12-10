import type { Bilingual } from './types'

/** "7 May" / "7 مايو" for a calendar date (YYYY-MM-DD). Every screen and answer shows dates this way. */
export function dayLabel(iso: string): Bilingual {
  const d = new Date(`${iso}T00:00:00Z`)
  const f = (loc: string) => d.toLocaleDateString(loc, { day: 'numeric', month: 'long', timeZone: 'UTC' })
  return { en: f('en-GB'), ar: f('ar-SA-u-nu-latn-ca-gregory') }
}
