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
export function beep(): void {
  try {
    const ctx = new AudioContext()
    const play = (freq: number, at: number): void => {
      const o = ctx.createOscillator()
      const g = ctx.createGain()
      o.type = 'sine'
      o.frequency.value = freq
      g.gain.setValueAtTime(0.0001, ctx.currentTime + at)
      g.gain.exponentialRampToValueAtTime(0.18, ctx.currentTime + at + 0.02)
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + at + 0.35)
      o.connect(g).connect(ctx.destination)
      o.start(ctx.currentTime + at)
      o.stop(ctx.currentTime + at + 0.4)
    }
    play(880, 0)
    play(1320, 0.15)
    setTimeout(() => ctx.close(), 1000)
  } catch {
    /* sem áudio */
  }
}
