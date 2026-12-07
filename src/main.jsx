import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import 'theme-extra.css'
import './study.css'
import App from './App.jsx'
import OfflineStatus from './components/OfflineStatus.jsx'
import { installHitstop } from './hitstop.js'

installHitstop()

createRoot(document.getElementById('root')).render(<StrictMode><App /><OfflineStatus /></StrictMode>)

// Offline: the service worker saves the whole app on the first visit (see public/sw.js).
if ('serviceWorker' in navigator && location.protocol.startsWith('http') && import.meta.env.PROD && !import.meta.env.VITE_SINGLE) {
  window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}))
}
