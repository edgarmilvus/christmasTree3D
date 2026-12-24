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
