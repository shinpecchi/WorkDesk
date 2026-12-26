import { expect, test, type Page } from '@playwright/test'
import { mkdir, mkdtemp, rm, utimes, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { answer, withApp, withUserData } from './launch'

let folder: string
test.beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), 'workdesk-search-'))
})
test.afterEach(() => rm(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }))

async function put(name: string, size: number, day: number, inside = '') {
  await mkdir(join(folder, inside), { recursive: true })
  await writeFile(join(folder, inside, name), 'a'.repeat(size))
  const time = new Date(2026, 11, day)
  await utimes(join(folder, inside, name), time, time)
}
const names = (page: Page) => page.getByRole('option').locator('b').allTextContents()
const box = (page: Page) => page.getByRole('searchbox', { name: '名前で探す' })
const side = (page: Page) => page.getByRole('complementary')

test('T1-07 T1-08 T1-09 名前で探し、見出しで並べ替える', () =>
  withUserData(async (userData) => {
    await put('前回の資料.pdf', 3000, 10, '配布資料')
    await put('配布資料の下書き.txt', 40, 26)
    await put('回路図 2.png', 9000, 20, '写真')
    await put('回路図 10.png', 8000, 21, '写真')
    await put('q.txt', 10, 5)
    await withApp(userData, async (app) => {
      const page = await app.firstWindow()
      await answer(app, folder)
      await page.getByRole('button', { name: 'フォルダを選ぶ' }).click()

      const byDate = ['配布資料の下書き.txt', '回路図 10.png', '回路図 2.png', '前回の資料.pdf', 'q.txt']
      await expect.poll(() => names(page)).toEqual(byDate)
      await page.screenshot({ path: 'test-results/search-first.png' })
      const head = (name: string) => page.getByRole('button', { name: `${name}で並べ替える` })
      await head('更新日').click()
      expect(await names(page)).toEqual([...byDate].reverse())
      await head('名前').click()
      expect((await names(page)).filter((name) => name.startsWith('回路図'))).toEqual(['回路図 2.png', '回路図 10.png'])
      await head('大きさ').click()
      expect((await names(page))[0]).toBe('回路図 2.png')

      // 並べ替えても、選んだファイルは変わらない
      await page.getByRole('option', { name: '前回の資料.pdf' }).click()
      await head('更新日').click()
      await expect(page.getByRole('option', { selected: true })).toContainText('前回の資料.pdf')
      await expect(side(page).getByRole('heading')).toHaveText('前回の資料.pdf')

      await box(page).fill('資料')
      await expect.poll(() => names(page)).toEqual(['配布資料の下書き.txt', '前回の資料.pdf'])
      await expect(page.getByRole('status')).toHaveText('2 件（全 5 件の中から）')
      await page.screenshot({ path: 'test-results/search-found.png' })

      // 検索欄から下キーで一覧へ移れる
      await box(page).press('ArrowDown')
      await expect(page.getByRole('option', { selected: true })).toContainText('配布資料の下書き.txt')
      await expect(page.getByRole('listbox')).toBeFocused()

      await box(page).fill('ない言葉')
      await expect(page.getByText('見つかりませんでした')).toBeVisible()
      await expect(side(page)).toHaveCount(0)
      await page.screenshot({ path: 'test-results/search-none.png' })

      // 1回目のEscは検索をやめるだけ。選んだファイルの中身がまた出る
      await box(page).press('Escape')
      await expect(box(page)).toHaveValue('')
      await expect(page.getByRole('option')).toHaveCount(5)
      await expect(side(page)).toHaveCount(1)
      await box(page).press('Escape')
      await expect(side(page)).toHaveCount(0)

      // 読み直しても、探している言葉は残る
      await box(page).fill('回路')
      await page.getByRole('button', { name: '読み直す' }).click()
      await expect.poll(() => names(page)).toEqual(['回路図 10.png', '回路図 2.png'])
    })
  }))
