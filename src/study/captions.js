// @ts-check

import { isCharacterColor, subtitleSpeechText } from '../translation/characters.js';
import { parseSubtitleTurns } from '../translation/subtitle-turns.js';

/** @typedef {import('../translation/characters.js').CharacterRegistry} CharacterRegistry */
/** @typedef {{size: number, opacity: number, placement: 'low' | 'high', colorNames: boolean}} CaptionSettings */

const SETTINGS_KEY = 'elis:caption-settings:1';
const SIZE_OPTIONS = new Set([85, 100, 125, 150]);
/** @type {Readonly<CaptionSettings>} */
const DEFAULT_SETTINGS = Object.freeze({ size: 100, opacity: 78, placement: 'low', colorNames: true });

/** @param {HTMLElement} target @param {string} label @param {string} color */
function speakerName(target, label, color) {
  const name = target.ownerDocument.createElement('span');
  name.className = 'subtitle-speaker';
  name.style.color = color;
  name.textContent = label;
  return name;
}

/** @param {HTMLElement} target @param {string} text @param {CharacterRegistry} [registry] */
export function appendSubtitle(target, text, registry = {}, colorNames = true) {
  if (!colorNames) {
    target.append(text);
    return;
  }
  const separators = text.match(/\r\n|\n|\r/gu) ?? [];
  parseSubtitleTurns(text, registry).forEach(({ original, label, labelStart, speaker }, index) => {
    const color = speaker && speaker !== 'Chưa rõ' && Object.hasOwn(registry, speaker) ? registry[speaker].color : undefined;
    if (label && labelStart !== undefined && isCharacterColor(color)) {
      target.append(original.slice(0, labelStart), speakerName(target, label, color), original.slice(labelStart + label.length));
    } else target.append(original);
    if (separators[index]) target.append(separators[index]);
  });
}

/**
 * @param {HTMLElement} target
 * @param {{language: 'vi' | 'en', text: string, vi?: string, registry?: CharacterRegistry, colorNames?: boolean}} caption
 */
export function renderLearningCaption(target, { language, text, vi = '', registry = {}, colorNames = true }) {
  target.replaceChildren();
  const hasEnglishLabel = language === 'en' && parseSubtitleTurns(text, registry).some((turn) => turn.kind === 'speech');
  if (language === 'vi' || hasEnglishLabel) {
    appendSubtitle(target, text, registry, colorNames);
    return;
  }

  // Avoid transferring a label to a merged English cue that may contain multiple turns.
  if (vi && subtitleSpeechText(text) && !/\r|\n|>>|\s(?:--|[–—])\s/u.test(text)) {
    const vietnamese = parseSubtitleTurns(vi, registry);
    const speakers = vietnamese.filter((turn) => turn.kind === 'speech');
    const speaker = speakers[0]?.speaker;
    if (speakers.length === 1 && speaker && speaker !== 'Chưa rõ' && Object.hasOwn(registry, speaker)
      && !vietnamese.some((turn) => turn.kind === 'text' && turn.original.trim())) {
      const color = registry[speaker].color;
      target.append(colorNames && isCharacterColor(color) ? speakerName(target, speaker, color) : speaker, ': ');
    }
  }
  target.append(text);
}

/** @param {Partial<CaptionSettings> | null | undefined} values @returns {CaptionSettings} */
function validSettings(values) {
  const size = values?.size ?? DEFAULT_SETTINGS.size;
  const opacity = values?.opacity ?? DEFAULT_SETTINGS.opacity;
  return {
    size: SIZE_OPTIONS.has(size) ? size : DEFAULT_SETTINGS.size,
    opacity: Number.isInteger(opacity) && opacity >= 0 && opacity <= 100 ? opacity : DEFAULT_SETTINGS.opacity,
    placement: values?.placement === 'high' ? 'high' : 'low',
    colorNames: typeof values?.colorNames === 'boolean' ? values.colorNames : DEFAULT_SETTINGS.colorNames,
  };
}

/**
 * @param {{controls: HTMLElement, caption: HTMLElement, onChange?: (settings: CaptionSettings) => void,
 *    storage?: Pick<Storage, 'getItem' | 'setItem'> | null}} options
 */
export function setupCaptionSettings({ controls, caption, onChange, storage }) {
  const size = /** @type {HTMLSelectElement} */ (controls.querySelector('#caption-size'));
  const opacity = /** @type {HTMLInputElement} */ (controls.querySelector('#caption-opacity'));
  const placement = /** @type {HTMLSelectElement} */ (controls.querySelector('#caption-placement'));
  const colorNames = /** @type {HTMLInputElement} */ (controls.querySelector('#caption-color-names'));

  let stored;
  try {
    if (storage === undefined) storage = caption.ownerDocument.defaultView?.localStorage;
    stored = JSON.parse(storage?.getItem(SETTINGS_KEY) ?? 'null');
  } catch { /* A blocked or corrupt preference store can use defaults. */ }
  const settings = validSettings(stored);
  size.value = String(settings.size);
  opacity.value = String(settings.opacity);
  placement.value = settings.placement;
  colorNames.checked = settings.colorNames;

  function apply() {
    caption.style.setProperty('--caption-scale', String(settings.size / 100));
    caption.style.setProperty('--caption-opacity', String(settings.opacity / 100));
    caption.dataset.placement = settings.placement;
  }

  function changeSettings() {
    const next = validSettings({
      size: Number(size.value), opacity: Number(opacity.value),
      placement: placement.value === 'high' ? 'high' : 'low', colorNames: colorNames.checked,
    });
    if (next.size === settings.size && next.opacity === settings.opacity
      && next.placement === settings.placement && next.colorNames === settings.colorNames) return;
    Object.assign(settings, next);
    apply();
    try { storage?.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch { /* Changes still apply in this tab. */ }
    onChange?.(settings);
  }

  apply();
  controls.addEventListener('input', changeSettings);
  controls.addEventListener('change', changeSettings);
  return settings;
}
