import { gsap } from 'gsap';
import {
  BufferAttribute,
  Color,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  LinearFilter,
  LinearSRGBColorSpace,
  MathUtils,
  Mesh,
  MirroredRepeatWrapping,
  PerspectiveCamera,
  PlaneGeometry,
  RepeatWrapping,
  Scene,
  ShaderMaterial,
  TextureLoader,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three';
import * as shaders from './hero-scene-shaders';
import { isMotionOn, watchMotion } from './motion';

/*
 * Картина «Space Walking», розібрана на шари. Кожен шар стоїть на своїй
 * глибині й збільшений так, щоб без руху сцена точно збігалася з фото.
 */
const PHOTO = { width: 496, height: 391 };
const CAMERA_Z = 620;
const DEPTH = {
  sky: -420,
  blooms: -300,
  moon: -190,
  horizon: -50,
  astronaut: 40,
};
const MOON_CENTER = [257.2, 149.8];
const ASTRONAUT_CENTER = [250, 262];

const LOOP_TIME = 7; // секунд: стільки триває цикл кожної картки
const MAX_PIXEL_RATIO = 2;
const PETALS = window.matchMedia('(min-width: 768px)').matches ? 90 : 48;
const PETAL_COLORS = ['#f7e3b0', '#f0b455', '#ff8a4a', '#d8473c', '#e67f92'];

const IMAGES = {
  sky: new URL('../img/hero/hero-layer-sky.webp', import.meta.url).href,
  blooms: new URL('../img/hero/hero-layer-blooms.webp', import.meta.url).href,
  moon: new URL('../img/hero/hero-layer-moon.webp', import.meta.url).href,
  clouds: new URL('../img/hero/hero-layer-moon-clouds.webp', import.meta.url)
    .href,
  horizon: new URL('../img/hero/hero-layer-horizon.webp', import.meta.url).href,
  astronaut: new URL('../img/hero/hero-layer-astronaut.webp', import.meta.url)
    .href,
};

const loadTextures = async () => {
  const loader = new TextureLoader();
  const textures = await Promise.all(
    Object.entries(IMAGES).map(async ([name, url]) => {
      const texture = await loader.loadAsync(url);
      texture.flipY = false;
      texture.premultiplyAlpha = true;
      // Космонавту потрібні зменшені копії: з них шейдер бере товщу тіла
      if (name !== 'astronaut') {
        texture.generateMipmaps = false;
        texture.minFilter = LinearFilter;
      }
      return [name, texture];
    })
  );

  const result = Object.fromEntries(textures);
  result.blooms.wrapS = RepeatWrapping;
  result.clouds.wrapS = RepeatWrapping;
  result.horizon.wrapS = MirroredRepeatWrapping;
  result.horizon.wrapT = MirroredRepeatWrapping;
  return result;
};

/** Точка картини → точка сцени на глибині z, що в кадрі лежить там само. */
const toScene = ([x, y], z) => {
  const scale = (CAMERA_Z - z) / CAMERA_Z;
  return new Vector3(
    (x - PHOTO.width / 2) * scale,
    (PHOTO.height / 2 - y) * scale,
    z
  );
};

/** Шматок картини як площина; center — точка, довкола якої вона обертається. */
const createPlane = ({ area, z, center, columns = 1, rows = 1 }) => {
  const [left, top, right, bottom] = area;
  const geometry = new PlaneGeometry(1, 1, columns, rows);
  const { position, uv } = geometry.attributes;
  const photo = new Float32Array(position.count * 2);
  const origin = toScene(center, z);

  for (let i = 0; i < position.count; i += 1) {
    const x = MathUtils.lerp(left, right, uv.getX(i));
    const y = MathUtils.lerp(bottom, top, uv.getY(i));
    const point = toScene([x, y], z).sub(origin);
    position.setXYZ(i, point.x, point.y, point.z);
    photo.set([x, y], i * 2);
  }

  geometry.setAttribute('photo', new BufferAttribute(photo, 2));
  return { geometry, origin };
};

/** Для кожної точки місяця — те саме місце в координатах космонавта. */
const addAnchors = geometry => {
  const { photo } = geometry.attributes;
  const anchors = new Float32Array(photo.count * 3);
  const origin = toScene(ASTRONAUT_CENTER, DEPTH.astronaut);

  for (let i = 0; i < photo.count; i += 1) {
    toScene([photo.getX(i), photo.getY(i)], DEPTH.astronaut)
      .sub(origin)
      .toArray(anchors, i * 3);
  }

  geometry.setAttribute('anchor', new BufferAttribute(anchors, 3));
};

const createPetals = () => {
  const plane = new PlaneGeometry(1, 1, 2, 4);
  const geometry = new InstancedBufferGeometry();
  geometry.index = plane.index;
  geometry.setAttribute('position', plane.attributes.position);
  geometry.instanceCount = PETALS;

  const seeds = Float32Array.from({ length: PETALS * 4 }, Math.random);
  const tints = new Float32Array(PETALS * 3);
  for (let i = 0; i < PETALS; i += 1) {
    const hex = PETAL_COLORS[i % PETAL_COLORS.length];
    new Color().setStyle(hex, LinearSRGBColorSpace).toArray(tints, i * 3);
  }

  geometry.setAttribute('seed', new InstancedBufferAttribute(seeds, 4));
  geometry.setAttribute('tint', new InstancedBufferAttribute(tints, 3));
  return geometry;
};

/** Збирає сцену; порядок малювання — від неба до пелюсток перед глядачем. */
const createScene = textures => {
  const scene = new Scene();
  const uniforms = {
    uCenter: { value: new Vector2() },
    uFrame: { value: new Vector2() },
    uRadius: { value: 0 },
    uFade: { value: 1 },
    uTime: { value: 0 },
    uWake: { value: 0 },
    uGlow: { value: 0 },
    uWave: { value: 0 },
    uComet: { value: new Vector3() },
    uDrift: { value: 0 },
    uSpin: { value: 0 },
    uTurn: { value: new Vector2() },
    uFlow: { value: 0 },
    uCursor: { value: new Vector2(9999, 9999) },
    uCameraZ: { value: CAMERA_Z },
  };

  const add = (geometry, vertexShader, fragmentShader, own = {}) => {
    const material = new ShaderMaterial({
      uniforms: { ...uniforms, ...own },
      vertexShader,
      fragmentShader,
      transparent: true,
      premultipliedAlpha: true,
      depthTest: false,
      depthWrite: false,
    });
    const mesh = new Mesh(geometry, material);
    mesh.renderOrder = scene.children.length;
    mesh.frustumCulled = false;
    scene.add(mesh);
    return mesh;
  };

  const addLayer = (options, vertex, fragment, own) => {
    const { geometry, origin } = createPlane(options);
    const mesh = add(geometry, vertex, fragment, own);
    mesh.position.copy(origin);
    return mesh;
  };

  const { layerVertex } = shaders;
  const map = name => ({ uMap: { value: textures[name] } });
  const middle = [PHOTO.width / 2, PHOTO.height / 2];

  addLayer(
    { area: [-160, -130, 656, 521], z: DEPTH.sky, center: middle },
    layerVertex,
    shaders.skyFragment,
    map('sky')
  );
  addLayer(
    { area: [-140, 0, 636, 352], z: DEPTH.blooms, center: middle },
    layerVertex,
    shaders.bloomsFragment,
    map('blooms')
  );
  addLayer(
    {
      area: [-140, -120, 636, 440],
      z: DEPTH.moon - 10,
      center: MOON_CENTER,
    },
    layerVertex,
    shaders.glowFragment
  );

  const moon = addLayer(
    {
      area: [122, 14, 392, 246],
      z: DEPTH.moon,
      center: MOON_CENTER,
      columns: 4,
      rows: 24,
    },
    shaders.moonVertex,
    shaders.moonFragment,
    { ...map('moon'), uClouds: { value: textures.clouds } }
  );
  addAnchors(moon.geometry);

  addLayer(
    { area: [-120, 326, 616, 470], z: DEPTH.horizon, center: middle },
    layerVertex,
    shaders.horizonFragment,
    map('horizon')
  );

  const petals = createPetals();
  const { petalVertex, petalFragment } = shaders;
  add(petals, petalVertex, petalFragment, { uFront: { value: 0 } });

  const astronaut = addLayer(
    {
      area: [176, 146, 306, 352],
      z: DEPTH.astronaut,
      center: ASTRONAUT_CENTER,
      columns: 8,
      rows: 24,
    },
    shaders.astronautVertex,
    shaders.astronautFragment,
    map('astronaut')
  );
  moon.material.uniforms.uAstronaut = { value: astronaut.matrixWorld };

  add(petals, petalVertex, petalFragment, { uFront: { value: 1 } });

  return { scene, uniforms, moon, astronaut };
};

/** Коливання від -1 до 1, що починається плавно, з нуля. */
const swing = (target, property, duration, delay = 0) =>
  gsap
    .timeline({ delay })
    .to(target, { [property]: 1, duration: duration / 2, ease: 'sine.out' })
    .to(target, {
      [property]: -1,
      duration,
      ease: 'sine.inOut',
      repeat: -1,
      yoyo: true,
    });

/**
 * Замінює фото в hero на живу сцену.
 * @param {HTMLElement} coverRef рамка фото: у hero або на сторінці роботи
 */
export const startHeroScene = async coverRef => {
  const heroRef = coverRef.closest('.js-hero') ?? coverRef;
  const canvasRef = document.createElement('canvas');
  canvasRef.className = 'hero-scene';
  canvasRef.setAttribute('aria-hidden', 'true');

  // Без WebGL або з програмним малюванням тут буде виняток — лишиться фото
  const renderer = new WebGLRenderer({
    canvas: canvasRef,
    alpha: true,
    failIfMajorPerformanceCaveat: true,
  });
  // Кольори картини вже готові для екрана, перераховувати їх не треба
  renderer.outputColorSpace = LinearSRGBColorSpace;

  const textures = await loadTextures();
  const { scene, uniforms, moon, astronaut } = createScene(textures);
  const camera = new PerspectiveCamera(35, 1, 1, 2000);
  const rest = {
    moon: moon.position.clone(),
    astronaut: astronaut.position.clone(),
  };

  // Усе, чим керує GSAP
  const state = { wake: 0, glow: 0, wave: 0, pace: 1, breath: 0 };
  const float = { x: 0, y: 0, roll: 0, moon: 0 };
  const view = { x: 0, y: 0, idleX: 0, idleY: 0, dolly: 0 };
  const pointer = { x: 0, y: 0 };
  const cursor = uniforms.uCursor.value;
  let photoScale = 1;
  let isVisible = false;

  const resize = () => {
    const { offsetWidth: width, offsetHeight: height } = canvasRef;
    const { offsetWidth: frameWidth, offsetHeight: frameHeight } = coverRef;
    const ratio = Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO);
    const radius = parseFloat(getComputedStyle(coverRef).borderTopLeftRadius);

    renderer.setPixelRatio(ratio);
    renderer.setSize(width, height, false);

    // Так само фото вписує object-fit: cover
    photoScale = Math.max(frameWidth / PHOTO.width, frameHeight / PHOTO.height);
    camera.aspect = width / height;
    camera.fov = MathUtils.radToDeg(
      2 * Math.atan(height / photoScale / 2 / CAMERA_Z)
    );
    camera.updateProjectionMatrix();

    uniforms.uCenter.value.set(width, height).multiplyScalar(ratio / 2);
    uniforms.uFrame.value
      .set(frameWidth, frameHeight)
      .multiplyScalar(ratio / 2);
    uniforms.uRadius.value = radius * ratio;
    uniforms.uFade.value = 30 * ratio;
  };

  const render = (time, deltaTime) => {
    if (!isVisible || heroRef.classList.contains('is-covered')) return;

    const delta = Math.min(deltaTime, 50) / 1000;
    const cover = parseFloat(heroRef.style.getPropertyValue('--cover')) || 0;
    view.dolly += (cover - view.dolly) * (1 - Math.exp(-delta * 9));

    uniforms.uTime.value += delta * state.wake;
    uniforms.uDrift.value += delta * state.wake * 4.5;
    uniforms.uFlow.value += delta * state.wake * 0.06 * state.pace;
    uniforms.uSpin.value += delta * state.wake * 0.011;
    uniforms.uWake.value = state.wake;
    uniforms.uWave.value = state.wave;
    uniforms.uGlow.value = state.glow * (1 + state.breath * 0.35);
    uniforms.uTurn.value.set(-pointer.x * 0.02, -pointer.y * 0.01);

    astronaut.position.set(
      rest.astronaut.x + float.x * 5 * state.wake,
      rest.astronaut.y + (float.y * 8 + 3) * state.wake - view.dolly * 60,
      rest.astronaut.z
    );
    astronaut.rotation.z = float.roll * 0.042 * state.wake;
    moon.position.y = rest.moon.y + float.moon * 4 * state.wake;

    // Камера відхиляється назустріч нахилу картки, а під час прокручування
    // летить до місяця
    camera.position.set(
      view.x + view.idleX * 13 * state.wake - pointer.x * 68,
      view.y + view.idleY * 7 * state.wake + pointer.y * 38 + view.dolly * 40,
      CAMERA_Z - view.dolly * 230
    );
    camera.lookAt(view.dolly * 8, view.dolly * 48, 0);
    renderer.render(scene, camera);
  };

  /** Фото прокидається: спалах, хвиля світла, змах камери, рій пелюсток. */
  const createIntro = () =>
    gsap
      .timeline({ paused: true })
      .to(state, { glow: 1.7, duration: 0.7, ease: 'power2.out' }, 0)
      .to(state, { wave: 1, duration: 2.1, ease: 'power1.out' }, 0.15)
      .to(state, { wake: 1, duration: 1.6, ease: 'power2.inOut' }, 0.2)
      .to(state, { glow: 0.75, duration: 1.8, ease: 'power2.inOut' }, 0.8)
      .to(view, { x: 62, y: 22, duration: 1.3, ease: 'power2.inOut' }, 0.1)
      .to(view, { x: 0, y: 0, duration: 2.4, ease: 'power3.inOut' }, 1.3)
      .fromTo(
        state,
        { pace: 16 },
        { pace: 1, duration: 4, ease: 'power2.out' },
        0.2
      );

  const startLoops = () => {
    // Туди й назад — рівно за один цикл
    swing(float, 'y', LOOP_TIME / 2);
    swing(float, 'x', LOOP_TIME / 2, 1.1);
    swing(float, 'roll', LOOP_TIME / 2, 0.6);
    swing(float, 'moon', LOOP_TIME / 2, 1.7);
    swing(state, 'breath', LOOP_TIME / 4);
    swing(view, 'idleX', LOOP_TIME / 2, 0.9);
    swing(view, 'idleY', LOOP_TIME / 4);

    const comet = uniforms.uComet.value;
    gsap
      .timeline({
        delay: 5,
        repeat: -1,
        repeatDelay: LOOP_TIME - 1.3,
        repeatRefresh: true,
      })
      .set(comet, { x: 'random(190, 520)', y: 'random(-10, 50)', z: 0 })
      .to(comet, { x: '-=230', y: '+=104.6', duration: 1.3, ease: 'none' })
      .to(comet, { z: 1, duration: 0.35 }, '<')
      .to(comet, { z: 0, duration: 0.55 }, '<0.7');
  };

  const followPointer = () => {
    const ease = { duration: 1.1, ease: 'power3' };
    const moveX = gsap.quickTo(pointer, 'x', ease);
    const moveY = gsap.quickTo(pointer, 'y', ease);
    const blowX = gsap.quickTo(cursor, 'x', { ...ease, duration: 0.5 });
    const blowY = gsap.quickTo(cursor, 'y', { ...ease, duration: 0.5 });

    heroRef.addEventListener('pointermove', ({ clientX, clientY }) => {
      if (!isMotionOn()) return;
      moveX((clientX / window.innerWidth) * 2 - 1);
      moveY((clientY / window.innerHeight) * 2 - 1);

      const { left, top, width, height } = coverRef.getBoundingClientRect();
      const x = (clientX - left - width / 2) / photoScale;
      const y = (top + height / 2 - clientY) / photoScale;
      // Перший рух: вітер з'являється одразу під курсором
      if (cursor.x > 9000) cursor.set(x, y);
      blowX(x);
      blowY(y);
    });
    heroRef.addEventListener('pointerleave', () => {
      if (!isMotionOn()) return;
      moveX(0);
      moveY(0);
    });
  };

  coverRef.append(canvasRef);
  resize();
  await renderer.compileAsync(scene, camera);

  const intro = createIntro();
  let seen = 0; // яку частину картки видно
  let isAwake = false;
  let isLost = false; // браузер тимчасово забрав відеопам'ять

  const wakeUp = () => {
    if (isAwake || seen < 0.35 || !isMotionOn()) return;
    isAwake = true;
    intro.play();
    startLoops();
  };

  /**
   * Жива сцена чи фото. Коли анімації вимкнено, GSAP спить: сцена завмирає, а
   * відеокарта вільна. Фото стоїть і тоді, коли WebGL тимчасово зник.
   */
  const refreshScene = () => {
    if (isMotionOn()) gsap.ticker.wake();
    else gsap.ticker.sleep();
    coverRef.classList.toggle('is-live', isMotionOn() && !isLost);
    wakeUp();
  };

  isVisible = true;
  render(0, 0);
  gsap.ticker.add(render);

  new ResizeObserver(() => {
    resize();
    render(0, 0);
  }).observe(coverRef);

  new IntersectionObserver(
    entries => {
      const { isIntersecting, intersectionRatio } = entries.at(-1);
      isVisible = isIntersecting;
      seen = intersectionRatio;
      wakeUp();
    },
    { threshold: [0, 0.4] }
  ).observe(coverRef);

  ['webglcontextlost', 'webglcontextrestored'].forEach(type =>
    canvasRef.addEventListener(type, () => {
      isLost = type === 'webglcontextlost';
      refreshScene();
    })
  );
  watchMotion(refreshScene);

  if (window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
    followPointer();
  }
};
