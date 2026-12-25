import { gsap } from 'gsap';
import { MathUtils, Vector2 } from 'three';
import {
  createGround,
  createSky,
  dust,
  lamp,
  moteFragment,
} from './premium-dawn';

/*
 * Create Account: корабель приймає новачків до екіпажу. Сканер з ілюмінатора
 * зчитує одного астронавта, сканер з тарілки — другого. Над кожним спалахує
 * галочка, а тоді обоє злітають, і корабель засвічує всі вікна.
 */
const getLayer = name =>
  new URL(
    `../img/create-account/create-account-layer-${name}.webp`,
    import.meta.url
  ).href;

export const images = {
  sky: getLayer('sky'),
  fleet: getLayer('fleet'),
  ground: getLayer('ground'),
  left: getLayer('left'),
  ship: getLayer('ship'),
  right: getLayer('right'),
};

/** Скільки картини видно на фото create-account-desktop і -mobile. */
export const photos = [
  { media: '(min-width: 768px)', width: 610, height: 691 },
  { media: 'all', width: 691, height: 427.5 },
];
export const detail = 1.085; // пікселів картинки на один піксель картини

const WHOLE = [-15, -50.5, 676, 640.5];
const WIDE = [-190, -170, 850, 760];
const HORIZON = 476.3;
const JET = [333, 494]; // пляма світла від двигунів на планеті
const SHIP_Z = -60;
const SHIP = [333, 330];
const CREW = [
  { name: 'left', area: [165.5, 320.8, 227.2, 448], z: 45, center: [194, 390] },
  {
    name: 'right',
    area: [440.1, 321.7, 503.7, 473.8],
    z: 70,
    center: [472, 395],
  },
];

/** Флот летить смугами; коли екіпаж прийнято, кораблі салютують вогнями. */
const fleetFragment = {
  head: 'uniform float uLit;',
  body: /* glsl */ `
    vec4 row = vec4(point.y);
    float lane = dot(step(vec4(125.0, 184.0, 206.0, 234.0), row), vec4(1.0));
    lane += dot(step(vec4(252.0, 278.0, 312.0, 341.0), row), vec4(1.0));
    float way = mod(lane, 2.0) * 2.0 - 1.0;
    float shift = way * sin(uTime * (0.08 + 0.05 * hash(vec2(lane, 8.0)))) * 30.0;
    vec2 place = point + vec2(shift, 1.5 * sin(uTime * 0.8 + lane)) * uWake;
    color = layer(place) * within(place);
    float flash = pow(0.5 + 0.5 * sin(uTime * 9.0 + lane * 2.0), 4.0) * uLit;
    color.rgb += (color.rgb * 1.4 + vec3(0.24, 0.15, 0.07) * color.a) * flash;
    color.rgb = min(color.rgb, vec3(color.a));
  `,
};

const shipFragment = {
  head: /* glsl */ `
    uniform float uThrust;
    uniform float uLit;
    uniform vec2 uBeams; // сканери: з ілюмінатора й з тарілки
    ${lamp}
  `,
  body: /* glsl */ `
    color = layer(point);
    vec3 paint = color.rgb;
    vec2 eye = point - vec2(270.4, 341.0);
    float window = lamp(eye, 11.0, 0.3)
      + lamp(point - vec2(304.3, 330.6), 11.0, 0.4)
      + lamp(point - vec2(285.2, 277.3), 6.0, 0.65)
      + lamp(point - vec2(323.7, 241.5), 6.0, 0.9);
    float cabin = lamp((point - vec2(330.0, 327.0)) * vec2(0.6, 1.0), 16.0, 0.5);
    vec3 add = vec3(0.45, 0.8, 1.0) * window * 0.55 * uWake;
    add += paint * vec3(1.5, 0.95, 0.6) * cabin * uWake;
    add += vec3(0.35, 0.85, 1.0) * glow(eye, 15.0) * uBeams.x;
    add += vec3(0.35, 0.85, 1.0) * glow(point - vec2(416.0, 342.0), 13.0) * uBeams.y;

    // Двигуни підсвічують днище, зоря — правий бік
    float under = smoothstep(385.0, 450.0, point.y);
    add += (paint + 0.08) * vec3(1.6, 0.8, 0.4) * under * uThrust * 0.75;
    float side = blur(point + vec2(5.0, -4.0), 2.5).a;
    add += vec3(1.0, 0.42, 0.16) * (1.0 - smoothstep(0.35, 0.95, side)) * (0.22 + 0.1 * sin(uTime * 1.7)) * uWake;

    color.rgb = min(color.rgb + add * (1.0 - 0.7 * color.rgb) * color.a, vec3(color.a));
  `,
};

/** Світло й тремтіння повітря під днищем. */
const plumeFragment = {
  head: 'uniform float uThrust;',
  body: /* glsl */ `
    vec2 offset = point - vec2(333.0, 440.0);
    float stream = billow(vec2(offset.x / 90.0, offset.y / 210.0 - uTime * 0.6), 0.0);
    float wide = 26.0 + offset.y * 0.5;
    float body = exp(-offset.x * offset.x / (wide * wide)) * smoothstep(-6.0, 12.0, offset.y);
    float fall = exp(-max(offset.y, 0.0) / (12.0 + 26.0 * uThrust));
    color.rgb = vec3(1.0, 0.56, 0.24) * body * fall * (0.35 + 0.9 * stream) * uThrust * 0.6 * uWake;
  `,
};

/** Іскри, що сиплються з механізмів під днищем. */
const sparkVertex = {
  head: /* glsl */ `
    uniform float uThrust;

    vec3 way(float time) {
      vec2 from = seed.x < 0.4 ? vec2(296.0, 434.0) : seed.x < 0.75 ? vec2(338.0, 448.0) : vec2(374.0, 418.0);
      vec2 speed = vec2((seed.z - 0.5) * 58.0, -30.0 * seed.w);
      return toScene(from + speed * time + vec2(0.0, 62.0 * time * time), ${SHIP_Z.toFixed(
        1
      )} + 20.0);
    }
  `,
  body: /* glsl */ `
    // Кожне місце іскрить спалахами, а не рівним дощем
    float time = fract(uTime * 0.42 + floor(seed.x * 9.0) * 0.37) * 2.4 - seed.y * 0.55;
    float life = time / mix(0.7, 1.5, seed.w);
    streak(way(max(time - 0.035, 0.0)), way(time), mix(0.5, 1.0, seed.z));
    vAlpha = step(0.0, time) * smoothstep(1.0, 0.5, life) * uWake;
  `,
};

const sparkFragment = {
  body: /* glsl */ `
    float body = exp(-dot(vShape, vShape) * 2.4);
    color.rgb = mix(vec3(1.0, 0.5, 0.16), vec3(1.0, 0.9, 0.7), body) * body;
  `,
};

/** Астронавт ширяє: ноги відстають від тіла. */
const crewVertex = {
  head: 'uniform float uLift;',
  body: /* glsl */ `
    float low = smoothstep(385.0, 460.0, photo.y) * uWake;
    point.x += low * (sin(uTime * 1.3 + photo.x * 0.01) * 3.4 - uLift * 5.0);
  `,
};

const crewFragment = {
  head: /* glsl */ `
    uniform float uScan; // висота лінії сканера на картині
    uniform float uBeam;
    uniform float uJoin; // 1 — щойно зараховано
    uniform float uFacing; // з якого боку корабель: 1 — праворуч
  `,
  body: /* glsl */ `
    float depth = blur(point, 3.3).a;
    color = layer(point + uView * vec2(4.0, 2.5) * depth);

    // Там, де вже пройшла лінія, на скафандрі лишається світна сітка
    vec3 laser = vec3(0.35, 0.86, 1.0);
    float line = exp(-pow((point.y - uScan) / 2.6, 2.0));
    float done = smoothstep(uScan + 1.0, uScan - 3.0, point.y);
    vec2 mesh = smoothstep(0.72, 1.0, sin(point * 1.7));
    float net = max(mesh.x, mesh.y);
    vec3 add = laser * (line * 1.2 + done * (0.12 + 0.4 * net)) * uBeam;

    float body = blur(point + vec2(uFacing * 4.0, 1.0), 2.1).a;
    float edge = 1.0 - smoothstep(0.35, 0.95, body);
    add += vec3(1.0, 0.6, 0.3) * edge * (0.25 * uWake + uJoin * 0.9);
    add += laser * edge * uBeam * 0.4;
    // Там, де край напівпрозорий, світла менше: інакше видно сходинки
    add *= (1.0 - 0.6 * color.rgb) * color.a * smoothstep(0.35, 1.0, color.a);
    color.rgb = min(color.rgb + add, vec3(color.a));
    // Пляма під ногами правого лишається на планеті, а не злітає з ним
    color *= 1.0 - uWake * step(467.0, point.y);
  `,
};

/** Віяла сканерів, галочки й кола під ногами: усе, що малює голограма. */
const hologramFragment = {
  head: /* glsl */ `
    uniform vec2 uBeams;
    uniform vec2 uLines; // висота лінії в кожному віялі: 0 — голова, 1 — ноги
    uniform vec2 uTicks; // 0…1 — галочка малює себе
    uniform vec2 uGlows; // яскравість галочок
    uniform vec2 uRings;
    uniform vec2 uShipShift;
    uniform vec2 uCrewShifts[2];

    // Віяло від точки from до відрізка від top до bottom на відстані farX
    float fan(vec2 point, vec2 from, float farX, float top, float bottom, float line) {
      float along = (point.x - from.x) / (farX - from.x);
      vec2 edge = mix(from.yy, vec2(top, bottom), along);
      float inside = smoothstep(-1.2, 1.2, point.y - edge.x) * smoothstep(-1.2, 1.2, edge.y - point.y);
      float place = (point.y - edge.x) / max(edge.y - edge.x, 0.5);
      float sweep = exp(-pow((place - line) * (4.0 + 22.0 * along), 2.0));
      float grid = 0.6 + 0.4 * sin(place * 90.0) * step(0.2, along);
      float body = 0.1 * grid + 0.75 * sweep + 0.25 * exp(-along * 9.0);
      return inside * body * step(0.0, along) * smoothstep(1.2, 0.96, along);
    }

    float segment(vec2 point, vec2 from, vec2 to) {
      vec2 way = to - from;
      float place = clamp(dot(point - from, way) / dot(way, way), 0.0, 1.0);
      return length(point - from - way * place);
    }

    // Коло й галочка креслять себе одним рухом
    float tick(vec2 point, float draw) {
      float turn = fract(atan(point.x, -point.y) / (2.0 * PI));
      float gap = abs(length(point) - 12.5) + step(min(draw * 1.6, 1.0), turn) * 9.0;
      vec2 corner = vec2(-1.7, 4.4);
      float hook = clamp(draw * 5.0 - 3.0, 0.0, 1.0);
      float stroke = clamp(draw * 5.0 - 4.0, 0.0, 1.0);
      if (hook > 0.0) gap = min(gap, segment(point, vec2(-5.8, 0.4), mix(vec2(-5.8, 0.4), corner, hook)));
      if (stroke > 0.0) gap = min(gap, segment(point, corner, mix(corner, vec2(6.2, -4.4), stroke)));
      return smoothstep(1.5, 0.5, gap) + 0.42 * exp(-gap * 0.42) * step(0.01, draw);
    }

    // Коло, що розходиться під ногами
    float ripple(vec2 point, float run) {
      float size = length(point * vec2(1.0, 3.6));
      float wave = exp(-pow((size - run * 74.0) / 4.0, 2.0));
      wave += 0.5 * exp(-pow((size - run * 48.0) / 3.0, 2.0));
      return wave * (1.0 - run) * step(0.001, run);
    }
  `,
  body: /* glsl */ `
    if (dot(uBeams + uGlows + uRings, vec2(1.0)) < 0.002) discard;
    vec2 ship = point - uShipShift - lag(${SHIP_Z.toFixed(1)});
    vec2 left = point - uCrewShifts[0] - lag(${CREW[0].z.toFixed(1)});
    vec2 right = point - uCrewShifts[1] - lag(${CREW[1].z.toFixed(1)});

    float laser = fan(ship, vec2(270.4, 341.0), 194.0, 331.0, 449.0, uLines.x) * uBeams.x;
    laser += fan(ship, vec2(416.0, 342.0), 472.0, 330.0, 474.0, uLines.y) * uBeams.y;
    color.rgb = vec3(0.32, 0.84, 1.0) * laser * (0.88 + 0.12 * sin(uTime * 43.0));

    float join = tick(left - vec2(192.0, 304.0), uTicks.x) * uGlows.x;
    join += tick(right - vec2(473.0, 304.0), uTicks.y) * uGlows.y;
    color.rgb += vec3(1.0, 0.72, 0.36) * join;

    float rings = ripple(left - vec2(192.0, 446.0), uRings.x);
    rings += ripple(right - vec2(472.0, 468.0), uRings.y);
    color.rgb += vec3(1.0, 0.62, 0.28) * rings * 0.9;
    color.a = min(join, 1.0) * 0.35;
  `,
};

/** Довкола прийнятого до екіпажу здіймається рій іскор. */
const swarmVertex = {
  head: /* glsl */ `
    uniform vec2 uRings;
    varying vec3 vTone;
  `,
  body: /* glsl */ `
    bool isLeft = seed.x < 0.5;
    float run = isLeft ? uRings.x : uRings.y;
    float life = clamp(run * 1.5 - seed.z * 0.5, 0.0, 1.0);
    float angle = seed.w * 6.283 + run * 3.0;
    vec2 place = isLeft ? vec2(192.0, 446.0) : vec2(472.0, 468.0);
    place += vec2(cos(angle) * mix(16.0, 40.0, seed.y), sin(angle) * 9.0 - life * mix(40.0, 170.0, seed.y));
    vAlpha = smoothstep(0.0, 0.1, life) * smoothstep(1.0, 0.45, life) * uWake;
    vTone = vec3(1.0, 0.72, 0.38);
    sprite(toScene(place, isLeft ? 50.0 : 75.0), vec2(mix(2.9, 6.5, seed.z) * uPixel), 0.0);
  `,
};

export const createWorld = stage => {
  const { addLayer, addParticles, addSwing, move } = stage;
  const own = {
    uThrust: { value: 0 },
    uWave: { value: 0 },
    uLit: { value: 0 },
    uDrift: { value: 60 },
    uBeams: { value: new Vector2() },
    uLines: { value: new Vector2() },
    uTicks: { value: new Vector2() },
    uGlows: { value: new Vector2() },
    uRings: { value: new Vector2() },
    uShipShift: { value: new Vector2() },
    uCrewShifts: { value: [new Vector2(), new Vector2()] },
  };
  const state = { thrust: 0.5, hover: 0, roll: 0, rise: 0 };

  addLayer({
    image: 'sky',
    area: WHOLE,
    bounds: WIDE,
    z: -470,
    fragment: createSky({ star: [443, 37.5], horizon: HORIZON }),
  });
  addLayer({
    image: 'fleet',
    area: [105.6, 80.3, 579.2, 358.6],
    bounds: [60, 80.3, 625, 358.6],
    z: -330,
    uniforms: own,
    fragment: fleetFragment,
  });
  addLayer({
    image: 'ground',
    area: [-15, 468.3, 676, 640.5],
    bounds: [-190, 468.3, 850, 760],
    z: y => MathUtils.lerp(-150, 80, MathUtils.smoothstep(y, 474, 660)),
    uniforms: own,
    fragment: createGround({
      horizon: HORIZON,
      bend: 0.000165,
      jet: JET,
      source: JET,
    }),
  });
  addLayer({
    area: [230, 430, 436, 560],
    z: SHIP_Z,
    uniforms: own,
    fragment: plumeFragment,
  });
  const ship = addLayer({
    image: 'ship',
    area: [240.1, 197.4, 426.3, 459],
    z: SHIP_Z,
    center: SHIP,
    uniforms: own,
    fragment: shipFragment,
  });
  addParticles({
    count: 72,
    uniforms: own,
    vertex: sparkVertex,
    fragment: sparkFragment,
  });

  const crew = CREW.map(({ name, ...place }, index) => {
    const person = {
      swing: 0,
      uniforms: {
        uScan: { value: 0 },
        uBeam: { value: 0 },
        uJoin: { value: 0 },
        uLift: { value: 0 },
        uFacing: { value: index ? -1 : 1 },
      },
    };
    person.layer = addLayer({
      image: name,
      ...place,
      columns: 4,
      rows: 16,
      uniforms: person.uniforms,
      vertex: crewVertex,
      fragment: crewFragment,
    });
    addSwing(person, 'swing', 3.2 + index * 0.6);
    return person;
  });

  addLayer({
    area: [130, 235, 540, 505],
    z: 0,
    uniforms: own,
    fragment: hologramFragment,
  });
  addParticles({ ...dust, uniforms: own });
  addParticles({
    count: 90,
    uniforms: own,
    vertex: swarmVertex,
    fragment: moteFragment,
  });

  addSwing(state, 'hover', 3.9);
  addSwing(state, 'roll', 5.6);

  /** Прийом одного астронавта: сканування згори донизу, галочка, коло. */
  const checkIn = (index, start) => {
    const axis = index ? 'y' : 'x';
    const { uniforms } = crew[index];
    return gsap
      .timeline()
      .set([own.uTicks.value, own.uRings.value], { [axis]: 0 }, 0)
      .set(own.uGlows.value, { [axis]: 1 }, 0)
      .fromTo(own.uLines.value, { [axis]: 0 }, { [axis]: 0, duration: 0.01 }, 0)
      .to(own.uBeams.value, { [axis]: 1, duration: 0.3 }, 0)
      .to(
        own.uLines.value,
        { [axis]: 1, duration: 1.25, ease: 'sine.inOut' },
        0.25
      )
      .to(own.uBeams.value, { [axis]: 0, duration: 0.35 }, 1.5)
      .to(
        own.uTicks.value,
        { [axis]: 1, duration: 0.75, ease: 'power1.inOut' },
        1.45
      )
      .to(uniforms.uJoin, { value: 1, duration: 0.25 }, 1.5)
      .to(
        own.uRings.value,
        { [axis]: 1, duration: 1.7, ease: 'power2.out' },
        1.5
      )
      .to(uniforms.uJoin, { value: 0, duration: 1.8 }, 2.2)
      .set(own.uRings.value, { [axis]: 0 }, 3.3)
      .to(own.uGlows.value, { [axis]: 0, duration: 0.6 }, 4.9 - start);
  };

  return {
    approach: { x: -58, y: -22 },

    update(delta, wake) {
      const { uBeams, uLines } = own;
      own.uThrust.value = state.thrust * wake;
      own.uDrift.value += delta * wake * (1 + own.uWave.value * 2);

      const height = (state.hover * 5 + 4 + state.rise * 13) * wake;
      own.uShipShift.value.set(state.roll * 2 * wake, -height);
      move(ship, own.uShipShift.value.x, own.uShipShift.value.y);
      ship.rotation.z = state.roll * 0.016 * wake;

      crew.forEach(({ swing, layer, uniforms }, index) => {
        const side = index ? 1 : -1;
        const shift = own.uCrewShifts.value[index];
        const lift = state.rise * wake;
        shift.set(
          (state.roll * 2.5 * side + lift * 5 * side) * wake,
          (swing * 5 - lift * 27) * wake
        );
        move(layer, shift.x, shift.y);
        layer.rotation.z = (swing * 0.035 * side - lift * 0.1 * side) * wake;
        uniforms.uLift.value = lift * side;
        uniforms.uBeam.value = index ? uBeams.value.y : uBeams.value.x;
        const line = index ? uLines.value.y : uLines.value.x;
        uniforms.uScan.value = index
          ? MathUtils.lerp(330, 474, line)
          : MathUtils.lerp(331, 449, line);
      });
    },

    /** Прийом до екіпажу: обох зчитано, зараховано, і корабель салютує. */
    act: () =>
      gsap
        .timeline()
        .to(state, { thrust: 0.28, duration: 0.6 }, 0)
        .add(checkIn(0, 0), 0)
        .add(checkIn(1, 1.55), 1.55)
        .to(own.uLit, { value: 1, duration: 1.1, ease: 'power1.inOut' }, 3.3)
        .to(state, { thrust: 1.5, duration: 0.7, ease: 'power2.out' }, 3.4)
        .to(state, { rise: 1, duration: 1.4, ease: 'back.out(1.6)' }, 3.4)
        .fromTo(
          own.uWave,
          { value: 0 },
          { value: 1, duration: 2.1, ease: 'power1.out' },
          3.5
        )
        .set(own.uWave, { value: 0 }, 5.7)
        .to(own.uLit, { value: 0, duration: 1.8 }, 5)
        .to(state, { rise: 0, duration: 2.1, ease: 'sine.inOut' }, 4.9)
        .to(state, { thrust: 0.5, duration: 1.8, ease: 'sine.inOut' }, 5),
  };
};
