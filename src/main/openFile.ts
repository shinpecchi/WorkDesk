import { access } from 'node:fs/promises'
import { basename } from 'node:path'
import type { OpenResult } from '../shared/files'

/** 開くと、パソコンの中で動き出したり、設定を変えたりする種類 */
const runs = new Set(
  (
    'exe com scr pif cpl msi msp msix msixbundle appx appxbundle appinstaller application appref-ms gadget ' +
    'bat cmd ps1 vb vbs vbe js jse ws wsf wsh wsc sct hta msc jar py pyw pyz rb pl sh command ' +
    'lnk url scf inf reg chm hlp diagcab settingcontent-ms library-ms search-ms xll iso img vhd vhdx'
  ).split(' ')
)

/** Windowsは名前の最後の点と空白を無視するので、除いてから見る */
const kindOf = (path: string) => /\.([^.]+)$/.exec(basename(path).replace(/[. ]+$/, ''))?.[1]?.toLowerCase() ?? ''

/** openPath は、開けなければ理由の文字を返す（Electronの shell.openPath と同じ） */
export function createOpener(isListed: (path: string) => boolean, openPath: (path: string) => Promise<string>) {
  return async (path: string, confirmed: boolean): Promise<OpenResult> => {
    if (!isListed(path)) return 'failed'
    if (!(await access(path).then(() => true, () => false))) return 'missing'
    if (runs.has(kindOf(path)) && !confirmed) return 'confirm'
    return (await openPath(path)) === '' ? 'opened' : 'failed'
  }
}
