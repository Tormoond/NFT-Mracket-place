import { Layer, Painting } from './live-paint';

/*
 * Cat from Future: кіт-діджей. Лінзи крутяться, як платівки, навушники б'ють у
 * такт, від них розходиться звук. Посередині — пауза, скретч і новий удар.
 */
export const images = {
  back: new URL('../img/live/cat-from-future-back.webp', import.meta.url).href,
  cat: new URL('../img/live/cat-from-future-cat.webp', import.meta.url).href,
};

const rig = { beat: 1, scratch: 0, lean: 0, drop: 0 };

const play = (timeline, rig) =>
  timeline
    // Музика стихає, і платівка йде туди-сюди
    .to(rig, { beat: 0, duration: 0.25 }, 3.25)
    .to(rig, { lean: 1, duration: 0.4, ease: 'power2.out' }, 3.25)
    .to(rig, { scratch: -1.5, duration: 0.22, ease: 'power2.inOut' }, 3.4)
    .to(rig, { scratch: 0.7, duration: 0.2, ease: 'power2.inOut' }, 3.64)
    .to(rig, { scratch: -1.1, duration: 0.18, ease: 'power2.inOut' }, 3.88)
    .to(rig, { scratch: 0.9, duration: 0.2, ease: 'power2.inOut' }, 4.1)
    .to(rig, { scratch: -1.8, duration: 0.3, ease: 'power2.inOut' }, 4.32)
    // Удар
    .to(rig, { scratch: 0, duration: 0.5, ease: 'power4.out' }, 4.7)
    .to(rig, { lean: -0.6, duration: 0.14, ease: 'power3.out' }, 4.67)
    .to(rig, { beat: 1, duration: 0.05 }, 4.67)
    .to(rig, { drop: 1, duration: 0.06 }, 4.67)
    .to(rig, { drop: 0, duration: 1.1, ease: 'power2.out' }, 4.73)
    .to(rig, { lean: 0, duration: 0.7, ease: 'back.out(2)' }, 4.82);

const beat = /* glsl */ `
  float beat = pow(abs(cos(TAU * uLoop * 6.0)), 5.0) * uBeat; // 12 ударів
`;

const back = /* glsl */ `
  ${beat}
  color = paint(point);

  // Кольорові плями світла пливуть залою
  vec2 p = point / 520.0;
  color.rgb += vec3(0.34, 0.05, 0.3) * smoothstep(0.5, 0.95, drift(p, vec2(0.35, 0.12))) * uWake;
  color.rgb += vec3(0.02, 0.2, 0.26) * smoothstep(0.55, 0.95, drift(p + 0.5, vec2(-0.3, 0.2))) * uWake;

  // Звук розходиться від навушників: жовтий ліворуч, рожевий праворуч
  for (int i = 0; i < 8; i += 1) {
    float right = mod(float(i), 2.0);
    vec2 gap = point - mix(vec2(118.0, 385.0), vec2(538.0, 385.0), right);
    float age = fract(uLoop * 6.0 + floor(float(i) * 0.5) * 0.25);
    float ring = (length(gap * vec2(1.0, 0.82)) - 60.0 - age * 210.0) / (3.0 + age * 5.0);
    float outward = smoothstep(0.1, 0.8, (right * 2.0 - 1.0) * gap.x / length(gap));
    vec3 light = mix(vec3(1.0, 0.72, 0.08), vec3(1.0, 0.12, 0.72), right);
    color.rgb += light * exp(-ring * ring) * outward * (1.0 - age) *
      (0.55 * uBeat + uDrop) * uWake;
  }
  color.rgb += vec3(0.25, 0.1, 0.3) * (beat * 0.22 + uDrop * 0.9) *
    spot(point, vec2(330.0, 300.0), vec2(460.0, 400.0)) * uWake;
`;

const cat = {
  vertex: /* glsl */ `
    ${beat}
    float bob = sin(TAU * uLoop * 6.0) * uBeat;

    // Навушники стискаються й розходяться з кожним ударом
    vec2 leftCup = vec2(96.0, 395.0);
    vec2 rightCup = vec2(556.0, 395.0);
    float swell = beat * 0.07 + uDrop * 0.16;
    point += (photo - leftCup) * swell * spot(photo, leftCup, vec2(90.0, 150.0));
    point += (photo - rightCup) * swell * spot(photo, rightCup, vec2(90.0, 150.0));

    // Вуха пружинять навперемін
    float left = limb(photo, vec2(140.0, 215.0), vec2(108.0, 15.0));
    float right = limb(photo, vec2(505.0, 215.0), vec2(520.0, 15.0));
    point = turn(point, vec2(140.0, 215.0), (-0.13 * max(bob, 0.0) - 0.22 * uDrop - 0.1 * uLean) * left);
    point = turn(point, vec2(505.0, 215.0), (0.13 * max(-bob, 0.0) + 0.22 * uDrop + 0.1 * uLean) * right);

    // Голова хитається метрономом, а перед ударом нахиляється вперед
    vec2 side = (photo - vec2(330.0, 300.0)) / vec2(330.0, 330.0);
    float relief = 70.0 * (1.0 - dot(side, side)) +
      60.0 * spot(photo, vec2(330.0, 420.0), vec2(150.0, 120.0)) - 40.0 * (left + right);
    float head = smoothstep(566.0, 486.0, photo.y);
    point = mix(point, face(point, vec2(330.0, 340.0), relief,
      vec2(bob * 0.06, uLean * 0.17 + beat * 0.05)), head);
    point = turn(point, vec2(330.0, 560.0), bob * 0.055 * head);
    point.y -= 9.0 * (1.0 - beat) * uBeat * head - uLean * 12.0 * head;
    depth += relief * 0.5 * head + uLean * 26.0 * head;
  `,
  fragment: /* glsl */ `
    ${beat}
    color = paint(point);
    vec4 leftDisc = vec4(183.0, 304.0, 62.0, 66.0);
    vec4 rightDisc = vec4(474.0, 304.0, 61.0, 65.0);
    float angle = TAU * uLoop * 3.0 + uScratch * 2.0;
    vec4 live = spinDisc(color, point, leftDisc, -angle);
    live = spinDisc(live, point, rightDisc, -angle);

    // Блік на платівці стоїть на місці, доріжки біжать під ним
    vec4 disc = point.x < 330.0 ? leftDisc : rightDisc;
    vec2 q = (point - disc.xy) / disc.zw;
    float radius = length(q);
    float glass = smoothstep(1.0, 0.93, radius);
    float shine = pow(abs(cos(atan(q.y, q.x) - 0.7)), 22.0) * smoothstep(0.1, 0.5, radius);
    float groove = 0.75 + 0.25 * sin(radius * 70.0);
    live.rgb += vec3(0.5, 0.95, 1.0) * shine * groove * 0.55 * glass;
    live.rgb += hue(vec3(0.9, 0.25, 0.7), TAU * uLoop * 2.0 + radius * 3.0) * glass *
      (uDrop * 0.7 + beat * 0.16) * groove;
    color = mix(color, live, uWake);

    // Навушники світяться зсередини
    float cups = spot(point, vec2(96.0, 395.0), vec2(80.0, 130.0)) +
      spot(point, vec2(556.0, 395.0), vec2(80.0, 130.0));
    color.rgb *= 1.0 + cups * (beat * 0.45 + uDrop * 0.8) * uWake;
  `,
};

export const World = ({ textures, timeline, wake }) => (
  <Painting timeline={timeline} wake={wake} rig={rig} play={play} sway={[3, 2]}>
    <Layer map={textures.back} z={-150} fragment={back} isSolid />
    <Layer
      map={textures.cat}
      area={[0, 10, 614, 590]}
      columns={44}
      rows={42}
      {...cat}
    />
  </Painting>
);
