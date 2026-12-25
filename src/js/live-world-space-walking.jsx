import { RepeatWrapping } from 'three';
import { Layer, Motes, Painting } from './live-paint';

/*
 * Space Walking: місяць — повітряна куля. Він натягує стропи, підхоплює
 * космонавта над обрієм, гойдає і м'яко ставить назад, а з поля злітають квіти.
 * Шари ті самі, що й у hero на головній.
 */
const at = name =>
  new URL(`../img/hero/hero-layer-${name}.webp`, import.meta.url).href;
export const images = {
  sky: at('sky'),
  blooms: at('blooms'),
  moon: at('moon'),
  clouds: at('moon-clouds'),
  horizon: at('horizon'),
  astronaut: at('astronaut'),
};
export const detail = 2; // пікселів картинки на один піксель картини
export const photo = { width: 748.4, height: 590 }; // це фото ширше за інші

const rig = { tug: 0, lift: 0, sway: 0, whirl: 0, comet: 0, land: 0 };

const play = (timeline, rig) => {
  const ease = 'sine.inOut';

  timeline
    // Куля смикає раз, удруге — і підіймає
    .to(rig, { tug: 1, duration: 0.5, ease: 'power2.out' }, 0.25)
    .to(rig, { tug: 0.2, duration: 0.45, ease }, 0.75)
    .to(rig, { tug: 1, duration: 0.45, ease: 'power2.out' }, 1.2)
    .to(rig, { lift: 1, duration: 1.7, ease: 'power2.inOut' }, 1.35)
    .fromTo(rig, { whirl: 0 }, { whirl: 1, duration: 4.4, ease: 'none' }, 1.5)
    .to(rig, { sway: -1, duration: 1.1, ease }, 1.6)
    .to(rig, { sway: 1, duration: 1.5, ease }, 2.7)
    .fromTo(
      rig,
      { comet: 0 },
      { comet: 1, duration: 1.3, ease: 'power1.in' },
      3
    )
    .to(rig, { sway: 0, duration: 1.3, ease }, 4.2)
    // Вниз і легкий поштовх об землю
    .to(rig, { lift: 0, tug: 0, duration: 1.5, ease: 'power2.inOut' }, 4.3)
    .to(rig, { land: 1, duration: 0.18, ease: 'power2.out' }, 5.6)
    .to(rig, { land: 0, duration: 0.9, ease: 'elastic.out(1, 0.4)' }, 5.78);
};

// Шари вирізано з ширшого фото 496×391: place — точка на ньому
const wide = /* glsl */ `
  vec2 place = point / 1.50895 + vec2(29.3, 0.0);
`;
const toArea = ([x0, y0, x1, y1]) => {
  const scale = 1.50895;
  return [(x0 - 29.3) * scale, y0 * scale, (x1 - 29.3) * scale, y1 * scale];
};

const sky = /* glsl */ `
  color = paint(point);
  // Зорі: по одній у клітинці, та й то не в кожній
  vec2 cell = floor(point / 34.0);
  vec2 inside = vec2(hash(cell), hash(cell + 17.3));
  float size = hash(cell + 41.7);
  float gap = length(point - (cell + 0.2 + 0.6 * inside) * 34.0);
  float star = step(0.45, size) * size * smoothstep(2.3, 0.3, gap);
  float beat = 0.55 + 0.45 * wave(2.0 + floor(inside.x * 4.0), inside.y);
  color.rgb += vec3(0.86, 0.95, 1.0) * star * beat * smoothstep(330.0, 90.0, point.y) * uWake;

  // Комета
  vec2 tail = point - mix(vec2(720.0, 40.0), vec2(40.0, 170.0), uComet);
  vec2 way = normalize(vec2(680.0, -130.0));
  float along = dot(tail, way);
  float across = abs(dot(tail, vec2(-way.y, way.x)));
  float trail = step(0.0, along) * smoothstep(150.0, 0.0, along) * smoothstep(2.4, 0.0, across);
  color.rgb += vec3(1.0, 0.94, 0.82) * (trail + exp(-dot(tail, tail) / 14.0)) * sin(uComet * 3.1416) * uWake;
`;

const blooms = /* glsl */ `
  ${wide}
  // Квіти гойдаються, мов на хвилях, і кожна мерехтить у своєму ритмі
  vec2 swell = vec2(5.0 * wave(1.0, place.y / 260.0), 3.4 * wave(2.0, -place.x / 210.0));
  color = texture2D(uMap, (place + swell * uWake) / vec2(798.0, 352.0));
  float spark = wave(3.0, 4.0 * textureLod(uNoise, place / 170.0, 0.0).a);
  color.rgb *= 1.0 + (0.24 * spark + 0.12 * uLift) * uWake;
`;

// Сяйво довкола місяця
const halo = /* glsl */ `
  vec2 ball = (point - vec2(343.9 + 20.0 * uSway, 226.0 - 34.0 * uLift - 10.0 * uTug)) / 128.0;
  float radius = length(ball);
  float side = 0.55 + 0.45 * dot(ball / max(radius, 0.001), vec2(0.55, -0.83));
  float light = exp(-max(radius - 1.0, 0.0) * 4.0) * smoothstep(1.4, 0.2, ball.y);
  color.rgb = vec3(0.1, 0.55, 0.64) * light * side * (0.3 + 0.12 * wave(2.0, 0.0) + 0.35 * uLift) * uWake;
`;

// Стропи внизу тримаються за космонавта, а верх іде сам
const pull = /* glsl */ `
  vec2 rise = vec2(12.0 * uSway, -27.0 * uLift - 3.0 * uTug + 4.0 * uLand);
`;

const moon = {
  vertex: /* glsl */ `
    ${pull}
    float held = smoothstep(238.0, 362.0, photo.y);
    vec2 balloon = turn(photo, vec2(343.9, 362.0), 0.05 * uSway);
    balloon += vec2(10.0 * uSway, -34.0 * uLift - 10.0 * uTug + 1.5 * wave(2.0, 0.2));
    // Натягнута куля трохи витягується
    balloon.y += (photo.y - 226.0) * 0.03 * uTug;
    balloon.x -= (photo.x - 343.9) * 0.02 * uTug;
    point = mix(balloon, photo + rise, held);
  `,
  fragment: /* glsl */ `
    ${wide}
    color = paint(point);
    // Хмари лежать на кулі, тому обертаються, а не просто їдуть убік
    vec2 ball = (place - vec2(257.2, 149.8)) / 85.0;
    float radius = length(ball);
    float latitude = asin(clamp(-ball.y, -1.0, 1.0));
    float longitude = asin(clamp(ball.x / max(cos(latitude), 0.001), -1.0, 1.0));
    vec2 uv = vec2(longitude / 2.00713 + 0.53913 + uLoop * uWake, (1.29154 - latitude) / 2.37365);
    float front = smoothstep(0.92, 0.8, radius) * smoothstep(200.0, 182.0, place.y);
    vec4 clouds = texture2D(uClouds, uv) * front;
    color.rgb = clouds.rgb + color.rgb * (1.0 - clouds.a);
    float side = max(dot(ball, vec2(0.62, -0.78)), 0.0);
    color.rgb *= 1.0 + (0.12 + 0.35 * uLift) * side * smoothstep(0.55, 1.0, radius) * uWake;
  `,
};

const horizon = /* glsl */ `
  color = paint(point);
  float light = max(color.r, max(color.g, color.b));
  color.rgb *= 1.0 + 0.3 * wave(2.0, -point.x / 420.0) * light * uWake;
  // Під космонавтом світлішає, коли він злітає
  color.rgb += vec3(0.5, 0.62, 0.55) * spot(point, vec2(338.0, 520.0), vec2(150.0, 26.0)) * uLift * 0.45 * color.a * uWake;
`;

const astronaut = {
  vertex: /* glsl */ `
    ${pull}
    // Висить на стропах, мов маятник, а ноги відстають
    vec2 hook = vec2(333.0, 352.0);
    float low = smoothstep(430.0, 530.0, photo.y);
    point = turn(point, hook, (-0.09 * uSway + 0.03 * wave(3.0, 0.0)) * uLift);
    point.x += low * uLift * (11.0 * wave(3.0, 0.12) - 9.0 * uSway);
    point.y += low * 3.0 * wave(3.0, photo.x / 90.0) * uLift;
    // Приземлився — присів
    point.y += (photo.y - 531.0) * -0.05 * uLand;
    point += rise;
    // Фігурка на шоломі балансує
    float tiny = smoothstep(276.0, 240.0, photo.y);
    point = turn(point, hook + rise + vec2(0.0, -76.0), tiny * (0.1 * wave(3.0, 0.3) - 0.22 * uSway * uLift));
    vec2 side = (photo - vec2(333.0, 390.0)) / vec2(70.0, 130.0);
    depth += 40.0 * max(1.0 - dot(side, side), 0.0);
  `,
  fragment: /* glsl */ `
    color = paint(point);
    float rim = color.a * smoothstep(0.95, 0.45, blur(point, 3.2).a) * smoothstep(430.0, 325.0, point.y);
    color.rgb += vec3(0.3, 0.68, 0.74) * rim * (0.2 + 0.3 * uLift) * uWake;
  `,
};

const tones = /* glsl */ `
  vec3 tone = vSeed.y < 0.3 ? vec3(0.97, 0.89, 0.69) : vSeed.y < 0.55 ? vec3(0.94, 0.7, 0.33) :
    vSeed.y < 0.8 ? vec3(1.0, 0.54, 0.29) : vec3(0.88, 0.36, 0.45);
  color = vec4(tone * (0.8 + 0.25 * vShape.y), 1.0) * petal(vShape, 0.3) * 0.95;
`;

// Квіти злітають вихором, щойно космонавт відривається від землі
const whirl = side => ({
  vertex: /* glsl */ `
    float age = clamp(uWhirl * 1.35 - seed.z * 0.35, 0.0, 1.0);
    float way = TAU * (seed.x + age * (1.2 + seed.w));
    float reach = 40.0 + 230.0 * (1.0 - pow(1.0 - age, 2.0)) * (0.4 + 0.6 * seed.y);
    point = vec2(338.0 + cos(way) * reach, 520.0 + sin(way) * 24.0 - 380.0 * age * (0.35 + 0.65 * seed.w));
    depth = sin(way) * reach * 0.9;
    float flip = TAU * (age * 4.0 + seed.y);
    size = vec2(0.3 + 0.7 * abs(cos(flip)), 1.0) * mix(3.6, 8.0, seed.w);
    angle = flip * 0.5;
    vAlpha = smoothstep(0.0, 0.06, age) * smoothstep(1.0, 0.7, age) * step(0.0, depth * ${side}.0);
  `,
  fragment: tones,
});

const petals = {
  vertex: /* glsl */ `
    float life = fract(seed.x + uLoop);
    depth = mix(-150.0, 300.0, seed.w);
    point = vec2(fract(seed.y * 1.7) * 740.0 - 40.0 + 40.0 * wave(1.0, seed.z), 610.0 - 660.0 * life);
    float flip = TAU * (life * (2.0 + floor(seed.z * 3.0)) + seed.y);
    size = vec2(0.3 + 0.7 * abs(cos(flip)), 1.0) * mix(3.0, 6.5, seed.z);
    angle = flip * 0.4;
    vAlpha = sin(life * 3.1416) * 0.9;
  `,
  fragment: tones,
};

export const World = ({ textures, timeline, wake }) => {
  // Обидві смуги безшовні
  textures.blooms.wrapS = RepeatWrapping;
  textures.clouds.wrapS = RepeatWrapping;

  return (
    <Painting timeline={timeline} wake={wake} rig={rig} play={play}>
      <Layer
        map={textures.sky}
        area={toArea([0, 0, 496, 391])}
        z={-330}
        fragment={sky}
        isSolid
      />
      <Layer
        map={textures.blooms}
        area={toArea([0, 0, 496, 352])}
        z={-270}
        fragment={blooms}
      />
      <Layer map={textures.sky} z={-200} fragment={halo} />
      <Layer
        map={textures.moon}
        extra={{ clouds: textures.clouds }}
        area={toArea([122, 14, 392, 246])}
        z={-190}
        columns={10}
        rows={24}
        {...moon}
      />
      <Layer
        map={textures.horizon}
        area={toArea([0, 326, 496, 391])}
        z={-50}
        fragment={horizon}
      />
      <Motes count={90} {...whirl(-1)} />
      <Layer
        map={textures.astronaut}
        area={toArea([176, 146, 306, 352])}
        z={30}
        columns={12}
        rows={26}
        {...astronaut}
      />
      <Motes count={90} {...whirl(1)} />
      <Motes count={30} {...petals} />
    </Painting>
  );
};
