import type { Dirent, Stats } from 'node:fs'
import { lstat, readdir, stat } from 'node:fs/promises'
import { join, relative } from 'node:path'
import type { FileEntry, ScanResult } from '../shared/files'
import { errorCode } from './errorCode'

/**
 * フォルダの中のファイルを、読めた分から少しずつ知らせる。
 * 読むのは名前、更新日、大きさだけ。中身は読まない（OneDriveのダウンロードを始めさせないため）。
 */

/** 読む操作。テストで「読めないフォルダ」や「遅い場所」を試せるように分けてある */
export interface ScanIo {
  list(path: string): Promise<Dirent[]>
  info(path: string): Promise<Stats>
  isLink(path: string): Promise<boolean>
}

export const diskScanIo: ScanIo = {
  list: (path) => readdir(path, { withFileTypes: true }),
  info: (path) => stat(path),
  isLink: async (path) => (await lstat(path)).isSymbolicLink()
}

export interface ScanOptions {
  onBatch(files: FileEntry[]): void
  signal?: AbortSignal | undefined
  io?: ScanIo | undefined
}

/** 最初は早く見せるため少なめ、その後はまとめて送る */
const firstBatch = 100
const nextBatch = 500
/** 件数がたまらなくても、この間隔（ミリ秒）で送る */
const interval = 100
/** 同時に調べる数 */
const workers = 32

const isGone = (error: unknown) => ['ENOENT', 'ENOTDIR'].includes(errorCode(error))

export async function scanFolder(root: string, { onBatch, signal, io = diskScanIo }: ScanOptions): Promise<ScanResult> {
  let waiting: FileEntry[] = []
  let count = 0
  const skipped: string[] = []
  const folders = [root]

  const send = () => {
    if (waiting.length === 0 || signal?.aborted) return
    const files = waiting
    waiting = []
    count += files.length
    onBatch(files)
  }

  /** 途中で消えたものは黙って飛ばし、読めないものは後で知らせる */
  const skip = (path: string, error: unknown) => {
    if (!isGone(error)) skipped.push(path)
  }

  const check = async (entry: Dirent, parent: string, folder: string) => {
    const path = join(parent, entry.name)
    if (entry.isDirectory()) {
      folders.push(path)
      return
    }
    try {
      const info = await io.info(path)
      if (info.isDirectory()) {
        // リンクのフォルダに入ると、同じ場所を回り続けることがある
        if (!(await io.isLink(path))) folders.push(path)
      } else if (info.isFile()) {
        waiting.push({ path, name: entry.name, folder, size: info.size, modifiedAt: info.mtimeMs })
        if (waiting.length >= (count === 0 ? firstBatch : nextBatch)) send()
      }
    } catch (error) {
      skip(path, error)
    }
  }

  const timer = setInterval(send, interval)
  try {
    // 調べている間に見つけたフォルダも、後ろに足して順に読む
    for (const parent of folders) {
      if (signal?.aborted) break
      let entries: Dirent[]
      try {
        entries = await io.list(parent)
      } catch (error) {
        if (parent === root) return { state: isGone(error) ? 'missing' : 'unreadable' }
        skip(parent, error)
        continue
      }
      const folder = relative(root, parent)
      const rest = entries.values()
      const work = async () => {
        for (const entry of rest) {
          if (signal?.aborted) return
          await check(entry, parent, folder)
        }
      }
      await Promise.all(Array.from({ length: Math.min(workers, entries.length) }, work))
    }
    if (signal?.aborted) return { state: 'stopped' }
    send()
    return { state: 'done', count, skipped }
  } finally {
    clearInterval(timer)
  }
}
