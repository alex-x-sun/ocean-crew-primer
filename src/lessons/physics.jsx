// Side lesson: apparent wind, the wind you actually feel on a moving boat.
import { scenes } from './voyage/lazyScenes.js'
const _moresail = scenes(() => import('./voyage/scenes/more-sail.jsx'))
const { Apparent } = _moresail

export const apparentWind = {
  id: 'apparent', title: 'The Wind You Feel: Apparent Wind', minutes: 3,
  steps: [
    { kind: 'do', title: 'Ride a bike on a still day', say: <>
      <p>Cycle on a windless day and you still feel a breeze in your face. A moving boat feels the same.</p>
      <p><b>Navy</b> is the true wind, <b>blue</b> the wind of your own speed. Their sum, in <b>orange</b>, is the <b>apparent wind</b>: what the sails and tell tales answer to.</p>
    </>, scene: Apparent },
  ],
}
