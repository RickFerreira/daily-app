import type { ReactNode } from 'react'
import { Layers, Pause } from 'lucide-react'
import { useApp } from '../lib/store'
import { Modal } from './ui'

/** Pergunta, na hora de começar algo, se o que está rodando pausa ou continua junto. */
export default function StartPrompt(): ReactNode {
  const { startPrompt, confirmStart, timer } = useApp()
  const running = timer.running
  const what = startPrompt?.kind === 'issue' ? 'começar' : 'entrar em'
  return (
    <Modal
      open={startPrompt !== null}
      onClose={() => confirmStart(null)}
      title={
        startPrompt ? `${what === 'começar' ? 'Começar' : 'Entrar em'} ${startPrompt.label}` : ''
      }
    >
      <p className="text-sm text-muted">
        Agora está rodando:{' '}
        <span className="font-medium text-fg">{running.map((r) => r.label).join(', ')}</span>. O que
        fazer com {running.length > 1 ? 'eles' : 'ele'}?
      </p>
      <div className="mt-4 grid grid-cols-2 gap-3">
        <button
          autoFocus
          onClick={() => confirmStart('pause')}
          className="flex cursor-pointer flex-col items-start gap-1 rounded-2xl border border-accent/50 bg-accent/10 p-4 text-left transition hover:bg-accent/20"
        >
          <Pause size={18} className="text-accent" />
          <span className="font-medium">Pausar e {what}</span>
          <span className="text-xs text-muted">
            {startPrompt?.kind === 'issue'
              ? 'Só o novo conta a partir de agora.'
              : 'As tarefas voltam a contar quando a reunião acabar.'}
          </span>
        </button>
        <button
          onClick={() => confirmStart('parallel')}
          className="flex cursor-pointer flex-col items-start gap-1 rounded-2xl border border-line bg-surface-2 p-4 text-left transition hover:border-accent"
        >
          <Layers size={18} className="text-accent" />
          <span className="font-medium">Manter em paralelo</span>
          <span className="text-xs text-muted">Os dois cronômetros contam ao mesmo tempo.</span>
        </button>
      </div>
    </Modal>
  )
}
