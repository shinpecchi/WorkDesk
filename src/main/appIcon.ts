import { nativeTheme, type BrowserWindow } from 'electron'
import dark from '../../assets/icon/dark.ico?asset'
import light from '../../assets/icon/light.ico?asset'

/** ウィンドウとタスクバーのアイコンを、Windowsの明暗の設定に合わせて切り替える */
export function followTheme(window: BrowserWindow): void {
  if (process.platform !== 'win32') return // .ico はWindowsだけで使える
  const apply = () => window.setIcon(nativeTheme.shouldUseDarkColorsForSystemIntegratedUI ? dark : light)
  apply()
  nativeTheme.on('updated', apply)
  window.once('closed', () => nativeTheme.off('updated', apply))
}
