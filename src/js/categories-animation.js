import { watchMotion } from './motion';
import { playRecording } from './scene-recording';

/*
 * Обкладинки категорій — це розмиті роботи з каталогу. Під розмиттям жива сцена
 * не потрібна, тож грає маленький розмитий запис картки тієї самої роботи:
 * img/categories/categories-<категорія>.mp4.
 */
const recordings = import.meta.glob('../img/categories/*.mp4', {
  eager: true,
  as: 'url',
});
const PRELOAD_MARGIN = '300px 0px';

const coverRefs = document.querySelectorAll('.js-categories-cover');
let isStarted = false;

const observer = new IntersectionObserver(
  entries =>
    entries.forEach(({ target, isIntersecting }) => {
      if (!isIntersecting) return;
      observer.unobserve(target);
      const { category } = target.dataset;
      const url = recordings[`../img/categories/categories-${category}.mp4`];
      if (url) playRecording(target, url);
    }),
  { rootMargin: PRELOAD_MARGIN }
);

// Доки анімації вимкнено, записів не вантажимо
watchMotion(isOn => {
  if (!isOn || isStarted) return;
  isStarted = true;
  coverRefs.forEach(coverRef => observer.observe(coverRef));
});
