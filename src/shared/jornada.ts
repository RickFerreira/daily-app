import type { ClockEntry } from './types'

const MIN = 60_000

export interface JornadaSummary {
  /** minutos trabalhados (soma das batidas) */
  workedMin: number
  targetMin: number
  remainingMin: number
  clockedIn: boolean
  hasClock: boolean
  firstIn: number | null
  lastOut: number | null
  /** quando a jornada completa: horário previsto (dentro) ou em que completou */
  predictedEnd: number | null
  done: boolean
  /** pausas entre uma saída e a entrada seguinte */
  breaks: { from: number; to: number }[]
}

/**
 * Resume as batidas de ponto de um dia. Se a pessoa entrou mais tarde ou voltou tarde do almoço,
 * a saída prevista se ajusta sozinha, porque é sempre "agora + o que falta".
 */
export function summarizeJornada(
  entries: Pick<ClockEntry, 'entrada' | 'saida'>[],
  now: number,
  targetMin: number
): JornadaSummary {
  const list = [...entries].sort((a, b) => a.entrada - b.entrada)
  let workedMs = 0
  let doneAt: number | null = null
  const target = targetMin * MIN
  for (const e of list) {
    const end = e.saida ?? now
    const dur = Math.max(0, end - e.entrada)
    if (doneAt === null && workedMs + dur >= target) doneAt = e.entrada + (target - workedMs)
    workedMs += dur
  }
  const breaks: JornadaSummary['breaks'] = []
  for (let i = 1; i < list.length; i++) {
    const prevOut = list[i - 1].saida
    if (prevOut) breaks.push({ from: prevOut, to: list[i].entrada })
  }
  const clockedIn = list.some((e) => e.saida === null)
  const workedMin = Math.floor(workedMs / MIN)
  const remainingMin = Math.max(0, targetMin - workedMin)
  const done = workedMs >= target && list.length > 0
  return {
    workedMin,
    targetMin,
    remainingMin,
    clockedIn,
    hasClock: list.length > 0,
    firstIn: list[0]?.entrada ?? null,
    lastOut: [...list].reverse().find((e) => e.saida)?.saida ?? null,
    predictedEnd: done ? doneAt : clockedIn ? now + (target - workedMs) : null,
    done,
    breaks
  }
}
