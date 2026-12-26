import { useEffect, useReducer, useRef, useState, type KeyboardEvent } from 'react'
import { applyEvent, dateText, firstView, moveTo, place, rowsInView, sizeText, type ListView } from './view'
import { PreviewPane } from './PreviewPane'
import type { QuickLook } from './quickLook'
import './files.css'

/** 1行の高さ。files.css の .file-row と合わせる */
const rowHeight = 53
/** 読めなかった場所を画面に出す数 */
const skippedShown = 100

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
  const [selected, setSelected] = useState<number | null>(null)
  // 別のフォルダを開くか読み直したら、選んだ印を外す
  const [opened, setOpened] = useState(view.opened)
  if (opened !== view.opened) {
    setOpened(view.opened)
    setSelected(null)
  }

  const file = selected === null ? undefined : view.files[selected]
  useEffect(() => {
    const press = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') setSelected(null)
      // 押しっぱなしで、開く・閉じるを繰り返さない
      const plain = !event.repeat && !event.ctrlKey && !event.altKey && !event.metaKey
      if (event.key.toLowerCase() === 'q' && plain && file) quickLook.open(file.path)
    }
    window.addEventListener('keydown', press)
    return () => window.removeEventListener('keydown', press)
  }, [file, quickLook])

  return (
    <div className="files">
      <main>
        <Content view={view} selected={selected} onSelect={setSelected} />
      </main>
      {file && <PreviewPane file={file} quickLook={quickLook} onClose={() => setSelected(null)} />}
    </div>
  )
}

interface Selection {
  view: ListView
  selected: number | null
  onSelect(index: number): void
}

function Content(props: Selection) {
  const { state, files, skipped, opened } = props.view
  if (state === 'first') {
    return <Message title="見たいフォルダを選んでください" text="中のファイルを一覧にします。見るだけで、ファイルは変わりません。" choice />
  }
  if (state === 'missing') {
    return <Message title="前回のフォルダが見つかりません" text="外付けHDDなら、つないで「読み直す」を押してください。別のフォルダも選べます。" choice />
  }
  if (state === 'unreadable') {
    return <Message title="このフォルダを読めませんでした" text="見る許可がないか、つながっていません。別のフォルダを選んでください。" choice />
  }

  const number = files.length.toLocaleString('ja-JP')
  return (
    <>
      <p className="count" role="status">
        {state === 'reading' ? `読み込み中です。今 ${number} 件。出たものから選べます。` : `${number} 件`}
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
      {files.length > 0 && <Table key={opened} {...props} />}
      {files.length === 0 && state === 'done' && <Message title="ファイルがありません" />}
    </>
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
function Table({ view: { files, folder }, selected, onSelect }: Selection) {
  const box = useRef<HTMLDivElement>(null)
  const head = useRef<HTMLDivElement>(null)
  /** 中身を閉じたあとも、キーの続きはここから */
  const last = useRef<number | null>(null)
  if (selected !== null) last.current = selected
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

  const pressKey = (event: KeyboardEvent) => {
    const element = box.current
    if (!element || event.ctrlKey || event.altKey || event.metaKey) return
    const visible = element.clientHeight - (head.current?.offsetHeight ?? 0)
    const next = moveTo(event.key, last.current, files.length, Math.max(1, Math.floor(visible / rowHeight) - 1))
    if (next === undefined) return
    event.preventDefault()
    onSelect(next)
    // 選んだ行が隠れていたら、見える所まで動かす
    const top = next * rowHeight
    if (top < element.scrollTop) element.scrollTop = top
    else if (top + rowHeight > element.scrollTop + visible) element.scrollTop = top + rowHeight - visible
  }

  const { from, to } = rowsInView(area.top, area.height, rowHeight, files.length)
  const shown = selected !== null && selected >= from && selected < to

  return (
    <div className="table" ref={box}>
      <div className="file-head" ref={head}>
        <span>名前</span>
        <span>大きさ</span>
        <span>更新日</span>
      </div>
      <div
        className="rows"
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
