import { Layer, Motes, Painting } from './live-paint';

/*
 * Rusted Key: ключ висить на світному годиннику. Його відтягують і відпускають:
 * маятник гойдається щораз тихіше, з нього сиплеться іржа, з отвору б'є світло.
 */
const at = name =>
  new URL(`../img/live/rusted-key-${name}.webp`, import.meta.url).href;
export const images = {
  back: at('back'),
  shadow: at('shadow'),
  key: at('key'),
};

const rig = { angle: 0, late: 0, shine: 0, glow: 0, fall: 0 };

const play = (timeline, rig) => {
  timeline
    .to(
      rig,
      { angle: -0.38, late: -0.38, duration: 0.95, ease: 'power2.inOut' },
      0.2
    )
    .to(rig, { glow: 1, duration: 0.5, ease: 'power2.in' }, 0.95)
    .to(rig, { glow: 0.45, duration: 2.6, ease: 'power2.out' }, 1.5)
    .to(rig, { glow: 0, duration: 1.4, ease: 'power2.inOut' }, 5.4)
    .fromTo(rig, { fall: 0 }, { fall: 1, duration: 4.6, ease: 'none' }, 1.35)
    .fromTo(
      rig,
      { shine: 0 },
      { shine: 1, duration: 1.3, ease: 'sine.inOut' },
      5.2
    );

  // Коливання згасають, а тінь на стіні ледь запізнюється
  [0.31, -0.24, 0.175, -0.12, 0.075, -0.035, 0].forEach((angle, index) => {
    const start = 1.2 + index * 0.68;
    const move = { duration: 0.68, ease: 'sine.inOut' };
    timeline
      .to(rig, { angle, ...move }, start)
      .to(rig, { late: angle, ...move }, start + 0.05);
  });
};

const back = /* glsl */ `
  const vec2 hole = vec2(154.0, 126.0);
  // Стрілка на світному колі обходить повне коло за цикл
  color = paint(point);
  color = mix(color, spinDisc(color, point, vec4(hole, 49.0, 49.0), TAU * uLoop), uWake);

  vec2 gap = point - hole;
  float radius = length(gap);
  float angle = atan(gap.y, gap.x);
  // Промені з отвору лягають на стіну
  float rays = 0.5 + 0.5 * sin(angle * 9.0 + uAngle * 7.0 + 0.8 * wave(1.0, 0.0));
  rays *= 0.6 + 0.4 * sin(angle * 23.0 - uAngle * 11.0);
  float light = uGlow * smoothstep(620.0, 90.0, radius);
  color.rgb += vec3(0.55, 0.36, 0.1) * light * (0.25 + 0.75 * rays * rays) * uWake;
  float inside = smoothstep(50.0, 44.0, radius);
  color.rgb += vec3(0.5, 0.36, 0.14) * inside * (uGlow * 0.55 + 0.08 * wave(3.0, 0.0)) * uWake;
`;

const shadow = {
  vertex: /* glsl */ `
    // Коли ключ відлітає від стіни, тінь відходить далі
    point = turn(point, vec2(139.0, 145.0), uLate);
    point += vec2(-14.0, 18.0) * abs(uLate) * 2.4;
  `,
  fragment: /* glsl */ `
    color = paint(point) * (1.0 - 0.35 * abs(uLate) * uWake);
  `,
};

const key = {
  vertex: /* glsl */ `
    point = turn(point, vec2(154.0, 126.0), uAngle);
    // Кінець ключа ледь хитається до глядача
    float reach = length(photo - vec2(154.0, 126.0)) / 640.0;
    push.z += reach * (44.0 * wave(2.0, 0.0) * (0.25 + 2.0 * abs(uAngle)) + 60.0 * abs(uAngle));
  `,
  fragment: /* glsl */ `
    color = paint(point);
    float radius = length(point - vec2(154.0, 126.0));
    // Світло з отвору на внутрішньому краї кільця
    color.rgb += vec3(1.0, 0.62, 0.2) * exp(-max(radius - 50.0, 0.0) / 13.0) * uGlow * 0.8 * color.a * uWake;

    // Іскра біжить від кільця до борідки
    float along = dot(point - vec2(154.0, 126.0), vec2(0.768, 0.64));
    float band = exp(-pow((along - mix(-260.0, 800.0, uShine)) / 26.0, 2.0));
    float edge = clamp(paint(point).a * 4.0 - paint(point + vec2(3.0, -3.0)).a - paint(point - vec2(3.0, -3.0)).a -
      paint(point + vec2(3.0)).a - paint(point - vec2(3.0)).a, 0.0, 1.0);
    color.rgb += vec3(0.55, 1.0, 0.92) * band * (0.28 + edge) * color.a * uWake;
  `,
};

const flakes = {
  vertex: /* glsl */ `
    // Відриваються від ключа й падають, кружляючи
    float age = (uFall - seed.x * 0.62) / 0.38;
    float along = mix(120.0, 600.0, seed.y);
    point = vec2(154.0, 126.0) + vec2(0.768, 0.64) * along;
    point += vec2((seed.z - 0.5) * 120.0 * age + 16.0 * sin(age * 9.0 + seed.w * 6.0), 70.0 * age + 420.0 * age * age);
    depth = 20.0 + 150.0 * seed.w * age;
    angle = age * 14.0 * (seed.z - 0.5) + seed.w * 6.0;
    size = vec2(mix(2.0, 5.5, seed.w), mix(1.4, 4.0, seed.z) * (0.35 + 0.65 * abs(cos(age * 11.0 + seed.y * 6.0))));
    vAlpha = step(0.0, age) * smoothstep(1.0, 0.8, age);
  `,
  fragment: /* glsl */ `
    float inside = step(abs(vShape.x) + abs(vShape.y) * (0.7 + 0.5 * vSeed.x), 0.95);
    color = vec4(mix(vec3(0.32, 0.12, 0.07), vec3(0.85, 0.42, 0.16), vSeed.z), 1.0) * inside;
  `,
};

export const World = ({ textures, timeline, wake }) => (
  <Painting timeline={timeline} wake={wake} rig={rig} play={play} sway={[4, 3]}>
    <Layer map={textures.back} z={-40} fragment={back} isSolid />
    <Layer map={textures.shadow} z={-40} columns={4} rows={4} {...shadow} />
    <Layer
      map={textures.key}
      area={[13, 0, 644, 547]}
      columns={16}
      rows={14}
      {...key}
    />
    <Motes count={46} {...flakes} />
  </Painting>
);
