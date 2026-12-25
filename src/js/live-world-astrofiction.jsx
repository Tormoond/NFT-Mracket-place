import { Layer, Motes, Painting } from './live-paint';

/*
 * Astrofiction: ретроплакат. За астронавткою сходить сонце, промені обертаються,
 * світло пробігає по візору. Сама вона ширяє в невагомості й проводжає його
 * поглядом.
 */
export const images = {
  back: new URL('../img/live/astrofiction-back.webp', import.meta.url).href,
  girl: new URL('../img/live/astrofiction-girl.webp', import.meta.url).href,
};

const rig = { sun: 0, sweep: 0, glance: 0, blink: 0, alarm: 0 };

const play = (timeline, rig) => {
  const blink = at =>
    timeline
      .to(rig, { blink: 1, duration: 0.09, ease: 'power2.in' }, at)
      .to(rig, { blink: 0, duration: 0.15, ease: 'power2.out' }, at + 0.12);

  timeline
    .to(rig, { sun: 1, duration: 1.8, ease: 'power3.out' }, 0.3)
    .to(rig, { sun: 0, duration: 1.4, ease: 'power2.in' }, 5.4)
    // Погляд услід за світлом
    .to(rig, { glance: -1, duration: 0.3, ease: 'power3.out' }, 1.35)
    .fromTo(
      rig,
      { sweep: 0 },
      { sweep: 1, duration: 2.7, ease: 'sine.inOut' },
      1.5
    )
    .to(rig, { glance: 1, duration: 1.7, ease: 'sine.inOut' }, 2.05)
    .to(rig, { glance: 0, duration: 0.3, ease: 'power3.out' }, 4.45)
    .to(rig, { alarm: 1, duration: 0.3 }, 2.6)
    .to(rig, { alarm: 0, duration: 0.6 }, 4.8);
  blink(1.3);
  blink(4.4);
  blink(4.75);
  blink(6.3);
};

const back = /* glsl */ `
  color = paint(point);
  vec2 gap = point - vec2(330.0, 190.0);
  float radius = length(gap);
  float reach = uSun * 620.0;
  // Чотирнадцять променів; за цикл обертаються рівно на два проміжки
  float rays = sin(atan(gap.y, gap.x) * 14.0 + TAU * uLoop * 2.0);
  float edge = fwidth(rays) + 0.02;
  float lit = smoothstep(-edge, edge, rays) * smoothstep(reach, reach - 170.0, radius);
  color.rgb = mix(color.rgb, vec3(0.95, 0.72, 0.24), lit * 0.55 * uWake);
  // Диск сонця з кільцями, як на старому плакаті
  float disc = 205.0 * uSun + 6.0 * wave(2.0, 0.0) * uSun;
  float rim = smoothstep(1.5, -1.5, radius - disc) * smoothstep(0.02, 0.1, uSun);
  color.rgb = mix(color.rgb, mix(vec3(0.98, 0.84, 0.42), vec3(0.93, 0.5, 0.18), radius / 240.0), rim * uWake);
  float halo = smoothstep(3.0, 0.0, abs(radius - disc * 1.17)) + 0.6 * smoothstep(2.0, 0.0, abs(radius - disc * 1.3));
  color.rgb = mix(color.rgb, vec3(0.97, 0.8, 0.4), halo * uSun * 0.7 * uWake);
  // Зерно друку
  color.rgb *= 0.97 + 0.06 * hash(floor(point) + floor(uLoop * 42.0));
`;

const girl = {
  vertex: /* glsl */ `
    // Невагомість: кожна частина пливе у своєму темпі
    float head = smoothstep(400.0, 300.0, photo.y);
    float arms = smoothstep(130.0, 210.0, abs(photo.x - 330.0)) * smoothstep(330.0, 460.0, photo.y);
    point.x += arms * sign(photo.x - 330.0) * (5.0 + 5.0 * wave(1.0, 0.3));
    vec2 side = (photo - vec2(328.0, 170.0)) / vec2(150.0, 190.0);
    float relief = 70.0 * max(1.0 - dot(side, side), -0.3);
    point = mix(point, face(point, vec2(328.0, 190.0), relief,
      vec2(uGlance * 0.16, 0.05 * wave(1.0, 0.1))), head);
    point = turn(point, vec2(328.0, 350.0), (0.03 * wave(1.0, 0.35) + uGlance * 0.02) * head);
    point = turn(point, vec2(330.0, 420.0), 0.035 * wave(1.0, 0.0));
    point += vec2(7.0 * wave(1.0, 0.6), 15.0 * wave(1.0, 0.25) - 6.0);
    depth += relief * 0.5 * head + 30.0 * wave(1.0, 0.5);
  `,
  fragment: /* glsl */ `
    vec4 leftEye = vec4(295.0, 155.0, 18.0, 9.0);
    vec4 rightEye = vec4(366.0, 155.0, 17.0, 9.0);
    vec2 look = vec2(uGlance * 4.5, 0.0);
    color = paint(gaze(gaze(point, leftEye, look), rightEye, look));
    color = blink(color, point, leftEye, 0.0, uBlink);
    color = blink(color, point, rightEye, 0.0, uBlink);

    // Сонце котиться по візору зліва направо
    vec2 q = (point - vec2(328.0, 190.0)) / vec2(119.0, 116.0);
    float glass = smoothstep(1.0, 0.97, length(q));
    float at = mix(-1.9, 1.9, uSweep);
    float bulge = q.x + q.y * 0.35 + 0.25 * q.y * q.y;
    float band = exp(-pow((bulge - at) / 0.2, 2.0)) + 0.45 * exp(-pow((bulge - at + 0.42) / 0.07, 2.0));
    vec2 sun = vec2(at * 0.62, -0.55 + 0.25 * at * at * 0.4);
    float disc = smoothstep(0.17, 0.14, length(q - sun)) + 0.5 * smoothstep(0.42, 0.1, length(q - sun));
    color.rgb += (vec3(1.0, 0.8, 0.45) * band * 0.36 + vec3(1.0, 0.86, 0.55) * disc * 0.6) *
      glass * uWake;
    // Контровий обідок від сонця за спиною
    float back = 1.0 - paint(point + vec2(0.0, -5.0)).a + 1.0 - paint(point + vec2(5.0 * sign(point.x - 330.0), 0.0)).a;
    color.rgb += vec3(1.0, 0.72, 0.3) * min(back, 1.0) * color.a * uSun * 0.55 * uWake;

    // Лампи на грудях
    float lamp = spot(point, vec2(364.0, 537.0), vec2(16.0, 13.0));
    color.rgb += vec3(1.0, 0.35, 0.05) * lamp * (0.35 + 0.65 * max(wave(7.0, 0.0), 0.0)) * (0.4 + uAlarm) * uWake;
    float row = step(302.0, point.x) * step(point.x, 385.0) * step(488.0, point.y) * step(point.y, 496.0);
    float cell = step(0.5, hash(vec2(floor(point.x / 9.0), floor(uLoop * 28.0))));
    color.rgb += vec3(1.0, 0.55, 0.15) * row * cell * 0.6 * uWake;
  `,
};

const stars = {
  vertex: /* glsl */ `
    float life = fract(seed.x + uLoop);
    point = vec2(mix(-40.0, 700.0, seed.y), mix(-40.0, 630.0, fract(seed.z + uLoop * floor(1.0 + seed.w * 1.99))));
    depth = mix(-60.0, 260.0, seed.w);
    size = vec2(mix(4.0, 11.0, seed.w)) * sin(life * 3.1416);
    vAlpha = 0.9;
  `,
  fragment: /* glsl */ `
    vec2 q = abs(vShape);
    float star = smoothstep(1.0, 0.7, pow(q.x, 0.55) + pow(q.y, 0.55));
    color = vec4(1.0, 0.95, 0.72, 1.0) * star;
  `,
};

export const World = ({ textures, timeline, wake }) => (
  <Painting timeline={timeline} wake={wake} rig={rig} play={play}>
    <Layer map={textures.back} z={-170} fragment={back} isSolid />
    <Layer
      map={textures.girl}
      area={[120, 0, 543, 590]}
      columns={30}
      rows={42}
      {...girl}
    />
    <Motes count={24} {...stars} />
  </Painting>
);
