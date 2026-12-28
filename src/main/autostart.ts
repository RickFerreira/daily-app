import { app } from 'electron'
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'fs'
import { homedir } from 'os'
import { join } from 'path'

const DESKTOP_FILE = join(homedir(), '.config', 'autostart', 'daily-companion.desktop')

/** Abrir junto com o sistema. No Linux o Electron não faz isso sozinho: grava um .desktop em ~/.config/autostart. */
export function setLaunchAtLogin(on: boolean): void {
  if (!app.isPackaged) return // em dev não registra o executável do electron
  if (process.platform === 'linux') {
    if (!on) {
      if (existsSync(DESKTOP_FILE)) rmSync(DESKTOP_FILE)
      return
    }
    const exec = process.env['APPIMAGE'] || process.execPath
    mkdirSync(join(homedir(), '.config', 'autostart'), { recursive: true })
    writeFileSync(
      DESKTOP_FILE,
      [
        '[Desktop Entry]',
        'Type=Application',
        'Name=Daily Companion',
        `Exec="${exec}" --hidden`,
        'X-GNOME-Autostart-enabled=true',
        'Terminal=false',
        ''
      ].join('\n')
    )
    return
  }
  app.setLoginItemSettings({ openAtLogin: on, args: ['--hidden'] })
}

export const startedHidden = (): boolean =>
  process.argv.includes('--hidden') || app.getLoginItemSettings().wasOpenedAsHidden
