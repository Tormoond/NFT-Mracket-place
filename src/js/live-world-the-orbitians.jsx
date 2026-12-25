import { Layer, Motes, Painting } from './live-paint';

/*
 * The Orbitians: брама відкривається. По кільцю біжить світло, всесвіт за ним
 * закручується, зорі летять крізь браму на глядача і розвівають плащ.
 */
const at = name =>
  new URL(`../img/live/the-orbitians-${name}.webp`, import.meta.url).href;
export const images = { back: at('back'), figure: at('figure') };

const rig = { warp: 0, rush: 0, look: 0, charge: 0 };

const play = (timeline, rig) =>
  timeline
    // Кільце набирає силу
    .to(rig, { charge: 1, duration: 2.1, ease: 'power2.in' }, 0.3)
    .to(rig, { look: 1, duration: 1.1, ease: 'power2.inOut' }, 1)
    // Брама відкрита
    .to(rig, { warp: 1, duration: 0.55, ease: 'power3.out' }, 2.35)
    .fromTo(rig, { rush: 0 }, { rush: 1, duration: 3, ease: 'none' }, 2.4)
    .to(rig, { warp: 0.55, duration: 1.3, ease: 'sine.inOut' }, 2.95)
    .to(rig, { warp: 0, duration: 1.7, ease: 'power2.inOut' }, 4.4)
    .to(rig, { charge: 0, duration: 1.8, ease: 'power2.inOut' }, 4.5)
    .to(rig, { look: 0, duration: 1.2, ease: 'power2.inOut' }, 5.2);

const back = /* glsl */ `
  vec2 q = (point - vec2(341.0, 180.0)) / vec2(234.0, 226.0);
  float radius = length(q);
  float angle = atan(q.y, q.x);
  float gate = smoothstep(0.985, 0.95, radius) * smoothstep(398.0, 372.0, point.y);

  // Усередині брами простір закручується й тягнеться до центра
  color = paint(point);
  vec3 swirl = vec3(0.0);
  for (int i = 0; i < 4; i += 1) {
    float step0 = float(i) / 4.0;
    vec2 p = q * (1.0 - uWarp * 0.2 * step0 * radius);
    p = spin(((1.0 - radius) * 1.5 + 0.12) * uWarp + 0.035 * wave(1.0, 0.0) + step0 * uWarp * 0.1) * p;
    vec2 from = vec2(341.0, 180.0) + p * vec2(234.0, 226.0);
    swirl += paint(vec2(from.x, min(from.y, 392.0))).rgb * 0.25;
  }
  color.rgb = mix(color.rgb, swirl, gate * uWake);
  color.rgb *= 1.0 + gate * uWarp * 0.55 * uWake;
  float core = exp(-radius * radius * 5.0) * gate;
  color.rgb += vec3(0.25, 0.75, 0.65) * core * uWarp * 0.9 * uWake;

  // Два вогні біжать по кільцю назустріч один одному
  float shown = smoothstep(402.0, 380.0, point.y);
  float ring = exp(-pow((radius - 1.0) / 0.016, 2.0));
  float halo = exp(-pow((radius - 1.0) / 0.075, 2.0));
  float first = pow(0.5 + 0.5 * cos(angle - TAU * uLoop * 3.0), 14.0);
  float second = pow(0.5 + 0.5 * cos(angle + TAU * uLoop * 2.0 + 2.0), 14.0);
  float runners = (first + second) * (0.55 + 0.9 * uCharge);
  color.rgb += (vec3(0.55, 1.0, 0.88) * ring + vec3(0.1, 0.55, 0.45) * halo) *
    (runners + uWarp * 0.55 + uCharge * 0.2) * shown * uWake;

  // Вікна станції й далекі вогники мерехтять
  color.rgb = glimmer(color.rgb, point, 5.0, (1.0 - ring) * (1.0 - gate * uWarp) * 0.9 * uWake);
  // Брама освітлює палубу
  color.rgb += vec3(0.1, 0.42, 0.36) * smoothstep(520.0, 400.0, point.y) * step(395.0, point.y) *
    uWarp * smoothstep(330.0, 60.0, abs(point.x - 341.0)) * uWake;
`;

// Зорі кружляють усередині брами
const dust = {
  vertex: /* glsl */ `
    float radius = sqrt(seed.x) * 0.95;
    float turnAt = TAU * (seed.y + uLoop * (seed.z < 0.35 ? 2.0 : 1.0));
    point = vec2(341.0, 180.0) + vec2(cos(turnAt), sin(turnAt)) * radius * vec2(234.0, 226.0);
    depth = -90.0;
    size = vec2(mix(1.0, 2.6, seed.w)) * (1.0 + 0.5 * uWarp);
    vAlpha = smoothstep(392.0, 360.0, point.y) * (0.45 + 0.45 * sin(TAU * (uLoop * 4.0 + seed.w)));
  `,
  fragment: /* glsl */ `
    color.rgb = mix(vec3(0.5, 1.0, 0.85), vec3(1.0, 0.8, 0.45), step(0.6, vSeed.z)) *
      smoothstep(1.0, 0.0, length(vShape));
  `,
};

// Зорі летять крізь браму повз глядача
const rush = {
  vertex: /* glsl */ `
    float age = (uRush - seed.x * 0.66) / 0.34;
    float turnAt = seed.y * TAU;
    vec2 way = vec2(cos(turnAt), sin(turnAt));
    float run = age * age;
    point = vec2(341.0, 180.0) + way * mix(24.0, 470.0 + 160.0 * seed.z, run);
    depth = mix(-60.0, 360.0, run);
    angle = turnAt;
    size = vec2(5.0 + 46.0 * run, 0.9 + 1.0 * seed.w);
    vAlpha = step(0.0, age) * step(age, 1.0) * smoothstep(0.0, 0.25, age);
  `,
  fragment: /* glsl */ `
    float line = smoothstep(1.0, 0.0, abs(vShape.y)) * smoothstep(-1.0, 0.7, vShape.x) * smoothstep(1.0, 0.8, vShape.x);
    color.rgb = mix(vec3(0.45, 1.0, 0.85), vec3(1.0, 0.85, 0.6), vSeed.z) * line;
  `,
};

const figure = {
  vertex: /* glsl */ `
    // Плащ: хвиля біжить від плечей донизу, а подих брами роздуває його
    float low = smoothstep(235.0, 395.0, photo.y);
    float edge = clamp((photo.x - 325.0) / 85.0, -1.0, 1.0);
    float flow = wave(3.0, -photo.y / 190.0 + edge * 0.16);
    point.x += low * (5.0 * flow + edge * 6.0 * wave(2.0, photo.y / 260.0) + edge * 34.0 * uWarp +
      uWarp * 9.0 * wave(21.0, -photo.y / 80.0));
    point.y -= low * abs(edge) * (24.0 * uWarp + 3.0 * wave(2.0, 0.3));
    // Помаранчевий край ліворуч тріпоче найдужче
    float scarf = smoothstep(280.0, 235.0, photo.x) * smoothstep(290.0, 350.0, photo.y);
    point += scarf * vec2(-26.0 * uWarp + 6.0 * wave(5.0, photo.y / 60.0), 9.0 * wave(4.0, photo.x / 50.0) - 16.0 * uWarp);

    // Шолом повертається до світла
    vec2 side = (photo - vec2(317.0, 160.0)) / vec2(48.0, 45.0);
    float relief = 34.0 * max(1.0 - dot(side, side), 0.0);
    float head = smoothstep(215.0, 198.0, photo.y);
    point = mix(point, face(point, vec2(317.0, 185.0), relief, vec2(0.12 * wave(1.0, 0.0) + uLook * 0.1, -uLook * 0.24)), head);
    point.y -= 2.5 * wave(2.0, 0.0) * smoothstep(400.0, 300.0, photo.y);
  `,
  fragment: /* glsl */ `
    color = paint(point);
    // Світло брами обводить силует
    float open = 1.0 - min(min(paint(point + vec2(5.0, 0.0)).a, paint(point - vec2(5.0, 0.0)).a), paint(point - vec2(0.0, 6.0)).a);
    color.rgb += vec3(0.4, 1.0, 0.82) * open * color.a * (0.12 + uWarp * 0.85) * uWake;
    // У склі шолома відбивається кільце
    vec2 q = (point - vec2(318.0, 158.0)) / vec2(33.0, 27.0);
    float glass = smoothstep(1.0, 0.7, length(q));
    float ring = exp(-pow((length(q - vec2(0.0, 0.1)) - 0.62) / 0.09, 2.0));
    float run = pow(0.5 + 0.5 * cos(atan(q.y, q.x) - TAU * uLoop * 3.0), 6.0);
    color.rgb += vec3(0.4, 1.0, 0.85) * glass * ring * (0.15 + run * 0.55 + uWarp * 0.5) * color.a * uWake;
  `,
};

export const World = ({ textures, timeline, wake }) => (
  <Painting timeline={timeline} wake={wake} rig={rig} play={play}>
    <Layer map={textures.back} z={-90} fragment={back} isSolid />
    <Motes count={70} {...dust} />
    <Motes count={64} {...rush} />
    <Layer
      map={textures.figure}
      area={[217, 115, 429, 413]}
      columns={24}
      rows={34}
      {...figure}
    />
  </Painting>
);
