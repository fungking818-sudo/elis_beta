// @ts-check

import { CHARACTER_MIN_CONTRAST, inspectCharacterColor } from '../translation/character-colors.js';

/** @typedef {import('../translation/characters.js').CharacterRegistry} CharacterRegistry */
/** @typedef {import('../translation/characters.js').CharacterProfile} CharacterProfile */
/** @typedef {import('../translation/characters.js').CharacterConflict} CharacterConflict */
/** @typedef {import('../translation/characters.js').CharacterField} CharacterField */
/** @typedef {{previousName?: string, name: string, profile: CharacterProfile}} ProfileChange */
/** @typedef {{from: string, to: string}} CharacterMerge */
/** @typedef {{registry: CharacterRegistry, conflicts?: CharacterConflict[], canUndo?: boolean, background?: string,
 * episodeId?: string, onSave: (change: ProfileChange) => unknown, onMerge: (change: CharacterMerge) => unknown,
 * onDecide: (conflict: CharacterConflict, accept: boolean) => unknown, onUndo: () => unknown}} ManagerOptions */
/** @typedef {{episodeId?: string, name: string, busy: boolean, notice: string, failed: boolean}} ManagerState */

const FIELD_LABELS = {
  name: 'tên', color: 'màu', role: 'vai trò và quan hệ', pronouns: 'cách xưng hô',
};
const FIELDS = /** @type {const} */ (['name', 'color', 'role', 'pronouns']);
const DISALLOWED_NAMES = new Set(['__proto__', 'constructor', 'prototype']);
/** @type {WeakMap<HTMLElement, ManagerState>} */
const states = new WeakMap();

/** @param {string} name */
function isUsableName(name) {
  return Boolean(name) && !DISALLOWED_NAMES.has(name) && !/[:\r\n]/u.test(name);
}

/** @param {Document} doc @param {string} title @param {string} [id] */
function actionButton(doc, title, id) {
  const button = doc.createElement('button');
  button.type = 'button';
  button.textContent = title;
  if (id) button.id = id;
  return button;
}

/** @param {Document} doc @param {string} title @param {HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement} input */
function inputLabel(doc, title, input) {
  const label = doc.createElement('label');
  label.htmlFor = input.id;
  label.textContent = title;
  return label;
}

/** @param {Document} doc @param {string} id @param {string} text */
function checkbox(doc, id, text) {
  const input = doc.createElement('input');
  input.type = 'checkbox';
  input.id = id;
  const label = inputLabel(doc, '', input);
  label.className = 'overwrite-label';
  label.append(input, doc.createTextNode(text));
  return { input, label };
}

/** @param {Document} doc @param {string} id @param {string} placeholder @param {string[]} names */
function characterSelect(doc, id, placeholder, names) {
  const select = doc.createElement('select');
  select.id = id;
  for (const [value, text] of [['', placeholder], ...names.map((name) => [name, name])]) {
    const option = doc.createElement('option');
    option.value = value;
    option.textContent = text;
    select.append(option);
  }
  return select;
}

/** @param {HTMLElement} container @param {ManagerState} state */
function showNotice(container, state) {
  const notice = container.querySelector('#character-manager-status');
  if (!notice) return;
  notice.textContent = state.notice;
  notice.className = state.failed ? 'error' : 'secondary';
  container.setAttribute('aria-busy', String(state.busy));
}

/** @param {HTMLElement} container @param {ManagerOptions} options */
export function renderCharacterManager(container, options) {
  const { registry, conflicts = [], canUndo, background, episodeId, onSave, onMerge, onDecide, onUndo } = options;
  const doc = container.ownerDocument;
  let state = states.get(container);
  if (!state || state.episodeId !== episodeId) {
    state = { episodeId, name: '', busy: false, notice: '', failed: false };
    states.set(container, state);
  }
  const current = state;
  const names = Object.keys(registry);
  const status = doc.createElement('p');
  status.id = 'character-manager-status';
  status.setAttribute('role', 'status');

  /** @param {() => unknown} action @param {string} success */
  async function run(action, success) {
    if (current.busy) return;
    current.busy = true;
    current.notice = 'Đang lưu thay đổi…';
    current.failed = false;
    showNotice(container, current);
    try {
      await action();
      current.notice = success;
    } catch (error) {
      current.failed = true;
      current.notice = error instanceof Error ? error.message : 'Thao tác chưa được lưu. Hãy thử lại.';
    } finally {
      current.busy = false;
      if (states.get(container) === current) showNotice(container, current);
    }
  }

  const panel = doc.createElement('div');
  panel.className = 'tool-form';
  const undo = actionButton(doc, 'Hoàn tác lần sửa gần nhất của tập', 'character-undo');
  undo.disabled = !canUndo;
  undo.addEventListener('click', () => { void run(onUndo, 'Đã hoàn tác lần sửa gần nhất của tập.'); });
  panel.append(undo, status);

  const form = doc.createElement('form');
  form.className = 'tool-form';
  const selected = characterSelect(doc, 'character-select', 'Thêm nhân vật', names);
  form.append(inputLabel(doc, 'Hồ sơ nhân vật', selected), selected);
  const fields = [
    ['name', 'Tên nhân vật'], ['role', 'Vai trò và quan hệ'], ['pronouns', 'Cách xưng hô'], ['color', 'Màu tên'],
  ];
  /** @type {Record<string, HTMLInputElement>} */
  const inputs = {};
  for (const [field, title] of fields) {
    const input = doc.createElement('input');
    input.id = 'character-' + field;
    input.type = 'text';
    input.autocomplete = 'off';
    inputs[field] = input;
    form.append(inputLabel(doc, title, input), input);
  }
  inputs.name.required = true;
  inputs.color.required = true;
  inputs.color.placeholder = '#D1D5DB';
  inputs.color.setAttribute('aria-describedby', 'character-color-feedback');
  const colorFeedback = doc.createElement('p');
  colorFeedback.id = 'character-color-feedback';
  colorFeedback.className = 'secondary';
  colorFeedback.setAttribute('role', 'status');
  form.append(colorFeedback);

  const aliases = doc.createElement('textarea');
  aliases.id = 'character-aliases';
  aliases.rows = 2;
  const confirmed = checkbox(doc, 'character-confirmed', 'Đã xác nhận hồ sơ và bí danh');
  form.append(inputLabel(doc, 'Bí danh (mỗi dòng một tên)', aliases), aliases, confirmed.label);
  const locks = doc.createElement('fieldset');
  const legend = doc.createElement('legend');
  legend.textContent = 'Khóa trường khi nhập từ AI';
  locks.append(legend);
  const lockInputs = /** @type {Record<CharacterField, HTMLInputElement>} */ ({});
  for (const field of FIELDS) {
    const lock = checkbox(doc, 'character-lock-' + field, 'Khóa ' + FIELD_LABELS[field]);
    lockInputs[field] = lock.input;
    locks.append(lock.label, doc.createElement('br'));
  }
  form.append(locks);
  const save = actionButton(doc, 'Lưu hồ sơ', 'character-save');
  save.type = 'submit';
  form.append(save);

  const themeBackground = background
    || doc.defaultView?.getComputedStyle(container).getPropertyValue('--background-primary').trim();
  const updateColor = () => {
    const result = inspectCharacterColor(inputs.color.value, registry, { except: selected.value, background: themeBackground });
    inputs.color.setCustomValidity(result.valid ? '' : 'Nhập mã Hex gồm dấu # và 6 ký tự.');
    colorFeedback.textContent = result.valid ? [
      result.duplicates.length ? 'Trùng màu với ' + result.duplicates.join(', ') + '.' : '',
      result.nearby.length ? 'Màu gần với ' + result.nearby.join(', ') + ' (OKLab).' : '',
      result.contrast !== undefined && result.contrast < CHARACTER_MIN_CONTRAST
        ? 'Độ tương phản trên nền hiện tại thấp hơn 4,5:1 (WCAG).' : '',
    ].filter(Boolean).join(' ') : 'Nhập mã Hex gồm dấu # và 6 ký tự.';
    return result;
  };
  const loadProfile = () => {
    const name = selected.value;
    const profile = Object.hasOwn(registry, name) ? registry[name] : undefined;
    inputs.name.value = name;
    inputs.role.value = profile?.role ?? '';
    inputs.pronouns.value = profile?.pronouns ?? '';
    inputs.color.value = profile?.color ?? '#D1D5DB';
    aliases.value = (profile?.aliases ?? []).join('\n');
    confirmed.input.checked = profile?.confirmed === true;
    for (const field of FIELDS) lockInputs[field].checked = profile?.locks?.[field] === true;
    updateColor();
  };
  if (names.includes(current.name)) selected.value = current.name;
  else if (!current.busy) current.name = '';
  loadProfile();
  selected.addEventListener('change', () => {
    current.name = selected.value;
    loadProfile();
  });
  inputs.color.addEventListener('input', updateColor);

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const previousName = selected.value || undefined;
    const name = inputs.name.value.trim();
    const aliasNames = [...new Set(aliases.value.split(/\r?\n/u).map((entry) => entry.trim()).filter(Boolean))];
    const color = updateColor();
    if (!color.valid) return inputs.color.reportValidity();
    const occupied = new Set(Object.entries(registry).filter(([key]) => key !== previousName)
      .flatMap(([key, profile]) => [key, ...(profile.aliases ?? [])]));
    if (!isUsableName(name) || aliasNames.some((alias) => !isUsableName(alias))
      || occupied.has(name) || aliasNames.includes(name) || aliasNames.some((alias) => occupied.has(alias))) {
      current.notice = 'Kiểm tra lại tên và bí danh. Mỗi tên hoặc bí danh phải riêng biệt và không chứa dấu hai chấm.';
      current.failed = true;
      showNotice(container, current);
      return;
    }
    const change = {
      previousName, name, profile: {
        role: inputs.role.value.trim(), pronouns: inputs.pronouns.value.trim(),
        color: color.normalized, aliases: aliasNames, confirmed: confirmed.input.checked,
        locks: Object.fromEntries(FIELDS.map((field) => [field, lockInputs[field].checked])),
      },
    };
    void run(async () => {
      current.name = name;
      try {
        await onSave(change);
      } catch (error) {
        current.name = previousName ?? '';
        throw error;
      }
    }, 'Đã lưu hồ sơ nhân vật.');
  });
  panel.append(form);

  if (names.length > 1) {
    const merge = doc.createElement('details');
    merge.className = 'prompt-details';
    const heading = doc.createElement('summary');
    heading.textContent = 'Hợp nhất nhân vật';
    const mergeForm = doc.createElement('form');
    mergeForm.className = 'tool-form';
    const from = characterSelect(doc, 'character-merge-from', 'Chọn hồ sơ nguồn', names);
    const to = characterSelect(doc, 'character-merge-to', 'Chọn hồ sơ đích', names);
    const confirmation = checkbox(doc, 'character-merge-confirm', 'Xác nhận hợp nhất vào hồ sơ đích');
    const mergeButton = actionButton(doc, 'Hợp nhất', 'character-merge-submit');
    mergeButton.type = 'submit';
    const updateMerge = () => { mergeButton.disabled = !confirmation.input.checked || !from.value
      || !to.value || from.value === to.value; };
    for (const select of [from, to]) select.addEventListener('change', () => {
      confirmation.input.checked = false;
      updateMerge();
    });
    confirmation.input.addEventListener('change', updateMerge);
    updateMerge();
    mergeForm.addEventListener('submit', (event) => {
      event.preventDefault();
      updateMerge();
      if (mergeButton.disabled) return;
      void run(() => onMerge({ from: from.value, to: to.value }), 'Đã hợp nhất hồ sơ nhân vật.');
    });
    mergeForm.append(inputLabel(doc, 'Hồ sơ nguồn', from), from, inputLabel(doc, 'Hồ sơ giữ lại', to), to,
      confirmation.label, mergeButton);
    merge.append(heading, mergeForm);
    panel.append(merge);
  }

  if (conflicts.length) {
    const proposals = doc.createElement('ul');
    proposals.id = 'character-proposals';
    proposals.className = 'translation-lines';
    proposals.setAttribute('aria-label', 'Đề xuất thay đổi hồ sơ');
    for (const conflict of conflicts) {
      const item = doc.createElement('li');
      const text = doc.createElement('p');
      const field = FIELD_LABELS[conflict.field];
      const locked = conflict.code === 'locked-field' || registry[conflict.name]?.locks?.[conflict.field] === true;
      text.textContent = conflict.name + ' · ' + field + ' · ' + (locked ? 'Đã khóa. ' : '')
        + 'Đang lưu “' + conflict.current + '”. Đề xuất “' + conflict.proposed + '”.';
      const actions = doc.createElement('div');
      actions.className = 'row';
      for (const accept of [true, false]) {
        const action = actionButton(doc, accept ? 'Chấp nhận' : 'Từ chối');
        action.disabled = accept && locked;
        action.dataset.characterDecision = accept ? 'accept' : 'reject';
        action.setAttribute('aria-label', action.textContent + ' đề xuất ' + field + ' của ' + conflict.name);
        action.addEventListener('click', () => {
          void run(() => onDecide(conflict, accept), accept ? 'Đã chấp nhận đề xuất.' : 'Đã từ chối đề xuất.');
        });
        actions.append(action);
      }
      item.append(text, actions);
      proposals.append(item);
    }
    panel.append(proposals);
  }
  container.replaceChildren(panel);
  showNotice(container, current);
}
