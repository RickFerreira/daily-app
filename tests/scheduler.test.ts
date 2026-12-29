import { describe, expect, it } from 'vitest'
import {
  emptyMemory,
  schedulerTick,
  type SchedulerCtx,
  type SchedulerMemory
} from '../src/shared/scheduler'
import { atTime } from '../src/shared/time'
import type { Meeting, Reminder, ScheduleBlock } from '../src/shared/types'

const D = '2026-12-28' // segunda
const at = (hm: string): number => atTime(D, hm)
const blocks: ScheduleBlock[] = [
  { id: 1, weekday: 1, inicio: '08:00', fim: '12:00' },
  { id: 2, weekday: 1, inicio: '13:00', fim: '17:00' }
]
const daily: Meeting = {
  id: 7,
  nome: 'Daily',
  dias: [1, 2, 3, 4, 5],
  data: null,
  inicio: '09:00',
  fim: '09:15',
  categoria: 'Reunião de planning, retrospective, review',
  atividade: 'Daily',
  is_daily: 1,
  ativa: 1
}
const water: Reminder = {
  id: 3,
  tipo: 'agua',
  emoji: '💧',
  titulo: 'Água',
  mensagem: '',
  intervalo_min: 60,
  hora: null,
  ativo: 1,
  custom: 0
}

function ctx(now: number, extra: Partial<SchedulerCtx> = {}): SchedulerCtx {
  return {
    now,
    blocks,
    meetings: [daily],
    reminders: [water],
    running: [],
    lastActivityAt: now,
    focusMode: false,
    forgotPlayMin: 15,
    dailyPrepMin: 5,
    ...extra
  }
}

function run(
  times: [string, Partial<SchedulerCtx>?][],
  mem: SchedulerMemory = emptyMemory()
): { kinds: string[][]; mem: SchedulerMemory } {
  const kinds: string[][] = []
  for (const [hm, extra] of times) {
    const r = schedulerTick(ctx(at(hm), extra), mem)
    mem = r.mem
    kinds.push(r.events.map((e) => e.kind))
  }
  return { kinds, mem }
}

describe('schedulerTick', () => {
  it('avisa início do expediente uma vez só', () => {
    const { kinds } = run([['08:00'], ['08:01']])
    expect(kinds[0]).toContain('workStart')
    expect(kinds[1]).not.toContain('workStart')
  })

  it('não avisa início se já tem cronômetro rodando', () => {
    const { kinds } = run([['08:00', { running: [{ issue_id: 1, meeting_id: null }] }]])
    expect(kinds[0]).not.toContain('workStart')
  })

  it('almoço no fim do primeiro bloco e fim do dia no último', () => {
    const { kinds } = run([['12:00'], ['17:00']])
    expect(kinds[0]).toContain('lunch')
    expect(kinds[1]).toContain('endOfDay')
  })

  it('prepara a daily, avisa início e fim da reunião', () => {
    const inMeeting = { running: [{ issue_id: null, meeting_id: 7 }] }
    const { kinds } = run([['08:55'], ['09:00'], ['09:10', inMeeting], ['09:15', inMeeting]])
    expect(kinds[0]).toContain('dailyPrep')
    expect(kinds[1]).toContain('meetingStart')
    expect(kinds[2]).not.toContain('meetingEnd')
    expect(kinds[3]).toContain('meetingEnd')
  })

  it('soneca do fim da reunião', () => {
    const inMeeting = { running: [{ issue_id: null, meeting_id: 7 }] }
    let { mem } = run([['09:15', inMeeting]])
    mem = { ...mem, snoozeUntil: { 'me:7': at('09:30') } }
    delete mem.fired['me:7']
    const r = run(
      [
        ['09:20', inMeeting],
        ['09:30', inMeeting]
      ],
      mem
    )
    expect(r.kinds[0]).not.toContain('meetingEnd')
    expect(r.kinds[1]).toContain('meetingEnd')
  })

  it('esqueceu o play só no expediente e fora de reunião', () => {
    const { kinds } = run([
      ['10:00', { lastActivityAt: at('09:40') }],
      ['09:05', { lastActivityAt: at('08:00') }],
      ['12:30', { lastActivityAt: at('11:00') }]
    ])
    expect(kinds[0]).toContain('forgotPlay')
    expect(kinds[1]).not.toContain('forgotPlay') // horário da daily
    expect(kinds[2]).not.toContain('forgotPlay') // almoço
  })

  it('lembrete de água por intervalo, reiniciando ao voltar do almoço', () => {
    const { kinds } = run([
      ['08:00'],
      ['08:59'],
      ['09:00'],
      ['11:59'],
      ['12:30'],
      ['13:00'],
      ['13:30'],
      ['14:00']
    ])
    expect(kinds[2]).toContain('reminder')
    expect(kinds[4]).not.toContain('reminder')
    expect(kinds[5]).not.toContain('reminder') // começa a contar de novo
    expect(kinds[6]).not.toContain('reminder')
    expect(kinds[7]).toContain('reminder')
  })

  it('modo foco marca o lembrete como guardado', () => {
    let mem = run([['08:00']]).mem
    const r = schedulerTick(ctx(at('09:01'), { focusMode: true }), mem)
    mem = r.mem
    const ev = r.events.find((e) => e.kind === 'reminder')
    expect(ev && ev.kind === 'reminder' && ev.queued).toBe(true)
  })

  it('zera a memória num novo dia', () => {
    const { mem } = run([['08:00']])
    const next = schedulerTick(ctx(atTime('2027-01-04', '08:00')), mem)
    expect(next.events.map((e) => e.kind)).toContain('workStart')
  })
})

describe('ponto, café e planos', () => {
  const clockedOut = { hasClock: true, clockedIn: false, done: false }
  const clockedIn = { hasClock: true, clockedIn: true, done: false }

  it('volta do almoço pergunta só se não bateu a entrada', () => {
    const a = run([['13:00', { jornada: clockedOut }]])
    expect(a.kinds[0]).toContain('blockStart')
    const b = run([['13:00', { jornada: clockedIn }]])
    expect(b.kinds[0]).not.toContain('blockStart')
  })

  it('com ponto, o fim do dia vem pela jornada, não pelo fim do bloco', () => {
    const { kinds } = run([
      ['17:00', { jornada: clockedIn }],
      ['17:20', { jornada: { ...clockedIn, done: true } }]
    ])
    expect(kinds[0]).not.toContain('endOfDay')
    expect(kinds[1]).toContain('jornadaDone')
  })

  it('com ponto fechado (almoço longo) não está em expediente: sem lembretes nem "esqueceu o play"', () => {
    const { kinds } = run([
      ['08:00', { jornada: clockedIn }],
      ['13:30', { jornada: clockedOut, lastActivityAt: at('12:00') }]
    ])
    expect(kinds[1]).not.toContain('forgotPlay')
    expect(kinds[1]).not.toContain('reminder')
  })

  it('café: avisa no horário e zera a contagem dos lembretes cobertos', () => {
    const eyes: Reminder = { ...water, id: 9, tipo: 'visao', intervalo_min: 45 }
    const base = { reminders: [water, eyes], coffeeHorarios: ['10:00'] }
    const r = run([
      ['08:00', base],
      ['10:00', base],
      ['10:10', { ...base, onCoffee: true }],
      ['10:50', base],
      ['10:56', base]
    ])
    expect(r.kinds[1]).toContain('coffeeTime')
    expect(r.kinds[2]).toEqual([]) // nada durante o café
    expect(r.kinds[3]).toEqual([]) // visão recomeçou a contar às 10:10
    expect(r.kinds[4]).toContain('reminder')
  })

  it('lembra item planejado no horário com antecedência e respeita a soneca', () => {
    const plan = {
      id: 5,
      day: D,
      inicio: '10:00',
      fim: null,
      titulo: 'Revisar MR',
      issue_id: null,
      lembrar_min: 5,
      done: 0,
      created_at: 0
    }
    const first = run([
      ['09:54', { plans: [plan] }],
      ['09:55', { plans: [plan] }]
    ])
    expect(first.kinds[0]).not.toContain('plan')
    expect(first.kinds[1]).toContain('plan')
    const mem = { ...first.mem, snoozeUntil: { 'plan:5': at('10:05') } }
    delete mem.fired['plan:5']
    const r = run(
      [
        ['10:00', { plans: [plan] }],
        ['10:05', { plans: [plan] }]
      ],
      mem
    )
    expect(r.kinds[0]).not.toContain('plan')
    expect(r.kinds[1]).toContain('plan')
  })
})
