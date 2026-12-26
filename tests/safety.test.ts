import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

/** 完全に消す命令。import の書き方が違っても見つけられるよう、名前だけで調べる */
const forbidden = /\b(unlink|unlinkSync|rm|rmSync|rmdir|rmdirSync|rimraf|deleteFile)\b\s*[(,}]/

function findForbidden(code: string): string | undefined {
  return code.match(forbidden)?.[1]
}

const sources = readdirSync('src', { recursive: true, encoding: 'utf8' })
  .filter((name) => /\.tsx?$/.test(name))
  .map((name) => join('src', name))

describe('S-08 完全に消す命令が使われていない', () => {
  it.each(["fs.unlink(path)", "await rm(path, { force: true })", "import { rm, stat } from 'node:fs'", 'import { stat, rmSync } from "fs"'])(
    '調べる仕組みが見つけられる: %s',
    (code) => expect(findForbidden(code)).toBeDefined()
  )

  it('調べるファイルが1つ以上ある', () => expect(sources.length).toBeGreaterThan(0))

  it.each(sources)('%s', (file) => {
    expect(findForbidden(readFileSync(file, 'utf8'))).toBeUndefined()
  })
})

describe('画面側からファイルに直接触れない', () => {
  const main = readFileSync('src/main/index.ts', 'utf8')
  it.each(['contextIsolation: true', 'nodeIntegration: false', 'sandbox: true'])('%s', (setting) => {
    expect(main).toContain(setting)
  })
})
