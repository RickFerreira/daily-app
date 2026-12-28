import { useState, type ReactNode } from 'react'
import { Trash2 } from 'lucide-react'
import { useApp } from '../lib/store'
import {
  Button,
  DatePicker,
  Field,
  Input,
  Modal,
  Segmented,
  Switch,
  TimeInput,
  WeekdayPicker
} from './ui'
import { type MeetingDraft } from '../lib/meeting'

type Props = {
  value: MeetingDraft | null
  onClose: () => void
  onSave: (m: MeetingDraft) => void
  onDelete?: (id: number) => void
}

export default function MeetingEditor(props: Props): ReactNode {
  const { value, onClose } = props
  return (
    <Modal open={!!value} onClose={onClose} title={value?.id ? 'Editar reunião' : 'Nova reunião'}>
      {value && <MeetingForm key={JSON.stringify(value)} {...props} value={value} />}
    </Modal>
  )
}

function MeetingForm({
  value,
  onClose,
  onSave,
  onDelete
}: Props & { value: MeetingDraft }): ReactNode {
  const categorias = useApp((s) => s.settings.categorias)
  const [m, setM] = useState<MeetingDraft>(value)
  const [kind, setKind] = useState<'recorrente' | 'avulsa'>(value.data ? 'avulsa' : 'recorrente')
  const set = <K extends keyof MeetingDraft>(k: K, v: MeetingDraft[K]): void =>
    setM((x) => ({ ...x, [k]: v }))
  const valid =
    m.nome.trim() && m.fim > m.inicio && (kind === 'avulsa' ? !!m.data : m.dias.length > 0)

  return (
    <div className="flex flex-col gap-4">
      <Field label="Nome">
        <Input
          autoFocus
          value={m.nome}
          onChange={(e) => set('nome', e.target.value)}
          placeholder="Daily, Weekly, Planning…"
        />
      </Field>
      <Segmented
        options={[
          { value: 'recorrente', label: 'Toda semana' },
          { value: 'avulsa', label: 'Uma data' }
        ]}
        value={kind}
        onChange={(k) => {
          setKind(k)
          set('data', k === 'avulsa' ? (m.data ?? null) : null)
        }}
      />
      {kind === 'recorrente' ? (
        <Field label="Dias">
          <WeekdayPicker value={m.dias} onChange={(d) => set('dias', d)} />
        </Field>
      ) : (
        <Field label="Data">
          <DatePicker value={m.data} onChange={(d) => set('data', d)} />
        </Field>
      )}
      <div className="flex gap-4">
        <Field label="Início">
          <TimeInput value={m.inicio} onChange={(v) => set('inicio', v)} />
        </Field>
        <Field label="Fim">
          <TimeInput value={m.fim} onChange={(v) => set('fim', v)} />
        </Field>
      </div>
      <Field label="Categoria no status">
        <Segmented
          options={categorias.map((c) => ({ value: c, label: c }))}
          value={m.categoria}
          onChange={(v) => set('categoria', v)}
        />
      </Field>
      <Field label="Texto das atividades" hint="Normalmente só o nome da reunião. Ex.: Weekly">
        <Input
          value={m.atividade}
          onChange={(e) => set('atividade', e.target.value)}
          placeholder={m.nome || 'Weekly'}
        />
      </Field>
      <div className="flex items-center justify-between rounded-xl border border-line bg-surface-2 p-3">
        <div>
          <div className="text-sm font-medium">É a daily?</div>
          <div className="text-xs text-muted">
            Alguns minutos antes, mostro um resumo para você falar na reunião.
          </div>
        </div>
        <Switch checked={!!m.is_daily} onChange={(v) => set('is_daily', v ? 1 : 0)} />
      </div>
      <div className="flex items-center justify-between rounded-xl border border-line bg-surface-2 p-3">
        <div className="text-sm font-medium">Lembretes ativos</div>
        <Switch checked={!!m.ativa} onChange={(v) => set('ativa', v ? 1 : 0)} />
      </div>
      <div className="flex items-center justify-between pt-2">
        {value?.id && onDelete ? (
          <Button variant="danger" onClick={() => onDelete(value.id!)}>
            <Trash2 size={14} /> Excluir
          </Button>
        ) : (
          <span />
        )}
        <div className="flex gap-2">
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button
            variant="primary"
            disabled={!valid}
            onClick={() =>
              onSave({
                ...m,
                atividade: m.atividade.trim() || m.nome.trim(),
                data: kind === 'avulsa' ? m.data : null
              })
            }
          >
            Salvar
          </Button>
        </div>
      </div>
    </div>
  )
}
