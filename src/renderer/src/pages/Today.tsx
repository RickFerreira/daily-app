import { useMemo, useState, type ReactNode } from 'react'
import { format } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import {
  Clipboard,
  ClipboardList,
  LogIn,
  MessagesSquare,
  Moon,
  Plus,
  Square,
  Sunrise
} from 'lucide-react'
import { useApp } from '../lib/store'
import { useAgenda, useDaySessions, useLive } from '../lib/hooks'
import { hmNow, useNow } from '../lib/utils'
import { Button, Card, Empty, Field, Input, Modal, SectionTitle, Segmented } from '../components/ui'
import IssueCard from '../components/IssueCard'
import DayTimeline from '../components/DayTimeline'
import WaterWidget from '../components/WaterWidget'
import PlanCard from '../components/PlanCard'
import ClockCard from '../components/ClockCard'
import CoffeeCard from '../components/CoffeeCard'
import { summaryText, type SummaryData } from '@shared/summary'
import type { JornadaData } from '@shared/api'
import type { Plan } from '@shared/types'
import { blocksOfDay, meetingsOfDay } from '@shared/scheduler'
import { dayKey, formatMinutes, hmToMin, minutesInDay } from '@shared/time'
import { MEETING_CATEGORY } from '@shared/presets'

function greeting(t: number): string {
  const h = new Date(t).getHours()
  return h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite'
}

function DaySummaryCard(): ReactNode {
  const { setPage, toast } = useApp()
  const today = dayKey(useNow(60_000))
  const [data] = useLive<SummaryData | null>(() => window.api.summary(today, today), null, [today])
  if (!data) return null
  const work = data.items.filter((i) => i.kind !== 'reuniao')
  const meetings = data.items.filter((i) => i.kind === 'reuniao')
  return (
    <Card>
      <SectionTitle
        right={
          <div className="flex gap-1">
            <Button
              size="sm"
              variant="ghost"
              onClick={() =>
                window.api
                  .copy(summaryText(data, 'dia'), 'resumo')
                  .then(() => toast('Resumo do dia copiado'))
              }
            >
              <Clipboard size={14} /> Copiar
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setPage('summaries')}>
              Dia e semana →
            </Button>
          </div>
        }
      >
        📝 Resumo do dia
      </SectionTitle>
      {work.length || meetings.length || data.plansDone.length ? (
        <div className="flex flex-col gap-1.5 text-sm">
          {work.map((it) => (
            <div key={it.key} className="flex items-start gap-2 rounded-lg bg-surface-2 px-3 py-2">
              <span
                className="mt-1.5 h-2 w-2 shrink-0 rounded-full"
                style={{ background: it.cor }}
              />
              <div className="min-w-0 flex-1">
                <div>
                  {it.label}
                  {it.percentual && <span className="text-xs text-muted"> · {it.percentual}</span>}
                </div>
                {it.entries.map((e, i) => (
                  <div key={i} className="text-xs text-muted">
                    {e.text}
                  </div>
                ))}
              </div>
              <span className="text-xs tabular text-muted">{formatMinutes(it.minutes)}</span>
            </div>
          ))}
          {meetings.length > 0 && (
            <div className="px-1 text-xs text-muted">
              📅 {meetings.map((m) => `${m.label} (${formatMinutes(m.minutes)})`).join(' · ')}
            </div>
          )}
          {data.plansDone.length > 0 && (
            <div className="px-1 text-xs text-muted">
              ✓ {data.plansDone.map((p) => p.titulo).join(' · ')}
            </div>
          )}
        </div>
      ) : (
        <div className="text-sm text-muted">
          O que você fizer hoje aparece aqui conforme o tempo é registrado e os status são salvos.
        </div>
      )}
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
              useApp.getState().start({
                kind: 'adhoc',
                label: nome.trim(),
                input: { nome: nome.trim(), categoria, atividade: nome.trim() }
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
  const [plans] = useLive(() => window.api.listPlans(today, today), [] as Plan[], [today])
  const [jornada] = useLive<JornadaData | null>(() => window.api.jornada(today), null, [today])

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
          plans={plans}
          clock={jornada?.entries ?? []}
        />
      </Card>

      <div className="grid grid-cols-[1fr_320px] gap-6">
        <div className="flex flex-col gap-6">
          <PlanCard plans={plans} todayMin={todayMin} />
          <div>
            <SectionTitle
              right={
                <Button size="sm" variant="primary" onClick={() => openIssueEditor('new')}>
                  <Plus size={14} /> Nova tarefa
                </Button>
              }
            >
              Tarefas em andamento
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
              <Empty icon="🗂️" title="Nenhuma tarefa ainda">
                Adicione a issue (ou atividade sem link) em que vai trabalhar e dê play para começar
                a contar o tempo.
                <div className="mt-3">
                  <Button variant="primary" onClick={() => openIssueEditor('new')}>
                    <Plus size={16} /> Adicionar tarefa
                  </Button>
                </div>
              </Empty>
            )}
          </div>
        </div>

        <div className="flex flex-col gap-4">
          <ClockCard data={jornada} />
          <CoffeeCard compact />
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
                          onClick={() =>
                            useApp.getState().start({ kind: 'meeting', id: m.id, label: m.nome })
                          }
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
          {(jornada?.summary.hasClock
            ? jornada.summary.done
            : blocksOfDay(blocks, today).length > 0 &&
              hmToMin(nowHm) >=
                Math.max(...blocksOfDay(blocks, today).map((b) => hmToMin(b.fim)))) && (
            <Card className="text-sm">
              <Moon className="mb-2 text-accent" />
              {jornada?.summary.hasClock ? 'Jornada completa.' : 'Expediente encerrado.'} Antes de
              sair: revise os status e anote o próximo passo de cada issue (aparece amanhã aqui).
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

      <DaySummaryCard />
      <AdHocMeeting open={adHoc} onClose={() => setAdHoc(false)} />
    </div>
  )
}
