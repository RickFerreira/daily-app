import { useState, type ReactNode } from 'react'
import { Bell, Pencil, Play, Plus, Trash2 } from 'lucide-react'
import type { Plan, PlanInput } from '@shared/types'
import { addMinutesHm } from '../lib/plan'
import { useApp } from '../lib/store'
import { cn, hmNow, issueLabel, useNow } from '../lib/utils'
import { dayKey, formatMinutes, hmToMin } from '@shared/time'
import {
  Button,
  Card,
  DatePicker,
  Field,
  IconButton,
  Input,
  Modal,
  SectionTitle,
  Segmented,
  TimeInput
} from './ui'
import PlannedBar from './PlannedBar'

const REMIND = [
  { value: 'none', label: 'Sem lembrete' },
  { value: '0', label: 'Na hora' },
  { value: '5', label: '5 min antes' },
  { value: '10', label: '10 min antes' },
  { value: '15', label: '15 min antes' }
]

/** Planejamento do dia: o que você pretende fazer, quando, e lembretes opcionais. */
export default function PlanCard({
  plans,
  todayMin
}: {
  plans: Plan[]
  todayMin: Record<number, number>
}): ReactNode {
  const { issues, start } = useApp()
  const now = useNow(30_000)
  const nowHm = hmNow(now)
  const [editing, setEditing] = useState<Plan | 'new' | null>(null)
  const sorted = [...plans].sort((a, b) => a.inicio.localeCompare(b.inicio))

  return (
    <Card>
      <SectionTitle
        right={
          <Button size="sm" variant="primary" onClick={() => setEditing('new')}>
            <Plus size={14} /> Planejar
          </Button>
        }
      >
        🗓️ Planejamento de hoje
      </SectionTitle>
      {sorted.length ? (
        <div className="flex flex-col gap-1.5">
          {sorted.map((p) => {
            const issue = p.issue_id ? issues.find((i) => i.id === p.issue_id) : undefined
            const title = p.titulo || (issue ? issueLabel(issue) : 'Item')
            const late = !p.done && p.inicio < nowHm && (!p.fim || p.fim < nowHm)
            const now_ = !p.done && p.inicio <= nowHm && !!p.fim && p.fim > nowHm
            const planned = p.fim ? hmToMin(p.fim) - hmToMin(p.inicio) : 0
            return (
              <div
                key={p.id}
                className={cn(
                  'group flex flex-col gap-1.5 rounded-xl border bg-surface-2 px-3 py-2',
                  now_ ? 'border-accent' : 'border-transparent'
                )}
              >
                <div className="flex items-center gap-3">
                  <input
                    type="checkbox"
                    checked={!!p.done}
                    onChange={(e) => window.api.savePlan({ ...p, done: e.target.checked ? 1 : 0 })}
                    className="h-4 w-4 cursor-pointer accent-[var(--accent)]"
                    title="Feito"
                  />
                  <div className="w-24 font-mono text-xs tabular text-muted">
                    {p.inicio}
                    {p.fim ? `–${p.fim}` : ''}
                  </div>
                  <span
                    className="h-2 w-2 shrink-0 rounded-full"
                    style={{ background: issue?.cor ?? 'transparent' }}
                  />
                  <div
                    className={cn(
                      'min-w-0 flex-1 truncate text-sm',
                      p.done && 'text-muted line-through'
                    )}
                  >
                    {title}
                  </div>
                  {p.lembrar_min !== null && !p.done && (
                    <span
                      title={
                        p.lembrar_min ? `Lembrete ${p.lembrar_min} min antes` : 'Lembrete na hora'
                      }
                    >
                      <Bell size={12} className="text-muted" />
                    </span>
                  )}
                  {now_ && <span className="text-[10px] text-accent">agora</span>}
                  {late && <span className="text-[10px] text-warn">atrasado</span>}
                  <div className="flex opacity-0 transition group-hover:opacity-100">
                    {issue && !p.done && (
                      <IconButton
                        label="Começar"
                        onClick={() =>
                          start({ kind: 'issue', id: issue.id, label: issueLabel(issue) })
                        }
                      >
                        <Play size={13} />
                      </IconButton>
                    )}
                    <IconButton label="Editar" onClick={() => setEditing(p)}>
                      <Pencil size={13} />
                    </IconButton>
                    <IconButton
                      label="Excluir"
                      className="hover:text-bad"
                      onClick={() => window.api.deletePlan(p.id)}
                    >
                      <Trash2 size={13} />
                    </IconButton>
                  </div>
                </div>
                {issue && planned > 0 && !p.done && (
                  <div className="pl-7">
                    <PlannedBar
                      small
                      planned={planned}
                      spent={todayMin[issue.id] ?? 0}
                      color={issue.cor}
                    />
                  </div>
                )}
              </div>
            )
          })}
        </div>
      ) : (
        <div className="text-sm text-muted">
          Nada planejado. Agende o que pretende fazer hoje (uma tarefa, uma revisão, um estudo) e
          receba um lembrete na hora.
        </div>
      )}
      <Modal
        open={editing !== null}
        onClose={() => setEditing(null)}
        title={editing === 'new' ? 'Planejar atividade' : 'Editar item planejado'}
      >
        {editing !== null && (
          <PlanForm
            key={editing === 'new' ? 'new' : editing.id}
            editing={editing}
            onDone={() => setEditing(null)}
          />
        )}
      </Modal>
    </Card>
  )
}

function PlanForm({ editing, onDone }: { editing: Plan | 'new'; onDone: () => void }): ReactNode {
  const issues = useApp((s) => s.issues)
  const now = useNow(60_000)
  const [f, setF] = useState<PlanInput>(() => {
    if (editing !== 'new') return { ...editing }
    const start = addMinutesHm(hmNow(now), 15 - (new Date(now).getMinutes() % 15))
    return {
      day: dayKey(now),
      inicio: start,
      fim: null,
      titulo: '',
      issue_id: null,
      lembrar_min: 5,
      done: 0
    }
  })
  const set = <K extends keyof PlanInput>(k: K, v: PlanInput[K]): void =>
    setF((x) => ({ ...x, [k]: v }))
  const dur = f.fim ? hmToMin(f.fim) - hmToMin(f.inicio) : 0

  return (
    <div className="flex flex-col gap-4">
      <Field
        label="O quê"
        hint="Escreva livremente ou ligue a uma tarefa (aí dá para dar play pelo lembrete)."
      >
        <Input
          autoFocus
          value={f.titulo}
          onChange={(e) => set('titulo', e.target.value)}
          placeholder="Ex.: Revisar MR do Fulano, Estudar Clojure, Almoço com o time"
        />
      </Field>
      <Field label="Tarefa ligada (opcional)">
        <select
          value={f.issue_id ?? ''}
          onChange={(e) => set('issue_id', e.target.value ? Number(e.target.value) : null)}
          className="h-10 rounded-xl border border-line bg-surface-2 px-3 text-sm outline-none focus:border-accent"
        >
          <option value="">Nenhuma</option>
          {issues.map((i) => (
            <option key={i.id} value={i.id}>
              {issueLabel(i)}
            </option>
          ))}
        </select>
      </Field>
      <div className="grid grid-cols-[1fr_auto_auto] items-end gap-4">
        <Field label="Dia">
          <DatePicker value={f.day} onChange={(d) => d && set('day', d)} />
        </Field>
        <Field label="Início">
          <TimeInput value={f.inicio} onChange={(v) => set('inicio', v)} className="w-28" />
        </Field>
        <Field label="Fim (opcional)">
          <TimeInput value={f.fim ?? ''} onChange={(v) => set('fim', v || null)} className="w-28" />
        </Field>
      </div>
      <div className="-mt-2 flex flex-wrap items-center gap-2 text-xs text-muted">
        Duração:
        {[15, 30, 60, 90, 120].map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => set('fim', addMinutesHm(f.inicio, m))}
            className={cn(
              'h-7 cursor-pointer rounded-lg border px-2.5 transition',
              dur === m
                ? 'border-accent bg-accent/15 text-accent'
                : 'border-line bg-surface-2 hover:text-fg'
            )}
          >
            {formatMinutes(m)}
          </button>
        ))}
        <button type="button" className="cursor-pointer underline" onClick={() => set('fim', null)}>
          sem fim
        </button>
      </div>
      <Field label="Lembrete">
        <Segmented
          options={REMIND}
          value={f.lembrar_min === null ? 'none' : String(f.lembrar_min)}
          onChange={(v) => set('lembrar_min', v === 'none' ? null : Number(v))}
        />
      </Field>
      <div className="flex justify-end gap-2 pt-2">
        <Button variant="ghost" onClick={onDone}>
          Cancelar
        </Button>
        <Button
          variant="primary"
          disabled={!f.titulo.trim() && !f.issue_id}
          onClick={async () => {
            await window.api.savePlan({ ...f, titulo: f.titulo.trim() })
            onDone()
          }}
        >
          {editing === 'new' ? 'Adicionar' : 'Salvar'}
        </Button>
      </div>
    </div>
  )
}
