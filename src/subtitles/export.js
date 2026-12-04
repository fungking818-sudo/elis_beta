// @ts-check

import { isCharacterColor } from '../translation/characters.js';
import { parseSubtitleTurns } from '../translation/subtitle-turns.js';
import { formatTime } from '../video/time.js';

/** @typedef {import('./srt.js').Cue} Cue */
/** @typedef {import('../translation/characters.js').CharacterRegistry} CharacterRegistry */
/** @typedef {Record<string, {vi: string}>} TranslationLines */
/** @typedef {(label: string, color: string) => string} ColorName */

const ASS_HEADER = [
  '[Script Info]',
  'ScriptType: v4.00+',
  'PlayResX: 1920',
  'PlayResY: 1080',
  'WrapStyle: 0',
  'ScaledBorderAndShadow: yes',
  'YCbCr Matrix: None',
  '',
  '[V4+ Styles]',
  'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
  'Style: Default,Arial,48,&H00FFFFFF,&H00FFFFFF,&H00000000,&H80000000,0,0,0,0,100,100,0,0,1,2,1,2,48,48,54,1',
  '',
  '[Events]',
  'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text',
].join('\n');
const LINE_BREAK = /\r\n|\n|\r/u;

/** @param {Cue[]} cues @param {TranslationLines} lines */
function translatedCues(cues, lines) {
  const entries = [];
  for (const cue of cues) {
    const vi = Object.hasOwn(lines, cue.id) ? lines[cue.id]?.vi : undefined;
    if (typeof vi !== 'string') continue;
    // Disallow record delimiters and other nonprinting controls in subtitle text.
    const text = vi.replace(/[\u0085\u2028\u2029]/gu, '\n').replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/gu, '');
    if (!text.trim()) continue;
    if (!Number.isSafeInteger(cue.startMs) || !Number.isSafeInteger(cue.endMs)
      || cue.startMs < 0 || cue.endMs <= cue.startMs) {
      throw new Error('Mốc thời gian không hợp lệ tại ' + cue.id + '.');
    }
    entries.push({ cue, text });
  }
  return entries;
}

/** @param {string} text */
function escapeOverrideText(text) {
  // U+2060 breaks literal \N, \n and \h as in mpv. Fullwidth braces also
  // prevent commands in players that lack libass's literal brace escapes.
  return text.replace(/[{}\\]/gu, (character) => character === '\\' ? '\\\u2060' : character === '{' ? '｛' : '｝');
}

/** @param {string} text */
function escapeSrtText(text) {
  return escapeOverrideText(text).replace(/&/gu, '&amp;').replace(/</gu, '&lt;').replace(/>/gu, '&gt;');
}

/**
 * @param {string} text
 * @param {CharacterRegistry} registry
 * @param {(text: string) => string} escape
 * @param {ColorName} colorName
 */
function formatSpeakerLines(text, registry, escape, colorName) {
  return parseSubtitleTurns(text, registry).map(({ original, label, labelStart, speaker }) => {
    const profile = speaker && Object.hasOwn(registry, speaker) ? registry[speaker] : undefined;
    if (!label || labelStart === undefined || speaker === 'Chưa rõ'
      || !isCharacterColor(profile?.color)) return escape(original);
    return escape(original.slice(0, labelStart))
      + colorName(escape(label), profile.color.toUpperCase()) + escape(original.slice(labelStart + label.length));
  });
}

/**
 * Keeps original cue numbers, order and millisecond times. Untranslated cues
 * are omitted, so cue numbers and timestamps can have gaps.
 * @param {Cue[]} cues
 * @param {TranslationLines} lines
 * @param {CharacterRegistry} [registry]
 * @param {{colored?: boolean}} [options]
 */
export function buildVietnameseSrt(cues, lines, registry = {}, { colored = false } = {}) {
  const blocks = translatedCues(cues, lines).map(({ cue, text }) => {
    if (!Number.isSafeInteger(cue.index) || cue.index < 1) throw new Error('Số thứ tự không hợp lệ tại ' + cue.id + '.');
    const subtitle = colored ? formatSpeakerLines(text, registry, escapeSrtText,
      (name, color) => '<font color="' + color + '">' + name + '</font>') : text.split(LINE_BREAK).map(escapeSrtText);
    // An empty physical line would terminate the cue. Preserve it visually.
    const body = subtitle.map((line) => line.trim() ? line : '\u200b').join('\n');
    return cue.index + '\n' + formatTime(cue.startMs).replace('.', ',') + ' --> '
      + formatTime(cue.endMs).replace('.', ',') + '\n' + body;
  });
  return blocks.length ? blocks.join('\n\n') + '\n' : '';
}

/** @param {number} centiseconds */
function formatAssTime(centiseconds) {
  const hours = Math.floor(centiseconds / 360_000);
  const rest = [Math.floor(centiseconds / 6000) % 60, Math.floor(centiseconds / 100) % 60, centiseconds % 100]
    .map((number) => String(number).padStart(2, '0'));
  return hours + ':' + rest[0] + ':' + rest[1] + '.' + rest[2];
}

/** @type {ColorName} */
function colorAssName(name, rgb) {
  const bgr = rgb.slice(5, 7) + rgb.slice(3, 5) + rgb.slice(1, 3);
  return '{\\c&H' + bgr + '&}' + name + '{\\c}';
}

/**
 * Keeps input order and omits untranslated cues. ASS timestamps have only
 * centisecond precision, so start rounds down and end rounds up to cover the
 * original cue even when it spans less than one centisecond.
 * @param {Cue[]} cues
 * @param {TranslationLines} lines
 * @param {CharacterRegistry} [registry]
 */
export function buildVietnameseAss(cues, lines, registry = {}) {
  const events = translatedCues(cues, lines).map(({ cue, text }) => {
    const start = formatAssTime(Math.floor(cue.startMs / 10));
    const end = formatAssTime(Math.ceil(cue.endMs / 10));
    const body = formatSpeakerLines(text, registry, escapeOverrideText, colorAssName).join('\\N');
    return 'Dialogue: 0,' + start + ',' + end + ',Default,,0,0,0,,' + body;
  });
  return [ASS_HEADER, ...events, ''].join('\n');
}
