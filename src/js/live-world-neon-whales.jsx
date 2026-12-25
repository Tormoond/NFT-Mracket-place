import { Layer, Motes, Painting } from './live-paint';

/*
 * Neon Whales: верхній кит пливе небом, хвиля йде тілом від хвоста до голови.
 * Під ним течуть смуги сяйва, а другий кит вистрибує з води й падає назад.
 */
const at = name =>
  new URL(`../img/live/neon-whales-${name}.webp`, import.meta.url).href;
export const images = {
  back: at('back'),
  swimmer: at('swimmer'),
  jumper: at('jumper'),
};

const rig = { jump: 0, dive: 0, splash: 0, glow: 0, song: 0 };

const play = (timeline, rig) =>
  timeline
    // Набирає розгону під водою й вистрибує
    .to(rig, { dive: 1, duration: 0.7, ease: 'power2.inOut' }, 1.1)
    .to(rig, { jump: 1, dive: 0, duration: 0.85, ease: 'power2.out' }, 1.8)
    .fromTo(
      rig,
      { splash: 0 },
      { splash: 1, duration: 1.5, ease: 'none' },
      1.95
    )
    .to(rig, { glow: 1, duration: 0.3 }, 1.9)
    .to(rig, { jump: 0, duration: 0.7, ease: 'power2.in' }, 2.9)
    .fromTo(
      rig,
      { splash: 0 },
      { splash: 1, duration: 1.7, ease: 'none', immediateRender: false },
      3.55
    )
    .to(rig, { dive: 0.8, duration: 0.35, ease: 'power2.out' }, 3.6)
    .to(rig, { dive: 0, duration: 1.4, ease: 'sine.inOut' }, 4.2)
    .to(rig, { glow: 0, duration: 1.6 }, 3.8)
    // Верхній відповідає піснею
    .fromTo(
      rig,
      { song: 0 },
      { song: 1, duration: 2.6, ease: 'power1.out' },
      4.1
    );

const back = /* glsl */ `
  // Смуги течуть, кожна зі своєю швидкістю
  float pace = textureLod(uNoise, vec2(0.31, point.y / 620.0), 0.0).r;
  vec2 way = vec2(mix(50.0, 210.0, pace), 0.0);
  float a = fract(uLoop);
  float b = fract(uLoop + 0.5);
  float water = smoothstep(474.0, 500.0, point.y);
  vec2 bend = vec2(3.0 * water * sin(point.y * 0.16 + TAU * uLoop * 4.0),
    mix(6.0, 2.0, water) * sin(point.x / 62.0 + point.y / 90.0 - TAU * uLoop * 2.0));
  // Зорі на темному небі стоять на місці
  float still = smoothstep(210.0, 120.0, point.y);
  vec4 first = paint(point - way * (a - 0.5) * (1.0 - still) + bend);
  vec4 second = paint(point - way * (b - 0.5) * (1.0 - still) + bend);
  color = mix(paint(point), mix(first, second, abs(a * 2.0 - 1.0)), uWake);

  // Сяйво розгоряється хвилями
  float light = smoothstep(0.35, 0.9, color.g);
  float flow = drift(vec2(point.x / 700.0, point.y / 230.0), vec2(0.6, 0.0));
  color.rgb *= 1.0 + light * (flow - 0.4) * 0.5 * uWake;
  color.rgb = glimmer(color.rgb, point, 4.0, 0.8 * still * uWake);

  // Пісня розходиться від голови кита
  for (int i = 0; i < 3; i += 1) {
    float age = clamp(uSong * 1.5 - float(i) * 0.25, 0.0, 1.0);
    float ring = (length((point - vec2(418.0, 92.0)) * vec2(1.0, 1.15)) - 14.0 - age * 270.0) / (2.0 + age * 8.0);
    color.rgb += vec3(0.25, 0.85, 1.0) * exp(-ring * ring) * sin(age * 3.1416) * 0.42 * uWake;
  }
  // Відсвіт стрибка у воді
  color.rgb += vec3(0.05, 0.4, 0.5) * uGlow * water * spot(point, vec2(350.0, 590.0), vec2(290.0, 90.0)) *
    (0.88 + 0.12 * sin(point.y * 0.4 - TAU * uLoop * 12.0)) * uWake;
`;

const swimmer = {
  vertex: /* glsl */ `
    float tail = 1.0 - clamp(photo.x / 425.0, 0.0, 1.0);
    float beat = TAU * (uLoop * 3.0 - tail * 0.62);

    // Плавці веслують
    float left = smoothstep(148.0, 208.0, photo.y) * smoothstep(318.0, 296.0, photo.x);
    float right = smoothstep(148.0, 224.0, photo.y) * smoothstep(306.0, 322.0, photo.x);
    point = turn(point, vec2(300.0, 138.0), (0.5 * sin(TAU * uLoop * 3.0 - 0.6) + 0.12) * left);
    point = turn(point, vec2(346.0, 146.0), (0.38 * sin(TAU * uLoop * 3.0 - 1.1) + 0.1) * right);

    // Хвиля тілом: що ближче до хвоста, то ширша
    point.y += (3.0 + 40.0 * tail * tail) * sin(beat);
    point.x += 6.0 * tail * cos(beat);
    push.z += 34.0 * tail * sin(beat + 0.8);
    point = turn(point, vec2(300.0, 125.0), 0.05 * wave(1.0, 0.1) - 0.05 * sin(uSong * 3.1416));
    point += vec2(24.0 * wave(1.0, 0.0), 11.0 * wave(1.0, 0.3));
  `,
  fragment: /* glsl */ `
    color = paint(point);
    // Світло біжить від хвоста до голови
    float pulse = exp(-pow((point.x - mix(-90.0, 540.0, fract(uLoop * 2.0))) / 44.0, 2.0));
    float white = smoothstep(0.55, 0.95, color.r);
    color.rgb += (vec3(0.1, 0.5, 0.55) * pulse + vec3(0.9, 0.5, 0.9) * white * pulse) * color.a * uWake;
    color.rgb *= 1.0 + 0.1 * wave(2.0, 0.0) + 0.3 * sin(uSong * 3.1416) * uWake;
  `,
};

const jumper = {
  vertex: /* glsl */ `
    float nose = smoothstep(470.0, 235.0, photo.x);
    point = turn(point, vec2(420.0, 600.0), (0.2 * uJump - 0.07 * uDive) * smoothstep(0.0, 0.4, nose));
    point.y += 16.0 * uDive - 30.0 * uJump * nose + 3.0 * wave(3.0, photo.x / 300.0);
    // Плавець відстає
    float fin = smoothstep(530.0, 585.0, photo.y) * smoothstep(330.0, 290.0, photo.x);
    point.x += fin * (12.0 * uJump + 4.0 * wave(3.0, 0.2));
  `,
  fragment: /* glsl */ `
    color = paint(point);
    color.rgb *= 1.0 + 0.35 * uGlow * uWake;
    // Низ тане у воді
    color *= 1.0 - 0.92 * smoothstep(558.0, 588.0, point.y) * uJump * uWake;
  `,
};

const splash = {
  vertex: /* glsl */ `
    // Краплі зриваються не всі разом
    float age = (uSplash - seed.z * 0.3) * 1.45;
    float along = mix(236.0, 500.0, seed.x);
    vec2 speed = vec2((seed.y - 0.5) * 170.0, -(110.0 + 210.0 * seed.w));
    point = vec2(along, 586.0) + speed * age + vec2(0.0, 330.0 * age * age);
    depth = 60.0 + 170.0 * seed.y * age;
    size = vec2(mix(1.6, 5.4, seed.z)) * (1.15 - 0.5 * age);
    vAlpha = step(0.0, age) * step(uSplash, 0.999) * smoothstep(1.0, 0.7, age);
  `,
  fragment: /* glsl */ `
    float inside = smoothstep(1.0, 0.45, length(vShape));
    color = vec4(mix(vec3(0.1, 0.8, 0.95), vec3(0.95, 0.75, 1.0), step(0.72, vSeed.w)), 0.75) * inside;
  `,
};

// Світні кулі здіймаються з води, кілька пилинок тягнеться за китом
const orbs = {
  vertex: /* glsl */ `
    float life = fract(seed.x + uLoop);
    point = vec2(seed.y * 700.0 - 20.0 + 18.0 * wave(2.0, seed.z), 600.0 - life * 560.0);
    depth = mix(-60.0, 240.0, seed.w);
    size = vec2(mix(2.0, 6.5, seed.z * seed.z));
    vAlpha = sin(life * 3.1416) * (0.65 + 0.35 * wave(5.0, seed.w));
  `,
  fragment: /* glsl */ `
    float radius = length(vShape);
    float core = smoothstep(0.5, 0.3, radius);
    float halo = exp(-radius * radius * 5.0) * smoothstep(1.0, 0.8, radius);
    color.rgb = mix(vec3(0.15, 0.85, 1.0), vec3(1.0, 0.45, 0.85), step(0.65, vSeed.w)) * (halo * 0.6 + core * 0.8);
  `,
};

export const World = ({ textures, timeline, wake }) => (
  <Painting timeline={timeline} wake={wake} rig={rig} play={play}>
    <Layer map={textures.back} z={-170} fragment={back} isSolid />
    <Layer
      map={textures.swimmer}
      area={[0, 64, 443, 236]}
      z={-20}
      columns={44}
      rows={18}
      {...swimmer}
    />
    <Layer
      map={textures.jumper}
      area={[219, 497, 538, 590]}
      columns={26}
      rows={10}
      {...jumper}
    />
    <Motes count={90} {...splash} />
    <Motes count={26} {...orbs} />
  </Painting>
);
