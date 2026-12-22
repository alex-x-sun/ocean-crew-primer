// Props: everything on the water that is not the learner's boat: other vessels, buoys, the lifebuoy,
// fenders, mooring lines, the anchor and its chain, a person in the water, day shapes.
//
//   install(world) → world.props
//   const h = world.props.add(kind, opts)        → handle
//   h.object                                     THREE.Group
//   h.state                                      { x, z, heading, speed, … }  (speed in knots; a prop with speed moves along its heading)
//   h.set(partial, { dur = 0 }) → Promise        numbers tween (heading the short way round); other keys are applied at once
//   h.pos(out?)                                  world position
//   h.remove()
//   world.props.get(id) · world.props.all · world.props.clear()  (reset() = clear, called by world.reset())
//
// Kinds and their options (all take { id, x, z, heading, speed } unless they hang on the boat):
//   'yacht'      { moored: true (in harbour: sail cover, teak cockpit, sprayhood, no crew; cover: colour), tack: 'port' | 'starboard' (which side the wind is on: the boom and sails are on the other), hull: colour, loa = 11,
//                  sails: true, heel = 12, lights }                        set({ tack }) swings the boom across
//   'ship'       { loa = 200, hull: colour, lights, dayshape }             container ship with the bridge aft
//   'fishing'    { loa = 25, fishing: true (shows the two cones point to point), lights, trawling: false }
//   'motor'      { loa = 9, lights }                                       RIB-style motor boat, bow wave grows with speed
//   'buoy'       { type: 'port' | 'starboard' | 'north' | 'south' | 'east' | 'west' | 'safe' | 'danger' | 'yellow' }
//   'lifebuoy'   { at: 'a_lifebuoy' | Vector3 }   h.throwTo(Vector3, { secs = 1.1 }) → Promise: arcs, splashes, then floats there
//   'danbuoy'    { at | x, z }                    h.throwTo() as well
//   'fender'     { at: 'a_fender_p1' (hangs from that point on the boat), drop = 0.75, color }
//   'mooringLine'{ from: 'a_cleat_bow_p', to: 'dock:0' | Vector3, slack = 0.04, color }   follows boat and dock every frame; set({ slack })
//   'anchor'     { depth = 6, scope = 4, at = 'a_chain_exit', seabed: true }   anchor on the bottom up-wind, chain from the bow roller;
//                  set({ scope, depth }) is live; h.info → { length, lying, hanging, angle, holding, swing }
//                  set({ pull: 0..1 }) lifts chain off the bottom (a gust); set({ ax, az }) pins the anchor to that spot
//   'mob'        { x, z, color }                  a person floating in the HELP position; h.figure is the crew Figure (wave(), say() …)
//   'dayshape'   { shape: 'ball' | 'cone' | 'coneDown' | 'cylinder' | 'hourglass' | 'diamond', x, y, z, size = 0.6 }
// Vessels also take { dayshape } (hoisted forward) and { lights: true } (navigation lights with their true arcs: red and green
// sidelights, white stern light, white masthead light(s) on power-driven vessels, red-over-white / green-over-white when fishing;
// `lights: 'tricolour'` puts a yacht's three in one masthead lantern). h.seen() → names of the lights showing to the camera; h.aspect.
import * as THREE from 'three'
import { Rope, sagPath } from './rope.js'

const D2R = Math.PI / 180, KN = 0.5144, TAU = Math.PI * 2
const M = (color, rough = 0.7, metal = 0) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal })
const wrap180 = (a) => ((((a + 180) % 360) + 360) % 360) - 180
function add(parent, geo, mat, x = 0, y = 0, z = 0) { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; parent.add(m); return m }
const box = (p, w, h, d, mat, x, y, z) => add(p, new THREE.BoxGeometry(w, h, d), mat, x, y, z)
const cyl = (p, r0, r1, h, mat, x, y, z, seg = 14) => add(p, new THREE.CylinderGeometry(r0, r1, h, seg), mat, x, y, z)

/** A hull lofted from sections. Bow at -Z. Vertex colours: antifouling below the waterline, `color` above. */
function hullGeo({ L, B, D, F, color = 0xffffff, bottom = 0x8f2a22, bowAt = 0.42, bowPow = 1.7, stern = 0.75, n = 28, m = 9, sheer = 0.12, flare = 0.0, boxy = 0.5 }) {
  const pos = [], col = [], idx = []
  const cA = new THREE.Color(color), cB = new THREE.Color(bottom), c = new THREE.Color()
  const ring = 2 * m + 1
  for (let i = 0; i <= n; i++) {
    const t = i / n, z = (t - 0.5) * L
    let w = t < bowAt ? 1 - Math.pow(1 - t / bowAt, bowPow) : 1 - (1 - stern) * Math.pow((t - bowAt) / (1 - bowAt), 2.2)
    w = Math.max(0.012, w) * B / 2
    const d = D * Math.max(0.08, 1 - Math.pow(Math.abs(2 * t - 0.9) / 1.1, 3))
    const f = F * (1 + sheer * Math.pow(1 - t, 2) * 2)
    for (let j = -m; j <= m; j++) {
      const u = Math.abs(j) / m, s = Math.sign(j)
      const x = s * w * Math.pow(Math.sin(u * Math.PI / 2), boxy) * (1 + flare * u * u * (1 - t))
      const y = -d + (f + d) * Math.pow(1 - Math.cos(u * Math.PI / 2), 0.75)
      pos.push(x, y, z)
      c.copy(y < 0.02 * F ? cB : cA); col.push(c.r, c.g, c.b)
    }
  }
  for (let i = 0; i < n; i++) for (let j = 0; j < ring - 1; j++) { const a = i * ring + j, b = a + ring; idx.push(a, a + 1, b, a + 1, b + 1, b) }
  // deck and transom
  const base = pos.length / 3
  for (let i = 0; i <= n; i++) { const a = i * ring; pos.push(0, pos[(a + ring - 1) * 3 + 1], pos[a * 3 + 2]); col.push(cA.r * 0.9, cA.g * 0.9, cA.b * 0.9) }
  for (let i = 0; i < n; i++) { const l0 = i * ring, r0 = l0 + ring - 1, l1 = l0 + ring, r1 = r0 + ring, c0 = base + i, c1 = c0 + 1; idx.push(l0, c0, l1, l1, c0, c1, c0, r0, c1, c1, r0, r1) }
  const last = n * ring, tc = base + n
  for (let j = 0; j < ring - 1; j++) idx.push(last + j, tc, last + j + 1)
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx)
  g.computeVertexNormals()
  return g
}
const hullMat = () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, side: THREE.DoubleSide })

let glowTex = null
function glow(color, size) {
  if (!glowTex) {
    const c = document.createElement('canvas'); c.width = c.height = 64
    const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32)
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.18, 'rgba(255,255,255,.9)'); gr.addColorStop(0.45, 'rgba(255,255,255,.22)'); gr.addColorStop(1, 'rgba(255,255,255,0)')
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64)
    glowTex = new THREE.CanvasTexture(c)
  }
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false }))
  s.scale.setScalar(size); s.renderOrder = 20
  return s
}
let foamTex = null
function foam() {
  if (!foamTex) {
    const c = document.createElement('canvas'); c.width = 64; c.height = 128
    const g = c.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, 128)
    gr.addColorStop(0, 'rgba(255,255,255,.95)'); gr.addColorStop(0.3, 'rgba(255,255,255,.5)'); gr.addColorStop(1, 'rgba(255,255,255,0)')
    g.fillStyle = gr; g.beginPath(); g.moveTo(32, 0); g.lineTo(64, 128); g.lineTo(0, 128); g.fill()
    foamTex = new THREE.CanvasTexture(c)
  }
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: foamTex, transparent: true, depthWrite: false, opacity: 0.8 }))
  m.rotation.x = -Math.PI / 2; m.renderOrder = 3
  return m
}
// a day shape, black, about `s` across, centred on the origin
function dayShape(shape, s = 0.6) {
  const g = new THREE.Group(), k = M(0x111214, 0.8)
  const cone = (up, y) => { const c = add(g, new THREE.ConeGeometry(s / 2, s, 16), k, 0, y, 0); if (!up) c.rotation.x = Math.PI; return c }
  if (shape === 'ball') add(g, new THREE.SphereGeometry(s / 2, 16, 12), k)
  else if (shape === 'cone') cone(true, 0)
  else if (shape === 'coneDown') cone(false, 0)
  else if (shape === 'cylinder') add(g, new THREE.CylinderGeometry(s / 2, s / 2, s * 2, 16), k)
  else if (shape === 'hourglass') { cone(false, s / 2); cone(true, -s / 2) } // two cones, points together: fishing
  else if (shape === 'diamond') { cone(true, s / 2); cone(false, -s / 2) }
  return g
}

// ---------- builders: each returns { object, tick?(h, dt, t), keys?: { name: fn(h, value) }, size } ----------
function sailTri(a, b, c, belly, color) {
  // a curved triangular sail: a = tack, b = head, c = clew; belly pushes the middle to leeward (+X here)
  const n = 6, pos = [], idx = []
  for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) {
    const u = i / n, v = j / n, w = 1 - u - v
    const p = new THREE.Vector3().addScaledVector(a, w).addScaledVector(b, u).addScaledVector(c, v)
    p.x += belly * 27 * u * v * w + belly * 2.2 * v * w
    pos.push(p.x, p.y, p.z)
  }
  const id = (i, j) => { let k = 0; for (let q = 0; q < i; q++) k += n - q + 1; return k + j }
  for (let i = 0; i < n; i++) for (let j = 0; j < n - i; j++) { idx.push(id(i, j), id(i + 1, j), id(i, j + 1)); if (j < n - i - 1) idx.push(id(i + 1, j), id(i + 1, j + 1), id(i, j + 1)) }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals()
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color, roughness: 0.85, side: THREE.DoubleSide })); m.castShadow = true
  return m
}
function buildYacht(o) {
  const L = o.loa || 11, s = L / 11, g = new THREE.Group(), heelG = new THREE.Group(); g.add(heelG)
  add(heelG, hullGeo({ L, B: 3.6 * s, D: 0.55 * s, F: 1.05 * s, color: o.hull ?? 0xf4f1ea, bottom: 0x1c2f4f, stern: 0.82 }), hullMat())
  const white = M(0xf4f1ea, 0.5), dark = M(0x2a3038, 0.5)
  const cab = add(heelG, new THREE.CapsuleGeometry(0.85 * s, 3.2 * s, 6, 12), white, 0, 1.0 * s, -0.4 * s); cab.rotation.x = Math.PI / 2; cab.scale.set(1.25, 1, 0.5)
  box(heelG, 0.05, 0.25 * s, 2.6 * s, dark, 1.03 * s, 1.22 * s, -0.4 * s); box(heelG, 0.05, 0.25 * s, 2.6 * s, dark, -1.03 * s, 1.22 * s, -0.4 * s)
  add(heelG, new THREE.BoxGeometry(0.16 * s, 1.5 * s, 1.1 * s), dark, 0, -1.2 * s, 0.1 * s) // keel
  const mastZ = -1.0 * s, deck = 1.1 * s, H = 14.2 * s
  cyl(heelG, 0.07 * s, 0.09 * s, H, M(0xcfd4d8, 0.4, 0.6), 0, deck + H / 2, mastZ, 8)
  const rig = new THREE.Group(); heelG.add(rig) // everything that swings with the tack
  const boomG = new THREE.Group(); boomG.position.set(0, deck + 1.25 * s, mastZ); rig.add(boomG)
  const boom = cyl(boomG, 0.06 * s, 0.06 * s, 4.6 * s, M(0xcfd4d8, 0.4, 0.6), 0, 0, 2.3 * s, 8); boom.rotation.x = Math.PI / 2
  const main = sailTri(new THREE.Vector3(0, 0.1 * s, 0.08), new THREE.Vector3(0, H - 1.5 * s, 0.05), new THREE.Vector3(0, 0.1 * s, 4.5 * s), 0.1 * s, o.sailColor ?? 0xf8f6f0); boomG.add(main)
  const jib = sailTri(new THREE.Vector3(0, deck + 0.3 * s, -5.2 * s), new THREE.Vector3(0, deck + H * 0.92, mastZ - 0.15), new THREE.Vector3(0, deck + 0.9 * s, mastZ + 0.9 * s), 0.14 * s, o.sailColor ?? 0xf8f6f0); rig.add(jib)
  const stay = (x0, y0, z0, x1, y1, z1) => { const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(x0, y0, z0), new THREE.Vector3(x1, y1, z1)]), new THREE.LineBasicMaterial({ color: 0x5c6268 })); heelG.add(l) }
  stay(0, deck + H, mastZ, 0, deck + 0.2, -5.3 * s); stay(0, deck + H, mastZ, 0, deck + 0.1, 5.2 * s); stay(0, deck + H * 0.6, mastZ, 1.7 * s, deck, mastZ + 0.3); stay(0, deck + H * 0.6, mastZ, -1.7 * s, deck, mastZ + 0.3)
  if (o.sails === false) { main.visible = jib.visible = false }
  if (o.moored) {
    // put to bed in harbour: sail cover along the boom, a teak cockpit, a sprayhood, a coloured stripe, nobody at the helm
    const cover = M(o.cover ?? 0x1f3a5c, 0.85), teak = M(0xb08a5a, 0.9)
    const sc = add(boomG, new THREE.CapsuleGeometry(0.2 * s, 3.9 * s, 4, 10), cover, 0, 0.18 * s, 2.3 * s); sc.rotation.x = Math.PI / 2; sc.scale.y = 1.25
    box(heelG, 1.7 * s, 0.06, 2.5 * s, teak, 0, 1.08 * s, 3.3 * s)
    box(heelG, 2.3 * s, 0.05, 0.9 * s, teak, 0, 1.0 * s, 5.0 * s)
    const hood = add(heelG, new THREE.SphereGeometry(1.05 * s, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), cover, 0, 1.25 * s, 1.75 * s); hood.scale.set(1, 0.75, 0.8)
    box(heelG, 0.04, 0.16 * s, L * 0.62, cover, 1.72 * s, 0.82 * s, 0.3 * s); box(heelG, 0.04, 0.16 * s, L * 0.62, cover, -1.72 * s, 0.82 * s, 0.3 * s)
    boomG.rotation.y = 0
  } else add(heelG, new THREE.CapsuleGeometry(0.2 * s, 0.6 * s, 4, 8), M(0xd9482b), 0.3 * s, 1.9 * s, 4.0 * s) // a crew dot at the helm makes the scale readable
  const st = { side: o.tack === 'starboard' ? 1 : -1, k: o.tack === 'starboard' ? 1 : -1 } // side: +1 = wind over starboard, sails to port
  const heelMax = (o.heel ?? 12) * D2R
  const apply = () => {
    // wind over port (k = -1): boom and sails out to starboard (+X), and she heels to starboard. The rig is built for that and mirrored for the other tack.
    rig.scale.x = -st.k; boomG.rotation.y = o.moored ? 0 : 0.3
    heelG.rotation.z = st.k * heelMax * (o.sails === false ? 0 : 1)
  }
  apply()
  return {
    object: g, size: L, mast: [0, deck + H, mastZ], shapeAt: [0, deck + H * 0.45, -3.2 * s], lightY: deck + 0.8 * s, half: L / 2, beam: 1.8 * s, power: false,
    tick(h, dt) { if (st.k !== st.side) { st.k += Math.sign(st.side - st.k) * Math.min(Math.abs(st.side - st.k), dt * 2.2); apply() } },
    keys: { tack(h, v) { st.side = v === 'starboard' ? 1 : -1 } },
  }
}
function buildShip(o) {
  const L = o.loa || 200, s = L / 200, g = new THREE.Group()
  add(g, hullGeo({ L, B: 32 * s, D: 11 * s, F: 9 * s, color: o.hull ?? 0x1f3a5c, bottom: 0x8f2a22, bowAt: 0.16, bowPow: 1.5, stern: 0.9, sheer: 0.25, flare: 0.25, boxy: 0.3, n: 36 }), hullMat())
  const white = M(0xf1efe9, 0.6), dark = M(0x22262b, 0.5)
  box(g, 30 * s, 0.6 * s, L * 0.9, M(0x7a2f28, 0.8), 0, 9.2 * s, 2 * s) // deck
  // containers: bays of stacks in a few liveries
  const cols = [0xb5432f, 0x2f6f9f, 0xd9a02b, 0x3f7f55, 0x8c8f93, 0x1f3a5c, 0xc9c5bb].map((c) => M(c, 0.8))
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  for (let bay = 0; bay < 11; bay++) {
    const z = (-0.38 + bay * 0.062) * L
    if (bay === 8) continue
    for (let row = -3; row <= 3; row++) {
      const hgt = 2 + Math.floor(rnd() * 3.2)
      for (let t = 0; t < hgt; t++) box(g, 3.9 * s, 2.55 * s, 11.6 * s, cols[Math.floor(rnd() * cols.length)], row * 4.05 * s, (10.9 + t * 2.6) * s, z)
    }
  }
  // superstructure aft, bridge wings, funnel, masts
  const bz = 0.33 * L
  box(g, 26 * s, 17 * s, 13 * s, white, 0, 18 * s, bz)
  box(g, 36 * s, 3.2 * s, 9 * s, white, 0, 28 * s, bz - 1 * s)
  box(g, 36.2 * s, 1.1 * s, 0.2, dark, 0, 28.4 * s, bz - 5.5 * s); box(g, 26.2 * s, 0.7 * s, 0.2, dark, 0, 22 * s, bz - 6.5 * s); box(g, 26.2 * s, 0.7 * s, 0.2, dark, 0, 18 * s, bz - 6.5 * s)
  box(g, 7 * s, 9 * s, 8 * s, M(0x1f3a5c), 0, 31 * s, bz + 9 * s); box(g, 7.1 * s, 1.6 * s, 8.1 * s, M(0xf1efe9), 0, 33 * s, bz + 9 * s)
  cyl(g, 0.5 * s, 0.6 * s, 9 * s, white, 0, 34 * s, bz - 1 * s)
  cyl(g, 0.5 * s, 0.7 * s, 14 * s, white, 0, 16.5 * s, -0.45 * L)
  // bow wave
  const fw = foam(); fw.scale.set(46 * s, 60 * s, 1); fw.position.set(0, 0.25, -L * 0.5 + 24 * s); g.add(fw)
  const wake = foam(); wake.scale.set(30 * s, 110 * s, 1); wake.position.set(0, 0.25, L * 0.5 + 50 * s); g.add(wake)
  return {
    object: g, size: L, shapeAt: [0, 26 * s, -0.45 * L], half: L / 2, beam: 16 * s, power: true, bob: 0.05,
    lights: { fwdMast: [0, 24 * s, -0.45 * L], aftMast: [0, 39 * s, bz - 1 * s], sideY: 28 * s, sideZ: bz - 2 * s, sternY: 12 * s },
    tick(h) { const k = Math.min(1, Math.abs(h.state.speed) / 14); fw.material.opacity = 0.75 * k; wake.material.opacity = 0.6 * k; fw.visible = wake.visible = k > 0.02 },
  }
}
function buildFishing(o) {
  const L = o.loa || 25, s = L / 25, g = new THREE.Group()
  add(g, hullGeo({ L, B: 7.4 * s, D: 2.6 * s, F: 2.6 * s, color: o.hull ?? 0x1f5a4a, bottom: 0x7d241d, bowAt: 0.3, stern: 0.85, sheer: 0.5, flare: 0.25, boxy: 0.45 }), hullMat())
  const white = M(0xf1efe9, 0.6), dark = M(0x22262b, 0.5), rust = M(0xd9742b, 0.7), steel = M(0x8c8f93, 0.6, 0.4)
  box(g, 6.6 * s, 0.25 * s, L * 0.86, M(0x6b5a44, 0.9), 0, 2.7 * s, 0.6 * s)
  box(g, 4.6 * s, 2.6 * s, 4.6 * s, white, 0, 4.1 * s, -4.2 * s) // wheelhouse forward
  box(g, 4.7 * s, 0.8 * s, 0.1, dark, 0, 4.7 * s, -6.55 * s); box(g, 0.1, 0.8 * s, 3.6 * s, dark, 2.33 * s, 4.7 * s, -4.4 * s); box(g, 0.1, 0.8 * s, 3.6 * s, dark, -2.33 * s, 4.7 * s, -4.4 * s)
  box(g, 5 * s, 0.25 * s, 5 * s, rust, 0, 5.5 * s, -4.2 * s)
  cyl(g, 0.13 * s, 0.16 * s, 7 * s, steel, 0, 9 * s, -3.2 * s)
  const bm = cyl(g, 0.09 * s, 0.09 * s, 8 * s, steel, 0, 8.2 * s, 0.4 * s); bm.rotation.x = 1.15
  // stern gantry and net drum
  for (const x of [-2.6, 2.6]) { const p = cyl(g, 0.16 * s, 0.16 * s, 5.2 * s, rust, x * s, 5.2 * s, 9.6 * s); p.rotation.x = -0.18 }
  box(g, 5.6 * s, 0.35 * s, 0.35 * s, rust, 0, 7.75 * s, 10.05 * s)
  const drum = cyl(g, 0.9 * s, 0.9 * s, 3.4 * s, M(0x2f6f9f, 0.9), 0, 3.7 * s, 6.4 * s); drum.rotation.z = Math.PI / 2
  for (const x of [-1.8, 1.8]) { const f = cyl(g, 1.1 * s, 1.1 * s, 0.12 * s, steel, x * s, 3.7 * s, 6.4 * s, 16); f.rotation.z = Math.PI / 2 }
  for (let i = 0; i < 5; i++) add(g, new THREE.SphereGeometry(0.32 * s, 10, 8), M(0xf07a1a), (-1.6 + i * 0.8) * s, 3.2 * s, 9.2 * s) // floats
  const wake = foam(); wake.scale.set(9 * s, 26 * s, 1); wake.position.set(0, 0.2, L * 0.5 + 11 * s); g.add(wake)
  return {
    object: g, size: L, shapeAt: [0, 10.4 * s, -3.2 * s], shapeSize: 0.9 * s, half: L / 2, beam: 3.7 * s, power: true, bob: 0.6, fishing: o.fishing !== false, trawling: !!o.trawling,
    lights: { fwdMast: [0, 12.3 * s, -3.2 * s], sideY: 5.6 * s, sideZ: -4.2 * s, sternY: 3.4 * s },
    tick(h) { const k = Math.min(1, Math.abs(h.state.speed) / 8); wake.material.opacity = 0.6 * k; wake.visible = k > 0.02 },
  }
}
function buildMotor(o) {
  const L = o.loa || 9, s = L / 9, g = new THREE.Group(), tilt = new THREE.Group(); g.add(tilt)
  add(tilt, hullGeo({ L, B: 2.7 * s, D: 0.45 * s, F: 0.7 * s, color: 0x2a3038, bottom: 0x2a3038, bowAt: 0.4, stern: 0.95, sheer: 0.4 }), hullMat())
  const tube = M(0x9aa0a6, 0.75), white = M(0xf1efe9, 0.5)
  for (const x of [-1, 1]) { const t = add(tilt, new THREE.CapsuleGeometry(0.33 * s, L * 0.6, 6, 12), tube, x * 1.18 * s, 0.75 * s, 0.9 * s); t.rotation.x = Math.PI / 2 }
  for (const x of [-1, 1]) { const t = add(tilt, new THREE.CapsuleGeometry(0.31 * s, 2.6 * s, 6, 12), tube, x * 0.62 * s, 0.8 * s, -3.0 * s); t.rotation.x = Math.PI / 2; t.rotation.z = 0; t.rotation.y = -x * 0.42 }
  box(tilt, 1.2 * s, 1.1 * s, 0.9 * s, white, 0, 1.25 * s, 0.3 * s); box(tilt, 1.25 * s, 0.5 * s, 0.06, M(0x22262b, 0.2), 0, 2.0 * s, -0.1 * s)
  box(tilt, 1.9 * s, 0.1 * s, 1.5 * s, white, 0, 2.5 * s, 0.6 * s); for (const [x, z] of [[-0.9, 0], [0.9, 0], [-0.9, 1.2], [0.9, 1.2]]) cyl(tilt, 0.035 * s, 0.035 * s, 1.75 * s, tube, x * s, 1.6 * s, z * s, 6)
  add(tilt, new THREE.CapsuleGeometry(0.2 * s, 0.55 * s, 4, 8), M(0xf2c230), 0, 1.55 * s, 1.0 * s)
  for (const x of [-0.4, 0.4]) box(tilt, 0.42 * s, 1.0 * s, 0.6 * s, M(0x15171a, 0.4), x * s, 0.95 * s, 4.6 * s)
  const bw = [foam(), foam()]
  bw.forEach((f, i) => { f.scale.set(2.2 * s, 7 * s, 1); f.position.set((i ? 1 : -1) * 1.5 * s, 0.12, 0.6 * s); f.rotation.z = (i ? -1 : 1) * 0.35; g.add(f) })
  const wake = foam(); wake.scale.set(3.4 * s, 16 * s, 1); wake.position.set(0, 0.12, L * 0.5 + 7 * s); g.add(wake)
  return {
    object: g, size: L, shapeAt: [0, 3.2 * s, 0], half: L / 2, beam: 1.4 * s, power: true, bob: 1,
    lights: { fwdMast: [0, 3.0 * s, 0.6 * s], sideY: 1.2 * s, sideZ: -2.6 * s, sternY: 1.2 * s },
    tick(h) { const k = Math.min(1, Math.abs(h.state.speed) / 22); tilt.rotation.x = k * 0.1; tilt.position.y = k * 0.18 * s; for (const f of [...bw, wake]) { f.material.opacity = 0.85 * k; f.visible = k > 0.03 } },
  }
}
function buildBuoy(o) {
  const g = new THREE.Group(), type = o.type || 'port'
  const R = 0xc8102e, G = 0x2f8a43, Y = 0xf2c230, K = 0x15171a
  const band = (c, y0, y1, r0 = 0.55, r1 = 0.55) => cyl(g, r1, r0, y1 - y0, M(c, 0.6), 0, (y0 + y1) / 2, 0, 16)
  const pole = (c = K) => cyl(g, 0.05, 0.05, 1.5, M(c), 0, 3.0, 0, 8)
  const cone = (up, y) => { const c = add(g, new THREE.ConeGeometry(0.34, 0.6, 12), M(K), 0, y, 0); if (!up) c.rotation.x = Math.PI }
  cyl(g, 0.9, 0.9, 0.5, M(0x3a3d40, 0.8), 0, -0.1, 0, 18) // float
  if (type === 'port') { band(R, 0.1, 2.2, 0.6, 0.6) } // red can
  else if (type === 'starboard') { band(G, 0.1, 0.9, 0.7, 0.62); add(g, new THREE.ConeGeometry(0.62, 1.5, 16), M(G, 0.6), 0, 1.65, 0) } // green cone
  else if (type === 'safe') { band(R, 0.1, 0.9); band(0xf4f1ea, 0.9, 1.6, 0.55, 0.45); band(R, 1.6, 2.3, 0.45, 0.35); pole(R); add(g, new THREE.SphereGeometry(0.28, 12, 10), M(R), 0, 3.9, 0) }
  else if (type === 'danger') { band(K, 0.1, 0.9); band(R, 0.9, 1.6, 0.55, 0.45); band(K, 1.6, 2.3, 0.45, 0.35); pole(); add(g, new THREE.SphereGeometry(0.26, 12, 10), M(K), 0, 3.55, 0); add(g, new THREE.SphereGeometry(0.26, 12, 10), M(K), 0, 4.15, 0) }
  else if (type === 'yellow') { band(Y, 0.1, 2.0, 0.6, 0.5) }
  else {
    // cardinals: north black over yellow (cones up), south yellow over black (cones down), east black-yellow-black (base to base), west yellow-black-yellow (point to point)
    const bands = { north: [Y, K, K], south: [K, Y, Y], east: [K, Y, K], west: [Y, K, Y] }[type] || [Y, K, K]
    band(bands[0], 0.1, 0.9); band(bands[1], 0.9, 1.6, 0.55, 0.45); band(bands[2], 1.6, 2.3, 0.45, 0.35); pole()
    const ups = { north: [true, true], south: [false, false], east: [false, true], west: [true, false] }[type] || [true, true]
    cone(ups[0], 3.5); cone(ups[1], 4.15)
  }
  return { object: g, size: 3, bob: 1, lean: 0.12 }
}
function buildLifebuoy() {
  const g = new THREE.Group(), spin = new THREE.Group(); g.add(spin)
  const shoe = add(spin, new THREE.TorusGeometry(0.27, 0.085, 10, 28, Math.PI * 1.55), M(0xf5c518, 0.6)); shoe.rotation.z = Math.PI * 0.725; shoe.scale.set(1, 1.15, 1)
  for (const a of [0.9, 2.2, 4.1, 5.4]) { const t = add(spin, new THREE.TorusGeometry(0.087, 0.012, 6, 14), M(0xdfe3e6, 0.3)); t.position.set(Math.cos(a) * 0.27, Math.sin(a) * 0.31, 0); t.rotation.y = Math.PI / 2; t.rotation.x = -a }
  const lamp = add(spin, new THREE.CylinderGeometry(0.03, 0.03, 0.22, 8), M(0xf07a1a), 0.3, 0.38, 0)
  const bulb = glow(0xffffff, 0.5); bulb.position.set(0.3, 0.52, 0); spin.add(bulb); bulb.visible = false
  return {
    object: g, size: 0.7, bob: 1, spin,
    tick(h, dt, t) {
      if (h.afloat) { spin.rotation.x = -Math.PI / 2 + Math.sin(t * 1.7) * 0.08; bulb.visible = Math.sin(t * 7) > 0.3; bulb.position.set(0.3, 0, 0.25) } else if (!h.flying) spin.rotation.x = 0
    },
  }
}
function buildDanbuoy() {
  const g = new THREE.Group(), lean = new THREE.Group(); g.add(lean)
  cyl(lean, 0.02, 0.02, 3.0, M(0xf4f1ea), 0, 0.9, 0, 8)
  add(lean, new THREE.CapsuleGeometry(0.11, 0.35, 4, 10), M(0xf07a1a), 0, 0.05, 0)
  cyl(lean, 0.05, 0.05, 0.25, M(0x3a3d40), 0, -0.55, 0, 8)
  const flag = add(lean, new THREE.PlaneGeometry(0.42, 0.3), new THREE.MeshStandardMaterial({ color: 0xf07a1a, side: THREE.DoubleSide, roughness: 0.8 }), 0.22, 2.2, 0)
  return { object: g, size: 3, bob: 1, tick(h, dt, t) { if (h.afloat) { lean.rotation.z = Math.sin(t * 1.3) * 0.12; lean.rotation.x = Math.cos(t * 1.1) * 0.1 } flag.rotation.y = Math.sin(t * 6) * 0.3 } }
}

export function install(world) {
  const all = new Map()
  let n = 0
  const sea = (x, z, t) => (typeof world.env?.seaHeight === 'function' ? world.env.seaHeight(x, z, t) : 0)
  const boatAnchor = (name) => { const p = world.boat?.anchor?.(name); return p ? new THREE.Vector3().copy(p) : null }
  const boatFrame = () => world.boat?.inner || world.boat?.group || null
  const windFrom = () => new THREE.Vector3(Math.sin(world.wind.from * D2R), 0, -Math.cos(world.wind.from * D2R))

  class Handle {
    constructor(kind, built, o) {
      this.kind = kind; this.id = o.id || kind + ++n; this.b = built; this.object = built.object; this.object.name = 'prop:' + this.id
      this.state = { x: o.x ?? 0, z: o.z ?? 0, heading: o.heading ?? 0, speed: o.speed ?? 0 }
      this.floats = true; this.tweens = []
      for (const k in built.keys || {}) if (o[k] != null) this.state[k] = o[k]
    }
    pos(out = new THREE.Vector3()) { return this.object.getWorldPosition(out) }
    set(p = {}, { dur = 0 } = {}) {
      const s = this.state, num = {}
      for (const k in p) {
        if (this.b.keys?.[k] && typeof p[k] !== 'number') { s[k] = p[k]; this.b.keys[k](this, p[k]) } else if (typeof p[k] === 'number' && dur > 0) num[k] = p[k]
        else { s[k] = p[k]; this.b.keys?.[k]?.(this, p[k]) }
      }
      if (!Object.keys(num).length) { this._sync(0, world.time); return Promise.resolve() }
      const from = {}
      for (const k in num) { from[k] = s[k] ?? 0; if (k === 'heading') num[k] = from[k] + wrap180(num[k] - from[k]) }
      return new Promise((res) => this.tweens.push({ from, to: num, t: 0, dur, res }))
    }
    _tick(dt, t) {
      const s = this.state
      for (const tw of [...this.tweens]) {
        tw.t = Math.min(1, tw.t + dt / tw.dur)
        const e = tw.t < 0.5 ? 2 * tw.t * tw.t : 1 - Math.pow(-2 * tw.t + 2, 2) / 2
        for (const k in tw.to) { s[k] = tw.from[k] + (tw.to[k] - tw.from[k]) * e; this.b.keys?.[k]?.(this, s[k]) }
        if (tw.t >= 1) { this.tweens.splice(this.tweens.indexOf(tw), 1); tw.res() }
      }
      if (s.speed && !this.fixed) { const v = s.speed * KN * dt; s.x += Math.sin(s.heading * D2R) * v; s.z -= Math.cos(s.heading * D2R) * v }
      this._sync(dt, t)
    }
    _sync(dt, t) {
      const s = this.state, o = this.object, b = this.b
      if (this.custom) { this.custom(dt, t); return }
      if (this.flying) return
      if (this.onBoat) { b.tick?.(this, dt, t); return }
      o.position.x = s.x; o.position.z = s.z; o.rotation.y = -s.heading * D2R
      if (this.floats) {
        const k = b.bob ?? Math.min(1, 6 / (b.size || 6))
        o.position.y = sea(s.x, s.z, t) * k + (s.y || 0)
        if (b.half && k > 0.02) {
          // pitch and roll from the water under bow, stern and beam
          const fx = Math.sin(s.heading * D2R), fz = -Math.cos(s.heading * D2R), q = b.half * 0.7, w = b.beam || 1
          const pitch = Math.atan2(sea(s.x + fx * q, s.z + fz * q, t) - sea(s.x - fx * q, s.z - fz * q, t), 2 * q)
          const roll = Math.atan2(sea(s.x - fz * w, s.z + fx * w, t) - sea(s.x + fz * w, s.z - fx * w, t), 2 * w)
          o.rotation.x = pitch * k; o.rotation.z = roll * k * 0.8; o.rotation.order = 'YXZ'
        } else if (b.lean) { o.rotation.x = Math.sin(t * 1.1 + s.x) * b.lean; o.rotation.z = Math.cos(t * 0.9 + s.z) * b.lean }
      }
      b.tick?.(this, dt, t)
      if (this.navLights) this._lights()
    }
    // navigation lights: each shows only inside its arc, judged from where the camera is
    _lights() {
      const o = this.object, cam = world.camera.position
      const rel = wrap180(Math.atan2(cam.x - o.position.x, -(cam.z - o.position.z)) / D2R - this.state.heading) // bearing of the viewer from the vessel's bow, + = starboard side
      const dist = cam.distanceTo(o.position), sz = THREE.MathUtils.clamp(dist * 0.02, 0.5, 30)
      for (const l of this.navLights) { l.sprite.visible = l.arc(rel); l.sprite.scale.setScalar(sz * l.k) }
      this.aspect = rel // where the viewer is, seen from her bow (+ = on her starboard side); h.seen() names the lights showing
    }
    seen() { return this.navLights ? this.navLights.filter((l) => l.sprite.visible).map((l) => l.name) : [] }
    throwTo(target, { secs = 1.1 } = {}) {
      const o = this.object
      const a = o.getWorldPosition(new THREE.Vector3()), b = target.clone ? target.clone() : new THREE.Vector3(...target)
      world.scene.attach(o); this.onBoat = false; this.flying = true; this.afloat = false
      let k = 0
      const spin = this.b.spin
      return new Promise((res) => {
        this.custom = (dt, t) => {
          k = Math.min(1, k + dt / secs)
          const y1 = sea(b.x, b.z, t)
          o.position.lerpVectors(a, new THREE.Vector3(b.x, y1, b.z), k); o.position.y += Math.sin(k * Math.PI) * (2 + a.distanceTo(b) * 0.18)
          o.rotation.set(0, 0, 0); if (spin) { spin.rotation.x = -k * Math.PI * 2.5; spin.rotation.z = k * 3 }
          if (k >= 1) {
            this.custom = null; this.flying = false; this.afloat = true; this.floats = true
            this.state.x = b.x; this.state.z = b.z; this.state.speed = 0; if (spin) spin.rotation.set(-Math.PI / 2, 0, 0)
            splash(b.x, b.z); res()
          }
        }
      })
    }
    remove() {
      this.dispose?.()
      this.tweens.forEach((t) => t.res()); this.tweens = []
      this.object.removeFromParent()
      this.object.traverse((m) => { if (m.isMesh || m.isLine) m.geometry.dispose() })
      if (all.get(this.id) === this) all.delete(this.id)
    }
  }

  // a ring of white water where something lands
  const splashes = []
  function splash(x, z) {
    const m = new THREE.Mesh(new THREE.RingGeometry(0.75, 1, 28), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide }))
    m.rotation.x = -Math.PI / 2; m.position.set(x, sea(x, z, world.time) + 0.06, z); m.renderOrder = 4
    world.scene.add(m); splashes.push({ m, t: 0 })
  }

  function vesselExtras(h, o) {
    const b = h.b
    if (o.dayshape || b.fishing) {
      const sh = dayShape(o.dayshape || 'hourglass', b.shapeSize || Math.max(0.6, b.size * 0.014))
      sh.position.set(...b.shapeAt); h.object.add(sh); h.shape = sh
    }
    if (o.lights) {
      const L = b.lights || { sideY: b.lightY, sideZ: -b.half * 0.5, sternY: b.lightY }
      const mk = (color, p, arc, k = 1) => { const sp = glow(color, 1); sp.position.set(...p); h.object.add(sp); return { sprite: sp, arc, k } }
      const hb = (b.beam || 1) * 1.12 + 0.3 // just outboard, so the hull does not hide them
      // { lights: 'tricolour' }: a small yacht under sail may carry all three in one lantern at the masthead instead
      const tri = o.lights === 'tricolour' ? (b.mast ? [b.mast[0], b.mast[1] + 0.25, b.mast[2]] : [0, 15.3 * ((o.loa || 11) / 11), -1.0 * ((o.loa || 11) / 11)]) : null
      h.navLights = [
        mk(0xff2a1a, tri || [-hb, L.sideY, L.sideZ], (r) => r <= 2.5 && r >= -112.5),       // port: red, from dead ahead to 22.5° abaft the port beam
        mk(0x22ff66, tri || [hb, L.sideY, L.sideZ], (r) => r >= -2.5 && r <= 112.5),        // starboard: green
        mk(0xffffff, tri || [0, L.sternY, b.half * 0.98], (r) => Math.abs(r) >= 112.5),     // stern: white, 135° astern
      ]
      h.navLights[0].name = 'red'; h.navLights[1].name = 'green'; h.navLights[2].name = 'stern'
      if (b.power && !b.fishing) {
        h.navLights.push(Object.assign(mk(0xffffff, L.fwdMast, (r) => Math.abs(r) <= 112.5, 1.2), { name: 'masthead' })) // masthead: white, 225° ahead
        if (L.aftMast) h.navLights.push(Object.assign(mk(0xffffff, L.aftMast, (r) => Math.abs(r) <= 112.5, 1.2), { name: 'masthead2' })) // a second, higher one aft on ships over 50 m
      }
      if (b.fishing) { // all-round red over white (green over white when trawling)
        const [x, y, z] = L.fwdMast
        h.navLights.push(Object.assign(mk(b.trawling ? 0x22ff66 : 0xff2a1a, [x, y + 1.2, z], () => true), { name: b.trawling ? 'allgreen' : 'allred' }), Object.assign(mk(0xffffff, [x, y, z], () => true), { name: 'allwhite' }))
      }
    }
  }

  const BUILD = { yacht: buildYacht, ship: buildShip, fishing: buildFishing, motor: buildMotor, buoy: buildBuoy, lifebuoy: buildLifebuoy, danbuoy: buildDanbuoy }
  const api = {
    get all() { return [...all.values()] },
    get: (id) => all.get(id),
    add(kind, o = {}) {
      let h
      if (BUILD[kind]) {
        h = new Handle(kind, BUILD[kind](o), o)
        if (['yacht', 'ship', 'fishing', 'motor'].includes(kind)) vesselExtras(h, o)
        const at = typeof o.at === 'string' ? boatAnchor(o.at) : o.at
        if (typeof o.at === 'string' && at && boatFrame()) {
          // stowed on the boat until it is thrown
          const f = boatFrame(); f.updateWorldMatrix(true, false); f.add(h.object); h.object.position.copy(f.worldToLocal(at)); h.onBoat = true; h.floats = false
        } else {
          if (at) { h.state.x = at.x; h.state.z = at.z }
          world.scene.add(h.object)
          if (kind === 'lifebuoy' || kind === 'danbuoy') h.afloat = true
        }
      } else if (kind === 'fender') {
        const g = new THREE.Group()
        const drop = o.drop ?? 0.75, body = add(g, new THREE.CapsuleGeometry(0.11, 0.42, 6, 14), M(o.color ?? 0xf4f1ea, 0.5), 0, -drop - 0.3, 0)
        add(g, new THREE.CylinderGeometry(0.035, 0.05, 0.08, 10), M(0x1c2f4f), 0, -drop - 0.02, 0); add(g, new THREE.CylinderGeometry(0.05, 0.035, 0.08, 10), M(0x1c2f4f), 0, -drop - 0.6, 0)
        const line = add(g, new THREE.CylinderGeometry(0.006, 0.006, drop, 5), M(0xf4f1ea), 0, -drop / 2, 0)
        h = new Handle(kind, { object: g, size: 1 }, o); h.floats = false; h.onBoat = true
        const f = boatFrame(), at = typeof o.at === 'string' ? boatAnchor(o.at) : o.at
        if (f && at) { f.updateWorldMatrix(true, false); f.add(g); g.position.copy(f.worldToLocal(at.clone())); g.position.x += Math.sign(g.position.x || -1) * 0.13 } else { world.scene.add(g); if (at) g.position.copy(at) }
      } else if (kind === 'mooringLine') {
        const rope = new Rope({ color: o.color ?? 0x1c2f4f, flecks: o.flecks ?? 0xf4f1ea, radius: o.radius ?? 0.012, radialSegments: 6, maxPoints: 48 })
        h = new Handle(kind, { object: rope.mesh, size: 1, keys: { slack() {} } }, o)
        h.state.slack = o.slack ?? 0.04
        const a = new THREE.Vector3(), b = new THREE.Vector3()
        const end = (v, out) => {
          if (typeof v === 'string') {
            const m = /^dock:(\d+)$/.exec(v)
            if (m) { const c = world.env?.dockCleats?.[+m[1]]; if (c) return out.copy(c); return null }
            const p = world.boat?.anchor?.(v, out); return p ? out.copy(p) : null
          }
          return v ? out.copy(v) : null
        }
        h.custom = () => { const ok = end(o.from, a) && end(o.to, b); rope.mesh.visible = !!ok; if (ok) rope.setPath(sagPath(a, b, h.state.slack, 10)) }
        h.rope = rope; h.dispose = () => rope.dispose()
        world.scene.add(rope.mesh); h.custom()
      } else if (kind === 'anchor') {
        const g = new THREE.Group()
        const steel = M(0x8c9196, 0.45, 0.8)
        const anc = new THREE.Group(); g.add(anc)
        const shank = add(anc, new THREE.BoxGeometry(0.07, 0.07, 0.95), steel, 0, 0.2, 0.2); shank.rotation.x = -0.28
        const fl = new THREE.Shape(); fl.moveTo(0, -0.42); fl.lineTo(0.3, 0.3); fl.lineTo(0, 0.18); fl.lineTo(-0.3, 0.3); fl.closePath()
        const fluke = add(anc, new THREE.ExtrudeGeometry(fl, { depth: 0.035, bevelEnabled: false }), steel, 0, 0.03, -0.3); fluke.rotation.x = Math.PI / 2 - 0.25
        const chain = new Rope({ color: 0x7c8388, flecks: 0x3a3d40, radius: 0.028, radialSegments: 6, maxPoints: 96 }); g.add(chain.mesh)
        chain.material.metalness = 0.6; chain.material.roughness = 0.5
        const bed = add(g, new THREE.CircleGeometry(1, 40), new THREE.MeshStandardMaterial({ color: 0xd9c9a3, roughness: 1, transparent: true, opacity: 0.55, depthWrite: false })); bed.rotation.x = -Math.PI / 2; bed.receiveShadow = true; bed.castShadow = false
        bed.visible = o.seabed !== false
        h = new Handle(kind, { object: g, size: 1, keys: { scope() {}, depth() {}, pull() {}, ax() {}, az() {} } }, o); h.floats = false
        h.state.scope = o.scope ?? 4; h.state.depth = o.depth ?? 6
        const bow = new THREE.Vector3(), up = new THREE.Vector3()
        h.info = {}
        h.custom = () => {
          const p = (typeof (o.at ?? 'a_chain_exit') === 'string' ? world.boat?.anchor?.(o.at ?? 'a_chain_exit', bow) : bow.copy(o.at)) || bow.set(h.state.x, 1.2, h.state.z - 6)
          bow.copy(p)
          const depth = h.state.depth, H = depth + bow.y, len = Math.max(H * 1.001, h.state.scope * depth)
          // the part that hangs, and the part that lies on the bottom: more chain out = more of it lying = a flatter pull on the anchor
          const hang = Math.min(len, H * (1.9 + (h.state.pull || 0) * 2.6)), lying = len - hang // pull 0..1: a gust lifts chain off the bottom
          const d1 = Math.sqrt(Math.max(0, hang * hang - H * H)) * 0.92
          up.copy(windFrom())
          if (h.state.ax != null && h.state.az != null) { const dx = h.state.ax - bow.x, dz = h.state.az - bow.z, dd = Math.hypot(dx, dz) || 1; up.set(dx / dd, 0, dz / dd) }
          const pts = []
          for (let i = 0; i <= 12; i++) { const t = i / 12; pts.push(new THREE.Vector3(bow.x + up.x * d1 * t, -depth + H * Math.pow(1 - t, lying > 0.3 ? 2 : 1.25) + 0.03, bow.z + up.z * d1 * t)) }
          let ax = bow.x + up.x * (d1 + lying), az = bow.z + up.z * (d1 + lying)
          if (h.state.ax != null && h.state.az != null) { // a fixed anchor: the chain leads from the bow to it, whatever the wind
            ax = h.state.ax; az = h.state.az
            const dx = ax - bow.x, dz = az - bow.z, dd = Math.hypot(dx, dz) || 1
            up.set(dx / dd, 0, dz / dd)
          }
          if (lying > 0.3) { pts.push(new THREE.Vector3(bow.x + up.x * (d1 + lying * 0.5), -depth + 0.03, bow.z + up.z * (d1 + lying * 0.5))); pts.push(new THREE.Vector3(ax, -depth + 0.05, az)) }
          chain.setPath(pts, { samples: 64 })
          const angle = lying > 0.3 ? 0 : Math.atan2(H, Math.max(0.01, d1)) / D2R * (1 - 0.5 * (hang - H) / (H * 0.9))
          anc.position.set(ax, -depth, az); anc.rotation.y = Math.atan2(up.x, up.z) + Math.PI; anc.rotation.x = -Math.min(0.9, angle * D2R * 0.8) // lifts when the pull is steep
          bed.position.set(bow.x + up.x * (d1 + lying) * 0.5, -depth - 0.02, bow.z + up.z * (d1 + lying) * 0.5); bed.scale.setScalar(Math.max(5, (d1 + lying) * 0.75 + 3))
          Object.assign(h.info, { length: len, lying: Math.max(0, lying), hanging: hang, angle, holding: h.state.scope >= 3.9, swing: d1 + lying + (world.boat?.dims?.loa || 12), anchor: anc.position })
        }
        h.dispose = () => chain.dispose()
        world.scene.add(g); h.custom()
      } else if (kind === 'mob') {
        const f = world.crew?.add({ id: o.id || 'mob', at: new THREE.Vector3(o.x ?? 0, 0, o.z ?? 0), pose: 'swim', color: o.color ?? 0xd9482b, jacket: o.jacket ?? 'inflated', look: o.look })
        h = new Handle(kind, { object: f ? f.object : new THREE.Group(), size: 1 }, o); h.figure = f
        h.custom = () => { if (f) { f.object.position.x = h.state.x; f.object.position.z = h.state.z } }
        h.remove = () => { f?.remove(); all.delete(h.id) }
      } else if (kind === 'dayshape') {
        h = new Handle(kind, { object: dayShape(o.shape || 'ball', o.size ?? 0.6), size: 1 }, o); h.floats = false
        h.custom = () => h.object.position.set(h.state.x, o.y ?? 5, h.state.z)
        world.scene.add(h.object); h.custom()
      } else throw new Error('props: unknown kind ' + kind)
      all.get(h.id)?.remove()
      all.set(h.id, h)
      h._sync(0, world.time)
      return h
    },
    clear() { for (const h of [...all.values()]) h.remove(); for (const s of splashes) s.m.removeFromParent(); splashes.length = 0; n = 0 },
    reset() { api.clear() },
  }
  world.onTick((dt, t) => {
    for (const h of all.values()) h._tick(dt, t)
    for (const s of [...splashes]) {
      s.t += dt; const k = s.t / 1.3
      s.m.scale.setScalar(0.4 + k * 3.2); s.m.material.opacity = 0.9 * (1 - k)
      if (k >= 1) { s.m.removeFromParent(); s.m.geometry.dispose(); splashes.splice(splashes.indexOf(s), 1) }
    }
  }, 10)
  world.props = api
  return api
}
