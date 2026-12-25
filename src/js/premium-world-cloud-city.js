import { gsap } from 'gsap';
import { CatmullRomCurve3, MathUtils } from 'three';
import { toScene } from './premium-stage';

/*
 * Місто над грозою. Море хмар клубочиться й переливається через рамку, у його
 * глибині спалахують блискавиці, а пором кружляє довкола веж.
 */
export const images = {
  sky: new URL('../img/premium/cloud-city-sky.webp', import.meta.url).href,
  far: new URL('../img/premium/cloud-city-far.webp', import.meta.url).href,
  main: new URL('../img/premium/cloud-city-main.webp', import.meta.url).href,
  left: new URL('../img/premium/cloud-city-left.webp', import.meta.url).href,
  clouds: new URL('../img/premium/cloud-city-clouds.webp', import.meta.url)
    .href,
  pod: new URL('../img/premium/cloud-city-pod.webp', import.meta.url).href,
};

export const detail = 2; // пікселів картинки на один піксель картини

const MAIN_Z = -190;
const CLOUDS_AREA = [0, 355, 660, 590];
const POD_Z = -40;

/** Коло порома: точка картини й глибина. Перша — його місце на фото. */
const ROUTE = [
  [275.5, 432, POD_Z],
  [330, 470, 90],
  [470, 505, 250],
  [640, 400, 230],
  [610, 290, -60],
  [500, 262, -290],
  [345, 300, -330],
  [215, 330, -270],
  [180, 385, -150],
].map(([x, y, z]) => toScene(x, y, z));

const flowing = /* glsl */ `
  // Вище за uArea.y картини немає, є лише її віддзеркалення
  vec4 piece(vec2 point) {
    return layer(point) * smoothstep(0.0, 2.0, point.y - uArea.y + step(uArea.y, 0.0) * 999.0);
  }

  // Хмари течуть без кінця: поки один зсув росте, другий непомітно починається
  vec4 drift(vec2 point, vec2 way, float pace) {
    float phase = fract(uTime * pace);
    vec4 first = piece(point - way * (phase - 0.5));
    vec4 second = piece(point - way * (fract(phase + 0.5) - 0.5));
    return mix(first, second, abs(phase * 2.0 - 1.0));
  }
`;

const skyFragment = {
  head: /* glsl */ `
    ${flowing}
    uniform float uFlash;
  `,
  body: /* glsl */ `
    float high = smoothstep(330.0, 60.0, point.y);
    float curl = billow(point / 520.0, uTime * 0.008) - 0.5;
    color = drift(point, vec2(74.0 * high + 12.0, 30.0 * curl) * uWake, 0.05);
    // Сонце то визирає з-за хмар, то ховається
    float sun = glow((point - vec2(120.0, 188.0)) * vec2(0.42, 1.0), 62.0);
    color.rgb += vec3(1.0, 0.62, 0.4) * sun * (0.1 + 0.22 * sin(uTime * 0.5)) * uWake;
    // Удар освітлює хмари над вежею
    float lit = glow((point - vec2(329.0, 70.0)) * vec2(0.55, 1.0), 150.0);
    color.rgb += vec3(0.36, 0.58, 0.85) * lit * uFlash * (0.2 + color.b) * (1.1 - color.r);
    color.rgb += grain();
    color.a = 1.0;
  `,
};

const cityHead = /* glsl */ `
  uniform float uFlash;
  uniform float uDim;
  uniform float uCharge;

  // Неонові вікна: кожне мерехтить по-своєму, перед ударом місто пригасає
  vec3 neon(vec2 point, vec4 color) {
    float red = smoothstep(0.05, 0.3, color.r - color.b);
    float window = hash(floor(point / vec2(4.0, 6.0)));
    float beat = 1.0 + 0.45 * sin(uTime * (0.5 + 3.2 * window) + window * 40.0);
    return color.rgb * mix(1.0, beat * (1.0 - 0.85 * uDim), red * uWake);
  }
`;

const farFragment = {
  head: cityHead,
  body: /* glsl */ `
    color = layer(point);
    color.rgb = neon(point, color) * (1.0 - 0.25 * uDim);
    float mast = glow(point - vec2(619.0, 96.0), 9.0) * pow(0.5 + 0.5 * sin(uTime * 2.3), 6.0);
    color.rgb += vec3(1.0, 0.2, 0.25) * mast * uWake;
  `,
};

const mainFragment = {
  head: cityHead,
  body: /* glsl */ `
    color = layer(point);
    float red = smoothstep(0.03, 0.25, color.r - color.b);
    color.rgb = neon(point, color) * (1.0 - 0.3 * uDim);
    // Розряд стікає від антени донизу, і слідом спалахують усі лінії неону
    float front = point.y - mix(80.0, 470.0, uCharge);
    float lead = exp(-front * front / 700.0);
    float trail = smoothstep(20.0, -10.0, front) * (1.0 - uCharge);
    float isActive = step(0.001, uCharge) * step(uCharge, 0.999);
    vec3 fire = vec3(0.4, 0.8, 1.0) * lead * (0.3 + red * 0.5) + vec3(1.0, 0.36, 0.2) * trail * red * 0.75;
    color.rgb += fire * color.a * isActive;
    float screen = glow(point - vec2(412.0, 380.0), 15.0);
    color.rgb += vec3(0.05, 0.8, 0.9) * screen * (0.3 + 0.3 * sin(uTime * 1.7)) * color.a * uWake;
    color.rgb = min(color.rgb, vec3(color.a));
  `,
};

/** Імла між вежами; що ближче пасмо, то швидше воно пливе. */
const hazeFragment = {
  head: /* glsl */ `
    uniform float uPace;
    uniform float uFlash;
  `,
  body: /* glsl */ `
    vec2 place = vec2(point.x / 560.0 - uTime * uPace, point.y / 230.0);
    float body = smoothstep(0.42, 0.95, billow(place, uTime * 0.01));
    body *= smoothstep(300.0, 372.0, point.y) * smoothstep(470.0, 420.0, point.y);
    color = vec4(mix(vec3(0.72, 0.5, 0.6), vec3(0.72, 0.8, 0.95), uFlash * 0.7), 1.0) * body * 0.6 * uWake;
  `,
};

/** Розряд б'є з-поза рамки просто в антену головної вежі. */
const boltFragment = {
  head: /* glsl */ `
    uniform float uBolt;

    // Злами блискавиці: що ближче до антени, то менше її хитає
    vec2 joint(float index, float random) {
      float along = index / 16.0;
      float part = index / 4.0;
      float wide = mix(hash(vec2(floor(part), random)), hash(vec2(floor(part) + 1.0, random)), fract(part));
      float shift = (wide - 0.5) * 110.0 + (hash(vec2(index, random + 3.0)) - 0.5) * 26.0;
      return vec2(329.0 + shift * (1.0 - along * along), mix(-96.0, 102.0, along));
    }

    vec2 twig(vec2 root, float index, float way, float random) {
      float shift = (hash(vec2(index, random + way)) - 0.5) * 14.0 * step(0.5, index);
      return root + vec2(way * index * 10.0 + shift, index * 12.0);
    }

    float segment(vec2 point, vec2 from, vec2 to) {
      vec2 way = to - from;
      vec2 offset = point - from;
      return length(offset - way * clamp(dot(offset, way) / dot(way, way), 0.0, 1.0));
    }
  `,
  body: /* glsl */ `
    if (uBolt > 0.0 && uBolt < 1.0) {
      float stroke = floor(uBolt * 2.0);
      float age = fract(uBolt * 2.0);
      float random = stroke * 17.0 + 5.0;
      float grown = step((point.y + 96.0) / 198.0, age * 14.0); // росте згори за мить

      float gap = 999.0;
      for (float i = 0.0; i < 16.0; i++) {
        gap = min(gap, segment(point, joint(i, random), joint(i + 1.0, random)));
      }
      for (float i = 0.0; i < 6.0; i++) {
        float thin = 1.8 + i * 0.7;
        vec2 left = joint(4.0, random);
        vec2 right = joint(8.0, random);
        gap = min(gap, thin * segment(point, twig(left, i, -1.0, random), twig(left, i + 1.0, -1.0, random)));
        gap = min(gap, thin * segment(point, twig(right, i, 1.0, random), twig(right, i + 1.0, 1.0, random)));
      }
      color.rgb = vec3(0.9, 0.98, 1.0) * smoothstep(2.3, 0.6, gap) + vec3(0.2, 0.6, 1.0) * exp(-gap / 11.0) * 0.6;

      vec2 tip = point - vec2(329.0, 104.0);
      color.rgb += vec3(0.5, 0.85, 1.0) * (glow(tip, 14.0) + 0.4 * glow(tip, 46.0)) * step(0.07, age);
      color.rgb *= grown * exp(-age * 3.2) * (1.0 - stroke * 0.25);
    }
    mask = openMask();
  `,
};

/** Вогники машин: дві траси за вежами, одна — повз глядача. */
const carVertex = {
  head: /* glsl */ `
    uniform float uTraffic;

    vec3 way(float life) {
      float lane = floor(seed.w * 3.0);
      vec2 shift = (vec2(seed.z, fract(seed.z * 7.0)) - 0.5) * 16.0;
      if (lane < 1.0) return mix(toScene(vec2(-60.0, 292.0) + shift, -330.0), toScene(vec2(720.0, 205.0) + shift, -230.0), life);
      if (lane < 2.0) return mix(toScene(vec2(720.0, 262.0) + shift, -290.0), toScene(vec2(-60.0, 236.0) + shift, -90.0), life);
      vec3 place = mix(toScene(vec2(560.0, 330.0) + shift, -300.0), toScene(vec2(-130.0, 330.0) + shift, 230.0), life);
      place.y += sin(life * PI) * 46.0;
      return place;
    }
  `,
  body: /* glsl */ `
    float life = fract(uTraffic * mix(0.8, 1.2, seed.y) + seed.x);
    streak(way(max(life - 0.011, 0.0)), way(life), mix(1.1, 1.8, seed.y));
    vAlpha = smoothstep(0.0, 0.06, life) * smoothstep(1.0, 0.93, life) * uWake;
  `,
};

const carFragment = {
  body: /* glsl */ `
    float along = vShape.x * 0.5 + 0.5;
    float body = exp(-vShape.y * vShape.y * 3.0) * pow(along, 2.0) * smoothstep(1.0, 0.9, along);
    vec3 tone = fract(vSeed.w * 3.0) < 0.5 ? vec3(1.0, 0.72, 0.8) : vec3(0.35, 0.92, 1.0);
    color = vec4(tone, 0.5) * body;
  `,
};

const cloudsFragment = {
  head: /* glsl */ `
    ${flowing}
    uniform float uSurge;
    uniform float uFlash;

    // Блискавиця в глибині хмар: що кілька секунд у новому місці
    float storm(vec2 point) {
      float light = 0.0;
      for (int i = 0; i < 3; i++) {
        float beat = uTime * 0.21 + float(i) / 3.0 + 0.4;
        vec2 key = vec2(floor(beat), float(i));
        float age = fract(beat) * 4.7;
        float power = exp(-age * 5.0) + 0.7 * exp(-abs(age - 0.36) * 11.0);
        vec2 place = vec2(mix(70.0, 620.0, hash(key)), mix(430.0, 560.0, hash(key + 7.0)));
        light += glow((point - place) * vec2(0.75, 1.0), mix(55.0, 105.0, hash(key + 3.0))) * power;
      }
      return light;
    }
  `,
  body: /* glsl */ `
    float deep = smoothstep(372.0, 520.0, point.y);
    vec2 curl = vec2(billow(point / 260.0, uTime * 0.012), billow(point / 260.0 + 0.43, uTime * 0.012)) - 0.5;
    vec2 way = curl * vec2(96.0, 62.0) + vec2(-22.0, -13.0);
    way *= mix(0.5, 1.0, deep) * (1.0 + uSurge * 0.9) * uWake;
    color = drift(point + vec2(0.0, uSurge * 10.0), way, 0.075);

    float fold = billow(point / vec2(300.0, 210.0) + 0.7, uTime * 0.018);
    color.rgb *= 1.0 + (fold - 0.5) * 0.5 * uWake;
    vec3 inner = mix(vec3(0.36, 0.5, 1.0), vec3(0.85, 0.5, 1.0), fold) * storm(point) * (0.2 + fold);
    color.rgb += inner * color.a * uWake * 0.85;
    color.rgb += vec3(0.24, 0.4, 0.62) * uFlash * color.a * smoothstep(520.0, 380.0, point.y) * (0.2 + color.r);

    // Маяк під хмарами: промінь обертається, як на морі
    vec2 lamp = (point - vec2(485.0, 495.0)) * vec2(1.0, 2.3);
    float turn = atan(lamp.y, lamp.x) - uTime * 1.1;
    float ray = pow(0.5 + 0.5 * cos(turn), 70.0) * smoothstep(8.0, 34.0, length(lamp));
    float reach = exp(-length(lamp) / 105.0);
    float facing = pow(0.5 + 0.5 * sin(uTime * 1.1), 14.0);
    vec3 beam = vec3(0.08, 0.86, 0.95) * (ray * reach * (0.35 + fold) + glow(lamp, 44.0) * (0.12 + 0.75 * facing));
    color.rgb += beam * color.a * uWake;
    color.rgb = min(color.rgb, vec3(color.a));
    color.rgb *= 1.0 - 0.75 * smoothstep(588.0, 660.0, point.y);
  `,
};

/** Ліхтар порома й світлий слід за ним. */
const lampFragment = {
  body: /* glsl */ `
    float pulse = 0.75 + 0.25 * sin(uTime * 3.0);
    vec2 lamp = point - vec2(279.0, 436.0);
    float flare = exp(-abs(lamp.y) * 0.7) * exp(-abs(lamp.x) * 0.05);
    float jet = glow((point - vec2(276.0, 460.0)) * vec2(1.0, 0.8), 15.0);
    color.rgb = vec3(0.1, 0.9, 1.0) * (glow(lamp, 4.0) + 0.26 * glow(lamp, 16.0) + flare * 0.3) * pulse;
    color.rgb += vec3(0.25, 0.7, 1.0) * jet * 0.34;
    color.rgb *= uWake;
    mask = openMask();
  `,
};

/** Хмари перед рамкою: беруть колір із картини й перевалюють через край. */
const puffVertex = {
  head: /* glsl */ `
    uniform sampler2D uMap;
    uniform float uFlow;
    uniform float uSurge;
    varying vec3 vTone;
  `,
  body: /* glsl */ `
    float life = fract(uFlow * mix(0.6, 1.1, seed.w) + seed.z);
    vec2 place = vec2(mix(-70.0, 730.0, seed.x), mix(528.0, 612.0, seed.y));
    // Біля бічних країв хмари вищі, тож рамка наче потопає в них
    float side = smoothstep(210.0, 360.0, abs(place.x - 330.0));
    place.y -= side * mix(20.0, 100.0, seed.w) + life * 30.0 + uSurge * mix(16.0, 54.0, seed.w);
    place.x += (life - 0.5) * mix(50.0, 130.0, seed.y) * sign(place.x - 330.0);

    float size = mix(42.0, 86.0, seed.w) * mix(0.75, 1.15, life) * (1.0 + uSurge * 0.25);
    vec2 inside = vec2(clamp(place.x, 12.0, 648.0), clamp(place.y, 440.0, 572.0));
    float tone = 4.0 + log2(float(textureSize(uMap, 0).x) / 660.0);
    vTone = textureLod(uMap, vec2(inside.x / 660.0, (inside.y - 355.0) / 235.0), tone).rgb;
    sprite(toScene(place, mix(-30.0, 210.0, seed.y)), vec2(size, size * 0.62), (seed.w - 0.5) * 0.7);
    vAlpha = smoothstep(0.0, 0.25, life) * smoothstep(1.0, 0.65, life) * 0.8 * uWake;
  `,
};

const puffFragment = {
  head: /* glsl */ `
    varying vec3 vTone;
    uniform float uFlash;
  `,
  body: /* glsl */ `
    float body = puff(vShape, vSeed.w);
    float top = smoothstep(-0.7, 0.8, vShape.y + (billow(vShape * 0.2 + vSeed.z, 0.0) - 0.5));
    vec3 tone = vTone * mix(0.75, 1.5, top) + vec3(0.1, 0.05, 0.08) * top;
    tone += vec3(0.14, 0.22, 0.34) * uFlash * top;
    color = vec4(min(tone, 1.0), 1.0) * body;
  `,
};

export const createWorld = stage => {
  const { addLayer, addParticles, uniforms } = stage;
  const own = {
    uFlash: { value: 0 },
    uDim: { value: 0 },
    uCharge: { value: 0 },
    uBolt: { value: 0 },
    uSurge: { value: 0 },
    uTraffic: { value: 0 },
    uFlow: { value: 0 },
  };
  const state = { flash: 0, dim: 0, surge: 0, rush: 0 };
  const route = new CatmullRomCurve3(ROUTE, true);
  let ride = 0; // яку частину кола пором уже пролетів

  addLayer({
    image: 'sky',
    area: [0, 0, 660, 590],
    bounds: [-150, -120, 810, 710],
    z: -480,
    uniforms: own,
    fragment: skyFragment,
  });
  addLayer({
    image: 'far',
    area: [153, 88, 644, 409],
    z: -340,
    uniforms: own,
    fragment: farFragment,
  });
  const haze = {
    area: [-150, 290, 810, 480],
    fragment: hazeFragment,
  };
  addLayer({
    ...haze,
    z: -270,
    uniforms: { ...own, uPace: { value: 0.011 } },
  });

  const cars = {
    count: 26,
    uniforms: own,
    vertex: carVertex,
    fragment: carFragment,
    divide: MAIN_Z,
  };
  addParticles({ ...cars, side: -1 });
  const main = addLayer({
    image: 'main',
    area: [276, 96, 455, 421],
    z: MAIN_Z,
    uniforms: own,
    fragment: mainFragment,
  });
  addLayer({
    area: [150, -100, 510, 190],
    z: MAIN_Z,
    uniforms: own,
    fragment: boltFragment,
  });
  addLayer({
    ...haze,
    z: -150,
    uniforms: { ...own, uPace: { value: 0.02 } },
  });
  const clouds = addLayer({
    image: 'clouds',
    area: CLOUDS_AREA,
    bounds: [-150, 325, 810, 700],
    z: y => MathUtils.lerp(-160, 110, MathUtils.smoothstep(y, 360, 610)),
    uniforms: own,
    fragment: cloudsFragment,
  });
  addLayer({
    image: 'left',
    area: [0, 177, 42, 501],
    bounds: [-26, 177, 42, 501],
    z: -70,
    uniforms: own,
    fragment: {
      head: cityHead,
      body: 'color = layer(point); color.rgb = neon(point, color) * (1.0 - 0.3 * uDim);',
    },
  });
  addParticles({ ...cars, side: 1 });
  const puffs = {
    count: 30,
    image: 'clouds',
    uniforms: own,
    vertex: puffVertex,
    fragment: puffFragment,
  };
  const farPuffs = addParticles({ ...puffs, side: -1 });
  const pod = addLayer({
    image: 'pod',
    area: [252, 406, 299, 458],
    z: POD_Z,
    fragment: {
      body: 'color = layer(point); mask = openMask();',
    },
  });
  const lamp = addLayer({
    area: [225, 386, 335, 500],
    z: POD_Z,
    center: [275.5, 432],
    parent: pod,
    fragment: lampFragment,
  });
  const nearPuffs = addParticles({
    ...puffs,
    geometry: farPuffs.geometry,
    side: 1,
  });
  const front = [pod.renderOrder, lamp.renderOrder];

  return {
    approach: { x: 70, y: -40 },

    update(delta, wake) {
      own.uFlash.value = state.flash;
      own.uDim.value = state.dim * wake;
      own.uSurge.value = state.surge * wake;
      own.uTraffic.value += delta * wake * (0.055 + state.rush * 0.1);
      own.uFlow.value += delta * wake * (0.05 + state.surge * 0.16);

      // Далеку половину кола пором летить за вежею, ближню — повз глядача
      ride = (ride + delta * wake * (0.022 + state.rush * 0.2)) % 1;
      route.getPoint(ride, pod.position);
      const ahead = route.getPoint((ride + 0.02) % 1);
      const time = uniforms.uTime.value;
      pod.rotation.z =
        MathUtils.clamp((pod.position.x - ahead.x) * 0.012, -0.3, 0.3) *
        wake *
        MathUtils.smoothstep(Math.abs(ride - 0.5), 0.5, 0.42);
      pod.position.y += Math.sin(time * 1.3) * 4 * wake;
      // Клубки хмар, дальші за пором, малюються під ним, ближчі — поверх
      [farPuffs, nearPuffs].forEach(({ material }) => {
        material.uniforms.uDivide.value = pod.position.z;
      });
      const isBehind = pod.position.z < MAIN_Z;
      [pod, lamp].forEach((mesh, index) => {
        mesh.renderOrder = isBehind
          ? main.renderOrder - 0.5 + index * 0.1
          : front[index];
      });
      clouds.position.y = clouds.userData.origin.y + state.surge * 9 * wake;
    },

    /** Місто пригасає, блискавка б'є в антену, хмари здіймаються. */
    act: () =>
      gsap
        .timeline()
        .to(state, { dim: 1, duration: 0.55, ease: 'power2.in' }, 0)
        .fromTo(
          own.uBolt,
          { value: 0 },
          { value: 1, duration: 1.1, ease: 'none' },
          0.7
        )
        .fromTo(
          state,
          { flash: 0 },
          { flash: 1, duration: 0.09, ease: 'none' },
          0.7
        )
        .to(state, { flash: 0, duration: 1.5, ease: 'power2.out' }, 0.82)
        .to(state, { dim: 0, duration: 0.9, ease: 'power2.out' }, 0.8)
        .fromTo(
          own.uCharge,
          { value: 0 },
          { value: 1, duration: 1.8, ease: 'power1.out' },
          0.75
        )
        .to(state, { surge: 1, duration: 1.1, ease: 'power2.out' }, 0.85)
        .to(state, { rush: 1, duration: 1, ease: 'power2.inOut' }, 1)
        .to(state, { surge: 0, duration: 3.4, ease: 'power2.inOut' }, 2)
        .to(state, { rush: 0, duration: 2.2, ease: 'power2.inOut' }, 3.6),
  };
};
