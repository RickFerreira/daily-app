import { create } from 'zustand'
import type { Issue, NavRequest, PendingStatus, Settings, TimerState } from '@shared/types'
import { DEFAULT_SETTINGS } from '@shared/presets'

export type Page =
  | 'today'
  | 'issues'
  | 'agenda'
  | 'history'
  | 'focus'
  | 'health'
  | 'stats'
  | 'settings'
  | 'pending'

export interface StatusTarget {
  issueId?: number | null
  meetingId?: number | null
  day?: string
  statusId?: number
}

interface Toast {
  id: number
  text: string
  tone: 'ok' | 'info' | 'bad'
}

interface AppState {
  ready: boolean
  settings: Settings
  issues: Issue[]
  timer: TimerState
  pending: PendingStatus[]
  water: number
  offset: number
  page: Page
  statusTarget: StatusTarget | null
  issueEditor: Issue | 'new' | null
  toasts: Toast[]
  /** incrementa quando dados mudam no main, para páginas recarregarem */
  version: number

  init(): Promise<void>
  loadSettings(): Promise<void>
  loadIssues(): Promise<void>
  loadPending(): Promise<void>
  setPage(p: Page): void
  navigate(nav: NavRequest): void
  openStatus(t: StatusTarget | null): void
  openIssueEditor(i: Issue | 'new' | null): void
  toast(text: string, tone?: Toast['tone']): void
}

const emptyTimer: TimerState = {
  running: [],
  resumeAfterMeeting: [],
  focusMode: false,
  pomodoro: {
    mode: 'pomodoro',
    phase: 'idle',
    startedAt: null,
    durationMin: null,
    cycle: 0,
    issueId: null
  }
}

let toastSeq = 0

export const useApp = create<AppState>((set, get) => ({
  ready: false,
  settings: DEFAULT_SETTINGS,
  issues: [],
  timer: emptyTimer,
  pending: [],
  water: 0,
  offset: 0,
  page: 'today',
  statusTarget: null,
  issueEditor: null,
  toasts: [],
  version: 0,

  async init() {
    const [settings, issues, timer, pending, water, offset] = await Promise.all([
      window.api.getSettings(),
      window.api.listIssues(),
      window.api.getTimer(),
      window.api.pending(),
      window.api.waterToday(),
      window.api.clockOffset()
    ])
    set({ settings, issues, timer, pending, water, offset, ready: true })
    window.events.on((ev) => {
      if (ev.type === 'timer') {
        set({ timer: ev.state })
        get().loadPending()
      } else if (ev.type === 'water') set({ water: ev.today })
      else if (ev.type === 'navigate') get().navigate(ev.nav)
      else if (ev.type === 'data-changed') {
        if (ev.scope === 'settings' || ev.scope === 'all') get().loadSettings()
        if (ev.scope === 'issues' || ev.scope === 'all') get().loadIssues()
        get().loadPending()
        set({ version: get().version + 1 })
      }
    })
  },

  async loadSettings() {
    set({ settings: await window.api.getSettings() })
  },
  async loadIssues() {
    set({ issues: await window.api.listIssues() })
  },
  async loadPending() {
    set({ pending: await window.api.pending() })
  },

  setPage(page) {
    set({ page })
  },

  navigate(nav) {
    if (nav.page === 'status') {
      set({ statusTarget: { issueId: nav.issueId, meetingId: nav.meetingId, day: nav.day } })
    } else set({ page: nav.page })
  },

  openStatus(t) {
    set({ statusTarget: t })
  },
  openIssueEditor(i) {
    set({ issueEditor: i })
  },

  toast(text, tone = 'ok') {
    const id = ++toastSeq
    set({ toasts: [...get().toasts, { id, text, tone }] })
    setTimeout(() => set({ toasts: get().toasts.filter((t) => t.id !== id) }), 2600)
  }
}))
