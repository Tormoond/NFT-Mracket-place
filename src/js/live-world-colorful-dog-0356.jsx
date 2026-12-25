import { Layer, Painting } from './live-paint';

/*
 * Colorful Dog #0356: випрошує. Опускає голову, зіниці більшають, очі блищать,
 * вуха повисають, він зітхає — а тоді підстрибує з радощів.
 */
export const images = {
  back: new URL('../img/live/colorful-dog-0356-back.webp', import.meta.url)
    .href,
  dog: new URL('../img/live/colorful-dog-0356-dog.webp', import.meta.url).href,
};

const rig = { beg: 0, blink: 0, sigh: 0, hop: 0, flap: 0, wag: 0 };

const play = (timeline, rig) => {
  const blink = (at, pause = 0.05) =>
    timeline
      .to(rig, { blink: 1, duration: 0.16, ease: 'power2.in' }, at)
      .to(
        rig,
        { blink: 0, duration: 0.24, ease: 'power2.out' },
        at + 0.16 + pause
      );
  const hop = (height, at) =>
    timeline
      .to(rig, { hop: height, duration: 0.2, ease: 'power2.out' }, at)
      .to(rig, { hop: 0, duration: 0.2, ease: 'power2.in' }, at + 0.2)
      .to(rig, { flap: 1, duration: 0.18, ease: 'power2.out' }, at + 0.14)
      .to(rig, { flap: 0, duration: 0.24, ease: 'power2.inOut' }, at + 0.32);

  timeline.to(rig, { beg: 1, duration: 1.3, ease: 'power2.inOut' }, 0.3);
  blink(1.85, 0.12);
  timeline
    .to(rig, { sigh: 1, duration: 0.5, ease: 'power2.out' }, 2.55)
    .to(rig, { sigh: -0.6, duration: 0.45, ease: 'power2.inOut' }, 3.05)
    .to(rig, { sigh: 0, duration: 0.5, ease: 'power2.inOut' }, 3.5);
  blink(3.55);
  blink(3.98);
  timeline.to(rig, { beg: 0, duration: 0.32, ease: 'back.out(2)' }, 4.7);
  hop(1, 4.8);
  hop(0.8, 5.25);
  hop(0.55, 5.68);
  timeline
    .to(rig, { wag: 1, duration: 0.2 }, 4.8)
    .to(rig, { wag: 0, duration: 0.6 }, 5.7);
  blink(6.25);
};

const back = /* glsl */ `
  color = paint(point);
  float glow = spot(point, vec2(330.0, 230.0), vec2(400.0, 340.0));
  color.rgb += vec3(0.05, 0.2, 0.17) * glow * (0.5 + 0.8 * uWag + 0.2 * wave(1.0, 0.0)) * uWake;
`;

const dog = {
  vertex: /* glsl */ `
    // Чубчик гойдає вітер
    float tuft = smoothstep(75.0, 5.0, photo.y);
    point.x += tuft * (9.0 * wave(2.0, photo.x / 160.0) + 5.0 * wave(5.0, photo.x / 70.0));

    float above = smoothstep(440.0, 350.0, photo.y);
    float left = limb(photo, vec2(130.0, 135.0), vec2(70.0, 330.0)) *
      smoothstep(166.0, 120.0, photo.x) * above;
    float right = limb(photo, vec2(540.0, 135.0), vec2(600.0, 325.0)) *
      smoothstep(500.0, 548.0, photo.x) * above;
    float ears = -uBeg * 0.2 + uFlap * 0.32 + 0.03 * wave(2.0, 0.1);
    point = turn(point, vec2(130.0, 135.0), ears * left);
    point = turn(point, vec2(540.0, 135.0), -ears * right);

    // Внутрішні кінці брів піднімаються — погляд стає жалібний
    point.y -= uBeg * 13.0 * (spot(photo, vec2(232.0, 128.0), vec2(75.0, 58.0)) +
      spot(photo, vec2(425.0, 128.0), vec2(75.0, 58.0)));
    // Щоки надимаються на вдиху
    vec2 muzzle = vec2(328.0, 370.0);
    point += (photo - muzzle) * uSigh * 0.06 * spot(photo, muzzle, vec2(140.0, 100.0));

    vec2 side = (photo - vec2(330.0, 220.0)) / vec2(330.0, 360.0);
    float relief = 70.0 * (1.0 - dot(side, side)) +
      100.0 * spot(photo, vec2(325.0, 330.0), vec2(150.0, 130.0)) - 50.0 * (left + right);
    float head = smoothstep(480.0, 400.0, photo.y);
    point = mix(point, face(point, vec2(330.0, 300.0), relief,
      vec2(-uBeg * 0.05, uBeg * 0.15 - uSigh * 0.05 - uHop * 0.07)), head);
    point = turn(point, vec2(330.0, 450.0), (-uBeg * 0.09 + uWag * 0.045 * wave(16.0, 0.0)) * head);
    point.y += uBeg * 12.0 * head;

    // Стрибок: уся фігура вгору, на землі стискається
    point.y -= uHop * 30.0;
    point.y -= uSigh * 6.0 * smoothstep(420.0, 560.0, photo.y) + 3.0 * wave(2.0, 0.0) * (1.0 - head);
    depth += relief * 0.5 * head + uBeg * 26.0 * head;
  `,
  fragment: /* glsl */ `
    vec4 leftEye = vec4(205.0, 201.0, 43.0, 37.0);
    vec4 rightEye = vec4(455.0, 201.0, 40.0, 36.0);
    vec2 look = vec2(1.5 * wave(2.0, 0.0), -7.0 * uBeg);
    vec2 inside = swell(swell(point, leftEye, uBeg * 0.3), rightEye, uBeg * 0.3);
    color = paint(gaze(gaze(inside, leftEye, look), rightEye, look));

    // Очі зволожуються
    float wet = uBeg * uWake * (1.0 - uBlink);
    float lower = spot(point, vec2(205.0, 224.0), vec2(36.0, 13.0)) +
      spot(point, vec2(455.0, 224.0), vec2(34.0, 13.0));
    color.rgb += vec3(0.65, 0.75, 0.85) * lower * wet * (0.3 + 0.12 * wave(5.0, point.x / 40.0));
    color.rgb += vec3(1.0, 0.97, 0.9) * wet * (
      glint(point, vec2(190.0, 188.0 + wave(3.0, 0.0)), 15.0) * (0.8 + 0.2 * wave(7.0, 0.0)) +
      glint(point, vec2(441.0, 188.0 + wave(3.0, 0.0)), 14.0) * (0.8 + 0.2 * wave(7.0, 0.4)));
    color = blink(color, point, leftEye, -0.08, uBlink);
    color = blink(color, point, rightEye, 0.08, uBlink);
  `,
};

export const World = ({ textures, timeline, wake }) => (
  <Painting timeline={timeline} wake={wake} rig={rig} play={play}>
    <Layer map={textures.back} z={-150} fragment={back} isSolid />
    <Layer
      map={textures.dog}
      area={[11, 0, 656, 590]}
      columns={44}
      rows={42}
      {...dog}
    />
  </Painting>
);
