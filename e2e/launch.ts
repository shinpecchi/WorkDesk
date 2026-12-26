import { _electron as electron, type ElectronApplication } from '@playwright/test'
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

export function launch(userData: string): Promise<ElectronApplication> {
  // まとめたアプリを確かめるときは、その場所を WORKDESK_APP で渡す
  const packed = process.env['WORKDESK_APP']
  return electron.launch({
    ...(packed ? { executablePath: packed } : {}),
    args: [...(packed ? keepDrawing : ['.']), `--user-data-dir=${userData}`, ...(process.platform === 'linux' ? ['--no-sandbox', '--disable-gpu'] : [])]
  })
}
