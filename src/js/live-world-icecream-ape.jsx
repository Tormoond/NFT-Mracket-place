import { Layer, Motes, Painting } from './live-paint';

/*
 * Icecream Ape: надуває бульбашку з жуйки. Очі сходяться до неї, вона росте,
 * тремтить і лускає — мавпа відсахується й кліпає.
 */
export const images = {
  back: new URL('../img/live/icecream-ape-back.webp', import.meta.url).href,
  ape: new URL('../img/live/icecream-ape-ape.webp', import.meta.url).href,
};

const rig = {
  chew: 0,
  blow: 0,
  bubble: 0,
  pop: 1,
  jump: 0,
  blink: 0,
  cross: 0,
};

const play = (timeline, rig) =>
  timeline
    // Жує
    .to(
      rig,
      { chew: 1, duration: 0.17, repeat: 5, yoyo: true, ease: 'sine.inOut' },
      0.25
    )
    // Видуває трьома подихами
    .to(rig, { blow: 1, duration: 0.3, ease: 'power2.out' }, 1.35)
    .to(rig, { bubble: 0.42, duration: 0.55, ease: 'power2.out' }, 1.45)
    .to(rig, { cross: 1, duration: 0.45, ease: 'power2.inOut' }, 1.75)
    .to(rig, { bubble: 0.7, duration: 0.55, ease: 'power2.out' }, 2.25)
    .to(rig, { bubble: 1, duration: 0.75, ease: 'power2.out' }, 3.05)
    // Луск!
    .set(rig, { bubble: 0 }, 4.35)
    .fromTo(
      rig,
      { pop: 0 },
      { pop: 1, duration: 0.9, ease: 'none', immediateRender: false },
      4.35
    )
    .to(rig, { blow: 0, duration: 0.12 }, 4.35)
    .to(rig, { jump: 1, duration: 0.12, ease: 'power3.out' }, 4.36)
    .to(rig, { cross: 0, duration: 0.1 }, 4.36)
    .to(rig, { blink: 1, duration: 0.08, ease: 'power2.in' }, 4.4)
    .to(rig, { blink: 0, duration: 0.14, ease: 'power2.out' }, 4.62)
    .to(rig, { jump: 0, duration: 1, ease: 'elastic.out(1, 0.5)' }, 4.7)
    .to(
      rig,
      { blink: 1, duration: 0.09, repeat: 3, yoyo: true, repeatDelay: 0.05 },
      5.35
    )
    .to(
      rig,
      { chew: 1, duration: 0.17, repeat: 3, yoyo: true, ease: 'sine.inOut' },
      6.15
    );

const back = /* glsl */ `
  color = paint(point);
  color.rgb *= 0.95 + 0.1 * drift(point / 800.0, vec2(0.25, 0.1));
  float ring = (length(point - vec2(352.0, 385.0)) - 90.0 - uPop * 420.0) / (6.0 + 40.0 * uPop);
  color.rgb += vec3(0.5, 0.2, 0.25) * exp(-ring * ring) * pow(1.0 - uPop, 2.0) * uWake;
`;

const ape = {
  vertex: /* glsl */ `
    // Вуха ворушаться, коли він жує
    float left = spot(photo, vec2(163.0, 215.0), vec2(45.0, 70.0));
    float right = spot(photo, vec2(530.0, 215.0), vec2(38.0, 75.0));
    point.x += (uChew * 3.0 + uJump * 9.0) * (right - left);
    point.y -= (uChew * 4.0 + uJump * 8.0) * (left + right);

    // Щелепа жує, щоки роздуваються, губи витягуються
    vec2 mouth = vec2(352.0, 374.0);
    float jaw = spot(photo, vec2(352.0, 420.0), vec2(120.0, 85.0));
    point += vec2(uChew * 5.0, uChew * 9.0 - uBlow * 3.0) * jaw;
    float cheeks = spot(photo, vec2(350.0, 345.0), vec2(135.0, 95.0));
    point += (photo - vec2(350.0, 345.0)) * uBlow * 0.09 * cheeks;
    float lips = spot(photo, mouth, vec2(100.0, 26.0));
    point.x += (mouth.x - photo.x) * uBlow * 0.5 * lips;
    point.y += (photo.y - mouth.y) * uBlow * 0.6 * lips;

    // Брови вгору
    float brow = spot(photo, vec2(345.0, 150.0), vec2(190.0, 55.0));
    point.y -= (uCross * 9.0 + uJump * 13.0) * brow;

    vec2 side = (photo - vec2(345.0, 240.0)) / vec2(230.0, 320.0);
    float relief = 80.0 * max(1.0 - dot(side, side), -0.4) +
      80.0 * spot(photo, vec2(350.0, 330.0), vec2(130.0, 130.0));
    float head = smoothstep(560.0, 420.0, photo.y) * spot(photo, vec2(345.0, 220.0), vec2(460.0, 480.0));
    head = smoothstep(0.0, 0.5, head);
    point = mix(point, face(point, vec2(345.0, 330.0), relief,
      vec2(0.035 * wave(1.0, 0.0), uCross * 0.05 - uJump * 0.19 + uChew * 0.015)), head);
    point.y += (uJump * -16.0 + uBubble * 5.0) * head;
    float chest = smoothstep(400.0, 560.0, photo.y);
    point.y -= (3.5 * wave(2.0, 0.0) + uBlow * 5.0 + uJump * 8.0) * chest;
    depth += relief * 0.45 * head - uJump * 45.0 * head;
  `,
  fragment: /* glsl */ `
    vec4 leftEye = vec4(282.0, 206.0, 25.0, 14.0);
    vec4 rightEye = vec4(407.0, 206.0, 22.0, 13.0);
    // Зір сходиться на бульбашці
    vec2 inside = gaze(point, leftEye, vec2(8.0, 5.0) * uCross);
    inside = gaze(inside, rightEye, vec2(-8.0, 5.0) * uCross);
    color = paint(inside);
    color = blink(color, point, leftEye, 0.0, uBlink);
    color = blink(color, point, rightEye, 0.0, uBlink);
    // Рожевий відсвіт бульбашки на обличчі
    color.rgb += vec3(0.32, 0.05, 0.14) * uBubble * color.a * uWake *
      spot(point, vec2(350.0, 370.0), vec2(190.0, 170.0));
  `,
};

const bubble = {
  vertex: /* glsl */ `
    float grown = uBubble + 0.02 * uBubble * wave(12.0, 0.0);
    float radius = 8.0 + 122.0 * grown;
    point = vec2(352.0 + 3.0 * wave(3.0, 0.0) * grown, 374.0 + radius * 0.62);
    size = radius * vec2(1.0 + 0.025 * wave(9.0, 0.0) * grown, 1.0 - 0.025 * wave(9.0, 0.0) * grown);
    depth = 60.0 + 70.0 * grown;
    vAlpha = smoothstep(0.0, 0.04, uBubble);
  `,
  fragment: /* glsl */ `
    float radius = length(vShape);
    float inside = smoothstep(1.0, 0.985, radius);
    float bulge = sqrt(max(1.0 - radius * radius, 0.0));
    float rim = pow(1.0 - bulge, 1.7);
    vec3 gum = mix(vec3(1.0, 0.5, 0.7), vec3(0.88, 0.18, 0.46), rim);
    gum *= 0.92 + 0.16 * vShape.y;
    float thick = mix(0.95, 0.5, uBubble);
    float alpha = mix(thick, 0.97, rim);
    // Відбиток вікна вгорі ліворуч і м'яке світло знизу
    vec2 pane = spin(0.5) * (vShape - vec2(-0.42, 0.45));
    float window = smoothstep(0.2, 0.16, abs(pane.x)) * smoothstep(0.13, 0.1, abs(pane.y));
    window *= 1.0 - 0.7 * smoothstep(0.022, 0.012, abs(pane.x));
    float below = smoothstep(0.3, 0.0, abs(radius - 0.8)) * smoothstep(-0.2, -0.9, vShape.y);
    color = vec4(gum * alpha + vec3(1.0) * window * 0.85 + vec3(1.0, 0.75, 0.6) * below * 0.35, alpha) * inside;
  `,
};

const bits = {
  vertex: /* glsl */ `
    float turnAt = seed.x * TAU;
    vec2 way = vec2(cos(turnAt), sin(turnAt));
    float run = 1.0 - pow(1.0 - uPop, 3.0);
    point = vec2(352.0, 450.0) + way * (112.0 + run * (70.0 + 130.0 * seed.y)) +
      vec2(0.0, 230.0 * uPop * uPop);
    depth = 130.0 + 260.0 * run * (seed.z - 0.3);
    size = vec2(1.6 - uPop, 0.8) * mix(7.0, 21.0, seed.w);
    angle = turnAt + uPop * 9.0 * (seed.y - 0.5);
    vAlpha = smoothstep(1.0, 0.55, uPop) * step(uPop, 0.999);
  `,
  fragment: /* glsl */ `
    float edge = 0.75 + 0.2 * sin(atan(vShape.y, vShape.x) * 3.0 + vSeed.w * 9.0);
    float inside = smoothstep(edge, edge - 0.18, length(vShape));
    color = vec4(mix(vec3(0.95, 0.3, 0.55), vec3(1.0, 0.72, 0.84), vShape.y * 0.5 + 0.5), 1.0) * inside;
  `,
};

export const World = ({ textures, timeline, wake }) => (
  <Painting timeline={timeline} wake={wake} rig={rig} play={play}>
    <Layer map={textures.back} z={-150} fragment={back} isSolid />
    <Layer map={textures.ape} columns={44} rows={42} {...ape} />
    <Motes count={1} {...bubble} />
    <Motes count={38} {...bits} />
  </Painting>
);
