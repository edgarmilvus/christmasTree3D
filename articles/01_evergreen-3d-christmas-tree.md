# Evergreen: a 3D Christmas tree you can orbit, zoom and snow in one page

## One profile function grows 5,600 boughs, 96 baubles and 240 lights; drag, zoom and reset the tree in Chrome, and all 22 checks pass.

Most seasonal web toys are a picture with snow falling in front of it. The moment you drag sideways to look behind the tree, the illusion ends: there is no behind.

A tree you can walk around needs one thing before any ornament: a shape that agrees with itself from every angle. In Evergreen, one file decides where the surface is: `envelopeRadius(t)` gives the smooth width at height `t`, and `profileRadius(t)` squeezes it into nine scalloped tiers. The 5,600 needle sprays, the 96 baubles, the gold garland and the 240-bulb light string all take their surface from those two functions.

What follows is the whole tree in one listing: how a sawtooth curve produces nine overhanging tiers, how each needle spray is placed and coloured from a seeded random generator, and how a 22-check Chrome test confirms that the page orbits, zooms, pans, toggles its controls and never logs an error.

**Repo:** [github.com/edgarmilvus/christmasTree3D](https://github.com/edgarmilvus/christmasTree3D) · **GitHub:** [@edgarmilvus](https://github.com/edgarmilvus) · **Live demo:** [edgarmilvus.github.io/christmasTree3D](https://edgarmilvus.github.io/christmasTree3D/)

## The whole shape comes from one profile

Every part of the tree is placed through a height parameter `t` that runs from 0 at the bottom skirt to 1 at the tip. The exported `envelopeRadius(t)`, `baseRadius × (1 − t)^0.92`, narrows steadily to zero at the top. The skirt factor, `1.05 − 0.3 × local`, where `local` is the fractional part of `t × 9`, takes the radius from 1.05 to 0.75 times the envelope over each of nine tiers; when `local` wraps from just under 1 back to 0, the radius jumps outward again and the next tier overhangs the one below. `profileRadius(t)` is the product of the two.

Those jumps are what make it read as a fir rather than a cone. Just below `t = 1/9` the first tier has narrowed to a radius of 1.985 m; at `t = 1/9` the second tier starts again at 2.779 m, an overhang of 0.794 m. Here are values from the same function elsewhere, with heights above the snow computed as `1.1 + t × (8.6 − 1.1)`:

| `t` | height above the snow | foliage radius | where |
|---|---|---|---|
| 0 | 1.100 m | 3.098 m | bottom of tier 1, widest point |
| 0.25 | 2.975 m | 2.207 m | a quarter of the way up |
| 0.50 | 4.850 m | 1.403 m | halfway up |
| 0.75 | 6.725 m | 0.680 m | three quarters of the way up |
| 0.99 | 8.525 m | 0.033 m | just below the tip |

The ornaments never recompute that curve by hand. `surfacePoint(t, theta, lift)` in the same file returns a point on the profile at height `t` and azimuth `theta`, pushed outward by `lift`; `src/ornaments.js` imports it and calls it for every bauble. It also imports `envelopeRadius` and pushes it 0.3 m clear of the needles for the light string and the garland.

Here is `src/tree.js` in full. It exports the constants, the seeded random generator, `envelopeRadius`, `profileRadius` and `surfacePoint`, and builds the tree group: a trunk, a dark lathe-turned core that fills the gaps, and 5,600 needle sprays drawn as one instanced mesh.

```javascript
// tree.js — the evergreen itself.
//
// One scooped, tiered profile (profileRadius) drives three things: a dark
// lathe-turned core that blocks see-through holes, TREE.boughs instanced
// needle sprays that give the tree its fuzzy silhouette, and the surface
// lookup ornaments.js uses to hang baubles on the same tree.
import * as THREE from 'three';

export const TREE = Object.freeze({
  height: 8.6,       // snow to the tip of the leader, in scene metres
  skirtY: 1.1,       // height where the lowest tier starts
  baseRadius: 2.95,  // widest point of the bottom tier, before the skirt factor
  tiers: 9,          // overlapping cone skirts
  boughs: 5600,      // instanced needle sprays
  seed: 20261225,    // deterministic: same tree on every load
});

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function random() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Unscalloped width at t: the envelope that the tiers squeeze and the strands follow. */
export function envelopeRadius(t) {
  const u = THREE.MathUtils.clamp(t, 0, 1);
  return TREE.baseRadius * Math.pow(1 - u, 0.92);
}

/** Radius of the foliage at t in [0, 1], where t = 0 is the bottom skirt and t = 1 the tip. */
export function profileRadius(t) {
  const u = THREE.MathUtils.clamp(t, 0, 1);
  const tier = u * TREE.tiers;
  const local = tier - Math.floor(tier);       // 0 at the bottom of a tier, 1 at its top
  return envelopeRadius(u) * (1.05 - 0.3 * local);  // each tier narrows upward, then the next overhangs
}

/** A point on the tree surface at height parameter t and azimuth theta. */
export function surfacePoint(t, theta, lift = 0) {
  const r = profileRadius(t) + lift;
  const y = TREE.skirtY + t * (TREE.height - TREE.skirtY);
  return new THREE.Vector3(Math.cos(theta) * r, y, Math.sin(theta) * r);
}

function latheCore() {
  const points = [];
  const steps = 120;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const y = TREE.skirtY + t * (TREE.height - TREE.skirtY);
    points.push(new THREE.Vector2(Math.max(profileRadius(t) * 0.88, 0.001), y));
  }
  return new THREE.LatheGeometry(points, 96);
}

function needleGeometry() {
  // A six-sided cone: base at the origin, tip pointing along +Z.
  const geometry = new THREE.ConeGeometry(0.16, 1, 6, 1);
  geometry.rotateX(Math.PI / 2);
  geometry.translate(0, 0, 0.5);

  // Darker at the root, lighter at the tip: vertex colours are multiplied by
  // each instance's own green, so one material paints every shade of pine.
  const position = geometry.getAttribute('position');
  const colors = new Float32Array(position.count * 3);
  for (let i = 0; i < position.count; i++) {
    const z = THREE.MathUtils.clamp(position.getZ(i), 0, 1);
    const shade = THREE.MathUtils.lerp(0.45, 1.2, Math.pow(z, 0.8));
    colors[i * 3] = shade;
    colors[i * 3 + 1] = shade;
    colors[i * 3 + 2] = shade;
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geometry;
}

export function createTree() {
  const group = new THREE.Group();
  group.name = 'evergreen';

  // Trunk — visible below the lowest skirt.
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24, 0.38, 2.0, 24, 1),
    new THREE.MeshStandardMaterial({ color: '#3a271b', roughness: 0.92 }),
  );
  trunk.position.y = 1.0;
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  group.add(trunk);

  // Dark core: hides the far side of the tree and anchors the shadows.
  const core = new THREE.Mesh(
    latheCore(),
    new THREE.MeshStandardMaterial({ color: '#0a2417', roughness: 0.95, side: THREE.DoubleSide }),
  );
  core.castShadow = true;
  core.receiveShadow = true;
  group.add(core);

  // Needle sprays.
  const needleMaterial = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    vertexColors: true,
    roughness: 0.82,
    metalness: 0.0,
  });
  const boughs = new THREE.InstancedMesh(needleGeometry(), needleMaterial, TREE.boughs);
  boughs.name = 'boughs';
  boughs.castShadow = true;
  boughs.receiveShadow = true;

  const rand = mulberry32(TREE.seed);
  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();
  const zAxis = new THREE.Vector3(0, 0, 1);
  const dir = new THREE.Vector3();
  const origin = new THREE.Vector3();
  const maxRadius = TREE.baseRadius * 1.05;

  for (let i = 0; i < TREE.boughs; i++) {
    // Rejection sampling keeps the density even over the cone's surface:
    // the bottom ring is longer, so it gets proportionally more boughs.
    let t;
    do {
      t = rand();
    } while (rand() > profileRadius(t) / maxRadius);
    t = Math.min(t, 0.988);

    const theta = rand() * Math.PI * 2;
    const r = profileRadius(t);
    const local = (t * TREE.tiers) % 1;

    // Boughs droop: more at the bottom of a tier, flatter near its top.
    const droop = 0.26 + (1 - local) * 0.32 + (rand() - 0.5) * 0.2;
    dir.set(Math.cos(theta) * Math.cos(droop), -Math.sin(droop), Math.sin(theta) * Math.cos(droop));
    dir.x += (rand() - 0.5) * 0.36;
    dir.z += (rand() - 0.5) * 0.36;
    dir.normalize();

    const length = THREE.MathUtils.lerp(0.42, 0.85, r / TREE.baseRadius) * (0.8 + rand() * 0.4) * (1.05 - 0.28 * local);
    const width = length * (0.2 + rand() * 0.12);
    const thick = width * (0.55 + rand() * 0.25);

    origin.set(Math.cos(theta) * r * 0.94, TREE.skirtY + t * (TREE.height - TREE.skirtY) + (rand() - 0.5) * 0.08, Math.sin(theta) * r * 0.94);

    dummy.position.copy(origin);
    dummy.quaternion.setFromUnitVectors(zAxis, dir);
    dummy.scale.set(width, thick, length);
    dummy.updateMatrix();
    boughs.setMatrixAt(i, dummy.matrix);

    // A fifth of the boughs along the bottom rim of each tier carry a little frost.
    const frosted = local < 0.16 && rand() < 0.22;
    const hue = 0.34 + rand() * 0.05;
    const saturation = frosted ? 0.22 : 0.58 + rand() * 0.2;
    const lightness = frosted ? 0.38 + rand() * 0.1 : 0.07 + rand() * 0.11;
    boughs.setColorAt(i, tint.setHSL(hue, saturation, lightness));
  }

  boughs.instanceMatrix.needsUpdate = true;
  if (boughs.instanceColor) boughs.instanceColor.needsUpdate = true;
  group.add(boughs);

  // Leader: a small upright cone closes the top of the tree.
  const leader = new THREE.Mesh(
    new THREE.ConeGeometry(0.11, 0.85, 8, 1),
    new THREE.MeshStandardMaterial({ color: '#1d5334', roughness: 0.82 }),
  );
  leader.position.y = TREE.height + 0.08;
  leader.castShadow = true;
  group.add(leader);

  return group;
}
```

## Five thousand six hundred sprays, weighted by width

A needle spray is a six-sided cone with its base at the branch and its tip pointing outward, 12 triangles in all. The `boughs` mesh draws all 5,600 of them in a single instanced mesh: the graphics card receives one instruction for the whole set instead of 5,600 separate ones. Together that is 5,600 × 12 = 67,200 triangles issued in one draw call.

The placement loop is where the silhouette stays honest. Sampling `t` uniformly would leave the bottom of the tree, whose rings are longer, visibly sparser than the top. Instead each spray is accepted only when a second random roll is below `profileRadius(t) / maxRadius` (the `do … while` in `createTree`). A height at the base has an acceptance probability close to 1; a height near the tip has a probability near 0. Across 5,600 accepted sprays the coverage per square metre comes out roughly even, and the widest tiers receive proportionally more boughs.

Each spray starts just inside the surface at `0.94 × radius` and points outward and downward. The droop depends on where it sits inside its tier: 0.26 radians near the top of a tier, up to 0.32 radians more at the bottom edge, plus a small random spread, so lower boughs hang while upper ones flatten. The base length is interpolated from 0.85 m at the widest ring down to 0.42 m near the top, multiplied by a random 0.8–1.2 and by `1.05 − 0.28 × local`: sprays along the bottom rim of a tier are the longest, and the top edge stays tight.

Colour is two layers multiplied together. The cone's own vertices are shaded from 0.45 at the root to 1.2 at the tip; each instance then carries its own pine green, picked from a fixed seed with hue 0.34–0.39, saturation 0.58–0.78 and lightness 0.07–0.18. Among the boughs in the lowest 16% of a tier, 22% swap to a frosted blue-green with saturation 0.22 and lightness 0.38–0.48. Because the seed is fixed at 20,261,225, the tree is identical on every load, and the ornaments use a separate seed so that hanging them is an independent decision.

Under the needles sits a lathe-turned core at 0.88 of the profile radius, built from 120 height steps and 96 radial segments. It gives the tree a dark interior, catches the key light and stops the night sky from showing through gaps. A two-metre trunk and a small upright cone for the leader close the bottom and the top.

## Ornaments hang on the same radius

The ornaments do not carry their own idea of where the tree ends. In `src/ornaments.js`, the 96 baubles are placed with the same rejection sampling as the needles, at a lift of 0.42–0.52 m and an azimuth drawn from the seeded generator. Their radius falls from 0.25 m near the base to 0.14 m near the top before a ±15% random factor, and 42 of them in the current build use a mirror-metal material (gold, silver or copper) while 54 use a clear-coated lacquer (crimson, royal blue, emerald, champagne, plum). Every bauble also gets a brass cap and a hanging loop.

All of that geometry is drawn by six instanced meshes holding 6,128 instances between them: 5,600 boughs, 54 lacquer baubles, 42 metal baubles, 96 caps, 96 loops and 240 light bulbs. Six draw calls cover the foliage and the small shiny things that would otherwise cost hundreds.

The light string and the gold garland follow `strandRadius(t) = envelopeRadius(t) × 1.05 + 0.3`, the shared envelope pushed 0.3 m clear of the sprays. The 240 bulbs sit along 5.25 turns and share one instanced sphere with a basic material. Their colours are written every frame from a weighted palette — warm white at weight 6, red and amber at 1.2 each, green and ice blue at 0.8 each — scaled by an intensity between 1.8 and 2.4. Each bulb twinkles with its own speed and phase through `k = 0.5 + 0.5 × wave²`, where `wave = 0.5 + 0.5 × sin(time × speed + phase)`. Five real point lights ride the same helix at intervals of 48 bulbs, so nearby needles pick up warm pools of light instead of only a glow. The garland is one tube swept along 3.5 turns and 900 tubular segments, 12,600 triangles. A gold five-pointed star with an outer radius of 0.72 m rotates above the tip with a sprite halo and a pulsing point light; the scene is lit by 10 lights in total once the five bulb-mounted point lights, the star's point light, three directional lights and one hemisphere light are counted.

The rest of the scene is assembled in `src/main.js`. ACES tone mapping compresses highlights instead of clipping them, a PMREM environment generated from a procedural room gives the metal something to reflect, and an `EffectComposer` with a 4×-sampled half-float target runs a render pass, a bloom pass (strength 0.38, radius 0.62, threshold 0.86) that lets the brightest pixels bleed into their neighbours, and an output pass. Shadows come from one 2048-pixel directional light; a blue rim light and a warm fill light shape the far side. Behind it all sit a 90-metre gradient sky dome, fog in `#121f4a` at density 0.018, 900 star points, a snow ground disc, ten soft snow drifts, nine wrapped gifts with rounded edges, ribbon bands and bow loops, and 1,800 falling flakes. The flakes drift on a sine, fall at 0.45–1.35 m/s and wrap around at the 16 m ceiling.

## What the page does when you touch it

OrbitControls supplies the camera: left-drag orbits, the wheel zooms between 6.2 m and 34 m from the pivot, and right-drag pans. The pivot is clamped to a box of ±7 m horizontally and 0.4–10.5 m vertically, so the tree can never be panned out of reach, and damping at 0.055 settles motion after release. The turntable auto-rotates at speed 0.55, pauses while a pointer is down without forgetting whether the user wanted it spinning, and starts paused when the system asks for reduced motion. `Reset view` calls the controls' own `reset()`, returning camera and pivot to the opening three-quarter view; the vertical field of view is 40°, and a portrait screen gets a starting camera about 1.4 times farther back so the whole tree fits beside the dock.

The three buttons live in a small glass dock, each with a label, a title and `aria-pressed`. Hovering or focusing a button rewrites the hint line under the group in one sentence, and leaving restores the idle instructions; the line reserves two rows so writing a hint never shifts the buttons. `Space` toggles rotation, `S` toggles snow and `R` resets the view, unless a button has focus, in which case the browser's own button handling wins. The stats pill above the buttons is not typed by hand either: it is built from `TREE.boughs` and the ornament counts, the same numbers that build the scene, and the test compares the two.

## Run it and check every control

The repository is a static page plus one small static file server; there is nothing to build. Three.js 0.188.0 arrives from jsDelivr through the import map in `index.html`, so the first load needs a network connection. `playwright-core` is the only development dependency; it drives the Google Chrome already installed on the machine and does not download a browser.

```bash
git clone https://github.com/edgarmilvus/christmasTree3D
cd christmasTree3D
npm install --no-audit --no-fund
```

```
added 1 package in 444ms
```

Start the page and open the address it prints in Chrome:

```bash
npm start
```

```
> christmas-tree-3d@1.0.0 start
> node serve.mjs

Evergreen running at http://localhost:5173
```

Then run the same checks that were run while writing this article:

```bash
npm test
```

```
> christmas-tree-3d@1.0.0 test
> node tests/smoke.mjs

PASS title is Evergreen
PASS heading reads Evergreen
PASS loader is hidden
PASS stats line matches the scene counts
PASS render loop advances
PASS Pause rotation stops the turntable
PASS left-drag orbits the camera
PASS wheel zooms in
PASS right-drag pans the pivot
PASS Resume rotation restarts the turntable
PASS Hide snow hides the snowfall
PASS Show snow brings it back
PASS Reset view returns to the opening camera
PASS hint starts with the idle instructions
PASS hover writes the rotation hint
PASS leaving the buttons restores the idle hint
PASS focus writes the snow hint
PASS blur restores the idle hint
PASS Space toggles rotation
PASS S toggles snow
PASS R resets the view
PASS no console errors

22 checks, 0 failed
```

Measured on the fresh clone, `time npm test` reported 3.89 s user, 2.67 s system, 67% CPU and 9.672 s total wall time, including Node startup. The test starts its own server on a free port, opens the page in Chrome, waits for the first rendered frame and then drives the real page with mouse and keyboard events. It reads the camera back from the live scene to confirm that a left-drag changed the azimuth, the wheel shortened the distance to the pivot, and a right-drag moved the pivot. For each of the three buttons it checks the scene state together with the label and `aria-pressed` value. It checks the hint line on hover, focus, leave and blur, checks `Space`, `S` and `R`, and fails if the console logged a single error.

## One shape, every angle

A screenshot of a tree only has to be right from one direction. A tree someone can orbit has to be right from all of them, and the cheapest way to get there is to stop describing it in pieces. One profile function decides how wide the tree is at every height; the needle loop accepts or rejects positions according to that width; the baubles, the light string and the garland are placed through the same function; and the page prints the counts that those loops actually used. Change `boughs` to 3,000 or `tiers` to 12 and the silhouette, the stats line and the numbers the page reports all move together, because there is only one place that knows the answer.

---

**Repo:** [github.com/edgarmilvus/christmasTree3D](https://github.com/edgarmilvus/christmasTree3D) — MIT, one page, no build step, 22 Chrome checks
**GitHub:** [@edgarmilvus](https://github.com/edgarmilvus) — the other books and repositories
**Live demo:** [edgarmilvus.github.io/christmasTree3D](https://edgarmilvus.github.io/christmasTree3D/) — orbit, zoom and snow in the browser
