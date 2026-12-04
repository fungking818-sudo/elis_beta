const WORD = /[\p{L}\p{M}\p{N}]+(?:['’‘ʼ＇][\p{L}\p{M}\p{N}]+)*/gu;
const MASK = Object.freeze({ text: '**', matched: false });
const MAX_ALIGNMENT_CELLS = 1_000_000;

function comparable(word) {
  return word.normalize('NFKC').replace(/[’‘ʼ]/gu, "'").toLowerCase();
}

function revealed(text) {
  return { text, matched: true };
}

/**
 * Aligns a typed answer to one English cue. Only exact matches disclose the reference word.
 * @param {string} expected
 * @param {string} answer
 */
export function checkDictation(expected, answer) {
  const words = expected.replace(/\[[^\]]*\]/gu, ' ').match(WORD) ?? [];
  const expectedCount = words.length;
  if (!expectedCount) return { tokens: [], expectedCount, complete: false };

  const reference = words.map(comparable);
  const typed = (answer.match(WORD) ?? []).map(comparable);
  if (typed.length === expectedCount && reference.every((word, index) => word === typed[index])) {
    return { tokens: words.map(revealed), expectedCount, complete: true };
  }

  const width = typed.length + 1;
  const size = (expectedCount + 1) * width;
  if (size > MAX_ALIGNMENT_CELLS) {
    // For abnormally large cues or pasted answers, retain verified edges without a quadratic allocation.
    const shared = Math.min(expectedCount, typed.length);
    let prefix = 0;
    let suffix = 0;
    while (prefix < shared && reference[prefix] === typed[prefix]) prefix++;
    while (suffix < shared - prefix && reference.at(-1 - suffix) === typed.at(-1 - suffix)) suffix++;
    const middleLength = Math.max(expectedCount, typed.length) - prefix - suffix;
    return {
      tokens: [...words.slice(0, prefix).map(revealed), ...Array(middleLength).fill(MASK),
        ...words.slice(expectedCount - suffix).map(revealed)],
      expectedCount,
      complete: false,
    };
  }

  // Minimize edits first, then prefer an alignment with more matching words.
  const edit = Math.min(expectedCount, typed.length) + 1;
  const cost = new Int32Array(size);
  for (let row = expectedCount; row >= 0; row--) {
    for (let column = typed.length; column >= 0; column--) {
      const index = row * width + column;
      if (row === expectedCount) cost[index] = (typed.length - column) * edit;
      else if (column === typed.length) cost[index] = (expectedCount - row) * edit;
      else cost[index] = Math.min(
        cost[index + width + 1] + (reference[row] === typed[column] ? -1 : edit),
        cost[index + width] + edit,
        cost[index + 1] + edit,
      );
    }
  }

  const tokens = [];
  let row = 0;
  let column = 0;
  while (row < expectedCount || column < typed.length) {
    const index = row * width + column;
    const same = reference[row] === typed[column];
    if (row < expectedCount && column < typed.length
      && cost[index] === cost[index + width + 1] + (same ? -1 : edit)) {
      tokens.push(same ? revealed(words[row]) : MASK);
      row++;
      column++;
    } else {
      tokens.push(MASK);
      if (row < expectedCount && cost[index] === cost[index + width] + edit) row++;
      else column++;
    }
  }
  return { tokens, expectedCount, complete: false };
}
