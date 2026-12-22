// The waters of the game: a small archipelago, about 3 km across, laid out for play.
//
//   buildMap(world) → {
//     group                      everything solid (terrain, breakwaters, town, trees, far hills); add it to the scene
//     size                       side of the square of water worth sailing (m), centred on 0,0
//     heightAt(x, z)             ground height in metres (sea level 0; negative = seabed)
//     depthAt(x, z)              metres of water; ≤ 0 = land (breakwaters included)
//     depthTexture()             { texture, min:[x,z], size } : 256² float texture of depth (R), for the sea shader's shallows
//     places                     { id: { x, z, name, kind, heading? } }
//     spawn                      { x, z, heading } : just outside the harbour mouth
//     lanes                      [{ id, a:{x,z}, b:{x,z}, width }] : the shipping lane (ships run a → b and b → a)
//     rocks                      [{ x, z, r }] : rocks awash (drawn here; listed for collisions and for gulls)
//     courses                    { race: [placeId…], rally: [[{x,z},{x,z}] gates…] }
//     update(dt, t), dispose()
//   }
// Conventions as in docs/3d.md: metres, Y up, north = −Z, east = +X.
// Everything is analytic (heightAt is a pure function), so the chart, the sea's colour and the grounding test agree.
import * as THREE from 'three'
import { lighthouse, wreck, gulls, mark } from './things.js'

export const MAP_SIZE = 3400
const BASE = -32 // open-water seabed

// ---- noise -------------------------------------------------------------------------------------------------
const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s) }
function vnoise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf)
  const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1)
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v
}
const fbm = (x, y) => (vnoise(x, y) * 0.55 + vnoise(x * 2.1 + 7, y * 2.1 + 3) * 0.3 + vnoise(x * 4.3 + 1, y * 4.3 + 9) * 0.15) * 2 - 1 // −1..1
const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }

// ---- the lie of the land -----------------------------------------------------------------------------------
// Islands: ellipses (centre, radii to the shoreline, rotation, summit height).
const ISLANDS = [
  { id: 'holm', x: -150, z: 1330, rx: 980, rz: 420, rot: 0.05, h: 70 }, // home island, along the south
  { id: 'light', x: 180, z: -1180, rx: 200, rz: 140, rot: -0.3, h: 30 }, // lighthouse island, north
  { id: 'farland', x: 1560, z: 60, rx: 330, rz: 1250, rot: 0.04, h: 90 }, // long island down the east side
  { id: 'farN', x: 1330, z: -760, rx: 200, rz: 170, rot: 0.4, h: 45 }, // its north headland
  { id: 'farS', x: 1330, z: 760, rx: 210, rz: 170, rot: -0.4, h: 40 }, // its south headland
  { id: 'gull', x: -1260, z: -520, rx: 210, rz: 250, rot: 0.5, h: 42 }, // Gull Island, west
  { id: 'islet', x: -520, z: -1060, rx: 80, rz: 60, rot: 0.9, h: 14 }, // a stepping stone
]
// Bites taken out of the land (harbour basin, coves): inside them the bottom is `d` metres down.
const BASINS = [
  { id: 'harbour', x: -100, z: 1010, rx: 185, rz: 120, d: 6.5 },
  { id: 'village', x: 1295, z: 40, rx: 120, rz: 150, d: 5.5 },
  { id: 'cove', x: -1130, z: -400, rx: 95, rz: 85, d: 5 },
]
// Long shoals: a line with a crest depth (negative height), a half-width, and gaps.
const SHOALS = [
  { id: 'reef', a: [-900, -160], b: [520, -330], w: 55, top: -0.5, rough: 1.5, gaps: [{ t: 0.53, w: 75 }] }, // The Teeth; the gap is "the Gate"
  { id: 'bar', a: [-1220, 150], b: [-880, 560], w: 70, top: -0.9, rough: 0.35, gaps: [] }, // the sandbar
  // the Sound: two sandbanks with a 60 m channel between them, on the way from the Gate to Skerry Light (east of the straight line, which stays clear)
  { id: 'soundW', a: [265, -462], b: [180, -952], w: 22, top: -0.7, rough: 0.3, gaps: [] },
  { id: 'soundE', a: [355, -478], b: [270, -968], w: 22, top: -0.7, rough: 0.3, gaps: [] },
]
// Breakwaters: stone moles, 9 m wide. They close the harbour but for a 70 m mouth facing north.
const MOLES = [
  { a: [-300, 925], b: [-140, 868] }, // west arm
  { a: [110, 935], b: [-65, 868] }, // east arm
]
// Rocks awash, in scatters.
const ROCKS = []
const scatter = (cx, cz, n, spread, seed, rMin = 3, rMax = 8) => {
  for (let i = 0; i < n; i++) {
    const a = hash(seed + i, 1.3) * 6.283, d = Math.sqrt(hash(seed + i, 7.7)) * spread
    ROCKS.push({ x: cx + Math.cos(a) * d, z: cz + Math.sin(a) * d, r: rMin + hash(seed + i, 3.1) * (rMax - rMin) })
  }
}
scatter(-700, -760, 9, 210, 11) // the Rock Garden (rally course)
scatter(620, 420, 4, 110, 23) // off the race area
scatter(330, -1010, 3, 70, 31) // off the light
scatter(-1010, -130, 3, 60, 41)
scatter(900, -1050, 4, 120, 53)
for (let i = 0; i < 14; i++) { // teeth along the reef
  const t = (i + 0.5) / 14; if (Math.abs(t - 0.53) < 0.07) continue
  ROCKS.push({ x: -900 + 1420 * t + (hash(i, 61) - 0.5) * 50, z: -160 - 170 * t + (hash(i, 67) - 0.5) * 36, r: 4 + hash(i, 71) * 6 })
}

function segDist(px, pz, a, b) { // distance to a segment, and the position along it (0..1)
  const dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz
  const t = Math.min(1, Math.max(0, ((px - a[0]) * dx + (pz - a[1]) * dz) / l2))
  const qx = a[0] + dx * t - px, qz = a[1] + dz * t - pz
  return [Math.sqrt(qx * qx + qz * qz), t]
}
const ell = (o, x, z) => { // normalised distance from an ellipse's centre: 1 at its edge
  const dx = x - o.x, dz = z - o.z, c = Math.cos(o.rot || 0), s = Math.sin(o.rot || 0)
  const u = (dx * c + dz * s) / o.rx, v = (-dx * s + dz * c) / o.rz
  return Math.sqrt(u * u + v * v)
}

/** Ground height (m). Sea level is 0. */
export function heightAt(x, z) {
  const n = fbm(x / 260, z / 260), n2 = fbm(x / 70 + 5, z / 70 + 2)
  let h = BASE + 5 * n
  for (const o of ISLANDS) {
    const d = ell(o, x, z) * (1 + 0.16 * n + 0.05 * n2) // a wobbly coast
    if (d > 1.9) continue
    // a wide shelf under water, a beach at d = 1, then a rise to the summit
    const shelf = (1 - sstep(0.95, 1.9, d)) * (-BASE - 3) // lifts the bottom to −3 m near the shore
    const land = d < 1.05 ? Math.pow(1 - Math.min(1, d / 1.05), 1.25) * (o.h + 3) * (0.8 + 0.3 * n2) : 0
    h = Math.max(h, BASE + shelf + land)
  }
  for (const s of SHOALS) {
    const [d, t] = segDist(x, z, s.a, s.b)
    if (d > s.w * 3) continue
    let k = 1 - sstep(0.25, 3, d / s.w)
    for (const g of s.gaps) { const along = Math.abs(t - g.t) * Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]); k *= sstep(g.w * 0.45, g.w * 1.1, along) }
    h = Math.max(h, BASE + (s.top - BASE + s.rough * n2) * k)
  }
  for (const b of BASINS) {
    const d = ell(b, x, z)
    if (d < 1.25) h = h + (Math.min(h, -b.d) - h) * (1 - sstep(0.8, 1.25, d))
  }
  if (h > -9 && h < 0.4) { // approach channels: keep 7 m in the harbour mouth and the Gate
    const [dm] = segDist(x, z, [-100, 1000], [-100, 760]); if (dm < 60) h = Math.min(h, -7 + 7 * sstep(30, 60, dm))
  }
  return h
}
const moleDist = (x, z) => Math.min(segDist(x, z, MOLES[0].a, MOLES[0].b)[0], segDist(x, z, MOLES[1].a, MOLES[1].b)[0])
/** Metres of water; ≤ 0 on land, on the breakwaters and on a rock. */
export function depthAt(x, z) {
  if (moleDist(x, z) < 5.5) return -2
  for (const r of ROCKS) { const dx = x - r.x, dz = z - r.z; if (dx * dx + dz * dz < r.r * r.r) return -0.5 }
  return -heightAt(x, z)
}

export const PLACES = {
  harbour: { x: -100, z: 1010, name: 'Holm Harbour', kind: 'harbour', heading: 0 },
  mouth: { x: -102, z: 862, name: 'the harbour mouth', kind: 'gap', heading: 0 },
  fairway: { x: -100, z: 640, name: 'Fairway buoy', kind: 'mark' },
  outer: { x: 380, z: 300, name: 'Outer mark', kind: 'mark' },
  west: { x: -520, z: 260, name: 'West mark', kind: 'mark' },
  raceStart: { x: -160, z: 520, name: 'the start line', kind: 'line', heading: 0 },
  gate: { x: -147, z: -250, name: 'the Gate', kind: 'gap', heading: 0 }, // the gap in the reef
  reef: { x: 230, z: -295, name: 'the Teeth', kind: 'danger' },
  wreck: { x: 380, z: -400, name: 'the wreck', kind: 'landmark' },
  light: { x: 150, z: -1010, name: 'Skerry Light jetty', kind: 'jetty', heading: 0 }, // lee (south) side of the lighthouse island
  lighthouse: { x: 215, z: -1085, name: 'Skerry Light', kind: 'landmark' },
  village: { x: 1262, z: 40, name: 'Farland village', kind: 'harbour', heading: 90 },
  villageOff: { x: 1120, z: 40, name: 'off Farland village', kind: 'mark' },
  laneN: { x: 960, z: -1500, name: 'the lane, north', kind: 'lane' },
  laneS: { x: 960, z: 1500, name: 'the lane, south', kind: 'lane' },
  laneWest: { x: 790, z: 40, name: 'west edge of the lane', kind: 'mark' },
  cove: { x: -1100, z: -385, name: 'Quiet Cove', kind: 'anchorage', heading: 300 },
  gull: { x: -1260, z: -520, name: 'Gull Island', kind: 'landmark' },
  bar: { x: -1050, z: 355, name: 'the Bar', kind: 'danger' },
  garden: { x: -700, z: -760, name: 'the Rock Garden', kind: 'danger' },
  islet: { x: -520, z: -1060, name: 'Stepping Stone', kind: 'landmark' },
  north: { x: -200, z: -700, name: 'North mark', kind: 'mark' },
  // spots the later voyages use
  gullLee: { x: -940, z: -850, name: 'the lee of Gull Island', kind: 'mark' }, // 250 m off the north-east shore: in the island's shadow when the wind is south-west
  committee: { x: 6, z: 534, name: 'the committee boat', kind: 'mark' }, // 150 m north-east of the fairway buoy
  marigold: { x: 118, z: -80, name: 'the Marigold', kind: 'mark' }, // 200 m south of the Teeth, east of the Gate: upwind of the reef in a southerly
  pilot: { x: 1140, z: -400, name: 'the pilot cutter', kind: 'mark' }, // east of the shipping lane, level with the wreck
  soundS: { x: 310, z: -440, name: 'the Sound, south end', kind: 'gap', heading: 350 },
  soundN: { x: 225, z: -990, name: 'the Sound, north end', kind: 'gap', heading: 350 },
}
/** The Sound: a buoyed channel 60 m wide between two sandbanks. Buoyed for a vessel bound north to Skerry Light: red cans to port (west), green cones to starboard (east). */
export const SOUND = (() => {
  const a = { x: 310, z: -470 }, b = { x: 225, z: -960 }, L = Math.hypot(b.x - a.x, b.z - a.z), ux = (b.x - a.x) / L, uz = (b.z - a.z) / L
  const buoys = []
  for (let i = 0; i < 4; i++) { const t = i / 3, cx = a.x + (b.x - a.x) * t, cz = a.z + (b.z - a.z) * t; buoys.push({ x: cx + uz * 28, z: cz - ux * 28, side: 'port' }, { x: cx - uz * 28, z: cz + ux * 28, side: 'starboard' }) }
  return { a, b, width: 60, heading: 350, buoys }
})()
export const LANES = [{ id: 'lane', a: { x: 960, z: -1650 }, b: { x: 960, z: 1650 }, width: 230 }]
export const COURSES = {
  race: ['raceStart', 'outer', 'west', 'fairway', 'raceStart'], // a triangle off the harbour
  // gates through the Rock Garden: pairs of posts, to be taken in order
  rally: [
    [{ x: -470, z: -520 }, { x: -430, z: -560 }], [{ x: -560, z: -650 }, { x: -520, z: -700 }], [{ x: -700, z: -640 }, { x: -690, z: -700 }],
    [{ x: -830, z: -760 }, { x: -780, z: -800 }], [{ x: -760, z: -930 }, { x: -700, z: -930 }], [{ x: -560, z: -900 }, { x: -540, z: -960 }],
  ],
}

// ---- drawing it ----------------------------------------------------------------------------------------------
const C = (hex) => new THREE.Color(hex)
const SAND = C(0xf2dfa2), SANDWET = C(0xcdbf8c), GRASS = C(0x7cb24a), GRASS2 = C(0x55933c), ROCK = C(0x8f8474), ROCK2 = C(0x6c645a), BED = C(0x5aa9a6), CLIFF = C(0xa39b8a)

function terrain() {
  const N = 300, S = MAP_SIZE + 400, step = S / N, half = S / 2
  const H = new Float32Array((N + 1) * (N + 1))
  for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) H[j * (N + 1) + i] = heightAt(-half + i * step, -half + j * step)
  const pos = [], col = []
  const c = new THREE.Color()
  const shade = (h, slope, x, z) => {
    const n = vnoise(x / 23, z / 23)
    if (h < -0.2) c.copy(BED).lerp(SANDWET, sstep(-3, -0.2, h))
    else if (h < 1.6) c.copy(SANDWET).lerp(SAND, sstep(-0.2, 0.7, h))
    else if (slope > 1.0) c.copy(CLIFF).lerp(ROCK, n)
    else if (h > 46) c.copy(ROCK).lerp(ROCK2, n)
    else c.copy(GRASS).lerp(GRASS2, n).lerp(SAND, 1 - sstep(1.6, 3.4, h))
    return c
  }
  let slope = 0 // of the whole cell, so both its triangles take the same colour
  const tri = (ax, az, ah, bx, bz, bh, cx, cz, ch) => {
    const hm = (ah + bh + ch) / 3
    shade(hm, slope, (ax + bx + cx) / 3, (az + bz + cz) / 3)
    pos.push(ax, ah, az, bx, bh, bz, cx, ch, cz)
    for (let k = 0; k < 3; k++) col.push(c.r, c.g, c.b)
  }
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const a = H[j * (N + 1) + i], b = H[j * (N + 1) + i + 1], d = H[(j + 1) * (N + 1) + i], e = H[(j + 1) * (N + 1) + i + 1]
    if (Math.max(a, b, d, e) < -4.5) continue // deep water: nothing to draw
    const x0 = -half + i * step, z0 = -half + j * step, x1 = x0 + step, z1 = z0 + step
    slope = (Math.max(a, b, d, e) - Math.min(a, b, d, e)) / step
    if ((i + j) & 1) { tri(x0, z0, a, x0, z1, d, x1, z0, b); tri(x1, z0, b, x0, z1, d, x1, z1, e) }
    else { tri(x0, z0, a, x0, z1, d, x1, z1, e); tri(x0, z0, a, x1, z1, e, x1, z0, b) }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  g.computeVertexNormals()
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.95, metalness: 0 }))
  m.name = 'terrain'; m.receiveShadow = true
  return m
}

// One merged mesh out of many boxes/cones: [{ geo, matrix, color }]
function merged(parts, mat) {
  const pos = [], nor = [], col = []
  const v = new THREE.Vector3(), n = new THREE.Vector3(), nm = new THREE.Matrix3()
  for (const p of parts) {
    const g = p.geo.index ? p.geo.toNonIndexed() : p.geo
    const P = g.attributes.position, Nn = g.attributes.normal
    nm.getNormalMatrix(p.matrix)
    for (let i = 0; i < P.count; i++) {
      v.fromBufferAttribute(P, i).applyMatrix4(p.matrix); pos.push(v.x, v.y, v.z)
      n.fromBufferAttribute(Nn, i).applyMatrix3(nm).normalize(); nor.push(n.x, n.y, n.z)
      col.push(p.color.r, p.color.g, p.color.b)
    }
    if (g !== p.geo) g.dispose()
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  return new THREE.Mesh(g, mat)
}
const TRS = (x, y, z, ry = 0, sx = 1, sy = 1, sz = 1, rz = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, rz)), new THREE.Vector3(sx, sy, sz))

function builtThings() {
  const box = new THREE.BoxGeometry(1, 1, 1), roof = new THREE.ConeGeometry(0.75, 1, 4, 1), cyl = new THREE.CylinderGeometry(0.5, 0.5, 1, 7), rock = new THREE.DodecahedronGeometry(1, 0)
  roof.rotateY(Math.PI / 4)
  const parts = []
  // breakwaters: tumbled stone
  for (const m of MOLES) {
    const len = Math.hypot(m.b[0] - m.a[0], m.b[1] - m.a[1]), ang = Math.atan2(m.b[0] - m.a[0], m.b[1] - m.a[1])
    for (let s = 0; s <= len; s += 5.5) {
      const t = s / len, x = m.a[0] + (m.b[0] - m.a[0]) * t, z = m.a[1] + (m.b[1] - m.a[1]) * t
      for (let k = 0; k < 3; k++) {
        const ox = (hash(s, k) - 0.5) * 7, oz = (hash(k, s) - 0.5) * 5, r = 2.6 + hash(s + k, 9) * 1.8
        parts.push({ geo: rock, matrix: TRS(x + Math.cos(ang) * ox + Math.sin(ang) * oz, 0.4 + hash(s, k + 4) * 0.9, z - Math.sin(ang) * ox + Math.cos(ang) * oz, hash(k, s + 2) * 6, r, r * 0.7, r), color: C(hash(s, k + 8) > 0.5 ? 0x8b8a86 : 0x77767a) })
      }
    }
    // a little light on each mole head: red to port coming in, green to starboard
    const head = m.b, red = m === MOLES[1] // coming in from the north, the east arm is on your port hand
    parts.push({ geo: cyl, matrix: TRS(head[0], 4.2, head[1], 0, 1.3, 6, 1.3), color: C(red ? 0xc9342c : 0x2f8f57) })
    parts.push({ geo: roof, matrix: TRS(head[0], 8, head[1], 0, 1.6, 1.6, 1.6), color: C(0xf4efe2) })
  }
  // rocks awash
  for (const r of ROCKS) parts.push({ geo: rock, matrix: TRS(r.x, 0.1, r.z, hash(r.x, r.z) * 6, r.r, r.r * (0.5 + hash(r.z, r.x) * 0.45), r.r * 0.9), color: C(hash(r.x, 3) > 0.5 ? 0x5f5d5b : 0x4d4f52) })
  // houses: a harbour town round the basin, a fishing village in its cove
  const WALLS = [0xf3ead8, 0xe8d9bd, 0xf7f3ea, 0xd9c7a4, 0xe6b8a0], ROOFS = [0xb5533c, 0x9c4a3a, 0x6c7b8b, 0xc46a43]
  const town = (cx, cz, n, spread, seed, face) => {
    let made = 0
    for (let i = 0; i < n * 6 && made < n; i++) {
      const a = hash(seed, i) * 6.283, d = (0.5 + hash(i, seed) * 0.5) * spread
      const x = cx + Math.cos(a) * d * face[0], z = cz + Math.sin(a) * d * face[1], h = heightAt(x, z)
      if (h < 2.2 || h > 26) continue
      const w = 7 + hash(i, 5) * 5, dp = 6 + hash(i, 6) * 4, ht = 4.5 + hash(i, 7) * 3.5, ry = hash(i, 8) * 1.2
      parts.push({ geo: box, matrix: TRS(x, h + ht / 2 - 0.5, z, ry, w, ht, dp), color: C(WALLS[(i + seed) % WALLS.length]) })
      parts.push({ geo: roof, matrix: TRS(x, h + ht + 1.4, z, ry, w * 0.95, 3.2, dp * 0.95), color: C(ROOFS[(i * 3 + seed) % ROOFS.length]) })
      made++
    }
  }
  town(-100, 1120, 30, 260, 3, [1.4, 0.55])
  town(1400, 40, 18, 150, 9, [0.6, 1.5])
  // quays and piers: planks on piles
  const pier = (x0, z0, x1, z1, w = 5) => {
    const len = Math.hypot(x1 - x0, z1 - z0), ry = Math.atan2(x1 - x0, z1 - z0)
    parts.push({ geo: box, matrix: TRS((x0 + x1) / 2, 1.5, (z0 + z1) / 2, ry, w, 0.4, len), color: C(0xb48a5a) })
    for (let s = 0; s <= len; s += 8) for (const side of [-1, 1]) {
      const t = s / len, x = x0 + (x1 - x0) * t + Math.cos(ry) * side * w * 0.42, z = z0 + (z1 - z0) * t - Math.sin(ry) * side * w * 0.42
      parts.push({ geo: cyl, matrix: TRS(x, -1, z, 0, 0.7, 6, 0.7), color: C(0x6b5138) })
    }
  }
  pier(-100, 1118, -100, 1040); pier(-190, 1105, -190, 1050, 4); pier(-10, 1105, -10, 1050, 4) // harbour
  pier(1390, 40, 1300, 40, 5); pier(1375, -40, 1330, -40, 3.5) // village
  pier(150, -1058, 150, -1020, 4) // lighthouse jetty
  pier(-1178, -428, -1140, -408, 3) // cove landing
  const m = merged(parts, new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.9 }))
  m.name = 'built'; m.castShadow = true; m.receiveShadow = true
  ;[box, roof, cyl, rock].forEach((g) => g.dispose())
  return m
}

function trees() {
  const cone = new THREE.ConeGeometry(1, 2.4, 6, 1); cone.translate(0, 1.6, 0)
  const im = new THREE.InstancedMesh(cone, new THREE.MeshStandardMaterial({ flatShading: true, roughness: 1, color: 0xffffff }), 1400)
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), col = new THREE.Color()
  let n = 0
  for (let i = 0; i < 9000 && n < 1400; i++) {
    const x = (hash(i, 0.5) - 0.5) * (MAP_SIZE + 300), z = (hash(0.5, i) - 0.5) * (MAP_SIZE + 300)
    const h = heightAt(x, z)
    if (h < 4 || h > 44) continue
    if (vnoise(x / 140, z / 140) < 0.42) continue // woods, not a lawn of trees
    if (Math.abs(heightAt(x + 6, z) - h) > 4.5) continue
    const s = 3 + hash(i, 9) * 3.5
    m.compose(new THREE.Vector3(x, h - 0.4, z), q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), hash(i, 4) * 6), new THREE.Vector3(s, s * (1 + hash(i, 2) * 0.5), s))
    im.setMatrixAt(n, m); im.setColorAt(n, col.set(hash(i, 12) > 0.5 ? 0x2c6a44 : 0x3e7d3a)); n++
  }
  im.count = n; im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true
  im.name = 'trees'; im.castShadow = true
  return im
}

// Hills far beyond the playing water, so the horizon is never empty: flat, pale, fogged by distance.
function farHills() {
  const pos = []
  const ridge = (bearing, dist, width, height, seed) => {
    const a0 = bearing - width / 2, n = 14
    for (let i = 0; i < n; i++) {
      const a = (a0 + (width * i) / n) * Math.PI / 180, b = (a0 + (width * (i + 1)) / n) * Math.PI / 180
      const h0 = height * (0.35 + 0.65 * Math.sin((Math.PI * i) / n)) * (0.7 + 0.5 * hash(seed, i)), h1 = height * (0.35 + 0.65 * Math.sin((Math.PI * (i + 1)) / n)) * (0.7 + 0.5 * hash(seed, i + 1))
      const x0 = Math.sin(a) * dist, z0 = -Math.cos(a) * dist, x1 = Math.sin(b) * dist, z1 = -Math.cos(b) * dist
      pos.push(x0, -2, z0, x1, -2, z1, x1, h1, z1, x0, -2, z0, x1, h1, z1, x0, h0, z0)
    }
  }
  ridge(200, 5200, 70, 420, 1); ridge(95, 6200, 50, 520, 2); ridge(320, 6800, 60, 380, 3); ridge(20, 7400, 40, 300, 4); ridge(260, 6000, 34, 260, 5)
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0xa9bccb, fog: false, side: THREE.DoubleSide, transparent: true, opacity: 0.5, depthWrite: false, forceSinglePass: true }))
  m.name = 'far'; m.renderOrder = -5
  return m
}

// White water round every rock and along the reef crest: what tells you from a cockpit that there is no way through.
function breakers() {
  const pos = []
  const ring = (x, z, r0, r1, seed) => {
    const n = 12
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.283, b = ((i + 1) / n) * 6.283, k0 = 1 + (hash(seed, i) - 0.5) * 0.5, k1 = 1 + (hash(seed, (i + 1) % n) - 0.5) * 0.5
      const ax = x + Math.cos(a) * r0, az = z + Math.sin(a) * r0, bx = x + Math.cos(b) * r0, bz = z + Math.sin(b) * r0
      const cx = x + Math.cos(a) * r1 * k0, cz = z + Math.sin(a) * r1 * k0, dx = x + Math.cos(b) * r1 * k1, dz = z + Math.sin(b) * r1 * k1
      pos.push(ax, 0, az, cx, 0, cz, bx, 0, bz, bx, 0, bz, cx, 0, cz, dx, 0, dz)
    }
  }
  for (const r of ROCKS) ring(r.x, r.z, r.r * 0.6, r.r * 2.3 + 2, r.x)
  for (const s of SHOALS) { // patches of broken water along the crest
    const len = Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1])
    for (let d = 0; d < len; d += 26) {
      const t = d / len, x = s.a[0] + (s.b[0] - s.a[0]) * t + (hash(d, 1) - 0.5) * s.w * 0.7, z = s.a[1] + (s.b[1] - s.a[1]) * t + (hash(d, 2) - 0.5) * s.w * 0.7
      if (heightAt(x, z) > -1.6) ring(x, z, 0, 8 + hash(d, 3) * 10, d)
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true }))
  m.name = 'breakers'; m.position.y = 0.22; m.renderOrder = 2
  return m
}

// Spray thrown up where the swell breaks on rock and reef: puffs that leap and fall, seen from a mile off.
function spray() {
  const pos = [], ph = []
  const puff = (x, z, r, seed, n) => { for (let i = 0; i < n; i++) { const a = hash(seed, i) * 6.283, d = r * (0.5 + hash(i, seed) * 0.7); pos.push(x + Math.cos(a) * d, 0, z + Math.sin(a) * d); ph.push(hash(seed + i, 7) * 6.283, 0.6 + hash(seed, i + 9) * 0.8, 1.6 + r * 0.25 + hash(i, 3) * 2) } }
  for (const r of ROCKS) puff(r.x, r.z, r.r, r.x + r.z, 4)
  for (const s of SHOALS) {
    const len = Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1])
    for (let d = 0; d < len; d += 18) {
      const t = d / len, x = s.a[0] + (s.b[0] - s.a[0]) * t + (hash(d, 11) - 0.5) * s.w * 0.6, z = s.a[1] + (s.b[1] - s.a[1]) * t + (hash(d, 12) - 0.5) * s.w * 0.6
      if (heightAt(x, z) > -1.8) puff(x, z, 5, d + s.a[0], 2)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aPh', new THREE.Float32BufferAttribute(ph, 3))
  const m = new THREE.Points(g, new THREE.ShaderMaterial({
    uniforms: { uT: { value: 0 }, uH: { value: 800 } }, transparent: true, depthWrite: false,
    vertexShader: `attribute vec3 aPh; uniform float uT; uniform float uH; varying float vA;
      void main(){ float u = fract(uT * 0.22 * aPh.y + aPh.x); float up = sin(min(u * 2.2, 1.0) * 3.14159);
        vec3 p = position; p.y += 0.3 + up * aPh.z; vA = up * (1.0 - u * 0.4);
        vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp((2.2 + aPh.z * 1.5) * (0.6 + up) * uH / max(1.0, -mv.z), 2.0, 160.0); }`,
    fragmentShader: `varying float vA; void main(){ vec2 c = gl_PointCoord - 0.5; float d = length(c); float a = smoothstep(0.5, 0.12, d) * vA * 0.85; if (a < 0.01) discard; gl_FragColor = vec4(vec3(1.0), a); }`,
  }))
  m.name = 'spray'; m.frustumCulled = false; m.renderOrder = 3
  return m
}

let _depthTex = null
/** 256² float texture of water depth (metres, R channel; ≤ 0 on land) over the whole map, for the sea shader. */
export function depthTexture() {
  if (_depthTex) return _depthTex
  const N = 256, S = MAP_SIZE + 400, data = new Float32Array(N * N)
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) data[j * N + i] = -heightAt(-S / 2 + ((i + 0.5) / N) * S, -S / 2 + ((j + 0.5) / N) * S)
  const texture = new THREE.DataTexture(data, N, N, THREE.RedFormat, THREE.FloatType)
  texture.magFilter = texture.minFilter = THREE.LinearFilter; texture.wrapS = texture.wrapT = THREE.ClampToEdgeWrapping; texture.needsUpdate = true
  return (_depthTex = { texture, min: [-S / 2, -S / 2], size: S }) // uv = (xz − min) / size ; v runs with +z (south)
}

// ---- culling chunks: one big mesh of scenery becomes a grid of meshes (same material), so what is behind the camera is not drawn ----
const CHUNK = 5
function chunked(mesh, CHUNK = 5) {
  const src = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry
  const P = src.attributes.position, half = (MAP_SIZE + 400) / 2, cell = (MAP_SIZE + 400) / CHUNK
  const names = Object.keys(src.attributes), buckets = new Map()
  const key = (x, z) => Math.min(CHUNK - 1, Math.max(0, Math.floor((x + half) / cell))) + CHUNK * Math.min(CHUNK - 1, Math.max(0, Math.floor((z + half) / cell)))
  for (let i = 0; i < P.count; i += 3) {
    const k = key((P.getX(i) + P.getX(i + 1) + P.getX(i + 2)) / 3, (P.getZ(i) + P.getZ(i + 1) + P.getZ(i + 2)) / 3)
    let b = buckets.get(k); if (!b) buckets.set(k, (b = []))
    b.push(i)
  }
  const g = new THREE.Group(); g.name = mesh.name
  for (const tris of buckets.values()) {
    const geo = new THREE.BufferGeometry()
    for (const n of names) {
      const a = src.attributes[n], sz = a.itemSize, out = new Float32Array(tris.length * 3 * sz)
      let o = 0
      for (const i of tris) for (let v = 0; v < 3; v++) for (let c = 0; c < sz; c++) out[o++] = a.array[(i + v) * sz + c]
      geo.setAttribute(n, new THREE.BufferAttribute(out, sz, a.normalized))
    }
    geo.computeBoundingSphere()
    const m = new THREE.Mesh(geo, mesh.material)
    m.castShadow = mesh.castShadow; m.receiveShadow = mesh.receiveShadow; m.renderOrder = mesh.renderOrder
    g.add(m)
  }
  if (src !== mesh.geometry) src.dispose()
  mesh.geometry.dispose()
  return g
}
function chunkedInstances(im, thin, CHUNK = 5) {
  const half = (MAP_SIZE + 400) / 2, cell = (MAP_SIZE + 400) / CHUNK, buckets = new Map(), m4 = new THREE.Matrix4(), c = new THREE.Color()
  for (let i = 0; i < im.count; i++) {
    im.getMatrixAt(i, m4)
    const k = Math.min(CHUNK - 1, Math.max(0, Math.floor((m4.elements[12] + half) / cell))) + CHUNK * Math.min(CHUNK - 1, Math.max(0, Math.floor((m4.elements[14] + half) / cell)))
    let b = buckets.get(k); if (!b) buckets.set(k, (b = []))
    b.push(i)
  }
  const g = new THREE.Group(); g.name = im.name
  for (let list of buckets.values()) {
    if (thin) list = list.filter((_, n) => n % 2 === 0) // low picture quality: half the trees
    const part = new THREE.InstancedMesh(im.geometry, im.material, list.length)
    list.forEach((i, n) => { im.getMatrixAt(i, m4); part.setMatrixAt(n, m4); if (im.instanceColor) { im.getColorAt(i, c); part.setColorAt(n, c) } })
    part.instanceMatrix.needsUpdate = true; if (part.instanceColor) part.instanceColor.needsUpdate = true
    part.castShadow = im.castShadow; part.computeBoundingSphere()
    g.add(part)
  }
  return g
}

export function buildMap(world) {
  const group = new THREE.Group(); group.name = 'gamemap'
  const foam = breakers()
  const puffs = spray()
  const far = farHills(), _hz = new THREE.Color()
  const parts = [chunked(terrain()), chunked(builtThings(), 3), chunkedInstances(trees(), world?.qualityChoice === 'low', 3), far, foam, puffs]
  parts.forEach((p) => group.add(p))
  // fixtures: things that belong to the place (the game need not spawn them)
  const fixtures = []
  const fix = (thing, x, z, ry = 0, y = heightAt(x, z)) => { thing.group.position.set(x, Math.max(y, 0), z); thing.group.rotation.y = ry; group.add(thing.group); fixtures.push(thing); return thing }
  fix(lighthouse({ height: 28 }), PLACES.lighthouse.x, PLACES.lighthouse.z, 0.6)
  fix(wreck(), PLACES.wreck.x, PLACES.wreck.z, 0.8, 0)
  fix(gulls({ n: 11, r: 40 }), PLACES.reef.x, PLACES.reef.z, 0, 0) // gulls work the shallows: where they wheel, there is not much water
  fix(gulls({ n: 8, r: 34 }), PLACES.bar.x, PLACES.bar.z, 0, 0)
  fix(gulls({ n: 7, r: 30 }), -420, -215, 0, 0)
  for (const o of SOUND.buoys) fix(mark(o.side === 'port' ? { shape: 'can', colour: 'red', lit: true, seed: o.x } : { shape: 'cone', colour: 'green', lit: true, seed: o.x }), o.x, o.z, 0, 0)
  const ctx = { world }
  return {
    group, size: MAP_SIZE, heightAt, depthAt, depthTexture,
    places: PLACES, spawn: { x: -102, z: 800, heading: 0 }, lanes: LANES, sound: SOUND, rocks: ROCKS, courses: COURSES,
    islands: ISLANDS, shoals: SHOALS, moles: MOLES, // for the chart
    fixtures,
    update(dt, t) { for (const f of fixtures) f.update?.(dt, t, ctx); foam.material.opacity = 0.62 + 0.16 * Math.sin(t * 1.3); foam.position.y = 0.3 + 0.1 * Math.sin(t * 0.9); puffs.material.uniforms.uT.value = t; if (world.env?.haze) { far.material.color.copy(world.env.haze).lerp(_hz.set(0x3f5f86), 0.38); far.material.opacity = 0.8 * (1 - Math.min(1, (world.env.fogK || 0) * 2.5)); far.visible = far.material.opacity > 0.01 } puffs.material.uniforms.uH.value = world.renderer?.domElement?.height || 800 },
    dispose() {
      fixtures.forEach((f) => f.dispose?.())
      group.removeFromParent()
      parts.forEach((p) => p.traverse((o) => { o.geometry?.dispose(); o.material?.dispose?.() }))
      if (_depthTex) { _depthTex.texture.dispose(); _depthTex = null }
    },
  }
}
