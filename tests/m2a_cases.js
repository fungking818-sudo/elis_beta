import { createLibrary } from '../src/storage/library.js';
import { createLearningView } from '../src/study/learning.js';
import { clampSeekTarget, SUBTITLE_DISPLAY_KEY } from '../src/study/view-controls.js';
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
  const dbName = `elis-m2a-${crypto.randomUUID()}`;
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
    window.setupM0Study = (study) => {
      const openStudyDb = study.indexedDB.open.bind(study.indexedDB);
      Object.defineProperty(study, 'indexedDB', {
        value: { open: (name, version) => openStudyDb(name === 'elis-viewlog' ? `${dbName}-viewlog` : dbName, version) },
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
    const open = (action, options = { width: 1100 }, videoId = VIDEO_A) =>
      withFixturePage(`/study-fixture.html?v=${videoId}&source=popup`, action, options);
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
      await callback({ library, dbName, open, transcript, commands, emitPlayer });
    } finally {
      delete window.setupM0Study;
    }
  });
}

test('Đợt 2a.1: reopening a video with saved subtitles and no episodes creates one full-video episode once, preserves custom and flags stale episodes', () =>
  withStudy(async ({ library, open, emitPlayer }) => {
    // 1. Existing video with SRT and 0 episodes creates one full-video episode on open without duplicating.
    await library.upsertVideo(VIDEO_A);
    await library.saveVideoSrt(VIDEO_A, parseSrt(makeSrt(['Line one.', 'Line two.', 'Line three.'])));
    await open(async (page) => {
      const { document: doc } = page;
      await waitFor(doc, () => !doc.getElementById('learning-modes').hidden && doc.getElementById('player-embed').firstElementChild);
      equal(doc.getElementById('mode-understand').getAttribute('aria-pressed'), 'true');
      emitPlayer(page, { event: 'onReady' });
      emitPlayer(page, { event: 'infoDelivery', info: { currentTime: 2.5, duration: 10, playerState: 1, videoData: { video_id: VIDEO_A } } });
      equal(doc.getElementById('learning-caption').textContent, 'Line one.');
    });
    const afterFirst = await library.getVideo(VIDEO_A);
    equal([afterFirst.episodes.length, afterFirst.episodes[0].title, afterFirst.studyProgress?.mode], [1, 'Toàn bộ video', 'understand']);

    // Reopening does not duplicate the episode, and concurrent onlyIfNoEpisodes writes keep 1 episode.
    await Promise.all([
      library.saveEpisode(VIDEO_A, { title: 'Dup A', startCueId: 'cue-1', endCueId: 'cue-3' }, { onlyIfNoEpisodes: true }),
      library.saveEpisode(VIDEO_A, { title: 'Dup B', startCueId: 'cue-1', endCueId: 'cue-3' }, { onlyIfNoEpisodes: true }),
    ]);
    await open(async ({ document: doc }) => {
      await waitFor(doc, () => !doc.getElementById('learning-modes').hidden);
    });
    equal((await library.getVideo(VIDEO_A)).episodes.length, 1);

    // 2. When subtitles change and invalidate the saved episode, do not auto-create a replacement; prompt to re-select.
    await library.saveVideoSrt(VIDEO_A, parseSrt(makeSrt(['Changed start.', 'Changed end.'])));
    await open(async ({ document: doc }) => {
      await waitFor(doc, () => !doc.getElementById('episode-stale').hidden);
      equal(doc.getElementById('step-episode').open, true);
      equal(doc.getElementById('learning-modes').hidden, true);
    });
    equal((await library.getVideo(VIDEO_A)).episodes.length, 1);

    // 3. Video without subtitles can still open and offer retry/permission.
    await open(async ({ document: doc }) => {
      await waitFor(doc, () => !doc.getElementById('grant-youtube-subtitles').hidden);
      equal(doc.getElementById('player-embed').hidden, false);
    }, { width: 1100 }, VIDEO_B);
  }));

test('Đợt 2a.2: ±5s seek clamps to video bounds, bilingual toggle persists independently and never invents speaker names', () =>
  withStudy(async ({ library, open, emitPlayer, commands }) => {
    equal(clampSeekTarget(2000, -5000, 10000), 0);
    equal(clampSeekTarget(8000, 5000, 10000), 10000);
    equal(clampSeekTarget(5000, -5000, null), 0);

    await library.upsertVideo(VIDEO_A);
    await library.saveVideoSrt(VIDEO_A, parseSrt(makeSrt(['Hello world.', 'Second line.'])));
    await library.saveEpisode(VIDEO_A, { title: 'Toàn bộ video', startCueId: 'cue-1', endCueId: 'cue-2' });
    await library.saveStudyProgress(VIDEO_A, { mode: 'understand' });

    const beforeKey = window.localStorage.getItem(SUBTITLE_DISPLAY_KEY);
    try {
      window.localStorage.removeItem(SUBTITLE_DISPLAY_KEY);
      await open(async (page) => {
        const { document: doc } = page;
        const byId = id => doc.getElementById(id);
        await waitFor(doc, () => !byId('learning-modes').hidden && byId('player-embed').firstElementChild);
        emitPlayer(page, { event: 'onReady' });
        emitPlayer(page, { event: 'infoDelivery', info: { currentTime: 2.5, duration: 6, playerState: 1, videoData: { video_id: VIDEO_A } } });
        equal([byId('watch-bar').hidden, byId('toggle-bilingual').getAttribute('aria-pressed')], [false, 'false']);
        equal([byId('learning-caption').textContent, byId('learning-caption').querySelectorAll('.subtitle-speaker').length], ['Hello world.', 0]);

        // Seek -5s at 2.5s clamps to 0 and locks practice-here until fresh telemetry arrives.
        const fromBack = commands.length;
        byId('seek-back').click();
        equal(commands.slice(fromBack).find(c => c.func === 'seekTo')?.args, [0, true]);
        equal(byId('practice-here').disabled, true);
        // Stale pre-seek telemetry keeps practice-here locked.
        emitPlayer(page, { event: 'infoDelivery', info: { currentTime: 2.6, duration: 6, playerState: 1, videoData: { video_id: VIDEO_A } } });
        equal(byId('practice-here').disabled, true);
        // Fresh telemetry at 2.1s (or 0.2s -> gap) updates state; move to 4.5s to verify +5s clamps to duration 6s.
        emitPlayer(page, { event: 'infoDelivery', info: { currentTime: 0.2, duration: 6, playerState: 1, videoData: { video_id: VIDEO_A } } });
        equal(byId('practice-here').disabled, true); // gap before cue-1
        emitPlayer(page, { event: 'infoDelivery', info: { currentTime: 4.5, duration: 6, playerState: 1, videoData: { video_id: VIDEO_A } } });
        equal(byId('practice-here').disabled, false);

        const fromForward = commands.length;
        byId('seek-forward').click();
        equal(commands.slice(fromForward).find(c => c.func === 'seekTo')?.args, [6, true]);
        equal(byId('practice-here').disabled, true);

        // Toggle bilingual -> persists in localStorage independently of IndexedDB.
        byId('toggle-bilingual').click();
        equal(byId('toggle-bilingual').getAttribute('aria-pressed'), 'true');
        equal(page.localStorage.getItem(SUBTITLE_DISPLAY_KEY), 'bilingual');
      });

      // Reload remembers bilingual preference even without any studyProgress change.
      await open(async (page) => {
        const { document: doc } = page;
        const byId = id => doc.getElementById(id);
        await waitFor(doc, () => !byId('learning-modes').hidden && byId('player-embed').firstElementChild);
        equal(byId('toggle-bilingual').getAttribute('aria-pressed'), 'true');
        emitPlayer(page, { event: 'onReady' });
        emitPlayer(page, { event: 'infoDelivery', info: { currentTime: 2.5, duration: 6, playerState: 1, videoData: { video_id: VIDEO_A } } });
        // Missing Vietnamese still shows English and status without inventing names.
        equal([byId('learning-caption').hidden, byId('learning-caption').querySelector('.caption-en')?.textContent,
          byId('learning-caption').querySelector('.caption-vi'), byId('learning-caption-status').hidden],
          [false, 'Hello world.', null, false]);
      });
    } finally {
      if (beforeKey === null) window.localStorage.removeItem(SUBTITLE_DISPLAY_KEY);
      else window.localStorage.setItem(SUBTITLE_DISPLAY_KEY, beforeKey);
    }
  }));

test('Đợt 2a.3: Luyện đoạn này opens cue 42 while Tiếp tục keeps cue 5, plays one pass then stops, returns to end of 42 and protects video switch', () =>
  withStudy(async ({ library, open, emitPlayer, commands }) => {
    const lines = Array.from({ length: 45 }, (_, i) => i === 40 ? '[Music]' : `Cue number ${i + 1} line.`);
    await library.upsertVideo(VIDEO_A);
    await library.saveVideoSrt(VIDEO_A, parseSrt(makeSrt(lines)));
    const video = await library.saveEpisode(VIDEO_A, { title: 'Tập 45', startCueId: 'cue-1', endCueId: 'cue-45' });
    const episodeId = video.activeEpisodeId;
    await library.saveStudyProgress(VIDEO_A, {
      mode: 'understand', episodeId, srtVersion: 1, dictationCueId: 'cue-5',
    });

    await open(async (page) => {
      const { document: doc } = page;
      const byId = id => doc.getElementById(id);
      await waitFor(doc, () => !byId('learning-modes').hidden && byId('player-embed').firstElementChild);
      emitPlayer(page, { event: 'onReady' });
      const time = (currentTime, playerState = 1, isAd = false) => emitPlayer(page, { event: 'infoDelivery', info: {
        videoData: { video_id: VIDEO_A }, currentTime, duration: 120, playerState, isAd,
      } });

      // Watching cue 42 (startMs = 84000 -> 84s..85.5s).
      // First verify non-spoken cue 41 ([Music] at 82s) and ads disable Luyện đoạn này.
      time(82.5, 1, false);
      equal(byId('practice-here').disabled, true);
      time(84.5, 1, true);
      equal(byId('practice-here').disabled, true);
      time(84.5, 1, false);
      equal(byId('practice-here').disabled, false);

      // Tiếp tục (mode-dictation) opens saved cue 5, NOT cue 42.
      byId('mode-dictation').click();
      equal(byId('learning-position').textContent, '5 / 45');
      byId('mode-understand').click();
      time(11.6, 1, false);

      // Now watch cue 42 and click Luyện đoạn này -> opens drawer at cue 42, hides caption & lookup, plays 1 pass then stops.
      time(84.5, 1, false);
      equal(byId('practice-here').disabled, false);
      const beforePractice = commands.length;
      byId('practice-here').click();
      equal([byId('learning-sidebar').hidden, byId('learning-position').textContent,
        byId('learning-caption').hidden, byId('learning-lookup').hidden],
        [false, '42 / 45', true, true]);
      // Playing state arms with pause -> paused triggers seekTo(84) + playVideo -> crossing 85.5 pauses once.
      equal(commands.slice(beforePractice).some(c => c.func === 'pauseVideo'), true);
      emitPlayer(page, { event: 'onStateChange', info: 2 });
      const playSegmentSeek = commands.slice(beforePractice).find(c => c.func === 'seekTo' && c.args[0] === 84);
      expect(Boolean(playSegmentSeek), 'Luyện đoạn này must seek to start of cue 42');
      time(84.2, 1, false);
      const pausesBeforeEnd = commands.filter(c => c.func === 'pauseVideo').length;
      time(85.6, 1, false);
      equal(commands.filter(c => c.func === 'pauseVideo').length, pausesBeforeEnd + 1);
      emitPlayer(page, { event: 'onStateChange', info: 2 });

      // Typing text and clicking Nghe lại preserves typed text.
      const input = byId('learning-draft');
      input.value = 'Cue number 42';
      input.dispatchEvent(new page.Event('input', { bubbles: true }));
      byId('learning-replay').click();
      equal(input.value, 'Cue number 42');

      // Returning to Xem hiểu resumes from end of cue 42 (85.5s), NOT jumping back to cue 5.
      const beforeReturn = commands.length;
      byId('learning-return-watch').click();
      equal([byId('mode-understand').getAttribute('aria-pressed'), byId('learning-drawer').hidden], ['true', true]);
      const returnSeek = commands.slice(beforeReturn).find(c => c.func === 'seekTo');
      equal(returnSeek?.args, [85.5, true]);
      expect(commands.slice(beforeReturn).some(c => c.func === 'playVideo'), 'Returning to watch must resume playback');
    });

    // Switching videos mid-playback must never pause the newly opened video B.
    const frame = document.createElement('iframe');
    document.body.append(frame);
    try {
      const doc = frame.contentWindow.document;
      doc.body.append(doc.importNode(document.getElementById('study-workspace'), true));
      let pauseCount = 0;
      const stubPlayer = {
        ready: true, isAd: false, playerState: 2, duration: 120,
        hideCaptions() {},
        pause() { pauseCount++; return true; },
        seekTo() { return true; },
        playSegment() { return true; },
      };
      const learning = createLearningView({
        document: doc, player: stubPlayer, saveProgress: async () => {}, selectEpisode: async () => {},
      });
      const srtA = parseSrt(makeSrt(['Alpha one.', 'Alpha two.']));
      const srtB = parseSrt(makeSrt(['Beta one.', 'Beta two.']));
      const epA = { id: 'ep-1', title: 'A', startCueId: 'cue-1', endCueId: 'cue-2', startMs: 2000, endMs: 5500, srtVersion: 1 };
      const epB = { id: 'ep-1', title: 'B', startCueId: 'cue-1', endCueId: 'cue-2', startMs: 2000, endMs: 5500, srtVersion: 1 };
      learning.setContext({ videoId: VIDEO_A, srt: { version: 1, cues: srtA.cues }, episodes: [epA], studyProgress: { mode: 'dictation', episodes: {} } }, epA, srtA.cues);
      doc.getElementById('learning-replay').click();
      const pausesBeforeSwitch = pauseCount;
      learning.setContext({ videoId: VIDEO_B, srt: { version: 1, cues: srtB.cues }, episodes: [epB], studyProgress: { mode: 'understand', episodes: {} } }, epB, srtB.cues);
      equal(pauseCount, pausesBeforeSwitch);
    } finally {
      frame.remove();
    }
  }));

test('Đợt 2a.4: Làm lại clears only current cue without affecting translations or registry, and Escape cancels confirm in fullscreen', () =>
  withStudy(async ({ library, open, emitPlayer }) => {
    await library.upsertVideo(VIDEO_A);
    await library.saveVideoSrt(VIDEO_A, parseSrt(makeSrt(['First sentence.', 'Second sentence.'])));
    const created = await library.saveEpisode(VIDEO_A, { title: 'Tập 1', startCueId: 'cue-1', endCueId: 'cue-2' });
    const episodeId = created.activeEpisodeId;
    const exported = await library.createTranslationExport(VIDEO_A, { episodeId, schemaVersion: 2 });
    await library.saveEpisodeTranslations(VIDEO_A, {
      episodeId,
      rawText: JSON.stringify({
        exportId: exported.translationExports.at(-1).exportId,
        episodeId,
        part: 1,
        characters: { Gumball: { role: 'Main', pronouns: 'tôi/cậu', color: '#A8D5FF' } },
        lines: [
          { id: 'cue-1', vi: 'Gumball: Câu đầu tiên.' },
          { id: 'cue-2', vi: 'Gumball: Câu thứ hai.' },
        ],
      }),
    });
    const beforeTranslations = (await library.getVideo(VIDEO_A)).translations;

    await open(async (page) => {
      const { document: doc } = page;
      const byId = id => doc.getElementById(id);
      await waitFor(doc, () => !byId('learning-modes').hidden && byId('player-embed').firstElementChild);
      const workspace = byId('study-workspace');
      let fsElement = null;
      Object.defineProperties(doc, {
        fullscreenElement: { get: () => fsElement }, fullscreenEnabled: { value: true },
      });
      workspace.requestFullscreen = async () => { fsElement = workspace; doc.dispatchEvent(new page.Event('fullscreenchange')); };
      doc.exitFullscreen = async () => { fsElement = null; doc.dispatchEvent(new page.Event('fullscreenchange')); };
      emitPlayer(page, { event: 'onReady' });
      byId('mode-dictation').click();
      byId('learning-fullscreen').click();
      byId('learning-drawer-toggle').click();

      // Complete cue 1, advance to cue 2.
      const input = byId('learning-draft');
      input.value = 'First sentence.';
      input.dispatchEvent(new page.Event('input', { bubbles: true }));
      input.dispatchEvent(new page.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
      byId('learning-next').click();
      equal([byId('learning-position').textContent, byId('learning-next-label').textContent], ['2 / 2', 'Kết thúc']);

      // Unfinished Kết thúc opens confirm; Escape cancels confirmation WITHOUT exiting fullscreen.
      byId('learning-next').click();
      equal(byId('dictation-confirm').hidden, false);
      byId('dictation-confirm-no').dispatchEvent(new page.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
      equal([byId('dictation-confirm').hidden, doc.fullscreenElement === workspace, byId('learning-position').textContent],
        [true, true, '2 / 2']);

      // Type wrong answer on cue 2, reveal answer, then click Làm lại -> clears only cue 2.
      input.value = 'Wrong text';
      input.dispatchEvent(new page.Event('input', { bubbles: true }));
      input.dispatchEvent(new page.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
      byId('dictation-show-answer').click();
      equal(byId('dictation-answer').hidden, false);
      byId('learning-redo').click();
      equal([input.value, byId('dictation-answer').hidden, byId('dictation-summary').textContent],
        ['', true, '1 làm / 0 bỏ qua / 2']);

      // Confirming Kết thúc on unfinished cue 2 marks cue 2 skipped and returns to Xem hiểu.
      byId('learning-next').click();
      byId('dictation-confirm-yes').click();
      equal([byId('mode-understand').getAttribute('aria-pressed'), byId('watch-bar').hidden], ['true', false]);
      await new Promise(resolve => setTimeout(resolve, 60));
    });

    const after = await library.getVideo(VIDEO_A);
    equal(after.translations, beforeTranslations);
    equal(after.studyProgress.episodes[episodeId].dictation['cue-1'].checkedValue, 'First sentence.');
    equal(after.studyProgress.episodes[episodeId].dictation['cue-2'], { skipped: true });
  }));

test('Đợt 2a vá: forward seek waits for destination, does not mark watched on jump, and keeps continuous playback completion', () =>
  withStudy(async ({ library, open, emitPlayer, commands }) => {
    await library.upsertVideo(VIDEO_A);
    await library.saveVideoSrt(VIDEO_A, parseSrt(makeSrt(['First line.', 'Stale line.', 'Third line.', 'Destination.'])));
    await open(async (page) => {
      const byId = id => page.document.getElementById(id);
      await waitFor(page.document, () => !byId('watch-bar').hidden && byId('player-embed').firstElementChild);
      emitPlayer(page, { event: 'onReady' });
      const time = currentTime => emitPlayer(page, { event: 'infoDelivery', info: {
        currentTime, duration: 30, playerState: 1, videoData: { video_id: VIDEO_A },
      } });

      // 1. Forward seek from 3.2s to 8.2s stays locked on stale 4.3s telemetry and unlocks on 8.2s (cue 4/4).
      time(3.2);
      byId('seek-forward').click();
      equal(commands.filter(c => c.func === 'seekTo').at(-1).args, [8.2, true]);
      equal(byId('practice-here').disabled, true);
      time(4.3);
      equal(byId('practice-here').disabled, true);
      time(8.2);
      equal(byId('practice-here').disabled, false);
      byId('practice-here').click();
      equal(byId('learning-position').textContent, '4 / 4');

      // Return to watch and verify forward seek past episode end (9.5s) does NOT mark watch task done.
      byId('learning-return-watch').click();
      time(9.5);
      time(4.6);
      equal(byId('mode-understand').dataset.taskState, 'active');
      byId('seek-forward').click();
      equal(commands.filter(c => c.func === 'seekTo').at(-1).args, [9.6, true]);
      time(9.6);
      equal(byId('mode-understand').dataset.taskState, 'active');

      // Continuous playback crossing episode end (9.2s -> 9.6s) DOES mark watch task done.
      time(9.2);
      time(9.6);
      equal(byId('mode-understand').dataset.taskState, 'done');
    });
  }));

test('Đợt 2a vá: seek timeout offers retry without using stale position, handles second seek/scrub/video switch, and onlyIfMissing protects concurrent mode', () =>
  withLibrary(async (library) => {
    const srtA = parseSrt(makeSrt(['Alpha one.', 'Alpha two.', 'Alpha three.', 'Alpha four.']));
    const srtB = parseSrt(makeSrt(['Beta one.', 'Beta two.']));
    await library.upsertVideo(VIDEO_A);
    await library.saveVideoSrt(VIDEO_A, srtA);
    const videoA = await library.saveEpisode(VIDEO_A, { title: 'A', startCueId: 'cue-1', endCueId: 'cue-4' });
    // Another tab saves dictation mode first; onlyIfMissing must not overwrite it with understand.
    await library.saveStudyProgress(VIDEO_A, { mode: 'dictation', episodeId: videoA.activeEpisodeId, srtVersion: 1, dictationCueId: 'cue-2' });
    const afterConcurrent = await library.saveStudyProgress(VIDEO_A, { mode: 'understand' }, { onlyIfMissing: true });
    equal(afterConcurrent.studyProgress?.mode, 'dictation');

    const frame = document.createElement('iframe');
    document.body.append(frame);
    try {
      const doc = frame.contentWindow.document;
      doc.body.append(doc.importNode(document.getElementById('study-workspace'), true));
      const seeks = [];
      const stubPlayer = {
        ready: true, isAd: false, playerState: 1, duration: 30,
        hideCaptions() {}, pause() { return true; },
        seekTo(s) { seeks.push(s); return true; },
        playSegment() { return true; },
      };
      const learning = createLearningView({
        document: doc, player: stubPlayer, saveProgress: async () => {}, selectEpisode: async () => {},
        seekTimeoutMs: 40,
      });
      const epA = videoA.episodes[0];
      const epB = { id: 'ep-1', title: 'B', startCueId: 'cue-1', endCueId: 'cue-2', startMs: 2000, endMs: 5500, srtVersion: 1 };
      learning.setContext({ videoId: VIDEO_A, srt: videoA.srt, episodes: [epA], studyProgress: { mode: 'understand', episodes: {} } }, epA, srtA.cues);
      const emit = currentTime => learning.observe({
        type: 'telemetry', currentTime, duration: 30, playerState: 1, videoId: VIDEO_A, isAd: false,
      }, true);
      const byId = id => doc.getElementById(id);

      emit(3.2);
      equal(byId('practice-here').disabled, false);
      byId('seek-forward').click();
      equal([seeks.at(-1), byId('practice-here').disabled, byId('watch-seek-status').hidden], [8.2, true, true]);

      // Timeout expires without iframe confirmation -> shows retry, keeps practice-here locked (does not use stale 3.2s).
      await new Promise(resolve => setTimeout(resolve, 65));
      equal([byId('watch-seek-status').hidden, byId('practice-here').disabled], [false, true]);

      // Retry seeks to 8.2s again and hides timeout banner until confirmed.
      byId('watch-seek-retry').click();
      equal([seeks.at(-1), byId('watch-seek-status').hidden, byId('practice-here').disabled], [8.2, true, true]);
      emit(8.2);
      equal([byId('watch-seek-status').hidden, byId('practice-here').disabled], [true, false]);

      // Rapid double +5s chains target (8.2 -> 13.2 -> 18.2); switching video clears pending seek timer cleanly.
      byId('seek-forward').click();
      byId('seek-forward').click();
      equal(seeks.slice(-2), [13.2, 18.2]);
      learning.setContext({ videoId: VIDEO_B, srt: { version: 1, cues: srtB.cues }, episodes: [epB], studyProgress: { mode: 'understand', episodes: {} } }, epB, srtB.cues);
      await new Promise(resolve => setTimeout(resolve, 65));
      equal(byId('watch-seek-status').hidden, true);
    } finally {
      frame.remove();
    }
  }));

function withSeekHarness(callback, texts = ['First line.', 'Second line.', 'Third line.', 'Destination.']) {
  const frame = document.createElement('iframe');
  document.body.append(frame);
  try {
    const doc = frame.contentWindow.document;
    doc.body.append(doc.importNode(document.getElementById('study-workspace'), true));
    const byId = id => doc.getElementById(id);
    const seeks = [];
    const player = {
      ready: true, isAd: false, playerState: 1, duration: 30,
      hideCaptions() {}, pause() { return true; },
      seekTo(seconds) { seeks.push(seconds); return true; },
      playSegment() { return true; },
    };
    const view = createLearningView({
      document: doc, player, saveProgress: async () => {}, selectEpisode: async () => {}, seekTimeoutMs: 40,
    });
    const srt = parseSrt(makeSrt(texts));
    const last = srt.cues.at(-1);
    const episode = {
      id: 'ep-1', title: 'A', startCueId: 'cue-1', endCueId: last.id,
      startMs: 2000, endMs: last.endMs, srtVersion: 1,
    };
    view.setContext({
      videoId: VIDEO_A, srt: { version: 1, cues: srt.cues }, episodes: [episode],
      studyProgress: { mode: 'understand', episodes: {} },
    }, episode, srt.cues);
    const time = currentTime => view.observe({
      type: 'telemetry', currentTime, duration: 30, playerState: 1, videoId: VIDEO_A, isAd: false,
    }, true);
    return Promise.resolve().then(() => callback({ byId, seeks, time })).finally(() => frame.remove());
  } catch (error) {
    frame.remove();
    throw error;
  }
}

test('Đợt 2a vá 2: reversing a pending seek (+5s then -5s) stays locked on stale 3.2s and earlier 8.2s until return to 3.2s', () =>
  withSeekHarness(({ byId, seeks, time }) => {
    time(3.2);
    byId('seek-forward').click();
    byId('seek-back').click();
    equal(seeks, [8.2, 3.2]);
    // Stale 3.2s before first seek lands stays locked.
    time(3.2);
    equal(byId('practice-here').disabled, true);
    // Earlier 8.2s response stays locked.
    time(8.2);
    equal(byId('practice-here').disabled, true);
    // Confirmed return to 3.2s unlocks and opens cue 1 / 4.
    time(3.2);
    equal(byId('practice-here').disabled, false);
    byId('practice-here').click();
    equal(byId('learning-position').textContent, '1 / 4');
  }));

test('Đợt 2a vá 2: unconfirmed movement after timeout keeps Retry visible and practice-here locked until destination confirms', () =>
  withSeekHarness(async ({ byId, seeks, time }) => {
    time(3.2);
    byId('seek-forward').click();
    equal(seeks, [8.2]);
    await new Promise(resolve => setTimeout(resolve, 65));
    equal([byId('watch-seek-status').hidden, byId('practice-here').disabled], [false, true]);
    // Unconfirmed 6.1s sample after timeout keeps Retry visible and practice-here locked.
    time(6.1);
    equal([byId('watch-seek-status').hidden, byId('practice-here').disabled], [false, true]);
    byId('watch-seek-retry').click();
    equal([seeks.at(-1), byId('watch-seek-status').hidden, byId('practice-here').disabled], [8.2, true, true]);
    time(8.2);
    equal([byId('watch-seek-status').hidden, byId('practice-here').disabled], [true, false]);
  }));

test('Đợt 2a vá 2: double forward seek (+5s twice) ignores intermediate 8.2s and allows continuous play completion', () =>
  withSeekHarness(({ byId, seeks, time }) => {
    time(3.2);
    byId('seek-forward').click();
    byId('seek-forward').click();
    equal(seeks, [8.2, 13.2]);
    time(4.3);
    equal(byId('practice-here').disabled, true);
    time(8.2);
    equal(byId('practice-here').disabled, true);
    time(13.2);
    equal([byId('practice-here').disabled, byId('mode-understand').dataset.taskState], [false, 'active']);
    time(13.6);
    equal(byId('mode-understand').dataset.taskState, 'done');
  }, ['First line.', 'Second line.', 'Third line.', 'Intermediate.', 'Fifth line.', 'Final destination.']));

test('Đợt 2a vá 3: retry recovers on final target (3.3s) after coalesced +5s/-5s while still rejecting late 8.2s', () =>
  withSeekHarness(async ({ byId, seeks, time }) => {
    time(3.2);
    byId('seek-forward').click();
    byId('seek-back').click();
    equal(seeks, [8.2, 3.2]);
    // Player coalesces and only reports 3.2s, then times out.
    time(3.2);
    await new Promise(resolve => setTimeout(resolve, 65));
    equal([byId('watch-seek-status').hidden, byId('practice-here').disabled], [false, true]);
    // Retry re-sends 3.2s; late 8.2s from earlier seek still stays locked; 3.3s confirms and unlocks.
    byId('watch-seek-retry').click();
    equal([seeks.at(-1), byId('watch-seek-status').hidden, byId('practice-here').disabled], [3.2, true, true]);
    time(8.2);
    equal(byId('practice-here').disabled, true);
    time(3.3);
    equal([byId('watch-seek-status').hidden, byId('practice-here').disabled], [true, false]);
    byId('practice-here').click();
    equal(byId('learning-position').textContent, '1 / 4');
  }));
