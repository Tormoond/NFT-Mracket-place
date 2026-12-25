import { gsap } from 'gsap';
import { MathUtils, PlaneGeometry, Vector2, Vector3 } from 'three';
import { createGround, createSky, dust, lamp } from './premium-dawn';
import { createParticles } from './premium-stage';

/*
 * Connect Wallet: робот під'єднується до мережі. Рука й ліхтар тягнуть промені
 * до кораблів, тросом на планету біжить імпульс, а кораблі надсилають монети.
 * Вони кружляють довкола робота й пірнають у його люк.
 */
const getLayer = name =>
  new URL(
    `../img/connect-wallet/connect-wallet-layer-${name}.webp`,
    import.meta.url
  ).href;

export const images = {
  sky: getLayer('sky'),
  fleet: getLayer('fleet'),
  ground: getLayer('ground'),
  robot: getLayer('robot'),
};

/** Скільки картини видно на фото connect-wallet-desktop і -mobile. */
export const photos = [
  { media: '(min-width: 768px)', width: 610, height: 642 },
  { media: 'all', width: 642, height: 397 },
];
export const detail = 1.168; // пікселів картинки на один піксель картини

const WHOLE = [9.4, -26, 651.4, 616];
const WIDE = [-180, -150, 840, 740];
const HORIZON = 458.5;
const FLEET_Z = -330;
const ROBOT_Z = -20;
const ROBOT = [330, 335]; // довкола цієї точки він хитається
const EYE = [332.1, 241.1];
const HATCH = [343.2, 327.5];
const ANCHOR = [205.4, 462.8]; // тут трос торкається планети
const COINS = 12;
const COIN_SPEED = 1.75;

/*
 * Три промені й трос: звідки на роботі вони виходять, як вигинаються, куди
 * ведуть і на якій глибині закінчуються.
 */
const LINKS = [
  { from: [172, 322.4], bend: [118, 332], to: [128.3, 391], z: FLEET_Z },
  { from: [389.4, 316.4], bend: [446, 322], to: [475, 256], z: FLEET_Z },
  { from: [172, 322.4], bend: [88, 296], to: [27, 128], z: FLEET_Z },
  { from: [248.2, 385.7], bend: [221.1, 422.2], to: ANCHOR, z: -149 },
];

/** Кораблі дрейфують, кожна смуга по-своєму; ті, що на зв'язку, спалахують. */
const fleetFragment = {
  head: /* glsl */ `
    uniform vec2 uShips[3];
    uniform vec3 uHits;
  `,
  body: /* glsl */ `
    vec4 row = vec4(point.y);
    float lane = dot(step(vec4(140.0, 187.0, 210.0, 238.0), row), vec4(1.0));
    lane += dot(step(vec4(274.0, 285.5, 330.0, 378.0), row), vec4(1.0));
    vec2 shift = vec2(sin(uTime * (0.1 + 0.07 * hash(vec2(lane, 8.0))) + lane) - sin(lane), 0.0) * 14.0 * uWake;
    float hit = 0.0;
    if (lane < 0.5) { shift = uShips[2]; hit = uHits.z; }
    if (lane == 4.0) { shift = uShips[1]; hit = uHits.y; }
    if (lane == 6.0) shift = vec2(0.0);
    if (lane > 7.5) { shift = uShips[0]; hit = uHits.x; }
    vec2 place = point - shift;
    color = layer(place) * within(place);
    color.rgb = min(color.rgb * (1.0 + 2.2 * hit), vec3(color.a));
  `,
};

/** Уламки, що згоряють в атмосфері. */
const emberVertex = {
  body: /* glsl */ `
    float run = uTime * mix(0.07, 0.13, seed.z) + seed.w;
    float life = fract(run);
    float depth = mix(-430.0, -300.0, seed.y);
    vec2 from = vec2(mix(60.0, 640.0, fract(seed.x + floor(run) * 0.37)), mix(40.0, 170.0, seed.y));
    vec2 way = vec2(-50.0, 300.0) * mix(0.8, 1.2, seed.z);
    vec2 head = from + way * life;
    streak(toScene(head - way * 0.16 * smoothstep(0.0, 0.5, life), depth), toScene(head, depth), mix(1.1, 2.1, seed.z));
    vAlpha = smoothstep(0.03, 0.3, life) * smoothstep(1.0, 0.72, life) * uWake;
  `,
};

const emberFragment = {
  body: /* glsl */ `
    float along = vShape.x * 0.5 + 0.5;
    float body = exp(-vShape.y * vShape.y * 3.2);
    float head = exp(-pow((along - 0.94) * 11.0, 2.0));
    color.rgb = vec3(1.0, 0.5, 0.2) * body * (pow(along, 3.0) * 0.5 + head);
    color.rgb += vec3(0.7, 0.6, 0.4) * body * head * (0.6 + 0.4 * sin(uTime * 31.0 + vSeed.w * 90.0));
  `,
};

/** Дуга від робота до корабля або планети; place: 0 — робот, 1 — інший край. */
const link = /* glsl */ `
  uniform vec3 uFrom[4]; // x, y на картині та глибина
  uniform vec3 uBend[4];
  uniform vec3 uTo[4];
  varying float vLink;

  vec3 link(int index, float place) {
    vec3 from = toScene(uFrom[index].xy, uFrom[index].z);
    vec3 bend = toScene(uBend[index].xy, uBend[index].z);
    vec3 to = toScene(uTo[index].xy, uTo[index].z);
    return mix(mix(from, bend, place), mix(bend, to, place), place);
  }
`;

const beamVertex = {
  head: link,
  body: /* glsl */ `
    vLink = float(gl_InstanceID);
    float place = vShape.x * 0.5 + 0.5;
    vec4 here = projectionMatrix * modelViewMatrix * vec4(link(gl_InstanceID, place), 1.0);
    vec4 next = projectionMatrix * modelViewMatrix * vec4(link(gl_InstanceID, place + 0.01), 1.0);
    vec2 stretch = vec2(uAspect, 1.0);
    vec2 way = normalize((next.xy / next.w - here.xy / here.w) * stretch);
    float width = gl_InstanceID == 3 ? max(1.2, uPixel) : 8.0;
    here.xy += vec2(-way.y, way.x) / stretch * vShape.y * width * projectionMatrix[1][1];
    show(0.0, here);
  `,
};

const beamFragment = {
  head: /* glsl */ `
    uniform vec3 uLinks; // наскільки вже накреслено кожен промінь
    uniform float uSignal;
    uniform float uPulse;
    varying float vLink;
  `,
  body: /* glsl */ `
    float along = vShape.x * 0.5 + 0.5;
    if (vLink > 2.5) {
      // Трос — темна нитка, якою до планети біжать вогники
      float thread = smoothstep(1.0, 0.35, abs(vShape.y));
      float spark = exp(-pow((along - fract(uTime * 0.4) * 1.3) * 15.0, 2.0)) * 0.8 * uWake;
      spark += exp(-pow((along - uPulse * 1.4 + 0.2) * 6.0, 2.0)) * step(0.001, uPulse) * 2.0;
      color = vec4(vec3(0.23, 0.16, 0.14), 1.0) * thread * 0.9;
      color.rgb += vec3(1.0, 0.72, 0.36) * thread * spark;
    } else {
      float drawn = vLink < 0.5 ? uLinks.x : vLink < 1.5 ? uLinks.y : uLinks.z;
      float body = smoothstep(drawn + 0.004, drawn - 0.02, along) * step(0.001, drawn);
      float head = exp(-pow((along - drawn) * 22.0, 2.0)) * step(0.001, drawn) * (1.0 - smoothstep(0.9, 1.0, drawn));
      // Дані течуть від кораблів до робота
      float data = pow(0.5 + 0.5 * sin(along * 44.0 + uTime * 12.0), 5.0);
      float core = exp(-vShape.y * vShape.y * 34.0);
      float halo = exp(-vShape.y * vShape.y * 4.5) * 0.24;
      float light = core * (0.5 + data) + halo * (0.6 + data);
      color.rgb = vec3(0.35, 0.86, 1.0) * (light * body + (core + halo) * head * 2.0) * uSignal;
    }
  `,
};

/** Вузол мережі: коло, що розходиться від корабля, коли до нього дійшов промінь. */
const nodeVertex = {
  head: link,
  body: /* glsl */ `
    vLink = float(gl_InstanceID);
    sprite(toScene(uTo[gl_InstanceID].xy, uTo[gl_InstanceID].z), vec2(74.0), 0.0);
  `,
};

const nodeFragment = {
  head: /* glsl */ `
    uniform vec3 uHits;
    uniform vec3 uLinks;
    uniform float uSignal;
    varying float vLink;
  `,
  body: /* glsl */ `
    float hit = vLink < 0.5 ? uHits.x : vLink < 1.5 ? uHits.y : uHits.z;
    float drawn = vLink < 0.5 ? uLinks.x : vLink < 1.5 ? uLinks.y : uLinks.z;
    float gap = length(vShape);
    float wave = exp(-pow((gap - (1.0 - hit) * 0.9) * 17.0, 2.0)) * hit;
    float steady = exp(-pow((gap - 0.34) * 26.0, 2.0)) * step(0.5, fract(atan(vShape.y, vShape.x) * 4.0 / PI + uTime * 0.7));
    float node = smoothstep(0.98, 1.0, drawn) * uSignal;
    color.rgb = vec3(0.35, 0.86, 1.0) * (wave + (steady * 0.5 + exp(-gap * gap * 60.0) * 0.8) * node);
  `,
};

const robotVertex = {
  head: 'uniform float uArm;',
  body: /* glsl */ `
    // Рука хитається від плеча, ноги й дроти відстають від корпуса
    point.y -= smoothstep(252.0, 178.0, photo.x) * uArm;
    float low = smoothstep(395.0, 462.0, photo.y) * uWake;
    point.x += low * sin(uTime * 1.1 + photo.x * 0.012) * 3.2;
  `,
};

const robotFragment = {
  head: /* glsl */ `
    uniform float uThrust;
    uniform float uLit;
    uniform float uFill; // люк приймає монети
    uniform float uBlink; // 1 — око заплющене
    uniform float uJoy; // 1 — око сміється
    uniform vec2 uLook; // куди зсунуто зіницю
    ${lamp}

    vec4 look(vec4 color, vec2 point) {
      const vec2 lens = vec2(19.7, 17.0);
      vec2 eye = vec2(${EYE});
      vec2 place = (point - eye) / lens;
      float far = length(place);
      if (far > 1.0) return color;

      color = layer(point - uLook * (1.0 - far));
      color.rgb += vec3(1.0, 0.5, 0.2) * (1.0 - far * far) * (0.1 + 0.08 * sin(uTime * 1.9) + uLit * 0.45) * uWake;
      // Повіки того ж кольору, що й корпус ліворуч і праворуч від ока
      vec4 left = haze(eye - vec2(1.3, 0.0) * lens, 1.8);
      vec4 right = haze(eye + vec2(1.25, -0.2) * lens, 1.8);
      vec4 shell = mix(left, right, smoothstep(-1.0, 0.6, place.x));
      float open = max(1.0 - uBlink, 0.07);
      float upper = smoothstep(1.06, 0.98, length(vec2(place.x, place.y / open)));
      float lower = 1.1 - uJoy * (1.12 - 0.75 * place.x * place.x);
      float inside = upper * smoothstep(0.05, -0.05, place.y - lower);
      shell.rgb *= 1.0 - 0.3 * exp(-pow((place.y - lower - 0.08) * 9.0, 2.0)) * uJoy;
      return mix(shell, color, mix(1.0, inside, step(0.001, uBlink + uJoy)));
    }
  `,
  body: /* glsl */ `
    float depth = blur(point, 4.3).a;
    color = layer(point + uView * vec2(5.0, 3.0) * depth);
    color = look(color, point + uView * vec2(5.0, 3.0) * depth);
    vec3 paint = color.rgb;

    vec3 add = vec3(0.35, 0.8, 1.0) * lamp(point - vec2(279.9, 313.8), 9.0, 0.2) * (0.8 + 0.2 * sin(uTime * 23.0));
    add += vec3(1.0, 0.72, 0.45) * lamp(point - vec2(389.4, 316.4), 11.0, 0.35);
    add += vec3(1.0, 0.72, 0.45) * lamp(point - vec2(249.9, 289.9), 8.0, 0.5);
    add += vec3(1.0, 0.36, 0.14) * lamp(point - vec2(268.7, 375.5), 9.0, 0.6);
    add += vec3(1.0, 0.7, 0.4) * lamp(point - vec2(302.0, 361.0), 7.0, 0.7);
    add += vec3(1.0, 0.8, 0.6) * lamp(point - vec2(360.3, 415.7), 9.0, 0.85);
    add *= uWake * 0.62;
    vec2 hatch = (point - vec2(${HATCH})) * vec2(1.25, 1.0);
    add += (paint * 2.0 + vec3(1.0, 0.66, 0.26) * 0.8) * glow(hatch, 15.0) * uFill;

    // Двигуни підсвічують днище, зоря — правий бік
    float under = smoothstep(395.0, 455.0, point.y);
    add += (paint + 0.06) * vec3(1.6, 0.8, 0.4) * under * uThrust * 0.6;
    float side = haze(point + vec2(5.0, -5.0), 2.2).a;
    add += vec3(1.0, 0.44, 0.18) * (1.0 - smoothstep(0.35, 0.95, side)) * (0.2 + 0.1 * sin(uTime * 1.7)) * uWake;
    add *= (1.0 - 0.7 * paint) * color.a * smoothstep(0.35, 1.0, color.a);
    color.rgb = min(color.rgb + add, vec3(color.a));
  `,
};

/** Світло довкола робота: заряд на руці й ліхтарі, двигуни, спалах у люку. */
const flareFragment = {
  head: /* glsl */ `
    uniform float uArm;
    uniform float uCharge;
    uniform float uFill;
    uniform float uThrust;

    float star(vec2 offset, float size) {
      vec2 gap = abs(offset);
      float rays = exp(-gap.x * 1.1 - gap.y * 0.13) + exp(-gap.y * 1.1 - gap.x * 0.13);
      return glow(offset, size) + rays * 0.6;
    }

    float jet(vec2 offset) {
      offset.x -= sin(uTime * 1.1 + 3.6) * 3.2 * uWake;
      float flicker = 0.8 + 0.2 * sin(uTime * 37.0 + offset.x);
      float size = 7.0 + 17.0 * uThrust * flicker;
      float wide = 2.2 + max(offset.y, 0.0) * 0.16;
      return exp(-offset.x * offset.x / (wide * wide)) * smoothstep(-3.0, 1.0, offset.y) * exp(-max(offset.y, 0.0) / size * 2.2);
    }
  `,
  body: /* glsl */ `
    float charge = star(point - vec2(171.0, 322.4 + uArm), 6.0) + star(point - vec2(389.4, 316.4), 9.0) * 0.8;
    color.rgb = vec3(0.4, 0.88, 1.0) * charge * uCharge;
    float jets = jet(point - vec2(257.0, 443.0)) + jet(point - vec2(354.5, 459.0)) + jet(point - vec2(363.0, 460.0));
    color.rgb += vec3(1.0, 0.62, 0.3) * jets * uThrust * uWake;
    color.rgb += vec3(1.0, 0.68, 0.3) * glow(point - vec2(${HATCH}), 42.0) * uFill * 0.4;
  `,
};

/** Іскри, що збігаються до руки, поки вона заряджається. */
const gatherVertex = {
  head: /* glsl */ `
    uniform vec3 uFrom[4];
    uniform float uCharge;
  `,
  body: /* glsl */ `
    float life = fract(seed.w + uTime * mix(0.9, 1.6, seed.z));
    float angle = seed.x * 6.283 + life * 1.5;
    vec3 source = seed.y < 0.6 ? uFrom[0] : uFrom[1];
    vec2 place = source.xy + vec2(cos(angle), sin(angle)) * mix(46.0, 2.0, life * life);
    sprite(toScene(place, source.z + 10.0), vec2(mix(1.4, 3.4, seed.z)), 0.0);
    vAlpha = smoothstep(0.0, 0.4, life) * uCharge;
  `,
};

const gatherFragment = {
  body: 'color.rgb = vec3(0.5, 0.9, 1.0) * exp(-dot(vShape, vShape) * 4.0);',
};

/** Монета летить уздовж променя, кружляє довкола робота й пірнає в люк. */
const coinVertex = {
  head: /* glsl */ `
    ${link}
    uniform float uCoins; // секунд від першої монети
    uniform vec2 uHatch;
    varying float vTurn;
  `,
  body: /* glsl */ `
    float index = float(gl_InstanceID);
    float time = uCoins - index * 0.1;
    float fly = smoothstep(0.0, 1.1, time);
    float angle = uCoins * ${COIN_SPEED} + index * 2.0 * PI / ${COINS.toFixed(
    1
  )};
    vec3 middle = toScene(uHatch, ${ROBOT_Z.toFixed(1)});
    vec3 ring = middle + vec3(cos(angle) * 186.0, cos(angle) * 20.0 - sin(angle) * 40.0, sin(angle) * 170.0);
    vec3 center = mix(link(gl_InstanceID % 3, 1.0 - fly), ring, smoothstep(0.5, 1.0, fly));

    // Ті, що позаду робота, перестрибують через нього
    float sink = clamp((uCoins - 3.2 - index * 0.07) / 0.62, 0.0, 1.0);
    float behind = smoothstep(0.3, -0.6, sin(angle));
    vec3 hatch = middle + vec3(0.0, 0.0, 16.0);
    center.xy = mix(center.xy, hatch.xy, sink * sink);
    center.y += sin(sink * PI) * mix(26.0, 150.0, behind);
    center.z = mix(center.z, hatch.z, smoothstep(0.1, 0.55, sink));

    vTurn = uCoins * mix(3.4, 5.0, seed.z) + seed.w * 6.283;
    float size = 12.0 * smoothstep(0.0, 0.2, time) * (1.0 - 0.75 * sink * sink) * (1.0 - step(1.0, sink));
    sprite(center, vec2(size * 1.6), 0.25 * sin(vTurn * 0.5));
    vAlpha = mix(0.75, 1.0, smoothstep(-150.0, 60.0, center.z));
  `,
};

const coinFragment = {
  head: 'varying float vTurn;',
  body: /* glsl */ `
    // Монета має товщину: видно грань і вузьку смужку ребра
    vec2 place = vShape * 1.6;
    float soft = fwidth(place.y) * 1.2;
    float wide = max(abs(cos(vTurn)), 0.03);
    float thick = abs(sin(vTurn)) * 0.13;
    float side = sign(cos(vTurn) * sin(vTurn));
    float reach = wide * sqrt(max(1.0 - place.y * place.y, 0.0)) + thick;
    float body = smoothstep(reach + soft, reach - soft, abs(place.x)) * smoothstep(1.0 + soft, 1.0 - soft, abs(place.y));
    vec2 face = vec2((place.x - side * thick) / wide, place.y);
    float round = length(face);
    float isFace = smoothstep(1.0 + soft / wide, 1.0 - soft / wide, round);

    vec3 gold = mix(vec3(1.0, 0.86, 0.48), vec3(0.82, 0.46, 0.12), place.y * 0.5 + 0.5);
    vec3 tone = gold * (1.0 - 0.4 * smoothstep(0.1, 0.0, abs(round - 0.78)));
    float gem = abs(face.x) * 1.6 + abs(face.y);
    tone = mix(tone, vec3(1.0, 0.97, 0.84) * (face.y > 0.08 ? 0.82 : 1.0), smoothstep(0.62, 0.52, gem));
    float shine = face.x * 0.6 + face.y * 0.8 - sin(vTurn) * 1.6;
    tone += vec3(1.0, 0.9, 0.65) * exp(-shine * shine * 14.0) * 0.55;
    tone = mix(gold * 0.52, tone, isFace);

    color = vec4(min(tone, vec3(1.0)), 1.0) * body;
    color.rgb += vec3(1.0, 0.66, 0.28) * exp(-dot(place, place) * 1.5) * smoothstep(1.6, 1.0, length(place)) * 0.4 * (1.0 - body);
  `,
};

export const createWorld = stage => {
  const { addLayer, addParticles, addSwing, move } = stage;
  const { uTime, uCursor } = stage.uniforms;
  const createPoints = () => LINKS.map(() => new Vector3());
  const own = {
    uThrust: { value: 0 },
    uWave: { value: 0 },
    uLit: { value: 0 },
    uFill: { value: 0 },
    uDrift: { value: 60 },
    uArm: { value: 0 },
    uBlink: { value: 0 },
    uJoy: { value: 0 },
    uLook: { value: new Vector2() },
    uCharge: { value: 0 },
    uSignal: { value: 0 },
    uPulse: { value: 0 },
    uCoins: { value: 0 },
    uHatch: { value: new Vector2(...HATCH) },
    uLinks: { value: new Vector3() },
    uHits: { value: new Vector3() },
    uShips: { value: [new Vector2(), new Vector2(), new Vector2()] },
    uFrom: { value: createPoints() },
    uBend: { value: createPoints() },
    uTo: { value: createPoints() },
  };
  const state = { thrust: 0.5, hover: 0, sway: 0, roll: 0, arm: 0 };
  const acting = { lean: 0, hop: 0, kick: 0 };
  const aim = new Vector2();

  addLayer({
    image: 'sky',
    area: WHOLE,
    bounds: WIDE,
    z: -470,
    fragment: createSky({ star: [443, 62], horizon: HORIZON }),
  });
  addLayer({
    image: 'fleet',
    area: [11.1, 111, 549.5, 406.3],
    bounds: [-20, 104, 590, 412],
    z: FLEET_Z,
    uniforms: own,
    fragment: fleetFragment,
  });
  addParticles({ count: 9, vertex: emberVertex, fragment: emberFragment });
  addLayer({
    image: 'ground',
    area: [9.4, 451.7, 651.4, 616],
    bounds: [-180, 451.7, 840, 740],
    z: y => MathUtils.lerp(-150, 80, MathUtils.smoothstep(y, 456, 640)),
    uniforms: own,
    fragment: createGround({
      horizon: HORIZON,
      bend: 0.00027,
      jet: [312, 480],
      source: ANCHOR,
    }),
  });

  addParticles({
    geometry: createParticles(LINKS.length, new PlaneGeometry(1, 1, 40, 1)),
    uniforms: own,
    vertex: beamVertex,
    fragment: beamFragment,
  });
  addParticles({
    count: 3,
    uniforms: own,
    vertex: nodeVertex,
    fragment: nodeFragment,
  });

  const coins = {
    count: COINS,
    divide: ROBOT_Z,
    uniforms: own,
    vertex: coinVertex,
    fragment: coinFragment,
  };
  addParticles({ ...coins, side: -1 });
  const robot = addLayer({
    image: 'robot',
    area: [167.7, 208.5, 443.4, 461.9],
    z: ROBOT_Z,
    center: ROBOT,
    columns: 14,
    rows: 14,
    uniforms: own,
    vertex: robotVertex,
    fragment: robotFragment,
  });
  addLayer({
    area: [120, 230, 450, 510],
    z: ROBOT_Z,
    center: ROBOT,
    parent: robot,
    uniforms: own,
    fragment: flareFragment,
  });
  addParticles({
    count: 34,
    uniforms: own,
    vertex: gatherVertex,
    fragment: gatherFragment,
  });
  addParticles({ ...coins, side: 1 });
  addParticles({ ...dust, uniforms: own });

  addSwing(state, 'hover', 4.1);
  addSwing(state, 'sway', 6.3);
  addSwing(state, 'roll', 5.2);
  addSwing(state, 'arm', 3.3);

  /** Око стежить за курсором, за монетами, а як їх немає, роззирається. */
  const turnEye = delta => {
    const [x, y] = EYE;
    const angle = own.uCoins.value * COIN_SPEED;
    if (own.uCoins.value > 0.6) aim.set(Math.cos(angle), Math.sin(angle) * 0.5);
    else if (uCursor.value.x < 5000)
      aim.set(uCursor.value.x - x, uCursor.value.y - y).divideScalar(90);
    else aim.set(state.sway * 0.8, state.arm * 0.5);
    aim.clampLength(0, 1).multiplyScalar(5);
    own.uLook.value.lerp(aim, 1 - Math.exp(-delta * 6));

    const beat = uTime.value % 3.7;
    const isBlinking = beat < 0.26 && own.uJoy.value < 0.05;
    own.uBlink.value = isBlinking ? Math.sin((beat / 0.26) * Math.PI) : 0;
  };

  return {
    approach: { x: 60, y: -20 },

    update(delta, wake) {
      const time = uTime.value;
      own.uThrust.value = state.thrust * wake;
      own.uDrift.value += delta * wake;
      own.uArm.value =
        (state.arm * 3 - acting.lean * 6 - acting.kick * 9) * wake;
      turnEye(delta);

      const x = (state.sway * 5 - acting.lean * 5 + acting.kick * 8) * wake;
      const y = -(state.hover * 5 + 4 + acting.hop * 17) * wake;
      const turn = (state.roll * 0.022 + acting.lean * 0.04) * wake;
      move(robot, x, y);
      robot.rotation.z = turn;

      // Кораблі дрейфують, а промені тримаються за них і за робота
      own.uShips.value.forEach((ship, index) =>
        ship
          .set(
            Math.sin(time * 0.17 + index * 2) + (index === 2 ? 2 : 0),
            0.25 * Math.sin(time * 0.8 + index)
          )
          .multiplyScalar(9 * wake)
      );
      const follow = (target, [pointX, pointY], shift = 0) => {
        const [offsetX, offsetY] = [pointX - ROBOT[0], pointY - ROBOT[1]];
        target.x = ROBOT[0] + offsetX + offsetY * turn + x;
        target.y = ROBOT[1] + offsetY - offsetX * turn + y + shift;
      };
      follow(own.uHatch.value, HATCH);
      LINKS.forEach(({ from, bend, to, z }, index) => {
        const isTether = index === 3;
        const ship = isTether ? null : own.uShips.value[index];
        const sway = Math.sin(time * 1.3 + index) * 4 * wake;
        follow(own.uFrom.value[index], from, index % 2 ? 0 : own.uArm.value);
        own.uFrom.value[index].z = ROBOT_Z;
        own.uBend.value[index].set(
          bend[0] + x * 0.5 + sway,
          bend[1] + y * 0.5,
          (ROBOT_Z + z) / 2
        );
        own.uTo.value[index].set(
          to[0] + (ship?.x ?? 0),
          to[1] + (ship?.y ?? 0),
          z
        );
      });
    },

    /** Під'єднання: заряд, промені до кораблів, імпульс на планету, монети. */
    act: () => {
      const { uLinks, uHits } = own;
      const timeline = gsap
        .timeline()
        .set(uLinks.value, { x: 0, y: 0, z: 0 }, 0)
        .set(own.uSignal, { value: 1 }, 0)
        .to(own.uCharge, { value: 1, duration: 0.55, ease: 'power2.in' }, 0)
        .to(acting, { lean: 1, duration: 0.55, ease: 'sine.inOut' }, 0)
        .to(acting, { kick: 1, duration: 0.09, ease: 'power2.out' }, 0.55)
        .to(acting, { kick: 0, duration: 0.7, ease: 'power2.out' }, 0.64)
        .to(own.uCharge, { value: 0, duration: 0.9 }, 0.75)
        .to(acting, { lean: 0, duration: 1.6, ease: 'sine.inOut' }, 1.1)
        .fromTo(
          own.uPulse,
          { value: 0 },
          { value: 1, duration: 0.75, ease: 'power1.in' },
          0.95
        )
        .set(own.uPulse, { value: 0 }, 1.75)
        .fromTo(
          own.uWave,
          { value: 0 },
          { value: 1, duration: 2.3, ease: 'power1.out' },
          1.6
        )
        .set(own.uWave, { value: 0 }, 3.95)
        .fromTo(
          own.uCoins,
          { value: 0 },
          { value: 4.7, duration: 4.7, ease: 'none' },
          1.15
        )
        .set(own.uCoins, { value: 0 }, 5.9)
        .to(own.uFill, { value: 1, duration: 0.9, ease: 'power1.in' }, 4.7)
        .to(own.uFill, { value: 0, duration: 0.9 }, 5.75)
        .to(own.uJoy, { value: 1, duration: 0.25 }, 5)
        .to(own.uLit, { value: 1, duration: 0.6, ease: 'power1.inOut' }, 5)
        .to(state, { thrust: 1.6, duration: 0.3 }, 5.1)
        .to(acting, { hop: 1, duration: 0.45, ease: 'power2.out' }, 5.15)
        .to(acting, { hop: 0, duration: 1.3, ease: 'bounce.out' }, 5.6)
        .to(own.uSignal, { value: 0, duration: 0.8 }, 5.3)
        .to(state, { thrust: 0.5, duration: 1.2 }, 5.6)
        .to(own.uJoy, { value: 0, duration: 0.3 }, 6.5)
        .to(own.uLit, { value: 0, duration: 1.1 }, 5.85);

      ['x', 'y', 'z'].forEach((axis, index) => {
        const start = 0.55 + index * 0.22;
        const length = index === 2 ? 0.75 : 0.5;
        timeline
          .to(
            uLinks.value,
            { [axis]: 1, duration: length, ease: 'power1.inOut' },
            start
          )
          .fromTo(
            uHits.value,
            { [axis]: 1 },
            {
              [axis]: 0,
              duration: 1.3,
              ease: 'power2.out',
              immediateRender: false,
            },
            start + length
          );
      });
      return timeline;
    },
  };
};
