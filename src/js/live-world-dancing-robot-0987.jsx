import { Robot } from './live-robot';
import { rigs } from './live-robot-rigs';
import { LOOP_TIME } from './live-stage';

export const images = {
  back: new URL('../img/live/dancing-robot-0356-back.webp', import.meta.url)
    .href,
  parts: new URL('../img/live/dancing-robot-0356-parts.webp', import.meta.url)
    .href,
};

/** Чарльстон: шість викидів ніг, подвійний оберт і дві ефектні пози. */
const BEATS = 22;

/** Крок на обидва боки тричі поспіль, далі — оберт і пози. */
const phrase = (step, ending) => [...step, ...step, ...step, ...ending];

const dance = (move, { pulse, timeline, pose }) => {
  const kick = 'power2.inOut';
  // Ноги по черзі викидаються вбік, руки летять навпаки
  move(
    'footL.x',
    phrase([0, -72, 0, 0], [30, 30, 0, -30, -30, -30, -30, -30, -30, 0]),
    kick
  );
  move('footL.y', phrase([0, 80, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), kick);
  move(
    'footL.tilt',
    phrase([0, 38, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0, 0]),
    kick
  );
  move(
    'footR.x',
    phrase([0, 0, 0, 72], [-30, -30, 0, 30, 30, 30, 30, 30, 30, 0]),
    kick
  );
  move('footR.y', phrase([0, 0, 0, 80], [0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), kick);
  move(
    'footR.tilt',
    phrase([0, 0, 0, -38], [0, 0, 0, 0, 0, 0, 0, 0, 0, 0]),
    kick
  );
  move(
    'hips.y',
    phrase([-26, -6, -26, -6], [-34, 0, -4, -44, -48, -44, -30, -44, -48, -36]),
    kick
  );
  move(
    'hips.x',
    phrase([0, 22, 0, -22], [0, 0, 0, 14, 14, 14, 0, -14, -14, 0]),
    kick
  );
  move(
    'chest.tilt',
    phrase([0, 10, 0, -10], [0, 0, 0, -9, -9, -9, 0, 9, 9, 0]),
    kick
  );
  move(
    'armL.raise',
    phrase([60, 30, 60, 104], [60, 14, 14, 120, 124, 120, 60, 58, 58, 60]),
    kick
  );
  move(
    'armL.bend',
    phrase([60, 10, 60, 20], [60, -96, -96, 10, 10, 10, -60, -100, -100, 40]),
    kick
  );
  move(
    'armR.raise',
    phrase([60, 104, 60, 30], [60, 14, 14, 58, 58, 58, 60, 120, 124, 60]),
    kick
  );
  move(
    'armR.bend',
    phrase([60, 20, 60, 10], [60, -96, -96, -100, -100, -100, -60, 10, 10, 40]),
    kick
  );
  move(
    'head.tilt',
    phrase([0, -12, 0, 12], [0, 0, 0, 14, 14, 14, 0, -14, -14, 0]),
    kick
  );
  move(
    'figure.y',
    phrase([0, 0, 0, 0], [0, 26, 22, 0, 0, 0, 0, 0, 0, 0]),
    kick
  );
  // Два оберти: 720° — та сама поза, що й 0°, тож повертати назад не треба
  const beat = LOOP_TIME / BEATS;
  timeline.fromTo(
    pose.figure,
    { spin: 0 },
    {
      spin: 720,
      duration: beat * 3.2,
      ease: 'power2.inOut',
      immediateRender: false,
    },
    beat * 12.2
  );
  move('light.left', [8, 36, 8, 36, 8, 36, 24, 24, 40, 40, 10], kick);
  move(
    'light.right',
    [-36, -8, -36, -8, -36, -8, -24, -24, -10, -10, -40],
    kick
  );
  move('light.power', [0.6, 0.6, 0.6, 0.6, 0.6, 0.6, 0.8, 1, 1, 1, 0.7]);
  pulse(15.2 / BEATS); // приземлився після оберту
};

export const World = props => (
  <Robot
    {...props}
    rig={rigs['0356']}
    dance={dance}
    tints={['#ffc03a', '#ff2f8f']}
    isMirrored
  />
);
