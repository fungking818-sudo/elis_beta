// @ts-check

/** @typedef {{startMs: number, endMs: number}} TimeRange */
/** @typedef {{episode: TimeRange, sentence: TimeRange}} StudyRanges */

/** @param {string} value */
export function parseTime(value) {
  const match = /^(?:(\d+):([0-5]\d)|(\d+)):([0-5]\d)(?:\.(\d{1,3}))?$/.exec(value.trim());
  if (!match) return null;

  const hours = Number(match[1] ?? 0);
  const minutes = Number(match[2] ?? match[3]);
  const seconds = Number(match[4]);
  const milliseconds = Number((match[5] ?? '').padEnd(3, '0'));
  const total = ((hours * 60 + minutes) * 60 + seconds) * 1000 + milliseconds;
  return Number.isSafeInteger(total) ? total : null;
}

/** @param {number} milliseconds */
export function formatTime(milliseconds) {
  const hours = Math.floor(milliseconds / 3_600_000);
  const minutes = Math.floor(milliseconds / 60_000) % 60;
  const seconds = Math.floor(milliseconds / 1000) % 60;
  const fraction = String(milliseconds % 1000).padStart(3, '0');
  const time = [hours, minutes, seconds].map((part) => String(part).padStart(2, '0')).join(':');
  return `${time}.${fraction}`;
}

/**
 * @param {{start: string, end: string}} episode
 * @param {{start: string, end: string}} sentence
 * @param {number | null} durationMs
 * @returns {{ok: true, ranges: StudyRanges} | {ok: false, field: string, message: string}}
 */
export function validateRanges(episode, sentence, durationMs) {
  const episodeStart = parseTime(episode.start);
  const episodeEnd = parseTime(episode.end);
  const sentenceStart = parseTime(sentence.start);
  const sentenceEnd = parseTime(sentence.end);

  if (episodeStart === null) return invalidTime('episode-start', 'Episode start');
  if (episodeEnd === null) return invalidTime('episode-end', 'Episode end');
  if (sentenceStart === null) return invalidTime('sentence-start', 'Line start');
  if (sentenceEnd === null) return invalidTime('sentence-end', 'Line end');

  if (episodeStart >= episodeEnd) {
    return { ok: false, field: 'episode-end', message: 'Episode start must be earlier than episode end.' };
  }
  if (sentenceStart >= sentenceEnd) {
    return { ok: false, field: 'sentence-end', message: 'Line start must be earlier than line end.' };
  }
  if (durationMs !== null) {
    const fields = [['episode-start', episodeStart], ['episode-end', episodeEnd],
      ['sentence-start', sentenceStart], ['sentence-end', sentenceEnd]];
    for (const [field, time] of /** @type {[string, number][]} */ (fields)) {
      if (time > durationMs) {
        return { ok: false, field, message: `Timestamp exceeds video duration (${formatTime(durationMs)}).` };
      }
    }
  }
  if (sentenceStart < episodeStart || sentenceEnd > episodeEnd) {
    return {
      ok: false,
      field: sentenceStart < episodeStart ? 'sentence-start' : 'sentence-end',
      message: 'Line timestamps must stay within the episode range.',
    };
  }

  return {
    ok: true,
    ranges: {
      episode: { startMs: episodeStart, endMs: episodeEnd },
      sentence: { startMs: sentenceStart, endMs: sentenceEnd },
    },
  };
}

/**
 * @param {string} field
 * @param {string} name
 * @returns {{ok: false, field: string, message: string}}
 */
function invalidTime(field, name) {
  return { ok: false, field, message: `${name} must use MM:SS or HH:MM:SS format (optional .mmm).` };
}
