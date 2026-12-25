import { defineConfig } from 'vite';
import glob from 'glob';
import injectHTML from 'vite-plugin-html-inject';
import FullReload from 'vite-plugin-full-reload';

// npm run dev відкриває сайт саме в Google Chrome, а не в браузері за замовчуванням
process.env.BROWSER = 'chrome';

/**
 * Перший кадр сторінки чекає на main.js, який малює списки. Інакше перехід між
 * сторінками показав би порожнє місце й не знав би, куди летіти картинці.
 */
const renderAfterScript = () => ({
  name: 'render-after-script',
  transformIndexHtml: {
    order: 'post',
    handler: html => {
      let script = '';
      const page = html.replace(
        /<script type="module"([^>]*\/main[^>]*)><\/script>/,
        (tag, attributes) => {
          script = `<script type="module" blocking="render"${attributes}></script>`;
          return '';
        }
      );
      return page.replace('</head>', `${script}\n</head>`);
    },
  },
});

/**
 * У dev-режимі import.meta.glob робить окремий запит на кожну картинку, а їх
 * понад 140. Адреси файлів там і так відомі, тож сторінка не чекає на запити.
 */
const directImageUrls = () => ({
  name: 'direct-image-urls',
  apply: 'serve',
  enforce: 'pre',
  transform(code, id) {
    if (!id.endsWith('/js/images.js')) return null;
    return code.replace(
      /import\.meta\.glob\([^)]*\)/g,
      'new Proxy({}, { get: (_, path) => new URL(path, import.meta.url).href })'
    );
  },
});

/**
 * Коли в dev-режимі натиснути «Назад», браузер бере сторінку з пам'яті, а Vite
 * бачить розірване з'єднання й перезавантажує її посеред переходу. Нехай
 * натомість просто під'єднається знову.
 */
const reconnectAfterBack = () => ({
  name: 'reconnect-after-back',
  apply: 'serve',
  transform(code, id) {
    if (!id.endsWith('/vite/dist/client/client.mjs')) return null;
    return `${code.replace(
      'if (wasClean)',
      `if (isRestored) {
          isRestored = false;
          setupWebSocket(protocol, hostAndPath);
          return;
        }
        if (wasClean)`
    )}
    let isRestored = false;
    addEventListener('pageshow', event => { isRestored = event.persisted; });`;
  },
});

export default defineConfig(({ command }) => {
  return {
    define: {
      [command === 'serve' ? 'global' : '_global']: {},
    },
    root: 'src',
    // Живі картки написано на JSX
    esbuild: { jsx: 'automatic' },
    // Ці бібліотеки вантажаться не одразу. Якщо не назвати їх наперед,
    // dev-сервер знайде їх посеред роботи й перезавантажить сторінку.
    optimizeDeps: {
      include: [
        '@gsap/react',
        '@react-three/fiber',
        'gsap',
        'react',
        'react/jsx-dev-runtime',
        'three',
      ],
    },
    server: {
      open: true,
    },
    build: {
      sourcemap: true,
      // Дрібні картинки лишаємо файлами, а не вшиваємо в JS і CSS як base64
      assetsInlineLimit: 0,
      // Three.js і React лежать в окремих файлах і вантажаться, коли треба
      chunkSizeWarningLimit: 700,
      rollupOptions: {
        input: glob.sync('./src/*.html'),
        output: {
          manualChunks(id) {
            // React потрібен лише живим карткам каталогу
            const isShared = /node_modules\/(three|gsap)\//.test(id);
            if (id.includes('node_modules')) {
              return isShared ? 'vendor' : 'react';
            }
          },
          entryFileNames: 'commonHelpers.js',
        },
      },
      outDir: '../dist',
    },
    plugins: [
      injectHTML(),
      FullReload(['./src/**/**.html']),
      renderAfterScript(),
      directImageUrls(),
      reconnectAfterBack(),
    ],
  };
});
