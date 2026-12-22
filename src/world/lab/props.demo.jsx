import { useEffect } from 'react'
import * as THREE from 'three'
import { useWorld } from '../Stage3D.jsx'

function Fleet() {
  const world = useWorld()
  useEffect(() => {
    world.reset({ place: 'sea', wind: { from: 0, kn: 12 }, boat: { heading: 60, sails: 'up' }, cam: { pos: [-30, 26, 80], target: [20, 2, -40], fov: 40, frame: 'world', abs: true, rMin: 5, rMax: 600 }, follow: false })
    const P = world.props
    P.add('yacht', { id: 'y1', x: 28, z: -18, heading: 300, tack: 'starboard', speed: 0 })
    P.add('yacht', { id: 'y2', x: -22, z: -30, heading: 50, tack: 'port', hull: 0x1c2f4f })
    P.add('ship', { id: 'ship', x: 90, z: -230, heading: 250, speed: 0, dayshape: 'cylinder' })
    P.add('fishing', { id: 'fish', x: 55, z: -70, heading: 200, speed: 3 })
    P.add('motor', { id: 'rib', x: 12, z: 22, heading: 80, speed: 20 })
    ;['port', 'starboard', 'north', 'south', 'east', 'west', 'safe', 'danger'].forEach((t, i) => P.add('buoy', { type: t, x: -34 + i * 6, z: 24 }))
    P.add('lifebuoy', { x: 6, z: 14 }); P.add('danbuoy', { x: 9, z: 14 }); P.add('mob', { x: 3, z: 15 })
    window.__P = P
  }, [world])
  return null
}
function Night() {
  const world = useWorld()
  useEffect(() => {
    world.reset({ place: 'sea', time: 'night', boat: { heading: 0 }, cam: { pos: [0, 6, 30], target: [0, 6, -60], fov: 45, frame: 'world', abs: true, rMin: 5, rMax: 600 }, follow: false })
    const P = world.props
    P.add('ship', { x: -120, z: -260, heading: 100, lights: true }); P.add('yacht', { x: 30, z: -60, heading: 270, lights: true, tack: 'starboard' })
    P.add('fishing', { x: -30, z: -90, heading: 180, lights: true }); P.add('motor', { x: 60, z: -110, heading: 200, lights: true })
  }, [world])
  return null
}
function Dock() {
  const world = useWorld()
  useEffect(() => {
    world.reset({ place: 'dock', boat: { heading: 0 }, cam: { pos: [-16, 7, 10], target: [-1, 1, 0], fov: 35, frame: 'world', abs: true, rMin: 3, rMax: 80 } })
    const P = world.props
    world.boat.ready.then(() => {
      ;[1, 2, 3, 4].forEach((i) => P.add('fender', { at: 'a_fender_p' + i }))
      P.add('mooringLine', { from: 'a_cleat_bow_p', to: 'dock:0' }); P.add('mooringLine', { from: 'a_cleat_stern_p', to: 'dock:3' })
      P.add('mooringLine', { from: 'a_cleat_bow_p', to: 'dock:2', slack: 0.02 }); P.add('mooringLine', { from: 'a_cleat_stern_p', to: 'dock:1', slack: 0.02 })
      P.add('lifebuoy', { at: 'a_lifebuoy' })
      world.crew.add({ id: 'helm', at: 'a_helm', pose: 'helm' }); world.crew.add({ id: 's1', at: 'a_seat_p1', pose: 'sit', look: 90, color: 0xf2c230 })
      world.crew.add({ id: 'w', at: 'a_winch_primary_s', pose: 'grind', look: 0, color: 0x2f86ce }); world.crew.add({ id: 'f', at: 'a_foredeck', pose: 'point', color: 0x2f8a43 }).point(new THREE.Vector3(30, 0, -30))
      world.crew.add({ id: 'c', at: 'a_sidedeck_s', pose: 'clipOn', color: 0xd9482b }).clip('a_jackstay_s0')
    })
  }, [world])
  return null
}
function Anchor() {
  const world = useWorld()
  useEffect(() => {
    world.reset({ place: 'bay', xray: 0.8, wind: { from: 0, kn: 8 }, boat: { heading: 0 }, cam: { pos: [26, 3, 6], target: [0, -2, -14], fov: 40, frame: 'world', abs: true, rMin: 3, rMax: 200 } })
    world.boat.ready.then(() => { window.__m = world.props.add('anchor', { depth: 6, scope: +(new URLSearchParams(location.search).get('scope') || 4) }) })
  }, [world])
  return null
}
function Tacks() {
  const world = useWorld()
  useEffect(() => {
    world.reset({ place: 'sea', wind: { from: 0, kn: 12 }, boat: { x: 0, z: 300 }, cam: { pos: [0, 14, 42], target: [0, 4, 0], fov: 35, frame: 'world', abs: true, rMin: 5, rMax: 600 }, follow: false })
    const P = world.props
    P.add('yacht', { id: 'port', x: -12, z: 0, heading: 45, tack: 'port' }); P.add('yacht', { id: 'stbd', x: 12, z: 0, heading: 315, tack: 'starboard', hull: 0x1c2f4f })
    P.add('fishing', { x: 38, z: -20, heading: 250 })
  }, [world])
  return null
}
export default { tacks: Tacks, fleet: Fleet, night: Night, dock: Dock, anchor: Anchor }
