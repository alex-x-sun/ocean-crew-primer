# Ocean Crew Primer

[![License: MITNC-1.0](https://img.shields.io/badge/license-MITNC--1.0-14213D.svg)](LICENSE)
[![Live demo](https://img.shields.io/badge/live-ocean--crew--primer.vercel.app-F2C230.svg)](https://ocean-crew-primer.vercel.app)

![Ocean Crew Primer](assets/demo.gif)

A free, interactive primer for new sailing crew, told as **one day sail on a 3D boat you can touch**.
You step aboard at the dock, learn her parts by putting a hand on them, cast off, find the wind, trim,
tack and gybe, keep clear of other boats, get a crew mate back from the water, anchor for lunch and
bring her home. By the end, day one on a real deck already feels familiar.

**Try it:** https://ocean-crew-primer.vercel.app opens straight on the first lesson, or jump in:
[Step aboard](https://ocean-crew-primer.vercel.app/#/l/aboard/1) ·
[Load a winch](https://ocean-crew-primer.vercel.app/#/l/hardware/1) ·
[Steer round the wind](https://ocean-crew-primer.vercel.app/#/l/points/1) ·
[Your first tack](https://ocean-crew-primer.vercel.app/#/l/tack/1)

## Features

- **Nothing is graded.** No quizzes, no scores, no timers, no locked steps. Every step is either LOOK (the boat shows you something) or DO (you put a hand on it). Do the "wrong" thing and the boat simply does what a real one would.
- **A real 3D boat.** The lessons run in one WebGL world (three.js): sea, sky, wind, a dock, and a boat built part by part in Blender from Python scripts (`tools/blender/`). The models are drawn from the handbook's own drawings and general knowledge of how such boats are laid out, not from photographs or plans of any particular yacht. Pick a 40-foot cruising yacht, an ocean racing yacht or a 22-foot keelboat; the model, the part names and the words follow your choice.
- **One day sail, in four chapters.** *Alongside* (step aboard, your kit, the lines, winches and clutches, casting off), *Under sail* (finding the wind, points of sail, the keel, trim, moving on deck, tacking, gybing), *When it gets busy* (look-out, who gives way, man overboard, fire, flood and the liferaft) and *Home* (anchoring, coming alongside, putting her to bed).
- **Knots, open any time.** Seven knots, with the four must-knows first (bowline, figure of eight, clove hitch, round turn & two half hitches): watch each one tied step by step, then tie it on a real rope. Plus which knot for which job, and how to coil a rope.
- **More to explore.** The safety brief, taking the helm, apparent wind, reefing, headsails, lights at night, sound signals, the VHF and an A–Z of sailing words.
- **Zero login.** No account, no tracking, no backend. Progress (the lessons you have opened) is saved in the browser (`localStorage`).
- **Static and offline.** Vite + React + Tailwind + three.js; host it anywhere that serves files. A service worker saves the app on the first visit and each boat model the first time it is used, so it keeps working at sea with no signal.

## Use it offline

1. Open https://ocean-crew-primer.vercel.app once while you have a connection, and open a lesson so your boat's model is saved too. A “Saved for offline use” note appears after a few seconds.
2. Optional: add it to your home screen (iPhone: Share → Add to Home Screen; Android/Chrome: ⋮ → Install app).
3. That's it. With no signal it opens as normal and shows “Offline · everything still works”. Progress stays on the device.

It needs a browser with WebGL, which every current phone and laptop browser has. The old single-file
HTML build (`build:single`) and the SVG-only build (`build:classic`) are gone: the 3D models do not fit in one file.

## Customize for your sailing club or school in 5 minutes

1. **Branding and wording: `src/brand.js`.** The app name, the boat (“a large ocean yacht”), every organisation-specific sentence, and the links in the header
   and footer all live in this one file.
2. **Page title and share preview: `index.html`.** Title, description, Open Graph and Twitter Card tags.
   Regenerate the share image with `npm run og` after changing the brand.
3. **Syllabus: `src/content/course.js`.** The four chapters (`MODULES`), the knots section and `MORE` are listed
   there by lesson: drop, move or reorder them freely. Give a lesson `boats: [...]` to show it only for those boat types.
4. **Copy: `src/lessons/voyage/`** for the day sail (plain text in each step's `say`), and `knots.jsx`, `seamanship.jsx`
   (lights, sound signals, helming and VHF, each citing its sources on screen), `sails.jsx`, `physics.jsx` and `extra.jsx` for the rest.
5. **Your boat: `src/boats.js`** for her words and what she has, `tools/blender/boats.py` for her shape.
6. **Colours: `src/shared/tokens.css` and `src/index.css`.**

Then `npm run build` and deploy the `dist/` folder.

## Develop

    npm install
    npm run dev            # local dev server
    npm run build          # static site in dist/
    npm run demo           # record assets/demo-1280x720.mp4, assets/demo.gif and public/og-image.png
    npm run og             # only the 1200x630 share image
    npm run fuzz           # random-sequence test: seeded random clicks, taps, drags, keys and navigation on desktop + phone

`demo` and `og` drive a headless Chromium (set `CHROME_PATH`, or have Google Chrome installed);
`demo` also needs `ffmpeg`. To rebuild a boat model, see `tools/blender/README.md` (needs Blender's Python module, `pip install bpy`).
The 3D code and each lesson's scene load only when a lesson is opened; `lab.html` is a development bench for the 3D parts and is not part of the build.

## Layout

- `src/brand.js` — names, wording and links for this edition
- `src/content/course.js` — the chapters and their lessons, in order
- `src/lessons/voyage/` — the day sail: lesson text, and `scenes/` with what each step does in 3D
- `src/lessons/` — knots and the "More to Explore" lessons
- `src/world/` — the 3D world (sea, sky, boat, camera, crew); `docs/3d.md` is its contract
- `public/models/` — the boat models, built by the scripts in `tools/blender/`
- `src/boats.js` — boat types, their words and what each one has
- `src/components/` and `src/shared/` — small widgets and colour tokens
- `src/App.jsx` + `src/study.css` — the lesson screen: title, the stage, step thumbnails, Back / Next
- `scripts/` — demo media; `tools/` — development helpers

## Contributing

Corrections from sailors and instructors are the most valuable contribution: if something is wrong, unclear or only true on some boats, please [open a content correction](https://github.com/alex-x-sun/ocean-crew-primer/issues/new?template=content-correction.yml).
Bug reports, translations, new lessons and boat types are welcome too. See [CONTRIBUTING.md](CONTRIBUTING.md) for how the code is laid out and the ground rules for sailing content.

## Credits

The boats, the sea and everything else in the 3D lessons were modelled for this project (`tools/blender/`, `src/world/`) and are released with it under the same licence.

The full-page drawings in `src/assets/plates/` (the yacht named, below decks, clipping on, winches, points of sail, tacking, man overboard and more) are the finished plates of the companion crew handbook, drawn for this project and released under the same licence. The 3D lessons have taken over from most of them; the app still shows the rope-coiling plate, and `src/components/Plate.jsx` says how to show any of the others on a step.

The knot step drawings are adapted from *Knots, Bends & Hitches for Emergency Service Personnel* (Version 02), State Government of NSW: NSW Fire Brigades & NSW Rural Fire Service, by Senior Rescue Instructor Mick Holton ([PDF](https://www.pe.ska.life.tsukuba.ac.jp/~toque/to9ue/sites/default/files/knots_bends_and_hitches.pdf)). The steps were checked against the IGKT [Sea Cadet knots](https://igkt.net/knotting-basics/38-sea-cadet-knots).

## Licence

[MIT + No Claude licence (MITNC-1.0)](https://github.com/the-shop/mitnc), see [`LICENSE`](LICENSE). Built by [alex-x-sun](https://github.com/alex-x-sun). Free to fork for your sailing club or crew.

This primer helps you arrive prepared; it is not a substitute for training aboard with a qualified skipper.
