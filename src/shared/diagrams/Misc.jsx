// Misc shared diagrams: search patterns, mooring lines, OXO cleat, watch clock, day shapes,
// right-of-way scenarios, blind spots overlay.
import { colors as S } from '../tokens.js'
import { TopBoat, WindArrow } from './Boats.jsx'
import { asButton } from '../a11y.js'
import { useBoat } from '../../boats.js'

// ---------- MOB search patterns ----------
const EXP = [[90, 1], [0, 1], [270, 2], [180, 2], [90, 3], [0, 3], [270, 4], [180, 4]]
const SEC = [[0, 3], [120, 3], [240, 6], [0, 3], [120, 6], [240, 3], [0, 3]]
export function legsToPts(legs, unit, ox, oy) {
  const pts = [[ox, oy]]
  let x = ox, y = oy
  legs.forEach(([h, n]) => {
    const r = (h * Math.PI) / 180
    x += Math.sin(r) * n * unit; y -= Math.cos(r) * n * unit
    pts.push([x, y])
  })
  return pts
}
export const SEARCH = { expanding: EXP, sector: SEC }
export function SearchPattern({ kind = 'expanding', animate = false, size = 220, showLegs = true }) {
  const legs = SEARCH[kind]
  const unit = kind === 'expanding' ? 22 : 26
  const pts = legsToPts(legs, unit, size / 2, size / 2)
  const d = 'M' + pts.map((p) => p.map((v) => v.toFixed(1)).join(',')).join(' L')
  let len = 0
  for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])
  return (
    <svg viewBox={`0 0 ${size} ${size}`} role="img" aria-label={`${kind} search pattern`}>
      <rect className="panel-bg" width={size} height={size} fill={S.sea} rx="10" />
      <text style={{ fontSize: 'calc(11px * var(--tk, 1) * var(--fit, 1))' }} x="10" y="18"  fontWeight="800" fill={S.navy}>N ▲</text>
      <path key={kind + animate} d={d} fill="none" stroke={S.navy} strokeWidth="2.5" strokeLinejoin="round" className={animate ? 'draw' : ''} style={animate ? { '--len': len, '--dur': '7s' } : {}} />
      {showLegs && pts.slice(1).map(([x, y], i) => (
        <g key={i}><circle cx={x} cy={y} r="3" fill={S.navy} />
          <text style={{ fontSize: 'calc(9px * var(--tk, 1) * var(--fit, 1))' }} x={x + 5} y={y - 4}  fill={S.slate500}>{String(legs[i][0]).padStart(3, '0')}°×{legs[i][1]}</text></g>
      ))}
      <g transform={`translate(${size / 2} ${size / 2})`}><circle r="7" fill={S.red} /><line x1="0" y1="0" x2="0" y2="-16" stroke={S.red} strokeWidth="2" /><path d="M0,-16 L10,-12 L0,-8 Z" fill={S.red} /></g>
      <text style={{ fontSize: 'calc(9px * var(--tk, 1) * var(--fit, 1))' }} x="10" y={size - 10}  fontWeight="700" fill={S.red}>● datum = danbuoy + GPS position · legs in × EDR</text>
    </svg>
  )
}

// ---------- Mooring lines ----------
export function MooringLines() {
  const f = (px) => ({ fontSize: `calc(${px}px * var(--tk, 1) * var(--fit, 1))` })
  return (
    <svg viewBox="0 48 320 132" role="img" aria-label="Moored alongside: a bow line and a stern line, a bow spring leading aft and a stern spring leading forward, with fenders between the hull and the pontoon">
      <rect x="0" y="128" width="320" height="52" fill="#D6CFC0" />
      <text style={f(11)} x="160" y="174" textAnchor="middle" fontWeight="700" fill={S.charcoal}>PONTOON</text>
      {[30, 116, 204, 290].map((x) => <rect key={x} x={x - 5} y="122" width="10" height="8" fill={S.charcoal} />)}
      <path d="M50,70 L230,70 Q285,72 300,94 Q285,116 230,118 L50,118 Q40,116 40,94 Q40,72 50,70 Z" fill="#fff" stroke={S.navy} strokeWidth="2.5" />
      {[120, 170, 220].map((x) => <ellipse key={x} cx={x} cy="122" rx="9" ry="4" fill={S.L2} />)}
      <g stroke={S.red} strokeWidth="2.5" fill="none" strokeLinecap="round">
        <path d="M282,104 L290,124" /><path d="M48,104 L30,124" />
        <path d="M270,110 L118,124" /><path d="M60,110 L202,124" />
      </g>
      <g style={f(10)} fontWeight="700" fill={S.red}>
        <text x="300" y="64" textAnchor="end">Bow line</text><text x="20" y="64">Stern line</text>
        <text x="14" y="150">Stern spring →</text><text x="306" y="150" textAnchor="end">← Bow spring</text>
        <text x="160" y="98" textAnchor="middle" fill={S.slate500}>BOW ▶</text>
      </g>
      <text style={f(10)} x="160" y="150" textAnchor="middle" fontWeight="700" fill={S.L2}>fenders</text>
    </svg>
  )
}

// ---------- OXO cleat ----------
export function Cleat({ step = 3 }) {
  return (
    <svg viewBox="0 0 300 110" role="img" aria-label="Cleat: full turn, figure of eight, full turn">
      {[0, 1, 2].map((i) => (
        <g key={i} transform={`translate(${i * 100} 0)`} opacity={i < step ? 1 : 0.25}>
          <path d="M20,55 Q20,40 35,42 L65,42 Q80,40 80,55 Q80,70 65,68 L35,68 Q20,70 20,55 Z" fill="#C9D1DB" stroke={S.charcoal} strokeWidth="2" />
          {i === 0 && <ellipse cx="50" cy="55" rx="34" ry="20" fill="none" stroke={S.L1} strokeWidth="5" />}
          {i === 1 && <path d="M16,40 C40,40 60,72 84,70 M16,70 C40,70 60,38 84,40" fill="none" stroke={S.L1} strokeWidth="5" />}
          {i === 2 && <><ellipse cx="50" cy="55" rx="34" ry="20" fill="none" stroke={S.L1} strokeWidth="5" /><path d="M16,40 C40,40 60,72 84,70" fill="none" stroke={S.L1} strokeWidth="5" opacity=".5" /></>}
          <text style={{ fontSize: 'calc(20px * var(--tk, 1) * var(--fit, 1))' }} x="50" y="102" textAnchor="middle"  fontWeight="900" fill={S.navy}>{['O', 'X', 'O'][i]}</text>
          <text style={{ fontSize: 'calc(10px * var(--tk, 1) * var(--fit, 1))' }} x="50" y="18" textAnchor="middle"  fill={S.charcoal}>{['Full turn', 'Figure of 8', 'Full turn'][i]}</text>
        </g>
      ))}
    </svg>
  )
}

// ---------- 24h watch clock ----------
// Typical rota: 6h on/off by day (08–14, 14–20), 4h on/off at night (20–24, 00–04, 04–08)
export const ROTA = [
  { from: 8, to: 14, w: 'A' }, { from: 14, to: 20, w: 'B' }, { from: 20, to: 24, w: 'A' }, { from: 0, to: 4, w: 'B' }, { from: 4, to: 8, w: 'A' },
]
export function watchAt(h, day = 1) {
  const r = ROTA.find((s) => (h >= s.from && h < s.to))
  // 5 watches per day → the pattern flips each day so nobody keeps the same graveyard shift
  const w = r ? r.w : 'A'
  return day % 2 === 1 ? w : w === 'A' ? 'B' : 'A'
}
export function WatchClock({ hour, day = 1, size = 260 }) {
  const c = size / 2, R = c - 14, r = R - 34
  const pt = (h, rad) => [c + rad * Math.sin((h / 24) * 2 * Math.PI), c - rad * Math.cos((h / 24) * 2 * Math.PI)]
  const seg = (a, b) => {
    const [x1, y1] = pt(a, R), [x2, y2] = pt(b, R), [x3, y3] = pt(b, r), [x4, y4] = pt(a, r)
    const large = b - a > 12 ? 1 : 0
    return `M${x1},${y1} A${R},${R} 0 ${large} 1 ${x2},${y2} L${x3},${y3} A${r},${r} 0 ${large} 0 ${x4},${y4} Z`
  }
  const col = (w) => (w === 'A' ? S.L2 : S.L1)
  return (
    <svg viewBox={`0 0 ${size} ${size}`} role="img" aria-label="24 hour watch rota">
      {ROTA.map((s, i) => {
        const w = day % 2 === 1 ? s.w : s.w === 'A' ? 'B' : 'A'
        const mid = pt((s.from + (s.to === 0 ? 24 : s.to)) / 2, (R + r) / 2)
        return <g key={i}><path d={seg(s.from, s.to)} fill={col(w)} opacity={hour == null || watchAt(hour, day) === w ? 1 : 0.35} stroke="#fff" strokeWidth="3" />
          <text style={{ fontSize: 'calc(15px * var(--tk, 1) * var(--fit, 1))' }} x={mid[0]} y={mid[1] + 5} textAnchor="middle"  fontWeight="900" fill="#fff">{w}</text></g>
      })}
      {[0, 4, 8, 12, 14, 16, 20].map((h) => { const [x, y] = pt(h, r - 14); return <text style={{ fontSize: 'calc(11px * var(--tk, 1) * var(--fit, 1))' }} key={h} x={x} y={y + 4} textAnchor="middle"  fontWeight="700" fill={S.charcoal}>{String(h).padStart(2, '0')}</text> })}
      <path d={`M${c - 40},${c - 6} A40,40 0 0 1 ${c + 40},${c - 6}`} fill="none" />
      <text style={{ fontSize: 'calc(11px * var(--tk, 1) * var(--fit, 1))' }} x={c} y={c - 8} textAnchor="middle"  fill={S.slate500}>night 4h · day 6h</text>
      {hour != null && (() => { const [x, y] = pt(hour, R + 2); return <><line x1={c} y1={c} x2={x} y2={y} stroke={S.navy} strokeWidth="3" /><circle cx={c} cy={c} r="5" fill={S.navy} /></> })()}
      {hour == null && <text style={{ fontSize: 'calc(11px * var(--tk, 1) * var(--fit, 1))' }} x={c} y={c + 12} textAnchor="middle"  fontWeight="700" fill={S.charcoal}>+ Mother Watch</text>}
    </svg>
  )
}

// ---------- Day shapes ----------
export function DayShape({ kind }) {
  return (
    <svg viewBox="0 0 60 80" role="img" aria-label={kind === 'cylinder' ? 'Cylinder day shape' : 'Hourglass day shape'}>
      <line x1="30" y1="0" x2="30" y2="80" stroke={S.slate500} strokeWidth="2" />
      {kind === 'cylinder' ? <rect x="18" y="16" width="24" height="44" fill={S.charcoal} /> : <path d="M14,14 L46,14 L30,40 L46,66 L14,66 L30,40 Z" fill={S.charcoal} />}
    </svg>
  )
}

// ---------- Right-of-way scenarios ----------
// windFrom = 0 (wind from top). Boats: heading in degrees (clockwise from up).
export const ROW = [
  { id: 'opp', level: 'L2', title: 'Opposite tacks', boats: [{ id: 'A', x: 90, y: 150, heading: 50 }, { id: 'B', x: 230, y: 150, heading: 310 }], giveWay: 'A', rule: 'COLREGS 12(a)(i)', why: 'A has the wind on her PORT side (port tack). Port keeps clear of starboard.' },
  { id: 'sameov', level: 'L2', title: 'Same tack, overlapped', boats: [{ id: 'A', x: 150, y: 105, heading: 300 }, { id: 'B', x: 170, y: 160, heading: 300 }], giveWay: 'A', rule: 'COLREGS 12(a)(ii)', why: 'Both on starboard tack and overlapped. A is to windward — windward keeps clear of leeward.' },
  { id: 'astern', level: 'L2', title: 'Same tack, one boat coming up from astern', boats: [{ id: 'A', x: 120, y: 110, heading: 300 }, { id: 'B', x: 215, y: 165, heading: 300 }], giveWay: 'B', rule: 'COLREGS 13', why: 'B is coming up from astern and catching A. An overtaking boat keeps clear, sail or power.' },
  { id: 'unsure', level: 'L2', title: 'Port tack, unsure about the boat to windward (night)', boats: [{ id: 'A', x: 170, y: 190, heading: 60 }, { id: 'B', x: 160, y: 70, heading: 120, unknown: true }], giveWay: 'A', rule: 'COLREGS 12(a)(iii)', why: 'A is on port tack and can’t tell which tack B (to windward) is on — A must keep clear.' },
  // Rules 3, 9(b), 13, 15 and 18(a), checked against the International Rules text in the US Coast Guard / NOAA
  // "Navigation Rules: International – Inland" (https://nauticalcharts.noaa.gov/publications/coast-pilot/docs/NavigationRulesStandardSize.pdf).
  { id: 'power', level: 'L2', title: 'A motor boat crossing a sailing yacht', boats: [{ id: 'A', x: 85, y: 150, heading: 80, power: true }, { id: 'B', x: 225, y: 165, heading: 300 }], giveWay: 'A', rule: 'COLREGS 18(a)(iv)', why: 'A is power-driven, B is under sail: power keeps clear of sail. Two exceptions follow: a sailing boat that is overtaking, and a big ship that can only use a narrow channel.', hint: 'Which boat has an engine pushing her, and which is under sail?' },
  { id: 'motor', level: 'L2', title: 'Sails down, both motoring: crossing', boats: [{ id: 'A', x: 85, y: 95, heading: 120, power: true }, { id: 'B', x: 230, y: 105, heading: 240, power: true }], giveWay: 'B', rule: 'COLREGS 3 & 15', why: 'With the engine running, a yacht is a power-driven vessel, even with a sail up (Rule 3). Crossing power-driven vessels: the one with the other on her own STARBOARD side keeps clear. B sees A on her starboard bow.', hint: 'With engines on, tacks don’t count. Look for the boat on each one’s starboard (right-hand) side.' },
  { id: 'overtake', level: 'L2', title: 'Your yacht, under sail, catching a motor boat', boats: [{ id: 'A', x: 125, y: 105, heading: 300, power: true }, { id: 'B', x: 225, y: 165, heading: 300 }], giveWay: 'B', rule: 'COLREGS 13', why: 'Overtaking beats everything else in the steering rules: the boat coming up from astern keeps clear, even a sailing boat catching a motor boat.', hint: 'Under sail usually wins over power. Is there a rule that comes first?' },
  { id: 'channel', level: 'L2', title: 'A big ship in a narrow channel', channel: true, boats: [{ id: 'A', x: 150, y: 150, heading: 0, ship: true }, { id: 'B', x: 255, y: 95, heading: 270 }], giveWay: 'B', rule: 'COLREGS 9(b)', why: 'A sailing vessel, or any boat under 20 m, must not impede a vessel that can navigate safely only within a narrow channel. Stay out of her way: cross well ahead or astern, never close under her bow.', hint: 'The ship can’t leave the channel. Which boat can?' },
]
// A motor boat seen from above: hull, wheelhouse and a short wake. heading as TopBoat.
function PowerBoat({ x, y, heading = 0, L = 56, ship, label, ring, onClick, color = S.navy }) {
  const B = L * (ship ? 0.2 : 0.36)
  const hull = `M0,${-L / 2} C${B / 2},${-L / 3} ${B / 2},${L / 4} ${B / 2},${L / 2} L${-B / 2},${L / 2} C${-B / 2},${L / 4} ${-B / 2},${-L / 3} 0,${-L / 2} Z`
  return (
    <g transform={`translate(${x} ${y})`} onClick={onClick} {...asButton(onClick, label ? `${ship ? 'Ship' : 'Motor boat'} ${label}` : 'Motor boat')} className={onClick ? 'hit' : ''}>
      {ring && <circle r={L * (ship ? 0.55 : 0.62)} fill="none" stroke={ring} strokeWidth="4" />}
      <g transform={`rotate(${heading})`}>
        <path d={`M${-B * 0.35},${L / 2 + 4} l-5,14 M${B * 0.35},${L / 2 + 4} l5,14`} stroke={color} strokeOpacity=".45" strokeWidth="2" strokeLinecap="round" />
        <path d={hull} fill={ship ? S.charcoal : '#fff'} stroke={color} strokeWidth={Math.max(1.5, L / 30)} />
        <rect x={-B * 0.32} y={ship ? L * 0.22 : -L * 0.05} width={B * 0.64} height={L * (ship ? 0.14 : 0.24)} rx="2" fill={ship ? '#fff' : color} />
      </g>
      {label && <text style={{ fontSize: `calc(${ship ? 14 : Math.max(11, L / 4.5)}px * var(--tk, 1) * var(--fit, 1))` }} x={ship ? L * 0.16 : 0} y={ship ? 4 : L * 0.62 + 12} textAnchor={ship ? 'start' : 'middle'} fontWeight="800" fill={color}>{label}</text>}
    </g>
  )
}
export function RowScenario({ sc, picked, onPick, reveal, size = 320 }) {
  return (
    <svg viewBox={`0 0 ${size} 240`} role="img" aria-label={sc.title}>
      <rect className="panel-bg" width={size} height="240" fill={S.sea} opacity=".45" rx="10" />
      {sc.channel && <g aria-hidden="true">
        <rect x="118" y="0" width="64" height="240" fill={S.sea} opacity=".7" />
        <path d="M118,0V240M182,0V240" stroke={S.slate500} strokeWidth="1.5" strokeDasharray="6 5" />
        <text style={{ fontSize: 'calc(10px * var(--tk, 1) * var(--fit, 1))' }} x="150" y="16" textAnchor="middle" fontWeight="700" fill={S.slate500}>narrow channel</text>
      </g>}
      <WindArrow x={40} y={46} len={46} />
      {sc.boats.some((b) => b.power) && <text style={{ fontSize: 'calc(10px * var(--tk, 1) * var(--fit, 1))' }} x={size - 10} y="16" textAnchor="end" fontWeight="700" fill={S.slate500}>▭ = engine on</text>}
      {sc.boats.map((b) => {
        const isGW = b.id === sc.giveWay
        const ring = picked === b.id ? (isGW ? S.ok : S.red) : reveal ? (isGW ? S.red : S.ok) : null
        return (
          <g key={b.id}>
            {b.unknown ? (
              <g transform={`translate(${b.x} ${b.y})`} onClick={() => onPick && onPick(b.id)} {...asButton(onPick && (() => onPick(b.id)), `Vessel ${b.id}`)} className={onPick ? 'hit' : ''}>
                {ring && <circle r="34" fill="none" stroke={ring} strokeWidth="4" />}
                <circle r="6" fill="#FDE047" stroke={S.charcoal} /><text style={{ fontSize: 'calc(12px * var(--tk, 1) * var(--fit, 1))' }} y="4" x="12"  fontWeight="800" fill={S.navy}>? light only</text>
                <text style={{ fontSize: 'calc(13px * var(--tk, 1) * var(--fit, 1))' }} x="0" y="50" textAnchor="middle"  fontWeight="800" fill={S.navy}>{b.id}</text>
              </g>
            ) : b.power || b.ship ? (
              <PowerBoat x={b.x} y={b.y} heading={b.heading} L={b.ship ? 130 : 56} ship={b.ship} label={b.id} ring={ring} onClick={onPick ? () => onPick(b.id) : undefined} />
            ) : (
              <TopBoat x={b.x} y={b.y} heading={b.heading} L={64} label={b.id} ring={ring} onClick={onPick ? () => onPick(b.id) : undefined} color={b.tacking ? S.L3 : S.navy} />
            )}
          </g>
        )
      })}
      {reveal && <text style={{ fontSize: 'calc(11px * var(--tk, 1) * var(--fit, 1))' }} x={size - 10} y="228" textAnchor="end"  fontWeight="700" fill={S.red}>Give-way: {sc.giveWay}</text>}
    </svg>
  )
}

// ---------- Blind spots overlay for DeckMap (sails to starboard → starboard is leeward) ----------
export function BlindSpots() {
  const boat = useBoat()
  const f = (n) => ({ fontSize: `calc(${n}px * var(--tk, 1) * var(--fit, 1))` })
  // Catamaran: the helm station sits to starboard behind the saloon, so the saloon roof as well as
  // the jib hides the far (leeward) bow; with the wind from starboard, spray comes from that side.
  if (boat === 'catamaran') return (
    <g>
      <path d="M233,575 L0,40 L150,40 L160,310 Z" fill={S.red} opacity=".22" />
      <text style={f(13)} x="26" y="250" textAnchor="middle" fontWeight="800" fill={S.red} transform="rotate(67 26 250)">LEEWARD BOW · saloon &amp; jib</text>
      <path d="M233,575 L360,200 L360,560 Z" fill={S.L2} opacity=".2" />
      <text style={f(12)} x="354" y="470" textAnchor="middle" fontWeight="800" fill={S.L2} transform="rotate(80 354 470)">WINDWARD · spray &amp; rain</text>
      <circle cx="233" cy="575" r="8" fill={S.navy} />
      <text style={f(11)} x="233" y="600" textAnchor="middle" fontWeight="700" fill={S.navy}>you (helm station)</text>
    </g>
  )
  return (
    <g>
      <path d="M110,620 L360,40 L360,330 Z" fill={S.red} opacity=".22" />
      <text style={f(13)} x="300" y="215" textAnchor="middle"  fontWeight="800" fill={S.red} transform="rotate(-62 300 215)">LEEWARD BOW · hidden by {boat === 'dinghy' ? 'the jib' : 'headsail'}</text>
      <path d="M110,620 L0,180 L0,560 Z" fill={S.L2} opacity=".2" />
      <text style={f(12)} x="40" y="420" textAnchor="middle"  fontWeight="800" fill={S.L2} transform="rotate(-80 40 420)">WINDWARD · spray &amp; rain</text>
      <circle cx="110" cy="620" r="8" fill={S.navy} />
      <text style={f(11)} x="110" y="645" textAnchor="middle"  fontWeight="700" fill={S.navy}>you ({boat === 'dinghy' ? 'windward side' : 'windward cockpit'})</text>
    </g>
  )
}
