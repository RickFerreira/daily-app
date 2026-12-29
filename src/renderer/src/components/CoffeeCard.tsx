import { useState, type ReactNode } from 'react'
import { Coffee, Plus, X } from 'lucide-react'
import { useApp } from '../lib/store'
import { useNow } from '../lib/utils'
import { formatClock } from '@shared/time'
import { Button, Card, SectionTitle, Stepper, TimeInput } from './ui'

/** Pausa para café: pausa os cronômetros e conta como descanso de visão, alongamento e caminhada. */
export default function CoffeeCard({ compact }: { compact?: boolean }): ReactNode {
  const { timer, settings } = useApp()
  const now = useNow()
  const coffee = timer.coffee
  const [editing, setEditing] = useState(false)
  const [newTime, setNewTime] = useState('15:30')
  const save = (patch: Partial<typeof settings.coffee>): Promise<unknown> =>
    window.api.saveSettings({ coffee: { ...settings.coffee, ...patch } })

  if (coffee) {
    const left = Math.max(0, coffee.until - now)
    return (
      <Card className="border-warn/40 bg-warn/5">
        <div className="flex items-center gap-3">
          <span className="text-3xl">☕</span>
          <div className="flex-1">
            <div className="font-medium">Pausa para o café</div>
            <div className="text-xs text-muted">
              {left ? `Volta em ${formatClock(left).slice(3)}` : 'Tempo encerrado'}
              {coffee.resume.length ? ' · o cronômetro retoma quando você voltar' : ''}
            </div>
          </div>
        </div>
        <div className="mt-3 flex gap-2">
          <Button size="sm" variant="primary" onClick={() => window.api.endCoffee(true)}>
            Voltei{coffee.resume.length ? ' e retomar' : ''}
          </Button>
          {coffee.resume.length > 0 && (
            <Button size="sm" variant="ghost" onClick={() => window.api.endCoffee(false)}>
              Encerrar sem retomar
            </Button>
          )}
        </div>
      </Card>
    )
  }

  if (compact) {
    return (
      <Button variant="secondary" onClick={() => window.api.startCoffee()}>
        <Coffee size={16} /> Café ({settings.coffee.minutes} min)
      </Button>
    )
  }

  return (
    <Card>
      <SectionTitle
        right={
          <button
            className="cursor-pointer text-xs text-muted hover:text-fg"
            onClick={() => setEditing(!editing)}
          >
            {editing ? 'Pronto' : 'Ajustar'}
          </button>
        }
      >
        ☕ Pausa para o café
      </SectionTitle>
      <p className="mb-3 text-xs text-muted">
        Pausa o cronômetro e conta como descanso de visão, alongamento, postura e caminhada: esses
        lembretes recomeçam a contar quando você volta.
      </p>
      {editing ? (
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between text-sm">
            Duração
            <Stepper
              value={settings.coffee.minutes}
              onChange={(v) => save({ minutes: Math.max(5, v) })}
              steps={[5]}
              min={5}
              suffix="min"
            />
          </div>
          <div className="text-sm">Horários para lembrar (opcional)</div>
          <div className="flex flex-wrap gap-2">
            {settings.coffee.horarios.map((h) => (
              <span
                key={h}
                className="flex items-center gap-1 rounded-lg bg-surface-2 px-2 py-1 text-xs tabular"
              >
                {h}
                <button
                  className="cursor-pointer text-muted hover:text-bad"
                  onClick={() =>
                    save({ horarios: settings.coffee.horarios.filter((x) => x !== h) })
                  }
                >
                  <X size={12} />
                </button>
              </span>
            ))}
          </div>
          <div className="flex items-center gap-2">
            <TimeInput value={newTime} onChange={setNewTime} className="w-28" />
            <Button
              size="sm"
              onClick={() =>
                !settings.coffee.horarios.includes(newTime) &&
                save({ horarios: [...settings.coffee.horarios, newTime].sort() })
              }
            >
              <Plus size={14} /> Adicionar
            </Button>
          </div>
        </div>
      ) : (
        <Button variant="primary" className="w-full" onClick={() => window.api.startCoffee()}>
          <Coffee size={16} /> Pausar {settings.coffee.minutes} min
        </Button>
      )}
    </Card>
  )
}
