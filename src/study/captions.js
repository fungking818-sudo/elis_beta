// @ts-check

import { isCharacterColor, normalizeSubtitleSpeakerLabels, subtitleSpeechText } from '../translation/characters.js';
import { parseSubtitleTurns } from '../translation/subtitle-turns.js';

/** @typedef {import('../translation/characters.js').CharacterRegistry} CharacterRegistry */
/** @typedef {{size: number, opacity: number, placement: 'low' | 'high', colorNames: boolean}} CaptionSettings */

const SETTINGS_KEY = 'elis:caption-settings:1';
const SIZE_OPTIONS = new Set([85, 100, 125, 150]);
const TURN_MARKER = /^(?:>>|--?|[–—])[ \t]+(?=\S)/u;
const CAPTION_COLORS = ['#A8D5FF', '#FFD18A', '#9BE2CC', '#E3B7F7', '#FFBCD6'];
/** @type {Readonly<CaptionSettings>} */
const DEFAULT_SETTINGS = Object.freeze({ size: 100, opacity: 78, placement: 'low', colorNames: true });

/** @param {CharacterRegistry} registry @param {string} speaker @param {boolean} explicit */
function captionColor(registry, speaker, explicit) {
  if (speaker === 'Chưa rõ') return undefined;
  const color = Object.hasOwn(registry, speaker) ? registry[speaker].color : undefined;
  if (isCharacterColor(color)) return color;
  if (!explicit) return undefined;
  const index = Array.from(speaker).reduce((sum, letter) => sum + letter.codePointAt(0), 0) % CAPTION_COLORS.length;
  return CAPTION_COLORS[index];
}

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
  const sourceLines = text.split(/\r\n|\n|\r/u);
  text = normalizeSubtitleSpeakerLabels(text);
  if (!colorNames) {
    target.append(text);
    return;
  }
  const separators = text.match(/\r\n|\n|\r/gu) ?? [];
  parseSubtitleTurns(text, registry).forEach(({ original, label, labelStart, speaker }, index) => {
    const color = speaker && captionColor(registry, speaker, original !== sourceLines[index]);
    if (label && labelStart !== undefined && color) {
      target.append(original.slice(0, labelStart), speakerName(target, label, color), original.slice(labelStart + label.length));
    } else target.append(original);
    if (separators[index]) target.append(separators[index]);
  });
}

/** @param {string} text @param {CharacterRegistry} registry */
function pairedSpeakers(text, registry) {
  const sourceLines = text.split(/\r\n|\r|\n/u);
  const speakers = [];
  for (const [index, turn] of parseSubtitleTurns(normalizeSubtitleSpeakerLabels(text), registry).entries()) {
    if (turn.kind === 'speech') {
      if (!turn.speaker || turn.speaker === 'Chưa rõ'
        || (!Object.hasOwn(registry, turn.speaker) && turn.original === sourceLines[index])) return [];
      speakers.push(turn.speaker);
    } else if ((turn.kind === 'text' && turn.original.trim()) || TURN_MARKER.test(turn.original.trimStart())) {
      return [];
    }
  }
  return speakers;
}

/** @param {string} text */
function markedEnglishTurns(text) {
  const lines = text.split(/\r\n|\r|\n/u).map((line) => line.trim()).filter(Boolean);
  if (lines.length > 1 && lines.slice(1).every((line) => TURN_MARKER.test(line))) return lines;
  if (lines.length !== 1) return [];
  const marked = lines[0].split(/[ \t]+(?=>>[ \t]+\S)/u);
  if (marked.length > 1) return marked;
  // This boundary can corroborate named turns in the translation; a period alone cannot.
  return lines[0].split(/(?<=[.!?])[ \t]+(?=(?:hey|wait|whoa|huh)[,!.?](?:[ \t]|$))/iu);
}

/**
 * @param {HTMLElement} target
 * @param {{language: 'vi' | 'en', text: string, vi?: string, registry?: CharacterRegistry, colorNames?: boolean}} caption
 */
export function renderLearningCaption(target, { language, text, vi = '', registry = {}, colorNames = true }) {
  target.replaceChildren();
  const hasEnglishLabel = language === 'en' && parseSubtitleTurns(normalizeSubtitleSpeakerLabels(text), registry).some((turn) => turn.kind === 'speech');
  if (language === 'vi' || hasEnglishLabel) {
    appendSubtitle(target, text, registry, colorNames);
    return;
  }

  const speakers = pairedSpeakers(vi, registry);
  const englishTurns = markedEnglishTurns(text).map((turn) => turn.replace(TURN_MARKER, ''));
  const appendSpeaker = (speaker) => {
    const color = colorNames && captionColor(registry, speaker, true);
    target.append(color ? speakerName(target, speaker, color) : speaker, ': ');
  };
  if (speakers.length > 1 && speakers.length === englishTurns.length
    && englishTurns.every((turn) => subtitleSpeechText(turn))) {
    englishTurns.forEach((turn, index) => {
      if (index) target.append('\n');
      appendSpeaker(speakers[index]);
      target.append(turn);
    });
    return;
  }

  // An unmarked single English line can inherit one known Vietnamese speaker.
  const [speaker] = speakers;
  if (speakers.length === 1 && subtitleSpeechText(text)
    && englishTurns.length === 1 && !/\r|\n|>>|\s(?:--|[–—])\s/u.test(text)) {
    appendSpeaker(speaker);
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
