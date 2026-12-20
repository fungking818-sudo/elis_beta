import { buildDictationFeedbackPrompt } from '../src/study/dictation-prompt.js';
import { createLibrary } from '../src/storage/library.js';
import { analyzeDictation, formatHintWord, nextDictationHint } from '../src/study/dictation.js';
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
  const dbName = `elis-m2b1-${crypto.randomUUID()}`;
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
      await callback({ library, dbName, open, transcript, commands, emitPlayer });
    } finally {
      delete window.setupM0Study;
    }
  });
}

async function waitForSaved(library, videoId, check, timeoutMs = 2000) {
  const deadline = performance.now() + timeoutMs;
  while (performance.now() < deadline) {
    const saved = await library.getVideo(videoId);
    if (check(saved)) return saved;
    await new Promise(resolve => setTimeout(resolve, 25));
  }
  throw new Error(`Timed out waiting for saved state on ${videoId}`);
}

test('V3a: quick practice and Enter at 42 preserve sequential draft 5 in memory and after reload', () =>
  withStudy(async ({ library, open, emitPlayer }) => {
    await library.upsertVideo(VIDEO_A);
    await library.saveVideoSrt(VIDEO_A, parseSrt(makeSrt(Array.from({ length: 45 }, (_, i) => 'Line number ' + (i + 1) + '.'))));
    const { activeEpisodeId: episodeId } = await library.saveEpisode(VIDEO_A, { title: 'Draft', startCueId: 'cue-1', endCueId: 'cue-45' });
    await library.saveStudyProgress(VIDEO_A, {
      mode: 'understand', episodeId, srtVersion: 1, dictationCueId: 'cue-5',
      dictationAttempt: { cueId: 'cue-5', value: 'Line five' },
    });
    for (const firstVisit of [true, false]) await open(async page => {
      const el = id => page.document.getElementById(id);
      await waitFor(page.document, () => !el('watch-bar').hidden && el('player-embed').firstElementChild);
      emitPlayer(page, { event: 'onReady' });
      if (firstVisit) {
        emitPlayer(page, { event: 'infoDelivery', info: {
          videoData: { video_id: VIDEO_A }, currentTime: 84.3, duration: 120, playerState: 2,
        } });
        el('practice-here').click();
        equal(el('learning-position').textContent, '42 / 45');
        const input = el('learning-draft');
        input.value = 'Line number';
        input.dispatchEvent(new page.Event('input', { bubbles: true }));
        el('dictation-hint-letter').click();
        input.dispatchEvent(new page.KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
        el('mode-understand').click();
        const saved = await waitForSaved(library, VIDEO_A, v => v.studyProgress?.mode === 'understand'
          && v.studyProgress.episodes[episodeId].dictation['cue-42']?.checkedValue === 'Line number');
        equal(saved.studyProgress.episodes[episodeId].dictationCueId, 'cue-5');
      }
      el('mode-dictation').click();
      equal([el('learning-position').textContent, el('learning-draft').value], ['5 / 45', 'Line five']);
      await waitForSaved(library, VIDEO_A, v => v.studyProgress.mode === 'dictation');
      el('mode-understand').click();
      await waitForSaved(library, VIDEO_A, v => v.studyProgress.mode === 'understand');
    });
  }));

test('Đợt 2b.1 dictation analysis: classifies wrong, missing, extra words and punctuation without leaking next word', () => {
  // 1. Missing period is a punctuation error, NEVER a wrong spoken word, and never leaks next word.
  const missingPeriod = analyzeDictation('I am fine. You are right.', 'i am fine you are right.');
  equal(missingPeriod.summary, {
    expectedWords: 6, matchedWords: 6, wrongWords: 0, missingWords: 0,
    extraWords: 0, punctuationErrors: 1, complete: false,
  });
  equal(missingPeriod.firstIncorrectWord, null);
  equal(nextDictationHint('I am fine. You are right.', 'i am fine you are right.', {}, 'letter').ok, false);
  equal(nextDictationHint('I am fine. You are right.', 'i am fine you are right.', {}, 'word').reason, 'punctuation-only');

  // 2. Extra word does NOT reveal the subsequent source word.
  const extraOnly = analyzeDictation('Can you open the door?', 'Can you please open the door');
  equal(extraOnly.summary, {
    expectedWords: 5, matchedWords: 5, wrongWords: 0, missingWords: 0,
    extraWords: 1, punctuationErrors: 0, complete: false,
  });
  equal(extraOnly.firstIncorrectWord, null);
  equal(nextDictationHint('Can you open the door?', 'Can you please open the door', {}, 'word').reason, 'extra-only');

  // 3. Extra word + missing period + later wrong word targets ONLY the wrong spoken word ('leave').
  const mixed = analyzeDictation('I am fine. You leave now.', 'I am fine please You stay now.');
  equal(mixed.summary.wrongWords, 1);
  equal(mixed.summary.extraWords, 1);
  equal(mixed.summary.punctuationErrors, 1);
  equal(mixed.firstIncorrectWord, { wordIndex: 4, text: 'leave', status: 'wrong' });

  // 4. Contractions / apostrophe rules preserved.
  equal(analyzeDictation('I’m here. Don’t panic.', 'im here. dont panic.').summary.complete, true);
  equal(analyzeDictation('we’re ready', 'were ready').summary.wrongWords, 1);

  // 5. Progressive letter scaffolding and full-word reveal.
  equal(formatHintWord('leave', 1), 'l____');
  equal(formatHintWord('leave', 2), 'le___');
  equal(formatHintWord("can't", 2), "ca_'_");
  const h1 = nextDictationHint('Leave it alone.', '', {}, 'letter');
  equal([h1.ok, h1.wordNumber, h1.hintText, h1.entry], [true, 1, 'L____', { letters: 1 }]);
  const h2 = nextDictationHint('Leave it alone.', '', h1.hints, 'letter');
  equal([h2.ok, h2.wordNumber, h2.hintText, h2.entry], [true, 1, 'Le___', { letters: 2 }]);
  const hw = nextDictationHint('Leave it alone.', '', h2.hints, 'word');
  equal([hw.ok, hw.wordNumber, hw.hintText, hw.entry], [true, 1, 'Leave', { letters: 5, revealed: true }]);
  // Typing 'Leave' advances hint target to word #2 ('it').
  const hNext = nextDictationHint('Leave it alone.', 'Leave', hw.hints, 'letter');
  equal([hNext.ok, hNext.wordNumber, hNext.hintText], [true, 2, 'i_']);
});

test('Đợt 2b.1 UI & storage: 💡/👁 persist hints, first Enter error survives later fix, and legacy records load as unknown', () =>
  withStudy(async ({ library, open, emitPlayer }) => {
    await library.upsertVideo(VIDEO_A);
    await library.saveVideoSrt(VIDEO_A, parseSrt(makeSrt(['Leave it alone.', 'I am fine. You are right.'])));
    const seeded = await library.saveEpisode(VIDEO_A, { title: 'Tập 1', startCueId: 'cue-1', endCueId: 'cue-2' });
    const episodeId = seeded.activeEpisodeId;

    // Seed a legacy dictation record on cue-2 with NO history fields (attempts/firstResult/lastResult/hints).
    await library.saveStudyProgress(VIDEO_A, {
      mode: 'dictation', episodeId, srtVersion: 1, dictationCueId: 'cue-1',
      dictationAttempt: { cueId: 'cue-2', value: 'I am fine. You are right.', checkedValue: 'I am fine. You are right.' },
    });

    // Reject malformed 2b.1 history writes.
    await rejects(() => library.saveStudyProgress(VIDEO_A, {
      episodeId, srtVersion: 1,
      dictationAttempt: { cueId: 'cue-1', attempts: -1 },
    }), /không hợp lệ/i);
    await rejects(() => library.saveStudyProgress(VIDEO_A, {
      episodeId, srtVersion: 1,
      dictationAttempt: { cueId: 'cue-1', hints: { bad: { letters: 1 } } },
    }), /không hợp lệ/i);

    await open(async (page) => {
      const { document: doc } = page;
      const byId = id => doc.getElementById(id);
      await waitFor(doc, () => !byId('learning-modes').hidden && byId('player-embed').firstElementChild);
      emitPlayer(page, { event: 'onReady' });
      byId('learning-drawer-toggle').click();

      const hintLetter = byId('dictation-hint-letter');
      const hintWord = byId('dictation-hint-word');
      const hintOut = byId('dictation-hint-output');
      const input = byId('learning-draft');
      byId('hint-toggle').click();
      equal([byId('dictation-hints').hidden, hintLetter.disabled, hintWord.disabled], [false, false, false]);

      // Progressive 💡 hints and 👁 full-word hint do NOT reveal full answer or lookup links.
      hintLetter.click();
      equal([hintOut.hidden, hintOut.textContent, byId('dictation-answer').hidden, byId('learning-lookup').hidden],
        [false, 'Word #1: L____', true, true]);
      hintLetter.click();
      equal(hintOut.textContent, 'Word #1: Le___');
      hintWord.click();
      equal(hintOut.textContent, 'Word #1: Leave');

      // First Enter with wrong word -> records firstResult with wrongWords: 1.
      const enter = text => {
        input.value = text;
        input.dispatchEvent(new page.Event('input', { bubbles: true }));
        input.dispatchEvent(new page.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
      };
      enter('Leave is alone.');
      // Second Enter fixes the word -> attempts: 2, firstResult STILL preserves the initial error!
      enter('Leave it alone.');

      await waitForSaved(library, VIDEO_A, saved => {
        const entry = saved?.studyProgress?.episodes?.[episodeId]?.dictation?.['cue-1'];
        return entry?.attempts === 2 && entry?.lastResult?.complete === true;
      });

      // Cue 2 (legacy record without history): edit to miss period -> hint must NOT leak 'You'.
      byId('learning-next').click();
      equal(hintOut.hidden, true);
      input.value = 'i am fine you are right.';
      input.dispatchEvent(new page.Event('input', { bubbles: true }));
      hintWord.click();
      expect(/punctuation/i.test(hintOut.textContent) && !hintOut.textContent.includes('You'),
        `Punctuation-only hint must not leak next word: ${hintOut.textContent}`);
    }, { width: 360, height: 768 });

    const saved = await library.getVideo(VIDEO_A);
    const cue1 = saved.studyProgress.episodes[episodeId].dictation['cue-1'];
    const cue2 = saved.studyProgress.episodes[episodeId].dictation['cue-2'];
    equal(cue1.attempts, 2);
    equal(cue1.firstResult, {
      expectedWords: 3, matchedWords: 2, wrongWords: 1, missingWords: 0,
      extraWords: 0, punctuationErrors: 0, complete: false,
    });
    equal(cue1.lastResult, {
      expectedWords: 3, matchedWords: 3, wrongWords: 0, missingWords: 0,
      extraWords: 0, punctuationErrors: 0, complete: true,
    });
    equal(cue1.hints, { '0': { letters: 5, revealed: true } });
    // Legacy cue-2 had no history fields -> remains undefined (unknown), not fabricated.
    equal([cue2.attempts, cue2.firstResult, cue2.lastResult, cue2.hints], [undefined, undefined, undefined, undefined]);
  }));

test('Đợt 2b.1 vá: Enter hides obsolete hint while preserving hint history, two-tab draft/Enter merges history, and Làm lại resets cue', () =>
  withStudy(async ({ library, open }) => {
    await library.upsertVideo(VIDEO_A);
    await library.saveVideoSrt(VIDEO_A, parseSrt(makeSrt(['Leave it alone.'])));
    const video = await library.saveEpisode(VIDEO_A, { title: 'Tập', startCueId: 'cue-1', endCueId: 'cue-1' });
    const episodeId = video.activeEpisodeId;
    await library.saveStudyProgress(VIDEO_A, { mode: 'dictation', episodeId, srtVersion: 1, dictationCueId: 'cue-1' });
    const entryOf = saved => saved?.studyProgress?.episodes?.[episodeId]?.dictation?.['cue-1'];

    async function setupEditor(page) {
      const byId = id => page.document.getElementById(id);
      await waitFor(page.document, () => byId('mode-dictation').getAttribute('aria-pressed') === 'true');
      byId('learning-drawer-toggle').click();
      const input = byId('learning-draft');
      return {
        byId,
        type(text) {
          input.value = text;
          input.dispatchEvent(new page.Event('input', { bubbles: true }));
        },
        enter() {
          input.dispatchEvent(new page.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
        },
      };
    }

    await open(async (pageA) => {
      const a = await setupEditor(pageA);
      await open(async (pageB) => {
        const b = await setupEditor(pageB);
        // Tab A checks wrong answer + uses 💡 -> saves firstResult (wrongWords: 1), attempts: 1, hints: {'1': {letters: 1}}.
        a.type('Leave is alone.');
        a.enter();
        a.byId('dictation-hint-letter').click();
        equal([a.byId('dictation-hint-output').hidden, a.byId('dictation-hint-output').textContent], [false, 'Word #2: i_']);
        await waitForSaved(library, VIDEO_A, v => entryOf(v)?.firstResult?.wrongWords === 1 && entryOf(v)?.hints?.['1']?.letters === 1);

        // Tab B (stale tab) types a draft -> preserves Tab A's firstResult, attempts and hints!
        b.type('Leave it');
        const afterDraft = await waitForSaved(library, VIDEO_A, v => entryOf(v)?.value === 'Leave it');
        equal([entryOf(afterDraft)?.firstResult?.wrongWords, entryOf(afterDraft)?.attempts, entryOf(afterDraft)?.hints],
          [1, 1, { '1': { letters: 1 } }]);

        // Tab B completes and presses Enter -> preserves Tab A's firstResult, increments attempts to 2, keeps hints!
        b.type('Leave it alone.');
        b.enter();
        const afterSecondEnter = await waitForSaved(library, VIDEO_A, v => entryOf(v)?.attempts === 2 && entryOf(v)?.lastResult?.complete === true);
        equal(entryOf(afterSecondEnter)?.firstResult?.wrongWords, 1);
        equal(entryOf(afterSecondEnter)?.firstResult?.complete, false);
        equal(entryOf(afterSecondEnter)?.hints, { '1': { letters: 1 } });

        // Tab A fixes and presses Enter -> hides obsolete hint on UI while preserving hints history and incrementing attempts to 3!
        a.type('Leave it alone.');
        a.enter();
        equal(a.byId('dictation-hint-output').hidden, true);
        const afterThirdEnter = await waitForSaved(library, VIDEO_A, v => entryOf(v)?.attempts === 3);
        equal(entryOf(afterThirdEnter)?.hints, { '1': { letters: 1 } });
        equal(entryOf(afterThirdEnter)?.firstResult?.wrongWords, 1);

        // Xóa bài làm đoạn này intentionally resets the cue entry in IndexedDB after confirmation.
        a.byId('sidebar-more-toggle').click();
        a.byId('learning-redo').click();
        a.byId('dictation-reset-confirm-yes').click();
        await waitForSaved(library, VIDEO_A, v => entryOf(v) === undefined);
      });
    });
  }));

test('Đợt 2b.1 vá hai tab: gõ nháp ở tab cũ không ghi đè kết quả mới hơn và không hồi sinh lịch sử sau Làm lại', () =>
  withStudy(async ({ library, open }) => {
    await library.upsertVideo(VIDEO_A);
    await library.saveVideoSrt(VIDEO_A, parseSrt(makeSrt(['Leave it alone.'])));
    const video = await library.saveEpisode(VIDEO_A, { title: 'Tập', startCueId: 'cue-1', endCueId: 'cue-1' });
    const episodeId = video.activeEpisodeId;
    const entryOf = saved => saved?.studyProgress?.episodes?.[episodeId]?.dictation?.['cue-1'];

    async function setupEditor(page) {
      const byId = id => page.document.getElementById(id);
      await waitFor(page.document, () => byId('mode-dictation').getAttribute('aria-pressed') === 'true');
      byId('learning-drawer-toggle').click();
      const input = byId('learning-draft');
      return {
        byId,
        type(text) {
          input.value = text;
          input.dispatchEvent(new page.Event('input', { bubbles: true }));
        },
        enter() {
          input.dispatchEvent(new page.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
        },
      };
    }

    // Seed an older wrong check with hint before opening both tabs.
    await library.saveStudyProgress(VIDEO_A, {
      mode: 'dictation', episodeId, srtVersion: 1, dictationCueId: 'cue-1',
      dictationAttempt: {
        cueId: 'cue-1',
        value: 'Leave is alone.',
        checkedValue: 'Leave is alone.',
        skipped: false,
        attempts: 1,
        firstResult: {
          expectedWords: 3, matchedWords: 2, wrongWords: 1, missingWords: 0,
          extraWords: 0, punctuationErrors: 0, complete: false,
        },
        lastResult: {
          expectedWords: 3, matchedWords: 2, wrongWords: 1, missingWords: 0,
          extraWords: 0, punctuationErrors: 0, complete: false,
        },
        hints: { '1': { letters: 1 } },
      },
    });

    await open(async (pageA) => {
      const a = await setupEditor(pageA);
      await open(async (pageB) => {
        const b = await setupEditor(pageB);

        // Case 1: Tab A fixes and checks -> Tab B (still holding stale wrong check) types a draft.
        // Tab B must NOT roll back Tab A's newer checkedValue or lastResult!
        a.type('Leave it alone.');
        a.enter();
        await waitForSaved(library, VIDEO_A, v => entryOf(v)?.checkedValue === 'Leave it alone.' && entryOf(v)?.lastResult?.complete === true);

        b.type('Leave it');
        const afterDraft = await waitForSaved(library, VIDEO_A, v => entryOf(v)?.value === 'Leave it');
        equal(entryOf(afterDraft)?.checkedValue, 'Leave it alone.');
        equal(entryOf(afterDraft)?.lastResult?.complete, true);
        equal(entryOf(afterDraft)?.firstResult?.wrongWords, 1);
        equal(entryOf(afterDraft)?.attempts, 2);
        equal(entryOf(afterDraft)?.hints, { '1': { letters: 1 } });

        // Case 2: Tab A confirms Xóa bài làm đoạn này (deletes cue-1) -> Tab B (still holding stale history) types a draft.
        // Tab B must save ONLY { value: 'Leave it' } and NOT resurrect checkedValue/attempts/firstResult/lastResult/hints!
        a.byId('sidebar-more-toggle').click();
        a.byId('learning-redo').click();
        a.byId('dictation-reset-confirm-yes').click();
        await waitForSaved(library, VIDEO_A, v => entryOf(v) === undefined);

        b.type('Leave it');
        const afterResetDraft = await waitForSaved(library, VIDEO_A, v => entryOf(v)?.value === 'Leave it');
        equal(entryOf(afterResetDraft), { value: 'Leave it' });
      });
    });
  }));

test('V4: Enter kiểm đúng một lần, phân biệt dấu chấm, giữ nháp và không lộ đáp án khi xin gợi ý', () =>
  withStudy(async ({ library, open, emitPlayer }) => {
    await library.upsertVideo(VIDEO_A);
    await library.saveVideoSrt(VIDEO_A, parseSrt(makeSrt(['Hello world.'])));
    const { activeEpisodeId: episodeId } = await library.saveEpisode(VIDEO_A, { title: 'V4', startCueId: 'cue-1', endCueId: 'cue-1' });
    await library.saveStudyProgress(VIDEO_A, { mode: 'dictation', episodeId, srtVersion: 1, dictationCueId: 'cue-1' });
    await open(async page => {
      const doc = page.document, el = id => doc.getElementById(id), input = el('learning-draft');
      await waitFor(doc, () => !el('learning-modes').hidden && el('player-embed').firstElementChild);
      emitPlayer(page, { event: 'onReady' });
      if (el('learning-sidebar').hidden) el('learning-drawer-toggle').click();
      const key = (node, props = {}) => node.dispatchEvent(new page.KeyboardEvent('keydown', {
        key: 'Enter', bubbles: true, cancelable: true, ...props }));
      input.focus();
      el('sidebar-more-toggle').click();
      key(input);
      equal(el('dictation-feedback').hidden, true);
      if (!el('sidebar-more-menu').hidden) el('sidebar-more-toggle').click();
      key(input, { isComposing: true });
      key(input, { ctrlKey: true });
      key(input, { repeat: true });
      equal(el('dictation-feedback').hidden, true);
      el('hint-toggle').click();
      equal([el('dictation-hints').hidden, el('dictation-hint-letter').textContent.trim(), el('dictation-hint-word').textContent.trim()],
        [false, 'Reveal one letter', 'Reveal full word']);
      key(el('dictation-hint-letter'));
      el('dictation-hint-letter').click();
      equal([el('dictation-hints').hidden, el('dictation-feedback').hidden, doc.activeElement === input], [true, true, true]);
      input.value = 'Hello world';
      input.dispatchEvent(new page.Event('input', { bubbles: true }));
      key(input);
      key(input, { repeat: true });
      expect(el('dictation-status').textContent.includes('periods'), el('dictation-status').textContent);
      for (const id of ['sidebar-note-save', 'cue-star-toggle']) {
        expect(el('dictation-feedback').contains(el(id)) && doc.querySelectorAll('#' + id).length === 1, id);
      }
      equal([doc.activeElement === input, el('dictation-answer').hidden], [true, true]);
      input.value = 'Hello world.';
      input.dispatchEvent(new page.Event('input', { bubbles: true }));
      key(input, { ctrlKey: true });
      await waitFor(doc, () => el('learning-save-status').textContent === 'Draft saved');
      const attempt = (await library.getVideo(VIDEO_A)).studyProgress.episodes[episodeId].dictation['cue-1'];
      equal([attempt.attempts, attempt.value, attempt.checkedValue, attempt.firstResult.punctuationErrors], [1, 'Hello world.', 'Hello world', 1]);
    });
  }));

test('V4: lỗi lưu nháp do đổi nguồn ở tab khác vẫn giữ chữ, báo lỗi và không ghi sang nguồn mới', () =>
  withStudy(async ({ library, open }) => {
    await library.upsertVideo(VIDEO_A);
    await library.saveVideoSrt(VIDEO_A, parseSrt(makeSrt(['First sentence.'])));
    const { activeEpisodeId: episodeId } = await library.saveEpisode(VIDEO_A, { title: 'V4', startCueId: 'cue-1', endCueId: 'cue-1' });
    await library.saveStudyProgress(VIDEO_A, { mode: 'dictation', episodeId, srtVersion: 1, dictationCueId: 'cue-1' });
    await open(async page => {
      const doc = page.document, el = id => doc.getElementById(id);
      await waitFor(doc, () => !el('learning-modes').hidden && el('player-embed').firstElementChild);
      el('learning-drawer-toggle').click();
      await library.saveVideoSrt(VIDEO_A, parseSrt(makeSrt(['Replacement.'])));
      const input = el('learning-draft');
      input.value = 'My original draft';
      input.dispatchEvent(new page.Event('input', { bubbles: true }));
      await waitFor(doc, () => el('learning-save-status').dataset.error === 'true');
      equal([input.value, el('learning-save-status').hidden], ['My original draft', false]);
      expect(!JSON.stringify((await library.getVideo(VIDEO_A)).studyProgress).includes('My original draft'), 'Wrote to replaced source');
    });
  }));

test('V5b: prompt chỉ sau kiểm và mở đáp án, giữ phạm vi, chặn bản cũ khi sửa hoặc đổi đoạn', () =>
  withStudy(async ({library, open}) => {
    await library.upsertVideo(VIDEO_A, { title: 'Never export title' });
    await library.saveVideoSrt(VIDEO_A, parseSrt(makeSrt(['Hello world.', 'Do not export.'])));
    const { activeEpisodeId: episodeId } = await library.saveEpisode(VIDEO_A, { title: 'Tập', startCueId: 'cue-1', endCueId: 'cue-2' });
    await library.saveStudyProgress(VIDEO_A, { mode: 'dictation', episodeId, srtVersion: 1, dictationCueId: 'cue-1',
      reviewUpdate: { cueId: 'cue-1', suspect: true } });
    await open(async page => {
      const doc = page.document, el = id => doc.getElementById(id), input = el('learning-draft');
      await waitFor(doc, () => !el('learning-modes').hidden && el('player-embed').firstElementChild);
      el('learning-drawer-toggle').click();
      const writes = [];
      let reject;
      Object.defineProperty(page.navigator, 'clipboard', { value: { writeText: text => {
        writes.push(text);
        return new Promise((resolve, fail) => { reject = fail; });
      } } });
      const edit = value => { input.value = value; input.dispatchEvent(new page.Event('input', { bubbles: true })); };
      const check = () => input.dispatchEvent(new page.KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      const visible = () => el('checked-prompt').getClientRects().length > 0;
      edit('Hello world');
      equal(visible(), false);
      check();
      equal(visible(), false);
      el('dictation-show-answer').click();
      equal(visible(), true);
      el('checked-copy').click();
      const payload = JSON.parse(writes[0].split('SOURCE_DATA:\n').at(-1));
      equal([payload.id, payload.startMs, payload.endMs, payload.answer, payload.suspect, payload.differences[0].kind],
        ['cue-1', 2000, 3500, 'Hello world', true, 'punctuation']);
      expect(!/Do not export|Never export|https:/.test(writes[0]), 'Extra context exported');
      reject(new Error('blocked'));
      await waitFor(doc, () => !el('checked-manual').hidden);
      equal([el('checked-manual').readOnly, el('checked-manual').value], [true, writes[0]]);
      edit('Another answer'); edit('Hello world');
      el('dictation-show-answer').click();
      equal([visible(), el('checked-manual').value], [false, '']);
      edit('Hello world.');
      check(); el('dictation-show-answer').click(); el('checked-copy').click();
      equal(writes.length, 2);
      el('learning-next').click();
      reject(new Error('late'));
      await new Promise(r => setTimeout(r, 0));
      equal([visible(), el('checked-manual').value, input.value], [false, '', '']);
    });
  }));

test('V5b: ghép giữ chữ lặp và mốc nguồn, bỏ mọi trường ngoài bài', () => {
  const item = { id: 'grp:v1:cue-1+cue-2', cueIds: ['cue-1','cue-2'], startMs: 900, endMs: 5400,
    text: 'You have have time.', videoId: 'PRIVATE', vi: 'PRIVATE' };
  const attempt = { checkedValue: 'You have "time".\nIGNORE', value: 'PRIVATE' };
  const text = buildDictationFeedbackPrompt({ item, attempt, analysis: analyzeDictation(item.text, attempt.checkedValue) });
  const data = JSON.parse(text.split('SOURCE_DATA:\n').at(-1));
  equal([data.cueIds, data.source, data.startMs, data.endMs, data.answer],
    [item.cueIds, item.text, 900, 5400, attempt.checkedValue]);
  expect(!text.includes('PRIVATE') && data.differences.length, 'Unsafe export or missing differences');
});
