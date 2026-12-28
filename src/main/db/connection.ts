import Database from 'better-sqlite3'
import { app } from 'electron'
import { join } from 'path'
import { migrations } from './migrations'

export type DB = Database.Database

let instance: DB | null = null

export function dbPath(): string {
  return join(app.getPath('userData'), 'daily-companion.sqlite')
}

export function getDb(): DB {
  if (instance) return instance
  const db = new Database(dbPath())
  db.pragma('journal_mode = WAL')
  db.pragma('foreign_keys = ON')
  migrate(db)
  instance = db
  return db
}

export function migrate(db: DB): void {
  const current = db.pragma('user_version', { simple: true }) as number
  for (let v = current; v < migrations.length; v++) {
    db.transaction(() => {
      migrations[v](db)
      db.pragma(`user_version = ${v + 1}`)
    })()
  }
}

export function closeDb(): void {
  instance?.close()
  instance = null
}
