import * as THREE from 'three';
import { createWeather } from './weather.js';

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

export function createAtlasViewer(
  { canvas, config, onViewChange, onXRChange, onStatus, onStone, onReady, onLoss },
  site
) {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
  } catch (cause) {
    if (!canvas.getContext('webgl2')) {
      const error = new Error('Could not create a WebGL 2 context on the scene canvas.', { cause });
      error.name = 'WebGLContextCreationError';
      throw error;
    }
    throw cause;
  }
  renderer.setPixelRatio(Math.min(1.7, window.devicePixelRatio || 1));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.03;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#cbd3bf');
  scene.fog = new THREE.FogExp2('#c7cfbe', site.fogDensity ?? 0.01);
  const hemisphere = new THREE.HemisphereLight(0xecf1f3, 0xa7a89a, 1.65);
  const sun = new THREE.DirectionalLight(0xfff3df, 2.1);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0003;
  sun.shadow.normalBias = 0.025;
  scene.add(hemisphere, sun, sun.target);
  const camera = new THREE.PerspectiveCamera(55, 1, 0.045, site.far || 180);
  const weather = createWeather({ scene, camera, sun, hemisphere, fogDensity: scene.fog.density });
  let lightingConfig = config;
  let currentView = site.firstStation;
  function frameShadows() {
    const { x = 0, z = 0, size } = site.shadowFrame(lightingConfig, currentView);
    Object.assign(sun.shadow.camera, {
      near: 1,
      far: size * 4,
      left: -size,
      right: size,
      top: size,
      bottom: -size,
    });
    sun.shadow.camera.updateProjectionMatrix();
    sun.target.position.set(x, 0, z);
    sun.position.set(x - size * 0.74, size * 1.22, z - size * 0.5);
    renderer.shadowMap.needsUpdate = true;
  }
  const nav = site.navigation({
    renderer,
    scene,
    camera,
    canvas,
    onXRChange,
    onStatus,
    onViewChange(name) {
      if (currentView !== name) {
        currentView = name;
        frameShadows();
      }
      onViewChange(name);
    },
  });
  const active = new Map();
  let previous,
    dirty = true,
    ready = false,
    lastTime = 0;
  function valueAt(input, key) {
    return key.split('.').reduce((value, property) => value[property], input);
  }
  function setConfig(next) {
    const changes = site.builders.filter(
      (b) =>
        !previous ||
        b.keys.some((key) => JSON.stringify(valueAt(previous, key)) !== JSON.stringify(valueAt(next, key)))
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
    weather.configure(site.getClimate(next), active.values(), replacements.values());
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
  if (onStone)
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
    onLoss(e);
  });
  const lastWorld = new THREE.Matrix4(),
    lastProjection = new THREE.Matrix4();
  renderer.setAnimationLoop((time) => {
    const dt = lastTime ? (time - lastTime) / 1000 : 0;
    nav.update(dt);
    lastTime = time;
    camera.updateWorldMatrix(true, false);
    const movingWeather = weather.update(dt, camera);
    if (
      renderer.xr.isPresenting ||
      movingWeather ||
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
