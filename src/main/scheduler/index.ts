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
import type {
  Meeting,
  NavRequest,
  Plan,
  PopupPayload,
  Reminder,
  StartMode
} from '../../shared/types'
import { summarizeJornada } from '../../shared/jornada'
import { COFFEE_COVERS, REMINDER_TIMERS } from '../../shared/presets'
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
  private coffeeEndShown = false

  constructor(
    private repo: Repo,
    private engine: TimerEngine,
    private popups: PopupManager,
    private navigate: (nav: NavRequest) => void,
    private onWater: () => void,
    private changed: (scope: string) => void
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
    const today = dayKey(t)
    const jornada = summarizeJornada(this.repo.clockOfDay(today), t, settings.jornadaMin)

    // fim da pausa para café
    if (state.coffee && t >= state.coffee.until && !this.coffeeEndShown) {
      this.coffeeEndShown = true
      this.coffeeEndPopup()
    }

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
        dailyPrepMin: settings.dailyPrepMin,
        jornada,
        onCoffee: !!state.coffee,
        coffeeHorarios: settings.coffee.horarios,
        plans: this.repo.plansOfDays(today, today)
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
          this.morningBody()
        )
      case 'blockStart':
        return this.issuePicker(
          'blockStart',
          '🔔',
          'Hora de voltar',
          'Seu turno começou. Bata o ponto e escolha com o que vai continuar.'
        )
      case 'jornadaDone':
        return this.jornadaDone()
      case 'coffeeTime':
        return this.coffeeTime()
      case 'plan':
        return this.planPopup(ev.plan)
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
            body: 'Dê uma olhada no resumo de ontem e de hoje antes de falar.',
            actions: [
              { key: 'open', label: 'Ver resumo', variant: 'primary' },
              { key: 'dismiss', label: 'Fechar', variant: 'ghost' }
            ],
            autoCloseSec: 300
          },
          (k) => k === 'open' && this.navigate({ page: 'summaries' })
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

  private morningBody(): string {
    const t = now()
    const past = this.repo.pendingPastDays(dayKey(t), t)
    const pend = past.length
      ? `⚠️ ${past.length} status de dias anteriores ainda não foram enviados. `
      : ''
    const plans = this.repo.plansOfDays(dayKey(t), dayKey(t)).filter((p) => !p.done).length
    const plan = plans
      ? `Você tem ${plans} ${plans === 1 ? 'item planejado' : 'itens planejados'} hoje. `
      : ''
    return `${pend}${plan}Bata o ponto e escolha com o que vai começar.`
  }

  private clockIn(): void {
    const t = now()
    this.repo.clockIn(dayKey(t), t)
    this.changed('clock')
  }

  private clockOut(): void {
    this.repo.clockOut(now())
    this.changed('clock')
  }

  private issuePicker(kind: string, emoji: string, title: string, body: string): void {
    const issues = this.repo.listIssues()
    const clockable = kind !== 'forgotPlay' && !this.repo.openClock()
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
          ...(clockable
            ? [{ key: 'clock', label: '🕘 Só bater o ponto', variant: 'primary' as const }]
            : [{ key: 'new', label: 'Nova tarefa', variant: 'primary' as const }]),
          ...(clockable ? [{ key: 'new', label: 'Nova tarefa' }] : []),
          { key: 'dismiss', label: 'Agora não', variant: 'ghost' }
        ]
      },
      (k) => {
        if (k.startsWith('issue:')) {
          this.engine.startIssue(Number(k.slice(6)), 'pause') // bate o ponto sozinho (autoPonto)
          if (!this.repo.openClock()) this.clockIn()
        } else if (k === 'clock') this.clockIn()
        else if (k === 'new' || k === 'open') this.navigate({ page: 'issues' })
      }
    )
  }

  private lunchOrEnd(end: boolean): void {
    const t = now()
    const running = this.engine.state().running
    const pending = this.repo.pending(dayKey(t), t)
    const clocked = !!this.repo.openClock()
    if (!running.length && !pending.length && !clocked) return
    const n = pending.length
    const what = [running.length && 'pausar o cronômetro', clocked && 'bater a saída']
      .filter(Boolean)
      .join(' e ')
    this.show(
      {
        kind: end ? 'endOfDay' : 'lunch',
        emoji: end ? '🌙' : '🍽️',
        title: end ? 'Fim do expediente' : 'Hora do almoço',
        body:
          (what ? `Quer ${what}? ` : '') +
          (n
            ? `Você tem ${n} status para mandar. Dá para enviar agora ou ${end ? 'revisar tudo de uma vez' : 'guardar para o fim do dia'}.`
            : ''),
        actions: [
          {
            key: 'pause-status',
            label: n
              ? `${clocked ? 'Sair' : 'Pausar'} e ver status (${n})`
              : clocked
                ? 'Bater saída'
                : 'Pausar',
            variant: 'primary'
          },
          ...(n && (running.length || clocked)
            ? [{ key: 'pause', label: clocked ? 'Só bater saída' : 'Só pausar' }]
            : []),
          { key: 'snooze', label: end ? '+30 min' : 'Continuar', variant: 'ghost' as const }
        ]
      },
      (k) => {
        if (k === 'pause-status' || k === 'pause') {
          this.engine.pauseAll()
          if (clocked) this.clockOut()
        }
        if (k === 'pause-status' && n) this.navigate({ page: 'pending' })
        if (k === 'snooze' && end) setTimeout(() => this.lunchOrEnd(true), 30 * MIN)
      }
    )
  }

  private jornadaDone(): void {
    const s = this.repo.getSettings()
    const t = now()
    const n = this.repo.pending(dayKey(t), t).length
    this.show(
      {
        kind: 'jornadaDone',
        emoji: '🏁',
        title: `Jornada de ${formatMinutes(s.jornadaMin)} completa!`,
        body:
          (n ? `Você tem ${n} status para mandar antes de sair. ` : '') +
          'Bata a saída quando terminar.',
        actions: [
          { key: 'out', label: n ? `Sair e ver status (${n})` : 'Bater saída', variant: 'primary' },
          { key: 'snooze', label: 'Mais 30 min', variant: 'ghost' }
        ]
      },
      (k) => {
        if (k === 'out') {
          this.engine.pauseAll()
          this.clockOut()
          if (n) this.navigate({ page: 'pending' })
        } else if (k === 'snooze') {
          setTimeout(() => {
            if (this.repo.openClock()) this.jornadaDone()
          }, 30 * MIN)
        }
      }
    )
  }

  // ---------- café ----------
  private coffeeTime(): void {
    const m = this.repo.getSettings().coffee.minutes
    this.show(
      {
        kind: 'coffeeTime',
        emoji: '☕',
        title: 'Hora do café',
        body: `Uma pausa de ${m} min: o cronômetro pausa e volta depois. Conta como descanso de visão, alongamento e caminhada.`,
        actions: [
          { key: 'coffee', label: `Pausar ${m} min`, variant: 'primary' },
          { key: 'dismiss', label: 'Agora não', variant: 'ghost' }
        ],
        autoCloseSec: 15 * 60
      },
      (k) => {
        if (k === 'coffee') {
          this.engine.startCoffee(m)
          this.coffeeStarted()
        }
      }
    )
  }

  coffeeStarted(): void {
    this.coffeeEndShown = false
    this.popups.dismissKind('coffeeTime')
    // os lembretes de saúde guardados no foco também ficam resolvidos com a pausa
    this.focusQueue = this.focusQueue.filter((r) => !COFFEE_COVERS.includes(r.tipo))
  }

  coffeeEnded(): void {
    this.coffeeEndShown = true
    this.popups.dismissKind('coffeeEnd')
  }

  private coffeeEndPopup(): void {
    const c = this.engine.state().coffee
    const labels = (c?.resume ?? [])
      .map((id) => this.repo.getIssue(id))
      .filter(Boolean)
      .map((i) => i!.titulo || `#${i!.numero}`)
    this.show(
      {
        kind: 'coffeeEnd',
        emoji: '☕',
        title: 'Fim da pausa',
        body: labels.length ? `Retomar ${labels.join(', ')}?` : 'Bora voltar?',
        sound: 'timer',
        actions: [
          { key: 'resume', label: labels.length ? 'Retomar' : 'Voltar', variant: 'primary' },
          { key: 'more', label: '+5 min' },
          { key: 'stop', label: 'Encerrar sem retomar', variant: 'ghost' }
        ]
      },
      (k) => {
        if (k === 'more') {
          const cur = this.engine.state().coffee
          if (cur) this.engine.coffee = { ...cur, until: now() + 5 * MIN }
          this.repo.setKv('coffee', this.engine.coffee)
          this.coffeeEndShown = false
          this.engine.emit()
          return
        }
        this.engine.endCoffee(k === 'resume' || k === 'open')
      }
    )
  }

  // ---------- planejamento ----------
  private planTitle(p: Plan): string {
    if (p.titulo) return p.titulo
    const i = p.issue_id ? this.repo.getIssue(p.issue_id) : undefined
    return i ? i.titulo || `#${i.numero}` : 'Item planejado'
  }

  private planPopup(p: Plan): void {
    const all = this.engine.state().running
    const already = !!p.issue_id && all.some((r) => r.issue_id === p.issue_id)
    const running = all.filter((r) => r.issue_id !== p.issue_id)
    const title = this.planTitle(p)
    const when = p.fim ? `${p.inicio}–${p.fim}` : p.inicio
    const canStart = !!p.issue_id && !already
    this.show(
      {
        kind: `plan:${p.id}`,
        emoji: '🗓️',
        title,
        body:
          `Planejado para ${when}.` +
          (already ? ' O cronômetro dela já está rodando ✓' : '') +
          (canStart && running.length
            ? ` Agora está rodando: ${running.map((r) => r.label).join(', ')}.`
            : ''),
        actions: canStart
          ? [
              {
                key: 'start',
                label: running.length ? 'Começar (pausar atual)' : 'Começar',
                variant: 'primary'
              },
              ...(running.length ? [{ key: 'parallel', label: 'Começar junto' }] : []),
              { key: 'snooze', label: '+10 min', variant: 'ghost' }
            ]
          : already
            ? [{ key: 'dismiss', label: 'Ok', variant: 'primary' }]
            : [
                { key: 'done', label: 'Feito ✓', variant: 'primary' },
                { key: 'snooze', label: '+10 min' },
                { key: 'dismiss', label: 'Fechar', variant: 'ghost' }
              ],
        autoCloseSec: 20 * 60
      },
      (k) => {
        if (k === 'start' || k === 'parallel')
          this.startPlan(p.id, k === 'parallel' ? 'parallel' : 'pause')
        else if (k === 'done') {
          this.repo.savePlan({ ...p, done: 1 })
          this.changed('plans')
        } else if (k === 'snooze') {
          const key = `plan:${p.id}`
          this.mem.snoozeUntil[key] = now() + 10 * MIN
          delete this.mem.fired[key]
        }
      }
    )
  }

  startPlan(id: number, mode: StartMode): void {
    const p = this.repo.getPlan(id)
    if (!p) return
    if (p.issue_id) this.engine.startIssue(p.issue_id, mode)
    this.popups.dismissKind(`plan:${id}`)
  }

  private meetingStart(m: Meeting): void {
    const issues = this.engine.state().running.filter((r) => r.issue_id)
    const names = issues.map((r) => r.label).join(', ')
    this.show(
      {
        kind: `meetingStart:${m.id}`,
        emoji: '📅',
        title: `${m.nome} começando (${m.inicio}–${m.fim})`,
        body: issues.length
          ? `Vai participar? ${names} ${issues.length > 1 ? 'estão' : 'está'} rodando: pause (volta sozinho quando a reunião acabar) ou mantenha contando junto.`
          : 'Vai participar? O cronômetro da reunião começa agora.',
        actions: issues.length
          ? [
              { key: 'join', label: 'Entrar e pausar', variant: 'primary' },
              { key: 'join-parallel', label: 'Entrar e manter' },
              { key: 'skip', label: 'Pular', variant: 'ghost' }
            ]
          : [
              { key: 'join', label: 'Entrar', variant: 'primary' },
              { key: 'skip', label: 'Pular', variant: 'ghost' }
            ],
        autoCloseSec: 15 * 60
      },
      (k) => {
        if (k === 'join') this.engine.joinMeeting(m, 'pause')
        if (k === 'join-parallel') this.engine.joinMeeting(m, 'parallel')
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
    const timer = REMINDER_TIMERS[r.tipo]
    const stretch = r.tipo === 'alongamento'
    this.show(
      {
        kind: `reminder:${r.id}`,
        emoji: r.emoji,
        title: r.titulo,
        body: r.mensagem,
        timer,
        autoCloseSec: 180,
        actions: isWater
          ? [
              { key: 'drank', label: 'Bebi 💧', variant: 'primary' },
              { key: 'dismiss', label: 'Depois', variant: 'ghost' }
            ]
          : [
              ...(stretch ? [{ key: 'guide', label: 'Ver alongamentos' }] : []),
              {
                key: 'dismiss',
                label: timer ? 'Feito' : 'Ok',
                variant: timer ? ('ghost' as const) : ('primary' as const)
              }
            ]
      },
      (k) => {
        if (k === 'drank') {
          this.repo.addWater(now())
          this.onWater()
        }
        if (k === 'guide') this.navigate({ page: 'health' })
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
        title: 'Tempo planejado atingido',
        body: `Você planejou ${formatMinutes(issue.estimate_min)} para ${issue.titulo || '#' + issue.numero} e já chegou lá. Vale reavaliar o escopo, replanejar ou pedir ajuda?`,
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
