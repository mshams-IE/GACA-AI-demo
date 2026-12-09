import { chromium } from '@playwright/test'
import { resolve } from 'node:path'

const file = resolve(process.argv[2] ?? 'dist-offline/index.html')
const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] })
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } })
const blocked = []
const errors = []
await page.route('**/*', (route) => {
  const u = route.request().url()
  if (u.startsWith('file:') || u.startsWith('data:') || u.startsWith('blob:')) return route.continue()
  blocked.push(u)
  return route.abort()
})
page.on('pageerror', (e) => errors.push(e.message))
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
await page.goto(`file://${file}#/overview`)
await page.waitForSelector('[data-testid=kpi-row]')
await page.waitForTimeout(3000)
const renderer = await page.evaluate(() => (document.querySelector('[data-testid=aviation-map]')?.querySelector('canvas') ? 'maplibre' : 'svg'))
await page.goto(`file://${file}#/simulator`)
await page.waitForSelector('[data-testid=sim-kpis]')
await page.click('[data-testid=scenario-optimized]')
await page.waitForTimeout(1500)
await page.screenshot({ path: '/tmp/offline-check.png' })
console.log(JSON.stringify({ renderer, blocked, errors }, null, 1))
await browser.close()
