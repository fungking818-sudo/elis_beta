// @ts-check

import { parseSubtitleTurns, subtitleNames } from './subtitle-turns.js';

/** @typedef {import('../subtitles/srt.js').Cue} Cue */
/** @typedef {import('./characters.js').CharacterRegistry} CharacterRegistry */
/** @typedef {import('./subtitle-turns.js').SubtitleTurn} SubtitleTurn */
/** @typedef {{code: string, cueId: string, message: string}} CueWarning */

const UNKNOWN_SPEAKER = 'Chưa rõ';
const STAGE_NOTE = /\[[^\]\r\n]*\]/gu;
const LYRIC_MARKER = /[♪♫]|(?:^|\s)#(?=\s|$)/u;
const SONG_SUMMARY = /(?:^|[^\p{L}\p{M}])(?:đang hát|hát về|lời bài hát|tóm tắt bài hát|bài hát nói về)(?![\p{L}\p{M}])/iu;
const SELF_PRONOUNS = new Set(['tôi', 'tớ', 'tao']);
const ADDRESS_PRONOUNS = new Set(['bạn', 'cậu', 'mày']);
const MIN_OMISSION_SOURCE_WORDS = 10;
const OMISSION_WORD_FRACTION = 0.4;

/** @param {string} text */
function wordCount(text) {
  const words = text.replace(STAGE_NOTE, ' ').replace(/<\/?[a-z][^>]*>/giu, ' ').match(/[\p{L}\p{N}][\p{L}\p{M}\p{N}'’]*/gu);
  return words?.length ?? 0;
}

/** @param {string} text */
function sfxCount(text) {
  return [...text.matchAll(STAGE_NOTE)].filter(([note]) => /\p{L}/u.test(note)).length;
}

/** @param {SubtitleTurn} turn */
function dialogue(turn) {
  if (turn.kind === 'sfx') return '';
  if (turn.kind === 'speech' && turn.labelStart !== undefined && turn.label) {
    return turn.original.slice(turn.labelStart + turn.label.length + 1).trim();
  }
  return turn.original;
}

/** @param {string} text */
function normalize(text) {
  return text.trim().normalize('NFC').toLocaleLowerCase('vi');
}

/** @param {string} text */
function regexLiteral(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');
}

/**
 * Compare only a confirmed speaker profile with an explicit vocative and an
 * unambiguous observed pronoun. Tacit addressees and kinship terms are skipped.
 * @param {SubtitleTurn} turn
 * @param {CharacterRegistry} registry
 * @param {Map<string, string>} knownNames
 */
function pronounEvidence(turn, registry, knownNames) {
  if (turn.kind !== 'speech' || !turn.speaker || !Object.hasOwn(registry, turn.speaker)
    || !registry[turn.speaker].confirmed) return undefined;
  const text = normalize(dialogue(turn));
  const relationships = registry[turn.speaker].pronouns.matchAll(
    /(?:^|[;\n])\s*với\s+([^:;\r\n]+):\s*xưng\s+([\p{L}\p{M}]+)\s*,\s*gọi\s+([\p{L}\p{M}]+)/giu,
  );
  for (const [, address, self, other] of relationships) {
    const addressee = knownNames.get(address.trim());
    if (!addressee || addressee === turn.speaker || !registry[addressee]?.confirmed) continue;
    for (const [label, canonical] of knownNames) {
      if (canonical !== addressee) continue;
      const name = regexLiteral(normalize(label));
      const vocative = new RegExp('^(?:' + name + '\\s+ơi\\s*[,!]?' + '|này\\s*,?\\s*' + name
        + '\\s*[,!]|' + name + '\\s*,)\\s*([\\p{L}\\p{M}]+)', 'u').exec(text);
      const found = vocative?.[1];
      if (!found) continue;
      const expected = SELF_PRONOUNS.has(found) ? self : ADDRESS_PRONOUNS.has(found) ? other : '';
      if (expected && found !== normalize(expected)) {
        return 'Hồ sơ đã xác nhận ghi “' + expected + '” khi ' + turn.speaker + ' nói với ' + addressee
          + '. Lượt gọi tên ' + addressee + ' dùng “' + found + '”, hãy đối chiếu ngữ cảnh.';
      }
    }
  }
  return undefined;
}

/**
 * Report observable cue structure and conservative review signals. No score
 * here estimates translation accuracy, and source/translation text is read-only.
 * @param {Cue[]} cues
 * @param {Record<string, {vi: string}>} [translations]
 * @param {CharacterRegistry} [registry]
 */
export function inspectEpisodeQuality(cues, translations = {}, registry = {}) {
  const knownNames = subtitleNames(registry);
  /** @type {CueWarning[]} */
  const warnings = [];
  let translatedCount = 0;
  let unknownCueCount = 0;

  for (const { id: cueId, text: source } of cues) {
    const vi = translations[cueId]?.vi;
    if (!vi?.trim()) continue;
    translatedCount++;
    const turns = parseSubtitleTurns(vi, registry);
    const target = turns.map(dialogue).join('\n');
    const codes = new Set();
    /** @param {string} code @param {string} message */
    const warn = (code, message) => {
      if (codes.has(code)) return;
      codes.add(code);
      warnings.push({ code, cueId, message });
    };

    if (turns.some(({ speaker }) => speaker === UNKNOWN_SPEAKER)) unknownCueCount++;
    let previousSpeaker;
    let throughSfx = false;
    for (const turn of turns) {
      const { kind, label, speaker, labelStart, original } = turn;
      if (kind === 'sfx') throughSfx = true;
      if (kind === 'text' && wordCount(original)) warn('missing-speaker-label', 'Có lời thoại chưa có nhãn nhân vật.');
      if (kind !== 'speech' || !label) continue;
      if (speaker !== UNKNOWN_SPEAKER && !knownNames.has(label)) {
        warn('unknown-character', 'Nhãn “' + label + '” chưa có hồ sơ hoặc bí danh đã xác nhận.');
      }
      if (speaker === previousSpeaker) {
        if (throughSfx || sfxCount(original.slice(0, labelStart))) {
          warn('repeated-speaker-across-sfx', 'Nhãn “' + label + '” lặp lại sau SFX trong cùng câu.');
        } else {
          warn('repeated-speaker', 'Nhãn “' + label + '” lặp liên tiếp trong cùng câu.');
        }
      }
      const evidence = pronounEvidence(turn, registry, knownNames);
      if (evidence) warn('possible-pronoun-mismatch', evidence);
      previousSpeaker = speaker;
      throughSfx = false;
    }

    const sourceWords = wordCount(source);
    if (sourceWords >= MIN_OMISSION_SOURCE_WORDS && wordCount(target) <= sourceWords * OMISSION_WORD_FRACTION) {
      warn('possible-omission', 'Bản Việt có ít từ hơn đáng kể. Hãy kiểm tra lời thoại, lời hát và câu đáp có bị thiếu.');
    }
    if (LYRIC_MARKER.test(source) && sourceWords >= 4 && !LYRIC_MARKER.test(target) && SONG_SUMMARY.test(vi)) {
      warn('possible-summarized-song', 'Nguồn có lời hát, bản Việt có cụm mô tả bài hát. Hãy kiểm tra phần lời.');
    }
    if (sfxCount(source) > sfxCount(vi)) {
      warn('missing-sfx', 'Bản Việt có ít ghi chú SFX hơn phụ đề nguồn.');
    }
  }
  return { expectedCount: cues.length, translatedCount, unknownCueCount, warnings };
}
