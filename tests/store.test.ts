import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { diskIo, openStore, type StoreIo } from '../src/main/store'
import { currentVersion, emptyData, type WorkdeskData } from '../src/shared/data'

let dir: string
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'workdesk-store-'))
})
afterEach(() => rm(dir, { recursive: true, force: true }))

const main = () => join(dir, 'workdesk.json')
const previous = () => join(dir, 'workdesk.previous.json')
const read = async (path: string) => JSON.parse(await readFile(path, 'utf8')) as WorkdeskData
const named = (name: string) => (data: WorkdeskData): WorkdeskData => ({
  ...data,
  activities: [{ id: 'a1', name, lastUsedAt: '2026-12-26T09:00:00.000Z', ended: false }]
})
const nameOf = (data: WorkdeskData) => data.activities[0]?.name
const asides = async () => (await readdir(dir)).filter((name) => name.includes('.broken-'))

async function saveTwice() {
  const { store } = await openStore(dir)
  await store.update(named('1回目'))
  await store.update(named('2回目'))
}

describe('ふだんの保存', () => {
  it('初めての起動では空で始まり、何も書かない', async () => {
    const { store, notice } = await openStore(dir)
    expect([notice, store.data]).toEqual(['none', emptyData()])
    expect(await readdir(dir)).toEqual([])
  })

  it('保存先のフォルダがなくても、保存すると作られる', async () => {
    const inner = join(dir, '日本語 の場所', 'data')
    const { store } = await openStore(inner)
    await store.update(named('クラブ'))
    expect(nameOf((await openStore(inner)).store.data)).toBe('クラブ')
  })

  it('保存すると、1つ前の版が残る', async () => {
    await saveTwice()
    expect(nameOf(await read(main()))).toBe('2回目')
    expect(nameOf(await read(previous()))).toBe('1回目')
  })

  it('続けて頼まれても、順番どおりに全部保存する', async () => {
    const { store } = await openStore(dir)
    await Promise.all(
      Array.from({ length: 20 }, (_, i) =>
        store.update((d) => ({ ...d, projects: [...d.projects, { id: `p${i}`, activityId: 'a', name: '', goal: '', nextStep: '', ended: false }] }))
      )
    )
    expect((await read(main())).projects.map((p) => p.id)).toEqual(Array.from({ length: 20 }, (_, i) => `p${i}`))
  })

  it('頼んだ保存が全部終わるまで待てる。途中で失敗しても待ち続けない', async () => {
    const { store } = await openStore(dir)
    void store.update(named('1回目'))
    store.update((d) => ({ ...d, items: undefined }) as never).catch(() => undefined)
    void store.update(named('最後'))
    await store.settled()
    expect(nameOf(await read(main()))).toBe('最後')
  })

  it('形の違うデータは保存せず、その後の保存はできる', async () => {
    const { store } = await openStore(dir)
    await store.update(named('正しい'))
    await expect(store.update((d) => ({ ...d, items: undefined }) as never)).rejects.toThrow()
    expect(nameOf(store.data)).toBe('正しい')
    await store.update(named('次'))
    expect(nameOf(await read(main()))).toBe('次')
  })
})

it('T1-17 前回のフォルダを、開き直しても覚えている', async () => {
  const { store } = await openStore(dir)
  await store.update((data) => ({ ...data, lastFolder: '/見本/電子工作クラブ' }))
  expect((await openStore(dir)).store.data.lastFolder).toBe('/見本/電子工作クラブ')
})

describe('S-07 壊れた状態で起動する', () => {
  it.each([
    ['途中で切れている', '{"version":1,"activ'],
    ['空', ''],
    ['0で埋まっている', '\0'.repeat(200)],
    ['形が違う', '{"version":1}']
  ])('%s: 1つ前の版で起動して知らせ、壊れたファイルも残す', async (_, text) => {
    await saveTwice()
    await writeFile(main(), text)
    const { store, notice } = await openStore(dir)
    expect([notice, nameOf(store.data)]).toEqual(['recovered', '1回目'])
    const [aside] = await asides()
    expect(await readFile(join(dir, aside!), 'utf8')).toBe(text)
    // 直したので、次の起動では知らせない。1つ前の版も無事
    expect((await openStore(dir)).notice).toBe('none')
    expect(nameOf(await read(previous()))).toBe('1回目')
  })

  it('文字として読めないファイルも、壊れているとみなす', async () => {
    await saveTwice()
    const bytes = await readFile(main())
    bytes[bytes.indexOf(Buffer.from('2回目'))] = 0xff
    await writeFile(main(), bytes)
    expect((await openStore(dir)).notice).toBe('recovered')
  })

  it('本体がなくなっていたら、1つ前の版で起動する', async () => {
    await saveTwice()
    await rm(main())
    const { store, notice } = await openStore(dir)
    expect([notice, nameOf(store.data)]).toEqual(['recovered', '1回目'])
  })

  it('両方壊れていたら、どちらも残したまま空で始めて知らせる', async () => {
    await saveTwice()
    await writeFile(main(), 'x')
    await writeFile(previous(), 'y')
    const { store, notice } = await openStore(dir)
    expect([notice, store.data]).toEqual(['broken', emptyData()])
    expect(await asides()).toHaveLength(2)
  })

  it('動いている間に本体が壊れても、無事な1つ前の版を上書きしない', async () => {
    const { store } = await openStore(dir)
    await store.update(named('1回目'))
    await store.update(named('2回目'))
    await writeFile(main(), 'x')
    await store.update(named('3回目'))
    expect(nameOf(await read(main()))).toBe('3回目')
    expect(nameOf(await read(previous()))).toBe('1回目')
  })
})

describe('触ってはいけない状態では、書き込まない', () => {
  it('新しいアプリで作ったデータは、変えずに知らせる', async () => {
    const text = JSON.stringify({ version: currentVersion + 1, something: 'new' })
    await writeFile(main(), text)
    const { store, notice } = await openStore(dir)
    expect(notice).toBe('tooNew')
    await expect(store.update(named('x'))).rejects.toThrow()
    expect(await readFile(main(), 'utf8')).toBe(text)
    expect(await readdir(dir)).toEqual(['workdesk.json'])
  })

  it('読めないときは、壊れているとは決めつけない', async () => {
    await mkdir(main()) // ファイルのはずの場所がフォルダなので、読むとエラーになる
    const { store, notice } = await openStore(dir)
    expect(notice).toBe('unreadable')
    await expect(store.update(named('x'))).rejects.toThrow()
    expect(await readdir(dir)).toEqual(['workdesk.json'])
  })
})

describe('保存の途中で止まる', () => {
  /** n番目の書き込みの操作で止まる。書く操作は、半分だけ書いて止まる */
  function stopAt(n: number): StoreIo {
    let count = 0
    const stop = () => count++ >= n
    return {
      ...diskIo,
      write: async (path, text) => {
        if (stop()) {
          await writeFile(path, text.slice(0, text.length / 2))
          throw new Error('止まった')
        }
        await diskIo.write(path, text)
      },
      replace: async (from, to) => {
        if (stop()) throw new Error('止まった')
        await diskIo.replace(from, to)
      }
    }
  }

  it('どこで止まっても、前の内容か新しい内容のどちらかが残る', async () => {
    let finished = false
    let stops = 0
    for (let n = 0; !finished; n++) {
      await rm(dir, { recursive: true, force: true })
      await saveTwice()
      const { store } = await openStore(dir, stopAt(n))
      finished = await store.update(named('3回目')).then(() => true, () => false)
      if (!finished) stops++

      const again = await openStore(dir)
      expect(again.notice).toBe('none')
      expect(nameOf(again.store.data)).toBe(finished ? '3回目' : '2回目')
      expect(['1回目', '2回目']).toContain(nameOf(await read(previous())))
      // 途中のファイルが残っていても、次の保存はできる
      await again.store.update(named('4回目'))
      expect(nameOf(await read(main()))).toBe('4回目')
    }
    expect(stops).toBeGreaterThanOrEqual(3)
  })

  it('保存に失敗したら、覚えている内容も前のまま', async () => {
    await saveTwice()
    const { store } = await openStore(dir, stopAt(0))
    await expect(store.update(named('3回目'))).rejects.toThrow('止まった')
    expect(nameOf(store.data)).toBe('2回目')
  })
})
