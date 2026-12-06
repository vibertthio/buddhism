import * as THREE from 'three';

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
  return geometry;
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
      const wobble = (noise(x * 2, z * 2) - 0.5) * 0.1;
      const r = Math.hypot(x - center.x, z - center.z);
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

function mossGeometry({ center, outline, stones }) {
  const pos = [],
    uv = [],
    colors = [],
    idx = [];
  const levels = [0.34, 0.62, 0.8, 0.91, 0.968, 1];
  const n = outline.length;
  function vertex(x, z, t) {
    const textureNoise = noise(x * 4, z * 4),
      fuzz = noise(x * 11, z * 11);
    const lift = Math.max(0, 1 - t ** 7);
    const y = -0.009 + lift * (0.055 + 0.038 * textureNoise + 0.018 * fuzz);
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
    const soil = t ** 8;
    colors.push(light, light * (1 - 0.23 * soil), light * (1 - 0.25 * soil));
  }
  vertex(center.x, center.z, 0);
  levels.forEach((t, ring) => {
    outline.forEach((edge, i) => {
      vertex(lerp(center.x, edge.x, t), lerp(center.z, edge.z, t), t);
      const next = (i + 1) % n;
      const a = 1 + n * ring + i,
        b = 1 + n * ring + next;
      if (ring === 0) idx.push(0, b, a);
      else idx.push(a - n, b, a, a - n, b - n, b);
    });
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(idx);
  geometry.computeVertexNormals();
  return geometry;
}

// Store the nearest island shoreline in metres. The shader can then filter fine
// raking in both eyes without walking a list of stones for every screen pixel.
function shoreTexture(garden, islands, reach) {
  const w = Math.min(1024, Math.max(64, Math.ceil(garden.width * 15)));
  const h = Math.min(1024, Math.max(48, Math.ceil(garden.depth * 15)));
  const data = new Uint8Array(w * h).fill(255);
  const cellX = garden.width / w,
    cellZ = garden.depth / h;
  for (const { outline } of islands) {
    // Only a narrow strip around each edge can influence the surrounding gravel.
    for (let i = 0; i < outline.length; i++) {
      const a = outline[i],
        b = outline[(i + 1) % outline.length];
      const dx = b.x - a.x,
        dz = b.z - a.z,
        lenSq = dx * dx + dz * dz;
      if (!lenSq) continue;
      const x0 = Math.max(0, Math.floor((Math.min(a.x, b.x) - reach + garden.width / 2) / cellX));
      const x1 = Math.min(w - 1, Math.ceil((Math.max(a.x, b.x) + reach + garden.width / 2) / cellX));
      const z0 = Math.max(0, Math.floor((Math.min(a.z, b.z) - reach + garden.depth / 2) / cellZ));
      const z1 = Math.min(h - 1, Math.ceil((Math.max(a.z, b.z) + reach + garden.depth / 2) / cellZ));
      for (let iz = z0; iz <= z1; iz++) {
        const z = (iz + 0.5) * cellZ - garden.depth / 2 - a.z;
        for (let ix = x0; ix <= x1; ix++) {
          const x = (ix + 0.5) * cellX - garden.width / 2 - a.x;
          const t = clamp((x * dx + z * dz) / lenSq, 0, 1);
          const ex = x - t * dx,
            ez = z - t * dz;
          const value = Math.round((Math.sqrt(ex * ex + ez * ez) * 255) / reach);
          const at = iz * w + ix;
          if (value < data[at]) data[at] = value;
        }
      }
    }
  }
  const texture = new THREE.DataTexture(data, w, h, THREE.RedFormat);
  texture.unpackAlignment = 1;
  texture.minFilter = texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

function gravelBed(garden, sand, islands) {
  const { width, depth } = garden;
  const grain = textureTile('sand');
  grain.repeat.set(width / 1.65, depth / 1.65);
  const spacing = Math.max(0.04, sand.spacing);
  const reach = spacing * 5;
  const shore = shoreTexture(garden, sand.pattern === 'islands' ? islands : [], reach);
  const material = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 1,
    map: grain,
    bumpMap: grain,
    bumpScale: 0.17,
  });
  material.addEventListener('dispose', () => shore.dispose());
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      gardenExtent: { value: new THREE.Vector2(width, depth) },
      shoreMap: { value: shore },
      rakeSpacing: { value: spacing },
      rakeAngle: { value: THREE.MathUtils.degToRad(sand.angle) },
      rakeStyle: { value: { islands: 0, parallel: 1, waves: 2 }[sand.pattern] ?? 0 },
    });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vGardenPoint;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGardenPoint = position.xz;');
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `
      #include <common>
      varying vec2 vGardenPoint;
      uniform vec2 gardenExtent;
      uniform sampler2D shoreMap;
      uniform float rakeSpacing, rakeAngle, rakeStyle;
      float gravelRidge(float cycles) {
        float attenuation = 1.0 - smoothstep(0.22, 0.82, fwidth(cycles));
        float ridges = cos(6.2831853 * cycles);
        return (ridges + 0.18 * cos(12.5663706 * cycles)) * attenuation;
      }
    `
      )
      .replace(
        '#include <map_fragment>',
        `
      #include <map_fragment>
      vec2 rakeDirection = vec2(sin(rakeAngle), cos(rakeAngle));
      float along = dot(vGardenPoint, vec2(rakeDirection.y, -rakeDirection.x));
      float crosswise = dot(vGardenPoint, rakeDirection);
      float hand = 0.027 * sin(0.7 * along + 0.2 * crosswise) + 0.009 * sin(2.1 * along);
      float wave = rakeStyle > 1.5 ? 0.46 * sin(0.51 * along + 0.14 * crosswise) : 0.0;
      float straight = gravelRidge((crosswise + hand + wave) / rakeSpacing);
      float shoreline = texture2D(shoreMap, vGardenPoint / gardenExtent + 0.5).r * 5.0;
      float rings = gravelRidge(shoreline - 0.16);
      float blend = rakeStyle < 0.5 ? 1.0 - smoothstep(3.85, 4.40, shoreline) : 0.0;
      float furrow = mix(straight, rings, blend);
      float rakeHeight = rakeSpacing * 0.062 * furrow;
      diffuseColor.rgb *= 0.969 + 0.073 * furrow;
    `
      )
      .replace(
        '#include <normal_fragment_maps>',
        `
      #include <normal_fragment_maps>
      vec3 surfaceDx = dFdx(-vViewPosition), surfaceDy = dFdy(-vViewPosition);
      vec3 axisX = cross(surfaceDy, normal), axisY = cross(normal, surfaceDx);
      float determinant = dot(surfaceDx, axisX);
      vec3 relief = dFdx(rakeHeight) * axisX + dFdy(rakeHeight) * axisY;
      normal = normalize(normal - sign(determinant) * relief / max(abs(determinant), 0.0000001));
    `
      );
  };
  const geometry = new THREE.PlaneGeometry(width, depth);
  geometry.rotateX(-Math.PI / 2);
  const bed = new THREE.Mesh(geometry, material);
  bed.name = 'Raked Shirakawa gravel';
  bed.receiveShadow = true;
  return bed;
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
  group.name = 'Ryōan-ji rock garden';
  const islands = islandsFor(stones, moss.enabled ? moss.margin : 0.04);
  group.add(gravelBed(garden, sand, islands));
  edging(group, garden);
  const rockTile = textureTile('rock');
  rockTile.repeat.set(2, 1);
  const stoneMaterial = new THREE.MeshStandardMaterial({
    map: rockTile,
    bumpMap: rockTile,
    bumpScale: 0.32,
    vertexColors: true,
    roughness: 0.96,
  });
  stones.forEach((stone, index) => {
    const mesh = new THREE.Mesh(rockGeometry(stone), stoneMaterial);
    mesh.position.set(stone.x, 0, stone.z);
    mesh.rotation.y = THREE.MathUtils.degToRad(stone.rotation);
    mesh.userData.stoneIndex = index;
    mesh.name = `Stone ${index + 1} · group ${stone.group}`;
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
  });
  if (moss.enabled && islands.length) {
    const mossTile = textureTile('moss');
    const mossMaterial = new THREE.MeshStandardMaterial({
      map: mossTile,
      vertexColors: true,
      bumpMap: mossTile,
      bumpScale: 0.18,
      roughness: 1,
    });
    islands.forEach((island, index) => {
      const mound = new THREE.Mesh(mossGeometry(island), mossMaterial);
      mound.name = `Moss island ${index + 1}`;
      mound.receiveShadow = true;
      group.add(mound);
    });
  }
  return group;
}
