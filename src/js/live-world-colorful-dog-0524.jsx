import { Layer, Motes, Painting } from './live-paint';

/*
 * Colorful Dog #0524: обтрушується. Голова крутиться, вуха ляскають, на всі
 * боки летить фарба, і кілька плям лишається на «склі» просто перед глядачем.
 */
export const images = {
  back: new URL('../img/live/colorful-dog-0524-back.webp', import.meta.url)
    .href,
  dog: new URL('../img/live/colorful-dog-0524-dog.webp', import.meta.url).href,
};

const rig = { shake: 0, crouch: 0, blink: 0, dizzy: 0, lick: 0 };

const play = (timeline, rig) =>
  timeline
    .to(rig, { blink: 1, duration: 0.1, repeat: 1, yoyo: true }, 0.45)
    // Замах…
    .to(rig, { crouch: 1, duration: 0.55, ease: 'power2.inOut' }, 0.9)
    .to(rig, { blink: 1, duration: 0.2 }, 1.3)
    // …і струшується
    .to(rig, { shake: 1, duration: 0.4, ease: 'power2.in' }, 1.4)
    .to(rig, { shake: 0, duration: 0.75, ease: 'power1.out' }, 3)
    .to(rig, { crouch: 0, duration: 0.6, ease: 'power2.inOut' }, 3.15)
    .to(rig, { blink: 0, duration: 0.3 }, 3.6)
    // Паморочиться
    .to(rig, { dizzy: 1, duration: 0.35, ease: 'sine.out' }, 3.7)
    .to(rig, { dizzy: 0, duration: 1.6, ease: 'sine.inOut' }, 4.4)
    .to(
      rig,
      { blink: 1, duration: 0.1, repeat: 3, yoyo: true, repeatDelay: 0.06 },
      5.35
    )
    .to(
      rig,
      { lick: 1, duration: 0.16, repeat: 3, yoyo: true, ease: 'sine.inOut' },
      6.05
    );

const back = /* glsl */ `
  color = paint(point);
  color.rgb += hue(vec3(0.22, 0.06, 0.1), TAU * uLoop + point.x / 160.0) * uShake *
    spot(point, vec2(330.0, 230.0), vec2(460.0, 380.0)) * uWake;
`;

const dog = {
  vertex: /* glsl */ `
    float above = smoothstep(450.0, 380.0, photo.y);
    float left = limb(photo, vec2(135.0, 120.0), vec2(70.0, 370.0)) *
      smoothstep(146.0, 126.0, photo.x) * above;
    float right = limb(photo, vec2(520.0, 115.0), vec2(600.0, 350.0)) *
      smoothstep(524.0, 546.0, photo.x) * above;

    // Сім обертів туди-назад за секунду; вуха запізнюються на чверть змаху
    float roll = sin(TAU * uLoop * 38.0) * uShake;
    float late = sin(TAU * uLoop * 38.0 - 1.3) * uShake;
    float dizzy = uDizzy * wave(8.0, 0.0);
    point = turn(point, vec2(135.0, 120.0), (uShake * 0.36 + late * 0.5 + dizzy * 0.05) * left);
    point = turn(point, vec2(520.0, 115.0), (-uShake * 0.36 + late * 0.5 + dizzy * 0.05) * right);

    // Щоки й ніс теліпаються окремо від черепа
    vec2 muzzle = vec2(328.0, 365.0);
    float jowl = spot(photo, muzzle, vec2(150.0, 125.0));
    point.x += (late * 26.0) * jowl;
    point.y -= uLick * 5.0 * jowl;

    vec2 side = (photo - vec2(330.0, 230.0)) / vec2(340.0, 380.0);
    float relief = 70.0 * (1.0 - dot(side, side)) + 100.0 * jowl - 50.0 * (left + right);
    float head = smoothstep(520.0, 400.0, photo.y);
    point = mix(point, face(point, vec2(330.0, 300.0), relief,
      vec2(roll * 0.2 + dizzy * 0.09, uCrouch * 0.13 + uDizzy * 0.06 * wave(8.0, 0.25))), head);
    point = turn(point, vec2(330.0, 290.0), roll * 0.34 * head + dizzy * 0.05 * head);
    point.y += uCrouch * 16.0 * head;

    // Плечі ледь повторюють рух
    point.x -= roll * 12.0 * smoothstep(420.0, 560.0, photo.y);
    point.y -= 3.0 * wave(2.0, 0.0) * smoothstep(420.0, 560.0, photo.y);
    depth += relief * 0.5 * head + uCrouch * 20.0 * head;
  `,
  fragment: /* glsl */ `
    vec4 leftEye = vec4(213.0, 201.0, 40.0, 35.0);
    vec4 rightEye = vec4(441.0, 199.0, 41.0, 36.0);
    vec2 look = 7.0 * uDizzy * vec2(wave(8.0, 0.1), wave(8.0, 0.35));
    color = paint(gaze(gaze(point, leftEye, look), rightEye, look));
    color = blink(color, point, leftEye, -0.08, uBlink);
    color = blink(color, point, rightEye, 0.08, uBlink);
  `,
};

// Бризки: народжуються на хутрі, поки голова крутиться, і падають
const drops = {
  vertex: /* glsl */ `
    float born = 1.55 + seed.x * 1.75;
    float age = (uLoop * 7.0 - born) / (0.7 + seed.z * 0.5);
    float angle0 = seed.y * TAU;
    vec2 way = vec2(cos(angle0), sin(angle0) * 0.85 - 0.25);
    vec2 speed = way * (190.0 + 260.0 * seed.w);
    point = vec2(330.0, 235.0) + way * vec2(210.0, 170.0) + speed * age + vec2(0.0, 250.0 * age * age);
    vec2 fall = speed + vec2(0.0, 500.0 * age);
    angle = atan(fall.y, fall.x);
    depth = -20.0 + age * 460.0 * seed.z;
    size = vec2(1.35, 0.8) * mix(2.5, 7.5, seed.w * seed.w);
    vAlpha = step(0.0, age) * smoothstep(1.0, 0.75, age);
  `,
  fragment: /* glsl */ `
    float inside = smoothstep(1.0, 0.7, length(vShape));
    vec3 dye = clamp(hue(vec3(1.0, 0.24, 0.2), vSeed.y * 37.0), 0.0, 1.0);
    float light = smoothstep(0.45, 0.0, length(vShape - vec2(-0.25, 0.35)));
    color = vec4(mix(dye, vec3(1.0), light * 0.75), 1.0) * inside;
  `,
};

// Плями на склі: шльопаються, стікають і тануть
const splats = {
  vertex: /* glsl */ `
    float age = uLoop * 7.0 - (1.9 + seed.x * 1.5);
    point = vec2(mix(40.0, 620.0, fract(seed.x * 2.0 + seed.y * 0.3)),
      mix(60.0, 400.0, seed.z) + 16.0 * max(age, 0.0) * (0.4 + seed.w));
    depth = 330.0;
    size = vec2(mix(13.0, 34.0, seed.w)) * smoothstep(0.0, 0.07, age) *
      (1.0 + 0.35 * exp(-max(age, 0.0) * 14.0));
    vAlpha = step(0.0, age) * smoothstep(3.1, 1.7, age);
  `,
  fragment: /* glsl */ `
    // Рваний край: шум, узятий по колу, замикається сам на себе
    vec2 way = normalize(vShape + 0.0001);
    float edge = 0.6 + 0.62 * (textureLod(uNoise, way * 0.11 + vSeed.yz, 0.0).r - 0.5) +
      0.3 * (textureLod(uNoise, way * 0.3 + vSeed.zw, 0.0).g - 0.5);
    // Патьок донизу
    float run = smoothstep(0.17, 0.07, abs(vShape.x + 0.12)) * smoothstep(-1.0, -0.8, vShape.y) *
      step(vShape.y, 0.0);
    float inside = max(smoothstep(edge, edge - 0.09, length(vShape)), run);
    vec3 dye = clamp(hue(vec3(1.0, 0.24, 0.2), vSeed.y * 37.0), 0.0, 1.0);
    float light = smoothstep(0.24, 0.05, length(vShape - vec2(-0.2, 0.26)));
    float shade = smoothstep(edge - 0.3, edge, length(vShape));
    color = vec4(mix(dye * (1.0 - 0.35 * shade), vec3(1.0), light * 0.8), 1.0) * inside * 0.93;
  `,
};

export const World = ({ textures, timeline, wake }) => (
  <Painting timeline={timeline} wake={wake} rig={rig} play={play}>
    <Layer map={textures.back} z={-150} fragment={back} isSolid />
    <Layer
      map={textures.dog}
      area={[0, 22, 660, 590]}
      columns={44}
      rows={40}
      {...dog}
    />
    <Motes count={110} {...drops} />
    <Motes count={9} {...splats} />
  </Painting>
);
