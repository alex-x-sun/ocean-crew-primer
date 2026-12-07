import { Suspense, lazy, useEffect, useLayoutEffect, useRef, useState } from 'react'
const PocketGuide = lazy(() => import('./guide/PocketGuide.jsx'))
import { MODULES, SECTIONS, allLessons, findLesson } from './content/course.js'
import { STAGE } from './content/stage.jsx'
import { useProgress } from './progress.js'
import { LevelBadge, cx } from './components/ui.jsx'
import Tour from './components/Tour.jsx'
import { setTextScale } from './textScale.js'
import { BRAND as B } from './brand.js'
import { getBoat, has, onBoat, useBoat } from './boats.js'
import { BoatCards, BoatSwitch } from './components/BoatPicker.jsx'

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

const visible = (l, showL3) => showL3 || !l.l3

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

const MOD_COLOR = { m1: '#e8834d', physics: '#d4a017', m2: '#2f86ce', m3: '#7c63d0', m4: '#2a9d8f', m5: '#d9577a', m6: '#c0392b', finish: '#8c9a3c' }
const NAUT = import.meta.env.VITE_THEME === 'nautical'
// International code flags (nautical theme only), chosen so none looks like a national flag.
// O "Oscar" = man overboard; P "Blue Peter" = about to sail.
const MOD_FLAG = { m1: 'A', physics: 'K', m2: 'F', m3: 'L', m4: 'W', m5: 'N', m6: 'O', finish: 'P' }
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
  const core = allLessons().filter((l) => visible(l, p.showL3))
  const done = core.filter((l) => (l.id === 'capstone' ? p.capstone : p.lessons[l.id])).length
  const curMod = findLesson(current)?.module.id
  const [open, setOpen] = useState({ [curMod]: true })
  useEffect(() => { setOpen((o) => ({ ...o, [curMod]: true })) }, [curMod])
  const [sure, setSure] = useState(false)
  return (
    <nav className="outline-nav flex flex-col h-full bg-paper">
      <div className="flex items-center gap-2 px-4 pt-4 pb-2">
        <svg viewBox="0 0 20 16" className="w-5 h-4"><path d="M1 3.5Q1 2 2.5 2H7l2 2h8.5Q19 4 19 5.5v8Q19 15 17.5 15h-15Q1 15 1 13.5Z" fill="#1d1b18" /></svg>
        <span className="font-extrabold text-[0.875rem]">Course</span>
        <span className="ml-auto text-[0.7188rem] text-muted">{allLessons().filter((l) => visible(l, p.showL3)).length} lessons</span>
        <button onClick={onClose} aria-label="Hide course outline" className="soft w-8 h-8 rounded-[9px] grid place-items-center text-[0.9375rem]">✕</button>
      </div>
      <div className="flex-1 overflow-y-auto px-2 pb-2">
        {SECTIONS.map((m) => {
          const ls = m.lessons.filter((l) => visible(l, p.showL3))
          const isOpen = !!open[m.id]
          const fin = ls.filter((l) => (l.id === 'capstone' ? p.capstone : p.lessons[l.id])).length
          return (
            <div key={m.id}>
              <button onClick={() => setOpen((o) => ({ ...o, [m.id]: !isOpen }))} className="w-full flex items-center gap-2.5 rounded-lg px-2 py-2 text-left hover:bg-white/60">
                <span className={cx('text-[0.625rem] text-muted transition-transform w-3', isOpen && 'rotate-90')}>▶</span>
                {NAUT ? <Flag code={MOD_FLAG[m.id]} /> : <Folder color={MOD_COLOR[m.id]} />}
                <span className="flex-1 text-[0.8125rem] font-bold leading-snug">{m.id === 'finish' ? m.title : `${pad2(m.num)}. ${m.title}`}</span>
                <span className="text-[0.6875rem] text-muted">{fin}/{ls.length}</span>
              </button>
              {isOpen && (
                <div className="ml-[22px] pl-3 border-l border-line mb-1">
                  {ls.map((l) => {
                    const on = l.id === current
                    const ok = l.id === 'capstone' ? !!p.capstone : !!p.lessons[l.id]
                    return (
                      <button key={l.id} onClick={() => onPick(l.id)}
                        className={cx('w-full text-left flex items-start gap-2 rounded-lg px-2 py-1.5 my-0.5 text-[0.7812rem] leading-snug',
                          on ? 'pop bg-pop font-bold' : 'border-[1.5px] border-transparent hover:bg-white/60 text-ink/80')}>
                        <span className="mt-[2px]"><FileIcon on={on} /></span>
                        <span className="flex-1">{l.title}{l.l3 && <span className="ml-1 text-[0.625rem] font-extrabold text-l3">{B.l3Tag}</span>}</span>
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
          <label className="flex items-center gap-1.5 cursor-pointer"><input type="checkbox" checked={p.showL3} onChange={(e) => p.setShowL3(e.target.checked)} className="accent-[#3f8f4e]" />{B.l3Toggle}</label>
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

  const list = allLessons().filter((l) => visible(l, p.showL3))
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
  const core = allLessons().filter((l) => visible(l, p.showL3)) // same count as the outline
  const doneCount = core.filter((l) => (l.id === 'capstone' ? p.capstone : p.lessons[l.id])).length
  const docked = nav && wide

  return (
    <div className="paper lg:min-h-screen flex flex-col">
      {/* Top bar */}
      <header className="topbar h-[54px] shrink-0 lg:sticky lg:top-0 flex items-center gap-3 px-3 lg:px-4 bg-gradient-to-b from-white/30 to-transparent shadow-[0_1px_0_rgba(255,255,255,.6),0_8px_18px_-16px_rgba(80,60,35,.45)] relative z-20">
        <button onClick={() => setNavP(!nav)} aria-label={nav ? 'Hide course outline' : 'Show course outline'} className={cx('w-9 h-9 rounded-[9px] grid place-items-center', nav ? 'pop bg-pop' : 'soft')}>
          <svg viewBox="0 0 16 12" className="w-4 h-3"><path d="M1 1h14M1 6h14M1 11h14" stroke="#1d1b18" strokeWidth="1.6" strokeLinecap="round" /></svg>
        </button>
        <a href="#/" onClick={(e) => { e.preventDefault(); go('') }} title="Course overview" className="flex items-center gap-2 font-extrabold text-[1rem] tracking-tight">
          <span className="text-[1.125rem]">⛵</span>{B.name.before} <span className="bg-pop px-1 rounded-sm">{B.name.mark}</span> {B.name.after}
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
                <div className="text-[0.7812rem] text-ink/80 leading-snug min-w-0 flex-1 basis-[15rem]">{mod.id === 'finish' ? mod.title : `${pad2(mod.num)}. ${mod.title}`}<span className="mx-2 text-muted">/</span><span className="whitespace-nowrap">Lesson {mod.lessons.indexOf(lesson) + 1} of {mod.lessons.length}</span></div>
                <div className="flex flex-wrap gap-2">
                  <Pill bg="#fbe5bd">◷ {lesson.minutes} min</Pill>
                  {lesson.levels.map((x) => <LevelBadge key={x} level={x} />)}
                  <span className="hidden sm:contents"><Pill bg="#ebe3f1">☰ {n} steps</Pill></span>
                </div>
              </div>
              <h1 className="text-[1.25rem] xl:text-[1.5625rem] font-extrabold leading-tight tracking-tight mt-1.5">{lesson.title}</h1>
            </div>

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

function DownloadIcon() {
  return <svg viewBox="0 0 16 16" className="w-4 h-4 shrink-0" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="M8 2v8M4.5 6.8 8 10.3l3.5-3.5M2.5 13.5h11" /></svg>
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

// ---------------- Home: course overview ----------------
function Home() {
  const p = useProgress()
  const list = allLessons().filter((l) => visible(l, p.showL3))
  const isDone = (l) => (l.id === 'capstone' ? !!p.capstone : !!p.lessons[l.id])
  const doneN = list.filter(isDone).length
  const mins = list.reduce((a, l) => a + (l.minutes || 0), 0)
  const nextL = list.find((l) => !isDone(l)) || list[0]
  const started = doneN > 0
  return (
    <div className="paper min-h-screen flex flex-col">
      <header className="topbar h-[54px] shrink-0 flex items-center gap-3 px-3 lg:px-4 relative z-20">
        <div className="flex items-center gap-2 font-extrabold text-[1rem] tracking-tight">
          <span className="text-[1.125rem]">⛵</span>{B.name.before} <span className="bg-pop px-1 rounded-sm">{B.name.mark}</span> {B.name.after}
        </div>
        <div className="ml-auto flex items-center gap-2"><BoatSwitch home /><GitHubLink /><FontSize /></div>
      </header>
      <main className="home w-full max-w-[1100px] mx-auto px-4 lg:px-8 py-6 lg:py-10 flex flex-col gap-6">
        <section className="sheet rounded-[14px] border border-line bg-sheet px-5 lg:px-10 py-8 lg:py-10 grid lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] gap-8 items-center">
          <div>
            <div className="lbl text-[0.75rem] font-extrabold tracking-wider text-muted">BEFORE YOU STEP ON BOARD</div>
            <h1 className="text-[2rem] lg:text-[2.5rem] font-extrabold leading-tight tracking-tight mt-2 text-balance lg:text-wrap">Learn the boat, the calls and the red lines.</h1>
            <p className="mt-3 text-[1rem] leading-relaxed text-ink-2 max-w-[38rem]">A hands-on primer for new crew: turn the 3D boat, trim the sails, run the tack calls and practise the emergencies, so day one on deck already feels familiar.</p>
            <div className="hero-actions mt-7 flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-3">
              <button onClick={() => go(`l/${nextL.id}/1`)} className="pop bg-pop h-12 rounded-[10px] px-6 text-[1rem] font-bold inline-flex items-center justify-center gap-2">{started ? `Continue: ${nextL.title}` : 'Start the primer'}<span aria-hidden="true">→</span></button>
              {B.pocketGuide && B.pocketGuide !== 'soon' && (
                <a href={B.pocketGuide.a5} download className="soft h-12 rounded-[10px] px-5 text-[0.9375rem] font-bold inline-flex items-center justify-center gap-2.5 hover:bg-white transition-colors">
                  <DownloadIcon />Pocket guide<span className="font-semibold text-muted text-[0.8125rem]">A5 PDF</span>
                </a>
              )}
              {B.pocketGuide?.booklet && <a href={B.pocketGuide.booklet} download className="text-[0.8125rem] font-semibold text-muted underline decoration-[#a99c7c] underline-offset-4 hover:text-ink self-center sm:self-auto">A4 booklet</a>}
              {B.pocketGuide === 'soon' && <span title="Coming soon" className="soft h-12 rounded-[10px] px-5 text-[0.9375rem] font-bold inline-flex items-center justify-center gap-2.5 opacity-60 cursor-not-allowed"><DownloadIcon />Pocket guide<span className="font-semibold text-muted text-[0.8125rem]">coming soon</span></span>}
            </div>
            {B.highlights?.length > 0 && (
              <ul className="hero-highlights mt-5 flex flex-wrap gap-x-4 gap-y-1.5 text-[0.8125rem] font-semibold text-ink-2" aria-label="About this primer">
                {B.highlights.map((h) => <li key={h} className="inline-flex items-center gap-1.5"><svg viewBox="0 0 12 12" className="w-3 h-3 shrink-0" aria-hidden="true"><path d="M2 6.3l2.6 2.6L10 3.4" fill="none" stroke="#2a9d8f" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>{h}</li>)}
              </ul>
            )}
          </div>
          <div className="grid grid-cols-3 gap-3 text-center max-lg:order-last">
            {[[MODULES.length, 'modules'], [list.length, 'lessons'], [`~${Math.round(mins / 5) * 5}`, 'minutes']].map(([v, k]) => (
              <div key={k} className="card py-4"><div className="text-[1.75rem] font-extrabold leading-none">{v}</div><div className="lbl text-[0.6875rem] tracking-wider mt-1.5 text-muted">{k.toUpperCase()}</div></div>
            ))}
            <div className="col-span-3 card px-4 py-3 text-left">
              <div className="lbl flex text-[0.7188rem] font-extrabold tracking-wider">PROGRESS<span className="ml-auto">{doneN} / {list.length}</span></div>
              <div className="progressbar mt-2 h-2 rounded-full border border-[#5d564e] bg-white overflow-hidden"><div className="progressfill h-full bg-[#b2d491]" style={{ width: `${(doneN / list.length) * 100}%` }} /></div>
            </div>
          </div>
          {B.quickLabs && (
            <div className="lg:col-span-2 -mt-2 pt-6 border-t border-line">
              <div className="lbl text-[0.6875rem] font-extrabold tracking-wider text-muted">OR JUMP STRAIGHT INTO A LAB</div>
              <div className="mt-3 grid sm:grid-cols-3 gap-2.5">
                {B.quickLabs.map((q) => {
                  const mod = findLesson(q.to.split('/')[1])?.module
                  return (
                    <a key={q.to} href={`#/${q.to}`} onClick={(e) => { e.preventDefault(); go(q.to) }} className="lab-tile group soft rounded-[10px] px-3.5 py-2.5 flex items-center gap-2 hover:bg-white transition-colors">
                      <span className="min-w-0">
                        {mod && <span className="block lbl text-[0.625rem] font-extrabold tracking-wider text-muted">MODULE {pad2(mod.num)}</span>}
                        <span className="block text-[0.875rem] font-bold leading-snug">{q.label}</span>
                      </span>
                      <span aria-hidden="true" className="ml-auto text-muted transition-transform group-hover:translate-x-0.5">→</span>
                    </a>
                  )
                })}
              </div>
            </div>
          )}
        </section>
        <BoatCards started={started} />
        <section className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {SECTIONS.map((m) => {
            const ls = m.lessons.filter((l) => visible(l, p.showL3))
            const fin = ls.filter(isDone).length
            const mm = ls.reduce((a, l) => a + (l.minutes || 0), 0)
            return (
              <button key={m.id} onClick={() => go(`l/${ls[0].id}/1`)} className={cx('card text-left px-4 py-4 flex flex-col gap-2 hover:-translate-y-0.5 transition', m.id === 'finish' && 'sm:col-span-2 lg:col-span-3')}>
                <div className="flex items-center gap-2.5">
                  {NAUT ? <Flag code={MOD_FLAG[m.id]} /> : <Folder color={MOD_COLOR[m.id]} />}
                  <span className="lbl text-[0.75rem] font-extrabold tracking-wider text-muted">{m.id === 'finish' ? 'FINAL CHECK' : `MODULE ${pad2(m.num)}`}</span>
                  <span className="ml-auto text-[0.75rem] font-bold text-muted">{fin}/{ls.length}</span>
                </div>
                <div className="text-[1.0625rem] font-extrabold leading-snug">{m.title}</div>
                <ul className="text-[0.8125rem] text-ink-2 leading-snug space-y-0.5">{ls.map((l) => <li key={l.id}>{isDone(l) ? '✓ ' : '· '}{l.title}</li>)}</ul>
                <div className="mt-auto pt-1 text-[0.75rem] text-muted">◷ {mm} min</div>
              </button>
            )
          })}
        </section>
      </main>
      <Footer />
    </div>
  )
}

export default function App() {
  const boat = useBoat()
  const r = useRoute()
  const p = useProgress()
  const [a, b, c] = r.split('/')
  if (!r || a === 'home') return <Home />
  if (a === 'print') return <Suspense fallback={null}><PocketGuide /></Suspense>
  let id = a === 'l' && b ? decodeURIComponent(b) : null
  if (!id || !findLesson(id)) id = (allLessons().find((l) => visible(l, p.showL3) && l.id !== 'capstone' && !p.lessons[l.id]) || allLessons()[0]).id
  const step = Math.max(0, (parseInt(c, 10) || 1) - 1)
  // Lesson texts and drills are built for one boat type: changing it rebuilds the lesson screen.
  return <Screen key={boat} lessonId={id} step={step} />
}
