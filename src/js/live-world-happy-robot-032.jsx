import { Layer, Motes, Painting } from './live-paint';

/*
 * Happy Robot #032: допитливий. Крутить головою, наводить об'єктиви на різкість,
 * щось розповідає — і від подиву в нього відпадає щелепа, а з вух іде пара.
 */
const at = name =>
  new URL(`../img/live/happy-robot-032-${name}.webp`, import.meta.url).href;
export const images = {
  back: at('back'),
  body: at('body'),
  jaw: at('jaw'),
  top: at('top'),
};

const rig = {
  turn: 0,
  nod: 0,
  tilt: 0,
  look: 0,
  zoomLeft: 0,
  zoomRight: 0,
  open: 0,
  talk: 0,
  shut: 0,
  steam: 0,
};

const play = (timeline, rig) => {
  const ease = 'power3.inOut';

  timeline
    // Праворуч: придивляється одним оком, тоді другим
    .to(rig, { look: 1, duration: 0.22, ease: 'power3.out' }, 0.25)
    .to(rig, { turn: 0.3, tilt: 0.06, duration: 0.55, ease }, 0.35)
    .to(rig, { zoomRight: 1, duration: 0.35, ease: 'steps(5)' }, 0.95)
    .to(rig, { zoomRight: -0.4, duration: 0.3, ease: 'steps(4)' }, 1.4)
    // Ліворуч
    .to(rig, { look: -1, duration: 0.22, ease: 'power3.out' }, 1.65)
    .to(rig, { turn: -0.3, tilt: -0.09, duration: 0.65, ease }, 1.75)
    .to(
      rig,
      { zoomRight: 0, zoomLeft: 1, duration: 0.35, ease: 'steps(5)' },
      2.2
    )
    .to(rig, { zoomLeft: 0, duration: 0.3, ease: 'steps(4)' }, 2.75)
    // Повертається й розповідає
    .to(rig, { look: 0, duration: 0.2, ease: 'power3.out' }, 2.85)
    .to(rig, { turn: 0, tilt: 0, duration: 0.45, ease }, 2.9)
    .to(rig, { talk: 1, duration: 0.15 }, 3.2);
  [0.4, 0.15, 0.55, 0.1, 0.45, 0.2, 0.5, 0].forEach((open, index) =>
    timeline.to(
      rig,
      { open, duration: 0.13, ease: 'sine.inOut' },
      3.2 + index * 0.14
    )
  );
  timeline
    .to(rig, { talk: 0, duration: 0.15 }, 4.3)
    // Ого!
    .to(rig, { open: 1.25, duration: 0.16, ease: 'power3.out' }, 4.5)
    .to(rig, { nod: -0.12, duration: 0.2, ease: 'power3.out' }, 4.5)
    .to(rig, { zoomLeft: -0.9, zoomRight: -0.9, duration: 0.1 }, 4.5)
    .to(
      rig,
      { zoomLeft: 1, zoomRight: 1, duration: 0.4, ease: 'back.out(2)' },
      4.75
    )
    .fromTo(rig, { steam: 0 }, { steam: 1, duration: 1.7, ease: 'none' }, 4.55)
    .to(rig, { open: 0, duration: 0.5, ease: 'bounce.out' }, 5.55)
    .to(rig, { nod: 0, duration: 0.6, ease: 'power2.inOut' }, 5.55)
    .to(
      rig,
      { zoomLeft: 0, zoomRight: 0, duration: 0.45, ease: 'steps(5)' },
      5.7
    )
    .to(
      rig,
      { shut: 1, duration: 0.09, repeat: 3, yoyo: true, repeatDelay: 0.05 },
      6.2
    );
};

// Верх, щелепа й те, що між ними, обертаються разом
const head = /* glsl */ `
  vec2 side = (photo - vec2(335.0, 280.0)) / vec2(230.0, 260.0);
  float relief = 66.0 * max(1.0 - dot(side, side), -0.2);
  point = face(point, vec2(335.0, 290.0), relief, vec2(uTurn, uNod));
  point = turn(point, vec2(335.0, 500.0), uTilt);
  point += vec2(uTurn * 26.0, -3.0 * wave(2.0, 0.0));
  depth += relief * 0.5;
`;

const back = /* glsl */ `
  color = paint(point);
  color.rgb *= 0.86 + 0.3 * drift(point / 620.0, vec2(-0.25, 0.1));
  color.rgb += vec3(0.02, 0.1, 0.16) * spot(point, vec2(330.0 + uLook * 160.0, 190.0), vec2(360.0, 300.0)) * uWake;
`;

const body = /* glsl */ `
  point.y -= 1.5 * wave(2.0, 0.0);
  point.x += uTurn * 10.0 * smoothstep(560.0, 480.0, photo.y);
`;

// Червоний шов, по якому голова ділиться надвоє
const seam = /* glsl */ `
  float below = photo.y - 348.0 + 26.0 * pow((photo.x - 325.0) / 180.0, 2.0);
`;

// Нутро рота: темрява і доріжка звуку. Тягнеться від верху голови до щелепи
const mouth = {
  vertex: /* glsl */ `
    ${seam}
    point.y += uOpen * 34.0 * smoothstep(-4.0, 14.0, below);
    ${head}
  `,
  fragment: /* glsl */ `
    vec2 photo = point;
    ${seam}
    float x = (point.x - 332.0) / 176.0;
    float shape = smoothstep(1.0, 0.985, abs(x)) * smoothstep(-9.0, -7.0, below);
    float voice = sin(x * 23.0 + TAU * uLoop * 35.0) * sin(x * 9.0 - TAU * uLoop * 21.0) * (1.0 - x * x);
    float line = abs(below - 5.5 - voice * 4.0 * (uTalk + 0.45)) * (1.0 + uOpen * 1.6);
    vec3 deep = mix(vec3(0.05, 0.09, 0.1), vec3(0.01, 0.015, 0.02), smoothstep(-6.0, 16.0, below));
    vec3 light = vec3(0.3, 0.85, 1.0) * (smoothstep(3.0, 1.2, line) + 0.45 * exp(-line * line / 70.0));
    light *= smoothstep(1.0, 0.8, abs(x)) * smoothstep(0.05, 0.3, uOpen);
    color = vec4(deep + light, 1.0) * shape * uWake;
  `,
};

const jaw = {
  vertex: /* glsl */ `
    point.y += uOpen * 34.0;
    point = turn(point, vec2(335.0, 480.0), uTalk * 0.012 * wave(21.0, 0.0));
    ${head}
  `,
  fragment: /* glsl */ `
    color = paint(point);
    // Кнопка на підборідді спалахує, коли він говорить
    float button = spot(point, vec2(310.0, 456.0), vec2(20.0));
    color.rgb += vec3(1.0, 0.25, 0.1) * button * (uOpen * 0.8 + 0.15 + 0.15 * wave(4.0, 0.0)) * uWake;
    // Відсвіт рота на краї щелепи
    color.rgb += vec3(0.1, 0.4, 0.5) * smoothstep(366.0, 340.0, point.y) *
      smoothstep(512.0, 480.0, point.x) * uOpen * color.a * uWake * 0.45;
  `,
};

const top = {
  vertex: /* glsl */ `
    // Вуха вискакують убік
    float left = smoothstep(152.0, 138.0, photo.x);
    float right = smoothstep(524.0, 534.0, photo.x);
    float pop = smoothstep(0.0, 0.05, uSteam) * smoothstep(1.0, 0.5, uSteam);
    point.x += (right - left) * pop * (12.0 + 3.0 * wave(35.0, 0.0));
    point.y -= uOpen * 7.0;
    ${head}
  `,
  fragment: /* glsl */ `
    vec4 leftEye = vec4(222.0, 197.0, 47.0, 54.0);
    vec4 rightEye = vec4(436.0, 197.0, 48.0, 54.0);
    vec2 look = vec2(uLook * 13.0, uNod * 40.0);
    vec2 inside = swell(swell(point, leftEye, uZoomLeft * 0.42), rightEye, uZoomRight * 0.42);
    color = paint(gaze(gaze(inside, leftEye, look), rightEye, look));

    // Світло об'єктива яскравішає, коли він наводиться
    float focus = point.x < 330.0 ? uZoomLeft : uZoomRight;
    float lens = spot(point, leftEye.xy, leftEye.zw) + spot(point, rightEye.xy, rightEye.zw);
    color.rgb += vec3(0.1, 0.45, 0.75) * lens * (0.12 * wave(3.0, 0.0) + abs(focus) * 0.4) * uWake;

    // Металеві повіки сходяться посередині
    vec4 eye = point.x < 330.0 ? leftEye : rightEye;
    vec2 q = (point - eye.xy) / (eye.zw + vec2(1.0));
    float cover = smoothstep(1.0, 0.96, length(q)) * smoothstep(1.02 - uShut - 0.03, 1.02 - uShut, abs(q.y));
    vec3 plate = paint(vec2(300.0 + q.x * 20.0, 112.0 + q.y * 10.0)).rgb;
    // Тінь від обідка зовні, світла смужка на краю повіки
    plate *= mix(0.82, 0.38, smoothstep(0.45, 1.0, length(q))) + 0.35 * smoothstep(0.1, 0.0, abs(abs(q.y) - (1.06 - uShut)));
    plate *= smoothstep(0.0, 0.05, abs(q.y));
    color.rgb = mix(color.rgb, plate, cover * step(0.01, uShut) * uWake);
  `,
};

// Пара з вух
const steam = {
  vertex: /* glsl */ `
    float way = seed.y < 0.5 ? -1.0 : 1.0;
    float age = clamp((uSteam - seed.x * 0.4) / 0.6, 0.0, 1.0);
    float run = 1.0 - pow(1.0 - age, 2.5);
    point = vec2(334.0 + way * 212.0, 279.0 - uOpen * 7.0) +
      vec2(way * run * (70.0 + 110.0 * seed.z), -run * 30.0 - 90.0 * age * age * seed.w);
    depth = 30.0 + 120.0 * run * seed.w;
    size = vec2(5.0 + run * mix(26.0, 60.0, seed.w));
    angle = seed.z * 6.0;
    vAlpha = smoothstep(0.0, 0.1, age) * pow(1.0 - age, 1.3) * 0.6;
  `,
  fragment: /* glsl */ `
    float soft = smoothstep(1.0, 0.1, length(vShape));
    float puffs = textureLod(uNoise, vShape * 0.17 + vSeed.zw, 0.0).r;
    color = vec4(vec3(0.86, 0.92, 0.93), 0.9) * soft * smoothstep(0.3, 0.85, puffs + soft * 0.4);
  `,
};

export const World = ({ textures, timeline, wake }) => (
  <Painting timeline={timeline} wake={wake} rig={rig} play={play}>
    <Layer map={textures.back} z={-190} fragment={back} isSolid />
    <Layer
      map={textures.body}
      area={[216, 474, 455, 590]}
      z={-20}
      rows={6}
      vertex={body}
    />
    <Motes count={36} {...steam} />
    <Layer
      map={textures.jaw}
      area={[150, 314, 514, 374]}
      columns={20}
      rows={12}
      {...mouth}
    />
    <Layer
      map={textures.jaw}
      area={[143, 314, 556, 493]}
      columns={20}
      rows={10}
      {...jaw}
    />
    <Layer
      map={textures.top}
      area={[113, 73, 558, 354]}
      columns={30}
      rows={20}
      {...top}
    />
  </Painting>
);
