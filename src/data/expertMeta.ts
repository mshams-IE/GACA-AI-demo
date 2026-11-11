import type { ExpertId } from '../types'

export const expertOrder: ExpertId[] = [
  'customer-revenue',
  'grid-operations',
  'strategy-growth',
  'data-commercial',
]

export const expertKpis: Record<
  ExpertId,
  { label: string; labelAr: string; value: string; valueAr: string }[]
> = {
  'customer-revenue': [
    { label: 'Dispute rate', labelAr: 'معدل النزاع', value: '0.8%', valueAr: '0.8%' },
    { label: 'AMI coverage', labelAr: 'تغطية العدادات', value: '94%', valueAr: '94%' },
    { label: 'Program savings', labelAr: 'توفير البرامج', value: '11.4%', valueAr: '11.4%' },
  ],
  'grid-operations': [
    { label: 'SAIDI (national)', labelAr: 'SAIDI (وطني)', value: '43 min', valueAr: '43 د' },
    { label: 'Peak reserve', labelAr: 'احتياطي الذروة', value: '8.2%', valueAr: '8.2%' },
    { label: 'Asset health <70', labelAr: 'صحة أصول <70', value: '126', valueAr: '126' },
  ],
  'strategy-growth': [
    { label: 'Connection delay', labelAr: 'تأخير التوصيل', value: '34 d', valueAr: '34 ي' },
    { label: 'Housing permits YTD', labelAr: 'تصاريح الإسكان', value: '+12%', valueAr: '+12%' },
    { label: 'EV sites shortlisted', labelAr: 'مواقع شحن', value: '48', valueAr: '48' },
  ],
  'data-commercial': [
    { label: 'Catalog products', labelAr: 'منتجات الكتالوج', value: '20', valueAr: '20' },
    { label: 'Partner APIs', labelAr: 'واجهات الشركاء', value: '7', valueAr: '7' },
    { label: 'Aggregate SKUs', labelAr: 'منتجات مجمعة', value: '5', valueAr: '5' },
  ],
}

export const suggestedPrompts: Record<ExpertId, { en: string; ar: string }[]> = {
  'customer-revenue': [
    { en: 'Why did the bill increase this quarter?', ar: 'لماذا ارتفعت الفاتورة هذا الربع؟' },
    { en: 'Show meter-to-invoice discrepancies over 5%.', ar: 'أظهر تباينات العداد والفاتورة فوق 5%.' },
    { en: 'Evaluate efficiency program ROI.', ar: 'قيّم عائد برامج الكفاءة.' },
  ],
  'grid-operations': [
    { en: 'How reliable is the Eastern region?', ar: 'ما موثوقية المنطقة الشرقية؟' },
    { en: 'Peak demand and capacity headroom.', ar: 'ذروة الطلب وهامش السعة.' },
    { en: 'Plan interventions under current budget.', ar: 'خطط التدخلات ضمن الميزانية الحالية.' },
  ],
  'strategy-growth': [
    { en: 'Compare community consumption vs peers.', ar: 'قارن استهلاك المجتمعات بالمعيار.' },
    { en: 'What drives connection delays?', ar: 'ما أسباب تأخير التوصيل؟' },
    { en: 'Screen EV charging opportunities.', ar: 'فرز فرص شحن المركبات.' },
  ],
  'data-commercial': [
    { en: 'Discover reusable data products.', ar: 'اكتشف منتجات البيانات القابلة لإعادة الاستخدام.' },
    { en: 'Explain partner licensing tiers.', ar: 'اشرح مستويات ترخيص الشركاء.' },
    { en: 'Domain summary for executives.', ar: 'ملخص المجال للتنفيذيين.' },
  ],
}
