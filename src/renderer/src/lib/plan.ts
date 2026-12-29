import { hmToMin, minToHm } from '@shared/time'

/** Soma minutos a um "HH:mm" (limitado a 23:59). */
export const addMinutesHm = (hm: string, minutes: number): string =>
  minToHm(Math.min(23 * 60 + 59, hmToMin(hm) + minutes))
