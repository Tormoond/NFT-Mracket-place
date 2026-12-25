/*
 * Спільна частина шейдерів для live-paint.jsx. Світи дописують сюди лише те, що
 * робить картку особливою. Координати всюди в пікселях картини (660×590), вісь
 * y дивиться вниз, кути йдуть за годинниковою стрілкою.
 */
const shared = /* glsl */ `
  uniform sampler2D uNoise; // безшовний шум, у кожному каналі свій
  uniform float uLoop; // місце в циклі: від 0 до 1
  uniform float uWake; // 0 — нерухоме фото, 1 — картка ожила

  const float TAU = 6.28318531;

  float hash(vec2 point) {
    vec3 p = fract(vec3(point.xyx) * 0.1031);
    p += dot(p, p.yzx + 33.33);
    return fract((p.x + p.y) * p.z);
  }

  mat2 spin(float angle) {
    return mat2(cos(angle), sin(angle), -sin(angle), cos(angle));
  }

  vec2 turn(vec2 point, vec2 center, float angle) {
    return center + spin(angle) * (point - center);
  }

  // Гойдання від -1 до 1; turns — скільки разів за цикл, завжди ціле число
  float wave(float turns, float phase) {
    return sin(TAU * (uLoop * turns + phase));
  }

  // 1 у центрі еліпса, 0 на його краю
  float spot(vec2 point, vec2 center, vec2 radius) {
    vec2 gap = (point - center) / radius;
    return smoothstep(1.0, 0.0, dot(gap, gap));
  }

  // Хмарний шум, що пливе в бік way. Дві його копії змінюють одна одну, тож
  // наприкінці циклу він там, де починав.
  float drift(vec2 point, vec2 way) {
    float share = abs(uLoop * 2.0 - 1.0);
    float a = textureLod(uNoise, point - way * (uLoop - 0.5), 0.0).r;
    float b = textureLod(uNoise, point - way * (fract(uLoop + 0.5) - 0.5), 0.0).g;
    float sum = mix(a, b, share) - 0.5;
    // Суміш двох шумів блідіша за кожен із них: повертаємо контраст
    return 0.5 + sum / sqrt(share * share + (1.0 - share) * (1.0 - share));
  }
`;

const sharedVertex = /* glsl */ `
  uniform vec2 uPan; // повільне гойдання камери

  // Наскільки точка належить тому, що росте з base до tip: 0 в основі, 1 далі
  float limb(vec2 point, vec2 base, vec2 tip) {
    vec2 way = tip - base;
    return smoothstep(0.0, 0.7, dot(point - base, way) / dot(way, way));
  }

  // Поворот голови в об'ємі. look — кути праворуч і вниз, relief — наскільки
  // точка випнута до глядача
  vec2 face(vec2 point, vec2 center, float relief, vec2 look) {
    return center + (point - center) * cos(look) + relief * sin(look);
  }

  // Точка картини → точка сцени на глибині depth, що в кадрі лежить там само
  vec3 toScene(vec2 point, float depth) {
    vec2 offset = vec2(point.x - 330.0, 295.0 - point.y);
    return vec3(offset * (825.0 - depth) / 825.0, depth);
  }
`;

const sharedFragment = /* glsl */ `
  uniform sampler2D uMap;
  uniform vec4 uArea; // де на картині лежить текстура шару

  // Місце точки на текстурі шару. За краєм картини лежить її віддзеркалення:
  // його видно, коли камера відходить убік
  vec2 toMap(vec2 point) {
    vec2 start = min(uArea.xy, 0.0) + 4.0;
    vec2 end = max(uArea.zw, vec2(660.0, 590.0)) - 4.0;
    point = start + abs(point - start);
    point = end - abs(end - point);
    return (point - uArea.xy) / (uArea.zw - uArea.xy);
  }

  // Колір картини в точці, вже помножений на прозорість
  vec4 paint(vec2 point) {
    return texture2D(uMap, toMap(point), -0.6);
  }

  // Розмита картина: рівень 1 удвічі мутніший за неї, 2 — учетверо. Від
  // розміру картинки не залежить
  vec4 blur(vec2 point, float level) {
    float pixels = float(textureSize(uMap, 0).x) / (uArea.z - uArea.x);
    return textureLod(uMap, toMap(point), level + log2(pixels));
  }

  // Смуга світла впоперек напрямку angle; at — її місце на цьому напрямку
  float sheen(vec2 point, float angle, float at, float width) {
    float gap = (dot(point, vec2(cos(angle), sin(angle))) - at) / width;
    return exp(-gap * gap);
  }

  // Дрібні вогники картини мерехтять, кожен у своєму ритмі. Згасаючи, вогник
  // зливається з оточенням, а не темніє; power — від 0 до 1
  vec3 glimmer(vec3 color, vec2 point, float turns, float power) {
    vec4 around = texture2D(uMap, toMap(point), 3.0);
    vec4 here = paint(point);
    vec3 light = max(here.rgb - around.rgb / max(around.a, 0.01) * here.a, 0.0);
    float phase = 4.0 * textureLod(uNoise, point / 190.0, 0.0).a;
    return color + light * power * sin(TAU * (uLoop * turns + phase));
  }

  // Обертає відтінок кольору; TAU — повне коло
  vec3 hue(vec3 color, float angle) {
    const vec3 axis = vec3(0.57735);
    return color * cos(angle) + cross(axis, color) * sin(angle) +
      axis * dot(axis, color) * (1.0 - cos(angle));
  }

  // Картинка, що крутиться всередині еліпса (центр і півосі), як платівка
  vec4 spinDisc(vec4 color, vec2 point, vec4 disc, float angle) {
    vec2 q = (point - disc.xy) / disc.zw;
    vec4 turned = paint(disc.xy + spin(angle) * q * disc.zw);
    return mix(color, turned, smoothstep(1.0, 0.92, length(q)));
  }

  // Погляд: усередині ока (центр і півосі) картинка зсувається, краї стоять
  vec2 gaze(vec2 point, vec4 eye, vec2 look) {
    return point - look * smoothstep(1.0, 0.3, length((point - eye.xy) / eye.zw));
  }

  // Усередині ока картинка більшає (amount > 0) чи меншає (amount < 0)
  vec2 swell(vec2 point, vec4 eye, float amount) {
    vec2 gap = point - eye.xy;
    return point - gap * amount * smoothstep(1.0, 0.2, length(gap / eye.zw));
  }

  // Відблиск-зірочка
  float glint(vec2 point, vec2 center, float size) {
    vec2 q = abs(point - center) / size;
    return exp(-dot(q, q) * 9.0) + exp(-q.x * 16.0 - q.y * 2.6) + exp(-q.y * 16.0 - q.x * 2.6);
  }

  // Птах здалеку: shape — точка частинки, flap — помах крил від -1 до 1
  float bird(vec2 shape, float flap) {
    float x = abs(shape.x);
    float wing = flap * (0.75 - 0.55 * x) * x - 0.25 * x * x;
    float thick = 0.13 * (1.0 - x) + 0.02;
    return smoothstep(thick, thick * 0.3, abs(shape.y - wing)) * smoothstep(1.0, 0.85, x);
  }

  // Пелюстка сакури з виїмкою на кінчику; soft — наскільки вона розмита
  float petal(vec2 shape, float soft) {
    float wide = 0.66 * (1.0 + 0.35 * shape.y);
    float gap = length(vec2(shape.x / wide, shape.y)) + 0.45 * smoothstep(0.28, 0.0, abs(shape.x)) * smoothstep(0.55, 1.0, shape.y);
    return smoothstep(1.0, 1.0 - soft, gap);
  }

  // Повіка опускається на око; колір і хутро бере зі смуги над ним
  vec4 blink(vec4 color, vec2 point, vec4 eye, float angle, float shut) {
    vec2 q = spin(-angle) * (point - eye.xy) / eye.zw;
    float rim = sqrt(max(1.0 - q.x * q.x, 0.0));
    float edge = mix(-1.05, 0.9, shut) * rim;
    float soft = 1.4 / eye.w;
    float lid = smoothstep(edge + soft, edge - soft, q.y) *
      smoothstep(1.03, 0.97, length(q)) * step(0.01, shut);
    vec2 above = vec2(q.x, -rim - (q.y + rim) * 0.45 - 0.06);
    vec4 skin = paint(eye.xy + spin(angle) * (above * eye.zw));
    float lash = exp(-pow((q.y - edge) / 0.13, 2.0));
    skin.rgb *= (0.9 - 0.25 * smoothstep(-rim, edge, q.y)) * (1.0 - 0.7 * lash);
    return mix(color, skin, lid);
  }
`;

/** Шар картини: vertex зсуває point, fragment задає color у точці point. */
export const createLayer = (head, vertex = '', fragment = '') => ({
  vertexShader: /* glsl */ `
    uniform vec4 uBounds; // що накриває площина
    uniform float uDepth;
    varying vec2 vPoint;
    ${shared}
    ${sharedVertex}
    ${head}

    void main() {
      vec2 photo = mix(uBounds.xy, uBounds.zw, vec2(uv.x, 1.0 - uv.y));
      vec2 point = photo;
      float depth = uDepth;
      vec3 push = vec3(0.0); // зсув у самій сцені: z веде просто на глядача
      ${vertex}
      point += uPan * depth * 0.01;
      vPoint = photo;
      vec3 place = toScene(mix(photo, point, uWake), depth) + push * uWake;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(place, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    varying vec2 vPoint;
    ${shared}
    ${sharedFragment}
    ${head}

    void main() {
      vec2 point = vPoint;
      vec4 color = vec4(0.0);
      ${fragment || 'color = paint(point);'}
      gl_FragColor = color;
    }
  `,
});

/**
 * Частинки: vertex ставить кожну в point на глибині depth, fragment задає color
 * у точці vShape — від -1 до 1 від центра частинки, y вгору.
 */
export const createMotes = (head, vertex, fragment) => ({
  vertexShader: /* glsl */ `
    attribute vec4 seed; // чотири випадкові числа частинки
    varying vec2 vShape;
    varying vec4 vSeed;
    varying float vAlpha;
    ${shared}
    ${sharedVertex}
    ${head}

    void main() {
      vec2 point = vec2(330.0, 295.0);
      vec2 size = vec2(5.0);
      float depth = 0.0;
      float angle = 0.0;
      vAlpha = 1.0;
      ${vertex}
      point += uPan * depth * 0.01;
      vShape = position.xy;
      vSeed = seed;
      vAlpha *= uWake;
      vec3 place = toScene(point, depth);
      place.xy += spin(-angle) * (position.xy * size);
      gl_Position = projectionMatrix * modelViewMatrix * vec4(place, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    varying vec2 vShape;
    varying vec4 vSeed;
    varying float vAlpha;
    ${shared}
    ${sharedFragment}
    ${head}

    void main() {
      vec4 color = vec4(0.0);
      ${fragment}
      gl_FragColor = color * vAlpha;
    }
  `,
});
