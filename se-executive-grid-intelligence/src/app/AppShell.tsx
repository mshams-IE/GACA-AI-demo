import { NavLink, Outlet } from 'react-router-dom'
import { useEffect } from 'react'
import { useDashboard } from './store'

export function AppShell() {
  const locale = useDashboard((s) => s.locale)
  const setLocale = useDashboard((s) => s.setLocale)
  const presentation = useDashboard((s) => s.presentation)
  const togglePresentation = useDashboard((s) => s.togglePresentation)
  const distractionFree = useDashboard((s) => s.distractionFree)
  const toggleDistractionFree = useDashboard((s) => s.toggleDistractionFree)
  const resetKingdom = useDashboard((s) => s.resetKingdom)
  const clockUtc = useDashboard((s) => s.clockUtc)

  useEffect(() => {
    setLocale('ar')
  }, [setLocale])

  const nav = ({ isActive }: { isActive: boolean }) =>
    `block px-3 py-2 rounded-lg text-sm ${isActive ? 'bg-se-blue text-white' : 'hover:bg-se-pale'}`

  const labels = {
    overview: locale === 'ar' ? 'نظرة تنفيذية' : 'Executive Overview',
    outages: locale === 'ar' ? 'الانقطاعات والمحطات' : 'Outages & Substations',
    planning: locale === 'ar' ? 'تخطيط الاستجابة' : 'Response Planning',
    briefs: locale === 'ar' ? 'ملخصات تنفيذية' : 'Executive Briefs',
  }

  return (
    <div className="min-h-screen flex flex-col">
      <header className="app-chrome bg-white border-b border-se-border px-6 py-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <img
            src={locale === 'ar' ? '/brand/se-logo-ar.svg' : '/brand/se-logo-en.svg'}
            alt=""
            className="h-10"
          />
          <div>
            <h1 className="text-xl font-bold text-se-navy">
              {locale === 'ar' ? 'ذكاء الشبكة التنفيذي' : 'SE Executive Grid Intelligence'}
            </h1>
            <p className="text-xs text-gray-600">
              {locale === 'ar' ? 'لقطة تشغيل' : 'Operating snapshot'}: {clockUtc} (Asia/Riyadh in detail views)
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2 items-center text-xs">
          <button type="button" className="px-2 py-1 border rounded" onClick={() => setLocale('ar')}>
            العربية
          </button>
          <button type="button" className="px-2 py-1 border rounded" onClick={() => setLocale('en')}>
            English
          </button>
          <button type="button" className="px-2 py-1 border rounded" onClick={togglePresentation}>
            {presentation
              ? locale === 'ar'
                ? 'حجم قياسي'
                : 'Standard size'
              : locale === 'ar'
                ? 'حجم عرض'
                : 'Presentation size'}
          </button>
          <button type="button" className="px-2 py-1 border rounded" onClick={toggleDistractionFree}>
            {distractionFree ? 'Show chrome' : locale === 'ar' ? 'ملء الشاشة' : 'Full screen'}
          </button>
          <button type="button" className="px-2 py-1 border rounded text-se-blue" onClick={resetKingdom}>
            {locale === 'ar' ? 'عودة للمملكة' : 'Back to Kingdom'}
          </button>
        </div>
      </header>
      <div className="flex flex-1">
        <nav className="app-chrome w-56 border-e border-se-border p-4 space-y-1 bg-white shrink-0">
          <NavLink to="/" end className={nav}>
            {labels.overview}
          </NavLink>
          <NavLink to="/outages" className={nav}>
            {labels.outages}
          </NavLink>
          <NavLink to="/planning" className={nav}>
            {labels.planning}
          </NavLink>
          <NavLink to="/briefs" className={nav}>
            {labels.briefs}
          </NavLink>
          <p className="text-[10px] text-gray-400 pt-4">Powered by Cloudera</p>
        </nav>
        <main className="flex-1 p-6 overflow-auto">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
