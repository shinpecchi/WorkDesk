import { mkdir, mkdtemp, readdir, readFile, rm, stat, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { diskScanIo, scanFolder, type ScanIo } from '../src/main/scan'
import type { FileEntry } from '../src/shared/files'

let root: string
beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'workdesk-scan-'))
})
afterEach(() => rm(root, { recursive: true, force: true }))

const put = async (...parts: string[]) => {
  await mkdir(join(root, ...parts.slice(0, -1)), { recursive: true })
  await writeFile(join(root, ...parts), 'abc')
}

async function scan(io?: ScanIo, signal?: AbortSignal, onBatch?: (files: FileEntry[]) => void) {
  const batches: FileEntry[][] = []
  const result = await scanFolder(root, {
    io,
    signal,
    onBatch: (files) => {
      batches.push(files)
      onBatch?.(files)
    }
  })
  const files = batches.flat()
  return { result, batches, files, names: files.map((file) => file.name).sort() }
}

const failWith = (code: string) => Object.assign(new Error(code), { code })

describe('フォルダの中を一覧にする', () => {
  it('T1-01 3個入ったフォルダは、3個とも出る', async () => {
    for (const name of ['a.txt', 'b.png', 'c.pdf']) await put(name)
    const { result, files, names } = await scan()
    expect(names).toEqual(['a.txt', 'b.png', 'c.pdf'])
    expect(result).toEqual({ state: 'done', count: 3, skipped: [] })
    const info = await stat(join(root, 'a.txt'))
    expect(files.find((file) => file.name === 'a.txt')).toEqual({
      path: join(root, 'a.txt'), name: 'a.txt', folder: '', size: 3, modifiedAt: info.mtimeMs
    })
  })

  it('中のフォルダのファイルも出し、どこにあるか分かる', async () => {
    await put('写真', '予備', '回路図.png')
    const { files } = await scan()
    expect(files.map((file) => [file.name, file.folder])).toEqual([['回路図.png', join('写真', '予備')]])
  })

  it('T1-02 空のフォルダは0件で終わる', async () => {
    expect(await scan()).toMatchObject({ result: { state: 'done', count: 0, skipped: [] }, batches: [] })
  })

  it('T1-05 日本語、空白、長い名前も正しく出る', async () => {
    const names = ['配布 資料（下書き）.txt', `${'長'.repeat(70)}.txt`, 'テスト が ば.txt'].sort()
    for (const name of names) await put('日本語 の場所', name)
    expect((await scan()).names).toEqual(names)
  })

  it('リンクのフォルダには入らず、同じ場所を回り続けない', async () => {
    await put('中', 'a.txt')
    await symlink(root, join(root, '中', '輪'), 'junction')
    const { result, names } = await scan()
    expect([result.state, names]).toEqual(['done', ['a.txt']])
  })
})

describe('T1-04 読めないものが混ざる', () => {
  it('読めないフォルダだけ飛ばして知らせ、残りは出す', async () => {
    await put('見られない', '秘密.txt')
    await put('見られる', 'a.txt')
    const io: ScanIo = {
      ...diskScanIo,
      list: (path) => (path === join(root, '見られない') ? Promise.reject(failWith('EPERM')) : diskScanIo.list(path))
    }
    const { result, names } = await scan(io)
    expect(names).toEqual(['a.txt'])
    expect(result).toEqual({ state: 'done', count: 1, skipped: [join(root, '見られない')] })
  })

  it('情報を読めないファイルは知らせ、途中で消えたファイルは黙って飛ばす', async () => {
    for (const name of ['a.txt', '使用中.txt', '消えた.txt']) await put(name)
    const io: ScanIo = {
      ...diskScanIo,
      info: (path) => {
        if (path.endsWith('使用中.txt')) return Promise.reject(failWith('EBUSY'))
        if (path.endsWith('消えた.txt')) return Promise.reject(failWith('ENOENT'))
        return diskScanIo.info(path)
      }
    }
    const { result, names } = await scan(io)
    expect(names).toEqual(['a.txt'])
    expect(result).toEqual({ state: 'done', count: 1, skipped: [join(root, '使用中.txt')] })
  })

  it('選んだフォルダがなくなっていたら missing、読めなければ unreadable になる', async () => {
    const onBatch = () => undefined
    expect(await scanFolder(join(root, 'ない'), { onBatch })).toEqual({ state: 'missing' })
    const io: ScanIo = { ...diskScanIo, list: () => Promise.reject(failWith('EACCES')) }
    expect(await scanFolder(root, { onBatch, io })).toEqual({ state: 'unreadable' })
  })
})

describe('T1-06 たくさんあるとき', () => {
  beforeEach(() => Promise.all(Array.from({ length: 1000 }, (_, i) => writeFile(join(root, `${i}.txt`), ''))))

  it('1秒以内に最初の分が届き、全部で1,000件になる', async () => {
    const start = performance.now()
    let first = Infinity
    const { batches, files } = await scan(undefined, undefined, () => (first = Math.min(first, performance.now() - start)))
    expect(first).toBeLessThan(1000)
    expect(batches.length).toBeGreaterThan(1)
    expect(new Set(files.map((file) => file.path)).size).toBe(1000)
  })

  it('途中でやめると、その後は何も届かない', async () => {
    const stop = new AbortController()
    const { result, batches } = await scan(undefined, stop.signal, () => stop.abort())
    expect(result).toEqual({ state: 'stopped' })
    expect(batches).toHaveLength(1)
  })

  it('時間のかかる場所でも、全部そろう前に届く', async () => {
    let release = () => {}
    const gate = new Promise<void>((resolve) => (release = resolve))
    const io: ScanIo = { ...diskScanIo, info: async (path) => (path.endsWith('999.txt') && (await gate), diskScanIo.info(path)) }
    const { files } = await scan(io, undefined, () => release())
    expect(files).toHaveLength(1000)
  })
})

it('T1-22 一覧を作っても、名前、数、中身、更新日が変わらない', async () => {
  await put('a.txt')
  await put('中', 'b.txt')
  const look = async () => {
    const names = (await readdir(root, { recursive: true })).sort()
    return Promise.all(
      names.map(async (name) => {
        const info = await stat(join(root, name))
        return [name, info.mtimeMs, info.isFile() ? await readFile(join(root, name), 'utf8') : null]
      })
    )
  }
  const before = await look()
  await scan()
  expect(await look()).toEqual(before)
})
