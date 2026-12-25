import {
  Bone,
  BufferGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  MathUtils,
  Matrix4,
  Quaternion,
  ShaderMaterial,
  Skeleton,
  SkinnedMesh,
  Uint16BufferAttribute,
  Vector3,
} from 'three';
import { CAMERA_Z, PHOTO } from './premium-stage';

/*
 * Танцівник: вирізані з картини частини натягнуто на скелет. Руки, тулуб і
 * голова повертаються від суглоба до суглоба, а ноги тягнуться до стоп самі:
 * досить сказати, де стоїть стопа й де таз. Доки поза звична (wake = 0),
 * фігура збігається з картиною.
 */
const CENTER = { x: PHOTO.width / 2, y: PHOTO.height / 2 };
const CELL = 13; // крок сітки, пікселів картини
const DRAW_ORDER = ['legL', 'legR', 'body', 'armL', 'armR'];
const SIDES = ['L', 'R'];
// Куди згинаються коліна: трохи вбік, а більше до глядача
const KNEE = { side: 0.55, front: 0.83 };
const MAX_STRETCH = 1.04;

const { smoothstep, lerp, degToRad, radToDeg } = MathUtils;
const flip = side => (side === 'L' ? -1 : 1);

/** Точка картини → точка фігури. */
const place = ([x, y], z = 0) => new Vector3(x - CENTER.x, CENTER.y - y, z);

/** Кут кістки в градусах: 0 — донизу, 90 — убік від тіла, 180 — догори. */
const getAngle = (from, to, side) =>
  radToDeg(Math.atan2((to[0] - from[0]) * flip(side), to[1] - from[1]));

/** Поза з картини. Танець міняє ці числа, а нулі означають «як на картині». */
export const createPose = rig => {
  const createArm = side => {
    const { shoulder, elbow, wrist } = rig[`arm${side}`];
    const raise = getAngle(shoulder, elbow, side);
    return {
      raise, // плече: 0 — униз, 90 — убік, 180 — угору
      bend:
        MathUtils.euclideanModulo(
          getAngle(elbow, wrist, side) - raise + 180,
          360
        ) - 180, // лікоть: + далі в той самий бік
      hand: 0, // кисть
      reach: 0, // уся рука до глядача
      fold: 0, // передпліччя до глядача
    };
  };
  const createFoot = () => ({ x: 0, y: 0, tilt: 0 });

  return {
    // Уся фігура: зсув, стрибок, наближення, нахил довкола стоп, оберт
    figure: { x: 0, y: 0, z: 0, lean: 0, spin: 0 },
    // Таз рухається над стопами, які стоять на місці
    hips: { x: 0, y: 0, tilt: 0, turn: 0 },
    chest: { x: 0, tilt: 0, turn: 0 },
    head: { x: 0, tilt: 0, turn: 0 },
    armL: createArm('L'),
    armR: createArm('R'),
    footL: createFoot(),
    footR: createFoot(),
    // Кути променів, їхня сила й хвиля світла по підлозі
    light: { left: 20, right: -20, power: 0.6, ring: 1 },
  };
};

const vertexShader = /* glsl */ `
  #include <skinning_pars_vertex>
  varying vec2 vUv;
  varying float vHeight;

  void main() {
    vUv = uv;
    vHeight = position.y;
    #include <skinbase_vertex>
    #include <begin_vertex>
    #include <skinning_vertex>
    #include <project_vertex>
  }
`;

const fragmentShader = /* glsl */ `
  uniform sampler2D uMap;
  uniform vec3 uTint;
  uniform float uPower;
  varying vec2 vUv;
  varying float vHeight;

  void main() {
    vec4 color = texture2D(uMap, vUv, -0.6);
    // Прожектори підсвічують танцівника зверху
    float top = smoothstep(-260.0, 260.0, vHeight);
    color.rgb *= 1.0 + uPower * mix(0.05, 0.4, top) * uTint;
    gl_FragColor = color;
  }
`;

/** Сітка однієї частини; getSkin каже, які дві кістки ведуть точку. */
const addPart = (rig, name, getSkin, buffers) => {
  const { positions, uvs, bones, weights, indices } = buffers;
  const [left, top, width, height, shift] = rig.parts[name];
  const columns = Math.ceil(width / CELL);
  const rows = Math.ceil(height / CELL);
  const first = positions.length / 3;

  for (let row = 0; row <= rows; row += 1) {
    for (let column = 0; column <= columns; column += 1) {
      const x = (width * column) / columns;
      const y = (height * row) / rows;
      const { from, to, mix, depth } = getSkin(left + x, top + y);
      // Опукла частина стоїть ближче, тож зменшуємо її, щоб збігалася з фото
      const point = place([left + x, top + y]).multiplyScalar(
        (CAMERA_Z - depth) / CAMERA_Z
      );
      positions.push(point.x, point.y, depth);
      uvs.push((shift + x) / rig.atlas[0], y / rig.atlas[1]);
      bones.push(from, to, 0, 0);
      weights.push(1 - mix, mix, 0, 0);

      if (row < rows && column < columns) {
        const a = first + row * (columns + 1) + column;
        const b = a + columns + 1;
        indices.push(a, b, a + 1, b, b + 1, a + 1);
      }
    }
  }
};

/** Опуклість: найбільша на осі частини, нуль на її краю. */
const bulge = (distance, radius, depth) =>
  depth * Math.sqrt(Math.max(1 - (distance / radius) ** 2, 0));

/** Кінцівка: три кістки поспіль, що плавно переходять одна в одну. */
const createLimbSkin = (joints, names, softness, root) => {
  const [start, middle, end] = joints.map(joint => place(joint));
  const upper = middle.clone().sub(start).normalize();
  const lower = end.clone().sub(middle).normalize();
  const across = upper.clone().add(lower).normalize();

  return (x, y) => {
    const point = place([x, y]);
    const along = point.clone().sub(middle).dot(across);
    const afterEnd = point.clone().sub(end).dot(lower);
    const [base, axis] = along < 0 ? [start, upper] : [middle, lower];
    const offset = point.clone().sub(base);
    const distance = Math.abs(offset.x * axis.y - offset.y * axis.x);
    const depth = bulge(distance, 45, 10);

    if (afterEnd > -softness.end) {
      const mix = smoothstep(afterEnd, -softness.end, softness.end);
      return { from: names[1], to: names[2], mix, depth };
    }
    if (along > -softness.middle || root === undefined) {
      const mix = smoothstep(along, -softness.middle, softness.middle);
      return { from: names[0], to: names[1], mix, depth };
    }
    // Стегно виростає з таза: угорі рухається разом із ним
    const mix = smoothstep(point.clone().sub(start).dot(upper), 0, 46);
    return { from: root, to: names[0], mix, depth };
  };
};

const createBodySkin = (rig, order) => (x, y) => {
  const { neck, pelvis, chest, head } = rig;
  const isHead = x > neck.left && x < neck.right && y < neck.from;
  if (isHead) {
    return {
      from: order.chest,
      to: order.head,
      mix: 1 - smoothstep(y, neck.to, neck.from),
      depth: bulge(x - head[0], 42, 26),
    };
  }
  return {
    from: order.pelvis,
    to: order.chest,
    mix: 1 - smoothstep(y, chest[1] - 25, pelvis[1]),
    depth: bulge(x - chest[0], 110, 26),
  };
};

const createLeg = ({ hip, knee, ankle }) => {
  const [start, middle, end] = [hip, knee, ankle].map(joint => place(joint));
  const thigh = middle.clone().sub(start);
  const shin = end.clone().sub(middle);
  // Куди від прямої «таз — стопа» відходить коліно на картині
  const line = end.clone().sub(start).normalize();
  const bend = thigh.clone().addScaledVector(line, -thigh.dot(line));
  return {
    bend: bend.normalize(),
    hip: start,
    ankle: end,
    thigh: thigh.clone().normalize(),
    shin: shin.clone().normalize(),
    upper: thigh.length(),
    lower: shin.length(),
  };
};

/**
 * @param {object} rig будова з live-robot-rigs.js
 * @param {import('three').Texture} texture вирізані частини
 * @param {object} options scale — розмір у танці: менша фігура має куди
 * стрибати й махати; tint — колір прожекторів
 */
export const createFigure = (rig, texture, { scale, tint }) => {
  // Кістки: руки тримаються за тулуб, стопи й коліна рахує applyLeg
  const bones = {};
  const spots = {};
  const addBone = (name, spot, parent) => {
    const bone = new Bone();
    bone.position.copy(place(spot));
    if (parent) bone.position.sub(place(spots[parent]));
    bones[name] = bone;
    spots[name] = spot;
    if (parent) bones[parent].add(bone);
  };
  addBone('pelvis', rig.pelvis);
  addBone('chest', rig.chest, 'pelvis');
  addBone('head', rig.head, 'chest');
  SIDES.forEach(side => {
    const arm = rig[`arm${side}`];
    const leg = rig[`leg${side}`];
    addBone(`shoulder${side}`, arm.shoulder, 'chest');
    addBone(`elbow${side}`, arm.elbow, `shoulder${side}`);
    addBone(`hand${side}`, arm.wrist, `elbow${side}`);
    addBone(`thigh${side}`, leg.hip);
    addBone(`shin${side}`, leg.knee);
    addBone(`foot${side}`, leg.ankle);
  });
  const names = Object.keys(bones);
  const order = Object.fromEntries(names.map((name, index) => [name, index]));

  const buffers = {
    positions: [],
    uvs: [],
    bones: [],
    weights: [],
    indices: [],
  };
  const skins = { body: createBodySkin(rig, order) };
  SIDES.forEach(side => {
    const arm = rig[`arm${side}`];
    const leg = rig[`leg${side}`];
    skins[`arm${side}`] = createLimbSkin(
      [arm.shoulder, arm.elbow, arm.wrist],
      ['shoulder', 'elbow', 'hand'].map(name => order[name + side]),
      { middle: 20, end: 9 }
    );
    skins[`leg${side}`] = createLimbSkin(
      [leg.hip, leg.knee, leg.ankle],
      ['thigh', 'shin', 'foot'].map(name => order[name + side]),
      { middle: 26, end: 10 },
      order.pelvis
    );
  });
  DRAW_ORDER.forEach(name => addPart(rig, name, skins[name], buffers));

  const geometry = new BufferGeometry();
  geometry.setAttribute(
    'position',
    new Float32BufferAttribute(buffers.positions, 3)
  );
  geometry.setAttribute('uv', new Float32BufferAttribute(buffers.uvs, 2));
  geometry.setAttribute(
    'skinIndex',
    new Uint16BufferAttribute(buffers.bones, 4)
  );
  geometry.setAttribute(
    'skinWeight',
    new Float32BufferAttribute(buffers.weights, 4)
  );
  geometry.setIndex(buffers.indices);

  const material = new ShaderMaterial({
    uniforms: {
      uMap: { value: texture },
      uTint: { value: tint },
      uPower: { value: 0 },
    },
    vertexShader,
    fragmentShader,
    side: DoubleSide,
    transparent: true,
    premultipliedAlpha: true,
    depthTest: false,
    depthWrite: false,
  });
  const mesh = new SkinnedMesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 1;
  names.forEach(name => bones[name].parent ?? mesh.add(bones[name]));
  mesh.updateMatrixWorld(true);
  const skeleton = new Skeleton(names.map(name => bones[name]));
  mesh.bind(skeleton);

  // Фігура нахиляється й крутиться довкола місця, де стоїть
  const floor = place([
    (rig.legL.sole[0] + rig.legR.sole[0]) / 2,
    Math.max(rig.legL.sole[1], rig.legR.sole[1]),
  ]);
  const root = new Group();
  mesh.position.copy(floor).negate();
  root.add(mesh);

  const rest = createPose(rig);
  const restPelvis = place(rig.pelvis);
  const restChest = bones.chest.position.clone();
  const restHead = bones.head.position.clone();
  const legs = { L: createLeg(rig.legL), R: createLeg(rig.legR) };
  const toStage = new Matrix4();
  const turn = new Quaternion();
  const hip = new Vector3();
  const line = new Vector3();
  const pole = new Vector3();
  const knee = new Vector3();

  const applyLeg = (side, foot, wake) => {
    const leg = legs[side];
    const { upper, lower } = leg;
    const ankle = bones[`foot${side}`].position;

    hip
      .copy(leg.hip)
      .sub(restPelvis)
      .applyQuaternion(bones.pelvis.quaternion)
      .add(bones.pelvis.position);
    ankle.set(
      leg.ankle.x + foot.x * wake,
      leg.ankle.y + foot.y * wake,
      leg.ankle.z
    );
    line.copy(ankle).sub(hip);

    // Зависоко стрибнув — стопа відривається від підлоги
    const reach = Math.min(line.length(), (upper + lower) * MAX_STRETCH);
    line.normalize();
    ankle.copy(hip).addScaledVector(line, reach);

    const stretch = Math.max(reach / (upper + lower), 1);
    const [thigh, shin] = [upper * stretch, lower * stretch];
    const along = (thigh ** 2 - shin ** 2 + reach ** 2) / (2 * reach);
    const away = Math.sqrt(Math.max(thigh ** 2 - along ** 2, 0));
    pole
      .copy(leg.bend)
      .lerp(knee.set(flip(side) * KNEE.side, 0, KNEE.front), wake);
    pole.addScaledVector(line, -pole.dot(line)).normalize();
    knee.copy(hip).addScaledVector(line, along).addScaledVector(pole, away);

    bones[`thigh${side}`].position.copy(hip);
    bones[`shin${side}`].position.copy(knee);
    bones[`thigh${side}`].quaternion.setFromUnitVectors(
      leg.thigh,
      line.copy(knee).sub(hip).normalize()
    );
    bones[`shin${side}`].quaternion.setFromUnitVectors(
      leg.shin,
      line.copy(ankle).sub(knee).normalize()
    );
    bones[`foot${side}`].rotation.z = -degToRad(foot.tilt * wake);
  };

  const applyArm = (side, arm, wake) => {
    const restArm = rest[`arm${side}`];
    const rotate = (name, degrees, forward = 0) =>
      bones[name + side].rotation.set(
        -degToRad(forward * wake),
        0,
        degToRad(degrees * wake) * flip(side),
        'ZXY'
      );
    rotate('shoulder', arm.raise - restArm.raise, arm.reach);
    rotate('elbow', arm.bend - restArm.bend, arm.fold);
    rotate('hand', arm.hand);
  };

  const apply = (pose, wake) => {
    const { figure, hips, chest, head, light } = pose;
    const size = lerp(1, scale, wake);
    const angle = value => degToRad(value * wake);

    // Фігура пласка, тож в оберті не даємо їй стати ребром до глядача
    const facing = Math.cos(angle(figure.spin));
    const width = Math.max(Math.abs(facing), 0.35) * (facing < 0 ? -1 : 1);
    root.scale.set(size * width, size, size);
    root.position.set(
      floor.x + figure.x * wake,
      floor.y + figure.y * wake,
      figure.z * wake
    );
    root.rotation.z = -angle(figure.lean);

    bones.pelvis.position.set(
      restPelvis.x + hips.x * wake,
      restPelvis.y + hips.y * wake,
      0
    );
    turn.setFromAxisAngle(pole.set(0, 1, 0), angle(hips.turn));
    bones.pelvis.quaternion
      .setFromAxisAngle(pole.set(0, 0, 1), -angle(hips.tilt))
      .multiply(turn);
    bones.chest.position.set(
      restChest.x + chest.x * wake,
      restChest.y,
      restChest.z
    );
    bones.chest.rotation.set(0, angle(chest.turn), -angle(chest.tilt), 'ZYX');
    bones.head.position.set(restHead.x + head.x * wake, restHead.y, restHead.z);
    bones.head.rotation.set(0, angle(head.turn), -angle(head.tilt), 'ZYX');

    SIDES.forEach(side => {
      applyArm(side, pose[`arm${side}`], wake);
      applyLeg(side, pose[`foot${side}`], wake);
    });
    material.uniforms.uPower.value = light.power * wake;
  };

  /**
   * Де на картині стопи: x та висота над підлогою для кожної. Повертає рядок
   * картини, на якому під ними лежить підлога.
   */
  const getFeet = target => {
    root.updateMatrix();
    mesh.updateMatrix();
    toStage.multiplyMatrices(root.matrix, mesh.matrix);
    const zoom = CAMERA_Z / (CAMERA_Z - root.position.z);
    const read = side => {
      const { ankle } = legs[side];
      const { position } = bones[`foot${side}`];
      const sole = place(rig[`leg${side}`].sole);
      line.copy(position).add(sole).sub(ankle).applyMatrix4(toStage);
      return [line.x * zoom + CENTER.x, Math.max(line.y - floor.y, 0)];
    };
    target.set(...read('L'), ...read('R'));
    return CENTER.y - floor.y * zoom;
  };

  const dispose = () => {
    geometry.dispose();
    material.dispose();
    skeleton.dispose();
  };

  return { root, apply, getFeet, dispose };
};
