import { useState, ReactElement } from 'react'

function App(): ReactElement {
  const [link, setLink] = useState('')

  const handleCreateIssue = async (): Promise<void> => {
    if (!link) return

    // Chama a ponte IPC que se comunica com o SQLite
    const newId = await window.api.createIssue(link)
    alert(`Sucesso! Issue criada no SQLite com o ID: ${newId}`)
    setLink('')
  }

  return (
    <div style={{ padding: '30px', fontFamily: 'sans-serif' }}>
      <h2>Meu DailyApp 🚀</h2>
      <div style={{ marginTop: '20px' }}>
        <input
          type="text"
          placeholder="Cole o link da Issue aqui"
          value={link}
          onChange={(e) => setLink(e.target.value)}
          style={{
            width: '400px',
            padding: '10px',
            marginRight: '10px',
            borderRadius: '4px',
            border: '1px solid #ccc'
          }}
        />
        <button
          onClick={handleCreateIssue}
          style={{
            padding: '10px 20px',
            cursor: 'pointer',
            backgroundColor: '#007bff',
            color: '#fff',
            border: 'none',
            borderRadius: '4px'
          }}
        >
          Adicionar Issue
        </button>
      </div>
    </div>
  )
}

export default App
