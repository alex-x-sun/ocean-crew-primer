// What lies over the picture while you sail: wind rose, speed, trim, the objective, chart, logbook, passages.
// Numbers that change every frame are written straight to the DOM by one tick; React only renders the slow things.
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import * as THREE from 'three'
import { Goal, Helm } from '../world/ui.jsx'
import { ORDER } from '../world/const.js'
import * as store from './save.js'
import { Slot, SheetTitle, SheetNotes } from './chart/Sheet.jsx'
import { Overview } from './chart/Overview.jsx'

const cx = (...a) => a.filter(Boolean).join(' ')
const fmtT = (s) => (s == null ? '–' : Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0'))
const COMPASS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW']
const compass = (deg) => COMPASS[Math.round((((deg % 360) + 360) % 360) / 45) % 8]

// ---------- chart
// Picture quality: Auto steps down by itself on a slow device; a chosen level stays.
function QualityButton() {
  const w = typeof window !== 'undefined' ? window.__world : null
  const [q, setQ] = useState(() => w?.qualityChoice || 'auto')
  if (!w) return null
  const order = ['auto', 'high', 'mid', 'low'], label = { auto: 'auto', high: 'high', mid: 'medium', low: 'low (older phones)' }
  return <button type="button" className="w3d-btn" onClick={() => { const n = order[(order.indexOf(q) + 1) % order.length]; w.quality = n; setQ(n) }}>Picture: {label[q]}</button>
}

function chartBase(map, N = 200) {
  const c = document.createElement('canvas'); c.width = c.height = N
  const g = c.getContext('2d'), img = g.createImageData(N, N), half = map.size / 2
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = -half + ((i + 0.5) / N) * map.size, z = -half + ((j + 0.5) / N) * map.size
    const d = map.depthAt(x, z), o = (j * N + i) * 4
    let r, gg, b
    if (d <= 0) { const h = Math.min(1, (map.heightAt?.(x, z) || 0) / 60); r = 233 - 40 * h; gg = 223 - 30 * h; b = 190 - 50 * h }
    else if (d < 3) { r = 203; gg = 229; b = 222 }
    else if (d < 10) { r = 176; gg = 214; b = 222 }
    else { r = 150; gg = 196; b = 214 }
    img.data[o] = r; img.data[o + 1] = gg; img.data[o + 2] = b; img.data[o + 3] = 255
  }
  g.putImageData(img, 0, 0)
  return c
}
function drawChart(cv, game, base, big) {
  const dpr = Math.min(2, window.devicePixelRatio || 1), W = cv.clientWidth, H = cv.clientHeight
  if (!W) return
  if (cv.width !== W * dpr) { cv.width = W * dpr; cv.height = H * dpr }
  const g = cv.getContext('2d'), map = game.map, half = map.size / 2, s = W / map.size
  const X = (x) => (x + half) * s, Z = (z) => (z + half) * s
  g.setTransform(dpr, 0, 0, dpr, 0, 0)
  g.imageSmoothingEnabled = true
  g.drawImage(base, 0, 0, W, H)
  g.strokeStyle = 'rgba(20,33,61,.35)'; g.lineWidth = 1; g.setLineDash([5, 4])
  for (const l of map.lanes || []) { g.beginPath(); g.moveTo(X(l.a.x), Z(l.a.z)); g.lineTo(X(l.b.x), Z(l.b.z)); g.stroke() }
  g.setLineDash([])
  // water not yet seen lies under a light fog; the chart fills in as she explores
  if (game.seen) {
    const N = game.seenN, c = W / N, sn = game.seen
    g.fillStyle = 'rgba(236,228,208,.62)'
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) if (!sn[j * N + i]) g.fillRect(i * c - 0.3, j * c - 0.3, c + 0.6, c + 0.6)
  }
  if (game._marker) { // the line to steer along (as the crow flies)
    const t = game._marker.target, b = game.boat
    g.strokeStyle = 'rgba(184,130,20,.9)'; g.lineWidth = big ? 1.4 : 1; g.setLineDash([2, 4]); g.beginPath(); g.moveTo(X(b.x), Z(b.z)); g.lineTo(X(t.x), Z(t.z)); g.stroke(); g.setLineDash([])
  }
  // where she has been
  const tr = game.track
  if (tr.length > 3) { g.strokeStyle = 'rgba(208,104,58,.9)'; g.lineWidth = big ? 1.6 : 1.1; g.setLineDash([3, 3]); g.beginPath(); g.moveTo(X(tr[0]), Z(tr[1])); for (let i = 2; i < tr.length; i += 2) g.lineTo(X(tr[i]), Z(tr[i + 1])); g.stroke(); g.setLineDash([]) }
  if (big) {
    g.font = '600 11px "IBM Plex Mono", ui-monospace, monospace'; g.fillStyle = '#14213D'; g.textAlign = 'center'
    for (const p of Object.values(map.places || {})) { if (!p.name || p.kind === 'mark') continue; g.fillText(p.name.toUpperCase(), X(p.x), Z(p.z) - 7); g.beginPath(); g.arc(X(p.x), Z(p.z), 2, 0, 7); g.fill() }
  }
  for (const h of game.handles) { // things afloat
    if (!h.alive || !h.thing.radius) continue
    g.fillStyle = h.thing.ph || h.speed ? '#d0683a' : '#14213D'
    g.beginPath(); g.arc(X(h.x), Z(h.z), big ? 2.6 : 1.8, 0, 7); g.fill()
  }
  const m = game._marker
  if (m) { g.strokeStyle = '#14213D'; g.fillStyle = '#F2C230'; g.lineWidth = 1.5; g.beginPath(); g.arc(X(m.target.x), Z(m.target.z), big ? 7 : 5, 0, 7); g.fill(); g.stroke() }
  // laylines: when the objective is upwind, the two courses that just fetch it
  const b = game.boat
  if (m) {
    const wf = game.world.wind.from, brg = (Math.atan2(m.target.x - b.x, -(m.target.z - b.z)) * 180) / Math.PI
    if (Math.abs(((brg - wf + 540) % 360) - 180) < 44) {
      g.strokeStyle = 'rgba(47,111,143,.75)'; g.lineWidth = 1; g.setLineDash([2, 4])
      for (const sgn of [-1, 1]) { const a = ((wf + 180 + sgn * 45) * Math.PI) / 180, L = map.size * 0.5 * s; g.beginPath(); g.moveTo(X(m.target.x), Z(m.target.z)); g.lineTo(X(m.target.x) + Math.sin(a) * L, Z(m.target.z) - Math.cos(a) * L); g.stroke() }
      g.setLineDash([])
    }
  }
  // the boat
  g.save(); g.translate(X(b.x), Z(b.z)); g.rotate((b.heading * Math.PI) / 180)
  const k = big ? 8 : 6
  g.fillStyle = '#14213D'; g.strokeStyle = '#fff'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(0, -k); g.lineTo(k * 0.6, k * 0.7); g.lineTo(0, k * 0.35); g.lineTo(-k * 0.6, k * 0.7); g.closePath(); g.fill(); g.stroke(); g.restore()
  // the wind, top left: an arrow flying downwind
  const w = game.world.wind
  g.save(); g.translate(big ? 34 : 18, big ? 34 : 18); g.rotate(((w.from + 180) * Math.PI) / 180)
  const a = big ? 16 : 10
  g.strokeStyle = '#2f6f8f'; g.fillStyle = '#2f6f8f'; g.lineWidth = big ? 3 : 2; g.beginPath(); g.moveTo(0, a); g.lineTo(0, -a); g.stroke(); g.beginPath(); g.moveTo(0, -a - 4); g.lineTo(5, -a + 4); g.lineTo(-5, -a + 4); g.closePath(); g.fill(); g.restore()
}

function Chart({ game, big }) {
  const ref = useRef(), base = useRef()
  useEffect(() => {
    if (!base.current) base.current = chartBase(game.map)
    let n = 0
    const off = game.world.onTick((dt) => { n += dt; if (n >= (big ? 0.25 : 0.5) && ref.current) { n = 0; drawChart(ref.current, game, base.current, big) } }, ORDER.spots) // the chart is redrawn at most four times a second
    drawChart(ref.current, game, base.current, big)
    return off
  }, [game, big])
  return <canvas ref={ref} className={big ? 'game-chart-big' : 'game-chart-mini'} aria-label="Chart" />
}

// ---------- stamps: drawn in ink, one glyph per kind of passage
const GLYPHS = {
  sail: 'M-22 12 C-10 22 10 22 24 12 L18 20 H-16 Z M0 10 V-26 L18 6 Z M-3 8 V-18 L-16 6 Z',
  light: 'M-7 22 L-4 -8 H4 L7 22 Z M-6 -8 H6 V-16 H-6 Z M-3 -16 L0 -24 L3 -16 Z M-22 -12 L-9 -12 M9 -12 L22 -12 M-20 -20 L-9 -15 M20 -20 L9 -15',
  anchor: 'M0 -22 a4 4 0 1 0 .1 0 M0 -14 V20 M-10 -6 H10 M-18 6 C-16 18 -6 22 0 20 C6 22 16 18 18 6 L13 9 M-18 6 L-13 9',
  fish: 'M-22 0 C-10 -14 8 -12 16 0 C8 12 -10 14 -22 0 Z M16 0 L26 -9 V9 Z M-12 -2 a1.6 1.6 0 1 0 .1 0',
  flag: 'M-12 24 V-24 M-12 -22 L18 -12 L-12 -2 Z M-20 24 H-4',
  cloud: 'M-20 0 a9 9 0 0 1 10 -10 a11 11 0 0 1 21 2 a8 8 0 0 1 0 16 H-18 a8 8 0 0 1 -2 -8 Z M-10 14 L-14 24 M0 14 L-4 24 M10 14 L6 24',
  ship: 'M-24 6 H24 L18 18 H-18 Z M-8 6 V-8 H8 V6 M-2 -8 V-20 H4 V-8',
  crate: 'M-16 -12 H16 V16 H-16 Z M-16 -12 L16 16 M16 -12 L-16 16 M-20 22 C-12 18 -6 26 0 22 C6 18 12 26 20 22',
  rock: 'M-22 14 L-12 -8 L-2 2 L8 -16 L22 14 Z M-24 22 C-14 18 -8 26 0 22 C8 18 14 26 24 22',
}
const glyphOf = (id) => {
  const w = String(id).toLowerCase()
  return /light|lantern/.test(w) ? 'light' : /race|rally|wednesday/.test(w) ? 'flag' : /squall|wind|header/.test(w) ? 'cloud' : /lane|ferry|ship/.test(w) ? 'ship' : /salvage|flotsam|crate|hat/.test(w) ? 'crate' : /rock|garden|reef/.test(w) ? 'rock' : /fish|village/.test(w) ? 'fish' : /cove|anchor|harbour/.test(w) ? 'anchor' : 'sail'
}
export function Stamp({ id, thump }) {
  const word = String(id).replace(/[-_]/g, ' ')
  return (
    <span className={cx('game-stamp', thump && 'thump')} title={word}>
      <svg viewBox="-50 -50 100 100" aria-hidden="true">
        <circle r="46" fill="none" stroke="currentColor" strokeWidth="3" /><circle r="38" fill="none" stroke="currentColor" strokeWidth="1.2" strokeDasharray="2 3" />
        <path d={GLYPHS[glyphOf(id)]} fill="none" stroke="currentColor" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" />
      </svg>
      <b>{word}</b>
    </span>
  )
}

// burgees: any reward whose name says burgee or pennant can fly from the masthead
const FLAGS = { 'House burgee': ['#14213D', '#F2C230'], 'Salvage pennant': ['#d0683a', '#fbf8f0'], 'Farland pennant': ['#2f6f8f', '#fbf8f0'], 'Racing pennant': ['#c8102e', '#fbf8f0'] }
const isFlag = (k) => /burgee|pennant/i.test(k)
const flagCols = (k) => FLAGS[k] || ['#3f7d3a', '#fbf8f0']
function Burgee({ name, size = 34 }) {
  const [a, b] = flagCols(name)
  return <svg width={size} height={size * 0.66} viewBox="0 0 30 20" aria-hidden="true"><path d="M1 1 L29 10 L1 19 Z" fill={a} stroke="#14213D" strokeWidth="1.2" strokeLinejoin="round" /><path d="M1 7 L12 10 L1 13 Z" fill={b} /></svg>
}

function Panel({ title, onClose, children, wide, tabs, tab, onTab }) {
  return (
    <div className={cx('game-panel', wide && 'wide')} role="dialog" aria-label={title}>
      <div className="game-panel-head">
        {tabs ? <div className="game-tabs" role="tablist">{tabs.map((t) => <button key={t.id} type="button" role="tab" aria-selected={t.id === tab} className={cx(t.id === tab && 'on')} onClick={() => onTab(t.id)}>{t.label}</button>)}</div> : <h2>{title}</h2>}
        <button type="button" className="w3d-btn" onClick={onClose} aria-label="Close">Back to the boat</button>
      </div>
      <div className="game-panel-body">{children}</div>
    </div>
  )
}

const short = (text) => { // a call is a shout: first sentence, a handful of words
  const first = String(text).split(/(?<=[.!?])\s/)[0]
  const w = first.split(/\s+/)
  return w.length > 14 ? w.slice(0, 14).join(' ').replace(/[,;:]$/, '') + '…' : first
}
const KIND = { passage: 'A to B', pickup: 'Pick up', avoid: 'Keep clear', wind: 'Wind', race: 'Race' }
const coarse = () => typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches

// ---------- LEVELS (levels fork): which ropes are yours, and how forgiving the sea is. Functional only: the design thread owns the look.
function Ladder({ game, ctl, asks }) {
  if (!ctl) return null
  const L = game.LEVELS, M = game.MODES, lv = L.find((l) => l.id === ctl.level), md = M.find((m) => m.id === ctl.mode)
  return (
    <div className="game-ladder">
      <div className="game-ladder-row" role="group" aria-label="Control level">
        <span className="lbl">Level</span>
        {L.map((l) => <button key={l.id} type="button" data-level={l.id} className={cx('w3d-btn', ctl.level === l.id && 'on')} aria-pressed={ctl.level === l.id} title={l.text} onClick={() => game.setLevel(l.id)}>{l.name}{asks === l.id ? ' ·' : ''}</button>)}
      </div>
      <div className="game-ladder-row" role="group" aria-label="Sailing mode">
        <span className="lbl">Mode</span>
        {M.map((m) => <button key={m.id} type="button" data-mode={m.id} className={cx('w3d-btn', (m.roam ? ctl.roam : ctl.mode === m.id) && 'on')} aria-pressed={m.roam ? !!ctl.roam : ctl.mode === m.id} title={m.text} onClick={() => game.setMode(m.id)}>{m.name}</button>)}
      </div>
      <p className="game-note"><b>{lv?.name}:</b> {lv?.text} <b>{md?.name}:</b> {md?.text}{asks ? ' This passage asks for ' + (L.find((l) => l.id === asks)?.name || asks) + ' (·); more by hand is always yours to choose.' : ''}</p>
    </div>
  )
}
const KEYHINT = { // the keys of each control; only the ones held at this level are shown
  helm: ['Steer', ['A', 'D']], mainsheet: ['Mainsheet in / ease', ['W', 'S']], reef: ['Reef', ['R']], heave: ['Heave to', ['H']],
  jib: ['Jib sheets port / starboard (both: ease)', ['Q', 'E']], kite: ['Kite up or down / gybe the pole', ['K', 'G']], luff: ['Luff and slow', ['Space']],
}
function KeysNow({ ctl, lit = [] }) {
  if (!ctl) return null
  return <div className="game-keysnow">{ctl.keys.map((k) => <span key={k} className={cx('game-keynow', lit.includes(k) && 'lit')}>{KEYHINT[k][1].map((c) => <kbd key={c}>{c}</kbd>)} {KEYHINT[k][0]}</span>)}</div>
}

// ---------- choosing a passage: the chart of the archipelago, with a pin for each
function Passages({ game, s, current }) {
  const ref = useRef(), base = useRef()
  const [sel, setSel] = useState(() => current || s.quests.find((x) => x.open && !x.done)?.id || s.quests[0]?.id)
  const half = game.map.size / 2
  const pins = []
  for (const x of s.quests) { // pins that would sit on each other are nudged apart
    const q = game.QUESTS.find((k) => k.id === x.id), st = q?.start?.place ? game.map.places[q.start.place] : q?.start || game.map.spawn
    let px = ((st.x + half) / game.map.size) * 100, py = ((st.z + half) / game.map.size) * 100
    for (let n = 0; n < 8 && pins.some((p) => Math.hypot(p.px - px, p.py - py) < 7); n++) { px += 6.5; py -= n % 2 ? 5 : -2 }
    pins.push({ ...x, px: Math.max(5, Math.min(95, px)), py: Math.max(6, Math.min(94, py)), icon: q?.chartIcon || '•', reward: q?.reward })
  }
  useEffect(() => {
    if (!base.current) base.current = chartBase(game.map)
    const cv = ref.current, g = cv.getContext('2d'); cv.width = cv.height = 400
    g.drawImage(base.current, 0, 0, 400, 400)
    g.font = '600 9px "IBM Plex Mono", ui-monospace, monospace'; g.fillStyle = 'rgba(20,33,61,.7)'; g.textAlign = 'center'
    for (const p of Object.values(game.map.places || {})) if (p.name && p.kind !== 'mark') g.fillText(p.name.toUpperCase(), ((p.x + half) / game.map.size) * 400, ((p.z + half) / game.map.size) * 400 + 14)
  }, [game, half])
  const x = pins.find((p) => p.id === sel) || pins[0]
  return (
    <div className="game-pass">
      <div className="game-pass-chart">
        <canvas ref={ref} aria-hidden="true" />
        {pins.map((p) => (
          <button key={p.id} type="button" className={cx('game-pin', p.done && 'done', !p.open && 'locked', p.id === sel && 'on')} style={{ left: p.px + '%', top: p.py + '%' }} onClick={() => setSel(p.id)} aria-label={p.title + (p.done ? ', done' : p.open ? '' : ', not open yet')}>
            {p.done ? '✓' : p.open ? p.icon : '·'}
          </button>
        ))}
      </div>
      {x && (
        <div className="game-pass-card">
          <span className="lbl">{KIND[x.kind] || 'Passage'}{x.done ? ' · in the log' : ''}{x.best ? ' · best ' + fmtT(x.best) : ''}</span>
          <h3>{x.title}</h3>
          <p>{x.open ? x.blurb : 'Not open yet. First: ' + x.requires.join(', ') + '.'}</p>
          {x.reward && <p className="game-pass-reward">{x.done ? <Stamp id={x.reward.stamp} /> : <span className="game-pass-q" aria-hidden="true">?</span>}<span><b>For the log:</b> {x.reward.item || 'a stamp'}</span></p>}
          <Ladder game={game} ctl={s.ctl} asks={game.QUESTS.find((k) => k.id === x.id)?.level || null} />
          <div className="game-reward-btns">
            <button type="button" className="w3d-btn on" disabled={!x.open} onClick={() => game.start(x.id)}>{x.done ? 'Sail it again' : 'Set sail'} →</button>
            <button type="button" className="w3d-btn" onClick={() => game.freeSail()}>Just sail</button>
          </div>
          <ol className="game-pass-list">{pins.map((p) => <li key={p.id} className={cx(p.done && 'done', !p.open && 'locked', p.id === sel && 'on')}><button type="button" onClick={() => setSel(p.id)}>{p.done ? '✓ ' : ''}{p.title}</button></li>)}</ol>
        </div>
      )}
    </div>
  )
}

export default function Hud({ game, ui, actions, look }) {
  const s = useSyncExternalStore(ui.subscribe, ui.get)
  const sv = useSyncExternalStore(store.subscribe, store.load)
  const el = useRef({})
  const r = (k) => (n) => { el.current[k] = n }
  const [arrow, setArrow] = useState(0) // ←/→ keys feed the Helm
  const lever = useRef(false)
  const [touch] = useState(coarse)
  const [hints, setHints] = useState(() => ({ steer: false, sheet: false, look: false, ...(store.load().hints || {}) }))
  const hintsRef = useRef(hints); hintsRef.current = hints
  // LEVELS (levels fork): the keys held just now show for a while whenever the level, the mode or the passage changes
  const [keysOn, setKeysOn] = useState(true)
  const ctlKey = (s.ctl?.level || '') + (s.ctl?.mode || '') + (s.quest?.id || '')
  useEffect(() => { setKeysOn(true); const tm = setTimeout(() => setKeysOn(false), 14000); return () => clearTimeout(tm) }, [ctlKey])
  const [lost, setLost] = useState(false)
  const [muted, setMuted] = useState(() => { try { return localStorage.getItem('ocean-crew-primer:mute') === '1' } catch { return false } })

  useEffect(() => {
    const down = (e) => { if (e.key === 'ArrowLeft') setArrow(-30); if (e.key === 'ArrowRight') setArrow(30) }
    const up = (e) => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') setArrow(0) }
    addEventListener('keydown', down); addEventListener('keyup', up)
    return () => { removeEventListener('keydown', down); removeEventListener('keyup', up) }
  }, [])

  // ---- crew calls: short tags, one at a time, three seconds each
  const [call, setCall] = useState(null)
  const queue = useRef([]), showing = useRef(false), seen = useRef(null)
  useEffect(() => {
    if (!s.say || seen.current === s.say.id) return
    seen.current = s.say.id
    queue.current.push({ id: s.say.id, who: s.say.who, text: short(s.say.text) })
    if (queue.current.length > 3) queue.current.splice(0, queue.current.length - 3)
    const pump = () => {
      const n = queue.current.shift()
      if (!n) { showing.current = false; setCall(null); return }
      showing.current = true; setCall(n); setTimeout(pump, 3000)
    }
    if (!showing.current) pump()
  }, [s.say])

  // ---- leaving the tab stops the passage clock; the save is written at once; a lost picture says so
  useEffect(() => {
    const vis = () => { if (document.hidden) { game._wasRunning = game.running; game.running = false; store.flush?.() } else if (game._wasRunning) { game.running = true } }
    const hide = () => store.flush?.()
    const cv = game.world.canvas
    const gone = (e) => { e.preventDefault(); setLost(true) }, back = () => setLost(false)
    document.addEventListener('visibilitychange', vis); addEventListener('pagehide', hide)
    cv?.addEventListener('webglcontextlost', gone); cv?.addEventListener('webglcontextrestored', back)
    return () => { document.removeEventListener('visibilitychange', vis); removeEventListener('pagehide', hide); cv?.removeEventListener('webglcontextlost', gone); cv?.removeEventListener('webglcontextrestored', back) }
  }, [game])

  // ---- the burgee she flies: a small flag at the masthead, streaming with the apparent wind
  useEffect(() => {
    const name = sv.burgee
    if (!name || !game.world.boat?.anchor) return
    const [a] = flagCols(name), world = game.world
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0, 0.55, 0, 0, 0.275, 1.25], 3))
    const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: a, side: THREE.DoubleSide }))
    world.scene.add(mesh)
    const v = new THREE.Vector3()
    const off = world.onTick((dt, t) => {
      const p = world.boat.anchor('masthead', v)
      if (!p) { mesh.visible = false; return }
      mesh.visible = true; mesh.position.copy(p); mesh.position.y += 0.15
      const aw = ((game.boat.heading + (game.boat.awa || game.boat.twa) + 180) * Math.PI) / 180
      mesh.rotation.y = Math.PI - aw + Math.sin(t * 9) * 0.12
    }, ORDER.spots)
    return () => { off(); world.scene.remove(mesh); geo.dispose(); mesh.material.dispose() }
  }, [game, sv.burgee])

  useEffect(() => {
    const world = game.world, m = {}, last = {}
    let lever0 = null, beepT = 0, az0 = null
    const put = (k, v) => { if (last[k] !== v && el.current[k]) { last[k] = v; el.current[k].textContent = v } }
    const used = (k) => { if (hintsRef.current[k]) return; const n = { ...hintsRef.current, [k]: true }; hintsRef.current = n; setHints(n); store.save({ hints: n }) }
    return world.onTick((dt) => {
      const e = el.current, b = game.boat, sa = game.sailing, w = world.wind, st = world.boat.state
      // first-run hints go the moment the thing is done
      if (Math.abs(st.rudder) > 4) used('steer')
      if (sa.ctl.assists.mainsheet !== 'manual') lever0 = null; else if (lever0 == null) lever0 = sa.lever; else if (Math.abs(sa.lever - lever0) > 0.06) used('sheet')
      { const v = b.vmgMark ?? Math.abs(b.vmg || 0); put('vmg', (v >= 0 ? '' : '−') + Math.abs(v).toFixed(1)) }
      const az = world.cam?.v?.az; if (az0 == null) az0 = az; else if (world.cam?.dragged && Math.abs(az - 180) > 12) used('look')
      put('speed', Math.abs(b.speed).toFixed(1))
      put('pos', b.pointOfSail + (b.pointOfSail === 'in irons' ? '' : ' · ' + b.tack + ' tack'))
      put('wind', Math.round(w.kn) + ' kn ' + compass(w.from))
      put('hdg', String(Math.round(b.heading)).padStart(3, '0') + '°')
      if (e.ring) e.ring.style.transform = `rotate(${-b.heading}deg)`
      if (e.windg) e.windg.style.transform = `rotate(${b.twa}deg)`
      // trim: −1 luffing … +1 stalled
      const t = Math.max(-1, Math.min(1, sa.trim))
      if (e.needle) e.needle.style.left = 50 + t * 46 + '%'
      const state = b.pointOfSail === 'in irons' ? 'irons' : t < -0.25 ? 'luff' : t > 0.3 ? 'stall' : 'good'
      const mine = sa.ctl.assists.mainsheet === 'manual'; if (last.mine !== mine) { last.mine = mine; last.trim = null }
      if (last.trim !== state && e.trim) {
        last.trim = state; e.trim.dataset.state = state
        e.trimText.textContent = state === 'irons' ? 'Too close to the wind: steer away' : state === 'luff' ? (last.mine ? 'Flapping: sheet in' : 'Flapping: steer off the wind') : state === 'stall' ? (last.mine ? 'Over-sheeted: ease' : 'The crew are easing') : 'Sails drawing'
      }
      if (e.lever && !lever.current) e.lever.value = sa.lever
      // depth: shows under 6 m, red under 3 m, and the beep quickens as the bottom comes up
      const dz = b.depth < 3 ? 'red' : b.depth < 6 ? 'amber' : ''
      if (last.dz !== dz && e.depthBox) { last.dz = dz; e.depthBox.hidden = !dz; e.depthBox.dataset.zone = dz }
      if (dz) {
        put('depth', Math.max(0, b.depth).toFixed(1))
        beepT -= dt
        if (beepT <= 0 && b.depth < 4.5) { beepT = 0.18 + Math.max(0, b.depth - 1.5) * 0.3; world.audio?.play('click', { gain: 0.7, rate: 1.4 + Math.max(0, 4.5 - b.depth) * 0.25 }) }
      }
      const heel = Math.round(Math.abs(b.heel))
      put('heel', heel + '°')
      if (e.heelg) e.heelg.style.transform = `rotate(${Math.max(-45, Math.min(45, b.heel))}deg)`
      if (e.heelBox) { const hot = heel > 28 ? '1' : ''; if (last.hot !== hot) { last.hot = hot; e.heelBox.dataset.hot = hot } }
      put('reef', b.reef ? b.reef + (b.reef > 1 ? ' reefs' : ' reef') : 'Full sail')
      // the objective
      const p = game.markerScreen(m)
      if (e.objg) {
        const has = !!game._marker
        if (last.obj !== has) { last.obj = has; e.objg.style.display = has ? '' : 'none' }
        if (has) {
          const brg = game.bearingTo(game._marker.target), rel = ((brg - b.heading + 540) % 360) - 180
          e.objg.style.transform = `rotate(${rel}deg)`
          const up = Math.abs(((brg - w.from + 540) % 360) - 180) < 40 && game.dist(game._marker.target) > 60
          if (last.up !== up && e.upwind) { last.up = up; e.upwind.hidden = !up }
        } else if (last.up && e.upwind) { last.up = false; e.upwind.hidden = true }
      }
      if (e.ptr) {
        if (!p) { if (!e.ptr.hidden) e.ptr.hidden = true }
        else {
          if (e.ptr.hidden) e.ptr.hidden = false
          let x = p.x, y = p.y
          const off = p.behind || x < 0.04 || x > 0.96 || y < 0.1 || y > 0.9
          if (p.behind) { x = 1 - x; y = 0.92 }
          const mx = window.innerWidth < 520 ? 0.26 : 0.08
          x = Math.max(mx, Math.min(1 - mx, x)); y = Math.max(0.2, Math.min(0.8, y))
          { const W = e.ptr.offsetParent?.clientWidth || 0, hw = e.ptr.offsetWidth / 2 + 12 // the tag stays whole inside the chart's neat line
            e.ptr.style.left = W > hw * 2 ? Math.min(W - hw, Math.max(hw, x * W)) + 'px' : x * 100 + '%'; e.ptr.style.top = y * 100 + '%' }
          e.ptr.dataset.off = off ? '1' : ''
          // time to go at the speed she is actually making towards it
          const brg = game.bearingTo(game._marker.target), vmg = Math.abs(b.speed) * 0.5144 * Math.cos(((brg - b.heading) * Math.PI) / 180)
          const eta = vmg > 0.4 ? p.dist / vmg : null
          put('ptrText', (p.label ? p.label + ' · ' : '') + (p.dist > 1852 ? (p.dist / 1852).toFixed(1) + ' nm' : Math.round(p.dist / 10) * 10 + ' m') + (eta && eta < 3600 && p.dist > 40 ? ' · ' + (eta < 90 ? Math.round(eta / 5) * 5 + ' s' : Math.round(eta / 60) + ' min') : ''))
          if (off && e.ptrArrow) { const ang = Math.atan2((p.behind ? 1 - p.y : p.y) - 0.5, (p.behind ? 1 - p.x : p.x) - 0.5); e.ptrArrow.style.transform = `rotate(${ang}rad)` }
        }
      }
    }, ORDER.spots)
  }, [game])

  const q = s.quest
  const race = s.race
  const panel = s.panel
  const held = (k) => !!s.ctl?.keys.includes(k) // LEVELS (levels fork): is this control in the player's hands at this level
  const TABS = [{ id: 'passages', label: 'Passages' }, { id: 'chart', label: 'Chart' }, { id: 'log', label: 'Logbook' }, { id: 'settings', label: 'Settings' }]
  const flags = Object.entries(sv.items).filter(([k, n]) => n > 0 && isFlag(k)).map(([k]) => k)
  const bottles = Object.entries(sv.items).filter(([k, n]) => n > 0 && /bottle/i.test(k)).length
  const cargo = Object.entries(sv.items).filter(([k, n]) => n > 0 && !isFlag(k) && !/bottle/i.test(k))
  const flipSound = () => { const mm = !muted; setMuted(mm); try { localStorage.setItem('ocean-crew-primer:mute', mm ? '1' : '0') } catch { /* private mode */ } if (game.world.audio) game.world.audio.muted = mm }
  const pre = race?.state === 'pre'
  return (
    <>
      {panel !== 'passages' && <Slot name="title"><SheetTitle quest={q ? game.QUESTS.find((k) => k.id === q.id) : null} n={q ? game.QUESTS.findIndex((k) => k.id === q.id) + 1 : 0} of={game.QUESTS.length} next={s.next} /></Slot>}
      <Slot name="goal">
      {q && !s.reward && (
        <Goal key={q.id} title={q.goal} checks={s.checks} done={s.met} hold={3600} doneText="Passage made.">
          {race && !pre && <div className="game-race"><b>{race.state === 'done' ? 'Finished' : fmtT(race.time)}</b><span className="game-race-pos">{race.position}<small>/{race.of}</small></span><span>mark {Math.min(race.leg + 1, race.total)} of {race.total}</span>{race.best != null && <span>best {fmtT(race.best)}</span>}</div>}
        </Goal>
      )}
      {!q && !s.reward && <div className="w3d-hint w3d-at-tc game-free"><span className="w3d-hint-dot" aria-hidden="true" />{s.next ? `Free sailing. Next: ${s.next.title}. Sail to its beacon, or just explore.` : 'Free sailing. The menu has passages for you.'}</div>}
      </Slot>
      {pre && <div className="game-count" role="timer"><small>Start in</small><b key={race.clock}>{race.clock}</b><span>Be near the line, not over it</span></div>}

      <Slot name="tools">
      <div className="game-top">
        <button type="button" className="game-menu-btn" onClick={() => actions.panel('passages')} aria-label="Menu: passages, chart, logbook, settings"><span aria-hidden="true">☰</span><span className="game-menu-t">Chart &amp; log</span><kbd>P</kbd></button>
        <button type="button" className="game-menu-btn" onClick={actions.full} aria-label="Full screen"><span aria-hidden="true">⛶</span></button>
      </div>
      </Slot>

      <div className="game-rose" aria-hidden="true">
        <svg viewBox="-60 -60 120 120">
          <g ref={r('ring')} className="game-rose-ring">
            <circle r="52" fill="none" stroke="currentColor" strokeWidth="1.5" />
            {[0, 45, 90, 135, 180, 225, 270, 315].map((a) => <line key={a} x1="0" y1="-52" x2="0" y2={a % 90 ? -47 : -44} stroke="currentColor" strokeWidth={a % 90 ? 1 : 2} transform={`rotate(${a})`} />)}
            <text y="-33" textAnchor="middle" fontSize="11" fontWeight="700">N</text>
          </g>
          <g ref={r('windg')} className="game-rose-wind">
            <path d="M0 0 L-36 -43 A56 56 0 0 1 36 -43 Z" fill="#d0683a" opacity=".22" />
            <path d="M0 -58 V-30 M-6 -38 L0 -28 L6 -38" fill="none" stroke="#2f6f8f" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
          </g>
          <g ref={r('objg')} className="game-rose-obj" style={{ display: 'none' }}>
            <path d="M0 -6 V-40" stroke="#14213D" strokeWidth="1.5" strokeDasharray="3 3" fill="none" />
            <circle cy="-46" r="5.5" fill="#F2C230" stroke="#14213D" strokeWidth="1.5" />
          </g>
          <path d="M0 -22 C8 -8 8 10 5 20 H-5 C-8 10 -8 -8 0 -22 Z" fill="currentColor" />
        </svg>
        <div className="game-rose-text"><b ref={r('wind')}>12 kn</b><span ref={r('pos')} /><em ref={r('upwind')} hidden>Mark is upwind: zig-zag to it</em></div>
      </div>

      <div className="game-inst">
        <div className="game-speed"><b ref={r('speed')}>0.0</b><small>kn</small></div>
        <div className="game-small" title="Knots made good toward the mark (along the wind when nothing is marked)"><span>VMG <b ref={r('vmg')}>0.0</b></span><span className="game-lvl">{s.ctl ? game.LEVELS.find((l) => l.id === s.ctl.level)?.name + ' · ' + game.MODES.find((m) => m.id === s.ctl.mode)?.name : ''}</span></div>
        <div className="game-small">
          <span ref={r('hdg')} />
          <span ref={r('heelBox')} className="game-heel"><svg viewBox="-12 -12 24 16" width="22" height="15" aria-hidden="true"><path d="M-11 3 H11" stroke="currentColor" strokeWidth="1" opacity=".5" /><g ref={r('heelg')} className="game-heel-g"><path d="M0 2 V-11 M-5 2 H5 L3 4 H-3 Z" stroke="currentColor" strokeWidth="1.6" fill="currentColor" strokeLinejoin="round" /></g></svg><span ref={r('heel')} /></span>
          <span ref={r('reef')} />
        </div>
        <div ref={r('depthBox')} className="game-depth" hidden><small>DEPTH</small> <b ref={r('depth')} /> m</div>
      </div>

      <div ref={r('trim')} className="game-trim" data-state="good">
        <div className="game-trim-bar"><i className="l" /><i className="g" /><i className="s" /><span ref={r('needle')} className="game-trim-needle" /></div>
        <div className="game-trim-ends"><span>flapping</span><span ref={r('trimText')}>Sails drawing</span><span>stalled</span></div>
      </div>

      <div ref={r('ptr')} className="game-ptr" hidden><span ref={r('ptrArrow')} className="game-ptr-arrow" aria-hidden="true">➤</span><span ref={r('ptrText')} /></div>

      <Helm at="bl" value={arrow} />
      <label className="game-lever" hidden={!held('mainsheet')} style={held('mainsheet') ? undefined : { display: 'none' }}>
        <span className="w3d-lbl">Main</span>
        <span className="game-lever-end">in</span>
        <input ref={r('lever')} type="range" min="0" max="1" step="0.01" defaultValue="0.6" orient="vertical" aria-label="Sheet: up is in, down is eased"
          onPointerDown={() => { lever.current = true }} onPointerUp={() => { lever.current = false }} onPointerCancel={() => { lever.current = false }}
          onInput={(e) => { game.sailing.lever = parseFloat(e.target.value) }} />
        <span className="game-lever-end">ease</span>
      </label>
      {touch && (
        <div className="game-btns">
          {held('reef') && <button type="button" className="game-round" onClick={actions.reef} aria-label="Reef in or shake out">Reef</button>}
          {held('heave') && <button type="button" className="game-round" onClick={actions.heave} aria-label="Heave to, or sail on">Heave</button>}
          {held('jib') && ['jibP', 'jibS'].map((k) => <button key={k} type="button" className="game-round" aria-label={(k === 'jibP' ? 'Port' : 'Starboard') + ' jib sheet: hold'} onPointerDown={() => { game.input[k] = true }} onPointerUp={() => { game.input[k] = false }} onPointerLeave={() => { game.input[k] = false }} onPointerCancel={() => { game.input[k] = false }}>{k === 'jibP' ? 'Jib P' : 'Jib S'}</button>)}
          {held('kite') && <button type="button" className="game-round" onClick={actions.kite} aria-label="Spinnaker: hoist or drop">Kite</button>}
          <button type="button" className="game-round" aria-label="Luff up and slow down: hold" onPointerDown={() => { game.input.brake = true }} onPointerUp={() => { game.input.brake = false }} onPointerLeave={() => { game.input.brake = false }} onPointerCancel={() => { game.input.brake = false }}>Luff</button>
          <button type="button" className="game-round" onClick={actions.cam} aria-label="Change the view">View</button>
        </div>
      )}

      {/* first run: three ghost hints, each gone the moment it has been done, and never back */}
      {/* LEVELS (levels fork): the keys you hold just now, for a while after they change; and the handover */}
      {!panel && !s.reward && !touch && (keysOn || s.handover) && <KeysNow ctl={s.ctl} lit={s.handover?.lit} />}
      {!panel && !s.reward && s.handover && (
        <div className="game-handover" role="status"><span className="lbl">Handed to you · {s.handover.name}</span><b>{s.handover.text}</b>
          <span>{s.handover.lit.map((k) => <span key={k} className="game-keynow lit">{touch ? null : KEYHINT[k][1].map((c) => <kbd key={c}>{c}</kbd>)} {KEYHINT[k][0]}</span>)} · use it once</span></div>
      )}
      {!panel && !s.reward && !(hints.steer && (hints.sheet || !held('mainsheet')) && hints.look) && (
        <div className="game-hints" aria-hidden="true">
          {!hints.steer && <div className="game-hintcap steer">{touch ? <><i>◀ ▶</i> drag the wheel to steer</> : <><kbd>A</kbd><kbd>D</kbd> steer</>}</div>}
          {!hints.sheet && held('mainsheet') && <div className="game-hintcap sheet">{touch ? <>sheet in ▲ ease ▼</> : <><kbd>W</kbd> sheet in <kbd>S</kbd> ease</>}</div>}
          {!hints.look && <div className="game-hintcap look">{touch ? 'drag the sea to look round' : 'drag to look round'}</div>}
        </div>
      )}
      <div className="game-rotate" aria-hidden="true">Turn the phone sideways for a wider sea</div>

      <Slot name="mini"><div className="game-mini" onClick={() => actions.panel('chart')}><Chart game={game} /><span className="lbl">Plan of the archipelago</span></div></Slot>

      <SheetNotes game={game} s={s} />
      <Slot name="call">{call && <div key={call.id} className="game-call" role="status"><b>{call.who}</b>{call.text}</div>}</Slot>
      <div className="game-toasts" role="status">{s.toasts.map((t) => <div key={t.id} className="game-toast">{t.text}</div>)}</div>

      {s.reward && (
        <div className="game-reward" role="dialog" aria-label="Passage made">
          <div className="game-reward-card">
            <div className="game-logpage">
              <div className="lbl">LOGBOOK · PASSAGE MADE</div>
              <h2>{s.reward.title}</h2>
              {s.reward.stamp && <Stamp id={s.reward.stamp} thump />}
              <p>{s.reward.text}</p>
              {s.reward.story && <p className="game-reward-story">{s.reward.story}</p>}
              <p className="game-reward-line">{race?.state === 'done' ? `Finished ${race.position} of ${race.of} in ${fmtT(race.time)}${race.best != null ? ' · your best ' + fmtT(race.best) : ''} · ` : ''}{fmtT(s.reward.secs)} under way · {s.reward.tacks} tack{s.reward.tacks === 1 ? '' : 's'} · {s.reward.gybes} gybe{s.reward.gybes === 1 ? '' : 's'} · {s.reward.bumps ? s.reward.bumps + (s.reward.bumps === 1 ? ' bump' : ' bumps') : 'not a scratch'}{s.reward.was != null && !race ? (s.reward.secs < s.reward.was ? ' · your quickest yet (was ' + fmtT(s.reward.was) + ')' : ' · your quickest ' + fmtT(s.reward.was)) : ''}</p>
              {s.reward.item && <p className="game-reward-item">{isFlag(s.reward.item) && <Burgee name={s.reward.item} />}<span>Aboard: <b>{s.reward.item}</b></span>{isFlag(s.reward.item) && <button type="button" className="w3d-btn" onClick={() => store.save({ burgee: s.reward.item })}>{sv.burgee === s.reward.item ? 'Flying' : 'Fly it'}</button>}</p>}
            </div>
            <div className="game-reward-btns">
              {s.reward.next && <button type="button" className="w3d-btn on" onClick={() => game.start(s.reward.next.id)}>Next: {s.reward.next.title} →</button>}
              <button type="button" className="w3d-btn" onClick={() => game.freeSail()}>Keep sailing</button>
              <button type="button" className="w3d-btn" onClick={() => { ui.set({ reward: null }); actions.panel('passages') }}>All passages</button>
            </div>
          </div>
        </div>
      )}

      {panel === 'passages' && <Overview game={game} s={s} look={look} current={q?.id} tabs={TABS} onTab={(t) => ui.set({ panel: t })} onClose={() => actions.panel(null)} extra={(id) => <Ladder game={game} ctl={s.ctl} asks={game.QUESTS.find((k) => k.id === id)?.level || null} />} />}
      {panel && panel !== 'passages' && (
        <Panel title="Menu" onClose={() => actions.panel(null)} wide tabs={TABS} tab={panel} onTab={(t) => ui.set({ panel: t })}>
          {panel === 'chart' && <><Chart game={game} big /><p className="game-note">Dotted orange: your track. Yellow ring: where you are bound. Fine blue lines from an upwind mark: the laylines, the two courses that just fetch it. Pale water is shallow.</p></>}
          {panel === 'log' && (
            <div className="game-logpage">
              <div className="game-stamps">{sv.stamps.length ? sv.stamps.map((id) => <Stamp key={id} id={id} />) : <p className="game-note">No stamps yet. Every passage made leaves one here.</p>}</div>
              <p className="game-logline">{sv.miles.toFixed(1)} nm sailed · {Object.keys(sv.done).length} of {game.QUESTS.length} passages · {bottles} bottle{bottles === 1 ? '' : 's'} found · {sv.scrapes} scrape{sv.scrapes === 1 ? '' : 's'} on the keel</p>
              {flags.length > 0 && (
                <div className="game-flags"><span className="lbl">Fly from the masthead</span>
                  {flags.map((k) => <button key={k} type="button" className={cx('game-flag', sv.burgee === k && 'on')} aria-pressed={sv.burgee === k} onClick={() => store.save({ burgee: sv.burgee === k ? null : k })}><Burgee name={k} />{k}</button>)}
                </div>
              )}
              {cargo.length > 0 && <p className="game-logline">Aboard: {cargo.map(([k, n]) => (n > 1 ? n + ' × ' : '') + k).join(', ')}</p>}
              <ol className="game-log">{[...sv.log].reverse().slice(0, 14).map((l, i) => <li key={i}>{l.text}</li>)}</ol>
            </div>
          )}
          {panel === 'settings' && (
            <div className="game-settings">
              <Ladder game={game} ctl={s.ctl} asks={s.ctl?.questLevel} />
              <button type="button" className={cx('w3d-btn', sv.avoid !== false && 'on')} aria-pressed={sv.avoid !== false} onClick={() => { store.save({ avoid: sv.avoid === false }); game.setMode(game.mode) }}>Cruise: steer off shoals for me: {sv.avoid !== false ? 'on' : 'off'}</button>
              <button type="button" className={cx('w3d-btn', !muted && 'on')} aria-pressed={!muted} onClick={flipSound}>Sound: {muted ? 'off' : 'on'}</button>
              <button type="button" className={cx('w3d-btn', s.deck && 'on')} onClick={actions.cam}>View: {s.deck ? 'from the helm' : 'chase'}</button>
              <button type="button" className="w3d-btn" onClick={actions.full}>Full screen</button>
              <QualityButton />
              <button type="button" className="w3d-btn" onClick={() => { const n = { steer: false, sheet: false, look: false }; setHints(n); store.save({ hints: n }); actions.panel(null) }}>Show the first hints again</button>
              <table className="game-keys"><tbody>
                {(s.ctl?.keys || []).map((k) => <tr key={k}><th>{KEYHINT[k][0]}</th><td>{KEYHINT[k][1].map((c) => <kbd key={c}>{c}</kbd>)}{k === 'helm' ? <> or <kbd>←</kbd> <kbd>→</kbd>, the wheel, or a gamepad stick</> : k === 'mainsheet' ? ', or the lever' : null}</td></tr>)}
                <tr><th>Next level</th><td><kbd>T</kbd></td></tr>
                <tr><th>View</th><td><kbd>C</kbd>, drag to look round, wheel or pinch to zoom</td></tr>
                <tr><th>Chart, log, menu</th><td><kbd>M</kbd> <kbd>L</kbd> <kbd>P</kbd>, <kbd>Esc</kbd> to close</td></tr>
              </tbody></table>
              <a className="w3d-btn" href="#/">← Back to the lessons</a>
            </div>
          )}
        </Panel>
      )}
      {lost && <div className="game-lost" role="alert"><b>The picture was lost.</b> Your log is saved. <button type="button" className="w3d-btn on" onClick={() => location.reload()}>Reload</button></div>}
    </>
  )
}
