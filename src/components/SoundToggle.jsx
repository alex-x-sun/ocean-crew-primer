import { useState } from 'react'

// The speaker button in the header. The 3D world's sounds (src/world/audio.js) read the same key;
// this file does not import the world, so pages without 3D stay light.
const KEY = 'ocean-crew-primer:mute'
export default function SoundToggle() {
  const [muted, setMuted] = useState(() => { try { return localStorage.getItem(KEY) === '1' } catch { return false } })
  const flip = () => {
    const m = !muted
    setMuted(m)
    try { localStorage.setItem(KEY, m ? '1' : '0') } catch { /* private mode */ }
    if (window.__world?.audio) window.__world.audio.muted = m
  }
  return (
    <button type="button" onClick={flip} aria-pressed={!muted} aria-label={muted ? 'Sound is off. Turn sound on' : 'Sound is on. Turn sound off'} title={muted ? 'Sound off' : 'Sound on'}
      className="soft w-9 h-9 rounded-[9px] grid place-items-center">
      <svg viewBox="0 0 20 20" className="w-[18px] h-[18px]" aria-hidden="true" fill="none" stroke="#1d1b18" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
        <path d="M3 8h3l4-3.5v11L6 12H3z" fill="#1d1b18" />
        {muted ? <path d="M13.5 7.5l4 5M17.5 7.5l-4 5" /> : <path d="M13 7.2c1.2 1.4 1.2 4.2 0 5.6M15.3 5c2.4 2.6 2.4 7.4 0 10" />}
      </svg>
    </button>
  )
}
