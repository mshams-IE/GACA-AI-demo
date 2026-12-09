import type { Bilingual } from '../../domain/types'

/**
 * National passenger experience (synthetic survey and operations composite, last 90 days). Each airport is scored
 * inside the terminal and across the whole journey, stage by stage, so an airport that performs well inside its
 * own boundary can still deliver a poor journey because of what happens after the passenger leaves it.
 */

const L = (en: string, ar: string): Bilingual => ({ en, ar })

export type Stage = 'booking' | 'arrival' | 'processing' | 'baggage' | 'onward' | 'connection'
export const STAGES: Stage[] = ['booking', 'arrival', 'processing', 'baggage', 'onward', 'connection']
export const STAGE_LABEL: Record<Stage, Bilingual> = {
  booking: L('Booking and information', 'الحجز والمعلومات'),
  arrival: L('Flight punctuality', 'انتظام الرحلة'),
  processing: L('Immigration and security', 'الجوازات والأمن'),
  baggage: L('Baggage delivery', 'تسليم الأمتعة'),
  onward: L('Onward transport (rail, bus, taxi)', 'النقل اللاحق (قطار، حافلة، أجرة)'),
  connection: L('Connections and transfers', 'الرحلات الواصلة والتحويل'),
}
export const IN_TERMINAL: Stage[] = ['processing', 'baggage', 'connection']

export interface ExperienceRow {
  airportId: string
  /** Mean satisfaction (1–5) per stage. */
  stages: Record<Stage, number>
  responses: number
  /** Share of international visitors in responses. */
  visitorShare: number
  topIssue: Bilingual
}

const row = (airportId: string, s: [number, number, number, number, number, number], responses: number, visitorShare: number, topIssue: Bilingual): ExperienceRow => ({
  airportId,
  stages: { booking: s[0], arrival: s[1], processing: s[2], baggage: s[3], onward: s[4], connection: s[5] },
  responses,
  visitorShare,
  topIssue,
})

export const EXPERIENCE: ExperienceRow[] = [
  row('MED', [4.3, 4.2, 4.5, 4.4, 2.6, 4.2], 18_400, 0.71, L('No train or bus for night arrivals after 23:00; taxi queues over 50 minutes', 'لا قطار ولا حافلات للقادمين ليلاً بعد 23:00؛ وطوابير سيارات الأجرة تتجاوز 50 دقيقة')),
  row('JED', [4.1, 4.0, 3.9, 3.8, 3.4, 3.7], 41_200, 0.64, L('Long walks and queues at the Hajj Terminal forecourt', 'المسافات الطويلة والطوابير في ساحة صالة الحجاج')),
  row('RUH', [4.2, 3.6, 4.1, 3.9, 3.8, 3.9], 35_700, 0.38, L('Delays after weather disruption; rebooking information', 'التأخير بعد الاضطرابات الجوية ومعلومات إعادة الحجز')),
  row('DMM', [4.1, 4.0, 4.0, 3.7, 3.9, 3.8], 12_900, 0.42, L('Baggage delivery times in evening peaks', 'زمن تسليم الأمتعة في ذروة المساء')),
  row('AHB', [4.0, 3.9, 3.8, 3.9, 3.2, 3.6], 5_100, 0.22, L('Limited ground transport to tourist areas', 'محدودية النقل إلى المناطق السياحية')),
  row('TIF', [3.9, 4.0, 3.7, 3.8, 3.0, 3.5], 2_300, 0.35, L('Few onward options to Makkah outside Hajj buses', 'خيارات محدودة للوصول إلى مكة خارج حافلات الحج')),
  row('ULH', [4.4, 4.1, 4.5, 4.4, 3.6, 4.0], 1_400, 0.68, L('Shuttle frequency to heritage sites', 'تكرار الحافلات إلى المواقع التراثية')),
  row('ELQ', [4.0, 3.8, 4.0, 4.0, 3.7, 3.8], 3_200, 0.12, L('Delays after dust events', 'التأخير بعد موجات الغبار')),
]

export const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length
export const terminalScore = (r: ExperienceRow) => mean(IN_TERMINAL.map((s) => r.stages[s]))
export const journeyScore = (r: ExperienceRow) => mean(STAGES.map((s) => r.stages[s]))
/** The weakest stage pulls the journey down more than an average suggests: journey = 0.6 × mean + 0.4 × weakest. */
export const journeyIndex = (r: ExperienceRow) => 0.6 * journeyScore(r) + 0.4 * Math.min(...STAGES.map((s) => r.stages[s]))

export const COMPLAINT_CATEGORIES: { id: string; label: Bilingual; count90d: number; change: number; sentiment: number }[] = [
  { id: 'delay', label: L('Delays and cancellations', 'التأخير والإلغاء'), count90d: 9_840, change: 0.06, sentiment: -0.52 },
  { id: 'baggage', label: L('Baggage lost or delayed', 'الأمتعة المفقودة أو المتأخرة'), count90d: 6_210, change: 0.11, sentiment: -0.61 },
  { id: 'onward', label: L('Onward transport availability', 'توفر النقل اللاحق'), count90d: 4_380, change: 0.34, sentiment: -0.58 },
  { id: 'queue', label: L('Queues at processing', 'الطوابير عند المعالجة'), count90d: 3_960, change: 0.18, sentiment: -0.44 },
  { id: 'refund', label: L('Refunds and compensation', 'الاسترداد والتعويض'), count90d: 3_120, change: -0.04, sentiment: -0.47 },
  { id: 'info', label: L('Information and signage', 'المعلومات واللوحات الإرشادية'), count90d: 1_870, change: 0.02, sentiment: -0.21 },
  { id: 'accessibility', label: L('Accessibility services', 'خدمات ذوي الإعاقة'), count90d: 940, change: 0.09, sentiment: -0.39 },
]
