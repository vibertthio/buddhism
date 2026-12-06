import * as THREE from 'three';
import { gardenDefaults } from './garden-defaults.js';
import { createRakedBed } from './raking.js';

const TAU = Math.PI * 2;
const clamp = THREE.MathUtils.clamp;
const lerp = THREE.MathUtils.lerp;

function randomSequence(seed) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

// Periodic value noise makes the scanned-looking mineral and moss textures tile cleanly.
const noiseTable = Float32Array.from({ length: 256 * 256 }, randomSequence(1697));
function noise(x, y, period = 256) {
  const ix = Math.floor(x),
    iy = Math.floor(y);
  let fx = x - ix,
    fy = y - iy;
  fx = fx * fx * (3 - 2 * fx);
  fy = fy * fy * (3 - 2 * fy);
  const x0 = ((ix % period) + period) % period,
    x1 = (x0 + 1) % period;
  const y0 = ((iy % period) + period) % period,
    y1 = (y0 + 1) % period;
  return lerp(
    lerp(noiseTable[y0 * 256 + x0], noiseTable[y0 * 256 + x1], fx),
    lerp(noiseTable[y1 * 256 + x0], noiseTable[y1 * 256 + x1], fx),
    fy
  );
}

// Cache only the pixel data. Each garden owns its textures and can be disposed independently.
const tileData = new Map();
function textureTile(kind) {
  const size = 256;
  if (!tileData.has(kind)) {
    const pixels = new Uint8Array(size * size * 4);
    const random = randomSequence(4103);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const index = 4 * (y * size + x),
          u = x / size,
          v = y / size;
        const broad = noise(u * 4, v * 4, 4),
          mid = noise(u * 16, v * 16, 16);
        const clump = noise(u * 92, v * 92, 92),
          grain = random();
        let r, g, b;
        if (kind === 'sand') {
          const mica = 43 * Math.max(0, 1 - clump * 2.9);
          const value = 156 + 7 * broad + 12 * mid + 36 * clump + 64 * grain - mica;
          r = value + 3;
          g = value + 3;
          b = value + 1;
        } else if (kind === 'rock') {
          const seam = Math.abs(Math.sin(TAU * (u - 2 * v + 0.75 * broad + 0.18 * mid + 0.04 * clump)));
          const quartz = Math.max(0, 1 - seam * 4) * (0.28 + 0.72 * mid);
          const pits = 43 * Math.max(0, 1 - clump * 3.1);
          const value = 105 + 44 * broad + 34 * mid + 46 * clump + 47 * grain + 56 * quartz - pits;
          r = value + 2 * mid;
          g = value;
          b = value - 3 * mid;
        } else {
          const tuft = 25 * clump + 16 * grain;
          r = 49 + 38 * broad + 24 * mid + tuft;
          g = 53 + 35 * broad + 23 * mid + tuft;
          b = 26 + 18 * broad + 14 * mid + tuft * 0.55;
        }
        pixels[index] = clamp(Math.round(r), 0, 255);
        pixels[index + 1] = clamp(Math.round(g), 0, 255);
        pixels[index + 2] = clamp(Math.round(b), 0, 255);
        pixels[index + 3] = 255;
      }
    }
    tileData.set(kind, pixels);
  }
  const texture = new THREE.DataTexture(tileData.get(kind), size, size, THREE.RGBAFormat);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

// Intersect a weathered sphere with a handful of bedrock fracture planes. Buried
// lower faces let wide slabs, upright stones and low pebbles seat naturally.
function rockGeometry(stone) {
  const random = randomSequence(stone.seed);
  const cutNormals = Array.from({ length: 15 }, () => {
    const t = TAU * random(),
      up = 2 * random() - 1,
      radius = Math.sqrt(1 - up * up);
    return [radius * Math.cos(t), up, radius * Math.sin(t), 0.61 + 0.39 * random()];
  });
  const geometry = new THREE.IcosahedronGeometry(1, 7);
  const positions = geometry.attributes.position;
  const seedX = 128 * random(),
    seedY = 128 * random();
  const tiltX = (random() - 0.5) * 0.45,
    tiltZ = (random() - 0.5) * 0.28;
  const tone = new THREE.Color().setHSL(
    0.53 + random() * 0.09,
    0.035 + random() * 0.055,
    0.4 + random() * 0.17,
    THREE.SRGBColorSpace
  );
  const lichen = new THREE.Color(0xa29c79);
  const colors = new Float32Array(positions.count * 3);
  const color = new THREE.Color();
  const shared = new Map();
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i),
      y = positions.getY(i),
      z = positions.getZ(i);
    const key = `${Math.round(x * 10000)},${Math.round(y * 10000)},${Math.round(z * 10000)}`;
    if (!shared.has(key)) shared.set(key, []);
    shared.get(key).push(i);
    let radius = 1;
    for (const [nx, ny, nz, cut] of cutNormals) {
      const projection = nx * x + ny * y + nz * z;
      if (projection > cut) radius = Math.min(radius, cut / projection);
    }
    const folded = noise(seedX + x * 2.5 + z, seedY + z * 2 - y * 3);
    const broken = noise(seedY + x * 8 + y * 2, seedX + z * 7 - y * 3);
    radius += (folded - 0.5) * 0.21 + (broken - 0.5) * 0.08;
    positions.setXYZ(i, x * radius + tiltX * y, y * radius, z * radius + tiltZ * y);
    const weather = noise(seedY + x * 3 - z, seedX + y * 4 + z);
    const exposure = Math.max(0, weather - 0.56) * (0.65 + 1.05 * Math.max(y, 0));
    color
      .copy(tone)
      .lerp(lichen, exposure)
      .multiplyScalar(0.79 + 0.32 * folded + 0.22 * broken);
    color.toArray(colors, 3 * i);
  }
  geometry.computeBoundingBox();
  const bounds = geometry.boundingBox,
    center = bounds.getCenter(new THREE.Vector3());
  const size = bounds.getSize(new THREE.Vector3());
  geometry.translate(-center.x, -bounds.min.y, -center.z);
  geometry.scale(stone.width / size.x, (1.42 * stone.height) / size.y, stone.depth / size.z);
  geometry.translate(0, -0.42 * stone.height, 0);
  geometry.computeVertexNormals();
  // Weld the lighting of adjacent facets without smoothing away fractured edges.
  const normals = geometry.attributes.normal;
  const n = new THREE.Vector3(),
    smoothed = new THREE.Vector3();
  for (const duplicates of shared.values()) {
    const faceNormals = duplicates.map((i) => new THREE.Vector3().fromBufferAttribute(normals, i));
    duplicates.forEach((i, j) => {
      n.copy(faceNormals[j]);
      smoothed.set(0, 0, 0);
      for (const face of faceNormals) if (face.dot(n) > 0.66) smoothed.add(face);
      smoothed.normalize().lerp(n, 0.28).normalize();
      normals.setXYZ(i, smoothed.x, smoothed.y, smoothed.z);
    });
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.setAttribute(
    'mineralSeed',
    new THREE.BufferAttribute(new Float32Array(positions.count).fill(random()), 1)
  );
  // A broad cap follows the height of each individual stone, including low slabs.
  const rise = new Float32Array(positions.count);
  for (let i = 0; i < rise.length; i++) rise[i] = positions.getY(i) / stone.height;
  geometry.setAttribute('stoneRise', new THREE.BufferAttribute(rise, 1));
  return geometry;
}

// Folds and mineral seams run through the stone in three dimensions. Sampling in
// its own coordinates keeps the strata continuous across faces and fixed as it moves.
function stoneSurface() {
  const tile = textureTile('rock');
  tile.repeat.set(2, 1);
  const material = new THREE.MeshStandardMaterial({
    map: tile,
    bumpMap: tile,
    bumpScale: 0.32,
    vertexColors: true,
    roughness: 0.96,
  });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nattribute float mineralSeed; varying vec3 stonePoint;'
      )
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nstonePoint=position+mineralSeed*vec3(9.13,13.77,21.61);'
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `
      #include <common>
      varying vec3 stonePoint;
      float stoneHash(vec3 p){
        p=fract(p*.1031);p+=dot(p,p.yzx+33.33);return fract((p.x+p.y)*p.z);
      }
      float rockNoise(vec3 p){
        vec3 cell=floor(p),t=fract(p); t=t*t*(3.-2.*t);
        vec4 n1=vec4(stoneHash(cell),stoneHash(cell+vec3(1,0,0)),stoneHash(cell+vec3(0,1,0)),stoneHash(cell+vec3(1,1,0)));
        vec4 n2=vec4(stoneHash(cell+vec3(0,0,1)),stoneHash(cell+vec3(1,0,1)),stoneHash(cell+vec3(0,1,1)),stoneHash(cell+1.));
        vec4 layers=mix(n1,n2,t.z);return mix(mix(layers.x,layers.y,t.x),mix(layers.z,layers.w,t.x),t.y);
      }
    `
      )
      .replace(
        '#include <color_fragment>',
        `
      #include <color_fragment>
      float folds=rockNoise(stonePoint*2.8), fracture=rockNoise(stonePoint*8.9);
      float grain=rockNoise(stonePoint*23.1);
      float vein=dot(stonePoint,vec3(2.43,-1.28,.72))+.74*folds+.23*fracture+.084*grain;
      float section=abs(fract(vein)-.5);
      float linewidth=.009+.029*fracture;
      float mineral=1.-smoothstep(linewidth,linewidth+.025+fwidth(vein)*.42,section);
      float exposure=smoothstep(.36,.82,rockNoise(stonePoint*5.1+7.17));
      float fleck=smoothstep(.28,.76,.53*grain+.47*fracture);
      diffuseColor.rgb*=.92+.17*folds;
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.44,.43,.40),mineral*(.035+.43*exposure)*(.27+.73*fleck));
    `
      );
  };
  return material;
}

function convexHull(points) {
  const sorted = points.sort((a, b) => a.x - b.x || a.z - b.z);
  function half(points) {
    const side = [];
    for (const p of points) {
      while (side.length >= 2) {
        const a = side[side.length - 2],
          b = side[side.length - 1];
        if ((b.x - a.x) * (p.z - a.z) - (b.z - a.z) * (p.x - a.x) > 0) break;
        side.pop();
      }
      side.push(p);
    }
    side.pop();
    return side;
  }
  return [...half(sorted), ...half(sorted.reverse())];
}

function islandOutline(stones, margin) {
  const points = [];
  for (const stone of stones) {
    const a = THREE.MathUtils.degToRad(stone.rotation);
    const ca = Math.cos(a),
      sa = Math.sin(a);
    for (let j = 0; j < 20; j++) {
      const t = (TAU * j) / 20;
      const dx = (stone.width * 0.5 + margin) * Math.cos(t);
      const dz = (stone.depth * 0.5 + margin) * Math.sin(t);
      points.push({ x: stone.x + ca * dx + sa * dz, z: stone.z - sa * dx + ca * dz });
    }
  }
  const hull = convexHull(points),
    center = { x: 0, z: 0 };
  for (const p of hull) {
    center.x += p.x / hull.length;
    center.z += p.z / hull.length;
  }
  const outline = [];
  for (let i = 0; i < hull.length; i++) {
    const a = hull[i],
      b = hull[(i + 1) % hull.length];
    const steps = Math.ceil(Math.hypot(a.x - b.x, a.z - b.z) / 0.12);
    for (let j = 0; j < steps; j++) {
      const x = lerp(a.x, b.x, j / steps),
        z = lerp(a.z, b.z, j / steps);
      const r = Math.hypot(x - center.x, z - center.z);
      const wobble = (noise(x * 2, z * 2) - 0.5) * Math.min(0.11, r * 0.22);
      outline.push({ x: x + ((x - center.x) / r) * wobble, z: z + ((z - center.z) / r) * wobble });
    }
  }
  return { center, outline, stones };
}

// A single grouping may be split in the editor. Only neighboring stones share moss.
export function islandsFor(stones, margin) {
  const pending = new Set(stones),
    islands = [];
  while (pending.size) {
    const first = pending.values().next().value;
    const nearby = [first];
    pending.delete(first);
    for (const a of nearby) {
      for (const b of pending) {
        if (a.group !== b.group) continue;
        const reach = (Math.max(a.width, a.depth) + Math.max(b.width, b.depth)) * 0.5 + 2 * margin + 0.35;
        if (Math.hypot(a.x - b.x, a.z - b.z) <= reach) {
          nearby.push(b);
          pending.delete(b);
        }
      }
    }
    islands.push(islandOutline(nearby, margin));
  }
  return islands;
}

function brokenMoss(stones, margin) {
  const patches = [];
  for (const stone of stones) {
    const random = randomSequence(stone.seed + 23711);
    const start = random() * TAU;
    const rotation = THREE.MathUtils.degToRad(stone.rotation);
    const cs = Math.cos(rotation),
      sn = Math.sin(rotation);
    // The mats approach each rock from two sides. Exposed shoulders and gaps
    // between those mats let the pale gravel reach the stone.
    for (let i = 0; i < 2; i++) {
      const a = start + i * (2.4 + random() * 0.8);
      const dx = Math.cos(a) * (stone.width * 0.41 + margin * 0.28);
      const dz = Math.sin(a) * (stone.depth * 0.41 + margin * 0.28);
      const patch = {
        x: stone.x + cs * dx + sn * dz,
        z: stone.z - sn * dx + cs * dz,
        width: stone.width * (0.4 + 0.16 * random()) + margin * 1.36,
        depth: stone.depth * (0.36 + 0.14 * random()) + margin * 0.85,
        rotation: stone.rotation + 26 * (random() - 0.5),
      };
      const shape = islandOutline([patch], 0);
      shape.stones = [stone];
      patches.push(shape);
    }
  }
  return patches;
}

// The map and renderer consume the same outlines. A low stone can be bare while
// remaining inside the outer rake pass that encloses the entire composition.
export function gardenShapes(stones, moss = gardenDefaults.moss) {
  const margin = Math.max(0.01, moss.margin ?? gardenDefaults.moss.margin);
  const islands = islandsFor(stones, margin);
  const eligible = stones.filter((stone) => stone.moss !== false);
  const style = moss.style ?? 'islands';
  let mossIslands = [];
  if (moss.enabled !== false && style !== 'bare') {
    if (style === 'feet') mossIslands = eligible.map((stone) => islandOutline([stone], margin * 0.6));
    else if (style === 'patches') mossIslands = brokenMoss(eligible, margin);
    else mossIslands = eligible.length === stones.length ? islands : islandsFor(eligible, margin);
  }
  const bare = stones.filter((stone) => stone.moss === false);
  const collars = mossIslands.length
    ? bare.length
      ? [...mossIslands, ...bare.map((stone) => islandOutline([stone], 0.025))]
      : mossIslands
    : stones.map((stone) => islandOutline([stone], 0.025));
  return { islands, mossIslands, collars };
}

function appendMossShape({ center, outline, stones }, { pos, uv, colors, idx }) {
  const base = pos.length / 3;
  const levels = [0.28, 0.55, 0.77, 0.89, 0.95, 0.986, 1];
  const n = outline.length;
  function vertex(x, z, t, inset) {
    const textureNoise = noise(x * 4, z * 4),
      fuzz = noise(x * 11, z * 11);
    const lift = THREE.MathUtils.smoothstep(inset, 0.009 + 0.013 * fuzz, 0.21);
    const y = -0.012 + lift * (0.035 + 0.043 * textureNoise + 0.018 * fuzz + 0.02 * (1 - t));
    pos.push(x, y, z);
    uv.push(x * 1.4, z * 1.4);
    let contact = 1;
    for (const stone of stones) {
      const angle = THREE.MathUtils.degToRad(stone.rotation),
        dx = x - stone.x,
        dz = z - stone.z;
      const rx = (Math.cos(angle) * dx - Math.sin(angle) * dz) / (0.5 * stone.width);
      const rz = (Math.sin(angle) * dx + Math.cos(angle) * dz) / (0.5 * stone.depth);
      contact = Math.min(contact, 0.59 + 0.41 * clamp((Math.hypot(rx, rz) - 0.79) * 2.2, 0, 1));
    }
    const light = (0.77 + 0.23 * textureNoise + 0.08 * lift) * contact;
    const soil = (1 - lift) * 0.82 + 0.18 * noise(x * 2.5, z * 2.5);
    colors.push(light * (1 + 0.1 * soil), light * (1 - 0.31 * soil), light * (1 - 0.29 * soil));
  }
  vertex(center.x, center.z, 0, 1);
  levels.forEach((t, ring) => {
    outline.forEach((edge, i) => {
      vertex(
        lerp(center.x, edge.x, t),
        lerp(center.z, edge.z, t),
        t,
        (1 - t) * Math.hypot(edge.x - center.x, edge.z - center.z)
      );
      const next = (i + 1) % n;
      const a = base + 1 + n * ring + i,
        b = base + 1 + n * ring + next;
      if (ring === 0) idx.push(base, b, a);
      else idx.push(a - n, b, a, a - n, b - n, b);
    });
  });
}

function mossGeometry(islands) {
  const buffers = { pos: [], uv: [], colors: [], idx: [] };
  for (const island of islands) appendMossShape(island, buffers);
  const { pos, uv, colors, idx } = buffers;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(idx);
  geometry.computeVertexNormals();
  return geometry;
}

function edging(group, { width, depth }) {
  const random = randomSequence(574);
  const drain = new THREE.Mesh(
    new THREE.BoxGeometry(width + 0.84, 0.1, depth + 0.84),
    new THREE.MeshStandardMaterial({ color: 0x655f51, roughness: 1 })
  );
  drain.name = 'Rainwater channel';
  drain.position.y = -0.09;
  drain.receiveShadow = true;
  group.add(drain);
  const stones = [],
    cobbles = [];
  for (const side of [-1, 1]) {
    for (const alongX of [true, false]) {
      const length = alongX ? width + 0.26 : depth;
      const edge = (alongX ? depth : width) * 0.5;
      const pieces = Math.max(1, Math.round(length / 1.04));
      for (let i = 0; i < pieces; i++) {
        const center = ((i + 0.5) / pieces - 0.5) * length;
        const outer = side * (edge + 0.064);
        stones.push({
          x: alongX ? center : outer,
          z: alongX ? outer : center,
          y: -0.012 + 0.006 * random(),
          w: alongX ? length / pieces - 0.009 : 0.128,
          d: alongX ? 0.128 : length / pieces - 0.009,
          h: 0.066,
          angle: 0,
          tint: new THREE.Color().setHSL(0.115, 0.05, 0.44 + random() * 0.1, THREE.SRGBColorSpace),
        });
      }
      const rows = 3,
        count = Math.round((length + (alongX ? 0.56 : 0)) * 10.8);
      for (let row = 0; row < rows; row++) {
        for (let i = 0; i < count; i++) {
          const center = ((i + random() * 0.6 + 0.2) / count) * length - length * 0.5;
          const outer = side * (edge + 0.168 + 0.093 * row + 0.038 * (random() - 0.5));
          const size = 0.046 + 0.026 * random();
          cobbles.push({
            x: alongX ? center : outer,
            z: alongX ? outer : center,
            y: -0.035,
            w: size,
            d: size * (0.63 + random() * 0.36),
            h: size * (0.38 + random() * 0.29),
            angle: TAU * random(),
            tint: new THREE.Color().setHSL(
              0.1,
              0.05 + random() * 0.1,
              0.19 + 0.24 * random(),
              THREE.SRGBColorSpace
            ),
          });
        }
      }
    }
  }
  const transform = new THREE.Object3D();
  function addInstances(name, geometry, records) {
    const instances = new THREE.InstancedMesh(
      geometry,
      new THREE.MeshStandardMaterial({ roughness: 1 }),
      records.length
    );
    instances.name = name;
    records.forEach((p, i) => {
      transform.position.set(p.x, p.y, p.z);
      transform.rotation.y = p.angle;
      transform.scale.set(p.w, p.h, p.d);
      transform.updateMatrix();
      instances.setMatrixAt(i, transform.matrix);
      instances.setColorAt(i, p.tint);
    });
    instances.receiveShadow = true;
    group.add(instances);
  }
  addInstances('Dressed granite kerb', new THREE.BoxGeometry(), stones);
  addInstances('Rounded channel cobbles', new THREE.IcosahedronGeometry(1, 0), cobbles);
}

export function createGarden(config) {
  const { garden, stones, sand, moss } = config;
  const group = new THREE.Group();
  group.name = 'Stone and gravel garden';
  const shapes = gardenShapes(stones, moss);
  group.add(createRakedBed(garden, sand, shapes, textureTile('sand')));
  edging(group, garden);
  const stoneMaterial = stoneSurface();
  stones.forEach((stone, index) => {
    const mesh = new THREE.Mesh(rockGeometry(stone), stoneMaterial);
    mesh.position.set(stone.x, 0, stone.z);
    mesh.rotation.y = THREE.MathUtils.degToRad(stone.rotation);
    mesh.userData.stoneIndex = index;
    mesh.name = `Stone ${index + 1} · group ${stone.group}`;
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
  });
  if (shapes.mossIslands.length) {
    const mossTile = textureTile('moss');
    const mossMaterial = new THREE.MeshStandardMaterial({
      map: mossTile,
      vertexColors: true,
      bumpMap: mossTile,
      bumpScale: 0.18,
      roughness: 1,
    });
    const mounds = new THREE.Mesh(mossGeometry(shapes.mossIslands), mossMaterial);
    mounds.name = 'Moss islands';
    mounds.receiveShadow = true;
    group.add(mounds);
  }
  return group;
}

export { rockGeometry, textureTile };
