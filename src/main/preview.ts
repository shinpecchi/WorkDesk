import { randomUUID } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { open } from 'node:fs/promises'
import { extname } from 'node:path'
import { Readable } from 'node:stream'
import type { ReadableStream } from 'node:stream/web'
import { previewScheme, type Preview } from '../shared/files'
import { errorCode } from './errorCode'

/** 文章は、大きくてもこの大きさ（バイト）までしか読まない */
const textLimit = 128 * 1024

/** HTMLなども、動かさずに文字として出す */
const textTypes = new Set(
  (
    'txt md csv tsv log json jsonl xml html htm css scss js mjs cjs ts tsx jsx vue py rb php java kt c h cpp hpp cs go rs swift ' +
    'sh bat cmd ps1 ini cfg conf toml yml yaml sql srt vtt tex ino'
  ).split(' ')
)

const imageTypes: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  avif: 'image/avif',
  bmp: 'image/bmp',
  ico: 'image/x-icon',
  svg: 'image/svg+xml'
}

/** 先頭だけを読む。オンラインのみのファイルは、ここで初めてダウンロードされる */
async function readHead(path: string, limit: number): Promise<{ bytes: Buffer; more: boolean }> {
  const file = await open(path, 'r')
  try {
    const buffer = Buffer.alloc(limit + 1)
    let length = 0
    while (length < buffer.length) {
      const { bytesRead } = await file.read(buffer, length, buffer.length - length, length)
      if (bytesRead === 0) break
      length += bytesRead
    }
    return { bytes: buffer.subarray(0, Math.min(length, limit)), more: length > limit }
  } finally {
    await file.close()
  }
}

/** 文字の形（文字コード）を見分けて文章にする。文章でなければ null */
function decode(bytes: Buffer, more: boolean): string | null {
  const read = (encoding: string, fatal = true) => {
    try {
      // 途中で切ったときは、最後の欠けた文字を捨てる
      return new TextDecoder(encoding, { fatal }).decode(bytes, { stream: more })
    } catch {
      return null
    }
  }
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return read('utf-16le')
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return read('utf-16be')
  if (bytes.includes(0)) return null
  return read('utf-8') ?? read('shift_jis') ?? read('utf-8', false)
}

export function createPreview(isListed: (path: string) => boolean) {
  /** 画面から読んでよい、今見ているファイル1つだけ */
  let shown: { url: string; path: string; type: string } | undefined

  const share = (path: string, type: string) => {
    shown = { url: `${previewScheme}://preview/${randomUUID()}`, path, type }
    return shown.url
  }

  return {
    async open(path: string): Promise<Preview> {
      shown = undefined
      if (!isListed(path)) return { kind: 'missing' }
      const kind = extname(path).slice(1).toLowerCase()
      const image = Object.hasOwn(imageTypes, kind) ? imageTypes[kind] : undefined
      if (!image && kind !== 'pdf' && !textTypes.has(kind)) return { kind: 'unsupported' }
      try {
        if (image) {
          await readHead(path, 1) // 読めるかどうかを先に確かめる
          return { kind: 'image', url: share(path, image) }
        }
        if (kind === 'pdf') {
          const { bytes } = await readHead(path, 1024)
          return bytes.includes('%PDF-') ? { kind: 'pdf', url: share(path, 'application/pdf') } : { kind: 'unsupported' }
        }
        const { bytes, more } = await readHead(path, textLimit)
        const text = decode(bytes, more)
        return text === null ? { kind: 'unsupported' } : { kind: 'text', text, truncated: more }
      } catch (error) {
        return { kind: errorCode(error) === 'ENOENT' ? 'missing' : 'unreadable' }
      }
    },

    /** 画像とPDFの中身を渡す */
    async respond(url: string): Promise<Response> {
      if (!shown || url.split('#')[0] !== shown.url) return new Response(null, { status: 404 })
      const body = Readable.toWeb(createReadStream(shown.path)) as ReadableStream<Uint8Array>
      return new Response(body as unknown as BodyInit, {
        headers: { 'content-type': shown.type, 'x-content-type-options': 'nosniff', 'cache-control': 'no-store' }
      })
    }
  }
}
