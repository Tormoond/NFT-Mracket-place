import { getRecording, getWorldLoader } from './live-worlds';
import { isMotionOn, watchMotion } from './motion';
import { hasWebGL, playRecording } from './scene-recording';
import { waitForTransition } from './transition';

const PRELOAD_MARGIN = '300px 0px';

const listRefs = document.querySelectorAll('.card-grid');
const seenRefs = new WeakSet();
const waitingRefs = new Set(); // картки біля екрана, яким час ожити
let isStarting = false;

const startRecording = coverRef =>
  playRecording(coverRef, getRecording(coverRef.dataset.nft) ?? '');

/*
 * React, Three.js і GSAP вантажимо після сторінки й лише тоді, коли картка вже
 * близько до екрана. Без WebGL замість сцени грає її запис.
 */
const startCard = async coverRef => {
  if (!getWorldLoader(coverRef.dataset.nft)) return;
  if (!hasWebGL()) {
    startRecording(coverRef);
    return;
  }

  try {
    const { startLiveCard } = await import('./live-stage');
    await startLiveCard(coverRef);
  } catch (error) {
    console.warn('Live card is off, playing its recording instead.', error);
    startRecording(coverRef);
  }
};

/** Запускає по одній: кілька сцен одразу смикали б прокручування. */
const startNext = async () => {
  if (isStarting || !waitingRefs.size || !isMotionOn()) return;

  isStarting = true;
  const [coverRef] = waitingRefs;
  waitingRefs.delete(coverRef);
  observer.unobserve(coverRef);
  if (coverRef.isConnected) await startCard(coverRef);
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

/** Пошук, вкладки й «Load more» малюють картки наново. */
const findCards = () =>
  listRefs.forEach(listRef =>
    listRef.querySelectorAll('.js-live-cover').forEach(coverRef => {
      if (seenRefs.has(coverRef)) return;
      seenRefs.add(coverRef);
      observer.observe(coverRef);
    })
  );

if (listRefs.length) {
  window.addEventListener(
    'load',
    async () => {
      await waitForTransition();
      findCards();
      watchMotion(startNext);
      const listObserver = new MutationObserver(findCards);
      listRefs.forEach(listRef =>
        listObserver.observe(listRef, { childList: true })
      );
    },
    { once: true }
  );
}
