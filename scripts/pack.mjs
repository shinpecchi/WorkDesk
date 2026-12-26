/**
 * そのまま開けるアプリを release/Workdesk に作る（先に npm run build が必要）。
 * Electron本体の写しに、Workdeskのコードを添えるだけ。動かしたOS用のものができる。
 */
import { cp, mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { dirname, join } from 'node:path'

const electron = 'node_modules/electron'
const target = 'release/Workdesk'
if (existsSync(target)) throw new Error(`${target} がすでにあります。別の場所へ移してから、もう一度実行してください`)
if (!existsSync('out/main/index.js')) throw new Error('先に npm run build を実行してください')

const program = (await readFile(join(electron, 'path.txt'), 'utf8')).trim()
if (dirname(program) !== '.') throw new Error('このOSには対応していません')

await mkdir('release', { recursive: true })
await cp(join(electron, 'dist'), target, {
  recursive: true,
  filter: (path) => !path.endsWith('default_app.asar') // Electronの見本の画面は入れない
})
await rename(join(target, program), join(target, program.replace('electron', 'Workdesk')))

const app = join(target, 'resources', 'app')
await cp('out', join(app, 'out'), { recursive: true })
const { name, version, type, main } = JSON.parse(await readFile('package.json', 'utf8'))
await writeFile(join(app, 'package.json'), JSON.stringify({ name, version, type, main }, null, 2))
console.log(`${target} を作りました`)
