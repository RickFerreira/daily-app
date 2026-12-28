import type { StatusInput } from './types'
import { toBr } from './time'

export interface StatusField {
  key: string
  label: string
  value: string
  optional: boolean
}

/** Campos do /status na ordem em que o Discord pede. Opcionais vazios ficam de fora. */
export function statusFields(s: StatusInput): StatusField[] {
  const fields: StatusField[] = [
    { key: 'squad', label: 'squad', value: s.squad, optional: false },
    { key: 'issue', label: 'issue', value: s.issue_link.trim() || '-', optional: false },
    { key: 'modulo', label: 'modulo', value: s.modulo.trim() || '-', optional: false },
    { key: 'percentual', label: 'percentual', value: s.percentual, optional: false },
    { key: 'categoria', label: 'categoria', value: s.categoria, optional: false },
    {
      key: 'minutos_dedicados',
      label: 'minutos_dedicados',
      value: String(Math.max(0, Math.round(s.minutos))),
      optional: false
    },
    { key: 'atividades', label: 'atividades', value: s.atividades.trim(), optional: false },
    {
      key: 'impedimento',
      label: 'impedimento',
      value: s.impedimento.trim() || '-',
      optional: true
    },
    { key: 'due_date', label: 'due_date', value: toBr(s.due_date), optional: true },
    { key: 'data_daily', label: 'data_daily', value: toBr(s.data_daily), optional: true }
  ]
  return fields.filter((f) => !f.optional || f.value !== '')
}

/** Comando completo, útil para colar em notas ou conferir. */
export function statusCommand(s: StatusInput): string {
  return (
    '/status ' +
    statusFields(s)
      .map((f) => `${f.label}: ${f.value}`)
      .join(' ')
  )
}

/** Texto parecido com a mensagem que o bot publica. */
export function statusPreview(s: StatusInput, userName: string): string {
  return [
    '📌 Status Atual',
    `👤 Usuário: ${userName || '-'}`,
    `🐞 Issue: ${s.issue_link.trim() || '-'}`,
    `🔗 Squad: ${s.squad}`,
    `🔗 Módulo: ${s.modulo.trim() || '-'}`,
    `📊 Percentual: ${s.percentual}`,
    `📁 Categoria: ${s.categoria}`,
    `⏱️ Minutos dedicados no dia: ${Math.round(s.minutos)}`,
    `📌 Atividades: ${s.atividades.trim() || '-'}`,
    `🚫 Impedimento: ${s.impedimento.trim() || '-'}`,
    `⏱️ Due Date: ${s.due_date ? toBr(s.due_date) : 'null'}`
  ].join('\n')
}

/** Número da issue a partir do link (…/work_items/1402, …/issues/1402). */
export function issueNumber(link: string): string {
  const m =
    link.match(/(?:work_items|issues|merge_requests)\/(\d+)/) ?? link.match(/(\d+)\/?(?:[?#].*)?$/)
  return m ? m[1] : ''
}

/** Projeto do link (tudo antes de /-/), usado para sugerir módulo. */
export function issueProject(link: string): string {
  try {
    const url = new URL(link)
    return url.pathname.split('/-/')[0].replace(/^\/+/, '')
  } catch {
    return ''
  }
}

const GENERIC_GROUPS = ['componentes', 'components', 'groups', 'group']

/** Sugere módulo pelo primeiro segmento do caminho (ex.: ams3/... → AMS3). */
export function suggestModulo(link: string): string {
  const first = issueProject(link).split('/')[0]
  if (!first || GENERIC_GROUPS.includes(first.toLowerCase())) return ''
  return first.toUpperCase()
}
