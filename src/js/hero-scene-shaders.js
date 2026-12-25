/*
 * Шейдери сцени в hero. Кожен шар знає своє місце на картині: vPhoto — це
 * координати в її пікселях (496×391), вісь y дивиться вниз.
 */

const common = /* glsl */ `
  uniform vec2 uCenter; // центр фото на полотні, px
  uniform vec2 uFrame; // половина ширини й висоти фото, px
  uniform float uRadius; // заокруглення верхніх кутів, px
  uniform float uTime;
  uniform float uWake; // 0 — нерухоме фото, 1 — сцена ожила
  uniform float uGlow; // сила світіння місяця

  varying vec2 vPhoto;

  // Місяць на картині: центр і радіус
  const vec3 BALL = vec3(257.2, 149.8, 85.0);

  float hash(vec2 point) {
    vec3 p = fract(vec3(point.xyx) * 0.1031);
    p += dot(p, p.yzx + 33.33);
    return fract((p.x + p.y) * p.z);
  }

  // Рамка фото: усе за нею прозоре
  float frameMask() {
    vec2 point = gl_FragCoord.xy - uCenter;
    float radius = point.y > 0.0 ? uRadius : 0.0;
    vec2 corner = abs(point) - uFrame + radius;
    float gap = length(max(corner, 0.0)) + min(max(corner.x, corner.y), 0.0);
    return clamp(0.5 + radius - gap, 0.0, 1.0);
  }

  // Бікубічна вибірка: повільний рух не розмиває картину
  vec4 sharp(sampler2D map, vec2 uv) {
    vec2 size = vec2(textureSize(map, 0));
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

    vec4 color = texture2D(map, middle) * w12.x * w12.y;
    color += texture2D(map, vec2(middle.x, near.y)) * w12.x * w0.y;
    color += texture2D(map, vec2(near.x, middle.y)) * w0.x * w12.y;
    color += texture2D(map, vec2(far.x, middle.y)) * w3.x * w12.y;
    color += texture2D(map, vec2(middle.x, far.y)) * w12.x * w3.y;
    color /= w12.x * w12.y + w12.x * (w0.y + w3.y) + w12.y * (w0.x + w3.x);
    color.a = clamp(color.a, 0.0, 1.0);
    color.rgb = clamp(color.rgb, 0.0, color.a);
    return color;
  }
`;

export const layerVertex = /* glsl */ `
  attribute vec2 photo;
  varying vec2 vPhoto;

  void main() {
    vPhoto = photo;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

/** Небо: рівне тло, зорі, що мерехтять, і зрідка комета. */
export const skyFragment = /* glsl */ `
  ${common}
  uniform sampler2D uMap;
  uniform vec3 uComet; // голова комети: x, y, яскравість

  const vec2 COMET_TAIL = vec2(0.91, -0.414);

  float stars(vec2 point) {
    vec2 cell = floor(point / 24.0);
    vec2 place = vec2(hash(cell), hash(cell + 17.3));
    float size = hash(cell + 41.7);
    float blink = 0.5 + 0.5 * sin(uTime * (0.8 + 2.2 * place.x) + place.y * 60.0);
    float gap = length(point - (cell + 0.2 + 0.6 * place) * 24.0);
    return step(0.5, size) * size * mix(0.2, 1.0, blink) * smoothstep(1.5, 0.2, gap);
  }

  void main() {
    vec3 color = texture2D(uMap, vPhoto / vec2(496.0, 391.0)).rgb;
    float night = smoothstep(215.0, 60.0, vPhoto.y);
    color += vec3(0.86, 0.95, 1.0) * stars(vPhoto) * night * uWake * 0.85;

    vec2 behind = vPhoto - uComet.xy;
    float along = dot(behind, COMET_TAIL);
    float across = abs(dot(behind, vec2(-COMET_TAIL.y, COMET_TAIL.x)));
    float tail = step(0.0, along) * smoothstep(70.0, 0.0, along);
    color += vec3(1.0, 0.94, 0.82) * tail * smoothstep(1.4, 0.0, across) * uComet.z;

    // Дрібний шум ховає смуги на темному градієнті
    color += (hash(gl_FragCoord.xy) - 0.5) / 170.0;
    gl_FragColor = vec4(color, 1.0) * frameMask();
  }
`;

/** Поле квітів і хмари: безшовна смуга, що повільно пливе. */
export const bloomsFragment = /* glsl */ `
  ${common}
  uniform sampler2D uMap;
  uniform float uDrift;

  void main() {
    vec2 point = vPhoto + vec2(uDrift, 0.0);
    float phase = 2.4 * sin(point.y * 0.13 + point.x * 0.05);
    float spark = sin(uTime * 1.6 + point.x * 0.16 + phase);
    point.y += sin(uTime * 0.7 + point.x * 0.035) * 0.9 * uWake;

    vec4 color = sharp(uMap, point / vec2(798.0, 352.0));
    color.rgb *= 1.0 + 0.18 * spark * uWake;
    gl_FragColor = color * frameMask();
  }
`;

/** Сяйво довкола місяця й хвиля світла, з якої починається рух. */
export const glowFragment = /* glsl */ `
  ${common}
  uniform float uWave;

  void main() {
    vec2 point = (vPhoto - BALL.xy) / BALL.z;
    float radius = length(point);
    float side = 0.55 + 0.45 * dot(point / max(radius, 0.001), vec2(0.55, -0.83));
    float halo = exp(-max(radius - 1.0, 0.0) * 5.0) * smoothstep(1.3, 0.2, point.y);
    float ring = (radius - 1.0 - uWave * 3.4) * 5.0;
    float wave = exp(-ring * ring) * uWave * (1.0 - uWave) * 1.6;

    vec3 color = vec3(0.1, 0.55, 0.64) * halo * side * uGlow * 0.55;
    color += vec3(0.24, 0.5, 0.52) * wave;
    gl_FragColor = vec4(color * frameMask(), 0.0);
  }
`;

/**
 * Місяць на стропах. Верх рухається сам, а низ строп тримається за
 * космонавта, тож вони натягуються слідом за ним.
 */
export const moonVertex = /* glsl */ `
  attribute vec2 photo;
  attribute vec3 anchor;
  uniform mat4 uAstronaut;
  varying vec2 vPhoto;

  void main() {
    vPhoto = photo;
    vec4 free = modelMatrix * vec4(position, 1.0);
    vec4 held = uAstronaut * vec4(anchor, 1.0);
    float hold = smoothstep(158.0, 240.0, photo.y);
    gl_Position = projectionMatrix * viewMatrix * mix(free, held, hold);
  }
`;

export const moonFragment = /* glsl */ `
  ${common}
  uniform sampler2D uMap;
  uniform sampler2D uClouds;
  uniform float uSpin;

  // Розгортка хмар: 115° по колу, від 74° до -62° широти
  const float TURN = 2.00713;
  const float TOP = 1.29154;
  const float HEIGHT = 2.37365;

  void main() {
    vec4 color = sharp(uMap, (vPhoto - vec2(122.0, 14.0)) / vec2(270.0, 232.0));
    vec2 point = (vPhoto - BALL.xy) / BALL.z;
    float radius = length(point);

    // Хмари лежать на кулі, тому обертаються, а не просто їдуть убік
    float latitude = asin(clamp(-point.y, -1.0, 1.0));
    float longitude = asin(clamp(point.x / max(cos(latitude), 0.001), -1.0, 1.0));
    vec2 uv = vec2(longitude / TURN + 0.53913 + uSpin, (TOP - latitude) / HEIGHT);
    float face = 1.0 - smoothstep(0.8, 0.92, radius);
    face *= 1.0 - smoothstep(182.0, 200.0, vPhoto.y);
    vec4 clouds = texture2D(uClouds, uv) * face;
    color.rgb = clouds.rgb + color.rgb * (1.0 - clouds.a);

    float side = max(dot(point, vec2(0.62, -0.78)), 0.0);
    color.rgb *= 1.0 + uGlow * 0.42 * side * smoothstep(0.55, 1.0, radius);
    gl_FragColor = color * frameMask();
  }
`;

/** Передній обрій: смуга світла на ньому ледь пульсує разом із місяцем. */
export const horizonFragment = /* glsl */ `
  ${common}
  uniform sampler2D uMap;

  void main() {
    vec4 color = sharp(uMap, (vPhoto - vec2(0.0, 326.0)) / vec2(496.0, 65.0));
    float light = max(color.r, max(color.g, color.b));
    float shine = 0.5 + 0.5 * sin(uTime * 0.6 - vPhoto.x * 0.018);
    color.rgb *= 1.0 + 0.22 * uGlow * uWake * shine * light;
    // Нижче краю картини земля гасне: там її вже немає у файлі
    color.rgb *= 1.0 - 0.75 * smoothstep(386.0, 412.0, vPhoto.y);
    gl_FragColor = color * frameMask();
  }
`;

/** Космонавт: троси внизу й фігурка на шоломі гойдаються окремо від тіла. */
export const astronautVertex = /* glsl */ `
  attribute vec2 photo;
  uniform float uTime;
  uniform float uWake;
  varying vec2 vPhoto;

  void main() {
    vPhoto = photo;
    float low = smoothstep(286.0, 350.0, photo.y) * uWake;
    float high = smoothstep(188.0, 154.0, photo.y) * uWake;
    vec3 point = position;
    point.x += low * sin(uTime * 1.15 - photo.y * 0.05) * 4.2;
    point.y += low * sin(uTime * 0.95 + photo.x * 0.06) * 1.6;
    point.x += high * sin(uTime * 1.5) * 1.5;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(point, 1.0);
  }
`;

export const astronautFragment = /* glsl */ `
  ${common}
  uniform sampler2D uMap;
  uniform vec2 uTurn;

  void main() {
    vec2 uv = (vPhoto - vec2(176.0, 146.0)) / vec2(130.0, 206.0);

    // Розмита маска замінює карту глибини: середина тіла ближча за краї
    float depth = textureLod(uMap, uv, 3.5).a;
    uv += uTurn * depth;

    vec4 color = sharp(uMap, uv);
    float body = textureLod(uMap, uv + vec2(0.0, -0.012), 2.6).a;
    float edge = color.a * (1.0 - smoothstep(0.45, 0.95, body));
    // Світло місяця лягає лише на шолом і плечі
    edge *= smoothstep(285.0, 215.0, vPhoto.y);
    color.rgb += vec3(0.3, 0.68, 0.74) * edge * uGlow * uWake * 0.22;
    gl_FragColor = color * frameMask();
  }
`;

/**
 * Пелюстки: зриваються з поля квітів, летять на глядача й вилітають за рамку.
 * Кожна малюється двічі — за космонавтом і перед ним; зайву копію ховаємо.
 */
export const petalVertex = /* glsl */ `
  attribute vec4 seed;
  attribute vec3 tint;
  uniform float uTime;
  uniform float uFlow;
  uniform float uFront; // 1 — пелюстки перед космонавтом, 0 — за ним
  uniform float uCameraZ;
  uniform vec2 uCursor;
  varying vec2 vShape;
  varying vec3 vTint;
  varying float vAlpha;
  varying float vBlur;
  varying float vOpen;

  void main() {
    float age = uFlow * mix(0.75, 1.3, seed.x) - seed.w;
    float life = fract(age);
    float side = seed.y < 0.5 ? -1.0 : 1.0;
    float spread = abs(seed.y - 0.5) * 2.0;

    vec3 center = mix(
      vec3(side * mix(20.0, 350.0, spread), mix(-205.0, -90.0, seed.z), -300.0),
      vec3(side * mix(110.0, 215.0, spread), mix(-95.0, 190.0, seed.x), 290.0),
      vec3(smoothstep(0.0, 1.0, life), life * life * 0.35 + life * 0.65, pow(life, 1.2))
    );
    center.x += sin(uTime * 0.5 + seed.x * 40.0) * 13.0;
    center.y += sin(uTime * 0.7 + seed.z * 40.0) * 9.0;

    // Курсор відганяє пелюстки, як легкий вітер
    float scale = uCameraZ / (uCameraZ - center.z);
    vec2 away = center.xy * scale - uCursor;
    center.xy += normalize(away + 0.001) * smoothstep(95.0, 0.0, length(away)) * 34.0 / scale;

    vec3 angle = seed.xyz * 6.28 + uTime * (0.35 + seed.zxy * 0.8);
    vec3 c = cos(angle);
    vec3 s = sin(angle);
    mat3 turn = mat3(c.z, s.z, 0.0, -s.z, c.z, 0.0, 0.0, 0.0, 1.0)
      * mat3(c.y, 0.0, -s.y, 0.0, 1.0, 0.0, s.y, 0.0, c.y)
      * mat3(1.0, 0.0, 0.0, 0.0, c.x, s.x, 0.0, -s.x, c.x);

    float size = mix(3.8, 7.4, seed.z) + step(0.78, seed.w) * 3.6;
    vShape = position.xy * 2.0;
    vec3 petal = vec3(position.xy * 2.0, 0.55 * dot(vShape, vShape) - 0.3);
    vec3 normal = normalize(turn * vec3(-0.9 * vShape, 1.0));

    vTint = tint * mix(0.6, 1.18, abs(normal.z)) + 0.1 * abs(normal.y);
    vBlur = 0.5 * smoothstep(120.0, 290.0, center.z);
    vOpen = smoothstep(-20.0, 40.0, center.z);
    vAlpha = step(0.0, age) * smoothstep(0.0, 0.1, life) * smoothstep(1.0, 0.84, life);
    vAlpha *= 1.0 - 0.45 * vBlur;

    bool isFront = center.z > 40.0;
    gl_Position = isFront == (uFront > 0.5)
      ? projectionMatrix * modelViewMatrix * vec4(center + turn * petal * size, 1.0)
      : vec4(2.0, 2.0, 2.0, 1.0);
  }
`;

export const petalFragment = /* glsl */ `
  ${common}
  uniform float uFade; // смуга біля краю полотна, де пелюстка зникає, px
  varying vec2 vShape;
  varying vec3 vTint;
  varying float vAlpha;
  varying float vBlur;
  varying float vOpen;

  void main() {
    float width = 0.62 * sqrt(max(1.0 - vShape.y * vShape.y, 0.0));
    float edge = width * (1.0 + 0.3 * vShape.y) - abs(vShape.x);
    float soft = fwidth(edge) + vBlur;
    float alpha = smoothstep(-0.2 * soft, soft, edge) * vAlpha;

    vec2 border = uCenter - abs(gl_FragCoord.xy - uCenter);
    float open = smoothstep(0.0, uFade, min(border.x, border.y));
    alpha *= mix(frameMask(), open, vOpen);

    float vein = 1.0 - 0.16 * smoothstep(0.12, 0.0, abs(vShape.x));
    gl_FragColor = vec4(vTint * vein * alpha, alpha);
  }
`;
