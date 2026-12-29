import { useEffect, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { X } from 'lucide-react'
import type { ClockEntry, Issue, Meeting, Plan, ScheduleBlock, WorkSession } from '@shared/types'
import { blocksOfDay, meetingsOfDay } from '@shared/scheduler'
import { dayStart, formatMinutes, hmToMin, minToHm } from '@shared/time'
import { useApp } from '../lib/store'
import { cn, issueLabel } from '../lib/utils'
import { Button } from './ui'

type Lane = 'ponto' | 'plano' | 'reuniao' | 'registro'

interface Item {
  key: string
  lane: Lane
  start: number
  end: number
  open: boolean
  label: string
  color: string
  /** sub-linha dentro da faixa (sessões em paralelo) */
  row: number
  sessionKind?: 'issue' | 'reuniao'
  issueId?: number | null
  meetingId?: number | null
  plan?: Plan
}

const LANES: { lane: Lane; label: string; hint: string }[] = [
  { lane: 'ponto', label: 'Ponto', hint: 'Entradas e saídas batidas' },
  { lane: 'plano', label: 'Planejado', hint: 'O que você agendou para hoje' },
  { lane: 'reuniao', label: 'Reuniões', hint: 'Reuniões da agenda' },
  { lane: 'registro', label: 'Registrado', hint: 'Tempo cronometrado de verdade' }
]

/** Distribui itens que se sobrepõem em sub-linhas. */
function stack(items: Item[], extent: (it: Item) => number): number {
  const rowsEnd: number[] = []
  for (const it of [...items].sort((a, b) => a.start - b.start)) {
    let r = rowsEnd.findIndex((e) => e <= it.start)
    if (r < 0) r = rowsEnd.length
    rowsEnd[r] = extent(it)
    it.row = r
  }
  return Math.max(1, rowsEnd.length)
}

/**
 * Linha do tempo do dia em faixas nomeadas (ponto, planejado, reuniões, registrado).
 * Clicar num bloco mostra os detalhes logo abaixo.
 */
export default function DayTimeline({
  day,
  now,
  blocks,
  meetings,
  sessions,
  issues,
  plans,
  clock
}: {
  day: string
  now: number
  blocks: ScheduleBlock[]
  meetings: Meeting[]
  sessions: WorkSession[]
  issues: Issue[]
  plans: Plan[]
  clock: ClockEntry[]
}): ReactNode {
  const [selected, setSelected] = useState<string | null>(null)
  // largura da faixa em px, para decidir se o nome cabe dentro do bloco ou vai ao lado
  const trackRef = useRef<HTMLDivElement>(null)
  const [trackPx, setTrackPx] = useState(800)
  useEffect(() => {
    const el = trackRef.current
    if (!el) return
    const ro = new ResizeObserver(() => setTrackPx(el.clientWidth))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  const base = dayStart(day)
  const toMin = (ts: number): number => (ts - base) / 60000
  const nowMin = toMin(now)
  const dayBlocks = blocksOfDay(blocks, day)
  const issueOf = (id: number | null | undefined): Issue | undefined =>
    id ? issues.find((i) => i.id === id) : undefined

  const items: Item[] = []
  for (const c of clock) {
    items.push({
      key: `c${c.id}`,
      lane: 'ponto',
      start: toMin(c.entrada),
      end: c.saida ? toMin(c.saida) : nowMin,
      open: !c.saida,
      label: 'Trabalhando',
      color: '#22c55e',
      row: 0
    })
  }
  for (const p of plans) {
    const issue = issueOf(p.issue_id)
    const start = hmToMin(p.inicio)
    items.push({
      key: `p${p.id}`,
      lane: 'plano',
      start,
      end: p.fim ? hmToMin(p.fim) : start + 15,
      open: false,
      label: p.titulo || (issue ? issueLabel(issue) : 'Item'),
      color: issue?.cor ?? '#a78bfa',
      row: 0,
      plan: p,
      issueId: p.issue_id
    })
  }
  for (const m of meetingsOfDay(meetings, day)) {
    items.push({
      key: `m${m.id}`,
      lane: 'reuniao',
      start: hmToMin(m.inicio),
      end: hmToMin(m.fim),
      open: false,
      label: m.nome,
      color: '#38bdf8',
      row: 0,
      meetingId: m.id
    })
  }
  // sessões seguidas da mesma tarefa (pausas curtas, reinícios) viram um bloco só
  const merged: WorkSession[] = []
  for (const s of [...sessions].sort((a, b) => a.started_at - b.started_at)) {
    const prev = [...merged]
      .reverse()
      .find((m) => m.issue_id === s.issue_id && m.meeting_id === s.meeting_id)
    if (prev && prev.ended_at !== null && s.started_at - prev.ended_at <= 3 * 60_000) {
      prev.ended_at = s.ended_at
      continue
    }
    merged.push({ ...s })
  }
  for (const s of merged) {
    const issue = issueOf(s.issue_id)
    items.push({
      key: `s${s.id}`,
      lane: 'registro',
      start: Math.max(0, toMin(s.started_at)),
      end: Math.min(1440, s.ended_at ? toMin(s.ended_at) : nowMin),
      open: !s.ended_at,
      label: s.label || (issue ? issueLabel(issue) : 'Reunião'),
      color: issue?.cor ?? '#38bdf8',
      row: 0,
      sessionKind: s.issue_id ? 'issue' : 'reuniao',
      issueId: s.issue_id,
      meetingId: s.meeting_id
    })
  }

  const starts = [...dayBlocks.map((b) => hmToMin(b.inicio)), ...items.map((i) => i.start), nowMin]
  const ends = [...dayBlocks.map((b) => hmToMin(b.fim)), ...items.map((i) => i.end), nowMin]
  const from = Math.max(0, Math.floor((Math.min(...starts) - 30) / 60) * 60)
  const to = Math.min(1440, Math.ceil((Math.max(...ends) + 30) / 60) * 60)
  const span = Math.max(60, to - from)
  const pct = (m: number): number => ((Math.min(Math.max(m, from), to) - from) / span) * 100
  const hours: number[] = []
  for (let h = from; h <= to; h += 60) hours.push(h)

  const pxPerMin = trackPx / span
  const labelPx = (it: Item): number => it.label.length * 6.2 + 14
  const fitsInside = (it: Item): boolean => (it.end - it.start) * pxPerMin >= labelPx(it)
  // um item cujo nome fica do lado de fora ocupa também o espaço do nome
  const extent = (it: Item): number =>
    fitsInside(it)
      ? it.end
      : Math.max(it.end, it.start + 14 / pxPerMin) + (labelPx(it) + 10) / pxPerMin
  // registrado: uma linha por tarefa/reunião, com o nome só depois do último trecho dela
  const targetOf = (it: Item): string => (it.issueId ? `i${it.issueId}` : `m${it.meetingId}`)
  const regItems = items.filter((i) => i.lane === 'registro').sort((a, b) => a.start - b.start)
  const regTargets = [...new Set(regItems.map(targetOf))]
  const lastOfTarget = new Map(regItems.map((it) => [targetOf(it), it.key]))
  regItems.forEach((it) => (it.row = regTargets.indexOf(targetOf(it))))
  const showLabel = (it: Item): boolean =>
    it.lane !== 'registro' || lastOfTarget.get(targetOf(it)) === it.key
  const rowsByLane = Object.fromEntries(
    LANES.map((l) => [
      l.lane,
      l.lane === 'registro'
        ? Math.max(1, regTargets.length)
        : stack(
            items.filter((i) => i.lane === l.lane),
            extent
          )
    ])
  ) as Record<Lane, number>
  const sel = items.find((i) => i.key === selected) ?? null

  return (
    <div className="select-none">
      <div className="flex">
        <div className="w-24 shrink-0" />
        <div ref={trackRef} className="relative h-4 flex-1 text-[10px] text-muted">
          {hours.map((h) => (
            <span
              key={h}
              className="absolute -translate-x-1/2 tabular"
              style={{ left: `${pct(h)}%` }}
            >
              {minToHm(h).slice(0, 2)}h
            </span>
          ))}
        </div>
      </div>
      <div className="flex flex-col gap-1">
        {LANES.map((l) => {
          const rows = rowsByLane[l.lane]
          const laneItems = items.filter((i) => i.lane === l.lane)
          return (
            <div key={l.lane} className="flex items-stretch">
              <div className="w-24 shrink-0 pt-1.5 pr-2 text-xs text-muted" title={l.hint}>
                {l.label}
              </div>
              <div
                className="relative flex-1 rounded-lg bg-surface-2"
                style={{ height: rows * 26 + 6 }}
              >
                {/* expediente da agenda como fundo */}
                {dayBlocks.map((b) => (
                  <div
                    key={b.id}
                    className="absolute inset-y-0 rounded-lg bg-accent/5 ring-1 ring-accent/10 ring-inset"
                    style={{
                      left: `${pct(hmToMin(b.inicio))}%`,
                      width: `${pct(hmToMin(b.fim)) - pct(hmToMin(b.inicio))}%`
                    }}
                  />
                ))}
                {hours.map((h) => (
                  <div
                    key={h}
                    className="absolute inset-y-0 w-px bg-line/60"
                    style={{ left: `${pct(h)}%` }}
                  />
                ))}
                {laneItems.map((it) => {
                  const w = pct(it.end) - pct(it.start)
                  const done = !!it.plan?.done
                  const fits = fitsInside(it) && showLabel(it)
                  return (
                    <div key={it.key} className="contents">
                      {!fits && showLabel(it) && (
                        <button
                          onClick={() => setSelected(selected === it.key ? null : it.key)}
                          className={cn(
                            'absolute flex h-[22px] cursor-pointer items-center text-[11px] whitespace-nowrap text-muted hover:text-fg',
                            done && 'line-through opacity-60'
                          )}
                          style={{
                            top: 3 + it.row * 26,
                            left: `calc(max(${pct(it.end)}%, ${pct(it.start)}% + 14px) + 6px)`
                          }}
                        >
                          {it.label}
                        </button>
                      )}
                      <button
                        onClick={() => setSelected(selected === it.key ? null : it.key)}
                        className={cn(
                          'absolute flex h-[22px] cursor-pointer items-center overflow-hidden rounded-md px-1.5 text-left text-[11px] font-medium whitespace-nowrap transition hover:brightness-110',
                          selected === it.key && 'ring-2 ring-fg',
                          it.lane === 'plano' && 'border border-dashed',
                          done && 'opacity-50 line-through'
                        )}
                        style={{
                          top: 3 + it.row * 26,
                          left: `${pct(it.start)}%`,
                          width: `max(14px, ${w}%)`,
                          background:
                            it.lane === 'plano'
                              ? `${it.color}22`
                              : it.lane === 'ponto'
                                ? '#22c55e33'
                                : it.color,
                          borderColor: it.color,
                          color: it.lane === 'plano' || it.lane === 'ponto' ? 'var(--fg)' : 'white'
                        }}
                        title={`${it.label} · ${minToHm(it.start)}–${it.open ? 'agora' : minToHm(it.end)}`}
                      >
                        {fits && <span className="truncate">{it.label}</span>}
                        {it.open && (
                          <span className="ml-auto h-1.5 w-1.5 shrink-0 animate-pulse rounded-full bg-white" />
                        )}
                      </button>
                    </div>
                  )
                })}
                {nowMin >= from && nowMin <= to && (
                  <div
                    className="pointer-events-none absolute inset-y-0 w-0.5 bg-bad"
                    style={{ left: `${pct(nowMin)}%` }}
                  />
                )}
              </div>
            </div>
          )
        })}
      </div>

      <AnimatePresence>
        {sel && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden"
          >
            <ItemDetails
              nowMin={nowMin}
              item={sel}
              issue={issueOf(sel.issueId)}
              onClose={() => setSelected(null)}
            />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

function ItemDetails({
  item,
  issue,
  nowMin,
  onClose
}: {
  nowMin: number
  item: Item
  issue?: Issue
  onClose: () => void
}): ReactNode {
  const { openStatus, start } = useApp()
  const dur = Math.max(0, Math.round(item.end - item.start))
  const kind =
    item.lane === 'ponto'
      ? 'Ponto'
      : item.lane === 'plano'
        ? 'Planejado'
        : item.lane === 'reuniao'
          ? 'Reunião da agenda'
          : item.sessionKind === 'issue'
            ? issue?.tipo === 'atividade'
              ? 'Atividade cronometrada'
              : 'Issue cronometrada'
            : 'Reunião cronometrada'
  return (
    <div className="mt-3 flex items-start gap-3 rounded-xl border border-line bg-surface-2 p-3">
      <span className="mt-1 h-3 w-3 shrink-0 rounded-full" style={{ background: item.color }} />
      <div className="min-w-0 flex-1">
        <div className="text-[11px] tracking-wide text-muted uppercase">{kind}</div>
        <div className="font-medium">{item.label}</div>
        <div className="text-sm text-muted tabular">
          {minToHm(item.start)}–
          {item.open ? 'agora' : item.plan && !item.plan.fim ? '' : minToHm(item.end)}
          {item.plan && !item.plan.fim ? ' (sem horário de fim)' : ` · ${formatMinutes(dur)}`}
          {item.plan?.lembrar_min !== null &&
            item.plan?.lembrar_min !== undefined &&
            ` · lembrete ${item.plan.lembrar_min ? `${item.plan.lembrar_min} min antes` : 'na hora'}`}
          {item.plan?.done ? ' · ✓ feito' : ''}
        </div>
        {issue && (
          <div className="mt-0.5 text-xs text-muted">
            {[issue.numero && `#${issue.numero}`, issue.modulo, issue.percentual]
              .filter(Boolean)
              .join(' · ')}
          </div>
        )}
      </div>
      <div className="flex shrink-0 flex-wrap justify-end gap-2">
        {item.plan && !item.plan.done && (
          <Button
            size="sm"
            variant="secondary"
            onClick={() => window.api.savePlan({ ...item.plan!, done: 1 })}
          >
            Marcar feito
          </Button>
        )}
        {item.plan && issue && !item.plan.done && (
          <Button
            size="sm"
            variant="primary"
            onClick={() => start({ kind: 'issue', id: issue.id, label: issueLabel(issue) })}
          >
            Começar
          </Button>
        )}
        {item.lane === 'reuniao' && item.end > nowMin && item.meetingId && (
          <Button
            size="sm"
            variant="primary"
            onClick={() => start({ kind: 'meeting', id: item.meetingId!, label: item.label })}
          >
            Entrar
          </Button>
        )}
        {(item.lane === 'registro' || (item.lane === 'reuniao' && item.end <= nowMin)) && (
          <Button
            size="sm"
            variant="secondary"
            onClick={() =>
              openStatus(item.issueId ? { issueId: item.issueId } : { meetingId: item.meetingId })
            }
          >
            Status
          </Button>
        )}
        <button className="cursor-pointer p-1 text-muted hover:text-fg" onClick={onClose}>
          <X size={16} />
        </button>
      </div>
    </div>
  )
}
