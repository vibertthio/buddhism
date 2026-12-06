import * as THREE from 'three';
import { addFallenLeaves, addWinterTwigs, leafPalette, winterForks } from '../garden-atlas/foliage.js';
import { mossHeight } from './moss.js';

export function sequence(seed) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}
const TAU = 2 * Math.PI;
const leafOutline = [
  [0, -1],
  [0.11, -0.36],
  [0.58, -0.8],
  [0.4, -0.21],
  [0.85, -0.5],
  [0.5, 0.02],
  [0.91, -0.03],
  [0.49, 0.25],
  [0.65, 0.35],
  [0.1, 0.57],
  [0, 0.83],
  [-0.18, 0.5],
  [-0.71, 0.33],
  [-0.46, 0.13],
  [-0.94, -0.06],
  [-0.44, -0.18],
  [-0.78, -0.55],
  [-0.34, -0.3],
  [-0.48, -0.79],
  [-0.12, -0.34],
];
function sprayMap(kind, season, warmMaple) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext('2d'),
    rand = sequence(kind === 'maple' ? 562 : kind === 'pine' ? 195 : 940);
  const palette = leafPalette(kind, season, warmMaple);
  const opening = kind === 'maple' && season === 'spring';
  const twig = (ax, ay, bx, by, width, ink) => {
    ctx.strokeStyle = ink;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(bx, by);
    ctx.stroke();
  };
  const fills = [],
    patches = [];
  for (let i = 0; i < 16; i++) {
    const az = (i / 16) * TAU + rand() * 0.2,
      r = 58 + rand() * 44;
    const tx = 127 + Math.cos(az) * r,
      ty = 126 + Math.sin(az) * r * 0.8;
    twig(128, 139, tx, ty, 1.3, kind === 'pine' ? '#665a3e' : opening ? '#876c50' : '#5b593e');
    if (opening) {
      ctx.fillStyle = '#ca8f59';
      ctx.beginPath();
      ctx.ellipse(tx, ty, 2.1, 4.4, az + Math.PI / 2, 0, TAU);
      ctx.fill();
    }
    for (let k = 0; k < (opening ? 4 : 9); k++) {
      const a = rand() * TAU,
        rp = rand() * 14;
      patches.push({
        x: tx + Math.cos(a) * rp,
        y: ty + Math.sin(a) * rp,
        r: (5 + rand() * 9) * (opening ? 0.72 : 1),
        ink: palette[Math.floor(rand() * 3)],
      });
    }
    for (let j = 0; j < (opening ? 13 : 23); j++) {
      const a = rand() * TAU,
        rad = Math.sqrt(rand()) * (16 + rand() * 13);
      fills.push({
        x: tx + Math.cos(a) * rad,
        y: ty + Math.sin(a) * rad,
        s: (3.3 + rand() * 4.6) * (opening ? 0.78 : 1),
        az: a,
        index: Math.floor(rand() * 5),
        tier: i,
      });
    }
  }
  for (const patch of patches) {
    ctx.fillStyle = patch.ink;
    ctx.beginPath();
    for (let i = 0; i < 13; i++) {
      const a = (i * TAU) / 13,
        r = patch.r * (0.6 + rand() * 0.4),
        x = patch.x + Math.cos(a) * r,
        y = patch.y + Math.sin(a) * r * 0.8;
      if (!i) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
  }
  fills.sort((a, b) => b.y - a.y);
  for (const leaf of fills) {
    const l = Math.min(palette.length - 1, leaf.index + Math.floor((1 - leaf.y / 256) * 2.5));
    ctx.fillStyle = palette[l];
    if (kind === 'pine') {
      for (let j = 0; j < 11; j++) {
        const a = rand() * TAU;
        twig(
          leaf.x,
          leaf.y,
          leaf.x + Math.cos(a) * (4 + rand() * 9),
          leaf.y + Math.sin(a) * (4 + rand() * 7),
          1.2 + rand(),
          palette[Math.max(0, l - (j % 2))]
        );
      }
    } else if (kind === 'maple') {
      ctx.save();
      ctx.translate(leaf.x, leaf.y);
      ctx.rotate(leaf.az);
      ctx.scale(leaf.s, leaf.s);
      ctx.beginPath();
      leafOutline.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    } else {
      ctx.beginPath();
      ctx.ellipse(leaf.x, leaf.y, leaf.s * 0.69, leaf.s * 1.15, leaf.az, 0, TAU);
      ctx.fill();
      twig(
        leaf.x,
        leaf.y,
        leaf.x + Math.sin(leaf.az) * leaf.s * 0.65,
        leaf.y - Math.cos(leaf.az) * leaf.s * 0.65,
        0.6,
        palette[Math.min(palette.length - 1, l + 1)]
      );
    }
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}
const V = (x, y, z) => new THREE.Vector3(x, y, z);
export function plantGarden(config, layout) {
  const result = new THREE.Group();
  result.name = 'Maples, camellias and garden pines';
  const season = config.choon.season || 'summer';
  const winterTips = [],
    leafFallTrees = [];
  const rand = sequence(25187),
    leaves = { maple: [], amberMaple: [], pine: [], camellia: [] },
    bark = [],
    dummy = new THREE.Object3D(),
    up = V(0, 1, 0),
    color = new THREE.Color();
  function limb(a, b, r, tint) {
    const direction = b.clone().sub(a);
    dummy.position.lerpVectors(a, b, 0.5);
    dummy.scale.set(r, direction.length() + r * 0.24, r);
    dummy.quaternion.setFromUnitVectors(up, direction.normalize());
    dummy.updateMatrix();
    bark.push([dummy.matrix.clone(), new THREE.Color(tint).multiplyScalar(0.79 + rand() * 0.23)]);
  }
  function spray(at, size, kind, brightness) {
    const a = rand() * TAU;
    for (let j = 0; j < 3; j++) {
      dummy.position.set(
        at.x + (rand() - 0.5) * size * 0.2,
        at.y + (rand() - 0.5) * size * 0.16,
        at.z + (rand() - 0.5) * size * 0.2
      );
      dummy.rotation.set(
        j === 0 ? -1.3 + rand() * 0.26 : j === 1 ? -0.36 - rand() * 0.28 : 0.17 + rand() * 0.45,
        a + j * 1.64,
        (rand() - 0.5) * 0.43,
        'YXZ'
      );
      dummy.scale.set(size * (1.68 + rand() * 0.46), size * (kind === 'pine' ? 0.89 : 1.62), 1);
      dummy.updateMatrix();
      const k = brightness * (0.83 + rand() * 0.24);
      color.setRGB(k, k * (0.98 + rand() * 0.04), k * 0.95);
      leaves[kind].push([dummy.matrix.clone(), color.clone()]);
    }
  }
  let mapleIndex = 0;
  function broadleaf(x, z, height, kind = 'maple', spread = 0.51, lean = 0, distant = false) {
    const autumnMaple = season === 'autumn' && kind === 'maple';
    const canopyKind = autumnMaple && mapleIndex++ % 3 === 1 ? 'amberMaple' : kind;
    if (autumnMaple && Math.abs(x) < c.width / 2 && Math.abs(z) < c.depth / 2) {
      leafFallTrees.push({ x, z, radius: height * spread * 1.25 });
    }
    const pos = V(x, -0.04, z),
      tint = kind === 'maple' ? '#666555' : '#514838',
      r = height * (kind === 'maple' ? 0.021 : 0.022);
    const first = V(x + Math.sin(lean) * height * 0.095, height * 0.25, z + Math.cos(lean) * height * 0.1);
    const second = V(
      x + Math.sin(lean + 0.9) * height * 0.16,
      height * 0.5,
      z + Math.cos(lean + 0.5) * height * 0.13
    );
    const third = V(
      x + Math.sin(lean + 1.0) * height * 0.12,
      height * 0.76,
      z + Math.cos(lean + 0.9) * height * 0.11
    );
    limb(pos, first, r * 1.63, tint);
    limb(first, second, r * 1.36, tint);
    limb(second, third, r * 0.83, tint);
    // Branches fork and curve out over the moss before terminating in leaf sprays.
    for (let i = 0; i < (distant ? 4 : 6); i++) {
      const a = i * 2.39996 + rand() * 0.58 + lean,
        tip = 0.53 + rand() * 0.27;
      const start =
        i % 3 === 0
          ? first
          : i % 3 === 1
            ? first.clone().lerp(second, 0.72)
            : second.clone().lerp(third, 0.32);
      const crown = V(
        x + Math.cos(a) * height * spread * 0.48,
        height * tip,
        z + Math.sin(a) * height * spread * 0.5
      );
      const knee = V(
        start.x + Math.cos(a) * height * 0.16,
        start.y + height * (0.095 + rand() * 0.057),
        start.z + Math.sin(a) * height * 0.14
      );
      limb(start, knee, r * 0.79, tint);
      limb(knee, crown, r * 0.54, tint);
      for (let j = 0; j < (distant ? 3 : 5); j++) {
        const az = a + (j - 1.65) * 0.69 + rand() * 0.32,
          run = height * spread * (0.28 + rand() * 0.58);
        const out = V(
          crown.x + Math.cos(az) * run,
          crown.y + height * (0.02 + rand() * 0.17),
          crown.z + Math.sin(az) * run
        );
        const elbow = crown.clone().lerp(out, 0.48);
        elbow.y -= height * 0.041;
        limb(crown, elbow, r * 0.29, tint);
        limb(elbow, out, r * 0.14, tint);
        const size = height * (distant ? 0.34 : 0.235) * (0.79 + rand() * 0.47);
        if (season === 'winter' && kind === 'maple') winterForks(winterTips, elbow, out, size * 0.45);
        spray(out, size, canopyKind, 0.76 + (out.y / height) * 0.2);
        if (!distant) {
          const fork = V(
            elbow.x + Math.cos(az + 0.72) * run * 0.59,
            out.y + size * 0.13,
            elbow.z + Math.sin(az + 0.72) * run * 0.59
          );
          limb(elbow, fork, r * 0.12, tint);
          if (season === 'winter' && kind === 'maple') winterForks(winterTips, elbow, fork, size * 0.32);
          spray(fork, size * 0.89, canopyKind, 0.84 + rand() * 0.13);
        }
      }
    }
    if (kind === 'camellia' && !distant)
      for (let i = 0; i < 8; i++) {
        const a = i * 2.4,
          radius = height * (0.21 + rand() * 0.12);
        const tip = V(x + Math.cos(a) * radius, height * (0.39 + rand() * 0.21), z + Math.sin(a) * radius);
        limb(first, tip, r * 0.4, tint);
        spray(tip, height * 0.23, 'camellia', 0.83 + rand() * 0.16);
      }
  }
  function prunedPine(x, z, height, spread = 1) {
    const ax = rand() * TAU,
      root = V(x, 0, z),
      joint = V(x + Math.cos(ax) * height * 0.12, height * 0.31, z + Math.sin(ax) * height * 0.12);
    const cap = V(
      x + Math.cos(ax + 0.8) * height * 0.19,
      height * 0.94,
      z + Math.sin(ax + 0.8) * height * 0.19
    );
    limb(root, joint, height * 0.041, '#5a5245');
    limb(joint, cap, height * 0.026, '#544d43');
    for (let i = 0; i < 17; i++) {
      const t = i / 17,
        a = ax + i * 2.4,
        from = joint.clone().lerp(cap, t),
        radius = height * (0.41 - 0.26 * t) * spread * (0.77 + rand() * 0.34);
      const elbow = V(
        from.x + Math.cos(a) * radius * 0.71,
        from.y - 0.04 * height,
        from.z + Math.sin(a) * radius * 0.71
      );
      const end = V(from.x + Math.cos(a) * radius, from.y + 0.06 * height, from.z + Math.sin(a) * radius);
      limb(from, elbow, height * (0.016 - 0.006 * t), '#615749');
      limb(elbow, end, height * 0.009, '#625a4a');
      const k = height * (0.23 - 0.09 * t) * spread;
      for (let j = 0; j < 4; j++) {
        const p = j * 2.4 + a;
        spray(
          V(end.x + Math.cos(p) * k * 0.48, end.y + rand() * k * 0.22, end.z + Math.sin(p) * k * 0.48),
          k,
          'pine',
          0.85 + rand() * 0.19
        );
      }
    }
    spray(cap, height * 0.18, 'pine', 1.05);
  }
  function shrub(x, z, h, kind = 'camellia') {
    for (let i = 0; i < 14; i++) {
      const a = i * 2.4,
        r = h * (0.17 + 0.53 * rand());
      spray(
        V(x + Math.cos(a) * r, h * (0.49 + 0.37 * rand()), z + Math.sin(a) * r),
        h * (0.69 + 0.34 * rand()),
        kind,
        0.72 + rand() * 0.21
      );
    }
  }
  const c = layout.choon,
    f = layout.forms,
    d = layout.daio,
    h = layout.hatto,
    g = layout.sanmon;
  [
    [-0.39, 0.27, 0.91, 2.35],
    [0.38, 0.3, 0.87, -1.3],
    [-0.38, -0.18, 0.82, -2.3],
    [0.35, -0.26, 0.88, 0.55],
    [-0.16, -0.34, 0.73, 0.32],
    [0.17, -0.36, 0.64, 2.1],
  ].forEach(([xx, zz, scale, angle]) =>
    broadleaf(xx * c.width, zz * c.depth, config.choon.mapleHeight * scale, 'maple', 0.46, angle)
  );
  for (const [xx, zz, hi] of [
    [-0.35, -0.31, 0.76],
    [0.24, -0.3, 0.81],
    [0.4, 0.1, 0.64],
    [-0.38, 0.01, 0.48],
    [0.32, 0.29, 0.56],
  ])
    shrub(xx * c.width, zz * c.depth, hi);
  broadleaf(f.x - f.width * 0.17, f.z, 2.65, 'camellia', 0.49, 1);
  broadleaf(layout.toyo.x - 4.4, layout.toyo.z - 4.6, 4.8, 'maple', 0.44, 1.5);
  broadleaf(layout.toyo.x + 4.1, layout.toyo.z - 2.6, 5.2, 'maple', 0.41, -1.3);
  const dz = d.z + d.depth / 2;
  [
    [-0.42, 0.09, 4.4],
    [-0.4, 0.36, 4.2],
    [-0.29, 0.42, 3.65],
    [0.37, 0.4, 3.18],
    [0.45, 0.25, 3.5],
  ].forEach(([xx, zz, hh]) => prunedPine(d.x + d.width * xx, d.z + d.depth * zz, hh));
  for (const side of [-1, 1])
    for (let i = 0; i < 8; i++)
      shrub(d.x + side * d.width * (0.15 + i * 0.04), dz - 1.0 - rand() * 1.2, 0.74 + rand() * 0.85);
  const left = d.x - d.width / 2,
    right = Math.max(c.width / 2, f.width / 2) + 4;
  for (let i = 0; i < 15; i++)
    broadleaf(left - 4 - rand() * 3, -14 + i * 4.0, 5 + rand() * 3.7, 'maple', 0.58, rand() * TAU, true);
  for (let i = 0; i < 15; i++)
    broadleaf(
      right + 5 + rand() * 4,
      -12 + i * 4.3,
      5 + rand() * 4.5,
      i % 3 ? 'maple' : 'camellia',
      0.55,
      rand() * TAU,
      true
    );
  for (let i = 0; i < 9; i++)
    broadleaf(
      left + (i * (right - left)) / 8,
      -16.4 - rand() * 3,
      5.9 + rand() * 3.4,
      'maple',
      0.55,
      rand() * TAU,
      true
    );
  for (const side of [-1, 1])
    for (let i = 0; i < 12; i++) {
      const z = h.z - h.depth * 0.6 + (i * (g.z - h.z + g.width * 1.7)) / 11;
      const x = h.x + side * (Math.max(h.width / 2, g.width * 0.64) + 4.0 + rand() * 5.0);
      if (Math.hypot(x - (g.x + g.width * 0.92), z - (g.z - 5.1)) < 3.0) continue;
      if (i % 3) broadleaf(x, z, 5.8 + rand() * 4.8, i % 4 ? 'maple' : 'camellia', 0.5, rand() * TAU, true);
      else prunedPine(x, z, 5.2 + rand() * 2.8, 0.88);
      shrub(x + side * (rand() - 0.7), z + 1.5, 0.96 + rand() * 0.6);
    }
  function batch(name, geometry, material, items) {
    const mesh = new THREE.InstancedMesh(geometry, material, items.length);
    items.forEach(([matrix, tint], i) => {
      mesh.setMatrixAt(i, matrix);
      mesh.setColorAt(i, tint);
    });
    mesh.name = name;
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.computeBoundingSphere();
    result.add(mesh);
  }
  batch(
    'Trunks and forked branches',
    new THREE.CylinderGeometry(0.61, 1, 1, 5, 1, true),
    new THREE.MeshLambertMaterial(),
    bark
  );
  const plane = new THREE.PlaneGeometry();
  for (const [kind, items] of Object.entries(leaves)) {
    if (!items.length || (season === 'winter' && kind === 'maple')) continue;
    const warmMaple = kind === 'amberMaple';
    const map = sprayMap(warmMaple ? 'maple' : kind, season, warmMaple);
    const material = new THREE.MeshBasicMaterial({
      map,
      side: THREE.DoubleSide,
      alphaTest: 0.33,
      alphaToCoverage: true,
    });
    material.userData.weatherSurface = 'foliage';
    batch(kind + ' canopy', plane, material, items);
  }
  addWinterTwigs(result, winterTips);
  if (leafFallTrees.length) {
    const courtyardFloor = (x, z) => {
      if (Math.abs(x) > c.width / 2 - 0.09 || Math.abs(z) > c.depth / 2 - 0.09) return null;
      return mossHeight(c, x, z);
    };
    addFallenLeaves(result, leafFallTrees, courtyardFloor, sequence(76549), 72);
  }
  return result;
}
