import { describe, expect, it } from 'vitest'
import { buildSummary, summaryText } from '../src/shared/summary'
import { atTime } from '../src/shared/time'
import type { Issue, Meeting, StatusRecord, WorkSession } from '../src/shared/types'

const D1 = '2026-12-28'
const D2 = '2026-12-29'
const issue = {
  id: 1,
  link: 'https://x/-/work_items/1402',
  numero: '1402',
  titulo: 'Ajuste AMS3',
  modulo: 'AMS3',
  squad: 'TDF',
  categoria: 'Evolução de Produto',
  cor: '#8b5cf6',
  due_date: null,
  percentual: 'Menor que 50',
  archived: 0,
  parallel: 0,
  tipo: 'issue',
  estimate_min: null,
  next_step: '',
  created_at: 0
} as Issue
const daily = {
  id: 7,
  nome: 'Daily',
  dias: [1],
  data: null,
  inicio: '09:00',
  fim: '09:15',
  categoria: 'R',
  atividade: 'Daily',
  is_daily: 1,
  ativa: 1
} as Meeting
const sess = (
  id: number,
  issueId: number | null,
  meetingId: number | null,
  day: string,
  a: string,
  b: string
): WorkSession => ({
  id,
  issue_id: issueId,
  meeting_id: meetingId,
  label: '',
  started_at: atTime(day, a),
  ended_at: atTime(day, b),
  status_id: null
})
const status = (day: string, text: string, pct: string): StatusRecord => ({
  id: Math.random(),
  issue_id: 1,
  meeting_id: null,
  day,
  squad: 'TDF',
  issue_link: issue.link,
  modulo: 'AMS3',
  percentual: pct,
  categoria: 'Evolução de Produto',
  minutos: 0,
  ajuste_min: 0,
  atividades: text,
  impedimento: '-',
  due_date: '',
  data_daily: '',
  state: 'enviado',
  created_at: 0,
  sent_at: 0
})

const input = {
  now: atTime(D2, '18:00'),
  sessions: [
    sess(1, 1, null, D1, '08:00', '10:00'),
    sess(2, null, 7, D1, '09:00', '09:15'),
    sess(3, 1, null, D2, '08:00', '09:00')
  ],
  statuses: [
    status(D1, 'Ajustei o cálculo', 'Menor que 50'),
    status(D2, 'Corrigi os testes', 'Menor que 75')
  ],
  issues: [issue],
  meetings: [daily],
  plans: [
    {
      id: 1,
      day: D1,
      inicio: '15:00',
      fim: null,
      titulo: 'Revisar MR',
      issue_id: null,
      lembrar_min: null,
      done: 1,
      created_at: 0
    }
  ]
}

describe('resumos', () => {
  it('dia: minutos por tarefa, reuniões e itens feitos', () => {
    const d = buildSummary({ ...input, from: D1, to: D1 })
    expect(d.totalMin).toBe(135)
    expect(d.items.map((i) => [i.label, i.minutes])).toEqual([
      ['Ajuste AMS3', 120],
      ['Daily', 15]
    ])
    const t = summaryText(d, 'dia')
    expect(t).toContain('• Ajuste AMS3 (#1402): 2h · Menor que 50')
    expect(t).toContain('  - Ajustei o cálculo')
    expect(t).toContain('Reuniões: Daily (15min)')
    expect(t).toContain('Também feito: Revisar MR')
  })

  it('semana: soma os dias, último percentual e atividades com o dia', () => {
    const d = buildSummary({ ...input, from: D1, to: D2 })
    const it = d.items[0]
    expect(it.minutes).toBe(180)
    expect(it.percentual).toBe('Menor que 75')
    const t = summaryText(d, 'semana')
    expect(t).toContain('seg 28/12: Ajustei o cálculo')
    expect(t).toContain('ter 29/12: Corrigi os testes')
  })
})
