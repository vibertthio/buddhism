import * as THREE from 'three';

// A top-down height field shared by the precipitation and exposed-surface shaders.
// Uncovered cells are below ground level. World-space lookup also works for the
// tea garden's translated buildings and the pond's instanced bridge and shrine.
export const shelterGLSL = `
uniform sampler2D shelterMap;
uniform vec4 shelterRect;
float roofHeightAt(vec2 xz) {
  vec2 uv = (xz - shelterRect.xy) * shelterRect.zw;
  if (any(lessThan(uv, vec2(0.))) || any(greaterThanEqual(uv, vec2(1.)))) return -2.;
  return texture2D(shelterMap, uv).r;
}`;

function texture(heights, width, depth) {
  const map = new THREE.DataTexture(heights, width, depth, THREE.RedFormat, THREE.FloatType);
  map.minFilter = map.magFilter = THREE.NearestFilter;
  map.needsUpdate = true;
  return map;
}

export function createShelterMap() {
  const uniforms = {
    shelterMap: { value: texture(new Float32Array([-2]), 1, 1) },
    shelterRect: { value: new THREE.Vector4(0, 0, 1, 1) },
  };
  let previous = [];
  const bounds = new THREE.Box3(),
    box = new THREE.Box3();
  const a = new THREE.Vector3(),
    b = new THREE.Vector3(),
    c = new THREE.Vector3();
  const instance = new THREE.Matrix4(),
    world = new THREE.Matrix4();

  function update(groups) {
    const roofs = [];
    for (const group of groups) {
      group.updateWorldMatrix(true, true);
      group.traverse((object) => {
        if (object.userData.weatherRoof) roofs.push(object);
      });
    }
    if (roofs.length === previous.length && roofs.every((roof, i) => roof === previous[i])) return;
    previous = roofs;
    bounds.makeEmpty();
    for (const roof of roofs) {
      const source = roof.isInstancedMesh ? roof : roof.geometry;
      if (!source.boundingBox) source.computeBoundingBox();
      bounds.union(box.copy(source.boundingBox).applyMatrix4(roof.matrixWorld));
    }
    if (bounds.isEmpty()) bounds.set(a.set(0, 0, 0), b.set(1, 1, 1));
    const x0 = bounds.min.x - 0.25,
      z0 = bounds.min.z - 0.25;
    const width = bounds.max.x - x0 + 0.25,
      depth = bounds.max.z - z0 + 0.25;
    const nx = Math.max(1, Math.min(1024, Math.ceil(width * 8)));
    const nz = Math.max(1, Math.min(1024, Math.ceil(depth * 8)));
    const dx = width / nx,
      dz = depth / nz;
    const heights = new Float32Array(nx * nz).fill(-2);

    function rasterize(geometry, matrix) {
      const vertices = geometry.attributes.position,
        indices = geometry.index;
      const count = indices?.count ?? vertices.count;
      for (let k = 0; k < count; k += 3) {
        a.fromBufferAttribute(vertices, indices ? indices.getX(k) : k).applyMatrix4(matrix);
        b.fromBufferAttribute(vertices, indices ? indices.getX(k + 1) : k + 1).applyMatrix4(matrix);
        c.fromBufferAttribute(vertices, indices ? indices.getX(k + 2) : k + 2).applyMatrix4(matrix);
        const bx = b.x - a.x,
          bz = b.z - a.z,
          cx = c.x - a.x,
          cz = c.z - a.z;
        const det = bx * cz - bz * cx;
        if (Math.abs(det) < 0.000001) continue;
        const ix0 = Math.max(0, Math.floor((Math.min(a.x, b.x, c.x) - x0) / dx));
        const ix1 = Math.min(nx - 1, Math.floor((Math.max(a.x, b.x, c.x) - x0) / dx));
        const iz0 = Math.max(0, Math.floor((Math.min(a.z, b.z, c.z) - z0) / dz));
        const iz1 = Math.min(nz - 1, Math.floor((Math.max(a.z, b.z, c.z) - z0) / dz));
        for (let iz = iz0; iz <= iz1; iz++) {
          const pz = z0 + (iz + 0.5) * dz - a.z;
          for (let ix = ix0; ix <= ix1; ix++) {
            const px = x0 + (ix + 0.5) * dx - a.x;
            const u = (px * cz - pz * cx) / det,
              v = (bx * pz - bz * px) / det;
            if (u < -1e-5 || v < -1e-5 || u + v > 1.00001) continue;
            const j = iz * nx + ix;
            heights[j] = Math.max(heights[j], a.y + u * (b.y - a.y) + v * (c.y - a.y));
          }
        }
      }
    }

    for (const roof of roofs) {
      if (!roof.isInstancedMesh) rasterize(roof.geometry, roof.matrixWorld);
      else
        for (let i = 0; i < roof.count; i++) {
          roof.getMatrixAt(i, instance);
          rasterize(roof.geometry, world.multiplyMatrices(roof.matrixWorld, instance));
        }
    }
    uniforms.shelterMap.value.dispose();
    uniforms.shelterMap.value = texture(heights, nx, nz);
    uniforms.shelterRect.value.set(x0, z0, 1 / width, 1 / depth);
  }
  return { uniforms, update };
}
