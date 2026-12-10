import { expect, test } from '@playwright/test'

// The executive journey, page by page, in the experts view (webdriver opens there by default).

test('command center: today’s report points elsewhere, the AI points at Jeddah', async ({ page }) => {
  await page.goto('/#/overview?lang=en')
  await expect(page.getByTestId('headline-insight')).toContainText(/Jeddah/)
  await expect(page.getByTestId('kpi-row')).toBeVisible()
  await expect(page.getByTestId('priority-airports')).toBeVisible()
  await expect(page.getByTestId('aviation-map').first()).toBeVisible()
})

test('predict, ecosystem and strategy render with published and synthetic labels', async ({ page }) => {
  await page.goto('/#/predict')
  await expect(page.getByTestId('jed-forecast')).toBeVisible()
  await expect(page.getByTestId('risk-table')).toBeVisible()
  await page.goto('/#/ecosystem')
  await expect(page.getByTestId('entity-views')).toBeVisible()
  await expect(page.getByTestId('combined-view')).toBeVisible()
  await page.goto('/#/strategy')
  await expect(page.getByTestId('tab-vision')).toBeVisible()
  await expect(page.getByTestId('vision-gap')).toBeVisible()
})

test('simulator: the optimised plan can be sent for approval', async ({ page }) => {
  await page.goto('/#/simulator')
  await page.getByTestId('scenario-none').click()
  await expect(page.getByTestId('sim-kpis')).toBeVisible()
  await page.getByTestId('scenario-optimized').click()
  await expect(page.getByTestId('sim-validation')).toBeVisible()
  await page.getByTestId('send-approvals').click()
  await expect(page.getByTestId('toast')).toBeVisible()
})

test('expert answers in Arabic with RTL layout', async ({ page }) => {
  await page.goto('/#/experts/faisal/chat?lang=ar')
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl')
  await page.getByTestId('expert-input').fill('لماذا يجب إعطاء الأولوية لمطار جدة مقارنة بمطار الرياض؟')
  await page.getByTestId('expert-input').press('Enter')
  await expect(page.getByTestId('expert-answer').last()).toContainText(/جدة/, { timeout: 30_000 })
})

test('briefs: traditional reporting against AI, and an action plan', async ({ page }) => {
  await page.goto('/#/briefs')
  await expect(page.getByTestId('traditional-vs-ai')).toBeVisible()
})

test('presenter: the flagship story steps through every page without errors', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/#/overview?lang=en&tour=0.05')
  await page.getByTestId('presenter-toggle').click()
  await expect(page.getByTestId('story-picker')).toContainText('Operation Seamless Hajj')
  await page.getByTestId('presenter-next').click()
  await expect(page.getByTestId('presenter-title')).toContainText('The report that circulates today')
  for (const title of ['What the AI sees ahead', 'The Kingdom, live', 'Predictive intelligence', 'Five entities, one picture', 'Ask Faisal', 'The agent team investigates', 'Simulate the decision', 'AI-optimised plan', 'Action plan, approved by people', 'Traditional reporting against AI', 'How it works, on Cloudera']) {
    await page.getByTestId('presenter-next').click()
    await expect(page.getByTestId('presenter-title')).toContainText(title)
  }
  await expect(page.getByTestId('arch-diagram')).toBeVisible()
  expect(errors).toEqual([])
})

test('report assistant: the most-delayed airport matches the top of the table', async ({ page }) => {
  await page.goto('/#/overview?lang=en&view=report')
  const firstRow = page.getByTestId('report-table').locator('tbody tr').first()
  await expect(firstRow).toContainText('Riyadh')
  await page.getByTestId('expert-input').fill('most delays airports')
  await page.getByTestId('expert-input').press('Enter')
  const answer = page.getByTestId('expert-answer').last()
  await expect(answer).toContainText('Riyadh', { timeout: 20_000 })
  await expect(answer).not.toContainText('Hail')
})
