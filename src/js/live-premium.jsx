import { useLayoutEffect, useMemo } from 'react';
import { Vector4 } from 'three';
import { LOOP_TIME, useWorldFrame } from './live-stage';
import { CAMERA_Z, createStage, PHOTO } from './premium-stage';

/*
 * Дев'ять робіт уже оживають у преміальних картках на головній. Той самий світ
 * premium-world-<id>.js грає і в їхніх звичайних картках каталогу.
 */
const MAX_PIXEL_RATIO = 2; // такий самий, як у live-stage.jsx
const REACH = { x: 105, y: 62 }; // хід камери, на який розраховано світи
const SWAY = { x: 16, y: 9 }; // як сильно вона гойдається сама
const viewport = new Vector4();

/** Розповідає шейдерам про рамку: у каталозі це просто все полотно. */
const setFrame = (uniforms, renderer) => {
  const { z: width, w: height } = renderer.getCurrentViewport(viewport);
  const scale = Math.max(width / PHOTO.width, height / PHOTO.height);

  uniforms.uSize.value.set(width, height);
  uniforms.uCenter.value.set(width / 2, height / 2);
  uniforms.uFrame.value.set(width / 2, height / 2);
  uniforms.uAspect.value = width / height;
  uniforms.uPixel.value =
    Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO) / scale;
  // Маленькій картці — зменшена копія картини, інакше рух рябить
  uniforms.uLod.value = Math.max(Math.ceil(-Math.log2(scale) - 0.75), 0);
};

const createPlayer = ({ createWorld }, textures, wake) => {
  const stage = createStage(textures);
  const { scene, clock, uniforms } = stage;
  const world = createWorld(stage);
  const sway = { x: 0, y: 0 };
  let action = null;
  let loopStart = -LOOP_TIME;

  /** Головна дія світу, раз на цикл. Довша йде швидше, щоб уміститися. */
  const act = () => {
    loopStart = clock.time();
    action?.progress(1);
    action = world.act();
    action.timeScale(Math.max(action.duration() / LOOP_TIME, 1));
    clock.add(action, loopStart);
  };

  // Розмір полотна й камеру видно лише під час малювання, тож питаємо перший шар
  const [firstMesh] = scene.children;
  firstMesh.onBeforeRender = (renderer, root, camera) => {
    setFrame(uniforms, renderer);
    uniforms.uView.value.set(
      -(camera.position.x + sway.x) / REACH.x,
      (camera.position.y + sway.y) / REACH.y
    );
  };

  return {
    scene,

    run(delta, time) {
      const angle = (time / LOOP_TIME) * Math.PI * 2;
      sway.x = Math.sin(angle) * SWAY.x * wake.value;
      sway.y = Math.sin(angle * 2) * SWAY.y * wake.value;
      // Поворот сцени — те саме, що відхід камери в протилежний бік
      scene.rotation.set(sway.y / CAMERA_Z, -sway.x / CAMERA_Z, 0);

      uniforms.uTime.value += delta * wake.value;
      uniforms.uWake.value = wake.value;
      clock.time(clock.time() + delta);
      world.update?.(delta, wake.value);
      const isLoopOver = clock.time() - loopStart >= LOOP_TIME;
      if (isLoopOver && wake.value > 0.5) act();
    },

    stop() {
      clock.kill();
      scene.traverse(({ geometry, material }) => {
        geometry?.dispose();
        material?.dispose();
      });
    },
  };
};

/**
 * Готує світ преміальної картки для рушія live-stage.jsx.
 * @param {object} world усе, що віддає файл premium-world-<id>.js
 */
export const createPremiumWorld =
  world =>
  ({ textures, wake }) => {
    const { scene, run, stop } = useMemo(
      () => createPlayer(world, textures, wake),
      []
    );
    useWorldFrame(run);
    useLayoutEffect(() => stop, []);
    return <primitive object={scene} />;
  };
