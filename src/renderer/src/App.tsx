import { useEffect, useState } from 'react'
import { FileList, FolderBar, useFileList } from '../../parts/files/FileList'
import { useQuickLook } from '../../parts/files/quickLook'
import { UrlList } from '../../parts/files/UrlList'
import type { StoreNotice } from '../../shared/api'

const noticeText: Record<Exclude<StoreNotice, 'none'>, string> = {
  recovered: '保存データが壊れていたため、1つ前の版で起動しました。最後の変更が入っていないかもしれません。',
  broken: '保存データが壊れていて、読めませんでした。空の状態で始めます。壊れたデータは、消さずに残してあります。',
  tooNew: '新しいWorkdeskで作った保存データがあります。データを守るため、保存を止めています。Workdeskを新しくしてください。',
  unreadable: '保存データを読めませんでした。データを守るため、保存を止めています。Workdeskを開き直してください。'
}

const screens = { files: 'ファイル一覧', urls: '登録したURL' }
type Screen = keyof typeof screens

export function App() {
  const [screen, setScreen] = useState<Screen>('files')
  const [notice, setNotice] = useState<StoreNotice>('none')
  const { view, ready } = useFileList()
  const quickLook = useQuickLook()

  useEffect(() => {
    void window.workdesk.getStoreNotice().then(setNotice)
  }, [])

  const keys = `↑↓で選ぶ・Escで中身を閉じる${quickLook.state === 'ready' ? '・QでQuickLook' : ''}`
  const footer = {
    files: view.files.length > 0 && `見るだけです。ファイルは変わりません。　${keys}`,
    urls: 'URLを覚えるだけです。ページの中身は読みません。'
  }

  return (
    <>
      <header>
        <h1>Workdesk</h1>
        {screen === 'files' && <FolderBar view={view} />}
      </header>
      <nav>
        {(Object.keys(screens) as Screen[]).map((key) => (
          <button key={key} aria-current={key === screen ? 'page' : undefined} onClick={() => setScreen(key)}>{screens[key]}</button>
        ))}
      </nav>
      {notice !== 'none' && <p role="alert">{noticeText[notice]}</p>}
      {ready && <FileList view={view} quickLook={quickLook} active={screen === 'files'} />}
      {!ready && screen === 'files' && <main />}
      {screen === 'urls' && <UrlList />}
      <footer>{footer[screen]}</footer>
    </>
  )
}
