import { isMotionOn, watchMotion } from './motion';

let canDraw;

/**
 * Чи малює браузер WebGL на відеокарті. Якщо прискорення графіки вимкнено,
 * сцени Three.js не запустяться або смикатимуться.
 */
export const hasWebGL = () => {
  if (canDraw === undefined) {
    const context = document.createElement('canvas').getContext('webgl2', {
      failIfMajorPerformanceCaveat: true,
    });
    canDraw = Boolean(context);
    context?.getExtension('WEBGL_lose_context')?.loseContext();
  }
  return canDraw;
};

/**
 * Замість живої сцени грає її запис. Не завантажився й він — фото повільно
 * наближається (.is-drifting).
 * @param {HTMLElement} coverRef рамка фото
 * @param {string} url адреса запису
 */
export const playRecording = (coverRef, url) => {
  const videoRef = document.createElement('video');
  videoRef.className = 'scene-recording';
  videoRef.setAttribute('aria-hidden', 'true');
  videoRef.muted = true;
  videoRef.loop = true;
  videoRef.playsInline = true;

  let isVisible = false;
  const update = () => {
    if (isVisible && isMotionOn()) videoRef.play().catch(() => {});
    else videoRef.pause();
  };

  videoRef.addEventListener(
    'playing',
    () => coverRef.classList.add('is-playing'),
    { once: true }
  );
  videoRef.addEventListener('error', () => {
    videoRef.remove();
    coverRef.classList.add('is-drifting');
  });

  videoRef.src = url;
  coverRef.append(videoRef);
  new IntersectionObserver(entries => {
    isVisible = entries.at(-1).isIntersecting;
    update();
  }).observe(coverRef);
  watchMotion(update);
};
