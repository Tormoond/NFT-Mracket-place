import { isMotionOn, watchMotion } from './motion';
import { hasWebGL, playRecording } from './scene-recording';
import { startTilt } from './tilt';

const PRELOAD_MARGIN = '600px 0px';

const coverRefs = [...document.querySelectorAll('.js-premium-cover')];
const waitingRefs = new Set(); // картки біля екрана, яким час ожити
let isStarting = false;

/** Чекає кінця переходу між сторінками: запуск сцени важкий і смикав би його. */
const waitForTransition = () =>
  Promise.allSettled(
    document.documentElement
      .getAnimations({ subtree: true })
      .filter(({ effect }) =>
        effect.pseudoElement?.startsWith('::view-transition')
      )
      .map(({ finished }) => finished)
  );

const startRecording = coverRef =>
  playRecording(
    coverRef,
    new URL(`../img/premium/${coverRef.dataset.nft}.mp4`, import.meta.url).href
  );

/*
 * Three.js і GSAP вантажимо після сторінки й лише тоді, коли картка вже
 * близько до екрана. Без WebGL замість сцени грає її запис.
 */
const startScene = async coverRef => {
  if (!hasWebGL()) {
    startRecording(coverRef);
    return;
  }

  try {
    const { startPremiumScene } = await import('./premium-scene');
    await startPremiumScene(coverRef);
  } catch (error) {
    console.warn('Premium scene is off, playing its recording instead.', error);
    startRecording(coverRef);
  }
};

const getDistance = coverRef => {
  const { top, bottom } = coverRef.getBoundingClientRect();
  return Math.abs(top + bottom - window.innerHeight);
};

/** Запускає по одній, спершу найближчу до середини екрана. */
const startNext = async () => {
  if (isStarting || !waitingRefs.size || !isMotionOn()) return;

  isStarting = true;
  const [coverRef] = [...waitingRefs].sort(
    (a, b) => getDistance(a) - getDistance(b)
  );
  waitingRefs.delete(coverRef);
  observer.unobserve(coverRef);
  await startScene(coverRef);
  isStarting = false;
  startNext();
};

const observer = new IntersectionObserver(
  entries => {
    entries.forEach(({ target, isIntersecting }) =>
      isIntersecting ? waitingRefs.add(target) : waitingRefs.delete(target)
    );
    startNext();
  },
  { rootMargin: PRELOAD_MARGIN }
);

if (coverRefs.length) {
  window.addEventListener(
    'load',
    async () => {
      await waitForTransition();
      coverRefs.forEach(coverRef => observer.observe(coverRef));
      watchMotion(startNext);
    },
    { once: true }
  );
  coverRefs.forEach(coverRef => {
    const cardRef = coverRef.closest('.js-premium-card');
    startTilt(cardRef.parentElement, cardRef);
  });
}
