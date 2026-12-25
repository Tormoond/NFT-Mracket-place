import { Robot } from './live-robot';
import { rigs } from './live-robot-rigs';

export const images = {
  back: new URL('../img/live/dancing-robot-0356-back.webp', import.meta.url)
    .href,
  parts: new URL('../img/live/dancing-robot-0356-parts.webp', import.meta.url)
    .href,
};

/** Диско: рука в небо, рука до стегна, а насамкінець «моталка» перед грудьми. 12 ударів. */
const dance = move => {
  const hit = 'back.out(1.3)';
  const sway = 'power2.inOut';
  // Спершу одна рука, потім друга; вільна лежить на поясі
  move('armR.raise', [124, -28, 124, -28, 52, 52, 52, 52, 40, 58, 40, 58], hit);
  move(
    'armR.bend',
    [4, -34, 4, -34, -112, -112, -112, -112, -128, -146, -128, -146],
    hit
  );
  move('armL.raise', [52, 52, 52, 52, 124, -28, 124, -28, 58, 40, 58, 40], hit);
  move(
    'armL.bend',
    [-112, -112, -112, -112, 4, -34, 4, -34, -146, -128, -146, -128],
    hit
  );
  move('chest.tilt', [-9, 9, -9, 9, 9, -9, 9, -9, 5, -5, 5, -5], hit);
  move(
    'chest.turn',
    [-14, 24, -14, 24, 14, -24, 14, -24, 18, -18, 18, -18],
    hit
  );
  move('head.turn', [24, -24, 24, -24, -24, 24, -24, 24, 0, 0, 0, 0], hit);
  move('head.tilt', [12, -8, 12, -8, -12, 8, -12, 8, 10, -10, 10, -10], hit);
  move('hips.x', [-30, 30, -30, 30, 30, -30, 30, -30, 22, -22, 22, -22], sway);
  move('hips.tilt', [-9, 9, -9, 9, 9, -9, 9, -9, 7, -7, 7, -7], sway);
  // На кожен удар таз устигає сісти й піднятися
  move(
    'hips.y',
    Array.from({ length: 24 }, (_, index) => (index % 2 ? -28 : -10))
  );
  // П'ята вільної ноги відбиває такт
  move('footR.y', [14, 0, 14, 0, 0, 0, 0, 0, 0, 12, 0, 12], sway);
  move('footR.tilt', [14, 0, 14, 0, 0, 0, 0, 0, 0, 12, 0, 12], sway);
  move('footL.y', [0, 0, 0, 0, 14, 0, 14, 0, 12, 0, 12, 0], sway);
  move('footL.tilt', [0, 0, 0, 0, -14, 0, -14, 0, -12, 0, -12, 0], sway);
  move('light.left', [44, 8, 44, 8, 0, 36, 0, 36, 12, 32, 12, 32], sway);
  move(
    'light.right',
    [0, -36, 0, -36, -44, -8, -44, -8, -12, -32, -12, -32],
    sway
  );
  move('light.power', [1, 0.6], 'power2.out');
};

export const World = props => (
  <Robot
    {...props}
    rig={rigs['0356']}
    dance={dance}
    tints={['#ffc03a', '#ff2f8f']}
  />
);
