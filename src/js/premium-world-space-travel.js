import { gsap } from 'gsap';
import { MathUtils } from 'three';
import { toScene } from './premium-stage';

/*
 * Космодром на маківці сплячої планети: ракета стартує й вилітає за рамку,
 * супутники ходять довкола планети по орбітах, а космонавт чекає на свій рейс.
 */
export const images = {
  sky: new URL('../img/premium/space-travel-sky.webp', import.meta.url).href,
  planet: new URL('../img/premium/space-travel-planet.webp', import.meta.url)
    .href,
  rocket: new URL('../img/premium/space-travel-rocket.webp', import.meta.url)
    .href,
  ground: new URL('../img/premium/space-travel-ground.webp', import.meta.url)
    .href,
  astronaut: new URL(
    '../img/premium/space-travel-astronaut.webp',
    import.meta.url
  ).href,
};

export const detail = 2; // пікселів картинки на один піксель картини

const PLANET_Z = -250;
const ROCKET = [361, 98];
const FLIGHT_TIME = 1.9; // секунд від старту до зникнення за рамкою
const SATELLITES = 5;
const TRAIL = 16; // відрізків у сліді супутника

const skyFragment = {
  body: /* glsl */ `
    color = layer(point);
    color.rgb *= twinkle(point, color);
    color.rgb += grain();
    color.a = 1.0;
  `,
};

const planetFragment = {
  head: 'uniform float uThrust;',
  body: /* glsl */ `
    // Хмари перетікають лише всередині, тому обрис планети не тремтить
    float inside = smoothstep(0.86, 1.0, haze(point, 4.0).a);
    vec2 drift = vec2(billow(point / 380.0, uTime * 0.014), billow(point / 380.0 + 0.41, uTime * 0.014));
    point = extend(point, 0.00035);
    color = layer(point + (drift - 0.5) * 26.0 * inside * uWake);

    float light = billow(point / 520.0 + 0.2, uTime * 0.03);
    color.rgb *= 1.0 + (light - 0.5) * 0.5 * inside * uWake;
    // Полум'я ракети освітлює маківку
    float fire = glow((point - vec2(361.0, 130.0)) * vec2(0.62, 1.0), 40.0) * uThrust;
    color.rgb += vec3(1.0, 0.55, 0.22) * fire * 0.75 * color.a;
  `,
};

const groundFragment = {
  body: /* glsl */ `
    point = extend(point, 0.00035);
    color = layer(point);
    float land = point.y - 461.0 - 0.00035 * pow(point.x - 325.0, 2.0);
    color.rgb *= mix(1.0, twinkle(point, color), smoothstep(12.0, 24.0, land));
    // Світанок ходить уздовж обрію
    float limb = smoothstep(0.45, 0.95, max(color.r, color.g)) * smoothstep(24.0, 8.0, land);
    float sun = 330.0 + 400.0 * sin(uTime * 0.24 - 0.6);
    float near = exp(-pow((point.x - sun) / 105.0, 2.0));
    color.rgb *= 1.0 + limb * near * 0.9 * uWake;
    color.rgb += vec3(1.0, 0.6, 0.28) * near * smoothstep(540.0, 455.0, point.y) * color.a * 0.3 * uWake;
    color.rgb *= 1.0 - 0.7 * smoothstep(588.0, 640.0, point.y);
  `,
};

const flameFragment = {
  head: 'uniform float uThrust;',
  body: /* glsl */ `
    vec2 offset = point - vec2(361.0, 127.0);
    float size = 12.0 + 52.0 * uThrust;
    float along = clamp(offset.y / size, 0.0, 1.0);
    float wobble = billow(vec2(offset.x * 0.004, offset.y * 0.007 - uTime * 1.7), 0.0) - 0.5;
    float width = mix(5.0, 1.0, along) * (0.85 + 0.35 * sin(uTime * 41.0));
    float body = smoothstep(width, 0.0, abs(offset.x + wobble * 15.0 * along));
    body *= smoothstep(1.0, 0.15, along) * smoothstep(-3.0, 1.0, offset.y);
    float halo = glow(offset * vec2(1.0, 0.7) - vec2(0.0, 6.0), 16.0);
    vec3 tone = mix(vec3(1.0, 0.42, 0.12), vec3(1.0, 0.96, 0.82), smoothstep(0.35, 0.9, body));
    color.rgb = (tone * body * 1.4 + vec3(1.0, 0.5, 0.2) * halo * 0.6) * min(uThrust * 1.5, 1.0);
    mask = mix(mask, openMask(), uFree);
  `,
};

/** Дим: стовп уздовж польоту й хмара на стартовому майданчику. */
const smokeVertex = {
  head: /* glsl */ `
    uniform float uLaunch; // секунд від старту
    uniform float uPad; // секунд від запуску двигунів
    varying float vAge;

    vec3 way(float path) {
      vec2 point = vec2(361.0 + 34.0 * path * path, 98.0 - 300.0 * path);
      return toScene(point, -252.0 + 420.0 * path * path);
    }
  `,
  body: /* glsl */ `
    bool isPad = seed.y < 0.36;
    float side = seed.z < 0.5 ? -1.0 : 1.0;
    vec3 center;
    float size;
    float path = seed.x * 0.96;

    if (isPad) {
      vAge = uPad - seed.w * 0.7;
      float run = 1.0 - exp(-max(vAge, 0.0) * 1.7);
      float reach = side * run * mix(18.0, 118.0, seed.x);
      // Хмара сповзає боками планети
      center = toScene(vec2(361.0 + reach, 131.0 + reach * reach * 0.0034 - run * 12.0 * seed.w), -246.0);
      size = mix(8.0, 34.0, run) * mix(0.7, 1.2, seed.w);
    } else {
      vAge = uLaunch - sqrt(path) * ${FLIGHT_TIME.toFixed(1)};
      float grow = 1.0 - exp(-max(vAge, 0.0) * 1.1);
      center = way(path);
      center.xy += (seed.zw - 0.5) * vec2(44.0, 26.0) * grow - vec2(0.0, 16.0 + 20.0 * grow);
      size = mix(6.0, 30.0, grow) * mix(0.75, 1.3, seed.w);
    }

    vAlpha = step(0.0, vAge) * smoothstep(0.0, 0.12, vAge) * exp(-max(vAge, 0.0) * 0.85);
    sprite(center, vec2(size), seed.w * 6.28 + vAge * 0.25 * side);
    if (!isPad) vOpen = max(vOpen, smoothstep(0.25, 0.5, path));
  `,
};

const smokeFragment = {
  head: 'varying float vAge;',
  body: /* glsl */ `
    float body = puff(vShape, vSeed.w);
    float light = 0.72 + 0.28 * vShape.y;
    vec3 tone = mix(vec3(0.62, 0.8, 0.82), vec3(0.97, 0.95, 0.88), light);
    tone = mix(tone, vec3(1.0, 0.62, 0.3), exp(-max(vAge, 0.0) * 4.0));
    color = vec4(tone, 1.0) * body * 0.8;
  `,
};

/*
 * Орбіти стоять у просторі довкола планети: дальня половина ховається за нею,
 * ближня проходить перед глядачем і боками виступає за рамку.
 */
const orbit = /* glsl */ `
  vec3 orbit(float kind, float angle) {
    float size = kind < 0.5 ? 455.0 : 380.0;
    float roll = kind < 0.5 ? 0.24 : -0.42;
    float lean = kind < 0.5 ? -0.26 : -0.34;
    vec3 right = vec3(cos(roll), sin(roll), 0.0);
    vec3 toward = vec3(-sin(roll) * sin(lean), cos(roll) * sin(lean), cos(lean));
    vec3 center = toScene(vec2(335.0, 248.0), ${PLANET_Z.toFixed(1)});
    return center + (right * cos(angle) + toward * sin(angle)) * size;
  }
`;

const lineVertex = {
  head: orbit,
  body: /* glsl */ `
    float kind = seed.x < 0.5 ? 0.0 : 1.0;
    float angle = seed.x * 4.0 * PI;
    streak(orbit(kind, angle), orbit(kind, angle + 0.035), 1.3);
    // Лінія орбіти креслиться по колу, коли картка прокидається
    vAlpha = smoothstep(0.0, 0.1, uWake * 1.1 - fract(seed.x * 2.0)) * 0.34;
  `,
};

const lineFragment = {
  body: /* glsl */ `
    float line = exp(-vShape.y * vShape.y * 3.0);
    color = vec4(vec3(0.62, 0.95, 0.95) * line, line * 0.4);
  `,
};

const satelliteVertex = {
  head: /* glsl */ `
    ${orbit}
    uniform float uTravel;
    varying float vStep;
  `,
  body: /* glsl */ `
    float satellite = float(gl_InstanceID / ${TRAIL});
    vStep = float(gl_InstanceID % ${TRAIL});
    float kind = mod(satellite, 2.0);
    float speed = kind < 0.5 ? 1.0 : -1.25;
    float angle = uTravel * speed + satellite * 2.4;
    float gap = 0.034 * (speed > 0.0 ? 1.0 : -1.0);
    vec3 head = orbit(kind, angle - vStep * gap);
    vec3 tail = orbit(kind, angle - (vStep + 1.0) * gap);
    streak(tail, head, vStep < 0.5 ? 3.8 : mix(2.8, 0.7, vStep / ${TRAIL.toFixed(
      1
    )}));
    vAlpha = pow(1.0 - vStep / ${TRAIL.toFixed(1)}, 1.6) * uWake;
  `,
};

const satelliteFragment = {
  head: 'varying float vStep;',
  body: /* glsl */ `
    float body = exp(-vShape.y * vShape.y * 3.5);
    float head = vStep < 0.5 ? exp(-dot(vShape, vShape) * 4.0) : 0.0;
    color.rgb = mix(vec3(1.0, 0.64, 0.36), vec3(0.45, 0.95, 1.0), vStep / ${TRAIL.toFixed(
      1
    )}) * body * 0.85 + vec3(1.0, 0.95, 0.85) * head;
    color.a = body * 0.4;
  `,
};

/** Зорі розтягуються в промені, коли ракета рушає. */
const warpVertex = {
  head: /* glsl */ `
    uniform float uWarp;
    uniform float uRush;

    vec3 way(float time) {
      float angle = seed.x * 6.28 + seed.z;
      float radius = mix(150.0, 860.0, time * time);
      vec3 center = toScene(vec2(335.0, 235.0), 0.0);
      return vec3(center.xy + vec2(cos(angle), sin(angle)) * radius, mix(-420.0, 330.0, time));
    }
  `,
  body: /* glsl */ `
    float life = fract(seed.y + uRush * mix(0.8, 1.3, seed.w));
    float size = 0.03 + 0.12 * uWarp;
    streak(way(max(life - size, 0.0)), way(life), mix(1.4, 2.6, seed.w));
    vAlpha = smoothstep(0.08, 0.3, life) * smoothstep(1.0, 0.75, life) * uWarp;
  `,
};

const warpFragment = {
  body: /* glsl */ `
    float along = vShape.x * 0.5 + 0.5;
    float body = exp(-vShape.y * vShape.y * 3.0) * along * smoothstep(1.0, 0.92, along);
    vec3 tone = vSeed.z < 0.7 ? vec3(0.72, 0.97, 1.0) : vec3(1.0, 0.72, 0.45);
    color = vec4(tone, 0.5) * body;
  `,
};

const astronautVertex = {
  body: /* glsl */ `
    // Трос унизу й кулька над шоломом гойдаються окремо від тіла
    float low = smoothstep(318.0, 419.0, photo.y) * uWake;
    float high = smoothstep(206.0, 180.0, photo.y) * uWake;
    point.x += low * sin(uTime * 1.2 - photo.y * 0.035) * 9.0;
    point.y += low * sin(uTime * 0.9 + 1.0) * 3.0;
    point.x += high * sin(uTime * 1.6) * 2.2;
  `,
};

const astronautFragment = {
  head: 'uniform float uThrust;',
  body: /* glsl */ `
    // Середина тіла ближча за краї: під нахил вона зсувається більше
    float depth = blur(point, 4.0).a;
    vec2 place = point + uView * vec2(7.0, 4.0) * depth;
    color = layer(place);
    float body = blur(place + vec2(0.0, -4.0), 2.6).a;
    float edge = color.a * (1.0 - smoothstep(0.45, 0.95, body)) * smoothstep(330.0, 230.0, point.y);
    vec3 light = mix(vec3(0.4, 0.85, 0.9) * 0.3, vec3(1.0, 0.62, 0.3), min(uThrust, 1.0));
    color.rgb += light * edge * 0.6 * uWake;
    color.rgb = min(color.rgb, vec3(color.a));
  `,
};

export const createWorld = stage => {
  const { addLayer, addParticles, addSwing, move } = stage;
  const own = {
    uThrust: { value: 0 },
    uFree: { value: 0 },
    uLaunch: { value: 99 },
    uPad: { value: 99 },
    uTravel: { value: 0.6 },
    uWarp: { value: 0 },
    uRush: { value: 0 },
  };
  const state = { path: 0, recoil: 0, x: 0, y: 0, roll: 0 };
  const wide = [-150, -120, 810, 710];

  addLayer({
    image: 'sky',
    area: [0, 0, 660, 590],
    bounds: wide,
    z: -470,
    fragment: skyFragment,
  });

  const lines = { count: 150, vertex: lineVertex, fragment: lineFragment };
  const satellites = {
    count: SATELLITES * TRAIL,
    uniforms: own,
    vertex: satelliteVertex,
    fragment: satelliteFragment,
  };
  const far = { side: -1, divide: PLANET_Z };
  const near = { side: 1, divide: PLANET_Z };
  addParticles({ ...lines, ...far });
  addParticles({ ...satellites, ...far });

  addLayer({
    image: 'planet',
    area: [0, 125, 660, 540],
    bounds: [-150, 125, 810, 540],
    z: y => MathUtils.lerp(PLANET_Z, -140, MathUtils.smoothstep(y, 380, 480)),
    uniforms: own,
    fragment: planetFragment,
  });

  const rocket = addLayer({
    image: 'rocket',
    area: [349, 62, 373, 134],
    z: -252,
    center: ROCKET,
    uniforms: own,
    fragment: {
      head: 'uniform float uFree;',
      body: 'color = layer(point); mask = mix(mask, openMask(), uFree);',
    },
  });
  addLayer({
    area: [330, 112, 392, 200],
    z: -252,
    center: ROCKET,
    parent: rocket,
    uniforms: own,
    fragment: {
      ...flameFragment,
      head: `${flameFragment.head} uniform float uFree;`,
    },
  });
  addParticles({
    count: 120,
    uniforms: own,
    vertex: smokeVertex,
    fragment: smokeFragment,
  });

  addLayer({
    image: 'ground',
    area: [0, 453, 660, 590],
    bounds: [-150, 453, 810, 700],
    z: y => MathUtils.lerp(-130, 70, MathUtils.smoothstep(y, 455, 610)),
    fragment: groundFragment,
  });
  addParticles({ ...lines, ...near });
  addParticles({ ...satellites, ...near });
  addParticles({
    count: 46,
    uniforms: own,
    vertex: warpVertex,
    fragment: warpFragment,
  });

  const astronaut = addLayer({
    image: 'astronaut',
    area: [291, 177, 378, 419],
    z: 95,
    center: [334, 285],
    columns: 6,
    rows: 24,
    uniforms: own,
    vertex: astronautVertex,
    fragment: astronautFragment,
  });

  addSwing(state, 'x', 5.3);
  addSwing(state, 'y', 3.7);
  addSwing(state, 'roll', 4.6);

  return {
    approach: { x: 92, y: 34 },

    update(delta, wake) {
      own.uTravel.value += delta * wake * (0.34 + own.uWarp.value * 0.9);
      own.uRush.value += delta * own.uWarp.value * 0.95;

      const { path } = state;
      const shake = own.uThrust.value * (path < 0.02 ? 0.9 : 0.4);
      rocket.position
        .copy(
          toScene(
            361 + 34 * path * path,
            98 - 300 * path,
            -252 + 420 * path * path
          )
        )
        .add({ x: Math.sin(own.uPad.value * 70) * shake, y: 0, z: 0 });
      rocket.rotation.z = -0.12 * path;
      rocket.visible = path < 1;
      own.uFree.value = MathUtils.smoothstep(path, 0.25, 0.5);

      move(
        astronaut,
        state.x * 6 * wake,
        (state.y * 8 - 2) * wake + state.recoil * 16
      );
      astronaut.rotation.z = (state.roll * 0.045 + state.recoil * 0.05) * wake;
    },

    /** Рейс: старт, политна пауза і м'яка посадка на те саме місце. */
    act: () =>
      gsap
        .timeline()
        .fromTo(
          own.uPad,
          { value: 0 },
          { value: 5, duration: 5, ease: 'none' },
          0
        )
        .to(own.uThrust, { value: 0.5, duration: 0.5, ease: 'power2.in' }, 0)
        .to(own.uThrust, { value: 1.25, duration: 0.35 }, 0.75)
        .fromTo(
          own.uLaunch,
          { value: 0 },
          { value: 6, duration: 6, ease: 'none' },
          0.8
        )
        .to(state, { path: 1, duration: FLIGHT_TIME, ease: 'power1.in' }, 0.8)
        .to(state, { recoil: 1, duration: 0.9, ease: 'power2.out' }, 0.9)
        .to(
          state,
          { recoil: 0, duration: 2.6, ease: 'elastic.out(1, 0.6)' },
          1.8
        )
        .to(own.uWarp, { value: 1, duration: 1.1, ease: 'power2.in' }, 0.9)
        .to(own.uWarp, { value: 0, duration: 1.4, ease: 'power2.inOut' }, 2.4)
        // Повертається повільніше, гальмуючи двигуном
        .to(own.uThrust, { value: 0.75, duration: 0.1 }, 3.4)
        .to(state, { path: 0, duration: 2.6, ease: 'power2.out' }, 3.6)
        .fromTo(
          own.uPad,
          { value: 0 },
          { value: 4, duration: 4, ease: 'none', immediateRender: false },
          5.1
        )
        .to(own.uThrust, { value: 0, duration: 0.7, ease: 'power2.in' }, 5.6),
  };
};
