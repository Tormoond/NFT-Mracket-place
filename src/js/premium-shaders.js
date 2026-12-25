/*
 * Спільна частина шейдерів живих картин. Світи (premium-world-*.js)
 * дописують у ці шаблони лише те, що робить картину особливою. Координати
 * всюди в пікселях картини (660×590), вісь y дивиться вниз.
 */
const shared = /* glsl */ `
  uniform sampler2D uNoise; // безшовний шум, у кожному каналі свій
  uniform float uTime;
  uniform float uWake; // 0 — нерухоме фото, 1 — сцена ожила
  uniform vec2 uView; // куди дивиться глядач, приблизно від -1 до 1
  uniform vec2 uCursor; // курсор у пікселях картини
  uniform float uPixel; // скільки пікселів картини в одному екранному

  const float PI = 3.14159265;

  float hash(vec2 point) {
    vec3 p = fract(vec3(point.xyx) * 0.1031);
    p += dot(p, p.yzx + 33.33);
    return fract((p.x + p.y) * p.z);
  }

  mat2 spin(float angle) {
    return mat2(cos(angle), sin(angle), -sin(angle), cos(angle));
  }

  // Клуби: шум, що повільно перетікає сам у себе
  float billow(vec2 point, float time) {
    float large = textureLod(uNoise, point + vec2(time, time * 0.4), 0.0).r;
    float small = textureLod(uNoise, point * 2.7 - vec2(time * 1.3, -time), 0.0).g;
    return large * 0.62 + small * 0.38;
  }
`;

const sharedVertex = /* glsl */ `
  ${shared}

  // Точка картини → точка сцени на глибині z, що в кадрі лежить там само
  vec3 toScene(vec2 point, float z) {
    vec2 offset = vec2(point.x - 330.0, 295.0 - point.y);
    return vec3(offset * (825.0 - z) / 825.0, z);
  }
`;

// І навпаки: де на картині лежить точка нерухомої сцени
const toPhoto = /* glsl */ `
  vec2 toPhoto(vec3 place) {
    vec2 offset = place.xy * 825.0 / (825.0 - place.z);
    return vec2(330.0 + offset.x, 295.0 - offset.y);
  }
`;

const sharedFragment = /* glsl */ `
  ${shared}
  uniform vec2 uSize; // розмір полотна, px
  uniform vec2 uCenter; // центр картини на полотні, px
  uniform vec2 uFrame; // половина ширини й висоти рамки, px
  uniform vec4 uCorner; // верхні кути рамки, px: лівий xy, правий zw
  uniform float uCut; // 1 — кути зрізані навскіс, 0 — заокруглені
  uniform vec4 uBleed; // полотно за рамкою: ліворуч, унизу, праворуч, угорі, px
  uniform vec4 uShade; // колір і прозорість тла рамки
  uniform float uLod; // котру зі зменшених копій картини брати

  // Рамка картини: усе за нею прозоре
  float frameMask() {
    vec2 point = gl_FragCoord.xy - uCenter;
    vec2 radius = point.x < 0.0 ? uCorner.xy : uCorner.zw;
    if (point.y < 0.0) radius = vec2(0.01);
    vec2 corner = max((abs(point) - uFrame + radius) / radius, 0.0);
    float reach = mix(length(corner), corner.x + corner.y, uCut);
    float bend = length(corner / radius) / max(reach, 1e-4);
    float slope = mix(bend, length(step(1e-4, corner) / radius), uCut);
    return clamp(0.5 + (1.0 - reach) / max(slope, 1e-4), 0.0, 1.0);
  }

  // Для того, що вилітає за рамку: зникає лише біля краю полотна
  float openMask() {
    vec4 border = vec4(gl_FragCoord.xy, uSize - gl_FragCoord.xy);
    vec4 open = smoothstep(vec4(0.0), max(uBleed * 0.6, 0.01), border);
    return min(min(open.x, open.y), min(open.z, open.w));
  }

  // Відстань від рамки назовні: 0 — на рамці, 1 — на краю полотна
  float outside() {
    vec2 gap = max(abs(gl_FragCoord.xy - uCenter) - uFrame, 0.0);
    return length(gap) / max(uBleed.x, 1.0);
  }

  // Бікубічна вибірка: повільний рух не розмиває картину
  vec4 sharp(sampler2D map, vec2 uv) {
    vec2 size = vec2(textureSize(map, int(uLod)));
    vec2 point = uv * size;
    vec2 center = floor(point - 0.5) + 0.5;
    vec2 f = point - center;
    vec2 w0 = f * (-0.5 + f * (1.0 - 0.5 * f));
    vec2 w1 = 1.0 + f * f * (-2.5 + 1.5 * f);
    vec2 w2 = f * (0.5 + f * (2.0 - 1.5 * f));
    vec2 w3 = f * f * (-0.5 + 0.5 * f);
    vec2 w12 = w1 + w2;
    vec2 near = (center - 1.0) / size;
    vec2 middle = (center + w2 / w12) / size;
    vec2 far = (center + 2.0) / size;

    vec4 color = textureLod(map, middle, uLod) * w12.x * w12.y;
    color += textureLod(map, vec2(middle.x, near.y), uLod) * w12.x * w0.y;
    color += textureLod(map, vec2(near.x, middle.y), uLod) * w0.x * w12.y;
    color += textureLod(map, vec2(far.x, middle.y), uLod) * w3.x * w12.y;
    color += textureLod(map, vec2(middle.x, far.y), uLod) * w12.x * w3.y;
    color /= w12.x * w12.y + w12.x * (w0.y + w3.y) + w12.y * (w0.x + w3.x);
    color.a = clamp(color.a, 0.0, 1.0);
    color.rgb = clamp(color.rgb, 0.0, color.a);
    return color;
  }

  // Наскільки рух камери зсуває те, що стоїть на глибині depth
  vec2 lag(float depth) {
    return vec2(105.0, 62.0) * uView * depth / (825.0 - depth);
  }

  float glow(vec2 offset, float size) {
    return exp(-dot(offset, offset) / (size * size));
  }

  // Клубок диму: щільний у центрі, з рваними краями
  float puff(vec2 shape, float random) {
    float ragged = billow(shape * 0.16 + random * 7.0, uTime * 0.02);
    float gap = length(shape);
    float body = smoothstep(0.0, 0.75, 1.0 - gap + (ragged - 0.5) * 0.9);
    return body * smoothstep(1.0, 0.8, gap);
  }

  // Дрібний шум ховає смуги на темних градієнтах
  float grain() {
    return (hash(gl_FragCoord.xy) - 0.5) / 170.0;
  }
`;

/**
 * Шар картини. Код світу може зсунути вершину point; photo — її місце на
 * картині.
 */
export const createLayerVertex = ({ head = '', body = '' } = {}) => /* glsl */ `
  uniform vec3 uOrigin; // де в сцені стоїть центр шару
  varying vec3 vPlace;
  ${sharedVertex}
  ${toPhoto}
  ${head}

  void main() {
    vPlace = position + uOrigin;
    vec2 photo = toPhoto(vPlace);
    vec3 point = position;
    ${body}
    gl_Position = projectionMatrix * modelViewMatrix * vec4(point, 1.0);
  }
`;

/**
 * Колір шару. Код світу задає color (уже помножений на прозорість) і за
 * потреби mask: openMask() випускає шар за рамку.
 */
export const createLayerFragment = ({
  head = '',
  body = 'color = layer(point);',
} = {}) => /* glsl */ `
  uniform sampler2D uMap;
  uniform vec4 uArea; // де на картині лежить текстура шару
  varying vec3 vPlace;
  ${sharedFragment}
  ${toPhoto}

  vec2 toUv(vec2 point) {
    return (point - uArea.xy) / (uArea.zw - uArea.xy);
  }

  vec4 layer(vec2 point) {
    return sharp(uMap, toUv(point));
  }

  // Рівень, на якому картинка шару така сама завбільшки, як картина
  float ownLevel() {
    return log2(float(textureSize(uMap, 0).x) / (uArea.z - uArea.x));
  }

  // Розмита картина: рівень 1 удвічі мутніший за неї, 2 — учетверо. Від
  // розміру картинки не залежить
  vec4 blur(vec2 point, float level) {
    return textureLod(uMap, toUv(point), level + ownLevel());
  }

  // Те саме, але відносно того, що видно: на маленькій картці картина й сама
  // мутніша, тож розмиття там ширше
  vec4 haze(vec2 point, float level) {
    return textureLod(uMap, toUv(point), level + max(uLod, ownLevel()));
  }

  // 1 — у межах текстури шару, 0 — за ними, де видно лише її віддзеркалення
  float within(vec2 point) {
    vec2 uv = toUv(point);
    vec2 inside = step(0.0, uv) * step(uv, vec2(1.0));
    return inside.x * inside.y;
  }

  // За бічними краями шару обрій-дуга хилиться далі, а не йде знову вгору
  vec2 extend(vec2 point, float bend) {
    float wide = uArea.z - uArea.x;
    float inside = uArea.z - abs(mod(point.x - uArea.x, 2.0 * wide) - wide);
    float drop = pow(point.x - 330.0, 2.0) - pow(inside - 330.0, 2.0);
    return vec2(point.x, point.y - drop * bend);
  }

  // Дрібні яскраві вогники блимають, а великі світлі плями — ні. Лише для
  // суцільних шарів: край вирізаного предмета теж здався б вогником.
  float twinkle(vec2 point, vec4 color) {
    vec3 around = haze(point, 3.5).rgb;
    float detail = dot(color.rgb - around, vec3(0.4));
    vec2 cell = floor(point / 6.0);
    float beat = sin(uTime * (1.5 + 4.0 * hash(cell)) + hash(cell + 9.1) * 40.0);
    float power = beat > 0.0 ? 0.9 : 0.35;
    return 1.0 + power * beat * smoothstep(0.08, 0.3, detail) * uWake;
  }

  ${head}

  void main() {
    vec2 point = toPhoto(vPlace);
    vec4 color = vec4(0.0);
    float mask = frameMask();
    ${body}
    gl_FragColor = color * mask;
  }
`;

/**
 * Частинки: код світу ставить кожну через sprite() або streak() і задає vAlpha.
 * Те, що ближче до глядача за площину картини, вільно вилітає за рамку.
 */
export const createParticleVertex = ({ head = '', body }) => /* glsl */ `
  attribute vec4 seed; // чотири випадкові числа частинки
  uniform float uSide; // 1 — лише ближчі за uDivide, -1 — лише дальші, 0 — усі
  uniform float uDivide;
  uniform float uAspect;
  varying vec2 vShape; // від -1 до 1 від центра частинки
  varying vec4 vSeed;
  varying float vAlpha;
  varying float vOpen;
  ${sharedVertex}

  void show(float depth, vec4 place) {
    vOpen = smoothstep(-20.0, 40.0, depth);
    bool isHidden = (depth - uDivide) * uSide < 0.0;
    gl_Position = isHidden ? vec4(2.0, 2.0, 2.0, 1.0) : place;
  }

  // Плямка, повернута до глядача
  void sprite(vec3 center, vec2 size, float angle) {
    vec2 corner = spin(angle) * (vShape * size);
    vec4 point = vec4(center + vec3(corner, 0.0), 1.0);
    show(center.z, projectionMatrix * modelViewMatrix * point);
  }

  // Риска від tail до head: слід вогника, комети чи іскри
  void streak(vec3 tail, vec3 head, float width) {
    vec4 a = projectionMatrix * modelViewMatrix * vec4(tail, 1.0);
    vec4 b = projectionMatrix * modelViewMatrix * vec4(head, 1.0);
    vec2 stretch = vec2(uAspect, 1.0);
    vec2 line = (b.xy / b.w - a.xy / a.w) * stretch;
    float size = length(line);
    vec2 along = size > 1e-5 ? line / size : vec2(1.0, 0.0);
    vec4 point = mix(a, b, vShape.x * 0.5 + 0.5);
    float thick = width * projectionMatrix[1][1] / point.w;
    vec2 offset = (vec2(-along.y, along.x) * vShape.y + along * vShape.x) * thick;
    point.xy += offset / stretch * point.w;
    show(head.z, point);
  }

  ${head}

  void main() {
    vShape = position.xy * 2.0;
    vSeed = seed;
    vAlpha = 1.0;
    ${body}
  }
`;

export const createParticleFragment = ({ head = '', body }) => /* glsl */ `
  uniform sampler2D uMap;
  varying vec2 vShape;
  varying vec4 vSeed;
  varying float vAlpha;
  varying float vOpen;
  ${sharedFragment}
  ${head}

  void main() {
    vec4 color = vec4(0.0);
    ${body}
    gl_FragColor = color * vAlpha * mix(frameMask(), openMask(), vOpen);
  }
`;
