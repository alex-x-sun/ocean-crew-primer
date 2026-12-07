import { useEffect, useState } from 'react'
import { BRAND as B } from '../brand.js'

// A small status chip under the header:
//  - once, after the service worker has saved the whole app: "Saved for offline use"
//  - whenever the device has no connection: "Offline · everything still works"
const SEEN_KEY = `${B.storageKey}:offline-ready`

export default function OfflineStatus() {
  const [online, setOnline] = useState(typeof navigator === 'undefined' ? true : navigator.onLine)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    const on = () => setOnline(true), off = () => setOnline(false)
    window.addEventListener('online', on); window.addEventListener('offline', off)
    const sw = navigator.serviceWorker
    const onMsg = (e) => {
      if (e.data?.type !== 'offline-ready') return
      let seen = null
      try { seen = localStorage.getItem(SEEN_KEY) } catch {}
      if (seen) return
      try { localStorage.setItem(SEEN_KEY, e.data.version || '1') } catch {}
      setReady(true); setTimeout(() => setReady(false), 4500)
    }
    sw?.addEventListener('message', onMsg)
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', off); sw?.removeEventListener('message', onMsg) }
  }, [])

  const text = !online ? 'Offline · everything still works' : ready ? 'Saved for offline use' : null
  return (
    <div role="status" aria-live="polite" className="pointer-events-none fixed left-1/2 -translate-x-1/2 top-[64px] z-50">
      {text && (
        <div className="offline-chip flex items-center gap-2 rounded-full bg-[#14213D] text-white text-[13px] font-semibold px-3.5 py-2 shadow-lg">
          <svg viewBox="0 0 16 16" className="w-4 h-4" aria-hidden="true">
            {online
              ? <path d="M3 8.5l3 3 7-7" fill="none" stroke="#F2C230" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              : <><path d="M1.5 6a9.5 9.5 0 0113 0M4 8.8a6 6 0 018 0M6.5 11.4a2.4 2.4 0 013 0" fill="none" stroke="#F2C230" strokeWidth="1.6" strokeLinecap="round" /><path d="M2 2l12 12" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" /></>}
          </svg>
          {text}
        </div>
      )}
    </div>
  )
}
