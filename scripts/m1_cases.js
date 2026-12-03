import { createLibrary } from '../src/storage/library.js';
import { getBoundaryPreview, getEpisodeCues, validateEpisodeSelection } from '../src/subtitles/episodes.js';
import { parseSrt } from '../src/subtitles/srt.js';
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
    await new Promise((resolve, reject) => {
      const deletion = indexedDB.deleteDatabase(dbName);
      deletion.onsuccess = resolve;
      deletion.onerror = () => reject(deletion.error);
      deletion.onblocked = () => reject(new Error(`Database still open: ${dbName}`));
    });
  }
}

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

function chooseFile(page, name, content) {
  const input = page.document.getElementById('srt-file');
  const transfer = new page.DataTransfer();
  transfer.items.add(new page.File([content], name, { type: 'text/plain' }));
  input.files = transfer.files;
  input.dispatchEvent(new page.Event('change', { bubbles: true }));
}

function changeSelect(page, id, value) {
  const select = page.document.getElementById(id);
  select.value = value;
  select.dispatchEvent(new page.Event('change', { bubbles: true }));
}

/** Exercise the real study module with a fixture DB and a deterministic YouTube bridge. */
function withStudyLibrary(callback) {
  return withLibrary(async (library, { dbName }) => {
    const sent = [];
    const outbound = [];
    let widget;
    window.setupM0Study = (study) => {
      Object.defineProperty(study, 'indexedDB', { value: { open: (_name, version) => indexedDB.open(dbName, version) } });
      study.chrome = { runtime: { sendMessage: async (message) => {
        if (message.type === 'elis:register-study-tab') sent.push([message.videoId, study.location.href, message.pageUrl]);
      } } };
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
    const playerEvent = (page, payload) => {
      const event = new page.Event('message');
      Object.defineProperties(event, {
        origin: { value: 'https://www.youtube.com' }, source: { value: widget }, data: { value: JSON.stringify(payload) },
      });
      page.dispatchEvent(event);
    };
    try {
      await callback({ library, dbName, open, sent, outbound, playerEvent });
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
    await waitFor(doc, () => !doc.querySelector('#srt-file').disabled);
    equal(active(), VIDEO_A);
    equal(doc.querySelector('#video-title').value, VIDEO_A);
    equal((await library.listVideos()).length, 2);
  });
  await open('', async ({ document: doc }) => {
    await waitFor(doc, () => doc.querySelectorAll('#video-library button').length === 2);
  });
}));

test('M1 Study: rejects an oversized SRT before reading it and preserves the saved video', () => withStudyLibrary(async ({ library, open }) => {
  await library.upsertVideo(VIDEO_A);
  await library.saveVideoSrt(VIDEO_A, parseSrt(SAMPLE));
  await library.saveEpisode(VIDEO_A, FIRST);
  await open(`?v=${VIDEO_A}&source=popup`, async (page) => {
    const { document: doc } = page;
    const input = doc.querySelector('#srt-file');
    const error = doc.querySelector('#srt-error');
    await waitFor(doc, () => !input.disabled);
    doc.querySelector('#step-srt').open = true;
    const before = await library.getVideo(VIDEO_A);
    let reads = 0;
    Object.defineProperty(input, 'files', { configurable: true, value: [{
      name: 'too-large.srt',
      size: SRT_SIZE_LIMIT + 1,
      arrayBuffer() {
        reads++;
        throw new Error('must not read');
      },
    }] });
    try {
      input.dispatchEvent(new page.Event('change', { bubbles: true }));
    } finally {
      delete input.files;
    }
    await waitFor(doc, () => !error.hidden && !input.disabled);
    equal(reads, 0);
    equal(error.textContent, SRT_SIZE_ERROR);
    equal(await library.getVideo(VIDEO_A), before);
  });
}));

test('M1 Study: clicking the active library video retries a failed player and leaves a healthy player alone', () => withStudyLibrary(async ({ open, playerEvent }) => {
  await open(`?v=${VIDEO_A}&source=popup`, async (page) => {
    const { document: doc } = page;
    const errorBox = doc.querySelector('#player-error-box');
    const playerFrame = () => doc.querySelector('#player-embed').firstElementChild;
    const clickActive = () => {
      doc.querySelector('#library-toggle').click();
      doc.querySelector('#video-library [aria-current="true"]').click();
    };
    await waitFor(doc, () => playerFrame() && !doc.querySelector('#srt-file').disabled);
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
    await waitFor(doc, () => playerFrame() && playerFrame() !== initialFrame && !doc.querySelector('#srt-file').disabled);
    equal(new URL(page.location.href).searchParams.get('source'), 'library');
  });
}));

test('M1 Study: imports SRT, previews and restores disjoint episodes, replays a cue, and keeps data on bad import', () => withStudyLibrary(async ({ library, open, outbound, playerEvent }) => {
  const query = `?v=${VIDEO_A}&source=popup`;
  const cueIds = (doc) => [...doc.querySelectorAll('#cue-list li')].map((item) => item.dataset.cueId);
  await open(query, async (page) => {
    const { document: doc } = page;
    const status = doc.querySelector('#srt-status');
    const buttons = () => [...doc.querySelectorAll('#episode-list button strong')].map(({ textContent }) => textContent);
    await waitFor(doc, () => !doc.querySelector('#srt-file').disabled);
    chooseFile(page, 'english.srt', '\uFEFF' + SAMPLE.replaceAll('\n', '\r\n'));
    await waitFor(doc, () => status.textContent.includes('v1'));
    equal(status.textContent, 'english.srt · v1 · 5 câu · 01:12:03.000');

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

    const before = await library.getVideo(VIDEO_A);
    doc.querySelector('#step-srt').open = true;
    chooseFile(page, 'bad.srt', '\n1\nmalformed\nText');
    const error = doc.querySelector('#srt-error');
    await waitFor(doc, () => !error.hidden);
    equal(error.getAttribute('role'), 'alert');
    equal(error.textContent.includes('khối 1, dòng 3'), true);
    equal(doc.querySelector('#srt-file').value, '');
    equal(await library.getVideo(VIDEO_A), before);
    equal(cueIds(doc), ['cue-4', 'cue-5']);

    chooseFile(page, 'replacement.srt', SAMPLE);
    await waitFor(doc, () => status.textContent.includes('v2'));
    equal(cueIds(doc), ['cue-4', 'cue-5']);
    equal(doc.querySelector('#srt-error').hidden, true);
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
      await waitFor(doc, () => !doc.querySelector('#srt-file').disabled);
      const player = doc.querySelector('.video-card').getBoundingClientRect();
      const step = doc.querySelector('#step-srt').getBoundingClientRect();
      equal(step.left > player.right, width >= 960);
      if (width < 960) equal(step.top > player.bottom, true);
      if (width === 1366) {
        const paste = doc.querySelector('#srt-paste').getBoundingClientRect();
        const save = doc.querySelector('#save-pasted-srt').getBoundingClientRect();
        equal(paste.height > 0 && save.height > 0 && save.bottom <= page.innerHeight, true);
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

test('M1 Study: persists an edited video title and ignores a file read superseded by a video switch', () => withStudyLibrary(async ({ library, open }) => {
  await library.upsertVideo(VIDEO_B);
  await open(`?v=${VIDEO_A}&source=popup`, async (page) => {
    const { document: doc } = page;
    const input = doc.querySelector('#srt-file');
    const title = doc.querySelector('#video-title');
    await waitFor(doc, () => !input.disabled);
    doc.querySelector('#library-toggle').click();
    title.value = 'My video';
    doc.querySelector('#video-title-form').requestSubmit();
    await waitFor(doc, () => doc.querySelector('#video-library [aria-current="true"] strong').textContent === 'My video');

    let finishReading;
    const read = new Promise((resolve) => { finishReading = resolve; });
    Object.defineProperty(input, 'files', { configurable: true, value: [
      { name: 'delayed.srt', arrayBuffer: () => read },
    ] });
    input.dispatchEvent(new page.Event('change', { bubbles: true }));
    delete input.files;
    doc.querySelector(`[data-video-id="${VIDEO_B}"]`).click();
    finishReading(new TextEncoder().encode(SAMPLE).buffer);
    await waitFor(doc, () => !input.disabled);
    equal(doc.querySelector('#video-title').value, VIDEO_B);
    equal((await library.getVideo(VIDEO_B)).srt, null);
    equal((await library.getVideo(VIDEO_A)).srt, null);
  });
  await open(`?v=${VIDEO_A}&source=popup`, async ({ document: doc }) => {
    await waitFor(doc, () => !doc.querySelector('#srt-file').disabled);
    equal(doc.querySelector('#video-title').value, 'My video');
  });
}));
