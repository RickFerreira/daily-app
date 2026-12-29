import { useState, type ReactNode } from 'react'
import { LogIn, LogOut, Pencil, Plus, Trash2 } from 'lucide-react'
import type { JornadaData } from '@shared/api'
import { atTime, formatMinutes } from '@shared/time'
import { cn, hmNow } from '../lib/utils'
import { Button, Card, IconButton, SectionTitle, TimeInput } from './ui'

/** Batida de ponto: tempo trabalhado, quanto falta da jornada e a saída prevista. */
export default function ClockCard({ data }: { data: JornadaData | null }): ReactNode {
  const [editing, setEditing] = useState(false)
  if (!data) return null
  const s = data.summary
  const pct = Math.min(100, (s.workedMin / Math.max(1, s.targetMin)) * 100)

  return (
    <Card className={cn(s.clockedIn && 'border-ok/30')}>
      <SectionTitle
        right={
          s.hasClock && (
            <button
              className="cursor-pointer text-xs text-muted hover:text-fg"
              onClick={() => setEditing(!editing)}
            >
              {editing ? 'Pronto' : 'Corrigir'}
            </button>
          )
        }
      >
        🕘 Ponto · jornada de {formatMinutes(s.targetMin)}
      </SectionTitle>
      <div className="flex items-end justify-between gap-2">
        <div>
          <div className="text-2xl font-semibold tabular">{formatMinutes(s.workedMin)}</div>
          <div className="text-xs text-muted">
            {s.done
              ? `jornada completa${s.predictedEnd ? ` às ${hmNow(s.predictedEnd)}` : ''}`
              : `faltam ${formatMinutes(s.remainingMin)}`}
          </div>
        </div>
        <div className="text-right">
          {s.clockedIn && !s.done && s.predictedEnd && (
            <>
              <div className="text-xs text-muted">saída prevista</div>
              <div className="text-xl font-semibold tabular text-ok">{hmNow(s.predictedEnd)}</div>
            </>
          )}
          {!s.clockedIn && s.hasClock && !s.done && (
            <div className="text-xs text-warn">
              em pausa desde {s.lastOut ? hmNow(s.lastOut) : ''}
            </div>
          )}
        </div>
      </div>
      <div className="mt-2 h-2 overflow-hidden rounded-full bg-line">
        <div
          className={cn('h-full rounded-full transition-all', s.done ? 'bg-ok' : 'bg-accent')}
          style={{ width: `${pct}%` }}
        />
      </div>
      <div className="mt-3">
        {s.clockedIn ? (
          <Button
            size="sm"
            variant="secondary"
            className="w-full"
            onClick={() => window.api.clockOut()}
          >
            <LogOut size={14} /> Bater saída {s.done ? '' : '(almoço, pausa ou fim)'}
          </Button>
        ) : (
          <Button
            size="sm"
            variant="primary"
            className="w-full"
            onClick={() => window.api.clockIn()}
          >
            <LogIn size={14} /> {s.hasClock ? 'Bater volta' : 'Bater entrada'}
          </Button>
        )}
      </div>
      {!editing && s.hasClock && (
        <div className="mt-2 text-[11px] text-muted tabular">
          {data.entries
            .map((e) => `${hmNow(e.entrada)}–${e.saida ? hmNow(e.saida) : '…'}`)
            .join('  ·  ')}
        </div>
      )}
      {editing && (
        <div className="mt-3 flex flex-col gap-2">
          {data.entries.map((e) => (
            <ClockRow key={`${e.id}-${e.entrada}-${e.saida}`} day={data.day} entry={e} />
          ))}
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              const last = data.entries.at(-1)
              const start = last?.saida ?? atTime(data.day, '08:00')
              window.api.saveClock({ day: data.day, entrada: start, saida: start + 60 * 60_000 })
            }}
          >
            <Plus size={14} /> Adicionar período
          </Button>
        </div>
      )}
    </Card>
  )
}

function ClockRow({
  day,
  entry
}: {
  day: string
  entry: JornadaData['entries'][number]
}): ReactNode {
  const [a, setA] = useState(hmNow(entry.entrada))
  const [b, setB] = useState(entry.saida ? hmNow(entry.saida) : '')
  const dirty = a !== hmNow(entry.entrada) || b !== (entry.saida ? hmNow(entry.saida) : '')
  return (
    <div className="flex items-center gap-2">
      <TimeInput value={a} onChange={setA} className="h-8 w-24" />
      <span className="text-muted">–</span>
      <TimeInput value={b} onChange={setB} className="h-8 w-24" />
      {dirty && (
        <IconButton
          label="Salvar"
          onClick={() =>
            window.api.saveClock({
              id: entry.id,
              day,
              entrada: atTime(day, a),
              saida: b ? atTime(day, b) : null
            })
          }
        >
          <Pencil size={13} />
        </IconButton>
      )}
      <IconButton
        label="Excluir"
        className="hover:text-bad"
        onClick={() => window.api.deleteClock(entry.id)}
      >
        <Trash2 size={13} />
      </IconButton>
    </div>
  )
}
