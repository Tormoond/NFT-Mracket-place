import { gsap } from 'gsap';
import {
  LinearSRGBColorSpace,
  MathUtils,
  PerspectiveCamera,
  WebGLRenderer,
} from 'three';
import { isMotionOn, watchMotion } from './motion';
import {
  CAMERA_Z,
  createStage,
  loadTextures,
  PHOTO,
  swing,
} from './premium-stage';

/*
 * Один WebGL на всі картки: він по черзі малює їхні світи, а готовий кадр
 * копіюємо на звичайне полотно картки. Окремий WebGL на кожну з дев'яти
 * коштував би забагато пам'яті. Малюємо лише те, що видно на екрані.
 */
const worlds = import.meta.glob('./premium-world-*.js');

const MAX_PIXEL_RATIO = 2;
const REACH = { x: 105, y: 62 }; // як далеко камера відходить за курсором
const REST_TIME = 6; // секунд між діями, коли картку не чіпають
const pointer = { x: 9999, y: 9999 };
const stages = new Set();
let renderer;
let isLost = false; // браузер тимчасово забрав відеопам'ять

/**
 * Живі сцени чи фото. Коли анімації вимкнено, GSAP спить: світи завмирають, а
 * відеокарта вільна. Фото стоїть і тоді, коли WebGL тимчасово зник.
 */
const refreshScenes = () => {
  if (isMotionOn()) gsap.ticker.wake();
  else gsap.ticker.sleep();

  stages.forEach(({ coverRef, isReady }) =>
    coverRef.classList.toggle('is-live', isReady && isMotionOn() && !isLost)
  );
};

const createRenderer = () => {
  // Без WebGL або з програмним малюванням тут буде виняток — лишиться фото
  renderer = new WebGLRenderer({
    alpha: true,
    failIfMajorPerformanceCaveat: true,
  });
  // Кольори картин уже готові для екрана, перераховувати їх не треба
  renderer.outputColorSpace = LinearSRGBColorSpace;
  // Перевірка шейдерів змушує чекати на відеокарту; потрібна лише в розробці
  renderer.debug.checkShaderErrors = import.meta.env.DEV;
  renderer.setScissorTest(true);

  gsap.ticker.add((time, deltaTime) => {
    const delta = Math.min(deltaTime, 50) / 1000;
    stages.forEach(stage => stage.isVisible && stage.draw(delta));
  });

  ['webglcontextlost', 'webglcontextrestored'].forEach(type =>
    renderer.domElement.addEventListener(type, () => {
      isLost = type === 'webglcontextlost';
      refreshScenes();
    })
  );
  watchMotion(refreshScenes);

  if (window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
    window.addEventListener('pointermove', ({ clientX, clientY }) => {
      pointer.x = clientX;
      pointer.y = clientY;
    });
  }
};

/** Полотно рендера має вмістити найбільшу з карток. */
const fitRenderer = () => {
  const sizes = [...stages].map(stage => stage.size);
  renderer.setSize(
    Math.max(...sizes.map(({ width }) => width)),
    Math.max(...sizes.map(({ height }) => height)),
    false
  );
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

/**
 * Замінює фото на картці живою сценою.
 * @param {HTMLElement} coverRef рамка фото з атрибутом data-nft
 */
export const startPremiumScene = async coverRef => {
  if (!renderer) createRenderer();

  const load = worlds[`./premium-world-${coverRef.dataset.nft}.js`];
  const { images, createWorld } = await load();
  const textures = await loadTextures(images);
  const stage = createStage(textures);
  const { scene, clock, uniforms } = stage;
  const world = createWorld(stage);
  const camera = new PerspectiveCamera(35, 1, 1, 2400);

  const canvasRef = document.createElement('canvas');
  canvasRef.className = 'premium-scene';
  canvasRef.setAttribute('aria-hidden', 'true');
  coverRef.append(canvasRef);
  const context = canvasRef.getContext('2d');
  context.globalCompositeOperation = 'copy';

  // Усе, чим керує GSAP
  const state = { wake: 0 };
  const view = { x: 0, y: 0, idleX: 0, idleY: 0 };
  const tilt = { x: 0, y: 0 };
  const size = { width: 1, height: 1 };
  let photoScale = 1;
  let action = null;
  let restTime = 0;

  const act = () => {
    if (!isMotionOn() || state.wake < 0.5 || action?.isActive()) return;
    action = world.act();
    clock.add(action, clock.time());
  };

  const resize = () => {
    const { offsetWidth: width, offsetHeight: height } = canvasRef;
    const { offsetWidth: frameWidth, offsetHeight: frameHeight } = coverRef;
    const ratio = Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO);
    const style = getComputedStyle(coverRef);

    size.width = Math.round(width * ratio);
    size.height = Math.round(height * ratio);
    canvasRef.width = size.width;
    canvasRef.height = size.height;
    // Зміна розмірів скидає налаштування полотна
    context.globalCompositeOperation = 'copy';

    // Так само фото вписує object-fit: cover
    photoScale = Math.max(frameWidth / PHOTO.width, frameHeight / PHOTO.height);
    camera.aspect = width / height;
    camera.fov = MathUtils.radToDeg(
      2 * Math.atan(height / photoScale / 2 / CAMERA_Z)
    );
    camera.updateProjectionMatrix();

    uniforms.uAspect.value = camera.aspect;
    uniforms.uCenter.value.set(size.width / 2, size.height / 2);
    uniforms.uFrame.value
      .set(frameWidth, frameHeight)
      .multiplyScalar(ratio / 2);
    uniforms.uCorner.value
      .set(
        ...parseRadius(style.borderTopLeftRadius, frameWidth, frameHeight),
        ...parseRadius(style.borderTopRightRadius, frameWidth, frameHeight)
      )
      .multiplyScalar(ratio);
    uniforms.uCut.value = Number(style.getPropertyValue('--premium-cut')) || 0;
    uniforms.uFade.value = ((width - frameWidth) / 2) * 0.6 * ratio;
    // Маленькій картці — зменшена копія картини, інакше рух рябить
    uniforms.uLod.value = Math.max(
      Math.round(Math.log2(1 / (photoScale * ratio))),
      0
    );
    fitRenderer();
  };

  /** Де курсор відносно картки: -1…1 для нахилу, пікселі — для картини. */
  const followPointer = delta => {
    const { left, top, width, height } = coverRef.getBoundingClientRect();
    const x = pointer.x - left - width / 2;
    const y = pointer.y - top - height / 2;
    const isAway = pointer.x > 9000;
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

    restTime = action?.isActive() ? 0 : restTime + delta;
    if (restTime > REST_TIME) act();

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

    const { width, height } = size;
    const { domElement } = renderer;
    renderer.setViewport(0, 0, width, height);
    renderer.setScissor(0, 0, width, height);
    renderer.render(scene, camera);
    context.drawImage(
      domElement,
      0,
      domElement.height - height,
      width,
      height,
      0,
      0,
      width,
      height
    );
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

  const self = { coverRef, size, draw, isVisible: false, isReady: false };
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

  let seen = 0; // яку частину картки видно
  let isAwake = false;

  const update = () => {
    self.isVisible = seen > 0 && isMotionOn();
    clock.paused(!self.isVisible);
    if (seen > 0.4 && isMotionOn() && !isAwake) {
      isAwake = true;
      // Сусідні картки прокидаються одна за одною
      wakeUp(Number(coverRef.dataset.order ?? 0) * 0.35);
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
  ).observe(coverRef);
  watchMotion(update);

  const cardRef = coverRef.closest('.js-premium-card');
  cardRef.addEventListener('pointerenter', act);
  cardRef.addEventListener('focusin', act);
};
