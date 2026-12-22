// Stand-ins used only while map.js, things.js or quests.js are not there: open water, two marks, one passage.
import * as THREE from 'three'

export function buildMap() {
  const group = new THREE.Group()
  // one low island so that grounding and the chart can be tried
  const isle = new THREE.Mesh(new THREE.ConeGeometry(120, 26, 24), new THREE.MeshStandardMaterial({ color: 0x8aa06a, roughness: 1 }))
  isle.position.set(520, 6, -380); group.add(isle)
  const depthAt = (x, z) => { const d = Math.hypot(x - 520, z + 380); return d < 95 ? 0 : Math.min(40, (d - 95) * 0.12) }
  return {
    group, size: 3000, depthAt, heightAt: (x, z) => Math.max(0, 26 * (1 - Math.hypot(x - 520, z + 380) / 120)),
    places: { home: { x: 0, z: 0, name: 'Home', kind: 'harbour' }, east: { x: 420, z: -60, name: 'East mark', kind: 'mark' }, north: { x: 160, z: -520, name: 'North mark', kind: 'mark' } },
    spawn: { x: 0, z: 0, heading: 80 }, lanes: [], update() {}, dispose() { isle.geometry.dispose(); isle.material.dispose() },
  }
}

export function mark({ colour = 0xf2c230 } = {}) {
  const group = new THREE.Group()
  const m = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 1.1, 2.6, 12), new THREE.MeshStandardMaterial({ color: colour, roughness: 0.6 }))
  m.position.y = 1; group.add(m)
  const top = new THREE.Mesh(new THREE.SphereGeometry(0.45, 10, 8), m.material); top.position.y = 2.9; group.add(top)
  return { group, radius: 1.5, update(dt, t) { group.rotation.z = Math.sin(t * 1.3) * 0.06 }, dispose() { m.geometry.dispose(); top.geometry.dispose(); m.material.dispose() } }
}
export const things = { mark }

export const QUESTS = [{
  id: 'stub-shakedown', title: 'Shakedown', blurb: 'Round the east mark, then beat up to the north mark.', kind: 'passage', chartIcon: '1', requires: [],
  wind: { from: 250, kn: 13 }, time: 'day',
  setup(game) {
    const f = game.flag
    const b = game.boat, D = Math.PI / 180, hd = b.heading * D, up = game.world.wind.from * D // laid from where she starts: one mark ahead, one upwind of it
    const e = { x: b.x + Math.sin(hd) * 380, z: b.z - Math.cos(hd) * 380 }
    f.east = game.spawn(mark({}), e); f.north = game.spawn(mark({ colour: 0xd0683a }), { x: e.x + Math.sin(up) * 480, z: e.z - Math.cos(up) * 480 })
    game.marker(f.east, 'First mark'); game.say('Skipper', 'Out to the first mark. Keep her on a reach.')
  },
  tick(game) {
    const f = game.flag
    if (!f.gotEast && game.near(f.east, 30)) { f.gotEast = true; game.world.audio?.play('bell'); game.marker(f.north, 'Upwind mark'); game.say('Skipper', 'Round she goes. Now upwind: she will not point straight at it. Tack.') }
    if (f.gotEast && !f.gotNorth && game.near(f.north, 30)) { f.gotNorth = true; game.world.audio?.play('bell') }
  },
  goal: { title: 'Round the first mark, then the upwind mark', doneText: 'Both marks rounded.',
    checks: (game) => [
      { label: 'First mark', ok: !!game.flag.gotEast, off: 'Steer for the yellow mark ahead.' },
      { label: 'Upwind mark', ok: !!game.flag.gotNorth, off: game.flag.gotEast ? (game.boat.pointOfSail === 'in irons' ? 'In irons: bear away until the sails fill, then tack later.' : 'It is upwind: zig-zag, tacking through the wind.') : 'After the first mark.' },
    ] },
  reward: { stamp: 'shakedown', text: 'She is yours to sail.' },
}]
