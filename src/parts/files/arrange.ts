import type { FileEntry } from '../../shared/files'

/** reverse でないときは、名前は小さい順、大きさは大きい順、更新日は新しい順 */
export interface Sort {
  by: 'name' | 'size' | 'modifiedAt'
  reverse: boolean
}

export const nextSort = (now: Sort | null, by: Sort['by']): Sort => ({ by, reverse: now?.by === by && !now.reverse })

/** 「資料 2」を「資料 10」より前にする */
const names = new Intl.Collator('ja', { numeric: true })
const byName = (a: FileEntry, b: FileEntry) => (a.name === b.name ? 0 : names.compare(a.name, b.name)) || names.compare(a.folder, b.folder)

export function sortFiles(files: FileEntry[], { by, reverse }: Sort): FileEntry[] {
  const turn = reverse ? -1 : 1
  if (by === 'name') return [...files].sort((a, b) => turn * byName(a, b))
  return [...files].sort((a, b) => turn * (b[by] - a[by]) || byName(a, b))
}

/**
 * 前に並べた結果を覚えておく並べ替え。日本語の名前の比較は重いので、読み込みで増えた分と、向きの変更を速くする。
 * 並び終わっている部分が多いほど、標準の並べ替えは速く終わる
 */
export function createSorter(): (files: FileEntry[], sort: Sort) => FileEntry[] {
  let source: FileEntry[] = []
  let sorted: FileEntry[] = []
  return (files, sort) => {
    const count = source.length
    const grown = count > 0 && files.length >= count && files[0] === source[0] && files[count - 1] === source[count - 1]
    sorted = sortFiles(grown ? sorted.concat(files.slice(count)) : files, sort)
    source = files
    return sorted
  }
}

/** 大文字と小文字、全角と半角、Macで付けた濁点の違いをなくす */
const plain = (text: string) => text.normalize('NFKC').toLowerCase()
const plainNames = new WeakMap<FileEntry, string>()

export function findByName(files: FileEntry[], text: string): FileEntry[] {
  const word = plain(text).trim()
  if (word === '') return files
  return files.filter((file) => {
    let name = plainNames.get(file)
    if (name === undefined) plainNames.set(file, (name = plain(file.name)))
    return name.includes(word)
  })
}
