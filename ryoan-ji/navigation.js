import * as THREE from 'three';
import { createSiteNavigation } from '../garden-atlas/navigation.js';
import { pondStation, pondWalkHeight } from './pond.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const stations = ['veranda', 'hall', 'pavilion', 'kuri', 'basin', 'pond'];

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
      maxPolarAngle: Math.PI * 0.79,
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


const route = {
  stations, viewpoint, walkHeight,
  xrView(config, name, aspect) {
    const view = viewpoint(config, name, aspect);
    if (name === 'veranda') view.eye.z = footprint(config).deck + Math.min(.53, config.veranda.depth / 2);
    view.feet ??= V(view.eye.x, config.veranda.height, view.eye.z);
    return view;
  },
  frameChanged(previous, next) {
    return ['garden','veranda','pavilion','temple','pond','basin','kuri'].some(part =>
      Object.keys(next[part]).some(key => next[part][key] !== previous[part][key]));
  },
  orbitLimit: c => Math.max(110, c.garden.width * 4, c.temple.width * 4),
  walkLimit: c => Math.max(c.garden.width, c.temple.width+c.kuri.width, c.temple.depth+c.garden.depth, c.garden.depth/2+c.pond.setback+c.pond.depth)+12,
  canGlide: (from,to,eye,c) => ['veranda','pavilion'].includes(from) && ['veranda','pavilion'].includes(to) && eye.y < c.veranda.height+c.temple.height,
};
export const createNavigation = options => createSiteNavigation({...options,route});
