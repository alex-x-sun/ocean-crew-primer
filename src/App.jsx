import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { SECTIONS, allLessons, coreLessons, sectionLessons, findLesson } from './content/course.js'
import { STAGE } from './content/stage.jsx'
import { useProgress } from './progress.js'
import { cx } from './components/ui.jsx'
import Tour from './components/Tour.jsx'
import { setTextScale } from './textScale.js'
import { BRAND as B } from './brand.js'
import { getBoat, has, onBoat, useBoat } from './boats.js'
import { BoatSwitch } from './components/BoatPicker.jsx'
import { BOATS, BOAT_IDS, DEFAULT_BOAT, boatChosen, setBoat } from './boats.js'

// One fixed screen: outline on the left, diagram/interaction in the centre, explanation on the
// right, lesson steps along the bottom. Changing lesson or step swaps content in place.
// Normal build: hash routes (#/l/1.1/2). Single-file preview build: in-memory routes,
// because hosted previews only allow plain #names.
const USE_HASH = !import.meta.env.VITE_SINGLE
let route = USE_HASH && typeof location !== 'undefined' ? location.hash.replace(/^#\/?/, '') : ''
const listeners = new Set()
export const go = (path) => {
  if (USE_HASH) { location.hash = '/' + path; return }
  route = path; listeners.forEach((f) => f(route))
}
function useRoute() {
  const [r, setR] = useState(route)
  useEffect(() => {
    listeners.add(setR)
    const f = () => { route = location.hash.replace(/^#\/?/, ''); setR(route) }
    if (USE_HASH) window.addEventListener('hashchange', f)
    return () => { listeners.delete(setR); window.removeEventListener('hashchange', f) }
  }, [])
  return r
}
export function Link({ to, className, children }) {
  return <a href={'#/' + to} className={className} onClick={(e) => { e.preventDefault(); go(to) }}>{children}</a>
}

const isDone = (p, l) => (l.id === 'capstone' ? !!p.capstone : !!p.lessons[l.id])
// Going further opens once the guided course is finished (the readiness check, or every core lesson).
const furtherOpen = (p) => !!p.capstone || coreLessons().every((l) => isDone(p, l))
const modLabel = (m) => (typeof m.num === 'number' ? `${pad2(m.num)}. ${m.title}` : m.title)

// Lesson content may depend on the boat type: a value can be a function of the boat, and a step or a
// walkthrough stop can be limited to some boats ({ boats: [...] }); stops about a part the boat lacks are dropped.
const forBoat = (v) => (typeof v === 'function' ? v(getBoat()) : v)
// The lesson's steps for the chosen boat, each merged with its single-screen layout data.
function stepsOf(lesson) {
  return lesson.steps.map((st, i) => ({ ...st, ...((STAGE[lesson.id] || [])[i] || {}) })).filter((x) => onBoat(x))
    .map((x) => ({ ...x, title: forBoat(x.title) }))
}
// Merge a lesson step with its single-screen layout data.
function stepView(lesson, i) {
  const s0 = stepsOf(lesson)[i]
  const tour = s0.tour && s0.tour.filter((t) => onBoat(t) && (!t.part || has(t.part))).map((t) => ({ ...t, t: forBoat(t.t), term: forBoat(t.term) }))
  const s = { ...s0, body: forBoat(s0.body), say: forBoat(s0.say), tour: tour && tour.length ? tour : undefined }
  // A figure with a walkthrough keeps the whole stage; its long text goes back to the right panel.
  const bodyCentre = s.bodyIn === 'centre' && !s.tour
  return { ...s, right: bodyCentre ? s.say : (s.body || s.say), centreBody: bodyCentre ? s.body : null }
}

const MOD_COLOR = { lang: '#e8834d', physics: '#d4a017', safety: '#c0392b', moves: '#7c63d0', finish: '#8c9a3c', further: '#2f86ce' }
const NAUT = import.meta.env.VITE_THEME === 'nautical'
// International code flags (nautical theme only), chosen so none looks like a national flag.
// O "Oscar" = man overboard; P "Blue Peter" = about to sail.
const MOD_FLAG = { lang: 'A', physics: 'K', safety: 'O', moves: 'L', finish: 'P', further: 'F' }
const KIND_FLAG = { intuition: 'I', interact: 'G', check: 'Z' }
function Flag({ code }) {
  const Y = '#f2c230', B = '#1f4e8c', R = '#c8102e', W = '#fbf8f0', K = '#0f2236'
  const g = {
    A: <><rect width="10" height="14" fill={W} /><path d="M10 0H20L15 7L20 14H10Z" fill={B} /></>,
    F: <><rect width="20" height="14" fill={W} /><path d="M10 1.2L18.5 7L10 12.8L1.5 7Z" fill={R} /></>,
    L: <><rect width="20" height="14" fill={Y} /><rect x="10" width="10" height="7" fill={K} /><rect y="7" width="10" height="7" fill={K} /></>,
    W: <><rect width="20" height="14" fill={B} /><rect x="3" y="2.5" width="14" height="9" fill={W} /><rect x="6.5" y="4.8" width="7" height="4.4" fill={R} /></>,
    N: Array.from({ length: 16 }, (_, i) => <rect key={i} x={(i % 4) * 5} y={Math.floor(i / 4) * 3.5} width="5" height="3.5" fill={(i + Math.floor(i / 4)) % 2 ? W : B} />),
    O: <><path d="M0 0H20V14Z" fill={Y} /><path d="M0 0V14H20Z" fill={R} /></>,
    P: <><rect width="20" height="14" fill={B} /><rect x="6" y="4" width="8" height="6" fill={W} /></>,
    K: <><rect width="10" height="14" fill={Y} /><rect x="10" width="10" height="14" fill={B} /></>,
    I: <><rect width="20" height="14" fill={Y} /><circle cx="10" cy="7" r="3.6" fill={K} /></>,
    G: Array.from({ length: 6 }, (_, i) => <rect key={i} x={i * (20 / 6)} width={20 / 6 + 0.05} height="14" fill={i % 2 ? B : Y} />),
    Z: <><path d="M0 0H20L10 7Z" fill={Y} /><path d="M0 0L10 7L0 14Z" fill={K} /><path d="M20 0L10 7L20 14Z" fill={R} /><path d="M0 14L10 7L20 14Z" fill={B} /></>,
  }[code]
  const shape = code === 'A' ? 'M0 0H20L15 7L20 14H0Z' : 'M0 0H20V14H0Z'
  return <svg viewBox="0 0 20 14" className="flag w-[19px] h-[13px] shrink-0 rounded-[1.5px]" aria-hidden="true"><g>{g}</g><path d={shape} fill="none" stroke={K} strokeOpacity=".45" strokeWidth="1" /></svg>
}
const pad2 = (n) => String(n).padStart(2, '0')
const NAV_KEY = `${B.storageKey}:nav2` // new key: earlier saved 'closed' states no longer apply

function Folder({ color }) {
  return <svg viewBox="0 0 20 16" className="w-[18px] h-[15px] shrink-0"><path d="M1 3.5Q1 2 2.5 2H7l2 2h8.5Q19 4 19 5.5v8Q19 15 17.5 15h-15Q1 15 1 13.5Z" fill={color} stroke="#1d1b18" strokeOpacity=".35" /></svg>
}
function FileIcon({ on }) {
  return <svg viewBox="0 0 12 14" className="w-3 h-3.5 shrink-0"><path d="M1.5 1h6l3 3v8.5h-9Z M7.5 1v3h3" fill={on ? '#fbf7f1' : 'none'} stroke={on ? '#1d1b18' : '#8b847a'} strokeWidth="1.1" strokeLinejoin="round" /></svg>
}

// ---------------- Left: collapsible course tree ----------------
function Outline({ current, onPick, onClose }) {
  const p = useProgress()
  const core = coreLessons()
  const done = core.filter((l) => isDone(p, l)).length
  const open2 = furtherOpen(p)
  const curMod = findLesson(current)?.module.id
  const [open, setOpen] = useState({ [curMod]: true })
  useEffect(() => { setOpen((o) => ({ ...o, [curMod]: true })) }, [curMod])
  const [sure, setSure] = useState(false)
  return (
    <nav className="outline-nav flex flex-col h-full bg-paper">
      <div className="flex items-center gap-2 px-4 pt-4 pb-2">
        <svg viewBox="0 0 20 16" className="w-5 h-4"><path d="M1 3.5Q1 2 2.5 2H7l2 2h8.5Q19 4 19 5.5v8Q19 15 17.5 15h-15Q1 15 1 13.5Z" fill="#1d1b18" /></svg>
        <span className="font-extrabold text-[0.875rem]">Course</span>
        <span className="ml-auto text-[0.7188rem] text-muted">{core.length} lessons</span>
        <button onClick={onClose} aria-label="Hide course outline" className="soft w-8 h-8 rounded-[9px] grid place-items-center text-[0.9375rem]">✕</button>
      </div>
      <div className="flex-1 overflow-y-auto px-2 pb-2">
        {SECTIONS.map((m) => {
          const ls = sectionLessons(m)
          if (m.further && !open2 && curMod !== m.id) return (
            <div key={m.id} className="mt-2 mx-2 rounded-lg border border-dashed border-line px-3 py-2.5 text-[0.75rem] text-muted leading-snug">
              <div className="flex items-center gap-2 font-bold text-ink/70">{NAUT ? <Flag code={MOD_FLAG[m.id]} /> : <Folder color="#c6bbac" />}{m.title} · {ls.length} lessons</div>
              <div className="mt-1">Opens after the readiness check. Take the course above in order first.</div>
            </div>
          )
          const isOpen = !!open[m.id]
          const fin = ls.filter((l) => isDone(p, l)).length
          return (
            <div key={m.id}>
              <button onClick={() => setOpen((o) => ({ ...o, [m.id]: !isOpen }))} className="w-full flex items-center gap-2.5 rounded-lg px-2 py-2 text-left hover:bg-white/60">
                <span className={cx('text-[0.625rem] text-muted transition-transform w-3', isOpen && 'rotate-90')}>▶</span>
                {NAUT ? <Flag code={MOD_FLAG[m.id]} /> : <Folder color={MOD_COLOR[m.id]} />}
                <span className="flex-1 text-[0.8125rem] font-bold leading-snug">{modLabel(m)}</span>
                <span className="text-[0.6875rem] text-muted">{fin}/{ls.length}</span>
              </button>
              {isOpen && (
                <div className="ml-[22px] pl-3 border-l border-line mb-1">
                  {ls.map((l) => {
                    const on = l.id === current
                    const ok = isDone(p, l)
                    return (
                      <button key={l.id} onClick={() => onPick(l.id)}
                        className={cx('w-full text-left flex items-start gap-2 rounded-lg px-2 py-1.5 my-0.5 text-[0.7812rem] leading-snug',
                          on ? 'pop bg-pop font-bold' : 'border-[1.5px] border-transparent hover:bg-white/60 text-ink/80')}>
                        <span className="mt-[2px]"><FileIcon on={on} /></span>
                        <span className="flex-1">{l.title}</span>
                        {ok && !on && <span className="text-ok text-[0.75rem] font-bold">✓</span>}
                      </button>
                    )
                  })}
                </div>
              )}
            </div>
          )
        })}
      </div>
      <div className="p-3 space-y-2">
        <div className="sm:hidden flex items-center justify-between gap-2 px-1 text-[0.75rem] font-bold"><span>Your boat</span><BoatSwitch /></div>
        <div className="card px-3 py-2.5">
          <div className="lbl flex items-center text-[0.7188rem] font-extrabold tracking-wider">PROGRESS<span className="ml-auto font-bold">{done} / {core.length}</span></div>
          <div className="progressbar mt-2 h-2 rounded-full border border-[#5d564e] bg-white overflow-hidden"><div className="progressfill h-full bg-[#b2d491]" style={{ width: `${(done / core.length) * 100}%` }} /></div>
        </div>
        <div className="flex items-center justify-between px-1 text-[0.7188rem] text-muted">
          <span />
          {sure
            ? <span>Reset? <button className="underline font-bold text-alert" onClick={() => { p.reset(); setSure(false) }}>Yes</button> <button className="underline" onClick={() => setSure(false)}>No</button></span>
            : <button className="underline" onClick={() => setSure(true)}>Reset</button>}
        </div>
      </div>
    </nav>
  )
}

// ---------------- Bottom: step rail ----------------
function StepRail({ lesson, step, done, onStep }) {
  const steps = stepsOf(lesson)
  const n = steps.length
  return (
    <div className="rail card px-4 pt-2 pb-2.5">
      <div className="flex items-baseline gap-2 text-[0.75rem]">
        <span className="lbl font-extrabold tracking-wider shrink-0 text-[0.6875rem]">STEP {step + 1} OF {n}</span>
        <span className="font-bold leading-snug min-w-0">{steps[step].title}</span>
      </div>
      <div className="relative flex items-center justify-between mt-1.5">
        <div className="absolute left-[calc(50%/var(--n))] right-[calc(50%/var(--n))] top-1/2 h-[1.5px] bg-[#c6bbac] track" style={{ '--n': n }} />
        <div className="absolute left-[calc(50%/var(--n))] top-1/2 h-[2.5px] -mt-px bg-ink transition-[width] duration-200 ease-out track-done" style={{ '--n': n, width: `calc((100% - 100%/${n}) * ${n > 1 ? step / (n - 1) : 0})` }} />
        {steps.map((st, i) => (
          <button key={i} onClick={() => onStep(i)} className="relative z-10 flex justify-center w-0 flex-1 group" title={st.title} aria-label={`Step ${i + 1}: ${st.title}`} aria-current={i === step ? 'step' : undefined}>
            <span className={cx('w-[28px] h-[28px] rounded-full grid place-items-center text-[0.75rem] font-bold border-[1.5px] transition',
              i === step ? 'bg-pop border-ink shadow-[1.5px_2px_0_#1d1b18] scale-110' : done[i] ? 'bg-[#e8efd9] border-ok text-ok' : i < step ? 'bg-sheet border-ink' : 'bg-sheet border-[#8b847a] text-ink/70 group-hover:border-ink')}>
              {done[i] && i !== step ? '✓' : i + 1}
            </span>
          </button>
        ))}
      </div>
    </div>
  )
}

function Pill({ children, bg }) {
  return <span className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[0.75rem] font-bold border-[1.5px] border-ink/70 whitespace-nowrap" style={{ background: bg }}>{children}</span>
}
const KIND_PILL = { intuition: ['IDEA', '#d6e5f6', '#1f63a0'], interact: ['TRY IT', '#fcdcbd', '#b8602f'], check: ['CHECK', '#e8efd9', '#2f8a43'] }

// ---------------- The single screen ----------------
const FS_KEY = `${B.storageKey}:fs`
const FS = [15, 16.5, 18, 20]
const FS_DEFAULT = 2
function useFontSize() {
  const [i, setI] = useState(() => {
    let v = null
    try { v = localStorage.getItem(FS_KEY) } catch { /* private mode */ }
    const k = v == null ? FS_DEFAULT : parseInt(v, 10)
    return k >= 0 && k < FS.length ? k : FS_DEFAULT
  })
  useEffect(() => {
    document.documentElement.style.fontSize = FS[i] + 'px'
    setTextScale(FS[i] / 16) // diagram labels follow the same steps
    try { localStorage.setItem(FS_KEY, String(i)) } catch { /* ignore */ }
  }, [i])
  return [i, setI]
}

function FontSize() {
  const [i, setI] = useFontSize()
  const b = 'w-8 h-8 grid place-items-center font-bold disabled:opacity-35'
  return (
    <div className="fsz soft rounded-[9px] flex items-center overflow-hidden" role="group" aria-label="Text size">
      <button className={b} onClick={() => setI(Math.max(0, i - 1))} disabled={i === 0} aria-label="Smaller text" title="Smaller text"><span className="text-[0.75rem]">A</span></button>
      <span className="lbl px-1 text-[0.6875rem] tabular-nums w-9 text-center" aria-live="polite">{Math.round((FS[i] / 16) * 100)}%</span>
      <button className={b} onClick={() => setI(Math.min(FS.length - 1, i + 1))} disabled={i === FS.length - 1} aria-label="Larger text" title="Larger text"><span className="text-[1.0625rem]">A</span></button>
    </div>
  )
}

function Screen({ lessonId, step }) {
  const p = useProgress()
  const found = findLesson(lessonId)
  const [done, setDone] = useState({})
  const [nav, setNav] = useState(() => {
    let saved = null
    try { saved = localStorage.getItem(NAV_KEY) } catch { /* private mode */ }
    if (saved != null) return saved === '1'
    return typeof innerWidth !== 'number' || innerWidth >= 1000 // open by default; on phones it is a drawer
  })
  const setNavP = (v) => { setNav(v); try { localStorage.setItem(NAV_KEY, v ? '1' : '0') } catch { /* ignore */ } }
  const [wide, setWide] = useState(() => typeof innerWidth === 'number' && innerWidth >= 1000)
  useEffect(() => { const f = () => setWide(innerWidth >= 1000); addEventListener('resize', f); return () => removeEventListener('resize', f) }, [])
  const centre = useRef(), right = useRef(), railRef = useRef()
  // Height the stage has on screen before the page needs to scroll: diagrams are sized to it,
  // and anything taller simply makes the page scroll (no scroll box inside the stage).
  useLayoutEffect(() => {
    const f = () => {
      const st = centre.current, rail = railRef.current
      if (!st || !rail || innerWidth < 1024) return
      const top = st.getBoundingClientRect().top + scrollY
      const avail = innerHeight - top - rail.offsetHeight - 12 - 16 - 16 - 48
      document.documentElement.style.setProperty('--stage-h', Math.max(280, Math.round(avail)) + 'px')
    }
    f()
    addEventListener('resize', f)
    return () => removeEventListener('resize', f)
  })
  const lesson = found?.lesson, mod = found?.module
  const steps = lesson ? stepsOf(lesson) : []
  const n = steps.length
  step = Math.min(Math.max(step, 0), Math.max(n - 1, 0))

  const list = allLessons()
  const idx = list.findIndex((l) => l.id === lessonId)
  const next = list[idx + 1], prev = list[idx - 1]

  const toStep = (i) => go(`l/${lessonId}/${i + 1}`)
  const pick = (id) => { if (!wide) setNavP(false); go(`l/${id}/1`) }
  const fwd = () => (step < n - 1 ? toStep(step + 1) : next && pick(next.id))
  const back = () => (step > 0 ? toStep(step - 1) : prev && go(`l/${prev.id}/${stepsOf(prev).length}`))

  // Diagrams drawn small (phones, narrow panels) get their labels boosted so they stay readable.
  useEffect(() => {
    const fit = () => document.querySelectorAll('.stage svg:not(.y3d), .explain svg').forEach((svg) => {
      const vb = svg.viewBox?.baseVal, w = svg.getBoundingClientRect().width
      if (!vb || !vb.width || !w) return
      const scale = Math.min(w / vb.width, svg.getBoundingClientRect().height / vb.height || 9)
      svg.style.setProperty('--fit', String(Math.max(1, Math.min(1.45, 0.9 / scale))))
    })
    fit()
    const ro = new ResizeObserver(fit)
    if (centre.current) ro.observe(centre.current)
    const t = setTimeout(fit, 300)
    return () => { ro.disconnect(); clearTimeout(t) }
  })
  useEffect(() => { setDone({}) }, [lessonId])
  useEffect(() => { centre.current?.scrollTo(0, 0); right.current?.scrollTo(0, 0); window.scrollTo(0, 0) }, [lessonId, step])
  // A lesson counts as done once its last step's activity is finished (or, if that step is reading only, once it's reached).
  useEffect(() => {
    if (!lesson || lessonId === 'capstone' || step !== n - 1 || p.lessons[lessonId]) return
    if (!steps[n - 1].render || done[n - 1]) p.completeLesson(lessonId)
  }, [lessonId, step, done])
  useEffect(() => {
    const k = (e) => {
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return
      if (e.key === 'ArrowRight') fwd()
      if (e.key === 'ArrowLeft') back()
      if (e.key === 'Escape' && nav && !wide) setNavP(false)
    }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  })

  if (!lesson) return <div className="p-6">Lesson not found. <Link className="underline" to="">Start again</Link></div>
  const s = stepView(lesson, step)
  const [kindLabel, kindBg, kindInk] = KIND_PILL[s.kind] || KIND_PILL.intuition
  const markDone = () => setDone((d) => ({ ...d, [step]: true }))
  const nextLabel = step < n - 1 ? `Next: ${steps[step + 1].title}` : next ? `Next lesson: ${next.title}` : null
  const core = coreLessons() // same count as the outline
  const doneCount = core.filter((l) => isDone(p, l)).length
  const modLs = sectionLessons(mod)
  const docked = nav && wide

  return (
    <div className="paper lg:min-h-screen flex flex-col">
      {/* Top bar */}
      <header className="topbar h-[54px] shrink-0 lg:sticky lg:top-0 flex items-center gap-3 px-3 lg:px-4 bg-gradient-to-b from-white/30 to-transparent shadow-[0_1px_0_rgba(255,255,255,.6),0_8px_18px_-16px_rgba(80,60,35,.45)] relative z-20">
        <button onClick={() => setNavP(!nav)} aria-label={nav ? 'Hide course outline' : 'Show course outline'} className={cx('w-9 h-9 rounded-[9px] grid place-items-center', nav ? 'pop bg-pop' : 'soft')}>
          <svg viewBox="0 0 16 12" className="w-4 h-3"><path d="M1 1h14M1 6h14M1 11h14" stroke="#1d1b18" strokeWidth="1.6" strokeLinecap="round" /></svg>
        </button>
        <a href="#/" onClick={(e) => { e.preventDefault(); go('') }} title="Continue where you left off" className="flex items-center gap-2 font-extrabold text-[1rem] tracking-tight">
          <svg viewBox="0 0 14 18" className="brand-flag w-[13px] h-[17px] shrink-0" aria-hidden="true"><rect x="1" y="1" width="1.3" height="16" fill="currentColor" /><path d="M2.2 1.6 13 5.4 2.2 9.2z" fill="#c8102e" /></svg>
          <span>{B.name.before} <span className="brand-mark">{B.name.mark}</span> {B.name.after}</span>
        </a>
        <div className="ml-auto flex items-center gap-2">
          <BoatSwitch home />
          <GitHubLink />
          <FontSize />
          <span className="soft rounded-[9px] px-3 py-1.5 text-[0.75rem] font-bold hidden sm:inline-flex items-center gap-2">
            <span className="w-16 h-1.5 rounded-full bg-[#e6ddd0] overflow-hidden"><span className="block h-full bg-[#7fc278]" style={{ width: `${(doneCount / core.length) * 100}%` }} /></span>
            {doneCount}/{core.length} lessons
          </span>
        </div>
      </header>

      <div className="flex-1 flex relative">
        {/* Course tree: docked on wide screens, a drawer otherwise */}
        {docked && <aside className="w-[250px] xl:w-[290px] shrink-0 sticky top-[54px] self-start h-[calc(100vh-54px)] border-r border-line shadow-[0_0_60px_-18px_rgba(80,60,35,.45)]"><Outline current={lessonId} onPick={pick} onClose={() => setNavP(false)} /></aside>}
        {nav && !wide && (
          <div className="fixed inset-0 z-40 flex">
            <div className="w-[88%] max-w-[330px] h-full shadow-[0_0_60px_-18px_rgba(80,60,35,.45)]"><Outline current={lessonId} onPick={pick} onClose={() => setNavP(false)} /></div>
            <button aria-label="Close course outline" className="flex-1 bg-[rgba(58,44,28,.24)]" onClick={() => setNavP(false)} />
          </div>
        )}

        <div className="flex-1 min-w-0 flex flex-col lg:grid lg:grid-cols-[minmax(0,1fr)_min(18.75rem,34vw)] xl:grid-cols-[minmax(0,1fr)_min(21.25rem,30vw)] gap-3 p-3 lg:p-4 lg:pt-3">
          {/* Sheet: lesson header, stage, step rail */}
          <main className="sheet flex flex-col min-w-0 lg:min-h-[calc(100vh-54px-1.75rem)] gap-3 rounded-[14px] border border-line bg-sheet px-3 lg:px-4 pb-3 lg:pb-4 shadow-[inset_0_1px_0_rgba(255,255,255,.8),0_1px_0_rgba(80,60,35,.05),0_18px_40px_-30px_rgba(80,60,35,.45)]">
            <div className="pt-3">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                <div className="text-[0.7812rem] text-ink/80 leading-snug min-w-0 flex-1 basis-[15rem]">{modLabel(mod)}<span className="mx-2 text-muted">/</span><span className="whitespace-nowrap">Lesson {modLs.indexOf(lesson) + 1} of {modLs.length}</span></div>
                <div className="flex flex-wrap gap-2">
                  <Pill bg="#fbe5bd">◷ {lesson.minutes} min</Pill>
                  <span className="hidden sm:contents"><Pill bg="#ebe3f1">☰ {n} steps</Pill></span>
                </div>
              </div>
              <h1 className="text-[1.25rem] xl:text-[1.5625rem] font-extrabold leading-tight tracking-tight mt-1.5">{lesson.title}</h1>
            </div>

            {lessonId === allLessons()[0].id && step === 0 && <BoatPrompt />}
            <section ref={centre} className="card stage-bg stage-box flex-1 min-h-[360px]">
              <div key={lessonId + '/' + step} className={cx('stage fade-in p-4 lg:p-6 min-h-full flex flex-col justify-center gap-4', s.render && 'has-render')}>
                {(() => {
                  const vis = s.visual && (s.tour ? <Tour visual={s.visual} items={s.tour} /> : s.visual)
                  return vis && s.centreBody
                    ? <div className={cx('grid gap-6 items-center', s.tour ? 'xl:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]' : 'xl:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]')}><div>{vis}</div><div className="centre-body">{s.centreBody}</div></div>
                    : <>{vis && <div>{vis}</div>}{s.centreBody && <div className="centre-body">{s.centreBody}</div>}</>
                })()}
                {s.render && <div>{s.render({ done: markDone })}</div>}
              </div>
            </section>

            <div ref={railRef} className="lg:sticky lg:bottom-2 lg:z-10"><StepRail lesson={lesson} step={step} done={done} onStep={toStep} /></div>
          </main>

          {/* Guide: explanation for this step + navigation */}
          <aside className="guide card flex flex-col min-h-0 lg:sticky lg:top-[calc(54px+.75rem)] lg:self-start lg:h-[calc(100vh-54px-1.75rem)]">
            <div ref={right} key={lessonId + '/' + step} className="fade-in flex-1 min-h-0 overflow-y-auto px-4 pt-4 pb-3">
              <div className="flex items-center gap-2">
                <span className="lbl text-[0.75rem] font-extrabold tracking-wider">STEP {step + 1} / {n}</span>
                <span className="kind lbl ml-auto inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-[0.6562rem] font-extrabold tracking-wider border-[1.5px]" style={NAUT ? undefined : { background: kindBg, color: kindInk, borderColor: kindInk }}>{NAUT && <Flag code={KIND_FLAG[s.kind] || 'I'} />}{kindLabel}</span>
              </div>
              <h2 className="text-[1.125rem] font-extrabold leading-snug mt-3">{s.title}</h2>
              <div className="explain mt-2.5 text-[0.8438rem] leading-[1.7] text-ink-2">{s.right}</div>
            </div>
            <div className="hidden sm:block px-4 pb-3 pt-2 space-y-2 border-t border-line">
              <div className="flex gap-2.5 pt-1">
                <button onClick={back} disabled={step === 0 && !prev} className="soft rounded-[9px] px-3 py-2 text-[0.8125rem] font-bold disabled:opacity-40">← Back</button>
                {nextLabel
                  ? <button onClick={fwd} className={cx('pop flex-1 min-w-0 rounded-[9px] px-3 py-2 text-[0.8125rem] font-bold text-left leading-snug', step < n - 1 ? 'bg-pop' : 'bg-[#fcdcbd]')}>{nextLabel} →</button>
                  : <div className="flex-1 grid place-items-center text-[0.8125rem] font-bold text-ok">✓ That’s the whole primer</div>}
              </div>
              <div className="hidden lg:flex items-center justify-center gap-1.5 text-[0.6875rem] text-muted"><kbd className="soft rounded px-1">←</kbd><kbd className="soft rounded px-1">→</kbd> step</div>
            </div>
          </aside>
        </div>
      </div>
      <Footer />
      {/* Phones: Back / Next stay at hand below every interaction */}
      <nav aria-label="Step navigation" className="sm:hidden sticky bottom-0 z-30 flex gap-2.5 px-3 py-2.5 bg-sheet border-t border-line shadow-[0_-8px_18px_-14px_rgba(80,60,35,.5)]">
        <button onClick={back} disabled={step === 0 && !prev} className="soft rounded-[9px] px-3 py-2.5 text-[0.875rem] font-bold disabled:opacity-40">← Back</button>
        {nextLabel
          ? <button onClick={fwd} className={cx('pop flex-1 min-w-0 rounded-[9px] px-3 py-2.5 text-[0.875rem] font-bold text-left leading-snug truncate', step < n - 1 ? 'bg-pop' : 'bg-[#fcdcbd]')}>{nextLabel} →</button>
          : <div className="flex-1 grid place-items-center text-[0.875rem] font-bold text-ok">✓ That’s the whole primer</div>}
      </nav>
    </div>
  )
}

// First visit only: a one-line boat choice above the first lesson. Picking one (or closing it) hides it for good;
// the boat can be changed any time from the top bar (or the course outline on phones).
function BoatPrompt() {
  const [hidden, setHidden] = useState(() => boatChosen())
  if (hidden) return null
  const pick = (id) => { setHidden(true); setBoat(id) }
  return (
    <div role="group" aria-labelledby="boat-q" className="boat-prompt card flex flex-wrap items-center gap-x-3 gap-y-2 px-3.5 py-2.5">
      <span id="boat-q" className="text-[0.875rem] font-extrabold">Which boat will you sail?</span>
      <span className="flex flex-wrap gap-1.5">
        {BOAT_IDS.map((id) => <button key={id} type="button" onClick={() => pick(id)} title={BOATS[id].who} className="soft rounded-full px-3 py-1 text-[0.8125rem] font-bold hover:bg-white">{BOATS[id].name}</button>)}
      </span>
      <button type="button" onClick={() => pick(DEFAULT_BOAT)} className="ml-auto text-[0.75rem] font-semibold text-muted underline underline-offset-4 hover:text-ink">Not sure, skip</button>
    </div>
  )
}

// Licence and credits (open-source edition)
function Footer() {
  if (!B.footer) return null
  return (
    <footer className="w-full max-w-[1100px] mx-auto px-4 lg:px-8 pt-2 pb-8 text-[0.8125rem] text-muted flex flex-wrap gap-x-2 gap-y-1">
      <span>{B.footer.license}</span><span>·</span>
      <span>Built by <a href={B.footer.authorUrl} target="_blank" rel="noopener" className="underline font-semibold text-ink-2">{B.footer.author}</a></span><span>·</span>
      <span>{B.footer.note}</span>
      {B.github && <><span>·</span><a href={B.github} target="_blank" rel="noopener" className="underline font-semibold text-ink-2">Source on GitHub</a></>}
    </footer>
  )
}

// Repository link in the top bar (open-source edition)
function GitHubLink() {
  if (!B.github) return null
  return (
    <a href={B.github} target="_blank" rel="noopener" aria-label="Source code on GitHub" title="Source code on GitHub" className="soft w-9 h-9 rounded-[9px] grid place-items-center">
      <svg viewBox="0 0 16 16" className="w-[18px] h-[18px]" aria-hidden="true"><path fill="#1d1b18" d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z"/></svg>
    </a>
  )
}

export default function App() {
  const boat = useBoat()
  const r = useRoute()
  const p = useProgress()
  const [a, b, c] = r.split('/')
  // No home page: an empty route (or an old #/home, #/print link) opens the next unfinished lesson.
  let id = a === 'l' && b ? decodeURIComponent(b) : null
  if (!id || !findLesson(id)) id = (coreLessons().find((l) => !isDone(p, l)) || allLessons()[0]).id
  const step = Math.max(0, (parseInt(c, 10) || 1) - 1)
  // Lesson texts and drills are built for one boat type: changing it rebuilds the lesson screen.
  return <Screen key={boat} lessonId={id} step={step} />
}
