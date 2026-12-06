import * as THREE from 'three';
import { Joinery, makeMaterials, noise, texture, timberBetween } from '../ryoan-ji/architecture.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const GRADE = 0.055;
const UV = [0, 0, 1, 0, 1, 1, 0, 1];
const floorPlan = (config) => {
  const t = config.teahouse ?? { width: 4.7, depth: 4.2, eaveHeight: 2.17 };
  const x = -1.35,
    z = -1.54,
    front = z + t.depth / 2,
    door = x + t.width * 0.29;
  return {
    ...t,
    x,
    z,
    front,
    door,
    path: [
      [6.14, 2.4],
      [4.9, 2.4],
      [4.1, 2.88],
      [3.0, 3.78],
      [1.65, 4.03],
      [0.57, 3.54],
      [0.82, 2.82],
      [door + 0.26, front + 1.22],
      [door, front + 0.55],
    ],
  };
};
export function toyoStation(config, layout, aspect = 1.6) {
  const t = floorPlan(config),
    { x, z } = layout.toyo;
  const feet = V(x + 1.43, GRADE, z + 4.45);
  return {
    feet,
    eye: feet.clone().add(V(0, 1.55, 0)),
    target: V(x + t.x - 0.1, t.eaveHeight * 0.51, z + t.z + 0.32),
    fov: aspect < 1 ? 73 : 54,
  };
}
function distanceToPath(x, z, points) {
  let closest = Infinity;
  for (let i = 1; i < points.length; i++) {
    const [a, b] = points[i - 1],
      [c, d] = points[i],
      dx = c - a,
      dz = d - b;
    const t = Math.max(0, Math.min(1, ((x - a) * dx + (z - b) * dz) / (dx * dx + dz * dz)));
    closest = Math.min(closest, Math.hypot(x - a - dx * t, z - b - dz * t));
  }
  return closest;
}
export function toyoWalkHeight(x, z, config, layout) {
  const t = floorPlan(config),
    court = layout.toyo,
    localX = x - court.x,
    localZ = z - court.z;
  if (Math.abs(localX) > court.width / 2 + 0.08 || Math.abs(localZ) > court.depth / 2 + 0.08) return null;
  return distanceToPath(localX, localZ, t.path) < 0.79 ? GRADE : null;
}

const TAU = 2 * Math.PI;
function tube(b, start, end, radius, endRadius, kind, sides = 8) {
  const dir = V(...end)
    .sub(V(...start))
    .normalize();
  const side = dir
    .clone()
    .cross(Math.abs(dir.y) > 0.9 ? V(0, 0, 1) : V(0, 1, 0))
    .normalize();
  const up = dir.clone().cross(side).normalize();
  const ring = (p, r, a) =>
    V(...p)
      .addScaledVector(side, r * Math.cos(a))
      .addScaledVector(up, r * Math.sin(a))
      .toArray();
  for (let i = 0; i < sides; i++) {
    const a = (TAU * i) / sides,
      c = (TAU * (i + 1)) / sides;
    const l = ring(start, radius, a),
      r = ring(start, radius, c),
      lt = ring(end, endRadius, a),
      rt = ring(end, endRadius, c);
    b.quad(kind, l, r, rt, lt, UV, 0.92 + 0.08 * Math.cos(a));
    b.quad(kind, end, lt, rt, end, UV);
  }
}

// Quarter-split vertical slats, half-round cross bars, dark palm knots, top coping.
// The temple locates this enclosure on the tea room's west side.
function bambooFence(b, ax, az, cx, cz, height) {
  const dx = cx - ax,
    dz = cz - az,
    span = Math.hypot(dx, dz),
    nx = -dz / span,
    nz = dx / span;
  const p = (s, y, offset) => [ax + s * dx + nx * offset, y, az + s * dz + nz * offset];
  const count = Math.ceil(span / 0.053),
    panels = Math.ceil(span / 1.58);
  for (let i = 0; i < count; i++) {
    const a = i / count,
      c = (i + 0.992) / count,
      m = (a + c) / 2,
      tone = 0.71 + 0.24 * noise(71, i + span);
    b.quad(
      'reed',
      p(a, 0.025, 0),
      p(m, 0.025, 0.012),
      p(m, height, 0.012),
      p(a, height, 0),
      [0, 0, 0.5, 0, 0.5, 1, 0, 1],
      tone,
    );
    b.quad(
      'reed',
      p(m, 0.025, 0.012),
      p(c, 0.025, 0),
      p(c, height, 0),
      p(m, height, 0.012),
      [0.5, 0, 1, 0, 1, 1, 0.5, 1],
      tone,
    );
  }
  for (let j = 0; j <= panels; j++)
    tube(b, p(j / panels, 0, -0.03), p(j / panels, height + 0.09, -0.03), 0.067, 0.065, 'cedar');
  for (const y of [0.23, height * 0.45, height * 0.77, height + 0.018]) {
    tube(b, p(0, y, 0.043), p(1, y, 0.043), 0.036, 0.036, 'rail');
    for (let j = 1; j < Math.ceil(span / 0.4); j++) {
      const t = (j * 0.4) / span;
      for (const sign of [-1, 1])
        tube(
          b,
          p(t + (sign * 0.021) / span, y - 0.046, 0.072),
          p(t - (sign * 0.021) / span, y + 0.046, 0.079),
          0.009,
          0.009,
          'cord',
          4,
        );
    }
  }
}
function gabledRoof(b, x, z, w, d, eave, rise, apex) {
  const front = z + d / 2,
    back = z - d / 2,
    ridge = x + apex;
  for (const side of [-1, 1]) {
    const edge = x + (side * w) / 2;
    for (let i = 0; i < 4; i++) {
      const height = (t) => eave + rise * (0.91 * t + 0.09 * t * t);
      const t = i / 4,
        t1 = (i + 1) / 4,
        a = edge + (ridge - edge) * t,
        c = edge + (ridge - edge) * t1;
      b.quad(
        'teaRoof',
        [a, height(t), front],
        [a, height(t), back],
        [c, height(t1), back],
        [c, height(t1), front],
        [0, t * w * 0.5, d / 2.2, t * w * 0.5, d / 2.2, t1 * w * 0.5, 0, t1 * w * 0.5],
      );
      for (const end of [front, back])
        b.quad(
          'trim',
          [a, height(t) - 0.075, end],
          [c, height(t1) - 0.075, end],
          [c, height(t1), end],
          [a, height(t), end],
          UV,
        );
    }
    b.box('trim', edge, eave - 0.044, z, 0.065, 0.083, d);
  }
  b.box('teaRoof', ridge, eave + rise + 0.035, z, 0.17, 0.075, d + 0.09);
}
function lattice(b, x, y, z, w, h, yaw, kind = 'cedar', verticalOnly = false) {
  const c = Math.cos(yaw),
    s = Math.sin(yaw);
  const p = (dx, yy, dz) => [x + c * dx + s * dz, yy, z - s * dx + c * dz];
  b.box('paper', ...p(0, y, -0.023), w, h, 0.035, yaw, 0.78);
  for (const sign of [-1, 1]) {
    b.box('timber', ...p((sign * w) / 2, y, 0.013), 0.039, h + 0.03, 0.055, yaw);
    b.box('timber', ...p(0, y + (sign * h) / 2, 0.013), w + 0.04, 0.04, 0.055, yaw);
  }
  const n = Math.ceil(w / (verticalOnly ? 0.12 : 0.095)),
    m = Math.ceil(h / 0.095);
  for (let i = 1; i < n; i++) b.box(kind, ...p(w * (i / n - 0.5), y, 0.018), 0.021, h, 0.028, yaw);
  if (!verticalOnly)
    for (let i = 1; i < m; i++) b.box(kind, ...p(0, y + h * (i / m - 0.5), 0.022), w, 0.024, 0.028, yaw);
}
function teaRoom(b, t) {
  const w = t.width * 0.77,
    d = t.depth,
    h = t.eaveHeight,
    x = t.x + t.width * 0.115,
    z = t.z,
    front = t.front,
    back = z - d / 2;
  const floor = 0.29,
    ridge = x - w * 0.16,
    rise = 0.82 * (h / 2.17);
  b.box('underside', x, floor * 0.53, z, w, floor * 0.86, d);
  // Two full mats and a three-quarter daime are visible obliquely through the low opening.
  const matLength = Math.min(1.78, w * 0.605),
    matWidth = matLength / 2,
    right = x + w / 2 - 0.065,
    insideFront = front - 0.068;
  for (let i = 0; i < 3; i++) {
    const len = i === 2 ? matLength * 0.75 : matLength,
      xx = right - (i + 0.5) * matWidth,
      zz = insideFront - len / 2;
    b.box('matEdge', xx, floor - 0.025, zz, matWidth, 0.043, len, 0, 0.68);
    b.quad(
      'tatami',
      [xx - matWidth / 2 + 0.026, floor, zz + len / 2 - 0.014],
      [xx + matWidth / 2 - 0.026, floor, zz + len / 2 - 0.014],
      [xx + matWidth / 2 - 0.026, floor, zz - len / 2 + 0.014],
      [xx - matWidth / 2 + 0.026, floor, zz - len / 2 + 0.014],
      [0, 0, 0, 2, 4, 2, 4, 0],
      0.46 - 0.035 * i,
    );
  }
  b.box(
    'alcove',
    right - matWidth * 1.5,
    (h + floor) / 2,
    insideFront - matLength - 0.06,
    matWidth * 3,
    h - floor,
    0.075,
  );
  b.box(
    'alcove',
    right - matWidth * 3,
    floor + h * 0.39,
    insideFront - matLength * 0.5,
    0.075,
    h * 0.78,
    matLength,
  );
  b.box(
    'underside',
    right - matWidth * 1.5,
    h - 0.045,
    insideFront - matLength * 0.5,
    matWidth * 3,
    0.085,
    matLength,
  );
  lattice(
    b,
    right - matWidth * 1.9,
    floor + 0.85,
    insideFront - matLength - 0.006,
    0.61,
    0.84,
    0,
    'timber',
    true,
  );
  const door = t.door,
    doorW = 0.69,
    doorH = 0.69;
  // The small low doorway opens a view across the tatami from the entrance stone.
  for (const [left, right] of [
    [x - w / 2, door - doorW / 2],
    [door + doorW / 2, x + w / 2],
  ]) {
    b.box('clay', (left + right) / 2, (floor + h) / 2, front, right - left, h - floor, 0.11);
  }
  b.box('clay', door, (h + floor + doorH) / 2, front, doorW, h - floor - doorH, 0.11);
  b.box('timber', door, floor + 0.012, front, doorW + 0.12, 0.067, 0.16);
  for (const side of [-1, 1])
    b.box('cedar', door + (side * doorW) / 2, floor + doorH / 2, front + 0.018, 0.056, doorH + 0.06, 0.14);
  b.box('timber', door, floor + doorH + 0.022, front + 0.032, doorW + 0.14, 0.052, 0.19);
  // The plank shutter slides onto the adjoining wall. Lattice light sits above the entrance.
  const shutterW = Math.min(0.71, w * 0.28);
  b.box(
    'cedar',
    door - doorW / 2 - shutterW / 2 - 0.025,
    floor + doorH / 2,
    front + 0.085,
    shutterW,
    doorH,
    0.043,
  );
  for (let j = 0; j < 4; j++)
    b.box(
      'timber',
      door - doorW / 2 - 0.03 - (shutterW * (j + 0.5)) / 4,
      floor + doorH / 2,
      front + 0.108,
      0.009,
      doorH,
      0.012,
    );
  lattice(b, door, floor + doorH + 0.39, front + 0.073, doorW + 0.09, 0.65, 0);
  for (const sign of [-1, 1]) {
    b.box('clay', x + (sign * w) / 2, (floor + h) / 2, z, 0.12, h - floor, d);
    b.box('timber', x + (sign * w) / 2, floor * 0.64, z, 0.14, 0.17, d);
    for (const zz of [front, back]) {
      tube(b, [x + (sign * w) / 2, 0.05, zz], [x + (sign * w) / 2, h, zz], 0.065, 0.058, 'timber');
    }
  }
  lattice(b, x + w / 2 + 0.065, floor + h * 0.56, z + 0.04, d * 0.39, h * 0.5, Math.PI / 2, 'rail', true);
  b.box('clay', x, (floor + h) / 2, back, w, h - floor, 0.12);
  for (const zz of [front, back]) {
    for (const side of [-1, 1]) {
      const wallX = x + (side * w) / 2,
        roofEdge = x + (side * (w + 0.87)) / 2;
      const progress = (wallX - roofEdge) / (ridge - roofEdge),
        shoulder = h + 0.13 + rise * (0.91 * progress + 0.09 * progress * progress) - 0.018;
      b.quad(
        'clay',
        [wallX, h - 0.04, zz],
        [ridge, h - 0.04, zz],
        [ridge, h + rise + 0.12, zz],
        [wallX, shoulder, zz],
        UV,
      );
      if (zz === front) b.box('clay', wallX, (shoulder + h - 0.02) / 2, z, 0.12, shoulder - h + 0.02, d);
    }
    tube(b, [ridge, h - 0.03, zz], [ridge, h + rise + 0.13, zz], 0.053, 0.043, 'timber');
    b.box('timber', x, h - 0.018, zz, w + 0.12, 0.1, 0.12);
    for (const offset of [-w * 0.36, 0, w * 0.26]) {
      const side = offset + x < ridge ? -1 : 1,
        limit = x + (side * w) / 2;
      const y = h + rise * (1 - Math.abs((x + offset - ridge) / (limit - ridge)));
      tube(b, [x + offset, y, zz - 0.37], [x + offset, y, zz + 0.39], 0.063, 0.056, 'cedar');
    }
  }
  gabledRoof(b, x, z, w + 0.87, d + 0.77, h + 0.13, rise, ridge - x);

  // Lower gable on the service wing and the independent shed eave over the guest's entrance.
  const wingW = t.width * 0.31,
    wx = x - w / 2 - wingW * 0.44,
    wz = z - 0.31,
    wingH = h * 0.865;
  b.box('clay', wx, (wingH + 0.12) / 2, wz, wingW, wingH - 0.12, d * 0.8);
  b.box('timber', wx, 0.2, wz, wingW + 0.04, 0.21, d * 0.81);
  for (const sign of [-1, 1])
    tube(
      b,
      [wx + (sign * wingW) / 2, 0.045, wz + d * 0.4],
      [wx + (sign * wingW) / 2, wingH, wz + d * 0.4],
      0.054,
      0.046,
      'timber',
    );
  lattice(b, wx, 1.08, wz + d * 0.4 + 0.061, wingW * 0.4, 0.54, 0, 'trim');
  for (const zz of [wz - d * 0.4, wz + d * 0.4])
    b.quad(
      'clay',
      [wx - wingW / 2, wingH, zz],
      [wx + wingW / 2, wingH, zz],
      [wx, wingH + 0.39, zz],
      [wx, wingH + 0.39, zz],
      UV,
    );
  gabledRoof(b, wx, wz, wingW + 0.64, d * 0.8 + 0.65, wingH + 0.02, 0.46, 0);
  const outer = front + 0.91,
    lip = h * 0.8;
  b.quad(
    'teaRoof',
    [x - w * 0.53, lip, outer],
    [x + w * 0.53, lip, outer],
    [x + w * 0.53, h * 0.99, front - 0.04],
    [x - w * 0.53, h * 0.99, front - 0.04],
    [0, 0, w / 2.2, 0, w / 2.2, 1.05, 0, 1.05],
  );
  tube(b, [x - w * 0.54, lip - 0.035, outer], [x + w * 0.54, lip - 0.035, outer], 0.048, 0.043, 'rail');
  const awningPost = x - w * 0.48;
  tube(b, [awningPost, 0.041, outer - 0.04], [awningPost, lip, outer - 0.04], 0.046, 0.038, 'rail');
  for (const y of [lip * 0.33, lip * 0.73]) b.box('cord', awningPost, y, outer - 0.04, 0.09, 0.019, 0.09);
  timberBetween(
    b,
    [x + w * 0.47, h * 0.68, front],
    [x + w * 0.47, lip - 0.034, outer - 0.12],
    0.067,
    0.059,
    'cedar',
  );
  for (let i = 0; i < 8; i++)
    timberBetween(
      b,
      [x + w * (i / 7 - 0.5), lip - 0.043, outer],
      [x + w * (i / 7 - 0.5), h * 0.972, front],
      0.045,
      0.035,
      'cedar',
    );
}

export function createToyo(config, layout) {
  const materials = teaMaterials(),
    b = new Joinery(materials),
    t = floorPlan(config);
  teaRoom(b, t);
  roji(b, t);
  const result = b.finish();
  result.position.set(layout.toyo.x, 0, layout.toyo.z);
  result.name = 'Tōyōbō tea room and roji';
  const monument = new Joinery(materials);
  teaMemorial(monument);
  const slab = monument.finish();
  slab.position.set(
    layout.sanmon.x + layout.sanmon.width * 0.92 - layout.toyo.x,
    0,
    layout.sanmon.z - 5.1 - layout.toyo.z,
  );
  slab.name = 'Eisai tea monument and tea planting';
  result.add(slab);
  return result;
}
export { createToyo as createTeahouse };

function stone(b, x, y, z, rx, h, rz, seed, kind = 'granite') {
  const n = 12,
    rings = [];
  for (const [level, spread] of [
    [0, 0.84],
    [0.4, 1],
    [0.86, 0.89],
    [1, 0.52],
  ]) {
    const ring = [];
    for (let i = 0; i < n; i++) {
      const a = (i * TAU) / n + noise(seed, i) * 0.19,
        s = spread * (0.85 + 0.24 * noise(seed + 19, i));
      ring.push([
        x + Math.cos(a) * rx * s,
        y + h * (level + 0.055 * noise(i + 54, seed)),
        z + Math.sin(a) * rz * s,
      ]);
    }
    rings.push(ring);
  }
  const uv = (points) => points.flatMap((p) => [p[0] * 1.7, p[2] * 1.7]);
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    for (let k = 0; k < rings.length - 1; k++) {
      const points = [rings[k][i], rings[k][j], rings[k + 1][j], rings[k + 1][i]];
      b.quad(kind, ...points, uv(points), 0.86 + 0.11 * noise(i, seed));
    }
    const crown = [x, y + h * 1.05, z],
      cap = [rings[3][i], rings[3][j], crown, crown];
    b.quad(kind, ...cap, uv(cap));
  }
}
function teaBush(b, x, z, size, seed, clipped = false) {
  for (let j = 0; j < 11; j++) {
    const a = (TAU * j) / 11 + noise(seed, j) * 0.4,
      dx = Math.cos(a),
      dz = Math.sin(a);
    const h = size * (clipped ? 0.56 + 0.14 * noise(j + 25, seed) : 0.35 + 0.49 * noise(j + 25, seed));
    const spread = size * (0.46 + 0.2 * noise(j, seed + 91));
    tube(b, [x, 0.035, z], [x + spread * dx, h, z + spread * dz], size * 0.011, size * 0.005, 'bark', 5);
    for (let k = 0; k < 11; k++) {
      const t = 0.16 + 0.082 * k,
        px = x + spread * dx * t,
        pz = z + spread * dz * t,
        py = 0.03 + h * t;
      const angle = a + (k % 2 ? 1 : -1) * (0.5 + noise(k + 8, j + seed) * 0.68);
      const vx = Math.cos(angle),
        vz = Math.sin(angle),
        len = size * (0.15 + 0.13 * noise(k + 341, j)),
        w = len * 0.22;
      const start = [px, py, pz],
        end = [px + vx * len, py + 0.14 * len, pz + vz * len],
        mid = [px + vx * len * 0.5, py + 0.2 * len, pz + vz * len * 0.5];
      const light = 0.67 + 0.43 * noise(j + 99, k + seed);
      b.quad('leaves', start, [mid[0] - w * vz, mid[1] - 0.015 * size, mid[2] + w * vx], end, mid, UV, light);
      b.quad(
        'leaves',
        start,
        mid,
        end,
        [mid[0] + w * vz, mid[1] - 0.02 * size, mid[2] - w * vx],
        UV,
        light * 0.83,
      );
    }
  }
}
function roji(b, t) {
  b.quad(
    'mossGround',
    [-6, -0.013, 6],
    [6, -0.013, 6],
    [6, -0.013, -6],
    [-6, -0.013, -6],
    [0, 0, 4, 0, 4, 4, 0, 4],
  );
  bambooFence(b, -5.84, 5.65, -5.84, -5.84, 1.46);
  bambooFence(b, -5.84, -5.84, 5.73, -5.84, 1.29);
  bambooFence(b, 5.82, -5.84, 5.82, 0.95, 1.12);
  // A simple bamboo gateway leaves the gallery approach open to the stepping stones.
  for (const z of [1.37, 3.45]) tube(b, [5.81, 0, z], [5.81, 2.1, z], 0.059, 0.053, 'rail');
  tube(b, [5.81, 2.03, 1.09], [5.81, 2.03, 3.71], 0.066, 0.059, 'rail');
  let count = 0;
  for (let i = 1; i < t.path.length; i++) {
    const [a, z] = t.path[i - 1],
      [c, v] = t.path[i],
      d = Math.hypot(c - a, v - z),
      steps = Math.max(1, Math.round(d / 0.55));
    for (let j = 0; j < steps; j++) {
      const f = (j + 0.5) / steps,
        stagger = (count % 2 === 0 ? 1 : -1) * takeNoise(count, 39, 0.035, 0.12);
      stone(
        b,
        a + (c - a) * f + ((v - z) * stagger) / d,
        -0.015,
        z + (v - z) * f - ((c - a) * stagger) / d,
        count % 5 === 0 ? 0.36 : 0.24 + 0.07 * noise(count, 75),
        0.079 + 0.042 * noise(count, 14),
        0.24 + 0.075 * noise(count, 51),
        count + 742,
      );
      count++;
    }
  }
  stone(b, t.door, -0.02, t.front + 0.45, 0.39, 0.23, 0.33, 229);
  stone(b, t.door + 0.31, -0.012, t.front + 0.88, 0.3, 0.12, 0.23, 920);
  // A sheltered waiting seat, with a cedar slab and rustic uprights on stone pads.
  const benchX = -4.96,
    benchZ = 3.09;
  b.box('cedar', benchX, 0.42, benchZ, 0.49, 0.105, 1.84);
  for (const v of [-0.68, 0.68]) {
    stone(b, benchX, 0, benchZ + v, 0.22, 0.13, 0.22, 69 + Math.round(v * 20));
    b.box('timber', benchX, 0.24, benchZ + v, 0.13, 0.34, 0.13);
    tube(b, [benchX - 0.22, 0.03, benchZ + v], [benchX - 0.22, 1.89, benchZ + v], 0.047, 0.042, 'cedar');
  }
  b.quad(
    'teaRoof',
    [benchX + 0.47, 1.72, benchZ - 0.99],
    [benchX + 0.47, 1.72, benchZ + 0.99],
    [benchX - 0.55, 1.96, benchZ + 0.99],
    [benchX - 0.55, 1.96, benchZ - 0.99],
    UV,
  );
  for (const [x, z, h] of [
    [-3.92, 0.95, 0.96],
    [-2.41, 1.61, 0.69],
    [-1.67, 1.61, 0.57],
    [-0.94, 1.77, 0.47],
    [-3.64, 1.79, 0.7],
    [-3.37, 2.63, 0.74],
    [-2.33, 2.82, 0.43],
    [2.94, 0.28, 0.9],
    [3.28, -0.79, 0.77],
    [4.63, 0.75, 0.68],
    [4.98, 0.34, 0.7],
    [3.31, 5.17, 0.69],
    [-0.66, 5.02, 0.76],
    [-2.46, 4.62, 0.67],
    [-4.64, -3.28, 0.93],
    [2.51, -4.47, 0.77],
  ]) {
    teaBush(b, x, z, h, Math.floor((x + 6) * 61 + (z + 6) * 37));
  }
  for (let i = 0; i < 35; i++) {
    const x = 11.6 * (noise(i, 318) - 0.5),
      z = 11.2 * (noise(i + 257, 46) - 0.5);
    if (
      distanceToPath(x, z, t.path) < 0.72 ||
      (Math.abs(x - t.x) < t.width * 0.6 && Math.abs(z - t.z) < t.depth * 0.6)
    )
      continue;
    const size = 0.14 + noise(i, 319) * 0.26;
    stone(b, x, -0.028, z, size, size * 0.4, size * 0.79, 190 + i, i % 3 ? 'softMoss' : 'granite');
  }
}
const takeNoise = (a, b, low, high) => low + (high - low) * noise(a, b);
function monumentFace() {
  if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas');
  cv.width = 384;
  cv.height = 512;
  const ctx = cv.getContext('2d'),
    pixels = ctx.createImageData(cv.width, cv.height);
  for (let y = 0; y < cv.height; y++)
    for (let x = 0; x < cv.width; x++) {
      const i = (y * cv.width + x) * 4,
        vein = Math.abs(Math.sin(x / 45 + noise(x / 96, y / 74) * 3));
      const n =
        21 * (noise(x + 11, y) - 0.5) +
        13 * noise(x / 17, y / 30) +
        15 * noise(x / 60, y / 110) -
        13 * (1 - Math.min(1, vein * 6));
      pixels.data[i] = 95 + n;
      pixels.data[i + 1] = 101 + n;
      pixels.data[i + 2] = 91 + n;
      pixels.data[i + 3] = 255;
    }
  ctx.putImageData(pixels, 0, 0);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  function textVertical(chars, x, y, size, spacing) {
    ctx.font = `${size}px "Yu Mincho", "Hiragino Mincho ProN", "Noto Serif CJK JP", serif`;
    [...chars].forEach((ch, i) => {
      ctx.fillStyle = '#989d8c';
      ctx.fillText(ch, x + 1.3, y + 1.8 + i * spacing);
      ctx.fillStyle = '#393e36';
      ctx.fillText(ch, x, y + i * spacing);
    });
  }
  textVertical('茶碑', 182, 175, 77, 108);
  textVertical('榮西禪師', 255, 140, 26, 33);
  const map = new THREE.CanvasTexture(cv);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}
function teaMemorial(b) {
  // The official map places the inscribed stone near Sanmon, and the tea planting to its east.
  b.box('granite', 0, 0.15, 0, 2.48, 0.3, 1.59);
  const verts = [
    [-0.72, 0],
    [0.67, 0],
    [0.75, 0.43],
    [0.62, 1.55],
    [0.49, 1.99],
    [0.09, 2.24],
    [-0.3, 2.16],
    [-0.52, 1.94],
    [-0.68, 1.53],
    [-0.81, 0.55],
  ];
  const front = verts.map(([x, y]) => [x, 0.3 + y, 0.15 + 0.035 * noise(x * 23, y + 72)]),
    back = verts.map(([x, y]) => [x * 0.94, 0.3 + y, -0.23]);
  const ct = [-0.017, 1.44, 0.194],
    cb = [-0.017, 1.44, -0.24],
    uv = (p) => [0.5 + p[0] / 1.67, (p[1] - 0.3) / 2.25];
  for (let i = 0; i < front.length; i++) {
    const j = (i + 1) % front.length,
      face = [front[i], front[j], ct, ct];
    b.quad('inscribed', ...face, face.flatMap(uv));
    b.quad('granite', back[j], back[i], cb, cb, UV);
    b.quad('granite', front[i], back[i], back[j], front[j], UV, 0.86 + 0.1 * noise(i, 75));
  }
  for (let row = 0; row < 3; row++) {
    for (let i = 0; i < 7; i++)
      teaBush(b, 1.22 + row * 0.86, -2.09 + i * 0.63, 0.76 + (i % 3) * 0.035, row * 63 + i, true);
  }
}
function teaMaterials() {
  const materials = makeMaterials('plain');
  const material = (color, map) =>
    new THREE.MeshStandardMaterial({
      color,
      ...(map ? { map } : {}),
      vertexColors: true,
      side: THREE.DoubleSide,
      roughness: 0.88,
    });
  const plaster = texture('toyo-plaster', 192, 192, (u, v, x, y) => {
    const n = 7 * (noise(u * 14, v * 17) - 0.5) + 7 * (noise(x, y) - 0.5);
    return [174 + n, 154 + n, 107 + n];
  });
  const slate = texture('toyo-slate', 384, 192, (u, v, x, y) => {
    const s = (v * 21) % 1;
    const n = 9 * noise(x, y) + 9 * noise(u * 17, v * 23) - 18 * (1 - Math.min(1, s * 12));
    return [73 + n, 77 + n, 73 + n];
  });
  const granite = texture('toyo-granite', 192, 192, (u, v, x, y) => {
    const n = (noise(x + 178, y) - 0.5) * 32 + noise(u * 7, v * 13) * 15 + noise(u * 30, v * 36) * 11;
    return [108 + n, 114 + n, 104 + n];
  });
  const moss = texture('toyo-moss', 384, 384, (u, v, x, y) => {
    const n = 25 * (noise(u * 8, v * 9) - 0.5) + 25 * noise(u * 28, v * 31) + 30 * noise(x, y);
    return [62 + n, 72 + n, 39 + n * 0.68];
  });
  const reeds = texture('toyo-reed', 128, 192, (u, v, x, y) => {
    const node = Math.max(0, 1 - Math.abs(((v * 4.4) % 1) - 0.48) * 33);
    const n = 6 * (noise(x, y) - 0.5) + 7 * (noise(u * 8, v * 7) - 0.5) - 13 * node;
    return [164 + n, 147 + n, 99 + n];
  });
  Object.assign(materials, {
    clay: material(0xffffff, plaster),
    alcove: material(0x72664a),
    teaRoof: material(0xffffff, slate),
    granite: material(0xffffff, granite),
    softMoss: material(0xd7ddbd, moss),
    mossGround: material(0xffffff, moss),
    reed: material(0xffffff, reeds),
    rail: material(0xb7a67e),
    cord: material(0x403d31),
    bark: material(0x62583f),
    leaves: material(0x536f3e),
    inscribed: material(0xffffff, monumentFace() ?? granite),
  });
  return materials;
}
