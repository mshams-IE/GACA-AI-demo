import { expect, test } from '@playwright/test'

test('executive overview loads with KPIs and map', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByText(/ذكاء الشبكة|Grid Intelligence/i)).toBeVisible()
  await expect(page.locator('.maplibregl-canvas')).toBeVisible({ timeout: 15000 })
})

test('run investigation updates agent graph', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: /تحقيق|Run investigation/i }).click()
  await expect(page.getByText(/completed|running/i).first()).toBeVisible({ timeout: 10000 })
})
