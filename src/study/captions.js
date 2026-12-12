// @ts-check

import { isCharacterColor, normalizeSubtitleSpeakerLabels, subtitleSpeechText } from '../translation/characters.js';
import { parseSubtitleTurns } from '../translation/subtitle-turns.js';

/** @typedef {import('../translation/characters.js').CharacterRegistry} CharacterRegistry */
/** @typedef {import('../translation/subtitle-turns.js').SubtitleTurn} SubtitleTurn */
/** @typedef {{size: number, opacity: number, placement: 'low' | 'high', colorNames: boolean}} CaptionSettings */

const SETTINGS_KEY = 'elis:caption-settings:1';
const SIZE_OPTIONS = new Set([85, 100, 125, 150]);
const TURN_MARKER = /^(?:>>|--?|[–—])[ \t]+(?=\S)/u;
const CAPTION_COLORS = ['#A8D5FF', '#FFD18A', '#9BE2CC', '#E3B7F7', '#FFBCD6'];
const LEGACY_NAME = /^(?=.*\p{Ll})\p{Lu}[\p{L}\p{M}’'-]*\.?(?: \p{Lu}[\p{L}\p{M}’'-]*\.?)*$/u;
const GENERIC_LABEL = /^(?:note|caption|sfx|sound|music|speaker|narrator|voice|unknown|man|woman|boy|girl|mom|dad|chưa rõ|ghi chú|chú thích|tiếng|âm thanh|nhạc|người|giọng|mẹ|bố|ba|cha)(?:\s|$)/iu;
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

/** @param {SubtitleTurn} turn @param {string} sourceLine @param {boolean} allowLegacyNames */
function hasExplicitName(turn, sourceLine, allowLegacyNames) {
  return turn.label !== undefined && !GENERIC_LABEL.test(turn.label)
    && (turn.original !== sourceLine || (allowLegacyNames && LEGACY_NAME.test(turn.label)));
}

/** @param {HTMLElement} target @param {string} text @param {CharacterRegistry} [registry] */
export function appendSubtitle(target, text, registry = {}, colorNames = true, allowLegacyNames = false) {
  const sourceLines = text.split(/\r\n|\n|\r/u);
  text = normalizeSubtitleSpeakerLabels(text);
  if (!colorNames) {
    target.append(text);
    return;
  }
  const separators = text.match(/\r\n|\n|\r/gu) ?? [];
  parseSubtitleTurns(text, registry).forEach((turn, index) => {
    const { original, label, labelStart, speaker } = turn;
    const color = speaker && captionColor(registry, speaker, hasExplicitName(turn, sourceLines[index], allowLegacyNames));
    if (label && labelStart !== undefined && color) {
      target.append(original.slice(0, labelStart), speakerName(target, label, color), original.slice(labelStart + label.length));
    } else target.append(original);
    if (separators[index]) target.append(separators[index]);
  });
}

/** @param {string} text @param {CharacterRegistry} registry */
function translationSpeakers(text, registry) {
  const sourceLines = text.split(/\r\n|\r|\n/u);
  const names = [];
  let allTurnsNamed = true;
  for (const [index, turn] of parseSubtitleTurns(normalizeSubtitleSpeakerLabels(text), registry).entries()) {
    if (turn.kind === 'speech') {
      const name = turn.speaker;
      if (name && name !== 'Chưa rõ' && (Object.hasOwn(registry, name) || hasExplicitName(turn, sourceLines[index], true))) {
        names.push(name);
      } else {
        allTurnsNamed = false;
      }
    } else if ((turn.kind === 'text' && turn.original.trim()) || TURN_MARKER.test(turn.original.trimStart())) {
      allTurnsNamed = false;
    }
  }
  return { names, allTurnsNamed };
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
 * @param {{language: 'vi' | 'en' | 'bilingual', text: string, vi?: string, registry?: CharacterRegistry, colorNames?: boolean}} caption
 */
export function renderLearningCaption(target, { language, text, vi = '', registry = {}, colorNames = true }) {
  target.replaceChildren();
  if (language === 'bilingual') {
    if (text.trim()) {
      const englishLine = target.ownerDocument.createElement('span');
      englishLine.className = 'caption-line caption-en';
      renderLearningCaption(englishLine, { language: 'en', text, vi, registry, colorNames });
      target.append(englishLine);
    }
    if (vi.trim()) {
      const vietnameseLine = target.ownerDocument.createElement('span');
      vietnameseLine.className = 'caption-line caption-vi';
      appendSubtitle(vietnameseLine, vi, registry, colorNames, false);
      target.append(vietnameseLine);
    }
    return;
  }
  const hasEnglishLabel = language === 'en' && parseSubtitleTurns(normalizeSubtitleSpeakerLabels(text), registry).some((turn) => turn.kind === 'speech');
  if (language === 'vi' || hasEnglishLabel) {
    appendSubtitle(target, text, registry, colorNames, hasEnglishLabel);
    return;
  }

  const { names, allTurnsNamed } = translationSpeakers(vi, registry);
  const englishTurns = markedEnglishTurns(text).map((turn) => turn.replace(TURN_MARKER, ''));
  /** @param {string} speaker */
  const displayName = (speaker) => {
    const color = colorNames && captionColor(registry, speaker, true);
    return color ? speakerName(target, speaker, color) : speaker;
  };
  if (allTurnsNamed && names.length > 1 && names.length === englishTurns.length
    && englishTurns.every((turn) => subtitleSpeechText(turn))) {
    englishTurns.forEach((turn, index) => {
      if (index) target.append('\n');
      target.append(displayName(names[index]), ': ', turn);
    });
    return;
  }

  // An unmarked single English line can inherit one known Vietnamese speaker.
  const [speaker] = names;
  if (allTurnsNamed && names.length === 1 && subtitleSpeechText(englishTurns[0] ?? '')
    && englishTurns.length === 1 && !/\r|\n|>>|\s(?:--|[–—])\s/u.test(text)) {
    target.append(displayName(speaker), ': ');
  } else if (names.length) {
    const lines = englishTurns.length ? englishTurns : text.split(/\r\n|\r|\n/u)
      .map((line) => line.trimStart().replace(TURN_MARKER, ''));
    if (lines.some(subtitleSpeechText)) {
      const group = target.ownerDocument.createElement('span');
      group.className = 'subtitle-speaker-list';
      group.setAttribute('role', 'group');
      group.setAttribute('aria-label', 'Người nói');
      for (const name of new Set(names)) {
        if (group.firstChild) group.append(' · ');
        group.append(displayName(name));
      }
      target.append(group, '\n');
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
