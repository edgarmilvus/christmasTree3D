// main.js — lights, camera, controls, post-processing and the small UI.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { TREE, createTree } from './tree.js';
import { createOrnaments } from './ornaments.js';
import { createSky } from './sky.js';

// Portrait screens get a longer lens so the whole tree fits beside the dock.
const PORTRAIT = window.innerWidth / window.innerHeight < 0.8;
const HOME_POSITION = PORTRAIT ? new THREE.Vector3(8.6, 8.0, 24.2) : new THREE.Vector3(6.2, 5.8, 17.2);
const HOME_TARGET = PORTRAIT ? new THREE.Vector3(0, 5.9, 0) : new THREE.Vector3(0, 4.55, 0);

const HINTS = {
  idle: 'Drag to orbit · scroll to zoom · right-drag to pan.',
  rotation: 'Turn the slow turntable on or off while you orbit. The Space key does the same.',
  snow: 'Show or hide the falling snow. It falls in front of the tree and wraps around above it.',
  reset: 'Bring the camera and the pivot back to the opening three-quarter view. The R key does the same.',
};

function setLoaderMessage(message) {
  const text = document.getElementById('loading-text');
  if (text) text.textContent = message;
  const spinner = document.querySelector('#loading .spinner');
  if (spinner) spinner.remove();
}

function boot() {
  const stage = document.getElementById('stage');
  const loader = document.getElementById('loading');
  const hint = document.getElementById('hint');
  const stats = document.getElementById('stats');
  const rotateButton = document.getElementById('toggle-rotation');
  const snowButton = document.getElementById('toggle-snow');
  const resetButton = document.getElementById('reset-view');
  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Renderer -----------------------------------------------------------------
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.96;
  stage.appendChild(renderer.domElement);

  // Scene --------------------------------------------------------------------
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#04060f');
  scene.fog = new THREE.FogExp2('#121f4a', 0.018);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const environment = pmrem.fromScene(new RoomEnvironment(), 0.04);
  scene.environment = environment.texture;
  scene.environmentIntensity = 0.35;
  pmrem.dispose();

  // Camera & controls --------------------------------------------------------
  const camera = new THREE.PerspectiveCamera(40, window.innerWidth / window.innerHeight, 0.1, 220);
  camera.position.copy(HOME_POSITION);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.copy(HOME_TARGET);
  controls.enableDamping = true;
  controls.dampingFactor = 0.055;
  controls.rotateSpeed = 0.75;
  controls.zoomSpeed = 0.9;
  controls.panSpeed = 0.8;
  controls.screenSpacePanning = true;
  controls.minDistance = 6.2;
  controls.maxDistance = 34;
  controls.minPolarAngle = 0.3;
  controls.maxPolarAngle = 1.5;
  controls.autoRotateSpeed = 0.55;
  controls.update();
  controls.saveState();

  // Keep the pivot inside a generous box so panning cannot lose the tree.
  controls.addEventListener('change', () => {
    controls.target.x = THREE.MathUtils.clamp(controls.target.x, -7, 7);
    controls.target.y = THREE.MathUtils.clamp(controls.target.y, 0.4, 10.5);
    controls.target.z = THREE.MathUtils.clamp(controls.target.z, -7, 7);
  });

  // Lights -------------------------------------------------------------------
  scene.add(new THREE.HemisphereLight('#9bbcff', '#1a2036', 0.4));

  const keyLight = new THREE.DirectionalLight('#ffe6c2', 1.85);
  keyLight.position.set(7, 13, 9);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(2048, 2048);
  keyLight.shadow.camera.left = -9;
  keyLight.shadow.camera.right = 9;
  keyLight.shadow.camera.top = 11;
  keyLight.shadow.camera.bottom = -2;
  keyLight.shadow.camera.near = 0.5;
  keyLight.shadow.camera.far = 42;
  keyLight.shadow.bias = -0.0005;
  keyLight.shadow.normalBias = 0.03;
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight('#6f8cff', 1.05);
  rimLight.position.set(-8, 7, -9);
  scene.add(rimLight);

  const fillLight = new THREE.DirectionalLight('#ffd9b0', 0.35);
  fillLight.position.set(-6, 4, 9);
  scene.add(fillLight);

  // World --------------------------------------------------------------------
  scene.add(createSky());
  scene.add(createTree());
  const ornaments = createOrnaments();
  scene.add(ornaments.group);

  const counts = ornaments.counts;
  stats.textContent = `${TREE.boughs.toLocaleString('en-US')} boughs · ${counts.baubles} baubles · ${counts.lights} lights · ${counts.gifts} gifts · ${counts.flakes.toLocaleString('en-US')} snowflakes`;

  // Post-processing ----------------------------------------------------------
  const composer = new EffectComposer(
    renderer,
    new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 }),
  );
  composer.setPixelRatio(renderer.getPixelRatio());
  composer.setSize(window.innerWidth, window.innerHeight);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.38, 0.62, 0.86);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  // UI state -----------------------------------------------------------------
  const state = {
    rotate: !prefersReducedMotion,
    snow: true,
    dragging: false,
  };

  function applyRotation() {
    controls.autoRotate = state.rotate && !state.dragging;
    const label = rotateButton.querySelector('[data-label]');
    if (label) label.textContent = state.rotate ? 'Pause rotation' : 'Resume rotation';
    rotateButton.setAttribute('aria-pressed', String(state.rotate));
    rotateButton.title = state.rotate ? 'Pause the slow turntable (Space)' : 'Resume the slow turntable (Space)';
  }

  function applySnow() {
    ornaments.snowfall.points.visible = state.snow;
    const label = snowButton.querySelector('[data-label]');
    if (label) label.textContent = state.snow ? 'Hide snow' : 'Show snow';
    snowButton.setAttribute('aria-pressed', String(state.snow));
    snowButton.title = state.snow ? 'Hide the falling snow (S)' : 'Show the falling snow (S)';
  }

  function toggleRotation() {
    state.rotate = !state.rotate;
    applyRotation();
  }

  function toggleSnow() {
    state.snow = !state.snow;
    applySnow();
  }

  function resetView() {
    controls.reset();
  }

  rotateButton.addEventListener('click', toggleRotation);
  snowButton.addEventListener('click', toggleSnow);
  resetButton.addEventListener('click', resetView);
  rotateButton.title = 'Pause the slow turntable (Space)';
  snowButton.title = 'Hide the falling snow (S)';
  resetButton.title = 'Return to the opening view (R)';

  // Hover or focus a button: write what it does in the hint line. Leave the
  // group: fall back to the idle instructions.
  const dock = document.getElementById('controls');
  const hintFor = new Map([
    [rotateButton, HINTS.rotation],
    [snowButton, HINTS.snow],
    [resetButton, HINTS.reset],
  ]);
  for (const [button, text] of hintFor) {
    button.addEventListener('mouseenter', () => { hint.textContent = text; });
    button.addEventListener('focus', () => { hint.textContent = text; });
    button.addEventListener('mouseleave', () => { hint.textContent = HINTS.idle; });
    button.addEventListener('blur', () => { hint.textContent = HINTS.idle; });
  }
  dock.addEventListener('mouseleave', () => { hint.textContent = HINTS.idle; });

  // Dragging pauses the turntable without changing the user's on/off choice.
  const canvas = renderer.domElement;
  canvas.addEventListener('pointerdown', () => { state.dragging = true; applyRotation(); });
  window.addEventListener('pointerup', () => { state.dragging = false; applyRotation(); });
  window.addEventListener('pointercancel', () => { state.dragging = false; applyRotation(); });

  window.addEventListener('keydown', (event) => {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    const tag = event.target instanceof HTMLElement ? event.target.tagName : '';
    if (tag === 'BUTTON' || tag === 'INPUT' || tag === 'TEXTAREA') return;
    if (event.code === 'Space') { event.preventDefault(); toggleRotation(); }
    else if (event.code === 'KeyS') toggleSnow();
    else if (event.code === 'KeyR') resetView();
  });

  applyRotation();
  applySnow();
  hint.textContent = HINTS.idle;

  // Resize -------------------------------------------------------------------
  window.addEventListener('resize', () => {
    const width = window.innerWidth;
    const height = window.innerHeight;
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height);
    composer.setSize(width, height);
    bloom.setSize(width, height);
  });

  // Loop ---------------------------------------------------------------------
  let elapsed = 0;
  let previous = performance.now();
  let frame = 0;
  let started = false;

  function tick(now) {
    const dt = Math.min(Math.max((now - previous) / 1000, 0), 0.05);
    previous = now;
    elapsed += dt;
    frame += 1;
    controls.update();
    ornaments.update(elapsed, state.snow ? dt : dt * 0.35);
    composer.render();
    if (!started) {
      started = true;
      document.documentElement.dataset.ready = 'true';
      loader.classList.add('is-hidden');
    }
    if (window.__evergreen) {
      window.__evergreen.frame = frame;
      window.__evergreen.elapsed = elapsed;
    }
    requestAnimationFrame(tick);
  }

  // Small debug surface for the smoke test (read-only in practice).
  window.__evergreen = {
    THREE, scene, camera, controls, renderer, composer, bloom, ornaments, counts, state, TREE,
    frame: 0,
    elapsed: 0,
    home: { position: HOME_POSITION.toArray(), target: HOME_TARGET.toArray() },
  };

  requestAnimationFrame(tick);
}

try {
  boot();
} catch (error) {
  console.error(error);
  setLoaderMessage(`Could not start the 3D scene: ${error instanceof Error ? error.message : String(error)}`);
  document.documentElement.dataset.ready = 'error';
  const loading = document.getElementById('loading');
  if (loading) loading.classList.add('is-error');
}
