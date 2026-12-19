// @ts-check

/**
 * V7a interactive word/phrase selection & dual-goal state machine for Sổ Note.
 * Pure, deterministic state transitions following section V7 (line 506-510).
 */

/**
 * @typedef {{
 *   raw: string,
 *   start: number,
 *   end: number,
 *   wordIndex: number | null,
 *   word: string,
 * }} NoteToken
 *
 * @typedef {import('./notes.js').NoteSelectionItem} NoteSelectionItem
 *
 * @typedef {{
 *   text: string,
 *   tokens: NoteToken[],
 *   wordTokens: NoteToken[],
 *   items: NoteSelectionItem[],
 *   activeId: string | null,
 *   nextSeq: number,
 *   lastMiddleSplit: {
 *     removedIndex: number,
 *     leftId: string,
 *     rightId: string,
 *     original: NoteSelectionItem,
 *   } | null,
 * }} NoteSelectionState
 */

const WORD_CHAR_RE = /[\p{L}\p{N}]/u;
const OUTER_PUNCT_RE = /^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu;

/** @param {string} text @returns {{tokens: NoteToken[], wordTokens: NoteToken[]}} */
export function tokenizeNoteSentence(text) {
  const safe = typeof text === 'string' ? text : '';
  /** @type {NoteToken[]} */
  const tokens = [];
  /** @type {NoteToken[]} */
  const wordTokens = [];
  const regex = /\s+|\S+/gu;
  let match;
  let wordIndex = 0;
  while ((match = regex.exec(safe)) !== null) {
    const raw = match[0];
    const start = match.index;
    const end = start + raw.length;
    const isWord = !/^\s+$/u.test(raw) && WORD_CHAR_RE.test(raw);
    const cleaned = isWord ? raw.replace(OUTER_PUNCT_RE, '') : '';
    const token = {
      raw,
      start,
      end,
      wordIndex: isWord && cleaned ? wordIndex++ : null,
      word: cleaned,
    };
    tokens.push(token);
    if (token.wordIndex !== null) wordTokens.push(token);
  }
  return { tokens, wordTokens };
}

/**
 * Slice exact phrase text from the original sentence using inclusive word indices.
 * Trims outer non-word punctuation while preserving internal punctuation/spaces.
 *
 * @param {NoteToken[]} wordTokens
 * @param {string} text
 * @param {number} startIndex
 * @param {number} endIndex
 */
export function slicePhraseText(wordTokens, text, startIndex, endIndex) {
  const first = wordTokens[startIndex];
  const last = wordTokens[endIndex];
  if (!first || !last) return '';
  return text.slice(first.start, last.end).replace(OUTER_PUNCT_RE, '').trim();
}

/**
 * Allocate a guaranteed-unique selection ID that never collides with existing items
 * even after removing ranges and reloading from storage.
 *
 * @param {Iterable<string>} usedIds
 * @param {number} startSeq
 */
function allocateSelectionId(usedIds, startSeq = 1) {
  const used = usedIds instanceof Set ? usedIds : new Set(usedIds);
  let seq = Math.max(1, Number.isInteger(startSeq) ? startSeq : 1);
  for (const id of used) {
    const match = /^sel-(\d+)$/.exec(id);
    if (match) seq = Math.max(seq, Number(match[1]) + 1);
  }
  while (used.has(`sel-${seq}`)) seq++;
  const id = `sel-${seq}`;
  used.add(id);
  return { id, nextSeq: seq + 1 };
}

/**
 * @param {string} text
 * @param {NoteSelectionItem[] | undefined} initialSelections
 * @returns {NoteSelectionState}
 */
export function createNoteSelectionState(text, initialSelections = []) {
  const { tokens, wordTokens } = tokenizeNoteSentence(text);
  const maxWord = wordTokens.length - 1;
  /** @type {NoteSelectionItem[]} */
  const items = [];
  const usedIds = new Set();
  let seq = 1;
  for (const raw of initialSelections ?? []) {
    if (!raw || !Number.isInteger(raw.startIndex) || !Number.isInteger(raw.endIndex)) continue;
    if (raw.startIndex < 0 || raw.endIndex < raw.startIndex || raw.endIndex > maxWord) continue;
    const sliced = slicePhraseText(wordTokens, text, raw.startIndex, raw.endIndex);
    if (!sliced) continue;
    let id = typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : '';
    if (!id || usedIds.has(id)) {
      const allocated = allocateSelectionId(usedIds, seq);
      id = allocated.id;
      seq = allocated.nextSeq;
    } else {
      usedIds.add(id);
      const match = /^sel-(\d+)$/.exec(id);
      if (match) seq = Math.max(seq, Number(match[1]) + 1);
    }
    items.push({
      id,
      startIndex: raw.startIndex,
      endIndex: raw.endIndex,
      text: sliced,
      pronunciation: Boolean(raw.pronunciation),
      usage: Boolean(raw.usage),
      locked: Boolean(raw.locked || raw.pronunciation || raw.usage),
    });
  }
  items.sort((a, b) => a.startIndex - b.startIndex || a.endIndex - b.endIndex);
  const { nextSeq } = allocateSelectionId(usedIds, seq);
  return {
    text,
    tokens,
    wordTokens,
    items,
    activeId: null,
    nextSeq: Math.max(seq, nextSeq - 1),
    lastMiddleSplit: null,
  };
}

/** @param {NoteSelectionState} state @returns {NoteSelectionItem[]} */
export function serializeSelections(state) {
  return state.items
    .map((item) => ({
      id: item.id,
      startIndex: item.startIndex,
      endIndex: item.endIndex,
      text: item.text,
      pronunciation: Boolean(item.pronunciation),
      usage: Boolean(item.usage),
      locked: Boolean(item.locked || item.pronunciation || item.usage),
    }))
    .sort((a, b) => a.startIndex - b.startIndex || a.endIndex - b.endIndex);
}

/**
 * Apply a word click according to the locked V7a selection/edit specification:
 * - At most one unlocked active phrase at a time; clicking adjacent free word extends it.
 * - Non-adjacent word or word next to a locked phrase starts a new separate phrase.
 * - Clicking a single selected word deletes the selection item (keeps Note).
 * - Clicking first/last word shrinks the phrase and keeps its goals + lock.
 * - Clicking a middle word splits into two unticked unlocked items; clicking that exact
 *   middle word again before any other action restores the original phrase and its ticks.
 *
 * @param {NoteSelectionState} state
 * @param {number} wordIndex
 * @returns {NoteSelectionState}
 */
export function toggleWordInState(state, wordIndex) {
  if (!Number.isInteger(wordIndex) || wordIndex < 0 || wordIndex >= state.wordTokens.length) return state;

  const existingIndex = state.items.findIndex(
    (item) => wordIndex >= item.startIndex && wordIndex <= item.endIndex,
  );

  // Case A: Clicking an already-selected word.
  if (existingIndex >= 0) {
    const sel = state.items[existingIndex];
    // A1: Only word in item -> remove item.
    if (sel.startIndex === sel.endIndex) {
      const items = state.items.filter((_, idx) => idx !== existingIndex);
      return {
        ...state,
        items,
        activeId: state.activeId === sel.id ? null : state.activeId,
        lastMiddleSplit: null,
      };
    }
    // A2: First or last word -> shrink and keep goals + lock.
    if (wordIndex === sel.startIndex || wordIndex === sel.endIndex) {
      const nextStart = wordIndex === sel.startIndex ? sel.startIndex + 1 : sel.startIndex;
      const nextEnd = wordIndex === sel.endIndex ? sel.endIndex - 1 : sel.endIndex;
      const updated = {
        ...sel,
        startIndex: nextStart,
        endIndex: nextEnd,
        text: slicePhraseText(state.wordTokens, state.text, nextStart, nextEnd),
      };
      const items = state.items.map((item, idx) => (idx === existingIndex ? updated : item));
      return {
        ...state,
        items,
        lastMiddleSplit: null,
      };
    }
    // A3: Middle word -> split into two unticked unlocked items; remember original for immediate undo.
    const usedIds = new Set(state.items.map((item) => item.id));
    const leftAlloc = allocateSelectionId(usedIds, state.nextSeq);
    const rightAlloc = allocateSelectionId(usedIds, leftAlloc.nextSeq);
    const leftId = leftAlloc.id;
    const rightId = rightAlloc.id;
    const seq = rightAlloc.nextSeq;
    const leftItem = {
      id: leftId,
      startIndex: sel.startIndex,
      endIndex: wordIndex - 1,
      text: slicePhraseText(state.wordTokens, state.text, sel.startIndex, wordIndex - 1),
      pronunciation: false,
      usage: false,
      locked: false,
    };
    const rightItem = {
      id: rightId,
      startIndex: wordIndex + 1,
      endIndex: sel.endIndex,
      text: slicePhraseText(state.wordTokens, state.text, wordIndex + 1, sel.endIndex),
      pronunciation: false,
      usage: false,
      locked: false,
    };
    const items = [
      ...state.items.slice(0, existingIndex),
      leftItem,
      rightItem,
      ...state.items.slice(existingIndex + 1),
    ];
    return {
      ...state,
      items,
      activeId: null,
      nextSeq: seq,
      lastMiddleSplit: {
        removedIndex: wordIndex,
        leftId,
        rightId,
        original: { ...sel },
      },
    };
  }

  // Case B: Clicking an unselected word.
  // B1: Immediate undo of a middle-word split.
  if (state.lastMiddleSplit && state.lastMiddleSplit.removedIndex === wordIndex) {
    const { leftId, rightId, original } = state.lastMiddleSplit;
    const hasBoth = state.items.some((i) => i.id === leftId) && state.items.some((i) => i.id === rightId);
    if (hasBoth) {
      const remaining = state.items.filter((i) => i.id !== leftId && i.id !== rightId);
      const items = [...remaining, { ...original }].sort(
        (a, b) => a.startIndex - b.startIndex || a.endIndex - b.endIndex,
      );
      return {
        ...state,
        items,
        activeId: original.locked ? null : original.id,
        lastMiddleSplit: null,
      };
    }
  }

  // B2: Extend currently-assembling unlocked active phrase if directly adjacent.
  if (state.activeId) {
    const activeIdx = state.items.findIndex((i) => i.id === state.activeId);
    const activeItem = activeIdx >= 0 ? state.items[activeIdx] : null;
    if (activeItem && !activeItem.locked
      && (wordIndex === activeItem.startIndex - 1 || wordIndex === activeItem.endIndex + 1)) {
      const nextStart = Math.min(activeItem.startIndex, wordIndex);
      const nextEnd = Math.max(activeItem.endIndex, wordIndex);
      const extended = {
        ...activeItem,
        startIndex: nextStart,
        endIndex: nextEnd,
        text: slicePhraseText(state.wordTokens, state.text, nextStart, nextEnd),
      };
      const items = state.items.map((item, idx) => (idx === activeIdx ? extended : item))
        .sort((a, b) => a.startIndex - b.startIndex || a.endIndex - b.endIndex);
      return {
        ...state,
        items,
        lastMiddleSplit: null,
      };
    }
  }

  // B3: Start a new phrase item.
  const usedIds = new Set(state.items.map((item) => item.id));
  const { id: newId, nextSeq: seq } = allocateSelectionId(usedIds, state.nextSeq);
  const created = {
    id: newId,
    startIndex: wordIndex,
    endIndex: wordIndex,
    text: slicePhraseText(state.wordTokens, state.text, wordIndex, wordIndex),
    pronunciation: false,
    usage: false,
    locked: false,
  };
  const items = [...state.items, created].sort(
    (a, b) => a.startIndex - b.startIndex || a.endIndex - b.endIndex,
  );
  return {
    ...state,
    items,
    activeId: newId,
    nextSeq: seq,
    lastMiddleSplit: null,
  };
}

/**
 * Toggle a goal ('pronunciation' | 'usage') on a phrase item.
 * First tick permanently locks the phrase's boundary (even if later unticked).
 *
 * @param {NoteSelectionState} state
 * @param {string} itemId
 * @param {'pronunciation' | 'usage'} goal
 * @returns {NoteSelectionState}
 */
export function toggleGoalInState(state, itemId, goal) {
  if (goal !== 'pronunciation' && goal !== 'usage') return state;
  const idx = state.items.findIndex((i) => i.id === itemId);
  if (idx < 0) return state;
  const target = state.items[idx];
  const nextVal = !target[goal];
  const nextLocked = target.locked || nextVal;
  const updated = {
    ...target,
    [goal]: nextVal,
    locked: nextLocked,
  };
  const items = state.items.map((item, i) => (i === idx ? updated : item));
  return {
    ...state,
    items,
    activeId: nextVal && state.activeId === itemId ? null : state.activeId,
    lastMiddleSplit: null,
  };
}

/**
 * Render the interactive V7a word selector + dual goal boxes for a Note.
 *
 * @param {{
 *   document: Document,
 *   note: import('./notes.js').StoredNote,
 *   state: NoteSelectionState,
 *   onWordClick: (wordIndex: number) => void,
 *   onGoalClick: (itemId: string, goal: 'pronunciation' | 'usage') => void,
 * }} opts
 */
export function buildNoteSelectionFragment({ document, state, onWordClick, onGoalClick }) {
  const wrap = document.createElement('div');
  wrap.className = 'v7-selector';

  // Sentence word buttons
  const sentence = document.createElement('div');
  sentence.className = 'v7-sentence';
  sentence.setAttribute('role', 'group');
  sentence.setAttribute('aria-label', 'Chọn từ hoặc cụm cần luyện');

  for (const token of state.tokens) {
    if (token.wordIndex === null) {
      sentence.append(document.createTextNode(token.raw));
      continue;
    }
    const wIdx = token.wordIndex;
    const itemIdx = state.items.findIndex((it) => wIdx >= it.startIndex && wIdx <= it.endIndex);
    const selectedItem = itemIdx >= 0 ? state.items[itemIdx] : null;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'v7-word-btn';
    btn.dataset.wordIndex = String(wIdx);
    btn.dataset.selected = String(Boolean(selectedItem));
    if (selectedItem) {
      btn.dataset.groupSlot = String(itemIdx % 4);
      btn.dataset.selectionId = selectedItem.id;
    }
    btn.setAttribute('aria-pressed', String(Boolean(selectedItem)));
    btn.textContent = token.raw;
    btn.addEventListener('click', () => onWordClick(wIdx));
    sentence.append(btn);
  }
  wrap.append(sentence);

  // Selected phrase goal rows
  if (state.items.length) {
    const phrases = document.createElement('div');
    phrases.className = 'v7-phrases';
    state.items.forEach((item, idx) => {
      const row = document.createElement('div');
      row.className = 'v7-phrase-row';
      row.dataset.selectionId = item.id;
      row.dataset.groupSlot = String(idx % 4);

      const label = document.createElement('span');
      label.className = 'v7-phrase-label';
      label.textContent = item.text;

      const goals = document.createElement('div');
      goals.className = 'v7-goal-boxes';
      goals.setAttribute('role', 'group');
      goals.setAttribute('aria-label', `Mục đích luyện cho “${item.text}”`);

      for (const [key, title] of /** @type {const} */ ([
        ['pronunciation', 'Luyện phát âm'],
        ['usage', 'Luyện sử dụng'],
      ])) {
        const active = Boolean(item[key]);
        const box = document.createElement('button');
        box.type = 'button';
        box.className = 'v7-goal-box';
        box.dataset.goal = key;
        box.dataset.selectionId = item.id;
        box.setAttribute('aria-pressed', String(active));
        const check = document.createElement('span');
        check.className = 'v7-goal-check';
        check.setAttribute('aria-hidden', 'true');
        check.textContent = active ? '✓' : '';
        const textSpan = document.createElement('span');
        textSpan.textContent = title;
        box.append(check, textSpan);
        box.addEventListener('click', () => onGoalClick(item.id, key));
        goals.append(box);
      }

      row.append(label, goals);
      phrases.append(row);
    });
    wrap.append(phrases);
  }

  return wrap;
}
