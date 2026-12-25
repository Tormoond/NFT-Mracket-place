import { gsap } from 'gsap';
import { MathUtils } from 'three';

/*
 * Кільце — вікно в інший вимір: видиме крізь нього живе на власній глибині.
 * Коли портал відчиняється, назовні б'ють промені заходу й сиплються іскри.
 */
export const images = {
  sky: new URL('../img/premium/sunset-dimension-sky.webp', import.meta.url)
    .href,
  ground: new URL(
    '../img/premium/sunset-dimension-ground.webp',
    import.meta.url
  ).href,
  portal: new URL(
    '../img/premium/sunset-dimension-portal.webp',
    import.meta.url
  ).href,
  ship: new URL('../img/premium/sunset-dimension-ship.webp', import.meta.url)
    .href,
  man: new URL('../img/premium/sunset-dimension-man.webp', import.meta.url)
    .href,
};

export const detail = 2; // пікселів картинки на один піксель картини

const SHIP_Z = -30;
const SHIP = [336, 330];

const ring = /* glsl */ `
  const vec2 RING = vec2(336.8, 245.2); // центр кільця
  const float SIZE = 114.5; // його радіус
  uniform float uOpen; // 0 — портал спить, 1 — відчинений
`;

const skyFragment = {
  head: ring,
  body: /* glsl */ `
    color = layer(point);
    color.rgb *= twinkle(point, color);
    float haze = billow(point / vec2(700.0, 380.0), uTime * 0.01) - 0.42;
    float low = smoothstep(300.0, 470.0, point.y);
    color.rgb += vec3(1.0, 0.45, 0.14) * max(haze, 0.0) * low * (0.7 + uOpen) * uWake;
    color.rgb += grain();
    color.a = 1.0;
  `,
};

const groundFragment = {
  head: /* glsl */ `
    ${ring}
    uniform float uDawn;
  `,
  body: /* glsl */ `
    point = extend(point, 0.00033);
    color = layer(point);
    float land = point.y - 465.0 - 0.00033 * pow(point.x - 330.0, 2.0);
    color.rgb *= mix(1.0, twinkle(point, color), smoothstep(10.0, 22.0, land));

    // Світло спалахує посередині обрію й розбігається в обидва боки
    float limb = smoothstep(30.0, 4.0, land);
    float gap = abs(point.x - 330.0) - uDawn * 460.0;
    float run = exp(-gap * gap / 5200.0) * sin(uDawn * PI);
    float breath = 0.5 + 0.5 * sin(uTime * 0.8 - abs(point.x - 330.0) * 0.008);
    color.rgb *= 1.0 + limb * (run * 1.6 + 0.16 * breath * uWake);
    color.rgb += vec3(1.0, 0.5, 0.18) * run * smoothstep(120.0, 0.0, land) * color.a * 0.5;
    color.rgb *= 1.0 - 0.7 * smoothstep(586.0, 640.0, point.y);
  `,
};

/** Те, що видно крізь кільце: зсувається за поглядом, як краєвид за вікном. */
const portalFragment = {
  head: ring,
  body: /* glsl */ `
    vec2 offset = point - RING;
    float radius = length(offset) / SIZE;
    float inner = max(1.0 - radius, 0.0);
    float turn = uOpen * 2.4 * pow(inner, 1.4) + 0.05 * sin(uTime * 0.5) * uWake;
    float zoom = 1.0 - 0.28 * uOpen * inner - 0.03 * sin(uTime * 0.37) * uWake;
    color = layer(RING + spin(turn) * offset * zoom + uView * vec2(34.0, 20.0) * (1.0 - radius * 0.5));

    // Захід тамтого світу закручується у вир
    float angle = atan(offset.y, offset.x) / 6.28318;
    float arm = billow(vec2(angle * 2.0 + radius * 0.7 - uTime * 0.16, radius * 0.6 - uTime * 0.22), 0.0);
    vec3 warm = mix(vec3(1.0, 0.36, 0.1), vec3(1.0, 0.86, 0.55), arm);
    color.rgb += warm * pow(arm, 2.2) * uOpen * (0.35 + inner * 1.5);
    color.rgb += vec3(1.0, 0.92, 0.75) * pow(inner, 3.0) * uOpen * 0.8;
    color.a = 1.0;
    color *= smoothstep(1.0, 0.985, radius);
  `,
};

/** Вогні, що біжать кільцем. */
const ringFragment = {
  head: ring,
  body: /* glsl */ `
    vec2 offset = point - RING;
    float gap = abs(length(offset) - SIZE);
    float line = exp(-gap * gap / 7.0) + 0.4 * exp(-gap / 10.0);
    float angle = atan(offset.y, offset.x);
    float lap = pow(0.5 + 0.5 * cos(angle - uTime * 1.5), 14.0) + pow(0.5 + 0.5 * cos(angle - uTime * 1.5 + PI), 14.0);
    float wide = 0.6 + 0.4 * sin(angle * 9.0 + uTime * 5.0);
    vec3 tone = mix(vec3(0.25, 1.0, 0.86), vec3(1.0, 0.72, 0.36), uOpen * 0.85);
    // Низ кільця ховається за палубою
    float top = smoothstep(346.0, 318.0, point.y);
    color.rgb = tone * line * top * (lap * 0.8 + uOpen * wide * 1.1) * uWake;
  `,
};

const shipFragment = {
  head: ring,
  body: /* glsl */ `
    color = layer(point);
    // Відчинений портал кладе тепле світло на палубу
    float deck = glow((point - vec2(336.0, 352.0)) * vec2(0.5, 1.0), 46.0);
    color.rgb += vec3(1.0, 0.5, 0.18) * deck * uOpen * color.a * 0.55;
    float lamp = glow(point - vec2(228.0, 387.0), 30.0) * (0.5 + 0.5 * sin(uTime * 1.7));
    color.rgb += vec3(1.0, 0.55, 0.2) * lamp * color.a * 0.35 * uWake;
  `,
};

const manFragment = {
  head: ring,
  body: /* glsl */ `
    float depth = blur(point, 3.6).a;
    color = layer(point + uView * vec2(5.0, 3.0) * depth);
    // Постать проти світла: сяє лише обрис
    float body = blur(point, 3.0).a;
    float edge = color.a * (1.0 - smoothstep(0.5, 0.98, body));
    color.rgb += mix(vec3(0.3, 0.9, 0.85), vec3(1.0, 0.66, 0.3), uOpen) * edge * (0.12 * uWake + uOpen * 0.75);
    color.rgb = min(color.rgb, vec3(color.a));
  `,
};

/** Промені з порталу проходять крізь рамку назовні. */
const raysFragment = {
  head: ring,
  body: /* glsl */ `
    vec2 offset = point - RING;
    float distance = length(offset);
    float angle = atan(offset.y, offset.x) / 6.28318;
    float wide = billow(vec2(angle * 3.0, uTime * 0.02), 0.0);
    float thin = textureLod(uNoise, vec2(angle * 9.0 + 0.3, uTime * 0.03), 0.0).b;
    float ray = smoothstep(0.42, 0.95, wide * 0.7 + thin * 0.42);
    float fall = smoothstep(96.0, 124.0, distance) * exp(-(distance - 110.0) / 170.0);
    color.rgb = mix(vec3(1.0, 0.78, 0.46), vec3(1.0, 0.4, 0.12), smoothstep(110.0, 420.0, distance)) * ray * fall * uOpen * 0.95;
    mask = openMask();
  `,
};

/** Іскри зриваються з кільця по дотичній, летять на глядача й падають. */
const sparkVertex = {
  head: /* glsl */ `
    uniform float uOpen;
    uniform float uFlow;

    vec3 way(float time) {
      float angle = seed.x * 6.28318 + floor(uFlow * mix(0.7, 1.3, seed.w) + seed.y) * 2.4;
      vec2 out2 = vec2(cos(angle), sin(angle));
      vec2 along = vec2(out2.y, -out2.x);
      vec3 start = toScene(vec2(336.8, 245.2), ${SHIP_Z.toFixed(1)});
      vec2 flight = out2 * (119.0 + (40.0 + 190.0 * seed.z) * time) + along * (60.0 + 200.0 * seed.w) * time;
      flight.y -= 190.0 * time * time;
      return start + vec3(flight, 360.0 * seed.z * time);
    }
  `,
  body: /* glsl */ `
    float life = fract(uFlow * mix(0.7, 1.3, seed.w) + seed.y);
    streak(way(max(life - 0.035, 0.0)), way(life), mix(1.5, 3.2, seed.z));
    float isShown = step(fract(seed.w * 7.3), 0.22 + 0.9 * uOpen);
    vAlpha = isShown * smoothstep(0.0, 0.05, life) * pow(1.0 - life, 0.8) * uWake;
  `,
};

const sparkFragment = {
  body: /* glsl */ `
    float along = vShape.x * 0.5 + 0.5;
    float body = exp(-vShape.y * vShape.y * 3.4) * smoothstep(0.0, 0.8, along) * smoothstep(1.0, 0.9, along);
    vec3 tone = mix(vec3(1.0, 0.34, 0.08), vec3(1.0, 0.9, 0.62), smoothstep(0.35, 1.0, vAlpha));
    color = vec4(tone, 0.55) * body;
  `,
};

export const createWorld = stage => {
  const { addLayer, addParticles, addSwing, move } = stage;
  const own = {
    uOpen: { value: 0 },
    uDawn: { value: 0 },
    uFlow: { value: 0 },
  };
  const state = { open: 0, float: 0, roll: 0, breath: 0 };
  const wide = [-150, -120, 810, 710];

  addLayer({
    image: 'sky',
    area: [0, 0, 660, 590],
    bounds: wide,
    z: -470,
    uniforms: own,
    fragment: skyFragment,
  });
  addLayer({
    image: 'ground',
    area: [0, 458, 660, 590],
    bounds: [-150, 458, 810, 700],
    z: y => MathUtils.lerp(-170, 70, MathUtils.smoothstep(y, 462, 610)),
    uniforms: own,
    fragment: groundFragment,
  });

  const ship = addLayer({
    image: 'portal',
    area: [192, 100, 482, 390],
    bounds: [220, 128, 454, 362],
    z: SHIP_Z,
    center: SHIP,
    uniforms: own,
    fragment: portalFragment,
  });
  const attached = { z: SHIP_Z, center: SHIP, parent: ship, uniforms: own };
  addLayer({
    ...attached,
    image: 'ship',
    area: [133, 105, 519, 477],
    fragment: shipFragment,
  });
  addLayer({
    ...attached,
    area: [186, 95, 488, 350],
    fragment: ringFragment,
  });
  const man = addLayer({
    image: 'man',
    area: [275, 204, 385, 351],
    z: SHIP_Z + 14,
    center: [330, 349],
    parent: ship,
    uniforms: own,
    fragment: manFragment,
  });
  addLayer({
    area: [-130, -110, 804, 700],
    z: 30,
    uniforms: own,
    fragment: raysFragment,
  });
  addParticles({
    count: 110,
    uniforms: own,
    vertex: sparkVertex,
    fragment: sparkFragment,
  });

  addSwing(state, 'float', 4.4);
  addSwing(state, 'roll', 6.3);
  addSwing(state, 'breath', 3.4);

  return {
    approach: { x: 70, y: 40 },

    update(delta, wake) {
      own.uOpen.value = state.open * wake;
      own.uFlow.value += delta * wake * (0.26 + state.open * 0.42);
      move(
        ship,
        state.roll * 3 * wake,
        (state.float * 7 - state.open * 9) * wake
      );
      ship.rotation.z = state.roll * 0.012 * wake;
      man.scale.y = 1 + state.breath * 0.008 * wake;
    },

    /** Портал відчиняється, і захід іншого світу світить назовні. */
    act: () =>
      gsap
        .timeline()
        .to(state, { open: 0.3, duration: 0.5, ease: 'power2.out' }, 0)
        .to(state, { open: 0.12, duration: 0.25 }, 0.5)
        .to(state, { open: 1, duration: 1.2, ease: 'power3.inOut' }, 0.75)
        .fromTo(
          own.uDawn,
          { value: 0 },
          { value: 1, duration: 2.6, ease: 'power1.inOut' },
          1.1
        )
        .to(state, { open: 0.82, duration: 1.4, ease: 'sine.inOut' }, 2)
        .to(state, { open: 0, duration: 2, ease: 'power2.inOut' }, 3.4),
  };
};
