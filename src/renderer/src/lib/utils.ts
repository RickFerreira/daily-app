import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'
import { useEffect, useState } from 'react'
import { useApp } from './store'
import type { Issue } from '@shared/types'

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs))
}

/** Agora (respeitando o relógio simulado do main), atualizando a cada `ms`. */
export function useNow(ms = 1000): number {
  const offset = useApp((s) => s.offset)
  const [t, setT] = useState(() => Date.now() + offset)
  useEffect(() => {
    const id = setInterval(() => setT(Date.now() + offset), ms)
    return () => clearInterval(id)
  }, [ms, offset])
  return t
}

export const issueLabel = (i: Pick<Issue, 'titulo' | 'numero' | 'link'>): string =>
  i.titulo || (i.numero ? `#${i.numero}` : i.link || 'Sem título')

export const WEEKDAYS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb']
export const WEEKDAYS_LONG = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado']

/** Hora atual "HH:mm" */
export function hmNow(t: number): string {
  const d = new Date(t)
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

/** Bipe curto gerado na hora (sem arquivos de áudio). */
/**
 * Sons dos pop-ups (gerados na hora, sem arquivos):
 * - notify: aviso normal (dois toques curtos)
 * - timer: fim de uma contagem (arpejo de quatro notas, mais longo e diferente do aviso)
 */
export function beep(kind: 'notify' | 'timer' = 'notify'): void {
  try {
    const ctx = new AudioContext()
    const play = (freq: number, at: number, len = 0.35, type: OscillatorType = 'sine'): void => {
      const o = ctx.createOscillator()
      const g = ctx.createGain()
      o.type = type
      o.frequency.value = freq
      g.gain.setValueAtTime(0.0001, ctx.currentTime + at)
      g.gain.exponentialRampToValueAtTime(0.2, ctx.currentTime + at + 0.02)
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + at + len)
      o.connect(g).connect(ctx.destination)
      o.start(ctx.currentTime + at)
      o.stop(ctx.currentTime + at + len + 0.05)
    }
    if (kind === 'timer') {
      ;[523.25, 659.25, 783.99, 1046.5].forEach((f, i) => play(f, i * 0.16, 0.5, 'triangle'))
      play(1046.5, 0.8, 0.9, 'triangle')
      setTimeout(() => ctx.close(), 2200)
    } else {
      play(880, 0)
      play(1320, 0.15)
      setTimeout(() => ctx.close(), 1000)
    }
  } catch {
    /* sem áudio */
  }
}
