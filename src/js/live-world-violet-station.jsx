import { Layer, Motes, Painting } from './live-paint';

/*
 * Violet Station: станція зависла над планетою. Вона сканує міста променем,
 * супутники облітають її по колу, рушії підтримують, фіолетова зірка пульсує.
 */
const at = name =>
  new URL(`../img/live/violet-station-${name}.webp`, import.meta.url).href;
export const images = {
  back: at('back'),
  station: at('station'),
  drone: at('drone'),
};

const rig = { beam: 0, sweep: 0, lean: 0, flare: 0, found: 0 };

const play = (timeline, rig) => {
  const ease = 'sine.inOut';

  timeline
    .to(rig, { flare: 1, duration: 0.7, ease: 'power2.out' }, 0.2)
    .to(rig, { flare: 0, duration: 1.6, ease: 'power2.inOut' }, 0.9)
    // Промінь опускається й шукає
    .to(rig, { beam: 1, duration: 0.6, ease: 'power3.out' }, 0.8)
    .to(rig, { sweep: -1, lean: -1, duration: 1.1, ease }, 1.2)
    .to(rig, { sweep: 1, lean: 1, duration: 1.8, ease }, 2.35)
    .to(rig, { sweep: 0.35, lean: 0.4, duration: 0.6, ease }, 4.2)
    // Знайшов
    .to(rig, { found: 1, duration: 0.18, repeat: 5, yoyo: true }, 4.65)
    .to(rig, { beam: 0, duration: 0.5, ease: 'power3.in' }, 5.75)
    .to(rig, { sweep: 0, lean: 0, duration: 0.8, ease }, 6.1)
    .to(rig, { flare: 0.7, duration: 0.4, ease: 'power2.out' }, 4.7)
    .to(rig, { flare: 0, duration: 1.3, ease: 'power2.inOut' }, 5.2);
};

const back = /* glsl */ `
  float across = (point.x - 330.0) / 330.0;
  float below = point.y - 428.0 - 29.0 * across * across;
  // Планета обертається: дві копії картини змінюють одна одну
  vec2 way = vec2(-90.0, 5.0) * smoothstep(0.0, 170.0, below);
  float a = fract(uLoop * 2.0);
  float b = fract(uLoop * 2.0 + 0.5);
  color = mix(paint(point - way * (a - 0.5)), paint(point - way * (b - 0.5)), abs(a * 2.0 - 1.0));
  color = mix(paint(point), color, step(0.0, below) * uWake);
  // Вогні міст і зорі
  color.rgb = glimmer(color.rgb, point, 5.0, 0.95 * uWake);
  // Атмосфера ледь світиться
  color.rgb += vec3(0.55, 0.28, 0.6) * exp(-abs(below) / 16.0) * (0.12 + 0.1 * wave(1.0, across * 0.5)) * uWake;

  // Зірка вгорі
  vec2 gap = point - vec2(443.0, 1.0);
  float glow = exp(-length(gap) / (60.0 + 70.0 * uFlare));
  float rays = glint(point, vec2(443.0, 1.0), 130.0 + 210.0 * uFlare);
  color.rgb += (vec3(0.8, 0.25, 0.95) * glow * (0.12 + 0.5 * uFlare) +
    vec3(1.0, 0.75, 1.0) * rays * (0.1 + 0.34 * uFlare)) * uWake;
`;

// Промінь-сканер: конус до планети й сітка в плямі світла
const beam = /* glsl */ `
  vec2 from = vec2(306.0 + uLean * 7.0, 388.0);
  vec2 to = vec2(306.0 + uSweep * 178.0, 500.0);
  float t = (point.y - from.y) / (to.y - from.y) / max(uBeam, 0.001);
  float half0 = 4.0 + 52.0 * t;
  float x = (point.x - mix(from.x, to.x, t)) / half0;
  float cone = smoothstep(1.0, 0.75, abs(x)) * step(0.0, t) * smoothstep(1.02, 0.9, t);
  float stripes = 0.75 + 0.25 * sin(t * 40.0 - TAU * uLoop * 14.0);
  vec3 tint = mix(vec3(0.45, 0.75, 1.0), vec3(1.0, 0.35, 0.75), uFound);
  vec2 disc = (point - to) / vec2(58.0, 15.0);
  float radius = length(disc);
  float pool = smoothstep(1.0, 0.92, radius);
  float grid = max(smoothstep(0.75, 1.0, abs(sin(disc.x * 9.0))), smoothstep(0.75, 1.0, abs(sin(disc.y * 6.0 + TAU * uLoop * 7.0))));
  float rim = smoothstep(0.1, 0.0, abs(radius - 0.95));
  float landed = smoothstep(0.85, 1.0, uBeam);
  color.rgb = tint * (cone * stripes * (0.42 - 0.22 * t) + (pool * (0.3 + 0.12 * grid - 0.12 * radius) + rim * 0.55) * landed) * uBeam * uWake;
`;

const station = {
  vertex: /* glsl */ `
    // Висить важко: корпус гойдається, кабель і гармата відстають
    float cable = limb(photo, vec2(238.0, 352.0), vec2(196.0, 432.0)) * smoothstep(245.0, 225.0, photo.x);
    point = turn(point, vec2(238.0, 352.0), (0.12 * wave(2.0, 0.2) + uLean * 0.22) * cable);
    float gun = smoothstep(228.0, 200.0, photo.x) * smoothstep(320.0, 300.0, photo.y);
    point.y += gun * 5.0 * wave(3.0, 0.1);
    vec2 side = (photo - vec2(308.0, 280.0)) / vec2(160.0, 150.0);
    float relief = 62.0 * max(1.0 - dot(side, side), 0.0);
    point = face(point, vec2(308.0, 290.0), relief, vec2(uLean * 0.13 + 0.03 * wave(1.0, 0.2), 0.03 * wave(1.0, 0.5)));
    point = turn(point, vec2(308.0, 290.0), uLean * 0.055 + 0.016 * wave(1.0, 0.0));
    point += vec2(uLean * 9.0, 9.0 * wave(2.0, 0.0));
    depth += relief * 0.6;
  `,
  fragment: /* glsl */ `
    color = paint(point);
    // Емблема-квітка обертається, вікна блимають
    color = mix(color, spinDisc(color, point, vec4(337.0, 191.0, 13.0, 12.5), TAU * uLoop * 2.0), uWake);
    color.rgb = glimmer(color.rgb, point, 6.0, 0.9 * smoothstep(235.0, 262.0, point.y) * uWake);
    // Знизу світить промінь, збоку — зірка
    vec3 tint = mix(vec3(0.3, 0.6, 1.0), vec3(1.0, 0.3, 0.65), uFound);
    color.rgb += tint * smoothstep(330.0, 420.0, point.y) * uBeam * 0.22 * color.a * uWake;
    color.rgb += vec3(0.7, 0.3, 0.9) * smoothstep(250.0, 160.0, point.y) * uFlare * 0.3 * color.a * uWake;
  `,
};

// Полум'я під двома опорами
const flames = {
  vertex: /* glsl */ `
    float right = step(0.5, seed.x);
    float flicker = 0.8 + 0.2 * sin(TAU * uLoop * 42.0 + right * 2.0);
    point = mix(vec2(251.0, 432.0), vec2(362.0, 444.0), right);
    point = turn(point, vec2(308.0, 290.0), uLean * 0.055 + 0.016 * wave(1.0, 0.0));
    point += vec2(uLean * 9.0, 9.0 * wave(2.0, 0.0));
    size = vec2(11.0, 30.0 * flicker);
    depth = 20.0;
  `,
  fragment: /* glsl */ `
    // Полум'я звужується донизу
    float tail = vShape.y * 0.5 + 0.5;
    float width = mix(0.15, 0.75, tail);
    float body = smoothstep(width, 0.0, abs(vShape.x)) * smoothstep(0.0, 0.5, tail) * smoothstep(1.0, 0.8, tail);
    color.rgb = mix(vec3(0.35, 0.3, 1.0), vec3(0.8, 0.95, 1.0), body) * body * 0.9;
  `,
};

// Супутники облітають станцію: одні й ті самі за нею та перед нею
const orbit = isFront => ({
  vertex: /* glsl */ `
    float turnAt = TAU * (seed.x + uLoop);
    float wide = 205.0 + 70.0 * seed.y;
    point = vec2(308.0 + cos(turnAt) * wide, 275.0 + 70.0 * (seed.z - 0.5) + sin(turnAt) * (26.0 + 26.0 * seed.w));
    depth = sin(turnAt) * 170.0;
    // Збоку супутник видно в профіль, на розвороті — спереду
    size = vec2(-33.0 * sin(turnAt), 16.0) * (1.1 + 0.6 * seed.w);
    angle = -0.22 * sign(sin(turnAt));
    vAlpha = step(0.0, sin(turnAt) * ${
      isFront ? '1.0' : '-1.0'
    }) * smoothstep(0.0, 0.12, abs(sin(turnAt)));
  `,
  fragment: /* glsl */ `
    vec2 place = vec2(vShape.x, -vShape.y) * 0.5 + 0.5;
    color = texture2D(uMap, place);
    color.rgb += vec3(1.0, 0.3, 0.55) * exp(-18.0 * dot(vShape - vec2(-0.75, 0.3), vShape - vec2(-0.75, 0.3))) *
      (0.6 + 0.6 * sin(TAU * uLoop * 21.0 + vSeed.x * 9.0));
  `,
});

export const World = ({ textures, timeline, wake }) => (
  <Painting timeline={timeline} wake={wake} rig={rig} play={play}>
    <Layer map={textures.back} z={-200} fragment={back} isSolid />
    <Layer
      map={textures.back}
      area={[60, 384, 560, 524]}
      z={-60}
      fragment={beam}
    />
    <Motes count={5} map={textures.drone} {...orbit(false)} />
    <Motes count={2} {...flames} />
    <Layer
      map={textures.station}
      area={[155, 161, 452, 435]}
      columns={22}
      rows={22}
      {...station}
    />
    <Motes count={5} map={textures.drone} {...orbit(true)} />
  </Painting>
);
