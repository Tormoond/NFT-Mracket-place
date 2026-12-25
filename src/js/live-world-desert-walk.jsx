import { Layer, Motes, Painting } from './live-paint';

/*
 * Desert Walk: іржавий мандрівник іде просто на глядача. Коліна згинаються, руки
 * йдуть навперемін із ногами, з-під ступнів куриться пил, ліхтар-око блимає.
 */
const at = name =>
  new URL(`../img/live/desert-walk-${name}.webp`, import.meta.url).href;
export const images = { back: at('back'), walker: at('walker') };

const rig = { look: 0, glitch: 0, gust: 0 };

const play = (timeline, rig) =>
  timeline
    .to(rig, { look: 1, duration: 0.8, ease: 'power2.inOut' }, 0.9)
    .to(rig, { look: -1, duration: 1.3, ease: 'power2.inOut' }, 2.5)
    .to(rig, { look: 0, duration: 0.9, ease: 'power2.inOut' }, 4.6)
    // Око збоїть
    .to(
      rig,
      { glitch: 1, duration: 0.05, repeat: 5, yoyo: true, repeatDelay: 0.04 },
      1.9
    )
    .to(
      rig,
      { glitch: 1, duration: 0.05, repeat: 3, yoyo: true, repeatDelay: 0.07 },
      4.2
    )
    // Порив вітру з піском
    .to(rig, { gust: 1, duration: 1.4, ease: 'sine.inOut' }, 2.6)
    .to(rig, { gust: 0, duration: 1.9, ease: 'sine.inOut' }, 4.4);

// П'ять подвійних кроків за цикл
const PACE = '5.0';

const back = /* glsl */ `
  // Земля пливе назустріч: дві копії картини змінюють одна одну
  float deep = max(point.y - 302.0, 0.5);
  float a = fract(uLoop * 4.0);
  float b = fract(uLoop * 4.0 + 0.5);
  float nearA = 1.0 / (1.0 / deep + a * 0.0018);
  float nearB = 1.0 / (1.0 / deep + b * 0.0018);
  vec4 first = paint(vec2(330.0 + (point.x - 330.0) * nearA / deep, 302.0 + nearA));
  vec4 second = paint(vec2(330.0 + (point.x - 330.0) * nearB / deep, 302.0 + nearB));

  // Над обрієм тремтить гаряче повітря
  float hot = exp(-pow((point.y - 300.0) / 42.0, 2.0));
  vec2 haze = vec2(5.0, 3.0) * (drift(point / vec2(170.0, 90.0), vec2(0.1, -0.9)) - 0.5) * hot;
  color = paint(point + haze * uWake);
  color = mix(color, mix(first, second, abs(a * 2.0 - 1.0)), smoothstep(306.0, 330.0, point.y) * uWake);

  // Тінь під ногами дихає разом із кроком
  float step0 = sin(TAU * uLoop * ${PACE});
  float shade = spot(point, vec2(344.0 - 8.0 * step0, 566.0), vec2(105.0, 22.0));
  color.rgb *= 1.0 - 0.42 * shade * uWake;
`;

const walker = {
  vertex: /* glsl */ `
    float beat = TAU * uLoop * ${PACE};
    float right = smoothstep(335.0, 347.0, photo.x);
    float down = clamp((photo.y - 302.0) / 262.0, 0.0, 1.0);

    // Нога: cos — наскільки вона попереду, sin — наскільки піднята
    float leg = beat + right * 3.14159;
    float ahead = cos(leg);
    float lift = max(-sin(leg), 0.0);
    float knee = exp(-pow((down - 0.38) / 0.2, 2.0)) * step(302.0, photo.y);
    float shin = smoothstep(0.34, 1.0, down);
    push.z += down * ahead * 86.0 + lift * (52.0 * knee - 46.0 * shin);
    point.y -= lift * (15.0 * smoothstep(0.0, 0.4, down) + 40.0 * shin);
    point.x += (right * 2.0 - 1.0) * lift * 7.0 * knee;

    // Рука йде вперед разом із протилежною ногою
    float left = smoothstep(301.0, 285.0, photo.x);
    float rightArm = smoothstep(393.0, 409.0, photo.x);
    float arm = smoothstep(125.0, 345.0, photo.y) * step(photo.y, 380.0);
    float swing = cos(beat) * (rightArm - left);
    push.z += swing * arm * 82.0;
    point.y -= arm * arm * (13.0 * max(swing, 0.0) + 5.0 * max(-swing, 0.0));

    // Тулуб: осідає на кожному кроці, хитається до опорної ноги, скручується
    float body = 1.0 - down;
    float chest = smoothstep(310.0, 130.0, photo.y);
    point.y += body * 6.0 * cos(beat * 2.0);
    point.x -= sin(beat) * (3.0 + 7.0 * body);
    push.z += chest * (photo.x - 343.0) * 0.42 * cos(beat);
    point = turn(point, vec2(343.0, 310.0), 0.032 * sin(beat) * body);

    // Голова тримається рівно й роздивляється
    float head = smoothstep(104.0, 88.0, photo.y);
    vec2 side = (photo - vec2(346.0, 58.0)) / vec2(36.0, 46.0);
    float relief = 30.0 * max(1.0 - dot(side, side), 0.0);
    point = mix(point, face(point, vec2(346.0, 80.0), relief, vec2(uLook * 0.32, 0.05 * cos(beat * 2.0))), head);
    point = turn(point, vec2(343.0, 100.0), (-0.034 * sin(beat) + uGlitch * 0.05) * head);
  `,
  fragment: /* glsl */ `
    color = paint(point);
    // Око-ліхтар
    float lamp = spot(point, vec2(358.0, 61.0), vec2(13.0));
    float second = spot(point, vec2(328.0, 62.0), vec2(8.0, 11.0));
    float power = (0.35 + 0.12 * wave(6.0, 0.0)) - uGlitch * 1.1;
    color.rgb *= 1.0 + (lamp + second * 0.6) * power * uWake;
    color.rgb += vec3(1.0, 0.5, 0.1) * spot(point, vec2(352.0, 62.0), vec2(44.0, 38.0)) *
      (0.2 - 0.2 * uGlitch) * color.a * uWake;
  `,
};

// Пил з-під ступні: хмарка на кожен крок
const puffs = {
  vertex: /* glsl */ `
    float count = ${PACE} * 2.0;
    float order0 = floor(seed.x * count);
    // Ступня торкається землі на початку свого кроку
    float age = fract(uLoop - order0 / count) * 7.0 / 0.95;
    float foot = mod(order0, 2.0);
    float run = 1.0 - pow(1.0 - min(age, 1.0), 2.0);
    point = mix(vec2(318.0, 572.0), vec2(374.0, 562.0), foot);
    point += vec2((seed.y - 0.5) * (40.0 + 130.0 * run) + 26.0 * uGust * run, -run * 40.0 * seed.z + 4.0);
    depth = 30.0 + 50.0 * seed.w;
    size = vec2(4.0 + 25.0 * run * (0.5 + seed.w));
    vAlpha = step(age, 1.0) * pow(1.0 - min(age, 1.0), 1.4) * 0.42;
  `,
  fragment: /* glsl */ `
    float soft = smoothstep(1.0, 0.0, length(vShape));
    float puff = textureLod(uNoise, vShape * 0.2 + vSeed.zw, 0.0).r;
    color = vec4(vec3(0.86, 0.66, 0.4), 0.95) * soft * smoothstep(0.2, 0.8, puff + soft * 0.3);
  `,
};

// Пісок летить низько над землею
const sand = /* glsl */ `
  float low = smoothstep(290.0, 520.0, point.y);
  float high = 0.16 * uGust;
  float rows = drift(vec2(point.x / 820.0, point.y / 105.0 + 0.25 * sin(point.x / 260.0)), vec2(1.0, 0.0));
  float fine = drift(vec2(point.x / 420.0, point.y / 42.0), vec2(2.0, 0.0));
  float streak = smoothstep(0.5, 1.0, rows) * (0.55 + 0.45 * fine);
  color = vec4(0.93, 0.74, 0.46, 1.0) * streak * (low * (0.2 + 0.42 * uGust) + high) * uWake;
`;

export const World = ({ textures, timeline, wake }) => (
  <Painting timeline={timeline} wake={wake} rig={rig} play={play} sway={[6, 2]}>
    <Layer map={textures.back} z={-130} fragment={back} isSolid />
    <Layer
      map={textures.walker}
      area={[228, 4, 451, 584]}
      columns={40}
      rows={64}
      {...walker}
    />
    <Motes count={70} {...puffs} />
    <Layer map={textures.back} z={60} fragment={sand} />
  </Painting>
);
