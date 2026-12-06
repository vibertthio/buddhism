import * as THREE from 'three';
import { createGarden, rockGeometry, textureTile } from '../ryoan-ji/garden.js';
import { noise } from '../ryoan-ji/architecture.js';
import { sequence } from './planting.js';

const TAU = Math.PI * 2;
function mossField(area) {
  const geo = new THREE.PlaneGeometry(area.width, area.depth, 72, 58);
  geo.rotateX(-Math.PI / 2);
  const p = geo.attributes.position,
    colors = [],
    color = new THREE.Color();
  const green = new THREE.Color('#d0d08e'),
    soil = new THREE.Color('#c1b087');
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      z = p.getZ(i),
      u = x / area.width,
      v = z / area.depth;
    const edge = Math.min(area.width / 2 - Math.abs(x), area.depth / 2 - Math.abs(z));
    const n = noise(x * 1.12 + 5, z * 1.1 + 21),
      corners = Math.min(1, Math.sqrt(u * u + v * v) * 1.3);
    const rootTrail = Math.sin(z * 0.56 + x * 0.56) * 0.82 + x + 0.7;
    const worn =
      (Math.exp(-rootTrail * rootTrail * 0.72) * 0.53 + Math.max(0, 0.6 - n) * 0.8) * (1 - corners * 0.55);
    color
      .copy(green)
      .lerp(soil, THREE.MathUtils.clamp(worn, 0, 1))
      .multiplyScalar(0.8 + 0.22 * n + 0.12 * noise(x * 3, z * 3));
    const y =
      0.018 +
      Math.min(Math.max(0, edge / 0.48), 1) * (0.035 + 0.08 * n + 0.15 * Math.exp(-(u * u * 8 + v * v * 10)));
    p.setY(i, y);
    colors.push(color.r, color.g, color.b);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const tile = textureTile('moss');
  tile.repeat.set(area.width / 1.3, area.depth / 1.3);
  const mat = new THREE.MeshStandardMaterial({
    map: tile,
    color: new THREE.Color().setRGB(1.74, 1.82, 1.45),
    vertexColors: true,
    roughness: 1,
    bumpMap: tile,
    bumpScale: 0.026,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  mesh.name = 'Rolling moss carpet';
  return mesh;
}
const shoulderBevel = 0.22;
const diagonalLength = Math.hypot(1, 0.95);
function shoulderDistance(area, x, z) {
  return (x + z * 0.95 - area.width * 0.285) / diagonalLength;
}
function sandHeight(area, cfg, x, z) {
  const d = shoulderDistance(area, x, z);
  const rise = cfg.wedgeHeight;
  const end = shoulderDistance(area, area.width / 2, area.depth / 2);
  const bevel = Math.min(1, Math.max(0, d / shoulderBevel));
  const slope = Math.max(0, (d - shoulderBevel) / (end - shoulderBevel));
  return 0.024 + rise * (0.8 * bevel + 0.2 * slope);
}
function raisedGravel(area, cfg) {
  // Cut the rectangular gravel bed exactly at the lip and crown of the bevel.
  // All faces use coordinates from the same metre-scale rake texture.
  const w = area.width / 2,
    d = area.depth / 2;
  const rectangle = [
    [-w, -d],
    [-w, d],
    [w, d],
    [w, -d],
  ];
  function clip(poly, edge, keepAbove) {
    const out = [];
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i],
        b = poly[(i + 1) % poly.length];
      const da = shoulderDistance(area, ...a) - edge,
        db = shoulderDistance(area, ...b) - edge;
      if (keepAbove ? da >= 0 : da <= 0) out.push(a);
      if (da * db < 0) {
        const t = da / (da - db);
        out.push([a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]);
      }
    }
    return out;
  }
  const pos = [],
    uv = [],
    tri = [];
  const vertex = (x, y, z) => {
    pos.push(x, y, z);
    uv.push(0.5 + x / area.width, 0.5 - z / area.depth);
  };
  for (const poly of [
    clip(rectangle, 0, false),
    clip(clip(rectangle, 0, true), shoulderBevel, false),
    clip(rectangle, shoulderBevel, true),
  ]) {
    const start = pos.length / 3;
    for (const [x, z] of poly) vertex(x, sandHeight(area, cfg, x, z), z);
    for (let j = 1; j < poly.length - 1; j++) tri.push(start, start + j, start + j + 1);
    for (let j = 0; j < poly.length; j++) {
      const [x0, z0] = poly[j],
        [x1, z1] = poly[(j + 1) % poly.length];
      const rim =
        (Math.abs(x0 - x1) < 0.000001 && Math.abs(Math.abs(x0) - w) < 0.000001) ||
        (Math.abs(z0 - z1) < 0.000001 && Math.abs(Math.abs(z0) - d) < 0.000001);
      if (!rim) continue;
      const k = pos.length / 3;
      vertex(x0, sandHeight(area, cfg, x0, z0), z0);
      vertex(x1, sandHeight(area, cfg, x1, z1), z1);
      vertex(x1, -0.04, z1);
      vertex(x0, -0.04, z0);
      tri.push(k, k + 3, k + 2, k, k + 2, k + 1);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(tri);
  geo.computeVertexNormals();
  return geo;
}
function setStone(group, mat, x, z, width, depth, height, angle, seed, y = 0.11) {
  const mesh = new THREE.Mesh(rockGeometry({ width, depth, height, seed }), mat);
  mesh.rotation.y = angle;
  mesh.position.set(x, y, z);
  mesh.castShadow = mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}
function gravelTexture(f, cfg) {
  const width = 896,
    height = Math.round((896 * f.depth) / f.width),
    canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d'),
    out = ctx.createImageData(width, height),
    rand = sequence(14411);
  const mx = -f.width * 0.17,
    limit = cfg.ringRadius + 1.1;
  for (let py = 0; py < height; py++)
    for (let px = 0; px < width; px++) {
      const x = (px / width - 0.5) * f.width,
        z = (py / height - 0.5) * f.depth,
        r = Math.hypot(x - mx, z);
      const line = Math.cos((TAU * (z + 0.12 * Math.sin(x * 0.65))) / cfg.rakeSpacing);
      const ring = Math.cos((TAU * (r - cfg.ringRadius)) / cfg.rakeSpacing);
      const blend = THREE.MathUtils.smoothstep(r, limit, limit + 0.35);
      const triangle = THREE.MathUtils.smoothstep(shoulderDistance(f, x, z), 0, shoulderBevel);
      const angle = Math.cos((TAU * (x * 0.67 + z * 0.74)) / cfg.rakeSpacing);
      const marks = (ring * (1 - blend) + line * blend) * (1 - triangle) + triangle * angle;
      const grain = (rand() - 0.5) * 27,
        pebble = rand() > 0.955 ? -18 : 0,
        t = 196 + marks * (8.8 + 5 * triangle) - triangle * 9 + grain + pebble;
      const idx = 4 * (py * width + px);
      out.data[idx] = t + 5;
      out.data[idx + 1] = t + 4;
      out.data[idx + 2] = t;
      out.data[idx + 3] = 255;
    }
  ctx.putImageData(out, 0, 0);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  return map;
}
function addForms(group, forms, cfg, stone, moss, b) {
  const map = gravelTexture(forms, cfg);
  const sand = new THREE.MeshStandardMaterial({ map, bumpMap: map, bumpScale: 0.024, roughness: 0.96 });
  const field = new THREE.Mesh(raisedGravel(forms, cfg), sand);
  field.name = 'Shirakawa gravel with raised triangular shoulder';
  field.position.set(forms.x, 0, forms.z);
  field.castShadow = field.receiveShadow = true;
  group.add(field);
  const cx = forms.x - forms.width * 0.17;
  const geo = new THREE.CylinderGeometry(cfg.ringRadius, cfg.ringRadius * 1.02, 0.068, 80);
  const circle = new THREE.Mesh(geo, moss);
  circle.position.set(cx, 0.051, forms.z);
  circle.receiveShadow = true;
  group.add(circle);
  setStone(
    group,
    stone,
    cx + cfg.ringRadius * 0.68,
    forms.z - cfg.ringRadius * 0.88,
    0.51,
    0.36,
    0.39,
    0.14,
    71,
    0.06
  );
  const wellX = forms.x + forms.width * 0.218,
    wellZ = forms.z + forms.depth * 0.13,
    side = cfg.wellWidth;
  const highest = sandHeight(forms, cfg, wellX - forms.x + side * 0.71, wellZ - forms.z + side * 0.71);
  const plinthTop = highest + 0.05,
    wellLift = plinthTop - 0.079;
  b.box('rock', wellX, (plinthTop - 0.007) / 2, wellZ, side * 1.42, plinthTop + 0.007, side * 1.42, 0, 1.14);
  for (const sign of [-1, 1]) {
    b.box('wellstone', wellX + sign * side * 0.42, 0.27 + wellLift, wellZ, side * 0.16, 0.46, side, 0, 0.94);
    b.box(
      'wellstone',
      wellX,
      0.27 + wellLift,
      wellZ + sign * side * 0.42,
      side * 0.7,
      0.46,
      side * 0.16,
      0,
      1.04
    );
  }
  b.box('underside', wellX, 0.27 + wellLift, wellZ, side * 0.79, 0.023, side * 0.79);
  const n = Math.max(9, Math.round(side / 0.059)),
    radius = ((side * 1.06) / n) * 0.48;
  const sticks = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(radius, radius * 1.08, side * 1.08, 10),
    new THREE.MeshStandardMaterial({ color: '#bfa36b', roughness: 0.8 }),
    n
  );
  const rings = new THREE.InstancedMesh(
    new THREE.TorusGeometry(radius * 0.99, 0.008, 4, 9),
    new THREE.MeshStandardMaterial({ color: '#765c3a', roughness: 1 }),
    n * 3
  );
  const dummy = new THREE.Object3D(),
    rand = sequence(42);
  for (let i = 0; i < n; i++) {
    const xx = wellX + side * 1.06 * ((i + 0.5) / n - 0.5),
      yy = 0.507 + wellLift + radius + rand() * 0.008,
      zz = wellZ + (rand() - 0.5) * 0.036;
    dummy.position.set(xx, yy, zz);
    dummy.rotation.set(Math.PI / 2, 0, 0);
    dummy.updateMatrix();
    sticks.setMatrixAt(i, dummy.matrix);
    for (let j = 0; j < 3; j++) {
      dummy.position.set(xx, yy, zz + side * [-0.5, 0.02, 0.5][j] + (j === 1 ? (rand() - 0.5) * 0.15 : 0));
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      rings.setMatrixAt(i * 3 + j, dummy.matrix);
    }
  }
  sticks.castShadow = rings.castShadow = true;
  group.add(sticks, rings);
  for (const sign of [-1, 1])
    b.box(
      'iron',
      wellX,
      0.517 + wellLift + radius * 2,
      wellZ + sign * 0.33 * side,
      side * 1.07,
      0.012,
      0.016
    );
}
export function buildGardens(config, l, b) {
  const group = new THREE.Group();
  group.name = 'Kennin-ji gardens';
  const c = l.choon,
    tile = textureTile('rock');
  const stone = new THREE.MeshStandardMaterial({
    map: tile,
    bumpMap: tile,
    bumpScale: 0.04,
    vertexColors: true,
    roughness: 0.95,
  });
  const green = new THREE.MeshStandardMaterial({
    color: new THREE.Color().setRGB(1.03, 1.48, 0.58),
    map: textureTile('moss'),
    roughness: 1,
  });
  const lawn = mossField(c);
  lawn.position.set(c.x, 0, c.z);
  group.add(lawn);
  const H = config.choon.stoneHeight;
  const trio = [
    [0.01, -0.015, 0.94, 0.88, 1, 0.26, 381],
    [-0.094, 0.006, 0.85, 0.66, 0.6, -0.27, 701],
    [0.096, 0.028, 0.85, 0.77, 0.67, -0.4, 126],
  ];
  for (const [xx, zz, w, d, h, rot, seed] of trio)
    setStone(group, stone, c.width * xx, c.depth * zz, w, d, H * h, rot, seed, 0.19);
  [
    [0.29, -0.032, 1.42, 0.96, 0.48, 0.15, 451],
    [-0.25, -0.055, 1.24, 0.86, 0.42, 0.4, 574],
    [-0.14, 0.27, 1.46, 0.82, 0.43, -0.58, 51],
    [0.14, 0.2, 0.85, 0.58, 0.21, 0.5, 92],
    [-0.09, -0.23, 0.77, 0.54, 0.31, 0.25, 112],
  ].forEach(([x, z, w, d, h, a, s]) => setStone(group, stone, c.width * x, c.depth * z, w, d, h, a, s));
  addForms(group, l.forms, config.forms, stone, green, b);
  const d = l.daio,
    scale = config.daio.stoneScale;
  const isles = [
    [-0.37, 0.31, 1.4, 0.92, 1.15, 1],
    [-0.32, 0.36, 0.99, 0.87, 0.68, 1],
    [-0.23, 0.39, 1.18, 0.82, 0.72, 2],
    [0.21, 0.37, 1.04, 0.83, 0.7, 3],
    [0.28, 0.35, 1.48, 1.04, 1.28, 3],
    [0.35, 0.37, 0.89, 0.8, 0.58, 3],
    [-0.421, -0.1, 0.93, 0.78, 0.55, 4],
    [-0.41, -0.04, 0.8, 0.62, 0.39, 4],
  ];
  const rocks = isles.map(([x, z, w, dp, h, gr], i) => ({
    group: gr,
    x: x * d.width,
    z: z * d.depth,
    width: w * scale,
    depth: dp * scale,
    height: h * scale,
    rotation: ((i * 37) % 80) - 30,
    seed: 383 + i * 41,
  }));
  const dry = createGarden({
    garden: { width: d.width, depth: d.depth },
    stones: rocks,
    sand: { pattern: 'islands', spacing: config.daio.rakeSpacing, angle: 0 },
    moss: { enabled: true, margin: 0.29 },
  });
  dry.name = 'Daiō-en dry ocean';
  dry.position.set(d.x, 0, d.z);
  group.add(dry);
  return group;
}
