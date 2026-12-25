import { gsap } from 'gsap';
import { MathUtils } from 'three';

/*
 * Фортеця, що виринає лише в сутінках: пасма туману обтікають її з усіх боків,
 * птахи кружляють довкола шпиля, а світло піднімається вежею від вікна до
 * вікна й хвилею розходиться долиною.
 */
export const images = {
  sky: new URL('../img/premium/lilac-citadel-sky.webp', import.meta.url).href,
  moons: new URL('../img/premium/lilac-citadel-moons.webp', import.meta.url)
    .href,
  castle: new URL('../img/premium/lilac-citadel-castle.webp', import.meta.url)
    .href,
};

export const detail = 2; // пікселів картинки на один піксель картини

const CASTLE_Z = -130;
const SPIRE = [371, 186];

/*
 * Кожен місяць пливе сам, тож на картинці вони лежать окремо: at — де саме,
 * box — де місяць на картині. Верхні домальовано й над її краєм: рух його
 * відкриває.
 */
const MOONS_SIZE = [366, 124];
const MOONS = [
  { box: [242, -40, 366, 84], at: [0, 0], z: -400, sway: [7, 5], pace: 0.31 },
  { box: [482, -40, 614, 80], at: [126, 0], z: -430, sway: [8, 4], pace: 0.27 },
  { box: [587, 39, 649, 101], at: [260, 0], z: -380, sway: [9, 7], pace: 0.4 },
  {
    box: [242, 90, 282, 136],
    at: [260, 64],
    z: -360,
    sway: [10, 8],
    pace: 0.46,
  },
  {
    box: [472, 114, 514, 154],
    at: [324, 0],
    z: -340,
    sway: [13, 9],
    pace: 0.52,
  },
  { box: [62, -20, 94, 18], at: [324, 44], z: -440, sway: [6, 4], pace: 0.36 },
];

/** Де лежить уся картинка, коли місяць на своєму місці. */
const getMoonsArea = ({ box, at }) => {
  const [left, top] = [box[0] - at[0], box[1] - at[1]];
  return [left, top, left + MOONS_SIZE[0], top + MOONS_SIZE[1]];
};

const skyFragment = {
  head: /* glsl */ `
    uniform float uWave; // радіус світляної хвилі; 1 — відстань до фортеці
  `,
  body: /* glsl */ `
    float land = point.y - 316.0;
    float deep = smoothstep(0.0, 190.0, land);

    // Дерева стоять, лише крони тремтять; туман довкола тече
    float left = smoothstep(1.25, 0.7, length((point - vec2(28.0, 450.0)) / vec2(105.0, 92.0)));
    float right = smoothstep(1.25, 0.7, length((point - vec2(612.0, 490.0)) / vec2(112.0, 72.0)));
    float trees = max(left, right);
    point.x += trees * sin(uTime * 1.4 + point.y * 0.06 + point.x * 0.04) * 1.6 * uWake;

    float curl = billow(point / vec2(360.0, 150.0), uTime * 0.01) - 0.5;
    vec2 way = vec2(-90.0, 46.0 * curl) * deep * (1.0 - trees) * uWake;
    float phase = fract(uTime * 0.06);
    vec4 first = layer(point - way * (phase - 0.5));
    vec4 second = layer(point - way * (fract(phase + 0.5) - 0.5));
    color = mix(first, second, abs(phase * 2.0 - 1.0));

    // Кільце світла лягає на долину в перспективі й тікає до обрію
    float far = 244.0 / max(land, 3.0);
    float reach = length(vec2((point.x - 371.0) / 244.0 * far, far - 1.0));
    float ring = (reach - uWave) / (0.14 + uWave * 0.16);
    float crest = exp(-ring * ring) + 0.35 * exp(-max(-ring, 0.0) * 0.8) * step(ring, 0.0);
    crest *= step(0.001, uWave) * smoothstep(9.0, 3.0, uWave) * smoothstep(0.0, 14.0, land);
    float fold = billow(vec2(point.x / 300.0 - uTime * 0.02, point.y / 90.0), 0.0);
    color.rgb += vec3(1.0, 0.72, 0.98) * crest * (0.12 + 0.62 * fold) * (1.0 - trees * 0.6);
    color.rgb *= 1.0 + (fold - 0.5) * 0.24 * deep * uWake;
    color.rgb += grain();
    color.a = 1.0;
  `,
};

const moonFragment = {
  head: /* glsl */ `
    uniform float uBloom;
    uniform float uPhase; // у кожного місяця своя
  `,
  body: /* glsl */ `
    color = layer(point);
    // Серпи теплішають, коли до них доходить світло фортеці
    float crescent = smoothstep(0.62, 0.85, color.r);
    float warmth = 0.08 * sin(uTime * 0.8 + uPhase) + uBloom * 0.35;
    color.rgb += vec3(1.0, 0.72, 0.5) * crescent * color.a * warmth * uWake;
    color.rgb = min(color.rgb, vec3(color.a));
  `,
};

const castleFragment = {
  head: /* glsl */ `
    uniform float uClimb; // докуди піднялося світло: 0 — низ, 1 — шпиль
    uniform float uLit; // скільки вікон горить після цього

    // Вікно з рівним низом і аркою вгорі; size — половина ширини й висоти
    float window(vec2 gap, vec2 size) {
      float arch = length(vec2(gap.x, min(gap.y + size.y - size.x, 0.0))) - size.x;
      return smoothstep(0.9, -0.5, max(arch, gap.y - size.y));
    }
  `,
  body: /* glsl */ `
    color = layer(point);
    float front = mix(600.0, 176.0, uClimb);

    // Намальоване вікно не гасне ніколи
    vec2 lamp = (point - vec2(370.0, 449.0)) * vec2(1.0, 0.72);
    float alive = 0.7 + 0.3 * sin(uTime * 1.6) * sin(uTime * 0.7);
    color.rgb += vec3(0.86, 0.62, 1.0) * (glow(lamp, 12.0) * 0.5 + glow(lamp, 34.0) * 0.26) * alive * color.a * uWake;

    // Решта вікон спалахує одне за одним, щойно повз них пройде світло
    vec2 size = vec2(13.0, 25.0);
    vec2 cell = floor(point / size);
    vec2 middle = (cell + 0.5) * size;
    float random = hash(cell + 3.7);
    float inside = smoothstep(0.985, 1.0, blur(middle, 3.4).a);
    float isOwn = step(24.0, length((middle - vec2(370.0, 449.0)) * vec2(1.0, 0.8)));
    float late = smoothstep(front - 6.0, front + 26.0, middle.y + random * 30.0) * step(0.001, uClimb);
    float stay = smoothstep(random - 0.1, random + 0.1, uLit * 1.2);
    float rare = smoothstep(0.86, 0.9, random) * (0.5 + 0.5 * sin(uTime * 0.6 + random * 90.0));
    float light = max(late * stay, rare * 0.75) * inside * isOwn * step(0.4, random) * uWake;
    vec2 gap = point - middle - (vec2(random, hash(cell + 8.1)) - 0.5) * vec2(3.0, 5.0);
    float shape = window(gap, vec2(mix(1.5, 2.3, hash(cell + 5.9)), mix(3.2, 5.2, random)));
    vec3 tone = mix(vec3(0.86, 0.62, 1.0), vec3(1.0, 0.84, 0.9), hash(cell + 2.3)) * mix(0.5, 1.0, hash(cell + 6.1));
    color.rgb += (tone * shape * 0.8 + vec3(0.72, 0.4, 1.0) * glow(gap * vec2(1.0, 0.75), 7.0) * 0.26) * light * color.a;

    // Саме світло, що піднімається, вихоплює край стін
    float body = blur(point, 2.2).a;
    float rim = color.a * (1.0 - smoothstep(0.55, 1.0, body));
    float band = (point.y - front) / 34.0;
    float climb = exp(-band * band) * step(0.001, uClimb) * step(uClimb, 0.999);
    color.rgb += vec3(0.95, 0.7, 1.0) * climb * (0.16 + rim * 0.9) * color.a;

    // Підніжжя тоне в тумані
    float mist = smoothstep(500.0, 600.0, point.y + (billow(point / 220.0, uTime * 0.02) - 0.5) * 70.0);
    color.rgb = mix(color.rgb, vec3(0.6, 0.31, 0.93) * color.a, mist * 0.75 * uWake);
    color.rgb = min(color.rgb, vec3(color.a));
  `,
};

/** Пасмо туману: рваний верх, щільний низ, передні витікають за рамку. */
const mistFragment = {
  head: /* glsl */ `
    uniform float uTop;
    uniform float uPace;
    uniform float uOut;
    uniform float uWave;
  `,
  body: /* glsl */ `
    vec2 place = vec2(point.x / 620.0 + uTime * uPace, point.y / 300.0 + uTop);
    float swell = billow(place, uTime * 0.012);
    float curl = billow(place * 2.3 + swell * 0.4, uTime * 0.02);
    float rise = point.y - uTop - (swell - 0.5) * 150.0;
    float body = smoothstep(0.0, 110.0, rise) * smoothstep(0.24, 0.85, curl);
    vec3 tone = mix(vec3(0.6, 0.38, 0.96), vec3(0.93, 0.56, 0.95), curl * curl * 1.3);
    tone += vec3(0.4, 0.3, 0.2) * smoothstep(3.0, 0.4, uWave) * step(0.001, uWave) * curl;
    color = vec4(min(tone, 1.0), 1.0) * body * 0.72 * uWake;
    // Передні пасма переливаються через рамку й тануть
    float spill = 1.0 - smoothstep(0.0, 1.0, outside() * 1.5 + (curl - 0.5) * -1.3);
    mask = mix(mask, max(mask, spill * openMask()), uOut);
  `,
};

/** Птахи кружляють довкола шпиля: то перед ним, то за ним. */
const birdVertex = {
  head: /* glsl */ `
    uniform float uTurn;
    uniform float uScare;
    varying float vFlap;
  `,
  body: /* glsl */ `
    float angle = seed.x * PI * 2.0 + uTurn * mix(0.8, 1.25, seed.w) + seed.z;
    float radius = mix(58.0, 168.0, seed.y) * (1.0 + uScare * mix(0.7, 2.0, seed.z));
    vec3 center = toScene(vec2(371.0, mix(210.0, 352.0, seed.z)), ${CASTLE_Z.toFixed(
      1
    )});
    center += vec3(cos(angle), 0.0, sin(angle)) * radius;
    center.y += sin(uTime * 0.7 + seed.w * 40.0) * 10.0 + uScare * mix(10.0, 80.0, seed.w);

    float effort = smoothstep(-0.2, 0.5, sin(uTime * 0.8 + seed.x * 40.0)) * 0.75 + 0.25;
    vFlap = sin(uTime * mix(8.0, 12.0, seed.w) + seed.x * 50.0) * max(effort, uScare);
    // Летить уздовж — видно крила, летить убік — видно боком
    float span = mix(5.0, 9.5, seed.w) * mix(0.62, 1.0, abs(cos(angle)));
    sprite(center, vec2(span, 6.5), sin(angle) * 0.35 + (seed.w - 0.5) * 0.3);
    vAlpha = uWake;
  `,
};

const birdFragment = {
  head: 'varying float vFlap;',
  body: /* glsl */ `
    float side = abs(vShape.x);
    float wing = vFlap * (1.25 * side - 0.75 * side * side) + 0.12;
    float thick = mix(0.2, 0.05, side);
    float gap = abs(vShape.y - wing);
    float soft = fwidth(vShape.y) * 1.2;
    float body = smoothstep(thick + soft, thick, gap) * smoothstep(1.0, 0.9, side);
    body = max(body, smoothstep(1.0 + soft, 1.0, length((vShape - vec2(0.0, 0.08)) / vec2(0.2, 0.3))));
    color = vec4(0.2, 0.1, 0.4, 1.0) * body;
  `,
};

const petalFragment = {
  body: /* glsl */ `
    vec2 place = vec2(vShape.x, vShape.y / (0.75 - 0.3 * vShape.x));
    float body = smoothstep(1.0, 0.7, length(place));
    vec3 tone = mix(vec3(0.86, 0.3, 0.8), vec3(1.0, 0.72, 0.94), vSeed.z + vShape.x * 0.25);
    color = vec4(min(tone, 1.0), 1.0) * body;
  `,
};

/** Пелюстки з квітучих дерев повільно падають праворуч наліво. */
const petalVertex = {
  head: 'uniform float uFall;',
  body: /* glsl */ `
    float life = fract(uFall * mix(0.6, 1.2, seed.z) + seed.x);
    vec2 place = vec2(mix(800.0, -140.0, life), mix(240.0, 520.0, seed.w) + life * mix(40.0, 170.0, seed.y));
    place.y += sin(uTime * 0.9 + seed.w * 40.0) * 14.0;
    float flip = cos(uTime * mix(1.2, 2.6, seed.w) + seed.x * 40.0);
    sprite(toScene(place, mix(-90.0, 300.0, seed.y)), vec2(mix(3.4, 6.4, seed.w), mix(1.2, 3.6, abs(flip))), uTime * mix(0.4, 1.2, seed.z) + seed.y * 30.0);
    vAlpha = smoothstep(0.0, 0.06, life) * smoothstep(1.0, 0.93, life) * uWake;
  `,
};

/** Вир пелюсток підіймається разом зі світлом і розлітається над шпилем. */
const whirlVertex = {
  head: 'uniform float uWhirl;',
  body: /* glsl */ `
    float life = clamp(uWhirl * 1.7 - seed.y * 0.7, 0.0, 1.0);
    float up = smoothstep(0.0, 0.66, life);
    float burst = smoothstep(0.6, 1.0, life);
    float angle = seed.x * PI * 2.0 + life * 13.0;
    float radius = mix(185.0, 30.0, up) + burst * mix(120.0, 420.0, seed.z);
    vec3 center = toScene(vec2(371.0, mix(600.0, 196.0, up)), ${CASTLE_Z.toFixed(
      1
    )});
    center += vec3(cos(angle) * radius, burst * mix(-90.0, 120.0, seed.w), sin(angle) * radius);
    float flip = cos(uTime * mix(2.0, 4.0, seed.w) + seed.x * 40.0);
    sprite(center, vec2(mix(3.6, 6.4, seed.w), mix(1.2, 3.8, abs(flip))), uTime * 2.0 + seed.y * 30.0);
    vAlpha = smoothstep(0.0, 0.08, life) * smoothstep(1.0, 0.82, life);
  `,
};

/** Зоря на шпилі, коли світло дійшло до самого верху. */
const starFragment = {
  head: 'uniform float uSpark;',
  body: /* glsl */ `
    vec2 offset = point - vec2(371.0, 186.0);
    float radius = length(offset);
    vec2 ray = exp(-abs(offset) / vec2(46.0, 60.0)) * exp(-abs(offset.yx) / 1.5);
    float halo = radius - (1.0 - uSpark) * 170.0;
    float ring = exp(-halo * halo / 160.0) * uSpark * 0.5;
    float core = glow(offset, 6.0) + glow(offset, 30.0) * 0.26;
    color.rgb = vec3(1.0, 0.8, 0.96) * ((core + ray.x + ray.y) * uSpark + ring);
  `,
};

export const createWorld = stage => {
  const { addLayer, addParticles, move, uniforms } = stage;
  const own = {
    uWave: { value: 0 },
    uBloom: { value: 0 },
    uClimb: { value: 0 },
    uLit: { value: 0 },
    uSpark: { value: 0 },
    uTurn: { value: 0 },
    uScare: { value: 0 },
    uFall: { value: 0 },
    uWhirl: { value: 0 },
  };

  addLayer({
    image: 'sky',
    area: [0, 0, 660, 590],
    bounds: [-150, -120, 810, 710],
    z: -470,
    uniforms: own,
    fragment: skyFragment,
  });
  const moons = MOONS.map((moon, index) =>
    addLayer({
      image: 'moons',
      area: getMoonsArea(moon),
      bounds: moon.box,
      z: moon.z,
      uniforms: { ...own, uPhase: { value: index * 2.1 } },
      fragment: moonFragment,
    })
  );

  const addMist = (z, top, pace, out) =>
    addLayer({
      area: [-160, top - 90, 820, 760],
      z,
      uniforms: {
        ...own,
        uTop: { value: top },
        uPace: { value: pace },
        uOut: { value: out },
      },
      fragment: mistFragment,
    });
  addMist(-300, 420, 0.008, 0);
  addMist(-210, 475, 0.013, 0);

  const birds = {
    count: 15,
    uniforms: own,
    vertex: birdVertex,
    fragment: birdFragment,
    divide: CASTLE_Z,
  };
  const whirl = {
    count: 70,
    uniforms: own,
    vertex: whirlVertex,
    fragment: petalFragment,
    divide: CASTLE_Z,
  };
  addParticles({ ...birds, side: -1 });
  addParticles({ ...whirl, side: -1 });
  addLayer({
    image: 'castle',
    area: [250, 180, 514, 590],
    bounds: [250, 180, 514, 640],
    z: CASTLE_Z,
    uniforms: own,
    fragment: castleFragment,
  });
  addLayer({
    area: [SPIRE[0] - 180, SPIRE[1] - 180, SPIRE[0] + 180, SPIRE[1] + 180],
    z: CASTLE_Z,
    uniforms: own,
    fragment: starFragment,
  });
  addParticles({ ...birds, side: 1 });
  addMist(-60, 505, 0.02, 0);
  addParticles({ ...whirl, side: 1 });
  addMist(50, 548, 0.028, 1);
  addMist(150, 585, 0.04, 1);
  addParticles({
    count: 34,
    uniforms: own,
    vertex: petalVertex,
    fragment: petalFragment,
  });

  return {
    approach: { x: -66, y: -44 },

    update(delta, wake) {
      const time = uniforms.uTime.value;
      own.uTurn.value += delta * wake * (0.34 + own.uScare.value * 0.9);
      own.uFall.value += delta * wake * (0.045 + own.uScare.value * 0.06);

      moons.forEach((mesh, index) => {
        const { sway, pace } = MOONS[index];
        move(
          mesh,
          Math.sin(time * pace) * sway[0],
          (1 - Math.cos(time * pace * 1.3)) * sway[1]
        );
      });
    },

    /** Світло йде вежею вгору, спалахує на шпилі й котиться туманом. */
    act: () =>
      gsap
        .timeline()
        .set(own.uLit, { value: 1 }, 0)
        .fromTo(
          own.uClimb,
          { value: 0 },
          { value: 1, duration: 1.9, ease: 'power1.inOut' },
          0.1
        )
        .fromTo(
          own.uWhirl,
          { value: 0 },
          { value: 1, duration: 4.6, ease: 'none' },
          0.1
        )
        .fromTo(
          own.uSpark,
          { value: 1 },
          {
            value: 0,
            duration: 1.8,
            ease: 'power2.out',
            immediateRender: false,
          },
          1.95
        )
        .to(own.uScare, { value: 1, duration: 0.7, ease: 'power2.out' }, 1.95)
        .fromTo(
          own.uWave,
          { value: 0 },
          { value: 10, duration: 3.6, ease: 'power1.in' },
          1.95
        )
        .to(own.uBloom, { value: 1, duration: 0.8, ease: 'power2.out' }, 2.3)
        .to(own.uBloom, { value: 0, duration: 2.4, ease: 'power2.inOut' }, 3.2)
        .to(own.uScare, { value: 0, duration: 3, ease: 'power2.inOut' }, 2.9)
        .to(own.uLit, { value: 0, duration: 3.4, ease: 'none' }, 4)
        .set([own.uWave, own.uClimb], { value: 0 }, 7.4),
  };
};
