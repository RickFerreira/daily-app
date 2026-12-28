import { useState, type ReactNode } from 'react'
import { Link2 } from 'lucide-react'
import { useApp } from '../lib/store'
import { Button, ColorDots, DatePicker, Field, Input, Modal, Segmented, Switch } from './ui'
import { ISSUE_COLORS } from '@shared/presets'
import { issueNumber, issueProject, suggestModulo } from '@shared/status'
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
      title={issueEditor === 'new' ? 'Nova issue' : 'Editar issue'}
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
  const [moduloTouched, setModuloTouched] = useState(editing !== 'new')
  const [startNow, setStartNow] = useState(true)

  const set = <K extends keyof IssueInput>(k: K, v: IssueInput[K]): void =>
    setForm((f) => ({ ...f, [k]: v }))

  const onLink = (link: string): void => {
    setForm((f) => {
      let modulo = f.modulo
      if (!moduloTouched) {
        // mesmo projeto de uma issue já cadastrada → mesmo módulo; senão, pelo caminho do link
        const project = issueProject(link)
        const sibling = project
          ? issues.find((i) => issueProject(i.link) === project && i.modulo)
          : undefined
        modulo = sibling?.modulo || suggestModulo(link) || f.modulo
      }
      return { ...f, link, modulo }
    })
  }

  const save = async (): Promise<void> => {
    const saved = await window.api.saveIssue(form)
    if (issueEditor === 'new' && startNow) await window.api.startIssue(saved.id)
    toast(issueEditor === 'new' ? 'Issue adicionada' : 'Issue atualizada')
    openIssueEditor(null)
  }

  const num = issueNumber(form.link)
  const modulos = settings.modulos

  return (
    <div className="flex flex-col gap-4">
      <Field
        label="Link da issue"
        hint={
          num
            ? `Issue #${num} detectada`
            : 'Cole o link do GitLab. O número e o módulo são detectados.'
        }
      >
        <div className="relative">
          <Link2 size={16} className="absolute top-3 left-3 text-muted" />
          <Input
            autoFocus
            className="pl-9"
            value={form.link}
            onChange={(e) => onLink(e.target.value)}
            placeholder="https://labgit…/-/work_items/1402"
          />
        </div>
      </Field>

      <Field
        label="Apelido (opcional)"
        hint="Como você quer ver essa issue na lista. Ex.: Ajuste no relatório de Diretos"
      >
        <Input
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
            onChange={(e) => {
              setModuloTouched(true)
              set('modulo', e.target.value)
            }}
            placeholder="Ex.: AMS3, Diretos"
          />
          <datalist id="modulos">
            {modulos.map((m) => (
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
        <Field label="Estimativa (timeboxing)" hint="Aviso quando o tempo total passar disso">
          <div className="flex items-center gap-2">
            <Input
              type="number"
              min={0}
              step={30}
              className="w-24"
              value={form.estimate_min ? form.estimate_min / 60 : ''}
              onChange={(e) =>
                set('estimate_min', e.target.value ? Math.round(Number(e.target.value) * 60) : null)
              }
              placeholder="—"
            />
            <span className="text-sm text-muted">horas</span>
          </div>
        </Field>
      </div>

      <Field label="Cor">
        <ColorDots colors={ISSUE_COLORS} value={form.cor} onChange={(c) => set('cor', c)} />
      </Field>

      <div className="flex items-center justify-between rounded-xl border border-line bg-surface-2 p-3">
        <div>
          <div className="text-sm font-medium">Rodar em paralelo</div>
          <div className="text-xs text-muted">
            O cronômetro dessa issue não pausa quando você dá play em outra.
          </div>
        </div>
        <Switch checked={!!form.parallel} onChange={(v) => set('parallel', v ? 1 : 0)} />
      </div>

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
