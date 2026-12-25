import { LinearSRGBColorSpace, WebGLRenderer } from 'three';

/*
 * Полотна живих картин. Картки ділять один WebGL: він по черзі малює їхні
 * світи, а готовий кадр копіюємо на звичайне полотно картки. Окремий WebGL на
 * кожну з дев'яти коштував би забагато пам'яті. Велика картина на сторінці
 * одна, тож має власний і не витрачає сил на копіювання.
 */
let sharedRenderer;
const sharedSizes = new Set();

const createRenderer = onChange => {
  // Без WebGL або з програмним малюванням тут буде виняток — лишиться фото
  const renderer = new WebGLRenderer({
    alpha: true,
    depth: false,
    failIfMajorPerformanceCaveat: true,
  });
  // Кольори картин уже готові для екрана, перераховувати їх не треба
  renderer.outputColorSpace = LinearSRGBColorSpace;
  // Перевірка шейдерів змушує чекати на відеокарту; потрібна лише в розробці
  renderer.debug.checkShaderErrors = import.meta.env.DEV;
  renderer.setScissorTest(true);

  // Браузер може тимчасово забрати відеопам'ять, а потім повернути
  ['webglcontextlost', 'webglcontextrestored'].forEach(type =>
    renderer.domElement.addEventListener(type, onChange)
  );
  return renderer;
};

/**
 * @param {boolean} isSolo чи має картина власний WebGL
 * @param {() => void} onChange WebGL зник або повернувся
 */
export const createCanvas = (isSolo, onChange) => {
  if (!isSolo) sharedRenderer = sharedRenderer ?? createRenderer(onChange);
  const renderer = isSolo ? createRenderer(onChange) : sharedRenderer;
  const { domElement } = renderer;
  const canvasRef = isSolo ? domElement : document.createElement('canvas');
  const context = isSolo ? null : canvasRef.getContext('2d');
  const size = { width: 1, height: 1 };

  const setSize = (width, height) => {
    Object.assign(size, { width, height });
    if (isSolo) {
      renderer.setSize(width, height, false);
      return;
    }

    canvasRef.width = width;
    canvasRef.height = height;
    // Зміна розмірів скидає налаштування полотна
    context.globalCompositeOperation = 'copy';

    // Спільний WebGL має вмістити найбільшу з карток
    sharedSizes.add(size);
    const sizes = [...sharedSizes];
    renderer.setSize(
      Math.max(...sizes.map(item => item.width)),
      Math.max(...sizes.map(item => item.height)),
      false
    );
  };

  const render = (scene, camera) => {
    const { width, height } = size;
    renderer.setViewport(0, 0, width, height);
    renderer.setScissor(0, 0, width, height);
    renderer.render(scene, camera);
    context?.drawImage(
      domElement,
      0,
      domElement.height - height,
      width,
      height,
      0,
      0,
      width,
      height
    );
  };

  return {
    canvasRef,
    renderer,
    setSize,
    render,
    isLost: () => renderer.getContext().isContextLost(),
  };
};
