import { reviewPromptGroups } from '../src/study/dictation-prompt.js';
import { createLearningView } from '../src/study/learning.js';
import { createLibrary } from '../src/storage/library.js';
import {
  addDays, buildReviewQueue, classifyReviewOutcome, MAX_NEW_PER_DAY, MAX_REVIEW_PER_DAY,
  REVIEW_INTERVAL_DAYS, scheduleReviewCard,
} from '../src/study/review.js';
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

async function rejects(action, pattern) {
  try {
    await action();
  } catch (error) {
    expect(pattern.test(error.message), error.message);
    return;
  }
  throw new Error(`Expected rejection matching ${pattern}`);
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
  const dbName = `elis-m2b2-${crypto.randomUUID()}`;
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
    let currentToday = '2026-12-13';
    window.setupM0Study = (study) => {
      study.__elisToday = currentToday;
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
    const open = (action, options = { width: 1100 }) => {
      if (options.today) currentToday = options.today;
      return withFixturePage(`/study-fixture.html?v=${VIDEO_A}&source=popup`, action, options);
    };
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
      await callback({ library, open, commands, emitPlayer, setToday: (day) => { currentToday = day; } });
    } finally {
      delete window.setupM0Study;
    }
  });
}

async function waitForSaved(library, videoId, predicate) {
  for (let i = 0; i < 60; i++) {
    const saved = await library.getVideo(videoId);
    if (predicate(saved)) return saved;
    await nextTask(25);
  }
  throw new Error('Timed out waiting for saved review/position state');
}

const wrongSummary = (wrongWords = 1) => ({
  expectedWords: 3, matchedWords: Math.max(0, 3 - wrongWords), wrongWords,
  missingWords: 0, extraWords: 0, punctuationErrors: 0, complete: false,
});
const okSummary = () => ({
  expectedWords: 3, matchedWords: 3, wrongWords: 0,
  missingWords: 0, extraWords: 0, punctuationErrors: 0, complete: true,
});

test('V3a: review returns to the original paused or playing time, independent of the manual bookmark', () =>
  withStudy(async ({ library, open, emitPlayer, commands }) => {
    await library.upsertVideo(VIDEO_A);
    await library.saveVideoSrt(VIDEO_A, parseSrt(makeSrt(['One.', 'Two.', 'Three.'])));
    const { activeEpisodeId: episodeId } = await library.saveEpisode(VIDEO_A, { title: 'Review', startCueId: 'cue-1', endCueId: 'cue-3' });
    await library.saveStudyProgress(VIDEO_A, { mode: 'understand', episodeId, srtVersion: 1, reviewUpdate: { cueId: 'cue-3', starred: true },
      savedPosition: { episodeId, srtVersion: 1, cueId: 'cue-2', timeMs: 4200 } });
    await open(async page => {
      const el = id => page.document.getElementById(id);
      await waitFor(page.document, () => !el('watch-bar').hidden && el('player-embed').firstElementChild);
      emitPlayer(page, { event: 'onReady' });
      const tick = (currentTime, playerState) => emitPlayer(page, { event: 'infoDelivery', info: {
        videoData: { video_id: VIDEO_A }, currentTime, duration: 30, playerState,
      } });
      for (const state of [2, 1]) {
        tick(2.35, state);
        el('mode-review').click();
        tick(6.1, 1);
        const from = commands.length;
        el('mode-understand').click();
        const returned = commands.slice(from);
        equal(returned.find(c => c.func === 'seekTo')?.args, [2.35, true]);
        equal(returned.some(c => c.func === 'playVideo'), state === 1);
        if (state === 2) expect(returned.some(c => c.func === 'pauseVideo'), 'Pause when restoring paused film');
        equal(el('practice-here').disabled, true);
        tick(2.35, state);
        equal(el('practice-here').disabled, false);
      }
      const saved = await library.getVideo(VIDEO_A);
      equal(saved.studyProgress.savedPosition.timeMs, 4200);
      equal(saved.studyProgress.episodes[episodeId].review.cards['cue-3'].nextDueDay, undefined);
    });
  }));

test('V3a: a rejected bookmark write keeps the confirmed position after another tab replaces the source', () =>
  withStudy(async ({ library, open, emitPlayer, commands }) => {
    const srt = parseSrt(makeSrt(['One.', 'Two.']));
    await library.upsertVideo(VIDEO_A);
    await library.saveVideoSrt(VIDEO_A, srt);
    const { activeEpisodeId: episodeId } = await library.saveEpisode(VIDEO_A, { title: 'Bookmark', startCueId: 'cue-1', endCueId: 'cue-2' });
    await library.saveStudyProgress(VIDEO_A, { mode: 'understand', savedPosition: { episodeId, srtVersion: 1, cueId: 'cue-1', timeMs: 2100 } });
    await open(async page => {
      const el = id => page.document.getElementById(id);
      await waitFor(page.document, () => !el('watch-bar').hidden && el('player-embed').firstElementChild);
      emitPlayer(page, { event: 'onReady' });
      emitPlayer(page, { event: 'infoDelivery', info: {videoData: {video_id: VIDEO_A}, currentTime: 4.3, duration: 10, playerState: 2} });
      await library.saveVideoSrt(VIDEO_A, parseSrt(makeSrt(['Changed.'])));
      const status = el('saved-position-status');
      el('save-position').click();
      expect(!status.textContent.includes('Saved'), 'Premature success before commit');
      await waitFor(page.document, () => status.textContent.includes('Could not save'));
      el('restore-position').click();
      equal(commands.filter(c => c.func === 'seekTo').at(-1)?.args, [2.1, true]);
    });
  }));

test('Đợt 2b.2 scheduler: ưu tiên sao/đến hạn/mới, trần 5 mới 10 ôn, giãn ngày khi đúng độc lập, ôn sớm khi sai/👁, tách nghi sai', () => {
  equal([MAX_NEW_PER_DAY, MAX_REVIEW_PER_DAY, REVIEW_INTERVAL_DAYS], [5, 10, [1, 3, 7, 14, 30]]);
  equal(addDays('2026-12-30', 3), '2027-01-02');

  // 1. Outcome classification & interval expansion / shortening.
  equal(classifyReviewOutcome({ complete: true }), 'pass');
  equal(classifyReviewOutcome({ complete: true, usedLetterHint: true }), 'hint');
  equal(classifyReviewOutcome({ complete: true, usedWordReveal: true }), 'fail');
  equal(classifyReviewOutcome({ complete: false }), 'fail');

  const newPass = scheduleReviewCard(undefined, { outcome: 'pass', today: '2026-12-13' });
  equal([newPass.stage, newPass.intervalDays, newPass.nextDueDay], [1, 3, '2026-12-16']);
  const nextPass = scheduleReviewCard(newPass, { outcome: 'pass', today: '2026-12-16' });
  equal([nextPass.stage, nextPass.intervalDays, nextPass.nextDueDay], [2, 7, '2026-12-23']);
  const hintHold = scheduleReviewCard(nextPass, { outcome: 'hint', today: '2026-12-23' });
  equal([hintHold.stage, hintHold.intervalDays, hintHold.nextDueDay], [2, 7, '2026-12-30']);
  const failReset = scheduleReviewCard(nextPass, { outcome: 'fail', today: '2026-12-23' });
  equal([failReset.stage, failReset.intervalDays, failReset.nextDueDay], [0, 1, '2026-12-24']);
  const newFail = scheduleReviewCard(undefined, { outcome: 'fail', today: '2026-12-13' });
  equal([newFail.stage, newFail.intervalDays, newFail.nextDueDay], [0, 1, '2026-12-14']);

  // 2. Priority, suspect separation, legacy full-sentence fallback, and daily caps (5 new / 10 due).
  const cues = Array.from({ length: 22 }, (_, i) => ({
    id: `cue-${i + 1}`, index: i + 1, startMs: (i + 1) * 2000, endMs: (i + 1) * 2000 + 1500, text: `Line number ${i + 1}.`,
  }));
  const dictation = {};
  const cards = {};
  // 12 due cues (cue-1..cue-12), with cue-11 starred and cue-12 suspect (must be separated!).
  for (let i = 1; i <= 12; i++) {
    cards[`cue-${i}`] = {
      stage: 0, intervalDays: 1, nextDueDay: '2026-12-12', lastReviewedDay: '2026-12-11', reviewCount: 1,
      ...(i === 11 ? { starred: true } : {}),
      ...(i === 12 ? { suspect: true } : {}),
    };
  }
  // 7 new candidates (cue-13..cue-19), cue-18 starred, cue-17 used 👁 reveal, cue-16 had 2 errors.
  for (let i = 13; i <= 19; i++) {
    dictation[`cue-${i}`] = {
      firstResult: wrongSummary(i === 16 ? 2 : 1),
      ...(i === 17 ? { hints: { '0': { letters: 4, revealed: true } } } : {}),
    };
  }
  cards['cue-18'] = { starred: true };
  // cue-20 answered right on first try with 0 hints -> NOT eligible.
  dictation['cue-20'] = { firstResult: okSummary() };
  // cue-21 already reviewed today -> NOT re-queued today.
  cards['cue-21'] = { stage: 0, intervalDays: 1, nextDueDay: '2026-12-13', lastReviewedDay: '2026-12-13', reviewCount: 1 };

  const result = buildReviewQueue({ cues, dictation, review: { cards, daily: {} }, today: '2026-12-13' });
  equal(result.suspectCues.map(c => c.id), ['cue-12']);
  equal(result.queue.filter(x => x.kind === 'due').length, 10);
  equal(result.queue.filter(x => x.kind === 'new').length, 5);
  equal(result.queue.length, 15);
  // Starred due (cue-11) comes first, then starred new (cue-18), then remaining due, then top new (cue-17 reveal, cue-16 2 errors).
  equal(result.queue[0].cue.id, 'cue-11');
  equal(result.queue[1].cue.id, 'cue-18');
  expect(result.queue.every(x => x.cue.id !== 'cue-12' && x.cue.id !== 'cue-20' && x.cue.id !== 'cue-21'),
    'Suspect, clean first-pass, and already-reviewed-today cues must be excluded');
  expect(result.queue.every(x => x.fullSentenceMode === true && x.legacySummaryOnly === true),
    'Summary-only records must always use full-sentence dictation without guessing wrong words');
  const nonStarNew = result.queue.filter(x => x.kind === 'new' && !x.starred).map(x => x.cue.id);
  equal(nonStarNew.slice(0, 2), ['cue-17', 'cue-16']);
});

test('Đợt 2b.2 UI & lưu trữ: nghe trước rồi điền, giãn/rút ngày, tách nghi sai, mở lại cùng ngày & qua ngày mới không nhân đôi', () =>
  withStudy(async ({ library, open, emitPlayer }) => {
    await library.upsertVideo(VIDEO_A);
    await library.saveVideoSrt(VIDEO_A, parseSrt(makeSrt([
      'Leave it alone.',
      'Hold on tight.',
      'Check the source.',
    ])));
    const seeded = await library.saveEpisode(VIDEO_A, { title: 'Tập 1', startCueId: 'cue-1', endCueId: 'cue-3' });
    const episodeId = seeded.activeEpisodeId;

    // Seed 3 new review candidates from 2b.1 dictation history (summary-only, no word-error positions).
    for (const [cueId, wrong] of [['cue-1', 2], ['cue-2', 1], ['cue-3', 1]]) {
      await library.saveStudyProgress(VIDEO_A, {
        mode: 'dictation', episodeId, srtVersion: 1, dictationCueId: cueId,
        dictationAttempt: {
          cueId, value: 'wrong', checkedValue: 'wrong', attempts: 1,
          firstResult: wrongSummary(wrong), lastResult: wrongSummary(wrong),
        },
      });
    }

    // Day 1 (2026-12-13): enter Review mode, listen-first reveals input after playback finishes.
    await open(async (page) => {
      const { document: doc } = page;
      const byId = id => doc.getElementById(id);
      await waitFor(doc, () => !byId('learning-modes').hidden && byId('player-embed').firstElementChild);
      emitPlayer(page, { event: 'onReady' });
      emitPlayer(page, { event: 'infoDelivery', info: { currentTime: 0, duration: 10, playerState: 5, videoData: { video_id: VIDEO_A } } });

      byId('mode-review').click();
      // Listen-first: input wrap is hidden while listen box is shown.
      equal([byId('review-listen-box').hidden, byId('dictation-input-wrap').hidden], [false, true]);
      expect(byId('review-item-meta').textContent.includes('Full-line dictation'), byId('review-item-meta').textContent);

      // Playback reaches end of cue-1 (startMs=2000, endMs=3500) -> stop-requested reveals input!
      emitPlayer(page, { event: 'infoDelivery', info: { currentTime: 2.1, duration: 10, playerState: 1, videoData: { video_id: VIDEO_A } } });
      emitPlayer(page, { event: 'infoDelivery', info: { currentTime: 3.6, duration: 10, playerState: 1, videoData: { video_id: VIDEO_A } } });
      equal([byId('review-listen-box').hidden, byId('dictation-input-wrap').hidden], [true, false]);

      // V4: never carry the dictation draft or a stale hint into review.
      equal([byId('learning-draft').value, byId('learning-enter-hint'), byId('dictation-hints').hidden], ['', null, true]);
      byId('hint-toggle').click();
      equal(byId('dictation-hints').hidden, false);
      byId('hint-toggle').click();
      // Cue 1: independent pass (no hints) -> stage 1, 3 days (2026-12-16).
      const input = byId('learning-draft');
      input.value = 'Leave it alone.';
      input.dispatchEvent(new page.Event('input', { bubbles: true }));
      input.dispatchEvent(new page.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
      await waitFor(doc, () => byId('review-outcome-status').textContent.includes('3d'));

      // Next -> cue-2: reveal input manually, use 👁 word reveal then Enter -> shortens to 1 day (2026-12-14).
      byId('learning-next').click();
      byId('review-ready-input').click();
      byId('dictation-hint-word').click();
      input.value = 'Hold on tight.';
      input.dispatchEvent(new page.Event('input', { bubbles: true }));
      input.dispatchEvent(new page.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
      await waitFor(doc, () => byId('review-outcome-status').textContent.includes('1d'));

      // Next -> cue-3: mark as nghi sai phụ đề -> separated out of normal queue into suspect list!
      byId('learning-next').click();
      byId('cue-suspect-toggle').click();
      equal(byId('review-suspect-box').hidden, false);
      expect(byId('review-suspect-summary').textContent.includes('(1)'), byId('review-suspect-summary').textContent);

      await waitForSaved(library, VIDEO_A, v => {
        const rev = v?.studyProgress?.episodes?.[episodeId]?.review;
        return rev?.cards?.['cue-1']?.nextDueDay === '2026-12-16'
          && rev?.cards?.['cue-2']?.nextDueDay === '2026-12-14'
          && rev?.cards?.['cue-3']?.suspect === true
          && rev?.daily?.['2026-12-13']?.newCount === 2;
      });
    }, { width: 1100, today: '2026-12-13' });

    // Reopen on SAME day (2026-12-13): cue-1 and cue-2 are NOT re-queued, newCount stays 2!
    await open(async (page) => {
      const { document: doc } = page;
      const byId = id => doc.getElementById(id);
      await waitFor(doc, () => byId('mode-review').getAttribute('aria-pressed') === 'true');
      equal(byId('review-empty').hidden, false);
      expect(byId('review-queue-status').textContent.includes('0/10 due · 2/5 new'), byId('review-queue-status').textContent);
      // Suspect cue-3 is still separated and can be restored to queue.
      equal(byId('review-suspect-box').hidden, false);
    }, { width: 1100, today: '2026-12-13' });

    // Advance to NEXT day (2026-12-14): daily counters reset (0/10, 0/5), cue-2 is due while cue-1 waits for 2026-12-16!
    await open(async (page) => {
      const { document: doc } = page;
      const byId = id => doc.getElementById(id);
      await waitFor(doc, () => byId('mode-review').getAttribute('aria-pressed') === 'true');
      equal(byId('review-empty').hidden, true);
      expect(byId('review-queue-status').textContent.includes('0/10 due · 0/5 new · 1 left'), byId('review-queue-status').textContent);
      expect(byId('review-item-meta').textContent.includes('Due'), byId('review-item-meta').textContent);
      // Restore suspect cue-3 back to normal queue.
      byId('review-suspect-list').querySelector('button').click();
      await waitForSaved(library, VIDEO_A, v => !v?.studyProgress?.episodes?.[episodeId]?.review?.cards?.['cue-3']?.suspect);
    }, { width: 1100, today: '2026-12-14' });
  }));

test('Đợt 2b.2 lưu vị trí & đổi phiên bản phụ đề: mở lại đúng tập/câu và chặn ôn/mở nhầm sau khi đổi SRT', () =>
  withStudy(async ({ library, open, emitPlayer }) => {
    await library.upsertVideo(VIDEO_A);
    await library.saveVideoSrt(VIDEO_A, parseSrt(makeSrt(['Alpha one.', 'Beta two.', 'Gamma three.', 'Delta four.'])));
    const first = await library.saveEpisode(VIDEO_A, { title: 'Tập 1', startCueId: 'cue-1', endCueId: 'cue-2' });
    const ep1 = first.activeEpisodeId;
    const second = await library.saveEpisode(VIDEO_A, { title: 'Tập 2', startCueId: 'cue-3', endCueId: 'cue-4' });
    const ep2 = second.activeEpisodeId;
    await library.selectEpisode(VIDEO_A, ep1);
    await library.saveStudyProgress(VIDEO_A, {
      mode: 'dictation', episodeId: ep1, srtVersion: 1, dictationCueId: 'cue-2',
      reviewUpdate: { cueId: 'cue-2', starred: true },
    });

    // Reject invalid reviewUpdate / savedPosition writes.
    await rejects(() => library.saveStudyProgress(VIDEO_A, {
      episodeId: ep1, srtVersion: 1, reviewUpdate: { cueId: 'cue-2', outcome: 'pass', today: 'bad-date' },
    }), /không hợp lệ/i);
    await rejects(() => library.saveStudyProgress(VIDEO_A, {
      savedPosition: { episodeId: ep1, srtVersion: 99, cueId: 'cue-2' },
    }), /không thể lưu vị trí/i);

    // Save position on ep1 cue-2, switch to ep2.
    await open(async (page) => {
      const { document: doc } = page;
      const byId = id => doc.getElementById(id);
      await waitFor(doc, () => byId('mode-dictation').getAttribute('aria-pressed') === 'true');
      byId('learning-drawer-toggle').click();
      byId('sidebar-save-position').click();
      await waitForSaved(library, VIDEO_A, v => v?.studyProgress?.savedPosition?.episodeId === ep1
        && v?.studyProgress?.savedPosition?.cueId === 'cue-2'
        && v?.studyProgress?.savedPosition?.srtVersion === 1);
      await library.selectEpisode(VIDEO_A, ep2);
    }, { width: 1100, today: '2026-12-13' });

    // Reopen on ep2 -> click restore-position -> returns to ep1 cue-2!
    await open(async (page) => {
      const { document: doc } = page;
      const byId = id => doc.getElementById(id);
      await waitFor(doc, () => !byId('restore-position').hidden);
      emitPlayer(page, { event: 'onReady' });
      byId('restore-position').click();
      await waitFor(doc, () => byId('learning-episode').value === ep1 && byId('learning-position').textContent === '2 / 2');
    }, { width: 1100, today: '2026-12-13' });

    // Change subtitle version (srtVersion 1 -> 2) and re-save ep1 on srtVersion 2.
    await library.saveVideoSrt(VIDEO_A, parseSrt(makeSrt(['New alpha.', 'New beta.', 'New gamma.', 'New delta.'])));
    await library.saveEpisode(VIDEO_A, { episodeId: ep1, title: 'Tập 1', startCueId: 'cue-1', endCueId: 'cue-2' });

    // Reopen: old srtVersion 1 starred review card must NOT appear in srtVersion 2 queue,
    // and clicking restore-position must warn without jumping to stale cue!
    await open(async (page) => {
      const { document: doc } = page;
      const byId = id => doc.getElementById(id);
      await waitFor(doc, () => !byId('learning-modes').hidden);
      byId('mode-review').click();
      equal(byId('review-empty').hidden, false);
      byId('restore-position').click();
      expect(/new version/i.test(byId('saved-position-status').textContent), byId('saved-position-status').textContent);
    }, { width: 1100, today: '2026-12-13' });
  }));

test('Đợt 2b.2 vá: giữ lịch lần nộp đầu trong ngày, khóa trần 5 mới/10 ôn hai tab, giữ dừng cuối câu khi hiện ô điền, chờ ready khi mở vị trí', () =>
  withStudy(async ({ library, open, emitPlayer, commands }) => {
    const TODAY = '2026-12-13';
    await library.upsertVideo(VIDEO_A);
    const texts = ['Leave it alone.', ...Array.from({ length: 16 }, (_, i) => `Example number ${i + 2}.`)];
    await library.saveVideoSrt(VIDEO_A, parseSrt(makeSrt(texts)));
    const seeded = await library.saveEpisode(VIDEO_A, { title: 'Review', startCueId: 'cue-1', endCueId: 'cue-17' });
    const scope = { episodeId: seeded.activeEpisodeId, srtVersion: 1 };
    const cardOf = v => v?.studyProgress?.episodes?.[scope.episodeId]?.review?.cards?.['cue-1'];

    // 1. Repeat Enter on the same turn keeps first-submission schedule while still showing grading feedback.
    await library.saveStudyProgress(VIDEO_A, { ...scope, reviewUpdate: { cueId: 'cue-1', starred: true } });
    await open(async (page) => {
      const byId = id => page.document.getElementById(id);
      await waitFor(page.document, () => !byId('learning-modes').hidden && byId('player-embed').firstElementChild);
      emitPlayer(page, { event: 'onReady' });
      const time = (currentTime, playerState) => emitPlayer(page, {
        event: 'infoDelivery', info: { currentTime, duration: 40, playerState, videoData: { video_id: VIDEO_A } },
      });
      time(0, 5);
      byId('mode-review').click();
      time(2.2, 1);
      equal(byId('dictation-input-wrap').hidden, true);

      // 3. Revealing input early preserves end-of-cue pauseVideo stop.
      const pausesBefore = commands.filter(c => c.func === 'pauseVideo').length;
      byId('review-ready-input').click();
      equal(byId('dictation-input-wrap').hidden, false);
      time(3.6, 1);
      expect(commands.filter(c => c.func === 'pauseVideo').length > pausesBefore,
        'Expected pauseVideo at end of cue after early input reveal');

      // First Enter wrong -> fail (1 day, reviewCount 1).
      const input = byId('learning-draft');
      const enter = val => {
        input.value = val;
        input.dispatchEvent(new page.Event('input', { bubbles: true }));
        input.dispatchEvent(new page.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
      };
      enter('Leave is alone.');
      await waitForSaved(library, VIDEO_A, v => cardOf(v)?.lastOutcome === 'fail');
      // Second Enter corrected -> feedback says matched, but schedule stays locked to first submission!
      enter('Leave it alone.');
      expect(byId('dictation-status').textContent.includes('Exact match'), byId('dictation-status').textContent);
      expect(byId('review-outcome-status').textContent.includes('keeps the schedule'), byId('review-outcome-status').textContent);
      const current = cardOf(await library.getVideo(VIDEO_A));
      equal([current.lastOutcome, current.intervalDays, current.reviewCount], ['fail', 1, 1]);
    }, { width: 1100, today: TODAY });

    // 2. Two-tab atomic daily cap enforcement (both 5 new AND 10 due) inside IndexedDB transaction.
    for (let i = 2; i <= 6; i++) {
      await library.saveStudyProgress(VIDEO_A, { ...scope, reviewUpdate: { cueId: `cue-${i}`, starred: true } });
    }
    for (let i = 2; i <= 4; i++) {
      await library.saveStudyProgress(VIDEO_A, { ...scope, reviewUpdate: { cueId: `cue-${i}`, outcome: 'pass', today: TODAY } });
    }
    // Now newCount === 4 (cue-1..cue-4). Race cue-5 and cue-6 -> capped at 5!
    await Promise.allSettled([
      library.saveStudyProgress(VIDEO_A, { ...scope, reviewUpdate: { cueId: 'cue-5', outcome: 'pass', today: TODAY } }),
      library.saveStudyProgress(VIDEO_A, { ...scope, reviewUpdate: { cueId: 'cue-6', outcome: 'pass', today: TODAY } }),
    ]);
    const afterNewRace = (await library.getVideo(VIDEO_A)).studyProgress.episodes[scope.episodeId].review;
    equal([afterNewRace.daily[TODAY].newCount, Object.values(afterNewRace.cards).filter(c => c.lastReviewedDay === TODAY).length], [5, 5]);

    // Seed 11 due cues (cue-7..cue-17) across 3 prior days (<=5 new/day), complete 9 today, then race 10th & 11th -> capped at 10!
    for (let i = 7; i <= 17; i++) {
      const seedDay = i <= 10 ? '2026-12-10' : i <= 14 ? '2026-12-11' : '2026-12-12';
      await library.saveStudyProgress(VIDEO_A, { ...scope, reviewUpdate: { cueId: `cue-${i}`, outcome: 'fail', today: seedDay } });
    }
    for (let i = 7; i <= 15; i++) {
      await library.saveStudyProgress(VIDEO_A, { ...scope, reviewUpdate: { cueId: `cue-${i}`, outcome: 'pass', today: TODAY } });
    }
    await Promise.allSettled([
      library.saveStudyProgress(VIDEO_A, { ...scope, reviewUpdate: { cueId: 'cue-16', outcome: 'pass', today: TODAY } }),
      library.saveStudyProgress(VIDEO_A, { ...scope, reviewUpdate: { cueId: 'cue-17', outcome: 'pass', today: TODAY } }),
    ]);
    const afterDueRace = (await library.getVideo(VIDEO_A)).studyProgress.episodes[scope.episodeId].review;
    equal(afterDueRace.daily[TODAY].reviewCount, 10);

    // 4. Restore saved position stays disabled until player is ready and only reports opened after seekTo is sent.
    await library.saveStudyProgress(VIDEO_A, { mode: 'understand', savedPosition: { ...scope, cueId: 'cue-2', timeMs: 4400 } });
    await open(async (page) => {
      const byId = id => page.document.getElementById(id);
      await waitFor(page.document, () => !byId('restore-position').hidden);
      const restore = byId('restore-position');
      equal(restore.disabled, true);
      expect(!byId('saved-position-status').textContent.includes('Opened'), 'Must not report opened before ready');
      emitPlayer(page, { event: 'onReady' });
      emitPlayer(page, { event: 'infoDelivery', info: { currentTime: 0, duration: 40, playerState: 5, videoData: { video_id: VIDEO_A } } });
      equal(restore.disabled, false);
      restore.click();
      expect(commands.some(c => c.func === 'seekTo' && c.args?.[0] === 4.4), 'Expected seekTo(4.4) on restore');
      expect(!byId('saved-position-status').textContent.includes('Opened'), 'Must wait for seek confirmation before reporting opened');
      emitPlayer(page, { event: 'infoDelivery', info: { currentTime: 4.4, duration: 40, playerState: 2, videoData: { video_id: VIDEO_A } } });
      await waitFor(page.document, () => byId('saved-position-status').textContent.includes('Opened'));
    }, { width: 1100, today: TODAY });
  }));

test('V3b: ưu tiên cần ghi thành công, lỗi hoặc đổi tập không đổi nháp, mốc và lịch ôn', async () => {
  const frame = document.createElement('iframe');
  document.body.append(frame);
  try {
    const doc = frame.contentDocument, el = id => doc.getElementById(id);
    doc.body.append(doc.importNode(document.getElementById('study-workspace'), true));
    const pending = [];
    const learning = createLearningView({ document: doc, player: { ready: true, hideCaptions() {} },
      saveProgress: (videoId, change) => new Promise(resolve => pending.push({ resolve, change })),
      selectEpisode: async () => {} });
    const { cues } = parseSrt(makeSrt(['Hello.']));
    const context = id => {
      const ep = { id, title: id, startCueId: 'cue-1', endCueId: 'cue-1', srtVersion: 1 };
      learning.setContext({ videoId: VIDEO_A, srt: { version: 1, cues }, episodes: [ep],
        studyProgress: { mode: 'dictation', episodes: { [id]: { srtVersion: 1,
          dictation: { 'cue-1': { value: 'draft' } } } } } }, ep, cues);
    };
    const tick = () => new Promise(resolve => setTimeout(resolve, 0));
    context('ep-1');
    el('learning-drawer-toggle').click();
    const star = el('cue-star-toggle');
    star.click(); star.click(); await tick();
    equal([pending.length, star.disabled, star.getAttribute('aria-pressed')], [1, true, 'false']);
    const confirmed = { videoId: VIDEO_A, studyProgress: { episodes: { 'ep-1': { srtVersion: 1,
      review: { cards: { 'cue-1': { starred: true, intervalDays: 7 } } } } } } };
    pending.shift().resolve(confirmed); await tick();
    equal([star.disabled, star.getAttribute('aria-pressed'), star.textContent], [false, 'true', '★ Prioritized']);
    star.click(); await tick();
    equal(pending[0].change.reviewUpdate, { cueId: 'cue-1', starred: false });
    pending.shift().resolve(undefined); await tick();
    equal([star.getAttribute('aria-pressed'), el('learning-draft').value, el('restore-position').hidden], ['true','draft',true]);
    expect(el('priority-status').textContent.includes('Could not save'), 'Missing priority error');
    star.click(); await tick(); context('ep-2');
    pending.shift().resolve(confirmed); await tick();
    equal([star.disabled, star.getAttribute('aria-pressed'), el('priority-status').hidden], [false, 'false', true]);
  } finally { frame.remove(); }
});

test('V3b: gỡ sao giữ lịch hẹn, mốc phim, ghi chú và nháp độc lập', () =>
  withStudy(async ({ library, open }) => {
    await library.upsertVideo(VIDEO_A);
    await library.saveVideoSrt(VIDEO_A, parseSrt(makeSrt(['Hello.'])));
    const { activeEpisodeId: episodeId } = await library.saveEpisode(VIDEO_A, { title: 'Test', startCueId: 'cue-1', endCueId: 'cue-1' });
    const ref = { episodeId, srtVersion: 1, cueId: 'cue-1' };
    await library.saveNote(VIDEO_A, ref);
    const before = await library.saveStudyProgress(VIDEO_A, {
      ...ref, mode: 'dictation', dictationAttempt: { cueId: 'cue-1', value: 'draft' },
      savedPosition: { ...ref, timeMs: 2100 },
      reviewUpdate: { cueId: 'cue-1', starred: true, outcome: 'pass', today: '2026-12-13' },
    });
    await open(async page => {
      const doc = page.document, el = id => doc.getElementById(id);
      await waitFor(doc, () => !el('learning-modes').hidden && el('player-embed').firstElementChild);
      el('learning-drawer-toggle').click();
      el('sidebar-more-toggle').click();
      equal(el('cue-star-toggle').getAttribute('aria-pressed'), 'true');
      el('cue-star-toggle').click();
      await waitFor(doc, () => el('cue-star-toggle').getAttribute('aria-pressed') === 'false');
      const after = await library.getVideo(VIDEO_A);
      const prev = before.studyProgress.episodes[episodeId], next = after.studyProgress.episodes[episodeId];
      equal([after.notes, after.studyProgress.savedPosition, next.dictation, next.review.daily],
        [before.notes, before.studyProgress.savedPosition, prev.dictation, prev.review.daily]);
      const card = { ...prev.review.cards['cue-1'] };
      delete card.starred;
      equal(next.review.cards['cue-1'], card);
    });
  }));

test('V5c: group IDs and original times, suspect flag, split only at complete exercises', () => {
  const item = { id: 'grp:v1:cue-1+cue-2', cueIds: ['cue-1', 'cue-2'], text: 'We are ready.', startMs: 500, endMs: 4400 };
  const first = { answer: 'a'.repeat(6500), analysis: { items: [] }, help: 'letter' };
  const row = { item, first, last: first, suspect: true, privateData: 'DO_NOT_COPY' };
  const groups = reviewPromptGroups({ items: [row, { ...row, item: { ...item, id: 'cue-3', cueIds: ['cue-3'] } }] });
  equal(groups.map(g => [g.start, g.count, g.prompt.length <= 24000]), [[1, 1, true], [2, 1, true]]);
  const { items } = JSON.parse(groups[0].prompt.split('SOURCE_DATA:\n')[1]);
  equal([items[0].cueIds, items[0].startMs, items[0].endMs, items[0].suspect], [item.cueIds, 500, 4400, true]);
  expect(!/DO_NOT_COPY|cue-3/.test(groups[0].prompt), 'Copy the selected group only');
  equal(reviewPromptGroups({ items: [] }), []);
});

test('V5c: copy only checked review items, retain corrections, hints and no unsubmitted text', () =>
  withStudy(async ({ library, open }) => {
    await library.upsertVideo(VIDEO_A);
    await library.saveVideoSrt(VIDEO_A, parseSrt(makeSrt(['First.', 'Second.', 'Future secret.'])));
    const { activeEpisodeId: episodeId } = await library.saveEpisode(VIDEO_A,
      { title: 'Review', startCueId: 'cue-1', endCueId: 'cue-3' });
    for (const cueId of ['cue-1', 'cue-2', 'cue-3']) {
      await library.saveStudyProgress(VIDEO_A, { mode: 'review', episodeId, srtVersion: 1, reviewUpdate: { cueId, starred: true } });
    }
    await open(async page => {
      const doc = page.document, el = id => doc.getElementById(id);
      const copies = [];
      let denied = false;
      Object.defineProperty(page.navigator, 'clipboard', { value: { writeText: async text => {
        if (denied) throw new Error('Denied');
        copies.push(text);
      } } });
      await waitFor(doc, () => !el('review-banner').hidden);
      const type = (value, enter = true) => {
        const input = el('learning-draft');
        input.value = value;
        input.dispatchEvent(new page.Event('input', { bubbles: true }));
        if (enter) input.dispatchEvent(new page.KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      };
      el('review-ready-input').click();
      type('Fist.');
      equal(el('checked-prompt').hidden, true);
      el('dictation-show-answer').click();
      equal(el('checked-prompt').hidden, false);
      el('checked-copy').click();
      equal(copies.length, 1);
      type('First.', false);
      equal(el('checked-prompt').hidden, true);
      type('First.');
      await waitFor(doc, () => !el('review-outcome-status').hidden);
      el('learning-next').click();
      el('review-ready-input').click();
      el('dictation-hint-word').click();
      type('Second.');
      await waitFor(doc, () => !el('review-outcome-status').hidden);
      el('learning-next').click();
      el('review-ready-input').click();
      type('Unsubmitted', false);
      el('learning-next').click();
      equal(el('summary-copy').textContent, 'Copy summary (2 lines)');
      denied = true;
      el('summary-copy').click();
      await waitFor(doc, () => !el('summary-manual').hidden);
      const text = el('summary-manual').value;
      expect(!/Future secret|Unsubmitted|cue-3/.test(text), 'Never include unfinished exercises');
      const { items } = JSON.parse(text.split('SOURCE_DATA:\n')[1]);
      equal(items.map(row => row.id), ['cue-1', 'cue-2']);
      equal([items[0].first.answer, items[0].last.answer, items[1].last.help], ['Fist.', 'First.', 'word']);
      equal(items[0].last.differences, []);
      denied = false;
      el('summary-copy').click();
      equal(copies[1], text);
      el('review-continue').click();
      equal([el('summary-prompt').hidden, el('summary-manual').value], [true, '']);
      el('learning-next').click();
      equal(el('summary-prompt').hidden, true);
      el('review-ready-input').click();
      type('Third.');
      el('dictation-show-answer').click();
      page.__elisToday = '2026-12-14';
      el('checked-copy').click();
      equal(copies.length, 2);
      el('learning-next').click();
      equal(el('summary-prompt').hidden, true);
    });
  }));

test('V6: review lesson uses checked errors from this round only, discards stale clipboard', () =>
  withStudy(async ({ library, open }) => {
    await library.upsertVideo(VIDEO_A);
    await library.saveVideoSrt(VIDEO_A, parseSrt(makeSrt(['First.', 'Second.', 'Secret.'])));
    const { activeEpisodeId: episodeId } = await library.saveEpisode(VIDEO_A,
      { title: 'Review', startCueId: 'cue-1', endCueId: 'cue-3' });
    for (const cueId of ['cue-1', 'cue-2', 'cue-3']) {
      await library.saveStudyProgress(VIDEO_A, { mode: 'review', episodeId, srtVersion: 1, reviewUpdate: { cueId, starred: true } });
    }
    await open(async page => {
      const doc = page.document, el = id => doc.getElementById(id);
      const copies = [];
      Object.defineProperty(page.navigator, 'clipboard', { value: { writeText: async text => copies.push(text) } });
      await waitFor(doc, () => !el('review-banner').hidden);
      const submit = value => {
        const input = el('learning-draft');
        input.value = value;
        input.dispatchEvent(new page.Event('input', { bubbles: true }));
        input.dispatchEvent(new page.KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
        equal(el('checked-prompt').hidden, true);
        el('dictation-show-answer').click();
      };
      el('review-ready-input').click();
      submit('Fist.');
      equal(el('review-lesson-option').hidden, false);
      el('review-lesson').click();
      el('checked-copy').click();
      equal(JSON.parse(copies[0].split('SOURCE_DATA:\n')[1]).mistakes[0].answer, 'Fist.');
      submit('First.');
      equal([el('review-lesson-option').hidden, el('review-lesson').checked], [true, false]);
      el('learning-next').click();
      el('review-ready-input').click();
      submit('Sec.');
      el('review-lesson').click();
      el('checked-copy').click();
      expect(!/First\.|Secret\.|Fist\./.test(copies[1]), 'No corrected, unsubmitted or unrelated answers');
      equal(JSON.parse(copies[1].split('SOURCE_DATA:\n')[1]).cues.map(cue => cue.id), ['cue-2']);
      page.__elisToday = '2026-12-15';
      el('checked-copy').click();
      equal([copies.length, el('checked-prompt').hidden], [2, true]);
    });
  }));
