import type { DB } from './connection'
import { DEFAULT_SETTINGS } from '../../shared/presets'
import { issueNumber } from '../../shared/status'
import { addDays, dayEnd, dayKey, dayStart, minutesInDay } from '../../shared/time'
import type {
  ClockEntry,
  ExportBundle,
  Issue,
  IssueInput,
  Meeting,
  PendingStatus,
  Plan,
  PlanInput,
  Reminder,
  ScheduleBlock,
  Settings,
  StatsData,
  StatusInput,
  StatusRecord,
  WorkSession
} from '../../shared/types'

type MeetingRow = Omit<Meeting, 'dias'> & { dias: string }
const toMeeting = (r: MeetingRow): Meeting => ({ ...r, dias: JSON.parse(r.dias || '[]') })

export interface Target {
  issueId?: number | null
  meetingId?: number | null
}

const targetKey = (issueId: number | null, meetingId: number | null): string =>
  issueId !== null ? `i:${issueId}` : `m:${meetingId}`

export class Repo {
  constructor(private db: DB) {}

  // ---------- settings ----------
  getSettings(): Settings {
    const row = this.db.prepare("SELECT value FROM settings WHERE key = 'settings'").get() as
      | { value: string }
      | undefined
    const saved = row ? (JSON.parse(row.value) as Partial<Settings>) : {}
    return {
      ...DEFAULT_SETTINGS,
      ...saved,
      pomodoro: { ...DEFAULT_SETTINGS.pomodoro, ...saved.pomodoro },
      hotkeys: { ...DEFAULT_SETTINGS.hotkeys, ...saved.hotkeys },
      coffee: { ...DEFAULT_SETTINGS.coffee, ...saved.coffee }
    }
  }

  saveSettings(patch: Partial<Settings>): Settings {
    const next = { ...this.getSettings(), ...patch }
    this.db
      .prepare(
        "INSERT INTO settings (key, value) VALUES ('settings', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
      )
      .run(JSON.stringify(next))
    return next
  }

  getKv<T>(key: string, fallback: T): T {
    const row = this.db.prepare('SELECT value FROM settings WHERE key = ?').get(key) as
      | { value: string }
      | undefined
    return row ? (JSON.parse(row.value) as T) : fallback
  }

  setKv(key: string, value: unknown): void {
    this.db
      .prepare(
        'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value'
      )
      .run(key, JSON.stringify(value))
  }

  // ---------- issues ----------
  listIssues(includeArchived = false): Issue[] {
    return this.db
      .prepare(
        `SELECT * FROM issues ${includeArchived ? '' : 'WHERE archived = 0'} ORDER BY archived, created_at DESC`
      )
      .all() as Issue[]
  }

  getIssue(id: number): Issue | undefined {
    return this.db.prepare('SELECT * FROM issues WHERE id = ?').get(id) as Issue | undefined
  }

  saveIssue(input: IssueInput): Issue {
    const tipo = input.tipo ?? 'issue'
    const data = {
      ...input,
      tipo,
      parallel: input.parallel ?? 0,
      link: tipo === 'atividade' ? '' : input.link,
      numero: tipo === 'atividade' ? '' : issueNumber(input.link)
    }
    if (input.id) {
      this.db
        .prepare(
          `UPDATE issues SET link=@link, numero=@numero, titulo=@titulo, modulo=@modulo, squad=@squad,
           categoria=@categoria, cor=@cor, due_date=@due_date, percentual=@percentual, archived=@archived,
           parallel=@parallel, tipo=@tipo, estimate_min=@estimate_min, next_step=@next_step WHERE id=@id`
        )
        .run(data)
      return this.getIssue(input.id)!
    }
    const info = this.db
      .prepare(
        `INSERT INTO issues (link, numero, titulo, modulo, squad, categoria, cor, due_date, percentual,
         archived, parallel, tipo, estimate_min, next_step, created_at)
         VALUES (@link, @numero, @titulo, @modulo, @squad, @categoria, @cor, @due_date, @percentual,
         @archived, @parallel, @tipo, @estimate_min, @next_step, @created_at)`
      )
      .run({ ...data, created_at: Date.now() })
    return this.getIssue(Number(info.lastInsertRowid))!
  }

  patchIssue(id: number, patch: Partial<Issue>): void {
    const cur = this.getIssue(id)
    if (cur) this.saveIssue({ ...cur, ...patch, id })
  }

  deleteIssue(id: number): void {
    this.db.prepare('DELETE FROM issues WHERE id = ?').run(id)
  }

  // ---------- meetings ----------
  listMeetings(): Meeting[] {
    return (
      this.db
        .prepare('SELECT * FROM meetings WHERE deleted = 0 ORDER BY inicio')
        .all() as MeetingRow[]
    ).map(toMeeting)
  }

  getMeeting(id: number): Meeting | undefined {
    const r = this.db.prepare('SELECT * FROM meetings WHERE id = ?').get(id) as
      | MeetingRow
      | undefined
    return r ? toMeeting(r) : undefined
  }

  saveMeeting(m: Omit<Meeting, 'id'> & { id?: number }): Meeting {
    const data = { ...m, dias: JSON.stringify(m.dias), data: m.data || null }
    if (m.id) {
      this.db
        .prepare(
          `UPDATE meetings SET nome=@nome, dias=@dias, data=@data, inicio=@inicio, fim=@fim, categoria=@categoria,
           atividade=@atividade, is_daily=@is_daily, ativa=@ativa WHERE id=@id`
        )
        .run(data)
      return this.getMeeting(m.id)!
    }
    const info = this.db
      .prepare(
        `INSERT INTO meetings (nome, dias, data, inicio, fim, categoria, atividade, is_daily, ativa)
         VALUES (@nome, @dias, @data, @inicio, @fim, @categoria, @atividade, @is_daily, @ativa)`
      )
      .run(data)
    return this.getMeeting(Number(info.lastInsertRowid))!
  }

  /** Reuniões com histórico de tempo são só escondidas, para o histórico continuar com o nome. */
  deleteMeeting(id: number): void {
    const used = this.db.prepare('SELECT 1 FROM work_sessions WHERE meeting_id = ? LIMIT 1').get(id)
    if (used) this.db.prepare('UPDATE meetings SET deleted = 1, ativa = 0 WHERE id = ?').run(id)
    else this.db.prepare('DELETE FROM meetings WHERE id = ?').run(id)
  }

  // ---------- agenda ----------
  listBlocks(): ScheduleBlock[] {
    return this.db
      .prepare('SELECT * FROM schedule_blocks ORDER BY weekday, inicio')
      .all() as ScheduleBlock[]
  }

  replaceBlocks(blocks: Omit<ScheduleBlock, 'id'>[]): ScheduleBlock[] {
    this.db.transaction(() => {
      this.db.prepare('DELETE FROM schedule_blocks').run()
      const ins = this.db.prepare(
        'INSERT INTO schedule_blocks (weekday, inicio, fim) VALUES (?, ?, ?)'
      )
      for (const b of blocks) ins.run(b.weekday, b.inicio, b.fim)
    })()
    return this.listBlocks()
  }

  // ---------- reminders ----------
  listReminders(): Reminder[] {
    return this.db.prepare('SELECT * FROM reminders ORDER BY custom, id').all() as Reminder[]
  }

  saveReminder(r: Omit<Reminder, 'id'> & { id?: number }): void {
    const data = { ...r, hora: r.hora || null }
    if (r.id) {
      this.db
        .prepare(
          `UPDATE reminders SET tipo=@tipo, emoji=@emoji, titulo=@titulo, mensagem=@mensagem,
           intervalo_min=@intervalo_min, hora=@hora, ativo=@ativo, custom=@custom WHERE id=@id`
        )
        .run(data)
    } else {
      this.db
        .prepare(
          `INSERT INTO reminders (tipo, emoji, titulo, mensagem, intervalo_min, hora, ativo, custom)
           VALUES (@tipo, @emoji, @titulo, @mensagem, @intervalo_min, @hora, @ativo, @custom)`
        )
        .run(data)
    }
  }

  deleteReminder(id: number): void {
    this.db.prepare('DELETE FROM reminders WHERE id = ? AND custom = 1').run(id)
  }

  // ---------- sessões ----------
  runningSessions(): WorkSession[] {
    return this.db
      .prepare('SELECT * FROM work_sessions WHERE ended_at IS NULL ORDER BY started_at')
      .all() as WorkSession[]
  }

  startSession(target: Target, label: string, at: number): WorkSession {
    const info = this.db
      .prepare(
        'INSERT INTO work_sessions (issue_id, meeting_id, label, started_at) VALUES (?, ?, ?, ?)'
      )
      .run(target.issueId ?? null, target.meetingId ?? null, label, at)
    return this.db
      .prepare('SELECT * FROM work_sessions WHERE id = ?')
      .get(info.lastInsertRowid) as WorkSession
  }

  endSession(id: number, at: number): void {
    this.db
      .prepare('UPDATE work_sessions SET ended_at = MAX(started_at, ?) WHERE id = ?')
      .run(at, id)
  }

  /** Sessões que tocam o dia. */
  sessionsOfDay(day: string): WorkSession[] {
    return this.db
      .prepare(
        'SELECT * FROM work_sessions WHERE started_at < ? AND (ended_at IS NULL OR ended_at > ?) ORDER BY started_at'
      )
      .all(dayEnd(day), dayStart(day)) as WorkSession[]
  }

  unreportedSessions(day: string, target: Target): WorkSession[] {
    return this.sessionsOfDay(day).filter(
      (s) =>
        s.status_id === null &&
        (target.issueId
          ? s.issue_id === target.issueId
          : s.meeting_id === target.meetingId && s.issue_id === null)
    )
  }

  /** Minutos totais (todos os dias) por issue, para timeboxing e cards. */
  issueTotals(now: number): Record<number, number> {
    const rows = this.db
      .prepare(
        'SELECT issue_id, SUM(COALESCE(ended_at, ?) - started_at) AS ms FROM work_sessions WHERE issue_id IS NOT NULL GROUP BY issue_id'
      )
      .all(now) as { issue_id: number; ms: number }[]
    return Object.fromEntries(rows.map((r) => [r.issue_id, Math.round(r.ms / 60_000)]))
  }

  linkSessions(ids: number[], statusId: number): void {
    const st = this.db.prepare('UPDATE work_sessions SET status_id = ? WHERE id = ?')
    this.db.transaction(() => ids.forEach((id) => st.run(statusId, id)))()
  }

  updateSession(id: number, started_at: number, ended_at: number | null): void {
    this.db
      .prepare('UPDATE work_sessions SET started_at = ?, ended_at = ? WHERE id = ?')
      .run(started_at, ended_at, id)
  }

  deleteSession(id: number): void {
    this.db.prepare('DELETE FROM work_sessions WHERE id = ?').run(id)
  }

  // ---------- status ----------
  getStatus(id: number): StatusRecord | undefined {
    return this.db.prepare('SELECT * FROM statuses WHERE id = ?').get(id) as
      | StatusRecord
      | undefined
  }

  listStatuses(fromDay: string, toDay: string): StatusRecord[] {
    return this.db
      .prepare(
        'SELECT * FROM statuses WHERE day >= ? AND day <= ? ORDER BY day DESC, created_at DESC'
      )
      .all(fromDay, toDay) as StatusRecord[]
  }

  draftFor(day: string, target: Target): StatusRecord | undefined {
    return this.db
      .prepare(
        `SELECT * FROM statuses WHERE state = 'rascunho' AND day = ? AND
         ${target.issueId ? 'issue_id = ?' : 'issue_id IS NULL AND meeting_id = ?'} ORDER BY id DESC LIMIT 1`
      )
      .get(day, target.issueId ?? target.meetingId ?? null) as StatusRecord | undefined
  }

  saveStatus(input: StatusInput, state: StatusRecord['state']): StatusRecord {
    if (input.id) {
      this.db
        .prepare(
          `UPDATE statuses SET issue_id=@issue_id, meeting_id=@meeting_id, day=@day, squad=@squad,
           issue_link=@issue_link, modulo=@modulo, percentual=@percentual, categoria=@categoria,
           minutos=@minutos, ajuste_min=@ajuste_min, atividades=@atividades, impedimento=@impedimento,
           due_date=@due_date, data_daily=@data_daily, state=@state,
           sent_at = CASE WHEN @state = 'enviado' THEN COALESCE(sent_at, @now) ELSE NULL END WHERE id=@id`
        )
        .run({ ...input, state, now: Date.now() })
      return this.getStatus(input.id)!
    }
    const info = this.db
      .prepare(
        `INSERT INTO statuses (issue_id, meeting_id, day, squad, issue_link, modulo, percentual, categoria,
         minutos, ajuste_min, atividades, impedimento, due_date, data_daily, state, created_at, sent_at)
         VALUES (@issue_id, @meeting_id, @day, @squad, @issue_link, @modulo, @percentual, @categoria,
         @minutos, @ajuste_min, @atividades, @impedimento, @due_date, @data_daily, @state, @now,
         CASE WHEN @state = 'enviado' THEN @now ELSE NULL END)`
      )
      .run({ ...input, state, now: Date.now() })
    return this.getStatus(Number(info.lastInsertRowid))!
  }

  deleteStatus(id: number): void {
    this.db.prepare('DELETE FROM statuses WHERE id = ?').run(id)
  }

  /** Últimas atividades registradas de uma issue (contexto no assistente). */
  recentActivities(issueId: number, limit = 5): StatusRecord[] {
    return this.db
      .prepare('SELECT * FROM statuses WHERE issue_id = ? ORDER BY day DESC, id DESC LIMIT ?')
      .all(issueId, limit) as StatusRecord[]
  }

  /** Issues/reuniões com minutos ainda não enviados (ou rascunho guardado) num dia. */
  pending(day: string, now: number): PendingStatus[] {
    const groups = new Map<string, WorkSession[]>()
    for (const s of this.sessionsOfDay(day)) {
      if (s.status_id !== null) continue
      const key = targetKey(s.issue_id, s.meeting_id)
      groups.set(key, [...(groups.get(key) ?? []), s])
    }
    const drafts = this.db
      .prepare("SELECT * FROM statuses WHERE state = 'rascunho' AND day = ?")
      .all(day) as StatusRecord[]
    for (const d of drafts) {
      const key = targetKey(d.issue_id, d.meeting_id)
      if (!groups.has(key)) groups.set(key, [])
    }
    const result: PendingStatus[] = []
    for (const [key, sessions] of groups) {
      const issueId = key.startsWith('i:') ? Number(key.slice(2)) : null
      const meetingId = key.startsWith('m:') ? Number(key.slice(2)) : null
      const draft = drafts.find((d) => targetKey(d.issue_id, d.meeting_id) === key) ?? null
      const minutes = minutesInDay(sessions, day, now)
      if (minutes < 1 && !draft) continue
      let label = sessions[0]?.label ?? ''
      if (issueId) {
        const i = this.getIssue(issueId)
        if (i) label = i.titulo || (i.numero ? `#${i.numero}` : i.link)
      } else if (meetingId) {
        label = this.getMeeting(meetingId)?.nome ?? label
      }
      result.push({ key, day, issue_id: issueId, meeting_id: meetingId, label, minutes, draft })
    }
    return result
  }

  /** Dias anteriores (até N) que ainda têm pendências. */
  pendingPastDays(today: string, now: number, lookback = 7): PendingStatus[] {
    const out: PendingStatus[] = []
    for (let i = lookback; i >= 1; i--) out.push(...this.pending(addDays(today, -i), now))
    return out
  }

  // ---------- água / pomodoro ----------
  addWater(at: number): void {
    this.db.prepare('INSERT INTO water_log (ts) VALUES (?)').run(at)
  }

  removeLastWater(day: string): void {
    this.db
      .prepare(
        'DELETE FROM water_log WHERE id = (SELECT id FROM water_log WHERE ts >= ? AND ts < ? ORDER BY ts DESC LIMIT 1)'
      )
      .run(dayStart(day), dayEnd(day))
  }

  waterOfDay(day: string): number {
    return (
      this.db
        .prepare('SELECT COUNT(*) AS n FROM water_log WHERE ts >= ? AND ts < ?')
        .get(dayStart(day), dayEnd(day)) as {
        n: number
      }
    ).n
  }

  logPomodoro(
    issueId: number | null,
    mode: string,
    phase: string,
    startedAt: number,
    endedAt: number
  ): void {
    this.db
      .prepare(
        'INSERT INTO pomodoro_log (issue_id, mode, phase, started_at, ended_at) VALUES (?, ?, ?, ?, ?)'
      )
      .run(issueId, mode, phase, startedAt, endedAt)
  }

  pomodorosOfDay(day: string): number {
    return (
      this.db
        .prepare(
          "SELECT COUNT(*) AS n FROM pomodoro_log WHERE phase = 'work' AND started_at >= ? AND started_at < ?"
        )
        .get(dayStart(day), dayEnd(day)) as { n: number }
    ).n
  }

  // ---------- estatísticas ----------
  stats(fromDay: string, toDay: string, now: number): StatsData {
    const days: StatsData['days'] = []
    const byIssue = new Map<string, { label: string; cor: string; minutes: number }>()
    const issues = new Map(this.listIssues(true).map((i) => [i.id, i]))
    const meetings = new Map(
      (this.db.prepare('SELECT * FROM meetings').all() as MeetingRow[]).map((m) => [
        m.id,
        toMeeting(m)
      ])
    )
    for (let d = fromDay; d <= toDay; d = addDays(d, 1)) {
      const sessions = this.sessionsOfDay(d)
      const groups = new Map<string, WorkSession[]>()
      for (const s of sessions) {
        const k = targetKey(s.issue_id, s.meeting_id)
        groups.set(k, [...(groups.get(k) ?? []), s])
      }
      let total = 0
      for (const [k, list] of groups) {
        const min = minutesInDay(list, d, now)
        total += min
        const s0 = list[0]
        const issue = s0.issue_id ? issues.get(s0.issue_id) : undefined
        const meeting = s0.meeting_id ? meetings.get(s0.meeting_id) : undefined
        const label = issue ? issue.titulo || `#${issue.numero}` : (meeting?.nome ?? s0.label)
        const cor = issue?.cor ?? '#94a3b8'
        const cur = byIssue.get(k) ?? { label, cor, minutes: 0 }
        cur.minutes += min
        byIssue.set(k, cur)
      }
      const pendings = d < dayKey(now) ? this.pending(d, now) : []
      days.push({
        day: d,
        minutes: total,
        water: this.waterOfDay(d),
        allSent: sessions.length > 0 && pendings.length === 0
      })
    }
    const byCategory = this.db
      .prepare(
        "SELECT categoria, SUM(minutos) AS minutes FROM statuses WHERE state = 'enviado' AND day >= ? AND day <= ? GROUP BY categoria ORDER BY minutes DESC"
      )
      .all(fromDay, toDay) as StatsData['byCategory']

    // sequência: dias com trabalho em que tudo foi enviado, contando de ontem para trás
    let streak = 0
    const today = dayKey(now)
    for (let i = 1; i <= 120; i++) {
      const d = addDays(today, -i)
      const sessions = this.sessionsOfDay(d)
      if (!sessions.length) {
        if (i > 14 && streak === 0) break
        continue
      }
      if (this.pending(d, now).length) break
      streak++
    }

    const pomodoros = (
      this.db
        .prepare(
          "SELECT COUNT(*) AS n FROM pomodoro_log WHERE phase = 'work' AND started_at >= ? AND started_at < ?"
        )
        .get(dayStart(fromDay), dayEnd(toDay)) as { n: number }
    ).n

    return {
      days,
      byIssue: [...byIssue.values()].sort((a, b) => b.minutes - a.minutes),
      byCategory,
      streak,
      pomodoros
    }
  }

  // ---------- planejamento do dia ----------
  plansOfDays(fromDay: string, toDay: string): Plan[] {
    return this.db
      .prepare('SELECT * FROM plans WHERE day >= ? AND day <= ? ORDER BY day, inicio')
      .all(fromDay, toDay) as Plan[]
  }

  getPlan(id: number): Plan | undefined {
    return this.db.prepare('SELECT * FROM plans WHERE id = ?').get(id) as Plan | undefined
  }

  savePlan(p: PlanInput): Plan {
    const data = {
      day: p.day,
      inicio: p.inicio,
      fim: p.fim || null,
      titulo: p.titulo ?? '',
      issue_id: p.issue_id ?? null,
      lembrar_min: p.lembrar_min ?? null,
      done: p.done ? 1 : 0
    }
    if (p.id) {
      this.db
        .prepare(
          `UPDATE plans SET day=@day, inicio=@inicio, fim=@fim, titulo=@titulo, issue_id=@issue_id,
           lembrar_min=@lembrar_min, done=@done WHERE id=@id`
        )
        .run({ ...data, id: p.id })
      return this.getPlan(p.id)!
    }
    const info = this.db
      .prepare(
        `INSERT INTO plans (day, inicio, fim, titulo, issue_id, lembrar_min, done, created_at)
         VALUES (@day, @inicio, @fim, @titulo, @issue_id, @lembrar_min, @done, @created_at)`
      )
      .run({ ...data, created_at: Date.now() })
    return this.getPlan(Number(info.lastInsertRowid))!
  }

  deletePlan(id: number): void {
    this.db.prepare('DELETE FROM plans WHERE id = ?').run(id)
  }

  // ---------- ponto ----------
  clockOfDay(day: string): ClockEntry[] {
    return this.db
      .prepare('SELECT * FROM clock WHERE day = ? ORDER BY entrada')
      .all(day) as ClockEntry[]
  }

  openClock(): ClockEntry | undefined {
    return this.db
      .prepare('SELECT * FROM clock WHERE saida IS NULL ORDER BY entrada DESC LIMIT 1')
      .get() as ClockEntry | undefined
  }

  clockIn(day: string, at: number): void {
    if (this.openClock()) return
    this.db.prepare('INSERT INTO clock (day, entrada) VALUES (?, ?)').run(day, at)
  }

  clockOut(at: number): void {
    const open = this.openClock()
    if (open)
      this.db
        .prepare('UPDATE clock SET saida = ? WHERE id = ?')
        .run(Math.max(at, open.entrada), open.id)
  }

  updateClock(id: number, entrada: number, saida: number | null): void {
    this.db.prepare('UPDATE clock SET entrada = ?, saida = ? WHERE id = ?').run(entrada, saida, id)
  }

  deleteClock(id: number): void {
    this.db.prepare('DELETE FROM clock WHERE id = ?').run(id)
  }

  // ---------- resumos ----------
  sessionsBetween(fromDay: string, toDay: string): WorkSession[] {
    return this.db
      .prepare(
        'SELECT * FROM work_sessions WHERE started_at < ? AND (ended_at IS NULL OR ended_at > ?) ORDER BY started_at'
      )
      .all(dayEnd(toDay), dayStart(fromDay)) as WorkSession[]
  }

  allMeetings(): Meeting[] {
    return (this.db.prepare('SELECT * FROM meetings').all() as MeetingRow[]).map(toMeeting)
  }

  // ---------- exportar / importar ----------
  exportBundle(): ExportBundle {
    const strip = <T extends { id: number }>(rows: T[]): Omit<T, 'id'>[] =>
      rows.map(({ id: _id, ...rest }) => rest)
    return {
      version: 1,
      settings: this.getSettings(),
      schedule: strip(this.listBlocks()),
      meetings: strip(this.listMeetings()),
      reminders: strip(this.listReminders())
    }
  }

  importBundle(b: ExportBundle, keepProfile: boolean): void {
    this.db.transaction(() => {
      const cur = this.getSettings()
      this.saveSettings({
        ...b.settings,
        onboarded: true,
        ...(keepProfile && cur.userName
          ? { userName: cur.userName, defaultSquad: cur.defaultSquad }
          : {})
      })
      if (b.schedule?.length) this.replaceBlocks(b.schedule)
      if (b.meetings) {
        this.db.prepare('UPDATE meetings SET deleted = 1, ativa = 0').run()
        b.meetings.forEach((m) => this.saveMeeting(m))
      }
      if (b.reminders) {
        this.db.prepare('DELETE FROM reminders').run()
        b.reminders.forEach((r) => this.saveReminder(r))
      }
    })()
  }
}
