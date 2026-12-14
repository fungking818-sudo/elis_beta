// @ts-check

import { checkDictation } from './dictation.js';
import { normalizeSubtitleSpeakerLabels } from '../translation/characters.js';
import { parseSubtitleTurns } from '../translation/subtitle-turns.js';

export const MAX_GROUP_CUES = 3;
export const MAX_GROUP_WORDS = 18;
export const MAX_GROUP_DURATION_MS = 8500;
export const MAX_MERGE_GAP_MS = 600;

const GROUP_ID_PATTERN = /^grp:v(\d+):([^+]+(?:\+[^+]+)+)$/;
const TERMINAL_PUNCTUATION = /[.!?…]["'”’)\]]*$/u;
const DIALOGUE_MARKER = /^(?:>>|--?|[–—])[ \t]+(?=\S)/u;
const SPEAKER_PREFIX = /^[\p{L}\p{N}_ .-]{1,24}:[ \t]+\S/u;
const SOUND_ANNOTATION = /\[[^\]]+\]|\([^)]+\)|[♪♫♬]/u;
const NEW_TURN_STARTER = /^(?:hey|wait|whoa|oh|well|yeah|yep|yes|no|nope|nah|okay|ok|sorry|excuse|listen|look|actually|anyway)\b/iu;
const SUBORDINATOR_START = /^(?:if|when|whenever|while|because|although|though|since|unless|until|before|after|whether)\b/iu;
const CLAUSE_SUBJECT_START = /^(?:i|i'm|i've|i'll|i'd|you|you're|you've|you'll|you'd|we|we're|we've|we'll|we'd|they|they're|they've|they'll|they'd|he|he's|he'd|he'll|she|she's|she'd|she'll|it|it's|it'll|there|there's|that|this|these|those)\b/iu;
const COMPLEMENT_STARTER = /^(?:what|where|when|why|how|who|whom|whose|which|whether|if|that|to|because|before|after|until|unless|while|although|though|since|about|for|of|with|from|into|onto)\b/u;
const COMPLEMENT_TAIL_WORDS = new Set([
  'know', 'knew', 'think', 'thought', 'believe', 'believed', 'hope', 'hoped', 'wish', 'wished',
  'mean', 'meant', 'say', 'said', 'tell', 'told', 'ask', 'asked', 'wonder', 'wondered',
  'see', 'saw', 'hear', 'heard', 'feel', 'felt', 'remember', 'remembered', 'forget', 'forgot',
  'guess', 'suppose', 'realize', 'realized', 'understand', 'understood',
  'want', 'wanted', 'need', 'needed', 'try', 'tried', 'trying', 'going', 'gonna', 'wanna', 'gotta',
  'supposed', 'able', 'ready', 'afraid', 'sure', 'glad',
]);
const DANGLING_END_WORDS = new Set([
  'a', 'an', 'the', 'my', 'your', 'his', 'her', 'its', 'our', 'their', 'this', 'that', 'these', 'those',
  'to', 'of', 'in', 'on', 'at', 'for', 'with', 'from', 'by', 'about', 'into', 'onto', 'over', 'under',
  'through', 'without', 'between', 'before', 'after', 'during', 'against', 'around', 'toward', 'towards',
  'and', 'or', 'but', 'so', 'because', 'although', 'though', 'while', 'if', 'when', 'whenever', 'where',
  'whether', 'unless', 'until', 'since', 'as', 'than', 'which', 'who', 'whom', 'whose', 'what', 'how', 'why',
  'is', 'am', 'are', 'was', 'were', 'be', 'been', 'being', 'have', 'has', 'had', 'do', 'does', 'did',
  'will', 'would', 'could', 'should', 'can', 'may', 'might', 'must',
  "don't", "doesn't", "didn't", "won't", "wouldn't", "couldn't", "shouldn't", "can't",
  "haven't", "hasn't", "hadn't", "isn't", "aren't", "wasn't", "weren't",
  "i'm", "you're", "we're", "they're", "he's", "she's", "it's",
  "i've", "you've", "we've", "they've", "i'll", "you'll", "we'll", "they'll",
  "i'd", "you'd", "we'd", "they'd",
  'very', 'really', 'just', 'not', 'also', 'even', 'still', 'only', 'never', 'always', 'like',
]);

/**
 * @typedef {{
 *   id: string,
 *   index: number,
 *   anchorCueId: string,
 *   cueIds: string[],
 *   isGroup: boolean,
 *   startMs: number,
 *   endMs: number,
 *   text: string,
 * }} DictationItem
 */

/**
 * Parse a dictation group ID (`grp:v<srtVersion>:<cueId1>+<cueId2>+...`).
 * @param {unknown} value
 * @returns {{srtVersion: number, cueIds: string[]} | null}
 */
export function parseDictationGroupId(value) {
  if (typeof value !== 'string') return null;
  const match = GROUP_ID_PATTERN.exec(value);
  if (!match) return null;
  const srtVersion = Number(match[1]);
  const cueIds = match[2].split('+');
  if (!Number.isSafeInteger(srtVersion) || srtVersion < 1 || cueIds.length < 2) return null;
  if (new Set(cueIds).size !== cueIds.length) return null;
  return { srtVersion, cueIds };
}

/**
 * Validate whether a key refers to either a single cue in `rangeCues`
 * or a valid consecutive multi-cue group matching `srtVersion`.
 * @param {unknown} key
 * @param {Array<{id: string}>} rangeCues
 * @param {number} srtVersion
 */
export function isValidDictationKey(key, rangeCues, srtVersion) {
  if (typeof key !== 'string' || !Array.isArray(rangeCues) || !rangeCues.length) return false;
  if (rangeCues.some(cue => cue.id === key)) return true;
  const parsed = parseDictationGroupId(key);
  if (!parsed || parsed.srtVersion !== srtVersion || parsed.cueIds.length > MAX_GROUP_CUES) return false;
  const firstIndex = rangeCues.findIndex(cue => cue.id === parsed.cueIds[0]);
  if (firstIndex < 0 || firstIndex + parsed.cueIds.length > rangeCues.length) return false;
  for (let i = 0; i < parsed.cueIds.length; i++) {
    if (rangeCues[firstIndex + i].id !== parsed.cueIds[i]) return false;
  }
  return true;
}

/** @param {string} text */
function normalizeText(text) {
  return typeof text === 'string' ? text.replace(/[ \t]+/gu, ' ').trim() : '';
}

/** @param {string} text */
function countWords(text) {
  return checkDictation(text, '').expectedCount;
}

/** @param {string} text */
function lastWordLower(text) {
  const cleaned = text.replace(/["'”’)\],;:—–-]+$/gu, '').trim();
  const match = /[\p{L}\p{N}]+(?:['’][\p{L}\p{N}]+)*$/u.exec(cleaned);
  return match ? match[0].replace(/’/gu, "'").toLowerCase() : '';
}

/** @param {string} text */
function hasSpeakerOrTurnBreak(text) {
  if (/[\r\n]/u.test(text)) return true;
  if (DIALOGUE_MARKER.test(text)) return true;
  if (SPEAKER_PREFIX.test(text)) return true;
  if (/\s>>\s/u.test(text)) return true;
  return false;
}

/**
 * Extract normalized speaker names from an optional translation entry if available.
 * @param {string | undefined} viText
 * @param {Record<string, unknown> | undefined} registry
 */
function translationSpeakersForCue(viText, registry) {
  if (typeof viText !== 'string' || !viText.trim()) return [];
  const turns = parseSubtitleTurns(normalizeSubtitleSpeakerLabels(viText), registry ?? {});
  return turns.map(t => t.speaker).filter(Boolean);
}

/**
 * Decide conservatively whether `nextCue` clearly continues the same sentence and speaker turn
 * after the accumulated `groupCues` (`prevCue = groupCues.at(-1)`).
 * When uncertain, returns `false` to preserve single-cue dictation.
 *
 * @param {import('../subtitles/srt.js').Cue[]} groupCues
 * @param {import('../subtitles/srt.js').Cue} nextCue
 * @param {{
 *   protectedCueIds?: Set<string>,
 *   translations?: {lines?: Record<string, {vi?: string}>, characterRegistry?: Record<string, unknown>},
 * }} [options]
 */
export function shouldMergeDictationCues(groupCues, nextCue, options = {}) {
  if (!groupCues.length || !nextCue) return false;
  if (groupCues.length >= MAX_GROUP_CUES) return false;

  const prevCue = groupCues[groupCues.length - 1];
  const protectedIds = options.protectedCueIds;
  if (protectedIds?.has(nextCue.id) || groupCues.some(c => protectedIds?.has(c.id))) return false;

  const prevText = normalizeText(prevCue.text);
  const nextText = normalizeText(nextCue.text);
  if (!prevText || !nextText) return false;

  const prevWords = countWords(prevText);
  const nextWords = countWords(nextText);
  if (!prevWords || !nextWords) return false;

  // Never merge across speaker markers, multi-line turns, sound/music cues, or different speakers in translations.
  if (hasSpeakerOrTurnBreak(prevText) || hasSpeakerOrTurnBreak(nextText)) return false;
  if (SOUND_ANNOTATION.test(prevText) || SOUND_ANNOTATION.test(nextText)) return false;
  if (options.translations?.lines) {
    const prevSpeakers = translationSpeakersForCue(options.translations.lines[prevCue.id]?.vi, options.translations.characterRegistry);
    const nextSpeakers = translationSpeakersForCue(options.translations.lines[nextCue.id]?.vi, options.translations.characterRegistry);
    if (prevSpeakers.length > 1 || nextSpeakers.length > 1) return false;
    if (prevSpeakers.length === 1 && nextSpeakers.length === 1 && prevSpeakers[0] !== nextSpeakers[0]) return false;
    if (prevSpeakers.length !== nextSpeakers.length && (prevSpeakers.length > 0 || nextSpeakers.length > 0)) return false;
  }

  // Respect clear silence gaps when present in reliable timestamps.
  const gapMs = nextCue.startMs - prevCue.endMs;
  if (!Number.isFinite(gapMs) || gapMs < -200 || gapMs > MAX_MERGE_GAP_MS) return false;

  // Enforce strict length & duration caps so exercises stay manageable.
  const groupText = groupCues.map(c => normalizeText(c.text)).join(' ');
  const combinedWords = countWords(groupText) + nextWords;
  if (combinedWords > MAX_GROUP_WORDS) return false;
  const combinedDurationMs = nextCue.endMs - groupCues[0].startMs;
  if (!Number.isFinite(combinedDurationMs) || combinedDurationMs <= 0 || combinedDurationMs > MAX_GROUP_DURATION_MS) return false;

  // Never merge after terminal punctuation or trailing dash pause.
  if (TERMINAL_PUNCTUATION.test(prevText) || /(?:--|—)$/u.test(prevText)) return false;

  const endsWithPauseComma = /[,;:]$/u.test(prevText);
  const tailWord = lastWordLower(prevText);
  const danglingTail = DANGLING_END_WORDS.has(tailWord);
  const nextStartsLower = /^\p{Ll}/u.test(nextText);
  const nextStartsNewTurn = NEW_TURN_STARTER.test(nextText);

  if (nextStartsNewTurn && !danglingTail && !endsWithPauseComma) return false;

  // Signal 1: Explicit continuation comma/semicolon or dangling function/clause word (preposition/article/conjunction/auxiliary).
  if (endsWithPauseComma || danglingTail) {
    if (nextStartsLower || CLAUSE_SUBJECT_START.test(nextText)) return true;
    // Allow dangling determiner/preposition/conjunction before a proper noun (e.g. "in" + "New York.").
    if (danglingTail && prevWords <= 9) return true;
  }

  // Signal 2: Complement-taking verb/predicate continuing into a lowercase complementizer/wh-clause (e.g. "I don't know" + "what to say.").
  if (nextStartsLower && COMPLEMENT_TAIL_WORDS.has(tailWord) && COMPLEMENT_STARTER.test(nextText)) {
    return true;
  }

  // Signal 3: Leading subordinate clause ("If I had known you were coming") continuing into its main clause ("I would have waited for you.").
  if (SUBORDINATOR_START.test(groupText) && countWords(groupText) <= 8 && CLAUSE_SUBJECT_START.test(nextText)) {
    return true;
  }

  return false;
}

/**
 * Build temporary dictation practice items for an episode without modifying source cues,
 * cue IDs, translations, or legacy progress.
 *
 * @param {import('../subtitles/srt.js').Cue[]} cues
 * @param {{
 *   srtVersion?: number,
 *   protectedCueIds?: Iterable<string>,
 *   preservedGroupIds?: Iterable<string>,
 *   translations?: {lines?: Record<string, {vi?: string}>, characterRegistry?: Record<string, unknown>},
 * }} [options]
 * @returns {DictationItem[]}
 */
export function buildDictationGroups(cues, options = {}) {
  if (!Array.isArray(cues) || !cues.length) return [];
  const srtVersion = Number.isSafeInteger(options.srtVersion) && options.srtVersion >= 1 ? options.srtVersion : 1;
  const protectedCueIds = options.protectedCueIds ? new Set(options.protectedCueIds) : new Set();

  /** @type {Map<number, {id: string, cueIds: string[]}>} */
  const preservedByStart = new Map();
  const reservedCueIds = new Set(protectedCueIds);
  if (options.preservedGroupIds) {
    const indexById = new Map(cues.map((cue, idx) => [cue.id, idx]));
    for (const groupId of options.preservedGroupIds) {
      if (!isValidDictationKey(groupId, cues, srtVersion)) continue;
      const parsed = parseDictationGroupId(groupId);
      if (!parsed) continue;
      if (parsed.cueIds.some(id => reservedCueIds.has(id))) continue;
      const firstIndex = indexById.get(parsed.cueIds[0]);
      if (firstIndex === undefined) continue;
      preservedByStart.set(firstIndex, { id: groupId, cueIds: parsed.cueIds });
      for (const id of parsed.cueIds) reservedCueIds.add(id);
    }
  }

  /** @type {DictationItem[]} */
  const items = [];
  let i = 0;
  while (i < cues.length) {
    const preserved = preservedByStart.get(i);
    if (preserved) {
      const groupCues = cues.slice(i, i + preserved.cueIds.length);
      const first = groupCues[0];
      const last = groupCues[groupCues.length - 1];
      items.push({
        id: preserved.id,
        index: items.length + 1,
        anchorCueId: first.id,
        cueIds: [...preserved.cueIds],
        isGroup: true,
        startMs: first.startMs,
        endMs: last.endMs,
        text: groupCues.map(c => normalizeText(c.text)).join(' '),
      });
      i += preserved.cueIds.length;
      continue;
    }

    const groupCues = [cues[i]];
    while (i + groupCues.length < cues.length) {
      const candidate = cues[i + groupCues.length];
      if (!shouldMergeDictationCues(groupCues, candidate, {
        protectedCueIds: reservedCueIds,
        translations: options.translations,
      })) {
        break;
      }
      groupCues.push(candidate);
    }
    const first = groupCues[0];
    const last = groupCues[groupCues.length - 1];
    const cueIds = groupCues.map(c => c.id);
    const isGroup = groupCues.length > 1;
    // Preserve repeated words verbatim per 9.66 (cannot distinguish true speech repetition from ASR duplicate from text alone).
    const text = isGroup
      ? groupCues.map(c => normalizeText(c.text)).join(' ')
      : first.text;
    items.push({
      id: isGroup ? `grp:v${srtVersion}:${cueIds.join('+')}` : first.id,
      index: items.length + 1,
      anchorCueId: first.id,
      cueIds,
      isGroup,
      startMs: first.startMs,
      endMs: last.endMs,
      text,
    });
    i += groupCues.length;
  }
  return items;
}

/**
 * Find the dictation item corresponding to either a group ID or any source cue ID inside a group.
 * @param {DictationItem[]} items
 * @param {string | null | undefined} cueOrGroupId
 */
export function findDictationItem(items, cueOrGroupId) {
  if (!cueOrGroupId || !Array.isArray(items) || !items.length) return null;
  return items.find(item => item.id === cueOrGroupId)
    ?? items.find(item => item.cueIds.includes(cueOrGroupId))
    ?? null;
}
