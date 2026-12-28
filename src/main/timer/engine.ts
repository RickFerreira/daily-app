import { now as clockNow } from '../clock'
import type { Repo, Target } from '../db/repo'
import type { Meeting, TimerState, WorkSession } from '../../shared/types'
import { dayEnd, dayKey } from '../../shared/time'
import { PomodoroEngine } from './pomodoro'

/**
 * Cronômetro baseado em sessões (início/fim gravados no banco). Nada fica "somando" em memória:
 * o tempo é sempre calculado a partir dos timestamps, então sobrevive a fechamento e travamentos.
 */
export class TimerEngine {
  /** issues que estavam rodando antes de entrar numa reunião */
  private resumeAfterMeeting: number[] = []
  focusMode = false
  lastActivityAt = clockNow()
  readonly pomodoro: PomodoroEngine

  constructor(
    private repo: Repo,
    private onChange: (state: TimerState) => void
  ) {
    this.pomodoro = new PomodoroEngine(repo, () => this.emit())
    this.resumeAfterMeeting = repo.getKv<number[]>('resumeAfterMeeting', [])
  }

  state(): TimerState {
    return {
      running: this.repo.runningSessions(),
      resumeAfterMeeting: this.resumeAfterMeeting,
      focusMode: this.focusMode || this.pomodoro.isFocusing(),
      pomodoro: this.pomodoro.state
    }
  }

  emit(): void {
    if (this.repo.runningSessions().length) this.lastActivityAt = clockNow()
    this.onChange(this.state())
  }

  /**
   * Ao abrir o app: sessões que ficaram abertas (app fechado à força, PC desligado) são encerradas
   * no último "sinal de vida" registrado.
   */
  recoverOnBoot(now: number): void {
    const lastAlive = this.repo.getKv<number>('lastAlive', now)
    for (const s of this.repo.runningSessions())
      this.repo.endSession(s.id, Math.min(lastAlive, now))
    this.setResume([])
    this.lastActivityAt = now
  }

  heartbeat(now: number): void {
    this.repo.setKv('lastAlive', now)
    this.splitAtMidnight(now)
  }

  /** Corta sessões que atravessam a meia-noite, para cada dia ter seu próprio status. */
  private splitAtMidnight(now: number): void {
    for (const s of this.repo.runningSessions()) {
      const end = dayEnd(dayKey(s.started_at))
      if (now >= end) {
        this.repo.endSession(s.id, end - 1)
        this.repo.startSession({ issueId: s.issue_id, meetingId: s.meeting_id }, s.label, end)
      }
    }
  }

  private labelFor(target: Target): string {
    if (target.issueId) {
      const i = this.repo.getIssue(target.issueId)
      return i ? i.titulo || `#${i.numero}` : ''
    }
    if (target.meetingId) return this.repo.getMeeting(target.meetingId)?.nome ?? 'Reunião'
    return ''
  }

  isRunning(target: Target): WorkSession | undefined {
    return this.repo
      .runningSessions()
      .find((s) =>
        target.issueId
          ? s.issue_id === target.issueId
          : s.meeting_id === target.meetingId && !s.issue_id
      )
  }

  /** Play numa issue. Se ela não for "paralela", pausa as outras não paralelas. */
  startIssue(issueId: number, now = clockNow()): void {
    if (this.isRunning({ issueId })) return
    const issue = this.repo.getIssue(issueId)
    if (!issue) return
    const running = this.repo.runningSessions()
    if (running.some((s) => s.meeting_id && !s.issue_id)) {
      // está em reunião: a issue entra na fila para voltar quando a reunião acabar
      if (!this.resumeAfterMeeting.includes(issueId))
        this.setResume([...this.resumeAfterMeeting, issueId])
      this.emit()
      return
    }
    if (!issue.parallel) {
      for (const s of running) {
        if (!s.issue_id) continue
        const other = this.repo.getIssue(s.issue_id)
        if (!other?.parallel) this.repo.endSession(s.id, now)
      }
    }
    this.repo.startSession({ issueId }, this.labelFor({ issueId }), now)
    this.emit()
  }

  stopIssue(issueId: number, now = clockNow()): void {
    const s = this.isRunning({ issueId })
    if (s) this.repo.endSession(s.id, now)
    this.setResume(this.resumeAfterMeeting.filter((id) => id !== issueId))
    this.emit()
  }

  toggleIssue(issueId: number): void {
    if (this.isRunning({ issueId })) this.stopIssue(issueId)
    else this.startIssue(issueId)
  }

  /** Pausa tudo (almoço, fim do turno). */
  pauseAll(now = clockNow()): number[] {
    const running = this.repo.runningSessions()
    running.forEach((s) => this.repo.endSession(s.id, now))
    this.setResume([])
    this.pomodoro.stop()
    this.emit()
    return running.filter((s) => s.issue_id).map((s) => s.issue_id!)
  }

  /** Entra numa reunião: pausa as issues (lembrando quais eram) e liga o cronômetro da reunião. */
  joinMeeting(meeting: Meeting, now = clockNow()): void {
    if (this.isRunning({ meetingId: meeting.id })) return
    const running = this.repo.runningSessions()
    const paused: number[] = []
    for (const s of running) {
      this.repo.endSession(s.id, now)
      if (s.issue_id) paused.push(s.issue_id)
    }
    this.setResume([...new Set([...this.resumeAfterMeeting, ...paused])])
    this.repo.startSession({ meetingId: meeting.id }, meeting.nome, now)
    this.emit()
  }

  /** Reunião avulsa, sem estar na agenda. */
  startAdHocMeeting(meeting: Meeting): void {
    this.joinMeeting(meeting)
  }

  /** Sai da reunião e retoma as issues que estavam rodando antes. */
  leaveMeeting(meetingId: number, now = clockNow()): void {
    const s = this.isRunning({ meetingId })
    if (s) this.repo.endSession(s.id, now)
    const toResume = this.resumeAfterMeeting
    this.setResume([])
    const stillInMeeting = this.repo.runningSessions().some((r) => r.meeting_id && !r.issue_id)
    if (!stillInMeeting) {
      for (const id of toResume) {
        if (this.repo.getIssue(id) && !this.isRunning({ issueId: id })) {
          this.repo.startSession({ issueId: id }, this.labelFor({ issueId: id }), now)
        }
      }
    }
    this.emit()
  }

  /** Remove um período ausente: encerra as sessões no início da ausência e reabre agora. */
  discardIdle(idleStart: number, now = clockNow()): void {
    for (const s of this.repo.runningSessions()) {
      this.repo.endSession(s.id, Math.max(s.started_at, idleStart))
      this.repo.startSession({ issueId: s.issue_id, meetingId: s.meeting_id }, s.label, now)
    }
    this.emit()
  }

  /**
   * Antes de marcar um status como enviado: se a issue está rodando, a sessão atual é cortada agora
   * para que o que vier depois conte para o próximo status.
   */
  splitRunning(target: Target, now = clockNow()): void {
    const s = this.isRunning(target)
    if (!s) return
    this.repo.endSession(s.id, now)
    this.repo.startSession(target, s.label, now)
  }

  setFocus(on: boolean): void {
    this.focusMode = on
    this.emit()
  }

  private setResume(ids: number[]): void {
    this.resumeAfterMeeting = ids
    this.repo.setKv('resumeAfterMeeting', ids)
  }

  /** Encerra tudo ao sair do app. */
  shutdown(now = clockNow()): void {
    for (const s of this.repo.runningSessions()) this.repo.endSession(s.id, now)
    this.repo.setKv('lastAlive', now)
  }
}
