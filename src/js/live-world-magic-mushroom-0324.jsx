import { Layer, Motes, Painting } from './live-paint';

/*
 * Magic Mushroom 0324: гриб дихає, мов медуза. Вдих — шапка розкривається, а
 * намистинами біжить світло. Видих — вона стискається й викидає хмару спор, і
 * малі гриби підскакують.
 */
const at = name =>
  new URL(`../img/live/magic-mushroom-0324-${name}.webp`, import.meta.url).href;
export const images = {
  back: at('back'),
  main: at('main'),
  left: at('left'),
  right: at('right'),
  zones: new URL('../img/highlight/highlight-layer-zones.webp', import.meta.url)
    .href,
};

export const photo = { width: 660, height: 660 }; // це фото квадратне

const rig = {
  open: 0,
  charge: 0,
  flash: 0,
  burst: 0,
  hopLeft: 0,
  hopRight: 0,
};

const play = (timeline, rig) =>
  timeline
    // Глибокий вдих і видих
    .to(rig, { open: 1, charge: 1, duration: 1.5, ease: 'sine.inOut' }, 0.2)
    .to(rig, { open: -1.25, duration: 0.4, ease: 'power3.in' }, 1.75)
    .to(rig, { flash: 1, duration: 0.35, ease: 'power2.in' }, 1.8)
    .fromTo(rig, { burst: 0 }, { burst: 1, duration: 4.2, ease: 'none' }, 2.05)
    .to(rig, { charge: 0, duration: 0.5 }, 2.1)
    .to(rig, { open: 0, duration: 1.9, ease: 'elastic.out(1, 0.42)' }, 2.15)
    .to(rig, { flash: 0, duration: 2, ease: 'power2.out' }, 2.2)
    .to(rig, { hopLeft: 1, duration: 0.26, ease: 'power2.out' }, 2.25)
    .to(rig, { hopLeft: 0, duration: 1.5, ease: 'elastic.out(1, 0.35)' }, 2.51)
    .to(rig, { hopRight: 1, duration: 0.26, ease: 'power2.out' }, 2.4)
    .to(rig, { hopRight: 0, duration: 1.5, ease: 'elastic.out(1, 0.35)' }, 2.66)
    // Ще один, спокійніший
    .to(rig, { open: 0.6, charge: 0.5, duration: 1, ease: 'sine.inOut' }, 4.2)
    .to(rig, { open: -0.5, duration: 0.35, ease: 'power3.in' }, 5.2)
    .to(rig, { charge: 0, duration: 0.6 }, 5.3)
    .to(rig, { open: 0, duration: 1.4, ease: 'elastic.out(1, 0.45)' }, 5.55);

const back = {
  // Земля внизу близько, темрява за шапкою далеко
  vertex: /* glsl */ `
    depth = mix(-260.0, 0.0, smoothstep(430.0, 555.0, photo.y));
  `,
  fragment: /* glsl */ `
    color = paint(point);
    // Сяйво дихає разом із шапкою
    float halo = spot(point, vec2(330.0, 230.0), vec2(400.0, 290.0));
    float mist = drift(point / vec2(900.0, 620.0), vec2(0.2, 0.3));
    vec3 tone = mix(vec3(0.03, 0.34, 0.4), vec3(0.4, 0.08, 0.42), smoothstep(150.0, 430.0, point.y));
    color.rgb += tone * halo * mist * (0.45 + 0.3 * uCharge + 0.7 * uFlash) * uWake;
  `,
};

const small = (hop, middle, phase) => ({
  vertex: /* glsl */ `
    float height = smoothstep(548.0, 430.0, photo.y);
    point.x += (4.0 * wave(1.0, ${phase}) + (photo.x - ${middle}) * 0.08 * ${hop}) * height;
    point.y += (13.0 * ${hop} + 1.8 * wave(2.0, ${phase})) * height;
  `,
  fragment: /* glsl */ `
    color = paint(point);
    color.rgb = glimmer(color.rgb, point, 3.0, 0.9 * uWake);
    color.rgb *= 1.0 + 0.7 * abs(${hop}) * uWake;
  `,
});

const main = {
  vertex: /* glsl */ `
    // 1 — шапка, 0 — ніжка: вона стоїть на місці
    float stem = 46.0 + 50.0 * smoothstep(400.0, 540.0, photo.y);
    float away = smoothstep(stem, stem + 24.0, abs(photo.x - 330.0));
    float cap = max(smoothstep(344.0, 308.0, photo.y), away * smoothstep(386.0, 366.0, photo.y));
    float across = (photo.x - 330.0) / 290.0;
    float side = across * across;

    // Вдих підіймає краї, видих стягує їх донизу
    point += vec2(across * abs(across) * 13.0, 6.0 - 32.0 * side) * uOpen * cap;
    // Край хвилюється, мов тканина у воді
    float skirt = smoothstep(200.0, 350.0, photo.y) * cap;
    point.x += 3.8 * skirt * sin(TAU * uLoop * 3.0 + photo.y * 0.035 + photo.x * 0.011);
    point.y += 2.6 * skirt * sin(TAU * uLoop * 4.0 + photo.x * 0.028);
    // Ніжка пружинить, увесь гриб похитується
    float height = smoothstep(560.0, 300.0, photo.y);
    point.y -= 10.0 * uOpen * height;
    point = turn(point, vec2(330.0, 590.0), 0.022 * wave(1.0, 0.0) * height);
    depth += mix(14.0, (1.0 - side) * 60.0, cap);
  `,
  fragment: /* glsl */ `
    color = paint(point);
    // Зони: червона — пластинки, зелена — намистини, обидві разом — облямівка
    vec2 zones = texture2D(uZones, (point + vec2(0.0, 35.0)) / 660.0).rg;
    float rim = min(zones.r, zones.g);
    float gills = zones.r - rim;
    float beads = zones.g - rim;
    vec3 base = color.rgb;
    vec3 light = vec3(0.0);

    // Намистини мерехтять, від верхівки розходяться хвилі кольору
    color.rgb = mix(base, glimmer(base, point, 4.0, 1.0), beads * uWake);
    float far = length((point - vec2(330.0, 60.0)) * vec2(0.62, 1.0));
    float ring = pow(0.5 + 0.5 * sin(far * 0.045 - TAU * uLoop * 4.0), 4.0);
    vec3 tint = mix(vec3(0.2, 0.6, 1.2), vec3(1.1, 0.3, 0.85), 0.5 + 0.5 * wave(1.0, point.x / 500.0));
    tint = mix(vec3(1.0, 0.6, 0.15), tint, clamp((base.b - base.g) * 4.0, 0.0, 1.0));
    light += beads * tint * (base.b * 0.8 + base.r * 0.25) * ring * (0.8 + 1.4 * uCharge);

    // Пластинками стікає світло; на видиху вони спалахують
    float flow = textureLod(uNoise, vec2((point.x - 330.0) / 96.0, point.y / 520.0 - uLoop), 0.0).g;
    float low = smoothstep(180.0, 350.0, point.y);
    light += base * vec3(1.2, 0.8, 0.55) * gills * (smoothstep(0.5, 0.95, flow) * (0.8 + uCharge) + uFlash * (0.4 + low));

    // Неоновою облямівкою біжать вогники
    float along = atan(point.x - 330.0, 300.0 - point.y);
    float chase = pow(0.5 + 0.5 * cos(along * 3.0 - TAU * uLoop * 3.0), 7.0);
    light += (base + vec3(0.1, 0.2, 0.24) * color.a) * rim * (chase * 1.1 + 0.4 * uCharge);

    // Ніжкою вгору підіймаються соки
    float stalk = (1.0 - zones.r) * (1.0 - zones.g) * smoothstep(320.0, 350.0, point.y) * smoothstep(120.0, 70.0, abs(point.x - 330.0));
    float gap = (560.0 - point.y) / 240.0 - fract(uLoop * 2.0 + 0.3) * 1.5;
    light += base * stalk * (vec3(0.55, 0.8, 0.65) * exp(-gap * gap * 26.0) + vec3(1.1, 0.6, 0.3) * uFlash * smoothstep(500.0, 320.0, point.y));

    // Що яскравіше місце, то менше світла: інакше воно вибілиться
    color.rgb += light * (1.0 - 0.8 * color.rgb) * uWake;
    // Внизу гриб стоїть, тож розчиняється в тому самому фото на тлі
    color *= smoothstep(588.0, 568.0, point.y);
  `,
};

// Звідки сиплеться пилок: нижній край шапки з двома лопатями
const edge = /* glsl */ `
  float across = seed.x * 2.0 - 1.0;
  float lobe = (abs(across) - 0.4) / 0.2;
  vec2 from = vec2(330.0 + across * 280.0, 278.0 + 80.0 * exp(-lobe * lobe) + 45.0 * exp(-across * across * 25.0));
`;

const spark = /* glsl */ `
  float gap = length(vShape);
  vec3 tone = vSeed.w < 0.6 ? vec3(1.0, 0.64, 0.24) : vSeed.w < 0.8 ? vec3(0.3, 0.95, 0.85) : vec3(1.0, 0.36, 0.68);
  float core = smoothstep(0.4, 0.15, gap);
  float halo = exp(-gap * gap * 6.0) * smoothstep(1.0, 0.7, gap) * 0.4;
  color.rgb = tone * halo + mix(tone, vec3(1.0, 0.97, 0.86), 0.5) * core;
`;

const dust = {
  vertex: /* glsl */ `
    ${edge}
    float life = fract(seed.y + uLoop * (seed.z > 0.6 ? 2.0 : 1.0));
    point = from + vec2(24.0 * sin(life * 7.0 + seed.w * 9.0), life * 320.0);
    depth = (seed.w - 0.5) * 300.0;
    size = vec2(mix(3.0, 7.0, seed.z * seed.w));
    vAlpha = smoothstep(0.0, 0.06, life) * smoothstep(1.0, 0.7, life) * (0.65 + 0.35 * wave(6.0, seed.w));
  `,
  fragment: spark,
};

const burst = side => ({
  vertex: /* glsl */ `
    ${edge}
    float age = clamp(uBurst * 1.3 - abs(across) * 0.1 - seed.z * 0.08, 0.0, 1.0);
    float reach = (1.0 - exp(-age * 7.0)) * mix(35.0, 230.0, seed.y * seed.y);
    point = from + vec2(across * 0.9 + (seed.w - 0.5), 0.95) * reach;
    point += vec2(16.0 * sin(age * 6.0 + seed.w * 20.0), 80.0 * age * seed.w);
    depth = (seed.y - 0.5) * 340.0;
    size = vec2(mix(3.6, 12.0, seed.w * seed.z));
    vAlpha = smoothstep(0.0, 0.03, age) * smoothstep(1.0, 0.4, age) * step(0.0, depth * ${side}.0);
  `,
  fragment: spark,
});

const puffs = {
  vertex: /* glsl */ `
    ${edge}
    float age = clamp(uBurst * 1.5 - abs(across) * 0.12, 0.0, 1.0);
    float run = 1.0 - exp(-age * 4.0);
    point = from + vec2(across * 0.7, 1.0) * run * mix(35.0, 125.0, seed.w);
    size = vec2(mix(12.0, 92.0, run) * mix(0.75, 1.25, seed.y));
    angle = seed.z * 6.0 + age;
    depth = 40.0 * (seed.z - 0.5);
    vAlpha = smoothstep(0.0, 0.05, age) * pow(1.0 - age, 1.5);
  `,
  fragment: /* glsl */ `
    float smoke = textureLod(uNoise, vShape * 0.22 + vSeed.zw, 0.0).r;
    float body = smoothstep(1.0, 0.1, length(vShape)) * smoothstep(0.25, 0.8, smoke);
    vec3 tone = mix(vec3(1.0, 0.6, 0.26), vec3(0.95, 0.36, 0.52), abs(vSeed.x * 2.0 - 1.0));
    color = vec4(tone * body * 0.6, body * 0.14);
  `,
};

export const World = ({ textures, timeline, wake }) => (
  <Painting timeline={timeline} wake={wake} rig={rig} play={play}>
    <Layer
      map={textures.back}
      area={[0, -35, 660, 625]}
      rows={20}
      {...back}
      isSolid
    />
    <Motes count={150} {...burst(-1)} />
    <Layer
      map={textures.left}
      area={[10, 435, 262, 545]}
      z={-22}
      columns={6}
      rows={8}
      {...small('uHopLeft', '136.0', '0.1')}
    />
    <Layer
      map={textures.right}
      area={[412, 398, 660, 545]}
      z={-34}
      columns={6}
      rows={8}
      {...small('uHopRight', '537.0', '0.5')}
    />
    <Layer
      map={textures.main}
      extra={{ zones: textures.zones }}
      area={[7, 47, 651, 590]}
      columns={44}
      rows={36}
      {...main}
    />
    <Motes count={20} {...puffs} />
    <Motes count={90} {...dust} />
    <Motes count={150} {...burst(1)} />
  </Painting>
);
