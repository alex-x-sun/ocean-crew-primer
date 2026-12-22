// Chart symbols, drawn the way a chart draws them: thin ink, magenta for lights and cautions.
// One 24 × 24 box each. <Sym id="buoy" /> · SYMBOLS lists the ids with their legend names.
const I = '#0f2236', M = '#a3327a', B = '#2f6f93'
const S = { fill: 'none', stroke: I, strokeWidth: 1.4, strokeLinecap: 'round', strokeLinejoin: 'round' }
const DRAW = {
  pier: <g {...S}><path d="M4 9h16M7 9v9M12 9v9M17 9v9M4 18h16" /><path d="M4 6h16" strokeWidth="2.2" /></g>,
  light: <g><path d="M12 3l1.6 4.4L18 9l-4.4 1.6L12 15l-1.6-4.4L6 9l4.4-1.6z" fill={I} /><path d="M14.5 14.5c3 1 5 3 6 6.5-3.5 0-6-1.5-7.5-4z" fill={M} opacity=".85" /></g>,
  buoy: <g {...S}><path d="M8.5 17l2-9h3l2 9z" fill="#fbf8f1" /><path d="M5 17h14" /><circle cx="12" cy="5" r="1.6" fill={I} /><circle cx="12" cy="17" r="1" fill={I} /></g>,
  wreck: <g {...S}><path d="M4 16h16M7 16l2-8M12 16V6M17 16l-2-8M5 11h14" /></g>,
  race: <g {...S}><path d="M7 20V4" /><path d="M7 5h10l-3 3.5 3 3.500H7z" fill={M} stroke={M} /></g>,
  anchorage: <g {...S}><circle cx="12" cy="5.5" r="1.8" /><path d="M12 7.300V20M8 10.500h8M5 14c.5 3.5 3.2 6 7 6s6.5-2.5 7-6" /></g>,
  bottle: <g {...S}><path d="M10 3h4v4l2 3v10H8V10l2-3z" fill="#fbf8f1" /><path d="M8 13h8" /></g>,
  net: <g {...S} stroke={M}><path d="M4 8l16 0M4 16h16M6 5v14M12 5v14M18 5v14" strokeDasharray="2.5 2" /></g>,
  fog: <g {...S} stroke={B}><path d="M4 8h16M6 12h14M4 16h12" /></g>,
  squall: <g {...S}><path d="M5 19L17 7" /><path d="M17 7l-5 .5M17 7l-.5 5" /><path d="M9 21l-2.5-2.500M12 18l-2.5-2.5" /><path d="M4 6c2-2 4-2 6 0s4 2 6 0" stroke={B} /></g>,
  lane: <g {...S} stroke={M}><path d="M4 7h16M4 17h16" strokeDasharray="4 2.5" /><path d="M7 12h9M13.5 9.500L16 12l-2.5 2.5" /></g>,
  reef: <g {...S}><path d="M12 6v12M6 12h12" /><circle cx="7" cy="7" r=".8" fill={I} /><circle cx="17" cy="7" r=".8" fill={I} /><circle cx="7" cy="17" r=".8" fill={I} /><circle cx="17" cy="17" r=".8" fill={I} /><ellipse cx="12" cy="12" rx="9.5" ry="8" stroke={B} strokeDasharray="1.5 2.2" /></g>,
}
export const SYMBOLS = [['pier', 'Pier'], ['light', 'Light'], ['buoy', 'Buoy'], ['race', 'Race mark'], ['anchorage', 'Anchorage'], ['wreck', 'Wreck'], ['reef', 'Reef'], ['lane', 'Shipping lane'], ['net', 'Nets'], ['fog', 'Fog'], ['squall', 'Squall'], ['bottle', 'Find']]
export function Sym({ id, ...p }) { return <svg viewBox="0 0 24 24" aria-hidden="true" {...p}>{DRAW[id] || DRAW.buoy}</svg> }
