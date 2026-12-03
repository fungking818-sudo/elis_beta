// @ts-check

import { validateEpisodeSelection } from '../subtitles/episodes.js';
import { isVideoId, parseVideoInput } from '../video/url.js';

/** @typedef {import('../subtitles/srt.js').Cue} Cue */
/** @typedef {import('../subtitles/srt.js').ParsedSrt | import('../subtitles/srt.js').SrtError} SrtResult */
/** @typedef {{version: number, fileName: string, importedAt: number, cueCount: number, durationMs: number, cues: Cue[]}} StoredSrt */
/** @typedef {import('../subtitles/episodes.js').EpisodeSelection} EpisodeInput */
/**
 * @typedef {{id: string, title: string, startCueId: string, endCueId: string, startMs: number, endMs: number,
 *   startText?: string, endText?: string, srtVersion: number, createdAt: number, updatedAt: number}} Episode
 * @typedef {{videoId: string, title: string, lastInput: string, createdAt: number, updatedAt: number,
 *   lastOpenedAt: number, srt: StoredSrt | null, episodes: Episode[], activeEpisodeId: string | null}} Video
 */
const STORE = 'videos';

/** @param {Cue} cue @param {number} offset */
function isCue(cue, offset) {
  return Boolean(cue && cue.id === `cue-${offset + 1}` && cue.index === offset + 1
    && Number.isSafeInteger(cue.startMs) && Number.isSafeInteger(cue.endMs)
    && cue.startMs >= 0 && cue.startMs < cue.endMs && typeof cue.text === 'string' && cue.text.trim());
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
      const video = change(current);
      store.put(video);
      return video;
    });
  }

  /** @param {string} videoId @param {(video: Video) => Partial<Video>} change */
  async function changeSavedVideo(videoId, change) {
    if (!isVideoId(videoId)) throw new Error('ID video YouTube không hợp lệ.');
    return update(videoId, (video) => {
      if (!video) throw new Error('Chưa có video này trong thư viện.');
      return { ...video, ...change(video), updatedAt: Date.now() };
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
      videos.filter(isStoredVideo).sort((a, b) => b.lastOpenedAt - a.lastOpenedAt || b.updatedAt - a.updatedAt));
  }

  /** @param {string} videoId @returns {Promise<Video | null>} */
  async function getVideo(videoId) {
    if (!isVideoId(videoId)) return null;
    return transaction('readonly', (store) => store.get(videoId), (video) => isStoredVideo(video) ? video : null);
  }

  /** @param {string} videoId @param {string} title */
  function renameVideo(videoId, title) {
    return changeSavedVideo(videoId, () => ({ title: title.trim() || videoId }));
  }

  /** @param {string} videoId @param {SrtResult} parsedSrt @param {{fileName?: string}} [options] */
  async function saveVideoSrt(videoId, parsedSrt, { fileName = 'Phụ đề.srt' } = {}) {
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
      return { srt, episodes };
    });
  }

  /** @param {string} videoId @param {EpisodeInput} input */
  function saveEpisode(videoId, input) {
    return changeSavedVideo(videoId, (video) => {
      const srt = video.srt;
      if (!srt) throw new Error('Nạp phụ đề SRT tiếng Anh trước khi chọn tập.');
      if (input.srtVersion !== undefined && input.srtVersion !== srt.version) {
        throw new Error('Phụ đề SRT đã thay đổi. Hãy kiểm tra lại phạm vi trước khi lưu tập.');
      }
      const range = validateEpisodeSelection(srt, input);
      if (!range.ok) throw new Error(range.message);
      const offset = video.episodes.findIndex(({ id }) => id === input.id);
      if (input.id !== undefined && offset < 0) throw new Error('Không tìm thấy tập trong video này.');
      const previous = video.episodes[offset];
      const number = offset < 0 ? video.episodes.length + 1 : offset + 1;
      const now = Date.now();
      const episode = {
        id: previous?.id ?? `ep-${number}`, title: input.title?.trim() || `Tập ${number}`,
        startCueId: input.startCueId, endCueId: input.endCueId, startMs: range.startMs, endMs: range.endMs,
        startText: range.cues[0].text, endText: range.cues[range.cueCount - 1].text,
        srtVersion: srt.version, createdAt: previous?.createdAt ?? now, updatedAt: now,
      };
      const episodes = [...video.episodes];
      episodes[offset < 0 ? episodes.length : offset] = episode;
      return { episodes, activeEpisodeId: episode.id };
    });
  }

  /** @param {string} videoId @param {string} episodeId */
  function selectEpisode(videoId, episodeId) {
    return changeSavedVideo(videoId, ({ episodes }) => {
      if (!episodes.some(({ id }) => id === episodeId)) throw new Error('Không tìm thấy tập trong video này.');
      return { activeEpisodeId: episodeId };
    });
  }

  return { upsertVideo, listVideos, getVideo, renameVideo, saveVideoSrt, saveEpisode, selectEpisode };
}

export const { upsertVideo, listVideos, getVideo, renameVideo, saveVideoSrt, saveEpisode, selectEpisode } = createLibrary();
