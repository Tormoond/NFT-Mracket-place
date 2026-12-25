import { Layer, Painting } from './live-paint';

/*
 * Colorful Dog #0344: «що-що?». Нахиляє голову на один бік, тоді на другий, вуха
 * відстають і похитуються, очі кліпають.
 */
export const images = {
  back: new URL('../img/live/colorful-dog-0344-back.webp', import.meta.url)
    .href,
  dog: new URL('../img/live/colorful-dog-0344-dog.webp', import.meta.url).href,
};

const rig = { tilt: 0, lag: 0, perk: 0, blink: 0, look: 0, sniff: 0 };

const play = (timeline, rig) => {
  const tilt = (value, at) =>
    timeline
      .to(rig, { perk: 1, duration: 0.18, ease: 'power2.out' }, at - 0.12)
      .to(rig, { tilt: value, duration: 0.5, ease: 'back.out(1.5)' }, at)
      .to(
        rig,
        { lag: value, duration: 1.1, ease: 'elastic.out(1, 0.45)' },
        at + 0.1
      )
      .to(rig, { perk: 0, duration: 0.5, ease: 'power2.inOut' }, at + 0.25);
  const blink = at =>
    timeline
      .to(rig, { blink: 1, duration: 0.09, ease: 'power2.in' }, at)
      .to(rig, { blink: 0, duration: 0.16, ease: 'power2.out' }, at + 0.12);

  tilt(-1, 0.45);
  timeline.to(rig, { look: 1, duration: 0.25, ease: 'power3.out' }, 1.15);
  blink(1.6);
  blink(1.95);
  tilt(1, 2.55);
  timeline.to(rig, { look: -1, duration: 0.25, ease: 'power3.out' }, 3.3);
  blink(3.75);
  timeline.to(rig, { look: 0, duration: 0.3, ease: 'power2.inOut' }, 4.4);
  tilt(0, 4.75);
  timeline.to(rig, { sniff: 1, duration: 0.11, repeat: 5, yoyo: true }, 5.35);
  blink(6.1);
};

const back = /* glsl */ `
  color = paint(point);
  // М'яке світло йде за головою
  float glow = spot(point, vec2(330.0 + uLag * 130.0, 220.0), vec2(430.0, 360.0));
  color.rgb += vec3(0.02, 0.16, 0.2) * glow * uWake;
  color.rgb *= 0.88 + 0.24 * drift(point / 620.0, vec2(0.25, -0.1));
`;

const dog = {
  vertex: /* glsl */ `
    // Вуха: корінь тримається голови, кінчики відстають
    float above = smoothstep(462.0, 405.0, photo.y);
    float left = limb(photo, vec2(118.0, 150.0), vec2(70.0, 370.0)) *
      smoothstep(172.0, 128.0, photo.x) * above;
    float right = limb(photo, vec2(540.0, 150.0), vec2(590.0, 370.0)) *
      smoothstep(486.0, 530.0, photo.x) * above;
    float swing = (uTilt - uLag) * 0.42;
    point = turn(point, vec2(118.0, 150.0), (-swing - uTilt * 0.12 + uPerk * 0.2) * left);
    point = turn(point, vec2(540.0, 150.0), (-swing - uTilt * 0.12 - uPerk * 0.2) * right);

    vec2 nose = vec2(337.0, 350.0);
    point.y -= uSniff * 7.0 * spot(photo, nose, vec2(100.0, 80.0));
    point += (photo - nose) * 0.06 * uSniff * spot(photo, nose, vec2(85.0, 70.0));

    vec2 side = (photo - vec2(335.0, 230.0)) / vec2(340.0, 380.0);
    float relief = 70.0 * (1.0 - dot(side, side)) +
      95.0 * spot(photo, vec2(337.0, 345.0), vec2(150.0, 135.0)) - 50.0 * (left + right);
    float head = smoothstep(500.0, 415.0, photo.y);
    point = mix(point, face(point, vec2(335.0, 300.0), relief,
      vec2(uTilt * 0.09, -uPerk * 0.07 + 0.012 * wave(2.0, 0.0))), head);
    point = turn(point, vec2(335.0, 455.0), uTilt * 0.25 * head);
    point.y -= 4.0 * wave(2.0, 0.0) * smoothstep(420.0, 560.0, photo.y);
    depth += relief * 0.5 * head;
  `,
  fragment: /* glsl */ `
    vec4 leftEye = vec4(208.0, 175.0, 37.0, 30.0);
    vec4 rightEye = vec4(462.0, 172.0, 31.0, 27.0);
    vec2 look = vec2(uLook * 6.0, -uPerk * 3.0);
    color = paint(gaze(gaze(point, leftEye, look), rightEye, look));
    color = blink(color, point, leftEye, -0.1, uBlink);
    color = blink(color, point, rightEye, 0.1, uBlink);
    // Вологий ніс виблискує
    color.rgb += vec3(0.4, 0.75, 1.0) * color.a * uWake * 0.55 *
      spot(point, vec2(335.0, 335.0), vec2(66.0, 34.0)) *
      sheen(point, 0.9, 480.0 + uTilt * 60.0 + 14.0 * wave(1.0, 0.0), 9.0);
  `,
};

export const World = ({ textures, timeline, wake }) => (
  <Painting timeline={timeline} wake={wake} rig={rig} play={play}>
    <Layer map={textures.back} z={-150} fragment={back} isSolid />
    <Layer
      map={textures.dog}
      area={[2, 33, 651, 590]}
      columns={44}
      rows={40}
      {...dog}
    />
  </Painting>
);
