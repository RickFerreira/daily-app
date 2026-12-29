import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { X } from 'lucide-react'
import type { PopupPayload } from '@shared/types'
import { beep, cn } from '../lib/utils'

/** Timer que só começa quando a pessoa clica. Ao terminar, toca o som de timer. */
function GuidedTimer({
  timer,
  onStart,
  onDone
}: {
  timer: NonNullable<PopupPayload['timer']>
  onStart: () => void
  onDone: () => void
}): ReactNode {
  const [endsAt, setEndsAt] = useState<number | null>(null)
  const [left, setLeft] = useState(timer.seconds)
  useEffect(() => {
    if (endsAt === null) return
    const id = setInterval(() => {
      const l = Math.max(0, Math.ceil((endsAt - Date.now()) / 1000))
      setLeft(l)
      if (l === 0) {
        clearInterval(id)
        beep('timer')
        onDone()
      }
    }, 250)
    return () => clearInterval(id)
  }, [endsAt, onDone])

  if (endsAt === null) {
    return (
      <button
        onClick={() => {
          setEndsAt(Date.now() + timer.seconds * 1000)
          onStart()
        }}
        className="mt-3 flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-accent/50 bg-accent/10 px-3 py-2.5 text-sm font-medium text-accent transition hover:bg-accent/20"
      >
        ▶ {timer.startLabel}
      </button>
    )
  }
  const pct = (left / timer.seconds) * 100
  const mm = Math.floor(left / 60)
  const ss = String(left % 60).padStart(2, '0')
  return (
    <div className="mt-3">
      <div className="flex items-center gap-3">
        <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-line">
          <div
            className="h-full rounded-full bg-accent transition-all duration-300 ease-linear"
            style={{ width: `${pct}%` }}
          />
        </div>
        <span className="w-12 text-right font-mono text-sm tabular">
          {left ? (mm ? `${mm}:${ss}` : `${left}s`) : '✓'}
        </span>
      </div>
      {left === 0 && <div className="mt-2 text-sm font-medium text-ok">{timer.doneText}</div>}
    </div>
  )
}

/** Conteúdo da janelinha de pop-up no canto da tela. */
export default function PopupApp(): ReactNode {
  const [p, setP] = useState<PopupPayload | null>(null)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    document.body.style.background = 'transparent'
    window.api
      .getSettings()
      .then((s) => document.documentElement.classList.toggle('light', s.theme === 'light'))
    const load = async (): Promise<void> => {
      const cur = await window.api.popupCurrent()
      setP(cur)
      if (cur && cur.sound !== 'none') {
        const s = await window.api.getSettings()
        if (s.popupSound) beep(cur.sound === 'timer' ? 'timer' : 'notify')
      }
    }
    load()
    return window.events.onPopupChanged(load)
  }, [])

  const [timerDone, setTimerDone] = useState<string | null>(null)
  const onTimerDone = useCallback(() => {
    const id = p?.id ?? null
    setTimerDone(id)
    // a pausa terminou: fecha sozinho depois de alguns segundos para liberar a fila
    if (id) setTimeout(() => window.api.popupAction(id, 'dismiss'), 8000)
  }, [p?.id])

  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    window.api.popupResize(el.offsetHeight)
    // acompanha mudanças de altura (fontes carregando, timer terminando)
    const ro = new ResizeObserver(() => window.api.popupResize(el.offsetHeight))
    ro.observe(el)
    return () => ro.disconnect()
  }, [p, timerDone])

  if (!p) return null
  const act = (key: string): void => {
    window.api.popupAction(p.id, key)
  }

  return (
    <div ref={ref} className="border-accent/40 overflow-hidden border bg-surface">
      <div className="h-1 bg-gradient-to-r from-accent via-fuchsia-500 to-sky-500" />
      <div className="p-4">
        <div className="flex items-start gap-3">
          <button
            onClick={() => act('open')}
            className="cursor-pointer text-3xl leading-none"
            title="Abrir o app"
          >
            {p.emoji}
          </button>
          <button
            onClick={() => act('open')}
            className="min-w-0 flex-1 cursor-pointer text-left"
            title="Abrir o app"
          >
            <div className="font-semibold">{p.title}</div>
            {p.body && <div className="mt-1 text-sm whitespace-pre-line text-muted">{p.body}</div>}
          </button>
          <button
            onClick={() => act('dismiss')}
            className="cursor-pointer rounded-md p-1 text-muted hover:bg-surface-2 hover:text-fg"
            title="Fechar"
          >
            <X size={16} />
          </button>
        </div>

        {p.timer && (
          <GuidedTimer
            key={p.id}
            timer={p.timer}
            onStart={() => window.api.popupHold(p.id)}
            onDone={onTimerDone}
          />
        )}

        {p.issues && p.issues.length > 0 && (
          <div className="mt-3 flex flex-col gap-1.5">
            {p.issues.map((i) => (
              <button
                key={i.id}
                onClick={() => act(`issue:${i.id}`)}
                className="flex cursor-pointer items-center gap-2 rounded-xl border border-line bg-surface-2 px-3 py-2 text-left text-sm transition hover:border-accent"
              >
                <span className="h-2.5 w-2.5 rounded-full" style={{ background: i.cor }} />
                <span className="flex-1 truncate">{i.label}</span>
                <span className="text-xs text-accent">▶ começar</span>
              </button>
            ))}
          </div>
        )}

        <div className="mt-4 flex flex-wrap justify-end gap-2">
          {p.actions.map((a) => (
            <button
              key={a.key}
              onClick={() => act(a.key)}
              className={cn(
                'cursor-pointer rounded-xl px-3 py-2 text-sm font-medium transition active:scale-95',
                a.variant === 'primary' && 'bg-accent text-white hover:brightness-110',
                a.variant === 'ghost' && 'text-muted hover:bg-surface-2 hover:text-fg',
                a.variant === 'danger' && 'bg-bad/15 text-bad',
                !a.variant && 'border border-line bg-surface-2 hover:bg-line'
              )}
            >
              {a.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
