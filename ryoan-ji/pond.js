import * as THREE from 'three';
import { shelterGLSL } from '../garden-atlas/shelter.js';
import { rainRingsGLSL } from '../garden-atlas/surfaces.js';
import { pondDefaults } from './pond-defaults.js';

const TAU = Math.PI * 2;
const WATER_Y = -0.25;
const clamp = THREE.MathUtils.clamp;
const V = (x, y, z) => new THREE.Vector3(x, y, z);
function randomGenerator(seed) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}
function layout(config) {
  const p = config.pond || pondDefaults.pond;
  return {
    ...p,
    rx: p.width * 0.48,
    rz: p.depth * 0.48,
    centerZ: -config.garden.depth / 2 - p.setback - p.depth / 2,
  };
}
function radius(angle) {
  return (
    0.96 +
    0.042 * Math.sin(3 * angle + 0.6) +
    0.036 * Math.cos(2 * angle - 0.4) +
    0.027 * Math.sin(5 * angle - 0.9) +
    0.012 * Math.cos(8 * angle)
  );
}
function shorePoint(p, angle, offset = 0) {
  const scale = radius(angle);
  const ca = Math.cos(angle),
    sa = Math.sin(angle);
  const norm = Math.hypot(p.rx * ca, p.rz * sa);
  return V(ca * p.rx * (scale + offset / norm), 0, sa * p.rz * (scale + offset / norm));
}
export function pondShoreDistance(config, x, z) {
  const p = layout(config),
    dz = z - p.centerZ;
  const a = Math.atan2(dz / p.rz, x / p.rx);
  return Math.hypot(x, dz) - radius(a) * Math.hypot(p.rx * Math.cos(a), p.rz * Math.sin(a));
}
function landforms(p) {
  return [
    { x: p.width * 0.18, z: p.depth * 0.08, rx: p.width * 0.094, rz: p.depth * 0.127, phase: 0.8 },
    { x: -p.width * 0.215, z: -p.depth * 0.18, rx: p.width * 0.128, rz: p.depth * 0.105, phase: 2.1 },
  ];
}
function bridgePlan(p) {
  const island = landforms(p)[0];
  const a = shorePoint(p, 0.99, 1.9);
  const b = V(island.x + 0.11 * island.rx, 0, island.z + 0.45 * island.rz);
  return { a, b, length: a.distanceTo(b) };
}
function bridgeY(t) {
  return 0.31 + 0.51 * Math.sin(Math.PI * t) + 0.22 * t;
}
function islandRatio(i, x, z) {
  const tx = (x - i.x) / i.rx,
    tz = (z - i.z) / i.rz;
  const a = Math.atan2(tz, tx);
  return (
    Math.hypot(tx, tz) /
    (1 + 0.106 * Math.cos(a * 3 + i.phase) + 0.074 * Math.sin(2 * a) + 0.036 * Math.cos(7 * a - i.phase))
  );
}
const approachCache = new WeakMap();
function approach(config) {
  const p = layout(config),
    { garden, temple, kuri, veranda, pavilion } = config;
  const key = [
    p.width,
    p.depth,
    p.centerZ,
    garden.width,
    temple.width,
    kuri.width,
    veranda.depth,
    veranda.height,
    pavilion.width,
  ].join('/');
  const cached = approachCache.get(config);
  if (cached?.key === key) return cached;
  const x = -temple.width / 2 - 1.16 - kuri.width / 2;
  const facade = garden.depth / 2 + 0.42 + veranda.depth;
  const steps = Math.max(3, Math.ceil(veranda.height / 0.14)),
    foot = facade - steps * 0.42;
  const opening = Math.min(kuri.width * 0.61, Math.min(2.6, kuri.width * 0.42) * 1.5);
  const end = shorePoint(p, 2.07, 1.96);
  end.z += p.centerZ;
  end.y = 0.32;
  const edge = shorePoint(p, 2.07, 4.5);
  edge.z += p.centerZ;
  edge.y = 0.34;
  const outside = Math.min(x, -garden.width / 2 - pavilion.width - 1.75);
  const curve = new THREE.CatmullRomCurve3([
    V(x, 0.013, foot - 0.91),
    V(outside, 0.11, -garden.depth / 2 - 0.9),
    V(Math.min(end.x - 1.8, outside + 2), 0.31, (edge.z - garden.depth / 2) * 0.5),
    edge,
    end,
  ]);
  const result = { key, x, facade, opening, foot, steps, points: curve.getPoints(60) };
  approachCache.set(config, result);
  return result;
}
function approachClosest(path, x, z) {
  let sq = Infinity,
    y = 0;
  for (let i = 1; i < path.points.length; i++) {
    const a = path.points[i - 1],
      b = path.points[i],
      dx = b.x - a.x,
      dz = b.z - a.z;
    const t = clamp(((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz), 0, 1);
    const ex = x - a.x - t * dx,
      ez = z - a.z - t * dz,
      dist = ex * ex + ez * ez;
    if (dist < sq) {
      sq = dist;
      y = a.y + t * (b.y - a.y);
    }
  }
  return { distance: Math.sqrt(sq), y };
}
export function pondApproachDistance(config, x, z) {
  return approachClosest(approach(config), x, z).distance;
}
export function pondWalkHeight(config, x, z) {
  const p = layout(config),
    dz = z - p.centerZ;
  const { a, b, length } = bridgePlan(p),
    dx = b.x - a.x,
    ddz = b.z - a.z;
  const t = ((x - a.x) * dx + (dz - a.z) * ddz) / (length * length);
  const lateral = Math.abs((x - a.x) * ddz - (dz - a.z) * dx) / length;
  if (t >= 0 && t <= 1 && lateral < p.bridgeWidth / 2 - 0.11) return bridgeY(t);
  const island = landforms(p)[0];
  if (islandRatio(island, x, dz) < 0.64 && dz >= island.z - 0.2) return 0.53;
  const shore = pondShoreDistance(config, x, z);
  if (shore >= 1.28 && shore <= 3.1) return 0.31;
  const path = approach(config);
  if (Math.abs(x - path.x) < path.opening / 2 - 0.1 && z >= path.foot - 1.02 && z <= path.facade + 0.2) {
    if (z < path.foot) return 0.007;
    const step = clamp(Math.floor((z - path.foot) / 0.42) + 1, 1, path.steps);
    return (step * config.veranda.height) / path.steps;
  }
  const close = approachClosest(path, x, z);
  return close.distance < 0.99 ? close.y : null;
}
export function pondStation(config) {
  const p = layout(config),
    start = shorePoint(p, Math.PI * 0.52, 2.03);
  const feet = V(start.x, 0.31, start.z + p.centerZ);
  return {
    feet,
    eye: feet.clone().add(V(0, 1.52, 0)),
    target: V(0.07 * p.width, 0.87, p.centerZ - p.depth * 0.19),
  };
}
export function pondPlanting(config) {
  const p = layout(config),
    h = config.environment?.treeHeight || 8;
  const random = randomGenerator((config.environment?.seed || 7841) + 779);
  const trees = [],
    kinds = ['maple', 'pine', 'beech', 'maple', 'bronze', 'pine'];
  function plant(x, z, factor, kind, far = false) {
    trees.push({ x, z: z + p.centerZ, height: h * factor, kind, far });
  }
  const count = Math.max(16, Math.round((p.width + p.depth) * 0.29));
  for (let i = 0; i < count; i++) {
    const a = (TAU * (i + 0.46 * random())) / count;
    const point = shorePoint(p, a, 3.7 + 1.8 * random());
    plant(point.x, point.z, 0.58 + 0.48 * random(), kinds[i % kinds.length], true);
  }
  landforms(p).forEach((island, k) => {
    // A clear approach through the torii, with the taller crowns behind the hall.
    const grove =
      k === 0
        ? [
            [-0.59, -0.12, 0.69, 'pine'],
            [-0.14, -0.66, 0.7, 'maple'],
            [0.58, -0.45, 0.52, 'bronze'],
          ]
        : [
            [-0.65, 0.12, 0.55, 'maple'],
            [-0.37, -0.4, 0.75, 'pine'],
            [0.03, 0.2, 0.71, 'maple'],
            [0.35, -0.23, 0.6, 'pine'],
            [0.62, 0.02, 0.48, 'beech'],
          ];
    for (const [x, z, scale, kind] of grove)
      plant(island.x + x * island.rx, island.z + z * island.rz, scale, kind);
  });
  return trees;
}

function groundMaterial() {
  const n = 128,
    pixels = new Uint8Array(n * n * 4),
    random = randomGenerator(2206);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const k = (y * n + x) * 4;
      const grain = 144 + random() * 70 + 10 * Math.cos((x * 18 * TAU) / n + Math.sin((y * 7 * TAU) / n));
      pixels.set([grain + 4, grain + 4, grain, 255], k);
    }
  const texture = new THREE.DataTexture(pixels, n, n);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return new THREE.MeshStandardMaterial({
    map: texture,
    vertexColors: true,
    roughness: 1,
    bumpMap: texture,
    bumpScale: 0.14,
  });
}
function bandMesh(name, count, profiles, position, material) {
  const pos = [],
    colors = [],
    uv = [],
    index = [],
    color = new THREE.Color();
  profiles.forEach((profile, row) => {
    for (let j = 0; j < count; j++) {
      const a = (TAU * j) / count,
        vertex = position(profile, a);
      pos.push(vertex.x, vertex.y, vertex.z);
      uv.push(0.86 * vertex.x, 0.86 * vertex.z);
      color.set(profile[2]).multiplyScalar(0.94 + 0.05 * Math.cos(a * 29 + row) + 0.04 * Math.sin(a * 19 - row));
      colors.push(color.r, color.g, color.b);
      if (row > 0) {
        const i = row * count + j,
          next = row * count + ((j + 1) % count);
        index.push(i - count, next, i, i - count, next - count, next);
      }
    }
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = name;
  mesh.receiveShadow = true;
  return mesh;
}
function bankAndIslands(group, p, config) {
  const material = groundMaterial();
  const bank = [
    [-0.8, -0.58, 0x59533d],
    [-0.03, -0.23, 0x69603b],
    [0.38, 0.09, 0x7a7b45],
    [0.87, 0.23, 0x999854],
    [1.18, 0.3, 0x8d8653],
    [1.35, 0.31, 0xb6aa89],
    [2.91, 0.31, 0xb8ae91],
    [3.13, 0.32, 0x848351],
    [3.83, 0.33, 0x82915a],
    [4.82, 0.22, 0x8a925d],
    [6.7, -0.13, 0x809058],
  ];
  group.add(
    bandMesh(
      'Woodland path and mossy waterline',
      160,
      bank,
      (r, a) => {
        const v = shorePoint(p, a, r[0]);
        v.y = r[1] + (r[0] > 3.2 ? 0.12 : 0.012) * Math.sin(9 * a + 0.5);
        return v;
      },
      material
    )
  );
  const layers = [
    [0.001, 0.53, 0xa39973],
    [0.29, 0.53, 0xa59c79],
    [0.57, 0.53, 0x939154],
    [0.77, 0.42, 0x8b9854],
    [0.88, 0.18, 0x7e8748],
    [1, -0.25, 0x72734a],
    [1.04, -0.5, 0x635d46],
  ];
  for (const [k, island] of landforms(p).entries()) {
    group.add(
      bandMesh(
        k ? 'Wooded islet' : 'Benten Island',
        80,
        layers,
        (r, a) => {
          const f =
            r[0] *
            (1 +
              0.106 * Math.cos(a * 3 + island.phase) +
              0.074 * Math.sin(2 * a) +
              0.036 * Math.cos(7 * a - island.phase));
          return V(island.x + island.rx * f * Math.cos(a), r[1], island.z + island.rz * f * Math.sin(a));
        },
        material
      )
    );
  }
  const { points } = approach(config),
    pos = [],
    uv = [],
    colors = [],
    indices = [];
  const strip = [
    [-1.4, -0.12, 0x778657],
    [-1.16, -0.02, 0x98966b],
    [-1.02, 0, 0xb6ab8c],
    [1.02, 0, 0xb6ab8c],
    [1.16, -0.02, 0x98966b],
    [1.4, -0.12, 0x778657],
  ];
  points.forEach((point, j) => {
    const tangent = points[Math.min(points.length - 1, j + 1)]
      .clone()
      .sub(points[Math.max(0, j - 1)])
      .normalize();
    strip.forEach(([width, height, color], k) => {
      const x = point.x + tangent.z * width,
        z = point.z - tangent.x * width;
      pos.push(x, point.y + height, z - p.centerZ);
      uv.push(x * 0.86, z * 0.86);
      const tint = new THREE.Color(color);
      colors.push(tint.r, tint.g, tint.b);
      if (j > 0 && k > 0) {
        const i = j * strip.length + k;
        indices.push(i - strip.length - 1, i - 1, i, i - strip.length - 1, i, i - strip.length);
      }
    });
  });
  const pathGeo = new THREE.BufferGeometry();
  pathGeo.setIndex(indices);
  pathGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  pathGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  pathGeo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  pathGeo.computeVertexNormals();
  const pathMesh = new THREE.Mesh(pathGeo, material);
  pathMesh.name = 'Woodland approach from the Kuri';
  pathMesh.receiveShadow = true;
  group.add(pathMesh);
}

// Capture the banks, shrine and sky on approach and after the landscape or weather changes.
// A shoreline intersection gives distant reflections approximate parallax.
function pondWater(p) {
  const count = 160,
    positions = [0, WATER_Y, 0],
    indices = [];
  for (let i = 0; i < count; i++) {
    const v = shorePoint(p, (TAU * i) / count, 0.12);
    positions.push(v.x, WATER_Y, v.z);
    indices.push(0, 1 + ((i + 1) % count), 1 + i);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  const localProbe = shorePoint(p, Math.PI * 0.52, -2.25);
  localProbe.y = 0.14;
  const uniforms = {
    skyMap: { value: null },
    captured: { value: 0 },
    uSurfaceRain: { value: 0 },
    uSurfaceTime: { value: 0 },
    size: { value: new THREE.Vector2(p.rx, p.rz) },
    islands: { value: landforms(p).map((i) => new THREE.Vector4(i.x, i.z, i.rx, i.rz)) },
    localProbe: { value: localProbe },
  };
  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: `varying vec3 point; varying vec3 worldPoint;
      void main(){ point=position; vec4 world=modelMatrix*vec4(position,1.); worldPoint=world.xyz;
        gl_Position=projectionMatrix*viewMatrix*world; }`,
    fragmentShader: `varying vec3 point; varying vec3 worldPoint;
      uniform samplerCube skyMap; uniform float captured; uniform vec2 size; uniform vec3 localProbe;
      uniform vec4 islands[2];
      uniform float uSurfaceRain,uSurfaceTime;
      ${shelterGLSL}
      ${rainRingsGLSL}
      void main(){
        vec2 p=point.xz;
        float w1=sin(p.x*6.6+p.y*14.4+0.7*sin(p.y*1.8));
        float w2=sin(p.x*10.8-p.y*22.7+1.1*cos(p.x*1.9));
        float w3=sin(p.x*2.4+p.y*2.2+cos(p.x*.8));
        vec3 n=normalize(vec3(.008*w1+.006*w2,1.,.012*w2+.006*w3));
        vec2 rings=vec2(0.);
        if(uSurfaceRain>.001){
          float open=smoothstep(-.19,-.025,worldPoint.y-roofHeightAt(worldPoint.xz));
          rings=rainWaves(worldPoint.xz,uSurfaceTime)*open*uSurfaceRain;
          n=normalize(n+vec3(rings.x,0.,rings.y)*.105);
        }
        vec3 ray=reflect(normalize(worldPoint-cameraPosition),n);
        vec2 a=ray.xz/size,b=p/size;
        float A=dot(a,a),B=dot(a,b),C=dot(b,b)-1.;
        float atBank=clamp((-B+sqrt(max(0.,B*B-A*C)))/max(A,.00001),.4,120.);
        for(int i=0;i<2;i++) {
          vec2 origin=(p-islands[i].xy)/islands[i].zw, direction=ray.xz/islands[i].zw;
          float u=dot(direction,direction),v=dot(origin,direction);
          float disc=v*v-u*(dot(origin,origin)-1.);
          float entry=(-v-sqrt(max(0.,disc)))/max(u,.00001);
          if(disc>0. && entry>0. && entry*ray.y<5.3) {
            float weight=.64*smoothstep(0.,.60,disc/max(u,.0001))*(1.-smoothstep(2.6,5.3,entry*ray.y));
            atBank=mix(atBank,min(atBank,entry),weight);
          }
        }
        vec3 hit=point+ray*atBank;
        vec3 reflected=textureCube(skyMap,normalize(hit-localProbe)).rgb;
        reflected=mix(mix(vec3(.09,.16,.11),vec3(.52,.66,.67),smoothstep(.04,.22,ray.y)),reflected,captured);
        float edge=smoothstep(.71,1.,length(b));
        vec3 below=mix(vec3(.028,.088,.083),vec3(.122,.156,.092),edge);
        float grazing=1.-clamp(dot(n,normalize(cameraPosition-worldPoint)),0.,1.);
        vec3 color=mix(below,reflected*vec3(.84,.95,.87),.37+.55*pow(grazing,2.));
        color+=vec3(.043,.056,.065)*dot(rings,vec2(.8,.45));
        color+=vec3(.008,.011,.009)*smoothstep(.73,.95,w1*.4+w2*.6)*(1.-grazing*.5);
        gl_FragColor=vec4(color,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const water = new THREE.Mesh(geometry, material);
  water.name = 'Reflections on Kyōyōchi Pond';
  let cube,
    captureNeeded = true;
  water.userData.invalidateReflection = () => {
    captureNeeded = true;
  };
  water.onBeforeRender = (renderer, scene, camera) => {
    if (!captureNeeded || !water.visible) return;
    const eye = new THREE.Vector3().setFromMatrixPosition(camera.matrixWorld);
    if (Math.hypot(eye.x, eye.z - p.centerZ) > Math.max(17, p.depth * 0.79)) return;
    cube ??= new THREE.WebGLCubeRenderTarget(256, {
      generateMipmaps: true,
      minFilter: THREE.LinearMipmapLinearFilter,
      type: THREE.UnsignedByteType,
      colorSpace: THREE.LinearSRGBColorSpace,
    });
    const capture = new THREE.CubeCamera(0.12, 220, cube);
    capture.position.copy(localProbe);
    capture.position.z += p.centerZ;
    water.visible = false;
    try {
      capture.update(renderer, scene);
      uniforms.skyMap.value = cube.texture;
      uniforms.captured.value = 1;
      captureNeeded = false;
    } finally {
      water.visible = true;
    }
  };
  material.addEventListener('dispose', () => cube?.dispose());
  return water;
}

function makeDetails(group, p) {
  const random = randomGenerator(7179),
    transform = new THREE.Object3D();
  const shapes = new Map();
  function place(kind, x, y, z, sx, sy, sz, tint, rx = 0, ry = 0, rz = 0) {
    if (!shapes.has(kind)) shapes.set(kind, []);
    transform.position.set(x, y, z);
    transform.rotation.set(rx, ry, rz, 'YXZ');
    transform.scale.set(sx, sy, sz);
    transform.updateMatrix();
    shapes.get(kind).push([transform.matrix.clone(), new THREE.Color(tint)]);
  }
  const { a, b, length } = bridgePlan(p),
    angle = Math.atan2(b.x - a.x, b.z - a.z);
  const side = V(Math.cos(angle), 0, -Math.sin(angle));
  const granite = [0x8d8e84, 0x909183, 0x9d9e92, 0xaaa99a, 0x929488];
  const deckCount = Math.ceil(length / 0.65),
    step = length / deckCount;
  const at = (t) => a.clone().lerp(b, t);
  for (let i = 0; i < deckCount; i++) {
    const t = (i + 0.5) / deckCount,
      c = at(t),
      y = bridgeY(t);
    const slope = -Math.atan2(bridgeY((i + 1) / deckCount) - bridgeY(i / deckCount), step);
    place('box', c.x, y - 0.14, c.z, p.bridgeWidth, 0.28, step + 0.006, granite[i % granite.length], slope, angle);
    for (const sign of [-1, 1]) {
      const end = c.clone().addScaledVector(side, sign * (p.bridgeWidth / 2 - 0.06));
      place('box', end.x, y + 0.035, end.z, 0.11, 0.12, step, 0x84877b, slope, angle);
    }
  }
  for (let i = 0; i <= 6; i++) {
    const t = i / 6,
      c = at(t),
      y = bridgeY(t);
    for (const sign of [-1, 1]) {
      const v = c.clone().addScaledVector(side, sign * (p.bridgeWidth / 2 - 0.05));
      const height = i === 0 || i === 6 ? 0.68 : 0.49;
      place('box', v.x, y + height / 2, v.z, 0.15, height, 0.15, granite[(i + 1) % granite.length], 0, angle);
      place('box', v.x, y + height + 0.026, v.z, 0.19, 0.052, 0.19, 0xa7a79b, 0, angle);
      if (i < 6) {
        const next = at((i + 1) / 6).addScaledVector(side, sign * (p.bridgeWidth / 2 - 0.05));
        const cy = bridgeY((i + 0.5) / 6) + 0.35;
        const incline = -Math.atan2(bridgeY((i + 1) / 6) - y, length / 6);
        place(
          'box',
          (next.x + v.x) / 2,
          cy,
          (next.z + v.z) / 2,
          0.085,
          0.105,
          length / 6 + 0.025,
          0x93978a,
          incline,
          angle
        );
      }
    }
    if (i === 1 || i === 3 || i === 5)
      place('box', c.x, (y - 1.05) / 2, c.z, p.bridgeWidth * 0.69, y + 1.05, 0.35, 0x74786c, 0, angle);
  }

  const islands = landforms(p),
    i = islands[0];
  // The Benten hall faces the landing. Slightly flared lintel ends mark the torii.
  const gx = i.x + 0.08 * i.rx,
    gz = i.z + 0.52 * i.rz;
  const gateWidth = Math.max(1.3, Math.min(2.7, p.bridgeWidth * 1.25));
  const red = 0xa7442b,
    darkRed = 0x793225;
  for (const sign of [-1, 1]) {
    const x = gx + sign * gateWidth * 0.42;
    place('round', x, 1.64, gz, 0.13, 2.27, 0.13, red, 0, 0, sign * 0.035);
    place('round', x, 0.68, gz, 0.165, 0.3, 0.165, 0x484d45);
    place('box', gx + sign * gateWidth * 0.58, 2.86, gz, gateWidth * 0.29, 0.14, 0.28, red, 0, 0, sign * 0.1);
    place('box', gx + sign * gateWidth * 0.58, 2.95, gz, gateWidth * 0.3, 0.076, 0.32, 0x443d34, 0, 0, sign * 0.1);
  }
  place('box', gx, 2.83, gz, gateWidth * 0.96, 0.14, 0.28, red);
  place('box', gx, 2.92, gz, gateWidth * 0.96, 0.076, 0.32, 0x443d34);
  place('box', gx, 2.49, gz, gateWidth * 1.14, 0.13, 0.16, red);
  place('box', gx, 2.66, gz, 0.15, 0.25, 0.17, darkRed);
  const shrineScale = Math.min(1, i.rx / 3, i.rz / 2.3),
    sx = i.x,
    sz = i.z - 0.36 * i.rz;
  function shrineBox(x, y, z, w, h, d, color, rx = 0) {
    place(
      'box',
      sx + x * shrineScale,
      0.53 + y * shrineScale,
      sz + z * shrineScale,
      w * shrineScale,
      h * shrineScale,
      d * shrineScale,
      color,
      rx
    );
  }
  shrineBox(0, 0.105, 0, 2.2, 0.21, 1.77, 0x88877c);
  shrineBox(0, 0.3, 0, 2.04, 0.17, 1.63, 0x5a4c38);
  shrineBox(0, 1.06, 0, 1.78, 1.48, 1.33, 0x8c4931);
  for (const x of [-0.89, 0, 0.89]) shrineBox(x, 1.07, 0.7, 0.095, 1.52, 0.1, 0x5b3827);
  shrineBox(0, 1.7, 0.72, 1.86, 0.14, 0.16, darkRed);
  for (const x of [-0.44, 0.44]) {
    shrineBox(x, 1.16, 0.699, 0.72, 0.82, 0.052, 0xbe9861);
    for (let j = -2; j <= 2; j++) shrineBox(x + j * 0.115, 1.17, 0.745, 0.033, 0.82, 0.04, 0x6c5037);
  }
  for (const sign of [-1, 1]) {
    shrineBox(0, 2.04, sign * 0.48, 2.47, 0.14, 1.23, 0x42463c, sign * 0.42);
    shrineBox(0, 1.88, sign * 0.91, 2.65, 0.1, 0.4, 0x56584b, sign * 0.28);
  }
  shrineBox(0, 2.325, 0, 2.65, 0.17, 0.19, 0x55594d);

  const leaves = [0x538354, 0x698c52, 0x638a58, 0x738f61, 0x456f50];
  const flower = [0xffefdf, 0xf3e4e0, 0xe7c0b9];
  for (let patch = 0; patch < 12; patch++) {
    const theta = patch === 10 ? 1.78 : patch === 11 ? 1.61 : patch * 2.39996 + 0.23;
    if (theta % TAU > 0.84 && theta % TAU < 1.3) continue;
    const origin = shorePoint(p, theta, patch >= 10 ? -3.25 - random() * 0.95 : -1.3 - random() * 1.2);
    const radius = 0.78 + random() * 1.42,
      number = Math.round(radius * 26);
    for (let j = 0; j < number; j++) {
      const a = random() * TAU,
        r = Math.sqrt(random()) * radius;
      const x = origin.x + Math.cos(a) * r,
        z = origin.z + Math.sin(a) * r * 0.7;
      const size = 0.1 + random() * 0.16;
      place(
        'pad',
        x,
        WATER_Y + 0.014 + random() * 0.009,
        z,
        size,
        1,
        size * (0.79 + 0.23 * random()),
        leaves[j % leaves.length],
        0,
        TAU * random()
      );
      if (j % 16 === 0) {
        for (let k = 0; k < 8; k++) {
          const t = (k * TAU) / 8;
          place(
            'petal',
            x + Math.sin(t) * 0.043,
            WATER_Y + 0.064,
            z + Math.cos(t) * 0.043,
            0.03,
            0.016,
            0.054,
            flower[j % flower.length],
            -0.61,
            t
          );
        }
        place('petal', x, WATER_Y + 0.072, z, 0.029, 0.025, 0.029, 0xd7b363);
      }
    }
  }
  const rocks = [0x525853, 0x5e655b, 0x858578, 0x667166, 0x74756a];
  function rock(x, y, z, sz) {
    place(
      'boulder',
      x,
      y - 0.085,
      z,
      sz * (0.86 + random() * 0.5),
      sz * (0.38 + random() * 0.38),
      sz,
      rocks[Math.floor(random() * rocks.length)],
      random() * 0.25,
      random() * TAU,
      random() * 0.18
    );
  }
  for (let k = 0; k < 105; k++) {
    const a = TAU * random();
    if (random() < 0.28 && a < Math.PI) continue;
    const point = shorePoint(p, a, 0.06 + random() * 0.41);
    rock(point.x, 0.015, point.z, 0.15 + random() * 0.39);
  }
  for (const island of islands) {
    for (let j = 0; j < 25; j++) {
      const a = random() * TAU,
        f =
          0.94 *
          (1 +
            0.106 * Math.cos(3 * a + island.phase) +
            0.074 * Math.sin(2 * a) +
            0.036 * Math.cos(7 * a - island.phase));
      rock(
        island.x + Math.cos(a) * island.rx * f,
        0,
        island.z + Math.sin(a) * island.rz * f,
        0.18 + random() * 0.39
      );
    }
  }
  const padPos = [],
    padColor = [],
    padIndex = [];
  const sectors = 21;
  for (let ring = 0; ring < 3; ring++) {
    for (let j = 0; j <= sectors; j++) {
      const angle = 0.085 + (j * (TAU - 0.17)) / sectors;
      const radius = ring * 0.5 * (1 + 0.025 * Math.sin(angle * 4) - 0.026 * Math.cos(angle * 7));
      const light = 0.66 + radius * (0.23 + 0.1 * Math.sin(angle + 0.6)) + (j % 3 === 0 ? 0.08 : 0);
      padPos.push(radius * Math.cos(angle), 0.002 * ring * (1 + Math.cos(3 * angle)), radius * Math.sin(angle));
      padColor.push(light, light + 0.015, light - 0.015);
      const n = padPos.length / 3 - 1;
      if (ring && j) padIndex.push(n - sectors - 2, n, n - 1, n - sectors - 2, n - sectors - 1, n);
    }
  }
  const padGeo = new THREE.BufferGeometry();
  padGeo.setIndex(padIndex);
  padGeo.setAttribute('position', new THREE.Float32BufferAttribute(padPos, 3));
  padGeo.setAttribute('color', new THREE.Float32BufferAttribute(padColor, 3));
  padGeo.computeVertexNormals();
  const boulder = new THREE.IcosahedronGeometry(1, 1),
    pos = boulder.getAttribute('position');
  const rockColors = [];
  for (let n = 0; n < pos.count; n++) {
    const x = pos.getX(n),
      y = pos.getY(n),
      z = pos.getZ(n);
    const rough = 0.9 + 0.08 * Math.sin(x * 11 + z * 6) + 0.075 * Math.cos(y * 6 - z * 8);
    pos.setXYZ(n, x * rough + 0.19 * y, Math.min(0.78, y * rough), z * rough);
    const color = 0.73 + 0.18 * Math.max(0, y) + 0.12 * Math.sin(x * 16 + z * 10);
    rockColors.push(color, color + 0.019, color - 0.014);
  }
  boulder.setAttribute('color', new THREE.Float32BufferAttribute(rockColors, 3));
  boulder.computeVertexNormals();
  const geometries = {
    box: new THREE.BoxGeometry(),
    round: new THREE.CylinderGeometry(1, 1, 1, 14),
    boulder,
    petal: new THREE.SphereGeometry(1, 7, 5),
    pad: padGeo,
  };
  const material = new THREE.MeshStandardMaterial({ roughness: 0.94 });
  for (const [kind, records] of shapes) {
    const surface =
      kind === 'boulder' || kind === 'pad'
        ? new THREE.MeshStandardMaterial({ roughness: 0.94, vertexColors: true })
        : material;
    const mesh = new THREE.InstancedMesh(geometries[kind], surface, records.length);
    records.forEach(([matrix, tint], i) => {
      mesh.setMatrixAt(i, matrix);
      mesh.setColorAt(i, tint);
    });
    mesh.name = {
      box: 'Stone bridge, shrine and torii beams',
      round: 'Lacquered torii pillars',
      boulder: 'Bank stones',
      petal: 'Water lily flowers',
      pad: 'Water lily beds',
    }[kind];
    if (kind === 'box') mesh.userData.weatherRoof = true;
    mesh.castShadow = kind !== 'pad';
    mesh.receiveShadow = true;
    group.add(mesh);
  }
}

export function createPond(config) {
  const p = layout(config),
    group = new THREE.Group();
  group.name = 'Kyōyōchi pond and Benten Island';
  group.position.z = p.centerZ;
  bankAndIslands(group, p, config);
  makeDetails(group, p);
  group.add(pondWater(p));
  return group;
}
