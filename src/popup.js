// @ts-check

import { parseVideoInput } from './video/url.js';

const form = /** @type {HTMLFormElement} */ (document.getElementById('popup-form'));
const input = /** @type {HTMLInputElement} */ (document.getElementById('video-input'));
const submit = /** @type {HTMLButtonElement} */ (document.getElementById('open-study'));
const errorOutput = /** @type {HTMLElement} */ (document.getElementById('link-error'));
let userEdited = false;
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

input.addEventListener('input', () => {
  userEdited = true;
  showError('');
});

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (isSubmitting) return;
  userEdited = true;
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

async function prefill() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true }).catch(() => []);
  const value = tab?.url;
  if (userEdited || !value) return;

  const current = parseVideoInput(value);
  if (!current.ok) return;

  const stored = await chrome.storage.local.get('elis:lastSubmittedInput').catch(() => ({}));
  const lastInput = stored['elis:lastSubmittedInput'];
  const lastVideo = typeof lastInput === 'string' ? parseVideoInput(lastInput) : undefined;
  if (userEdited || (lastVideo?.ok && lastVideo.videoId === current.videoId)) return;

  input.value = value;
  if (document.activeElement === input) input.select();
}

void prefill();
