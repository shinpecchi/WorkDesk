/**
 * そのまま開けるアプリを release/Workdesk に作る（先に npm run build が必要）。
 * Electron本体の写しに、Workdeskのコードを添えるだけ。動かしたOS用のものができる。
 * 公開するときは、版の番号を WORKDESK_VERSION で渡す。
 */
import { cp, mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { Data, NtExecutable, NtExecutableResource, Resource } from 'resedit'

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
const renamed = join(target, program.replace('electron', 'Workdesk'))
await rename(join(target, program), renamed)

const app = join(target, 'resources', 'app')
await cp('out', join(app, 'out'), { recursive: true })
const { name, version: draft, type, main } = JSON.parse(await readFile('package.json', 'utf8'))
const version = process.env.WORKDESK_VERSION || draft
await writeFile(join(app, 'package.json'), JSON.stringify({ name, version, type, main }, null, 2))
if (renamed.endsWith('.exe')) await brand(renamed, version)
console.log(`${target} を作りました`)

/** exeのアイコンと名前を、ElectronのものからWorkdeskのものに替える。明暗で切り替えられないので、枠のある明るい画面用を使う */
async function brand(path, version) {
  const exe = NtExecutable.from(await readFile(path), { ignoreCert: true })
  const resources = NtExecutableResource.from(exe)
  const icons = Data.IconFile.from(await readFile('assets/icon/light.ico')).icons.map((icon) => icon.data)
  const [group] = Resource.IconGroupEntry.fromEntries(resources.entries)
  const [info] = Resource.VersionInfo.fromEntries(resources.entries)
  if (!group || !info) throw new Error('exeのアイコンか名前の情報が見つかりません')
  Resource.IconGroupEntry.replaceIconsForResource(resources.entries, group.id, group.lang, icons)
  for (const language of info.getAllLanguagesForStringValues()) {
    info.setStringValues(language, { ProductName: 'Workdesk', FileDescription: 'Workdesk', InternalName: 'Workdesk', OriginalFilename: 'Workdesk.exe' })
    info.setFileVersion(version, language.lang)
    info.setProductVersion(version, language.lang)
  }
  info.outputToResourceEntries(resources.entries)
  resources.outputResource(exe)
  await writeFile(path, Buffer.from(exe.generate()))
}
