import { isMotionOn, watchMotion } from './motion';
import { startTilt } from './tilt';

const COUNT_DELAY = 500;
const COUNT_DURATION = 1400;

const heroRef = document.querySelector('.js-hero');

/** Числа набігають від нуля: «240k+» → 0k+ … 240k+. */
const countUp = ({ valueRef, text }) => {
  const target = parseInt(text, 10);
  if (!target) return;

  const suffix = text.slice(String(target).length);
  let start;

  const step = now => {
    start = start ?? now + COUNT_DELAY;
    const progress = isMotionOn()
      ? Math.min(Math.max((now - start) / COUNT_DURATION, 0), 1)
      : 1;
    const eased = 1 - (1 - progress) ** 3;
    valueRef.textContent =
      progress < 1 ? `${Math.round(target * eased)}${suffix}` : text;
    if (progress < 1) requestAnimationFrame(step);
  };

  requestAnimationFrame(step);
};

if (heroRef) {
  const stats = [...heroRef.querySelectorAll('.js-hero-stats dd')].map(
    valueRef => ({ valueRef, text: valueRef.textContent })
  );
  watchMotion(isOn => isOn && stats.forEach(countUp));
  startTilt(heroRef, heroRef.querySelector('.js-hero-card'), heroRef);
}
