import { mkdir, mkdtemp, open, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createPreview } from '../src/main/preview'

let dir: string
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'workdesk-preview-'))
})
afterEach(() => rm(dir, { recursive: true, force: true }))

const put = async (name: string, content: string | Uint8Array) => {
  await writeFile(join(dir, name), content)
  return join(dir, name)
}
const show = (path: string, isListed = () => true) => createPreview(isListed).open(path)
const text = (value: string, truncated = false) => ({ kind: 'text', text: value, truncated })
/** 「日本」を、それぞれの文字の形で書いたもの */
const sjis = new Uint8Array([0x93, 0xfa, 0x96, 0x7b])
const utf16 = new Uint8Array([0xff, 0xfe, 0xe5, 0x65, 0x2c, 0x67])

describe('文章', () => {
  it('T1-10 中身をそのまま返す', async () => {
    expect(await show(await put('お知らせ.txt', '次回の資料\n1. 作るもの'))).toEqual(text('次回の資料\n1. 作るもの'))
    expect(await show(await put('空.md', ''))).toEqual(text(''))
  })

  it('昔のWindowsの文字の形も読める', async () => {
    expect(await show(await put('sjis.txt', sjis))).toEqual(text('日本'))
    expect(await show(await put('utf16.csv', utf16))).toEqual(text('日本'))
    expect(await show(await put('bom.txt', '\ufeff日本'))).toEqual(text('日本'))
  })

  it('HTMLは、動かさずに文字として返す', async () => {
    const html = '<script>alert(1)</script>'
    expect(await show(await put('見本.HTML', html))).toEqual(text(html))
  })

  it('T1-12 100MBを超えても、最初の部分だけをすぐ返す', async () => {
    const path = await put('大きい.log', 'あ'.repeat(100_000))
    const file = await open(path, 'r+')
    await file.truncate(110 * 1024 * 1024)
    await file.close()
    const start = performance.now()
    const result = await show(path)
    expect(performance.now() - start).toBeLessThan(1000)
    expect(result).toMatchObject({ kind: 'text', truncated: true })
    // 途中で切れた文字が、文字化けとして残らない
    expect(result.kind === 'text' && /^あ+$/.test(result.text)).toBe(true)
  })

  it('名前だけ文章で、中身が違うものは出さない', async () => {
    expect(await show(await put('偽物.txt', new Uint8Array([1, 0, 2, 0, 3])))).toEqual({ kind: 'unsupported' })
  })
})

describe('画像とPDF', () => {
  it('T1-10 画面から読むための行き先を返し、そこから中身を読める', async () => {
    const preview = createPreview(() => true)
    const image = await preview.open(await put('回路図.PNG', 'image'))
    if (image.kind !== 'image') throw new Error('画像になっていません')
    const response = await preview.respond(image.url)
    expect([response.status, response.headers.get('content-type'), await response.text()]).toEqual([200, 'image/png', 'image'])

    const pdf = await preview.open(await put('資料.pdf', '%PDF-1.7 見本'))
    if (pdf.kind !== 'pdf') throw new Error('PDFになっていません')
    expect((await preview.respond(`${pdf.url}#toolbar=0`)).headers.get('content-type')).toBe('application/pdf')
    // 前に見たファイルや、でたらめな行き先は読めない
    expect((await preview.respond(image.url)).status).toBe(404)
    expect((await preview.respond('workdesk-file://preview/../../x')).status).toBe(404)
  })

  it('中身がPDFではないものは出さない', async () => {
    expect(await show(await put('偽物.pdf', 'text'))).toEqual({ kind: 'unsupported' })
  })
})

describe('出せないもの', () => {
  it.each(['活動の予定.docx', '材料.xlsx', 'README', '.gitignore', '写真.heic'])('T1-11 対応していない種類: %s', async (name) => {
    expect(await show(await put(name, 'x'))).toEqual({ kind: 'unsupported' })
  })

  it('T1-14 消えたファイルと、読めないものを区別する', async () => {
    expect(await show(join(dir, 'ない.txt'))).toEqual({ kind: 'missing' })
    await mkdir(join(dir, 'フォルダ.txt'))
    expect(await show(join(dir, 'フォルダ.txt'))).toEqual({ kind: 'unreadable' })
  })

  it('一覧にない場所は読まない', async () => {
    expect(await show(await put('秘密.txt', 'x'), () => false)).toEqual({ kind: 'missing' })
  })
})

it('T1-22 見ても、中身と更新日が変わらない', async () => {
  const path = await put('a.txt', 'abc')
  const before = (await stat(path)).mtimeMs
  await show(path)
  expect([(await stat(path)).mtimeMs, await readFile(path, 'utf8')]).toEqual([before, 'abc'])
})
