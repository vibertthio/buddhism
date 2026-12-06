import * as THREE from 'three';
import { architectureDefaults } from './architecture-defaults.js';

const TAU = Math.PI * 2;
const HALF_PI = Math.PI / 2;
const BORDER = 0.42;
const noiseTable = new Uint8Array(256 * 256);
let state = 47901;
for (let i = 0; i < noiseTable.length; i++) {
  state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
  noiseTable[i] = state >>> 24;
}
function noise(x, y) {
  const ix = Math.floor(x),
    iy = Math.floor(y);
  let tx = x - ix,
    ty = y - iy;
  tx *= tx * (3 - 2 * tx);
  ty *= ty * (3 - 2 * ty);
  const a = (iy & 255) << 8,
    b = ((iy + 1) & 255) << 8;
  const l = ix & 255,
    r = (ix + 1) & 255;
  return (
    ((1 - ty) * (noiseTable[a + l] * (1 - tx) + noiseTable[a + r] * tx) +
      ty * (noiseTable[b + l] * (1 - tx) + noiseTable[b + r] * tx)) /
    255
  );
}
function smooth(a, b, x) {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

// Keep the inexpensive raw pixels across rebuilds. Every scene owns its GPU textures.
const pixelCache = new Map();
function texture(name, width, height, paint) {
  if (!pixelCache.has(name)) {
    const pixels = new Uint8ClampedArray(width * height * 4);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const k = 4 * (y * width + x);
        const rgb = paint(x / width, y / height, x, y);
        pixels[k] = rgb[0];
        pixels[k + 1] = rgb[1];
        pixels[k + 2] = rgb[2];
        pixels[k + 3] = 255;
      }
    }
    pixelCache.set(name, new Uint8Array(pixels.buffer));
  }
  const result = new THREE.DataTexture(pixelCache.get(name), width, height);
  result.colorSpace = THREE.SRGBColorSpace;
  result.wrapS = result.wrapT = THREE.RepeatWrapping;
  result.generateMipmaps = true;
  result.minFilter = THREE.LinearMipmapLinearFilter;
  result.magFilter = THREE.LinearFilter;
  result.anisotropy = 4;
  result.needsUpdate = true;
  return result;
}
function wallFinish(pattern) {
  return texture(`wall-${pattern}`, 768, 192, (x, y, ix, iy) => {
    const fleck = noise(ix + 41, iy * 2) - 0.5;
    const cloud = noise(x * 17, y * 8);
    const fine = noise(x * 111, y * 91);
    const joint = Math.abs(Math.sin(x * 4 * Math.PI + (noise(x * 3, y * 4) - 0.5) * 0.045));
    const edge = 1 - smooth(0.011, 0.075 + fine * 0.075, joint);
    const distortedY = y + 0.024 * noise(x * 15, y * 7) + 0.018 * noise(x * 74, y * 10);
    const layer =
      noise(x * 4.9, distortedY * 8.5 + 81) * 0.29 +
      noise(x * 18, distortedY * 29) * 0.28 +
      fine * 0.2 +
      0.23 * cloud;
    const earth = 1 - smooth(0.07, 0.18, distortedY + cloud * 0.08);
    const dark =
      pattern === 'plain'
        ? 0.04
        : pattern === 'strata'
          ? 0.13 + 0.59 * smooth(0.38, 0.74, 0.6 * noise(x * 2, distortedY * 26) + 0.4 * fine)
          : Math.min(0.96, smooth(0.34, 0.69, layer) * 0.64 + earth * 0.53) * (1 - 0.65 * edge);
    const grain = 18 * (fine - 0.5) + 28 * fleck + 12 * (cloud - 0.5);
    return [171 - 80 * dark + grain, 148 - 64 * dark + grain, 119 - 51 * dark + grain];
  });
}
function cedarGrain() {
  return texture('cedar', 384, 256, (u, v, x, y) => {
    const bend = v + 0.023 * Math.sin(TAU * u) + 0.034 * noise(u * 3, v * 4);
    const broad = noise(u * 3, bend * 18 + 17);
    const fibre = noise(u * 8, bend * 140);
    const ring = Math.pow(0.5 + 0.5 * Math.sin(TAU * (bend * 23 + 1.7 * broad)), 7);
    const n = (broad - 0.5) * 22 + (fibre - 0.5) * 18 - ring * 12 + 5 * (noise(x + 7, y) - 0.5);
    return [172 + n, 141 + n, 110 + n];
  });
}
function roofShingles() {
  return texture('shingles', 512, 256, (u, v, x, y) => {
    const row = Math.floor(v * 9),
      step = v * 9 - row;
    const slot = u * 17 + 0.5 * (row % 2) + 0.12 * noise(u * 12, row);
    const board = Math.floor(slot),
      joint = slot - board;
    const n =
      noise(board + 15, row + 21) * 14 +
      noise(u * 95, v * 24) * 8 +
      noise(x + 23, y) * 9 -
      (1 - smooth(0, 0.15, step)) * 23 -
      (1 - smooth(0.01, 0.065, joint)) * 13;
    return [67 + n, 66 + n, 60 + n];
  });
}
function tatamiWeave() {
  return texture('tatami', 192, 192, (u, v, x, y) => {
    const n = Math.sin(TAU * v * 36) * 6 + Math.sin(TAU * u * 4) * 2 + (noise(x + 2, y) - 0.5) * 8;
    return [173 + n, 165 + n, 124 + n];
  });
}

// An original ink landscape spreads across the rear fusuma, with paper showing through the washes.
function fusumaPainting() {
  return texture('fusuma', 768, 192, (x, y, ix, iy) => {
    const base = 6 * noise(15 * x, 9 * y) + 4 * noise(ix + 11, iy);
    let shade = 0;
    for (let layer = 0; layer < 3; layer++) {
      const ridge =
        0.18 +
        layer * 0.13 +
        noise(12 * x + 75 * layer, 31 + layer) * (0.18 + 0.07 * layer) +
        noise(36 * x + layer, 12 + layer) * 0.08;
      const distance = ridge - y;
      const ink = smooth(-0.007, 0.012, distance) * (1 - smooth(0.015, 0.25, distance));
      shade += ink * (3 - layer) * 7;
    }
    const reeds = y < 0.22 ? 8 * noise(150 * x, 21 + 8 * y) * (1 - y / 0.22) : 0;
    return [204 + base - shade - reeds, 191 + base - shade * 0.89 - reeds, 158 + base - shade * 0.68 - reeds];
  });
}

const palette = {
  cedar: 0xc2b4a4,
  timber: 0x97867a,
  underside: 0xa29383,
  trim: 0x6c6259,
  chalk: 0xc8c2ad,
  paper: 0xdcd4b6,
  matEdge: 0x51574c,
  rock: 0x696b5f,
  iron: 0x393c38,
};
function makeMaterials(pattern) {
  const common = { roughness: 0.92, vertexColors: true, side: THREE.DoubleSide };
  const material = (color, map) => new THREE.MeshStandardMaterial({ ...common, color, ...(map ? { map } : {}) });
  const wood = cedarGrain();
  const materials = Object.fromEntries(Object.entries(palette).map(([name, color]) => [name, material(color)]));
  for (const type of ['cedar', 'timber', 'underside', 'trim']) materials[type].map = wood;
  materials.wall = material(0xffffff, wallFinish(pattern));
  materials.roof = material(0xffffff, roofShingles());
  materials.tatami = material(0xffffff, tatamiWeave());
  materials.mural = material(0xffffff, fusumaPainting());
  return materials;
}

// Emit static faces directly into one buffer per material. The roof rafters, screens and
// individual boards can then share draw calls even when they face different directions.
class Joinery {
  constructor(materials) {
    this.materials = materials;
    this.parts = new Map();
  }
  quad(kind, a, b, c, d, uv, tint = 1) {
    if (!this.parts.has(kind)) this.parts.set(kind, { points: [], uv: [], colors: [], indices: [] });
    const part = this.parts.get(kind),
      first = part.points.length / 3;
    part.points.push(...a, ...b, ...c, ...d);
    part.uv.push(...uv);
    for (let i = 0; i < 4; i++) part.colors.push(tint, tint, tint);
    part.indices.push(first, first + 1, first + 2, first, first + 2, first + 3);
  }
  box(kind, x, y, z, w, h, d, yaw = 0, shade = 1) {
    if (w <= 0 || h <= 0 || d <= 0) return;
    const dims = [w, h, d],
      cx = w / 2,
      cy = h / 2,
      cz = d / 2;
    const p = [
      [-cx, -cy, -cz],
      [cx, -cy, -cz],
      [cx, cy, -cz],
      [-cx, cy, -cz],
      [-cx, -cy, cz],
      [cx, -cy, cz],
      [cx, cy, cz],
      [-cx, cy, cz],
    ];
    const cos = Math.cos(yaw),
      sin = Math.sin(yaw);
    const world = p.map(([i, j, k]) => [x + cos * i + sin * k, y + j, z - sin * i + cos * k]);
    const offset = noise(x * 18 + 15, z * 16 + y * 23) * 8;
    for (const [ids, s, t] of boxFaces) {
      const [long, short] = dims[s] >= dims[t] ? [s, t] : [t, s];
      const uv = ids.flatMap((i) => [p[i][long] / 2.7 + offset, p[i][short] / 0.55 + offset]);
      this.quad(kind, ...ids.map((i) => world[i]), uv, shade);
    }
  }
  finish() {
    const group = new THREE.Group();
    group.name = 'Hōjō, engawa, pavilion and enclosure';
    for (const [kind, part] of this.parts) {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(part.points, 3));
      geometry.setAttribute('uv', new THREE.Float32BufferAttribute(part.uv, 2));
      geometry.setAttribute('color', new THREE.Float32BufferAttribute(part.colors, 3));
      geometry.setIndex(part.indices);
      geometry.computeVertexNormals();
      geometry.computeBoundingSphere();
      const mesh = new THREE.Mesh(geometry, this.materials[kind]);
      mesh.name = kind;
      if (kind === 'roof' || kind === 'tile' || kind === 'teaRoof') mesh.userData.weatherRoof = true;
      if (kind === 'water') mesh.material.userData.weatherSurface = 'pool';
      if (['tatami', 'matEdge', 'mural', 'paint', 'paper', 'dragons', 'trickle'].includes(kind))
        mesh.material.userData.weatherSurface = 'sheltered';
      mesh.castShadow = mesh.receiveShadow = true;
      group.add(mesh);
    }
    return group;
  }
}
const boxFaces = [
  [[4, 5, 6, 7], 0, 1],
  [[1, 0, 3, 2], 0, 1],
  [[0, 4, 7, 3], 2, 1],
  [[5, 1, 2, 6], 2, 1],
  [[7, 6, 2, 3], 0, 2],
  [[0, 1, 5, 4], 0, 2],
];
const quadUV = (w, d) => [0, 0, w, 0, w, d, 0, d];
function frame(x, z, yaw) {
  const cs = Math.cos(yaw),
    sn = Math.sin(yaw);
  return (u, h, v) => [x + u * cs + v * sn, h, z - u * sn + v * cs];
}

function earthWall(b, x, z, length, yaw, wall) {
  if (length < 0.05) return;
  const { height, thickness, roofOverhang, roofRise, panelWidth } = wall;
  const p = frame(x, z, yaw);
  const at = (kind, u, y, v, w, h, d, shade = 1) => b.box(kind, ...p(u, y, v), w, h, d, yaw, shade);
  const eave = thickness / 2 + roofOverhang;
  const base = Math.min(0.16, height * 0.12);
  const half = length / 2;
  // Splayed sides and irregular foundation stones follow the traditional plastered enclosure.
  at('rock', 0, base / 2, 0, length, base, thickness + 0.06, 0.67);
  const blocks = Math.max(1, Math.ceil(length / 0.43));
  for (let j = 0; j < blocks; j++) {
    const bw = length / blocks;
    const h = base * (0.6 + noise(j + 11, length) * 0.4);
    at(
      'rock',
      -half + (j + 0.5) * bw,
      h / 2 + 0.005,
      0,
      bw - 0.012,
      h,
      thickness + 0.085,
      0.66 + noise(j + 2, length) * 0.49
    );
  }
  for (const side of [-1, 1]) {
    const bottom = side * (thickness * 0.5 + 0.015),
      top = side * thickness * 0.43;
    b.quad(
      'wall',
      p(-half, base, bottom),
      p(half, base, bottom),
      p(half, height, top),
      p(-half, height, top),
      quadUV(length / (4 * panelWidth), 1),
      side === 1 ? 1 : 0.93
    );
    const count = Math.ceil(length / 0.27);
    for (let i = 0; i <= count; i++) {
      const u = Math.min(half - 0.035, -half + (i * length) / count);
      at(
        'trim',
        u,
        height - 0.042,
        side * (0.5 * eave + 0.25 * thickness),
        0.047,
        0.075,
        eave - thickness / 2 + 0.06
      );
    }
    at('timber', 0, height + 0.004, side * eave, length + 0.13, 0.086, 0.054, 0.68);
    // The surviving wall is capped with wood shingles, with a small, dark ridge stack.
    const run = half + 0.085,
      steps = 4;
    for (let j = 0; j < steps; j++) {
      const t0 = j / steps,
        t1 = (j + 1) / steps;
      const high = (t) => height + 0.064 + roofRise * (0.75 * t + 0.25 * t * t);
      const v = (t) => side * eave * (1 - t);
      b.quad(
        'roof',
        p(-run, high(t0), v(t0)),
        p(run, high(t0), v(t0)),
        p(run, high(t1), v(t1)),
        p(-run, high(t1), v(t1)),
        [0, t0, length / 2.8, t0, length / 2.8, t1, 0, t1]
      );
    }
    for (const u of [-half, half]) {
      b.quad('wall', p(u, base, 0), p(u, base, bottom), p(u, height, top), p(u, height, 0), quadUV(0.06, 1));
    }
  }
  for (let j = 0; j < 3; j++) {
    at(
      'trim',
      0,
      height + roofRise + 0.075 + j * 0.033,
      0,
      length + 0.16 - j * 0.016,
      0.035,
      0.3 - j * 0.064,
      0.9 + 0.07 * j
    );
  }
}

// A hipped lower roof changes into a gable above the shoulders. Each ruled strip bends
// toward the ridge, while the corners lift slightly at the outer eaves.
function underRoof(u, v, width, depth, eaveY, rise, hasGables) {
  const w = width / 2,
    d = depth / 2,
    gable = hasGables ? 0.48 : 1;
  const hip = Math.min(d * (hasGables ? 0.69 : 0.9), w * 0.62);
  const fromEave = Math.max(0, 1 - Math.abs(v) / d);
  const fromEnd = ((w - Math.abs(u)) * gable) / hip;
  const t = Math.max(0, Math.abs(u) > w - hip ? Math.min(fromEave, fromEnd) : fromEave);
  const halfWidth = w - hip * Math.min(1, t / gable);
  const curl = Math.min(1, Math.abs(u) / halfWidth) ** 5 * Math.min(0.28, d * 0.055) * (1 - t);
  return eaveY + rise * (0.72 * t + 0.28 * t * t) + curl - 0.155;
}
function hipRoof(b, x, z, yaw, width, depth, eaveY, rise, hasGables = true) {
  const p = frame(x, z, yaw),
    w = width / 2,
    d = depth / 2;
  const hip = Math.min(d * (hasGables ? 0.69 : 0.9), w * 0.62);
  const gable = hasGables ? 0.48 : 1;
  const lift = Math.min(0.28, d * 0.055),
    bands = 10,
    along = 12;
  const slope = (t) => eaveY + rise * (0.72 * t + 0.28 * t * t);
  const span = (t) => w - hip * Math.min(1, t / gable);
  const point = (s, t, sign) =>
    p(s * span(t), slope(t) + Math.pow(Math.abs(s), 5) * lift * (1 - t), sign * d * (1 - t));
  for (const sign of [-1, 1]) {
    for (let col = 0; col < along; col++) {
      const s0 = -1 + (2 * col) / along,
        s1 = -1 + (2 * (col + 1)) / along;
      for (let row = 0; row < bands; row++) {
        const t0 = row / bands,
          t1 = (row + 1) / bands;
        const a = point(s0, t0, sign),
          c = point(s1, t0, sign),
          d0 = point(s1, t1, sign),
          e = point(s0, t1, sign);
        b.quad('roof', a, c, d0, e, [
          (s0 * w) / 3,
          (t0 * d) / 1.25,
          (s1 * w) / 3,
          (t0 * d) / 1.25,
          (s1 * w) / 3,
          (t1 * d) / 1.25,
          (s0 * w) / 3,
          (t1 * d) / 1.25,
        ]);
        if (row === 0)
          b.quad('trim', [a[0], a[1] - 0.13, a[2]], [c[0], c[1] - 0.13, c[2]], c, a, quadUV(width / along, 0.24));
      }
    }
  }
  for (const end of [-1, 1]) {
    const endPoint = (s, t) =>
      p(end * span(t), slope(t) + Math.pow(Math.abs(s), 5) * lift * (1 - t), s * d * (1 - t));
    for (let col = 0; col < 8; col++) {
      const s0 = -1 + col / 4,
        s1 = s0 + 0.25;
      for (let row = 0; row < 6; row++) {
        const t0 = (gable * row) / 6,
          t1 = (gable * (row + 1)) / 6;
        const a = endPoint(s0, t0),
          c = endPoint(s1, t0);
        b.quad('roof', a, c, endPoint(s1, t1), endPoint(s0, t1), [
          (s0 * d) / 3,
          (t0 * d) / 1.25,
          (s1 * d) / 3,
          (t0 * d) / 1.25,
          (s1 * d) / 3,
          (t1 * d) / 1.25,
          (s0 * d) / 3,
          (t1 * d) / 1.25,
        ]);
        if (row === 0)
          b.quad('trim', [a[0], a[1] - 0.13, a[2]], [c[0], c[1] - 0.13, c[2]], c, a, quadUV(depth / 8, 0.24));
      }
    }
    if (hasGables) {
      const gx = end * span(1),
        gw = d * (1 - gable);
      const base = slope(gable),
        peak = slope(1);
      b.quad(
        'chalk',
        p(gx, base - 0.03, -gw),
        p(gx, base - 0.03, gw),
        p(gx, peak, 0),
        p(gx, peak, 0),
        quadUV(1, 1)
      );
      b.box('timber', ...p(gx, base + 0.045, 0), 0.15, 0.12, gw * 2 + 0.06, yaw);
      for (let i = -2; i <= 2; i++) {
        const v = (i * gw) / 3,
          h = (peak - base) * (1 - Math.abs(v / gw));
        b.box('timber', ...p(gx + end * 0.023, base + h / 2, v), 0.12, h, 0.09, yaw);
      }
    }
  }
  for (let i = 0; i < 3; i++)
    b.box(
      'trim',
      ...p(0, eaveY + rise + 0.025 + i * 0.055, 0),
      span(1) * 2 + 0.39 - i * 0.07,
      0.065,
      0.38 - i * 0.09,
      yaw,
      1.15
    );
}

function timberBetween(b, a, c, width, depth, kind = 'timber') {
  const origin = new THREE.Vector3(...a),
    end = new THREE.Vector3(...c);
  const delta = end.clone().sub(origin),
    length = delta.length();
  if (length < 0.001) return;
  const side = new THREE.Vector3()
    .crossVectors(delta.normalize(), new THREE.Vector3(0, 1, 0))
    .normalize()
    .multiplyScalar(width / 2);
  const up = new THREE.Vector3()
    .crossVectors(side, delta)
    .normalize()
    .multiplyScalar(depth / 2);
  const corners = (point) =>
    [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ].map(([s, t]) => point.clone().addScaledVector(side, s).addScaledVector(up, t).toArray());
  const left = corners(origin),
    right = corners(end);
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    b.quad(kind, left[i], right[i], right[j], left[j], quadUV(length / 2.7, (i % 2 ? depth : width) / 0.55));
  }
  b.quad(kind, ...left, quadUV(width, depth));
  b.quad(kind, ...right, quadUV(width, depth));
}

function boardFloor(b, x, z, width, depth, level, direction = 0) {
  const p = frame(x, z, direction);
  b.box('underside', x, level - 0.125, z, width, 0.19, depth, direction);
  const files = Math.ceil(depth / 0.195);
  for (let i = 0; i < files; i++) {
    const v = ((i + 0.5) * depth) / files - depth / 2;
    const divisions = Math.max(1, Math.round(width / 3.7));
    const step = width / divisions,
      offset = (i % 2) * step * 0.46;
    for (let j = -1; j < divisions; j++) {
      const left = Math.max(0, j * step + offset),
        right = Math.min(width, (j + 1) * step + offset);
      if (right - left < 0.014) continue;
      b.box(
        'cedar',
        ...p((left + right - width) / 2, level - 0.025, v),
        right - left - 0.006,
        0.05,
        depth / files - 0.005,
        direction,
        0.84 + 0.2 * noise(i * 5 + 19, j + 21)
      );
    }
  }
  for (const end of [-1, 1]) {
    b.box('cedar', ...p(0, level - 0.103, (end * depth) / 2), width, 0.16, 0.05, direction, 0.85);
  }
}

function shoji(b, x, z, yaw, width, base, height) {
  const p = frame(x, z, yaw);
  const bar = (u, y, v, w, h, d, shade = 1) => b.box('cedar', ...p(u, y, v), w, h, d, yaw, shade);
  b.box('paper', ...p(0, base + height / 2, 0), width, height, 0.028, yaw, 0.97);
  const lower = Math.min(0.32, height * 0.16);
  b.box('cedar', ...p(0, base + lower / 2, -0.001), width, lower, 0.035, yaw, 1.08);
  for (const side of [-1, 1]) {
    const face = side * 0.029;
    for (const end of [-1, 1]) {
      bar(end * (width / 2 - 0.018), base + height / 2, face, 0.035, height, 0.036);
      bar(0, base + ((end + 1) * height) / 2, face, width, 0.042, 0.04);
    }
    bar(0, base + lower, face, width, 0.032, 0.024);
    const columns = Math.max(2, Math.round(width / 0.24));
    for (let i = 1; i < columns; i++)
      bar(width * (i / columns - 0.5), base + (height + lower) / 2, face, 0.016, height - lower, 0.024, 1.08);
    const rows = Math.max(4, Math.round(height / 0.28));
    for (let i = 1; i < rows; i++)
      bar(0, base + lower + (i * (height - lower)) / rows, face, width, 0.017, 0.02, 1.08);
  }
}

function floorMats(b, width, depth, z, y) {
  b.box('matEdge', 0, y - 0.028, z, width, 0.04, depth);
  // Every pair of square cells makes one 2:1 tatami. Neighbouring pairs alternate direction.
  const nx = Math.max(2, 2 * Math.round(width / 1.8)),
    nz = Math.max(2, 2 * Math.round(depth / 1.8));
  const dx = width / nx,
    dz = depth / nz;
  for (let i = 0; i < nx; i += 2) {
    for (let k = 0; k < nz; k += 2) {
      const alongX = ((i + k) / 2) % 2 === 0;
      for (let j = 0; j < 2; j++) {
        const x = -width / 2 + dx * (i + (alongX ? 1 : j + 0.5));
        const zz = z - depth / 2 + dz * (k + (alongX ? j + 0.5 : 1));
        const w = dx * (alongX ? 2 : 1),
          d = dz * (alongX ? 1 : 2);
        b.quad(
          'tatami',
          [x - w / 2 + 0.011, y, zz + d / 2 - 0.011],
          [x + w / 2 - 0.011, y, zz + d / 2 - 0.011],
          [x + w / 2 - 0.011, y, zz - d / 2 + 0.011],
          [x - w / 2 + 0.011, y, zz - d / 2 + 0.011],
          alongX ? quadUV(w / 0.5, d / 0.35) : [0, 0, 0, w / 0.35, d / 0.5, w / 0.35, d / 0.5, 0],
          0.95 + 0.075 * noise(i + k, j + 4)
        );
        for (const side of [-1, 1]) {
          if (alongX) b.box('matEdge', x, y + 0.002, zz + side * (d / 2 - 0.023), w, 0.004, 0.044);
          else b.box('matEdge', x + side * (w / 2 - 0.023), y + 0.002, zz, 0.044, 0.004, d);
        }
      }
    }
  }
}

function templeHall(b, temple, veranda, pavilion, garden) {
  const { width, depth, height, roofRise, eaveDepth } = temple;
  const leading = garden.depth / 2 + BORDER,
    front = leading + veranda.depth,
    rear = front + depth;
  const center = (front + rear) / 2,
    level = veranda.height,
    eave = level + height;
  const gardenEdge = garden.width / 2 + BORDER;
  const west = Math.max(gardenEdge, width / 2);
  const connectedDecks = [
    [-gardenEdge, west],
    [-west, -gardenEdge - pavilion.width],
  ];
  for (const [from, to] of connectedDecks) {
    const span = to - from;
    if (span < 0.03) continue;
    boardFloor(b, (from + to) / 2, leading + veranda.depth / 2, span, veranda.depth, level);
    const piles = Math.max(1, Math.ceil(span / 2.85));
    for (let i = 0; i < piles; i++) {
      const x = from + ((i + 0.5) * span) / piles;
      b.box('rock', x, 0.065, leading + 0.18, 0.3, 0.13, 0.33);
      b.box('timber', x, (level - 0.11) / 2, leading + 0.18, 0.17, level - 0.11, 0.17);
    }
  }
  const infill = veranda.depth - pavilion.depth;
  if (infill > 0.01) {
    boardFloor(b, -gardenEdge - pavilion.width / 2, leading + infill / 2, pavilion.width, infill, level);
  }
  const bayCount = Math.max(3, 2 * Math.round((width / 3.55 - 1) / 2) + 1),
    bay = width / bayCount;
  for (let i = 0; i <= bayCount; i++) {
    const x = (i / bayCount - 0.5) * width;
    for (const z of [front, rear]) {
      b.box('rock', x, 0.07, z, 0.38, 0.14, 0.39, 0, 0.9 + noise(i, z) * 0.15);
      b.box('timber', x, (level - 0.11) / 2, z, 0.19, level - 0.11, 0.19);
    }
    for (const z of [front, rear]) {
      b.box('timber', x, (level + eave) / 2, z, 0.19, height, 0.19);
      b.box('cedar', x, eave - 0.32, z, 0.3, 0.1, 0.28, 0, 0.86);
    }
  }
  b.box('underside', 0, level - 0.1, center, width, 0.2, depth);
  floorMats(b, width - 0.1, depth - 0.09, center, level + 0.029);
  const head = level + height * 0.73,
    doorHeight = head - level - 0.1;
  for (const z of [front, rear]) {
    b.box('timber', 0, eave - 0.16, z, width + 0.28, 0.26, 0.23);
    b.box('timber', 0, head, z, width, 0.13, 0.14);
    b.box('chalk', 0, (eave + head) / 2, z, width, eave - head, 0.085);
    for (let i = 0; i <= bayCount; i++)
      b.box('timber', (i / bayCount - 0.5) * width, (eave + head) / 2, z, 0.15, eave - head, 0.18);
  }
  for (let i = 0; i < bayCount; i++) {
    const left = (i / bayCount - 0.5) * width + 0.105,
      right = left + bay - 0.21;
    // Open sliding screens stack at the jamb, leaving all central bays passable.
    const pane = (right - left) / 3;
    if (i !== Math.floor(bayCount / 2)) {
      const sign = i % 2 ? -1 : 1,
        side = sign === 1 ? right : left;
      for (let k = 0; k < 2; k++)
        shoji(b, side - sign * (pane / 2 + k * 0.065), front + k * 0.074, 0, pane, level + 0.055, doorHeight);
    }
    if (i === Math.floor(bayCount / 2)) continue;
    for (let j = 0; j < 3; j++) {
      const x = left + (j + 0.5) * pane;
      b.box('paper', x, level + doorHeight / 2 + 0.055, rear, pane - 0.014, doorHeight, 0.1);
      const x0 = x - pane / 2 + 0.022,
        x1 = x + pane / 2 - 0.022;
      const u0 = (i + j / 3) / bayCount,
        u1 = (i + (j + 1) / 3) / bayCount;
      b.quad(
        'mural',
        [x0, level + 0.07, rear - 0.056],
        [x1, level + 0.07, rear - 0.056],
        [x1, head - 0.07, rear - 0.056],
        [x0, head - 0.07, rear - 0.056],
        [u0, 0, u1, 0, u1, 1, u0, 1]
      );
      b.box('iron', x + pane * 0.32, level + doorHeight * 0.47, rear - 0.066, 0.045, 0.09, 0.018);
      b.box('trim', x + pane / 2 - 0.01, level + doorHeight / 2 + 0.055, rear - 0.026, 0.026, doorHeight, 0.09);
    }
  }
  for (const side of [-1, 1]) {
    const x = (side * width) / 2,
      count = Math.max(3, Math.round(depth / 1.35));
    for (let k = 0; k < count; k++) {
      const z = front + ((k + 0.5) * depth) / count;
      shoji(b, x, z, HALF_PI, depth / count - 0.034, level + 0.04, doorHeight);
    }
    b.box('timber', x, head, center, 0.14, 0.14, depth);
    b.box('chalk', x, (head + eave) / 2, center, 0.13, eave - head, depth);
    b.box('timber', x, eave - 0.18, center, 0.22, 0.21, depth);
  }
  // Exposed structural beams and ceiling plank seams are visible inside the hall.
  b.box('underside', 0, eave + 0.045, center, width, 0.13, depth);
  const ceilingBays = Math.ceil(width / 0.43);
  for (let i = 0; i < ceilingBays; i++)
    b.box(
      'cedar',
      ((i + 0.5) * width) / ceilingBays - width / 2,
      eave - 0.028,
      center,
      width / ceilingBays - 0.012,
      0.028,
      depth,
      0,
      0.76 + 0.1 * noise(i, 5)
    );
  for (let i = 0; i <= bayCount; i++)
    b.box('timber', (i / bayCount - 0.5) * width, eave - 0.11, center, 0.17, 0.21, depth);
  for (let i = 1; i < 4; i++) b.box('timber', 0, eave - 0.14, front + (depth * i) / 4, width, 0.13, 0.12);
  const southLip = leading - 0.31 * eaveDepth,
    northLip = rear + eaveDepth;
  const roofWidth = width + 2 * eaveDepth,
    roofDepth = northLip - southLip,
    roofCenter = (northLip + southLip) / 2;
  const roofY = eave + 0.015,
    rafterCount = Math.ceil(roofWidth / 0.27);
  for (let i = 0; i <= rafterCount; i++) {
    const x = (i / rafterCount - 0.5) * (roofWidth - 0.08);
    if (Math.abs(x) > roofWidth / 2 - Math.min(roofDepth * 0.345, roofWidth * 0.31)) continue;
    for (const [tip, inner] of [
      [southLip + 0.025, front + 0.12],
      [northLip - 0.025, rear - 0.09],
    ]) {
      const y0 = underRoof(x, tip - roofCenter, roofWidth, roofDepth, roofY, roofRise, true);
      const y1 = underRoof(x, inner - roofCenter, roofWidth, roofDepth, roofY, roofRise, true);
      timberBetween(b, [x, y0, tip], [x, y1, inner], 0.068, 0.085, 'cedar');
    }
  }
  // The attic's timber facing closes the shallow gap between the wall plate and the roof.
  const atticTop = (x, z) =>
    Math.max(eave, underRoof(x, z - roofCenter, roofWidth, roofDepth, roofY, roofRise, true) + 0.1);
  const facing = (a, c) =>
    b.quad(
      'underside',
      [a[0], eave - 0.12, a[1]],
      [c[0], eave - 0.12, c[1]],
      [c[0], atticTop(...c), c[1]],
      [a[0], atticTop(...a), a[1]],
      quadUV(0.65, 0.6)
    );
  for (const z of [front, rear]) {
    for (let i = 0; i < 20; i++) facing([width * (i / 20 - 0.5), z], [width * ((i + 1) / 20 - 0.5), z]);
  }
  for (const x of [-width / 2, width / 2]) {
    for (let i = 0; i < 12; i++) facing([x, front + (depth * i) / 12], [x, front + (depth * (i + 1)) / 12]);
  }
  hipRoof(b, 0, roofCenter, 0, roofWidth, roofDepth, roofY, roofRise, true);
}

function passage(b, pavilion, veranda, garden) {
  const { width, depth, height, roofRise } = pavilion;
  const inner = -garden.width / 2 - BORDER,
    centerX = inner - width / 2;
  const north = garden.depth / 2 + BORDER + veranda.depth,
    south = north - depth,
    centerZ = (north + south) / 2;
  const floor = veranda.height,
    top = floor + height;
  boardFloor(b, centerX, centerZ, depth, width, floor, HALF_PI);
  // The passage is an open timber structure. The outer railing stays below the view across the garden.
  const bays = Math.max(2, Math.round(depth / 3.4));
  for (const side of [-1, 1]) {
    const x = centerX + side * (width / 2 - 0.15);
    b.box('timber', x, top - 0.15, centerZ, 0.16, 0.22, depth);
    for (let i = 0; i <= bays; i++) {
      const z = south + 0.16 + ((depth - 0.32) * i) / bays;
      b.box('rock', x, 0.08, z, 0.31, 0.16, 0.32);
      b.box('timber', x, top / 2, z, 0.155, top, 0.155);
      b.box('cedar', x, top - 0.34, z, 0.22, 0.1, 0.25);
    }
    if (side === -1) {
      for (const y of [0.44, 0.73]) b.box('cedar', x, floor + y, centerZ, 0.09, 0.09, depth - 0.24);
      const count = Math.ceil(depth / 0.62);
      for (let i = 0; i < count; i++)
        b.box('timber', x, floor + 0.38, south + ((i + 0.5) * depth) / count, 0.045, 0.72, 0.055);
    }
  }
  for (let i = 0; i <= bays; i++)
    b.box('timber', centerX, top - 0.125, south + 0.16 + ((depth - 0.32) * i) / bays, width, 0.16, 0.16);
  const roofLength = depth + 1.0,
    roofWidth = width + 0.94;
  hipRoof(b, centerX, centerZ, HALF_PI, roofLength, roofWidth, top - 0.035, roofRise, false);
  for (let i = 0; i < Math.ceil(roofLength / 0.27); i++) {
    const z = centerZ - roofLength / 2 + 0.08 + i * 0.27;
    for (const side of [-1, 1]) {
      // Follow the hip at the ends, where a full-height common rafter would break the roof skin.
      for (let k = 0; k < 4; k++) {
        const v0 = ((side * roofWidth) / 2) * (1 - k / 4),
          v1 = ((side * roofWidth) / 2) * (1 - (k + 1) / 4);
        const y0 = underRoof(z - centerZ, v0, roofLength, roofWidth, top - 0.035, roofRise, false);
        const y1 = underRoof(z - centerZ, v1, roofLength, roofWidth, top - 0.035, roofRise, false);
        timberBetween(b, [centerX + v0, y0, z], [centerX + v1, y1, z], 0.055, 0.06, 'cedar');
      }
    }
  }
}

function envoyGate(b, x, z, opening, wall) {
  const yaw = HALF_PI,
    p = frame(x, z, yaw),
    gateWidth = opening + 0.48;
  const h = Math.max(wall.height + 0.48, 2.15);
  const at = (kind, u, y, v, w, height, d, shade = 1) => b.box(kind, ...p(u, y, v), w, height, d, yaw, shade);
  // East-facing karamon, with closely boarded doors and a gently undulating bargeboard.
  for (const end of [-1, 1]) {
    at('rock', (end * opening) / 2, 0.09, 0, 0.36, 0.18, 0.45);
    at('timber', (end * opening) / 2, h * 0.52, 0, 0.21, h, 0.29);
    const leaf = opening / 2 - 0.12;
    for (let i = 0; i < 7; i++)
      at(
        'timber',
        end * (0.015 + ((i + 0.5) * leaf) / 7),
        h * 0.47,
        0,
        leaf / 7 - 0.008,
        h * 0.83,
        0.1,
        0.93 + 0.1 * noise(i, end)
      );
    for (const level of [0.25, 0.69])
      at('iron', (end * opening) / 4, h * level, 0.065, opening * 0.42, 0.073, 0.023);
    at('iron', end * 0.12, h * 0.45, 0.077, 0.078, 0.09, 0.026);
  }
  at('timber', 0, h - 0.13, 0, opening + 0.35, 0.18, 0.34);
  const segments = 22,
    overhang = 0.86;
  const profile = (s) => h + 0.17 + 0.53 * Math.exp(-8 * s * s) + 0.11 * Math.abs(s) ** 4;
  for (let i = 0; i < segments; i++) {
    const s0 = (2 * i) / segments - 1,
      s1 = (2 * (i + 1)) / segments - 1,
      u0 = (s0 * gateWidth) / 2,
      u1 = (s1 * gateWidth) / 2;
    for (const side of [-1, 1]) {
      b.quad(
        'roof',
        p(u0, profile(s0), side * overhang),
        p(u1, profile(s1), side * overhang),
        p(u1, profile(s1) + 0.19, 0),
        p(u0, profile(s0) + 0.19, 0),
        quadUV(gateWidth / segments, 1)
      );
      b.quad(
        'cedar',
        p(u0, profile(s0) - 0.14, side * overhang),
        p(u1, profile(s1) - 0.14, side * overhang),
        p(u1, profile(s1), side * overhang),
        p(u0, profile(s0), side * overhang),
        quadUV(gateWidth / segments, 0.38)
      );
    }
  }
}

export function createArchitecture(config) {
  const wall = { ...architectureDefaults.wall, ...config.wall };
  const temple = { ...architectureDefaults.temple, ...config.temple };
  const veranda = { ...architectureDefaults.veranda, ...config.veranda };
  const pavilion = { ...architectureDefaults.pavilion, ...config.pavilion };
  const garden = config.garden;
  const b = new Joinery(makeMaterials(wall.pattern));
  const x = garden.width / 2 + BORDER + wall.thickness / 2,
    z = garden.depth / 2 + BORDER + wall.thickness / 2;
  earthWall(b, 0, -z, 2 * x + wall.thickness, 0, wall);
  earthWall(b, x, 0, 2 * z, HALF_PI, wall);
  // The eastern boundary jogs around the open passage. The envoy gate sits on its outer wall.
  const east = -x - pavilion.width;
  const north = garden.depth / 2 + BORDER + veranda.depth;
  const south = Math.min(-z, north - pavilion.depth - wall.thickness / 2 - 0.36);
  earthWall(b, (east - x) / 2, south, pavilion.width, 0, wall);
  earthWall(b, -x, (south - z) / 2, -z - south, HALF_PI, wall);
  const gateWidth = Math.min(2.55, garden.depth * 0.28);
  const gateZ = south + z * 0.56,
    lower = gateZ - gateWidth / 2,
    upper = gateZ + gateWidth / 2;
  earthWall(b, east, (lower + south) / 2, lower - south, HALF_PI, wall);
  earthWall(b, east, (upper + north) / 2, north - upper, HALF_PI, wall);
  envoyGate(b, east, gateZ, gateWidth, wall);
  templeHall(b, temple, veranda, pavilion, garden);
  passage(b, pavilion, veranda, garden);
  return b.finish();
}

export { Joinery, boardFloor, hipRoof, makeMaterials, noise, shoji, texture, timberBetween };
