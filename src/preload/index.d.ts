import { ElectronAPI } from '@electron-toolkit/preload'

export interface TimeLog {
  id: number
  issue_id: number
  data: string
  minutos_gastos: number
  descricao_atividade: string
}

declare global {
  interface Window {
    electron: ElectronAPI
    api: {
      createIssue: (link: string) => Promise<number>
      getIssues: () => Promise<IssueData[]>
      saveDailyLog: (log: {
        issueId: number
        minutos: number
        mensagem: string
      }) => Promise<boolean>
      getIssueLogs: (issueId: number) => Promise<TimeLog[]>
    }
  }
}
