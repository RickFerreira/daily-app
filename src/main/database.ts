import Database, { Database as SQLiteDatabase } from 'better-sqlite3'
import { app } from 'electron'
import path from 'path'

const dbPath = path.join(app.getPath('userData'), 'dailyapp.sqlite')
const db: SQLiteDatabase = new Database(dbPath)

// Cria a tabela de Issues se não existir
db.exec(`
  CREATE TABLE IF NOT EXISTS issues (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    link TEXT NOT NULL,
    squad TEXT,
    modulo TEXT,
    status_atual TEXT
  )
`)

// NOVA TABELA: Cria a tabela de Logs de Tempo se não existir
db.exec(`
  CREATE TABLE IF NOT EXISTS time_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    issue_id INTEGER,
    data TEXT,
    minutos_gastos INTEGER,
    descricao_atividade TEXT,
    FOREIGN KEY (issue_id) REFERENCES issues (id)
  )
`)

console.log('Banco de dados SQLite inicializado com sucesso em:', dbPath)

export default db
