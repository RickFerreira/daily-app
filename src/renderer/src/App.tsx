import { useEffect, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import {
  BarChart3,
  CalendarRange,
  ClipboardList,
  HeartPulse,
  History,
  LayoutDashboard,
  NotebookText,
  ListTodo,
  Pause,
  Settings as SettingsIcon,
  Square,
  Timer
} from 'lucide-react'
import { useApp, type Page } from './lib/store'
import { cn, useNow } from './lib/utils'
import { formatClock } from '@shared/time'
import Onboarding from './pages/Onboarding'
import Today from './pages/Today'
import Issues from './pages/Issues'
import Agenda from './pages/Agenda'
import HistoryPage from './pages/History'
import Focus from './pages/Focus'
import Health from './pages/Health'
import Stats from './pages/Stats'
import SettingsPage from './pages/Settings'
import Pending from './pages/Pending'
import StatusWizard from './components/StatusWizard'
import IssueEditor from './components/IssueEditor'
import StartPrompt from './components/StartPrompt'
import Summaries from './pages/Summaries'

const NAV: { page: Page; label: string; icon: ReactNode }[] = [
  { page: 'today', label: 'Hoje', icon: <LayoutDashboard size={18} /> },
  { page: 'issues', label: 'Tarefas', icon: <ListTodo size={18} /> },
  { page: 'pending', label: 'Status pendentes', icon: <ClipboardList size={18} /> },
  { page: 'summaries', label: 'Resumos', icon: <NotebookText size={18} /> },
  { page: 'history', label: 'Histórico', icon: <History size={18} /> },
  { page: 'agenda', label: 'Agenda', icon: <CalendarRange size={18} /> },
  { page: 'focus', label: 'Foco', icon: <Timer size={18} /> },
  { page: 'health', label: 'Saúde', icon: <HeartPulse size={18} /> },
  { page: 'stats', label: 'Estatísticas', icon: <BarChart3 size={18} /> },
  { page: 'settings', label: 'Configurações', icon: <SettingsIcon size={18} /> }
]

function RunningBar(): ReactNode {
  const timer = useApp((s) => s.timer)
  const issues = useApp((s) => s.issues)
  const now = useNow()
  if (!timer.running.length) return null
  return (
    <div className="flex flex-wrap items-center gap-2">
      {timer.running.map((s) => {
        const issue = issues.find((i) => i.id === s.issue_id)
        const color = issue?.cor ?? '#94a3b8'
        return (
          <div
            key={s.id}
            className="flex items-center gap-2 rounded-full border border-line bg-surface py-1 pr-1 pl-3 text-sm"
          >
            <span className="h-2 w-2 animate-pulse rounded-full" style={{ background: color }} />
            <span className="max-w-48 truncate">{s.label}</span>
            <span className="font-mono tabular text-muted">{formatClock(now - s.started_at)}</span>
            <button
              className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full hover:bg-surface-2"
              title="Parar"
              onClick={() =>
                s.issue_id
                  ? window.api.stopIssue(s.issue_id)
                  : window.api.leaveMeeting(s.meeting_id!, true)
              }
            >
              {s.issue_id ? <Pause size={14} /> : <Square size={12} />}
            </button>
          </div>
        )
      })}
    </div>
  )
}

function Toasts(): ReactNode {
  const toasts = useApp((s) => s.toasts)
  return (
    <div className="pointer-events-none fixed right-6 bottom-6 z-[60] flex flex-col items-end gap-2">
      <AnimatePresence>
        {toasts.map((t) => (
          <motion.div
            key={t.id}
            initial={{ opacity: 0, y: 12, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8 }}
            className={cn(
              'rounded-xl border px-4 py-2.5 text-sm shadow-xl backdrop-blur',
              t.tone === 'ok' && 'border-ok/30 bg-ok/15',
              t.tone === 'info' && 'border-line bg-surface',
              t.tone === 'bad' && 'border-bad/30 bg-bad/15'
            )}
          >
            {t.text}
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  )
}

export default function App(): ReactNode {
  const { ready, settings, page, setPage, init, pending, timer } = useApp()

  useEffect(() => {
    init()
  }, [init])

  useEffect(() => {
    document.documentElement.classList.toggle('light', settings.theme === 'light')
  }, [settings.theme])

  if (!ready)
    return <div className="flex h-full items-center justify-center text-muted">Carregando…</div>
  if (!settings.onboarded) return <Onboarding />

  const pages: Record<Page, ReactNode> = {
    today: <Today />,
    issues: <Issues />,
    agenda: <Agenda />,
    history: <HistoryPage />,
    focus: <Focus />,
    health: <Health />,
    stats: <Stats />,
    settings: <SettingsPage />,
    pending: <Pending />,
    summaries: <Summaries />
  }

  return (
    <div className="flex h-full">
      <aside className="flex w-60 shrink-0 flex-col border-r border-line bg-surface/60 p-3">
        <div className="mb-6 flex items-center gap-3 px-2 pt-2">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent text-lg">
            ⚡
          </div>
          <div>
            <div className="text-sm font-semibold">Daily Companion</div>
            <div className="text-[11px] text-muted">{settings.userName || 'Bem-vindo'}</div>
          </div>
        </div>
        <nav className="flex flex-col gap-0.5">
          {NAV.map((n) => (
            <button
              key={n.page}
              onClick={() => setPage(n.page)}
              className={cn(
                'flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition',
                page === n.page
                  ? 'bg-accent-soft font-medium text-fg'
                  : 'text-muted hover:bg-surface-2 hover:text-fg'
              )}
            >
              <span className={page === n.page ? 'text-accent' : ''}>{n.icon}</span>
              <span className="flex-1 text-left">{n.label}</span>
              {n.page === 'pending' && pending.length > 0 && (
                <span className="rounded-full bg-warn px-1.5 text-[11px] font-semibold text-black">
                  {pending.length}
                </span>
              )}
            </button>
          ))}
        </nav>
        <div className="mt-auto space-y-2 px-2 pb-2 text-[11px] text-muted">
          {timer.focusMode && (
            <div className="rounded-lg bg-accent-soft px-2 py-1.5 text-accent">
              🧘 Modo foco ligado
            </div>
          )}
          <div>Seus dados ficam só neste computador.</div>
        </div>
      </aside>

      <main className="flex min-w-0 flex-1 flex-col">
        <header className="flex min-h-14 items-center justify-end gap-3 border-b border-line px-6 py-2">
          <RunningBar />
        </header>
        <div className="flex-1 overflow-y-auto">
          <AnimatePresence mode="wait">
            <motion.div
              key={page}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.15 }}
              className="mx-auto max-w-6xl p-6"
            >
              {pages[page]}
            </motion.div>
          </AnimatePresence>
        </div>
      </main>

      <StatusWizard />
      <IssueEditor />
      <StartPrompt />
      <Toasts />
    </div>
  )
}
