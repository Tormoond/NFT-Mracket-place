import { Robot } from './live-robot';
import { rigs } from './live-robot-rigs';

export const images = {
  back: new URL('../img/live/dancing-robot-0312-back.webp', import.meta.url)
    .href,
  parts: new URL('../img/live/dancing-robot-0312-parts.webp', import.meta.url)
    .href,
};

/** Ковзання вбік із жестом біля козирка, а тоді нахил, що порушує закони фізики. */
const dance = move => {
  const snap = 'power3.inOut';
  // Їде вбік, поки стопи по черзі стають на носок; наприкінці — назад
  move(
    'figure.x',
    [-72, -36, 0, 36, 72, 72, 72, 72, 72, 72, 36, 0, -36, -72],
    'power1.inOut'
  );
  move('footL.y', [0, 16, 0, 16, 0, 0, 0, 0, 0, 0, 16, 0, 16, 0], snap);
  move('footR.y', [16, 0, 16, 0, 16, 0, 0, 0, 0, 16, 0, 16, 0, 0], snap);
  move('footL.x', [0, 26, 0, 26, 0, 0, 0, 0, 0, 0, -20, 0, -20, 0], snap);
  move('footR.x', [-26, 0, -26, 0, -20, 0, 0, 0, 0, 24, 0, 24, 0, 0], snap);
  move('footL.tilt', [0, 16, 0, 16, 0, 0, 0, 0, 0, 0, -14, 0, -14, 0], snap);
  move('footR.tilt', [-16, 0, -16, 0, -10, 0, 0, 0, 0, 14, 0, 14, 0, 0], snap);
  move(
    'hips.y',
    [-14, -24, -14, -24, -14, -30, -30, -34, -10, -14, -24, -14, -24, -24],
    snap
  );
  // Нахил усім тілом, стопи не відриваються
  move('hips.x', [0, 0, 0, 0, 0, -92, -92, -96, 0, 0, 0, 0, 0, 0], snap);
  move('hips.tilt', [-4, 4, -4, 4, 0, -25, -25, -27, 0, 4, -4, 4, -4, 0], snap);
  // Одна рука біля козирка, друга вздовж тіла; дорогою назад міняються
  move(
    'armR.raise',
    [105, 105, 105, 105, 105, 20, 14, 14, 40, 34, 20, 34, 20, 60],
    snap
  );
  move(
    'armR.bend',
    [118, 118, 118, 118, 118, 6, 6, 6, -60, 24, -20, 24, -20, 60],
    snap
  );
  move(
    'armL.raise',
    [20, 34, 20, 34, 20, 14, 14, 14, 70, 105, 105, 105, 105, 60],
    snap
  );
  move(
    'armL.bend',
    [-20, 24, -20, 24, 0, 6, 6, 6, 60, 118, 118, 118, 118, 40],
    snap
  );
  move(
    'head.tilt',
    [-10, -6, -10, -6, -14, 12, 12, 16, 0, 10, 6, 10, 6, 0],
    snap
  );
  move(
    'head.turn',
    [14, 14, 14, 14, 8, -16, -16, -16, 0, -14, -14, -14, -14, 0],
    snap
  );
  move('chest.turn', [14, 6, 14, 6, 14, 0, 0, 0, 0, -14, -6, -14, -6, 0], snap);
  move('light.left', [6, 16, 26, 36, 44, 30, 30, 30, 44, 44, 36, 26, 16, 6]);
  move(
    'light.right',
    [-44, -36, -26, -16, -6, -14, -14, -14, -6, -6, -16, -26, -36, -44]
  );
  move(
    'light.power',
    [0.6, 0.6, 0.6, 0.6, 0.6, 1, 1, 1, 0.6, 0.6, 0.6, 0.6, 0.6, 0.6]
  );
};

export const World = props => (
  <Robot
    {...props}
    rig={rigs['0312']}
    dance={dance}
    tints={['#ffb23e', '#ff3fa0']}
    isMirrored
  />
);
