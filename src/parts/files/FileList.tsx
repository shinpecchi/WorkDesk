import { useEffect, useMemo, useReducer, useRef, useState } from 'react'
import { createSorter, findByName, nextSort, type Sort } from './arrange'
import { FileTable, type Shown } from './FileTable'
import { applyEvent, firstView, type ListView } from './view'
import { PreviewPane } from './PreviewPane'
import type { QuickLook } from './quickLook'
import './files.css'

/** 読めなかった場所を画面に出す数 */
const skippedShown = 100

const firstSort: Sort = { by: 'modifiedAt', reverse: false }

const countText = (count: number) => count.toLocaleString('ja-JP')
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

/** active: 今見えているか。別の画面を見ている間も、選んだファイルと探した言葉を覚えておく */
export function FileList({ view, quickLook, active }: { view: ListView; quickLook: QuickLook; active: boolean }) {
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
    if (!active) return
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
  }, [file, quickLook, active])

  return (
    <div className="files" hidden={!active}>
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
        {countText(files.length)} 件
        {searching && `（全 ${countText(all)} 件の中から）`}
        {state === 'reading' && '。出たものから選べます。'}
      </p>
      {skipped.length > 0 && (
        <details className="skipped">
          <summary>読めなかった場所が {countText(skipped.length)} か所あります</summary>
          <ul>
            {skipped.slice(0, skippedShown).map((path) => <li key={path}>{path}</li>)}
            {skipped.length > skippedShown && <li>ほか {countText(skipped.length - skippedShown)} か所</li>}
          </ul>
        </details>
      )}
      {files.length > 0 && <FileTable key={opened} {...props} rows={rows} />}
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
