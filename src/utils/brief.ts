import type { ExpertId } from '../types'

export function downloadBrief(opts: {
  expertId: ExpertId
  expertTitle: string
  locale: 'en' | 'ar'
  narrative?: string
  traceId?: string
}) {
  const html = `<!DOCTYPE html>
<html lang="${opts.locale}" dir="${opts.locale === 'ar' ? 'rtl' : 'ltr'}">
<head><meta charset="utf-8"/><title>SE Brief — ${opts.expertTitle}</title>
<style>body{font-family:system-ui,sans-serif;max-width:720px;margin:2rem auto;padding:0 1rem;color:#1a1f1d}
h1{color:#006341}footer{margin-top:2rem;font-size:12px;color:#666}</style></head>
<body>
<h1>${opts.expertTitle}</h1>
<p>${opts.narrative ?? (opts.locale === 'ar' ? 'لا توجد إجابة محققة بعد.' : 'No verified answer yet.')}</p>
<p><strong>Trace:</strong> ${opts.traceId ?? '—'}</p>
<footer>Saudi Electricity Executive Intelligence · Simulated demo</footer>
</body></html>`
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `se-brief-${opts.expertId}.html`
  a.click()
  URL.revokeObjectURL(url)
}
