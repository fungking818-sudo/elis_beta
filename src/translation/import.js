// @ts-check

import { getEpisodeCues } from '../subtitles/episodes.js';
import { hasDangerousJsonKey, inspectCharacters, isCharacterTable } from './characters.js';
import { buildSampleTranslationJson } from './prompt.js';

/** @typedef {import('../storage/library.js').Video} Video */
/** @typedef {import('../storage/library.js').TranslationExport} TranslationExport */
/** @typedef {import('../subtitles/srt.js').Cue} Cue */
/** @typedef {{id: string, startMs: number, endMs: number, en: string, vi: string}} TranslationPreviewLine */
/** @typedef {Omit<TranslationPreviewLine, 'vi'> & {currentVi: string, nextVi: string}} TranslationConflict */
/**
 * @typedef {{expectedCount: number, receivedCount: number, missingCount: number, characterCount: number,
 *   newCharacterCount: number, missingCharacterKeyCount: number, unusedCharacterCount: number,
 *   duplicateColorCount: number, invalidColorCount: number, characterConflictCount: number, warningCount: number}} QualitySummary
 * @typedef {{ok: true, exportRecord: TranslationExport, part: number, totalParts: number, expectedCount: number,
 *   previewLines: TranslationPreviewLine[], added: TranslationPreviewLine[], unchanged: TranslationPreviewLine[],
 *   conflicts: TranslationConflict[], missingCues: Cue[], hasChanges: boolean, requiresOverwrite: boolean,
 *   sampleJson: string, qualitySummary: QualitySummary} & Partial<ReturnType<typeof inspectCharacters>>} SuccessfulImport
 * @typedef {SuccessfulImport | {ok: false, message: string, sampleJson: string, missingExport?: true}} TranslationInspection
 */

export const MAX_TRANSLATION_JSON_BYTES = 2 * 1024 * 1024;

const JSON_FENCE = /^(```|~~~)(?:json)?[ \t]*\r?\n([\s\S]*?)\r?\n[ \t]{0,3}\1$/i;
const MARKDOWN_FENCE_LINE = /^[ \t]{0,3}(`{3,}|~{3,})([^\r\n]*)\r?$/gmu;
const UNFINISHED_JSON_START = /^\s*(?:\{\s*"|\[\s*(?:[\[{"\d-]|true\b|false\b|null\b))/u;
const JSON_HEADING = /^json[ \t]*\r?\n[ \t]*(?=\{)/i;
const DESCRIBED_SPEAKER = /^([ \t]*(?:[-–—][ \t]+)?\p{Lu}[\p{L}\p{M}\p{N}.'’\-]*(?:[ \t]+\p{Lu}[\p{L}\p{M}\p{N}.'’\-]*){0,3})[ \t]+\([^()\r\n]+\)[ \t]*:/gmu;

/** @param {string} rawText */
function boundedText(rawText) {
  const text = typeof rawText === 'string' ? rawText : '';
  if (text.length > MAX_TRANSLATION_JSON_BYTES || new TextEncoder().encode(text).byteLength > MAX_TRANSLATION_JSON_BYTES) {
    throw new Error('JSON bản dịch vượt quá giới hạn 2 MB. Hãy nhập bản dịch theo từng phần nhỏ hơn.');
  }
  const trimmed = text.trim();
  if (!trimmed) throw new Error('Dán JSON bản dịch vào ô nhập trước khi kiểm tra.');
  return trimmed;
}

/** @param {string} rawText @returns {unknown} */
export function parseTranslationJsonText(rawText) {
  const trimmed = boundedText(rawText);
  const fence = JSON_FENCE.exec(trimmed);
  if (!fence && /^[ \t]*(?:```|~~~)/m.test(trimmed)) {
    throw new Error('JSON không hợp lệ. Chỉ dán JSON hoặc một khối Markdown chứa JSON, bỏ lời giải thích bên ngoài.');
  }
  const source = fence ? fence[2].trim() : trimmed.replace(JSON_HEADING, '');
  try {
    return JSON.parse(source);
  } catch (error) {
    const detail = error instanceof Error ? error.message : '';
    const offset = /\bposition (\d+)\b/i.exec(detail);
    const unfinished = /Unexpected end|Unterminated/i.test(detail);
    const unexpected = /Unexpected token '([^']+)'/i.exec(detail);
    let position = offset ? Number(offset[1]) : unfinished ? source.length : undefined;
    if (position === undefined && unexpected) {
      const token = unexpected[1];
      const first = source.indexOf(token);
      if (first >= 0 && first === source.lastIndexOf(token)) position = first;
    }
    const before = position === undefined ? null : source.slice(0, position).split(/\r\n?|\n/);
    const location = before ? ` ở dòng ${before.length}, cột ${(before.at(-1)?.length ?? 0) + 1}` : '';
    let reason = 'Hãy kiểm tra dấu phẩy, dấu ngoặc và dấu nháy kép.';
    if (unfinished) reason = 'Nội dung chưa hoàn chỉnh. Hãy kiểm tra dấu ngoặc và dấu nháy kép.';
    else if (/Unexpected non-whitespace/i.test(detail)) reason = 'Có nội dung thừa sau JSON.';
    else if (unexpected) reason = `Gặp ký tự hoặc giá trị không hợp lệ “${unexpected[1]}”.`;
    throw new Error(`JSON không hợp lệ${location}. ${reason}`, { cause: error });
  }
}

/** @param {unknown} value @returns {value is Record<string, unknown>} */
function isPlainObject(value) {
  return value !== null && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype;
}

/** @param {string} source @param {Record<string, unknown>[]} payloads */
function appendStrictPayload(source, payloads) {
  try {
    const value = JSON.parse(source);
    if (isPlainObject(value) && typeof value.exportId === 'string' && typeof value.episodeId === 'string'
      && Object.hasOwn(value, 'part') && Array.isArray(value.lines)) payloads.push(value);
  } catch {
    // An entire candidate must parse; nested objects are never tried on their own.
  }
}

/** @param {string} text @param {Record<string, unknown>[]} payloads */
function collectUnfencedPayloads(text, payloads) {
  let start = -1;
  let depth = 0;
  let quoted = false;
  let escaped = false;
  for (let index = 0; index < text.length; index++) {
    const ch = text[index];
    if (depth === 0) {
      if (ch === '{' || ch === '[') {
        start = index;
        depth = 1;
      }
      continue;
    }
    if (quoted) {
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === '"') quoted = false;
      continue;
    }
    if (ch === '"') quoted = true;
    else if (ch === '{' || ch === '[') depth++;
    else if (ch === '}' || ch === ']') {
      depth--;
      if (!depth && text[start] === '{') appendStrictPayload(text.slice(start, index + 1), payloads);
    }
  }
  return depth > 0 ? text.slice(start) : '';
}

/** @param {string} rawText */
function collectStrictPayloads(rawText) {
  const text = boundedText(rawText);
  /** @type {Record<string, unknown>[]} */
  const payloads = [];
  /** @type {{marker: string, language: string, bodyStart: number} | undefined} */
  let open;
  let outsideStart = 0;
  let unsafeRemainder = false;
  for (const match of text.matchAll(MARKDOWN_FENCE_LINE)) {
    const [line, marker, info] = match;
    const end = match.index + line.length;
    if (!open) {
      const unfinished = collectUnfencedPayloads(text.slice(outsideStart, match.index), payloads);
      // A fence may follow prose, but must not recover an object from an unfinished JSON wrapper.
      if (UNFINISHED_JSON_START.test(unfinished)) {
        throw new Error('Khối JSON bên ngoài chưa hoàn chỉnh. Hãy dán riêng JSON bản dịch.');
      }
      if (payloads.length && unfinished.includes('{', 1)) unsafeRemainder = true;
      open = { marker, language: info.trim().toLowerCase(), bodyStart: end };
    } else if (marker.startsWith(open.marker) && !info.trim()) {
      if (!open.language || open.language === 'json') {
        appendStrictPayload(text.slice(open.bodyStart, match.index), payloads);
      }
      open = undefined;
      outsideStart = end;
    }
  }
  const tail = !open ? collectUnfencedPayloads(text.slice(outsideStart), payloads)
    : !open.language || open.language === 'json' ? text.slice(open.bodyStart).trimStart() : '';
  // An unclosed note can hide a second object. Never treat that object as an independent payload.
  unsafeRemainder ||= UNFINISHED_JSON_START.test(tail) || tail.includes('{', 1);
  return { payloads, unsafeRemainder };
}

/**
 * @param {NonNullable<TranslationExport['revisionLines']>} revisionLines
 * @param {string[]} cueIds
 * @param {TranslationExport['revisionLines']} currentLines
 */
export function revisionPartMatches(revisionLines, cueIds, currentLines) {
  return cueIds.every((id) => {
    const before = revisionLines[id];
    const current = currentLines?.[id];
    return Boolean(before && current && before.vi === current.vi && before.updatedAt === current.updatedAt
      && before.exportId === current.exportId && before.part === current.part);
  });
}

/**
 * @param {{rawText: string, video?: Video | null, episodeId: string}} input
 * @returns {TranslationInspection}
 */
export function inspectTranslationImport({ rawText, video, episodeId }) {
  let sampleJson = '';
  /** @param {string} message */
  const invalid = (message) => ({ ok: /** @type {const} */ (false), message, sampleJson });
  if (!video?.srt) return invalid('Nạp phụ đề SRT tiếng Anh trước khi kiểm tra bản dịch.');
  const { srt } = video;
  const episode = video.episodes.find(({ id }) => id === episodeId);
  if (!episode) return invalid('Chọn tập cần nhập bản dịch.');
  if (episode.srtVersion !== srt.version) {
    return invalid('Tập này dùng phiên bản phụ đề SRT cũ. Hãy chọn lại phạm vi tập rồi tạo prompt dịch mới.');
  }

  const episodeCues = getEpisodeCues(srt, episode);
  const episodeCuesById = new Map(episodeCues.map((cue) => [cue.id, cue]));
  const exports = video.translationExports ?? [];
  const latest = exports.findLast((record) => record.episodeId === episode.id && record.srtVersion === srt.version);
  /** @param {TranslationExport | undefined} record @param {number} [partNumber] */
  const sampleFor = (record, partNumber) => {
    const part = record?.parts.find((entry) => entry.part === partNumber) ?? record?.parts[0];
    const cueId = part?.cueIds.find((id) => episodeCuesById.has(id));
    const cue = part ? episodeCuesById.get(cueId ?? '') : episodeCues[0];
    return buildSampleTranslationJson({ exportId: record?.exportId ?? 'exp-...', episodeId: episode.id,
      part: part?.part ?? 1, cues: cue ? [cue] : [] });
  };
  sampleJson = sampleFor(latest);

  let payload;
  let legacyError = '';
  try {
    payload = parseTranslationJsonText(rawText);
  } catch (error) {
    legacyError = error instanceof Error ? error.message : 'Không thể đọc JSON bản dịch.';
    let collection;
    try {
      collection = collectStrictPayloads(rawText);
    } catch {
      return invalid(legacyError);
    }
    const { payloads: candidates, unsafeRemainder } = collection;
    if ((candidates.length > 1 || unsafeRemainder) && candidates.some((value) =>
      exports.some((entry) => entry.exportId === value.exportId && entry.schemaVersion === 2))) {
      return invalid(unsafeRemainder
        ? 'Không xác định được ranh giới JSON. Hãy dán đúng một JSON bản dịch.'
        : 'Văn bản chứa nhiều khối JSON bản dịch. Chỉ dán một kết quả.');
    }
    if (candidates.length !== 1) return invalid(legacyError);
    payload = candidates[0];
  }
  if (!isPlainObject(payload)) return invalid('JSON bản dịch phải là một đối tượng có exportId, episodeId, part và lines.');
  if (typeof payload.exportId !== 'string') return invalid('exportId phải là mã dạng chuỗi từ prompt dịch.');
  const exportRecord = exports.find(({ exportId }) => exportId === payload.exportId);
  if (!exportRecord) {
    return {
      ...invalid(`Không tìm thấy exportId “${payload.exportId}” trong video này. Hãy kiểm tra mã trong prompt dịch.`),
      missingExport: true,
    };
  }
  const { schemaVersion } = exportRecord;
  if (schemaVersion !== undefined && schemaVersion !== 1 && schemaVersion !== 2) {
    return invalid('Phiên bản schema của lượt xuất này chưa được hỗ trợ.');
  }
  const strict = schemaVersion === 2;
  if (!strict && legacyError) return invalid(legacyError);
  /** @type {Record<string, import('./characters.js').CharacterProposal> | undefined} */
  let proposals;
  if (strict) {
    if (hasDangerousJsonKey(payload)) return invalid('JSON chứa khóa không an toàn.');
    if (!isCharacterTable(payload.characters)) return invalid('characters phải là bảng tên nhân vật có role, pronouns và color dạng chuỗi.');
    proposals = payload.characters;
  }
  if (exportRecord.episodeId !== episode.id) return invalid('exportId thuộc một tập khác. Hãy chọn đúng tập trước khi nhập bản dịch.');
  if (exportRecord.srtVersion !== srt.version) {
    if (!latest) sampleJson = '';
    return invalid('Bản dịch này thuộc phiên bản phụ đề SRT cũ. Hãy tạo prompt dịch mới.');
  }
  sampleJson = sampleFor(exportRecord);
  if (payload.episodeId !== episode.id) return invalid(`episodeId phải khớp với tập đang chọn (${episode.id}).`);
  const partInput = payload.part;
  const partNumber = strict && typeof partInput === 'string' && partInput.length > 0 && !/[^0-9]/u.test(partInput)
    ? Number(partInput) : partInput;
  const partRecord = typeof partNumber === 'number' && Number.isSafeInteger(partNumber) && partNumber > 0
    && exportRecord.parts.find(({ part }) => part === partNumber);
  if (!partRecord) return invalid('part phải là số nguyên chỉ một phần có trong prompt dịch này.');
  sampleJson = sampleFor(exportRecord, partRecord.part);
  if (!Array.isArray(payload.lines)) return invalid('lines phải là một mảng gồm các mục có id và vi.');
  const { revisionLines } = exportRecord;
  if ((strict || revisionLines) && (exportRecord.startCueId !== episode.startCueId || exportRecord.endCueId !== episode.endCueId)) {
    return invalid(revisionLines ? 'Phạm vi tập đã thay đổi. Hãy tạo prompt hiệu đính mới.'
      : 'Phạm vi tập đã thay đổi. Hãy tạo prompt dịch mới.');
  }

  const partCueIds = new Set(partRecord.cueIds);
  /** @type {Map<string, string>} */
  const nextLines = new Map();
  for (const [index, line] of payload.lines.entries()) {
    if (!isPlainObject(line) || typeof line.id !== 'string' || !line.id) {
      return invalid(`Mục ${index + 1} trong lines thiếu mã id dạng chuỗi.`);
    }
    if (nextLines.has(line.id)) return invalid(`Mã id “${line.id}” xuất hiện nhiều lần trong lines.`);
    if (!partCueIds.has(line.id) || !episodeCuesById.has(line.id)) {
      return invalid(`Mã id “${line.id}” nằm ngoài phần ${partRecord.part} hoặc ngoài phạm vi tập đã chọn.`);
    }
    if (typeof line.vi !== 'string') return invalid(`Bản dịch vi của “${line.id}” phải là chuỗi văn bản.`);
    if (strict && (!line.vi.trim() || line.id !== partRecord.cueIds[index])) {
      return invalid(`Hãy trả bản dịch có chữ và đúng thứ tự ID ở mục ${index + 1}.`);
    }
    nextLines.set(line.id, strict ? line.vi : line.vi.trim().normalize('NFC').replace(DESCRIBED_SPEAKER, '$1:'));
  }
  if (strict && nextLines.size !== partCueIds.size) return invalid('JSON chưa đủ các ID của phần này.');

  /** @type {TranslationPreviewLine[]} */
  const previewLines = [];
  /** @type {Cue[]} */
  const missingCues = [];
  for (const id of partRecord.cueIds) {
    const cue = episodeCuesById.get(id);
    if (!cue) continue;
    const vi = nextLines.get(id);
    if (vi) previewLines.push({ id, startMs: cue.startMs, endMs: cue.endMs, en: cue.text, vi });
    else missingCues.push(cue);
  }
  if (!previewLines.length) return invalid('JSON không có câu nào có bản dịch tiếng Việt để lưu.');

  const stored = video.translations?.[episode.id];
  const currentLines = stored?.lines;
  if (revisionLines) {
    if (missingCues.length) return invalid('JSON hiệu đính phải có bản dịch cho mọi câu đã chọn trong phần này.');
    if (!revisionPartMatches(revisionLines, partRecord.cueIds, currentLines)) {
      return invalid('Bản dịch đã thay đổi sau khi tạo yêu cầu. Hãy tạo prompt hiệu đính mới.');
    }
  }
  /** @type {TranslationPreviewLine[]} */
  const added = [];
  /** @type {TranslationPreviewLine[]} */
  const unchanged = [];
  /** @type {TranslationConflict[]} */
  const conflicts = [];
  for (const line of previewLines) {
    const { id, startMs, endMs, en, vi } = line;
    const currentVi = currentLines?.[id]?.vi;
    if (currentVi === undefined) added.push(line);
    else if (currentVi.normalize('NFC') === vi.normalize('NFC')) unchanged.push(line);
    else conflicts.push({ id, startMs, endMs, en, currentVi, nextVi: vi });
  }
  const characters = proposals
    ? inspectCharacters(proposals, previewLines, stored?.characterRegistry ?? {}, stored?.characterSourceChanged === true)
    : undefined;
  const warningCounts = new Map();
  for (const { code } of characters?.characterWarnings ?? []) {
    warningCounts.set(code, (warningCounts.get(code) ?? 0) + 1);
  }
  const expectedCount = previewLines.length + missingCues.length;
  const qualitySummary = {
    expectedCount, receivedCount: previewLines.length, missingCount: missingCues.length,
    characterCount: proposals ? Object.keys(proposals).length : 0,
    newCharacterCount: warningCounts.get('unconfirmed-character') ?? 0,
    missingCharacterKeyCount: warningCounts.get('missing-character-in-payload') ?? 0,
    unusedCharacterCount: warningCounts.get('unused-character') ?? 0,
    duplicateColorCount: warningCounts.get('duplicate-color') ?? 0,
    invalidColorCount: warningCounts.get('invalid-color') ?? 0,
    characterConflictCount: characters?.characterConflicts.length ?? 0,
    warningCount: characters?.characterWarnings.length ?? 0,
  };
  const requiresOverwrite = conflicts.length > 0;
  return { ok: true, exportRecord, part: partRecord.part, totalParts: exportRecord.parts.length,
    expectedCount, previewLines, added, unchanged, conflicts, missingCues, qualitySummary,
    hasChanges: added.length > 0 || requiresOverwrite || characters?.characterChanges === true,
    requiresOverwrite, sampleJson, ...characters };
}
