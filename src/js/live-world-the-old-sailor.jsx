import { Layer, Motes, Painting } from './live-paint';

/*
 * The Old Sailor: він стоїть непорушно, а позаду з туману проступає море.
 * Котяться хвилі, літають чайки, світить маяк, вітер ворушить шарф і несе
 * бризки. Обличчя навмисно не рухаємо: воно таке, як на фото.
 */
const at = name =>
  new URL(`../img/live/the-old-sailor-${name}.webp`, import.meta.url).href;
export const images = { back: at('back'), man: at('man') };

const rig = { gust: 0, tide: 0 };

const play = (timeline, rig) => {
  const ease = 'sine.inOut';

  timeline
    .to(rig, { tide: 1, duration: 1.6, ease }, 0.4)
    .to(rig, { gust: 1, duration: 1.2, ease }, 1.4)
    .to(rig, { gust: 0.45, duration: 0.9, ease }, 2.8)
    .to(rig, { gust: 1, duration: 0.8, ease }, 3.8)
    .to(rig, { gust: 0, duration: 1.9, ease }, 4.8)
    .to(rig, { tide: 0, duration: 1.8, ease }, 5);
};

/*
 * Маяк обертає дві протилежні смуги світла. Коли смуга дивиться вбік, вона
 * довга й бліда, коли просто на глядача — спалахує сам ліхтар.
 */
const lamp = /* glsl */ `
  const vec2 LAMP = vec2(607.0, 212.0);
  float heading = TAU * uLoop + 0.6;
  float beside = cos(heading);
  float flash = pow(abs(sin(heading)), 24.0);
`;

const back = /* glsl */ `
  color = paint(point);
  vec3 sky = color.rgb;
  ${lamp}

  // Промені: один ліворуч, другий праворуч, далі вони міняються місцями
  vec2 gap = point - LAMP;
  float wide = 5.0 + abs(gap.x) * (0.05 + 0.1 * (1.0 - abs(beside)));
  float tilt = gap.y + gap.x * 0.07 * sin(heading) * sign(beside);
  float beam = exp(-tilt * tilt / (wide * wide)) * smoothstep(0.0, 0.7, abs(beside));
  color.rgb += vec3(0.3, 0.28, 0.17) * beam * exp(-abs(gap.x) / 620.0) * smoothstep(2.0, 16.0, abs(gap.x)) * uWake;

  // Море: що нижче, то ближче, і хвилі котяться на глядача
  float deep = (point.y - 338.0) / 252.0;
  if (deep > 0.0) {
    float reach = 1.0 / (deep + 0.13);
    vec2 water = vec2((point.x - 330.0) * reach / 2400.0, log(deep + 0.13) * 0.42);
    float swell = textureLod(uNoise, water - vec2(0.0, uLoop), 0.0).r;
    float chop = textureLod(uNoise, water * vec2(3.0, 2.0) + vec2(uLoop, -uLoop * 2.0), 0.0).g;
    float rise = swell * 0.72 + chop * 0.28;
    float crest = smoothstep(0.52, 0.72, rise);
    vec3 sea = mix(vec3(0.2, 0.29, 0.28), vec3(0.62, 0.68, 0.58), crest);
    sea += vec3(0.25) * smoothstep(0.66, 0.8, rise) * smoothstep(0.05, 0.4, deep);
    // Доріжка світла під маяком
    sea += vec3(0.4, 0.36, 0.2) * exp(-abs(point.x - LAMP.x) / (12.0 + 60.0 * deep)) * crest * (0.3 + 0.9 * flash);
    color.rgb = mix(color.rgb, sea, smoothstep(0.0, 0.3, deep) * (0.62 + 0.14 * uTide) * uWake);
  }

  // Острівець і вежа маяка: далеко, тож розмиті
  float height = clamp((338.0 - point.y) / 126.0, 0.0, 1.0);
  float tower = smoothstep(2.6, -2.6, abs(point.x - LAMP.x) - mix(12.5, 7.0, height)) *
    smoothstep(LAMP.y - 11.0, LAMP.y - 6.0, point.y) * smoothstep(346.0, 338.0, point.y);
  float cap = smoothstep(2.5, -2.5, length((point - LAMP + vec2(0.0, 9.0)) * vec2(1.0, 1.3)) - 8.0);
  float stripe = smoothstep(-0.25, 0.25, sin(height * 15.0 + 1.2));
  float jag = 7.0 * (textureLod(uNoise, vec2(point.x / 210.0, 0.4), 0.0).r - 0.5) * 2.0;
  float rock = smoothstep(1.0, 0.6, length((point - vec2(606.0, 348.0 - jag)) / vec2(50.0, 20.0))) * smoothstep(354.0, 346.0, point.y);
  vec3 stone = mix(vec3(0.36, 0.37, 0.32), vec3(0.66, 0.64, 0.52), stripe * step(rock, 0.4));
  color.rgb = mix(color.rgb, mix(stone, sky, 0.22), max(max(tower, cap), rock) * 0.85 * uWake);
  float glow = exp(-length(gap) / (8.0 + 13.0 * flash));
  color.rgb += vec3(1.0, 0.9, 0.6) * glow * (0.5 + 0.55 * flash) * uWake;
`;

const gulls = {
  vertex: /* glsl */ `
    // Перші дві чайки ближчі й перетинають усе небо, решта кружляє вдалині
    float isNear = step(seed.x, 0.25);
    float way = TAU * (seed.y + uLoop);
    vec2 circle = vec2(mix(112.0, 560.0, step(0.5, seed.z)), 130.0 + 90.0 * seed.w) + vec2(75.0, 26.0) * vec2(cos(way), sin(way));
    float life = fract(uLoop + seed.y);
    vec2 across = vec2(740.0 - 820.0 * life, 95.0 + 70.0 * seed.w - 80.0 * sin(life * 3.1416));
    point = mix(circle, across, isNear);
    depth = mix(-210.0, -70.0, isNear);
    size = vec2(mix(13.0 + 6.0 * seed.w, 27.0, isNear));
    angle = 0.25 * sin(way) * (1.0 - isNear) + 0.12 * isNear;
    vAlpha = mix(0.75, smoothstep(0.0, 0.04, life) * smoothstep(1.0, 0.96, life), isNear);
  `,
  fragment: /* glsl */ `
    // Кілька помахів — і ширяє
    float glide = smoothstep(-0.2, 0.5, sin(TAU * (uLoop * 2.0 + vSeed.w)));
    float flap = mix(0.55, sin(TAU * (uLoop * 14.0 + vSeed.y)), glide);
    color = vec4(vec3(0.3, 0.32, 0.29), 1.0) * bird(vShape, flap) * 0.9;
  `,
};

const fog = (top, power) => /* glsl */ `
  float mist = drift(point / vec2(820.0, 300.0) + ${top} * 0.01, vec2(-1.0, 0.0));
  float band = smoothstep(${top}, ${top} + 120.0, point.y);
  float thick = smoothstep(0.35, 0.95, mist) * band * ${power} * uWake;
  color = vec4(vec3(0.85, 0.86, 0.72), 1.0) * thick;
`;

const man = {
  vertex: /* glsl */ `
    // Рухається лише вільний кінець шарфа
    float scarf = smoothstep(455.0, 575.0, photo.x) * smoothstep(395.0, 480.0, photo.y);
    float ripple = sin(TAU * uLoop * 5.0 + photo.x * 0.03 - photo.y * 0.025);
    point.x += scarf * (9.0 * uGust + (2.0 + 5.0 * uGust) * ripple);
    point.y -= scarf * (5.0 * uGust + (1.0 + 2.6 * uGust) * ripple);
  `,
  fragment: /* glsl */ `
    color = paint(point);
    ${lamp}
    // Спалах маяка обводить постать світлом
    float rim = color.a * smoothstep(0.98, 0.6, blur(point, 3.6).a) * smoothstep(300.0, 560.0, point.x) * smoothstep(150.0, 250.0, point.y);
    color.rgb += vec3(0.75, 0.68, 0.42) * rim * flash * 0.32 * uWake;
  `,
};

const spray = {
  vertex: /* glsl */ `
    float life = fract(seed.x + uLoop * (seed.z > 0.5 ? 3.0 : 2.0));
    point = vec2(720.0 - 780.0 * life, mix(230.0, 620.0, seed.y) - 90.0 * life + 60.0 * life * life);
    depth = mix(40.0, 330.0, seed.w);
    size = vec2(mix(3.0, 8.0, seed.z), mix(0.8, 1.7, seed.w));
    angle = 0.09;
    vAlpha = smoothstep(0.0, 0.1, life) * smoothstep(1.0, 0.8, life) * (0.1 + 0.75 * uGust);
  `,
  fragment: /* glsl */ `
    color = vec4(vec3(0.96, 0.97, 0.88), 0.6) * smoothstep(1.0, 0.2, length(vShape)) * 0.8;
  `,
};

export const World = ({ textures, timeline, wake }) => (
  <Painting timeline={timeline} wake={wake} rig={rig} play={play}>
    <Layer map={textures.back} z={-220} fragment={back} isSolid />
    <Motes count={8} {...gulls} />
    <Layer map={textures.back} z={-90} fragment={fog('250.0', '0.75')} />
    <Layer
      map={textures.man}
      area={[35, 0, 589, 590]}
      columns={36}
      rows={32}
      {...man}
    />
    <Layer map={textures.back} z={110} fragment={fog('430.0', '0.5')} />
    <Motes count={60} {...spray} />
  </Painting>
);
