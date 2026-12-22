// Side lessons on making sail smaller: slab reefing the main, and furling or changing the headsail.
import { Callout, Stepper } from '../components/ui.jsx'
import { bt, Bt, is } from '../boats.js'
import { scenes } from './voyage/lazyScenes.js'
const _moresail = scenes(() => import('./voyage/scenes/more-sail.jsx'))
const { Reefing, Furling } = _moresail

const P = ({ children }) => <p className="text-[0.9375rem] leading-relaxed mb-2">{children}</p>
export const reefing = {
  id: 'reef', title: 'Slab Reefing & Shaking Out', minutes: 4,
  steps: [
    { kind: 'look', title: 'VMT down, TMV up', bodyIn: 'centre', say: <p>Reefing makes the mainsail smaller when the wind gets up. It is done often, and the order never changes. Two memory hooks carry it.</p>, body: <div className="w-full max-w-[600px] mx-auto">
      <div className="grid sm:grid-cols-2 gap-2 my-2">
        <div className="rounded-xl bg-navy text-white p-3"><div className="text-2xl font-black text-l1">V · M · T</div><div className="text-sm">Take the power off: <b>V</b>ang off → <b>M</b>ainsheet eased → <b>T</b>opping lift up (it holds the boom)</div></div>
        <div className="rounded-xl bg-navy text-white p-3"><div className="text-2xl font-black text-l2">T · M · V</div><div className="text-sm">Put it back: <b>T</b>opping lift off → <b>M</b>ainsheet in → <b>V</b>ang on</div></div>
      </div>
    </div> },
    { kind: 'do', title: 'Putting in a reef, in order', say: <>
      <p>In between the two hooks, the sail comes down a slab: the luff first, then the clew. Do it on the boat, one job at a time, and watch the heel.</p>
      <p><b>Shaking a reef out</b> goes the other way round, and the order matters: let off the <b>reefing line at the clew first</b>, then the luff. Luff first can pull the sail’s slides out of the mast track.</p>
    </>, scene: Reefing },
  ],
}

export const headsails = {
  id: 'headsail', get title() { return is('furl') ? `Furling the ${Bt('headsail')}` : 'Changing Headsails' }, minutes: 4,
  steps: [
    { kind: 'look', boats: ['cruiser'], title: 'Roll it in, roll it out', body: () => <>
      <P>A cruising {bt('headsail')} lives on a <b>roller furler</b>: you reef it by rolling a few turns in, and put it away by rolling it all the way. Nobody goes to the bow.</P>
      <Callout tone="tip">Always keep a hand on the line that is NOT doing the work: ease the sheet as the furling line comes in, and hold the furling line as the sheet lets the sail out.</Callout>
    </> },
    { kind: 'look', boats: ['ocean', 'keelboat'], title: 'Count the time with no headsail', body: <>
      <P>A headsail change is judged by how long the boat has <b>no trimmed headsail</b>, not by the total time. So the new sail is hanked on below the old one before the old one comes down.</P>
      <Callout tone="tip">Bow, mast and cockpit work together: keep your head up and watch the other end of the boat.</Callout>
    </> },
    { kind: 'do', boats: ['ocean', 'keelboat'], title: 'A fast headsail change', say: <p>Six moves. Step through them and picture where you would be standing.</p>, render: () => <Stepper scenes={[
      { title: '1 · New sail up: tack first, windward side', body: <p className="text-sm">Bring the new sail up from below <b>tack first</b> and along the <b>windward</b> side to the bow. Tack it on and hank it to the bottom of the forestay.</p> },
      { title: '2 · Prepare the halyard', body: <p className="text-sm">Halyard on its winch, clutch released, halyard <b>flaked</b> so it runs. Foredeck crew line up along the foot.</p> },
      { title: '3 · Drop at the bow’s speed', body: <p className="text-sm">On the signal from the bow, ease the halyard smoothly: <b>only as fast as the hanks can be undone</b>. Tie the old sail down.</p> },
      { title: '4 · Swap sheets: working sheet first', body: <p className="text-sm">The cockpit eases the sheets; they move from the old clew to the new, <b>working sheet first</b>. Move the leeward car to its new place.</p> },
      { title: '5 · Swap the halyard: never let go', body: <p className="text-sm">The halyard moves from the old head to the new one. <b>Never let go of the end</b>, even once it is on.</p> },
      { title: '6 · Hoist, then trim at once', body: <p className="text-sm">Hoist when bow, mast and cockpit are ready. Ease enough sheet that nobody is hoisting against a full sail, then trim straight away.</p> },
    ]} /> },
    { kind: 'do', boats: ['cruiser'], title: () => `Furling and unfurling the ${bt('headsail')}`, say: () => <>
      <p>Two lines, and one of them is always under control. Ease the working sheet just enough to keep a little tension on it, and haul the furling line steadily so the sail rolls up <b>tight and smooth</b>. If it suddenly goes hard, stop and look forward: never force it with a winch.</p>
      <p>A few turns in makes a <b>reefed {bt('headsail')}</b>: move the car forward. All the way in, the sheets wrap twice round the sail and the furling line is <b>cleated</b>. Letting it out, keep a turn on the furling line so it cannot run and snarl on the drum.</p>
    </>, scene: Furling },
  ],
}
