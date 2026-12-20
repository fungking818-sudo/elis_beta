// @ts-check

import { parseVideoInput } from './video/url.js';

const form = /** @type {HTMLFormElement} */ (document.getElementById('popup-form'));
const input = /** @type {HTMLInputElement} */ (document.getElementById('video-input'));
const submit = /** @type {HTMLButtonElement} */ (document.getElementById('open-study'));
const errorOutput = /** @type {HTMLElement} */ (document.getElementById('link-error'));
let isSubmitting = false;
let usedManualInput = false;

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

/** @param {string} rawInput */
async function openStudy(rawInput) {
  if (isSubmitting) return;
  isSubmitting = true;
  submit.disabled = true;
  showError('');
  let message = 'Could not open Elis 0.2. Please try again.';
  try {
    const response = await chrome.runtime.sendMessage({ type: 'elis:open-study', rawInput });
    if (response?.ok) {
      input.value = '';
      window.close();
      return;
    }
    message = response?.message ?? message;
  } catch {
    // Keep the form available if the worker could not receive the message.
  }
  isSubmitting = false;
  submit.disabled = false;
  showError(message);
}

async function openCurrentVideo() {
  let url;
  try {
    const [currentTab] = await chrome.tabs.query({ active: true, currentWindow: true });
    url = currentTab?.url;
  } catch {
    return;
  }
  if (usedManualInput || input.value || typeof url !== 'string' || !parseVideoInput(url).ok) return;
  await openStudy(url);
}

input.addEventListener('input', () => {
  usedManualInput = true;
  showError('');
});

form.addEventListener('submit', (event) => {
  event.preventDefault();
  usedManualInput = true;
  void openStudy(input.value);
});

void openCurrentVideo();
