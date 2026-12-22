import { scenes } from './lazyScenes.js'
const anchor = scenes(() => import('./scenes/anchor.jsx'))
const home = scenes(() => import('./scenes/home.jsx'))

// Part 4 of the day sail: lunch at anchor, and back to the berth.
export const lessons = [
  {
    id: 'anchor', title: 'Anchoring', minutes: 5,
    steps: [
      { kind: 'do', title: 'Pick your spot', scene: anchor.AnchorSpot, say: <>
        <p>Lunch in a bay. We want <b>shelter</b>, a <b>good bottom</b> for the anchor to dig into, and between <b>4 and 10 metres</b> of water.</p>
        <p>An anchored boat swings round her anchor whenever the wind shifts. The whole circle has to be clear of the shallows, the shore and the neighbours.</p>
      </> },
      { kind: 'do', title: 'How much chain?', scene: anchor.AnchorScope, say: <>
        <p>Head slowly into the wind. When she has stopped, let the anchor go, then go gently astern, paying out chain as she drops back.</p>
        <p>Chain out: about <b>4 to 5 times the depth</b>. It is the weight of chain lying on the bottom that keeps the pull flat, and a flat pull is what makes an anchor dig in.</p>
      </> },
    ],
  },
  {
    id: 'home', title: 'Back Alongside', minutes: 6,
    steps: [
      { kind: 'do', title: 'Alongside again', scene: home.ComeAlongside, say: <>
        <p>Before we come in: fenders out on the side we will lie on, and a bow line and a stern line made ready, led outside everything.</p>
        <p>Step ashore, never jump. Then the same four as this morning: <b>bow line, stern line, two springs</b>, each on its cleat with an O-X-O.</p>
      </> },
      { kind: 'do', title: 'Stern-to, the Mediterranean way', scene: home.SternTo, say: <>
        <p>In many harbours there is no room to lie alongside. Boats moor <b>stern-to</b>: stern to the quay, bow held off by a mooring line or the anchor.</p>
        <p><b>Two stern lines</b>, one each side, straight back so they do not cross. <b>Fenders both sides</b> and across the stern. Tight enough that she cannot touch the quay, with room left to step ashore.</p>
      </> },
      { kind: 'look', title: 'Put her to bed', scene: home.PutToBed, say: <>
        <p>A boat is left ready for the next time she is needed: sheets coiled and hung, handles in their pockets, sail covered, nothing loose.</p>
        <p>That was a day’s sailing: you have named her, rigged her, sailed her round the wind, tacked, gybed, kept clear of the traffic, got someone back out of the water and brought her home.</p>
        <p>On a real deck it will feel new again, and then very quickly it will not.</p>
      </> },
    ],
  },
]
