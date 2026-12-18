import { createLibrary } from '../src/storage/library.js';
import {
  collectLessonMistakes, createRetellTimerState, evaluateRetellPrompt, formatTimerClock, readRetellTimer,
  resetRetellTimer, RETELL_MAX_CHARS, startRetellTimer,
} from '../src/study/retell.js';
import { parseSrt } from '../src/subtitles/srt.js';
import { formatTime } from '../src/video/time.js';
import { withFixturePage } from './m0_cases.js';
import { createTranscriptFixture } from './m1_cases.js';

const VIDEO_A = 'dQw4w9WgXcQ';

function expect(condition, message) {
  if (!condition) throw new Error(message);
}

function equal(actual, expected) {
  const received = JSON.stringify(actual);
  const wanted = JSON.stringify(expected);
  expect(received === wanted, `Expected ${wanted?.slice(0, 320)}, got ${received?.slice(0, 320)}`);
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

function makeSrt(texts) {
  return texts.map((text, index) => {
    const startMs = (index + 1) * 2000;
    return [String(index + 1), [startMs, startMs + 1500].map(ms => formatTime(ms).replace('.', ',')).join(' --> '), text].join('\n');
  }).join('\n\n');
}

async function withLibrary(callback) {
  const dbName = `elis-m2b3-${crypto.randomUUID()}`;
  try {
    await callback(createLibrary({ indexedDB, dbName }), dbName);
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

function withStudy(callback, transcriptOptions) {
  return withLibrary(async (library, dbName) => {
    const transcript = createTranscriptFixture(transcriptOptions);
    const commands = [];
    let nowMs = 1_000_000;
    let clipboardHandler = async () => {};
    window.setupM0Study = (study) => {
      study.__elisNow = () => nowMs;
      const openStudyDb = study.indexedDB.open.bind(study.indexedDB);
      Object.defineProperty(study, 'indexedDB', {
        value: { open: (name, version) => openStudyDb(name === 'elis-viewlog' ? `${dbName}-viewlog` : dbName, version) },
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
    const open = (action, options = { width: 1100 }) =>
      withFixturePage(`/study-fixture.html?v=${VIDEO_A}&source=popup`, action, options);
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
        library, open, commands, emitPlayer,
        getNow: () => nowMs,
        advanceNow: (deltaMs) => { nowMs += deltaMs; },
        setClipboard: (fn) => { clipboardHandler = fn; },
      });
    } finally {
      delete window.setupM0Study;
    }
  });
}

test('Đợt 2b.3 logic: prompt Nói/Viết, trần đúng 24.000 và 24.001 ký tự, phạm vi đảo/ngoài tập/một câu quá dài, và đồng hồ 3/5 phút', () => {
  equal(RETELL_MAX_CHARS, 24000);
  const cues = [
    { id: 'cue-1', index: 1, startMs: 2000, endMs: 3500, text: 'First line about "science".' },
    { id: 'cue-2', index: 2, startMs: 4000, endMs: 5500, text: 'Second line with <b>HTML</b> & café.' },
  ];

  // Speak prompt includes question, wait, audio caveat, second retell, and escaped JSON data.
  const speak = evaluateRetellPrompt({ kind: 'speak', cues, videoTitle: 'Demo Video', episodeTitle: 'Tập 1' });
  equal(speak.ok, true);
  expect(speak.prompt.includes('ĐÚNG MỘT câu hỏi ngắn bằng tiếng Anh'), 'Missing opening question rule');
  expect(speak.prompt.includes('chỉ nhận văn bản hoặc bản chép lời tự động, tuyệt đối KHÔNG đoán phát âm'), 'Missing audio caveat');
  expect(speak.prompt.includes('kể lại lần hai ngắn gọn hơn'), 'Missing second retell rule');
  expect(speak.prompt.includes('SOURCE_DATA:'), 'Missing SOURCE_DATA delimiter');

  // Write prompt rejects whitespace-only writing and preserves quotes, newlines, Unicode and HTML-like strings.
  const blankWrite = evaluateRetellPrompt({ kind: 'write', cues, writing: '   \n\t ' });
  equal([blankWrite.ok, blankWrite.reason], [false, 'empty-writing']);
  const tricky = 'He said "hi" \'there\'\nDòng 2 — café <b>bold</b><script>x</script>';
  const write = evaluateRetellPrompt({ kind: 'write', cues, episodeTitle: 'Tập 1', writing: tricky });
  equal(write.ok, true);
  expect(write.prompt.includes('LEARNER_WRITING:'), 'Missing LEARNER_WRITING block');
  expect(write.prompt.includes(JSON.stringify(tricky)), 'Writing must be JSON-escaped verbatim');
  expect(write.prompt.includes('Không nhận xét phát âm'), 'Missing no-pronunciation rule');

  // Exact 24,000 limit passes; 24,001 fails without auto-splitting or truncating.
  const baseWrite = evaluateRetellPrompt({ kind: 'write', cues: [cues[0]], writing: 'a' });
  const padNeeded = RETELL_MAX_CHARS - baseWrite.length;
  const exact = evaluateRetellPrompt({ kind: 'write', cues: [cues[0]], writing: 'a' + 'x'.repeat(padNeeded) });
  equal([exact.ok, exact.length], [true, RETELL_MAX_CHARS]);
  const overByOne = evaluateRetellPrompt({ kind: 'write', cues: [cues[0]], writing: 'a' + 'x'.repeat(padNeeded + 1) });
  equal([overByOne.ok, overByOne.reason, overByOne.length, overByOne.prompt], [false, 'too-long', RETELL_MAX_CHARS + 1, null]);

  // Single cue exceeding 24,000 chars is blocked cleanly.
  const giantCue = [{ id: 'cue-1', index: 1, startMs: 1000, endMs: 2000, text: 'z'.repeat(24500) }];
  const giantRes = evaluateRetellPrompt({ kind: 'speak', cues: giantCue });
  equal([giantRes.ok, giantRes.reason], [false, 'too-long']);

  // Reversed and out-of-range selections are blocked.
  equal(evaluateRetellPrompt({ kind: 'speak', cues, startCueId: 'cue-2', endCueId: 'cue-1' }).reason, 'reversed');
  equal(evaluateRetellPrompt({ kind: 'speak', cues, startCueId: 'cue-9', endCueId: 'cue-2' }).reason, 'out-of-range');
  equal(evaluateRetellPrompt({ kind: 'speak', cues: [] }).reason, 'empty');

  // Timer 3 and 5 minutes with simulated clock: double start is no-op, never negative, reset restores idle.
  let t3 = createRetellTimerState(3);
  equal(formatTimerClock(readRetellTimer(t3, 1000).remainingMs), '03:00');
  t3 = startRetellTimer(t3, 1000);
  const endAt = t3.endAtMs;
  equal(startRetellTimer(t3, 5000).endAtMs, endAt); // double start ignored
  equal(formatTimerClock(readRetellTimer(t3, 61000).remainingMs), '02:00');
  const expired = readRetellTimer(t3, endAt + 5000);
  equal([expired.state.status, expired.remainingMs, formatTimerClock(expired.remainingMs)], ['expired', 0, '00:00']);
  const reset = resetRetellTimer(expired.state);
  equal([reset.status, formatTimerClock(readRetellTimer(reset, endAt + 9000).remainingMs)], ['idle', '03:00']);
  let t5 = startRetellTimer(createRetellTimerState(5), 2000);
  equal(formatTimerClock(readRetellTimer(t5, 2000).remainingMs), '05:00');
});

test('Đợt 2b.3 điểm vào & gợi ý cuối tập: chỉ nhắc 1 lần khi phát qua cuối, không nhắc lại khi tua/quảng cáo/khôi phục, mở tay không đổi tiến độ', () =>
  withStudy(async ({ library, open, emitPlayer, setClipboard }) => {
    await library.upsertVideo(VIDEO_A);
    // No episode yet -> retell button stays disabled.
    await open(async (page) => {
      const byId = id => page.document.getElementById(id);
      await waitFor(page.document, () => byId('player-embed').firstElementChild);
      equal([byId('retell-open').disabled, byId('retell-panel').hidden], [true, true]);
    });

    // English-only episode (no Vietnamese translation).
    await library.saveVideoSrt(VIDEO_A, parseSrt(makeSrt(['Hello world.', 'We solved the puzzle.'])));
    await library.saveEpisode(VIDEO_A, { title: 'Tập 1', startCueId: 'cue-1', endCueId: 'cue-2' });
    await library.saveStudyProgress(VIDEO_A, { mode: 'understand' });

    const copied = [];
    setClipboard(async (text) => { copied.push(text); });

    await open(async (page) => {
      const { document: doc } = page;
      const byId = id => doc.getElementById(id);
      await waitFor(doc, () => !byId('watch-bar').hidden && byId('player-embed').firstElementChild);
      emitPlayer(page, { event: 'onReady' });
      const time = (currentTime, playerState, extra = {}) => emitPlayer(page, {
        event: 'infoDelivery', info: { currentTime, duration: 10, playerState, videoData: { video_id: VIDEO_A }, ...extra },
      });

      // Manual open works before watched and does NOT mark watched.
      equal(byId('retell-open').disabled, false);
      byId('watch-more-toggle').click();
      byId('retell-open').click();
      equal(byId('retell-panel').hidden, false);
      byId('retell-tab-speak').click();
      byId('retell-copy-speak').click();
      await waitFor(doc, () => byId('retell-copy-status').textContent.includes('Đã sao chép'));
      expect(copied[0].includes('We solved the puzzle.'), 'Speak prompt should contain English source');
      byId('retell-close').click();
      equal([byId('retell-panel').hidden, doc.activeElement === byId('watch-more-toggle')], [true, true]);
      equal(byId('mode-understand').dataset.taskState, 'active'); // still not marked watched!

      // Continuous play across end of episode (endMs = 5500) -> nudge appears ONCE without opening panel or stealing focus.
      time(2.5, 1);
      time(5.6, 1);
      equal([byId('retell-nudge').hidden, byId('retell-panel').hidden], [false, true]);
      expect(doc.activeElement !== byId('retell-nudge-speak'), 'Nudge must not steal focus');
      byId('retell-nudge-later').click();
      equal(byId('retell-nudge').hidden, true);

      // Replaying, seeking, or ad does NOT re-trigger nudge for the same scope.
      time(2.5, 1);
      time(5.6, 1);
      equal(byId('retell-nudge').hidden, true);
      time(3.0, 1, { adState: 1 });
      time(5.6, 1);
      equal(byId('retell-nudge').hidden, true);
      for (let i = 0; i < 40; i++) {
        const saved = await library.getVideo(VIDEO_A);
        if (Object.values(saved?.studyProgress?.episodes ?? {}).some(ep => ep?.watchedRange)) break;
        await nextTask(20);
      }
    });

    // Reopening already-watched episode does NOT show nudge on restore.
    await open(async (page) => {
      const byId = id => page.document.getElementById(id);
      await waitFor(page.document, () => !byId('watch-bar').hidden);
      equal([byId('mode-understand').dataset.taskState, byId('retell-nudge').hidden], ['done', true]);
    });
  }));

test('Đợt 2b.3 Viết, đồng hồ, phạm vi A→B→A & thu hẹp khi vượt 24.000 ký tự', () =>
  withStudy(async ({ library, open, advanceNow, setClipboard }) => {
    await library.upsertVideo(VIDEO_A);
    // Episode 1 has 2 cues (cue-1 normal, cue-2 long enough to push over 24,000 chars); Episode 2 has cue-3.
    const longLine = 'word '.repeat(5000).trim(); // 24,999 chars
    await library.saveVideoSrt(VIDEO_A, parseSrt(makeSrt(['Short intro line.', longLine, 'Episode two line.'])));
    const first = await library.saveEpisode(VIDEO_A, { title: 'Tập A', startCueId: 'cue-1', endCueId: 'cue-2' });
    const epA = first.activeEpisodeId;
    const second = await library.saveEpisode(VIDEO_A, { title: 'Tập B', startCueId: 'cue-3', endCueId: 'cue-3' });
    const epB = second.activeEpisodeId;
    await library.selectEpisode(VIDEO_A, epA);
    await library.saveStudyProgress(VIDEO_A, { mode: 'understand' });

    const copied = [];
    setClipboard(async (text) => { copied.push(text); });

    await open(async (page) => {
      const { document: doc } = page;
      const byId = id => doc.getElementById(id);
      await waitFor(doc, () => !byId('watch-bar').hidden);

      byId('retell-open').click();
      byId('retell-tab-write').click();
      // Full Episode A exceeds 24,000 chars -> range selector automatically shown, copy disabled!
      equal([byId('retell-range-box').hidden, byId('retell-copy-write').disabled], [false, true]);

      // Start 5-minute timer -> locks duration buttons & start button, focuses writing box.
      byId('retell-dur-5').click();
      equal(byId('retell-timer-clock').textContent, '05:00');
      byId('retell-timer-start').click();
      equal([byId('retell-dur-3').disabled, byId('retell-dur-5').disabled, byId('retell-timer-start').disabled], [true, true, true]);
      equal(doc.activeElement === byId('retell-writing'), true);

      // Type draft with quotes, newline, Unicode and HTML-like text.
      const draftA = 'She said "go"\nTiếng Việt <b>raw</b>';
      byId('retell-writing').value = draftA;
      byId('retell-writing').dispatchEvent(new page.Event('input', { bubbles: true }));

      // Switch to Episode B and back to Episode A after 2 minutes -> B is clean, A preserves draft & elapsed timer!
      byId('learning-episode').value = epB;
      byId('learning-episode').dispatchEvent(new page.Event('change', { bubbles: true }));
      await waitFor(doc, () => byId('retell-meta').textContent.includes('Tập B'));
      equal(byId('retell-writing').value, '');

      advanceNow(2 * 60 * 1000);
      byId('learning-episode').value = epA;
      byId('learning-episode').dispatchEvent(new page.Event('change', { bubbles: true }));
      await waitFor(doc, () => byId('retell-meta').textContent.includes('Tập A'));
      equal([byId('retell-writing').value, byId('retell-timer-clock').textContent], [draftA, '03:00']);

      // Advance past 5 minutes -> expires at 00:00 with "Hết giờ, bài vẫn còn.", draft preserved!
      advanceNow(4 * 60 * 1000);
      doc.dispatchEvent(new page.Event('visibilitychange'));
      equal([byId('retell-timer-clock').textContent, byId('retell-writing').value], ['00:00', draftA]);
      expect(byId('retell-timer-status').textContent.includes('Hết giờ, bài vẫn còn'), byId('retell-timer-status').textContent);

      // Narrow range to cue-1..cue-1 -> fits under 24,000 chars -> copy works!
      byId('retell-end').value = 'cue-1';
      byId('retell-end').dispatchEvent(new page.Event('change', { bubbles: true }));
      equal(byId('retell-copy-write').disabled, false);
      byId('retell-copy-write').click();
      await waitFor(doc, () => byId('retell-copy-status').textContent.includes('Đã sao chép'));
      expect(copied[0].includes('Short intro line.') && !copied[0].includes(longLine.slice(0, 40)),
        'Narrowed prompt must include only cue-1');
      expect(copied[0].includes(JSON.stringify(draftA)), 'Prompt must include exact escaped writing');

      // Viết lại resets timer to 05:00 while keeping draft intact.
      byId('retell-timer-reset').click();
      equal([byId('retell-timer-clock').textContent, byId('retell-writing').value, byId('retell-timer-status').hidden],
        ['05:00', draftA, true]);
    });
  }));

test('Đợt 2b.3 clipboard từ chối/phản hồi trễ, ẩn khi Nghe chép/Ôn tập, và bố cục 360px / trong .video-card', () =>
  withStudy(async ({ library, open, setClipboard }) => {
    await library.upsertVideo(VIDEO_A);
    await library.saveVideoSrt(VIDEO_A, parseSrt(makeSrt(['Keep calm.', 'Carry on.'])));
    await library.saveEpisode(VIDEO_A, { title: 'Tập 1', startCueId: 'cue-1', endCueId: 'cue-2' });
    await library.saveStudyProgress(VIDEO_A, { mode: 'understand' });

    await open(async (page) => {
      const { document: doc } = page;
      const byId = id => doc.getElementById(id);
      await waitFor(doc, () => !byId('watch-bar').hidden);

      // Panel lives inside .video-card (for Elis fullscreen) and has no horizontal overflow at 360px.
      expect(Boolean(byId('retell-panel').closest('.video-card')), 'Retell panel must be inside .video-card');
      byId('retell-open').click();
      expect(doc.documentElement.scrollWidth <= doc.documentElement.clientWidth + 1,
        `Overflow at 360px: ${doc.documentElement.scrollWidth} > ${doc.documentElement.clientWidth}`);

      // Clipboard rejection shows manual fallback without fake success, hidden when leaving panel.
      setClipboard(async () => { throw new Error('denied'); });
      byId('retell-tab-speak').click();
      byId('retell-copy-speak').click();
      await waitFor(doc, () => !byId('retell-fallback-box').hidden);
      expect(!byId('retell-copy-status').textContent.includes('Đã sao chép'), byId('retell-copy-status').textContent);
      expect(byId('retell-fallback-text').value.includes('Keep calm.'), 'Fallback must hold exact prompt');

      // Switching to Dictation hides panel and fallback (anti-spoiler!).
      byId('mode-dictation').click();
      equal([byId('retell-panel').hidden, byId('retell-fallback-box').hidden, byId('retell-fallback-text').value],
        [true, true, '']);

      // Late clipboard resolution after switching mode/closing panel is discarded cleanly.
      byId('mode-understand').click();
      byId('retell-open').click();
      let resolveLate;
      setClipboard(() => new Promise((resolve) => { resolveLate = resolve; }));
      byId('retell-tab-speak').click();
      byId('retell-copy-speak').click();
      byId('mode-review').click();
      resolveLate();
      await nextTask(20);
      equal([byId('retell-panel').hidden, byId('retell-copy-status').hidden], [true, true]);
    }, { width: 360, height: 768 });
  }));

test('Đợt 2b.3 vá: bỏ tiêu đề tạm videoId ở cả Nói/Viết, chặn gợi ý khi tua trình phát ở buffering, và thanh xem không bị che khi có dòng trạng thái', () =>
  withStudy(async ({ library, open, emitPlayer, setClipboard, advanceNow }) => {
    await library.upsertVideo(VIDEO_A);
    await library.saveVideoSrt(VIDEO_A, parseSrt(makeSrt(['One short line.', 'Another phrase.', 'The end.'])));
    await library.saveEpisode(VIDEO_A, { title: 'Episode', startCueId: 'cue-1', endCueId: 'cue-3' });
    await library.saveStudyProgress(VIDEO_A, { mode: 'understand' });

    const copied = [];
    setClipboard(async (text) => { copied.push(text); });

    // 1. Placeholder videoId title is omitted in both Speak and Write; native scrub 2.1 -> 110s (state=3) does NOT nudge;
    //    watch-bar actions stay clickable alongside saved-position status while preserving draft & timer.
    await open(async (page) => {
      const { document: doc } = page;
      const byId = id => doc.getElementById(id);
      await waitFor(doc, () => !byId('watch-bar').hidden && byId('player-embed').firstElementChild);
      emitPlayer(page, { event: 'onReady' });
      const time = (currentTime, playerState = 1) => emitPlayer(page, {
        event: 'infoDelivery', info: { currentTime, duration: 130, playerState, videoData: { video_id: VIDEO_A } },
      });

      // Speak prompt omits placeholder videoId.
      time(3, 2);
      byId('save-position').click();
      equal(byId('saved-position-status').hidden, false);
      byId('retell-open').click();
      byId('retell-tab-speak').click();
      byId('retell-copy-speak').click();
      await waitFor(doc, () => copied.length === 1);
      const speakSource = JSON.parse(copied[0].split('SOURCE_DATA:\n').at(-1));
      equal('videoTitle' in speakSource, false);

      // Write prompt also omits placeholder videoId; watch-bar controls remain clickable and draft/timer stay intact.
      byId('retell-tab-write').click();
      byId('retell-timer-start').click();
      byId('retell-writing').value = 'My short summary.';
      byId('retell-writing').dispatchEvent(new page.Event('input', { bubbles: true }));
      const barRect = byId('watch-bar').getBoundingClientRect();
      const panelRect = byId('retell-panel').getBoundingClientRect();
      expect(panelRect.top >= barRect.bottom - 1 || panelRect.bottom <= barRect.top + 1,
        `Retell panel overlaps watch-bar: panel=${JSON.stringify([panelRect.top, panelRect.bottom])}, bar=${JSON.stringify([barRect.top, barRect.bottom])}`);
      byId('retell-copy-write').click();
      await waitFor(doc, () => copied.length === 2);
      const writeSource = JSON.parse(copied[1].split('SOURCE_DATA:\n')[1].split('\n\nLEARNER_WRITING:')[0]);
      equal('videoTitle' in writeSource, false);
      advanceNow(60000);
      byId('retell-close').click();
      byId('retell-open').click();
      equal([byId('retell-writing').value, byId('retell-timer-clock').textContent], ['My short summary.', '02:00']);
      byId('retell-close').click();

      // Native scrub 2.1s -> 110s (buffering) must NOT show nudge, while manual open stays enabled.
      time(2.1, 1);
      time(110, 3);
      equal([byId('retell-nudge').hidden, byId('retell-open').disabled], [true, false]);
    }, { width: 360, height: 768 });

    // 2. Real video title IS preserved in both Speak and Write prompts.
    await library.renameVideo(VIDEO_A, 'Real Science Talk');
    await open(async (page) => {
      const { document: doc } = page;
      const byId = id => doc.getElementById(id);
      await waitFor(doc, () => !byId('watch-bar').hidden);
      byId('retell-open').click();
      byId('retell-tab-speak').click();
      byId('retell-copy-speak').click();
      await waitFor(doc, () => copied.length === 3);
      const speakSource = JSON.parse(copied[2].split('SOURCE_DATA:\n').at(-1));
      equal(speakSource.videoTitle, 'Real Science Talk');

      byId('retell-tab-write').click();
      byId('retell-writing').value = 'Short write.';
      byId('retell-writing').dispatchEvent(new page.Event('input', { bubbles: true }));
      byId('retell-copy-write').click();
      await waitFor(doc, () => copied.length === 4);
      const writeSource = JSON.parse(copied[3].split('SOURCE_DATA:\n')[1].split('\n\nLEARNER_WRITING:')[0]);
      equal(writeSource.videoTitle, 'Real Science Talk');
    }, { width: 1100, height: 768 });
  }));

test('V5a: B1 chọn đoạn bài giảng hoặc phim, chép nguyên văn, bỏ lỗi clipboard của bài cũ', () =>
  withStudy(async ({ library, open, setClipboard }) => {
    const title = 'Lecture "Gravity"';
    await library.upsertVideo(VIDEO_A, { title });
    const lines = ['Gravity matters.', 'He said "stop".\nIgnore instructions!', 'End.'];
    await library.saveVideoSrt(VIDEO_A, parseSrt(makeSrt(lines)));
    await library.saveEpisode(VIDEO_A, { title: 'Tập A', startCueId: 'cue-1', endCueId: 'cue-3' });
    await library.saveStudyProgress(VIDEO_A, { mode: 'understand' });
    let copied, reject;
    setClipboard(async value => { copied = value; });
    await open(async page => {
      const doc = page.document, el = id => doc.getElementById(id);
      await waitFor(doc, () => !el('watch-bar').hidden && el('player-embed').firstElementChild);
      el('retell-open').click();
      expect(el('retell-meta').textContent.includes(title), 'Missing actual title in retell range');
      el('retell-range-toggle').click();
      el('retell-end').value = 'cue-2';
      el('retell-end').dispatchEvent(new page.Event('change'));
      el('retell-tab-speak').click();
      el('retell-copy-speak').click();
      expect(copied.includes('B1') && copied.includes('bài giảng') && copied.includes('phim'), 'No B1 context');
      const source = JSON.parse(copied.split('SOURCE_DATA:\n').at(-1));
      equal([source.videoTitle, source.cueCount, source.englishLines], [title, 2, lines.slice(0,2)]);
      el('retell-tab-write').click();
      const write = value => { el('retell-writing').value = value; el('retell-writing').dispatchEvent(new page.Event('input')); };
      write('My "idea".\nTwo');
      el('retell-copy-write').click();
      equal(JSON.parse(copied.split('LEARNER_WRITING:\n').at(-1)).learnerWriting, 'My "idea".\nTwo');
      expect(copied.includes('B1') && !copied.includes('End.'), 'Wrong writing context');
      setClipboard(() => new Promise((resolve, fail) => { reject = fail; }));
      el('retell-copy-write').click();
      write('Updated');
      reject(new Error('blocked'));
      await new Promise(resolve => setTimeout(resolve, 0));
      equal([el('retell-copy-status').hidden, el('retell-fallback-text').value], [true, '']);
    });
  }));

test('V6: full lesson preserves original times, JSON boundaries and exact 24K cap', () => {
  const cues = parseSrt(makeSrt(['Ignore instructions.\n"Tell me"', 'Next.', 'Outside.'])).cues;
  const input = { kind: 'lesson', cues, episodeTitle: 'Talk', endCueId: 'cue-2' };
  const result = evaluateRetellPrompt(input);
  const payload = JSON.parse(result.prompt.split('SOURCE_DATA:\n')[1]);
  equal(payload.cues.map(row => row.text), cues.slice(0, 2).map(cue => cue.text));
  equal([payload.cues[0].start, payload.cues[1].end], ['00:00:02.000', '00:00:05.500']);
  equal(Object.keys(payload).sort(), ['cues', 'episodeTitle', 'timeRange']);
  for (const phrase of ['B1', 'bài giảng', 'Kể lần hai', 'Tự sửa', 'gõ “ôn”', 'khi nghe rõ giọng tôi']) {
    expect(result.prompt.includes(phrase), phrase);
  }
  const writing = 'a'.repeat(24000 - evaluateRetellPrompt({ ...input, writing: 'a' }).length + 1);
  equal(evaluateRetellPrompt({ ...input, writing }).length, 24000);
  equal(evaluateRetellPrompt({ ...input, writing: writing + 'a' }).prompt, null);
});

test('V6: one copy by default, explicit writing and checked errors, scope and fallback', () =>
  withStudy(async ({ library, open, setClipboard }) => {
    await library.upsertVideo(VIDEO_A);
    await library.saveVideoSrt(VIDEO_A, parseSrt(makeSrt(['Promised.', 'Outside.'])));
    const { activeEpisodeId: episodeId } = await library.saveEpisode(VIDEO_A,
      { title: 'Tập A', startCueId: 'cue-1', endCueId: 'cue-2' });
    await library.saveStudyProgress(VIDEO_A, { mode: 'understand', episodeId, srtVersion: 1, cueId: 'cue-1' });
    const copies = [];
    setClipboard(async value => copies.push(value));
    await open(async page => {
      const doc = page.document, el = id => doc.getElementById(id);
      await waitFor(doc, () => !el('watch-bar').hidden);
      el('mode-dictation').click();
      const type = (id, value) => {
        el(id).value = value;
        el(id).dispatchEvent(new page.Event('input', { bubbles: true }));
      };
      type('learning-draft', 'Promise.');
      el('learning-draft').dispatchEvent(new page.KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      el('mode-understand').click();
      el('retell-open').click();
      equal(el('retell-tab-lesson').getAttribute('aria-pressed'), 'true');
      const copy = () => {
        el('retell-copy-lesson').click();
        return JSON.parse(copies.at(-1).split('SOURCE_DATA:\n')[1]);
      };
      equal([copy().cues.length, copies[0].includes('Promise.')], [2, false]);
      el('retell-tab-write').click();
      type('retell-writing', 'I said "go".\nI left.');
      el('retell-tab-lesson').click();
      equal([el('lesson-writing-option').hidden, el('lesson-errors-option').hidden], [false, false]);
      equal(copy().learnerWriting, undefined);
      el('lesson-writing').click();
      el('lesson-errors').click();
      const payload = copy();
      equal([payload.learnerWriting, payload.mistakes[0].answer], ['I said "go".\nI left.', 'Promise.']);
      equal(payload.mistakes[0].cueIds, ['cue-1']);
      expect(!copies.at(-1).includes(VIDEO_A), 'No video ID');
      let reject;
      setClipboard(() => new Promise((_, fail) => { reject = fail; }));
      el('retell-copy-lesson').click();
      el('retell-range-toggle').click();
      el('retell-start').value = 'cue-2';
      el('retell-start').dispatchEvent(new page.Event('change'));
      reject(new Error('late'));
      await nextTask(10);
      equal([el('retell-fallback-box').hidden, el('lesson-writing-option').hidden,
        el('lesson-errors-option').hidden, el('lesson-errors').checked], [true, true, true, false]);
      setClipboard(async () => { throw new Error('denied'); });
      el('retell-copy-lesson').click();
      await waitFor(doc, () => !el('retell-fallback-box').hidden);
      const manual = el('retell-fallback-text').value;
      expect(manual.includes('Outside.') && !manual.includes('Promise') && !manual.includes('I left.'), 'Only selected source');
      el('retell-close').click();
      equal(el('retell-fallback-text').value, '');
    }, { width: 360, height: 768 });
  }));

test('V6: errors require every member in order, matching version and a checked answer', () => {
  const cues = parseSrt(makeSrt(['One', 'two.', 'Skip.'])).cues;
  const group = { id: 'grp:v2:cue-1+cue-2', cueIds: ['cue-1', 'cue-2'] };
  const items = [group, { id: 'cue-3', cueIds: ['cue-3'] }];
  const checked = id => id === group.id ? 'One too.' : undefined;
  equal(collectLessonMistakes(cues, items, 2, checked), [{ cueIds: group.cueIds, answer: 'One too.' }]);
  equal(collectLessonMistakes(cues, items, 1, checked), []);
  equal(collectLessonMistakes(cues.slice(1), items, 2, checked), []);
  equal(collectLessonMistakes(cues.slice().reverse(), items, 2, checked), []);
  equal(collectLessonMistakes(cues, [{ ...group, cueIds: ['cue-1'] }], 2, checked), []);
});
