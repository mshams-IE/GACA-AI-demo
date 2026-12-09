import type { Bilingual, Locale } from '../../domain/types'
import { orgById } from '../../data/aviation/master'
import type { ActionPlan } from '../../services/tools'

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)

export const PLAN_SECTIONS: { key: string; title: Bilingual; get: (b: ActionPlan) => Bilingual | Bilingual[] }[] = [
  { key: 'summary', title: { en: 'Executive summary', ar: 'الملخص التنفيذي' }, get: (b) => b.summary },
  { key: 'risks', title: { en: 'Risks', ar: 'المخاطر' }, get: (b) => b.risks },
  { key: 'factors', title: { en: 'Contributing factors by organisation', ar: 'العوامل المساهمة حسب الجهة' }, get: (b) => b.factors },
  { key: 'impact', title: { en: 'Impact without intervention', ar: 'الأثر دون تدخل' }, get: (b) => b.impact },
  { key: 'benefits', title: { en: 'Expected benefits', ar: 'الفوائد المتوقعة' }, get: (b) => b.benefits },
  { key: 'uncertainties', title: { en: 'Uncertainties', ar: 'عدم اليقين' }, get: (b) => b.uncertainties },
  { key: 'kpis', title: { en: 'KPIs to monitor', ar: 'مؤشرات المتابعة' }, get: (b) => b.kpis },
]

function column(b: ActionPlan, l: Locale) {
  const sec = PLAN_SECTIONS.map(({ title, get }) => {
    const v = get(b)
    const body = Array.isArray(v) ? `<ul>${v.map((x) => `<li>${esc(x[l])}</li>`).join('')}</ul>` : `<p>${esc(v[l])}</p>`
    return `<h3>${esc(title[l])}</h3>${body}`
  }).join('')
  const rows = b.actions.map((a) => `<tr><td>${a.priority}</td><td>${esc(orgById(a.owner).short[l])}</td><td>${esc(a.action[l])}</td><td>${a.byHours} h</td></tr>`).join('')
  return `<article dir="${l === 'ar' ? 'rtl' : 'ltr'}" lang="${l}"><h2>${esc(b.title[l])}</h2><div class="meta">${b.id} · ${b.dataVersion}</div>${sec}<h3>${l === 'ar' ? 'الإجراءات' : 'Actions'}</h3><table>${rows}</table><p class="note">${l === 'ar' ? 'توصية للاعتماد البشري. البيانات التشغيلية مصطنعة.' : 'Recommendation for human approval. Operational data is synthetic.'}</p></article>`
}

export function planHtml(b: ActionPlan) {
  return `<!doctype html><html><head><meta charset="utf-8"><title>${esc(b.id)}</title><style>body{font-family:'Plus Jakarta Sans','IBM Plex Sans Arabic',system-ui,sans-serif;color:#0B2A4A;margin:32px;display:grid;grid-template-columns:1fr 1fr;gap:40px}h2{font-size:22px}h3{font-size:13px;text-transform:uppercase;letter-spacing:.06em;color:#0F7C7A;margin-top:18px}table{border-collapse:collapse;width:100%;font-size:13px}td{border-bottom:1px solid #e1e8ec;padding:4px 6px;vertical-align:top}.meta,.note{color:#566a7c;font-size:12px}</style></head><body>${column(b, 'en')}${column(b, 'ar')}</body></html>`
}

export function downloadPlan(b: ActionPlan) {
  const blob = new Blob([planHtml(b)], { type: 'text/html' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = `${b.id}.html`
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}
