import { gsap } from 'gsap';
import { MathUtils } from 'three';

/*
 * Важкий корабель сідає на фіолетову планету: двигуни б'ють у ґрунт, пил
 * хвилею розлітається врізнобіч і за рамку, а зустрічальників здуває назад.
 */
export const images = {
  sky: new URL('../img/premium/violet-descent-sky.webp', import.meta.url).href,
  fleet: new URL('../img/premium/violet-descent-fleet.webp', import.meta.url)
    .href,
  ground: new URL('../img/premium/violet-descent-ground.webp', import.meta.url)
    .href,
  ship: new URL('../img/premium/violet-descent-ship.webp', import.meta.url)
    .href,
  left: new URL('../img/premium/violet-descent-left.webp', import.meta.url)
    .href,
  right: new URL('../img/premium/violet-descent-right.webp', import.meta.url)
    .href,
};

export const detail = 2; // пікселів картинки на один піксель картини

const SHIP_Z = -60;
const SHIP = [336, 300];

const skyFragment = {
  head: /* glsl */ `
    uniform float uThrust;

    float stars(vec2 point) {
      vec2 cell = floor(point / 30.0);
      vec2 place = vec2(hash(cell), hash(cell + 17.3));
      float size = hash(cell + 41.7);
      float blink = 0.5 + 0.5 * sin(uTime * (0.8 + 2.4 * place.x) + place.y * 60.0);
      float gap = length(point - (cell + 0.2 + 0.6 * place) * 30.0);
      return step(0.45, size) * size * mix(0.15, 1.0, blink) * smoothstep(1.7, 0.3, gap);
    }
  `,
  body: /* glsl */ `
    color = layer(point);
    color.rgb += vec3(0.85, 0.8, 1.0) * stars(point) * smoothstep(330.0, 150.0, point.y) * uWake * 0.8;

    // Імла над обрієм дихає й спалахує від двигунів
    float haze = billow(point / vec2(620.0, 260.0), uTime * 0.012) - 0.45;
    float low = smoothstep(300.0, 430.0, point.y);
    color.rgb += vec3(0.62, 0.5, 0.95) * max(haze, 0.0) * low * 0.7 * uWake;
    float light = glow((point - vec2(336.0, 425.0)) * vec2(0.5, 1.0), 95.0);
    color.rgb += vec3(0.62, 0.36, 1.0) * light * uThrust * 0.34;
    color.rgb += grain();
    color.a = 1.0;
  `,
};

const fleetFragment = {
  body: /* glsl */ `
    // Кораблі летять смугами: кожна зі своєю швидкістю
    float lane = floor(point.y / 44.0);
    float way = hash(vec2(lane, 4.0)) < 0.5 ? -1.0 : 1.0;
    float shift = way * sin(uTime * (0.07 + 0.05 * hash(vec2(lane, 8.0)))) * 34.0;
    color = layer(point + vec2(shift, 1.6 * sin(uTime * 0.8 + lane)) * uWake);
  `,
};

const groundFragment = {
  head: /* glsl */ `
    uniform float uThrust;
    uniform float uHeight; // висота корабля над звичним місцем, px
    uniform float uWave;
  `,
  body: /* glsl */ `
    point = extend(point, 0.00015);
    color = layer(point);
    float land = point.y - 440.0 - 0.00015 * pow(point.x - 330.0, 2.0);
    color.rgb *= mix(1.0, twinkle(point, color), smoothstep(8.0, 20.0, land));

    // Полум'я двигунів лягає на ґрунт тим яскравіше, що нижче корабель
    vec2 spot = (point - vec2(336.0, 452.0)) * vec2(1.0, 3.4);
    float near = clamp(1.0 - uHeight / 110.0, 0.15, 1.3);
    float rough = 0.55 + 0.9 * billow(point / vec2(150.0, 50.0), 0.0);
    color.rgb += vec3(0.62, 0.34, 1.0) * glow(spot, 92.0) * uThrust * near * rough * color.a * 0.85;

    // Ударна хвиля біжить ґрунтом
    float gap = length(spot) - uWave * 620.0;
    float ring = exp(-gap * gap / 900.0) * (1.0 - uWave) * step(0.001, uWave);
    color.rgb += vec3(0.85, 0.5, 1.0) * ring * rough * color.a * 0.75;
    color.rgb *= 1.0 - 0.8 * smoothstep(585.0, 650.0, point.y);
  `,
};

const shipFragment = {
  head: /* glsl */ `
    uniform float uThrust;
    uniform float uHeight;
  `,
  body: /* glsl */ `
    color = layer(point);
    // Світло двигунів знизу та ілюмінатори, що спалахують по черзі
    float under = smoothstep(330.0, 420.0, point.y);
    color.rgb += vec3(0.68, 0.42, 1.0) * under * uThrust * color.a * 0.4;
    float window = glow(point - vec2(261.0, 289.0), 13.0) * (0.5 + 0.5 * sin(uTime * 1.1))
      + glow(point - vec2(294.0, 281.0), 15.0) * (0.5 + 0.5 * sin(uTime * 1.1 + 1.6))
      + glow(point - vec2(330.0, 306.0), 13.0) * (0.5 + 0.5 * sin(uTime * 1.7 + 3.0));
    color.rgb += vec3(0.35, 0.62, 1.0) * window * color.a * 0.55 * uWake;
    color.rgb = min(color.rgb, vec3(color.a));
    // На висоті корабель виступає над рамкою
    mask = mix(mask, openMask(), smoothstep(50.0, 100.0, uHeight));
  `,
};

/** Чотири сопла під днищем і вогні стиковки, що блимають. */
const flameFragment = {
  head: /* glsl */ `
    uniform float uThrust;

    float plume(vec2 offset, float size) {
      float along = clamp(offset.y / (size * (0.35 + uThrust)), 0.0, 1.0);
      float wobble = billow(vec2(offset.x * 0.005 + size, offset.y * 0.006 - uTime * 1.6), 0.0) - 0.5;
      float width = mix(9.0, 17.0, along) * (0.86 + 0.14 * sin(uTime * 37.0 + size));
      float body = smoothstep(width, 0.0, abs(offset.x + wobble * 20.0 * along));
      return body * pow(1.0 - along, 1.5) * smoothstep(-4.0, 3.0, offset.y);
    }

    vec3 beacon(vec2 offset, vec3 tone, float phase) {
      float beat = pow(0.5 + 0.5 * sin(uTime * 2.6 + phase), 8.0);
      float ray = exp(-abs(offset.y) * 0.9) * exp(-abs(offset.x) * 0.06);
      return tone * beat * (glow(offset, 4.0) + 0.35 * glow(offset, 14.0) + 0.4 * ray);
    }
  `,
  body: /* glsl */ `
    float fire = plume(point - vec2(283.0, 396.0), 62.0)
      + plume(point - vec2(312.0, 401.0), 84.0)
      + plume(point - vec2(341.0, 412.0), 96.0)
      + plume(point - vec2(370.0, 396.0), 70.0);
    vec3 tone = mix(vec3(0.52, 0.2, 1.0), vec3(0.95, 0.82, 1.0), smoothstep(0.25, 0.95, fire));
    color.rgb = tone * fire * min(uThrust * 1.4, 1.0) * 1.15;
    color.rgb += beacon(point - vec2(425.0, 290.0), vec3(0.3, 0.75, 1.0), 0.0) * uWake;
    color.rgb += beacon(point - vec2(244.0, 338.0), vec3(1.0, 0.25, 0.5), 2.2) * uWake;
    color.rgb += beacon(point - vec2(321.0, 148.0), vec3(1.0, 0.9, 1.0), 4.0) * uWake;
  `,
};

/*
 * Пил розходиться від корабля колом по ґрунту. Що ближче до глядача, то
 * більший клубок; передні вилітають за рамку. uSide ділить коло навпіл:
 * дальні клубки ховаються за кораблем.
 */
const dustVertex = {
  head: /* glsl */ `
    uniform float uBlow; // рівний вітер від двигунів
    uniform float uThrust;
    uniform float uBurst; // секунд від дотику до ґрунту
    varying float vLight;
  `,
  body: /* glsl */ `
    bool isBurst = seed.y < 0.55;
    float angle = seed.x * 6.283 * 7.0 + seed.z;
    float life = isBurst ? uBurst / mix(1.8, 3.6, seed.w) : fract(uBlow * mix(0.6, 1.2, seed.w) + seed.z);
    float run = 1.0 - exp(-life * 2.6);
    float reach = mix(46.0, isBurst ? 450.0 : 320.0, run) * mix(0.72, 1.15, seed.w);

    vec3 center = toScene(vec2(336.0, 447.0), ${SHIP_Z.toFixed(1)});
    center.x += cos(angle) * reach;
    center.z += sin(angle) * reach * 0.72;
    center.y += (isBurst ? 62.0 : 26.0) * run * seed.z - center.z * 0.1 - 8.0;
    center.x += sin(uTime * 0.4 + seed.w * 30.0) * 9.0;

    float size = mix(12.0, isBurst ? 62.0 : 44.0, run) * mix(0.7, 1.25, seed.w);
    vLight = smoothstep(1.0, 0.0, life);
    vAlpha = smoothstep(0.0, 0.12, life) * pow(max(1.0 - life, 0.0), 1.4);
    vAlpha *= isBurst ? 0.62 : 0.4 * smoothstep(0.05, 0.5, uThrust);
    vAlpha *= step(life, 1.0);
    sprite(center, vec2(size, size * 0.72), (seed.w - 0.5) * 1.6 + life * (seed.z - 0.5));
  `,
};

const dustFragment = {
  head: /* glsl */ `
    varying float vLight;
    uniform float uThrust;
  `,
  body: /* glsl */ `
    float body = puff(vShape, vSeed.w);
    float top = 0.5 + 0.5 * vShape.y;
    vec3 tone = mix(vec3(0.27, 0.12, 0.5), vec3(0.8, 0.62, 0.96), top * 0.75 + 0.12);
    tone += vec3(0.35, 0.2, 0.3) * vLight * min(uThrust, 1.0) * 0.7;
    color = vec4(min(tone, 1.0), 1.0) * body;
  `,
};

/** Камінці, що їх піднімає вітром. */
const gritVertex = {
  head: /* glsl */ `
    uniform float uBurst;

    vec3 way(float time) {
      float angle = seed.x * 6.283;
      float reach = mix(60.0, 640.0, seed.w) * (1.0 - exp(-time * 1.6));
      vec3 place = toScene(vec2(336.0, 446.0), ${SHIP_Z.toFixed(1)});
      place += vec3(cos(angle) * reach, (240.0 * seed.y + 60.0) * time - 210.0 * time * time, sin(angle) * reach * 0.8);
      return place;
    }
  `,
  body: /* glsl */ `
    streak(way(max(uBurst - 0.05, 0.0)), way(uBurst), mix(1.6, 3.4, seed.z));
    vAlpha = smoothstep(0.0, 0.08, uBurst) * smoothstep(1.7, 0.9, uBurst);
  `,
};

const gritFragment = {
  body: /* glsl */ `
    float body = exp(-dot(vShape, vShape) * 2.6);
    vec3 tone = vSeed.z < 0.6 ? vec3(0.72, 0.48, 1.0) : vec3(1.0, 0.62, 0.86);
    color = vec4(tone, 1.0) * body;
  `,
};

/** Ноги й дріт на вітрі тремтять, голова й рюкзак — ні. */
const watcherVertex = {
  head: 'uniform float uGust;',
  body: /* glsl */ `
    float low = smoothstep(350.0, 420.0, photo.y) * uWake;
    point.x += low * sin(uTime * 1.4 + photo.x * 0.01) * 3.6;
    point.x += low * uGust * sin(uTime * 13.0 + photo.y * 0.08) * 4.0;
  `,
};

const watcherFragment = {
  head: /* glsl */ `
    uniform float uThrust;
    uniform float uFacing; // з якого боку від глядача корабель: 1 — праворуч
  `,
  body: /* glsl */ `
    float depth = blur(point, 3.4).a;
    color = layer(point + uView * vec2(5.0, 3.0) * depth);
    float body = blur(point + vec2(uFacing * 5.0, 3.0), 2.4).a;
    float edge = color.a * (1.0 - smoothstep(0.35, 0.95, body));
    color.rgb += vec3(0.75, 0.45, 1.0) * edge * uThrust * 0.75;
    color.rgb = min(color.rgb, vec3(color.a));
  `,
};

export const createWorld = stage => {
  const { addLayer, addParticles, addSwing, move } = stage;
  const own = {
    uThrust: { value: 0 },
    uHeight: { value: 0 },
    uWave: { value: 0 },
    uBlow: { value: 0 },
    uBurst: { value: 99 },
    uGust: { value: 0 },
  };
  const state = {
    thrust: 0.5,
    height: 0,
    gust: 0,
    hover: 0,
    roll: 0,
    left: 0,
    right: 0,
  };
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
    image: 'fleet',
    area: [87, 0, 600, 312],
    z: -330,
    fragment: fleetFragment,
  });
  addLayer({
    image: 'ground',
    area: [0, 432, 660, 590],
    bounds: [-150, 432, 810, 700],
    z: y => MathUtils.lerp(-150, 80, MathUtils.smoothstep(y, 436, 610)),
    uniforms: own,
    fragment: groundFragment,
  });

  const dust = {
    count: 130,
    uniforms: own,
    vertex: dustVertex,
    fragment: dustFragment,
  };
  addParticles({ ...dust, side: -1, divide: SHIP_Z });

  const ship = addLayer({
    image: 'ship',
    area: [234, 139, 435, 422],
    z: SHIP_Z,
    center: SHIP,
    uniforms: own,
    fragment: shipFragment,
  });
  addLayer({
    area: [220, 130, 460, 530],
    z: SHIP_Z,
    center: SHIP,
    parent: ship,
    uniforms: own,
    fragment: flameFragment,
  });
  addParticles({ ...dust, side: 1, divide: SHIP_Z });

  const [left, right] = ['left', 'right'].map((name, index) =>
    addLayer({
      image: name,
      area: index ? [452, 269, 519, 423] : [152, 272, 219, 411],
      z: index ? 70 : 45,
      center: index ? [485, 380] : [180, 372],
      columns: 4,
      rows: 16,
      uniforms: { ...own, uFacing: { value: index ? -1 : 1 } },
      vertex: watcherVertex,
      fragment: watcherFragment,
    })
  );
  addParticles({
    count: 54,
    uniforms: own,
    vertex: gritVertex,
    fragment: gritFragment,
  });

  addSwing(state, 'hover', 3.9);
  addSwing(state, 'roll', 5.6);
  addSwing(state, 'left', 3.1);
  addSwing(state, 'right', 3.6);

  return {
    approach: { x: -74, y: -30 },

    update(delta, wake) {
      const height = (state.height + state.hover * 5 + 5) * wake;
      own.uThrust.value = state.thrust * wake;
      own.uHeight.value = height;
      own.uBlow.value += delta * wake * (0.16 + state.gust * 0.5);
      own.uGust.value = state.gust;

      move(
        ship,
        state.gust * Math.sin(own.uBurst.value * 60) * 1.2,
        -height,
        Math.max(height, 0) * 0.55
      );
      ship.rotation.z = (state.roll * 0.014 + state.height * 0.0003) * wake;

      move(
        left,
        (state.roll * 3 - state.gust * 16) * wake,
        state.left * 6 * wake,
        state.gust * 26
      );
      left.rotation.z = (state.left * 0.03 + state.gust * 0.16) * wake;
      move(
        right,
        (state.gust * 16 - state.roll * 3) * wake,
        state.right * 6 * wake,
        state.gust * 26
      );
      right.rotation.z = (state.right * 0.03 - state.gust * 0.16) * wake;
    },

    /** Посадка: набирає висоту, провалюється, гальмує й торкає ґрунт. */
    act: () =>
      gsap
        .timeline()
        .to(state, { thrust: 1.15, duration: 0.7, ease: 'power2.out' }, 0)
        .to(state, { height: 132, duration: 1.7, ease: 'power2.inOut' }, 0.1)
        .to(state, { thrust: 0.3, duration: 0.5 }, 1.5)
        .to(state, { height: -13, duration: 1.15, ease: 'power2.in' }, 1.85)
        .to(state, { thrust: 1.7, duration: 0.4, ease: 'power2.in' }, 2.35)
        .fromTo(
          own.uBurst,
          { value: 0 },
          { value: 4, duration: 4, ease: 'none' },
          2.9
        )
        .fromTo(
          own.uWave,
          { value: 0 },
          { value: 1, duration: 1.5, ease: 'power2.out' },
          2.95
        )
        .to(state, { gust: 1, duration: 0.28, ease: 'power2.out' }, 2.95)
        .to(
          state,
          { height: 0, duration: 1.7, ease: 'elastic.out(1, 0.55)' },
          3.02
        )
        .to(state, { gust: 0, duration: 2.4, ease: 'power2.inOut' }, 3.4)
        .to(state, { thrust: 0.5, duration: 1.6, ease: 'power2.inOut' }, 3.4),
  };
};
