// @ts-check

const form = /** @type {HTMLFormElement} */ (document.getElementById('popup-form'));
const input = /** @type {HTMLInputElement} */ (document.getElementById('video-input'));
const submit = /** @type {HTMLButtonElement} */ (document.getElementById('open-study'));
const errorOutput = /** @type {HTMLElement} */ (document.getElementById('link-error'));
let isSubmitting = false;

/** @param {string} message */
function showError(message) {
  errorOutput.textContent = message;
  errorOutput.hidden = !message;
  if (message) {
    input.setAttribute('aria-invalid', 'true');
    input.focus();
  } else {
    input.removeAttribute('aria-invalid');
  }
}

input.addEventListener('input', () => showError(''));

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (isSubmitting) return;
  isSubmitting = true;
  submit.disabled = true;
  showError('');
  try {
    const response = await chrome.runtime.sendMessage({ type: 'elis:open-study', rawInput: input.value });
    if (response?.ok) {
      input.value = '';
      window.close();
      return;
    }
    isSubmitting = false;
    submit.disabled = false;
    showError(response?.message ?? 'Chưa thể mở trang học Elis. Hãy thử lại.');
  } catch {
    isSubmitting = false;
    submit.disabled = false;
    showError('Chưa thể mở trang học Elis. Hãy thử lại.');
  }
});
