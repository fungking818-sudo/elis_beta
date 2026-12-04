// @ts-check

import { validateEpisodeSelection } from '../subtitles/episodes.js';
import { hasDangerousJsonKey, readCharacterRegistry } from '../translation/characters.js';
import { isVideoId } from '../video/url.js';
import { writeManualEdit } from './episode-edits.js';

/** @typedef {import('./library.js').Video} Video */
/** @typedef {import('./library.js').Episode} Episode */
/** @typedef {import('./library.js').StoredSrt} StoredSrt */
/** @typedef {import('./library.js').EpisodeTranslations} EpisodeTranslations */
/** @typedef {import('./library.js').StoredTranslationLine} StoredTranslationLine */
/** @typedef {import('../translation/characters.js').CharacterRegistry} CharacterRegistry */
/** @typedef {{videoId: string, videoTitle: string, videoNotes?: string, srt: StoredSrt, episode: Episode,
 *   translation: EpisodeTranslations}} EpisodeBackup */
/** @typedef {{overwrite?: boolean, expectedUpdatedAt?: number}} RestoreOptions */

const FORMAT = 'elis-episode-backup';
export const MAX_BACKUP_BYTES = 20 * 1024 * 1024;
const PROFILE_FIELDS = /** @type {const} */ (['role', 'pronouns', 'color']);
const KEY_FIELDS = /** @type {const} */ (['name', ...PROFILE_FIELDS]);

/** @param {unknown} value @returns {value is Record<string, unknown>} */
function isRecord(value) {
  return value !== null && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype;
}

/** @param {Video} video @param {string} episodeId */
export function buildEpisodeBackup(video, episodeId) {
  const episode = video.episodes.find(({ id }) => id === episodeId);
  const { srt } = video;
  if (!srt || !episode || episode.srtVersion !== srt.version) throw new Error('Cần chọn tập có phụ đề hiện hành.');
  const range = validateEpisodeSelection(srt, episode);
  if (!range.ok) throw new Error(range.message);
  const existing = video.translations?.[episodeId];
  const lines = Object.fromEntries(range.cues.filter(({ id }) => existing?.lines[id])
    .map(({ id }) => [id, existing.lines[id]]));
  const translation = {
    srtVersion: srt.version, updatedAt: existing?.updatedAt ?? 0, lines,
    ...(existing?.characterRegistry ? { characterRegistry: existing.characterRegistry } : {}),
    ...(existing?.characterSourceChanged ? { characterSourceChanged: true } : {}),
  };
  const json = JSON.stringify({ format: FORMAT, version: 1, videoId: video.videoId, videoTitle: video.title,
    videoNotes: video.translationNotes, srt, episode, translation }, null, 2);
  if (json.length > MAX_BACKUP_BYTES || new TextEncoder().encode(json).byteLength > MAX_BACKUP_BYTES) {
    throw new Error('Bản sao lưu tập vượt giới hạn 20 MB.');
  }
  return json;
}

/** @param {unknown} input @returns {input is StoredTranslationLine} */
function validLine(input) {
  return isRecord(input) && typeof input.vi === 'string' && Boolean(input.vi.trim()) && typeof input.exportId === 'string'
    && Number.isSafeInteger(input.part) && Number(input.part) > 0 && Number.isSafeInteger(input.updatedAt)
    && (input.en === undefined || typeof input.en === 'string')
    && (input.sourceChanged === undefined || typeof input.sourceChanged === 'boolean');
}

/** @param {string} rawText @returns {EpisodeBackup} */
export function parseEpisodeBackup(rawText) {
  if (typeof rawText !== 'string' || rawText.length > MAX_BACKUP_BYTES
    || new TextEncoder().encode(rawText).byteLength > MAX_BACKUP_BYTES) throw new Error('Tệp sao lưu vượt quá 20 MB.');
  let raw;
  try { raw = JSON.parse(rawText.replace(/^\uFEFF/u, '')); } catch { throw new Error('JSON sao lưu không hợp lệ.'); }
  if (!isRecord(raw) || hasDangerousJsonKey(raw)) throw new Error('Dữ liệu sao lưu hoặc khóa JSON không an toàn.');
  const legacy = raw.format === undefined && Array.isArray(raw.episodes);
  if (!legacy && (raw.format !== FORMAT || raw.version !== 1)) throw new Error('Định dạng sao lưu này chưa được hỗ trợ.');
  const videoId = raw.videoId;
  if (typeof videoId !== 'string' || !isVideoId(videoId)) throw new Error('Bản sao lưu thiếu ID video hợp lệ.');
  const source = raw.srt;
  if (!isRecord(source) || !Number.isSafeInteger(source.version) || Number(source.version) < 1
    || !Array.isArray(source.cues) || !source.cues.length || source.cueCount !== source.cues.length
    || !Number.isSafeInteger(source.durationMs) || !Number.isSafeInteger(source.importedAt)
    || typeof source.fileName !== 'string') throw new Error('Nguồn phụ đề trong bản sao lưu không hợp lệ.');
  let lastStart = -1;
  for (const [index, cue] of source.cues.entries()) {
    if (!isRecord(cue) || cue.id !== `cue-${index + 1}` || cue.index !== index + 1
      || !Number.isSafeInteger(cue.startMs) || !Number.isSafeInteger(cue.endMs)
      || Number(cue.startMs) < 0 || Number(cue.startMs) < lastStart
      || Number(cue.endMs) <= Number(cue.startMs) || Number(cue.endMs) > Number(source.durationMs)
      || typeof cue.text !== 'string' || !cue.text.trim()) throw new Error('ID, mốc hoặc nguồn phụ đề trong bản sao lưu không hợp lệ.');
    lastStart = Number(cue.startMs);
  }
  const srt = /** @type {StoredSrt} */ (source);
  const input = legacy && Array.isArray(raw.episodes)
    ? raw.episodes.find((episode) => isRecord(episode) && episode.id === raw.activeEpisodeId) ?? raw.episodes[0]
    : raw.episode;
  if (!isRecord(input) || typeof input.id !== 'string' || !/^ep-[1-9][0-9]*$/u.test(input.id)
    || typeof input.title !== 'string' || typeof input.startCueId !== 'string' || typeof input.endCueId !== 'string'
    || input.srtVersion !== srt.version) throw new Error('Phạm vi tập hoặc phiên bản nguồn trong bản sao lưu không hợp lệ.');
  const range = validateEpisodeSelection(srt, { startCueId: input.startCueId, endCueId: input.endCueId });
  if (!range.ok) throw new Error(range.message);
  const episode = {
    id: input.id, title: input.title, startCueId: input.startCueId, endCueId: input.endCueId,
    startMs: range.startMs, endMs: range.endMs, srtVersion: srt.version,
    startText: range.cues[0].text, endText: range.cues.at(-1).text,
    createdAt: Number.isSafeInteger(input.createdAt) ? Number(input.createdAt) : 0,
    updatedAt: Number.isSafeInteger(input.updatedAt) ? Number(input.updatedAt) : 0,
    ...(typeof input.translationNotes === 'string' ? { translationNotes: input.translationNotes } : {}),
  };
  const slot = legacy && isRecord(raw.translations) ? raw.translations[episode.id] : raw.translation;
  const data = slot === undefined && legacy ? { srtVersion: srt.version, updatedAt: 0, lines: {} } : slot;
  if (!isRecord(data) || data.srtVersion !== srt.version || !Number.isSafeInteger(data.updatedAt) || !isRecord(data.lines)) {
    throw new Error('Bản dịch sao lưu dùng phiên bản nguồn khác hoặc sai cấu trúc.');
  }
  const eligible = new Set(range.cues.map(({ id }) => id));
  /** @type {Record<string, StoredTranslationLine>} */
  const lines = {};
  for (const [id, line] of Object.entries(data.lines)) {
    if (legacy && !eligible.has(id)) continue; // Earlier episode edits could leave dormant lines outside the current range.
    if (!eligible.has(id) || !validLine(line)) throw new Error('Có bản dịch nằm ngoài tập hoặc sai cấu trúc.');
    const { vi, exportId, part, updatedAt, en, sourceChanged } = line;
    const original = line.manualOriginal;
    if (original !== undefined && original !== null && !validLine(original)) throw new Error('Lịch sử sửa câu không hợp lệ.');
    const origin = original && { vi: original.vi, exportId: original.exportId, part: original.part,
      updatedAt: original.updatedAt, en: original.en, sourceChanged: original.sourceChanged };
    lines[id] = { vi, exportId, part, updatedAt, en, sourceChanged,
      ...(original !== undefined ? { manualOriginal: origin } : {}) };
  }
  const registry = readCharacterRegistry(data.characterRegistry);
  if (data.characterRegistry !== undefined && (!isRecord(data.characterRegistry)
    || Object.keys(registry).length !== Object.keys(data.characterRegistry).length
    || Object.values(registry).some(({ locks }) => Object.entries(locks).some(([field, value]) =>
      !KEY_FIELDS.some((known) => field === known) || typeof value !== 'boolean')))) {
    throw new Error('Hồ sơ nhân vật hoặc khóa trong bản sao lưu không hợp lệ.');
  }
  const videoTitle = typeof raw.videoTitle === 'string' ? raw.videoTitle : typeof raw.title === 'string' ? raw.title : videoId;
  const notes = raw.videoNotes ?? raw.translationNotes;
  return { videoId, videoTitle, ...(typeof notes === 'string' ? { videoNotes: notes } : {}), srt, episode,
    translation: { srtVersion: srt.version, updatedAt: Number(data.updatedAt), lines,
      ...(data.characterRegistry === undefined ? {} : { characterRegistry: registry }),
      ...(data.characterSourceChanged === true ? { characterSourceChanged: true } : {}),
    } };
}

/** @param {CharacterRegistry} current @param {CharacterRegistry} incoming @param {boolean} overwrite */
function mergeRegistry(current, incoming, overwrite) {
  const result = { ...current };
  for (const [name, received] of Object.entries(incoming)) {
    const previous = Object.hasOwn(result, name) ? result[name] : undefined;
    if (!previous) {
      result[name] = received;
      continue;
    }
    const next = { ...previous };
    for (const field of PROFILE_FIELDS) if (overwrite && !previous.locks[field]) next[field] = received[field];
    next.confirmed ||= received.confirmed;
    const aliases = [...new Set([...(previous.aliases ?? []), ...(received.aliases ?? [])])].filter((alias) => alias !== name);
    if (aliases.length || previous.aliases) next.aliases = aliases;
    next.locks = Object.fromEntries(KEY_FIELDS.filter((field) => previous.locks[field] || received.locks[field])
      .map((field) => [field, true]));
    result[name] = next;
  }
  const owner = new Map(Object.keys(result).map((name) => [name, name]));
  for (const [name, profile] of Object.entries(result)) {
    for (const alias of profile.aliases ?? []) {
      if (owner.has(alias) && owner.get(alias) !== name) throw new Error('Bí danh trong bản sao lưu trùng với hồ sơ đang có.');
      owner.set(alias, name);
    }
  }
  return result;
}

/** @param {Video} video @param {EpisodeBackup} backup @param {RestoreOptions} [options] @returns {Partial<Video> | undefined} */
export function restoreBackupIntoVideo(video, backup, { overwrite = false, expectedUpdatedAt } = {}) {
  if (video.videoId !== backup.videoId) throw new Error('Hãy mở đúng video YouTube của bản sao lưu.');
  const srt = video.srt ?? backup.srt;
  if (video.srt && (srt.cues.length !== backup.srt.cues.length || srt.cues.some((cue, index) => {
    const other = backup.srt.cues[index];
    return cue.id !== other.id || cue.text !== other.text || cue.startMs !== other.startMs || cue.endMs !== other.endMs;
  }))) throw new Error('Nguồn phụ đề hiện tại khác bản sao lưu. Không thể gộp an toàn.');
  const existing = video.episodes.find(({ id }) => id === backup.episode.id);
  if (existing && (existing.srtVersion !== srt.version || existing.startCueId !== backup.episode.startCueId
    || existing.endCueId !== backup.episode.endCueId)) throw new Error('Mã tập đã có phạm vi hoặc nguồn khác.');
  const episode = existing ?? { ...backup.episode, srtVersion: srt.version };
  const current = video.translations?.[episode.id];
  if (current && current.srtVersion !== srt.version) throw new Error('Bản dịch hiện có chưa khớp nguồn phụ đề.');
  if (overwrite && (current?.updatedAt ?? 0) !== expectedUpdatedAt) {
    throw new Error('Bản dịch đã thay đổi. Hãy kiểm tra lại trước khi khôi phục ghi đè.');
  }
  const stamp = Math.max(Date.now(), (current?.updatedAt ?? 0) + 1);
  const lines = { ...current?.lines };
  let linesChanged = false;
  for (const [id, incoming] of Object.entries(backup.translation.lines)) {
    const previous = current?.lines[id];
    if (previous && !overwrite) continue;
    const next = { ...incoming, updatedAt: previous?.updatedAt ?? incoming.updatedAt };
    if (previous && JSON.stringify(previous) === JSON.stringify(next)) continue;
    lines[id] = { ...incoming, updatedAt: stamp };
    linesChanged = true;
  }
  const registry = mergeRegistry(current?.characterRegistry ?? {}, backup.translation.characterRegistry ?? {}, overwrite);
  const registryChanged = JSON.stringify(registry) !== JSON.stringify(current?.characterRegistry ?? {});
  const markSource = backup.translation.characterSourceChanged === true || current?.characterSourceChanged === true;
  const action = { lines, ...(Object.keys(registry).length ? { characterRegistry: registry } : {}),
    ...(markSource ? { characterSourceChanged: true } : {}) };
  const translation = current ? writeManualEdit(current, action, stamp) : { srtVersion: srt.version, updatedAt: stamp, ...action };
  const updates = {};
  if (!video.srt) updates.srt = srt;
  if (!existing) updates.episodes = [...video.episodes, episode];
  if (video.activeEpisodeId !== episode.id) updates.activeEpisodeId = episode.id;
  if (video.title === video.videoId && backup.videoTitle !== video.videoId) updates.title = backup.videoTitle;
  if (video.translationNotes === undefined && backup.videoNotes !== undefined) updates.translationNotes = backup.videoNotes;
  if (!current || linesChanged || registryChanged || (markSource && !current.characterSourceChanged)) {
    updates.translations = { ...video.translations, [episode.id]: translation };
  }
  return Object.keys(updates).length ? updates : undefined;
}
