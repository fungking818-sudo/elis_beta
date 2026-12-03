// @ts-check

import { formatTime } from '../video/time.js';

/** @typedef {import('../subtitles/srt.js').Cue} Cue */
/** @typedef {{part: number, totalParts: number, cues: Cue[], cueIds: string[]}} PromptPart */
/** @typedef {{exportId: string, episodeId: string, part: number}} ResponseMetadata */

export const DEFAULT_PROMPT_CHAR_LIMIT = 12000;

/** @param {Cue} cue */
function formatCueBlock(cue) {
  return `\n\n${cue.id}\n${formatTime(cue.startMs)} --> ${formatTime(cue.endMs)}\n${cue.text}`;
}

/**
 * @param {Cue[]} cues
 * @param {{maxChars?: number, overheadChars?: number}} [options]
 * @returns {PromptPart[]}
 */
export function splitCuesIntoParts(cues, { maxChars = DEFAULT_PROMPT_CHAR_LIMIT, overheadChars = 0 } = {}) {
  /** @type {Cue[][]} */
  const parts = [];
  /** @type {Cue[]} */
  let partCues = [];
  let partChars = overheadChars;
  for (const cue of cues) {
    const cueChars = formatCueBlock(cue).length;
    if (partCues.length && partChars + cueChars > maxChars) {
      parts.push(partCues);
      partCues = [];
      partChars = overheadChars;
    }
    partCues.push(cue);
    partChars += cueChars;
  }
  if (partCues.length) parts.push(partCues);
  return parts.map((part, index) => ({
    part: index + 1, totalParts: parts.length, cues: part, cueIds: part.map(({ id }) => id),
  }));
}

/** @param {ResponseMetadata} metadata @param {string} cueId */
function exampleResponse({ exportId, episodeId, part }, cueId) {
  return JSON.stringify({ exportId, episodeId, part, lines: [{ id: cueId, vi: '...' }] }, null, 2);
}

/** @param {ResponseMetadata & {cues: Cue[]}} input */
export function buildSampleTranslationJson({ exportId, episodeId, part, cues }) {
  return exampleResponse({ exportId, episodeId, part }, cues[0]?.id ?? 'cue-...');
}

/** @param {ResponseMetadata & {episodeTitle: string, totalParts: number, cues: Cue[], notes?: string, isSupplement?: boolean}} input */
export function buildTranslationPrompt({ exportId, episodeId, episodeTitle, part, totalParts, cues, notes, isSupplement = false }) {
  const guide = [
    `Dịch phụ đề tiếng Anh sang tiếng Việt cho tập “${episodeTitle}”, phần ${part}/${totalParts}.`,
    'Đọc cả phần và dùng các câu liền kề để hiểu lời đáp, rồi dịch tự nhiên.',
    'Khi một mục gộp nhiều lượt thoại, ngắt câu theo mạch đối đáp và giữ đủ các lượt trong cùng trường vi.',
    'Phân biệt người nói, người nghe và người được nhắc tới. Giữ they/them ở ngôi thứ ba. ' +
      'Chỉ dùng xưng hô như bố/con khi lời thoại hoặc ghi chú cho thấy quan hệ đó. Khi chưa rõ, dùng cách gọi trung tính.',
  ];
  if (isSupplement) guide.push('Đây là phần bổ sung gồm các câu còn thiếu bản dịch.');
  if (notes?.trim()) guide.push(`Khi dịch, hãy áp dụng ghi chú sau về xưng hô, nhân vật và ngữ cảnh.\n${notes.trim()}`);
  guide.push(
    'Trả JSON ngay trong khung chat. Không tạo tệp để tải về, không kèm giải thích và không sửa hay trả lại mốc thời gian.',
    'Giữ nguyên chính xác exportId, episodeId và part trong mẫu. Thêm một mục trong lines cho mỗi câu bên dưới. ' +
      'Thay <id gốc> bằng đúng mã id của câu tương ứng, tuyệt đối không đổi mã. Điền bản dịch tiếng Việt vào vi.',
    exampleResponse({ exportId, episodeId, part }, '<id gốc>'),
    'Lời thoại và mốc thời gian gốc',
  );
  return guide.join('\n\n') + cues.map(formatCueBlock).join('');
}
