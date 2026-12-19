// @ts-check

import { validateEpisodeSelection } from '../subtitles/episodes.js';
import { isValidDictationKey } from '../study/dictation-groups.js';
import { readCharacterRegistry } from '../translation/characters.js';
import { inspectTranslationImport } from '../translation/import.js';
import { buildV121Prompt, MAX_V121_PROMPT_CHARS, protectedPromptProfile } from '../translation/prompt-v121.js';
import {
  buildTranslationPrompt, collectTranslationContext, DEFAULT_PROMPT_CHAR_LIMIT, splitCuesIntoParts,
} from '../translation/prompt.js';
import { isVideoId, normalizeYouTubeTitle, parseVideoInput } from '../video/url.js';
import { applyCharacterProposal, editCharacterProfile, editCueLine, mergeProfiles, undoManualEdit, writeManualEdit } from './episode-edits.js';
import { parseEpisodeBackup, restoreBackupIntoVideo } from './episode-backup.js';
import { isValidDateKey, MAX_NEW_PER_DAY, MAX_REVIEW_PER_DAY, scheduleReviewCard } from '../study/review.js';
import { buildNoteId, buildNoteKey } from '../study/notes.js';

/** @typedef {import('../subtitles/srt.js').Cue} Cue */
/** @typedef {import('../subtitles/srt.js').ParsedSrt | import('../subtitles/srt.js').SrtError} SrtResult */
/** @typedef {{version: number, fileName: string, importedAt: number, cueCount: number, durationMs: number, cues: Cue[]}} StoredSrt */
/** @typedef {import('../subtitles/episodes.js').EpisodeSelection} EpisodeInput */
/** @typedef {Pick<import('../translation/import.js').TranslationConflict, 'id' | 'currentVi' | 'nextVi'>} ReviewedConflict */
/** @typedef {import('../translation/characters.js').CharacterConflict} CharacterConflict */
/** @typedef {import('../translation/characters.js').CharacterRegistry} CharacterRegistry */
/**
 * @typedef {{id: string, title: string, startCueId: string, endCueId: string, startMs: number, endMs: number,
 *   startText?: string, endText?: string, srtVersion: number, createdAt: number, updatedAt: number,
 *   translationNotes?: string}} Episode
 * @typedef {{exportId: string, episodeId: string, srtVersion: number, startCueId: string, endCueId: string,
 *   notes: string, videoNotes?: string, parts: {part: number, cueIds: string[]}[], createdAt: number,
 *   revisionLines?: Record<string, StoredTranslationLine>, schemaVersion?: number, promptVersion?: '1.2.1',
 *   maxCues?: number, maxChars?: number}} TranslationExport
 * @typedef {{vi: string, exportId: string, part: number, updatedAt: number,
 *   en?: string, sourceChanged?: boolean, manualOriginal?: Omit<StoredTranslationLine, 'manualOriginal'> | null}} StoredTranslationLine
 * @typedef {{srtVersion: number, updatedAt: number, lines: Record<string, StoredTranslationLine>,
 *   characterRegistry?: CharacterRegistry, characterSourceChanged?: boolean,
 *   manualUndo?: import('./episode-edits.js').ManualUndo}} EpisodeTranslations
 * @typedef {'prepare' | 'understand' | 'translate' | 'dictation' | 'review'} StudyMode
 * @typedef {{expectedWords: number, matchedWords: number, wrongWords: number, missingWords: number,
 *   extraWords: number, punctuationErrors: number, complete: boolean}} DictationResultSummary
 * @typedef {{letters: number, revealed?: boolean}} DictationWordHint
 * @typedef {{value?: string, checkedValue?: string, skipped?: boolean, attempts?: number,
 *   firstResult?: DictationResultSummary, lastResult?: DictationResultSummary,
 *   hints?: Record<string, DictationWordHint>}} StoredDictationAttempt
 * @typedef {{starred?: boolean, suspect?: boolean, stage?: number, intervalDays?: number,
 *   nextDueDay?: string, lastReviewedDay?: string, reviewCount?: number,
 *   lastOutcome?: 'pass' | 'hint' | 'fail'}} StoredReviewCard
 * @typedef {{newCount: number, reviewCount: number}} ReviewDailyCount
 * @typedef {{cards?: Record<string, StoredReviewCard>, daily?: Record<string, ReviewDailyCount>}} StudyEpisodeReview
 * @typedef {{episodeId: string, srtVersion: number, cueId: string, timeMs?: number, savedAt: number}} SavedStudyPosition
 * @typedef {{srtVersion: number, cueId?: string, drafts: Record<string, string>, watchedRange?: string,
 *   dictationCueId?: string, dictation?: Record<string, StoredDictationAttempt>,
 *   review?: StudyEpisodeReview}} StudyEpisodeProgress
 * @typedef {{mode: StudyMode, savedPosition?: SavedStudyPosition, episodes: Record<string, StudyEpisodeProgress>}} StudyProgress
 * @typedef {{mode?: StudyMode, episodeId?: string, srtVersion?: number, cueId?: string, draft?: string, watched?: true,
 *   dictationCueId?: string, dictationAttempt?: {cueId: string, value?: string, checkedValue?: string, skipped?: boolean,
 *   attempts?: number, firstResult?: DictationResultSummary, lastResult?: DictationResultSummary,
 *   hints?: Record<string, DictationWordHint>, incrementAttempt?: boolean, reset?: boolean},
 *   reviewUpdate?: {cueId: string, starred?: boolean, suspect?: boolean, outcome?: 'pass' | 'hint' | 'fail', today?: string},
 *   savedPosition?: {episodeId: string, srtVersion: number, cueId: string, timeMs?: number} | null}} StudyProgressChange
 * @typedef {{videoId: string, title: string, lastInput: string, createdAt: number, updatedAt: number,
 *   lastOpenedAt: number, srt: StoredSrt | null, episodes: Episode[], activeEpisodeId: string | null,
 *   translationNotes?: string, translationExports?: TranslationExport[], translations?: Record<string, EpisodeTranslations>,
 *   studyProgress?: StudyProgress, notes?: Record<string, import('../study/notes.js').StoredNote>}} Video
 */
const STORE = 'videos';

export class WholePromptTooLongError extends Error {
  /** @param {number} requiredChars @param {number} maxChars @param {boolean} canSplit */
  constructor(requiredChars, maxChars, canSplit) {
    super(`Prompt cần ít nhất ${requiredChars.toLocaleString('vi-VN')} ký tự để giữ đủ nội dung, vượt giới hạn ${maxChars.toLocaleString('vi-VN')} ký tự.`);
    this.requiredChars = requiredChars;
    this.maxChars = maxChars;
    this.canSplit = canSplit;
  }
}

/** @param {Cue} cue @param {number} offset */
function isCue(cue, offset) {
  return Boolean(cue && cue.id === `cue-${offset + 1}` && cue.index === offset + 1
    && Number.isSafeInteger(cue.startMs) && Number.isSafeInteger(cue.endMs)
    && cue.startMs >= 0 && cue.startMs < cue.endMs && typeof cue.text === 'string' && cue.text.trim());
}

/** @param {unknown} value */
function isPlainRecord(value) {
  if (value === null || typeof value !== 'object') return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

/** @param {TranslationExport} record */
function isTranslationExport(record) {
  if (!isPlainRecord(record)
    || typeof record.exportId !== 'string' || typeof record.episodeId !== 'string'
    || typeof record.startCueId !== 'string' || typeof record.endCueId !== 'string'
    || typeof record.notes !== 'string' || !Number.isSafeInteger(record.createdAt)
    || (record.videoNotes !== undefined && typeof record.videoNotes !== 'string')
    || !Number.isSafeInteger(record.srtVersion) || record.srtVersion <= 0
    || !Array.isArray(record.parts) || !record.parts.length) return false;
  for (const [index, part] of record.parts.entries()) {
    if (!isPlainRecord(part) || part.part !== index + 1 || !Array.isArray(part.cueIds) || !part.cueIds.length) return false;
    for (const id of part.cueIds) if (typeof id !== 'string') return false;
  }
  const { revisionLines } = record;
  return revisionLines === undefined || (isPlainRecord(revisionLines)
    && record.parts.every(({ cueIds }) => cueIds.every((id) => isStoredTranslationLine(revisionLines[id]))));
}

/** @param {EpisodeTranslations} translation */
function isEpisodeTranslations(translation) {
  return isPlainRecord(translation) && Number.isSafeInteger(translation.srtVersion) && translation.srtVersion > 0
    && Number.isSafeInteger(translation.updatedAt) && isPlainRecord(translation.lines);
}

/** @param {StoredTranslationLine} line */
function isStoredTranslationLine(line) {
  return isPlainRecord(line) && typeof line.vi === 'string' && typeof line.exportId === 'string'
    && Number.isSafeInteger(line.part) && line.part > 0 && Number.isSafeInteger(line.updatedAt)
    && (line.en === undefined || typeof line.en === 'string')
    && (line.sourceChanged === undefined || typeof line.sourceChanged === 'boolean');
}

/** @param {Video} video */
function isStoredVideo(video) {
  if (!isVideoId(video?.videoId) || typeof video.title !== 'string' || !Array.isArray(video.episodes)) return false;
  const { srt, episodes } = video;
  for (const episode of episodes) {
    if (!episode || typeof episode.id !== 'string' || typeof episode.startCueId !== 'string'
      || typeof episode.endCueId !== 'string' || !Number.isSafeInteger(episode.startMs)
      || !Number.isSafeInteger(episode.endMs)) return false;
  }
  if (srt === null) return true;
  if (!Number.isSafeInteger(srt?.version) || !Number.isSafeInteger(srt.durationMs) || !Array.isArray(srt.cues)
    || !srt.cues.length || srt.cueCount !== srt.cues.length) return false;
  for (let offset = 0; offset < srt.cues.length; offset++) {
    if (!isCue(srt.cues[offset], offset)) return false;
  }
  return true;
}

/** @param {Video} video @returns {Video} */
function sanitizeVideo(video) {
  const { episodes, translationExports, translations } = video;
  /** @type {Video} */
  const clean = {
    ...video,
    episodes: episodes.map((episode) => episode.translationNotes === undefined || typeof episode.translationNotes === 'string'
      ? episode : { ...episode, translationNotes: undefined }),
  };
  if (Array.isArray(translationExports)) clean.translationExports = translationExports.filter(isTranslationExport);
  else delete clean.translationExports;
  if (typeof clean.translationNotes !== 'string') delete clean.translationNotes;
  if (translations && isPlainRecord(translations)) {
    const entries = Object.entries(translations).filter(([, translation]) => isEpisodeTranslations(translation));
    clean.translations = Object.fromEntries(entries.map(([episodeId, translation]) => [episodeId, {
      ...translation,
      lines: Object.fromEntries(Object.entries(translation.lines).filter(([, line]) => isStoredTranslationLine(line))),
      ...(translation.characterRegistry !== undefined ? { characterRegistry: readCharacterRegistry(translation.characterRegistry) } : {}),
    }]));
  } else delete clean.translations;
  return clean;
}

/** @param {Video} video @param {string} episodeId */
function getEpisodeTranslations(video, episodeId) {
  const { translations } = video;
  return translations && Object.hasOwn(translations, episodeId) ? translations[episodeId] : undefined;
}

/**
 * @param {EpisodeTranslations} translation
 * @param {number} srtVersion
 * @param {Map<string, Cue>} currentById
 * @param {Map<string, Cue>} [previousById]
 * @returns {EpisodeTranslations}
 */
function migrateEpisodeTranslations(translation, srtVersion, currentById, previousById) {
  /** @type {Record<string, StoredTranslationLine>} */
  const lines = {};
  for (const [cueId, entry] of Object.entries(translation.lines)) {
    const current = currentById.get(cueId);
    if (!current) continue;
    const en = entry.en ?? previousById?.get(cueId)?.text;
    const { manualOriginal, ...retained } = entry;
    const line = { ...retained, en };
    if (current.text === en) delete line.sourceChanged;
    else line.sourceChanged = true;
    lines[cueId] = line;
  }
  const characterReview = translation.characterRegistry && Object.keys(translation.characterRegistry).length
    ? { characterSourceChanged: true } : {};
  const { manualUndo, ...retained } = translation;
  return { ...retained, srtVersion, lines, ...characterReview };
}

/** @param {TranslationExport[]} records */
export function nextExportId(records) {
  let highest = 0;
  for (const { exportId } of records) {
    const match = /^exp-(\d+)$/.exec(exportId);
    const number = Number(match?.[1]);
    if (Number.isSafeInteger(number)) highest = Math.max(highest, number);
  }
  if (highest === Number.MAX_SAFE_INTEGER) throw new Error('Không thể cấp thêm mã xuất bản dịch.');
  return `exp-${String(highest + 1).padStart(2, '0')}`;
}

/** @param {{indexedDB?: IDBFactory, dbName?: string}} [options] */
export function createLibrary({ indexedDB = globalThis.indexedDB, dbName = 'elis-study' } = {}) {
  /** @returns {Promise<IDBDatabase>} */
  function connect() {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(dbName, 1);
      let blocked = false;
      request.onupgradeneeded = () => {
        request.result.createObjectStore(STORE, { keyPath: 'videoId' });
      };
      request.onblocked = () => {
        blocked = true;
        reject(new Error('Cơ sở dữ liệu đang được dùng bởi phiên bản khác.'));
      };
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const db = request.result;
        if (blocked) {
          db.close();
          return;
        }
        db.onversionchange = () => db.close();
        resolve(db);
      };
    });
  }

  /**
   * Chrome and Edge serialize read-write transactions on this store, including
   * those from other tabs. Resolve only after the transaction commits.
   * @template T
   * @param {IDBTransactionMode} mode
   * @param {(store: IDBObjectStore) => IDBRequest} read
   * @param {(value: any, store: IDBObjectStore) => T} handle
   * @returns {Promise<T>}
   */
  async function transaction(mode, read, handle) {
    let db;
    let validationError;
    try {
      db = await connect();
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(STORE, mode);
        const store = tx.objectStore(STORE);
        let result;
        tx.oncomplete = () => resolve(result);
        tx.onabort = () => reject(tx.error);
        const request = read(store);
        request.onsuccess = () => {
          try {
            result = handle(request.result, store);
          } catch (error) {
            validationError = error;
            tx.abort();
          }
        };
      });
    } catch (error) {
      const cause = validationError ?? error;
      if (cause?.name === 'QuotaExceededError') {
        throw new Error('Bộ nhớ trình duyệt đã đầy, chưa thể lưu dữ liệu mới. Dữ liệu cũ vẫn được giữ nguyên.', { cause });
      }
      if (validationError && !(validationError instanceof DOMException)) throw validationError;
      throw new Error('Không thể truy cập thư viện video. Hãy thử lại.', { cause });
    } finally {
      db?.close();
    }
  }

  /** @param {string} videoId @param {(video?: Video) => Video} change */
  function update(videoId, change) {
    return transaction('readwrite', (store) => store.get(videoId), (current, store) => {
      if (current !== undefined && !isStoredVideo(current)) throw new Error('Dữ liệu video đã lưu bị lỗi.');
      const clean = current === undefined ? undefined : sanitizeVideo(current);
      const video = change(clean);
      if (video !== clean) store.put(video);
      return video;
    });
  }

  /** @param {string} videoId @param {(video: Video) => Partial<Video> | undefined} change */
  async function changeSavedVideo(videoId, change) {
    if (!isVideoId(videoId)) throw new Error('ID video YouTube không hợp lệ.');
    return update(videoId, (video) => {
      if (!video) throw new Error('Chưa có video này trong thư viện.');
      const changes = change(video);
      return changes ? { ...video, ...changes, updatedAt: Date.now() } : video;
    });
  }

  /** @param {string} videoInputOrId @param {{title?: string}} [options] */
  async function upsertVideo(videoInputOrId, { title } = {}) {
    const lastInput = typeof videoInputOrId === 'string' ? videoInputOrId.trim() : '';
    const parsed = parseVideoInput(lastInput);
    if (!parsed.ok) throw new Error(parsed.message);
    const { videoId } = parsed;
    return update(videoId, (video) => {
      const now = Date.now();
      return {
        ...(video ?? { videoId, title: title?.trim() || videoId, createdAt: now, srt: null, episodes: [], activeEpisodeId: null }),
        lastInput, lastOpenedAt: now, updatedAt: now,
      };
    });
  }

  function listVideos() {
    return transaction('readonly', (store) => store.getAll(), (/** @type {Video[]} */ videos) =>
      videos.filter(isStoredVideo).map(sanitizeVideo)
        .sort((a, b) => b.lastOpenedAt - a.lastOpenedAt || b.updatedAt - a.updatedAt));
  }

  /** @param {string} videoId @returns {Promise<Video | null>} */
  async function getVideo(videoId) {
    if (!isVideoId(videoId)) return null;
    return transaction('readonly', (store) => store.get(videoId), (video) => isStoredVideo(video) ? sanitizeVideo(video) : null);
  }

  /** @param {string} videoId @param {string} title */
  function renameVideo(videoId, title) {
    return changeSavedVideo(videoId, () => ({ title: title.trim() || videoId }));
  }

  /** @param {string} videoId @param {string} title @param {() => boolean} isCurrent */
  function backfillVideoTitle(videoId, title, isCurrent) {
    const cleaned = normalizeYouTubeTitle(title, videoId);
    return transaction('readwrite', (store) => store.get(videoId), (video, store) => {
      if (!isCurrent() || !isStoredVideo(video)) return '';
      if (!cleaned || video.title !== videoId) return video.title;
      store.put({ ...video, title: cleaned, updatedAt: Date.now() });
      return cleaned;
    });
  }

  /** @param {string} videoId @param {string} notes */
  function saveVideoTranslationNotes(videoId, notes) {
    const translationNotes = notes.trim();
    return changeSavedVideo(videoId, (video) =>
      (video.translationNotes ?? '') === translationNotes ? undefined : { translationNotes });
  }

  /**
   * @param {string} videoId
   * @param {SrtResult} parsedSrt
   * @param {{fileName?: string, title?: string, onlyIfMissing?: boolean, isCurrent?: () => boolean}} [options]
   */
  async function saveVideoSrt(videoId, parsedSrt, {
    fileName = 'Phụ đề.srt', title: importedTitle, onlyIfMissing = false, isCurrent,
  } = {}) {
    if (!parsedSrt?.ok) throw new Error(parsedSrt?.message ?? 'SRT chưa hợp lệ.');
    if (!Array.isArray(parsedSrt.cues) || !parsedSrt.cues.length) throw new Error('SRT không có lời thoại.');
    let durationMs = 0;
    let previousStartMs = -1;
    const cues = Array.from(parsedSrt.cues, (cue, offset) => {
      const index = offset + 1;
      if (!isCue(cue, offset) || cue.startMs < previousStartMs) {
        throw new Error(`SRT có dữ liệu không hợp lệ ở câu ${index}.`);
      }
      const { id, startMs, endMs, text } = cue;
      previousStartMs = startMs;
      durationMs = Math.max(durationMs, endMs);
      return { id, index, startMs, endMs, text };
    });
    return changeSavedVideo(videoId, (video) => {
      // Recheck automatic imports against the latest record inside the write transaction.
      if (isCurrent?.() === false || (onlyIfMissing && video.srt)) return;
      const now = Date.now();
      const previousSrt = video.srt;
      const version = (previousSrt?.version ?? 0) + 1;
      const srt = { version, fileName, importedAt: now, cueCount: cues.length, durationMs, cues };
      const episodes = video.episodes.map((episode) => {
        // Only explicitly saving an episode can move it out of a stale state.
        if (!previousSrt || episode.srtVersion !== previousSrt.version) return episode;
        const range = validateEpisodeSelection(srt, episode);
        if (!range.ok) return episode;
        // Earlier records can verify their boundaries against the still-current SRT.
        const startText = episode.startText || previousSrt.cues.find((cue) => cue.id === episode.startCueId)?.text;
        const endText = episode.endText || previousSrt.cues.find((cue) => cue.id === episode.endCueId)?.text;
        if (range.cues[0].text !== startText || range.cues.at(-1)?.text !== endText) return episode;
        return { ...episode, startText, endText, startMs: range.startMs, endMs: range.endMs, srtVersion: version, updatedAt: now };
      });
      const title = video.title === video.videoId ? normalizeYouTubeTitle(importedTitle, videoId) || video.title : video.title;
      if (!previousSrt || !video.translations) return { srt, episodes, title };

      const previousById = new Map(previousSrt.cues.map((cue) => [cue.id, cue]));
      const currentById = new Map(cues.map((cue) => [cue.id, cue]));
      const translations = { ...video.translations };
      for (const episode of episodes) {
        const translation = getEpisodeTranslations(video, episode.id);
        if (episode.srtVersion !== version || translation?.srtVersion !== previousSrt.version) continue;
        translations[episode.id] = migrateEpisodeTranslations(translation, version, currentById, previousById);
      }
      return { srt, episodes, translations, title };
    });
  }

  /**
   * @param {string} videoId
   * @param {EpisodeInput} input
   * @param {{onlyIfNoCurrentEpisode?: boolean, onlyIfNoEpisodes?: boolean, isCurrent?: () => boolean}} [options]
   */
  function saveEpisode(videoId, input, { onlyIfNoCurrentEpisode = false, onlyIfNoEpisodes = false, isCurrent } = {}) {
    return changeSavedVideo(videoId, (video) => {
      if (isCurrent?.() === false) return;
      const srt = video.srt;
      if (!srt) throw new Error('Nạp phụ đề SRT tiếng Anh trước khi chọn tập.');
      if (onlyIfNoEpisodes && video.episodes.length > 0) return;
      if (onlyIfNoCurrentEpisode && video.episodes.some(({ id, srtVersion }) =>
        id === video.activeEpisodeId && srtVersion === srt.version)) return;
      if (input.srtVersion !== undefined && input.srtVersion !== srt.version) {
        throw new Error('Phụ đề SRT đã thay đổi. Hãy kiểm tra lại phạm vi trước khi lưu tập.');
      }
      const range = validateEpisodeSelection(srt, input);
      if (!range.ok) throw new Error(range.message);
      const offset = video.episodes.findIndex(({ id }) => id === input.id);
      if (input.id !== undefined && offset < 0) throw new Error('Không tìm thấy tập trong video này.');
      const previous = video.episodes[offset];
      let number = video.episodes.length + 1;
      const usedIds = new Set(video.episodes.map(({ id }) => id));
      while (usedIds.has(`ep-${number}`)) number++;
      const now = Date.now();
      const episode = {
        id: previous?.id ?? `ep-${number}`, title: input.title?.trim() || `Tập ${number}`,
        startCueId: input.startCueId, endCueId: input.endCueId, startMs: range.startMs, endMs: range.endMs,
        startText: range.cues[0].text, endText: range.cues[range.cueCount - 1].text,
        srtVersion: srt.version, createdAt: previous?.createdAt ?? now, updatedAt: now,
        ...(previous?.translationNotes !== undefined ? { translationNotes: previous.translationNotes } : {}),
      };
      const episodes = [...video.episodes];
      episodes[offset < 0 ? episodes.length : offset] = episode;
      /** @type {Partial<Video>} */
      const changes = { episodes, activeEpisodeId: episode.id };
      const translation = getEpisodeTranslations(video, episode.id);
      if (previous && translation && translation.srtVersion !== srt.version) {
        const currentById = new Map(srt.cues.map((cue) => [cue.id, cue]));
        changes.translations = {
          ...video.translations,
          [episode.id]: migrateEpisodeTranslations(translation, srt.version, currentById),
        };
      } else if (previous && translation && (previous.startCueId !== episode.startCueId || previous.endCueId !== episode.endCueId)) {
        const { manualUndo, ...retained } = translation;
        const characterReview = translation.characterRegistry && Object.keys(translation.characterRegistry).length
          ? { characterSourceChanged: true } : {};
        changes.translations = {
          ...video.translations,
          [episode.id]: { ...retained, ...characterReview },
        };
      }
      return changes;
    });
  }

  /** @param {string} videoId @param {string} episodeId */
  function selectEpisode(videoId, episodeId) {
    return changeSavedVideo(videoId, ({ episodes }) => {
      if (!episodes.some(({ id }) => id === episodeId)) throw new Error('Không tìm thấy tập trong video này.');
      return { activeEpisodeId: episodeId };
    });
  }

  /** @param {string} videoId @param {StudyProgressChange} change @param {{isCurrent?: () => boolean, onlyIfMissing?: boolean}} [options] */
  function saveStudyProgress(videoId, { mode, episodeId, srtVersion, cueId, draft, watched, dictationCueId, dictationAttempt, reviewUpdate, savedPosition }, { isCurrent, onlyIfMissing = false } = {}) {
    return changeSavedVideo(videoId, (video) => {
      if (isCurrent?.() === false) return;
      if (onlyIfMissing && video.studyProgress) return;
      if (mode !== undefined && !['prepare', 'understand', 'translate', 'dictation', 'review'].includes(mode)) {
        throw new Error('Chế độ học không hợp lệ.');
      }
      /** @type {StudyProgress} */
      const previous = video.studyProgress ?? { mode: 'prepare', episodes: {} };
      const nextMode = mode ?? previous.mode;
      let nextSavedPosition = previous.savedPosition;
      if (savedPosition === null) {
        nextSavedPosition = undefined;
      } else if (savedPosition !== undefined) {
        const { srt, episodes } = video;
        const posEpisode = episodes.find(({ id }) => id === savedPosition?.episodeId);
        if (!savedPosition || !isPlainRecord(savedPosition) || !posEpisode || !srt
          || srt.version !== savedPosition.srtVersion || posEpisode.srtVersion !== savedPosition.srtVersion) {
          throw new Error('Phụ đề hoặc tập đã thay đổi. Không thể lưu vị trí này.');
        }
        const posRange = validateEpisodeSelection(srt, posEpisode);
        const posHasCue = typeof savedPosition.cueId === 'string' && posRange.cues.some((cue) => cue.id === savedPosition.cueId);
        if (!posRange.ok || !posHasCue) {
          throw new Error('Câu cần lưu vị trí nằm ngoài phạm vi tập.');
        }
        if (savedPosition.timeMs !== undefined && (!Number.isSafeInteger(savedPosition.timeMs) || savedPosition.timeMs < 0)) {
          throw new Error('Mốc thời gian lưu vị trí không hợp lệ.');
        }
        nextSavedPosition = {
          episodeId: posEpisode.id,
          srtVersion: srt.version,
          cueId: savedPosition.cueId,
          ...(savedPosition.timeMs !== undefined ? { timeMs: savedPosition.timeMs } : {}),
          savedAt: Date.now(),
        };
      }
      if (episodeId === undefined && cueId === undefined && draft === undefined && srtVersion === undefined && !watched
        && dictationCueId === undefined && dictationAttempt === undefined && reviewUpdate === undefined) {
        if (nextMode === previous.mode && savedPosition === undefined) return undefined;
        const nextProgress = { ...previous, mode: nextMode };
        if (nextSavedPosition) nextProgress.savedPosition = nextSavedPosition;
        else delete nextProgress.savedPosition;
        return { studyProgress: nextProgress };
      }

      const { srt, episodes } = video;
      const episode = episodes.find(({ id }) => id === episodeId);
      if (!episode || !srt || srt.version !== srtVersion || episode.srtVersion !== srtVersion) {
        throw new Error('Phụ đề hoặc tập đã thay đổi. Hãy mở lại tập để lưu bản nháp.');
      }
      const range = validateEpisodeSelection(srt, episode);
      const hasCue = (id) => typeof id === 'string' && range.cues.some((cue) => cue.id === id);
      const hasDictationKey = (id) => isValidDictationKey(id, range.cues, srt.version);
      const needsCueId = cueId !== undefined || draft !== undefined
        || (!watched && dictationCueId === undefined && dictationAttempt === undefined && reviewUpdate === undefined);
      if (!range.ok || (needsCueId && !hasCue(cueId))) {
        throw new Error('Câu đã chọn nằm ngoài phạm vi tập.');
      }
      if (draft !== undefined && typeof draft !== 'string') throw new Error('Bản nháp phải là văn bản.');
      if (dictationCueId !== undefined && !hasDictationKey(dictationCueId)) {
        throw new Error('Câu nghe chép đã chọn nằm ngoài phạm vi tập.');
      }
      if (reviewUpdate !== undefined) {
        if (!isPlainRecord(reviewUpdate) || !hasDictationKey(reviewUpdate.cueId)) {
          throw new Error('Dữ liệu ôn tập không hợp lệ hoặc nằm ngoài phạm vi tập.');
        }
        if ((reviewUpdate.starred !== undefined && typeof reviewUpdate.starred !== 'boolean')
          || (reviewUpdate.suspect !== undefined && typeof reviewUpdate.suspect !== 'boolean')
          || (reviewUpdate.outcome !== undefined && !['pass', 'hint', 'fail'].includes(reviewUpdate.outcome))
          || (reviewUpdate.outcome !== undefined && !isValidDateKey(reviewUpdate.today))
          || (reviewUpdate.today !== undefined && !isValidDateKey(reviewUpdate.today))) {
          throw new Error('Dữ liệu ôn tập không hợp lệ.');
        }
      }
      if (dictationAttempt !== undefined) {
        if (!dictationAttempt || typeof dictationAttempt !== 'object' || Array.isArray(dictationAttempt) || !hasDictationKey(dictationAttempt.cueId)) {
          throw new Error('Dữ liệu nghe chép không hợp lệ hoặc nằm ngoài phạm vi tập.');
        }
        const isNonNegInt = (v) => Number.isSafeInteger(v) && v >= 0;
        const isResultSummary = (r) => isPlainRecord(r)
          && isNonNegInt(r.expectedWords) && isNonNegInt(r.matchedWords)
          && isNonNegInt(r.wrongWords) && isNonNegInt(r.missingWords)
          && isNonNegInt(r.extraWords) && isNonNegInt(r.punctuationErrors)
          && typeof r.complete === 'boolean';
        const isValidHints = (h) => isPlainRecord(h) && Object.entries(h).every(([k, v]) =>
          /^\d+$/.test(k) && isPlainRecord(v) && Number.isSafeInteger(v.letters) && v.letters > 0
          && (v.revealed === undefined || typeof v.revealed === 'boolean'));
        if ((dictationAttempt.value !== undefined && typeof dictationAttempt.value !== 'string')
          || (dictationAttempt.checkedValue !== undefined && typeof dictationAttempt.checkedValue !== 'string')
          || (dictationAttempt.skipped !== undefined && typeof dictationAttempt.skipped !== 'boolean')
          || (dictationAttempt.attempts !== undefined && !isNonNegInt(dictationAttempt.attempts))
          || (dictationAttempt.firstResult !== undefined && !isResultSummary(dictationAttempt.firstResult))
          || (dictationAttempt.lastResult !== undefined && !isResultSummary(dictationAttempt.lastResult))
          || (dictationAttempt.hints !== undefined && !isValidHints(dictationAttempt.hints))
          || (dictationAttempt.incrementAttempt !== undefined && typeof dictationAttempt.incrementAttempt !== 'boolean')
          || (dictationAttempt.reset !== undefined && typeof dictationAttempt.reset !== 'boolean')) {
          throw new Error('Dữ liệu nghe chép không hợp lệ.');
        }
      }

      const previousEpisode = previous.episodes[episode.id];
      const current = previousEpisode?.srtVersion === srt.version ? previousEpisode : undefined;
      const drafts = { ...current?.drafts };
      if (draft !== undefined) {
        if (draft === '') delete drafts[cueId];
        else drafts[cueId] = draft;
      }
      const dictation = { ...current?.dictation };
      if (dictationAttempt !== undefined) {
        if (dictationAttempt.reset) {
          delete dictation[dictationAttempt.cueId];
        } else {
          const existing = dictation[dictationAttempt.cueId];
          const mergedHints = {};
          for (const source of [existing?.hints, dictationAttempt.hints]) {
            if (!source) continue;
            for (const [k, v] of Object.entries(source)) {
              const prevHint = mergedHints[k];
              const letters = Math.max(prevHint?.letters ?? 0, v.letters);
              const revealed = Boolean(prevHint?.revealed || v.revealed);
              mergedHints[k] = { letters, ...(revealed ? { revealed: true } : {}) };
            }
          }
          const hasHints = Object.keys(mergedHints).length > 0;
          const nextValue = dictationAttempt.value !== undefined ? dictationAttempt.value : existing?.value;
          const nextCheckedValue = dictationAttempt.checkedValue !== undefined ? dictationAttempt.checkedValue : existing?.checkedValue;
          const nextSkipped = dictationAttempt.skipped !== undefined ? dictationAttempt.skipped : Boolean(existing?.skipped);
          const nextAttempts = dictationAttempt.incrementAttempt
            ? (existing?.attempts ?? 0) + 1
            : Math.max(existing?.attempts ?? 0, dictationAttempt.attempts ?? 0);
          const nextFirstResult = existing?.firstResult
            ? { ...existing.firstResult }
            : dictationAttempt.firstResult ? { ...dictationAttempt.firstResult } : undefined;
          const nextLastResult = dictationAttempt.lastResult
            ? { ...dictationAttempt.lastResult }
            : existing?.lastResult ? { ...existing.lastResult } : undefined;
          const entry = {
            ...(nextValue ? { value: nextValue } : {}),
            ...(nextCheckedValue !== undefined ? { checkedValue: nextCheckedValue } : {}),
            ...(nextSkipped ? { skipped: true } : {}),
            ...(nextAttempts ? { attempts: nextAttempts } : {}),
            ...(nextFirstResult ? { firstResult: nextFirstResult } : {}),
            ...(nextLastResult ? { lastResult: nextLastResult } : {}),
            ...(hasHints ? { hints: mergedHints } : {}),
          };
          if (!entry.value && entry.checkedValue === undefined && !entry.skipped
            && !entry.attempts && !entry.firstResult && !entry.lastResult && !entry.hints) {
            delete dictation[dictationAttempt.cueId];
          } else {
            dictation[dictationAttempt.cueId] = entry;
          }
        }
      }
      const reviewCards = { ...current?.review?.cards };
      const reviewDaily = { ...current?.review?.daily };
      if (reviewUpdate !== undefined) {
        const existingCard = reviewCards[reviewUpdate.cueId];
        /** @type {StoredReviewCard} */
        let nextCard = existingCard ? { ...existingCard } : {};
        if (reviewUpdate.starred !== undefined) {
          if (reviewUpdate.starred) nextCard.starred = true;
          else delete nextCard.starred;
        }
        if (reviewUpdate.suspect !== undefined) {
          if (reviewUpdate.suspect) nextCard.suspect = true;
          else delete nextCard.suspect;
        }
        if (reviewUpdate.outcome !== undefined && reviewUpdate.today !== undefined) {
          const alreadyReviewedToday = existingCard?.lastReviewedDay === reviewUpdate.today;
          if (!alreadyReviewedToday) {
            const wasNew = !existingCard?.nextDueDay;
            const prevDay = reviewDaily[reviewUpdate.today] ?? { newCount: 0, reviewCount: 0 };
            const underCap = wasNew
              ? prevDay.newCount < MAX_NEW_PER_DAY
              : prevDay.reviewCount < MAX_REVIEW_PER_DAY;
            if (underCap) {
              nextCard = scheduleReviewCard(nextCard, { outcome: reviewUpdate.outcome, today: reviewUpdate.today });
              reviewDaily[reviewUpdate.today] = {
                newCount: prevDay.newCount + (wasNew ? 1 : 0),
                reviewCount: prevDay.reviewCount + (wasNew ? 0 : 1),
              };
            }
          }
        }
        if (Object.keys(nextCard).length) reviewCards[reviewUpdate.cueId] = nextCard;
        else delete reviewCards[reviewUpdate.cueId];
      }
      const nextCueId = cueId ?? current?.cueId;
      const nextDictationCueId = dictationCueId ?? current?.dictationCueId;
      const nextEpisodeProgress = {
        ...current,
        srtVersion: srt.version,
        ...(nextCueId !== undefined ? { cueId: nextCueId } : {}),
        drafts,
        ...(watched ? { watchedRange: `${episode.startCueId}:${episode.endCueId}` } : {}),
        ...(nextDictationCueId !== undefined ? { dictationCueId: nextDictationCueId } : {}),
      };
      if (Object.keys(dictation).length) nextEpisodeProgress.dictation = dictation;
      else delete nextEpisodeProgress.dictation;
      if (Object.keys(reviewCards).length || Object.keys(reviewDaily).length) {
        nextEpisodeProgress.review = {
          ...(Object.keys(reviewCards).length ? { cards: reviewCards } : {}),
          ...(Object.keys(reviewDaily).length ? { daily: reviewDaily } : {}),
        };
      } else {
        delete nextEpisodeProgress.review;
      }
      /** @type {StudyProgress} */
      const nextStudyProgress = {
        mode: nextMode,
        ...(nextSavedPosition ? { savedPosition: nextSavedPosition } : {}),
        episodes: {
          ...previous.episodes, [episode.id]: nextEpisodeProgress,
        },
      };
      return { studyProgress: nextStudyProgress };
    });
  }

  /** @param {string} videoId
   * @param {{episodeId: string, notes?: string, cueIds?: string[], maxChars?: number, revisionCueIds?: string[],
   *   schemaVersion?: number, promptVersion?: '1.2.1', maxCues?: number, forceNew?: boolean, allowSplit?: boolean}} options */
  function createTranslationExport(videoId, {
    episodeId, notes, cueIds, maxChars, revisionCueIds, schemaVersion, promptVersion, maxCues, forceNew = false, allowSplit = true,
  }) {
    return changeSavedVideo(videoId, (video) => {
      if (schemaVersion !== undefined && schemaVersion !== 1 && schemaVersion !== 2) {
        throw new Error('Phiên bản schema của lượt xuất này chưa được hỗ trợ.');
      }
      const v121 = promptVersion === '1.2.1' && schemaVersion === 2;
      if (promptVersion !== undefined && !v121) throw new Error('Prompt v1.2.1 cần lượt xuất schema v2.');
      if (maxCues !== undefined && (!Number.isSafeInteger(maxCues) || maxCues < 1)) {
        throw new Error('Số câu mỗi phần phải là số nguyên dương.');
      }
      const { srt } = video;
      if (!srt) throw new Error('Nạp phụ đề SRT tiếng Anh trước khi tạo prompt dịch.');
      const episode = video.episodes.find(({ id }) => id === episodeId);
      if (!episode) throw new Error('Không tìm thấy tập trong video này.');
      if (episode.srtVersion !== srt.version) throw new Error('Phụ đề SRT đã thay đổi. Hãy lưu lại phạm vi tập trước khi tạo prompt dịch.');
      const range = validateEpisodeSelection(srt, episode);
      if (!range.ok) throw new Error(range.message);
      let cues = range.cues;
      const isRevision = revisionCueIds !== undefined;
      const requestedIds = isRevision ? revisionCueIds : cueIds;
      if (requestedIds !== undefined) {
        if (!Array.isArray(requestedIds) || !requestedIds.length) throw new Error('Chọn ít nhất một câu.');
        const requested = new Set(requestedIds);
        cues = range.cues.filter(({ id }) => requested.has(id));
        if (cues.length !== requested.size) throw new Error('Có câu được chọn nằm ngoài phạm vi tập.');
      }

      const records = video.translationExports ?? [];
      const translationNotes = notes?.trim() || '';
      const videoNotes = video.translationNotes ?? '';
      const isSupplement = cueIds !== undefined && !isRevision;
      const maxPromptChars = Math.min(maxChars ?? DEFAULT_PROMPT_CHAR_LIMIT,
        v121 ? MAX_V121_PROMPT_CHARS : DEFAULT_PROMPT_CHAR_LIMIT);
      const saved = getEpisodeTranslations(video, episodeId);
      const translations = saved?.srtVersion === srt.version ? saved.lines : undefined;
      const characterRegistry = saved?.characterRegistry ?? {};
      const protectedRegistry = Object.fromEntries(Object.entries(characterRegistry).filter(([, profile]) => protectedPromptProfile(profile)));
      const characterSourceChanged = saved?.characterSourceChanged === true;
      /** @type {TranslationExport['revisionLines']} */
      let revisionLines;
      if (isRevision) {
        revisionLines = {};
        for (const { id } of cues) {
          const entry = translations?.[id];
          if (!entry?.vi) throw new Error(`Câu ${id} chưa có bản dịch để hiệu đính.`);
          revisionLines[id] = entry;
        }
      }
      const revisionKey = JSON.stringify(revisionLines);
      /** @type {Map<number, TranslationExport['parts']>} */
      const partsByIdLength = new Map();
      /** @param {string} exportId */
      const partsFor = (exportId) => {
        const idLength = JSON.stringify(exportId).length;
        let parts = partsByIdLength.get(idLength);
        if (!parts) {
          const metadata = {
            exportId, episodeId, episodeTitle: episode.title, videoTitle: video.title,
            notes: translationNotes, videoNotes, isSupplement, revisionLines,
          };
          if (v121) {
            parts = [];
            const budgetInput = { ...metadata, videoId, totalParts: cues.length, characterSourceChanged };
            if (maxCues === undefined) {
              const wholeSize = buildV121Prompt({
                ...budgetInput, part: 1, totalParts: 1, cues, characterRegistry: protectedRegistry,
              }).length;
              if (wholeSize <= maxPromptChars) {
                parts = [{ part: 1, cueIds: cues.map(({ id }) => id) }];
                partsByIdLength.set(idLength, parts);
                return parts;
              }
              if (!allowSplit) throw new WholePromptTooLongError(wholeSize, maxPromptChars, cues.length > 1);
            }
            const withRegistry = (registry, candidate, part) => buildV121Prompt({
              ...budgetInput, part, cues: candidate, characterRegistry: registry,
            }).length;
            const extraRegistry = withRegistry(characterRegistry, [], 1) - withRegistry(protectedRegistry, [], 1);
            const optionalRegistryBudget = Math.min(1200, extraRegistry);
            let batch = [];
            const required = (candidate) => withRegistry(protectedRegistry, candidate, parts.length + 1);
            const fits = (candidate) => {
              const context = collectTranslationContext(range.cues, candidate, translations, 5);
              const reservedContext = Math.min(1100, context.reduce((sum, row) => sum + JSON.stringify(row.text).length + 18, 0));
              return required(candidate) + optionalRegistryBudget + reservedContext <= maxPromptChars;
            };
            for (const cue of cues) {
              if (batch.length && (batch.length >= (maxCues ?? Infinity) || !fits([...batch, cue]))) {
                parts.push({ part: parts.length + 1, cueIds: batch.map(({ id }) => id) });
                batch = [];
              }
              if (!batch.length) {
                const minimum = required([cue]);
                if (minimum > maxPromptChars) throw new WholePromptTooLongError(minimum, maxPromptChars, false);
              }
              batch.push(cue);
            }
            if (batch.length) parts.push({ part: parts.length + 1, cueIds: batch.map(({ id }) => id) });
            partsByIdLength.set(idLength, parts);
            return parts;
          }
          // The number of parts cannot have more digits than the number of target cues.
          const overheadChars = (part, partCues) => buildTranslationPrompt({
            ...metadata, part, totalParts: cues.length, cues: [], cueCount: partCues.length,
            context: isSupplement || revisionLines || part > 1 ? collectTranslationContext(range.cues, partCues, translations) : [],
          }).length;
          parts = splitCuesIntoParts(cues, { maxChars: maxPromptChars, overheadChars, revisionLines })
            .map(({ part, totalParts, cues: partCues, cueIds }) => {
              // Fail only if the required content alone cannot fit. Optional context
              // can be shortened when copying a part that contains a long cue.
              buildTranslationPrompt({ ...metadata, part, totalParts, cues: partCues, maxChars: maxPromptChars });
              return { part, cueIds };
            });
          partsByIdLength.set(idLength, parts);
        }
        return parts;
      };
      const reusedIndex = forceNew ? -1 : records.findLastIndex((record) => record.episodeId === episodeId
        && record.schemaVersion === schemaVersion
        && record.promptVersion === promptVersion && record.maxCues === maxCues
        && (!v121 || record.maxChars === maxPromptChars)
        && record.srtVersion === srt.version && record.startCueId === episode.startCueId
        && record.endCueId === episode.endCueId && record.notes === translationNotes
        && (record.videoNotes ?? '') === videoNotes
        && JSON.stringify(record.revisionLines) === revisionKey
        && JSON.stringify(record.parts, ['part', 'cueIds']) === JSON.stringify(partsFor(record.exportId)));
      /** @type {Partial<Video>} */
      const changes = {};
      if (episode.translationNotes !== translationNotes) {
        changes.episodes = video.episodes.map((entry) => entry === episode ? { ...entry, translationNotes } : entry);
      }
      if (reusedIndex >= 0) {
        if (reusedIndex === records.length - 1) return changes.episodes ? changes : undefined;
        changes.translationExports = [...records.filter((_, index) => index !== reusedIndex), records[reusedIndex]];
      } else {
        const exportId = nextExportId(records);
        changes.translationExports = [...records, {
          exportId, episodeId, srtVersion: srt.version, startCueId: episode.startCueId, endCueId: episode.endCueId,
          notes: translationNotes, ...(videoNotes ? { videoNotes } : {}),
          parts: partsFor(exportId), createdAt: Date.now(), ...(revisionLines ? { revisionLines } : {}),
          ...(schemaVersion === undefined ? {} : { schemaVersion }),
          ...(v121 ? { promptVersion, maxCues, maxChars: maxPromptChars } : {}),
        }];
      }
      return changes;
    });
  }

  /**
   * @param {string} videoId
   * @param {{rawText: string, episodeId: string, allowOverwrite?: boolean, expectedSrtVersion?: number,
   *   reviewedConflicts?: ReviewedConflict[], reviewedCharacterConflicts?: CharacterConflict[]}} options
   */
  function saveEpisodeTranslations(videoId, {
    rawText, episodeId, allowOverwrite = false, expectedSrtVersion, reviewedConflicts, reviewedCharacterConflicts = [],
  }) {
    return changeSavedVideo(videoId, (video) => {
      if (expectedSrtVersion !== undefined && video.srt?.version !== expectedSrtVersion) {
        throw new Error('Phụ đề SRT đã thay đổi. Hãy tạo prompt dịch mới và kiểm tra lại JSON.');
      }
      const result = inspectTranslationImport({ rawText, video, episodeId });
      if (!result.ok) throw new Error(result.message);
      if (result.requiresOverwrite && allowOverwrite !== true) throw new Error('Hãy xác nhận ghi đè bản dịch đã lưu.');
      if (!result.hasChanges) return undefined;

      const { exportRecord, part, added, conflicts, characterConflicts, characterRegistry, characterChanges } = result;
      if (reviewedConflicts && conflicts.length) {
        const reviewed = new Map(reviewedConflicts.map((line) => [line.id, line]));
        if (conflicts.some(({ id, currentVi, nextVi }) =>
          reviewed.get(id)?.currentVi !== currentVi || reviewed.get(id)?.nextVi !== nextVi)) {
          throw new Error('Bản dịch đã thay đổi sau khi xem trước. Hãy kiểm tra JSON và xác nhận lại.');
        }
      }
      if (characterConflicts?.length) {
        const reviewed = new Set(reviewedCharacterConflicts.map((conflict) => JSON.stringify(conflict)));
        if (characterConflicts.some((conflict) => !reviewed.has(JSON.stringify(conflict)))) {
          throw new Error('Hồ sơ nhân vật có xung đột mới. Hãy kiểm tra lại JSON trước khi lưu.');
        }
      }
      const { exportId, srtVersion } = exportRecord;
      const current = getEpisodeTranslations(video, episodeId);
      const lines = current?.lines ? { ...current.lines } : {};
      const updatedAt = Math.max(Date.now(), (current?.updatedAt ?? 0) + 1);
      for (const { id, en, vi } of added) lines[id] = { vi, exportId, part, updatedAt, en };
      for (const { id, en, nextVi } of conflicts) lines[id] = { vi: nextVi, exportId, part, updatedAt, en };
      const translation = { ...current, srtVersion, updatedAt, lines, ...(characterChanges ? { characterRegistry } : {}) };
      return { translations: { ...video.translations, [episodeId]: translation } };
    });
  }

  /**
   * @param {string} videoId
   * @param {import('./episode-edits.js').EpisodeEditScope} scope
   * @param {(current: EpisodeTranslations, stamp: number, cues: Cue[]) => Partial<EpisodeTranslations> | undefined} edit
   * @param {boolean} [undo]
   */
  function editEpisodeData(videoId, scope, edit, undo = false) {
    return changeSavedVideo(videoId, (video) => {
      const { episodeId, srtVersion, startCueId, endCueId, expectedUpdatedAt } = scope;
      const episode = video.episodes.find(({ id }) => id === episodeId);
      const srt = video.srt;
      if (!episode || srt?.version !== srtVersion || episode.srtVersion !== srtVersion
        || episode.startCueId !== startCueId || episode.endCueId !== endCueId) {
        throw new Error('Nguồn hoặc phạm vi tập đã đổi. Hãy mở lại tập để chỉnh sửa.');
      }
      const range = validateEpisodeSelection(srt, episode);
      if (!range.ok) throw new Error(range.message);
      const current = getEpisodeTranslations(video, episodeId) ?? { srtVersion, updatedAt: 0, lines: {} };
      if (current.updatedAt !== expectedUpdatedAt) throw new Error('Dữ liệu đã thay đổi ở tab khác. Hãy kiểm tra lại.');
      const stamp = Math.max(Date.now(), current.updatedAt + 1);
      const action = edit(current, stamp, range.cues);
      if (!action) return;
      const translation = undo ? { ...action } : writeManualEdit(current, action, stamp);
      return { translations: { ...video.translations, [episodeId]: /** @type {EpisodeTranslations} */ (translation) } };
    });
  }

  /** @param {string} videoId @param {import('./episode-edits.js').EpisodeEditScope} scope
   * @param {Parameters<typeof editCharacterProfile>[1]} change */
  const saveCharacterProfile = (videoId, scope, change) =>
    editEpisodeData(videoId, scope, (current, stamp) => editCharacterProfile(current, change, stamp));
  /** @param {string} videoId @param {import('./episode-edits.js').EpisodeEditScope} scope
   * @param {Parameters<typeof mergeProfiles>[1]} selection */
  const mergeCharacterProfiles = (videoId, scope, selection) =>
    editEpisodeData(videoId, scope, (current, stamp) => mergeProfiles(current, selection, stamp));
  /** @param {string} videoId @param {import('./episode-edits.js').EpisodeEditScope} scope @param {CharacterConflict} conflict */
  const acceptCharacterProposal = (videoId, scope, conflict) =>
    editEpisodeData(videoId, scope, (current) => applyCharacterProposal(current, conflict));
  /** @param {string} videoId @param {import('./episode-edits.js').EpisodeEditScope} scope */
  const undoEpisodeEdit = (videoId, scope) => editEpisodeData(videoId, scope, undoManualEdit, true);
  /** @param {string} videoId @param {import('./episode-edits.js').EpisodeEditScope} scope
   * @param {Parameters<typeof editCueLine>[2] & {cueId: string}} change */
  const editCueTranslation = (videoId, scope, change) => editEpisodeData(videoId, scope, (current, stamp, cues) => {
    const cue = cues.find(({ id }) => id === change.cueId);
    if (!cue) throw new Error('Câu đã chọn nằm ngoài phạm vi tập.');
    return editCueLine(current, cue, change, stamp);
  });
  /** @param {string} videoId @param {string} rawText @param {import('./episode-backup.js').RestoreOptions} [options] */
  async function restoreEpisodeBackup(videoId, rawText, options) {
    const backup = parseEpisodeBackup(rawText);
    return changeSavedVideo(videoId, (video) => restoreBackupIntoVideo(video, backup, options));
  }

  /**
   * One-tap personal Note save (Đợt 2b.4). Deduplicates by (videoId, episodeId, srtVersion, cueId)
   * inside the IndexedDB transaction without overwriting existing focus phrase or other fields.
   * @param {string} videoId
   * @param {{episodeId: string, srtVersion: number, cueId: string, phrase?: string}} input
   */
  function newNoteRevision() {
    return typeof crypto?.randomUUID === 'function'
      ? crypto.randomUUID()
      : `rev-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  }

  /** @param {string} message */
  function noteConflictError(message) {
    const error = new Error(message);
    /** @type {any} */ (error).code = 'NOTE_CONFLICT';
    return error;
  }

  function normalizeNoteSelections(selections) {
    if (!Array.isArray(selections)) throw new Error('Danh sách từ chọn không hợp lệ.');
    const clean = [];
    const seen = new Set();
    for (const item of selections) {
      if (!isPlainRecord(item) || typeof item.id !== 'string' || !item.id.trim()) {
        throw new Error('Mục từ chọn không hợp lệ.');
      }
      const startIndex = item.startIndex;
      const endIndex = item.endIndex;
      const text = typeof item.text === 'string' ? item.text.trim() : '';
      if (!Number.isInteger(startIndex) || startIndex < 0 || !Number.isInteger(endIndex) || endIndex < startIndex || !text) {
        throw new Error('Vị trí từ chọn không hợp lệ.');
      }
      const cleanId = item.id.trim();
      if (seen.has(cleanId)) {
        throw new Error('Mã mục từ chọn bị trùng.');
      }
      seen.add(cleanId);
      clean.push({
        id: cleanId,
        startIndex,
        endIndex,
        text,
        pronunciation: Boolean(item.pronunciation),
        usage: Boolean(item.usage),
        locked: Boolean(item.locked || item.pronunciation || item.usage),
      });
    }
    clean.sort((a, b) => a.startIndex - b.startIndex || a.endIndex - b.endIndex);
    return clean;
  }

  async function saveNote(videoId, { episodeId, srtVersion, cueId, cueIds, phrase }) {
    /** @type {{status: 'created' | 'exists', note: import('../study/notes.js').StoredNote} | null} */
    let outcome = null;
    const saved = await changeSavedVideo(videoId, (video) => {
      const { srt, episodes } = video;
      const episode = episodes.find(({ id }) => id === episodeId);
      if (!episode || !srt || srt.version !== srtVersion || episode.srtVersion !== srtVersion) {
        throw new Error('Phụ đề hoặc tập đã thay đổi. Không thể ghi dấu Note cho câu này.');
      }
      const range = validateEpisodeSelection(srt, episode);
      if (!range.ok) {
        throw new Error('Câu cần ghi dấu nằm ngoài phạm vi tập hiện tại.');
      }
      /** @type {import('../subtitles/srt.js').Cue[]} */
      let resolvedCues = [];
      let effectiveCueId = cueId;
      if (Array.isArray(cueIds) && cueIds.length > 1) {
        const startIdx = range.cues.findIndex((entry) => entry.id === cueIds[0]);
        if (startIdx >= 0 && startIdx + cueIds.length <= range.cues.length) {
          let matches = true;
          for (let i = 0; i < cueIds.length; i++) {
            if (range.cues[startIdx + i].id !== cueIds[i]) {
              matches = false;
              break;
            }
          }
          if (matches) resolvedCues = range.cues.slice(startIdx, startIdx + cueIds.length);
        }
        if (resolvedCues.length !== cueIds.length) {
          throw new Error('Đoạn ghép cần ghi dấu không còn khớp phạm vi tập hiện tại.');
        }
        if (typeof effectiveCueId !== 'string' || !effectiveCueId.trim()) {
          effectiveCueId = `grp:v${srt.version}:${resolvedCues[0].id}:${resolvedCues[resolvedCues.length - 1].id}`;
        }
      } else {
        const singleId = Array.isArray(cueIds) && cueIds.length === 1 ? cueIds[0] : cueId;
        const cue = range.cues.find((entry) => entry.id === singleId);
        if (!cue) {
          throw new Error('Câu cần ghi dấu nằm ngoài phạm vi tập hiện tại.');
        }
        resolvedCues = [cue];
        effectiveCueId = cue.id;
      }
      if (phrase !== undefined && typeof phrase !== 'string') {
        throw new Error('Cụm quan tâm phải là văn bản.');
      }
      const noteKey = buildNoteKey({ episodeId: episode.id, srtVersion: srt.version, cueId: effectiveCueId });
      const existing = video.notes?.[noteKey];
      if (existing) {
        outcome = { status: 'exists', note: existing };
        return undefined;
      }
      const savedTranslations = getEpisodeTranslations(video, episode.id);
      const vi = savedTranslations?.srtVersion === srt.version
        ? resolvedCues.map((c) => savedTranslations.lines?.[c.id]?.vi?.trim() || '').filter(Boolean).join(' ') || undefined
        : undefined;
      const realVideoTitle = normalizeYouTubeTitle(video.title, video.videoId);
      const cleanPhrase = phrase?.trim() || undefined;
      const now = Date.now();
      const en = resolvedCues.length > 1
        ? resolvedCues.map((c) => c.text.trim()).filter(Boolean).join(' ')
        : resolvedCues[0].text;
      /** @type {import('../study/notes.js').StoredNote} */
      const note = {
        id: buildNoteId({ videoId: video.videoId, episodeId: episode.id, srtVersion: srt.version, cueId: effectiveCueId }),
        noteKey,
        revision: newNoteRevision(),
        videoId: video.videoId,
        ...(realVideoTitle ? { videoTitle: realVideoTitle } : {}),
        episodeId: episode.id,
        episodeTitle: episode.title,
        srtVersion: srt.version,
        cueId: effectiveCueId,
        ...(resolvedCues.length > 1 ? { cueIds: resolvedCues.map((c) => c.id) } : {}),
        startMs: resolvedCues[0].startMs,
        endMs: resolvedCues[resolvedCues.length - 1].endMs,
        en,
        ...(vi ? { vi } : {}),
        ...(cleanPhrase ? { phrase: cleanPhrase } : {}),
        createdAt: now,
        updatedAt: now,
      };
      outcome = { status: 'created', note };
      return { notes: { ...video.notes, [noteKey]: note } };
    });
    return { .../** @type {{status: 'created' | 'exists', note: import('../study/notes.js').StoredNote}} */ (outcome), video: saved };
  }

  /** @param {string} videoId @param {{noteKey: string, selections: import('../study/notes.js').NoteSelectionItem[], expectedRevision?: string | null}} input */
  function updateNoteSelections(videoId, { noteKey, selections, expectedRevision }) {
    return changeSavedVideo(videoId, (video) => {
      if (typeof noteKey !== 'string' || !noteKey) {
        throw new Error('Mã Note không hợp lệ.');
      }
      const cleanSelections = normalizeNoteSelections(selections);
      const existing = video.notes?.[noteKey];
      if (!existing) {
        throw expectedRevision !== undefined
          ? noteConflictError('Note này đã bị xóa ở tab khác.')
          : new Error('Không tìm thấy Note này trong sổ.');
      }
      if (expectedRevision !== undefined && (existing.revision ?? null) !== expectedRevision) {
        throw noteConflictError('Note đã thay đổi ở tab khác. Hãy tải lại trước khi lưu lựa chọn.');
      }
      const updated = { ...existing, revision: newNoteRevision(), updatedAt: Date.now() };
      if (cleanSelections.length) updated.selections = cleanSelections;
      else delete updated.selections;
      return { notes: { ...video.notes, [noteKey]: updated } };
    });
  }

  /** @param {string} videoId @param {{noteKey: string, phrase: string, expectedRevision?: string | null}} input */
  function updateNotePhrase(videoId, { noteKey, phrase, expectedRevision }) {
    return changeSavedVideo(videoId, (video) => {
      if (typeof noteKey !== 'string' || !noteKey || typeof phrase !== 'string') {
        throw new Error('Dữ liệu cập nhật Note không hợp lệ.');
      }
      const existing = video.notes?.[noteKey];
      if (!existing) {
        throw expectedRevision !== undefined
          ? noteConflictError('Note này đã bị xóa ở tab khác.')
          : new Error('Không tìm thấy Note này trong sổ.');
      }
      if (expectedRevision !== undefined && (existing.revision ?? null) !== expectedRevision) {
        throw noteConflictError('Note đã thay đổi ở tab khác. Hãy xem bản mới trước khi lưu.');
      }
      const cleanPhrase = phrase.trim();
      const updated = { ...existing, revision: newNoteRevision(), updatedAt: Date.now() };
      if (cleanPhrase) updated.phrase = cleanPhrase;
      else delete updated.phrase;
      return { notes: { ...video.notes, [noteKey]: updated } };
    });
  }

  /** @param {string} videoId @param {{noteKey: string, expectedRevision?: string | null}} input */
  function deleteNote(videoId, { noteKey, expectedRevision }) {
    return changeSavedVideo(videoId, (video) => {
      if (typeof noteKey !== 'string' || !noteKey) throw new Error('Mã Note không hợp lệ.');
      const existing = video.notes?.[noteKey];
      if (!existing) {
        if (expectedRevision !== undefined) {
          throw noteConflictError('Note này đã bị xóa ở tab khác.');
        }
        return undefined;
      }
      if (expectedRevision !== undefined && (existing.revision ?? null) !== expectedRevision) {
        throw noteConflictError('Note đã thay đổi hoặc được tạo lại ở tab khác. Hãy xem lại trước khi xóa.');
      }
      const nextNotes = { ...video.notes };
      delete nextNotes[noteKey];
      return { notes: Object.keys(nextNotes).length ? nextNotes : undefined };
    });
  }

  return {
    upsertVideo, listVideos, getVideo, renameVideo, backfillVideoTitle, saveVideoSrt, saveEpisode, selectEpisode,
    createTranslationExport, saveEpisodeTranslations, saveVideoTranslationNotes, saveStudyProgress,
    saveCharacterProfile, mergeCharacterProfiles, acceptCharacterProposal, undoEpisodeEdit, editCueTranslation, restoreEpisodeBackup,
    saveNote, updateNotePhrase, updateNoteSelections, deleteNote,
  };
}

export const {
  upsertVideo, listVideos, getVideo, renameVideo, backfillVideoTitle, saveVideoSrt, saveEpisode, selectEpisode,
  createTranslationExport, saveEpisodeTranslations, saveVideoTranslationNotes, saveStudyProgress,
  saveCharacterProfile, mergeCharacterProfiles, acceptCharacterProposal, undoEpisodeEdit, editCueTranslation, restoreEpisodeBackup,
  saveNote, updateNotePhrase, updateNoteSelections, deleteNote,
} = createLibrary();
