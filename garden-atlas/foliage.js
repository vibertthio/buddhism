import * as THREE from 'three';

const pine = ['#203b30', '#2b4838', '#365840', '#446848', '#567951', '#6a8b5b', '#809b6e', '#94a97b'];
const camellia = ['#273d2b', '#304e32', '#3b5d39', '#4c6c41', '#5d7d48', '#708c53', '#859d62', '#a0ac72'];
const maple = {
  spring: ['#745947', '#717c43', '#7c9a48', '#90b458', '#a2c560', '#b5d778', '#cbe598', '#e0ecb2'],
  summer: ['#204b31', '#2b6039', '#38763f', '#4b8843', '#629e46', '#7bb24e', '#98c56a', '#bad68b'],
  autumn: ['#571c29', '#762031', '#922432', '#ad2b2c', '#c53a30', '#dc4b32', '#ea623b', '#f38249'],
};
const amber = ['#63332e', '#814034', '#a2472f', '#b95a2c', '#ce6a26', '#db7d30', '#e99b3d', '#efbc56'];
const beech = {
  spring: ['#60784a', '#759252', '#89ab5b', '#9abb68', '#aecb78', '#c0d88b', '#d3e5a2', '#e0edb4'],
  summer: ['#3a4b30', '#465c34', '#556e3c', '#638246', '#79964d', '#91a95b', '#abbe70', '#c0cb86'],
  autumn: ['#685330', '#88632d', '#a07830', '#ba8b2f', '#cf9e37', '#e1b544', '#eccb61', '#f4de83'],
};
const bronze = ['#3e412e', '#505037', '#60633b', '#707344', '#83844a', '#969753', '#a8a465', '#b8b477'];

export function leafPalette(kind, season, warmMaple = false) {
  if (kind === 'pine') return pine;
  if (kind === 'camellia') return camellia;
  if (kind === 'beech') return beech[season] || beech.summer;
  if (season === 'autumn' && (warmMaple || kind === 'bronze')) return amber;
  if (kind === 'bronze' && season === 'summer') return bronze;
  return maple[season] || maple.summer;
}

// Add the small, tapering forks that the leafy sprays cover in summer.
// The fork angles depend on the limb, so changing season never reseeds the grove.
export function winterForks(matrices, start, tip, length) {
  const heading = Math.atan2(tip.z - start.z, tip.x - start.x);
  const variation = Math.sin(tip.x * 11.3 + tip.y * 7.1 + tip.z * 5.9);
  const up = new THREE.Vector3(0, 1, 0);
  const frame = new THREE.Object3D();
  function segment(from, angle, run, lift, radius) {
    const vector = new THREE.Vector3(run * Math.cos(angle), lift, run * Math.sin(angle));
    const to = from.clone().add(vector);
    frame.position.lerpVectors(from, to, 0.5);
    frame.scale.set(radius, vector.length(), radius);
    frame.quaternion.setFromUnitVectors(up, vector.normalize());
    frame.updateMatrix();
    matrices.push(frame.matrix.clone());
    return to;
  }
  for (const side of [-1, 1]) {
    const angle = heading + side * (0.48 + 0.17 * variation);
    const run = length * (0.64 + 0.21 * side * variation);
    const fork = segment(tip, angle, run, length * (0.35 + 0.12 * variation), 0.016 * length);
    segment(fork, angle + side * 0.44, run * 0.55, length * 0.31, 0.009 * length);
    segment(fork, angle - side * 0.32, run * 0.34, length * 0.47, 0.007 * length);
  }
}

export function addWinterTwigs(group, matrices) {
  if (!matrices.length) return;
  const mesh = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.38, 1, 1, 3, 1, true),
    new THREE.MeshLambertMaterial({ color: '#69594a' }),
    matrices.length
  );
  matrices.forEach((matrix, i) => mesh.setMatrixAt(i, matrix));
  mesh.computeBoundingSphere();
  mesh.name = 'Bare winter twigs';
  mesh.receiveShadow = true;
  group.add(mesh);
}

// Each tree drops a loose patch beneath its actual crown. The supplied surface
// limits scatter to planted ground and gives each leaf a position on that surface.
export function addFallenLeaves(group, trees, heightAt, random, leavesPerTree) {
  const frames = [];
  const frame = new THREE.Object3D();
  for (const { x, z, radius } of trees) {
    for (let i = 0; i < leavesPerTree; i++) {
      const angle = random() * Math.PI * 2;
      const r = radius * Math.sqrt(random());
      const lx = x + Math.cos(angle) * r + radius * 0.22;
      const lz = z + Math.sin(angle) * r;
      const y = heightAt(lx, lz);
      if (y === null) continue;
      const size = 0.036 + random() * 0.028;
      frame.position.set(lx, y + 0.007, lz);
      frame.rotation.set((random() - 0.5) * 0.12, random() * Math.PI * 2, (random() - 0.5) * 0.14);
      frame.scale.setScalar(size);
      frame.updateMatrix();
      frames.push(frame.matrix.clone());
    }
  }
  if (!frames.length) return;
  const outline = [
    [0, -1],
    [0.16, -0.34],
    [0.62, -0.77],
    [0.42, -0.15],
    [0.92, -0.31],
    [0.49, 0.12],
    [0.71, 0.25],
    [0.18, 0.41],
    [0, 0.66],
    [-0.18, 0.42],
    [-0.71, 0.25],
    [-0.48, 0.1],
    [-0.9, -0.31],
    [-0.41, -0.16],
    [-0.63, -0.76],
    [-0.15, -0.34],
  ];
  const pos = [0, 0.12, 0.12],
    indices = [];
  outline.forEach(([x, z], i) => {
    pos.push(x, 0.04 * Math.abs(x), z);
    indices.push(0, ((i + 1) % outline.length) + 1, i + 1);
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const mesh = new THREE.InstancedMesh(
    geometry,
    new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }),
    frames.length
  );
  const inks = [
    new THREE.Color('#952e26'),
    new THREE.Color('#bb472e'),
    new THREE.Color('#cf702d'),
    new THREE.Color('#bc893a'),
    new THREE.Color('#804731'),
  ];
  frames.forEach((matrix, i) => {
    mesh.setMatrixAt(i, matrix);
    mesh.setColorAt(i, inks[Math.floor(random() * inks.length)]);
  });
  mesh.computeBoundingSphere();
  mesh.name = 'Fallen maple leaves';
  mesh.receiveShadow = true;
  group.add(mesh);
}
