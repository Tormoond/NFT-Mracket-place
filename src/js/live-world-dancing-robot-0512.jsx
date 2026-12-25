import { Robot } from './live-robot';
import { rigs } from './live-robot-rigs';

export const images = {
  back: new URL('../img/live/dancing-robot-0512-back.webp', import.meta.url)
    .href,
  parts: new URL('../img/live/dancing-robot-0512-parts.webp', import.meta.url)
    .href,
};

/** Стрибки: кулак б’є в стелю, а кожен четвертий стрибок — найвищий, зіркою. 12 стрибків. */
const dance = (move, { pulse }) => {
  // Кожен стрибок — дві частини: злетів і впав; чотири стрибки — один такт
  const flight = ['power2.out', 'power2.in'];
  const jump = (path, bar) => move(path, [...bar, ...bar, ...bar], flight);

  jump('figure.y', [0, 42, 0, 42, 0, 42, 0, 74]);
  jump('hips.y', [-34, 2, -34, 2, -34, 2, -46, 2]);
  // Кулак угору щоразу, у високому стрибку — обидві руки
  jump('armR.raise', [88, 126, 88, 126, 88, 126, 80, 122]);
  jump('armR.bend', [98, 44, 98, 44, 98, 44, 84, 26]);
  jump('armL.raise', [30, 54, 30, 54, 30, 54, 60, 128]);
  jump('armL.bend', [40, -60, 40, -60, 40, -60, 60, 10]);
  // У повітрі ноги летять то в один бік, то в другий, а тоді нарізно
  jump('footL.x', [0, 14, 0, -34, 0, 14, 0, -66]);
  jump('footR.x', [0, 34, 0, -14, 0, 34, 0, 66]);
  jump('footL.tilt', [0, 0, 0, 14, 0, 0, 0, 24]);
  jump('footR.tilt', [0, -14, 0, 0, 0, -14, 0, -24]);
  jump('chest.tilt', [-6, 6, -6, -6, 6, 6, 0, 0]);
  move('head.tilt', [-12, 12, -12, 0, 12, -12, 12, 0, -12, 12, -12, 0]);
  move('hips.turn', [-14, 14, -14, 0, 14, -14, 14, 0, -14, 14, -14, 0]);
  move('figure.x', [-34, 34]);
  move('light.left', [12, 40, 12, 40, 12, 40]);
  move('light.right', [-40, -12, -40, -12, -40, -12]);
  move('light.power', Array(12).fill([1, 0.5]).flat(), 'power2.out');
  // Приземлення після високого стрибка розганяє хвилю підлогою
  [0, 1 / 3, 2 / 3].forEach(pulse);
};

export const World = props => (
  <Robot
    {...props}
    rig={rigs['0512']}
    dance={dance}
    tints={['#ffb02e', '#b23cff']}
    scale={0.8}
  />
);
