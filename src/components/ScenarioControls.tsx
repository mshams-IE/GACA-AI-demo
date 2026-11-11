import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { customerBillDelta, evCandidates, regionMetrics } from '../scenarios/calc'
import { useAppStore } from '../store/appStore'
import type { ExpertId } from '../types'
import { SaudiMap } from './SaudiMap'

export function ScenarioControls({ expertId }: { expertId: ExpertId }) {
  const scenario = useAppStore((s) => s.scenario)
  const patchScenario = useAppStore((s) => s.patchScenario)
  const locale = useAppStore((s) => s.locale)
  const { region, peakMw, saidiAfter, loadPct } = regionMetrics(scenario)

  const billDelta = customerBillDelta(scenario)
  const evCount = evCandidates(scenario)

  const reliabilityData = [
    { name: locale === 'ar' ? 'حالي' : 'Current', saidi: region.saidi },
    { name: locale === 'ar' ? 'بعد التدخل' : 'After plan', saidi: Math.round(saidiAfter) },
  ]

  const demandData = [
    { name: locale === 'ar' ? 'أساس' : 'Base', mw: region.demandMw },
    { name: locale === 'ar' ? 'متوقع' : 'Forecast', mw: Math.round(peakMw) },
  ]

  return (
    <div className="space-y-4">
      {(expertId === 'grid-operations' || expertId === 'strategy-growth') && (
        <div>
          <SaudiMap />
          <p className="text-xs text-gray-600 mt-2">
            {locale === 'ar' ? 'المنطقة المحددة:' : 'Selected region:'}{' '}
            <strong>{locale === 'ar' ? region.nameAr : region.name}</strong>
          </p>
        </div>
      )}

      {expertId === 'customer-revenue' && (
        <div className="space-y-3">
          <label className="block text-sm">
            {locale === 'ar' ? 'تعديل التعرفة (%)' : 'Tariff adjustment (%)'}
            <input
              type="range"
              min={-5}
              max={15}
              step={0.5}
              value={scenario.billTariffAdjPct}
              onChange={(e) => patchScenario({ billTariffAdjPct: Number(e.target.value) })}
              className="w-full"
            />
            <span className="text-se-green font-semibold">{scenario.billTariffAdjPct}%</span>
          </label>
          <div className="h-40">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={[{ m: 'Δ', v: billDelta }]}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="m" hide />
                <YAxis />
                <Tooltip />
                <Line type="monotone" dataKey="v" stroke="#006341" strokeWidth={2} name="Bill Δ %" />
              </LineChart>
            </ResponsiveContainer>
          </div>
          <p className="text-xs text-gray-600">
            {locale === 'ar'
              ? `تغير الفاتورة النموذجي: ${billDelta.toFixed(1)}%`
              : `Modeled bill change: ${billDelta.toFixed(1)}%`}
          </p>
        </div>
      )}

      {expertId === 'grid-operations' && (
        <div className="space-y-3">
          <label className="block text-sm">
            {locale === 'ar' ? 'ميزانية التدخل (مليون ريال)' : 'Intervention budget (SAR M)'}
            <input
              type="range"
              min={50}
              max={500}
              step={10}
              value={scenario.interventionBudgetM}
              onChange={(e) => patchScenario({ interventionBudgetM: Number(e.target.value) })}
              className="w-full"
            />
            <span className="text-se-green font-semibold">{scenario.interventionBudgetM}</span>
          </label>
          <label className="block text-sm">
            {locale === 'ar' ? 'نمو الطلب (%)' : 'Demand growth (%)'}
            <input
              type="range"
              min={0}
              max={12}
              step={0.1}
              value={scenario.demandGrowthPct}
              onChange={(e) => patchScenario({ demandGrowthPct: Number(e.target.value) })}
              className="w-full"
            />
            <span className="text-se-green font-semibold">{scenario.demandGrowthPct}%</span>
          </label>
          <div className="grid grid-cols-2 gap-2 h-36">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={reliabilityData}>
                <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 10 }} />
                <Bar dataKey="saidi" fill="#006341" />
              </BarChart>
            </ResponsiveContainer>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={demandData}>
                <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 10 }} />
                <Bar dataKey="mw" fill="#c4a35a" />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <p className="text-xs text-gray-600">
            {locale === 'ar'
              ? `تحميل صيفي نموذجي: ${loadPct.toFixed(0)}%`
              : `Modeled summer loading: ${loadPct.toFixed(0)}%`}
          </p>
        </div>
      )}

      {expertId === 'strategy-growth' && (
        <div className="space-y-3">
          <label className="block text-sm">
            {locale === 'ar' ? 'نصف قطر فحص الشحن (كم)' : 'EV screening radius (km)'}
            <input
              type="range"
              min={5}
              max={40}
              step={1}
              value={scenario.evScreeningRadius}
              onChange={(e) => patchScenario({ evScreeningRadius: Number(e.target.value) })}
              className="w-full"
            />
            <span className="text-se-green font-semibold">{scenario.evScreeningRadius} km</span>
          </label>
          <p className="text-sm">
            {locale === 'ar' ? `مرشحو المواقع: ${evCount}` : `Candidate sites: ${evCount}`}
          </p>
          <p className="text-xs text-gray-600">
            {locale === 'ar'
              ? `طلبات توصيل نشطة في ${region.nameAr}: ${region.connections}`
              : `Active connections pipeline in ${region.name}: ${region.connections}`}
          </p>
        </div>
      )}

      {expertId === 'data-commercial' && (
        <div className="rounded-lg bg-se-surface p-4 text-sm">
          <p>
            {locale === 'ar'
              ? 'اربط منتجات السوق بالتحليل عبر المحادثة أو زر إعادة الاستخدام.'
              : 'Link marketplace products to analysis via chat or Reuse in analysis.'}
          </p>
        </div>
      )}
    </div>
  )
}
