import * as THREE from 'three';
import { Joinery, texture, noise } from '../ryoan-ji/architecture.js';
import { addStructures, kenninjiMaterials } from './buildings.js';
import { buildGardens } from './gardens.js';
import { siteLayout } from './layout.js';
import { plantGarden } from './planting.js';
import { createToyo } from './teahouse.js';
import { dragonCeilingTexture } from './dragons.js';

function groundAndPaths(b, l, cfg) {
  const neutral = texture('kennin-grounds', 256, 256, (x, y, i, j) => {
    const n = noise(i, j) * 19 + noise(x * 15, y * 16) * 20 + Math.max(0, 0.5 - noise(x * 5, y * 4)) * 31;
    return [103 + n, 109 + n, 80 + n * 0.79];
  });
  neutral.repeat.set(60, 63);
  const terrain = new THREE.Mesh(
    new THREE.PlaneGeometry(248, 258),
    new THREE.MeshLambertMaterial({ map: neutral })
  );
  terrain.rotation.x = -Math.PI / 2;
  terrain.position.set(l.axis, -0.1, 35);
  terrain.receiveShadow = true;
  terrain.name = 'Temple grounds';
  const { hatto: t, sanmon: g, daio: d, choon: c } = l,
    w = cfg.buildings.walkwayWidth;
  const apron = (x, z, width, depth) => b.box('path', x, 0.0005, z, width, 0.073, depth);
  const start = t.z + t.depth / 2,
    end = g.z + g.width * 1.36;
  apron(g.x, (start + end) / 2, Math.max(6.4, t.width * 0.56), end - start);
  apron(g.x, g.z, g.width * 1.72, g.depth * 2.75);
  apron(t.x, t.z, t.width + 4.2, t.depth + 6.4);
  apron(l.galleryX + w * 0.5 + 2, (l.frontage + start) / 2, 4.2, start - l.frontage);
  apron(g.x + g.width * 0.72, g.z - 3.8, g.width * 0.68, 3.7);
  // Long rectangular slabs line the middle of the southern approach to Sanmon.
  for (let z = start + 2.25; z < end; z += 0.94) {
    if (Math.abs(z - g.z) < g.depth * 0.66) continue;
    for (let i = -1; i < 2; i++)
      b.box('paving', g.x + i * 0.83, 0.043, z, 0.818, 0.019, 0.921, 0, 0.86 + 0.15 * noise(z * 2, i + 4));
  }
  for (const side of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const z = t.z + t.depth / 2 + 4 + (i * (g.z - t.z - t.depth / 2 - 8)) / 3;
      const x = g.x + side * t.width * 0.47;
      for (let k = 0; k < 3; k++) b.box('rock', x, 0.095, z + k * 0.78, 0.25, 0.17, 0.72, 0, 0.9);
    }
  }
  const entry = l.toyo.x + l.toyo.width / 2,
    deckEdge = c.x - c.width / 2 - w,
    teaZ = l.toyo.z + 2.4;
  const run = Math.min(1.85, Math.max(0.6, deckEdge - entry)),
    low = deckEdge - run;
  if (entry < low) apron((entry + low) / 2, teaZ, low - entry, 1.54);
  const steps = Math.max(3, Math.ceil(cfg.buildings.deckHeight / 0.135));
  for (let i = 0; i < steps; i++) {
    const y = 0.055 + ((cfg.buildings.deckHeight - 0.055) * (i + 1)) / steps;
    b.box(
      'rock',
      low + (run * (i + 0.5)) / steps,
      y / 2,
      teaZ,
      run / steps + 0.009,
      y,
      1.58,
      0,
      0.95 + i * 0.008
    );
  }
  // White plaster and dark tile border the neighbouring precinct plots.
  for (const [x, z, len] of [
    [d.x - d.width / 2 - 5.5, g.z - 4, 22],
    [g.x + g.width * 1.19, t.z + 2.1, 19],
    [c.width / 2 + 5.15, c.z + 5, 22],
  ]) {
    b.box('chalk', x, 0.74, z, 0.22, 1.48, len, 0, 0.83);
    b.box('trim', x, 1.53, z, 0.46, 0.14, len + 0.18);
    for (let i = 0; i < len; i += 2.6) b.box('timber', x, 1.0, z - len / 2 + i, 0.275, 1.02, 0.086, 0, 0.82);
  }
  return terrain;
}
function altarGroup(l, cfg) {
  const group = new THREE.Group(),
    r = l.hatto,
    base = cfg.buildings.deckHeight + 0.99;
  const gilt = new THREE.MeshStandardMaterial({ color: '#b09752', roughness: 0.63, metalness: 0.36 }),
    dark = new THREE.MeshStandardMaterial({ color: '#685a35', roughness: 0.75 });
  const sphere = new THREE.SphereGeometry(1, 18, 12);
  function ell(x, y, z, w, h, d, mat = gilt) {
    const mesh = new THREE.Mesh(sphere, mat);
    mesh.position.set(x, y, z);
    mesh.scale.set(w, h, d);
    mesh.castShadow = true;
    group.add(mesh);
    return mesh;
  }
  const cz = r.z - r.depth * 0.31;
  for (const side of [-1, 0, 1]) {
    const x = r.x + side * 1.39,
      sz = side ? 0.69 : 1;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.69 * sz, 0.038 * sz, 6, 46), gilt);
    ring.position.set(x, base + 1.05 * sz, cz - 0.27 * sz);
    ring.scale.y = 1.32;
    group.add(ring);
    ell(x, base + 0.12 * sz, cz, 0.61 * sz, 0.15 * sz, 0.36 * sz, dark);
    ell(x, base + 0.28 * sz, cz, 0.57 * sz, 0.24 * sz, 0.34 * sz);
    ell(x, base + 0.73 * sz, cz, 0.35 * sz, 0.52 * sz, 0.26 * sz);
    ell(x, base + 1.36 * sz, cz, 0.215 * sz, 0.28 * sz, 0.19 * sz);
    ell(x, base + 1.53 * sz, cz - 0.015 * sz, 0.219 * sz, 0.145 * sz, 0.2 * sz, dark);
    ell(x, base + 1.67 * sz, cz, 0.091 * sz, 0.081 * sz, 0.089 * sz, dark);
    for (const a of [-1, 1]) {
      const mesh = ell(x + a * 0.31 * sz, base + 0.7 * sz, cz + 0.07 * sz, 0.11 * sz, 0.29 * sz, 0.115 * sz);
      mesh.rotation.z = a * 0.21;
      ell(x + a * 0.14 * sz, base + 0.49 * sz, cz + 0.22 * sz, 0.18 * sz, 0.074 * sz, 0.09 * sz);
    }
  }
  group.name = 'Meditation figures and gilded halos';
  return group;
}
function sky() {
  const geo = new THREE.SphereGeometry(186, 36, 18),
    pos = geo.attributes.position,
    col = [];
  const zenith = new THREE.Color('#96b4c0'),
    horizon = new THREE.Color('#dee3d8'),
    temp = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    temp.copy(horizon).lerp(zenith, THREE.MathUtils.smoothstep(pos.getY(i) / 186, -0.03, 0.8));
    col.push(temp.r, temp.g, temp.b);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const mesh = new THREE.Mesh(
    geo,
    new THREE.MeshBasicMaterial({ side: THREE.BackSide, vertexColors: true, fog: false, depthWrite: false })
  );
  mesh.renderOrder = -4;
  mesh.frustumCulled = false;
  mesh.onBeforeRender = (_r, _s, cam) => {
    mesh.position.setFromMatrixPosition(cam.matrixWorld);
    mesh.scale.setScalar((cam.far * 0.83) / 186);
    mesh.updateMatrixWorld();
  };
  return mesh;
}
export function createKenninji(config) {
  const layout = siteLayout(config),
    materials = kenninjiMaterials(),
    group = new THREE.Group();
  const plaque = document.createElement('canvas');
  plaque.width = 640;
  plaque.height = 126;
  const pen = plaque.getContext('2d');
  pen.fillStyle = '#2a2925';
  pen.fillRect(0, 0, 640, 126);
  pen.fillStyle = '#decca3';
  pen.font = '84px "Hiragino Mincho ProN", "Yu Mincho", serif';
  pen.textAlign = 'center';
  pen.textBaseline = 'middle';
  ['樓', '闕', '望'].forEach((glyph, i) => pen.fillText(glyph, 159 + i * 158, 67));
  const signMap = new THREE.CanvasTexture(plaque);
  signMap.colorSpace = THREE.SRGBColorSpace;
  materials.gateSign = new THREE.MeshBasicMaterial({ map: signMap, side: THREE.DoubleSide });
  materials.dragons = new THREE.MeshBasicMaterial({
    map: dragonCeilingTexture(),
    color: '#dfd8c2',
    side: THREE.DoubleSide,
  });
  const path = texture('kennin-path', 200, 200, (x, y, i, j) => {
    const v = 136 + noise(i, j) * 46 + noise(x * 12, y * 12) * 11;
    return [v + 4, v + 1, v - 9];
  });
  materials.path = new THREE.MeshStandardMaterial({ map: path, vertexColors: true, roughness: 1 });
  materials.paving = new THREE.MeshStandardMaterial({ color: '#929286', vertexColors: true, roughness: 1 });
  const builder = new Joinery(materials);
  group.add(
    groundAndPaths(builder, layout, config),
    buildGardens(config, layout, builder),
    addStructures(builder, layout, config),
    plantGarden(config, layout),
    altarGroup(layout, config),
    sky()
  );
  group.add(createToyo(config, layout));
  const built = builder.finish();
  built.name = 'Temple architecture and galleries';
  group.add(built);
  group.name = 'Kennin-ji precinct';
  return group;
}
