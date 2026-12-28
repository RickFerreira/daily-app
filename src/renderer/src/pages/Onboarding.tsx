import { useEffect, useState, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { ArrowLeft, ArrowRight, Check, Plus, Upload } from 'lucide-react'
import { useApp } from '../lib/store'
import { cn, WEEKDAYS } from '../lib/utils'
import { Button, Field, Input, Segmented, Switch, TimeInput, WeekdayPicker } from '../components/ui'
import WeekGrid from '../components/WeekGrid'
import MeetingEditor from '../components/MeetingEditor'
import { blankMeeting, type MeetingDraft } from '../lib/meeting'
import { MEETING_CATEGORY } from '@shared/presets'
import type { Reminder } from '@shared/types'

const SUGGESTED: MeetingDraft[] = [
  blankMeeting({
    nome: 'Daily',
    dias: [1, 2, 3, 4, 5],
    inicio: '09:00',
    fim: '09:15',
    is_daily: 1,
    atividade: 'Daily'
  }),
  blankMeeting({ nome: 'Weekly', dias: [5], inicio: '16:00', fim: '16:45', atividade: 'Weekly' }),
  blankMeeting({
    nome: 'Planning',
    dias: [1],
    inicio: '10:00',
    fim: '11:00',
    atividade: 'Planning'
  }),
  blankMeeting({
    nome: 'Retrospective',
    dias: [5],
    inicio: '15:00',
    fim: '16:00',
    atividade: 'Retrospective',
    categoria: MEETING_CATEGORY
  })
]

const STEPS = ['Você', 'Horário', 'Reuniões', 'Lembretes']

export default function Onboarding(): ReactNode {
  const { settings, loadSettings, toast } = useApp()
  const [step, setStep] = useState(0)
  const [name, setName] = useState(settings.userName)
  const [squad, setSquad] = useState(settings.defaultSquad)
  const [dias, setDias] = useState([1, 2, 3, 4, 5])
  const [manha, setManha] = useState({ inicio: '08:00', fim: '12:00' })
  const [tarde, setTarde] = useState({ inicio: '13:00', fim: '17:00' })
  const [hasLunch, setHasLunch] = useState(true)
  const [meetings, setMeetings] = useState<(MeetingDraft & { on: boolean })[]>(
    SUGGESTED.map((m, i) => ({ ...m, on: i === 0 }))
  )
  const [editing, setEditing] = useState<{ m: MeetingDraft; index: number | null } | null>(null)
  const [reminders, setReminders] = useState<Reminder[]>([])

  useEffect(() => {
    window.api.listReminders().then(setReminders)
  }, [])

  const blocks = dias.flatMap((wd) =>
    hasLunch
      ? [
          { weekday: wd, ...manha },
          { weekday: wd, ...tarde }
        ]
      : [{ weekday: wd, inicio: manha.inicio, fim: tarde.fim }]
  )
  const activeMeetings = meetings.filter((m) => m.on)

  const finish = async (): Promise<void> => {
    await window.api.completeOnboarding({
      settings: { userName: name.trim(), defaultSquad: squad },
      blocks,
      meetings: activeMeetings.map(({ on: _on, ...m }) => m),
      reminders: reminders.map((r) => ({ id: r.id, ativo: !!r.ativo }))
    })
    await loadSettings()
    toast('Tudo pronto! Bom trabalho 🚀')
  }

  const importConfig = async (): Promise<void> => {
    try {
      if (await window.api.importSettings(false)) {
        await window.api.saveSettings({ userName: name.trim() || settings.userName })
        await loadSettings()
      }
    } catch {
      toast('Arquivo inválido', 'bad')
    }
  }

  return (
    <div className="flex h-full items-center justify-center overflow-y-auto bg-[radial-gradient(ellipse_at_top,var(--accent-soft),transparent_60%)] p-8">
      <div className="w-full max-w-4xl">
        <div className="mb-8 flex items-center justify-center gap-2">
          {STEPS.map((s, i) => (
            <div key={s} className="flex items-center gap-2">
              <div
                className={cn(
                  'flex h-8 w-8 items-center justify-center rounded-full text-sm font-semibold transition',
                  i < step
                    ? 'bg-ok text-white'
                    : i === step
                      ? 'bg-accent text-white'
                      : 'bg-surface-2 text-muted'
                )}
              >
                {i < step ? <Check size={16} /> : i + 1}
              </div>
              <span className={cn('text-sm', i === step ? 'text-fg' : 'text-muted')}>{s}</span>
              {i < STEPS.length - 1 && <div className="mx-2 h-px w-10 bg-line" />}
            </div>
          ))}
        </div>

        <div className="rounded-3xl border border-line bg-surface p-8 shadow-2xl">
          <AnimatePresence mode="wait">
            <motion.div
              key={step}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.2 }}
            >
              {step === 0 && (
                <div className="flex flex-col gap-6">
                  <div>
                    <div className="text-4xl">⚡</div>
                    <h1 className="mt-3 text-3xl font-bold">Oi! Eu sou o Daily Companion.</h1>
                    <p className="mt-2 text-muted">
                      Vou te acompanhar durante o dia: contar o tempo de cada issue, lembrar das
                      reuniões, montar o seu /status prontinho para copiar e cuidar de você com
                      lembretes de água, visão e alongamento. Tudo fica só no seu computador.
                    </p>
                  </div>
                  <Field label="Como você se chama? (aparece na prévia do status)">
                    <Input
                      autoFocus
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Seu nome"
                      className="h-12 text-base"
                    />
                  </Field>
                  <Field label="Sua squad">
                    <Segmented
                      options={settings.squads.map((s) => ({ value: s, label: s }))}
                      value={squad}
                      onChange={setSquad}
                    />
                  </Field>
                  <button
                    onClick={importConfig}
                    className="flex cursor-pointer items-center gap-2 self-start text-sm text-muted hover:text-fg"
                  >
                    <Upload size={14} /> Recebi um arquivo de configuração de um colega
                  </button>
                </div>
              )}

              {step === 1 && (
                <div className="flex flex-col gap-5">
                  <div>
                    <h2 className="text-2xl font-bold">Quando você trabalha?</h2>
                    <p className="text-muted">
                      Os lembretes seguem esse horário. Dá para ajustar dia a dia depois, na Agenda.
                    </p>
                  </div>
                  <div className="grid grid-cols-[1fr_1fr] gap-6">
                    <div className="flex flex-col gap-4">
                      <Field label="Dias">
                        <WeekdayPicker value={dias} onChange={setDias} />
                      </Field>
                      <div className="flex items-center justify-between rounded-xl bg-surface-2 p-3">
                        <span className="text-sm">Tenho pausa para almoço</span>
                        <Switch checked={hasLunch} onChange={setHasLunch} />
                      </div>
                      <div className="flex items-end gap-3">
                        <Field label={hasLunch ? 'Manhã' : 'Início'}>
                          <TimeInput
                            value={manha.inicio}
                            onChange={(v) => setManha({ ...manha, inicio: v })}
                          />
                        </Field>
                        {hasLunch && (
                          <Field label="até">
                            <TimeInput
                              value={manha.fim}
                              onChange={(v) => setManha({ ...manha, fim: v })}
                            />
                          </Field>
                        )}
                      </div>
                      <div className="flex items-end gap-3">
                        {hasLunch && (
                          <Field label="Tarde">
                            <TimeInput
                              value={tarde.inicio}
                              onChange={(v) => setTarde({ ...tarde, inicio: v })}
                            />
                          </Field>
                        )}
                        <Field label={hasLunch ? 'até' : 'Fim'}>
                          <TimeInput
                            value={tarde.fim}
                            onChange={(v) => setTarde({ ...tarde, fim: v })}
                          />
                        </Field>
                      </div>
                    </div>
                    <div className="max-h-80 overflow-y-auto rounded-xl">
                      <WeekGrid
                        blocks={blocks}
                        meetings={[]}
                        onCreate={() => undefined}
                        onBlockClick={() => undefined}
                        onMeetingClick={() => undefined}
                      />
                    </div>
                  </div>
                </div>
              )}

              {step === 2 && (
                <div className="flex flex-col gap-5">
                  <div>
                    <h2 className="text-2xl font-bold">Quais reuniões se repetem toda semana?</h2>
                    <p className="text-muted">
                      Quando começar, pergunto se você vai entrar; quando acabar, o status da
                      reunião já vem pronto.
                    </p>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    {meetings.map((m, i) => (
                      <div
                        key={i}
                        className={cn(
                          'flex items-center gap-3 rounded-2xl border p-4 transition',
                          m.on ? 'border-accent bg-accent-soft' : 'border-line bg-surface-2'
                        )}
                      >
                        <Switch
                          checked={m.on}
                          onChange={(v) =>
                            setMeetings(meetings.map((x, j) => (j === i ? { ...x, on: v } : x)))
                          }
                        />
                        <div className="flex-1">
                          <div className="font-medium">
                            {m.is_daily ? '🗣️ ' : ''}
                            {m.nome}
                          </div>
                          <div className="text-xs text-muted">
                            {m.dias.map((d) => WEEKDAYS[d]).join(', ')} · {m.inicio}–{m.fim}
                          </div>
                        </div>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => setEditing({ m, index: i })}
                        >
                          Editar
                        </Button>
                      </div>
                    ))}
                    <button
                      onClick={() => setEditing({ m: blankMeeting(), index: null })}
                      className="flex cursor-pointer items-center justify-center gap-2 rounded-2xl border border-dashed border-line p-4 text-sm text-muted hover:border-accent hover:text-fg"
                    >
                      <Plus size={16} /> Outra reunião
                    </button>
                  </div>
                </div>
              )}

              {step === 3 && (
                <div className="flex flex-col gap-5">
                  <div>
                    <h2 className="text-2xl font-bold">Quais lembretes de bem-estar você quer?</h2>
                    <p className="text-muted">
                      Aparecem num pop-up discreto no canto da tela, só no horário de trabalho.
                      Intervalos ajustáveis depois em Saúde.
                    </p>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    {reminders.map((r) => (
                      <label
                        key={r.id}
                        className={cn(
                          'flex cursor-pointer items-center gap-3 rounded-2xl border p-4 transition',
                          r.ativo ? 'border-accent bg-accent-soft' : 'border-line bg-surface-2'
                        )}
                      >
                        <span className="text-2xl">{r.emoji}</span>
                        <div className="flex-1">
                          <div className="text-sm font-medium">{r.titulo}</div>
                          <div className="text-xs text-muted">a cada {r.intervalo_min} min</div>
                        </div>
                        <Switch
                          checked={!!r.ativo}
                          onChange={(v) =>
                            setReminders(
                              reminders.map((x) => (x.id === r.id ? { ...x, ativo: v ? 1 : 0 } : x))
                            )
                          }
                        />
                      </label>
                    ))}
                  </div>
                </div>
              )}
            </motion.div>
          </AnimatePresence>

          <div className="mt-8 flex justify-between">
            <Button variant="ghost" onClick={() => setStep(step - 1)} disabled={step === 0}>
              <ArrowLeft size={16} /> Voltar
            </Button>
            {step < STEPS.length - 1 ? (
              <Button
                variant="primary"
                onClick={() => setStep(step + 1)}
                disabled={step === 0 && !name.trim()}
              >
                Continuar <ArrowRight size={16} />
              </Button>
            ) : (
              <Button variant="ok" onClick={finish}>
                <Check size={16} /> Começar
              </Button>
            )}
          </div>
        </div>
      </div>

      <MeetingEditor
        value={editing?.m ?? null}
        onClose={() => setEditing(null)}
        onSave={(m) => {
          if (editing?.index !== null && editing)
            setMeetings(meetings.map((x, j) => (j === editing.index ? { ...m, on: true } : x)))
          else setMeetings([...meetings, { ...m, on: true }])
          setEditing(null)
        }}
      />
    </div>
  )
}
