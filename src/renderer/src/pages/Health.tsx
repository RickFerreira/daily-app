import { useEffect, useState, type ReactNode } from 'react'
import { motion } from 'motion/react'
import { Bell, Plus, Trash2, Wind } from 'lucide-react'
import { useApp } from '../lib/store'
import { useLive } from '../lib/hooks'
import {
  Button,
  Card,
  Field,
  IconButton,
  Input,
  Modal,
  SectionTitle,
  Segmented,
  Slider,
  Switch,
  TimeInput
} from '../components/ui'
import WaterWidget from '../components/WaterWidget'
import { STRETCHES } from '@shared/presets'
import type { Reminder } from '@shared/types'
import { formatMinutes } from '@shared/time'

function ReminderRow({ r }: { r: Reminder }): ReactNode {
  const [iv, setIv] = useState(r.intervalo_min)
  const save = (patch: Partial<Reminder>): Promise<void> =>
    window.api.saveReminder({ ...r, ...patch })
  return (
    <div className="flex items-center gap-4 rounded-xl bg-surface-2 px-4 py-3">
      <span className="text-2xl">{r.emoji}</span>
      <div className="min-w-0 flex-1">
        <div className="text-sm font-medium">{r.titulo}</div>
        <div className="truncate text-xs text-muted">{r.mensagem}</div>
      </div>
      {r.hora ? (
        <span className="text-sm tabular text-muted">todo dia às {r.hora}</span>
      ) : (
        <div className="flex w-56 items-center gap-3">
          <Slider min={5} max={180} step={5} value={iv} onChange={setIv} />
          <span className="w-28 text-right text-xs whitespace-nowrap tabular text-muted">
            a cada {formatMinutes(iv)}
          </span>
        </div>
      )}
      {iv !== r.intervalo_min && (
        <Button size="sm" variant="primary" onClick={() => save({ intervalo_min: iv })}>
          Salvar
        </Button>
      )}
      <IconButton label="Testar agora" onClick={() => window.api.testReminder(r.id)}>
        <Bell size={14} />
      </IconButton>
      {!!r.custom && (
        <IconButton
          label="Excluir"
          className="hover:text-bad"
          onClick={() => window.api.deleteReminder(r.id)}
        >
          <Trash2 size={14} />
        </IconButton>
      )}
      <Switch checked={!!r.ativo} onChange={(v) => save({ ativo: v ? 1 : 0 })} />
    </div>
  )
}

function Breathing(): ReactNode {
  const [on, setOn] = useState(false)
  const [phase, setPhase] = useState<'inspire' | 'segure' | 'solte'>('inspire')
  const [round, setRound] = useState(0)
  useEffect(() => {
    if (!on) return
    const seq: [typeof phase, number][] = [
      ['inspire', 4000],
      ['segure', 7000],
      ['solte', 8000]
    ]
    let i = 0
    let r = 0
    let t: NodeJS.Timeout
    const next = (): void => {
      const [p, ms] = seq[i]
      setPhase(p)
      t = setTimeout(() => {
        i = (i + 1) % 3
        if (i === 0) {
          r++
          setRound(r)
          if (r >= 4) return setOn(false)
        }
        next()
      }, ms)
    }
    setRound(0)
    next()
    return () => clearTimeout(t)
  }, [on])
  const scale = !on ? 0.6 : phase === 'inspire' ? 1 : phase === 'segure' ? 1 : 0.6
  const dur = phase === 'inspire' ? 4 : phase === 'solte' ? 8 : 0.3
  return (
    <Card className="flex flex-col items-center gap-4">
      <SectionTitle>
        <Wind size={14} className="mr-1 inline" /> Respiração 4-7-8
      </SectionTitle>
      <div className="flex h-44 w-44 items-center justify-center">
        <motion.div
          animate={{ scale }}
          transition={{ duration: dur, ease: 'easeInOut' }}
          className="flex h-44 w-44 items-center justify-center rounded-full bg-gradient-to-br from-sky-400/60 to-accent/60 text-lg font-semibold text-white"
        >
          {on ? phase : '—'}
        </motion.div>
      </div>
      <div className="text-xs text-muted">
        {on ? `rodada ${round + 1} de 4` : 'Acalma e ajuda a voltar ao foco'}
      </div>
      <Button variant={on ? 'ghost' : 'primary'} onClick={() => setOn(!on)}>
        {on ? 'Parar' : 'Começar'}
      </Button>
    </Card>
  )
}

function NewReminder({ open, onClose }: { open: boolean; onClose: () => void }): ReactNode {
  const [emoji, setEmoji] = useState('🔔')
  const [titulo, setTitulo] = useState('')
  const [mensagem, setMensagem] = useState('')
  const [kind, setKind] = useState<'intervalo' | 'hora'>('intervalo')
  const [intervalo, setIntervalo] = useState(60)
  const [hora, setHora] = useState('10:00')
  return (
    <Modal open={open} onClose={onClose} title="Novo lembrete">
      <div className="flex flex-col gap-4">
        <div className="grid grid-cols-[80px_1fr] gap-3">
          <Field label="Emoji">
            <Input
              value={emoji}
              onChange={(e) => setEmoji(e.target.value)}
              className="text-center text-xl"
            />
          </Field>
          <Field label="Título">
            <Input
              autoFocus
              value={titulo}
              onChange={(e) => setTitulo(e.target.value)}
              placeholder="Ex.: Conferir MRs para revisar"
            />
          </Field>
        </div>
        <Field label="Mensagem (opcional)">
          <Input value={mensagem} onChange={(e) => setMensagem(e.target.value)} />
        </Field>
        <Segmented
          options={[
            { value: 'intervalo', label: 'A cada X minutos' },
            { value: 'hora', label: 'Num horário fixo' }
          ]}
          value={kind}
          onChange={setKind}
        />
        {kind === 'intervalo' ? (
          <div className="flex items-center gap-3">
            <Slider min={5} max={240} step={5} value={intervalo} onChange={setIntervalo} />
            <span className="w-20 text-right text-sm tabular">{formatMinutes(intervalo)}</span>
          </div>
        ) : (
          <TimeInput value={hora} onChange={setHora} />
        )}
        <div className="flex justify-end">
          <Button
            variant="primary"
            disabled={!titulo.trim()}
            onClick={async () => {
              await window.api.saveReminder({
                tipo: 'custom',
                emoji: emoji || '🔔',
                titulo: titulo.trim(),
                mensagem,
                intervalo_min: intervalo,
                hora: kind === 'hora' ? hora : null,
                ativo: 1,
                custom: 1
              })
              setTitulo('')
              setMensagem('')
              onClose()
            }}
          >
            Criar
          </Button>
        </div>
      </div>
    </Modal>
  )
}

export default function Health(): ReactNode {
  const version = useApp((s) => s.version)
  const [reminders, reload] = useLive(() => window.api.listReminders(), [] as Reminder[])
  const [creating, setCreating] = useState(false)
  useEffect(reload, [version]) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold">Saúde e bem-estar</h1>
        <p className="text-sm text-muted">
          Os lembretes só aparecem no seu horário de trabalho, ficam quietos em reuniões e esperam o
          fim do ciclo no modo foco.
        </p>
      </div>
      <Card>
        <SectionTitle
          right={
            <Button size="sm" variant="ghost" onClick={() => setCreating(true)}>
              <Plus size={14} /> Lembrete personalizado
            </Button>
          }
        >
          Lembretes
        </SectionTitle>
        <div className="flex flex-col gap-2">
          {reminders.map((r) => (
            <ReminderRow key={`${r.id}-${r.intervalo_min}`} r={r} />
          ))}
        </div>
      </Card>

      <div className="grid grid-cols-[1fr_320px] gap-6">
        <Card>
          <SectionTitle>🤸 Alongamentos rápidos</SectionTitle>
          <div className="grid grid-cols-2 gap-3">
            {STRETCHES.map((s) => (
              <div key={s.area} className="rounded-xl bg-surface-2 p-4">
                <div className="mb-2 font-medium">
                  {s.emoji} {s.area}
                </div>
                <ol className="list-decimal space-y-1 pl-4 text-xs text-muted">
                  {s.passos.map((p) => (
                    <li key={p}>{p}</li>
                  ))}
                </ol>
              </div>
            ))}
          </div>
        </Card>
        <div className="flex flex-col gap-6">
          <Card>
            <WaterWidget big />
          </Card>
          <Breathing />
        </div>
      </div>
      <NewReminder open={creating} onClose={() => setCreating(false)} />
    </div>
  )
}
