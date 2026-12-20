// @ts-check

import { parseSubtitleTurns } from '../translation/subtitle-turns.js';

/** @typedef {import('../translation/characters.js').CharacterRegistry} CharacterRegistry */
/** @typedef {{cue: import('../subtitles/srt.js').Cue, vi: string, registry: CharacterRegistry, canRestore: boolean,
 *   canUndo: boolean, onSave: (vi: string) => Promise<unknown>, onRestore: () => Promise<unknown>,
 *   onUndo: () => Promise<unknown>, onAdd: (name: string) => Promise<CharacterRegistry>}} QuickEdit */

/** @param {string} original @param {ReturnType<typeof parseSubtitleTurns>[number]} turn */
function withoutLabel(original, { label, labelStart }) {
  return label && labelStart !== undefined ? original.slice(labelStart + label.length + 1).trimStart() : original.trim();
}

/** @param {HTMLDialogElement} dialog */
export function createQuickEditor(dialog) {
  const byId = (id) => dialog.querySelector('#' + id);
  const text = /** @type {HTMLTextAreaElement} */ (byId('quick-edit-text'));
  const turnSelect = /** @type {HTMLSelectElement} */ (byId('quick-edit-turn'));
  const speaker = /** @type {HTMLSelectElement} */ (byId('quick-edit-speaker'));
  const person = /** @type {HTMLInputElement} */ (byId('quick-edit-person'));
  const restore = /** @type {HTMLButtonElement} */ (byId('quick-edit-restore'));
  const undo = /** @type {HTMLButtonElement} */ (byId('quick-edit-undo'));
  const status = byId('quick-edit-error');
  /** @type {QuickEdit | undefined} */
  let edit;
  let busy = false;

  const refreshTurns = (index = Number(turnSelect.value)) => {
    const turns = parseSubtitleTurns(text.value, edit?.registry);
    turnSelect.replaceChildren(...turns.map(({ original }, offset) =>
      new Option(`${offset + 1} · ${original.slice(0, 60) || 'Empty line'}`, String(offset))));
    turnSelect.value = String(Math.min(index, turns.length - 1));
  };
  const refreshSpeakers = (value = '') => {
    speaker.replaceChildren(new Option('Remove speaker label', ''), ...Object.keys(edit?.registry ?? {})
      .map((name) => new Option(name, name)));
    speaker.value = value;
  };
  const notice = (message) => {
    status.textContent = message;
    status.hidden = !message;
  };
  const changeTurns = (mutate) => {
    const values = text.value.split('\n');
    const index = Number(turnSelect.value);
    const turns = parseSubtitleTurns(text.value, edit?.registry);
    notice('');
    if (mutate(values, turns, index) === false) return;
    text.value = values.join('\n');
    refreshTurns(index);
  };

  text.addEventListener('input', () => refreshTurns());
  byId('quick-edit-assign').addEventListener('click', () => changeTurns((values, turns, index) => {
    const turn = turns[index];
    const body = turn.kind === 'sfx' ? turn.original.trim().slice(1, -1) : withoutLabel(values[index], turn);
    values[index] = speaker.value ? `${speaker.value}: ${body}` : body;
  }));
  byId('quick-edit-sfx').addEventListener('click', () => changeTurns((values, turns, index) => {
    const turn = turns[index];
    if (turn.kind === 'sfx') {
      const body = turn.original.trim().slice(1, -1);
      values[index] = speaker.value ? `${speaker.value}: ${body}` : body;
    } else values[index] = `[${withoutLabel(values[index], turn)}]`;
  }));
  byId('quick-edit-split').addEventListener('click', () => {
    const position = text.selectionStart;
    text.setRangeText('\n', position, position, 'end');
    refreshTurns(text.value.slice(0, text.selectionStart).split('\n').length - 1);
    text.focus();
  });
  byId('quick-edit-merge').addEventListener('click', () => changeTurns((values, turns, index) => {
    const previous = turns[index - 1];
    const current = turns[index];
    if (!previous || previous.kind === 'sfx' || current.kind === 'sfx'
      || (current.label && previous.speaker !== current.speaker)) {
      notice('Select two adjacent turns from the same speaker to merge.');
      return false;
    }
    values[index - 1] = `${values[index - 1].trimEnd()} ${withoutLabel(values[index], current)}`;
    values.splice(index, 1);
  }));

  /** @param {() => Promise<unknown>} work @param {boolean} [close] */
  async function run(work, close = true) {
    if (busy || !edit) return;
    busy = true;
    const buttons = [...dialog.querySelectorAll('button')].filter((button) => !button.disabled);
    for (const button of buttons) button.disabled = true;
    notice('');
    try {
      await work();
      if (close) dialog.close();
    } catch (error) {
      notice(error instanceof Error ? error.message : 'Could not save changes.');
    } finally {
      busy = false;
      for (const button of buttons) button.disabled = false;
    }
  }

  byId('quick-edit-form').addEventListener('submit', (event) => {
    event.preventDefault();
    if (edit) void run(() => edit.onSave(text.value));
  });
  restore.addEventListener('click', () => { if (edit) void run(() => edit.onRestore()); });
  undo.addEventListener('click', () => { if (edit) void run(() => edit.onUndo()); });
  byId('quick-edit-add').addEventListener('click', () => {
    const name = person.value.trim();
    if (!edit || !name) return;
    void run(async () => {
      edit.registry = await edit.onAdd(name);
      refreshSpeakers(name.normalize('NFC'));
      person.value = '';
      undo.disabled = false;
    }, false);
  });
  byId('quick-edit-close').addEventListener('click', () => dialog.close());
  dialog.addEventListener('cancel', (event) => { if (busy) event.preventDefault(); });
  return {
    /** @param {QuickEdit} next */
    open(next) {
      if (busy) return;
      edit = next;
      byId('quick-edit-title').textContent = `Edit line ${next.cue.index}`;
      byId('quick-edit-source').textContent = next.cue.text;
      text.value = next.vi;
      person.value = '';
      restore.disabled = !next.canRestore;
      undo.disabled = !next.canUndo;
      notice('');
      refreshTurns(0);
      refreshSpeakers();
      if (!dialog.open) dialog.showModal();
      text.focus();
    },
  };
}
