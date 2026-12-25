import { isEmail } from './format';
import { getState, setState } from './storage';
import { showToast } from './toast';

document.querySelectorAll('.js-subscribe-form').forEach(formRef => {
  const inputRef = formRef.elements.email;
  const errorRef = formRef.querySelector('.js-subscribe-error');

  const setError = text => {
    errorRef.textContent = text;
    inputRef.setAttribute('aria-invalid', String(Boolean(text)));
  };

  inputRef.addEventListener('input', () => setError(''));

  formRef.addEventListener('submit', event => {
    event.preventDefault();
    if (!isEmail(inputRef.value)) {
      setError('Enter a valid email, like name@example.com');
      return;
    }

    const email = inputRef.value.trim().toLowerCase();
    const { subscribed } = getState();
    if (!subscribed.includes(email)) {
      setState({ subscribed: [...subscribed, email] });
    }
    formRef.reset();
    showToast('Demo: your email is saved in this browser only');
  });
});
