import { gsap } from 'gsap';
import { MathUtils, PlaneGeometry } from 'three';
import { createParticles } from './premium-stage';

/*
 * Вітер далекої планети: ходить хвилями по червоній траві, підхоплює листя й
 * колише полярне сяйво. Корабель знаходить дитину променем і вітається.
 */
export const images = {
  sky: new URL('../img/premium/distant-galaxy-sky.webp', import.meta.url).href,
  comets: new URL('../img/premium/distant-galaxy-comets.webp', import.meta.url)
    .href,
  ship: new URL('../img/premium/distant-galaxy-ship.webp', import.meta.url)
    .href,
  ground: new URL('../img/premium/distant-galaxy-ground.webp', import.meta.url)
    .href,
  kid: new URL('../img/premium/distant-galaxy-kid.webp', import.meta.url).href,
};

export const detail = 2; // пікселів картинки на один піксель картини

const SHIP_Z = -170;
const KID_X = 235;

const skyFragment = {
  head: /* glsl */ `
    uniform float uGust;

    // Завіса полярного сяйва: рівний низ, а вгору — промені різної висоти
    float curtain(vec2 point, float shift, float base) {
      float x = point.x / 660.0;
      float sway = billow(vec2(x * 0.4 + shift, shift * 2.0), uTime * 0.01);
      float height = base + (sway - 0.5) * 230.0 - point.y;
      float ray = billow(vec2(x * 2.6 + shift * 3.0 + sway * 0.6, shift), uTime * 0.02);
      float fall = exp(-max(height, 0.0) / (34.0 + 130.0 * ray * ray));
      return smoothstep(-10.0, 16.0, height) * fall * (0.15 + ray);
    }
  `,
  body: /* glsl */ `
    color = layer(point);
    color.rgb *= twinkle(point, color);
    vec3 aurora = vec3(0.1, 0.95, 0.62) * curtain(point, 0.13, 270.0)
      + vec3(0.16, 0.62, 0.95) * curtain(point, 0.57, 190.0)
      + vec3(0.62, 0.3, 0.9) * curtain(point, 0.83, 120.0) * 0.6;
    color.rgb += aurora * (0.42 + uGust * 0.5) * uWake;
    color.rgb += grain();
    color.a = 1.0;
  `,
};

const groundFragment = {
  head: /* glsl */ `
    uniform float uGust;
    uniform float uBeam;
    uniform float uAim;
    uniform float uWind;
  `,
  body: /* glsl */ `
    point = extend(point, 0.00023);
    float land = point.y - 474.0 - 0.00023 * pow(point.x - 330.0, 2.0);
    float deep = smoothstep(4.0, 60.0, land);
    float wave = billow(vec2(point.x / 460.0 - uWind, land / 210.0), 0.0) - 0.5;
    point.x += wave * (7.0 + 16.0 * uGust) * deep * uWake;
    color = layer(point);

    // Хвилі світла на траві: лише там, де вона руда
    float red = smoothstep(0.02, 0.3, color.r - color.b);
    color.rgb *= 1.0 + wave * (1.1 + uGust) * red * uWake;
    vec2 spot = (point - vec2(uAim, 492.0)) * vec2(1.0, 3.6);
    color.rgb += vec3(0.75, 0.95, 0.82) * glow(spot, 58.0) * uBeam * color.a * (0.35 + color.r);
    color.rgb *= 1.0 - 0.7 * smoothstep(586.0, 640.0, point.y);
  `,
};

const shipFragment = {
  head: 'uniform float uBeam;',
  body: /* glsl */ `
    color = layer(point);
    float lens = glow(point - vec2(308.0, 353.0), 15.0) * (0.25 + 0.2 * sin(uTime * 2.0) + uBeam);
    float cabin = glow(point - vec2(223.0, 252.0), 26.0) * (0.6 + 0.4 * sin(uTime * 0.9));
    float signal = glow(point - vec2(325.0, 217.0), 9.0) * pow(0.5 + 0.5 * sin(uTime * 2.7), 6.0);
    float tail = glow(point - vec2(509.0, 292.0), 7.0) * pow(0.5 + 0.5 * sin(uTime * 2.7 + 2.0), 6.0);
    color.rgb += (vec3(0.9, 1.0, 0.85) * lens + vec3(1.0, 0.75, 0.35) * cabin * 0.4) * color.a * 0.8 * uWake;
    color.rgb += vec3(1.0, 0.22, 0.4) * (signal + tail) * 0.9 * uWake;
  `,
};

/** Прожектор із лінзи під днищем. */
const beamFragment = {
  head: /* glsl */ `
    uniform float uBeam;
    uniform float uAim;
  `,
  body: /* glsl */ `
    vec2 lamp = vec2(308.0, 357.0);
    vec2 axis = vec2(uAim, 492.0) - lamp;
    vec2 way = normalize(axis);
    vec2 offset = point - lamp;
    float along = dot(offset, way) / length(axis);
    float width = mix(7.0, 50.0, along);
    float cone = smoothstep(width, width * 0.35, abs(dot(offset, vec2(-way.y, way.x))));
    cone *= smoothstep(-0.02, 0.05, along) * smoothstep(1.04, 0.86, along);
    float dust = 0.45 + 0.8 * billow(point / 190.0, uTime * 0.03);
    color.rgb = vec3(0.72, 1.0, 0.86) * cone * dust * (1.0 - along * 0.6) * uBeam * 0.48;
  `,
};

const kidVertex = {
  head: 'uniform float uGust;',
  body: /* glsl */ `
    // Вітер смикає плащ: що нижче, то дужче
    float loose = smoothstep(408.0, 446.0, photo.y) * smoothstep(474.0, 452.0, photo.y);
    float flap = sin(uTime * 4.2 - photo.y * 0.16) + 0.5 * sin(uTime * 7.1 + photo.x * 0.2);
    point.x += loose * flap * (1.3 + uGust * 3.0) * uWake;
    point.x += loose * uGust * 7.0;
  `,
};

/** Трава перед глядачем: кожна стеблина гнеться від вітру й від курсора. */
const bladeVertex = {
  head: /* glsl */ `
    uniform float uGust;
    uniform float uWind;
    varying float vSide;
  `,
  body: /* glsl */ `
    float rise = position.y + 0.5;
    vec2 root = vec2(mix(-60.0, 720.0, seed.x) + seed.w * 6.0, mix(528.0, 632.0, seed.y * seed.y));
    root.y += 0.00023 * pow(root.x - 330.0, 2.0);
    float z = mix(-20.0, 190.0, seed.y);
    float tall = mix(24.0, 60.0, seed.z) * uWake;
    float wind = billow(vec2(root.x / 460.0 - uWind, 0.2), 0.0) - 0.36;
    float bend = wind * (1.1 + uGust * 1.9) + (seed.w - 0.5) * 0.5;

    vec2 away = root - vec2(0.0, tall * 0.6) - uCursor;
    bend += sign(away.x) * smoothstep(80.0, 10.0, length(away)) * 1.2;

    vec3 place = toScene(root, z);
    place.x += bend * rise * rise * tall + position.x * 5.2 * (1.0 - rise * 0.92);
    place.y += rise * tall * (1.0 - 0.28 * min(bend * bend, 1.6) * rise);
    vSide = smoothstep(430.0, 60.0, root.x) * (0.6 + 0.8 * wind);
    show(z, projectionMatrix * modelViewMatrix * vec4(place, 1.0));
    vOpen = 0.0;
  `,
};

const bladeFragment = {
  head: 'varying float vSide;',
  body: /* glsl */ `
    float rise = vShape.y * 0.5 + 0.5;
    vec3 dark = mix(vec3(0.05, 0.03, 0.07), vec3(0.16, 0.03, 0.03), vSide);
    vec3 lit = mix(vec3(0.2, 0.1, 0.2), vec3(0.93, 0.33, 0.12), vSide);
    vec3 tone = mix(dark, lit, rise * mix(rise, 1.0, vSide)) * mix(0.75, 1.25, vSeed.w);
    color = vec4(tone, 1.0) * smoothstep(1.0, 0.6, abs(vShape.x));
  `,
};

/** Червоне листя, що його несе вітер — праворуч і за рамку. */
const leafVertex = {
  head: /* glsl */ `
    uniform float uFlow;
    uniform float uGust;
  `,
  body: /* glsl */ `
    float life = fract(uFlow * mix(0.65, 1.25, seed.z) + seed.x);
    float z = mix(-120.0, 300.0, seed.y);
    vec2 place = vec2(mix(-150.0, 830.0, life), mix(535.0, 330.0, seed.w));
    place.y -= life * mix(20.0, 190.0, seed.z);
    place.y += sin(uTime * 1.3 + seed.w * 40.0) * 13.0 + sin(life * 9.0 + seed.y * 30.0) * 17.0;
    vec3 center = toScene(place, z);
    float flip = cos(uTime * mix(2.0, 5.0, seed.w) + seed.x * 40.0);
    sprite(center, vec2(mix(4.0, 7.6, seed.w), mix(1.1, 2.8, abs(flip))), uTime * mix(0.6, 2.0, seed.z) + seed.y * 30.0);
    float isShown = step(fract(seed.w * 9.7), 0.4 + uGust);
    vAlpha = isShown * smoothstep(0.0, 0.06, life) * smoothstep(1.0, 0.92, life) * uWake;
  `,
};

const leafFragment = {
  body: /* glsl */ `
    float body = smoothstep(1.0, 0.75, length(vec2(vShape.x, vShape.y / (1.0 - 0.55 * vShape.x * vShape.x))));
    vec3 tone = mix(vec3(0.72, 0.13, 0.08), vec3(1.0, 0.5, 0.2), vSeed.z);
    color = vec4(tone, 1.0) * body;
  `,
};

/** Комети з-поза корабля: найближчі пролітають повз рамку. */
const cometVertex = {
  head: /* glsl */ `
    uniform float uComets;

    vec3 way(float time) {
      vec3 from = toScene(vec2(mix(-60.0, 420.0, seed.w), mix(-60.0, 40.0, seed.y)), -430.0);
      vec3 to = from + vec3(760.0, mix(-300.0, -140.0, seed.z), mix(300.0, 760.0, seed.y));
      return mix(from, to, time);
    }
  `,
  body: /* glsl */ `
    float life = clamp(uComets * 1.5 - seed.x * 0.5, 0.0, 1.0);
    streak(way(max(life - 0.16, 0.0)), way(life), mix(2.4, 4.4, seed.z));
    vAlpha = smoothstep(0.0, 0.1, life) * smoothstep(1.0, 0.8, life);
  `,
};

const cometFragment = {
  body: /* glsl */ `
    float along = vShape.x * 0.5 + 0.5;
    float across = exp(-vShape.y * vShape.y * mix(9.0, 3.0, along));
    float body = pow(along, 2.2) * smoothstep(1.0, 0.95, along) * across;
    float head = exp(-pow((along - 0.94) * 22.0, 2.0)) * across;
    color.rgb = vec3(0.3, 0.95, 0.85) * body * 0.8 + vec3(0.95, 1.0, 0.95) * head;
    color.a = body * 0.4;
  `,
};

export const createWorld = stage => {
  const { addLayer, addParticles, addSwing, move } = stage;
  const own = {
    uGust: { value: 0 },
    uWind: { value: 0 },
    uFlow: { value: 0 },
    uBeam: { value: 0 },
    uAim: { value: 470 },
    uComets: { value: 0 },
  };
  const state = { gust: 0, beam: 0, lift: 0, float: 0, roll: 0, step: 0 };

  addLayer({
    image: 'sky',
    area: [0, 0, 660, 590],
    bounds: [-150, -120, 810, 710],
    z: -470,
    uniforms: own,
    fragment: skyFragment,
  });
  const comets = addLayer({
    image: 'comets',
    area: [43, 70, 213, 443],
    z: -360,
  });
  addParticles({
    count: 9,
    uniforms: own,
    vertex: cometVertex,
    fragment: cometFragment,
  });
  const ship = addLayer({
    image: 'ship',
    area: [180, 87, 523, 386],
    z: SHIP_Z,
    uniforms: own,
    fragment: shipFragment,
  });
  addLayer({
    image: 'ground',
    area: [0, 459, 660, 590],
    bounds: [-150, 459, 810, 700],
    z: y => MathUtils.lerp(-140, 90, MathUtils.smoothstep(y, 472, 615)),
    uniforms: own,
    fragment: groundFragment,
  });
  addLayer({
    area: [150, 340, 560, 510],
    z: -120,
    uniforms: own,
    fragment: beamFragment,
  });
  const kid = addLayer({
    image: 'kid',
    area: [212, 388, 258, 483],
    z: -100,
    center: [KID_X, 430],
    columns: 4,
    rows: 18,
    uniforms: own,
    vertex: kidVertex,
  });
  addParticles({
    geometry: createParticles(190, new PlaneGeometry(1, 1, 1, 5)),
    uniforms: own,
    vertex: bladeVertex,
    fragment: bladeFragment,
  });
  addParticles({
    count: 44,
    uniforms: own,
    vertex: leafVertex,
    fragment: leafFragment,
  });

  addSwing(state, 'float', 4.8);
  addSwing(state, 'roll', 7.1);
  addSwing(state, 'step', 1.3);

  return {
    approach: { x: -88, y: -24 },

    update(delta, wake) {
      own.uGust.value = state.gust;
      own.uBeam.value = state.beam * wake;
      own.uWind.value += delta * wake * (0.07 + state.gust * 0.26);
      own.uFlow.value += delta * wake * (0.085 + state.gust * 0.3);

      move(ship, state.roll * 7 * wake, state.float * 8 * wake);
      ship.rotation.z = state.roll * 0.012 * wake;
      move(comets, state.roll * 9 * wake, state.float * -5 * wake);
      move(
        kid,
        state.gust * 2 * wake,
        (Math.abs(state.step) * -1.4 * (1 - state.lift) - state.lift * 30) *
          wake
      );
      kid.rotation.z =
        (state.gust * -0.05 + state.lift * state.roll * 0.12) * wake;
    },

    /** Порив вітру, комети, а потім корабель підносить дитину в промені. */
    act: () =>
      gsap
        .timeline()
        .to(state, { gust: 1, duration: 1, ease: 'power2.out' }, 0)
        .fromTo(
          own.uComets,
          { value: 0 },
          { value: 1, duration: 3.2, ease: 'none' },
          0.2
        )
        .to(state, { beam: 1, duration: 0.5, ease: 'power2.out' }, 0.6)
        .fromTo(
          own.uAim,
          { value: 470 },
          { value: KID_X, duration: 1.7, ease: 'power2.inOut' },
          0.7
        )
        .to(state, { lift: 1, duration: 1.6, ease: 'power2.inOut' }, 2.2)
        .to(state, { gust: 0, duration: 2.4, ease: 'power2.inOut' }, 2)
        .to(state, { lift: 0, duration: 1.5, ease: 'power2.inOut' }, 4.3)
        .to(state, { beam: 0, duration: 0.8, ease: 'power2.in' }, 5.6),
  };
};
