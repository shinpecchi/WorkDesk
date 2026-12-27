import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type RefObject } from 'react'
import type { FileEntry } from '../../shared/files'
import type { Sort } from './arrange'
import { dateText, moveTo, place, rowsInView, sizeText, type ListView } from './view'

/** 1行の高さ。files.css の .file-row と合わせる */
const rowHeight = 53

const columns: { by: Sort['by']; name: string; usual: string; reversed: string }[] = [
  { by: 'name', name: '名前', usual: '名前の順', reversed: '名前の逆の順' },
  { by: 'size', name: '大きさ', usual: '大きい順', reversed: '小さい順' },
  { by: 'modifiedAt', name: '更新日', usual: '新しい順', reversed: '古い順' }
]

export interface Shown {
  view: ListView
  /** 探して、並べ替えたあとの一覧 */
  files: FileEntry[]
  /** 選んだファイルが何行目か。なければ -1 */
  index: number
  onSelect(index: number): void
  query: string
  onQuery(text: string): void
  order: Sort | null
  onSort(by: Sort['by']): void
}

/** 何万件でも重くならないよう、見えている行だけを描く */
export function FileTable({ view: { folder }, files, index: selected, onSelect, query, order, onSort, rows }: Shown & { rows: RefObject<HTMLDivElement | null> }) {
  const box = useRef<HTMLDivElement>(null)
  const head = useRef<HTMLDivElement>(null)
  /** 中身を閉じたあとも、キーの続きはここから */
  const last = useRef<string | null>(null)
  if (selected >= 0) last.current = files[selected]!.path
  const [area, setArea] = useState({ top: 0, height: 600 })

  useEffect(() => {
    const element = box.current
    if (!element) return
    const measure = () => setArea({ top: element.scrollTop, height: element.clientHeight })
    const watcher = new ResizeObserver(measure)
    watcher.observe(element)
    element.addEventListener('scroll', measure, { passive: true })
    return () => {
      watcher.disconnect()
      element.removeEventListener('scroll', measure)
    }
  }, [])

  /** 見出しに隠れない、行が見える高さ */
  const visibleHeight = (element: HTMLElement) => element.clientHeight - (head.current?.offsetHeight ?? 0)

  /** 選んだ行が隠れていたら、見える所まで動かす */
  const reveal = (index: number) => {
    const element = box.current
    if (!element) return
    const visible = visibleHeight(element)
    const top = index * rowHeight
    if (top < element.scrollTop) element.scrollTop = top
    else if (top + rowHeight > element.scrollTop + visible) element.scrollTop = top + rowHeight - visible
  }

  // 探したり並べ替えたりしたら、選んだ行か、一番上を見せる。読み込みで行が増えただけのときは動かさない
  const arranged = useRef({ query, order })
  useLayoutEffect(() => {
    if (arranged.current.query === query && arranged.current.order === order) return
    arranged.current = { query, order }
    if (selected >= 0) reveal(selected)
    else box.current?.scrollTo({ top: 0 })
  })

  const pressKey = (event: KeyboardEvent) => {
    const element = box.current
    if (!element || event.ctrlKey || event.altKey || event.metaKey) return
    const now = files.findIndex((file) => file.path === last.current)
    const next = moveTo(event.key, now < 0 ? null : now, files.length, Math.max(1, Math.floor(visibleHeight(element) / rowHeight) - 1))
    if (next === undefined) return
    event.preventDefault()
    onSelect(next)
    reveal(next)
  }

  const { from, to } = rowsInView(area.top, area.height, rowHeight, files.length)
  const shown = selected >= from && selected < to

  return (
    <div className="table" ref={box}>
      <div className="file-head" ref={head}>
        {columns.map(({ by, name, usual, reversed }) => {
          const now = order?.by === by ? order : null
          return (
            <button key={by} onClick={() => onSort(by)} aria-label={`${name}で並べ替える${now ? `。今は${now.reverse ? reversed : usual}` : ''}`}>
              {name}
              {now && ((by === 'name') === now.reverse ? ' ▼' : ' ▲')}
            </button>
          )
        })}
      </div>
      <div
        className="rows"
        ref={rows}
        role="listbox"
        aria-label="ファイルの一覧"
        aria-activedescendant={shown ? `file-${selected}` : undefined}
        tabIndex={0}
        style={{ height: files.length * rowHeight }}
        onKeyDown={pressKey}
      >
        {files.slice(from, to).map((file, offset) => {
          const index = from + offset
          return (
            <div
              key={file.path}
              id={`file-${index}`}
              className="file-row"
              role="option"
              aria-selected={index === selected}
              aria-posinset={index + 1}
              aria-setsize={files.length}
              style={{ top: index * rowHeight }}
              onClick={() => onSelect(index)}
            >
              <span>
                <b title={file.name}>{file.name}</b>
                <small title={place(folder, file.folder)}>{place(folder, file.folder)}</small>
              </span>
              <span>{sizeText(file.size)}</span>
              <span>{dateText(file.modifiedAt)}</span>
            </div>
          )
        })}
      </div>
    </div>
  )
}
