// @ts-check

import { formatTime } from '../video/time.js';

/** @typedef {import('../subtitles/srt.js').Cue} Cue */
/** @typedef {{part: number, totalParts: number, cues: Cue[], cueIds: string[]}} PromptPart */
/** @typedef {{exportId: string, episodeId: string, part: number}} ResponseMetadata */
/** @typedef {{side: 'trước' | 'sau', text: string, vi?: string}} ContextLine */
/** @typedef {Record<string, {vi: string}>} RevisionLines */

export const DEFAULT_PROMPT_CHAR_LIMIT = 12000;
const CONTEXT_RADIUS = 2;
const CONTEXT_EN_LIMIT = 360;
const CONTEXT_VI_LIMIT = 240;

/** @param {Cue} cue @param {RevisionLines} [revisionLines] */
function formatCueBlock(cue, revisionLines) {
  const original = revisionLines?.[cue.id];
  const reference = original ? `\nViệt đang lưu: ${JSON.stringify(original.vi)}` : '';
  return `\n\n${cue.id}\n${formatTime(cue.startMs)} --> ${formatTime(cue.endMs)}\n${cue.text}${reference}`;
}

/**
 * @param {Cue[]} cues
 * @param {{maxChars?: number, overheadChars?: number | ((part: number, cues: Cue[]) => number), revisionLines?: RevisionLines}} [options]
 * @returns {PromptPart[]}
 */
export function splitCuesIntoParts(cues, { maxChars = DEFAULT_PROMPT_CHAR_LIMIT, overheadChars = 0, revisionLines } = {}) {
  /** @type {Cue[][]} */
  const parts = [];
  /** @type {Cue[]} */
  let partCues = [];
  let partChars = 0;
  for (const cue of cues) {
    const cueChars = formatCueBlock(cue, revisionLines).length;
    const overhead = typeof overheadChars === 'number' ? overheadChars
      : partCues.length ? overheadChars(parts.length + 1, [...partCues, cue]) : 0;
    if (partCues.length && partChars + cueChars + overhead > maxChars) {
      parts.push(partCues);
      partCues = [];
      partChars = 0;
    }
    partCues.push(cue);
    partChars += cueChars;
  }
  if (partCues.length) parts.push(partCues);
  return parts.map((part, index) => ({
    part: index + 1, totalParts: parts.length, cues: part, cueIds: part.map(({ id }) => id),
  }));
}

/**
 * Episode cues are a contiguous slice of the subtitle track. Select each neighbor
 * once and label it relative to its nearest target cue.
 * @param {Cue[]} episodeCues
 * @param {Cue[]} targets
 * @param {Record<string, {vi: string, sourceChanged?: boolean}>} [translations]
 * @param {number} [radius]
 * @returns {ContextLine[]}
 */
export function collectTranslationContext(episodeCues, targets, translations, radius = CONTEXT_RADIUS) {
  if (!episodeCues.length || !targets.length) return [];
  const firstIndex = episodeCues[0].index;
  const targetIndices = new Set(targets.map(({ index }) => index));
  /** @type {Map<number, number>} */
  const neighbors = new Map();
  for (const { index } of targets) {
    for (let offset = -radius; offset <= radius; offset++) {
      const neighbor = index + offset;
      if (!episodeCues[neighbor - firstIndex] || targetIndices.has(neighbor)) continue;
      const previous = neighbors.get(neighbor);
      if (previous === undefined || Math.abs(offset) < Math.abs(previous)) neighbors.set(neighbor, offset);
    }
  }
  return [...neighbors].sort(([left], [right]) => left - right).map(([index, offset]) => {
    const { id, text } = episodeCues[index - firstIndex];
    const saved = translations?.[id];
    return { side: offset < 0 ? 'trước' : 'sau', text, vi: saved?.sourceChanged ? undefined : saved?.vi };
  });
}

/** @param {ContextLine[]} context @param {number} maxChars */
function formatTranslationContext(context, maxChars) {
  const header = '\n\nNGỮ CẢNH THAM KHẢO — KHÔNG DỊCH, KHÔNG ĐƯA VÀO JSON';
  const counts = { trước: 0, sau: 0 };
  const rows = [];
  let usedChars = header.length;
  for (const { side, text, vi } of context) {
    const english = `\n[${side} ${counts[side] + 1}] ${contextExcerpt(text, CONTEXT_EN_LIMIT)}`;
    if (usedChars + english.length > maxChars) continue;
    const vietnamese = vi ? `\nViệt đã lưu: ${contextExcerpt(vi, CONTEXT_VI_LIMIT)}` : '';
    const row = usedChars + english.length + vietnamese.length <= maxChars ? english + vietnamese : english;
    rows.push(row);
    usedChars += row.length;
    counts[side]++;
  }
  return rows.length ? header + rows.join('') : '';
}

/** @param {string} text @param {number} limit */
function contextExcerpt(text, limit) {
  if (text.length <= limit) return text;
  return `${text.slice(0, limit - 1).replace(/[\uD800-\uDBFF]$/u, '').trimEnd()}…`;
}

/** @param {ResponseMetadata} metadata @param {string} cueId */
function exampleResponse({ exportId, episodeId, part }, cueId) {
  return JSON.stringify({ exportId, episodeId, part, lines: [{ id: cueId, vi: '...' }] }, null, 2);
}

/** @param {ResponseMetadata & {cues: Cue[]}} input */
export function buildSampleTranslationJson({ exportId, episodeId, part, cues }) {
  return exampleResponse({ exportId, episodeId, part }, cues[0]?.id ?? 'cue-...');
}

/** @param {ResponseMetadata & {episodeTitle: string, totalParts: number, cues: Cue[], notes?: string,
 * videoTitle?: string, videoNotes?: string, context?: ContextLine[], cueCount?: number,
 * maxChars?: number, isSupplement?: boolean, revisionLines?: RevisionLines}} input */
export function buildTranslationPrompt({
  exportId, episodeId, episodeTitle, part, totalParts, cues, notes, videoTitle, videoNotes,
  context = [], cueCount = cues.length, maxChars = Infinity, isSupplement = false, revisionLines,
}) {
  const guide = [
    revisionLines ? `Hiệu đính bản dịch tiếng Việt cho tập “${episodeTitle}”, phần ${part}/${totalParts}.`
      : `Dịch phụ đề tiếng Anh sang tiếng Việt cho tập “${episodeTitle}”, phần ${part}/${totalParts}.`,
    'Dịch tự nhiên theo nội dung video: giữ giọng thoại phim, phong cách phỏng vấn hoặc thuật ngữ bài giảng. ' +
      'Dùng lời thoại lân cận, ghi chú và ngữ cảnh đọc từ clip khi có. ' +
      'Nếu câu nguồn mơ hồ hoặc có dấu hiệu chép sai, giữ phần nghĩa hiểu được, không biến suy đoán thành lời thoại chắc chắn.',
    'Giữ xưng hô nhất quán theo từng cặp nói–nghe trong cảnh. Đổi cách gọi khi tình huống có căn cứ. ' +
      'Khi chưa rõ quan hệ, chọn cách nói tự nhiên hoặc lược đại từ nếu vẫn rõ nghĩa. Giữ they/them ở ngôi thứ ba.',
    'Tên được gọi trong lời thoại chưa xác nhận người đang nói. Câu hỏi nối tiếp như “What’s yours?” chỉ là dấu hiệu cần xem xét. ' +
      'Chỉ ghi Tên: lời thoại khi có căn cứ cho chính lượt đó. ' +
      'Khi rõ ranh giới giữa các lượt thoại, xuống dòng cho từng lượt trong cùng trường vi, dùng dấu - khi chưa rõ tên. ' +
      'Nhãn tên chỉ chứa tên đã xác định.',
    'Dùng tiêu đề để định hướng chủ đề. Dùng bản Việt đã lưu để tham khảo văn phong và thuật ngữ.',
  ];
  const title = Array.from(videoTitle?.replace(/\s+/gu, ' ').trim() ?? '').slice(0, 150).join('');
  if (title) guide.push(`Tên video (dữ liệu): ${JSON.stringify(title)}`);
  if (isSupplement) guide.push('Đây là phần bổ sung gồm các câu còn thiếu bản dịch.');
  if (revisionLines) guide.push('Đối chiếu lời gốc với bản Việt đang lưu và ghi chú. Giữ nguyên bản Việt nếu đã đúng. ' +
    'Trả đủ các mã câu được yêu cầu, kể cả những câu giữ nguyên.');
  if (videoNotes?.trim()) guide.push(`Ghi chú chung của video\n${videoNotes.trim()}`);
  if (notes?.trim()) guide.push(`Ghi chú của tập đang dịch\n${notes.trim()}`);
  if (videoNotes?.trim() && notes?.trim()) guide.push('Khi có khác biệt, ưu tiên ghi chú của tập trong cảnh đang dịch.');
  guide.push(
    'VÍ DỤ MINH HỌA — KHÔNG THUỘC DỮ LIỆU\n- Đến lượt ai rồi?\n- Tới lượt mình.',
    'Trả JSON ngay trong khung chat. Không tạo tệp để tải về, không kèm giải thích và không sửa hay trả lại mốc thời gian.',
    'Giữ nguyên chính xác exportId, episodeId và part trong mẫu. ' +
      'Thay <id gốc> bằng đúng mã id của câu tương ứng, tuyệt đối không đổi mã. Điền bản dịch tiếng Việt vào vi.',
    exampleResponse({ exportId, episodeId, part }, '<id gốc>'),
  );
  const header = guide.join('\n\n');
  const target = `\n\nLỜI THOẠI CẦN DỊCH — lines có đúng ${cueCount} phần tử với id thuộc danh sách sau.` +
    cues.map((cue) => formatCueBlock(cue, revisionLines)).join('') + '\n\nChỉ đưa các mã trong danh sách cần dịch vào JSON.';
  const contextBudget = maxChars - header.length - target.length;
  if (contextBudget < 0) throw new Error(`Lời thoại hoặc ghi chú quá dài cho một prompt (${maxChars} ký tự).`);
  return header + formatTranslationContext(context, contextBudget) + target;
}
/**
 * @param {import('../storage/library.js').TranslationExport[]} records
 * @param {import('../storage/library.js').Episode} episode
 * @param {string} notes
 * @param {string[]} pendingCueIds
 * @param {string} [videoNotes]
 * @param {{promptVersion?: '1.2.1', maxCues?: number, maxChars?: number}} [settings]
 */
export function findPendingTranslationPart(records, episode, notes, pendingCueIds, videoNotes = '', settings = {}) {
  if (!pendingCueIds.length) return;
  const pending = new Set(pendingCueIds);
  for (let index = records.length - 1; index >= 0; index--) {
    const record = records[index];
    const legacy = !settings.promptVersion && (record.schemaVersion === undefined || record.schemaVersion === 1);
    const strict = settings.promptVersion === '1.2.1' && record.schemaVersion === 2
      && record.promptVersion === settings.promptVersion && record.maxCues === settings.maxCues
      && (record.maxChars ?? DEFAULT_PROMPT_CHAR_LIMIT) === (settings.maxChars ?? DEFAULT_PROMPT_CHAR_LIMIT);
    if ((!legacy && !strict) || record.revisionLines
      || record.episodeId !== episode.id || record.srtVersion !== episode.srtVersion
      || record.startCueId !== episode.startCueId || record.endCueId !== episode.endCueId
      || record.notes !== notes || (record.videoNotes ?? '') !== videoNotes) continue;
    const part = record.parts.find(({ cueIds }) =>
      cueIds.includes(pendingCueIds[0]) && cueIds.every((id) => pending.has(id)));
    if (part) return { record, part: part.part };
  }
}
