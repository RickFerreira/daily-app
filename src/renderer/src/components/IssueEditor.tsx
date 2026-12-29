import { useState, type ReactNode } from 'react'
import { Link2 } from 'lucide-react'
import { useApp } from '../lib/store'
import { Button, ColorDots, DatePicker, Field, Input, Modal, Segmented } from './ui'
import { ISSUE_COLORS } from '@shared/presets'
import { issueNumber } from '@shared/status'
import { formatMinutes } from '@shared/time'
import type { Issue, IssueInput } from '@shared/types'

function blank(
  squad: string,
  categoria: string,
  percentual: string,
  usedColors: string[]
): IssueInput {
  return {
    link: '',
    titulo: '',
    modulo: '',
    squad,
    categoria,
    cor: ISSUE_COLORS.find((c) => !usedColors.includes(c)) ?? ISSUE_COLORS[0],
    due_date: null,
    percentual,
    archived: 0,
    parallel: 0,
    tipo: 'issue',
    estimate_min: null,
    next_step: ''
  }
}

/** Modal de criar/editar issue. */
export default function IssueEditor(): ReactNode {
  const { issueEditor, openIssueEditor } = useApp()
  return (
    <Modal
      open={issueEditor !== null}
      onClose={() => openIssueEditor(null)}
      title={issueEditor === 'new' ? 'Nova tarefa' : 'Editar tarefa'}
    >
      {issueEditor !== null && (
        <IssueForm key={issueEditor === 'new' ? 'new' : issueEditor.id} editing={issueEditor} />
      )}
    </Modal>
  )
}

function IssueForm({ editing }: { editing: Issue | 'new' }): ReactNode {
  const { openIssueEditor, settings, issues, toast } = useApp()
  const issueEditor = editing
  const [form, setForm] = useState<IssueInput>(() =>
    editing === 'new'
      ? blank(
          settings.defaultSquad,
          settings.defaultCategoria,
          settings.percentuais[0],
          issues.map((i) => i.cor)
        )
      : { ...editing }
  )
  const [startNow, setStartNow] = useState(true)

  const set = <K extends keyof IssueInput>(k: K, v: IssueInput[K]): void =>
    setForm((f) => ({ ...f, [k]: v }))

  const isIssue = form.tipo !== 'atividade'

  const save = async (): Promise<void> => {
    const saved = await window.api.saveIssue(form)
    if (issueEditor === 'new' && startNow)
      useApp
        .getState()
        .start({ kind: 'issue', id: saved.id, label: saved.titulo || `#${saved.numero}` })
    toast(issueEditor === 'new' ? 'Tarefa adicionada' : 'Tarefa atualizada')
    openIssueEditor(null)
  }

  const num = issueNumber(form.link)
  const modulos = settings.modulos

  return (
    <div className="flex flex-col gap-4">
      <Field label="Tipo">
        <Segmented
          options={[
            { value: 'issue', label: '🔗 Issue (com link)' },
            { value: 'atividade', label: '🧩 Atividade (sem link)' }
          ]}
          value={form.tipo}
          onChange={(v) => set('tipo', v as IssueInput['tipo'])}
        />
      </Field>

      {isIssue && (
        <Field
          label="Link da issue"
          hint={num ? `Issue #${num} detectada` : 'Cole o link do GitLab. O número é detectado.'}
        >
          <div className="relative">
            <Link2 size={16} className="absolute top-3 left-3 text-muted" />
            <Input
              autoFocus
              className="pl-9"
              value={form.link}
              onChange={(e) => set('link', e.target.value)}
              placeholder="https://labgit…/-/work_items/1402"
            />
          </div>
        </Field>
      )}

      <Field
        label={isIssue ? 'Apelido (opcional)' : 'Nome da atividade'}
        hint={
          isIssue
            ? 'Como você quer ver essa issue na lista. Ex.: Ajuste no relatório de Diretos'
            : 'Ex.: Code review, Estudo de Clojure, Suporte ao time. No status, o campo issue vai como "-".'
        }
      >
        <Input
          autoFocus={!isIssue}
          value={form.titulo}
          onChange={(e) => set('titulo', e.target.value)}
          placeholder={num ? `#${num}` : 'Nome curto'}
        />
      </Field>

      <div className="grid grid-cols-2 gap-4">
        <Field label="Módulo">
          <Input
            list="modulos"
            value={form.modulo}
            onChange={(e) => set('modulo', e.target.value)}
            placeholder="Ex.: AMS3, Diretos"
          />
          <datalist id="modulos">
            {[...new Set([...modulos, ...issues.map((i) => i.modulo).filter(Boolean)])].map((m) => (
              <option key={m} value={m} />
            ))}
          </datalist>
        </Field>
        <Field label="Squad">
          <select
            value={form.squad}
            onChange={(e) => set('squad', e.target.value)}
            className="h-10 rounded-xl border border-line bg-surface-2 px-3 text-sm outline-none focus:border-accent"
          >
            {settings.squads.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </Field>
      </div>

      <Field label="Categoria">
        <Segmented
          options={settings.categorias.map((c) => ({ value: c, label: c }))}
          value={form.categoria}
          onChange={(v) => set('categoria', v)}
        />
      </Field>

      <div className="grid grid-cols-2 gap-4">
        <Field label="Data de entrega (due date)">
          <DatePicker value={form.due_date} onChange={(d) => set('due_date', d)} />
        </Field>
      </div>

      <Field
        label="Tempo planejado (opcional)"
        hint={
          form.estimate_min
            ? `Quanto você quer dedicar no total: ${formatMinutes(form.estimate_min)}. O card mostra uma barra do que já foi e do que falta, e um aviso aparece quando chegar lá.`
            : 'Quanto tempo, no total, você quer dedicar a isso. Serve para acompanhar numa barra; não bloqueia nada.'
        }
      >
        <div className="flex flex-wrap items-center gap-2">
          {[30, 60, 120, 240, 480, 960].map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => set('estimate_min', form.estimate_min === m ? null : m)}
              className={`h-8 rounded-lg border px-3 text-xs transition ${form.estimate_min === m ? 'border-accent bg-accent/15 text-accent' : 'border-line bg-surface-2 text-muted hover:text-text'}`}
            >
              {formatMinutes(m)}
            </button>
          ))}
          <Input
            type="number"
            min={0}
            step={0.5}
            className="h-8 w-20"
            value={form.estimate_min ? form.estimate_min / 60 : ''}
            onChange={(e) =>
              set('estimate_min', e.target.value ? Math.round(Number(e.target.value) * 60) : null)
            }
            placeholder="—"
          />
          <span className="text-xs text-muted">horas</span>
        </div>
      </Field>

      <Field label="Cor">
        <ColorDots colors={ISSUE_COLORS} value={form.cor} onChange={(c) => set('cor', c)} />
      </Field>

      {issueEditor === 'new' && (
        <label className="flex cursor-pointer items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={startNow}
            onChange={(e) => setStartNow(e.target.checked)}
            className="h-4 w-4 accent-[var(--accent)]"
          />
          Já começar o cronômetro
        </label>
      )}

      <div className="flex justify-end gap-2 pt-2">
        <Button variant="ghost" onClick={() => openIssueEditor(null)}>
          Cancelar
        </Button>
        <Button variant="primary" disabled={!form.link && !form.titulo} onClick={save}>
          {issueEditor === 'new' ? 'Adicionar' : 'Salvar'}
        </Button>
      </div>
    </div>
  )
}
