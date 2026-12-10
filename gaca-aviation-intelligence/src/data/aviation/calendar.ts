/**
 * Religious and seasonal calendar used by the generator. Gregorian dates of the Day of Arafah and the first of
 * Ramadan follow published calendars for past years; 2026–2027 are astronomical estimates.
 */

export const ARAFAH: Record<number, string> = {
  2019: '2019-08-10',
  2020: '2020-07-30',
  2021: '2021-07-19',
  2022: '2022-07-08',
  2023: '2023-06-27',
  2024: '2024-06-15',
  2025: '2025-06-05',
  2026: '2026-05-26',
  2027: '2027-05-15',
  2028: '2028-05-04',
  2029: '2029-04-23',
  2030: '2030-04-12',
}

export const RAMADAN_START: Record<number, string> = {
  2019: '2019-05-06',
  2020: '2020-04-24',
  2021: '2021-04-13',
  2022: '2022-04-02',
  2023: '2023-03-23',
  2024: '2024-03-11',
  2025: '2025-03-01',
  2026: '2026-02-18',
  2027: '2027-02-08',
  2028: '2028-01-28',
  2029: '2029-01-16',
  2030: '2030-01-05',
}

const DAY = 86_400_000
const dms = (iso: string) => Date.parse(`${iso}T00:00:00Z`)

/** Fraction of the days of a calendar month that fall inside [from, to). */
function overlap(year: number, month0: number, fromMs: number, toMs: number) {
  const a = Date.UTC(year, month0, 1)
  const b = Date.UTC(year, month0 + 1, 1)
  const o = Math.max(0, Math.min(b, toMs) - Math.max(a, fromMs))
  return o / (b - a)
}

/** Share of a month inside the Hajj travel season (25 days before Arafah to 20 days after). */
export function hajjShare(year: number, month0: number) {
  const ar = ARAFAH[year]
  if (!ar) return 0
  const t = dms(ar)
  return overlap(year, month0, t - 25 * DAY, t + 20 * DAY)
}

/** Share of a month inside Ramadan and Eid al-Fitr (the Umrah peak). */
export function ramadanShare(year: number, month0: number) {
  const s = RAMADAN_START[year]
  if (!s) return 0
  const t = dms(s)
  return overlap(year, month0, t, t + 33 * DAY)
}

/** National month-of-year profile (school holidays in summer and December). */
export const MONTH_PROFILE = [0.98, 0.92, 0.95, 0.97, 0.97, 1.02, 1.12, 1.1, 0.93, 0.95, 0.97, 1.06]

/** Pandemic restrictions: share of normal traffic, by year and month. */
export function covidFactor(year: number, month0: number) {
  if (year === 2020) return month0 < 2 ? 1 : month0 === 2 ? 0.6 : month0 < 6 ? 0.05 : month0 < 9 ? 0.3 : 0.45
  if (year === 2021) return month0 < 5 ? 0.45 : month0 < 9 ? 0.6 : 0.75
  if (year === 2022) return month0 < 3 ? 0.85 : 0.97
  return 1
}

/** Days from a date to that year's Arafah (negative before). */
export function daysToArafah(isoDate: string) {
  const y = Number(isoDate.slice(0, 4))
  return Math.round((dms(isoDate) - dms(ARAFAH[y])) / DAY)
}
