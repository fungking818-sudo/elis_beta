import { createLibrary } from '../src/storage/library.js';
import { parseSrt } from '../src/subtitles/srt.js';
import { YOUTUBE_TRANSCRIPT_LABEL } from '../src/subtitles/youtube.js';
import { inspectTranslationImport, MAX_TRANSLATION_JSON_BYTES, parseTranslationJsonText } from '../src/translation/import.js';
import { DEFAULT_PROMPT_CHAR_LIMIT, splitCuesIntoParts } from '../src/translation/prompt.js';
import { formatTime } from '../src/video/time.js';
import { withFixturePage } from './m0_cases.js';
import { createTranscriptFixture } from './m1_cases.js';

const VIDEO = 'dQw4w9WgXcQ';
const OTHER_VIDEO = 'M7lc1UVf-VE';
const A = { title: 'Tập A', startCueId: 'cue-1', endCueId: 'cue-2' };
const B = { title: 'Tập B', startCueId: 'cue-3', endCueId: 'cue-5' };
const ENGLISH = ['Only episode A opens here.', 'Only episode A ends here.',
  'Only episode B opens here.', 'Episode B continues.\nThis is the second line.', 'Episode B ends here.'];
const LONG_EPISODE = ['Episode A opens.', 'Episode A ends.', 'Episode B opens.', 'Episode B continues.',
  'The original middle line.', 'The next scene starts.', 'Episode B ends.'];
const EXTENDED_B = { ...B, endCueId: 'cue-7' };
const NOTES = 'Lan gọi Minh là anh và xưng em.';
const SRT = makeSrt(ENGLISH);

function makeSrt(texts) {
  return texts.map((text, index) => {
    const startMs = (index + 1) * 2000 + 125;
    return [String(index + 1), [startMs, startMs + 1500].map((ms) => formatTime(ms).replace('.', ',')).join(' --> '),
      text].join('\n');
  }).join('\n\n');
}

function expect(condition, message) {
  if (!condition) throw new Error(message);
}

function equal(actual, expected) {
  const received = JSON.stringify(actual);
  const wanted = JSON.stringify(expected);
  expect(received === wanted, `Expected ${wanted?.slice(0, 320)}, got ${received?.slice(0, 320)}`);
}

async function rejects(action, message) {
  try {
    await action();
  } catch (error) {
    expect(message.test(error.message), error.message);
    return;
  }
  throw new Error(`Expected rejection matching ${message}`);
}

function waitFor(doc, condition) {
  if (condition()) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const observer = new MutationObserver(() => {
      if (!condition()) return;
      observer.disconnect();
      clearTimeout(timeout);
      resolve();
    });
    const timeout = setTimeout(() => {
      observer.disconnect();
      reject(new Error(`Timed out waiting for ${condition} on ${doc.location.href}`));
    }, 2500);
    observer.observe(doc.documentElement, { attributes: true, childList: true, subtree: true, characterData: true });
  });
}

async function withLibrary(callback) {
  const dbName = `elis-m1-dot2-${crypto.randomUUID()}`;
  try {
    await callback(createLibrary({ indexedDB, dbName }), dbName);
  } finally {
    await new Promise((resolve, reject) => {
      const deletion = indexedDB.deleteDatabase(dbName);
      deletion.onsuccess = resolve;
      deletion.onerror = () => reject(deletion.error);
      deletion.onblocked = () => reject(new Error(`Database still open: ${dbName}`));
    });
  }
}

function withStudy(callback, transcriptOptions) {
  return withLibrary(async (library, dbName) => {
    const clipboard = { writes: [], blocked: false };
    const transcript = createTranscriptFixture(transcriptOptions);
    window.setupM0Study = (study) => {
      const openStudyDb = study.indexedDB.open.bind(study.indexedDB);
      Object.defineProperty(study, 'indexedDB', {
        value: { open: (_name, version) => openStudyDb(dbName, version) },
      });
      Object.defineProperty(study.navigator, 'clipboard', { value: { writeText: async (text) => {
        if (clipboard.blocked) throw new study.DOMException('Mock denied clipboard', 'NotAllowedError');
        clipboard.writes.push(text);
      } } });
      study.chrome = { ...transcript.chrome, runtime: { sendMessage: async () => {} } };
      // Avoid loading YouTube when exercising the real study module and its stylesheet.
      const { document } = study;
      const createElement = document.createElement.bind(document);
      document.createElement = (tag, options) => {
        const element = createElement(tag === 'iframe' ? 'div' : tag, options);
        if (tag === 'iframe') Object.defineProperty(element, 'contentWindow', { value: { postMessage() {} } });
        return element;
      };
    };
    const open = (action, options = { width: 1100 }) =>
      withFixturePage(`/study-fixture.html?v=${VIDEO}&source=popup`, action, options);
    try {
      await callback({ library, dbName, open, clipboard, transcript });
    } finally {
      delete window.setupM0Study;
    }
  });
}

async function accessStoredVideo(dbName, change) {
  const db = await new Promise((resolve, reject) => {
    const request = indexedDB.open(dbName, 1);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction('videos', change ? 'readwrite' : 'readonly');
      const store = tx.objectStore('videos');
      const read = store.get(VIDEO);
      let video;
      tx.oncomplete = () => resolve(video);
      tx.onabort = () => reject(tx.error);
      read.onsuccess = () => {
        video = read.result;
        if (change) {
          change(video);
          store.put(video);
        }
      };
    });
  } finally {
    db.close();
  }
}

async function loadTwoEpisodes(library, source = SRT, secondEpisode = B) {
  await library.upsertVideo(VIDEO);
  await library.saveVideoSrt(VIDEO, parseSrt(source));
  const first = await library.saveEpisode(VIDEO, A);
  const video = await library.saveEpisode(VIDEO, secondEpisode);
  return { episodeA: first.activeEpisodeId, episodeB: video.activeEpisodeId, video };
}

function payload(exportRecord, part, lines) {
  return { exportId: exportRecord.exportId, episodeId: exportRecord.episodeId, part, lines };
}

function line(id, vi = `Bản dịch ${id}`) {
  return { id, vi };
}

function setText(page, id, value) {
  const input = page.document.getElementById(id);
  input.value = value;
  input.dispatchEvent(new page.Event('input', { bubbles: true }));
  return input;
}

function getEpisodeButton(doc, title) {
  return [...doc.querySelectorAll('#episode-list button')].find((button) => button.querySelector('strong').textContent === title);
}

function checkIds(list, ids) {
  equal([...list.querySelectorAll('li')].map((item) => item.dataset.cueId), ids);
}

function cueTranslation(doc, id) {
  return doc.querySelector(`#cue-list [data-cue-id="${id}"] .cue-translation`)?.textContent;
}

function checkPrompt(text, exportRecord, partRecord, srt, notes) {
  expect(text.includes(exportRecord.exportId), 'Prompt is missing exportId');
  expect(text.includes(exportRecord.episodeId), 'Prompt is missing episodeId');
  expect(new RegExp(`"part"\\s*:\\s*${partRecord.part}\\b`).test(text), 'Prompt is missing its JSON part number');
  if (notes) expect(text.includes(notes), 'Prompt is missing the episode notes');
  for (const cue of srt.cues) {
    const included = partRecord.cueIds.includes(cue.id);
    equal(new RegExp(`\\b${cue.id}\\b`).test(text), included);
    equal(text.includes(cue.text), included);
    const time = `${formatTime(cue.startMs)} --> ${formatTime(cue.endMs)}`;
    equal(text.includes(time), included);
  }
}

function validateInStudy(page, rawText) {
  const { document: doc } = page;
  setText(page, 'translation-json-input', rawText);
  doc.getElementById('validate-translation').click();
  return doc.getElementById('translation-preview');
}

function saveInStudy(doc, cueId, vi) {
  const save = doc.getElementById('save-translation');
  const status = doc.getElementById('translation-save-status');
  equal(save.disabled, false);
  save.click();
  return waitFor(doc, () => cueTranslation(doc, cueId) === vi && !status.hidden);
}

test('M1 Đợt 2 study: opens the current step and preserves drafts and preview when panels are toggled', () =>
  withStudy(async ({ library, open, clipboard, transcript }) => {
    const metadata = transcript.meta;
    transcript.meta = (id) => ({ ...metadata(id), lengthSeconds: 15 });
    transcript.read = (id) => ({ id, englishConfirmed: true, rows: ENGLISH.map((text, index) => ({
      start_ms: (index + 1) * 2000,
      text: index >= 3 ? text + ' A long caption sentence.'.repeat(280) : text,
    })) });
    await open(async (page) => {
      const { document: doc } = page;
      const byId = (id) => doc.getElementById(id);
      const steps = ['step-srt', 'step-episode', 'step-translate'].map(byId);
      const openSteps = () => steps.map((step) => step.open);
      const summaries = () => steps.map(({ id }) => byId(`${id}-summary`).textContent);
      const cueCard = byId('cue-card');
      const toggle = byId('library-toggle');
      const grant = byId('grant-youtube-subtitles');
      const fetchSubtitles = byId('fetch-youtube-subtitles');
      const saveEpisode = byId('save-episode');
      const episodeLocked = byId('step-episode-locked');
      const episodeBody = byId('step-episode-body');
      const translateLocked = byId('step-translate-locked');
      const translateBody = byId('step-translate-body');
      const themeColors = doc.createElement('span');
      themeColors.hidden = true;
      themeColors.style.color = 'var(--background-primary)';
      themeColors.style.backgroundColor = 'var(--action-primary)';
      doc.body.append(themeColors);
      const { color: neutralBackground, backgroundColor: activeBackground } = page.getComputedStyle(themeColors);
      themeColors.remove();
      await waitFor(doc, () => !grant.hidden && !grant.disabled);
      equal(openSteps(), [true, false, false]);
      equal(summaries(), ['Chưa nạp', 'Cần lấy phụ đề trước', 'Cần có phụ đề và chọn tập trước']);
      equal([cueCard.hidden, byId('log-details').open, byId('hide-captions').classList.contains('primary')],
        [true, false, false]);
      equal(byId('copy-log').textContent, 'Sao chép log kỹ thuật');
      equal(grant.textContent, 'Lấy phụ đề');
      equal(fetchSubtitles.disabled, true);
      const disabledBackground = page.getComputedStyle(fetchSubtitles).backgroundColor;
      equal(disabledBackground, neutralBackground);
      equal(page.getComputedStyle(grant).backgroundColor, activeBackground);

      steps[1].open = true;
      steps[2].open = true;
      equal([episodeLocked.hidden, translateLocked.hidden], [false, false]);
      equal([episodeBody.hidden, translateBody.hidden], [true, true]);
      expect(episodeLocked.getClientRects().length > 0, 'The locked episode step must show its instructions');
      expect(translateLocked.getClientRects().length > 0, 'The locked translation step must show its instructions');
      equal([episodeBody.getClientRects().length, translateBody.getClientRects().length], [0, 0],
        'Locked forms must have no visible layout boxes while their steps are open');
      steps[1].open = false;
      steps[2].open = false;

      grant.focus();
      grant.click();
      await waitFor(doc, () => !byId('episode-fields').disabled);
      equal(openSteps(), [false, true, false]);
      const subtitleSummary = `${YOUTUBE_TRANSCRIPT_LABEL} · v1 · 5 câu · 00:00:14.500`;
      equal(summaries(), [subtitleSummary, 'Chưa chọn tập', 'Cần chọn tập trước']);
      expect(doc.activeElement === steps[1].querySelector('summary'), 'Import must focus the episode summary');
      equal([episodeLocked.hidden, translateLocked.hidden], [true, false]);
      equal([episodeBody.hidden, translateBody.hidden], [false, true]);
      equal(cueCard.hidden, true);

      setText(page, 'episode-title', 'Hội thoại buổi sáng');
      saveEpisode.focus();
      expect(doc.activeElement === saveEpisode, 'The episode save button must have focus before saving');
      saveEpisode.click();
      const copy = byId('copy-translation-prompt');
      await waitFor(doc, () => !copy.disabled);
      equal(openSteps(), [false, false, true]);
      equal(summaries(), [subtitleSummary, 'Hội thoại buổi sáng · 5 câu', 'Đã dịch 0/5 câu']);
      expect(doc.activeElement === steps[2].querySelector('summary'), 'Saving an episode must focus the translation summary');
      equal(translateLocked.hidden, true);
      equal(translateBody.hidden, false);
      equal(cueCard.hidden, false);
      equal(cueCard.querySelectorAll('.cue-text').length, 5);
      equal(copy.textContent, 'Sao chép prompt dịch');

      copy.click();
      await waitFor(doc, () => clipboard.writes.length === 1);
      const record = (await library.getVideo(VIDEO)).translationExports.at(-1);
      steps[0].querySelector('summary').click();
      steps[1].querySelector('summary').click();
      const title = setText(page, 'episode-title', 'Tên tập đang sửa');
      const notes = setText(page, 'translation-notes', NOTES);
      const rawText = JSON.stringify(payload(record, 1, [line('cue-1')]));
      const preview = validateInStudy(page, rawText);
      const playerFrame = doc.querySelector('#player-embed').firstElementChild;
      equal(preview.hidden, false);
      const previewLines = byId('translation-preview-lines').textContent;
      for (const step of steps) step.querySelector('summary').click();
      equal(openSteps(), [false, false, false]);

      toggle.click();
      equal(byId('library-panel').hidden, false);
      setText(page, 'video-title', 'Video đã đổi tên');
      byId('video-title-form').requestSubmit();
      await waitFor(doc, () => doc.querySelector('#video-library [aria-current="true"] strong').textContent
        === 'Video đã đổi tên');
      toggle.click();
      equal(byId('library-panel').hidden, true);
      equal(openSteps(), [false, false, false]);
      for (const step of steps) step.querySelector('summary').click();
      equal(openSteps(), [true, true, true]);
      equal([title.value, notes.value, byId('translation-json-input').value], ['Tên tập đang sửa', NOTES, rawText]);
      expect(preview.getBoundingClientRect().height > 0, 'Reopened step must show the reviewed preview');
      equal(byId('translation-preview-lines').textContent, previewLines);
      equal(byId('save-translation').disabled, false);
      equal(doc.querySelector('#player-embed').firstElementChild === playerFrame, true);
    });
  }, { grantAllowed: true }));

test('M1 Đợt 2 prompt: splits at cue boundaries and isolates a single oversized cue', () => {
  equal(DEFAULT_PROMPT_CHAR_LIMIT, 12000);
  const cues = parseSrt(makeSrt(['A'.repeat(75), 'B'.repeat(75), 'C'.repeat(240), 'D'.repeat(75)])).cues;
  equal(splitCuesIntoParts([]), []);
  const parts = splitCuesIntoParts(cues, { maxChars: 175, overheadChars: 50 });
  equal(parts.map(({ part, totalParts, cueIds }) => [part, totalParts, cueIds]), [
    [1, 4, ['cue-1']], [2, 4, ['cue-2']], [3, 4, ['cue-3']], [4, 4, ['cue-4']],
  ]);
  equal(parts.flatMap((part) => part.cues), cues);
  equal(splitCuesIntoParts(cues.slice(0, 2), { maxChars: 400, overheadChars: 50 }).map((part) => part.cueIds),
    [['cue-1', 'cue-2']]);
});

test('M1 Đợt 2 JSON: accepts supported wrappers and enforces the UTF-8 limit before parsing', async () => {
  const expected = { exportId: 'exp-01', episodeId: 'ep-2', part: 1, lines: [line('cue-3')] };
  const source = JSON.stringify(expected);
  const fence = '\x60'.repeat(3);
  const fenced = `${fence}json\n${source}\n${fence}`;
  const tildeFenced = `~~~json\n${source}\n~~~`;
  equal(parseTranslationJsonText(`  ${source} \n`), expected);
  equal(parseTranslationJsonText(fenced), expected);
  equal(parseTranslationJsonText(`${fence}\n${source}\n${fence}`), expected);
  equal(parseTranslationJsonText(tildeFenced), expected);
  equal(parseTranslationJsonText(`~~~\r\n${source}\r\n~~~`), expected);
  equal(parseTranslationJsonText(`json\n${source}`), expected);
  for (const invalid of [`Đây là bản dịch:\n${fenced}`, `${fenced}\nHoàn tất.`,
    `Đây là bản dịch:\n${tildeFenced}`, `${tildeFenced}\nHoàn tất.`,
    `json\nĐây là bản dịch:\n${source}`, `json\n${source}\nHoàn tất.`,
    `${fence}json\n${source}\n~~~`, `${fenced}\n${fenced}`, '{"lines":[}', '']) {
    await rejects(() => parseTranslationJsonText(invalid), /JSON/i);
  }
  equal(MAX_TRANSLATION_JSON_BYTES, 2 * 1024 * 1024);
  const exact = 'é'.repeat((MAX_TRANSLATION_JSON_BYTES - 2) / 2);
  equal(parseTranslationJsonText(JSON.stringify(exact)).length, exact.length);
  const tooLarge = JSON.stringify(exact + 'é');
  expect(tooLarge.length < MAX_TRANSLATION_JSON_BYTES, 'Fixture must exceed the limit only in UTF-8');
  await rejects(() => parseTranslationJsonText(tooLarge), /2\s*MB/i);
});

test('M1 Đợt 2 import: bad metadata, lines and old SRT versions leave stored translations intact', () =>
  withLibrary(async (library) => {
    const { episodeA, episodeB } = await loadTwoEpisodes(library);
    const first = await library.createTranslationExport(VIDEO, { episodeId: episodeA });
    const exportA = first.translationExports.at(-1);
    const second = await library.createTranslationExport(VIDEO, { episodeId: episodeB, cueIds: ['cue-5', 'cue-3'] });
    const exportB = second.translationExports.at(-1);
    equal([exportA.exportId, exportB.exportId, exportB.parts[0].cueIds],
      ['exp-01', 'exp-02', ['cue-3', 'cue-5']]);
    const valid = payload(exportB, 1, [line('cue-3'), line('cue-5')]);
    const rawText = JSON.stringify(valid);
    const before = await library.saveEpisodeTranslations(VIDEO, { rawText, episodeId: episodeB });
    const badResponses = [
      [{ ...valid, exportId: 'exp-99' }, /exportId|lượt xuất/i],
      [{ ...valid, exportId: exportA.exportId }, /tập/i],
      [{ ...valid, episodeId: episodeA }, /episodeId|tập/i],
      [{ ...valid, part: 2 }, /part|phần/i],
      [{ ...valid, part: '1' }, /part|phần/i],
      [{ ...valid, lines: {} }, /lines|mảng/i],
      [{ ...valid, lines: [line('cue-99')] }, /cue-99|mã câu/i],
      [{ ...valid, lines: [line('cue-4')] }, /cue-4|mã câu/i],
      [{ ...valid, lines: [line('cue-1')] }, /cue-1|mã câu/i],
      [{ ...valid, lines: [{ vi: 'Thiếu mã' }] }, /\bid\b|mã câu/i],
      [{ ...valid, lines: [line('cue-3'), line('cue-3')] }, /trùng|lặp|nhiều lần/i],
      [{ ...valid, lines: [line('cue-3', 1)] }, /\bvi\b|chuỗi/i],
      [{ ...valid, lines: [] }, /hợp lệ|bản dịch/i],
      [{ ...valid, lines: [line('cue-3', ' \t')] }, /hợp lệ|bản dịch/i],
    ];
    for (const [bad, reason] of badResponses) {
      const rawText = JSON.stringify(bad);
      const result = inspectTranslationImport({ rawText, video: before, episodeId: episodeB });
      equal(result.ok, false);
      expect(reason.test(result.message), result.message);
      await rejects(() => library.saveEpisodeTranslations(VIDEO, { rawText, episodeId: episodeB }), reason);
      equal(await library.getVideo(VIDEO), before);
    }

    const nextSrt = SRT.replace('00:00:06,125', '00:00:06,126');
    const updated = await library.saveVideoSrt(VIDEO, parseSrt(nextSrt));
    equal(updated.translationExports, before.translationExports);
    equal(updated.episodes.find((episode) => episode.id === episodeB).srtVersion, updated.srt.version);
    equal(updated.translations[episodeB].srtVersion, updated.srt.version);
    const old = inspectTranslationImport({ rawText, video: updated, episodeId: episodeB });
    equal(old.ok, false);
    expect(/phiên bản.*cũ/i.test(old.message), old.message);
    await rejects(() => library.saveEpisodeTranslations(VIDEO, { rawText, episodeId: episodeB }), /phiên bản.*cũ/i);
    await rejects(() => library.saveEpisodeTranslations(VIDEO, {
      rawText, episodeId: episodeB, expectedSrtVersion: before.srt.version,
    }), /SRT|phụ đề/i);
    equal(await library.getVideo(VIDEO), updated);
  }));

test('M1 Đợt 2 study: copies only the selected episode, merges three parts out of order and counts all pending cues after saving', () =>
  withStudy(async ({ library, open, clipboard }) => {
    const source = makeSrt(LONG_EPISODE.map((text, index) => [2, 4, 6].includes(index) ? text + 'x'.repeat(7000) : text));
    const { episodeA, episodeB } = await loadTwoEpisodes(library, source, EXTENDED_B);
    const withExportA = await library.createTranslationExport(VIDEO, { episodeId: episodeA });
    const exportA = withExportA.translationExports.at(-1);
    const savedA = await library.saveEpisodeTranslations(VIDEO, {
      episodeId: episodeA,
      rawText: JSON.stringify(payload(exportA, 1, [line('cue-1', 'Nội dung riêng của A.')])),
    });
    await library.selectEpisode(VIDEO, episodeA);
    let expectedTranslations;
    await open(async (page) => {
      const { document: doc } = page;
      const copy = doc.getElementById('copy-translation-prompt');
      const status = doc.getElementById('translation-prompt-status');
      const promptBox = doc.getElementById('translation-prompt-box');
      const prompt = doc.getElementById('translation-prompt-preview');
      const summary = doc.getElementById('step-translate-summary');
      const parts = doc.getElementById('translation-parts');
      const supplement = doc.getElementById('copy-missing-prompt');
      const previewSupplement = doc.getElementById('copy-preview-missing');
      const save = doc.getElementById('save-translation');
      await waitFor(doc, () => getEpisodeButton(doc, A.title)?.getAttribute('aria-current') === 'true' && !copy.disabled);
      doc.getElementById('step-episode').open = true;
      getEpisodeButton(doc, B.title).click();
      await waitFor(doc, () => getEpisodeButton(doc, B.title)?.getAttribute('aria-current') === 'true' && !copy.disabled);
      equal(doc.getElementById('step-srt').open, false);
      expect(summary.textContent.includes('Đã dịch 0/5 câu'), summary.textContent);
      setText(page, 'translation-notes', `  ${NOTES}  `);
      copy.click();
      await waitFor(doc, () => clipboard.writes.length === 1
        && /exp-02.*Phần 1\/3.*sao chép/i.test(status.textContent));
      const exported = await library.getVideo(VIDEO);
      const exportB = exported.translationExports.at(-1);
      equal([exportB.episodeId, exportB.srtVersion, exportB.notes], [episodeB, exported.srt.version, NOTES]);
      equal(exportB.parts.map((part) => part.cueIds), [['cue-3', 'cue-4'], ['cue-5', 'cue-6'], ['cue-7']]);
      equal(exported.episodes.find((episode) => episode.id === episodeB).translationNotes, NOTES);
      checkPrompt(clipboard.writes[0], exportB, exportB.parts[0], exported.srt, NOTES);
      expect(clipboard.writes[0].includes('ngôi thứ ba'), 'Copied prompt must preserve third-person references');
      expect(/lượt thoại[^\n]*cùng trường vi/u.test(clipboard.writes[0]),
        'Copied prompt must preserve all dialogue turns in one response line per cue');
      equal([promptBox.hidden, promptBox.open], [false, false]);
      equal([prompt.value, prompt.readOnly], [clipboard.writes[0], true]);

      const buttons = [...parts.querySelectorAll('button')];
      equal(buttons.map((part) => part.textContent.trim()), ['Phần 1/3', 'Phần 2/3', 'Phần 3/3']);
      promptBox.open = true;
      buttons[2].click();
      await waitFor(doc, () => clipboard.writes.length === 2 && /exp-02.*Phần 3\/3.*sao chép/i.test(status.textContent));
      checkPrompt(clipboard.writes[1], exportB, exportB.parts[2], exported.srt, NOTES);
      equal(promptBox.open, false);
      equal(prompt.value, clipboard.writes[1]);
      clipboard.blocked = true;
      parts.querySelector('button').click();
      await waitFor(doc, () => status.textContent.includes('Ctrl+C'));
      equal(promptBox.open, true);
      equal([prompt.value, prompt.readOnly, prompt.getClientRects().length > 0], [clipboard.writes[0], true, true]);
      expect(doc.activeElement === prompt, 'A blocked clipboard must focus the prompt preview');
      equal([prompt.selectionStart, prompt.selectionEnd], [0, prompt.value.length]);
      clipboard.blocked = false;

      const brokenPreview = validateInStudy(page, '{"lines":[}');
      equal(brokenPreview.hidden, true);
      const error = doc.getElementById('translation-error');
      equal([error.hidden, error.getAttribute('role')], [false, 'alert']);
      equal(doc.getElementById('translation-json-input').value, '{"lines":[}');
      const sample = doc.getElementById('translation-sample-json');
      expect(sample.getClientRects().length > 0, 'Invalid JSON must show a sample');
      const example = JSON.parse(sample.value ?? sample.textContent);
      equal([example.exportId, example.episodeId], [exportB.exportId, episodeB]);
      const samplePart = exportB.parts.find(({ part }) => part === example.part);
      expect(samplePart && example.lines.length > 0 && example.lines.every(({ id }) => samplePart.cueIds.includes(id)),
        'Sample JSON does not match an exported part');
      equal(await library.getVideo(VIDEO), exported);

      for (const [part, cueIds, nextCueId] of [
        [3, ['cue-7'], 'cue-7'],
        [1, ['cue-3'], 'cue-3'],
        [2, ['cue-5', 'cue-6'], 'cue-5'],
        [1, ['cue-3', 'cue-4'], 'cue-4'],
      ]) {
        const partRecord = exportB.parts[part - 1];
        const response = payload(exportB, partRecord.part,
          cueIds.map((id) => ({ ...line(id), startMs: 1, endMs: 2 })));
        const rawText = JSON.stringify(response);
        const before = await library.getVideo(VIDEO);
        const result = inspectTranslationImport({ rawText, video: before, episodeId: episodeB });
        equal(result.ok, true);
        const expected = cueIds.map((id) => exported.srt.cues.find((cue) => cue.id === id));
        equal(result.previewLines.map(({ id, startMs, endMs }) => [id, startMs, endMs]),
          expected.map(({ id, startMs, endMs }) => [id, startMs, endMs]));
        const preview = validateInStudy(page, rawText);
        equal([preview.hidden, error.hidden], [false, true]);
        const list = doc.getElementById('translation-preview-lines');
        checkIds(list, cueIds);
        for (const [index, cue] of expected.entries()) {
          const text = list.children[index].textContent;
          for (const value of [cue.id, formatTime(cue.startMs), formatTime(cue.endMs), line(cue.id).vi]) {
            expect(text.includes(value), `Preview for ${cue.id} is missing ${value}`);
          }
        }
        if (part === 1 && cueIds.length === 1) {
          checkIds(doc.getElementById('translation-missing-cues'), ['cue-4']);
          expect(doc.getElementById('translation-missing-box').contains(previewSupplement),
            'The preview supplement button must be in the missing cues box');
          expect(supplement.getClientRects().length === 0 && previewSupplement.getClientRects().length > 0,
            'The missing cues preview must show only the prompt button inside the box');
          equal(supplement.textContent, 'Sao chép prompt bổ sung (1 câu)');
          equal([previewSupplement.hidden, previewSupplement.disabled, previewSupplement.textContent],
            [false, false, supplement.textContent]);
          equal(save.textContent, 'Lưu phần hợp lệ (thiếu 1 câu)');
          const writesBeforeSupplement = clipboard.writes.length;
          previewSupplement.click();
          equal([supplement.disabled, previewSupplement.disabled], [true, true]);
          await waitFor(doc, () => clipboard.writes.length === writesBeforeSupplement + 1);
          const supplemental = (await library.getVideo(VIDEO)).translationExports.at(-1);
          equal(supplemental.parts[0].cueIds, ['cue-4']);
          checkPrompt(clipboard.writes.at(-1), supplemental, supplemental.parts[0], exported.srt, NOTES);
        } else {
          equal([previewSupplement.hidden, save.textContent], [true, 'Lưu bản dịch']);
        }
        await saveInStudy(doc, nextCueId, line(nextCueId).vi);
        if (part === 1 && cueIds.length === 1) {
          expect(supplement.getClientRects().length > 0, 'The general supplement button must return after saving');
          equal(supplement.textContent, 'Sao chép prompt bổ sung (3 câu)');
        }
      }

      const after = await library.getVideo(VIDEO);
      equal(after.translations[episodeA], savedA.translations[episodeA]);
      expectedTranslations = after.translations[episodeB];
      equal(Object.keys(expectedTranslations.lines).sort(), ['cue-3', 'cue-4', 'cue-5', 'cue-6', 'cue-7']);
      expect(summary.textContent.includes('Đã dịch 5/5 câu'), summary.textContent);
    });
    await open(async ({ document: doc }) => {
      await waitFor(doc, () => doc.querySelectorAll('#cue-list .cue-translation').length === 5);
      equal(doc.getElementById('translation-notes').value, NOTES);
      equal([...doc.querySelectorAll('#cue-list .cue-text')].map((node) => node.textContent),
        parseSrt(source).cues.slice(2).map((cue) => cue.text));
      equal([...doc.querySelectorAll('#cue-list [data-cue-id]')].map((item) => {
        const translation = item.querySelector('.cue-text').nextElementSibling;
        return [translation?.className, translation?.textContent];
      }), ['cue-3', 'cue-4', 'cue-5', 'cue-6', 'cue-7'].map((id) => ['cue-translation', line(id).vi]));
      const reopened = await library.getVideo(VIDEO);
      equal(reopened.translations[episodeB], expectedTranslations);
      equal(reopened.translations[episodeA], savedA.translations[episodeA]);
    });
  }));

test('M1 Đợt 2 study: supplements only missing cues and requires a fresh confirmation for overwrites', () =>
  withStudy(async ({ library, open, clipboard }) => {
    const { episodeB } = await loadTwoEpisodes(library);
    await library.upsertVideo(OTHER_VIDEO);
    const revisedVi = 'Lời dịch mới của câu thứ tư.';
    let revised;
    await open(async (page) => {
      const { document: doc } = page;
      const copy = doc.getElementById('copy-translation-prompt');
      const missingCopy = doc.getElementById('copy-missing-prompt');
      const status = doc.getElementById('translation-prompt-status');
      const counts = doc.getElementById('translation-preview-summary');
      const missing = doc.getElementById('translation-missing-cues');
      const conflicts = doc.getElementById('translation-conflicts');
      const confirm = doc.getElementById('confirm-overwrite');
      const save = doc.getElementById('save-translation');
      await waitFor(doc, () => !copy.disabled);
      copy.click();
      await waitFor(doc, () => clipboard.writes.length === 1 && /exp-01.*Phần 1\/1/i.test(status.textContent));
      const exported = await library.getVideo(VIDEO);
      const whole = exported.translationExports.at(-1);
      const partialText = JSON.stringify(payload(whole, 1, [line('cue-3'), line('cue-4', '  ')]));
      const preview = validateInStudy(page, partialText);
      equal(preview.hidden, false);
      expect(/Thêm mới 1.*Giữ nguyên 0.*Thay đổi 0.*Thiếu 2/i.test(counts.textContent), counts.textContent);
      checkIds(missing, ['cue-4', 'cue-5']);
      for (const cue of exported.srt.cues.slice(3)) {
        expect(missing.textContent.includes(cue.id) && missing.textContent.includes(cue.text), 'Missing list lacks original cues');
      }
      await saveInStudy(doc, 'cue-3', line('cue-3').vi);
      equal([missingCopy.hidden, missingCopy.disabled], [false, false]);
      missingCopy.click();
      await waitFor(doc, () => clipboard.writes.length === 2 && /exp-02.*Phần 1\/1/i.test(status.textContent));
      const supplemental = await library.getVideo(VIDEO);
      const supplement = supplemental.translationExports.at(-1);
      equal(supplement.parts[0].cueIds, ['cue-4', 'cue-5']);
      checkPrompt(clipboard.writes[1], supplement, supplement.parts[0], supplemental.srt);
      const full = payload(supplement, 1, [line('cue-4'), line('cue-5')]);
      const fullText = JSON.stringify(full);
      validateInStudy(page, fullText);
      await saveInStudy(doc, 'cue-5', line('cue-5').vi);
      equal(missingCopy.hidden || missingCopy.disabled, true);

      const before = await library.getVideo(VIDEO);
      const repeated = inspectTranslationImport({ rawText: fullText, video: before, episodeId: episodeB });
      equal([repeated.ok, repeated.hasChanges, repeated.requiresOverwrite], [true, false, false]);
      validateInStudy(page, fullText);
      equal(save.disabled, true);
      expect(/Giữ nguyên 2.*Thay đổi 0/i.test(counts.textContent), counts.textContent);
      const duplicate = await library.saveEpisodeTranslations(VIDEO, { rawText: fullText, episodeId: episodeB });
      equal(duplicate.translations[episodeB].lines, before.translations[episodeB].lines);
      equal(Object.keys(duplicate.translations[episodeB].lines).length, 3);

      revised = JSON.stringify({ ...full, lines: [line('cue-4', revisedVi), line('cue-5')] });
      validateInStudy(page, revised);
      equal([preview.hidden, save.disabled, confirm.checked], [false, true, false]);
      checkIds(conflicts, ['cue-4']);
      expect(conflicts.textContent.includes(revisedVi) && conflicts.textContent.includes(line('cue-4').vi),
        'Conflict rows must show both translations');
      await rejects(() => library.saveEpisodeTranslations(VIDEO, { rawText: revised, episodeId: episodeB }), /ghi đè/i);
      equal((await library.getVideo(VIDEO)).translations[episodeB], duplicate.translations[episodeB]);
      confirm.click();
      equal(save.disabled, false);
      setText(page, 'translation-json-input', revised + ' ');
      equal([preview.hidden, save.disabled, confirm.checked], [true, true, false]);
      validateInStudy(page, revised);
      equal(save.disabled, true);
      confirm.click();
      await saveInStudy(doc, 'cue-4', revisedVi);
      equal((await library.getVideo(VIDEO)).translations[episodeB].lines['cue-4'].vi, revisedVi);
      equal(doc.querySelector('#cue-list [data-cue-id="cue-4"] .cue-text').textContent, ENGLISH[3]);

      const checkCleared = () => equal([preview.hidden, save.disabled, confirm.checked], [true, true, false]);
      const checkConflict = () => {
        validateInStudy(page, fullText);
        equal(preview.hidden, false);
        confirm.click();
        equal(save.disabled, false);
      };
      checkConflict();
      doc.getElementById('step-episode').open = true;
      getEpisodeButton(doc, A.title).click();
      await waitFor(doc, () => getEpisodeButton(doc, A.title)?.getAttribute('aria-current') === 'true');
      checkCleared();
      getEpisodeButton(doc, B.title).click();
      await waitFor(doc, () => getEpisodeButton(doc, B.title)?.getAttribute('aria-current') === 'true');
      checkConflict();
    });

    await library.saveVideoSrt(VIDEO, parseSrt(SRT));
    await open(async (page) => {
      const { document: doc } = page;
      const copy = doc.getElementById('copy-translation-prompt');
      const status = doc.getElementById('translation-prompt-status');
      const confirm = doc.getElementById('confirm-overwrite');
      const save = doc.getElementById('save-translation');
      const preview = doc.getElementById('translation-preview');
      const checkCleared = () => equal([preview.hidden, save.disabled, confirm.checked], [true, true, false]);
      await waitFor(doc, () => doc.getElementById('srt-status').textContent.includes('v2'));
      checkCleared();
      validateInStudy(page, revised);
      equal([preview.hidden, save.disabled], [true, true]);
      expect(/phiên bản.*cũ/i.test(doc.getElementById('translation-error').textContent), 'Old result must report its SRT version');

      const current = await library.getVideo(VIDEO);
      equal(current.translations[episodeB].lines['cue-4'].vi, revisedVi);
      copy.click();
      await waitFor(doc, () => clipboard.writes.length === 3 && status.textContent.includes('exp-03'));
      const currentExport = (await library.getVideo(VIDEO)).translationExports.at(-1);
      validateInStudy(page, JSON.stringify(payload(currentExport, 1, [line('cue-4', 'Một bản mới nữa.')])));
      confirm.click();
      equal(save.disabled, false);
      doc.getElementById('library-toggle').click();
      doc.querySelector(`#video-library [data-video-id="${OTHER_VIDEO}"]`).click();
      await waitFor(doc, () => !doc.getElementById('grant-youtube-subtitles').hidden);
      checkCleared();
      equal(copy.disabled, true);
    });
  }));

test('M1 Đợt 2 study: narrows the visible range without deleting translations and excludes old out-of-range cues from missing', () =>
  withStudy(async ({ library, open }) => {
    const { episodeB } = await loadTwoEpisodes(library);
    const exported = await library.createTranslationExport(VIDEO, { episodeId: episodeB, notes: NOTES });
    const record = exported.translationExports.at(-1);
    const lineIds = record.parts[0].cueIds;
    const complete = await library.saveEpisodeTranslations(VIDEO, {
      episodeId: episodeB, rawText: JSON.stringify(payload(record, 1, lineIds.map((id) => line(id)))),
    });
    await open(async (page) => {
      const { document: doc } = page;
      const summary = doc.getElementById('step-translate-summary');
      const save = doc.getElementById('save-episode');
      const changeEnd = (endCueId) => {
        const end = doc.getElementById('episode-end');
        end.value = endCueId;
        end.dispatchEvent(new page.Event('change', { bubbles: true }));
        save.click();
      };
      await waitFor(doc, () => cueTranslation(doc, 'cue-5') === line('cue-5').vi && !save.disabled);
      doc.getElementById('step-episode').open = true;
      changeEnd('cue-4');
      await waitFor(doc, () => summary.textContent === 'Đã dịch 2/2 câu');
      equal(doc.querySelector('#cue-list [data-cue-id="cue-5"]'), null);
      const shrunk = await library.getVideo(VIDEO);
      equal(shrunk.episodes.find(({ id }) => id === episodeB).translationNotes, NOTES);
      equal(shrunk.translations[episodeB], complete.translations[episodeB]);
      const rawText = JSON.stringify(payload(record, 1, [line('cue-3'), line('cue-4')]));
      const result = inspectTranslationImport({ rawText, video: shrunk, episodeId: episodeB });
      equal([result.ok, result.missingCues, result.expectedCount, result.hasChanges], [true, [], 2, false]);
      const preview = validateInStudy(page, rawText);
      equal([preview.hidden, doc.getElementById('translation-missing-box').hidden], [false, true]);
      changeEnd('cue-5');
      await waitFor(doc, () => summary.textContent === 'Đã dịch 3/3 câu');
      equal(cueTranslation(doc, 'cue-5'), line('cue-5').vi);
      equal((await library.getVideo(VIDEO)).translations[episodeB], complete.translations[episodeB]);
    });
  }));

test('M1 Đợt 2 study: migrates each translation, marks changed English and saves only its supplemental translation', () =>
  withStudy(async ({ library, open, clipboard }) => {
    const { episodeB } = await loadTwoEpisodes(library, makeSrt(LONG_EPISODE), EXTENDED_B);
    const exported = await library.createTranslationExport(VIDEO, { episodeId: episodeB });
    const record = exported.translationExports.at(-1);
    const lineIds = record.parts[0].cueIds;
    const complete = await library.saveEpisodeTranslations(VIDEO, {
      episodeId: episodeB, rawText: JSON.stringify(payload(record, 1, lineIds.map((id) => line(id)))),
    });
    const changedId = 'cue-5';
    const changedEn = 'The revised middle line.';
    const oldLines = complete.translations[episodeB].lines;
    equal(oldLines[changedId].en, LONG_EPISODE[4]);
    const updatedSrt = makeSrt(LONG_EPISODE.map((en, index) => index === 4 ? changedEn : en));
    await library.saveVideoSrt(VIDEO, parseSrt(updatedSrt));
    await open(async (page) => {
      const { document: doc } = page;
      const summary = doc.getElementById('step-translate-summary');
      const supplement = doc.getElementById('copy-missing-prompt');
      await waitFor(doc, () => summary.textContent === 'Đã dịch 4/5 câu');
      equal(supplement.textContent, 'Sao chép prompt bổ sung (1 câu)');
      const migrated = await library.getVideo(VIDEO);
      equal(migrated.translations[episodeB].srtVersion, migrated.srt.version);
      const cleanIds = lineIds.filter((id) => id !== changedId);
      for (const id of cleanIds) {
        equal(migrated.translations[episodeB].lines[id], oldLines[id]);
        equal(cueTranslation(doc, id), oldLines[id].vi);
      }
      const changed = migrated.translations[episodeB].lines[changedId];
      equal(changed, { ...oldLines[changedId], sourceChanged: true });
      const warning = cueTranslation(doc, changedId);
      expect(warning.includes('Lời gốc đã đổi') && warning.includes(changed.vi), warning);
      equal(doc.querySelector('#cue-list [data-cue-id="cue-5"] .cue-text').textContent, changedEn);
      supplement.click();
      await waitFor(doc, () => clipboard.writes.length === 1);
      const reexport = (await library.getVideo(VIDEO)).translationExports.at(-1);
      equal(reexport.parts[0].cueIds, [changedId]);
      checkPrompt(clipboard.writes[0], reexport, reexport.parts[0], migrated.srt);
      const revisedVi = 'Bản dịch theo lời mới.';
      validateInStudy(page, JSON.stringify(payload(reexport, 1, [line(changedId, revisedVi)])));
      const conflicts = doc.getElementById('translation-conflicts');
      checkIds(conflicts, [changedId]);
      expect(conflicts.textContent.includes(changed.vi), 'Previous Vietnamese was not shown for review');
      const save = doc.getElementById('save-translation');
      equal(save.disabled, true);
      doc.getElementById('confirm-overwrite').click();
      await saveInStudy(doc, changedId, revisedVi);
      const saved = (await library.getVideo(VIDEO)).translations[episodeB];
      equal([saved.lines[changedId].vi, saved.lines[changedId].en, saved.lines[changedId].sourceChanged],
        [revisedVi, changedEn, undefined]);
      for (const id of cleanIds) equal(saved.lines[id], oldLines[id]);
      equal([summary.textContent, supplement.hidden], ['Đã dịch 5/5 câu', true]);
    });
  }));

test('M1 Đợt 2 storage: restoring a stale episode migrates v1 translations and a partial v2 import preserves them', () =>
  withLibrary(async (library, dbName) => {
    const { episodeB } = await loadTwoEpisodes(library);
    const exported = await library.createTranslationExport(VIDEO, { episodeId: episodeB });
    const record = exported.translationExports.at(-1);
    const versionOne = await library.saveEpisodeTranslations(VIDEO, {
      episodeId: episodeB, rawText: JSON.stringify(payload(record, 1, [line('cue-3'), line('cue-4')])),
    });
    const source = SRT.replace(ENGLISH[2], 'New start boundary.');
    const stale = await library.saveVideoSrt(VIDEO, parseSrt(source));
    equal(stale.episodes.find(({ id }) => id === episodeB).srtVersion, 1);
    equal(stale.translations[episodeB], versionOne.translations[episodeB]);
    const result = inspectTranslationImport({
      rawText: JSON.stringify(payload(record, 1, [line('cue-3')])), video: stale, episodeId: episodeB,
    });
    equal(result.ok, false);
    expect(/phiên bản.*cũ|phạm vi/i.test(result.message), result.message);
    await rejects(() => library.createTranslationExport(VIDEO, { episodeId: episodeB }), /phạm vi|SRT|phụ đề/i);
    equal(await library.getVideo(VIDEO), stale);
    const restored = await library.saveEpisode(VIDEO, { ...B, id: episodeB, srtVersion: stale.srt.version });
    const translation = restored.translations[episodeB];
    equal([restored.episodes.find(({ id }) => id === episodeB).srtVersion, translation.srtVersion],
      [stale.srt.version, stale.srt.version]);
    equal(translation.lines['cue-3'], { ...versionOne.translations[episodeB].lines['cue-3'], sourceChanged: true });
    equal(translation.lines['cue-4'], versionOne.translations[episodeB].lines['cue-4']);
    const v2 = (await library.createTranslationExport(VIDEO, { episodeId: episodeB })).translationExports.at(-1);
    // A library saved by the previous implementation can have a current episode and older translation.
    const legacy = await accessStoredVideo(dbName, (stored) => { stored.translations[episodeB].srtVersion = 1; });
    const overwriteText = JSON.stringify(payload(v2, 1, [line('cue-3', 'Lời dịch khác.')]));
    const conflicts = inspectTranslationImport({ rawText: overwriteText, video: legacy, episodeId: episodeB });
    equal([conflicts.ok, conflicts.requiresOverwrite, conflicts.conflicts[0].currentVi],
      [true, true, translation.lines['cue-3'].vi]);
    await rejects(() => library.saveEpisodeTranslations(VIDEO, { episodeId: episodeB, rawText: overwriteText }), /ghi đè/i);
    const saved = await library.saveEpisodeTranslations(VIDEO, {
      episodeId: episodeB, rawText: JSON.stringify(payload(v2, 1, [line('cue-5')])),
    });
    equal(saved.translations[episodeB].srtVersion, stale.srt.version);
    equal(Object.keys(saved.translations[episodeB].lines), ['cue-3', 'cue-4', 'cue-5']);
    equal(saved.translations[episodeB].lines['cue-3'], translation.lines['cue-3']);
    equal(saved.translations[episodeB].lines['cue-4'], translation.lines['cue-4']);
  }));

test('M1 Đợt 2 storage: current episodes recover legacy English from the old SRT and drop only cue IDs removed from SRT', () =>
  withLibrary(async (library, dbName) => {
    const { episodeB } = await loadTwoEpisodes(library);
    const exported = await library.createTranslationExport(VIDEO, { episodeId: episodeB });
    const record = exported.translationExports.at(-1);
    const original = await library.saveEpisodeTranslations(VIDEO, {
      episodeId: episodeB, rawText: JSON.stringify(payload(record, 1, record.parts[0].cueIds.map((id) => line(id)))),
    });
    await library.saveEpisode(VIDEO, { ...B, id: episodeB, endCueId: 'cue-4' });
    await accessStoredVideo(dbName, (video) => { delete video.translations[episodeB].lines['cue-4'].en; });
    const shortenedSrt = makeSrt(ENGLISH.slice(0, 4));
    const migrated = await library.saveVideoSrt(VIDEO, parseSrt(shortenedSrt));
    const translation = migrated.translations[episodeB];
    equal(translation.srtVersion, migrated.srt.version);
    const originalLines = original.translations[episodeB].lines;
    equal(translation.lines, { 'cue-3': originalLines['cue-3'], 'cue-4': originalLines['cue-4'] });
  }));

test('M1 Đợt 2 storage: corrupt export, episode notes and translation entries are isolated on reads and writes', () =>
  withLibrary(async (library, dbName) => {
    const { episodeA, episodeB } = await loadTwoEpisodes(library);
    const exported = await library.createTranslationExport(VIDEO, { episodeId: episodeB });
    const record = exported.translationExports.at(-1);
    const original = await library.saveEpisodeTranslations(VIDEO, {
      episodeId: episodeB, rawText: JSON.stringify(payload(record, 1, [line('cue-3')])),
    });
    const goodLine = original.translations[episodeB].lines['cue-3'];
    const corrupt = (video) => {
      video.episodes.find(({ id }) => id === episodeA).translationNotes = ['bad notes'];
      video.translationExports = [null, record, { ...record, exportId: 'exp-99', parts: [] }];
      video.translations[episodeA] = { srtVersion: 1, updatedAt: 1, lines: null };
      Object.assign(video.translations[episodeB].lines, {
        'cue-4': { ...goodLine, vi: 123 },
        'cue-5': { ...goodLine, sourceChanged: 'yes' },
        'cue-6': { ...goodLine, en: 123 },
      });
    };
    const checkClean = (video) => {
      equal(video.videoId, VIDEO);
      equal(video.srt, original.srt);
      equal(video.episodes.map(({ id }) => id), [episodeA, episodeB]);
      equal(video.episodes[0].translationNotes, undefined);
      equal(video.translationExports, [record]);
      equal(video.translations[episodeA], undefined);
      equal(video.translations[episodeB].lines['cue-3'], goodLine);
      equal([video.translations[episodeB].lines['cue-5'], video.translations[episodeB].lines['cue-6']],
        [undefined, undefined]);
    };
    await accessStoredVideo(dbName, corrupt);
    checkClean(await library.getVideo(VIDEO));
    const videos = await library.listVideos();
    equal(videos.length, 1);
    checkClean(videos[0]);
    checkClean(await library.upsertVideo(VIDEO));
    const repaired = await accessStoredVideo(dbName);
    checkClean(repaired);
    equal(Object.keys(repaired.translations[episodeB].lines), ['cue-3']);

    await accessStoredVideo(dbName, corrupt);
    const rawText = JSON.stringify(payload(record, 1, [line('cue-4')]));
    checkClean(await library.saveEpisodeTranslations(VIDEO, { episodeId: episodeB, rawText }));
    const after = await accessStoredVideo(dbName);
    checkClean(after);
    equal(Object.keys(after.translations[episodeB].lines), ['cue-3', 'cue-4']);
    equal(after.translations[episodeB].lines['cue-4'].vi, line('cue-4').vi);
  }));

test('M1 Đợt 2 study: repeatedly copying the same export is a no-op and reselecting it brings it back to the end', () =>
  withStudy(async ({ library, dbName, open, clipboard }) => {
    const { episodeB } = await loadTwoEpisodes(library);
    await open(async (page) => {
      const { document: doc } = page;
      const copy = doc.getElementById('copy-translation-prompt');
      const status = doc.getElementById('translation-prompt-status');
      const copyWithNotes = async (notes, expectedId) => {
        const previousWrites = clipboard.writes.length;
        setText(page, 'translation-notes', notes);
        copy.click();
        await waitFor(doc, () => clipboard.writes.length === previousWrites + 1
          && status.textContent.includes(expectedId) && !copy.disabled);
        return library.getVideo(VIDEO);
      };
      await waitFor(doc, () => !copy.disabled);
      const first = await copyWithNotes(NOTES, 'exp-01');
      const pristineId = first.translationExports[0];
      await accessStoredVideo(dbName, (video) => { video.updatedAt = 1; });
      const duplicate = await copyWithNotes(`  ${NOTES}  `, 'exp-01');
      equal([duplicate.updatedAt, duplicate.translationExports], [1, [pristineId]]);
      equal(clipboard.writes[0], clipboard.writes[1]);
      const changed = await copyWithNotes('Giọng trang trọng.', 'exp-02');
      equal(changed.translationExports.map(({ exportId }) => exportId), ['exp-01', 'exp-02']);
      const reordered = await copyWithNotes(NOTES, 'exp-01');
      equal(reordered.translationExports, [changed.translationExports[1], pristineId]);
      equal(reordered.episodes.find(({ id }) => id === episodeB).translationNotes, NOTES);
      equal(clipboard.writes[0], clipboard.writes[3]);
      equal((await copyWithNotes('Giọng thân mật.', 'exp-03')).translationExports.map(({ exportId }) => exportId),
        ['exp-02', 'exp-01', 'exp-03']);
    });
  }));

test('M1 Đợt 2 study: pending or rejected writes keep the reviewed preview and pasted JSON', () =>
  withStudy(async ({ library, open }) => {
    const { episodeB } = await loadTwoEpisodes(library);
    const exported = await library.createTranslationExport(VIDEO, { episodeId: episodeB });
    const record = exported.translationExports.at(-1);
    const raw = (vi) => JSON.stringify(payload(record, 1, [line('cue-3', vi)]));
    await library.saveEpisodeTranslations(VIDEO, { episodeId: episodeB, rawText: raw('Bản lúc đầu') });
    await open(async (page) => {
      const { document: doc } = page;
      const validate = doc.getElementById('validate-translation');
      const confirm = doc.getElementById('confirm-overwrite');
      const save = doc.getElementById('save-translation');
      const error = doc.getElementById('translation-error');
      const conflicts = doc.getElementById('translation-conflicts');
      await waitFor(doc, () => !validate.disabled);
      const rawText = raw('Bản đã xem trước');
      const preview = validateInStudy(page, rawText);
      expect(conflicts.textContent.includes('Bản lúc đầu'), conflicts.textContent);
      confirm.click();
      const external = await library.saveEpisodeTranslations(VIDEO, {
        episodeId: episodeB, rawText: raw('Bản từ cửa sổ khác'), allowOverwrite: true,
      });
      save.click();
      equal([save.disabled, preview.hidden, confirm.checked], [true, false, true]);
      save.dispatchEvent(new page.MouseEvent('click', { bubbles: true }));
      equal([preview.hidden, doc.getElementById('translation-json-input').value], [false, rawText]);
      await waitFor(doc, () => !error.hidden && /thay đổi sau khi xem trước/i.test(error.textContent));
      equal([preview.hidden, confirm.checked, doc.getElementById('translation-json-input').value], [false, true, rawText]);
      equal((await library.getVideo(VIDEO)).translations[episodeB], external.translations[episodeB]);

      validate.click();
      expect(conflicts.textContent.includes('Bản từ cửa sổ khác'), conflicts.textContent);
      equal([confirm.checked, save.disabled], [false, true]);
      confirm.click();
      await saveInStudy(doc, 'cue-3', 'Bản đã xem trước');
      equal([preview.hidden, confirm.checked], [true, false]);
    });
  }));

test('M1 Đợt 2 storage: Unicode equivalents and matching concurrent writes are unchanged, while newer conflicts require review', () =>
  withLibrary(async (library, dbName) => {
    const { episodeB } = await loadTwoEpisodes(library);
    const exported = await library.createTranslationExport(VIDEO, { episodeId: episodeB });
    const record = exported.translationExports.at(-1);
    const raw = (vi) => JSON.stringify(payload(record, 1, [line('cue-3', vi)]));
    const canonical = 'Bản gốc đã lưu'.normalize('NFC');
    const decomposed = canonical.normalize('NFD');
    expect(canonical !== decomposed, 'Vietnamese fixture must have different NFC and NFD encodings');
    const secondTab = createLibrary({ indexedDB, dbName });
    const [firstSave, secondSave] = await Promise.all([
      library.saveEpisodeTranslations(VIDEO, { episodeId: episodeB, rawText: raw(decomposed) }),
      secondTab.saveEpisodeTranslations(VIDEO, { episodeId: episodeB, rawText: raw(canonical) }),
    ]);
    equal(firstSave.translations[episodeB], secondSave.translations[episodeB]);
    equal(firstSave.translations[episodeB].lines['cue-3'].vi, canonical);
    await accessStoredVideo(dbName, (stored) => { stored.translations[episodeB].lines['cue-3'].vi = decomposed; });
    const original = await library.getVideo(VIDEO);
    const equivalent = inspectTranslationImport({ rawText: raw(canonical), video: original, episodeId: episodeB });
    equal([equivalent.ok, equivalent.hasChanges, equivalent.requiresOverwrite, equivalent.unchanged.length],
      [true, false, false, 1]);
    const rawText = raw('Bản đã xem trước');
    const inspection = inspectTranslationImport({ rawText, video: original, episodeId: episodeB });
    equal([inspection.ok, inspection.requiresOverwrite], [true, true]);
    const newer = await secondTab.saveEpisodeTranslations(VIDEO, {
      episodeId: episodeB, rawText: raw('Bản từ tab khác'), allowOverwrite: true,
    });
    await rejects(() => library.saveEpisodeTranslations(VIDEO, {
      episodeId: episodeB, rawText, allowOverwrite: true, reviewedConflicts: inspection.conflicts,
    }), /thay đổi sau khi xem trước/i);
    equal(await library.getVideo(VIDEO), newer);
  }));

test('M1 Đợt 2 responsive: prompt and import preview fit narrow and wide layouts', () =>
  withStudy(async ({ library, open, clipboard }) => {
    const longWord = 'a'.repeat(700);
    const { episodeB } = await loadTwoEpisodes(library, makeSrt(
      ENGLISH.map((text, index) => index >= 2 ? `${text}\n${longWord}` : text),
    ));
    const seeded = await library.createTranslationExport(VIDEO, { episodeId: episodeB, notes: longWord });
    const record = seeded.translationExports.at(-1);
    await library.saveEpisodeTranslations(VIDEO, { episodeId: episodeB,
      rawText: JSON.stringify(payload(record, 1, [line('cue-3', 'à'.repeat(700))])),
    });
    for (const [width, scheme] of [[320, 'light'], [360, 'dark'], [959, 'light'], [960, 'light'],
      [1100, 'light'], [1366, 'light']]) {
      await open(async (page) => {
        const { document: doc } = page;
        const card = doc.getElementById('translation-card');
        const copy = doc.getElementById('copy-translation-prompt');
        const status = doc.getElementById('translation-prompt-status');
        const pastWrites = clipboard.writes.length;
        await waitFor(doc, () => !copy.disabled);
        copy.click();
        await waitFor(doc, () => clipboard.writes.length > pastWrites && /sao chép/i.test(status.textContent));
        const modified = payload(record, 1, [line('cue-3', 'ắ'.repeat(700)), line('cue-4', 'ó'.repeat(700))]);
        const preview = validateInStudy(page, JSON.stringify(modified));
        equal([card.hidden, preview.hidden], [false, false]);
        equal(doc.getElementById('step-translate').open, true);
        doc.getElementById('step-srt').open = true;
        doc.getElementById('translation-prompt-box').open = true;
        doc.getElementById('library-toggle').click();
        equal(page.innerWidth, width);
        equal(page.matchMedia('(prefers-color-scheme: dark)').matches, scheme === 'dark');

        const maxWidth = doc.documentElement.clientWidth;
        expect(Math.max(doc.body.scrollWidth, doc.documentElement.scrollWidth) <= maxWidth,
          `Page overflows a ${width}px ${scheme} viewport`);
        for (const id of ['library-panel', 'srt-status', 'translation-card', 'translation-notes', 'translation-prompt-preview',
          'translation-json-input', 'translation-preview', 'translation-preview-lines', 'translation-conflicts']) {
          const node = doc.getElementById(id);
          const box = node.getBoundingClientRect();
          expect(box.width > 0 && box.left >= 0 && box.right <= maxWidth, `#${id} does not fit at ${width}px`);
          expect(node.tagName === 'TEXTAREA' || node.scrollWidth <= node.clientWidth,
            `#${id} contents overflow at ${width}px`);
        }
      }, { width, scheme });
    }
  }));

test('M1 Đợt 2 study: bounds cue list and translation preview with fixed save actions across 64 cues', async () => {
  const cueIds = Array.from({ length: 64 }, (_, index) => `cue-${index + 1}`);
  const lastCueId = 'cue-64';
  const original = cueIds.map((id) => line(id));
  const revised = cueIds.map((id) => line(id, `Bản mới ${id} ${'ắ'.repeat(75)}`));

  for (const width of [1366, 360]) {
    const viewport = { width, height: 768 };
    await withStudy(async ({ library, open }) => {
      await library.upsertVideo(VIDEO);
      await library.saveVideoSrt(VIDEO, parseSrt(makeSrt(cueIds.map((id) => `English line for ${id}.`))));
      const { activeEpisodeId: episodeId } = await library.saveEpisode(VIDEO, {
        title: 'Tập 64 câu', startCueId: cueIds[0], endCueId: lastCueId,
      });
      const exported = await library.createTranslationExport(VIDEO, { episodeId });
      const record = exported.translationExports.at(-1);
      equal(record.parts.map(({ cueIds: ids }) => ids), [cueIds]);
      const raw = (lines) => JSON.stringify(payload(record, 1, lines));

      await open(async (page) => {
        const { document: doc } = page;
        const byId = (id) => doc.getElementById(id);
        const cues = byId('cue-list');
        const lines = byId('translation-preview-lines');
        const missing = byId('translation-missing-cues');
        const conflicts = byId('translation-conflicts');
        const save = byId('save-translation');
        const overwriteRow = byId('overwrite-confirm-row');
        const confirm = byId('confirm-overwrite');
        const focus = (node) => {
          node.focus();
          equal(doc.activeElement?.id, node.id);
        };
        const checkScrollable = (list, ids) => {
          checkIds(list, ids);
          equal([list.tabIndex, page.getComputedStyle(list).overflowY], [0, 'auto']);
          expect(list.clientHeight > 0 && list.scrollHeight > list.clientHeight,
            `#${list.id} does not have a bounded scroll area at ${width}px`);
          expect(list.scrollWidth <= list.clientWidth, `#${list.id} overflows horizontally at ${width}px`);
          list.scrollTop = list.scrollHeight;
          const box = list.getBoundingClientRect();
          const last = list.lastElementChild.getBoundingClientRect();
          expect(list.scrollTop > 0 && last.top >= box.top && last.bottom <= box.bottom + 1,
            `#${list.id} cannot scroll to ${ids.at(-1)} at ${width}px`);
        };
        const checkSaveActions = (actions) => {
          for (const action of actions) {
            for (const list of [cues, lines, missing, conflicts]) {
              expect(!list.contains(action), `#${action.id} is inside #${list.id}`);
            }
            const box = action.getBoundingClientRect();
            expect(box.height > 0 && box.top >= lines.getBoundingClientRect().bottom,
              `#${action.id} is not visible below the preview at ${width}px`);
          }
        };

        await waitFor(doc, () => !byId('validate-translation').disabled);
        equal([page.innerWidth, page.innerHeight], [width, viewport.height]);
        focus(cues);
        checkScrollable(cues, cueIds);

        validateInStudy(page, raw(original.slice(-1)));
        equal([byId('translation-missing-box').hidden, overwriteRow.hidden, save.disabled], [false, true, false]);
        checkScrollable(missing, cueIds.slice(0, -1));
        checkSaveActions([save]);

        validateInStudy(page, raw(original));
        equal([byId('translation-missing-box').hidden, overwriteRow.hidden], [true, true]);
        await saveInStudy(doc, lastCueId, original.at(-1).vi);

        validateInStudy(page, raw(revised));
        equal([byId('translation-conflict-box').hidden, overwriteRow.hidden, confirm.checked, save.disabled],
          [false, false, false, true]);
        focus(lines);
        checkScrollable(lines, cueIds);
        checkScrollable(conflicts, cueIds);
        checkSaveActions([overwriteRow, save]);
        expect(overwriteRow.getBoundingClientRect().bottom <= save.getBoundingClientRect().top,
          'Overwrite confirmation must be above the save button');

        focus(confirm);
        confirm.click();
        equal(save.disabled, false);
        focus(save);
        await saveInStudy(doc, lastCueId, revised.at(-1).vi);
        equal([overwriteRow.hidden, confirm.checked], [true, false]);
      }, viewport);

      await open(async ({ document: doc }) => {
        await waitFor(doc, () => doc.getElementById('step-translate-summary').textContent === 'Đã dịch 64/64 câu');
        checkIds(doc.getElementById('cue-list'), cueIds);
        equal(cueIds.map((id) => cueTranslation(doc, id)), revised.map(({ vi }) => vi));
      }, viewport);
    });
  }
});

test('M1 Đợt 2 study: restores the missing prompt after leaving a partial preview', () =>
  withStudy(async ({ library, open, clipboard }) => {
    const { episodeA, episodeB } = await loadTwoEpisodes(library);
    const seeded = await library.createTranslationExport(VIDEO, { episodeId: episodeB });
    const v1Export = seeded.translationExports.at(-1);
    const aCues = ['cue-1', 'cue-2'];
    const bCues = ['cue-3', 'cue-4', 'cue-5'];
    const v2Texts = ENGLISH.map((text) => `V2 ${text}`);
    const v3Texts = [...v2Texts];
    v3Texts[3] = 'V3 Episode B has a revised middle cue.';

    const withPage = (action) => open(async (page) => {
      const { document: doc } = page;
      const byId = (id) => doc.getElementById(id);
      const preview = byId('translation-preview');
      const previewCopy = byId('copy-preview-missing');
      const missingCopy = byId('copy-missing-prompt');
      const translateBody = byId('step-translate-body');
      const visible = (node) => node.getClientRects().length > 0;
      const episodeIsActive = ({ title }, cueCount) =>
        getEpisodeButton(doc, title)?.getAttribute('aria-current') === 'true'
        && byId('step-translate-summary').textContent === `Đã dịch 0/${cueCount} câu`;

      const openMissingPreview = (record) => {
        validateInStudy(page, JSON.stringify(payload(record, 1, [line('cue-3'), line('cue-4')])));
        equal([preview.hidden, visible(previewCopy), visible(missingCopy)], [false, true, false]);
        checkIds(byId('translation-missing-cues'), ['cue-5']);
      };
      const checkRestoredPrompt = () => {
        equal([preview.hidden, visible(previewCopy), visible(missingCopy), missingCopy.disabled],
          [true, false, true, false]);
      };
      const copyMissing = async (episodeId, srtVersion, cueIds, texts = ENGLISH) => {
        const writeCount = clipboard.writes.length;
        missingCopy.click();
        await waitFor(doc, () => clipboard.writes.length === writeCount + 1);
        const current = await library.getVideo(VIDEO);
        const record = current.translationExports.at(-1);
        equal([record.episodeId, record.srtVersion, record.parts[0].cueIds], [episodeId, srtVersion, cueIds]);
        equal(current.srt.cues.map(({ text }) => text), texts);
        checkPrompt(clipboard.writes[writeCount], record, record.parts[0], current.srt);
        return record;
      };
      await action({ page, doc, byId, preview, missingCopy, translateBody, visible, episodeIsActive,
        openMissingPreview, checkRestoredPrompt, copyMissing });
    });

    await withPage(async ({ page, doc, byId, episodeIsActive, openMissingPreview, checkRestoredPrompt, copyMissing }) => {
      // A: Validate broken JSON after opening the missing-cue preview.
      await waitFor(doc, () => episodeIsActive(B, bCues.length));
      openMissingPreview(v1Export);
      validateInStudy(page, '{"lines":[}');
      equal(byId('translation-error').hidden, false);
      checkRestoredPrompt();
      await copyMissing(episodeB, 1, bCues);

      // B: Switch from the preview on B to the untranslated episode A.
      openMissingPreview(v1Export);
      byId('step-episode').open = true;
      getEpisodeButton(doc, A.title).click();
      await waitFor(doc, () => episodeIsActive(A, aCues.length));
      checkRestoredPrompt();
      await copyMissing(episodeA, 1, aCues);

      byId('step-episode').open = true;
      getEpisodeButton(doc, B.title).click();
      await waitFor(doc, () => episodeIsActive(B, bCues.length));
      openMissingPreview(v1Export);
    });

    // Changed boundaries lock translation until B's range is saved again.
    await library.saveVideoSrt(VIDEO, parseSrt(makeSrt(v2Texts)));
    await withPage(async ({ page, doc, byId, preview, translateBody, missingCopy, visible,
      openMissingPreview, checkRestoredPrompt, copyMissing }) => {
      await waitFor(doc, () => byId('srt-status').textContent.includes('v2'));
      byId('step-translate').open = true;
      equal([preview.hidden, translateBody.hidden, missingCopy.disabled, visible(missingCopy)],
        [true, true, true, false]);

      byId('step-episode').open = true;
      for (const [id, value] of [['episode-start', B.startCueId], ['episode-end', B.endCueId]]) {
        const select = byId(id);
        select.value = value;
        select.dispatchEvent(new page.Event('change', { bubbles: true }));
      }
      byId('save-episode').click();
      await waitFor(doc, () => !translateBody.hidden);
      checkRestoredPrompt();
      const v2Export = await copyMissing(episodeB, 2, bCues, v2Texts);
      openMissingPreview(v2Export);
    });

    // Matching boundaries keep B active and the prompt uses the revised cue when reopened.
    await library.saveVideoSrt(VIDEO, parseSrt(makeSrt(v3Texts)));
    await withPage(async ({ doc, byId, translateBody, checkRestoredPrompt, copyMissing }) => {
      await waitFor(doc, () => byId('srt-status').textContent.includes('v3'));
      equal(translateBody.hidden, false);
      checkRestoredPrompt();
      await copyMissing(episodeB, 3, bCues, v3Texts);
    });
  }));
