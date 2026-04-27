import { useState, useEffect, ReactElement } from 'react'

export interface IssueData {
  id: number
  link: string
  status_atual: string
}

export interface TimeLog {
  id: number
  data: string
  minutos_gastos: number
  descricao_atividade: string
}

function App(): ReactElement {
  const [link, setLink] = useState('')
  const [issues, setIssues] = useState<IssueData[]>([])

  // Estados do Cronômetro
  const [activeIssueId, setActiveIssueId] = useState<number | null>(null)
  const [secondsMap, setSecondsMap] = useState<{ [key: number]: number }>({})
  const [historicoMap, setHistoricoMap] = useState<{ [key: number]: TimeLog[] }>({})

  // Estados do Modal
  const [showModal, setShowModal] = useState(false)
  const [issueToStop, setIssueToStop] = useState<number | null>(null)
  const [dailyMessage, setDailyMessage] = useState('')

  // 1. Carregar dados iniciais
  const carregarDados = async (): Promise<void> => {
    const data = await window.api.getIssues()
    setIssues(data)

    for (const issue of data) {
      const logs = await window.api.getIssueLogs(issue.id)
      setHistoricoMap((prev) => ({ ...prev, [issue.id]: logs }))
    }
  }

  useEffect(() => {
    const fetchInicial = async (): Promise<void> => {
      await carregarDados()
    }
    fetchInicial()
  }, [])

  // 2. Lógica do Tick do Relógio
  useEffect(() => {
    let interval: NodeJS.Timeout
    if (activeIssueId !== null) {
      interval = setInterval(() => {
        setSecondsMap((prev) => ({
          ...prev,
          [activeIssueId]: (prev[activeIssueId] || 0) + 1
        }))
      }, 1000)
    }
    return () => clearInterval(interval)
  }, [activeIssueId])

  // 3. Formatação de tempo
  const formatTime = (totalSeconds: number = 0): string => {
    const h = Math.floor(totalSeconds / 3600)
      .toString()
      .padStart(2, '0')
    const m = Math.floor((totalSeconds % 3600) / 60)
      .toString()
      .padStart(2, '0')
    const s = (totalSeconds % 60).toString().padStart(2, '0')
    return `${h}:${m}:${s}`
  }

  // 4. Iniciar o processo de Stop (Abre o modal)
  const handleOpenStopModal = (issueId: number): void => {
    // BUG CORRIGIDO: Removemos o window.confirm que travava o foco no Linux!
    setIssueToStop(issueId)
    setDailyMessage('')
    setShowModal(true)
  }

  // 5. Confirmar a Daily (Salva no banco)
  // 5. Confirmar a Daily (Salva no banco)
  const confirmarStop = async (): Promise<void> => {
    if (issueToStop === null) return

    const tempoSegundos = secondsMap[issueToStop] || 0

    // Arredonda sempre pra cima e garante no mínimo 1
    const minutos = Math.max(1, Math.ceil(tempoSegundos / 60))

    try {
      const sucesso = await window.api.saveDailyLog({
        issueId: issueToStop,
        minutos,
        mensagem: dailyMessage || 'Sem descrição'
      })

      if (sucesso) {
        setActiveIssueId(null)
        setSecondsMap((prev) => ({ ...prev, [issueToStop]: 0 }))
        await carregarDados() // O histórico já atualiza aqui!
        setShowModal(false)
        // REMOVEMOS O ALERT DAQUI! 🚀
      }
    } catch (error) {
      console.error('Erro ao salvar log:', error)
      // Trocamos o alert de erro por um console.error também, só por precaução
    }
  }

  const handleCreateIssue = async (): Promise<void> => {
    if (!link) return
    await window.api.createIssue(link)
    setLink('')
    carregarDados()
  }

  return (
    <div
      style={{
        padding: '20px',
        fontFamily: 'sans-serif',
        backgroundColor: '#1e1e1e',
        color: '#fff',
        minHeight: '100vh',
        position: 'relative'
      }}
    >
      <h2>DailyApp 🚀 - Controle de Tempo</h2>

      <div style={{ marginBottom: '30px' }}>
        <input
          type="text"
          value={link}
          onChange={(e) => setLink(e.target.value)}
          placeholder="Link da Issue..."
          style={{ padding: '10px', width: '300px', borderRadius: '4px', border: 'none' }}
        />
        <button
          onClick={handleCreateIssue}
          style={{
            padding: '10px 20px',
            marginLeft: '10px',
            cursor: 'pointer',
            backgroundColor: '#007bff',
            color: '#fff',
            border: 'none',
            borderRadius: '4px'
          }}
        >
          Adicionar
        </button>
      </div>

      <div style={{ display: 'grid', gap: '20px' }}>
        {issues.map((issue) => (
          <div
            key={issue.id}
            style={{
              background: activeIssueId === issue.id ? '#2d3436' : '#2c3e50',
              padding: '20px',
              borderRadius: '8px',
              borderLeft: activeIssueId === issue.id ? '5px solid #00ce8a' : '5px solid #95a5a6'
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <a
                  href={issue.link}
                  target="_blank"
                  style={{ color: '#3498db', textDecoration: 'none' }}
                  rel="noreferrer"
                >
                  {issue.link}
                </a>
                <div style={{ fontSize: '24px', fontWeight: 'bold', marginTop: '10px' }}>
                  {formatTime(secondsMap[issue.id])}
                </div>
              </div>

              <div>
                {activeIssueId === issue.id ? (
                  <button
                    onClick={() => setActiveIssueId(null)}
                    style={{
                      background: '#f39c12',
                      color: '#fff',
                      border: 'none',
                      padding: '10px 15px',
                      borderRadius: '4px',
                      marginRight: '10px',
                      cursor: 'pointer'
                    }}
                  >
                    Pausar
                  </button>
                ) : (
                  <button
                    onClick={() => setActiveIssueId(issue.id)}
                    style={{
                      background: '#2ecc71',
                      color: '#fff',
                      border: 'none',
                      padding: '10px 15px',
                      borderRadius: '4px',
                      marginRight: '10px',
                      cursor: 'pointer'
                    }}
                  >
                    Play
                  </button>
                )}
                <button
                  onClick={() => handleOpenStopModal(issue.id)}
                  style={{
                    background: '#e74c3c',
                    color: '#fff',
                    border: 'none',
                    padding: '10px 15px',
                    borderRadius: '4px',
                    cursor: 'pointer'
                  }}
                >
                  Stop (Daily)
                </button>
              </div>
            </div>

            <div style={{ marginTop: '15px', borderTop: '1px solid #555', paddingTop: '10px' }}>
              <small style={{ color: '#bdc3c7' }}>Histórico de Dailies:</small>
              {historicoMap[issue.id]?.map((log) => (
                <div
                  key={log.id}
                  style={{
                    fontSize: '12px',
                    background: '#34495e',
                    padding: '5px',
                    marginTop: '5px',
                    borderRadius: '4px'
                  }}
                >
                  <strong>
                    {log.data} ({log.minutos_gastos}min):
                  </strong>{' '}
                  {log.descricao_atividade}
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>

      {/* MODAL DE MENSAGEM DA DAILY */}
      {showModal && (
        <div
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            width: '100%',
            height: '100%',
            backgroundColor: 'rgba(0,0,0,0.7)',
            display: 'flex',
            justifyContent: 'center',
            alignItems: 'center',
            zIndex: 9999 // Garante que fique acima de tudo
          }}
        >
          <div
            style={{
              background: '#2c3e50',
              padding: '30px',
              borderRadius: '8px',
              width: '400px',
              boxShadow: '0 4px 6px rgba(0,0,0,0.3)'
            }}
          >
            <h3 style={{ marginTop: 0 }}>Finalizar Daily</h3>
            <p style={{ color: '#bdc3c7', marginBottom: '15px' }}>
              O que você fez nesta issue hoje?
            </p>

            <textarea
              autoFocus
              value={dailyMessage}
              onChange={(e) => setDailyMessage(e.target.value)}
              placeholder="Ex: Refatoração do componente de login..."
              style={{
                width: '100%',
                height: '80px',
                padding: '10px',
                borderRadius: '4px',
                border: 'none',
                marginBottom: '20px',
                fontFamily: 'sans-serif',
                boxSizing: 'border-box'
              }}
            />

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
              <button
                onClick={() => setShowModal(false)}
                style={{
                  padding: '10px 20px',
                  background: '#7f8c8d',
                  color: '#fff',
                  border: 'none',
                  borderRadius: '4px',
                  cursor: 'pointer'
                }}
              >
                Cancelar
              </button>
              <button
                onClick={confirmarStop}
                style={{
                  padding: '10px 20px',
                  background: '#00ce8a',
                  color: '#fff',
                  border: 'none',
                  borderRadius: '4px',
                  cursor: 'pointer',
                  fontWeight: 'bold'
                }}
              >
                Salvar Histórico
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default App
