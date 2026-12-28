import { useState, type ReactNode } from 'react'
import { ChevronLeft, ChevronRight, Download, Pencil, Trash2 } from 'lucide-react'
import { format, parseISO } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { useApp } from '../lib/store'
import { useLive } from '../lib/hooks'
import { useNow } from '../lib/utils'
import { Badge, Button, Card, Confirm, Empty, IconButton } from '../components/ui'
import { addDays, dayKey, formatMinutes, weekdayOf } from '@shared/time'
import type { StatusRecord } from '@shared/types'

export default function HistoryPage(): ReactNode {
  const { openStatus, toast } = useApp()
  const now = useNow(60_000)
  const today = dayKey(now)
  const [weekOffset, setWeekOffset] = useState(0)
  const monday = addDays(today, -((weekdayOf(today) + 6) % 7) + weekOffset * 7)
  const sunday = addDays(monday, 6)
  const [statuses] = useLive(() => window.api.listStatuses(monday, sunday), [] as StatusRecord[], [
    monday
  ])
  const [toDelete, setToDelete] = useState<StatusRecord | null>(null)

  const byDay = new Map<string, StatusRecord[]>()
  for (const s of statuses) byDay.set(s.day, [...(byDay.get(s.day) ?? []), s])
  const total = statuses.filter((s) => s.state === 'enviado').reduce((a, s) => a + s.minutos, 0)

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Histórico de status</h1>
        <Button
          onClick={async () => {
            if (await window.api.exportCsv(monday, sunday)) toast('CSV exportado')
          }}
        >
          <Download size={16} /> Exportar CSV da semana
        </Button>
      </div>
      <div className="flex items-center gap-3">
        <IconButton label="Semana anterior" onClick={() => setWeekOffset(weekOffset - 1)}>
          <ChevronLeft size={18} />
        </IconButton>
        <div className="min-w-56 text-center font-medium">
          {format(parseISO(monday), 'dd MMM', { locale: ptBR })} –{' '}
          {format(parseISO(sunday), 'dd MMM yyyy', { locale: ptBR })}
        </div>
        <IconButton label="Próxima semana" onClick={() => setWeekOffset(weekOffset + 1)}>
          <ChevronRight size={18} />
        </IconButton>
        {weekOffset !== 0 && (
          <Button size="sm" variant="ghost" onClick={() => setWeekOffset(0)}>
            Esta semana
          </Button>
        )}
        <div className="ml-auto text-sm text-muted">
          {statuses.length} status · {formatMinutes(total)} reportados
        </div>
      </div>

      {statuses.length === 0 ? (
        <Empty icon="📭" title="Nenhum status nessa semana" />
      ) : (
        [...byDay.entries()].map(([day, list]) => (
          <Card key={day}>
            <div className="mb-3 text-sm font-semibold capitalize">
              {format(parseISO(day), 'EEEE, dd/MM', { locale: ptBR })}
            </div>
            <div className="flex flex-col gap-2">
              {list.map((s) => (
                <div
                  key={s.id}
                  className="group flex items-start gap-4 rounded-xl bg-surface-2 px-4 py-3"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
                      <span className="font-medium text-fg">
                        {s.issue_link
                          ? `#${s.issue_link.split('/').pop()}`
                          : s.categoria.split(',')[0]}
                      </span>
                      {s.modulo && <span>{s.modulo}</span>}
                      <span>{s.percentual}</span>
                      <span>{s.minutos} min</span>
                      {s.state === 'rascunho' ? (
                        <Badge color="#f59e0b">rascunho</Badge>
                      ) : (
                        <Badge color="#22c55e">enviado</Badge>
                      )}
                      {s.impedimento && s.impedimento !== '-' && (
                        <Badge color="#ef4444">impedimento</Badge>
                      )}
                    </div>
                    <div className="mt-1 text-sm">
                      {s.atividades || <span className="text-muted">(sem atividades)</span>}
                    </div>
                  </div>
                  <div className="flex opacity-0 transition group-hover:opacity-100">
                    <IconButton
                      label="Abrir / copiar de novo"
                      onClick={() => openStatus({ statusId: s.id })}
                    >
                      <Pencil size={14} />
                    </IconButton>
                    <IconButton
                      label="Excluir"
                      className="hover:text-bad"
                      onClick={() => setToDelete(s)}
                    >
                      <Trash2 size={14} />
                    </IconButton>
                  </div>
                </div>
              ))}
            </div>
          </Card>
        ))
      )}
      <Confirm
        open={!!toDelete}
        onClose={() => setToDelete(null)}
        title="Excluir status?"
        onConfirm={async () => {
          if (toDelete) await window.api.deleteStatus(toDelete.id)
        }}
      >
        Os minutos desse status voltam a aparecer como pendentes, para você reenviar se precisar.
      </Confirm>
    </div>
  )
}
