/*
 * Кожна ілюстрація «How It Works» розповідає свою історію, доки її видно; рух
 * описано в css/how-it-works-animation.css. Поза екраном історія стоїть.
 */
const imageRefs = document.querySelectorAll('.js-how-it-works-image');

if (imageRefs.length) {
  const observer = new IntersectionObserver(
    entries =>
      entries.forEach(({ target, isIntersecting }) =>
        target.classList.toggle('is-running', isIntersecting)
      ),
    { threshold: 0.4 }
  );
  imageRefs.forEach(imageRef => observer.observe(imageRef));
}
