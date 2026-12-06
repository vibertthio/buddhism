import * as THREE from 'three';
import { atmosphereDefaults, seasonField } from '../garden-atlas/climate.js';
import { toyoStation, toyoWalkHeight } from './teahouse.js';

const measure = (label, min, max, step = 0.05) => ({ label, min, max, unit: 'm', step });
export const fields = {
  choon: {
    width: measure('Courtyard width', 11, 20),
    depth: measure('Courtyard depth', 9, 17),
    stoneHeight: measure('Central standing stone', 1, 2.6),
    mapleHeight: measure('Maple canopy height', 4.2, 8.5),
    season: seasonField,
  },
  forms: {
    width: measure('Gravel court width', 9, 18),
    depth: measure('Gravel court depth', 6, 12),
    ringRadius: measure('Moss circle radius', 0.8, 2.25),
    wellWidth: measure('Square well width', 0.68, 1.65),
    wedgeHeight: measure('Gravel triangle rise', 0.04, 0.19, 0.005),
    rakeSpacing: measure('Rake spacing', 0.1, 0.35, 0.01),
  },
  daio: {
    width: measure('Dry garden width', 21, 37),
    depth: measure('Dry garden depth', 11, 23),
    rakeSpacing: measure('Rake spacing', 0.1, 0.36, 0.01),
    stoneScale: { label: 'Rock scale', min: 0.65, max: 1.6, step: 0.05, unit: '×' },
    wallHeight: measure('Enclosure height', 1, 2.5),
  },
  buildings: {
    deckHeight: measure('Gallery floor height', 0.4, 0.96),
    walkwayWidth: measure('Gallery width', 1.35, 2.5),
    hojoWidth: measure('Hōjō width', 18, 30),
    hojoDepth: measure('Hōjō depth', 9, 15),
    eaveHeight: measure('Study eave height', 2.6, 4.4),
  },
  teahouse: {
    width: measure('Tea room width', 3.6, 5.7),
    depth: measure('Tea room depth', 3.3, 5.2),
    eaveHeight: measure('Tea room eave height', 1.8, 2.65),
  },
  precinct: {
    hallWidth: measure('Dharma hall width', 14, 23),
    hallDepth: measure('Dharma hall depth', 12, 21),
    gateWidth: measure('Sanmon width', 11, 18),
    approach: measure('Southern approach', 18, 36),
  },
};
export const original = {
  version: 1,
  atmosphere: { ...atmosphereDefaults },
  choon: { width: 14, depth: 12, stoneHeight: 1.63, mapleHeight: 6.3, season: 'summer' },
  forms: { width: 13.4, depth: 8, ringRadius: 1.52, wellWidth: 1.05, wedgeHeight: 0.105, rakeSpacing: 0.14 },
  daio: { width: 27, depth: 15.5, rakeSpacing: 0.165, stoneScale: 1, wallHeight: 1.63 },
  buildings: { deckHeight: 0.62, walkwayWidth: 1.74, hojoWidth: 23, hojoDepth: 12.4, eaveHeight: 3.35 },
  teahouse: { width: 4.7, depth: 4.2, eaveHeight: 2.17 },
  precinct: { hallWidth: 18.2, hallDepth: 16.6, gateWidth: 15.4, approach: 25 },
};
export const stations = ['choon', 'forms', 'daio', 'hojo', 'toyo', 'hatto', 'sanmon'];
const rect = (x, z, width, depth) => ({ x, z, width, depth });
const V = (x, y, z) => new THREE.Vector3(x, y, z);

// North is -Z, east is +X. The temple axis runs from Sanmon through Hattō to
// Hōjō, with the two shoin courts just east of the axis in the northern compound.
export function siteLayout(config) {
  const { choon: c, forms: f, daio: d, buildings: b, precinct: p } = config;
  const w = b.walkwayWidth,
    galleryX = -Math.max(c.width, f.width) / 2 - w / 2;
  const shoinDepth = 6.3,
    formsZ = c.depth / 2 + 2 * w + shoinDepth + f.depth / 2;
  const frontage = formsZ + f.depth / 2 + w,
    axis = galleryX - w / 2 - b.hojoWidth / 2;
  const drySouth = frontage + w + d.depth,
    hallZ = drySouth + 7 + p.hallDepth / 2;
  const gateZ = hallZ + p.hallDepth / 2 + p.approach,
    gateDepth = p.gateWidth * 0.39;
  return {
    choon: rect(0, 0, c.width, c.depth),
    forms: rect(0, formsZ, f.width, f.depth),
    daio: rect(galleryX - w / 2 - d.width / 2, frontage + w + d.depth / 2, d.width, d.depth),
    hojo: rect(axis, frontage - b.hojoDepth / 2, b.hojoWidth, b.hojoDepth),
    shoin: rect(0, c.depth / 2 + w + shoinDepth / 2, Math.min(c.width, f.width), shoinDepth),
    northShoin: rect(0, -c.depth / 2 - w - 3.25, c.width + 3, 6.5),
    hatto: rect(axis, hallZ, p.hallWidth, p.hallDepth),
    sanmon: rect(axis, gateZ, p.gateWidth, gateDepth),
    toyo: rect(axis - 2, -3.8, 12, 12),
    frontage,
    galleryX,
    drySouth,
    axis,
  };
}
export function viewpoint(config, name, aspect = 1.6) {
  const l = siteLayout(config);
  const { choon: c, forms: f, daio: d, hojo: h, hatto: t, sanmon: g, frontage, axis } = l;
  const b = config.buildings,
    w = b.walkwayWidth,
    floor = b.deckHeight,
    portrait = aspect < 1;
  const pose = (x, z, height, tx, ty, tz, fov, level = floor) => ({
    feet: V(x, level, z),
    eye: V(x, level + height, z),
    target: V(tx, ty, tz),
    fov,
  });
  switch (name) {
    case 'choon':
      return pose(
        c.width * 0.086,
        c.depth / 2 + w * 0.52,
        1.46,
        -c.width * 0.042,
        0.98,
        -c.depth * 0.14,
        portrait ? 72 : 59
      );
    case 'forms':
      return pose(
        f.width * 0.025,
        f.z + f.depth / 2 + w * 0.82,
        1.73,
        -f.width * 0.006,
        0.46,
        f.z + 0.14,
        portrait ? 83 : 65
      );
    case 'toyo':
      return toyoStation(config, l, aspect);
    case 'daio':
      return pose(
        h.x + h.width * 0.39,
        frontage + w * 0.52,
        1.49,
        d.x - 0.03 * d.width,
        0.8,
        d.z + d.depth * 0.17,
        portrait ? 76 : 62
      );
    case 'hojo':
      return pose(
        h.x - h.width * 0.33,
        h.z + h.depth * 0.21,
        1.45,
        h.x + h.width * 0.14,
        1.45,
        h.z + h.depth * 0.55,
        portrait ? 69 : 62
      );
    case 'hatto':
      return pose(
        t.x + t.width * 0.1,
        t.z + t.depth * 0.33,
        1.55,
        t.x,
        7.82 + floor,
        t.z + t.depth * 0.076,
        portrait ? 73 : 68
      );
    case 'sanmon':
      return pose(g.x + g.width * 0.24, g.z + g.width * 0.98, 1.56, g.x, 5.3, g.z, portrait ? 73 : 56, 0.045);
    case 'plan': {
      const minX = d.x - d.width / 2 - 4,
        maxX = c.width / 2 + 9,
        minZ = -c.depth / 2 - w - 10,
        maxZ = g.z + g.depth / 2 + 7;
      const target = V((minX + maxX) / 2, 0.6, (minZ + maxZ) / 2);
      const dx = maxX - minX,
        dz = maxZ - minZ;
      const extent = portrait ? Math.max(dx / Math.max(0.34, aspect), dz) : Math.max(dz / aspect, dx * 1.06);
      const distance = (extent / (2 * Math.tan(THREE.MathUtils.degToRad(24)))) * 1.08 + 7;
      const offset = portrait ? V(0, distance, 0.04) : V(distance * 0.29, distance * 0.957, 0.025);
      return { eye: target.clone().add(offset), target, feet: V(axis, 0, g.z), fov: 48 };
    }
    default:
      throw new Error('Unknown Kennin-ji view');
  }
}
const inside = (x, z, r, pad = 0) =>
  Math.abs(x - r.x) <= r.width / 2 + pad && Math.abs(z - r.z) <= r.depth / 2 + pad;

// Walls and stacked shōji share the same bay spacing as the corresponding drawn
// façades. Keep the central opening and the gaps beside parked panels walkable.
function closedBay(along, width, bays, type) {
  if (Math.abs(along) > width / 2 + 0.075) return false;
  const bayWidth = width / bays,
    off = (along + width / 2) / bayWidth,
    index = Math.floor(off);
  const within = (off - index) * bayWidth,
    margin = 0.1;
  if (index < 0 || index >= bays || within < margin || within > bayWidth - margin) return true;
  if (type === 'wall') return true;
  if (index === Math.floor(bays / 2)) return false;
  if (type === 'central') return true;
  const panels = type === 'front' && index % 2 ? 1 : 2;
  return within < ((bayWidth - 0.17) * panels) / 3 + 0.14;
}
function partition(x, z, r, type) {
  const dx = x - r.x,
    dz = z - r.z;
  if (Math.abs(Math.abs(dz) - r.depth / 2) < 0.095) {
    const count = type === 'dharma' ? 5 : Math.max(3, 2 * Math.floor(r.width / 7) + 1);
    const mode =
      type === 'dharma' ? (dz > 0 ? 'central' : 'wall') : dz > 0 || type === 'middle' ? 'front' : 'wall';
    if (closedBay(dx, r.width, count, mode)) return true;
  }
  if (Math.abs(Math.abs(dx) - r.width / 2) < 0.095) {
    const count = type === 'dharma' ? 5 : Math.max(3, Math.round(r.depth / 2.8));
    if (closedBay(-dz, r.depth, count, type === 'dharma' ? (dx > 0 ? 'central' : 'wall') : 'side'))
      return true;
  }
  return false;
}
export function walkHeight(x, z, config) {
  const l = siteLayout(config),
    { choon: c, forms: f, hojo: h, shoin: s, northShoin: n, hatto: t, sanmon: g, frontage, galleryX } = l;
  const b = config.buildings,
    w = b.walkwayWidth,
    floor = b.deckHeight;
  const tea = l.toyo,
    teaZ = tea.z + 2.4,
    entry = tea.x + tea.width / 2,
    deckEdge = -c.width / 2 - w;
  if (inside(x, z, tea, 0.02)) {
    const teaY = toyoWalkHeight(x, z, config, l);
    if (teaY !== null) return teaY;
  }
  if (Math.abs(z - teaZ) < 0.78 && x >= entry - 0.06 && x <= deckEdge + 0.05) {
    const stepLength = Math.min(1.85, Math.max(0.6, deckEdge - entry));
    return 0.055 + (floor - 0.055) * THREE.MathUtils.clamp((x - deckEdge + stepLength) / stepLength, 0, 1);
  }
  if (
    partition(x, z, h, 'hojo') ||
    partition(x, z, s, 'middle') ||
    partition(x, z, n, 'north') ||
    partition(x, z, t, 'dharma')
  )
    return null;
  if (
    Math.abs(x - g.x) > g.width * 0.34 &&
    Math.abs(x - g.x) < g.width * 0.47 &&
    Math.abs(z - g.z) < g.depth * 0.39
  )
    return null;
  if (inside(x, z, c, -0.03) || inside(x, z, f, -0.03) || inside(x, z, l.daio, -0.04)) return null;
  if (
    inside(x, z, c, w) ||
    inside(x, z, f, w) ||
    inside(x, z, h, w) ||
    inside(x, z, n) ||
    inside(x, z, s) ||
    inside(x, z, t, -0.12)
  )
    return floor;
  if (Math.abs(x - galleryX) < w * 0.52 && z >= -c.depth / 2 - w && z < t.z + 0.88) return floor;
  if (z > t.z - 0.79 && z < t.z + 0.79 && x > t.x && x < galleryX + w / 2 + 0.03) return floor;
  const hallFront = t.z + t.depth / 2,
    stairLength = 2.2;
  if (Math.abs(x - t.x) < t.width * 0.24 && z >= hallFront - 0.15 && z < hallFront + stairLength)
    return Math.max(0.045, floor * (1 - (z - hallFront) / stairLength));
  if (inside(x, z, g, 0.04)) return 0.23;
  if (Math.abs(x - g.x) < g.width * 0.38 && Math.abs(z - g.z) < g.depth * 0.58 + 0.34) return 0.134;
  if (z > g.z - 6.2 && z < g.z - 1.6 && x > g.x && x < g.x + g.width * 1.0) return 0.045;
  if (
    z >= hallFront + stairLength - 0.04 &&
    z < g.z + g.width * 1.34 &&
    Math.abs(x - g.x) < Math.max(t.width * 0.52, g.width * 0.66)
  )
    return 0.045;
  if (z >= frontage && z < hallFront + 4 && x > galleryX + w * 0.5 && x < galleryX + w * 0.5 + 3.8)
    return 0.045;
  return null;
}
