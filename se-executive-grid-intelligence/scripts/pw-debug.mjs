import { chromium } from 'playwright'

const browser = await chromium.launch()
const page = await browser.newPage()
page.on('pageerror', (e) => console.log('PAGEERROR', e.message))
page.on('console', (m) => console.log('CONSOLE', m.type(), m.text()))
await page.goto('http://127.0.0.1:5180/', { waitUntil: 'load', timeout: 20000 })
await page.waitForTimeout(4000)
console.log('ROOT_TEXT', await page.locator('#root').innerText().catch(() => 'empty'))
await browser.close()
