import type { ListEvent } from '../shared/files'
import { errorCode } from './errorCode'
import { scanFolder } from './scan'
import type { Store } from './store'

/** 部品1のmain側。開いているフォルダは1つだけで、次を開くと前の読み込みはやめる */
export function createFileList(store: Store, send: (event: ListEvent) => void) {
  let current: string | null = null
  let running: AbortController | undefined
  let listed = new Set<string>()

  const remember = async (folder: string) => {
    if (store.data.lastFolder === folder) return
    try {
      await store.update((data) => ({ ...data, lastFolder: folder }))
    } catch (error) {
      // 覚えられなくても、一覧は見られるようにする
      console.error('前回のフォルダを保存できませんでした', errorCode(error))
    }
  }

  return {
    /** 今開いているフォルダ。まだなければ、前回のフォルダ */
    last: (): string | null => current ?? store.data.lastFolder,

    /** 今の一覧に出したファイルか */
    has: (path: string): boolean => listed.has(path),

    async open(folder: string): Promise<void> {
      running?.abort()
      const stop = (running = new AbortController())
      current = folder
      listed = new Set()
      send({ type: 'start', folder })
      const saved = remember(folder)
      const result = await scanFolder(folder, {
        signal: stop.signal,
        onBatch: (files) => {
          for (const file of files) listed.add(file.path)
          send({ type: 'files', files })
        }
      })
      if (!stop.signal.aborted) send({ type: 'end', result })
      await saved
    },

    stop: () => running?.abort()
  }
}
