// Choosing a passage on the chart itself. The camera climbs until the sea is a printed sheet (the look's `alive`
// goes to 0: no waves, only graticule, soundings and coast), each passage is a chart symbol on it, and casting
// off brings the camera down onto the boat while the ink starts to move.
//
//   <Overview game={game} s={uiState} look={look} current={questId} tabs={…} onTab={…} onClose={…} />
//
// It pauses the boat while open. Game.jsx must leave the camera alone while game.overview is set, and on
// game.swoop fly to the chase view instead of cutting (see the patch notes in chart/README.md).
import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { ORDER } from '../../world/const.js'
import { cardOf } from './cards.js'
import { Sym } from './symbols.jsx'
import { Slot, useWide } from './Sheet.jsx'

const cx = (...a) => a.filter(Boolean).join(' ')
const SYMBOL = { passage: 'pier', pickup: 'bottle', avoid: 'reef', wind: 'squall', race: 'race' }
const fmtT = (s) => (s == null ? '' : Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0'))

export function Overview({ game, s, look, current, tabs, onTab, onClose, extra }) {
  const world = game.world, map = game.map
  const wide = useWide()
  const [sel, setSel] = useState(() => current || s.quests.find((x) => x.open && !x.done)?.id || s.quests[0]?.id)
  const pinEls = useRef({}), boatEl = useRef(null), started = useRef(false)

  // the passages come in chapters (a season each); the sheet shows one chapter's marks at a time
  const chapters = useMemo(() => {
    const list = game.QUESTS.chapters || []
    return list.map((c) => { const qs = s.quests.filter((q) => q.chapter === c.id); return { id: c.id, season: String(c.title).split(':')[0], job: String(c.title).split(':')[1]?.trim() || '', n: qs.length, done: qs.filter((q) => q.done).length, open: qs.some((q) => q.open) } }).filter((c) => c.n)
  }, [s.quests, game])
  const [chap, setChap] = useState(() => s.quests.find((q) => q.id === sel)?.chapter || null)

  // where each passage is marked: its start, fanned out where several share a harbour
  const pins = useMemo(() => {
    const out = [], at = new Map()
    for (const x of s.quests) {
      if (chapters.length > 1 && chap && x.chapter !== chap) continue
      const q = game.QUESTS.find((k) => k.id === x.id), st = q?.start?.place ? map.places[q.start.place] : q?.start || map.spawn
      const key = Math.round(st.x / 60) + ':' + Math.round(st.z / 60), n = at.get(key) || 0
      at.set(key, n + 1)
      out.push({ ...x, x: st.x, z: st.z, n, symbol: cardOf(x.id)?.symbol || SYMBOL[q?.kind] || 'buoy', reward: q?.reward })
    }
    for (const p of out) p.of = at.get(Math.round(p.x / 60) + ':' + Math.round(p.z / 60))
    return out
  }, [s.quests, game, map, chap, chapters.length])

  // ---- up to the chart, and back down
  useEffect(() => {
    const cam = world.cam, v = cam.v
    const saved = { frame: v.frame, target: [v.tx, v.ty, v.tz], az: v.az, el: v.el, r: v.r, fov: v.fov, ...cam.lim }
    const was = { running: game.running, moving: world.boat.moving, sim: world.sim.active, follow: cam.follow, orbit: cam.orbit, reach: look?.reach }
    game.overview = true; game.running = false; world.boat.moving = false; world.sim.active = false
    document.documentElement.classList.add('cs-overview')
    const size = map.size || 3400, asp = Math.max(0.5, world.camera.aspect || 1.5)
    // fit the whole survey in the panel: by its height on a wide screen, by its width on a tall one (with a wider lens, to stay inside the far plane)
    const fov = asp < 0.62 ? 62 : asp < 1 ? 52 : 30
    const low = asp > 1 && innerHeight <= 480 // a phone on its side: the plan card takes the left of the sheet, the survey moves right
    const r = Math.min((world.camera.far || 9000) * 0.9, ((size * 0.5) / Math.tan((fov / 2) * Math.PI / 180) / Math.min(1, asp)) * (asp < 1 ? 1.08 : 0.94))
    cam.orbit = false
    cam.go({ frame: 'world', target: [low ? -0.2 * asp * size / 0.94 : 0, 0, asp < 1 ? size * 0.34 : 0], az: 180, el: 89.6, r, fov, rMin: r * 0.2, rMax: r * 1.2, elMin: 60, elMax: 89.9 }, { dur: 1.7 })
    if (look) { look.reach = 4; look.live(0, 1.5); look.flat = true }
    return () => {
      document.documentElement.classList.remove('cs-overview')
      game.overview = false; world.boat.moving = was.moving; world.sim.active = was.sim; cam.orbit = was.orbit
      if (look) { look.reach = was.reach || 1; look.live(1, 2.4); look.flat = false }
      if (!started.current) { game.running = was.running; cam.go(saved, { dur: 1.5 }) }
    }
  }, [game, world, map, look])

  // ---- the marks ride the chart: projected every frame
  useEffect(() => {
    const v = new THREE.Vector3()
    const put = (el, x, z, dx = 0, dy = 0) => {
      if (!el) return
      v.set(x, 0, z).project(world.camera)
      const cvs = world.canvas, ui = el.offsetParent
      if (!ui) return
      const a = cvs.getBoundingClientRect(), b = ui.getBoundingClientRect()
      el.style.transform = `translate(${((v.x * 0.5 + 0.5) * a.width + a.left - b.left + dx).toFixed(1)}px, ${((-v.y * 0.5 + 0.5) * a.height + a.top - b.top + dy).toFixed(1)}px)`
    }
    return world.onTick(() => {
      for (const p of pins) {
        const ang = p.of > 1 ? (p.n / p.of) * Math.PI * 2 - Math.PI / 2 : 0, rad = p.of > 1 ? 30 + p.of * 2.5 : 0
        put(pinEls.current[p.id], p.x, p.z, Math.cos(ang) * rad, Math.sin(ang) * rad)
      }
      put(boatEl.current, game.boat.x, game.boat.z)
      if (boatEl.current) boatEl.current.firstChild.style.transform = `rotate(${game.boat.heading}deg)`
    }, ORDER.spots + 1)
  }, [world, pins, game])

  const x = pins.find((p) => p.id === sel) || pins.find((p) => p.open && !p.done) || pins[0]
  const ch = chapters.find((c) => c.id === (x?.chapter || chap))
  const total = s.quests.length
  const card = x && cardOf(x.id)?.en
  const go = (id) => { started.current = true; game.swoop = true; game.start(id) }
  const free = () => { started.current = true; game.swoop = true; game.freeSail() }

  const body = x && (
    <div className="cs-title cs-ov-card">
      <span className="lbl">{ch ? ch.season + ' · ' : ''}{x.done ? 'In the log' + (x.best ? ' · best ' + fmtT(x.best) : '') : x.open ? 'Passage plan' : 'Not yet open'}</span>
      <h1 className="cs-h1">{x.title}</h1>
      {!x.open ? <p className="cs-blurb">First: {x.requires.join(', ')}.</p> : card ? (
        <ul className="cs-plan">
          <li><span className="lbl">Where to</span><b>{card.to}</b></li>
          <li><span className="lbl">You gain</span><b>{card.gain}</b></li>
          <li><span className="lbl">Keep clear</span><b>{card.avoid}</b></li>
        </ul>
      ) : <p className="cs-blurb">{x.blurb}</p>}
      {x.open && extra?.(x.id)}
      <div className="cs-ov-btns">
        <button type="button" className="cs-btn on" disabled={!x.open} onClick={() => go(x.id)}>{x.done ? 'Sail it again' : 'Cast off'} →</button>
        <button type="button" className="cs-btn" onClick={free}>Just sail</button>
      </div>
    </div>
  )

  return (
    <>
      <div className="cs-ov" role="dialog" aria-label="The chart: choose a passage">
        <div className="cs-ov-tabs" role="tablist">
          {tabs.filter((t) => t.id !== 'chart').map((t) => <button key={t.id} type="button" role="tab" aria-selected={t.id === 'passages'} className={cx('cs-btn', t.id === 'passages' && 'on')} onClick={() => onTab(t.id)}>{t.label}</button>)}
          <button type="button" className="cs-btn cs-ov-back" onClick={onClose}>Back to the boat</button>
        </div>
        <div ref={boatEl} className="cs-ov-boat" aria-hidden="true"><svg viewBox="-12 -12 24 24"><path d="M0 -9C4 -4 4 4 2.6 8h-5.2C-4 4 -4 -4 0 -9Z" fill="#0f2236" stroke="#f1ece1" strokeWidth="1.2" /></svg></div>
        {pins.map((p) => (
          <button key={p.id} ref={(el) => { pinEls.current[p.id] = el }} type="button" className={cx('cs-mark', p.done && 'done', !p.open && 'locked', p.id === sel && 'on')}
            onClick={() => setSel(p.id)} aria-label={p.title + (p.done ? ', in the log' : p.open ? '' : ', not open yet')}>
            <Sym id={p.symbol} /><span>{p.title}</span>
          </button>
        ))}
        {chapters.length > 1 ? (
          <div className="cs-ov-chaps" role="group" aria-label="Chapters">
            {chapters.map((c) => (
              <button key={c.id} type="button" className={cx('cs-chap', c.id === (ch?.id) && 'on', !c.open && 'locked')} aria-pressed={c.id === ch?.id} onClick={() => { setChap(c.id); setSel(null) }}>
                <b>{c.season}</b><span>{c.job}</span><i>{c.done}/{c.n}</i>
              </button>
            ))}
          </div>
        ) : <div className="cs-ov-tally lbl">{s.quests.filter((q) => q.done).length} of {total} passages in the log</div>}
        {!wide && body}
      </div>
      {wide && <Slot name="title">{body}</Slot>}
    </>
  )
}
