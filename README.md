# Evergreen — a decorated 3D Christmas tree in one web page

![Evergreen running in Chrome](docs/evergreen.png)

A single page that grows a fully decorated Christmas tree from code: 5,600 instanced needle sprays on a tiered profile, 96 glossy baubles, 240 twinkling bulbs, a gold garland, a rotating gold star, 9 wrapped gifts and 1,800 falling snowflakes — wrapped in bloom, shadows and a starry night sky.

Drag to orbit, scroll to zoom, right-drag to pan. Everything on screen is drawn live with Three.js; there are no images, models or build step.

**Live demo:** https://edgarmilvus.github.io/christmasTree3D/

## Run it locally

You need Node 18 or newer. Three.js 0.188.0 is loaded from jsDelivr through an import map, so the first load needs an internet connection.

```bash
npm install
npm start
# Evergreen running at http://localhost:5173
```

Open http://localhost:5173 in Chrome.

## Controls

| Input | What it does |
|---|---|
| Left-drag · one finger | Orbit around the tree |
| Wheel · pinch | Zoom in and out |
| Right-drag · two fingers | Pan the pivot (kept inside a box so the tree cannot be lost) |
| `Space` | Pause or resume the slow turntable |
| `S` | Show or hide the falling snow |
| `R` | Return to the opening three-quarter view |

Every button also has a hover hint under the controls, a `title`, and `aria-pressed` state.

## What builds the tree

| File | Role |
|---|---|
| `index.html` | The single page, the import map, the three controls and the loading fallback |
| `styles.css` | Glass panels, masthead, dock, loading overlay, reduced-motion rules |
| `src/tree.js` | The seeded profile (`profileRadius`), lathe core, 5,600 instanced needle sprays, trunk, leader |
| `src/ornaments.js` | Instanced baubles with brass caps, 240 twinkling lights plus 5 point lights, garland tube, star and halo, snow ground and drifts, 9 gifts, snowfall update |
| `src/sky.js` | Gradient sky dome and 900 stars |
| `src/main.js` | Renderer, PMREM environment, lights, OrbitControls, bloom composer, UI wiring, keyboard shortcuts, render loop |
| `serve.mjs` | Zero-dependency static server used by `npm start` and the test |

The counts shown in the page come from the same constants that build the scene, so the stats line cannot drift from the geometry: `TREE.boughs` in `src/tree.js` and the `BAUBLES`, `LIGHTS`, `GIFTS`, `FLAKES` constants in `src/ornaments.js`.

## Test

```bash
npm test
```

`tests/smoke.mjs` starts the static server on a free port, opens the page in your installed Google Chrome through `playwright-core`, and runs 22 checks in under 15 seconds: the render loop advances, the stats line matches the scene, left-drag orbits, the wheel zooms, right-drag pans, each button changes both the scene and its label/`aria-pressed`, hints follow hover and focus, `Space` / `S` / `R` work, `Reset view` returns to the opening camera, and the console stays clean.

To refresh the screenshot in this README:

```bash
node tests/smoke.mjs --screenshot docs/evergreen.png
```

## Article

`articles/01_evergreen-3d-christmas-tree.md` is the dev.to draft that walks through the tree profile and the listing in `src/tree.js`. It is checked against this repository with the article checker.

## License

MIT — see `LICENSE`.
