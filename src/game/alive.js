// The things that make the game picture alive, apart from the rules: the crew aboard, the burgee at the
// masthead, cat's paws travelling down the water, the shallows showing through the sea, and a long view.
//
//   const off = installAlive(game)     once, after createGame(); returns a dispose function
import * as THREE from 'three'
import { D2R, ORDER } from '../world/const.js'

const KN = 0.5144
const _a = new THREE.Vector3(), _b = new THREE.Vector3()
const wrap180 = (a) => ((((a + 180) % 360) + 360) % 360) - 180

export function installAlive(game) {
  const world = game.world, env = world.env, boat = world.boat, map = game.map
  const offs = []

  // ---- a long view: the far shore is 3 km off
  const far0 = world.camera.far
  world.camera.far = 9000; world.camera.updateProjectionMatrix()
  offs.push(() => { world.camera.far = far0; world.camera.updateProjectionMatrix() })
  // the shadow map is redrawn every third frame out here (a third of its cost; the lag is two frames)
  world.shadowEvery = 3
  offs.push(() => { world.shadowEvery = 1 })

  // ---- the bottom shows through: sand and turquoise over the shoals
  const depth = () => { try { if (map?.depthAt && env.setDepth) env.setDepth((x, z) => map.depthAt(x, z), { x: 0, z: 0, size: map.size || 3400, res: 256 }) } catch (e) { console.warn('[alive] depth', e) } }
  depth()

  // ---- crew: one at the wheel, two on the high side who cross the cockpit when she tacks
  const has = (n) => !!boat.dims?.anchors?.[n] || !!boat.part?.(n)
  const seat = (side, n) => { const a = `a_seat_${side}${n}`; return has(a) ? a : null }
  let side = null, crewOK = false
  const mates = [{ id: 'g-mate', n: 2, color: 0xd9a21b }, { id: 'g-bow', n: 1, color: 0x3f8f4e }]
  function crewUp() {
    const crew = world.crew
    if (!crew || !boat._loaded) return
    if (crew.get('g-helm')) return
    crewOK = false
    try {
      if (has('a_helm')) crew.add({ id: 'g-helm', at: 'a_helm', pose: 'helm', look: 0, color: 0x2f6fb0 })
      side = (world.sim.out.twa || 1) >= 0 ? 's' : 'p' // wind over starboard: sit to starboard, the high side
      for (const m of mates) { const at = seat(side, m.n); if (at) crew.add({ id: m.id, at, pose: 'sit', look: side === 's' ? 270 : 90, color: m.color }) }
      // the chase camera never shows the crew's own shadows: keep 20 000 triangles out of the shadow pass
      boat.group?.traverse?.((o) => { if (o.name === 'crew-body') o.castShadow = false })
      boat.group?.traverse?.((o) => { const m = o.material; if (o.isMesh && m?.isMeshBasicMaterial && m.transparent && m.side === THREE.DoubleSide) m.forceSinglePass = true }) // telltales and ribbons: one pass each
      crewOK = true
    } catch (e) { console.warn('[alive] crew', e) }
  }
  function cross() {
    const crew = world.crew
    if (!crewOK || !crew) return
    const want = (world.sim.out.twa || 1) >= 0 ? 's' : 'p'
    if (want === side) return
    side = want
    mates.forEach((m, i) => {
      const f = crew.get(m.id), at = seat(side, m.n)
      if (!f || !at) return
      setTimeout(() => {
        try { f.pose('stand'); f.to(at, { dur: 1.3 + i * 0.3 }).then(() => { f.pose('sit'); f.look(side === 's' ? 270 : 90) }).catch(() => {}) } catch { /* gone */ }
      }, 250 + i * 450)
    })
  }

  // ---- the burgee: a small swallow-tail at the masthead, streaming down the apparent wind
  const bg = new THREE.BufferGeometry()
  bg.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0.22, 0, 0, -0.22, 0, 0.55, 0.12, 0, 0.55, -0.12, 0, 1.05, 0.2, 0, 1.05, -0.2, 0, 0.8, 0, 0]), 3))
  bg.setIndex([0, 1, 2, 2, 1, 3, 2, 3, 6, 2, 6, 4, 3, 5, 6])
  const burgee = new THREE.Mesh(bg, new THREE.MeshBasicMaterial({ color: 0xd9342b, side: THREE.DoubleSide }))
  const staff = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.7, 5), new THREE.MeshBasicMaterial({ color: 0x1b2430 }))
  const flag = new THREE.Group(); flag.add(burgee, staff); staff.position.y = -0.15; burgee.position.y = 0.1
  world.scene.add(flag)
  offs.push(() => { world.scene.remove(flag); bg.dispose(); burgee.material.dispose(); staff.geometry.dispose(); staff.material.dispose() })
  const base = bg.attributes.position.array.slice()

  // ---- cat's paws: the real gusts of the wind field, and a few idle ones so the water is never dead
  const paws = Array.from({ length: 4 }, (_, i) => ({ x: 0, z: 0, r: 0, s: 0, life: 0, seed: i * 7.3 }))
  const list = []
  function gusts(dt, t) {
    if (!env.setGusts) return
    const w = world.wind, st = boat.state
    const dx = -Math.sin(w.from * D2R), dz = Math.cos(w.from * D2R) // the way the wind blows TO
    list.length = 0
    for (const c of game.aero?.calms(st.x, st.z) || []) list.push(c) // the glassy lee of the land
    for (const g of game.sailing?.gusts || []) if (g.r) { const u = (game.t - g.t0) / g.secs; if (u > 0 && u < 1) list.push({ x: g.x, z: g.z, r: g.r, s: Math.min(1, 0.45 + g.kn / 14) * Math.sin(Math.PI * u) }) }
    for (const p of paws) {
      p.life -= dt
      const far = Math.hypot(p.x - st.x, p.z - st.z)
      if (p.life <= 0 || far > 700) {
        const side = (Math.sin(t * 0.7 + p.seed) * 0.5 + 0.5) * 520 - 260, up = 240 + 220 * (Math.sin(t * 1.3 + p.seed * 2) * 0.5 + 0.5)
        p.x = st.x - dx * up + dz * side; p.z = st.z - dz * up - dx * side
        p.r = 45 + 50 * (Math.sin(p.seed + t) * 0.5 + 0.5); p.life = 40 + 20 * (Math.sin(p.seed * 3 + t) * 0.5 + 0.5); p.age = 0
      }
      p.age += dt
      const v = (w.kn * KN) * 0.75
      p.x += dx * v * dt; p.z += dz * v * dt
      p.s = 0.5 * Math.min(1, p.age / 4) * Math.min(1, p.life / 4) * Math.min(1, w.kn / 10)
      if (list.length < 6) list.push(p)
    }
    env.setGusts(list)
  }
  offs.push(() => env.setGusts?.(null))

  // ---- other sails, far off: the horizon is never empty, and they heel to the same wind
  const sg = new THREE.BufferGeometry()
  sg.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 1.2, 0.4, 0, 15, 0.4, 0, 1.2, 5.2, 0, 1.6, -0.2, 0, 13.5, 0.2, 0, 1.6, -4.6, 0, 0, -6, 0, 0, 6, 0, 1.1, 6, 0, 0, -6, 0, 1.1, 6, 0, 1.1, -6.5]), 3))
  const sailsFar = new THREE.InstancedMesh(sg, new THREE.MeshBasicMaterial({ color: 0xf7f4ec, side: THREE.DoubleSide }), 5)
  sailsFar.frustumCulled = false
  const fleet = Array.from({ length: 5 }, (_, i) => ({ x: Math.cos(i * 2.4 + 0.5) * (900 + i * 170), z: Math.sin(i * 2.4 + 0.5) * (850 + i * 150), h: i * 97 + 40, v: 2.2 + (i % 3) * 0.5 }))
  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(1, 1, 1)
  world.scene.add(sailsFar)
  offs.push(() => { world.scene.remove(sailsFar); sg.dispose(); sailsFar.material.dispose() })
  function fleetMove(dt, t) {
    const size = (map?.size || 3400) / 2 - 120
    fleet.forEach((f, i) => {
      // they keep to deep water: turn away from shoals and the edge of the chart
      const ax = f.x + Math.sin(f.h * D2R) * 120, az = f.z - Math.cos(f.h * D2R) * 120
      const shallow = map?.depthAt ? map.depthAt(ax, az) < 6 : false
      if (shallow || Math.abs(ax) > size || Math.abs(az) > size) f.h += 40 * dt
      const twa = wrap180(world.wind.from - f.h)
      if (Math.abs(twa) < 42) f.h += (twa > 0 ? -1 : 1) * 25 * dt // never straight into the wind
      f.x += Math.sin(f.h * D2R) * f.v * dt; f.z -= Math.cos(f.h * D2R) * f.v * dt
      _e.set(0, -f.h * D2R, (twa > 0 ? -1 : 1) * 0.22, 'YXZ'); _q.setFromEuler(_e)
      _a.set(f.x, env.seaHeight(f.x, f.z, t), f.z)
      sailsFar.setMatrixAt(i, _m.compose(_a, _q, _s))
    })
    sailsFar.instanceMatrix.needsUpdate = true
  }

  let slow = 0, lastPlace = env.place
  const off = world.onTick((dt, t) => {
    slow -= dt
    if (slow <= 0) { slow = 0.5; crewUp(); cross(); if (env.place !== lastPlace || !env._userDepth) { lastPlace = env.place; depth() } }
    if (dt) { gusts(dt, t); fleetMove(dt, t) }
    // burgee
    if (boat._loaded && has('a_masthead')) {
      boat.anchor('a_masthead', _a)
      flag.visible = true
      flag.position.copy(_a); flag.position.y += 0.35
      const st = boat.state, w = world.wind
      // apparent wind = true wind − boat velocity; the flag streams the way the apparent wind blows
      const wx = -Math.sin(w.from * D2R) * w.kn, wz = Math.cos(w.from * D2R) * w.kn
      const bx = Math.sin(st.heading * D2R) * (st.speed || 0), bz = -Math.cos(st.heading * D2R) * (st.speed || 0)
      flag.rotation.y = Math.atan2(-(wz - bz), wx - bx)
      const pos = bg.attributes.position.array, k = 6 + w.kn * 0.5
      for (let i = 0; i < pos.length; i += 3) pos[i + 2] = Math.sin(base[i] * 7 - t * k) * 0.09 * base[i]
      bg.attributes.position.needsUpdate = true
    } else flag.visible = false
  }, ORDER.cam - 2)
  offs.push(off)

  return () => { for (const f of offs.splice(0)) { try { f() } catch { /* world gone */ } } }
}
void _b; void wrap180
