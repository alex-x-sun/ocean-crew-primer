// Printable A5 pocket guide, rendered at #/print and saved as PDF by scripts/build-guide.mjs.
// Each page is a fixed A5 sheet; content that would overflow is scaled down to fit.
import { useLayoutEffect, useRef } from 'react'
import { MODULES, findLesson } from '../content/course.js'
import { STAGE } from '../content/stage.jsx'
import DeckMap, { deckPrint } from '../shared/diagrams/DeckMap.jsx'
import { KNOTS, KnotDiagram } from '../shared/diagrams/Knots.jsx'
import { BRAND as B, appName } from '../brand.js'

deckPrint.plan = true // this module only loads on the print route

// 16 pages: cover, 13 lesson pages, knots, back cover
const SPREADS = [['1.1'], ['1.2'], ['1.3'], ['2.1'], ['2.2'], ['3.1', '3.2'], ['3.3'], ['3.4'], ['4.1', '4.2', '4.3'], ['5.1'], ['5.2'], ['6.1'], ['6.3']]

function Page({ n, children, className = '' }) {
  const box = useRef(null)
  const inner = useRef(null)
  useLayoutEffect(() => {
    const fit = () => {
      const el = inner.current, avail = box.current.clientHeight
      el.style.transform = ''; el.style.width = ''
      const h = el.scrollHeight
      if (h > avail) { const k = avail / h; el.style.transform = `scale(${k})`; el.style.width = `${100 / k}%` }
    }
    fit()
    document.fonts?.ready.then(fit)
  }, [])
  return (
    <section className={`pg ${className}`}>
      <div ref={box} className="pg-box"><div ref={inner} className="pg-inner">{children}</div></div>
      {n && <div className="pg-foot"><span>{appName}</span><span>{n}</span></div>}
    </section>
  )
}

function LessonBlock({ id, compact }) {
  const found = findLesson(id)
  if (!found) return null
  const { lesson, module } = found
  const first = STAGE[id]?.[0] || {}
  const bodies = lesson.steps.filter((s) => s.body).map((s) => s.body)
  return (
    <div className="lesson">
      <div className="kicker">Module {String(module.num).padStart(2, '0')} · {module.title}</div>
      <h2>{lesson.title}</h2>
      {!compact && first.visual && <div className="visual">{first.visual}</div>}
      {first.tour && (
        <dl className="terms">{first.tour.map((t) => <div key={t.term}><dt>{t.term}</dt><dd>{t.t}</dd></div>)}</dl>
      )}
      <div className="body">{bodies.map((b, i) => <div key={i}>{b}</div>)}</div>
    </div>
  )
}

export default function PocketGuide() {
  useLayoutEffect(() => {
    document.documentElement.classList.add('print-guide')
    document.title = `${appName} — pocket guide`
    const t = setTimeout(() => { window.__guideReady = true }, 600)
    return () => clearTimeout(t)
  }, [])
  let n = 1
  return (
    <div className="guide-pages">
      <style>{CSS}</style>
      <Page className="cover">
        <div className="cover-top">
          <div className="kicker">Pocket field guide</div>
          <h1>{B.name.before} <mark>{B.name.mark}</mark> {B.name.after}</h1>
          <p className="lede">The boat, the calls and the red lines: everything from the online primer, on paper for the cockpit.</p>
        </div>
        <div className="visual cover-deck"><DeckMap highlight={['bow', 'mast', 'cockpit', 'stern']} /></div>
        <ol className="toc">{MODULES.map((m) => <li key={m.id}><b>{String(m.num).padStart(2, '0')}</b> {m.title}</li>)}</ol>
      </Page>
      {SPREADS.map((ids) => (
        <Page key={ids.join()} n={++n}>{ids.map((id) => <LessonBlock key={id} id={id} compact={ids.length > 2} />)}</Page>
      ))}
      <Page n={++n}>
        <div className="kicker">Ropework</div>
        <h2>The 9 essential knots</h2>
        <div className="knots">{KNOTS.map((k) => (
          <div key={k.id} className="knot"><KnotDiagram id={k.id} /><b>{k.name}</b><span>{k.use}</span></div>
        ))}</div>
      </Page>
      <Page n={++n} className="back">
        <div className="kicker">Before you board</div>
        <h2>Still to practise aboard</h2>
        <p>{B.text.assessedAboard}</p>
        <ul>
          <li>{B.text.assessorKnots}</li>
          <li>Load a winch and make it off with 2 tugman’s hitches</li>
          <li>Coil and throw a mooring line</li>
          <li>A MAYDAY call on the VHF using the prompt card (and the MOB button on the plotter)</li>
          <li>{B.text.agility}</li>
        </ul>
        <div className="red">
          <b>Red lines, always</b>
          <ul>
            <li>Lifejacket on at all times on deck; clip on at night, on the foredeck and in heavy weather.</li>
            <li>Move along the high side. One hand for you, one for the boat.</li>
            <li>{B.text.zoneBullet}</li>
            <li>If in doubt, shout: the Skipper is on call 24 hours a day.</li>
          </ul>
        </div>
        <div className="colophon">
          {B.siteUrl && <p>Interactive version: <b>{B.siteUrl.replace(/^https:\/\//, '')}</b></p>}
          {B.footer && <p>{B.footer.license} · Built by {B.footer.author} · {B.footer.note}</p>}
          <p>A primer, not a substitute for training aboard with a qualified skipper.</p>
        </div>
      </Page>
    </div>
  )
}

const CSS = `
@page { size: A5; margin: 0 }
html.print-guide, html.print-guide body { background: #fff !important; font-size: 9.2pt; }
html.print-guide .paper { background: #fff !important; }
.guide-pages { display: flex; flex-direction: column; align-items: center; gap: 8mm; padding: 8mm 0; background: #ddd; }
@media print { .guide-pages { gap: 0; padding: 0; background: none } }
.pg { width: 148mm; height: 210mm; background: #fff; position: relative; overflow: hidden; break-after: page; color: #14213D; }
.pg-box { position: absolute; inset: 9mm 9mm 13mm 9mm; overflow: hidden; }
.pg-inner { transform-origin: top left; }
.pg-foot { position: absolute; left: 9mm; right: 9mm; bottom: 6mm; display: flex; justify-content: space-between; font: 600 7pt/1 'IBM Plex Mono', monospace; color: #6B7686; border-top: 0.5pt solid #c5cdd8; padding-top: 2mm; }
.kicker { font: 600 7.5pt/1.2 'IBM Plex Mono', monospace; letter-spacing: .08em; text-transform: uppercase; color: #6B7686; }
.pg h1 { font-family: 'Source Serif 4', serif; font-weight: 800; font-size: 26pt; line-height: 1.05; margin-top: 3mm; }
.pg h1 mark { background: #F2C230; color: inherit; padding: 0 1.5mm; border-radius: 1mm; }
.pg h2 { font-family: 'Source Serif 4', serif; font-weight: 800; font-size: 15pt; line-height: 1.15; margin: 1.5mm 0 3mm; }
.lesson + .lesson { margin-top: 5mm; padding-top: 4mm; border-top: 0.75pt solid #14213D; }
.visual { max-width: 70mm; margin: 0 auto 3mm; }
.visual svg { max-height: 62mm; width: 100%; }
.terms { display: grid; grid-template-columns: 1fr 1fr; gap: 1.2mm 4mm; margin: 0 0 3mm; font-size: 8pt; line-height: 1.3; }
.terms dt { font-weight: 700; }
.terms dd { margin: 0; color: #33405a; }
.body p { margin: 0 0 2mm; line-height: 1.45; }
.body p[class], .body [class*="text-["] { font-size: 1em !important; }
.body ul { margin: 1mm 0 2mm; }
.body > div > * + * { margin-top: 2mm; }
.body .fade-in { animation: none !important; }
.cover .cover-top { margin-top: 4mm; }
.cover .lede { font-size: 11pt; line-height: 1.4; margin-top: 4mm; color: #33405a; }
.cover-deck { max-width: 48mm; margin: 6mm auto; }
.cover-deck svg { max-height: 80mm; }
.toc { font-size: 9pt; line-height: 1.6; list-style: none; padding: 0; border-top: 0.75pt solid #14213D; padding-top: 2mm; }
.toc b { font-family: 'IBM Plex Mono', monospace; margin-right: 2mm; }
.knots { display: grid; grid-template-columns: repeat(3, 1fr); gap: 3mm; }
.knot { display: flex; flex-direction: column; gap: .8mm; font-size: 7.3pt; line-height: 1.3; border: 0.5pt solid #c5cdd8; border-radius: 1.5mm; padding: 1.5mm; }
.knot b { font-size: 8pt; }
.knot svg { width: 100%; height: auto; }
.back ul { list-style: disc outside; padding-left: 5mm; line-height: 1.5; margin: 2mm 0 4mm; }
.back .red { border: 1pt solid #C8102E; border-radius: 2mm; padding: 3mm 4mm; }
.back .red b { color: #C8102E; }
.colophon { margin-top: 6mm; font-size: 8pt; color: #33405a; line-height: 1.5; }
`
