import * as THREE from 'three';

import { addFallenLeaves, addWinterTwigs, leafPalette, winterForks } from '../garden-atlas/foliage.js';
import { environmentDefaults } from './environment-defaults.js';
import { pondPlanting, pondShoreDistance, pondApproachDistance } from './pond.js';

function randomGenerator(seed) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

const TAU = Math.PI * 2;
const textureSeeds = { maple: 7659, beech: 8003, pine: 6993, bronze: 9011 };

function drawMapleLeaf(ctx, x, y, radius, tilt, narrow) {
  const cs = Math.cos(tilt) * radius;
  const sn = Math.sin(tilt) * radius;
  const points = narrow
    ? [
        [0, -1],
        [0.38, -0.22],
        [0.37, 0.32],
        [0, 0.82],
        [-0.39, 0.28],
        [-0.31, -0.26],
      ]
    : [
        [0, -1],
        [0.18, -0.34],
        [0.61, -0.72],
        [0.43, -0.12],
        [0.94, -0.23],
        [0.47, 0.27],
        [0.52, 0.48],
        [0, 0.64],
        [-0.54, 0.51],
        [-0.47, 0.24],
        [-0.96, -0.27],
        [-0.41, -0.17],
        [-0.62, -0.73],
        [-0.19, -0.32],
      ];
  ctx.beginPath();
  for (let i = 0; i < points.length; i++) {
    const [a, b] = points[i];
    const px = x + a * cs - b * sn;
    const py = y + a * sn + b * cs;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
}

// A texture is one open spray of twigs and individual leaves. Overlapping tilted
// sprays attach to real 3D branches so parallax and gaps survive a walk around a tree.
function leafSpray(kind, seed, season, variant) {
  const random = randomGenerator(seed);
  const palette = leafPalette(kind, season, variant === 1);
  const opening = season === 'spring' && kind !== 'pine';
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const tips = [];
  const pine = kind === 'pine';
  for (let i = 0; i < 36; i++) {
    const angle = i * 2.399963 + random() * 0.44;
    const radius = Math.sqrt((i + 2) / 38) * (0.75 + 0.23 * random());
    const tx = 127 + Math.cos(angle) * radius * 111;
    const ty = 126 + Math.sin(angle) * radius * (pine ? 89 : 103);
    const elbowX = (tx + 127) * 0.5 + (random() - 0.5) * 21;
    const elbowY = (ty + 147) * 0.5 + (random() - 0.5) * 18;
    ctx.strokeStyle = pine ? '#3e3d2d' : opening ? '#80654e' : '#514634';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(125, 149);
    ctx.quadraticCurveTo(elbowX, elbowY, tx, ty);
    ctx.stroke();
    if (opening) {
      ctx.fillStyle = '#ce9159';
      ctx.beginPath();
      ctx.ellipse(tx, ty, 2.1, 4.0, angle + Math.PI / 2, 0, TAU);
      ctx.fill();
    }
    tips.push({ x: tx, y: ty, size: 9 + random() * 13, light: random() * 1.9 });
  }
  // Paint lower, shaded twigs first; scattered upper leaves catch skylight.
  tips.sort((a, b) => b.y - a.y);
  for (const tip of tips) {
    // Beneath the fine tips, countless overlapping leaves form irregular shadow pockets.
    // Keep gaps between the patches so sky can pass through their silhouette.
    for (let p = 0; p < (opening ? 3 : 9); p++) {
      const theta = random() * TAU;
      const distance = Math.sqrt(random()) * tip.size * 0.63;
      const x = tip.x + Math.cos(theta) * distance,
        y = tip.y + Math.sin(theta) * distance;
      const r = tip.size * (0.23 + random() * 0.34) * (opening ? 0.76 : 1);
      ctx.fillStyle =
        palette[Math.min(5, Math.floor(random() * 2.1 + (1 - y / 256) * 1.5 + tip.light * 0.45))];
      ctx.beginPath();
      for (let i = 0; i < 15; i++) {
        const angle = (i * TAU) / 15,
          size = r * (0.64 + random() * 0.36);
        const px = x + Math.cos(angle) * size,
          py = y + Math.sin(angle) * size * 0.78;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
    }
    for (let j = 0; j < (pine ? 58 : opening ? 22 : 37); j++) {
      const a = random() * TAU;
      const r = Math.sqrt(random()) * tip.size;
      const x = tip.x + Math.sin(a) * r;
      const y = tip.y + Math.cos(a) * r * 0.82;
      const light = Math.max(
        0,
        Math.min(7, Math.floor((1 - y / 256) * 2.4 + random() * 3.7 + tip.light + (j > 26 ? 0.5 : -0.55)))
      );
      if (pine) {
        const dx = Math.sin(a) * (2 + random() * 7);
        const dy = Math.cos(a) * (2 + random() * 5) - 1.5;
        ctx.strokeStyle = palette[light];
        ctx.lineWidth = 1 + random();
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + dx, y + dy);
        ctx.stroke();
      } else {
        ctx.fillStyle = palette[light];
        drawMapleLeaf(ctx, x, y, (2.1 + random() * 3.3) * (opening ? 0.85 : 1), a + 0.75, kind === 'beech');
      }
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 2;
  return texture;
}

function makeTerrain(group, config, random) {
  const { garden, temple } = config;
  const ground = new THREE.PlaneGeometry(248, 248, 82, 82);
  ground.rotateX(-Math.PI / 2);
  const coords = ground.getAttribute('position');
  const colors = [];
  const colorsBySeason = {
    spring: ['#566147', '#9ca471'],
    summer: ['#505e3a', '#879466'],
    autumn: ['#5c533b', '#998b61'],
    winter: ['#625e50', '#a29c83'],
  };
  const [shade, light] = colorsBySeason[config.environment.season] || colorsBySeason.summer;
  const low = new THREE.Color(shade),
    high = new THREE.Color(light);
  const color = new THREE.Color();
  for (let i = 0; i < coords.count; i++) {
    const x = coords.getX(i),
      z = coords.getZ(i);
    const edge = Math.max(
      Math.abs(x) - Math.max(garden.width, temple.width) / 2 - 4,
      -z - garden.depth / 2 - 4,
      z - garden.depth / 2 - temple.depth - 7
    );
    const slope = Math.min(1, Math.max(0, edge / 14));
    const bump =
      0.43 * Math.sin(x * 0.21 + z * 0.13) + 0.33 * Math.cos(z * 0.25) + 0.22 * Math.sin(x * 0.74 - z * 0.31);
    const normal = -0.24 + slope * (0.4 + bump + random() * 0.16);
    const shore = pondShoreDistance(config, x, z);
    const bank = THREE.MathUtils.lerp(-1.5, normal, THREE.MathUtils.smoothstep(shore, 1.65, 5.0));
    const path = pondApproachDistance(config, x, z);
    coords.setY(
      i,
      THREE.MathUtils.lerp(Math.min(-0.15, bank), bank, THREE.MathUtils.smoothstep(path, 2.3, 4))
    );
    color.copy(low).lerp(high, Math.min(1, Math.max(0, 0.43 + 0.22 * bump + random() * 0.3)));
    colors.push(color.r, color.g, color.b);
  }
  ground.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  ground.computeVertexNormals();
  const mesh = new THREE.Mesh(ground, new THREE.MeshLambertMaterial({ vertexColors: true }));
  mesh.receiveShadow = true;
  mesh.name = 'Moss and woodland floor';
  group.add(mesh);
  return ground;
}

function terrainHeight(ground, x, z) {
  const p = ground.parameters;
  const u = (x / p.width + 0.5) * p.widthSegments;
  const v = (z / p.height + 0.5) * p.heightSegments;
  const i = Math.floor(u),
    j = Math.floor(v);
  if (i < 0 || j < 0 || i >= p.widthSegments || j >= p.heightSegments) return null;
  const stride = p.widthSegments + 1,
    a = j * stride + i,
    du = u - i,
    dv = v - j;
  const pos = ground.attributes.position;
  if (du + dv <= 1) return pos.getY(a) * (1 - du - dv) + pos.getY(a + 1) * du + pos.getY(a + stride) * dv;
  return (
    pos.getY(a + 1) * (1 - dv) + pos.getY(a + stride) * (1 - du) + pos.getY(a + stride + 1) * (du + dv - 1)
  );
}

function makeHorizon(group, config, random) {
  const reach = config.garden.depth / 2 + config.pond.setback + config.pond.depth;
  for (let ring = 0; ring < 2; ring++) {
    const radius = Math.max(88, reach + 32) - 11 * ring;
    const positions = [],
      colors = [],
      indices = [];
    const base = new THREE.Color(ring ? '#687862' : '#84928a');
    const top = new THREE.Color(ring ? '#788976' : '#9ba9a1');
    const phases = Array.from({ length: 5 }, () => random() * TAU);
    for (let i = 0; i <= 144; i++) {
      const a = (i * TAU) / 144;
      const hill =
        9 -
        ring * 3 +
        2.8 * Math.sin(3 * a + phases[0]) +
        2.1 * Math.cos(5 * a + phases[1]) +
        1.6 * Math.sin(9 * a + phases[2]) +
        0.52 * Math.sin(21 * a + phases[3]) +
        0.24 * Math.cos(39 * a + phases[4]);
      const x = Math.cos(a) * radius,
        z = Math.sin(a) * radius;
      positions.push(x, -2, z, x, hill, z);
      colors.push(base.r, base.g, base.b, top.r, top.g, top.b);
      if (i < 144) indices.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geometry.setIndex(indices);
    group.add(
      new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, vertexColors: true }))
    );
  }
}

export function createEnvironment(config) {
  const group = new THREE.Group();
  group.name = 'Woodland surrounding the hōjō';
  const {
    treeHeight,
    treeSetback,
    seed,
    season = 'summer',
  } = { ...environmentDefaults.environment, ...config.environment };
  const { garden, temple, pavilion, basin, kuri, pond } = config;
  const random = randomGenerator(seed);
  makeHorizon(group, config, random);
  const terrain = makeTerrain(group, config, random);
  const bareTwigs = [],
    leafFallTrees = [];
  const cylinders = [[], []];
  const leaves = new Map();
  const dummy = new THREE.Object3D();
  const up = new THREE.Vector3(0, 1, 0);
  const v = new THREE.Vector3();
  const baseColor = new THREE.Color();
  const color = new THREE.Color();

  function branch(start, end, radius, bark) {
    v.subVectors(end, start);
    dummy.position.copy(start).addScaledVector(v, 0.5);
    dummy.scale.set(radius, v.length(), radius);
    dummy.quaternion.setFromUnitVectors(up, v.normalize());
    dummy.updateMatrix();
    cylinders[radius < 0.065 ? 0 : 1].push([dummy.matrix.clone(), bark]);
  }

  function spray(center, spread, kind, variant, layer) {
    const key = kind + variant;
    if (!leaves.has(key)) leaves.set(key, { kind, variant, items: [] });
    const entries = leaves.get(key).items;
    const a = random() * TAU;
    for (let j = 0; j < 2; j++) {
      dummy.position.set(
        center.x + (random() - 0.5) * spread * 0.23,
        center.y + j * spread * 0.07,
        center.z + (random() - 0.5) * spread * 0.23
      );
      // Tip half the sprays more toward the sky, making the canopy legible in plan as well.
      dummy.rotation.set(
        (j ? -0.76 : -0.21) + (random() - 0.5) * 0.42,
        a + j * 1.58,
        (random() - 0.5) * 0.48,
        'YXZ'
      );
      dummy.scale.set(spread * (1.73 + random() * 0.35), spread * (kind === 'pine' ? 0.97 : 1.4), 1);
      dummy.updateMatrix();
      const shade = 0.73 + 0.22 * layer + random() * 0.15;
      color.setRGB(shade * (1 + random() * 0.04), shade, shade * (0.91 + random() * 0.08));
      // Keep the approach open right up to the outer edges of a leaf spray. Clearing
      // trunks alone can leave a large foreground branch in front of the Kuri gable.
      const zoneX = Math.max(kuriLeft - 0.85 - dummy.position.x, 0, dummy.position.x - kuriRight - 0.6);
      const zoneZ = Math.max(
        facade - Math.max(7, kuri.width * 1.68) - 1.0 - dummy.position.z,
        0,
        dummy.position.z - facade - 1
      );
      if (Math.hypot(zoneX, zoneZ) > spread * 1.18) entries.push([dummy.matrix.clone(), color.clone()]);
    }
  }

  function tree(x, z, height, kind, far = false) {
    const pine = kind === 'pine';
    if (season === 'autumn' && !pine && !far) leafFallTrees.push({ x, z, radius: height * 0.48 });
    const drift = new THREE.Vector2((random() - 0.5) * height * 0.18, (random() - 0.5) * height * 0.18);
    const foot = new THREE.Vector3(x, -0.26, z);
    const joint = new THREE.Vector3(x + drift.x * 0.5, height * 0.35, z + drift.y * 0.5);
    const crown = new THREE.Vector3(x + drift.x, height * 0.91, z + drift.y);
    const trunk = height * (0.0145 + random() * 0.008);
    baseColor.set(pine ? '#514f40' : '#67604d');
    const bark = baseColor.clone().multiplyScalar(0.72 + random() * 0.4);
    branch(foot, joint, trunk, bark);
    branch(joint, crown, trunk * 0.76, bark);
    const count = far ? 10 : pine ? 13 : 15;
    const phase = random() * TAU;
    const width = height * (pine ? 0.3 : 0.32) * (0.82 + random() * 0.36);
    const variant = Math.floor(random() * 2);
    for (let i = 0; i < count; i++) {
      const level = i / count;
      const angle = phase + i * 2.39996 + (random() - 0.5) * 0.6;
      const shoulder = new THREE.Vector3().lerpVectors(joint, crown, level);
      const reach =
        width *
        (pine ? 1.05 - level * 0.7 : 0.66 + 0.56 * Math.sin((level + 0.15) * Math.PI)) *
        (0.77 + random() * 0.39);
      const outer = new THREE.Vector3(
        shoulder.x + Math.cos(angle) * reach,
        shoulder.y + height * (pine ? 0.08 : 0.13 + random() * 0.08),
        shoulder.z + Math.sin(angle) * reach
      );
      const elbow = new THREE.Vector3().lerpVectors(shoulder, outer, 0.5);
      elbow.y -= height * (pine ? 0.038 : 0.028);
      branch(shoulder, elbow, trunk * (0.48 - level * 0.26), bark);
      branch(elbow, outer, trunk * (0.25 - level * 0.13), bark);
      const spread = width * (pine ? 0.95 - level * 0.16 : 1.1 - level * 0.12) * (0.83 + random() * 0.28);
      spray(outer, spread, kind, variant, level);
      if (season === 'winter' && !pine) winterForks(bareTwigs, elbow, outer, spread * 0.46);
      if (!far && i % 2 === 0) {
        const forkAngle = angle + (i % 4 ? -0.78 : 0.78);
        const fork = new THREE.Vector3(
          elbow.x + Math.cos(forkAngle) * reach * 0.63,
          outer.y + spread * 0.15,
          elbow.z + Math.sin(forkAngle) * reach * 0.63
        );
        branch(elbow, fork, trunk * 0.19, bark);
        if (season === 'winter' && !pine) winterForks(bareTwigs, elbow, fork, spread * 0.33);
        spray(fork, spread * 0.83, kind, 1 - variant, level);
      }
    }
    spray(crown, height * (pine ? 0.19 : 0.27), kind, variant, 1);
    for (let j = 0; j < 3; j++) {
      const at = new THREE.Vector3().lerpVectors(joint, crown, 0.2 + j * 0.29);
      spray(at, width * (0.82 - j * 0.055), kind, 1 - variant, 0.35 + j * 0.21);
    }
  }

  const w = garden.width / 2,
    d = garden.depth / 2;
  const facade = d + 0.42 + config.veranda.depth;
  const rear = facade + temple.depth;
  const roofBack = Math.max(rear + 1.35 + basin.courtDepth, facade + kuri.depth);
  const east = Math.min(-w - pavilion.width, -temple.width / 2);
  const west = Math.max(w, temple.width / 2);
  const kuriRight = -temple.width / 2 - 1.16,
    kuriLeft = kuriRight - kuri.width;
  function clearForPlanting(x, z, margin) {
    if (pondShoreDistance(config, x, z) < 3.5 + margin || pondApproachDistance(config, x, z) < 1.6 + margin)
      return false;
    if (
      x > kuriLeft - 1.1 - margin &&
      x < kuriRight + margin &&
      z > facade - Math.max(7, kuri.width * 1.6) - margin &&
      z < facade + 1
    )
      return false;
    if (
      Math.abs(x) < temple.width / 2 + 1 + margin &&
      z > rear - margin &&
      z < rear + 1.35 + basin.courtDepth + 0.8 + margin
    )
      return false;
    return !(
      x > kuriLeft - 1 - margin &&
      x < kuriRight + 1 + margin &&
      z > facade - 1 - margin &&
      z < facade + kuri.depth + 1 + margin
    );
  }
  const kinds = ['maple', 'pine', 'maple', 'beech', 'pine', 'maple', 'beech'];
  function row(x1, z1, x2, z2, spacing, far, offset) {
    const length = Math.hypot(x2 - x1, z2 - z1);
    const count = Math.max(2, Math.round(length / spacing));
    for (let i = 0; i < count; i++) {
      const t = (i + 0.18 + 0.6 * random()) / count;
      const x = x1 + (x2 - x1) * t + (random() - 0.5) * 2;
      const z = z1 + (z2 - z1) * t + (random() - 0.5) * 2;
      const kind = (i + offset) % 13 === 3 ? 'bronze' : kinds[(i + offset) % kinds.length];
      const height = treeHeight * (0.62 + random() * 0.59) * (far ? 1.16 : 1);
      if (clearForPlanting(x, z, height * 0.21)) tree(x, z, height, kind, far);
    }
  }
  const south = -d - treeSetback - 1;
  row(east - 1, south, west + 5, south, 4.9, false, 0);
  row(west + treeSetback + 1.4, south + 1, west + treeSetback + 1.4, roofBack + 3, 5.3, false, 2);
  row(east - treeSetback - 1.5, south + 2, east - treeSetback - 1.5, roofBack + 3, 6.6, false, 4);
  row(kuriLeft - 3, roofBack + treeSetback, west + 1, roofBack + treeSetback, 4.8, false, 3);
  row(kuriLeft - treeSetback - 1, facade - 2, kuriLeft - treeSetback - 1.8, roofBack + 4, 4.9, false, 2);
  row(east - 15, south - 9, west + 17, south - 11, 4.8, true, 5);
  row(west + 14, south - 8, west + 16, roofBack + 15, 4.7, true, 1);
  row(east - 13, south - 9, east - 16, roofBack + 12, 5.6, true, 3);
  row(kuriLeft - 10, roofBack + 14, west + 12, roofBack + 14, 5.2, true, 0);
  const lakeZ = -d - pond.setback - pond.depth / 2,
    bankX = pond.width / 2 + 8;
  row(-bankX - 9, lakeZ - pond.depth / 2 - 10, bankX + 8, lakeZ - pond.depth / 2 - 9, 4.3, true, 3);
  for (const side of [-1, 1]) {
    row(
      side * bankX,
      lakeZ - pond.depth / 2 - 10,
      side * (bankX + 1),
      lakeZ + pond.depth / 2 + 7,
      4.4,
      true,
      4
    );
  }
  for (const plant of pondPlanting(config)) tree(plant.x, plant.z, plant.height, plant.kind, plant.far);

  // Shade-loving shrubs and young broadleaf trees fill the space below the canopy.
  function thicket(x1, z1, x2, z2) {
    const count = Math.ceil(Math.hypot(x2 - x1, z2 - z1) / 2.4);
    for (let i = 0; i < count; i++) {
      const t = (i + random()) / count;
      const x = x1 + (x2 - x1) * t + (random() - 0.5) * 2;
      const z = z1 + (z2 - z1) * t + (random() - 0.5) * 2;
      const size = treeHeight * (0.21 + random() * 0.24);
      if (!clearForPlanting(x, z, size * 0.18)) continue;
      const kind = i % 4 ? 'maple' : 'beech';
      for (let j = 0; j < 7; j++) {
        const a = j * 2.4 + random();
        const reach = size * (0.28 + random() * 0.4);
        spray(
          new THREE.Vector3(x + Math.cos(a) * reach, size * (0.43 + random() * 0.5), z + Math.sin(a) * reach),
          size * (0.8 + random() * 0.25),
          kind,
          j % 2,
          0.15 + random() * 0.42
        );
      }
    }
  }
  thicket(east - 3, south + 0.5, west + 7, south - 0.5);
  thicket(east - 6, south - 4.5, west + 11, south - 5);
  thicket(west + treeSetback + 5, south - 3, west + treeSetback + 6, roofBack + 5);
  thicket(west + treeSetback + 0.5, south, west + treeSetback, roofBack + 5);
  thicket(east - treeSetback - 0.5, south, east - treeSetback - 2, roofBack + 5);
  thicket(kuriLeft - 3, roofBack + treeSetback + 1, west, roofBack + treeSetback + 1);
  const backBank = lakeZ - pond.depth / 2 - 6;
  thicket(-bankX, backBank, bankX, backBank - 1);
  thicket(-bankX + 2, backBank, -bankX + 1, lakeZ + pond.depth * 0.38);
  thicket(bankX, backBank, bankX - 1.5, lakeZ + pond.depth * 0.4);

  function batch(geometry, material, entries, name, castShadow) {
    const mesh = new THREE.InstancedMesh(geometry, material, entries.length);
    entries.forEach(([matrix, tint], index) => {
      mesh.setMatrixAt(index, matrix);
      mesh.setColorAt(index, tint);
    });
    mesh.name = name;
    mesh.castShadow = castShadow;
    mesh.receiveShadow = castShadow;
    mesh.computeBoundingSphere();
    group.add(mesh);
  }
  const barkMaterial = new THREE.MeshLambertMaterial();
  batch(
    new THREE.CylinderGeometry(0.61, 1, 1, 3, 1, true),
    barkMaterial,
    cylinders[0],
    'Fine woodland branches',
    true
  );
  batch(
    new THREE.CylinderGeometry(0.61, 1, 1, 6, 1, true),
    barkMaterial,
    cylinders[1],
    'Tree trunks and limbs',
    true
  );
  const plane = new THREE.PlaneGeometry();
  leaves.forEach(({ kind, variant, items }) => {
    if (season === 'winter' && kind !== 'pine') return;
    const texture = leafSpray(kind, (seed + textureSeeds[kind] + variant * 2021) >>> 0, season, variant);
    const material = new THREE.MeshBasicMaterial({
      map: texture,
      side: THREE.DoubleSide,
      alphaTest: 0.33,
      alphaToCoverage: true,
    });
    material.userData.weatherSurface = 'foliage';
    batch(plane, material, items, kind + ' foliage', true);
  });
  addWinterTwigs(group, bareTwigs);
  if (season === 'autumn') {
    // The swept gravel, temple interiors and the pond surface stay clear.
    const woodlandFloor = (x, z) => {
      if (!clearForPlanting(x, z, 0.2) || (x >= east && x <= west && z >= -d && z <= roofBack)) return null;
      return terrainHeight(terrain, x, z);
    };
    addFallenLeaves(group, leafFallTrees, woodlandFloor, randomGenerator(seed + 34091), 26);
  }
  return group;
}
