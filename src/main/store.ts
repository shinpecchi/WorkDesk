import { access, mkdir, open, readFile, rename } from 'node:fs/promises'
import { join } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'
import type { StoreNotice } from '../shared/api'
import { emptyData, parseData, type WorkdeskData } from '../shared/data'

/**
 * 保存データの読み書き。
 * 別名で全部書いてから入れ替えるので、途中で止まっても、前の内容か新しい内容のどちらかが残る。
 * 壊れたファイルは消さず、名前を変えて残す。
 */

/** 書き込みの操作。テストで「途中で止まる」を試せるように分けてある */
export interface StoreIo {
  write(path: string, text: string): Promise<void>
  replace(from: string, to: string): Promise<void>
}

const errorCode = (error: unknown) => (error as NodeJS.ErrnoException).code ?? ''

export const diskIo: StoreIo = {
  async write(path, text) {
    const file = await open(path, 'w')
    try {
      await file.writeFile(text, 'utf8')
      await file.sync() // 入れ替える前に、ディスクまで書き終える
    } finally {
      await file.close()
    }
  },
  async replace(from, to) {
    for (let tries = 1; ; tries++) {
      try {
        return await rename(from, to)
      } catch (error) {
        // Windowsでは、ウイルス対策ソフトなどが一瞬つかんでいて失敗することがある
        if (tries >= 6 || !['EPERM', 'EACCES', 'EBUSY'].includes(errorCode(error))) throw error
        await wait(tries * 30)
      }
    }
  }
}

type Loaded = { state: 'ok'; data: WorkdeskData; text: string } | { state: 'missing' | 'broken' | 'tooNew' }

/** 読めないとき（許可がない、使用中など）は、壊れているとは決めつけずエラーにする */
async function load(path: string): Promise<Loaded> {
  let bytes: Buffer
  try {
    bytes = await readFile(path)
  } catch (error) {
    if (errorCode(error) === 'ENOENT') return { state: 'missing' }
    throw error
  }
  try {
    const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
    const result = parseData(JSON.parse(text))
    return result.ok ? { state: 'ok', data: result.data, text } : { state: result.reason }
  } catch {
    return { state: 'broken' }
  }
}

export class Store {
  #data: WorkdeskData
  #queue: Promise<unknown> = Promise.resolve()
  readonly #files: StoreFiles
  readonly #writable: boolean

  constructor(files: StoreFiles, data: WorkdeskData, writable: boolean) {
    this.#files = files
    this.#data = data
    this.#writable = writable
  }

  get data(): WorkdeskData {
    return this.#data
  }

  /** 今のデータをもとに新しいデータを作り、保存する。保存できたときだけ、覚えている内容も変わる */
  update(change: (data: WorkdeskData) => WorkdeskData): Promise<WorkdeskData> {
    const result = this.#queue.then(async () => {
      if (!this.#writable) throw new Error('保存データを守るため、書き込みを止めています')
      const next = change(structuredClone(this.#data))
      if (!parseData(next).ok) throw new Error('保存データの形が正しくありません')
      await this.#files.save(next)
      this.#data = next
      return next
    })
    this.#queue = result.catch(() => undefined) // 1回失敗しても、次の保存はできる
    return result
  }

  /** 頼まれた保存が、失敗も含めて全部終わるまで待つ */
  async settled(): Promise<void> {
    await this.#queue
  }
}

class StoreFiles {
  readonly #dir: string
  readonly #io: StoreIo
  readonly main: string
  readonly previous: string

  constructor(dir: string, io: StoreIo) {
    this.#dir = dir
    this.#io = io
    this.main = join(dir, 'workdesk.json')
    this.previous = join(dir, 'workdesk.previous.json')
  }

  async save(data: WorkdeskData): Promise<void> {
    await mkdir(this.#dir, { recursive: true })
    await this.#io.write(`${this.main}.tmp`, JSON.stringify(data, null, 2))
    const old = await load(this.main)
    if (old.state === 'tooNew') throw new Error('新しいWorkdeskで作った保存データがあります')
    // 正しく読めるものだけを1つ前の版にする。壊れたもので、無事な版を上書きしない
    if (old.state === 'ok') await this.#put(this.previous, old.text)
    if (old.state === 'broken') await this.setAside(this.main)
    await this.#io.replace(`${this.main}.tmp`, this.main)
  }

  /** 1つ前の版から本体を作り直す */
  async restore(text: string): Promise<void> {
    await this.#put(this.main, text)
  }

  /** 壊れたファイルを、名前を変えて残す */
  async setAside(path: string): Promise<void> {
    const stamp = new Date().toISOString().replace(/[:.]/g, '-')
    for (let n = 1; ; n++) {
      const to = path.replace(/\.json$/, `.broken-${stamp}-${n}.json`)
      const free = await access(to).then(() => false, () => true)
      if (free) return this.#io.replace(path, to)
    }
  }

  async #put(path: string, text: string): Promise<void> {
    await this.#io.write(`${path}.tmp`, text)
    await this.#io.replace(`${path}.tmp`, path)
  }
}

export async function openStore(dir: string, io: StoreIo = diskIo): Promise<{ store: Store; notice: StoreNotice }> {
  const files = new StoreFiles(dir, io)
  const start = (notice: StoreNotice, data = emptyData(), writable = true) => ({ store: new Store(files, data, writable), notice })

  try {
    const main = await load(files.main)
    if (main.state === 'ok') return start('none', main.data)
    if (main.state === 'tooNew') return start('tooNew', emptyData(), false)

    const previous = await load(files.previous)
    if (previous.state === 'tooNew') return start('tooNew', emptyData(), false)
    if (main.state === 'missing' && previous.state === 'missing') return start('none')

    if (main.state === 'broken') await files.setAside(files.main)
    if (previous.state === 'ok') {
      await files.restore(previous.text)
      return start('recovered', previous.data)
    }
    if (previous.state === 'broken') await files.setAside(files.previous)
    return start('broken')
  } catch (error) {
    console.error('保存データを開けませんでした', errorCode(error))
    return start('unreadable', emptyData(), false)
  }
}
