import { useState, type ReactNode } from 'react'
import { CheckCircle2, Circle, FileText, PauseCircle } from 'lucide-react'
import { useApp } from '../lib/store'
import { issueLabel, useNow } from '../lib/utils'
import { Button, Card, Empty, Input, SectionTitle } from '../components/ui'
import { dayKey, formatMinutes, toBr } from '@shared/time'
import type { Issue } from '@shared/types'

function NextStep({ issue }: { issue: Issue }): ReactNode {
  const [v, setV] = useState(issue.next_step)
  return (
    <div className="flex items-center gap-3">
      <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: issue.cor }} />
      <span className="w-48 shrink-0 truncate text-sm">{issueLabel(issue)}</span>
      <Input
        className="h-9"
        value={v}
        onChange={(e) => setV(e.target.value)}
        onBlur={() => v !== issue.next_step && window.api.patchIssue(issue.id, { next_step: v })}
        placeholder="Por onde começo amanhã? Ex.: rodar os testes da procedure"
      />
    </div>
  )
}

/** Status pendentes + ritual de encerramento do dia. */
export default function Pending(): ReactNode {
  const { pending, openStatus, issues, timer } = useApp()
  const now = useNow(30_000)
  const today = dayKey(now)
  const byDay = new Map<string, typeof pending>()
  for (const p of pending) byDay.set(p.day, [...(byDay.get(p.day) ?? []), p])
  const allNext = issues.every((i) => i.next_step.trim())

  const checklist = [
    { ok: pending.length === 0, label: 'Todos os status enviados' },
    {
      ok: timer.running.length === 0,
      label: 'Cronômetros parados',
      action: timer.running.length ? () => window.api.pauseAll() : undefined
    },
    { ok: issues.length === 0 || allNext, label: 'Próximo passo anotado em cada issue' }
  ]

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-bold">Status pendentes</h1>

      {pending.length === 0 ? (
        <Empty icon="🎉" title="Tudo em dia!">
          Nenhum minuto esperando para ser reportado.
        </Empty>
      ) : (
        [...byDay.entries()]
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([day, list]) => (
            <Card key={day}>
              <SectionTitle>
                {day === today ? 'Hoje' : `${toBr(day)} · ficou para trás`}
              </SectionTitle>
              <div className="flex flex-col gap-2">
                {list.map((p) => (
                  <div
                    key={p.key}
                    className="flex items-center gap-3 rounded-xl bg-surface-2 px-4 py-3"
                  >
                    <span className="text-lg">{p.issue_id ? '🗂️' : '📅'}</span>
                    <div className="flex-1">
                      <div className="font-medium">{p.label}</div>
                      <div className="text-xs text-muted">
                        {formatMinutes(p.minutes)} não reportados
                        {p.draft && <span className="text-warn"> · rascunho guardado</span>}
                      </div>
                    </div>
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() =>
                        openStatus({ issueId: p.issue_id, meetingId: p.meeting_id, day: p.day })
                      }
                    >
                      <FileText size={14} /> {p.draft ? 'Revisar e enviar' : 'Preparar status'}
                    </Button>
                  </div>
                ))}
              </div>
            </Card>
          ))
      )}

      <Card>
        <SectionTitle>🌙 Ritual de encerramento</SectionTitle>
        <div className="mb-5 flex flex-wrap gap-3">
          {checklist.map((c) => (
            <div
              key={c.label}
              className="flex items-center gap-2 rounded-xl bg-surface-2 px-3 py-2 text-sm"
            >
              {c.ok ? (
                <CheckCircle2 size={16} className="text-ok" />
              ) : (
                <Circle size={16} className="text-muted" />
              )}
              {c.label}
              {!c.ok && c.action && (
                <button
                  className="ml-1 flex cursor-pointer items-center gap-1 text-xs text-accent"
                  onClick={c.action}
                >
                  <PauseCircle size={14} /> pausar tudo
                </button>
              )}
            </div>
          ))}
        </div>
        <div className="mb-2 text-xs text-muted">
          Anote onde parou: amanhã isso aparece no card da issue e no resumo da daily.
        </div>
        <div className="flex flex-col gap-2">
          {issues.map((i) => (
            <NextStep key={`${i.id}-${i.next_step}`} issue={i} />
          ))}
          {!issues.length && <div className="text-sm text-muted">Sem issues em andamento.</div>}
        </div>
      </Card>
    </div>
  )
}
