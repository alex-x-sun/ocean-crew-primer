import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import 'theme-extra.css'
import App from './App.jsx'
import { installHitstop } from './hitstop.js'

installHitstop()

createRoot(document.getElementById('root')).render(<StrictMode><App /></StrictMode>)

// Optional offline caching (PWA) when served over http(s) as a normal site.
if ('serviceWorker' in navigator && location.protocol.startsWith('http') && import.meta.env.PROD && !import.meta.env.VITE_SINGLE) {
  window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}))
}
