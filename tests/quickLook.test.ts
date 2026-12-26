import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createQuickLook, launchQuickLook } from '../src/main/quickLook'
import { openStore } from '../src/main/store'

let dir: string
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'workdesk-quicklook-'))
})
afterEach(() => rm(dir, { recursive: true, force: true }))

const put = async (...parts: string[]) => {
  const path = join(dir, ...parts)
  await mkdir(dirname(path), { recursive: true })
  await writeFile(path, '')
  return path
}

async function start(platform: NodeJS.Platform = 'win32', launch?: () => Promise<void>) {
  const file = await put('一覧', '予定 表.docx')
  const opened: [string, string][] = []
  const { store } = await openStore(join(dir, 'data'))
  const quickLook = createQuickLook(store, (path) => path === file, {
    platform,
    env: { LOCALAPPDATA: join(dir, 'local'), ProgramFiles: join(dir, 'programs') },
    desktop: join(dir, 'desktop'),
    launch: launch ?? (async (exe, path) => void opened.push([exe, path]))
  })
  const used = async () => {
    await quickLook.open(file)
    return opened.at(-1)?.[0]
  }
  return { quickLook, store, file, opened, used }
}

describe('T1-24 QuickLookを探す', () => {
  it('なければ「見つからない」、Windows以外では「使えない」', async () => {
    expect(await (await start()).quickLook.state()).toBe('notFound')
    await put('programs', 'QuickLook', 'QuickLook.exe')
    expect(await (await start()).quickLook.state()).toBe('ready')
    const other = await start('linux')
    expect(await other.quickLook.state()).toBe('unavailable')
    expect(await other.quickLook.open(other.file)).toBe('notFound')
  })

  it('デスクトップの tools にいくつかあれば、新しい版を使う', async () => {
    await put('desktop', 'tools', 'QuickLook-3.7.3', 'QuickLook.exe')
    const newest = await put('desktop', '道具 箱', 'tools', 'QuickLook-3.10.0', 'QuickLook.exe')
    await mkdir(join(dir, 'desktop', 'tools', 'QuickLook-9.0.0')) // 中身がないものは飛ばす
    expect(await (await start()).used()).toBe(newest)
  })

  it('自分で選んだ場所、インストールしたもの、tools の順に使う', async () => {
    await put('desktop', 'tools', 'QuickLook-9.0.0', 'QuickLook.exe')
    const installed = await put('local', 'Programs', 'QuickLook', 'QuickLook.exe')
    const { quickLook, store, used } = await start()
    expect(await used()).toBe(installed)

    const mine = await put('好きな場所', 'QuickLook.exe')
    expect(await quickLook.use(mine)).toBe('ready')
    expect(store.data.quickLookPath).toBe(mine)
    expect(await (await start()).used()).toBe(mine)

    await rm(mine)
    expect(await (await start()).used()).toBe(installed)
  })

  it('QuickLook.exe ではないものは、選んでも使わない', async () => {
    const { quickLook, store } = await start()
    expect(await quickLook.use(await put('別のもの.exe'))).toBe('notFound')
    expect(await quickLook.use(join(dir, 'ない', 'QuickLook.exe'))).toBe('notFound')
    expect(store.data.quickLookPath).toBeNull()
  })
})

describe('T1-25 QuickLookで開く', () => {
  it('一覧にあるファイルの場所を渡し、一覧にないものは断る', async () => {
    const exe = await put('programs', 'QuickLook', 'QuickLook.exe')
    const { quickLook, file, opened } = await start()
    expect(await quickLook.open(file)).toBe('opened')
    expect(await quickLook.open(await put('一覧にない.txt'))).toBe('failed')
    expect(opened).toEqual([[exe, file]])
  })

  it('消えたファイルと、起動の失敗を知らせる', async () => {
    await put('programs', 'QuickLook', 'QuickLook.exe')
    const broken = await start('win32', () => Promise.reject(new Error('起動できない')))
    expect(await broken.quickLook.open(broken.file)).toBe('failed')
    const { quickLook, file } = await start()
    await rm(file)
    expect(await quickLook.open(file)).toBe('missing')
  })

  it('起動できないプログラムでは、固まらずに失敗になる', () =>
    expect(launchQuickLook(join(dir, 'QuickLook.exe'), 'a')).rejects.toThrow())
})
