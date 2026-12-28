import type { ReactNode } from 'react'
import type { Issue, Meeting, ScheduleBlock, WorkSession } from '@shared/types'
import { blocksOfDay, meetingsOfDay } from '@shared/scheduler'
import { dayStart, hmToMin, minToHm } from '@shared/time'

/** Linha do tempo do dia: expediente, reuniões da agenda e as sessões cronometradas. */
export default function DayTimeline({
  day,
  now,
  blocks,
  meetings,
  sessions,
  issues
}: {
  day: string
  now: number
  blocks: ScheduleBlock[]
  meetings: Meeting[]
  sessions: WorkSession[]
  issues: Issue[]
}): ReactNode {
  const dayBlocks = blocksOfDay(blocks, day)
  const dayMeetings = meetingsOfDay(meetings, day)
  const base = dayStart(day)
  const sessMin = sessions.map((s) => [
    (s.started_at - base) / 60000,
    ((s.ended_at ?? now) - base) / 60000
  ])
  const nowMin = (now - base) / 60000
  const candidatesStart = [
    ...dayBlocks.map((b) => hmToMin(b.inicio)),
    ...sessMin.map((s) => s[0]),
    nowMin
  ]
  const candidatesEnd = [
    ...dayBlocks.map((b) => hmToMin(b.fim)),
    ...sessMin.map((s) => s[1]),
    nowMin
  ]
  const from = Math.max(0, Math.floor((Math.min(...candidatesStart) - 30) / 60) * 60)
  const to = Math.min(1440, Math.ceil((Math.max(...candidatesEnd) + 30) / 60) * 60)
  const span = Math.max(60, to - from)
  const pos = (m: number): string => `${((Math.min(Math.max(m, from), to) - from) / span) * 100}%`
  const width = (a: number, b: number): string =>
    `${((Math.min(b, to) - Math.max(a, from)) / span) * 100}%`
  const hours: number[] = []
  for (let h = from; h <= to; h += 60) hours.push(h)
  const color = (s: WorkSession): string =>
    issues.find((i) => i.id === s.issue_id)?.cor ?? '#94a3b8'

  return (
    <div className="select-none">
      <div className="relative h-16 rounded-xl bg-surface-2">
        {dayBlocks.map((b) => (
          <div
            key={b.id}
            className="absolute inset-y-0 rounded-xl bg-accent/10 ring-1 ring-accent/20 ring-inset"
            style={{
              left: pos(hmToMin(b.inicio)),
              width: width(hmToMin(b.inicio), hmToMin(b.fim))
            }}
            title={`Expediente ${b.inicio}–${b.fim}`}
          />
        ))}
        {dayMeetings.map((m) => (
          <div
            key={m.id}
            className="absolute top-1 h-3 rounded bg-sky-500/40"
            style={{
              left: pos(hmToMin(m.inicio)),
              width: width(hmToMin(m.inicio), hmToMin(m.fim))
            }}
            title={`${m.nome} ${m.inicio}–${m.fim}`}
          />
        ))}
        {sessions.map((s, i) => (
          <div
            key={s.id}
            className="absolute top-6 h-7 rounded-md opacity-90 shadow"
            style={{
              left: pos(sessMin[i][0]),
              width: `max(3px, ${width(sessMin[i][0], sessMin[i][1])})`,
              background: color(s)
            }}
            title={`${s.label} ${minToHm(sessMin[i][0])}–${s.ended_at ? minToHm(sessMin[i][1]) : 'agora'}`}
          />
        ))}
        {nowMin >= from && nowMin <= to && (
          <div
            className="absolute inset-y-[-4px] w-0.5 rounded bg-bad"
            style={{ left: pos(nowMin) }}
          >
            <div className="absolute -top-1 -left-1 h-2.5 w-2.5 rounded-full bg-bad" />
          </div>
        )}
      </div>
      <div className="relative mt-1 h-4 text-[10px] text-muted">
        {hours.map((h) => (
          <span key={h} className="absolute -translate-x-1/2 tabular" style={{ left: pos(h) }}>
            {minToHm(h).slice(0, 2)}h
          </span>
        ))}
      </div>
    </div>
  )
}
