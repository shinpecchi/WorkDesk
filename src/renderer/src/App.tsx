import { useEffect, useState } from 'react'
import { FileList, FolderBar, useFileList } from '../../parts/files/FileList'
import { useQuickLook } from '../../parts/files/quickLook'
import type { StoreNotice } from '../../shared/api'

const noticeText: Record<Exclude<StoreNotice, 'none'>, string> = {
  recovered: '保存データが壊れていたため、1つ前の版で起動しました。最後の変更が入っていないかもしれません。',
  broken: '保存データが壊れていて、読めませんでした。空の状態で始めます。壊れたデータは、消さずに残してあります。',
  tooNew: '新しいWorkdeskで作った保存データがあります。データを守るため、保存を止めています。Workdeskを新しくしてください。',
  unreadable: '保存データを読めませんでした。データを守るため、保存を止めています。Workdeskを開き直してください。'
}

export function App() {
  const [notice, setNotice] = useState<StoreNotice>('none')
  const { view, ready } = useFileList()
  const quickLook = useQuickLook()

  useEffect(() => {
    void window.workdesk.getStoreNotice().then(setNotice)
  }, [])

  return (
    <>
      <header>
        <h1>Workdesk</h1>
        <FolderBar view={view} />
      </header>
      <nav>
        <span aria-current="page">ファイル一覧</span>
      </nav>
      {notice !== 'none' && <p role="alert">{noticeText[notice]}</p>}
      {ready ? <FileList view={view} quickLook={quickLook} /> : <main />}
      <footer>{view.files.length > 0 && `見るだけです。ファイルは変わりません。　↑↓で選ぶ・Escで中身を閉じる${quickLook.state === 'ready' ? '・QでQuickLook' : ''}`}</footer>
    </>
  )
}
