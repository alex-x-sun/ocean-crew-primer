// Branding and wording, kept in one place. To make your own edition, change the values below:
// the app name, the boat, the level names, the organisation-specific copy and the links.

export const BRAND = {
  storageKey: 'ocean-crew-primer', // prefix for progress saved in the browser
  // App name, drawn as: before [highlighted] after
  name: { before: 'Ocean', mark: 'Crew', after: 'Primer' },
  boat: 'large ocean yacht', // "a large ocean yacht"
  boats: 'Large ocean yachts',
  yacht: 'Ocean Yacht', // the boat's name in lesson texts
  fleet: 'other boats in the fleet',

  // Course levels
  levels: {
    L1: { name: 'Fundamentals', title: 'Crewing Basics & Safety' },
    L2: { name: 'Offshore', title: 'Offshore Life, Trim & COLREGS' },
    L3: { name: 'Spinnaker', title: 'Asymmetric Spinnaker & Advanced Trim' },
  },
  l3Toggle: 'Spinnaker lessons',
  l3Tag: 'Spinnaker',
  stepL2: '(Offshore)',
  stepL3: '(Spinnaker)',

  text: {
    bowlineQ: 'Which knot secures the headsail (jib / genoa / yankee) sheets to the clew?',
    boatSpecs: 'A typical 70 ft ocean yacht: 95 ft mast, 11 winches, twin coffee grinders, twin helms, 24 bunks, watertight bulkheads.',
    zoneQ: 'The area around the mainsheet & traveller is a danger zone. How do you cross it?',
    zoneTitle: 'Staying on the Boat: High Side, Mainsheet Zone & Clipping On',
    zoneBullet: 'Stay out of the danger zone around the mainsheet & traveller.',
    sameNames: 'Every crew member is trained with',
    safetyBrief: 'This is the standard safety-brief rule. And otherwise — stay out of the mainsheet zone.',
    commandsGoal: 'Recognise the standard deck commands, know your action at each call — and when NOT to jump the gun.',
    spinnakerIntro: 'Spinnaker preview',
    spinnakerSkip: 'Skip it if you’re starting with the fundamentals.',
    litterQ: 'A sandwich wrapper blows overboard. What’s the seamanlike way to treat it?',
    mooringQ: 'Minimum mooring lines on a large yacht?',
    quizSource: 'drawn from typical offshore crew assessment topics',
    assessedAboard: 'Still to learn and practise aboard, with your skipper or instructor:',
    assessorKnots: 'Tie any 3 knots chosen by your instructor',
    agility: 'Agility on board: get into a top bunk, pass under the traveller in full gear, climb aboard from the dock, grind a loaded winch as a pair',
  },

  // Sharing and open-source extras
  siteUrl: 'https://ocean-crew-primer.vercel.app',
  github: 'https://github.com/alex-x-sun/ocean-crew-primer',
  footer: { license: 'MITNC-1.0 License', author: 'alex-x-sun', authorUrl: 'https://github.com/alex-x-sun', note: 'Free to fork for your sailing club or crew' },
  shareScores: true, // "Copy score & challenge your crew" buttons

}

export const appName = `${BRAND.name.before} ${BRAND.name.mark} ${BRAND.name.after}`.trim()
