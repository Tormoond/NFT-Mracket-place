# NFT Marketplace

Vite + HTML partials + чистий CSS + чистий JavaScript.

## Команди

```bash
npm install       # встановити залежності
npm run dev       # локальний сервер розробки
npm run build     # збірка в dist/
npm run preview   # перегляд зібраної версії
```

Архітектура проєкту та правила іменування описані в
[structure.md](./structure.md).

## Кольори

Палітра лежить у `src/css/utils/variables.css`: три основні кольори
(`--background`, `--cards-color`, `--main`) й один акцент (`--accent`). Решта
відтінків змішується з них через `color-mix()`.

Окремо, прямо у файлах, кольори мають `img/favicon.svg`, ілюстрації
`img/how-it-works/`, фото `*-dawn.webp` і `theme-color` у
`partials/head-links.html`. Преміальні картки мають власні кольори під картину,
див. нижче.

## Анімації

Усі анімації вмикає й вимикає перемикач у шапці. Вибір зберігається в браузері,
а доки його немає, діє системне налаштування «зменшити рух».

Вимкнений стан — це клас `is-still` на `<html>`. Анімації в CSS зупиняє за ним
одне правило в `src/css/base/common.css`, тож нові вимикатимуться самі. У JS
питайте `isMotionOn()` або підпишіться через `watchMotion()` із
`src/js/motion.js`.

- `src/css/base/animation.css` і `src/js/reveal-animation.js`: поява заголовків
  по словах і тексту під час прокручування. Що саме анімується, задають списки
  `TITLES` і `BLOCKS`.
- `src/css/hero.css` і `src/js/hero-animation.js`: поява hero, лічильники.
- `src/js/tilt.js`: нахил картки за курсором, у hero і на преміальних картках.
- `src/js/hero-scene.js` (Three.js + GSAP) і `src/js/hero-scene-shaders.js`:
  фото в hero оживає. Картина розрізана на шари `img/hero/hero-layer-*.webp`, що
  стоять на різній глибині; для іншої картини потрібні свої шари.
  `src/js/hero-scene-animation.js` вантажить сцену після сторінки.
- `src/css/home-content.css` і `src/js/hero-cover-animation.js`: друга секція
  наїжджає на закріплений hero.

Коли браузер не має WebGL (наприклад, у ньому вимкнено апаратне прискорення),
замість сцен Three.js грають їхні записи: `img/hero/hero-live.mp4` і
`img/premium/<id>.mp4`, див. `src/js/scene-recording.js`. Змінили сцену —
оновіть і запис або видаліть файл: тоді фото просто повільно наближатиметься.

## Преміальні картки

Дев'ять робіт, фото яких оживають: три на головній (секція `#discover`) і всі на
сторінці `src/premium.html`.

- `src/js/data.js`, масив `premium`: які роботи, у якому порядку, з якою іконкою
  й заголовком. Опис береться із самої роботи.
- `src/js/premium-list-handler.js`, `HOME_IDS`: які три стоять на головній.
- `src/css/base/premium-cards.css`: оформлення картки, клас `premium-<id>`.
  `src/css/premium.css`: сторінка й риси опису.
- `src/js/premium-world-<id>.js`: анімація однієї роботи (Three.js + GSAP). Шари
  її картини лежать у `src/img/premium/`.
- `src/js/premium-animation.js` запускає сцени, коли картка наближається до
  екрана. `premium-scene.js` малює всі картки одним WebGL, `premium-stage.js` і
  `premium-shaders.js` — інструменти, з яких складено світи.

Щоб додати роботу:

1. Розріжте картину 660×590 на шари й покладіть у `src/img/premium/`.
2. Створіть `premium-world-<id>.js` за зразком сусідніх: він експортує `images`
   і `createWorld`, де `act` — те, що картка робить під курсором.
3. Опишіть кольори в `.premium-<id>`.
4. Додайте рядок у масив `premium`, а іконку 64×64 — у `src/img/icons.svg`.

## Переходи

Їх малює сам браузер (View Transitions), без бібліотек. Браузер, який цього не
вміє, просто перемикає все одразу.

- `src/css/base/transition.css`: вигляд і швидкість. Для переходів між
  сторінками це `--page-time` і `--page-ease`, для карток і рядків — тривалості
  наприкінці файла.
- `src/js/page-transition-animation.js`: що перелітає між сторінками. Картинку
  роботи позначає `data-nft="id"`, аватар — `data-artist="id"`.
- `src/js/transition.js`: `updateWithTransition()` для змін усередині сторінки
  (вкладки, пошук, фільтри). Картка чи рядок перелітає на нове місце, якщо має
  власне ім'я у `style="--item: …"`.
- `vite.config.js`: перший кадр чекає на `main.js`, бо списки малює він.

## Картинки

Нову роботу з `img/nft/` (660px) треба покласти ще й у `img/nft/small/` (330px),
а новий аватар у `img/avatars/` — у `small/` (72px) і `medium/` (120px).
