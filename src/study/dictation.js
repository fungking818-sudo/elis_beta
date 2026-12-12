const TOKEN = /\p{N}+(?:\.\p{N}+)+|[\p{L}\p{M}\p{N}]+(?:['’‘ʼ＇][\p{L}\p{M}\p{N}]+)*|\./gu;
const MASKABLE_CHAR = /[\p{L}\p{M}\p{N}]/u;
const MASK = Object.freeze({ text: '**', matched: false });
const MAX_ALIGNMENT_CELLS = 1_000_000;
const OPTIONAL_APOSTROPHES = new Set([
  "i'm", "you're", "they're", "i've", "you've", "we've", "they've", "you'll", "they'll",
  "don't", "doesn't", "didn't", "isn't", "aren't", "wasn't", "weren't", "haven't", "hasn't", "hadn't",
  "couldn't", "wouldn't", "shouldn't", "mustn't", "that's", "there's", "what's", "who's",
]);
const TITLES = new Set(['dr', 'mr', 'mrs', 'ms', 'prof']);

function comparable(word) {
  return word.normalize('NFKC').replace(/[’‘ʼ]/gu, "'").toLowerCase();
}

function readTokens(text) {
  const tokens = [];
  const matches = [...text.matchAll(TOKEN)];
  for (const [position, match] of matches.entries()) {
    const [token] = match;
    const index = match.index;
    if (token !== '.') {
      tokens.push(token);
      continue;
    }
    if (!tokens.length || text[index - 1] === '.' || text[index + 1] === '.') continue;
    const previous = matches[position - 1];
    const next = matches[position + 1];
    if (next?.index === index + 1) continue;
    if (next && previous.index + previous[0].length === index && TITLES.has(previous[0].toLowerCase())) continue;
    tokens.push(token);
  }
  return tokens;
}

function revealed(text) {
  return { text, matched: true };
}

/**
 * Count maskable letter/digit characters in a source word.
 * @param {string} word
 */
export function hintableLength(word) {
  let count = 0;
  for (const char of Array.from(word)) {
    if (MASKABLE_CHAR.test(char)) count++;
  }
  return count;
}

/**
 * Format a progressive letter hint for one source word (e.g. "leave" -> "l____", "le___", "leave").
 * Preserves internal apostrophes/punctuation without leaking unrevealed letters.
 * @param {string} word
 * @param {number} revealedLetters
 */
export function formatHintWord(word, revealedLetters) {
  const limit = Math.max(0, Math.floor(revealedLetters));
  let shown = 0;
  let output = '';
  for (const char of Array.from(word)) {
    if (!MASKABLE_CHAR.test(char)) {
      output += char;
    } else if (shown < limit) {
      output += char;
      shown++;
    } else {
      output += '_';
    }
  }
  return output;
}

/**
 * Detailed alignment distinguishing matched, wrong, missing, extra spoken words and sentence periods.
 * Keeps the exact period and apostrophe rules of checkDictation.
 * @param {string} expected
 * @param {string} answer
 */
export function analyzeDictation(expected, answer) {
  const source = readTokens(expected.replace(/\[[^\]]*\]/gu, ' '));
  const wordIndexBySource = [];
  let expectedCount = 0;
  for (const token of source) {
    if (token === '.') wordIndexBySource.push(null);
    else wordIndexBySource.push(expectedCount++);
  }
  if (!expectedCount) {
    return {
      tokens: [],
      items: [],
      words: [],
      expectedCount: 0,
      complete: false,
      summary: {
        expectedWords: 0, matchedWords: 0, wrongWords: 0, missingWords: 0,
        extraWords: 0, punctuationErrors: 0, complete: false,
      },
      firstIncorrectWord: null,
    };
  }

  const reference = source.map(comparable);
  const hasPeriods = reference.length > expectedCount;
  const typedRaw = readTokens(answer).filter((token) => hasPeriods || token !== '.');
  const typed = typedRaw.map(comparable);
  const aliases = reference.map((word) => OPTIONAL_APOSTROPHES.has(word) ? word.replace("'", '') : undefined);
  const matches = (row, column) => reference[row] === typed[column] || aliases[row] === typed[column];

  const tokens = [];
  const items = [];
  /** @type {{wordIndex: number, text: string, status: 'match' | 'wrong' | 'missing'}[]} */
  const words = new Array(expectedCount);
  let matchedWords = 0;
  let wrongWords = 0;
  let missingWords = 0;
  let extraWords = 0;
  let punctuationErrors = 0;

  const recordSourceWord = (row, status, typedWord) => {
    const wordIndex = wordIndexBySource[row];
    const sourceWord = source[row];
    words[wordIndex] = { wordIndex, text: sourceWord, status };
    if (status === 'match') matchedWords++;
    else if (status === 'wrong') wrongWords++;
    else missingWords++;
    items.push({
      kind: status,
      text: status === 'match' ? sourceWord : '**',
      matched: status === 'match',
      isPunctuation: false,
      wordIndex,
      sourceWord,
      ...(typedWord !== undefined ? { typedWord } : {}),
    });
  };

  if (typed.length === reference.length && reference.every((_, index) => matches(index, index))) {
    for (let row = 0; row < source.length; row++) {
      tokens.push(revealed(source[row]));
      if (source[row] === '.') {
        items.push({ kind: 'match', text: '.', matched: true, isPunctuation: true, wordIndex: null, sourceWord: '.' });
      } else {
        recordSourceWord(row, 'match', typedRaw[row]);
      }
    }
    return {
      tokens,
      items,
      words,
      expectedCount,
      complete: true,
      summary: {
        expectedWords: expectedCount, matchedWords, wrongWords: 0, missingWords: 0,
        extraWords: 0, punctuationErrors: 0, complete: true,
      },
      firstIncorrectWord: null,
    };
  }

  const width = typed.length + 1;
  const size = (reference.length + 1) * width;
  if (size > MAX_ALIGNMENT_CELLS) {
    const shared = Math.min(reference.length, typed.length);
    let prefix = 0;
    let suffix = 0;
    while (prefix < shared && matches(prefix, prefix)) prefix++;
    while (suffix < shared - prefix && matches(reference.length - 1 - suffix, typed.length - 1 - suffix)) suffix++;
    const middleLength = Math.max(reference.length, typed.length) - prefix - suffix;
    const sourceMiddleEnd = reference.length - suffix;
    const typedMiddleEnd = typed.length - suffix;

    for (let row = 0; row < prefix; row++) {
      tokens.push(revealed(source[row]));
      if (source[row] === '.') items.push({ kind: 'match', text: '.', matched: true, isPunctuation: true, wordIndex: null, sourceWord: '.' });
      else recordSourceWord(row, 'match', typedRaw[row]);
    }
    for (let i = 0; i < middleLength; i++) tokens.push(MASK);
    const paired = Math.min(sourceMiddleEnd - prefix, typedMiddleEnd - prefix);
    for (let i = 0; i < paired; i++) {
      const row = prefix + i;
      const col = prefix + i;
      if (source[row] === '.') {
        punctuationErrors++;
        items.push({ kind: 'punctuation', text: '**', matched: false, isPunctuation: true, wordIndex: null, sourceWord: '.' });
        if (typedRaw[col] !== '.') {
          extraWords++;
          items.push({ kind: 'extra', text: '**', matched: false, isPunctuation: false, wordIndex: null, typedWord: typedRaw[col] });
        }
      } else if (typedRaw[col] === '.') {
        punctuationErrors++;
        items.push({ kind: 'punctuation', text: '**', matched: false, isPunctuation: true, wordIndex: null, typedWord: '.' });
        recordSourceWord(row, 'missing');
      } else {
        recordSourceWord(row, 'wrong', typedRaw[col]);
      }
    }
    for (let row = prefix + paired; row < sourceMiddleEnd; row++) {
      if (source[row] === '.') {
        punctuationErrors++;
        items.push({ kind: 'punctuation', text: '**', matched: false, isPunctuation: true, wordIndex: null, sourceWord: '.' });
      } else {
        recordSourceWord(row, 'missing');
      }
    }
    for (let col = prefix + paired; col < typedMiddleEnd; col++) {
      if (typedRaw[col] === '.') {
        punctuationErrors++;
        items.push({ kind: 'punctuation', text: '**', matched: false, isPunctuation: true, wordIndex: null, typedWord: '.' });
      } else {
        extraWords++;
        items.push({ kind: 'extra', text: '**', matched: false, isPunctuation: false, wordIndex: null, typedWord: typedRaw[col] });
      }
    }
    for (let offset = 0; offset < suffix; offset++) {
      const row = sourceMiddleEnd + offset;
      const col = typedMiddleEnd + offset;
      tokens.push(revealed(source[row]));
      if (source[row] === '.') items.push({ kind: 'match', text: '.', matched: true, isPunctuation: true, wordIndex: null, sourceWord: '.' });
      else recordSourceWord(row, 'match', typedRaw[col]);
    }
  } else {
    // Minimize edits first, then prefer an alignment with more matching words.
    const edit = Math.min(reference.length, typed.length) + 1;
    const cost = new Int32Array(size);
    for (let row = reference.length; row >= 0; row--) {
      for (let column = typed.length; column >= 0; column--) {
        const index = row * width + column;
        if (row === reference.length) cost[index] = (typed.length - column) * edit;
        else if (column === typed.length) cost[index] = (reference.length - row) * edit;
        else cost[index] = Math.min(
          cost[index + width + 1] + (matches(row, column) ? -1 : edit),
          cost[index + width] + edit,
          cost[index + 1] + edit,
        );
      }
    }

    let row = 0;
    let column = 0;
    while (row < reference.length || column < typed.length) {
      const index = row * width + column;
      const same = column < typed.length && matches(row, column);
      if (row < reference.length && column < typed.length
        && cost[index] === cost[index + width + 1] + (same ? -1 : edit)) {
        tokens.push(same ? revealed(source[row]) : MASK);
        if (same) {
          if (source[row] === '.') {
            items.push({ kind: 'match', text: '.', matched: true, isPunctuation: true, wordIndex: null, sourceWord: '.' });
          } else {
            recordSourceWord(row, 'match', typedRaw[column]);
          }
        } else if (source[row] === '.') {
          punctuationErrors++;
          items.push({ kind: 'punctuation', text: '**', matched: false, isPunctuation: true, wordIndex: null, sourceWord: '.' });
          if (typedRaw[column] !== '.') {
            extraWords++;
            items.push({ kind: 'extra', text: '**', matched: false, isPunctuation: false, wordIndex: null, typedWord: typedRaw[column] });
          }
        } else if (typedRaw[column] === '.') {
          punctuationErrors++;
          items.push({ kind: 'punctuation', text: '**', matched: false, isPunctuation: true, wordIndex: null, typedWord: '.' });
          recordSourceWord(row, 'missing');
        } else {
          recordSourceWord(row, 'wrong', typedRaw[column]);
        }
        row++;
        column++;
      } else {
        tokens.push(MASK);
        if (row < reference.length && cost[index] === cost[index + width] + edit) {
          if (source[row] === '.') {
            punctuationErrors++;
            items.push({ kind: 'punctuation', text: '**', matched: false, isPunctuation: true, wordIndex: null, sourceWord: '.' });
          } else {
            recordSourceWord(row, 'missing');
          }
          row++;
        } else {
          if (typedRaw[column] === '.') {
            punctuationErrors++;
            items.push({ kind: 'punctuation', text: '**', matched: false, isPunctuation: true, wordIndex: null, typedWord: '.' });
          } else {
            extraWords++;
            items.push({ kind: 'extra', text: '**', matched: false, isPunctuation: false, wordIndex: null, typedWord: typedRaw[column] });
          }
          column++;
        }
      }
    }
  }

  const firstIncorrectWord = words.find((entry) => entry && entry.status !== 'match') ?? null;
  return {
    tokens,
    items,
    words,
    expectedCount,
    complete: false,
    summary: {
      expectedWords: expectedCount,
      matchedWords,
      wrongWords,
      missingWords,
      extraWords,
      punctuationErrors,
      complete: false,
    },
    firstIncorrectWord,
  };
}

/**
 * Compute the next progressive hint (letter or full word) for the first incorrect source word.
 * Extra words or punctuation-only errors never reveal a subsequent source word.
 * @param {string} expected
 * @param {string} answer
 * @param {Record<string, {letters: number, revealed?: boolean}>} [currentHints]
 * @param {'letter' | 'word'} [kind]
 */
export function nextDictationHint(expected, answer, currentHints = {}, kind = 'letter') {
  const analysis = analyzeDictation(expected, answer);
  if (!analysis.expectedCount) return { ok: false, reason: 'no-spoken-words', analysis };
  if (analysis.complete) return { ok: false, reason: 'complete', analysis };
  const target = analysis.firstIncorrectWord;
  if (!target) {
    return {
      ok: false,
      reason: analysis.summary.extraWords ? 'extra-only' : 'punctuation-only',
      analysis,
    };
  }
  const key = String(target.wordIndex);
  const fullLength = Math.max(1, hintableLength(target.text));
  const previous = currentHints?.[key];
  const prevLetters = Number.isInteger(previous?.letters) && previous.letters > 0 ? previous.letters : 0;
  const letters = kind === 'word' ? fullLength : Math.min(fullLength, prevLetters + 1);
  const fullWord = kind === 'word' || letters >= fullLength || Boolean(previous?.revealed);
  const nextEntry = { letters: fullWord ? fullLength : letters, ...(fullWord ? { revealed: true } : {}) };
  return {
    ok: true,
    wordIndex: target.wordIndex,
    wordNumber: target.wordIndex + 1,
    status: target.status,
    hintText: fullWord ? target.text : formatHintWord(target.text, letters),
    fullWord,
    entry: nextEntry,
    hints: { ...currentHints, [key]: nextEntry },
    analysis,
  };
}

/**
 * Aligns a typed answer to one English cue, including sentence periods in the source.
 * @param {string} expected
 * @param {string} answer
 */
export function checkDictation(expected, answer) {
  const { tokens, expectedCount, complete } = analyzeDictation(expected, answer);
  return { tokens, expectedCount, complete };
}
