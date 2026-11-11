import { useTranslation } from 'react-i18next'

export function ArchitecturePage() {
  const { t } = useTranslation()

  const points =
    document.documentElement.lang === 'ar'
      ? [
          'بحيرة بيانات محكومة مع طبقات برونز/فضة/ذهب منقحة',
          'كتالوج Atlas ونسب لمنتجات قابلة لإعادة الاستخدام',
          'وكلاء متخصصون يعملون ضمن سياسات وصول (محاكاة Ranger)',
          'سوق بيانات مع تراخيص شركاء ورؤى مجمعة',
          'نشر خاص أو معزول كهدف معماري — بدون تكاملات حية في العرض',
        ]
      : [
          'Governed lakehouse with curated bronze/silver/gold products',
          'Atlas catalog and lineage for reusable data products',
          'Specialist agents operating under access policies (Ranger-style sim)',
          'Marketplace with partner licenses and aggregate insight SKUs',
          'Private / air-gapped deployment as target — no live integrations in demo',
        ]

  return (
    <div className="max-w-3xl space-y-4 presentation-scale">
      <h1 className="text-2xl font-bold text-se-green">{t('architecture.title')}</h1>
      <p className="text-sm leading-relaxed">{t('architecture.body')}</p>
      <ul className="list-disc ps-5 text-sm space-y-2">
        {points.map((p) => (
          <li key={p}>{p}</li>
        ))}
      </ul>
    </div>
  )
}
