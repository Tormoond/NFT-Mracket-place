import { Layer, Motes, Painting } from './live-paint';

/*
 * Magic Mushroom 0325: нічна карусель. Диск під шапкою розкручується, світло з
 * нього хвилями розтікається пластинками, а довкола ніжки кружляють світлячки.
 */
const at = name =>
  new URL(`../img/live/magic-mushroom-0325-${name}.webp`, import.meta.url).href;
export const images = {
  back: at('back'),
  small: at('small'),
  main: at('main'),
};

const rig = { spin: 0, glow: 0, pulse: 0 };

const play = (timeline, rig) =>
  timeline
    // Рівно одне коло: після нього диск стоїть так само, як на початку
    .to(rig, { spin: 1, duration: 5.8, ease: 'power2.inOut' }, 0.5)
    .to(rig, { glow: 1, duration: 1.8, ease: 'sine.inOut' }, 0.8)
    .fromTo(rig, { pulse: 0 }, { pulse: 1, duration: 2, ease: 'sine.out' }, 1.9)
    .fromTo(
      rig,
      { pulse: 0 },
      { pulse: 1, duration: 2.2, ease: 'sine.out', immediateRender: false },
      3.9
    )
    .to(rig, { glow: 0, duration: 1.8, ease: 'sine.inOut' }, 4.9);

// Хвиля світла, що біжить від диска
const ripple = /* glsl */ `
  float far = length((point - vec2(336.0, 232.0)) * vec2(1.0, 1.2));
  float front = (far - 30.0 - uPulse * 400.0) / 42.0;
  float ripple = exp(-front * front) * (1.0 - uPulse) * smoothstep(0.0, 0.06, uPulse);
`;

const back = /* glsl */ `
  color = paint(point);
  ${ripple}
  // Бірюзові капелюшки позаду наливаються світлом
  float neon = smoothstep(0.15, 0.7, color.g);
  color.rgb *= 1.0 + neon * (0.16 * wave(3.0, point.x / 400.0) + 0.3 * uGlow) * uWake;
  float halo = spot(point, vec2(335.0, 80.0), vec2(330.0, 230.0)) + 0.7 * spot(point, vec2(510.0, 120.0), vec2(150.0, 150.0));
  float mist = drift(point / vec2(700.0, 500.0), vec2(0.3, -0.2));
  color.rgb += vec3(0.0, 0.55, 0.5) * halo * mist * (0.12 + 0.42 * uGlow) * uWake;
  color.rgb += vec3(0.5, 0.28, 0.08) * ripple * 0.3 * uWake;
`;

const small = {
  vertex: /* glsl */ `
    float right = step(340.0, photo.x);
    float height = smoothstep(585.0, 440.0, photo.y);
    vec2 root = mix(vec2(128.0, 600.0), vec2(540.0, 600.0), right);
    point = turn(point, root, 0.06 * wave(1.0, 0.25 + right * 0.4) * height);
    point.y += 5.0 * height * wave(2.0, right * 0.35);
  `,
  fragment: /* glsl */ `
    color = paint(point);
    color.rgb = glimmer(color.rgb, point, 4.0, uWake);
    // До правого гриба докочується хвиля від великого
    float ember = smoothstep(0.1, 0.4, color.r - color.b);
    float reached = exp(-pow((uPulse - 0.7) / 0.16, 2.0));
    color.rgb += color.rgb * ember * (0.12 + 0.45 * reached) * (1.0 - 0.6 * color.rgb) * uWake;
  `,
};

const main = {
  vertex: /* glsl */ `
    // Шапка з лопатями рухома, ніжка тримає
    float away = smoothstep(46.0, 64.0, abs(photo.x - 333.0));
    float cap = max(smoothstep(330.0, 285.0, photo.y), away * smoothstep(392.0, 364.0, photo.y));
    float across = (photo.x - 333.0) / 315.0;
    float relief = 95.0 * (1.0 - across * across);
    vec2 look = vec2(0.13 * wave(1.0, 0.0), 0.05 * wave(1.0, 0.25));
    point = mix(point, face(point, vec2(333.0, 200.0), relief, look), cap);
    point = turn(point, vec2(333.0, 330.0), 0.05 * wave(1.0, 0.08) * cap);
    depth += relief * 0.5 * cap;

    // Лопаті важкі, тож наздоганяють шапку
    float lobes = smoothstep(210.0, 350.0, photo.y) * away * cap;
    point.x += lobes * (8.0 * wave(1.0, -0.14) + 2.5 * sin(TAU * uLoop * 4.0 + photo.x * 0.05));
    point.y += lobes * 4.0 * sin(TAU * uLoop * 3.0 + photo.x * 0.03);
    // Кінчики шапки махають, мов крила
    float tips = smoothstep(0.55, 1.0, abs(across)) * cap;
    point.y += tips * 9.0 * wave(2.0, 0.3);
  `,
  fragment: /* glsl */ `
    // Центр пластинок вищий за центр диска, бо диск опуклий
    vec2 rim = vec2(88.0, 56.0);
    vec2 hub = vec2(341.0, 222.0);
    vec2 q = vec2(0.0);
    for (int i = 0; i < 4; i += 1) {
      hub = mix(vec2(341.0, 222.0), vec2(333.0, 235.0), min(length(q), 1.0));
      q = (point - hub) / rim;
    }
    vec4 turned = paint(hub + spin(-TAU * uSpin) * q * rim);
    color = mix(paint(point), turned, smoothstep(0.96, 0.84, length(q)) * uWake);

    ${ripple}
    vec3 base = color.rgb;
    float under = smoothstep(172.0, 200.0, point.y) * smoothstep(376.0, 350.0, point.y);
    float gills = smoothstep(0.1, 0.4, base.r - base.b) * under;
    float neon = smoothstep(0.1, 0.4, base.g - base.r);
    float flow = textureLod(uNoise, vec2(atan(point.y - 200.0, point.x - 333.0) * 2.0, far / 420.0 - uLoop), 0.0).g;
    vec3 light = base * gills * (ripple * vec3(1.3, 1.1, 0.7) + smoothstep(0.5, 0.9, flow) * (0.35 + 0.5 * uGlow));
    light += base * neon * (0.15 + 0.35 * uGlow + 0.7 * ripple + 0.15 * wave(3.0, point.x / 300.0));

    // Крапки на шапці — мов зорі, і шапкою ковзає відблиск
    float top = smoothstep(210.0, 176.0, point.y);
    color.rgb = mix(base, glimmer(base, point, 5.0, 1.0), top * uWake);
    light += base * top * sheen(point, 0.35, mix(-160.0, 980.0, fract(uLoop + 0.15)), 60.0) * 0.8;

    // Ніжкою до диска підіймаються соки
    float stalk = smoothstep(290.0, 330.0, point.y) * smoothstep(120.0, 60.0, abs(point.x - 333.0));
    float gap = (point.y - mix(640.0, 250.0, fract(uLoop * 3.0))) / 34.0;
    light += base * stalk * exp(-gap * gap) * vec3(0.5, 0.65, 0.5);

    color.rgb += light * (1.0 - 0.7 * color.rgb) * uWake;
  `,
};

// Світлячки облітають ніжку: одні й ті самі позаду неї та спереду
const fireflies = side => ({
  vertex: /* glsl */ `
    float way = TAU * (seed.x + uLoop * (seed.y > 0.6 ? 2.0 : 1.0));
    float wide = mix(95.0, 270.0, seed.z);
    point = vec2(333.0 + cos(way) * wide, mix(330.0, 560.0, seed.w) + sin(way) * wide * 0.22 + 14.0 * wave(3.0, seed.z));
    depth = sin(way) * wide * 0.8;
    size = vec2(mix(9.0, 19.0, seed.y));
    vAlpha = step(0.0, sin(way) * ${side}.0) * (0.6 + 0.4 * wave(4.0 + floor(seed.w * 5.0), seed.z)) * (0.7 + 0.3 * uGlow);
  `,
  fragment: /* glsl */ `
    float gap = length(vShape);
    vec3 tone = mix(vec3(0.95, 0.85, 0.3), vec3(0.2, 0.95, 0.8), step(0.55, vSeed.z));
    color.rgb = tone * exp(-gap * gap * 6.0) * smoothstep(1.0, 0.7, gap) * 0.55 + vec3(1.0, 1.0, 0.85) * smoothstep(0.3, 0.12, gap);
  `,
});

export const World = ({ textures, timeline, wake }) => (
  <Painting timeline={timeline} wake={wake} rig={rig} play={play}>
    <Layer map={textures.back} z={-230} fragment={back} isSolid />
    <Layer
      map={textures.small}
      area={[25, 404, 645, 590]}
      z={-70}
      columns={30}
      rows={10}
      {...small}
    />
    <Motes count={26} {...fireflies(-1)} />
    <Layer
      map={textures.main}
      area={[15, 54, 653, 590]}
      columns={48}
      rows={36}
      {...main}
    />
    <Motes count={26} {...fireflies(1)} />
  </Painting>
);
