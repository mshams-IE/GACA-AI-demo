import { ArrowUpRight, Home, MessageSquare, Plane, TrainFront } from 'lucide-react'
import { RAIL_CORRIDORS } from '../../data/aviation/master'
import { fmtInt, useT } from '../../app/i18n'
import { useApp, type MapLayer } from '../../app/store'
import { askExpert } from '../../app/controllers'
import { BandChip, BAND_COLOR, BAND_LABEL, Segmented } from '../shared/ui'
import type { AirportMark } from './useMapData'

export function LayerSwitch() {
  const { t } = useT()
  const layer = useApp((s) => s.layer)
  const setLayer = useApp((s) => s.setLayer)
  return (
    <Segmented<MapLayer>
      ariaLabel="map layer"
      value={layer}
      onChange={setLayer}
      options={[
        { value: 'risk', label: t('layerRisk') },
        { value: 'traffic', label: t('layerTraffic') },
        { value: 'network', label: t('layerNetwork') },
        { value: 'cargo', label: t('layerCargo') },
      ]}
    />
  )
}

export function Legend() {
  const { t, p, locale } = useT()
  const layer = useApp((s) => s.layer)
  const ar = locale === 'ar'
  const util = [
    ['#1FBC8E', ar ? 'أقل من 85%' : 'Below 85%'],
    ['#E08A00', '85–100%'],
    ['#D92D20', ar ? 'فوق 100%' : 'Above 100%'],
  ]
  return (
    <div className="card pointer-events-auto px-4 py-3 text-[0.78rem]" data-testid="map-legend">
      <div className="eyebrow mb-2">{t('legend')}</div>
      {layer === 'risk' && (
        <div className="space-y-1">
          {(['critical', 'high', 'watch', 'normal'] as const).map((b) => (
            <div key={b} className="flex items-center gap-2">
              <span className="h-3 w-3 rounded-full" style={{ background: BAND_COLOR[b] }} />
              <span>{BAND_LABEL[b][locale]}</span>
            </div>
          ))}
          <div className="pt-1 text-muted">{ar ? 'درجة المخاطر خلال 7 أيام · الحجم حسب المسافرين' : '7-day risk score · size by passengers'}</div>
        </div>
      )}
      {(layer === 'traffic' || layer === 'cargo') && (
        <div className="space-y-1">
          {util.map(([c, l]) => (
            <div key={c} className="flex items-center gap-2">
              <span className="h-3 w-3 rounded-full" style={{ background: c }} />
              <span className="num">{l}</span>
            </div>
          ))}
          <div className="pt-1 text-muted">
            {layer === 'traffic' ? (ar ? 'المسافرون مقابل الطاقة المعلنة اليوم' : 'Passengers against declared capacity today') : ar ? 'استخدام المستودعات · الحجم حسب الأطنان' : 'Warehouse utilisation · size by tonnes'}
          </div>
        </div>
      )}
      {layer === 'network' && (
        <div className="space-y-1">
          {RAIL_CORRIDORS.map((c) => (
            <div key={c.id} className="flex items-center gap-2">
              <span className="inline-block h-1 w-6 rounded" style={{ background: c.color }} />
              <span>{p(c.name)}</span>
            </div>
          ))}
          <div className="flex items-center gap-2">
            <span className="inline-block w-6 border-t-2 border-dashed border-[#C9A227]" />
            <span>{ar ? 'حافلات الحج (وزارة النقل)' : 'Hajj buses (MoTLS)'}</span>
          </div>
        </div>
      )}
    </div>
  )
}

export function BackToKingdom() {
  const { t } = useT()
  const back = useApp((s) => s.backToKingdom)
  return (
    <button type="button" onClick={back} className="pointer-events-auto flex h-9 items-center gap-1.5 rounded-xl border border-se-line bg-white px-3 text-[0.8rem] font-semibold text-se-navy shadow-sm hover:border-se-blue" data-testid="back-to-kingdom">
      <Home size={15} /> {t('backToKingdom')}
    </button>
  )
}

export function AirportPopover({ m, onClose }: { m: AirportMark; onClose: () => void }) {
  const { t, p, locale } = useT()
  const openAirport = useApp((s) => s.openAirport)
  const ar = locale === 'ar'
  const report = useApp((s) => s.view === 'report')
  return (
    <div className="card w-72 p-4 text-[0.82rem] shadow-xl" data-testid="airport-popover">
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="flex items-center gap-1.5 font-semibold text-se-navy">
            <Plane size={15} /> {p(m.a.name)}
          </div>
          <div className="text-[0.72rem] text-muted">
            {m.a.id} · {p(m.a.city)}
          </div>
        </div>
        <button type="button" onClick={onClose} className="text-muted hover:text-se-navy" aria-label={t('collapse')}>
          ×
        </button>
      </div>
      <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-1.5">
        <dt className="text-muted">{t('passengers')}</dt>
        <dd className="num text-end font-semibold">{fmtInt(m.paxToday)}</dd>
        <dt className="text-muted">{t('delayed')}</dt>
        <dd className="num text-end font-semibold">{fmtInt(m.delayed)}</dd>
        <dt className="text-muted">{t('otp')}</dt>
        <dd className="num text-end font-semibold">{Math.round(m.otp * 100)}%</dd>
        {!report && (
          <>
            <dt className="text-muted">{t('utilisation')}</dt>
            <dd className="num text-end font-semibold">{Math.round(m.utilToday * 100)}%</dd>
          </>
        )}
      </dl>
      {!report && (
        <div className="mt-2">
          <BandChip band={m.band} score={m.score} />
        </div>
      )}
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" className="btn btn-primary !py-1.5 !text-[0.78rem]" onClick={() => openAirport(m.a.id)} data-testid="popover-open">
          <ArrowUpRight size={14} /> {t('open')}
        </button>
        {!report && (
          <button type="button" className="btn btn-ghost !py-1.5 !text-[0.78rem]" onClick={() => void askExpert(ar ? `ما وضع ${m.a.name.ar}؟` : `How is ${m.a.name.en} doing?`)}>
            <MessageSquare size={14} /> {ar ? 'اسأل الخبير' : 'Ask expert'}
          </button>
        )}
      </div>
    </div>
  )
}

export const RailIcon = TrainFront
