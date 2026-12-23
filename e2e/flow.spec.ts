import { expect, test } from '@playwright/test'

test.describe.configure({ mode: 'serial' })

test('E1 提交成功后列表立刻出现新预订（含相邻时段不冲突）', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByTestId('date-input')).toHaveValue('2026-03-02')
  await page.getByTestId('start-input').fill('10:00')
  await page.getByTestId('end-input').fill('11:00')
  await page.getByTestId('title-input').fill('联调会')
  await page.getByTestId('submit-btn').click()
  await expect(page.getByTestId('ok')).toHaveText('已预订')
  const rows = page.locator('[data-testid^="booking-row-"]')
  await expect(rows).toHaveCount(4)
  await expect(page.locator('[data-testid^="booking-row-"]', { hasText: '联调会' })).toHaveCount(1)
})

test('E2 冲突时页面展示服务端错误文案', async ({ page }) => {
  await page.goto('/')
  await page.getByTestId('start-input').fill('09:30')
  await page.getByTestId('end-input').fill('10:30')
  await page.getByTestId('title-input').fill('撞车')
  await page.getByTestId('submit-btn').click()
  await expect(page.getByTestId('error')).toHaveText('该时段与已有预订冲突')
  await expect(page.getByTestId('ok')).toHaveCount(0)
})

test('E3 已取消行显示已取消且没有取消按钮', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByTestId('status-2')).toHaveText('已取消')
  await expect(page.getByTestId('cancel-2')).toHaveCount(0)
})

test('E4 取消按钮把行切到已取消并隐藏按钮', async ({ page }) => {
  await page.goto('/')
  await page.getByTestId('date-input').fill('2026-03-03')
  await expect(page.getByTestId('booking-row-10')).toBeVisible()
  await page.getByTestId('cancel-10').click()
  await expect(page.getByTestId('status-10')).toHaveText('已取消')
  await expect(page.getByTestId('cancel-10')).toHaveCount(0)
})

test('E5 刷新后取消状态仍来自服务端', async ({ page }) => {
  await page.goto('/')
  await page.getByTestId('date-input').fill('2026-03-03')
  await expect(page.getByTestId('status-10')).toHaveText('已取消')
  await expect(page.getByTestId('cancel-10')).toHaveCount(0)
})

test('E6 当日收入随取消下降且按半小时取整累计', async ({ page }) => {
  await page.goto('/')
  await page.getByTestId('date-input').fill('2026-03-04')
  await expect(page.getByTestId('stats-revenue')).toHaveText('196.50')
  await page.getByTestId('cancel-16').click()
  await expect(page.getByTestId('stats-revenue')).toHaveText('166.50')
})
