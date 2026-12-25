import { Robot } from './live-robot';
import { rigs } from './live-robot-rigs';

export const images = {
  back: new URL('../img/live/dancing-robot-0024-back.webp', import.meta.url)
    .href,
  parts: new URL('../img/live/dancing-robot-0024-parts.webp', import.meta.url)
    .href,
};

/** Робот: різкі рухи, після кожного все завмирає. 14 ударів. */
const dance = (move, { pulse }) => {
  const pop = 'back.out(1.7)';
  // Передпліччя стрілками годинника: одне вгору, друге вниз; наприкінці — помпа
  move(
    'armL.raise',
    [84, 84, 84, 84, 25, 25, 84, 84, 110, 60, 60, 60, 60, 84],
    pop
  );
  move(
    'armL.bend',
    [90, -88, -88, 90, 60, -95, -95, 0, 0, 100, -100, 100, -100, 90],
    pop
  );
  move(
    'armR.raise',
    [84, 84, 84, 84, 84, 25, 25, 84, 110, 60, 60, 60, 60, 84],
    pop
  );
  move(
    'armR.bend',
    [-88, 90, 90, -88, 90, 60, -95, 0, 0, -100, 100, -100, 100, -88],
    pop
  );
  move('armL.hand', [0, 25, -25, 0, 25, -25, 0, 25, -25, 0, 20, 0, 20, 0], pop);
  move('armR.hand', [25, 0, 0, -25, 0, 25, -25, 0, 25, -25, 0, 20, 0, 20], pop);
  move(
    'head.turn',
    [-35, 35, 35, -35, 0, -35, 35, 0, 0, -30, 30, -30, 30, 0],
    pop
  );
  move('head.tilt', [0, 0, 14, 0, -14, 0, 0, 12, -12, 0, 0, 0, 0, 0], pop);
  move('head.x', [0, 0, 8, 8, -8, -8, 0, 0, 0, 0, 0, 0, 0, 0], pop);
  move(
    'chest.turn',
    [22, -22, -22, 22, 0, 22, -22, 0, 0, 20, -20, 20, -20, 0],
    pop
  );
  move('chest.x', [0, 0, 0, 0, -10, 10, -10, 10, 0, 0, 0, 0, 0, 0], pop);
  move(
    'hips.y',
    [-6, -22, -6, -22, -6, -22, -30, -12, -34, -14, -30, -14, -30, -6],
    pop
  );
  move(
    'hips.x',
    [-14, 14, 14, -14, 0, -14, 14, 0, 0, 18, -18, 18, -18, 0],
    pop
  );
  move('hips.tilt', [4, -4, -4, 4, 0, 4, -4, 0, 0, -5, 5, -5, 5, 0], pop);
  move('footL.y', [0, 0, 0, 0, 0, 0, 0, 22, 0, 0, 14, 0, 14, 0], pop);
  move('footR.y', [0, 0, 0, 0, 0, 0, 0, 0, 0, 14, 0, 14, 0, 0], pop);
  move(
    'light.left',
    [10, 34, 34, 10, 22, 10, 34, 22, 22, 34, 10, 34, 10, 10],
    pop
  );
  move(
    'light.right',
    [-34, -10, -10, -34, -22, -34, -10, -22, -22, -10, -34, -10, -34, -34],
    pop
  );
  move('light.power', [1, 0.45], 'power2.out');
  pulse(7.3 / 14); // присів після «літака»
};

export const World = props => (
  <Robot
    {...props}
    rig={rigs['0024']}
    dance={dance}
    tints={['#ff4fa3', '#35e0d0']}
  />
);
