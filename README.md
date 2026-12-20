# Ocean Crew Primer

[![License: MITNC-1.0](https://img.shields.io/badge/license-MITNC--1.0-14213D.svg)](LICENSE)
[![Live demo](https://img.shields.io/badge/live-ocean--crew--primer.vercel.app-F2C230.svg)](https://ocean-crew-primer.vercel.app)

![Ocean Crew Primer: turning the 3D yacht, trimming the headsail by its tell tales, and the COLREGS arena](assets/demo.gif)

A free, interactive primer for new offshore sailing crew. In about two hours of hands-on labs you learn
the parts of the yacht, sail trim by the tell tales, the tack and gybe calls, the rules of the road
(COLREGS) and the man-overboard drill, so day one on deck already feels familiar.

**Try it:** https://ocean-crew-primer.vercel.app opens straight on the first lesson, or jump into a lab:
[Sail Like a Wing](https://ocean-crew-primer.vercel.app/#/l/ph.1/2) ·
[Trim with Tell-Tales](https://ocean-crew-primer.vercel.app/#/l/2.2/2) ·
[COLREGS 8/8 Challenge](https://ocean-crew-primer.vercel.app/#/l/5.2/2) ·
[3D Yacht Anatomy](https://ocean-crew-primer.vercel.app/#/l/1.1/1)

## Features

- **Zero login.** No account, no tracking, no backend. Progress is saved in the browser (`localStorage`).
- **Pure client-side static app.** Vite + React + Tailwind, every diagram drawn as SVG (the 3D yacht too, no WebGL). Host it anywhere that serves files.
- **Works fully offline.** On the first visit a service worker saves the whole app (every lesson, diagram and font, about 1 MB), so it opens and runs at sea with no signal. Add it to your home screen to use it like an app. `npm run build:single` also makes one self-contained HTML file you can email or put on a USB stick.
- **A short guided course, then lessons to go further.** The course runs in order: speak the language (directions, the parts of your boat, sails and lines, the calls you hear on deck), why a boat sails (the physics), staying safe on deck, and your first tack and gybe, then a 6-question readiness check. After that, **Going further** opens: what to expect at your safety brief, taking the helm, sail trim, reefing and headsails, rules of the road, lights at night and sound signals, mooring alongside and stern-to, anchoring, emergencies, calling for help on the VHF, life offshore and an A–Z of sailing words, filtered for the boat you picked. Each lesson runs idea → one focused interaction → scenario check.
- **Knots, open any time.** Seven knots, with the four must-knows first (bowline, figure of eight, clove hitch, round turn & two half hitches). For each one: watch it tied step by step with the handbook drawings, put the moves in order on screen (predicting each over / under before you pick it), then practise with a real rope against the clock. A last lesson matches knots to jobs on deck, and another shows how to coil a rope and hang it up.
- **Made to share:** “Copy score & challenge your crew” after the COLREGS arena and the readiness check.

## Use it offline

1. Open https://ocean-crew-primer.vercel.app once while you have a connection. A “Saved for offline use” note appears after a few seconds.
2. Optional: add it to your home screen (iPhone: Share → Add to Home Screen; Android/Chrome: ⋮ → Install app).
3. That's it. With no signal it opens as normal and shows “Offline · everything still works”. Progress stays on the device.

## Customize for your sailing club or school in 5 minutes

1. **Branding and wording: `src/brand.js`.** The app name, the boat (“a large ocean yacht”), every organisation-specific sentence, and the links in the header
   and footer all live in this one file.
2. **Page title and share preview: `index.html`.** Title, description, Open Graph and Twitter Card tags.
   Regenerate the share image with `npm run og` after changing the brand.
3. **Syllabus: `src/content/course.js`.** The guided modules (`MODULES`) and the optional `FURTHER` lessons are listed
   there by lesson id: drop, move or reorder them freely. Give a lesson `boats: [...]` to show it only for those boat types.
4. **Copy and questions: `src/lessons/basics.jsx`, `m1.jsx` … `m6.jsx`, `physics.jsx`, `extra.jsx`, `seamanship.jsx` (lights, sound signals, helming and VHF, each citing its sources on screen), `capstone.jsx`.** Plain text inside each lesson; the
   readiness-check questions are the `QUIZ` list at the top of `capstone.jsx`.
5. **Colours: `src/shared/tokens.js` and `src/index.css`.**

Then `npm run build` and deploy the `dist/` folder.

## Develop

    npm install
    npm run dev            # local dev server
    npm run build          # static site in dist/
    npm run build:single   # one self-contained HTML file in dist-single/
    npm run demo           # record assets/demo-1280x720.mp4, assets/demo.gif and public/og-image.png
    npm run og             # only the 1200x630 share image
    npm run fuzz           # random-sequence test: seeded random clicks, taps, drags, keys and navigation on desktop + phone

`demo` and `og` drive a headless Chromium (set `CHROME_PATH`, or have Google Chrome installed);
`demo` also needs `ffmpeg`. Append `?preview` to the URL to unlock every step without doing the tasks.

## Layout

- `src/brand.js` — names, wording and links for this edition
- `src/shared/` — colour tokens and reusable SVG diagrams (deck plan, 3D yacht, sails, rules of the road…)
- `src/components/ui.jsx` — generic widgets (multiple choice, sequence, sorter, matcher, command drill, stepper…)
- `src/lessons/` — lesson content; `src/content/stage.jsx` — the figure and walkthrough for each step
- `src/App.jsx` + `src/study.css` — the lesson screen: big title, the figure in the centre with its notes on it, step thumbnails, Back / Next
- `scripts/` — demo media; `tools/` — development helpers

## Contributing

Corrections from sailors and instructors are the most valuable contribution: if something is wrong, unclear or only true on some boats, please [open a content correction](https://github.com/alex-x-sun/ocean-crew-primer/issues/new?template=content-correction.yml).
Bug reports, translations, new lessons and boat types are welcome too. See [CONTRIBUTING.md](CONTRIBUTING.md) for how the code is laid out and the ground rules for sailing content.

New: **Why a Boat Sails**, a 15-minute module on the physics of sailing for complete beginners: the sail as a wing (lift and drag, with live airflow), apparent wind, points of sail and the no-go zone, the keel as an underwater wing, and heel and balance. Each idea comes with one guided interaction.

New: **pick your boat**. Choose an ocean yacht, a 40-foot cruising yacht or a 22-foot keelboat when the first lesson opens (or switch any time from the top bar). The 3D boat, the deck plan, the part names and the drills follow your choice, and the app never asks you to find a part your boat does not have. Profiles live in `src/boats.js`.

## Credits

The full-page drawings (the **Handbook drawing** switch on many lessons: the yacht named, below decks, clipping on, the life jacket, winches, clutches, points of sail, tell tales, tacking, gybing, coiling a rope, look-out, give-way, man overboard and more) are the finished plates of the companion crew handbook, drawn for this project and released with it under the same licence. Sources are in `src/assets/plates/`; `src/components/Plate.jsx` lists them and how a lesson step shows them.

The knot step drawings are adapted from *Knots, Bends & Hitches for Emergency Service Personnel* (Version 02), State Government of NSW: NSW Fire Brigades & NSW Rural Fire Service, by Senior Rescue Instructor Mick Holton ([PDF](https://www.pe.ska.life.tsukuba.ac.jp/~toque/to9ue/sites/default/files/knots_bends_and_hitches.pdf)). The steps were checked against the IGKT [Sea Cadet knots](https://igkt.net/knotting-basics/38-sea-cadet-knots).

## Licence

[MIT + No Claude licence (MITNC-1.0)](https://github.com/the-shop/mitnc), see [`LICENSE`](LICENSE). Built by [alex-x-sun](https://github.com/alex-x-sun). Free to fork for your sailing club or crew.

This primer helps you arrive prepared; it is not a substitute for training aboard with a qualified skipper.
