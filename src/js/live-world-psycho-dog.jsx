import { Layer, Painting } from './live-paint';

/*
 * Psycho Dog: гіпноз. Голова описує кола, у скельцях закручуються спіралі, по
 * хутру течуть кольори. Потім він принюхується, і все минає.
 */
export const images = {
  back: new URL('../img/live/psycho-dog-back.webp', import.meta.url).href,
  dog: new URL('../img/live/psycho-dog-dog.webp', import.meta.url).href,
};

const rig = { trance: 0, flow: 0, sniff: 0, ears: 0 };

const play = (timeline, rig) =>
  timeline
    .to(rig, { trance: 1, duration: 1.4, ease: 'power2.inOut' }, 0.35)
    // Відтінки проходять два повні кола, тож вертаються самі до себе
    .fromTo(
      rig,
      { flow: 0 },
      { flow: 2, duration: 5.6, ease: 'sine.inOut' },
      0.4
    )
    .to(rig, { trance: 0, duration: 1, ease: 'power2.inOut' }, 5)
    // Отямився: струснув вухами й нюхає
    .to(rig, { ears: 1, duration: 0.16, ease: 'power2.out' }, 5.55)
    .to(rig, { ears: -0.7, duration: 0.2, ease: 'sine.inOut' }, 5.71)
    .to(rig, { ears: 0.4, duration: 0.22, ease: 'sine.inOut' }, 5.91)
    .to(rig, { ears: 0, duration: 0.35, ease: 'sine.inOut' }, 6.13)
    .to(rig, { sniff: 1, duration: 0.1, repeat: 5, yoyo: true }, 6);

const back = /* glsl */ `
  vec2 gap = point - vec2(330.0, 270.0);
  float radius = length(gap) / 330.0;
  // Тло закручується слідом за спіралями
  color = paint(vec2(330.0, 270.0) + spin(uTrance * 0.5 * wave(1.0, 0.0) * radius) * gap);
  color.rgb = hue(color.rgb, TAU * uFlow);
  float arms = sin(atan(gap.y, gap.x) * 6.0 + log(radius + 0.05) * 9.0 + TAU * uLoop * 7.0);
  color.rgb *= 1.0 + 0.3 * uTrance * smoothstep(-0.25, 0.25, arms) * uWake;
`;

const dog = {
  vertex: /* glsl */ `
    // Вуха важкі: висять і наздоганяють голову
    vec2 round = vec2(wave(2.0, 0.0), wave(2.0, 0.25)) * (0.35 + 0.65 * uTrance);
    vec2 late = vec2(wave(2.0, -0.12), wave(2.0, 0.13)) * (0.35 + 0.65 * uTrance);
    float left = limb(photo, vec2(92.0, 130.0), vec2(80.0, 440.0)) *
      smoothstep(152.0, 108.0, photo.x);
    float right = limb(photo, vec2(572.0, 130.0), vec2(570.0, 460.0)) *
      smoothstep(508.0, 552.0, photo.x);
    point = turn(point, vec2(92.0, 130.0), (late.x * 0.09 + uEars * 0.26) * left);
    point = turn(point, vec2(572.0, 130.0), (late.x * 0.09 + uEars * 0.26) * right);

    vec2 nose = vec2(332.0, 270.0);
    point += (photo - nose) * uSniff * 0.09 * spot(photo, nose, vec2(95.0, 75.0));
    point.y -= uSniff * 8.0 * spot(photo, nose, vec2(130.0, 100.0));

    // Морда випнута, тож голова крутиться в об'ємі
    vec2 side = (photo - vec2(330.0, 240.0)) / vec2(360.0, 400.0);
    float relief = 60.0 * (1.0 - dot(side, side)) +
      130.0 * spot(photo, vec2(335.0, 290.0), vec2(165.0, 150.0)) - 50.0 * (left + right);
    float head = smoothstep(560.0, 440.0, photo.y);
    point = mix(point, face(point, vec2(330.0, 320.0), relief, round * vec2(0.16, 0.1)), head);
    point = turn(point, vec2(330.0, 520.0), late.x * 0.035 * head);
    depth += relief * 0.45 * head;
  `,
  fragment: /* glsl */ `
    color = paint(point);

    // Кольори течуть від маківки донизу
    float flow = TAU * uFlow + uTrance * 0.9 * wave(1.0, point.y / 260.0);
    float dyed = smoothstep(0.1, 0.4, max(color.r, max(color.g, color.b)) -
      min(color.r, min(color.g, color.b)));
    vec3 vivid = hue(color.rgb, flow);
    vec3 milk = color.rgb * hue(vec3(1.25, 0.75, 1.0), flow + point.y / 70.0);
    color.rgb = mix(color.rgb, mix(mix(color.rgb, milk, uTrance), vivid, dyed), uWake);

    // Спіралі в скельцях
    vec2 center = point.x < 330.0 ? vec2(168.0, 189.0) : vec2(480.0, 189.0);
    vec2 q = (point - center) / (point.x < 330.0 ? vec2(60.0, 52.0) : vec2(54.0, 52.0));
    float glass = smoothstep(1.0, 0.9, pow(pow(abs(q.x), 3.2) + pow(abs(q.y), 3.2), 0.3125)) *
      smoothstep(140.0, 146.0, point.y);
    float radius = length(q);
    float turnWay = point.x < 330.0 ? 1.0 : -1.0;
    float arms = sin(turnWay * atan(q.y, q.x) * 3.0 + log(radius + 0.03) * 7.0 - TAU * uLoop * 14.0);
    vec3 paintA = hue(vec3(1.0, 0.85, 0.1), TAU * uLoop * 2.0);
    vec3 paintB = hue(vec3(0.75, 0.05, 0.55), TAU * uLoop * 2.0);
    vec3 swirl = mix(paintB, paintA, smoothstep(-0.35, 0.35, arms));
    swirl *= 0.55 + 0.6 * smoothstep(1.1, 0.0, radius);
    color.rgb = mix(color.rgb, swirl, glass * uTrance * 0.88 * color.a * uWake);
    color.rgb += vec3(0.9) * glass * color.a * uWake *
      sheen(point - center, 0.6, -34.0 + 6.0 * wave(2.0, 0.0), 6.0) * 0.4;
  `,
};

export const World = ({ textures, timeline, wake }) => (
  <Painting timeline={timeline} wake={wake} rig={rig} play={play}>
    <Layer map={textures.back} z={-150} fragment={back} isSolid />
    <Layer map={textures.dog} columns={44} rows={42} {...dog} />
  </Painting>
);
