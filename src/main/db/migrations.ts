import type Database from 'better-sqlite3'
import { DEFAULT_REMINDERS } from '../../shared/presets'

type Migration = (db: Database.Database) => void

/** Cada posição é uma versão do banco (PRAGMA user_version). Só acrescentar no fim. */
export const migrations: Migration[] = [
  (db) => {
    db.exec(`
      CREATE TABLE settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );

      CREATE TABLE issues (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        link TEXT NOT NULL DEFAULT '',
        numero TEXT NOT NULL DEFAULT '',
        titulo TEXT NOT NULL DEFAULT '',
        modulo TEXT NOT NULL DEFAULT '',
        squad TEXT NOT NULL DEFAULT '',
        categoria TEXT NOT NULL DEFAULT '',
        cor TEXT NOT NULL DEFAULT '#8b5cf6',
        due_date TEXT,
        percentual TEXT NOT NULL DEFAULT 'Menor que 25',
        archived INTEGER NOT NULL DEFAULT 0,
        parallel INTEGER NOT NULL DEFAULT 0,
        estimate_min INTEGER,
        next_step TEXT NOT NULL DEFAULT '',
        created_at INTEGER NOT NULL
      );

      CREATE TABLE meetings (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        nome TEXT NOT NULL,
        dias TEXT NOT NULL DEFAULT '[]',
        data TEXT,
        inicio TEXT NOT NULL,
        fim TEXT NOT NULL,
        categoria TEXT NOT NULL,
        atividade TEXT NOT NULL DEFAULT '',
        is_daily INTEGER NOT NULL DEFAULT 0,
        ativa INTEGER NOT NULL DEFAULT 1,
        deleted INTEGER NOT NULL DEFAULT 0
      );

      CREATE TABLE statuses (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        issue_id INTEGER REFERENCES issues(id) ON DELETE SET NULL,
        meeting_id INTEGER REFERENCES meetings(id) ON DELETE SET NULL,
        day TEXT NOT NULL,
        squad TEXT NOT NULL,
        issue_link TEXT NOT NULL DEFAULT '',
        modulo TEXT NOT NULL DEFAULT '',
        percentual TEXT NOT NULL,
        categoria TEXT NOT NULL,
        minutos INTEGER NOT NULL DEFAULT 0,
        ajuste_min INTEGER NOT NULL DEFAULT 0,
        atividades TEXT NOT NULL DEFAULT '',
        impedimento TEXT NOT NULL DEFAULT '',
        due_date TEXT NOT NULL DEFAULT '',
        data_daily TEXT NOT NULL DEFAULT '',
        state TEXT NOT NULL DEFAULT 'rascunho',
        created_at INTEGER NOT NULL,
        sent_at INTEGER
      );
      CREATE INDEX idx_statuses_day ON statuses(day);

      CREATE TABLE work_sessions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        issue_id INTEGER REFERENCES issues(id) ON DELETE CASCADE,
        meeting_id INTEGER REFERENCES meetings(id) ON DELETE SET NULL,
        label TEXT NOT NULL DEFAULT '',
        started_at INTEGER NOT NULL,
        ended_at INTEGER,
        status_id INTEGER REFERENCES statuses(id) ON DELETE SET NULL
      );
      CREATE INDEX idx_sessions_started ON work_sessions(started_at);

      CREATE TABLE schedule_blocks (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        weekday INTEGER NOT NULL,
        inicio TEXT NOT NULL,
        fim TEXT NOT NULL
      );

      CREATE TABLE reminders (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        tipo TEXT NOT NULL,
        emoji TEXT NOT NULL DEFAULT '🔔',
        titulo TEXT NOT NULL,
        mensagem TEXT NOT NULL DEFAULT '',
        intervalo_min INTEGER NOT NULL DEFAULT 60,
        hora TEXT,
        ativo INTEGER NOT NULL DEFAULT 1,
        custom INTEGER NOT NULL DEFAULT 0
      );

      CREATE TABLE water_log (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        ts INTEGER NOT NULL
      );

      CREATE TABLE pomodoro_log (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        issue_id INTEGER REFERENCES issues(id) ON DELETE SET NULL,
        mode TEXT NOT NULL,
        phase TEXT NOT NULL,
        started_at INTEGER NOT NULL,
        ended_at INTEGER NOT NULL
      );
    `)
    const ins = db.prepare(
      'INSERT INTO reminders (tipo, emoji, titulo, mensagem, intervalo_min, ativo) VALUES (?, ?, ?, ?, ?, ?)'
    )
    for (const r of DEFAULT_REMINDERS) {
      ins.run(r.tipo, r.emoji, r.titulo, r.mensagem, r.intervalo_min, r.ativo ? 1 : 0)
    }
  },
  // 2: tarefas do tipo atividade, planejamento do dia, ponto e novos padrões de lembretes
  (db) => {
    db.exec(`
      ALTER TABLE issues ADD COLUMN tipo TEXT NOT NULL DEFAULT 'issue';

      CREATE TABLE plans (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        day TEXT NOT NULL,
        inicio TEXT NOT NULL,
        fim TEXT,
        titulo TEXT NOT NULL DEFAULT '',
        issue_id INTEGER REFERENCES issues(id) ON DELETE SET NULL,
        lembrar_min INTEGER,
        done INTEGER NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL
      );
      CREATE INDEX idx_plans_day ON plans(day);

      CREATE TABLE clock (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        day TEXT NOT NULL,
        entrada INTEGER NOT NULL,
        saida INTEGER
      );
      CREATE INDEX idx_clock_day ON clock(day);

      DELETE FROM reminders WHERE tipo = 'respirar' AND custom = 0;
      UPDATE reminders SET intervalo_min = 45 WHERE tipo = 'visao' AND intervalo_min = 20;
      UPDATE reminders SET intervalo_min = 90 WHERE tipo = 'alongamento' AND intervalo_min = 75;
      UPDATE reminders SET intervalo_min = 60, ativo = 1 WHERE tipo = 'postura' AND intervalo_min = 45;
    `)
  }
]
