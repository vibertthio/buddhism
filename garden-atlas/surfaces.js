// Two offset rain fields keep small, expanding wave trains independent. Each wave
// dies before reaching its cell boundary. Distances and speeds are in world metres.
export const rainRingsGLSL = `
  float rainSeed(vec2 cell) {
    vec3 p = fract(vec3(cell.xyx) * .1031);
    p += dot(p, p.yzx + 33.33);
    return fract((p.x + p.y) * p.z);
  }
  vec2 dropWave(vec2 metre, float time) {
    vec2 q = metre * 2.35, cell = floor(q);
    float seed = rainSeed(cell);
    vec2 centre = .5 + .28 * (vec2(seed, rainSeed(cell + 19.3)) - .5);
    vec2 offset = fract(q) - centre;
    float r = length(offset), age = fract(time * (.66 + .36 * seed) + rainSeed(cell - 8.4));
    float edge = age * .345 - r;
    float packet = smoothstep(-.015, .016, edge) * (1. - smoothstep(.025, .15, edge));
    float crest = sin(edge * 98.) * packet * smoothstep(.0, .12, age) * (1. - smoothstep(.55, 1., age));
    return offset / max(r, .002) * crest;
  }
  vec2 rainWaves(vec2 metre, float time) {
    float pixelWidth = max(length(dFdx(metre)), length(dFdy(metre)));
    float resolve = 1. - smoothstep(.009, .065, pixelWidth);
    return resolve * (dropWave(metre, time) + .68 * dropWave(metre * .83 + vec2(8.176, 3.417), time * 1.18));
  }
`;

const vertexDeclarations = `
  varying vec4 vExposedSurface;
  // Convert a normal through rotations and non-uniform scale (including tree/stone instances).
  vec3 outdoorNormal(mat3 matrix, vec3 n) {
    return matrix * (n / max(vec3(dot(matrix[0],matrix[0]), dot(matrix[1],matrix[1]),
                                   dot(matrix[2],matrix[2])), vec3(.0000001)));
  }
`;
const vertexPlacement = `
  vec4 surfacePoint = vec4(transformed, 1.);
  vec3 surfaceNormal = normal;
  #ifdef USE_INSTANCING
    surfacePoint = instanceMatrix * surfacePoint;
    surfaceNormal = outdoorNormal(mat3(instanceMatrix), surfaceNormal);
  #endif
  vExposedSurface = vec4((modelMatrix * surfacePoint).xyz,
                         normalize(outdoorNormal(mat3(modelMatrix), surfaceNormal)).y);
`;

const snowNoiseGLSL = `
  float snowHash(vec2 point) {
    vec3 p = fract(vec3(point.xyx) * .1031);
    p += dot(p, p.yzx + 33.33);
    return fract((p.x + p.y) * p.z);
  }
  float driftNoise(vec2 point) {
    vec2 cell = floor(point), f = fract(point);
    f = f * f * (3. - 2. * f);
    return mix(mix(snowHash(cell), snowHash(cell + vec2(1.,0.)), f.x),
               mix(snowHash(cell + vec2(0.,1.)), snowHash(cell + 1.), f.x), f.y);
  }
`;
const surfaceLighting = `
  float settledSnow = 0., wetness = 0.;
  if (uSurfaceRain + uSurfaceSnow > .001) {
    vec3 p = vExposedSurface.xyz;
    // Tolerate sub-cell slope differences at the roof itself, while its face
    // below and everything underneath the eaves stay in shelter.
    float exposure = smoothstep(-.19, -.025, p.y - roofHeightAt(p.xz));
    float up = vExposedSurface.w;
    #ifdef DOUBLE_SIDED
      up *= gl_FrontFacing ? 1. : -1.;
    #endif
    #ifdef ATLAS_SPRAY
      // A leaf card contains many needles/leaves; both sides show the dust on the spray.
      up = .25 + .64 * abs(up);
    #endif
    if (exposure > .001 && uSurfaceSnow > .001) {
      vec2 drift = p.xz + vec2(.13, .25) * p.y;
      float pockets = .63 * driftNoise(drift * 1.9) + .37 * driftNoise(drift * 8.2);
      float cap = smoothstep(.22 - pockets * .19, .85 - pockets * .40, up);
      #ifdef ATLAS_BOULDER
        // Shelves down the flanks hold a lighter dusting than the stone's crown.
        float crown = smoothstep(.32, .79, vStoneRise + (pockets - .5) * .17);
        cap *= mix(.22 + .60 * smoothstep(.62, .95, up), 1., crown);
      #endif
      settledSnow = uSurfaceSnow * exposure * cap * (.75 + .23 * pockets);
      #ifdef ATLAS_SPRAY
        settledSnow *= smoothstep(.39, .72, pockets) * .82;
      #endif
      // Subtle shadows in gravel furrows and roofing remain visible through the cover.
      float value = dot(diffuseColor.rgb, vec3(.2126, .7152, .0722));
      vec3 powder = vec3(.77, .84, .90) * (.89 + .14 * pockets + .11 * min(value, 1.));
      diffuseColor.rgb = mix(diffuseColor.rgb, powder, settledSnow);
    }
    if (uSurfaceRain > .001 && exposure > .001) {
      wetness = uSurfaceRain * exposure * (.28 + .72 * smoothstep(-.15, .82, up));
      float grazing = 1. - clamp(normalize(cameraPosition - p).y, 0., 1.);
      diffuseColor.rgb *= 1. - .46 * wetness;
      diffuseColor.rgb += vec3(.021, .033, .047) * wetness * grazing * grazing * max(up, 0.);
    }
  }
`;
const poolLighting = `
  vec2 rings = vec2(0.);
  if (uSurfaceRain > .001) {
    float open = smoothstep(-.19, -.025, vExposedSurface.y - roofHeightAt(vExposedSurface.xz));
    rings = rainWaves(vExposedSurface.xz, uSurfaceTime) * open * uSurfaceRain;
    diffuseColor.rgb += dot(rings, vec2(.055,.035)) * vec3(.74,.91,1.);
  }
`;

// Each material keeps its original shader hooks (notably the stone strata and
// raked gravel), and all meshes share the same shelter map and weather uniforms.
export function createWeatherSurfaces(shelterUniforms, shelterGLSL) {
  const rain = { value: 0 },
    snow = { value: 0 },
    clock = { value: 0 };
  const uniforms = { ...shelterUniforms, uSurfaceRain: rain, uSurfaceSnow: snow, uSurfaceTime: clock };
  const installed = new WeakSet(),
    reflections = new Set();
  let season, weather;

  function install(group) {
    group.traverse((mesh) => {
      if (!mesh.isMesh) return;
      const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const material of materials) {
        if (installed.has(material)) continue;
        installed.add(material);
        const kind =
          material.userData.weatherSurface || (mesh.geometry.hasAttribute('stoneRise') ? 'stone' : 'solid');
        if (mesh.userData.invalidateReflection) {
          const invalidate = mesh.userData.invalidateReflection;
          reflections.add(invalidate);
          material.addEventListener('dispose', () => reflections.delete(invalidate));
          Object.assign(material.uniforms, shelterUniforms, { uSurfaceRain: rain, uSurfaceTime: clock });
          continue;
        }
        if (
          kind === 'sheltered' ||
          !(material.isMeshStandardMaterial || material.isMeshLambertMaterial || kind === 'foliage')
        )
          continue;
        const pool = kind === 'pool';
        const previous = material.onBeforeCompile;
        const program = material.customProgramCacheKey();
        // Three shares programs by the shader hook's source. Distinguish the
        // original material shader and the two genuinely different weather paths.
        material.customProgramCacheKey = () => program + '|outdoors:' + kind;
        material.onBeforeCompile = function (shader, renderer) {
          previous.call(this, shader, renderer);
          Object.assign(shader.uniforms, uniforms);
          shader.vertexShader = shader.vertexShader
            .replace('#include <common>', '#include <common>\n' + vertexDeclarations)
            .replace('#include <project_vertex>', vertexPlacement + '\n#include <project_vertex>');
          if (kind === 'stone')
            shader.vertexShader =
              'attribute float stoneRise; varying float vStoneRise;\n' +
              shader.vertexShader.replace(
                '#include <begin_vertex>',
                '#include <begin_vertex>\n vStoneRise = stoneRise;'
              );
          const header = `
            varying vec4 vExposedSurface;
            uniform float uSurfaceRain, uSurfaceSnow, uSurfaceTime;
            ${shelterGLSL}
            ${pool ? rainRingsGLSL : snowNoiseGLSL}
            ${kind === 'foliage' ? '#define ATLAS_SPRAY' : ''}
            ${kind === 'stone' ? '#define ATLAS_BOULDER\nvarying float vStoneRise;' : ''}
          `;
          shader.fragmentShader = shader.fragmentShader
            .replace('#include <common>', '#include <common>\n' + header)
            .replace(
              '#include <alphahash_fragment>',
              '#include <alphahash_fragment>\n' + (pool ? poolLighting : surfaceLighting)
            );
          if (pool) {
            shader.fragmentShader = shader.fragmentShader.replace(
              '#include <clearcoat_normal_fragment_begin>',
              `
              normal = normalize(normal + mat3(viewMatrix) * vec3(rings.x, 0., rings.y) * .095);
              #include <clearcoat_normal_fragment_begin>
            `
            );
          } else {
            shader.fragmentShader = shader.fragmentShader
              .replace(
                '#include <roughnessmap_fragment>',
                `
                #include <roughnessmap_fragment>
                roughnessFactor = mix(roughnessFactor, max(.18, roughnessFactor * .44), wetness);
                roughnessFactor = mix(roughnessFactor, .98, settledSnow);
              `
              )
              .replace(
                '#include <clearcoat_normal_fragment_begin>',
                `
                normal = normalize(mix(normal, nonPerturbedNormal, .58 * settledSnow));
                #include <clearcoat_normal_fragment_begin>
              `
              );
          }
        };
        material.needsUpdate = true;
      }
    });
    for (const invalidate of reflections) invalidate();
  }

  function setClimate(next) {
    if (season === next.season && weather === next.weather) return;
    season = next.season;
    weather = next.weather;
    rain.value = weather === 'rain' ? 1 : 0;
    snow.value = weather === 'snow' ? 1 : 0;
    for (const invalidate of reflections) invalidate();
  }
  return {
    install,
    setClimate,
    update(seconds) {
      clock.value = seconds;
    },
  };
}
