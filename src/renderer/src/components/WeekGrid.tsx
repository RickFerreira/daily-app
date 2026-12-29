import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { Meeting, ScheduleBlock } from '@shared/types'
import { hmToMin, minToHm } from '@shared/time'
import { WEEKDAYS } from '../lib/utils'

const START = 6 * 60
const END = 22 * 60
const SLOT = 15
const PX_PER_MIN = 0.8
const ORDER = [0, 1, 2, 3, 4, 5, 6] // domingo → sábado

export type BlockLike = Omit<ScheduleBlock, 'id'>

/**
 * Grade semanal: arraste numa coluna para criar um período; clique num bloco para editar.
 * Expediente em roxo, reuniões em azul.
 */
export default function WeekGrid({
  blocks,
  meetings,
  onCreate,
  onBlockClick,
  onMeetingClick
}: {
  blocks: BlockLike[]
  meetings: Pick<Meeting, 'nome' | 'dias' | 'data' | 'inicio' | 'fim' | 'is_daily'>[]
  onCreate: (r: { weekday: number; inicio: string; fim: string }) => void
  onBlockClick: (index: number) => void
  onMeetingClick: (index: number) => void
}): ReactNode {
  const [drag, setDrag] = useState<{ weekday: number; a: number; b: number } | null>(null)
  const colRefs = useRef<Record<number, HTMLDivElement | null>>({})

  const minAt = (weekday: number, clientY: number): number => {
    const el = colRefs.current[weekday]
    if (!el) return START
    const y = clientY - el.getBoundingClientRect().top
    const m = START + Math.round(y / PX_PER_MIN / SLOT) * SLOT
    return Math.min(END, Math.max(START, m))
  }

  useEffect(() => {
    if (!drag) return
    const move = (e: MouseEvent): void =>
      setDrag((d) => (d ? { ...d, b: minAt(d.weekday, e.clientY) } : d))
    const up = (): void => {
      setDrag((d) => {
        if (d) {
          const lo = Math.min(d.a, d.b)
          const hi = Math.max(d.a, d.b)
          if (hi - lo >= SLOT)
            onCreate({ weekday: d.weekday, inicio: minToHm(lo), fim: minToHm(hi) })
        }
        return null
      })
    }
    window.addEventListener('mousemove', move)
    window.addEventListener('mouseup', up)
    return () => {
      window.removeEventListener('mousemove', move)
      window.removeEventListener('mouseup', up)
    }
  }, [drag !== null]) // eslint-disable-line react-hooks/exhaustive-deps

  const top = (hm: string): number => (hmToMin(hm) - START) * PX_PER_MIN
  const height = (a: string, b: string): number =>
    Math.max(16, (hmToMin(b) - hmToMin(a)) * PX_PER_MIN)
  const hours: number[] = []
  for (let h = START; h <= END; h += 60) hours.push(h)

  return (
    <div className="flex select-none">
      <div className="relative w-12 shrink-0" style={{ height: (END - START) * PX_PER_MIN + 28 }}>
        {hours.map((h) => (
          <div
            key={h}
            className="absolute right-2 -translate-y-1/2 text-[10px] tabular text-muted"
            style={{ top: 28 + (h - START) * PX_PER_MIN }}
          >
            {minToHm(h)}
          </div>
        ))}
      </div>
      <div className="grid flex-1 grid-cols-7 gap-1">
        {ORDER.map((wd) => (
          <div key={wd}>
            <div className="mb-1 h-6 text-center text-xs font-medium text-muted">
              {WEEKDAYS[wd]}
            </div>
            <div
              ref={(el) => {
                colRefs.current[wd] = el
              }}
              className="relative cursor-crosshair rounded-lg bg-surface-2"
              style={{ height: (END - START) * PX_PER_MIN }}
              onMouseDown={(e) => {
                if (e.button !== 0 || e.target !== e.currentTarget) return
                const m = minAt(wd, e.clientY)
                setDrag({ weekday: wd, a: m, b: m + SLOT * 4 })
              }}
            >
              {hours.map((h) => (
                <div
                  key={h}
                  className="pointer-events-none absolute inset-x-0 border-t border-line/60"
                  style={{ top: (h - START) * PX_PER_MIN }}
                />
              ))}
              {blocks.map((b, i) =>
                b.weekday === wd ? (
                  <button
                    key={`b${i}`}
                    onClick={() => onBlockClick(i)}
                    className="absolute inset-x-1 cursor-pointer overflow-hidden rounded-md border border-accent/40 bg-accent/25 p-1 text-left text-[10px] text-fg hover:bg-accent/35"
                    style={{ top: top(b.inicio), height: height(b.inicio, b.fim) }}
                  >
                    <div className="font-semibold">Expediente</div>
                    <div className="tabular text-muted">
                      {b.inicio}–{b.fim}
                    </div>
                  </button>
                ) : null
              )}
              {meetings.map((m, i) =>
                !m.data && m.dias.includes(wd) ? (
                  <button
                    key={`m${i}`}
                    onClick={() => onMeetingClick(i)}
                    className="absolute right-1 left-3 z-10 cursor-pointer overflow-hidden rounded-md border border-sky-400/50 bg-sky-500/80 px-1 text-left text-[10px] leading-tight font-medium text-white shadow hover:bg-sky-500"
                    style={{ top: top(m.inicio), height: height(m.inicio, m.fim) }}
                    title={`${m.nome} ${m.inicio}–${m.fim}`}
                  >
                    {m.is_daily ? '🗣️ ' : ''}
                    {m.nome}
                  </button>
                ) : null
              )}
              {drag?.weekday === wd && (
                <div
                  className="pointer-events-none absolute inset-x-1 rounded-md border-2 border-dashed border-accent bg-accent/20 p-1 text-[10px] tabular"
                  style={{
                    top: (Math.min(drag.a, drag.b) - START) * PX_PER_MIN,
                    height: Math.abs(drag.b - drag.a) * PX_PER_MIN
                  }}
                >
                  {minToHm(Math.min(drag.a, drag.b))}–{minToHm(Math.max(drag.a, drag.b))}
                </div>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
