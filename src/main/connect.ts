import { app, BrowserWindow, dialog, ipcMain, protocol, type IpcMainInvokeEvent, type OpenDialogOptions } from 'electron'
import { channels, type StoreNotice } from '../shared/api'
import { previewScheme } from '../shared/files'
import { createFileList } from './fileList'
import { createPreview } from './preview'
import { createQuickLook, launchQuickLook } from './quickLook'
import type { Store } from './store'

/** 選ぶ窓を出す。やめたら undefined */
async function pick(event: IpcMainInvokeEvent, options: OpenDialogOptions): Promise<string | undefined> {
  const window = BrowserWindow.fromWebContents(event.sender)
  if (!window) return undefined
  const { canceled, filePaths } = await dialog.showOpenDialog(window, options)
  return canceled ? undefined : filePaths[0]
}

/** 画面から頼まれることと、main側の処理をつなぐ。ここにないことは、画面からはできない */
export function connect(store: Store, notice: StoreNotice): { stop(): void } {
  const list = createFileList(store, (event) => {
    for (const window of BrowserWindow.getAllWindows()) window.webContents.send(channels.list, event)
  })
  const preview = createPreview(list.has)
  const quickLook = createQuickLook(store, list.has, {
    platform: process.platform,
    env: process.env,
    desktop: app.getPath('desktop'),
    launch: launchQuickLook
  })
  const openLast = () => {
    const folder = list.last()
    if (folder !== null) void list.open(folder)
    return folder !== null
  }

  ipcMain.handle(channels.getStoreNotice, () => notice)

  ipcMain.handle(channels.openLastFolder, openLast)
  ipcMain.handle(channels.reloadFolder, () => void openLast())
  ipcMain.handle(channels.chooseFolder, async (event) => {
    const folder = await pick(event, {
      title: '見たいフォルダを選ぶ',
      defaultPath: list.last() ?? app.getPath('documents'),
      properties: ['openDirectory']
    })
    if (folder) void list.open(folder)
  })

  ipcMain.handle(channels.preview, (_, path: unknown) => preview.open(String(path)))
  protocol.handle(previewScheme, (request) => preview.respond(request.url))

  ipcMain.handle(channels.quickLookState, quickLook.state)
  ipcMain.handle(channels.openQuickLook, (_, path: unknown) => quickLook.open(String(path)))
  ipcMain.handle(channels.chooseQuickLook, async (event) => {
    const exe = await pick(event, {
      title: 'QuickLook.exe を選ぶ',
      filters: [{ name: 'QuickLook.exe', extensions: ['exe'] }],
      properties: ['openFile']
    })
    return exe ? quickLook.use(exe) : quickLook.state()
  })

  return { stop: list.stop }
}
