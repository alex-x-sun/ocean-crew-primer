// Module 01 lessons that are new in the guided course: the words for directions and wind, the names
// of the sails and ropes, and the calls you hear on deck. The deck-anatomy lesson (1.1) lives in m1.jsx.
import { SailAnatomy, SAIL_SLOTS } from '../shared/diagrams/SailDiagrams.jsx'
import { TopBoat, WindArrow } from '../shared/diagrams/Boats.jsx'
import { KnotDiagram } from '../shared/diagrams/Knots.jsx'
import { Bullets, Callout, MCQ, QuizSet, Matcher, Sorter, Cards } from '../components/ui.jsx'
import { colors as S } from '../shared/tokens.js'
import { bt, Bt } from '../boats.js'
import { SailLabeler } from './m2.jsx'
import { KnotMatch, knots as knotList } from './capstone.jsx'

const P = ({ children }) => <p className="text-[0.9375rem] leading-relaxed mb-2">{children}</p>
const Fig = ({ children, w = 'max-w-[460px]' }) => <div className={`w-full ${w} mx-auto`}>{children}</div>
const fs = (px) => ({ fontSize: `calc(${px}px * var(--tk, 1) * var(--fit, 1))` })

// Boat seen from above, wind from the left: bow, stern, port, starboard, windward, leeward, head up, bear away.
function Directions() {
  const t = (x, y, s, c = S.navy, a = 'middle', size = 13) => <text x={x} y={y} textAnchor={a} fontWeight="800" fill={c} style={fs(size)}>{s}</text>
  return (
    <svg viewBox="0 0 400 360" role="img" aria-label="A boat from above with the wind from the left. Bow at the front, stern at the back, port on the left, starboard on the right. The windward side faces the wind, the leeward side faces away.">
      <rect className="panel-bg" x="0" y="0" width="400" height="360" rx="14" fill={S.sea} />
      <WindArrow x={58} y={185} dir={90} len={70} label="" />
      {t(58, 168, 'WIND', S.navy, 'middle', 12)}
      <TopBoat x={200} y={185} heading={0} windFrom={270} L={190} />
      {t(200, 72, 'BOW (front)')}
      {t(200, 302, 'STERN (back)')}
      {t(140, 130, 'PORT', S.red, 'end')}
      {t(140, 146, 'left, facing forward', S.red, 'end', 10)}
      {t(262, 130, 'STARBOARD', '#2f8a43', 'start')}
      {t(262, 146, 'right, facing forward', '#2f8a43', 'start', 10)}
      {t(65, 250, 'WINDWARD', S.navy, 'middle', 12)}
      {t(65, 265, 'side the wind hits', S.navy, 'middle', 10)}
      {t(335, 250, 'LEEWARD', S.navy, 'middle', 12)}
      {t(335, 265, 'side away from it', S.navy, 'middle', 10)}
      <path d="M182,52 Q160,30 132,34" fill="none" stroke={S.navy} strokeWidth="2.5" markerEnd="url(#dir-head)" />
      <path d="M218,52 Q240,30 268,34" fill="none" stroke={S.navy} strokeWidth="2.5" markerEnd="url(#dir-head)" />
      {t(120, 26, 'HEAD UP', S.navy, 'end', 11)}
      {t(280, 26, 'BEAR AWAY', S.navy, 'start', 11)}
      {t(200, 344, 'Wind over the port side: this boat is on PORT TACK', S.navy, 'middle', 11)}
      <defs><marker id="dir-head" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0,0 L10,5 L0,10 Z" fill={S.navy} /></marker></defs>
    </svg>
  )
}

const WORDS = [
  { left: 'Bow', right: 'The front of the boat' },
  { left: 'Stern', right: 'The back of the boat' },
  { left: 'Port', right: 'Left, when you face the bow' },
  { left: 'Starboard', right: 'Right, when you face the bow' },
  { left: 'Windward', right: 'The side the wind blows onto' },
  { left: 'Leeward', right: 'The side away from the wind' },
  { left: 'Head up', right: 'Turn the bow towards the wind' },
  { left: 'Bear away', right: 'Turn the bow away from the wind' },
]

export const lang1 = {
  id: 'lang.1', title: 'Directions and Wind Words', minutes: 4,
  steps: [
    { kind: 'intuition', title: 'Left and right don’t work on a boat', visual: <Fig><Directions /></Fig>, body: <>
      <P>“Left” changes the moment someone turns round. On a boat everyone uses words that are fixed to the <b>boat</b> and to the <b>wind</b>, so a shouted call means the same thing to everybody.</P>
      <Bullets items={['Bow = front, stern = back.', 'Port = LEFT and starboard = RIGHT, always looking forward. (Port and left both have four letters.)', 'Windward is the side the wind hits; leeward (say “loo-ard”) is the side away from it.', 'Head up = turn towards the wind. Bear away = turn away from it.']} />
    </> },
    { kind: 'interact', title: 'Match the words', say: <p>Tap a word, then what it means. These eight words come up in almost every sentence on deck, and in every lesson after this one.</p>,
      render: ({ done }) => <Matcher pairs={WORDS} onDone={done} /> },
    { kind: 'check', title: 'Scenario check', say: <p>Three quick ones. Picture the boat in the figure if it helps.</p>, render: ({ done }) => <QuizSet questions={[
      { q: 'You’re facing the stern (the back of the boat). Which side is port?', options: [
        { t: 'Your right', ok: true, why: 'Port is the boat’s left when you face forward, so facing backwards it’s on your right. That’s exactly why sailors don’t say left and right.' },
        { t: 'Your left', ok: false, why: 'Port belongs to the boat, not to you. Facing the stern, the boat’s left side is on your right.' },
      ] },
      { q: 'The wind is coming over your starboard side. Which tack are you on?', options: [
        { t: 'Starboard tack', ok: true, why: 'A tack is named after the side the wind comes over.' },
        { t: 'Port tack', ok: false, why: 'Port tack = wind over the port side.' },
      ] },
      { q: 'The helm says “I’m going to head up.” Which way does the bow move?', options: [
        { t: 'Towards the wind', ok: true, why: 'Head up = closer to the wind. Bear away = away from it.' },
        { t: 'Away from the wind', ok: false, why: 'That’s bearing away.' },
      ] },
    ]} onDone={done} /> },
  ],
}

// ---------- 1.3 Sails and ropes ----------
const ROPES = () => [
  { t: 'Main halyard', b: 'up', why: 'Halyards hoist sails up the mast.' },
  { t: `${Bt('headsail')} halyard`, b: 'up', why: 'Every sail that goes up has its own halyard.' },
  { t: 'Mainsheet', b: 'trim', why: 'Sheets pull a sail in or let it out to match the wind.' },
  { t: `${Bt('headsailSheet')}`, b: 'trim', why: 'Each headsail has two sheets, one per side. The one in use is the working sheet.' },
  { t: 'Outhaul', b: 'shape', why: 'Pulls the clew of the mainsail out along the boom: flatter sail.' },
  { t: 'Kicker (vang)', b: 'shape', why: 'Holds the boom down so the sail doesn’t twist open.' },
  { t: 'Cunningham', b: 'shape', why: 'Pulls down on the luff to move the sail’s curve forward.' },
]

export const lang3 = {
  id: 'lang.3', title: 'Sails and Ropes Have Names', minutes: 5,
  steps: [
    { kind: 'intuition', title: 'There are no “ropes” on a boat', visual: <Fig w="max-w-[320px]"><SailAnatomy placed={Object.fromEntries(Object.keys(SAIL_SLOTS).map((n) => [n, n]))} /></Fig>, body: () => <>
      <P>Every rope has a job and a name, and it’s called a <b>line</b>. Learn the three jobs and you can guess most names.</P>
      <Bullets items={['HALYARD: hoists a sail up the mast.', 'SHEET: pulls a sail in or lets it out. “Ease” = let it out, “trim” = pull it in.', 'CONTROL LINES: change the sail’s shape (outhaul, kicker, cunningham, reefing lines).', `A sail has three corners (head, tack, clew) and three edges (luff, leech, foot). On your boat the front sail is the ${bt('headsail')}.`]} />
    </> },
    { kind: 'interact', title: 'Label the sail', say: <p>Tap a label, then where it goes on the sail. <b>Head, tack and clew</b> are the corners; <b>luff, leech and foot</b> are the edges. You’ll hear these on every watch.</p>,
      render: ({ done }) => <SailLabeler onDone={done} /> },
    { kind: 'interact', title: 'What does this line do?', say: <p>Sort each line by its job: does it <b>hoist</b> a sail, <b>trim</b> it in and out, or change its <b>shape</b>?</p>,
      render: ({ done }) => <Sorter prompt="Hoist, trim or shape?" buckets={[{ id: 'up', label: 'Hoists it', color: S.navy }, { id: 'trim', label: 'Trims it', color: '#b8602f' }, { id: 'shape', label: 'Shapes it', color: '#2f8a43' }]} items={ROPES()} onDone={done} /> },
    { kind: 'check', title: 'Scenario check', render: ({ done }) => <QuizSet questions={[
      { q: '“Ease the main!” Which line do you let out?', options: [
        { t: 'The mainsheet', ok: true, why: 'Easing and trimming always means the sheet.' },
        { t: 'The main halyard', ok: false, why: 'Easing the halyard would drop the sail down the mast.' },
        { t: 'The outhaul', ok: false, why: 'The outhaul changes the shape, not the angle to the wind.' },
      ] },
      { q: 'The sheets are attached to which corner of a sail?', options: [
        { t: 'The clew', ok: true, why: 'The clew is the back bottom corner. The head takes the halyard and the tack is fixed at the front.' },
        { t: 'The head', ok: false, why: 'The head is the top corner, where the halyard goes.' },
        { t: 'The tack', ok: false, why: 'The tack is the front bottom corner, fixed to the boat.' },
      ] },
    ]} onDone={done} /> },
  ],
}

// ---------- 1.4 Calls you'll hear ----------
const CALLS = [
  { title: '“Ready about?”', body: 'A question before a tack. Answer it loudly: “Ready!” Or “Wait!” if you aren’t.' },
  { title: '“Lee-oh!” / “Helm’s a-lee”', body: 'The tack is happening now. The bow turns through the wind and the sails cross over.' },
  { title: '“Stand by to gybe” · “Gybe-oh!”', body: 'Turning with the wind behind you: the boom swings right across. Heads down.' },
  { title: '“Ease” · “Trim”', body: 'Let the line out a little · pull it in. Keep going until you hear “made” or “hold”.' },
  { title: '“Made” · “Hold”', body: '“Made”: the line is set and secured. “Hold”: stop where you are, don’t let it move.' },
  { title: '“Man overboard!”', body: 'Shout it, point at the person in the water and never stop pointing.', tone: 'red' },
]

export const lang4 = {
  id: 'lang.4', title: 'Calls You’ll Hear on Deck', minutes: 5,
  steps: [
    { kind: 'intuition', title: 'Short words, said the same way every time', bodyIn: 'centre', say: <p>Calls are short because the wind steals long sentences. Two habits matter more than knowing every call: <b>answer a question out loud</b>, and <b>say “wait” if you’re not ready</b>. Nobody minds waiting; everyone minds a line let go too early.</p>,
      body: <Cards cards={CALLS} /> },
    { kind: 'interact', title: 'You hear it: what do you do?', say: <p>Six calls, one at a time. Pick what you’d do. Wrong answers explain themselves.</p>, render: ({ done }) => <QuizSet questions={[
      { q: '“Ready about?” Your sheet is tangled round your foot.', options: [
        { t: 'Shout “Wait!” and clear it', ok: true, why: 'A question needs an answer, and “wait” is a perfectly good one.' },
        { t: 'Say nothing and hope it sorts itself out', ok: false, why: 'Silence gets taken as “ready”. Speak up.' },
        { t: 'Shout “Ready!” and clear it during the tack', ok: false, why: 'The tack would start with your sheet still caught.' },
      ] },
      { q: '“Lee-oh!” You’re holding the working sheet.', options: [
        { t: 'Let it go as the sail starts to back, and the new side pulls in', ok: true, why: 'Lee-oh means the bow is going through the wind now. Lesson 4.1 runs the full sequence.' },
        { t: 'Keep holding it as tight as you can', ok: false, why: 'Holding on backs the sail and stops the boat turning.' },
      ] },
      { q: '“Ease the jib… ease… made.” What does “made” mean?', options: [
        { t: 'Stop: the line is where they want it. Secure it.', ok: true, why: 'Made = done and secured.' },
        { t: 'Keep easing until the sail flaps', ok: false, why: '“Made” is the stop word.' },
      ] },
      { q: '“Stand by to gybe.” You’re sitting in the cockpit next to the mainsheet.', options: [
        { t: 'Keep your head low and clear of the boom’s path', ok: true, why: 'In a gybe the boom swings right across the boat, fast.' },
        { t: 'Stand up to see what’s happening', ok: false, why: 'Standing puts your head right where the boom goes.' },
      ] },
      { q: 'Someone shouts “Hold!” while you’re trimming a sheet.', options: [
        { t: 'Stop pulling and keep the line where it is', ok: true, why: 'Hold = freeze it. Then wait for the next call.' },
        { t: 'Let the line go', ok: false, why: 'That’s the opposite: “hold” means keep it exactly where it is.' },
      ] },
      { q: 'You see someone fall over the side.', options: [
        { t: 'Shout “Man overboard!” and point at them, and keep pointing', ok: true, why: 'Raise the alarm and keep eyes on them. Lesson 3.3 covers the next steps.' },
        { t: 'Jump in after them', ok: false, why: 'Now there are two people in the water. Stay aboard and keep pointing.' },
        { t: 'Run below to find the skipper', ok: false, why: 'Shout from where you are and keep eyes on the person: they’re easy to lose in waves.' },
      ] },
    ]} onDone={done} /> },
    { kind: 'check', title: 'The one call you must answer', render: ({ done }) => <MCQ q="Why does the crew answer “Ready about?” out loud, every single time?" options={[
      { t: 'So the helm knows every line and every person is ready before the boat turns', ok: true, why: 'The helm can’t see every winch. Your answer is the only way they know.' },
      { t: 'It’s just tradition', ok: false, why: 'It has a job: a tack with one person unready means a flogging sail or a trapped hand.' },
      { t: 'To warn other boats', ok: false, why: 'It’s for your own crew. Other boats can’t hear you.' },
    ]} onDone={done} /> },
  ],
}

// ---------- Going further: knots ----------
export const knots = {
  id: 'knots', get title() { return `${['Seven', 'Eight', 'Nine'][knotList().length - 7] || knotList().length} Knots and What They’re For` }, minutes: 8,
  steps: [
    { kind: 'intuition', title: 'A knot is chosen for its job', visual: <Fig w="max-w-[220px]"><KnotDiagram id="bowline" /></Fig>, body: () => <>
      <P>You don’t need many knots, but each one is picked for a reason: holds a loop, stops a line running out, or comes undone easily after a heavy load.</P>
      <Bullets items={['The bowline (above) makes a loop that never slips and still unties after a big load.', 'Learn what each knot is FOR first. Tying them is hands-on: practise with a shoelace or a bit of rope until your hands know them.']} />
      <Callout tone="tip" title="Tip">Each card on the next step opens into a step-by-step drawing.</Callout>
    </> },
    { kind: 'interact', title: () => `Match the ${knotList().length} knots to their job`, say: <p>This is about <i>what each knot is for</i>. Then open any card below to see how to tie it.</p>, render: ({ done }) => <KnotMatch onDone={done} /> },
  ],
}
