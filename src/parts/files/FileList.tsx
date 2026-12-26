import { useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState, type KeyboardEvent, type RefObject } from 'react'
import type { FileEntry } from '../../shared/files'
import { applyEvent, createSorter, dateText, findByName, firstView, moveTo, nextSort, place, rowsInView, sizeText, type ListView, type Sort } from './view'
import { PreviewPane } from './PreviewPane'
import type { QuickLook } from './quickLook'
import './files.css'

/** 1行の高さ。files.css の .file-row と合わせる */
const rowHeight = 53
/** 読めなかった場所を画面に出す数 */
const skippedShown = 100

const firstSort: Sort = { by: 'modifiedAt', reverse: false }
const columns: { by: Sort['by']; name: string; usual: string; reversed: string }[] = [
  { by: 'name', name: '名前', usual: '名前の順', reversed: '名前の逆の順' },
  { by: 'size', name: '大きさ', usual: '大きい順', reversed: '小さい順' },
  { by: 'modifiedAt', name: '更新日', usual: '新しい順', reversed: '古い順' }
]

const choose = () => void window.workdesk.chooseFolder()

export function useFileList(): { view: ListView; ready: boolean } {
  const [view, apply] = useReducer(applyEvent, firstView)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    const stop = window.workdesk.onList(apply)
    void window.workdesk.openLastFolder().then(() => setReady(true))
    return stop
  }, [])

  return { view, ready }
}

/** 画面の一番上に出す、今のフォルダとボタン */
export function FolderBar({ view }: { view: ListView }) {
  if (view.state === 'first') return null
  return (
    <>
      <span className="folder" title={view.folder}>{view.folder}</span>
      <button onClick={() => void window.workdesk.reloadFolder()}>読み直す</button>
      <button onClick={choose}>フォルダを選ぶ</button>
    </>
  )
}

export function FileList({ view, quickLook }: { view: ListView; quickLook: QuickLook }) {
  /** 選んだファイルの場所。並びが変わってもずれないよう、何行目かでは覚えない */
  const [selected, setSelected] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState<Sort | null>(null)
  // 別のフォルダを開くか読み直したら、選んだ印を外す。探す言葉は、別のフォルダのときだけ消す
  const [opened, setOpened] = useState({ times: view.opened, folder: view.folder })
  if (opened.times !== view.opened) {
    setOpened({ times: view.opened, folder: view.folder })
    setSelected(null)
    if (opened.folder !== view.folder) setQuery('')
  }

  // 読み込み中は届いた順のまま足し、読み終えたら新しい順にする。見出しを押したら、その順にする
  const order = useMemo(() => sort ?? (view.state === 'done' ? firstSort : null), [sort, view.state])
  const [sortFiles] = useState(createSorter)
  const sorted = useMemo(() => (order ? sortFiles(view.files, order) : view.files), [view.files, order, sortFiles])
  const files = useMemo(() => findByName(sorted, query), [sorted, query])
  const index = useMemo(() => (selected === null ? -1 : files.findIndex((file) => file.path === selected)), [files, selected])

  const file = files[index]
  useEffect(() => {
    const press = (event: globalThis.KeyboardEvent) => {
      const typing = event.target instanceof HTMLInputElement
      // 検索欄に文字があるときのEscは、文字を消すのに使う
      if (event.key === 'Escape' && !(typing && event.target.value !== '')) setSelected(null)
      // 押しっぱなしで、開く・閉じるを繰り返さない
      const plain = !event.repeat && !event.ctrlKey && !event.altKey && !event.metaKey
      if (event.key.toLowerCase() === 'q' && plain && !typing && file) quickLook.open(file.path)
    }
    window.addEventListener('keydown', press)
    return () => window.removeEventListener('keydown', press)
  }, [file, quickLook])

  return (
    <div className="files">
      <main>
        <Content
          view={view}
          files={files}
          index={index}
          onSelect={(next) => setSelected(files[next]?.path ?? null)}
          query={query}
          onQuery={setQuery}
          order={order}
          onSort={(by) => setSort(nextSort(order, by))}
        />
      </main>
      {file && <PreviewPane file={file} quickLook={quickLook} onClose={() => setSelected(null)} />}
    </div>
  )
}

interface Shown {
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

function Content(props: Shown) {
  const { view, files, query, onQuery, onSelect } = props
  const { state, skipped, opened } = view
  const rows = useRef<HTMLDivElement>(null)
  if (state === 'first') {
    return <Message title="見たいフォルダを選んでください" text="中のファイルを一覧にします。見るだけで、ファイルは変わりません。" choice />
  }
  if (state === 'missing') {
    return <Message title="前回のフォルダが見つかりません" text="外付けHDDなら、つないで「読み直す」を押してください。別のフォルダも選べます。" choice />
  }
  if (state === 'unreadable') {
    return <Message title="このフォルダを読めませんでした" text="見る許可がないか、つながっていません。別のフォルダを選んでください。" choice />
  }

  const all = view.files.length
  const searching = query.trim() !== ''
  const toList = () => {
    if (files.length === 0) return
    rows.current?.focus()
    onSelect(0)
  }
  return (
    <>
      {(state === 'reading' || all > 0) && <SearchBox key={view.folder} text={query} onChange={onQuery} onDown={toList} />}
      <p className="count" role="status">
        {state === 'reading' && '読み込み中です。今 '}
        {files.length.toLocaleString('ja-JP')} 件
        {searching && `（全 ${all.toLocaleString('ja-JP')} 件の中から）`}
        {state === 'reading' && '。出たものから選べます。'}
      </p>
      {skipped.length > 0 && (
        <details className="skipped">
          <summary>読めなかった場所が {skipped.length.toLocaleString('ja-JP')} か所あります</summary>
          <ul>
            {skipped.slice(0, skippedShown).map((path) => <li key={path}>{path}</li>)}
            {skipped.length > skippedShown && <li>ほか {(skipped.length - skippedShown).toLocaleString('ja-JP')} か所</li>}
          </ul>
        </details>
      )}
      {files.length > 0 && <Table key={opened} {...props} rows={rows} />}
      {files.length === 0 && state === 'done' && (all === 0
        ? <Message title="ファイルがありません" />
        : <Message title="見つかりませんでした" text="別の言葉で探すか、検索欄を空にしてください。" />)}
    </>
  )
}

/** 日本語の変換が終わるまでは探さない。変換中の読みがなで「見つかりませんでした」と出さないため */
function SearchBox({ text, onChange, onDown }: { text: string; onChange(text: string): void; onDown(): void }) {
  const [typed, setTyped] = useState(text)
  return (
    <input
      type="search"
      className="search"
      placeholder="名前で探す"
      aria-label="名前で探す"
      spellCheck={false}
      value={typed}
      onChange={(event) => {
        setTyped(event.target.value)
        if (!(event.nativeEvent as InputEvent).isComposing) onChange(event.target.value)
      }}
      onCompositionEnd={(event) => onChange(event.currentTarget.value)}
      onKeyDown={(event) => {
        if (event.key !== 'ArrowDown' || event.nativeEvent.isComposing) return
        event.preventDefault()
        onDown()
      }}
    />
  )
}

function Message({ title, text, choice }: { title: string; text?: string; choice?: boolean }) {
  return (
    <div className="message">
      <h2>{title}</h2>
      {text && <p>{text}</p>}
      {choice && <button className="key" onClick={choose}>フォルダを選ぶ</button>}
    </div>
  )
}

/** 何万件でも重くならないよう、見えている行だけを描く */
function Table({ view: { folder }, files, index: selected, onSelect, query, order, onSort, rows }: Shown & { rows: RefObject<HTMLDivElement | null> }) {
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

  /** 選んだ行が隠れていたら、見える所まで動かす */
  const reveal = (index: number) => {
    const element = box.current
    if (!element) return
    const visible = element.clientHeight - (head.current?.offsetHeight ?? 0)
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
    const visible = element.clientHeight - (head.current?.offsetHeight ?? 0)
    const now = files.findIndex((file) => file.path === last.current)
    const next = moveTo(event.key, now < 0 ? null : now, files.length, Math.max(1, Math.floor(visible / rowHeight) - 1))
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
