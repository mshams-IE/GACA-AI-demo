import { Activity, Gauge, TrendingUp, Users } from 'lucide-react'
import { useMemo } from 'react'
import { computeKpis } from '../../domain/analytics'
import { formatTime, type TimeWindow } from '../../domain/time'
import { SNAPSHOT } from '../../data/snapshot'
import { fmt1, fmtInt, useT, type DictKey } from '../../app/i18n'
import { useApp } from '../../app/store'
import { InfoPopover } from '../shared/ui'

const WIN_KEY: Record<TimeWindow, DictKey> = { today: 'windowToday', '6h': 'window6h', '24h': 'window24h' }

export function useKpis() {
  const clockMs = useApp((s) => s.clockMs)
  const window = useApp((s) => s.window)
  const regionId = useApp((s) => s.regionId)
  const minute = Math.floor(clockMs / 60_000) * 60_000
  return useMemo(() => ({ national: computeKpis(minute, window), scoped: regionId ? computeKpis(minute, window, { regionId }) : undefined }), [minute, window, regionId])
}

export function KpiRow() {
  const { t, p, locale } = useT()
  const { national: k, scoped } = useKpis()
  const window = useApp((s) => s.window)
  const clockMs = useApp((s) => s.clockMs)
  const regionId = useApp((s) => s.regionId)
  const region = SNAPSHOT.regions.find((r) => r.id === regionId)
  const obs = formatTime(clockMs, locale)
  const ar = locale === 'ar'

  const cards = [
    {
      key: 'kpiIncidents' as DictKey,
      icon: Activity,
      value: fmtInt(k.activeIncidents),
      sub: ar ? `${k.criticalIncidents} حرج` : `${k.criticalIncidents} critical`,
      scoped: scoped && `${p(region!.name)}: ${scoped.activeIncidents}`,
      tone: k.criticalIncidents ? '#D92D20' : '#001F5E',
      def: ar
        ? 'الحوادث المسجلة حتى وقت الساعة الحالي وغير المحلولة بعد. الحادث مرئي عند وقت اكتشافه، ويُحتسب نشطاً حتى وقت حله.'
        : 'Incidents detected at or before the application clock and not yet resolved. An incident becomes visible at its detection time and counts until its resolution time.',
    },
    {
      key: 'kpiCustomers' as DictKey,
      icon: Users,
      value: fmtInt(k.interrupted.connections),
      sub: ar ? `${t('connections')} · ${k.interrupted.critical} منشأة حرجة` : `${t('connections')} · ${k.interrupted.critical} critical facilities`,
      scoped: scoped && `${p(region!.name)}: ${fmtInt(scoped.interrupted.connections)}`,
      tone: k.interrupted.connections ? '#D92D20' : '#0E8A66',
      def: ar
        ? `توصيلات العملاء دون تغذية الآن، محتسبة مرة واحدة لكل مجموعة عملاء حتى لو ظهرت في عدة سجلات انقطاع أو مغذيات (تغذية مزدوجة). السجلات: ${k.interrupted.records} ← المجموعات: ${k.interrupted.groups}؛ أُزيلت ${fmtInt(k.interrupted.rawRecordConnections - k.interrupted.connections)} توصيلة مكررة.`
        : `Customer connections without supply now, counted once per customer group even when a group appears in several interruption records or feeders (dual-fed). Records: ${k.interrupted.records} → groups: ${k.interrupted.groups}; ${fmtInt(k.interrupted.rawRecordConnections - k.interrupted.connections)} duplicate connection removed.`,
    },
    {
      key: 'kpiAttention' as DictKey,
      icon: Gauge,
      value: fmtInt(k.attention),
      sub: ar ? `من ${SNAPSHOT.substations.length} محطة` : `of ${SNAPSHOT.substations.length} substations`,
      scoped: scoped && `${p(region!.name)}: ${scoped.attention}`,
      tone: k.attention ? '#E08A00' : '#0E8A66',
      def: ar
        ? 'محطات بحالة غير طبيعية مشتقة من السجلات: مغذيات منقطعة، أو محول مفصول، أو تحميل عند حد السياسة 90% أو أعلى، أو إنذار حرارة الزيت، أو تحميل فوق 80%، أو تحذير تحليل الغازات.'
        : 'Substations whose derived status is not normal: interrupted feeders, a tripped transformer, loading at or above the 90% policy limit, a top-oil alarm, loading above 80%, or a DGA caution.',
    },
    {
      key: 'kpiProgress' as DictKey,
      icon: TrendingUp,
      value: `${Math.round(k.progress.pct)}%`,
      sub: ar ? `${fmtInt(k.progress.restored)} من ${fmtInt(k.progress.affected)} · ${t(WIN_KEY[window])}` : `${fmtInt(k.progress.restored)} of ${fmtInt(k.progress.affected)} · ${t(WIN_KEY[window])}`,
      scoped: scoped && `${p(region!.name)}: ${Math.round(scoped.progress.pct)}%`,
      tone: '#0066CC',
      progress: k.progress.pct,
      def: ar
        ? `من بين التوصيلات التي انقطعت عنها الخدمة في أي وقت خلال النافذة (${t(WIN_KEY[window])}، بتوقيت الرياض)، نسبة التوصيلات المستعادة الآن. دقائق انقطاع العملاء في النافذة: ${fmtInt(k.progress.customerMinutes)}.`
        : `Of the connections interrupted at any point in the window (${t(WIN_KEY[window])}, Riyadh time), the share now restored. Customer-minutes in window: ${fmtInt(k.progress.customerMinutes)}.`,
    },
  ]

  return (
    <div className="grid grid-cols-2 gap-4 xl:grid-cols-4" data-testid="kpi-row">
      {cards.map((c) => (
        <div key={c.key} className="card relative p-5" data-testid={`kpi-${c.key}`}>
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2 text-[0.92rem] font-medium text-muted">
              <c.icon size={18} style={{ color: c.tone }} />
              {t(c.key)}
            </div>
            <InfoPopover title={`${t('definition')}: ${t(c.key)}`}>
              <p>{c.def}</p>
              <p className="mt-2 text-[0.78rem] text-muted">
                {t('observed')}: {obs} · {SNAPSHOT.version}
              </p>
            </InfoPopover>
          </div>
          <div className="num mt-2 text-[clamp(2.2rem,3.2vw,3.3rem)] font-semibold leading-none tracking-tight" style={{ color: c.tone }} data-testid="kpi-value">
            {c.value}
          </div>
          <div className="mt-2 text-[0.85rem] text-muted">{c.sub}</div>
          {c.progress !== undefined && (
            <div className="mt-3 h-2 overflow-hidden rounded-full bg-se-surface">
              <div className="h-full rounded-full bg-se-green transition-all duration-700" style={{ width: `${c.progress}%` }} />
            </div>
          )}
          {c.scoped && <div className="mt-2 text-[0.78rem] font-semibold text-se-blue">{c.scoped}</div>}
        </div>
      ))}
      <span className="sr-only">{fmt1(k.unserved.mw)} MW</span>
    </div>
  )
}
