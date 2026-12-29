import { useState, type ReactNode } from 'react'
import { ChevronLeft, ChevronRight, Clipboard, ExternalLink } from 'lucide-react'
import { useApp } from '../lib/store'
import { useLive } from '../lib/hooks'
import { useNow } from '../lib/utils'
import { Button, Card, Empty, Segmented } from '../components/ui'
import { summaryText, type SummaryData } from '@shared/summary'
import { addDays, dayKey, formatMinutes, toBr, weekdayOf } from '@shared/time'

const DIAS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb']

/** Semana de domingo a sábado que contém o dia. */
const weekOf = (day: string): [string, string] => {
  const start = addDays(day, -weekdayOf(day))
  return [start, addDays(start, 6)]
}

/** Resumo do dia e da semana: se atualiza sozinho conforme você registra tempo e status. */
export default function Summaries(): ReactNode {
  const toast = useApp((s) => s.toast)
  const today = dayKey(useNow(60_000))
  const [mode, setMode] = useState<'dia' | 'semana'>('dia')
  const [ref, setRef] = useState<string | null>(null)
  const day = ref ?? today
  const [from, to] = mode === 'dia' ? [day, day] : weekOf(day)
  const [data] = useLive<SummaryData | null>(() => window.api.summary(from, to), null, [from, to])
  const shift = (n: number): void => setRef(addDays(day, mode === 'dia' ? n : n * 7))
  const isCurrent = mode === 'dia' ? day === today : today >= from && today <= to

  const work = data?.items.filter((i) => i.kind !== 'reuniao') ?? []
  const meetings = data?.items.filter((i) => i.kind === 'reuniao') ?? []

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Resumos</h1>
          <p className="text-sm text-muted">
            Tudo o que você fez, montado a partir do tempo registrado e dos status. Use na daily, na
            weekly ou nas suas anotações. Atualiza sozinho.
          </p>
        </div>
        <Segmented
          options={[
            { value: 'dia', label: 'Dia' },
            { value: 'semana', label: 'Semana' }
          ]}
          value={mode}
          onChange={setMode}
        />
      </div>

      <div className="flex items-center gap-2">
        <Button size="sm" variant="ghost" onClick={() => shift(-1)}>
          <ChevronLeft size={16} />
        </Button>
        <div className="min-w-56 text-center font-medium">
          {mode === 'dia'
            ? `${DIAS[weekdayOf(day)]}, ${toBr(day)}`
            : `${toBr(from).slice(0, 5)} a ${toBr(to)}`}
        </div>
        <Button size="sm" variant="ghost" onClick={() => shift(1)}>
          <ChevronRight size={16} />
        </Button>
        {!isCurrent && (
          <Button size="sm" variant="ghost" onClick={() => setRef(null)}>
            {mode === 'dia' ? 'Hoje' : 'Esta semana'}
          </Button>
        )}
        <div className="ml-auto flex items-center gap-3">
          {data && (
            <span className="text-sm text-muted">
              Total: <b className="text-fg">{formatMinutes(data.totalMin)}</b>
            </span>
          )}
          <Button
            variant="primary"
            disabled={!data}
            onClick={() =>
              data &&
              window.api.copy(summaryText(data, mode), 'resumo').then(() => toast('Resumo copiado'))
            }
          >
            <Clipboard size={16} /> Copiar resumo
          </Button>
        </div>
      </div>

      {data && !work.length && !meetings.length && !data.plansDone.length ? (
        <Empty icon="📝" title="Nada registrado nesse período">
          Dê play nas tarefas e mande os status: o resumo se monta sozinho.
        </Empty>
      ) : (
        <div className="grid grid-cols-[minmax(0,1fr)_300px] gap-6">
          <div className="flex flex-col gap-3">
            {work.map((it) => (
              <Card key={it.key} className="relative overflow-hidden">
                <div className="absolute inset-y-0 left-0 w-1" style={{ background: it.cor }} />
                <div className="flex items-start gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 font-medium">
                      <span className="truncate">{it.label}</span>
                      {it.numero && <span className="text-xs text-muted">#{it.numero}</span>}
                      {it.link && (
                        <button
                          className="cursor-pointer text-muted hover:text-fg"
                          onClick={() => window.api.openExternal(it.link)}
                        >
                          <ExternalLink size={13} />
                        </button>
                      )}
                    </div>
                    {it.percentual && <div className="text-xs text-muted">{it.percentual}</div>}
                  </div>
                  <div className="font-mono text-sm tabular">{formatMinutes(it.minutes)}</div>
                </div>
                {it.entries.length > 0 ? (
                  <ul className="mt-3 space-y-1.5 text-sm">
                    {it.entries.map((e, i) => (
                      <li key={i} className="flex gap-2">
                        {mode === 'semana' && (
                          <span className="w-16 shrink-0 text-xs text-muted">
                            {DIAS[weekdayOf(e.day)]} {toBr(e.day).slice(0, 5)}
                          </span>
                        )}
                        <span className="min-w-0 flex-1">{e.text}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <div className="mt-2 text-xs text-muted">
                    Sem atividades descritas ainda (aparecem quando você salva o status).
                  </div>
                )}
                {it.impedimentos.map((imp) => (
                  <div key={imp} className="mt-2 rounded-lg bg-bad/10 px-3 py-1.5 text-xs text-bad">
                    ⚠ {imp}
                  </div>
                ))}
              </Card>
            ))}
          </div>
          <div className="flex flex-col gap-4">
            <Card>
              <div className="mb-2 text-sm font-medium">📅 Reuniões</div>
              {meetings.length ? (
                <ul className="space-y-1 text-sm">
                  {meetings.map((m) => (
                    <li key={m.key} className="flex justify-between gap-2">
                      <span className="truncate">{m.label}</span>
                      <span className="tabular text-muted">{formatMinutes(m.minutes)}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="text-xs text-muted">Nenhuma.</div>
              )}
            </Card>
            {data && (data.plansDone.length > 0 || data.plansOpen.length > 0) && (
              <Card>
                <div className="mb-2 text-sm font-medium">🗓️ Planejado</div>
                <ul className="space-y-1 text-sm">
                  {data.plansDone.map((p, i) => (
                    <li key={`d${i}`} className="text-ok">
                      ✓ {p.titulo}
                    </li>
                  ))}
                  {data.plansOpen.map((p, i) => (
                    <li key={`o${i}`} className="text-muted">
                      ○ {p.titulo}
                    </li>
                  ))}
                </ul>
              </Card>
            )}
            {data && (
              <Card>
                <div className="mb-2 text-sm font-medium">Prévia do texto</div>
                <pre className="max-h-72 overflow-auto text-[11px] whitespace-pre-wrap text-muted">
                  {summaryText(data, mode)}
                </pre>
              </Card>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
