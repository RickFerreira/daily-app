import { describe, expect, it } from 'vitest'
import { summarizeJornada } from '../src/shared/jornada'
import { atTime } from '../src/shared/time'

const D = '2026-12-28'
const at = (hm: string): number => atTime(D, hm)

describe('summarizeJornada', () => {
  it('entrou atrasado: saída prevista empurra', () => {
    const s = summarizeJornada([{ entrada: at('09:00'), saida: null }], at('10:00'), 480)
    expect(s.workedMin).toBe(60)
    expect(s.remainingMin).toBe(420)
    expect(s.predictedEnd).toBe(at('17:00'))
    expect(s.clockedIn).toBe(true)
  })

  it('almoço longo também empurra a saída', () => {
    const s = summarizeJornada(
      [
        { entrada: at('08:00'), saida: at('12:00') },
        { entrada: at('13:30'), saida: null }
      ],
      at('14:00'),
      480
    )
    expect(s.workedMin).toBe(270)
    expect(s.predictedEnd).toBe(at('17:30'))
    expect(s.breaks).toEqual([{ from: at('12:00'), to: at('13:30') }])
  })

  it('jornada de 4h completa', () => {
    const s = summarizeJornada([{ entrada: at('08:00'), saida: null }], at('12:10'), 240)
    expect(s.done).toBe(true)
    expect(s.predictedEnd).toBe(at('12:00'))
    expect(s.remainingMin).toBe(0)
  })

  it('fora (saiu e não voltou): sem previsão', () => {
    const s = summarizeJornada([{ entrada: at('08:00'), saida: at('12:00') }], at('12:30'), 480)
    expect(s.clockedIn).toBe(false)
    expect(s.predictedEnd).toBeNull()
    expect(s.remainingMin).toBe(240)
  })
})
