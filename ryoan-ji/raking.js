import * as THREE from 'three';
import { gardenDefaults } from './garden-defaults.js';

const { clamp } = THREE.MathUtils;
const styles = { ryoanji: 0, islands: 1, parallel: 2, waves: 3, stream: 4, crosswise: 5 };

// Seed exact line segments at the gravel cells they touch. Two directional sweeps
// propagate their nearest edge labels, so wider collars do not require walking
// over all 48 stones for each gravel sample.
function shoreDistances(garden, outlines, w, h, reach) {
  const squared = new Float32Array(w * h).fill(reach * reach);
  const labels = new Int32Array(w * h).fill(-1),
    segments = [],
    interiors = [];
  const cellX = garden.width / w,
    cellZ = garden.depth / h;
  function consider(index, edge, x, z) {
    if (edge < 0 || edge === labels[index]) return;
    const seg = segments[edge],
      ex = x - seg.x,
      ez = z - seg.z;
    const t = clamp((ex * seg.dx + ez * seg.dz) * seg.invLengthSquared, 0, 1);
    const dx = ex - t * seg.dx,
      dz = ez - t * seg.dz,
      dist = dx * dx + dz * dz;
    if (dist < squared[index]) {
      squared[index] = dist;
      labels[index] = edge;
    }
  }
  for (const { outline } of outlines) {
    const rows = new Map();
    for (let i = 0; i < outline.length; i++) {
      const a = outline[i],
        b = outline[(i + 1) % outline.length];
      const x0 = a.x + garden.width / 2,
        z0 = a.z + garden.depth / 2;
      const dx = b.x - a.x,
        dz = b.z - a.z,
        lenSq = dx * dx + dz * dz;
      if (!lenSq) continue;
      const edge = segments.length;
      segments.push({ x: x0, z: z0, dx, dz, invLengthSquared: 1 / lenSq });
      const steps = Math.max(1, Math.ceil(1.5 * Math.max(Math.abs(dx / cellX), Math.abs(dz / cellZ))));
      for (let j = 0; j <= steps; j++) {
        const ix = clamp(Math.floor((x0 + (j * dx) / steps) / cellX), 0, w - 1);
        const iz = clamp(Math.floor((z0 + (j * dz) / steps) / cellZ), 0, h - 1);
        consider(iz * w + ix, edge, (ix + 0.5) * cellX, (iz + 0.5) * cellZ);
      }
      const start = Math.max(0, Math.ceil((Math.min(a.z, b.z) + garden.depth / 2) / cellZ - 0.5));
      const end = Math.min(h, Math.ceil((Math.max(a.z, b.z) + garden.depth / 2) / cellZ - 0.5));
      for (let iz = start; iz < end; iz++) {
        const t = ((iz + 0.5) * cellZ - z0) / dz;
        if (!rows.has(iz)) rows.set(iz, []);
        rows.get(iz).push(x0 + t * dx);
      }
    }
    for (const [iz, intersections] of rows) {
      intersections.sort((a, b) => a - b);
      for (let k = 1; k < intersections.length; k += 2) {
        const start = clamp(Math.ceil(intersections[k - 1] / cellX - 0.5), 0, w);
        const end = clamp(Math.ceil(intersections[k] / cellX - 0.5), 0, w);
        interiors.push([iz * w + start, iz * w + end]);
      }
    }
  }
  for (const step of [1, -1]) {
    const firstZ = step > 0 ? 0 : h - 1,
      firstX = step > 0 ? 0 : w - 1;
    for (let iz = firstZ; iz >= 0 && iz < h; iz += step) {
      const z = (iz + 0.5) * cellZ;
      for (let ix = firstX; ix >= 0 && ix < w; ix += step) {
        const at = iz * w + ix,
          x = (ix + 0.5) * cellX;
        if (ix !== firstX) consider(at, labels[at - step], x, z);
        if (iz !== firstZ) {
          const last = at - step * w;
          consider(at, labels[last], x, z);
          if (ix > 0) consider(at, labels[last - 1], x, z);
          if (ix < w - 1) consider(at, labels[last + 1], x, z);
        }
      }
    }
  }
  // Keep the space between several stones in a shared hull on the inside.
  for (const [start, end] of interiors) squared.fill(0, start, end);
  return squared;
}

// A stream function for flow around elliptical islands. Streamlines part before
// a group and rejoin beyond it. The sign and position rotate with the rake angle.
export function flowObstacles(islands, angle) {
  const t = THREE.MathUtils.degToRad(angle),
    sx = Math.cos(t),
    sz = -Math.sin(t);
  return islands.map(({ center, outline }) => {
    let along = 0.18,
      across = 0.18;
    for (const p of outline) {
      const x = p.x - center.x,
        z = p.z - center.z;
      along = Math.max(along, Math.abs(x * sx + z * sz));
      across = Math.max(across, Math.abs(z * sx - x * sz));
    }
    return {
      x: center.x,
      z: center.z,
      sx,
      sz,
      along: 1 / (along + 0.18) ** 2,
      across: 1 / (across + 0.18) ** 2,
    };
  });
}
export function streamOffset(x, z, obstacles) {
  let offset = 0;
  for (const o of obstacles) {
    const dx = x - o.x,
      dz = z - o.z;
    const along = dx * o.sx + dz * o.sz,
      across = dz * o.sx - dx * o.sz;
    offset -= across / Math.max(1, along * along * o.along + across * across * o.across);
  }
  return offset;
}

function rakeField(garden, sand, shapes, reach) {
  const rings = ['ryoanji', 'islands'].includes(sand.pattern);
  const flow = sand.pattern === 'stream';
  const w = rings || flow ? Math.min(1024, Math.max(64, Math.ceil(garden.width * 18))) : 1;
  const h = rings || flow ? Math.min(1024, Math.max(48, Math.ceil(garden.depth * 18))) : 1;
  const outer = rings ? shoreDistances(garden, shapes.islands, w, h, reach) : null;
  const inner =
    rings && shapes.collars !== shapes.islands ? shoreDistances(garden, shapes.collars, w, h, reach) : outer;
  const data = new Uint8Array(w * h * 4);
  const obstacles = flow ? flowObstacles(shapes.islands, sand.angle) : [];
  const flowRange = Math.max(2, garden.width, garden.depth);
  for (let iz = 0; iz < h; iz++) {
    const z = ((iz + 0.5) / h - 0.5) * garden.depth;
    for (let ix = 0; ix < w; ix++) {
      const i = iz * w + ix,
        k = 4 * i;
      data[k] = outer ? Math.round((255 * Math.sqrt(outer[i])) / reach) : 255;
      data[k + 1] = inner ? Math.round((255 * Math.sqrt(inner[i])) / reach) : 255;
      // Use two channels for the metre offset, so even a wide court can resolve
      // individual tines. Decoding with a dot product preserves linear filtering.
      const offset = flow ? streamOffset(((ix + 0.5) / w - 0.5) * garden.width, z, obstacles) : 0;
      const packed = Math.round(65535 * clamp(0.5 + offset / (2 * flowRange), 0, 1));
      data[k + 2] = packed >>> 8;
      data[k + 3] = packed & 255;
    }
  }
  return { data, w, h, flowRange, reach };
}

// The plan uses the same distance and flow fields as the 3D material. At low
// magnification it draws every nth tine, while keeping collar widths in metres.
export function rakePlanImage(garden, settings, shapes, width, height) {
  const sand = { ...gardenDefaults.sand, ...settings };
  const spacing = Math.max(0.04, sand.spacing),
    collar = Math.max(0, sand.islandWidth),
    border = Math.max(0, sand.perimeterWidth);
  const reach = Math.max(collar + spacing * 1.5, spacing * 2);
  const field = rakeField(garden, sand, shapes, reach),
    { w, h, data } = field;
  const pixelsPerMetre = width / garden.width;
  const penSpacing = spacing * Math.max(1, Math.ceil(2.9 / (spacing * pixelsPerMetre)));
  const lineWidth = clamp(0.63 / (penSpacing * pixelsPerMetre), 0.065, 0.25);
  const t = THREE.MathUtils.degToRad(sand.angle),
    cos = Math.cos(t),
    sin = Math.sin(t);
  const image = new ImageData(width, height),
    paper = image.data;
  const smooth = (a, b, v) => THREE.MathUtils.smoothstep(v, a, b);
  const stroke = (phase) =>
    1 - smooth(lineWidth * 0.42, lineWidth + 0.08, Math.abs(phase - Math.round(phase)));
  const blend = (a, b, t) => a + (b - a) * t;
  const corner = clamp(border * 1.63, 0.18, Math.min(garden.width, garden.depth) * 0.39);
  const islandPass = sand.pattern === 'ryoanji' || sand.pattern === 'islands',
    current = sand.pattern === 'stream';
  for (let py = 0; py < height; py++) {
    const z = ((py + 0.5) / height - 0.5) * garden.depth;
    const gy = clamp(((py + 0.5) * h) / height - 0.5, 0, h - 1),
      iy = Math.floor(gy),
      fy = gy - iy;
    const first = iy * w,
      second = Math.min(iy + 1, h - 1) * w;
    for (let px = 0; px < width; px++) {
      const x = ((px + 0.5) / width - 0.5) * garden.width;
      const along = x * cos - z * sin,
        across = x * sin + z * cos;
      const hand = 0.014 * Math.sin(0.72 * along + 0.18 * across) + 0.006 * Math.sin(2.15 * along);
      let darkness = 0,
        outline = 0,
        displacement = 0,
        outer = reach,
        inner = reach;
      if (islandPass || current) {
        const gx = clamp(((px + 0.5) * w) / width - 0.5, 0, w - 1),
          i = Math.floor(gx),
          j = Math.min(i + 1, w - 1),
          fx = gx - i;
        const a = 4 * (first + i),
          b = 4 * (first + j),
          c = 4 * (second + i),
          d = 4 * (second + j);
        const sample = (k) =>
          blend(blend(data[a + k], data[b + k], fx), blend(data[c + k], data[d + k], fx), fy);
        if (current) displacement = ((sample(2) * 256 + sample(3)) / 65535 - 0.5) * 2 * field.flowRange;
        else {
          outer = (sample(0) * reach) / 255;
          inner = (sample(1) * reach) / 255;
        }
      }
      let phase = (across + hand) / penSpacing;
      if (sand.pattern === 'waves')
        phase = (across + hand + 0.48 * Math.sin(0.51 * along + 0.14 * across)) / penSpacing;
      if (current)
        phase = (across + displacement + 0.32 * Math.sin(0.36 * along + 0.25 * across) + hand) / penSpacing;
      if (sand.pattern === 'crosswise') {
        const module = Math.max(1.15, 14 * spacing);
        const section =
          Math.floor((along + garden.width / 2) / module) + Math.floor((across + garden.depth / 2) / module);
        if (Math.abs(section % 2) === 1) phase = (along + 0.016 * Math.sin(across * 0.9)) / penSpacing;
      }
      darkness = stroke(phase + 0.5);
      if (islandPass && collar > 0) {
        const local = stroke(inner / penSpacing + 0.44);
        const ring = 1 - smooth(collar - 0.27 * spacing, collar + 0.22 * spacing, inner);
        darkness = blend(darkness, local, ring);
        if (sand.pattern === 'ryoanji') {
          const skirt = smooth(Math.max(0.1, collar * 0.39), Math.max(0.16, collar * 0.69), outer);
          const inside = 1 - smooth(collar - 0.1 * spacing, collar + 0.39 * spacing, outer);
          darkness = blend(darkness, stroke((outer - collar) / penSpacing - 0.05), skirt * inside);
          const pen = Math.max(spacing * 0.195, 0.5 / pixelsPerMetre);
          outline = Math.exp(-0.5 * ((outer - collar) / pen) ** 2);
        }
      }
      if (sand.pattern === 'ryoanji' && border > 0) {
        const dx = Math.abs(x) - garden.width / 2 + corner,
          dz = Math.abs(z) - garden.depth / 2 + corner;
        const inset = corner - Math.hypot(Math.max(dx, 0), Math.max(dz, 0)) - Math.min(Math.max(dx, dz), 0);
        const band =
          (1 - smooth(border - 0.32 * spacing, border + 0.32 * spacing, inset)) *
          smooth(collar + 0.06 * spacing, collar + 0.6 * spacing, outer);
        darkness = blend(darkness, stroke((inset - border) / penSpacing - 0.06), band);
      }
      const ink = clamp(darkness * 0.47 + outline * 0.92, 0, 1),
        k = 4 * (py * width + px);
      paper[k] = 238 - 74 * ink;
      paper[k + 1] = 237 - 66 * ink;
      paper[k + 2] = 222 - 73 * ink;
      paper[k + 3] = 255;
    }
  }
  return image;
}

export function createRakedBed(garden, settings, shapes, grain) {
  const sand = { ...gardenDefaults.sand, ...settings };
  const { width, depth } = garden;
  const spacing = Math.max(0.04, sand.spacing);
  const collarWidth = Math.max(0, sand.islandWidth);
  const reach = Math.max(collarWidth + spacing * 1.5, spacing * 2);
  const { data, w, h, flowRange } = rakeField(garden, sand, shapes, reach);
  const texture = new THREE.DataTexture(data, w, h, THREE.RGBAFormat);
  texture.minFilter = texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  grain.repeat.set(width / 1.28, depth / 1.28);
  const material = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 1,
    map: grain,
    bumpMap: grain,
    bumpScale: 0.14,
  });
  material.addEventListener('dispose', () => texture.dispose());
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      gardenExtent: { value: new THREE.Vector2(width, depth) },
      shoreMap: { value: texture },
      rakeSpacing: { value: spacing },
      rakeAngle: { value: THREE.MathUtils.degToRad(sand.angle) },
      rakeStyle: { value: styles[sand.pattern] ?? styles.ryoanji },
      collarWidth: { value: collarWidth },
      edgeWidth: { value: Math.max(0, sand.perimeterWidth) },
      reach: { value: reach },
      flowRange: { value: flowRange },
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
      uniform float rakeSpacing, rakeAngle, rakeStyle, collarWidth, edgeWidth, reach, flowRange;
      // Tines cut a comparatively narrow furrow and heap grains to either side.
      float gravelRidge(float cycles) {
        float footprint=fwidth(cycles);
        float first=cos(6.2831853*cycles)*(1.-smoothstep(.23,.83,footprint));
        float second=cos(12.5663706*cycles)*(1.-smoothstep(.18,.59,footprint));
        return first-.25*second;
      }
      float roundedEdge(vec2 p,vec2 halfSize,float radius){
        vec2 q=abs(p)-halfSize+radius;
        return radius-length(max(q,0.))-min(max(q.x,q.y),0.);
      }
      // A broad finishing pass can still be seen when its individual teeth are
      // smaller than the pixel. Widen the footprint before filtering the profile.
      float finishingGroove(float dist,float sigma){
        float footprint=fwidth(dist);
        float width=sqrt(sigma*sigma+.17*footprint*footprint);
        float s=dist/max(.001,width);
        return (sigma/width)*exp(-.5*s*s);
      }
    `
      )
      .replace(
        '#include <map_fragment>',
        `
      #include <map_fragment>
      vec2 heading=vec2(cos(rakeAngle),-sin(rakeAngle));
      float along=dot(vGardenPoint,heading), crosswise=dot(vGardenPoint,vec2(-heading.y,heading.x));
      float hand=.014*sin(.72*along+.18*crosswise)+.006*sin(2.15*along);
      vec4 field=texture2D(shoreMap,vGardenPoint/gardenExtent+.5);
      float outer=field.r*reach,inner=field.g*reach;
      float straight=gravelRidge((crosswise+hand)/rakeSpacing);
      float furrow=straight, finishing=0., shoulder=0.;
      if(rakeStyle<1.5){
        float ring=gravelRidge(inner/rakeSpacing-.06);
        if(rakeStyle<.5){
          // A repeated island rake ends at a second unbroken perimeter cut.
          // That last cut is deeper, with a narrow raised shoulder on its inside.
          float width=collarWidth;
          float outerPhase=(outer-width)/rakeSpacing;
          float closing=gravelRidge(outerPhase+.45);
          float ringBand=1.-smoothstep(width-.27*rakeSpacing,width+.22*rakeSpacing,inner);
          float skirt=smoothstep(max(.10,width*.39),max(.16,width*.69),outer);
          float inside=1.-smoothstep(width-.10*rakeSpacing,width+.39*rakeSpacing,outer);
          furrow=mix(straight,ring,ringBand*step(.001,width));
          furrow=mix(furrow,closing,skirt*inside*step(.001,width));
          finishing=finishingGroove(outer-width,rakeSpacing*.195)*step(.001,width);
          shoulder=finishingGroove(outer-width+.34*rakeSpacing,rakeSpacing*.21)*step(.001,width);
          // Parallel return passes follow the court boundary and turn through its corners.
          float corner=clamp(edgeWidth*1.63,.18,min(gardenExtent.x,gardenExtent.y)*.39);
          float inset=roundedEdge(vGardenPoint,gardenExtent*.5,corner);
          float border=1.-smoothstep(edgeWidth-.32*rakeSpacing,edgeWidth+.32*rakeSpacing,inset);
          border*=step(.001,edgeWidth)*smoothstep(width+.06*rakeSpacing,width+.60*rakeSpacing,outer);
          furrow=mix(furrow,gravelRidge((inset-edgeWidth)/rakeSpacing+.44),border);
        } else {
          float band=(1.-smoothstep(collarWidth-.37*rakeSpacing,collarWidth+.26*rakeSpacing,inner))*step(.001,collarWidth);
          furrow=mix(straight,ring,band);
        }
      } else if(rakeStyle>2.5 && rakeStyle<3.5) {
        furrow=gravelRidge((crosswise+hand+.48*sin(.51*along+.14*crosswise))/rakeSpacing);
      } else if(rakeStyle>3.5 && rakeStyle<4.5) {
        float offset=(dot(field.ba,vec2(65280.,255.))/65535.-.5)*2.*flowRange;
        furrow=gravelRidge((crosswise+offset+.32*sin(.36*along+.25*crosswise)+hand)/rakeSpacing);
      } else if(rakeStyle>4.5) {
        float module=max(1.15,14.*rakeSpacing);
        vec2 panel=floor((vec2(along,crosswise)+.5*gardenExtent)/module);
        furrow=mix(straight,gravelRidge((along+.016*sin(crosswise*.9))/rakeSpacing),mod(panel.x+panel.y,2.));
      }
      float rakeHeight=rakeSpacing*(.075*furrow-.132*finishing+.078*shoulder);
      diffuseColor.rgb*=.962+.092*furrow-.23*finishing+.065*shoulder;
    `
      )
      .replace(
        '#include <normal_fragment_maps>',
        `
      #include <normal_fragment_maps>
      vec3 surfaceDx=dFdx(-vViewPosition),surfaceDy=dFdy(-vViewPosition);
      vec3 axisX=cross(surfaceDy,normal),axisY=cross(normal,surfaceDx);
      float determinant=dot(surfaceDx,axisX);
      vec3 relief=dFdx(rakeHeight)*axisX+dFdy(rakeHeight)*axisY;
      normal=normalize(normal-sign(determinant)*relief/max(abs(determinant),.0000001));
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
