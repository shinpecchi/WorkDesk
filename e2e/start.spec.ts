import { _electron as electron, expect, test } from '@playwright/test'

test('アプリが開き、画面側からファイルの命令を使えない', async () => {
  const app = await electron.launch({
    args: ['.', ...(process.platform === 'linux' ? ['--no-sandbox', '--disable-gpu'] : [])]
  })
  try {
    const page = await app.firstWindow()
    await expect(page.getByRole('heading', { name: 'Workdesk' })).toBeVisible()
    await expect(page.getByText(/バージョン \d/)).toBeVisible()

    const exposed = await page.evaluate(() => ({
      require: typeof (globalThis as Record<string, unknown>)['require'],
      process: typeof (globalThis as Record<string, unknown>)['process'],
      api: Object.keys(window.workdesk)
    }))
    expect(exposed).toEqual({ require: 'undefined', process: 'undefined', api: ['getVersion'] })
    await page.screenshot({ path: 'test-results/start.png' })
  } finally {
    await app.close()
  }
})
