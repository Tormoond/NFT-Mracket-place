import { gsap } from 'gsap';
import {
  DataTexture,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  LinearFilter,
  LinearMipmapLinearFilter,
  MathUtils,
  Mesh,
  MirroredRepeatWrapping,
  PlaneGeometry,
  RepeatWrapping,
  Scene,
  ShaderMaterial,
  Texture,
  Vector2,
  Vector3,
  Vector4,
} from 'three';
import * as shaders from './premium-shaders';

/*
 * Конструктор, з якого складають світи premium-world-*.js. Картина розрізана
 * на шари; кожен стоїть на своїй глибині й збільшений так, щоб без руху сцена
 * точно збігалася з фото.
 */
export const PHOTO = { width: 660, height: 590 };
export const CAMERA_Z = 825;
const NOISE_SIZE = 128;

/** Точка картини → точка сцени на глибині z, що в кадрі лежить там само. */
export const toScene = (x, y, z) => {
  const scale = (CAMERA_Z - z) / CAMERA_Z;
  return new Vector3(
    (x - PHOTO.width / 2) * scale,
    (PHOTO.height / 2 - y) * scale,
    z
  );
};

/** Коливання від -1 до 1, що починається плавно, з нуля. */
export const swing = (target, property, duration) =>
  gsap
    .timeline()
    .to(target, { [property]: 1, duration: duration / 2, ease: 'sine.out' })
    .to(target, {
      [property]: -1,
      duration,
      ease: 'sine.inOut',
      repeat: -1,
      yoyo: true,
    });

/** Безшовний хмарний шум: чотири незалежні канали, по чотири октави. */
export const createNoise = () => {
  const data = new Uint8Array(NOISE_SIZE * NOISE_SIZE * 4);
  const smooth = value => value * value * (3 - 2 * value);

  for (let channel = 0; channel < 4; channel += 1) {
    const octaves = [4, 8, 16, 32].map((cells, index) => ({
      cells,
      weight: 0.5 ** (index + 1) / 0.9375,
      values: Float32Array.from({ length: cells * cells }, Math.random),
    }));

    for (let i = 0; i < NOISE_SIZE * NOISE_SIZE; i += 1) {
      let sum = 0;
      octaves.forEach(({ cells, weight, values }) => {
        const x = ((i % NOISE_SIZE) / NOISE_SIZE) * cells;
        const y = (Math.floor(i / NOISE_SIZE) / NOISE_SIZE) * cells;
        const [left, top] = [Math.floor(x), Math.floor(y)];
        const [right, bottom] = [(left + 1) % cells, (top + 1) % cells];
        const [mixX, mixY] = [smooth(x - left), smooth(y - top)];
        const pick = (column, row) => values[row * cells + column];
        sum +=
          weight *
          MathUtils.lerp(
            MathUtils.lerp(pick(left, top), pick(right, top), mixX),
            MathUtils.lerp(pick(left, bottom), pick(right, bottom), mixX),
            mixY
          );
      });
      // Розтягуємо контраст: сума октав тулиться до середини
      data[i * 4 + channel] =
        MathUtils.clamp((sum - 0.5) * 1.7 + 0.5, 0, 1) * 255;
    }
  }

  const texture = new DataTexture(data, NOISE_SIZE, NOISE_SIZE);
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
};

let noise;

const loadBitmap = async (url, shrink) => {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`No image: ${url}`);

  // Картинку розпаковує окремий потік, тож прокручування не смикається
  const options = {
    premultiplyAlpha: 'premultiply',
    colorSpaceConversion: 'none',
  };
  const bitmap = await createImageBitmap(await response.blob(), options);
  if (shrink === 1) return bitmap;

  const smallBitmap = await createImageBitmap(bitmap, {
    ...options,
    resizeWidth: Math.round(bitmap.width / shrink),
    resizeHeight: Math.round(bitmap.height / shrink),
    resizeQuality: 'high',
  });
  bitmap.close();
  return smallBitmap;
};

const loadTexture = async (url, shrink) => {
  const texture = new Texture(await loadBitmap(url, shrink));
  texture.flipY = false;
  // За краєм картини — її віддзеркалення: під час руху шарів краю не видно
  texture.wrapS = MirroredRepeatWrapping;
  texture.wrapT = MirroredRepeatWrapping;
  texture.needsUpdate = true;
  return texture;
};

/**
 * @param {object} images назва картинки → її адреса
 * @param {number} [shrink] у скільки разів зменшити: маленькій картці велика
 * картинка лише займала б відеопам'ять
 */
export const loadTextures = async (images, shrink = 1) =>
  Object.fromEntries(
    await Promise.all(
      Object.entries(images).map(async ([name, url]) => [
        name,
        await loadTexture(url, shrink),
      ])
    )
  );

/** Шматок картини як площина; z може бути функцією від y — тоді її вигнуто. */
const createPlane = ({ bounds, z, center, columns, rows }) => {
  const [left, top, right, bottom] = bounds;
  const getDepth = typeof z === 'function' ? z : () => z;
  const geometry = new PlaneGeometry(1, 1, columns, rows);
  const { position, uv } = geometry.attributes;
  const origin = toScene(center[0], center[1], getDepth(center[1]));

  for (let i = 0; i < position.count; i += 1) {
    const x = MathUtils.lerp(left, right, uv.getX(i));
    const y = MathUtils.lerp(bottom, top, uv.getY(i));
    const point = toScene(x, y, getDepth(y)).sub(origin);
    position.setXYZ(i, point.x, point.y, point.z);
  }

  return { geometry, origin };
};

/** Однакові фігурки з власними випадковими числами в атрибуті seed. */
export const createParticles = (count, shape = new PlaneGeometry(1, 1)) => {
  const geometry = new InstancedBufferGeometry();
  geometry.index = shape.index;
  geometry.setAttribute('position', shape.attributes.position);
  geometry.instanceCount = count;

  const seeds = Float32Array.from({ length: count * 4 }, Math.random);
  // Перше число розподілене рівномірно, щоб частинки не збивалися докупи
  for (let i = 0; i < count; i += 1) seeds[i * 4] = (i + 0.5) / count;
  geometry.setAttribute('seed', new InstancedBufferAttribute(seeds, 4));
  return geometry;
};

/** Порожня сцена з набором інструментів для світу. */
export const createStage = textures => {
  noise = noise ?? createNoise();

  const scene = new Scene();
  // Усі рухи світу; коли картки не видно, годинник стоїть
  const clock = gsap.timeline({ paused: true, autoRemoveChildren: true });
  const uniforms = {
    uNoise: { value: noise },
    uTime: { value: 0 },
    uWake: { value: 0 },
    uView: { value: new Vector2() },
    uCursor: { value: new Vector2(9999, 9999) },
    uSize: { value: new Vector2(1, 1) },
    uCenter: { value: new Vector2() },
    uFrame: { value: new Vector2() },
    uCorner: { value: new Vector4(1, 1, 1, 1) },
    uCut: { value: 0 },
    uBleed: { value: new Vector4() },
    uShade: { value: new Vector4() },
    uPixel: { value: 1 },
    uLod: { value: 0 },
    uAspect: { value: 1 },
  };
  let order = 0;

  /** Малюється поверх усього, що додали раніше. */
  const addMesh = (geometry, vertexShader, fragmentShader, own, parent) => {
    const material = new ShaderMaterial({
      uniforms: {
        ...uniforms,
        uMap: { value: null },
        uArea: { value: new Vector4() },
        uOrigin: { value: new Vector3() },
        ...own,
      },
      vertexShader,
      fragmentShader,
      transparent: true,
      premultipliedAlpha: true,
      depthTest: false,
      depthWrite: false,
    });
    const mesh = new Mesh(geometry, material);
    mesh.renderOrder = order;
    mesh.frustumCulled = false;
    order += 1;
    (parent ?? scene).add(mesh);
    return mesh;
  };

  /**
   * Шар картини або сяйво (тоді без image).
   * @param {object} options
   * @param {string} [options.image] назва текстури
   * @param {number[]} options.area де вона лежить на картині: x0, y0, x1, y1
   * @param {number[]} [options.bounds] що накриває площина, якщо не лише area
   * @param {number|Function} options.z глибина
   * @param {number[]} [options.center] точка, довкола якої шар обертається
   * @param {Mesh} [options.parent] шар, разом з яким цей рухається
   */
  const addLayer = ({
    image,
    area,
    bounds = area,
    z,
    center = [(bounds[0] + bounds[2]) / 2, (bounds[1] + bounds[3]) / 2],
    columns = 1,
    rows = typeof z === 'function' ? 16 : 1,
    parent,
    uniforms: own,
    vertex,
    fragment,
  }) => {
    const { geometry, origin } = createPlane({
      bounds,
      z,
      center,
      columns,
      rows,
    });
    const mesh = addMesh(
      geometry,
      shaders.createLayerVertex(vertex),
      shaders.createLayerFragment(fragment),
      {
        uMap: { value: textures[image] ?? null },
        uArea: { value: new Vector4(...area) },
        uOrigin: { value: origin },
        ...own,
      },
      parent
    );
    mesh.userData.origin = origin;
    mesh.position.copy(
      parent ? origin.clone().sub(parent.userData.origin) : origin
    );
    return mesh;
  };

  const addParticles = ({
    count,
    geometry = createParticles(count),
    image,
    side = 0,
    divide = 0,
    uniforms: own,
    vertex,
    fragment,
  }) =>
    addMesh(
      geometry,
      shaders.createParticleVertex(vertex),
      shaders.createParticleFragment(fragment),
      {
        uMap: { value: textures[image] ?? null },
        uSide: { value: side },
        uDivide: { value: divide },
        ...own,
      }
    );

  /** Зсуває шар від його місця на картині; x та y у пікселях картини. */
  const move = (mesh, x, y, z = 0) => {
    const { origin } = mesh.userData;
    const scale = (CAMERA_Z - origin.z) / CAMERA_Z;
    mesh.position.set(origin.x + x * scale, origin.y - y * scale, origin.z + z);
  };

  /** Нескінченне коливання, що спиняється разом зі сценою. */
  const addSwing = (target, property, duration) =>
    clock.add(swing(target, property, duration), 0);

  return {
    scene,
    clock,
    uniforms,
    textures,
    addMesh,
    addLayer,
    addParticles,
    addSwing,
    move,
  };
};
