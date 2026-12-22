// Lessons beyond the crew handbook, written from primary sources and cited on screen:
// lights at night and sound signals (COLREGs), taking the helm, and calling for help on the VHF.
import { Bullets, Callout } from '../components/ui.jsx'
import { scenes } from './voyage/lazyScenes.js'
const _morenight = scenes(() => import('./voyage/scenes/more-night.jsx'))
const { OwnLights, ReadLights, Signals } = _morenight
const _moresail = scenes(() => import('./voyage/scenes/more-sail.jsx'))
const { Helm } = _moresail

const KEELED = ['ocean', 'cruiser', 'keelboat', 'catamaran', 'ketch']

// Where the facts come from, shown under the last step of each lesson.
const SRC = {
  colregs: ['COLREGs, Part C: Lights and Shapes (Rules 20–31), USCG Navigation Center', 'https://www.navcen.uscg.gov/sites/default/files/pdf/navRules/Rules20-31.pdf'],
  sound: ['COLREGs, Part D: Sound and Light Signals (Rules 32–37), UK SI 1989/1798', 'https://www.legislation.gov.uk/uksi/1989/1798/schedule/part/D./made'],
  gmdss: ['GMDSS VHF DSC procedures for small boat users, UK Maritime and Coastguard Agency', 'https://www.gov.uk/government/publications/gmdss-sea-areas-and-procedures-for-small-boat-users/gmdss-vhf-dsc-procedures-for-small-boat-users'],
  rya: ['Maydays and Pan Pan, Royal Yachting Association', 'https://www.rya.org.uk/blog/maydays-and-pan-pan'],
  helm: ['How to steer with confidence: ship’s wheel or tiller explained, Classic Sailing', 'https://classic-sailing.com/article/how-to-steer-with-confidence-ships-wheel-or-tiller-explained/'],
  gybe: ['How to gybe safely, Practical Boat Owner', 'https://www.pbo.co.uk/seamanship/how-to-gybe-safely-105669'],
}
function Sources({ ids }) {
  return (
    <div className="mt-4 text-[0.75rem] text-slate-500">
      <div className="font-bold uppercase tracking-wide mb-0.5">Sources</div>
      <ul className="space-y-0.5">{ids.map((k) => <li key={k}><a className="underline" href={SRC[k][1]} target="_blank" rel="noopener noreferrer">{SRC[k][0]}</a></li>)}</ul>
    </div>
  )
}

// ---------- Lights ----------
export const lights = {
  id: 'lights', title: 'Lights at Night: What Is That Ship Doing?', minutes: 5, boats: KEELED,
  steps: [
    { kind: 'do', title: 'Your own lights, seen from outside', say: <p>At night a boat is just a few dots of light. Each one shines over a fixed arc, so the colours you can see tell you which way she is pointing. Start with your own boat: walk round her in the dark.</p>, scene: OwnLights },
    { kind: 'do', title: 'What is that ship doing?', say: <p>Now the other way round. There is a vessel ahead and all you have is her lights. Turn her and read them: red is her port side, green her starboard, red and green together is her bow, and white alone is her stern.</p>, scene: ReadLights },
    { kind: 'look', title: 'Lights that say “keep clear”', bodyIn: 'centre', say: <p>Some vessels cannot get out of your way, and at night they say so with extra lights. If you see any of these, tell the watch leader and keep well clear.</p>, body: <>
      <Callout tone="tip" title="Rule of thumb">Red to red, green to green: if you see her red and she sees yours, you are passing port to port.</Callout>
      <Bullets items={['Two all-round RED, one above the other: not under command.', 'RED, WHITE, RED: restricted in her ability to manoeuvre.', 'Three REDS: constrained by her draught (a big ship in a channel).', 'GREEN over WHITE: trawling. RED over WHITE: fishing.', 'All-round WHITE in the fore part (and a second, lower, aft if she is big): at anchor.']} />
      <Sources ids={['colregs']} />
    </> },
  ],
}
// ---------- Sound signals ----------
// s = short (about 1 s), p = prolonged (4–6 s): Rule 32.
export const sound = {
  id: 'sound', title: 'Sound Signals: Hooters, Horns and Fog', minutes: 4,
  steps: [
    { kind: 'do', title: 'Short and long blasts that mean something', say: <><p>One short blast is not hello: she is telling you what she is about to do. In fog, the horn tells you what kind of vessel is out there. Turn the sound on and ask her.</p><Sources ids={['sound']} /></>, scene: Signals },
  ],
}

// ---------- Taking the helm ----------
export const helm = {
  id: 'helm', title: 'Taking the Helm', minutes: 5,
  steps: [
    { kind: 'look', title: 'Tiller or wheel: which way does she go?', bodyIn: 'centre', say: <p>Sooner or later the skipper says “Take the helm.” Steering is less about strength than about patience: the boat answers slowly, so small moves and a fixed point to aim at beat big swings.</p>, body: <div className="grid sm:grid-cols-2 gap-2 w-full max-w-[600px] mx-auto">
      {[['Tiller', ['Push the tiller to PORT and the bow goes to STARBOARD: the tiller goes the opposite way.', 'Sit on the windward side so you can see the sails and what’s ahead.']],
        ['Wheel', ['Like a car: turn the top of the wheel the way you want the bow to go.', 'It takes several turns to reach full rudder. A mark on the wheel shows when the rudder is centred.']],
        ['Take over properly', ['Before you take the helm ask: the course, which sails are up, the point of sail, and anything to watch for.', 'Say “I have the helm” so there is never a moment with nobody steering.']],
        ['Aim at something', ['Pick a fixed point ahead: a headland, a cloud, a star. Check the compass now and then.', 'Small correction, wait, then ease back BEFORE she reaches the course, or she will overshoot.']],
      ].map(([t, items]) => <div key={t} className="rounded-xl border border-slate-200 bg-white p-3"><div className="font-extrabold text-sm text-navy mb-1">{t}</div><ul className="text-[0.8438rem] space-y-1 list-disc pl-4">{items.map((x) => <li key={x}>{x}</li>)}</ul></div>)}
    </div> },
    { kind: 'do', title: 'Take the helm', say: <p>She is yours. Bring her on to the course and hold it: small moves, then wait. Your wake shows how straight you kept her. Then steer <b>by the wind</b>, keeping the tell tales flying with the helm alone.</p>, scene: Helm },
    { kind: 'look', title: 'Downwind: watch for an accidental gybe', bodyIn: 'centre', say: <p>The one thing a new helm must know about steering downwind: go a little too far and the boom comes across on its own.</p>, body: <>
      <Bullets items={['Sailing downwind, if you steer too far the wind gets behind the mainsail and the boom can slam across without warning.', 'Warning signs: the wind indicator swings towards the boom’s side, the headsail collapses behind the main, the leech of the main starts to flick.', 'Steer back towards the wind a little at once, and call it out.', 'A preventer, rigged from the boom end forward, slows the boom down. It doesn’t stop a gybe, so keep steering carefully.']} />
      <Sources ids={['helm', 'gybe']} />
    </> },
  ],
}

// ---------- Calling for help on the VHF ----------
export const vhf = {
  id: 'vhf', title: 'Calling for Help on the VHF', minutes: 5,
  steps: [
    { kind: 'look', title: 'MAYDAY or PAN PAN?', bodyIn: 'centre', say: <p>If the skipper is hurt or overboard, you may be the one on the radio. Two words cover nearly every emergency call, and Channel 16 is the channel coastguards and nearby boats listen to.</p>, body: <div className="w-full max-w-[600px] mx-auto">
      <Bullets items={['MAYDAY: grave and imminent danger to the boat or to life. Fire, sinking, man overboard.', 'PAN PAN: serious but not immediately life-threatening. Engine failure, damage, someone ill.', 'For a MAYDAY on a DSC radio: lift the cover and press and HOLD the red DISTRESS button. It sends your position and identity automatically.', 'Then say the voice MAYDAY on Channel 16, once the alert is acknowledged or after about 15 seconds.', 'For a PAN PAN don’t press the red button: send an urgency call from the DSC menu, or call on Channel 16.']} />
      <Callout tone="tip" title="Make it easy">Keep a MAYDAY card by the radio with the boat’s name, call sign and MMSI written on it. Fill in the blanks and read it out.</Callout>
    </div> },
    { kind: 'look', title: 'The MAYDAY, in the order you say it', bodyIn: 'centre', say: <p>A MAYDAY always goes in the same order, so that help can start moving even if the call is cut off half way. Position comes first in the message for that reason.</p>, body: <div className="w-full max-w-[600px] mx-auto">
      <ol className="list-decimal pl-5 space-y-1.5 text-[0.9375rem]">
        <li>Press and hold the red <b>DISTRESS</b> button: on a DSC radio the alert goes first and sends your position.</li>
        <li>“<b>MAYDAY, MAYDAY, MAYDAY</b>, this is” + the boat’s name three times, call sign, MMSI.</li>
        <li>“MAYDAY” + name, call sign and MMSI once more.</li>
        <li>Your <b>position</b>.</li>
        <li><b>What is wrong.</b></li>
        <li><b>What help you need.</b></li>
        <li>How many <b>people on board</b>.</li>
        <li>Anything else that helps, then “<b>OVER</b>”, and listen.</li>
      </ol>
      <Sources ids={['gmdss', 'rya']} />
    </div> },
  ],
}
