import { Layer, Motes, Painting } from './live-paint';

/*
 * Street Ball: м'яч стискається, вистрибує просто на глядача, крутиться й
 * відскакує щораз нижче. Кросівок притупує, м'яч відкочується вбік і назад.
 */
const at = name =>
  new URL(`../img/live/street-ball-${name}.webp`, import.meta.url).href;
export const images = {
  back: at('back'),
  shade: at('shade'),
  ball: at('ball'),
  light: at('light'),
};

const rig = { lift: 0, squash: 0, spin: 0, roll: 0, tap: 0, dust: 1, hit: 0 };

const play = (timeline, rig) => {
  timeline
    .to(rig, { squash: 1, duration: 0.3, ease: 'power2.inOut' }, 0.15)
    .to(rig, { squash: -0.55, duration: 0.09 }, 0.45)
    .to(rig, { squash: 0, duration: 0.3 }, 0.58);

  // Кожен відскік: висота і скільки летить угору
  let time = 0.47;
  [
    [1, 0.42],
    [0.6, 0.33],
    [0.34, 0.25],
    [0.16, 0.17],
    [0.06, 0.1],
  ].forEach(([height, rise]) => {
    const land = time + rise * 2;
    timeline
      .to(rig, { lift: height, duration: rise, ease: 'power2.out' }, time)
      .to(rig, { lift: 0, duration: rise, ease: 'power2.in' }, time + rise)
      .to(
        rig,
        { squash: height * 0.85, duration: 0.05, ease: 'power2.out' },
        land
      )
      .to(rig, { squash: 0, duration: 0.11, ease: 'power2.in' }, land + 0.05)
      .fromTo(
        rig,
        { hit: height },
        { hit: 0, duration: 0.5, immediateRender: false },
        land
      )
      .to(rig, { tap: height, duration: 0.09, ease: 'power2.out' }, land - 0.16)
      .to(rig, { tap: 0, duration: 0.09, ease: 'power2.in' }, land - 0.06);
    if (height > 0.3) {
      timeline.fromTo(
        rig,
        { dust: 0 },
        { dust: 1, duration: 0.5, ease: 'power2.out', immediateRender: false },
        land
      );
    }
    time = land + 0.05;
  });

  timeline
    // Два повні оберти, поки скаче
    .fromTo(
      rig,
      { spin: 0 },
      { spin: 2, duration: 3, ease: 'power1.out' },
      0.45
    )
    // Відкотився, його спинили, прикотився назад
    .to(rig, { roll: 1, duration: 1, ease: 'sine.inOut' }, 3.6)
    .to(rig, { tap: 1, duration: 0.16, ease: 'power2.out' }, 4.4)
    .to(rig, { tap: 0, duration: 0.1, ease: 'power2.in' }, 4.6)
    .to(rig, { roll: -0.45, duration: 1.1, ease: 'sine.inOut' }, 4.75)
    .to(rig, { roll: 0, duration: 0.85, ease: 'sine.inOut' }, 5.9);
};

const back = {
  vertex: /* glsl */ `
    // Кросівок підіймає п'яту, коліно ледь згинається
    vec2 toe = vec2(420.0, 322.0);
    float shoe = spot(photo, vec2(480.0, 275.0), vec2(105.0, 95.0));
    point = turn(point, toe, uTap * 0.24 * smoothstep(0.0, 0.6, shoe) * -1.0);
    point.x -= uTap * 7.0 * spot(photo, vec2(425.0, 130.0), vec2(75.0, 130.0));
    point.y += uHit * 5.0 * sin(uHit * 18.0);
  `,
  fragment: /* glsl */ `
    color = paint(point);
    // Барвисте світло стіни дихає і спалахує від удару
    float above = smoothstep(340.0, 210.0, point.y);
    color.rgb *= 1.0 + above * (0.2 * (drift(point / 520.0, vec2(0.3, 0.1)) - 0.5) + uHit * 0.16) * uWake;
    float ring = (length((point - vec2(330.0, 545.0)) * vec2(1.0, 2.6)) - 130.0 - 330.0 * (1.0 - uHit)) / 34.0;
    color.rgb += vec3(0.4, 0.5, 0.5) * exp(-ring * ring) * uHit * uHit * 0.5 *
      smoothstep(330.0, 430.0, point.y) * uWake;
  `,
};

const shade = {
  vertex: /* glsl */ `
    vec2 center = vec2(335.0, 556.0);
    point = center + (point - center) * (1.0 - 0.36 * uLift + 0.1 * max(uSquash, 0.0));
    point.x += uRoll * 44.0;
  `,
  fragment: /* glsl */ `
    color = paint(point) * (1.0 - 0.55 * uLift * uWake);
  `,
};

const ball = {
  vertex: /* glsl */ `
    // Стискається до підлоги, а не до центра
    vec2 ground = vec2(307.0, 540.0);
    point = ground + (point - ground) * vec2(1.0 + 0.09 * uSquash, 1.0 - 0.13 * uSquash);
    point.y -= uLift * 192.0;
    point.x += uRoll * 44.0;
    depth += uLift * 95.0;
  `,
  fragment: /* glsl */ `
    // Фото натягнуто на кулю: повертаємо точку назад туди, звідки вона прийшла.
    // Зворотний бік — дзеркальний, тож шви сходяться
    const vec2 center = vec2(307.0, 408.5);
    const vec2 axis = vec2(0.83, 0.558); // уздовж швів
    const vec2 across = vec2(-0.558, 0.83);
    vec2 q = spin(-uRoll * 0.33) * (point - center) / 133.0;
    float height = sqrt(max(1.0 - dot(q, q), 0.0));
    float turned = uSpin * TAU;
    float side = dot(q, across);
    vec2 from = axis * dot(q, axis) + across * (side * cos(turned) + height * sin(turned));
    vec2 skin = center + from * 130.0;

    // Світло лишається на місці, крутиться тільки візерунок
    vec4 box = vec4(174.0, 275.0, 266.0, 267.0);
    vec3 here = texture2D(uLight, (point - box.xy) / box.zw).rgb;
    vec3 there = texture2D(uLight, (skin - box.xy) / box.zw).rgb;
    vec4 still = paint(point);
    vec3 live = paint(skin).rgb * clamp((here + 0.03) / (there + 0.03), 0.0, 3.0);
    color = vec4(mix(still.rgb, live * still.a, uWake), still.a);
    // Знизу відсвічує підлога
    color.rgb += vec3(0.05, 0.12, 0.14) * smoothstep(0.35, 1.0, (point.y - center.y) / 133.0) * color.a * uLift * uWake;
  `,
};

const dust = {
  vertex: /* glsl */ `
    float turnAt = seed.x * TAU;
    float run = uDust * (0.45 + 0.75 * seed.y);
    point = vec2(320.0, 540.0) + vec2(cos(turnAt), sin(turnAt) * 0.3) * (118.0 + 190.0 * run);
    point.y -= 46.0 * seed.z * sin(min(uDust * 3.1416, 3.1416));
    depth = sin(turnAt) * 60.0;
    size = vec2(mix(5.0, 20.0, seed.w)) * (0.5 + uDust);
    vAlpha = pow(1.0 - uDust, 1.5) * 0.4;
  `,
  fragment: /* glsl */ `
    color = vec4(vec3(0.82, 0.84, 0.74), 0.8) * smoothstep(1.0, 0.0, length(vShape));
  `,
};

export const World = ({ textures, timeline, wake }) => (
  <Painting timeline={timeline} wake={wake} rig={rig} play={play} sway={[4, 2]}>
    <Layer
      map={textures.back}
      z={-90}
      columns={30}
      rows={28}
      isSolid
      {...back}
    />
    <Layer
      map={textures.shade}
      area={[188, 497, 482, 590]}
      z={-90}
      {...shade}
    />
    <Motes count={36} {...dust} />
    <Layer
      map={textures.ball}
      area={[170, 269, 445, 547]}
      extra={{ light: textures.light }}
      {...ball}
    />
  </Painting>
);
