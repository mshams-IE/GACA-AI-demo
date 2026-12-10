import type { Bilingual } from '../../domain/types'

/**
 * Regulatory intelligence (synthetic). Operators are anonymised as Carrier A–F and are not real airlines.
 * The inspection priority is an AI prioritisation aid for GACA reviewers, not a regulatory determination.
 */

const L = (en: string, ar: string): Bilingual => ({ en, ar })

export interface OperatorCompliance {
  id: string
  name: Bilingual
  kind: 'carrier' | 'airport'
  otp: number
  complaintsPer100k: number
  /** Complaints resolved within the service-level window. */
  resolvedInSla: number
  /** Eligible delay and cancellation cases compensated as required. */
  compensationCompliance: number
  /** Month-on-month recurring anomalies detected. */
  anomalies: Bilingual[]
}

export const OPERATORS: OperatorCompliance[] = [
  { id: 'CAR-A', name: L('Carrier A', 'الناقل أ'), kind: 'carrier', otp: 0.86, complaintsPer100k: 14, resolvedInSla: 0.95, compensationCompliance: 0.97, anomalies: [] },
  { id: 'CAR-B', name: L('Carrier B', 'الناقل ب'), kind: 'carrier', otp: 0.79, complaintsPer100k: 31, resolvedInSla: 0.81, compensationCompliance: 0.84, anomalies: [L('Compensation for delays over 3 h paid late in 3 consecutive months', 'تأخر صرف تعويضات التأخير فوق 3 ساعات لثلاثة أشهر متتالية')] },
  { id: 'CAR-C', name: L('Carrier C', 'الناقل ج'), kind: 'carrier', otp: 0.83, complaintsPer100k: 19, resolvedInSla: 0.92, compensationCompliance: 0.95, anomalies: [] },
  { id: 'CAR-D', name: L('Carrier D (foreign charter)', 'الناقل د (رحلات مستأجرة أجنبية)'), kind: 'carrier', otp: 0.68, complaintsPer100k: 44, resolvedInSla: 0.62, compensationCompliance: 0.71, anomalies: [L('Repeated early-morning slot non-adherence at Jeddah', 'عدم الالتزام المتكرر بالفتحات الصباحية في جدة'), L('Unresolved baggage claims above threshold', 'مطالبات أمتعة غير محلولة فوق الحد')] },
  { id: 'CAR-E', name: L('Carrier E', 'الناقل هـ'), kind: 'carrier', otp: 0.88, complaintsPer100k: 11, resolvedInSla: 0.97, compensationCompliance: 0.99, anomalies: [] },
  { id: 'CAR-F', name: L('Carrier F (foreign)', 'الناقل و (أجنبي)'), kind: 'carrier', otp: 0.74, complaintsPer100k: 27, resolvedInSla: 0.77, compensationCompliance: 0.88, anomalies: [L('Rising cancellation rate on Hajj source routes', 'ارتفاع معدل الإلغاء على مسارات الحج')] },
]

/** Transparent priority score (0–100): service shortfalls weighted toward passenger-rights compliance. */
export function inspectionPriority(o: OperatorCompliance) {
  const parts = [
    { label: L('Compensation compliance gap', 'فجوة الالتزام بالتعويض'), points: Math.max(0, 0.98 - o.compensationCompliance) * 120 },
    { label: L('Complaints resolved outside SLA', 'الشكاوى المحلولة خارج المهلة'), points: Math.max(0, 0.95 - o.resolvedInSla) * 70 },
    { label: L('Complaint rate', 'معدل الشكاوى'), points: Math.max(0, o.complaintsPer100k - 12) * 0.6 },
    { label: L('Punctuality', 'الانتظام'), points: Math.max(0, 0.85 - o.otp) * 60 },
    { label: L('Recurring anomalies', 'الحالات الشاذة المتكررة'), points: o.anomalies.length * 6 },
  ].map((p) => ({ ...p, points: Math.round(p.points * 10) / 10 }))
  return { score: Math.min(100, Math.round(parts.reduce((s, p) => s + p.points, 0))), parts }
}

export const rankedOperators = () => OPERATORS.map((o) => ({ ...o, priority: inspectionPriority(o) })).sort((a, b) => b.priority.score - a.priority.score)
