// ornaments.js — everything hanging on, standing under, or falling around the tree.
//
// Baubles and bulbs are InstancedMesh: one draw call per material for the
// whole tree. The garland and the light string both follow the same smooth
// envelope as the foliage, so they sit on the silhouette instead of inside it.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { TREE, mulberry32, profileRadius, surfacePoint } from './tree.js';

const BAUBLES = 96;
const LIGHTS = 240;
const GIFTS = 9;
const FLAKES = 1800;

const LACQUER_COLORS = [
  ['#c8102e', 4], // crimson
  ['#1b4fd8', 2], // royal blue
  ['#0e8a54', 2], // emerald
  ['#e8c88f', 1.2], // champagne
  ['#7b2d8e', 1.5], // plum
];
const METAL_COLORS = [
  ['#e8b23a', 3], // gold
  ['#cfd6e4', 1.5], // silver
  ['#c9743a', 1.5], // copper
];

const LIGHT_COLORS = [
  [new THREE.Color(1.0, 0.74, 0.42), 6], // warm white
  [new THREE.Color(1.0, 0.2, 0.14), 1.2], // red
  [new THREE.Color(1.0, 0.62, 0.16), 1.2], // amber
  [new THREE.Color(0.28, 1.0, 0.4), 0.8], // green
  [new THREE.Color(0.45, 0.68, 1.0), 0.8], // ice blue
];

function weightedPick(list, rand) {
  const total = list.reduce((sum, [, weight]) => sum + weight, 0);
  let roll = rand() * total;
  for (const [value, weight] of list) {
    roll -= weight;
    if (roll <= 0) return value;
  }
  return list[list.length - 1][0];
}

// Smooth radius of the decorative strands: the foliage envelope, pushed out
// far enough to clear the needle sprays on the overhanging skirts.
function envelope(t) {
  const u = THREE.MathUtils.clamp(t, 0, 1);
  return TREE.baseRadius * Math.pow(1 - u, 0.92);
}
function strandRadius(t) {
  return envelope(t) * 1.05 + 0.3;
}

function buildBaubles(group, rand) {
  const lacquerMaterial = new THREE.MeshPhysicalMaterial({
    color: '#ffffff',
    metalness: 0.25,
    roughness: 0.12,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    envMapIntensity: 1.3,
  });
  const metalMaterial = new THREE.MeshPhysicalMaterial({
    color: '#ffffff',
    metalness: 1.0,
    roughness: 0.17,
    envMapIntensity: 1.6,
  });
  const goldMaterial = new THREE.MeshStandardMaterial({
    color: '#d9a441',
    metalness: 1.0,
    roughness: 0.3,
  });

  const maxRadius = TREE.baseRadius * 1.05;
  const lacquer = [];
  const metal = [];
  const all = [];

  for (let i = 0; i < BAUBLES; i++) {
    let t;
    do {
      t = 0.02 + rand() * 0.92;
    } while (rand() > profileRadius(t) / maxRadius);
    const theta = rand() * Math.PI * 2;
    const lift = 0.42 + rand() * 0.1;
    const position = surfacePoint(t, theta, lift);
    position.y += (rand() - 0.5) * 0.18;
    // One in every few hangs slightly lower on a short thread.
    position.y -= rand() < 0.2 ? 0.14 + rand() * 0.12 : 0;
    const radius = THREE.MathUtils.lerp(0.25, 0.14, t) * (0.85 + rand() * 0.3);
    const spec = { position, radius };

    if (rand() < 0.42) {
      spec.color = weightedPick(METAL_COLORS, rand);
      metal.push(spec);
    } else {
      spec.color = weightedPick(LACQUER_COLORS, rand);
      lacquer.push(spec);
    }
    all.push(spec);
  }

  const sphere = new THREE.SphereGeometry(1, 28, 20);
  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();

  function instanceBalls(specs, material) {
    const mesh = new THREE.InstancedMesh(sphere, material, specs.length);
    specs.forEach((spec, i) => {
      dummy.position.copy(spec.position);
      dummy.quaternion.identity();
      dummy.scale.setScalar(spec.radius);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      mesh.setColorAt(i, tint.set(spec.color));
    });
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    group.add(mesh);
  }
  instanceBalls(lacquer, lacquerMaterial);
  instanceBalls(metal, metalMaterial);

  // Brass caps and hanging loops, one instanced mesh each.
  const capGeometry = new THREE.CylinderGeometry(0.16, 0.18, 0.26, 12, 1);
  capGeometry.translate(0, 0.13, 0);
  const loopGeometry = new THREE.TorusGeometry(0.1, 0.026, 8, 20);
  const caps = new THREE.InstancedMesh(capGeometry, goldMaterial, all.length);
  const loops = new THREE.InstancedMesh(loopGeometry, goldMaterial, all.length);
  all.forEach((spec, i) => {
    const r = spec.radius;
    dummy.position.set(spec.position.x, spec.position.y + r * 0.93, spec.position.z);
    dummy.quaternion.identity();
    dummy.scale.setScalar(r);
    dummy.updateMatrix();
    caps.setMatrixAt(i, dummy.matrix);

    dummy.position.set(spec.position.x, spec.position.y + r * 1.16, spec.position.z);
    dummy.quaternion.identity();
    dummy.scale.setScalar(r);
    dummy.updateMatrix();
    loops.setMatrixAt(i, dummy.matrix);
  });
  group.add(caps, loops);

  return all.length;
}

function buildLights(group, rand) {
  const geometry = new THREE.SphereGeometry(1, 10, 8);
  const material = new THREE.MeshBasicMaterial({ color: '#ffffff' });
  const mesh = new THREE.InstancedMesh(geometry, material, LIGHTS);
  mesh.name = 'lights';
  mesh.instanceMatrix.setUsage(THREE.StaticDrawUsage);

  const dummy = new THREE.Object3D();
  const bases = new Float32Array(LIGHTS * 3);
  const phases = new Float32Array(LIGHTS);
  const speeds = new Float32Array(LIGHTS);
  const pointLightIndices = [];

  const turns = 5.25;
  const startAngle = 0.6;
  for (let i = 0; i < LIGHTS; i++) {
    const u = i / (LIGHTS - 1);
    const t = THREE.MathUtils.lerp(0.015, 0.93, u);
    const theta = startAngle + u * turns * Math.PI * 2 + (rand() - 0.5) * 0.08;
    const radius = strandRadius(t) + (rand() - 0.5) * 0.07;
    const y = TREE.skirtY + t * (TREE.height - TREE.skirtY) - 0.02;
    dummy.position.set(Math.cos(theta) * radius, y, Math.sin(theta) * radius);
    const size = 0.062 + rand() * 0.026;
    dummy.scale.setScalar(size);
    dummy.quaternion.identity();
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);

    const color = weightedPick(LIGHT_COLORS, rand);
    const intensity = 1.8 + rand() * 0.6;
    bases[i * 3] = color.r * intensity;
    bases[i * 3 + 1] = color.g * intensity;
    bases[i * 3 + 2] = color.b * intensity;
    phases[i] = rand() * Math.PI * 2;
    speeds[i] = 1.4 + rand() * 2.6;
    if (i % 48 === 24) pointLightIndices.push(i);
  }
  mesh.instanceMatrix.needsUpdate = true;
  mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(LIGHTS * 3), 3);
  mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
  group.add(mesh);

  // A handful of real point lights ride the string so nearby needles pick up
  // warm pools of light instead of only the bloom halo.
  const pointLights = [];
  const matrix = new THREE.Matrix4();
  for (const index of pointLightIndices) {
    mesh.getMatrixAt(index, matrix);
    const light = new THREE.PointLight('#ffb469', 0.9, 6, 2);
    light.position.setFromMatrixPosition(matrix).multiplyScalar(1.02);
    group.add(light);
    pointLights.push(light);
  }

  return { mesh, bases, phases, speeds, count: LIGHTS };
}

function buildGarland(group) {
  const turns = 3.5;
  const startAngle = 1.9;
  const samples = 720;
  const points = [];
  for (let i = 0; i <= samples; i++) {
    const u = i / samples;
    const t = THREE.MathUtils.lerp(0.02, 0.89, u);
    const theta = startAngle + u * turns * Math.PI * 2;
    const radius = strandRadius(t) + 0.1 + Math.sin(theta * 9.0) * 0.025;
    const y = TREE.skirtY + t * (TREE.height - TREE.skirtY) + Math.sin(theta * 5.0) * 0.04;
    points.push(new THREE.Vector3(Math.cos(theta) * radius, y, Math.sin(theta) * radius));
  }
  const curve = new THREE.CatmullRomCurve3(points);
  const tube = new THREE.TubeGeometry(curve, 900, 0.048, 7, false);
  const garland = new THREE.Mesh(
    tube,
    new THREE.MeshStandardMaterial({
      color: '#e2ac45',
      metalness: 1.0,
      roughness: 0.26,
      envMapIntensity: 1.7,
    }),
  );
  garland.name = 'garland';
  garland.castShadow = true;
  group.add(garland);
}

function glowTexture(inner, outer) {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, inner);
  g.addColorStop(0.35, outer);
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function buildStar(group) {
  const starGroup = new THREE.Group();
  const outer = 0.72;
  const inner = 0.32;
  const shape = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const radius = i % 2 === 0 ? outer : inner;
    const angle = (i / 10) * Math.PI * 2 - Math.PI / 2;
    const x = Math.cos(angle) * radius;
    const y = Math.sin(angle) * radius;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();

  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: 0.16,
    bevelEnabled: true,
    bevelThickness: 0.05,
    bevelSize: 0.045,
    bevelSegments: 2,
    curveSegments: 1,
  });
  geometry.center();

  const star = new THREE.Mesh(
    geometry,
    new THREE.MeshPhysicalMaterial({
      color: '#ffd05a',
      metalness: 1.0,
      roughness: 0.2,
      emissive: '#ff9d1e',
      emissiveIntensity: 0.45,
      envMapIntensity: 1.6,
    }),
  );
  star.castShadow = true;
  starGroup.add(star);

  const halo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowTexture('rgba(255,240,200,1)', 'rgba(255,190,90,0.45)'),
      color: '#ffd98a',
      transparent: true,
      opacity: 0.24,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  halo.scale.setScalar(2.6);
  halo.renderOrder = 2;
  starGroup.add(halo);

  const light = new THREE.PointLight('#ffcf87', 3.2, 14, 2);
  light.position.set(0, 0.15, 0);
  starGroup.add(light);

  starGroup.position.set(0, TREE.height + 0.62, 0);
  starGroup.name = 'star';
  group.add(starGroup);

  return { star: starGroup, halo, light };
}

function buildSnow(group) {
  const ground = new THREE.Mesh(
    new THREE.CircleGeometry(120, 96),
    new THREE.MeshStandardMaterial({ color: '#8ea4cb', roughness: 0.9, metalness: 0.0 }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  ground.name = 'ground';
  group.add(ground);

  // Soft drifts around the base.
  const rand = mulberry32(4242);
  const moundGeometry = new THREE.SphereGeometry(1, 24, 16);
  const moundMaterial = new THREE.MeshStandardMaterial({ color: '#b3c4e4', roughness: 0.92 });
  for (let i = 0; i < 10; i++) {
    const angle = rand() * Math.PI * 2;
    const distance = 1.4 + rand() * 2.4;
    const mound = new THREE.Mesh(moundGeometry, moundMaterial);
    const sx = 0.7 + rand() * 1.1;
    const sy = 0.12 + rand() * 0.16;
    const sz = 0.7 + rand() * 1.1;
    mound.scale.set(sx, sy, sz);
    mound.position.set(Math.cos(angle) * distance, 0, Math.sin(angle) * distance);
    mound.receiveShadow = true;
    group.add(mound);
  }

  return ground;
}

function buildGifts(group, rand) {
  const palette = ['#c1121f', '#e3b23c', '#1d4ed8', '#0f7a4a', '#f2e8d5', '#7b2d8e', '#b5654a'];
  const ribbonColors = ['#e8c15a', '#f6ead2', '#c1121f', '#f6ead2'];
  const count = GIFTS;

  for (let i = 0; i < count; i++) {
    // Spread the gifts around the front and sides of the base.
    const angle = (i / count) * Math.PI * 2 + (rand() - 0.5) * 0.55 + 0.35;
    const distance = 2.35 + rand() * 1.75;
    const w = 0.55 + rand() * 0.42;
    const h = 0.4 + rand() * 0.42;
    const d = 0.5 + rand() * 0.4;

    const gift = new THREE.Group();
    gift.position.set(Math.cos(angle) * distance, 0, Math.sin(angle) * distance);
    gift.rotation.y = rand() * Math.PI;

    const color = palette[Math.floor(rand() * palette.length)];
    const ribbonColor = ribbonColors[Math.floor(rand() * ribbonColors.length)];

    const paper = new THREE.Mesh(
      new RoundedBoxGeometry(w, h, d, 3, Math.min(w, h, d) * 0.08),
      new THREE.MeshPhysicalMaterial({
        color,
        roughness: 0.5,
        metalness: 0.05,
        clearcoat: 0.35,
        clearcoatRoughness: 0.45,
      }),
    );
    paper.position.y = h / 2;
    paper.castShadow = true;
    paper.receiveShadow = true;
    gift.add(paper);

    const ribbonMaterial = new THREE.MeshPhysicalMaterial({
      color: ribbonColor,
      roughness: 0.32,
      metalness: 0.35,
      clearcoat: 0.6,
      clearcoatRoughness: 0.2,
    });
    const ribbonWidth = Math.min(w, d) * 0.15;
    const bandA = new THREE.Mesh(new RoundedBoxGeometry(w + 0.035, h + 0.035, ribbonWidth, 2, 0.015), ribbonMaterial);
    const bandB = new THREE.Mesh(new RoundedBoxGeometry(ribbonWidth, h + 0.035, d + 0.035, 2, 0.015), ribbonMaterial);
    bandA.position.y = bandB.position.y = h / 2;
    bandA.castShadow = bandB.castShadow = true;
    gift.add(bandA, bandB);

    // Bow: two oval loops and a knot.
    const loopGeometry = new THREE.TorusGeometry(0.13, 0.036, 8, 22);
    for (const side of [-1, 1]) {
      const loop = new THREE.Mesh(loopGeometry, ribbonMaterial);
      loop.scale.set(1.0, 0.62, 0.8);
      loop.position.set(side * 0.13, h + 0.1, 0);
      loop.rotation.set(0.25, side * 0.35, side * 0.55);
      loop.castShadow = true;
      gift.add(loop);
    }
    const knot = new THREE.Mesh(new THREE.SphereGeometry(0.065, 14, 10), ribbonMaterial);
    knot.position.set(0, h + 0.07, 0);
    knot.castShadow = true;
    gift.add(knot);

    group.add(gift);
  }

  return count;
}

function buildSnowfall(group, rand) {
  const positions = new Float32Array(FLAKES * 3);
  const flakes = [];
  const radius = 18;
  const ceiling = 16;
  for (let i = 0; i < FLAKES; i++) {
    const angle = rand() * Math.PI * 2;
    const distance = Math.sqrt(rand()) * radius;
    const flake = {
      x: Math.cos(angle) * distance,
      y: rand() * ceiling,
      z: Math.sin(angle) * distance,
      speed: 0.45 + rand() * 0.9,
      sway: 0.15 + rand() * 0.4,
      phase: rand() * Math.PI * 2,
    };
    flakes.push(flake);
    positions[i * 3] = flake.x;
    positions[i * 3 + 1] = flake.y;
    positions[i * 3 + 2] = flake.z;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const points = new THREE.Points(
    geometry,
    new THREE.PointsMaterial({
      color: '#ffffff',
      size: 0.055,
      map: glowTexture('rgba(255,255,255,1)', 'rgba(255,255,255,0.6)'),
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      sizeAttenuation: true,
    }),
  );
  points.name = 'snowfall';
  points.frustumCulled = false;
  group.add(points);

  return { points, flakes, positions, ceiling, count: FLAKES };
}

export function createOrnaments() {
  const group = new THREE.Group();
  group.name = 'ornaments';
  const rand = mulberry32(991225);

  const baubles = buildBaubles(group, rand);
  const lights = buildLights(group, rand);
  buildGarland(group);
  const star = buildStar(group);
  buildSnow(group);
  const gifts = buildGifts(group, rand);
  const snowfall = buildSnowfall(group, rand);

  const colorHelper = new THREE.Color();

  function update(time, dt) {
    // Twinkle: each bulb has its own speed and phase.
    const colors = lights.mesh.instanceColor.array;
    for (let i = 0; i < lights.count; i++) {
      const wave = 0.5 + 0.5 * Math.sin(time * lights.speeds[i] + lights.phases[i]);
      const k = 0.5 + 0.5 * Math.pow(wave, 2);
      colors[i * 3] = lights.bases[i * 3] * k;
      colors[i * 3 + 1] = lights.bases[i * 3 + 1] * k;
      colors[i * 3 + 2] = lights.bases[i * 3 + 2] * k;
    }
    lights.mesh.instanceColor.needsUpdate = true;

    star.star.rotation.y = time * 0.35;
    const pulse = 0.5 + 0.5 * Math.sin(time * 1.7);
    star.halo.scale.setScalar(2.45 + pulse * 0.4);
    star.light.intensity = 2.7 + pulse * 0.9;

    // Falling snow: drift sideways with a sine, fall, wrap at the ceiling.
    const pos = snowfall.positions;
    for (let i = 0; i < snowfall.count; i++) {
      const flake = snowfall.flakes[i];
      flake.y -= flake.speed * dt;
      if (flake.y < 0) {
        flake.y += snowfall.ceiling;
        flake.x = (Math.random() - 0.5) * 36;
        flake.z = (Math.random() - 0.5) * 36;
      }
      pos[i * 3] = flake.x + Math.sin(time * 0.55 + flake.phase) * flake.sway;
      pos[i * 3 + 1] = flake.y;
      pos[i * 3 + 2] = flake.z + Math.cos(time * 0.4 + flake.phase) * flake.sway * 0.6;
    }
    snowfall.points.geometry.attributes.position.needsUpdate = true;
  }

  return {
    group,
    update,
    snowfall,
    counts: { baubles, lights: lights.count, gifts, flakes: snowfall.count },
  };
}
