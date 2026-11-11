import { expect, test } from '@playwright/test'

test('executive overview loads with KPIs and map', async ({ page }) => {
  await page.route('**fonts.googleapis.com**', (route) => route.abort())
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await expect(page.locator('#root')).toContainText(/Grid Intelligence|ذكاء الشبكة/, { timeout: 20000 })
  await expect(page.locator('.maplibregl-canvas')).toBeVisible({ timeout: 15000 })
})

test('run investigation updates agent graph', async ({ page }) => {
  await page.route('**fonts.googleapis.com**', (route) => route.abort())
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await expect(page.locator('#root')).toContainText(/ذكاء الشبكة|Grid Intelligence/, { timeout: 20000 })
  await page.getByRole('button', { name: /تحقيق|Run investigation/i }).click()
  await expect(page.getByText(/completed|running/i).first()).toBeVisible({ timeout: 10000 })
})
