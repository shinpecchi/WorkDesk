import { contextBridge, ipcRenderer } from 'electron'
import { channels, type WorkdeskApi } from '../shared/api'

const api: WorkdeskApi = {
  getVersion: () => ipcRenderer.invoke(channels.getVersion),
  getStoreNotice: () => ipcRenderer.invoke(channels.getStoreNotice)
}

contextBridge.exposeInMainWorld('workdesk', api)
