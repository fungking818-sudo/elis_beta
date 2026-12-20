import { createLibrary } from '../src/storage/library.js';
import { buildDictationGroups, findDictationItem, isValidDictationKey, parseDictationGroupId } from '../src/study/dictation-groups.js';
import { createFrameControls } from '../src/study/frame-controls.js';
import { createPopoverMenu } from '../src/study/popover.js';
import { createLearningView, resolveWatchCaptionCue } from '../src/study/learning.js';
import { clampSeekTarget, SUBTITLE_DISPLAY_KEY } from '../src/study/view-controls.js';
import { parseSrt } from '../src/subtitles/srt.js';
import { YOUTUBE_TRANSCRIPT_LABEL } from '../src/subtitles/youtube.js';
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
    function emitPlayer(page, data, origin = 'https://www.youtube.com') {
      const event = new page.Event('message');
      Object.defineProperties(event, {
        origin: { value: origin },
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
    equal([afterFirst.episodes.length, afterFirst.episodes[0].title, afterFirst.studyProgress?.mode], [1, 'Full video', 'understand']);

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
    await library.saveEpisode(VIDEO_A, { title: 'Full video', startCueId: 'cue-1', endCueId: 'cue-2' });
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
        equal([byId('seek-back'), byId('seek-forward')], [null, null]);
        equal([byId('learning-caption').textContent, byId('learning-caption').querySelectorAll('.subtitle-speaker').length], ['Hello world.', 0]);

        // Native YouTube seek updates caption and practice-here target cleanly without -5s/+5s buttons.
        emitPlayer(page, { event: 'infoDelivery', info: { currentTime: 0.2, duration: 6, playerState: 1, videoData: { video_id: VIDEO_A } } });
        equal(byId('practice-here').disabled, true); // gap before cue-1
        emitPlayer(page, { event: 'infoDelivery', info: { currentTime: 4.5, duration: 6, playerState: 1, videoData: { video_id: VIDEO_A } } });
        equal([byId('practice-here').disabled, byId('learning-caption').textContent], [false, 'Second line.']);

        // Switch Vietsub / Engsub / Song ngữ -> persists in localStorage independently of IndexedDB.
        byId('subtitle-mode-vi').click();
        equal([byId('subtitle-mode-vi').getAttribute('aria-pressed'), byId('subtitle-mode-en').getAttribute('aria-pressed'),
          byId('toggle-bilingual').getAttribute('aria-pressed'), page.localStorage.getItem(SUBTITLE_DISPLAY_KEY),
          byId('learning-caption').hidden, byId('learning-caption-status').hidden],
          ['true', 'false', 'false', 'vi', true, false]);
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

test('V2.2: direct bilingual restores hidden captions in either language without opening More', () =>
  withStudy(async ({ library, open, emitPlayer, commands }) => {
    await library.upsertVideo(VIDEO_A);
    await library.saveVideoSrt(VIDEO_A, parseSrt(makeSrt(['Hello.', 'Bye.'])));
    await library.saveEpisode(VIDEO_A, { title: 'Film', startCueId: 'cue-1', endCueId: 'cue-2' });
    await library.saveStudyProgress(VIDEO_A, { mode: 'understand' });
    const previous = window.localStorage.getItem(SUBTITLE_DISPLAY_KEY);
    try {
      window.localStorage.removeItem(SUBTITLE_DISPLAY_KEY);
      await open(async page => {
        const el = id => page.document.getElementById(id);
        await waitFor(page.document, () => !el('watch-bar').hidden && el('player-embed').firstElementChild);
        emitPlayer(page, { event: 'onReady' });
        emitPlayer(page, { event: 'infoDelivery', info: { currentTime: 2.4, playerState: 2, videoData: { video_id: VIDEO_A } } });
        const button = el('toggle-bilingual');
        const count = commands.length;
        for (const active of ['false', 'true']) {
          equal(button.getAttribute('aria-pressed'), active);
          el('toggle-caption-visibility').click();
          equal(el('learning-caption').hidden, true);
          button.click();
          equal([button.getAttribute('aria-pressed'), el('learning-caption').hidden,
            el('learning-caption').textContent, el('learning-caption-status').hidden,
            el('watch-more-menu').hidden], ['true', false, 'Hello.', false, true]);
        }
        el('subtitle-mode-en').click();
        equal([button.getAttribute('aria-pressed'), el('subtitle-mode-en').getAttribute('aria-pressed'),
          el('learning-caption-status').hidden], ['false', 'true', true]);
        equal(commands.length, count);
      });
    } finally {
      if (previous === null) window.localStorage.removeItem(SUBTITLE_DISPLAY_KEY);
      else window.localStorage.setItem(SUBTITLE_DISPLAY_KEY, previous);
    }
  }));

test('V2.2: fullscreen keeps one centered handle in dictation, review and without subtitles', () =>
  withStudy(async ({ library, open, emitPlayer }) => {
    await library.upsertVideo(VIDEO_A);
    await library.saveVideoSrt(VIDEO_A, parseSrt(makeSrt(['Hello.', 'Bye.'])));
    await library.saveEpisode(VIDEO_A, { title: 'Film', startCueId: 'cue-1', endCueId: 'cue-2' });
    await library.saveStudyProgress(VIDEO_A, { mode: 'understand' });
    for (const videoId of [VIDEO_A, VIDEO_B]) {
      await open(async page => {
        const doc = page.document;
        const el = id => doc.getElementById(id);
        await waitFor(doc, () => el('player-embed').firstElementChild && (videoId === VIDEO_A
          ? !el('watch-bar').hidden : !el('grant-youtube-subtitles').hidden));
        const frame = el('player-embed').firstElementChild;
        const workspace = el('study-workspace');
        const exit = el('learning-fullscreen');
        const handle = el('frame-actions-handle');
        const panel = el('learning-frame-actions');
        const bar = el('watch-bar');
        const host = exit.parentElement;
        let active = null;
        Object.defineProperties(doc, { fullscreenElement: { get: () => active }, fullscreenEnabled: { value: true } });
        const change = node => { active = node; doc.dispatchEvent(new page.Event('fullscreenchange')); };
        workspace.requestFullscreen = async () => change(workspace);
        doc.exitFullscreen = async () => change(null);
        emitPlayer(page, { event: 'onReady' });
        exit.click();
        const checkPanel = () => {
          equal([active === workspace, handle.hidden, exit.parentElement === panel,
            el('fullscreen-controls-toggle').parentElement === panel, bar.hidden], [true, false, true, true, true]);
          equal([...handle.parentElement.children].filter(b => !b.hidden).length, 1);
          equal(el('player-embed').firstElementChild === frame, true);
        };
        if (videoId === VIDEO_A) {
          equal(el('practice-here').nextElementSibling === el('subtitle-mode-group'), true);
          equal([el('subtitle-mode-vi'), el('subtitle-mode-en'), el('toggle-bilingual')]
            .every(btn => el('subtitle-mode-group').contains(btn)), true);
          for (const mode of ['dictation', 'review']) {
            el('mode-' + mode).click();
            checkPanel();
            if (mode === 'dictation') {
              el('learning-drawer-toggle').click();
              checkPanel();
              el('learning-drawer-toggle').click();
            }
            el('learning-drawer-toggle').focus();
            doc.dispatchEvent(new page.KeyboardEvent('keydown', { key: 'Tab', bubbles: true }));
            handle.focus();
            expect(!panel.inert, `Keyboard opens ${mode} actions from ${doc.activeElement.id}`);
            exit.focus();
            exit.dispatchEvent(new page.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
            equal([active === workspace, panel.inert, doc.activeElement === handle], [true, true, true]);
            el('practice-return').click();
            equal([exit.parentElement === bar, bar.hidden], [true, false]);
          }
        } else checkPanel();
        handle.dispatchEvent(new page.PointerEvent('pointerenter', { pointerType: 'mouse' }));
        exit.click();
        equal([active, exit.parentElement === host, handle.hidden], [null, true, true]);
      }, { width: 360, height: 768 }, videoId);
    }
  }));

test('V2: leave seeking to YouTube and gate practice on the current line', () =>
  withStudy(async ({ library, open, emitPlayer, commands }) => {
    for (const fileName of ['movie.srt', YOUTUBE_TRANSCRIPT_LABEL]) {
      await library.upsertVideo(VIDEO_A);
      const video = await library.saveVideoSrt(VIDEO_A, parseSrt(makeSrt(['First.', '[Music]', 'Last.'])), { fileName });
      if (!video.episodes.length) await library.saveEpisode(VIDEO_A, { title: 'Replay', startCueId: 'cue-1', endCueId: 'cue-3' });
      await library.saveStudyProgress(VIDEO_A, { mode: 'understand' });
      const before = await library.getVideo(VIDEO_A);
      await open(async page => {
        const el = id => page.document.getElementById(id);
        await waitFor(page.document, () => !el('watch-bar').hidden && el('player-embed').firstElementChild);
        equal(el('watch-replay'), null);
        const practice = el('practice-here');
        expect(practice.disabled, 'Wait for a confirmed line');
        emitPlayer(page, { event: 'onReady' });
        const time = (currentTime, playerState = 1, isAd = false, video_id = VIDEO_A) =>
          emitPlayer(page, { event: 'infoDelivery', info: { videoData: { video_id }, currentTime, duration: 20, playerState, isAd } });
        time(2.9, 2);
        equal(practice.disabled, false);
        const start = commands.length;
        // Same 300 ms into the caption gap, including YouTube's 500 ms offset.
        time(fileName === YOUTUBE_TRANSCRIPT_LABEL ? 4.3 : 3.8);
        equal([practice.disabled, el('learning-sidebar').hidden], [true, true]);
        time(4.6);
        equal(practice.disabled, true);
        time(6.5, 1, true);
        equal([practice.disabled, el('save-position').disabled], [true, true]);
        time(6.9);
        equal(practice.disabled, false);
        equal(commands.slice(start).filter(c => ['seekTo', 'playVideo', 'pauseVideo'].includes(c.func)), []);
        time(7.5, 0);
        equal([practice.disabled, el('watch-bar').hidden], [true, false]);
        // Another video invalidates the player until it is reopened.
        time(6.5, 1, false, VIDEO_B);
        equal([practice.disabled, el('save-position').disabled], [true, true]);
      });
      const after = await library.getVideo(VIDEO_A);
      equal([after.studyProgress, after.notes], [before.studyProgress, before.notes]);
    }
  }));

test('V2: bookmark stays direct in both modes and back returns to the same film frame', () =>
  withStudy(async ({ library, open, emitPlayer }) => {
    await library.upsertVideo(VIDEO_A);
    await library.saveVideoSrt(VIDEO_A, parseSrt(makeSrt(['Hello.', 'Bye.'])));
    await library.saveEpisode(VIDEO_A, { title: 'Study', startCueId: 'cue-1', endCueId: 'cue-2' });
    await library.saveStudyProgress(VIDEO_A, { mode: 'understand' });
    await open(async page => {
      const el = id => page.document.getElementById(id);
      await waitFor(page.document, () => !el('watch-bar').hidden && el('player-embed').firstElementChild);
      const original = el('player-embed').firstElementChild;
      emitPlayer(page, { event: 'onReady' });
      emitPlayer(page, { event: 'infoDelivery', info: { videoData: { video_id: VIDEO_A }, currentTime: 2.5, playerState: 2 } });
      const visibleSaves = () => ['save-position','sidebar-save-position'].filter(id => {
        const b = el(id), r = b.getBoundingClientRect();
        return !b.closest('[inert]') && !b.disabled && b.tabIndex >= 0 && r.width >= 44 && r.height >= 44
          && b.contains(page.document.elementFromPoint(r.left + r.width/2, r.top + r.height/2));
      });
      equal(visibleSaves(), ['save-position']);
      el('practice-here').click();
      equal(visibleSaves(), ['sidebar-save-position']);
      el('learning-drawer-toggle').click();
      equal(visibleSaves(), []);
      el('learning-drawer-toggle').click();
      el('practice-return').click();
      equal([el('watch-bar').hidden, el('player-embed').firstElementChild === original], [false, true]);
    }, { width: 1366, height: 768 });
  }));

test('V3a: delayed saves report only the latest request and never follow an episode or video switch', async () => {
  const frame = document.createElement('iframe');
  document.body.append(frame);
  try {
    const doc = frame.contentWindow.document;
    doc.body.append(doc.importNode(document.getElementById('study-workspace'), true));
    const el = id => doc.getElementById(id);
    const writes = [];
    const learning = createLearningView({
      document: doc, player: { ready: true, isAd: false, playerState: 2, hideCaptions() {} },
      saveProgress: (videoId, payload) => new Promise(resolve => writes.push(() => resolve({
        videoId, studyProgress: { savedPosition: { ...payload.savedPosition, savedAt: Date.now() } },
      }))), selectEpisode: async () => {},
    });
    const { cues } = parseSrt(makeSrt(['First.', 'Second.']));
    const context = (videoId, id) => {
      const ep = { id, title: id, startCueId: 'cue-1', endCueId: 'cue-2', startMs: 2000, endMs: 5500, srtVersion: 1 };
      learning.setContext({ videoId, srt: { version: 1, cues }, episodes: [ep],
        studyProgress: { mode: 'understand', episodes: {} } }, ep, cues);
    };
    const press = currentTime => {
      learning.observe({type: 'telemetry', currentTime, playerState: 2, videoId: VIDEO_A, isAd: false}, true);
      el('save-position').click();
    };
    const status = el('saved-position-status');
    const tick = () => new Promise(resolve => setTimeout(resolve, 0));
    context(VIDEO_A, 'ep-1');
    press(2.25);
    await tick();
    press(4.2);
    writes.shift()();
    await tick();
    expect(!status.textContent.includes('Saved'), 'Old write reported success');
    writes.shift()();
    await tick();
    expect(status.textContent.includes('00:04') && el('restore-position').textContent.includes('00:04'), status.textContent);
    for (const [id, ep] of [[VIDEO_A, 'ep-2'], [VIDEO_B, 'ep-1']]) {
      press(2.3);
      await tick();
      context(id, ep);
      writes.shift()();
      await tick();
      equal([status.hidden, el('restore-position').hidden], [true, true]);
    }
  } finally { frame.remove(); }
});

test('V3a: return from review to a quick practice group without losing the sequential position', () =>
  withStudy(async ({ library, open, emitPlayer }) => {
    await library.upsertVideo(VIDEO_A);
    await library.saveVideoSrt(VIDEO_A, parseSrt(makeSrt(['Start here.', "I don't know", 'what to say.', 'Review me.'])), { fileName: YOUTUBE_TRANSCRIPT_LABEL });
    const { activeEpisodeId: episodeId } = await library.saveEpisode(VIDEO_A, { title: 'Groups', startCueId: 'cue-1', endCueId: 'cue-4' });
    await library.saveStudyProgress(VIDEO_A, { mode: 'understand', episodeId, srtVersion: 1, dictationCueId: 'cue-1',
      reviewUpdate: { cueId: 'cue-4', starred: true } });
    await open(async page => {
      const el = id => page.document.getElementById(id);
      await waitFor(page.document, () => !el('watch-bar').hidden && el('player-embed').firstElementChild);
      emitPlayer(page, { event: 'onReady' });
      emitPlayer(page, { event: 'infoDelivery', info: { videoData: { video_id: VIDEO_A }, currentTime: 6.7, duration: 20, playerState: 2 } });
      el('practice-here').click();
      equal(el('learning-position').textContent, '2 / 3');
      el('learning-draft').value = 'I dont know';
      el('learning-draft').dispatchEvent(new page.Event('input', { bubbles: true }));
      el('mode-review').click();
      equal(el('learning-position').textContent, '1 / 1');
      el('mode-dictation').click();
      equal([el('learning-position').textContent, el('learning-draft').value], ['2 / 3', 'I dont know']);
      el('mode-understand').click();
      el('mode-dictation').click();
      equal(el('learning-position').textContent, '1 / 3');
      equal(el('learning-draft').value, '');
      for (let i = 0; i < 60; i++) {
        const saved = (await library.getVideo(VIDEO_A)).studyProgress;
        const progress = saved.episodes[episodeId];
        if (saved.mode === 'dictation' && progress.dictation?.['grp:v1:cue-2+cue-3']?.value === 'I dont know') {
          equal(progress.dictationCueId, 'cue-1');
          return;
        }
        await new Promise(resolve => setTimeout(resolve, 20));
      }
      throw new Error('Missing unsent group draft');
    });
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

      // Returning to Xem hiểu via mode-understand resumes from end of cue 42 (85.5s), NOT jumping back to cue 5.
      equal(byId('learning-return-watch'), null);
      const beforeReturn = commands.length;
      byId('mode-understand').click();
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

      // Unfinished Sau on cue 1 opens confirm; Escape cancels confirmation WITHOUT exiting fullscreen.
      byId('learning-next').click();
      equal(byId('dictation-confirm').hidden, false);
      byId('dictation-confirm-no').dispatchEvent(new page.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
      equal([byId('dictation-confirm').hidden, doc.fullscreenElement === workspace, byId('learning-position').textContent],
        [true, true, '1 / 2']);

      // Complete cue 1, advance to cue 2.
      const input = byId('learning-draft');
      input.value = 'First sentence.';
      input.dispatchEvent(new page.Event('input', { bubbles: true }));
      input.dispatchEvent(new page.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
      byId('learning-next').click();
      equal([byId('learning-position').textContent, byId('learning-next-label').textContent], ['2 / 2', 'Finish']);

      // Type wrong answer on cue 2, reveal answer, then confirm Xóa bài làm đoạn này -> clears only cue 2.
      input.value = 'Wrong text';
      input.dispatchEvent(new page.Event('input', { bubbles: true }));
      input.dispatchEvent(new page.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
      byId('dictation-show-answer').click();
      equal(byId('dictation-answer').hidden, false);
      byId('sidebar-more-toggle').click();
      byId('learning-redo').click();
      equal(byId('dictation-reset-confirm').hidden, false);
      byId('dictation-reset-confirm-yes').click();
      equal([input.value, byId('dictation-answer').hidden, byId('dictation-summary').textContent],
        ['', true, '1 done / 0 skipped / 2']);

      // V7: Clicking Kết thúc opens Session Summary without marking cue 2 skipped; Về phim returns to Xem hiểu.
      byId('learning-next').click();
      await waitFor(doc, () => !byId('session-summary').hidden);
      equal(byId('session-summary-meta').textContent, 'Checked 1 clip');
      byId('session-return-watch').click();
      equal([byId('mode-understand').getAttribute('aria-pressed'), byId('watch-bar').hidden], ['true', false]);
      // Keep the frame alive until queued writes have committed.
      const deadline = performance.now() + 4000;
      for (;;) {
        const { studyProgress } = await library.getVideo(VIDEO_A);
        if (studyProgress?.mode === 'understand') break;
        if (performance.now() > deadline) throw new Error('Return to watch did not finish saving');
        await new Promise(resolve => setTimeout(resolve, 20));
      }
    });

    const after = await library.getVideo(VIDEO_A);
    equal(after.translations, beforeTranslations);
    equal(after.studyProgress.episodes[episodeId].dictation['cue-1'].checkedValue, 'First sentence.');
    equal(after.studyProgress.episodes[episodeId].dictation['cue-2'], undefined);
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

      // 1. Native YouTube seek from 3.2s to 8.2s unlocks practice-here on cue 4/4, and returnToWatch seeks to cue end (9.5s) without marking watch done.
      equal([byId('seek-back'), byId('seek-forward')], [null, null]);
      time(3.2);
      equal(byId('practice-here').disabled, false);
      time(8.2);
      equal(byId('practice-here').disabled, false);
      byId('practice-here').click();
      equal(byId('learning-position').textContent, '4 / 4');

      // Arrow keys inside dictation input are not intercepted, and Trước/Sau still step cues cleanly.
      const draft = byId('learning-draft');
      draft.focus();
      draft.value = 'Destination';
      const arrowEvent = new page.KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true, cancelable: true });
      draft.dispatchEvent(arrowEvent);
      equal(arrowEvent.defaultPrevented, false);
      byId('sidebar-more-toggle').click();
      byId('practice-sequential').click();
      byId('learning-previous').click();
      equal(byId('learning-position').textContent, '3 / 4');
      byId('learning-next').click();
      byId('dictation-confirm-yes').click();
      equal(byId('learning-position').textContent, '4 / 4');

      // Return to watch via mode-understand seeks to cue end (9.5s), stays locked on stale 8.4s, and does NOT mark watch task done on arrival.
      byId('mode-understand').click();
      equal(commands.filter(c => c.func === 'seekTo').at(-1).args, [9.5, true]);
      equal(byId('practice-here').disabled, true);
      time(8.4);
      equal(byId('practice-here').disabled, true);
      time(9.5);
      equal(byId('mode-understand').dataset.taskState, 'active');

      // Continuous playback crossing episode end (9.2s -> 9.6s) DOES mark watch task done.
      time(9.2);
      time(9.6);
      equal(byId('mode-understand').dataset.taskState, 'done');
    });
  }));

test('Đợt 2a vá: returnToWatch seek timeout offers retry without using stale position, handles video switch, and onlyIfMissing protects concurrent mode', () =>
  withLibrary(async (library) => {
    const srtA = parseSrt(makeSrt(['Alpha one.', 'Alpha two.', 'Alpha three.', 'Destination.']));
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
        playSegment(s) { seeks.push(s); return true; },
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

      emit(2.5);
      equal(byId('practice-here').disabled, false);
      byId('practice-here').click();
      byId('sidebar-more-toggle').click();
      byId('practice-sequential').click();
      byId('learning-next').click();
      byId('dictation-confirm-yes').click();
      byId('learning-next').click();
      byId('dictation-confirm-yes').click();
      // Return to watch from cue-3 (endMs = 7.5s) arms pending seek from 2.5s -> 7.5s.
      byId('mode-understand').click();
      equal([seeks.at(-1), byId('practice-here').disabled, byId('watch-seek-status').hidden], [7.5, true, true]);

      // Timeout expires without iframe confirmation -> shows retry, keeps practice-here locked (does not use stale 2.5s).
      await new Promise(resolve => setTimeout(resolve, 65));
      equal([byId('watch-seek-status').hidden, byId('practice-here').disabled], [false, true]);
      // Unconfirmed intermediate telemetry (5.0s) keeps Retry visible and practice-here locked.
      emit(5.0);
      equal([byId('watch-seek-status').hidden, byId('practice-here').disabled], [false, true]);

      // Retry seeks to 7.5s again and hides timeout banner until confirmed.
      byId('watch-seek-retry').click();
      equal([seeks.at(-1), byId('watch-seek-status').hidden, byId('practice-here').disabled], [7.5, true, true]);
      emit(7.5);
      equal(byId('watch-seek-status').hidden, true);
      emit(8.2);
      equal([byId('watch-seek-status').hidden, byId('practice-here').disabled], [true, false]);

      // Switching video while a seek is pending clears pending seek timer cleanly.
      byId('practice-here').click();
      byId('mode-understand').click();
      learning.setContext({ videoId: VIDEO_B, srt: { version: 1, cues: srtB.cues }, episodes: [epB], studyProgress: { mode: 'understand', episodes: {} } }, epB, srtB.cues);
      await new Promise(resolve => setTimeout(resolve, 65));
      equal(byId('watch-seek-status').hidden, true);
    } finally {
      frame.remove();
    }
  }));

test('Fix 01: Nghe chép phụ đề YouTube ước tính nới đệm -300ms/+500ms, chặn biên, giữ đồng hồ/đáp án/nháp, không ảnh hưởng Ôn tập hay nguồn khác', () => {
  function runDictationHarness({ fileName, mode = 'dictation', duration = 30, cueRanges, initialPlayerState = 2 }, callback) {
    const frame = document.createElement('iframe');
    document.body.append(frame);
    try {
      const doc = frame.contentWindow.document;
      doc.body.append(doc.importNode(document.getElementById('study-workspace'), true));
      const byId = id => doc.getElementById(id);
      const events = [];
      const player = {
        ready: true,
        isAd: false,
        playerState: initialPlayerState,
        duration,
        hideCaptions() {},
        pause() { events.push({ func: 'pause' }); return true; },
        seekTo(seconds) { events.push({ func: 'seekTo', seconds }); return true; },
        playSegment(seconds) { events.push({ func: 'playSegment', seconds }); return true; },
      };
      const view = createLearningView({
        document: doc,
        player,
        saveProgress: async () => {},
        selectEpisode: async () => {},
      });
      const cues = cueRanges.map(([startMs, endMs, text], index) => ({
        id: `cue-${index + 1}`,
        startMs,
        endMs,
        text,
      }));
      const episode = {
        id: 'ep-1',
        title: 'Tập 1',
        startCueId: cues[0].id,
        endCueId: cues.at(-1).id,
        startMs: cues[0].startMs,
        endMs: cues.at(-1).endMs,
        srtVersion: 1,
      };
      const studyProgress = {
        mode,
        episodes: {
          'ep-1': {
            srtVersion: 1,
            dictationCueId: cues[1]?.id ?? cues[0].id,
            review: {
              cards: {
                'cue-2': { starred: true },
              },
              daily: {},
            },
          },
        },
      };
      view.setContext({
        videoId: VIDEO_A,
        srt: { version: 1, fileName, cues },
        episodes: [episode],
        studyProgress,
      }, episode, cues);
      const emit = (currentTime, playerState = 1) => {
        player.playerState = playerState;
        view.observe({
          type: 'telemetry',
          currentTime,
          duration: player.duration,
          playerState,
          videoId: VIDEO_A,
          isAd: false,
        }, true);
      };
      const emitState = (playerState) => {
        player.playerState = playerState;
        view.observe({ type: 'state', playerState, currentTime: null, isAd: false }, true);
      };
      return callback({ byId, events, player, view, cues, episode, emit, emitState });
    } finally {
      frame.remove();
    }
  }

  const baseRanges = [
    [2000, 4000, 'First line.'],
    [10000, 14000, "Today I'm very happy."],
    [16000, 20000, 'Final line.'],
  ];

  // 1. Mid-episode cue with YouTube estimated transcript: padded 9.7 -> 14.5, clock follows original 10 -> 14,
  //    multiple replays do not accumulate padding, draft preserved, original cue & grading untouched.
  runDictationHarness({ fileName: YOUTUBE_TRANSCRIPT_LABEL, cueRanges: baseRanges, initialPlayerState: 2 }, ({ byId, events, cues, emit, emitState }) => {
    const midCue = cues[1];
    byId('learning-drawer-toggle').click();
    const input = byId('learning-draft');
    input.value = "Today I'm very";
    input.dispatchEvent(new Event('input', { bubbles: true }));

    // Direct play (paused): seeks to 9.7s, holds clock at 0 during lead pad (9.8s), advances inside cue (12.0s),
    // does NOT pause at 14.0s or 14.4s, holds full clock during tail pad (14.2s), and pauses once at 14.5s.
    byId('learning-replay').click();
    equal(events.at(-1), { func: 'playSegment', seconds: 9.7 });
    equal(input.value, "Today I'm very");

    emit(9.8, 1);
    equal([byId('learning-clock').textContent, Number(byId('learning-progress').value)], ['0:00 / 0:04', 0]);
    emit(12.0, 1);
    equal([byId('learning-clock').textContent, Number(byId('learning-progress').value)], ['0:02 / 0:04', 2000]);
    const pausesBeforeOrigEnd = events.filter(e => e.func === 'pause').length;
    emit(14.0, 1);
    emit(14.2, 1);
    emit(14.4, 1);
    equal(events.filter(e => e.func === 'pause').length, pausesBeforeOrigEnd);
    equal([byId('learning-clock').textContent, Number(byId('learning-progress').value)], ['0:04 / 0:04', 4000]);
    emit(14.5, 1);
    equal(events.filter(e => e.func === 'pause').length, pausesBeforeOrigEnd + 1);
    emitState(2);

    // Replay 3 times (including while playing -> pause -> seek-ready -> playSegment): never accumulates padding!
    byId('learning-replay').click();
    equal(events.at(-1), { func: 'playSegment', seconds: 9.7 });
    emit(10.5, 1);
    const beforePlayingReplay = events.length;
    byId('learning-replay').click();
    equal(events[beforePlayingReplay], { func: 'pause' });
    emitState(2);
    equal(events.at(-1), { func: 'playSegment', seconds: 9.7 });
    emit(10.2, 1);
    emit(14.5, 1);
    emitState(2);

    // Original cue timestamps, cueId, and dictation grading remain unchanged.
    equal([midCue.id, midCue.startMs, midCue.endMs, midCue.text], ['cue-2', 10000, 14000, "Today I'm very happy."]);
    equal(input.value, "Today I'm very");
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    expect(!byId('dictation-status').textContent.includes('Exact match'), 'Incomplete answer must still fail');
    input.value = "Today I'm very happy.";
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    expect(byId('dictation-status').textContent.includes('Exact match'), 'Exact original answer must pass');

    // Switching cue while previous padded cue is playing cancels old run and seeks to exact next cue start.
    byId('learning-replay').click();
    emit(10.5, 1);
    const beforeNext = events.length;
    byId('learning-next').click();
    equal(byId('learning-position').textContent, '3 / 3');
    equal(events.slice(beforeNext).some(e => e.func === 'seekTo' && e.seconds === 16), true);
    const pausesAfterNext = events.filter(e => e.func === 'pause').length;
    emit(14.5, 1); // Old stop time must not trigger pause after switching cue!
    equal(events.filter(e => e.func === 'pause').length, pausesAfterNext);
  });

  // 2. First cue and last cue clamp to episode bounds, and tail clamps to video duration.
  runDictationHarness({ fileName: YOUTUBE_TRANSCRIPT_LABEL, cueRanges: baseRanges, duration: 30, initialPlayerState: 2 }, ({ byId, events, emit, emitState }) => {
    // Move to first cue (2000..4000, episode.startMs = 2000) -> start clamps at 2.0, end pads to 4.5.
    byId('learning-previous').click();
    equal(byId('learning-position').textContent, '1 / 3');
    events.length = 0;
    byId('learning-replay').click();
    equal(events.at(-1), { func: 'playSegment', seconds: 2 });
    emit(2.2, 1);
    emit(4.4, 1);
    equal(events.filter(e => e.func === 'pause').length, 0);
    emit(4.5, 1);
    equal(events.filter(e => e.func === 'pause').length, 1);
    emitState(2);

    // Move to last cue (16000..20000, episode.endMs = 20000) -> start pads to 15.7, end clamps at 20.0.
    byId('learning-next').click();
    byId('dictation-confirm-yes').click();
    byId('learning-next').click();
    byId('dictation-confirm-yes').click();
    equal(byId('learning-position').textContent, '3 / 3');
    events.length = 0;
    byId('learning-replay').click();
    equal(events.at(-1), { func: 'playSegment', seconds: 15.7 });
    emit(16.0, 1);
    emit(19.9, 1);
    equal(events.filter(e => e.func === 'pause').length, 0);
    emit(20.0, 1);
    equal(events.filter(e => e.func === 'pause').length, 1);
  });

  // 3. Video duration shorter than cue.endMs + 500ms clamps tail to duration (14.2s).
  runDictationHarness({ fileName: YOUTUBE_TRANSCRIPT_LABEL, cueRanges: baseRanges, duration: 14.2, initialPlayerState: 2 }, ({ byId, events, emit }) => {
    byId('learning-replay').click();
    equal(events.at(-1), { func: 'playSegment', seconds: 9.7 });
    emit(10.0, 1);
    emit(14.1, 1);
    equal(events.filter(e => e.func === 'pause').length, 0);
    emit(14.2, 1);
    equal(events.filter(e => e.func === 'pause').length, 1);
  });

  // 3b. Invalid/degenerate bounds (video duration shorter than cue start) falls back to original cue range (10.0 -> 14.0).
  runDictationHarness({ fileName: YOUTUBE_TRANSCRIPT_LABEL, cueRanges: baseRanges, duration: 5, initialPlayerState: 2 }, ({ byId, events, emit }) => {
    byId('learning-replay').click();
    equal(events.at(-1), { func: 'playSegment', seconds: 10 });
    emit(10.2, 1);
    emit(14.0, 1);
    equal(events.filter(e => e.func === 'pause').length, 1);
  });

  // 4. Non-YouTube subtitle source in Dictation keeps exact original range (10.0 -> 14.0).
  runDictationHarness({ fileName: 'manual.srt', cueRanges: baseRanges, initialPlayerState: 2 }, ({ byId, events, emit }) => {
    byId('learning-replay').click();
    equal(events.at(-1), { func: 'playSegment', seconds: 10 });
    emit(10.2, 1);
    emit(14.0, 1);
    equal(events.filter(e => e.func === 'pause').length, 1);
  });

  // 5. Review mode with YouTube estimated transcript keeps exact original range (10.0 -> 14.0).
  runDictationHarness({ fileName: YOUTUBE_TRANSCRIPT_LABEL, mode: 'review', cueRanges: baseRanges, initialPlayerState: 2 }, ({ byId, events, emit }) => {
    byId('learning-replay').click();
    equal(events.at(-1), { func: 'playSegment', seconds: 10 });
    emit(10.2, 1);
    emit(14.0, 1);
    equal(events.filter(e => e.func === 'pause').length, 1);
  });

  // 6. YouTube may send the ended state before the final position, with no sample at the stop point.
  const lastCueRanges = baseRanges.slice(0, 2);
  for (const [lastPlayingTime, endedTime, expectedProgress] of [
    [13.8, 14.1, 4000],
    [9.8, 14.1, 4000],
    [13.8, 13.9, 3900],
  ]) {
    runDictationHarness({ fileName: YOUTUBE_TRANSCRIPT_LABEL, cueRanges: lastCueRanges, duration: null },
      ({ byId, events, emit, emitState }) => {
        byId('learning-replay').click();
        emit(lastPlayingTime);
        emitState(0);
        emit(endedTime, 0);
        equal(byId('learning-progress').value, expectedProgress);
        equal(events.filter(event => event.func === 'pause').length, 0);
        byId('learning-replay').click();
        equal(events.at(-1), { func: 'playSegment', seconds: 9.7 });
      });
  }

  // 7. Switching video while padded dictation is running must NOT pause newly opened video B.
  runDictationHarness({ fileName: YOUTUBE_TRANSCRIPT_LABEL, cueRanges: baseRanges, initialPlayerState: 2 }, ({ byId, events, view, emit }) => {
    byId('learning-replay').click();
    emit(10.5, 1);
    const pausesBeforeSwitch = events.filter(e => e.func === 'pause').length;
    const cuesB = [{ id: 'cue-1', startMs: 1000, endMs: 3000, text: 'Beta one.' }];
    const epB = { id: 'ep-b', title: 'B', startCueId: 'cue-1', endCueId: 'cue-1', startMs: 1000, endMs: 3000, srtVersion: 1 };
    view.setContext({ videoId: VIDEO_B, srt: { version: 1, fileName: YOUTUBE_TRANSCRIPT_LABEL, cues: cuesB }, episodes: [epB], studyProgress: { mode: 'understand', episodes: {} } }, epB, cuesB);
    equal(events.filter(e => e.func === 'pause').length, pausesBeforeSwitch);
  });
});

test('Nhiệm vụ 1–3 & bố cục DOM: tốc độ hai chiều, giữ nháp/vùng chọn/focus, Enter không chấm, Fix 01, không lưu DB, bỏ Quay lại xem và đo DOM 1366/360/844 + sidebar 240px', () =>
  withStudy(async ({ library, open, emitPlayer, commands }) => {
    await library.upsertVideo(VIDEO_A);
    const ytSrt = parseSrt([
      '1\n00:00:02,000 --> 00:00:04,000\nFirst line.',
      '2\n00:00:10,000 --> 00:00:14,000\nToday I\'m very happy.',
      '3\n00:00:16,000 --> 00:00:20,000\nFinal line.',
    ].join('\n\n'));
    await library.saveVideoSrt(VIDEO_A, ytSrt, { fileName: YOUTUBE_TRANSCRIPT_LABEL });
    const saved = await library.saveEpisode(VIDEO_A, { title: 'Tập Speed', startCueId: 'cue-1', endCueId: 'cue-3' });
    await library.saveStudyProgress(VIDEO_A, {
      mode: 'understand',
      episodeId: saved.activeEpisodeId,
      srtVersion: 1,
      dictationCueId: 'cue-2',
      reviewUpdate: { cueId: 'cue-2', starred: true },
    });

    await open(async (page) => {
      const { document: doc } = page;
      const byId = id => doc.getElementById(id);
      const hostFrame = [...document.querySelectorAll('iframe')].find(f => f.contentWindow === page);
      expect(Boolean(hostFrame), 'Fixture host iframe must exist');
      await waitFor(doc, () => !byId('watch-bar').hidden && byId('player-embed').firstElementChild);
      equal(byId('learning-return-watch'), null);

      equal(byId('watch-speed'), null);
      const learningSpeed = byId('learning-speed');
      expect(Boolean(learningSpeed), 'Learning speed select must exist');
      equal(learningSpeed.disabled, true);

      emitPlayer(page, { event: 'onReady' });
      // Video supporting only 1x keeps speed control disabled.
      emitPlayer(page, {
        event: 'initialDelivery',
        info: {
          currentTime: 2.5,
          duration: 30,
          playerState: 2,
          playbackRate: 1,
          availablePlaybackRates: [1],
          videoData: { video_id: VIDEO_A },
        },
      });
      equal([learningSpeed.disabled, learningSpeed.value], [true, '1']);

      // Full rate list arrives -> learning speed enables and shows exact player options.
      emitPlayer(page, {
        event: 'infoDelivery',
        info: {
          currentTime: 2.5,
          duration: 30,
          playerState: 2,
          playbackRate: 1,
          availablePlaybackRates: [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2],
          videoData: { video_id: VIDEO_A },
        },
      });
      equal(learningSpeed.disabled, false);
      equal([...learningSpeed.options].map(o => o.textContent), ['0.25×', '0.5×', '0.75×', '1×', '1.25×', '1.5×', '1.75×', '2×']);

      // Request 0.75x while paused -> sends ONLY setPlaybackRate(0.75) (stays paused!), keeps confirmed '1' until player confirms.
      const beforeRateCmd = commands.length;
      learningSpeed.value = '0.75';
      learningSpeed.dispatchEvent(new page.Event('change', { bubbles: true }));
      const rateCmds = commands.slice(beforeRateCmd);
      equal(rateCmds.map(c => [c.func, c.args]), [['setPlaybackRate', [0.75]]]);
      equal([learningSpeed.value, learningSpeed.getAttribute('aria-busy')], ['1', 'true']);

      // Periodic telemetry repeating old rate 1 keeps pending until player confirms 0.75.
      emitPlayer(page, {
        event: 'infoDelivery',
        info: { currentTime: 2.5, duration: 30, playerState: 2, playbackRate: 1, videoData: { video_id: VIDEO_A } },
      });
      equal([learningSpeed.value, learningSpeed.getAttribute('aria-busy')], ['1', 'true']);

      // Player confirms 0.75 via onPlaybackRateChange -> control syncs to 0.75.
      emitPlayer(page, { event: 'onPlaybackRateChange', info: 0.75 });
      equal([learningSpeed.value, learningSpeed.getAttribute('aria-busy')], ['0.75', 'false']);

      // Changing speed while playing sends ONLY setPlaybackRate (does NOT pause!).
      emitPlayer(page, { event: 'infoDelivery', info: { currentTime: 3.0, duration: 30, playerState: 1, playbackRate: 0.75, videoData: { video_id: VIDEO_A } } });
      const beforePlayingRate = commands.length;
      learningSpeed.value = '1.25';
      learningSpeed.dispatchEvent(new page.Event('change', { bubbles: true }));
      equal(commands.slice(beforePlayingRate).map(c => [c.func, c.args]), [['setPlaybackRate', [1.25]]]);
      emitPlayer(page, { event: 'onPlaybackRateChange', info: 1.25 });
      equal(learningSpeed.value, '1.25');

      // Native YouTube menu change to 1.5x in Xem hiểu syncs learning-speed without sending commands back.
      const beforeNative = commands.length;
      emitPlayer(page, { event: 'onPlaybackRateChange', info: 1.5 });
      equal([learningSpeed.value, commands.length], ['1.5', beforeNative]);

      // Ad disables control and preserves confirmed 1.5x when ad ends.
      emitPlayer(page, { event: 'infoDelivery', info: { isAdPlaying: true, playbackRate: 1 } });
      equal(learningSpeed.disabled, true);
      emitPlayer(page, { event: 'infoDelivery', info: { isAdPlaying: false, currentTime: 2.6, playerState: 1, videoData: { video_id: VIDEO_A } } });
      equal([learningSpeed.disabled, learningSpeed.value], [false, '1.5']);

      // Switch to Nghe chép -> keeps 1.5x, drawer opens/closes independently.
      byId('mode-dictation').click();
      byId('learning-drawer-toggle').click();
      equal([byId('learning-sidebar').hidden, learningSpeed.value], [false, '1.5']);
      byId('learning-drawer-toggle').click();
      equal([byId('learning-sidebar').hidden, byId('mode-dictation').getAttribute('aria-pressed')], [true, 'true']);
      byId('learning-drawer-toggle').click();
      equal(byId('learning-sidebar').hidden, false);

      // Typing & selecting text in draft -> changing speed to 0.5x preserves text, selection, returns focus, and Enter on select does NOT grade!
      const draft = byId('learning-draft');
      draft.focus();
      draft.value = "Today I'm very";
      draft.dispatchEvent(new page.Event('input', { bubbles: true }));
      draft.setSelectionRange(6, 9);

      learningSpeed.dispatchEvent(new page.PointerEvent('pointerdown', { bubbles: true }));
      learningSpeed.focus();

      const beforeDictRate = commands.length;
      learningSpeed.value = '0.5';
      learningSpeed.dispatchEvent(new page.Event('change', { bubbles: true }));
      equal(commands.slice(beforeDictRate).map(c => [c.func, c.args]), [['setPlaybackRate', [0.5]]]);
      equal([draft.value, doc.activeElement === draft, draft.selectionStart, draft.selectionEnd], ["Today I'm very", true, 6, 9]);
      emitPlayer(page, { event: 'onPlaybackRateChange', info: 0.5 });
      equal(learningSpeed.value, '0.5');

      // The native picker can close without sending change or a DOM key event.
      const nativeMatches = learningSpeed.matches.bind(learningSpeed);
      let pickerOpen = false;
      learningSpeed.matches = selector => selector === ':open' ? pickerOpen : nativeMatches(selector);
      learningSpeed.dispatchEvent(new page.PointerEvent('pointerdown', { bubbles: true }));
      learningSpeed.focus();
      pickerOpen = true;
      learningSpeed.click();
      const beforeDismiss = commands.length;
      pickerOpen = false;
      await new Promise(resolve => page.requestAnimationFrame(resolve));
      equal([doc.activeElement === draft, draft.value, draft.selectionStart, draft.selectionEnd, commands.length],
        [true, "Today I'm very", 6, 9, beforeDismiss]);
      delete learningSpeed.matches;

      // Keyboard users must stay in the select after changing one step.
      learningSpeed.focus();
      learningSpeed.dispatchEvent(new page.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
      equal(byId('dictation-feedback').hidden, true);
      learningSpeed.dispatchEvent(new page.KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
      learningSpeed.value = '0.75';
      learningSpeed.dispatchEvent(new page.Event('change', { bubbles: true }));
      emitPlayer(page, { event: 'onPlaybackRateChange', info: 0.75 });
      equal([doc.activeElement === learningSpeed, draft.value, draft.selectionStart, draft.selectionEnd],
        [true, "Today I'm very", 6, 9]);
      emitPlayer(page, { event: 'onPlaybackRateChange', info: 0.5 });

      // Replay at 0.5x keeps 0.5x and stops at Fix 01 padded range (9.7s -> 14.5s) with clock on original 10s -> 14s!
      emitPlayer(page, { event: 'onStateChange', info: 2 });
      const beforeReplay = commands.length;
      byId('learning-replay').click();
      equal(commands.slice(beforeReplay).find(c => c.func === 'seekTo')?.args, [9.7, true]);
      emitPlayer(page, { event: 'infoDelivery', info: { currentTime: 9.8, duration: 30, playerState: 1, playbackRate: 0.5, videoData: { video_id: VIDEO_A } } });
      equal([byId('learning-clock').textContent, Number(byId('learning-progress').value)], ['0:00 / 0:04', 0]);
      emitPlayer(page, { event: 'infoDelivery', info: { currentTime: 14.2, duration: 30, playerState: 1, playbackRate: 0.5, videoData: { video_id: VIDEO_A } } });
      equal([byId('learning-clock').textContent, Number(byId('learning-progress').value)], ['0:04 / 0:04', 4000]);
      const pausesBeforeEnd = commands.filter(c => c.func === 'pauseVideo').length;
      emitPlayer(page, { event: 'infoDelivery', info: { currentTime: 14.5, duration: 30, playerState: 1, playbackRate: 0.5, videoData: { video_id: VIDEO_A } } });
      equal(commands.filter(c => c.func === 'pauseVideo').length, pausesBeforeEnd + 1);
      emitPlayer(page, { event: 'onStateChange', info: 2 });
      equal(learningSpeed.value, '0.5');

      // Switch to Review keeps 0.5x; return to Xem hiểu keeps draft & seeks to original cue end (14s).
      byId('mode-review').click();
      equal(learningSpeed.value, '0.5');
      byId('mode-dictation').click();
      equal(draft.value, "Today I'm very");
      const beforeBack = commands.length;
      byId('mode-understand').click();
      equal(commands.slice(beforeBack).find(c => c.func === 'seekTo')?.args, [14, true]);
      equal(learningSpeed.value, '0.5');

      // DOM layout checks across 1366x768, 360x768, 844x390 and narrow 240px sidebar.
      for (const [width, height] of [[1366, 768], [360, 768], [844, 390]]) {
        hostFrame.style.width = `${width}px`;
        hostFrame.style.height = `${height}px`;
        if (byId('mode-understand').getAttribute('aria-pressed') !== 'true') byId('mode-understand').click();
        expect(doc.documentElement.scrollWidth <= doc.documentElement.clientWidth + 1,
          `Horizontal overflow at ${width}x${height}: ${doc.documentElement.scrollWidth} > ${doc.documentElement.clientWidth}`);
        const watchMoreRect = byId('watch-more-toggle').getBoundingClientRect();
        expect(watchMoreRect.width > 0 && watchMoreRect.height > 0, `watch-more-toggle visible at ${width}x${height}`);
        const fsRect = byId('learning-fullscreen').getBoundingClientRect();
        expect(fsRect.width >= 32 && fsRect.width <= 48 && fsRect.height >= 32 && fsRect.height <= 48,
          `Fullscreen icon button compact at ${width}x${height}: ${fsRect.width}x${fsRect.height}`);

        byId('mode-dictation').click();
        if (byId('learning-sidebar').hidden) byId('learning-drawer-toggle').click();
        const sidebar = byId('learning-sidebar');
        sidebar.style.setProperty('--drawer-width', '240px');
        const playerHeightBefore = byId('player').getBoundingClientRect().height;
        const draftTopBefore = draft.getBoundingClientRect().top;
        const replayRect = byId('learning-replay').getBoundingClientRect();
        const clockRect = byId('learning-clock').getBoundingClientRect();
        const speedRect = learningSpeed.getBoundingClientRect();
        expect(speedRect.width > 0 && replayRect.right <= clockRect.left + 1 && clockRect.right <= speedRect.left + 1,
          `Transport layout overlap at ${width}x${height}: replay=${replayRect.right}, clock=${clockRect.left}-${clockRect.right}, speed=${speedRect.left}`);
        expect(sidebar.scrollWidth <= sidebar.clientWidth + 1,
          `Sidebar horizontal overflow at 240px (${width}x${height}): ${sidebar.scrollWidth} > ${sidebar.clientWidth}`);
        learningSpeed.value = '0.75';
        learningSpeed.dispatchEvent(new page.Event('change', { bubbles: true }));
        emitPlayer(page, { event: 'onPlaybackRateChange', info: 0.75 });
        equal(Math.round(byId('player').getBoundingClientRect().height), Math.round(playerHeightBefore));
        equal(Math.round(draft.getBoundingClientRect().top), Math.round(draftTopBefore));
        emitPlayer(page, { event: 'onPlaybackRateChange', info: 0.5 });
      }

      // Retry the same video in a new iframe. Its old speed must not carry over.
      const originalEmbed = byId('player-embed').firstElementChild;
      emitPlayer(page, { event: 'onError', info: 153 });
      byId('retry-privacy').click();
      await waitFor(doc, () => byId('player-embed').firstElementChild !== originalEmbed
        && Boolean(byId('player-embed').firstElementChild));
      emitPlayer(page, { event: 'onReady' }, 'https://www.youtube-nocookie.com');
      equal([learningSpeed.disabled, learningSpeed.value], [true, '1']);
      emitPlayer(page, { event: 'infoDelivery', info: {
        playbackRate: 1, availablePlaybackRates: [0.5, 1], videoData: { video_id: VIDEO_A },
      } }, 'https://www.youtube-nocookie.com');
      equal([learningSpeed.disabled, learningSpeed.value], [false, '1']);
    }, { width: 1366, height: 768 });

    // Speed must NOT be persisted in IndexedDB.
    const stored = await library.getVideo(VIDEO_A);
    expect(!JSON.stringify(stored).includes('playbackRate'), 'Playback speed must not be stored in IndexedDB');

    // Ignored command timeout rolls back pending indicator and wrong video / video switch resets speed controls.
    const frame = document.createElement('iframe');
    document.body.append(frame);
    try {
      const doc = frame.contentWindow.document;
      doc.body.append(doc.importNode(document.getElementById('study-workspace'), true));
      const byId = id => doc.getElementById(id);
      const speedCommands = [];
      const stubPlayer = {
        ready: true, isAd: false, playerState: 2, duration: 30, playbackRate: 1, availablePlaybackRates: [0.5, 1, 1.5],
        hideCaptions() {}, pause() { return true; }, seekTo() { return true; }, playSegment() { return true; },
        setPlaybackRate(rate) { speedCommands.push(rate); return true; },
      };
      const learning = createLearningView({
        document: doc, player: stubPlayer, saveProgress: async () => {}, selectEpisode: async () => {}, speedTimeoutMs: 20,
      });
      const ep = { id: 'ep-1', title: 'A', startCueId: 'cue-1', endCueId: 'cue-3', startMs: 2000, endMs: 20000, srtVersion: 1 };
      learning.setContext({ videoId: VIDEO_A, srt: { version: 1, cues: ytSrt.cues }, episodes: [ep], studyProgress: { mode: 'understand', episodes: {} } }, ep, ytSrt.cues);
      learning.observe({ type: 'telemetry', currentTime: 2.5, duration: 30, playerState: 2, playbackRate: 1, availablePlaybackRates: [0.5, 1, 1.5], videoId: VIDEO_A, isAd: false }, true);
      byId('learning-speed').value = '1.5';
      byId('learning-speed').dispatchEvent(new Event('change', { bubbles: true }));
      equal([byId('learning-speed').value, byId('learning-speed').getAttribute('aria-busy')], ['1', 'true']);
      byId('learning-speed').value = '1.5';
      byId('learning-speed').dispatchEvent(new Event('change', { bubbles: true }));
      equal(speedCommands, [1.5]);
      await new Promise(resolve => setTimeout(resolve, 35));
      equal([byId('learning-speed').value, byId('learning-speed').getAttribute('aria-busy')], ['1', 'false']);
      learning.observe({ type: 'playbackRate', playbackRate: 1.5, availablePlaybackRates: [0.5, 1, 1.5], videoId: VIDEO_A, isAd: false }, true);
      equal([byId('learning-speed').value, byId('learning-speed').getAttribute('aria-busy')],
        ['1.5', 'false']);

      // Wrong video resets speed control cleanly.
      learning.observe({ type: 'playbackRate', playbackRate: 1.5, availablePlaybackRates: [1, 1.5], videoId: VIDEO_B, isAd: false }, false);
      equal(byId('learning-speed').disabled, true);
    } finally {
      frame.remove();
    }
  }));

test('Fix 03 logic: điều khiển tự ẩn, ghim Tùy chọn học, chạm, bàn phím (Tab/Enter/Escape) và không tích lũy timer khi đổi video', async () => {
  const frame = document.createElement('iframe');
  document.body.append(frame);
  try {
    const win = frame.contentWindow;
    const doc = win.document;
    doc.body.append(doc.importNode(document.getElementById('study-workspace'), true));
    const byId = id => doc.getElementById(id);

    const activeTimers = new Set();
    const realSetTimeout = win.setTimeout.bind(win);
    const realClearTimeout = win.clearTimeout.bind(win);
    win.setTimeout = (fn, delay) => {
      const id = realSetTimeout(() => {
        activeTimers.delete(id);
        fn();
      }, delay);
      activeTimers.add(id);
      return id;
    };
    win.clearTimeout = (id) => {
      activeTimers.delete(id);
      realClearTimeout(id);
    };

    const dock = byId('learning-frame-dock');
    const handle = byId('frame-actions-handle');
    const panel = byId('learning-frame-actions');
    const fsBtn = byId('learning-fullscreen');
    const controlsToggle = byId('fullscreen-controls-toggle');
    const videoControls = byId('video-controls');
    let inFullscreen = false;

    const controller = createFrameControls({
      document: doc,
      dock,
      handle,
      panel,
      videoControls,
      isFullscreen: () => inFullscreen,
      hideDelayMs: 40,
      leaveDelayMs: 15,
    });

    // Disabled/unavailable before player ready.
    equal([dock.dataset.available, dock.dataset.open, handle.disabled], ['false', 'false', true]);
    controller.setAvailable(true);
    fsBtn.disabled = false;
    equal([dock.dataset.available, dock.dataset.open, handle.disabled], ['true', 'false', false]);

    // Hover reveals and auto-hides after inactivity.
    dock.dispatchEvent(new win.PointerEvent('pointerenter', { pointerType: 'mouse', bubbles: false }));
    equal([dock.dataset.open, handle.getAttribute('aria-expanded')], ['true', 'true']);
    expect(activeTimers.size <= 1, `Expected at most 1 active timer, got ${activeTimers.size}`);
    await new Promise(resolve => realSetTimeout(resolve, 65));
    equal([dock.dataset.open, activeTimers.size], ['false', 0]);

    // A mouse click on the handle keeps the hover-open dock open.
    dock.dispatchEvent(new win.PointerEvent('pointerenter', { pointerType: 'mouse', bubbles: false }));
    handle.dispatchEvent(new win.PointerEvent('click', { pointerType: 'mouse', detail: 1, bubbles: true }));
    equal(dock.dataset.open, 'true');
    panel.dispatchEvent(new win.PointerEvent('pointerenter', { pointerType: 'mouse' }));
    fsBtn.dispatchEvent(new win.PointerEvent('pointermove', { pointerType: 'mouse', bubbles: true }));
    await new Promise(resolve => realSetTimeout(resolve, 65));
    equal([dock.dataset.open, panel.inert, activeTimers.size], ['true', false, 0]);
    panel.dispatchEvent(new win.PointerEvent('pointerleave', { pointerType: 'mouse' }));
    dock.dispatchEvent(new win.PointerEvent('pointerleave', { pointerType: 'mouse', bubbles: false }));
    await new Promise(resolve => realSetTimeout(resolve, 35));
    equal([dock.dataset.open, panel.inert], ['false', true]);

    // Pinned Study Options prevents auto-hide even after pointerleave and outside pointerdown.
    inFullscreen = true;
    controlsToggle.hidden = false;
    controller.setPinned(true);
    equal(dock.dataset.open, 'true');
    dock.dispatchEvent(new win.PointerEvent('pointerleave', { pointerType: 'mouse', bubbles: false }));
    doc.body.dispatchEvent(new win.PointerEvent('pointerdown', { pointerType: 'mouse', bubbles: true }));
    await new Promise(resolve => realSetTimeout(resolve, 60));
    equal(dock.dataset.open, 'true');
    controller.setPinned(false);
    await new Promise(resolve => realSetTimeout(resolve, 35));
    equal(dock.dataset.open, 'false');

    // Keyboard focus (Tab) keeps dock open indefinitely; Enter toggles; Escape collapses when not fullscreen.
    inFullscreen = false;
    win.focus();
    doc.body.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Tab', bubbles: true }));
    handle.focus();
    if (doc.activeElement !== handle) {
      dock.dispatchEvent(new win.FocusEvent('focusin', { bubbles: true }));
    }
    equal(dock.dataset.open, 'true');
    await new Promise(resolve => realSetTimeout(resolve, 60));
    equal(dock.dataset.open, 'true');
    handle.dispatchEvent(new win.MouseEvent('click', { bubbles: true, detail: 0 }));
    equal(dock.dataset.open, 'false');
    handle.dispatchEvent(new win.MouseEvent('click', { bubbles: true, detail: 0 }));
    equal(dock.dataset.open, 'true');
    fsBtn.focus();
    fsBtn.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    equal([dock.dataset.open, doc.activeElement === handle], ['false', true]);

    // Escape restores a mouse-opened Options button without pinning the dock.
    inFullscreen = true;
    dock.dispatchEvent(new win.PointerEvent('pointerenter', { pointerType: 'mouse' }));
    controlsToggle.dispatchEvent(new win.PointerEvent('pointerdown', { pointerType: 'mouse', bubbles: true }));
    controlsToggle.focus();
    controller.setPinned(true);
    videoControls.hidden = false;
    const optionsButton = byId('mode-understand');
    byId('learning-modes').hidden = false;
    optionsButton.focus();
    optionsButton.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    videoControls.hidden = true;
    controller.setPinned(false);
    controlsToggle.focus();
    dock.dispatchEvent(new win.PointerEvent('pointerleave', { pointerType: 'mouse' }));
    await new Promise(resolve => realSetTimeout(resolve, 35));
    equal([dock.dataset.open, panel.inert, activeTimers.size], ['false', true, 0]);
    inFullscreen = false;

    // Touch tap opens and auto-hides; outside tap collapses immediately.
    handle.dispatchEvent(new win.PointerEvent('pointerenter', { pointerType: 'touch', bubbles: false }));
    equal(dock.dataset.open, 'false');
    handle.dispatchEvent(new win.MouseEvent('click', { bubbles: true, detail: 1 }));
    equal(dock.dataset.open, 'true');
    doc.body.dispatchEvent(new win.PointerEvent('pointerdown', { pointerType: 'touch', bubbles: true }));
    equal(dock.dataset.open, 'false');

    controller.setPinned(true);
    controller.setAvailable(false);
    equal([dock.dataset.open, handle.disabled, activeTimers.size], ['false', true, 0]);
    controller.setAvailable(true);
    equal([dock.dataset.open, panel.inert], ['false', true]);

    doc.body.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Tab', bubbles: true }));
    handle.focus();
    equal(dock.dataset.open, 'true');
    handle.dispatchEvent(new win.FocusEvent('focusout', { bubbles: true, relatedTarget: null }));
    equal([dock.dataset.open, activeTimers.size], ['false', 0]);

    // Repeated video-switch resets do not accumulate timers.
    for (let i = 0; i < 5; i++) {
      dock.dispatchEvent(new win.PointerEvent('pointerenter', { pointerType: 'mouse', bubbles: false }));
      controller.reset();
    }
    equal([dock.dataset.open, activeTimers.size], ['false', 0]);

    controller.destroy();
    equal(activeTimers.size, 0);
  } finally {
    frame.remove();
  }
});

test('Fix 03 DOM & phụ đề: không che bánh răng YouTube, ẩn không chặn chuột, co nền phụ đề, tạm ẩn/hiện giữ cài đặt, giữ nháp/focus và không đổi chiều cao video ở 1366/360/844 + toàn màn hình', () =>
  withStudy(async ({ library, open, emitPlayer }) => {
    const longEn = "He said he'd teach me the finger touch heart disintegrating move so I could use it on that kid who pushed me off the seesaw. Hey, I asked first and he said we'd practice wheelbarrow racing for the county fair.";
    const longVi = '**Anais**: Anh ấy bảo sẽ dạy em tuyệt chiêu điểm huyệt phá tim để em xử đứa đã đẩy em khỏi cầu bập bênh.\n**Darwin**: Này, em nhờ trước mà! Anh ấy hứa sẽ tập đua xe cút kít với em để thi ở hội chợ quận!';
    await library.upsertVideo(VIDEO_A);
    await library.saveVideoSrt(VIDEO_A, parseSrt([
      '1\n00:00:02,000 --> 00:00:05,000\nHello world.',
      `2\n00:00:06,000 --> 00:00:12,000\n${longEn}`,
      '3\n00:00:14,000 --> 00:00:18,000\nFinal line.',
    ].join('\n\n')));
    const savedA = await library.saveEpisode(VIDEO_A, { title: 'Tập Fix 03', startCueId: 'cue-1', endCueId: 'cue-3' });
    const exported = await library.createTranslationExport(VIDEO_A, { episodeId: savedA.activeEpisodeId, schemaVersion: 2 });
    await library.saveEpisodeTranslations(VIDEO_A, {
      episodeId: savedA.activeEpisodeId,
      rawText: JSON.stringify({
        schemaVersion: 2,
        exportId: exported.translationExports.at(-1).exportId,
        videoId: VIDEO_A,
        episodeId: savedA.activeEpisodeId,
        srtVersion: 1,
        part: 1,
        totalParts: 1,
        characters: {
          Anais: { role: '', pronouns: '', color: '#EEA7CB' },
          Darwin: { role: '', pronouns: '', color: '#FDA267' },
        },
        lines: [
          { id: 'cue-1', vi: 'Xin chào thế giới.' },
          { id: 'cue-2', vi: longVi },
          { id: 'cue-3', vi: 'Câu cuối.' },
        ],
      }),
    });

    await library.upsertVideo(VIDEO_B);
    await library.saveVideoSrt(VIDEO_B, parseSrt('1\n00:00:01,000 --> 00:00:04,000\nSecond video caption.'));
    const savedB = await library.saveEpisode(VIDEO_B, { title: 'Tập B', startCueId: 'cue-1', endCueId: 'cue-1' });
    await library.saveStudyProgress(VIDEO_B, { mode: 'understand', episodeId: savedB.activeEpisodeId, srtVersion: 1, cueId: 'cue-1' });

    await open(async (page) => {
      const { document: doc } = page;
      const byId = id => doc.getElementById(id);
      const hostFrame = [...document.querySelectorAll('iframe')].find(f => f.contentWindow === page);
      expect(Boolean(hostFrame), 'Fixture host iframe must exist');
      await waitFor(doc, () => !byId('learning-modes').hidden && byId('player-embed').firstElementChild);

      const workspace = byId('study-workspace');
      let fsActive = null;
      Object.defineProperties(doc, {
        fullscreenElement: { get: () => fsActive, configurable: true },
        fullscreenEnabled: { value: true, configurable: true },
      });
      const setFs = (el) => {
        fsActive = el;
        doc.dispatchEvent(new page.Event('fullscreenchange'));
      };
      workspace.requestFullscreen = async () => setFs(workspace);
      doc.exitFullscreen = async () => setFs(null);

      emitPlayer(page, { event: 'onReady' });
      byId('mode-understand').click();

      const dock = byId('learning-frame-dock');
      const handle = byId('frame-actions-handle');
      const actions = byId('learning-frame-actions');
      const fsBtn = byId('learning-fullscreen');
      const controlsToggle = byId('fullscreen-controls-toggle');
      const videoControls = byId('video-controls');
      const player = byId('player');
      const caption = byId('learning-caption');
      const captionToggle = byId('toggle-caption-visibility');

      // 1 & 2. Fullscreen icon button is immediately visible and directly clickable in normal window, clear of YouTube gear.
      equal([dock.dataset.available, dock.dataset.hasActions, dock.dataset.open, handle.hidden], ['true', 'false', 'false', true]);
      equal(page.getComputedStyle(fsBtn).pointerEvents, 'auto');
      const playerHeightHidden = player.getBoundingClientRect().height;
      const fsRectNormal = fsBtn.getBoundingClientRect();
      const hitFsNormal = doc.elementFromPoint(fsRectNormal.left + fsRectNormal.width / 2, fsRectNormal.top + fsRectNormal.height / 2);
      expect(fsBtn.contains(hitFsNormal), `Fullscreen button must be directly clickable in normal mode: got #${hitFsNormal?.id}`);
      const playerRect = player.getBoundingClientRect();
      expect(fsRectNormal.right < playerRect.right - 200,
        `Fullscreen button must stay clear of YouTube top-right gear at 1366px: fs.right=${fsRectNormal.right}, player.right=${playerRect.right}`);
      expect(fsRectNormal.bottom < playerRect.bottom - 100,
        `Fullscreen button must stay clear of YouTube bottom-right menu: fs.bottom=${fsRectNormal.bottom}, player.bottom=${playerRect.bottom}`);

      // The initial preview teaches the entry point. A quiet dock then yields the player.
      fsBtn.click();
      equal([doc.fullscreenElement === workspace, dock.dataset.hasActions, dock.dataset.open, handle.hidden], [true, 'true', 'true', false]);
      expect(byId('watch-bar').contains(fsBtn), 'Exit belongs to the single watch row');
      player.dispatchEvent(new page.PointerEvent('pointerdown', { bubbles: true }));
      equal(dock.dataset.open, 'false');
      equal(page.getComputedStyle(actions).pointerEvents, 'none');
      const hiddenActionsRect = actions.getBoundingClientRect();
      const hitHiddenActions = doc.elementFromPoint(hiddenActionsRect.left + hiddenActionsRect.width / 2, hiddenActionsRect.top + hiddenActionsRect.height / 2);
      expect(!actions.contains(hitHiddenActions), `Hidden Study Options actions must not intercept pointer: got #${hitHiddenActions?.id}`);
      dock.dispatchEvent(new page.PointerEvent('pointerenter', { pointerType: 'mouse', bubbles: false }));
      equal([dock.dataset.open, page.getComputedStyle(actions).pointerEvents], ['true', 'auto']);
      fsBtn.click();
      equal([doc.fullscreenElement, Math.round(player.getBoundingClientRect().height)], [null, Math.round(playerHeightHidden)]);

      // Short English caption shrinks tightly to content and does not block clicks anywhere.
      emitPlayer(page, { event: 'infoDelivery', info: { currentTime: 3.0, playerState: 1, videoData: { video_id: VIDEO_A } } });
      equal([caption.hidden, caption.textContent, caption.classList.contains('caption-scrollable')], [false, 'Hello world.', false]);
      equal(page.getComputedStyle(caption).pointerEvents, 'none');
      const shortCapRect = caption.getBoundingClientRect();
      expect(shortCapRect.width < playerRect.width * 0.45,
        `Short caption should shrink to content: width=${shortCapRect.width}, player=${playerRect.width}`);
      const center = rect => rect.left + rect.width / 2;
      expect(Math.abs(center(shortCapRect) - center(playerRect)) <= 1, 'Short caption must be centered');
      const hitMenuShort = doc.elementFromPoint(playerRect.right - 80, playerRect.bottom - 90);
      expect(!caption.contains(hitMenuShort), `Short caption must not block YouTube menu zone: got #${hitMenuShort?.id}`);

      // The bilingual caption is centered and keeps its settings across temporary hide/show.
      const savedSize = byId('caption-size').value;
      const savedOpacity = byId('caption-opacity').value;
      const savedPlacement = byId('caption-placement').value;
      try {
        byId('caption-size').value = '125';
        byId('caption-size').dispatchEvent(new page.Event('change', { bubbles: true }));
        byId('caption-opacity').value = '55';
        byId('caption-opacity').dispatchEvent(new page.Event('input', { bubbles: true }));
        byId('caption-placement').value = 'high';
        byId('caption-placement').dispatchEvent(new page.Event('change', { bubbles: true }));
        byId('toggle-bilingual').click();
        emitPlayer(page, { event: 'infoDelivery', info: { currentTime: 8.0, playerState: 1, videoData: { video_id: VIDEO_A } } });

        const storedBeforeHide = page.localStorage.getItem('elis:caption-settings:1');
        const longCapRect = caption.getBoundingClientRect();
        expect(Math.abs(center(longCapRect) - center(playerRect)) <= 1, 'Long caption must be centered');

        // Temporary hide removes both visual cover and pointer blocking without touching saved settings.
        captionToggle.click();
        equal([
          caption.hidden,
          caption.classList.contains('caption-scrollable'),
          captionToggle.getAttribute('aria-label'),
          page.getComputedStyle(captionToggle.querySelector('.icon-caption-visible')).display,
          page.getComputedStyle(captionToggle.querySelector('.icon-caption-hidden')).display === 'none',
          page.localStorage.getItem('elis:caption-settings:1'),
          byId('toggle-bilingual').getAttribute('aria-pressed'),
        ], [true, false, 'Show subtitles (Elis)', 'none', false, storedBeforeHide, 'false']);
        equal(page.localStorage.getItem(SUBTITLE_DISPLAY_KEY), 'bilingual');

        // Show again restores exact language, scale, opacity, placement, and character colors.
        captionToggle.click();
        equal([
          caption.hidden,
          captionToggle.getAttribute('aria-label'),
          page.getComputedStyle(captionToggle.querySelector('.icon-caption-visible')).display === 'none',
          page.getComputedStyle(captionToggle.querySelector('.icon-caption-hidden')).display,
          caption.dataset.placement,
          caption.style.getPropertyValue('--caption-scale'),
          caption.style.getPropertyValue('--caption-opacity'),
          Boolean(caption.querySelector('.caption-en') && caption.querySelector('.caption-vi')),
          [...caption.querySelectorAll('.subtitle-speaker')].slice(0, 2).map(s => s.style.color),
          page.localStorage.getItem('elis:caption-settings:1'),
        ], [false, 'Hide subtitles (Elis)', false, 'none', 'high', '1.25', '0.55', true, ['rgb(238, 167, 203)', 'rgb(253, 162, 103)'], storedBeforeHide]);

        // Test 360x768 & 844x390 layout: zero horizontal overflow, actions stay clear of right gear, long caption scrolls at 360px.
        for (const [width, height] of [[844, 390], [360, 768]]) {
          hostFrame.style.width = `${width}px`;
          hostFrame.style.height = `${height}px`;
          expect(doc.documentElement.scrollWidth <= doc.documentElement.clientWidth + 1,
            `Horizontal overflow at ${width}x${height}: ${doc.documentElement.scrollWidth} > ${doc.documentElement.clientWidth}`);
          const pRect = player.getBoundingClientRect();
          const fRect = fsBtn.getBoundingClientRect();
          expect(fRect.width >= 32 && fRect.right < pRect.right - 56,
            `Fullscreen button must be visible and clear of right gear at ${width}x${height}: fs.right=${fRect.right}, player.right=${pRect.right}`);
          expect(Math.abs(center(caption.getBoundingClientRect()) - center(pRect)) <= 1,
            `Caption must be centered at ${width}x${height}`);
          if (width === 360) {
            byId('caption-size').value = '150';
            byId('caption-size').dispatchEvent(new page.Event('change', { bubbles: true }));
            expect(caption.scrollHeight > caption.clientHeight && caption.classList.contains('caption-scrollable'),
              'Long caption at 360x768 150% must stay scrollable');
            captionToggle.click();
            equal([caption.hidden, caption.classList.contains('caption-scrollable')], [true, false]);
            captionToggle.click();
            equal(caption.hidden, false);
          }
        }
      } finally {
        hostFrame.style.width = '1366px';
        hostFrame.style.height = '768px';
        byId('caption-size').value = savedSize;
        byId('caption-size').dispatchEvent(new page.Event('change', { bubbles: true }));
        byId('caption-opacity').value = savedOpacity;
        byId('caption-opacity').dispatchEvent(new page.Event('input', { bubbles: true }));
        byId('caption-placement').value = savedPlacement;
        byId('caption-placement').dispatchEvent(new page.Event('change', { bubbles: true }));
        if (byId('toggle-bilingual').getAttribute('aria-pressed') === 'true') byId('subtitle-mode-en').click();
      }

      // Fullscreen enter, Study Options pinned open, Escape closes menu then exits fullscreen cleanly.
      fsBtn.click();
      equal([doc.fullscreenElement === workspace, controlsToggle.hidden], [true, false]);
      byId('learning-modes').hidden = true;
      controlsToggle.click();
      equal(doc.activeElement === doc.querySelector('#caption-settings > summary'), true);
      controlsToggle.click();
      byId('learning-modes').hidden = false;
      controlsToggle.click();
      equal([videoControls.hidden, dock.dataset.open], [false, 'true']);
      workspace.dispatchEvent(new page.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
      equal([videoControls.hidden, doc.fullscreenElement === workspace, doc.activeElement === byId('watch-more-toggle')], [true, true, true]);
      workspace.dispatchEvent(new page.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
      equal(doc.fullscreenElement, null);

      // Dictation & Review: hovering/toggling handle preserves draft text, selection, focus, and player height.
      byId('mode-dictation').click();
      if (byId('learning-sidebar').hidden) byId('learning-drawer-toggle').click();
      const draft = byId('learning-draft');
      draft.focus();
      draft.value = 'Hello world';
      draft.dispatchEvent(new page.Event('input', { bubbles: true }));
      draft.setSelectionRange(2, 7);
      const dictPlayerHeight = player.getBoundingClientRect().height;
      dock.dispatchEvent(new page.PointerEvent('pointerenter', { pointerType: 'mouse', bubbles: false }));
      handle.dispatchEvent(new page.MouseEvent('mousedown', { bubbles: true, cancelable: true }));
      handle.click();
      equal([
        draft.value,
        doc.activeElement === draft,
        draft.selectionStart,
        draft.selectionEnd,
        Math.round(player.getBoundingClientRect().height),
      ], ['Hello world', true, 2, 7, Math.round(dictPlayerHeight)]);

      // Switching video resets temporary caption hide state and collapses dock.
      byId('mode-understand').click();
      captionToggle.click();
      equal(captionToggle.getAttribute('aria-label'), 'Show subtitles (Elis)');
      byId('library-toggle').click();
      const videoBBtn = [...byId('video-library').querySelectorAll('button')].find(b => b.textContent.includes(VIDEO_B));
      expect(Boolean(videoBBtn), 'Video B library button must exist');
      videoBBtn.click();
      await waitFor(doc, () => byId('video-id').textContent === VIDEO_B && !byId('watch-bar').hidden);
      equal([captionToggle.getAttribute('aria-label'), dock.dataset.open], ['Hide subtitles (Elis)', 'false']);
    }, { width: 1366, height: 768 });
  }));

test('2a.2 Xem hiểu: bù mốc làm tròn giây bản chép lời YouTube để không đổi câu sớm, giữ sạch khoảng nghỉ và giữ nguyên nguồn SRT chính xác', () => {
  const ytAdjacent = [
    { id: 'cue-1', startMs: 10000, endMs: 14000, text: "Today I'm very happy." },
    { id: 'cue-2', startMs: 14000, endMs: 18000, text: 'Let us keep going.' },
    { id: 'cue-3', startMs: 22000, endMs: 25000, text: 'After a silence gap.' },
  ];
  equal(resolveWatchCaptionCue(ytAdjacent, 10000, YOUTUBE_TRANSCRIPT_LABEL)?.id, 'cue-1');
  equal(resolveWatchCaptionCue(ytAdjacent, 14000, YOUTUBE_TRANSCRIPT_LABEL)?.id, 'cue-1');
  equal(resolveWatchCaptionCue(ytAdjacent, 14450, YOUTUBE_TRANSCRIPT_LABEL)?.id, 'cue-1');
  equal(resolveWatchCaptionCue(ytAdjacent, 14500, YOUTUBE_TRANSCRIPT_LABEL)?.id, 'cue-2');
  equal(resolveWatchCaptionCue(ytAdjacent, 18450, YOUTUBE_TRANSCRIPT_LABEL)?.id, 'cue-2');
  equal(resolveWatchCaptionCue(ytAdjacent, 18500, YOUTUBE_TRANSCRIPT_LABEL), null);
  equal(resolveWatchCaptionCue(ytAdjacent, 21900, YOUTUBE_TRANSCRIPT_LABEL), null);
  equal(resolveWatchCaptionCue(ytAdjacent, 22500, YOUTUBE_TRANSCRIPT_LABEL)?.id, 'cue-3');

  // Non-YouTube SRT and sub-second YouTube transcripts keep exact cueAt boundaries.
  equal(resolveWatchCaptionCue(ytAdjacent, 14000, 'manual.srt')?.id, 'cue-2');
  const preciseYt = [
    { id: 'cue-1', startMs: 10250, endMs: 14120, text: 'Precise one.' },
    { id: 'cue-2', startMs: 14120, endMs: 18000, text: 'Precise two.' },
  ];
  equal(resolveWatchCaptionCue(preciseYt, 14120, YOUTUBE_TRANSCRIPT_LABEL)?.id, 'cue-2');

  // Same-second collision (+1ms from buildTranscriptSrt) still recognized as whole-second YouTube transcript.
  const sameSecond = [
    { id: 'cue-1', startMs: 1000, endMs: 3000, text: 'First.' },
    { id: 'cue-2', startMs: 1001, endMs: 3000, text: 'Second.' },
    { id: 'cue-3', startMs: 3000, endMs: 6000, text: 'Third.' },
  ];
  equal(resolveWatchCaptionCue(sameSecond, 3200, YOUTUBE_TRANSCRIPT_LABEL)?.id, 'cue-2');
  equal(resolveWatchCaptionCue(sameSecond, 3500, YOUTUBE_TRANSCRIPT_LABEL)?.id, 'cue-3');
});

test('Fix 02 logic: ghép câu dở cùng lượt nói, tách khi đổi vai/dấu kết/nghỉ/quá dài/nghi ngờ, giữ từ lặp và bảo vệ cue cũ', () => {
  const cue = (id, startMs, endMs, text) => ({ id, index: Number(id.split('-')[1]), startMs, endMs, text });

  // 1. Merge incomplete 3-cue conditional & 2-cue clause, keep repeated word verbatim, separate complete sentences & Q&A.
  const mixed = [
    cue('cue-1', 1000, 3000, 'If I had known'),
    cue('cue-2', 3000, 5000, 'you were coming'),
    cue('cue-3', 5000, 7200, 'I would have waited for you.'),
    cue('cue-4', 7200, 9000, "I don't know"),
    cue('cue-5', 9000, 11000, 'what to say.'),
    cue('cue-6', 11000, 13000, 'Are you ready?'),
    cue('cue-7', 13000, 15000, "Yes, let's go."),
    cue('cue-8', 15000, 17000, 'And if I did have'),
    cue('cue-9', 17000, 19000, 'have something to tell.'),
  ];
  const groups = buildDictationGroups(mixed, { srtVersion: 2 });
  equal(groups.map(g => [g.id, g.cueIds, g.startMs, g.endMs, g.text]), [
    ['grp:v2:cue-1+cue-2+cue-3', ['cue-1', 'cue-2', 'cue-3'], 1000, 7200, 'If I had known you were coming I would have waited for you.'],
    ['grp:v2:cue-4+cue-5', ['cue-4', 'cue-5'], 7200, 11000, "I don't know what to say."],
    ['cue-6', ['cue-6'], 11000, 13000, 'Are you ready?'],
    ['cue-7', ['cue-7'], 13000, 15000, "Yes, let's go."],
    ['grp:v2:cue-8+cue-9', ['cue-8', 'cue-9'], 15000, 19000, 'And if I did have have something to tell.'],
  ]);
  // Lookup maps both group ID and any member cue ID back to its group.
  equal(findDictationItem(groups, 'cue-2')?.id, 'grp:v2:cue-1+cue-2+cue-3');
  equal(findDictationItem(groups, 'grp:v2:cue-4+cue-5')?.anchorCueId, 'cue-4');

  // 2. Must-split samples: speaker markers, translation speaker change, silence gap > 600ms, sound-only, long cues, unpunctuated long auto-caption.
  const mustSplit = [
    cue('cue-1', 1000, 3000, 'Anais: Wait a second'),
    cue('cue-2', 3000, 5000, 'Darwin: what happened'),
    cue('cue-3', 5000, 7000, '- Hold on'),
    cue('cue-4', 7000, 9000, '- no way'),
    cue('cue-5', 9000, 11000, "I don't know"),
    cue('cue-6', 12000, 14000, 'what to say.'), // 1000ms silence gap -> split
    cue('cue-7', 14000, 16000, '[Music]'),
    cue('cue-8', 16000, 18000, 'and then we walked away'),
    cue('cue-9', 18000, 27000, 'these guys are fully grown adults and they drive cars around town every single morning'),
    cue('cue-10', 27000, 29000, 'while everyone watches from home'),
  ];
  const splitGroups = buildDictationGroups(mustSplit, { srtVersion: 1 });
  equal(splitGroups.every(g => !g.isGroup), true);

  // Translation speaker change prevents merging even when English lines lack labels.
  const twoSpeakers = [
    cue('cue-1', 1000, 3000, "I don't know"),
    cue('cue-2', 3000, 5000, 'what to say.'),
  ];
  const speakerSplit = buildDictationGroups(twoSpeakers, {
    srtVersion: 1,
    translations: { lines: { 'cue-1': { vi: '**Anais**: Em không biết' }, 'cue-2': { vi: '**Darwin**: nói gì nữa.' } } },
  });
  equal(speakerSplit.map(g => g.id), ['cue-1', 'cue-2']);

  // 3. Legacy protected cues stay ungrouped so old drafts and review cards keep original single-cue scope.
  const protectedGroups = buildDictationGroups(mixed.slice(0, 5), { srtVersion: 2, protectedCueIds: ['cue-2'] });
  equal(protectedGroups.map(g => g.id), ['cue-1', 'cue-2', 'cue-3', 'grp:v2:cue-4+cue-5']);

  // 4. Key parser & validator accept valid consecutive group keys and reject bad versions/gaps/duplicates.
  equal(parseDictationGroupId('grp:v2:cue-1+cue-2'), { srtVersion: 2, cueIds: ['cue-1', 'cue-2'] });
  equal(parseDictationGroupId('grp:v2:cue-1'), null);
  equal(parseDictationGroupId('grp:v2:cue-1+cue-1'), null);
  equal(isValidDictationKey('grp:v2:cue-1+cue-2+cue-3', mixed, 2), true);
  equal(isValidDictationKey('grp:v1:cue-1+cue-2+cue-3', mixed, 2), false);
  equal(isValidDictationKey('grp:v2:cue-1+cue-3', mixed, 2), false);
});

test('Fix 02 tích hợp 2a.3 + 2b.1 + 2b.2: phát trọn đoạn, Enter/💡/👁 chấm đúng, Sau nhảy qua nhóm, lưu tách khóa, ôn tập & bảo toàn dữ liệu cũ', () =>
  withStudy(async ({ library, open, emitPlayer, commands }) => {
    const srt = parseSrt([
      '1\n00:00:02,000 --> 00:00:04,000\nIf I had known',
      '2\n00:00:04,000 --> 00:00:06,000\nyou were coming',
      '3\n00:00:06,000 --> 00:00:08,000\nI would have waited for you.',
      '4\n00:00:08,000 --> 00:00:10,000\nNext standalone sentence.',
    ].join('\n\n'));
    await library.upsertVideo(VIDEO_A);
    await library.saveVideoSrt(VIDEO_A, srt, { fileName: YOUTUBE_TRANSCRIPT_LABEL });
    const savedA = await library.saveEpisode(VIDEO_A, { title: 'Tập Fix 02', startCueId: 'cue-1', endCueId: 'cue-4' });
    const epA = savedA.activeEpisodeId;
    await library.saveStudyProgress(VIDEO_A, { mode: 'understand', episodeId: epA, srtVersion: 1, cueId: 'cue-1' });

    // Video B has legacy single-cue dictation progress + review card on cue-2 -> must stay ungrouped!
    await library.upsertVideo(VIDEO_B);
    await library.saveVideoSrt(VIDEO_B, srt);
    const savedB = await library.saveEpisode(VIDEO_B, { title: 'Tập Legacy', startCueId: 'cue-1', endCueId: 'cue-4' });
    const epB = savedB.activeEpisodeId;
    await library.saveStudyProgress(VIDEO_B, {
      mode: 'dictation',
      episodeId: epB,
      srtVersion: 1,
      dictationCueId: 'cue-2',
      dictationAttempt: {
        cueId: 'cue-2',
        value: 'you were',
        checkedValue: 'you were',
        incrementAttempt: true,
        firstResult: { expectedWords: 3, matchedWords: 2, wrongWords: 0, missingWords: 1, extraWords: 0, punctuationErrors: 0, complete: false },
        lastResult: { expectedWords: 3, matchedWords: 2, wrongWords: 0, missingWords: 1, extraWords: 0, punctuationErrors: 0, complete: false },
      },
      reviewUpdate: { cueId: 'cue-2', starred: true },
    });

    await open(async (page) => {
      const { document: doc } = page;
      const byId = id => doc.getElementById(id);
      await waitFor(doc, () => !byId('watch-bar').hidden && byId('player-embed').firstElementChild);
      emitPlayer(page, { event: 'onReady' });
      // Watch at 5.0s -> inside cue-2 (middle of group 1..3), click Luyện đoạn này -> opens merged group (1 / 2)!
      emitPlayer(page, { event: 'infoDelivery', info: { currentTime: 5.0, duration: 20, playerState: 2, videoData: { video_id: VIDEO_A } } });
      const beforePractice = commands.length;
      byId('practice-here').click();
      equal(byId('learning-position').textContent, '1 / 2');
      // Replay range spans cue-1..cue-3 (2.0s..8.0s) with Fix 01 padding -> 2.0s (clamped to ep start) .. 8.5s.
      equal(commands.slice(beforePractice).find(c => c.func === 'seekTo')?.args, [2, true]);

      // 2b.1 hint (💡) and Enter grading work on full merged sentence, persisting under distinct group key.
      const draft = byId('learning-draft');
      draft.value = 'If I had known you were';
      draft.dispatchEvent(new page.Event('input', { bubbles: true }));
      byId('dictation-hint-letter').click();
      expect(byId('dictation-hint-output').textContent.includes('c_____'), `Expected letter hint for "coming", got ${byId('dictation-hint-output').textContent}`);
      draft.dispatchEvent(new page.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
      equal(byId('dictation-feedback').hidden, false);

      byId('sidebar-more-toggle').click();
      byId('practice-sequential').click();
      // Complete the merged sentence -> Sau jumps directly to cue-4 (position 2 / 2)!
      draft.value = 'If I had known you were coming I would have waited for you.';
      draft.dispatchEvent(new page.Event('input', { bubbles: true }));
      draft.dispatchEvent(new page.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
      byId('learning-next').click();
      equal(byId('learning-position').textContent, '2 / 2');

      // 2b.2 review queue includes the missed/hinted merged group and plays its full range.
      byId('mode-review').click();
      equal(byId('learning-position').textContent, '1 / 1');
      const beforeRev = commands.length;
      byId('learning-replay').click();
      equal(commands.slice(beforeRev).find(c => c.func === 'seekTo')?.args, [2, true]);
      byId('review-ready-input').click();
      draft.value = 'If I had known you were coming I would have waited for you.';
      draft.dispatchEvent(new page.Event('input', { bubbles: true }));
      draft.dispatchEvent(new page.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
      await waitFor(doc, () => !byId('review-outcome-status').hidden);
      expect(!byId('review-outcome-status').hidden, 'Review outcome must appear for merged group');
    });

    // Verify stored progress uses distinct group key (never shared with single-cue 'cue-1'), and source cues/IDs are untouched.
    const storedA = await library.getVideo(VIDEO_A);
    equal(storedA.srt.cues.map(c => c.id), ['cue-1', 'cue-2', 'cue-3', 'cue-4']);
    const epData = storedA.studyProgress.episodes[epA];
    const groupKey = 'grp:v1:cue-1+cue-2+cue-3';
    expect(Boolean(epData.dictation[groupKey]), 'Merged group progress must persist under grp:v1:cue-1+cue-2+cue-3');
    equal(epData.dictation['cue-1'], undefined);
    expect(Boolean(epData.review?.cards?.[groupKey]?.nextDueDay), 'Merged group review card must be scheduled under group key');

    // Reopen VIDEO_B (legacy single-cue progress on cue-2): must stay ungrouped (4 items) and preserve legacy draft + single-cue review!
    await open(async (page) => {
      const { document: doc } = page;
      const byId = id => doc.getElementById(id);
      await waitFor(doc, () => !byId('learning-modes').hidden && byId('player-embed').firstElementChild);
      byId('library-toggle').click();
      const btnB = [...byId('video-library').querySelectorAll('button')].find(b => b.textContent.includes(VIDEO_B));
      btnB.click();
      await waitFor(doc, () => byId('video-id').textContent === VIDEO_B && !byId('learning-drawer').hidden);
      if (byId('learning-sidebar').hidden) byId('learning-drawer-toggle').click();
      equal([byId('learning-position').textContent, byId('learning-draft').value], ['2 / 4', 'you were']);
      byId('mode-review').click();
      equal(byId('learning-position').textContent, '1 / 1');
      byId('review-ready-input').click();
      const draft = byId('learning-draft');
      draft.value = 'you were coming';
      draft.dispatchEvent(new page.Event('input', { bubbles: true }));
      draft.dispatchEvent(new page.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
      await waitFor(doc, () => !byId('review-outcome-status').hidden);
      expect(byId('review-outcome-status').textContent.includes('3d') || byId('review-outcome-status').textContent.includes('Correct'),
        `Legacy single-cue review must still grade against original cue-2 text: got "${byId('review-outcome-status').textContent}"`);
    });
  }));

test('Vá 9.76: siết điều kiện ghép câu, bảo toàn nhóm đã học khi đổi bản dịch (cùng tab & tải lại) và chọn đúng câu sau khi tua', () =>
  withStudy(async ({ library, open, emitPlayer }) => {
    // 1. Tightened Fix 02 rules: reject loose lowercase, reply after auxiliary, and sound annotation with words;
    //    keep preserved learned groups intact even after stricter rules.
    for (const pair of [
      ['we are home', 'the phone is ringing'],
      ['can you', 'no I cannot'],
      ['I was just', '[Music] waiting for you'],
    ]) {
      const cues = parseSrt(makeSrt(pair)).cues;
      equal(buildDictationGroups(cues).map(it => it.id), ['cue-1', 'cue-2']);
    }
    const alreadyLearned = buildDictationGroups(
      parseSrt(makeSrt(['we are home', 'the phone is ringing', 'and then we left.'])).cues,
      { srtVersion: 1, preservedGroupIds: ['grp:v1:cue-1+cue-2'] },
    );
    equal(alreadyLearned.map(it => it.id), ['grp:v1:cue-1+cue-2', 'cue-3']);

    // 2. Preserving learned group draft & review card across speaker-splitting translation import (reload + same tab).
    await library.upsertVideo(VIDEO_A);
    await library.saveVideoSrt(VIDEO_A, parseSrt(makeSrt(['I was very', 'happy.', 'Then I left.'])));
    const { activeEpisodeId: epA } = await library.saveEpisode(VIDEO_A, { title: 'Preserve Group', startCueId: 'cue-1', endCueId: 'cue-3' });
    const grpId = 'grp:v1:cue-1+cue-2';
    await library.saveStudyProgress(VIDEO_A, {
      episodeId: epA,
      srtVersion: 1,
      mode: 'dictation',
      dictationCueId: grpId,
      dictationAttempt: { cueId: grpId, value: 'I was ve' },
      reviewUpdate: { cueId: grpId, starred: true },
    });
    const exp = await library.createTranslationExport(VIDEO_A, { episodeId: epA, schemaVersion: 2 });
    await library.saveEpisodeTranslations(VIDEO_A, {
      episodeId: epA,
      rawText: JSON.stringify({
        episodeId: epA,
        exportId: exp.translationExports.at(-1).exportId,
        part: 1,
        characters: {
          Anais: { role: 'Main', pronouns: 'em', color: '#A8D5FF' },
          Darwin: { role: 'Main', pronouns: 'anh', color: '#FFD5AA' },
        },
        lines: [
          { id: 'cue-1', vi: 'Anais: Em đã rất' },
          { id: 'cue-2', vi: 'Darwin: vui.' },
          { id: 'cue-3', vi: 'Darwin: Rồi em đi.' },
        ],
      }),
    });
    await open(async (page) => {
      const doc = page.document;
      const byId = id => doc.getElementById(id);
      await waitFor(doc, () => !byId('learning-modes').hidden && byId('player-embed').firstElementChild);
      if (byId('learning-sidebar').hidden) byId('learning-drawer-toggle').click();
      equal([byId('learning-position').textContent, byId('learning-draft').value], ['1 / 2', 'I was ve']);
      byId('mode-review').click();
      equal(byId('learning-position').textContent, '1 / 1');
    });

    // 3. Confirmed saved-position seek, native scrub, continuous play without jumping backward, and exact SRT.
    await library.upsertVideo(VIDEO_B);
    const ytAdjacent = parseSrt([
      '1\n00:00:02,000 --> 00:00:04,000\nFirst.',
      '2\n00:00:04,000 --> 00:00:06,000\nSecond.',
      '3\n00:00:06,000 --> 00:00:08,000\nThird.',
    ].join('\n\n'));
    await library.saveVideoSrt(VIDEO_B, ytAdjacent, { fileName: YOUTUBE_TRANSCRIPT_LABEL });
    const { activeEpisodeId: epB } = await library.saveEpisode(VIDEO_B, { title: 'Seek Target', startCueId: 'cue-1', endCueId: 'cue-3' });
    await library.saveStudyProgress(VIDEO_B, {
      episodeId: epB,
      srtVersion: 1,
      mode: 'understand',
      cueId: 'cue-2',
      savedPosition: { episodeId: epB, srtVersion: 1, cueId: 'cue-2', timeMs: 4000 },
    });
    await open(async (page) => {
      const doc = page.document;
      const byId = id => doc.getElementById(id);
      await waitFor(doc, () => !byId('learning-modes').hidden && byId('player-embed').firstElementChild);
      byId('library-toggle').click();
      const btnB = [...byId('video-library').querySelectorAll('button')].find(b => b.textContent.includes(VIDEO_B));
      btnB.click();
      await waitFor(doc, () => byId('video-id').textContent === VIDEO_B && !byId('watch-bar').hidden);
      emitPlayer(page, { event: 'onReady' });
      const time = (t, playerState = 2) => emitPlayer(page, {
        event: 'infoDelivery',
        info: { currentTime: t, duration: 12, playerState, videoData: { video_id: VIDEO_B } },
      });
      time(2.5, 2);
      byId('restore-position').click();
      // Stale tick before destination confirms, then exact 4.0s confirmation -> caption, Note & Luyện đoạn này all target cue-2!
      time(2.6, 2);
      time(4.0, 2);
      equal(byId('learning-caption').textContent, 'Second.');
      // Continuing playback forward from 4.0s never jumps backward to cue-1, and holds cue-2 across continuous boundary 6.2s -> cue-3 at 6.5s.
      time(4.2, 1);
      equal(byId('learning-caption').textContent, 'Second.');
      time(5.8, 1);
      time(6.2, 1);
      equal(byId('learning-caption').textContent, 'Second.');
      time(6.5, 1);
      equal(byId('learning-caption').textContent, 'Third.');
      // Native YouTube backward scrub to 4.0s lands immediately on cue-2 and practice-here opens 2 / 3.
      time(4.0, 2);
      equal(byId('learning-caption').textContent, 'Second.');
      byId('note-quick-save').click();
      await waitFor(doc, () => byId('note-quick-status').textContent === 'Added to Notebook');
      byId('practice-here').click();
      equal(byId('learning-position').textContent, '2 / 3');
    });
    const savedNotes = (await library.getVideo(VIDEO_B)).notes ?? {};
    expect(Boolean(savedNotes[`${epB}/1/cue-2`]), 'Quick Note at confirmed seek 4.0s must save cue-2');
  }));

test('Vá 9.78: mở vị trí chờ xác nhận đích (khóa Luyện/Note, đã ở đích, quá hạn/thử lại/đổi video) và tua ngắn khi tạm dừng trên YouTube', () =>
  withLibrary(async (library) => {
    const ytAdjacent = parseSrt([
      '1\n00:00:02,000 --> 00:00:04,000\nFirst.',
      '2\n00:00:04,000 --> 00:00:06,000\nSecond.',
      '3\n00:00:06,000 --> 00:00:08,000\nThird.',
    ].join('\n\n'));
    await library.upsertVideo(VIDEO_A);
    await library.saveVideoSrt(VIDEO_A, ytAdjacent, { fileName: YOUTUBE_TRANSCRIPT_LABEL });
    const savedA = await library.saveEpisode(VIDEO_A, { title: 'Tua 978', startCueId: 'cue-1', endCueId: 'cue-3' });
    const epA = savedA.episodes[0];

    const frame = document.createElement('iframe');
    document.body.append(frame);
    try {
      const doc = frame.contentWindow.document;
      doc.body.append(doc.importNode(document.getElementById('study-workspace'), true));
      const byId = id => doc.getElementById(id);
      const seeks = [];
      const stubPlayer = {
        ready: true, isAd: false, playerState: 2, duration: 10,
        hideCaptions() {}, pause() { return true; },
        seekTo(s) { seeks.push(s); return true; },
        playSegment(s) { seeks.push(s); return true; },
      };
      const learning = createLearningView({
        document: doc, player: stubPlayer, saveProgress: async () => {}, selectEpisode: async () => {},
        seekTimeoutMs: 35,
      });
      const videoA = {
        videoId: VIDEO_A,
        srt: { version: 1, fileName: YOUTUBE_TRANSCRIPT_LABEL, cues: ytAdjacent.cues },
        episodes: [epA],
        studyProgress: {
          mode: 'understand',
          savedPosition: { episodeId: epA.id, srtVersion: 1, cueId: 'cue-2', timeMs: 4000 },
          episodes: {},
        },
      };
      learning.setContext(videoA, epA, ytAdjacent.cues);
      const emit = (currentTime, playerState = 2) => learning.observe({
        type: 'telemetry', currentTime, duration: 10, playerState, videoId: VIDEO_A, isAd: false,
      }, true);

      // 1. Stale 2.6s after restore-position (4.0s) keeps Luyện/Note locked and does not report "Đã mở" yet.
      emit(2.5, 2);
      byId('restore-position').click();
      equal(seeks.at(-1), 4);
      expect(byId('saved-position-status').textContent.includes('Opening'), byId('saved-position-status').textContent);
      equal([byId('practice-here').disabled, byId('note-quick-save').disabled], [true, true]);
      emit(2.6, 2);
      equal([byId('practice-here').disabled, byId('note-quick-save').disabled], [true, true]);

      // Timeout shows Retry; clicking Retry re-sends seekTo(4) and confirming 4.0s unlocks & reports "Đã mở".
      await new Promise(resolve => setTimeout(resolve, 55));
      equal([byId('watch-seek-status').hidden, byId('practice-here').disabled], [false, true]);
      byId('watch-seek-retry').click();
      equal([seeks.at(-1), byId('watch-seek-status').hidden], [4, true]);
      emit(4.0, 2);
      equal([byId('learning-caption').textContent, byId('practice-here').disabled], ['Second.', false]);
      expect(byId('saved-position-status').textContent.includes('Opened'), byId('saved-position-status').textContent);

      // Already at destination (4.0s) reports "Đã mở" immediately without locking.
      byId('restore-position').click();
      equal(byId('practice-here').disabled, false);
      expect(byId('saved-position-status').textContent.includes('Opened'), byId('saved-position-status').textContent);

      // 2. Short paused seek on YouTube (3.1s -> 4.0s) shows "Second." and playing forward never jumps back to "First.".
      emit(2.5, 2);
      emit(3.1, 2);
      emit(4.0, 2);
      equal(byId('learning-caption').textContent, 'Second.');
      emit(4.2, 1);
      equal(byId('learning-caption').textContent, 'Second.');

      // Pausing right at continuous boundary (3.8s playing -> 4.2s paused) keeps "First." (does not flicker forward).
      emit(2.5, 2);
      emit(3.8, 1);
      emit(4.2, 2);
      equal(byId('learning-caption').textContent, 'First.');

      // Switching video while restore seek is pending cancels timeout cleanly.
      emit(2.5, 2);
      byId('restore-position').click();
      const cuesB = [{ id: 'cue-1', startMs: 1000, endMs: 3000, text: 'Beta.' }];
      const epB = { id: 'ep-b', title: 'B', startCueId: 'cue-1', endCueId: 'cue-1', startMs: 1000, endMs: 3000, srtVersion: 1 };
      learning.setContext({ videoId: VIDEO_B, srt: { version: 1, cues: cuesB }, episodes: [epB], studyProgress: { mode: 'understand', episodes: {} } }, epB, cuesB);
      await new Promise(resolve => setTimeout(resolve, 55));
      equal(byId('watch-seek-status').hidden, true);
    } finally {
      frame.remove();
    }
  }));

test('Mục 9.81: tinh gọn Xem hiểu (Thêm), bố cục Nghe chép + xác nhận xóa câu đơn/nhóm, mục phụ bảng luyện và đo layout', () =>
  withStudy(async ({ library, open, emitPlayer }) => {
    // 3 cues: cue-1 + cue-2 merge into a Fix 02 group, cue-3 is a standalone cue.
    const ytSrt = parseSrt(
      '1\n00:00:02,000 --> 00:00:04,000\nIf I had known\n\n'
      + '2\n00:00:04,000 --> 00:00:06,500\nyou were coming.\n\n'
      + '3\n00:00:09,000 --> 00:00:12,000\nWe waited for you.\n',
    );
    ytSrt.sourceLabel = YOUTUBE_TRANSCRIPT_LABEL;
    await library.upsertVideo(VIDEO_A, { title: 'Video 981' });
    await library.saveVideoSrt(VIDEO_A, ytSrt);
    const saved = await library.saveEpisode(VIDEO_A, { title: 'Tập 1', startCueId: 'cue-1', endCueId: 'cue-3' });
    const episodeId = saved.activeEpisodeId;
    await library.saveStudyProgress(VIDEO_A, { mode: 'understand' });

    await open(async (page) => {
      const { document: doc } = page;
      const byId = id => doc.getElementById(id);
      const hostFrame = [...document.querySelectorAll('iframe')].find(f => f.contentWindow === page);
      await waitFor(doc, () => !byId('watch-bar').hidden && byId('player-embed').firstElementChild);

      // Core actions are one click away. Secondary commands stay in More.
      equal(byId('watch-speed'), null);
      for (const id of ['subtitle-mode-vi', 'subtitle-mode-en', 'toggle-bilingual', 'save-position', 'watch-more-toggle', 'practice-here']) {
        expect(byId('watch-bar').contains(byId(id)) && !byId('watch-more-menu').contains(byId(id)), `${id} must be directly on watch-bar`);
      }
      for (const id of ['toggle-caption-visibility', 'note-quick-save', 'notes-open', 'restore-position', 'retell-open', 'watch-continue', 'watch-review']) {
        expect(byId('watch-more-menu').contains(byId(id)), `${id} must be inside watch-more-menu`);
      }

      emitPlayer(page, { event: 'onReady' });
      emitPlayer(page, {
        event: 'initialDelivery',
        info: {
          currentTime: 2.5, duration: 20, playerState: 2,
          playbackRate: 1, availablePlaybackRates: [0.5, 0.75, 1, 1.25, 1.5],
          videoData: { video_id: VIDEO_A },
        },
      });
      // Native YouTube speed change in Xem hiểu syncs into #learning-speed.
      emitPlayer(page, { event: 'onPlaybackRateChange', info: 1.5 });

      // Open/close #watch-more-menu via click, outside click, keyboard ArrowDown & Escape, without pushing video height.
      const playerH0 = byId('player').getBoundingClientRect().height;
      byId('watch-more-toggle').click();
      equal([byId('watch-more-menu').hidden, byId('watch-more-toggle').getAttribute('aria-expanded')], [false, 'true']);
      equal(Math.round(byId('player').getBoundingClientRect().height), Math.round(playerH0));
      byId('player').dispatchEvent(new page.PointerEvent('pointerdown', { bubbles: true }));
      equal([byId('watch-more-menu').hidden, byId('watch-more-toggle').getAttribute('aria-expanded')], [true, 'false']);

      byId('watch-more-toggle').focus();
      byId('watch-more-toggle').dispatchEvent(new page.KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }));
      equal([byId('watch-more-menu').hidden, byId('watch-more-menu').contains(doc.activeElement)], [false, true]);
      doc.activeElement.dispatchEvent(new page.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
      equal([byId('watch-more-menu').hidden, doc.activeElement === byId('watch-more-toggle')], [true, true]);

      // Enter Nghe chép -> #learning-speed reflects 1.5x from YouTube.
      byId('practice-here').click();
      equal([byId('mode-dictation').getAttribute('aria-pressed'), byId('learning-speed').value], ['true', '1.5']);
      equal(byId('watch-more-menu').hidden, true);

      byId('sidebar-more-toggle').click();
      byId('practice-sequential').click();
      // Part 2: Priority order top-to-bottom: transport -> input -> navigate (Trước · pos · Sau), summary in collapsed <details>.
      const transport = doc.querySelector('.learning-transport');
      const input = byId('learning-draft');
      const nav = doc.querySelector('.learning-navigate');
      expect(transport.getBoundingClientRect().bottom <= input.getBoundingClientRect().top + 2, 'Transport must precede input');
      expect(input.getBoundingClientRect().bottom <= nav.getBoundingClientRect().top + 2, 'Input must precede navigation');
      equal(nav.contains(byId('learning-redo')), false);
      expect(byId('sidebar-more-menu').contains(byId('learning-redo')), 'learning-redo must be inside sidebar-more-menu');
      equal([byId('dictation-details').hidden, byId('dictation-details').open], [false, false]);
      equal(byId('learning-position').textContent, '1 / 2'); // Item 1 is merged group (cue-1 + cue-2), Item 2 is single cue-3.

      // Star + Note on grouped item 1, type + check + hint -> test reset confirmation & cancellation.
      byId('cue-star-toggle').click();
      await waitFor(doc, () => byId('cue-star-toggle').getAttribute('aria-pressed') === 'true');
      equal(byId('cue-star-toggle').textContent, '★ Prioritized');
      byId('sidebar-note-save').click();
      await waitFor(doc, () => (byId('sidebar-note-status').textContent || '').includes('Added to Notebook'));
      equal(byId('dictation-answer').hidden, true); // Note never reveals answer!

      input.focus();
      input.value = 'If I had';
      input.dispatchEvent(new page.Event('input', { bubbles: true }));
      input.dispatchEvent(new page.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
      byId('dictation-hint-letter').click();
      equal(byId('dictation-hint-output').hidden, false);

      // Open Xóa bài làm đoạn này -> default focus Hủy, separate from Skip confirm.
      byId('sidebar-more-toggle').click();
      byId('learning-redo').click();
      equal([
        byId('dictation-reset-confirm').hidden,
        byId('dictation-confirm').hidden,
        doc.activeElement === byId('dictation-reset-confirm-no'),
      ], [false, true, true]);
      expect(byId('dictation-reset-confirm-text').textContent.includes('typed text'), byId('dictation-reset-confirm-text').textContent);

      // Cancel via Hủy -> keeps draft & result.
      byId('dictation-reset-confirm-no').click();
      equal([byId('dictation-reset-confirm').hidden, input.value, byId('dictation-feedback').hidden], [true, 'If I had', false]);

      // Cancel via Escape -> keeps draft & result.
      byId('sidebar-more-toggle').click();
      byId('learning-redo').click();
      byId('dictation-reset-confirm-no').dispatchEvent(new page.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
      equal([byId('dictation-reset-confirm').hidden, input.value], [true, 'If I had']);

      // Switching segment cancels reset confirm without deleting item 1.
      byId('sidebar-more-toggle').click();
      byId('learning-redo').click();
      byId('learning-next').click(); // Opens Skip confirm -> closes reset confirm!
      equal([byId('dictation-reset-confirm').hidden, byId('dictation-confirm').hidden], [true, false]);
      byId('dictation-confirm-no').click();

      // Switching mode cancels reset confirm without deleting item 1.
      byId('sidebar-more-toggle').click();
      byId('learning-redo').click();
      byId('mode-understand').click();
      equal(byId('dictation-reset-confirm').hidden, true);
      byId('mode-dictation').click();
      equal(input.value, 'If I had');

      // Confirm reset on grouped item 1 -> clears ONLY dictation of item 1, preserves star & Note!
      byId('sidebar-more-toggle').click();
      byId('learning-redo').click();
      byId('dictation-reset-confirm-yes').click();
      equal([input.value, byId('dictation-feedback').hidden, byId('dictation-hint-output').hidden], ['', true, true]);
      equal(byId('cue-star-toggle').getAttribute('aria-pressed'), 'true'); // Review star untouched!

      // Move to single cue item 2 -> type, check, cancel then confirm reset -> clears single cue cleanly.
      byId('learning-next').click();
      byId('dictation-confirm-yes').click();
      equal(byId('learning-position').textContent, '2 / 2');
      input.value = 'We waited';
      input.dispatchEvent(new page.Event('input', { bubbles: true }));
      input.dispatchEvent(new page.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
      byId('sidebar-more-toggle').click();
      byId('learning-redo').click();
      byId('dictation-reset-confirm-yes').click();
      equal([input.value, byId('dictation-feedback').hidden], ['', true]);

      // Part 3: Suspect toggle in sidebar-more-menu + restore in Ôn tập + no reset in Ôn tập + listen-first preserved.
      byId('sidebar-more-toggle').click();
      byId('cue-suspect-toggle').click();
      equal(byId('cue-suspect-toggle').getAttribute('aria-pressed'), 'true');
      byId('mode-review').click();
      equal([byId('learning-redo').hidden, byId('review-suspect-box').hidden], [true, false]);
      // Restore suspect cue in Ôn tập.
      byId('review-suspect-list').querySelector('button').click();
      equal(byId('review-suspect-box').hidden, true);
      // Listen-first phase preserved when review queue has an item (item 1 is starred!).
      equal([byId('review-listen-box').hidden, byId('dictation-input-wrap').hidden], [false, true]);

      // Layout measurements across 1366x768, 360x768, 844x390 with popovers open in normal mode.
      for (const [width, height] of [[1366, 768], [360, 768], [844, 390]]) {
        hostFrame.style.width = `${width}px`;
        hostFrame.style.height = `${height}px`;
        byId('mode-understand').click();
        byId('watch-more-toggle').click();
        const wmRect = byId('watch-more-menu').getBoundingClientRect();
        expect(wmRect.width > 0 && wmRect.left >= 0 && wmRect.right <= width + 1,
          `watch-more-menu clipped at ${width}x${height}: [${wmRect.left}, ${wmRect.right}]`);
        byId('watch-more-toggle').click();

        byId('mode-dictation').click();
        if (byId('learning-sidebar').hidden) byId('learning-drawer-toggle').click();
        byId('sidebar-more-toggle').click();
        const smRect = byId('sidebar-more-menu').getBoundingClientRect();
        expect(smRect.width > 0 && smRect.left >= 0 && smRect.right <= width + 1,
          `sidebar-more-menu clipped at ${width}x${height}: [${smRect.left}, ${smRect.right}]`);
        byId('sidebar-more-toggle').click();
        expect(doc.documentElement.scrollWidth <= doc.documentElement.clientWidth + 1,
          `Horizontal overflow at ${width}x${height}`);
      }
      await new Promise(resolve => setTimeout(resolve, 60));
    }, { width: 1366, height: 768 });

    // Confirm Note was NOT deleted by dictation reset!
    const storedAfter = await library.getVideo(VIDEO_A);
    expect(Object.keys(storedAfter.notes ?? {}).length >= 1, 'Notes must survive dictation reset');
  }));

test('Vá 9.83: elementFromPoint mọi lệnh trong menu bảng luyện ở 360×768 (sau cuộn) và trả tiêu điểm đúng sau Lưu vị trí / mở bảng / hộp xác nhận', () =>
  withStudy(async ({ library, open, emitPlayer }) => {
    await library.upsertVideo(VIDEO_A, { title: 'Video 983' });
    await library.saveVideoSrt(VIDEO_A, parseSrt(makeSrt(['First sentence.', 'Second sentence.'])));
    const { activeEpisodeId: episodeId } = await library.saveEpisode(VIDEO_A, { title: 'Tập 983', startCueId: 'cue-1', endCueId: 'cue-2' });
    await library.saveStudyProgress(VIDEO_A, {
      episodeId, srtVersion: 1, mode: 'understand', cueId: 'cue-1',
      savedPosition: { episodeId, srtVersion: 1, cueId: 'cue-2', timeMs: 4300 },
    });

    // Case 1: Keyboard focus rules across both popovers.
    await open(async (page) => {
      const { document: doc } = page;
      const byId = id => doc.getElementById(id);
      await waitFor(doc, () => !byId('watch-bar').hidden && byId('player-embed').firstElementChild);
      emitPlayer(page, { event: 'onReady' });
      emitPlayer(page, { event: 'infoDelivery', info: { currentTime: 2.5, duration: 12, playerState: 2, videoData: { video_id: VIDEO_A } } });

      // Watch menu -> subtitle setting returns focus to #watch-more-toggle.
      byId('watch-more-toggle').focus();
      byId('watch-more-toggle').dispatchEvent(new page.KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }));
      byId('toggle-caption-visibility').focus();
      byId('toggle-caption-visibility').click();
      await new Promise(r => page.requestAnimationFrame(r));
      equal([byId('watch-more-menu').hidden, doc.activeElement.id], [true, 'watch-more-toggle']);

      // Tab / focusout to another control respects the new focus destination.
      byId('watch-more-toggle').click();
      equal(byId('watch-more-menu').hidden, false);
      byId('practice-here').focus();
      equal([byId('watch-more-menu').hidden, doc.activeElement.id], [true, 'practice-here']);

      // Sidebar menu -> Tạm bỏ khỏi ôn returns focus to #sidebar-more-toggle; Xóa bài keeps focus on Hủy.
      byId('practice-here').click();
      if (byId('learning-sidebar').hidden) byId('learning-drawer-toggle').click();
      const draft = byId('learning-draft');
      draft.value = 'Keep me';
      draft.dispatchEvent(new page.Event('input', { bubbles: true }));

      byId('sidebar-more-toggle').focus();
      byId('sidebar-more-toggle').dispatchEvent(new page.KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }));
      byId('cue-suspect-toggle').focus();
      byId('cue-suspect-toggle').click();
      await new Promise(r => page.requestAnimationFrame(r));
      equal([byId('sidebar-more-menu').hidden, doc.activeElement.id], [true, 'sidebar-more-toggle']);

      byId('sidebar-more-toggle').dispatchEvent(new page.KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }));
      byId('learning-redo').focus();
      byId('learning-redo').click();
      equal([byId('sidebar-more-menu').hidden, byId('dictation-reset-confirm').hidden, doc.activeElement.id],
        [true, false, 'dictation-reset-confirm-no']);
      byId('dictation-reset-confirm-no').click();
      equal([byId('dictation-reset-confirm').hidden, draft.value], [true, 'Keep me']);
    }, { width: 1366, height: 768 });

    // Case 2: Every item in #sidebar-more-menu is clickable via elementFromPoint at 360x768 after scrolling inside menu.
    await library.saveStudyProgress(VIDEO_A, { mode: 'understand' });
    await open(async (page) => {
      const { document: doc } = page;
      const byId = id => doc.getElementById(id);
      await waitFor(doc, () => !byId('watch-bar').hidden && byId('player-embed').firstElementChild);
      emitPlayer(page, { event: 'onReady' });
      emitPlayer(page, { event: 'infoDelivery', info: { currentTime: 2.5, duration: 12, playerState: 2, videoData: { video_id: VIDEO_A } } });
      byId('practice-here').click();
      if (byId('learning-sidebar').hidden) byId('learning-drawer-toggle').click();
      byId('sidebar-more-toggle').scrollIntoView({ block: 'center', behavior: 'instant' });
      await new Promise(r => page.requestAnimationFrame(r));
      byId('sidebar-more-toggle').click();
      const menu = byId('sidebar-more-menu');
      expect(!menu.contains(byId('sidebar-save-position')), 'Save must remain outside More');
      for (const id of ['cue-suspect-toggle', 'learning-redo']) {
        const item = byId(id);
        const mRect = menu.getBoundingClientRect();
        const iRect = item.getBoundingClientRect();
        if (iRect.bottom > mRect.bottom) menu.scrollTop += iRect.bottom - mRect.bottom + 4;
        const b = item.getBoundingClientRect();
        const hit = doc.elementFromPoint((b.left + b.right) / 2, (b.top + b.bottom) / 2);
        expect(item.contains(hit), `${id} obscured by ${hit?.id || hit?.tagName}`);
      }
    }, { width: 360, height: 768 });
  }));

test('Mục 9.85 phần 1: toàn màn hình Xem hiểu thu thanh lệnh trả chiều cao video, gọi bằng rê chuột/chạm/Tab, ghim khi chọn và Esc đúng lớp', async () => {
  const frame = document.createElement('iframe');
  document.body.append(frame);
  try {
    const win = frame.contentWindow;
    const doc = win.document;
    doc.body.append(doc.importNode(document.getElementById('study-workspace'), true));
    const byId = id => doc.getElementById(id);
    const dock = byId('learning-frame-dock');
    const handle = byId('frame-actions-handle');
    const panel = byId('learning-frame-actions');
    const videoControls = byId('video-controls');
    const watchBar = byId('watch-bar');
    const watchMoreMenu = byId('watch-more-menu');
    watchBar.hidden = false;

    let inFs = true;
    const fc = createFrameControls({
      document: doc,
      dock,
      handle,
      panel,
      videoControls,
      watchBar,
      isFullscreen: () => inFs,
      hideDelayMs: 40,
      leaveDelayMs: 25,
    });
    fc.setAvailable(true, { actions: true });

    // Quiet fullscreen: watchBar collapsed and inert.
    equal([dock.dataset.open, watchBar.dataset.fsOpen, watchBar.inert], ['false', 'false', true]);

    // Hover dock -> reveals watchBar; moving pointer onto watchBar pins it past hideDelayMs.
    dock.dispatchEvent(new win.PointerEvent('pointerenter', { pointerType: 'mouse', bubbles: true }));
    equal([dock.dataset.open, watchBar.dataset.fsOpen, watchBar.inert], ['true', 'true', false]);
    watchBar.dispatchEvent(new win.PointerEvent('pointerenter', { pointerType: 'mouse', bubbles: true }));
    await new Promise(r => setTimeout(r, 70));
    equal([dock.dataset.open, watchBar.dataset.fsOpen], ['true', 'true']);

    // Open submenu inside watchBar -> leaving pointer keeps bar pinned while submenu is open.
    watchMoreMenu.hidden = false;
    watchBar.dispatchEvent(new win.PointerEvent('pointerleave', { pointerType: 'mouse', bubbles: true }));
    dock.dispatchEvent(new win.PointerEvent('pointerleave', { pointerType: 'mouse', bubbles: true }));
    await new Promise(r => setTimeout(r, 60));
    equal([dock.dataset.open, watchBar.dataset.fsOpen], ['true', 'true']);

    // Close submenu -> leaving collapses watchBar after leaveDelayMs.
    watchMoreMenu.hidden = true;
    watchBar.dispatchEvent(new win.PointerEvent('pointerleave', { pointerType: 'mouse', bubbles: true }));
    await new Promise(r => setTimeout(r, 60));
    equal([dock.dataset.open, watchBar.dataset.fsOpen, watchBar.inert], ['false', 'false', true]);

    // Touch tap on handle opens watchBar; Escape inside watchBar closes watchBar & returns focus to handle.
    handle.click();
    equal([watchBar.dataset.fsOpen, watchBar.inert], ['true', false]);
    byId('watch-more-toggle').focus();
    const esc = new win.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
    byId('watch-more-toggle').dispatchEvent(esc);
    equal([esc.defaultPrevented, watchBar.dataset.fsOpen, watchBar.inert, doc.activeElement === handle], [true, 'false', true, true]);

    // Exit fullscreen -> watchBar is never inert in normal window.
    inFs = false;
    fc.setAvailable(true, { actions: false });
    equal(watchBar.inert, false);
    fc.destroy();
  } finally {
    frame.remove();
  }
});

test('Mục 9.85 phần 2: đầu trang Thư viện / Tiến độ / Cài đặt (kèm BBC IPA), mở Phụ đề Elis nổi giữ kích thước hàng nút & video', () =>
  withStudy(async ({ library, open, emitPlayer }) => {
    await library.upsertVideo(VIDEO_A, { title: 'Video 985-2' });
    await library.saveVideoSrt(VIDEO_A, parseSrt(makeSrt(['First sentence.', 'Second sentence.'])));
    await library.saveEpisode(VIDEO_A, { title: 'Tập 1', startCueId: 'cue-1', endCueId: 'cue-2' });
    await library.saveStudyProgress(VIDEO_A, { mode: 'understand' });

    await open(async (page) => {
      const { document: doc } = page;
      const byId = id => doc.getElementById(id);
      await waitFor(doc, () => !byId('watch-bar').hidden && byId('player-embed').firstElementChild);

      // Header structure: Thư viện, Tiến độ, Cài đặt.
      expect(byId('library-toggle').textContent.trim().startsWith('Library'), byId('library-toggle').textContent);
      equal(byId('viewlog-toggle').textContent.trim(), 'Progress');
      equal(byId('ai-settings-toggle').textContent.trim(), 'Settings');

      // BBC IPA lives inside Cài đặt -> Tài liệu tham khảo, NOT in #video-controls.
      expect(byId('ai-settings-panel').contains(byId('link-bbc-ipa')), 'BBC IPA must be inside ai-settings-panel');
      equal(byId('video-controls').contains(byId('link-bbc-ipa')), false);
      equal(byId('log-details').open, false);

      // Open Tiến độ & Cài đặt via buttons, Escape closes and returns focus.
      byId('viewlog-toggle').click();
      equal(byId('viewlog-panel').hidden, false);
      byId('viewlog-panel').dispatchEvent(new page.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
      equal([byId('viewlog-panel').hidden, doc.activeElement === byId('viewlog-toggle')], [true, true]);

      byId('ai-settings-toggle').click();
      equal(byId('ai-settings-panel').hidden, false);
      byId('ai-settings-panel').dispatchEvent(new page.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
      equal([byId('ai-settings-panel').hidden, doc.activeElement === byId('ai-settings-toggle')], [true, true]);

      // Opening #caption-settings popover does NOT change #player height or #mode-prepare height!
      const playerH0 = byId('player').getBoundingClientRect().height;
      const prepH0 = byId('mode-prepare').getBoundingClientRect().height;
      const capDetails = byId('caption-settings');
      capDetails.open = true;
      equal(Math.round(byId('player').getBoundingClientRect().height), Math.round(playerH0));
      equal(Math.round(byId('mode-prepare').getBoundingClientRect().height), Math.round(prepH0));

      // Escape inside #caption-settings closes it and returns focus to summary.
      byId('caption-size').focus();
      byId('caption-size').dispatchEvent(new page.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
      equal([capDetails.open, doc.activeElement === capDetails.querySelector('summary')], [false, true]);
    }, { width: 1366, height: 768 });
  }));

test('Mục 9.85 phần 3: bấm từ trong đáp án để tra Oxford/Cambridge/YouGlish, nghe lại lời nhân vật không mất nháp và che trước khi nộp', () =>
  withStudy(async ({ library, open, emitPlayer, commands }) => {
    await library.upsertVideo(VIDEO_A, { title: 'Video 985-3' });
    await library.saveVideoSrt(VIDEO_A, parseSrt(makeSrt(["Today I'm very happy.", 'See you soon.'])));
    await library.saveEpisode(VIDEO_A, { title: 'Tập 1', startCueId: 'cue-1', endCueId: 'cue-2' });
    await library.saveStudyProgress(VIDEO_A, { mode: 'dictation' });

    await open(async (page) => {
      const { document: doc } = page;
      const byId = id => doc.getElementById(id);
      await waitFor(doc, () => !byId('learning-modes').hidden && byId('player-embed').firstElementChild);
      emitPlayer(page, { event: 'onReady' });
      emitPlayer(page, { event: 'infoDelivery', info: { currentTime: 2.0, duration: 12, playerState: 2, videoData: { video_id: VIDEO_A } } });
      if (byId('learning-sidebar').hidden) byId('learning-drawer-toggle').click();

      // Anti-spoiler before Enter: answer & lookup stay hidden.
      equal([byId('dictation-answer').hidden, byId('learning-lookup').hidden], [true, true]);

      // Submit incomplete draft -> reveal answer -> click "happy." word chip.
      const input = byId('learning-draft');
      input.value = "Today I'm very";
      input.dispatchEvent(new page.Event('input', { bubbles: true }));
      input.dispatchEvent(new page.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
      equal([byId('dictation-answer').hidden, byId('learning-lookup').hidden], [true, false]);

      byId('dictation-show-answer').click();
      equal(byId('dictation-answer').hidden, false);
      equal(byId('dictation-answer').textContent, "Today I'm very happy.");
      const wordBtns = [...byId('dictation-answer').querySelectorAll('.answer-word-btn')];
      const happyBtn = wordBtns.find(b => b.dataset.word === 'happy');
      expect(Boolean(happyBtn), 'Expected clickable word button for happy');

      happyBtn.click();
      equal(happyBtn.getAttribute('aria-pressed'), 'true');
      expect(byId('lookup-oxford').href.includes('q=happy'), byId('lookup-oxford').href);
      expect(byId('lookup-cambridge').href.includes('q=happy'), byId('lookup-cambridge').href);
      expect(byId('lookup-youglish').href.includes('/happy/'), byId('lookup-youglish').href);
      expect(byId('lookup-context-label').textContent.includes('happy'), byId('lookup-context-label').textContent);

      // Clicking "Nghe lời nhân vật" replays the cue and returns focus to draft without losing typed text!
      const beforeReplay = commands.length;
      byId('lookup-replay-cue').click();
      expect(commands.slice(beforeReplay).some(c => c.func === 'seekTo'), 'Expected seekTo on replay');
      equal([input.value, doc.activeElement === input], ["Today I'm very", true]);

      // Clicking the same word again toggles back to whole-sentence lookup.
      happyBtn.click();
      equal(happyBtn.getAttribute('aria-pressed'), 'false');
      expect(byId('lookup-oxford').href.includes('q=Today%20I%27m%20very%20happy.'), byId('lookup-oxford').href);
    }, { width: 1366, height: 768 });
  }));

test('Vá 9.87: tiêu điểm chuyển từ menu Thêm vào iframe trình phát sẽ đóng menu, thu thanh theo độ trễ và giữ tiêu điểm ở trình phát', async () => {
  const host = document.createElement('iframe');
  document.body.append(host);
  try {
    const win = host.contentWindow;
    const view = win.document;
    view.body.append(view.importNode(document.getElementById('study-workspace'), true));
    const el = id => view.getElementById(id);
    const watch = el('watch-bar');
    watch.hidden = false;
    const menu = el('watch-more-menu');
    const bar = createFrameControls({
      document: view,
      dock: el('learning-frame-dock'),
      handle: el('frame-actions-handle'),
      panel: el('learning-frame-actions'),
      videoControls: el('video-controls'),
      watchBar: watch,
      isFullscreen: () => true,
      hideDelayMs: 40,
      leaveDelayMs: 25,
    });
    createPopoverMenu({ document: view, toggle: el('watch-more-toggle'), menu });

    // This fixture has an available episode and Note store. Other tests may leave these
    // controls disabled in the workspace that was cloned above.
    const noteAction = el('notes-open');
    const nextAction = el('restore-position');
    nextAction.hidden = false;
    noteAction.disabled = false;
    nextAction.disabled = false;
    const player = view.createElement('iframe');
    player.srcdoc = '<button>Player action</button>';
    const loaded = new Promise(resolve => player.addEventListener('load', resolve, { once: true }));
    el('player-embed').hidden = false;
    el('player-embed').append(player);
    await loaded;

    bar.setAvailable(true, { actions: true });
    const pointer = (target, type) => target.dispatchEvent(new win.PointerEvent(type, { pointerType: 'mouse' }));
    pointer(el('learning-frame-dock'), 'pointerenter');
    pointer(watch, 'pointerenter');
    el('watch-more-toggle').focus();
    el('watch-more-toggle').click();
    noteAction.focus();
    equal(view.activeElement === noteAction, true);
    noteAction.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }));
    equal([menu.hidden, view.activeElement === nextAction], [false, true]);

    // Leave controls and move focus into player iframe -> menu closes, watchBar collapses after delay, focus stays in player!
    pointer(watch, 'pointerleave');
    pointer(el('learning-frame-dock'), 'pointerleave');
    player.contentDocument.querySelector('button').focus();
    equal(view.activeElement === player, true);
    await new Promise(resolve => setTimeout(resolve, 100));
    equal([menu.hidden, watch.inert, view.activeElement === player], [true, true, true]);

    // A native blur can run a microtask checkpoint before the popover's own listener.
    // Focus is already inside the player, but the menu still looks open to the dock.
    menu.hidden = false;
    pointer(el('learning-frame-dock'), 'pointerenter');
    win.dispatchEvent(new win.Event('blur'));
    // dispatchEvent invokes all listeners synchronously. Keep the menu open for
    // the first microtask to match a trusted blur between browser callbacks.
    menu.hidden = false;
    await Promise.resolve();
    menu.hidden = true;
    await new Promise(resolve => setTimeout(resolve, 100));
    equal([watch.inert, view.activeElement === player], [true, true]);
    bar.destroy();
  } finally {
    host.remove();
  }
});

test('V4: luyện lẻ gọn, thu/mở đúng một nút, không mất nháp và chỉ chuyển tuần tự khi yêu cầu', () =>
  withStudy(async ({ library, open, emitPlayer }) => {
    await library.upsertVideo(VIDEO_A);
    await library.saveVideoSrt(VIDEO_A, parseSrt(makeSrt(['Hello world.', 'Second line.'])));
    await library.saveEpisode(VIDEO_A, { title: 'V4', startCueId: 'cue-1', endCueId: 'cue-2' });
    for (const [width, height] of [[360, 768], [844, 390]]) {
      await library.saveStudyProgress(VIDEO_A, { mode: 'understand' });
      await open(async page => {
        const doc = page.document, el = id => doc.getElementById(id);
        await waitFor(doc, () => !el('watch-bar').hidden && el('player-embed').firstElementChild);
        emitPlayer(page, { event: 'onReady' });
        emitPlayer(page, { event: 'initialDelivery', info: { currentTime: 2.5, playerState: 2,
          duration: 12, availablePlaybackRates: [1, 1.5], playbackRate: 1, videoData: { video_id: VIDEO_A } } });
        el('practice-here').click();
        const panel = el('learning-sidebar'), input = el('learning-draft'), toggle = el('learning-drawer-toggle');
        const before = [...panel.querySelectorAll('button,select,textarea')].filter(node =>
          node.getClientRects().length && node.getBoundingClientRect().top < input.getBoundingClientRect().bottom);
        equal(before.map(n => n.id), ['sidebar-save-position', 'learning-drawer-toggle', 'learning-replay', 'learning-speed', 'learning-draft']);
        equal([el('learning-enter-hint'), toggle.getAttribute('aria-label'), el('learning-heading').textContent], [null, 'Collapse panel', 'Clip 1']);
        equal([doc.querySelector('.learning-navigate').hidden, el('dictation-details').hidden], [true, true]);
        expect(input.clientWidth >= panel.clientWidth - 42 && panel.scrollWidth <= panel.clientWidth, 'Use full typing width');
        const top = input.getBoundingClientRect().top;
        input.value = 'Hello';
        input.dispatchEvent(new page.Event('input', { bubbles: true }));
        await waitFor(doc, () => el('learning-save-status').textContent === 'Draft saved');
        equal(input.getBoundingClientRect().top, top);
        toggle.click();
        equal([panel.hidden, toggle.getAttribute('aria-label'), toggle.getClientRects().length], [true, 'Open practice panel', 1]);
        toggle.click();
        equal([panel.hidden, input.value, doc.querySelectorAll('#learning-drawer-toggle').length], [false, 'Hello', 1]);
        el('learning-next').click();
        equal(el('dictation-confirm').hidden, true);
        el('sidebar-more-toggle').click();
        for (const id of ['sidebar-note-save', 'cue-star-toggle', 'practice-sequential']) {
          expect(el('sidebar-more-menu').contains(el(id)) && el(id).getClientRects().length, id);
        }
        el('practice-sequential').click();
        equal([doc.querySelector('.learning-navigate').hidden, input.value, el('learning-position').textContent], [false, 'Hello', '1 / 2']);
      }, { width, height });
    }
  }));
