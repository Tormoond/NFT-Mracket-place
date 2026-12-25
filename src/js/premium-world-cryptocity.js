import { gsap } from 'gsap';
import {
  DoubleSide,
  MathUtils,
  OctahedronGeometry,
  Vector2,
  Vector3,
} from 'three';
import { createLayerFragment, createLayerVertex } from './premium-shaders';
import { toScene } from './premium-stage';

/*
 * Місто живе енергією: вона тече неоновими стрічками, блакитна вежа тримає
 * над собою голограму, а повз глядача пролітають авто.
 */
export const images = {
  sky: new URL('../img/premium/cryptocity-sky.webp', import.meta.url).href,
  city: new URL('../img/premium/cryptocity-city.webp', import.meta.url).href,
  flow: new URL('../img/premium/cryptocity-mask-flow.webp', import.meta.url)
    .href,
};

export const detail = 2; // пікселів картинки на один піксель картини

const CRYSTAL = { x: 347, y: 256, z: -110, width: 47, height: 74 };

const skyFragment = {
  head: /* glsl */ `
    uniform sampler2D uFlow;
    uniform float uSurge;
    uniform float uPulse;
  `,
  body: /* glsl */ `
    // Карта течії: напрям стрічки, близькість до неї та шлях від її початку
    vec4 flow = texture2D(uFlow, point / vec2(660.0, 590.0));
    vec2 way = (flow.xy - 0.5) * 2.0;
    float near = smoothstep(0.12, 0.75, length(way));
    float path = flow.b * 900.0;

    // Два зсуви по черзі підміняють один одного, тож течія не має стрибків
    float speed = uTime * 0.42;
    float first = fract(speed);
    float second = fract(speed + 0.5);
    vec2 shift = way * 30.0 * near * uWake;
    color = mix(
      layer(point - shift * (first - 0.5)),
      layer(point - shift * (second - 0.5)),
      abs(first * 2.0 - 1.0)
    );

    // Уздовж стрічок біжать згустки світла: м'який перед і довгий хвіст
    float wave = fract(path / 300.0 - uTime * 0.42);
    float clot = pow(wave, 4.0) * smoothstep(1.0, 0.78, wave);
    float behind = uPulse - path;
    float surge = smoothstep(-26.0, 10.0, behind) * exp(-max(behind, 0.0) / 95.0) * uSurge;
    color.rgb *= 1.0 + near * (uWake * 1.5 * clot + 0.75 * surge);
    color.rgb += near * surge * vec3(0.3, 0.12, 0.2);
    color.rgb *= mix(twinkle(point, color), 1.0, smoothstep(0.02, 0.15, length(way)));
    color.rgb += grain();
    color.a = 1.0;
  `,
};

const cityFragment = {
  head: /* glsl */ `
    uniform float uGlitch;
    uniform float uSurge;
  `,
  body: /* glsl */ `
    // Блакитна вежа — голограма: рядки збиваються, кольори роз'їжджаються
    float tower = smoothstep(300.0, 316.0, point.x) * smoothstep(392.0, 378.0, point.x)
      * smoothstep(352.0, 366.0, point.y) * smoothstep(520.0, 470.0, point.y);
    float tick = floor(uTime * 16.0);
    float row = floor(point.y / 7.0);
    float slip = step(0.62, hash(vec2(row, tick))) * (hash(vec2(tick, row)) - 0.5);
    vec2 torn = point + vec2(slip * 34.0 * uGlitch * tower, 0.0);
    color = layer(torn);
    float split = 3.5 * uGlitch * tower;
    color.r = mix(color.r, layer(torn + vec2(split, 0.0)).r, step(0.01, split));

    float scan = sin(point.y * 1.6 - uTime * 9.0) * 0.12;
    float band = pow(fract(point.y / 150.0 - uTime * 0.35), 9.0);
    float power = 0.1 * sin(uTime * 3.1) + 0.55 * uSurge;
    color.rgb *= 1.0 + tower * uWake * (scan + band * 0.9 + power);
    color.rgb *= mix(twinkle(point, color), 1.0, tower);
    color.rgb = min(color.rgb, vec3(color.a));
  `,
};

/** Промінь із вежі, на якому тримається голограма. */
const beamFragment = {
  head: /* glsl */ `
    uniform float uPower;
    uniform float uGlitch;
  `,
  body: /* glsl */ `
    float rise = clamp((371.0 - point.y) / 120.0, 0.0, 1.0);
    float width = mix(20.0, 46.0, rise);
    float side = abs(point.x - 347.0);
    float ray = smoothstep(width, width * 0.35, side) * (1.0 - rise);
    float scan = 0.7 + 0.3 * sin(point.y * 1.9 + uTime * 12.0);
    float flicker = 1.0 - 0.6 * uGlitch * step(0.5, hash(vec2(floor(uTime * 24.0), 3.0)));
    color.rgb = vec3(0.12, 0.62, 0.95) * ray * scan * flicker * uPower * 0.55;
  `,
};

/** Грані голограми: ледь помітне скло в рядках розгортки. */
const crystalVertex = {
  head: /* glsl */ `
    varying float vHeight;
    uniform float uGlitch;
  `,
  body: /* glsl */ `
    vHeight = position.y * 0.5 + 0.5;
    float tick = floor(uTime * 18.0);
    point.x += (hash(vec2(floor(position.y * 5.0), tick)) - 0.5) * uGlitch * 0.9;
  `,
};

const crystalFragment = {
  head: /* glsl */ `
    varying float vHeight;
    uniform float uPower;
  `,
  body: /* glsl */ `
    float scan = 0.75 + 0.25 * sin(vHeight * 130.0 - uTime * 9.0);
    float band = pow(fract(vHeight * 0.8 - uTime * 0.45), 8.0);
    vec3 tone = mix(vec3(1.0, 0.24, 0.52), vec3(0.24, 0.88, 1.0), vHeight);
    float side = gl_FrontFacing ? 1.0 : 0.45;
    color.rgb = tone * (0.15 + band * 0.3) * scan * side * uPower;
  `,
};

/** Її ребра: дванадцять неонових ліній. */
const edgeVertex = {
  head: /* glsl */ `
    uniform vec3 uRest;
    uniform vec2 uSize;
    uniform float uTurn;
    uniform float uGlitch;
    uniform float uPower;
    varying float vHeight;

    vec3 corner(float index, float height) {
      float angle = uTurn + index * PI / 2.0;
      float width = 1.0 - abs(height);
      float tick = floor(uTime * 18.0);
      float slip = (hash(vec2(height * 5.0 + index, tick)) - 0.5) * uGlitch * 0.5;
      return uRest + vec3((cos(angle) * width + slip) * uSize.x, height * uSize.y, sin(angle) * width * uSize.x);
    }
  `,
  body: /* glsl */ `
    float index = floor(seed.x * 12.0);
    float kind = floor(index / 4.0); // верхні, нижні й ребра пояса
    vec3 from = corner(index, 0.0);
    vec3 to = kind > 1.5 ? corner(index + 1.0, 0.0) : corner(index, kind > 0.5 ? -1.0 : 1.0);
    streak(from, to, 5.0);
    float height = kind > 1.5 ? 0.0 : (kind > 0.5 ? -1.0 : 1.0);
    vHeight = mix(0.0, height, vShape.x * 0.5 + 0.5) * 0.5 + 0.5;
    // Дальні ребра тьмяніші
    float depth = (from.z + to.z) * 0.5 - uRest.z;
    vAlpha = mix(0.4, 1.0, smoothstep(-0.4, 0.4, depth / uSize.x)) * uPower;
  `,
};

const edgeFragment = {
  head: 'varying float vHeight;',
  body: /* glsl */ `
    float core = exp(-vShape.y * vShape.y * 26.0);
    float halo = exp(-abs(vShape.y) * 3.4) * smoothstep(1.0, 0.7, abs(vShape.y));
    vec3 tone = mix(vec3(1.0, 0.2, 0.5), vec3(0.16, 0.84, 1.0), smoothstep(0.2, 0.75, vHeight));
    color.rgb = (tone * halo * 0.65 + mix(tone, vec3(1.0), 0.4) * core * 0.75) * smoothstep(1.0, 0.94, abs(vShape.x));
  `,
};

/** Кільце сяйва, що розходиться від голограми; ближня половина — за рамку. */
const ringFragment = {
  head: 'uniform float uRing;',
  body: /* glsl */ `
    vec2 offset = (point - vec2(347.0, 262.0)) / vec2(1.0, 0.3);
    float gap = length(offset) - uRing * 640.0;
    float ring = exp(-gap * gap / 160.0) + 0.35 * exp(-abs(gap + 26.0) / 34.0) * step(gap, 0.0);
    color.rgb = mix(vec3(0.1, 0.7, 1.0), vec3(1.0, 0.2, 0.5), uRing) * ring * (1.0 - uRing);
    mask = mix(mask, openMask(), smoothstep(262.0, 300.0, point.y));
  `,
};

const carVertex = {
  head: /* glsl */ `
    uniform float uFlow;

    vec3 way(float time) {
      float side = seed.z < 0.5 ? -1.0 : 1.0;
      if (seed.y < 0.42) {
        // З центру міста просто на глядача й за рамку
        vec3 from = toScene(vec2(352.0 + side * 36.0, 470.0 - seed.w * 60.0), -380.0);
        vec3 to = vec3(side * (230.0 + 150.0 * seed.w), 150.0 - 210.0 * seed.w, 340.0);
        vec3 point = mix(from, to, time * time * 0.6 + time * 0.4);
        point.y += sin(time * PI) * 46.0;
        return point;
      }
      // Повітряні траси впоперек міста
      float x = mix(-150.0, 810.0, side > 0.0 ? time : 1.0 - time);
      float y = mix(285.0, 505.0, seed.w) + sin(time * 5.0 + seed.w * 20.0) * 9.0;
      return toScene(vec2(x, y), mix(-370.0, -170.0, seed.w));
    }
  `,
  body: /* glsl */ `
    float life = fract(uFlow * mix(0.6, 1.25, seed.w) + seed.x);
    streak(way(life - 0.06), way(life), mix(2.6, 4.2, seed.z));
    vAlpha = smoothstep(0.05, 0.16, life) * smoothstep(1.0, 0.9, life) * uWake;
  `,
};

const carFragment = {
  body: /* glsl */ `
    float along = vShape.x * 0.5 + 0.5;
    float across = exp(-vShape.y * vShape.y * 4.0);
    float trail = pow(along, 2.4) * smoothstep(1.0, 0.9, along);
    float head = exp(-pow((along - 0.9) * 16.0, 2.0));
    vec3 tone = vSeed.z < 0.5 ? vec3(1.0, 0.24, 0.5) : vec3(0.24, 0.86, 1.0);
    color.rgb = (tone * trail + vec3(1.0, 0.95, 0.9) * head) * across;
    color.a = max(color.r, max(color.g, color.b)) * 0.6;
  `,
};

export const createWorld = stage => {
  const { addLayer, addMesh, addParticles, addSwing, uniforms, textures } =
    stage;
  const own = {
    uFlow: { value: 0 },
    uSurge: { value: 0 },
    uPulse: { value: -200 },
    uGlitch: { value: 0 },
    uPower: { value: 0 },
    uRing: { value: 1 },
    uRest: { value: new Vector3() },
    uSize: { value: new Vector2() },
    uTurn: { value: 0 },
  };
  const state = { surge: 0, glitch: 0, spin: 0, size: 1, pace: 1, float: 0 };

  addLayer({
    image: 'sky',
    area: [0, 0, 660, 590],
    bounds: [-140, -120, 800, 710],
    z: -400,
    uniforms: { ...own, uFlow: { value: textures.flow } },
    fragment: skyFragment,
  });
  const cars = {
    count: 26,
    uniforms: own,
    vertex: carVertex,
    fragment: carFragment,
  };
  addParticles({ ...cars, side: -1, divide: -160 });
  addLayer({
    image: 'city',
    area: [0, 170, 660, 590],
    bounds: [-140, 170, 800, 690],
    z: y => MathUtils.lerp(-150, 40, MathUtils.smoothstep(y, 430, 600)),
    uniforms: own,
    fragment: cityFragment,
  });
  addLayer({
    area: [290, 236, 404, 372],
    z: -112,
    uniforms: own,
    fragment: beamFragment,
  });

  const crystal = addMesh(
    new OctahedronGeometry(1),
    createLayerVertex(crystalVertex),
    createLayerFragment(crystalFragment),
    own
  );
  crystal.material.side = DoubleSide;
  addParticles({
    count: 12,
    uniforms: own,
    vertex: edgeVertex,
    fragment: edgeFragment,
  });
  const rest = toScene(CRYSTAL.x, CRYSTAL.y, CRYSTAL.z);

  addLayer({
    area: [-240, 20, 934, 520],
    z: -60,
    uniforms: own,
    fragment: ringFragment,
  });
  addParticles({ ...cars, side: 1, divide: -160 });

  addSwing(state, 'float', 4.2);

  return {
    approach: { x: -86, y: 30 },

    update(delta, wake) {
      own.uFlow.value += delta * wake * 0.11 * state.pace;
      own.uSurge.value = state.surge;
      own.uGlitch.value = state.glitch;
      own.uPower.value = wake * (1 + state.surge * 0.7);

      const size = state.size * (0.4 + wake * 0.6);
      own.uTurn.value = -(uniforms.uTime.value * 0.55 + state.spin);
      own.uSize.value
        .set(CRYSTAL.width, CRYSTAL.height * wake)
        .multiplyScalar(size);
      own.uRest.value.copy(rest);
      own.uRest.value.y += state.float * 7;
      crystal.position.copy(own.uRest.value);
      crystal.rotation.y = -own.uTurn.value;
      crystal.scale.set(
        own.uSize.value.x,
        own.uSize.value.y,
        own.uSize.value.x
      );
    },

    /** Угода: спалах іде стрічками, голограма розкручується, місто вторить. */
    act: () =>
      gsap
        .timeline()
        .to(state, { glitch: 1, duration: 0.08 }, 0)
        .to(state, { glitch: 0.15, duration: 0.1 }, 0.22)
        .to(state, { glitch: 0.8, duration: 0.06 }, 0.42)
        .to(state, { glitch: 0, duration: 0.5, ease: 'power2.out' }, 0.5)
        .to(
          state,
          { spin: `+=${Math.PI * 3}`, duration: 2.8, ease: 'power3.inOut' },
          0.1
        )
        .to(state, { size: 1.32, duration: 0.7, ease: 'power2.out' }, 0.5)
        .to(state, { size: 1, duration: 1.6, ease: 'elastic.out(1, 0.5)' }, 1.3)
        .fromTo(
          own.uPulse,
          { value: -200 },
          { value: 1150, duration: 2.1, ease: 'power1.in' },
          0.3
        )
        .to(state, { surge: 1, duration: 0.5, ease: 'power2.out' }, 0.3)
        .to(state, { surge: 0, duration: 1.4, ease: 'power2.inOut' }, 1.5)
        .fromTo(
          own.uRing,
          { value: 0 },
          { value: 1, duration: 1.8, ease: 'power2.out' },
          0.95
        )
        .to(state, { pace: 6, duration: 0.6, ease: 'power2.in' }, 0.4)
        .to(state, { pace: 1, duration: 2.2, ease: 'power2.out' }, 1.4),
  };
};
