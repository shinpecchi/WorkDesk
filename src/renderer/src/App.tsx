import { useEffect, useState } from 'react'

export function App() {
  const [version, setVersion] = useState('')

  useEffect(() => {
    void window.workdesk.getVersion().then(setVersion)
  }, [])

  return (
    <main className="frame">
      <h1>Workdesk</h1>
      <p>準備ができました。ここに部品を1つずつ足していきます。</p>
      {version && <p className="note">バージョン {version}</p>}
    </main>
  )
}
