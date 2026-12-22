// The learner's boat: the model, its moving parts, sails, running rigging, wake, and the state that drives them.
//
//   install(world)                        → world.boat (called once by World)
//   boat.ready                            Promise, resolved when the current model is in the scene
//   boat.onLoad(fn)                       → off. Called whenever a model has landed (boat.dims and the anchors are new: re-frame the camera)
//   boat.load(boatId)                     switch model ('cruiser', 'ocean', 'keelboat' …; a missing file falls back to cruiser, then to a stand-in)
//   boat.dims                             { loa, lwl, beam, draft, freeboard, mastHeight, I, J, P, E, deckY, cockpitSoleY, … }
//   boat.state                            see DEFAULTS below (read freely; write with set)
//   boat.set(partial, { dur = 0 })        → Promise. Numbers tween (heading the short way round); `sails:'up'|'down'` = main, jib (and a cutter's staysail) 1|0
//   boat.reset(partial)                   everything back to DEFAULTS, then `partial`, at once; airflow, forces, glows off (world.reset calls it)
//   boat.moving = true                    the boat travels along its heading at state.speed (knots) and leaves a wake
//   boat.part(name) / boat.has(name)      a named node of the model (docs/3d.md lists them)
//   boat.anchor(name, out?)               world position of an anchor ('a_masthead' or 'masthead'); null if unknown
//   boat.local(name, out?)                the same in the boat's own (heeling) frame
//   boat.lines                            { jibsheet_p, jibsheet_s, mainsheet, main_halyard, jib_halyard, vang, furling_line, traveller_line } → { ropes:[Rope], glow(on) }
//   boat.lineGlow(name | null)            that line glows along its whole run, the others fade back
//   boat.sailPoint(sail, name, out?)      world position: sail 'main'|'jib'|'staysail', name 'head'|'tack'|'clew'|'luff'|'leech'|'foot'
//   boat.sailGlow(sail, name | null)      glowing edge or corner
//   boat.sailStripes(on)                  draught stripes
//   boat.telltales                        [{ side:'w'|'l', level:0|1|2, flow:'stream'|'lift'|'stall' }] (the sim writes it; you can too with the sim off)
//   boat.airflow(on, { density })         see airflow.js      boat.forces(on)
//   boat.group                            Object3D at the boat's position and heading; boat.inner heels and pitches inside it
//   boat.vis                              what the sails are drawn with (the sim writes it; without the sim it is derived from state)
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { Rope, sagPath } from './rope.js'
import { SailRig } from './sails.js'
import { Airflow } from './airflow.js'
import { StaticBatch, disposeTree } from './merge.js'
import { makeWaterline } from './waterline.js'

const D2R = Math.PI / 180, KN = 0.5144
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)
// scratch pool for the rope paths that are rebuilt every frame (see _updateLines)
const _tp = []; let _ti = 0
const T = (x = 0, y = 0, z = 0) => (_tp[_ti] || (_tp[_ti] = new THREE.Vector3())).set(x, y, (_ti++, z))
const _Y = new THREE.Vector3(0, 1, 0)
const wrap180 = (a) => ((((a + 180) % 360) + 360) % 360) - 180
const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt))

export const DEFAULTS = {
  x: 0, z: 0, heading: 0, heel: 0, pitch: 0, speed: 0, // speed in knots
  rudder: 0, // deg, + = turning to starboard
  boom: 0, // deg off the centreline, + = out to starboard
  main: 0, jib: 0, staysail: 0, reef: 0, // hoisted 0..1, unfurled (or hoisted, without a furler) 0..1, cutter's staysail 0..1, reefs 0..2
  mainsheet: 0.6, jibsheet: 0.6, jibSide: 'auto', // 'p' | 's' | 'auto' (auto = to leeward)
  car: 0, vang: 0.5, traveller: 0, halyardTension: 0.7,
  engine: false, platform: 0, luff: 0,
}
const BOOM_NODES = ['boom_end', 'main_clew', 'mainsheet_boom', 'vang_boom']

// Rough dimensions per boat for the stand-in and for anchors a model does not carry.
const ROUGH = {
  cruiser: { loa: 12.4, lwl: 11.6, beam: 4.0, draft: 2.0, freeboard: 1.25, mastHeight: 17.2 },
  ocean: { loa: 21.3, lwl: 20.0, beam: 5.65, draft: 3.0, freeboard: 1.7, mastHeight: 27.5 },
  keelboat: { loa: 6.7, lwl: 6.0, beam: 2.4, draft: 1.2, freeboard: 0.7, mastHeight: 9.0 },
}

/** Every contract anchor, placed from the main dimensions (boat frame). A model's own anchors override these. */
export function defaultAnchors(d) {
  const L = d.loa, B = d.beam, dy = d.deckY ?? d.freeboard, H = d.mastHeight, mz = d.mastZ ?? -0.09 * L, bow = -L / 2, st = L / 2
  const roof = dy + 0.32 * Math.min(1, L / 12), E = d.E ?? 0.4 * L, gy = roof + 1.25 * Math.min(1.2, L / 12)
  const sole = d.cockpitSoleY ?? dy - 0.45
  const A = {
    mast_base: V(0, roof, mz), masthead: V(0, dy + H, mz),
    forestay_top: V(0, dy + H * 0.94, mz - 0.1), forestay_bot: V(0, dy + 0.12, bow + 0.3),
    main_tack: V(0, gy, mz + 0.14), main_head: V(0, dy + H - 0.45, mz + 0.14), boom_end: V(0, gy, mz + 0.14 + E), main_clew: V(0, gy + 0.05, mz + 0.1 + E),
    mainsheet_boom: V(0, gy - 0.1, mz + 0.14 + E * 0.62), mainsheet_deck: V(0, roof + 0.12, mz + 0.14 + E * 0.6),
    vang_boom: V(0, gy - 0.08, mz + 0.14 + E * 0.3), vang_mast: V(0, roof + 0.2, mz + 0.16),
    car_p: V(-B * 0.3, roof + 0.02, mz + 0.085 * L), car_s: V(B * 0.3, roof + 0.02, mz + 0.085 * L),
    winch_primary_p: V(-B * 0.37, dy + 0.42, L * 0.27), winch_primary_s: V(B * 0.37, dy + 0.42, L * 0.27),
    winch_halyard_p: V(-B * 0.15, roof + 0.18, L * 0.115), winch_halyard_s: V(B * 0.15, roof + 0.18, L * 0.115),
    clutch_p: V(-B * 0.15, roof + 0.06, L * 0.075), clutch_s: V(B * 0.15, roof + 0.06, L * 0.075),
    halyard_exit: V(0, roof + 0.12, mz + 0.22),
    helm: V(0, sole, L * 0.36), eye_helm: V(0, sole + 1.65, L * 0.36),
    seat_p1: V(-B * 0.3, sole + 0.45, L * 0.2), seat_p2: V(-B * 0.3, sole + 0.45, L * 0.28), seat_s1: V(B * 0.3, sole + 0.45, L * 0.2), seat_s2: V(B * 0.3, sole + 0.45, L * 0.28),
    companionway: V(0, sole, L * 0.14), foredeck: V(0, dy, bow + L * 0.22),
    mastfoot_p: V(-0.7, roof, mz), mastfoot_s: V(0.7, roof, mz), sidedeck_p: V(-B * 0.42, dy, 0), sidedeck_s: V(B * 0.42, dy, 0),
    jackstay_p0: V(-B * 0.3, dy + 0.03, bow + L * 0.12), jackstay_p1: V(-B * 0.44, dy + 0.03, L * 0.3), jackstay_s0: V(B * 0.3, dy + 0.03, bow + L * 0.12), jackstay_s1: V(B * 0.44, dy + 0.03, L * 0.3),
    dring_1: V(-0.35, sole + 0.2, L * 0.15), dring_2: V(0.3, sole + 0.2, L * 0.33),
    bow: V(0, dy + 0.1, bow), stern: V(0, dy, st), liferaft: V(0, dy + 0.2, st - 0.5), lifebuoy: V(B * 0.3, dy + 0.75, st - 0.25), anchor: V(0, dy, bow + 0.1), chain_exit: V(0, dy, bow + 0.15),
    spreader_p: V(-B * 0.3, dy + H * 0.52, mz + 0.4), spreader_s: V(B * 0.3, dy + H * 0.52, mz + 0.4), shroud_p: V(-B * 0.46, dy, mz + 0.35), shroud_s: V(B * 0.46, dy, mz + 0.35),
    backstay_bot: V(0, dy + 0.2, st - 0.1), platform: V(0, 0.35, st + 0.5), furler: V(0, dy + 0.3, bow + 0.36), throttle: V(0.4, sole + 0.8, L * 0.34), mob_button: V(0.2, sole + 1.0, L * 0.33),
  }
  for (const [k, z] of [['bow', bow + L * 0.08], ['mid', 0], ['stern', st - L * 0.05]]) for (const s of [-1, 1]) {
    const w = k === 'bow' ? 0.2 : k === 'mid' ? 0.47 : 0.42
    A[`cleat_${k}_${s < 0 ? 'p' : 's'}`] = V(s * B * w, dy + 0.05, z)
  }
  for (let i = 1; i <= 4; i++) for (const s of [-1, 1]) A[`fender_${s < 0 ? 'p' : 's'}${i}`] = V(s * B * 0.48, dy + 0.6, -L * 0.2 + (i - 1) * L * 0.14)
  // on the forestay
  A.jib_tack = A.forestay_bot.clone().lerp(A.forestay_top, 0.045); A.jib_head = A.forestay_bot.clone().lerp(A.forestay_top, 0.94)
  return A
}

/** A crude boat with every contract node and anchor: shown while a model loads, or if it cannot. */
function standIn(d) {
  const root = new THREE.Group(); root.name = 'standin'
  const A = defaultAnchors(d), L = d.loa, B = d.beam, dy = d.freeboard
  const mat = (c, r = 0.6, m = 0) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m })
  const add = (name, mesh, parent = root) => { mesh.name = name; parent.add(mesh); return mesh }
  // hull: lofted sections
  const st = 24, ring = 9, pos = [], idx = []
  for (let i = 0; i <= st; i++) {
    const t = i / st, z = -L / 2 + t * L
    const half = (B / 2) * Math.pow(Math.sin(Math.PI * Math.min(1, t * 0.62 + 0.02) ), 0.75) * (t > 0.7 ? 1 - (t - 0.7) * 0.25 : 1)
    const depth = 0.55 * Math.sin(Math.PI * Math.min(1, t * 0.9 + 0.05)) + 0.05
    for (let j = 0; j <= ring; j++) {
      const a = (j / ring) * Math.PI
      const x = -Math.cos(a) * half * (0.55 + 0.45 * Math.abs(Math.cos(a)) ** 0.5), y = Math.abs(Math.cos(a)) > 0.98 ? dy : dy - (dy + depth) * Math.sin(a) ** 0.7
      pos.push(j === 0 ? -half : j === ring ? half : x, j === 0 || j === ring ? dy : y, z)
      if (i < st && j < ring) { const k = i * (ring + 1) + j; idx.push(k, k + ring + 1, k + 1, k + 1, k + ring + 1, k + ring + 2) }
    }
  }
  const hg = new THREE.BufferGeometry(); hg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); hg.setIndex(idx); hg.computeVertexNormals()
  const hm = mat(0xf4f2ec, 0.35); hm.side = THREE.DoubleSide
  add('hull', new THREE.Mesh(hg, hm))
  const dpos = [], didx = []
  for (let i = 0; i <= st; i++) { const k = i * (ring + 1) * 3; dpos.push(pos[k], dy, pos[k + 2], pos[k + ring * 3], dy, pos[k + ring * 3 + 2]); if (i < st) didx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2) }
  const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.Float32BufferAttribute(dpos, 3)); dg.setIndex(didx); dg.computeVertexNormals()
  add('deck', new THREE.Mesh(dg, mat(0xd9c7a3, 0.8)))
  const box = (w, h, l, c, x, y, z, name, parent) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, l), mat(c)); m.position.set(x, y, z); return add(name, m, parent) }
  const cyl = (r, h, c, x, y, z, name, parent, metal) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 12), mat(c, 0.4, metal ? 0.8 : 0)); m.position.set(x, y, z); return add(name, m, parent) }
  box(B * 0.5, A.mast_base.y - dy, L * 0.42, 0xf4f2ec, 0, (A.mast_base.y + dy) / 2, A.mast_base.z + L * 0.13, 'coachroof')
  box(0.16, d.draft * 0.85, L * 0.14, 0x2b3a4a, 0, -d.draft * 0.5, -L * 0.02, 'keel')
  const rud = new THREE.Group(); rud.position.set(0, 0, L * 0.42); add('rudder', rud)
  box(0.08, d.draft * 0.7, L * 0.045, 0x2b3a4a, 0, -d.draft * 0.35, L * 0.02, 'rudder_blade', rud)
  cyl(0.11 * L / 12, d.mastHeight + (dy - A.mast_base.y), 0xd9dde2, 0, (A.masthead.y + A.mast_base.y) / 2, A.mast_base.z, 'mast', root, true)
  const boom = new THREE.Group(); boom.position.copy(A.main_tack); add('boom', boom)
  const E = A.boom_end.z - A.main_tack.z
  box(0.14, 0.18, E, 0xd9dde2, 0, -0.06, E / 2, 'boom_spar', boom)
  for (const s of ['p', 's']) {
    cyl(0.11, 0.2, 0xc9ced4, A[`winch_primary_${s}`].x, A[`winch_primary_${s}`].y - 0.1, A[`winch_primary_${s}`].z, `winch_primary_${s}`, root, true)
    cyl(0.08, 0.16, 0xc9ced4, A[`winch_halyard_${s}`].x, A[`winch_halyard_${s}`].y - 0.08, A[`winch_halyard_${s}`].z, `winch_halyard_${s}`, root, true)
    box(0.1, 0.06, 0.12, 0x333333, A[`car_${s}`].x, A[`car_${s}`].y, A[`car_${s}`].z, `car_${s}`)
  }
  box(0.14, 0.05, 0.1, 0x333333, A.mainsheet_deck.x, A.mainsheet_deck.y - 0.05, A.mainsheet_deck.z, 'traveller_car')
  const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.025, 8, 28), mat(0xc9ced4, 0.3, 0.9)); wheel.position.set(0, A.helm.y + 0.95, A.helm.z - 0.45); add('wheel', wheel)
  // standing rigging
  const wire = (a, b, name) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, a.distanceTo(b), 5), mat(0x8a8f96, 0.4, 0.8)); m.position.addVectors(a, b).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(V(0, 1, 0), b.clone().sub(a).normalize()); return add(name, m) }
  wire(A.forestay_bot, A.forestay_top, 'forestay'); wire(A.backstay_bot, A.masthead, 'backstay')
  const sh = new THREE.Group(); add('shrouds', sh)
  for (const s of ['p', 's']) { sh.add(wire(A[`shroud_${s}`], A[`spreader_${s}`], 'sh1'), wire(A[`spreader_${s}`], A.forestay_top, 'sh2')) }
  for (const [k, p] of Object.entries(A)) {
    const o = new THREE.Object3D(); o.name = 'a_' + k
    if (BOOM_NODES.includes(k)) { o.position.copy(p).sub(A.main_tack); boom.add(o) } else { o.position.copy(p); root.add(o) }
  }
  root.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true } })
  return root
}

function vertexAlphaStrip(n) { // a ribbon of n cross-sections, 3 vertices each (edge, middle, edge), with per-vertex alpha (wake, bow wave)
  const pos = new Float32Array(n * 3 * 3), col = new Float32Array(n * 3 * 4).fill(1), idx = []
  for (let i = 0; i < n - 1; i++) { const a = i * 3; idx.push(a, a + 3, a + 1, a + 1, a + 3, a + 4, a + 1, a + 4, a + 2, a + 2, a + 4, a + 5) }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 4)); g.setIndex(idx)
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }))
  m.frustumCulled = false; m.renderOrder = 2
  /** cross-section i: left edge, right edge, alpha in the middle (the middle point sits at `mid` 0..1 between them) */
  const put = (i, ax, ay, az, bx, by, bz, alpha, mid = 0.5) => {
    const k = i * 9, c = i * 12
    pos[k] = ax; pos[k + 1] = ay; pos[k + 2] = az
    pos[k + 3] = ax + (bx - ax) * mid; pos[k + 4] = ay + (by - ay) * mid; pos[k + 5] = az + (bz - az) * mid
    pos[k + 6] = bx; pos[k + 7] = by; pos[k + 8] = bz
    col[c + 3] = 0; col[c + 7] = alpha; col[c + 11] = 0
  }
  const done = () => { g.attributes.position.needsUpdate = true; g.attributes.color.needsUpdate = true }
  return { mesh: m, put, done }
}

/** the wake: a wide ribbon lying on the waves (5 points across), drawn as dissolving foam with the two arms of the V */
function wakeStrip(n) {
  const M = 5, pos = new Float32Array(n * M * 3), dat = new Float32Array(n * M * 3), idx = []
  for (let i = 0; i < n - 1; i++) for (let j = 0; j < M - 1; j++) { const a = i * M + j, b = a + M; idx.push(a, b, a + 1, a + 1, b, b + 1) }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('dat', new THREE.BufferAttribute(dat, 3)); g.setIndex(idx)
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
    uniforms: { uCol: { value: new THREE.Color(0xffffff) }, uTime: { value: 0 } },
    vertexShader: `attribute vec3 dat; varying vec3 vDat; varying vec2 vW;
      void main(){ vDat = dat; vW = position.xz; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform vec3 uCol; uniform float uTime; varying vec3 vDat; varying vec2 vW;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
      void main(){
        float u = abs(vDat.x), age = vDat.y;                       // 0 on the track .. 1 at the edge; 0 new .. 1 gone
        float f = n(vW * 1.7 + uTime * 0.05) * 0.55 + n(vW * 4.6 - uTime * 0.11) * 0.3 + n(vW * 11.0) * 0.15;
        float coreW = mix(0.6, 0.14, smoothstep(0.0, 0.45, age));   // the churned track is as wide as the hull, then a thin line
        float core = (1.0 - smoothstep(coreW * 0.35, coreW, u)) * smoothstep(age * 0.7 + 0.14, age * 0.7 + 0.5, f) * (1.0 - age * 0.55);
        float arm = smoothstep(0.6, 0.82, u) * (1.0 - smoothstep(0.86, 1.0, u)) * smoothstep(0.28, 0.6, f) * (1.0 - age) * smoothstep(0.0, 0.06, age) * 0.55;
        float sheen = (1.0 - smoothstep(0.2, 0.95, u)) * 0.10 * (1.0 - age);   // water smoothed flat inside the V
        float al = vDat.z * clamp(core * 0.85 + arm + sheen, 0.0, 1.0);
        if (al < 0.004) discard;
        gl_FragColor = vec4(uCol, al); }`,
  })
  const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.renderOrder = 2
  /** cross-section i, point j (0..4): position, then across (-1..1), age (0..1), strength */
  const put = (i, j, x, y, z, across, age, a) => { const k = (i * M + j) * 3; pos[k] = x; pos[k + 1] = y; pos[k + 2] = z; dat[k] = across; dat[k + 1] = age; dat[k + 2] = a }
  const done = () => { g.attributes.position.needsUpdate = true; g.attributes.dat.needsUpdate = true }
  return { mesh: m, put, done, mat, M }
}

class Line { // one named piece of running rigging, possibly drawn as several ropes
  constructor(group, n, opts) { this.ropes = Array.from({ length: n }, () => new Rope({ maxPoints: 72, radialSegments: 6, ...opts })); this.ropes.forEach((r) => { r.mesh.castShadow = false; group.add(r.mesh) }); this.dim = false } // running rigging is too thin for a shadow to be worth a draw call
  path(i, pts, o) { this.ropes[i].mesh.visible = true; this.ropes[i].setPath(pts, o) }
  hide(i) { this.ropes[i].mesh.visible = false }
  glow(on) { this.ropes.forEach((r) => r.glow(on)) }
  fade(on) { if (on === this.dim) return; this.dim = on; this.ropes.forEach((r) => { const m = r.mesh.material; m.transparent = on; m.opacity = on ? 0.28 : 1; m.needsUpdate = true }) }
  dispose() { this.ropes.forEach((r) => { r.mesh.removeFromParent(); r.dispose() }) }
}

export class Boat {
  constructor(world) {
    this.world = world
    this.group = new THREE.Group(); this.group.name = 'boat'
    this.inner = new THREE.Group(); this.inner.name = 'boat-inner'
    this.group.add(this.inner)
    world.scene.add(this.group)
    this.state = { ...DEFAULTS }
    this.vis = {}
    this.telltales = []
    this.moving = false
    this.id = null
    this._tw = new Map()
    this._side = 1 // which side the sails were last on (+1 = starboard)
    this._float = { y: 0, pitch: 0, roll: 0 }
    this._wake = wakeStrip(48); this._wakePts = []; this._wakeT = 0
    world.scene.add(this._wake.mesh)
    { // bow spray: a handful of droplets thrown up when the bow punches into a wave
      const N = 90, g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3).fill(-999), 3))
      const pts = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffffff, size: 0.2, sizeAttenuation: true, transparent: true, opacity: 0.75, depthWrite: false }))
      pts.frustumCulled = false; pts.renderOrder = 3; world.scene.add(pts)
      this._spray = { pts, g, N, v: new Float32Array(N * 3), life: new Float32Array(N), next: 0, acc: 0 }
    }
    this._bowWave = vertexAlphaStrip(10); this._bowWave2 = vertexAlphaStrip(10)
    this.group.add(this._bowWave.mesh, this._bowWave2.mesh)
    this.flow = new Airflow(this)
    this.ready = this.load(world.initialBoat || 'cruiser')
    world.onTick((dt, t) => this.tick(dt, t))
  }

  // ---------- model ----------
  load(id = 'cruiser') {
    if (id === this.id && this._loaded) return this.ready
    const want = (this._want = id)
    const base = (import.meta.env.BASE_URL || '/') + 'models/'
    const tryLoad = async (name) => {
      const r = await fetch(base + name + '.json'); if (!r.ok) throw new Error('no ' + name)
      const dims = await r.json()
      const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder)
      const gltf = await loader.loadAsync(base + name + '.glb')
      return { dims, root: gltf.scene, name }
    }
    if (!this.root) { this._adopt({ dims: { ...(ROUGH[id] || ROUGH.cruiser) }, root: null, name: id }); this.group.visible = false } // anchors and state work at once; nothing is drawn until the model is in
    this.ready = tryLoad(id).catch((e) => { console.warn('boat model', id, e); return id === 'cruiser' ? Promise.reject(e) : tryLoad('cruiser') }).then(
      (m) => { if (this._want === want) { this._adopt(m); this._loaded = true; this.group.visible = true } },
      () => { if (this._want === want) { this._adopt({ dims: { ...(ROUGH[id] || ROUGH.cruiser) }, root: null, name: id }); this._loaded = true; this.group.visible = true } },
    ).then(() => this)
    this.id = id
    return this.ready
  }

  _adopt({ dims, root, name }) {
    if (this.root) { this._batch?.dispose(); this._batch = null; this.inner.remove(this.root); disposeTree(this.root); this.sails?.dispose(); this.inner.remove(this.sails.group); Object.values(this.lines || {}).forEach((l) => l.dispose()) }
    const rough = ROUGH[name] || ROUGH.cruiser
    this.dims = { ...rough, ...dims }
    this.dims.flat = name === 'catamaran'
    this.standin = !root
    this.root = root || standIn(this.dims)
    this.inner.add(this.root)
    this.root.updateMatrixWorld(true)
    this.nodes = {}
    this.root.traverse((o) => {
      if (o.name && !this.nodes[o.name]) this.nodes[o.name] = o
      if (o.isMesh) { o.castShadow = true; o.receiveShadow = true }
    })
    if (this._foam) { this._foam.geometry.dispose(); this._foam.material.dispose(); this._foam.removeFromParent(); this._foam = null }
    if (root && this.nodes.hull) { this._foam = makeWaterline(this.nodes.hull, this.inner); if (this._foam) this.group.add(this._foam) } // foam line where hull meets sea (not heeled: it lies on the water)
    if (root) this._batch = new StaticBatch(this.root) // one draw call per material for everything that does not move (merge.js)
    // anchors in the boat frame, at rest
    const inv = new THREE.Matrix4().copy(this.inner.matrixWorld).invert()
    this.inner.updateMatrixWorld(true); inv.copy(this.inner.matrixWorld).invert()
    const boomN = this.nodes.boom; const by = boomN ? boomN.rotation.y : 0; if (boomN) { boomN.rotation.y = 0; boomN.updateMatrixWorld(true) }
    const A = (this.A = {})
    for (const [k, o] of Object.entries(this.nodes)) if (k.startsWith('a_')) A[k.slice(2)] = o.getWorldPosition(V()).applyMatrix4(inv)
    if (boomN) boomN.rotation.y = by
    // fill what the model does not carry, from its dimensions and the anchors it does have
    const d = { ...this.dims }
    if (A.mast_base) d.mastZ = A.mast_base.z
    if (A.main_tack && A.boom_end) d.E = A.boom_end.z - A.main_tack.z
    const def = defaultAnchors(d)
    if (A.forestay_bot && A.forestay_top) { def.jib_tack = A.forestay_bot.clone().lerp(A.forestay_top, 0.045); def.jib_head = A.forestay_bot.clone().lerp(A.forestay_top, 0.94) }
    if (A.main_tack) for (const k of BOOM_NODES) if (!A[k]) { def[k].y += A.main_tack.y - def.main_tack.y; def[k].z += A.main_tack.z - def.main_tack.z }
    for (const k in def) if (!A[k]) A[k] = def[k]
    this._rest = {}
    for (const n of ['traveller_car', 'car_p', 'car_s']) if (this.nodes[n]) this._rest[n] = this.nodes[n].position.clone()
    // sails and ropes
    A.furling = this.standin || !!this.nodes.furler
    this.sails = new SailRig(A)
    if (this._sailGlow) this.sails.glow(...this._sailGlow)
    if (this._stripes) this.sails.stripes(true)
    if (this._sails === 'up' && A.inner_bot) this.state.staysail = 1 // the model arrived after the scene asked for sails up
    this.inner.add(this.sails.group)
    this._lines()
    this.flow.rebuild()
    this._apply(0, this.world.time || 0)
    if (root) this._onLoad?.forEach((f) => f(this))
  }

  /** fn(boat) runs every time a model (or the stand-in) has been put in the scene. → off */
  onLoad(fn) { (this._onLoad ||= new Set()).add(fn); return () => this._onLoad.delete(fn) }
  part(name) { return this.nodes?.[name] || null }
  has(name) { return !!this.nodes?.[name] }
  /** Boat-frame position of an anchor, following the boom. */
  local(name, out = V()) {
    name = name.replace(/^a_/, '')
    const p = this.A?.[name]; if (!p) return null
    out.copy(p)
    if (BOOM_NODES.includes(name)) { const g = this.A.main_tack; out.sub(g).applyAxisAngle(_Y, this.state.boom * D2R).add(g) }
    return out
  }
  anchor(name, out = V()) {
    const p = this.local(name, out); if (!p) return null
    this.inner.updateWorldMatrix(true, false)
    return out.applyMatrix4(this.inner.matrixWorld)
  }

  // ---------- state ----------
  set(partial, { dur = 0 } = {}) {
    const p = { ...partial }
    if (p.sails) { p.main = p.jib = p.sails === 'up' ? 1 : 0; p.staysail = p.sails === 'up' && this.A?.inner_bot ? 1 : 0; this._sails = p.sails; delete p.sails }
    let any = false
    for (const [k, v] of Object.entries(p)) {
      if (!(k in DEFAULTS)) continue
      if (typeof v !== 'number' || dur <= 0) { this._tw.delete(k); this.state[k] = v; continue }
      const from = this.state[k]
      this._tw.set(k, { from, to: k === 'heading' ? from + wrap180(v - from) : v, t: 0, dur }); any = true
    }
    if (!any) { this._apply(0, this.world.time); return Promise.resolve() }
    return new Promise((res) => { (this._waiters ||= []).push({ keys: Object.keys(p), res }) })
  }
  reset(partial = {}) {
    this._tw.clear(); (this._waiters || []).forEach((w) => w.res()); this._waiters = []
    Object.assign(this.state, DEFAULTS); this._sails = null
    this.moving = false; this.telltales = []; this._wakePts.length = 0; this._side = 1; this.visOverride = null
    this.airflow(false); this.forces(false); this.lineGlow(null); this.sailGlow(null); this.sailStripes(false)
    const r = this.set(partial)
    if (this.world.sim?.active) { this.world.sim._s = null; this.world.sim._step(0, this.world.time); this._apply(0, this.world.time) } // the sailing model settles at once
    return r
  }

  // ---------- sails, lines ----------
  sailPoint(sail, name, out = V()) { this.sails.point(sail, name, out); this.inner.updateWorldMatrix(true, false); return out.applyMatrix4(this.inner.matrixWorld) }
  sailGlow(sail, name) { this._sailGlow = sail && name ? [sail, name] : null; this.sails?.glow(sail, sail ? name : null) }
  sailStripes(on) { this._stripes = !!on; this.sails?.stripes(!!on) }
  airflow(on, opts) { this.flow.setFlow(!!on, opts) }
  forces(on) { this.flow.setForces(!!on) }
  lineGlow(name) {
    this._glowLine = name || null
    for (const [k, l] of Object.entries(this.lines || {})) { l.glow(k === name); l.fade(!!name && k !== name) }
  }

  _lines() {
    const g = (this.lineGroup = this.lineGroup || new THREE.Group()); g.name = 'lines'
    this.inner.add(g)
    const s = clamp(this.dims.loa / 12.4, 0.6, 1.8), r = (x) => x * (0.5 + 0.5 * s)
    this.lines = {
      jibsheet_p: new Line(g, 1, { color: 0xf2efe8, flecks: 0xc8102e, radius: r(0.019) }),
      jibsheet_s: new Line(g, 1, { color: 0xf2efe8, flecks: 0x1f9d55, radius: r(0.019) }),
      mainsheet: new Line(g, 2, { color: 0xf2efe8, flecks: 0x1f4e8c, radius: r(0.017) }),
      main_halyard: new Line(g, 2, { color: 0xf2efe8, flecks: 0x1d1b18, radius: r(0.015) }),
      jib_halyard: new Line(g, 2, { color: 0x2f6fb5, flecks: 0xf2efe8, radius: r(0.015) }),
      vang: new Line(g, 1, { color: 0xd9a514, flecks: 0x1d1b18, radius: r(0.014) }),
      furling_line: new Line(g, 1, { color: 0x8d9299, flecks: 0xc8102e, radius: r(0.011) }),
      traveller_line: new Line(g, 2, { color: 0xc8102e, flecks: 0xf2efe8, radius: r(0.01) }),
    }
    this._lineKey = null
    if (this._glowLine) this.lineGlow(this._glowLine)
  }

  _updateLines() {
    _ti = 0 // per-frame points come from a pool: nothing is allocated here while sailing
    const A = this.A, L = this.lines, st = this.state, v = this.vis, P = (n) => this.local(n, T())
    const deck = A.forestay_bot.y, roofY = A.mast_base.y
    // jib sheets
    const clew = this.sails.clew('jib'), side = v.jibFill < 0 ? -1 : 1, out = st.jib
    for (const k of [-1, 1]) {
      const n = k < 0 ? 'p' : 's', car = P('car_' + n), winch = P('winch_primary_' + n), line = L['jibsheet_' + n]
      if (this._rest['car_' + n]) car.z -= st.car * 0.5
      winch.y += 0.02
      if (k === side || out < 0.05) {
        const mid = T().copy(car).lerp(winch, 0.5); mid.y += 0.02
        line.path(0, out < 0.05 ? [T().copy(clew), T(k * 0.5, deck + 0.25, A.mast_base.z - 1.2), car, mid, winch] : [T().copy(clew), car, mid, winch], { tension: 0.2, offset: st.jibsheet * 2.5 })
      } else { // the lazy sheet lies slack round the front of the mast
        const mz = A.mast_base.z, a = T(side * 0.45, roofY + 0.3, mz - 0.55), b = T(-side * 0.3, roofY + 0.12, mz - 0.5), c = T().copy(car).lerp(b, 0.5); c.y = car.y + 0.03
        const droop = T().copy(clew).lerp(a, 0.5); droop.y = Math.min(droop.y, a.y) - 0.25
        const mid = T().copy(car).lerp(winch, 0.5); mid.y -= 0.06
        line.path(0, [T().copy(clew), droop, a, b, c, car, mid, winch])
      }
    }
    // mainsheet: a four-part tackle between boom and traveller car, then the tail to the clutch
    const mb = P('mainsheet_boom'), md = P('mainsheet_deck'); md.x += st.traveller * 0.55
    const up = (p, dx, dz) => T(p.x + dx, p.y, p.z + dz)
    L.mainsheet.path(0, [up(md, -0.05, 0), up(mb, -0.05, 0.03), up(mb, 0, 0.06), up(md, 0, 0.05), up(md, 0.03, 0), up(mb, 0.04, -0.03), up(mb, 0.07, 0), up(md, 0.06, -0.03)], { tension: 0.02, offset: st.mainsheet * 3 })
    // halyards
    const mh = this.sails.point('main', 'head', T()), mt = P('masthead'); mt.y -= 0.08
    L.main_halyard.path(0, [mh, T(mt.x, mt.y, mt.z + 0.12)])
    L.jib_halyard.path(0, [this.sails.point('jib', 'head', T()), P('forestay_top')])
    // vang: only if the model has no rigid one
    if (this.has('vang')) L.vang.hide(0); else L.vang.path(0, [P('vang_mast'), P('vang_boom')])
    // the rest only moves when a control does: tails on the coachroof, furling line, traveller lines
    const key = `${st.main.toFixed(3)}|${st.jib.toFixed(3)}|${st.traveller.toFixed(3)}|${st.mainsheet.toFixed(3)}`
    if (key === this._lineKey) return
    this._lineKey = key
    const cs = this.local('clutch_s'), ws = this.local('winch_halyard_s')
    L.mainsheet.path(1, [V(md.x + 0.06, md.y, md.z - 0.03), V(md.x + (cs.x + 0.12 - md.x) * 0.6, md.y - 0.04, md.z), V(cs.x + 0.12, cs.y + 0.02, cs.z), V(ws.x + 0.1, ws.y, ws.z + 0.25)], { tension: 0.25 })
    const ex = this.local('halyard_exit')
    L.main_halyard.path(1, [V(ex.x + 0.05, ex.y + 1.6, ex.z - 0.1), V(ex.x + 0.06, ex.y, ex.z), V(cs.x, cs.y + 0.03, cs.z - 0.5), V(cs.x, cs.y + 0.03, cs.z), V(ws.x, ws.y, ws.z), V(ws.x + 0.05, ws.y - 0.1, ws.z + 0.4)], { tension: 0.2, offset: st.main * 8 })
    const cp = this.local('clutch_p'), wp = this.local('winch_halyard_p')
    L.jib_halyard.path(1, [V(ex.x - 0.05, ex.y + 1.6, ex.z - 0.1), V(ex.x - 0.06, ex.y, ex.z), V(cp.x, cp.y + 0.03, cp.z - 0.5), V(cp.x, cp.y + 0.03, cp.z), V(wp.x, wp.y, wp.z), V(wp.x - 0.05, wp.y - 0.1, wp.z + 0.4)], { tension: 0.2 })
    // furling line: drum, aft along the port stanchion bases, to the cockpit
    if (this.has('furler') || this.standin) {
      const f = this.local('furler'), ja = this.local('jackstay_p0'), jb = this.local('jackstay_p1'), j0 = ja.z < jb.z ? ja : jb, j1 = ja.z < jb.z ? jb : ja, sp = this.local('sidedeck_p'), w = this.local('winch_primary_p') // j0 = the forward end
      L.furling_line.path(0, [V(f.x - 0.05, f.y - 0.05, f.z), V(j0.x - 0.25, j0.y + 0.04, j0.z), V(sp.x - 0.08, sp.y + 0.05, sp.z), V(sp.x - 0.08 + (w.x - sp.x) * 0.5, sp.y + 0.05, (sp.z + w.z) / 2), V(w.x - 0.12, w.y - 0.12, w.z - 0.45)], { tension: 0.3, offset: st.jib * 4 })
    } else L.furling_line.hide(0)
    // traveller lines
    const half = 0.62 * (this.dims.loa / 12.4)
    L.traveller_line.path(0, [V(md.x - 0.07, md.y - 0.03, md.z), V(-half, md.y - 0.03, md.z)])
    L.traveller_line.path(1, [V(md.x + 0.07, md.y - 0.03, md.z), V(half, md.y - 0.03, md.z)])
  }

  // ---------- per frame ----------
  tick(dt, t) {
    // tweens
    if (this._tw.size) {
      for (const [k, tw] of this._tw) {
        tw.t += dt
        const u = clamp(tw.t / tw.dur, 0, 1), e = u * u * (3 - 2 * u)
        this.state[k] = tw.from + (tw.to - tw.from) * e
        if (u >= 1) { this._tw.delete(k); if (k === 'heading') this.state.heading = ((this.state.heading % 360) + 360) % 360 }
      }
      if (this._waiters?.length) this._waiters = this._waiters.filter((w) => { if (w.keys.some((k) => this._tw.has(k))) return true; w.res(); return false })
    }
    this.world.sim?._step(dt, t)
    const st = this.state
    if (this.moving && st.speed) {
      const h = st.heading * D2R, d = st.speed * KN * dt
      st.x += Math.sin(h) * d; st.z -= Math.cos(h) * d
    }
    this._apply(dt, t)
  }

  _apply(dt, t) {
    if (!this.root) return
    const st = this.state, sim = this.world.sim, simOn = !!sim?.active
    // what the sails are drawn with
    const v = this.vis
    if (!simOn) {
      if (Math.abs(st.boom) > 0.5) this._side = st.boom > 0 ? 1 : -1
      const js = st.jibSide === 'p' ? -1 : st.jibSide === 's' ? 1 : this._side
      Object.assign(v, {
        mainFill: this._side, jibFill: js, jibAngle: js * (9 + (1 - st.jibsheet) * 50),
        mainTwist: 8 + (1 - st.mainsheet) * 14 * (1 - st.vang * 0.6), jibTwist: 11 - st.car * 9 + (1 - st.jibsheet) * 10,
        mainDepth: 0.1, jibDepth: 0.11, mainLuff: st.luff, jibLuff: st.luff, leech: 'stream',
      }, this.visOverride) // visOverride: a scene may pin a drawing value (e.g. { mainTwist }) while it has no sim
    }
    // hull attitude: floating on the sea
    const env = this.world.env, f = this._float
    let y = 0, pitch = 0, roll = 0
    if (env?.seaHeight) {
      const L = this.dims.loa * 0.4, B = this.dims.beam * 0.4, h = st.heading * D2R, fx = Math.sin(h), fz = -Math.cos(h), tt = this.world.time
      const hb = env.seaHeight(st.x + fx * L, st.z + fz * L, tt), hs = env.seaHeight(st.x - fx * L, st.z - fz * L, tt)
      const hp = env.seaHeight(st.x + fz * B, st.z - fx * B, tt), hq = env.seaHeight(st.x - fz * B, st.z + fx * B, tt)
      y = (hb + hs + hp + hq) / 4 * 0.6; pitch = Math.atan2(hb - hs, 2 * L) * 0.45; roll = Math.atan2(hp - hq, 2 * B) * 0.3
    }
    const k = dt ? 3 : 1e3
    f.y = damp(f.y, y, k, dt || 1); f.pitch = damp(f.pitch, pitch, k, dt || 1); f.roll = damp(f.roll, roll, k, dt || 1)
    this.group.position.set(st.x, f.y, st.z)
    this.group.rotation.y = -st.heading * D2R
    this.inner.rotation.set(st.pitch * D2R + f.pitch, 0, -st.heel * D2R + f.roll)
    // moving parts
    const N = this.nodes
    for (const r of ['rudder', 'rudder_p', 'rudder_s']) if (N[r]) N[r].rotation.y = st.rudder * D2R
    if (N.tiller) N.tiller.rotation.y = st.rudder * D2R
    const spin = (st.rudder / 35) * Math.PI * 2.5
    for (const w of ['wheel', 'wheel_p', 'wheel_s']) if (N[w]) N[w].rotation.z = -spin
    if (N.boom) N.boom.rotation.y = st.boom * D2R
    if (N.swim_platform) N.swim_platform.rotation.x = st.platform * Math.PI / 2
    // winch drums turn as their line comes in (clockwise from above)
    const jw = v.jibFill < 0 ? 'winch_primary_p' : 'winch_primary_s'
    if (N[jw]) N[jw].rotation.y = -st.jibsheet * 14
    if (N.winch_halyard_s) N.winch_halyard_s.rotation.y = -st.main * 22 - st.mainsheet * 9
    const R = this._rest
    if (R.traveller_car) N.traveller_car.position.x = R.traveller_car.x + st.traveller * 0.55
    for (const c of ['car_p', 'car_s']) if (R[c]) N[c].position.z = R[c].z - st.car * 0.5
    // sails
    this.inner.updateWorldMatrix(true, false)
    this._eye = this.inner.worldToLocal((this._eye || V()).copy(this.world.camera.position))
    this.sails.update({
      boom: st.boom, mainFill: v.mainFill, mainHoist: st.main, reef: st.reef, mainTwist: v.mainTwist, mainDepth: v.mainDepth * (1.15 - 0.3 * st.halyardTension), mainDraughtPos: 0.5 - 0.12 * st.halyardTension, mainLuff: v.mainLuff,
      jibAngle: v.jibAngle, jibFill: v.jibFill, jibOut: st.jib, staysailOut: st.staysail, jibTwist: v.jibTwist, jibDepth: v.jibDepth, jibLuff: v.jibLuff,
      tales: this.telltales, leech: v.leech, eye: this._eye, kite: v.kite,
    }, t, dt)
    this._batch?.update()
    if (this._foam) { this._foam.visible = this.world.env?.place !== 'studio' && !(this.world.env?.xray > 0.5); this._foam.material.uniforms.uT.value = t; this._foam.material.uniforms.uK.value = 0.34 + 0.4 * Math.min(1, (this.moving ? st.speed : 0) / 6) }
    this._updateLines()
    this._wakeUpdate(dt, t)
    this.flow.update(dt, t)
  }

  _wakeUpdate(dt, t) {
    const st = this.state, w = this._wake, pts = this._wakePts, L = this.dims.loa
    const going = this.moving && Math.abs(st.speed) > 0.3, end = st.speed < 0 ? -0.47 : 0.47 // going astern, the wash comes off the bow end
    this._wakeT += dt
    const h = st.heading * D2R, sx = st.x - Math.sin(h) * L * end, sz = st.z + Math.cos(h) * L * end
    const LIFE = 15
    if (pts.length && Math.hypot(pts[0].x - sx, pts[0].z - sz) > 30) pts.length = 0 // she was put somewhere else: no streak across the sea
    if (going && this._wakeT > 0.32) {
      this._wakeT = 0
      pts.unshift({ x: sx, z: sz, t, hx: Math.cos(h), hz: Math.sin(h), s: st.speed })
      if (pts.length > 47) pts.pop()
    }
    while (pts.length && t - pts[pts.length - 1].t > LIFE) pts.pop()
    const n = 48, env = this.world.env, wt = this.world.time
    w.mesh.visible = pts.length > 1
    if (w.mesh.visible) {
      const fc = env?._seaU?.uFoamCol?.value
      if (fc) w.mat.uniforms.uCol.value.copy(fc).multiplyScalar(env.time === 'night' ? 0.5 : env.time === 'dusk' ? 0.9 : 1)
      w.mat.uniforms.uTime.value = t
      const head = { x: sx, z: sz, t, hx: Math.cos(h), hz: Math.sin(h), s: st.speed }
      for (let i = 0; i < n; i++) {
        const p = i === 0 ? head : pts[Math.min(i - 1, pts.length - 1)], age = t - p.t, dead = i - 1 >= pts.length
        const half = 0.3 + Math.min(1, age * 1.2) * this.dims.beam * 0.34 + age * (0.22 + 0.075 * Math.abs(p.s)) // the V opens with speed
        const a = dead ? 0 : clamp(Math.abs(p.s) / 5, p.s < 0 ? 0.3 : 0, 1) * Math.min(1, 0.3 + age * 1.5)
        for (let j = 0; j < w.M; j++) {
          const ac = j / (w.M - 1) * 2 - 1, x = p.x + p.hx * half * ac, z = p.z + p.hz * half * ac
          w.put(i, j, x, (env?.seaHeight ? env.seaHeight(x, z, wt) : 0) + 0.05, z, ac, Math.min(1, age / LIFE), a)
        }
      }
      w.done()
    }
    this._sprayUpdate(dt, t, going, h)
    // bow wave: two foam strips peeling off the stem and running aft along the waterline
    const sp = clamp((this.moving ? st.speed : 0) / 7, 0, 1), B = this.dims.beam
    for (const [strip, s] of [[this._bowWave, -1], [this._bowWave2, 1]]) {
      strip.mesh.visible = sp > 0.03
      if (!strip.mesh.visible) continue
      // the rail foam: the strip on the low (leeward) side grows as she heels
      const lee = clamp(-strip.mesh.matrixWorld.elements[1] * s * 2.4, 0, 1) * sp
      for (let i = 0; i < 10; i++) {
        const u = i / 9, z = -L * 0.475 + u * L * (0.5 + 0.18 * lee), x = s * (0.04 + B * 0.5 * Math.pow(u, 0.62) * 0.9), wd = (0.14 + u * 1.25 * (0.5 + 0.5 * sp)) * (1 + 0.45 * lee)
        const fl = 0.8 + 0.2 * Math.sin(t * 9 + i * 1.7 + s)
        strip.put(i, x - s * 0.05, 0.05, z, x + s * wd, 0.03, z + wd * 0.6, Math.min(1, sp * 0.9 * (1 - u) ** (0.7 - 0.35 * lee) * fl * (1 + 0.5 * lee)), 0.3)
      }
      strip.done()
    }
  }

  _sprayUpdate(dt, t, going, h) {
    const S = this._spray, st = this.state, env = this.world.env, L = this.dims.loa, pos = S.g.attributes.position.array
    const fx = Math.sin(h), fz = -Math.cos(h), bx = st.x + fx * L * 0.46, bz = st.z + fz * L * 0.46
    let rate = 0
    if (going && st.speed > 3 && env?.seaHeight && !this.world.reducedMotion) {
      const wt = this.world.time
      const rise = env.seaHeight(bx + fx * 1.5, bz + fz * 1.5, wt) - env.seaHeight(st.x, st.z, wt)   // a wave face standing in front of the bow
      rate = clamp(st.speed / 7, 0, 1) * clamp((rise - 0.1) / 0.45, 0, 1) * 110
    }
    S.acc = Math.min(S.acc + rate * dt, 12)
    const y0 = env?.seaHeight ? env.seaHeight(bx, bz, this.world.time) : 0
    while (S.acc >= 1) {
      S.acc -= 1
      const i = S.next; S.next = (S.next + 1) % S.N
      const side = Math.random() < 0.5 ? -1 : 1, out = 1 + Math.random() * 2.6, up = 1.6 + Math.random() * 3.2, fw = Math.random() * 1.6
      pos[i * 3] = bx + (Math.random() - 0.5) * 0.5; pos[i * 3 + 1] = y0 + 0.15; pos[i * 3 + 2] = bz + (Math.random() - 0.5) * 0.5
      S.v[i * 3] = fx * fw + Math.cos(h) * side * out; S.v[i * 3 + 1] = up; S.v[i * 3 + 2] = fz * fw + Math.sin(h) * side * out
      S.life[i] = 0.7 + Math.random() * 0.5
    }
    let any = false
    for (let i = 0; i < S.N; i++) {
      if (S.life[i] <= 0) continue
      S.life[i] -= dt; any = true
      if (S.life[i] <= 0) { pos[i * 3 + 1] = -999; continue }
      S.v[i * 3 + 1] -= 9.8 * dt
      pos[i * 3] += S.v[i * 3] * dt; pos[i * 3 + 1] += S.v[i * 3 + 1] * dt; pos[i * 3 + 2] += S.v[i * 3 + 2] * dt
    }
    S.pts.visible = any
    if (any) S.g.attributes.position.needsUpdate = true
  }
}

export function install(world) {
  if (!world.boat) world.boat = new Boat(world)
  return world.boat
}
export { sagPath }
