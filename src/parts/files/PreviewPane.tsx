import { useEffect, useState } from 'react'
import type { FileEntry, Preview } from '../../shared/files'
import { OpenFile } from './OpenFile'
import type { QuickLook } from './quickLook'
import { dateText, sizeText } from './view'

/** 素早く動く間は読まず、止まってから読む（ミリ秒）。通り過ぎたファイルをダウンロードさせないため */
const settle = 120
/** これより長くかかったら、理由を知らせる（ミリ秒） */
const slow = 10_000

const reasons = {
  unsupported: '表示できません。この種類は、ここでは中身を見られません。',
  missing: '見つかりません。名前が変わったか、消された可能性があります。',
  unreadable: '読めませんでした。見る許可がないか、ネットや外付けHDDにつながっていません。'
}

export function PreviewPane({ file, quickLook, onClose }: { file: FileEntry; quickLook: QuickLook; onClose(): void }) {
  return (
    <aside aria-label="選んだファイルの中身">
      <div className="preview-head">
        <div>
          <h2>{file.name}</h2>
          <button onClick={onClose}>閉じる</button>
        </div>
        <p>{file.path.slice(0, -file.name.length - 1)}</p>
        <p>{sizeText(file.size)}・{dateText(file.modifiedAt)}</p>
        <OpenFile key={file.path} path={file.path} name={file.name}>
          {quickLook.state === 'ready' && <button onClick={() => quickLook.open(file.path)}>QuickLook (Q)</button>}
        </OpenFile>
        {quickLook.problem?.path === file.path && <p role="alert">{quickLook.problem.text}</p>}
      </div>
      <Content key={file.path} path={file.path} quickLook={quickLook} />
    </aside>
  )
}

function Content({ path, quickLook }: { path: string; quickLook: QuickLook }) {
  const [preview, setPreview] = useState<Preview | 'reading' | 'slow'>('reading')

  useEffect(() => {
    let current = true
    let warning: ReturnType<typeof setTimeout> | undefined
    const start = setTimeout(() => {
      warning = setTimeout(() => setPreview('slow'), slow)
      window.workdesk
        .preview(path)
        .catch((): Preview => ({ kind: 'unreadable' }))
        .then((result) => {
          clearTimeout(warning)
          if (current) setPreview(result)
        })
    }, settle)
    return () => {
      current = false
      clearTimeout(start)
      clearTimeout(warning)
    }
  }, [path])

  if (preview === 'reading') return <p className="preview-note">読み込み中です。</p>
  if (preview === 'slow') return <p className="preview-note">時間がかかっています。ネットにつながっているか確かめてください。ほかのファイルも選べます。</p>
  switch (preview.kind) {
    case 'text':
      return (
        <div className="preview-text" tabIndex={0} role="region" aria-label="文章">
          {preview.truncated && <p className="preview-note">長いため、最初の部分だけを出しています。</p>}
          <pre>{preview.text}</pre>
        </div>
      )
    case 'image':
      return (
        <div className="preview-image">
          <img src={preview.url} alt="" role="img" onError={() => setPreview({ kind: 'unsupported' })} />
        </div>
      )
    case 'pdf':
      return <iframe className="preview-pdf" src={`${preview.url}#toolbar=0&navpanes=0&view=FitH`} title="PDFの中身" />
    case 'unsupported':
      return <Unsupported path={path} quickLook={quickLook} />
    default:
      return <p className="preview-note">{reasons[preview.kind]}</p>
  }
}

/** ここで見られない種類。Windowsなら、QuickLookで見る方法を出す */
function Unsupported({ path, quickLook: { state, open, choose } }: { path: string; quickLook: QuickLook }) {
  return (
    <div className="preview-note">
      <p>{reasons.unsupported}</p>
      {state === 'ready' && <button onClick={() => open(path)}>QuickLookで見る</button>}
      {state !== 'unavailable' && <button onClick={choose}>{state === 'ready' ? '使うQuickLookを変える' : 'QuickLookの場所を選ぶ'}</button>}
    </div>
  )
}
