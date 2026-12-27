import { _electron as electron, test, type ElectronApplication } from '@playwright/test'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

/** 本物の保存データに触れないよう、毎回、一時フォルダを保存先にして動かす */
export async function withUserData(run: (userData: string) => Promise<void>): Promise<void> {
  const userData = await mkdtemp(join(tmpdir(), 'workdesk-e2e-'))
  try {
    await run(userData)
  } finally {
    await rm(userData, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 })
  }
}

/**
 * ほかの窓に隠れても、画面の動きを止めない指定。
 * 開発用に起動するときはPlaywrightが付けるが、まとめたアプリには付かない
 */
const keepDrawing = ['--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', '--disable-background-timer-throttling']

function launch(userData: string): Promise<ElectronApplication> {
  // まとめたアプリを確かめるときは、その場所を WORKDESK_APP で渡す
  const packed = process.env['WORKDESK_APP']
  return electron.launch({
    ...(packed ? { executablePath: packed } : {}),
    args: [...(packed ? keepDrawing : ['.']), `--user-data-dir=${userData}`, ...(process.platform === 'linux' ? ['--no-sandbox', '--disable-gpu'] : [])]
  })
}

/** フォルダを選ぶ窓の代わりに、決めた場所を返す。null は「やめる」 */
export const answer = (app: ElectronApplication, path: string | null) =>
  app.evaluate(({ dialog }, chosen) => {
    dialog.showOpenDialog = () => Promise.resolve({ canceled: chosen === null, filePaths: chosen === null ? [] : [chosen] })
  }, path)

/** 失敗した原因を調べられるよう、そのときの画面を画像に残し、文字をテストの記録に出す */
async function keepScreen(app: ElectronApplication) {
  for (const page of app.windows()) {
    try {
      console.log(`失敗したときの画面の文字:\n${await page.locator('body').innerText({ timeout: 3000 })}`)
      await page.screenshot({ path: test.info().outputPath(`screen-${Date.now()}.png`), timeout: 5000 })
    } catch (error) {
      console.log('失敗したときの画面を残せませんでした', error)
    }
  }
}

export async function withApp(userData: string, run: (app: ElectronApplication) => Promise<void>) {
  const app = await launch(userData)
  try {
    await run(app)
  } catch (error) {
    await keepScreen(app)
    throw error
  } finally {
    await app.close()
  }
}
