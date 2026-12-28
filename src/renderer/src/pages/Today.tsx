import { useMemo, useState, type ReactNode } from 'react'
import { format } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { ClipboardList, LogIn, MessagesSquare, Moon, Plus, Square, Sunrise } from 'lucide-react'
import { useApp } from '../lib/store'
import { useAgenda, useDaySessions, useLive } from '../lib/hooks'
import { hmNow, useNow } from '../lib/utils'
import { Button, Card, Empty, Field, Input, Modal, SectionTitle, Segmented } from '../components/ui'
import IssueCard from '../components/IssueCard'
import DayTimeline from '../components/DayTimeline'
import WaterWidget from '../components/WaterWidget'
import { blocksOfDay, meetingsOfDay } from '@shared/scheduler'
import { dayKey, formatMinutes, hmToMin, minutesInDay, toBr } from '@shared/time'
import { MEETING_CATEGORY } from '@shared/presets'
import type { DailyPrep } from '@shared/api'

function greeting(t: number): string {
  const h = new Date(t).getHours()
  return h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite'
}

function DailyPrepCard(): ReactNode {
  const [prep] = useLive<DailyPrep | null>(() => window.api.dailyPrep(), null)
  if (!prep) return null
  const doing = prep.today.filter((t) => t.minutes > 0 || t.next_step)
  return (
    <Card>
      <SectionTitle>🗣️ Para falar na daily</SectionTitle>
      <div className="grid grid-cols-2 gap-5 text-sm">
        <div>
          <div className="mb-2 text-xs font-medium text-muted">
            {prep.lastDay
              ? `Último dia reportado (${toBr(prep.lastDay)})`
              : 'Nada reportado nos últimos dias'}
          </div>
          <ul className="flex flex-col gap-1.5">
            {prep.lastStatuses.slice(0, 6).map((s) => (
              <li key={s.id} className="rounded-lg bg-surface-2 px-3 py-2">
                <div className="text-xs text-muted">
                  {s.issue_link ? s.issue_link.split('/').pop() : s.categoria} · {s.percentual} ·{' '}
                  {s.minutos} min
                </div>
                <div className="line-clamp-2">{s.atividades}</div>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <div className="mb-2 text-xs font-medium text-muted">Hoje</div>
          {doing.length ? (
            <ul className="flex flex-col gap-1.5">
              {doing.map((t) => (
                <li
                  key={t.label}
                  className="flex items-start gap-2 rounded-lg bg-surface-2 px-3 py-2"
                >
                  <span
                    className="mt-1.5 h-2 w-2 shrink-0 rounded-full"
                    style={{ background: t.cor }}
                  />
                  <div className="min-w-0">
                    <div>
                      {t.label} <span className="text-xs text-muted">· {t.percentual}</span>
                    </div>
                    {t.next_step && (
                      <div className="text-xs text-muted">Próximo: {t.next_step}</div>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <div className="text-muted">Dê play numa issue para ela aparecer aqui.</div>
          )}
        </div>
      </div>
    </Card>
  )
}

function AdHocMeeting({ open, onClose }: { open: boolean; onClose: () => void }): ReactNode {
  const categorias = useApp((s) => s.settings.categorias)
  const [nome, setNome] = useState('')
  const [categoria, setCategoria] = useState(MEETING_CATEGORY)
  return (
    <Modal open={open} onClose={onClose} title="Entrar numa reunião avulsa">
      <div className="flex flex-col gap-4">
        <Field
          label="Nome"
          hint="Vira o texto das atividades no status (ex.: Alinhamento com o PO)"
        >
          <Input
            autoFocus
            value={nome}
            onChange={(e) => setNome(e.target.value)}
            placeholder="Ex.: Refinamento"
          />
        </Field>
        <Field label="Categoria">
          <Segmented
            options={categorias.map((c) => ({ value: c, label: c }))}
            value={categoria}
            onChange={setCategoria}
          />
        </Field>
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button
            variant="primary"
            disabled={!nome.trim()}
            onClick={async () => {
              await window.api.startAdHocMeeting({
                nome: nome.trim(),
                categoria,
                atividade: nome.trim()
              })
              setNome('')
              onClose()
            }}
          >
            <LogIn size={16} /> Entrar agora
          </Button>
        </div>
      </div>
    </Modal>
  )
}

export default function Today(): ReactNode {
  const { issues, timer, settings, pending, setPage, openIssueEditor } = useApp()
  const now = useNow()
  const today = dayKey(now)
  const sessions = useDaySessions(today)
  const { blocks, meetings } = useAgenda()
  const [adHoc, setAdHoc] = useState(false)

  const todayMin = useMemo(() => {
    const m: Record<number, number> = {}
    for (const i of issues)
      m[i.id] = minutesInDay(
        sessions.filter((s) => s.issue_id === i.id),
        today,
        now
      )
    return m
  }, [issues, sessions, today, now])
  const totalToday = minutesInDay(sessions, today, now)

  const runningIssueIds = new Set(timer.running.filter((s) => s.issue_id).map((s) => s.issue_id!))
  const runningMeeting = timer.running.find((s) => s.meeting_id && !s.issue_id)
  const ordered = [...issues].sort(
    (a, b) => Number(runningIssueIds.has(b.id)) - Number(runningIssueIds.has(a.id))
  )
  const todaysMeetings = meetingsOfDay(meetings, today)
  const nowHm = hmNow(now)
  const firstName = settings.userName.split(' ')[0]

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-end justify-between">
        <div>
          <div className="text-sm text-muted capitalize">
            {format(now, "EEEE, dd 'de' MMMM", { locale: ptBR })}
          </div>
          <h1 className="text-3xl font-bold">
            {greeting(now)}
            {firstName ? `, ${firstName}` : ''} 👋
          </h1>
        </div>
        <div className="text-right">
          <div className="text-xs text-muted">Cronometrado hoje</div>
          <div className="text-2xl font-semibold tabular">{formatMinutes(totalToday)}</div>
        </div>
      </div>

      {pending.length > 0 && (
        <button
          onClick={() => setPage('pending')}
          className="flex cursor-pointer items-center gap-3 rounded-2xl border border-warn/30 bg-warn/10 p-4 text-left transition hover:bg-warn/15"
        >
          <ClipboardList className="text-warn" />
          <div className="flex-1">
            <div className="font-medium">
              {pending.length} status para mandar
              {pending.some((p) => p.day !== today) && (
                <span className="text-warn"> (inclui dias anteriores)</span>
              )}
            </div>
            <div className="text-sm text-muted">
              {pending.map((p) => `${p.label} · ${formatMinutes(p.minutes)}`).join('  •  ')}
            </div>
          </div>
          <span className="text-sm text-warn">Revisar →</span>
        </button>
      )}

      {runningMeeting && (
        <Card className="flex items-center gap-4 border-sky-500/40 bg-sky-500/10">
          <MessagesSquare className="text-sky-400" size={28} />
          <div className="flex-1">
            <div className="font-semibold">Em reunião: {runningMeeting.label}</div>
            <div className="text-sm text-muted">
              Desde {hmNow(runningMeeting.started_at)} ·{' '}
              {formatMinutes((now - runningMeeting.started_at) / 60000)}
              {timer.resumeAfterMeeting.length > 0 && ' · a issue anterior volta sozinha ao sair'}
            </div>
          </div>
          <Button
            variant="primary"
            onClick={() => window.api.leaveMeeting(runningMeeting.meeting_id!, true)}
          >
            <Square size={14} /> Sair e registrar status
          </Button>
          <Button
            variant="ghost"
            onClick={() => window.api.leaveMeeting(runningMeeting.meeting_id!, false)}
          >
            Só sair
          </Button>
        </Card>
      )}

      <Card>
        <SectionTitle>Seu dia</SectionTitle>
        <DayTimeline
          day={today}
          now={now}
          blocks={blocks}
          meetings={meetings}
          sessions={sessions}
          issues={issues}
        />
      </Card>

      <div className="grid grid-cols-[1fr_320px] gap-6">
        <div>
          <SectionTitle
            right={
              <Button size="sm" variant="primary" onClick={() => openIssueEditor('new')}>
                <Plus size={14} /> Nova issue
              </Button>
            }
          >
            Issues em andamento
          </SectionTitle>
          {ordered.length ? (
            <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
              {ordered.map((i) => {
                const s = timer.running.find((r) => r.issue_id === i.id)
                return (
                  <IssueCard
                    key={i.id}
                    issue={i}
                    running={!!s}
                    elapsedMs={s ? now - s.started_at : undefined}
                    todayMin={todayMin[i.id] ?? 0}
                  />
                )
              })}
            </div>
          ) : (
            <Empty icon="🗂️" title="Nenhuma issue ainda">
              Adicione a issue em que vai trabalhar e dê play para começar a contar o tempo.
              <div className="mt-3">
                <Button variant="primary" onClick={() => openIssueEditor('new')}>
                  <Plus size={16} /> Adicionar issue
                </Button>
              </div>
            </Empty>
          )}
        </div>

        <div className="flex flex-col gap-4">
          <Card>
            <SectionTitle
              right={
                <Button size="sm" variant="ghost" onClick={() => setAdHoc(true)}>
                  <Plus size={14} /> Avulsa
                </Button>
              }
            >
              Reuniões de hoje
            </SectionTitle>
            {todaysMeetings.length ? (
              <div className="flex flex-col gap-2">
                {todaysMeetings.map((m) => {
                  const live = nowHm >= m.inicio && nowHm < m.fim
                  const past = nowHm >= m.fim
                  const inIt = runningMeeting?.meeting_id === m.id
                  return (
                    <div
                      key={m.id}
                      className="flex items-center gap-3 rounded-xl bg-surface-2 px-3 py-2"
                    >
                      <div className="w-24 font-mono text-xs tabular text-muted">
                        {m.inicio}–{m.fim}
                      </div>
                      <div className="flex-1 text-sm">{m.nome}</div>
                      {inIt ? (
                        <span className="text-xs text-sky-400">● agora</span>
                      ) : past ? (
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => useApp.getState().openStatus({ meetingId: m.id })}
                          title="Registrar status"
                        >
                          status
                        </Button>
                      ) : (
                        <Button
                          size="sm"
                          variant={live ? 'primary' : 'secondary'}
                          onClick={() => window.api.joinMeeting(m.id)}
                        >
                          Entrar
                        </Button>
                      )}
                    </div>
                  )
                })}
              </div>
            ) : (
              <div className="text-sm text-muted">Nenhuma reunião na agenda hoje.</div>
            )}
          </Card>

          <Card>
            <WaterWidget />
          </Card>

          {blocks.length === 0 && (
            <Card className="text-sm">
              <Sunrise className="mb-2 text-warn" />
              Configure seu horário de trabalho na{' '}
              <button
                className="cursor-pointer text-accent underline"
                onClick={() => setPage('agenda')}
              >
                Agenda
              </button>{' '}
              para receber os lembretes.
            </Card>
          )}
          {blocksOfDay(blocks, today).length > 0 &&
            hmToMin(nowHm) >=
              Math.max(...blocksOfDay(blocks, today).map((b) => hmToMin(b.fim))) && (
              <Card className="text-sm">
                <Moon className="mb-2 text-accent" />
                Expediente encerrado. Antes de sair: revise os status e anote o próximo passo de
                cada issue (aparece amanhã aqui).
                <Button
                  size="sm"
                  variant="secondary"
                  className="mt-3"
                  onClick={() => setPage('pending')}
                >
                  Ritual de encerramento
                </Button>
              </Card>
            )}
        </div>
      </div>

      <DailyPrepCard />
      <AdHocMeeting open={adHoc} onClose={() => setAdHoc(false)} />
    </div>
  )
}
