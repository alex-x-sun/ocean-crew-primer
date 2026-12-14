// The knots section: seven knots, the four you must know first. Each knot gets its own short lesson:
// what it's for, watch it tied step by step, put the moves in order on screen, then practise with a
// real piece of rope against the clock. A last lesson matches knots to jobs.
// The step drawings are the ones in the crew handbook (see KNOT_CREDIT below).
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { Bullets, Callout, MCQ, QuizSet, Matcher, Btn, cx } from '../components/ui.jsx'
import { BRAND as B } from '../brand.js'
import { bt } from '../boats.js'
import { go } from '../App.jsx'

const P = ({ children }) => <p className="text-[0.9375rem] leading-relaxed mb-2">{children}</p>

// ---------- The step drawings ----------
// src/assets/knots/<id>-<n>.png: one picture per step, n from 1. The last one is the finished knot.
const IMG = Object.fromEntries(Object.entries(import.meta.glob('../assets/knots/*.png', { eager: true, import: 'default' }))
  .map(([f, url]) => [f.split('/').pop().replace('.png', ''), url]))
const img = (id, n) => IMG[`${id}-${n}`]
const finished = (id) => img(id, KNOT[id].steps.length)

function KnotPic({ id, n, alt, className }) {
  const src = n ? img(id, n) : finished(id)
  return <img src={src} alt={alt ?? ''} draggable="false" className={cx('block object-contain select-none', className)} />
}

export const KNOT_CREDIT = {
  text: 'Knot drawings adapted from “Knots, Bends & Hitches for Emergency Service Personnel” (Version 02), State Government of NSW: NSW Fire Brigades & NSW Rural Fire Service, by Senior Rescue Instructor Mick Holton. Checked against the IGKT Sea Cadet knots.',
  href: 'https://www.pe.ska.life.tsukuba.ac.jp/~toque/to9ue/sites/default/files/knots_bends_and_hitches.pdf',
  igkt: 'https://igkt.net/knotting-basics/38-sea-cadet-knots',
}
const Credit = ({ className }) => (
  <p className={cx('text-[0.6875rem] leading-snug text-muted', className)}>
    Knot drawings adapted from <a className="underline" href={KNOT_CREDIT.href} target="_blank" rel="noreferrer"><i>Knots, Bends &amp; Hitches for Emergency Service Personnel</i></a> (NSW Fire Brigades &amp; NSW Rural Fire Service, Mick Holton). Checked against the <a className="underline" href={KNOT_CREDIT.igkt} target="_blank" rel="noreferrer">IGKT Sea Cadet knots</a>.
  </p>
)

// ---------- The knots ----------
// tier 1 = must know before you step aboard; tier 2 = good to know.
// steps: one line per step drawing, in the handbook's words (same count as the pictures).
// ask: a question before that step of the on-screen drill (index = step), so you predict the move first.
export const KNOTS = [
  {
    id: 'bowline', name: 'Bowline', tier: 1, say: 'BOH-lin',
    job: 'A fixed loop that never slips and never jams',
    use: () => [`Tying the ${bt('headsailSheet').toLowerCase()} to the clew of the sail.`, 'A loop to drop over a post or bollard when you come alongside.', 'A loop round someone’s chest in a rescue.'],
    why: 'It holds under any load, yet it unties easily even after a heavy strain. Of all the knots, this is the one you’ll tie most, often in a hurry and sometimes in the dark: give it the most practice.',
    check: ['The end comes back down through the small loop, beside the part it went up with.', 'The collar (the end round the standing part) sits snug, not loose.', 'Leave a tail at least a hand’s width long.'],
    rhyme: 'The rabbit comes up out of the hole, runs round the back of the tree, and goes back down the hole.',
    steps: ['Make a small loop in the standing part, leaving enough rope below it for the size of loop you want.', 'Pass the end up through the small loop.', 'Take the end around behind the standing part and back down through the small loop.', 'Pull the knot tight.'],
    ask: {
      1: { q: 'The end goes through the small loop. Which way?', options: [
        { t: 'Up, from underneath', ok: true, why: 'Up out of the hole, like the rabbit.' },
        { t: 'Down, from on top', ok: false, why: 'Going in from the top first ties a different, unsafe knot. Up from underneath.' },
      ] },
      2: { q: 'Now round the standing part. In front of it, or behind?', options: [
        { t: 'Behind it, then back down the small loop', ok: true, why: 'Round the back of the tree and back down the hole.' },
        { t: 'In front of it', ok: false, why: 'In front, the end isn’t trapped and the knot slips. Go round the back.' },
      ] },
    },
  },
  {
    id: 'fig8', name: 'Figure of Eight', tier: 1,
    job: 'A stopper: stops the end of a line running out',
    use: () => ['In the tail of every sheet, so it can’t run out through a block or fairlead.', 'In the ends of halyards and control lines when they’re coiled away.'],
    why: 'Quick to tie, easy to undo, and much bigger than a plain overhand knot, so it won’t pull through.',
    check: ['It looks like an “8” before you tighten it.', 'Leave a short tail beyond it.'],
    steps: ['Make a bight in the rope.', 'Make a loop by passing the tail over the standing part.', 'Pass the end under the standing part.', 'Pass the end through the loop.', 'Pull the knot tight.'],
    ask: {
      2: { q: 'After the loop, where does the end go next?', options: [
        { t: 'Under the standing part', ok: true, why: 'Under the standing part: that’s what turns a plain overhand into an eight.' },
        { t: 'Straight through the loop', ok: false, why: 'That ties a plain overhand knot: smaller, and it jams. Go under the standing part first.' },
      ] },
      3: { q: 'And to finish?', options: [
        { t: 'Through the loop', ok: true, why: 'Through the loop, then pull tight: you’ll see the “8”.' },
        { t: 'Round the standing part again', ok: false, why: 'That just adds turns. Finish by going through the loop.' },
      ] },
    },
  },
  {
    id: 'clove', name: 'Clove Hitch', tier: 1,
    job: 'A quick hitch round a rail or post',
    use: () => ['Hanging fenders from a guard rail or stanchion: quick to tie and easy to adjust the height.', 'A line to a post for a short stop.'],
    why: 'Two turns that pin each other. It’s fast and easy to adjust, but it can work loose if the pull keeps changing direction, so don’t trust it alone for anything important.',
    check: ['The two turns sit side by side with an X between them on the front.', 'The two ends come out in opposite directions, under the X.'],
    steps: ['Pass the working end around the object.', 'Pass it back over the standing part.', 'Pass the working end around the object again and tuck the end through the loop that is formed.', 'Pull tight.'],
    ask: {
      1: { q: 'For the second turn, the end crosses the standing part. Over or under?', options: [
        { t: 'Over it', ok: true, why: 'Over: that crossing makes the X on the front of a clove hitch.' },
        { t: 'Under it', ok: false, why: 'Under, you’d just wind round and round with nothing to lock it. Cross over.' },
      ] },
      3: { q: 'When it’s done, which way do the two ends point?', options: [
        { t: 'Opposite ways, both out from under the X', ok: true, why: 'Yes. If they come out the same side, it’s two half hitches by mistake.' },
        { t: 'Both the same way, side by side', ok: false, why: 'Then it isn’t a clove hitch. The ends leave in opposite directions.' },
      ] },
    },
  },
  {
    id: 'rtthh', name: 'Round Turn & Two Half Hitches', tier: 1,
    job: 'A line to a ring or post that will take a big load',
    use: () => ['Mooring lines to a ring on the pontoon.', 'Fenders to a stanchion, when they must stay put.'],
    why: 'The round turn takes the strain, so you can tie the hitches while the line is pulling. Very secure, and it still unties after a heavy load.',
    check: ['TWO full turns round the ring or rail before the hitches.', 'Both half hitches go round the standing part the SAME way.'],
    steps: ['Pass the end over the bar or ring.', 'Take it around again to make a full round turn.', 'Bring the end over the standing part and around it.', 'Tuck it through to make the first half hitch.', 'Take the end around the standing part again, in the same direction.', 'Tuck it through to make the second half hitch, and pull tight.'],
    ask: {
      2: { q: 'The half hitches go round…', options: [
        { t: 'The standing part of the line', ok: true, why: 'The round turn holds the load; the hitches lock the end to the standing part.' },
        { t: 'The rail again', ok: false, why: 'More turns on the rail don’t lock anything. The hitches go round the standing part.' },
      ] },
      4: { q: 'The second half hitch goes…', options: [
        { t: 'The same way round as the first', ok: true, why: 'Same way, so they lie snugly together.' },
        { t: 'The opposite way round', ok: false, why: 'That makes a weaker, lumpy knot. Same way as the first.' },
      ] },
    },
  },
  {
    id: 'reef', name: 'Reef Knot', tier: 2,
    job: 'Ties two ends round a bundle, with a pull on both',
    use: () => ['Tying the loose folds of a reefed mainsail (the reef points).', 'Tying a sail bag or a bundle.'],
    why: 'Flat and neat, and easy to undo. Never use it to join two ropes that will take a load: it can capsize and slip.',
    check: ['Each rope’s two parts come out on the SAME side, lying together.', 'If they come out on opposite sides, it’s a granny knot: untie and try again.'],
    rhyme: 'Right over left, and under. Left over right, and under.',
    steps: ['Lay the right-hand end over the left-hand end and tuck it under (right over left, and under).', 'Bring both ends up, keeping hold of the same end.', 'Lay it over the other end and tuck it under (left over right, and under).', 'Pull both ends tight. Each end should lie alongside its own standing part.'],
  },
  {
    id: 'sheetbend', name: 'Sheet Bend', tier: 2,
    job: 'Joins two ropes, even of different thickness',
    use: () => ['Joining two lines to make a longer one.', 'Double sheet bend: for very different thicknesses, or a slippery line, go round behind the bight a second time before the tuck.'],
    why: 'Holds two different ropes together, and undoes easily afterwards.',
    check: ['Both short ends come out on the SAME side.', 'The thicker rope makes the U-shaped bight; the thinner one does the work.'],
    steps: ['Make a bight in the thicker rope and pass the end of the thinner rope up through it.', 'Take the thinner rope around behind both parts of the bight.', 'Tuck it under its own standing part, across the front of the bight.', 'Pull tight. Check the loose ends are on the same side.'],
  },
  {
    id: 'rolling', name: 'Rolling Hitch', tier: 2,
    job: 'Grips another rope, to take the load off it',
    use: () => ['Taking the strain off a sheet that’s jammed on a winch, so you can clear it.', 'Pulling along a rope or pole without sliding.'],
    why: 'The turns bite when pulled along the rope, towards the load, and the hitch stops them unrolling.',
    check: ['The two crossing turns are on the side the load pulls towards.', 'Pull along the rope, not straight away from it.'],
    steps: ['Pass the end over the fouled rope.', 'Pass it around the rope and itself.', 'Take it around the rope and itself again.', 'Around the rope again, but this time pass it under itself.'],
  },
]
export const KNOT = Object.fromEntries(KNOTS.map((k) => [k.id, k]))

// ---------- Practice log: repetitions and best time per knot, on this device ----------
const LOG_KEY = `${B.storageKey}:knots`
let log = (() => { try { return JSON.parse(localStorage.getItem(LOG_KEY) || '{}') } catch { return {} } })()
const subs = new Set()
const setLog = (next) => { log = next; try { localStorage.setItem(LOG_KEY, JSON.stringify(log)) } catch { /* private mode */ } subs.forEach((f) => f()) }
const useLog = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f) }, () => log, () => log)
const GOAL = 10

const reduced = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches


function Tier({ k, small }) {
  return k.tier === 1
    ? <span className={cx('inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-[#f6cfc7] border-[1.5px] border-ink/70 font-extrabold uppercase tracking-wider', small ? 'px-1.5 py-[1px] text-[0.5625rem]' : 'px-2 py-0.5 text-[0.625rem]')}>★ Must know</span>
    : <span className={cx('inline-flex items-center rounded-full bg-white border-[1.5px] border-ink/40 font-bold uppercase tracking-wider text-ink/70', small ? 'px-1.5 py-[1px] text-[0.5625rem]' : 'px-2 py-0.5 text-[0.625rem]')}>Good to know</span>
}

const lessonId = (id) => `knot.${id}`

// ---------- Overview: the seven knots, most important first ----------
function KnotBoard() {
  const L = useLog()
  const card = (k, big) => (
    <button key={k.id} type="button" onClick={() => go(`l/${lessonId(k.id)}/1`)}
      className={cx('knot-card group text-left rounded-2xl border-[1.5px] bg-white/80 hover:bg-white transition flex flex-col', big ? 'border-ink/80 p-3 gap-2' : 'border-ink/25 p-2.5 gap-1.5')}>
      <span className={cx('block mx-auto w-full', big ? 'h-[8.5rem]' : 'h-[5.5rem]')}><KnotPic id={k.id} className="w-full h-full" /></span>
      <span className="flex items-center gap-2 flex-wrap"><span className={cx('font-extrabold leading-tight', big ? 'text-[0.9375rem]' : 'text-[0.8125rem]')}>{k.name}</span></span>
      <span className={cx('leading-snug text-ink-2', big ? 'text-[0.8125rem]' : 'text-[0.75rem]')}>{k.job}</span>
      <span className="mt-auto flex flex-wrap items-center justify-between gap-x-2 gap-y-1 pt-1">
        <Tier k={k} small={!big} />
        <span className="text-[0.6875rem] font-bold text-muted whitespace-nowrap">{L[k.id]?.reps ? `${L[k.id].reps}× tied` : 'Learn it →'}</span>
      </span>
    </button>
  )
  return (
    <div className="w-full max-w-[760px] mx-auto">
      <div className="lbl text-[0.6875rem] font-extrabold tracking-widest mb-2">★ Must know · learn these four first</div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">{KNOTS.filter((k) => k.tier === 1).map((k) => card(k, true))}</div>
      <div className="lbl text-[0.6875rem] font-extrabold tracking-widest mt-5 mb-2 text-ink/70">Good to know</div>
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">{KNOTS.filter((k) => k.tier === 2).map((k) => card(k, false))}</div>
      <Credit className="mt-4" />
    </div>
  )
}

// ---------- Watch it tied: the step drawings play one after another ----------
function KnotPlayer({ id, onDone }) {
  const k = KNOT[id]
  const n = k.steps.length
  const [i, setI] = useState(0)
  const [play, setPlay] = useState(!reduced())
  useEffect(() => { if (i === n - 1) onDone && onDone() }, [i])
  useEffect(() => {
    if (!play) return
    const t = setTimeout(() => setI(i < n - 1 ? i + 1 : 0), i === 0 ? 1800 : i === n - 1 ? 3600 : 2600)
    return () => clearTimeout(t)
  }, [play, i])
  return (
    <div className="knot-player grid gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] items-center">
      <div className="grid grid-cols-2 gap-3 items-stretch">
        <figure className="flex flex-col rounded-2xl border-[1.5px] border-ink/25 bg-white/50 p-2">
          <figcaption className="lbl text-[0.625rem] font-extrabold tracking-widest text-muted">Finished</figcaption>
          <div className="flex-1 grid place-items-center p-1"><KnotPic id={id} alt={`${k.name}, finished`} className="w-full h-[30vh] lg:h-[calc(var(--stage-h,60vh)-4rem)] max-h-[26rem]" /></div>
        </figure>
        <figure className="knot-fig flex flex-col rounded-2xl border-[1.5px] border-ink/80 bg-white/70 p-2">
          <figcaption className="lbl text-[0.625rem] font-extrabold tracking-widest flex justify-between"><span>Move {i + 1} of {n}</span><span className="text-muted hidden sm:inline">{play ? '▶ playing' : '❚❚ paused'}</span></figcaption>
          <div className="flex-1 grid place-items-center p-1"><KnotPic key={i} id={id} n={i + 1} alt={`${k.name}, step ${i + 1} of ${n}: ${k.steps[i]}`} className="fade-in w-full h-[30vh] lg:h-[calc(var(--stage-h,60vh)-4rem)] max-h-[26rem]" /></div>
        </figure>
      </div>
      <div>
        <ol className="grid gap-1.5">
          {k.steps.map((s, j) => (
            <li key={j}>
              <button type="button" onClick={() => { setPlay(false); setI(j) }} aria-current={j === i ? 'step' : undefined}
                className={cx('w-full text-left flex gap-2.5 rounded-xl px-3 py-2 text-[0.875rem] leading-snug border-[1.5px] transition',
                  j === i ? 'pop bg-pop border-ink font-semibold' : j < i ? 'border-transparent text-ink/60' : 'border-transparent text-ink/80 hover:bg-white/70')}>
                <span className={cx('shrink-0 w-6 h-6 rounded-full grid place-items-center text-[0.75rem] font-black border-[1.5px]', j <= i ? 'bg-[#e8834d] text-white border-[#c2571f]' : 'bg-white border-ink/30')}>{j + 1}</span>
                <span>{s}</span>
              </button>
            </li>
          ))}
        </ol>
        <div className="flex flex-wrap gap-2 mt-3">
          <Btn small kind="ghost" disabled={i === 0} onClick={() => { setPlay(false); setI(i - 1) }}>← Move</Btn>
          <Btn small onClick={() => setPlay(!play)}>{play ? '❚❚ Pause' : '▶ Play'}</Btn>
          <Btn small kind="ghost" disabled={i === n - 1} onClick={() => { setPlay(false); setI(i + 1) }}>Move →</Btn>
        </div>
        {k.rhyme && <Callout tone="tip" title="Say it as you tie it">{k.rhyme}</Callout>}
        <Credit className="mt-3" />
      </div>
    </div>
  )
}

// ---------- Put the moves in order: tap the step pictures in the right order ----------
// Before a move that has a question, you predict it first.
const shuffle = (n, seed) => {
  const a = [...Array(n).keys()]
  let x = seed * 9301 + 49297
  for (let i = n - 1; i > 0; i--) { x = (x * 9301 + 49297) % 233280; const j = Math.floor((x / 233280) * (i + 1)); [a[i], a[j]] = [a[j], a[i]] }
  if (a.every((v, i) => v === i)) a.push(a.shift())
  return a
}
function OrderDrill({ id, onDone }) {
  const k = KNOT[id]
  const n = k.steps.length
  const [round, setRound] = useState(1)
  const order = useMemo(() => shuffle(n, id.length * 7 + round), [n, id, round])
  const [s, setS] = useState(0) // the move being looked for
  const [asked, setAsked] = useState({})
  const [miss, setMiss] = useState(null)
  const done = s >= n
  const q = !done && k.ask && k.ask[s] && !asked[s] ? k.ask[s] : null
  useEffect(() => { if (done) onDone && onDone() }, [done])
  const pick = (j) => {
    if (q || done || j < s) return
    if (j === s) { setS(s + 1); setMiss(null) } else setMiss(j)
  }
  const reset = () => { setS(0); setAsked({}); setMiss(null); setRound(round + 1) }
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] items-start">
      <div className={cx('grid gap-2', n > 4 ? 'grid-cols-3' : 'grid-cols-2 sm:grid-cols-4 lg:grid-cols-2')}>
        {order.map((j) => {
          const placed = j < s
          return (
            <button key={j} type="button" onClick={() => pick(j)} disabled={placed || !!q || done}
              aria-label={placed ? `Move ${j + 1}: ${k.steps[j]}` : 'A step of the knot: tap it if it comes next'}
              className={cx('order-tile relative rounded-xl border-[1.5px] bg-white/80 p-1.5 transition',
                placed ? 'border-[#c2571f] bg-[#fdf0e7]' : miss === j ? 'border-[#c0392b] shake' : 'border-ink/25 hover:border-ink/70')}>
              <KnotPic id={id} n={j + 1} className="w-full h-[7.5rem] sm:h-[9rem]" />
              {placed && <span className="absolute top-1 left-1 w-6 h-6 rounded-full grid place-items-center text-[0.75rem] font-black bg-[#e8834d] text-white border-[1.5px] border-[#c2571f]">{j + 1}</span>}
            </button>
          )
        })}
      </div>
      <div aria-live="polite">
        <div className="lbl text-[0.6875rem] font-extrabold tracking-widest text-muted">{done ? 'All in order!' : `Move ${s + 1} of ${n}`}</div>
        {done ? (
          <div className="fade-in">
            <div className="text-[1.25rem] font-black mt-1">✓ {k.name}: every move in order.</div>
            <p className="text-[0.875rem] mt-1 leading-relaxed">Now check it the way you would on deck:</p>
            <Bullets items={k.check} />
            <Btn small kind="ghost" className="mt-2" onClick={reset}>↺ Shuffle and go again</Btn>
          </div>
        ) : q ? (
          <div className="fade-in mt-1"><MCQ key={s} q={q.q} options={q.options} onDone={() => setTimeout(() => setAsked((a) => ({ ...a, [s]: true })), 900)} /></div>
        ) : (
          <div className="fade-in mt-1" key={s}>
            <div className="text-[1rem] font-bold leading-snug">{k.steps[s]}</div>
            <p className="text-[0.8125rem] text-ink-2 mt-2 leading-relaxed">{miss != null ? 'Not that one yet. Look for the picture that shows this move.' : 'Tap the picture that shows this move.'}</p>
            <Btn small kind="ghost" className="mt-3" onClick={() => pick(s)}>Show me</Btn>
          </div>
        )}
      </div>
    </div>
  )
}

// ---------- Practise with a real rope: count, time, and a goal ----------
function RopeDrill({ id, onDone }) {
  const k = KNOT[id]
  const L = useLog()
  const me = L[id] || { reps: 0, best: null }
  const [t0, setT0] = useState(null)
  const [now, setNow] = useState(0)
  const [last, setLast] = useState(null)
  useEffect(() => {
    if (!t0) return
    const h = setInterval(() => setNow(Date.now()), 100)
    return () => clearInterval(h)
  }, [t0])
  const sec = (ms) => (ms / 1000).toFixed(1) + ' s'
  const finish = () => {
    const ms = Date.now() - t0
    setT0(null); setLast(ms)
    setLog({ ...log, [id]: { reps: me.reps + 1, best: me.best ? Math.min(me.best, ms) : ms } })
    onDone && onDone()
  }
  const count = () => { setLog({ ...log, [id]: { ...me, reps: me.reps + 1 } }); onDone && onDone() }
  const pct = Math.min(1, me.reps / GOAL)
  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] items-center w-full max-w-[860px] mx-auto">
      <div className="text-center">
        <div className="relative w-[11rem] h-[11rem] mx-auto">
          <svg viewBox="0 0 120 120" className="w-full h-full -rotate-90" aria-hidden="true">
            <circle cx="60" cy="60" r="52" fill="#fff" stroke="#e3ddd2" strokeWidth="10" />
            <circle cx="60" cy="60" r="52" fill="none" stroke="#e8834d" strokeWidth="10" strokeLinecap="round" strokeDasharray={`${pct * 326.7} 326.7`} />
          </svg>
          <div className="absolute inset-0 grid place-items-center">
            <div>
              <div className="text-[2.25rem] font-black leading-none tabular-nums">{t0 ? sec(now - t0) : me.reps}</div>
              <div className="lbl text-[0.6875rem] font-bold text-muted mt-1">{t0 ? 'tying…' : `of ${GOAL} ties`}</div>
            </div>
          </div>
        </div>
        <div className="text-[0.8125rem] text-ink-2 mt-2 h-5">{me.best ? <>Best time <b>{sec(me.best)}</b>{last && last === me.best ? ' · new best!' : ''}</> : 'Your times are kept on this device.'}</div>
        <div className="flex justify-center gap-2 mt-3">
          {t0 ? <Btn onClick={finish}>✓ Tied it</Btn> : <Btn onClick={() => { setT0(Date.now()); setNow(Date.now()) }}>▶ Start the clock</Btn>}
          {!t0 && <Btn kind="ghost" onClick={count}>+1 (no clock)</Btn>}
        </div>
      </div>
      <div>
        <div className="flex items-center gap-2"><span className="w-16 shrink-0"><KnotPic id={id} className="w-16 h-16" /></span><div className="font-extrabold">{k.name}</div></div>
        <ol className="list-decimal pl-5 mt-2 space-y-1 text-[0.8125rem] leading-snug">{k.steps.map((s, i) => <li key={i}>{s}</li>)}</ol>
        <Callout tone="info" title={me.reps >= GOAL ? 'Next level' : 'How to practise'}>
          {me.reps >= GOAL ? 'Tie it with your eyes closed, then behind your back. On a dark, wet deck that’s what it feels like.' : 'Any piece of rope, a shoelace or a phone charger cable will do. Tie it, check it, untie it, and go again.'}
        </Callout>
      </div>
    </div>
  )
}

// ---------- One lesson per knot ----------

function knotLesson(k) {
  return {
    id: lessonId(k.id), title: k.name, minutes: k.tier === 1 ? 5 : 3, star: k.tier === 1,
    steps: [
      { kind: 'interact', title: k.job, body: () => <>
        <div className="mb-2"><Tier k={k} /></div>
        <P>{k.why}</P>
        <div className="font-bold text-[0.8125rem] mt-2">Where you’ll use it</div>
        <Bullets items={k.use()} />
        <div className="font-bold text-[0.8125rem] mt-2">Check it’s right</div>
        <Bullets items={k.check} />
        <p className="text-[0.8125rem] text-ink-2 mt-2">The moves play by themselves. Tap a move, or use the buttons, and it stops on that move.</p>
      </>,
        render: ({ done }) => <KnotPlayer id={k.id} onDone={done} /> },
      { kind: 'interact', title: 'Put the moves in order', say: <p>Your turn. The pictures are mixed up: tap them in the order you’d tie the knot.{k.ask ? ' Before some moves you’ll be asked which way it goes: think about it before you tap.' : ''}</p>,
        render: ({ done }) => <OrderDrill id={k.id} onDone={done} /> },
      { kind: 'interact', title: 'Now with a real rope', say: <p>On screen is only half of it: your hands have to learn it. Grab any piece of rope and tie it {GOAL} times. Start the clock if you like, and try to beat your best.</p>,
        render: ({ done }) => <RopeDrill id={k.id} onDone={done} /> },
    ],
  }
}

// ---------- Which knot for the job? ----------
const JOBS = [
  { q: 'You’re coming alongside and need to hang the fenders from the guard rail, at a height you can adjust.', a: 'clove' },
  { q: 'A sheet has to be tied to the clew of the headsail.', a: 'bowline' },
  { q: 'The end of a sheet must never run out through its block.', a: 'fig8' },
  { q: 'A mooring line goes to a ring on the pontoon and will take a heavy load.', a: 'rtthh' },
  { q: 'A sheet is jammed on its winch. You need another line to take the load off it.', a: 'rolling' },
  { q: 'You need to join a thin line to a much thicker one.', a: 'sheetbend', also: 'Make it a DOUBLE sheet bend when the thicknesses are very different.' },
  { q: 'The mainsail is reefed and its loose folds need tying up.', a: 'reef' },
]
const OPTS = { clove: ['clove', 'reef', 'fig8'], bowline: ['bowline', 'clove', 'reef'], fig8: ['fig8', 'bowline', 'rolling'], rtthh: ['rtthh', 'reef', 'fig8'], rolling: ['rolling', 'sheetbend', 'clove'], sheetbend: ['sheetbend', 'reef', 'rolling'], reef: ['reef', 'sheetbend', 'bowline'] }
const jobQuestions = () => JOBS.map((j, n) => ({
  q: j.q,
  options: OPTS[j.a].map((id, i) => ({ id, i })).sort((x, y) => ((x.i + n) % 3) - ((y.i + n) % 3)).map(({ id }) => ({
    t: KNOT[id].name, ok: id === j.a,
    why: id === j.a ? `${KNOT[id].job}.${j.also ? ' ' + j.also : ''}` : `The ${KNOT[id].name.toLowerCase()} is for something else: ${KNOT[id].job.toLowerCase()}.`,
  })),
}))

export const knotsQuiz = {
  id: 'knots', title: 'Which Knot for the Job?', minutes: 4,
  steps: [
    { kind: 'interact', title: 'Match each knot to its job', say: <p>Tap a knot, then the job it does. Seven knots, seven jobs.</p>, render: ({ done }) => (
      <Matcher pairs={KNOTS.map((k) => ({ left: k.name, right: k.job, id: k.id }))} onDone={done} renderLeft={(p) => (
        <span className="flex items-center gap-2"><span className="w-12 shrink-0 bg-white rounded"><KnotPic id={p.id} className="w-12 h-12" /></span><span>{p.left}</span></span>
      )} />
    ) },
    { kind: 'check', title: 'On deck: which knot?', say: <p>Seven real jobs. Pick the knot you’d tie.</p>, render: ({ done }) => <QuizSet questions={jobQuestions()} onDone={done} /> },
  ],
}

export const knotsIntro = {
  id: 'knot.intro', title: 'Seven Knots, Four to Know First', minutes: 2,
  steps: [
    { kind: 'intuition', title: 'Learn these four first', visual: <KnotBoard />, body: <>
      <P>Sailors use a handful of knots over and over. Each one is chosen for its job: a loop that won’t slip, a stopper, a hitch round a rail, a way to join two ropes.</P>
      <Bullets items={['MUST KNOW: bowline, figure of eight, clove hitch, round turn & two half hitches. You’ll be asked to tie these on your first day.', 'GOOD TO KNOW: reef knot, sheet bend, rolling hitch.', 'For each knot: watch it tied step by step, put the moves in order, then tie it 10 times with a real rope.']} />
      <Callout tone="tip" title="Tip">A knot you can untie is as important as one that holds. Every knot here comes undone easily after a heavy load.</Callout>
    </> },
  ],
}

export const knotLessons = KNOTS.map(knotLesson)
