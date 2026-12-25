import { Layer, Painting } from './live-paint';

/*
 * Happy Robot #024: регоче. Голова підстрибує, очі стають дужками, неонова
 * усмішка тремтить, як доріжка звуку, антена теліпається.
 */
const at = name =>
  new URL(`../img/live/happy-robot-024-${name}.webp`, import.meta.url).href;
export const images = { back: at('back'), body: at('body'), head: at('head') };

const rig = { hop: 0, laugh: 0, joy: 0, lean: 0, antenna: 0, wink: 0 };

const play = (timeline, rig) => {
  const laugh = (at, hops) =>
    timeline
      .to(rig, { joy: 1, duration: 0.2, ease: 'power2.out' }, at - 0.15)
      .to(rig, { laugh: 1, duration: 0.2 }, at - 0.05)
      .to(
        rig,
        {
          hop: 1,
          duration: 0.13,
          repeat: hops * 2 - 1,
          yoyo: true,
          ease: 'sine.inOut',
        },
        at
      )
      .to(rig, { laugh: 0, duration: 0.45 }, at + hops * 0.26 - 0.1)
      .to(
        rig,
        { joy: 0, duration: 0.25, ease: 'power2.inOut' },
        at + hops * 0.26 + 0.2
      );

  // Вдих, регіт, відсапався, ще раз пирснув
  timeline.to(rig, { lean: -0.5, duration: 0.45, ease: 'power2.inOut' }, 0.25);
  laugh(0.85, 7);
  timeline
    .to(rig, { lean: 1, duration: 0.5, ease: 'power2.inOut' }, 0.8)
    .to(rig, { lean: -0.8, duration: 0.7, ease: 'power2.inOut' }, 1.5)
    .to(rig, { lean: 0.2, duration: 0.8, ease: 'power2.inOut' }, 2.6)
    .to(rig, { wink: 1, duration: 0.12, ease: 'power2.in' }, 3.75)
    .to(rig, { wink: 0, duration: 0.2, ease: 'power2.out' }, 4.05);
  laugh(4.6, 4);
  timeline
    .to(rig, { lean: 0.9, duration: 0.6, ease: 'power2.inOut' }, 4.5)
    .to(rig, { lean: 0, duration: 0.9, ease: 'power2.inOut' }, 5.5)
    .to(rig, { antenna: 1, duration: 0.25 }, 0.85)
    .to(rig, { antenna: 0, duration: 1.6, ease: 'power2.out' }, 2.5)
    .to(rig, { antenna: 0.8, duration: 0.2 }, 4.6)
    .to(rig, { antenna: 0, duration: 1.1, ease: 'power2.out' }, 5.6);
};

const back = /* glsl */ `
  color = paint(point);
  color.rgb *= 0.9 + 0.2 * drift(point / 640.0, vec2(0.25, 0.08));
  // Сигнал з антени розходиться, поки він сміється
  for (int i = 0; i < 3; i += 1) {
    float age = fract(uLoop * 9.0 + float(i) / 3.0);
    float ring = (length(point - vec2(152.0, 62.0)) - 12.0 - age * 110.0) / (1.5 + age * 3.0);
    color.rgb += vec3(0.25, 0.95, 0.9) * exp(-ring * ring) * (1.0 - age) * uAntenna * 0.5 * uWake;
  }
`;

const body = {
  vertex: /* glsl */ `
    point.y -= uHop * 6.0 + 3.0 * wave(2.0, 0.0);
    point.x += (photo.x - 345.0) * 0.02 * uHop - uLean * 3.0;
  `,
  fragment: /* glsl */ `
    color = paint(point);
    // Дві лампи блимають навперемін, на екранчику скачуть стовпчики
    float left = spot(point, vec2(296.0, 465.0), vec2(26.0));
    float right = spot(point, vec2(402.0, 465.0), vec2(26.0));
    float beat = smoothstep(-0.3, 0.3, wave(uLaugh > 0.5 ? 14.0 : 7.0, 0.0));
    color.rgb *= 1.0 + (left * mix(-0.55, 0.7, beat) + right * mix(0.7, -0.55, beat)) * uWake;
    vec2 cell = (point - vec2(318.0, 436.0)) / vec2(50.0, 34.0);
    float screen = step(0.0, cell.x) * step(cell.x, 1.0) * step(0.0, cell.y) * step(cell.y, 1.0);
    float column = floor(cell.x * 6.0);
    float level = 0.25 + 0.7 * uLaugh * abs(sin(TAU * uLoop * 21.0 + column * 2.1)) + 0.12 * wave(5.0, column * 0.3);
    float bar = step(1.0 - level, cell.y) * step(0.18, fract(cell.x * 6.0));
    vec3 panel = vec3(0.04, 0.3, 0.32) + vec3(0.35, 1.0, 0.95) * bar;
    color.rgb = mix(color.rgb, panel, screen * uLaugh * uWake);
  `,
};

const head = {
  vertex: /* glsl */ `
    // Антена пружинить
    float rod = limb(photo, vec2(204.0, 108.0), vec2(155.0, 68.0));
    point = turn(point, vec2(204.0, 108.0),
      rod * (0.42 * uAntenna * wave(28.0, 0.0) + 0.08 * wave(3.0, 0.2)));

    // Рот відкривається ширше, коробка голови пружно тягнеться
    float mouth = smoothstep(292.0, 402.0, photo.y);
    point.y += mouth * (15.0 * uHop + 7.0 * uLaugh);
    point.x += (photo.x - 345.0) * (0.035 * uHop * mouth - 0.022 * uHop * (1.0 - mouth));
    point.y -= (300.0 - photo.y) * 0.05 * uHop * (1.0 - mouth);

    vec2 side = (photo - vec2(345.0, 220.0)) / vec2(170.0, 260.0);
    float relief = 62.0 * max(1.0 - dot(side, side), 0.0);
    point = face(point, vec2(345.0, 250.0), relief, vec2(uLean * 0.17, -0.1 * uLaugh));
    point = turn(point, vec2(345.0, 440.0), uLean * 0.09);
    point.y -= uHop * 17.0;
    depth += relief * 0.5 + 10.0;
  `,
  fragment: /* glsl */ `
    // Неонова усмішка тремтить уздовж дуги
    vec2 q = (point - vec2(345.0, 296.0)) / vec2(127.0, 104.0);
    float arc = smoothstep(0.24, 0.06, abs(length(q) - 0.99)) * smoothstep(-0.02, 0.1, q.y);
    float along = atan(q.y, q.x);
    float voice = sin(along * 26.0 + TAU * uLoop * 35.0) * sin(along * 3.0);
    vec2 inside = point + normalize(q * vec2(1.0, 1.2) + 0.0001) * voice * arc * uLaugh * 6.5;
    color = paint(inside);
    float neon = arc * smoothstep(0.25, 0.7, color.g - color.r * 0.6);
    color.rgb *= 1.0 + neon * (0.12 * wave(5.0, 0.0) + 0.5 * uLaugh);

    // Очі-дужки: темна заслінка йде знизу, лишається тільки дуга світла
    for (int i = 0; i < 2; i += 1) {
      vec3 eye = i == 0 ? vec3(276.0, 199.0, 40.0) : vec3(409.0, 188.0, 43.0);
      vec2 gap = point - eye.xy;
      float shut = i == 0 ? uJoy : max(uJoy, uWink);
      float socket = smoothstep(eye.z, eye.z - 2.5, length(gap));
      float cover = smoothstep(-1.5, 1.5, gap.y - mix(eye.z + 3.0, -eye.z - 3.0, shut)) * step(0.01, shut);
      float ring = abs(length(gap - vec2(0.0, 13.0)) - 22.0);
      float top = smoothstep(9.0, 3.0, gap.y);
      vec3 lid = vec3(0.01, 0.035, 0.045) + vec3(0.02, 0.16, 0.17) * smoothstep(20.0, 0.0, ring) * top;
      lid = mix(lid, vec3(0.45, 1.0, 0.97), smoothstep(5.0, 3.2, ring) * top);
      color.rgb = mix(color.rgb, lid, socket * cover * uWake);
    }
  `,
};

export const World = ({ textures, timeline, wake }) => (
  <Painting timeline={timeline} wake={wake} rig={rig} play={play}>
    <Layer map={textures.back} z={-190} fragment={back} isSolid />
    <Layer
      map={textures.body}
      area={[15, 291, 650, 590]}
      z={-40}
      columns={12}
      rows={8}
      {...body}
    />
    <Layer
      map={textures.head}
      area={[148, 60, 488, 410]}
      columns={34}
      rows={36}
      {...head}
    />
  </Painting>
);
