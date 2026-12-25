import { Robot } from './live-robot';
import { rigs } from './live-robot-rigs';

export const images = {
  back: new URL('../img/live/dancing-robot-0375-back.webp', import.meta.url)
    .href,
  parts: new URL('../img/live/dancing-robot-0375-parts.webp', import.meta.url)
    .href,
};

/** Ролики: велике коло майданчиком, ноги викреслюють «ліхтарики», а на поворотах одна летить убік. */
const dance = move => {
  // Коло: вбік і вглиб зі зсувом на чверть циклу
  move('figure.x', [0, 36, 0, -36], ['sine.out', 'sine.in']);
  move('figure.z', [0, -65, -140, -65], ['sine.in', 'sine.out']);
  move('figure.lean', [0, 12, 0, -12]);
  move('hips.turn', [12, 0, -12, 0]);
  move('chest.turn', [8, -8, -8, 8]);
  move('head.turn', [14, -10, -14, 10]);
  move('head.tilt', [0, -9, 0, 9]);
  move('hips.y', [-10, -34, -10, -30, -10, -30, -10, -34, -10, -30, -10, -30]);
  move('hips.tilt', [0, 0, -5, -9, -5, 0, 0, 0, 5, 9, 5, 0]);
  // «Ліхтарики»: ноги нарізно й докупи; на краях кола одна в повітрі
  move('footL.x', [18, -26, 18, 10, 6, -26, 18, -26, 0, -88, -30, -26]);
  move('footR.x', [-18, 26, 0, 88, 30, 26, -18, 26, -18, -10, -6, 26]);
  move('footR.y', [0, 0, 6, 66, 10, 0, 0, 0, 0, 0, 0, 0]);
  move('footL.y', [0, 0, 0, 0, 0, 0, 0, 0, 6, 66, 10, 0]);
  move('footR.tilt', [0, -6, -4, -34, -8, -6, 0, -6, 0, 0, 0, -6]);
  move('footL.tilt', [0, 6, 0, 0, 0, 6, 0, 6, 4, 34, 8, 6]);
  // Руки тримають рівновагу, як крила
  move('armL.raise', [62, 52, 88, 112, 88, 52, 62, 52, 56, 54, 56, 52]);
  move('armR.raise', [62, 52, 56, 54, 56, 52, 62, 52, 88, 112, 88, 52]);
  move('armL.bend', [18, 40, 12, 4, 12, 40, 18, 40, 24, 20, 24, 40]);
  move('armR.bend', [18, 40, 24, 20, 24, 40, 18, 40, 12, 4, 12, 40]);
  move('armL.hand', [-14, 14, -14, 14, -14, 14]);
  move('armR.hand', [14, -14, 14, -14, 14, -14]);
  move('light.left', [24, 38, 24, 8]);
  move('light.right', [-24, -8, -24, -38]);
  move('light.power', [0.9, 0.6, 0.45, 0.6]);
};

export const World = props => (
  <Robot
    {...props}
    rig={rigs['0375']}
    dance={dance}
    tints={['#ffe14a', '#ff3d9a']}
  />
);
