import { useGSAP } from '@gsap/react';
import { useLayoutEffect, useMemo } from 'react';
import { Color, Vector2, Vector4 } from 'three';
import { createFigure, createPose } from './live-robot-figure';
import { LOOP_TIME, useWorldFrame } from './live-stage';
import { CAMERA_Z, PHOTO } from './premium-stage';

/*
 * Танцмайданчик: тло картини, два прожектори, тіні під стопами й сам робот.
 * Рухи кожного робота — у його файлі live-world-dancing-robot-<номер>.jsx.
 */
const BACK_Z = -90; // тло далі за робота, тож під курсором зсувається інакше
const BACK_SCALE = (CAMERA_Z - BACK_Z) / CAMERA_Z;
const BACK_MARGIN = 60; // запас картини за рамкою

const vertexShader = /* glsl */ `
  varying vec2 vPoint; // пікселі картини, вісь y вниз

  void main() {
    vPoint = vec2(330.0 + position.x, 295.0 - position.y);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const fragmentShader = /* glsl */ `
  uniform sampler2D uMap;
  uniform float uWake;
  uniform vec2 uBeams; // кути променів, радіани
  uniform float uPower;
  uniform float uRing; // хвиля по підлозі: 0 — почалася, 1 — згасла
  uniform vec4 uFeet; // x і висота лівої та правої стопи
  uniform float uFloor;
  uniform vec3 uTintA;
  uniform vec3 uTintB;
  varying vec2 vPoint;

  // Промінь від лампи над сценою; angle — відхилення від прямовисного
  float beam(vec2 lamp, float angle) {
    vec2 offset = vPoint - lamp;
    vec2 way = vec2(sin(angle), cos(angle));
    float along = dot(offset, way);
    float across = abs(offset.x * way.y - offset.y * way.x);
    float width = 16.0 + along * 0.17;
    float body = smoothstep(width, width * 0.25, across);
    return body * smoothstep(760.0, 60.0, along) * step(0.0, along);
  }

  // Пляма, якою промінь лягає на підлогу
  float pool(vec2 lamp, float angle) {
    float x = lamp.x + tan(angle) * (uFloor - lamp.y);
    vec2 offset = (vPoint - vec2(x, uFloor)) / vec2(130.0, 26.0);
    return exp(-dot(offset, offset));
  }

  float shadow(vec2 foot) {
    float lift = clamp(foot.y / 90.0, 0.0, 1.0);
    vec2 size = vec2(48.0, 9.0) * (1.0 + lift * 0.6);
    vec2 offset = (vPoint - vec2(foot.x, uFloor - 2.0)) / size;
    return exp(-dot(offset, offset)) * (1.0 - lift * 0.75);
  }

  void main() {
    vec3 color = texture2D(uMap, vPoint / vec2(660.0, 590.0)).rgb;
    // У залі пригасили світло, щоб було видно прожектори
    color *= 1.0 - 0.2 * uWake;

    vec2 lampA = vec2(110.0, -90.0);
    vec2 lampB = vec2(550.0, -90.0);
    vec3 light = uTintA * (beam(lampA, uBeams.x) * 0.5 + pool(lampA, uBeams.x));
    light += uTintB * (beam(lampB, uBeams.y) * 0.5 + pool(lampB, uBeams.y));

    vec2 wave = (vPoint - vec2(330.0, uFloor)) / vec2(1.0, 0.2);
    float radius = 40.0 + uRing * 380.0;
    float ring = exp(-pow((length(wave) - radius) / 26.0, 2.0));
    light += mix(uTintA, uTintB, 0.5) * ring * (1.0 - uRing) * 1.3;

    light *= uPower * uWake;
    color = 1.0 - (1.0 - color) * (1.0 - clamp(light, 0.0, 1.0));
    color *= 1.0 - 0.75 * max(shadow(uFeet.xy), shadow(uFeet.zw));
    gl_FragColor = vec4(color, 1.0);
  }
`;

const listify = value => (Array.isArray(value) ? value : [value]);

/**
 * Розкладає рухи по циклу.
 * @returns {(path: string, values: number[], ease?: string | string[]) => void}
 * path — «armL.raise»; values ділять цикл на рівні частини, після
 * останнього числа рух повертається до першого, тож цикл не має шва; кілька
 * ease чергуються від частини до частини
 */
const createChoreographer = (timeline, pose) => (path, values, ease) => {
  const [part, property] = path.split('.');
  const target = pose[part];
  const step = LOOP_TIME / values.length;
  const eases = listify(ease ?? 'sine.inOut');

  [target[property]] = values;
  values.forEach((value, index) => {
    const next = values[(index + 1) % values.length];
    timeline.fromTo(
      target,
      { [property]: value },
      {
        [property]: next,
        duration: step,
        ease: eases[index % eases.length],
        immediateRender: false,
      },
      index * step
    );
  });
};

/** Пускає хвилю світла по підлозі; moment — частка циклу, від 0 до 1. */
const createPulse = (timeline, pose) => moment =>
  timeline.fromTo(
    pose.light,
    { ring: 0 },
    { ring: 1, duration: 0.9, ease: 'power2.out', immediateRender: false },
    moment * LOOP_TIME
  );

/**
 * @param {object} props
 * @param {object} props.rig будова робота з live-robot-rigs.js
 * @param {(move: Function, tools: object) => void} props.dance рухи; у tools —
 * pulse, timeline і pose
 * @param {string[]} props.tints кольори двох прожекторів
 * @param {boolean} [props.isMirrored] картина — віддзеркалення іншої; боки в
 * танці тоді теж дзеркальні
 * @param {number} [props.scale] розмір робота в танці
 */
export const Robot = ({
  textures,
  timeline,
  wake,
  rig,
  dance,
  tints,
  isMirrored = false,
  scale = 0.84,
}) => {
  const pose = useMemo(() => createPose(rig), [rig]);
  const colors = useMemo(() => tints.map(tint => new Color(tint)), [tints]);
  const figure = useMemo(
    () =>
      createFigure(rig, textures.parts, {
        scale,
        tint: colors[0].clone().lerp(colors[1], 0.5),
      }),
    [rig, textures, scale, colors]
  );
  const uniforms = useMemo(
    () => ({
      uMap: { value: textures.back },
      uWake: { value: 0 },
      uBeams: { value: new Vector2() },
      uPower: { value: 0 },
      uRing: { value: 1 },
      uFeet: { value: new Vector4() },
      uFloor: { value: 0 },
      uTintA: { value: colors[0] },
      uTintB: { value: colors[1] },
    }),
    [textures, colors]
  );

  useGSAP(
    () =>
      dance(createChoreographer(timeline, pose), {
        pulse: createPulse(timeline, pose),
        timeline,
        pose,
      }),
    [timeline, pose, dance]
  );
  useLayoutEffect(() => () => figure.dispose(), [figure]);

  useWorldFrame(() => {
    const { light } = pose;
    figure.apply(pose, wake.value);
    uniforms.uFloor.value = figure.getFeet(uniforms.uFeet.value);
    uniforms.uWake.value = wake.value;
    uniforms.uPower.value = light.power;
    uniforms.uRing.value = light.ring;
    uniforms.uBeams.value
      .set(light.left, light.right)
      .multiplyScalar(Math.PI / 180);
  });

  return (
    <group scale-x={isMirrored ? -1 : 1}>
      <mesh position-z={BACK_Z} scale={[BACK_SCALE, BACK_SCALE, 1]}>
        <planeGeometry
          args={[PHOTO.width + BACK_MARGIN * 2, PHOTO.height + BACK_MARGIN * 2]}
        />
        <shaderMaterial
          args={[{ uniforms, vertexShader, fragmentShader }]}
          side={2}
          depthTest={false}
          depthWrite={false}
        />
      </mesh>
      <primitive object={figure.root} />
    </group>
  );
};
