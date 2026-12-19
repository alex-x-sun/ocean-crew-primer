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
4. **No copyrighted material.** Do not paste text or images from training manuals, books or other courses. Write it in your own words and draw diagrams as SVG in code.
5. This primer prepares people for training aboard; it never replaces it. Keep that tone.

## Developing

```bash
npm install
npm run dev        # http://localhost:5173, add ?preview to unlock every step
npm run build      # static site in dist/, including the offline service worker
npm run fuzz       # random clicks, taps, drags and keys on desktop + phone (needs Chrome)
```

Where things live:

| You want to change… | Look in |
| --- | --- |
| App name, wording and links | `src/brand.js` |
| Which modules and lessons exist, and their order | `src/content/course.js` |
| Lesson text, questions and interactions | `src/lessons/basics.jsx`, `m1.jsx` … `m6.jsx`, `physics.jsx`, `capstone.jsx` |
| Figure and walkthrough pins for each step | `src/content/stage.jsx` |
| Reusable diagrams (3D yacht, sails, knots, rules) | `src/shared/diagrams/` |
| Shared widgets (multiple choice, sorter, matcher…) | `src/components/ui.jsx` |
| Offline behaviour | `public/sw.js` (file list is filled in at build time by `vite.config.js`) |

Conventions:

- Every diagram is hand-written SVG in a React component. No images, no WebGL, no network requests: the app must keep working with no signal.
- Text sizes in SVG use `calc(Npx * var(--tk, 1) * var(--fit, 1))` so the text-size control and phone fitting work.
- Check your change at 1280×800 and at 390 px wide, with the text size turned up once.
- Respect `prefers-reduced-motion` for any new animation.
- Keep pull requests small and focused; one lesson or one fix per PR is ideal.

## Pull requests

1. Fork, create a branch, make your change.
2. Run `npm run build` (it must pass) and, for interaction changes, `npm run fuzz -- --seeds 5`.
3. Describe what changed and why, with before/after screenshots for anything visual.
4. For sailing content, say what source or practice backs it.

By contributing you agree that your work is released under the project's [MITNC-1.0 licence](LICENSE), and to follow our [Code of Conduct](CODE_OF_CONDUCT.md).
