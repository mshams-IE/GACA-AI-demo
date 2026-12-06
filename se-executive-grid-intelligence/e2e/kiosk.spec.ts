import { expect, test } from '@playwright/test'

test.use({ viewport: { width: 1920, height: 1080 } })

// tour=0.1 plays the stories ten times faster; the Al Khobar story has four steps.
const KIOSK = '/#/?kiosk=1&tour=0.1&stories=khobar,jeddah&langs=en,ar&idle=5&reload=0'

test('kiosk opens straight into the tour, with captions and no controls', async ({ page }) => {
  await page.addInitScript(() => localStorage.clear())
  await page.goto(KIOSK)
  await expect(page.getByTestId('presenter-bar')).toBeVisible()
  await expect(page.getByTestId('presenter-title')).toHaveText('Al Khobar leads the report')
  await expect(page.getByTestId('presenter-caption')).toContainText('Al Khobar')
  await expect(page.getByTestId('presenter-prev')).toHaveCount(0)
  await expect(page.getByTestId('presenter-toggle')).toBeHidden()
  await expect(page.locator('html')).toHaveAttribute('data-kiosk', 'true')
})

test('kiosk loops through the stories, then the next language, and keeps nothing', async ({ page }) => {
  await page.addInitScript(() => localStorage.clear())
  await page.goto(KIOSK)
  await expect(page.getByTestId('presenter-title')).toHaveText('Faisal: recurring problem or emergency?', { timeout: 20_000 })
  // A title card names the next story, then it plays.
  await expect(page.getByTestId('kiosk-interlude').or(page.getByTestId('presenter-title').filter({ hasText: 'National situation' }))).toBeVisible({ timeout: 20_000 })
  await expect(page.getByTestId('presenter-title')).toHaveText('National situation', { timeout: 10_000 })
  // After both stories in English, the rotation starts again in Arabic.
  await expect(page.getByTestId('presenter-title')).toHaveText('الخبر يتصدر التقرير', { timeout: 40_000 })
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl')
  expect(await page.evaluate(() => localStorage.getItem('se-grid-intel:v2'))).toBeNull()
})

test('a visitor touch pauses the tour, which restarts after the idle time', async ({ page }) => {
  await page.goto(KIOSK)
  await expect(page.getByTestId('presenter-bar')).toBeVisible()
  await page.mouse.click(400, 400)
  await expect(page.getByTestId('kiosk-paused')).toBeVisible()
  await expect(page.getByTestId('presenter-bar')).toHaveCount(0)
  await expect(page.getByTestId('presenter-title')).toHaveText('Al Khobar leads the report', { timeout: 12_000 })
  await expect(page.getByTestId('kiosk-paused')).toHaveCount(0)
})

test('the periodic reload keeps the kiosk running and carries on the rotation', async ({ page }) => {
  await page.goto('/#/?kiosk=1&tour=0.1&stories=khobar&langs=en,ar&reload=1')
  await expect(page.getByTestId('presenter-title')).toHaveText('Al Khobar leads the report')
  // Loop 1 starts after a reload, in the second language.
  await expect(page.getByTestId('presenter-title')).toHaveText('الخبر يتصدر التقرير', { timeout: 30_000 })
  expect(await page.evaluate(() => sessionStorage.getItem('se-grid-intel:kiosk-loop'))).toBe('1')
  await expect(page).toHaveURL(/kiosk=1/)
})

test('the normal presenter also loops: after the last step the next story starts on its own', async ({ page }) => {
  await page.addInitScript(() => localStorage.clear())
  await page.goto('/#/overview?lang=en&tour=0.1')
  await page.getByTestId('presenter-toggle').click()
  await expect(page.getByTestId('presenter-loop')).toHaveAttribute('aria-pressed', 'true')
  await page.getByTestId('story-khobar').click()
  await page.getByTestId('presenter-play').click()
  await expect(page.getByTestId('presenter-title')).toHaveText('Al Khobar leads the report')
  await expect(page.getByTestId('presenter-title')).toHaveText('National situation', { timeout: 30_000 })
  await expect(page.getByTestId('presenter-play')).toHaveAttribute('aria-label', /pause/i)
})
