// @ts-check

import { isCharacterColor } from '../translation/characters.js';
import { renameSubtitleLabels } from '../translation/subtitle-turns.js';

/** @typedef {import('../translation/characters.js').CharacterProfile} CharacterProfile */
/** @typedef {import('../translation/characters.js').CharacterRegistry} CharacterRegistry */
/** @typedef {import('../translation/characters.js').CharacterConflict} CharacterConflict */
/** @typedef {import('./library.js').EpisodeTranslations} EpisodeTranslations */
/** @typedef {import('./library.js').StoredTranslationLine} StoredTranslationLine */
/** @typedef {{expectedUpdatedAt: number, lines: Record<string, StoredTranslationLine | null>,
 *   characterRegistry?: CharacterRegistry}} ManualUndo */
/** @typedef {{episodeId: string, srtVersion: number, startCueId: string, endCueId: string, expectedUpdatedAt: number}} EpisodeEditScope */

const FIELDS = /** @type {const} */ (['name', 'role', 'pronouns', 'color']);
const RESERVED = new Set(['__proto__', 'constructor', 'prototype']);

/** @param {string} value */
function cleanName(value) {
  const name = typeof value === 'string' ? value.trim().normalize('NFC') : '';
  if (!name || RESERVED.has(name) || /[:\[\]\r\n]/u.test(name)) throw new Error('Tên nhân vật hoặc bí danh không hợp lệ.');
  return name;
}

/** @param {CharacterRegistry} registry @param {Set<string>} excluded @param {string[]} names */
function checkNames(registry, excluded, names) {
  for (const [key, profile] of Object.entries(registry)) {
    if (!excluded.has(key) && names.some((name) => name === key || profile.aliases?.includes(name))) {
      throw new Error('Tên hoặc bí danh đã thuộc một hồ sơ khác.');
    }
  }
}

/** @param {EpisodeTranslations} current @param {CharacterRegistry} registry @param {Set<string>} from @param {string} to @param {number} stamp */
function relabel(current, registry, from, to, stamp) {
  return Object.fromEntries(Object.entries(current.lines).map(([id, entry]) => {
    const vi = renameSubtitleLabels(entry.vi, registry, from, to);
    const original = entry.manualOriginal;
    const originalVi = original ? renameSubtitleLabels(original.vi, registry, from, to) : undefined;
    if (vi === entry.vi && originalVi === original?.vi) return [id, entry];
    const updated = { ...entry, vi, updatedAt: stamp };
    if (original && originalVi !== undefined && originalVi !== original.vi) {
      updated.manualOriginal = { ...original, vi: originalVi };
    }
    return [id, updated];
  }));
}

/** @param {EpisodeTranslations} current @param {{name:string, previousName?:string, profile:CharacterProfile}} change @param {number} stamp */
export function editCharacterProfile(current, { name: input, previousName, profile }, stamp) {
  const name = cleanName(input);
  const registry = current.characterRegistry ?? {};
  const previous = previousName && Object.hasOwn(registry, previousName) ? registry[previousName] : undefined;
  if (previousName && !previous) throw new Error('Không còn hồ sơ này trong tập.');
  if (!isCharacterColor(profile.color) || typeof profile.role !== 'string' || typeof profile.pronouns !== 'string') {
    throw new Error('Màu Hex, vai trò hoặc xưng hô chưa hợp lệ.');
  }
  const aliases = [...new Set((profile.aliases ?? []).map(cleanName))].filter((alias) => alias !== name);
  checkNames(registry, new Set(previousName ? [previousName] : []), [name, ...aliases]);
  const next = {
    role: profile.role.trim(), pronouns: profile.pronouns.trim(), color: profile.color.toUpperCase(),
    confirmed: profile.confirmed === true, aliases,
    locks: Object.fromEntries(FIELDS.filter((field) => profile.locks?.[field] === true).map((field) => [field, true])),
  };
  for (const field of FIELDS) {
    const changed = field === 'name' ? name !== previousName : next[field] !== previous?.[field];
    if (previous?.locks[field] && next.locks[field] && changed) throw new Error('Hãy bỏ khóa trường trước khi thay đổi.');
  }
  if (previousName === name && JSON.stringify(previous) === JSON.stringify(next)) return;
  const characterRegistry = { ...registry };
  if (previousName) delete characterRegistry[previousName];
  characterRegistry[name] = next;
  return {
    characterRegistry,
    lines: previousName && previousName !== name ? relabel(current, registry, new Set([previousName]), name, stamp) : current.lines,
  };
}

/** @param {EpisodeTranslations} current @param {{from:string, to:string}} selection @param {number} stamp */
export function mergeProfiles(current, { from, to }, stamp) {
  const registry = current.characterRegistry ?? {};
  if (from === to || !Object.hasOwn(registry, from) || !Object.hasOwn(registry, to)) throw new Error('Chọn hai hồ sơ khác nhau.');
  const source = registry[from];
  const target = registry[to];
  if (source.locks.name || FIELDS.some((field) => field !== 'name' && source.locks[field] && source[field] !== target[field])) {
    throw new Error('Hồ sơ nguồn có khóa cần được giữ. Hãy xem lại các khóa trước khi hợp nhất.');
  }
  const aliases = [...new Set([...target.aliases ?? [], from, ...source.aliases ?? []])].filter((name) => name !== to);
  checkNames(registry, new Set([from, to]), aliases);
  const locks = Object.fromEntries(FIELDS.filter((field) => source.locks[field] || target.locks[field])
    .map((field) => [field, true]));
  const characterRegistry = { ...registry, [to]: {
    ...target, aliases, confirmed: target.confirmed || source.confirmed, locks,
  } };
  delete characterRegistry[from];
  return { characterRegistry, lines: relabel(current, registry, new Set([from, ...source.aliases ?? []]), to, stamp) };
}

/** @param {EpisodeTranslations} current @param {CharacterConflict} conflict */
export function applyCharacterProposal(current, { name, field, proposed, current: expected }) {
  const registry = current.characterRegistry ?? {};
  const profile = Object.hasOwn(registry, name) ? registry[name] : undefined;
  if (!profile || profile.locks[field]) throw new Error('Hồ sơ hoặc trường đề xuất đã bị khóa.');
  if (field !== 'role' && field !== 'pronouns') throw new Error('Thay tên và màu trong hồ sơ nhân vật.');
  if (profile[field] !== expected || typeof proposed !== 'string') throw new Error('Hồ sơ đã đổi. Hãy kiểm tra lại đề xuất.');
  return { characterRegistry: { ...registry, [name]: { ...profile, [field]: proposed } } };
}

/**
 * @param {EpisodeTranslations} current
 * @param {import('../subtitles/srt.js').Cue} cue
 * @param {{vi?: string, expectedLineAt?: number, restore?: boolean}} change
 * @param {number} stamp
 */
export function editCueLine(current, cue, { vi, expectedLineAt, restore }, stamp) {
  const entry = current.lines[cue.id];
  if (entry?.updatedAt !== expectedLineAt) throw new Error('Bản dịch của câu đã thay đổi. Hãy mở lại câu.');
  const lines = { ...current.lines };
  if (restore) {
    if (entry?.manualOriginal === undefined) throw new Error('Chưa có bản dịch trước khi chỉnh.');
    if (entry.manualOriginal) lines[cue.id] = { ...entry.manualOriginal, updatedAt: stamp };
    else delete lines[cue.id];
    return { lines };
  }
  if (!vi?.trim()) throw new Error('Hãy nhập lời thoại hoặc ghi chú âm thanh.');
  if (vi === entry?.vi) return;
  const original = entry?.manualOriginal === undefined ? entry ?? null : entry.manualOriginal;
  lines[cue.id] = {
    vi, exportId: entry?.exportId ?? 'manual', part: entry?.part ?? 1, updatedAt: stamp,
    en: cue.text, manualOriginal: original,
  };
  return { lines };
}

/** @param {EpisodeTranslations} before @param {Partial<EpisodeTranslations>} action @param {number} stamp */
export function writeManualEdit(before, action, stamp) {
  const lines = /** @type {ManualUndo['lines']} */ ({});
  for (const id of new Set([...Object.keys(before.lines), ...Object.keys(action.lines ?? {})])) {
    if (action.lines && before.lines[id] !== action.lines[id]) lines[id] = before.lines[id] ?? null;
  }
  return { ...before, ...action, updatedAt: stamp, manualUndo: {
    expectedUpdatedAt: stamp, lines, ...(before.characterRegistry ? { characterRegistry: before.characterRegistry } : {}),
  } };
}

/** @param {EpisodeTranslations} current @param {number} stamp */
export function undoManualEdit(current, stamp) {
  const undo = current.manualUndo;
  if (!undo || undo.expectedUpdatedAt !== current.updatedAt) throw new Error('Dữ liệu đã thay đổi sau lần sửa. Không thể hoàn tác an toàn.');
  const lines = { ...current.lines };
  for (const [id, entry] of Object.entries(undo.lines)) {
    if (entry) lines[id] = { ...entry, updatedAt: stamp };
    else delete lines[id];
  }
  const restored = { ...current, updatedAt: stamp, lines };
  if (undo.characterRegistry) restored.characterRegistry = undo.characterRegistry;
  else delete restored.characterRegistry;
  delete restored.manualUndo;
  return restored;
}
