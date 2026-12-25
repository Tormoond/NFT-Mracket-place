import { isMotionOn, setMotion, watchMotion } from './motion';
import { showToast } from './toast';

const switchRef = document.querySelector('.js-motion-switch');

if (switchRef) {
  switchRef.addEventListener('click', () => {
    setMotion(!isMotionOn());
    showToast(isMotionOn() ? 'Animations are on' : 'Animations are off');
  });

  watchMotion(isOn => switchRef.setAttribute('aria-checked', String(isOn)));
}
