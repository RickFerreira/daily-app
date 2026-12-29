import { BrowserWindow, screen } from 'electron'
import { join } from 'path'
import type { PopupPayload } from '../../shared/types'

export type PopupHandler = (actionKey: string) => void

interface Entry {
  payload: PopupPayload
  handler: PopupHandler
}

const WIDTH = 400

/**
 * Pop-ups próprios no canto da tela (sempre no topo). Um por vez; os seguintes ficam na fila.
 * O conteúdo é a rota #popup do mesmo renderer.
 */
export class PopupManager {
  private win: BrowserWindow | null = null
  private queue: Entry[] = []
  private current: Entry | null = null
  private autoCloseTimer: NodeJS.Timeout | null = null

  constructor(private loadRoute: (win: BrowserWindow, hash: string) => void) {}

  show(payload: PopupPayload, handler: PopupHandler): void {
    // mesmo tipo já na fila/na tela: substitui em vez de empilhar
    this.queue = this.queue.filter((e) => e.payload.kind !== payload.kind)
    if (this.current?.payload.kind === payload.kind) {
      this.current = { payload, handler }
      this.win?.webContents.send('popup:changed')
      return
    }
    this.queue.push({ payload, handler })
    if (!this.current) this.next()
  }

  /** Remove pop-ups de um tipo (ex.: a reunião já foi encerrada pelo app). */
  dismissKind(kind: string): void {
    this.queue = this.queue.filter((e) => e.payload.kind !== kind)
    if (this.current?.payload.kind === kind) this.close()
  }

  /** Segura o pop-up na tela (ex.: timer rodando): cancela o fechamento automático. */
  hold(id: string): void {
    if (this.current?.payload.id !== id) return
    if (this.autoCloseTimer) clearTimeout(this.autoCloseTimer)
    this.autoCloseTimer = null
  }

  getCurrent(): PopupPayload | null {
    return this.current?.payload ?? null
  }

  act(id: string, actionKey: string): void {
    const entry = this.current
    if (!entry || entry.payload.id !== id) return
    this.close()
    try {
      entry.handler(actionKey)
    } catch (e) {
      console.error('Erro na ação do pop-up', e)
    }
  }

  resize(height: number): void {
    if (!this.win) return
    const area = screen.getPrimaryDisplay().workArea
    const h = Math.min(Math.max(120, Math.round(height)), area.height - 32)
    this.win.setBounds({
      x: area.x + area.width - WIDTH - 16,
      y: area.y + area.height - h - 16,
      width: WIDTH,
      height: h
    })
  }

  private close(): void {
    if (this.autoCloseTimer) clearTimeout(this.autoCloseTimer)
    this.autoCloseTimer = null
    this.current = null
    if (this.queue.length) this.next()
    else this.win?.hide()
  }

  private next(): void {
    const entry = this.queue.shift()
    if (!entry) return
    this.current = entry
    const win = this.ensureWindow()
    win.webContents.send('popup:changed')
    if (!win.isVisible()) win.showInactive()
    win.setAlwaysOnTop(true, 'screen-saver')
    if (entry.payload.autoCloseSec) {
      const id = entry.payload.id
      this.autoCloseTimer = setTimeout(() => {
        if (this.current?.payload.id === id) this.act(id, 'dismiss')
      }, entry.payload.autoCloseSec * 1000)
    }
  }

  private ensureWindow(): BrowserWindow {
    if (this.win && !this.win.isDestroyed()) return this.win
    const area = screen.getPrimaryDisplay().workArea
    const height = 220
    this.win = new BrowserWindow({
      width: WIDTH,
      height,
      x: area.x + area.width - WIDTH - 16,
      y: area.y + area.height - height - 16,
      frame: false,
      resizable: false,
      movable: true,
      minimizable: false,
      maximizable: false,
      fullscreenable: false,
      skipTaskbar: true,
      alwaysOnTop: true,
      show: false,
      backgroundColor: '#0f1117',
      webPreferences: {
        preload: join(__dirname, '../preload/index.js'),
        sandbox: false
      }
    })
    this.win.on('closed', () => {
      this.win = null
    })
    this.loadRoute(this.win, 'popup')
    this.win.webContents.once('did-finish-load', () => this.win?.webContents.send('popup:changed'))
    return this.win
  }
}
