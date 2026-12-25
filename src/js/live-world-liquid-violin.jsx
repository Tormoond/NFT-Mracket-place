import { Layer, Motes, Painting } from './live-paint';

/*
 * Liquid Violin: скрипка грає сама. Струни дзвенять одна по одній, від кожної
 * ноти фарба йде колами, завитки крутяться, а корпус тече, мов рідкий.
 */
export const images = {
  picture: new URL('../img/live/liquid-violin-picture.webp', import.meta.url)
    .href,
};

const rig = {
  first: 0,
  second: 0,
  third: 0,
  fourth: 0,
  flow: 0,
  wave1: 1,
  wave2: 1,
  curl: 0,
};

const play = (timeline, rig) => {
  // Мелодія: яка струна й коли
  const notes = [
    ['first', 0.35],
    ['third', 0.8],
    ['second', 1.25],
    ['fourth', 1.7],
    ['third', 2.6],
    ['fourth', 2.95],
    ['second', 3.3],
    ['first', 3.65],
    ['second', 4.55],
    ['third', 4.75],
    ['fourth', 4.95],
  ];
  notes.forEach(([string, at], index) => {
    const wave = index % 2 ? 'wave2' : 'wave1';
    timeline
      .to(rig, { [string]: 1, duration: 0.03 }, at)
      .to(
        rig,
        { [string]: 0, duration: 0.75, ease: 'power2.out', overwrite: 'auto' },
        at + 0.03
      )
      .fromTo(
        rig,
        { [wave]: 0 },
        {
          [wave]: 1,
          duration: 0.85,
          ease: 'power1.out',
          immediateRender: false,
          overwrite: 'auto',
        },
        at
      );
  });
  timeline
    .to(rig, { flow: 1, duration: 1.8, ease: 'sine.inOut' }, 0.4)
    .to(rig, { flow: 0, duration: 1.7, ease: 'sine.inOut' }, 5.2)
    .to(rig, { curl: 1, duration: 1.7, ease: 'sine.inOut' }, 0.4)
    .to(rig, { curl: -0.8, duration: 2.1, ease: 'sine.inOut' }, 2.3)
    .to(rig, { curl: 0, duration: 1.8, ease: 'sine.inOut' }, 4.9);
};

const picture = {
  vertex: /* glsl */ `
    // Рельєф: гриф і корпус випнуті, тло — далі
    float body = spot(photo, vec2(335.0, 420.0), vec2(235.0, 330.0));
    float neck = smoothstep(70.0, 20.0, abs(photo.x - 330.0)) * smoothstep(330.0, 250.0, photo.y);
    float relief = 95.0 * body + 70.0 * neck;
    point = face(point, vec2(332.0, 420.0), relief - 40.0, vec2(0.07 * wave(1.0, 0.0), 0.0));
    point = turn(point, vec2(332.0, 560.0), 0.022 * wave(1.0, 0.25) * smoothstep(620.0, 250.0, photo.y));
    depth += relief - 70.0;
  `,
  fragment: /* glsl */ `
    // Завитки: круг ліворуч унизу, вусик праворуч, петля вгорі ліворуч
    vec2 from = point;
    float ring = smoothstep(1.0, 0.35, length((point - vec2(150.0, 470.0)) / vec2(92.0, 90.0)));
    from = turn(from, vec2(150.0, 470.0), -uCurl * 0.75 * ring);
    float loop0 = smoothstep(1.0, 0.35, length((point - vec2(238.0, 215.0)) / vec2(82.0, 80.0)));
    from = turn(from, vec2(238.0, 215.0), uCurl * 0.5 * loop0);
    float whisker = smoothstep(455.0, 540.0, point.x) * smoothstep(350.0, 385.0, point.y) * smoothstep(520.0, 480.0, point.y);
    from.y += whisker * 15.0 * sin(point.x / 34.0 - TAU * uLoop * 3.0) * (0.4 + 0.6 * uFlow);
    float ringlet = smoothstep(1.0, 0.3, length((point - vec2(408.0, 257.0)) / 26.0));
    from = turn(from, vec2(409.0, 260.0), ringlet * (1.6 * wave(1.0, 0.0)));

    // Фарба тече: корпус сильніше, тло слабше
    vec2 q = point / 330.0;
    vec2 stream = vec2(drift(q, vec2(0.25, -0.6)), drift(q + 0.43, vec2(-0.2, -0.6))) - 0.5;
    float strings = smoothstep(30.0, 20.0, abs(point.x - 330.0)) * smoothstep(85.0, 100.0, point.y) * smoothstep(412.0, 400.0, point.y);
    float wet = mix(0.35, 1.0, spot(point, vec2(340.0, 450.0), vec2(250.0, 250.0))) * (1.0 - strings);
    from += stream * wet * (12.0 + 34.0 * uFlow);

    // Коло по фарбі від кожної ноти
    vec2 gap = point - vec2(330.0, 350.0);
    float radius = length(gap * vec2(1.0, 0.86));
    float hitA = (radius - 20.0 - uWave1 * 400.0) / 34.0;
    float hitB = (radius - 20.0 - uWave2 * 400.0) / 34.0;
    float crest = exp(-hitA * hitA) * pow(1.0 - uWave1, 1.3) + exp(-hitB * hitB) * pow(1.0 - uWave2, 1.3);
    from -= gap / max(radius, 1.0) * crest * 17.0 * (1.0 - strings);
    color = paint(mix(point, from, uWake));

    float vivid = max(color.r, max(color.g, color.b)) - min(color.r, min(color.g, color.b));
    color.rgb = hue(color.rgb, 0.35 * uFlow * wave(1.0, (point.x + point.y) / 700.0) * uWake);
    color.rgb *= 1.0 + crest * (0.35 + vivid) * uWake;
    color.rgb += color.rgb * vivid * uFlow * 0.28 * uWake;

    // Чотири струни: нитка світла, що розмахується посередині
    float t = clamp((point.y - 98.0) / 305.0, 0.0, 1.0);
    float along = step(98.0, point.y) * step(point.y, 403.0);
    vec4 power = vec4(uFirst, uSecond, uThird, uFourth);
    for (int i = 0; i < 4; i += 1) {
      float order = float(i);
      float x = mix(319.0 + order * 7.6, 310.0 + order * 12.6, t);
      float swing = sin(3.14159 * t) * 7.5 * power[i];
      float now = x + swing * sin(TAU * uLoop * (70.0 + order * 14.0));
      float thread = smoothstep(1.7, 0.4, abs(point.x - now));
      float blur0 = smoothstep(swing + 1.5, swing - 0.5, abs(point.x - x)) * 0.32;
      vec3 tint = hue(vec3(1.0, 0.72, 0.3), order * 1.25);
      color.rgb += mix(vec3(1.0), tint, 0.45) * (thread + blur0) * power[i] * along * uWake;
    }
  `,
};

// Ноти злітають зі струн і пливуть по спіралі
const notes = {
  vertex: /* glsl */ `
    float life = fract(uLoop + seed.x);
    float way = seed.y < 0.5 ? -1.0 : 1.0;
    float run = pow(life, 0.8);
    point = vec2(332.0, 372.0) + vec2(way * (30.0 + 250.0 * run * (0.45 + 0.55 * seed.z)), -run * (170.0 + 190.0 * seed.w));
    point.x += 22.0 * sin(life * 9.0 + seed.z * 6.0);
    depth = 40.0 + 220.0 * run * seed.w;
    size = vec2(mix(9.0, 16.0, seed.z)) * smoothstep(0.0, 0.2, life);
    angle = 0.35 * sin(life * 8.0 + seed.w * 6.0);
    vAlpha = smoothstep(0.0, 0.1, life) * smoothstep(1.0, 0.6, life) * 0.95;
  `,
  fragment: /* glsl */ `
    vec2 q = vShape;
    float head = smoothstep(1.06, 0.92, length(spin(0.45) * (q - vec2(-0.3, -0.62)) / vec2(0.34, 0.25)));
    float stem = smoothstep(0.09, 0.05, abs(q.x + 0.02)) * step(-0.62, q.y) * step(q.y, 0.88);
    float flag = step(0.0, q.x) * step(q.x, 0.52) * smoothstep(0.17, 0.1, abs(q.y - 0.72 + 1.25 * q.x - 0.7 * q.x * q.x));
    float inside = max(head, max(stem, flag));
    vec3 dye = clamp(hue(vec3(1.0, 0.62, 0.16), vSeed.x * 41.0), 0.0, 1.0);
    color = vec4(dye + 0.25 * smoothstep(0.3, 1.0, q.y), 1.0) * inside;
  `,
};

// Краплі фарби
const drops = {
  vertex: /* glsl */ `
    float turnAt = TAU * (seed.x + uLoop);
    float wide = 170.0 + 120.0 * seed.y;
    point = vec2(335.0 + cos(turnAt) * wide, 420.0 - 150.0 * seed.z + sin(turnAt) * 62.0);
    depth = 40.0 + sin(turnAt) * 190.0;
    size = vec2(mix(3.0, 10.0, seed.w * seed.w)) * (1.0 + 0.12 * wave(6.0, seed.z));
    vAlpha = smoothstep(-0.5, 0.35, sin(turnAt)) * (0.35 + 0.65 * uFlow);
  `,
  fragment: /* glsl */ `
    float radius = length(vShape);
    float inside = smoothstep(1.0, 0.88, radius);
    vec3 dye = clamp(hue(vec3(1.0, 0.45, 0.12), vSeed.z * 29.0), 0.0, 1.0);
    float shade = 0.55 + 0.5 * dot(vec3(vShape, sqrt(max(1.0 - radius * radius, 0.0))), normalize(vec3(-0.4, 0.6, 0.7)));
    float light = smoothstep(0.28, 0.12, length(vShape - vec2(-0.35, 0.42)));
    color = vec4(dye * shade + light, 1.0) * inside;
  `,
};

export const World = ({ textures, timeline, wake }) => (
  <Painting timeline={timeline} wake={wake} rig={rig} play={play}>
    <Layer map={textures.picture} columns={30} rows={28} isSolid {...picture} />
    <Motes count={15} {...notes} />
    <Motes count={18} {...drops} />
  </Painting>
);
