import { describe, expect, it } from 'vitest'
import { issueNumber, statusCommand, statusFields, statusPreview } from '../src/shared/status'
import type { StatusInput } from '../src/shared/types'

const base: StatusInput = {
  issue_id: 1,
  meeting_id: null,
  day: '2026-12-14',
  squad: 'TDF',
  issue_link: 'https://labgit.synchro.com.br/ams3/amssynchro4tdf/-/work_items/1402',
  modulo: 'AMS3',
  percentual: 'Concluída',
  categoria: 'Evolução de Produto',
  minutos: 200,
  ajuste_min: 0,
  atividades: 'Finalizei as mudanças, falta realizar os testes e abrir um novo MR',
  impedimento: '',
  due_date: '',
  data_daily: ''
}

describe('statusFields', () => {
  it('segue a ordem do /status e omite opcionais vazios, mas mantém impedimento "-"', () => {
    const f = statusFields(base)
    expect(f.map((x) => x.key)).toEqual([
      'squad',
      'issue',
      'modulo',
      'percentual',
      'categoria',
      'minutos_dedicados',
      'atividades',
      'impedimento'
    ])
    expect(f.find((x) => x.key === 'impedimento')!.value).toBe('-')
    expect(f.find((x) => x.key === 'minutos_dedicados')!.value).toBe('200')
  })

  it('reunião sem issue usa "-"', () => {
    const f = statusFields({
      ...base,
      issue_link: '',
      modulo: '',
      due_date: '2027-01-10',
      data_daily: '2026-12-11'
    })
    expect(f.find((x) => x.key === 'issue')!.value).toBe('-')
    expect(f.find((x) => x.key === 'modulo')!.value).toBe('-')
    expect(f.find((x) => x.key === 'due_date')!.value).toBe('10/01/2027')
    expect(f.find((x) => x.key === 'data_daily')!.value).toBe('11/12/2026')
  })
})

describe('statusPreview', () => {
  it('imita a mensagem do bot', () => {
    const p = statusPreview(base, 'Nicole')
    expect(p).toContain('📊 Percentual: Concluída')
    expect(p).toContain('⏱️ Minutos dedicados no dia: 200')
    expect(p).toContain('⏱️ Due Date: null')
  })
})

describe('comando completo', () => {
  it('vira uma linha só mesmo com quebras nas atividades', () => {
    const c = statusCommand({ ...base, atividades: 'Fiz A\n\nFiz B' })
    expect(c).not.toContain('\n')
    expect(c).toContain('atividades: Fiz A Fiz B')
    expect(c.startsWith('/status squad: TDF issue: ')).toBe(true)
  })
})

describe('issue helpers', () => {
  it('extrai o número da issue', () => {
    expect(issueNumber(base.issue_link)).toBe('1402')
    expect(issueNumber('https://labgit.synchro.com.br/componentes/syn4tdf/-/issues/77')).toBe('77')
  })
})
