import { expect, test } from '@playwright/test'

test.use({ viewport: { width: 1920, height: 1080 } })

// tour=0.1 plays the stories ten times faster; the Al Khobar story has four steps.
const KIOSK = '/#/?kiosk=1&tour=0.1&stories=khobar,jeddah&langs=en,ar&idle=5&reload=0'

test('kiosk opens straight into the tour, with captions and the bar controls', async ({ page }) => {
  await page.addInitScript(() => localStorage.clear())
  await page.goto(KIOSK)
  await expect(page.getByTestId('presenter-bar')).toBeVisible()
  await expect(page.getByTestId('presenter-title')).toHaveText('Al Khobar leads the report')
  await expect(page.getByTestId('presenter-caption')).toContainText('Al Khobar')
  await expect(page.getByTestId('presenter-prev')).toBeVisible()
  await expect(page.getByTestId('presenter-captions')).toHaveAttribute('aria-pressed', 'true')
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

test('a touch hands control to the visitor, who can steer; the tour resumes after the idle time', async ({ page }) => {
  await page.goto(KIOSK)
  await expect(page.getByTestId('presenter-title')).toHaveText('Al Khobar leads the report')
  await page.mouse.click(400, 400)
  await expect(page.getByTestId('kiosk-paused')).toBeVisible()
  await expect(page.getByTestId('presenter-bar')).toBeVisible()
  await expect(page.getByTestId('presenter-play')).toHaveAttribute('aria-label', /start|play/i)
  // Stepping by hand stays manual.
  const before = await page.getByTestId('presenter-title').textContent()
  await page.getByTestId('presenter-next').click()
  await expect(page.getByTestId('presenter-title')).not.toHaveText(before ?? '')
  const manual = await page.getByTestId('presenter-title').textContent()
  await page.waitForTimeout(2000)
  await expect(page.getByTestId('presenter-title')).toHaveText(manual ?? '')
  // Left alone for the idle time (5 s here), the tour carries on by itself.
  await expect(page.getByTestId('kiosk-paused')).toHaveCount(0, { timeout: 10_000 })
  await expect(page.getByTestId('presenter-play')).toHaveAttribute('aria-label', /pause/i)
})

test('the kiosk bar switches language and can be dragged out of the way', async ({ page }) => {
  await page.addInitScript(() => localStorage.clear())
  await page.goto(KIOSK)
  await expect(page.getByTestId('presenter-title')).toHaveText('Al Khobar leads the report')
  await page.getByTestId('presenter-lang').click()
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl')
  await expect(page.getByTestId('presenter-title')).toHaveText('الخبر يتصدر التقرير')
  await page.getByTestId('presenter-lang').click()
  await expect(page.locator('html')).toHaveAttribute('dir', 'ltr')
  const grip = await page.getByTestId('presenter-drag').boundingBox()
  await page.mouse.move(grip!.x + 5, grip!.y + 5)
  await page.mouse.down()
  await page.mouse.move(60, 140, { steps: 5 })
  await page.mouse.up()
  const bar = await page.getByTestId('presenter-bar').boundingBox()
  expect(bar!.y).toBeLessThan(200)
  await page.getByTestId('presenter-mini').click()
  await expect(page.getByTestId('presenter-title')).toHaveCount(0)
  await expect(page.getByTestId('presenter-play')).toBeVisible()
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

test('the loop carries on from the last Riyadh step (architecture) into the next story', async ({ page }) => {
  await page.addInitScript(() => localStorage.clear())
  await page.goto('/#/overview?lang=en&tour=0.1')
  await page.getByTestId('presenter-toggle').click()
  await page.getByTestId('presenter-play').click()
  await page.locator('[data-testid=presenter-bar] [aria-label="step 11"]').click()
  await expect(page.getByTestId('presenter-title')).toHaveText('How it works, on Cloudera')
  // The next story switches to the report view, which redirects away from the architecture page.
  await expect(page.getByTestId('presenter-title')).toHaveText('Al Khobar leads the report', { timeout: 30_000 })
  await expect(page.getByTestId('presenter-play')).toHaveAttribute('aria-label', /pause/i)
})
