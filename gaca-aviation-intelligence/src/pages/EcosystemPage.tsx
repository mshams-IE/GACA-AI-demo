import { ArrowDown, Database } from 'lucide-react'
import { useMemo } from 'react'
import { DATASETS } from '../data/aviation/catalog'
import { ORGS, orgById } from '../data/aviation/master'
import { storyFacts } from '../domain/facts'
import type { Bilingual, OrgId } from '../domain/types'
import { assessCargo, assessMobility, assessReadiness } from '../services/tools'
import { fmtInt, useT } from '../app/i18n'
import { Card, SourceTag } from '../features/shared/ui'
import { PageHeader } from './OverviewPage'
import { dayLabel } from '../domain/dates'

const L = (en: string, ar: string): Bilingual => ({ en, ar })
const pct = (x: number) => `${Math.round(x * 100)}%`

interface EntityView {
  org: OrgId
  /** What this organisation sees in its own data. */
  own: Bilingual
  /** Is that view alarming on its own? */
  alarm: boolean
  /** What it adds to the combined Jeddah picture. */
  adds: Bilingual
}

/** Ecosystem: each organisation's own view looks manageable; only the joined data shows the breach. */
export function EcosystemPage() {
  const { t, p, locale } = useT()
  const ar = locale === 'ar'
  const f = storyFacts()
  const views = useMemo<EntityView[]>(() => {
    const m = assessMobility().data
    const c = assessCargo().data
    const r = assessReadiness().data
    return [
      {
        org: 'airports',
        own: L(`Jeddah today: ${pct(f.jedToday.util)} of capacity, ${pct(f.jedToday.otp)} on time, ${f.jedToday.delayed} delayed departures`, `جدة اليوم: ${pct(f.jedToday.util)} من الطاقة، ${pct(f.jedToday.otp)} في الموعد، ${f.jedToday.delayed} مغادرة متأخرة`),
        alarm: false,
        adds: L('Schedules, processing rates and the arrival waves of pilgrim charters', 'الجداول ومعدلات المعالجة وموجات وصول رحلات الحجاج'),
      },
      {
        org: 'sar',
        own: L(`Trains from the airport station sell out at the peak (${fmtInt(m.peakRailDemand)} wanted for ${fmtInt(m.railSeats)} seats a day): strong demand, as every Hajj`, `قطارات محطة المطار مكتملة الحجز في الذروة (${fmtInt(m.peakRailDemand)} طلب مقابل ${fmtInt(m.railSeats)} مقعد يومياً): طلب قوي كما في كل موسم حج`),
        alarm: false,
        adds: L('Who cannot get a train falls back to buses and waits in the terminal', 'من لا يجد مقعداً في القطار يتحول إلى الحافلات وينتظر في الصالة'),
      },
      {
        org: 'motls',
        own: L(`Bus plan of ${fmtInt(m.busSeats)} seats a day against a peak of ${fmtInt(m.peakBusDemand)}; surge buses can be called with 24 hours' notice`, `خطة حافلات بـ ${fmtInt(m.busSeats)} مقعداً يومياً مقابل ذروة ${fmtInt(m.peakBusDemand)}؛ ويمكن استدعاء حافلات إضافية بإشعار 24 ساعة`),
        alarm: false,
        adds: L('Forecourt queues that spill back into arrivals', 'طوابير الساحة التي ترتد إلى صالة القادمين'),
      },
      {
        org: 'sal',
        own: L(`Jeddah cargo peaks at ${pct(c.peakCargoT / c.capacityT)} of daily handling capacity; within plan`, `يبلغ شحن جدة ذروته عند ${pct(c.peakCargoT / c.capacityT)} من طاقة المناولة اليومية؛ ضمن الخطة`),
        alarm: false,
        adds: L(`The shared ground-equipment pool peaks at ${pct(c.peakGseUtil)}, slowing baggage`, `تصل المعدات الأرضية المشتركة إلى ${pct(c.peakGseUtil)} مما يبطئ الأمتعة`),
      },
      {
        org: 'matarat',
        own: L(`${r.works.length} planned works at Jeddah, all approved and on schedule`, `${r.works.length} أعمال مخططة في جدة، جميعها معتمدة وفي موعدها`),
        alarm: false,
        adds: L(`The works remove ${fmtInt(r.works.reduce((s, w) => s + w.loss, 0))} passengers a day of capacity in the peak week`, `تخفض الأعمال ${fmtInt(r.works.reduce((s, w) => s + w.loss, 0))} مسافر يومياً من الطاقة في أسبوع الذروة`),
      },
    ]
  }, [f])
  return (
    <div className="space-y-5 p-6" data-testid="page-ecosystem">
      <PageHeader title={t('navEcosystem')} subtitle={p(L('Five organisations, one passenger journey: why no single dashboard sees the Jeddah risk', 'خمس جهات ورحلة مسافر واحدة: لماذا لا ترى أي لوحة منفردة خطر جدة'))}>
        <SourceTag kind="synthetic" />
      </PageHeader>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-5" data-testid="entity-views">
        {views.map((v) => {
          const o = orgById(v.org)
          return (
            <div key={v.org} className="card flex flex-col px-4 py-4" style={{ borderTop: `4px solid ${o.color}` }} data-testid={`entity-${v.org}`}>
              <div className="font-semibold" style={{ color: o.color }}>
                {p(o.short)}
              </div>
              <div className="text-[0.72rem] text-muted">{p(o.name)}</div>
              <div className="mt-3 text-[0.74rem] font-semibold uppercase tracking-wide text-muted">{ar ? 'ما تراه في بياناتها' : 'What its own data shows'}</div>
              <p className="mt-1 text-[0.86rem]">{p(v.own)}</p>
              <span className="chip mt-2 self-start bg-[#E3F7F0] !text-[0.68rem] text-[#0E8A66]">{ar ? 'يبدو تحت السيطرة بمفرده' : 'Looks manageable on its own'}</span>
              <div className="mt-3 text-[0.74rem] font-semibold uppercase tracking-wide text-muted">{ar ? 'ما تضيفه للصورة' : 'What it adds'}</div>
              <p className="mt-1 text-[0.82rem] text-[#33476E]">{p(v.adds)}</p>
            </div>
          )
        })}
      </div>
      <div className="flex justify-center text-muted" aria-hidden>
        <ArrowDown size={28} />
      </div>
      <div className="card border-2 px-6 py-5" style={{ borderColor: '#D92D20' }} data-testid="combined-view">
        <div className="eyebrow">{ar ? 'الصورة المشتركة · الهيئة العامة للطيران المدني' : 'Combined picture · GACA'}</div>
        <p className="mt-2 text-[1.15rem] font-semibold text-se-navy">
          {ar
            ? `عند ربط البيانات الخمس: يتجاوز انتظار المعالجة في جدة 60 دقيقة بعد ${f.breachInHours} ساعة، ويصل الطلب إلى ${pct(f.peakUtil)} من الطاقة في ${dayLabel(f.peakDate).ar}.`
            : `Joined together, the five datasets show Jeddah processing waits passing 60 minutes in ${f.breachInHours} hours, with demand at ${pct(f.peakUtil)} of capacity on ${dayLabel(f.peakDate).en}.`}
        </p>
        <p className="mt-1 text-[0.9rem] text-muted">
          {ar
            ? 'كل جهة ترى جزءاً يبدو مقبولاً. الخطر ينشأ من تفاعلها: نقص القطار يرفع الطلب على الحافلات، وطوابير الحافلات ترتد إلى الصالة، وأعمال الصيانة ومعدات الشحن المشتركة تبطئ المعالجة.'
            : 'Each organisation sees a part that looks acceptable. The risk comes from how they interact: rail shortfall pushes demand to buses, bus queues spill back into the terminal, and maintenance and shared cargo equipment slow processing.'}
        </p>
      </div>
      <Card title={p(L('Data each organisation contributes to the Cloudera lakehouse', 'البيانات التي تساهم بها كل جهة في مستودع كلاوديرا'))}>
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3" data-testid="datasets">
          {ORGS.map((o) => (
            <div key={o.id} className="rounded-2xl border border-se-line p-4">
              <div className="flex items-center gap-2 font-semibold" style={{ color: o.color }}>
                <Database size={15} /> {p(o.short)}
              </div>
              <ul className="mt-2 space-y-1.5">
                {DATASETS.filter((d) => d.owner === o.id).map((d) => (
                  <li key={d.id} className="text-[0.8rem]">
                    <code className="text-[0.74rem] text-se-navy" dir="ltr">
                      {d.table}
                    </code>
                    <div className="text-muted">
                      {p(d.title)} · {p(d.refresh)}
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </Card>
    </div>
  )
}
