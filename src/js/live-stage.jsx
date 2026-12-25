import { createPortal, createRoot, extend } from '@react-three/fiber';
import { gsap } from 'gsap';
import {
  createContext,
  useContext,
  useLayoutEffect,
  useRef,
  useSyncExternalStore,
} from 'react';
import {
  Group,
  MathUtils,
  Mesh,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
} from 'three';
import { getWorldLoader } from './live-worlds';
import { isMotionOn, watchMotion } from './motion';
import { createCanvas } from './premium-canvas';
import { CAMERA_Z, loadTextures, PHOTO } from './premium-stage';

/*
 * Рушій живих карток. React Three Fiber тримає всі світи в одному дереві,
 * кожен у власній сцені; GSAP веде їхні цикли по LOOP_TIME секунд. Малює один WebGL
 * по черзі, і лише ті картки, які видно на екрані.
 */
export const LOOP_TIME = 7; // секунд

const MAX_PIXEL_RATIO = 2;
const WAKE_TIME = 1.1; // за скільки фото переходить у рух
const REACH = { x: 45, y: 28 }; // як далеко камера відходить за курсором

extend({ Group, Mesh, PlaneGeometry, ShaderMaterial });

const CardContext = createContext(null);

/* ---------- React: дерево світів ---------- */
let cards = []; // щоразу новий масив: за ним React бачить зміни
const listeners = new Set();

const setCards = nextCards => {
  cards = nextCards;
  listeners.forEach(listener => listener());
};

const subscribe = listener => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

const Card = ({ card }) => {
  const { World, textures, timeline, wake, scene, onMount } = card;

  // Ефекти світу виконуються раніше, тож усі його рухи вже в timeline
  useLayoutEffect(() => {
    timeline.set({}, {}, LOOP_TIME);
    onMount();
  }, [timeline, onMount]);

  return createPortal(
    <CardContext.Provider value={card}>
      <World textures={textures} timeline={timeline} wake={wake} />
    </CardContext.Provider>,
    scene
  );
};

const Cards = () =>
  useSyncExternalStore(subscribe, () => cards).map(card => (
    <Card key={card.key} card={card} />
  ));

/**
 * Код світу, що виконується перед кожним його кадром. Коли картки не видно,
 * не виконується.
 * @param {(delta: number, time: number) => void} action delta — секунд від
 * попереднього кадру, time — місце в циклі, від 0 до LOOP_TIME
 */
export const useWorldFrame = action => {
  const { frames } = useContext(CardContext);
  const actionRef = useRef(action);

  useLayoutEffect(() => {
    actionRef.current = action;
  });
  useLayoutEffect(() => {
    const run = (delta, time) => actionRef.current(delta, time);
    frames.add(run);
    return () => frames.delete(run);
  }, [frames]);
};

/* ---------- Запуск ---------- */
let rootReady;

/** Живі картки чи фото: фото стоїть, коли анімації вимкнено або зник WebGL. */
const refreshCards = () =>
  cards.forEach(({ coverRef, isReady, canvas }) =>
    coverRef?.classList.toggle(
      'is-live',
      isReady && isMotionOn() && !canvas.isLost()
    )
  );

const startRoot = ({ renderer }) => {
  rootReady =
    rootReady ??
    (async () => {
      const root = createRoot(renderer.domElement);
      await root.configure({
        gl: renderer,
        size: { width: 1, height: 1, top: 0, left: 0 },
        dpr: 1,
        flat: true,
        linear: true,
        frameloop: 'never', // малюємо самі, див. drawCard
      });
      root.render(<Cards />);
    })();
  return rootReady;
};

const assets = new Map(); // id → обіцянка світу з картинками

const loadWorld = id => {
  if (!assets.has(id)) {
    const loading = (async () => {
      const world = await getWorldLoader(id)();
      const { images, World, detail, photo = PHOTO } = world;
      // Картці досить одного пікселя картинки на піксель картини
      return { World, photo, textures: await loadTextures(images, detail) };
    })();
    // Обірвалася мережа — наступна картка спробує ще раз
    loading.catch(() => assets.delete(id));
    assets.set(id, loading);
  }
  return assets.get(id);
};

let lastKey = 0;

const mountCard = async (id, coverRef = null) => {
  const canvas = createCanvas(false, refreshCards);
  const [{ World, photo, textures }] = await Promise.all([
    loadWorld(id),
    startRoot(canvas),
  ]);
  const camera = new PerspectiveCamera(35, 1, 1, 2400);

  lastKey += 1;
  const card = {
    key: lastKey,
    World,
    photo,
    textures,
    coverRef,
    canvas,
    camera,
    scene: new Scene(),
    timeline: gsap.timeline({ paused: true, repeat: -1 }),
    wake: { value: 0 },
    look: { x: 0, y: 0 },
    frames: new Set(),
    isReady: false,
    isVisible: false,
  };
  await new Promise(resolve => {
    card.onMount = resolve;
    setCards([...cards, card]);
  });
  return card;
};

/** Картину вписано в полотно так само, як фото з object-fit: cover. */
const fitCard = ({ canvas, camera, photo }, width, height, ratio) => {
  const scale = Math.max(width / photo.width, height / photo.height);
  canvas.setSize(Math.round(width * ratio), Math.round(height * ratio));
  camera.aspect = width / height;
  camera.fov = MathUtils.radToDeg(2 * Math.atan(height / scale / 2 / CAMERA_Z));
  camera.updateProjectionMatrix();
};

const drawCard = ({ frames, timeline, camera, look, scene, canvas }, delta) => {
  frames.forEach(run => run(delta, timeline.time()));
  camera.position.set(look.x * REACH.x, look.y * REACH.y, CAMERA_Z);
  camera.lookAt(0, 0, 0);
  canvas.render(scene, camera);
};

let isRunning = false;

const startEngine = () => {
  if (isRunning) return;
  isRunning = true;

  gsap.ticker.add((time, deltaTime) => {
    const delta = Math.min(deltaTime, 50) / 1000;
    cards.forEach(card => card.isVisible && drawCard(card, delta));
  });
  watchMotion(isOn => {
    if (isOn) gsap.ticker.wake();
    else gsap.ticker.sleep();
    refreshCards();
  });
};

/** Прибирає світи карток, яких уже немає на сторінці. */
const dropOldCards = () => {
  const goneCards = cards.filter(
    ({ coverRef }) => coverRef && !coverRef.isConnected
  );
  if (!goneCards.length) return;
  goneCards.forEach(card => card.stop?.());
  setCards(cards.filter(card => !goneCards.includes(card)));
};

const followPointer = ({ coverRef, look }) => {
  const cardRef = coverRef.closest('.nft-card, .collection-card') ?? coverRef;
  const lookX = gsap.quickTo(look, 'x', { duration: 0.7, ease: 'power3' });
  const lookY = gsap.quickTo(look, 'y', { duration: 0.7, ease: 'power3' });

  cardRef.addEventListener('pointermove', event => {
    if (event.pointerType !== 'mouse') return;
    const { left, top, width, height } = coverRef.getBoundingClientRect();
    lookX(MathUtils.clamp(((event.clientX - left) / width) * 2 - 1, -1, 1));
    lookY(MathUtils.clamp(1 - ((event.clientY - top) / height) * 2, -1, 1));
  });
  cardRef.addEventListener('pointerleave', () => {
    lookX(0);
    lookY(0);
  });
};

/**
 * Замінює фото на картці живим світом.
 * @param {HTMLElement} coverRef рамка фото з атрибутом data-nft
 */
export const startLiveCard = async coverRef => {
  startEngine();
  dropOldCards();

  const card = await mountCard(coverRef.dataset.nft, coverRef);
  const { canvas, timeline, wake, textures, scene, camera } = card;
  const { canvasRef, renderer } = canvas;

  const resize = () => {
    const { offsetWidth: width, offsetHeight: height } = coverRef;
    if (!width) return;
    const ratio = Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO);
    fitCard(card, width, height, ratio);
    drawCard(card, 0);
  };

  canvasRef.className = 'live-scene';
  canvasRef.setAttribute('aria-hidden', 'true');
  coverRef.append(canvasRef);

  // Найважче для відеокарти робимо наперед, доки на картці ще фото
  Object.values(textures).forEach(texture => renderer.initTexture(texture));
  await renderer.compileAsync(scene, camera);
  resize();
  card.isReady = true;
  refreshCards();
  followPointer(card);

  let isOnScreen = false;
  const update = () => {
    card.isVisible = isOnScreen && isMotionOn();
    timeline.paused(!card.isVisible);
    if (card.isVisible && !wake.value) {
      gsap.to(wake, { value: 1, duration: WAKE_TIME, ease: 'power2.inOut' });
    }
  };

  const sizeObserver = new ResizeObserver(resize);
  sizeObserver.observe(coverRef);
  const screenObserver = new IntersectionObserver(entries => {
    isOnScreen = entries.at(-1).isIntersecting;
    update();
  });
  screenObserver.observe(coverRef);
  const unwatch = watchMotion(update);

  card.stop = () => {
    card.isVisible = false;
    sizeObserver.disconnect();
    screenObserver.disconnect();
    unwatch?.();
    timeline.kill();
  };
};

/* ---------- Запис циклу у відео ---------- */
const recorded = new Map();

/**
 * Малює один кадр світу без сторінки: так знімають записи img/live/<id>.mp4.
 * Кадри беріть по порядку, від 0 до LOOP_TIME.
 * @returns {Promise<HTMLCanvasElement>} те саме полотно щоразу
 */
export const renderWorldFrame = async (id, seconds, width, height) => {
  if (!recorded.has(id)) recorded.set(id, mountCard(id));
  const card = await recorded.get(id);
  const { canvas, timeline, wake } = card;
  const delta = Math.max(seconds - timeline.time(), 0);

  wake.value = 1;
  timeline.time(seconds);
  if (canvas.canvasRef.width !== width) fitCard(card, width, height, 1);
  drawCard(card, delta);
  return canvas.canvasRef;
};
