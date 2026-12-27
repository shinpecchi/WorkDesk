import { expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { answer, withApp, withUserData } from './launch'

let folder: string
test.beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), 'workdesk-open-'))
})
test.afterEach(() => rm(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }))

/** 本物のアプリやブラウザを開く代わりに、開こうとしたものを覚える */
const fakeShell = (app: ElectronApplication) =>
  app.evaluate(({ shell }) => {
    const opened: string[] = []
    Object.assign(globalThis, { opened })
    shell.openPath = (path) => Promise.resolve(opened.push(path)).then(() => '')
    shell.openExternal = (url) => Promise.resolve(opened.push(url)).then(() => undefined)
  })
const opened = (app: ElectronApplication) => app.evaluate(() => (globalThis as unknown as { opened: string[] }).opened)
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })

test('T1-11 T1-16 T1-27 いつものツールで開き、動き出す種類は確認する', () =>
  withUserData(async (userData) => {
    for (const name of ['材料の一覧.xlsx', '抵抗の計算.exe', '活動の予定.docx']) await writeFile(join(folder, name), '見本')
    await withApp(userData, async (app) => {
      const page = await app.firstWindow()
      await fakeShell(app)
      await answer(app, folder)
      await button(page, 'フォルダを選ぶ').click()
      const side = page.getByRole('complementary', { name: '選んだファイルの中身' })

      await page.getByRole('option', { name: '材料の一覧.xlsx' }).click()
      await expect(side.getByText('表示できません。')).toBeVisible()
      await button(page, '開く').click()
      await expect.poll(() => opened(app)).toEqual([join(folder, '材料の一覧.xlsx')])
      await page.screenshot({ path: 'test-results/open-file.png' })

      await page.getByRole('option', { name: '抵抗の計算.exe' }).click()
      await button(page, '開く').click()
      await expect(side.getByRole('alert')).toContainText('動き出す種類です（.exe）')
      await expect(button(page, 'やめる')).toBeFocused()
      await page.screenshot({ path: 'test-results/open-confirm.png' })
      await button(page, 'やめる').click()
      await expect(button(page, '開く')).toBeVisible()
      expect(await opened(app)).toHaveLength(1)
      await button(page, '開く').click()
      await button(page, '動かす').click()
      await expect.poll(() => opened(app)).toEqual([join(folder, '材料の一覧.xlsx'), join(folder, '抵抗の計算.exe')])

      // 確認の途中で別のファイルを選んだら、確認は残さない
      await button(page, '開く').click()
      await expect(button(page, '動かす')).toBeVisible()
      await page.getByRole('option', { name: '活動の予定.docx' }).click()
      await expect(button(page, '動かす')).toHaveCount(0)
      await rm(join(folder, '活動の予定.docx'))
      await button(page, '開く').click()
      await expect(side.getByRole('alert')).toHaveText('見つかりません。名前が変わったか、消された可能性があります。')
      await page.screenshot({ path: 'test-results/open-missing.png' })
      expect(await opened(app)).toHaveLength(2)
    })
  }))

test('T1-20 T1-21 T1-28 T1-29 URLを登録し、開き、外す', () =>
  withUserData(async (userData) => {
    await writeFile(join(folder, '配布資料.txt'), '見本')
    const rows = (page: Page) => page.getByRole('list', { name: '登録したURL' }).getByRole('listitem')
    await withApp(userData, async (app) => {
      const page = await app.firstWindow()
      await fakeShell(app)
      await answer(app, folder)
      await button(page, 'フォルダを選ぶ').click()
      await page.getByRole('option', { name: '配布資料.txt' }).click()

      await button(page, '登録したURL').click()
      await expect(page.getByText('登録したURLはありません')).toBeVisible()
      await expect(page.getByRole('listbox')).toBeHidden()
      await page.screenshot({ path: 'test-results/url-first.png' })
      const url = page.getByRole('textbox', { name: 'URL', exact: true })
      const name = page.getByRole('textbox', { name: /^名前/ })
      const add = async (u: string, n: string) => {
        await url.fill(u)
        await name.fill(n)
        await button(page, '登録する').click()
      }
      await add('https://example.com/parts', '部品のお店')
      await expect(rows(page)).toHaveCount(1)
      await expect(url).toHaveValue('')
      await add('https://example.com/led/how-to', 'LEDのつなぎ方')
      await expect(rows(page)).toHaveCount(2)
      await page.screenshot({ path: 'test-results/url-list.png' })

      await add('ftp://example.com/file', '古い置き場')
      await expect(page.getByRole('alert')).toContainText('https:// か http:// で始まる')
      await expect(url).toHaveValue('ftp://example.com/file')
      await page.screenshot({ path: 'test-results/url-invalid.png' })
      await add('https://example.com/parts', '同じお店')
      await expect(page.getByRole('alert')).toHaveText('このURLは、もう登録してあります。')
      await expect(rows(page)).toHaveCount(2)

      await rows(page).nth(1).getByRole('button', { name: 'ブラウザで開く' }).click()
      await expect.poll(() => opened(app)).toEqual(['https://example.com/led/how-to'])

      await rows(page).nth(0).getByRole('button', { name: '外す' }).dblclick()
      await expect(rows(page)).toHaveCount(2)
      await expect(page.getByText('一覧から外しますか？')).toHaveCount(0)
      await rows(page).nth(0).getByRole('button', { name: '外す' }).click()
      await expect(page.getByText('一覧から外しますか？')).toBeVisible()
      await page.screenshot({ path: 'test-results/url-remove.png' })
      await button(page, 'やめる').click()
      await expect(rows(page)).toHaveCount(2)
      await rows(page).nth(0).getByRole('button', { name: '外す' }).click()
      await rows(page).nth(0).getByRole('button', { name: '外す' }).click()
      await expect(rows(page)).toHaveText([/LEDのつなぎ方/])

      // 戻ると、選んでいたファイルがそのまま残っている
      await button(page, 'ファイル一覧').click()
      await expect(page.getByRole('option', { selected: true })).toContainText('配布資料.txt')
    })
    await withApp(userData, async (app) => {
      const page = await app.firstWindow()
      await button(page, '登録したURL').click()
      await expect(rows(page)).toHaveText([/LEDのつなぎ方/])
    })
  }))
