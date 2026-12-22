# Contributing to Ocean Crew Primer

Thanks for helping new crew arrive better prepared. Sailors, instructors, translators, designers and developers are all welcome, and you do not need to write code to make a big difference.

## Ways to help

- **Spot a mistake in the sailing content?** This matters most. Open a [content correction](../../issues/new?template=content-correction.yml) and, if you can, cite the rule, manual or practice you are going by. Practice differs between boats, clubs and countries: tell us where yours comes from.
- **Teach with it.** Use it with your club, school or crew and tell us what confused people. Issues titled "My crew got stuck on…" are gold.
- **Fix a bug or a layout glitch.** Screenshots with the screen size help a lot.
- **Add a boat type, a lesson or a translation.** Open an issue first so we can agree on the shape before you spend an evening on it.
- **Make your own edition** for a club or regatta. That is a fork, not a contribution, and it is exactly what the licence is for. See "Customize for your sailing club" in the README.

## Ground rules for sailing content

1. **Safety first, then accuracy, then brevity.** If a simplification could get someone hurt, it does not go in.
2. **Teach the common case and say when it varies.** "Most boats…", "on many race boats…", "check your skipper's brief".
3. **Use standard terms** (COLREGS, World Sailing RRS, RYA/US Sailing vocabulary) and explain each one the first time it appears.
4. **No copyrighted material.** Do not paste text or images from training manuals, books or other courses. Write it in your own words, and build models and diagrams yourself.
5. This primer prepares people for training aboard; it never replaces it. Keep that tone.

## Developing

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # static site in dist/, including the offline service worker
npm run fuzz       # random clicks, taps, drags and keys on desktop + phone (needs Chrome)
```

Where things live:

| You want to change… | Look in |
| --- | --- |
| App name, wording and links | `src/brand.js` |
| Which chapters and lessons exist, and their order | `src/content/course.js` |
| The day sail: lesson text and steps | `src/lessons/voyage/` (`alongside.jsx`, `undersail.jsx`, `trouble.jsx`, `home.jsx`) |
| What each step does in 3D | `src/lessons/voyage/scenes/` (one file per lesson, with a written spec above every scene) |
| Knots, and the "More to Explore" lessons | `src/lessons/knots.jsx`, `seamanship.jsx`, `sails.jsx`, `physics.jsx`, `extra.jsx` |
| The 3D world: sea, sky, boat, camera, crew | `src/world/` (its contract is `docs/3d.md`) |
| The boat models | `tools/blender/` (Python scripts that build the `.glb` files in `public/models/`) |
| Boat types and their words | `src/boats.js` |
| Offline behaviour | `public/sw.js` (file list is filled in at build time by `vite.config.js`) |

Conventions:

- **Nothing is graded.** No quizzes, scores, timers or locked steps. A learner who does the "wrong" thing should see what the boat does about it, not a red cross.
- A step is either `look` (the world shows you something) or `do` (you put a hand on it). Each has a title, a few sentences in `say`, and a `scene`.
- The lessons run in one WebGL world (three.js). Models, textures and fonts ship with the app: no network requests at run time, so it keeps working with no signal.
- Change a boat by editing its Blender script and rebuilding the model, not by editing the `.glb`.
- Check your change at 1280×800 and at 390 px wide, with the text size turned up once.
- Respect `prefers-reduced-motion` for any new animation.
- Keep pull requests small and focused; one lesson or one fix per PR is ideal.

## Pull requests

1. Fork, create a branch, make your change.
2. Run `npm run build` (it must pass) and, for interaction changes, `npm run fuzz -- --seeds 5`.
3. Describe what changed and why, with before/after screenshots for anything visual.
4. For sailing content, say what source or practice backs it.

By contributing you agree that your work is released under the project's [MITNC-1.0 licence](LICENSE), and to follow our [Code of Conduct](CODE_OF_CONDUCT.md).
