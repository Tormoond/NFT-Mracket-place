/*
 * Живі картки каталогу. Одна робота — один файл live-world-<id>.jsx; щойно він
 * з'являється, картка оживає. Для браузерів без WebGL є запис її циклу:
 * img/live/<id>.mp4, а в преміальних робіт — img/premium/<id>.mp4.
 */
const worlds = import.meta.glob('./live-world-*.jsx');
const recordings = import.meta.glob(
  ['../img/live/*.mp4', '../img/premium/*.mp4'],
  { eager: true, as: 'url' }
);

/** Завантажує світ роботи; немає файла — немає й функції. */
export const getWorldLoader = id => worlds[`./live-world-${id}.jsx`];

export const getRecording = id =>
  recordings[`../img/live/${id}.mp4`] ?? recordings[`../img/premium/${id}.mp4`];
