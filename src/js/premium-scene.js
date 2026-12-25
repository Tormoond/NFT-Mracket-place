import { gsap } from 'gsap';
import { MathUtils, PerspectiveCamera } from 'three';
import { isMotionOn, watchMotion } from './motion';
import { createCanvas } from './premium-canvas';
import {
  CAMERA_Z,
  createStage,
  loadTextures,
  PHOTO,
  swing,
} from './premium-stage';

/*
 * Живі картини: преміальні картки, фон Magic Mushrooms і сторінки реєстрації
 * та гаманця. Малюємо лише те, що видно на екрані.
 */
const worlds = import.meta.glob('./premium-world-*.js');

const MAX_PIXEL_RATIO = 2;
const MAX_PIXELS = 2.4e6; // більший кадр не встигала б слабка відеокарта
const REACH = { x: 105, y: 62 }; // як далеко камера відходить за курсором
const LOOP_TIME = 7; // секунд триває одне коло анімації
const WHOLE_PHOTO = [{ media: 'all', ...PHOTO }];
const FAR = 1e6; // тут стоїть курсор, доки не рушив
const pointer = { x: FAR, y: FAR };
const stages = new Set();
let isRunning = false;

/**
 * Живі сцени чи фото. Коли анімації вимкнено, GSAP спить: світи завмирають, а
 * відеокарта вільна. Фото стоїть і тоді, коли WebGL тимчасово зник.
 */
const refreshScenes = () => {
  if (isMotionOn()) gsap.ticker.wake();
  else gsap.ticker.sleep();

  stages.forEach(({ coverRef, isReady, isLost }) =>
    coverRef.classList.toggle('is-live', isReady && isMotionOn() && !isLost())
  );
};

/** Спільне для всіх сцен: один годинник і один курсор. */
const startEngine = () => {
  if (isRunning) return;
  isRunning = true;

  gsap.ticker.add((time, deltaTime) => {
    const delta = Math.min(deltaTime, 50) / 1000;
    stages.forEach(stage => stage.isVisible && stage.draw(delta));
  });
  watchMotion(refreshScenes);

  if (window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
    window.addEventListener('pointermove', ({ clientX, clientY }) => {
      pointer.x = clientX;
      pointer.y = clientY;
    });
  }
};

const nextFrame = () => new Promise(requestAnimationFrame);

/** Виконує дії по одній за кадр, щоб не затримати прокручування. */
const spread = (items, action) =>
  items.reduce(async (previous, item) => {
    await previous;
    await action(item);
    await nextFrame();
  }, Promise.resolve());

/** «20px», «50% 120px» → радіуси в пікселях по ширині й по висоті. */
const parseRadius = (value, width, height) => {
  const [x, y = x] = value.split(' ');
  return [
    [x, width],
    [y, height],
  ].map(([part, size]) =>
    Math.max(
      part.endsWith('%') ? (parseFloat(part) / 100) * size : parseFloat(part),
      1
    )
  );
};

/** «rgb(18, 49, 61)» або «color(srgb 0.1 0.2 0.3)» → частки від 0 до 1. */
const parseColor = value => {
  const [red, green, blue, alpha = 1] = value.match(/[\d.]+/g).map(Number);
  const whole = value.startsWith('rgb') ? 255 : 1;
  return [red / whole, green / whole, blue / whole, alpha];
};

/** Щільність полотна: скільки його пікселів припадає на піксель сторінки. */
const getRatio = ({ offsetWidth, offsetHeight }) =>
  Math.min(
    window.devicePixelRatio,
    MAX_PIXEL_RATIO,
    Math.sqrt(MAX_PIXELS / (offsetWidth * offsetHeight))
  );

/** У скільки разів картину збільшено: так само фото вписує object-fit. */
const getPhotoScale = ({ offsetWidth, offsetHeight }, photos) => {
  const { width, height } = photos.find(
    ({ media }) => window.matchMedia(media).matches
  );
  return Math.max(offsetWidth / width, offsetHeight / height);
};

/**
 * Котру зі зменшених копій картинки брати: 0 — її саму, 1 — удвічі меншу.
 * Запас різкості не більший за 2 ** 0.75, тобто 1,7 раза, інакше рух рябить.
 */
const getLod = (detail, scale) =>
  Math.max(Math.ceil(Math.log2(detail / scale) - 0.75), 0);

/**
 * Замінює фото живою сценою.
 * @param {HTMLElement} coverRef рамка фото; назва світу — у data-scene, а якщо
 * його немає, то в data-nft
 */
export const startPremiumScene = async coverRef => {
  const { scene: sceneName, nft, order = 0 } = coverRef.dataset;
  const load = worlds[`./premium-world-${sceneName ?? nft}.js`];
  const {
    images,
    photos = WHOLE_PHOTO,
    detail = 1,
    createWorld,
  } = await load();
  const cardRef = coverRef.closest('.js-premium-card');
  const canvas = createCanvas(!cardRef, refreshScenes);
  startEngine();

  // Маленькій картці велика картинка лише займала б відеопам'ять
  const isSmall =
    getLod(detail, getPhotoScale(coverRef, photos) * getRatio(coverRef)) > 0;
  const shrink = isSmall ? 2 : 1;
  const textures = await loadTextures(images, shrink);
  const stage = createStage(textures);
  const { scene, clock, uniforms } = stage;
  const world = createWorld(stage);
  const camera = new PerspectiveCamera(35, 1, 1, 2400);

  const { canvasRef, renderer } = canvas;
  canvasRef.className = 'premium-scene';
  canvasRef.setAttribute('aria-hidden', 'true');
  coverRef.append(canvasRef);

  // Усе, чим керує GSAP
  const state = { wake: 0 };
  const view = { x: 0, y: 0, idleX: 0, idleY: 0 };
  const tilt = { x: 0, y: 0 };
  let photoScale = 1;
  let action = null;
  let loopStart = 0; // коли за годинником сцени почалося нинішнє коло

  const act = () => {
    if (!isMotionOn() || state.wake < 0.5 || action?.isActive()) return;
    loopStart = clock.time();
    action = world.act();
    // Довша дія йде швидше, щоб уміститися в коло
    action.timeScale(Math.max(action.duration() / LOOP_TIME, 1));
    clock.add(action, loopStart);
  };

  const resize = () => {
    const { offsetWidth: width, offsetHeight: height } = canvasRef;
    const { offsetWidth: frameWidth, offsetHeight: frameHeight } = coverRef;
    const ratio = getRatio(canvasRef);
    const style = getComputedStyle(coverRef);

    // Скільки полотна виступає за рамку з кожного боку
    const left = -canvasRef.offsetLeft;
    const top = -canvasRef.offsetTop;
    const right = width - frameWidth - left;
    const bottom = height - frameHeight - top;

    photoScale = getPhotoScale(coverRef, photos);
    canvas.setSize(Math.round(width * ratio), Math.round(height * ratio));
    camera.fov = MathUtils.radToDeg(
      2 * Math.atan(height / photoScale / 2 / CAMERA_Z)
    );
    // Камера дивиться в центр рамки, а він не завжди посередині полотна
    camera.setViewOffset(
      width,
      height,
      (right - left) / 2,
      (bottom - top) / 2,
      width,
      height
    );

    uniforms.uAspect.value = width / height;
    uniforms.uSize.value.set(width, height).multiplyScalar(ratio);
    uniforms.uCenter.value
      .set(left + frameWidth / 2, bottom + frameHeight / 2)
      .multiplyScalar(ratio);
    uniforms.uFrame.value
      .set(frameWidth, frameHeight)
      .multiplyScalar(ratio / 2);
    uniforms.uBleed.value.set(left, bottom, right, top).multiplyScalar(ratio);
    uniforms.uCorner.value
      .set(
        ...parseRadius(style.borderTopLeftRadius, frameWidth, frameHeight),
        ...parseRadius(style.borderTopRightRadius, frameWidth, frameHeight)
      )
      .multiplyScalar(ratio);
    uniforms.uCut.value = Number(style.getPropertyValue('--premium-cut')) || 0;
    uniforms.uShade.value.set(...parseColor(style.backgroundColor));
    uniforms.uPixel.value = 1 / photoScale;
    uniforms.uLod.value = getLod(detail / shrink, photoScale * ratio);
  };

  /** Де курсор відносно картини: -1…1 для нахилу, пікселі — для світу. */
  const followPointer = delta => {
    const { left, top, width, height } = coverRef.getBoundingClientRect();
    const x = pointer.x - left - width / 2;
    const y = pointer.y - top - height / 2;
    const isAway = pointer.x === FAR;
    const ease = 1 - Math.exp(-delta * 4.5);
    const aim = (offset, whole) =>
      isAway ? 0 : MathUtils.clamp((offset / whole) * 1.6, -1, 1);
    tilt.x += (aim(x, window.innerWidth) - tilt.x) * ease;
    tilt.y += (aim(y, window.innerHeight) - tilt.y) * ease;
    uniforms.uCursor.value.set(
      x / photoScale + PHOTO.width / 2,
      y / photoScale + PHOTO.height / 2
    );
  };

  const draw = delta => {
    followPointer(delta);
    uniforms.uTime.value += delta * state.wake;
    uniforms.uWake.value = state.wake;
    world.update?.(delta, state.wake);

    if (clock.time() - loopStart >= LOOP_TIME) act();

    // Камера відхиляється назустріч нахилу картки, як у hero
    camera.position.set(
      view.x + view.idleX * 16 * state.wake - tilt.x * REACH.x,
      view.y + view.idleY * 9 * state.wake + tilt.y * REACH.y,
      CAMERA_Z
    );
    camera.lookAt(0, 0, 0);
    uniforms.uView.value.set(
      -camera.position.x / REACH.x,
      camera.position.y / REACH.y
    );
    canvas.render(scene, camera);
  };

  /** Фото прокидається: камера замахується, і світ показує, що вміє. */
  const wakeUp = delay => {
    const { x = 80, y = 26 } = world.approach ?? {};
    gsap
      .timeline({ delay })
      .to(state, { wake: 1, duration: 1.6, ease: 'power2.inOut' }, 0)
      .to(view, { x, y, duration: 1.3, ease: 'power2.inOut' }, 0)
      .to(view, { x: 0, y: 0, duration: 2.4, ease: 'power3.inOut' }, 1.2)
      .call(act, null, 0.9);
    clock.add(swing(view, 'idleX', 7.3), 0);
    clock.add(swing(view, 'idleY', 5.7), 0);
  };

  const self = {
    coverRef,
    draw,
    isVisible: false,
    isReady: false,
    isLost: canvas.isLost,
  };
  stages.add(self);
  resize();

  // Перше малювання кожного шару найдорожче: відеокарта отримує картинку й
  // готує шейдер. Робимо це наперед, доки на картці ще фото.
  await spread(Object.values(textures), texture =>
    renderer.initTexture(texture)
  );
  const meshes = [];
  scene.traverse(node => node.isMesh && meshes.push(node));
  meshes.forEach(mesh => mesh.layers.disableAll());
  await spread(meshes, async mesh => {
    await renderer.compileAsync(mesh, camera, scene);
    mesh.layers.enable(0);
    draw(0);
    mesh.layers.disableAll();
  });
  meshes.forEach(mesh => mesh.layers.enable(0));

  draw(0);
  self.isReady = true;
  refreshScenes();

  new ResizeObserver(() => {
    resize();
    draw(0);
  }).observe(coverRef);

  let seen = 0; // яку частину полотна видно
  let isAwake = false;

  const update = () => {
    self.isVisible = seen > 0 && isMotionOn();
    clock.paused(!self.isVisible);
    if (seen > 0.4 && isMotionOn() && !isAwake) {
      isAwake = true;
      // Сусідні картки прокидаються одна за одною
      wakeUp(Number(order) * 0.35);
    }
  };

  new IntersectionObserver(
    entries => {
      const { isIntersecting, intersectionRatio } = entries.at(-1);
      // Торкання самим краєм — це теж «видно»
      seen = isIntersecting ? Math.max(intersectionRatio, 0.001) : 0;
      update();
    },
    { threshold: [0, 0.45] }
  ).observe(canvasRef);
  watchMotion(update);

  const areaRef = coverRef.closest('.js-premium-card, .js-premium-area');
  (areaRef ?? coverRef).addEventListener('pointerenter', act);
  (areaRef ?? coverRef).addEventListener('focusin', act);
};
