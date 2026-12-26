import type { FileEntry, ListEvent } from '../../shared/files'

/** 一覧の画面の状態。first: まだフォルダを選んでいない */
export interface ListView {
  state: 'first' | 'reading' | 'done' | 'missing' | 'unreadable'
  folder: string
  files: FileEntry[]
  skipped: string[]
  /** 一覧を開いた回数。読み直したことを見分ける */
  opened: number
}

export const firstView: ListView = { state: 'first', folder: '', files: [], skipped: [], opened: 0 }

export function applyEvent(view: ListView, event: ListEvent): ListView {
  switch (event.type) {
    case 'start':
      return { ...firstView, state: 'reading', folder: event.folder, opened: view.opened + 1 }
    case 'files':
      return { ...view, files: view.files.concat(event.files) }
    case 'end': {
      const { result } = event
      if (result.state === 'stopped') return view
      return { ...view, state: result.state, skipped: result.state === 'done' ? result.skipped : [] }
    }
  }
}

export function sizeText(size: number): string {
  if (size < 1024) return `${size} B`
  const kb = Math.round(size / 1024)
  if (kb < 1024) return `${kb} KB`
  const mb = size / 1024 ** 2
  return mb < 1023.95 ? `${mb.toFixed(1)} MB` : `${(mb / 1024).toFixed(1)} GB`
}

export function dateText(time: number): string {
  const date = new Date(time)
  const two = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}/${two(date.getMonth() + 1)}/${two(date.getDate())}`
}

/** 選んだフォルダの名前から始まる、短い場所 */
export function place(root: string, folder: string): string {
  const name = root.split(/[\\/]/).filter(Boolean).at(-1) ?? ''
  return folder ? `${name}${root.includes('\\') ? '\\' : '/'}${folder}` : name
}

/** 画面の外にも、この行数だけ余分に描いておく */
const extra = 5

export function rowsInView(top: number, height: number, row: number, total: number): { from: number; to: number } {
  return {
    from: Math.max(0, Math.floor(top / row) - extra),
    to: Math.min(total, Math.ceil((top + height) / row) + extra)
  }
}

/** キーを押したあとに選ぶ行。関係のないキーなら undefined */
export function moveTo(key: string, now: number | null, total: number, page: number): number | undefined {
  const from = now ?? -1
  const to = { ArrowDown: from + 1, ArrowUp: from - 1, PageDown: from + page, PageUp: from - page, Home: 0, End: total - 1 }[key]
  return to === undefined || total === 0 ? undefined : Math.min(total - 1, Math.max(0, to))
}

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
