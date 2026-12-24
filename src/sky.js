// sky.js — the night behind the tree: a gradient dome and a field of stars.
import * as THREE from 'three';
import { mulberry32 } from './tree.js';

function softDotTexture() {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gradient.addColorStop(0, 'rgba(255,255,255,1)');
  gradient.addColorStop(0.35, 'rgba(255,255,255,0.55)');
  gradient.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export function createSky() {
  const group = new THREE.Group();
  group.name = 'sky';

  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(90, 48, 32),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        topColor: { value: new THREE.Color('#02040f') },
        horizonColor: { value: new THREE.Color('#121f4a') },
        bottomColor: { value: new THREE.Color('#04060f') },
      },
      vertexShader: /* glsl */ `
        varying vec3 vDirection;
        void main() {
          vDirection = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 topColor;
        uniform vec3 horizonColor;
        uniform vec3 bottomColor;
        varying vec3 vDirection;
        void main() {
          float h = vDirection.y;
          vec3 color = mix(horizonColor, topColor, smoothstep(0.0, 0.72, h));
          color = mix(bottomColor, color, smoothstep(-0.28, 0.0, h));
          gl_FragColor = vec4(color, 1.0);
        }
      `,
    }),
  );
  dome.renderOrder = -2;
  group.add(dome);

  const rand = mulberry32(1225);
  const count = 900;
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const tint = new THREE.Color();
  for (let i = 0; i < count; i++) {
    const azimuth = rand() * Math.PI * 2;
    const elevation = Math.acos(THREE.MathUtils.lerp(0.02, 1.0, rand())); // upper dome only
    const radius = 72 + rand() * 8;
    const sinE = Math.sin(elevation);
    positions[i * 3] = Math.cos(azimuth) * sinE * radius;
    positions[i * 3 + 1] = Math.cos(elevation) * radius;
    positions[i * 3 + 2] = Math.sin(azimuth) * sinE * radius;

    const warmth = rand();
    tint.setHSL(warmth < 0.2 ? 0.09 : 0.6, warmth < 0.2 ? 0.45 : 0.25, 0.65 + rand() * 0.3);
    const brightness = 0.35 + Math.pow(rand(), 3) * 0.9;
    colors[i * 3] = tint.r * brightness;
    colors[i * 3 + 1] = tint.g * brightness;
    colors[i * 3 + 2] = tint.b * brightness;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const stars = new THREE.Points(
    geometry,
    new THREE.PointsMaterial({
      size: 0.55,
      map: softDotTexture(),
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexColors: true,
      fog: false,
    }),
  );
  stars.renderOrder = -1;
  group.add(stars);

  return group;
}
