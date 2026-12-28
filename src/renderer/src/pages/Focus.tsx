import { useState, type ReactNode } from 'react'
import { Coffee, Play, Square } from 'lucide-react'
import { useApp } from '../lib/store'
import { useLive } from '../lib/hooks'
import { cn, issueLabel, useNow } from '../lib/utils'
import { Button, Card, SectionTitle, Segmented, Switch } from '../components/ui'
import type { PomodoroMode } from '@shared/types'
import { formatClock } from '@shared/time'

const MODES: { value: PomodoroMode; label: string; desc: string }[] = [
  {
    value: 'pomodoro',
    label: '🍅 Pomodoro',
    desc: '25 min de foco e 5 de pausa. A cada 4 ciclos, uma pausa longa. Bom para começar tarefas chatas.'
  },
  {
    value: '5217',
    label: '⏱️ 52/17',
    desc: '52 min de foco e 17 de pausa. Ritmo dos profissionais mais produtivos num estudo do DeskTime.'
  },
  {
    value: 'flowtime',
    label: '🌊 Flowtime',
    desc: 'Foque até perder o ritmo e então pare. A pausa é proporcional (~1/5 do tempo focado). Ideal para codar em flow.'
  }
]

function Ring({
  progress,
  color,
  children
}: {
  progress: number
  color: string
  children: ReactNode
}): ReactNode {
  const r = 110
  const c = 2 * Math.PI * r
  return (
    <div className="relative h-64 w-64">
      <svg viewBox="0 0 240 240" className="h-full w-full -rotate-90">
        <circle cx="120" cy="120" r={r} fill="none" stroke="var(--line)" strokeWidth="10" />
        <circle
          cx="120"
          cy="120"
          r={r}
          fill="none"
          stroke={color}
          strokeWidth="10"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - Math.min(1, Math.max(0, progress)))}
          className="transition-[stroke-dashoffset] duration-1000 ease-linear"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">{children}</div>
    </div>
  )
}

export default function Focus(): ReactNode {
  const { timer, issues, settings } = useApp()
  const now = useNow()
  const p = timer.pomodoro
  const [mode, setMode] = useState<PomodoroMode>(
    p.phase === 'idle' ? settings.pomodoro.mode : p.mode
  )
  const runningIssue = timer.running.find((s) => s.issue_id)?.issue_id ?? null
  const [issueId, setIssueId] = useState<number | null>(p.issueId ?? runningIssue)
  const [today] = useLive(() => window.api.pomodoroToday(), 0)

  const elapsed = p.startedAt ? now - p.startedAt : 0
  const total = p.durationMin ? p.durationMin * 60_000 : null
  const left = total ? total - elapsed : null
  const isBreak = p.phase === 'short' || p.phase === 'long'
  const waiting = p.phase !== 'idle' && !p.startedAt
  const color = isBreak ? '#22c55e' : 'var(--accent)'
  const issue = issues.find((i) => i.id === (p.phase === 'idle' ? issueId : p.issueId))

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-bold">Foco</h1>
      <div className="grid grid-cols-[1fr_340px] gap-6">
        <Card className="flex flex-col items-center gap-6 py-10">
          <Ring
            progress={total ? elapsed / total : p.startedAt ? (elapsed % 3_600_000) / 3_600_000 : 0}
            color={color}
          >
            <div className="text-xs tracking-widest text-muted uppercase">
              {p.phase === 'idle'
                ? 'pronto'
                : waiting
                  ? 'aguardando'
                  : isBreak
                    ? p.phase === 'long'
                      ? 'pausa longa'
                      : 'pausa'
                    : 'foco'}
            </div>
            <div className="font-mono text-5xl font-semibold tabular">
              {p.phase === 'idle'
                ? mode === 'flowtime'
                  ? '∞'
                  : `${mode === '5217' ? 52 : settings.pomodoro.work}:00`
                : left !== null
                  ? formatClock(left).slice(3)
                  : formatClock(elapsed).slice(elapsed >= 3_600_000 ? 0 : 3)}
            </div>
            {p.phase !== 'idle' && p.mode === 'pomodoro' && (
              <div className="text-xs text-muted">ciclo {p.cycle}</div>
            )}
          </Ring>

          {issue && (
            <div className="flex items-center gap-2 text-sm">
              <span className="h-2.5 w-2.5 rounded-full" style={{ background: issue.cor }} />
              {issueLabel(issue)}
            </div>
          )}

          <div className="flex gap-3">
            {waiting && !isBreak ? (
              <Button size="lg" variant="ok" onClick={() => window.api.pomodoroBreak()}>
                <Coffee size={18} /> Começar pausa
              </Button>
            ) : p.phase === 'idle' || waiting ? (
              <Button
                size="lg"
                variant="primary"
                onClick={() =>
                  window.api.pomodoroStart(p.phase === 'idle' ? issueId : p.issueId, mode)
                }
              >
                <Play size={18} /> {waiting ? 'Voltar ao foco' : 'Começar foco'}
              </Button>
            ) : (
              !isBreak && (
                <Button size="lg" variant="ok" onClick={() => window.api.pomodoroBreak()}>
                  <Coffee size={18} /> {p.mode === 'flowtime' ? 'Fazer pausa' : 'Pausar antes'}
                </Button>
              )
            )}
            {p.phase !== 'idle' && (
              <Button size="lg" variant="ghost" onClick={() => window.api.pomodoroStop()}>
                <Square size={16} /> Encerrar
              </Button>
            )}
          </div>
          <div className="text-xs text-muted">🍅 {today} ciclos de foco hoje</div>
        </Card>

        <div className="flex flex-col gap-4">
          <Card>
            <SectionTitle>Método</SectionTitle>
            <div className="flex flex-col gap-2">
              {MODES.map((m) => (
                <button
                  key={m.value}
                  disabled={p.phase !== 'idle'}
                  onClick={() => setMode(m.value)}
                  className={cn(
                    'cursor-pointer rounded-xl border p-3 text-left transition disabled:cursor-not-allowed',
                    mode === m.value
                      ? 'border-accent bg-accent-soft'
                      : 'border-line bg-surface-2 hover:border-muted'
                  )}
                >
                  <div className="text-sm font-medium">{m.label}</div>
                  <div className="mt-1 text-xs text-muted">{m.desc}</div>
                </button>
              ))}
            </div>
          </Card>
          <Card>
            <SectionTitle>Issue do ciclo</SectionTitle>
            <Segmented
              options={[
                { value: 0, label: 'Nenhuma' },
                ...issues.map((i) => ({ value: i.id, label: issueLabel(i) }))
              ]}
              value={issueId ?? 0}
              onChange={(v) => setIssueId(v || null)}
            />
            <div className="mt-2 text-xs text-muted">
              Ao começar, o cronômetro dessa issue também é ligado.
            </div>
          </Card>
          <Card className="flex items-center justify-between gap-3">
            <div>
              <div className="text-sm font-medium">Modo foco manual</div>
              <div className="text-xs text-muted">
                Segura os lembretes de saúde e entrega todos juntos quando você desligar.
              </div>
            </div>
            <Switch checked={timer.focusMode} onChange={(v) => window.api.setFocus(v)} />
          </Card>
        </div>
      </div>
    </div>
  )
}
