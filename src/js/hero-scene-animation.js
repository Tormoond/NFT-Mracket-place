import { watchMotion } from './motion';
import { hasWebGL, playRecording } from './scene-recording';
import { waitForTransition } from './transition';

// Картка на головній або обкладинка цієї ж роботи на її сторінці
const coverRef = document.querySelector('.js-hero-cover');
let isStarted = false;

/** Чекає, доки картка стане на місце: запуск сцени важкий і смикав би її. */
const waitForCard = () => {
  const animations = coverRef.closest('.js-hero-card')?.getAnimations() ?? [];
  return Promise.allSettled([
    waitForTransition(),
    ...animations.map(({ finished }) => finished),
  ]);
};

const loadRecording = () =>
  playRecording(
    coverRef,
    new URL('../img/hero/hero-live.mp4', import.meta.url).href
  );

/*
 * Three.js і GSAP важкі, тож вантажимо їх лише там, де є ця робота, і вже
 * після сторінки. Доки сцени немає, на її місці звичайне фото, а без WebGL — запис.
 */
const loadScene = async () => {
  await waitForCard();
  if (!hasWebGL()) {
    loadRecording();
    return;
  }

  try {
    const { startHeroScene } = await import('./hero-scene');
    await startHeroScene(coverRef);
  } catch (error) {
    console.warn('Hero scene is off, playing its recording instead.', error);
    loadRecording();
  }
};

if (coverRef) {
  window.addEventListener(
    'load',
    () =>
      watchMotion(isOn => {
        if (!isOn || isStarted) return;
        isStarted = true;
        loadScene();
      }),
    { once: true }
  );
}
