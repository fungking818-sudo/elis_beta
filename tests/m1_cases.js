import { createLibrary } from '../src/storage/library.js';
import { getBoundaryPreview, getEpisodeCues, validateEpisodeSelection } from '../src/subtitles/episodes.js';
import { parseSrt } from '../src/subtitles/srt.js';
import { buildTranscriptSrt, YOUTUBE_TRANSCRIPT_LABEL, YOUTUBE_TRANSCRIPT_PERMISSIONS } from '../src/subtitles/youtube.js';
import { checkDictation } from '../src/study/dictation.js';
import { formatTime } from '../src/video/time.js';
import { withFixturePage } from './m0_cases.js';

const VIDEO_A = 'M7lc1UVf-VE';
const VIDEO_B = 'dQw4w9WgXcQ';
const SAMPLE = [
  '10\n01:05:12,340 --> 01:05:13.500\nFirst line\nSecond line',
  '20\n01:05:14,000 --> 01:05:15,000\nAnother cue',
  '30\n01:10:00,100 --> 01:10:01,000\nBetween episodes',
  '40\n01:12:00,125 --> 01:12:01,000\nLater cue',
  '50\n01:12:02,000 --> 01:12:03,000\nFinal cue',
].join('\n\n');
const FIRST = { startCueId: 'cue-1', endCueId: 'cue-2' };
const SECOND = { startCueId: 'cue-4', endCueId: 'cue-5' };
const SRT_SIZE_LIMIT = 2 * 1024 * 1024;
const SRT_SIZE_ERROR = 'Tệp SRT vượt quá giới hạn 2 MB. Hãy chọn tệp nhỏ hơn.';

function equal(actual, expected) {
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    throw new Error(`Expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
  }
}

async function rejects(action, message) {
  try {
    await action;
  } catch (error) {
    if (!error.message.includes(message)) throw error;
    return;
  }
  throw new Error(`Expected rejection containing "${message}"`);
}

async function withLibrary(callback) {
  const dbName = `elis-m1-${crypto.randomUUID()}`;
  const options = { indexedDB, dbName };
  try {
    await callback(createLibrary(options), options);
  } finally {
    for (const target of [dbName, `${dbName}-viewlog`]) {
      await new Promise((resolve, reject) => {
        const deletion = indexedDB.deleteDatabase(target);
        deletion.onsuccess = resolve;
        deletion.onerror = () => reject(deletion.error);
        deletion.onblocked = () => reject(new Error(`Database still open: ${target}`));
      });
    }
  }
}

test('Learning captions: color only speaker labels and reuse an unambiguous translation label', async () => {
  const { appendSubtitle, renderLearningCaption } = await import('../src/study/captions.js');
  const target = document.createElement('p');
  const registry = {
    Gumball: { color: '#45ABFF', confirmed: true, aliases: ['Gum'] },
    Darwin: { color: '#E38237', confirmed: true },
  };
  const speakers = () => Array.from(target.querySelectorAll('.subtitle-speaker'), (name) => [name.textContent, name.style.color]);
  const english = 'So <b>literal markup</b>.';
  renderLearningCaption(target, { language: 'en', text: english, vi: 'Gum: Chào cậu.', registry });
  equal(target.textContent, `Gumball: ${english}`);
  equal(target.querySelector('b'), null);
  equal(speakers(), [['Gumball', 'rgb(69, 171, 255)']]);
  renderLearningCaption(target, { language: 'en', text: english, vi: 'Gumball: Chào cậu.\nDarwin: Chào!', registry });
  equal([target.textContent, speakers()], [`Gumball · Darwin\n${english}`, [['Gumball', 'rgb(69, 171, 255)'], ['Darwin', 'rgb(227, 130, 55)']]]);
  const ambiguous = 'First sentence. Another sentence.';
  renderLearningCaption(target, { language: 'en', text: ambiguous, vi: '**Anais**: Một câu.\n**Darwin:** Một câu khác.' });
  equal([target.textContent, speakers().map(([name]) => name)], [`Anais · Darwin\n${ambiguous}`, ['Anais', 'Darwin']]);
  renderLearningCaption(target, { language: 'en', text: 'First sentence. Hey, wait!', vi: '**Anais**: Một câu.\n**Darwin:** Khoan đã!' });
  equal(target.textContent, 'Anais: First sentence.\nDarwin: Hey, wait!');
  equal(speakers().map(([name]) => name), ['Anais', 'Darwin']);
  renderLearningCaption(target, { language: 'en', text: '>> Hello. >> Goodbye.', vi: 'Gumball: Chào cậu.', registry });
  equal([target.textContent, speakers()], ['Gumball\n>> Hello. >> Goodbye.', [['Gumball', 'rgb(69, 171, 255)']]]);
  renderLearningCaption(target, { language: 'en', text: 'Darwin: Hello.\nGum: Goodbye.', vi: '', registry });
  equal(speakers(), [['Darwin', 'rgb(227, 130, 55)'], ['Gum', 'rgb(69, 171, 255)']]);
  renderLearningCaption(target, { language: 'vi', text: 'Gumball: Đi nào!', registry, colorNames: false });
  equal([target.textContent, speakers()], ['Gumball: Đi nào!', []]);
  target.replaceChildren();
  appendSubtitle(target, 'Gum: Đi!\r\n[footsteps]', registry);
  equal([target.textContent, speakers()], ['Gum: Đi!\r\n[footsteps]', [['Gum', 'rgb(69, 171, 255)']]]);
});

test('Learning captions: recover legacy names and keep explicit English labels', async () => {
  const { renderLearningCaption } = await import('../src/study/captions.js');
  const target = document.createElement('p');
  const render = (text, vi, colorNames = true) => {
    renderLearningCaption(target, { language: 'en', text, vi, colorNames });
    return [target.textContent, Array.from(target.querySelectorAll('.subtitle-speaker'), (name) => name.textContent)];
  };

  equal(render('Let’s go.', 'Anais: Đi thôi.'), ['Anais: Let’s go.', ['Anais']]);
  equal(render('Let’s go.', 'Anais: Đi thôi.', false), ['Anais: Let’s go.', []]);
  equal(render('Mr. Robinson: Wait.', 'Anais: Khoan đã.'), ['Mr. Robinson: Wait.', ['Mr. Robinson']]);
  equal(render('>> First. >> Second.', 'Anais: Một.\nDarwin: Hai.'), ['Anais: First.\nDarwin: Second.', ['Anais', 'Darwin']]);
  equal(render('First. Second.', 'Anais: Một.\nDarwin: Hai.'), ['Anais · Darwin\nFirst. Second.', ['Anais', 'Darwin']]);
  equal(render('First. Second.', 'Anais: Một.\nChưa rõ: Hai.'), ['Anais\nFirst. Second.', ['Anais']]);
  equal(render('First. Second.', 'Anais: Một.\nDarwin: Hai.\nAnais: Ba.'), ['Anais · Darwin\nFirst. Second.', ['Anais', 'Darwin']]);
  for (const vi of ['Chưa rõ: Ừ.', 'Người kể: Ừ.', '**Người kể:** Ừ.', 'Ghi chú: Ừ.', 'SFX: Ừ.', '12:30: Ừ.', '[tiếng gõ]']) {
    equal(render('Yeah.', vi), ['Yeah.', []]);
  }
  equal(render('>> [footsteps]', 'Anais: Đi thôi.'), ['>> [footsteps]', []]);
  equal(render('>> [footsteps] >> [music]', 'Anais: Đi thôi.'), ['>> [footsteps] >> [music]', []]);
});

test('Learning captions: show names as a group and preserve wrapped English', async () => {
  const { renderLearningCaption } = await import('../src/study/captions.js');
  const target = document.createElement('p');
  const text = 'The same sentence\r\nwraps across two lines.';
  renderLearningCaption(target, { language: 'en', text, vi: '- **Anais:** Cùng một câu.', colorNames: false });
  const group = target.querySelector('.subtitle-speaker-list');
  equal(group?.textContent, 'Anais');
  equal(group?.getAttribute('role'), 'group');
  equal(group?.getAttribute('aria-label'), 'Người nói');
  equal(target.querySelector('.subtitle-speaker'), null);
  equal(target.textContent, `Anais\n${text}`);
  equal(target.lastChild?.textContent, text);
});

test('Learning caption settings: restore validated preferences and apply edits without reloading', async () => {
  const { setupCaptionSettings } = await import('../src/study/captions.js');
  const controls = document.createElement('div');
  const size = document.createElement('select');
  size.id = 'caption-size';
  for (const value of ['85', '100', '125', '150']) size.append(new Option(value, value));
  const opacity = document.createElement('input');
  opacity.type = 'range';
  opacity.id = 'caption-opacity';
  const placement = document.createElement('select');
  placement.id = 'caption-placement';
  for (const value of ['low', 'high']) placement.append(new Option(value, value));
  const colorNames = document.createElement('input');
  colorNames.type = 'checkbox';
  colorNames.id = 'caption-color-names';
  controls.append(size, opacity, placement, colorNames);
  const caption = document.createElement('p');
  let value = JSON.stringify({ size: 500, opacity: 30, placement: 'high', colorNames: 'false' });
  let writes = 0;
  let changed;
  const settings = setupCaptionSettings({ controls, caption, storage: {
    getItem: () => value,
    setItem: (_key, stored) => { value = stored; writes++; },
  }, onChange: (next) => { changed = { ...next }; } });
  equal([size.value, opacity.value, placement.value, colorNames.checked], ['100', '30', 'high', true]);
  equal([caption.style.getPropertyValue('--caption-scale'), caption.style.getPropertyValue('--caption-opacity'), caption.dataset.placement], ['1', '0.3', 'high']);
  equal(writes, 0);
  size.value = '125';
  opacity.value = '0';
  placement.value = 'low';
  colorNames.checked = false;
  opacity.dispatchEvent(new Event('input', { bubbles: true }));
  equal([settings.size, settings.opacity, settings.placement, settings.colorNames], [125, 0, 'low', false]);
  equal(changed, JSON.parse(value));
  equal([caption.style.getPropertyValue('--caption-scale'), caption.style.getPropertyValue('--caption-opacity'), caption.dataset.placement], ['1.25', '0', 'low']);
  opacity.dispatchEvent(new Event('change', { bubbles: true }));
  equal(writes, 1);
});

test('Dictation words: ignores case, punctuation and apostrophe variants without relaxing spelling', () => {
  const reference = '“I can’t wait, José!” [music]';
  equal(checkDictation(reference, "i\tCAN'T wait Jose\u0301!"), {
    tokens: ['I', 'can’t', 'wait', 'José'].map((text) => ({ text, matched: true })),
    expectedCount: 4,
    complete: true,
  });
  equal(checkDictation('I can’t wait', 'I cant wait').tokens.map(({ text }) => text), ['I', '**', 'wait']);
});

test('Dictation words: accepts unambiguous missing apostrophes only for expected contractions', () => {
  const result = checkDictation('I’m here. Don’t panic.', 'im here. dont panic.');
  equal(result, {
    tokens: ['I’m', 'here', '.', 'Don’t', 'panic', '.'].map((text) => ({ text, matched: true })),
    expectedCount: 4,
    complete: true,
  });
  for (const [expected, answer] of [['we’re', 'were'], ['I’ll', 'ill'], ['it’s', 'its'], ['were', 'we’re']]) {
    equal(checkDictation(expected, answer).complete, false);
  }
  equal(checkDictation('Wait, I’m not going', 'Wait im going').tokens.map(({ text }) => text),
    ['Wait', 'I’m', '**', 'going']);
});

test('Dictation words: requires source sentence periods without masking subsequent correct words', () => {
  const tokens = (expected, answer) => checkDictation(expected, answer).tokens.map(({ text }) => text);
  equal(tokens('I am fine. You are right.', 'i am fine you are right.'),
    ['I', 'am', 'fine', '**', 'You', 'are', 'right', '.']);
  equal(tokens('I paid 3.14.', 'I paid 3.14'), ['I', 'paid', '3.14', '**']);
  equal(checkDictation('i am fine', 'I am fine.').complete, true);
  equal(checkDictation('Dr. Lee said wait... then go.', 'Dr Lee said wait then go.').complete, true);
});

test('Dictation words: masks skipped, inserted and substituted words without shifting later matches', () => {
  const reference = 'Can you open the door?';
  const check = (answer) => {
    const result = checkDictation(reference, answer);
    equal([result.expectedCount, result.complete], [5, false]);
    return result.tokens.map(({ text }) => text);
  };
  equal(check('Can you open door'), ['Can', 'you', 'open', '**', 'door']);
  equal(check('Can you please open the door'), ['Can', 'you', '**', 'open', 'the', 'door']);
  equal(check('Can you close the door'), ['Can', 'you', '**', 'the', 'door']);
  equal(check('Can you open the door please'), ['Can', 'you', 'open', 'the', 'door', '**']);
  equal(checkDictation('No, no, wait!', 'no wait').tokens.map(({ text }) => text), ['No', '**', 'wait']);
});

test('Dictation words: handles blank answers and source segments without spoken words', () => {
  equal(checkDictation('[Applause] ♪', 'hello'), { tokens: [], expectedCount: 0, complete: false });
  equal(checkDictation('A word.', ' … '), {
    tokens: Array.from({ length: 3 }, () => ({ text: '**', matched: false })), expectedCount: 2, complete: false,
  });
});

test('Dictation words: retains verified edges on oversized mismatched input', () => {
  const reference = `Start ${'reference '.repeat(1100)}Finish`;
  const result = checkDictation(reference, `start ${'typed '.repeat(1100)}finish`);
  equal([result.expectedCount, result.tokens.length, result.complete], [1102, 1102, false]);
  equal(result.tokens.filter(({ matched }) => matched).map(({ text }) => text), ['Start', 'Finish']);
  equal(result.tokens.some(({ text }) => text === 'reference'), false);
});

test('M1 SRT: parses UTF-8 BOM, CRLF/LF/CR, multiline text and hour timestamps', () => {
  const bytes = new TextEncoder().encode('\uFEFF\r\n' + SAMPLE.replaceAll('\n', '\r\n') + '\r\n');
  const result = parseSrt(bytes);
  equal(result.ok, true);
  equal(result, parseSrt('\uFEFF' + SAMPLE.replaceAll('\n', '\r')));
  equal(result.cueCount, 5);
  equal(result.cues[0], {
    id: 'cue-1', index: 1, startMs: 3912340, endMs: 3913500, text: 'First line\nSecond line',
  });
  equal(result.cues.map((cue) => cue.id), ['cue-1', 'cue-2', 'cue-3', 'cue-4', 'cue-5']);
  const hours = parseSrt('1\n100:00:00,000 --> 100:01:00,000\nHello');
  equal(formatTime(hours.durationMs), '100:01:00.000');
});

test('M1 SRT: enforces the 2 MB UTF-8 limit before parsing', () => {
  const header = '1\n00:00:01,000 --> 00:00:02,000\n';
  const exact = header + 'A'.repeat(SRT_SIZE_LIMIT - header.length);
  equal(parseSrt(new TextEncoder().encode(exact)).ok, true);
  equal(parseSrt(exact).ok, true);
  for (const input of [new Uint8Array(SRT_SIZE_LIMIT + 1), exact + 'A',
    header + 'é'.repeat(SRT_SIZE_LIMIT / 2)]) {
    const result = parseSrt(input);
    equal([result.ok, result.blockIndex, result.lineNumber], [false, 1, 1]);
    equal(result.message.includes(SRT_SIZE_ERROR), true);
  }
});

test('M1 SRT: rejects malformed blocks with the original file line and block', () => {
  const time = '00:00:01,000 --> 00:00:02,000';
  const cases = [
    ['', 1, 1],
    ['\n\n0\n' + time + '\nText', 1, 3],
    [time + '\nText', 1, 1],
    ['1\n' + time.replace('-->', '->') + '\nText', 1, 2],
    ['1\n' + time.replace(':01,', ':60,') + '\nText', 1, 2],
    ['1\n' + time.replace('00:00:', '00:60:') + '\nText', 1, 2],
    ['1\n-' + time + '\nText', 1, 2],
    ['1\n' + time.replace(',000', ',00') + '\nText', 1, 2],
    ['1\n' + time.replace(':02,', ':01,') + '\nText', 1, 2],
    ['1\n' + time + '\n   ', 1, 3],
    ['\uFEFF\r\n1\r\n' + time + '\r\nHi\r\n \t\r\n\r\n2\r\nbad\r\nBye', 2, 8],
  ];
  for (const [source, blockIndex, lineNumber] of cases) {
    const error = parseSrt(source);
    equal([error.ok, error.blockIndex, error.lineNumber], [false, blockIndex, lineNumber]);
    equal(error.message.includes(`khối ${blockIndex}, dòng ${lineNumber}`), true);
  }
});

test('M1 SRT: detects a missing blank line and accepts numeric dialogue', () => {
  const blocks = SAMPLE.split('\n\n');
  const error = parseSrt('\r\n' + blocks.slice(0, 2).join('\r\n'));
  equal([error.ok, error.blockIndex, error.lineNumber], [false, 2, 6]);
  equal(error.message.includes('Thiếu dòng trống'), true);
  const numeric = parseSrt(blocks[0] + '\n42\n\n' + blocks[1]);
  equal(numeric.cues[0].text, 'First line\nSecond line\n42');
});

test('M1 SRT: requires non-decreasing cue starts and allows overlapping cues', () => {
  const [one, two] = SAMPLE.split('\n\n');
  const early = parseSrt(one + '\n\n' + two.replace('01:05:14,000', '01:05:12,339'));
  equal([early.ok, early.blockIndex, early.lineNumber], [false, 2, 7]);
  equal(early.message.includes('không được sớm hơn'), true);
  for (const time of ['01:05:12,340', '01:05:13,000']) {
    equal(parseSrt(one + '\n\n' + two.replace('01:05:14,000', time)).ok, true);
  }
});

test('M1 SRT: rejects invalid UTF-8 and both UTF-16 BOMs and accepts SubRip coordinates', () => {
  for (const [bytes, message] of [
    [[0x92], 'không phải UTF-8 hợp lệ'],
    [[0xff, 0xfe, 0x31, 0x00], 'mã hóa UTF-16'],
    [[0xfe, 0xff, 0x00, 0x31], 'mã hóa UTF-16'],
  ]) {
    const error = parseSrt(Uint8Array.from(bytes));
    equal([error.ok, error.blockIndex, error.lineNumber], [false, 1, 1]);
    equal(error.message.includes(message), true);
  }
  const placed = SAMPLE.replace('01:05:13.500', '01:05:13.500 X1:10 X2:20 Y1:30 Y2:40');
  equal(parseSrt(placed), parseSrt(SAMPLE));
  equal(parseSrt(placed.replace('Y2:40', 'Y2:-40')).ok, false);
  equal(parseSrt(placed.replace('01:05:13.500', '01:05:13.5000')).ok, false);
});

test('M1 YouTube transcript: normalizes rows, keeps distinct same-time dialogue and estimates end times', () => {
  const result = buildTranscriptSrt([
    { start_ms: 6700, text: 'Last.' },
    { start_ms: -1000, text: 'Invalid time' },
    { start_ms: 1000, text: '   First\n   phrase.  ' },
    { start_ms: 1000, text: 'First phrase.' },
    { start_ms: 1000, text: 'Second phrase, same time.' },
    { start_ms: 3600, text: '[Applause]' },
    { start_ms: 5200, text: '  ' },
  ], 9000);
  equal(result, { ok: true, cues: [
    { id: 'cue-1', index: 1, startMs: 1000, endMs: 3600, text: 'First phrase.' },
    { id: 'cue-2', index: 2, startMs: 1001, endMs: 3600, text: 'Second phrase, same time.' },
    { id: 'cue-3', index: 3, startMs: 6700, endMs: 9000, text: 'Last.' },
  ], durationMs: 9000 });
  equal(buildTranscriptSrt([{ start_ms: 0, text: '[Music]' }]).ok, false);
  equal(buildTranscriptSrt([{ start_ms: 1000, text: 'Only caption.' }]).durationMs, 5500);
});

test('M1 Episodes: inclusive cue selection and clear boundary previews', () => {
  const srt = parseSrt(SAMPLE);
  const preview = getBoundaryPreview(srt, SECOND.startCueId, SECOND.endCueId, 1);
  equal([preview.ok, preview.cueCount, preview.startMs, preview.endMs], [true, 2, 4320125, 4323000]);
  equal(preview.startCues.map((cue) => cue.text), ['Later cue']);
  equal(preview.endCues.map((cue) => cue.text), ['Final cue']);
  equal(getEpisodeCues(srt, FIRST), srt.cues.slice(0, 2));
  equal(validateEpisodeSelection(srt, { startCueId: 'cue-5', endCueId: 'cue-1' }).ok, false);
  equal(validateEpisodeSelection(null, FIRST).ok, false);
  const invalidRange = { cues: [{ ...srt.cues[0], endMs: 1 }, { ...srt.cues[1], startMs: 1, endMs: 2 }] };
  equal(validateEpisodeSelection(invalidRange, FIRST).ok, false);
});

test('M1 Episodes: uses the latest end time when an earlier cue contains a later cue', () => {
  const srt = parseSrt('1\n00:00:01,000 --> 00:00:05,000\nFirst\n\n2\n00:00:02,000 --> 00:00:03,000\nSecond');
  const range = validateEpisodeSelection(srt, FIRST);
  equal([range.ok, range.cueCount, range.startMs, range.endMs], [true, 2, 1000, 5000]);
});

test('M1 IndexedDB: deduplicates URL formats, stores before SRT and lists by recency', () => withLibrary(async (library, options) => {
  const first = await library.upsertVideo(`https://www.youtube.com/watch?v=${VIDEO_A}`, { title: 'Video A' });
  equal([first.title, first.srt, first.episodes, first.activeEpisodeId], ['Video A', null, [], null]);
  await library.upsertVideo(VIDEO_B);
  await nextTask(5);
  for (const input of [`https://youtu.be/${VIDEO_A}`, `youtube.com/shorts/${VIDEO_A}`, `youtube.com/live/${VIDEO_A}`, VIDEO_A]) {
    const reopened = await library.upsertVideo(input);
    equal([reopened.createdAt, reopened.title, reopened.lastInput], [first.createdAt, 'Video A', input]);
  }
  const reopened = createLibrary(options);
  equal((await reopened.listVideos()).map((video) => video.videoId), [VIDEO_A, VIDEO_B]);
  equal((await reopened.getVideo(VIDEO_A)).srt, null);
}));

test('M1 IndexedDB: versions SRT, remaps valid boundaries, preserves stale episodes and rejects bad writes', () => withLibrary(async (library, options) => {
  await library.upsertVideo(VIDEO_A);
  const srt = parseSrt(SAMPLE);
  await library.saveVideoSrt(VIDEO_A, srt, { fileName: 'english.srt' });
  await Promise.all([library.saveEpisode(VIDEO_A, FIRST), createLibrary(options).saveEpisode(VIDEO_A, SECOND)]);
  const before = await library.getVideo(VIDEO_A);
  equal(before.episodes.map(({ id, title }) => [id, title]), [['ep-1', 'Tập 1'], ['ep-2', 'Tập 2']]);
  await rejects(library.saveVideoSrt(VIDEO_A, parseSrt('bad')), 'khối 1, dòng 1');
  await rejects(library.saveVideoSrt(VIDEO_A, { ...srt, cues: [{ ...srt.cues[0], startMs: -1 }] }), 'SRT');
  await rejects(library.saveVideoSrt(VIDEO_A, { ...srt, cues: Array(1) }), 'SRT');
  await rejects(library.saveEpisode(VIDEO_A, { startCueId: 'cue-5', endCueId: 'cue-1' }), 'Câu đầu');
  await rejects(library.selectEpisode(VIDEO_A, 'ep-99'), 'tập');
  equal(await library.getVideo(VIDEO_A), before);
  await library.selectEpisode(VIDEO_A, 'ep-1');
  const reopened = await createLibrary(options).upsertVideo(VIDEO_A);
  equal(reopened.activeEpisodeId, 'ep-1');
  equal(getEpisodeCues(reopened.srt, reopened.episodes[0]).map((cue) => cue.id), ['cue-1', 'cue-2']);
  const updated = await library.saveVideoSrt(VIDEO_A, parseSrt(SAMPLE.split('\n\n').slice(0, 3).join('\n\n')
    .replace('01:05:12,340', '01:05:12,341')), { fileName: 'replacement.srt' });
  equal([updated.srt.version, updated.episodes[0].startMs, updated.episodes[0].srtVersion], [2, 3912341, 2]);
  equal(updated.episodes[1], before.episodes[1]);
  equal(getEpisodeCues(updated.srt, updated.episodes[1]), []);
  const longer = await library.saveVideoSrt(VIDEO_A, srt);
  equal(longer.srt.version, 3);
  equal(longer.episodes[1], before.episodes[1]);
  equal(getEpisodeCues(longer.srt, longer.episodes[1]), []);
  const edited = await library.saveEpisode(VIDEO_A, { id: 'ep-2', title: 'Repaired', ...FIRST });
  equal([edited.activeEpisodeId, edited.episodes[1].title, edited.episodes[1].srtVersion], ['ep-2', 'Repaired', 3]);
}));

test('M1 IndexedDB: rejects decreasing cue starts from callers and accepts overlap', () => withLibrary(async (library) => {
  await library.upsertVideo(VIDEO_A);
  const srt = parseSrt(SAMPLE);
  srt.cues[1].startMs = srt.cues[0].endMs - 1;
  const saved = await library.saveVideoSrt(VIDEO_A, srt);
  equal(saved.srt.cues[1].startMs, srt.cues[1].startMs);
  srt.cues[1].startMs = srt.cues[0].startMs - 1;
  await rejects(library.saveVideoSrt(VIDEO_A, srt), 'SRT');
  equal(await library.getVideo(VIDEO_A), saved);
}));

test('M1 IndexedDB: rejects an episode save against an older SRT version', () => withLibrary(async (library, options) => {
  const srt = parseSrt(SAMPLE);
  await library.upsertVideo(VIDEO_A);
  const first = await library.saveVideoSrt(VIDEO_A, srt);
  const current = await createLibrary(options).saveVideoSrt(VIDEO_A, srt);
  await rejects(library.saveEpisode(VIDEO_A, { ...FIRST, srtVersion: first.srt.version }),
    'Phụ đề SRT đã thay đổi. Hãy kiểm tra lại phạm vi trước khi lưu tập.');
  equal(await library.getVideo(VIDEO_A), current);
  const saved = await library.saveEpisode(VIDEO_A, { ...FIRST, srtVersion: current.srt.version });
  equal(saved.episodes[0].srtVersion, current.srt.version);
}));

test('M1 Đợt 3 storage: reloads mode and selected cue, merging scoped drafts from concurrent tabs', () => withLibrary(async (library, options) => {
  await library.upsertVideo(VIDEO_A);
  await library.upsertVideo(VIDEO_B);
  const srt = parseSrt(SAMPLE);
  await library.saveVideoSrt(VIDEO_A, srt);
  await library.saveEpisode(VIDEO_A, FIRST);
  const episodeId = 'ep-1';
  const seeded = await library.createTranslationExport(VIDEO_A, { episodeId, schemaVersion: 2 });
  await library.saveEpisodeTranslations(VIDEO_A, { episodeId, rawText: JSON.stringify({
    exportId: seeded.translationExports.at(-1).exportId, episodeId, part: 1,
    characters: { Lan: { role: 'Bạn học', pronouns: 'tớ', color: '#446688' } },
    lines: [{ id: 'cue-1', vi: 'Lan: Câu đã dịch.' }, { id: 'cue-2', vi: 'Câu thứ hai.' }],
  }) });
  const before = await library.saveEpisode(VIDEO_A, SECOND);
  const scope = { episodeId: 'ep-1', srtVersion: before.srt.version };
  const otherTab = createLibrary(options);
  await Promise.all([
    library.saveStudyProgress(VIDEO_A, { ...scope, cueId: 'cue-1', draft: '  Bản nháp đầu' }),
    otherTab.saveStudyProgress(VIDEO_A, { ...scope, cueId: 'cue-2', draft: 'Bản nháp hai\nDòng tiếp' }),
    otherTab.saveStudyProgress(VIDEO_A, { mode: 'translate' }),
  ]);
  await otherTab.saveStudyProgress(VIDEO_A, { ...scope, cueId: 'cue-2' });
  const saved = await createLibrary(options).getVideo(VIDEO_A);
  equal(saved.studyProgress.mode, 'translate');
  const firstEpisode = saved.studyProgress.episodes['ep-1'];
  equal(firstEpisode.cueId, 'cue-2');
  equal(firstEpisode.drafts['cue-1'], '  Bản nháp đầu');
  equal(firstEpisode.drafts['cue-2'], 'Bản nháp hai\nDòng tiếp');
  equal(saved.studyProgress.episodes['ep-2'], undefined);
  equal((await otherTab.getVideo(VIDEO_B)).studyProgress, undefined);
  const { studyProgress, updatedAt, ...originalFields } = saved;
  const { updatedAt: previousUpdate, ...previousFields } = before;
  equal(originalFields, previousFields);
  const erased = await library.saveStudyProgress(VIDEO_A, { ...scope, cueId: 'cue-1', draft: '' });
  equal(erased.studyProgress.episodes['ep-1'], { srtVersion: scope.srtVersion, cueId: 'cue-1', drafts: { 'cue-2': 'Bản nháp hai\nDòng tiếp' } });
}));

test('M1 Đợt 3 storage: rejects stale and invalid draft scopes, and isolates a replacement SRT', () => withLibrary(async (library) => {
  const valid = { episodeId: 'ep-1', srtVersion: 1, cueId: 'cue-1', draft: 'Nháp cũ' };
  await rejects(library.saveStudyProgress(VIDEO_A, valid), 'Chưa có video');
  await library.upsertVideo(VIDEO_A);
  await rejects(library.saveStudyProgress(VIDEO_A, valid), 'đã thay đổi');
  await library.saveVideoSrt(VIDEO_A, parseSrt(SAMPLE));
  await library.saveEpisode(VIDEO_A, FIRST);
  await library.saveStudyProgress(VIDEO_A, valid);
  await rejects(library.saveStudyProgress(VIDEO_A, { ...valid, cueId: 'cue-3' }), 'ngoài phạm vi');
  const replacement = await library.saveVideoSrt(VIDEO_A, parseSrt(SAMPLE));
  equal(replacement.srt.version, 2);
  await rejects(library.saveStudyProgress(VIDEO_A, valid), 'đã thay đổi');
  equal(await library.saveStudyProgress(VIDEO_A, { mode: 'understand' }, { isCurrent: () => false }), replacement);
  const fresh = await library.saveStudyProgress(VIDEO_A, { ...valid, srtVersion: 2, cueId: 'cue-2', draft: 'Nháp mới' });
  equal(fresh.studyProgress.episodes['ep-1'], { srtVersion: 2, cueId: 'cue-2', drafts: { 'cue-2': 'Nháp mới' } });
}));

test('M2 storage: persists dictation mode, position, attempts and skip state with scope validation', () => withLibrary(async (library) => {
  await library.upsertVideo(VIDEO_A);
  await library.saveVideoSrt(VIDEO_A, parseSrt(SAMPLE));
  const savedEp = await library.saveEpisode(VIDEO_A, FIRST);
  const scope = { episodeId: 'ep-1', srtVersion: savedEp.srt.version };

  await library.saveStudyProgress(VIDEO_A, { mode: 'dictation' });
  await library.saveStudyProgress(VIDEO_A, { ...scope, dictationCueId: 'cue-1', dictationAttempt: { cueId: 'cue-1', value: 'hello', checkedValue: 'hello' } });
  await library.saveStudyProgress(VIDEO_A, { ...scope, dictationCueId: 'cue-2', dictationAttempt: { cueId: 'cue-2', skipped: true } });

  const reloaded = await library.getVideo(VIDEO_A);
  equal(reloaded.studyProgress.mode, 'dictation');
  equal(reloaded.studyProgress.episodes['ep-1'], {
    srtVersion: scope.srtVersion,
    drafts: {},
    dictationCueId: 'cue-2',
    dictation: {
      'cue-1': { value: 'hello', checkedValue: 'hello' },
      'cue-2': { skipped: true },
    },
  });

  const cleared = await library.saveStudyProgress(VIDEO_A, { ...scope, dictationAttempt: { cueId: 'cue-2', value: '', skipped: false } });
  equal(cleared.studyProgress.episodes['ep-1'].dictation, { 'cue-1': { value: 'hello', checkedValue: 'hello' } });

  await rejects(library.saveStudyProgress(VIDEO_A, { ...scope, dictationCueId: 'cue-3' }), 'ngoài phạm vi');
  await rejects(library.saveStudyProgress(VIDEO_A, { ...scope, dictationAttempt: { cueId: 'cue-3', skipped: true } }), 'ngoài phạm vi');
  await rejects(library.saveStudyProgress(VIDEO_A, { ...scope, srtVersion: 99, dictationCueId: 'cue-1' }), 'đã thay đổi');
}));

async function putFixtureVideo(dbName, video) {
  const db = await new Promise((resolve, reject) => {
    const connection = indexedDB.open(dbName);
    connection.onsuccess = () => resolve(connection.result);
    connection.onerror = () => reject(connection.error);
  });
  try {
    await new Promise((resolve, reject) => {
      const tx = db.transaction('videos', 'readwrite');
      tx.oncomplete = resolve;
      tx.onabort = () => reject(tx.error);
      tx.objectStore('videos').put(video);
    });
  } finally {
    db.close();
  }
}

test('M1 IndexedDB: verifies both boundary texts, including an episode saved before text snapshots', () => withLibrary(async (library, { dbName }) => {
  await library.upsertVideo(VIDEO_A);
  const srt = parseSrt(SAMPLE);
  await library.saveVideoSrt(VIDEO_A, srt);
  await library.saveEpisode(VIDEO_A, FIRST);
  const before = await library.saveEpisode(VIDEO_A, SECOND);
  const [first, second] = before.episodes;
  equal([first.startText, first.endText], ['First line\nSecond line', 'Another cue']);
  delete second.startText;
  delete second.endText;
  await putFixtureVideo(dbName, before);
  const updated = await library.saveVideoSrt(VIDEO_A, parseSrt(SAMPLE.replace('First line', 'Different start')
    .replace('Final cue', 'Different end')));
  equal([updated.srt.version, updated.srt.cueCount], [2, 5]);
  equal(updated.episodes, before.episodes);
  equal(getEpisodeCues(updated.srt, updated.episodes[0]), []);
  const restored = await library.saveVideoSrt(VIDEO_A, srt);
  equal(restored.srt.version, 3);
  equal(restored.episodes, before.episodes);
  for (const episode of restored.episodes) equal(getEpisodeCues(restored.srt, episode), []);
}));

test('M1 IndexedDB: isolates a damaged video record and keeps healthy videos writable', () => withStudyLibrary(async ({ library, dbName, open }) => {
  const clean = await library.upsertVideo(VIDEO_A);
  const damaged = await library.upsertVideo(VIDEO_B);
  await putFixtureVideo(dbName, { ...damaged, episodes: null });
  equal(await library.listVideos(), [clean]);
  equal(await library.getVideo(VIDEO_B), null);
  await rejects(library.upsertVideo(VIDEO_B), 'bị lỗi');
  const saved = await library.saveVideoSrt(VIDEO_A, parseSrt(SAMPLE));
  equal(saved.srt.version, 1);
  await open(`?v=${VIDEO_B}&source=popup`, async ({ document: doc }) => {
    const alert = doc.querySelector('#library-error');
    await waitFor(doc, () => !alert.hidden);
    equal(alert.textContent.includes('bị lỗi'), true);
    equal([...doc.querySelectorAll('#video-library button')].map((button) => button.dataset.videoId), [VIDEO_A]);
  });
}));

test('M1 IndexedDB: reports quota error and rolls back an SRT replacement', () => withLibrary(async (library) => {
  await library.upsertVideo(VIDEO_A);
  const srt = parseSrt(SAMPLE);
  await library.saveVideoSrt(VIDEO_A, srt);
  const before = await library.saveEpisode(VIDEO_A, FIRST);
  const put = IDBObjectStore.prototype.put;
  IDBObjectStore.prototype.put = () => { throw new DOMException('mock quota', 'QuotaExceededError'); };
  try {
    await rejects(library.saveVideoSrt(VIDEO_A, srt),
      'Bộ nhớ trình duyệt đã đầy, chưa thể lưu dữ liệu mới. Dữ liệu cũ vẫn được giữ nguyên.');
  } finally {
    IDBObjectStore.prototype.put = put;
  }
  equal(await library.getVideo(VIDEO_A), before);
}));

function waitFor(doc, condition) {
  if (condition()) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      observer.disconnect();
      reject(new Error(`Timed out waiting for ${condition} on ${doc.location.href}`));
    }, 2500);
    const observer = new MutationObserver(() => {
      if (!condition()) return;
      observer.disconnect();
      clearTimeout(timeout);
      resolve();
    });
    observer.observe(doc.documentElement, { attributes: true, childList: true, subtree: true, characterData: true });
  });
}

function changeSelect(page, id, value) {
  const select = page.document.getElementById(id);
  select.value = value;
  select.dispatchEvent(new page.Event('change', { bubbles: true }));
}

const MANUAL_SRT = '#srt-paste, #srt-file, #save-pasted-srt, #srt-paste-form';
const YOUTUBE_WATCH = 'https://www.youtube.com/watch?v=';
const SHORT_TRANSCRIPT = [
  { start_ms: 1000, text: 'The first line.' },
  { start_ms: 4200, text: 'The second line.' },
];

function deferred() {
  let resolve;
  const promise = new Promise((done) => { resolve = done; });
  return { promise, resolve };
}

/** Fixtures still pass through the real permission, injection and persistence code. */
export function createTranscriptFixture({ granted = false, grantAllowed = false, existingVideoId = null } = {}) {
  const tabs = new Map(existingVideoId ? [[1, { id: 1, url: YOUTUBE_WATCH + existingVideoId, status: 'complete' }]] : []);
  const fixture = {
    granted, grantAllowed, permissions: [], queries: [], opened: [], closed: [], injections: [],
    meta: (id) => ({ id, title: 'YouTube test title', lengthSeconds: 7, playabilityStatus: 'OK', hasEnglishCaptions: true }),
    read: (id) => ({ id, rows: SHORT_TRANSCRIPT, englishConfirmed: true }),
  };
  fixture.chrome = {
    permissions: {
      contains: async (permissions) => {
        equal(permissions, YOUTUBE_TRANSCRIPT_PERMISSIONS);
        return fixture.granted;
      },
      request: async (permissions) => {
        equal(permissions, YOUTUBE_TRANSCRIPT_PERMISSIONS);
        fixture.permissions.push(permissions);
        fixture.granted = fixture.grantAllowed;
        return fixture.granted;
      },
    },
    tabs: {
      query: async (options) => {
        fixture.queries.push(options);
        return [...tabs.values()];
      },
      create: async (options) => {
        fixture.opened.push(options);
        const tab = { id: fixture.opened.length + 1, url: options.url, status: 'complete' };
        tabs.set(tab.id, tab);
        return tab;
      },
      get: async (id) => tabs.get(id),
      remove: async (id) => {
        tabs.delete(id);
        fixture.closed.push(id);
      },
    },
    scripting: { executeScript: async ({ target, world, args }) => {
      const [id] = args;
      equal(tabs.get(target.tabId)?.url, YOUTUBE_WATCH + id);
      fixture.injections.push([id, world ?? 'ISOLATED']);
      return [{ result: world === 'MAIN' ? await fixture.meta(id) : await fixture.read(id) }];
    } },
  };
  return fixture;
}

/** Exercise the real study module with a fixture DB and a deterministic YouTube bridge. */
function withStudyLibrary(callback, transcriptOptions) {
  return withLibrary(async (library, { dbName }) => {
    const sent = [];
    const outbound = [];
    const transcript = createTranscriptFixture(transcriptOptions);
    let widget;
    window.setupM0Study = (study) => {
      const frameIndexedDB = study.indexedDB;
      Object.defineProperty(study, 'indexedDB', {
        value: { open: (name, version) => frameIndexedDB.open(name === 'elis-viewlog' ? `${dbName}-viewlog` : dbName, version) },
      });
      study.chrome = { ...transcript.chrome, runtime: { sendMessage: async (message) => {
        if (message.type === 'elis:register-study-tab') sent.push([message.videoId, study.location.href, message.pageUrl]);
      } } };
      if (transcriptOptions?.metadataFetch) {
        study.chrome.runtime.id = 'elis-fixture';
        study.fetch = transcriptOptions.metadataFetch;
      }
      const { document } = study;
      const createElement = document.createElement;
      document.createElement = (tag, options) => {
        if (tag !== 'iframe') return createElement.call(document, tag, options);
        const frame = createElement.call(document, 'div');
        widget = { postMessage: (data) => outbound.push(JSON.parse(data)) };
        Object.defineProperty(frame, 'contentWindow', { value: widget });
        return frame;
      };
    };
    const open = (path, action, options = { width: 1100 }) => withFixturePage(`/study-fixture.html${path}`, action, options);
    const playerEvent = (page, payload, source = widget) => {
      const event = new page.Event('message');
      Object.defineProperties(event, {
        origin: { value: 'https://www.youtube.com' }, source: { value: source }, data: { value: JSON.stringify(payload) },
      });
      page.dispatchEvent(event);
    };
    try {
      await callback({ library, dbName, open, sent, outbound, playerEvent, transcript });
    } finally {
      delete window.setupM0Study;
    }
  });
}

test('M1 Study: Elis branding and popup-opening guidance in the empty state', () => withStudyLibrary(async ({ library, open }) => {
  await library.upsertVideo(VIDEO_A);
  await open('', async (page) => {
    const { document: doc } = page;
    equal(doc.title, 'Trang học Elis');
    equal(doc.querySelector('h1').textContent, 'Trang học Elis');
    equal(doc.querySelector('#empty-guide').textContent, 'Mở popup Elis để nạp video');
    equal(doc.querySelector('#empty-guide').hidden, false);
    await waitFor(doc, () => doc.querySelector('#video-library button'));
    equal(doc.querySelector('#library-panel').hidden, false);
    equal(doc.querySelector('#library-toggle').getAttribute('aria-expanded'), 'true');
    equal(doc.querySelector('#cue-card').hidden, true);
  });
}));

test('M1 Study: saves before import, switches saved videos in place and registers the new URL first', () => withStudyLibrary(async ({ library, open, sent }) => {
  await library.upsertVideo(VIDEO_B);
  await open(`?v=${VIDEO_A}&source=popup`, async (page) => {
    const { document: doc } = page;
    const active = () => doc.querySelector('#video-library [aria-current="true"]')?.dataset.videoId;
    await waitFor(doc, () => active() === VIDEO_A);
    const panel = doc.querySelector('#library-panel');
    const toggle = doc.querySelector('#library-toggle');
    equal([panel.hidden, toggle.getAttribute('aria-expanded')], [true, 'false']);
    equal(toggle.textContent, 'Thư viện (2)');
    equal(doc.querySelector('#empty-guide').hidden, true);
    equal(doc.querySelector('#player-status').textContent.includes('Mở popup'), false);
    equal(doc.querySelector('#episode-error').hidden, true);
    equal((await library.getVideo(VIDEO_A)).srt, null);
    const path = page.location.pathname;
    toggle.click();
    equal([panel.hidden, toggle.getAttribute('aria-expanded')], [false, 'true']);
    doc.querySelector(`[data-video-id="${VIDEO_B}"]`).click();
    equal([panel.hidden, toggle.getAttribute('aria-expanded')], [true, 'false']);
    equal(page.document === doc, true);
    equal(page.location.pathname, path);
    equal(new URL(page.location.href).searchParams.get('source'), 'library');
    equal(sent[0][0], VIDEO_A);
    equal(new URL(sent[0][1]).searchParams.get('v'), VIDEO_A);
    equal(sent[0][2], sent[0][1]);
    equal(sent.at(-1)[0], VIDEO_B);
    equal(new URL(sent.at(-1)[1]).searchParams.get('v'), VIDEO_B);
    equal(sent.at(-1)[2], sent.at(-1)[1]);
    // Reopen before the first database load finishes to exercise the generation guard.
    toggle.click();
    doc.querySelector(`[data-video-id="${VIDEO_A}"]`).click();
    await waitFor(doc, () => active() === VIDEO_A && !doc.querySelector('#video-title-form').hidden);
    equal(active(), VIDEO_A);
    equal(doc.querySelector('#video-title').value, VIDEO_A);
    equal((await library.listVideos()).length, 2);
  });
  await open('', async ({ document: doc }) => {
    await waitFor(doc, () => doc.querySelectorAll('#video-library button').length === 2);
  });
}));

test('M1 Study: auto-imports a short YouTube transcript, opens translation and reuses the saved subtitles', () => withStudyLibrary(async ({ library, open, transcript }) => {
  const reading = deferred();
  transcript.read = () => reading.promise;
  const query = `?v=${VIDEO_A}&source=popup`;
  await open(query, async ({ document: doc }) => {
    const status = doc.querySelector('#srt-status');
    const copy = doc.querySelector('#copy-translation-prompt');
    await waitFor(doc, () => status.textContent === 'Đang lấy phụ đề tiếng Anh từ YouTube…');
    equal(doc.querySelector(MANUAL_SRT), null);
    equal(doc.querySelector('#step-srt').open, true);
    equal(copy.disabled, true);
    reading.resolve({ id: VIDEO_A, rows: SHORT_TRANSCRIPT, englishConfirmed: true });
    await waitFor(doc, () => !copy.disabled);
    equal(status.textContent, `${YOUTUBE_TRANSCRIPT_LABEL} · v1 · 2 câu · 00:00:07.000`);
    equal(doc.querySelector('#step-srt-summary').textContent, status.textContent);
    equal(doc.querySelector('#step-episode-summary').textContent, 'Toàn bộ video · 2 câu');
    equal([...doc.querySelectorAll('.step-card[open]')].map(({ id }) => id), ['step-translate']);
    equal(doc.querySelector('#srt-error').hidden, true);
    equal(doc.querySelector(MANUAL_SRT), null);
    const saved = await library.getVideo(VIDEO_A);
    const active = saved.episodes.find(({ id }) => id === saved.activeEpisodeId);
    equal([saved.title, doc.querySelector('#video-title').value], ['YouTube test title', 'YouTube test title']);
    equal([saved.srt.fileName, saved.srt.version, saved.srt.cues.map(({ id, startMs, endMs, text }) => [id, startMs, endMs, text])],
      [YOUTUBE_TRANSCRIPT_LABEL, 1, [['cue-1', 1000, 4200, SHORT_TRANSCRIPT[0].text], ['cue-2', 4200, 7000, SHORT_TRANSCRIPT[1].text]]]);
    equal([active?.title, active?.startCueId, active?.endCueId, active?.srtVersion], ['Toàn bộ video', 'cue-1', 'cue-2', 1]);
  });
  equal(transcript.queries, [{ url: 'https://www.youtube.com/*' }]);
  equal(transcript.injections, [[VIDEO_A, 'MAIN'], [VIDEO_A, 'ISOLATED']]);
  equal([transcript.opened, transcript.closed], [[], []]);
  await open(query, async ({ document: doc }) => {
    await waitFor(doc, () => !doc.querySelector('#copy-translation-prompt').disabled);
    equal(doc.querySelector('#srt-status').textContent.includes(YOUTUBE_TRANSCRIPT_LABEL), true);
    equal(doc.querySelector('#step-translate').open, true);
    equal((await library.getVideo(VIDEO_A)).episodes.length, 1);
  });
  equal(transcript.injections.length, 2);
}, { granted: true, existingVideoId: VIDEO_A }));

test('M1 context title: automatic subtitle import sets only the placeholder title', () => withLibrary(async (library) => {
  await library.upsertVideo(VIDEO_A);
  await library.upsertVideo(VIDEO_B, { title: 'Tên tôi đặt' });
  const parsed = parseSrt(SAMPLE);
  const options = { title: ' YouTube test title ', fileName: YOUTUBE_TRANSCRIPT_LABEL, onlyIfMissing: true };
  equal((await library.saveVideoSrt(VIDEO_A, parsed, options)).title, 'YouTube test title');
  equal((await library.saveVideoSrt(VIDEO_B, parsed, options)).title, 'Tên tôi đặt');
  equal((await library.getVideo(VIDEO_A)).title, 'YouTube test title');
  await library.renameVideo(VIDEO_A, 'Tên mới');
  equal((await library.saveVideoSrt(VIDEO_A, parsed, options)).title, 'Tên mới');
}));

test('M1 Study: long YouTube transcript creates default full-video episode and closes its temporary tab', () => withStudyLibrary(async ({ library, open, transcript }) => {
  await library.upsertVideo(VIDEO_A, { title: 'Tên video bạn đặt' });
  transcript.read = (id) => ({ id, englishConfirmed: true, rows: [0, 1000, 2000].map((start_ms, index) => ({
    start_ms, text: `Line ${index + 1}. ` + 'A long caption sentence. '.repeat(260),
  })) });
  await open(`?v=${VIDEO_A}&source=popup`, async ({ document: doc }) => {
    await waitFor(doc, () => !doc.querySelector('#copy-translation-prompt').disabled);
    const saved = await library.getVideo(VIDEO_A);
    const active = saved.episodes.find(({ id }) => id === saved.activeEpisodeId);
    equal([saved.srt.cueCount, saved.episodes.length, active?.title, active?.startCueId, active?.endCueId],
      [3, 1, 'Toàn bộ video', 'cue-1', 'cue-3']);
    equal(saved.studyProgress?.mode, 'understand');
    equal([saved.title, doc.querySelector('#video-title').value], ['Tên video bạn đặt', 'Tên video bạn đặt']);
    equal(doc.querySelector('#mode-understand').getAttribute('aria-pressed'), 'true');
    equal(doc.querySelector('#step-srt').open, false);
    equal(doc.querySelector('#step-episode').open, false);
    equal(doc.querySelector('#step-translate').open, true);
    equal(doc.querySelector(MANUAL_SRT), null);
  });
  equal(transcript.opened, [{ url: YOUTUBE_WATCH + VIDEO_A, active: false }]);
  equal(transcript.closed, [2]);
}, { granted: true, existingVideoId: VIDEO_B }));

test('M1 Study: requests permission on click, preserves saved data on denial and imports after grant', () => withStudyLibrary(async ({ library, open, playerEvent, transcript }) => {
  await library.upsertVideo(VIDEO_B);
  await library.saveVideoSrt(VIDEO_B, parseSrt(SAMPLE));
  const old = await library.saveEpisode(VIDEO_B, FIRST);
  await open(`?v=${VIDEO_A}&source=popup`, async (page) => {
    const { document: doc } = page;
    const grant = doc.querySelector('#grant-youtube-subtitles');
    const error = doc.querySelector('#srt-error');
    await waitFor(doc, () => !grant.hidden && !grant.disabled && doc.querySelector('#player-embed').firstElementChild);
    equal(grant.textContent, 'Lấy phụ đề');
    equal(/quyền/i.test(doc.querySelector('#srt-status').textContent), true);
    equal([error.hidden, transcript.permissions.length, transcript.injections.length], [true, 0, 0]);
    equal(doc.querySelector(MANUAL_SRT), null);
    grant.click();
    await waitFor(doc, () => !error.hidden && !grant.disabled);
    equal(/quyền/i.test(error.textContent), true);
    equal([transcript.permissions.length, transcript.injections.length], [1, 0]);
    playerEvent(page, { event: 'onReady' });
    equal(doc.querySelector('#player-error-box').hidden, true);
    equal(doc.querySelector('#hide-captions').disabled, false);
    equal((await library.getVideo(VIDEO_A)).srt, null);
    equal(await library.getVideo(VIDEO_B), old);
    equal(doc.querySelector(MANUAL_SRT), null);
    transcript.grantAllowed = true;
    grant.click();
    await waitFor(doc, () => !doc.querySelector('#copy-translation-prompt').disabled);
    equal([grant.hidden, error.hidden, transcript.permissions.length], [true, true, 2]);
    equal((await library.getVideo(VIDEO_A)).srt.fileName, YOUTUBE_TRANSCRIPT_LABEL);
    equal(await library.getVideo(VIDEO_B), old);
    equal(doc.querySelector(MANUAL_SRT), null);
  });
}));

test('M1 Study: retries missing English captions, an empty transcript and a load failure without touching saved data', () => withStudyLibrary(async ({ library, open, playerEvent, transcript }) => {
  const englishMetadata = transcript.meta;
  const readEnglish = transcript.read;
  transcript.meta = (id) => ({ ...englishMetadata(id), hasEnglishCaptions: false });
  await library.upsertVideo(VIDEO_B);
  await library.saveVideoSrt(VIDEO_B, parseSrt(SAMPLE));
  const old = await library.saveEpisode(VIDEO_B, FIRST);
  await open(`?v=${VIDEO_A}&source=popup`, async (page) => {
    const { document: doc } = page;
    const retry = doc.querySelector('#fetch-youtube-subtitles');
    const error = doc.querySelector('#srt-error');
    const failed = () => !error.hidden && !retry.hidden && !retry.disabled;
    const checkFailed = async () => {
      await waitFor(doc, failed);
      equal(retry.textContent, 'Thử lại');
      equal(error.getAttribute('role'), 'alert');
      equal(doc.querySelector(MANUAL_SRT), null);
      equal(doc.querySelector('#copy-translation-prompt').disabled, true);
      equal((await library.getVideo(VIDEO_A)).srt, null);
      equal(await library.getVideo(VIDEO_B), old);
    };
    await checkFailed();
    equal(/tiếng Anh/i.test(error.textContent), true);
    await waitFor(doc, () => doc.querySelector('#player-embed').firstElementChild);
    playerEvent(page, { event: 'onReady' });
    equal(doc.querySelector('#hide-captions').disabled, false);

    transcript.meta = englishMetadata;
    transcript.read = (id) => ({ id, rows: [] });
    retry.click();
    await checkFailed();
    equal(/bản chép lời/i.test(error.textContent), true);

    transcript.meta = () => { throw new Error('mock load failure'); };
    retry.click();
    await checkFailed();

    transcript.meta = englishMetadata;
    transcript.read = readEnglish;
    retry.click();
    await waitFor(doc, () => !doc.querySelector('#copy-translation-prompt').disabled);
    equal([retry.hidden, error.hidden], [true, true]);
    equal((await library.getVideo(VIDEO_A)).srt.fileName, YOUTUBE_TRANSCRIPT_LABEL);
    equal(await library.getVideo(VIDEO_B), old);
  });
  equal(transcript.injections.map(([, world]) => world), ['MAIN', 'MAIN', 'ISOLATED', 'MAIN', 'MAIN', 'ISOLATED']);
  equal(transcript.closed, [2, 3, 4, 5]);
}, { granted: true }));

test('M1 Study: refuses metadata or transcript rows from a different YouTube video', () => withStudyLibrary(async ({ library, open, transcript }) => {
  const correct = transcript.meta;
  transcript.meta = (id) => ({ ...correct(id), id: VIDEO_B });
  await open(`?v=${VIDEO_A}&source=popup`, async ({ document: doc }) => {
    const error = doc.querySelector('#srt-error');
    const retry = doc.querySelector('#fetch-youtube-subtitles');
    const failed = () => !error.hidden && !retry.hidden && !retry.disabled;
    await waitFor(doc, failed);
    equal(transcript.injections, [[VIDEO_A, 'MAIN']]);
    equal((await library.getVideo(VIDEO_A)).srt, null);
    transcript.meta = correct;
    transcript.read = () => ({ id: VIDEO_B, rows: SHORT_TRANSCRIPT });
    retry.click();
    await waitFor(doc, failed);
    equal(transcript.injections, [[VIDEO_A, 'MAIN'], [VIDEO_A, 'MAIN'], [VIDEO_A, 'ISOLATED']]);
    equal((await library.getVideo(VIDEO_A)).srt, null);
    equal(doc.querySelector(MANUAL_SRT), null);
  });
}, { granted: true, existingVideoId: VIDEO_A }));

test('M1 Study: discards a late transcript after switching the study video', () => withStudyLibrary(async ({ library, open, transcript }) => {
  const reading = deferred();
  const started = deferred();
  transcript.read = () => {
    started.resolve();
    return reading.promise;
  };
  await library.upsertVideo(VIDEO_B);
  await library.saveVideoSrt(VIDEO_B, parseSrt(SAMPLE), { fileName: 'saved.srt' });
  await library.saveEpisode(VIDEO_B, FIRST);
  await open(`?v=${VIDEO_A}&source=popup`, async ({ document: doc }) => {
    const status = doc.querySelector('#srt-status');
    await Promise.race([started.promise, nextTask(2500).then(() => { throw new Error('Transcript read never started'); })]);
    doc.querySelector('#library-toggle').click();
    doc.querySelector(`[data-video-id="${VIDEO_B}"]`).click();
    await waitFor(doc, () => status.textContent.includes('saved.srt'));
    const before = await library.getVideo(VIDEO_B);
    const closed = deferred();
    const remove = transcript.chrome.tabs.remove;
    transcript.chrome.tabs.remove = async (id) => {
      await remove(id);
      closed.resolve();
    };
    reading.resolve({ id: VIDEO_A, rows: SHORT_TRANSCRIPT, englishConfirmed: true });
    await Promise.race([closed.promise, nextTask(2500).then(() => { throw new Error('Temporary tab was not closed'); })]);
    await nextTask();
    equal((await library.getVideo(VIDEO_A)).srt, null);
    equal(await library.getVideo(VIDEO_B), before);
    equal(status.textContent, 'saved.srt · v1 · 5 câu · 01:12:03.000');
    equal(doc.querySelector(MANUAL_SRT), null);
  });
  equal(transcript.closed, [2]);
}, { granted: true }));

test('M1 Study: does not overwrite subtitles and an episode saved in another tab during import', () => withStudyLibrary(async ({ library, open, transcript }) => {
  const reading = deferred();
  transcript.read = () => reading.promise;
  await open(`?v=${VIDEO_A}&source=popup`, async ({ document: doc }) => {
    const status = doc.querySelector('#srt-status');
    await waitFor(doc, () => status.textContent === 'Đang lấy phụ đề tiếng Anh từ YouTube…');
    await library.saveVideoSrt(VIDEO_A, parseSrt(SAMPLE), { fileName: 'other-tab.srt' });
    const saved = await library.saveEpisode(VIDEO_A, FIRST);
    reading.resolve({ id: VIDEO_A, rows: SHORT_TRANSCRIPT, englishConfirmed: true });
    await waitFor(doc, () => !doc.querySelector('#copy-translation-prompt').disabled);
    equal(status.textContent, 'other-tab.srt · v1 · 5 câu · 01:12:03.000');
    equal(doc.querySelector('#step-episode-summary').textContent, 'Tập 1 · 2 câu');
    equal(await library.getVideo(VIDEO_A), saved);
  });
}, { granted: true }));

test('M1 Study: opens saved subtitles without exposing manual inputs or querying YouTube', () => withStudyLibrary(async ({ library, open, transcript }) => {
  await library.upsertVideo(VIDEO_A);
  await library.saveVideoSrt(VIDEO_A, parseSrt(SAMPLE));
  await library.saveEpisode(VIDEO_A, FIRST);
  await open(`?v=${VIDEO_A}&source=popup`, async ({ document: doc }) => {
    await waitFor(doc, () => !doc.querySelector('#copy-translation-prompt').disabled);
    doc.querySelector('#step-srt').open = true;
    equal(doc.querySelector(MANUAL_SRT), null);
    equal(doc.querySelector('#grant-youtube-subtitles').hidden, true);
    equal(doc.querySelector('#fetch-youtube-subtitles').hidden, true);
  });
  equal(transcript.queries, []);
}, { granted: true }));

function deliverPlayerTitle(playerEvent, page, videoId, title, source) {
  playerEvent(page, { event: 'infoDelivery', info: { videoData: { video_id: videoId, title } } }, source);
}

test('M1 Study metadata: includes the embedded title in v1.2.1 and preserves saved learning data', () =>
  withStudyLibrary(async ({ library, open, playerEvent, transcript }) => {
    await library.upsertVideo(VIDEO_A);
    await library.saveVideoSrt(VIDEO_A, parseSrt(SAMPLE));
    const { activeEpisodeId: episodeId } = await library.saveEpisode(VIDEO_A, FIRST);
    const savedExport = await library.createTranslationExport(VIDEO_A, { episodeId, schemaVersion: 2, promptVersion: '1.2.1' });
    const { exportId } = savedExport.translationExports.at(-1);
    const before = await library.saveEpisodeTranslations(VIDEO_A, {
      episodeId,
      rawText: JSON.stringify({
        exportId, episodeId, part: 1,
        characters: { Lan: { role: 'Bạn cùng lớp', pronouns: 'tớ', color: '#446688' } },
        lines: [{ id: 'cue-1', vi: 'Lan: Chào.' }, { id: 'cue-2', vi: 'Lan: Hẹn gặp lại.' }],
      }),
    });
    const title = 'The Downer | FULL EPISODE | The Amazing World of Gumball | Cartoon Network UK';
    await open(`?v=${VIDEO_A}&source=popup`, async (page) => {
      const doc = page.document;
      const input = doc.querySelector('#video-title');
      const copy = doc.querySelector('#copy-translation-prompt');
      await waitFor(doc, () => !copy.disabled && doc.querySelector('#player-embed').firstElementChild);
      deliverPlayerTitle(playerEvent, page, VIDEO_A, `  ${title}  `);
      await waitFor(doc, () => input.value === title);
      const after = await library.getVideo(VIDEO_A);
      equal(after.title, title);
      equal([after.srt, after.episodes, after.translations, after.translationExports],
        [before.srt, before.episodes, before.translations, before.translationExports]);
      copy.click();
      const preview = doc.querySelector('#translation-prompt-preview');
      await waitFor(doc, () => !doc.querySelector('#translation-prompt-box').hidden);
      equal(preview.value.includes(`- Tên video: ${JSON.stringify(title)}`), true);
      equal([preview.value.length <= 24000, (await library.getVideo(VIDEO_A)).translationExports.at(-1).parts.length], [true, 1]);
    });
    equal([transcript.permissions, transcript.queries, transcript.opened, transcript.injections], [[], [], [], []]);
  }));

test('M1 Study metadata: protects a name saved from another tab and ignores late or invalid titles', () =>
  withStudyLibrary(async ({ library, dbName, open, playerEvent, transcript }) => {
    await library.upsertVideo(VIDEO_B, { title: 'Tên đặt sẵn' });
    await open(`?v=${VIDEO_A}&source=popup`, async (page) => {
      const doc = page.document;
      const input = doc.querySelector('#video-title');
      const frame = () => doc.querySelector('#player-embed').firstElementChild;
      const selectVideo = (id) => {
        if (doc.querySelector('#library-panel').hidden) doc.querySelector('#library-toggle').click();
        doc.querySelector(`#video-library [data-video-id="${id}"]`).click();
      };
      await waitFor(doc, () => frame() && !input.closest('form').hidden);
      const oldFrame = frame().contentWindow;
      equal(input.value, VIDEO_A);
      const otherTab = createLibrary({ dbName });
      await otherTab.renameVideo(VIDEO_A, 'Tên từ tab khác');
      deliverPlayerTitle(playerEvent, page, VIDEO_A, 'Tên do YouTube gửi');
      await otherTab.getVideo(VIDEO_A);
      equal((await otherTab.getVideo(VIDEO_A)).title, 'Tên từ tab khác');
      selectVideo(VIDEO_B);
      await waitFor(doc, () => frame() && frame().contentWindow !== oldFrame && input.value === 'Tên đặt sẵn');
      deliverPlayerTitle(playerEvent, page, VIDEO_B, 'Không được ghi đè');
      equal((await otherTab.getVideo(VIDEO_B)).title, 'Tên đặt sẵn');

      await otherTab.renameVideo(VIDEO_A, VIDEO_A);
      const previousFrame = frame().contentWindow;
      selectVideo(VIDEO_A);
      await waitFor(doc, () => frame() && frame().contentWindow !== previousFrame && input.value === VIDEO_A);
      deliverPlayerTitle(playerEvent, page, VIDEO_A, 'Phản hồi từ iframe cũ', oldFrame);
      deliverPlayerTitle(playerEvent, page, VIDEO_B, 'Sai video');
      for (const title of ['', '  ', ` ${VIDEO_A} `, '  YouTube ']) deliverPlayerTitle(playerEvent, page, VIDEO_A, title);
      equal((await otherTab.getVideo(VIDEO_A)).title, VIDEO_A);
      deliverPlayerTitle(playerEvent, page, VIDEO_A, 'Tiêu đề video mới');
      await waitFor(doc, () => input.value === 'Tiêu đề video mới');
      const saved = await otherTab.getVideo(VIDEO_A);
      equal([saved.title, saved.srt], ['Tiêu đề video mới', null]);
    });
    equal([transcript.permissions, transcript.queries, transcript.opened, transcript.injections], [[], [], [], []]);
  }));

test('M1 Study metadata: allows translation when the embedded player cannot provide a title', () =>
  withStudyLibrary(async ({ library, open, playerEvent }) => {
    await library.upsertVideo(VIDEO_A);
    await library.saveVideoSrt(VIDEO_A, parseSrt(SAMPLE));
    await library.saveEpisode(VIDEO_A, FIRST);
    await open(`?v=${VIDEO_A}&source=popup`, async (page) => {
      const doc = page.document;
      const copy = doc.querySelector('#copy-translation-prompt');
      await waitFor(doc, () => !copy.disabled && doc.querySelector('#player-embed').firstElementChild);
      playerEvent(page, { event: 'onError', info: 153 });
      copy.click();
      await waitFor(doc, () => !doc.querySelector('#translation-prompt-box').hidden);
      equal(doc.querySelector('#translation-prompt-preview').value.includes('- Tên video:'), false);
      equal((await library.getVideo(VIDEO_A)).title, VIDEO_A);
    });
  }));

test('M1 Study metadata: verifies the oEmbed video and discards a late response after switching', () => {
  const requests = [];
  return withStudyLibrary(async ({ library, open }) => {
    await library.upsertVideo(VIDEO_A);
    await library.upsertVideo(VIDEO_B);
    for (const id of [VIDEO_A, VIDEO_B]) await library.saveVideoSrt(id, parseSrt(SAMPLE));
    await open(`?v=${VIDEO_A}&source=popup`, async ({ document: doc }) => {
      const input = doc.querySelector('#video-title');
      await waitFor(doc, () => input.value === VIDEO_A);
      for (let attempt = 0; !requests.length && attempt < 100; attempt++) await nextTask(20);
      equal(requests[0]?.id, VIDEO_A);
      if (doc.querySelector('#library-panel').hidden) doc.querySelector('#library-toggle').click();
      doc.querySelector(`#video-library [data-video-id="${VIDEO_B}"]`).click();
      await waitFor(doc, () => input.value === VIDEO_B);
      requests[0].respond(VIDEO_A, 'Phản hồi đến muộn');
      for (let attempt = 0; requests.length < 2 && attempt < 100; attempt++) await nextTask(20);
      equal(requests[1]?.id, VIDEO_B);
      requests[1].respond(VIDEO_A, 'Phản hồi sai ID');
      await nextTask(30);
      equal([(await library.getVideo(VIDEO_A)).title, (await library.getVideo(VIDEO_B)).title], [VIDEO_A, VIDEO_B]);
      await open(`?v=${VIDEO_B}&source=popup`, async ({ document: nextDoc }) => {
        for (let attempt = 0; requests.length < 3 && attempt < 100; attempt++) await nextTask(20);
        equal(requests[2]?.id, VIDEO_B);
        requests[2].respond(VIDEO_B, 'Tiêu đề từ YouTube');
        await waitFor(nextDoc, () => nextDoc.querySelector('#video-title').value === 'Tiêu đề từ YouTube');
        equal((await library.getVideo(VIDEO_B)).title, 'Tiêu đề từ YouTube');
      });
    });
  }, { metadataFetch: (url) => new Promise((resolve) => {
    equal(url.origin + url.pathname, 'https://www.youtube.com/oembed');
    const id = new URL(url.searchParams.get('url')).searchParams.get('v');
    requests.push({ id, respond: (embedId, title) => resolve({ ok: true, json: async () => ({
      title, html: `<iframe src="https://www.youtube.com/embed/${embedId}?feature=oembed"></iframe>`,
    }) }) });
  }) });
});

test('M1 Study: clicking the active library video retries a failed player and leaves a healthy player alone', () => withStudyLibrary(async ({ open, playerEvent }) => {
  await open(`?v=${VIDEO_A}&source=popup`, async (page) => {
    const { document: doc } = page;
    const errorBox = doc.querySelector('#player-error-box');
    const playerFrame = () => doc.querySelector('#player-embed').firstElementChild;
    const clickActive = () => {
      doc.querySelector('#library-toggle').click();
      doc.querySelector('#video-library [aria-current="true"]').click();
    };
    await waitFor(doc, () => playerFrame() && !doc.querySelector('#grant-youtube-subtitles').hidden);
    const initialFrame = playerFrame();
    playerEvent(page, { event: 'onReady' });
    equal(errorBox.hidden, true);
    clickActive();
    equal(playerFrame() === initialFrame, true);
    equal(new URL(page.location.href).searchParams.get('source'), 'popup');

    playerEvent(page, { event: 'onError', info: 153 });
    equal(errorBox.hidden, false);
    clickActive();
    equal(errorBox.hidden, true);
    await waitFor(doc, () => playerFrame() && playerFrame() !== initialFrame
      && !doc.querySelector('#grant-youtube-subtitles').hidden);
    equal(new URL(page.location.href).searchParams.get('source'), 'library');
  });
}));

test('M1 Study: previews and restores disjoint episodes from saved subtitles and replays a cue', () => withStudyLibrary(async ({ library, open, outbound, playerEvent }) => {
  const query = `?v=${VIDEO_A}&source=popup`;
  const cueIds = (doc) => [...doc.querySelectorAll('#cue-list li')].map((item) => item.dataset.cueId);
  await library.upsertVideo(VIDEO_A);
  await library.saveVideoSrt(VIDEO_A, parseSrt(SAMPLE), { fileName: 'english.srt' });
  await open(query, async (page) => {
    const { document: doc } = page;
    const status = doc.querySelector('#srt-status');
    const buttons = () => [...doc.querySelectorAll('#episode-list button strong')].map(({ textContent }) => textContent);
    await waitFor(doc, () => !doc.querySelector('#episode-fields').disabled && buttons().includes('Toàn bộ video'));
    equal(status.textContent, 'english.srt · v1 · 5 câu · 01:12:03.000');
    doc.querySelector('#mode-prepare').click();
    doc.querySelector('#step-episode').open = true;
    doc.querySelector('#episode-title').value = 'Tập 1';
    changeSelect(page, 'episode-end', 'cue-2');
    const preview = doc.querySelector('#episode-preview');
    equal(preview.querySelector('p').textContent, '2 câu · 01:05:12.340 → 01:05:15.000');
    equal([...preview.querySelectorAll('h3')].map(({ textContent }) => textContent), ['Đầu tập', 'Cuối tập']);
    equal(preview.querySelector('.cue-text').textContent, 'First line\nSecond line');
    doc.querySelector('#save-episode').click();
    await waitFor(doc, () => buttons().includes('Tập 1'));
    equal(cueIds(doc), ['cue-1', 'cue-2']);

    doc.querySelector('#step-episode').open = true;
    doc.querySelector('#new-episode').click();
    changeSelect(page, 'episode-end', 'cue-2');
    changeSelect(page, 'episode-start', 'cue-4');
    equal(doc.querySelector('#episode-error').textContent.includes('Câu đầu'), true);
    equal(doc.querySelector('#save-episode').disabled, true);
    equal(cueIds(doc), ['cue-1', 'cue-2']);
    changeSelect(page, 'episode-end', 'cue-5');
    doc.querySelector('#save-episode').click();
    await waitFor(doc, () => buttons().includes('Tập 2'));
    equal(cueIds(doc), ['cue-4', 'cue-5']);
    equal(doc.querySelector('#episode-list [aria-current="true"] strong').textContent, 'Tập 2');

    equal(doc.querySelector(MANUAL_SRT), null);
  });
  await open(query, async (page) => {
    const { document: doc } = page;
    await waitFor(doc, () => cueIds(doc).length > 0);
    equal(cueIds(doc), ['cue-4', 'cue-5']);
    const replay = doc.querySelector('#cue-list button');
    equal(replay.disabled, true);
    playerEvent(page, { event: 'onReady' });
    equal(replay.disabled, false);
    equal(replay.getAttribute('aria-label'), 'Nghe lại câu 4 lúc 01:12:00.125');
    const from = outbound.length;
    replay.click();
    playerEvent(page, { event: 'infoDelivery', info: { currentTime: 4325, playerState: 1 } });
    equal(outbound.slice(from).map(({ func, args }) => [func, args]), [['seekTo', [4320.125, true]], ['playVideo', []]]);
    equal(doc.querySelector('#transport-state').textContent, 'Đang phát');
    doc.querySelector('#step-episode').open = true;
    doc.querySelector('#episode-list button').click();
    await waitFor(doc, () => cueIds(doc)[0] === 'cue-1');
    equal(cueIds(doc), ['cue-1', 'cue-2']);
    const text = doc.querySelector('#cue-list .cue-text');
    equal(text.textContent, 'First line\nSecond line');
    equal(page.getComputedStyle(text).whiteSpace, 'pre-line');
    equal(doc.documentElement.scrollWidth, doc.documentElement.clientWidth);
  }, { width: 360, scheme: 'dark' });
}));

test('M1 Study: responsive layout fits the player, study tools and library', () => withStudyLibrary(async ({ library, open }) => {
  await library.upsertVideo(VIDEO_A);
  for (const width of [320, 959, 960, 1100, 1366]) {
    await open(`?v=${VIDEO_A}`, async (page) => {
      const { document: doc } = page;
      const grant = doc.querySelector('#grant-youtube-subtitles');
      await waitFor(doc, () => !grant.hidden);
      const player = doc.querySelector('.video-card').getBoundingClientRect();
      const step = doc.querySelector('#step-srt').getBoundingClientRect();
      equal(step.left > player.right, width >= 960);
      if (width < 960) equal(step.top > player.bottom, true);
      if (width === 1366) {
        const status = doc.querySelector('#srt-status').getBoundingClientRect();
        const grantButton = grant.getBoundingClientRect();
        equal(status.height > 0 && grantButton.height > 0 && grantButton.bottom <= page.innerHeight, true);
      }

      doc.querySelector('#library-toggle').click();
      const library = doc.querySelector('#library-panel').getBoundingClientRect();
      const shiftedPlayer = doc.querySelector('.video-card').getBoundingClientRect();
      equal(library.height > 0 && library.bottom < shiftedPlayer.top, true);
      equal(doc.documentElement.scrollWidth, doc.documentElement.clientWidth);
    }, { width });
  }
}));

test('M1 Study: a stale episode shows the previous time range and stays out of the cue list', () => withStudyLibrary(async ({ library, open }) => {
  await library.upsertVideo(VIDEO_A);
  await library.saveVideoSrt(VIDEO_A, parseSrt(SAMPLE));
  const before = await library.saveEpisode(VIDEO_A, SECOND);
  const shorter = SAMPLE.split('\n\n').slice(0, 3).join('\n\n');
  await library.saveVideoSrt(VIDEO_A, parseSrt(shorter));
  await open(`?v=${VIDEO_A}&source=popup`, async ({ document: doc }) => {
    const warning = doc.querySelector('#episode-stale');
    await waitFor(doc, () => !warning.hidden);
    const { startMs, endMs, title } = before.episodes[0];
    equal(warning.textContent.includes(`${formatTime(startMs)} → ${formatTime(endMs)}`), true);
    equal(doc.querySelectorAll('#cue-list li').length, 0);
    equal(doc.querySelector('#cue-card').hidden, true);
    equal(doc.querySelector('#step-episode').open, true);
    equal(doc.querySelector('#step-translate').open, false);
    equal(doc.querySelector('#step-episode-summary').textContent, `${title} · Cần chọn lại phạm vi`);
  });
}));

test('M1 Study: persists an edited video title after a video switch', () => withStudyLibrary(async ({ library, open }) => {
  await library.upsertVideo(VIDEO_B);
  await open(`?v=${VIDEO_A}&source=popup`, async (page) => {
    const { document: doc } = page;
    const title = doc.querySelector('#video-title');
    await waitFor(doc, () => !doc.querySelector('#video-title-form').hidden);
    doc.querySelector('#library-toggle').click();
    title.value = 'My video';
    doc.querySelector('#video-title-form').requestSubmit();
    await waitFor(doc, () => doc.querySelector('#video-library [aria-current="true"] strong').textContent === 'My video');

    doc.querySelector(`[data-video-id="${VIDEO_B}"]`).click();
    await waitFor(doc, () => !doc.querySelector('#video-title-form').hidden && title.value === VIDEO_B);
    equal(doc.querySelector('#video-title').value, VIDEO_B);
    equal((await library.getVideo(VIDEO_B)).srt, null);
    equal((await library.getVideo(VIDEO_A)).srt, null);
  });
  await open(`?v=${VIDEO_A}&source=popup`, async ({ document: doc }) => {
    await waitFor(doc, () => !doc.querySelector('#video-title-form').hidden);
    equal(doc.querySelector('#video-title').value, 'My video');
  });
}));
