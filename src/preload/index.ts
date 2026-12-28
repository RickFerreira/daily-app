import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron'
import { API_METHODS, type Api } from '../shared/api'
import type { AppEvent } from '../shared/types'

const api = Object.fromEntries(
  API_METHODS.map((name) => [
    name,
    (...args: unknown[]) => ipcRenderer.invoke(`api:${name}`, ...args)
  ])
) as unknown as Api

const events = {
  on(cb: (ev: AppEvent) => void): () => void {
    const listener = (_: IpcRendererEvent, ev: AppEvent): void => cb(ev)
    ipcRenderer.on('app:event', listener)
    return () => ipcRenderer.removeListener('app:event', listener)
  },
  onPopupChanged(cb: () => void): () => void {
    const listener = (): void => cb()
    ipcRenderer.on('popup:changed', listener)
    return () => ipcRenderer.removeListener('popup:changed', listener)
  }
}

contextBridge.exposeInMainWorld('api', api)
contextBridge.exposeInMainWorld('events', events)

export type Events = typeof events
