import type { Meeting, Plan, Reminder, ScheduleBlock, WorkSession } from './types'
import { atTime, dayKey, hmToMin, weekdayOf } from './time'
import { COFFEE_COVERS } from './presets'

const MIN = 60_000

export interface SchedulerCtx {
  now: number
  blocks: ScheduleBlock[]
  meetings: Meeting[]
  reminders: Reminder[]
  running: Pick<WorkSession, 'issue_id' | 'meeting_id'>[]
  /** último momento em que algum cronômetro estava rodando (ou o app abriu) */
  lastActivityAt: number
  focusMode: boolean
  forgotPlayMin: number
  dailyPrepMin: number
  /** batidas de ponto de hoje (resumo). Sem batida, vale a agenda. */
  jornada?: { hasClock: boolean; clockedIn: boolean; done: boolean }
  /** em pausa para café */
  onCoffee?: boolean
  coffeeHorarios?: string[]
  plans?: Plan[]
}

export interface SchedulerMemory {
  day: string
  fired: Record<string, number>
  snoozeUntil: Record<string, number>
  wasInWork: boolean
}

export type SchedEvent =
  | { kind: 'workStart' }
  | { kind: 'lunch' }
  | { kind: 'endOfDay' }
  | { kind: 'meetingStart'; meeting: Meeting }
  | { kind: 'meetingEnd'; meeting: Meeting }
  | { kind: 'dailyPrep'; meeting: Meeting }
  | { kind: 'forgotPlay' }
  | { kind: 'blockStart' }
  | { kind: 'jornadaDone' }
  | { kind: 'coffeeTime' }
  | { kind: 'plan'; plan: Plan }
  | { kind: 'reminder'; reminder: Reminder; queued: boolean }

export function emptyMemory(): SchedulerMemory {
  return { day: '', fired: {}, snoozeUntil: {}, wasInWork: false }
}

export function blocksOfDay(blocks: ScheduleBlock[], day: string): ScheduleBlock[] {
  const wd = weekdayOf(day)
  return blocks
    .filter((b) => b.weekday === wd)
    .sort((a, b) => hmToMin(a.inicio) - hmToMin(b.inicio))
}

export function meetingsOfDay(meetings: Meeting[], day: string): Meeting[] {
  const wd = weekdayOf(day)
  return meetings
    .filter((m) => m.ativa && (m.data ? m.data === day : m.dias.includes(wd)))
    .sort((a, b) => hmToMin(a.inicio) - hmToMin(b.inicio))
}

export function isInWork(blocks: ScheduleBlock[], now: number): boolean {
  const day = dayKey(now)
  return blocksOfDay(blocks, day).some(
    (b) => now >= atTime(day, b.inicio) && now < atTime(day, b.fim)
  )
}

export function meetingNow(meetings: Meeting[], now: number): Meeting | undefined {
  const day = dayKey(now)
  return meetingsOfDay(meetings, day).find(
    (m) => now >= atTime(day, m.inicio) && now < atTime(day, m.fim)
  )
}

/** Uma volta do agendador: devolve os eventos que devem disparar agora e a memória atualizada. */
export function schedulerTick(
  ctx: SchedulerCtx,
  prev: SchedulerMemory
): { events: SchedEvent[]; mem: SchedulerMemory } {
  const { now } = ctx
  const day = dayKey(now)
  const mem: SchedulerMemory =
    prev.day === day
      ? {
          day,
          fired: { ...prev.fired },
          snoozeUntil: { ...prev.snoozeUntil },
          wasInWork: prev.wasInWork
        }
      : { day, fired: {}, snoozeUntil: {}, wasInWork: false }
  const events: SchedEvent[] = []
  const once = (key: string, cond: boolean, ev: () => SchedEvent): void => {
    if (cond && mem.fired[key] === undefined) {
      mem.fired[key] = now
      events.push(ev())
    }
  }

  const blocks = blocksOfDay(ctx.blocks, day)
  const jornada = ctx.jornada ?? { hasClock: false, clockedIn: false, done: false }
  const onCoffee = !!ctx.onCoffee
  const bySchedule = blocks.some((b) => now >= atTime(day, b.inicio) && now < atTime(day, b.fim))
  // com ponto batido hoje, "trabalhando" é estar com a entrada aberta (atrasos se ajustam sozinhos)
  const inWork = jornada.hasClock ? jornada.clockedIn : bySchedule
  const runningMeeting = ctx.running.find((r) => r.meeting_id !== null)
  const scheduledMeeting = meetingNow(ctx.meetings, now)
  const anyRunning = ctx.running.length > 0

  // Início de cada turno: o primeiro é o "bom dia"; os outros, a volta (ex.: do almoço)
  blocks.forEach((b, i) => {
    const s = atTime(day, b.inicio)
    const key = i === 0 ? 'workStart' : `start:${b.id}`
    if (now >= s && now < s + 60 * MIN && mem.fired[key] === undefined) {
      mem.fired[key] = now
      if (!anyRunning && !jornada.clockedIn)
        events.push({ kind: i === 0 ? 'workStart' : 'blockStart' })
    }
  })

  // Fim de cada turno: almoço (intermediário) ou fim do expediente (último).
  // Com ponto, o fim do dia vem quando a jornada completa (jornadaDone).
  blocks.forEach((b, i) => {
    const e = atTime(day, b.fim)
    const isLast = i === blocks.length - 1
    const key = `end:${b.id}`
    if (now >= e && now < e + 60 * MIN && mem.fired[key] === undefined) {
      mem.fired[key] = now
      if (isLast) {
        if (!jornada.hasClock) events.push({ kind: 'endOfDay' })
      } else if (!jornada.hasClock || jornada.clockedIn || anyRunning) {
        events.push({ kind: 'lunch' })
      }
    }
  })

  // Jornada completa
  once('jornada', jornada.hasClock && jornada.clockedIn && jornada.done, () => ({
    kind: 'jornadaDone'
  }))

  // Horários de café
  for (const h of ctx.coffeeHorarios ?? []) {
    const t = atTime(day, h)
    once(
      `coffee:${h}`,
      inWork && !onCoffee && !runningMeeting && now >= t && now < t + 30 * MIN,
      () => ({
        kind: 'coffeeTime'
      })
    )
  }

  // Itens planejados do dia com lembrete
  for (const p of ctx.plans ?? []) {
    if (p.done || p.lembrar_min === null || p.day !== day) continue
    const key = `plan:${p.id}`
    const at = Math.max(atTime(day, p.inicio) - p.lembrar_min * MIN, mem.snoozeUntil[key] ?? 0)
    once(key, now >= at && now < at + 30 * MIN, () => ({ kind: 'plan', plan: p }))
  }

  // Reuniões
  for (const m of meetingsOfDay(ctx.meetings, day)) {
    const start = atTime(day, m.inicio)
    const end = atTime(day, m.fim)
    if (m.is_daily && ctx.dailyPrepMin > 0) {
      once(`prep:${m.id}`, now >= start - ctx.dailyPrepMin * MIN && now < start - MIN, () => ({
        kind: 'dailyPrep',
        meeting: m
      }))
    }
    once(
      `ms:${m.id}`,
      now >= start - MIN && now < start + 10 * MIN && runningMeeting?.meeting_id !== m.id,
      () => ({
        kind: 'meetingStart',
        meeting: m
      })
    )
    const endKey = `me:${m.id}`
    const endAt = Math.max(end, mem.snoozeUntil[endKey] ?? 0)
    once(endKey, runningMeeting?.meeting_id === m.id && now >= endAt, () => ({
      kind: 'meetingEnd',
      meeting: m
    }))
  }

  // Esqueceu de dar play?
  if (inWork && !onCoffee && !anyRunning && !scheduledMeeting && ctx.forgotPlayMin > 0) {
    const idleFor = now - ctx.lastActivityAt
    const lastFired = mem.fired.forgot ?? 0
    if (idleFor >= ctx.forgotPlayMin * MIN && now - lastFired >= ctx.forgotPlayMin * MIN) {
      mem.fired.forgot = now
      events.push({ kind: 'forgotPlay' })
    }
  }

  // Lembretes de saúde e personalizados
  const enteringWork = inWork && !mem.wasInWork
  for (const r of ctx.reminders) {
    if (!r.ativo) continue
    const key = `r:${r.id}`
    if (r.hora) {
      const t = atTime(day, r.hora)
      once(key, now >= t && now < t + 30 * MIN, () => ({
        kind: 'reminder',
        reminder: r,
        queued: ctx.focusMode
      }))
      continue
    }
    if (!inWork || runningMeeting) continue
    if (onCoffee) {
      // durante o café nada aparece; visão, alongamento, postura e caminhada contam como feitos
      if (COFFEE_COVERS.includes(r.tipo)) mem.fired[key] = now
      continue
    }
    if (enteringWork || mem.fired[key] === undefined) {
      mem.fired[key] = now // começa a contar ao entrar no expediente (ou voltar do almoço)
      continue
    }
    if (now - mem.fired[key] >= r.intervalo_min * MIN) {
      mem.fired[key] = now
      events.push({ kind: 'reminder', reminder: r, queued: ctx.focusMode })
    }
  }
  mem.wasInWork = inWork

  return { events, mem }
}
