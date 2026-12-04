const TOKEN = /\p{N}+(?:\.\p{N}+)+|[\p{L}\p{M}\p{N}]+(?:['’‘ʼ＇][\p{L}\p{M}\p{N}]+)*|\./gu;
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
 * Aligns a typed answer to one English cue, including sentence periods in the source.
 * @param {string} expected
 * @param {string} answer
 */
export function checkDictation(expected, answer) {
  const source = readTokens(expected.replace(/\[[^\]]*\]/gu, ' '));
  const expectedCount = source.filter((token) => token !== '.').length;
  if (!expectedCount) return { tokens: [], expectedCount, complete: false };

  const reference = source.map(comparable);
  const hasPeriods = reference.length > expectedCount;
  const typed = readTokens(answer).filter((token) => hasPeriods || token !== '.').map(comparable);
  const aliases = reference.map((word) => OPTIONAL_APOSTROPHES.has(word) ? word.replace("'", '') : undefined);
  const matches = (row, column) => reference[row] === typed[column] || aliases[row] === typed[column];
  if (typed.length === reference.length && reference.every((_, index) => matches(index, index))) {
    return { tokens: source.map(revealed), expectedCount, complete: true };
  }

  const width = typed.length + 1;
  const size = (reference.length + 1) * width;
  if (size > MAX_ALIGNMENT_CELLS) {
    // For abnormally large cues or pasted answers, retain verified edges without a quadratic allocation.
    const shared = Math.min(reference.length, typed.length);
    let prefix = 0;
    let suffix = 0;
    while (prefix < shared && matches(prefix, prefix)) prefix++;
    while (suffix < shared - prefix && matches(reference.length - 1 - suffix, typed.length - 1 - suffix)) suffix++;
    const middleLength = Math.max(reference.length, typed.length) - prefix - suffix;
    return {
      tokens: [...source.slice(0, prefix).map(revealed), ...Array(middleLength).fill(MASK),
        ...source.slice(reference.length - suffix).map(revealed)],
      expectedCount,
      complete: false,
    };
  }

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

  const tokens = [];
  let row = 0;
  let column = 0;
  while (row < reference.length || column < typed.length) {
    const index = row * width + column;
    const same = column < typed.length && matches(row, column);
    if (row < reference.length && column < typed.length
      && cost[index] === cost[index + width + 1] + (same ? -1 : edit)) {
      tokens.push(same ? revealed(source[row]) : MASK);
      row++;
      column++;
    } else {
      tokens.push(MASK);
      if (row < reference.length && cost[index] === cost[index + width] + edit) row++;
      else column++;
    }
  }
  return { tokens, expectedCount, complete: false };
}
