// @ts-check

import { parseTime } from '../video/time.js';

/** @typedef {{id: string, index: number, startMs: number, endMs: number, text: string}} Cue */
/** @typedef {{ok: true, cueCount: number, durationMs: number, cues: Cue[]}} ParsedSrt */
/** @typedef {{ok: false, message: string, blockIndex: number, lineNumber: number}} SrtError */

export const MAX_SRT_BYTES = 2 * 1024 * 1024;

const TIMESTAMP = String.raw`\d{2,}:[0-5]\d:[0-5]\d[,.]\d{3}`;
const POSITION = String.raw`(?:[ \t]+(?:X1|X2|Y1|Y2):\d+)*`;
const TIME_RANGE = new RegExp(`^(${TIMESTAMP})[ \\t]*-->[ \\t]*(${TIMESTAMP})${POSITION}$`);
const CUE_NUMBER = /^\d+$/;

/** @param {string} detail @param {number} blockIndex @param {number} lineNumber @returns {SrtError} */
function invalid(detail, blockIndex, lineNumber) {
  return { ok: false, message: `SRT lỗi ở khối ${blockIndex}, dòng ${lineNumber}. ${detail}`, blockIndex, lineNumber };
}

/** @param {string | Uint8Array} input @returns {ParsedSrt | SrtError} */
export function parseSrt(input) {
  const tooLarge = typeof input === 'string'
    ? input.length > MAX_SRT_BYTES || new TextEncoder().encode(input).byteLength > MAX_SRT_BYTES
    : input?.byteLength > MAX_SRT_BYTES;
  if (tooLarge) return invalid('Tệp SRT vượt quá giới hạn 2 MB. Hãy chọn tệp nhỏ hơn.', 1, 1);

  let text;
  if (typeof input === 'string') {
    text = input;
  } else {
    if (input instanceof Uint8Array && input.length >= 2
      && ((input[0] === 0xff && input[1] === 0xfe) || (input[0] === 0xfe && input[1] === 0xff))) {
      return invalid('Tệp dùng mã hóa UTF-16. Hãy lưu lại tệp SRT theo UTF-8.', 1, 1);
    }
    try {
      text = new TextDecoder('utf-8', { fatal: true }).decode(input);
    } catch {
      return invalid('Tệp không phải UTF-8 hợp lệ. Hãy lưu lại tệp SRT theo UTF-8.', 1, 1);
    }
  }
  const lines = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').split('\n');
  /** @type {Cue[]} */
  const cues = [];
  let durationMs = 0;
  let line = 0;
  while (line < lines.length) {
    if (!lines[line].trim()) {
      line++;
      continue;
    }
    const index = cues.length + 1;
    const header = lines[line].trim();
    if (!CUE_NUMBER.test(header) || !Number.isSafeInteger(Number(header)) || Number(header) < 1) {
      return invalid('Bắt đầu khối bằng số thứ tự nguyên dương.', index, line + 1);
    }

    line++;
    const timing = lines[line]?.trim() ?? '';
    const match = TIME_RANGE.exec(timing);
    if (!match) {
      return invalid('Dùng mốc dạng HH:MM:SS,mmm --> HH:MM:SS,mmm.', index, line + 1);
    }
    const startMs = parseTime(match[1].replace(',', '.'));
    const endMs = parseTime(match[2].replace(',', '.'));
    if (startMs === null || endMs === null || startMs >= endMs) {
      return invalid('Dùng mốc hợp lệ với thời điểm đầu nhỏ hơn thời điểm cuối.', index, line + 1);
    }
    if (cues.length && startMs < cues[cues.length - 1].startMs) {
      return invalid('Thời điểm bắt đầu không được sớm hơn câu trước.', index, line + 1);
    }

    const firstTextLine = ++line;
    while (line < lines.length && lines[line].trim()) {
      if (line > firstTextLine && TIME_RANGE.test(lines[line].trim()) && CUE_NUMBER.test(lines[line - 1].trim())) {
        return invalid('Thiếu dòng trống trước khối kế tiếp.', index + 1, line);
      }
      line++;
    }
    if (line === firstTextLine) return invalid('Thêm lời thoại sau dòng thời gian.', index, line + 1);
    cues.push({ id: `cue-${index}`, index, startMs, endMs, text: lines.slice(firstTextLine, line).join('\n') });
    durationMs = Math.max(durationMs, endMs);
  }
  if (!cues.length) return invalid('Tệp trống. Chọn tệp SRT có lời thoại.', 1, 1);
  return { ok: true, cueCount: cues.length, durationMs, cues };
}
