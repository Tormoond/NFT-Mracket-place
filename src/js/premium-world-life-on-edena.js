import { gsap } from 'gsap';
import { MathUtils } from 'three';

/*
 * Едена, де рано чи пізно літає все: кожна куля гойдається по-своєму, нові
 * зринають з-за хмар і пропливають повз глядача, а вітер несе насіння.
 */
export const images = {
  sky: new URL('../img/premium/life-on-edena-sky.webp', import.meta.url).href,
  wing: new URL('../img/premium/life-on-edena-wing.webp', import.meta.url).href,
  clouds: new URL('../img/premium/life-on-edena-clouds.webp', import.meta.url)
    .href,
  flyers: new URL('../img/premium/life-on-edena-flyers.webp', import.meta.url)
    .href,
  ground: new URL('../img/premium/life-on-edena-ground.webp', import.meta.url)
    .href,
  boy: new URL('../img/premium/life-on-edena-boy.webp', import.meta.url).href,
};

export const detail = 2; // пікселів картинки на один піксель картини

const FLYERS_AREA = [44, 212, 651, 503];
const CLOUDS_Z = -190;

/** Усе, що висить у небі: де на картині, на якій глибині й як гойдається. */
const FLYERS = [
  { box: [44, 428, 100, 505], z: -120, sway: [6, 15], pace: 0.62 },
  { box: [102, 438, 134, 464], z: -170, sway: [12, 9], pace: 0.8 },
  { box: [360, 390, 410, 433], z: -90, sway: [11, 19], pace: 0.55 },
  { box: [413, 434, 456, 487], z: -110, sway: [8, 13], pace: 0.7 },
  { box: [527, 307, 549, 331], z: -200, sway: [16, 24], pace: 0.45 },
  { box: [445, 246, 460, 258], z: -240, sway: [24, 14], pace: 0.38 },
  { box: [173, 374, 189, 389], z: -220, sway: [14, 18], pace: 0.5 },
  { box: [272, 346, 289, 357], z: -230, sway: [18, 10], pace: 0.6 },
  { box: [570, 426, 651, 503], z: -180, sway: [4, 8], pace: 0.42 },
];
const PLANE = { box: [166, 212, 212, 240], speed: 20 };
const SHIP = { box: [221, 357, 268, 377], speed: -14 };

const wind = 'uniform float uWind;';

const skyFragment = {
  body: /* glsl */ `
    color = layer(point);
    color.rgb *= twinkle(point, color);
    // Світло повільно перетікає небом, як акварель
    float wash = billow(point / vec2(900.0, 520.0), uTime * 0.012) - 0.5;
    color.rgb *= 1.0 + wash * 0.2 * uWake;
    color.a = 1.0;
  `,
};

const wingVertex = {
  head: wind,
  body: /* glsl */ `
    float low = pow(clamp(photo.y / 280.0, 0.0, 1.0), 2.0) * uWake;
    point.x += low * sin(uTime * 0.9) * 11.0 * (1.0 + uWind);
    point.x += low * sin(uTime * 2.3 - photo.y * 0.02) * 3.0;
  `,
};

const wingFragment = {
  body: /* glsl */ `
    color = layer(point);
    float sheen = (point.y + point.x * 0.5 - mix(20.0, 760.0, fract(uTime * 0.11))) / 34.0;
    color.rgb *= 1.0 + exp(-sheen * sheen) * 0.55 * uWake;
    color.rgb = min(color.rgb, vec3(color.a));
  `,
};

const cloudsFragment = {
  head: wind,
  body: /* glsl */ `
    // Крони-хмари клубочаться, а земля під ними стоїть
    float loose = smoothstep(536.0, 500.0, point.y) * uWake;
    vec2 swell = vec2(billow(point / 210.0, uTime * 0.022), billow(point / 210.0 + 0.43, uTime * 0.022)) - 0.5;
    color = layer(point + swell * vec2(17.0, 13.0) * loose * (1.0 + uWind * 0.9));
    float light = billow(point / 300.0 + 0.7, uTime * 0.02);
    color.rgb *= 1.0 + (light - 0.55) * 0.35 * loose;
  `,
};

const groundFragment = {
  body: /* glsl */ `
    point = extend(point, 0.0001);
    color = layer(point);
    // Тіні хмар пливуть рівниною
    float shade = smoothstep(0.42, 0.72, billow(vec2(point.x / 520.0 - uTime * 0.012, point.y / 120.0), 0.0));
    color.rgb *= 1.0 - shade * 0.3 * uWake;
    color.rgb *= 1.0 - 0.45 * smoothstep(588.0, 660.0, point.y);
  `,
};

const boyVertex = {
  head: wind,
  body: /* glsl */ `
    float cloak = smoothstep(498.0, 556.0, photo.y) * smoothstep(566.0, 552.0, photo.y);
    float hair = smoothstep(462.0, 440.0, photo.y);
    float side = (photo.x - 329.0) / 30.0;
    point.x += cloak * (sin(uTime * 3.1 - photo.y * 0.1) * 1.8 + uWind * (6.0 + sin(uTime * 9.0) * 2.0)) * abs(side) * uWake;
    point.x += hair * (sin(uTime * 2.6 + photo.x * 0.2) * 0.8 + uWind * 3.0) * uWake;
  `,
};

/*
 * Нові кулі — ті самі, що на картині: беремо їх із текстури шару. Вони
 * стартують за хмарами й підіймаються просто на глядача.
 */
const balloonVertex = {
  head: /* glsl */ `
    uniform float uRise;
    uniform float uWind;
    varying vec4 vBox;
  `,
  body: /* glsl */ `
    float kind = floor(seed.w * 4.0);
    vBox = kind < 0.5 ? vec4(50.0, 428.0, 96.0, 505.0)
      : kind < 1.5 ? vec4(360.0, 390.0, 409.0, 432.0)
      : kind < 2.5 ? vec4(413.0, 434.0, 455.0, 487.0)
      : vec4(528.0, 307.0, 548.0, 331.0);

    float age = uRise * mix(0.8, 1.15, seed.z) - seed.x;
    float life = fract(age);
    float start = mix(50.0, 610.0, fract(seed.x * 5.0 + seed.y * 0.3));
    float finish = start + (start - 330.0) * 0.55 + (seed.z - 0.5) * 120.0;
    vec3 from = toScene(vec2(start, 552.0), -240.0);
    vec3 to = toScene(vec2(finish, -130.0), 250.0);
    vec3 center = mix(from, to, vec3(life, life, life * life));
    center.x += sin(uTime * 0.7 + seed.y * 30.0) * 12.0 + uWind * 14.0 * life;

    vec2 size = (vBox.zw - vBox.xy) * 0.5 * mix(1.0, 1.5, seed.y);
    sprite(center, size * uWake, sin(uTime * 0.9 + seed.z * 20.0) * 0.09 - uWind * 0.12);
    vAlpha = step(0.0, age) * smoothstep(1.0, 0.95, life) * uWake;
  `,
};

const balloonFragment = {
  head: 'varying vec4 vBox;',
  body: /* glsl */ `
    vec2 place = mix(vBox.xy, vBox.zw, vec2(vShape.x, -vShape.y) * 0.5 + 0.5);
    color = sharp(uMap, (place - vec2(44.0, 212.0)) / vec2(607.0, 291.0));
  `,
};

/** Насіння-парашутики: пливуть угору праворуч і вилітають за рамку. */
const fluffVertex = {
  head: /* glsl */ `
    uniform float uFlow;
    uniform float uWind;
  `,
  body: /* glsl */ `
    float life = fract(uFlow * mix(0.6, 1.2, seed.z) + seed.x);
    vec2 place = vec2(mix(-110.0, 790.0, life), mix(610.0, 330.0, seed.w) - life * mix(60.0, 330.0, seed.z));
    place.x += sin(uTime * 0.6 + seed.y * 40.0) * 20.0;
    place.y += sin(uTime * 0.9 + seed.w * 40.0) * 15.0;
    sprite(toScene(place, mix(-90.0, 310.0, seed.y)), vec2(mix(6.0, 11.0, seed.w)), sin(uTime * 0.8 + seed.x * 30.0) * 0.55 - 0.25);
    vAlpha = smoothstep(0.0, 0.08, life) * smoothstep(1.0, 0.9, life) * uWake * 0.95;
  `,
};

const fluffFragment = {
  body: /* glsl */ `
    // Віяло пушинок угорі, стеблинка й насінина внизу
    vec2 place = vShape - vec2(0.0, -0.12);
    float radius = length(place);
    float angle = atan(place.x, place.y);
    float spoke = smoothstep(0.35, 1.0, cos(angle * 9.0)) * smoothstep(1.35, 1.1, abs(angle));
    float fan = spoke * smoothstep(1.0, 0.86, radius) * mix(0.55, 1.0, radius);
    float dome = smoothstep(1.4, 1.1, abs(angle)) * smoothstep(1.0, 0.8, radius) * 0.24;
    float stalk = smoothstep(0.13, 0.03, abs(place.x)) * step(place.y, 0.05) * step(-0.66, place.y);
    float grainy = smoothstep(1.0, 0.6, length((place - vec2(0.0, -0.7)) / vec2(0.13, 0.2)));
    float body = clamp(max(fan, stalk * 0.85) + dome, 0.0, 1.0);
    color = vec4(1.0, 0.98, 0.86, 1.0) * body * (1.0 - grainy) + vec4(0.45, 0.25, 0.14, 1.0) * grainy;
  `,
};

const getMiddle = ([left, top, right, bottom]) => [
  (left + right) / 2,
  (top + bottom) / 2,
];

export const createWorld = stage => {
  const { addLayer, addParticles, addSwing, move, uniforms } = stage;
  const own = {
    uWind: { value: 0 },
    uRise: { value: 0 },
    uFlow: { value: 0 },
  };
  const state = { wind: 0, loop: 0, bob: 0 };
  let route = 0; // шлях літака й корабля

  addLayer({
    image: 'sky',
    area: [0, 0, 660, 590],
    bounds: [-150, -120, 810, 710],
    z: -480,
    fragment: skyFragment,
  });

  const addFlyer = (box, z) =>
    addLayer({ image: 'flyers', area: FLYERS_AREA, bounds: box, z });
  const flyers = FLYERS.map(({ box, z }) => addFlyer(box, z));
  const plane = addFlyer(PLANE.box, -160);
  const ship = addFlyer(SHIP.box, -150);

  const balloons = {
    count: 9,
    image: 'flyers',
    uniforms: own,
    vertex: balloonVertex,
    fragment: balloonFragment,
    divide: CLOUDS_Z,
  };
  addParticles({ ...balloons, side: -1 });
  const wing = addLayer({
    image: 'wing',
    area: [238, 0, 355, 280],
    bounds: [238, -24, 355, 280],
    z: -70,
    center: [285, -40],
    columns: 2,
    rows: 20,
    uniforms: own,
    vertex: wingVertex,
    fragment: wingFragment,
  });
  addLayer({
    image: 'clouds',
    area: [0, 429, 660, 566],
    bounds: [-150, 429, 810, 566],
    z: CLOUDS_Z,
    uniforms: own,
    fragment: cloudsFragment,
  });
  addLayer({
    image: 'ground',
    area: [0, 524, 660, 590],
    bounds: [-150, 524, 810, 700],
    z: y => MathUtils.lerp(-120, 90, MathUtils.smoothstep(y, 528, 615)),
    fragment: groundFragment,
  });
  addParticles({ ...balloons, side: 1 });
  const boy = addLayer({
    image: 'boy',
    area: [295, 438, 363, 590],
    bounds: [295, 438, 363, 612],
    z: 70,
    center: [329, 590],
    columns: 6,
    rows: 24,
    uniforms: own,
    vertex: boyVertex,
  });
  addParticles({
    count: 40,
    uniforms: own,
    vertex: fluffVertex,
    fragment: fluffFragment,
  });

  addSwing(state, 'bob', 3.8);

  /** Летить уздовж рядка: за одним краєм рамки зник — з іншого з'явився. */
  const cruise = (mesh, { box, speed }, lift) => {
    const [x] = getMiddle(box);
    const place = MathUtils.euclideanModulo(x + route * speed + 80, 820) - 80;
    move(mesh, place - x, lift);
  };

  return {
    approach: { x: 78, y: 36 },

    update(delta, wake) {
      const time = uniforms.uTime.value;
      own.uWind.value = state.wind;
      own.uRise.value += delta * wake * (0.055 + state.wind * 0.2);
      own.uFlow.value += delta * wake * (0.045 + state.wind * 0.17);
      route += delta * wake * (1 + state.wind * 3);

      flyers.forEach((mesh, index) => {
        const { sway, pace } = FLYERS[index];
        const phase = time * pace;
        move(
          mesh,
          (Math.sin(phase * 0.8 + index) - Math.sin(index)) * sway[0] +
            state.wind * 10,
          (Math.sin(phase + index * 2) - Math.sin(index * 2)) * sway[1] -
            state.wind * 16
        );
        mesh.rotation.z = Math.sin(phase * 1.4) * 0.07 - state.wind * 0.1;
      });

      const turn = state.loop * Math.PI * 2;
      cruise(plane, PLANE, Math.sin(time * 0.7) * 7);
      plane.position.x += Math.sin(turn) * 58;
      plane.position.y += (1 - Math.cos(turn)) * 58;
      plane.rotation.z = turn + Math.cos(time * 0.7) * 0.06 * wake;
      cruise(ship, SHIP, Math.sin(time * 0.5) * 5);

      wing.rotation.z = Math.sin(time * 0.9) * 0.018 * (1 + state.wind);
      boy.scale.y = 1 + state.bob * 0.006 * wake;
    },

    /** Порив вітру: кулі зринають зграєю, літак крутить мертву петлю. */
    act: () =>
      gsap
        .timeline()
        .to(state, { wind: 1, duration: 1.2, ease: 'power2.out' }, 0)
        .fromTo(
          state,
          { loop: 0 },
          { loop: 1, duration: 2.6, ease: 'power1.inOut' },
          0.7
        )
        .to(state, { wind: 0, duration: 3.4, ease: 'power2.inOut' }, 2.6),
  };
};
