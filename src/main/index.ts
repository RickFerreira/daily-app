import {
  app,
  BrowserWindow,
  clipboard,
  dialog,
  globalShortcut,
  ipcMain,
  Notification,
  shell
} from 'electron'
import { readFileSync, writeFileSync } from 'fs'
import { join } from 'path'
import { electronApp, is, optimizer } from '@electron-toolkit/utils'
import icon from '../../resources/icon.png?asset'
import { closeDb, getDb } from './db/connection'
import { Repo } from './db/repo'
import { TimerEngine } from './timer/engine'
import { PopupManager } from './notify/popup'
import { Scheduler } from './scheduler'
import { StatusService } from './status-service'
import { AppTray } from './tray'
import { setLaunchAtLogin, startedHidden } from './autostart'
import { clockOffset, now } from './clock'
import { API_METHODS, type Api } from '../shared/api'
import type { AppEvent, ExportBundle, NavRequest } from '../shared/types'
import { dayKey } from '../shared/time'
import { summarizeJornada } from '../shared/jornada'
import { buildSummary } from '../shared/summary'

// pasta de dados alternativa (testes manuais sem misturar com os dados reais)
if (process.env['DAILY_USER_DATA']) app.setPath('userData', process.env['DAILY_USER_DATA'])

let mainWindow: BrowserWindow | null = null
let quitting = false

function loadRoute(win: BrowserWindow, hash = ''): void {
  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    win.loadURL(`${process.env['ELECTRON_RENDERER_URL']}${hash ? '#' + hash : ''}`)
  } else {
    win.loadFile(join(__dirname, '../renderer/index.html'), hash ? { hash } : undefined)
  }
}

function broadcast(ev: AppEvent): void {
  for (const w of BrowserWindow.getAllWindows())
    if (!w.isDestroyed()) w.webContents.send('app:event', ev)
}

function createWindow(show: boolean): BrowserWindow {
  const win = new BrowserWindow({
    width: 1200,
    height: 800,
    minWidth: 960,
    minHeight: 640,
    show: false,
    autoHideMenuBar: true,
    title: 'Daily Companion',
    backgroundColor: '#0b0d12',
    ...(process.platform === 'linux' ? { icon } : {}),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false
    }
  })
  win.on('ready-to-show', () => show && win.show())
  // fechar a janela só esconde: o app continua na bandeja cuidando dos lembretes
  win.on('close', (e) => {
    if (!quitting) {
      e.preventDefault()
      win.hide()
    }
  })
  win.webContents.setWindowOpenHandler((details) => {
    shell.openExternal(details.url)
    return { action: 'deny' }
  })
  loadRoute(win)
  return win
}

function showMain(nav?: NavRequest): void {
  if (!mainWindow || mainWindow.isDestroyed()) mainWindow = createWindow(true)
  if (mainWindow.isMinimized()) mainWindow.restore()
  mainWindow.show()
  mainWindow.focus()
  if (nav) {
    const send = (): void =>
      mainWindow?.webContents.send('app:event', { type: 'navigate', nav } satisfies AppEvent)
    if (mainWindow.webContents.isLoading()) mainWindow.webContents.once('did-finish-load', send)
    else send()
  }
}

const csvCell = (v: unknown): string => `"${String(v ?? '').replace(/"/g, '""')}"`

if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on('second-instance', () => showMain())

  app.whenReady().then(() => {
    electronApp.setAppUserModelId('br.dev.dailycompanion')
    app.on('browser-window-created', (_, window) => optimizer.watchWindowShortcuts(window))

    const repo = new Repo(getDb())
    let tray: AppTray | null = null
    const engine = new TimerEngine(repo, (state) => {
      broadcast({ type: 'timer', state })
      tray?.update(state)
    })
    engine.recoverOnBoot(now())
    const statusService = new StatusService(repo, engine)
    const popups = new PopupManager(loadRoute)
    const notifyWater = (): void =>
      broadcast({ type: 'water', today: repo.waterOfDay(dayKey(now())) })
    const changed = (scope: string): void => {
      broadcast({ type: 'data-changed', scope })
      if (scope === 'clock') tray?.refresh()
    }
    const scheduler = new Scheduler(
      repo,
      engine,
      popups,
      (nav) => showMain(nav),
      notifyWater,
      changed
    )

    const api: Api = {
      getSettings: async () => repo.getSettings(),
      saveSettings: async (patch) => {
        const s = repo.saveSettings(patch)
        if (patch.launchAtLogin !== undefined) setLaunchAtLogin(s.launchAtLogin)
        if (patch.hotkeys) registerHotkeys()
        changed('settings')
        return s
      },
      completeOnboarding: async ({ settings, blocks, meetings, reminders }) => {
        repo.replaceBlocks(blocks)
        meetings.forEach((m) => repo.saveMeeting(m))
        for (const r of repo.listReminders()) {
          const pick = reminders.find((x) => x.id === r.id)
          if (pick) repo.saveReminder({ ...r, ativo: pick.ativo ? 1 : 0 })
        }
        const s = repo.saveSettings({ ...settings, onboarded: true })
        setLaunchAtLogin(s.launchAtLogin)
        changed('all')
      },
      clockOffset: async () => clockOffset(),

      listIssues: async (includeArchived) => repo.listIssues(includeArchived),
      saveIssue: async (input) => {
        const i = repo.saveIssue(input)
        const s = repo.getSettings()
        if (i.modulo && !s.modulos.includes(i.modulo))
          repo.saveSettings({ modulos: [...s.modulos, i.modulo] })
        changed('issues')
        return i
      },
      patchIssue: async (id, patch) => {
        repo.patchIssue(id, patch)
        if (patch.archived) engine.stopIssue(id)
        changed('issues')
      },
      deleteIssue: async (id) => {
        engine.stopIssue(id)
        repo.deleteIssue(id)
        changed('issues')
        engine.emit()
      },
      issueTotals: async () => repo.issueTotals(now()),

      getTimer: async () => engine.state(),
      toggleIssue: async (id) => engine.toggleIssue(id),
      startIssue: async (id, mode) => engine.startIssue(id, mode ?? 'pause'),
      stopIssue: async (id) => engine.stopIssue(id),
      pauseAll: async () => void engine.pauseAll(),
      joinMeeting: async (id, mode) => {
        const m = repo.getMeeting(id)
        if (m) engine.joinMeeting(m, mode ?? 'pause')
      },
      leaveMeeting: async (id, openStatus) => {
        engine.leaveMeeting(id)
        scheduler.meetingLeft(id)
        if (openStatus) showMain({ page: 'status', meetingId: id })
      },
      startAdHocMeeting: async ({ nome, categoria, atividade, mode }) => {
        const today = dayKey(now())
        const d = new Date(now())
        const hm = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
        const m = repo.saveMeeting({
          nome,
          categoria,
          atividade,
          dias: [],
          data: today,
          inicio: hm,
          fim: hm,
          is_daily: 0,
          ativa: 0 // avulsa e já em andamento: não dispara pop-ups de início/fim
        })
        engine.startAdHocMeeting(m, mode ?? 'pause')
        changed('meetings')
      },
      setFocus: async (on) => engine.setFocus(on),
      startCoffee: async (minutes) => {
        engine.startCoffee(minutes ?? repo.getSettings().coffee.minutes)
        scheduler.coffeeStarted()
      },
      endCoffee: async (resume) => {
        engine.endCoffee(resume)
        scheduler.coffeeEnded()
      },

      jornada: async (day) => {
        const d = day ?? dayKey(now())
        const entries = repo.clockOfDay(d)
        return {
          day: d,
          entries,
          summary: summarizeJornada(entries, now(), repo.getSettings().jornadaMin)
        }
      },
      clockIn: async () => {
        repo.clockIn(dayKey(now()), now())
        changed('clock')
      },
      clockOut: async () => {
        repo.clockOut(now())
        changed('clock')
      },
      saveClock: async ({ id, day, entrada, saida }) => {
        if (id) repo.updateClock(id, entrada, saida)
        else {
          getDb()
            .prepare('INSERT INTO clock (day, entrada, saida) VALUES (?, ?, ?)')
            .run(day, entrada, saida)
        }
        changed('clock')
      },
      deleteClock: async (id) => {
        repo.deleteClock(id)
        changed('clock')
      },

      listPlans: async (from, to) => repo.plansOfDays(from, to),
      savePlan: async (p) => {
        const r = repo.savePlan(p)
        changed('plans')
        return r
      },
      deletePlan: async (id) => {
        repo.deletePlan(id)
        changed('plans')
      },
      startPlan: async (id, mode) => scheduler.startPlan(id, mode ?? 'pause'),
      summary: async (from, to) =>
        buildSummary({
          from,
          to,
          now: now(),
          sessions: repo.sessionsBetween(from, to),
          statuses: repo.listStatuses(from, to),
          issues: repo.listIssues(true),
          meetings: repo.allMeetings(),
          plans: repo.plansOfDays(from, to)
        }),

      sessionsOfDay: async (day) => repo.sessionsOfDay(day),
      updateSession: async (id, s, e) => {
        repo.updateSession(id, s, e)
        engine.emit()
        changed('sessions')
      },
      deleteSession: async (id) => {
        repo.deleteSession(id)
        engine.emit()
        changed('sessions')
      },
      addManualSession: async ({ issueId, meetingId, label, start, end }) => {
        const s = repo.startSession({ issueId, meetingId }, label, start)
        repo.endSession(s.id, end)
        changed('sessions')
      },

      prepareStatus: async (t) => statusService.prepare(t),
      saveDraft: async (input) => {
        const st = statusService.saveDraft(input)
        changed('statuses')
        return st
      },
      markSent: async (input) => {
        const st = statusService.markSent(input)
        changed('statuses')
        engine.emit()
        return st
      },
      listStatuses: async (from, to) => repo.listStatuses(from, to),
      deleteStatus: async (id) => {
        repo.deleteStatus(id)
        changed('statuses')
      },
      pending: async () => {
        const t = now()
        return [...repo.pendingPastDays(dayKey(t), t), ...repo.pending(dayKey(t), t)]
      },
      dailyPrep: async () => statusService.dailyPrep(),

      listBlocks: async () => repo.listBlocks(),
      replaceBlocks: async (blocks) => {
        const b = repo.replaceBlocks(blocks)
        changed('agenda')
        return b
      },
      listMeetings: async () => repo.listMeetings(),
      saveMeeting: async (m) => {
        const r = repo.saveMeeting(m)
        changed('agenda')
        return r
      },
      deleteMeeting: async (id) => {
        repo.deleteMeeting(id)
        changed('agenda')
      },

      listReminders: async () => repo.listReminders(),
      saveReminder: async (r) => {
        repo.saveReminder(r)
        changed('reminders')
      },
      deleteReminder: async (id) => {
        repo.deleteReminder(id)
        changed('reminders')
      },
      testReminder: async (id) => {
        const r = repo.listReminders().find((x) => x.id === id)
        if (r) scheduler.reminderPopup(r)
      },
      addWater: async () => {
        repo.addWater(now())
        notifyWater()
        return repo.waterOfDay(dayKey(now()))
      },
      removeWater: async () => {
        repo.removeLastWater(dayKey(now()))
        notifyWater()
        return repo.waterOfDay(dayKey(now()))
      },
      waterToday: async () => repo.waterOfDay(dayKey(now())),

      pomodoroStart: async (issueId, mode) => {
        engine.pomodoro.startWork(issueId, mode)
        if (issueId) engine.startIssue(issueId)
      },
      pomodoroBreak: async () => {
        const p = engine.pomodoro
        if (p.state.mode === 'flowtime') p.takeFlowBreak()
        else {
          const nb = p.nextBreak()
          p.startBreak(nb.phase, nb.minutes)
        }
      },
      pomodoroStop: async () => engine.pomodoro.stop(),
      pomodoroToday: async () => repo.pomodorosOfDay(dayKey(now())),

      stats: async (from, to) => repo.stats(from, to, now()),
      exportSettings: async () => {
        const r = await dialog.showSaveDialog({
          title: 'Exportar configurações',
          defaultPath: 'daily-companion-config.json',
          filters: [{ name: 'JSON', extensions: ['json'] }]
        })
        if (r.canceled || !r.filePath) return false
        writeFileSync(r.filePath, JSON.stringify(repo.exportBundle(), null, 2))
        return true
      },
      importSettings: async (keepProfile) => {
        const r = await dialog.showOpenDialog({
          title: 'Importar configurações',
          filters: [{ name: 'JSON', extensions: ['json'] }],
          properties: ['openFile']
        })
        if (r.canceled || !r.filePaths[0]) return false
        const bundle = JSON.parse(readFileSync(r.filePaths[0], 'utf8')) as ExportBundle
        if (bundle.version !== 1 || !bundle.settings)
          throw new Error('Arquivo de configuração inválido')
        repo.importBundle(bundle, keepProfile)
        changed('all')
        return true
      },
      exportCsv: async (from, to) => {
        const r = await dialog.showSaveDialog({
          title: 'Exportar status',
          defaultPath: `status-${from}-a-${to}.csv`,
          filters: [{ name: 'CSV', extensions: ['csv'] }]
        })
        if (r.canceled || !r.filePath) return false
        const cols = [
          'day',
          'squad',
          'issue_link',
          'modulo',
          'percentual',
          'categoria',
          'minutos',
          'atividades',
          'impedimento',
          'due_date',
          'state'
        ] as const
        const rows = repo
          .listStatuses(from, to)
          .map((s) => cols.map((c) => csvCell(s[c])).join(';'))
        writeFileSync(r.filePath, '\uFEFF' + [cols.join(';'), ...rows].join('\n'))
        return true
      },
      backupDb: async () => {
        const r = await dialog.showSaveDialog({
          title: 'Backup do banco',
          defaultPath: `daily-companion-backup-${dayKey(now())}.sqlite`
        })
        if (r.canceled || !r.filePath) return false
        await getDb().backup(r.filePath)
        return true
      },

      copy: async (text, notifyLabel) => {
        clipboard.writeText(text)
        if (notifyLabel && !mainWindow?.isFocused() && Notification.isSupported()) {
          new Notification({
            title: `Copiado: ${notifyLabel}`,
            body: text.slice(0, 120),
            silent: true
          }).show()
        }
      },
      openExternal: async (url) => {
        if (/^https?:\/\//.test(url)) await shell.openExternal(url)
      },
      showMain: async (nav) => showMain(nav),
      dataPath: async () => join(app.getPath('userData'), 'daily-companion.sqlite'),

      popupCurrent: async () => popups.getCurrent(),
      popupAction: async (id, key) => {
        popups.act(id, key)
        if (key === 'open') showMain()
      },
      popupResize: async (h) => popups.resize(h),
      popupHold: async (id) => popups.hold(id)
    }

    for (const name of API_METHODS) {
      const fn = api[name] as (...args: unknown[]) => Promise<unknown>
      ipcMain.handle(`api:${name}`, (_e, ...args) => fn(...args))
    }

    function registerHotkeys(): void {
      globalShortcut.unregisterAll()
      const { hotkeys } = repo.getSettings()
      try {
        globalShortcut.register(hotkeys.show, () => showMain())
        globalShortcut.register(hotkeys.copyNext, () => broadcast({ type: 'hotkey-copy-next' }))
      } catch (e) {
        console.warn('Não foi possível registrar atalhos globais', e)
      }
    }
    registerHotkeys()

    tray = new AppTray(icon, {
      show: () => showMain(),
      pauseAll: () => engine.pauseAll(),
      stop: (id) => engine.stopIssue(id),
      leaveMeeting: (id) => {
        engine.leaveMeeting(id)
        scheduler.meetingLeft(id)
      },
      toggleFocus: () => engine.setFocus(!engine.focusMode),
      addWater: () => {
        repo.addWater(now())
        notifyWater()
      },
      coffee: () => {
        engine.startCoffee(repo.getSettings().coffee.minutes)
        scheduler.coffeeStarted()
      },
      clocked: () => !!repo.openClock(),
      toggleClock: () => {
        if (repo.openClock()) repo.clockOut(now())
        else repo.clockIn(dayKey(now()), now())
        changed('clock')
      },
      quit: () => app.quit()
    })
    tray.update(engine.state())

    mainWindow = createWindow(!startedHidden())
    scheduler.start()

    app.on('before-quit', () => {
      quitting = true
      scheduler.stop()
      engine.shutdown()
      globalShortcut.unregisterAll()
      closeDb()
    })

    app.on('activate', () => showMain())
  })
}

app.on('window-all-closed', () => {
  // continua rodando na bandeja
})
