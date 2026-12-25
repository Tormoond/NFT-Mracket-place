import { useGSAP } from '@gsap/react';
import { extend } from '@react-three/fiber';
import { gsap } from 'gsap';
import {
  Children,
  cloneElement,
  createContext,
  useContext,
  useMemo,
} from 'react';
import {
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  PlaneGeometry,
  Vector2,
  Vector4,
} from 'three';
import * as shaders from './live-paint-shaders';
import { LOOP_TIME, useWorldFrame } from './live-stage';
import { createNoise, PHOTO } from './premium-stage';

/*
 * Конструктор живих карток live-world-*.jsx. Картина розрізана на шари, кожен
 * стоїть на своїй глибині. Рухами керує GSAP: він міняє числа в об'єкті rig, а
 * шейдери бачать кожне як uniform — nod стає uNod.
 *
 * Цикл повторюється без шва: кожне число в rig під кінець вертається до
 * початкового, а шейдери беруть час лише з uLoop.
 */
extend({ InstancedBufferGeometry });

const FULL = [0, 0, PHOTO.width, PHOTO.height];
const SCORE_TIME = 7; // секунд: на стільки розписано рухи в play
const MARGIN = 46; // запас за рамкою: камера відходить убік, і видно край шару
const PaintContext = createContext(null);
let noise;

const toUniform = key => `u${key[0].toUpperCase()}${key.slice(1)}`;

/**
 * Одна картка. Діти — її шари, знизу догори.
 * @param {object} props.rig початкові числа, якими керує GSAP
 * @param {(timeline, rig) => void} props.play додає рухи, SCORE_TIME секунд
 * @param {number[]} props.sway як сильно гойдається камера, x та y
 */
export const Painting = ({
  timeline,
  wake,
  rig: start = {},
  play,
  sway = [5, 3],
  children,
}) => {
  const { rig, keys, uniforms, head } = useMemo(() => {
    noise = noise ?? createNoise();
    const keys = Object.keys(start);
    return {
      rig: { ...start },
      keys, // окремо, бо GSAP дописує в rig своє поле
      head: keys.map(key => `uniform float ${toUniform(key)};`).join('\n'),
      uniforms: {
        uNoise: { value: noise },
        uLoop: { value: 0 },
        uWake: { value: 0 },
        uPan: { value: new Vector2() },
        ...Object.fromEntries(
          keys.map(key => [toUniform(key), { value: start[key] }])
        ),
      },
    };
  }, []);

  // Хоч який завдовжки цикл, рухи розтягуються рівно на нього
  useGSAP(() => {
    if (!play) return;
    const score = gsap.timeline();
    play(score, rig);
    score.set({}, {}, SCORE_TIME).timeScale(SCORE_TIME / LOOP_TIME);
    timeline.add(score, 0);
  }, []);

  useWorldFrame((delta, time) => {
    const angle = (time / LOOP_TIME) * Math.PI * 2;
    uniforms.uLoop.value = time / LOOP_TIME;
    uniforms.uWake.value = wake.value;
    uniforms.uPan.value.set(
      Math.sin(angle) * sway[0],
      Math.sin(angle * 2) * sway[1]
    );
    keys.forEach(key => {
      uniforms[toUniform(key)].value = rig[key];
    });
  });

  return (
    <PaintContext.Provider value={{ uniforms, head }}>
      {Children.map(children, (child, order) => cloneElement(child, { order }))}
    </PaintContext.Provider>
  );
};

/** Матеріал, що бачить uniform-и картки й ще кілька власних. */
const usePaint = (own, createShaders) => {
  const { uniforms, head } = useContext(PaintContext);
  return useMemo(
    () => [
      {
        ...createShaders(head),
        uniforms: { ...uniforms, ...own },
        premultipliedAlpha: true,
        depthTest: false,
        depthWrite: false,
      },
    ],
    []
  );
};

/** Де шар сягає рамки картини або виходить за неї, він тягнеться ще далі. */
const getBounds = area =>
  area.map((edge, side) => {
    const way = side < 2 ? -1 : 1; // спершу ліва й верхня межі, потім інші
    const isAtFrame = (edge - FULL[side]) * way > -1; // з точністю до пікселя
    return isAtFrame ? edge + way * MARGIN : edge;
  });

/**
 * Шар картини.
 * @param {Texture} props.map
 * @param {number[]} props.area де він лежить на картині: x0, y0, x1, y1
 * @param {number} props.z глибина: що далі від глядача, то менше
 * @param {number} props.columns сітка, яку гне vertex
 * @param {boolean} props.isSolid без прозорості, для тла
 * @param {Object<string, Texture>} props.extra ще текстури: light стає uLight
 * @param {string} props.vertex GLSL, що зсуває point
 * @param {string} props.fragment GLSL, що задає color у точці point
 */
export const Layer = ({
  map,
  area = FULL,
  z = 0,
  columns = 1,
  rows = 1,
  isSolid = false,
  extra = {},
  order,
  vertex,
  fragment,
}) => {
  const names = Object.keys(extra);
  const samplers = names
    .map(name => `uniform sampler2D ${toUniform(name)};`)
    .join('\n');
  const material = usePaint(
    {
      ...Object.fromEntries(
        names.map(name => [toUniform(name), { value: extra[name] }])
      ),
      uMap: { value: map },
      uArea: { value: new Vector4(...area) },
      uBounds: { value: new Vector4(...getBounds(area)) },
      uDepth: { value: z },
    },
    head => shaders.createLayer(`${head}\n${samplers}`, vertex, fragment)
  );

  return (
    <mesh renderOrder={order} frustumCulled={false}>
      <planeGeometry args={[1, 1, columns, rows]} />
      <shaderMaterial args={material} transparent={!isSolid} />
    </mesh>
  );
};

/**
 * Частинки: однакові квадратики, кожен зі своїми випадковими числами seed.
 * @param {number} props.count
 * @param {Texture} props.map картина, якщо частинки беруть із неї колір
 * @param {string} props.vertex GLSL: point, depth, size, angle, vAlpha
 * @param {string} props.fragment GLSL: color у точці vShape
 */
export const Motes = ({
  count,
  map = null,
  area = FULL,
  order,
  vertex,
  fragment,
}) => {
  const [shape, seeds] = useMemo(() => {
    // Числа щоразу ті самі: частинки перед фігурою й за нею можуть бути одними
    // й тими самими, досить дати їм однаковий count
    const numbers = Float32Array.from({ length: count * 4 }, (_, index) => {
      const wide = Math.sin((index + 1) * 127.1 + count * 311.7) * 43758.5453;
      return wide - Math.floor(wide);
    });
    // Перше число розподілене рівномірно, щоб частинки не збивалися докупи
    for (let i = 0; i < count; i += 1) numbers[i * 4] = (i + 0.5) / count;
    return [new PlaneGeometry(2, 2), new InstancedBufferAttribute(numbers, 4)];
  }, []);
  const material = usePaint(
    { uMap: { value: map }, uArea: { value: new Vector4(...area) } },
    head => shaders.createMotes(head, vertex, fragment)
  );

  return (
    <mesh renderOrder={order} frustumCulled={false}>
      <instancedBufferGeometry
        index={shape.index}
        attributes-position={shape.attributes.position}
        attributes-seed={seeds}
        instanceCount={count}
      />
      <shaderMaterial args={material} transparent />
    </mesh>
  );
};
