import { useMemo, useState, type ReactNode } from 'react'
import { Plus, Search } from 'lucide-react'
import { useApp } from '../lib/store'
import { useDaySessions, useLive } from '../lib/hooks'
import { issueLabel, useNow } from '../lib/utils'
import { Button, Confirm, Empty, Input, Segmented } from '../components/ui'
import IssueCard from '../components/IssueCard'
import { dayKey, minutesInDay } from '@shared/time'
import type { Issue } from '@shared/types'

export default function Issues(): ReactNode {
  const { timer, openIssueEditor, toast } = useApp()
  const now = useNow()
  const today = dayKey(now)
  const [filter, setFilter] = useState<'ativas' | 'arquivadas'>('ativas')
  const [q, setQ] = useState('')
  const [toDelete, setToDelete] = useState<Issue | null>(null)
  const [all] = useLive(() => window.api.listIssues(true), [] as Issue[])
  const [totals] = useLive(() => window.api.issueTotals(), {} as Record<number, number>)
  const sessions = useDaySessions(today)

  const list = useMemo(
    () =>
      all
        .filter((i) => (filter === 'ativas' ? !i.archived : i.archived))
        .filter(
          (i) =>
            !q ||
            `${issueLabel(i)} ${i.numero} ${i.modulo} ${i.link}`
              .toLowerCase()
              .includes(q.toLowerCase())
        ),
    [all, filter, q]
  )

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Tarefas</h1>
        <Button variant="primary" onClick={() => openIssueEditor('new')}>
          <Plus size={16} /> Nova tarefa
        </Button>
      </div>
      <div className="flex items-center gap-3">
        <div className="relative max-w-sm flex-1">
          <Search size={16} className="absolute top-3 left-3 text-muted" />
          <Input
            className="pl-9"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Buscar por nome, número ou módulo"
          />
        </div>
        <Segmented
          options={[
            { value: 'ativas', label: `Ativas (${all.filter((i) => !i.archived).length})` },
            { value: 'arquivadas', label: `Arquivadas (${all.filter((i) => i.archived).length})` }
          ]}
          value={filter}
          onChange={setFilter}
        />
      </div>
      {list.length ? (
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          {list.map((i) => {
            const s = timer.running.find((r) => r.issue_id === i.id)
            return (
              <IssueCard
                key={i.id}
                issue={i}
                running={!!s}
                elapsedMs={s ? now - s.started_at : undefined}
                todayMin={minutesInDay(
                  sessions.filter((x) => x.issue_id === i.id),
                  today,
                  now
                )}
                totalMin={totals[i.id] ?? 0}
                onDelete={() => setToDelete(i)}
              />
            )
          })}
        </div>
      ) : (
        <Empty
          icon={filter === 'ativas' ? '🗂️' : '📦'}
          title={filter === 'ativas' ? 'Nenhuma issue ativa' : 'Nada arquivado'}
        >
          {filter === 'ativas'
            ? 'Cole o link de uma issue para começar.'
            : 'Issues concluídas podem ser arquivadas para limpar a lista.'}
        </Empty>
      )}
      <Confirm
        open={!!toDelete}
        onClose={() => setToDelete(null)}
        title="Excluir issue?"
        onConfirm={async () => {
          if (toDelete) await window.api.deleteIssue(toDelete.id)
          toast('Issue excluída')
        }}
      >
        Todo o tempo cronometrado dessa issue também será apagado. Os status já registrados ficam no
        histórico. Se a issue só terminou, prefira arquivar.
      </Confirm>
    </div>
  )
}
