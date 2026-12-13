// Branding and wording, kept in one place. To make your own edition, change the values below:
// the app name, the boat, the level names, the organisation-specific copy and the links.

export const BRAND = {
  storageKey: 'ocean-crew-primer', // prefix for progress saved in the browser
  // App name, drawn as: before [highlighted] after
  name: { before: 'Ocean', mark: 'Crew', after: 'Primer' },
  boat: 'large ocean racer', // "a large ocean racer"
  boats: 'Large ocean racers',
  yacht: 'Racing Yacht', // the boat's name in lesson texts
  fleet: 'other boats in the fleet',

  // Course levels
  levels: {
    L1: { name: 'Fundamentals', title: 'Crewing Basics & Safety' },
    L2: { name: 'Offshore', title: 'Offshore Life, Trim & COLREGS' },
    L3: { name: 'Racing & Spinnaker', title: 'Asymmetric Spinnaker, Racing Trim & RRS' },
  },
  l3Toggle: 'Racing & spinnaker lessons',
  l3Tag: 'Racing',
  stepL2: '(Offshore)',
  stepL3: '(Racing & Spinnaker)',

  text: {
    bowlineQ: 'Which knot secures the headsail (jib / genoa / yankee) sheets to the clew?',
    boatSpecs: 'A typical 70 ft ocean racer: 95 ft mast, 11 winches, twin coffee grinders, twin helms, 24 bunks, watertight bulkheads.',
    zoneQ: 'The area around the mainsheet & traveller is a danger zone. How do you cross it?',
    zoneTitle: 'Staying on the Boat: High Side, Mainsheet Zone & Clipping On',
    zoneBullet: 'Stay out of the danger zone around the mainsheet & traveller.',
    sameNames: 'Every crew member is trained with',
    safetyBrief: 'This is the standard safety-brief rule. And otherwise — stay out of the mainsheet zone.',
    commandsGoal: 'Recognise the standard deck commands, know your action at each call — and when NOT to jump the gun.',
    spinnakerIntro: 'Racing & spinnaker preview',
    spinnakerSkip: 'Skip it if you’re starting with the fundamentals.',
    litterQ: 'A sandwich wrapper blows overboard. What’s the seamanlike way to treat it?',
    mooringQ: 'Minimum mooring lines on a large yacht?',
    quizSource: 'drawn from typical offshore crew assessment topics',
    assessedAboard: 'Still to learn and practise aboard, with your skipper or instructor:',
    assessorKnots: 'Tie any 3 knots chosen by your instructor',
    agility: 'Agility on board: get into a top bunk, pass under the traveller in full gear, climb aboard from the dock, grind a loaded winch as a pair',
    nightQ: '02:00, mid-ocean, racing. Two race yachts converge. Which rules apply?',
    rulesBullet: 'Racing: clear astern keeps clear; a tacking boat keeps clear; mark-room zone = 3 lengths (some races extend it); RRS dawn → dusk only.',
    markTitle: 'Mark-room zone (Rule 18)',
    markSvg: 'mark-room zone',
  },

  // Sharing and open-source extras
  siteUrl: 'https://ocean-crew-primer.vercel.app',
  github: 'https://github.com/alex-x-sun/ocean-crew-primer',
  footer: { license: 'MIT License', author: 'alex-x-sun', authorUrl: 'https://github.com/alex-x-sun', note: 'Free to fork for your sailing club or crew' },
  shareScores: true, // "Copy score & challenge your crew" buttons

  // Mark-room question in the rules arena
  markroom: {
    q: 'Under the standard Racing Rules of Sailing, how big is the mark-room zone?',
    options: [
      { t: '3 boat lengths', ok: true, why: 'Rule 18: the zone is 3 boat lengths (some race instructions extend it). Overlapped at the zone → the outside boat gives the inside boat mark-room.' },
      { t: '5 boat lengths', ok: false, why: 'Some events extend the zone in their sailing instructions, but the standard RRS zone is 3.' },
      { t: '2 boat lengths', ok: false, why: '2 lengths is the luffing distance, not the zone.' },
    ],
  },
}

export const appName = `${BRAND.name.before} ${BRAND.name.mark} ${BRAND.name.after}`.trim()
