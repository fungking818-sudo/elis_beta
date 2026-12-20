// @ts-check

export const SUBTITLE_DISPLAY_KEY = 'elis:subtitle-display:1';
export const SEEK_STEP_MS = 5000;
export const SEEK_CONFIRM_TIMEOUT_MS = 3000;
export const BBC_IPA_URL = 'https://www.bbc.co.uk/learningenglish/english/features/pronunciation';

/** @typedef {'vi' | 'en' | 'bilingual'} SubtitleDisplayMode */

/**
 * Check whether a telemetry timestamp confirms a pending seek (or an explicit manual scrub
 * away from the stale pre-seek playback stream).
 * @param {number} sampleMs
 * @param {number | null} originMs
 * @param {number | null} targetMs
 */
export function isSeekConfirmed(sampleMs, originMs, targetMs) {
  if (!Number.isFinite(sampleMs) || sampleMs < 0) return false;
  if (targetMs === null) return true;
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
  if (value === 'vi' || value === 'bilingual') return value;
  return 'en';
}

/**
 * Persist and switch the watching subtitle display preference (Vietsub / Engsub / Song ngữ)
 * separately from per-video study progress.
 * @param {{button?: HTMLButtonElement | null, buttons?: HTMLButtonElement[],
 *   storage?: Pick<Storage, 'getItem' | 'setItem'> | null,
 *   isHidden?: () => boolean, onChange?: (mode: SubtitleDisplayMode) => void}} options
 */
export function setupSubtitleDisplay({ button = null, buttons, storage, isHidden, onChange }) {
  const modeButtons = Array.isArray(buttons) && buttons.length
    ? buttons.filter(Boolean)
    : (button ? [button] : []);
  const multiMode = modeButtons.length > 1;
  let store = storage;
  let mode = /** @type {SubtitleDisplayMode} */ ('en');
  try {
    if (store === undefined) store = modeButtons[0]?.ownerDocument.defaultView?.localStorage;
    mode = normalizeSubtitleDisplay(store?.getItem(SUBTITLE_DISPLAY_KEY));
  } catch { /* A blocked or corrupt preference store falls back to Engsub. */ }

  function render() {
    const hidden = Boolean(isHidden?.());
    for (const item of modeButtons) {
      const targetMode = normalizeSubtitleDisplay(item.dataset.subtitleMode || 'bilingual');
      item.setAttribute('aria-pressed', String(mode === targetMode && !hidden));
      item.dataset.subtitleDisplay = mode;
    }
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
  for (const item of modeButtons) {
    item.addEventListener('click', () => {
      const targetMode = normalizeSubtitleDisplay(item.dataset.subtitleMode || 'bilingual');
      if (multiMode) {
        if (isHidden?.() && mode === targetMode) onChange?.(mode);
        else setMode(targetMode);
      } else if (isHidden?.() && mode === 'bilingual') {
        onChange?.(mode);
      } else {
        setMode(mode === 'bilingual' ? 'en' : 'bilingual');
      }
    });
  }

  return {
    get mode() { return mode; },
    isBilingual() { return mode === 'bilingual'; },
    render,
    setMode,
  };
}
