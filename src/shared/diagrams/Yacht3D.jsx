// 3D view of a 70 ft ocean yacht, drawn as SVG from simple 3D geometry (no WebGL library), so it stays
// light, works offline in the single file and on phones. Same props as the plan-view DeckMap
// (highlight, accent, onTap, tappable, targets, feedback, showDrings) so every tap drill keeps working.
// Drag (or use the buttons) to turn the boat; "Top" eases into the bird's-eye plan view.
import { useEffect, useId, useRef, useState } from 'react'
import { colors } from '../tokens.js'
import { DRINGS, deckParts, partMap } from './DeckMap.jsx'
import { useTextScale } from '../../textScale.js'
import { asButton } from '../a11y.js'
import { BRAND as B } from '../../brand.js'
import { bt, useBoat } from '../../boats.js'

const S = colors
const NAUT = import.meta.env.VITE_THEME === 'nautical'
const SH_TOP = 30 // framing: a little above the deck edge

// ---------- plan-view hull outline (same curve as DeckMap.HULL), sampled ----------
const cubic = (a, b, c, d, t) => a.map((_, i) => (1 - t) ** 3 * a[i] + 3 * (1 - t) ** 2 * t * b[i] + 3 * (1 - t) * t * t * c[i] + t ** 3 * d[i])
const quad = (a, b, c, t) => a.map((_, i) => (1 - t) ** 2 * a[i] + 2 * (1 - t) * t * b[i] + t * t * c[i])
const lerp = (a, b, t) => a.map((_, i) => a[i] + (b[i] - a[i]) * t)
const seg = (f, n, skipFirst = true) => Array.from({ length: n + 1 }, (_, i) => f(i / n)).slice(skipFirst ? 1 : 0)
const BASE_OUTLINE = [
  [180, 70],
  ...seg((t) => cubic([180, 70], [238, 130], [292, 270], [298, 470], t), 14),
  ...seg((t) => lerp([298, 470], [292, 700], t), 4),
  ...seg((t) => quad([292, 700], [288, 788], [272, 800], t), 4),
  [88, 800],
  ...seg((t) => quad([88, 800], [72, 788], [68, 700], t), 4).slice(0),
  ...seg((t) => lerp([68, 700], [62, 470], t), 4),
  ...seg((t) => cubic([62, 470], [68, 270], [122, 130], [180, 70], t), 14).slice(0, -1),
]

// Clip a plan polygon to an axis-aligned half-plane (Sutherland–Hodgman).
function clip(poly, axis, val, keepLess) {
  const inside = (p) => (keepLess ? p[axis] <= val : p[axis] >= val)
  const out = []
  poly.forEach((cur, i) => {
    const prev = poly[(i + poly.length - 1) % poly.length]
    const ci = inside(cur), pi = inside(prev)
    if (ci !== pi) { const t = (val - prev[axis]) / (cur[axis] - prev[axis]); out.push(lerp(prev, cur, t)) }
    if (ci) out.push(cur)
  })
  return out
}
function sailPoly(tack, head, clew, bulge, n = 10) {
  const mid = lerp(head, clew, 0.5)
  const ctrl = [mid[0] + bulge, mid[1], mid[2]]
  return [tack, head, ...seg((t) => quad(head, ctrl, clew, t), n)]
}
const centroid = (pts) => pts.reduce((a, p) => a.map((v, i) => v + p[i] / pts.length), [0, 0, 0])

// Every boat is drawn in the same plan space (bow at y 70, transom at y 800, centreline x 180), so the
// frame and the camera work alike; the proportions come from the profile: beam (sx, applied when
// projecting), stern taper, freeboard, mast height, and where the rig and the gear sit.
// The 730 units from bow to transom are the boat's length, so every height below is set from the real
// ratio to length (the sizes the lessons quote, checked against typical boats of each kind):
//   mast above deck / length: 70 ft yacht 95 ft mast; 40 ft cruiser ~55 ft; 22 ft keelboat ~30 ft;
//   14 ft dinghy ~20 ft; 40 ft catamaran ~60 ft above the saloon roof; 45 ft ketch ~58 ft (mizzen ~40 ft)
//   beam / length: 0.25 ocean yacht, 0.33 cruiser, 0.36 keelboat, 0.42 dinghy, 0.58 catamaran, 0.31 ketch
//   freeboard and draft: the usual figures for each size (e.g. 1.6 m and 3.4 m on the 70 footer).
// KEEL is the depth of the keel (or board) below the deck, RUD the rudder's.
const PROFILE = {
  // ocean yacht: plumb stem, near-vertical topsides and transom, navy hull; long and narrow
  ocean: { H: 940, FB: 50, SOLE: -14, sx: 0.78, taper: 0, foot: 0, KEEL: -142, RUD: -126, hull: '#2b3a5c', sheer: '#8ea0c0', boot: S.red },
  // cruiser: beamy, high-sided, cream hull with a navy cove stripe; mast stepped on the coachroof
  cruiser: { H: 1000, FB: 72, SOLE: -16, sx: 1.02, taper: 0, foot: 18, KEEL: -182, RUD: -168, hull: '#ece5d6', sheer: '#1f3b63', boot: '#1f3b63' },
  // small keelboat: low freeboard, narrower stern, white hull with a red stripe; mast on the cuddy roof
  keelboat: { H: 960, FB: 54, SOLE: -14, sx: 1.11, taper: 0.3, foot: 12, KEEL: -172, RUD: -158, hull: '#eef1f4', sheer: '#b3261e', boot: '#b3261e' },
  // dinghy: open boat, low sides, beamy for her length; white hull with a blue stripe; mast on the foredeck
  dinghy: { H: 1000, FB: 56, SOLE: -30, sx: 1.3, taper: 0.12, foot: 0, KEEL: -222, RUD: -184, hull: '#f4f6f8', sheer: '#2563a8', boot: '#2563a8' },
  // catamaran: two slim hulls joined by a bridgedeck; mast stepped on the saloon roof (foot), which gives
  // standing headroom inside, like the hardtop over the cockpit
  catamaran: { H: 1180, FB: 72, SOLE: -4, sx: 1.95, taper: 0, foot: 110, KEEL: -152, RUD: -150, hull: '#f1f3f5', sheer: '#5b6b80', boot: '#5b6b80', twin: true },
  // ketch: classic dark green hull with a gold cove stripe; mainmast on the coachroof, mizzen on the aft cabin
  ketch: { H: 900, FB: 66, SOLE: -16, sx: 0.96, taper: 0.12, foot: 18, KEEL: -166, RUD: -164, hull: '#1f4d3a', sheer: '#d4b66a', boot: '#d4b66a' },
}
// Catamaran: each hull is the monohull outline made slim, centred at x 100 and x 260.
const hullLoop = (cx) => BASE_OUTLINE.map(([x, y]) => [cx + (x - 180) * 0.24, 80 + (y - 70) * (720 / 730)])
const CAT_ENV = [[100, 80], [260, 80], [286, 300], [288, 790], [276, 800], [84, 800], [72, 790], [74, 300]]
const geoCache = {}
function geo(kind) {
  if (geoCache[kind]) return geoCache[kind]
  const pr = PROFILE[kind] || PROFILE.ocean
  const { H, foot } = pr
  const taperAt = (y) => (y > 560 ? 1 - pr.taper * ((y - 560) / 240) ** 1.4 : 1)
  const TWIN = !!pr.twin
  const OUTLINE = TWIN ? CAT_ENV : pr.taper ? BASE_OUTLINE.map(([x, y]) => [180 + (x - 180) * taperAt(y), y]) : BASE_OUTLINE
  // Modern hulls: near-plumb stem, near-vertical topsides and transom.
  const wl = (O, cx = 180) => O.map(([x, y]) => [cx + (x - cx) * (TWIN ? 0.86 : 0.9), 80 + (y - 70) * 0.98])
  // Hull loops (sides, deck edge, stripes): one for a monohull, two for the catamaran.
  const LOOPS = TWIN ? [100, 260].map((cx) => { const O = hullLoop(cx); return { O, W: wl(O, cx) } }) : null
  const WATERLINE = TWIN ? LOOPS.flatMap((l) => l.W) : wl(OUTLINE)
  const band = (y0, y1, O = OUTLINE) => clip(clip(O, 1, y0, false), 1, y1, true)
  const cockpitZone = { ocean: [[100, 520], [260, 520], [260, 740], [100, 740]], cruiser: [[104, 530], [256, 530], [256, 740], [104, 740]], keelboat: [[104, 450], [256, 450], [252, 772], [108, 772]],
    dinghy: [[96, 346], [264, 346], [264, 784], [96, 784]], catamaran: [[124, 560], [236, 560], [236, 790], [124, 790]], ketch: [[104, 478], [256, 478], [256, 616], [104, 616]] }[kind] || null
  const ZONES = {
    bow: TWIN ? LOOPS.map((l) => band(0, 150, l.O)) : band(0, 150), foredeck: TWIN ? null : band(150, kind === 'dinghy' ? 340 : 318),
    stern: TWIN ? LOOPS.map((l) => band(760, 900, l.O)) : band(760, 900),
    port: clip(OUTLINE, 0, 180, true), starboard: clip(OUTLINE, 0, 180, false),
    cockpit: cockpitZone,
  }

  // Rig geometry (plan x, plan y, height z). Sails are set to starboard, so the boat is on port tack.
  // The newer boats take their numbers from one table; the first three keep their own lines below.
  const NEW = kind === 'dinghy' ? {
    FL: [180, 84, 3], FT: [180, 331, H * 0.78], frac: true, B0: [182, 340, 64], B1: [198, 728, 64], spr: [[0.5, 40]], sweep: 0.5,
    CHAIN: [[90, 352, 0], [270, 352, 0]], CLEW: [224, 300, 12], CAR: [252, 400, 4], PRIM: [258, 470, 4],
    MH2: [204, 344, H * 0.95], MC: [238, 560, H * 0.48], BAT: [0.22, 0.44, 0.66, 0.86], REEF: [], HS: [[180, 90, 6], 0.86, 20],
  } : kind === 'catamaran' ? {
    FL: [180, 141, 4], FT: [180, 331, H * 0.86], frac: true, B0: [182, 340, 162], B1: [206, 690, 162], spr: [[0.4, 46], [0.72, 30]], sweep: 0.45,
    CHAIN: [[96, 362, 0], [264, 362, 0]], CLEW: [226, 352, 124], CAR: [230, 392, 112], PRIM: [242, 588, 28],
    MH2: [222, 350, H * 0.95], MC: [262, 560, H * 0.5], BAT: [0.14, 0.28, 0.42, 0.56, 0.7, 0.84], REEF: [70, 135], HS: [[180, 146, 8], 0.92, 40],
  } : kind === 'ketch' ? {
    FL: [180, 82, 12], FT: null, frac: false, B0: [182, 340, 86], B1: [212, 618, 86], spr: [[0.36, 50], [0.68, 32]], sweep: 0.15,
    CHAIN: [[92, 352, 0], [268, 352, 0]], CLEW: [258, 432, 18], CAR: [274, 466, 6], PRIM: [262, 512, 20],
    MH2: [190, 337, H * 0.95], MC: [226, 500, H * 0.5], BAT: [0.25, 0.5, 0.75], REEF: [70, 135], HS: [[180, 86, 16], 0.93, 54],
  } : null
  const MASTHEAD = [180, 330, H]
  const MAST_FOOT = [180, 330, foot]
  const FORESTAY_LOW = NEW ? NEW.FL : kind === 'ocean' ? [180, 82, 6] : kind === 'cruiser' ? [180, 82, 12] : [180, 84, 5]
  const FORESTAY_TOP = NEW ? NEW.FT || MASTHEAD : kind === 'keelboat' ? [180, 331, H * 0.8] : MASTHEAD // fractional rig: forestay meets the mast below the top
  const INNER_LOW = [180, 200, 4]
  const INNER_TOP = [180, 330, H * 0.72]
  const onStay = (lo, hi, t) => lerp(lo, hi, t)
  const BOOM0 = NEW ? NEW.B0 : kind === 'ocean' ? [182, 340, 64] : kind === 'cruiser' ? [182, 340, 86] : [182, 340, 42]
  const BOOM1 = NEW ? NEW.B1 : kind === 'ocean' ? [226, 640, 64] : kind === 'cruiser' ? [222, 652, 86] : [204, 668, 42]
  // Spreaders: three swept sets on the ocean yacht, two on the cruiser, one well swept on the keelboat.
  const sprSets = NEW ? NEW.spr : kind === 'ocean' ? [[0.25, 64], [0.5, 50], [0.73, 34]] : kind === 'cruiser' ? [[0.36, 52], [0.68, 34]] : [[0.5, 44]]
  const sweep = NEW ? NEW.sweep : kind === 'ocean' ? 0.36 : kind === 'cruiser' ? 0.2 : 0.5
  const SPR = sprSets.map(([f, s]) => [[180 - s, 330 + s * sweep, H * f], [180 + s, 330 + s * sweep, H * f]])
  const SPREAD = SPR[Math.min(1, SPR.length - 1)]
  const SHROUD_TOP = NEW ? (NEW.frac ? FORESTAY_TOP : MASTHEAD) : kind === 'keelboat' ? FORESTAY_TOP : MASTHEAD
  const CHAIN = NEW ? NEW.CHAIN : kind === 'keelboat' ? [[94, 362, 0], [266, 362, 0]] : [[92, 352, 0], [268, 352, 0]]
  const RUNNER_DECK = [[100, 730, 0], [260, 730, 0]]
  // Headsail sheet: clew → car → (turning block) → primary.
  const CLEW = NEW ? NEW.CLEW : kind === 'ocean' ? [248, 392, 84] : kind === 'cruiser' ? [262, 522, 20] : [234, 302, 22]
  const CAR = NEW ? NEW.CAR : kind === 'ocean' ? [272, 425, 6] : kind === 'cruiser' ? [274, 470, 6] : [258, 350, 5]
  const TURN = kind === 'ocean' ? [270, 560, 3] : null
  const PRIM = NEW ? NEW.PRIM : kind === 'ocean' ? [264, 585, 22] : kind === 'cruiser' ? [261, 592, 20] : [258, 520, 12]
  const SHEET = [CLEW, CAR, ...(TURN ? [TURN] : []), ...(PRIM ? [PRIM] : [])]
  const LAZY = [CLEW, ...SHEET.slice(1).map(([x, y, z], i) => (kind === 'ocean' ? [[88, 425, 6], [90, 560, 3], [96, 585, 22]][i] : TWIN && i === 1 ? [118, 588, 6] : [360 - x, y, z]))]
  const S_CLEW = [214, 380, 22], S_CAR = [216, 402, 3]

  // Mainsail: luff up the mast, roach to suit the boat (big and square-topped on the ocean yacht).
  const M_HEAD = [181, 331, H * 0.965]
  const M_HEAD2 = NEW ? NEW.MH2 : kind === 'ocean' ? [204, 345, H * 0.95] : kind === 'cruiser' ? [190, 337, H * 0.95] : [200, 342, H * 0.95]
  const M_CTRL = NEW ? NEW.MC : kind === 'ocean' ? [246, 560, H * 0.48] : kind === 'cruiser' ? [228, 520, H * 0.5] : [234, 540, H * 0.48]
  const M_LEECH = seg((t) => quad(M_HEAD2, M_CTRL, BOOM1, t), 12, false)
  const MAIN = [[181, 334, BOOM0[2] + 4], M_HEAD, ...M_LEECH]
  const leechAt = (z) => { for (let i = 1; i < M_LEECH.length; i++) { const a = M_LEECH[i - 1], b = M_LEECH[i]; if ((a[2] - z) * (b[2] - z) <= 0) return lerp(a, b, (z - a[2]) / (b[2] - a[2] || 1)) } return BOOM1 }
  const BATTENS = (NEW ? NEW.BAT : kind === 'cruiser' ? [0.25, 0.5, 0.75] : kind === 'keelboat' ? [0.22, 0.44, 0.66, 0.86] : [0.2, 0.36, 0.52, 0.68, 0.84]).map((f) => BOOM0[2] + (M_HEAD[2] - BOOM0[2]) * f)
  const REEFS = (NEW ? NEW.REEF : kind === 'keelboat' ? [64] : [70, 135]).map((d) => BOOM0[2] + d)
  const HEADSAIL = NEW ? sailPoly(NEW.HS[0], onStay(FORESTAY_LOW, FORESTAY_TOP, NEW.HS[1]), CLEW, NEW.HS[2]) : kind === 'ocean' ? sailPoly(FORESTAY_LOW, onStay(FORESTAY_LOW, MASTHEAD, 0.9), CLEW, 40)
    : kind === 'cruiser' ? sailPoly([180, 86, 16], onStay(FORESTAY_LOW, MASTHEAD, 0.93), CLEW, 64)
      : sailPoly([180, 88, 8], onStay(FORESTAY_LOW, FORESTAY_TOP, 0.94), CLEW, 24)
  const STAYSAIL = sailPoly(INNER_LOW, onStay(INNER_LOW, INNER_TOP, 0.86), S_CLEW, 18)
  const BACKSTAY_LOW = [180, 796, 2]
  // Ketch: the mizzen, a second, shorter mast in front of the rudder post, with its own boom and sail.
  const MZ = kind === 'ketch' ? (() => {
    const FOOT = [180, 660, 20], HEAD = [180, 660, H * 0.7], B0 = [182, 668, 72], B1 = [194, 812, 72]
    const H2 = [188, 668, H * 0.68], LEECH = seg((t) => quad(H2, [206, 740, H * 0.38], B1, t), 10, false)
    const SAIL = [[181, 664, B0[2] + 4], [181, 661, H * 0.68], ...LEECH]
    const SPR = [[[152, 666, H * 0.38], [208, 666, H * 0.38]]]
    return { FOOT, HEAD, B0, B1, SAIL, SPR, CHAIN: [[80, 664, 0], [280, 664, 0]], STAY: [180, 798, 2] }
  })() : null

  // 3D tap/label points for every part (default: on deck at its plan position)
  const HIT3 = {
    port: [70, 300, 4], starboard: [290, 300, 4], topsides: [300, 600, -16], bow: [180, 92, 2], stern: [180, 800, -10],
    pulpit: [206, 116, 28], pushpit: [135, 792, 26], guardwire: [283, 380, 28], stanchions: [77, 610, 16],
    mast: [180, 330, H * 0.17], boom: lerp(BOOM0, BOOM1, 0.8), spreaders: SPREAD[1],
    shrouds: lerp(CHAIN[0], SPR[0][0], 0.45), forestay: onStay(FORESTAY_LOW, FORESTAY_TOP, 0.22), innerforestay: onStay(INNER_LOW, INNER_TOP, 0.25),
    backstay: lerp(MASTHEAD, BACKSTAY_LOW, 0.62), runner: lerp(INNER_TOP, RUNNER_DECK[0], 0.6), bowsprit: [180, 40, 8],
    mainsail: centroid([MAIN[0], M_HEAD, BOOM1]).map((v, i) => (i === 0 ? v + 16 : v)), yankee: centroid([HEADSAIL[0], HEADSAIL[1], CLEW]).map((v, i) => (i === 0 ? v + 14 : v)),
    staysail: centroid([STAYSAIL[0], STAYSAIL[1], S_CLEW]).map((v, i) => (i === 0 ? v + 6 : v)),
    vang: lerp([180, 342, foot + 6], lerp(BOOM0, BOOM1, 0.22), 0.5), mainsheet: [227, 650, 26], lifebuoy: [225, 794, 24], danbuoy: [262, 776, 46],
    primary: PRIM, grinder: [180, 560, 14], halyardwinch: [150, 388, 12], liferaft: [180, 766, 10], epirb: [98, 768, 12],
    helm: [128, 748, 26], sheet: lerp(CAR, SHEET[2] || CLEW, 0.6), drings: [148, 470, 2], traveller: [140, 655, pr.SOLE + 3], companionway: [180, 521, 9],
    cars: CAR,
    ...(SHEET.length < 3 ? { sheet: lerp(CLEW, CAR, 0.5) } : {}),
    ...(kind === 'cruiser' ? {
      mainhatch: [180, 216, 5], halyardwinch: [162, 462, 22], helm: [180, 712, 36], sprayhood: [180, 496, 44], furler: [180, 82, 6],
      anchor: [180, 50, -6], swimplatform: [180, 818, -pr.FB + 14], liferaft: [126, 768, 10], mainsheet: [222, 655, 40],
      stern: [180, 800, -14], companionway: [180, 521, 9], epirb: [98, 732, 12], drings: [140, 486, 2],
    } : {}),
    ...(kind === 'keelboat' ? {
      companionway: [180, 431, 8], tiller: [180, 700, 14], outboard: [116, 816, 8], traveller: [140, 560, pr.SOLE + 3],
      mainsheet: [194, 560, 22], lifebuoy: [228, 760, 12], stern: [180, 800, -8],
    } : {}),
    ...(kind === 'dinghy' ? {
      mast: [180, 330, H * 0.17], cockpit: [180, 640, pr.SOLE], stern: [180, 800, -8], tiller: [180, 700, 8], tillerext: [154, 590, 10],
      rudder: [180, 816, -14], centreboard: [180, 428, 3], toestraps: [150, 640, pr.SOLE + 2], camcleat: [258, 470, 4], cars: [252, 400, 5],
      mainsheet: [186, 586, 12], foredeck: [180, 220, 2],
    } : {}),
    ...(kind === 'catamaran' ? {
      bow: [260, 96, 2], stern: [260, 800, -10], topsides: [290, 600, -16], pulpit: [262, 100, 20], pushpit: [282, 784, 22],
      guardwire: [285, 420, 24], stanchions: [75, 620, 14], companionway: [180, 557, 45], mast: [180, 330, pr.foot + H * 0.12],
      primary: [242, 588, 28], helm: [233, 572, 36], traveller: [180, 688, 125], mainsheet: [206, 690, 140], cars: [230, 392, 114],
      trampoline: [180, 220, 1], bridle: [180, 70, -18], hardtop: [150, 640, 123], davits: [180, 820, 24], furler: [180, 142, 8],
      anchor: [180, 128, 0], liferaft: [139, 772, pr.SOLE + 8], epirb: [244, 604, 10], lifebuoy: [88, 794, 24], danbuoy: [272, 780, 40],
      jackstays: [84, 520, 2], drings: [138, 600, 1], cockpit: [180, 690, pr.SOLE],
    } : {}),
    ...(kind === 'ketch' ? {
      mainhatch: [180, 216, 5], halyardwinch: [166, 352, pr.foot + 6], helm: [180, 604, 32], sprayhood: [180, 456, pr.foot + 26], furler: [180, 82, 6],
      anchor: [180, 50, -6], liferaft: [212, 720, 26], mainsheet: [212, 625, 40], stern: [180, 800, -14], companionway: [180, 478, 9],
      epirb: [98, 744, 12], drings: [140, 488, 2], traveller: [140, 632, 21], cockpit: [180, 540, pr.SOLE], mast: [180, 330, H * 0.17],
      mizzen: [180, 660, H * 0.25], mizzensail: centroid([MZ.SAIL[0], MZ.HEAD, MZ.B1]).map((v, i) => (i === 0 ? v + 10 : v)),
      mizzenboom: lerp(MZ.B0, MZ.B1, 0.7), backstay: lerp(MZ.HEAD, MZ.STAY, 0.5),
    } : {}),
  }
  return (geoCache[kind] = {
    ...pr, OUTLINE, WATERLINE, ZONES, MASTHEAD, MAST_FOOT, FORESTAY_LOW, FORESTAY_TOP, INNER_LOW, INNER_TOP, onStay, BOOM0, BOOM1,
    SPR, SHROUD_TOP, CHAIN, RUNNER_DECK, CLEW, CAR, TURN, PRIM, SHEET, LAZY, S_CLEW, S_CAR, M_HEAD, MAIN, leechAt, BATTENS, REEFS,
    HEADSAIL, STAYSAIL, BACKSTAY_LOW, HIT3, TWIN, LOOPS: LOOPS || [{ O: OUTLINE, W: WATERLINE }], MZ,
  })
}
// Parts big enough to read at normal size: everything else gets a magnifier when it is singled out.
const BIG = new Set(['bow', 'foredeck', 'cockpit', 'stern', 'port', 'starboard', 'topsides', 'mast', 'boom', 'shrouds', 'forestay',
  'innerforestay', 'backstay', 'runner', 'mainsail', 'yankee', 'staysail', 'jackstays', 'guardwire', 'stanchions', 'sprayhood', 'swimplatform', 'tiller',
  'trampoline', 'hardtop', 'mizzen', 'mizzensail', 'mizzenboom', 'centreboard', 'toestraps', 'davits'])

// ---------- camera ----------
function camera(yawDeg, pitchDeg, sx = 1) {
  const t = (yawDeg * Math.PI) / 180, f = (pitchDeg * Math.PI) / 180
  const c = Math.cos(t), s = Math.sin(t), cp = Math.cos(f), sp = Math.sin(f)
  const P = ([x, y, z]) => {
    const u = (x - 180) * sx, v = 470 - y
    const xr = u * c - v * s, yr = u * s + v * c
    return [xr, -z * cp - yr * sp, yr * cp - z * sp] // screen x, screen y, depth (bigger = farther)
  }
  return P
}
const pts = (P, list) => list.map((p) => P(p).slice(0, 2).map((v) => v.toFixed(1)).join(',')).join(' ')
const area = (sp) => sp.reduce((a, p, i) => { const q = sp[(i + 1) % sp.length]; return a + p[0] * q[1] - q[0] * p[1] }, 0)
const circleRaw = (cx, cy, z, r, n = 16) => Array.from({ length: n }, (_, i) => [cx + r * Math.cos((i / n) * 2 * Math.PI), cy + r * Math.sin((i / n) * 2 * Math.PI), z])
const vcircleRaw = (cx, cy, cz, r, n = 20) => Array.from({ length: n }, (_, i) => [cx + r * Math.cos((i / n) * 2 * Math.PI), cy, cz + r * Math.sin((i / n) * 2 * Math.PI)])

function shade(hex, k) {
  const n = parseInt(hex.slice(1), 16)
  const ch = [n >> 16, (n >> 8) & 255, n & 255].map((v) => Math.max(0, Math.min(255, Math.round(k >= 0 ? v + (255 - v) * k : v * (1 + k)))))
  return '#' + ch.map((v) => v.toString(16).padStart(2, '0')).join('')
}

function useAnimatedView(target) {
  const [view, setView] = useState(target)
  const cur = useRef(target)
  useEffect(() => {
    let raf
    const step = () => {
      const [y, p] = cur.current
      const dy = target[0] - y, dp = target[1] - p
      if (Math.abs(dy) < 0.3 && Math.abs(dp) < 0.3) { cur.current = target; setView(target); return }
      cur.current = [y + dy * 0.18, p + dp * 0.18]; setView(cur.current); raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [target[0], target[1]])
  return [view, (v) => { cur.current = v; setView(v) }]
}

export default function Yacht3D({
  highlight = [], accent = S.L1, onTap, tappable, targets, feedback = {}, showDrings = false, className = '',
  title, loupe, fit, initialView = [32, 30], boat: boatProp, preview = false,
}) {
  // Which boat to draw: the one passed in (picker previews), otherwise the learner's choice.
  const chosen = useBoat()
  const kind = boatProp || chosen
  const G = geo(kind)
  const { H, FB, SOLE, foot, OUTLINE, WATERLINE, ZONES, MASTHEAD, FORESTAY_LOW, FORESTAY_TOP, INNER_LOW, INNER_TOP, onStay, BOOM0, BOOM1,
    SPR, SHROUD_TOP, CHAIN, RUNNER_DECK, CLEW, CAR, TURN, PRIM, SHEET, LAZY, S_CLEW, S_CAR, M_HEAD, MAIN, leechAt, BATTENS, REEFS, HEADSAIL, STAYSAIL,
    BACKSTAY_LOW, HIT3, LOOPS, MZ } = G
  const OCEAN = kind === 'ocean', CRUISER = kind === 'cruiser', KEEL = kind === 'keelboat'
  const DINGHY = kind === 'dinghy', CAT = kind === 'catamaran', KETCH = kind === 'ketch', FURL = CRUISER || CAT || KETCH
  const PART = partMap(kind)
  const hit3 = (p) => HIT3[p.id] || [p.hit[0], p.hit[1], 4]
  if (!title) title = OCEAN ? `3D view of a ${B.boat} yacht` : `3D view of a ${bt('boat', kind)}`
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '')
  const [target, setTarget] = useState(initialView)
  const [view, setViewNow] = useAnimatedView(target)
  const [yaw, pitch] = view
  const drag = useRef(null)
  const boxRef = useRef(null)
  const [boxSize, setBoxSize] = useState(null)
  useEffect(() => {
    const el = boxRef.current
    if (!el) return
    const f = () => { const r = el.getBoundingClientRect(); if (r.width && r.height) setBoxSize([r.width, r.height]) }
    f()
    const ro = new ResizeObserver(f); ro.observe(el)
    return () => ro.disconnect()
  }, [])
  const moved = useRef(false)
  const svgRef = useRef(null)
  const [hov, setHov] = useState(null)
  const P = camera(yaw, pitch, G.sx)
  // Round things (winches, wheels, rings) stay round: their x radius undoes the beam scale.
  const circle3 = (cx, cy, z, r, n) => circleRaw(cx, cy, z, r, n).map(([x, y, zz]) => [cx + (x - cx) / G.sx, y, zz])
  const vcircle3 = (cx, cy, cz, r, n) => vcircleRaw(cx, cy, cz, r, n).map(([x, y, zz]) => [cx + (x - cx) / G.sx, y, zz])
  const hl = new Set([...highlight, ...(hov ? [hov] : []), ...Object.keys(feedback)])
  // Each tappable part's drawing is kept, so the hovered or answered part can be redrawn on top, enlarged and outlined.
  const parts = {}
  const pt = (id, el) => { if (el) (parts[id] ||= []).push(el); return el ? <g data-part={id}>{el}</g> : el }
  const on = (id) => hl.has(id)
  const col = (id, base) => (on(id) ? accent : base)
  const sw = (id, w) => (on(id) ? w + 2.5 : w)
  const tapList = targets || (tappable ? deckParts(kind).filter((p) => tappable === true || tappable.includes(p.id)) : [])

  // Fit the frame to the boat as seen right now (continuous while turning, so no jumps).
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9
  // fit="targets": frame the hull and the tap targets only, so a tap drill shows the deck much larger.
  // fit="deck": the whole hull and the lower rig; the mast runs out of the top of the frame (it is
  // drawn true to scale, so framing the masthead would leave the deck small).
  const DECK_FIT = fit === 'deck'
  const frame = fit === 'targets' && tapList.length ? tapList.map(hit3)
    : [DECK_FIT ? [180, 330, Math.min(H, 600)] : MASTHEAD, [180, 18, 9], ...(CRUISER ? [[180, 832, -FB + 12]] : [])]
  for (const p of [...OUTLINE.map(([x, y]) => [x, y, SH_TOP]), ...WATERLINE.map(([x, y]) => [x, y, -FB]), ...frame, [180, -14, 0], ...(KETCH ? [[196, 816, 72]] : CAT ? [[180, 846, 12]] : [])]) {
    const [sx, sy] = P(p); x0 = Math.min(x0, sx); x1 = Math.max(x1, sx); y0 = Math.min(y0, sy); y1 = Math.max(y1, sy)
  }
  const padX = fit === 'targets' ? 40 : 70, padY = fit === 'targets' ? 36 : 28
  const vb = [x0 - padX, y0 - padY, x1 - x0 + 2 * padX, y1 - y0 + 2 * padY]
  const tk = useTextScale()
  // Label size in real screen pixels: ~16px at the default text size, whatever size the boat is drawn at.
  const pxPerUnit = boxSize ? Math.min(boxSize[0] / vb[2], boxSize[1] / vb[3]) : 0.5
  const u = (14 * tk) / pxPerUnit

  const rect = (x0, y0, x1, y1, z) => [[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]]
  // Hull sides: quads between deck edge and waterline, back faces culled, far to near (each hull of a catamaran).
  const sides = []
  let stripe = '', sheer = ''
  for (const { O, W } of LOOPS) {
    const n = O.length
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n
      const q = [[...O[i], 0], [...O[j], 0], [...W[j], -FB], [...W[i], -FB]]
      const sp = q.map(P)
      if (area(sp) >= 0) continue
      const nx = O[j][1] - O[i][1], ny = -(O[j][0] - O[i][0]) // outward plan normal
      const len = Math.hypot(nx, ny) || 1
      const light = ((nx / len) * -0.55 + (ny / len) * -0.45) // light from port bow, fixed to the world
      sides.push({ sp, d: sp.reduce((a, p) => a + p[2], 0) / 4, k: light * 0.22 })
    }
    // Boot stripe and sheer line, only along hull faces that face the camera.
    const vis = new Set()
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; if (area([[...O[i], 0], [...O[j], 0], [...W[j], -FB], [...W[i], -FB]].map(P)) < 0) vis.add(i) }
    const runPath = (f) => { let s = ''; for (let i = 0; i < n; i++) if (vis.has(i)) { const j = (i + 1) % n, a = P(f(i)), b = P(f(j)); s += `M${a[0].toFixed(1)},${a[1].toFixed(1)}L${b[0].toFixed(1)},${b[1].toFixed(1)}` } return s }
    stripe += runPath((i) => lerp([...W[i], -FB], [...O[i], 0], 7 / FB))
    sheer += runPath((i) => lerp([...W[i], -FB], [...O[i], 0], 0.93))
  }
  // Catamaran: the bridgedeck slab between the hulls, painted in the same far-to-near order as the hull sides.
  if (CAT) {
    const bot = rect(126, 300, 234, 800, -FB + 46), top = rect(126, 300, 234, 800, 0)
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4, sp = [top[i], top[j], bot[j], bot[i]].map(P)
      if (area(sp) >= 0) continue
      sides.push({ sp, d: sp.reduce((a, p) => a + p[2], 0) / 4, k: i === 0 ? 0.1 : -0.1, fill: '#e4e1d8' })
    }
  }
  sides.sort((a, b) => b.d - a.d)

  const deck = OUTLINE.map(([x, y]) => [x, y, 0])
  const poly3 = (list, { key, ...props } = {}) => <polygon key={key} points={pts(P, list)} {...props} />
  const line3 = (a, b, { key, ...props } = {}) => { const [x1, y1] = P(a), [x2, y2] = P(b); return <line key={key} x1={x1} y1={y1} x2={x2} y2={y2} strokeLinecap="round" {...props} /> }
  const path3 = (list, { key, ...props } = {}) => <polyline key={key} points={pts(P, list)} fill="none" strokeLinejoin="round" strokeLinecap="round" {...props} />

  const fmt = (l) => l.map((p) => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' ')
  // Line width with a floor in real screen pixels, so thin wires don't vanish on a phone.
  const lw = (w, minPx = 0.9) => Math.max(w, minPx / pxPerUnit)

  // Vertical cylinder: bottom, side band, top.
  const cyl = (key, x, y, r, h, fill, z0 = 0, stroke = S.charcoal) => {
    const k = r < 6 ? 8 : r < 11 ? 10 : 14
    const b = circle3(x, y, z0, r, k).map(P), t = circle3(x, y, z0 + h, r, k).map(P)
    const bl = b.reduce((m, p) => (p[0] < m[0] ? p : m)), br = b.reduce((m, p) => (p[0] > m[0] ? p : m))
    const tl = t.reduce((m, p) => (p[0] < m[0] ? p : m)), tr = t.reduce((m, p) => (p[0] > m[0] ? p : m))
    return (
      <g key={key}>
        <polygon points={fmt(b)} fill={shade(fill, -0.35)} stroke={stroke} strokeWidth="1" />
        <polygon points={fmt([bl, br, tr, tl])} fill={shade(fill, -0.2)} />
        <polygon points={fmt(t)} fill={fill} stroke={stroke} strokeWidth="1" />
      </g>
    )
  }
  // Solid with a polygonal base and a top of the same vertex count (plan order as OUTLINE); back faces culled, top last.
  const prism = (key, bot, top, fill, stroke = S.charcoal) => {
    const out = []
    for (let i = 0; i < bot.length; i++) {
      const j = (i + 1) % bot.length
      const sp = [top[i], top[j], bot[j], bot[i]].map(P)
      if (area(sp) >= 0) continue
      const nx = bot[j][1] - bot[i][1], ny = -(bot[j][0] - bot[i][0]), l = Math.hypot(nx, ny) || 1
      out.push(<polygon key={i} points={fmt(sp)} fill={shade(fill, -0.16 + ((nx / l) * -0.5 + (ny / l) * -0.4) * 0.18)} stroke={stroke} strokeWidth="1" strokeLinejoin="round" />)
    }
    out.push(<polygon key="t" points={fmt(top.map(P))} fill={fill} stroke={stroke} strokeWidth="1" strokeLinejoin="round" />)
    return <g key={key}>{out}</g>
  }
  const box = (key, x0, y0, x1, y1, z0, z1, fill, stroke = S.charcoal) => prism(key, rect(x0, y0, x1, y1, z0), rect(x0, y0, x1, y1, z1), fill, stroke)
  // Winch: base flange, drum, self-tailer cap, plus a handle on the big ones.
  const winch = (key, x, y, r, fill, z0 = 0, handle = false) => (
    <g key={key}>
      {cyl(key + 'b', x, y, r * 1.12, r * 0.3, shade(fill, -0.15), z0)}
      {cyl(key + 'd', x, y, r * 0.86, r * 0.75, fill, z0 + r * 0.3)}
      <polygon points={fmt(circle3(x, y, z0 + r * 1.05, r * 0.55, 10).map(P))} fill={shade(fill, 0.3)} stroke={S.charcoal} strokeWidth="0.8" />
      {handle && line3([x, y, z0 + r * 1.4], [x - r * 1.4, y - r * 0.4, z0 + r * 1.4], { stroke: S.charcoal, strokeWidth: 2.2 })}
    </g>
  )
  // Recess (cockpit, snake pit): far inner walls and the floor, clipped to the opening so the near deck edge hides them.
  const well = (key, x0, y0, x1, y1, zf, fill, inset = 4) => {
    const rim = rect(x0, y0, x1, y1, 0), fl = rect(x0 + inset, y0 + inset, x1 - inset, y1 - inset, zf)
    const walls = []
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4, sp = [rim[i], rim[j], fl[j], fl[i]].map(P)
      if (area(sp) <= 0) continue
      walls.push(<polygon key={i} points={fmt(sp)} fill={shade('#e3dccd', -0.12 - i * 0.03)} stroke={S.slate300} strokeWidth="1" />)
    }
    return (
      <g key={key}>
        <defs><clipPath id={uid + key}><polygon points={fmt(rim.map(P))} /></clipPath></defs>
        <g clipPath={`url(#${uid + key})`}>{walls}<polygon points={fmt(fl.map(P))} fill={fill} stroke={S.slate300} strokeWidth="1" /></g>
        <polygon points={fmt(rim.map(P))} fill="none" stroke={S.slate500} strokeWidth="1.2" />
      </g>
    )
  }
  // Tapered spar (mast, boom) drawn in screen space: a lit half and a shaded half.
  const spar = (a, b, w0, w1, fill, extra = {}) => {
    const [ax, ay] = P(a), [bx, by] = P(b)
    const d = Math.hypot(bx - ax, by - ay) || 1, nx = -(by - ay) / d, ny = (bx - ax) / d
    const q = (s0, s1) => [[ax + nx * s0, ay + ny * s0], [bx + nx * s1, by + ny * s1]]
    const [a0, b0] = q(-w0 / 2, -w1 / 2), [a1, b1] = q(w0 / 2, w1 / 2), [am, bm] = q(0, 0)
    const f = (l) => l.map((p) => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' ')
    return (
      <g {...extra}>
        <polygon points={f([a0, b0, b1, a1])} fill={shade(fill, -0.08)} stroke={shade(fill, -0.45)} strokeWidth="0.8" strokeLinejoin="round" />
        <polygon points={f([a0, b0, bm, am])} fill={shade(fill, 0.28)} />
      </g>
    )
  }

  // Pointer: drag to rotate, tap still works.
  const down = (e) => { drag.current = [e.clientX, e.clientY, yaw, pitch]; moved.current = false }
  useEffect(() => {
    const mv = (e) => {
      if (!drag.current) return
      const [x0, y0, ya, pa] = drag.current
      const dx = e.clientX - x0, dy = e.clientY - y0
      if (Math.abs(dx) + Math.abs(dy) > 5) moved.current = true
      if (!moved.current) return
      const v = [ya - dx * 0.45, Math.max(8, Math.min(88, pa + dy * 0.3))]
      setViewNow(v); setTarget(v)
    }
    const up = () => { drag.current = null }
    window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up)
    return () => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up) }
  })
  // Which tappable part is under the pointer: a near hit point first, then the drawn shape itself, then a wider radius.
  const pick = (e) => {
    const svg = svgRef.current, m = svg && svg.getScreenCTM()
    if (!tapList.length || !m) return null
    const q = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse())
    const px = 1 / pxPerUnit
    let best = null, bd = Infinity
    for (const p of tapList) { const [x, y] = P(hit3(p)); const d = Math.hypot(x - q.x, y - q.y); if (d < bd) { bd = d; best = p.id } }
    if (bd < 16 * px) return best
    const id = document.elementFromPoint(e.clientX, e.clientY)?.closest?.('[data-part]')?.getAttribute('data-part')
    if (id && tapList.some((t) => t.id === id)) return id
    return bd < (e.pointerType === 'mouse' ? 26 : 34) * px ? best : null
  }
  const move = (e) => {
    if (drag.current && moved.current) { if (hov) setHov(null); return }
    if (e.pointerType === 'mouse') { const id = pick(e); if (id !== hov) setHov(id) }
  }
  const press = (e) => { down(e); if (e.pointerType !== 'mouse') setHov(pick(e)) }
  const release = (e) => { if (e.pointerType !== 'mouse') setTimeout(() => setHov(null), 350) }
  const click = (e) => { if (moved.current || !onTap) return; const id = pick(e); if (id) onTap(id) }


  const stanchions = [[128, 160], [104, 220], [88, 290], [79, 370], [76, 450], [77, 530], [79, 610], [81, 690], [86, 745]]
  const stL = stanchions, stR = stanchions.map(([x, y]) => [360 - x, y])
  const SH = 26 // stanchion height
  // PORT / STARBOARD: when the two words would sit on top of each other (side-on), show only the near one, below the hull.
  const LP = [180 - 150 / G.sx, 470, -8], LS = [180 + 150 / G.sx, 470, -8]
  const sideOn = Math.hypot(P(LP)[0] - P(LS)[0], P(LP)[1] - P(LS)[1]) < 230
  const nearPort = P(LP)[2] < P(LS)[2]
  const label = (p3, text, id) => { const [x, y] = P(p3); return <text x={x} y={y} textAnchor="middle"  fontWeight="800" fill={on(id) ? accent : S.slate500} style={{ fontSize: u, paintOrder: 'stroke' }} stroke="#faf3e9" strokeWidth={u * 0.28}>{text}</text> }
  const rail = S.slate500
  const sail = (id, poly, extra) => {
    const face = area(poly.map(P)) > 0
    return poly3(poly, { fill: on(id) ? accent : face ? '#fdfcf8' : '#e6e9ee', fillOpacity: on(id) ? 0.8 : 0.88, stroke: col(id, '#6b7a8c'), strokeWidth: sw(id, lw(1.5)), strokeLinejoin: 'round', ...extra })
  }
  const mastFoot = [180, 330, foot]
  // Rig groups, painted far to near so sails and wires overlap correctly from every side.
  const rig = [
    OCEAN && { at: centroid(STAYSAIL), el: <g key="stay">
      {pt('staysail', sail('staysail', STAYSAIL))}
      {pt('innerforestay', line3(INNER_LOW, INNER_TOP, { stroke: col('innerforestay', S.charcoal), strokeWidth: sw('innerforestay', lw(1.8, 1.1)) }))}
      {path3([S_CLEW, S_CAR, [250, 520, 4], [256, 652, 12]], { stroke: '#2563a8', strokeWidth: lw(1.2, 0.8), opacity: 0.8 })}
    </g> },
    { at: centroid(HEADSAIL), el: <g key="yank">
      {pt('yankee', sail('yankee', HEADSAIL))}
      {pt('forestay', line3(FORESTAY_LOW, FORESTAY_TOP, { stroke: col('forestay', S.charcoal), strokeWidth: sw('forestay', lw(1.8, 1.1)) }))}
      {/* hanks along the luff (a furling genoa has none: its luff runs in the foil) */}
      {!FURL && pt('forestay', <path d={seg((t) => onStay(FORESTAY_LOW, HEADSAIL[1], t), KEEL ? 6 : 9).slice(0, -1).map((p) => { const [x, y] = P(p); return `M${(x - 2.5).toFixed(1)},${y.toFixed(1)}h5` }).join('')} stroke={col('forestay', S.charcoal)} strokeWidth="2" />)}
      {/* furler: the genoa's UV strip along leech and foot */}
      {FURL && path3(HEADSAIL.slice(1), { stroke: on('yankee') ? accent : '#3d5a80', strokeWidth: lw(2.4, 1.2), opacity: 0.85 })}
      {pt('sheet', path3(SHEET, { stroke: col('sheet', '#c2410c'), strokeWidth: sw('sheet', lw(1.6, 1.1)) }))}
      {LAZY.length > 1 && path3(LAZY, { stroke: '#c2410c', strokeWidth: lw(1, 0.7), opacity: 0.45 })}
    </g> },
    { at: [180, 334, H * 0.45], el: <g key="mast">
      {pt('mast', spar(mastFoot, MASTHEAD, lw(DINGHY ? 6 : KEEL ? 7 : 9, 2.2), lw(DINGHY ? 3.5 : KEEL ? 4 : 5, 1.4), on('mast') ? accent : OCEAN ? '#22304f' : '#9aa5b1'))}
      {pt('spreaders', SPR.map((pair, k) => <g key={'sp' + k}>{pair.map((tip, s) => line3([180, 332, tip[2]], tip, { key: s, stroke: col('spreaders', S.charcoal), strokeWidth: sw('spreaders', lw(3, 1.4)) }))}</g>))}
      {pt('shrouds', [0, 1].map((s) => (
        <g key={'sh' + s}>
          {path3([CHAIN[s], ...SPR.map((p) => p[s]), SHROUD_TOP], { stroke: col('shrouds', S.slate500), strokeWidth: sw('shrouds', lw(1.5, 1)) })}
          <path d={[[CHAIN[s], SPR[0][s]], ...SPR.slice(0, -1).map((p, k) => [p[s], SPR[k + 1][s]])].map(([a, t]) => { const [x1, y1] = P(a), [x2, y2] = P([180, 333, t[2]]); return `M${x1.toFixed(1)},${y1.toFixed(1)}L${x2.toFixed(1)},${y2.toFixed(1)}` }).join('')} stroke={col('shrouds', S.slate500)} strokeWidth={sw('shrouds', lw(1.1, 0.8))} fill="none" />
        </g>
      )))}
    </g> },
    { at: centroid([MAIN[0], M_HEAD, BOOM1]), el: <g key="main">
      {pt('mainsail', sail('mainsail', MAIN))}
      {pt('mainsail', BATTENS.map((z, i) => { const l = leechAt(z), a = [181, 333, z]; return path3([lerp(l, a, 0), [...lerp(l, a, 0.5).slice(0, 2).map((v, k) => v + (k === 0 ? 7 : 0)), z], a], { key: 'bt' + i, stroke: col('mainsail', '#8b97a6'), strokeWidth: lw(1, 0.7) }) }))}
      {pt('mainsail', REEFS.map((z, i) => line3([182, 334, z], leechAt(z), { key: 'rf' + i, stroke: col('mainsail', '#8b97a6'), strokeWidth: lw(1.4, 1), strokeDasharray: '1 7' })))}
    </g> },
    { at: lerp(BOOM0, BOOM1, 0.5), el: <g key="boom">
      {pt('vang', line3([180, 342, foot + 6], lerp(BOOM0, BOOM1, 0.22), { stroke: col('vang', S.charcoal), strokeWidth: sw('vang', lw(3.5, 1.6)) }))}
      {pt('boom', spar(BOOM0, BOOM1, lw(KEEL || DINGHY ? 7 : 9, 2), lw(KEEL || DINGHY ? 5 : 6, 1.5), on('boom') ? accent : '#2a2f3a'))}
      {/* mainsheet: end-boom to the cockpit traveller; mid-boom on the keelboat */}
      {(() => {
        const at = KEEL ? lerp(BOOM0, BOOM1, 0.62) : DINGHY ? lerp(BOOM0, BOOM1, 0.62) : BOOM1
        const foot3 = KEEL ? [192, 560, SOLE + 6] : CRUISER ? [222, 655, SOLE + 8] : DINGHY ? [186, 580, SOLE + 2] : CAT ? [206, 688, 129] : KETCH ? [212, 632, 26] : [226, 655, SOLE + 8]
        return <>
          {pt('mainsheet', [-4, 0, 4].map((d) => <g key={'ms' + d}>{line3([at[0] + d * 0.4, at[1] - 8 + d, at[2] - 2], [foot3[0] + d * 0.5, foot3[1], foot3[2]], { stroke: col('mainsheet', S.charcoal), strokeWidth: sw('mainsheet', lw(1.1, 0.8)) })}</g>))}
          {pt('mainsheet', box('msb', at[0] - 4, at[1] + 3, at[0] + 4, at[1] + 13, at[2] - 7, at[2] - 2, col('mainsheet', '#4b5563'), 'none'))}
        </>
      })()}
    </g> },
    (OCEAN || CRUISER || KEEL) && { at: lerp(MASTHEAD, BACKSTAY_LOW, 0.5), el: <g key="bs">{pt('backstay', line3(MASTHEAD, BACKSTAY_LOW, { stroke: col('backstay', S.slate500), strokeWidth: sw('backstay', lw(2, 1.2)) }))}</g> },
    // Ketch: the triatic stay from masthead to mizzen head, the mizzen's backstay, and the mizzen itself.
    KETCH && { at: lerp(MASTHEAD, MZ.HEAD, 0.5), el: <g key="tri">{pt('backstay', line3(MASTHEAD, MZ.HEAD, { stroke: col('backstay', S.slate500), strokeWidth: sw('backstay', lw(1.8, 1.1)) }))}</g> },
    KETCH && { at: [180, 664, H * 0.3], el: <g key="mz">
      {pt('backstay', line3(MZ.HEAD, MZ.STAY, { stroke: col('backstay', S.slate500), strokeWidth: sw('backstay', lw(1.6, 1)) }))}
      {pt('mizzen', spar(MZ.FOOT, MZ.HEAD, lw(7, 2), lw(4, 1.3), on('mizzen') ? accent : '#9aa5b1'))}
      {MZ.SPR.map((pair, k) => <g key={'zs' + k}>{pair.map((tip, s2) => line3([180, 662, tip[2]], tip, { key: s2, stroke: S.charcoal, strokeWidth: lw(2.4, 1.2) }))}</g>)}
      {[0, 1].map((s2) => path3([MZ.CHAIN[s2], MZ.SPR[0][s2], MZ.HEAD], { key: 'zsh' + s2, stroke: col('mizzen', S.slate500), strokeWidth: lw(1.3, 0.9) }))}
    </g> },
    KETCH && { at: centroid([MZ.SAIL[0], MZ.HEAD, MZ.B1]), el: <g key="mzs">
      {pt('mizzensail', sail('mizzensail', MZ.SAIL))}
      {pt('mizzenboom', spar(MZ.B0, MZ.B1, lw(6, 1.8), lw(5, 1.4), on('mizzenboom') ? accent : '#2a2f3a'))}
      {line3(MZ.B1, [190, 790, 4], { stroke: S.charcoal, strokeWidth: lw(1, 0.7) })}
    </g> },
    // Windward (port) runner is on and tight; the leeward one is eased forward and slack.
    OCEAN && { at: lerp(INNER_TOP, RUNNER_DECK[0], 0.5), el: <g key="rp">{pt('runner', line3(INNER_TOP, RUNNER_DECK[0], { stroke: col('runner', '#475569'), strokeWidth: sw('runner', lw(1.6, 1.1)) }))}</g> },
    OCEAN && { at: [250, 500, H * 0.3], el: <g key="rs">{pt('runner', path3([...seg((t) => quad(INNER_TOP, [262, 470, H * 0.28], [264, 600, 26], t), 10, false), RUNNER_DECK[1]], { stroke: col('runner', '#475569'), strokeWidth: sw('runner', lw(1.3, 0.9)), opacity: on('runner') ? 1 : 0.75 }))}</g> },
  ].filter(Boolean).map((g) => ({ ...g, d: P(g.at)[2] })).sort((a, b) => b.d - a.d)

  const btn = 'soft rounded-lg px-2.5 py-1 text-[0.75rem] font-bold'
  return (
    <div className={'select-none ' + className}>
      <div className="y3d-box" ref={boxRef}>
      <svg ref={svgRef} viewBox={vb.map((v) => v.toFixed(1)).join(' ')} role="img" aria-label={title} onPointerDown={preview ? undefined : press} onPointerMove={move}
        onPointerUp={release} onPointerLeave={() => setHov(null)} onClick={click}
        style={preview ? { overflow: 'visible', pointerEvents: 'none' } : { touchAction: 'none', cursor: drag.current && moved.current ? 'grabbing' : hov ? 'pointer' : 'grab', overflow: DECK_FIT ? 'hidden' : 'visible' }} className="y3d w-full h-full block">
        <g id={uid + 'scene'}>
        {/* nautical theme: a chart compass rose lying on the water, centred where the boat turns */}
        {NAUT && (() => {
          const C = [180, 470], z = -FB, ink = '#0f2236'
          const at = (deg, r) => [C[0] + (r * Math.sin((deg * Math.PI) / 180)) / G.sx, C[1] - r * Math.cos((deg * Math.PI) / 180), z] // round on screen
          const ring = (r) => Array.from({ length: 72 }, (_, i) => at(i * 5, r))
          const tri = (deg, r, w, s) => { const a = P([C[0], C[1], z]), b = P(at(deg + s * 90, w)), c = P(at(deg, r)); return `M${a[0].toFixed(1)},${a[1].toFixed(1)}L${b[0].toFixed(1)},${b[1].toFixed(1)}L${c[0].toFixed(1)},${c[1].toFixed(1)}Z` }
          const ticks = Array.from({ length: 72 }, (_, i) => { const a = P(at(i * 5, 312)), b = P(at(i * 5, i % 18 === 0 ? 330 : i % 2 === 0 ? 324 : 318)); return `M${a[0].toFixed(1)},${a[1].toFixed(1)}L${b[0].toFixed(1)},${b[1].toFixed(1)}` }).join('')
          return (
            <g opacity=".85" pointerEvents="none">
              {poly3(ring(330), { fill: 'none', stroke: ink, strokeWidth: 1.4, opacity: 0.55 })}
              {poly3(ring(312), { fill: 'none', stroke: ink, strokeWidth: 0.8, opacity: 0.45 })}
              {poly3(ring(215), { fill: 'none', stroke: ink, strokeWidth: 0.8, opacity: 0.35 })}
              <path d={ticks} stroke={ink} strokeWidth="0.9" opacity="0.5" />
              <path d={[0, 90, 180, 270].map((d) => tri(d, 300, 22, -1)).join('')} fill={ink} opacity="0.32" />
              <path d={[0, 90, 180, 270].map((d) => tri(d, 300, 22, 1)).join('')} fill="none" stroke={ink} strokeWidth="0.8" opacity="0.4" />
              <path d={[45, 135, 225, 315].map((d) => tri(d, 230, 16, -1)).join('')} fill={ink} opacity="0.22" />
              <path d={[45, 135, 225, 315].map((d) => tri(d, 230, 16, 1)).join('')} fill="none" stroke={ink} strokeWidth="0.7" opacity="0.35" />
              {(() => { const [x, y] = P(at(0, 352)); return <text style={{ fontSize: 'calc(20px * var(--tk, 1) * var(--fit, 1))' }} x={x} y={y + 6} textAnchor="middle"  fontWeight="700" fontFamily="'Source Serif 4', Georgia, serif" fill={ink} opacity=".6">N</text> })()}
            </g>
          )
        })()}
        {/* underwater: fin keel with bulb and rudder(s), seen through the water */}
        <g opacity=".55" pointerEvents="none">
          {OCEAN && [132, 228].map((x) => poly3([[x, 738, -FB], [x, 772, -FB], [x, 766, G.RUD], [x, 746, G.RUD]], { key: 'rd' + x, fill: '#5d7396', stroke: '#41557a', strokeWidth: 1 }))}
          {CRUISER && poly3([[180, 728, -FB], [180, 768, -FB], [180, 762, G.RUD], [180, 738, G.RUD]], { fill: '#5d7396', stroke: '#41557a', strokeWidth: 1 })}
          {KEEL && poly3([[180, 800, -FB], [180, 822, -FB + 4], [180, 818, G.RUD], [180, 800, G.RUD + 4]], { fill: '#5d7396', stroke: '#41557a', strokeWidth: 1 })}
          {DINGHY && <>
            {poly3([[180, 392, -FB], [180, 456, -FB], [180, 474, G.KEEL + 4], [180, 436, G.KEEL]], { fill: '#5d7396', stroke: '#41557a', strokeWidth: 1 })}
            {poly3([[180, 804, -FB], [180, 826, -FB + 2], [180, 824, G.RUD], [180, 806, G.RUD + 4]], { fill: '#5d7396', stroke: '#41557a', strokeWidth: 1 })}
          </>}
          {CAT && [100, 260].map((x) => <g key={'ck' + x}>
            {poly3([[x, 380, -FB], [x, 540, -FB], [x, 520, G.KEEL], [x, 410, G.KEEL]], { fill: '#5d7396', stroke: '#41557a', strokeWidth: 1 })}
            {poly3([[x, 736, -FB], [x, 770, -FB], [x, 764, G.RUD], [x, 744, G.RUD]], { fill: '#5d7396', stroke: '#41557a', strokeWidth: 1 })}
          </g>)}
          {KETCH && <>
            {poly3([[180, 240, -FB], [180, 722, -FB], [180, 712, G.KEEL - 6], [180, 360, G.KEEL]], { fill: '#5d7396', stroke: '#41557a', strokeWidth: 1 })}
            {poly3([[180, 724, -FB], [180, 774, -FB + 4], [180, 766, G.RUD + 2], [180, 716, G.KEEL - 6]], { fill: '#4a6087', stroke: '#3a4d70', strokeWidth: 1 })}
          </>}
          {(OCEAN || CRUISER || KEEL) && (() => {
            const [y0, y1, d, bl, br, yA, yB] = OCEAN ? [392, 470, G.KEEL, 66, 11, 456, 426] : CRUISER ? [400, 480, G.KEEL, 50, 10, 466, 436] : [410, 478, G.KEEL, 40, 8, 466, 440]
            const yc = (y0 + y1) / 2 + (OCEAN ? 9 : 4), zb = d - (OCEAN ? 8 : 6)
            return <>
              {poly3([[180, y0, -FB], [180, y1, -FB], [180, yA, d], [180, yB, d]], { fill: '#5d7396', stroke: '#41557a', strokeWidth: 1 })}
              {poly3(Array.from({ length: 20 }, (_, i) => { const a = (i / 20) * 2 * Math.PI; return [180, yc + bl * Math.cos(a), zb + br * Math.sin(a)] }), { fill: '#4a6087', stroke: '#3a4d70', strokeWidth: 1 })}
              {poly3(Array.from({ length: 20 }, (_, i) => { const a = (i / 20) * 2 * Math.PI; return [180 + br * Math.sin(a), yc + bl * Math.cos(a), zb] }), { fill: '#4a6087', opacity: 0.7 })}
            </>
          })()}
        </g>
        {/* water */}
        {poly3(Array.from({ length: 48 }, (_, i) => [180 + 190 * Math.cos((i / 48) * 2 * Math.PI), 450 + 440 * Math.sin((i / 48) * 2 * Math.PI), -FB]), { fill: S.sea, opacity: NAUT ? 0.55 : 0.8, stroke: '#b9cfdc', strokeWidth: 1.5 })}
        {LOOPS.map((l, k) => poly3(l.W.map(([x, y]) => [x + 6, y + 10, -FB]), { key: 'sh' + k, fill: '#b9cfdc', opacity: 0.6 }))}

        {/* hull sides */}
        {pt('topsides', sides.map((f, i) => <polygon key={i} points={f.sp.map((p) => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' ')}
          fill={on('topsides') && !f.fill ? shade(accent, f.k) : shade(f.fill || G.hull, f.k)} stroke={on('topsides') && !f.fill ? shade(accent, f.k) : shade(f.fill || G.hull, f.k)} strokeWidth="0.8" />))}
        {/* boot stripe just above the waterline, on the visible hull faces only */}
        <path d={stripe} stroke={G.boot} strokeWidth={lw(3, 1.4)} opacity=".9" fill="none" strokeLinecap="round" />
        {/* sheer highlight */}
        <path d={sheer} stroke={G.sheer} strokeWidth={lw(OCEAN ? 1 : 3, OCEAN ? 0.6 : 1.2)} fill="none" />

        {/* deck */}
        {G.TWIN ? LOOPS.map((l, k) => poly3(l.O.map(([x, y]) => [x, y, 0]), { key: 'dk' + k, fill: S.deck, stroke: S.charcoal, strokeWidth: 2 })) : poly3(deck, { fill: S.deck, stroke: S.charcoal, strokeWidth: 2 })}
        {CAT && poly3(rect(126, 300, 234, 800, 0), { fill: S.deck, stroke: S.charcoal, strokeWidth: 1.2 })}
        {Object.entries(ZONES).map(([id, z]) => {
          if (!z) return null
          const op = id === 'port' || id === 'starboard' ? 0.25 : 0.38
          const el = Array.isArray(z[0][0]) ? <g key={id}>{z.map((q, k) => poly3(q.map(([x, y]) => [x, y, 0.5]), { key: k, fill: accent, opacity: op }))}</g> : poly3(z.map(([x, y]) => [x, y, 0.5]), { key: id, fill: accent, opacity: op })
          parts[id] = [el]; return on(id) && el
        })}
        {OCEAN && <>
        {/* cockpit well (sole below deck) with coamings; snake pit; doghouse with the companionway in its aft face */}
        {pt('cockpit', well('ckw', 104, 520, 256, 730, SOLE, on('cockpit') ? shade(accent, 0.45) : '#ddd4c2'))}
        {pt('cockpit', [96, 256].map((x) => box('coam' + x, x, 520, x + 8, 722, 0, 6, on('cockpit') ? shade(accent, 0.3) : '#efe8dc')))}
        {pt('snakepit', well('spw', 138, 400, 222, 452, -8, on('snakepit') ? shade(accent, 0.4) : '#ddd4c2', 3))}
        {pt('snakepit', poly3(rect(138, 372, 222, 400, 0.4), { fill: on('snakepit') ? shade(accent, 0.4) : '#e3dccd', stroke: S.slate300 }))}
        {pt('mainhatch', box('hatch', 160, 252, 200, 284, 0, 5, col('mainhatch', '#cfd6de')))}
        {prism('dog', rect(152, 456, 208, 520, 0), rect(157, 472, 203, 518, 16), '#ece6da')}
        {pt('companionway', area([[168, 520.5, 1], [192, 520.5, 1], [192, 520.5, 14], [168, 520.5, 14]].map(P)) < 0 && poly3([[168, 520.5, 1], [192, 520.5, 1], [192, 520.5, 14], [168, 520.5, 14]], { fill: on('companionway') ? accent : '#2a2f3a', stroke: S.charcoal, strokeWidth: 1 }))}
        {pt('companionway', box('comp', 166, 488, 194, 519, 16, 18.5, col('companionway', '#cfd6de')))}
        {/* sprayhood over the companionway */}
        {poly3([[156, 470, 16], [204, 470, 16], [200, 492, 30], [160, 492, 30]], { fill: '#5b6b80', fillOpacity: 0.55, stroke: '#475569', strokeWidth: 1 })}

        {/* jackstays: flat webbing, bow to stern, with end fittings */}
        {pt('jackstays', [[[98, 724, 1], [92, 450, 1], [96, 330, 1], [126, 176, 1]], [[262, 724, 1], [268, 450, 1], [264, 330, 1], [234, 176, 1]]].map((l, k) => <g key={'js' + k}>
          {path3(l, { stroke: col('jackstays', '#d97706'), strokeWidth: sw('jackstays', lw(3, 1.6)), opacity: on('jackstays') ? 1 : 0.8 })}
          {[l[0], l[l.length - 1]].map((p, i) => poly3(circle3(p[0], p[1], 1.5, 4, 8), { key: i, fill: 'none', stroke: S.charcoal, strokeWidth: 1.5 }))}
        </g>))}
        {pt('drings', showDrings && DRINGS.map(([x, y], i) => <g key={i}>{poly3(circle3(x, y, 1, 7, 12), { fill: 'none', stroke: '#B45309', strokeWidth: 2.5 })}</g>))}
        {/* headsail tracks + cars; staysail tracks inboard */}
        {[[88, 92], [272, 268]].map(([a, b], k) => line3([a, 385, 1], [b, 500, 1], { key: 'tr' + k, stroke: S.slate500, strokeWidth: lw(3, 1.3) }))}
        {pt('cars', [[87, 425], [272, 425]].map(([x, y], k) => <g key={'car' + k}>{box('car' + k, x - 5, y - 8, x + 5, y + 8, 0, 6, col('cars', '#334155'), S.charcoal)}{cyl('cs' + k, x, y, 3, 3, col('cars', '#9aa5b1'), 6)}</g>))}
        {[[144, 216], [216, 144]].map(([x], k) => line3([x, 382, 1], [x, 420, 1], { key: 'st' + k, stroke: S.slate500, strokeWidth: lw(2, 1) }))}
        {box('scar', 212, 396, 220, 408, 0, 4, '#334155')}
        {/* chainplates, toe-rail blocks, turning blocks */}
        {CHAIN.map(([x, y], k) => box('cp' + k, x - 3, y - 5, x + 3, y + 5, 0, 4, '#64748b'))}
        {[[TURN[0], TURN[1]], [90, 560]].map(([x, y], k) => cyl('tb' + k, x, y, 3.5, 4, '#475569', 0))}
        {pt('traveller', box('trk', 110, 651, 250, 659, SOLE, SOLE + 2, col('traveller', '#475569'), 'none'))}
        {pt('traveller', box('tcar', 219, 648, 233, 662, SOLE + 2, SOLE + 7, col('traveller', S.charcoal), 'none'))}

        {/* mast foot: collar and organisers; halyards fan aft through the clutches to the halyard winches */}
        {cyl('mcol', 180, 332, 8, 3, '#475569', 0)}
        {[0, 1, 2].map((i) => [-1, 1].map((s) => path3([[180 + s * 5, 342, 3], [180 + s * (14 + i * 4), 352, 3], [180 + s * (22 + i * 8), 366, 4], [180 + s * 30, 388, 10]], { key: 'hy' + i + s, stroke: ['#dc2626', '#2563eb', '#ca8a04'][i], strokeWidth: lw(1.1, 0.7), opacity: 0.85 })))}
        {pt('halyardwinch', [[138, 162], [198, 222]].map(([a, b], k) => <g key={'cb' + k}>
          {box('cl' + k, a, 360, b, 372, 0, 5, col('halyardwinch', '#3f4654'), S.charcoal)}
          <path d={[0, 1, 2].map((i) => { const x = a + 4 + i * 8, [x1, y1] = P([x, 368, 5]), [x2, y2] = P([x, 377, 9]); return `M${x1.toFixed(1)},${y1.toFixed(1)}L${x2.toFixed(1)},${y2.toFixed(1)}` }).join('')} stroke={col('halyardwinch', '#dc2626')} strokeWidth="2.2" strokeLinecap="round" />
        </g>))}
        {pt('halyardwinch', [150, 210].map((x) => winch('hw' + x, x, 388, 9, col('halyardwinch', '#a3adb8'))))}

        {/* winches: primaries on the coamings, secondaries and runner winches aft of them */}
        {pt('primary', [96, 264].map((x) => winch('pw' + x, x, 585, 13, col('primary', '#a3adb8'), 6, true)))}
        {[[100, 650, 10], [260, 650, 10], [100, 706, 8], [260, 706, 8]].map(([x, y, r]) => winch('sw' + x + y, x, y, r, '#a3adb8', 6))}
        {/* runner tails to the runner winches */}
        {path3([RUNNER_DECK[0], [100, 706, 12]], { stroke: '#475569', strokeWidth: lw(1, 0.7) })}
        {pt('grinder', [560, 612].map((y) => <g key={'g' + y}>
          {cyl('gr' + y, 180, y, 6, 32, col('grinder', '#9aa5b1'), SOLE)}
          {line3([166, y, SOLE + 30], [194, y, SOLE + 30], { stroke: S.charcoal, strokeWidth: 3 })}
          {line3([166, y, SOLE + 30], [166, y - 7, SOLE + 22], { stroke: S.charcoal, strokeWidth: 3 })}
          {line3([194, y, SOLE + 30], [194, y + 7, SOLE + 38], { stroke: S.charcoal, strokeWidth: 3 })}
          {line3([166, y - 7, SOLE + 22], [160, y - 7, SOLE + 22], { stroke: col('grinder', '#111827'), strokeWidth: 4 })}
          {line3([194, y + 7, SOLE + 38], [200, y + 7, SOLE + 38], { stroke: col('grinder', '#111827'), strokeWidth: 4 })}
        </g>))}

        {/* helms: binnacle pedestal, axle, wheel with rim, hub and spokes */}
        {[128, 232].map((x) => {
          const c = [x, 748, 26], ring = vcircle3(x, 748, 26, 24, 28)
          const spokes = [0, 60, 120].map((a) => { const r = (a * Math.PI) / 180, d = [(24 * Math.cos(r)) / G.sx, 24 * Math.sin(r)]; const [x1, y1] = P([x + d[0], 748, 26 + d[1]]), [x2, y2] = P([x - d[0], 748, 26 - d[1]]); return `M${x1.toFixed(1)},${y1.toFixed(1)}L${x2.toFixed(1)},${y2.toFixed(1)}` }).join('')
          return <g key={'h' + x}>
            {pt('helm', box('bin' + x, x - 5, 730, x + 5, 740, SOLE, 30, col('helm', '#4b5563')))}
            {pt('helm', cyl('cmp' + x, x, 735, 5, 3, '#1f2937', 30))}
            {pt('helm', line3([x, 740, 26], c, { stroke: S.charcoal, strokeWidth: 3 }))}
            {pt('helm', <path d={spokes} stroke={col('helm', '#4b5563')} strokeWidth="1.6" />)}
            {pt('helm', path3([...ring, ring[0]], { stroke: col('helm', S.charcoal), strokeWidth: sw('helm', lw(3.2, 1.6)) }))}
            {pt('helm', path3([...vcircle3(x, 748, 26, 22.5, 28), vcircle3(x, 748, 26, 22.5, 28)[0]], { stroke: '#94a3b8', strokeWidth: 1 }))}
          </g>
        })}
        {/* stern gear: liferafts, EPIRB, lifebuoy, danbuoy */}
        {pt('liferaft', [[150, 170], [172, 188], [190, 210]].map(([a, b], i) => <g key={'lr' + i}>{box('raft' + i, a, 758, b, 776, 0, 12, col('liferaft', '#f4f1ea'))}{line3([(a + b) / 2, 758, 12], [(a + b) / 2, 776, 12], { stroke: col('liferaft', '#334155'), strokeWidth: 1.6 })}</g>))}
        {pt('epirb', box('epirb', 92, 760, 104, 776, 0, 16, col('epirb', '#FACC15')))}
        {pt('lifebuoy', path3(Array.from({ length: 15 }, (_, i) => { const a = ((120 + (i / 14) * 300) * Math.PI) / 180; return [225 + 10 * Math.cos(a), 794, 26 + 10 * Math.sin(a)] }), { stroke: col('lifebuoy', '#EA580C'), strokeWidth: sw('lifebuoy', 5.5), strokeLinecap: 'butt' }))}
        {pt('danbuoy', cyl('dbt', 262, 776, 3.5, 22, col('danbuoy', '#EA580C'), 0))}
        {pt('danbuoy', line3([262, 776, 0], [262, 776, 66], { stroke: col('danbuoy', S.charcoal), strokeWidth: sw('danbuoy', 2.5) }))}
        {pt('danbuoy', poly3([[262, 776, 66], [262, 776, 52], [280, 776, 59]], { fill: col('danbuoy', '#EA580C') }))}

        {/* stanchions, upper + lower guard wires run pulpit to pushpit, pulpit, pushpit (tubular rails with legs) */}
        {pt('stanchions', <path d={[...stL, ...stR].map(([x, y]) => { const [x1, y1] = P([x, y, 0]), [x2, y2] = P([x, y, SH]); return `M${x1.toFixed(1)},${y1.toFixed(1)}L${x2.toFixed(1)},${y2.toFixed(1)}` }).join('')} stroke={col('stanchions', S.charcoal)} strokeWidth={sw('stanchions', lw(1.8, 1))} strokeLinecap="round" />)}
        {pt('guardwire', [[[150, 122], stL, [92, 772]], [[210, 122], stR, [268, 772]]].map(([a, side, b], k) => [SH, SH * 0.5].map((z) => path3([[...a, z], ...side.map(([x, y]) => [x, y, z]), [...b, z]], { key: 'gw' + k + z, stroke: col('guardwire', S.slate500), strokeWidth: sw('guardwire', lw(z === SH ? 1.5 : 1.1, 0.8)) }))))}
        {pt('pulpit', <g>
          {[SH, SH * 0.5].map((z) => path3(seg((t) => quad([150, 122, z], [180, 66, z + 6], [210, 122, z], t), 10, false), { key: z, stroke: col('pulpit', rail), strokeWidth: sw('pulpit', z === SH ? 3 : 2) }))}
          <path d={[[150, 122, SH], [210, 122, SH], [180, 92, SH + 4]].map(([x, y, z]) => { const [x1, y1] = P([x, y, 0]), [x2, y2] = P([x, y, z]); return `M${x1.toFixed(1)},${y1.toFixed(1)}L${x2.toFixed(1)},${y2.toFixed(1)}` }).join('')} stroke={col('pulpit', rail)} strokeWidth={sw('pulpit', 2.5)} strokeLinecap="round" />
        </g>)}
        {pt('pushpit', <g>
          {[SH, SH * 0.5].map((z) => path3([[92, 772, z], [100, 792, z], [260, 792, z], [268, 772, z]], { key: z, stroke: col('pushpit', rail), strokeWidth: sw('pushpit', z === SH ? 3 : 2) }))}
          <path d={[[92, 772], [100, 792], [180, 792], [260, 792], [268, 772]].map(([x, y]) => { const [x1, y1] = P([x, y, 0]), [x2, y2] = P([x, y, SH]); return `M${x1.toFixed(1)},${y1.toFixed(1)}L${x2.toFixed(1)},${y2.toFixed(1)}` }).join('')} stroke={col('pushpit', rail)} strokeWidth={sw('pushpit', 2.5)} strokeLinecap="round" />
        </g>)}
        {/* bowsprit with bobstay */}
        {pt('bowsprit', <g>{spar([180, 74, 6], [180, 18, 9], lw(6, 1.6), lw(4, 1.2), on('bowsprit') ? accent : '#3f4654')}{line3([180, 20, 8], [180, 80, -36], { stroke: col('bowsprit', S.slate500), strokeWidth: lw(1.4, 0.9) })}</g>)}

        </>}
        {CRUISER && <>
          {/* cockpit well and coamings */}
          {pt('cockpit', well('ckw', 104, 530, 256, 735, SOLE, on('cockpit') ? shade(accent, 0.45) : '#ddd4c2'))}
          {pt('cockpit', [94, 256].map((x) => box('coam' + x, x, 530, x + 10, 700, 0, 9, on('cockpit') ? shade(accent, 0.3) : '#efe8dc')))}
          {/* forehatch on the foredeck; coachroof with windows, a small deck hatch and the companionway in its aft face */}
          {pt('mainhatch', box('hatch', 162, 198, 198, 232, 0, 4, col('mainhatch', '#cfd6de')))}
          {prism('cabin', rect(148, 250, 212, 522, 0), rect(153, 262, 207, 520, 18), '#f4efe4')}
          {[[300, 360], [384, 470]].flatMap(([a, b]) => [
            [[150.6, b, 13], [150.6, a, 13], [150.6, a, 7], [150.6, b, 7]],
            [[209.4, a, 13], [209.4, b, 13], [209.4, b, 7], [209.4, a, 7]],
          ]).map((q, i) => area(q.map(P)) < 0 && poly3(q, { key: 'win' + i, fill: '#2a3647', stroke: '#1f2937', strokeWidth: 0.8 }))}
          {box('dh', 162, 280, 198, 306, 18, 20.5, '#cfd6de')}
          {pt('companionway', area([[168, 522.5, 1], [192, 522.5, 1], [192, 522.5, 15], [168, 522.5, 15]].map(P)) < 0 && poly3([[168, 522.5, 1], [192, 522.5, 1], [192, 522.5, 15], [168, 522.5, 15]], { fill: on('companionway') ? accent : '#2a2f3a', stroke: S.charcoal, strokeWidth: 1 }))}
          {pt('companionway', box('comp', 166, 490, 194, 521, 18, 20.5, col('companionway', '#cfd6de')))}
          {/* halyards run aft along the coachroof to clutches and winches either side of the sprayhood */}
          {[0, 1, 2].map((i) => [-1, 1].map((s) => path3([[180 + s * 5, 342, foot + 3], [180 + s * (10 + i * 3), 380, foot + 0.6], [180 + s * (12 + i * 4), 436, foot + 0.6]], { key: 'hy' + i + s, stroke: ['#dc2626', '#2563eb', '#ca8a04'][i], strokeWidth: lw(1.1, 0.7), opacity: 0.85 })))}
          {pt('halyardwinch', [[155, 175], [185, 205]].map(([a, b], k) => box('cl' + k, a, 436, b, 448, foot, foot + 4, col('halyardwinch', '#3f4654'), S.charcoal)))}
          {pt('halyardwinch', [162, 198].map((x) => winch('hw' + x, x, 466, 7, col('halyardwinch', '#a3adb8'), foot)))}
          {/* sprayhood over the companionway: canvas hood on a folding frame, with a clear window */}
          {pt('sprayhood', <g>
            {poly3([[146, 470, foot], [152, 510, foot + 30], [152, 510, foot]], { fill: col('sprayhood', '#34506f'), stroke: '#1f3b63', strokeWidth: 1 })}
            {poly3([[214, 470, foot], [208, 510, foot + 30], [208, 510, foot]], { fill: col('sprayhood', '#34506f'), stroke: '#1f3b63', strokeWidth: 1 })}
            {poly3([[146, 470, foot], [214, 470, foot], [208, 510, foot + 30], [152, 510, foot + 30]], { fill: col('sprayhood', '#3d5a80'), stroke: '#1f3b63', strokeWidth: 1.2, strokeLinejoin: 'round' })}
            {poly3([[156, 477, foot + 5], [204, 477, foot + 5], [201, 495, foot + 18], [159, 495, foot + 18]], { fill: '#bcd0e0', opacity: 0.85 })}
            {line3([152, 510, foot + 30], [208, 510, foot + 30], { stroke: '#94a3b8', strokeWidth: lw(2, 1) })}
          </g>)}
          {/* jackstays, D-rings */}
          {pt('jackstays', [[[98, 724, 1], [90, 450, 1], [96, 330, 1], [126, 176, 1]], [[262, 724, 1], [270, 450, 1], [264, 330, 1], [234, 176, 1]]].map((l, k) => <g key={'js' + k}>
            {path3(l, { stroke: col('jackstays', '#d97706'), strokeWidth: sw('jackstays', lw(3, 1.6)), opacity: on('jackstays') ? 1 : 0.8 })}
            {[l[0], l[l.length - 1]].map((p, i) => poly3(circle3(p[0], p[1], 1.5, 4, 8), { key: i, fill: 'none', stroke: S.charcoal, strokeWidth: 1.5 }))}
          </g>))}
          {pt('drings', showDrings && [[140, 486], [220, 486], [110, 712], [250, 712]].map(([x, y], i) => <g key={i}>{poly3(circle3(x, y, 1, 7, 12), { fill: 'none', stroke: '#B45309', strokeWidth: 2.5 })}</g>))}
          {/* genoa tracks and cars on the side decks */}
          {[[86, 86], [274, 274]].map(([a, b], k) => line3([a, 430, 1], [b, 516, 1], { key: 'tr' + k, stroke: S.slate500, strokeWidth: lw(3, 1.3) }))}
          {pt('cars', [[86, 470], [274, 470]].map(([x, y], k) => <g key={'car' + k}>{box('car' + k, x - 5, y - 8, x + 5, y + 8, 0, 6, col('cars', '#334155'), S.charcoal)}{cyl('cs' + k, x, y, 3, 3, col('cars', '#9aa5b1'), 6)}</g>))}
          {CHAIN.map(([x, y], k) => box('cp' + k, x - 3, y - 5, x + 3, y + 5, 0, 4, '#64748b'))}
          {cyl('mcol', 180, 332, 8, 3, '#475569', foot)}
          {/* primaries on the coamings; traveller across the cockpit */}
          {pt('primary', [99, 261].map((x) => winch('pw' + x, x, 592, 12, col('primary', '#a3adb8'), 9, true)))}
          {pt('traveller', box('trk', 116, 651, 244, 659, SOLE, SOLE + 2, col('traveller', '#475569'), 'none'))}
          {pt('traveller', box('tcar', 215, 648, 229, 662, SOLE + 2, SOLE + 7, col('traveller', S.charcoal), 'none'))}
          {/* one big wheel on a pedestal, compass on top */}
          {(() => {
            const y = 712, z = 36, R = 30, ring = vcircle3(180, y, z, R, 32)
            const spokes = [0, 60, 120].map((a) => { const r = (a * Math.PI) / 180, d = [(R * Math.cos(r)) / G.sx, R * Math.sin(r)]; const [x1, y1] = P([180 + d[0], y, z + d[1]]), [x2, y2] = P([180 - d[0], y, z - d[1]]); return `M${x1.toFixed(1)},${y1.toFixed(1)}L${x2.toFixed(1)},${y2.toFixed(1)}` }).join('')
            return <g>
              {pt('helm', box('bin', 173, 694, 187, 706, SOLE, z, col('helm', '#4b5563')))}
              {pt('helm', cyl('cmp', 180, 700, 6, 4, '#1f2937', z))}
              {pt('helm', line3([180, 706, z], [180, y, z], { stroke: S.charcoal, strokeWidth: 3 }))}
              {pt('helm', <path d={spokes} stroke={col('helm', '#4b5563')} strokeWidth="1.6" />)}
              {pt('helm', path3([...ring, ring[0]], { stroke: col('helm', S.charcoal), strokeWidth: sw('helm', lw(3.4, 1.6)) }))}
              {pt('helm', path3([...vcircle3(180, y, z, R - 1.5, 32), vcircle3(180, y, z, R - 1.5, 32)[0]], { stroke: '#94a3b8', strokeWidth: 1 }))}
            </g>
          })()}
          {/* stern gear: life raft canister, EPIRB, lifebuoy, danbuoy */}
          {pt('liferaft', <g>{box('raft', 112, 752, 140, 782, 0, 12, col('liferaft', '#f4f1ea'))}{line3([112, 767, 12], [140, 767, 12], { stroke: col('liferaft', '#334155'), strokeWidth: 1.6 })}</g>)}
          {pt('epirb', box('epirb', 92, 724, 104, 740, 0, 16, col('epirb', '#FACC15')))}
          {pt('lifebuoy', path3(Array.from({ length: 15 }, (_, i) => { const a = ((120 + (i / 14) * 300) * Math.PI) / 180; return [225 + 10 * Math.cos(a), 794, 26 + 10 * Math.sin(a)] }), { stroke: col('lifebuoy', '#EA580C'), strokeWidth: sw('lifebuoy', 5.5), strokeLinecap: 'butt' }))}
          {pt('danbuoy', cyl('dbt', 262, 776, 3.5, 22, col('danbuoy', '#EA580C'), 0))}
          {pt('danbuoy', line3([262, 776, 0], [262, 776, 66], { stroke: col('danbuoy', S.charcoal), strokeWidth: sw('danbuoy', 2.5) }))}
          {pt('danbuoy', poly3([[262, 776, 66], [262, 776, 52], [280, 776, 59]], { fill: col('danbuoy', '#EA580C') }))}
          {/* swim platform at the transom, with a boarding ladder */}
          {pt('swimplatform', <g>
            {box('swp', 100, 800, 260, 830, -FB + 10, -FB + 14, col('swimplatform', '#c8a777'), '#8a6d45')}
            {[172, 188].map((x) => line3([x, 830, -FB + 14], [x, 838, -FB - 26], { key: 'lad' + x, stroke: col('swimplatform', '#94a3b8'), strokeWidth: lw(2, 1) }))}
            {[-FB + 2, -FB - 10, -FB - 22].map((z, i) => line3([172, 831 + (i + 1) * 2, z], [188, 831 + (i + 1) * 2, z], { key: 'rung' + i, stroke: '#94a3b8', strokeWidth: lw(1.6, 0.9) }))}
          </g>)}
          {/* stanchions, guard wires, pulpit, and a pushpit with a gate to the swim platform */}
          {pt('stanchions', <path d={[...stL, ...stR].map(([x, y]) => { const [x1, y1] = P([x, y, 0]), [x2, y2] = P([x, y, SH]); return `M${x1.toFixed(1)},${y1.toFixed(1)}L${x2.toFixed(1)},${y2.toFixed(1)}` }).join('')} stroke={col('stanchions', S.charcoal)} strokeWidth={sw('stanchions', lw(1.8, 1))} strokeLinecap="round" />)}
          {pt('guardwire', [[[150, 122], stL, [92, 772]], [[210, 122], stR, [268, 772]]].map(([a, side, b], k) => [SH, SH * 0.5].map((z) => path3([[...a, z], ...side.map(([x, y]) => [x, y, z]), [...b, z]], { key: 'gw' + k + z, stroke: col('guardwire', S.slate500), strokeWidth: sw('guardwire', lw(z === SH ? 1.5 : 1.1, 0.8)) }))))}
          {pt('pulpit', <g>
            {[SH, SH * 0.5].map((z) => path3(seg((t) => quad([150, 122, z], [180, 66, z + 6], [210, 122, z], t), 10, false), { key: z, stroke: col('pulpit', rail), strokeWidth: sw('pulpit', z === SH ? 3 : 2) }))}
            <path d={[[150, 122, SH], [210, 122, SH], [180, 92, SH + 4]].map(([x, y, z]) => { const [x1, y1] = P([x, y, 0]), [x2, y2] = P([x, y, z]); return `M${x1.toFixed(1)},${y1.toFixed(1)}L${x2.toFixed(1)},${y2.toFixed(1)}` }).join('')} stroke={col('pulpit', rail)} strokeWidth={sw('pulpit', 2.5)} strokeLinecap="round" />
          </g>)}
          {pt('pushpit', <g>
            {[[[92, 772], [100, 792], [158, 792]], [[202, 792], [260, 792], [268, 772]]].map((half, k) => [SH, SH * 0.5].map((z) => path3(half.map(([x, y]) => [x, y, z]), { key: 'pp' + k + z, stroke: col('pushpit', rail), strokeWidth: sw('pushpit', z === SH ? 3 : 2) })))}
            <path d={[[92, 772], [100, 792], [158, 792], [202, 792], [260, 792], [268, 772]].map(([x, y]) => { const [x1, y1] = P([x, y, 0]), [x2, y2] = P([x, y, SH]); return `M${x1.toFixed(1)},${y1.toFixed(1)}L${x2.toFixed(1)},${y2.toFixed(1)}` }).join('')} stroke={col('pushpit', rail)} strokeWidth={sw('pushpit', 2.5)} strokeLinecap="round" />
          </g>)}
          {/* bow: roller-furler drum, furling line led aft, anchor on the bow roller */}
          {pt('anchor', <g>
            {box('roll', 175, 44, 185, 80, 0, 6, col('anchor', '#9aa5b1'))}
            {line3([180, 48, 3], [180, 44, -22], { stroke: col('anchor', S.charcoal), strokeWidth: lw(3, 1.4) })}
            {poly3([[168, 42, -28], [192, 42, -28], [180, 46, -16]], { fill: col('anchor', '#64748b'), stroke: S.charcoal, strokeWidth: 1 })}
          </g>)}
          {path3([[174, 84, 3], [128, 140, 2], [84, 300, 2], [80, 520, 2], [92, 560, 8]], { stroke: '#1f3b63', strokeWidth: lw(1, 0.7), opacity: 0.6 })}
          {pt('furler', cyl('furl', 180, 82, 6, 12, col('furler', '#9aa5b1'), 0))}
        </>}
        {KEEL && <>
          {/* long open cockpit with low coamings; small cuddy forward with a sliding hatch */}
          {pt('cockpit', well('ckw', 106, 450, 254, 772, SOLE, on('cockpit') ? shade(accent, 0.45) : '#ddd4c2'))}
          {pt('cockpit', [98, 254].map((x) => box('coam' + x, x, 450, x + 8, 740, 0, 6, on('cockpit') ? shade(accent, 0.3) : '#efe8dc')))}
          {prism('cuddy', rect(150, 250, 210, 432, 0), rect(156, 262, 204, 430, 12), '#f4efe4')}
          {[[300, 360], [372, 414]].flatMap(([a, b]) => [
            [[152.6, b, 9], [152.6, a, 9], [152.6, a, 5], [152.6, b, 5]],
            [[207.4, a, 9], [207.4, b, 9], [207.4, b, 5], [207.4, a, 5]],
          ]).map((q, i) => area(q.map(P)) < 0 && poly3(q, { key: 'win' + i, fill: '#2a3647', stroke: '#1f2937', strokeWidth: 0.8 }))}
          {pt('companionway', area([[170, 432.5, 1], [190, 432.5, 1], [190, 432.5, 10], [170, 432.5, 10]].map(P)) < 0 && poly3([[170, 432.5, 1], [190, 432.5, 1], [190, 432.5, 10], [170, 432.5, 10]], { fill: on('companionway') ? accent : '#2a2f3a', stroke: S.charcoal, strokeWidth: 1 }))}
          {pt('companionway', box('comp', 168, 404, 192, 431, 12, 14.5, col('companionway', '#cfd6de')))}
          {cyl('mcol', 180, 332, 6, 2, '#475569', foot)}
          {CHAIN.map(([x, y], k) => box('cp' + k, x - 2.5, y - 4, x + 2.5, y + 4, 0, 3, '#64748b'))}
          {/* jib tracks and cars; jib winches on the coamings */}
          {[102, 258].map((x, k) => line3([x, 326, 1], [x, 378, 1], { key: 'tr' + k, stroke: S.slate500, strokeWidth: lw(2.4, 1.1) }))}
          {pt('cars', [[102, 350], [258, 350]].map(([x, y], k) => <g key={'car' + k}>{box('car' + k, x - 4, y - 6, x + 4, y + 6, 0, 5, col('cars', '#334155'), S.charcoal)}</g>))}
          {pt('primary', [102, 258].map((x) => winch('pw' + x, x, 520, 8, col('primary', '#a3adb8'), 6, true)))}
          {/* traveller across the cockpit floor (mid-boom sheeting) */}
          {pt('traveller', box('trk', 114, 556, 246, 564, SOLE, SOLE + 2, col('traveller', '#475569'), 'none'))}
          {pt('traveller', box('tcar', 186, 553, 198, 567, SOLE + 2, SOLE + 6, col('traveller', S.charcoal), 'none'))}
          {/* transom-hung rudder and the tiller with its extension */}
          {poly3([[180, 800, 4], [180, 816, 0], [180, 820, -FB], [180, 800, -FB]], { fill: '#334155', stroke: S.charcoal, strokeWidth: 1 })}
          {pt('tiller', <g>
            {box('rh', 176, 794, 184, 806, -2, 8, col('tiller', '#334155'))}
            {spar([180, 800, 8], [180, 640, 16], lw(5, 1.6), lw(3.5, 1.2), on('tiller') ? accent : '#8a5a2b')}
            {line3([180, 642, 16], [150, 600, 22], { stroke: col('tiller', '#1f2937'), strokeWidth: sw('tiller', lw(1.6, 1)) })}
          </g>)}
          {/* outboard on a bracket on the port quarter */}
          {pt('outboard', <g>
            {box('obb', 110, 800, 126, 806, -10, 4, '#64748b')}
            {box('obl', 114, 810, 122, 818, -FB - 22, -4, col('outboard', '#4b5563'))}
            {box('obh', 108, 806, 128, 824, -4, 18, col('outboard', '#2d3748'))}
          </g>)}
          {pt('lifebuoy', path3(Array.from({ length: 15 }, (_, i) => { const a = ((120 + (i / 14) * 300) * Math.PI) / 180; return [228 + 9 * Math.cos(a), 772, 12 + 9 * Math.sin(a)] }), { stroke: col('lifebuoy', '#EA580C'), strokeWidth: sw('lifebuoy', 5), strokeLinecap: 'butt' }))}
          {box('stem', 176, 80, 184, 92, 0, 4, '#9aa5b1')}
        </>}
        {DINGHY && <>
          {/* open boat: short foredeck, narrow side decks, the whole inside is the cockpit */}
          {pt('cockpit', well('ckw', 96, 344, 264, 786, SOLE, on('cockpit') ? shade(accent, 0.45) : '#e3ddd0', 6))}
          {pt('centreboard', <g>{box('cbc', 176, 384, 184, 476, SOLE, 2, col('centreboard', '#d6cdb8'))}{line3([180, 400, 2], [180, 392, 12], { stroke: col('centreboard', '#1f2937'), strokeWidth: lw(2.4, 1.2) })}</g>)}
          {box('thw', 100, 478, 260, 492, -7, -3, '#c8a777', '#8a6d45')}
          {pt('toestraps', [150, 210].map((x) => path3([[x, 500, SOLE + 0.5], [x, 560, SOLE + 3], [x, 680, SOLE + 3], [x, 760, SOLE + 0.5]], { key: 'ts' + x, stroke: col('toestraps', '#1f3b63'), strokeWidth: sw('toestraps', lw(3.2, 1.4)) })))}
          {cyl('mcol', 180, 332, 6, 2, '#475569', 0)}
          {CHAIN.map(([x, y], k) => box('cp' + k, x - 2.5, y - 4, x + 2.5, y + 4, 0, 3, '#64748b'))}
          {pt('cars', [[104, 400], [252, 400]].map(([x, y], k) => box('fl' + k, x - 4, y - 5, x + 4, y + 5, 0, 4, col('cars', '#334155'))))}
          {pt('camcleat', [[102, 470], [258, 470]].map(([x, y], k) => box('cc' + k, x - 5, y - 6, x + 5, y + 6, 0, 3, col('camcleat', '#1f2937'))))}
          {/* kick-up rudder on the transom, tiller and extension */}
          {pt('rudder', <g>{poly3([[180, 800, 6], [180, 822, 4], [180, 826, -FB], [180, 802, -FB]], { fill: col('rudder', '#334155'), stroke: S.charcoal, strokeWidth: 1 })}{box('rh', 176, 794, 184, 806, -4, 8, col('rudder', '#334155'))}</g>)}
          {pt('tiller', spar([180, 800, 8], [180, 632, 6], lw(4, 1.4), lw(3, 1.1), on('tiller') ? accent : '#8a5a2b'))}
          {pt('tillerext', line3([180, 634, 6], [138, 560, 14], { stroke: col('tillerext', '#1f2937'), strokeWidth: sw('tillerext', lw(2, 1.1)) }))}
        </>}
        {CAT && <>
          {/* trampoline between the bows, the front crossbeam with the furler, anchor and bridle */}
          {pt('trampoline', <g>
            {poly3(rect(124, 146, 236, 300, 0.5), { fill: on('trampoline') ? accent : '#2b3440', fillOpacity: on('trampoline') ? 0.7 : 0.42, stroke: S.charcoal, strokeWidth: 1 })}
            <path d={[...[146, 177, 208, 239, 270].map((y) => [[124, y], [236, y]]), ...[146, 174, 202, 230].map((x) => [[x, 146], [x, 300]])].map(([a, b]) => { const p = P([...a, 0.6]), q = P([...b, 0.6]); return `M${p[0].toFixed(1)},${p[1].toFixed(1)}L${q[0].toFixed(1)},${q[1].toFixed(1)}` }).join('')} stroke="#1f2937" strokeWidth="0.6" opacity=".5" />
          </g>)}
          {box('xb', 104, 134, 256, 146, -6, 3, '#cfd6de')}
          {pt('bridle', <g>{path3([[104, 92, -8], [180, 62, -FB + 6], [256, 92, -8]], { stroke: col('bridle', '#475569'), strokeWidth: sw('bridle', lw(1.6, 1)) })}{line3([180, 62, -FB + 6], [180, 30, -FB], { stroke: col('bridle', '#475569'), strokeWidth: lw(2.2, 1.1) })}</g>)}
          {pt('anchor', poly3([[170, 126, -6], [190, 126, -6], [180, 132, 3]], { fill: col('anchor', '#64748b'), stroke: S.charcoal, strokeWidth: 1 }))}
          {pt('furler', cyl('furl', 180, 141, 6, 10, col('furler', '#9aa5b1'), 3))}
          {/* aft cockpit, saloon with windows and its sliding door, hardtop on posts */}
          {pt('cockpit', well('ckw', 126, 560, 234, 794, SOLE, on('cockpit') ? shade(accent, 0.45) : '#ddd4c2', 3))}
          {prism('saloon', rect(118, 308, 242, 560, 0), rect(124, 336, 236, 556, 110), '#f4f1ea')}
          {(() => { const q = [[132, 312.4, 24], [228, 312.4, 24], [228, 331.6, 92], [132, 331.6, 92]]; return area(q.map(P)) < 0 && poly3(q, { fill: '#2a3647', stroke: '#1f2937', strokeWidth: 0.8 }) })()}
          {[[350, 420], [440, 530]].flatMap(([a, b]) => [
            [[119.4, b, 86], [119.4, a, 86], [119.4, a, 46], [119.4, b, 46]],
            [[240.6, a, 86], [240.6, b, 86], [240.6, b, 46], [240.6, a, 46]],
          ]).map((q, i) => area(q.map(P)) < 0 && poly3(q, { key: 'win' + i, fill: '#2a3647', stroke: '#1f2937', strokeWidth: 0.8 }))}
          {pt('companionway', (() => { const q = [[160, 556.5, 1], [200, 556.5, 1], [200, 556.5, 92], [160, 556.5, 92]]; return area(q.map(P)) < 0 && poly3(q, { fill: on('companionway') ? accent : '#2a3647', stroke: S.charcoal, strokeWidth: 1 }) })())}
          {cyl('mcol', 180, 332, 8, 3, '#475569', 110)}
          {/* jib tracks and cars on the saloon roof */}
          {[130, 230].map((x, k) => line3([x, 360, 110.5], [x, 430, 110.5], { key: 'tr' + k, stroke: S.slate500, strokeWidth: lw(2.6, 1.2) }))}
          {pt('cars', [130, 230].map((x, k) => box('car' + k, x - 4, 386, x + 4, 398, 110, 115, col('cars', '#334155'))))}
          {CHAIN.map(([x, y], k) => box('cp' + k, x - 3, y - 5, x + 3, y + 5, 0, 4, '#64748b'))}
          {/* raised helm station on the starboard aft corner of the saloon: wheel and winches */}
          {box('hst', 220, 558, 246, 596, 0, 22, '#e6e0d4')}
          {pt('helm', <g>
            {line3([233, 562, 36], [233, 572, 36], { stroke: S.charcoal, strokeWidth: 3 })}
            {path3([...vcircle3(233, 572, 36, 14, 24), vcircle3(233, 572, 36, 14, 24)[0]], { stroke: col('helm', S.charcoal), strokeWidth: sw('helm', lw(3, 1.4)) })}
          </g>)}
          {pt('primary', [[226, 588], [242, 588]].map(([x, y]) => winch('pw' + x, x, y, 6, col('primary', '#a3adb8'), 22, true)))}
          {pt('primary', winch('pwp', 118, 588, 6, col('primary', '#a3adb8'), 0, true))}
          {pt('hardtop', <g>
            {[[124, 698], [236, 698]].map(([x, y]) => line3([x, y, SOLE], [x, y, 120], { key: 'post' + x, stroke: '#94a3b8', strokeWidth: lw(3, 1.3) }))}
            {box('ht', 120, 556, 240, 702, 120, 123, col('hardtop', '#eef0f2'), S.slate500)}
          </g>)}
          {pt('traveller', box('trk', 128, 684, 232, 692, 123, 125, col('traveller', '#475569'), 'none'))}
          {pt('traveller', box('tcar', 200, 682, 212, 694, 125, 129, col('traveller', S.charcoal), 'none'))}
          {/* jackstays along both hulls, D-rings at the helm station */}
          {pt('jackstays', [[[84, 770, 1], [82, 460, 1], [88, 240, 1], [98, 140, 1]], [[276, 770, 1], [278, 460, 1], [272, 240, 1], [262, 140, 1]]].map((l, k) => <g key={'js' + k}>
            {path3(l, { stroke: col('jackstays', '#d97706'), strokeWidth: sw('jackstays', lw(3, 1.6)), opacity: on('jackstays') ? 1 : 0.8 })}
            {[l[0], l[l.length - 1]].map((p, i) => poly3(circle3(p[0], p[1], 1.5, 4, 8), { key: i, fill: 'none', stroke: S.charcoal, strokeWidth: 1.5 }))}
          </g>))}
          {pt('drings', showDrings && [[138, 600], [216, 604]].map(([x, y], i) => <g key={i}>{poly3(circle3(x, y, 1, 7, 12), { fill: 'none', stroke: '#B45309', strokeWidth: 2.5 })}</g>))}
          {/* safety gear */}
          {pt('liferaft', <g>{box('raft', 128, 760, 150, 784, SOLE, SOLE + 10, col('liferaft', '#f4f1ea'))}</g>)}
          {pt('epirb', box('epirb', 238, 598, 250, 612, 0, 14, col('epirb', '#FACC15')))}
          {pt('lifebuoy', path3(Array.from({ length: 15 }, (_, i) => { const a = ((120 + (i / 14) * 300) * Math.PI) / 180; return [88 + 9 * Math.cos(a), 794, 24 + 9 * Math.sin(a)] }), { stroke: col('lifebuoy', '#EA580C'), strokeWidth: sw('lifebuoy', 5), strokeLinecap: 'butt' }))}
          {pt('danbuoy', <g>{cyl('dbt', 272, 780, 3.5, 20, col('danbuoy', '#EA580C'), 0)}{line3([272, 780, 0], [272, 780, 60], { stroke: col('danbuoy', S.charcoal), strokeWidth: sw('danbuoy', 2.5) })}</g>)}
          {/* davits with the tender hanging between the sterns */}
          {pt('davits', <g>
            {[140, 220].map((x) => path3([[x, 700, 120], [x, 790, 92], [x, 826, 40]], { key: 'dv' + x, stroke: col('davits', '#94a3b8'), strokeWidth: lw(3, 1.3) }))}
            {prism('tender', [[126, 812, 8], [234, 812, 8], [228, 840, 8], [132, 840, 8]], [[122, 808, 20], [238, 808, 20], [232, 844, 20], [128, 844, 20]], col('davits', '#9aa5b1'))}
          </g>)}
          {/* stanchions, guard wires, a pulpit on each bow and stern rails */}
          {(() => {
            const stL = [[90, 160], [80, 240], [76, 320], [75, 400], [75, 480], [75, 560], [75, 640], [76, 720], [78, 766]], stR = stL.map(([x, y]) => [360 - x, y])
            return <>
              {pt('stanchions', <path d={[...stL, ...stR].map(([x, y]) => { const [x1, y1] = P([x, y, 0]), [x2, y2] = P([x, y, SH]); return `M${x1.toFixed(1)},${y1.toFixed(1)}L${x2.toFixed(1)},${y2.toFixed(1)}` }).join('')} stroke={col('stanchions', S.charcoal)} strokeWidth={sw('stanchions', lw(1.8, 1))} strokeLinecap="round" />)}
              {pt('guardwire', [[[96, 120], stL, [80, 782]], [[264, 120], stR, [280, 782]]].map(([a, side, b], k) => [SH, SH * 0.5].map((z) => path3([[...a, z], ...side.map(([x, y]) => [x, y, z]), [...b, z]], { key: 'gw' + k + z, stroke: col('guardwire', S.slate500), strokeWidth: sw('guardwire', lw(z === SH ? 1.5 : 1.1, 0.8)) }))))}
              {pt('pulpit', [100, 260].map((cx) => path3(seg((t) => quad([cx - 6, 124, SH], [cx, 82, SH + 4], [cx + 6, 124, SH], t), 8, false), { key: 'pl' + cx, stroke: col('pulpit', rail), strokeWidth: sw('pulpit', 3) })))}
              {pt('pushpit', [[80, 782, 116], [280, 782, 244]].map(([x, y, x2]) => path3([[x, y, SH], [x + (x < 180 ? 6 : -6), 796, SH], [x2, 796, SH]], { key: 'pp' + x, stroke: col('pushpit', rail), strokeWidth: sw('pushpit', 3) })))}
            </>
          })()}
        </>}
        {KETCH && <>
          {/* centre cockpit between the coachroof and the aft cabin */}
          {pt('cockpit', well('ckw', 104, 478, 256, 616, SOLE, on('cockpit') ? shade(accent, 0.45) : '#ddd4c2'))}
          {pt('cockpit', [94, 256].map((x) => box('coam' + x, x, 478, x + 10, 616, 0, 9, on('cockpit') ? shade(accent, 0.3) : '#efe8dc')))}
          {pt('mainhatch', box('hatch', 162, 198, 198, 232, 0, 4, col('mainhatch', '#cfd6de')))}
          {prism('cabin', rect(148, 236, 212, 478, 0), rect(153, 248, 207, 476, 18), '#efe6d2')}
          {prism('aftcabin', rect(112, 618, 248, 782, 0), rect(118, 626, 242, 778, 20), '#efe6d2')}
          {[[290, 340], [384, 440], [660, 700], [720, 760]].flatMap(([a, b]) => {
            const [xl, xr, zt, zb] = a < 600 ? [150.6, 209.4, 13, 7] : [114.6, 245.4, 15, 8]
            return [[[xl, b, zt], [xl, a, zt], [xl, a, zb], [xl, b, zb]], [[xr, a, zt], [xr, b, zt], [xr, b, zb], [xr, a, zb]]]
          }).map((q, i) => area(q.map(P)) < 0 && poly3(q, { key: 'win' + i, fill: '#2a3647', stroke: '#1f2937', strokeWidth: 0.8 }))}
          {pt('companionway', area([[168, 478.5, 1], [192, 478.5, 1], [192, 478.5, 15], [168, 478.5, 15]].map(P)) < 0 && poly3([[168, 478.5, 1], [192, 478.5, 1], [192, 478.5, 15], [168, 478.5, 15]], { fill: on('companionway') ? accent : '#2a2f3a', stroke: S.charcoal, strokeWidth: 1 }))}
          {pt('companionway', box('comp', 166, 446, 194, 477, 18, 20.5, col('companionway', '#cfd6de')))}
          {pt('sprayhood', <g>
            {poly3([[146, 430, foot], [214, 430, foot], [208, 470, foot + 28], [152, 470, foot + 28]], { fill: col('sprayhood', '#3d5a80'), stroke: '#1f3b63', strokeWidth: 1.2, strokeLinejoin: 'round' })}
            {poly3([[156, 437, foot + 5], [204, 437, foot + 5], [201, 455, foot + 17], [159, 455, foot + 17]], { fill: '#bcd0e0', opacity: 0.85 })}
          </g>)}
          {cyl('mcol', 180, 332, 8, 3, '#475569', foot)}
          {cyl('zcol', 180, 662, 6, 3, '#475569', 20)}
          {pt('halyardwinch', [166, 194].map((x) => winch('hw' + x, x, 352, 6, col('halyardwinch', '#a3adb8'), foot)))}
          {CHAIN.map(([x, y], k) => box('cp' + k, x - 3, y - 5, x + 3, y + 5, 0, 4, '#64748b'))}
          {MZ.CHAIN.map(([x, y], k) => box('zcp' + k, x - 2.5, y - 4, x + 2.5, y + 4, 0, 3, '#64748b'))}
          {pt('jackstays', [[[98, 760, 1], [86, 460, 1], [96, 330, 1], [126, 176, 1]], [[262, 760, 1], [274, 460, 1], [264, 330, 1], [234, 176, 1]]].map((l, k) => <g key={'js' + k}>
            {path3(l, { stroke: col('jackstays', '#d97706'), strokeWidth: sw('jackstays', lw(3, 1.6)), opacity: on('jackstays') ? 1 : 0.8 })}
            {[l[0], l[l.length - 1]].map((p, i) => poly3(circle3(p[0], p[1], 1.5, 4, 8), { key: i, fill: 'none', stroke: S.charcoal, strokeWidth: 1.5 }))}
          </g>))}
          {pt('drings', showDrings && [[140, 488], [220, 488], [110, 600], [250, 600]].map(([x, y], i) => <g key={i}>{poly3(circle3(x, y, 1, 7, 12), { fill: 'none', stroke: '#B45309', strokeWidth: 2.5 })}</g>))}
          {[[88, 88], [276, 276]].map(([a, b], k) => line3([a, 420, 1], [b, 496, 1], { key: 'tr' + k, stroke: S.slate500, strokeWidth: lw(3, 1.3) }))}
          {pt('cars', [[88, 466], [274, 466]].map(([x, y], k) => <g key={'car' + k}>{box('car' + k, x - 5, y - 8, x + 5, y + 8, 0, 6, col('cars', '#334155'), S.charcoal)}</g>))}
          {pt('primary', [99, 261].map((x) => winch('pw' + x, x, 512, 12, col('primary', '#a3adb8'), 9, true)))}
          {pt('traveller', box('trk', 130, 628, 230, 636, 20, 22, col('traveller', '#475569'), 'none'))}
          {pt('traveller', box('tcar', 206, 626, 218, 638, 22, 26, col('traveller', S.charcoal), 'none'))}
          {(() => {
            const y = 604, z = 32, R = 24, ring = vcircle3(180, y, z, R, 28)
            const spokes = [0, 60, 120].map((a) => { const r = (a * Math.PI) / 180, d = [(R * Math.cos(r)) / G.sx, R * Math.sin(r)]; const [x1, y1] = P([180 + d[0], y, z + d[1]]), [x2, y2] = P([180 - d[0], y, z - d[1]]); return `M${x1.toFixed(1)},${y1.toFixed(1)}L${x2.toFixed(1)},${y2.toFixed(1)}` }).join('')
            return <g>
              {pt('helm', box('bin', 173, 588, 187, 598, SOLE, z, col('helm', '#4b5563')))}
              {pt('helm', line3([180, 598, z], [180, y, z], { stroke: S.charcoal, strokeWidth: 3 }))}
              {pt('helm', <path d={spokes} stroke={col('helm', '#4b5563')} strokeWidth="1.6" />)}
              {pt('helm', path3([...ring, ring[0]], { stroke: col('helm', S.charcoal), strokeWidth: sw('helm', lw(3.2, 1.6)) }))}
            </g>
          })()}
          {pt('liferaft', box('raft', 196, 700, 228, 740, 20, 32, col('liferaft', '#f4f1ea')))}
          {pt('epirb', box('epirb', 92, 736, 104, 752, 0, 16, col('epirb', '#FACC15')))}
          {pt('lifebuoy', path3(Array.from({ length: 15 }, (_, i) => { const a = ((120 + (i / 14) * 300) * Math.PI) / 180; return [225 + 10 * Math.cos(a), 794, 26 + 10 * Math.sin(a)] }), { stroke: col('lifebuoy', '#EA580C'), strokeWidth: sw('lifebuoy', 5.5), strokeLinecap: 'butt' }))}
          {pt('danbuoy', <g>{cyl('dbt', 262, 776, 3.5, 22, col('danbuoy', '#EA580C'), 0)}{line3([262, 776, 0], [262, 776, 66], { stroke: col('danbuoy', S.charcoal), strokeWidth: sw('danbuoy', 2.5) })}</g>)}
          {pt('stanchions', <path d={[...stL, ...stR].map(([x, y]) => { const [x1, y1] = P([x, y, 0]), [x2, y2] = P([x, y, SH]); return `M${x1.toFixed(1)},${y1.toFixed(1)}L${x2.toFixed(1)},${y2.toFixed(1)}` }).join('')} stroke={col('stanchions', S.charcoal)} strokeWidth={sw('stanchions', lw(1.8, 1))} strokeLinecap="round" />)}
          {pt('guardwire', [[[150, 122], stL, [92, 772]], [[210, 122], stR, [268, 772]]].map(([a, side, b], k) => [SH, SH * 0.5].map((z) => path3([[...a, z], ...side.map(([x, y]) => [x, y, z]), [...b, z]], { key: 'gw' + k + z, stroke: col('guardwire', S.slate500), strokeWidth: sw('guardwire', lw(z === SH ? 1.5 : 1.1, 0.8)) }))))}
          {pt('pulpit', [SH, SH * 0.5].map((z) => path3(seg((t) => quad([150, 122, z], [180, 66, z + 6], [210, 122, z], t), 10, false), { key: z, stroke: col('pulpit', rail), strokeWidth: sw('pulpit', z === SH ? 3 : 2) })))}
          {pt('pushpit', [SH, SH * 0.5].map((z) => path3([[92, 772, z], [100, 792, z], [260, 792, z], [268, 772, z]], { key: z, stroke: col('pushpit', rail), strokeWidth: sw('pushpit', z === SH ? 3 : 2) })))}
          {pt('anchor', <g>
            {box('roll', 175, 44, 185, 80, 0, 6, col('anchor', '#9aa5b1'))}
            {line3([180, 48, 3], [180, 44, -22], { stroke: col('anchor', S.charcoal), strokeWidth: lw(3, 1.4) })}
            {poly3([[168, 42, -28], [192, 42, -28], [180, 46, -16]], { fill: col('anchor', '#64748b'), stroke: S.charcoal, strokeWidth: 1 })}
          </g>)}
          {pt('furler', cyl('furl', 180, 82, 6, 12, col('furler', '#9aa5b1'), 0))}
        </>}

        {/* rig: stays, mast, spreaders, sails, boom, sorted far to near */}
        {rig.map((g) => g.el)}

        {/* orientation words (hidden while the same word is shown as the highlighted part's name tag) */}
        {!preview && !(highlight.length === 1 && highlight[0] === 'port') && (!sideOn || nearPort) && label(sideOn ? [30, 620, -FB - 34] : LP, 'PORT', 'port')}
        {!preview && !(highlight.length === 1 && highlight[0] === 'starboard') && (!sideOn || !nearPort) && label(sideOn ? [330, 620, -FB - 34] : LS, 'STARBOARD', 'starboard')}
        {!preview && !(highlight.length === 1 && highlight[0] === 'bow') && label([180, -14, 0], 'BOW', 'bow')}
        </g>

        {/* the hovered, pressed or answered part, redrawn on top: slightly enlarged with a coloured outline */}
        {(() => {
          const px = 1 / pxPerUnit
          const ids = [...new Set([...Object.keys(feedback), ...(hov ? [hov] : [])])].filter((id) => PART[id])
          if (!ids.length) return null
          const kinds = { hover: '#F2C230', ok: S.ok, bad: S.red, hint: '#F2C230' }
          return (
            <g pointerEvents="none">
              <defs>{Object.entries(kinds).map(([k, c]) => (
                <filter key={k} id={uid + 'glow' + k} filterUnits="userSpaceOnUse" x={vb[0] - vb[2]} y={vb[1] - vb[3]} width={vb[2] * 3} height={vb[3] * 3}>
                  <feMorphology in="SourceAlpha" operator="dilate" radius={2.6 * px} result="d" />
                  <feFlood floodColor={c} /><feComposite in2="d" operator="in" result="o" />
                  <feGaussianBlur in="o" stdDeviation={3 * px} result="g" />
                  <feMerge><feMergeNode in="g" /><feMergeNode in="o" /><feMergeNode in="SourceGraphic" /></feMerge>
                </filter>
              ))}</defs>
              {ids.map((id) => {
                const kind = feedback[id] || 'hover'
                const [x, y] = P(hit3(PART[id]))
                const k = BIG.has(id) ? 1.04 : 1.3
                const body = parts[id]
                  ? parts[id].map((el, i) => <g key={i}>{el}</g>)
                  : <circle cx={x} cy={y} r={12 * px} fill={kinds[kind]} fillOpacity=".35" />
                return (
                  <g key={id} data-hs={kind === 'ok' || kind === 'bad' ? kind : undefined} className={'part-pop' + (kind === 'hint' ? ' part-hint' : '')} style={{ '--k': k, transformOrigin: `${x.toFixed(1)}px ${y.toFixed(1)}px` }}>
                    <g filter={`url(#${uid}glow${kind})`} className={kind === 'bad' ? 'shake' : ''}>{body}</g>
                  </g>
                )
              })}
            </g>
          )
        })()}
        {/* keyboard access: one focusable, invisible target per part */}
        {tapList.map((p) => {
          const [x, y] = P(hit3(p))
          return (
            <g key={p.id} className="hit" pointerEvents="none" onFocus={() => setHov(p.id)} onBlur={() => setHov(null)} {...asButton(() => onTap && onTap(p.id), p.label)}>
              <circle cx={x} cy={y} r={16 / pxPerUnit} fill="transparent" />
            </g>
          )
        })}
        {Object.entries(feedback).map(([id, fb]) => {
          const p = PART[id]; if (!p || !tapList.some((t) => t.id === id)) return null
          const [x, y] = P(hit3(p))
          const text = (fb === 'ok' ? '✓ ' : fb === 'bad' ? '✗ ' : '→ ') + p.label
          const bg = fb === 'ok' ? '#1f7a4d' : fb === 'bad' ? '#b3261e' : '#0f2236'
          const w = text.length * u * 0.6 + u * 1.2, h = u * 1.75
          const below = fb === 'hint' || y - h - 20 / pxPerUnit < vb[1]
          const ty = below ? y + 18 / pxPerUnit : y - h - 18 / pxPerUnit
          const tx = Math.min(Math.max(x - w / 2, vb[0] + 4), vb[0] + vb[2] - w - 4)
          return (
            <g key={'tag' + id} pointerEvents="none" className="fade-in">
              <rect x={tx} y={ty} width={w} height={h} rx={h / 2} fill={bg} />
              <text style={{ fontSize: u }} x={tx + w / 2} y={ty + h * 0.68} textAnchor="middle" fontWeight="700" fill="#fff">{text}</text>
            </g>
          )
        })}
        {/* name tag for highlighted single part */}
        {highlight.length === 1 && PART[highlight[0]] && (loupe === false || BIG.has(highlight[0])) && (() => {
          const p = PART[highlight[0]]; const [x, y] = P(hit3(p))
          return <g pointerEvents="none"><rect x={x + 10} y={y - u * 2.1} width={p.label.length * u * 0.62 + u} height={u * 1.6} rx={u * 0.4} fill="#1d1b18" /><text style={{ fontSize: u }} x={x + 10 + u * 0.5} y={y - u * 0.95}  fontWeight="700" fill="#fbf7f1">{p.label}</text></g>
        })()}
        {/* magnifier for a small part that is singled out */}
        {(() => {
          // A small part under the pointer (or just answered) gets the magnifier too, without its name so a drill stays a drill.
          const small = (k) => Object.entries(feedback).find(([i, f]) => f === k && !BIG.has(i))?.[0]
          const auto = (hov && !BIG.has(hov) && hov) || small('hint') || small('ok') || small('bad')
          const id = loupe === false ? null : typeof loupe === 'string' ? loupe : auto || (highlight.length === 1 ? highlight[0] : null)
          const part = id && PART[id]
          if (!part || (BIG.has(id) && typeof loupe !== 'string')) return null
          const named = !auto || typeof loupe === 'string'
          const [px, py] = P(hit3(part))
          const [bx, by, bw, bh] = vb
          const R = Math.min(bw * 0.25, bh * 0.2), Z = 3.2, pad = 10
          // Pick the corner farthest from the part itself and from the BOW / PORT / STARBOARD words.
          const avoid = [[px, py, 2], ...[[180, -14, 0], LP, LS].map((q) => [...P(q).slice(0, 2), 1])]
          const corners = [[bx + R + pad, by + R + pad], [bx + bw - R - pad, by + R + pad], [bx + R + pad, by + bh - R - pad - u * 1.9], [bx + bw - R - pad, by + bh - R - pad - u * 1.9]]
          const score = ([x, y]) => Math.min(...avoid.map(([ax, ay, w]) => (Math.hypot(x - ax, y - ay) - R) * (w === 2 ? 0.8 : 1)))
          const [cx, cy] = corners.reduce((best, c) => (score(c) > score(best) ? c : best))
          const d = Math.hypot(cx - px, cy - py) || 1, ux = (cx - px) / d, uy = (cy - py) / d
          const r0 = R / Z
          return (
            <g pointerEvents="none" className="loupe">
              <defs><clipPath id={uid + 'lc'}><circle cx={cx} cy={cy} r={R} /></clipPath></defs>
              <circle cx={px} cy={py} r={r0} fill="none" stroke="#0f2236" strokeWidth="1.6" strokeDasharray="4 3" />
              <line x1={px + ux * r0} y1={py + uy * r0} x2={cx - ux * R} y2={cy - uy * R} stroke="#0f2236" strokeWidth="1.4" />
              <circle cx={cx} cy={cy + 4} r={R + 2} fill="#0f2236" opacity=".18" />
              <g clipPath={`url(#${uid}lc)`}>
                <circle cx={cx} cy={cy} r={R} fill={NAUT ? '#e4edef' : '#eef3f6'} />
                <g transform={`translate(${cx.toFixed(1)},${cy.toFixed(1)}) scale(${Z}) translate(${(-px).toFixed(1)},${(-py).toFixed(1)})`}>
                  {/* ignore occlusion: the rest of the boat faded, the part itself redrawn on top, unobstructed */}
                  <use href={`#${uid}scene`} opacity=".28" />
                  {parts[id] && <g>{parts[id].map((el, i) => <g key={i}>{el}</g>)}</g>}
                </g>
              </g>
              <circle cx={cx} cy={cy} r={R} fill="none" stroke={NAUT ? '#a8843f' : '#1d1b18'} strokeWidth="4" />
              <circle cx={cx} cy={cy} r={R - 3} fill="none" stroke="#fff" strokeWidth="1" opacity=".6" />
              {named && <g transform={`translate(${cx.toFixed(1)},${(cy + R + 6).toFixed(1)})`}>
                <rect x={-(part.label.length * u * 0.31 + u * 0.7)} y="0" width={part.label.length * u * 0.62 + u * 1.4} height={u * 1.6} rx={u * 0.8} fill="#0f2236" />
                <text style={{ fontSize: u }} x="0" y={u * 1.1} textAnchor="middle"  fontWeight="700" fill="#fbf7f1">{part.label}</text>
              </g>}
            </g>
          )
        })()}
      </svg>
      </div>
      {!preview && <div className="y3d-ctl flex flex-wrap items-center justify-center gap-1.5 mt-1">
        <button className={btn} onClick={() => setTarget([yaw + 45, pitch])} aria-label="Turn left">⟲</button>
        <button className={btn} onClick={() => setTarget([yaw - 45, pitch])} aria-label="Turn right">⟳</button>
        <button className={btn} onClick={() => setTarget(initialView)}>3D view</button>
        <button className={btn} onClick={() => setTarget([0, 88])}>Top view</button>
        <span className="text-[0.6875rem] text-muted ml-1">Drag the boat to turn it</span>
      </div>}
    </div>
  )
}
