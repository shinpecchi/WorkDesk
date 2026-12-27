import { useEffect, useState, type FormEvent } from 'react'
import type { AddUrlResult, UrlEntry } from '../../shared/urls'
import './urls.css'

const addProblems: Record<Exclude<AddUrlResult, 'added'>, string> = {
  invalid: '登録できません。https:// か http:// で始まるURLを入れてください。',
  duplicate: 'このURLは、もう登録してあります。',
  failed: '保存できませんでした。もう一度試してください。'
}

export function UrlList() {
  const [urls, setUrls] = useState<UrlEntry[] | null>(null)
  const [url, setUrl] = useState('')
  const [name, setName] = useState('')
  const [problem, setProblem] = useState('')
  /** 外すか確かめているURL */
  const [asking, setAsking] = useState<string | null>(null)

  const load = () => window.workdesk.listUrls().then(setUrls)
  useEffect(() => void load(), [])

  const add = async (event: FormEvent) => {
    event.preventDefault()
    const result = await window.workdesk.addUrl(url, name)
    setProblem(result === 'added' ? '' : addProblems[result])
    if (result !== 'added') return // 入れた文字は残す
    setUrl('')
    setName('')
    await load()
  }
  const open = async (id: string) => setProblem((await window.workdesk.openUrl(id)) ? '' : 'ブラウザで開けませんでした。')
  const remove = async (id: string) => {
    setAsking(null)
    setProblem((await window.workdesk.removeUrl(id)) ? '' : addProblems.failed)
    await load()
  }

  return (
    <main>
      <form className="url-form" onSubmit={(event) => void add(event)}>
        <label>
          URL
          <input value={url} onChange={(event) => setUrl(event.target.value)} placeholder="https://" spellCheck={false} />
        </label>
        <label>
          名前（空ならURLをそのまま使う）
          <input value={name} onChange={(event) => setName(event.target.value)} />
        </label>
        <button className="key">登録する</button>
      </form>
      {problem && <p className="url-problem" role="alert">{problem}</p>}
      {urls?.length === 0 && (
        <div className="message">
          <h2>登録したURLはありません</h2>
          <p>よく見るページのURLを、上の欄に入れてください。</p>
        </div>
      )}
      {urls && urls.length > 0 && (
        <>
          <p className="count" role="status">{urls.length.toLocaleString('ja-JP')} 件</p>
          <ul className="urls" aria-label="登録したURL">
            {urls.map((entry) => (
              <li key={entry.id}>
                <span>
                  <b title={entry.name}>{entry.name}</b>
                  <small title={entry.url}>{entry.url}</small>
                </span>
                {asking === entry.id ? (
                  <>
                    <span role="alert">一覧から外しますか？</span>
                    {/* 「外す」を続けて2回押しても外れないよう、同じ位置には「やめる」を置く */}
                    <button onClick={() => void remove(entry.id)}>外す</button>
                    <button autoFocus onClick={() => setAsking(null)}>やめる</button>
                  </>
                ) : (
                  <>
                    <button onClick={() => void open(entry.id)}>ブラウザで開く</button>
                    <button onClick={() => setAsking(entry.id)}>外す</button>
                  </>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
    </main>
  )
}
