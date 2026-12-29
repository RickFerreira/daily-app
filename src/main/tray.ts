import { Menu, Tray, nativeImage } from 'electron'
import type { TimerState } from '../shared/types'
import { formatClock } from '../shared/time'
import { now } from './clock'

export interface TrayActions {
  show: () => void
  pauseAll: () => void
  stop: (issueId: number) => void
  leaveMeeting: (meetingId: number) => void
  toggleFocus: () => void
  addWater: () => void
  coffee: () => void
  /** true = ponto aberto (entrada batida) */
  clocked: () => boolean
  toggleClock: () => void
  quit: () => void
}

export class AppTray {
  private tray: Tray
  private state: TimerState | null = null

  constructor(
    iconPath: string,
    private actions: TrayActions
  ) {
    const img = nativeImage.createFromPath(iconPath).resize({ width: 22, height: 22 })
    this.tray = new Tray(img)
    this.tray.setToolTip('Daily Companion')
    this.tray.on('click', () => actions.show())
    this.rebuild()
    // tooltip com o tempo correndo
    setInterval(() => this.updateTooltip(), 30_000)
  }

  refresh(): void {
    this.rebuild()
  }

  update(state: TimerState): void {
    this.state = state
    this.rebuild()
  }

  private updateTooltip(): void {
    const r = this.state?.running ?? []
    if (!r.length) return this.tray.setToolTip('Daily Companion: nenhum cronômetro rodando')
    this.tray.setToolTip(
      r.map((s) => `${s.label} · ${formatClock(now() - s.started_at).slice(0, 5)}`).join('\n')
    )
  }

  private rebuild(): void {
    const running = this.state?.running ?? []
    const a = this.actions
    const menu = Menu.buildFromTemplate([
      { label: 'Abrir Daily Companion', click: a.show },
      { type: 'separator' },
      ...(running.length
        ? running.map((s) => ({
            label: `⏹ Parar ${s.label}`,
            click: () => (s.issue_id ? a.stop(s.issue_id) : a.leaveMeeting(s.meeting_id!))
          }))
        : [{ label: 'Nenhum cronômetro rodando', enabled: false }]),
      ...(running.length ? [{ label: '⏸ Pausar tudo', click: a.pauseAll }] : []),
      { type: 'separator' },
      a.clocked()
        ? { label: '🕔 Bater saída', click: a.toggleClock }
        : { label: '🕘 Bater entrada', click: a.toggleClock },
      this.state?.coffee
        ? { label: '☕ Em pausa para café', enabled: false }
        : { label: '☕ Pausa para café', click: a.coffee },
      { label: '💧 Bebi água', click: a.addWater },
      {
        label: 'Modo foco',
        type: 'checkbox',
        checked: !!this.state?.focusMode,
        click: a.toggleFocus
      },
      { type: 'separator' },
      { label: 'Sair', click: a.quit }
    ])
    this.tray.setContextMenu(menu)
    this.updateTooltip()
  }
}
