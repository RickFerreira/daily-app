import { useEffect, useState } from 'react'
import type { Meeting, ScheduleBlock, WorkSession } from '@shared/types'
import { useApp } from './store'

/** Recarrega `load` quando dados mudam no main, o cronômetro muda ou a cada minuto. */
export function useLive<T>(
  load: () => Promise<T>,
  initial: T,
  deps: unknown[] = []
): [T, () => void] {
  const version = useApp((s) => s.version)
  const timer = useApp((s) => s.timer)
  const [data, setData] = useState<T>(initial)
  const [tick, setTick] = useState(0)
  useEffect(() => {
    let alive = true
    load().then((d) => alive && setData(d))
    return () => {
      alive = false
    }
  }, [version, timer, tick, ...deps]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), 60_000)
    return () => clearInterval(id)
  }, [])
  return [data, () => setTick((t) => t + 1)]
}

export function useDaySessions(day: string): WorkSession[] {
  return useLive(() => window.api.sessionsOfDay(day), [] as WorkSession[], [day])[0]
}

export function useAgenda(): { blocks: ScheduleBlock[]; meetings: Meeting[]; reload: () => void } {
  const [data, reload] = useLive(
    async () => ({
      blocks: await window.api.listBlocks(),
      meetings: await window.api.listMeetings()
    }),
    { blocks: [] as ScheduleBlock[], meetings: [] as Meeting[] }
  )
  return { ...data, reload }
}
