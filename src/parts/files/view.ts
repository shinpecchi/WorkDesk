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
