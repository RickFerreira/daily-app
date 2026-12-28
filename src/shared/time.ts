import type { WorkSession } from './types'

const pad = (n: number): string => String(n).padStart(2, '0')

/** yyyy-MM-dd no fuso local. */
export function dayKey(ts: number | Date): string {
  const d = typeof ts === 'number' ? new Date(ts) : ts
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/** Início do dia (00:00 local) em ms. */
export function dayStart(day: string): number {
  const [y, m, d] = day.split('-').map(Number)
  return new Date(y, m - 1, d, 0, 0, 0, 0).getTime()
}

export function dayEnd(day: string): number {
  const [y, m, d] = day.split('-').map(Number)
  return new Date(y, m - 1, d + 1, 0, 0, 0, 0).getTime()
}

export function addDays(day: string, n: number): string {
  const [y, m, d] = day.split('-').map(Number)
  return dayKey(new Date(y, m - 1, d + n))
}

export function weekdayOf(day: string): number {
  return new Date(dayStart(day)).getDay()
}

/** "HH:mm" → minutos desde 00:00. */
export function hmToMin(hm: string): number {
  const [h, m] = hm.split(':').map(Number)
  return h * 60 + (m || 0)
}

export function minToHm(min: number): string {
  const m = ((Math.round(min) % 1440) + 1440) % 1440
  return `${pad(Math.floor(m / 60))}:${pad(m % 60)}`
}

/** Timestamp de "HH:mm" num dia. */
export function atTime(day: string, hm: string): number {
  return dayStart(day) + hmToMin(hm) * 60_000
}

/** yyyy-MM-dd → dd/mm/aaaa (formato do bot). */
export function toBr(day: string | null | undefined): string {
  if (!day) return ''
  const [y, m, d] = day.split('-')
  return `${d}/${m}/${y}`
}

/** Milissegundos de uma sessão que caem dentro de um dia (corta na meia-noite). */
export function sessionMsInDay(
  s: Pick<WorkSession, 'started_at' | 'ended_at'>,
  day: string,
  now: number
): number {
  const start = Math.max(s.started_at, dayStart(day))
  const end = Math.min(s.ended_at ?? now, dayEnd(day))
  return Math.max(0, end - start)
}

/**
 * Minutos de um conjunto de sessões num dia. Sessões sobrepostas (rodando em paralelo
 * para o mesmo alvo) são unidas para não contar o mesmo intervalo duas vezes.
 */
export function minutesInDay(
  sessions: Pick<WorkSession, 'started_at' | 'ended_at'>[],
  day: string,
  now: number
): number {
  const from = dayStart(day)
  const to = dayEnd(day)
  const ranges = sessions
    .map((s) => [Math.max(s.started_at, from), Math.min(s.ended_at ?? now, to)] as const)
    .filter(([a, b]) => b > a)
    .sort((a, b) => a[0] - b[0])
  let total = 0
  let curStart = -1
  let curEnd = -1
  for (const [a, b] of ranges) {
    if (a > curEnd) {
      if (curEnd > curStart) total += curEnd - curStart
      curStart = a
      curEnd = b
    } else if (b > curEnd) {
      curEnd = b
    }
  }
  if (curEnd > curStart) total += curEnd - curStart
  return Math.round(total / 60_000)
}

/** 00:00:00 */
export function formatClock(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000))
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  return `${pad(h)}:${pad(m)}:${pad(s)}`
}

/** 1h 25min */
export function formatMinutes(min: number): string {
  const m = Math.round(min)
  if (m < 60) return `${m}min`
  const h = Math.floor(m / 60)
  const r = m % 60
  return r ? `${h}h ${r}min` : `${h}h`
}
