import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { pondStation, pondWalkHeight } from './pond.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const stations = ['veranda', 'hall', 'pavilion', 'kuri', 'basin', 'pond'];
const movementKeys = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);

function footprint(config) {
  const { garden, veranda, pavilion, temple } = config;
  const deck = garden.depth / 2 + 0.42;
  const facade = deck + veranda.depth;
  const inner = -garden.width / 2 - 0.42;
  return {
    deck,
    facade,
    inner,
    pavilionX: inner - pavilion.width / 2,
    floor: veranda.height,
    temple,
    pavilion,
    garden,
  };
}

function viewpoint(config, name, aspect) {
  const { deck, facade, inner, pavilionX, floor, garden, pavilion, temple } = footprint(config);
  const fov = aspect < 0.9 ? 66 : 55;
  if (name === 'plan') {
    const maxX = Math.max(garden.width / 2 + 1, temple.width / 2 + temple.eaveDepth);
    const minX = Math.min(inner - pavilion.width - 0.7, -temple.width / 2 - 1.16 - config.kuri.width - 1);
    const minZ = -garden.depth / 2 - 1.15;
    const maxZ = Math.max(
      facade + temple.depth + 1.35 + config.basin.courtDepth,
      facade + config.kuri.depth + 1.25
    );
    const center = V((minX + maxX) / 2, 0.45, (minZ + maxZ) / 2);
    const halfFov = THREE.MathUtils.degToRad(24);
    const altitude =
      (0.5 * Math.max((maxX - minX) / Math.max(0.35, aspect), maxZ - minZ)) / Math.tan(halfFov) +
      temple.height +
      temple.roofRise +
      2;
    return { eye: center.clone().add(V(0, altitude, 0.03)), target: center, fov: 48 };
  }
  if (name === 'pond') return { ...pondStation(config), fov };
  if (name === 'kuri') {
    const { width, height } = config.kuri;
    const cx = -temple.width / 2 - 1.16 - width / 2;
    const run = Math.max(3, Math.ceil(floor / 0.14)) * 0.42;
    const feet = V(cx - width * 0.23, 0, facade - Math.max(width * 1.42, run + 3));
    return {
      feet,
      eye: feet.clone().add(V(0, 1.58, 0)),
      target: V(cx, floor + height * 0.75, facade + 0.32),
      fov: aspect < 0.9 ? 70 : 56,
    };
  }
  if (name === 'basin') {
    const rear = facade + temple.depth;
    return {
      eye: V(-temple.width * 0.14, floor + 1.49, rear + 0.95),
      target: V(-temple.width * 0.1, config.basin.height * 0.7, rear + 1.3 + config.basin.courtDepth * 0.49),
      fov: aspect < 0.9 ? 49 : 41,
    };
  }
  if (name === 'pavilion') {
    const bays = Math.max(2, Math.round(pavilion.depth / 3.4));
    const z = facade - pavilion.depth + 0.16 + (0.5 * (pavilion.depth - 0.32)) / bays;
    return {
      eye: V(pavilionX, floor + Math.min(1.51, pavilion.height * 0.69), z),
      target: V(garden.width * 0.14, 0.57, z + garden.depth * 0.08),
      fov,
    };
  }
  if (name === 'hall') {
    return {
      eye: V(-temple.width * 0.34, floor + Math.min(1.53, temple.height * 0.62), facade + temple.depth * 0.29),
      target: V(temple.width * 0.2, floor + 0.94, facade + temple.depth * 0.47),
      fov,
    };
  }
  const x = -garden.width * 0.487;
  return {
    eye: V(x, floor + Math.min(1.98, temple.height * 0.72), deck + Math.min(0.47, config.veranda.depth * 0.34)),
    target: V(-garden.width * (aspect < 0.95 ? 0.2 : 0.079), 0.45, -garden.depth * 0.105),
    fov: aspect < 0.95 ? 76 : 59,
  };
}

function walkHeight(x, z, config) {
  const { deck, facade, inner, pavilion, temple, garden, floor } = footprint(config);
  const rear = facade + temple.depth;
  const half = temple.width / 2;
  const link = -half - 1.16;
  const { kuri } = config;
  const deckHalf = Math.max(garden.width / 2 + 0.42, half);
  const inDeck =
    z >= deck + 0.13 &&
    z <= facade + 0.09 &&
    x >= Math.min(-deckHalf, inner - pavilion.width) + 0.13 &&
    x <= deckHalf - 0.13;
  const inGallery =
    z >= facade - pavilion.depth + 0.13 && z <= facade && x >= inner - pavilion.width + 0.13 && x <= inner - 0.13;
  const inHall = x >= -half && x <= half - 0.18 && z >= facade - 0.09 && z <= rear + 0.09;
  const inRear = x >= link + 0.1 && x <= half - 0.13 && z >= rear - 0.1 && z <= rear + 1.22;
  const inLink = x >= link - 0.08 && x <= -half + 0.08 && z >= facade - 0.1 && z <= rear + 1.22;
  const inKuri =
    x >= link - kuri.width + 0.18 && x <= link + 0.08 && z >= facade + 0.15 && z <= facade + kuri.depth - 0.17;
  if (!(inDeck || inGallery || inHall || inRear || inLink || inKuri)) {
    const path = pondWalkHeight(config, x, z);
    if (path !== null) return path;
    const cx = link - kuri.width / 2;
    const stairRun = Math.max(3, Math.ceil(floor / 0.14)) * 0.42;
    const forecourtDepth = Math.max(kuri.width * 1.65, stairRun + 6.5);
    if (Math.abs(x - cx) < kuri.width * 0.49 && z < facade - stairRun && z > facade - forecourtDepth) return 0;
    return null;
  }
  const bays = Math.max(3, 2 * Math.round((temple.width / 3.55 - 1) / 2) + 1);
  if (x > -half && x < half && (Math.abs(z - facade) < 0.13 || Math.abs(z - rear) < 0.13)) {
    if (Math.abs(x) > (temple.width / bays) * 0.41) return null;
  }
  if (Math.abs(x + half) < 0.11 && z > facade + 0.16 && z < rear - 0.16) return null;
  if (Math.abs(x - link) < 0.12 && z > facade && z < facade + kuri.depth) {
    const door = facade + kuri.depth * 0.45,
      opening = Math.min(2.2, kuri.depth * 0.28);
    if (Math.abs(z - door) > opening * 0.46) return null;
  }
  return floor;
}

function stickValue(value = 0) {
  return Math.abs(value) < 0.19 ? 0 : (Math.sign(value) * (Math.abs(value) - 0.19)) / 0.81;
}

export function createNavigation({
  renderer,
  scene,
  camera,
  canvas,
  onViewChange = () => {},
  onXRChange = () => {},
  onStatus = () => {},
}) {
  const rig = new THREE.Group();
  rig.name = 'Visitor';
  rig.add(camera);
  scene.add(rig);
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.dampingFactor = 0.13;
  controls.minDistance = 0.3;
  controls.maxDistance = 110;
  controls.minPolarAngle = 0.0001;
  controls.maxPolarAngle = Math.PI / 2 - 0.012;
  controls.rotateSpeed = 0.65;
  controls.zoomSpeed = 0.87;
  // Two-finger/right-button pans follow the ground instead of lifting the viewer.
  controls.screenSpacePanning = false;
  canvas.tabIndex = 0;

  let config,
    transition,
    session,
    entering = false,
    savedDesktop;
  let currentView = 'veranda',
    manual = false,
    lastAspect = 0;
  let pendingStation,
    xrLocalHeight = 0,
    snapLatched = false;
  const keys = new Set();
  const forward = new THREE.Vector3(),
    right = new THREE.Vector3(),
    move = new THREE.Vector3();
  const head = new THREE.Vector3(),
    localHead = new THREE.Vector3(),
    before = new THREE.Vector3();
  const heading = new THREE.Quaternion(),
    up = V(0, 1, 0);

  function setCameraFov(fov) {
    if (Math.abs(camera.fov - fov) < 0.01) return;
    camera.fov = fov;
    camera.updateProjectionMatrix();
  }
  function targetCamera(preset) {
    camera.position.copy(preset.eye);
    controls.target.copy(preset.target);
    setCameraFov(preset.fov);
    controls.update();
  }
  function clearOrbitMomentum() {
    controls.enableDamping = false;
    controls.update();
    controls.enableDamping = true;
  }
  function setView(name, animate = true) {
    if (!config || (!stations.includes(name) && name !== 'plan')) return;
    if (session && name === 'plan') name = 'veranda';
    const previousView = currentView;
    currentView = name;
    manual = false;
    transition = null;
    if (session) {
      pendingStation = name;
    } else {
      clearOrbitMomentum();
      controls.maxPolarAngle = name === 'kuri' ? Math.PI * 0.79 : Math.PI / 2 - 0.012;
      const dest = viewpoint(config, name, camera.aspect);
      const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      // Distant stations, enclosed rooms and overhead views are separated by walls or a roof.
      const adjacent = ['veranda', 'pavilion'].includes(name) && ['veranda', 'pavilion'].includes(previousView);
      if (
        animate &&
        !reducedMotion &&
        adjacent &&
        camera.position.y < config.veranda.height + config.temple.height
      ) {
        transition = {
          start: camera.position.clone(),
          origin: controls.target.clone(),
          fromFov: camera.fov,
          dest,
          elapsed: 0,
        };
      } else targetCamera(dest);
    }
    onViewChange(name);
  }
  function setConfig(next, reframe = false) {
    const initial = !config;
    let resized = false;
    if (!initial) {
      resized = ['garden', 'veranda', 'pavilion', 'temple', 'pond', 'basin', 'kuri'].some((part) =>
        Object.keys(next[part]).some((key) => next[part][key] !== config[part][key])
      );
    }
    config = next;
    controls.maxDistance = Math.max(110, config.garden.width * 4, config.temple.width * 4);
    if (initial || reframe || (resized && (!manual || session))) setView(currentView, false);
  }

  function markManual() {
    manual = true;
    transition = null;
  }
  controls.addEventListener('start', markManual);
  const focusCanvas = () => canvas.focus({ preventScroll: true });
  canvas.addEventListener('pointerdown', focusCanvas);
  function keyDown(event) {
    const el = event.target;
    if (
      event.altKey ||
      event.ctrlKey ||
      event.metaKey ||
      event.defaultPrevented ||
      !movementKeys.has(event.code) ||
      !config ||
      session
    )
      return;
    if (el !== canvas) return;
    event.preventDefault();
    keys.add(event.code);
    markManual();
  }
  const keyUp = (event) => keys.delete(event.code);
  const release = () => keys.clear();
  window.addEventListener('keydown', keyDown);
  window.addEventListener('keyup', keyUp);
  window.addEventListener('blur', release);
  document.addEventListener('visibilitychange', release);

  function desktopMove(transverse, longitudinal, distance) {
    if (!config || (!transverse && !longitudinal)) return;
    camera.getWorldDirection(forward);
    forward.y = 0;
    if (forward.lengthSq() < 0.000001) forward.set(0, 0, -1);
    forward.normalize();
    right.crossVectors(forward, up);
    move.copy(forward).multiplyScalar(longitudinal).addScaledVector(right, transverse);
    move.normalize().multiplyScalar(distance);
    const limit =
      Math.max(
        config.garden.width,
        config.temple.width + config.kuri.width,
        config.temple.depth + config.garden.depth,
        config.garden.depth / 2 + config.pond.setback + config.pond.depth
      ) + 12;
    const x = THREE.MathUtils.clamp(camera.position.x + move.x, -limit, limit);
    const z = THREE.MathUtils.clamp(camera.position.z + move.z, -limit, limit);
    const was = walkHeight(camera.position.x, camera.position.z, config);
    const next = walkHeight(x, z, config);
    move.set(x - camera.position.x, was !== null && next !== null ? next - was : 0, z - camera.position.z);
    controls.target.add(move);
    camera.position.add(move);
  }
  function step(direction) {
    const offsets = { forward: [0, 1], back: [0, -1], left: [-1, 0], right: [1, 0] };
    if (session || !offsets[direction]) return;
    markManual();
    desktopMove(...offsets[direction], 0.66);
    controls.update();
  }

  // Render a small tracked grip without fetching a controller profile or model.
  renderer.xr.enabled = true;
  const gripGeometry = new THREE.CylinderGeometry(0.011, 0.016, 0.1, 8);
  const gripMaterial = new THREE.MeshStandardMaterial({ color: '#716752', roughness: 0.7 });
  for (let i = 0; i < 2; i++) {
    const grip = renderer.xr.getControllerGrip(i);
    const handle = new THREE.Mesh(gripGeometry, gripMaterial);
    handle.rotation.x = -Math.PI / 2;
    grip.add(handle);
    rig.add(grip);
  }

  function poseData() {
    const frame = renderer.xr.getFrame();
    const space = renderer.xr.getReferenceSpace();
    return frame && space ? frame.getViewerPose(space)?.transform : null;
  }
  function readLocalHead(pose) {
    return localHead.set(pose.position.x, pose.position.y, pose.position.z);
  }
  function getHorizontalHead(pose) {
    const q = pose.orientation;
    heading.set(q.x, q.y, q.z, q.w);
    forward.set(0, 0, -1).applyQuaternion(heading);
    forward.y = 0;
    if (forward.lengthSq() < 0.000001) forward.set(0, 0, -1);
    return forward.normalize();
  }
  function rotateAroundHead(delta, pose) {
    readLocalHead(pose);
    before.copy(localHead).applyQuaternion(rig.quaternion).add(rig.position);
    rig.rotation.y += delta;
    head.copy(localHead).applyQuaternion(rig.quaternion).add(rig.position);
    rig.position.x += before.x - head.x;
    rig.position.z += before.z - head.z;
    rig.updateMatrixWorld(true);
  }
  function teleport(name, pose) {
    const { eye, target, feet } = viewpoint(config, name, 1.5);
    if (name === 'veranda') eye.z = footprint(config).deck + Math.min(0.53, config.veranda.depth / 2);
    const targetYaw = Math.atan2(eye.x - target.x, eye.z - target.z);
    getHorizontalHead(pose);
    rig.rotation.y = targetYaw - Math.atan2(-forward.x, -forward.z);
    readLocalHead(pose).applyQuaternion(rig.quaternion);
    rig.position.set(eye.x - localHead.x, (feet?.y ?? config.veranda.height) + xrLocalHeight, eye.z - localHead.z);
    rig.updateMatrixWorld(true);
  }
  function cycleStation() {
    const index = stations.indexOf(currentView);
    setView(stations[(index + 1) % stations.length], false);
  }
  function updateXR(dt) {
    const pose = poseData();
    if (!pose) return;
    if (pendingStation) {
      teleport(pendingStation, pose);
      pendingStation = null;
    }
    let turn = 0,
      x = 0,
      y = 0;
    for (const input of session.inputSources) {
      const axes = input.gamepad?.axes;
      if (!axes || axes.length < 2) continue;
      const i = axes.length >= 4 ? 2 : 0;
      if (input.handedness === 'right') {
        turn = axes[i];
        // A lone right controller can still advance and retreat.
        if (session.inputSources.length === 1) y -= stickValue(axes[i + 1]);
      } else {
        x += stickValue(axes[i]);
        y -= stickValue(axes[i + 1]);
      }
    }
    if (Math.abs(turn) < 0.32) snapLatched = false;
    if (!snapLatched && Math.abs(turn) > 0.72) {
      rotateAroundHead((-Math.sign(turn) * Math.PI) / 6, pose);
      snapLatched = true;
    }
    if (x || y) {
      getHorizontalHead(pose).applyQuaternion(rig.quaternion);
      right.crossVectors(forward, up);
      move
        .copy(forward)
        .multiplyScalar(y)
        .addScaledVector(right, x)
        .clampLength(0, 1)
        .multiplyScalar(dt * 1.45);
      head.copy(readLocalHead(pose)).applyQuaternion(rig.quaternion).add(rig.position);
      if (walkHeight(head.x + move.x, head.z, config) !== null) {
        rig.position.x += move.x;
        head.x += move.x;
      }
      if (walkHeight(head.x, head.z + move.z, config) !== null) rig.position.z += move.z;
    }
    head.copy(readLocalHead(pose)).applyQuaternion(rig.quaternion).add(rig.position);
    const pathLevel = walkHeight(head.x, head.z, config);
    if (pathLevel !== null) rig.position.y = pathLevel + xrLocalHeight;
  }
  function endXR() {
    if (!session) return;
    session.removeEventListener('select', cycleStation);
    session = null;
    pendingStation = null;
    snapLatched = false;
    rig.position.set(0, 0, 0);
    rig.rotation.set(0, 0, 0);
    rig.updateMatrixWorld(true);
    controls.enabled = true;
    if (savedDesktop) {
      currentView = savedDesktop.name;
      manual = savedDesktop.manual;
      targetCamera(savedDesktop);
      savedDesktop = null;
      onViewChange(currentView);
    }
    onXRChange(false);
  }
  renderer.xr.addEventListener('sessionend', endXR);
  async function getVRSupport() {
    if (!window.isSecureContext || !navigator.xr) return false;
    try {
      return await navigator.xr.isSessionSupported('immersive-vr');
    } catch {
      return false;
    }
  }
  async function enterVR() {
    if (entering) return false;
    if (session) {
      await session.end();
      return false;
    }
    if (!window.isSecureContext || !navigator.xr || !config) {
      onStatus('Open this garden in a WebXR-compatible headset browser to enter VR.');
      return false;
    }
    entering = true;
    let requested;
    try {
      requested = await navigator.xr.requestSession('immersive-vr', {
        optionalFeatures: ['local-floor', 'bounded-floor'],
      });
      try {
        await requested.requestReferenceSpace('local-floor');
        renderer.xr.setReferenceSpaceType('local-floor');
        xrLocalHeight = 0;
      } catch {
        renderer.xr.setReferenceSpaceType('local');
        xrLocalHeight = 1.58;
      }
      transition = null;
      release();
      savedDesktop = {
        name: currentView,
        eye: camera.position.clone(),
        target: controls.target.clone(),
        fov: camera.fov,
        manual,
      };
      controls.enabled = false;
      session = requested;
      session.addEventListener('select', cycleStation);
      pendingStation = currentView === 'plan' ? 'veranda' : currentView;
      currentView = pendingStation;
      await renderer.xr.setSession(session);
      onViewChange(currentView);
      onXRChange(true);
      return true;
    } catch (error) {
      if (requested) {
        try {
          await requested.end();
        } catch {
          /* The headset may already have ended the session. */
        }
      }
      endXR();
      onStatus(
        error.name === 'NotAllowedError'
          ? 'VR permission was declined. You can enter VR again from the headset.'
          : 'A VR session could not start. Check the headset connection and try again.'
      );
      return false;
    } finally {
      entering = false;
    }
  }
  function update(delta = 1 / 60) {
    if (!config) return;
    const dt = Math.min(0.065, Math.max(0, delta));
    if (session) {
      updateXR(dt);
      return;
    }
    if (camera.aspect !== lastAspect) {
      lastAspect = camera.aspect;
      if (!manual && !transition) targetCamera(viewpoint(config, currentView, camera.aspect));
    }
    if (transition) {
      transition.elapsed += dt;
      const t = Math.min(1, transition.elapsed / 0.6);
      const eased = t * t * (3 - 2 * t);
      camera.position.lerpVectors(transition.start, transition.dest.eye, eased);
      controls.target.lerpVectors(transition.origin, transition.dest.target, eased);
      setCameraFov(THREE.MathUtils.lerp(transition.fromFov, transition.dest.fov, eased));
      if (t === 1) transition = null;
    }
    if (keys.size) {
      const signed = (positive, negative) =>
        Number(positive.some((key) => keys.has(key))) - Number(negative.some((key) => keys.has(key)));
      desktopMove(
        signed(['KeyD', 'ArrowRight'], ['KeyA', 'ArrowLeft']),
        signed(['KeyW', 'ArrowUp'], ['KeyS', 'ArrowDown']),
        dt * 2.35
      );
    }
    controls.update(dt);
  }
  function dispose() {
    controls.removeEventListener('start', markManual);
    controls.dispose();
    canvas.removeEventListener('pointerdown', focusCanvas);
    window.removeEventListener('keydown', keyDown);
    window.removeEventListener('keyup', keyUp);
    window.removeEventListener('blur', release);
    document.removeEventListener('visibilitychange', release);
    renderer.xr.removeEventListener('sessionend', endXR);
    if (session) {
      session.end();
      endXR();
    }
    rig.remove(camera);
    scene.add(camera);
    rig.removeFromParent();
    gripGeometry.dispose();
    gripMaterial.dispose();
  }
  return { setView, setConfig, update, enterVR, getVRSupport, step, dispose };
}
