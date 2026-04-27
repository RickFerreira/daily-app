import { app, shell, BrowserWindow, ipcMain } from 'electron'
import { join } from 'path'
import { electronApp, optimizer, is } from '@electron-toolkit/utils'
import icon from '../../resources/icon.png?asset'
import db from './database'

function createWindow(): void {
  const mainWindow = new BrowserWindow({
    width: 900,
    height: 670,
    show: false,
    autoHideMenuBar: true,
    ...(process.platform === 'linux' ? { icon } : {}),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false
    }
  })

  mainWindow.on('ready-to-show', () => {
    mainWindow.show()
  })

  mainWindow.webContents.setWindowOpenHandler((details) => {
    shell.openExternal(details.url)
    return { action: 'deny' }
  })

  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

app.whenReady().then(() => {
  electronApp.setAppUserModelId('com.electron')

  app.on('browser-window-created', (_, window) => {
    optimizer.watchWindowShortcuts(window)
  })

  ipcMain.on('ping', () => console.log('pong'))

  // Essa rota recebe o link do React e salva no banco de dados
  ipcMain.handle('create-issue', (_, issueLink: string) => {
    const stmt = db.prepare('INSERT INTO issues (link, status_atual) VALUES (?, ?)')
    const info = stmt.run(issueLink, 'Pendente')
    return info.lastInsertRowid
  })

  // NOVA ROTA: Busca todas as issues cadastradas
  ipcMain.handle('get-issues', () => {
    const stmt = db.prepare('SELECT * FROM issues ORDER BY id DESC')
    return stmt.all()
  })

  // Salva o log de tempo e a mensagem da Daily
  ipcMain.handle(
    'save-daily-log',
    (_, log: { issueId: number; minutos: number; mensagem: string }) => {
      const stmt = db.prepare(`
      INSERT INTO time_logs (issue_id, data, minutos_gastos, descricao_atividade) 
      VALUES (?, ?, ?, ?)
    `)
      // Usa a data atual formatada
      const dataAtual = new Date().toLocaleDateString('pt-BR')
      const info = stmt.run(log.issueId, dataAtual, log.minutos, log.mensagem)
      return info.changes > 0
    }
  )

  // Busca o histórico de mensagens de uma issue específica
  ipcMain.handle('get-issue-logs', (_, issueId: number) => {
    const stmt = db.prepare('SELECT * FROM time_logs WHERE issue_id = ? ORDER BY id DESC')
    return stmt.all(issueId)
  })

  createWindow()

  app.on('activate', function () {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})
