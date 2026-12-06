import * as THREE from 'three';
import { Joinery, boardFloor, makeMaterials, noise, texture, timberBetween } from './architecture.js';
import { courtyardDefaults } from './courtyard-defaults.js';

const TAU = 2 * Math.PI;
const quadUV = [0, 0, 1, 0, 1, 1, 0, 1];
const V = (x, y, z) => new THREE.Vector3(x, y, z);

// The four carvings share the square mouth in the centre. These strokes draw the
// exposed parts of 吾, 唯, 足 and 知, clockwise from the far side of the basin.
const cuts = [];
function glyph(cx, cy, w, h, strokes) {
  for (const points of strokes) {
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1],
        c = points[i];
      cuts.push([cx + (a[0] - 0.5) * w, cy + (0.5 - a[1]) * h, cx + (c[0] - 0.5) * w, cy + (0.5 - c[1]) * h]);
    }
  }
}
glyph(0.5, 0.845, 0.245, 0.17, [
  [
    [0.08, 0.12],
    [0.9, 0.1],
  ],
  [
    [0.45, 0.13],
    [0.32, 0.89],
  ],
  [
    [0.18, 0.47],
    [0.74, 0.45],
    [0.69, 0.92],
  ],
  [
    [0.05, 0.91],
    [0.94, 0.9],
  ],
]);
glyph(0.815, 0.51, 0.18, 0.265, [
  [
    [0.33, 0.04],
    [0.15, 0.37],
    [0.03, 0.47],
  ],
  [
    [0.18, 0.35],
    [0.16, 0.92],
  ],
  [
    [0.61, 0.01],
    [0.5, 0.19],
  ],
  [
    [0.54, 0.18],
    [0.84, 0.16],
  ],
  [
    [0.39, 0.18],
    [0.37, 0.9],
  ],
  [
    [0.61, 0.21],
    [0.59, 0.88],
  ],
  [
    [0.36, 0.39],
    [0.85, 0.36],
  ],
  [
    [0.36, 0.58],
    [0.84, 0.56],
  ],
  [
    [0.34, 0.88],
    [0.92, 0.86],
  ],
]);
glyph(0.5, 0.17, 0.27, 0.175, [
  [
    [0.5, 0.04],
    [0.48, 0.63],
  ],
  [
    [0.47, 0.33],
    [0.81, 0.3],
  ],
  [
    [0.28, 0.34],
    [0.2, 0.66],
    [0.06, 0.9],
  ],
  [
    [0.23, 0.61],
    [0.45, 0.68],
    [0.66, 0.85],
    [0.95, 0.88],
  ],
]);
glyph(0.185, 0.5, 0.19, 0.24, [
  [
    [0.4, 0.03],
    [0.25, 0.3],
    [0.08, 0.41],
  ],
  [
    [0.3, 0.24],
    [0.82, 0.2],
  ],
  [
    [0.48, 0.27],
    [0.44, 0.59],
    [0.29, 0.78],
    [0.06, 0.95],
  ],
  [
    [0.07, 0.53],
    [0.91, 0.5],
  ],
  [
    [0.47, 0.57],
    [0.66, 0.79],
    [0.95, 0.91],
  ],
]);
function inscribedGranite() {
  return texture('basin-inscription', 384, 384, (u, v, x, y) => {
    const particle = noise(x + 73, y),
      lichen = noise(u * 25, v * 23),
      cloud = noise(u * 6, v * 7);
    const grain = (particle - 0.5) * 46 + (lichen - 0.5) * 18 + (cloud - 0.5) * 24;
    let distance = 1;
    for (const [ax, ay, bx, by] of cuts) {
      if (
        u < Math.min(ax, bx) - 0.02 ||
        u > Math.max(ax, bx) + 0.02 ||
        v < Math.min(ay, by) - 0.02 ||
        v > Math.max(ay, by) + 0.02
      )
        continue;
      const dx = bx - ax,
        dy = by - ay;
      const along = Math.max(0, Math.min(1, ((u - ax) * dx + (v - ay) * dy) / (dx * dx + dy * dy)));
      distance = Math.min(distance, Math.hypot(u - ax - along * dx, v - ay - along * dy));
    }
    const inner = Math.max(0, 1 - distance / 0.008),
      rim = Math.max(0, 1 - Math.abs(distance - 0.008) / 0.0035);
    const incised = -50 * inner + 21 * rim;
    return [91 + grain + incised, 96 + grain + incised, 83 + grain + incised];
  });
}
function surface(color, map, roughness = 0.9) {
  return new THREE.MeshStandardMaterial({
    color,
    ...(map ? { map } : {}),
    roughness,
    vertexColors: true,
    side: THREE.DoubleSide,
  });
}

// Join two arbitrary circles, including the hollow cut end of the bamboo spout.
function tube(b, a, c, r0, r1, kind, segments = 10, close = true) {
  const axis = V(...c)
    .sub(V(...a))
    .normalize();
  const across = axis
    .clone()
    .cross(Math.abs(axis.y) > 0.97 ? V(1, 0, 0) : V(0, 1, 0))
    .normalize();
  const tangent = axis.clone().cross(across).normalize();
  const point = (center, r, angle) =>
    V(...center)
      .addScaledVector(across, r * Math.cos(angle))
      .addScaledVector(tangent, r * Math.sin(angle))
      .toArray();
  for (let i = 0; i < segments; i++) {
    const t = (i * TAU) / segments,
      t1 = ((i + 1) * TAU) / segments;
    const a0 = point(a, r0, t),
      a1 = point(a, r0, t1),
      c0 = point(c, r1, t),
      c1 = point(c, r1, t1);
    b.quad(kind, a0, a1, c1, c0, quadUV, 0.83 + 0.16 * Math.sin(t + 0.8) ** 2);
    if (close) b.quad(kind, c, c0, c1, c, quadUV);
  }
}
function washBasin(b, x, z, diameter, height) {
  const r = diameter / 2,
    inner = r * 0.45;
  const profiles = [
    [0.76, 0.003],
    [0.94, 0.14],
    [1, 0.82],
    [0.99, 0.93],
    [0.96, 1],
    ['square', 1],
    ['neck', 0.95],
    ['bowl', 0.65],
  ];
  const ringPoint = (j, t) => {
    const [shape, level] = profiles[j];
    const radius =
      typeof shape === 'number'
        ? r * shape * (0.993 + 0.007 * Math.sin(5 * t + 0.9) + 0.004 * Math.cos(9 * t))
        : (inner * (shape === 'neck' ? 0.965 : shape === 'bowl' ? 0.9 : 1)) /
          Math.max(Math.abs(Math.cos(t)), Math.abs(Math.sin(t)));
    return [x + radius * Math.cos(t), height * level, z + radius * Math.sin(t)];
  };
  const uv = (p) => [0.5 - (p[0] - x) / diameter, 0.5 + (p[2] - z) / diameter];
  for (let j = 0; j < profiles.length - 1; j++) {
    for (let i = 0; i < 72; i++) {
      const t = (i * TAU) / 72,
        t1 = ((i + 1) * TAU) / 72;
      const points = [ringPoint(j, t), ringPoint(j, t1), ringPoint(j + 1, t1), ringPoint(j + 1, t)];
      const isFace = j === 4;
      b.quad(
        isFace ? 'inscription' : 'basalt',
        ...points,
        isFace
          ? points.flatMap(uv)
          : [i / 19, j / 3, (i + 1) / 19, j / 3, (i + 1) / 19, (j + 1) / 3, i / 19, (j + 1) / 3],
        j > 4 ? 0.64 : 1
      );
    }
  }
  const waterY = height * 0.83,
    waterW = inner * 0.935;
  b.quad(
    'water',
    [x - waterW, waterY, z - waterW],
    [x - waterW, waterY, z + waterW],
    [x + waterW, waterY, z + waterW],
    [x + waterW, waterY, z - waterW],
    quadUV
  );
  // A dipping ladle rests across the stone rim. A hollow bamboo pipe feeds the pool.
  const ladleX = x - r * 0.57,
    ladleZ = z + r * 0.46;
  tube(
    b,
    [ladleX, height + 0.009, ladleZ],
    [x - r * 0.43, height + 0.026, z - r * 1.22],
    r * 0.023,
    r * 0.016,
    'freshBamboo'
  );
  tube(
    b,
    [ladleX, height + 0.007, ladleZ],
    [ladleX, height + r * 0.14, ladleZ],
    r * 0.12,
    r * 0.145,
    'freshBamboo',
    18,
    false
  );
  tube(
    b,
    [ladleX, height + r * 0.14, ladleZ],
    [ladleX, height + r * 0.032, ladleZ],
    r * 0.126,
    r * 0.11,
    'bamboo',
    18
  );
  const support = [x + r * 0.52, 0, z + r * 1.2],
    joint = [x + r * 0.52, height + r * 0.64, z + r * 1.2];
  tube(b, support, joint, r * 0.077, r * 0.071, 'bamboo');
  const mouth = [x + r * 0.12, height + r * 0.4, z + r * 0.06];
  tube(b, joint, mouth, r * 0.08, r * 0.077, 'freshBamboo', 14, false);
  const inset = V(...joint)
    .sub(V(...mouth))
    .normalize()
    .multiplyScalar(r * 0.05)
    .add(V(...mouth))
    .toArray();
  tube(b, mouth, inset, r * 0.064, r * 0.059, 'wetBamboo', 14);
  tube(
    b,
    [mouth[0], mouth[1] - r * 0.036, mouth[2]],
    [mouth[0], waterY, mouth[2] - 0.01],
    r * 0.009,
    r * 0.007,
    'trickle',
    7
  );
}

function courtRocks(b, x, y, z, rx, ry, rz, seed, kind = 'basalt') {
  const n = rx > 0.22 ? 14 : 9,
    rings = [];
  for (const [level, size] of [
    [0, 0.87],
    [0.43, 1],
    [0.91, 0.68],
    [1, 0.3],
  ]) {
    const ring = [];
    for (let i = 0; i < n; i++) {
      const angle = (TAU * i) / n + (2.6 / n) * noise(seed, i),
        radius = size * (0.83 + 0.25 * noise(i + 20, seed));
      ring.push([
        x + rx * radius * Math.cos(angle),
        y + ry * (level + noise(i + 77, seed) * 0.07),
        z + rz * radius * Math.sin(angle),
      ]);
    }
    rings.push(ring);
  }
  for (let k = 0; k < rings.length - 1; k++)
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      b.quad(
        kind,
        rings[k][i],
        rings[k][j],
        rings[k + 1][j],
        rings[k + 1][i],
        quadUV,
        0.76 + 0.24 * noise(seed + 2, i)
      );
      if (k === 2)
        b.quad(kind, rings[3][i], rings[3][j], [x, y + ry * 1.04, z], [x, y + ry * 1.04, z], quadUV, 0.96);
    }
}
// Keep the rounded normals of the strewn stones across their planar texture seams.
function smoothPebbles(mesh) {
  const { position, normal } = mesh.geometry.attributes;
  const shared = new Map(),
    references = [];
  for (let i = 0; i < position.count; i++) {
    const key = position.getX(i) + ',' + position.getY(i) + ',' + position.getZ(i);
    let sum = shared.get(key);
    if (!sum) {
      sum = V(0, 0, 0);
      shared.set(key, sum);
    }
    sum.x += normal.getX(i);
    sum.y += normal.getY(i);
    sum.z += normal.getZ(i);
    references.push(sum);
  }
  for (const sum of shared.values()) sum.normalize();
  for (let i = 0; i < normal.count; i++) {
    const sum = references[i];
    normal.setXYZ(i, sum.x, sum.y, sum.z);
  }
}

function fern(b, x, z, scale, seed) {
  const count = 9;
  for (let branch = 0; branch < count; branch++) {
    const angle = (branch * TAU) / count + noise(seed, branch) * 0.54,
      dx = Math.cos(angle),
      dz = Math.sin(angle);
    const size = scale * (0.58 + 0.6 * noise(branch + 7, seed));
    const point = (t) => [
      x + dx * size * t,
      0.025 + size * (0.16 * t + 0.34 * Math.sin(t * Math.PI * 0.95)),
      z + dz * size * t,
    ];
    for (let j = 1; j <= 8; j++) {
      const t = j / 9,
        prev = point((j - 1) / 9),
        mid = point(t);
      for (const side of [-1, 1]) {
        const span = size * 0.22 * (1 - t * 0.86),
          advance = span * 0.67;
        const tip = [
          mid[0] + dx * advance - side * dz * span,
          mid[1] + span * 0.12,
          mid[2] + dz * advance + side * dx * span,
        ];
        const web = [mid[0] - side * dz * span * 0.52, mid[1] + span * 0.18, mid[2] + side * dx * span * 0.52];
        b.quad('fern', prev, web, tip, mid, quadUV, 0.64 + 0.45 * noise(j + side, seed + branch));
      }
    }
  }
}
function camellia(b, x, z, size, seed) {
  // Evergreen sprays give the damp north court a broad-leaved canopy above the ferns.
  for (let j = 0; j < 9; j++) {
    const angle = (TAU * j) / 9 + noise(seed, j) * 0.5,
      dx = Math.cos(angle),
      dz = Math.sin(angle);
    const h = size * (0.54 + 0.53 * noise(j + 93, seed)),
      reach = size * (0.43 + 0.32 * noise(j + 17, seed));
    const tip = [x + dx * reach, h, z + dz * reach];
    tube(b, [x, 0.035, z], tip, 0.011 * size, 0.006 * size, 'bark', 5, false);
    for (let i = 0; i < 9; i++) {
      const t = 0.23 + i * 0.088;
      const ox = x + dx * reach * t,
        oy = 0.035 + t * h,
        oz = z + dz * reach * t;
      const sign = i % 2 ? 1 : -1,
        heading = angle + sign * (0.57 + 0.72 * noise(i, seed + j));
      const u = Math.cos(heading),
        v = Math.sin(heading),
        length = size * (0.19 + 0.13 * noise(j + i, seed));
      const side = length * (0.17 + 0.04 * noise(j + 51, i));
      const axis = [ox + u * length * 0.48, oy + length * 0.2, oz + v * length * 0.48];
      const base = [ox, oy, oz],
        end = [ox + u * length, oy + length * 0.13, oz + v * length];
      const left = [axis[0] - v * side, axis[1] - 0.022 * size, axis[2] + u * side];
      const right = [axis[0] + v * side, axis[1] - 0.025 * size, axis[2] - u * side];
      const value = 0.69 + 0.34 * noise(i + j * 9, seed);
      b.quad('camellia', base, left, end, axis, quadUV, value);
      b.quad('camellia', base, axis, end, right, quadUV, value * 0.78);
    }
    if (j === 3 && seed % 3 === 0) {
      const [px, py, pz] = tip,
        r = 0.032 * size;
      for (let petal = 0; petal < 6; petal++) {
        const a = (TAU * petal) / 6,
          c = Math.cos(a),
          s = Math.sin(a);
        b.quad(
          'petal',
          [px, py, pz],
          [px + r * (c - 0.6 * s), py + r * 0.25, pz + r * (s + 0.6 * c)],
          [px + r * 1.56 * c, py + r * 0.43, pz + r * 1.56 * s],
          [px + r * (c + 0.6 * s), py + r * 0.25, pz + r * (s - 0.6 * c)],
          quadUV,
          0.84 + 0.12 * noise(j, petal)
        );
      }
    }
  }
}

function northCourt(b, config, bx, bz, rear) {
  const { temple, basin, veranda } = config;
  const width = temple.width + 0.8,
    depth = basin.courtDepth,
    lip = rear + 1.35;
  b.box('earth', 0, -0.04, lip + depth / 2, width, 0.08, depth);
  boardFloor(b, -0.35, rear + 0.6725, temple.width + 0.7, 1.345, veranda.height);
  boardFloor(
    b,
    -temple.width / 2 - 0.58,
    rear - temple.depth / 2,
    temple.depth,
    1.16,
    veranda.height,
    Math.PI / 2
  );
  // The back boundary is a laced bamboo fence with moss and ferns at its foot.
  const fenceZ = lip + depth,
    fenceCount = Math.max(4, Math.round(width / 0.2));
  for (let i = 0; i <= fenceCount; i++) {
    const x = width * (i / fenceCount - 0.5),
      h = 1.13 + 0.09 * noise(i, 33);
    tube(b, [x, 0, fenceZ], [x + 0.018, h, fenceZ], 0.052, 0.043, 'bamboo', 7);
  }
  for (const y of [0.32, 0.83])
    tube(b, [-width / 2, y, fenceZ - 0.058], [width / 2, y, fenceZ - 0.064], 0.051, 0.048, 'freshBamboo', 7);
  for (let i = 0; i < Math.ceil(width / 0.48); i++) {
    const x = -width / 2 + i * 0.48;
    for (const y of [0.32, 0.83]) b.box('tie', x, y, fenceZ - 0.121, 0.046, 0.106, 0.021, -0.2);
  }
  const stepCount = Math.round(width / 1.03);
  for (let i = 0; i < stepCount; i++) {
    const x = -width / 2 + ((i + 0.5) * width) / stepCount,
      z = lip + depth * (0.33 + 0.085 * Math.sin(i * 0.65));
    if (Math.hypot(x - bx, z - bz) > basin.diameter * 0.62)
      courtRocks(b, x, -0.01, z, 0.35 + 0.1 * noise(i, 91), 0.13, 0.25 + 0.12 * noise(91, i), i + 261);
  }
  for (let i = 0; i < 48; i++) {
    const x = width * (noise(i, 23) - 0.5),
      z = lip + depth * noise(i, 89);
    if (Math.hypot(x - bx, z - bz) < basin.diameter * 0.74 || (Math.abs(x - bx) < 1.55 && z < bz)) continue;
    const radius = 0.17 + 0.43 * noise(i, 57);
    courtRocks(b, x, -0.025, z, radius, radius * 0.53, radius * 0.74, i + 211, i % 3 ? 'moss' : 'basalt');
    if (i % 3 === 0) fern(b, x, z, radius * 1.48, i + 241);
  }
  // A bed of small, damp river stones surrounds the basin, with three larger attending stones.
  for (let i = 0; i < 100; i++) {
    const t = i * 2.39996,
      distance = basin.diameter * (0.51 + 0.75 * Math.sqrt(i / 100));
    const r = 0.043 + 0.104 * noise(i + 6, 925);
    courtRocks(
      b,
      bx + distance * Math.cos(t),
      -0.012,
      bz + distance * 0.85 * Math.sin(t),
      r,
      r * 0.65,
      r * 0.82,
      i + 85
    );
  }
  for (const [xo, zo, s] of [
    [0.78, 0.4, 0.4],
    [-0.85, 0.44, 0.45],
    [0.06, -0.81, 0.32],
  ])
    courtRocks(
      b,
      bx + xo * basin.diameter,
      0,
      bz + zo * basin.diameter,
      s * basin.diameter,
      s * basin.diameter * 0.63,
      s * basin.diameter * 0.74,
      50 + s * 100
    );
  fern(b, bx + basin.diameter * 0.92, bz + basin.diameter * 0.46, basin.diameter * 0.68, 111);
  fern(b, bx - basin.diameter * 0.64, bz + basin.diameter * 0.88, basin.diameter * 0.86, 681);
  for (let i = 0; i < Math.ceil(width / 0.82); i++) {
    const x = -width / 2 + (i + 0.56) * 0.82,
      z = lip + depth - 0.16 - 0.48 * noise(i, 753);
    camellia(b, x, z, 0.45 + 0.6 * noise(i, 364), i + 52);
    if (i % 2 === 0) fern(b, x - 0.1, z - 0.31, 0.47 + 0.3 * noise(i, 460), i + 201);
  }
  for (const [ox, oz, size, seed] of [
    [-0.91, 0.63, 0.64, 826],
    [0.89, 0.63, 0.61, 792],
    [1.4, 0.2, 0.76, 342],
    [-1.4, -0.1, 0.61, 224],
  ]) {
    camellia(b, bx + ox * basin.diameter, bz + oz * basin.diameter, size, seed);
  }
  washBasin(b, bx, bz, basin.diameter, basin.height);
}

function kuriHall(b, config, facade) {
  const { kuri, temple, veranda } = config;
  const right = -temple.width / 2 - 1.16,
    w = kuri.width,
    d = kuri.depth,
    h = kuri.height;
  const cx = right - w / 2,
    back = facade + d,
    centerZ = facade + d / 2,
    floor = veranda.height,
    plate = floor + h;
  const doorway = Math.min(2.6, w * 0.42),
    doorHeight = Math.min(2.47, h * 0.67);
  const sideDoor = Math.min(2.2, d * 0.28),
    sideZ = facade + d * 0.45;
  for (const side of [-1, 1]) {
    b.box('basalt', cx + side * (w / 2 - 0.15), floor * 0.44, centerZ, 0.24, floor * 0.88, d);
    b.box('basalt', cx, floor * 0.44, centerZ + side * (d / 2 - 0.12), w, floor * 0.88, 0.24);
  }
  boardFloor(b, cx, centerZ, w, d, floor);
  const roofHalf = w * 0.5 + 0.7,
    endOverhang = 0.64,
    roofY = plate + 0.12;
  const profile = (s) => roofY + kuri.roofRise * (0.88 * (1 - s) + 0.12 * (1 - s) ** 2) + 0.14 * s ** 5;
  const zi = facade - endOverhang,
    zo = back + endOverhang;
  for (const sign of [-1, 1]) {
    for (let j = 0; j < 12; j++) {
      const a = j / 12,
        c = (j + 1) / 12,
        x0 = cx + sign * roofHalf * a,
        x1 = cx + sign * roofHalf * c;
      b.quad(
        'tile',
        [x0, profile(a), zi],
        [x0, profile(a), zo],
        [x1, profile(c), zo],
        [x1, profile(c), zi],
        [
          0,
          (a * roofHalf) / 1.1,
          d / 1.7,
          (a * roofHalf) / 1.1,
          d / 1.7,
          (c * roofHalf) / 1.1,
          0,
          (c * roofHalf) / 1.1,
        ]
      );
      for (const z of [zi, zo]) {
        b.quad(
          'trim',
          [x0, profile(a) - 0.17, z],
          [x1, profile(c) - 0.17, z],
          [x1, profile(c), z],
          [x0, profile(a), z],
          quadUV
        );
      }
    }
  }
  b.box('tile', cx, roofY + kuri.roofRise + 0.07, centerZ, 0.26, 0.16, d + 2 * endOverhang + 0.25);
  for (const z of [facade, back]) {
    const face = z === facade ? -1 : 1;
    b.quad(
      'plaster',
      [cx - w / 2, plate - 0.03, z],
      [cx + w / 2, plate - 0.03, z],
      [cx, roofY + kuri.roofRise - 0.11, z],
      [cx, roofY + kuri.roofRise - 0.11, z],
      quadUV
    );
    for (const y of [0.25, 0.52, 0.76]) {
      const span = (1 - y) * w;
      b.box('trim', cx, plate + kuri.roofRise * y, z + face * 0.046, span, 0.112, 0.12);
    }
    for (let i = -2; i <= 2; i++) {
      const x = i * w * 0.145,
        height = kuri.roofRise * (1 - Math.abs(x) / (w * 0.5));
      b.box('trim', cx + x, plate + height / 2, z + face * 0.056, 0.115, height, 0.14);
    }
    for (const side of [-1, 1]) {
      const begin = [cx + side * w * 0.48, plate + 0.06, z + face * 0.08],
        end = [cx, roofY + kuri.roofRise - 0.09, z + face * 0.08];
      timberBetween(b, begin, end, 0.14, 0.15, 'trim');
    }
    b.box('trim', cx, plate - 0.05, z, w + 0.28, 0.21, 0.24);
  }
  // White plaster panels are fitted between dark posts, window bars and tie beams.
  for (const sign of [-1, 1]) {
    const x = cx + (sign * w) / 2;
    const segments =
      sign === 1
        ? [
            [facade, sideZ - sideDoor / 2],
            [sideZ + sideDoor / 2, back],
          ]
        : [[facade, back]];
    for (const [from, to] of segments) b.box('plaster', x, floor + h / 2, (from + to) / 2, 0.14, h, to - from);
    if (sign === 1) b.box('plaster', x, (plate + floor + doorHeight) / 2, sideZ, 0.14, h - doorHeight, sideDoor);
    for (const y of [doorHeight + 0.07, h - 0.07]) b.box('trim', x, floor + y, centerZ, 0.2, 0.13, d + 0.14);
    const posts = Math.max(3, Math.round(d / 1.8));
    for (let i = 0; i <= posts; i++) {
      const z = facade + (i * d) / posts;
      if (sign === 1 && Math.abs(z - sideZ) < sideDoor / 2 + 0.07) continue;
      b.box('timber', x, floor + h / 2, z, 0.22, h, 0.15);
    }
  }
  for (const sign of [-1, 1]) {
    const panelWidth = (w - doorway) / 2,
      x = cx + (sign * (doorway + panelWidth)) / 2;
    b.box('plaster', x, floor + h / 2, facade, panelWidth, h, 0.12);
    b.box('trim', cx + (sign * doorway) / 2, floor + doorHeight / 2, facade - 0.035, 0.15, doorHeight, 0.19);
    const windowWidth = panelWidth * 0.7,
      windowY = floor + Math.min(h * 0.55, 1.64),
      winHeight = Math.min(h * 0.33, 1.3);
    b.box('window', x, windowY, facade - 0.085, windowWidth, winHeight, 0.045);
    const bars = Math.max(3, Math.round(windowWidth / 0.13));
    for (let i = 0; i < bars; i++)
      b.box('timber', x + ((i + 0.5) / bars - 0.5) * windowWidth, windowY, facade - 0.12, 0.037, winHeight, 0.038);
    b.box('trim', x, windowY - winHeight / 2, facade - 0.13, windowWidth + 0.09, 0.085, 0.096);
  }
  b.box('plaster', cx, plate - (h - doorHeight) * 0.5, facade, doorway, h - doorHeight, 0.12);
  const loftY = floor + doorHeight + (h - doorHeight) * 0.54,
    loftWidth = w * 0.53,
    loftHeight = (h - doorHeight) * 0.41;
  b.box('window', cx, loftY, facade - 0.08, loftWidth, loftHeight, 0.055);
  const louvers = Math.ceil(loftWidth / 0.13);
  for (let i = 0; i < louvers; i++)
    b.box('timber', cx + ((i + 0.5) / louvers - 0.5) * loftWidth, loftY, facade - 0.125, 0.04, loftHeight, 0.043);
  for (const side of [-1, 1])
    b.box('trim', cx, loftY + (side * loftHeight) / 2, facade - 0.11, loftWidth + 0.12, 0.075, 0.11);
  b.box('timber', cx, floor + doorHeight + 0.1, facade, w, 0.17, 0.2);
  b.box('plaster', cx, floor + h / 2, back, w, h, 0.12);
  for (let i = 0; i < 5; i++) {
    const x = cx + w * (i / 4 - 0.5);
    b.box('timber', x, floor + h / 2, back - 0.04, 0.14, h, 0.22);
    b.box('timber', x, plate - (h - doorHeight) / 2, facade - 0.05, 0.13, h - doorHeight, 0.21);
  }
  b.box('timber', cx, floor + doorHeight + 0.08, back - 0.07, w, 0.14, 0.18);
  for (let i = 0; i < 4; i++) b.box('timber', cx, plate - 0.15, facade + ((i + 0.5) * d) / 4, w, 0.2, 0.16);
  // Deep entrance canopy, stone treads and lashed bamboo rail at the kitchen approach.
  const canopyWidth = Math.min(w * 0.87, doorway * 1.76),
    reach = Math.min(1.2, d * 0.21);
  b.quad(
    'tile',
    [cx - canopyWidth / 2, floor + doorHeight + 0.16, facade - reach],
    [cx + canopyWidth / 2, floor + doorHeight + 0.16, facade - reach],
    [cx + canopyWidth / 2, floor + doorHeight + 0.63, facade + 0.03],
    [cx - canopyWidth / 2, floor + doorHeight + 0.63, facade + 0.03],
    [0, 0, canopyWidth / 1.8, 0, canopyWidth / 1.8, 0.91, 0, 0.91]
  );
  b.box('trim', cx, floor + doorHeight + 0.1, facade - reach, canopyWidth, 0.12, 0.12);
  for (const side of [-1, 1])
    b.box(
      'timber',
      cx + side * (canopyWidth / 2 - 0.17),
      floor + doorHeight / 2,
      facade - reach + 0.18,
      0.15,
      doorHeight + 0.15,
      0.15
    );
  const stairWidth = Math.min(w * 0.61, doorway * 1.5),
    steps = Math.max(3, Math.ceil(floor / 0.14));
  for (let i = 0; i < steps; i++) {
    const top = ((i + 1) * floor) / steps,
      depth = 0.42;
    b.box(
      'granite',
      cx,
      top / 2,
      facade - (steps - i - 0.5) * depth,
      stairWidth + 0.035 * (steps - i),
      top,
      depth - 0.012,
      0,
      0.89 + 0.13 * noise(i, 23)
    );
  }
  const foot = facade - steps * 0.42;
  b.box('granite', cx, -0.024, foot - 0.48, stairWidth + 0.47, 0.062, 1.05);
  const railX = cx - stairWidth * 0.52;
  for (const y of [0.3, 0.66])
    tube(b, [railX, y, foot - 0.09], [railX, floor + y, facade - 0.08], 0.042, 0.042, 'bamboo', 9);
  for (let j = 0; j < 3; j++) {
    const t = j / 2,
      z = foot + (facade - foot) * t;
    tube(b, [railX, t * floor, z], [railX, t * floor + 0.75, z], 0.049, 0.045, 'bamboo');
  }
}

export function createCourtyard(config) {
  const { garden, temple, veranda } = config,
    basin = { ...courtyardDefaults.basin, ...config.basin },
    kuri = { ...courtyardDefaults.kuri, ...config.kuri };
  const materials = makeMaterials(config.wall?.pattern || 'weathered');
  const granite = texture('wet-granite', 224, 224, (u, v, x, y) => {
    const n =
      (noise(x + 77, y) - 0.5) * 48 + (noise(u * 22, v * 21) - 0.5) * 27 + (noise(u * 7, v * 6) - 0.5) * 15;
    return [99 + n, 103 + n, 93 + n];
  });
  const clay = texture('court-earth', 224, 224, (u, v, x, y) => {
    const n = noise(u * 15, v * 16) * 15 + noise(x + 3, y) * 13 + noise(u * 4, v * 4) * 18;
    return [61 + n, 68 + n, 44 + n];
  });
  const tile = texture('kuri-kawara', 256, 256, (u, v, x, y) => {
    const wave = (1 - Math.cos(TAU * u * 12)) * 0.5;
    const seam = (v * 7) % 1,
      grain = (noise(x, y) - 0.5) * 9,
      edge = seam < 0.1 ? -13 * (1 - seam / 0.1) : 0;
    const n = grain + wave ** 5 * 24 + edge + noise(u * 15, v * 19) * 7;
    return [58 + n, 66 + n, 68 + n];
  });
  const pool = texture('basin-water', 192, 192, (u, v) => {
    const ray = Math.hypot(u - 0.366, v - 0.568),
      ripple = 0.5 + 0.5 * Math.cos(ray * 112 + 0.6 * noise(u * 5, v * 5));
    const light = ripple ** 8 * (1 - Math.min(1, ray * 1.37)) * 28;
    const canopy = 13 * noise(u * 4 + 4, v * 4) + 6 * noise(u * 15, v * 14);
    return [35 + canopy + light, 57 + canopy + light, 49 + canopy + light];
  });
  const moss = texture('court-moss', 192, 192, (u, v, x, y) => {
    const n = 9 * noise(u * 7, v * 9) + 28 * noise(x + 13, y) + 17 * noise(u * 35, v * 36);
    return [69 + n, 82 + n, 43 + n * 0.68];
  });
  Object.assign(materials, {
    basalt: surface(0xffffff, granite),
    granite: surface(0xd5d0c1, granite),
    inscription: surface(0xffffff, inscribedGranite(), 0.68),
    earth: surface(0xffffff, clay),
    moss: surface(0xffffff, moss),
    camellia: surface(0x4b693c, undefined, 0.66),
    petal: surface(0xc0a39a),
    bark: surface(0x615b47),
    fern: surface(0x637342),
    bamboo: surface(0x8d9162),
    freshBamboo: surface(0xb4a279),
    wetBamboo: surface(0x2d3b33),
    tie: surface(0x464337),
    water: surface(0xffffff, pool, 0.24),
    trickle: surface(0xb8c7b7, undefined, 0.16),
    tile: surface(0xffffff, tile, 0.74),
    plaster: surface(0xe7dfc9),
    window: surface(0x55574d),
  });
  const b = new Joinery(materials),
    facade = garden.depth / 2 + 0.42 + veranda.depth,
    rear = facade + temple.depth;
  const settings = { ...config, basin, kuri };
  kuriHall(b, settings, facade);
  northCourt(b, settings, -temple.width * 0.1, rear + 1.3 + basin.courtDepth * 0.49, rear);
  const group = b.finish();
  for (const mesh of group.children) if (mesh.name === 'moss' || mesh.name === 'basalt') smoothPebbles(mesh);
  group.name = 'Kuri entrance and northern tsukubai court';
  return group;
}
