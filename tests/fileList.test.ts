import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createFileList } from '../src/main/fileList'
import { openStore } from '../src/main/store'
import { applyEvent, dateText, firstView, moveTo, place, rowsInView, sizeText } from '../src/parts/files/view'
import type { FileEntry, ListEvent } from '../src/shared/files'

describe('main側：一覧を開く', () => {
  let dir: string
  let folder: string
  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'workdesk-list-'))
    folder = join(dir, '電子工作クラブ')
    await mkdir(folder)
    await writeFile(join(folder, 'a.txt'), '')
  })
  afterEach(() => rm(dir, { recursive: true, force: true }))

  async function start() {
    const { store } = await openStore(join(dir, 'data'))
    const events: ListEvent[] = []
    return { store, events, list: createFileList(store, (event) => events.push(event)) }
  }
  const types = (events: ListEvent[]) => events.map((event) => event.type)

  it('選んだフォルダを、始まり、ファイル、終わりの順に知らせる', async () => {
    const { list, events } = await start()
    await list.open(folder)
    expect(types(events)).toEqual(['start', 'files', 'end'])
    expect(events[0]).toEqual({ type: 'start', folder })
    expect(events[2]).toEqual({ type: 'end', result: { state: 'done', count: 1, skipped: [] } })
  })

  it('T1-17 次に開いたとき、前回のフォルダを出す', async () => {
    const first = await start()
    expect(first.list.last()).toBeNull()
    await first.list.open(folder)
    expect((await start()).list.last()).toBe(folder)
  })

  it('途中で別のフォルダを選ぶと、前の分は混ざらない', async () => {
    const other = join(dir, '別')
    await mkdir(other)
    const { list, events } = await start()
    await Promise.all([list.open(folder), list.open(other)])
    expect(types(events)).toEqual(['start', 'start', 'end'])
    expect(events[1]).toEqual({ type: 'start', folder: other })
    expect(list.last()).toBe(other)
  })

  it('中身を見てよいのは、今の一覧に出したファイルだけ', async () => {
    const other = join(dir, '別')
    await mkdir(other)
    const { list } = await start()
    await list.open(folder)
    expect([list.has(join(folder, 'a.txt')), list.has(join(dir, 'data', 'workdesk.json'))]).toEqual([true, false])
    await list.open(other)
    expect(list.has(join(folder, 'a.txt'))).toBe(false)
  })

  it('T1-18 前回のフォルダがなければ、見つからないと知らせて終わる', async () => {
    const { list, events } = await start()
    await list.open(join(dir, 'ない'))
    expect(events.at(-1)).toEqual({ type: 'end', result: { state: 'missing' } })
  })

  it('保存できなくても、一覧は出す', async () => {
    const { events, store } = await start()
    store.update = () => Promise.reject(new Error('書き込みを止めています'))
    await createFileList(store, (event) => events.push(event)).open(folder)
    expect(types(events)).toEqual(['start', 'files', 'end'])
  })
})

describe('画面側：知らせを一覧にまとめる', () => {
  const file = (name: string): FileEntry => ({ path: `/見本/${name}`, name, folder: '', size: 1, modifiedAt: 0 })
  const run = (...events: ListEvent[]) => events.reduce(applyEvent, firstView)

  it('届いた順に足し、終わると件数が決まる', () => {
    const reading = run({ type: 'start', folder: '/見本' }, { type: 'files', files: [file('a')] }, { type: 'files', files: [file('b')] })
    expect([reading.state, reading.files.map((f) => f.name)]).toEqual(['reading', ['a', 'b']])
    const done = applyEvent(reading, { type: 'end', result: { state: 'done', count: 2, skipped: ['/見本/x'] } })
    expect([done.state, done.files.length, done.skipped]).toEqual(['done', 2, ['/見本/x']])
  })

  it('別のフォルダを開くと、前の一覧は消える', () => {
    const view = run({ type: 'start', folder: '/見本' }, { type: 'files', files: [file('a')] }, { type: 'start', folder: '/別' })
    expect([view.folder, view.files]).toEqual(['/別', []])
  })
})

describe('画面側：文字と行', () => {
  it.each([[0, '0 B'], [98, '98 B'], [4096, '4 KB'], [839680, '820 KB'], [1258291, '1.2 MB'], [3 * 1024 ** 3, '3.0 GB'], [1024 ** 2 - 1, '1.0 MB']])(
    '大きさ %i は %s',
    (size, text) => expect(sizeText(size)).toBe(text)
  )

  it('更新日は、年/月/日で出す', () => expect(dateText(new Date(2026, 0, 5, 23, 59).getTime())).toBe('2026/01/05'))

  it.each([
    ['C:\\見本\\電子工作クラブ', '写真', '電子工作クラブ\\写真'],
    ['/見本/電子工作クラブ', '', '電子工作クラブ'],
    ['D:\\', '', 'D:'],
    ['D:\\', '写真', 'D:\\写真'],
    ['/', '写真', '/写真']
  ])('場所 %s と %j は %s', (root, folder, text) => expect(place(root, folder)).toBe(text))

  it('見えている行の前後だけを描く', () => {
    expect(rowsInView(0, 500, 50, 10_000)).toEqual({ from: 0, to: 15 })
    expect(rowsInView(5000, 500, 50, 10_000)).toEqual({ from: 95, to: 115 })
    expect(rowsInView(0, 500, 50, 3)).toEqual({ from: 0, to: 3 })
  })

  it('キーで選ぶ行は、端を越えない', () => {
    expect(moveTo('ArrowDown', null, 3, 10)).toBe(0)
    expect(moveTo('ArrowDown', 2, 3, 10)).toBe(2)
    expect(moveTo('ArrowUp', 0, 3, 10)).toBe(0)
    expect(moveTo('End', 0, 3, 10)).toBe(2)
    expect(moveTo('PageDown', 5, 100, 10)).toBe(15)
    expect(moveTo('a', 1, 3, 10)).toBeUndefined()
    expect(moveTo('ArrowDown', null, 0, 10)).toBeUndefined()
  })
})
