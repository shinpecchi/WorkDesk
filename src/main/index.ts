import { app, BrowserWindow, dialog, ipcMain, protocol } from 'electron'
import { join } from 'node:path'
import { channels } from '../shared/api'
import { previewScheme } from '../shared/files'
import { followTheme } from './appIcon'
import { createFileList } from './fileList'
import { createPreview } from './preview'
import { createQuickLook, launchQuickLook } from './quickLook'
import { openStore } from './store'

// 画像とPDFを画面に渡すための、アプリの中だけの行き先
protocol.registerSchemesAsPrivileged([{ scheme: previewScheme, privileges: { standard: true, secure: true, stream: true } }])

function createWindow(): void {
  const window = new BrowserWindow({
    width: 1100,
    height: 720,
    minWidth: 720,
    minHeight: 480,
    title: 'Workdesk',
    show: false,
    autoHideMenuBar: true,
    webPreferences: {
      preload: join(import.meta.dirname, '../preload/index.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      // つづり確認の辞書を外から取りに行かせない
      spellcheck: false
    }
  })

  followTheme(window)
  window.once('ready-to-show', () => window.show())

  // アプリの画面が、別のページに切り替わったり新しい窓を開いたりするのを止める
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  window.webContents.on('will-navigate', (event) => event.preventDefault())
  // PDFの中のリンクから、外のページを開かせない。chrome-extension はPDFを描く標準の部品
  window.webContents.on('will-frame-navigate', (event) => {
    if (event.isMainFrame || ![`${previewScheme}:`, 'chrome-extension:'].includes(new URL(event.url).protocol)) event.preventDefault()
  })

  const devUrl = process.env['ELECTRON_RENDERER_URL']
  if (!app.isPackaged && devUrl) {
    void window.loadURL(devUrl)
  } else {
    void window.loadFile(join(import.meta.dirname, '../renderer/index.html'))
  }
}

// 2つ同時に動くと、保存データを互いに上書きしてしまうため、1つだけにする
if (app.requestSingleInstanceLock()) {
  app.on('second-instance', () => {
    const [window] = BrowserWindow.getAllWindows()
    if (window?.isMinimized()) window.restore()
    window?.focus()
  })

  void app.whenReady().then(async () => {
    const { store, notice } = await openStore(join(app.getPath('userData'), 'data'))
    ipcMain.handle(channels.getStoreNotice, () => notice)

    const list = createFileList(store, (event) => {
      for (const window of BrowserWindow.getAllWindows()) window.webContents.send(channels.list, event)
    })
    const openLast = () => {
      const folder = list.last()
      if (folder !== null) void list.open(folder)
      return folder !== null
    }
    ipcMain.handle(channels.openLastFolder, openLast)
    ipcMain.handle(channels.reloadFolder, () => void openLast())
    ipcMain.handle(channels.chooseFolder, async (event) => {
      const window = BrowserWindow.fromWebContents(event.sender)
      if (!window) return
      const { canceled, filePaths } = await dialog.showOpenDialog(window, {
        title: '見たいフォルダを選ぶ',
        defaultPath: list.last() ?? app.getPath('documents'),
        properties: ['openDirectory']
      })
      const [folder] = filePaths
      if (!canceled && folder) void list.open(folder)
    })
    app.on('window-all-closed', list.stop)

    // 保存の途中で終わると、最後の変更を忘れてしまうため、書き終えてから終わる
    let saved = false
    app.on('will-quit', (event) => {
      if (saved) return
      event.preventDefault()
      void store.settled().then(() => {
        saved = true
        // 止めた処理が済む前に頼むと無視されるので、1つ後に回す
        setImmediate(() => app.quit())
      })
    })

    const preview = createPreview(list.has)
    ipcMain.handle(channels.preview, (_, path: unknown) => preview.open(String(path)))
    const quickLook = createQuickLook(store, list.has, {
      platform: process.platform,
      env: process.env,
      desktop: app.getPath('desktop'),
      launch: launchQuickLook
    })
    ipcMain.handle(channels.quickLookState, quickLook.state)
    ipcMain.handle(channels.openQuickLook, (_, path: unknown) => quickLook.open(String(path)))
    ipcMain.handle(channels.chooseQuickLook, async (event) => {
      const window = BrowserWindow.fromWebContents(event.sender)
      if (!window) return quickLook.state()
      const { canceled, filePaths } = await dialog.showOpenDialog(window, {
        title: 'QuickLook.exe を選ぶ',
        filters: [{ name: 'QuickLook.exe', extensions: ['exe'] }],
        properties: ['openFile']
      })
      const [exe] = filePaths
      return !canceled && exe ? quickLook.use(exe) : quickLook.state()
    })
    protocol.handle(previewScheme, (request) => preview.respond(request.url))

    createWindow()
    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow()
    })
  })
} else {
  app.quit()
}

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
