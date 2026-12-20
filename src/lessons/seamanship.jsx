// Lessons beyond the crew handbook, written from primary sources and cited on screen:
// lights at night and sound signals (COLREGs), taking the helm, and calling for help on the VHF.
import { useEffect, useRef, useState } from 'react'
import { Bullets, Callout, MCQ, QuizSet, Matcher, Sorter, Sequence, Btn, Chip, Done, cx } from '../components/ui.jsx'
import { colors as S } from '../shared/tokens.js'
import { getBoat } from '../boats.js'

const P = ({ children }) => <p className="text-[0.9375rem] leading-relaxed mb-2">{children}</p>
const fs = (px) => ({ fontSize: `calc(${px}px * var(--tk, 1) * var(--fit, 1))` })
const KEELED = ['ocean', 'cruiser', 'keelboat', 'catamaran', 'ketch']

// Where the facts come from, shown under the last step of each lesson.
const SRC = {
  colregs: ['COLREGs, Part C: Lights and Shapes (Rules 20–31), USCG Navigation Center', 'https://www.navcen.uscg.gov/sites/default/files/pdf/navRules/Rules20-31.pdf'],
  sound: ['COLREGs, Part D: Sound and Light Signals (Rules 32–37), UK SI 1989/1798', 'https://www.legislation.gov.uk/uksi/1989/1798/schedule/part/D./made'],
  gmdss: ['GMDSS VHF DSC procedures for small boat users, UK Maritime and Coastguard Agency', 'https://www.gov.uk/government/publications/gmdss-sea-areas-and-procedures-for-small-boat-users/gmdss-vhf-dsc-procedures-for-small-boat-users'],
  rya: ['Maydays and Pan Pan, Royal Yachting Association', 'https://www.rya.org.uk/blog/maydays-and-pan-pan'],
  helm: ['How to steer with confidence: ship’s wheel or tiller explained, Classic Sailing', 'https://classic-sailing.com/article/how-to-steer-with-confidence-ships-wheel-or-tiller-explained/'],
  gybe: ['How to gybe safely, Practical Boat Owner', 'https://www.pbo.co.uk/seamanship/how-to-gybe-safely-105669'],
}
function Sources({ ids }) {
  return (
    <div className="mt-4 text-[0.75rem] text-slate-500">
      <div className="font-bold uppercase tracking-wide mb-0.5">Sources</div>
      <ul className="space-y-0.5">{ids.map((k) => <li key={k}><a className="underline" href={SRC[k][1]} target="_blank" rel="noopener noreferrer">{SRC[k][0]}</a></li>)}</ul>
    </div>
  )
}

// ---------- Lights ----------
// Seen from above, bow up: the arc each running light shows (COLREG Rule 21).
function LightArcs() {
  const cx0 = 200, cy0 = 190
  const pt = (deg, r) => [cx0 + r * Math.sin((deg * Math.PI) / 180), cy0 - r * Math.cos((deg * Math.PI) / 180)]
  const wedge = (a, b, r) => { const [x1, y1] = pt(a, r), [x2, y2] = pt(b, r); return `M${cx0},${cy0} L${x1},${y1} A${r},${r} 0 ${b - a > 180 ? 1 : 0} 1 ${x2},${y2} Z` }
  const lab = (deg, r, t, c, sub) => { const [x, y] = pt(deg, r); return <g><text x={x} y={y} textAnchor="middle" fontWeight="800" fill={c} style={fs(12)}>{t}</text><text x={x} y={y + 14} textAnchor="middle" fill={S.slate300} style={fs(10)}>{sub}</text></g> }
  return (
    <svg viewBox="0 0 400 370" role="img" aria-label="A vessel seen from above, bow up. White masthead light shines ahead over 225 degrees. Red sidelight from dead ahead to 112.5 degrees on the port side, green the same on the starboard side. White sternlight over the 135 degrees astern.">
      <rect width="400" height="370" rx="14" fill="#0f1c2e" />
      <path d={wedge(-112.5, 112.5, 150)} fill="#fff" opacity="0.10" />
      <path d={wedge(-112.5, 0, 110)} fill="#e5484d" opacity="0.45" />
      <path d={wedge(0, 112.5, 110)} fill="#30a46c" opacity="0.45" />
      <path d={wedge(112.5, 247.5, 110)} fill="#fff" opacity="0.28" />
      <path d={`M${cx0},${cy0 - 34} Q${cx0 + 14},${cy0 - 8} ${cx0 + 11},${cy0 + 26} L${cx0 - 11},${cy0 + 26} Q${cx0 - 14},${cy0 - 8} ${cx0},${cy0 - 34} Z`} fill="#dfe6ee" />
      {lab(0, 158, 'MASTHEAD', '#fff', 'white · 225°')}
      {lab(-62, 132, 'PORT', '#ff8a8e', 'red · 112.5°')}
      {lab(62, 132, 'STARBOARD', '#6fdc9c', 'green · 112.5°')}
      {lab(180, 132, 'STERN', '#fff', 'white · 135°')}
    </svg>
  )
}

// A night scene: the lights you'd actually see. l = [x, y, colour] in a 200×120 box.
const C = { w: '#fff8e7', r: '#ff4d4f', g: '#3ddc84' }
function NightView({ lights, caption }) {
  return (
    <svg viewBox="0 0 200 120" className="w-full max-w-[360px] mx-auto rounded-xl" role="img" aria-label={caption}>
      <defs><radialGradient id="glow"><stop offset="0" stopColor="#fff" stopOpacity=".9" /><stop offset="1" stopColor="#fff" stopOpacity="0" /></radialGradient></defs>
      <rect width="200" height="120" fill="#0b1626" />
      <rect y="92" width="200" height="28" fill="#0e2238" />
      {lights.map(([x, y, c], i) => <g key={i}><circle cx={x} cy={y} r="9" fill={C[c]} opacity=".25" /><circle cx={x} cy={y} r="3.4" fill={C[c]} /></g>)}
    </svg>
  )
}
const LIGHT_Q = [
  { l: [[100, 30, 'w'], [92, 70, 'r'], [108, 70, 'g']], q: 'A white light high up, with red AND green below it.', options: [
    { t: 'A power-driven vessel heading straight for you', ok: true, why: 'Masthead light means engine. Seeing both sidelights means you are looking at her bow: she is coming at you.' },
    { t: 'A sailing boat moving away', ok: false, why: 'Moving away you’d see her white sternlight only. A white masthead light above the sidelights means she is under power.' },
    { t: 'A vessel at anchor', ok: false, why: 'At anchor she shows all-round white light(s) and no sidelights.' },
  ] },
  { l: [[100, 70, 'g']], q: 'A single green light, and no white light above it.', options: [
    { t: 'A sailing vessel, and you are seeing her starboard side', ok: true, why: 'Sidelights with no masthead light: under sail. Green is starboard.' },
    { t: 'A power-driven vessel, port side', ok: false, why: 'Port is red. And a power-driven vessel would also show a white masthead light.' },
    { t: 'A buoy, ignore it', ok: false, why: 'Treat every light as a vessel until you know otherwise.' },
  ] },
  { l: [[100, 22, 'r'], [100, 44, 'r']], q: 'Two red lights, one above the other, all round.', options: [
    { t: 'Not under command: she can’t get out of your way', ok: true, why: 'Rule 27(a). Something has failed (engine, steering). Keep well clear.' },
    { t: 'A fishing boat', ok: false, why: 'Fishing shows red over WHITE (or green over white when trawling).' },
    { t: 'A sailing boat on port tack', ok: false, why: 'Tack doesn’t change the lights. Two all-round reds = not under command.' },
  ] },
  { l: [[100, 22, 'g'], [100, 44, 'w']], q: 'Green over white, all round.', options: [
    { t: 'A trawler at work', ok: true, why: 'Rule 26: green over white = trawling, towing a net. Give her plenty of room.' },
    { t: 'A pilot boat', ok: false, why: 'A pilot vessel shows white over red. Green over white is trawling.' },
    { t: 'A sailing boat seen from ahead', ok: false, why: 'Those are all-round lights stacked one above the other, not sidelights.' },
  ] },
  { l: [[100, 18, 'r'], [100, 38, 'w'], [100, 58, 'r']], q: 'Red, white, red, one above the other.', options: [
    { t: 'Restricted in her ability to manoeuvre', ok: true, why: 'Rule 27(b): working (dredging, laying cable, supplying another ship) and can’t easily turn. Keep clear.' },
    { t: 'Constrained by her draught', ok: false, why: 'That is three reds in a line (Rule 28).' },
    { t: 'At anchor', ok: false, why: 'At anchor is all-round white.' },
  ] },
  { l: [[100, 60, 'w']], q: 'A single steady white light, low down, getting closer as you sail on.', options: [
    { t: 'Probably her sternlight: you are overtaking her', ok: true, why: 'A lone white light can be a sternlight (or a small boat at anchor). If you are catching her up, you are overtaking: keep clear.' },
    { t: 'A ship coming straight at you', ok: false, why: 'Head-on you would see red and green as well.' },
  ] },
]
export const lights = {
  id: 'lights', title: 'Lights at Night: What Is That Ship Doing?', minutes: 5, boats: KEELED,
  steps: [
    { kind: 'intuition', title: 'Red is port, green is starboard', visual: <div className="w-full max-w-[420px] mx-auto"><LightArcs /></div>, body: <>
      <P>At night a ship is just a few dots of light. Each light only shines over a fixed arc, so the colours you see tell you which way she is pointing.</P>
      <Bullets items={['Red sidelight on the PORT side, green on STARBOARD, each from dead ahead to just behind the beam.', 'See red AND green together: you are looking at her bow. She is heading for you.', 'White sternlight over the 135° astern. Only white and low: you are behind her.', 'A white MASTHEAD light ahead means she is under engine. A sailing boat shows sidelights and a sternlight only.', 'A small yacht may carry all three in one tricolour lantern at the top of the mast.']} />
      <Callout tone="tip" title="Rule of thumb">Red to red, green to green: if you see her red and she sees yours, you are passing port to port.</Callout>
    </> },
    { kind: 'interact', title: 'What do you see?', say: <p>Six night scenes. Work out what each one is, from the lights alone.</p>, render: ({ done }) => <LightQuiz onDone={done} /> },
    { kind: 'check', title: 'Lights that say “keep clear”', body: <>
      <Bullets items={['Two all-round RED, one above the other: not under command.', 'RED, WHITE, RED: restricted in her ability to manoeuvre.', 'Three REDS: constrained by her draught (a big ship in a channel).', 'GREEN over WHITE: trawling. RED over WHITE: fishing.', 'All-round WHITE in the fore part (and a second, lower, aft if she is big): at anchor.']} />
      <Sources ids={['colregs']} />
    </>, render: ({ done }) => <MCQ onDone={done} q="On night watch you see her masthead light and her red sidelight, and the bearing isn’t changing. What do you do?" options={[
      { t: 'Tell the watch leader at once: there may be a risk of collision', ok: true, why: 'A steady bearing on a closing vessel means risk of collision (Rule 7). Call it early.' },
      { t: 'Nothing, she is a power vessel so she will give way', ok: false, why: 'Don’t assume she has seen you, or which rule applies. Report it.' },
      { t: 'Shine a torch at her bridge', ok: false, why: 'That only dazzles them. Tell the watch leader; they may light up the sails or call her.' },
    ]} /> },
  ],
}
function LightQuiz({ onDone }) {
  return <QuizSet onDone={onDone} questions={LIGHT_Q.map((x) => ({ ...x, q: <><NightView lights={x.l} caption={x.q} /><span className="block mt-2">{x.q} What is it?</span></> }))} />
}

// ---------- Sound signals ----------
// s = short (about 1 s), p = prolonged (4–6 s): Rule 32.
function Blasts({ code }) {
  return <span className="inline-flex items-center gap-1 align-middle" aria-label={code.split('').map((c) => (c === 's' ? 'short' : 'prolonged')).join(', ')}>
    {code.split('').map((c, i) => <span key={i} className={cx('inline-block h-2.5 rounded-full bg-navy', c === 's' ? 'w-2.5' : 'w-10')} />)}
  </span>
}
function usePlayer() {
  const ctx = useRef(null)
  const [playing, setPlaying] = useState(null)
  const timer = useRef()
  useEffect(() => () => { clearTimeout(timer.current); ctx.current?.close?.() }, [])
  const play = (code, id) => {
    try {
      const AC = window.AudioContext || window.webkitAudioContext
      if (!AC) return
      ctx.current = ctx.current || new AC()
      const a = ctx.current; let t = a.currentTime + 0.05
      for (const c of code) {
        const d = c === 's' ? 1 : 4.5, o = a.createOscillator(), g = a.createGain()
        o.type = 'sawtooth'; o.frequency.value = 220
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.12, t + 0.03); g.gain.setValueAtTime(0.12, t + d - 0.05); g.gain.linearRampToValueAtTime(0, t + d)
        o.connect(g).connect(a.destination); o.start(t); o.stop(t + d); t += d + 1
      }
      setPlaying(id); clearTimeout(timer.current); timer.current = setTimeout(() => setPlaying(null), (t - a.currentTime) * 1000)
    } catch { /* no audio */ }
  }
  return [play, playing]
}
const SIGNALS = [
  { code: 's', meaning: 'I am altering my course to starboard', rule: '34(a)' },
  { code: 'ss', meaning: 'I am altering my course to port', rule: '34(a)' },
  { code: 'sss', meaning: 'I am operating astern propulsion (going astern)', rule: '34(a)' },
  { code: 'sssss', meaning: 'I doubt you are doing enough to avoid me', rule: '34(d)' },
  { code: 'p', meaning: 'Coming round a bend where I can’t see (or, every 2 min in fog: power vessel making way)', rule: '34(e), 35(a)' },
  { code: 'pss', meaning: 'In fog, every 2 min: sailing vessel (and others that can’t easily manoeuvre)', rule: '35(c)' },
]
function SignalBoard() {
  const [play, playing] = usePlayer()
  return (
    <div className="grid gap-2 w-full max-w-[560px] mx-auto">
      {SIGNALS.map((s, i) => (
        <div key={s.code} className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-3 py-2">
          <button onClick={() => play(s.code, i)} aria-label={`Play ${s.meaning}`} className={cx('shrink-0 w-9 h-9 rounded-full grid place-items-center text-white text-sm', playing === i ? 'bg-l1' : 'bg-navy')}>{playing === i ? '♪' : '▶'}</button>
          <div className="w-28 shrink-0"><Blasts code={s.code} /></div>
          <div className="text-sm leading-snug">{s.meaning} <span className="text-[0.6875rem] text-slate-400">Rule {s.rule}</span></div>
        </div>
      ))}
      <div className="text-[0.75rem] text-slate-500">● short blast, about 1 second · ▬ prolonged blast, 4 to 6 seconds. Tap ▶ to hear it.</div>
    </div>
  )
}
export const sound = {
  id: 'sound', title: 'Sound Signals: Hooters, Horns and Fog', minutes: 4,
  steps: [
    { kind: 'intuition', title: 'Short and long blasts that mean something', bodyIn: 'centre', say: <p>Ships talk to each other with their horns. When a ship gives one short blast she is not saying hello: she is telling you what she is doing. In fog, the horn tells you what kind of vessel is out there that you can’t see.</p>, body: <SignalBoard /> },
    { kind: 'interact', title: 'Match the signal', say: <p>Tap a signal, then what it means.</p>, render: ({ done }) => <Matcher onDone={done} seed={9}
      renderLeft={(p) => <Blasts code={p.left} />}
      pairs={SIGNALS.slice(0, 4).concat(SIGNALS[5]).map((s) => ({ left: s.code, right: s.meaning.replace(/ \(.*\)$/, '').replace(/^In fog, every 2 min: /, 'In fog: ') }))} /> },
    { kind: 'check', title: 'Scenario check', body: <Sources ids={['sound']} />, render: ({ done }) => <QuizSet onDone={done} questions={[
      { q: <>A ferry ahead gives <Blasts code="sss" />. What is she doing?</>, options: [
        { t: 'Going astern: she may be slowing or backing towards you', ok: true, why: 'Three short = astern propulsion. Watch her and keep clear.' },
        { t: 'Turning to port', ok: false, why: 'Two short is port. Three short is astern.' },
      ] },
      { q: <>A big ship sounds <Blasts code="sssss" /> while you are crossing ahead of her. What does it mean?</>, options: [
        { t: 'She doubts you are doing enough to keep clear: act now', ok: true, why: 'At least five short and rapid blasts (Rule 34(d)). Tell the helm at once and make your move big and obvious.' },
        { t: 'She is greeting you', ok: false, why: 'Ships never sound five blasts to say hello. It is a warning.' },
      ] },
      { q: 'You are under sail in thick fog. What signal does your boat make?', options: [
        { t: <>One prolonged and two short, <Blasts code="pss" />, at least every 2 minutes</>, ok: true, why: 'Rule 35(c). A boat under 12 m may make another efficient sound signal instead, but it still has to be heard.' },
        { t: <>One prolonged, <Blasts code="p" />, every 2 minutes</>, ok: false, why: 'That is a power-driven vessel making way. Under sail: one prolonged, two short.' },
        { t: 'Nothing, sailing boats are quiet', ok: false, why: 'Everyone sounds a fog signal. Others need to know you are there.' },
      ] },
      { q: 'In fog you hear a bell rung rapidly for about 5 seconds, every minute. What is it?', options: [
        { t: 'A vessel at anchor', ok: true, why: 'Rule 35(g). She can’t move out of your way: keep well clear.' },
        { t: 'A ship about to turn', ok: false, why: 'Turning signals are short blasts on the whistle, not a bell.' },
      ] },
    ]} /> },
  ],
}

// ---------- Taking the helm ----------
function HelmSim({ onDone }) {
  const [mode, setMode] = useState(['dinghy', 'keelboat'].includes(getBoat()) ? 'tiller' : 'wheel')
  const [input, setInput] = useState(0) // -1 … 1: left … right on the slider
  const [hdg, setHdg] = useState(180)
  const [held, setHeld] = useState(0)
  const [won, setWon] = useState(false)
  const rate = useRef(0)
  const TARGET = 210
  useEffect(() => {
    const t = setInterval(() => {
      // Tiller: push it to port (left) and the bow goes to starboard. Wheel: the bow follows the top of the wheel.
      const want = (mode === 'tiller' ? -input : input) * 6 + 0.6 // a little weather helm pulls her one way
      rate.current += (want - rate.current) * 0.12 // the boat is slow to answer, and slow to stop
      setHdg((h) => (h + rate.current * 0.1 + 360) % 360)
    }, 100)
    return () => clearInterval(t)
  }, [mode, input])
  const off = ((hdg - TARGET + 540) % 360) - 180
  const on = Math.abs(off) <= 5
  const onRef = useRef(on)
  onRef.current = on
  useEffect(() => { const t = setInterval(() => setHeld((x) => (onRef.current ? x + 1 : 0)), 100); return () => clearInterval(t) }, [])
  useEffect(() => { if (held >= 30 && !won) { setWon(true); onDone && onDone() } }, [held])
  const rot = (hdg - TARGET) // the target mark stays at the top
  return (
    <div className="grid md:grid-cols-[1fr_1fr] gap-4 items-center">
      <svg viewBox="0 0 240 240" className="w-full max-w-[300px] mx-auto" role="img" aria-label={`Heading ${Math.round(hdg)} degrees, target ${TARGET}`}>
        <rect width="240" height="240" rx="14" fill={S.sea} />
        <g transform={`rotate(${-rot} 120 130)`}>
          {Array.from({ length: 36 }, (_, i) => i * 10).map((d) => <line key={d} x1="120" y1="38" x2="120" y2={d % 30 ? 44 : 50} stroke={S.slate500} transform={`rotate(${d - TARGET} 120 130)`} />)}
          {[0, 90, 180, 270].map((d) => <text key={d} x="120" y="64" textAnchor="middle" style={fs(11)} fontWeight="800" fill={S.navy} transform={`rotate(${d - TARGET} 120 130)`}>{['N', 'E', 'S', 'W'][d / 90]}</text>)}
        </g>
        <g transform={`rotate(${TARGET - hdg} 120 130)`}><path d="M120,20 l7,12 h-14 z" fill={on ? S.ok : S.L1} /><text x="120" y="16" textAnchor="middle" style={fs(10)} fontWeight="800" fill={on ? S.ok : S.L1}>{TARGET}°</text></g>
        <line x1="120" y1="34" x2="120" y2="84" stroke={S.navy} strokeWidth="1.5" strokeDasharray="3 3" />
        <path d="M120,88 Q134,112 131,160 L109,160 Q106,112 120,88 Z" fill="#fff" stroke={S.navy} strokeWidth="2" />
        {mode === 'tiller'
          ? <line x1="120" y1="160" x2={120 + input * 26} y2="196" stroke={S.charcoal} strokeWidth="5" strokeLinecap="round" />
          : <g transform={`rotate(${input * 90} 120 150)`}><circle cx="120" cy="150" r="12" fill="none" stroke={S.charcoal} strokeWidth="3" /><line x1="120" y1="138" x2="120" y2="162" stroke={S.charcoal} strokeWidth="2" /><circle cx="120" cy="138" r="2.5" fill={S.L1} /></g>}
        <text x="10" y="232" style={fs(11)} fontWeight="800" fill={S.navy}>Heading {String(Math.round(hdg)).padStart(3, '0')}°</text>
      </svg>
      <div>
        <div className="flex gap-1.5 mb-2">{['tiller', 'wheel'].map((m) => <Chip key={m} state={mode === m ? 'sel' : null} onClick={() => { setMode(m); setInput(0) }}>{m === 'tiller' ? 'Tiller' : 'Wheel'}</Chip>)}</div>
        <p className="text-sm">Bring her round to <b>{TARGET}°</b> and hold it within 5° for 3 seconds. Small moves, then ease back before she gets there.</p>
        <label className="block mt-3 text-sm font-bold">{mode === 'tiller' ? 'Tiller' : 'Wheel'}: <span className="text-slate-500 font-normal">{mode === 'tiller' ? 'push to port ◄ ► push to starboard' : 'turn left ◄ ► turn right'}</span>
          <input type="range" min="-100" max="100" value={Math.round(input * 100)} onChange={(e) => setInput(+e.target.value / 100)} className="w-full accent-[#14213D]" /></label>
        <Btn small kind="ghost" className="mt-1" onClick={() => setInput(0)}>Centre the {mode}</Btn>
        <div className={cx('mt-3 rounded-lg px-3 py-2 text-sm', on ? 'bg-emerald-50 text-emerald-900' : 'bg-slate-50')} aria-live="polite">
          {on ? `On course. Holding… ${Math.min(3, Math.floor(held / 10))} s` : `${Math.abs(Math.round(off))}° ${off < 0 ? 'to port of' : 'to starboard of'} your course: the bow needs to go ${off < 0 ? 'to STARBOARD' : 'to PORT'}.`}
        </div>
        {won && <Done>{mode === 'tiller' ? 'Tiller away from where you want to go. ' : 'The bow follows the top of the wheel. '}Notice she kept wandering one way? That steady pull is helm balance: hold a little against it.</Done>}
      </div>
    </div>
  )
}
export const helm = {
  id: 'helm', title: 'Taking the Helm', minutes: 5,
  steps: [
    { kind: 'intuition', title: 'Tiller or wheel: which way does she go?', bodyIn: 'centre', say: <p>Sooner or later the skipper says “Take the helm.” Steering is less about strength than about patience: the boat answers slowly, so small moves and a fixed point to aim at beat big swings.</p>, body: <div className="grid sm:grid-cols-2 gap-2 w-full max-w-[600px] mx-auto">
      {[['Tiller', ['Push the tiller to PORT and the bow goes to STARBOARD: the tiller goes the opposite way.', 'Sit on the windward side so you can see the sails and what’s ahead.']],
        ['Wheel', ['Like a car: turn the top of the wheel the way you want the bow to go.', 'It takes several turns to reach full rudder. A mark on the wheel shows when the rudder is centred.']],
        ['Take over properly', ['Before you take the helm ask: the course, which sails are up, the point of sail, and anything to watch for.', 'Say “I have the helm” so there is never a moment with nobody steering.']],
        ['Aim at something', ['Pick a fixed point ahead: a headland, a cloud, a star. Check the compass now and then.', 'Small correction, wait, then ease back BEFORE she reaches the course, or she will overshoot.']],
      ].map(([t, items]) => <div key={t} className="rounded-xl border border-slate-200 bg-white p-3"><div className="font-extrabold text-sm text-navy mb-1">{t}</div><ul className="text-[0.8438rem] space-y-1 list-disc pl-4">{items.map((x) => <li key={x}>{x}</li>)}</ul></div>)}
    </div> },
    { kind: 'interact', title: 'Hold a course', say: <p>Try both the tiller and the wheel. The boat answers late, just like the real thing.</p>, render: ({ done }) => <HelmSim onDone={done} /> },
    { kind: 'check', title: 'Downwind: watch for an accidental gybe', body: <>
      <Bullets items={['Sailing downwind, if you steer too far the wind gets behind the mainsail and the boom can slam across without warning.', 'Warning signs: the wind indicator swings towards the boom’s side, the headsail collapses behind the main, the leech of the main starts to flick.', 'Steer back towards the wind a little at once, and call it out.', 'A preventer, rigged from the boom end forward, slows the boom down. It doesn’t stop a gybe, so keep steering carefully.']} />
      <Sources ids={['helm', 'gybe']} />
    </>, render: ({ done }) => <QuizSet onDone={done} questions={[
      { q: 'You’re on the tiller and want the bow to turn to port. Which way do you push the tiller?', options: [
        { t: 'To starboard', ok: true, why: 'The tiller goes the opposite way to the bow.' },
        { t: 'To port', ok: false, why: 'That turns the bow to starboard. Tiller away from where you want to go.' },
      ] },
      { q: 'You turn the wheel to get back on course and nothing seems to happen. What now?', options: [
        { t: 'Wait a moment: she will answer, then ease the wheel back early', ok: true, why: 'Boats are slow to respond. Keep turning and you overshoot, then chase it the other way.' },
        { t: 'Turn it much harder', ok: false, why: 'That gives a big swing the other way a few seconds later. Small moves, then wait.' },
      ] },
      { q: 'Running downwind, the headsail collapses and the wind indicator swings towards the boom’s side. What do you do?', options: [
        { t: 'Steer a little towards the wind and warn the crew', ok: true, why: 'You are close to an accidental gybe. Head up a touch until the sails fill again, and call it.' },
        { t: 'Keep going, it’ll sort itself out', ok: false, why: 'Those are the warning signs of an accidental gybe. Act now.' },
        { t: 'Bear away further to fill the headsail', ok: false, why: 'Bearing away takes you further by the lee: that is exactly how the boom comes across.' },
      ] },
    ]} /> },
  ],
}

// ---------- Calling for help on the VHF ----------
export const vhf = {
  id: 'vhf', title: 'Calling for Help on the VHF', minutes: 5,
  steps: [
    { kind: 'intuition', title: 'MAYDAY or PAN PAN?', bodyIn: 'centre', say: <p>If the skipper is hurt or overboard, you may be the one on the radio. Two words cover nearly every emergency call, and Channel 16 is the channel coastguards and nearby boats listen to.</p>, body: <div className="w-full max-w-[600px] mx-auto">
      <Bullets items={['MAYDAY: grave and imminent danger to the boat or to life. Fire, sinking, man overboard.', 'PAN PAN: serious but not immediately life-threatening. Engine failure, damage, someone ill.', 'For a MAYDAY on a DSC radio: lift the cover and press and HOLD the red DISTRESS button. It sends your position and identity automatically.', 'Then say the voice MAYDAY on Channel 16, once the alert is acknowledged or after about 15 seconds.', 'For a PAN PAN don’t press the red button: send an urgency call from the DSC menu, or call on Channel 16.']} />
      <Callout tone="tip" title="Make it easy">Keep a MAYDAY card by the radio with the boat’s name, call sign and MMSI written on it. Fill in the blanks and read it out.</Callout>
    </div> },
    { kind: 'interact', title: 'Put the MAYDAY in order', say: <p>Tap the parts of a MAYDAY in the order you say them.</p>, render: ({ done }) => <Sequence onDone={done} seed={6} items={[
      { t: 'Press and hold the red DISTRESS button', why: 'On a DSC radio the alert goes first: it sends your position to the coastguard.' },
      { t: '“MAYDAY MAYDAY MAYDAY, this is” + boat name ×3, call sign, MMSI', why: 'The call comes before the message: three maydays, then who you are.' },
      { t: '“MAYDAY” + boat name, call sign, MMSI again', why: 'The message starts by repeating MAYDAY and who you are.' },
      { t: 'Your position', why: 'Where you are comes first in the message, so help can start moving even if the call is cut off.' },
      { t: 'What is wrong', why: 'After the position: the nature of the distress.' },
      { t: 'What help you need', why: 'After saying what is wrong.' },
      { t: 'How many people on board', why: 'Near the end, after the help you need.' },
      { t: 'Anything else, then “OVER”', why: 'Last of all, finish with “Over” and listen.' },
    ]} /> },
    { kind: 'check', title: 'Which call?', body: <Sources ids={['gmdss', 'rya']} />, render: ({ done }) => <Sorter onDone={done} prompt="MAYDAY or PAN PAN?" buckets={[{ id: 'm', label: 'MAYDAY', color: S.red }, { id: 'p', label: 'PAN PAN', color: S.L1 }]} items={[
      { t: 'A fire below that you can’t put out', b: 'm', whyNot: 'Fire is grave and imminent danger: MAYDAY.' },
      { t: 'A crew member has gone overboard', b: 'm', whyNot: 'A person in the water is in grave and imminent danger: MAYDAY.' },
      { t: 'Water is coming in faster than you can pump', b: 'm', whyNot: 'Sinking: MAYDAY.' },
      { t: 'The engine has failed, you are drifting slowly, well offshore', b: 'p', whyNot: 'Serious, but no one is in immediate danger: PAN PAN.' },
      { t: 'A crew member is ill and needs medical advice', b: 'p', whyNot: 'Urgent, but not immediately life-threatening: PAN PAN.' },
      { t: 'The rudder is damaged and you can only steer with difficulty', b: 'p', whyNot: 'Significant damage but no imminent danger yet: PAN PAN. It becomes a MAYDAY if you are being driven onto rocks.' },
    ]} /> },
  ],
}
