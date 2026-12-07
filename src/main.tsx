import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import './index.css'
import App from './App'
import { AppProvider } from './state/AppContext'
import { ToastProvider } from './state/toast'
import { initPwa } from './lib/pwa'

initPwa()

const container = document.getElementById('root')!
const root = createRoot(container)
root.render(
  <StrictMode>
    <BrowserRouter>
      <ToastProvider>
        <AppProvider>
          <App />
        </AppProvider>
      </ToastProvider>
    </BrowserRouter>
  </StrictMode>,
)

// Fade out the boot mark once React has painted something real.
requestAnimationFrame(() => {
  window.setTimeout(() => {
    const boot = document.getElementById('boot')
    if (!boot) return
    boot.dataset.hidden = 'true'
    window.setTimeout(() => boot.remove(), 700)
  }, 120)
})
