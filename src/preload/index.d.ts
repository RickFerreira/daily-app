import { ElectronAPI } from '@electron-toolkit/preload'

declare global {
  interface Window {
    electron: ElectronAPI
    api: {
      createIssue: (link: string) => Promise<number>
    }
  }
}
