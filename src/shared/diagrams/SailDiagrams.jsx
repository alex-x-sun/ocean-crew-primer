// Sail-related diagrams shared by app + print: points of sail, sail anatomy, tell tales, CE vs CLR, heel view.
import { colors as S } from '../tokens.js'
import { TopBoat, WindArrow } from './Boats.jsx'
import { asButton } from '../a11y.js'

// ---------- Points of sail compass ----------
const POS = [
  { a: 45, name: 'Close Hauled' }, { a: 68, name: 'Fine Reach' }, { a: 95, name: 'Beam Reach' },
  { a: 135, name: 'Broad Reach' }, { a: 180, name: 'Run' },
]
export function PointsOfSail({ compact = false, highlight }) {
  const cx = 210, cy = 220, R = 150
  const arc = (a1, a2, r) => {
    const p = (a) => [cx + r * Math.sin((a * Math.PI) / 180), cy - r * Math.cos((a * Math.PI) / 180)]
    const [x1, y1] = p(a1), [x2, y2] = p(a2)
    return `M${cx},${cy} L${x1},${y1} A${r},${r} 0 0 1 ${x2},${y2} Z`
  }
  const boats = []
  POS.forEach(({ a, name }) => {
    ;[a, -a].forEach((h, i) => {
      if (a === 180 && i === 1) return
      const rad = (h * Math.PI) / 180
      const x = cx + R * Math.sin(rad), y = cy - R * Math.cos(rad)
      boats.push(
        <g key={name + i}>
          <TopBoat x={x} y={y} heading={h} L={38} color={highlight === name ? S.L1 : S.navy} />
          {(i === 0 || !compact) && (
            <text style={{ fontSize: 'calc(12px * var(--tk, 1) * var(--fit, 1))' }} x={cx + (R + 46) * Math.sin(rad)} y={cy - (R + 40) * Math.cos(rad) + 4} textAnchor="middle"  fontWeight="700" fill={highlight === name ? S.L1 : S.charcoal}>{name}</text>
          )}
        </g>,
      )
    })
  })
  return (
    <svg viewBox="-30 -14 480 444" role="img" aria-label="Points of sail diagram">
      <path d={arc(-40, 40, R + 20)} fill={S.red} opacity=".12" />
      <text style={{ fontSize: 'calc(12px * var(--tk, 1) * var(--fit, 1))' }} x={cx} y={cy - 90} textAnchor="middle"  fontWeight="800" fill={S.red}>IN IRONS</text>
      <text style={{ fontSize: 'calc(10px * var(--tk, 1) * var(--fit, 1))' }} x={cx} y={cy - 76} textAnchor="middle"  fill={S.red}>no-go zone ≈ 40° each side</text>
      <circle cx={cx} cy={cy} r={R} fill="none" stroke={S.slate300} strokeDasharray="3 5" />
      <line x1={cx} y1={cy - R} x2={cx} y2={cy + R} stroke={S.slate300} />
      <text style={{ fontSize: 'calc(12px * var(--tk, 1) * var(--fit, 1))' }} x={cx - 70} y={cy + 8} textAnchor="middle"  fontWeight="800" fill={S.L2}>STARBOARD</text>
      <text style={{ fontSize: 'calc(12px * var(--tk, 1) * var(--fit, 1))' }} x={cx - 70} y={cy + 22} textAnchor="middle"  fontWeight="800" fill={S.L2}>TACK</text>
      <text style={{ fontSize: 'calc(12px * var(--tk, 1) * var(--fit, 1))' }} x={cx + 70} y={cy + 8} textAnchor="middle"  fontWeight="800" fill={S.L1}>PORT</text>
      <text style={{ fontSize: 'calc(12px * var(--tk, 1) * var(--fit, 1))' }} x={cx + 70} y={cy + 22} textAnchor="middle"  fontWeight="800" fill={S.L1}>TACK</text>
      <WindArrow x={cx} y={36} len={44} />
      {boats}
    </svg>
  )
}

// ---------- Sail anatomy ----------
export const SAIL_SLOTS = {
  Head: [118, 26], Tack: [92, 312], Clew: [272, 306],
  Luff: [70, 170], Leech: [218, 160], Foot: [180, 345],
}
export function SailAnatomy({ placed, onSlot, active, showLabels = true, feedback = {} }) {
  return (
    <svg viewBox="0 0 330 370" role="img" aria-label="Sail anatomy diagram">
      <line x1="100" y1="8" x2="100" y2="330" stroke={S.charcoal} strokeWidth="6" />
      <line x1="96" y1="318" x2="290" y2="318" stroke={S.charcoal} strokeWidth="7" strokeLinecap="round" />
      <path d="M104,22 Q190,140 270,312 L104,312 Z" fill="#E9EEF5" stroke={S.navy} strokeWidth="2.5" />
      {[90, 160, 230].map((y) => <line key={y} x1="104" x2={104 + ((y - 22) / 290) * 166 + 20} y1={y} y2={y + 6} stroke={S.slate300} />)}
      {Object.entries(SAIL_SLOTS).map(([k, [x, y]]) => {
        const label = placed ? placed[k] : showLabels ? k : null
        const fb = feedback[k]
        const isCorner = ['Head', 'Tack', 'Clew'].includes(k)
        return (
          <g key={k} className={onSlot ? 'hit' : ''} onClick={() => onSlot && onSlot(k)} {...asButton(onSlot && (() => onSlot(k)), `Sail slot ${k}`)}>
            {isCorner && <circle cx={k === 'Head' ? 104 : k === 'Tack' ? 104 : 270} cy={k === 'Head' ? 22 : 312} r="6" fill={S.L1} />}
            <rect x={x - 34} y={y - 12} width="68" height="24" rx="12" fill={label ? (fb === 'bad' ? S.red : fb === 'ok' ? S.ok : S.navy) : '#fff'} stroke={active === k ? S.L1 : S.slate300} strokeWidth={active === k ? 3 : 1.5} strokeDasharray={label ? '0' : '4 3'} />
            <text style={{ fontSize: 'calc(12px * var(--tk, 1) * var(--fit, 1))' }} x={x} y={y + 4.5} textAnchor="middle"  fontWeight="700" fill={label ? '#fff' : S.slate500}>{label || (onSlot ? '?' : '')}</text>
          </g>
        )
      })}
    </svg>
  )
}

// ---------- Headsail with tell tales (side view) ----------
// ww / lw: arrays [bottom, middle, top] of 'stream' | 'flutter'. twist: 0..1 (how far the upper leech falls away)
export function TellTaleSail({ ww = ['stream', 'stream', 'stream'], lw = ['stream', 'stream', 'stream'], twist = 0.5, car = 0.5, small }) {
  const head = [120, 24], tack = [56, 330], clew = [270, 318]
  const leechCtrl = [175 + twist * 70, 150 + twist * 10]
  const pts = [0.22, 0.5, 0.78].map((t) => [tack[0] + (head[0] - tack[0]) * t, tack[1] + (head[1] - tack[1]) * t])
  const tale = (x, y, state, kind, i) => {
    const color = kind === 'ww' ? S.L1 : S.L2
    const dash = kind === 'ww' ? '0' : '5 3'
    const dy = kind === 'ww' ? -5 : 5
    return (
      <g key={kind + i} transform={`translate(${x + 18} ${y + dy})`}>
        <g className={state === 'flutter' ? 'flutter' : ''}>
          <path d={state === 'flutter' ? 'M0,0 q8,-10 16,-4 t16,-8' : 'M0,0 L34,0'} fill="none" stroke={color} strokeWidth="3.5" strokeLinecap="round" strokeDasharray={dash} />
        </g>
      </g>
    )
  }
  const carX = 150 + car * 120
  return (
    <svg viewBox="0 0 330 380" role="img" aria-label="Headsail with tell tales">
      <line x1="40" y1="350" x2="300" y2="350" stroke={S.charcoal} strokeWidth="3" />
      <line x1={tack[0]} y1={tack[1]} x2={head[0]} y2={head[1] - 14} stroke={S.slate500} strokeWidth="2" />
      <path d={`M${tack[0]},${tack[1]} L${head[0]},${head[1]} Q${leechCtrl[0]},${leechCtrl[1]} ${clew[0]},${clew[1]} Q160,${330 + (1 - twist) * 6} ${tack[0]},${tack[1]} Z`} fill="#EEF3F8" stroke={S.navy} strokeWidth="2.5" />
      {/* sheet to car */}
      <line x1={clew[0]} y1={clew[1]} x2={carX} y2="350" stroke={S.charcoal} strokeWidth="2" />
      <rect x={carX - 9} y="344" width="18" height="10" rx="2" fill={S.L1} />
      {!small && <text style={{ fontSize: 'calc(11px * var(--tk, 1) * var(--fit, 1))' }} x="170" y="372" textAnchor="middle"  fill={S.slate500}>◄ car FORWARD · car AFT ►</text>}
      {pts.map(([x, y], i) => tale(x, y, ww[i], 'ww', i))}
      {pts.map(([x, y], i) => tale(x, y, lw[i], 'lw', i))}
      {!small && <g style={{ fontSize: 'calc(11px * var(--tk, 1) * var(--fit, 1))' }}  fontWeight="700">
        <line x1="200" y1="40" x2="226" y2="40" stroke={S.L1} strokeWidth="3.5" /><text x="232" y="44" fill={S.charcoal}>windward</text>
        <line x1="200" y1="58" x2="226" y2="58" stroke={S.L2} strokeWidth="3.5" strokeDasharray="5 3" /><text x="232" y="62" fill={S.charcoal}>leeward</text>
      </g>}
    </svg>
  )
}

// ---------- CE vs CLR balance (side profile, bow to the left) ----------
export function Balance({ mode = 'balanced' }) {
  const ceX = mode === 'weather' ? 232 : mode === 'lee' ? 150 : 196
  const clrX = 190
  const mainScale = mode === 'weather' ? 1.15 : mode === 'lee' ? 0.6 : 1
  const jibScale = mode === 'lee' ? 1.25 : mode === 'weather' ? 0.55 : 1
  const msg = mode === 'weather' ? 'WEATHER HELM — CE aft of CLR: bow wants to round UP into the wind' : mode === 'lee' ? 'LEE HELM — CE forward of CLR: bow wants to BEAR AWAY (dangerous: risk of gybe)' : 'Balanced — CE just aft of CLR: a little weather helm (ideal upwind)'
  return (
    <svg viewBox="0 0 400 352" role="img" aria-label="Centre of effort vs centre of lateral resistance">
      <rect x="0" y="232" width="400" height="60" fill={S.sea} />
      <path d="M40,222 L360,222 L340,252 L80,252 Z" fill="#fff" stroke={S.navy} strokeWidth="2.5" />
      <path d="M175,252 L205,252 L200,310 L182,310 Z" fill={S.navy} />
      <path d="M312,252 L322,252 L320,285 L314,285 Z" fill={S.navy} />
      <line x1="200" y1="222" x2="200" y2="20" stroke={S.charcoal} strokeWidth="4" />
      {/* main: from mast aft */}
      <path d={`M204,${222 - 196 * mainScale} L204,212 L${204 + 120 * mainScale},212 Z`} fill="#E9EEF5" stroke={S.navy} strokeWidth="2" />
      {/* headsail: forward of mast */}
      <path d={`M196,${222 - 190 * jibScale} L${196 - 120 * jibScale},218 L194,214 Z`} fill="#E9EEF5" stroke={S.navy} strokeWidth="2" />
      <g>
        <circle cx={ceX} cy="140" r="11" fill={S.L1} />
        <text style={{ fontSize: 'calc(10px * var(--tk, 1) * var(--fit, 1))' }} x={ceX} y="144" textAnchor="middle"  fontWeight="800" fill="#fff">CE</text>
        <line x1={ceX} y1="152" x2={ceX} y2="262" stroke={S.L1} strokeDasharray="4 3" strokeWidth="2" />
      </g>
      <circle cx={clrX} cy="270" r="11" fill={S.L3} />
      <text style={{ fontSize: 'calc(9px * var(--tk, 1) * var(--fit, 1))' }} x={clrX} y="274" textAnchor="middle"  fontWeight="800" fill="#fff">CLR</text>
      {msg.split(' — ').map((t, i) => <text style={{ fontSize: `calc(${i ? 11.5 : 13}px * var(--tk, 1) * var(--fit, 1))` }} key={i} x="200" y={i ? 344 : 326} textAnchor="middle"  fontWeight={i ? 600 : 800} fill={mode === 'lee' ? S.red : S.navy}>{t}</text>)}
      <text style={{ fontSize: 'calc(10px * var(--tk, 1) * var(--fit, 1))' }} x="30" y="214"  fill={S.slate500}>◄ BOW</text>
    </svg>
  )
}

// ---------- Heeled yacht, viewed from astern ----------
export function HeelView({ picked, onPick, windFrom = 'left' }) {
  const rot = windFrom === 'left' ? 18 : -18
  return (
    <svg viewBox="0 0 400 300" role="img" aria-label="Heeled yacht seen from astern">
      <rect x="0" y="190" width="400" height="110" fill={S.sea} />
      <WindArrow x={windFrom === 'left' ? 60 : 340} y={80} dir={windFrom === 'left' ? 90 : 270} len={60} label="" /><text style={{ fontSize: 'calc(12px * var(--tk, 1) * var(--fit, 1))' }} x={windFrom === 'left' ? 60 : 340} y="60" textAnchor="middle"  fontWeight="800" fill={S.navy}>WIND</text>
      <g transform={`rotate(${rot} 200 190)`}>
        <path d="M110,170 L290,170 Q285,215 200,232 Q115,215 110,170 Z" fill="#fff" stroke={S.navy} strokeWidth="3" />
        <path d="M195,232 L205,232 L203,292 L197,292 Z" fill={S.navy} />
        <line x1="200" y1="170" x2="200" y2="10" stroke={S.charcoal} strokeWidth="5" />
        <line x1="200" y1="40" x2="118" y2="168" stroke={S.slate500} strokeWidth="1.5" />
        <line x1="200" y1="40" x2="282" y2="168" stroke={S.slate500} strokeWidth="1.5" />
        {[['high', 128], ['low', 272]].map(([k, x]) => (
          <g key={k} className={onPick ? 'hit' : ''} onClick={() => onPick && onPick(k)} {...asButton(onPick && (() => onPick(k)), k === 'high' ? 'Side A, windward (high)' : 'Side B, leeward (low)')}>
            <circle cx={x} cy="150" r="17" fill={picked === k ? (k === 'high' ? S.ok : S.red) : '#fff'} stroke={S.navy} strokeWidth="2.5" />
            <text style={{ fontSize: 'calc(14px * var(--tk, 1) * var(--fit, 1))' }} x={x} y="155" textAnchor="middle"  fontWeight="800" fill={picked === k ? '#fff' : S.navy}>{k === 'high' ? 'A' : 'B'}</text>
          </g>
        ))}
      </g>
      <text style={{ fontSize: 'calc(12px * var(--tk, 1) * var(--fit, 1))' }} x={windFrom === 'left' ? 388 : 12} y="268" textAnchor={windFrom === 'left' ? 'end' : 'start'} fontWeight="700" fill={S.charcoal}>A = windward (high) side</text>
      <text style={{ fontSize: 'calc(12px * var(--tk, 1) * var(--fit, 1))' }} x={windFrom === 'left' ? 388 : 12} y="288" textAnchor={windFrom === 'left' ? 'end' : 'start'} fontWeight="700" fill={S.charcoal}>B = leeward (low) side</text>
    </svg>
  )
}
