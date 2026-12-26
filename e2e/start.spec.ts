import { expect, test } from '@playwright/test'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { launch, withUserData } from './launch'

test('アプリが開き、画面側からファイルの命令を使えない', () =>
  withUserData(async (userData) => {
    const app = await launch(userData)
    try {
      const page = await app.firstWindow()
      await expect(page.getByRole('heading', { name: 'Workdesk' })).toBeVisible()
      await expect(page.getByText('見たいフォルダを選んでください')).toBeVisible()
      await expect(page.getByRole('alert')).toHaveCount(0)

      const exposed = await page.evaluate(() => ({
        require: typeof (globalThis as Record<string, unknown>)['require'],
        process: typeof (globalThis as Record<string, unknown>)['process'],
        api: Object.keys(window.workdesk)
      }))
      expect(exposed).toEqual({ require: 'undefined', process: 'undefined', api: ['getStoreNotice', 'openLastFolder', 'chooseFolder', 'reloadFolder', 'onList', 'preview', 'quickLookState', 'openQuickLook', 'chooseQuickLook'] })
      await page.screenshot({ path: 'test-results/start.png' })
    } finally {
      await app.close()
    }
  }))

test('S-07 保存データが壊れていたら、1つ前の版で起動して知らせる', () =>
  withUserData(async (userData) => {
    const data = join(userData, 'data')
    await mkdir(data)
    await writeFile(join(data, 'workdesk.json'), '{"version":1,"activ')
    await writeFile(
      join(data, 'workdesk.previous.json'),
      JSON.stringify({ version: 1, activities: [], projects: [], items: [], logs: [] })
    )

    const app = await launch(userData)
    try {
      const page = await app.firstWindow()
      await expect(page.getByRole('alert')).toContainText('1つ前の版で起動しました')
      await page.screenshot({ path: 'test-results/recovered.png' })
    } finally {
      await app.close()
    }

    const again = await launch(userData)
    try {
      const page = await again.firstWindow()
      await expect(page.getByText('見たいフォルダを選んでください')).toBeVisible()
      await expect(page.getByRole('alert')).toHaveCount(0)
    } finally {
      await again.close()
    }
  }))
