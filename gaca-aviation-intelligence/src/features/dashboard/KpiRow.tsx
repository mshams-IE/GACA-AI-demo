import { AlertTriangle, Gauge, Plane, Users } from 'lucide-react'
import { useMemo } from 'react'
import { airportById } from '../../data/aviation/master'
import { storyFacts } from '../../domain/facts'
import { fmtInt, useT } from '../../app/i18n'
import { clockHour, useApp } from '../../app/store'
import { CountUp } from '../shared/CountUp'
import { InfoPopover } from '../shared/ui'
import { useReportDay } from '../report/ReportViews'
import { dayLabel } from '../../domain/dates'

/** The Command Center's headline tiles once the Digital Experts read the same data. */
export function KpiRow() {
  const { locale } = useT()
  const ar = locale === 'ar'
  const f = useMemo(() => storyFacts(), [])
  const clockMs = useApp((s) => s.clockMs)
  const elapsed = clockHour(clockMs) - 10
  const toBreach = Math.max(0, f.breachInHours - elapsed)
  const r = useReportDay()
  const top = airportById(f.riskTop.airportId)!
  const cards = [
    {
      id: 'breach',
      icon: AlertTriangle,
      tone: '#D92D20',
      label: ar ? 'خرق متوقع للطاقة الاستيعابية' : 'Predicted capacity breach',
      value: toBreach,
      fmt: (n: number) => (ar ? `${Math.round(n)} ساعة` : `${Math.round(n)} h`),
      sub: ar ? `${top.city.ar} · المعالجة تتجاوز 60 دقيقة انتظار` : `${top.city.en} · processing waits exceed 60 min`,
      def: ar
        ? 'من نموذج المحاكاة الساعي للطلب والطاقة في جدة دون تدخل، باستخدام بيانات المطارات والقطار والنقل البري والصيانة والمناولة.'
        : 'From the hourly demand-capacity model for Jeddah with no intervention, combining airport, rail, ground-transport, maintenance and ground-handling data.',
    },
    {
      id: 'elevated',
      icon: Gauge,
      tone: '#E08A00',
      label: ar ? 'مطارات بمخاطر مرتفعة' : 'Airports at elevated risk',
      value: f.elevatedAirports,
      fmt: (n: number) => fmtInt(n),
      sub: ar ? `الأعلى: ${top.id} بدرجة ${f.riskTop.score}` : `Highest: ${top.id} at ${f.riskTop.score}`,
      def: ar ? 'مطارات درجة مخاطرها خلال 7 أيام 40 أو أكثر، من سبعة عوامل شفافة.' : 'Airports with a 7-day risk score of 40 or more, from seven transparent factors.',
    },
    {
      id: 'peak',
      icon: Plane,
      tone: 'var(--color-se-blue)',
      label: ar ? 'ذروة استخدام جدة' : 'Jeddah peak utilisation',
      value: Math.round(f.peakUtil * 100),
      fmt: (n: number) => `${Math.round(n)}%`,
      sub: ar ? `في ${dayLabel(f.peakDate).ar} · فجوة ${fmtInt(f.peakGap)} مسافر يومياً` : `on ${dayLabel(f.peakDate).en} · gap ${fmtInt(f.peakGap)} passengers a day`,
      def: ar ? 'الطلب مقابل الطاقة المعلنة بعد الصيانة المخططة.' : 'Demand against declared capacity after planned maintenance.',
    },
    {
      id: 'pax',
      icon: Users,
      tone: 'var(--color-se-navy)',
      label: ar ? 'مسافرو اليوم' : 'Passengers today',
      value: r.pax,
      fmt: (n: number) => fmtInt(n),
      sub: ar ? `${fmtInt(r.flights)} رحلة في 28 مطاراً` : `${fmtInt(r.flights)} flights across 28 airports`,
      def: ar ? 'القادمون والمغادرون في جميع المطارات اليوم (بيانات مصطنعة).' : 'Arrivals and departures at every airport today (synthetic).',
    },
  ]
  return (
    <div className="grid grid-cols-2 gap-4 xl:grid-cols-4" data-testid="kpi-row">
      {cards.map((c) => (
        <div key={c.id} className="card relative px-5 py-4" data-testid={`kpi-${c.id}`}>
          <div className="flex items-start justify-between gap-2">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl" style={{ background: `color-mix(in srgb, ${c.tone} 12%, transparent)`, color: c.tone }}>
              <c.icon size={20} />
            </div>
            <InfoPopover title={c.label}>{c.def}</InfoPopover>
          </div>
          <div className="num mt-3 text-[2.1rem] font-semibold leading-none tracking-tight" style={{ color: c.tone }}>
            <CountUp value={c.value} format={c.fmt} />
          </div>
          <div className="mt-1.5 text-[0.95rem] font-medium text-ink">{c.label}</div>
          <div className="mt-0.5 text-[0.78rem] text-muted">{c.sub}</div>
        </div>
      ))}
    </div>
  )
}
