// @ts-check

import { readSpeakerLabel, subtitleSpeechText } from './characters.js';

/** @typedef {import('./characters.js').CharacterRegistry} CharacterRegistry */
/** @typedef {{kind: 'speech' | 'continuation' | 'sfx' | 'text', original: string, speaker?: string,
 *   label?: string, labelStart?: number}} SubtitleTurn */

/** @param {CharacterRegistry} registry */
export function subtitleNames(registry) {
  const names = new Map(Object.keys(registry).map((name) => [name, name]));
  for (const [name, profile] of Object.entries(registry)) {
    if (!profile.confirmed) continue;
    for (const alias of profile.aliases ?? []) if (!names.has(alias)) names.set(alias, name);
  }
  return names;
}

/** @param {string} text @param {CharacterRegistry} [registry] @returns {SubtitleTurn[]} */
export function parseSubtitleTurns(text, registry = {}) {
  const names = subtitleNames(registry);
  let currentSpeaker;
  return text.split(/\r\n|\n|\r/u).map((original) => {
    const speech = subtitleSpeechText(original);
    const label = readSpeakerLabel(original, names.keys());
    if (label) {
      currentSpeaker = names.get(label) ?? label;
      return { kind: 'speech', original, label, labelStart: original.length - speech.length, speaker: currentSpeaker };
    }
    if (!speech && original.includes('[')) return { kind: 'sfx', original };
    if (speech && currentSpeaker) return { kind: 'continuation', original, speaker: currentSpeaker };
    return { kind: 'text', original };
  });
}

/** @param {string} text @param {CharacterRegistry} registry @param {Set<string>} from @param {string} to */
export function renameSubtitleLabels(text, registry, from, to) {
  const turns = parseSubtitleTurns(text, registry);
  const separators = text.match(/\r\n|\n|\r/gu) ?? [];
  return turns.map(({ original, label, labelStart }, index) => {
    const next = label && labelStart !== undefined && from.has(label)
      ? original.slice(0, labelStart) + to + original.slice(labelStart + label.length) : original;
    return next + (separators[index] ?? '');
  }).join('');
}
