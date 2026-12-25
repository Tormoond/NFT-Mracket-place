import { getRecording, getWorldLoader } from './live-worlds';
import { watchMotion } from './motion';
import { hasWebGL, playRecording } from './scene-recording';
import { waitForTransition } from './transition';

const startScene = async coverRef => {
  const { nft } = coverRef.dataset;
  await waitForTransition();

  if (hasWebGL()) {
    try {
      const { startLiveCard } = await import('./live-stage');
      await startLiveCard(coverRef);
      return;
    } catch (error) {
      console.warn('Live cover is off, playing its recording instead.', error);
    }
  }
  playRecording(coverRef, getRecording(nft) ?? '');
};

/**
 * Обкладинка на сторінці роботи оживає так само, як її картка в каталозі.
 * Бібліотеки важкі, тож вантажимо їх після сторінки й лише з анімаціями.
 * @param {HTMLElement} coverRef рамка фото з атрибутом data-nft
 */
export const startLiveCover = coverRef => {
  if (!getWorldLoader(coverRef.dataset.nft)) return;

  let isStarted = false;
  window.addEventListener(
    'load',
    () =>
      watchMotion(isOn => {
        if (!isOn || isStarted) return;
        isStarted = true;
        startScene(coverRef);
      }),
    { once: true }
  );
};
