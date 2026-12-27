import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { openStore } from '../src/main/store'
import { createUrls } from '../src/main/urls'

let folder: string
let opened: string[]
beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), 'workdesk-urls-'))
  opened = []
})
afterEach(() => rm(folder, { recursive: true, force: true }))

const start = async () => {
  const { store } = await openStore(folder)
  const urls = createUrls(store, (url) => {
    opened.push(url)
    return Promise.resolve()
  })
  return { store, urls }
}

describe('F1-08 URLを登録する', () => {
  it('登録したものは、開き直しても残る。名前が空ならURLを名前にする', async () => {
    const { urls } = await start()
    expect(await urls.add('  https://example.com/parts ', ' 部品のお店 ')).toBe('added')
    expect(await urls.add('http://example.org/a?b=1#c', '  ')).toBe('added')
    const list = (await start()).urls.list()
    expect(list.map(({ name, url }) => [name, url])).toEqual([
      ['部品のお店', 'https://example.com/parts'],
      ['http://example.org/a?b=1#c', 'http://example.org/a?b=1#c']
    ])
  })

  it.each(['', '部品', 'example.com', 'ftp://example.com/a', 'file:///C:/見本.txt', 'javascript:alert(1)', 'https://', 'mailto:a@example.com'])(
    'T1-21 「%s」は登録できない',
    async (url) => {
      const { urls } = await start()
      expect(await urls.add(url, '名前')).toBe('invalid')
      expect(urls.list()).toEqual([])
    }
  )

  it('T1-29 同じURLは2つにならない。続けて2回押したときも同じ', async () => {
    const { urls } = await start()
    const results = await Promise.all([urls.add('https://example.com', 'A'), urls.add('https://EXAMPLE.com/', 'B')])
    expect(results).toEqual(['added', 'duplicate'])
    expect(urls.list()).toHaveLength(1)
  })

  it('T1-28 外すと、その1つだけが消える', async () => {
    const { urls } = await start()
    for (const name of ['1', '2', '3']) await urls.add(`https://example.com/${name}`, name)
    expect(await urls.remove(urls.list()[1]!.id)).toBe(true)
    expect((await start()).urls.list().map(({ name }) => name)).toEqual(['1', '3'])
  })

  it('外す操作は、URL以外の登録には効かない', async () => {
    const { store, urls } = await start()
    await urls.add('https://example.com', 'A')
    await store.update((data) => ({ ...data, items: data.items.map((item) => ({ ...item, kind: 'file' as const })) }))
    expect(urls.list()).toEqual([])
    await urls.remove(store.data.items[0]!.id)
    expect(store.data.items).toHaveLength(1)
  })

  it('登録したURLだけをブラウザに渡す', async () => {
    const { store, urls } = await start()
    await urls.add('https://example.com/parts', '')
    const [entry] = urls.list()
    expect(await urls.open(entry!.id)).toBe(true)
    expect(await urls.open('ない')).toBe(false)
    // 保存データを外から書き換えられても、https と http 以外は渡さない
    await store.update((data) => ({ ...data, items: data.items.map((item) => ({ ...item, location: 'file:///C:/見本.exe' })) }))
    expect(await urls.open(entry!.id)).toBe(false)
    expect(opened).toEqual(['https://example.com/parts'])
  })

  it('保存できないときは、登録も外すことも失敗と分かる', async () => {
    await writeFile(join(folder, 'workdesk.json'), JSON.stringify({ version: 999 }))
    const { urls } = await start()
    expect(await urls.add('https://example.com', '')).toBe('failed')
    expect(await urls.remove('a')).toBe(false)
  })
})
