import { useState, type ReactNode } from 'react'
import { format, parseISO } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { useLive } from '../lib/hooks'
import { useNow } from '../lib/utils'
import { Card, SectionTitle, Segmented } from '../components/ui'
import { addDays, dayKey, formatMinutes } from '@shared/time'
import type { StatsData } from '@shared/types'

function Kpi({ label, value, sub }: { label: string; value: ReactNode; sub?: string }): ReactNode {
  return (
    <Card className="p-4">
      <div className="text-xs text-muted">{label}</div>
      <div className="mt-1 text-2xl font-semibold tabular">{value}</div>
      {sub && <div className="text-xs text-muted">{sub}</div>}
    </Card>
  )
}

function HBars({ rows }: { rows: { label: string; value: number; color: string }[] }): ReactNode {
  const max = Math.max(1, ...rows.map((r) => r.value))
  if (!rows.length) return <div className="text-sm text-muted">Sem dados no período.</div>
  return (
    <div className="flex flex-col gap-2">
      {rows.map((r) => (
        <div key={r.label} className="grid grid-cols-[160px_1fr_70px] items-center gap-3 text-sm">
          <span className="truncate" title={r.label}>
            {r.label}
          </span>
          <div className="h-3 overflow-hidden rounded-full bg-surface-2">
            <div
              className="h-full rounded-full"
              style={{ width: `${(r.value / max) * 100}%`, background: r.color }}
            />
          </div>
          <span className="text-right tabular text-muted">{formatMinutes(r.value)}</span>
        </div>
      ))}
    </div>
  )
}

const CAT_COLORS = ['#8b5cf6', '#3b82f6', '#06b6d4', '#10b981', '#f59e0b', '#ef4444', '#64748b']

export default function Stats(): ReactNode {
  const now = useNow(60_000)
  const today = dayKey(now)
  const [range, setRange] = useState<7 | 30>(7)
  const from = addDays(today, -(range - 1))
  const [data] = useLive<StatsData | null>(() => window.api.stats(from, today), null, [from])
  if (!data) return null

  const workDays = data.days.filter((d) => d.minutes > 0)
  const total = workDays.reduce((a, d) => a + d.minutes, 0)
  const maxDay = Math.max(60, ...data.days.map((d) => d.minutes))
  const avgWater = workDays.length ? workDays.reduce((a, d) => a + d.water, 0) / workDays.length : 0

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Estatísticas</h1>
        <Segmented
          options={[
            { value: 7, label: '7 dias' },
            { value: 30, label: '30 dias' }
          ]}
          value={range}
          onChange={setRange}
        />
      </div>
      <div className="grid grid-cols-4 gap-4">
        <Kpi
          label="Tempo cronometrado"
          value={formatMinutes(total)}
          sub={`${workDays.length} dias com trabalho`}
        />
        <Kpi
          label="Média por dia"
          value={formatMinutes(workDays.length ? total / workDays.length : 0)}
        />
        <Kpi label="🔥 Sequência sem status atrasado" value={`${data.streak} dias`} />
        <Kpi
          label="🍅 Ciclos de foco · 💧 água/dia"
          value={`${data.pomodoros} · ${avgWater.toFixed(1)}`}
        />
      </div>
      <Card>
        <SectionTitle>Minutos por dia</SectionTitle>
        <div className="flex h-48 items-end gap-1.5">
          {data.days.map((d) => (
            <div
              key={d.day}
              className="flex flex-1 flex-col items-center gap-1"
              title={`${d.day}: ${formatMinutes(d.minutes)} · ${d.water} copos`}
            >
              <div className="flex w-full flex-1 items-end">
                <div
                  className="w-full rounded-t-md transition-all"
                  style={{
                    height: `${(d.minutes / maxDay) * 100}%`,
                    background: d.allSent ? 'var(--accent)' : d.minutes ? '#f59e0b' : 'transparent',
                    minHeight: d.minutes ? 3 : 0
                  }}
                />
              </div>
              <div className="text-[10px] text-muted">
                {format(parseISO(d.day), range === 7 ? 'EEE' : 'dd', { locale: ptBR })}
              </div>
            </div>
          ))}
        </div>
        <div className="mt-3 flex gap-4 text-xs text-muted">
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-accent" /> todos os status enviados
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-warn" /> ficou status pendente (ou é hoje)
          </span>
        </div>
      </Card>
      <div className="grid grid-cols-2 gap-6">
        <Card>
          <SectionTitle>Por issue / reunião</SectionTitle>
          <HBars
            rows={data.byIssue
              .slice(0, 10)
              .map((r) => ({ label: r.label, value: r.minutes, color: r.cor }))}
          />
        </Card>
        <Card>
          <SectionTitle>Por categoria (status enviados)</SectionTitle>
          <HBars
            rows={data.byCategory.map((r, i) => ({
              label: r.categoria,
              value: r.minutes,
              color: CAT_COLORS[i % CAT_COLORS.length]
            }))}
          />
        </Card>
      </div>
    </div>
  )
}
