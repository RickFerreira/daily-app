import type { Repo, Target } from './db/repo'
import type { TimerEngine } from './timer/engine'
import type { DailyPrep, StatusPrep } from '../shared/api'
import type { StatusInput, StatusRecord } from '../shared/types'
import { addDays, dayKey, minutesInDay } from '../shared/time'
import { MEETING_CATEGORY } from '../shared/presets'
import { now } from './clock'

export class StatusService {
  constructor(
    private repo: Repo,
    private timer: TimerEngine
  ) {}

  /** Monta o formulário do assistente: tudo que dá para saber da issue/reunião + minutos das sessões. */
  prepare(t: {
    issueId?: number | null
    meetingId?: number | null
    day?: string
    statusId?: number
  }): StatusPrep {
    const settings = this.repo.getSettings()
    const today = dayKey(now())

    // edição de um status já existente (histórico)
    if (t.statusId) {
      const st = this.repo.getStatus(t.statusId)
      if (st) {
        const issue = st.issue_id ? this.repo.getIssue(st.issue_id) : undefined
        const meeting = st.meeting_id ? this.repo.getMeeting(st.meeting_id) : undefined
        const { created_at: _c, sent_at: _s, state: _st, ...form } = st
        return {
          form,
          computedMinutes: st.minutos - st.ajuste_min,
          sessions: [],
          recent: st.issue_id
            ? this.repo.recentActivities(st.issue_id).filter((r) => r.id !== st.id)
            : [],
          hasDraft: st.state === 'rascunho',
          title: issue ? issue.titulo || `#${issue.numero}` : (meeting?.nome ?? 'Status'),
          cor: issue?.cor ?? '#94a3b8'
        }
      }
    }

    const day = t.day ?? today
    const target: Target = { issueId: t.issueId ?? null, meetingId: t.meetingId ?? null }
    const sessions =
      target.issueId || target.meetingId ? this.repo.unreportedSessions(day, target) : []
    const computed = minutesInDay(sessions, day, now())
    const draft = target.issueId || target.meetingId ? this.repo.draftFor(day, target) : undefined
    const issue = target.issueId ? this.repo.getIssue(target.issueId) : undefined
    const meeting = !issue && target.meetingId ? this.repo.getMeeting(target.meetingId) : undefined

    let form: StatusInput = {
      issue_id: issue?.id ?? null,
      meeting_id: meeting?.id ?? null,
      day,
      squad: issue?.squad || settings.defaultSquad,
      issue_link: issue?.link ?? '',
      modulo: issue?.modulo ?? '',
      percentual: issue?.percentual ?? (meeting ? 'Concluída' : settings.percentuais[0]),
      categoria: meeting
        ? meeting.categoria || MEETING_CATEGORY
        : issue?.categoria || settings.defaultCategoria,
      minutos: computed,
      ajuste_min: 0,
      atividades: meeting ? meeting.atividade || meeting.nome : '',
      impedimento: '',
      due_date: issue?.due_date ?? '',
      data_daily: day !== today ? day : ''
    }
    if (draft) {
      const { created_at: _c, sent_at: _s, state: _st, ...d } = draft
      form = { ...d, minutos: Math.max(0, computed + draft.ajuste_min) }
    }
    return {
      form,
      computedMinutes: computed,
      sessions,
      recent: issue ? this.repo.recentActivities(issue.id) : [],
      hasDraft: !!draft,
      title: issue ? issue.titulo || `#${issue.numero}` : (meeting?.nome ?? 'Novo status'),
      cor: issue?.cor ?? '#94a3b8'
    }
  }

  private syncIssue(input: StatusInput): void {
    if (!input.issue_id) return
    this.repo.patchIssue(input.issue_id, {
      percentual: input.percentual,
      due_date: input.due_date || null,
      modulo: input.modulo,
      squad: input.squad,
      categoria: input.categoria
    })
  }

  saveDraft(input: StatusInput): StatusRecord {
    const st = this.repo.saveStatus(input, 'rascunho')
    this.syncIssue(input)
    return st
  }

  /**
   * Marca como enviado: as sessões ainda não reportadas daquele dia passam a pertencer a este status,
   * então nunca são contadas de novo. Se a issue está rodando, a sessão atual é cortada agora.
   */
  markSent(input: StatusInput): StatusRecord {
    const target: Target = { issueId: input.issue_id, meetingId: input.meeting_id }
    const wasSent = input.id ? this.repo.getStatus(input.id)?.state === 'enviado' : false
    if (!wasSent && (target.issueId || target.meetingId)) {
      if (input.day === dayKey(now())) this.timer.splitRunning(target)
    }
    const st = this.repo.saveStatus(input, 'enviado')
    if (!wasSent && (target.issueId || target.meetingId)) {
      const ids = this.repo
        .unreportedSessions(input.day, target)
        .filter((s) => s.ended_at !== null)
        .map((s) => s.id)
      this.repo.linkSessions(ids, st.id)
    }
    this.syncIssue(input)
    return st
  }

  /** Resumo para falar na daily: o último dia com status e o que está em andamento hoje. */
  dailyPrep(): DailyPrep {
    const t = now()
    const today = dayKey(t)
    let lastDay: string | null = null
    let lastStatuses: StatusRecord[] = []
    for (let i = 1; i <= 10; i++) {
      const d = addDays(today, -i)
      const list = this.repo.listStatuses(d, d)
      if (list.length) {
        lastDay = d
        lastStatuses = list
        break
      }
    }
    const issues = this.repo.listIssues()
    const todaySessions = this.repo.sessionsOfDay(today)
    const todayList = issues.map((i) => ({
      label: i.titulo || `#${i.numero}`,
      cor: i.cor,
      minutes: minutesInDay(
        todaySessions.filter((s) => s.issue_id === i.id),
        today,
        t
      ),
      percentual: i.percentual,
      next_step: i.next_step
    }))
    return { lastDay, lastStatuses, today: todayList }
  }
}
