import type {
  Issue,
  IssueInput,
  Meeting,
  NavRequest,
  PendingStatus,
  PomodoroMode,
  PopupPayload,
  Reminder,
  ScheduleBlock,
  Settings,
  StatsData,
  StatusInput,
  StatusRecord,
  TimerState,
  WorkSession
} from './types'

export interface StatusPrep {
  form: StatusInput
  computedMinutes: number
  sessions: WorkSession[]
  recent: StatusRecord[]
  hasDraft: boolean
  title: string
  cor: string
}

export interface DailyPrep {
  lastDay: string | null
  lastStatuses: StatusRecord[]
  today: { label: string; cor: string; minutes: number; percentual: string; next_step: string }[]
}

export interface OnboardingInput {
  settings: Partial<Settings>
  blocks: Omit<ScheduleBlock, 'id'>[]
  meetings: Omit<Meeting, 'id'>[]
  reminders: { id: number; ativo: boolean }[]
}

/** Contrato entre renderer e main. Cada método vira um canal `api:<nome>` no IPC. */
export interface Api {
  // configurações
  getSettings(): Promise<Settings>
  saveSettings(patch: Partial<Settings>): Promise<Settings>
  completeOnboarding(input: OnboardingInput): Promise<void>
  clockOffset(): Promise<number>
  // issues
  listIssues(includeArchived?: boolean): Promise<Issue[]>
  saveIssue(input: IssueInput): Promise<Issue>
  patchIssue(id: number, patch: Partial<Issue>): Promise<void>
  deleteIssue(id: number): Promise<void>
  issueTotals(): Promise<Record<number, number>>
  // cronômetro
  getTimer(): Promise<TimerState>
  toggleIssue(id: number): Promise<void>
  startIssue(id: number): Promise<void>
  stopIssue(id: number): Promise<void>
  pauseAll(): Promise<void>
  joinMeeting(id: number): Promise<void>
  leaveMeeting(id: number, openStatus: boolean): Promise<void>
  startAdHocMeeting(input: { nome: string; categoria: string; atividade: string }): Promise<void>
  setFocus(on: boolean): Promise<void>
  // sessões
  sessionsOfDay(day: string): Promise<WorkSession[]>
  updateSession(id: number, startedAt: number, endedAt: number | null): Promise<void>
  deleteSession(id: number): Promise<void>
  addManualSession(input: {
    issueId: number | null
    meetingId: number | null
    label: string
    start: number
    end: number
  }): Promise<void>
  // status
  prepareStatus(target: {
    issueId?: number | null
    meetingId?: number | null
    day?: string
    statusId?: number
  }): Promise<StatusPrep>
  saveDraft(input: StatusInput): Promise<StatusRecord>
  markSent(input: StatusInput): Promise<StatusRecord>
  listStatuses(fromDay: string, toDay: string): Promise<StatusRecord[]>
  deleteStatus(id: number): Promise<void>
  pending(): Promise<PendingStatus[]>
  dailyPrep(): Promise<DailyPrep>
  // agenda
  listBlocks(): Promise<ScheduleBlock[]>
  replaceBlocks(blocks: Omit<ScheduleBlock, 'id'>[]): Promise<ScheduleBlock[]>
  listMeetings(): Promise<Meeting[]>
  saveMeeting(m: Omit<Meeting, 'id'> & { id?: number }): Promise<Meeting>
  deleteMeeting(id: number): Promise<void>
  // lembretes / saúde
  listReminders(): Promise<Reminder[]>
  saveReminder(r: Omit<Reminder, 'id'> & { id?: number }): Promise<void>
  deleteReminder(id: number): Promise<void>
  testReminder(id: number): Promise<void>
  addWater(): Promise<number>
  removeWater(): Promise<number>
  waterToday(): Promise<number>
  // foco
  pomodoroStart(issueId: number | null, mode: PomodoroMode): Promise<void>
  pomodoroBreak(): Promise<void>
  pomodoroStop(): Promise<void>
  pomodoroToday(): Promise<number>
  // estatísticas e arquivos
  stats(fromDay: string, toDay: string): Promise<StatsData>
  exportSettings(): Promise<boolean>
  importSettings(keepProfile: boolean): Promise<boolean>
  exportCsv(fromDay: string, toDay: string): Promise<boolean>
  backupDb(): Promise<boolean>
  // utilidades
  copy(text: string, notifyLabel?: string): Promise<void>
  openExternal(url: string): Promise<void>
  showMain(nav?: NavRequest): Promise<void>
  // pop-up
  popupCurrent(): Promise<PopupPayload | null>
  popupAction(id: string, key: string): Promise<void>
  popupResize(height: number): Promise<void>
}

export const API_METHODS: (keyof Api)[] = [
  'getSettings',
  'saveSettings',
  'completeOnboarding',
  'clockOffset',
  'listIssues',
  'saveIssue',
  'patchIssue',
  'deleteIssue',
  'issueTotals',
  'getTimer',
  'toggleIssue',
  'startIssue',
  'stopIssue',
  'pauseAll',
  'joinMeeting',
  'leaveMeeting',
  'startAdHocMeeting',
  'setFocus',
  'sessionsOfDay',
  'updateSession',
  'deleteSession',
  'addManualSession',
  'prepareStatus',
  'saveDraft',
  'markSent',
  'listStatuses',
  'deleteStatus',
  'pending',
  'dailyPrep',
  'listBlocks',
  'replaceBlocks',
  'listMeetings',
  'saveMeeting',
  'deleteMeeting',
  'listReminders',
  'saveReminder',
  'deleteReminder',
  'testReminder',
  'addWater',
  'removeWater',
  'waterToday',
  'pomodoroStart',
  'pomodoroBreak',
  'pomodoroStop',
  'pomodoroToday',
  'stats',
  'exportSettings',
  'importSettings',
  'exportCsv',
  'backupDb',
  'copy',
  'openExternal',
  'showMain',
  'popupCurrent',
  'popupAction',
  'popupResize'
]
