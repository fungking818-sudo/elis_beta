// @ts-check

/** @typedef {{role: string, pronouns: string, color: string}} CharacterProposal */
/** @typedef {'name' | 'role' | 'pronouns' | 'color'} CharacterField */
/** @typedef {CharacterProposal & {confirmed: boolean, locks: Partial<Record<CharacterField, boolean>>, aliases?: string[]}} CharacterProfile */
/** @typedef {Record<string, CharacterProfile>} CharacterRegistry */
/** @typedef {{code: string, name?: string, cueId?: string, field?: CharacterField}} CharacterWarning */
/** @typedef {{code: 'locked-field' | 'character-conflict', name: string, field: CharacterField, current: string, proposed: string}} CharacterConflict */

const FALLBACK_COLOR = '#D1D5DB';
const HEX_COLOR = /^#[0-9a-f]{6}$/iu;
const DANGEROUS_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const BOLD_SPEAKER_LABEL = /^([ \t]*(?:[-–—][ \t]+)?(?:\[[^\]\r\n]*\][ \t]*)*)\*\*([\p{L}][\p{L}\p{M}\p{N} .’'()&-]{0,79})(?::\*\*|\*\*:)(?=[ \t]*[^\s])/gmu;

/** @param {unknown} value @returns {value is Record<string, unknown>} */
function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/** @param {string} name */
function isSafeName(name) {
  return Boolean(name.trim()) && name.trim() === name && !DANGEROUS_KEYS.has(name) && !/[\r\n]/u.test(name);
}

/** @param {unknown} value */
export function hasDangerousJsonKey(value) {
  const pending = [value];
  while (pending.length) {
    const item = pending.pop();
    if (item === null || typeof item !== 'object') continue;
    for (const [key, child] of Object.entries(item)) {
      if (DANGEROUS_KEYS.has(key)) return true;
      if (child !== null && typeof child === 'object') pending.push(child);
    }
  }
  return false;
}

/** @param {unknown} value @returns {value is CharacterProposal} */
function isCharacterProposal(value) {
  return isObject(value) && typeof value.role === 'string' && typeof value.pronouns === 'string'
    && typeof value.color === 'string';
}

/** @param {unknown} value @returns {value is Record<string, CharacterProposal>} */
export function isCharacterTable(value) {
  return isObject(value) && Object.entries(value).every(([name, profile]) =>
    isSafeName(name) && isCharacterProposal(profile));
}

/** @param {unknown} value @returns {CharacterRegistry} */
export function readCharacterRegistry(value) {
  if (!isObject(value)) return {};
  return Object.fromEntries(Object.entries(value).filter(([name, profile]) =>
    isSafeName(name) && isObject(profile) && isCharacterProposal(profile) && HEX_COLOR.test(profile.color)
    && typeof profile.confirmed === 'boolean' && isObject(profile.locks)
    && (profile.aliases === undefined || (Array.isArray(profile.aliases) && profile.aliases.every(
      (alias) => typeof alias === 'string' && isSafeName(alias))))));
}

/**
 * Reads a label at the start of a turn without altering the translation.
 * @param {string} line
 * @param {Iterable<string>} knownNames
 */
export function readSpeakerLabel(line, knownNames) {
  const turn = subtitleSpeechText(line);
  let exact;
  for (const name of knownNames) {
    if (turn.startsWith(`${name}:`) && (!exact || name.length > exact.length)) exact = name;
  }
  if (exact) return exact;
  return /^([\p{L}][\p{L}\p{M}\p{N} .’'()&-]{0,79}):[ \t]+\S/u.exec(turn)?.[1].trim();
}

/** @param {string} line */
export function subtitleSpeechText(line) {
  return line.trimStart().replace(/^[-–—]\s+/u, '').replace(/^(?:\[[^\]\r\n]*\]\s*)+/u, '');
}

/** @param {string} text */
export function normalizeSubtitleSpeakerLabels(text) {
  return text.replace(BOLD_SPEAKER_LABEL, (_, prefix, name) => `${prefix}${name.trim()}:`);
}

/** @param {unknown} color @returns {color is string} */
export function isCharacterColor(color) {
  return typeof color === 'string' && HEX_COLOR.test(color);
}

/**
 * AI proposals add profiles for labels present in the part. Existing values
 * are retained even when an AI proposes a different interpretation.
 * @param {Record<string, CharacterProposal>} proposals
 * @param {{id: string, vi: string}[]} lines
 * @param {CharacterRegistry} registry
 * @param {boolean} sourceChanged
 */
export function inspectCharacters(proposals, lines, registry, sourceChanged) {
  /** @type {CharacterWarning[]} */
  const characterWarnings = sourceChanged ? [{ code: 'character-source-changed' }] : [];
  /** @type {CharacterConflict[]} */
  const characterConflicts = [];
  const names = new Map(Object.keys(registry).map((name) => [name, name]));
  for (const [name, profile] of Object.entries(registry)) {
    for (const alias of profile.aliases ?? []) if (!names.has(alias)) names.set(alias, name);
  }
  const known = new Set([...names.keys(), ...Object.keys(proposals)]);
  const used = new Set();
  for (const { id, vi } of lines) {
    const speakers = new Set(normalizeSubtitleSpeakerLabels(vi).split(/\r?\n/u).map((line) => readSpeakerLabel(line, known)));
    for (const name of speakers) {
      if (!name) continue;
      used.add(name);
      if (!Object.hasOwn(proposals, name)) characterWarnings.push({ code: 'missing-character-in-payload', name, cueId: id });
      if (!known.has(name)) characterWarnings.push({ code: 'unknown-character', name, cueId: id });
    }
  }
  const referenced = new Set([...used].map((name) => names.get(name) ?? name));

  const characterRegistry = { ...registry };
  let characterChanges = false;
  for (const [name, proposal] of Object.entries(proposals)) {
    const submitted = proposal.color.trim().toUpperCase();
    if (!HEX_COLOR.test(submitted)) characterWarnings.push({ code: 'invalid-color', name });
    const canonical = names.get(name);
    if (!referenced.has(canonical ?? name)) {
      characterWarnings.push({ code: 'unused-character', name });
      continue;
    }
    const color = HEX_COLOR.test(submitted) && name !== 'Chưa rõ' ? submitted : FALLBACK_COLOR;
    if (canonical !== undefined) {
      const current = registry[canonical];
      const incoming = { name, role: proposal.role.trim(), pronouns: proposal.pronouns.trim(), color };
      for (const field of /** @type {const} */ (['name', 'role', 'pronouns', 'color'])) {
        const before = field === 'name' ? canonical : current[field];
        const locked = current.locks[field] === true;
        if (before === incoming[field] || (!locked && (field === 'name' || field === 'color'))) continue;
        const code = locked ? 'locked-field' : 'character-conflict';
        characterWarnings.push({ code, name: canonical, field });
        characterConflicts.push({ code, name: canonical, field, current: before, proposed: incoming[field] });
      }
      continue;
    }

    characterRegistry[name] = {
      role: proposal.role.trim(), pronouns: proposal.pronouns.trim(), color, confirmed: false, locks: {},
    };
    characterWarnings.push({ code: 'unconfirmed-character', name });
    characterChanges = true;
  }
  /** @type {Map<string, number>} */
  const colorCounts = new Map();
  for (const { color } of Object.values(characterRegistry)) {
    const key = color.toUpperCase();
    colorCounts.set(key, (colorCounts.get(key) ?? 0) + 1);
  }
  for (const name of referenced) {
    if (!Object.hasOwn(characterRegistry, name)) continue;
    const color = characterRegistry[name].color.toUpperCase();
    if ((colorCounts.get(color) ?? 0) > 1) characterWarnings.push({ code: 'duplicate-color', name });
  }
  return { characterRegistry, characterChanges, characterWarnings, characterConflicts };
}
