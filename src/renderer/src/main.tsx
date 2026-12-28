import './styles.css'

import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import PopupApp from './popup/PopupApp'

const isPopup = window.location.hash.replace('#', '').startsWith('popup')

createRoot(document.getElementById('root')!).render(
  <StrictMode>{isPopup ? <PopupApp /> : <App />}</StrictMode>
)
