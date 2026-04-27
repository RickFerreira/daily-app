import { contextBridge, ipcRenderer } from 'electron'
import { electronAPI } from '@electron-toolkit/preload'

const api = {
  createIssue: (link: string) => ipcRenderer.invoke('create-issue', link),
  getIssues: () => ipcRenderer.invoke('get-issues'),
  saveDailyLog: (log: { issueId: number; minutos: number; mensagem: string }) =>
    ipcRenderer.invoke('save-daily-log', log),
  getIssueLogs: (issueId: number) => ipcRenderer.invoke('get-issue-logs', issueId),
  deleteIssue: (id: number) => ipcRenderer.invoke('delete-issue', id),
  updateIssue: (data: { id: number; link: string }) => ipcRenderer.invoke('update-issue', data),
  deleteLog: (id: number) => ipcRenderer.invoke('delete-log', id),
  updateLog: (data: { id: number; data: string; minutos: number; mensagem: string }) =>
    ipcRenderer.invoke('update-log', data)
}

if (process.contextIsolated) {
  try {
    contextBridge.exposeInMainWorld('electron', electronAPI)
    contextBridge.exposeInMainWorld('api', api)
  } catch (error) {
    console.error(error)
  }
} else {
  // @ts-ignore (define in dts)
  window.electron = electronAPI
  // @ts-ignore (define in dts)
  window.api = api
}
