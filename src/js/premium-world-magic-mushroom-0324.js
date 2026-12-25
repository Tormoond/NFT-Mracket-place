import { gsap } from 'gsap';
import { InstancedBufferAttribute, MathUtils } from 'three';
import { createParticles } from './premium-stage';

/*
 * Magic Mushrooms: гриб дихає, мов медуза. З-під шапки весь час сиплеться
 * пилок, а кожен видих викидає цілу хмару. Курсор розганяє спори.
 */
export const images = {
  back: new URL('../img/highlight/highlight-layer-back.webp', import.meta.url)
    .href,
  main: new URL('../img/highlight/highlight-layer-main.webp', import.meta.url)
    .href,
  left: new URL('../img/highlight/highlight-layer-left.webp', import.meta.url)
    .href,
  right: new URL('../img/highlight/highlight-layer-right.webp', import.meta.url)
    .href,
  zones: new URL('../img/highlight/highlight-layer-zones.webp', import.meta.url)
    .href,
};

/** Скільки картини видно на фото highlight-desktop, -tablet і -mobile. */
export const photos = [
  { media: '(min-width: 1280px)', width: 660, height: 340 },
  { media: '(min-width: 768px)', width: 660, height: 499 },
  { media: 'all', width: 420, height: 660 },
];
export const detail = 1.94; // пікселів картинки на один піксель картини

const WHOLE = [0, -35, 660, 625];
const WIDE = [-260, -160, 920, 780];

/* Нижній край шапки, звідки сиплеться пилок: висота через кожні 15,5 px */
const EDGE_LEFT = 44;
const EDGE_STEP = 15.47;
const EDGE = [
  283, 290, 290, 288, 280, 285, 294, 292, 319, 347, 361, 366, 364, 352, 334,
  326, 327, 329, 331, 332, 331, 331, 331, 336, 348, 358, 363, 363, 355, 340,
  303, 290, 292, 286, 279, 283, 286, 283,
];

/** Частинки, розсипані вздовж краю шапки: точка на картині й глибина. */
const createSpores = count => {
  const geometry = createParticles(count);
  const start = new Float32Array(count * 3);

  for (let i = 0; i < count; i += 1) {
    // Посередині пластинок більше, тож і пилок там трохи густіший
    const across = MathUtils.lerp(
      Math.random() * 2 - 1,
      Math.random() - Math.random(),
      0.2
    );
    const place = (across * 0.5 + 0.5) * (EDGE.length - 1.001);
    const index = Math.floor(place);
    const ring = Math.sqrt(1 - across * across); // шапка кругла
    start.set(
      [
        EDGE_LEFT + place * EDGE_STEP,
        MathUtils.lerp(EDGE[index], EDGE[index + 1], place - index) - 5,
        (Math.random() * 2 - 1) * 165 * ring,
      ],
      i * 3
    );
  }

  geometry.setAttribute('start', new InstancedBufferAttribute(start, 3));
  return geometry;
};

const backFragment = {
  head: 'uniform float uFlash;',
  body: /* glsl */ `
    color = textureLod(uMap, toUv(point), 0.0);
    // Шапка світиться, і сяйво дихає разом з нею
    vec2 offset = (point - vec2(330.0, 215.0)) * vec2(0.62, 1.0);
    float halo = glow(offset, 175.0) * (0.72 + 0.28 * sin(uTime * 0.9));
    float mist = billow(point / vec2(900.0, 620.0), uTime * 0.01);
    vec3 tone = mix(vec3(0.02, 0.3, 0.36), vec3(0.3, 0.07, 0.36), smoothstep(150.0, 420.0, point.y));
    color.rgb += tone * halo * mist * (0.62 + uFlash * 0.75) * uWake;
    color.rgb += grain();
    color.a = 1.0;
  `,
};

/** Світло, розмите до кружалець: одні далеко за грибом, інші біля самого скла. */
const bokehVertex = {
  head: 'varying vec3 vTone;',
  body: /* glsl */ `
    bool isNear = seed.y > 0.86;
    float depth = isNear ? mix(170.0, 300.0, seed.z) : mix(-390.0, -150.0, seed.z);
    float rise = fract(seed.w - uTime * mix(0.004, 0.009, seed.z));
    vec2 place = vec2(mix(-120.0, 780.0, seed.x), mix(-60.0, 640.0, rise));
    place.x += sin(uTime * 0.17 + seed.w * 40.0) * 26.0;
    float size = isNear ? mix(15.0, 40.0, seed.z) : mix(3.0, 13.0, seed.z);
    vTone = seed.z < 0.4 ? vec3(0.1, 0.8, 0.8) : seed.z < 0.7 ? vec3(1.0, 0.6, 0.2) : vec3(0.85, 0.22, 0.75);
    vAlpha = (isNear ? 0.075 : 0.2) * uWake * smoothstep(0.0, 0.2, rise) * smoothstep(1.0, 0.8, rise);
    vAlpha *= 0.55 + 0.45 * sin(uTime * mix(0.4, 1.1, seed.x) + seed.w * 60.0);
    sprite(toScene(place, depth), vec2(size * uPixel * (825.0 - depth) / 825.0), 0.0);
  `,
};

const bokehFragment = {
  head: 'varying vec3 vTone;',
  body: /* glsl */ `
    float gap = length(vShape);
    float disc = smoothstep(1.0, 0.82, gap) * (0.55 + 0.45 * smoothstep(0.35, 0.9, gap));
    color.rgb = vTone * disc;
  `,
};

/** Завіса найдрібнішого пилку, що пасмами стікає з-під шапки. */
const curtainFragment = {
  head: /* glsl */ `
    uniform float uFall;
    uniform float uFlash;
    uniform float uPower;

    // Порошинки: у кожній клітинці по одній, а стовпці падають врізнобіч
    float specks(vec2 place, float cell, float speed) {
      vec2 grid = place / cell;
      float lane = hash(vec2(floor(grid.x), cell));
      grid.y += lane * 40.0 - uFall * speed * (0.7 + 0.6 * lane) / cell;
      vec2 key = floor(grid);
      vec2 random = vec2(hash(key), hash(key + 31.7));
      float gap = length(fract(grid) - 0.25 - 0.5 * random) * cell / uPixel;
      float blink = 0.55 + 0.45 * sin(uTime * (1.0 + 3.0 * random.x) + random.y * 50.0);
      return smoothstep(0.35 + 1.25 * random.y, 0.0, gap - 0.35) * blink;
    }
  `,
  body: /* glsl */ `
    // Світло починається трохи нижче за край шапки
    float zone = textureLod(uMap, toUv(point - vec2(0.0, 24.0)), 0.0).b;
    float bend = billow(point / vec2(520.0, 700.0) + uPower, uTime * 0.012) - 0.5;
    float x = point.x + bend * 90.0 * smoothstep(280.0, 480.0, point.y);
    float strand = textureLod(uNoise, vec2(x / 190.0 + uPower, point.y / 1100.0 - uFall * 0.021), 0.0).b;
    float fine = textureLod(uNoise, vec2(x / 58.0, point.y / 640.0 - uFall * 0.05), 0.0).a;
    float dust = smoothstep(0.3, 1.0, strand * 0.62 + fine * 0.52);
    vec2 place = vec2(x, point.y);
    float grains = specks(place, 6.5, 26.0) + specks(place + 90.0, 9.5, 38.0);
    float low = smoothstep(300.0, 470.0, point.y);
    vec3 tone = mix(vec3(1.0, 0.62, 0.24), vec3(0.5, 0.85, 0.68), low);
    tone = mix(tone, vec3(1.0, 0.42, 0.52), smoothstep(150.0, 270.0, abs(point.x - 330.0)) * 0.4);
    float light = dust * 0.24 + grains * (0.35 + dust * 1.5);
    color.rgb = tone * light * zone * uPower * (1.0 + uFlash * 1.3) * uWake;
  `,
};

const mainVertex = {
  head: /* glsl */ `
    uniform float uOpen; // 1 — шапка розкрилася, -1 — стиснулася
    uniform float uSway;

    // 1 — шапка, 0 — ніжка: вона стоїть на місці
    float getCap(vec2 photo) {
      float stem = 46.0 + 50.0 * smoothstep(400.0, 540.0, photo.y);
      float away = smoothstep(stem, stem + 24.0, abs(photo.x - 330.0));
      float low = away * (1.0 - smoothstep(366.0, 386.0, photo.y));
      return max(1.0 - smoothstep(308.0, 344.0, photo.y), low);
    }
  `,
  body: /* glsl */ `
    float cap = getCap(photo);
    float across = (photo.x - 330.0) / 290.0;
    float side = across * across;
    vec2 shift = vec2(across * abs(across) * 9.0, 4.0 - 15.0 * side) * uOpen;

    // Край шапки хвилюється, мов тканина у воді
    float skirt = smoothstep(210.0, 350.0, photo.y) * uWake;
    shift.x += sin(uTime * 1.2 + photo.y * 0.035 + photo.x * 0.011) * 2.6 * skirt;
    shift.y += sin(uTime * 1.6 + photo.x * 0.028) * 1.7 * skirt;
    shift *= cap;

    // Увесь гриб похитується на ніжці
    float lean = smoothstep(560.0, 300.0, photo.y);
    shift += vec2(6.0 * lean * lean, across * 5.0 * cap) * uSway;

    // Шапка опукла: середина ближче до глядача
    float depth = mix(14.0, (1.0 - side) * 56.0, cap);
    point = toScene(photo + shift, depth) - uOrigin;
  `,
};

const mainFragment = {
  head: /* glsl */ `
    uniform sampler2D uZones; // R — пластинки, G — кристали, разом — облямівка
    uniform float uFlash;
    uniform float uGather;
  `,
  body: /* glsl */ `
    color = layer(point);
    vec4 zones = textureLod(uZones, (point - vec2(0.0, -35.0)) / 660.0, 0.0);
    float rim = min(zones.r, zones.g);
    float gills = zones.r - rim;
    float crystals = zones.g - rim;
    vec3 paint = color.rgb;
    vec3 light = vec3(0.0);

    // Пластинками донизу біжить світло, що живить пилок
    float bend = (point.x - 330.0) * (1.0 + (point.y - 215.0) * 0.0012);
    float flow = textureLod(uNoise, vec2(bend / 96.0, point.y / 520.0 - uTime * 0.075), 0.0).g;
    float pulse = smoothstep(0.52, 0.95, flow) * (0.75 + uGather);
    float low = smoothstep(200.0, 355.0, point.y);
    light += paint * vec3(0.95, 0.7, 0.5) * gills * pulse * uWake;
    light += paint * vec3(1.25, 0.8, 0.55) * gills * uFlash * (0.3 + 0.8 * low);

    // Кристали мерехтять, і хвиля кольору розходиться від верхівки
    float wave = sin(length((point - vec2(330.0, 70.0)) * vec2(0.62, 1.0)) * 0.034 - uTime * 1.15 + uView.x * 1.4);
    color.rgb *= mix(1.0, twinkle(point, color), crystals);
    vec3 tint = mix(vec3(0.15, 0.55, 1.15), vec3(1.0, 0.25, 0.75), 0.5 + 0.5 * sin(uTime * 0.31 + point.x * 0.008));
    tint = mix(vec3(1.0, 0.6, 0.15), tint, clamp((paint.b - paint.g) * 4.0, 0.0, 1.0));
    light += crystals * tint * (paint.b * 0.75 + paint.r * 0.2) * max(wave, 0.0) * 0.8 * uWake;

    // Неоновою облямівкою обабіч біжать вогники
    float angle = atan(abs(point.x - 330.0), 300.0 - point.y);
    float chase = pow(0.5 + 0.5 * cos(angle * 3.2 - uTime * 1.25), 7.0);
    light += (paint + vec3(0.08, 0.16, 0.2) * color.a) * rim * (chase * 0.9 + uGather * 0.35) * uWake;

    // Ніжкою від землі вгору підіймаються соки
    float stem = (1.0 - zones.r) * (1.0 - zones.g) * smoothstep(320.0, 350.0, point.y) * smoothstep(120.0, 70.0, abs(point.x - 330.0));
    float rise = fract(uTime * 0.13) * 1.5;
    float gap = (560.0 - point.y) / 240.0 - rise;
    light += paint * vec3(0.5, 0.75, 0.6) * stem * exp(-gap * gap * 26.0) * uWake;
    light += paint * vec3(1.2, 0.62, 0.3) * stem * uFlash * smoothstep(500.0, 320.0, point.y);

    // Що яскравіше місце, то менше світла додаємо, інакше воно вибілиться
    color.rgb += light * (1.0 - 0.8 * color.rgb);
  `,
};

/** Малі гриби похитуються й підстрибують, коли великий видихає. */
const smallVertex = {
  head: /* glsl */ `
    uniform float uHop;
    uniform float uPhase;
  `,
  body: /* glsl */ `
    float height = smoothstep(548.0, 430.0, photo.y);
    float middle = uPhase < 1.0 ? 136.0 : 537.0;
    point.x += sin(uTime * 0.9 + uPhase) * 3.4 * height * uWake;
    point.y += (uHop * 9.0 + sin(uTime * 1.3 + uPhase) * 1.4 * uWake) * height;
    point.x -= (photo.x - middle) * uHop * 0.05 * height;
  `,
};

const smallFragment = {
  head: /* glsl */ `
    uniform float uHop;
    uniform float uPhase;
  `,
  body: /* glsl */ `
    color = layer(point);
    vec3 around = haze(point, 3.0).rgb;
    float spark = smoothstep(0.03, 0.22, dot(color.rgb - around, vec3(0.4)));
    float beat = sin(uTime * 1.1 + uPhase + length(floor(point / 7.0)) * 1.7);
    color.rgb += color.rgb * spark * (0.55 * beat * uWake + abs(uHop) * 1.4);
  `,
};

/* Повітря спільне: сусідні спори пливуть одними вихорами */
const air = /* glsl */ `
  attribute vec3 start; // край шапки: точка на картині й глибина
  varying vec3 vTone;

  vec2 air(vec2 place) {
    vec2 slow = textureLod(uNoise, place / 780.0 + vec2(uTime * 0.007, -uTime * 0.012), 0.0).rg - 0.5;
    vec2 quick = textureLod(uNoise, place / 270.0 + vec2(-uTime * 0.013, -uTime * 0.021), 0.0).ba - 0.5;
    return slow * 104.0 + quick * 30.0;
  }

  // Курсор розганяє пилок, як рука
  vec2 scatter(vec2 place) {
    vec2 gap = place - uCursor;
    float size = 34.0 + 60.0 * uPixel;
    return gap / (length(gap) + 1.0) * size * 0.75 * exp(-dot(gap, gap) / (size * size));
  }

  void spore(vec2 place, float size, float alpha) {
    float depth = start.z;
    // Найближчі до скла — великі й розмиті
    float blur = smoothstep(95.0, 165.0, depth);
    vTone = seed.x < 0.6
      ? mix(vec3(1.0, 0.72, 0.26), vec3(1.0, 0.45, 0.16), seed.w)
      : seed.x < 0.8 ? vec3(0.3, 0.95, 0.85) : vec3(1.0, 0.34, 0.66);
    vAlpha = alpha * mix(1.0, 0.3, blur) * uWake;
    float wide = size * mix(4.0, 9.0, blur) * uPixel * (825.0 - depth) / 825.0;
    sprite(toScene(place, depth), vec2(wide), 0.0);
  }
`;

/** Пилок, що сиплеться завжди. */
const sporeVertex = {
  head: /* glsl */ `
    ${air}
    uniform float uFall;
  `,
  body: /* glsl */ `
    float time = uFall * mix(0.05, 0.1, seed.z) + seed.y;
    float life = fract(time);
    vec2 place = start.xy;
    place.x += (hash(vec2(seed.w * 90.0, floor(time))) - 0.5) * 40.0;
    place.y += life * 330.0;
    place += air(place) * vec2(1.0, 0.4) * smoothstep(0.0, 0.4, life);
    place += scatter(place);

    float spark = 0.5 + 0.5 * sin(uTime * mix(1.0, 4.2, seed.w) + seed.x * 700.0);
    float alpha = smoothstep(0.0, 0.05, life) * smoothstep(1.0, 0.72, life);
    spore(place, mix(0.9, 2.8, pow(seed.w, 2.2)), alpha * mix(0.45, 1.0, spark));
  `,
};

/** Спори, що їх викинув видих: вилітають швидко, а далі їх несе повітря. */
const burstVertex = {
  head: /* glsl */ `
    ${air}
    uniform float uBurst; // секунд від видиху
  `,
  body: /* glsl */ `
    float across = (start.x - 330.0) / 290.0;
    float time = max(uBurst - abs(across) * 0.22 - seed.z * 0.16, 0.0);
    float reach = (1.0 - exp(-time * 2.3)) * mix(28.0, 190.0, seed.y * seed.y);
    vec2 place = start.xy + vec2(across * 0.85 + (seed.w - 0.5) * 0.9, 0.95) * reach;
    place.y += time * mix(7.0, 24.0, seed.w);
    place += air(place) * vec2(1.0, 0.4) * smoothstep(0.2, 2.4, time);
    place += scatter(place);

    float life = time / mix(2.8, 6.4, seed.z);
    float alpha = smoothstep(0.0, 0.03, life) * smoothstep(1.0, 0.4, life);
    spore(place, mix(1.0, 2.9, pow(seed.w, 2.0)), alpha);
  `,
};

const sporeFragment = {
  head: 'varying vec3 vTone;',
  body: /* glsl */ `
    float gap = length(vShape);
    float core = smoothstep(0.32, 0.12, gap);
    float halo = exp(-gap * gap * 7.0) * smoothstep(1.0, 0.6, gap) * 0.36;
    color.rgb = vTone * halo + mix(vTone, vec3(1.0, 0.97, 0.86), 0.55) * core;
  `,
};

/** Хмарки пилку, що клубочаться з-під шапки під час видиху. */
const puffVertex = {
  head: /* glsl */ `
    ${air}
    uniform float uBurst;
    uniform float uTide; // спокійні хмарки, що сповзають і між видихами
  `,
  body: /* glsl */ `
    bool isBurst = seed.y < 0.62;
    float across = (start.x - 330.0) / 290.0;
    float life = isBurst
      ? max(uBurst - abs(across) * 0.2, 0.0) / mix(2.2, 4.2, seed.z)
      : fract(uTide * mix(0.07, 0.12, seed.z) + seed.w);
    float run = 1.0 - exp(-life * 2.8);
    vec2 place = start.xy + vec2(across * 0.7, 1.0) * run * mix(40.0, 125.0, seed.w);
    place += air(place) * vec2(0.8, 0.4) * run;
    float size = mix(12.0, isBurst ? 88.0 : 60.0, run) * mix(0.75, 1.3, seed.w);
    vTone = mix(vec3(1.0, 0.6, 0.24), vec3(0.95, 0.36, 0.5), abs(across) * 0.8);
    vAlpha = smoothstep(0.0, 0.1, life) * pow(max(1.0 - life, 0.0), 1.6) * uWake;
    vAlpha *= isBurst ? 0.5 : 0.2;
    sprite(toScene(place, start.z * 0.6), vec2(size, size * 0.8), (seed.w - 0.5) * 2.0 + life * 0.6);
    vOpen = 0.0; // за рамку вилітають лише спори
  `,
};

const puffFragment = {
  head: 'varying vec3 vTone;',
  body: /* glsl */ `
    float body = puff(vShape, vSeed.w);
    color = vec4(vTone * body * 0.62, body * 0.14);
  `,
};

/** Донизу картина темнішає до кольору секції, щоб текст було видно. */
const shadeFragment = {
  body: /* glsl */ `
    float down = (uCenter.y + uFrame.y - gl_FragCoord.y) / (2.0 * uFrame.y);
    color = vec4(uShade.rgb, 1.0) * uShade.a * clamp((down - 0.3) / 0.7, 0.0, 1.0);
  `,
};

export const createWorld = stage => {
  const { addLayer, addParticles, addSwing, textures } = stage;
  const own = {
    uOpen: { value: 0 },
    uSway: { value: 0 },
    uFlash: { value: 0 },
    uGather: { value: 0 },
    uFall: { value: 40 },
    uTide: { value: 0 },
    uBurst: { value: 99 },
    uZones: { value: textures.zones },
  };
  const hops = [{ value: 0 }, { value: 0 }];
  const state = { open: 0, breath: 0, sway: 0 };

  addLayer({
    image: 'back',
    area: WHOLE,
    bounds: WIDE,
    z: y => MathUtils.lerp(-430, 0, MathUtils.smoothstep(y, 440, 560)),
    uniforms: own,
    fragment: backFragment,
  });
  addParticles({
    count: 90,
    vertex: bokehVertex,
    fragment: bokehFragment,
    side: -1,
  });

  const curtain = { image: 'zones', area: WHOLE, bounds: [10, 262, 650, 625] };
  addLayer({
    ...curtain,
    z: -90,
    uniforms: { ...own, uPower: { value: 0.95 } },
    fragment: curtainFragment,
  });

  const spores = {
    geometry: createSpores(1900),
    uniforms: own,
    vertex: sporeVertex,
    fragment: sporeFragment,
  };
  const burst = { ...spores, geometry: createSpores(520), vertex: burstVertex };
  const puffs = {
    geometry: createSpores(46),
    uniforms: own,
    vertex: puffVertex,
    fragment: puffFragment,
  };
  [puffs, spores, burst].forEach(options =>
    addParticles({ ...options, side: -1 })
  );

  ['left', 'right'].forEach((image, index) =>
    addLayer({
      image,
      area: index ? [414, 400.2, 660, 544.6] : [12.4, 437.3, 259.9, 544.6],
      z: index ? -34 : -22,
      columns: 6,
      rows: 8,
      uniforms: { uHop: hops[index], uPhase: { value: index * 2.4 } },
      vertex: smallVertex,
      fragment: smallFragment,
    })
  );
  addLayer({
    image: 'main',
    area: [8.8, 49, 649.2, 577.6],
    z: 0,
    columns: 44,
    rows: 36,
    uniforms: own,
    vertex: mainVertex,
    fragment: mainFragment,
  });

  addParticles({ ...puffs, side: 1 });
  addLayer({
    ...curtain,
    z: 60,
    uniforms: { ...own, uPower: { value: 0.34 } },
    fragment: curtainFragment,
  });
  addLayer({
    area: WHOLE,
    bounds: WIDE,
    z: 0,
    fragment: shadeFragment,
  });
  [spores, burst].forEach(options => addParticles({ ...options, side: 1 }));
  addParticles({
    count: 90,
    vertex: bokehVertex,
    fragment: bokehFragment,
    side: 1,
  });

  addSwing(state, 'breath', 3.4);
  addSwing(state, 'sway', 5.3);

  return {
    approach: { x: 52, y: 18 },

    update(delta, wake) {
      own.uOpen.value = state.breath * 0.42 * wake + state.open;
      own.uSway.value = state.sway * wake;
      own.uFall.value += delta * wake * (1 + own.uFlash.value * 1.8);
      own.uTide.value += delta * wake;
    },

    /** Подих: шапка розкривається, стискається й викидає хмару пилку. */
    act: () =>
      gsap
        .timeline()
        .to(state, { open: 1, duration: 1.4, ease: 'sine.inOut' }, 0)
        .to(own.uGather, { value: 1, duration: 1.4, ease: 'sine.in' }, 0)
        .to(state, { open: -1.35, duration: 0.42, ease: 'power3.in' }, 1.45)
        .to(own.uFlash, { value: 1, duration: 0.4, ease: 'power2.in' }, 1.45)
        .fromTo(
          own.uBurst,
          { value: 0 },
          { value: 7.4, duration: 7.4, ease: 'none' },
          1.75
        )
        .to(own.uGather, { value: 0, duration: 0.6 }, 1.85)
        .to(
          state,
          { open: 0, duration: 2.8, ease: 'elastic.out(1, 0.42)' },
          1.88
        )
        .to(own.uFlash, { value: 0, duration: 2.6, ease: 'power2.out' }, 1.95)
        .to(hops, { value: 1, duration: 0.3, stagger: 0.14 }, 2)
        .to(
          hops,
          {
            value: 0,
            duration: 1.8,
            ease: 'elastic.out(1, 0.35)',
            stagger: 0.14,
          },
          2.3
        ),
  };
};
