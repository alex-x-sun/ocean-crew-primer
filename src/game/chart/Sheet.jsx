// The chart sheet: the game page laid out as one sheet of a paper chart (see sheet.css).
//
//   <SheetFrame>…the 3D stage…</SheetFrame>   the page: ink frame, wordmark, the margin column, the chart panel's neat line
//   <Slot name="goal">…</Slot>                 renders its children into a place on the sheet ('title' | 'goal' | 'call' | 'mini' | 'tools' | 'kicker').
//                                              The margin places only exist on wide screens: elsewhere (or with wide={false} never) the
//                                              children render where they are written, i.e. over the chart, as before.
//   <SheetTitle quest={…} />                   the title block for the margin
//   useSheetClip(world, look)                  keeps the look's sea clipped to the chart panel
import { useEffect, useState, useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'
import { cardOf } from './cards.js'
import { Sym } from './symbols.jsx'

const WIDE = '(min-width: 1024px) and (min-height: 560px)'
const mq = typeof matchMedia === 'function' ? matchMedia(WIDE) : null
const subWide = (f) => { mq?.addEventListener('change', f); return () => mq?.removeEventListener('change', f) }
export const useWide = () => useSyncExternalStore(subWide, () => !!mq?.matches, () => true)

const MARGIN = { title: 1, goal: 1, call: 1, mini: 1, notes: 1 } // places that live in the margin column

export function Slot({ name, children }) {
  const wide = useWide()
  const [el, setEl] = useState(null)
  useEffect(() => { setEl(document.getElementById('cs-slot-' + name)) }, [name, wide])
  if (MARGIN[name] && !wide) return name === 'title' || name === 'mini' ? null : children // no margin on a small screen: orders and calls go on the chart, the rest is in the menu
  return el ? createPortal(children, el) : MARGIN[name] ? null : children
}

const KIND = { passage: 'Passage', pickup: 'Pick up', avoid: 'Keep clear', wind: 'Wind', race: 'Race' }
const LEVEL = { helm: 'Helm', trim: 'Trim', reef: 'Reef', foredeck: 'Foredeck' }

/** The title block: what this passage is, in the three lines of its departure card. `quest` is the QUESTS entry (or null when free sailing). */
export function SheetTitle({ quest, n, of, next }) {
  if (!quest) return (
    <div className="cs-title">
      <span className="lbl">Free sailing</span>
      <h1 className="cs-h1">The chart is yours</h1>
      <p className="cs-blurb">{next ? `No orders. Sail where you like, or make for the beacon: ${next.title}.` : 'No orders. Sail where you like.'}</p>
    </div>
  )
  const card = cardOf(quest.id)?.en
  return (
    <div className="cs-title">
      <span className="lbl">{n ? `Passage ${n}${of ? ' of ' + of : ''} · ` : ''}{LEVEL[quest.level] || KIND[quest.kind] || 'Passage'}</span>
      <h1 className="cs-h1">{quest.title}</h1>
      {card ? (
        <ul className="cs-plan">
          <li><span className="lbl">Where to</span><b>{card.to}</b></li>
          <li><span className="lbl">You gain</span><b>{card.gain}</b></li>
          <li><span className="lbl">Keep clear</span><b>{card.avoid}</b></li>
        </ul>
      ) : quest.blurb ? <p className="cs-blurb">{quest.blurb}</p> : null}
    </div>
  )
}

const RULE = { 'port-starboard': 'port tack gives way to starboard', 'windward-leeward': 'the windward boat keeps clear', overtaking: 'the overtaking boat keeps clear', 'power-sail': 'power gives way to sail' }
const mmss = (t) => Math.floor(Math.max(0, t) / 60) + ':' + String(Math.floor(Math.max(0, t) % 60)).padStart(2, '0')
const Bar = ({ v }) => <i className="cs-bar" aria-hidden="true"><i style={{ width: Math.round(Math.max(0, Math.min(1, v)) * 100) + '%' }} /></i>

/** What she carries and who has right of way, as notes on the sheet (ui.cargo, ui.encounter); also tells the sheet when fog is down. */
export function SheetNotes({ game, s }) {
  const c = s.cargo, e = s.encounter
  useEffect(() => {
    if (!game?.world) return
    let was = null
    const off = game.world.onTick(() => { const on = (game.fog?.density || 0) > 0.3; if (on !== was) { was = on; document.documentElement.classList.toggle('cs-fog', on) } })
    return () => { off?.(); document.documentElement.classList.remove('cs-fog') }
  }, [game])
  if (!c && !e) return null
  let line = null, bar = null, bad = false
  if (c) {
    if (c.trait === 'fragile') { { const per = c.per > 1 ? c.per : 1, f = (n) => { const v = n / per; return Number.isInteger(v) ? v : v.toFixed(1) }; line = <><b>{f(c.left)}</b> of {f(c.count)}{c.unit ? ' ' + c.unit : ''} whole</> }; bar = c.left / Math.max(1, c.count); bad = c.left < c.count }
    else if (c.trait === 'perishable') { line = <>Fresh: <b>{Math.round((c.freshness ?? 1) * 100)}%</b></>; bar = c.freshness ?? 1; bad = bar < 0.5 }
    else if (c.trait === 'passenger') { line = <>At ease: <b>{Math.round((c.comfort ?? 1) * 100)}%</b>{c.timeLeft != null ? <> · {c.timeLeft > 0 ? mmss(c.timeLeft) + ' in hand' : 'late'}</> : null}</>; bar = c.comfort ?? 1; bad = bar < 0.5 }
    else if (c.trait === 'tow') line = c.towing ? 'In tow astern' : 'Not yet made fast'
    else line = 'Deep laden: slow to gather way'
  }
  return (
    <Slot name="notes">
      <div className="cs-notes">
        {c && <div className={'cs-note' + (bad ? ' bad' : '')}><span className="lbl">Aboard · {c.name}</span><p>{line}</p>{bar != null && <Bar v={bar} />}</div>}
        {e && <div className={'cs-note rule ' + (e.youAre === 'give-way' ? 'give' : 'stand')} role="status"><span className="lbl">{e.name}</span><p><b>{e.youAre === 'give-way' ? 'You keep clear' : 'Hold your course'}</b>: {RULE[e.rule] || e.rule}</p></div>}
      </div>
    </Slot>
  )
}

export function SheetFrame({ children }) {
  return (
    <div className="game-root cs">
      {/* shared ink patterns */}
      <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true">
        <defs>
          <pattern id="cs-nogo" width="3.2" height="3.2" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="3.2" stroke="#a3327a" strokeWidth="1" /></pattern>
        </defs>
      </svg>
      <div className="cs-frame" aria-hidden="true" />
      <header className="cs-head">
        <a className="cs-word" href="#/" aria-label="Back to the lessons">Ocean Crew <i>Primer</i></a>
        <span className="lbl cs-sheetno">Go sailing · Sheet 1 · Home waters</span>
        <div className="cs-head-r" id="cs-slot-tools" />
      </header>
      <aside className="cs-side">
        <div id="cs-slot-title" />
        <div id="cs-slot-goal" className="cs-orders" />
        <div id="cs-slot-notes" className="cs-notes-slot" />
        <div id="cs-slot-call" className="cs-calls" />
        <div id="cs-slot-mini" className="cs-inset" />
      </aside>
      <div className="cs-chart" id="cs-chart" aria-hidden="true">
        <span className="cs-coord cs-coord-t">1°18′W</span>
        <span className="cs-coord cs-coord-l">50°46′N</span>
      </div>
      {children}
    </div>
  )
}

/** Keep the sea inside the chart panel's neat line (boats and islands may stand out over the margin). */
export function useSheetClip(world, look) {
  useEffect(() => {
    if (!world || !look) return
    const panel = document.getElementById('cs-chart')
    const fit = () => {
      const cv = world.canvas
      if (!panel || !cv) return
      const a = panel.getBoundingClientRect(), b = cv.getBoundingClientRect()
      look.setClip(a.left - b.left + 5, a.top - b.top + 5, a.width - 10, a.height - 10)
    }
    fit()
    const ro = new ResizeObserver(fit)
    if (panel) ro.observe(panel)
    if (world.canvas) ro.observe(world.canvas)
    addEventListener('resize', fit)
    return () => { ro.disconnect(); removeEventListener('resize', fit); look.setClip(null) }
  }, [world, look])
}

export { Sym }
