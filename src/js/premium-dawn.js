/*
 * Спільне для картин зі сторінок реєстрації та гаманця: небо з червоною
 * зорею, край планети й порошинки, що з неї здіймаються.
 */
const toVec2 = ([x, y]) => `vec2(${x.toFixed(1)}, ${y.toFixed(1)})`;

/**
 * Небо: зоря дихає, зірки блимають, серпанок над обрієм тече.
 * @param {object} options
 * @param {number[]} options.star де на картині зоря
 * @param {number} options.horizon найвища точка обрію
 */
export const createSky = ({ star, horizon }) => ({
  head: /* glsl */ `
    float stars(vec2 point) {
      vec2 cell = floor(point / 28.0);
      vec2 place = vec2(hash(cell), hash(cell + 17.3));
      float size = hash(cell + 41.7);
      float blink = 0.5 + 0.5 * sin(uTime * (0.8 + 2.4 * place.x) + place.y * 60.0);
      float gap = length(point - (cell + 0.2 + 0.6 * place) * 28.0);
      return step(0.4, size) * size * mix(0.15, 1.0, blink) * smoothstep(1.5, 0.3, gap);
    }

    // Раз на кілька секунд небом пролітає метеор
    float meteor(vec2 point) {
      float turn = floor(uTime / 4.6);
      float time = fract(uTime / 4.6) * 4.6;
      vec2 from = vec2(mix(40.0, 560.0, hash(vec2(turn, 3.0))), mix(40.0, 190.0, hash(vec2(turn, 7.0))));
      vec2 way = normalize(vec2(hash(vec2(turn, 5.0)) < 0.5 ? -1.0 : 1.0, 0.46));
      vec2 gap = point - from - way * time * 430.0;
      float along = -dot(gap, way);
      float across = abs(dot(gap, vec2(-way.y, way.x)));
      float tail = smoothstep(105.0, 0.0, along) * smoothstep(-2.0, 1.0, along);
      return tail * tail * smoothstep(1.5, 0.2, across) * smoothstep(0.8, 0.5, time);
    }
  `,
  body: /* glsl */ `
    color = layer(point);

    // Червона зоря дихає, а її промені поволі обертаються
    vec2 gap = point - ${toVec2(star)};
    float far = length(gap);
    float turn = atan(gap.y, gap.x) / PI;
    float ray = textureLod(uNoise, vec2(turn * 2.0 + uTime * 0.008, 0.3 + uTime * 0.013), 0.0).r;
    ray += textureLod(uNoise, vec2(turn * 5.0 - uTime * 0.012, 0.7), 0.0).g * 0.6;
    float light = smoothstep(0.7, 1.4, ray) * exp(-far / 190.0) * smoothstep(12.0, 80.0, far) * 0.55;
    light += glow(gap, 64.0) * (0.2 + 0.1 * sin(uTime * 1.7) + 0.05 * sin(uTime * 4.3));
    light += exp(-abs(gap.y) * 0.5 - abs(gap.x) / 90.0) * (0.3 + 0.12 * sin(uTime * 2.3));
    color.rgb += vec3(1.0, 0.44, 0.14) * light * uWake;

    float height = ${horizon.toFixed(1)} - point.y;
    float high = smoothstep(76.0, 256.0, height) * uWake;
    color.rgb += vec3(0.78, 0.88, 1.0) * stars(point) * high * 0.8;
    color.rgb += vec3(1.0, 0.86, 0.7) * meteor(point) * high;

    float haze = billow(point / vec2(560.0, 170.0), uTime * 0.016) - 0.5;
    color.rgb *= 1.0 + haze * smoothstep(126.0, 16.0, height) * 0.62 * uWake;
    color.rgb += grain();
    color.a = 1.0;
  `,
});

/**
 * Планета: її край жевріє, унизу лежить світло двигунів (uThrust), а містами
 * біжить хвиля вогнів (uWave від 0 до 1).
 * @param {object} options
 * @param {number} options.horizon найвища точка обрію
 * @param {number} options.bend наскільки обрій вигнутий
 * @param {number[]} options.jet куди світять двигуни
 * @param {number[]} options.source звідки розходиться хвиля
 */
export const createGround = ({ horizon, bend, jet, source }) => ({
  head: /* glsl */ `
    uniform float uThrust;
    uniform float uWave;
  `,
  body: /* glsl */ `
    point = extend(point, ${bend.toFixed(6)});
    color = layer(point);
    float land = point.y - ${horizon.toFixed(1)} - ${bend.toFixed(
    6
  )} * pow(point.x - 330.0, 2.0);
    color.rgb *= mix(1.0, twinkle(point, color), smoothstep(8.0, 20.0, land));

    float ember = 0.12 + 0.08 * sin(uTime * 0.9 + point.x * 0.012);
    color.rgb += vec3(1.0, 0.42, 0.14) * exp(-land * land / 46.0) * ember * color.a * uWake;
    float rough = 0.5 + billow(point / vec2(160.0, 54.0), 0.0);
    vec2 spot = (point - ${toVec2(jet)}) * vec2(1.0, 3.3);
    color.rgb += vec3(1.0, 0.46, 0.18) * glow(spot, 96.0) * uThrust * rough * color.a * 0.4;

    float gap = length((point - ${toVec2(
      source
    )}) * vec2(1.0, 3.3)) - uWave * 640.0;
    float ring = exp(-gap * gap / 1500.0) * (1.0 - uWave) * smoothstep(0.0, 0.3, uWave);
    color.rgb += (color.rgb * 2.4 + vec3(0.2, 0.09, 0.03)) * ring * rough * color.a;
  `,
});

/** Вогник, що тліє весь час, а на uLit спалахує; turn — у якій черзі. */
export const lamp = /* glsl */ `
  float lamp(vec2 offset, float size, float turn) {
    float idle = 0.2 + 0.16 * sin(uTime * 1.3 + turn * 9.0);
    return glow(offset, size) * (idle + 1.5 * smoothstep(turn, turn + 0.3, uLit * 1.3));
  }
`;

/** Плямка світла; її колір — vTone. */
export const moteFragment = {
  head: 'varying vec3 vTone;',
  body: /* glsl */ `
    float gap = length(vShape);
    float body = smoothstep(0.36, 0.1, gap) + 0.4 * exp(-gap * gap * 7.0) * smoothstep(1.0, 0.6, gap);
    color.rgb = vTone * body;
  `,
};

/** Золоті порошинки по всій картині; найближчі розмиті. uDrift — їхній шлях. */
export const dust = {
  count: 105,
  vertex: {
    head: /* glsl */ `
      uniform float uDrift;
      varying vec3 vTone;
    `,
    body: /* glsl */ `
      float life = fract(uDrift * mix(0.018, 0.045, seed.z) + seed.w);
      float depth = mix(-260.0, 260.0, seed.y);
      vec2 place = vec2(seed.x * 780.0 - 60.0, mix(560.0, 40.0, life));
      vec2 air = textureLod(uNoise, place / 520.0 + vec2(uTime * 0.01, 0.0), 0.0).rg - 0.5;
      place += air * vec2(130.0, 46.0);
      float blur = smoothstep(120.0, 230.0, depth);
      float size = mix(0.7, 1.9, seed.w * seed.w) * mix(1.0, 5.0, blur);
      vAlpha = smoothstep(0.0, 0.12, life) * smoothstep(1.0, 0.5, life) * mix(0.75, 0.16, blur) * uWake;
      vAlpha *= 0.45 + 0.55 * sin(uTime * mix(1.0, 3.0, seed.z) + seed.w * 60.0);
      vTone = mix(vec3(1.0, 0.56, 0.24), vec3(1.0, 0.84, 0.6), seed.z);
      sprite(toScene(place, depth), vec2(size * 3.6 * uPixel * (825.0 - depth) / 825.0), 0.0);
    `,
  },
  fragment: moteFragment,
};
