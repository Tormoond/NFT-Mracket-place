import { Layer, Motes, Painting } from './live-paint';

/*
 * Icecream Ape #0324: морозиво надто холодне. Підносить руку, завмирає від
 * холоду, дрижить, кадр береться інеєм — і він видихає хмару пари.
 */
export const images = {
  back: new URL('../img/live/icecream-ape-0324-back.webp', import.meta.url)
    .href,
  ape: new URL('../img/live/icecream-ape-0324-ape.webp', import.meta.url).href,
};

const rig = { hand: 0, cold: 0, shiver: 0, squint: 0, puff: 0, swing: 0 };

const play = (timeline, rig) =>
  timeline
    .to(rig, { hand: 1, duration: 0.7, ease: 'back.out(1.6)' }, 0.35)
    .to(rig, { hand: 0.72, duration: 0.25, ease: 'sine.inOut' }, 1.1)
    // Холод іде від країв кадру
    .to(rig, { cold: 1, duration: 1.15, ease: 'power2.inOut' }, 1.2)
    .to(rig, { squint: 0.75, duration: 0.3, ease: 'power2.out' }, 1.55)
    .to(rig, { shiver: 1, duration: 0.5, ease: 'power2.in' }, 1.6)
    .to(rig, { shiver: 0, duration: 0.6, ease: 'power2.out' }, 3)
    // Видих
    .fromTo(rig, { puff: 0 }, { puff: 1, duration: 2.6, ease: 'none' }, 3.45)
    .to(rig, { squint: 1, duration: 0.2 }, 3.15)
    .to(rig, { squint: 0, duration: 0.45, ease: 'power2.inOut' }, 3.65)
    .to(rig, { cold: 0, duration: 1.7, ease: 'power2.inOut' }, 3.9)
    .to(rig, { hand: 0, duration: 0.9, ease: 'power2.inOut' }, 4.6)
    .to(rig, { squint: 1, duration: 0.1, repeat: 1, yoyo: true }, 5.75)
    // Ланцюжок
    .to(rig, { swing: 1, duration: 0.6, ease: 'sine.out' }, 0.45)
    .to(rig, { swing: -0.7, duration: 0.6, ease: 'sine.inOut' }, 1.05)
    .to(rig, { swing: 0, duration: 0.5, ease: 'sine.inOut' }, 1.65)
    .to(rig, { swing: -0.8, duration: 0.6, ease: 'sine.out' }, 4.6)
    .to(rig, { swing: 0.5, duration: 0.6, ease: 'sine.inOut' }, 5.2)
    .to(rig, { swing: 0, duration: 0.6, ease: 'sine.inOut' }, 5.8);

const back = /* glsl */ `
  color = paint(point);
  color.rgb *= 0.95 + 0.1 * drift(point / 800.0, vec2(-0.2, 0.15));
  vec3 icy = vec3(0.42, 0.62, 0.78) * (0.55 + 0.6 * dot(color.rgb, vec3(0.33)));
  color.rgb = mix(color.rgb, icy, uCold * 0.55 * uWake);
`;

const ape = {
  vertex: /* glsl */ `
    float left = limb(photo, vec2(172.0, 215.0), vec2(132.0, 190.0)) *
      spot(photo, vec2(150.0, 210.0), vec2(52.0, 85.0));
    float right = limb(photo, vec2(502.0, 205.0), vec2(548.0, 180.0)) *
      spot(photo, vec2(525.0, 205.0), vec2(52.0, 90.0));
    float shake = sin(TAU * uLoop * 77.0) * uShiver;
    float late = sin(TAU * uLoop * 77.0 - 1.4) * uShiver;
    point.x += (right - left) * (late * 5.0 - uCold * 5.0);
    point.y += (right + left) * (3.0 * wave(3.0, 0.0) + uCold * 5.0);

    // Рука з морозивом
    float hand = smoothstep(485.0, 575.0, photo.x) * smoothstep(425.0, 480.0, photo.y);
    float cone = spot(photo, vec2(560.0, 580.0), vec2(130.0, 80.0));
    vec2 lift = vec2(-20.0, -34.0) * uHand + vec2(shake * 2.5, late * 1.5);
    point += lift * max(hand, cone);

    // Ланцюжок
    float chain = spot(photo, vec2(355.0, 560.0), vec2(75.0, 110.0));
    point.x += uSwing * 12.0 * chain * smoothstep(450.0, 590.0, photo.y);

    // Насуплені брови, стиснутий рот
    float brow = spot(photo, vec2(330.0, 148.0), vec2(170.0, 48.0));
    point.y += uSquint * 7.0 * brow;
    vec2 mouth = vec2(334.0, 340.0);
    float lips = spot(photo, mouth, vec2(115.0, 45.0));
    float breath = smoothstep(0.0, 0.05, uPuff) * smoothstep(0.42, 0.25, uPuff);
    point.x += (mouth.x - photo.x) * breath * 0.3 * lips;
    point.y += (photo.y - mouth.y) * breath * 0.45 * lips;

    vec2 side = (photo - vec2(335.0, 230.0)) / vec2(230.0, 320.0);
    float relief = 80.0 * max(1.0 - dot(side, side), -0.4) +
      85.0 * spot(photo, vec2(332.0, 300.0), vec2(130.0, 130.0));
    float head = smoothstep(0.0, 0.5, smoothstep(520.0, 380.0, photo.y) *
      spot(photo, vec2(335.0, 200.0), vec2(420.0, 440.0)));
    point = mix(point, face(point, vec2(335.0, 320.0), relief,
      vec2(0.07 * uHand + shake * 0.012, uHand * 0.05 + uCold * 0.05 - breath * 0.07)), head);
    point += vec2(shake * 3.0, late * 1.6 + uCold * 7.0) * head;

    // Плечі: зіщулився, а потім видихнув
    float chest = smoothstep(330.0, 480.0, photo.y) * (1.0 - head);
    point.y -= (3.5 * wave(2.0, 0.0) + uCold * 9.0 - breath * 9.0) * chest;
    point.x += (shake * 2.0 - (photo.x - 330.0) * uCold * 0.03) * chest;
    depth += relief * 0.45 * head;
  `,
  fragment: /* glsl */ `
    color = paint(point);
    color = blink(color, point, vec4(277.0, 181.0, 26.0, 12.0), 0.0, uSquint);
    color = blink(color, point, vec4(387.0, 181.0, 24.0, 12.0), 0.0, uSquint);
    // Синіє від холоду, на носі й вухах іній
    float light = dot(color.rgb, vec3(0.3, 0.5, 0.2));
    vec3 icy = vec3(light) * vec3(0.72, 0.98, 1.25);
    color.rgb = mix(color.rgb, icy, uCold * 0.5 * uWake);
    float where = spot(point, vec2(330.0, 285.0), vec2(110.0, 95.0)) + spot(point, vec2(330.0, 128.0), vec2(170.0, 40.0));
    color.rgb += vec3(0.12, 0.2, 0.28) * light * where * uCold * color.a * uWake;
  `,
};

// Пара з ніздрів і рота
const steam = {
  vertex: /* glsl */ `
    float born = seed.x * 0.4;
    float age = clamp((uPuff - born) / 0.56, 0.0, 1.0);
    float run = 1.0 - pow(1.0 - age, 2.2);
    float nostril = step(0.35, seed.y);
    vec2 from = mix(vec2(318.0 + 26.0 * step(0.17, seed.y), 252.0), vec2(334.0, 345.0), nostril);
    vec2 way = mix(vec2((step(0.17, seed.y) - 0.5) * 1.1, 0.75), vec2((seed.z - 0.5) * 1.5, 0.32), nostril);
    point = from + way * run * (150.0 + 170.0 * seed.w) - vec2(0.0, 95.0 * age * age) +
      vec2(14.0 * sin(age * 7.0 + seed.w * 6.0), 0.0) * age;
    depth = 90.0 + 250.0 * run * (0.4 + 0.6 * seed.z);
    size = vec2(12.0 + run * mix(60.0, 125.0, seed.w));
    angle = seed.z * 6.0 + age * (seed.w - 0.5) * 2.0;
    vAlpha = smoothstep(0.0, 0.12, age) * pow(1.0 - age, 1.1) * 0.55;
  `,
  fragment: /* glsl */ `
    float soft = smoothstep(1.0, 0.1, length(vShape));
    float puffs = textureLod(uNoise, vShape * 0.17 + vSeed.zw, 0.0).r;
    float cloud = soft * smoothstep(0.42, 0.95, puffs + soft * 0.35);
    color = vec4(vec3(0.9, 0.96, 1.0), 0.85) * cloud;
  `,
};

// Іній наростає на краях кадру: біла паморозь із тонкими прожилками
const frost = /* glsl */ `
  vec2 q = abs(point - vec2(330.0, 295.0)) / vec2(330.0, 295.0);
  float near = 300.0 * (1.0 - pow(pow(q.x, 3.0) + pow(q.y, 3.0), 0.333));
  vec2 bent = point + 60.0 * (textureLod(uNoise, point / 640.0, 0.0).rg - 0.5);
  float rough = textureLod(uNoise, bent / 420.0, 0.0).b;
  float vein = pow(1.0 - abs(textureLod(uNoise, bent / 520.0, 0.0).r * 2.0 - 1.0), 9.0) +
    0.8 * pow(1.0 - abs(textureLod(uNoise, bent.yx / 330.0, 0.0).g * 2.0 - 1.0), 9.0);
  float reach = uCold * 210.0 * (0.15 + rough) - 20.0;
  float ice = smoothstep(reach, reach - 130.0, near) * smoothstep(0.0, 0.15, uCold);
  float amount = ice * (0.46 + 0.26 * vein) * 0.85;
  color = vec4(vec3(0.86, 0.95, 1.0), 1.0) * amount;
`;

export const World = ({ textures, timeline, wake }) => (
  <Painting timeline={timeline} wake={wake} rig={rig} play={play}>
    <Layer map={textures.back} z={-150} fragment={back} isSolid />
    <Layer map={textures.ape} columns={44} rows={42} {...ape} />
    <Motes count={34} {...steam} />
    <Layer map={textures.back} fragment={frost} />
  </Painting>
);
