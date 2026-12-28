import { powerMonitor } from 'electron'
import type { Repo } from '../db/repo'
import type { TimerEngine } from '../timer/engine'
import type { PopupManager } from '../notify/popup'
import type { PomodoroEvent } from '../timer/pomodoro'
import {
  emptyMemory,
  schedulerTick,
  type SchedEvent,
  type SchedulerMemory
} from '../../shared/scheduler'
import type { Meeting, NavRequest, PopupPayload, Reminder } from '../../shared/types'
import { dayKey, formatMinutes } from '../../shared/time'
import { now } from '../clock'

const MIN = 60_000
const TICK_MS = 20_000

let seq = 0
const pid = (kind: string): string => `${kind}-${++seq}`

/**
 * Coração dos lembretes: a cada tick roda a lógica pura de agenda (shared/scheduler) e transforma os
 * eventos em pop-ups. Também cuida de ociosidade, pomodoro, timeboxing e da fila do modo foco.
 */
export class Scheduler {
  private mem: SchedulerMemory
  private timer?: NodeJS.Timeout
  private idleSince: number | null = null
  private focusQueue: Reminder[] = []
  private wasFocusing = false
  private timeboxWarned = new Set<string>()

  constructor(
    private repo: Repo,
    private engine: TimerEngine,
    private popups: PopupManager,
    private navigate: (nav: NavRequest) => void,
    private onWater: () => void
  ) {
    const saved = repo.getKv<SchedulerMemory>('schedulerMemory', emptyMemory())
    this.mem = saved.day === dayKey(now()) ? saved : emptyMemory()
  }

  start(): void {
    this.tick()
    this.timer = setInterval(() => this.tick(), TICK_MS)
    powerMonitor.on('lock-screen', () => this.markIdle(now()))
    powerMonitor.on('suspend', () => this.markIdle(now()))
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer)
  }

  tick(): void {
    const t = now()
    this.engine.heartbeat(t)
    const settings = this.repo.getSettings()
    const state = this.engine.state()

    const { events, mem } = schedulerTick(
      {
        now: t,
        blocks: this.repo.listBlocks(),
        meetings: this.repo.listMeetings(),
        reminders: this.repo.listReminders(),
        running: state.running,
        lastActivityAt: this.engine.lastActivityAt,
        focusMode: state.focusMode,
        forgotPlayMin: settings.forgotPlayMin,
        dailyPrepMin: settings.dailyPrepMin
      },
      this.mem
    )
    this.mem = mem
    this.repo.setKv('schedulerMemory', mem)
    for (const ev of events) this.handle(ev)

    const pomo = this.engine.pomodoro.tick(t)
    if (pomo) this.handlePomodoro(pomo)

    // saiu do modo foco: entrega o que ficou guardado
    if (this.wasFocusing && !state.focusMode) this.flushFocusQueue()
    this.wasFocusing = state.focusMode

    this.checkIdle(t, settings.idleThresholdMin)
    this.checkTimebox(t)
  }

  // ---------- agenda ----------
  private handle(ev: SchedEvent): void {
    switch (ev.kind) {
      case 'workStart':
        return this.issuePicker(
          'workStart',
          '☀️',
          `Bom dia${this.firstName()}!`,
          'Qual issue você vai começar agora?'
        )
      case 'forgotPlay':
        return this.issuePicker(
          'forgotPlay',
          '⏱️',
          'Esqueceu de dar play?',
          'Você está no horário de trabalho e nenhum cronômetro está rodando.'
        )
      case 'lunch':
        return this.lunchOrEnd(false)
      case 'endOfDay':
        return this.lunchOrEnd(true)
      case 'meetingStart':
        return this.meetingStart(ev.meeting)
      case 'meetingEnd':
        return this.meetingEnd(ev.meeting)
      case 'dailyPrep':
        return this.show(
          {
            kind: 'dailyPrep',
            emoji: '🗣️',
            title: `${ev.meeting.nome} em ${this.repo.getSettings().dailyPrepMin} min`,
            body: 'Dê uma olhada no resumo do que você reportou e no que está fazendo hoje.',
            actions: [
              { key: 'open', label: 'Ver resumo', variant: 'primary' },
              { key: 'dismiss', label: 'Fechar', variant: 'ghost' }
            ],
            autoCloseSec: 300
          },
          (k) => k === 'open' && this.navigate({ page: 'today' })
        )
      case 'reminder':
        if (ev.queued) {
          this.focusQueue = [...this.focusQueue.filter((r) => r.id !== ev.reminder.id), ev.reminder]
          return
        }
        return this.reminderPopup(ev.reminder)
    }
  }

  private firstName(): string {
    const n = this.repo.getSettings().userName.trim().split(' ')[0]
    return n ? `, ${n}` : ''
  }

  private issuePicker(kind: string, emoji: string, title: string, body: string): void {
    const issues = this.repo.listIssues()
    this.show(
      {
        kind,
        emoji,
        title,
        body: issues.length ? body : `${body} Cadastre a issue em que vai trabalhar.`,
        issues: issues
          .slice(0, 6)
          .map((i) => ({ id: i.id, label: i.titulo || `#${i.numero}`, cor: i.cor })),
        actions: [
          { key: 'new', label: 'Nova issue', variant: 'primary' },
          { key: 'dismiss', label: 'Agora não', variant: 'ghost' }
        ]
      },
      (k) => {
        if (k.startsWith('issue:')) this.engine.startIssue(Number(k.slice(6)))
        else if (k === 'new' || k === 'open') this.navigate({ page: 'issues' })
      }
    )
  }

  private lunchOrEnd(end: boolean): void {
    const running = this.engine.state().running
    const pending = this.repo.pending(dayKey(now()), now())
    if (!running.length && !pending.length) return
    const n = pending.length
    this.show(
      {
        kind: end ? 'endOfDay' : 'lunch',
        emoji: end ? '🌙' : '🍽️',
        title: end ? 'Fim do expediente' : 'Hora do almoço',
        body:
          (running.length ? 'Pausar o cronômetro? ' : '') +
          (n
            ? `Você tem ${n} status para mandar. Dá para enviar agora ou ${end ? 'revisar tudo de uma vez' : 'guardar para o fim do dia'}.`
            : ''),
        actions: [
          {
            key: 'pause-status',
            label: n ? `Pausar e ver status (${n})` : 'Pausar',
            variant: 'primary'
          },
          ...(running.length && n ? [{ key: 'pause', label: 'Só pausar' }] : []),
          { key: 'snooze', label: end ? '+30 min' : 'Continuar', variant: 'ghost' as const }
        ]
      },
      (k) => {
        if (k === 'pause-status' || k === 'pause') this.engine.pauseAll()
        if (k === 'pause-status' && n) this.navigate({ page: 'pending' })
        if (k === 'snooze' && end) setTimeout(() => this.lunchOrEnd(true), 30 * MIN)
      }
    )
  }

  private meetingStart(m: Meeting): void {
    this.show(
      {
        kind: `meetingStart:${m.id}`,
        emoji: '📅',
        title: `${m.nome} começando (${m.inicio}–${m.fim})`,
        body: 'Vai participar? A issue atual pausa e volta a contar sozinha quando a reunião acabar.',
        actions: [
          { key: 'join', label: 'Entrar', variant: 'primary' },
          { key: 'skip', label: 'Pular', variant: 'ghost' }
        ],
        autoCloseSec: 15 * 60
      },
      (k) => {
        if (k === 'join') this.engine.joinMeeting(m)
      }
    )
  }

  private meetingEnd(m: Meeting): void {
    this.show(
      {
        kind: `meetingEnd:${m.id}`,
        emoji: '✅',
        title: `${m.nome} terminou?`,
        body: 'Encerre para retomar o que você estava fazendo. O status da reunião já vem preenchido.',
        actions: [
          { key: 'end-status', label: 'Encerrar e registrar status', variant: 'primary' },
          { key: 'end', label: 'Só encerrar' },
          { key: 'snooze', label: '+15 min', variant: 'ghost' }
        ]
      },
      (k) => {
        if (k === 'end' || k === 'end-status' || k === 'open') {
          this.engine.leaveMeeting(m.id)
          if (k !== 'end') this.navigate({ page: 'status', meetingId: m.id })
        } else {
          const key = `me:${m.id}`
          this.mem.snoozeUntil[key] = now() + 15 * MIN
          delete this.mem.fired[key]
        }
      }
    )
  }

  /** Chamado quando a reunião é encerrada pelo app (não pelo pop-up). */
  meetingLeft(meetingId: number): void {
    this.popups.dismissKind(`meetingEnd:${meetingId}`)
  }

  // ---------- saúde ----------
  reminderPopup(r: Reminder): void {
    const isWater = r.tipo === 'agua'
    const isEyes = r.tipo === 'visao'
    const guided = ['alongamento', 'respirar'].includes(r.tipo)
    this.show(
      {
        kind: `reminder:${r.id}`,
        emoji: r.emoji,
        title: r.titulo,
        body: r.mensagem,
        countdownSec: isEyes ? 20 : undefined,
        autoCloseSec: 180,
        actions: isWater
          ? [
              { key: 'drank', label: 'Bebi 💧', variant: 'primary' },
              { key: 'dismiss', label: 'Depois', variant: 'ghost' }
            ]
          : guided
            ? [
                {
                  key: 'open',
                  label: r.tipo === 'respirar' ? 'Respirar comigo' : 'Ver alongamentos',
                  variant: 'primary'
                },
                { key: 'dismiss', label: 'Feito', variant: 'ghost' }
              ]
            : [{ key: 'dismiss', label: 'Feito', variant: 'primary' }]
      },
      (k) => {
        if (k === 'drank') {
          this.repo.addWater(now())
          this.onWater()
        }
        if (k === 'open' && guided) this.navigate({ page: 'health' })
      }
    )
  }

  private flushFocusQueue(): void {
    const q = this.focusQueue
    this.focusQueue = []
    if (!q.length) return
    if (q.length === 1) return this.reminderPopup(q[0])
    this.show(
      {
        kind: 'focusQueue',
        emoji: '🧘',
        title: 'Enquanto você focava…',
        body: q.map((r) => `${r.emoji} ${r.titulo}`).join('\n'),
        actions: q.some((r) => r.tipo === 'agua')
          ? [
              { key: 'drank', label: 'Bebi água 💧', variant: 'primary' },
              { key: 'dismiss', label: 'Feito', variant: 'ghost' }
            ]
          : [{ key: 'dismiss', label: 'Feito', variant: 'primary' }],
        autoCloseSec: 300
      },
      (k) => {
        if (k === 'drank') {
          this.repo.addWater(now())
          this.onWater()
        }
      }
    )
  }

  // ---------- ociosidade ----------
  private markIdle(at: number): void {
    if (this.engine.state().running.length && this.idleSince === null) this.idleSince = at
  }

  private checkIdle(t: number, thresholdMin: number): void {
    if (thresholdMin <= 0) return
    const idleSec = powerMonitor.getSystemIdleTime()
    const running = this.engine.state().running
    if (idleSec >= thresholdMin * 60) {
      if (running.length && this.idleSince === null) this.idleSince = t - idleSec * 1000
      return
    }
    if (this.idleSince === null || idleSec > 5) return
    // voltou
    const since = this.idleSince
    this.idleSince = null
    const awayMin = Math.round((t - since) / MIN)
    if (awayMin < thresholdMin || !this.engine.state().running.length) return
    const labels = this.engine
      .state()
      .running.map((s) => s.label)
      .join(', ')
    this.show(
      {
        kind: 'idle',
        emoji: '💤',
        title: `Você ficou ${formatMinutes(awayMin)} ausente`,
        body: `O cronômetro de ${labels} continuou rodando. Quer descontar esse tempo?`,
        actions: [
          { key: 'discard', label: 'Descontar ausência', variant: 'primary' },
          { key: 'keep', label: 'Manter (estava trabalhando)', variant: 'ghost' }
        ]
      },
      (k) => k === 'discard' && this.engine.discardIdle(since)
    )
  }

  // ---------- timeboxing ----------
  private checkTimebox(t: number): void {
    const running = this.engine.state().running.filter((s) => s.issue_id)
    if (!running.length) return
    const totals = this.repo.issueTotals(t)
    for (const s of running) {
      const issue = this.repo.getIssue(s.issue_id!)
      if (!issue?.estimate_min) continue
      const key = `${issue.id}:${dayKey(t)}`
      if (this.timeboxWarned.has(key) || (totals[issue.id] ?? 0) < issue.estimate_min) continue
      this.timeboxWarned.add(key)
      this.show({
        kind: `timebox:${issue.id}`,
        emoji: '⏳',
        title: 'Estimativa atingida',
        body: `${issue.titulo || '#' + issue.numero} já passou de ${formatMinutes(issue.estimate_min)}. Vale reavaliar o escopo ou pedir ajuda?`,
        actions: [{ key: 'dismiss', label: 'Ok', variant: 'primary' }],
        autoCloseSec: 120
      })
    }
  }

  // ---------- pomodoro ----------
  private handlePomodoro(ev: PomodoroEvent): void {
    const p = this.engine.pomodoro
    if (ev.kind === 'workDone') {
      this.show(
        {
          kind: 'pomodoro',
          emoji: '🍅',
          title: 'Ciclo de foco concluído!',
          body: `Hora de uma pausa ${ev.breakPhase === 'long' ? 'longa' : 'curta'} de ${ev.breakMin} min. Levante, beba água, olhe pela janela.`,
          actions: [
            { key: 'break', label: `Começar pausa (${ev.breakMin} min)`, variant: 'primary' },
            { key: 'continue', label: 'Mais um ciclo' },
            { key: 'stop', label: 'Encerrar', variant: 'ghost' }
          ]
        },
        (k) => {
          if (k === 'break' || k === 'open') p.startBreak(ev.breakPhase, ev.breakMin)
          else if (k === 'continue') p.startWork(p.state.issueId)
          else if (k === 'stop') p.stop()
        }
      )
    } else {
      this.show(
        {
          kind: 'pomodoro',
          emoji: '⚡',
          title: 'Pausa encerrada',
          body: 'Pronto para o próximo ciclo de foco?',
          actions: [
            { key: 'work', label: 'Voltar ao foco', variant: 'primary' },
            { key: 'stop', label: 'Encerrar pomodoro', variant: 'ghost' }
          ]
        },
        (k) => {
          if (k === 'work' || k === 'open') p.startWork(p.state.issueId)
          else if (k === 'stop') p.stop()
        }
      )
    }
  }

  // ---------- util ----------
  show(payload: Omit<PopupPayload, 'id'>, handler: (key: string) => void = () => undefined): void {
    this.popups.show({ ...payload, id: pid(payload.kind) }, (key) => {
      handler(key)
      if (key === 'open') this.navigateDefault(payload.kind)
    })
  }

  private navigateDefault(kind: string): void {
    if (kind.startsWith('meetingEnd')) return
    if (kind === 'lunch' || kind === 'endOfDay') return this.navigate({ page: 'pending' })
    if (kind.startsWith('reminder')) return this.navigate({ page: 'health' })
    if (kind === 'pomodoro') return this.navigate({ page: 'focus' })
    this.navigate({ page: 'today' })
  }
}
