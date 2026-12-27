import { describe, expect, it } from 'vitest'
import { createSorter, findByName, nextSort, sortFiles, type Sort } from '../src/parts/files/arrange'
import type { FileEntry } from '../src/shared/files'

const file = (name: string, size = 0, modifiedAt = 0, folder = ''): FileEntry => ({ path: `/見本/${folder}/${name}`, name, folder, size, modifiedAt })
const names = (files: FileEntry[]) => files.map((f) => f.name)

describe('T1-07 T1-08 名前で探す', () => {
  const files = [file('配布資料.txt'), file('資料 1.PDF'), file('写真.png', 0, 0, '資料')]
  it('名前に含むものだけ、元の順番で出る。フォルダの名前は探さない', () => {
    expect(names(findByName(files, '資料'))).toEqual(['配布資料.txt', '資料 1.PDF'])
  })
  it('当てはまらなければ、1つも出ない', () => expect(findByName(files, 'ない言葉')).toEqual([]))
  it('何も書かなければ、全部出る', () => expect(findByName(files, ' 　')).toBe(files))
  it.each([['pdf'], ['ＰＤＦ'], ['資料　１'], [' 資料 1 ']])('大文字、全角、前後の空白の違いは気にしない: %j', (text) =>
    expect(names(findByName(files, text))).toEqual(['資料 1.PDF'])
  )
  it('Macで付けた「か＋゛」の名前も見つかる', () => expect(findByName([file('か\u3099めん.txt')], 'がめん')).toHaveLength(1))
})

describe('T1-09 並べ替える', () => {
  const files = [file('資料 10.txt', 5, 200), file('資料 2.txt', 900, 300), file('資料 1.txt', 5, 100)]
  const sorted = (by: Sort['by'], reverse = false) => names(sortFiles(files, { by, reverse })).map((name) => name.match(/\d+/)![0])

  it('名前は、数字の大きさも見て並べる', () => {
    expect(sorted('name')).toEqual(['1', '2', '10'])
    expect(sorted('name', true)).toEqual(['10', '2', '1'])
  })
  it('更新日は新しい順、逆にすると古い順', () => {
    expect(sorted('modifiedAt')).toEqual(['2', '10', '1'])
    expect(sorted('modifiedAt', true)).toEqual(['1', '10', '2'])
  })
  it('大きさは大きい順。同じ大きさなら、逆にしても名前の順', () => {
    expect(sorted('size')).toEqual(['2', '1', '10'])
    expect(sorted('size', true)).toEqual(['1', '10', '2'])
  })
  it('元の一覧は変えない', () => expect(names(files)).toEqual(['資料 10.txt', '資料 2.txt', '資料 1.txt']))

  it('読み込みで増えても、別の一覧に替わっても、初めから並べたときと同じになる', () => {
    const many = Array.from({ length: 200 }, (_, i) => file(`資料 ${(i * 37) % 50}.txt`, (i * 7) % 5, (i * 11) % 9, `f${i}`))
    const sort = createSorter()
    for (const [list, by, reverse] of [
      [many.slice(0, 80), 'name', false], [many.slice(0, 150), 'name', false], [many, 'name', true],
      [many, 'size', false], [many, 'modifiedAt', true], [files, 'name', false], [[], 'name', false], [many, 'size', true]
    ] as [FileEntry[], Sort['by'], boolean][]) {
      expect(sort(list, { by, reverse })).toEqual(sortFiles(list, { by, reverse }))
    }
  })

  it('同じ見出しをもう一度押すと逆になり、別の見出しなら初めの向きになる', () => {
    const first = nextSort({ by: 'modifiedAt', reverse: false }, 'modifiedAt')
    expect(first).toEqual({ by: 'modifiedAt', reverse: true })
    expect(nextSort(first, 'modifiedAt')).toEqual({ by: 'modifiedAt', reverse: false })
    expect(nextSort(first, 'name')).toEqual({ by: 'name', reverse: false })
    expect(nextSort(null, 'size')).toEqual({ by: 'size', reverse: false })
  })
})
