export type PomodoroMode = 'pomodoro' | '5217' | 'flowtime'

export interface Settings {
  onboarded: boolean
  userName: string
  defaultSquad: string
  squads: string[]
  categorias: string[]
  percentuais: string[]
  modulos: string[]
  defaultCategoria: string
  theme: 'dark' | 'light'
  launchAtLogin: boolean
  popupSound: boolean
  idleThresholdMin: number
  forgotPlayMin: number
  waterGoal: number
  focusDuringPomodoro: boolean
  pomodoro: {
    mode: PomodoroMode
    work: number
    short: number
    long: number
    cyclesBeforeLong: number
  }
  hotkeys: { show: string; copyNext: string }
  dailyPrepMin: number
  /** jornada diária em minutos (ex.: 480 = 8h, 240 = 4h) */
  jornadaMin: number
  /** bate a entrada sozinho ao dar play sem ter batido */
  autoPonto: boolean
  coffee: { minutes: number; horarios: string[] }
}

export interface Issue {
  id: number
  link: string
  numero: string
  titulo: string
  modulo: string
  squad: string
  categoria: string
  cor: string
  due_date: string | null // yyyy-MM-dd
  percentual: string
  archived: number
  parallel: number
  tipo: 'issue' | 'atividade'
  estimate_min: number | null
  next_step: string
  created_at: number
}

export type IssueInput = Omit<Issue, 'id' | 'created_at' | 'numero'> & { id?: number }

export interface WorkSession {
  id: number
  issue_id: number | null
  meeting_id: number | null
  label: string
  started_at: number
  ended_at: number | null
  status_id: number | null
}

export interface Plan {
  id: number
  day: string
  inicio: string
  fim: string | null
  titulo: string
  issue_id: number | null
  lembrar_min: number | null
  done: number
  created_at: number
}

export type PlanInput = Omit<Plan, 'id' | 'created_at'> & { id?: number }

export interface ClockEntry {
  id: number
  day: string
  entrada: number
  saida: number | null
}

export type StartMode = 'pause' | 'parallel'

export type StatusState = 'rascunho' | 'enviado'

export interface StatusRecord {
  id: number
  issue_id: number | null
  meeting_id: number | null
  day: string // yyyy-MM-dd do trabalho
  squad: string
  issue_link: string
  modulo: string
  percentual: string
  categoria: string
  minutos: number
  ajuste_min: number
  atividades: string
  impedimento: string
  due_date: string
  data_daily: string
  state: StatusState
  created_at: number
  sent_at: number | null
}

export type StatusInput = Omit<StatusRecord, 'id' | 'created_at' | 'sent_at' | 'state'> & {
  id?: number
}

export interface ScheduleBlock {
  id: number
  weekday: number // 0=domingo
  inicio: string // HH:mm
  fim: string
}

export interface Meeting {
  id: number
  nome: string
  dias: number[] // dias da semana (recorrente)
  data: string | null // yyyy-MM-dd (avulsa)
  inicio: string
  fim: string
  categoria: string
  atividade: string
  is_daily: number
  ativa: number
}

export interface ReminderSeed {
  tipo: string
  emoji: string
  titulo: string
  mensagem: string
  intervalo_min: number
  ativo: boolean
  hora?: string | null
}

export interface Reminder extends Omit<ReminderSeed, 'ativo'> {
  id: number
  ativo: number
  hora: string | null
  custom: number
}

export interface PomodoroState {
  mode: PomodoroMode
  phase: 'idle' | 'work' | 'short' | 'long'
  startedAt: number | null
  durationMin: number | null // null = flowtime (aberto)
  cycle: number
  issueId: number | null
}

export interface TimerState {
  running: WorkSession[]
  resumeAfterMeeting: number[]
  focusMode: boolean
  pomodoro: PomodoroState
  /** pausa para café em andamento */
  coffee: { startedAt: number; until: number; resume: number[] } | null
}

/** Uma pendência de status: minutos ainda não reportados de uma issue ou reunião. */
export interface PendingStatus {
  key: string
  day: string
  issue_id: number | null
  meeting_id: number | null
  label: string
  minutes: number
  draft: StatusRecord | null
}

export type PopupAction = { key: string; label: string; variant?: 'primary' | 'ghost' | 'danger' }

export interface PopupPayload {
  id: string
  kind: string
  emoji: string
  title: string
  body: string
  actions: PopupAction[]
  /** fecha sozinho após N segundos */
  autoCloseSec?: number
  /** timer que só começa quando a pessoa clica (ex.: 20 s de visão) */
  timer?: { seconds: number; startLabel: string; doneText: string }
  /** som ao abrir: 'notify' (padrão) ou 'timer' (fim de uma contagem) */
  sound?: 'notify' | 'timer' | 'none'
  /** lista de issues clicáveis (bom dia) */
  issues?: { id: number; label: string; cor: string }[]
  data?: Record<string, unknown>
}

/** Navegação pedida pelo processo main ao renderer. */
export type NavRequest =
  | {
      page:
        | 'today'
        | 'issues'
        | 'agenda'
        | 'history'
        | 'focus'
        | 'health'
        | 'stats'
        | 'settings'
        | 'summaries'
    }
  | { page: 'status'; issueId?: number | null; meetingId?: number | null; day?: string }
  | { page: 'pending' }

export type AppEvent =
  | { type: 'timer'; state: TimerState }
  | { type: 'data-changed'; scope: string }
  | { type: 'navigate'; nav: NavRequest }
  | { type: 'hotkey-copy-next' }
  | { type: 'water'; today: number }

export interface DaySummaryIssue {
  issue_id: number | null
  meeting_id: number | null
  label: string
  cor: string
  minutes: number
}

export interface StatsData {
  days: { day: string; minutes: number; water: number; allSent: boolean }[]
  byIssue: { label: string; cor: string; minutes: number }[]
  byCategory: { categoria: string; minutes: number }[]
  streak: number
  pomodoros: number
}

export interface ExportBundle {
  version: 1
  settings: Settings
  schedule: Omit<ScheduleBlock, 'id'>[]
  meetings: Omit<Meeting, 'id'>[]
  reminders: Omit<Reminder, 'id'>[]
}
