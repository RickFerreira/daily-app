import type { ReactNode } from 'react'
import { motion } from 'motion/react'
import {
  Archive,
  ArchiveRestore,
  ExternalLink,
  FileText,
  Pause,
  Pencil,
  Play,
  Trash2
} from 'lucide-react'
import type { Issue } from '@shared/types'
import { formatClock, formatMinutes } from '@shared/time'
import { useApp } from '../lib/store'
import { cn, issueLabel } from '../lib/utils'
import { IconButton } from './ui'
import PlannedBar from './PlannedBar'

const PCT_WIDTH: Record<string, number> = {
  'Menor que 25': 15,
  'Menor que 50': 40,
  'Menor que 75': 65,
  'Menor que 100': 88,
  Concluída: 100
}

export default function IssueCard({
  issue,
  running,
  elapsedMs,
  todayMin,
  totalMin,
  compact,
  onDelete
}: {
  issue: Issue
  running: boolean
  elapsedMs?: number
  todayMin: number
  totalMin?: number
  compact?: boolean
  onDelete?: () => void
}): ReactNode {
  const { openStatus, openIssueEditor } = useApp()
  const pct = PCT_WIDTH[issue.percentual] ?? 10
  const over = issue.estimate_min && totalMin ? totalMin >= issue.estimate_min : false
  const clock = elapsedMs !== undefined ? formatClock(elapsedMs) : null

  return (
    <motion.div
      layout
      className={cn(
        'group relative flex flex-col gap-3 overflow-hidden rounded-2xl border bg-surface p-4 transition',
        running ? 'border-transparent' : 'border-line hover:border-muted/50',
        issue.archived && 'opacity-60'
      )}
      style={
        running
          ? { boxShadow: `0 0 0 2px ${issue.cor}, 0 10px 40px -12px ${issue.cor}` }
          : { boxShadow: '0 0 0 0px transparent, 0 0 0 0 transparent' }
      }
    >
      <div className="absolute inset-y-0 left-0 w-1" style={{ background: issue.cor }} />
      <div className="flex items-start gap-3">
        <button
          onClick={() =>
            running
              ? window.api.stopIssue(issue.id)
              : useApp.getState().start({ kind: 'issue', id: issue.id, label: issueLabel(issue) })
          }
          disabled={!!issue.archived}
          className={cn(
            'flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full text-white transition active:scale-90 disabled:opacity-40',
            running && 'pulse-ring'
          )}
          style={{ background: issue.cor, ['--ring' as string]: issue.cor }}
          title={running ? 'Pausar' : 'Começar'}
        >
          {running ? (
            <Pause size={18} fill="white" />
          ) : (
            <Play size={18} fill="white" className="ml-0.5" />
          )}
        </button>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="truncate font-medium">{issueLabel(issue)}</span>
            {issue.tipo === 'atividade' && (
              <span className="rounded bg-surface-2 px-1.5 py-0.5 text-[10px] text-muted">
                atividade
              </span>
            )}
          </div>
          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-muted">
            {issue.numero && issue.titulo && <span>#{issue.numero}</span>}
            {issue.modulo && <span>{issue.modulo}</span>}
            <span>{issue.squad}</span>
            {issue.due_date && (
              <span className="text-warn">
                entrega {issue.due_date.split('-').reverse().slice(0, 2).join('/')}
              </span>
            )}
          </div>
        </div>
        <div className="text-right">
          {running && clock ? (
            <div className="font-mono text-lg font-semibold tabular" style={{ color: issue.cor }}>
              {clock}
            </div>
          ) : (
            <div className="text-sm tabular text-muted">{formatMinutes(todayMin)} hoje</div>
          )}
          {totalMin !== undefined && !compact && (
            <div className={cn('text-[11px] tabular', over ? 'text-bad' : 'text-muted')}>
              {formatMinutes(totalMin)} no total
            </div>
          )}
        </div>
      </div>

      {!compact && (
        <>
          <div>
            <div className="mb-1 flex justify-between text-[11px] text-muted">
              <span>{issue.percentual}</span>
              <span>{issue.categoria}</span>
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-line">
              <div
                className="h-full rounded-full transition-all"
                style={{ width: `${pct}%`, background: issue.cor }}
              />
            </div>
          </div>
          {issue.estimate_min && totalMin !== undefined ? (
            <PlannedBar planned={issue.estimate_min} spent={totalMin} color={issue.cor} />
          ) : null}
          {issue.next_step && (
            <div className="rounded-lg bg-surface-2 px-3 py-2 text-xs">
              <span className="text-muted">Próximo passo: </span>
              {issue.next_step}
            </div>
          )}
        </>
      )}

      <div className="flex items-center gap-1">
        <button
          onClick={() => openStatus({ issueId: issue.id })}
          className="flex cursor-pointer items-center gap-1.5 rounded-lg bg-surface-2 px-2.5 py-1.5 text-xs font-medium transition hover:bg-line"
        >
          <FileText size={13} /> Status
        </button>
        <div className="ml-auto flex opacity-0 transition group-hover:opacity-100">
          {issue.link && (
            <IconButton label="Abrir no GitLab" onClick={() => window.api.openExternal(issue.link)}>
              <ExternalLink size={14} />
            </IconButton>
          )}
          <IconButton label="Editar" onClick={() => openIssueEditor(issue)}>
            <Pencil size={14} />
          </IconButton>
          <IconButton
            label={issue.archived ? 'Desarquivar' : 'Arquivar'}
            onClick={() => window.api.patchIssue(issue.id, { archived: issue.archived ? 0 : 1 })}
          >
            {issue.archived ? <ArchiveRestore size={14} /> : <Archive size={14} />}
          </IconButton>
          {onDelete && (
            <IconButton label="Excluir" onClick={onDelete} className="hover:text-bad">
              <Trash2 size={14} />
            </IconButton>
          )}
        </div>
      </div>
    </motion.div>
  )
}
