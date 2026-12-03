// @ts-check

/** @typedef {import('./srt.js').Cue} Cue */
/** @typedef {{cues: Cue[], version?: number}} EpisodeSrt */
/** @typedef {{startCueId: string, endCueId: string, title?: string, id?: string, srtVersion?: number}} EpisodeSelection */
/** @typedef {{ok: false, message: string}} InvalidEpisode */

/**
 * @param {EpisodeSrt | null | undefined} srt
 * @param {EpisodeSelection} selection
 * @returns {InvalidEpisode | {ok: true, cueCount: number, startMs: number, endMs: number, cues: Cue[]}}
 */
export function validateEpisodeSelection(srt, { startCueId, endCueId }) {
  if (!srt?.cues?.length) return { ok: false, message: 'Nạp phụ đề SRT tiếng Anh trước khi chọn tập.' };
  const start = srt.cues.findIndex(({ id }) => id === startCueId);
  const end = srt.cues.findIndex(({ id }) => id === endCueId);
  if (start < 0 || end < 0) return { ok: false, message: 'Chọn Câu đầu và Câu cuối có trong phụ đề SRT.' };
  if (start > end || srt.cues[start].index > srt.cues[end].index) {
    return { ok: false, message: 'Câu đầu phải đứng trước hoặc trùng Câu cuối.' };
  }
  const cues = srt.cues.slice(start, end + 1);
  const startMs = cues[0].startMs;
  const endMs = cues.reduce((max, cue) => Math.max(max, cue.endMs), 0);
  if (!(startMs < endMs)) return { ok: false, message: 'Mốc bắt đầu tập phải sớm hơn mốc kết thúc.' };
  return { ok: true, cueCount: cues.length, startMs, endMs, cues };
}

/** @param {EpisodeSrt | null | undefined} srt @param {string} startCueId @param {string} endCueId */
export function getBoundaryPreview(srt, startCueId, endCueId, boundaryCount = 2) {
  const selection = validateEpisodeSelection(srt, { startCueId, endCueId });
  if (!selection.ok) return selection;
  const { cueCount, startMs, endMs, cues } = selection;
  const count = Math.max(0, Math.trunc(boundaryCount)) || 0;
  return { ok: /** @type {const} */ (true), cueCount, startMs, endMs,
    startCues: cues.slice(0, count), endCues: cues.slice(Math.max(0, cueCount - count)) };
}

/** @param {EpisodeSrt | null | undefined} srt @param {EpisodeSelection | null | undefined} episode */
export function getEpisodeCues(srt, episode) {
  if (!episode || (srt?.version !== undefined && episode.srtVersion !== undefined && episode.srtVersion !== srt.version)) return [];
  const result = validateEpisodeSelection(srt, episode);
  return result.ok ? result.cues : [];
}
