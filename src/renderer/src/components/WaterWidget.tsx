import type { ReactNode } from 'react'
import { Minus, Plus } from 'lucide-react'
import { useApp } from '../lib/store'
import { cn } from '../lib/utils'

/** Copos de água do dia em relação à meta. */
export default function WaterWidget({ big }: { big?: boolean }): ReactNode {
  const water = useApp((s) => s.water)
  const goal = useApp((s) => s.settings.waterGoal)
  const cups = Array.from({ length: Math.max(goal, water) }, (_, i) => i < water)
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <div className={cn('font-semibold', big ? 'text-2xl' : 'text-sm')}>
          💧 {water}/{goal} <span className="text-xs font-normal text-muted">copos</span>
        </div>
        <div className="flex gap-1">
          <button
            className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg bg-surface-2 hover:bg-line"
            onClick={() => window.api.removeWater()}
            title="Desfazer"
          >
            <Minus size={14} />
          </button>
          <button
            className="flex h-7 cursor-pointer items-center gap-1 rounded-lg bg-sky-500/20 px-2 text-xs text-sky-400 hover:bg-sky-500/30"
            onClick={() => window.api.addWater()}
          >
            <Plus size={14} /> Bebi
          </button>
        </div>
      </div>
      <div className="flex flex-wrap gap-1">
        {cups.map((full, i) => (
          <div
            key={i}
            className={cn(
              'rounded-b-md rounded-t-sm border transition-all',
              big ? 'h-9 w-7' : 'h-6 w-4',
              full ? 'border-sky-400 bg-sky-400/70' : 'border-line bg-surface-2'
            )}
          />
        ))}
      </div>
    </div>
  )
}
