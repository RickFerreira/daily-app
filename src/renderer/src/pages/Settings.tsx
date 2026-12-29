import { useState, type ReactNode } from 'react'
import { Database, Download, ExternalLink, FolderOpen, UserRound, Upload, X } from 'lucide-react'
import { useLive } from '../lib/hooks'
import { useApp } from '../lib/store'
import {
  Button,
  Card,
  Field,
  Input,
  SectionTitle,
  Segmented,
  Slider,
  Switch
} from '../components/ui'
import { CATEGORIAS, PERCENTUAIS, SQUADS } from '@shared/presets'
import type { Settings } from '@shared/types'

function ListEditor({
  value,
  onChange,
  placeholder,
  reset
}: {
  value: string[]
  onChange: (v: string[]) => void
  placeholder: string
  reset?: string[]
}): ReactNode {
  const [text, setText] = useState('')
  const add = (): void => {
    const t = text.trim()
    if (t && !value.includes(t)) onChange([...value, t])
    setText('')
  }
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-1.5">
        {value.map((v) => (
          <span
            key={v}
            className="flex items-center gap-1 rounded-lg bg-surface-2 py-1 pr-1 pl-2.5 text-sm"
          >
            {v}
            <button
              className="cursor-pointer rounded p-0.5 text-muted hover:text-bad"
              onClick={() => onChange(value.filter((x) => x !== v))}
            >
              <X size={12} />
            </button>
          </span>
        ))}
      </div>
      <div className="flex gap-2">
        <Input
          className="h-9"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && add()}
          placeholder={placeholder}
        />
        <Button size="sm" onClick={add}>
          Adicionar
        </Button>
        {reset && (
          <Button size="sm" variant="ghost" onClick={() => onChange(reset)}>
            Padrão
          </Button>
        )}
      </div>
    </div>
  )
}

function Row({
  title,
  desc,
  children
}: {
  title: string
  desc?: string
  children: ReactNode
}): ReactNode {
  return (
    <div className="flex items-center justify-between gap-6 border-b border-line py-3 last:border-0">
      <div>
        <div className="text-sm font-medium">{title}</div>
        {desc && <div className="text-xs text-muted">{desc}</div>}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  )
}

function NumberSlider({
  value,
  onChange,
  min,
  max,
  step,
  unit
}: {
  value: number
  onChange: (v: number) => void
  min: number
  max: number
  step: number
  unit: string
}): ReactNode {
  return (
    <div className="flex w-64 items-center gap-3">
      <Slider min={min} max={max} step={step} value={value} onChange={onChange} />
      <span className="w-16 text-right text-sm tabular">{value ? `${value} ${unit}` : 'off'}</span>
    </div>
  )
}

export default function SettingsPage(): ReactNode {
  const { settings, toast } = useApp()
  const save = async (patch: Partial<Settings>): Promise<void> => {
    useApp.setState({ settings: { ...settings, ...patch } })
    await window.api.saveSettings(patch)
  }

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-bold">Configurações</h1>

      <Card>
        <SectionTitle>Perfil</SectionTitle>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Seu nome (aparece na prévia do status)">
            <Input
              defaultValue={settings.userName}
              onBlur={(e) => save({ userName: e.target.value })}
            />
          </Field>
          <Field label="Squad padrão">
            <select
              value={settings.defaultSquad}
              onChange={(e) => save({ defaultSquad: e.target.value })}
              className="h-10 rounded-xl border border-line bg-surface-2 px-3 text-sm outline-none"
            >
              {settings.squads.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </Field>
          <Field label="Categoria padrão das issues" className="col-span-2">
            <Segmented
              options={settings.categorias.map((c) => ({ value: c, label: c }))}
              value={settings.defaultCategoria}
              onChange={(v) => save({ defaultCategoria: v })}
            />
          </Field>
        </div>
      </Card>

      <Card>
        <SectionTitle>Jornada e ponto</SectionTitle>
        <Row
          title="Jornada diária"
          desc="Quanto você trabalha por dia (ex.: 8h, 6h, 4h). Se entrar mais tarde ou voltar tarde do almoço, a saída prevista se ajusta."
        >
          <div className="flex flex-wrap justify-end gap-1.5">
            {[240, 360, 480].map((m) => (
              <button
                key={m}
                onClick={() => save({ jornadaMin: m })}
                className={`h-8 cursor-pointer rounded-lg border px-3 text-xs ${settings.jornadaMin === m ? 'border-accent bg-accent/15 text-accent' : 'border-line bg-surface-2 text-muted hover:text-fg'}`}
              >
                {m / 60}h
              </button>
            ))}
            <NumberSlider
              value={settings.jornadaMin / 60}
              onChange={(v) => save({ jornadaMin: Math.round(v * 60) })}
              min={1}
              max={12}
              step={0.5}
              unit="h"
            />
          </div>
        </Row>
        <Row
          title="Bater o ponto sozinho ao dar play"
          desc="Se você começar uma tarefa ou reunião sem ter batido a entrada, ela é registrada na hora."
        >
          <Switch checked={settings.autoPonto} onChange={(v) => save({ autoPonto: v })} />
        </Row>
        <p className="mt-2 text-xs text-muted">
          No começo de cada turno da agenda aparece um pop-up para bater a entrada; no fim, para
          bater a saída. Com o ponto batido, o aviso de fim do dia vem quando a jornada completa.
        </p>
      </Card>

      <Card>
        <SectionTitle>Comportamento</SectionTitle>
        <Row title="Tema">
          <Segmented
            options={[
              { value: 'dark', label: '🌙 Escuro' },
              { value: 'light', label: '☀️ Claro' }
            ]}
            value={settings.theme}
            onChange={(v) => save({ theme: v })}
          />
        </Row>
        <Row
          title="Abrir junto com o sistema"
          desc="Inicia minimizado na bandeja, pronto para o primeiro lembrete do dia."
        >
          <Switch checked={settings.launchAtLogin} onChange={(v) => save({ launchAtLogin: v })} />
        </Row>
        <Row title="Som nos pop-ups">
          <Switch checked={settings.popupSound} onChange={(v) => save({ popupSound: v })} />
        </Row>
        <Row
          title="Avisar ausência"
          desc="Se o cronômetro estiver rodando e você sumir por esse tempo, pergunto se quer descontar."
        >
          <NumberSlider
            value={settings.idleThresholdMin}
            onChange={(v) => save({ idleThresholdMin: v })}
            min={0}
            max={60}
            step={5}
            unit="min"
          />
        </Row>
        <Row
          title="Lembrar de dar play"
          desc="No expediente, sem cronômetro rodando por esse tempo."
        >
          <NumberSlider
            value={settings.forgotPlayMin}
            onChange={(v) => save({ forgotPlayMin: v })}
            min={0}
            max={60}
            step={5}
            unit="min"
          />
        </Row>
        <Row title="Resumo antes da daily" desc="Minutos antes da reunião marcada como daily.">
          <NumberSlider
            value={settings.dailyPrepMin}
            onChange={(v) => save({ dailyPrepMin: v })}
            min={0}
            max={30}
            step={1}
            unit="min"
          />
        </Row>
        <Row title="Meta de água">
          <NumberSlider
            value={settings.waterGoal}
            onChange={(v) => save({ waterGoal: v })}
            min={1}
            max={15}
            step={1}
            unit="copos"
          />
        </Row>
      </Card>

      <Card>
        <SectionTitle>Foco</SectionTitle>
        <Row title="Modo foco durante o pomodoro" desc="Segura os lembretes de saúde até a pausa.">
          <Switch
            checked={settings.focusDuringPomodoro}
            onChange={(v) => save({ focusDuringPomodoro: v })}
          />
        </Row>
        <Row title="Pomodoro: foco">
          <NumberSlider
            value={settings.pomodoro.work}
            onChange={(v) => save({ pomodoro: { ...settings.pomodoro, work: v } })}
            min={10}
            max={60}
            step={5}
            unit="min"
          />
        </Row>
        <Row title="Pomodoro: pausa curta">
          <NumberSlider
            value={settings.pomodoro.short}
            onChange={(v) => save({ pomodoro: { ...settings.pomodoro, short: v } })}
            min={3}
            max={15}
            step={1}
            unit="min"
          />
        </Row>
        <Row title="Pomodoro: pausa longa">
          <NumberSlider
            value={settings.pomodoro.long}
            onChange={(v) => save({ pomodoro: { ...settings.pomodoro, long: v } })}
            min={10}
            max={40}
            step={5}
            unit="min"
          />
        </Row>
      </Card>

      <Card>
        <SectionTitle>Atalhos globais</SectionTitle>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Abrir o app" hint="Formato do Electron. Ex.: CommandOrControl+Alt+D">
            <Input
              defaultValue={settings.hotkeys.show}
              onBlur={(e) => save({ hotkeys: { ...settings.hotkeys, show: e.target.value } })}
            />
          </Field>
          <Field label="Copiar o próximo campo do status">
            <Input
              defaultValue={settings.hotkeys.copyNext}
              onBlur={(e) => save({ hotkeys: { ...settings.hotkeys, copyNext: e.target.value } })}
            />
          </Field>
        </div>
      </Card>

      <Card>
        <SectionTitle>Opções do /status</SectionTitle>
        <div className="flex flex-col gap-5">
          <Field label="Squads">
            <ListEditor
              value={settings.squads}
              onChange={(v) => save({ squads: v })}
              placeholder="Nova squad"
              reset={SQUADS}
            />
          </Field>
          <Field label="Categorias">
            <ListEditor
              value={settings.categorias}
              onChange={(v) => save({ categorias: v })}
              placeholder="Nova categoria"
              reset={CATEGORIAS}
            />
          </Field>
          <Field label="Percentuais (do menor para o concluído)">
            <ListEditor
              value={settings.percentuais}
              onChange={(v) => save({ percentuais: v })}
              placeholder="Nova faixa"
              reset={PERCENTUAIS}
            />
          </Field>
          <Field label="Módulos conhecidos (sugestões)">
            <ListEditor
              value={settings.modulos}
              onChange={(v) => save({ modulos: v })}
              placeholder="Ex.: Diretos"
            />
          </Field>
        </div>
      </Card>

      <Card>
        <SectionTitle>Compartilhar e backup</SectionTitle>
        <p className="mb-4 text-sm text-muted">
          Exporte agenda, reuniões, lembretes e opções para um colega importar e já começar
          configurado. As issues e o histórico não vão junto.
        </p>
        <div className="flex flex-wrap gap-2">
          <Button
            onClick={async () =>
              (await window.api.exportSettings()) && toast('Configurações exportadas')
            }
          >
            <Download size={16} /> Exportar configurações
          </Button>
          <Button
            onClick={async () => {
              try {
                if (await window.api.importSettings(true))
                  toast('Configurações importadas (seu nome e squad foram mantidos)')
              } catch {
                toast('Arquivo inválido', 'bad')
              }
            }}
          >
            <Upload size={16} /> Importar configurações
          </Button>
          <Button onClick={async () => (await window.api.backupDb()) && toast('Backup salvo')}>
            <Database size={16} /> Backup completo do banco
          </Button>
        </div>
      </Card>
      <DataCard />
      <AboutCard />
    </div>
  )
}

function DataCard(): ReactNode {
  const [path] = useLive(() => window.api.dataPath(), '')
  const toast = useApp((s) => s.toast)
  return (
    <Card>
      <SectionTitle>Onde ficam seus dados</SectionTitle>
      <p className="mb-3 text-sm text-muted">
        Tudo fica num banco SQLite neste computador: tarefas, tempo, status, ponto, planejamento e
        configurações. Nada vai para a internet. Status não enviados continuam pendentes nos dias
        seguintes até você mandar.
      </p>
      <div className="flex items-center gap-2">
        <code className="min-w-0 flex-1 truncate rounded-lg bg-surface-2 px-3 py-2 text-xs">
          {path}
        </code>
        <Button
          size="sm"
          onClick={() => window.api.copy(path).then(() => toast('Caminho copiado'))}
        >
          <FolderOpen size={14} /> Copiar caminho
        </Button>
      </div>
    </Card>
  )
}

const REPO = 'https://github.com/RickFerreira/daily-app'

function AboutCard(): ReactNode {
  return (
    <Card className="relative overflow-hidden">
      <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-accent via-fuchsia-500 to-sky-500" />
      <SectionTitle>Sobre</SectionTitle>
      <div className="flex items-start gap-4">
        <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-accent text-2xl">
          ⚡
        </div>
        <div className="min-w-0 flex-1 text-sm">
          <div className="font-semibold">Daily Companion</div>
          <p className="mt-1 text-muted">
            Feito por <b className="text-fg">Richard Salviano</b> no estilo <i>vibecoding</i>,
            usando <b className="text-fg">SDD (Spec-Driven Development)</b>: cada mudança começa
            numa especificação no repositório (<code>specs/</code>) e o código vem depois. Ideias e
            sugestões são bem-vindas.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button
              size="sm"
              onClick={() => window.api.openExternal('https://github.com/RickFerreira')}
            >
              <UserRound size={14} /> github.com/RickFerreira
            </Button>
            <Button size="sm" onClick={() => window.api.openExternal(REPO)}>
              <ExternalLink size={14} /> Repositório
            </Button>
          </div>
        </div>
      </div>
    </Card>
  )
}
