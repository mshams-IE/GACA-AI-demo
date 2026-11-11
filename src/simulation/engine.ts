import { dataProducts } from '../data/products'
import { saudiRegions } from '../data/regions'
import type { EvidencePackage, ExpertId, Locale, SimulationResponse, WorkflowStep } from '../types'

export interface AskContext {
  expert: ExpertId
  locale: Locale
  question: string
  scenario: {
    selectedRegionId: string
    interventionBudgetM: number
    demandGrowthPct: number
    billTariffAdjPct: number
    evScreeningRadius: number
  }
}

function hashQuestion(q: string): string {
  let h = 0
  for (let i = 0; i < q.length; i++) h = (h * 31 + q.charCodeAt(i)) >>> 0
  return `tr-${h.toString(16)}`
}

function matchesAny(text: string, terms: string[]) {
  const lower = text.toLowerCase()
  return terms.some((t) => lower.includes(t))
}

function doneWorkflow(en: string, ar: string): WorkflowStep[] {
  return [
    {
      id: 'scope',
      status: 'done',
      detail: en,
      detailAr: ar,
    },
    {
      id: 'policy',
      status: 'done',
      detail: 'Governed access: role validated; aggregate-only fields enforced where required.',
      detailAr: 'وصول محكوم: تم التحقق من الدور؛ حقول التجميع فقط عند الحاجة.',
    },
    {
      id: 'analysis',
      status: 'done',
      detail: 'Specialist agents completed deterministic analysis on curated products.',
      detailAr: 'أكمل الوكلاء المتخصصون تحليلاً حتمياً على منتجات منقحة.',
    },
    {
      id: 'evidence',
      status: 'done',
      detail: 'Evidence package assembled with assumptions and calculation chain.',
      detailAr: 'تم تجميع حزمة الأدلة مع الافتراضات وسلسلة الحساب.',
    },
  ]
}

function baseEvidence(productIds: string[]): EvidencePackage {
  const picks = dataProducts.filter((p) => productIds.includes(p.id))
  return {
    dataProducts: picks.map((p) => ({ id: p.id, name: p.name, nameAr: p.nameAr })),
    assumptions: [
      'Demo uses simulated 2025-Q3 curated snapshots.',
      'Regional aggregates respect k≥50 privacy threshold.',
    ],
    assumptionsAr: [
      'العرض التوضيحي يستخدم لقطات محاكاة للربع الثالث 2025.',
      'التجميعات الإقليمية تحترم عتبة الخصوصية k≥50.',
    ],
    calculations: [
      'Join billing 360 with interval reads on account_id',
      'Apply tariff attribution function Δbill = f(usage, tier, season)',
    ],
    calculationsAr: [
      'ربط فوترة 360 مع القراءات الفاصلة على معرف الحساب',
      'تطبيق دالة إسناد التعرفة Δفاتورة = f(الاستخدام، الشريحة، الموسم)',
    ],
    trace: [
      {
        at: 'T+0ms',
        action: 'Route question to domain orchestrator',
        actionAr: 'توجيه السؤال إلى منسق المجال',
      },
      {
        at: 'T+12ms',
        action: 'Policy engine: ALLOW (executive read, masked PII)',
        actionAr: 'محرك السياسات: سماح (قراءة تنفيذية، هوية مخفية)',
      },
      {
        at: 'T+28ms',
        action: 'Agents: fetch curated products & run calculators',
        actionAr: 'الوكلاء: جلب المنتجات المنقحة وتشغيل الحاسبات',
      },
    ],
  }
}

function regionById(id: string) {
  return saudiRegions.find((r) => r.id === id) ?? saudiRegions[0]
}

export function askSimulation(ctx: AskContext): SimulationResponse {
  const traceId = hashQuestion(`${ctx.expert}:${ctx.question}`)
  const region = regionById(ctx.scenario.selectedRegionId)
  const q = ctx.question

  if (ctx.expert === 'customer-revenue') {
    if (matchesAny(q, ['bill', 'increase', 'فاتورة', 'ارتفاع', 'زيادة'])) {
      const delta = 18 + ctx.scenario.billTariffAdjPct * 0.4
      return {
        traceId,
        narrative: `Bill increase is primarily driven by seasonal cooling (+${delta.toFixed(1)}% usage vs prior quarter) and a ${ctx.scenario.billTariffAdjPct >= 0 ? 'nominal' : 'reduced'} tariff adjustment. Meter reads align within 1.2% of billed energy after interval reconciliation.`,
        narrativeAr: `ارتفاع الفاتورة مدفوع أساساً بالتبريد الموسمي (+${delta.toFixed(1)}% استخدام مقابل الربع السابق) وتعديل تعرفة ${ctx.scenario.billTariffAdjPct >= 0 ? 'طفيف' : 'مخفض'}. قراءات العداد تتوافق ضمن 1.2% من الطاقة المفوترة بعد المطابقة.`,
        evidence: baseEvidence(['dp-billing-360', 'dp-meter-interval', 'dp-tariff-analytics']),
        workflow: doneWorkflow(
          'Scope: explain bill increase for executive account cohort.',
          'النطاق: شرح ارتفاع الفاتورة لمجموعة حسابات تنفيذية.',
        ),
      }
    }
    if (matchesAny(q, ['meter', 'invoice', 'discrep', 'عداد', 'فاتورة', 'تباين'])) {
      return {
        traceId,
        narrative:
          'Three accounts show >5% meter-to-invoice gap; root causes: lagged MDM sync (62%), estimated reads during outage (28%), tariff mapping edge case (10%).',
        narrativeAr:
          'ثلاثة حسابات تظهر فجوة >5% بين العداد والفاتورة؛ الأسباب: تأخر مزامنة MDM (62%)، قراءات تقديرية أثناء انقطاع (28%)، حالة حافة في التعرفة (10%).',
        evidence: baseEvidence(['dp-meter-interval', 'dp-billing-360']),
        workflow: doneWorkflow(
          'Scope: inspect meter-to-invoice discrepancies.',
          'النطاق: فحص تباينات العداد والفاتورة.',
        ),
      }
    }
    if (matchesAny(q, ['efficiency', 'program', 'كفاءة', 'برنامج'])) {
      return {
        traceId,
        narrative:
          'Efficiency program portfolio shows 11.4% verified savings; top ROI program AC-Retrofit at 2.3-year payback with 4,200 active participants.',
        narrativeAr:
          'محفظة برامج الكفاءة تظهر توفيراً مُحققاً 11.4%؛ أعلى عائد برنامج تركيب المكيفات بفترة استرداد 2.3 سنة و4200 مشارك.',
        evidence: baseEvidence(['dp-efficiency-programs', 'dp-billing-360']),
        workflow: doneWorkflow(
          'Scope: evaluate customer efficiency programs.',
          'النطاق: تقييم برامج كفاءة العملاء.',
        ),
      }
    }
  }

  if (ctx.expert === 'grid-operations') {
    if (matchesAny(q, ['reliab', 'saidi', 'saifi', 'موثوق', 'انقطاع'])) {
      return {
        traceId,
        narrative: `${region.name} SAIDI is ${region.saidi} min (rolling 12m), 8% above national median. With SAR ${ctx.scenario.interventionBudgetM}M maintenance budget, modeled SAIDI improves by 6–9%.`,
        narrativeAr: `مؤشر SAIDI في ${region.nameAr} ${region.saidi} دقيقة (12 شهراً)، أعلى بنسبة 8% من الوسيط الوطني. بميزانية صيانة ${ctx.scenario.interventionBudgetM} مليون ريال، يتحسن المؤشر بنموذج 6–9%.`,
        evidence: baseEvidence(['dp-outage-events', 'dp-asset-health']),
        workflow: doneWorkflow(
          `Scope: regional reliability in ${region.name}.`,
          `النطاق: الموثوقية الإقليمية في ${region.nameAr}.`,
        ),
      }
    }
    if (matchesAny(q, ['demand', 'capacity', 'peak', 'طلب', 'سعة', 'ذروة'])) {
      const peak = region.demandMw * (1 + ctx.scenario.demandGrowthPct / 100)
      return {
        traceId,
        narrative: `Peak demand in ${region.name} modeled at ${peak.toFixed(0)} MW with ${ctx.scenario.demandGrowthPct}% growth. Two substations exceed 92% summer loading — candidate for budget intervention.`,
        narrativeAr: `ذروة الطلب في ${region.nameAr} نمذجت بـ ${peak.toFixed(0)} ميجاواط بنمو ${ctx.scenario.demandGrowthPct}%. محطتان تجاوزتا 92% تحميلاً صيفياً — مرشحة لتدخل الميزانية.`,
        evidence: baseEvidence(['dp-peak-forecast', 'dp-asset-health']),
        workflow: doneWorkflow(
          'Scope: demand and capacity signals.',
          'النطاق: إشارات الطلب والسعة.',
        ),
      }
    }
    if (matchesAny(q, ['budget', 'plan', 'intervention', 'ميزانية', 'خطة'])) {
      const impact = Math.min(18, ctx.scenario.interventionBudgetM / 40)
      return {
        traceId,
        narrative: `Under SAR ${ctx.scenario.interventionBudgetM}M, prioritized feeder hardening and TX upgrades yield ~${impact.toFixed(1)}% SAIDI reduction and 120 MW headroom in ${region.name}.`,
        narrativeAr: `بميزانية ${ctx.scenario.interventionBudgetM} مليون ريال، تعزيز المغذيات وترقية المحولات يحقق ~${impact.toFixed(1)}% انخفاض SAIDI و120 ميجاواط هامش في ${region.nameAr}.`,
        evidence: baseEvidence(['dp-outage-events', 'dp-line-loss', 'dp-asset-health']),
        workflow: doneWorkflow(
          'Scope: budget-based intervention plan.',
          'النطاق: خطة تدخل قائمة على الميزانية.',
        ),
      }
    }
  }

  if (ctx.expert === 'strategy-growth') {
    if (matchesAny(q, ['community', 'consumption', 'compare', 'مجتمع', 'استهلاك', 'مقارنة'])) {
      return {
        traceId,
        narrative:
          'Villa segment runs 14% above peer benchmark; apartment segment in line. Hotspot municipalities: north Riyadh and east Jeddah corridors.',
        narrativeAr:
          'قطاع الفلل أعلى بنسبة 14% من المعيار؛ الشقق ضمن المعيار. بلديات ساخنة: شمال الرياض وممرات شرق جدة.',
        evidence: baseEvidence(['dp-community-load', 'dp-housing-growth']),
        workflow: doneWorkflow(
          'Scope: compare community consumption.',
          'النطاق: مقارنة استهلاك المجتمعات.',
        ),
      }
    }
    if (matchesAny(q, ['connection', 'delay', 'توصيل', 'تأخير'])) {
      return {
        traceId,
        narrative:
          'Median connection delay 34 days; bottleneck stages: land clearance (41%) and MV design approval (29%). Expedite policy on pre-approved subdivisions saves ~9 days.',
        narrativeAr:
          'متوسط تأخير التوصيل 34 يوماً؛ عنق الزجاجة: إخلاء الأرض (41%) واعتماد تصميم الجهد المتوسط (29%). سياسة التسريع للمخططات المعتمدة توفر ~9 أيام.',
        evidence: baseEvidence(['dp-connection-pipeline']),
        workflow: doneWorkflow(
          'Scope: investigate connection delays.',
          'النطاق: تحقيق تأخيرات التوصيل.',
        ),
      }
    }
    if (matchesAny(q, ['ev', 'charging', 'شحن', 'مركبات'])) {
      const sites = Math.round(12 + ctx.scenario.evScreeningRadius / 3)
      return {
        traceId,
        narrative: `EV screening within ${ctx.scenario.evScreeningRadius} km radius surfaces ${sites} candidate sites; 4 score >0.8 on grid headroom and traffic composite.`,
        narrativeAr: `فحص الشحن ضمن نصف قطر ${ctx.scenario.evScreeningRadius} كم يظهر ${sites} موقعاً مرشحاً؛ 4 بدرجة >0.8 على مؤشر السعة والحركة.`,
        evidence: baseEvidence(['dp-ev-sites', 'dp-housing-growth']),
        workflow: doneWorkflow(
          'Scope: screen EV charging opportunities.',
          'النطاق: فرز فرص شحن المركبات.',
        ),
      }
    }
  }

  if (ctx.expert === 'data-commercial') {
    if (matchesAny(q, ['product', 'catalog', 'discover', 'منتج', 'كتالوج', 'اكتشاف'])) {
      return {
        traceId,
        narrative: `Catalog holds ${dataProducts.length} reusable governed products. Top executive picks: Billing 360, Outage Events, Partner Access Registry.`,
        narrativeAr: `الكتالوج يحتوي ${dataProducts.length} منتجاً محكوماً قابلاً لإعادة الاستخدام. أبرز الاختيارات: فوترة 360، أحداث الانقطاع، سجل وصول الشركاء.`,
        evidence: baseEvidence(['dp-data-catalog', 'dp-partner-access', 'dp-aggregate-insights']),
        workflow: doneWorkflow(
          'Scope: discover reusable data products.',
          'النطاق: اكتشاف منتجات بيانات قابلة لإعادة الاستخدام.',
        ),
      }
    }
    if (matchesAny(q, ['partner', 'license', 'access', 'شريك', 'ترخيص', 'وصول'])) {
      return {
        traceId,
        narrative:
          'Partner lane supports tiered licenses: raw (none), aggregate insights (approved), and API bundles with Ranger row filters. Three partners pending renewal in Q4.',
        narrativeAr:
          'مسار الشركاء يدعم تراخيص متدرجة: خام (لا)، رؤى مجمعة (معتمد)، وحزم API مع مرشحات صفوف. ثلاثة شركاء بانتظار التجديد في الربع الرابع.',
        evidence: baseEvidence(['dp-partner-access', 'dp-aggregate-insights']),
        workflow: doneWorkflow(
          'Scope: governed partner access and licensing.',
          'النطاق: وصول الشركاء المحكوم والتراخيص.',
        ),
      }
    }
  }

  const summaries: Record<ExpertId, { en: string; ar: string; products: string[] }> = {
    'customer-revenue': {
      en: 'Customer & Revenue summary: billing health stable; monitor tariff-sensitive accounts and efficiency enrollments.',
      ar: 'ملخص العملاء والإيرادات: صحة الفوترة مستقرة؛ راقب الحسابات الحساسة للتعرفة وتسجيلات الكفاءة.',
      products: ['dp-billing-360', 'dp-efficiency-programs'],
    },
    'grid-operations': {
      en: `Grid & Operations summary: ${region.name} demand ${region.demandMw} MW; reliability interventions funded to SAR ${ctx.scenario.interventionBudgetM}M in scenario.`,
      ar: `ملخص الشبكة: طلب ${region.nameAr} ${region.demandMw} ميجاواط؛ تدخلات الموثوقية بميزانية ${ctx.scenario.interventionBudgetM} مليون ريال في السيناريو.`,
      products: ['dp-outage-events', 'dp-peak-forecast'],
    },
    'strategy-growth': {
      en: 'Strategy & Growth summary: connection backlog easing; EV and housing growth products refreshed weekly.',
      ar: 'ملخص الاستراتيجية والنمو: تراكم التوصيل يتراجع؛ منتجات المركبات والإسكان تُحدث أسبوعياً.',
      products: ['dp-connection-pipeline', 'dp-ev-sites'],
    },
    'data-commercial': {
      en: 'Data & Commercial summary: marketplace ready for simulated request/approve flows; aggregate SKUs cleared for partner export.',
      ar: 'ملخص البيانات والقيمة التجارية: السوق جاهز لمحاكاة الطلب والموافقة؛ منتجات مجمعة معتمدة للتصدير.',
      products: ['dp-data-catalog', 'dp-aggregate-insights'],
    },
  }

  const s = summaries[ctx.expert]
  return {
    traceId,
    narrative: s.en,
    narrativeAr: s.ar,
    evidence: baseEvidence(s.products),
    workflow: doneWorkflow('Scope: domain-wide executive summary.', 'النطاق: ملخص تنفيذي للمجال.'),
  }
}
