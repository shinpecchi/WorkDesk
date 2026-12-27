import { useState, type ReactNode } from 'react'
import type { OpenResult } from '../../shared/files'

const problems = {
  missing: '見つかりません。名前が変わったか、消された可能性があります。',
  failed: '開けませんでした。この種類を開くアプリがないか、開く許可がありません。'
}

/** 「開く」ボタン。動き出す種類は、確認してから開く。children は横に並べるボタン */
export function OpenFile({ path, name, children }: { path: string; name: string; children?: ReactNode }) {
  const [result, setResult] = useState<OpenResult | null>(null)
  const open = (confirmed: boolean) => {
    setResult(null)
    void window.workdesk
      .openFile(path, confirmed)
      .catch((): OpenResult => 'failed')
      .then(setResult)
  }

  if (result === 'confirm') {
    return (
      <div className="ask" role="group" aria-label="開く前の確認">
        <p role="alert">開くと、パソコンの中で動き出す種類です（{name.slice(name.lastIndexOf('.'))}）。</p>
        <p>どこから来たか分かるファイルだけ、動かしてください。</p>
        <div>
          <button autoFocus onClick={() => setResult(null)}>やめる</button>
          <button onClick={() => open(true)}>動かす</button>
        </div>
      </div>
    )
  }
  return (
    <>
      <div className="open">
        <button className="key" onClick={() => open(false)}>開く</button>
        {children}
      </div>
      {result && result !== 'opened' && <p role="alert">{problems[result]}</p>}
    </>
  )
}
