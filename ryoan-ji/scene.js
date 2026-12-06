import * as THREE from 'three';
import { createGarden } from './garden.js';
import { createArchitecture } from './architecture.js';
import { createPond } from './pond.js';
import { createCourtyard } from './courtyard.js';
import { createEnvironment } from './environment.js';
import { createNavigation } from './navigation.js';

function release(group) {
  const resources = new Set();
  group.traverse((node) => {
    if (node.geometry) resources.add(node.geometry);
    const materials = Array.isArray(node.material) ? node.material : node.material ? [node.material] : [];
    for (const mat of materials) {
      resources.add(mat);
      for (const value of Object.values(mat)) if (value?.isTexture) resources.add(value);
    }
    if (node.isInstancedMesh) node.dispose();
  });
  resources.forEach((resource) => resource.dispose());
  group.removeFromParent();
}

export function createViewer({ canvas, config, onViewChange, onXRChange, onStatus, onStone, onReady, onLoss }) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: false,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(1.7, window.devicePixelRatio || 1));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.03;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#cbd3bf');
  scene.fog = new THREE.FogExp2('#c7cfbe', 0.01);
  scene.add(new THREE.HemisphereLight(0xecf1f3, 0xa7a89a, 1.65));
  const sun = new THREE.DirectionalLight(0xfff3df, 2.1);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0003;
  sun.shadow.normalBias = 0.025;
  scene.add(sun, sun.target);
  const camera = new THREE.PerspectiveCamera(55, 1, 0.045, 180);
  let lightingConfig = config,
    atPond = false;
  function frameShadows() {
    const { garden, temple, basin, pond } = lightingConfig;
    const size = atPond
      ? Math.max(pond.width * 0.6, pond.depth * 0.85)
      : Math.max(
          garden.width * 0.8,
          temple.width * 0.85,
          garden.depth * 0.7 + temple.depth + basin.courtDepth,
          22
        );
    const centerZ = atPond ? -garden.depth / 2 - pond.setback - pond.depth / 2 : garden.depth * 0.27;
    Object.assign(sun.shadow.camera, {
      near: 1,
      far: size * 4,
      left: -size,
      right: size,
      top: size,
      bottom: -size,
    });
    sun.shadow.camera.updateProjectionMatrix();
    sun.target.position.set(0, 0, centerZ);
    sun.position.set(-size * 0.74, size * 1.22, centerZ - size * 0.5);
    renderer.shadowMap.needsUpdate = true;
  }
  const nav = createNavigation({
    renderer,
    scene,
    camera,
    canvas,
    onXRChange,
    onStatus,
    onViewChange: (name) => {
      if (atPond !== (name === 'pond')) {
        atPond = name === 'pond';
        frameShadows();
      }
      onViewChange(name);
    },
  });
  const builders = [
    { name: 'garden', keys: ['garden', 'stones', 'sand', 'moss'], build: createGarden },
    { name: 'architecture', keys: ['garden', 'temple', 'pavilion', 'veranda', 'wall'], build: createArchitecture },
    {
      name: 'courtyard',
      keys: ['garden', 'temple', 'pavilion', 'veranda', 'basin', 'kuri'],
      build: createCourtyard,
    },
    {
      name: 'pond',
      keys: ['pond', 'garden', 'environment', 'basin', 'veranda', 'temple', 'kuri', 'pavilion'],
      build: createPond,
    },
    {
      name: 'woodland',
      keys: ['garden', 'temple', 'pavilion', 'veranda', 'environment', 'pond', 'basin', 'kuri'],
      build: createEnvironment,
    },
  ];
  const active = new Map();
  let previous,
    dirty = true,
    ready = false,
    lastTime = 0;
  function setConfig(next) {
    const changes = builders.filter(
      (b) => !previous || b.keys.some((key) => JSON.stringify(previous[key]) !== JSON.stringify(next[key]))
    );
    const replacements = new Map();
    try {
      for (const b of changes) replacements.set(b.name, b.build(next));
    } catch (e) {
      replacements.forEach(release);
      throw e;
    }
    for (const [key, group] of replacements) {
      if (active.has(key)) release(active.get(key));
      active.set(key, group);
      scene.add(group);
    }
    lightingConfig = next;
    frameShadows();
    nav.setConfig(next);
    previous = next;
    dirty = true;
    renderer.shadowMap.needsUpdate = true;
  }
  function resize() {
    if (renderer.xr.isPresenting) return;
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    dirty = true;
  }
  resize();
  setConfig(config);
  new ResizeObserver(resize).observe(canvas);
  renderer.xr.addEventListener('sessionend', resize);
  const ray = new THREE.Raycaster();
  canvas.addEventListener('dblclick', (e) => {
    const r = canvas.getBoundingClientRect();
    ray.setFromCamera(
      new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2),
      camera
    );
    const hit = ray
      .intersectObjects(active.get('garden').children)
      .find((h) => h.object.userData.stoneIndex !== undefined);
    if (hit) onStone(hit.object.userData.stoneIndex);
  });
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    renderer.setAnimationLoop(null);
    onLoss();
  });
  const lastWorld = new THREE.Matrix4(),
    lastProjection = new THREE.Matrix4();
  renderer.setAnimationLoop((time) => {
    nav.update(lastTime ? (time - lastTime) / 1000 : 0);
    lastTime = time;
    camera.updateWorldMatrix(true, false);
    if (
      renderer.xr.isPresenting ||
      dirty ||
      !lastWorld.equals(camera.matrixWorld) ||
      !lastProjection.equals(camera.projectionMatrix)
    ) {
      renderer.render(scene, camera);
      lastWorld.copy(camera.matrixWorld);
      lastProjection.copy(camera.projectionMatrix);
      dirty = false;
      if (!ready) {
        ready = true;
        onReady();
      }
    }
  });
  return { setConfig, setView: nav.setView, enterVR: nav.enterVR, getVRSupport: nav.getVRSupport };
}
