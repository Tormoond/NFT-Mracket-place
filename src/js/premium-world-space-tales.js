import { gsap } from 'gsap';
import { MathUtils, Vector3 } from 'three';
import { toScene } from './premium-stage';

/*
 * Ожилий комікс. Усе намальоване рухається «по кадрах», 12 разів на секунду,
 * тіні лягають друкарськими крапками, а планети водять хоровод довкола місяця.
 */
export const images = {
  sky: new URL('../img/premium/space-tales-sky.webp', import.meta.url).href,
  moon: new URL('../img/premium/space-tales-moon.webp', import.meta.url).href,
  ring: new URL('../img/premium/space-tales-ring.webp', import.meta.url).href,
  ember: new URL('../img/premium/space-tales-ember.webp', import.meta.url).href,
  blue: new URL('../img/premium/space-tales-blue.webp', import.meta.url).href,
  teal: new URL('../img/premium/space-tales-teal.webp', import.meta.url).href,
  cord: new URL('../img/premium/space-tales-cord.webp', import.meta.url).href,
  land: new URL('../img/premium/space-tales-land.webp', import.meta.url).href,
  hill: new URL('../img/premium/space-tales-hill.webp', import.meta.url).href,
  rocket: new URL('../img/premium/space-tales-rocket.webp', import.meta.url)
    .href,
};

export const detail = 2; // пікселів картинки на один піксель картини

const FRAMES = 12; // малюнків на секунду
const MOON_Z = -380;
const MOON = toScene(333, 66.5, MOON_Z);
const ORBIT_LEAN = 0.45; // наскільки згори видно коло орбіт

/** Планети хороводу; глибина така, щоб на старті орбіта йшла через картину. */
const PLANETS = [
  { name: 'ring', area: [128, 128, 169, 169], z: -271, pace: 1.7 },
  { name: 'ember', area: [613, 167, 658, 239], z: -110, pace: 1.2 },
  { name: 'blue', area: [475, 213, 562, 300], z: 10, pace: 1 },
];

const comic = /* glsl */ `
  uniform float uFrame12; // номер малюнка: міняється 12 разів на секунду

  // Лінія «дихає», ніби кожен кадр перемальовано від руки
  vec2 redraw(vec2 point) {
    vec2 place = point / 85.0 + uFrame12 * vec2(0.37, 0.61) * 0.5;
    return (textureLod(uNoise, place, 0.0).rg - 0.5) * 2.4 * uWake;
  }

  // Друкарський растр: сила тіні — це розмір крапки
  float halftone(vec2 point, float shade) {
    vec2 cell = fract(spin(0.6) * point / 6.5) - 0.5;
    return smoothstep(0.1, -0.1, length(cell) - shade * 0.72);
  }
`;

const plainFragment = {
  head: comic,
  body: 'color = layer(point + redraw(point));',
};

const skyFragment = {
  head: /* glsl */ `
    ${comic}
    uniform float uRush;

    // Чотирикутна зірка, що спалахує на кілька кадрів
    float sparkle(vec2 point) {
      vec2 cell = floor(point / 74.0);
      vec2 middle = (cell + 0.25 + 0.5 * vec2(hash(cell), hash(cell + 7.7))) * 74.0;
      float beat = floor(uFrame12 / 3.0) * 0.25 + hash(cell + 3.1) * 9.0;
      float size = 11.0 * max(sin(beat) - 0.35, 0.0) * step(0.45, hash(cell + 5.3));
      vec2 gap = abs(point - middle);
      return step(sqrt(gap.x) + sqrt(gap.y), sqrt(size)) * step(0.5, size);
    }
  `,
  body: /* glsl */ `
    color = layer(point);
    float night = smoothstep(318.0, 280.0, point.y);
    color.rgb = mix(color.rgb, vec3(0.97, 0.9, 0.68), sparkle(point) * night * uWake);
    // Лінії швидкості сходяться до місяця, коли хоровод мчить
    vec2 offset = point - vec2(333.0, 180.0);
    float lane = (atan(offset.y, offset.x) / 6.28318 + 0.5) * 72.0;
    vec2 key = vec2(floor(lane), floor(uFrame12 / 2.0));
    float start = mix(190.0, 380.0, hash(key));
    float wide = clamp((length(offset) - start) / 260.0, 0.0, 1.0) * 0.8 * uRush;
    float edge = abs(fract(lane) - 0.5) * 2.0;
    float line = smoothstep(wide, wide - fwidth(edge) * 1.5, edge) * step(0.35, hash(key + 9.0));
    color.rgb = mix(color.rgb, vec3(0.93, 0.89, 0.7), line * night * step(0.01, wide));
    color.a = 1.0;
  `,
};

const moonFragment = {
  head: /* glsl */ `
    ${comic}
    // Верх ореола зрізав край картини, тож беремо його знизу, віддзеркаленим
    vec2 whole(vec2 point) {
      return point.y < 0.0 ? vec2(point.x, 133.0 - point.y) : point;
    }
  `,
  body: /* glsl */ `
    vec2 offset = point - vec2(333.0, 66.5);
    float radius = length(offset);
    // Диск місяця повільно обертається, ореол пульсує кільцями
    float disc = smoothstep(68.0, 65.5, radius);
    float turn = uFrame12 * 0.008;
    vec4 still = layer(whole(point + redraw(point)));
    vec4 moved = layer(whole(vec2(333.0, 66.5) + spin(turn) * offset));
    color = mix(still, moved, disc * step(radius, 66.0) * uWake);
    float halo = step(68.5, radius) * step(radius, 86.0);
    float beat = step(0.5, fract(radius / 18.0 - uFrame12 * 0.05));
    color.rgb *= 1.0 + halo * beat * 0.45 * uWake;
    float shade = smoothstep(12.0, 70.0, offset.x * 0.7 + offset.y * 0.7);
    color.rgb *= 1.0 - 0.32 * halftone(point, shade * 0.8) * disc * uWake;
  `,
};

const landFragment = {
  head: /* glsl */ `
    ${comic}
    uniform float uTurn;
    float edge(float x) { return 361.0 + 0.0002 * pow(x - 325.0, 2.0); }
  `,
  body: /* glsl */ `
    // Планета під нами обертається: малюнок їде вздовж дуги, обрій стоїть
    vec4 shape = layer(extend(point, 0.0002));
    vec2 place = vec2(point.x + uTurn, point.y + edge(point.x + uTurn) - edge(point.x));
    place = extend(place, 0.0002) + redraw(point);
    place.y = max(place.y, edge(point.x) + 4.0);
    color = mix(shape, layer(place), smoothstep(4.0, 14.0, point.y - edge(point.x)));
    color = vec4(color.rgb / max(color.a, 0.001), 1.0) * shape.a;

    float cloud = billow(vec2(point.x / 460.0 - uFrame12 * 0.0016, point.y / 240.0), 0.0);
    float shade = smoothstep(0.42, 0.85, cloud) * smoothstep(0.0, 40.0, point.y - edge(point.x));
    color.rgb *= 1.0 - 0.4 * halftone(point, shade) * uWake;
  `,
};

const planetFragment = {
  head: /* glsl */ `
    ${comic}
    uniform float uOut;
  `,
  body: /* glsl */ `
    color = layer(point + redraw(point) * 0.6);
    mask = mix(mask, openMask(), uOut);
  `,
};

/** Мотузка: верхній кінець їздить за планетою, нижній прив'язаний до пагорба. */
const cordVertex = {
  head: 'uniform vec3 uPull;',
  body: /* glsl */ `
    float held = smoothstep(545.0, 296.0, photo.y);
    point += uPull * held;
    point.x += sin(held * PI) * uPull.y * 0.35;
  `,
};

/** Клуби з мальованим контуром: ростуть, а тоді рвуться зсередини. */
const puffVertex = {
  head: /* glsl */ `
    uniform float uJump; // секунд від стрибка
    uniform float uLand; // секунд від приземлення
    varying float vHole;
  `,
  body: /* glsl */ `
    float age = seed.y < 0.5 ? uJump : uLand;
    float life = clamp(age / mix(0.7, 1.4, seed.w), 0.0, 1.0);
    float run = 1.0 - pow(1.0 - life, 3.0);
    float angle = seed.x * 6.28318;
    vec3 center = toScene(vec2(328.0, 566.0), 40.0);
    center += vec3(cos(angle) * 260.0, 26.0 + 44.0 * seed.z, sin(angle) * 200.0) * run;
    vHole = smoothstep(0.42, 1.0, life);
    sprite(center, vec2(mix(9.0, 44.0, run) * mix(0.6, 1.2, seed.w)), seed.z * 6.28);
    vAlpha = step(0.001, age) * step(life, 0.88);
  `,
};

const puffFragment = {
  head: 'varying float vHole;',
  body: /* glsl */ `
    float radius = length(vShape) + 0.07 * sin(atan(vShape.y, vShape.x) * 5.0 + vSeed.w * 20.0);
    float soft = fwidth(radius);
    float body = smoothstep(0.93, 0.93 - soft, radius);
    float hole = length(vShape - vec2(0.26, -0.2)) + 0.05 * sin(atan(vShape.y, vShape.x) * 6.0);
    float torn = vHole * 1.35;
    body *= vHole > 0.0 ? smoothstep(torn - soft, torn + soft, hole) : 1.0;
    float ink = max(smoothstep(0.8 - soft, 0.8, radius), vHole > 0.0 ? smoothstep(torn + 0.13, torn + 0.13 - soft, hole) : 0.0);
    float shade = step(0.62, length(vShape - vec2(-0.3, 0.32)));
    vec3 tone = mix(vec3(0.98, 0.92, 0.72), vec3(0.93, 0.68, 0.34), shade);
    color = vec4(mix(tone, vec3(0.05, 0.05, 0.08), ink), 1.0) * body;
  `,
};

/** Вибух-зірка за ракетою, як у коміксах під «БУМ!». */
const burstFragment = {
  head: /* glsl */ `
    ${comic}
    uniform float uBurst;
    uniform vec2 uBurstAt;
  `,
  body: /* glsl */ `
    vec2 offset = (point - uBurstAt) / 128.0;
    float angle = atan(offset.y, offset.x) / 6.28318;
    float frame = floor(uFrame12 / 2.0);
    float spike = abs(fract(angle * 13.0 + frame * 0.31) * 2.0 - 1.0);
    float tall = 0.55 + 0.45 * hash(vec2(floor(angle * 13.0 + frame * 0.31), frame));
    float reach = uBurst * mix(0.5, 1.0, spike * tall);
    float radius = length(offset);
    float soft = fwidth(radius);
    float body = smoothstep(reach, reach - soft, radius);
    vec3 tone = radius < reach * 0.55 ? vec3(1.0, 0.95, 0.76) : vec3(0.95, 0.62, 0.22);
    tone = mix(tone, vec3(0.86, 0.36, 0.16), halftone(point, smoothstep(reach * 0.5, reach, radius) * 0.9) * step(reach * 0.55, radius));
    tone = mix(tone, vec3(0.05, 0.05, 0.08), smoothstep(reach - soft * 3.0, reach - soft * 2.0, radius));
    color = vec4(tone, 1.0) * body * step(0.05, uBurst);
    mask = openMask();
  `,
};

/** Вогонь із трьох язиків двома фарбами. */
const flameFragment = {
  head: /* glsl */ `
    ${comic}
    uniform float uThrust;
  `,
  body: /* glsl */ `
    vec2 offset = point - vec2(327.0, 566.0);
    float size = 74.0 * uThrust * (0.8 + 0.2 * hash(vec2(uFrame12, 1.0)));
    float along = offset.y / max(size, 0.01);
    float wave = sin(offset.x * 0.5 + uFrame12 * 1.7) * 0.18 + abs(offset.x) * 0.03;
    // Відстань до краю язика: контур, вогонь, жовта серцевина
    float body = min(1.0 - wave - along, 1.0 - along * 0.75 - abs(offset.x) / 21.0);
    float soft = fwidth(offset.x) / 21.0;
    float inner = smoothstep(0.42, 0.42 + soft * 2.0, body);
    float ink = smoothstep(0.13 + soft, 0.13 - soft, body);
    vec3 tone = mix(vec3(0.93, 0.5, 0.18), vec3(1.0, 0.93, 0.66), inner);
    tone = mix(tone, vec3(0.05, 0.05, 0.08), ink);
    color = vec4(tone, 1.0) * smoothstep(0.0, soft * 2.0, body) * step(0.0, along) * step(0.05, uThrust);
    mask = openMask();
  `,
};

export const createWorld = stage => {
  const { addLayer, addParticles, move, uniforms } = stage;
  const own = {
    uFrame12: { value: 0 },
    uRush: { value: 0 },
    uTurn: { value: 0 },
    uPull: { value: new Vector3() },
    uJump: { value: 99 },
    uLand: { value: 99 },
    uBurst: { value: 0 },
    uBurstAt: { value: { x: 328, y: 520 } },
    uThrust: { value: 0 },
  };
  const state = {
    orbit: 0,
    height: 0,
    squash: 0,
    spin: 0,
    thrust: 0,
    burst: 0,
    rush: 0,
  };
  let drift = 0;
  let wait = 0;

  addLayer({
    image: 'sky',
    area: [0, 0, 660, 590],
    bounds: [-150, -120, 810, 710],
    z: -470,
    uniforms: own,
    fragment: skyFragment,
  });
  const moon = addLayer({
    image: 'moon',
    area: [242, 0, 424, 157],
    bounds: [242, -24, 424, 157],
    z: MOON_Z,
    uniforms: own,
    fragment: moonFragment,
  });

  const planets = PLANETS.map(({ name, area, z, pace }) => {
    const out = { value: 0 };
    const mesh = addLayer({
      image: name,
      area,
      z,
      uniforms: { ...own, uOut: out },
      fragment: planetFragment,
    });
    // Радіус і початковий кут кола, що проходить через місце на картині
    const { origin } = mesh.userData;
    const x = origin.x - MOON.x;
    const depth = (MOON.y - origin.y) / ORBIT_LEAN;
    return {
      mesh,
      out,
      pace,
      radius: Math.hypot(x, depth),
      angle: Math.atan2(depth, x),
      shift: origin.z - (MOON_Z + depth),
    };
  });

  addLayer({
    image: 'land',
    area: [0, 357, 660, 583],
    bounds: [-150, 357, 810, 660],
    z: y => MathUtils.lerp(-230, -60, MathUtils.smoothstep(y, 360, 600)),
    uniforms: own,
    fragment: landFragment,
  });
  const teal = addLayer({
    image: 'teal',
    area: [47, 211, 155, 311],
    z: -110,
    uniforms: own,
    fragment: plainFragment,
  });
  addLayer({
    image: 'cord',
    area: [98, 292, 219, 551],
    z: y => MathUtils.lerp(-110, 15, MathUtils.smoothstep(y, 296, 548)),
    columns: 1,
    rows: 24,
    uniforms: own,
    vertex: cordVertex,
  });
  addLayer({
    image: 'hill',
    area: [33, 533, 640, 590],
    bounds: [33, 533, 640, 590],
    z: 15,
    uniforms: own,
  });
  addLayer({
    area: [-60, 480, 720, 700],
    z: 15,
    uniforms: own,
    fragment: {
      body: /* glsl */ `
        // Пагорб далі за нижнім краєм картини
        float land = point.y - 538.0 - 0.00054 * pow(point.x - 333.0, 2.0);
        color = vec4(0.008, 0.008, 0.016, 1.0) * smoothstep(26.0, 34.0, land) * step(588.0, point.y);
      `,
    },
  });
  addLayer({
    area: [150, 330, 510, 720],
    z: 30,
    uniforms: own,
    fragment: burstFragment,
  });
  const rocket = addLayer({
    image: 'rocket',
    area: [281, 428, 377, 584],
    z: 40,
    center: [328, 572],
    uniforms: own,
    fragment: {
      head: comic,
      body: 'color = layer(point + redraw(point) * 0.7); mask = openMask();',
    },
  });
  addLayer({
    area: [296, 560, 358, 660],
    z: 40,
    center: [328, 572],
    parent: rocket,
    uniforms: own,
    fragment: flameFragment,
  });
  addParticles({
    count: 34,
    uniforms: own,
    vertex: puffVertex,
    fragment: puffFragment,
  });

  return {
    approach: { x: -80, y: 28 },

    update(delta, wake) {
      drift += delta * wake;
      wait += delta;
      // Комікс перемальовують 12 разів на секунду, камера їде плавно
      if (wait > 1 / FRAMES) {
        wait %= 1 / FRAMES;
        own.uFrame12.value += wake > 0 ? 1 : 0;
        own.uThrust.value = state.thrust;
        own.uBurst.value = state.burst;
        own.uTurn.value = drift * 5 + state.orbit * 70;

        const time = uniforms.uTime.value;
        const x = Math.sin(time * 0.8) * 9 * wake;
        const y = Math.sin(time * 1.1) * 7 * wake;
        move(teal, x, y);
        own.uPull.value.copy(teal.position).sub(teal.userData.origin);
        moon.position.y =
          moon.userData.origin.y + Math.sin(time * 0.6) * 4 * wake;

        planets.forEach(({ mesh, out, pace, radius, angle, shift }) => {
          const turn = angle - (drift * 0.035 * pace + state.orbit);
          const depth = Math.sin(turn) * radius;
          mesh.position.set(
            MOON.x + Math.cos(turn) * radius,
            MOON.y - depth * ORBIT_LEAN,
            MOON_Z + depth + shift
          );
          out.value = MathUtils.smoothstep(mesh.position.z, -60, 0);
          mesh.renderOrder = moon.renderOrder + (depth < 0 ? -0.5 : 0.5);
        });

        move(rocket, 0, -state.height);
        rocket.scale.set(
          1 + state.squash * 0.22,
          (1 - state.squash * 0.26) * (1 + Math.sin(time * 2.4) * 0.008 * wake),
          1
        );
        rocket.rotation.z = -state.spin * Math.PI * 2;
        own.uRush.value = state.rush;
      }
    },

    /** Мультяшний стрибок: присів, вистрелив угору, сальто, гуп! */
    act: () =>
      gsap
        .timeline()
        .to(state, { squash: 1, duration: 0.45, ease: 'power2.out' }, 0)
        .to(state, { squash: -0.8, duration: 0.18, ease: 'power3.in' }, 0.55)
        .fromTo(
          own.uJump,
          { value: 0 },
          { value: 1.6, duration: 1.6, ease: 'none' },
          0.62
        )
        .fromTo(
          state,
          { burst: 0.4 },
          { burst: 1, duration: 0.3, ease: 'power3.out' },
          0.6
        )
        .set(state, { burst: 0 }, 1.02)
        .to(state, { thrust: 1, duration: 0.1 }, 0.62)
        .to(state, { height: 300, duration: 0.95, ease: 'power2.out' }, 0.66)
        .to(state, { squash: 0, duration: 0.4 }, 1)
        .fromTo(state, { rush: 0 }, { rush: 1, duration: 0.4 }, 0.7)
        .to(
          state,
          { orbit: `+=${Math.PI * 2}`, duration: 3.6, ease: 'power2.inOut' },
          0.7
        )
        .fromTo(
          state,
          { spin: 0 },
          { spin: 1, duration: 0.9, ease: 'power1.inOut' },
          1.5
        )
        .to(state, { thrust: 0.35, duration: 0.3 }, 1.6)
        .to(state, { height: 0, duration: 0.85, ease: 'power2.in' }, 2.35)
        .to(state, { rush: 0, duration: 0.9 }, 2.6)
        .set(state, { thrust: 0 }, 3.18)
        .fromTo(
          own.uLand,
          { value: 0 },
          { value: 1.6, duration: 1.6, ease: 'none', immediateRender: false },
          3.2
        )
        .to(state, { squash: 1, duration: 0.1 }, 3.2)
        .to(
          state,
          { squash: 0, duration: 1.1, ease: 'elastic.out(1.2, 0.35)' },
          3.32
        ),
  };
};
