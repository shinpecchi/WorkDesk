import { useEffect, useState } from 'react'
import type { StoreNotice } from '../../shared/api'

const noticeText: Record<Exclude<StoreNotice, 'none'>, string> = {
  recovered: '保存データが壊れていたため、1つ前の版で起動しました。最後の変更が入っていないかもしれません。',
  broken: '保存データが壊れていて、読めませんでした。空の状態で始めます。壊れたデータは、消さずに残してあります。',
  tooNew: '新しいWorkdeskで作った保存データがあります。データを守るため、保存を止めています。Workdeskを新しくしてください。',
  unreadable: '保存データを読めませんでした。データを守るため、保存を止めています。Workdeskを開き直してください。'
}

export function App() {
  const [version, setVersion] = useState('')
  const [notice, setNotice] = useState<StoreNotice>('none')

  useEffect(() => {
    void window.workdesk.getVersion().then(setVersion)
    void window.workdesk.getStoreNotice().then(setNotice)
  }, [])

  return (
    <main className="frame">
      <h1>Workdesk</h1>
      {notice !== 'none' && <p role="alert">{noticeText[notice]}</p>}
      <p>準備ができました。ここに部品を1つずつ足していきます。</p>
      {version && <p className="note">バージョン {version}</p>}
    </main>
  )
}
