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

  const [activeIssueId, setActiveIssueId] = useState<number | null>(null)
  const [secondsMap, setSecondsMap] = useState<{ [key: number]: number }>({})
  const [historicoMap, setHistoricoMap] = useState<{ [key: number]: TimeLog[] }>({})

  // Estados dos Modais
  const [showStopModal, setShowStopModal] = useState(false)
  const [issueToStop, setIssueToStop] = useState<number | null>(null)
  const [dailyMessage, setDailyMessage] = useState('')
  const [issueToDelete, setIssueToDelete] = useState<number | null>(null)
  const [issueToEdit, setIssueToEdit] = useState<IssueData | null>(null)
  const [editLinkValue, setEditLinkValue] = useState('')

  const carregarDados = async (): Promise<void> => {
    try {
      const data = await window.api.getIssues()
      setIssues(data)
      for (const issue of data) {
        const logs = await window.api.getIssueLogs(issue.id)
        setHistoricoMap((prev) => ({ ...prev, [issue.id]: logs }))
      }
    } catch (error) {
      console.error('Erro ao carregar dados:', error)
    }
  }

  useEffect(() => {
    const fetchInicial = async (): Promise<void> => {
      await carregarDados()
    }
    fetchInicial()
  }, [])

  useEffect(() => {
    let interval: NodeJS.Timeout
    if (activeIssueId !== null) {
      interval = setInterval(() => {
        setSecondsMap((prev) => ({ ...prev, [activeIssueId]: (prev[activeIssueId] || 0) + 1 }))
      }, 1000)
    }
    return () => clearInterval(interval)
  }, [activeIssueId])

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

  const handleCreateIssue = async (): Promise<void> => {
    if (!link) return
    await window.api.createIssue(link)
    setLink('')
    await carregarDados()
  }

  // ==== FUNÇÕES DE STOP ====
  const handleOpenStopModal = (issueId: number): void => {
    setIssueToStop(issueId)
    setDailyMessage('')
    setShowStopModal(true)
  }

  const confirmarStop = async (): Promise<void> => {
    if (issueToStop === null) return
    const tempoSegundos = secondsMap[issueToStop] || 0
    const minutos = Math.max(1, Math.ceil(tempoSegundos / 60))

    try {
      const sucesso = await window.api.saveDailyLog({
        issueId: issueToStop,
        minutos,
        mensagem: dailyMessage || 'Sem descrição'
      })
      if (sucesso) {
        if (activeIssueId === issueToStop) setActiveIssueId(null)
        setSecondsMap((prev) => ({ ...prev, [issueToStop]: 0 }))
        await carregarDados()
      }
    } catch (error) {
      console.error('Erro ao salvar log:', error)
      alert('Erro ao salvar Daily!')
    } finally {
      setShowStopModal(false)
    }
  }

  // ==== FUNÇÕES DE EXCLUIR ISSUE ====
  const confirmarExclusaoIssue = async (): Promise<void> => {
    if (issueToDelete === null) return
    try {
      await window.api.deleteIssue(issueToDelete)
      if (activeIssueId === issueToDelete) setActiveIssueId(null)
      await carregarDados()
    } catch (error) {
      console.error('Erro ao excluir:', error)
      alert('Deu erro ao excluir. Veja o console (Ctrl+Shift+I).')
    } finally {
      setIssueToDelete(null)
    }
  }

  // ==== FUNÇÕES DE EDITAR ISSUE ====
  const abrirModalEdicao = (issue: IssueData): void => {
    setIssueToEdit(issue)
    setEditLinkValue(issue.link)
  }

  const confirmarEdicaoIssue = async (): Promise<void> => {
    if (!issueToEdit || !editLinkValue) return
    try {
      await window.api.updateIssue({ id: issueToEdit.id, link: editLinkValue })
      await carregarDados()
    } catch (error) {
      console.error('Erro ao editar:', error)
      alert('Deu erro ao editar. Veja o console (Ctrl+Shift+I).')
    } finally {
      setIssueToEdit(null)
    }
  }

  // ==== FUNÇÃO DE COPIAR MENSAGEM ====
  const copiarMensagem = (mensagem: string) => {
    navigator.clipboard
      .writeText(mensagem)
      .then(() => {
        // Um alerta simples para dar feedback visual de que funcionou
        alert('Mensagem copiada com sucesso!')
      })
      .catch((err) => {
        console.error('Erro ao copiar:', err)
      })
  }

  return (
    <div
      style={{
        padding: '20px',
        fontFamily: 'sans-serif',
        backgroundColor: '#1e1e1e',
        color: '#fff',
        minHeight: '100vh',
        boxSizing: 'border-box'
      }}
    >
      <h2>DailyApp 🚀 - Controle de Tempo</h2>

      <div style={{ marginBottom: '30px' }}>
        <input
          type="text"
          value={link}
          onChange={(e) => setLink(e.target.value)}
          placeholder="Link da Issue..."
          style={{
            padding: '10px',
            width: '300px',
            borderRadius: '4px',
            border: 'none',
            maxWidth: '100%'
          }}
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
              borderLeft: activeIssueId === issue.id ? '5px solid #00ce8a' : '5px solid #95a5a6',
              maxWidth: '100%',
              boxSizing: 'border-box',
              overflow: 'hidden'
            }}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'flex-start',
                flexWrap: 'wrap',
                gap: '10px'
              }}
            >
              <div style={{ flex: '1 1 auto', minWidth: 0 }}>
                {/* Linha com Link e Ícones de Ação Lado a Lado */}
                <div
                  style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}
                >
                  <a
                    href={issue.link}
                    target="_blank"
                    style={{
                      color: '#3498db',
                      textDecoration: 'none',
                      fontSize: '18px',
                      wordBreak: 'break-all'
                    }}
                    rel="noreferrer"
                  >
                    {issue.link}
                  </a>

                  {/* Ícones de Editar e Excluir */}
                  <div style={{ display: 'flex', gap: '5px' }}>
                    <div
                      onClick={() => abrirModalEdicao(issue)}
                      style={{
                        cursor: 'pointer',
                        backgroundColor: 'rgba(255, 255, 255, 0.1)',
                        padding: '5px',
                        borderRadius: '4px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center'
                      }}
                      title="Editar Link"
                    >
                      <svg
                        width="14"
                        height="14"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="#ccc"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <path d="M12 20h9" />
                        <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" />
                      </svg>
                    </div>
                    <div
                      onClick={() => setIssueToDelete(issue.id)}
                      style={{
                        cursor: 'pointer',
                        backgroundColor: 'rgba(255, 255, 255, 0.1)',
                        padding: '5px',
                        borderRadius: '4px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center'
                      }}
                      title="Excluir Issue"
                    >
                      <svg
                        width="14"
                        height="14"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="#ccc"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <polyline points="3 6 5 6 21 6" />
                        <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                        <line x1="10" y1="11" x2="10" y2="17" />
                        <line x1="14" y1="11" x2="14" y2="17" />
                      </svg>
                    </div>
                  </div>
                </div>

                <div style={{ fontSize: '24px', fontWeight: 'bold', marginTop: '15px' }}>
                  {formatTime(secondsMap[issue.id])}
                </div>
              </div>

              <div style={{ display: 'flex', gap: '10px' }}>
                {activeIssueId === issue.id ? (
                  <button
                    onClick={() => setActiveIssueId(null)}
                    style={{
                      background: '#f39c12',
                      color: '#fff',
                      border: 'none',
                      padding: '10px 15px',
                      borderRadius: '4px',
                      cursor: 'pointer',
                      whiteSpace: 'nowrap'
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
                      cursor: 'pointer',
                      whiteSpace: 'nowrap'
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
                    cursor: 'pointer',
                    whiteSpace: 'nowrap'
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
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'flex-start',
                    gap: '10px',
                    fontSize: '12px',
                    background: '#34495e',
                    padding: '10px',
                    marginTop: '5px',
                    borderRadius: '4px',
                    width: '100%',
                    boxSizing: 'border-box'
                  }}
                >
                  <div
                    style={{
                      whiteSpace: 'pre-wrap',
                      wordBreak: 'break-word',
                      overflowWrap: 'anywhere'
                    }}
                  >
                    <strong>
                      {log.data} ({log.minutos_gastos}min):
                    </strong>{' '}
                    {log.descricao_atividade}
                  </div>

                  {/* Ícone de Copiar */}
                  <div
                    onClick={() => copiarMensagem(log.descricao_atividade)}
                    style={{
                      cursor: 'pointer',
                      backgroundColor: 'rgba(255, 255, 255, 0.1)',
                      padding: '5px',
                      borderRadius: '4px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0
                    }}
                    title="Copiar mensagem"
                  >
                    <svg
                      width="14"
                      height="14"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="#ccc"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect>
                      <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path>
                    </svg>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>

      {/* MODAL 1: STOP DAILY */}
      {showStopModal && (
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
            zIndex: 999
          }}
        >
          <div
            style={{
              background: '#2c3e50',
              padding: '30px',
              borderRadius: '8px',
              width: '90%',
              maxWidth: '400px'
            }}
          >
            <h3 style={{ marginTop: 0 }}>Finalizar Daily</h3>
            <textarea
              autoFocus
              value={dailyMessage}
              onChange={(e) => setDailyMessage(e.target.value)}
              placeholder="O que você fez nesta issue hoje?"
              style={{
                width: '100%',
                height: '80px',
                padding: '10px',
                borderRadius: '4px',
                border: 'none',
                marginBottom: '20px',
                boxSizing: 'border-box',
                fontFamily: 'inherit'
              }}
            />
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
              <button
                onClick={() => setShowStopModal(false)}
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

      {/* MODAL 2: CONFIRMAR EXCLUSÃO DE ISSUE */}
      {issueToDelete !== null && (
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
            zIndex: 999
          }}
        >
          <div
            style={{
              background: '#2c3e50',
              padding: '30px',
              borderRadius: '8px',
              width: '90%',
              maxWidth: '350px',
              textAlign: 'center'
            }}
          >
            <h3 style={{ marginTop: 0, color: '#e74c3c' }}>Atenção!</h3>
            <p>
              Tem certeza que deseja excluir esta Issue e <b>todo o seu histórico de tempo</b>?
            </p>
            <div
              style={{ display: 'flex', justifyContent: 'center', gap: '10px', marginTop: '20px' }}
            >
              <button
                onClick={() => setIssueToDelete(null)}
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
                onClick={confirmarExclusaoIssue}
                style={{
                  padding: '10px 20px',
                  background: '#e74c3c',
                  color: '#fff',
                  border: 'none',
                  borderRadius: '4px',
                  cursor: 'pointer',
                  fontWeight: 'bold'
                }}
              >
                Sim, Excluir
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 3: EDITAR ISSUE */}
      {issueToEdit !== null && (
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
            zIndex: 999
          }}
        >
          <div
            style={{
              background: '#2c3e50',
              padding: '30px',
              borderRadius: '8px',
              width: '90%',
              maxWidth: '400px'
            }}
          >
            <h3 style={{ marginTop: 0 }}>Editar Issue</h3>
            <input
              autoFocus
              type="text"
              value={editLinkValue}
              onChange={(e) => setEditLinkValue(e.target.value)}
              style={{
                width: '100%',
                padding: '10px',
                borderRadius: '4px',
                border: 'none',
                marginBottom: '20px',
                boxSizing: 'border-box'
              }}
            />
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
              <button
                onClick={() => setIssueToEdit(null)}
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
                onClick={confirmarEdicaoIssue}
                style={{
                  padding: '10px 20px',
                  background: '#f39c12',
                  color: '#fff',
                  border: 'none',
                  borderRadius: '4px',
                  cursor: 'pointer',
                  fontWeight: 'bold'
                }}
              >
                Salvar Edição
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default App
