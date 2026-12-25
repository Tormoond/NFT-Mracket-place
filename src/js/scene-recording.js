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

const createVideo = (coverRef, url) => {
  const videoRef = document.createElement('video');
  videoRef.className = 'scene-recording';
  videoRef.setAttribute('aria-hidden', 'true');
  videoRef.muted = true;
  videoRef.loop = true;
  videoRef.playsInline = true;
  videoRef.src = url;
  coverRef.append(videoRef);
  return videoRef;
};

/**
 * Замість живої сцени грає її запис. Не завантажився й він — фото повільно
 * наближається (.is-drifting).
 * @param {HTMLElement} coverRef рамка фото. Якщо запис залежить від розміру
 * екрана, <video> із кількома <source> уже лежить у ній
 * @param {string} url адреса запису, коли він один
 */
export const playRecording = (coverRef, url) => {
  const videoRef =
    coverRef.querySelector('.scene-recording') ?? createVideo(coverRef, url);

  let isVisible = false;
  const update = () => {
    const isCovered = Boolean(coverRef.closest('.is-covered'));
    if (isVisible && !isCovered && isMotionOn()) {
      videoRef.play().catch(() => {});
    } else {
      videoRef.pause();
    }
  };

  videoRef.addEventListener(
    'playing',
    () => coverRef.classList.add('is-playing'),
    { once: true }
  );
  // Про помилку повідомляє останній <source>, а якщо їх немає — саме відео
  const sourceRef = videoRef.lastElementChild ?? videoRef;
  sourceRef.addEventListener('error', () => {
    videoRef.remove();
    coverRef.classList.add('is-drifting');
  });

  new IntersectionObserver(entries => {
    isVisible = entries.at(-1).isIntersecting;
    update();
  }).observe(coverRef);

  // Закріплений hero лишається в кадрі й тоді, коли його вже повністю накрито
  const heroRef = coverRef.closest('.js-hero');
  if (heroRef) {
    new MutationObserver(update).observe(heroRef, {
      attributeFilter: ['class'],
    });
  }
  watchMotion(update);
};
