import { isMotionOn, watchMotion } from './motion';

const MAX_TILT = 7; // градусів

const clamp = value => Math.min(Math.max(value, -1), 1);

/**
 * Картка нахиляється за курсором; самий нахил описано в CSS для .is-tilting.
 * Рівно вона стоїть, коли курсор посередині centerRef.
 */
export const startTilt = (areaRef, cardRef, centerRef = cardRef) => {
  if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;

  let frame = 0;

  const setTilt = (x, y) => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      cardRef.style.setProperty('--tilt-x', `${(-y * MAX_TILT).toFixed(2)}deg`);
      cardRef.style.setProperty('--tilt-y', `${(x * MAX_TILT).toFixed(2)}deg`);
    });
  };

  cardRef.classList.add('is-tilting');
  areaRef.addEventListener('pointermove', ({ clientX, clientY }) => {
    if (!isMotionOn()) return;
    const { left, top, width, height } = centerRef.getBoundingClientRect();
    setTilt(
      clamp(((clientX - left - width / 2) / window.innerWidth) * 2),
      clamp(((clientY - top - height / 2) / window.innerHeight) * 2)
    );
  });
  areaRef.addEventListener('pointerleave', () => setTilt(0, 0));
  watchMotion(isOn => isOn || setTilt(0, 0));
};
