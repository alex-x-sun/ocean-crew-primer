import { useEffect, useMemo, useRef, useState } from 'react'
import { MCQ, QuizSet, YesNoDrill, Sequence, Sorter, Matcher, Chip, Btn, ShareScore, cx } from '../components/ui.jsx'
import { KNOTS } from '../shared/diagrams/Knots.jsx'
import DeckMap, { DECK_PARTS, PART } from '../shared/diagrams/DeckMap.jsx'
import { ROW, RowScenario } from '../shared/diagrams/Misc.jsx'
import { TACK_CALLS, GYBE_CALLS } from './m3.jsx'
import { MODULES } from '../content/course.js'
import { QUIZ } from './capstone.jsx'
import { BRAND as B } from '../brand.js'
import { useProgress } from '../progress.js'

// Random mixed test: every question and drill already in the lessons goes into one bank,
// and each run draws a fresh mix in a fresh order. A seed in the link (#/l/mix/1/s1234)
// replays the same mix, so a crew can race each other on identical questions.

const RUN = 12 // items per run
const MAX_DRILLS = 3 // order / sort / match items per run, the rest are single questions
const PARTS = 2 // "tap the part" calls on the 3D boat in every run
const BEST_KEY = `${B.storageKey}:mix-best`

// ---------- Seeded randomness ----------
function rng(seed) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
function shuffled(arr, rand) {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] }
  return a
}
const newSeed = () => 1 + Math.floor(Math.random() * 999999)
function seedFromLink() {
  if (typeof location === 'undefined') return null
  const m = location.hash.match(/^#\/l\/mix\/\d+\/s(\d{1,7})$/)
  return m ? +m[1] : null
}

// ---------- The bank, read straight out of the lessons ----------
const textOf = (n) => (n == null || typeof n === 'boolean' ? '' : typeof n === 'string' || typeof n === 'number' ? String(n)
  : Array.isArray(n) ? n.map(textOf).join('') : n.props ? textOf(n.props.children) : '')

function walk(node, found) {
  if (node == null || typeof node !== 'object') return
  if (Array.isArray(node)) { node.forEach((n) => walk(n, found)); return }
  const { type, props } = node
  if (!props) return
  if (type === MCQ) found.push({ kind: 'mcq', q: props.q, options: props.options })
  else if (type === QuizSet) props.questions.forEach((q) => found.push({ kind: 'mcq', q: q.q, options: q.options }))
  else if (type === YesNoDrill) props.cards.forEach((c) => found.push({ kind: 'mcq', fixed: true, q: c.t, lead: props.prompt,
    options: [{ t: props.yes || 'YES', ok: !!c.a, why: c.why }, { t: props.no || 'NO', ok: !c.a, why: c.why }] }))
  else if (type === Sequence) found.push({ kind: 'seq', prompt: props.prompt, items: props.items, wrongMsg: props.wrongMsg })
  else if (type === Sorter) found.push({ kind: 'sort', prompt: props.prompt, buckets: props.buckets, items: props.items })
  else if (type === Matcher && !props.renderLeft) found.push({ kind: 'match', prompt: props.prompt, pairs: props.pairs })
  for (const v of Object.values(props)) if (v && typeof v === 'object') walk(v, found)
}

let BANK = null
export function bank() {
  if (BANK) return BANK
  const out = [], seen = new Set()
  const add = (item, lesson, mod, step) => {
    const key = item.kind + (item.call ? item.call + item.role : '') + (item.sc ? item.sc.id : '') + textOf(item.q || item.prompt) + textOf(item.items?.[0]?.t ?? item.items?.[0]) + textOf(item.pairs?.[0]?.left)
    if (seen.has(key)) return
    seen.add(key)
    out.push({ ...item, id: out.length, lesson: lesson.id, lessonTitle: lesson.title, mod: mod.num, l3: !!lesson.l3 || !!item.l3only, stepTitle: step })
  }
  for (const mod of MODULES) for (const lesson of mod.lessons) lesson.steps.forEach((st, i) => {
    const found = []
    walk([st.visual, st.body, st.say], found)
    try { if (st.render) walk(st.render({ done: () => {} }), found) } catch { /* a step that can't be read outside its lesson */ }
    found.forEach((it) => add(it, lesson, mod, st.title))
  })
  // Questions that live inside interactive components, added by hand from the same data.
  const L = (id) => { for (const m of MODULES) { const l = m.lessons.find((x) => x.id === id); if (l) return [l, m] } }
  const calls = (list, id, step) => list.forEach((c) => Object.entries(c.actions).forEach(([role, a]) => add({ kind: 'mcq', call: c.call, role,
    q: <>Watch leader calls <b className="kw">“{c.call}”</b>. You’re on the <b className="kw">{role.toLowerCase()}</b>. What do you do?</>,
    options: a.options.map((t, k) => ({ t, ok: k === a.answer, why: k === a.answer ? a.why : a.wrong?.[k] })) }, ...L(id), step)))
  calls(TACK_CALLS, '3.1', 'Tack calls')
  calls(GYBE_CALLS, '3.2', 'Gybe calls')
  ROW.forEach((sc) => add({ kind: 'row', sc, q: sc.title, l3only: sc.level === 'L3' }, ...L('5.2'), 'Who gives way?'))
  add({ kind: 'mcq', q: B.markroom.q, options: B.markroom.options, l3only: true }, ...L('5.2'), 'Mark-room')
  // The readiness check and its knot matcher live inside components, so add them by hand.
  QUIZ.forEach((q) => add({ kind: 'mcq', q: q.q, options: q.options.map((t, k) => ({ t, ok: k === q.a })) }, { id: 'capstone', title: q.topic }, { num: 7 }, '12-question check'))
  add({ kind: 'match', prompt: 'Match each knot to its job.', pairs: KNOTS.map((k) => ({ left: k.name, right: k.use })) }, { id: 'capstone', title: 'Knots' }, { num: 7 }, 'Match the knots')
  BANK = out.filter((it) => it.kind !== 'mcq' || (it.options?.length >= 2 && it.options.some((o) => o.ok)))
  return BANK
}

// One run: a spread across modules, never two items from the same lesson until every lesson has had a turn.
function draw(seed, showL3) {
  const rand = rng(seed)
  const pool = shuffled(bank().filter((it) => showL3 || !it.l3), rand)
  const picked = [], lessons = new Set()
  let drills = 0
  for (let pass = 0; pass < 3 && picked.length < RUN; pass++) {
    for (const it of pool) {
      if (picked.length >= RUN) break
      if (picked.includes(it)) continue
      const drill = ['seq', 'sort', 'match'].includes(it.kind)
      if (drill && drills >= MAX_DRILLS) continue
      if (pass === 0 && lessons.has(it.lesson)) continue
      picked.push(it); lessons.add(it.lesson); if (drill) drills++
    }
  }
  // Two parts of the boat to find, swapped in for the last single questions.
  const parts = shuffled(DECK_PARTS.filter((x) => !['port', 'starboard'].includes(x.id)), rand).slice(0, PARTS)
  const [l11, m1] = (() => { for (const m of MODULES) { const l = m.lessons.find((x) => x.id === '1.1'); if (l) return [l, m] } })()
  const swap = picked.map((it, k) => [it, k]).filter(([it]) => it.kind === 'mcq').slice(-PARTS).map(([, k]) => k)
  parts.forEach((part, n) => { if (swap[n] != null) picked[swap[n]] = { kind: 'part', part, id: 'part-' + part.id, lesson: '1.1', lessonTitle: l11.title, mod: m1.num } })
  // Long drills are trimmed to a bite-sized sample; options and cards are shuffled per run.
  return shuffled(picked, rand).map((it) => {
    const s = Math.floor(rand() * 9999) + 1
    if (it.kind === 'mcq') return { ...it, options: it.fixed ? it.options : shuffled(it.options, rand) }
    if (it.kind === 'match') return { ...it, pairs: shuffled(it.pairs, rand).slice(0, 4), seed: s }
    if (it.kind === 'sort') {
      const items = shuffled(it.items, rand).slice(0, 4)
      return { ...it, items, seed: s }
    }
    return { ...it, seed: s }
  })
}

const glide = () => (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth')
const pad2 = (n) => String(n).padStart(2, '0')
const source = (it) => (it.lesson === 'capstone' ? `Readiness check · ${it.lessonTitle}` : `Module ${pad2(it.mod)} · ${it.lessonTitle}`)

// ---------- One question, answered once ----------
function OneShot({ item, onAnswer }) {
  const [pick, setPick] = useState(null)
  const right = item.options.findIndex((o) => o.ok)
  const ok = pick != null && item.options[pick].ok
  const choose = (k) => { if (pick != null) return; setPick(k); onAnswer(!!item.options[k].ok) }
  return (
    <div>
      {item.lead && <div className="text-[0.75rem] font-bold text-muted mb-1">{item.lead}</div>}
      <div className="font-bold text-[1rem] leading-snug mb-3">{item.q}</div>
      <div className={cx('grid gap-2', item.fixed && 'sm:grid-cols-2')}>
        {item.options.map((o, k) => (
          <Chip key={k} disabled={pick != null && k !== pick && k !== right}
            state={pick == null ? null : k === right ? 'ok' : k === pick ? 'bad' : null}
            onClick={() => choose(k)}>{o.t}</Chip>
        ))}
      </div>
      {pick != null && (
        <div className={cx('fade-in mt-3 text-sm rounded-lg px-3 py-2 leading-relaxed', ok ? 'bg-emerald-50 text-emerald-900' : 'bg-red-50 text-red-900')}>
          {(ok || item.options[pick].why) && <div>{ok ? '✓ ' : '✗ '}{item.options[pick].why || 'Correct.'}</div>}
          {!ok && <div className={cx('text-emerald-900', item.options[pick].why && 'mt-1')}>{!item.options[pick].why && <span className="text-red-900">✗ </span>}<b>Answer:</b> {item.options[right].t}{item.options[right].why && item.options[right].why !== item.options[pick].why ? ` — ${item.options[right].why}` : ''}</div>}
        </div>
      )}
    </div>
  )
}

// ---------- A drill: finish it, and it counts if there were no slips ----------
function DrillItem({ item, onAnswer }) {
  const slips = useRef(0)
  const [miss, setMiss] = useState(0)
  const [fin, setFin] = useState(false)
  const props = {
    seed: item.seed,
    onMiss: () => { if (!fin) { slips.current++; setMiss(slips.current) } },
    onDone: () => { if (!fin) { setFin(true); onAnswer(slips.current === 0) } },
  }
  return (
    <div>
      <div className="text-[0.75rem] font-bold text-muted mb-2">{item.kind === 'seq' ? 'Put them in order' : item.kind === 'sort' ? 'Sort them' : 'Match them'} · counts if there are no slips</div>
      {item.kind === 'seq' && <Sequence prompt={item.prompt || item.stepTitle} items={item.items} wrongMsg={item.wrongMsg} {...props} />}
      {item.kind === 'sort' && <Sorter prompt={item.prompt || item.stepTitle} buckets={item.buckets} items={item.items} {...props} />}
      {item.kind === 'match' && <Matcher prompt={item.prompt || item.stepTitle} pairs={item.pairs} {...props} />}
      {fin && <div className={cx('fade-in mt-2 text-sm font-semibold', miss ? 'text-red-900' : 'text-emerald-800')}>{miss ? `${miss} slip${miss > 1 ? 's' : ''}, so no point this time.` : 'Clean run: one point.'}</div>}
    </div>
  )
}

// ---------- Who gives way: tap the boat ----------
function RowItem({ item, onAnswer }) {
  const [pick, setPick] = useState(null)
  const sc = item.sc, ok = pick === sc.giveWay
  const tap = (id) => { if (pick) return; setPick(id); onAnswer(id === sc.giveWay) }
  return (
    <div>
      <div className="font-bold text-[1rem] leading-snug">{sc.title}</div>
      <div className="text-[0.8125rem] text-ink-2 mb-2">Tap the <b>give-way</b> vessel.</div>
      <div className="max-w-md"><RowScenario sc={sc} picked={pick} onPick={pick ? undefined : tap} reveal={pick && !ok} /></div>
      {pick && <div className={cx('fade-in mt-2 text-sm rounded-lg px-3 py-2 leading-relaxed', ok ? 'bg-emerald-50 text-emerald-900' : 'bg-red-50 text-red-900')}>{ok ? '✓ ' : `✗ ${sc.giveWay} gives way. `}{sc.why} <span className="block text-xs mt-1 opacity-80">{sc.rule}</span></div>}
    </div>
  )
}

// ---------- Skipper calls a part, you tap it on the boat ----------
function PartItem({ item, onAnswer, onNext, last }) {
  const [pick, setPick] = useState(null)
  const target = item.part.id, ok = pick === target
  const tap = (id) => { if (pick) return; setPick(id); onAnswer(id === target) }
  const fb = !pick ? {} : ok ? { [pick]: 'ok' } : { [pick]: 'bad', [target]: 'hint' }
  // Feedback and Next stay inside the call bar, so the boat never moves and nothing drops below the fold.
  return (
    <div className="drill mix-part flex flex-col gap-3">
      <div className={cx('relative z-10 rounded-xl text-white px-4 py-3 flex items-center gap-3 min-h-[4.25rem] transition-colors', !pick ? 'bg-navy' : ok ? 'bg-[#24521c]' : 'bg-[#7d241d]')} aria-live="polite">
        <div className="flex-1 min-w-0">
          {pick
            ? <><div className="text-[1.0625rem] font-extrabold leading-tight">{ok ? `✓ ${PART[target].label}` : <>✗ That’s the {PART[pick]?.label || 'wrong spot'}. The {PART[target].label} is flashing.</>}</div>
              <div className="text-[0.8125rem] opacity-85 leading-snug mt-0.5">{PART[target].label}: {PART[target].def}</div></>
            : <><div className="text-[0.6875rem] uppercase tracking-widest opacity-70">Skipper: tap the</div><div className="text-2xl sm:text-3xl font-black leading-tight">{PART[target].label}</div></>}
        </div>
        {pick && <Btn small className="shrink-0" onClick={onNext}>{last ? 'Score →' : 'Next →'}</Btn>}
      </div>
      <DeckMap wide fit="targets" initialView={typeof window !== 'undefined' && window.innerWidth >= 640 ? [80, 42] : [28, 50]} tappable={true} onTap={tap} feedback={fb} />
    </div>
  )
}

// ---------- The run ----------
function Run({ seed, showL3, onDone, onNew }) {
  const items = useMemo(() => draw(seed, showL3), [seed, showL3])
  const [i, setI] = useState(0)
  const [res, setRes] = useState([]) // true / false per item
  const [best, setBest] = useState(() => { try { return +localStorage.getItem(BEST_KEY) || 0 } catch { return 0 } })
  const total = items.length
  const finished = i >= total
  const score = res.filter(Boolean).length
  useEffect(() => {
    if (!finished) return
    onDone && onDone()
    if (score > best) { setBest(score); try { localStorage.setItem(BEST_KEY, String(score)) } catch { /* private mode */ } }
  }, [finished])
  useEffect(() => {
    const k = (e) => { if (e.key === 'Enter' && res[i] != null && !finished) { e.preventDefault(); setI(i + 1) } }
    addEventListener('keydown', k); return () => removeEventListener('keydown', k)
  })
  const it = items[i]
  const nextBtn = useRef(), top = useRef()
  // A new question starts at the top of the test, even if the last one was scrolled down.
  useEffect(() => { const r = top.current?.getBoundingClientRect(); if (i > 0 && r && r.top < 0) top.current.scrollIntoView({ block: 'start', behavior: glide() }) }, [i])
  // On phones the feedback can land below the fold: bring it and the Next button into view.
  useEffect(() => { if (res[i] != null && it?.kind !== 'part' && innerWidth < 1024) setTimeout(() => nextBtn.current?.scrollIntoView({ block: 'nearest', behavior: glide() }), 260) }, [res[i]])

  const bar = (
    <div ref={top} className="flex gap-1 scroll-mt-4" aria-hidden="true">
      {items.map((_, k) => <span key={k} className={cx('mix-seg h-1.5 flex-1 rounded-full transition-colors', res[k] === true ? 'bg-ok' : res[k] === false ? 'bg-[#c8102e]' : k === i ? 'bg-ink' : 'bg-[#d6c9b6]')} />)}
    </div>
  )

  if (finished) {
    const missed = [...new Map(items.filter((_, k) => !res[k]).map((x) => [x.lesson + x.lessonTitle, x])).values()]
    return (
      <div className="fade-in">
        {bar}
        <div className="mt-5 flex flex-wrap items-end gap-x-4 gap-y-1">
          <div className="text-[2.75rem] font-black leading-none tabular-nums">{score}<span className="text-muted text-[1.5rem]"> / {total}</span></div>
          <div className="pb-1 text-[0.8125rem] font-bold text-muted">Best {Math.max(best, score)} / {total}</div>
        </div>
        <div className="mt-2 text-[0.9375rem]">{score === total ? 'Clean sweep. Nothing caught you out. 🎉' : score >= total * 0.75 ? 'Solid. Tidy up the lessons below and go again.' : 'Worth a second look at the lessons below, then try a new mix.'}</div>
        {missed.length > 0 && (
          <div className="mt-4">
            <div className="lbl text-[0.6875rem] font-extrabold tracking-wider text-muted mb-2">REVIEW</div>
            <div className="grid sm:grid-cols-2 gap-2">
              {missed.map((x) => (
                <a key={x.lesson} href={`#/l/${x.lesson}/1`} className="mix-review soft rounded-[10px] px-3 py-2 flex items-center gap-2 hover:bg-white transition">
                  <span className="min-w-0"><span className="block lbl text-[0.625rem] font-extrabold tracking-wider text-muted">{x.lesson === 'capstone' ? 'READINESS CHECK' : `MODULE ${pad2(x.mod)}`}</span><span className="block text-[0.8125rem] font-bold leading-snug">{x.lesson === 'capstone' ? x.lessonTitle : `${x.lesson} ${x.lessonTitle}`}</span></span>
                  <span aria-hidden="true" className="ml-auto text-muted">→</span>
                </a>
              ))}
            </div>
          </div>
        )}
        <div className="mt-5 flex flex-wrap gap-2">
          <Btn onClick={() => onNew(newSeed())}>↻ New random mix</Btn>
          <Btn kind="ghost" onClick={() => onNew(seed)}>Retry this mix</Btn>
        </div>
        <ShareScore label="Random Mixed Test" link={`l/mix/1/s${seed}`} score={score} total={total} />
      </div>
    )
  }

  const answer = (ok) => setRes((r) => { const n = [...r]; n[i] = ok; return n })
  return (
    <div>
      {bar}
      <div className="mt-3 flex items-baseline gap-2 text-[0.75rem]">
        <span className="lbl font-extrabold tracking-wider shrink-0">{pad2(i + 1)} / {total}</span>
        <span className="text-muted truncate min-w-0">{source(it)}</span>
        <span className="ml-auto shrink-0 font-bold tabular-nums">{score} ✓</span>
      </div>
      <div key={`${seed}-${i}`} className="fade-in mt-3">
        {it.kind === 'mcq' ? <OneShot item={it} onAnswer={answer} />
          : it.kind === 'row' ? <RowItem item={it} onAnswer={answer} />
            : it.kind === 'part' ? <PartItem item={it} onAnswer={answer} onNext={() => setI(i + 1)} last={i === total - 1} />
              : <DrillItem item={it} onAnswer={answer} />}
      </div>
      {res[i] != null && it.kind !== 'part' && <Btn className="mt-4" onClick={() => setI(i + 1)}>{i < total - 1 ? 'Next question →' : 'See my score →'}</Btn>}
      <div ref={nextBtn} className="scroll-mb-24 h-px" />
    </div>
  )
}

function MixTest({ onDone }) {
  const p = useProgress()
  const [seed, setSeed] = useState(() => seedFromLink() || newSeed())
  const [n, setN] = useState(0)
  const again = (s) => { setSeed(s); setN(n + 1) }
  return <div className="mix"><Run key={`${seed}-${n}`} seed={seed} showL3={p.showL3} onDone={onDone} onNew={again} /></div>
}

const mix = {
  id: 'mix', title: 'Random Mixed Test', levels: ['L1', 'L2'], minutes: 8,
  steps: [
    { kind: 'check', title: `${RUN} at random, new order every run`, render: ({ done }) => <MixTest onDone={done} />, say: <>
      <p>Twelve items drawn at random from every module and the readiness check: scenario questions, rapid-fire calls, and a few order, sort and match drills. Each run is a new mix in a new order.</p>
      <p>You get <b>one try</b> per question. A drill only scores if you finish it without a slip.</p>
      <p>At the end you’ll see which lessons to revisit. Share your score and your crew gets the <b>same twelve</b> to beat it.</p>
    </> },
  ],
}
export default mix
