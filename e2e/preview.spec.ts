import { expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { answer, withApp, withUserData } from './launch'

let folder: string
test.beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), 'workdesk-preview-'))
})
test.afterEach(() => rm(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }))

const row = (page: Page, name: string) => page.getByRole('option', { name })
const side = (page: Page) => page.getByRole('complementary', { name: '選んだファイルの中身' })

test('T1-10 文章を選ぶと右に中身が出て、閉じられる', () =>
  withUserData(async (userData) => {
    await writeFile(join(folder, '下書き.txt'), '次回の電子工作で配る資料\n\n1. 今日作るもの')
    await writeFile(join(folder, '見本.html'), '<script>document.title = "動いた"</script><h1>見出し</h1>')
    await writeFile(join(folder, '昔の文章.txt'), new Uint8Array([0x93, 0xfa, 0x96, 0x7b]))
    await writeFile(join(folder, '長い.log'), 'a'.repeat(300_000))
    await writeFile(join(folder, '予定.docx'), 'x')
    await withApp(userData, async (app) => {
      const page = await app.firstWindow()
      await answer(app, folder)
      await page.getByRole('button', { name: 'フォルダを選ぶ' }).click()
      await expect(side(page)).toHaveCount(0)

      await row(page, '下書き.txt').click()
      await expect(side(page)).toContainText('1. 今日作るもの')
      await expect(side(page).getByRole('heading')).toHaveText('下書き.txt')
      await page.screenshot({ path: 'test-results/preview-text.png' })

      await row(page, '見本.html').click()
      await expect(side(page)).toContainText('<h1>見出し</h1>')
      expect(await page.title()).toBe('Workdesk')

      await row(page, '昔の文章.txt').click()
      await expect(side(page)).toContainText('日本')
      await row(page, '長い.log').click()
      await expect(side(page)).toContainText('最初の部分だけ')
      await row(page, '予定.docx').click()
      await expect(side(page)).toContainText('表示できません')
      await page.screenshot({ path: 'test-results/preview-unsupported.png' })

      await page.keyboard.press('Escape')
      await expect(side(page)).toHaveCount(0)
      await page.keyboard.press('Home')
      await expect(side(page)).toHaveCount(1)
      await side(page).getByRole('button', { name: '閉じる' }).click()
      await expect(side(page)).toHaveCount(0)

      await rm(join(folder, '下書き.txt'))
      await row(page, '下書き.txt').click()
      await expect(side(page)).toContainText('見つかりません')
    })
  }))

test('T1-10 画像とPDFを選ぶと右に中身が出る', () =>
  withUserData((userData) =>
    withApp(userData, async (app) => {
      const page = await app.firstWindow()
      await expect(page.getByRole('button', { name: 'フォルダを選ぶ' })).toBeVisible()
      // 見本の画像とPDFは、アプリの画面そのものから作る
      await writeFile(join(folder, '回路図 01.png'), await page.screenshot())
      await writeFile(join(folder, '壊れた画像.png'), 'x')
      const pdf = await app.evaluate(async ({ BrowserWindow }) =>
        (await BrowserWindow.getAllWindows()[0]!.webContents.printToPDF({ printBackground: true })).toString('base64')
      )
      await writeFile(join(folder, '前回の資料.pdf'), Buffer.from(pdf, 'base64'))

      await answer(app, folder)
      await page.getByRole('button', { name: 'フォルダを選ぶ' }).click()
      await row(page, '回路図 01.png').click()
      const image = side(page).getByRole('img')
      await expect.poll(() => image.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(100)
      await page.screenshot({ path: 'test-results/preview-image.png' })

      await row(page, '壊れた画像.png').click()
      await expect(side(page)).toContainText('表示できません')

      await row(page, '前回の資料.pdf').click()
      await expect(side(page).locator('iframe')).toBeVisible()
      await expect.poll(() => page.frames().some((frame) => frame.url().startsWith('chrome-extension://'))).toBe(true)
      await page.waitForTimeout(1500) // PDFを描く部品は別の仕組みで動き、描き終わりを知る方法がない
      await writeFile('test-results/preview-pdf.png', Buffer.from(await app.evaluate(async ({ BrowserWindow }) =>
        (await BrowserWindow.getAllWindows()[0]!.webContents.capturePage()).toPNG().toString('base64')), 'base64'))
    })
  ))

/** 本物のQuickLookの代わりに、決めた答えを返す。開こうとしたファイルは opened に残る */
const fakeQuickLook = (app: ElectronApplication, state: string, result = 'opened') =>
  app.evaluate(({ ipcMain }, [state, result]) => {
    const opened: string[] = []
    Object.assign(globalThis, { opened })
    const answers = {
      'quicklook:state': () => state,
      'quicklook:choose': () => 'ready',
      'quicklook:open': (_: unknown, path: string) => (opened.push(path), result)
    }
    for (const [channel, reply] of Object.entries(answers)) {
      ipcMain.removeHandler(channel)
      ipcMain.handle(channel, reply)
    }
  }, [state, result])

test('T1-26 QuickLookがあればボタンとQキーで開き、なければ今までどおり', () =>
  withUserData(async (userData) => {
    await writeFile(join(folder, '下書き.txt'), '今日作るもの')
    await writeFile(join(folder, '予定.docx'), 'x')
    await withApp(userData, async (app) => {
      const page = await app.firstWindow()
      const button = (name: string) => side(page).getByRole('button', { name, exact: true })
      const opened = () => app.evaluate(() => (globalThis as unknown as { opened: string[] }).opened)
      const start = async (state: string, result?: string) => {
        await fakeQuickLook(app, state, result)
        await page.reload()
        await row(page, '予定.docx').click()
        await expect(side(page)).toContainText('表示できません')
      }
      await answer(app, folder)
      await page.getByRole('button', { name: 'フォルダを選ぶ' }).click()
      await expect(row(page, '予定.docx')).toBeVisible()

      await start('unavailable')
      await expect(side(page).getByRole('button')).toHaveText(['閉じる', '開く'])
      await page.keyboard.press('q')
      expect(await opened()).toEqual([])

      await start('notFound')
      await expect(button('QuickLook (Q)')).toHaveCount(0)
      await page.screenshot({ path: 'test-results/quicklook-none.png' })
      await button('QuickLookの場所を選ぶ').click()
      await expect(button('QuickLook (Q)')).toBeVisible()

      await start('ready')
      await page.screenshot({ path: 'test-results/quicklook-word.png' })
      await button('QuickLookで見る').click()
      await row(page, '下書き.txt').click()
      await expect(side(page)).toContainText('今日作るもの')
      await page.keyboard.press('q')
      await page.keyboard.press('Control+q')
      await button('QuickLook (Q)').click()
      await expect.poll(opened).toEqual(['予定.docx', '下書き.txt', '下書き.txt'].map((name) => join(folder, name)))
      await page.screenshot({ path: 'test-results/quicklook-text.png' })

      await start('ready', 'failed')
      await page.keyboard.press('q')
      await expect(side(page).getByRole('alert')).toHaveText('QuickLookを開けませんでした。')
      await row(page, '下書き.txt').click()
      await expect(side(page).getByRole('alert')).toHaveCount(0)
    })
  }))
