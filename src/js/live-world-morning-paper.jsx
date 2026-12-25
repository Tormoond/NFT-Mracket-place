import { Layer, Painting } from './live-paint';

/*
 * Morning Paper: ранок космонавта. Він водить шоломом по рядках, стріпує газету,
 * щоб розправити, а у візорі тим часом обертається Земля і пролітає ракета.
 */
const at = name =>
  new URL(`../img/live/morning-paper-${name}.webp`, import.meta.url).href;
export const images = { suit: at('suit'), paper: at('paper') };

const rig = { read: 0, nod: 0, shake: 0, lower: 0, rocket: 0, signal: 0 };

const play = (timeline, rig) => {
  const ease = 'sine.inOut';

  // Три рядки: повільно праворуч, швидко назад, щораз трохи нижче
  timeline.to(rig, { read: -1, duration: 0.35, ease }, 0.1);
  [0.3, 0.6, 1].forEach((nod, index) => {
    const start = 0.45 + index * 0.95;
    timeline
      .to(rig, { read: 1, duration: 0.72, ease: 'none' }, start)
      .to(rig, { read: index < 2 ? -1 : 0, duration: 0.2, ease }, start + 0.73)
      .to(rig, { nod, duration: 0.2, ease }, start + 0.73);
  });
  timeline
    // Стріпнув газету
    .to(rig, { lower: 0.5, duration: 0.25, ease: 'power2.out' }, 3.3)
    .to(rig, { shake: 1, duration: 0.12, ease: 'power2.out' }, 3.45)
    .to(rig, { shake: 0, duration: 0.95, ease: 'power2.out' }, 3.6)
    // Щось летить: опускає газету й дивиться вгору
    .to(rig, { lower: 1, duration: 0.5, ease: 'power2.inOut' }, 4.25)
    .to(rig, { nod: -1, read: -0.7, duration: 0.6, ease: 'power2.inOut' }, 4.25)
    .fromTo(
      rig,
      { rocket: 0 },
      { rocket: 1, duration: 1.7, ease: 'sine.in' },
      4.3
    )
    .to(rig, { read: 0.9, duration: 1.1, ease }, 4.85)
    .to(rig, { signal: 1, duration: 0.3 }, 4.4)
    .to(rig, { signal: 0, duration: 0.5 }, 5.9)
    .to(
      rig,
      { nod: 0, read: 0, lower: 0, duration: 0.85, ease: 'power2.inOut' },
      6.05
    );
};

const suit = {
  vertex: /* glsl */ `
    // Шолом нахиляється разом із ранцем за спиною, груди дихають
    vec2 center = vec2(335.0, 80.0);
    vec2 side = (photo - center) / vec2(330.0, 270.0);
    float head = smoothstep(1.0, 0.35, length(side));
    float relief = 95.0 * max(1.0 - dot(side, side), 0.0);
    point = mix(point, face(point, vec2(335.0, 190.0), relief, vec2(uRead * 0.1, uNod * 0.1)), head);
    point.y += uNod * 7.0 * head;
    float chest = spot(photo, vec2(340.0, 380.0), vec2(420.0, 330.0));
    point += (photo - vec2(340.0, 520.0)) * 0.014 * wave(2.0, 0.0) * chest;
    // Лікті рухаються, коли він стріпує газету
    point.y += uLower * 9.0 * smoothstep(380.0, 560.0, photo.y);
    point.x += uShake * 4.0 * sin(TAU * uLoop * 42.0) * smoothstep(330.0, 540.0, photo.y);
    depth += relief * 0.5 * head;
  `,
  fragment: /* glsl */ `
    color = paint(point);

    // Земля у візорі обертається: дві копії змінюють одна одну
    vec2 q = (point - vec2(335.0, 27.0)) / vec2(162.0, 172.0);
    float glass = smoothstep(1.0, 0.93, length(q));
    float a = fract(uLoop);
    float b = fract(uLoop + 0.5);
    vec2 center = vec2(300.0, -40.0);
    vec4 first = paint(turn(point, center, (a - 0.5) * 0.7));
    vec4 second = paint(turn(point, center, (b - 0.5) * 0.7));
    vec3 globe = mix(first, second, abs(a * 2.0 - 1.0)).rgb;
    color.rgb = mix(color.rgb, globe, glass * uWake);

    // Ракета: вогник і слід по дузі
    float t = uRocket;
    vec2 ship = vec2(mix(205.0, 480.0, t), 150.0 - 190.0 * t + 90.0 * t * (1.0 - t));
    vec2 heading = normalize(vec2(275.0, -190.0 + 90.0 * (1.0 - 2.0 * t)));
    vec2 gap = point - ship;
    float behind = -dot(gap, heading);
    float aside = abs(dot(gap, vec2(-heading.y, heading.x)));
    float trail = smoothstep(0.0, 4.0, behind) * exp(-behind / 75.0) * smoothstep(1.5 + behind * 0.07, 0.0, aside);
    float flame = exp(-dot(gap, gap) / 26.0) * 1.5 + 0.35 * exp(-length(gap) / 16.0);
    float shown = smoothstep(0.0, 0.08, t) * smoothstep(1.0, 0.9, t);
    color.rgb += (vec3(1.0, 0.75, 0.45) * flame + vec3(0.85, 0.9, 1.0) * trail * 0.8) * glass * shown * uWake;

    // Відблиск на склі слідує за нахилом шолома
    float shine = sheen(q, 0.75, -0.62 + uRead * 0.3, 0.085) + 0.5 * sheen(q, 0.75, -0.43 + uRead * 0.3, 0.03);
    color.rgb += vec3(0.75, 0.9, 1.0) * shine * glass * 0.2 * uWake;

    // Екран на грудях: пульс
    vec2 cell = (point - vec2(414.0, 339.0)) / vec2(80.0, 63.0);
    cell.y += cell.x * 0.045;
    float screen = step(0.0, cell.x) * step(cell.x, 1.0) * step(0.0, cell.y) * step(cell.y, 1.0);
    float x = cell.x * 3.0 - uLoop * 14.0;
    float peak = exp(-pow((fract(x) - 0.5) / 0.045, 2.0)) - 0.5 * exp(-pow((fract(x) - 0.62) / 0.05, 2.0));
    float line = smoothstep(0.045, 0.012, abs(cell.y - 0.62 + peak * (0.3 + 0.12 * uSignal)));
    vec3 tint = mix(vec3(0.4, 1.0, 0.75), vec3(1.0, 0.45, 0.35), uSignal);
    color.rgb += tint * line * screen * 0.9 * uWake;
    // Дві лампи поруч
    float left = spot(point, vec2(290.0, 340.0), vec2(13.0));
    float right = spot(point, vec2(353.0, 340.0), vec2(17.0));
    color.rgb += vec3(1.0, 0.55, 0.2) * (left * max(wave(4.0, 0.0), 0.0) + right * max(wave(4.0, 0.5), 0.0)) * 0.55 * uWake;
  `,
};

// Хвиля по газеті: однакова для форми й для світла на ній
const ripple = /* glsl */ `
  float along = (photo.x - 250.0) / 410.0;
  float loose = smoothstep(600.0, 430.0, photo.y);
  float calm = TAU * (uLoop * 2.0 - along * 0.8 - photo.y / 900.0);
  float snap = TAU * (uLoop * 28.0 - along * 1.6 - photo.y / 700.0);
`;

const paper = {
  vertex: /* glsl */ `
    ${ripple}
    push.z += loose * (13.0 * sin(calm) + uShake * 60.0 * sin(snap));
    point.y += loose * (2.5 * sin(calm + 1.0) + uShake * 11.0 * sin(snap + 1.0));
    point.x += uShake * 6.0 * sin(snap * 0.5) * loose;
    point = turn(point, vec2(255.0, 600.0), uLower * 0.045);
    point.y += uLower * 13.0 + uRead * 1.5;
  `,
  fragment: /* glsl */ `
    vec2 photo = point;
    ${ripple}
    color = paint(point);
    float light = loose * (0.13 * cos(calm) + uShake * 0.55 * cos(snap));
    color.rgb *= 1.0 + light * uWake;
    // Паперу торкається світло з візора
    color.rgb += vec3(0.05, 0.1, 0.14) * smoothstep(470.0, 370.0, point.y) * color.a * (0.35 + uLower * 0.5) * uWake;
  `,
};

export const World = ({ textures, timeline, wake }) => (
  <Painting timeline={timeline} wake={wake} rig={rig} play={play} sway={[3, 2]}>
    <Layer
      map={textures.suit}
      z={-60}
      columns={34}
      rows={30}
      isSolid
      {...suit}
    />
    <Layer
      map={textures.paper}
      area={[244, 333, 660, 590]}
      z={30}
      columns={34}
      rows={20}
      {...paper}
    />
  </Painting>
);
