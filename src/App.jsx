import { Component, Suspense, lazy, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { SECTIONS, allLessons, coreLessons, sectionLessons, findLesson } from './content/course.js'
import { useProgress } from './progress.js'
import { cx } from './components/ui.jsx'
import { FigureOrPlate, platesFor } from './components/Plate.jsx'
import { setTextScale } from './textScale.js'
import { BRAND as B } from './brand.js'
import { getBoat, onBoat, useBoat } from './boats.js'
import { BoatSwitch } from './components/BoatPicker.jsx'
import { BOATS, BOAT_IDS, DEFAULT_BOAT, boatChosen, setBoat } from './boats.js'
// The 3D bench (#/lab) is a development tool: it is not in the production bundle.
const Lab = import.meta.env.DEV ? lazy(() => import('./world/lab/index.jsx')) : null
const Game = lazy(() => import('./game/Game.jsx')) // "Go sailing": the open-water game, its own chunk
import Stage3D from './world/Stage3D.jsx'
import SoundToggle from './components/SoundToggle.jsx'

// One study screen, laid out like an annotated plate: the lesson's big title top-left, the figure large in
// the centre with its notes placed on it, the step's note card lower left, thumbnails of the lesson's steps
// along the bottom and Back / Next bottom right. The course outline is a drawer. Changing lesson or step swaps content in place.
// Hash routes: #/l/<lesson>/<step>.
let route = typeof location !== 'undefined' ? location.hash.replace(/^#\/?/, '') : ''
export const go = (path) => { location.hash = '/' + path }
function useRoute() {
  const [r, setR] = useState(route)
  useEffect(() => {
    const f = () => { route = location.hash.replace(/^#\/?/, ''); setR(route) }
    window.addEventListener('hashchange', f)
    return () => window.removeEventListener('hashchange', f)
  }, [])
  return r
}
export function Link({ to, className, children }) {
  return <a href={'#/' + to} className={className} onClick={(e) => { e.preventDefault(); go(to) }}>{children}</a>
}

// A lesson is done once its last step has been opened. Nothing is locked and nothing is graded.
const isDone = (p, l) => !!p.lessons[l.id]
const modLabel = (m) => (typeof m.num === 'number' ? `${pad2(m.num)}. ${m.title}` : m.title)

// Lesson content may depend on the boat type: a value can be a function of the boat, and a step or a
// walkthrough stop can be limited to some boats ({ boats: [...] }); stops about a part the boat lacks are dropped.
const forBoat = (v) => (typeof v === 'function' ? v(getBoat()) : v)
// The lesson's steps for the chosen boat.
function stepsOf(lesson) {
  return lesson.steps.filter((x) => onBoat(x)).map((x) => ({ ...x, title: forBoat(x.title) }))
}
// One step, with its texts resolved for the chosen boat. `say` (or `body`) is the note card;
// a wide body (cards, lists) can go in the centre instead with bodyIn: 'centre'.
function stepView(lesson, i) {
  const s0 = stepsOf(lesson)[i]
  const s = { ...s0, body: forBoat(s0.body), say: forBoat(s0.say) }
  const bodyCentre = s.bodyIn === 'centre'
  return { ...s, right: bodyCentre ? s.say : (s.body || s.say), centreBody: bodyCentre ? s.body : null }
}

const MOD_COLOR = { alongside: '#e8834d', undersail: '#2f86ce', trouble: '#c0392b', home: '#8c9a3c', knots: '#b8602f', more: '#7c63d0' }
const NAUT = import.meta.env.VITE_THEME === 'nautical'

// One step going wrong must not take the book with it: the step shows a short note, the rest stays usable.
class SceneGuard extends Component {
  state = { err: null }
  static getDerivedStateFromError(err) { return { err } }
  componentDidCatch(err) { console.error(err) }
  render() {
    if (!this.state.err) return this.props.children
    return (
      <div className="w3d-nogl">
        <div className="w3d-panel">
          <b>This step did not load.</b>
          <p>Reload the page to try again. The other steps are not affected.</p>
          <button type="button" className="w3d-btn on" onClick={() => location.reload()}>Reload</button>
        </div>
      </div>
    )
  }
}
// International code flags (nautical theme only), chosen so none looks like a national flag.
// O "Oscar" = man overboard; P "Blue Peter" = about to sail.
const MOD_FLAG = { alongside: 'P', undersail: 'K', trouble: 'O', home: 'A', knots: 'W', more: 'F' }
const KIND_FLAG = { look: 'I', do: 'G' }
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
                        <span className="flex-1">{l.title}{l.star && <span className="ml-1 text-[#c2571f]" title="Must know" aria-label="must know">★</span>}</span>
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
        <a href="#/sail" className="game-card" onClick={() => onClose?.()}><span className="lbl">THE OPEN WATER</span><b>Go sailing →</b><span>Passages to make, marks to round, things to fetch and to dodge.</span></a>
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

// ---------------- Bottom: thumbnail strip of the lesson's steps ----------------
// One small tile per step (its kind drawn as a code flag / colour chip), the number underneath.
function KindGlyph({ kind }) {
  if (NAUT) return <Flag code={KIND_FLAG[kind] || 'I'} />
  const [, bg, ink] = KIND_PILL[kind] || KIND_PILL.look
  return <span className="w-[19px] h-[13px] rounded-[2px] border-[1.5px]" style={{ background: bg, borderColor: ink }} />
}
function StepStrip({ lesson, step, done, onStep }) {
  const steps = stepsOf(lesson)
  return (
    <nav aria-label="Steps in this lesson" className="s-strip flex items-end justify-center gap-2.5 sm:gap-3.5">
      {steps.map((st, i) => {
        const on = i === step
        return (
          <button key={i} onClick={() => onStep(i)} title={st.title} aria-label={`Step ${i + 1}: ${st.title}`} aria-current={on ? 'step' : undefined}
            className={cx('s-thumb group flex flex-col items-center gap-1.5', on && 'on', done[i] && 'done')}>
            <span className="s-tile">
              <KindGlyph kind={st.kind} />
              <span className="s-tile-kind lbl">{(KIND_PILL[st.kind] || KIND_PILL.look)[0]}</span>
              {done[i] && <span className="s-tick" aria-hidden="true">✓</span>}
            </span>
            <span className="s-num lbl">{pad2(i + 1)}</span>
          </button>
        )
      })}
    </nav>
  )
}

// Two kinds of step: something to look at, something to do.
const KIND_PILL = { look: ['LOOK', '#d6e5f6', '#1f63a0'], do: ['DO', '#fcdcbd', '#b8602f'] }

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
  // The course outline is a drawer on every screen size: the stage keeps the whole width.
  const [nav, setNavP] = useState(false)
  const centre = useRef(), railRef = useRef()
  const rung = useRef('') // the step whose "done" has already been marked (a scene may say it more than once)
  // The figure is sized to the canvas: on wide screens the whole lesson is one screen, and the canvas
  // between the header and the step strip is what the figure gets (anything taller scrolls inside it).
  useLayoutEffect(() => {
    const f = () => {
      const st = centre.current
      if (!st || innerWidth < 1024) return
      document.documentElement.style.setProperty('--stage-h', Math.max(280, Math.round(st.clientHeight - 16)) + 'px')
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
  const pick = (id) => { setNavP(false); go(`l/${id}/1`) }
  // Crossing from one lesson into the next: a line that says what is behind you and what comes now. No marks given.
  const [crossed, setCrossed] = useState(null)
  const fwd = () => {
    if (step < n - 1) return toStep(step + 1)
    if (!next) return
    const nm = findLesson(next.id)?.module
    setCrossed({ key: next.id, from: lesson.title, chapter: nm && mod && nm !== mod ? mod.title : null, to: nm && mod && nm !== mod ? nm.title : next.title })
    pick(next.id)
  }
  useEffect(() => { if (!crossed) return; const t = setTimeout(() => setCrossed(null), 4200); return () => clearTimeout(t) }, [crossed])
  // the picture's pinned tags belong to the step that put them there: they go with it, before the next scene's code arrives
  useEffect(() => () => { try { window.__world?.spots?.reset?.() } catch { /* the world may not be up yet */ } }, [lessonId, step])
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
  // 3D steps load their scene file on demand; ask for this one and the next now, so Next does not wait.
  useEffect(() => {
    steps[step]?.scene?.preload?.()
    const nx = steps[step + 1] || (next && stepsOf(next)[0])
    const t = setTimeout(() => nx?.scene?.preload?.(), 1500)
    return () => clearTimeout(t)
  }, [lessonId, step])
  useEffect(() => { centre.current?.scrollTo(0, 0); window.scrollTo(0, 0) }, [lessonId, step])
  // A lesson counts as done once its last step has been opened.
  useEffect(() => {
    if (lesson && step === n - 1 && !p.lessons[lessonId]) p.completeLesson(lessonId)
  }, [lessonId, step])
  useEffect(() => {
    const k = (e) => { // the arrow keys belong to the wheel and the grips: no key turns the page
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return
      if (e.key === 'Escape' && nav) setNavP(false)
    }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  })

  if (!lesson) return <div className="p-6">Lesson not found. <Link className="underline" to="">Start again</Link></div>
  const s = stepView(lesson, step)
  const [kindLabel] = KIND_PILL[s.kind] || KIND_PILL.look
  // A scene says when its job has been done. Nothing is scored: the step's tile gets its tick, the Next button
  // stirs once, and (sound on) there is a soft two-note chime on steps where there was something to do.
  const markDone = () => {
    const k = lessonId + '/' + step
    if (rung.current === k) return
    rung.current = k
    if (s.kind === 'do') { try { window.__world?.audio?.play?.('chime') } catch { /* no sound is fine */ } }
    setDone((d) => ({ ...d, [step]: true }))
  }
  const nextLabel = step < n - 1 ? `Next: ${steps[step + 1].title}` : next ? `Next lesson: ${next.title}` : null
  const core = coreLessons() // same count as the outline
  const doneCount = core.filter((l) => isDone(p, l)).length
  const modLs = sectionLessons(mod)
  const total = n

  return (
    <div className="study paper">
      <div className="s-frame">
        {/* Header: wordmark and subtitle on the left, tools and the step counter on the right */}
        <header className="s-head">
          <button onClick={() => setNavP(!nav)} aria-label={nav ? 'Hide course outline' : 'Show course outline'} aria-expanded={nav} className="s-btn s-menu">
            <svg viewBox="0 0 16 12" className="w-4 h-3" aria-hidden="true"><path d="M1 1h14M1 6h14M1 11h14" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg>
            <span className="hidden md:inline">Course</span>
          </button>
          <a href="#/" onClick={(e) => { e.preventDefault(); go('') }} title="Continue where you left off" className="s-brand min-w-0">
            <span className="s-word">{B.name.before} <span className="brand-mark">{B.name.mark}</span> {B.name.after}</span>
            <span className="s-sub lbl hidden xl:block">Interactive primer for new crew · {doneCount}/{core.length} lessons done</span>
          </a>
          <div className="ml-auto flex items-center gap-2">
            <BoatSwitch home />
            <a href="#/sail" className="game-go" title="The open-water game">Go sailing</a>
            <GitHubLink />
            <SoundToggle />
            <FontSize />
          </div>
          <div className="s-count" aria-label={`Step ${step + 1} of ${total}`}>
            <span className="s-count-n">{pad2(step + 1)}</span>
            <span className="s-count-of lbl">of {pad2(total)}</span>
          </div>
          <span className="s-tag" aria-hidden="true">
            <svg viewBox="0 0 14 18" className="w-[13px] h-[17px]"><rect x="1" y="1" width="1.3" height="16" fill="currentColor" /><path d="M2.2 1.6 13 5.4 2.2 9.2z" fill="currentColor" /></svg>
          </span>
        </header>

        {/* Course tree: a drawer */}
        {nav && (
          <div className="fixed inset-0 z-40 flex">
            <div className="w-[88%] max-w-[330px] h-full shadow-[0_0_60px_-18px_rgba(80,60,35,.45)]"><Outline current={lessonId} onPick={pick} onClose={() => setNavP(false)} /></div>
            <button aria-label="Close course outline" className="flex-1 bg-[rgba(58,44,28,.24)]" onClick={() => setNavP(false)} />
          </div>
        )}

        {/* Left: the lesson's big title, and lower down a small card with the step's notes */}
        <div className="s-side">
          <div className="s-title">
            <div className="s-kicker lbl">{typeof mod.num === 'number' ? pad2(mod.num) + ' · ' : ''}{mod.title}<span className="opacity-50"> / </span>Lesson {modLs.indexOf(lesson) + 1} of {modLs.length}</div>
            <h1 className="s-h1">{lesson.title}</h1>
            <div className="s-steptitle">{s.title}</div>
            <div className="s-meta lbl">{kindLabel}<span className="opacity-50"> · </span>{lesson.minutes} min<span className="opacity-50"> · </span>{n} steps</div>
            {lessonId === allLessons()[0].id && step === 0 && <div className="mt-4"><BoatPrompt /></div>}
          </div>
          <NoteCard key={lessonId + '/' + step} label={<>{NAUT && <Flag code={KIND_FLAG[s.kind] || 'I'} />}Step {pad2(step + 1)} · {kindLabel}</>}>{s.right}</NoteCard>
        </div>

        {/* The canvas: the figure in the middle, its notes on it, the step thumbnails and Back / Next along its foot */}
        <section className="s-canvas" aria-label="Figure">
          <div ref={centre} className={cx('s-stage', s.scene && 's-stage-3d')}>
            {/* A 3D step: the session's one canvas fills the stage. The host stays mounted from one 3D step to the next; only the scene inside changes. */}
            {s.scene && <Stage3D key="w3d"><SceneGuard key={lessonId + '/' + step}><Suspense fallback={null}><s.scene {...(s.sceneProps || {})} done={markDone} /></Suspense></SceneGuard></Stage3D>}
            {!s.scene && <div key={lessonId + '/' + step} className={cx('stage fade-in min-h-full flex flex-col justify-center gap-4', s.render && 'has-render')}>
              {(() => {
                const fig = s.visual
                const plates = platesFor(s.plate, getBoat())
                const vis = plates.length ? <FigureOrPlate figure={fig} plates={plates} first={forBoat(s.plateFirst)} label="Diagram" /> : fig
                return vis && s.centreBody
                  ? <div className="grid gap-6 items-center xl:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]"><div>{vis}</div><div className="centre-body">{s.centreBody}</div></div>
                  : <>{vis && <div>{vis}</div>}{s.centreBody && <div className="centre-body">{s.centreBody}</div>}</>
              })()}
              {s.render && <div>{s.render({ done: markDone })}</div>}
            </div>}
          </div>
          {crossed && crossed.key === lessonId && step === 0 && (
            <div key={crossed.key} className="s-crossed" role="status">
              <span className="s-crossed-tick" aria-hidden="true">✓</span>
              <span><b>{crossed.chapter || crossed.from}</b> {crossed.chapter ? 'is astern.' : 'done.'}</span>
              <span className="s-crossed-next">{crossed.chapter ? 'Next chapter: ' : 'Now: '}{crossed.to}</span>
            </div>
          )}
          <div className="s-foot">
            <div ref={railRef} className="s-strip-wrap"><StepStrip lesson={lesson} step={step} done={done} onStep={toStep} /></div>
            <nav aria-label="Step navigation" className="s-ctl">
              <div className="s-next-t lbl hidden lg:block" title={nextLabel || undefined}>{nextLabel || '\u00a0'}</div>
              <div className="flex gap-2">
                <button onClick={back} disabled={step === 0 && !prev} className="s-btn s-btn-back">← Back</button>
                {nextLabel
                  ? <button onClick={(e) => { if (e.detail) e.currentTarget.blur(); fwd() }} className={cx('s-btn s-btn-on s-btn-next', done[step] && s.kind === 'do' && 's-btn-ready')}>{step < n - 1 ? 'Next step' : 'Next lesson'} →</button>
                  : <div className="s-btn s-btn-done s-btn-next">✓ All done</div>}
              </div>
              <div className="s-next-m lg:hidden truncate">{nextLabel || '\u00a0'}</div>
            </nav>
          </div>
        </section>
      </div>
      <Footer />
    </div>
  )
}

// The step's notes as a small card: a few lines show; MORE opens the rest in place (it scrolls inside).
function NoteCard({ label, children }) {
  const body = useRef()
  const [open, setOpen] = useState(false)
  const [long, setLong] = useState(false)
  useLayoutEffect(() => {
    const el = body.current
    if (!el) return
    const f = () => setLong(open || el.scrollHeight > el.clientHeight + 4)
    f()
    const ro = new ResizeObserver(f)
    ro.observe(el)
    return () => ro.disconnect()
  }, [open])
  return (
    <aside className={cx('s-note s-card fade-in', open ? 'open' : 'shut', long && !open && 'clipped')} aria-label="About this step">
      <div className="s-card-head">
        <h2 className="s-card-title">Notes</h2>
        <span className="kind s-card-kind lbl">{label}</span>
      </div>
      <div ref={body} className="s-card-body explain">{children}</div>
      {long && <button type="button" className="s-more lbl" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Less −' : 'Read more +'}</button>}
    </aside>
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
  if (a === 'lab' && Lab) return <Suspense fallback={null}><Lab file={b} name={c} /></Suspense>
  if (a === 'sail') return <Suspense fallback={null}><Game key={boat} /></Suspense>
  // No home page: an empty route (or an old #/home, #/print link) opens the next unfinished lesson.
  let id = a === 'l' && b ? decodeURIComponent(b) : null
  if (!id || !findLesson(id)) id = (coreLessons().find((l) => !isDone(p, l)) || allLessons()[0]).id
  const step = Math.max(0, (parseInt(c, 10) || 1) - 1)
  // Lesson texts and drills are built for one boat type: changing it rebuilds the lesson screen.
  return <Screen key={boat} lessonId={id} step={step} />
}
