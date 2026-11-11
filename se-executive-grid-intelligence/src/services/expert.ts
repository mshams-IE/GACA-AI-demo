import {
  activeIncidents,
  feasibleOptions,
  interruptedCustomers,
  restorationProgress,
  substationsNeedingAttention,
  unservedLoadMw,
} from '../domain/analytics'
import type { OperationalSnapshot } from '../domain/types'
import { calculateCustomerImpact, evaluateRestorationOptions } from './tools'

export interface ExpertContext {
  snapshot: OperationalSnapshot
  clockUtc: string
  locale: 'ar' | 'en'
  regionId?: string
  substationId?: string
  incidentId?: string
  budgetSarM: number
}

export interface ExpertReply {
  conclusionEn: string
  conclusionAr: string
  metrics: { labelEn: string; labelAr: string; value: string }[]
  nextActionEn: string
  nextActionAr: string
  runSuggested: boolean
}

function matches(q: string, terms: string[]) {
  const l = q.toLowerCase()
  return terms.some((t) => l.includes(t.toLowerCase()) || q.includes(t))
}

export function answerExpert(question: string, ctx: ExpertContext): ExpertReply {
  const inc = ctx.incidentId ?? 'INC-RYD-2025-0814'
  const sid = ctx.substationId ?? 'SS-RYD-247'

  if (matches(question, ['concern', 'now', 'قلق', 'الآن', 'الحالي'])) {
    const active = activeIncidents(ctx.snapshot, ctx.clockUtc)
    const cust = interruptedCustomers(ctx.snapshot, ctx.clockUtc).connections
    return {
      conclusionEn: `Priority: ${active[0]?.titleEn ?? '—'} — ${cust} customers without service in scope.`,
      conclusionAr: `الأولوية: ${active[0]?.titleAr ?? '—'} — ${cust} توصيلة بدون خدمة.`,
      metrics: [
        { labelEn: 'Active incidents', labelAr: 'حوادث نشطة', value: String(active.length) },
        { labelEn: 'Interrupted', labelAr: 'متأثرة', value: String(cust) },
        { labelEn: 'Attention assets', labelAr: 'أصول تحتاج انتباه', value: String(substationsNeedingAttention(ctx.snapshot).length) },
      ],
      nextActionEn: 'Open North Riyadh 247 on the map and run investigation agents.',
      nextActionAr: 'افتح شمال الرياض 247 على الخريطة وشغّل وكلاء التحقيق.',
      runSuggested: true,
    }
  }

  if (matches(question, ['region', 'impact', 'أكبر', 'منطقة', 'تأثير'])) {
    const cust = interruptedCustomers(ctx.snapshot, ctx.clockUtc, ['INC-RYD-2025-0814'])
    return {
      conclusionEn: 'Greatest current outage impact: Riyadh (North 247 incident).',
      conclusionAr: 'أكبر تأثير انقطاع حالي: الرياض (حادث شمال 247).',
      metrics: [
        { labelEn: 'Interrupted (Riyadh)', labelAr: 'متأثرة الرياض', value: String(cust.connections) },
        { labelEn: 'Unserved load', labelAr: 'حمولة غير مُخدمة', value: `${unservedLoadMw(ctx.snapshot, inc)} MW` },
        { labelEn: 'Regional Δ demand', labelAr: 'زيادة الطلب', value: '+220 MW' },
      ],
      nextActionEn: 'Select incident INC-RYD-2025-0814 for timeline and options.',
      nextActionAr: 'اختر الحادث INC-RYD-2025-0814 للجدول الزمني والخيارات.',
      runSuggested: false,
    }
  }

  if (matches(question, ['substation', 'risk', 'محطة', 'خطر', 'selected', 'هذه'])) {
    const ss = ctx.snapshot.substations.find((s) => s.id === sid)
    const tx = ctx.snapshot.transformers.filter((t) => t.substationId === sid)
    return {
      conclusionEn: `${ss?.nameEn}: status ${ss?.status}. TX-RYD-247-A at ${tx.find((t) => t.id === 'TX-RYD-247-A')?.tempC}°C (alarm).`,
      conclusionAr: `${ss?.nameAr}: الحالة ${ss?.status}. حرارة TX-RYD-247-A مرتفعة (تنبيه).`,
      metrics: [
        { labelEn: 'Load vs limit', labelAr: 'الحمل مقابل الحد', value: `${tx[0]?.loadMw ?? 0} / ${ss?.maxExportMw} MW` },
        { labelEn: 'Rating (MVA)', labelAr: 'القدرة MVA', value: String(tx[0]?.ratingMva ?? 0) },
        { labelEn: 'Observed', labelAr: 'الرصد', value: ss?.observedAtUtc ?? '—' },
      ],
      nextActionEn: 'Run Asset Diagnostics in the agent panel.',
      nextActionAr: 'شغّل تشخيص الأصول في لوحة الوكلاء.',
      runSuggested: true,
    }
  }

  if (matches(question, ['customer', 'critical', 'facility', 'عملاء', 'منشأة', 'حرجة'])) {
    const impact = calculateCustomerImpact({
      snapshot: ctx.snapshot,
      clockUtc: ctx.clockUtc,
      incidentId: inc,
      budgetSarM: ctx.budgetSarM,
      substationId: sid,
    })
    const cf = impact.criticalFacilities.filter((f) => !f.served)
    return {
      conclusionEn: `${impact.connections} connections interrupted; ${cf.length} critical facility unserved (hospital).`,
      conclusionAr: `${impact.connections} توصيلة متأثرة؛ ${cf.length} منشأة حرجة بدون خدمة (مستشفى).`,
      metrics: [
        { labelEn: 'Customer-minutes', labelAr: 'دقائق-العملاء', value: String(Math.round(impact.customerMinutes)) },
        { labelEn: 'Groups', labelAr: 'مجموعات', value: String(impact.groups.length) },
        { labelEn: 'Hospital status', labelAr: 'المستشفى', value: cf.length ? 'Unserved' : 'Served' },
      ],
      nextActionEn: 'Compare restoration options under current budget.',
      nextActionAr: 'قارن خيارات الاستعادة ضمن الميزانية الحالية.',
      runSuggested: false,
    }
  }

  if (matches(question, ['compare', 'option', 'خيارات', 'قارن', '5 million', '5m', '5 مليون'])) {
    const ev = evaluateRestorationOptions({
      snapshot: ctx.snapshot,
      clockUtc: ctx.clockUtc,
      incidentId: inc,
      budgetSarM: ctx.budgetSarM,
      substationId: sid,
    })
    const top = ev.options[0]
    return {
      conclusionEn: top
        ? `Under SAR ${ctx.budgetSarM}M, best feasible: ${top.labelEn} — restores ${top.customersRestored} connections.`
        : `No additional feasible action under SAR ${ctx.budgetSarM}M (prerequisites or budget).`,
      conclusionAr: top
        ? `ضمن ${ctx.budgetSarM} مليون، الأفضل: ${top.labelAr} — استعادة ${top.customersRestored} توصيلة.`
        : `لا إجراء إضافي ضمن الميزانية الحالية.`,
      metrics: ev.options.slice(0, 3).map((o, i) => ({
        labelEn: `Option ${i + 1}`,
        labelAr: `خيار ${i + 1}`,
        value: `${o.customersRestored} cust / SAR ${o.costSarM}M`,
      })),
      nextActionEn: 'Run full agent validation before executive sign-off.',
      nextActionAr: 'شغّل التحقق الكامل للوكلاء قبل التوقيع التنفيذي.',
      runSuggested: true,
    }
  }

  if (matches(question, ['7 million', '7m', '7 مليون', 'budget', 'ميزانية'])) {
    const at5 = feasibleOptions(ctx.snapshot, 5, sid)
    const at7 = feasibleOptions(ctx.snapshot, 7, sid)
    const gain = at7.length - at5.length
    return {
      conclusionEn:
        gain > 0
          ? 'At SAR 7M, mobile replacement planning becomes feasible — additional customers restored vs SAR 5M.'
          : 'SAR 7M does not add a new feasible option; transfer plan remains optimal within prerequisites.',
      conclusionAr:
        gain > 0
          ? 'عند 7 مليون، يصبح تخطيط المحول المتنقل ممكناً.'
          : '7 مليون لا تضيف خياراً جديداً؛ نقل الحمل يبقى الأمثل.',
      metrics: [
        { labelEn: 'Feasible @5M', labelAr: '@5 مليون', value: String(at5.length) },
        { labelEn: 'Feasible @7M', labelAr: '@7 مليون', value: String(at7.length) },
        { labelEn: 'Progress', labelAr: 'التقدم', value: `${restorationProgress(ctx.snapshot, inc, ctx.clockUtc).pct.toFixed(0)}%` },
      ],
      nextActionEn: 'Adjust budget slider on Response Planning.',
      nextActionAr: 'اضبط ميزانية التخطيط للاستجابة.',
      runSuggested: false,
    }
  }

  if (matches(question, ['brief', 'ملخص', 'تنفيذي', 'prepare'])) {
    return {
      conclusionEn: 'Executive brief ready to generate from validated agent run.',
      conclusionAr: 'الملخص التنفيذي جاهز للإنشاء من تشغيل الوكلاء المتحقق.',
      metrics: [
        { labelEn: 'Incident', labelAr: 'الحادث', value: inc },
        { labelEn: 'Snapshot', labelAr: 'اللقطة', value: ctx.clockUtc },
        { labelEn: 'Budget', labelAr: 'الميزانية', value: `SAR ${ctx.budgetSarM}M` },
      ],
      nextActionEn: 'Open Executive Briefs and download or print.',
      nextActionAr: 'افتح الملخصات التنفيذية للتنزيل أو الطباعة.',
      runSuggested: false,
    }
  }

  if (matches(question, ['evidence', 'دليل', 'show'])) {
    return {
      conclusionEn: 'Evidence: operating snapshot, feeder traces, transformer alarms, deduplicated customer counts.',
      conclusionAr: 'الأدلة: لقطة تشغيل، تتبع المغذيات، تنبيهات المحولات، أعداد عملاء مُوحّدة.',
      metrics: [
        { labelEn: 'Snapshot version', labelAr: 'إصدار اللقطة', value: ctx.snapshot.version },
        { labelEn: 'Data connector', labelAr: 'موصل البيانات', value: 'Local snapshot' },
        { labelEn: 'Run ID', labelAr: 'معرف التشغيل', value: '—' },
      ],
      nextActionEn: 'Select an agent node to inspect tool outputs.',
      nextActionAr: 'اختر عقدة وكيل لفحص مخرجات الأدوات.',
      runSuggested: false,
    }
  }

  return {
    conclusionEn: 'I can help with national priority, substation risk, customer impact, restoration options, budget sensitivity, and briefs.',
    conclusionAr: 'أستطيع المساعدة في الأولوية الوطنية، مخاطر المحطات، تأثير العملاء، خيارات الاستعادة، الميزانية، والملخصات.',
    metrics: [],
    nextActionEn: 'Try: "What should I be concerned about right now?"',
    nextActionAr: 'جرّب: "بماذا يجب أن أقلق الآن؟"',
    runSuggested: false,
  }
}
