import { expect, test } from '@playwright/test'
import { chmod, mkdir, mkdtemp, readdir, rename, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { answer, withApp, withUserData } from './launch'

let base: string
let folder: string
test.beforeEach(async () => {
  base = await mkdtemp(join(tmpdir(), 'workdesk-files-'))
  folder = join(base, '電子工作クラブ')
  await mkdir(join(folder, '写真'), { recursive: true })
})
test.afterEach(() => rm(base, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }))

test('T1-01 T1-03 T1-17 T1-22 選んだフォルダの一覧が出て、次も同じフォルダで始まる', () =>
  withUserData(async (userData) => {
    await writeFile(join(folder, '配布資料の下書き.txt'), 'a'.repeat(4096))
    await writeFile(join(folder, '材料の一覧.xlsx'), '')
    await writeFile(join(folder, '写真', '回路図 01.png'), '')
    const look = async () =>
      Promise.all((await readdir(folder, { recursive: true })).sort().map(async (name) => [name, (await stat(join(folder, name))).mtimeMs]))
    const before = await look()

    await withApp(userData, async (app) => {
      const page = await app.firstWindow()
      await expect(page.getByText('見たいフォルダを選んでください')).toBeVisible()
      await page.screenshot({ path: 'test-results/files-first.png' })

      await answer(app, folder)
      await page.getByRole('button', { name: 'フォルダを選ぶ' }).click()
      await expect(page.getByRole('option')).toHaveCount(3)
      await expect(page.getByRole('option', { name: /配布資料の下書き.txt.*4 KB/ })).toBeVisible()
      await expect(page.getByRole('option', { name: /回路図 01.png.*電子工作クラブ.写真/ })).toBeVisible()
      await expect(page.getByText('3 件', { exact: true })).toBeVisible()

      await page.getByRole('option', { name: /材料の一覧/ }).click()
      await expect(page.getByRole('option', { selected: true })).toContainText('材料の一覧.xlsx')
      await page.screenshot({ path: 'test-results/files-list.png' })

      await answer(app, null)
      await page.getByRole('button', { name: 'フォルダを選ぶ' }).click()
      await expect(page.getByRole('option')).toHaveCount(3)
    })

    await withApp(userData, async (app) => {
      const page = await app.firstWindow()
      await expect(page.getByRole('option')).toHaveCount(3)
      await writeFile(join(base, '外.txt'), '')
      await rename(join(base, '外.txt'), join(folder, '足した.txt'))
      await page.getByRole('button', { name: '読み直す' }).click()
      await expect(page.getByRole('option')).toHaveCount(4)
    })

    await rm(join(folder, '足した.txt'))
    expect((await look()).map(([name]) => name)).toEqual(before.map(([name]) => name))
    expect((await look()).filter(([name]) => String(name).includes('.'))).toEqual(before.filter(([name]) => String(name).includes('.')))
  }))

test('フォルダを選んですぐ閉じても、次に開いたときに覚えている', () =>
  withUserData(async (userData) => {
    await withApp(userData, async (app) => {
      // 保存に時間がかかるパソコンの代わりに、ファイルを開く処理を遅らせる
      await app.evaluate(() => {
        const files = process.getBuiltinModule('node:fs/promises')
        const open = files.open
        files.open = async (...args) => {
          await new Promise((resolve) => setTimeout(resolve, 500))
          return open(...args)
        }
        process.getBuiltinModule('node:module').syncBuiltinESMExports()
      })
      const page = await app.firstWindow()
      await answer(app, folder)
      await page.getByRole('button', { name: 'フォルダを選ぶ' }).click()
      await expect(page.getByText('ファイルがありません')).toBeVisible()
    })
    await withApp(userData, async (app) => {
      const page = await app.firstWindow()
      await expect(page.getByText('ファイルがありません')).toBeVisible()
    })
  }))

test('T1-02 T1-18 空のフォルダと、なくなったフォルダを知らせる', () =>
  withUserData(async (userData) => {
    await withApp(userData, async (app) => {
      const page = await app.firstWindow()
      await answer(app, folder)
      await page.getByRole('button', { name: 'フォルダを選ぶ' }).click()
      await expect(page.getByText('ファイルがありません')).toBeVisible()
    })

    await rename(folder, join(base, '別の名前'))
    await withApp(userData, async (app) => {
      const page = await app.firstWindow()
      await expect(page.getByText('前回のフォルダが見つかりません')).toBeVisible()
      await page.screenshot({ path: 'test-results/files-missing.png' })
      await answer(app, join(base, '別の名前'))
      await page.getByRole('main').getByRole('button', { name: 'フォルダを選ぶ' }).click()
      await expect(page.getByText('ファイルがありません')).toBeVisible()
    })
  }))

test('T1-04 読めないフォルダがあれば知らせ、残りは出す', async () => {
  test.skip(process.platform === 'win32', 'Windowsでは、この方法で読めないフォルダを作れない。読む処理は tests/scan.test.ts で確かめる')
  await writeFile(join(folder, 'a.txt'), '')
  await chmod(join(folder, '写真'), 0)
  try {
    await withUserData((userData) =>
      withApp(userData, async (app) => {
        const page = await app.firstWindow()
        await answer(app, folder)
        await page.getByRole('button', { name: 'フォルダを選ぶ' }).click()
        await expect(page.getByRole('option')).toHaveCount(1)
        const skipped = page.getByText('読めなかった場所が 1 か所あります')
        await expect(skipped).toBeVisible()
        await skipped.click()
        await expect(page.getByText(join(folder, '写真'), { exact: true })).toBeVisible()
        await page.screenshot({ path: 'test-results/files-skipped.png' })
      })
    )
  } finally {
    await chmod(join(folder, '写真'), 0o755)
  }
})

test('T1-06 1,000個でも1秒以内に出始め、最後まで動かせる', () =>
  withUserData(async (userData) => {
    await Promise.all(Array.from({ length: 1000 }, (_, i) => writeFile(join(folder, '写真', `回路図 ${i}.png`), '')))
    await withApp(userData, async (app) => {
      const page = await app.firstWindow()
      await answer(app, folder)
      await expect(page.getByRole('button', { name: 'フォルダを選ぶ' })).toBeVisible()
      // 画面の中で測り、テストの道具の待ち時間を含めない
      const first = await page.evaluate(
        () =>
          new Promise<number>((resolve) => {
            const start = performance.now()
            new MutationObserver((_, observer) => {
              if (!document.querySelector('[role=option]')) return
              observer.disconnect()
              resolve(performance.now() - start)
            }).observe(document.body, { childList: true, subtree: true })
            for (const button of document.querySelectorAll('button')) if (button.textContent === 'フォルダを選ぶ') button.click()
          })
      )
      console.log(`最初の表示まで ${Math.round(first)} ミリ秒`)
      expect(first).toBeLessThan(1000)

      await expect(page.getByText('1,000 件', { exact: true })).toBeVisible()
      // 件数の行が、長い一覧に押されて縮んだり重なったりしない
      const layout = await page.evaluate(() => {
        const count = document.querySelector('.count')!
        return { gap: document.querySelector('.table')!.getBoundingClientRect().top - count.getBoundingClientRect().bottom, hidden: count.scrollHeight - count.clientHeight }
      })
      expect(layout.gap).toBeGreaterThanOrEqual(8)
      expect(layout.hidden).toBeLessThanOrEqual(1)
      expect(await page.getByRole('option').count()).toBeLessThan(60) // 見えている分だけを描く
      await page.getByRole('option').first().click()
      await page.keyboard.press('End')
      await expect(page.getByRole('option', { selected: true })).toBeInViewport({ ratio: 0.95 }) // 1ピクセル未満の丸めは許す
      await expect(page.getByRole('option', { selected: true })).toHaveAttribute('aria-posinset', '1000')
      await page.keyboard.press('ArrowUp')
      await expect(page.getByRole('option', { selected: true })).toHaveAttribute('aria-posinset', '999')
      await page.screenshot({ path: 'test-results/files-many.png' })
    })
  }))
