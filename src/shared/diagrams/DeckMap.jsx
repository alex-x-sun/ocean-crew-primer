// Top-down deck plan of a 70 ft ocean racer. Shared by the web app (interactive) and the print guide (numbered).
// Bow at top, so PORT is on the left and STARBOARD on the right.
import { useId } from 'react'
import { colors } from '../tokens.js'
import Yacht3D from './Yacht3D.jsx'
import { asButton } from '../a11y.js'
import { BRAND as B } from '../../brand.js'
import { boat as boatOf, getBoat, useBoat } from '../../boats.js'

const S = colors
const mirror = (pts) => pts.map(([x, y]) => [360 - x, y])

export const HULL = 'M180,70 C238,130 292,270 298,470 L292,700 Q288,788 272,800 L88,800 Q72,788 68,700 L62,470 C68,270 122,130 180,70 Z'
const GUARD_L = 'M150,122 C112,190 80,300 76,470 L81,698 Q83,750 92,772'
const GUARD_R = 'M210,122 C248,190 280,300 284,470 L279,698 Q277,750 268,772'
const STANCH_L = [[128,160],[104,220],[88,290],[79,370],[76,450],[77,530],[79,610],[81,690],[86,745]]
const STANCH = [...STANCH_L, ...mirror(STANCH_L)]
const JACK_L = 'M98,712 L92,450 Q96,300 132,190'
const JACK_R = 'M262,712 L268,450 Q264,300 228,190'
export const DRINGS = [[148,470],[212,470],[108,712],[252,712]]

// Every named part: id, label, which "pass" of the guided light-up it belongs to, a one-line meaning, and its tap target.
export const DECK_PARTS = [
  // Pass 1 — zones & orientation
  { id: 'bow', label: 'Bow', pass: 1, hit: [180, 112, 14], def: 'The front end of the yacht.' },
  { id: 'pulpit', label: 'Pulpit', pass: 1, hit: [152, 124, 11], def: 'Fixed metal railing enclosing the bow.' },
  { id: 'foredeck', label: 'Foredeck', pass: 1, hit: [130, 262, 16], def: 'Deck area forward of the mast — the bow team’s office.' },
  { id: 'cockpit', label: 'Cockpit', pass: 1, hit: [148, 612, 16], def: 'Where the sheets are controlled and the helm steers.' },
  { id: 'pushpit', label: 'Pushpit', pass: 1, hit: [135, 793, 11], def: 'Fixed metal railing enclosing the stern.' },
  { id: 'stern', label: 'Stern', pass: 1, hit: [180, 820, 13], def: 'The back end of the yacht.' },
  { id: 'port', label: 'Port', pass: 1, hit: [28, 470, 18], def: 'Left side when you look forward.' },
  { id: 'starboard', label: 'Starboard', pass: 1, hit: [332, 470, 18], def: 'Right side when you look forward.' },
  { id: 'topsides', label: 'Topsides', pass: 1, hit: [300, 600, 12], def: 'The sides of the hull above the waterline.' },
  { id: 'companionway', label: 'Companionway', pass: 1, hit: [180, 482, 13], def: 'Main entrance below. Clip on BEFORE you climb out.' },
  { id: 'mainhatch', label: 'Main Hatch', pass: 1, hit: [180, 268, 12], def: 'Big forward hatch above the sail locker.' },
  // Pass 2 — rig & sails
  { id: 'mast', label: 'Mast', pass: 2, hit: [180, 330, 12], def: '95 ft aluminium spar holding up the sails.' },
  { id: 'boom', label: 'Boom', pass: 2, hit: [202, 460, 10], def: 'Spar along the foot of the mainsail. Watch your head!' },
  { id: 'spreaders', label: 'Spreaders', pass: 2, hit: [228, 334, 10], def: 'Struts that hold the shrouds out from the mast.' },
  { id: 'shrouds', label: 'Shrouds', pass: 2, hit: [100, 346, 10], def: 'Fixed wires stopping the rig moving sideways.' },
  { id: 'forestay', label: 'Forestay', pass: 2, hit: [180, 140, 10], def: 'Wire from masthead to bow — the Yankee hanks on here.' },
  { id: 'innerforestay', label: 'Inner Forestay', pass: 2, hit: [180, 205, 10], def: 'Inner wire to the deck — the staysail hanks on here.' },
  { id: 'backstay', label: 'Backstay', pass: 2, hit: [180, 722, 10], def: 'Fixed wire from masthead to stern.' },
  { id: 'runner', label: 'Running Backstay', pass: 2, hit: [117, 639, 10], def: 'Adjustable stay opposing the inner forestay. Swapped every tack/gybe.' },
  { id: 'bowsprit', label: 'Bowsprit', pass: 2, hit: [180, 36, 13], def: 'Strut out from the bow; spinnaker tack goes here.' },
  { id: 'mainsail', label: 'Mainsail', pass: 2, hit: [224, 454, 10], def: 'Sail aft of the mast, on the boom.' },
  { id: 'yankee', label: 'Yankee', pass: 2, hit: [236, 236, 11], def: 'Large high-clewed headsail on the forestay.' },
  { id: 'staysail', label: 'Staysail', pass: 2, hit: [222, 291, 10], def: 'Smaller headsail on the inner forestay.' },
  // Pass 3 — deck hardware
  { id: 'primary', label: 'Primary Winch', pass: 3, hit: [264, 585, 14], def: 'Biggest winches — normally the Yankee sheets.' },
  { id: 'grinder', label: 'Coffee Grinder', pass: 3, hit: [180, 560, 12], def: 'Pedestal grinder driving a chosen winch. Two people, one each side.' },
  { id: 'snakepit', label: 'Snake Pit', pass: 3, hit: [165, 425, 14], def: 'Centre of operations: halyards and control lines.' },
  { id: 'halyardwinch', label: 'Halyard Winches & Clutches', pass: 3, hit: [150, 385, 10], def: 'Winches and jammers for the halyards, at the mast base.' },
  { id: 'traveller', label: 'Traveller', pass: 3, hit: [140, 655, 11], def: 'Track that moves the mainsheet point side to side.' },
  { id: 'vang', label: 'Vang', pass: 3, hit: [193, 400, 9], def: 'Holds the boom down; controls twist off the wind.' },
  { id: 'mainsheet', label: 'Mainsheet', pass: 3, hit: [238, 650, 10], def: 'Controls the angle of the mainsail.' },
  { id: 'cars', label: 'Headsail Cars', pass: 3, hit: [272, 425, 10], def: 'Moveable sheet leads on the side deck — adjust twist.' },
  // Pass 4 — safety gear
  { id: 'liferaft', label: 'Life Raft', pass: 4, hit: [180, 766, 11], def: `Three 12-person rafts on a ${B.boat}.` },
  { id: 'lifebuoy', label: 'Horseshoe Lifebuoy', pass: 4, hit: [225, 796, 10], def: 'Throw it to a casualty immediately.' },
  { id: 'danbuoy', label: 'Danbuoy', pass: 4, hit: [262, 776, 10], def: 'Tall flagged marker thrown to mark a MOB.' },
  { id: 'epirb', label: 'EPIRB', pass: 4, hit: [98, 768, 10], def: 'Emergency Position Indicating Radio Beacon.' },
  { id: 'jackstays', label: 'Jackstays', pass: 4, hit: [92, 520, 10], def: 'Webbing straps along both side decks — CLIP ON HERE.' },
  { id: 'guardwire', label: 'Guard Wire', pass: 4, hit: [283, 380, 9], def: 'Wire railing around the deck. NEVER clip on to it.' },
  { id: 'stanchions', label: 'Stanchions', pass: 4, hit: [77, 610, 9], def: 'Metal posts holding up the guard wire.' },
]
export const PART = Object.fromEntries(DECK_PARTS.map((p) => [p.id, p]))

// The same list for one boat type: only the parts that boat has, with its own names, plus its extra parts.
const partCache = {}
export function deckParts(id = getBoat()) {
  if (partCache[id]) return partCache[id]
  const b = boatOf(id)
  const list = [...DECK_PARTS, ...(b.extra || [])]
    .filter((p) => b.parts.includes(p.id))
    .map((p) => ({ ...p, label: b.label[p.id] || p.label, def: b.def[p.id] || p.def }))
    .sort((p, q) => p.pass - q.pass)
  return (partCache[id] = list)
}
const mapCache = {}
export const partMap = (id = getBoat()) => (id === 'ocean' ? PART : (mapCache[id] ||= Object.fromEntries(deckParts(id).map((p) => [p.id, p]))))
const clipOk = (tid, id) => tid === 'drings' || tid === 'sheet' || boatOf(id).parts.includes(tid) || (tid === 'helm' && id === 'ocean')
export const PASS_NAMES = { 1: 'Zones & Orientation', 2: 'Rig & Sails', 3: 'Deck Hardware', 4: 'Safety Gear' }

// Extra tap targets used by the clip-on drill (not part of the anatomy list)
export const CLIP_TARGETS = [
  { id: 'jackstays', label: 'Jackstay', ok: true, hit: [92, 520, 12], why: 'Correct — jackstays run the length of both side decks for exactly this.' },
  { id: 'drings', label: 'Fixed D-ring / strongpoint', ok: true, hit: [148, 470, 11], why: 'Correct — fixed strongpoints are designed to take your weight.' },
  { id: 'helm', label: 'Steering pedestal', ok: false, hit: [128, 745, 12], why: 'Never — the pedestal is not a strongpoint and you would foul the helm.' },
  { id: 'pulpit', label: 'Pulpit', ok: false, hit: [152, 124, 12], why: 'Never — pulpit/pushpit rails can bend or tear out under shock load.' },
  { id: 'pushpit', label: 'Pushpit', ok: false, hit: [135, 793, 12], why: 'Never — pulpit/pushpit rails can bend or tear out under shock load.' },
  { id: 'sheet', label: 'Yankee sheet', ok: false, hit: [268, 520, 11], why: 'Never clip to running rigging — a loaded sheet can yank you or be released with you on it.' },
  { id: 'shrouds', label: 'Shroud', ok: false, hit: [100, 346, 11], why: 'Never clip to standing rigging — you can’t slide along and it may be needed for the rig.' },
  { id: 'guardwire', label: 'Guard wire', ok: false, hit: [283, 380, 11], why: 'Never — guard wires and stanchions bend or snap under a falling body.' },
]

// Clip-on targets for one boat (none on a small keelboat: no jackstays, no lifelines).
export function clipTargets(id = getBoat()) {
  if (id === 'ocean') return CLIP_TARGETS
  if (!boatOf(id).parts.includes('jackstays')) return []
  const b = boatOf(id)
  return CLIP_TARGETS.filter((t) => clipOk(t.id, id)).map((t) => (
    t.id === 'sheet' ? { ...t, label: b.t.headsailSheet, hit: [272, 470, 11] }
      : t.id === 'helm' ? { ...t, label: id === 'catamaran' ? 'Helm-station wheel' : 'Wheel pedestal', hit: [180, 700, 12] }
        : t
  ))
}

function Zone({ id, on, children }) {
  return <g style={{ opacity: on ? 1 : 0, transition: 'opacity .25s' }} data-zone={id}>{children}</g>
}

// Plan view stays available for overlays (blind spots) and the numbered print guide; everything else gets the 3D boat.
// The printed pocket guide sets this so every deck figure is the flat plan.
export const deckPrint = { plan: false }
export default function DeckMap(props) {
  if (props.overlay || props.numbers || props.plan || deckPrint.plan) return <DeckPlan {...props} />
  return <Yacht3D {...props} className={props.wide ? 'w-full' : 'w-full max-w-[560px] mx-auto'} />
}

export function DeckPlan({
  highlight = [], accent = S.L1, onTap, tappable, targets, feedback = {}, numbers, overlay, showSails = true,
  showDrings = false, className = '', style, title = `Top-down deck plan of a ${B.boat}`,
}) {
  const cid = 'hull' + useId().replace(/:/g, '')
  // The flat plan follows the boat type too (the printed guide always shows the ocean racer it was written for).
  const chosen = useBoat()
  const kind = deckPrint.plan ? 'ocean' : chosen
  const O = kind === 'ocean', K = !!boatOf(kind).small, CAT = kind === 'catamaran', D = kind === 'dinghy'
  const hasP = (id) => boatOf(kind).parts.includes(id)
  const hl = new Set(highlight)
  const on = (id) => hl.has(id)
  const st = (id, base, w = 2) => ({ stroke: on(id) ? accent : base, strokeWidth: on(id) ? w + 2 : w, transition: 'all .2s' })
  const fl = (id, base) => ({ fill: on(id) ? accent : base, transition: 'all .2s' })
  const tapList = targets || (tappable ? DECK_PARTS.filter((p) => tappable === true || tappable.includes(p.id)) : [])

  return (
    <svg viewBox="0 0 360 860" className={className} style={style} role="img" aria-label={title}>
      <rect className="panel-bg" x="0" y="0" width="360" height="860" fill={S.sea} rx="12" />
      {/* zone overlays */}
      <Zone id="port" on={on('port')}><rect x="0" y="0" width="180" height="860" fill={accent} opacity=".18" /></Zone>
      <Zone id="starboard" on={on('starboard')}><rect x="180" y="0" width="180" height="860" fill={accent} opacity=".18" /></Zone>
      {CAT
        ? <>{[100, 260].map((cx) => <path key={cx} d={HULL} transform={`translate(${cx} 6) scale(0.24 0.986) translate(-180 0)`} fill={S.deck} stroke={on('topsides') ? accent : S.charcoal} strokeWidth={on('topsides') ? 7 : 3} vectorEffect="non-scaling-stroke" />)}
          <rect x="124" y="300" width="112" height="500" fill={S.deck} stroke={S.charcoal} strokeWidth="1.5" />
          <rect x="124" y="146" width="112" height="154" fill="#2b3440" opacity=".35" stroke={S.charcoal} /></>
        : <path d={HULL} fill={S.deck} stroke={on('topsides') ? accent : S.charcoal} strokeWidth={on('topsides') ? 7 : 3} />}
      <defs><clipPath id={cid}><path d={HULL} /></clipPath></defs>
      <g clipPath={`url(#${cid})`}>
      <Zone id="bow" on={on('bow')}><path d="M180,70 C210,100 228,125 238,150 L122,150 C132,125 150,100 180,70 Z" fill={accent} opacity=".35" /></Zone>
      <Zone id="foredeck" on={on('foredeck')}><path d="M122,150 L238,150 C262,210 276,260 280,318 L80,318 C84,260 98,210 122,150 Z" fill={accent} opacity=".3" /></Zone>
      <Zone id="cockpit" on={on('cockpit')}><rect x="100" y="520" width="160" height="220" rx="16" fill={accent} opacity=".3" /></Zone>
      <Zone id="stern" on={on('stern')}><path d="M72,760 L288,760 Q286,792 272,800 L88,800 Q74,792 72,760 Z" fill={accent} opacity=".4" /></Zone>
      </g>

      {/* bowsprit, pulpit, pushpit */}
      {O && <rect x="176" y="20" width="8" height="54" rx="3" style={fl('bowsprit', S.charcoal)} />}
      {!K && <path d="M150,122 Q180,78 210,122" fill="none" style={st('pulpit', S.slate500, 3)} />}
      {!K && <path d="M92,772 Q96,792 120,792 L240,792 Q264,792 268,772" fill="none" style={st('pushpit', S.slate500, 3)} />}

      {/* cockpit well & snake pit */}
      <rect x="100" y="520" width="160" height="220" rx="16" fill="#E6E0D2" stroke={S.slate300} />
      {O && <rect x="138" y="372" width="84" height="80" rx="10" fill="#E6E0D2" stroke={on('snakepit') ? accent : S.slate300} strokeWidth={on('snakepit') ? 4 : 1} />}
      {!O && !D && <rect x={CAT ? 122 : K ? 150 : 148} y={CAT ? 310 : 250} width={CAT ? 116 : K ? 60 : 64} height={CAT ? 246 : K ? 182 : 272} rx="8" fill="#EDE7DB" stroke={S.slate300} />}
      {kind === 'ketch' && <circle cx="180" cy="660" r="8" style={fl('mizzen', S.navy)} stroke={S.charcoal} strokeWidth="2" />}

      {/* hatches */}
      <rect x="160" y="252" width="40" height="32" rx="4" style={{ ...fl('mainhatch', '#CFD6DE') }} stroke={S.slate500} />
      <g>
        <rect x="162" y="462" width="36" height="40" rx="4" style={{ ...fl('companionway', '#CFD6DE') }} stroke={S.slate500} />
        {[470, 478, 486, 494].map((y) => <line key={y} x1="166" x2="194" y1={y} y2={y} stroke={S.slate500} strokeWidth="1" />)}
      </g>

      {/* guard wires & stanchions & jackstays */}
      {!K && <>
      <path d={GUARD_L} fill="none" style={st('guardwire', S.slate500, 1.5)} />
      <path d={GUARD_R} fill="none" style={st('guardwire', S.slate500, 1.5)} />
      {STANCH.map(([x, y], i) => <circle key={i} cx={x} cy={y} r={on('stanchions') ? 5 : 3} style={fl('stanchions', S.charcoal)} />)}
      <path d={JACK_L} fill="none" strokeDasharray="7 5" style={st('jackstays', '#B45309', 2)} />
      <path d={JACK_R} fill="none" strokeDasharray="7 5" style={st('jackstays', '#B45309', 2)} />
      </>}
      {showDrings && DRINGS.map(([x, y], i) => <g key={i}><circle cx={x} cy={y} r="6" fill="none" stroke="#B45309" strokeWidth="2.5" /><circle cx={x} cy={y} r="2" fill="#B45309" /></g>)}

      {/* headsail tracks & cars */}
      <line x1="90" y1="380" x2="86" y2="470" stroke={S.slate500} strokeWidth="3" />
      <line x1="270" y1="380" x2="274" y2="470" stroke={S.slate500} strokeWidth="3" />
      <rect x="82" y="418" width="10" height="14" rx="2" style={fl('cars', S.charcoal)} />
      <rect x="267" y="418" width="10" height="14" rx="2" style={fl('cars', S.charcoal)} />

      {/* halyard winches & clutches */}
      {O && [150, 210].map((x) => <circle key={x} cx={x} cy="385" r="9" style={fl('halyardwinch', S.slate500)} stroke={S.charcoal} />)}
      {O && [160, 168, 176, 184, 192, 200].map((x) => <rect key={x} x={x - 3} y="360" width="6" height="10" rx="1" style={fl('halyardwinch', S.charcoal)} />)}

      {/* primaries & grinders */}
      {hasP('primary') && [96, 264].map((x) => <g key={x}><circle cx={x} cy="585" r="13" style={fl('primary', S.slate500)} stroke={S.charcoal} strokeWidth="2" /><circle cx={x} cy="585" r="4" fill={S.charcoal} /></g>)}
      {O && [560, 612].map((y) => <g key={y}><circle cx="180" cy={y} r="10" style={fl('grinder', '#9AA5B1')} stroke={S.charcoal} /><line x1="164" x2="196" y1={y} y2={y} stroke={S.charcoal} strokeWidth="3" /></g>)}

      {/* traveller */}
      <line x1="112" y1="655" x2="248" y2="655" style={st('traveller', S.charcoal, 4)} />
      <rect x="219" y="650" width="14" height="10" rx="2" style={fl('traveller', S.charcoal)} />

      {/* helms, life raft, EPIRB, lifebuoy, danbuoy */}
      {O && [128, 232].map((x) => <g key={x}><ellipse cx={x} cy="745" rx="22" ry="6" fill="none" stroke={S.charcoal} strokeWidth="3" /><circle cx={x} cy="745" r="4" fill={S.charcoal} /></g>)}
      {(kind === 'cruiser' || kind === 'ketch') && <g><ellipse cx="180" cy={kind === 'ketch' ? 604 : 712} rx="30" ry="7" fill="none" style={st('helm', S.charcoal, 3)} /><circle cx="180" cy={kind === 'ketch' ? 604 : 712} r="4" fill={S.charcoal} /></g>}
      {CAT && <rect x="224" y="566" width="18" height="10" rx="2" style={fl('helm', S.charcoal)} />}
      {hasP('tiller') && <line x1="180" y1="800" x2="180" y2="640" strokeLinecap="round" style={st('tiller', '#8A5A2B', 6)} />}
      {hasP('liferaft') && <rect x={O ? 160 : 112} y="757" width={O ? 40 : 28} height="18" rx="7" style={fl('liferaft', '#E2E8F0')} stroke={S.charcoal} />}
      {hasP('epirb') && <rect x="92" y={O ? 760 : 724} width="12" height="18" rx="4" style={fl('epirb', '#FACC15')} stroke={S.charcoal} />}
      <path d="M214,790 a11,11 0 1 0 22,0" fill="none" style={st('lifebuoy', '#EA580C', 6)} />
      {hasP('danbuoy') && <g style={{ transition: 'all .2s' }}>
        <line x1="262" y1="790" x2="262" y2="760" style={st('danbuoy', S.charcoal, 3)} />
        <path d="M262,760 L276,765 L262,770 Z" style={fl('danbuoy', '#EA580C')} />
      </g>}

      {/* standing rigging */}
      <line x1="180" y1="82" x2="180" y2="322" style={st('forestay', S.charcoal, 2)} />
      {O && <line x1="180" y1="200" x2="180" y2="322" style={{ ...st('innerforestay', S.charcoal, 2), strokeDasharray: on('innerforestay') ? '0' : '0' }} />}
      <circle cx="180" cy="82" r="4" style={fl('forestay', S.charcoal)} />
      {O && <circle cx="180" cy="200" r="4" style={fl('innerforestay', S.charcoal)} />}
      <line x1="180" y1="338" x2="180" y2="798" strokeDasharray="2 4" style={st('backstay', S.slate500, 1.5)} />
      {O && <line x1="180" y1="330" x2="96" y2="742" strokeDasharray="6 4" style={st('runner', S.slate500, 1.5)} />}
      {O && <line x1="180" y1="330" x2="264" y2="742" strokeDasharray="6 4" style={st('runner', S.slate500, 1.5)} />}
      <line x1="112" y1="334" x2="248" y2="334" style={st('spreaders', S.charcoal, 3)} />
      <path d="M180,330 L112,334 L86,352 M180,330 L248,334 L274,352" fill="none" style={st('shrouds', S.slate500, 1.5)} />

      {/* sails & boom */}
      {showSails && <>
        <path d="M180,82 Q250,220 262,420" fill="none" style={st('yankee', '#7C8B9C', 4)} strokeLinecap="round" />
        {O && <path d="M180,200 Q232,290 244,385" fill="none" style={st('staysail', '#7C8B9C', 4)} strokeLinecap="round" />}
        <path d="M262,420 L272,425 L266,585" fill="none" stroke={S.slate500} strokeWidth="1" />
        <path d="M186,340 Q252,480 226,640" fill="none" style={st('mainsail', '#9AA8B8', 5)} strokeLinecap="round" />
      </>}
      <line x1="186" y1="340" x2="226" y2="640" style={st('boom', S.charcoal, 5)} strokeLinecap="round" />
      <line x1="182" y1="345" x2="194" y2="418" style={st('vang', S.charcoal, 3)} />
      <path d="M222,642 L224,654 M228,642 L228,654 M234,642 L232,654" style={st('mainsheet', S.charcoal, 2)} />
      <circle cx="180" cy="330" r="10" style={fl('mast', S.navy)} stroke={S.charcoal} strokeWidth="2" />

      {/* orientation */}
      <text style={{ fontSize: 'calc(13px * var(--tk, 1) * var(--fit, 1))' }} x="28" y="440" textAnchor="middle"  fontWeight="700" fill={on('port') ? accent : S.slate500} transform="rotate(-90 28 440)">PORT</text>
      <text style={{ fontSize: 'calc(13px * var(--tk, 1) * var(--fit, 1))' }} x="332" y="440" textAnchor="middle"  fontWeight="700" fill={on('starboard') ? accent : S.slate500} transform="rotate(90 332 440)">STARBOARD</text>
      <text style={{ fontSize: 'calc(11px * var(--tk, 1) * var(--fit, 1))' }} x="180" y="852" textAnchor="middle"  fill={S.slate500}>▲ BOW is up · ▼ STERN</text>

      {overlay}

      {/* numbered labels (print) */}
      {numbers && Object.entries(numbers).map(([id, n]) => {
        const p = PART[id]; if (!p) return null
        const [x, y] = p.hit
        return <g key={id}><circle cx={x} cy={y} r="9" fill={S.navy} stroke="#fff" strokeWidth="1.5" /><text style={{ fontSize: 'calc(10px * var(--tk, 1) * var(--fit, 1))' }} x={x} y={y + 3.5} textAnchor="middle"  fontWeight="700" fill="#fff">{n}</text></g>
      })}

      {/* tap targets */}
      {tapList.map((p) => {
        const [x, y, r] = p.hit
        const fb = feedback[p.id]
        return (
          <g key={p.id} className="hit" onClick={() => onTap && onTap(p.id)} {...asButton(() => onTap && onTap(p.id), p.label)}>
            <circle cx={x} cy={y} r={Math.max(r, 14)} fill="transparent" />
            {fb === 'ok' && <circle cx={x} cy={y} r={r + 2} fill="none" stroke={S.ok} strokeWidth="3" />}
            {fb === 'bad' && <circle cx={x} cy={y} r={r + 2} fill="none" stroke={S.red} strokeWidth="3" className="shake" />}
            {fb === 'hint' && <circle cx={x} cy={y} r="10" fill="none" stroke={accent} strokeWidth="3" className="pulse" />}
          </g>
        )
      })}
    </svg>
  )
}
