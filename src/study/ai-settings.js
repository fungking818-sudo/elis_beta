// @ts-check

/**
 * Compact UI controller for "Google AI (tùy chọn)" settings card (Đợt 2c.1).
 *
 * @param {{
 *   document: Document,
 *   gemini: ReturnType<import('../ai/gemini.js').createGeminiConnector>,
 * }} input
 */
export function createAiSettingsController({ document, gemini }) {
  const byId = (id) => document.getElementById(id);

  const toggleButton = /** @type {HTMLButtonElement | null} */ (byId('ai-settings-toggle'));
  const panel = byId('ai-settings-panel');
  const statusBadge = byId('ai-status-badge');
  const enableButton = /** @type {HTMLButtonElement | null} */ (byId('ai-enable-toggle'));
  const checkPermButton = /** @type {HTMLButtonElement | null} */ (byId('ai-check-permission'));
  const permStatusEl = byId('ai-permission-status');
  const keyInput = /** @type {HTMLInputElement | null} */ (byId('ai-api-key'));
  const saveKeyButton = /** @type {HTMLButtonElement | null} */ (byId('ai-save-key'));
  const clearKeyButton = /** @type {HTMLButtonElement | null} */ (byId('ai-clear-key'));
  const keyStatusEl = byId('ai-key-status');
  const rememberCheckbox = /** @type {HTMLInputElement | null} */ (byId('ai-remember-key'));
  const modelSelect = /** @type {HTMLSelectElement | null} */ (byId('ai-model-select'));
  const feedbackEl = byId('ai-settings-feedback');
  const storageStatus = byId('ai-storage-status');

  let toggling = false;

  /** @param {string} message @param {boolean} [isError] */
  function showFeedback(message, isError = false) {
    if (!feedbackEl) return;
    feedbackEl.textContent = message || '';
    feedbackEl.hidden = !message;
    feedbackEl.classList.toggle('error', Boolean(message && isError));
    feedbackEl.classList.toggle('secondary', !isError);
  }

  function render() {
    const st = gemini.getStatus();
    if (statusBadge) {
      if (st.busy) statusBadge.textContent = 'Updating…';
      else if (st.storageUnavailable) statusBadge.textContent = 'Settings unavailable';
      else if (st.keyCleanupPending) statusBadge.textContent = 'Key needs attention';
      else if (!st.enabled) statusBadge.textContent = 'Off';
      else statusBadge.textContent = st.ready ? `On · ${st.model}` : 'On · No key set';
    }
    if (enableButton) {
      enableButton.setAttribute('aria-pressed', String(st.enabled));
      enableButton.textContent = st.enabled ? 'Disable Google AI' : 'Enable Google AI';
      enableButton.disabled = toggling || st.busy;
    }
    if (permStatusEl) {
      permStatusEl.textContent = st.permissionGranted
        ? 'Network permission: granted (generativelanguage.googleapis.com)'
        : 'Network permission: not granted';
    }
    if (keyStatusEl) {
      keyStatusEl.textContent = st.storageMessage || (st.hasKey
        ? (st.rememberKey
          ? 'Key: saved and remembered on this device'
          : 'Key: saved for this browser session')
        : 'Key: not set (kept in this browser session by default)');
    }
    if (keyInput) keyInput.disabled = st.busy;
    if (saveKeyButton) saveKeyButton.disabled = st.busy;
    if (clearKeyButton) clearKeyButton.disabled = st.busy || !(st.hasKey || st.keyCleanupPending);
    if (rememberCheckbox) {
      rememberCheckbox.checked = st.rememberKey;
      rememberCheckbox.disabled = st.busy || !st.trustedPersistenceAvailable;
    }
    if (storageStatus) storageStatus.hidden = st.trustedPersistenceAvailable;
    if (modelSelect) {
      modelSelect.value = st.model;
      modelSelect.disabled = st.busy;
    }
  }

  function setOpen(open) {
    if (!panel || !toggleButton) return;
    panel.hidden = !open;
    toggleButton.setAttribute('aria-expanded', String(open));
    if (open) {
      void gemini.refreshPermission();
      render();
    }
  }

  async function handleSaveKey() {
    if (!keyInput) return;
    const raw = keyInput.value;
    if (gemini.getStatus().busy) return;
    const res = await gemini.setApiKey(raw, {
      remember: Boolean(rememberCheckbox?.checked),
    });
    if (res.ok) {
      keyInput.value = '';
    }
    render();
    showFeedback(res.message, !res.ok);
  }

  toggleButton?.addEventListener('click', () => setOpen(Boolean(panel?.hidden)));

  enableButton?.addEventListener('click', async () => {
    if (toggling) return;
    toggling = true;
    render();
    try {
      const res = gemini.getStatus().enabled
        ? await gemini.disable()
        : await gemini.enable();
      showFeedback(res.message, !res.ok);
    } finally {
      toggling = false;
      render();
    }
  });

  checkPermButton?.addEventListener('click', async () => {
    const granted = await gemini.refreshPermission();
    render();
    showFeedback(
      granted
        ? 'Permission granted for generativelanguage.googleapis.com.'
        : 'Permission not granted for generativelanguage.googleapis.com.',
      !granted,
    );
  });

  saveKeyButton?.addEventListener('click', () => { void handleSaveKey(); });
  keyInput?.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && !event.isComposing) {
      event.preventDefault();
      void handleSaveKey();
    }
  });

  clearKeyButton?.addEventListener('click', async () => {
    if (keyInput) keyInput.value = '';
    const res = await gemini.clearKey();
    render();
    showFeedback(res.message, !res.ok);
  });

  rememberCheckbox?.addEventListener('change', async () => {
    const res = await gemini.setRememberKey(Boolean(rememberCheckbox.checked));
    render();
    showFeedback(res.message, !res.ok);
  });

  modelSelect?.addEventListener('change', async () => {
    const res = await gemini.setModel(modelSelect.value);
    render();
    showFeedback(res.ok ? `Selected model ${res.model}.` : res.message, !res.ok);
  });

  gemini.subscribe(render);
  void gemini.init();
  render();

  return {
    setOpen,
    render,
  };
}
