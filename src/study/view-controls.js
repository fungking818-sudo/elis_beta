// @ts-check

export const SUBTITLE_DISPLAY_KEY = 'elis:subtitle-display:1';
export const SEEK_STEP_MS = 5000;
export const SEEK_CONFIRM_TIMEOUT_MS = 3000;
export const BBC_IPA_URL = 'https://www.bbc.co.uk/learningenglish/english/features/pronunciation';

/** @typedef {'en' | 'bilingual'} SubtitleDisplayMode */

/**
 * Check whether a telemetry timestamp confirms a pending seek (or an explicit manual scrub
 * away from the stale pre-seek playback stream).
 * @param {number} sampleMs
 * @param {number | null} originMs
 * @param {number | null} targetMs
 * @param {boolean} [timedOut]
 */
export function isSeekConfirmed(sampleMs, originMs, targetMs, timedOut = false) {
  if (!Number.isFinite(sampleMs) || sampleMs < 0) return false;
  if (targetMs === null) return true;
  if (timedOut) return originMs === null || Math.abs(sampleMs - originMs) >= 250;
  const targetDelta = originMs !== null ? Math.abs(targetMs - originMs) : Infinity;
  const tolerance = Math.min(1500, Math.max(250, targetDelta / 2));
  if (Math.abs(sampleMs - targetMs) <= tolerance) return true;
  if (originMs === null || targetDelta === 0) return false;
  const step = sampleMs - originMs;
  const expectedDirection = Math.sign(targetMs - originMs);
  // Recognize an explicit manual scrub on YouTube (opposite direction or clearly past destination),
  // without mistaking stale pre-seek playback drifting between origin and target.
  if (Math.sign(step) !== expectedDirection && Math.abs(step) >= 1500) return true;
  if (Math.sign(step) === expectedDirection && Math.abs(step) > targetDelta + 1500) return true;
  return false;
}

/**
 * Clamp a relative seek target to [0, durationMs] (or >= 0 if duration is unknown).
 * @param {number} currentMs
 * @param {number} deltaMs
 * @param {number | null | undefined} durationMs
 */
export function clampSeekTarget(currentMs, deltaMs, durationMs) {
  if (!Number.isFinite(currentMs) || currentMs < 0) return null;
  const raw = Math.round(currentMs + deltaMs);
  if (Number.isFinite(durationMs) && durationMs > 0) {
    return Math.max(0, Math.min(Math.round(durationMs), raw));
  }
  return Math.max(0, raw);
}

/**
 * Determine whether "Luyện đoạn này" can be activated on the currently playing cue.
 * @param {{
 *   mode: string,
 *   cues: {id: string}[],
 *   playing: {id: string} | null,
 *   canShowVideo: boolean,
 *   isAd: boolean | null,
 *   seekPending: boolean,
 *   spokenSet: Set<string>,
 * }} state
 */
export function isPracticeHereAvailable({ mode, cues, playing, canShowVideo, isAd, seekPending, spokenSet }) {
  return mode === 'understand'
    && cues.length > 0
    && canShowVideo
    && isAd !== true
    && !seekPending
    && Boolean(playing && spokenSet.has(playing.id));
}

/** @param {unknown} value @returns {SubtitleDisplayMode} */
function normalizeSubtitleDisplay(value) {
  return value === 'bilingual' ? 'bilingual' : 'en';
}

/**
 * Persist and toggle the watching subtitle display preference (Engsub default vs Song ngữ)
 * separately from per-video study progress.
 * @param {{button: HTMLButtonElement, storage?: Pick<Storage, 'getItem' | 'setItem'> | null,
 *   onChange?: (mode: SubtitleDisplayMode) => void}} options
 */
export function setupSubtitleDisplay({ button, storage, onChange }) {
  let store = storage;
  let mode = /** @type {SubtitleDisplayMode} */ ('en');
  try {
    if (store === undefined) store = button.ownerDocument.defaultView?.localStorage;
    mode = normalizeSubtitleDisplay(store?.getItem(SUBTITLE_DISPLAY_KEY));
  } catch { /* A blocked or corrupt preference store falls back to Engsub. */ }

  function render() {
    const bilingual = mode === 'bilingual';
    button.setAttribute('aria-pressed', String(bilingual));
    const label = bilingual ? 'Tắt phụ đề song ngữ (về Engsub)' : 'Bật phụ đề song ngữ (Anh trên, Việt dưới)';
    button.setAttribute('aria-label', label);
    button.title = label;
    button.dataset.subtitleDisplay = mode;
  }

  /** @param {SubtitleDisplayMode} next */
  function setMode(next) {
    const normalized = normalizeSubtitleDisplay(next);
    if (normalized === mode) return;
    mode = normalized;
    render();
    try { store?.setItem(SUBTITLE_DISPLAY_KEY, mode); } catch { /* Preference still applies in this tab. */ }
    onChange?.(mode);
  }

  render();
  button.addEventListener('click', () => setMode(mode === 'bilingual' ? 'en' : 'bilingual'));

  return {
    get mode() { return mode; },
    isBilingual() { return mode === 'bilingual'; },
    setMode,
  };
}
