import { Layer, Motes, Painting } from './live-paint';

/*
 * Cherry Blossom Girl 035: порив вітру. Він налітає зліва, розвіває волосся й
 * рукави, зриває пелюстки з квітів і несе їх повз глядача, а тоді вщухає.
 */
const at = name =>
  new URL(`../img/live/cherry-blossom-girl-035-${name}.webp`, import.meta.url)
    .href;
export const images = {
  back: at('back'),
  girl: at('girl'),
  flowers: at('flowers'),
};

const rig = { gust: 0, lean: 0, torn: 0 };

const play = (timeline, rig) => {
  const ease = 'sine.inOut';

  timeline
    .to(rig, { gust: 1, duration: 1.1, ease: 'power2.inOut' }, 0.7)
    .fromTo(rig, { torn: 0 }, { torn: 1, duration: 4.6, ease: 'none' }, 1.1)
    // Дівчина нахиляється назустріч вітрові, та він сильніший
    .to(rig, { lean: -1, duration: 0.7, ease }, 0.5)
    .to(rig, { lean: 1, duration: 1.1, ease }, 1.2)
    .to(rig, { gust: 0.5, duration: 0.7, ease }, 2.3)
    .to(rig, { lean: 0.35, duration: 0.8, ease }, 2.5)
    .to(rig, { gust: 1, duration: 0.6, ease }, 3)
    .to(rig, { lean: 0.9, duration: 0.7, ease }, 3.3)
    .to(rig, { gust: 0, duration: 2.3, ease: 'power2.inOut' }, 4)
    .to(rig, { lean: 0, duration: 2, ease }, 4.4);
};

const back = /* glsl */ `
  // Хмари цвіту клубочаться: кожне місце ходить своїм маленьким колом
  float phase = TAU * (uLoop + 0.9 * textureLod(uNoise, point / 640.0, 0.0).r);
  float cloud = smoothstep(80.0, 170.0, point.y) * smoothstep(560.0, 470.0, point.y);
  color = paint(point - vec2(7.0 * sin(phase), 4.0 * cos(phase)) * cloud * uWake);

  // Туман пливе за вітром
  float mist = drift(point / vec2(760.0, 420.0), vec2(1.0, 0.1));
  float low = smoothstep(150.0, 300.0, point.y) * smoothstep(540.0, 430.0, point.y);
  color.rgb = mix(color.rgb, vec3(0.97, 0.84, 0.84), smoothstep(0.45, 0.95, mist) * low * 0.55 * uWake);

  // Сонце за нею то ясніше, то темніше
  float sun = spot(point, vec2(330.0, 215.0), vec2(330.0, 230.0));
  color.rgb += vec3(0.26, 0.17, 0.06) * sun * (0.35 + 0.3 * wave(1.0, 0.6)) * uWake;
`;

const girl = {
  vertex: /* glsl */ `
    float wind = 0.18 + uGust;
    // Волосся: що далі від шиї, то вільніше
    float hair = smoothstep(292.0, 245.0, photo.y) * smoothstep(112.0, 150.0, photo.y);
    float loose = smoothstep(30.0, 118.0, length((photo - vec2(326.0, 178.0)) * vec2(1.0, 0.9)));
    float ends = smoothstep(195.0, 265.0, photo.y) * smoothstep(52.0, 84.0, abs(photo.x - 326.0));
    float ripple = sin(TAU * uLoop * 8.0 - photo.x * 0.035 + photo.y * 0.02);
    float shiver = sin(TAU * uLoop * 13.0 - photo.x * 0.06 - photo.y * 0.05);
    point.x += hair * (loose * (13.0 * uGust + 4.5 * wind * ripple) + ends * (10.0 * uGust + 5.0 * wind * shiver));
    point.y += hair * (loose * 3.4 * wind * shiver - ends * 11.0 * uGust * step(326.0, photo.x));

    // Голова з пучком хитається на шиї
    float head = smoothstep(296.0, 262.0, photo.y);
    point = turn(point, vec2(328.0, 286.0), (0.055 * uLean + 0.012 * wave(1.0, 0.0)) * head);
    float bun = smoothstep(126.0, 96.0, photo.y);
    point = turn(point, vec2(328.0, 122.0), 0.05 * uLean * bun + 0.02 * uGust * shiver * bun);

    // Рукави наповнює вітер
    float sleeve = smoothstep(70.0, 128.0, abs(photo.x - 332.0)) * smoothstep(320.0, 470.0, photo.y);
    float flap = sin(TAU * uLoop * 7.0 - photo.y * 0.045 - photo.x * 0.02);
    point.x += sleeve * (12.0 * uGust + 5.5 * wind * flap);
    point.y -= sleeve * (7.0 * uGust + 2.5 * wind * flap) * smoothstep(400.0, 520.0, photo.y);

    // Плечі дихають, спина опукла
    float body = smoothstep(272.0, 330.0, photo.y);
    point += vec2((photo.x - 330.0) * 0.012, -3.5) * wave(2.0, 0.0) * body * smoothstep(560.0, 420.0, photo.y);
    vec2 side = (photo - vec2(330.0, 300.0)) / vec2(150.0, 330.0);
    depth += 44.0 * max(1.0 - dot(side, side), 0.0);
  `,
  fragment: /* glsl */ `
    color = paint(point);
    // Квіти в пучку мерехтять, край волосся підсвічує сонце
    color.rgb = glimmer(color.rgb, point, 5.0, 0.8 * smoothstep(125.0, 100.0, point.y) * uWake);
    float rim = color.a * smoothstep(0.98, 0.6, blur(point, 3.2).a);
    color.rgb += vec3(0.75, 0.42, 0.2) * rim * smoothstep(500.0, 300.0, point.y) * (0.3 + 0.2 * wave(1.0, 0.6)) * uWake;
  `,
};

const flowers = {
  vertex: /* glsl */ `
    float height = smoothstep(596.0, 480.0, photo.y);
    float ripple = sin(TAU * uLoop * 3.0 - photo.x * 0.016);
    float shiver = sin(TAU * uLoop * 9.0 - photo.x * 0.07 + photo.y * 0.05);
    point.x += height * (5.0 * ripple + 13.0 * uGust + 2.6 * uGust * shiver);
    point.y += height * (2.5 * ripple + 5.0 * uGust + 2.0 * uGust * shiver);
  `,
  fragment: /* glsl */ `
    color = paint(point);
    // Вітер котить квітами смугу світла
    float gleam = sheen(point, 0.25, mix(-120.0, 860.0, fract(uLoop * 2.0)), 80.0);
    color.rgb += color.rgb * (0.12 + 0.3 * uGust) * gleam * uWake;
  `,
};

const leaf = /* glsl */ `
  float soft = mix(0.2, 0.75, smoothstep(0.72, 1.0, vSeed.w));
  float body = petal(vShape, soft);
  vec3 tone = mix(vec3(0.93, 0.5, 0.62), vec3(1.0, 0.86, 0.89), 0.5 + 0.35 * vShape.y + 0.3 * (vSeed.y - 0.5));
  color = vec4(tone, 1.0) * body * mix(0.95, 0.6, smoothstep(0.72, 1.0, vSeed.w));
`;

// Пелюстки летять за вітром: ті самі позаду дівчини й перед нею
const petals = side => ({
  vertex: /* glsl */ `
    float life = fract(seed.x + uLoop * (seed.z > 0.5 ? 2.0 : 1.0));
    depth = mix(-170.0, 330.0, seed.w * seed.w);
    float reach = (825.0 - depth) / 825.0;
    point = vec2(-60.0 + 780.0 * life + 70.0 * uGust * (seed.y - 0.3), mix(40.0, 560.0, seed.y));
    point.y += 34.0 * sin(TAU * (life * 1.5 + seed.z)) - 46.0 * uGust * seed.z + 40.0 * life;
    float flip = TAU * (life * (3.0 + floor(seed.z * 4.0)) + seed.y);
    size = vec2(0.35 + 0.65 * abs(cos(flip)), 1.0) * mix(5.0, 9.5, seed.z) * mix(1.0, 1.25, reach);
    angle = flip * 0.5 + 1.3;
    vAlpha = step(0.0, (depth - 10.0) * ${side}.0) * smoothstep(0.0, 0.06, life) * smoothstep(1.0, 0.94, life);
  `,
  fragment: leaf,
});

// Ці зірвалися з квітів унизу
const torn = {
  vertex: /* glsl */ `
    float age = clamp(uTorn * 1.35 - seed.y * 0.35, 0.0, 1.0);
    float fly = pow(age, 1.4);
    point = vec2(70.0 + seed.x * 560.0, 480.0 + 80.0 * seed.z);
    point += vec2(430.0 * fly, -(120.0 + 330.0 * seed.z) * sin(age * 2.2) + 26.0 * sin(age * 11.0 + seed.w * 9.0));
    depth = 60.0 + 230.0 * seed.w * age;
    float flip = TAU * (age * (2.0 + 3.0 * seed.z) + seed.y);
    size = vec2(0.35 + 0.65 * abs(cos(flip)), 1.0) * mix(5.0, 9.0, seed.z);
    angle = flip * 0.6;
    vAlpha = smoothstep(0.0, 0.05, age) * smoothstep(1.0, 0.8, age);
  `,
  fragment: leaf,
};

export const World = ({ textures, timeline, wake }) => (
  <Painting timeline={timeline} wake={wake} rig={rig} play={play}>
    <Layer map={textures.back} z={-190} fragment={back} isSolid />
    <Motes count={70} {...petals(-1)} />
    <Layer
      map={textures.girl}
      area={[187, 37, 473, 575]}
      columns={32}
      rows={54}
      {...girl}
    />
    <Layer
      map={textures.flowers}
      area={[65, 435, 638, 590]}
      z={70}
      columns={40}
      rows={8}
      {...flowers}
    />
    <Motes count={70} {...torn} />
    <Motes count={70} {...petals(1)} />
  </Painting>
);
