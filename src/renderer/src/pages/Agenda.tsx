import { useState, type ReactNode } from 'react'
import { Briefcase, CalendarPlus, MessagesSquare, Plus, Trash2, Wand2 } from 'lucide-react'
import { useApp } from '../lib/store'
import { useAgenda } from '../lib/hooks'
import {
  Button,
  Card,
  Field,
  Modal,
  SectionTitle,
  TimeInput,
  WeekdayPicker
} from '../components/ui'
import WeekGrid, { type BlockLike } from '../components/WeekGrid'
import MeetingEditor from '../components/MeetingEditor'
import { blankMeeting, type MeetingDraft } from '../lib/meeting'
import { WEEKDAYS_LONG } from '../lib/utils'
import { toBr } from '@shared/time'

/** Editor de um bloco de expediente: horário e a quais dias se aplica. */
export function BlockEditor({
  value,
  onClose,
  onSave,
  onDelete
}: {
  value: { block: BlockLike; index: number | null } | null
  onClose: () => void
  onSave: (b: { inicio: string; fim: string; dias: number[] }, index: number | null) => void
  onDelete?: (index: number) => void
}): ReactNode {
  const [inicio, setInicio] = useState('08:00')
  const [fim, setFim] = useState('12:00')
  const [dias, setDias] = useState<number[]>([])
  const [loadedFor, setLoadedFor] = useState<unknown>(null)
  if (value && loadedFor !== value) {
    setLoadedFor(value)
    setInicio(value.block.inicio)
    setFim(value.block.fim)
    setDias([value.block.weekday])
  }
  return (
    <Modal
      open={!!value}
      onClose={onClose}
      title={
        value?.index !== null
          ? `Expediente de ${WEEKDAYS_LONG[value?.block.weekday ?? 1]}`
          : 'Novo período de trabalho'
      }
    >
      <div className="flex flex-col gap-4">
        <div className="flex gap-4">
          <Field label="Início">
            <TimeInput value={inicio} onChange={setInicio} />
          </Field>
          <Field label="Fim">
            <TimeInput value={fim} onChange={setFim} />
          </Field>
        </div>
        {value?.index === null && (
          <Field label="Repetir nos dias">
            <WeekdayPicker value={dias} onChange={setDias} />
          </Field>
        )}
        <div className="flex items-center justify-between pt-2">
          {value?.index !== null && value && onDelete ? (
            <Button variant="danger" onClick={() => onDelete(value.index!)}>
              <Trash2 size={14} /> Remover
            </Button>
          ) : (
            <span />
          )}
          <Button
            variant="primary"
            disabled={fim <= inicio || !dias.length}
            onClick={() => onSave({ inicio, fim, dias }, value?.index ?? null)}
          >
            Salvar
          </Button>
        </div>
      </div>
    </Modal>
  )
}

export default function Agenda(): ReactNode {
  const { blocks, meetings, reload } = useAgenda()
  const toast = useApp((s) => s.toast)
  const [choice, setChoice] = useState<{ weekday: number; inicio: string; fim: string } | null>(
    null
  )
  const [blockEdit, setBlockEdit] = useState<{ block: BlockLike; index: number | null } | null>(
    null
  )
  const [meetingEdit, setMeetingEdit] = useState<MeetingDraft | null>(null)

  const recurring = meetings.filter((m) => !m.data)
  const oneOff = meetings.filter((m) => m.data)

  const saveBlocks = async (next: BlockLike[]): Promise<void> => {
    await window.api.replaceBlocks(next)
    reload()
  }

  const fillDefault = (): Promise<void> =>
    saveBlocks(
      [1, 2, 3, 4, 5].flatMap((wd) => [
        { weekday: wd, inicio: '08:00', fim: '12:00' },
        { weekday: wd, inicio: '13:00', fim: '17:00' }
      ])
    )

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Agenda da semana</h1>
          <p className="text-sm text-muted">
            Arraste numa coluna para criar um período. Os lembretes seguem essa agenda.
          </p>
        </div>
        <div className="flex gap-2">
          {blocks.length === 0 && (
            <Button onClick={fillDefault}>
              <Wand2 size={16} /> Seg–sex 08–12 e 13–17
            </Button>
          )}
          <Button variant="primary" onClick={() => setMeetingEdit(blankMeeting())}>
            <CalendarPlus size={16} /> Nova reunião
          </Button>
        </div>
      </div>

      <Card>
        <WeekGrid
          blocks={blocks}
          meetings={recurring}
          onCreate={setChoice}
          onBlockClick={(i) => setBlockEdit({ block: blocks[i], index: i })}
          onMeetingClick={(i) => setMeetingEdit(recurring[i])}
        />
      </Card>

      <Card>
        <SectionTitle
          right={
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setMeetingEdit(blankMeeting({ dias: [], data: null }))}
            >
              <Plus size={14} /> Adicionar
            </Button>
          }
        >
          Reuniões em datas específicas
        </SectionTitle>
        {oneOff.length ? (
          <div className="flex flex-col gap-2">
            {oneOff.map((m) => (
              <button
                key={m.id}
                onClick={() => setMeetingEdit(m)}
                className="flex cursor-pointer items-center gap-3 rounded-xl bg-surface-2 px-3 py-2 text-left text-sm hover:bg-line"
              >
                <span className="w-24 tabular text-muted">{toBr(m.data)}</span>
                <span className="w-28 font-mono text-xs tabular text-muted">
                  {m.inicio}–{m.fim}
                </span>
                <span className="flex-1">{m.nome}</span>
              </button>
            ))}
          </div>
        ) : (
          <div className="text-sm text-muted">
            Nenhuma. Use para planning, review ou reuniões que não se repetem.
          </div>
        )}
      </Card>

      <Modal
        open={!!choice}
        onClose={() => setChoice(null)}
        title={choice ? `${WEEKDAYS_LONG[choice.weekday]}, ${choice.inicio}–${choice.fim}` : ''}
      >
        <div className="grid grid-cols-2 gap-3">
          <button
            className="flex cursor-pointer flex-col items-center gap-2 rounded-2xl border border-line bg-surface-2 p-5 hover:border-accent"
            onClick={() => {
              setBlockEdit({ block: choice!, index: null })
              setChoice(null)
            }}
          >
            <Briefcase className="text-accent" />
            <span className="font-medium">Expediente</span>
            <span className="text-center text-xs text-muted">Horário em que você trabalha</span>
          </button>
          <button
            className="flex cursor-pointer flex-col items-center gap-2 rounded-2xl border border-line bg-surface-2 p-5 hover:border-sky-400"
            onClick={() => {
              setMeetingEdit(
                blankMeeting({ dias: [choice!.weekday], inicio: choice!.inicio, fim: choice!.fim })
              )
              setChoice(null)
            }}
          >
            <MessagesSquare className="text-sky-400" />
            <span className="font-medium">Reunião</span>
            <span className="text-center text-xs text-muted">Daily, weekly, planning…</span>
          </button>
        </div>
      </Modal>

      <BlockEditor
        value={blockEdit}
        onClose={() => setBlockEdit(null)}
        onSave={async ({ inicio, fim, dias }, index) => {
          const next = [...blocks.map(({ weekday, inicio, fim }) => ({ weekday, inicio, fim }))]
          if (index !== null) next[index] = { ...next[index], inicio, fim }
          else dias.forEach((wd) => next.push({ weekday: wd, inicio, fim }))
          await saveBlocks(next)
          setBlockEdit(null)
          toast('Agenda atualizada')
        }}
        onDelete={async (index) => {
          await saveBlocks(blocks.filter((_, i) => i !== index))
          setBlockEdit(null)
        }}
      />

      <MeetingEditor
        value={meetingEdit}
        onClose={() => setMeetingEdit(null)}
        onSave={async (m) => {
          await window.api.saveMeeting(m)
          setMeetingEdit(null)
          reload()
          toast('Reunião salva')
        }}
        onDelete={async (id) => {
          await window.api.deleteMeeting(id)
          setMeetingEdit(null)
          reload()
        }}
      />
    </div>
  )
}
