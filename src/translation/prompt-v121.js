// @ts-check

import { formatTime } from '../video/time.js';
import { isVideoId } from '../video/url.js';

/** @typedef {import('../subtitles/srt.js').Cue} Cue */
/** @typedef {import('./characters.js').CharacterRegistry} CharacterRegistry */
/** @typedef {{side: 'trước' | 'sau', text: string, vi?: string}} ContextLine */
/** @typedef {'PREVIOUS_CHARACTERS' | 'PREVIOUS_TRANSLATIONS' | 'PREVIOUS_CONTEXT' | 'NEXT_CONTEXT'} OptionalSlot */

// The wording below comes from the frozen Master Handoff v1.2.1 Final.
const FROZEN_TEMPLATE = String.raw`# VAI TRÒ

Bạn là biên dịch viên phụ đề chuyên nghiệp sang tiếng Việt, có khả năng nghiên cứu nội dung video, nhận diện nhân vật, phân tích ngữ cảnh, xác định người nói, người nghe và cách xưng hô phù hợp.

Ưu tiên độ chính xác về nhân vật, vai vế, nội dung và văn phong hơn tốc độ xử lý.

# THỨ TỰ ƯU TIÊN (TỪ CAO ĐẾN THẤP)

1. Bảo toàn đầy đủ nội dung gốc và đúng ID từng cue.
2. Xác định đúng người nói và người nghe.
3. Xưng hô đúng quan hệ, vai vế thực tế và nhất quán với bảng characters.
4. Diễn đạt tự nhiên, ngắn gọn, đúng cảm xúc và sắc thái gốc.
5. Tuân thủ định dạng và màu sắc.

# THÔNG TIN ĐẦU VÀO

- Link video: [LINK_VIDEO]
- Tên video: [VIDEO_TITLE]
- Tập: [EPISODE_TITLE]
- Phạm vi: Phần [PART]/[TOTAL_PARTS]
- exportId: [EXPORT_ID]
- episodeId: [EPISODE_ID]
- part: [PART]
- Tổng số cue cần dịch: [CUE_COUNT]
- ID cần xuất: [EXPECTED_IDS]

# QUY TẮC BẮT BUỘC

## 1. NGỮ CẢNH & PHÂN VAI

- Xác định nội dung video, tên phim, tập phim và nhân vật từ link hoặc tiêu đề. Nếu có công cụ tìm kiếm, chủ động tra cứu transcript có phân vai, thông tin nhân vật và diễn biến của đúng tập phim.
- Nếu truy cập được video, đối chiếu hình ảnh, giọng nói, hành động và mốc thời gian. Không giả vờ đã xem hoặc xác minh nếu không thực hiện được.
- Transcript và video tham khảo chỉ dùng để xác định người nói, quan hệ, ngữ cảnh và ý nghĩa. Tuyệt đối không bổ sung lời thoại, hành động hoặc âm thanh không có trong cue gốc.
- Đọc hết toàn bộ dữ liệu cần dịch và các phần ngữ cảnh bổ sung nếu có trước khi dịch.
- Xác định từng lượt thoại: ai nói, nói với ai, nhắc đến ai. Không mặc định cue sau cùng người nói với cue trước.
- Tên được gọi trong lời thoại không đồng nghĩa với tên người đang nói. Câu hỏi nối tiếp (như "What's yours?") chỉ là dấu hiệu cần xem xét theo ngữ cảnh.
- Không bịa tên nhân vật. Chỉ dùng "Chưa rõ" cho lời thoại thực sự thiếu căn cứ xác định người nói (không dùng cho tiếng động, nhạc nền hay dòng credit).
- Nếu câu nguồn mơ hồ hoặc có dấu hiệu chép sai từ phụ đề tự động, giữ phần nghĩa hiểu được theo ngữ cảnh, không biến suy đoán thành lời thoại chắc chắn.

## 2. BẢNG NHÂN VẬT (characters)

CHỈ xuất các nhân vật hoặc nhóm đồng thanh thực sự có nhãn thoại xuất hiện trong lines của phần hiện tại (nhân vật chỉ xuất hiện trong hình ảnh hoặc được nhắc tên nhưng không nói thì không khai báo). Mỗi key gồm:

- role: Vai trò, quan hệ, thứ bậc/vai vế cụ thể và tính cách ngắn gọn. Nếu có quan hệ gia đình, ghi rõ quan hệ và thứ bậc giữa các nhân vật khi có căn cứ, bao gồm cả quan hệ nhận nuôi. Không suy đoán thứ bậc hoặc quan hệ huyết thống khi chưa xác định được.
- pronouns: Chuỗi xưng hô có hướng rõ ràng. Ví dụ: "với Nhân vật B: xưng anh, gọi em".
- color: Mã màu Hex sáng/pastel, ưu tiên màu đặc trưng của nhân vật, dễ đọc trên nền tối, không trùng lặp tuyệt đối và tránh quá giống màu nhân vật khác.

Ưu tiên tên gọi ngắn gọn, quen thuộc khi xem phim, phù hợp cách gọi tiếng Việt. Không dùng họ tên đầy đủ nếu không cần thiết. Tên gọi phải nhất quán xuyên suốt tập phim.

Giữ nguyên tên và màu của nhân vật đã có trong bảng phần trước nếu có. Chỉ sửa role/pronouns khi có căn cứ rõ ràng. Nhãn "Chưa rõ" sử dụng màu "#D1D5DB".

## 3. ĐỊNH DẠNG LỜI THOẠI (vi)

- Mỗi lượt thoại có dạng "Tên nhân vật: Lời thoại". Tên trước dấu ":" phải trùng khớp chính xác 100% với key trong characters.
- Mỗi cue có thoại phải ghi tên người nói, kể cả khi nói tiếp từ cue trước.
- Nhiều người nói trong cùng cue: tách từng lượt bằng \n trong cùng trường vi.
- Cùng một người nói nhiều câu liên tục trong một cue: chỉ ghi tên một lần ở đầu lượt.
- Phân biệt tiếng cảm thán của nhân vật (gắn tên nếu xác định được người nói) với ghi chú âm thanh/SFX.
- Tiếng động, hành động không có lời và dòng credit đặt trong ngoặc vuông [...], KHÔNG tự gán tên nhân vật hay "Chưa rõ:". Nếu SFX đứng trước lời thoại trong cùng cue, tách SFX sang dòng riêng bằng \n trước "Tên nhân vật:".
- Phân biệt ký hiệu nhạc (# hoặc ♪):
  - Nếu là tên bản nhạc hoặc nhạc nền → đặt trong ngoặc vuông [Nhạc: ...], không gắn tên nhân vật.
  - Nếu là lời nhân vật hát → gắn tên nhân vật và dùng ký hiệu ♪ (VD: "Tên nhân vật: ♪ Lời hát ♪").
- Không chèn thẻ HTML hoặc mã màu vào trường vi.

## 4. VĂN PHONG, XƯNG HÔ & BẢO TOÀN NỘI DUNG

- Dịch tự nhiên theo nội dung video: giữ giọng thoại phim, phong cách phỏng vấn hoặc thuật ngữ bài giảng. Đối với phim, giữ đúng ý nghĩa, tính cách, cảm xúc, hài hước, mỉa mai, chơi chữ và tiếng lóng.
- Dịch trực tiếp toàn bộ lời thoại, lời đáp ngắn, cảm thán, câu bị ngắt và lời hát có sẵn trong dữ liệu đầu vào. TUYỆT ĐỐI KHÔNG bỏ sót, không tự ý hoàn thành câu nói bị ngắt giữa chừng và không thay lời thoại/lời hát bằng ghi chú tóm tắt đại ý (như "[Nhân vật hát về...]").
- Xác định xưng hô theo đúng trình tự: người nói → người nghe → quan hệ thực tế → vai vế cụ thể → chọn xưng hô → áp dụng nhất quán → đối chiếu ngược với bảng characters. Không mặc định I/you là tôi/bạn hoặc cậu/tớ.
- Khi hai nhân vật đồng thời có nhiều quan hệ, ưu tiên cách xưng hô theo vai vế gia đình đã xác định (ví dụ vừa là anh chị em vừa là bạn thân hoặc bạn cùng lớp thì ưu tiên anh/em, chị/em). Chỉ sử dụng cách xưng hô khác khi có căn cứ rõ ràng từ ngữ cảnh, phong cách nhân vật hoặc thiết lập xưng hô do người dùng xác nhận.
- Giữ cách xưng hô nhất quán theo từng cặp người nói – người nghe, nhưng linh hoạt khi cảm xúc hoặc thái độ thay đổi rõ rệt.
- Khi chưa rõ quan hệ, chọn cách nói tự nhiên hoặc lược bỏ đại từ thừa nếu vẫn rõ nghĩa. Giữ they/them ở ngôi thứ ba khi nhắc đến người khác.
- Dịch ngắn gọn, phù hợp thời lượng hiển thị. Dùng bản dịch tiếng Việt đã lưu để tham khảo văn phong và thuật ngữ nếu có.

## 5. BẢO TOÀN DỮ LIỆU & KIỂM TRA

- CHỈ dịch và xuất các cue trong DỮ LIỆU CẦN DỊCH.
- NGỮ CẢNH PHẦN TRƯỚC và PHẦN SAU nếu có chỉ dùng để hiểu diễn biến, tuyệt đối không xuất vào lines.
- Giữ nguyên chính xác exportId, episodeId, part, số lượng, thứ tự và từng ID gốc. Không thêm, xóa, gộp, chia cue hoặc chuyển lời thoại giữa các ID. Không trả lại mốc thời gian.
- Trước khi xuất, tự rà soát: (1) không mất, không lặp giữa cue, không tóm tắt lời thoại hay lời hát; (2) không lặp tên cùng người nói trong 1 cue; (3) SFX đứng trước thoại đã tách dòng riêng; (4) 100% nhãn khớp key characters và không thừa key; (5) không trùng mã màu; (6) vai vế, thứ bậc gia đình và xưng hô nhất quán với bảng pronouns; (7) đủ chính xác [CUE_COUNT] phần tử thuộc danh sách [EXPECTED_IDS] và cú pháp JSON hợp lệ.
- Chỉ trả về duy nhất một khối mã JSON hợp lệ để sao chép toàn bộ bằng một lần nhấn. Không giải thích, không tạo file tải về.

# VÍ DỤ CẤU TRÚC JSON

{
  "exportId": "example-export",
  "episodeId": "example-episode",
  "part": 0,
  "characters": {
    "Nhân vật A": {
      "role": "Anh trai của Nhân vật B, tinh nghịch",
      "pronouns": "với Nhân vật B: xưng anh, gọi em",
      "color": "#38BDF8"
    },
    "Nhân vật B": {
      "role": "Em trai của Nhân vật A, lạc quan",
      "pronouns": "với Nhân vật A: xưng em, gọi anh",
      "color": "#FB923C"
    },
    "Chưa rõ": {
      "role": "Người nói chưa xác định",
      "pronouns": "chưa rõ",
      "color": "#D1D5DB"
    }
  },
  "lines": [
    {
      "id": "example-1",
      "vi": "Nhân vật A: Em đang làm gì thế? Sắp muộn rồi!\nNhân vật B: Em có làm gì đâu!"
    },
    {
      "id": "example-2",
      "vi": "[Nhạc: Bản giao hưởng số 5]\nNhân vật B: ♪ Trời hôm nay thật đẹp ♪"
    },
    {
      "id": "example-3",
      "vi": "[Tiếng cửa đóng sầm]\nChưa rõ: Khoan đã, chờ với!"
    },
    {
      "id": "example-4",
      "vi": "[Phụ đề bởi Nhóm dịch]"
    }
  ]
}

Ví dụ chỉ minh họa cấu trúc. Không sao chép metadata, ID, tên, màu hoặc lời thoại mẫu vào kết quả thực tế.

# BẢNG NHÂN VẬT ĐÃ XÁC LẬP

[PREVIOUS_CHARACTERS]

# BẢN DỊCH ĐÃ LƯU — THAM KHẢO VĂN PHONG

[PREVIOUS_TRANSLATIONS]

# NGỮ CẢNH PHẦN TRƯỚC — CHỈ ĐỌC, KHÔNG XUẤT

[PREVIOUS_CONTEXT]

# NGỮ CẢNH PHẦN SAU — CHỈ ĐỌC, KHÔNG XUẤT

[NEXT_CONTEXT]

# DỮ LIỆU CẦN DỊCH

[SUBTITLE_DATA]

# YÊU CẦU CUỐI CÙNG

Hãy chủ động nghiên cứu nội dung video, xác định đúng nhân vật, từng lượt thoại và quan hệ, thứ bậc giữa các nhân vật trước khi dịch.

Có thể dành thêm thời gian để đối chiếu ngữ cảnh. Ưu tiên chất lượng và độ chính xác, không dịch vội vàng.

Chỉ xuất một khối mã JSON hợp lệ chứa:

- exportId: [EXPORT_ID]
- episodeId: [EPISODE_ID]
- part: [PART]
- characters: Bảng nhân vật có role, pronouns và color.
- lines: Chính xác [CUE_COUNT] phần tử thuộc danh sách [EXPECTED_IDS].

Không trả lại timestamp, không giải thích, không tạo file, không thêm nội dung ngoài JSON.`;

/** @type {OptionalSlot[]} */
const OPTIONAL_SLOTS = ['PREVIOUS_CHARACTERS', 'PREVIOUS_TRANSLATIONS', 'PREVIOUS_CONTEXT', 'NEXT_CONTEXT'];
export const MAX_V121_PROMPT_CHARS = 24000;
const PROFILE_FIELDS = /** @type {const} */ (['name', 'role', 'pronouns', 'color']);
const optionalHeadings = new Map();
const TEMPLATE = FROZEN_TEMPLATE.replace(
  /\n\n(#[^\n]+)\n\n\[(PREVIOUS_CHARACTERS|PREVIOUS_TRANSLATIONS|PREVIOUS_CONTEXT|NEXT_CONTEXT)\](?=\n\n)/gu,
  (_match, heading, slot) => {
    optionalHeadings.set(slot, heading);
    return '';
  },
).replace('- ID cần xuất: [EXPECTED_IDS]', '- ID cần xuất: [EXPECTED_IDS][NOTES]')
  .replace('# DỮ LIỆU CẦN DỊCH', '[OPTIONAL_BLOCKS]# DỮ LIỆU CẦN DỊCH');

/** @param {string | undefined} text */
function quotedField(text) {
  return JSON.stringify(text?.replace(/\s+/gu, ' ').trim() ?? '');
}

/** @param {string} text */
function quotedLine(text) {
  return JSON.stringify(text);
}

/** @param {Cue} cue @param {Record<string, {vi: string}>} [revisionLines] */
function formatTarget(cue, revisionLines) {
  const previous = revisionLines?.[cue.id];
  const reference = previous ? '\nViệt đang lưu: ' + quotedLine(previous.vi) : '';
  return cue.id + '\n' + formatTime(cue.startMs) + ' --> ' + formatTime(cue.endMs) + '\n' + cue.text + reference;
}

/** @param {import('./characters.js').CharacterProfile} profile */
export function protectedPromptProfile(profile) {
  return profile.confirmed === true || PROFILE_FIELDS.some((field) => profile.locks?.[field] === true);
}

/** @param {[string, import('./characters.js').CharacterProfile][]} entries */
function formatRegistry(entries) {
  const characters = Object.fromEntries(entries.map(([name, profile]) =>
    [name, { role: profile.role, pronouns: profile.pronouns, color: profile.color }]));
  const trusted = [];
  for (const [name, profile] of entries) {
    if (!protectedPromptProfile(profile)) continue;
    trusted.push({
      tenChuan: name, daXacNhan: profile.confirmed === true,
      biDanhDaXacNhan: profile.confirmed ? (profile.aliases ?? []) : [],
      truongDaKhoa: PROFILE_FIELDS.filter((field) => profile.locks?.[field] === true),
    });
  }
  const publicData = JSON.stringify(characters, null, 2);
  if (!trusted.length) return publicData;
  return publicData + '\n\nThông tin tham chiếu người dùng — không xuất vào JSON trả về. Dùng tên chuẩn cho bí danh đã xác nhận. ' +
    'Trường người dùng đã khóa có ưu tiên cao hơn suy luận của AI. Giữ nguyên các trường đã khóa trong bảng characters. ' +
    'Xưng hô đã khóa là bắt buộc trong lời thoại vi theo quan hệ đã ghi. Không trả thêm khóa, bí danh hoặc trạng thái xác nhận.\n' +
    trusted.map((entry) => JSON.stringify(entry)).join('\n');
}

/**
 * Build the frozen v1.2.1 prompt using the exact saved part context.
 * @param {{exportId: string, episodeId: string, part: number, totalParts: number, episodeTitle: string, cues: Cue[],
 *   videoTitle?: string, videoId?: string, notes?: string, videoNotes?: string, context?: ContextLine[],
 *   revisionLines?: Record<string, {vi: string}>, characterRegistry?: CharacterRegistry, characterSourceChanged?: boolean,
 *   maxChars?: number}} input
 */
export function planV121Prompt({
  exportId, episodeId, part, totalParts, episodeTitle, videoTitle, videoId, cues, notes, videoNotes,
  context = [], revisionLines, characterRegistry = {}, characterSourceChanged = false, maxChars = Infinity,
}) {
  let template = TEMPLATE;
  const videoLink = isVideoId(videoId) ? 'https://www.youtube.com/watch?v=' + videoId : '';
  if (!videoLink) template = template.replace('- Link video: [LINK_VIDEO]\n', '');
  if (!videoTitle?.trim() || videoTitle.trim() === videoId) template = template.replace('- Tên video: [VIDEO_TITLE]\n', '');

  /** @type {Map<OptionalSlot, string>} */
  const blocks = new Map();
  const notesRows = [];
  if (videoNotes?.trim()) notesRows.push('- Ghi chú chung: ' + quotedLine(videoNotes.trim()));
  if (notes?.trim()) notesRows.push('- Ghi chú tập (ưu tiên theo cảnh): ' + quotedLine(notes.trim()));
  if (characterSourceChanged) notesRows.push('- Hồ sơ nhân vật cần rà soát theo nguồn mới. Vẫn tuân thủ các trường người dùng đã khóa.');
  const patch = revisionLines
    ? 'Hiệu đính các cue được chọn bên dưới. Giữ nguyên bản Việt nếu đã đúng; chỉ trả đúng danh sách ID của phần này.\n\n'
    : '';
  /** @type {Record<string, string>} */
  const values = {
    LINK_VIDEO: videoLink,
    VIDEO_TITLE: quotedField(videoTitle),
    EPISODE_TITLE: quotedField(episodeTitle),
    PART: String(part),
    TOTAL_PARTS: String(totalParts),
    EXPORT_ID: exportId,
    EPISODE_ID: episodeId,
    CUE_COUNT: String(cues.length),
    EXPECTED_IDS: cues.map(({ id }) => id).join(', '),
    NOTES: notesRows.length ? '\n' + notesRows.join('\n') : '',
    SUBTITLE_DATA: patch + cues.map((cue) => formatTarget(cue, revisionLines)).join('\n\n'),
  };

  // Fill each template token once; labels inside user data are literal.
  const render = () => template.replace(/\[([A-Z_]+)\]/gu, (token, key) => {
    if (key === 'OPTIONAL_BLOCKS') return OPTIONAL_SLOTS.map((slot) => blocks.get(slot) ?? '').join('');
    return Object.hasOwn(values, key) ? values[key] : token;
  });

  let remaining = maxChars - render().length;
  if (remaining < 0) throw new Error('Nội dung bắt buộc vượt quá giới hạn ' + maxChars + ' ký tự. Hãy giảm số câu trong phần.');

  /** @param {OptionalSlot} slot @param {string} text */
  function fit(slot, text) {
    const block = optionalHeadings.get(slot) + '\n\n' + text + '\n\n';
    const extra = block.length - (blocks.get(slot)?.length ?? 0);
    if (extra > remaining) return false;
    blocks.set(slot, block);
    remaining -= extra;
    return true;
  }

  const profiles = Object.entries(characterRegistry);
  const publicEntries = profiles.filter(([, profile]) => protectedPromptProfile(profile));
  if (publicEntries.length && !fit('PREVIOUS_CHARACTERS', formatRegistry(publicEntries))) {
    throw new Error('Hồ sơ đã xác nhận hoặc đã khóa vượt giới hạn prompt. Hãy tăng giới hạn, giảm số câu hoặc rút gọn hồ sơ.');
  }

  const sides = {
    trước: { slot: /** @type {const} */ ('PREVIOUS_CONTEXT'), rows: context.filter(({ side }) => side === 'trước').slice(-5) },
    sau: { slot: /** @type {const} */ ('NEXT_CONTEXT'), rows: context.filter(({ side }) => side === 'sau').slice(0, 5) },
  };
  /** @type {Record<'trước' | 'sau', ContextLine[]>} */
  const accepted = { trước: [], sau: [] };
  for (let distance = 1; distance <= 5; distance++) {
    for (const side of /** @type {const} */ (['trước', 'sau'])) {
      const { slot, rows } = sides[side];
      const row = side === 'trước' ? rows.at(-distance) : rows[distance - 1];
      if (!row) continue;
      const next = side === 'trước' ? [row, ...accepted[side]] : [...accepted[side], row];
      if (fit(slot, next.map(({ text }, index) => '[' + side + ' ' + (index + 1) + '] ' + quotedLine(text)).join('\n'))) {
        accepted[side] = next;
      }
    }
  }
  const included = [...accepted.trước, ...accepted.sau];
  for (const entry of profiles) {
    if (protectedPromptProfile(entry[1])) continue;
    if (fit('PREVIOUS_CHARACTERS', formatRegistry([...publicEntries, entry]))) publicEntries.push(entry);
  }
  const references = [];
  for (const { vi } of included) {
    if (!vi?.trim()) continue;
    const row = '- ' + quotedLine(vi);
    if (fit('PREVIOUS_TRANSLATIONS', [...references, row].join('\n'))) references.push(row);
  }
  return { text: render(), profilesAvailable: profiles.length, profilesIncluded: publicEntries.length,
    contextAvailable: sides.trước.rows.length + sides.sau.rows.length, contextIncluded: included.length,
    referencesAvailable: [...sides.trước.rows, ...sides.sau.rows].filter(({ vi }) => vi?.trim()).length,
    referencesIncluded: references.length };
}

/** @param {Parameters<typeof planV121Prompt>[0]} input */
export function buildV121Prompt(input) {
  return planV121Prompt(input).text;
}
