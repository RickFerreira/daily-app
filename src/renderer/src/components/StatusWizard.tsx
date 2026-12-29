import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import {
  BookOpen,
  Briefcase,
  Check,
  ChevronLeft,
  ChevronRight,
  Clipboard,
  ClipboardCheck,
  Clock,
  MessagesSquare,
  Rocket,
  Save,
  Send,
  Shapes,
  Tag,
  TrendingUp,
  Users
} from 'lucide-react'
import { format, parseISO } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { useApp, type StatusTarget } from '../lib/store'
import { cn, useNow } from '../lib/utils'
import { Button, Field, Input, MiniCalendar, Modal, Slider, Stepper, Switch, Textarea } from './ui'
import type { StatusPrep } from '@shared/api'
import type { StatusInput } from '@shared/types'
import { statusCommand, statusFields, statusPreview } from '@shared/status'
import { dayKey, formatMinutes, minToHm, toBr } from '@shared/time'

const CATEGORY_ICONS: [RegExp, ReactNode][] = [
  [/desenvolvimento/i, <Rocket key="r" size={18} />],
  [/evolu/i, <TrendingUp key="t" size={18} />],
  [/estudo/i, <BookOpen key="b" size={18} />],
  [/administ/i, <Briefcase key="br" size={18} />],
  [/gest/i, <Users key="u" size={18} />],
  [/reuni/i, <MessagesSquare key="m" size={18} />],
  [/outro/i, <Shapes key="s" size={18} />]
]
const catIcon = (c: string): ReactNode =>
  CATEGORY_ICONS.find(([re]) => re.test(c))?.[1] ?? <Tag size={18} />

const PCT_VIS = [
  { pct: 20, color: '#ef4444' },
  { pct: 45, color: '#f97316' },
  { pct: 70, color: '#f59e0b' },
  { pct: 90, color: '#84cc16' },
  { pct: 100, color: '#22c55e' }
]

const STEPS = ['Progresso', 'Tempo', 'Atividades', 'Datas', 'Enviar']

/** Mensagem no estilo do bot, para conferir antes de mandar. */
function BotPreview({ form, userName }: { form: StatusInput; userName: string }): ReactNode {
  const lines = statusPreview(form, userName).split('\n')
  return (
    <div className="rounded-2xl border border-line bg-[#313338] p-4 text-[13px] leading-relaxed text-[#dbdee1]">
      <div className="mb-2 flex items-center gap-2">
        <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[#5865f2] text-base">
          🤖
        </div>
        <span className="font-semibold text-white">daily</span>
        <span className="rounded bg-[#5865f2] px-1 text-[10px] font-semibold text-white">APP</span>
        <span className="text-[11px] text-[#949ba4]">prévia</span>
      </div>
      {lines.map((l, i) => {
        const idx = l.indexOf(':')
        if (i === 0 || idx < 0)
          return (
            <div key={i} className="font-semibold text-white">
              {l}
            </div>
          )
        return (
          <div key={i} className="pl-3 break-words">
            <span className="font-semibold text-white">{l.slice(0, idx + 1)}</span>
            {l.slice(idx + 1)}
          </div>
        )
      })}
    </div>
  )
}

/** Abre o assistente quando há um alvo; remonta a cada novo alvo. */
export default function StatusWizard(): ReactNode {
  const statusTarget = useApp((s) => s.statusTarget)
  if (!statusTarget) return null
  return <Wizard key={JSON.stringify(statusTarget)} target={statusTarget} />
}

function Wizard({ target }: { target: StatusTarget }): ReactNode {
  const { openStatus, settings, toast, loadPending, issues } = useApp()
  const nowTs = useNow(15_000)
  const [prep, setPrep] = useState<StatusPrep | null>(null)
  const [form, setForm] = useState<StatusInput | null>(null)
  const [step, setStep] = useState(0)
  const [hasImpedimento, setHasImpedimento] = useState(false)
  const [copied, setCopied] = useState<Set<string>>(new Set())
  const [seq, setSeq] = useState(0)
  const [allCopied, setAllCopied] = useState(false)

  useEffect(() => {
    let alive = true
    window.api.prepareStatus(target).then((p) => {
      if (!alive) return
      setPrep(p)
      setForm(p.form)
      setHasImpedimento(!!p.form.impedimento && p.form.impedimento !== '-')
    })
    return () => {
      alive = false
    }
  }, [target])

  const set = <K extends keyof StatusInput>(k: K, v: StatusInput[K]): void =>
    setForm((f) => (f ? { ...f, [k]: v } : f))

  const fields = useMemo(() => (form ? statusFields(form) : []), [form])

  const copyField = useCallback(
    async (key: string) => {
      const f = fields.find((x) => x.key === key)
      if (!f) return
      await window.api.copy(f.value, f.label)
      setCopied((c) => new Set(c).add(key))
    },
    [fields]
  )

  const copyNext = useCallback(async () => {
    if (!fields.length) return
    const i = seq % fields.length
    await copyField(fields[i].key)
    setSeq(i + 1)
    toast(`Copiado: ${fields[i].label}`, 'info')
  }, [fields, seq, copyField, toast])

  // atalho global (Ctrl+Alt+C) copia o próximo campo mesmo com o Discord em foco
  useEffect(() => {
    if (step !== 4) return
    return window.events.on((ev) => {
      if (ev.type === 'hotkey-copy-next') copyNext()
    })
  }, [step, copyNext])

  if (!form || !prep) return null

  const close = (): void => openStatus(null)
  const pctIndex = Math.max(0, settings.percentuais.indexOf(form.percentual))
  const vis = PCT_VIS[Math.min(pctIndex, PCT_VIS.length - 1)]
  const isMeeting = !!form.meeting_id && !form.issue_id
  const isActivity = issues.find((i) => i.id === form.issue_id)?.tipo === 'atividade'
  const isPastDay = form.day !== dayKey(nowTs)
  const missingAtividades = !form.atividades.trim()

  const saveDraft = async (): Promise<void> => {
    await window.api.saveDraft({ ...form, impedimento: hasImpedimento ? form.impedimento : '' })
    toast('Guardado. Lembro você no fim do dia 👍')
    loadPending()
    close()
  }

  const markSent = async (): Promise<void> => {
    await window.api.markSent({ ...form, impedimento: hasImpedimento ? form.impedimento : '' })
    toast('Status registrado como enviado ✅')
    loadPending()
    close()
  }

  const setMinutes = (m: number): void => {
    setForm((f) => (f ? { ...f, minutos: m, ajuste_min: m - prep.computedMinutes } : f))
  }

  return (
    <Modal
      open
      onClose={close}
      wide
      title={
        <div className="flex items-center gap-3">
          <span className="h-3 w-3 rounded-full" style={{ background: prep.cor }} />
          <span>Status · {prep.title}</span>
          {prep.hasDraft && (
            <span className="rounded-full bg-warn/20 px-2 py-0.5 text-xs text-warn">
              rascunho guardado
            </span>
          )}
          {isPastDay && (
            <span className="rounded-full bg-sky-500/20 px-2 py-0.5 text-xs text-sky-400">
              dia {toBr(form.day)}
            </span>
          )}
        </div>
      }
    >
      {/* passos */}
      <div className="mb-5 flex items-center gap-1">
        {STEPS.map((s, i) => (
          <button
            key={s}
            onClick={() => setStep(i)}
            className={cn(
              'flex flex-1 cursor-pointer flex-col items-start gap-1.5 rounded-xl px-2 py-1 text-left transition hover:bg-surface-2',
              i === step ? 'text-fg' : 'text-muted'
            )}
          >
            <div
              className={cn(
                'h-1.5 w-full rounded-full transition',
                i <= step ? 'bg-accent' : 'bg-line'
              )}
            />
            <span className="text-xs font-medium">
              {i + 1}. {s}
            </span>
          </button>
        ))}
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)_300px] gap-6">
        <div className="min-h-[420px]">
          {/* cabeçalho fixo: squad / issue / módulo */}
          <div className="mb-5 grid grid-cols-[120px_1fr_140px] gap-2">
            <select
              value={form.squad}
              onChange={(e) => set('squad', e.target.value)}
              className="h-9 rounded-xl border border-line bg-surface-2 px-2 text-sm outline-none"
              title="Squad"
            >
              {settings.squads.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
            <Input
              className="h-9"
              value={form.issue_link}
              onChange={(e) => set('issue_link', e.target.value)}
              placeholder={isMeeting || isActivity ? 'Sem issue (vai "-")' : 'Link da issue'}
            />
            <Input
              className="h-9"
              value={form.modulo}
              onChange={(e) => set('modulo', e.target.value)}
              placeholder="Módulo"
            />
          </div>

          <AnimatePresence mode="wait">
            <motion.div
              key={step}
              initial={{ opacity: 0, x: 16 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -16 }}
              transition={{ duration: 0.15 }}
            >
              {step === 0 && (
                <div className="flex flex-col gap-6">
                  <div>
                    <div className="mb-3 flex items-end justify-between">
                      <span className="text-sm font-medium">Quanto já está concluído?</span>
                      <span className="text-2xl font-bold" style={{ color: vis.color }}>
                        {form.percentual}
                      </span>
                    </div>
                    <Slider
                      min={0}
                      max={settings.percentuais.length - 1}
                      value={pctIndex}
                      onChange={(i) => set('percentual', settings.percentuais[i])}
                      color={vis.color}
                    />
                    <div className="mt-2 flex justify-between text-[11px] text-muted">
                      {settings.percentuais.map((p, i) => (
                        <button
                          key={p}
                          className="cursor-pointer hover:text-fg"
                          onClick={() => set('percentual', settings.percentuais[i])}
                        >
                          {p.replace('Menor que ', '<')}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <div className="mb-3 text-sm font-medium">Categoria</div>
                    <div className="grid grid-cols-2 gap-2">
                      {settings.categorias.map((c) => (
                        <button
                          key={c}
                          onClick={() => set('categoria', c)}
                          className={cn(
                            'flex cursor-pointer items-center gap-3 rounded-xl border p-3 text-left text-sm transition',
                            form.categoria === c
                              ? 'border-accent bg-accent-soft'
                              : 'border-line bg-surface-2 hover:border-muted'
                          )}
                        >
                          <span className={form.categoria === c ? 'text-accent' : 'text-muted'}>
                            {catIcon(c)}
                          </span>
                          <span className="flex-1">{c}</span>
                          {form.categoria === c && <Check size={16} className="text-accent" />}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {step === 1 && (
                <div className="flex flex-col gap-5">
                  <div className="flex items-center gap-4 rounded-2xl border border-line bg-surface-2 p-5">
                    <Clock className="text-accent" size={36} />
                    <div className="flex-1">
                      <div className="text-sm text-muted">
                        Minutos dedicados {isPastDay ? `em ${toBr(form.day)}` : 'hoje'}
                      </div>
                      <div className="text-4xl font-bold tabular">{form.minutos}</div>
                      <div className="text-xs text-muted">
                        {formatMinutes(prep.computedMinutes)} cronometrados
                        {form.minutos !== prep.computedMinutes && (
                          <span className="text-warn">
                            {' '}
                            · ajuste {form.minutos - prep.computedMinutes > 0 ? '+' : ''}
                            {form.minutos - prep.computedMinutes} min
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                  <Stepper
                    value={form.minutos}
                    onChange={setMinutes}
                    steps={[5, 15]}
                    suffix="min"
                  />
                  {prep.sessions.length > 0 && (
                    <div>
                      <div className="mb-2 text-xs font-medium text-muted">
                        De onde vem esse tempo (sessões ainda não reportadas)
                      </div>
                      <div className="flex flex-col gap-1">
                        {prep.sessions.map((s) => {
                          const st = new Date(s.started_at)
                          const en = s.ended_at ? new Date(s.ended_at) : null
                          const mins = Math.round(((s.ended_at ?? nowTs) - s.started_at) / 60000)
                          return (
                            <div
                              key={s.id}
                              className="flex items-center gap-3 rounded-lg bg-surface-2 px-3 py-2 text-sm"
                            >
                              <span className="font-mono tabular text-muted">
                                {minToHm(st.getHours() * 60 + st.getMinutes())} –{' '}
                                {en ? minToHm(en.getHours() * 60 + en.getMinutes()) : 'agora'}
                              </span>
                              <span className="ml-auto tabular">{formatMinutes(mins)}</span>
                            </div>
                          )
                        })}
                      </div>
                    </div>
                  )}
                  {prep.hasDraft && (
                    <div className="rounded-xl bg-warn/10 p-3 text-xs text-warn">
                      Havia um rascunho guardado: os minutos foram recalculados com tudo o que ainda
                      não foi enviado hoje.
                    </div>
                  )}
                </div>
              )}

              {step === 2 && (
                <div className="flex flex-col gap-4">
                  <Field
                    label="O que você fez?"
                    hint="Comece pela ação: Fiz…, Ajustei…, Corrigi…, Implementei…"
                  >
                    <Textarea
                      autoFocus
                      value={form.atividades}
                      onChange={(e) => set('atividades', e.target.value)}
                      placeholder="Ex.: Finalizei as mudanças no cálculo, falta realizar os testes e abrir um novo MR"
                      className="min-h-36"
                    />
                  </Field>
                  {prep.recent.length > 0 && (
                    <div>
                      <div className="mb-2 text-xs font-medium text-muted">
                        Últimos status dessa issue
                      </div>
                      <div className="flex max-h-32 flex-col gap-1 overflow-y-auto">
                        {prep.recent.map((r) => (
                          <div key={r.id} className="rounded-lg bg-surface-2 px-3 py-2 text-xs">
                            <span className="text-muted">{toBr(r.day)} · </span>
                            {r.atividades}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                  <div className="rounded-xl border border-line bg-surface-2 p-3">
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="text-sm font-medium">Teve impedimento?</div>
                        <div className="text-xs text-muted">Se não, vai “-”.</div>
                      </div>
                      <Switch checked={hasImpedimento} onChange={setHasImpedimento} />
                    </div>
                    {hasImpedimento && (
                      <Input
                        className="mt-3"
                        value={form.impedimento}
                        onChange={(e) => set('impedimento', e.target.value)}
                        placeholder="Ex.: Aguardando acesso ao banco de homologação"
                      />
                    )}
                  </div>
                </div>
              )}

              {step === 3 && (
                <div className="grid grid-cols-2 gap-6">
                  <div>
                    <div className="mb-1 text-sm font-medium">Data prevista de entrega</div>
                    <div className="mb-3 text-xs text-muted">
                      {form.due_date
                        ? format(parseISO(form.due_date), "EEEE, dd 'de' MMMM", { locale: ptBR })
                        : 'Sem data (vai “null”)'}
                    </div>
                    <MiniCalendar
                      value={form.due_date || null}
                      onChange={(d) => set('due_date', d ?? '')}
                    />
                  </div>
                  <div>
                    <div className="mb-1 text-sm font-medium">Data da daily</div>
                    <div className="mb-3 text-xs text-muted">
                      {form.data_daily
                        ? `Status referente a ${toBr(form.data_daily)}`
                        : 'Hoje (o bot preenche sozinho)'}
                    </div>
                    <MiniCalendar
                      value={form.data_daily || null}
                      onChange={(d) => set('data_daily', d && d !== dayKey(nowTs) ? d : '')}
                    />
                  </div>
                </div>
              )}

              {step === 4 && (
                <div className="flex flex-col gap-4">
                  {missingAtividades && (
                    <div className="rounded-xl bg-warn/10 p-3 text-sm text-warn">
                      Falta descrever as atividades.{' '}
                      <button className="cursor-pointer underline" onClick={() => setStep(2)}>
                        Escrever agora
                      </button>
                    </div>
                  )}
                  <button
                    onClick={() =>
                      window.api.copy(statusCommand(form), 'comando /status').then(() => {
                        setAllCopied(true)
                        toast('Comando /status copiado: cole no Discord e envie')
                      })
                    }
                    className={cn(
                      'flex cursor-pointer items-center gap-4 rounded-2xl border-2 p-4 text-left transition active:scale-[0.99]',
                      allCopied
                        ? 'border-ok/60 bg-ok/10'
                        : 'border-accent bg-accent-soft hover:brightness-110'
                    )}
                  >
                    <div
                      className={cn(
                        'flex h-12 w-12 shrink-0 items-center justify-center rounded-xl text-white',
                        allCopied ? 'bg-ok' : 'bg-accent'
                      )}
                    >
                      {allCopied ? <ClipboardCheck size={22} /> : <Clipboard size={22} />}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="font-semibold">
                        {allCopied ? 'Copiado! Cole no Discord' : 'Copiar comando /status completo'}
                      </div>
                      <div className="text-xs text-muted">
                        Cole na caixa de mensagem do Discord: o bot preenche todos os campos e é só
                        apertar Enter.
                      </div>
                    </div>
                  </button>
                  <div className="flex items-center justify-between pt-2">
                    <div>
                      <div className="text-sm font-medium">Ou copie campo a campo</div>
                      <div className="text-xs text-muted">
                        Clique num campo, ou use{' '}
                        <kbd className="rounded bg-surface-2 px-1">
                          {settings.hotkeys.copyNext.replace('CommandOrControl', 'Ctrl')}
                        </kbd>{' '}
                        para copiar o próximo mesmo com o Discord aberto.
                      </div>
                    </div>
                    <Button
                      className="shrink-0 whitespace-nowrap"
                      variant="secondary"
                      onClick={copyNext}
                    >
                      <Clipboard size={16} />
                      Próximo: {fields[seq % fields.length]?.label}
                    </Button>
                  </div>
                  <div className="flex flex-col gap-1.5">
                    {fields.map((f, i) => {
                      const done = copied.has(f.key)
                      const isNext = i === seq % fields.length
                      return (
                        <button
                          key={f.key}
                          onClick={() => {
                            copyField(f.key)
                            setSeq(i + 1)
                          }}
                          className={cn(
                            'group flex cursor-pointer items-start gap-3 rounded-xl border px-3 py-2 text-left text-sm transition',
                            isNext
                              ? 'border-accent bg-accent-soft'
                              : 'border-line bg-surface-2 hover:border-muted'
                          )}
                        >
                          <span className="w-36 shrink-0 font-mono text-xs text-muted">
                            {f.label}
                          </span>
                          <span className="min-w-0 flex-1 break-words">
                            {f.value || <span className="text-muted">(vazio)</span>}
                          </span>
                          {done ? (
                            <ClipboardCheck size={16} className="shrink-0 text-ok" />
                          ) : (
                            <Clipboard
                              size={16}
                              className="shrink-0 text-muted opacity-0 group-hover:opacity-100"
                            />
                          )}
                        </button>
                      )
                    })}
                  </div>
                </div>
              )}
            </motion.div>
          </AnimatePresence>
        </div>

        <div className="flex flex-col gap-3">
          <BotPreview
            form={{ ...form, impedimento: hasImpedimento ? form.impedimento : '' }}
            userName={settings.userName}
          />
        </div>
      </div>

      <div className="mt-6 flex items-center justify-between border-t border-line pt-4">
        <Button variant="ghost" onClick={() => (step ? setStep(step - 1) : close())}>
          <ChevronLeft size={16} />
          {step ? 'Voltar' : 'Cancelar'}
        </Button>
        <div className="flex gap-2">
          <Button variant="secondary" onClick={saveDraft}>
            <Save size={16} />
            Guardar para o fim do dia
          </Button>
          {step < 3 && (
            <Button variant="primary" onClick={() => setStep(step + 1)}>
              Próximo
              <ChevronRight size={16} />
            </Button>
          )}
          {step === 3 && (
            <Button variant="primary" onClick={() => setStep(4)}>
              <Send size={16} />
              Enviar agora
            </Button>
          )}
          {step === 4 && (
            <Button variant="ok" disabled={missingAtividades} onClick={markSent}>
              <Check size={16} />
              Marquei como enviado
            </Button>
          )}
        </div>
      </div>
    </Modal>
  )
}
