import type { ReactNode } from 'react'
import { formatMinutes } from '@shared/time'
import { cn } from '../lib/utils'

/** Barra "tempo planejado x tempo dedicado", com quanto falta ou quanto passou. */
export default function PlannedBar({
  planned,
  spent,
  color,
  small
}: {
  planned: number
  spent: number
  color: string
  small?: boolean
}): ReactNode {
  const over = spent > planned
  const pct = Math.min(100, (spent / planned) * 100)
  const overPct = over ? Math.min(100, ((spent - planned) / planned) * 100) : 0
  return (
    <div title={`Planejado ${formatMinutes(planned)} · dedicado ${formatMinutes(spent)}`}>
      <div
        className={cn('mb-1 flex justify-between tabular', small ? 'text-[10px]' : 'text-[11px]')}
      >
        <span className="text-muted">
          ⏳ {formatMinutes(spent)} de {formatMinutes(planned)} planejadas
        </span>
        <span className={over ? 'font-medium text-bad' : 'text-fg'}>
          {over
            ? `passou ${formatMinutes(spent - planned)}`
            : `faltam ${formatMinutes(planned - spent)}`}
        </span>
      </div>
      <div
        className={cn(
          'relative flex overflow-hidden rounded-full bg-line',
          small ? 'h-1.5' : 'h-2.5'
        )}
      >
        <div
          className="h-full transition-all"
          style={{
            width: `${over ? 100 - overPct / 2 : pct}%`,
            background: `repeating-linear-gradient(135deg, ${color}, ${color} 6px, ${color}cc 6px, ${color}cc 12px)`
          }}
        />
        {over && <div className="h-full flex-1 bg-bad" />}
      </div>
    </div>
  )
}
