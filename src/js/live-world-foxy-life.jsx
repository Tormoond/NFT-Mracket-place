import { Layer, Motes, Painting } from './live-paint';

/*
 * Foxy Life: лис-радар. Вуха по черзі ловлять звук, від них розходяться хвилі, і
 * голова обертається туди, звідки він долинув.
 */
export const images = {
  back: new URL('../img/live/foxy-life-back.webp', import.meta.url).href,
  fox: new URL('../img/live/foxy-life-fox.webp', import.meta.url).href,
};

const rig = { turn: 0, nod: 0, earLeft: 0, earRight: 0, sniff: 0, swing: 0 };

const play = (timeline, rig) => {
  const ease = 'power2.inOut';

  timeline
    // Праворуч щось шурхнуло: спершу вухо, тоді голова
    .to(rig, { earRight: 1, duration: 0.32, ease: 'back.out(3)' }, 0.35)
    .to(rig, { earRight: 0.35, duration: 0.4, ease }, 0.85)
    .to(rig, { earRight: 1, duration: 0.25, ease: 'back.out(3)' }, 1.35)
    .to(rig, { earRight: 0, duration: 0.8, ease }, 2.5)
    .to(rig, { turn: 0.3, nod: -0.07, duration: 0.8, ease }, 0.85)
    .to(rig, { sniff: 1, duration: 0.11, repeat: 5, yoyo: true }, 1.95)
    // А тепер ліворуч
    .to(rig, { earLeft: 1, duration: 0.32, ease: 'back.out(3)' }, 3.15)
    .to(rig, { earLeft: 0.3, duration: 0.35, ease }, 3.65)
    .to(rig, { earLeft: 1, duration: 0.25, ease: 'back.out(3)' }, 4.2)
    .to(rig, { earLeft: 0, duration: 0.8, ease }, 5.3)
    .to(rig, { turn: -0.32, nod: 0.05, duration: 1.1, ease }, 3.45)
    .to(rig, { sniff: 1, duration: 0.11, repeat: 3, yoyo: true }, 4.85)
    .to(rig, { turn: 0, nod: 0, duration: 1.1, ease }, 5.6)
    // Кулон наздоганяє голову й заспокоюється
    .to(rig, { swing: -1, duration: 0.45, ease: 'sine.out' }, 0.95)
    .to(rig, { swing: 0.55, duration: 0.5, ease: 'sine.inOut' }, 1.4)
    .to(rig, { swing: 0, duration: 0.55, ease: 'sine.inOut' }, 1.9)
    .to(rig, { swing: 1, duration: 0.6, ease: 'sine.out' }, 3.6)
    .to(rig, { swing: -0.6, duration: 0.6, ease: 'sine.inOut' }, 4.2)
    .to(rig, { swing: 0.25, duration: 0.6, ease: 'sine.inOut' }, 4.8)
    .to(rig, { swing: -0.5, duration: 0.6, ease: 'sine.inOut' }, 5.6)
    .to(rig, { swing: 0, duration: 0.7, ease: 'sine.inOut' }, 6.2);
};

const back = /* glsl */ `
  color = paint(point);
  color.rgb *= 0.9 + 0.2 * drift(point / 700.0, vec2(0.3, 0.1));

  // Хвилі радара від кінчиків вух
  for (int i = 0; i < 6; i += 1) {
    float ear = mod(float(i), 2.0);
    float age = fract(uLoop * 2.0 + float(i) / 6.0 + ear * 0.5);
    float ring = length(point - mix(vec2(100.0, 48.0), vec2(565.0, 48.0), ear));
    ring = (ring - 30.0 - age * 330.0) / (2.0 + age * 5.0);
    float heard = 0.12 + mix(uEarLeft, uEarRight, ear) * 0.5;
    color.rgb += vec3(0.3, 0.85, 0.8) * exp(-ring * ring) *
      pow(1.0 - age, 1.6) * smoothstep(0.0, 0.1, age) * heard * uWake;
  }
`;

const fox = {
  vertex: /* glsl */ `
    // Кулон на грудях
    float pendant = spot(photo, vec2(337.0, 520.0), vec2(48.0, 90.0));
    point = turn(point, vec2(345.0, 440.0), uSwing * 0.2 * pendant);

    // Пальто дихає
    float coat = smoothstep(400.0, 520.0, photo.y);
    point += vec2((photo.x - 330.0) * 0.016, -7.0) * wave(2.0, 0.0) * coat;

    // Вуха: кожне обертається саме, кінчики відстають від голови
    float left = limb(photo, vec2(187.0, 190.0), vec2(100.0, 45.0));
    float right = limb(photo, vec2(472.0, 198.0), vec2(565.0, 47.0));
    point = turn(point, vec2(187.0, 190.0), (-uEarLeft * 0.3 - uTurn * 0.35) * left);
    point = turn(point, vec2(472.0, 198.0), (uEarRight * 0.3 - uTurn * 0.35) * right);
    point.x = mix(point.x, 150.0, uEarLeft * 0.28 * left);
    point.x = mix(point.x, 520.0, uEarRight * 0.28 * right);

    // Голова обертається в об'ємі: морда випнута, вуха позаду
    float snout = spot(photo, vec2(342.0, 352.0), vec2(118.0, 112.0));
    vec2 side = (photo - vec2(335.0, 250.0)) / vec2(300.0, 330.0);
    float relief = 74.0 * (1.0 - dot(side, side)) + 88.0 * snout -
      70.0 * (left + right);
    point.y -= uSniff * 7.0 * spot(photo, vec2(343.0, 368.0), vec2(56.0, 50.0));
    float head = smoothstep(462.0, 372.0, photo.y);
    point = mix(point, face(point, vec2(335.0, 290.0), relief, vec2(uTurn, uNod)), head);
    point = turn(point, vec2(335.0, 430.0), uTurn * 0.16 * head);
    depth += relief * 0.5 * head;
  `,
  fragment: /* glsl */ `
    // Відбиток у скельцях їде назустріч поворотові
    vec2 look = vec2(-uTurn * 62.0, uNod * 60.0);
    vec4 leftEye = vec4(240.0, 272.0, 46.0, 58.0);
    vec4 rightEye = vec4(447.0, 268.0, 48.0, 58.0);
    vec2 inside = gaze(gaze(point, leftEye, look), rightEye, look);
    color = paint(inside);

    float glass = spot(point, leftEye.xy, leftEye.zw * 1.05) +
      spot(point, rightEye.xy, rightEye.zw * 1.05);
    float lens = min(abs(point.x - leftEye.x), abs(point.x - rightEye.x));
    float flare = sheen(vec2(point.x - (point.x < 340.0 ? 240.0 : 447.0), point.y - 270.0),
      0.5, uTurn * 210.0, 15.0);
    color.rgb += vec3(1.0, 0.72, 0.85) * flare * glass * 0.75 * color.a * uWake;
    color.rgb += vec3(1.0, 0.25, 0.45) * glass * 0.14 * wave(2.0, lens / 260.0) * uWake;
  `,
};

const dust = {
  vertex: /* glsl */ `
    float life = fract(seed.x + uLoop);
    point = vec2(seed.y * 740.0 - 40.0 + wave(1.0, seed.z) * 24.0, 630.0 - life * 680.0);
    depth = mix(-130.0, 190.0, seed.w);
    size = vec2(mix(1.1, 3.0, seed.z));
    vAlpha = sin(life * 3.1416) * 0.6;
  `,
  fragment: /* glsl */ `
    color.rgb = vec3(1.0, 0.72, 0.42) * smoothstep(1.0, 0.0, length(vShape));
  `,
};

export const World = ({ textures, timeline, wake }) => (
  <Painting timeline={timeline} wake={wake} rig={rig} play={play}>
    <Layer map={textures.back} z={-160} fragment={back} isSolid />
    <Layer
      map={textures.fox}
      area={[0, 37, 573, 590]}
      columns={44}
      rows={42}
      {...fox}
    />
    <Motes count={26} {...dust} />
  </Painting>
);
