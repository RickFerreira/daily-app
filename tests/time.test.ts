import { describe, expect, it } from 'vitest'
import { atTime, minutesInDay, toBr } from '../src/shared/time'

const D = '2026-12-28'
const at = (hm: string, day = D): number => atTime(day, hm)

describe('minutesInDay', () => {
  it('soma sessões encerradas', () => {
    expect(
      minutesInDay(
        [
          { started_at: at('08:00'), ended_at: at('09:30') },
          { started_at: at('10:00'), ended_at: at('10:20') }
        ],
        D,
        at('12:00')
      )
    ).toBe(110)
  })

  it('conta sessão rodando até agora', () => {
    expect(minutesInDay([{ started_at: at('08:00'), ended_at: null }], D, at('08:45'))).toBe(45)
  })

  it('não conta duas vezes intervalos sobrepostos', () => {
    const s = [
      { started_at: at('08:00'), ended_at: at('09:00') },
      { started_at: at('08:30'), ended_at: at('09:30') }
    ]
    expect(minutesInDay(s, D, at('12:00'))).toBe(90)
  })

  it('corta na meia-noite', () => {
    const s = [{ started_at: at('23:00', '2026-12-27'), ended_at: at('01:00') }]
    expect(minutesInDay(s, '2026-12-27', at('12:00'))).toBe(60)
    expect(minutesInDay(s, D, at('12:00'))).toBe(60)
  })
})

describe('toBr', () => {
  it('formata para dd/mm/aaaa', () => {
    expect(toBr('2026-12-05')).toBe('05/12/2026')
    expect(toBr('')).toBe('')
  })
})
