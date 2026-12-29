import type { Issue, Meeting, Plan, StatusRecord, WorkSession } from './types'
import { addDays, formatMinutes, minutesInDay, toBr, weekdayOf } from './time'

export interface SummaryItem {
  key: string
  kind: 'issue' | 'atividade' | 'reuniao'
  label: string
  numero: string
  link: string
  cor: string
  minutes: number
  percentual: string
  /** o que foi escrito nos status, por dia (mais antigo primeiro) */
  entries: { day: string; text: string }[]
  impedimentos: string[]
}

export interface SummaryData {
  from: string
  to: string
  totalMin: number
  items: SummaryItem[]
  plansDone: { day: string; titulo: string }[]
  plansOpen: { day: string; titulo: string }[]
}

const DIAS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb']

/** Junta sessões, status e itens planejados de um período num resumo por tarefa/reunião. */
export function buildSummary(input: {
  from: string
  to: string
  now: number
  sessions: WorkSession[]
  statuses: StatusRecord[]
  issues: Issue[]
  meetings: Meeting[]
  plans: Plan[]
}): SummaryData {
  const { from, to, now } = input
  const issues = new Map(input.issues.map((i) => [i.id, i]))
  const meetings = new Map(input.meetings.map((m) => [m.id, m]))
  const items = new Map<string, SummaryItem>()

  const itemFor = (
    issueId: number | null,
    meetingId: number | null,
    fallback: string
  ): SummaryItem => {
    const key = issueId ? `i:${issueId}` : `m:${meetingId ?? fallback}`
    let it = items.get(key)
    if (!it) {
      const issue = issueId ? issues.get(issueId) : undefined
      const meeting = meetingId ? meetings.get(meetingId) : undefined
      it = {
        key,
        kind: issue ? (issue.tipo === 'atividade' ? 'atividade' : 'issue') : 'reuniao',
        label: issue ? issue.titulo || `#${issue.numero}` : (meeting?.nome ?? fallback),
        numero: issue?.numero ?? '',
        link: issue?.link ?? '',
        cor: issue?.cor ?? '#38bdf8',
        minutes: 0,
        percentual: issue?.percentual ?? '',
        entries: [],
        impedimentos: []
      }
      items.set(key, it)
    }
    return it
  }

  let totalMin = 0
  for (let d = from; d <= to; d = addDays(d, 1)) {
    const groups = new Map<string, WorkSession[]>()
    for (const s of input.sessions) {
      const k = s.issue_id ? `i:${s.issue_id}` : `m:${s.meeting_id ?? s.label}`
      groups.set(k, [...(groups.get(k) ?? []), s])
    }
    for (const list of groups.values()) {
      const min = minutesInDay(list, d, now)
      if (min <= 0) continue
      const s0 = list[0]
      itemFor(s0.issue_id, s0.meeting_id, s0.label).minutes += min
      totalMin += min
    }
  }

  const statuses = input.statuses
    .filter((s) => s.day >= from && s.day <= to)
    .sort((a, b) => a.day.localeCompare(b.day) || a.created_at - b.created_at)
  for (const s of statuses) {
    const it = itemFor(s.issue_id, s.meeting_id, s.categoria)
    if (s.issue_id) it.percentual = s.percentual
    const text = s.atividades.replace(/\s*\n+\s*/g, ' ').trim()
    if (text && it.kind !== 'reuniao') it.entries.push({ day: s.day, text })
    const imp = s.impedimento.trim()
    if (imp && imp !== '-' && !it.impedimentos.includes(imp)) it.impedimentos.push(imp)
  }

  const inRange = input.plans.filter((p) => p.day >= from && p.day <= to)
  const planTitle = (p: Plan): string =>
    p.titulo || (p.issue_id ? (issues.get(p.issue_id)?.titulo ?? 'Tarefa') : 'Item')

  return {
    from,
    to,
    totalMin,
    items: [...items.values()]
      .filter((i) => i.minutes > 0 || i.entries.length)
      .sort(
        (a, b) =>
          (a.kind === 'reuniao' ? 1 : 0) - (b.kind === 'reuniao' ? 1 : 0) || b.minutes - a.minutes
      ),
    plansDone: inRange.filter((p) => p.done).map((p) => ({ day: p.day, titulo: planTitle(p) })),
    plansOpen: inRange.filter((p) => !p.done).map((p) => ({ day: p.day, titulo: planTitle(p) }))
  }
}

const dayLabel = (day: string): string => `${DIAS[weekdayOf(day)]} ${toBr(day).slice(0, 5)}`

/** Texto pronto para colar (daily, weekly, anotações). */
export function summaryText(data: SummaryData, mode: 'dia' | 'semana'): string {
  const head =
    mode === 'dia'
      ? `Resumo de ${toBr(data.from)} (${formatMinutes(data.totalMin)})`
      : `Resumo da semana ${toBr(data.from)} a ${toBr(data.to)} (${formatMinutes(data.totalMin)})`
  const lines = [head, '']
  const work = data.items.filter((i) => i.kind !== 'reuniao')
  const meetings = data.items.filter((i) => i.kind === 'reuniao')
  for (const it of work) {
    const num = it.numero ? ` (#${it.numero})` : ''
    const pct = it.percentual ? ` · ${it.percentual}` : ''
    lines.push(`• ${it.label}${num}: ${formatMinutes(it.minutes)}${pct}`)
    for (const e of it.entries)
      lines.push(mode === 'dia' ? `  - ${e.text}` : `  - ${dayLabel(e.day)}: ${e.text}`)
    for (const imp of it.impedimentos) lines.push(`  ⚠ Impedimento: ${imp}`)
  }
  if (meetings.length) {
    lines.push(
      '',
      `Reuniões: ${meetings.map((m) => `${m.label} (${formatMinutes(m.minutes)})`).join(', ')}`
    )
  }
  if (data.plansDone.length) {
    lines.push('', `Também feito: ${data.plansDone.map((p) => p.titulo).join(', ')}`)
  }
  if (!work.length && !meetings.length && !data.plansDone.length)
    lines.push('Nada registrado ainda.')
  return lines.join('\n')
}
