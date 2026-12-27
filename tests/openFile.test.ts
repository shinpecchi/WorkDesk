import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createOpener } from '../src/main/openFile'

let folder: string
let opened: string[]
beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), 'workdesk-open-'))
  opened = []
})
afterEach(() => rm(folder, { recursive: true, force: true }))

const opener = (message = '') =>
  createOpener(
    (path) => !path.includes('一覧にない'),
    (path) => {
      opened.push(path)
      return Promise.resolve(message)
    }
  )
const make = async (name: string) => {
  const path = join(folder, name)
  await writeFile(path, '見本')
  return path
}

describe('F1-05 いつものツールで開く', () => {
  it.each(['資料.docx', '長い 名前の 表.xlsx', '説明', '写真.exe.png'])('%s は、すぐ開く', async (name) => {
    const path = await make(name)
    expect(await opener()(path, false)).toBe('opened')
    expect(opened).toEqual([path])
  })

  it.each(['道具.exe', '道具.EXE', '準備.bat', '準備.cmd', '計算.ps1', '計算.js', '入れる.msi', '近道.lnk', '資料.pdf.scr', '設定.reg'])(
    'T1-27 %s は、確認するまで動かさない',
    async (name) => {
      const path = await make(name)
      expect(await opener()(path, false)).toBe('confirm')
      expect(opened).toEqual([])
      expect(await opener()(path, true)).toBe('opened')
      expect(opened).toEqual([path])
    }
  )

  it('T1-16 消されたファイルは、見つからないと分かる', async () => {
    expect(await opener()(join(folder, '消えた.docx'), false)).toBe('missing')
    expect(await opener()(join(folder, '消えた.exe'), false)).toBe('missing')
    expect(opened).toEqual([])
  })

  it('一覧にないファイルは開かない', async () => {
    expect(await opener()(await make('一覧にない.txt'), true)).toBe('failed')
    expect(opened).toEqual([])
  })

  it('開けなかったときは、失敗と分かる', async () => {
    expect(await opener('開くアプリがありません')(await make('資料.xyz'), false)).toBe('failed')
  })
})
