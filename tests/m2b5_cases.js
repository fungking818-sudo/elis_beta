import { createLibrary } from '../src/storage/library.js';
import { createViewlogStorage } from '../src/storage/viewlog.js';
import { localDateKey } from '../src/study/review.js';
import {
  aggregateViewlogDay, buildDailySummaryPrompt, createViewlogTracker, formatDurationVi,
  mergeViewlogDayBatch, splitIntervalByLocalDay,
} from '../src/study/viewlog.js';
import { parseSrt } from '../src/subtitles/srt.js';
import { formatTime } from '../src/video/time.js';
import { withFixturePage } from './m0_cases.js';
import { createTranscriptFixture } from './m1_cases.js';

const VIDEO_A = 'dQw4w9WgXcQ';
const VIDEO_B = 'M7lc1UVf-VE';

function expect(condition, message) {
  if (!condition) throw new Error(message);
}

function equal(actual, expected) {
  const received = JSON.stringify(actual);
  const wanted = JSON.stringify(expected);
  expect(received === wanted, `Expected ${wanted?.slice(0, 340)}, got ${received?.slice(0, 340)}`);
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
    }, 3000);
    observer.observe(doc.documentElement, { attributes: true, childList: true, subtree: true, characterData: true });
  });
}

function makeSrt(texts) {
  return texts.map((text, index) => {
    const startMs = (index + 1) * 2000;
    return [String(index + 1), [startMs, startMs + 1500].map(ms => formatTime(ms).replace('.', ',')).join(' --> '), text].join('\n');
  }).join('\n\n');
}

async function deleteDb(name) {
  await new Promise((resolve, reject) => {
    const req = indexedDB.deleteDatabase(name);
    // A final readonly transaction may still be closing after its get() succeeds.
    // The same delete request completes once it closes. Still fail on a leaked handle.
    let timer;
    req.onsuccess = () => { clearTimeout(timer); resolve(); };
    req.onerror = () => { clearTimeout(timer); reject(req.error); };
    req.onblocked = () => {
      timer = setTimeout(() => reject(new Error(`Database still open: ${name}`)), 3000);
    };
  });
}

async function withViewlogEnv(callback, { breakViewlog = false } = {}) {
  const baseName = `elis-m2b5-${crypto.randomUUID()}`;
  const studyDbName = baseName;
  const viewlogDbName = `${baseName}-viewlog`;
  const library = createLibrary({ indexedDB, dbName: studyDbName });
  const viewlogStorage = createViewlogStorage({ indexedDB, dbName: viewlogDbName });
  const transcript = createTranscriptFixture();
  const commands = [];
  let nowMs = new Date(2026, 11, 13, 10, 0, 0, 0).getTime();
  let clipboardHandler = async () => {};
  let failViewlog = breakViewlog;

  window.setupM0Study = (study) => {
    study.__elisNow = () => nowMs;
    const openNative = study.indexedDB.open.bind(study.indexedDB);
    Object.defineProperty(study, 'indexedDB', {
      value: {
        open: (name, version) => {
          if (name === 'elis-viewlog') {
            if (failViewlog) throw new Error('Simulated viewlog DB failure');
            return openNative(viewlogDbName, version);
          }
          return openNative(studyDbName, version);
        },
      },
    });
    Object.defineProperty(study.navigator, 'clipboard', {
      configurable: true,
      value: { writeText: (text) => clipboardHandler(text) },
    });
    study.chrome = { ...transcript.chrome, runtime: { sendMessage: async () => {} } };
    const { document } = study;
    const createElement = document.createElement.bind(document);
    document.createElement = (tag, options) => {
      const element = createElement(tag === 'iframe' ? 'div' : tag, options);
      if (tag === 'iframe') Object.defineProperty(element, 'contentWindow', {
        value: { postMessage(data) { commands.push(JSON.parse(data)); } },
      });
      return element;
    };
  };

  const open = (action, options = { width: 1100, videoId: VIDEO_A }) =>
    withFixturePage(`/study-fixture.html?v=${options.videoId ?? VIDEO_A}&source=popup`, action, options);

  function emitPlayer(page, data) {
    const event = new page.Event('message');
    Object.defineProperties(event, {
      origin: { value: 'https://www.youtube.com' },
      source: { value: page.document.querySelector('#player-embed').firstElementChild.contentWindow },
      data: { value: JSON.stringify(data) },
    });
    page.dispatchEvent(event);
  }

  try {
    await callback({
      library,
      viewlogStorage,
      viewlogDbName,
      open,
      commands,
      emitPlayer,
      getNow: () => nowMs,
      setNow: (ms) => { nowMs = ms; },
      advanceNow: (deltaMs) => { nowMs += deltaMs; },
      setClipboard: (fn) => { clipboardHandler = fn; },
      setFailViewlog: (flag) => { failViewlog = flag; },
    });
  } finally {
    delete window.setupM0Study;
    await deleteDb(studyDbName);
    await deleteDb(viewlogDbName);
  }
}

test('Đợt 2b.5 logic đo thời gian: phát 120s + nghỉ 90s + gõ, ẩn 5 phút, tua/2x/quảng cáo/chờ tải/nhầm video/ngủ và tách qua nửa đêm', async () => {
  const dbName = `elis-m2b5-logic-${crypto.randomUUID()}`;
  const storage = createViewlogStorage({ indexedDB, dbName });
  try {
    // 1. Play 120s without clicks, pause 90s -> 180s & 1 idle timeout; typing resumes only from 210s.
    const day1Base = new Date(2026, 11, 13, 9, 0, 0, 0).getTime();
    const day1Key = localDateKey(new Date(day1Base));
    let now = day1Base;
    const t1 = createViewlogTracker({
      tabId: 'tab-1',
      getNow: () => now,
      onBatchReady: (b) => storage.writeDayBatches(b),
    });
    t1.setContext({ activity: 'understand', sourceKey: 'v1/ep1' }, now);
    for (let s = 0; s <= 120; s += 10) {
      now = day1Base + s * 1000;
      t1.observePlayer({ matchesVideo: true, isAd: false, seekPending: false, playerState: 1 }, now);
    }
    t1.observePlayer({ matchesVideo: true, isAd: false, seekPending: false, playerState: 2 }, now); // pause at 120s
    for (let s = 130; s <= 210; s += 10) {
      now = day1Base + s * 1000; // awake heartbeats every 10s during 90s pause -> clamps grace at 180s
      t1.tick(now);
    }
    await t1.flush(now);
    let sum = await storage.getDaySummary(day1Key);
    equal([sum.totalMs, sum.byActivityMs.understand, sum.idleTimeouts], [180_000, 180_000, 1]);

    // Typing at 210s counts ONLY from 210s onward (15s to 225s -> 195s total, still 1 idle timeout).
    t1.setContext({ activity: 'dictation', sourceKey: 'v1/ep1' }, now);
    t1.recordInteraction(now);
    now = day1Base + 225 * 1000;
    await t1.flush(now);
    sum = await storage.getDaySummary(day1Key);
    equal([sum.totalMs, sum.byActivityMs.understand, sum.byActivityMs.dictation, sum.idleTimeouts], [195_000, 180_000, 15_000, 1]);

    // 2. Play 20s then hide 5 minutes -> return without new telemetry/interaction -> still 20s & 1 tab leave.
    const day2Base = new Date(2026, 11, 12, 9, 0, 0, 0).getTime();
    const day2Key = localDateKey(new Date(day2Base));
    now = day2Base;
    const t2 = createViewlogTracker({
      tabId: 'tab-2',
      getNow: () => now,
      onBatchReady: (b) => storage.writeDayBatches(b),
    });
    t2.setContext({ activity: 'understand', sourceKey: 'v1/ep1' }, now);
    t2.observePlayer({ matchesVideo: true, isAd: false, seekPending: false, playerState: 1 }, now);
    now += 10_000;
    t2.observePlayer({ matchesVideo: true, isAd: false, seekPending: false, playerState: 1 }, now);
    now += 10_000;
    t2.observePlayer({ matchesVideo: true, isAd: false, seekPending: false, playerState: 1 }, now);
    t2.setVisible(false, now); // hide at 20s
    t2.setVisible(false, now); // duplicate pagehide right after visibilitychange must NOT double-count!
    now += 5 * 60 * 1000; // hidden 5 minutes
    t2.setVisible(true, now); // return without telemetry or interaction
    now += 30_000;
    await t2.flush(now);
    const sum2 = await storage.getDaySummary(day2Key);
    equal([sum2.totalMs, sum2.tabLeaves], [20_000, 1]);

    // 3. 2x speed (30s real = 30s), seekPending, ad, buffering, wrong video, and sleep gap (120s no heartbeat).
    const day3Base = new Date(2026, 11, 11, 9, 0, 0, 0).getTime();
    const day3Key = localDateKey(new Date(day3Base));
    now = day3Base;
    const t3 = createViewlogTracker({
      tabId: 'tab-3',
      getNow: () => now,
      onBatchReady: (b) => storage.writeDayBatches(b),
    });
    t3.setContext({ activity: 'understand', sourceKey: 'v1/ep1' }, now);
    for (let s = 0; s <= 30; s += 10) {
      now = day3Base + s * 1000; // 30s real time even if video ran at 2x
      t3.observePlayer({ matchesVideo: true, isAd: false, seekPending: false, playerState: 1 }, now);
    }
    // Seek pending for 10s -> 0s added.
    t3.observePlayer({ matchesVideo: true, isAd: false, seekPending: true, playerState: 1 }, now);
    now += 10_000;
    // Ad for 20s -> 0s added.
    t3.observePlayer({ matchesVideo: true, isAd: true, seekPending: false, playerState: 1 }, now);
    now += 20_000;
    // Buffering for 15s -> 0s added.
    t3.observePlayer({ matchesVideo: true, isAd: false, seekPending: false, playerState: 3 }, now);
    now += 15_000;
    // Wrong video for 15s -> 0s added.
    t3.observePlayer({ matchesVideo: false, isAd: false, seekPending: false, playerState: 1 }, now);
    now += 15_000;
    // Resume playing briefly then simulate 120s machine sleep without heartbeat -> sleep gap NOT credited!
    t3.observePlayer({ matchesVideo: true, isAd: false, seekPending: false, playerState: 1 }, now);
    now += 120_000;
    t3.tick(now);
    await t3.flush(now);
    const sum3 = await storage.getDaySummary(day3Key);
    equal(sum3.totalMs, 30_000);

    // 4. Midnight split: 23:59:50 -> 00:00:20 local time -> 10s previous day, 20s next day.
    const lateStart = new Date(2026, 11, 9, 23, 59, 50, 0).getTime();
    const parts = splitIntervalByLocalDay(lateStart, lateStart + 30_000);
    equal(parts.map(p => [p.day, p.endMs - p.startMs]), [['2026-12-09', 10_000], ['2026-12-10', 20_000]]);
    equal([formatDurationVi(0), formatDurationVi(45_000), formatDurationVi(90_000)], ['0 giây', '45 giây', '1 phút 30 giây']);
  } finally {
    await deleteDb(dbName);
  }
});

test('Đợt 2b.5 hai cửa sổ, ghi đảo thứ tự, gửi lại cùng lô & đóng cưỡng bức cửa sổ B', async () => {
  const dbName = `elis-m2b5-multi-${crypto.randomUUID()}`;
  const storageA = createViewlogStorage({ indexedDB, dbName });
  const storageB = createViewlogStorage({ indexedDB, dbName });
  try {
    const base = new Date(2026, 11, 13, 14, 0, 0, 0).getTime();
    const day = localDateKey(new Date(base));
    /** @type {Map<string, any> | null} */
    let capturedBatchB = null;

    // Tab A watches 0..90s (priorityMs = 0), Tab B dictates 30..60s (priorityMs = 30s) then hides at 60s.
    let nowA = base;
    let nowB = base + 30_000;
    const tabA = createViewlogTracker({
      tabId: 'tab-A',
      getNow: () => nowA,
      onBatchReady: (b) => storageA.writeDayBatches(b),
    });
    const tabB = createViewlogTracker({
      tabId: 'tab-B',
      getNow: () => nowB,
      onBatchReady: async (b) => {
        capturedBatchB = b;
        await storageB.writeDayBatches(b);
      },
    });

    // Tab B writes FIRST (out of order) with awake heartbeats and hides at 60s!
    tabB.setContext({ activity: 'dictation', sourceKey: 'v1/ep1' }, base + 30_000);
    tabB.recordInteraction(base + 30_000);
    for (let s = 35; s < 60; s += 5) {
      nowB = base + s * 1000;
      tabB.tick(nowB);
    }
    nowB = base + 60_000;
    tabB.setVisible(false, nowB);
    await tabB.flush(nowB);

    // Retry writing the exact same Tab B batch -> idempotent (zero duplicate count!).
    await storageB.writeDayBatches(capturedBatchB);

    // Tab A writes AFTER Tab B (0..90s).
    tabA.setContext({ activity: 'understand', sourceKey: 'v1/ep1' }, base);
    for (let s = 0; s <= 90; s += 10) {
      nowA = base + s * 1000;
      tabA.observePlayer({ matchesVideo: true, isAd: false, seekPending: false, playerState: 1 }, nowA);
    }
    await tabA.flush(nowA);

    const summary = await storageA.getDaySummary(day);
    equal([summary.totalMs, summary.byActivityMs.understand, summary.byActivityMs.dictation, summary.tabLeaves],
      [90_000, 60_000, 30_000, 0]);

    // Tab B is forcibly closed without further flushes -> Tab A keeps writing 90..110s cleanly, B's batch stays intact!
    nowA = base + 100_000;
    tabA.observePlayer({ matchesVideo: true, isAd: false, seekPending: false, playerState: 1 }, nowA);
    nowA = base + 110_000;
    tabA.observePlayer({ matchesVideo: true, isAd: false, seekPending: false, playerState: 1 }, nowA);
    await tabA.flush(nowA);

    const afterCrash = await storageA.getDaySummary(day);
    equal([afterCrash.totalMs, afterCrash.byActivityMs.understand, afterCrash.byActivityMs.dictation],
      [110_000, 80_000, 30_000]);
  } finally {
    await deleteDb(dbName);
  }
});

test('Đợt 2b.5 chuyển chế độ/bảng, câu kiểm tra & 💡/👁, hai buổi sau tải lại, và không đổi lịch ôn', () =>
  withViewlogEnv(async ({ library, viewlogStorage, open, emitPlayer, getNow, advanceNow }) => {
    await library.upsertVideo(VIDEO_A);
    await library.saveVideoSrt(VIDEO_A, parseSrt(makeSrt(['Leave it alone.', 'Hold on tight.'])));
    const epA = (await library.saveEpisode(VIDEO_A, { title: 'Tập 1', startCueId: 'cue-1', endCueId: 'cue-2' })).activeEpisodeId;
    await library.saveStudyProgress(VIDEO_A, { mode: 'understand' });

    await library.upsertVideo(VIDEO_B);
    await library.saveVideoSrt(VIDEO_B, parseSrt(makeSrt(['Second video line.'])));
    await library.saveEpisode(VIDEO_B, { title: 'Tập B', startCueId: 'cue-1', endCueId: 'cue-1' });
    await library.saveStudyProgress(VIDEO_B, { mode: 'understand' });

    const today = localDateKey(new Date(getNow()));

    // Morning session: Xem hiểu -> Nghe chép (wrong + 2 💡 + 1 👁 + fix + complete 💡 ignored + skip cue-2) -> Ôn tập -> Kể lại -> Note.
    await open(async (page) => {
      const { document: doc } = page;
      const byId = id => doc.getElementById(id);
      await waitFor(doc, () => !byId('watch-bar').hidden && byId('player-embed').firstElementChild);
      emitPlayer(page, { event: 'onReady' });
      const time = (currentTime, playerState = 1) => emitPlayer(page, {
        event: 'infoDelivery', info: { currentTime, duration: 40, playerState, videoData: { video_id: VIDEO_A } },
      });

      // 10s Xem hiểu
      time(2.2, 1);
      advanceNow(10_000);
      time(12.2, 1);

      // Switch to Nghe chép: 10s dictation + cue-1 wrong Enter, 2 💡, 1 👁, correct Enter, extra 💡 on complete (ignored!), skip cue-2 (ignored!).
      byId('mode-dictation').click();
      byId('learning-drawer-toggle').click();
      const input = byId('learning-draft');
      const enter = (text) => {
        input.value = text;
        input.dispatchEvent(new page.Event('input', { bubbles: true }));
        input.dispatchEvent(new page.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
      };
      enter('Leave it there.');
      byId('dictation-hint-letter').click(); // 💡 #1 (word #3 'a____')
      byId('dictation-hint-letter').click(); // 💡 #2 (word #3 'al___')
      byId('dictation-hint-word').click();   // 👁 #1 (word #3 'alone')
      advanceNow(10_000);
      enter('Leave it alone.');
      byId('dictation-hint-letter').click(); // already complete -> MUST NOT increment hints!
      // Skip cue-2 (skip does not count as checked cue).
      byId('learning-next').click();
      byId('learning-next').click();
      byId('dictation-confirm-yes').click();

      // Switch to Ôn tập -> review cue-1 (counted separately in reviewCues!).
      byId('mode-review').click();
      byId('review-ready-input').click();
      advanceNow(5_000);
      enter('Leave it alone.');

      // Return to Xem hiểu -> Kể lại (speak 5s, write 5s) -> Sổ Note (5s).
      byId('mode-understand').click();
      byId('retell-open').click();
      advanceNow(5_000);
      byId('retell-tab-write').click();
      byId('retell-writing').value = 'Summary text';
      byId('retell-writing').dispatchEvent(new page.Event('input', { bubbles: true }));
      advanceNow(5_000);
      byId('notes-open').click();
      await waitFor(doc, () => !byId('notes-panel').hidden);
      advanceNow(5_000);

      // Open Nhật ký học -> flushes latest data without pausing or altering mode/drafts!
      byId('viewlog-toggle').click();
      await waitFor(doc, () => !byId('viewlog-metrics').hidden);
      equal([byId('mode-understand').getAttribute('aria-pressed'), byId('notes-panel').hidden], ['true', false]);
      for (let i = 0; i < 40; i++) {
        const s = await library.getVideo(VIDEO_A);
        if (s?.studyProgress?.episodes?.[epA]?.review?.cards?.['cue-1']?.intervalDays === 3) break;
        await nextTask(20);
      }
    });

    // Afternoon session on VIDEO_B (after reload): 10s Xem hiểu adds onto morning session!
    advanceNow(3 * 60 * 60 * 1000);
    await open(async (page) => {
      const { document: doc } = page;
      const byId = id => doc.getElementById(id);
      await waitFor(doc, () => !byId('watch-bar').hidden && byId('player-embed').firstElementChild);
      emitPlayer(page, { event: 'onReady' });
      const time = (currentTime, playerState = 1) => emitPlayer(page, {
        event: 'infoDelivery', info: { currentTime, duration: 40, playerState, videoData: { video_id: VIDEO_B } },
      });
      time(2.2, 1);
      advanceNow(10_000);
      time(12.2, 1);
      byId('viewlog-toggle').click();
      await waitFor(doc, () => !byId('viewlog-metrics').hidden);
      equal([byId('viewlog-dictation-count').textContent, byId('viewlog-review-count').textContent], ['1', '1']);
      const bars = [...doc.querySelectorAll('#viewlog-activities progress')];
      equal(bars.length, 6);
      equal(bars.reduce((sum, bar) => sum + bar.value, 0), bars[0].max);
      equal([byId('viewlog-detail').open, byId('viewlog-reflection').open], [false, false]);
      const panel = byId('viewlog-panel');
      expect(panel.scrollWidth <= panel.clientWidth, 'Daily totals must fit the narrow panel');
    }, { width: 360, videoId: VIDEO_B });

    const sum = await viewlogStorage.getDaySummary(today);
    equal([sum.dictationCues, sum.reviewCues, sum.letterHints, sum.wordHints], [1, 1, 2, 1]);
    expect(sum.byActivityMs.understand >= 20_000, `Expected >=20s understand, got ${sum.byActivityMs.understand}`);
    expect(sum.byActivityMs.dictation >= 10_000, `Expected >=10s dictation, got ${sum.byActivityMs.dictation}`);
    expect(sum.byActivityMs.review >= 5_000, `Expected >=5s review, got ${sum.byActivityMs.review}`);
    expect(sum.byActivityMs.retell_speak >= 5_000, `Expected >=5s retell_speak, got ${sum.byActivityMs.retell_speak}`);
    expect(sum.byActivityMs.retell_write >= 5_000, `Expected >=5s retell_write, got ${sum.byActivityMs.retell_write}`);
    expect(sum.byActivityMs.notes >= 5_000, `Expected >=5s notes, got ${sum.byActivityMs.notes}`);
    // Review SRS schedule in elis-study untouched by Viewlog.
    const savedA = await library.getVideo(VIDEO_A);
    equal(savedA.studyProgress.episodes[epA].review.cards['cue-1'].intervalDays, 3);
  }));

test('Đợt 2b.5 giao diện 360px, đổi ngày giữ nháp riêng, clipboard từ chối/escape JSON, và lỗi DB nhật ký không hỏng học/dữ liệu cũ', () =>
  withViewlogEnv(async ({ library, open, emitPlayer, getNow, setClipboard, setFailViewlog }) => {
    await library.upsertVideo(VIDEO_A);
    await library.saveVideoSrt(VIDEO_A, parseSrt(makeSrt(['Secret answer line.', 'Second line.'])));
    const ep = (await library.saveEpisode(VIDEO_A, { title: 'Tập 1', startCueId: 'cue-1', endCueId: 'cue-2' })).activeEpisodeId;
    await library.saveNote(VIDEO_A, { episodeId: ep, srtVersion: 1, cueId: 'cue-1', phrase: 'secret answer' });
    await library.saveStudyProgress(VIDEO_A, {
      mode: 'dictation', episodeId: ep, srtVersion: 1, dictationCueId: 'cue-1',
      reviewUpdate: { cueId: 'cue-1', starred: true },
    });

    const today = localDateKey(new Date(getNow()));

    // 1. 360px layout, fast date switching keeps per-day note isolated, clipboard success/rejection & JSON escaping.
    await open(async (page) => {
      const { document: doc } = page;
      const byId = id => doc.getElementById(id);
      await waitFor(doc, () => !byId('learning-modes').hidden);

      byId('viewlog-toggle').click();
      await waitFor(doc, () => !byId('viewlog-panel').hidden && !byId('viewlog-empty').hidden);
      expect(doc.documentElement.scrollWidth <= doc.documentElement.clientWidth + 1,
        `Overflow at 360px: ${doc.documentElement.scrollWidth} > ${doc.documentElement.clientWidth}`);
      // Empty day shows "Chưa có hoạt động." and does NOT leak dictation answer!
      equal(byId('viewlog-empty').hidden, false);
      expect(!byId('viewlog-panel').textContent.includes('Secret answer'), 'Viewlog must not leak dictation answers');

      // Per-day note stays isolated when switching days.
      const trickyNote = 'Đoạn nhanh "nuốt âm"\nChiều nói 10p bên ngoài <b>raw</b>';
      byId('viewlog-reflection').querySelector('summary').click();
      expect(byId('viewlog-note').getBoundingClientRect().width > 0, 'Open daily note');
      byId('viewlog-note').value = trickyNote;
      byId('viewlog-note').dispatchEvent(new page.Event('input', { bubbles: true }));
      byId('viewlog-prev-day').click();
      equal(byId('viewlog-note').value, '');
      byId('viewlog-today').click();
      equal(byId('viewlog-note').value, trickyNote);
      await waitFor(doc, () => !byId('viewlog-copy').disabled);

      // Copy succeeds with escaped JSON and zero internal IDs or cue text.
      const copied = [];
      setClipboard(async (text) => { copied.push(text); });
      byId('viewlog-copy').click();
      await waitFor(doc, () => byId('viewlog-copy-status').textContent.includes(today));
      expect(copied[0].includes(JSON.stringify(trickyNote)), 'Note must be JSON-escaped verbatim');
      expect(!copied[0].includes(VIDEO_A) && !copied[0].includes('Secret answer'),
        'Prompt must never include videoId or cue text');
      expect(copied[0].includes('Không tự chấm band điểm'), 'Prompt must forbid band scoring');

      // Clipboard rejection shows manual fallback without fake success.
      setClipboard(async () => { throw new Error('denied'); });
      byId('viewlog-copy').click();
      await waitFor(doc, () => !byId('viewlog-fallback-box').hidden);
      expect(!byId('viewlog-copy-status').textContent.includes('Đã sao chép'), byId('viewlog-copy-status').textContent);
      expect(byId('viewlog-fallback-text').value.includes(`"date": "${today}"`), 'Fallback must hold exact prompt');
    }, { width: 360, height: 768 });

    // 2. Broken Viewlog DB: learning, dictation grading, progress saving, review, and Notes all keep working;
    //    Viewlog reports real error instead of fake zeros!
    setFailViewlog(true);
    await open(async (page) => {
      const { document: doc } = page;
      const byId = id => doc.getElementById(id);
      await waitFor(doc, () => !byId('learning-modes').hidden && byId('player-embed').firstElementChild);
      emitPlayer(page, { event: 'onReady' });
      byId('viewlog-toggle').click();
      await waitFor(doc, () => !byId('viewlog-error').hidden);
      equal([byId('viewlog-empty').hidden, byId('viewlog-metrics').hidden, byId('viewlog-copy').disabled], [true, true, true]);

      // Dictation grading & saving still work despite broken Viewlog DB!
      byId('learning-drawer-toggle').click();
      const input = byId('learning-draft');
      input.value = 'Secret answer line.';
      input.dispatchEvent(new page.Event('input', { bubbles: true }));
      input.dispatchEvent(new page.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
      await waitFor(doc, () => byId('dictation-status').textContent.includes('Khớp'));
      for (let i = 0; i < 40; i++) {
        const s = await library.getVideo(VIDEO_A);
        if (s?.studyProgress?.episodes?.[ep]?.dictation?.['cue-1']?.lastResult?.complete === true) break;
        await nextTask(20);
      }
    }, { width: 1100, height: 768 });

    const preserved = await library.getVideo(VIDEO_A);
    equal(preserved.studyProgress.episodes[ep].dictation['cue-1'].lastResult.complete, true);
    equal(preserved.studyProgress.episodes[ep].review.cards['cue-1'].starred, true);
    equal(Object.keys(preserved.notes).length, 1);
  }));

test('Vá 2b.5: ngủ khi tạm dừng, quảng cáo/lệch video/thiếu xác nhận, phát thụ động không cướp ưu tiên, bấm lặp gợi ý và ẩn số cũ khi đổi ngày', async () => {
  // Part A: Pure tracker + arbiter regression for the 4 logic cases in 9.43.
  const start = new Date(2026, 11, 13, 10, 0, 0, 0).getTime();
  const day = localDateKey(new Date(start));
  const playing = { matchesVideo: true, isAd: false, seekPending: false, playerState: 1, isTelemetry: true };

  async function runScenario(exercise) {
    let row;
    function makeTab(tabId, activity) {
      const tracker = createViewlogTracker({
        tabId,
        getNow: () => start,
        onBatchReady: async (batches) => {
          const batch = batches.get(day);
          if (batch) row = mergeViewlogDayBatch(row, day, batch);
        },
      });
      tracker.setContext({ activity, sourceKey: 'video/episode/1' }, start);
      return tracker;
    }
    return exercise(makeTab, () => aggregateViewlogDay(row, day));
  }

  // 1a. Sleep while paused after typing: 5s evidence kept, 120s sleep NOT credited, no auto-resume on wake.
  const sleepTypingMs = await runScenario(async (tab, summary) => {
    const tracker = tab('A', 'dictation');
    tracker.recordInteraction(start);
    tracker.tick(start + 5_000);
    tracker.tick(start + 125_000);
    tracker.tick(start + 130_000);
    await tracker.flush(start + 130_000);
    return [summary().totalMs, summary().idleTimeouts];
  });
  equal(sleepTypingMs, [5_000, 0]);

  // 1b. Sleep while paused after playback: 10s play + pause + 5s awake + 120s sleep -> 15s kept.
  const sleepPausedMs = await runScenario(async (tab, summary) => {
    const tracker = tab('A', 'understand');
    tracker.observePlayer(playing, start);
    tracker.observePlayer(playing, start + 10_000);
    tracker.observePlayer({ ...playing, playerState: 2 }, start + 10_000);
    tracker.tick(start + 15_000);
    tracker.tick(start + 135_000);
    await tracker.flush(start + 135_000);
    return summary().totalMs;
  });
  equal(sleepPausedMs, 15_000);

  // 2. Ad, wrong source, unconfirmed playback signal, and resetPlayback.
  for (const signal of [{ isAd: true }, { matchesVideo: false }]) {
    const blockedMs = await runScenario(async (tab, summary) => {
      const tracker = tab('A', 'dictation');
      tracker.observePlayer({ ...playing, ...signal }, start);
      tracker.recordInteraction(start + 1_000);
      tracker.tick(start + 6_000);
      // Unconfirmed state=1 must neither clear block nor start playback clock.
      tracker.observePlayer({ ...playing, videoConfirmed: false }, start + 7_000);
      tracker.recordInteraction(start + 8_000);
      tracker.tick(start + 12_000);
      // Confirmed valid source restores eligibility, and resetPlayback stops playback immediately.
      tracker.observePlayer(playing, start + 12_000);
      tracker.observePlayer(playing, start + 15_000);
      tracker.resetPlayback(start + 15_000);
      tracker.tick(start + 20_000);
      await tracker.flush(start + 20_000);
      return summary().totalMs;
    });
    equal(blockedMs, 3_000);
  }

  // 3. Passive playback in B cannot steal time from explicit learner interaction in A.
  const passiveVsActive = await runScenario(async (tab, summary) => {
    const a = tab('A', 'dictation');
    const b = tab('B', 'understand');
    a.recordInteraction(start);
    b.observePlayer(playing, start + 5_000);
    await a.flush(start + 10_000);
    await b.flush(start + 10_000);
    const res = summary();
    return [res.totalMs, res.byActivityMs.dictation, res.byActivityMs.understand];
  });
  equal(passiveVsActive, [10_000, 10_000, 0]);

  // Part B: UI integration for repeat hints and synchronous hiding on day switch.
  await withViewlogEnv(async ({ library, viewlogStorage, open, emitPlayer, getNow, advanceNow }) => {
    await library.upsertVideo(VIDEO_A);
    await library.saveVideoSrt(VIDEO_A, parseSrt(makeSrt(['Leave it alone.'])));
    await library.saveEpisode(VIDEO_A, { title: 'Hints & Day Switch', startCueId: 'cue-1', endCueId: 'cue-1' });
    await library.saveStudyProgress(VIDEO_A, { mode: 'understand' });

    await open(async (page) => {
      const doc = page.document;
      const el = (id) => doc.getElementById(id);
      await waitFor(doc, () => !el('watch-bar').hidden && el('player-embed').firstElementChild);
      emitPlayer(page, { event: 'onReady' });

      // Unconfirmed state=1 before any video_id telemetry must not start playback clock.
      emitPlayer(page, { event: 'onStateChange', info: 1 });
      advanceNow(5_000);
      await viewlogStorage.getDaySummary(localDateKey(new Date(getNow())));

      // Confirmed telemetry starts session; repeat 👁 twice then 💡 once on already-revealed 'it' -> [1, 0].
      emitPlayer(page, {
        event: 'infoDelivery',
        info: { currentTime: 2.2, duration: 40, playerState: 1, videoData: { video_id: VIDEO_A } },
      });
      el('mode-dictation').click();
      el('learning-drawer-toggle').click();
      const input = el('learning-draft');
      input.value = 'Leave is alone.';
      input.dispatchEvent(new page.Event('input', { bubbles: true }));
      el('dictation-hint-word').click();
      el('dictation-hint-word').click();
      el('dictation-hint-letter').click();

      el('viewlog-toggle').click();
      await waitFor(doc, () => !el('viewlog-metrics').hidden);
      const todayKey = localDateKey(new Date(getNow()));
      const summary = await viewlogStorage.getDaySummary(todayKey);
      equal([summary.wordHints, summary.letterHints], [1, 0]);

      // Day switch synchronously hides stale metrics/status and disables copy until target day loads.
      el('viewlog-prev-day').click();
      expect(el('viewlog-date').value !== todayKey, 'Date must switch immediately');
      equal([el('viewlog-metrics').hidden, el('viewlog-copy').disabled], [true, true]);
      await waitFor(doc, () => !el('viewlog-empty').hidden && !el('viewlog-copy').disabled);
    });
  });
});
