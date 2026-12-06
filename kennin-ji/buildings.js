import * as THREE from 'three';
import {
  Joinery,
  boardFloor,
  hipRoof,
  makeMaterials,
  noise,
  shoji,
  texture,
  timberBetween,
} from '../ryoan-ji/architecture.js';

const TAU = Math.PI * 2;
const uv = [0, 0, 1, 0, 1, 1, 0, 1];
export function kenninjiMaterials() {
  const m = makeMaterials('plain');
  m.cedar.color.set('#aa9580');
  m.timber.color.set('#796b59');
  m.trim.color.set('#605447');
  m.chalk.color.set('#dbd9c9');
  m.paper.color.set('#dfddd0');
  m.wellstone = new THREE.MeshStandardMaterial({
    map: texture('kennin-well', 192, 128, (x, y, i, j) => {
      const n = noise(x * 14, y * 21) * 27 + noise(i * 2, j * 2) * 20;
      return [91 + n, 99 + n, 80 + n];
    }),
    roughness: 1,
    vertexColors: true,
  });
  m.tiles = new THREE.MeshStandardMaterial({
    map: texture('kennin-kawara', 512, 256, (x, y, i, j) => {
      const wave = (x * 11) % 1,
        edge = (y * 5.0 + 0.02 * Math.sin(x * 40)) % 1;
      const roll = Math.exp(-Math.pow((wave - 0.18) / 0.19, 2)),
        lip = Math.exp(-Math.pow(edge / 0.079, 2));
      const val =
        71 +
        roll * 25 +
        9 * Math.cos(wave * TAU) * roll -
        lip * 23 +
        noise(i * 0.45, j * 0.54) * 8 +
        noise(x * 26, y * 25) * 8;
      return [val * 0.96, val, val * 1.035];
    }),
    roughness: 0.85,
    vertexColors: true,
    side: THREE.DoubleSide,
  });
  m.paint = new THREE.MeshStandardMaterial({
    map: texture('kennin-indigo', 768, 256, (x, y, i, j) => {
      const n = noise(i, j),
        mist = noise(x * 5.7, y * 8.2);
      let k = 0;
      for (let r = 0; r < 4; r++) {
        const mountain =
          0.18 +
          r * 0.15 +
          Math.sin(x * TAU * (r + 1.7) + 2 * r) * (0.05 + r * 0.018) +
          noise(x * (6 + r * 3), r * 25) * 0.15;
        k += (1 - THREE.MathUtils.smoothstep(y, mountain - 0.07, mountain + 0.011)) * (0.17 - r * 0.023);
      }
      const v = 1 - k;
      return [
        17 + v * 40 + n * 7 + mist * 11,
        43 + v * 45 + n * 7 + mist * 15,
        57 + v * 47 + n * 5 + mist * 18,
      ];
    }),
    roughness: 0.96,
    side: THREE.DoubleSide,
    vertexColors: true,
  });
  m.warmGold = new THREE.MeshStandardMaterial({
    color: '#ac924e',
    metalness: 0.36,
    roughness: 0.55,
    vertexColors: true,
    side: THREE.DoubleSide,
  });
  return m;
}
function tiledRoof(builder, rc, x, z, yaw, w, d, h, rise, gable = true) {
  hipRoof(rc, x, z, yaw, w, d, h, rise, gable);
  if (d < 1.1 || w < 1.8) return;
  const p = (u, v, y) => [
    x + u * Math.cos(yaw) + v * Math.sin(yaw),
    y,
    z - u * Math.sin(yaw) + v * Math.cos(yaw),
  ];
  const reach = Math.min(0.2 * d, 1.35),
    lift = Math.min(0.18 * rise, 0.72),
    top = h - 0.115;
  for (const side of [-1, 1]) {
    for (const depthAxis of [true, false]) {
      const span = (depthAxis ? w : d) / 2,
        edge = (depthAxis ? d : w) / 2;
      const pt = (u, v, y) => (depthAxis ? p(u, side * v, y) : p(side * v, u, y));
      builder.quad(
        'underside',
        pt(-span, edge, top),
        pt(span, edge, top),
        pt(span - reach, edge - reach, top + lift),
        pt(-span + reach, edge - reach, top + lift),
        [0, 0, (2 * span) / 2.7, 0, (2 * span) / 2.7, reach / 0.5, 0, reach / 0.5]
      );
      if (w > 8)
        for (let i = 0; i < Math.floor(span * 3.4); i++) {
          const u = (i / Math.floor(span * 3.4) - 0.5) * (2 * span - 2.1 * reach);
          timberBetween(
            builder,
            pt(u, edge - 0.015, top - 0.032),
            pt(u, edge - reach, top + lift - 0.032),
            0.062,
            0.07,
            'cedar'
          );
        }
    }
  }
}
function rafters(b, x, z, w, d, eave, rise) {
  const count = Math.ceil(w / 0.51),
    depth = d / 2;
  for (const side of [-1, 1])
    for (let i = 0; i <= count; i++) {
      const xx = x + (i / count - 0.5) * w * 0.82;
      timberBetween(
        b,
        [xx, eave - 0.094, z + side * depth],
        [xx, eave + 0.36 * rise, z + side * depth * 0.55],
        0.067,
        0.085,
        'cedar'
      );
    }
}
function tatami(b, r, y) {
  const nx = Math.max(3, Math.round(r.width / 1.83)),
    nz = Math.max(4, 2 * Math.round(r.depth / 1.8));
  const w = r.width / nx,
    d = r.depth / nz;
  for (let j = 0; j < nz; j++)
    for (let i = 0; i < nx; i++) {
      const x0 = r.x - r.width / 2 + i * w,
        z0 = r.z - r.depth / 2 + j * d;
      b.quad(
        'tatami',
        [x0 + 0.009, y, z0 + 0.009],
        [x0 + 0.009, y, z0 + d - 0.009],
        [x0 + w - 0.009, y, z0 + d - 0.009],
        [x0 + w - 0.009, y, z0 + 0.009],
        [0, 0, 0, d / 0.5, w / 0.5, d / 0.5, w / 0.5, 0],
        0.95 + ((i + j) % 3) * 0.025
      );
      b.box('matEdge', x0 + w * 0.5, y - 0.002, z0 + 0.018, w, 0.016, 0.034);
    }
}
function sideWall(b, x, z, yaw, width, base, eave, bays, opening, blue = false) {
  const frame = (u, y, v) => [
    x + u * Math.cos(yaw) + v * Math.sin(yaw),
    y,
    z - u * Math.sin(yaw) + v * Math.cos(yaw),
  ];
  const bar = (kind, u, y, v, w, h, d, t = 1) => b.box(kind, ...frame(u, y, v), w, h, d, yaw, t);
  const cap = base + (eave - base) * 0.74,
    unit = width / bays;
  bar('timber', 0, eave - 0.12, 0, width + 0.28, 0.24, 0.2);
  bar('chalk', 0, (cap + eave) / 2, 0, width, eave - cap - 0.1, 0.088);
  bar('timber', 0, cap, 0, width, 0.115, 0.14);
  for (let i = 0; i <= bays; i++) {
    const u = -width / 2 + i * unit;
    bar('timber', u, (base + eave) / 2, 0, 0.15, eave - base, 0.17);
    bar('cedar', u, eave - 0.28, 0, 0.27, 0.08, 0.23);
    if (i === bays) break;
    const active = opening(i, bays),
      a = u + 0.085,
      pane = (unit - 0.17) / 3;
    if (active === 'open') continue;
    if (active === 'shoji') {
      for (let j = 0; j < 2; j++) {
        const position = frame(a + pane * (j + 0.5), 0, 0);
        shoji(b, position[0], position[2], yaw, pane - 0.018, base + 0.035, cap - base - 0.095);
      }
    } else if (active === 'stack') {
      const pt = frame(a + pane * 0.56, 0, 0.04);
      shoji(b, pt[0], pt[2], yaw, pane + 0.02, base + 0.035, cap - base - 0.095);
    } else {
      for (let j = 0; j < 3; j++) {
        const xx = a + (j + 0.5) * pane;
        bar('paper', xx, base + (cap - base) / 2, 0, pane - 0.014, cap - base - 0.06, 0.085);
        if (blue) {
          const left = (i + j / 3) / bays,
            right = (i + (j + 1) / 3) / bays;
          for (const sign of [-1, 1])
            b.quad(
              'paint',
              frame(xx - pane / 2 + 0.018, base + 0.09, sign * 0.046),
              frame(xx + pane / 2 - 0.018, base + 0.09, sign * 0.046),
              frame(xx + pane / 2 - 0.018, cap - 0.09, sign * 0.046),
              frame(xx - pane / 2 + 0.018, cap - 0.09, sign * 0.046),
              [left, 0, right, 0, right, 1, left, 1]
            );
        }
        bar('trim', xx - pane / 2 + 0.012, (base + cap) / 2, 0, 0.02, cap - base, 0.095);
        bar('iron', xx + pane * 0.29, base + 0.94, 0.052, 0.045, 0.095, 0.018);
      }
    }
  }
}
function study(b, rc, r, deck, eave, kind) {
  const { x, z, width: w, depth: d } = r,
    level = deck;
  b.box('underside', x, level - 0.09, z, w, 0.16, d);
  tatami(b, r, level + 0.013);
  const bayCount = Math.max(3, 2 * Math.floor(w / 7) + 1);
  const front = (i, n) => (i === Math.floor(n / 2) ? 'open' : i % 2 ? 'stack' : 'shoji');
  const back = kind === 'middle' ? front : () => 'closed';
  sideWall(b, x, z + d / 2, 0, w, level, eave, bayCount, front);
  sideWall(b, x, z - d / 2, 0, w, level, eave, bayCount, back, kind === 'north');
  for (const side of [-1, 1])
    sideWall(
      b,
      x + (side * w) / 2,
      z,
      Math.PI / 2,
      d,
      level,
      eave,
      Math.max(3, Math.round(d / 2.8)),
      (i, n) => (i === Math.floor(n / 2) ? 'open' : 'shoji')
    );
  b.box('underside', x, eave + 0.027, z, w, 0.1, d);
  for (let i = 0; i <= bayCount; i++)
    b.box('timber', x + (i / bayCount - 0.5) * w, eave - 0.06, z, 0.14, 0.18, d);
  for (let j = 1; j < 4; j++) b.box('cedar', x, eave - 0.065, z + d * (j / 4 - 0.5), w, 0.15, 0.115);
  const rw = w + 2.4,
    rd = d + (kind === 'hojo' ? 3.4 : 2.6),
    rise = kind === 'hojo' ? Math.max(2.65, d * 0.26) : d * 0.31;
  // The Hōjō has the dark wood-shingle silhouette restored by the temple; its
  // neighbouring shoin and roofed crossings use differently patterned ceramic tile.
  hipRoof(kind === 'hojo' ? b : rc, x, z, 0, rw, rd, eave + 0.12, rise, true);
  rafters(b, x, z, rw, rd, eave + 0.12, rise);
}
function gallery(b, rc, x, z, length, width, level, axis, withRoof = true, withRail = false) {
  const yaw = axis === 'z' ? Math.PI / 2 : 0;
  boardFloor(b, x, z, length, width, level, yaw);
  const p = (u, h, v) => [
    x + u * Math.cos(yaw) + v * Math.sin(yaw),
    h,
    z - u * Math.sin(yaw) + v * Math.cos(yaw),
  ];
  if (!withRoof) return;
  const h = level + 2.56,
    count = Math.max(1, Math.round(length / 3.4));
  for (const side of [-1, 1]) {
    b.box('timber', ...p(0, h - 0.06, side * (width / 2 - 0.11)), length, 0.17, 0.15, yaw);
    for (let i = 0; i <= count; i++) {
      const u = (i / count - 0.5) * (length - 0.19);
      b.box('rock', ...p(u, 0.072, side * (width / 2 - 0.11)), 0.26, 0.14, 0.26, yaw);
      b.box('timber', ...p(u, h / 2, side * (width / 2 - 0.11)), 0.116, h, 0.126, yaw);
      b.box('cedar', ...p(u, h - 0.19, side * (width / 2 - 0.11)), 0.23, 0.1, 0.22, yaw);
    }
    if (withRail && side === 1) {
      for (const yy of [0.44, 0.67])
        b.box('cedar', ...p(0, level + yy, side * (width / 2 - 0.09)), length, 0.065, 0.077, yaw);
    }
  }
  tiledRoof(b, rc, x, z, yaw, length + 0.3, width + 0.64, h + 0.025, 0.55, false);
}
function gardenWalls(b, rc, l, cfg) {
  const d = l.daio,
    h = cfg.daio.wallHeight + 0.12,
    south = d.z + d.depth / 2 + 0.44,
    west = d.x - d.width / 2 - 0.43,
    gate = l.axis,
    w = 3.3;
  function wall(cx, cz, length, yaw) {
    b.box('rock', cx, 0.125, cz, length, 0.25, 0.43, yaw);
    b.box('chalk', cx, h * 0.51 + 0.1, cz, length, h - 0.1, 0.32, yaw, 0.82);
    for (let i = 0; i < 4; i++) b.box('timber', cx, h - 0.1 - i * 0.105, cz, length, 0.031, 0.344, yaw, 0.9);
    b.box('trim', cx, h + 0.12, cz, length + 0.14, 0.21, 0.65, yaw);
    tiledRoof(b, rc, cx, cz, yaw, length + 0.28, 0.81, h + 0.19, 0.2, false);
  }
  const right = d.x + d.width / 2 + 0.25;
  const leftEnd = gate - w / 2,
    rightStart = gate + w / 2;
  wall((west + leftEnd) / 2, south, leftEnd - west, 0);
  wall((rightStart + right) / 2, south, right - rightStart, 0);
  wall(west, d.z, d.depth + 0.76, Math.PI / 2);
  for (const s of [-1, 1]) {
    b.box('timber', gate + s * w * 0.5, 1.39, south, 0.22, 2.78, 0.27);
    for (let i = 0; i < 7; i++)
      b.box(
        'cedar',
        gate + s * (((i + 0.5) * w) / 14),
        1.12,
        south,
        w / 14 - 0.012,
        2.24,
        0.11,
        0,
        0.82 + 0.06 * (i % 3)
      );
    b.box('iron', gate + s * 0.09, 1.08, south - 0.068, 0.064, 0.106, 0.028);
  }
  tiledRoof(b, rc, gate, south, 0, w + 0.99, 2.0, 2.73, 0.68, true);
}
function upperBrackets(b, x, z, w, d, y, count) {
  for (const side of [-1, 1])
    for (let i = 0; i <= count; i++) {
      const xx = x + w * (i / count - 0.5),
        zz = z + (side * d) / 2;
      b.box('timber', xx, y, zz, 0.24, 0.25, 0.38);
      for (let j = 0; j < 3; j++) {
        b.box('timber', xx, y + 0.12 + j * 0.11, zz + side * j * 0.12, 0.49 + j * 0.18, 0.092, 0.17);
        for (const v of [-1, 1])
          b.box(
            'cedar',
            xx + v * (0.19 + j * 0.06),
            y + 0.19 + j * 0.11,
            zz + side * j * 0.12,
            0.11,
            0.095,
            0.21
          );
      }
    }
}
function galleryEave(b, rc, r, y, project, rise) {
  const wid = r.width / 2,
    dep = r.depth / 2;
  for (const s of [-1, 1]) {
    for (const axis of ['x', 'z']) {
      const p = (u, v, h) => (axis === 'x' ? [r.x + u, h, r.z + s * v] : [r.x + s * v, h, r.z + u]);
      const span = axis === 'x' ? wid : dep,
        side = axis === 'x' ? dep : wid;
      for (let j = 0; j < 4; j++) {
        const a = j / 4,
          c = (j + 1) / 4,
          outA = project * (1 - a),
          outC = project * (1 - c);
        const y0 = y + rise * (a * 0.63 + a * a * 0.37),
          y1 = y + rise * (c * 0.63 + c * c * 0.37);
        rc.quad(
          'roof',
          p(-span - outA, side + outA, y0),
          p(span + outA, side + outA, y0),
          p(span + outC, side + outC, y1),
          p(-span - outC, side + outC, y1),
          [0, j / 4, span / 1.5, j / 4, span / 1.5, (j + 1) / 4, 0, (j + 1) / 4]
        );
      }
      b.box(
        'trim',
        ...p(0, side + project, y - 0.08),
        axis === 'x' ? 2 * (span + project) : 0.13,
        0.17,
        axis === 'z' ? 2 * (span + project) : 0.13
      );
    }
  }
}
function dharmaHall(b, rc, r, cfg) {
  const level = cfg.buildings.deckHeight,
    { x, z, width: w, depth: d } = r;
  b.box('rock', x, level / 2 - 0.02, z, w + 0.6, level, d + 0.6);
  b.box('cedar', x, level + 0.02, z, w, 0.075, d);
  const bays = 5,
    bay = w / bays;
  const top = 4.32 + level;
  for (const side of [-1, 1]) {
    const zz = z + (side * d) / 2;
    for (let i = 0; i <= bays; i++) {
      const xx = x + (i / bays - 0.5) * w;
      b.box('timber', xx, (top + level) / 2, zz, 0.31, top - level, 0.34);
      b.box('rock', xx, level + 0.055, zz, 0.42, 0.11, 0.42);
      if (i === bays) continue;
      const mid = xx + bay / 2,
        open = i === 2 && side === 1;
      if (!open) {
        for (let k = 0; k < 4; k++) {
          b.box(
            'cedar',
            xx + (bay * (k + 0.5)) / 4,
            level + 1.68,
            zz,
            bay * 0.25 - 0.035,
            3.35,
            0.115,
            0,
            0.84 + 0.08 * (k % 2)
          );
          for (const yy of [0.42, 1.86, 2.96])
            b.box('timber', xx + (bay * (k + 0.5)) / 4, level + yy, zz, bay * 0.25 - 0.09, 0.061, 0.141);
        }
      }
      b.box('timber', mid, level + 3.62, zz, bay, 0.51, 0.17);
    }
    b.box('timber', x, top, zz, w + 0.34, 0.35, 0.33);
  }
  for (const side of [-1, 1])
    sideWall(b, x + (side * w) / 2, z, Math.PI / 2, d, level, top, 5, (i) =>
      side === 1 && i === 2 ? 'open' : i % 2 ? 'shoji' : 'closed'
    );
  upperBrackets(b, x, z, w, d, top + 0.1, 5);
  galleryEave(b, rc, r, top + 0.6, 1.24, 1.2);
  const upperWidth = w * 0.88,
    upperDepth = d * 0.86,
    ceil = level + 7.82;
  for (const side of [-1, 1]) {
    b.box('timber', x, (top + ceil) / 2 + 0.06, z + (side * upperDepth) / 2, upperWidth, ceil - top, 0.16);
    b.box('timber', x + (side * upperWidth) / 2, (top + ceil) / 2 + 0.06, z, 0.17, ceil - top, upperDepth);
    for (let i = 0; i < 11; i++)
      b.box(
        'cedar',
        x + upperWidth * ((i + 0.5) / 11 - 0.5),
        top + 1.47,
        z + side * (upperDepth / 2 + 0.09),
        0.074,
        1.85,
        0.12
      );
  }
  for (const side of [-1, 1])
    for (const near of [-1, 1])
      b.box('timber', x + side * w * 0.36, (level + ceil) / 2, z + near * d * 0.35, 0.37, ceil - level, 0.37);
  upperBrackets(b, x, z, upperWidth, upperDepth, ceil - 0.57, 5);
  tiledRoof(b, rc, x, z, 0, upperWidth + 2.25, upperDepth + 2.25, ceil - 0.01, upperDepth * 0.24, true);
  const ceilingW = w * 0.595,
    ceilingD = d * 0.505;
  b.box('underside', x, ceil + 0.1, z, upperWidth, 0.16, upperDepth);
  // The painted panel sits below the upper story and remains visible from inside the ring of eaves.
  b.quad(
    'dragons',
    [x - ceilingW / 2, ceil - 0.035, z + ceilingD / 2],
    [x + ceilingW / 2, ceil - 0.035, z + ceilingD / 2],
    [x + ceilingW / 2, ceil - 0.035, z - ceilingD / 2],
    [x - ceilingW / 2, ceil - 0.035, z - ceilingD / 2],
    [0, 0, 1, 0, 1, 1, 0, 1]
  );
  for (const side of [-1, 1]) {
    b.box('cedar', x, ceil - 0.065, z + (side * ceilingD) / 2, ceilingW + 0.16, 0.18, 0.17);
    b.box('cedar', x + (side * ceilingW) / 2, ceil - 0.065, z, 0.17, 0.18, ceilingD);
    for (let i = 0; i < 10; i++)
      b.box(
        'timber',
        x + upperWidth * ((i + 0.5) / 10 - 0.5),
        ceil - 0.045,
        z + (side * (ceilingD + upperDepth)) / 4,
        0.11,
        0.12,
        (upperDepth - ceilingD) / 2
      );
  }
  const altarZ = z - d * 0.31;
  b.box('trim', x, level + 0.41, altarZ, w * 0.45, 0.8, d * 0.18);
  b.box('cedar', x, level + 0.84, altarZ, w * 0.48, 0.12, d * 0.2);
  b.box('warmGold', x, level + 0.92, altarZ, w * 0.27, 0.058, d * 0.15);
  const front = z + d / 2;
  for (let i = 0; i < 6; i++) {
    const h = (level * (6 - i)) / 6;
    b.box('rock', x, h / 2, front + ((i + 0.5) * 2.2) / 6, w * 0.48, h, 2.2 / 6 + 0.01, 0, 0.94 + i * 0.016);
  }
}
function sanmon(b, rc, r) {
  const { x, z, width: w, depth: d } = r,
    lower = 3.9,
    upper = 7.52,
    platform = 0.23;
  b.box('rock', x, platform / 2, z, w * 1.02, platform, d * 1.09);
  for (const side of [-1, 1]) {
    b.box('rock', x, 0.067, z + side * (d * 0.58), w * 0.78, 0.134, 0.62);
    for (let i = 0; i < 4; i++) {
      const xx = x + w * 0.72 * (i / 3 - 0.5);
      b.box('rock', xx, platform + 0.072, z + side * d * 0.35, 0.54, 0.145, 0.54);
      b.box('timber', xx, platform + lower * 0.5, z + side * d * 0.35, 0.33, lower, 0.35);
      b.box('timber', xx, lower - 0.18, z + side * d * 0.35, 0.53, 0.23, 0.57);
    }
    b.box('timber', x, lower + 0.02, z + side * d * 0.35, w * 0.86, 0.33, 0.34);
    b.box('timber', x + side * w * 0.4, platform + 1.1, z, w * 0.12, 2.2, d * 0.74);
    tiledRoof(b, rc, x + side * w * 0.48, z, Math.PI / 2, d * 0.98, w * 0.24, 2.24, 0.86, true);
  }
  const r2 = { x, z, width: w * 0.67, depth: d * 0.58 };
  galleryEave(b, rc, r2, lower - 0.04, 0.95, 0.84);
  b.box('timber', x, lower + 0.96, z, w * 0.74, 0.17, d * 0.82);
  for (const side of [-1, 1]) {
    b.box('timber', x, 5.95, z + (side * r2.depth) / 2, r2.width, 2.18, 0.14);
    for (let i = 0; i < 6; i++) {
      const xx = x + r2.width * ((i + 0.5) / 6 - 0.5);
      b.box('cedar', xx, 6.13, z + side * (r2.depth / 2 + 0.09), r2.width / 6 - 0.13, 1.42, 0.07);
      for (let k = 0; k < 4; k++)
        b.box(
          'trim',
          xx,
          5.72 + k * 0.27,
          z + side * (r2.depth / 2 + 0.145),
          r2.width / 6 - 0.21,
          0.076,
          0.08
        );
    }
    for (const height of [5.17, 5.48])
      b.box('cedar', x, height, z + side * d * 0.405, w * 0.77, 0.078, 0.084);
    for (let k = 0; k <= 12; k++)
      b.box('cedar', x + w * 0.76 * (k / 12 - 0.5), 5.24, z + side * d * 0.405, 0.073, 0.61, 0.075);
    b.box('timber', x + (side * r2.width) / 2, 5.96, z, 0.18, 2.22, r2.depth);
  }
  const signW = w * 0.145,
    signY = 6.66,
    signZ = z + r2.depth / 2 + 0.18;
  b.box('warmGold', x, signY, signZ, signW + 0.058, 0.48, 0.065);
  b.quad(
    'gateSign',
    [x - signW / 2, signY - 0.204, signZ + 0.041],
    [x + signW / 2, signY - 0.204, signZ + 0.041],
    [x + signW / 2, signY + 0.204, signZ + 0.041],
    [x - signW / 2, signY + 0.204, signZ + 0.041],
    uv
  );
  upperBrackets(b, x, z, r2.width, r2.depth, upper - 0.58, 5);
  tiledRoof(b, rc, x, z, 0, w * 1.06, d * 1.3, upper, w * 0.21, true);
}
function terraces(b, rc, l, cfg) {
  const level = cfg.buildings.deckHeight,
    w = cfg.buildings.walkwayWidth;
  for (const court of [l.choon, l.forms]) {
    for (const side of [-1, 1]) {
      gallery(
        b,
        rc,
        court.x + (side * (court.width + w)) / 2,
        court.z,
        court.depth,
        w,
        level,
        'z',
        true,
        true
      );
      gallery(
        b,
        rc,
        court.x,
        court.z + (side * (court.depth + w)) / 2,
        court.width + 2 * w,
        w,
        level,
        'x',
        false
      );
    }
  }
  const h = l.hojo;
  gallery(b, rc, h.x, l.frontage + w / 2, h.width, w, level, 'x', false);
  gallery(b, rc, h.x, h.z - h.depth / 2 - w / 2, h.width, w, level, 'x', false);
  gallery(b, rc, h.x - h.width / 2 - w / 2, h.z, h.depth, w, level, 'z', false);
  const start = l.frontage + w,
    end = l.hatto.z + w / 2;
  gallery(b, rc, l.galleryX, (start + end) / 2, end - start, w, level, 'z');
  const eastHall = l.hatto.x + l.hatto.width / 2,
    link = l.galleryX - w / 2;
  if (link > eastHall + 0.12)
    gallery(b, rc, (eastHall + link) / 2, l.hatto.z, link - eastHall, w, level, 'x');
  const middle = l.shoin;
  for (const sign of [-1, 1])
    gallery(b, rc, middle.x + (sign * (middle.width + w)) / 2, middle.z, middle.depth, w, level, 'z', false);
}
export function addStructures(builder, regions, config) {
  const b = builder,
    l = regions,
    rc = new Joinery({ ...b.materials, roof: b.materials.tiles });
  terraces(b, rc, l, config);
  const level = config.buildings.deckHeight,
    eave = level + config.buildings.eaveHeight;
  study(b, rc, l.northShoin, level, eave, 'north');
  study(b, rc, l.shoin, level, eave - 0.22, 'middle');
  study(b, rc, l.hojo, level, eave + 0.31, 'hojo');
  const eastEdge = Math.max(l.choon.width, l.forms.width) / 2 + config.buildings.walkwayWidth;
  const eWidth = 4.8,
    ez0 = -l.choon.depth / 2 - 1.2,
    ez1 = l.forms.z + l.forms.depth / 2 + 2,
    ex = eastEdge + eWidth / 2 + 0.28;
  const midZ = (ez0 + ez1) / 2;
  b.box('underside', ex, level * 0.5, midZ, eWidth, level, ez1 - ez0);
  sideWall(b, ex - eWidth / 2, midZ, Math.PI / 2, ez1 - ez0, level, eave - 0.18, 9, (i) =>
    i === 2 || i === 6 ? 'stack' : i % 2 ? 'shoji' : 'closed'
  );
  sideWall(b, ex + eWidth / 2, midZ, Math.PI / 2, ez1 - ez0, level, eave - 0.18, 8, () => 'closed');
  tiledRoof(b, rc, ex, midZ, Math.PI / 2, ez1 - ez0 + 0.95, eWidth + 1.3, eave - 0.045, 1.2, true);
  gardenWalls(b, rc, l, config);
  dharmaHall(b, rc, l.hatto, config);
  sanmon(b, rc, l.sanmon);
  return rc.finish();
}
