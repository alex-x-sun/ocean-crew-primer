/* More to explore: the safety brief as a walk round the boat. On deck first, then below with the deck ghosted.
   Tap a point and the camera goes there; the brief is a collection, never a test. */
import { Explorer, moor } from './aboard.jsx'

const DOCK = { place: 'dock', time: 'day', wind: { from: 300, kn: 5 }, boat: { heading: 0, sails: 'down' } }
const wide = (world, k) => Math.max(1, k / (world.camera.aspect || 1.5))

/* BriefDeck: where the deck safety gear lives on this boat. */
export function BriefDeck({ done }) {
  const build = (world) => {
    const b = world.boat, L = b.dims?.loa || 12.4
    const it = (id, at, parts, label, note, cam) => (!parts || parts.some((p) => b.has(p)) ? { id, at, parts, label, note, cam } : null)
    const A = (n) => (b.anchor(n) ? n : null)
    return [
      it('lifebuoy', 'a_lifebuoy', ['lifebuoy'], 'Lifebuoy and light', 'The first thing over the side when someone goes in. It floats, it shows where they are, and it gives them something to hold. Anyone may throw it: do not wait to be told.', { az: 150, el: 18, r: L * 0.32 }),
      it('danbuoy', 'part:danbuoy', ['danbuoy'], 'Danbuoy', 'A tall flag on a float, thrown with the lifebuoy. In waves a head disappears at fifty metres: the flag does not.', { az: 165, el: 16, r: L * 0.4 }),
      it('liferaft', 'a_liferaft', ['liferaft'], 'Liferaft', 'Only on the skipper’s word, and only when the boat can no longer keep you. The painter stays tied to the boat: you step UP into a liferaft.', { az: 195, el: 28, r: L * 0.36 }),
      it('jackstay', 'a_sidedeck_p', ['jackstay_p', 'jackstay_s'], 'Jackstays', 'Webbing along each side deck. Clip your tether to it and you can walk the length of the boat without unclipping. At night, in rough weather, or whenever you are told.', { az: 232, el: 34, r: L * 0.5 }),
      A('a_dring_1') && it('dring', 'a_dring_1', null, 'Clip-on points', 'Strong points by the companionway and the helm. Clip on BEFORE you come up the steps, and unclip only once you are back below.', { az: 170, el: 36, r: L * 0.34 }),
      it('boom', 'a_boom_end', null, 'The boom', 'The hardest thing on the boat, at head height, and it can cross without warning. Know where it is before you stand up, and stay out of the mainsheet’s sweep.', { az: 140, el: 14, r: L * 0.55 }),
      it('winch', 'a_winch_primary_s', ['winch_primary_s', 'winch_primary_p'], 'Winches', 'Great loads on a small drum. Fingers clear, turns on clockwise, and the handle goes back in its pocket: never left in the winch.', { az: 150, el: 30, r: L * 0.36 }),
      it('hatch', 'part:hatch_fore', ['hatch_fore'], 'Hatches and deck gear', 'An open hatch is a hole in the deck; a closed one is slippery when wet. Hatches, blocks, cleats and ropes are the trip hazards: never run.', { az: 60, el: 36, r: L * 0.42 }),
      it('platform', 'a_platform', ['swim_platform'], 'The way back aboard', 'The stern platform and its ladder: the lowest point of the boat, and where someone in the water is brought back. Ask where the recovery sling is kept.', { az: 175, el: 16, r: L * 0.5 }),
      it('companionway', 'part:companionway', ['companionway'], 'Companionway', 'Go down the steps backwards, facing them, one hand for the boat. In bad weather the washboards go in, to keep the sea out of the cabin.', { az: 170, el: 30, r: L * 0.4 }),
    ]
  }
  return <Explorer spec={DOCK} build={build} done={done}
    overview={(w) => { const L = w.boat?.dims?.loa || 12.4; return { target: [0, L * 0.1, L * 0.12], az: 150, el: 24, r: L * 1.3 * wide(w, 1.25), fov: 35 } }}
    hint="The skipper walks you round the deck. Tap each glowing point to hear what it is for."
    closing="That is the deck. On a real boat, put your hand on each one." />
}

// [interior kind, [x as a share of half the beam, height m, z as a share of half the length], name, what the brief says]
const BELOW = [
  ['gas', 'valve', [-0.62, 0.75, 0.3], 'Gas shut-off', 'Gas is heavier than air and sinks into the bilge. Off at the valve whenever the stove is not in use, and off at the bottle at night.'],
  ['blanket', 'blanket', [-0.3, 0.55, 0.13], 'Fire blanket', 'By the galley, within reach but not over the stove. For a pan fire: lay it over, gas off, and leave it there.'],
  ['ext1', 'extinguisher', [0.72, 0.06, 0.1], 'Extinguishers', 'One by each way out, so you fight a fire with your escape behind you. Aim at the base of the flames.'],
  ['ext2', 'extinguisher', [0.18, 0.06, -0.42], 'Extinguisher, forward', 'The second one, by the forward cabin. Count them on your boat and note where each lives.'],
  ['radio', 'radio', [0.8, 0.7, -0.08], 'VHF radio', 'Channel 16. Under the red cover is the DISTRESS button: lift, press and hold five seconds, and the boat sends her name and position by herself. Anyone may use it if the skipper cannot.'],
  ['flares', 'flares', [0.62, 0.3, 0.3], 'Flares', 'In a dry box near the steps. Red for distress, white to say “here I am”. Read the instructions printed on them now, not on the night.'],
  ['bag', 'bag', [0.5, 0.06, 0.26], 'Grab bag', 'Goes with you into the liferaft: water, a handheld radio, flares, a torch. It lives by the steps.'],
  ['aid', 'bag', [-0.7, 0.6, -0.12], 'First aid kit', 'Say so at the brief if you take medicine or have an allergy, and say early if you feel seasick. The kit and a torch live here.'],
  ['pump', 'pump', [0.5, 0.5, 0.56], 'Bilge pump', 'A manual pump worked from the cockpit, and an electric one. Find the handle now: it is always clipped close by.'],
  ['sc_heads', 'seacock', [0.5, 0.02, -0.22], 'Seacocks', 'Every hole below the waterline has a valve. Handle in line with the pipe is open; across it is shut. A soft wooden bung is tied beside each, in case the fitting breaks.'],
  ['sc_galley', 'seacock', [-0.55, 0.02, 0.06], 'Seacock, galley', 'Another one, under the sink. The skipper will show you the plan of where they all are.'],
]

/* BriefBelow: the same walk below decks. */
export function BriefBelow({ done }) {
  const build = (world) => {
    const d = world.boat.dims || {}, hx = (d.beam || 4) / 2, hz = (d.loa || 12.4) / 2, L = d.loa || 12.4
    world.interior.show()
    return BELOW.map(([id, kind, p, label, note]) => {
      const at = [p[0] * hx, p[1], p[2] * hz]
      world.interior.add(kind, at, { id })
      return { id, at: { boat: [at[0], at[1] + 0.55, at[2]] }, label, note, side: at[0] < 0 ? 'l' : 'r', cam: { az: 150, el: 62, r: L * 0.46 } }
    })
  }
  return <Explorer spec={DOCK} build={build} done={done} prep={moor}
    overview={(w) => { const L = w.boat?.dims?.loa || 12.4; return { target: [0, 0.6, 0.8], az: 135, el: 52, r: L * 1.35 * wide(w, 1.2), fov: 35 } }}
    hint="Now below, with the deck taken away. Tap each thing: on a real boat you would open the locker."
    closing="That is everything below. If anything was not clear, ask: that is what a brief is for." />
}
