import * as THREE from 'three';
import { pausedMotion } from './climate.js';
import { createShelterMap, shelterGLSL } from './shelter.js';
import { createWeatherSurfaces } from './surfaces.js';

const daylight = {
  spring: { zenith: '#81afcf', horizon: '#dfe6db', sun: '#fff0db', ground: '#989c80' },
  summer: { zenith: '#76a8c8', horizon: '#e7e9d7', sun: '#fff3df', ground: '#a7a89a' },
  autumn: { zenith: '#83adc6', horizon: '#f3e4cf', sun: '#ffe2b9', ground: '#a09279' },
  winter: { zenith: '#8aabc1', horizon: '#e0e7e9', sun: '#f3eddb', ground: '#9fa8b2' },
};
const conditions = {
  clear: { cover: 0.15, fog: 1, direct: 2.1, ambient: 1.65 },
  overcast: { cover: 0.8, fog: 1.3, direct: 0.72, ambient: 1.77, zenith: '#8a9aa3', horizon: '#d4d8d5' },
  mist: { cover: 0.94, fog: 4.4, direct: 0.48, ambient: 1.69, zenith: '#bfc8c9', horizon: '#d4dad5' },
  rain: { cover: 0.98, fog: 2.2, direct: 0.36, ambient: 1.28, zenith: '#626f7e', horizon: '#a8b5b8' },
  snow: { cover: 0.89, fog: 2.5, direct: 0.58, ambient: 1.72, zenith: '#97a6b6', horizon: '#dbe2e8' },
};

function makeSky() {
  const uniforms = {
    zenith: { value: new THREE.Color() },
    horizon: { value: new THREE.Color() },
    cover: { value: 0 },
  };
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(1, 32, 16),
    new THREE.ShaderMaterial({
      uniforms,
      side: THREE.BackSide,
      depthWrite: false,
      vertexShader: `varying vec3 direction;
      void main() {
        direction=position;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
      fragmentShader: `
      varying vec3 direction;
      uniform vec3 zenith, horizon;
      uniform float cover;
      float hash(vec2 p) {
        vec3 q = fract(p.xyx * .1031);
        q += dot(q, q.yzx + 33.33);
        return fract((q.x + q.y) * q.z);
      }
      float noise(vec2 p) {
        vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
                   mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);
      }
      void main() {
        vec3 d=normalize(direction);
        float height=max(0.,d.y);
        vec2 p=d.xz/max(.17,height+.16);
        float n=.57*noise(p*1.5)+.29*noise(p*3.05+2.7)+.14*noise(p*7.3-1.6);
        vec3 base=mix(horizon,zenith,smoothstep(-.06,.83,d.y));
        float cloud=smoothstep(.80-.42*cover,.96-.29*cover,n);
        vec3 illuminated=mix(horizon*1.13, mix(zenith*.89,horizon,n),cover);
        base=mix(base,illuminated,cloud*smoothstep(-.02,.23,d.y));
        base*=1.+.18*cover*(n-.45)*smoothstep(.04,.48,height);
        gl_FragColor=vec4(base,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    })
  );
  sky.name = 'Weather sky';
  sky.renderOrder = -4;
  sky.frustumCulled = false;
  sky.onBeforeRender = (_renderer, _scene, camera) => {
    sky.position.setFromMatrixPosition(camera.matrixWorld);
    sky.scale.setScalar(camera.far * 0.82);
    sky.updateMatrixWorld();
  };
  return { sky, uniforms };
}

function makePrecipitation(shelterUniforms) {
  const uniforms = {
    ...shelterUniforms,
    elapsed: { value: 0 },
    isSnow: { value: 0 },
    screenHeight: { value: 1 },
  };
  // Each instance receives one repeatable position in a periodic world-space volume.
  // Eye motion exposes new drops along the outer edge without dragging the field
  // past the buildings. Both eyes therefore see the same drops in immersive VR.
  const count = 3600;
  let sequence = 328007;
  const seed = Float32Array.from({ length: count * 4 }, () => {
    sequence = (Math.imul(sequence, 1664525) + 1013904223) >>> 0;
    return sequence / 4294967296;
  });
  const geo = new THREE.InstancedBufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  geo.setIndex([0, 1, 2, 0, 2, 3]);
  geo.setAttribute('particleSeed', new THREE.InstancedBufferAttribute(seed, 4));
  geo.instanceCount = count;
  const material = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: `
      ${shelterGLSL}
      attribute vec4 particleSeed;
      uniform float elapsed, isSnow, screenHeight;
      varying vec2 local;
      varying float alpha;
      void main() {
        vec3 volume=vec3(34.,19.,34.);
        float r=particleSeed.w, t=elapsed, phase=6.2831853*particleSeed.x;
        vec3 velocity=mix(vec3(1.35,-10.8,-.63)*(.70+.70*r),
                          vec3(.39,-.79,-.20)*(.64+.78*r),isSnow);
        vec3 absolute=particleSeed.xyz*volume+velocity*t;
        absolute.xz+=isSnow*vec2(.44*sin(.99*t+phase)+.12*sin(1.6*t+6.*r),
                                 .35*cos(.76*t+5.7*particleSeed.y));
        vec3 relative=mod(absolute-cameraPosition+.5*volume,volume)-.5*volume;
        vec3 world=cameraPosition+relative;
        float roof=roofHeightAt(world.xz);
        alpha=smoothstep(.35,1.15,length(relative))*(1.-smoothstep(12.,16.8,length(relative.xz)))
             *(1.-smoothstep(7.4,9.4,abs(relative.y)))
             *smoothstep(max(-.4,roof)+.035,max(-.4,roof)+mix(.25,.12,isSnow),world.y);
        local=position.xy;
        if(alpha<=.0001) {gl_Position=vec4(2.,2.,2.,1.);return;}
        vec4 mv=viewMatrix*vec4(world,1.);
        // Model dimensions are metres; a subpixel streak widens to one display
        // pixel at a distance while its opacity falls.
        float pixel=max(.0001,-2.*mv.z/(projectionMatrix[1][1]*screenHeight));
        float radius=mix(.0028+.0018*r,.010+.020*r*r,isSnow);
        vec3 viewVelocity=mat3(viewMatrix)*velocity;
        vec2 projected=viewVelocity.xy-viewVelocity.z*mv.xy/min(-.05,mv.z);
        vec2 along=projected/max(length(projected),.00001);
        vec2 across=vec2(along.y,-along.x);
        float width=max(radius,pixel*(.49+.13*isSnow));
        float halfTrail=max(width,length(projected)*(.008+.008*r));
        vec2 streak=across*position.x*width+along*position.y*halfTrail;
        mv.xy+=mix(streak,position.xy*width,isSnow);
        alpha*=mix(.48,.88,isSnow)*(.63+.37*sqrt(radius/width));
        gl_Position=projectionMatrix*mv;
      }`,
    fragmentShader: `
      uniform float isSnow;
      varying vec2 local;
      varying float alpha;
      void main() {
        float ink=mix((1.-smoothstep(.13,1.,abs(local.x)))*(.9-.48*abs(local.y)),
                      1.-smoothstep(.42,1.,length(local)),isSnow);
        if(ink*alpha < .008) discard;
        vec3 drop=mix(vec3(.64,.76,.80),vec3(1.38,1.47,1.55),isSnow);
        gl_FragColor=vec4(drop,ink*alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const field = new THREE.Mesh(geo, material),
    bufferSize = new THREE.Vector2();
  field.name = 'Rain and snow';
  field.frustumCulled = false;
  field.renderOrder = 3;
  field.visible = false;
  field.onBeforeRender = (renderer, _scene, cam) => {
    uniforms.screenHeight.value = cam.viewport?.w || renderer.getDrawingBufferSize(bufferSize).y;
  };
  return { field, uniforms };
}

export function createWeather({ scene, camera, sun, hemisphere, fogDensity }) {
  const shelter = createShelterMap(),
    surfaces = createWeatherSurfaces(shelter.uniforms, shelterGLSL);
  const sky = makeSky(),
    precipitation = makePrecipitation(shelter.uniforms);
  // Layer 0 holds the landscape reflected in the pond. Three reserves layers
  // 1 and 2 for the left and right XR eyes; the desktop camera also sees layer 1.
  precipitation.field.layers.set(1);
  precipitation.field.layers.enable(2);
  camera.layers.enable(1);
  scene.add(sky.sky, precipitation.field);
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let climate,
    density,
    seconds = 0;
  function configure(next, groups, replacements) {
    shelter.update(groups);
    for (const group of replacements) surfaces.install(group);
    const season = daylight[next.season],
      weather = conditions[next.weather];
    sky.uniforms.zenith.value.set(weather.zenith ?? season.zenith);
    sky.uniforms.horizon.value.set(weather.horizon ?? season.horizon);
    sky.uniforms.cover.value = weather.cover;
    scene.background.copy(sky.uniforms.horizon.value);
    scene.fog.color.copy(sky.uniforms.horizon.value);
    density = (next.weather === 'clear' ? fogDensity : Math.max(0.01, fogDensity)) * weather.fog;
    hemisphere.color.set(next.weather === 'rain' ? '#c7d9e8' : '#ecf1f4');
    hemisphere.groundColor.set(season.ground);
    hemisphere.intensity = weather.ambient;
    sun.color.set(season.sun).lerp(sky.uniforms.horizon.value, weather.cover * 0.42);
    sun.intensity = weather.direct;
    precipitation.field.visible = next.weather === 'rain' || next.weather === 'snow';
    precipitation.uniforms.isSnow.value = next.weather === 'snow' ? 1 : 0;
    surfaces.setClimate(next);
    climate = next;
  }
  function update(dt, camera) {
    // Keep the entire grounds legible when the desktop camera is high overhead.
    scene.fog.density = density / Math.max(1, Math.abs(camera.matrixWorld.elements[13]) / 32);
    const playing =
      precipitation.field.visible && !document.hidden && !pausedMotion(climate.motion, reducedMotion.matches);
    if (playing) seconds += Math.min(0.08, Math.max(0, dt));
    precipitation.uniforms.elapsed.value = seconds;
    if (playing) surfaces.update(seconds);
    return playing;
  }
  return { configure, update };
}
