import { now as clockNow } from '../clock'
import type { Repo, Target } from '../db/repo'
import type { Meeting, StartMode, TimerState, WorkSession } from '../../shared/types'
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
  coffee: TimerState['coffee'] = null
  lastActivityAt = clockNow()
  readonly pomodoro: PomodoroEngine

  constructor(
    private repo: Repo,
    private onChange: (state: TimerState) => void
  ) {
    this.pomodoro = new PomodoroEngine(repo, () => this.emit())
    this.resumeAfterMeeting = repo.getKv<number[]>('resumeAfterMeeting', [])
    this.coffee = repo.getKv<TimerState['coffee']>('coffee', null)
  }

  state(): TimerState {
    return {
      running: this.repo.runningSessions(),
      resumeAfterMeeting: this.resumeAfterMeeting,
      focusMode: this.focusMode || this.pomodoro.isFocusing(),
      pomodoro: this.pomodoro.state,
      coffee: this.coffee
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
    this.closeStaleClock(Math.min(lastAlive, now), now)
    this.lastActivityAt = now
  }

  /** Ponto que ficou aberto de um dia anterior (esqueceu de bater a saída, PC desligou). */
  private closeStaleClock(lastAlive: number, now: number): void {
    const open = this.repo.openClock()
    if (!open || open.day === dayKey(now)) return
    this.repo.clockOut(Math.min(lastAlive, dayEnd(open.day) - 1))
  }

  heartbeat(now: number): void {
    const prev = this.repo.getKv<number>('lastAlive', now)
    this.closeStaleClock(prev, now)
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

  /** Bate a entrada sozinho ao começar algo, se a pessoa ainda não bateu (configurável). */
  private autoClockIn(now: number): void {
    if (!this.repo.getSettings().autoPonto || this.repo.openClock()) return
    this.repo.clockIn(dayKey(now), now)
  }

  /**
   * Play numa tarefa. `pause` encerra o que estiver rodando (tarefas e reunião);
   * `parallel` mantém tudo e conta junto. A pergunta é feita na interface, na hora.
   */
  startIssue(issueId: number, mode: StartMode = 'pause', now = clockNow()): void {
    if (this.isRunning({ issueId })) return
    if (!this.repo.getIssue(issueId)) return
    this.endCoffeeSilently()
    if (mode === 'pause') {
      for (const s of this.repo.runningSessions()) this.repo.endSession(s.id, now)
      this.setResume([])
    }
    this.autoClockIn(now)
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
    else this.startIssue(issueId, 'pause')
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

  /**
   * Entra numa reunião. Com `pause`, pausa as tarefas (lembrando quais eram, para voltar no fim);
   * com `parallel`, elas continuam contando junto.
   */
  joinMeeting(meeting: Meeting, mode: StartMode = 'pause', now = clockNow()): void {
    if (this.isRunning({ meetingId: meeting.id })) return
    this.endCoffeeSilently()
    const running = this.repo.runningSessions()
    const paused: number[] = []
    for (const s of running) {
      if (mode === 'parallel' && s.issue_id) continue
      this.repo.endSession(s.id, now)
      if (s.issue_id) paused.push(s.issue_id)
    }
    this.setResume([...new Set([...this.resumeAfterMeeting, ...paused])])
    this.autoClockIn(now)
    this.repo.startSession({ meetingId: meeting.id }, meeting.nome, now)
    this.emit()
  }

  /** Reunião avulsa, sem estar na agenda. */
  startAdHocMeeting(meeting: Meeting, mode: StartMode = 'pause'): void {
    this.joinMeeting(meeting, mode)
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

  /** Pausa para café: pausa tudo, lembra o que estava rodando e marca até quando vai. */
  startCoffee(minutes: number, now = clockNow()): void {
    const running = this.repo.runningSessions()
    running.forEach((s) => this.repo.endSession(s.id, now))
    const resume = running.filter((s) => s.issue_id).map((s) => s.issue_id!)
    this.setCoffee({ startedAt: now, until: now + minutes * 60_000, resume })
    this.emit()
  }

  /** Fim do café: retoma (ou não) o que estava rodando antes. */
  endCoffee(resume: boolean, now = clockNow()): void {
    const c = this.coffee
    if (!c) return
    this.setCoffee(null)
    if (resume) {
      for (const id of c.resume) {
        if (this.repo.getIssue(id) && !this.isRunning({ issueId: id })) {
          this.repo.startSession({ issueId: id }, this.labelFor({ issueId: id }), now)
        }
      }
    }
    this.emit()
  }

  /** Começar outra coisa durante o café encerra o café sem retomar nada. */
  private endCoffeeSilently(): void {
    if (this.coffee) this.setCoffee(null)
  }

  private setCoffee(c: TimerState['coffee']): void {
    this.coffee = c
    this.repo.setKv('coffee', c)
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
