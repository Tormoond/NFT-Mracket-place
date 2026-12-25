import { Layer, Painting } from './live-paint';

/*
 * Designer Bear: киває в такт, і з кожним кивком окуляри з'їжджають нижче. Він
 * дивиться поверх них ліворуч і праворуч, а тоді підкидає їх назад на місце.
 */
export const images = {
  back: new URL('../img/live/designer-bear-back.webp', import.meta.url).href,
  bear: new URL('../img/live/designer-bear-bear.webp', import.meta.url).href,
  glasses: new URL('../img/live/designer-bear-glasses.webp', import.meta.url)
    .href,
};

const rig = { nod: 0, turn: 0, slide: 0, look: 0, ears: 0, shine: 0 };

const play = (timeline, rig) => {
  const slides = [0.22, 0.48, 0.76, 1];

  slides.forEach((slide, index) => {
    const at = 0.25 + index * 0.68;
    timeline
      .to(rig, { nod: 0.2, duration: 0.24, ease: 'power2.in' }, at)
      .to(rig, { nod: 0, duration: 0.4, ease: 'power2.out' }, at + 0.24)
      .to(rig, { slide, duration: 0.26, ease: 'power3.out' }, at + 0.2)
      .to(rig, { ears: 1, duration: 0.14, ease: 'power2.out' }, at + 0.2)
      .to(rig, { ears: 0, duration: 0.32, ease: 'power2.inOut' }, at + 0.34);
  });
  timeline
    // Погляд поверх окулярів
    .to(rig, { nod: 0.1, duration: 0.4, ease: 'power2.inOut' }, 3)
    .to(rig, { look: -1, turn: -0.1, duration: 0.3, ease: 'power3.out' }, 3.25)
    .to(rig, { look: 1, turn: 0.12, duration: 0.35, ease: 'power3.inOut' }, 4)
    .to(rig, { look: 0, turn: 0, duration: 0.3, ease: 'power2.inOut' }, 4.75)
    // Голова різко вгору — окуляри підлітають і сідають на місце
    .to(rig, { nod: -0.17, duration: 0.22, ease: 'power3.out' }, 5)
    .to(rig, { slide: -0.42, duration: 0.3, ease: 'power2.out' }, 5.02)
    .to(rig, { slide: 0, duration: 0.6, ease: 'bounce.out' }, 5.32)
    .to(rig, { nod: 0, duration: 0.7, ease: 'power2.inOut' }, 5.35)
    .to(rig, { ears: 1, duration: 0.12, repeat: 3, yoyo: true }, 5.35)
    .fromTo(
      rig,
      { shine: 0 },
      { shine: 1, duration: 0.8, ease: 'sine.inOut' },
      5.8
    );
};

// Так рухається голова й усе, що на ній
const head = /* glsl */ `
  vec2 side = (photo - vec2(330.0, 270.0)) / vec2(290.0, 330.0);
  float relief = 80.0 * (1.0 - dot(side, side)) +
    70.0 * spot(photo, vec2(335.0, 350.0), vec2(120.0, 110.0));
  float share = smoothstep(478.0, 385.0, photo.y);
  point = mix(point, face(point, vec2(330.0, 330.0), relief, vec2(uTurn, uNod)), share);
  point.y += uNod * 46.0 * share;
  point.x += uTurn * 20.0 * share;
  depth += relief * 0.45 * share;
`;

const back = /* glsl */ `
  // Захід сонця переливається, з кожним кивком спалахує світло
  color = paint(point + vec2(0.0, 46.0 * wave(1.0, 0.0) + 40.0 * wave(1.0, point.x / 900.0)));
  float glow = spot(point, vec2(330.0, 250.0), vec2(420.0, 380.0));
  color.rgb += vec3(0.3, 0.16, 0.05) * glow * (uEars * 0.8 + 0.25);
`;

const bear = {
  vertex: /* glsl */ `
    float left = limb(photo, vec2(205.0, 158.0), vec2(120.0, 60.0));
    float right = limb(photo, vec2(458.0, 158.0), vec2(545.0, 60.0));
    point = turn(point, vec2(190.0, 150.0), (-0.16 * uEars + uTurn * 0.5) * left);
    point = turn(point, vec2(470.0, 150.0), (0.16 * uEars + uTurn * 0.5) * right);

    // Плечі пружинять разом із кивком
    float suit = smoothstep(430.0, 560.0, photo.y);
    point.y += (uNod * 34.0 + 4.0 * wave(2.0, 0.25)) * suit;
    point.x += (photo.x - 330.0) * uNod * 0.1 * suit;
    ${head}
  `,
  fragment: /* glsl */ `
    // Очі-самоцвіти дивляться туди, куди хочуть, і міняють колір
    vec4 leftEye = vec4(241.0, 223.0, 30.0, 23.0);
    vec4 rightEye = vec4(427.0, 223.0, 34.0, 22.0);
    vec2 look = vec2(uLook * 13.0, uSlide * 2.0);
    color = paint(gaze(gaze(point, leftEye, look), rightEye, look));
    float eyes = spot(point, leftEye.xy, leftEye.zw) + spot(point, rightEye.xy, rightEye.zw);
    float bright = smoothstep(0.35, 0.75, max(color.r, max(color.g, color.b)));
    vec3 gem = hue(color.rgb, TAU * uLoop * 2.0) * (1.15 + 0.35 * wave(6.0, point.x / 90.0));
    color.rgb = mix(color.rgb, gem, eyes * bright * uWake);
  `,
};

const glasses = {
  vertex: /* glsl */ `
    point.y += uSlide * 62.0;
    point = turn(point, vec2(330.0, 250.0), uSlide * 0.035 * sin(uSlide * 5.0));
    ${head}
    depth += 26.0;
  `,
  fragment: /* glsl */ `
    color = paint(point);
    // Скло: рожевий відблиск, а після підкидання — яскравий промінь
    vec2 left = (point - vec2(229.0, 238.0)) / vec2(57.0, 50.0);
    vec2 right = (point - vec2(438.0, 238.0)) / vec2(58.0, 50.0);
    float q = min(dot(left, left), dot(right, right));
    float glass = smoothstep(1.05, 0.8, q) * step(203.0, point.y);
    float at = mix(90.0, 700.0, uShine);
    float light = sheen(point, 0.45, at, 17.0) + 0.5 * sheen(point, 0.45, at - 38.0, 7.0);
    float haze = smoothstep(290.0, 200.0, point.y) * (0.1 + 0.05 * wave(1.0, point.x / 400.0));
    color.rgb += (vec3(1.0, 0.95, 0.85) * light * 0.85 +
      vec3(1.0, 0.45, 0.35) * haze) * glass * uWake;
    color.rgb += vec3(1.0, 0.9, 0.7) * light * color.a * 0.5 * uWake;
  `,
};

export const World = ({ textures, timeline, wake }) => (
  <Painting timeline={timeline} wake={wake} rig={rig} play={play}>
    <Layer map={textures.back} z={-150} fragment={back} isSolid />
    <Layer
      map={textures.bear}
      area={[0, 5, 660, 590]}
      columns={44}
      rows={40}
      {...bear}
    />
    <Layer
      map={textures.glasses}
      area={[120, 173, 548, 309]}
      columns={24}
      rows={8}
      {...glasses}
    />
  </Painting>
);
