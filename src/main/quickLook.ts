import { spawn } from 'node:child_process'
import { access, lstat, readdir } from 'node:fs/promises'
import { basename, dirname, join } from 'node:path'
import type { QuickLookResult, QuickLookState } from '../shared/files'
import type { Store } from './store'

/** 探す場所と起動の仕方。テストで差し替えられるように分けてある */
export interface QuickLookSetup {
  platform: NodeJS.Platform
  env: NodeJS.ProcessEnv
  desktop: string
  launch(exe: string, path: string): Promise<void>
}

const program = 'QuickLook.exe'
const isQuickLook = (path: string) => basename(path).toLowerCase() === program.toLowerCase()

/** Microsoft Store版の入り口は特別なファイルで、stat では読めないため、lstat で見る */
const isProgram = (path: string) => lstat(path).then((info) => !info.isDirectory(), () => false)
const namesIn = (folder: string) => readdir(folder).catch((): string[] => [])

/** 起動できたら終わる。QuickLookが動いていれば、その窓に出る（同じファイルをもう一度送ると閉じる） */
export function launchQuickLook(exe: string, path: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(exe, [path], { cwd: dirname(exe), detached: true, stdio: 'ignore' })
    child.once('error', reject)
    child.once('spawn', () => {
      child.unref() // Workdeskを閉じても、QuickLookは残す
      resolve()
    })
  })
}

/** デスクトップの tools フォルダと、1つ下のフォルダの中の tools フォルダ。新しい版から順に返す */
async function portable(desktop: string): Promise<string[]> {
  const tools = [join(desktop, 'tools'), ...(await namesIn(desktop)).map((name) => join(desktop, name, 'tools'))]
  const found = await Promise.all(
    tools.map(async (folder) => (await namesIn(folder)).filter((name) => /^quicklook/i.test(name)).map((name) => join(folder, name, program)))
  )
  const version = (path: string) => basename(dirname(path))
  return found.flat().sort((a, b) => version(b).localeCompare(version(a), 'en', { numeric: true }))
}

export function createQuickLook(store: Store, isListed: (path: string) => boolean, setup: QuickLookSetup) {
  const { platform, env, desktop, launch } = setup
  /** 保存できなくても、閉じるまでは選んだ場所を使う */
  let chosen: string | null = null

  async function find(): Promise<string | null> {
    if (platform !== 'win32') return null
    const saved = chosen ?? store.data.quickLookPath
    if (saved !== null && isQuickLook(saved) && (await isProgram(saved))) return saved

    const under = (root: string | undefined, ...rest: string[]) => (root ? [join(root, ...rest, program)] : [])
    const installed = [
      ...under(env['LOCALAPPDATA'], 'Programs', 'QuickLook'),
      ...under(env['ProgramFiles'], 'QuickLook'),
      ...under(env['ProgramFiles(x86)'], 'QuickLook'),
      ...under(env['LOCALAPPDATA'], 'Microsoft', 'WindowsApps')
    ]
    for (const path of installed) if (await isProgram(path)) return path
    for (const path of await portable(desktop)) if (await isProgram(path)) return path
    return null
  }

  const state = async (): Promise<QuickLookState> => {
    if (platform !== 'win32') return 'unavailable'
    return (await find()) === null ? 'notFound' : 'ready'
  }

  return {
    state,

    /** 一覧にあるファイルだけを開く */
    async open(path: string): Promise<QuickLookResult> {
      if (!isListed(path)) return 'failed'
      const exe = await find()
      if (exe === null) return 'notFound'
      if (!(await access(path).then(() => true, () => false))) return 'missing'
      try {
        await launch(exe, path)
        return 'opened'
      } catch (error) {
        console.error('QuickLookを開けませんでした', (error as NodeJS.ErrnoException).code ?? '')
        return 'failed'
      }
    },

    /** 自分で選んだ場所を覚える。QuickLook.exe でなければ何も変えない */
    async use(exe: string): Promise<QuickLookState> {
      if (platform === 'win32' && isQuickLook(exe) && (await isProgram(exe))) {
        chosen = exe
        await store
          .update((data) => ({ ...data, quickLookPath: exe }))
          .catch((error: NodeJS.ErrnoException) => console.error('QuickLookの場所を保存できませんでした', error.code ?? ''))
      }
      return state()
    }
  }
}
