import { Robot } from './live-robot';
import { rigs } from './live-robot-rigs';

export const images = {
  back: new URL('../img/live/dancing-robot-0312-back.webp', import.meta.url)
    .href,
  parts: new URL('../img/live/dancing-robot-0312-parts.webp', import.meta.url)
    .href,
};

/** Хвиля: рух перетікає з однієї руки крізь тулуб у другу й назад. */
const STEPS = 28;
const END = 10; // шлях хвилі: 0 — ліва кисть, 5 — тулуб, 10 — права

/** Згин, що сягає height, коли хвиля доходить до місця peak. */
const wave = (peak, height, rest = 0) =>
  Array.from({ length: STEPS }, (_, index) => {
    const way = (index / STEPS) * 2 * END;
    const place = way <= END ? way : 2 * END - way;
    return rest + height * Math.max(1 - Math.abs(place - peak) / 2.2, 0);
  });

const dance = move => {
  const flow = 'none';
  move('armL.hand', wave(0.5, 60), flow);
  move('armL.bend', wave(2, -72, 8), flow);
  move('armL.raise', wave(3.3, 38, 84), flow);
  move('hips.y', wave(5, -40, -6), flow);
  move('armR.raise', wave(6.7, 38, 84), flow);
  move('armR.bend', wave(8, -72, 8), flow);
  move('armR.hand', wave(9.5, 60), flow);
  // Голова веде хвилю поглядом, тулуб гойдається за нею
  move('head.turn', [-22, 22]);
  move('head.x', [-6, 6]);
  move('head.tilt', [-8, 8]);
  move('hips.x', [-30, 30]);
  move('hips.tilt', [-6, 6]);
  move('chest.tilt', [7, -7]);
  move('chest.turn', [-10, 10]);
  // Носок відбиває такт з того боку, де хвилі немає
  move('footR.y', [0, 12, 0, 12, 0, 0, 0, 0, 0, 0, 0, 0, 0, 12]);
  move('footL.y', [0, 0, 0, 0, 0, 0, 12, 0, 12, 0, 12, 0, 0, 0]);
  move('light.left', [-6, 40]);
  move('light.right', [-40, 6]);
  move('light.power', [0.9, 0.55, 0.9, 0.55]);
};

export const World = props => (
  <Robot
    {...props}
    rig={rigs['0312']}
    dance={dance}
    tints={['#ffb23e', '#ff3fa0']}
  />
);
