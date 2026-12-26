import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron'
import { channels, type WorkdeskApi } from '../shared/api'
import type { ListEvent } from '../shared/files'

const api: WorkdeskApi = {
  getStoreNotice: () => ipcRenderer.invoke(channels.getStoreNotice),
  openLastFolder: () => ipcRenderer.invoke(channels.openLastFolder),
  chooseFolder: () => ipcRenderer.invoke(channels.chooseFolder),
  reloadFolder: () => ipcRenderer.invoke(channels.reloadFolder),
  onList: (listener) => {
    const receive = (_: IpcRendererEvent, event: ListEvent) => listener(event)
    ipcRenderer.on(channels.list, receive)
    return () => void ipcRenderer.off(channels.list, receive)
  },
  preview: (path) => ipcRenderer.invoke(channels.preview, path),
  quickLookState: () => ipcRenderer.invoke(channels.quickLookState),
  openQuickLook: (path) => ipcRenderer.invoke(channels.openQuickLook, path),
  chooseQuickLook: () => ipcRenderer.invoke(channels.chooseQuickLook)
}

contextBridge.exposeInMainWorld('workdesk', api)
