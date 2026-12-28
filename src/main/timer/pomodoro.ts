import { now as clockNow } from '../clock'
import type { Repo } from '../db/repo'
import type { PomodoroMode, PomodoroState } from '../../shared/types'

const MIN = 60_000

export type PomodoroEvent =
  | { kind: 'workDone'; breakPhase: 'short' | 'long'; breakMin: number }
  | { kind: 'breakDone' }

/** Durações por modo: Pomodoro (configurável), 52/17 e Flowtime (trabalho aberto, pausa proporcional). */
export function durations(
  mode: PomodoroMode,
  cfg: { work: number; short: number; long: number }
): { work: number | null; short: number; long: number } {
  if (mode === '5217') return { work: 52, short: 17, long: 17 }
  if (mode === 'flowtime') return { work: null, short: 5, long: 15 }
  return { work: cfg.work, short: cfg.short, long: cfg.long }
}

/** Flowtime: pausa de ~1/5 do tempo focado, entre 5 e 20 minutos. */
export function flowtimeBreak(workMs: number): number {
  return Math.min(20, Math.max(5, Math.round(workMs / MIN / 5)))
}

export class PomodoroEngine {
  state: PomodoroState = {
    mode: 'pomodoro',
    phase: 'idle',
    startedAt: null,
    durationMin: null,
    cycle: 0,
    issueId: null
  }

  constructor(
    private repo: Repo,
    private onChange: () => void
  ) {}

  isFocusing(): boolean {
    return (
      this.state.phase === 'work' &&
      this.state.startedAt !== null &&
      this.repo.getSettings().focusDuringPomodoro
    )
  }

  startWork(issueId: number | null, mode?: PomodoroMode, now = clockNow()): void {
    const cfg = this.repo.getSettings().pomodoro
    const m = mode ?? this.state.mode ?? cfg.mode
    this.state = {
      mode: m,
      phase: 'work',
      startedAt: now,
      durationMin: durations(m, cfg).work,
      cycle:
        this.state.phase === 'idle'
          ? 1
          : this.state.phase === 'work'
            ? this.state.cycle
            : this.state.cycle + 1,
      issueId
    }
    this.onChange()
  }

  startBreak(phase: 'short' | 'long', minutes: number, now = clockNow()): void {
    this.logCurrent(now)
    this.state = { ...this.state, phase, startedAt: now, durationMin: minutes }
    this.onChange()
  }

  /** Flowtime: o usuário decide quando parar; a pausa é proporcional. */
  takeFlowBreak(now = clockNow()): number {
    const worked = this.state.startedAt ? now - this.state.startedAt : 0
    const min = flowtimeBreak(worked)
    this.startBreak('short', min, now)
    return min
  }

  nextBreak(): { phase: 'short' | 'long'; minutes: number } {
    const cfg = this.repo.getSettings().pomodoro
    const d = durations(this.state.mode, cfg)
    const long =
      this.state.mode === 'pomodoro' &&
      this.state.cycle > 0 &&
      this.state.cycle % cfg.cyclesBeforeLong === 0
    return long ? { phase: 'long', minutes: d.long } : { phase: 'short', minutes: d.short }
  }

  stop(now = clockNow()): void {
    if (this.state.phase === 'idle') return
    this.logCurrent(now)
    this.state = { ...this.state, phase: 'idle', startedAt: null, durationMin: null, cycle: 0 }
    this.onChange()
  }

  setMode(mode: PomodoroMode): void {
    this.state = { ...this.state, mode }
    this.onChange()
  }

  private logCurrent(now: number): void {
    const { startedAt, phase, mode, issueId } = this.state
    if (startedAt && phase !== 'idle' && now - startedAt > MIN) {
      this.repo.logPomodoro(issueId, mode, phase, startedAt, now)
    }
  }

  /** Chamado a cada tick: devolve um evento quando uma fase termina. */
  tick(now: number): PomodoroEvent | null {
    const { phase, startedAt, durationMin } = this.state
    if (phase === 'idle' || !startedAt || durationMin === null) return null
    if (now < startedAt + durationMin * MIN) return null
    if (phase === 'work') {
      const next = this.nextBreak()
      this.logCurrent(now)
      // fica "parado" esperando a pessoa iniciar a pausa
      this.state = { ...this.state, startedAt: null, durationMin: null }
      this.onChange()
      return { kind: 'workDone', breakPhase: next.phase, breakMin: next.minutes }
    }
    this.logCurrent(now)
    this.state = { ...this.state, startedAt: null, durationMin: null }
    this.onChange()
    return { kind: 'breakDone' }
  }
}
