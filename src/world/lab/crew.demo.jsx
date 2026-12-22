import { useEffect, useState } from 'react'
import * as THREE from 'three'
import { useWorld } from '../Stage3D.jsx'
import { install } from '../crew.js'
import { benchLight, ensureEnvironment } from '../closeups/util.js'

const POSES = ['stand', 'sit', 'helm', 'grind', 'tail', 'point', 'crouch', 'clipOn', 'swim', 'wave', 'fall', 'walk']
function Poses() {
  const world = useWorld()
  useEffect(() => {
    world.reset({ place: 'studio', cam: { pos: [1.5, 3.6, 10.5], target: [0, 0.8, 1.2], fov: 30, frame: 'world' } })
    const crew = world.crew, off = () => {}, offE = () => {}
    const cols = [0xd9482b, 0xf2c230, 0x2f86ce, 0x2f8a43]
    POSES.forEach((p, i) => {
      const f = crew.add({ id: p, at: new THREE.Vector3((i % 6) * 1.1 - 2.75, p === 'sit' ? 0.45 : p === 'swim' ? 0.5 : 0, i < 6 ? 0 : 2.6), pose: p === 'swim' ? 'stand' : p, color: cols[i % 4], look: 180 })
      if (p === 'swim') { f.pose('swim') }
      if (p === 'point') f.point(new THREE.Vector3(6, 1, 6))
      if (p === 'clipOn') f.clip(new THREE.Vector3(f.object.position.x + 0.3, 0.02, f.object.position.z + 0.7))
      if (p === 'wave') f.say('Man overboard!', { secs: 0 })
    })
    return () => { crew.clear(); off(); offE() }
  }, [world])
  return null
}
function One() {
  const world = useWorld()
  const [f, setF] = useState(null)
  useEffect(() => {
    world.reset({ place: 'studio', cam: { pos: [1.2, 1.7, 3.8], target: [0, 0.95, 0], fov: 30, frame: 'world' } })
    const crew = world.crew, off = () => {}, offE = () => {}
    const fig = crew.add({ id: 'one', at: new THREE.Vector3(0, 0, 0), look: 160 })
    setF(fig); window.__f = fig
    return () => { crew.clear(); off(); offE() }
  }, [world])
  return <div className="w3d-panel" style={{ position: 'absolute', left: 12, bottom: 12, display: 'flex', flexWrap: 'wrap', gap: 6 }}>
    {POSES.map((p) => <button key={p} className="s-btn" style={{ padding: '2px 8px' }} onClick={() => f.pose(p)}>{p}</button>)}
    {['off', 'on', 'belt', 'strap', 'inflated'].map((p) => <button key={p} className="s-btn" style={{ padding: '2px 8px' }} onClick={() => f.lifejacket(p)}>lj {p}</button>)}
    <button className="s-btn" style={{ padding: '2px 8px' }} onClick={() => f.to(new THREE.Vector3(Math.random() * 3 - 1.5, 0, Math.random() * 2 - 1))}>walk</button>
  </div>
}
// people at work on a boat: #/lab/crew/aboard (cruiser), aboard@ocean, aboard@keelboat
function Aboard() {
  const world = useWorld()
  useEffect(() => {
    const id = location.hash.split('@')[1]
    world.reset({ place: 'sea', wind: { from: 0, kn: 12 }, boat: { heading: 50, sails: 'up' }, sim: true, cam: { pos: [2.6, 2.6, 7.6], target: [0, 1.2, 4.2], frame: 'boat', fov: 40 } })
    if (id) world.boat.load(id)
    world.boat.moving = true
    const crew = world.crew
    world.boat.ready.then(() => {
      const b = world.boat, w = b.local('winch_primary_s').clone(), g = b.has('grinder_1') ? b.local('grinder_1').clone() : null, parent = b.inner
      crew.add({ id: 'helm', at: b.has('wheel_s') ? 'a_helm_s' : 'a_helm', pose: 'helm', look: 0, color: 0x2f6fb0 })
      crew.add({ id: 'grind', at: w.clone().add(new THREE.Vector3(-0.55, -0.75, 0.1)), pose: 'grind', look: 80, color: 0xd9482b, parent })
      crew.add({ id: 'sit', at: 'a_seat_p1', pose: 'sit', look: 90, color: 0xf2c230 })
      if (g) crew.add({ id: 'pedestal', at: g.add(new THREE.Vector3(0, 0, 0.62)), pose: 'grind', look: 0, color: 0x2f8a43, parent })
      const m = crew.add({ id: 'mast', at: 'a_mast_base', pose: 'stand', look: 200, color: 0x7a3fb0, hands: { r: 'a_shroud_s' } })
      window.__crew = { m }
    })
    return () => crew.clear()
  }, [world])
  return null
}
export default { poses: Poses, one: One, aboard: Aboard }
