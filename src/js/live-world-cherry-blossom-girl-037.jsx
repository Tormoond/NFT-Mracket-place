import { Layer, Motes, Painting } from './live-paint';

/*
 * Cherry Blossom Girl 037: світанок. Між деревами пливе туман, з поля
 * здіймаються паперові ліхтарики, і дівчина проводжає їх поглядом.
 */
const at = name =>
  new URL(`../img/live/cherry-blossom-girl-037-${name}.webp`, import.meta.url)
    .href;
export const images = {
  back: at('back'),
  girl: at('girl'),
  flowers: at('flowers'),
};

const rig = { look: 0, lift: 0, sun: 0 };

const play = (timeline, rig) => {
  const ease = 'sine.inOut';

  timeline
    .to(rig, { look: -1, lift: 0.5, duration: 1.7, ease }, 0.4)
    .to(rig, { sun: 1, duration: 3, ease }, 0.3)
    // Поволі веде очима вгору й праворуч
    .to(rig, { look: 1, lift: 1, duration: 2.6, ease }, 2.3)
    .to(rig, { look: 0, lift: 0, duration: 1.6, ease }, 5.2)
    .to(rig, { sun: 0, duration: 3, ease }, 3.8);
};

const back = /* glsl */ `
  color = paint(point);
  // Сонце сходить просто за дівчиною
  vec2 place = vec2(330.0, mix(420.0, 340.0, uSun));
  float gap = length((point - place) * vec2(1.0, 1.25));
  color.rgb += vec3(0.55, 0.3, 0.12) * exp(-gap / 150.0) * (0.25 + 0.55 * uSun) * uWake;
  // Проміння повільно обертається
  float around = atan(point.y - place.y, point.x - place.x);
  float rays = pow(0.5 + 0.5 * sin(around * 14.0 + TAU * uLoop), 3.0) * (0.5 + 0.5 * sin(around * 5.0 - TAU * uLoop));
  color.rgb += vec3(0.6, 0.34, 0.16) * rays * exp(-gap / 210.0) * smoothstep(60.0, 150.0, gap) * 0.5 * uSun * uWake;

  // Туман пливе між деревами двома шарами
  float far = drift(point / vec2(620.0, 210.0), vec2(1.0, 0.0));
  float near = drift(point / vec2(900.0, 330.0) + 0.4, vec2(-1.0, 0.0));
  float band = smoothstep(170.0, 235.0, point.y) * smoothstep(370.0, 320.0, point.y);
  color.rgb = mix(color.rgb, vec3(0.8, 0.68, 0.72), smoothstep(0.4, 0.85, far) * band * 0.7 * uWake);
  float field = smoothstep(320.0, 380.0, point.y) * smoothstep(520.0, 450.0, point.y);
  color.rgb = mix(color.rgb, vec3(1.0, 0.76, 0.6), smoothstep(0.45, 0.9, near) * field * 0.55 * uWake);
`;

const birds = {
  vertex: /* glsl */ `
    // Клин пролітає небом один раз за цикл
    float row = floor(seed.x * 7.0) - 3.0;
    float life = uLoop * 1.25 - 0.1 - abs(row) * 0.012;
    point = vec2(-60.0 + 800.0 * life - abs(row) * 24.0, 118.0 + row * 13.0 - 70.0 * life + 5.0 * wave(3.0, seed.y));
    depth = -160.0;
    size = vec2(12.0);
    vAlpha = 0.75 * smoothstep(0.0, 0.05, life) * smoothstep(1.0, 0.95, life);
  `,
  fragment: /* glsl */ `
    float body = bird(vShape, sin(TAU * uLoop * 13.0 + vSeed.x * 6.0));
    color = vec4(vec3(0.27, 0.2, 0.28), 1.0) * body;
  `,
};

// Ліхтарики: більшість далеко в полі, кілька — перед самим глядачем
const lanterns = side => ({
  vertex: /* glsl */ `
    float isNear = step(0.8, seed.z);
    float life = fract(seed.x + uLoop);
    depth = mix(mix(-190.0, -60.0, seed.w), 150.0, isNear);
    float away = mix(fract(seed.y * 1.7), step(0.5, seed.y) * 0.78 + 0.11 * seed.w, isNear);
    point = vec2(20.0 + 620.0 * away, 500.0 - 560.0 * life);
    point.x += 16.0 * sin(TAU * (uLoop + seed.y)) + 26.0 * life;
    size = vec2(1.0) * mix(mix(17.0, 34.0, seed.w), 52.0, isNear);
    angle = 0.12 * sin(TAU * (uLoop * 2.0 + seed.y));
    vAlpha = smoothstep(0.0, 0.14, life) * smoothstep(1.0, 0.86, life) * step(0.0, (isNear - 0.5) * ${side}.0);
  `,
  fragment: /* glsl */ `
    // Папір розширюється догори, знизу горить вогник
    vec2 q = vShape / vec2(0.36, 0.5);
    float wide = 0.82 + 0.18 * q.y;
    vec2 box = abs(vec2(q.x / wide, q.y)) - 0.8;
    float outside = length(max(box, 0.0)) + min(max(box.x, box.y), 0.0) - 0.2;
    float paper = smoothstep(0.05, -0.05, outside);
    float flicker = 0.9 + 0.1 * sin(TAU * (uLoop * 17.0 + vSeed.y * 5.0));
    float fire = exp(-dot(vec2(q.x, q.y + 0.75), vec2(q.x, q.y + 0.75)) * 1.1) * flicker;
    float ribs = 1.0 - 0.2 * smoothstep(0.86, 1.0, abs(sin(q.y * 6.0)));
    vec3 tone = mix(vec3(0.9, 0.36, 0.2), vec3(1.0, 0.86, 0.55), fire) * ribs;
    float halo = exp(-dot(vShape, vShape) * 5.0) * smoothstep(1.0, 0.6, length(vShape));
    color = vec4(tone * paper, paper * 0.94);
    color.rgb += vec3(1.0, 0.52, 0.22) * halo * 0.38 * flicker * (1.0 - paper);
  `,
});

const girl = {
  vertex: /* glsl */ `
    // Голова повертається в об'ємі: видно то один бік зачіски, то другий
    vec2 side = (photo - vec2(328.0, 150.0)) / vec2(125.0, 145.0);
    float dome = max(1.0 - dot(side, side), 0.0);
    float head = smoothstep(290.0, 246.0, photo.y);
    point = mix(point, face(point, vec2(328.0, 190.0), -78.0 * sqrt(dome), vec2(uLook * 0.3, uLift * 0.12)), head);
    point = turn(point, vec2(326.0, 270.0), (-0.05 * uLook) * head);
    point.y += 5.0 * uLift * head;

    // Пасма наздоганяють голову
    float left = limb(photo, vec2(262.0, 212.0), vec2(258.0, 262.0)) * smoothstep(292.0, 270.0, photo.x) * head;
    float right = limb(photo, vec2(388.0, 205.0), vec2(400.0, 258.0)) * smoothstep(356.0, 376.0, photo.x) * head;
    point.x += (left + right) * (5.0 * wave(3.0, photo.y / 160.0) - 6.0 * uLook);
    point.x += head * smoothstep(60.0, 110.0, abs(photo.x - 328.0)) * 2.6 * wave(4.0, photo.y / 200.0);

    // Кімоно дихає, рукави ледь колишуться
    float body = smoothstep(300.0, 360.0, photo.y) * smoothstep(596.0, 470.0, photo.y);
    point += vec2((photo.x - 330.0) * 0.018, -4.5) * wave(2.0, 0.0) * body;
    float sleeve = smoothstep(80.0, 150.0, abs(photo.x - 326.0)) * smoothstep(380.0, 520.0, photo.y);
    point.x += 5.0 * wave(2.0, photo.y / 260.0) * sleeve;
    depth += 40.0 * sqrt(dome) * head + 20.0 * body;
  `,
  fragment: /* glsl */ `
    color = paint(point);
    // Світанок обводить її світлом
    float rim = color.a * smoothstep(0.98, 0.55, blur(point, 3.4).a);
    color.rgb += vec3(1.0, 0.5, 0.24) * rim * (0.12 + 0.55 * uSun) * smoothstep(560.0, 420.0, point.y) * uWake;
    // Прозора заколка ловить промінь
    float star = glint(point, vec2(345.0, 86.0), 26.0 + 22.0 * uSun);
    color.rgb += vec3(0.85, 1.0, 0.95) * star * uSun * (0.55 + 0.25 * wave(5.0, 0.0)) * color.a * uWake;
  `,
};

const flowers = {
  vertex: /* glsl */ `
    float height = smoothstep(598.0, 490.0, photo.y);
    point.x += height * 6.5 * wave(2.0, -photo.x / 500.0);
    point.y += height * 3.0 * wave(2.0, 0.2 - photo.x / 330.0);
  `,
  fragment: /* glsl */ `
    color = paint(point);
    color.rgb += color.rgb * vec3(0.5, 0.25, 0.1) * (0.1 + 0.4 * uSun) * uWake;
  `,
};

// Поодинокі пелюстки спокійно падають
const petals = {
  vertex: /* glsl */ `
    float life = fract(seed.x + uLoop);
    depth = mix(-60.0, 290.0, seed.w);
    point = vec2(fract(seed.y * 1.3 + 0.1) * 700.0 - 20.0 + 46.0 * sin(TAU * (life * 2.0 + seed.z)), -40.0 + 690.0 * life);
    float flip = TAU * (life * (2.0 + floor(seed.z * 3.0)) + seed.y);
    size = vec2(0.35 + 0.65 * abs(cos(flip)), 1.0) * mix(4.5, 8.0, seed.z);
    angle = 0.9 * sin(TAU * (life * 2.0 + seed.z)) + seed.y * 6.0;
    vAlpha = smoothstep(0.0, 0.05, life) * smoothstep(1.0, 0.94, life);
  `,
  fragment: /* glsl */ `
    float body = petal(vShape, mix(0.2, 0.8, smoothstep(0.7, 1.0, vSeed.w)));
    vec3 tone = mix(vec3(0.95, 0.47, 0.6), vec3(1.0, 0.85, 0.84), 0.5 + 0.4 * vShape.y);
    color = vec4(tone, 1.0) * body * 0.9;
  `,
};

export const World = ({ textures, timeline, wake }) => (
  <Painting timeline={timeline} wake={wake} rig={rig} play={play}>
    <Layer map={textures.back} z={-240} fragment={back} isSolid />
    <Motes count={7} {...birds} />
    <Motes count={16} {...lanterns(-1)} />
    <Layer
      map={textures.girl}
      area={[171, 21, 499, 590]}
      columns={34}
      rows={52}
      {...girl}
    />
    <Layer
      map={textures.flowers}
      area={[80, 468, 632, 590]}
      z={70}
      columns={36}
      rows={6}
      {...flowers}
    />
    <Motes count={16} {...lanterns(1)} />
    <Motes count={16} {...petals} />
  </Painting>
);
