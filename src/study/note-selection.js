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
 * Compute semantic goal key for styling ('none' | 'pronunciation' | 'usage' | 'both').
 * @param {{pronunciation?: boolean, usage?: boolean} | null | undefined} item
 * @returns {'none' | 'pronunciation' | 'usage' | 'both'}
 */
export function getSelectionGoalKind(item) {
  if (!item) return 'none';
  if (item.pronunciation && item.usage) return 'both';
  if (item.pronunciation) return 'pronunciation';
  if (item.usage) return 'usage';
  return 'none';
}

/**
 * Remove one selection item by ID while preserving all other phrases and the Note.
 *
 * @param {NoteSelectionState} state
 * @param {string} itemId
 * @returns {NoteSelectionState}
 */
export function removeSelectionInState(state, itemId) {
  if (!itemId) return state;
  const items = state.items.filter((i) => i.id !== itemId);
  if (items.length === state.items.length) return state;
  return {
    ...state,
    items,
    activeId: state.activeId === itemId ? null : state.activeId,
    lastMiddleSplit: null,
  };
}

/**
 * Apply a contiguous word range `[startIndex, endIndex]` using active brush goals:
 * - Free range -> creates 1 locked phrase with active brush goal(s).
 * - Exact match on an existing phrase -> ADDS any missing brush goals (never removes ticks).
 * - Crosses or spans multiple existing phrases -> preserves boundaries untouched & reports message.
 *
 * @param {NoteSelectionState} state
 * @param {number} rawStart
 * @param {number} rawEnd
 * @param {{pronunciation?: boolean, usage?: boolean}} brush
 * @returns {{
 *   state: NoteSelectionState,
 *   status: 'created' | 'merged' | 'unchanged' | 'overlap' | 'invalid' | 'no-goal',
 *   changed: boolean,
 *   message: string,
 * }}
 */
export function applyRangeInState(state, rawStart, rawEnd, brush) {
  const maxWord = state.wordTokens.length - 1;
  if (maxWord < 0 || !Number.isInteger(rawStart) || !Number.isInteger(rawEnd)) {
    return { state, status: 'invalid', changed: false, message: '' };
  }
  const wantPron = Boolean(brush?.pronunciation);
  const wantUsage = Boolean(brush?.usage);
  if (!wantPron && !wantUsage) {
    return { state, status: 'no-goal', changed: false, message: '' };
  }
  const lo = Math.max(0, Math.min(rawStart, rawEnd));
  const hi = Math.min(maxWord, Math.max(rawStart, rawEnd));
  if (lo > hi) return { state, status: 'invalid', changed: false, message: '' };

  const overlapping = state.items.filter((it) => it.startIndex <= hi && it.endIndex >= lo);
  if (overlapping.length === 1 && overlapping[0].startIndex === lo && overlapping[0].endIndex === hi) {
    const target = overlapping[0];
    const nextPron = Boolean(target.pronunciation || wantPron);
    const nextUsage = Boolean(target.usage || wantUsage);
    const changed = nextPron !== Boolean(target.pronunciation) || nextUsage !== Boolean(target.usage) || !target.locked;
    if (!changed) {
      return { state, status: 'unchanged', changed: false, message: '' };
    }
    const updated = {
      ...target,
      pronunciation: nextPron,
      usage: nextUsage,
      locked: true,
    };
    const items = state.items.map((it) => (it.id === target.id ? updated : it));
    return {
      state: {
        ...state,
        items,
        activeId: state.activeId === target.id ? null : state.activeId,
        lastMiddleSplit: null,
      },
      status: 'merged',
      changed: true,
      message: '',
    };
  }
  if (overlapping.length > 0) {
    return {
      state,
      status: 'overlap',
      changed: false,
      message: 'Selection overlaps an existing phrase. Pick an open span or click × to remove the old phrase first.',
    };
  }

  const text = slicePhraseText(state.wordTokens, state.text, lo, hi);
  if (!text) return { state, status: 'invalid', changed: false, message: '' };
  const usedIds = new Set(state.items.map((i) => i.id));
  const { id, nextSeq } = allocateSelectionId(usedIds, state.nextSeq);
  const created = {
    id,
    startIndex: lo,
    endIndex: hi,
    text,
    pronunciation: wantPron,
    usage: wantUsage,
    locked: true,
  };
  const items = [...state.items, created].sort(
    (a, b) => a.startIndex - b.startIndex || a.endIndex - b.endIndex,
  );
  return {
    state: {
      ...state,
      items,
      activeId: null,
      nextSeq,
      lastMiddleSplit: null,
    },
    status: 'created',
    changed: true,
    message: '',
  };
}

/**
 * Select the whole Note segment `[0, wordTokens.length - 1]`:
 * - If brush has goal(s), delegates to `applyRangeInState` (same overlap & merge rules).
 * - If no brush goal is active: rejects if partial sub-phrases already exist;
 *   if whole segment already selected, returns unchanged; otherwise creates 1 unlocked phrase.
 *
 * @param {NoteSelectionState} state
 * @param {{pronunciation?: boolean, usage?: boolean}} brush
 */
export function selectWholeNoteInState(state, brush) {
  const maxWord = state.wordTokens.length - 1;
  if (maxWord < 0) {
    return { state, status: 'invalid', changed: false, message: '' };
  }
  if (brush?.pronunciation || brush?.usage) {
    const res = applyRangeInState(state, 0, maxWord, brush);
    if (res.status === 'overlap') {
      return {
        ...res,
        message: 'This clip already has custom phrases. Click × to remove them before selecting Whole clip.',
      };
    }
    return res;
  }
  if (state.items.length === 1 && state.items[0].startIndex === 0 && state.items[0].endIndex === maxWord) {
    return { state, status: 'unchanged', changed: false, message: '' };
  }
  if (state.items.length > 0) {
    return {
      state,
      status: 'overlap',
      changed: false,
      message: 'This clip already has custom phrases. Click × to remove them before selecting Whole clip.',
    };
  }
  const text = slicePhraseText(state.wordTokens, state.text, 0, maxWord);
  if (!text) return { state, status: 'invalid', changed: false, message: '' };
  const usedIds = new Set(state.items.map((i) => i.id));
  const { id, nextSeq } = allocateSelectionId(usedIds, state.nextSeq);
  return {
    state: {
      ...state,
      items: [{
        id,
        startIndex: 0,
        endIndex: maxWord,
        text,
        pronunciation: false,
        usage: false,
        locked: false,
      }],
      activeId: id,
      nextSeq,
      lastMiddleSplit: null,
    },
    status: 'created',
    changed: true,
    message: '',
  };
}

/**
 * Create the shared V7.1 top brush bar (2 independent color-only goal toggles + compact hint + cancel anchor).
 *
 * @param {{
 *   document: Document,
 *   brush: {pronunciation: boolean, usage: boolean},
 *   pendingAnchor: {noteId: string, wordIndex: number, wordText: string} | null,
 *   onToggleBrush: (goal: 'pronunciation' | 'usage') => void,
 *   onCancelAnchor: () => void,
 * }} opts
 */
export function createV7BrushBar({ document, brush, pendingAnchor, onToggleBrush, onCancelAnchor }) {
  const bar = document.createElement('div');
  bar.className = 'v7-brush-bar';
  bar.setAttribute('role', 'region');
  bar.setAttribute('aria-label', 'Quick practice goal selector');

  const controls = document.createElement('div');
  controls.className = 'v7-brush-controls';
  controls.setAttribute('role', 'group');
  controls.setAttribute('aria-label', 'Practice goal brush');

  for (const [goal, label] of /** @type {const} */ ([
    ['pronunciation', 'Pronunciation'],
    ['usage', 'Usage'],
  ])) {
    const active = Boolean(brush?.[goal]);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'v7-brush-btn';
    btn.dataset.brushGoal = goal;
    btn.setAttribute('aria-pressed', String(active));
    btn.textContent = label;
    btn.addEventListener('click', () => onToggleBrush(goal));
    controls.append(btn);
  }
  bar.append(controls);

  const hintRow = document.createElement('div');
  hintRow.className = 'v7-brush-hint-row';
  const hint = document.createElement('p');
  hint.className = 'v7-brush-hint secondary';
  hint.setAttribute('role', 'status');
  const brushOn = Boolean(brush?.pronunciation || brush?.usage);
  if (pendingAnchor) {
    hint.textContent = `Start “${pendingAnchor.wordText}” — tap the end word to confirm, or tap again for 1 word.`;
    const cancelBtn = document.createElement('button');
    cancelBtn.type = 'button';
    cancelBtn.className = 'v7-anchor-cancel';
    cancelBtn.textContent = 'Cancel selection';
    cancelBtn.addEventListener('click', () => onCancelAnchor());
    hintRow.append(hint, cancelBtn);
  } else if (brushOn) {
    hint.textContent = 'Drag across words to highlight a phrase, or tap start and end words.';
    hintRow.append(hint);
  } else {
    hint.textContent = 'Toggle a goal above to drag-select phrases, or click individual words.';
    hintRow.append(hint);
  }
  bar.append(hintRow);
  return bar;
}

/**
 * Render the interactive V7.1 word selector + dual color-only goal boxes + drag/2-tap handlers.
 *
 * @param {{
 *   document: Document,
 *   note: import('./notes.js').StoredNote,
 *   state: NoteSelectionState,
 *   brush?: {pronunciation: boolean, usage: boolean},
 *   anchorWordIndex?: number | null,
 *   onWordClick: (wordIndex: number) => void,
 *   onRangeApply?: (startIndex: number, endIndex: number) => void,
 *   onTouchAnchorChange?: (anchor: {wordIndex: number, wordText: string} | null) => void,
 *   onGoalClick: (itemId: string, goal: 'pronunciation' | 'usage') => void,
 *   onRemoveSelection?: (itemId: string) => void,
 *   registerCleanup?: (fn: () => void) => void,
 * }} opts
 */
export function buildNoteSelectionFragment({
  document,
  state,
  brush = { pronunciation: false, usage: false },
  anchorWordIndex = null,
  onWordClick,
  onRangeApply,
  onTouchAnchorChange,
  onGoalClick,
  onRemoveSelection,
  registerCleanup,
}) {
  const brushActive = Boolean(brush?.pronunciation || brush?.usage);
  const brushKind = getSelectionGoalKind(brush);
  const wrap = document.createElement('div');
  wrap.className = 'v7-selector';
  wrap.dataset.brushActive = String(brushActive);
  wrap.dataset.brushKind = brushKind;

  // Sentence word buttons
  const sentence = document.createElement('div');
  sentence.className = 'v7-sentence';
  sentence.setAttribute('role', 'group');
  sentence.setAttribute('aria-label', 'Select words or phrases to practice');

  /** @type {Map<number, HTMLButtonElement>} */
  const wordButtons = new Map();
  let dragState = null;
  let touchStart = null;
  let suppressClickIndex = null;

  function clearDragPreview() {
    for (const btn of wordButtons.values()) {
      delete btn.dataset.dragPreview;
    }
  }

  function paintDragPreview(a, b) {
    const lo = Math.min(a, b);
    const hi = Math.max(a, b);
    for (const [idx, btn] of wordButtons.entries()) {
      if (idx >= lo && idx <= hi) btn.dataset.dragPreview = brushKind;
      else delete btn.dataset.dragPreview;
    }
  }

  function cancelActiveDrag() {
    if (!dragState) return;
    const win = document.defaultView;
    win?.removeEventListener('pointermove', onWindowPointerMove);
    win?.removeEventListener('pointerup', onWindowPointerUp);
    win?.removeEventListener('pointercancel', onWindowPointerCancel);
    win?.removeEventListener('blur', onWindowPointerCancel);
    document.removeEventListener('keydown', onDragKeyDown);
    dragState = null;
    clearDragPreview();
  }

  function findWordIndexAtPoint(clientX, clientY) {
    const el = document.elementFromPoint(clientX, clientY);
    const btn = el?.closest?.('.v7-word-btn');
    if (!btn || !sentence.contains(btn)) return null;
    const idx = Number(btn.dataset.wordIndex);
    return Number.isInteger(idx) ? idx : null;
  }

  function onWindowPointerMove(event) {
    if (!dragState || event.pointerId !== dragState.pointerId) return;
    const idx = findWordIndexAtPoint(event.clientX, event.clientY);
    if (idx !== null && idx !== dragState.currentIndex) {
      dragState.currentIndex = idx;
      paintDragPreview(dragState.startIndex, dragState.currentIndex);
    }
  }

  function onWindowPointerUp(event) {
    if (!dragState || event.pointerId !== dragState.pointerId) return;
    const { startIndex, currentIndex } = dragState;
    cancelActiveDrag();
    suppressClickIndex = currentIndex;
    setTimeout(() => { suppressClickIndex = null; }, 0);
    onRangeApply?.(startIndex, currentIndex);
  }

  function onWindowPointerCancel() {
    cancelActiveDrag();
  }

  function onDragKeyDown(event) {
    if (event.key === 'Escape') {
      cancelActiveDrag();
    }
  }

  registerCleanup?.(() => {
    cancelActiveDrag();
    touchStart = null;
  });

  for (const token of state.tokens) {
    if (token.wordIndex === null) {
      sentence.append(document.createTextNode(token.raw));
      continue;
    }
    const wIdx = token.wordIndex;
    const itemIdx = state.items.findIndex((it) => wIdx >= it.startIndex && wIdx <= it.endIndex);
    const selectedItem = itemIdx >= 0 ? state.items[itemIdx] : null;
    const goalKind = getSelectionGoalKind(selectedItem);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'v7-word-btn';
    btn.dataset.wordIndex = String(wIdx);
    btn.dataset.selected = String(Boolean(selectedItem));
    if (selectedItem) {
      btn.dataset.groupSlot = String(itemIdx % 4);
      btn.dataset.selectionId = selectedItem.id;
      btn.dataset.goals = goalKind;
    }
    if (anchorWordIndex === wIdx) {
      btn.dataset.anchor = 'true';
    }
    btn.setAttribute('aria-pressed', String(Boolean(selectedItem)));
    btn.textContent = token.raw;

    btn.addEventListener('pointerdown', (event) => {
      if (!brushActive || !onRangeApply) return;
      if (event.pointerType === 'touch') {
        touchStart = { pointerId: event.pointerId, x: event.clientX, y: event.clientY, wordIndex: wIdx };
        return;
      }
      if (event.button !== 0) return;
      event.preventDefault();
      cancelActiveDrag();
      dragState = { pointerId: event.pointerId, startIndex: wIdx, currentIndex: wIdx };
      paintDragPreview(wIdx, wIdx);
      const win = document.defaultView;
      win?.addEventListener('pointermove', onWindowPointerMove);
      win?.addEventListener('pointerup', onWindowPointerUp);
      win?.addEventListener('pointercancel', onWindowPointerCancel);
      win?.addEventListener('blur', onWindowPointerCancel);
      document.addEventListener('keydown', onDragKeyDown);
    });

    btn.addEventListener('pointermove', (event) => {
      if (!touchStart || event.pointerType !== 'touch' || event.pointerId !== touchStart.pointerId) return;
      if (Math.hypot(event.clientX - touchStart.x, event.clientY - touchStart.y) > 10) {
        touchStart = null;
        if (anchorWordIndex !== null) onTouchAnchorChange?.(null);
      }
    });

    btn.addEventListener('pointercancel', () => {
      touchStart = null;
      cancelActiveDrag();
      onTouchAnchorChange?.(null);
    });

    btn.addEventListener('pointerup', (event) => {
      if (!brushActive || event.pointerType !== 'touch') return;
      const started = touchStart;
      touchStart = null;
      if (!started || started.pointerId !== event.pointerId) return;
      if (Math.hypot(event.clientX - started.x, event.clientY - started.y) > 10) return;
      suppressClickIndex = wIdx;
      setTimeout(() => { suppressClickIndex = null; }, 0);
      if (anchorWordIndex === null) {
        onTouchAnchorChange?.({ wordIndex: wIdx, wordText: token.word || token.raw });
      } else {
        const startIdx = anchorWordIndex;
        onTouchAnchorChange?.(null);
        onRangeApply?.(startIdx, wIdx);
      }
    });

    btn.addEventListener('click', (event) => {
      if (suppressClickIndex === wIdx) {
        suppressClickIndex = null;
        return;
      }
      if (!brushActive || !onRangeApply) {
        onWordClick(wIdx);
        return;
      }
      // Keyboard / non-drag click fallback while brush is active (WCAG 2.5.7):
      // Shift+Click or active anchor completes a range; plain click/Enter applies this word.
      if (anchorWordIndex !== null) {
        const startIdx = anchorWordIndex;
        onTouchAnchorChange?.(null);
        onRangeApply(startIdx, wIdx);
      } else if (event.shiftKey) {
        onTouchAnchorChange?.({ wordIndex: wIdx, wordText: token.word || token.raw });
      } else {
        onRangeApply(wIdx, wIdx);
      }
    });

    wordButtons.set(wIdx, btn);
    sentence.append(btn);
  }
  wrap.append(sentence);

  // Selected phrase goal rows (color-only goal buttons without ✓, plus 1-tap × remove button)
  if (state.items.length) {
    const phrases = document.createElement('div');
    phrases.className = 'v7-phrases';
    state.items.forEach((item, idx) => {
      const goalKind = getSelectionGoalKind(item);
      const row = document.createElement('div');
      row.className = 'v7-phrase-row';
      row.dataset.selectionId = item.id;
      row.dataset.groupSlot = String(idx % 4);
      row.dataset.goals = goalKind;

      const head = document.createElement('div');
      head.className = 'v7-phrase-head';

      const label = document.createElement('span');
      label.className = 'v7-phrase-label';
      label.textContent = item.text;
      head.append(label);

      if (onRemoveSelection) {
        const removeBtn = document.createElement('button');
        removeBtn.type = 'button';
        removeBtn.className = 'v7-phrase-remove';
        removeBtn.dataset.removeSelectionId = item.id;
        removeBtn.setAttribute('aria-label', `Remove phrase ${item.text}`);
        removeBtn.textContent = '×';
        removeBtn.addEventListener('click', () => onRemoveSelection(item.id));
        head.append(removeBtn);
      }

      const goals = document.createElement('div');
      goals.className = 'v7-goal-boxes';
      goals.setAttribute('role', 'group');
      goals.setAttribute('aria-label', `Practice goals for “${item.text}”`);

      for (const [key, title] of /** @type {const} */ ([
        ['pronunciation', 'Pronunciation'],
        ['usage', 'Usage'],
      ])) {
        const active = Boolean(item[key]);
        const box = document.createElement('button');
        box.type = 'button';
        box.className = 'v7-goal-box';
        box.dataset.goal = key;
        box.dataset.selectionId = item.id;
        box.setAttribute('aria-pressed', String(active));
        box.textContent = title;
        box.addEventListener('click', () => onGoalClick(item.id, key));
        goals.append(box);
      }

      row.append(head, goals);
      phrases.append(row);
    });
    wrap.append(phrases);
  }

  return wrap;
}
