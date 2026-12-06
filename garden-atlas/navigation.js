import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const movementKeys = new Set([
  'KeyW',
  'KeyA',
  'KeyS',
  'KeyD',
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
]);

function stickValue(value = 0) {
  return Math.abs(value) < 0.19 ? 0 : (Math.sign(value) * (Math.abs(value) - 0.19)) / 0.81;
}

export function createSiteNavigation({
  route,
  renderer,
  scene,
  camera,
  canvas,
  onViewChange = () => {},
  onXRChange = () => {},
  onStatus = () => {},
}) {
  const { stations, viewpoint, walkHeight } = route;
  const firstStation = stations[0];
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
  let currentView = firstStation,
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
    if (session && name === 'plan') name = firstStation;
    const previousView = currentView;
    currentView = name;
    manual = false;
    transition = null;
    if (session) {
      pendingStation = name;
    } else {
      clearOrbitMomentum();
      const dest = viewpoint(config, name, camera.aspect);
      controls.maxPolarAngle =
        dest.maxPolarAngle ?? (dest.eye.y < dest.target.y ? Math.PI - 0.012 : Math.PI / 2 - 0.012);
      const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      // Distant stations, enclosed rooms and overhead views are separated by walls or a roof.
      if (animate && !reducedMotion && route.canGlide?.(previousView, name, camera.position, config)) {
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
    const resized = !initial && route.frameChanged(config, next);
    config = next;
    controls.maxDistance = route.orbitLimit(config);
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
    const limit = route.walkLimit(config);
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
    const { eye, target, feet } = (route.xrView || viewpoint)(config, name, 1.5);
    const floor = feet || V(eye.x, walkHeight(eye.x, eye.z, config) ?? 0, eye.z);
    const targetYaw = Math.atan2(floor.x - target.x, floor.z - target.z);
    getHorizontalHead(pose);
    rig.rotation.y = targetYaw - Math.atan2(-forward.x, -forward.z);
    readLocalHead(pose).applyQuaternion(rig.quaternion);
    rig.position.set(floor.x - localHead.x, floor.y + xrLocalHeight, floor.z - localHead.z);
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
      controls.maxPolarAngle = savedDesktop.maxPolarAngle;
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
        maxPolarAngle: controls.maxPolarAngle,
        eye: camera.position.clone(),
        target: controls.target.clone(),
        fov: camera.fov,
        manual,
      };
      controls.enabled = false;
      session = requested;
      session.addEventListener('select', cycleStation);
      pendingStation = currentView === 'plan' ? firstStation : currentView;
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
