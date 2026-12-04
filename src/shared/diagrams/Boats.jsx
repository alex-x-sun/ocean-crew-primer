// Small reusable boat/sail primitives shared across diagrams.
import { colors as S } from '../tokens.js'
import { asButton } from '../a11y.js'

export const norm = (a) => ((a % 360) + 360) % 360
// relative wind angle (0 = head to wind, 180 = dead downwind) and which side the wind is on
export function windInfo(heading, windFrom = 0) {
  const a = norm(windFrom - heading) // bearing of the wind source relative to the bow, clockwise
  const rel = Math.min(a, 360 - a)
  const windSide = a === 0 || a === 180 ? 'none' : a < 180 ? 'starboard' : 'port'
  return { rel, windSide }
}
export function pointOfSail(rel) {
  if (rel < 40) return 'In Irons (no-go zone)'
  if (rel < 55) return 'Close Hauled'
  if (rel < 80) return 'Fine (Close) Reach'
  if (rel < 105) return 'Beam Reach'
  if (rel < 160) return 'Broad Reach'
  return 'Run'
}

// Top-down boat. heading: degrees clockwise from up. windFrom: compass direction the wind blows FROM.
export function TopBoat({ x, y, heading = 0, windFrom = 0, L = 60, color = S.navy, hull = '#fff', sails = true, label, labelColor, onClick, ring, dim }) {
  const B = L * 0.32
  const { rel, windSide } = windInfo(heading, windFrom)
  const side = windSide === 'starboard' ? -1 : 1 // sails go to leeward
  const irons = rel < 40
  const theta = Math.max(6, Math.min(85, ((rel - 40) / 140) * 82 + 6)) * (Math.PI / 180)
  const mastY = -L * 0.08
  const boomL = L * 0.46
  const bx = side * Math.sin(theta) * boomL
  const by = mastY + Math.cos(theta) * boomL
  const jx = side * Math.sin(theta) * L * 0.32
  const jy = -L * 0.48 + Math.cos(theta) * L * 0.4
  const hullPath = `M0,${-L / 2} C${B / 2},${-L / 4} ${B / 2},${L / 4} ${B * 0.4},${L / 2} L${-B * 0.4},${L / 2} C${-B / 2},${L / 4} ${-B / 2},${-L / 4} 0,${-L / 2} Z`
  return (
    <g transform={`translate(${x} ${y})`} onClick={onClick} {...asButton(onClick, label ? `Boat ${label}` : 'Boat')} className={onClick ? 'hit' : ''} opacity={dim ? 0.35 : 1}>
      {ring && <circle r={L * 0.62} fill="none" stroke={ring} strokeWidth="4" />}
      <g transform={`rotate(${heading})`}>
        <path d={hullPath} fill={hull} stroke={color} strokeWidth={Math.max(1.5, L / 30)} />
        {sails && (irons ? (
          <path d={`M0,${mastY} q4,${L * 0.1} -3,${L * 0.2} t3,${L * 0.2}`} fill="none" stroke={color} strokeWidth={L / 25} />
        ) : (
          <>
            <path d={`M0,${-L * 0.47} Q${jx * 0.9 + side * L * 0.05},${(-L * 0.47 + jy) / 2} ${jx},${jy}`} fill="none" stroke={color} strokeWidth={L / 28} strokeLinecap="round" />
            <path d={`M0,${mastY} Q${bx / 2 + side * L * 0.07},${(mastY + by) / 2} ${bx},${by}`} fill="none" stroke={color} strokeWidth={L / 18} strokeLinecap="round" />
          </>
        ))}
        <circle cx="0" cy={mastY} r={L / 22} fill={color} />
      </g>
      {label && <text style={{ fontSize: `calc(${Math.max(11, L / 4.5)}px * var(--tk, 1) * var(--fit, 1))` }} x="0" y={L * 0.62 + 12} textAnchor="middle"  fontWeight="800" fill={labelColor || color}>{label}</text>}
    </g>
  )
}

export function WindArrow({ x, y, dir = 180, len = 50, color = S.navy, label = 'WIND' }) {
  // dir = direction the wind blows TOWARDS (degrees clockwise from up). Default: from north blowing south.
  return (
    <g transform={`translate(${x} ${y}) rotate(${dir - 180})`}>
      <line x1="0" y1={-len / 2} x2="0" y2={len / 2 - 8} stroke={color} strokeWidth="4" />
      <path d={`M-9,${len / 2 - 12} L0,${len / 2 + 4} L9,${len / 2 - 12} Z`} fill={color} />
      {label && <text style={{ fontSize: 'calc(11px * var(--tk, 1) * var(--fit, 1))' }} x="0" y={-len / 2 - 8} textAnchor="middle"  fontWeight="800" fill={color} transform={`rotate(${180 - dir} 0 ${-len / 2 - 12})`}>{label}</text>}
    </g>
  )
}
