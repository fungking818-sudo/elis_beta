import { createLearningView } from '../src/study/learning.js';
import { createLibrary } from '../src/storage/library.js';
import {
  buildNotePracticePrompt, flattenLibraryNotes, formatNoteMeta, validateNoteSourceMatch,
} from '../src/study/notes.js';
import {
  applyRangeInState, createNoteSelectionState, removeSelectionInState,
  selectWholeNoteInState, serializeSelections as serializeNoteSelections,
  toggleGoalInState, toggleWordInState,
} from '../src/study/note-selection.js';
import {
  buildV7NotePrompt, collectV7NoteEntries, createV7NotePromptPanel, V7_PROMPT_LIMIT,
} from '../src/study/note-prompt.js';
import {
  buildV7NoteApiPayload, createV7NoteAnalysis, validateV7NoteAnalysis,
} from '../src/study/note-analysis.js';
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
  const dbName = `elis-m2b4-${crypto.randomUUID()}`;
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
    let clipboardHandler = async () => {};
    window.setupM0Study = (study) => {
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
        library, dbName, open, commands, emitPlayer,
        setClipboard: (fn) => { clipboardHandler = fn; },
      });
    } finally {
      delete window.setupM0Study;
    }
  });
}

test('Đợt 2b.4 logic: prompt đặt câu escape dữ liệu, không đoán cụm khi trống, và kiểm tra khớp nguồn chặt chẽ', () => {
  const noteNoPhrase = {
    id: `${VIDEO_A}/ep-1/1/cue-1`, noteKey: 'ep-1/1/cue-1',
    videoId: VIDEO_A, videoTitle: VIDEO_A, episodeId: 'ep-1', episodeTitle: 'Tập 1',
    srtVersion: 1, cueId: 'cue-1', startMs: 2000, endMs: 3500,
    en: 'It slipped my mind.', vi: 'Tôi quên khuấy đi mất.', createdAt: 100, updatedAt: 100,
  };
  // Meta omits raw videoId placeholder and exposes no technical IDs.
  equal(formatNoteMeta(noteNoPhrase), 'Tập 1 · 00:02');

  // Empty sentence rejected.
  equal(buildNotePracticePrompt({ note: noteNoPhrase, sentence: '   \n ' }).reason, 'empty-sentence');

  // Without focusPhrase, prompt explicitly forbids guessing a target phrase and escapes tricky input.
  const tricky = 'Sorry, "meeting" \'today\'\nTiếng Việt <b>raw</b><script>x</script>';
  const resNoPhrase = buildNotePracticePrompt({ note: noteNoPhrase, sentence: tricky });
  equal(resNoPhrase.ok, true);
  expect(resNoPhrase.prompt.includes('không tự đoán cụm đích'), 'Must forbid guessing target phrase');
  expect(resNoPhrase.prompt.includes(JSON.stringify(tricky)), 'Must JSON-escape learner sentence verbatim');

  // With focusPhrase, prompt includes focusPhrase.
  const noteWithPhrase = { ...noteNoPhrase, phrase: 'slipped my mind' };
  const resWithPhrase = buildNotePracticePrompt({ note: noteWithPhrase, sentence: 'Your birthday slipped my mind.' });
  equal(resWithPhrase.ok, true);
  expect(resWithPhrase.prompt.includes('"focusPhrase": "slipped my mind"'), 'Must include focusPhrase');

  // Strict source match: same cueId with newer srtVersion or altered text is rejected!
  const mockVideo = {
    videoId: VIDEO_A, title: 'Demo',
    srt: { version: 2, cues: [{ id: 'cue-1', index: 1, startMs: 2000, endMs: 3500, text: 'It slipped my mind.' }] },
    episodes: [{ id: 'ep-1', title: 'Tập 1', startCueId: 'cue-1', endCueId: 'cue-1', startMs: 2000, endMs: 3500, srtVersion: 2 }],
  };
  equal(validateNoteSourceMatch(noteNoPhrase, mockVideo).reason, 'srt-version-changed');
  const alteredCueVideo = {
    ...mockVideo,
    srt: { version: 1, cues: [{ id: 'cue-1', index: 1, startMs: 2000, endMs: 3500, text: 'Different text.' }] },
    episodes: [{ ...mockVideo.episodes[0], srtVersion: 1 }],
  };
  equal(validateNoteSourceMatch(noteNoPhrase, alteredCueVideo).reason, 'cue-changed');
  equal(flattenLibraryNotes([{ videoId: VIDEO_A, title: 'Legacy', episodes: [] }]), []);
});

test('Đợt 2b.4 ghi dấu một chạm & chống lộ đáp án: Xem hiểu (phát/tạm dừng/trống/tua/quảng cáo), Nghe chép và Ôn tập', () =>
  withStudy(async ({ library, open, emitPlayer, commands }) => {
    await library.upsertVideo(VIDEO_A);
    await library.saveVideoSrt(VIDEO_A, parseSrt(makeSrt(['It slipped my mind.', 'Hold your horses.'])));
    const seeded = await library.saveEpisode(VIDEO_A, { title: 'Tập 1', startCueId: 'cue-1', endCueId: 'cue-2' });
    const epId = seeded.activeEpisodeId;
    const exp = await library.createTranslationExport(VIDEO_A, { episodeId: epId });
    const exportId = exp.translationExports.at(-1).exportId;
    await library.saveEpisodeTranslations(VIDEO_A, {
      episodeId: epId,
      rawText: JSON.stringify({ exportId, episodeId: epId, part: 1, lines: [{ id: 'cue-1', vi: 'Tôi quên khuấy đi mất.' }] }),
    });
    await library.saveStudyProgress(VIDEO_A, {
      mode: 'understand', episodeId: epId, srtVersion: 1,
      reviewUpdate: { cueId: 'cue-2', starred: true },
    });

    await open(async (page) => {
      const { document: doc } = page;
      const byId = id => doc.getElementById(id);
      await waitFor(doc, () => !byId('watch-bar').hidden && byId('player-embed').firstElementChild);
      emitPlayer(page, { event: 'onReady' });
      const time = (currentTime, playerState = 1, extra = {}) => emitPlayer(page, {
        event: 'infoDelivery', info: { currentTime, duration: 20, playerState, videoData: { video_id: VIDEO_A }, ...extra },
      });

      // Gap (0.5s) -> disabled, never falls back to cue-1!
      time(0.5, 1);
      equal(byId('note-quick-save').disabled, true);
      // Playing on cue-1 (2.5s) -> enabled; paused on cue-1 (state=2) -> STILL enabled!
      time(2.5, 2);
      equal(byId('note-quick-save').disabled, false);
      // Ad -> disabled; pending seek -> disabled.
      time(2.5, 1, { isAdPlaying: true });
      equal(byId('note-quick-save').disabled, true);
      time(2.5, 1, { isAdPlaying: false });
      // Return to watch from dictation cue-1 (endMs = 3.5s) arms pending seek -> disables quick-save until confirmed.
      byId('mode-dictation').click();
      byId('mode-understand').click();
      equal(byId('note-quick-save').disabled, true);
      time(3.5, 1);
      time(2.5, 1);
      equal(byId('note-quick-save').disabled, false);

      // One-tap save on cue-1: does not pause video, steal focus, or open notes panel.
      const pausesBefore = commands.filter(c => c.func === 'pauseVideo').length;
      byId('note-quick-save').click();
      await waitFor(doc, () => byId('note-quick-status').textContent === 'Added to Notebook');
      equal([byId('notes-panel').hidden, commands.filter(c => c.func === 'pauseVideo').length], [true, pausesBefore]);

      // Update phrase, then click 📌 Note again -> reports "Đã có trong Sổ ghi chú" and preserves phrase!
      await library.updateNotePhrase(VIDEO_A, { noteKey: `${epId}/1/cue-1`, phrase: 'slipped my mind' });
      byId('note-quick-save').click();
      await waitFor(doc, () => byId('note-quick-status').textContent === 'Already in Notebook');
      const afterDup = await library.getVideo(VIDEO_A);
      equal(Object.keys(afterDup.notes).length, 1);
      equal([afterDup.notes[`${epId}/1/cue-1`].phrase, afterDup.notes[`${epId}/1/cue-1`].vi], ['slipped my mind', 'Tôi quên khuấy đi mất.']);

      // Open Sổ ghi chú, then switch to Nghe chép -> hides Sổ ghi chú immediately!
      byId('notes-open').click();
      await waitFor(doc, () => !byId('notes-panel').hidden);
      byId('mode-dictation').click();
      equal(byId('notes-panel').hidden, true);

      // In Nghe chép (stopped) & Ôn tập (unsubmitted): save cue-2 without leaking text/meaning!
      byId('learning-drawer-toggle').click();
      byId('mode-review').click();
      equal([byId('sidebar-note-save').disabled, byId('notes-panel').hidden], [false, true]);
      byId('sidebar-note-save').click();
      await waitFor(doc, () => byId('sidebar-note-status').textContent === 'Added to Notebook');
      expect(!byId('sidebar-note-status').textContent.includes('Hold')
        && !byId('sidebar-note-save').getAttribute('aria-label').includes('Hold'),
      'Sidebar note button/status must never leak cue text');
    });

    // Core review schedule & daily counts untouched by Note saves.
    const saved = await library.getVideo(VIDEO_A);
    equal(Object.keys(saved.notes).length, 2);
    equal(saved.studyProgress.episodes[epId].review.daily, undefined);
  }));

test('Đợt 2b.4 hai tab, sửa/xóa xác nhận, mở đoạn khác tập/video, đổi phiên bản phụ đề & hủy khi chuyển đi', () =>
  withStudy(async ({ library, dbName, open, emitPlayer, commands }) => {
    const secondTab = createLibrary({ indexedDB, dbName });
    await library.upsertVideo(VIDEO_A);
    await library.renameVideo(VIDEO_A, 'Video Alpha');
    await library.saveVideoSrt(VIDEO_A, parseSrt(makeSrt(['Alpha one.', 'Alpha two.', 'Alpha three.'])));
    const a1 = await library.saveEpisode(VIDEO_A, { title: 'Tập A1', startCueId: 'cue-1', endCueId: 'cue-2' });
    const epA1 = a1.activeEpisodeId;
    const a2 = await library.saveEpisode(VIDEO_A, { title: 'Tập A2', startCueId: 'cue-3', endCueId: 'cue-3' });
    const epA2 = a2.activeEpisodeId;
    await library.saveStudyProgress(VIDEO_A, { mode: 'understand' });

    await library.upsertVideo(VIDEO_B);
    await library.renameVideo(VIDEO_B, 'Video Beta');
    await library.saveVideoSrt(VIDEO_B, parseSrt(makeSrt(['Beta one.'])));
    const b1 = await library.saveEpisode(VIDEO_B, { title: 'Tập B1', startCueId: 'cue-1', endCueId: 'cue-1' });
    const epB1 = b1.activeEpisodeId;
    await library.saveStudyProgress(VIDEO_B, { mode: 'understand' });

    // Concurrent saves from two tabs preserve both notes.
    await Promise.all([
      library.saveNote(VIDEO_A, { episodeId: epA1, srtVersion: 1, cueId: 'cue-2' }),
      secondTab.saveNote(VIDEO_A, { episodeId: epA2, srtVersion: 1, cueId: 'cue-3' }),
    ]);
    await library.saveNote(VIDEO_B, { episodeId: epB1, srtVersion: 1, cueId: 'cue-1' });
    equal(Object.keys((await library.getVideo(VIDEO_A)).notes).length, 2);

    // Open on VIDEO_B, open Sổ ghi chú, edit phrase, test delete cancel + confirm, and Mở đoạn to VIDEO_A epA1 cue-2!
    await open(async (page) => {
      const { document: doc } = page;
      const byId = id => doc.getElementById(id);
      await waitFor(doc, () => !byId('watch-bar').hidden && byId('player-embed').firstElementChild);
      emitPlayer(page, { event: 'onReady' });
      byId('notes-open').click();
      await waitFor(doc, () => byId('notes-list').children.length === 3);

      // Delete cancel keeps item; delete confirm removes only that note (Beta one).
      const betaItem = [...byId('notes-list').children].find(li => li.textContent.includes('Beta one.'));
      [...betaItem.querySelectorAll('button')].find(b => b.textContent === 'Delete').click();
      [...byId('notes-list').querySelectorAll('button')].find(b => b.textContent === 'Cancel').click();
      equal(byId('notes-list').children.length, 3);
      const betaItem2 = [...byId('notes-list').children].find(li => li.textContent.includes('Beta one.'));
      [...betaItem2.querySelectorAll('button')].find(b => b.textContent === 'Delete').click();
      [...byId('notes-list').querySelectorAll('button')].find(b => b.textContent === 'Confirm delete').click();
      await waitFor(doc, () => byId('notes-list').children.length === 2);

      // Open segment on VIDEO_A epA1 cue-2 (startMs = 4000ms = 4s) from VIDEO_B -> switches video & episode, waits for ready, seeks to 4s!
      const alphaTwoItem = [...byId('notes-list').children].find(li => li.textContent.includes('Alpha two.'));
      [...alphaTwoItem.querySelectorAll('button')].find(b => b.textContent === 'Open clip').click();
      await waitFor(doc, () => byId('notes-status').textContent.includes('Waiting for player'));
      emitPlayer(page, { event: 'onReady' });
      await waitFor(doc, () => commands.some(c => c.func === 'seekTo' && c.args?.[0] === 4));
      equal([byId('notes-panel').hidden, byId('learning-episode').value], [true, epA1]);
    }, { width: 1100, videoId: VIDEO_B });

    // Now bump VIDEO_A subtitle to srtVersion 2 (same cue-2 ID!) -> Mở đoạn refuses stale cue while keeping Note readable!
    await library.saveVideoSrt(VIDEO_A, parseSrt(makeSrt(['New one.', 'Alpha two.', 'New three.'])));
    await library.saveEpisode(VIDEO_A, { id: epA1, title: 'Tập A1', startCueId: 'cue-1', endCueId: 'cue-2' });
    await open(async (page) => {
      const { document: doc } = page;
      const byId = id => doc.getElementById(id);
      await waitFor(doc, () => !byId('watch-bar').hidden);
      emitPlayer(page, { event: 'onReady' });
      const seeksBefore = commands.filter(c => c.func === 'seekTo').length;
      byId('notes-open').click();
      await waitFor(doc, () => byId('notes-list').children.length === 2);
      const alphaTwoItem = [...byId('notes-list').children].find(li => li.textContent.includes('Alpha two.'));
      [...alphaTwoItem.querySelectorAll('button')].find(b => b.textContent === 'Open clip').click();
      await waitFor(doc, () => /changed version/i.test(byId('notes-status').textContent));
      equal(commands.filter(c => c.func === 'seekTo').length, seeksBefore);
    }, { width: 1100, videoId: VIDEO_A });
  }));

test('Đợt 2b.4 luyện đặt câu, clipboard thành công/từ chối/trễ, không chồng Kể lại & bố cục 360px', () =>
  withStudy(async ({ library, open, setClipboard }) => {
    await library.upsertVideo(VIDEO_A);
    await library.saveVideoSrt(VIDEO_A, parseSrt(makeSrt(['Break a leg!', 'Another line.'])));
    const seeded = await library.saveEpisode(VIDEO_A, { title: 'Tập 1', startCueId: 'cue-1', endCueId: 'cue-2' });
    const epId = seeded.activeEpisodeId;
    await library.saveNote(VIDEO_A, { episodeId: epId, srtVersion: 1, cueId: 'cue-1', phrase: 'break a leg' });
    await library.saveNote(VIDEO_A, { episodeId: epId, srtVersion: 1, cueId: 'cue-2' });
    await library.saveStudyProgress(VIDEO_A, { mode: 'understand' });

    await open(async (page) => {
      const { document: doc } = page;
      const byId = id => doc.getElementById(id);
      await waitFor(doc, () => !byId('watch-bar').hidden);

      // Panel lives inside .video-card, is mutually exclusive with Retell, and has no overflow at 360px.
      expect(Boolean(byId('notes-panel').closest('.video-card')), 'Notes panel must be inside .video-card');
      byId('retell-open').click();
      equal(byId('retell-panel').hidden, false);
      byId('notes-open').click();
      await waitFor(doc, () => !byId('notes-panel').hidden);
      equal(byId('retell-panel').hidden, true);
      expect(doc.documentElement.scrollWidth <= doc.documentElement.clientWidth + 1,
        `Overflow at 360px: ${doc.documentElement.scrollWidth} > ${doc.documentElement.clientWidth}`);

      // Enter practice view for "Break a leg!": shows focusPhrase, hides meaning until Xem nghĩa.
      const targetLi = [...byId('notes-list').children].find(li => li.textContent.includes('Break a leg!'));
      [...targetLi.querySelectorAll('button')].find(b => b.textContent === 'Practice sentence').click();
      equal([byId('notes-practice-target').textContent, byId('notes-practice-meaning').hidden, byId('notes-practice-copy').disabled],
        ['break a leg', true, true]);
      byId('notes-practice-reveal').click();
      equal(byId('notes-practice-meaning').hidden, false);

      // Enter tricky sentence -> copy succeeds with ONLY this note.
      const copied = [];
      setClipboard(async (t) => { copied.push(t); });
      const tricky = 'Good luck, "break a leg"!\nTiếng Việt <b>ok</b>';
      byId('notes-practice-input').value = tricky;
      byId('notes-practice-input').dispatchEvent(new page.Event('input', { bubbles: true }));
      equal(byId('notes-practice-copy').disabled, false);
      byId('notes-practice-copy').click();
      await waitFor(doc, () => byId('notes-practice-status').textContent.includes('Copied'));
      expect(copied[0].includes('Break a leg!') && !copied[0].includes('Another line.'),
        'Prompt must include only the practiced Note');
      expect(copied[0].includes(JSON.stringify(tricky)), 'Prompt must escape sentence verbatim');

      // Clipboard rejection -> shows manual fallback without fake success.
      setClipboard(async () => { throw new Error('denied'); });
      byId('notes-practice-copy').click();
      await waitFor(doc, () => !byId('notes-practice-fallback-box').hidden);
      expect(!byId('notes-practice-status').textContent.includes('Copied'), byId('notes-practice-status').textContent);
      expect(byId('notes-practice-fallback-text').value.includes('Break a leg!'), 'Fallback must hold exact prompt');

      // Late clipboard promise discarded after editing sentence.
      let resolveLate;
      setClipboard(() => new Promise((r) => { resolveLate = r; }));
      byId('notes-practice-copy').click();
      byId('notes-practice-input').value = 'Edited sentence.';
      byId('notes-practice-input').dispatchEvent(new page.Event('input', { bubbles: true }));
      resolveLate();
      await nextTask(20);
      equal([byId('notes-practice-status').hidden, byId('notes-practice-fallback-box').hidden], [true, true]);
    }, { width: 360, height: 768 });
  }));

test('Đợt 2b.4 vá: revision chống ghi đè/xóa nhầm hai tab, khóa Note chờ xác nhận tua Mở đoạn, hủy mở khi rời đi, chặn quảng cáo & giữ focus khi bấm chuột', () =>
  withStudy(async ({ library, dbName, open, emitPlayer, commands }) => {
    const secondTab = createLibrary({ indexedDB, dbName });
    await library.upsertVideo(VIDEO_A);
    await library.saveVideoSrt(VIDEO_A, parseSrt(makeSrt(['First cue.', 'Second cue.', 'Third cue.'])));
    const ep = (await library.saveEpisode(VIDEO_A, { title: 'Notes', startCueId: 'cue-1', endCueId: 'cue-3' })).activeEpisodeId;
    await library.saveStudyProgress(VIDEO_A, { mode: 'understand' });
    const ref = { episodeId: ep, srtVersion: 1, cueId: 'cue-2' };
    const { note } = await library.saveNote(VIDEO_A, ref);
    const listNotes = async () => Object.values((await library.getVideo(VIDEO_A)).notes ?? {});

    await open(async (page) => {
      const { document: doc } = page;
      const byId = id => doc.getElementById(id);
      await waitFor(doc, () => !byId('watch-bar').hidden && byId('player-embed').firstElementChild);
      emitPlayer(page, { event: 'onReady' });
      const time = (currentTime, extra = {}) => emitPlayer(page, {
        event: 'infoDelivery', info: { currentTime, duration: 50, playerState: 1, videoData: { video_id: VIDEO_A }, ...extra },
      });
      time(2.3);

      const openBook = async () => {
        byId('notes-open').click();
        await waitFor(doc, () => !byId('notes-panel').hidden && byId('notes-list').children.length > 0);
      };
      const clickNoteAction = (label) => [...byId('notes-list').querySelectorAll('button')].find(b => b.textContent === label).click();

      // 1. Stale phrase edit cannot silently overwrite tab B's newer edit, and keeps user's typed draft.
      await openBook();
      const input = byId('notes-list').querySelector('input');
      input.value = 'old in tab A';
      input.dispatchEvent(new page.Event('input', { bubbles: true }));
      await secondTab.updateNotePhrase(VIDEO_A, { noteKey: note.noteKey, phrase: 'new in tab B' });
      clickNoteAction('Save phrase');
      await waitFor(doc, () => /thay đổi ở tab khác/i.test(byId('notes-status').textContent));
      equal((await listNotes())[0].phrase, 'new in tab B');
      equal(byId('notes-list').querySelector('input').value, 'old in tab A');

      // 2. Stale delete confirmation cannot delete a re-created Note with a new revision.
      clickNoteAction('Delete');
      await secondTab.deleteNote(VIDEO_A, { noteKey: note.noteKey });
      await secondTab.saveNote(VIDEO_A, { ...ref, phrase: 'recreated in tab B' });
      clickNoteAction('Confirm delete');
      await waitFor(doc, () => /tạo lại ở tab khác/i.test(byId('notes-status').textContent));
      expect((await listNotes()).some(n => n.phrase === 'recreated in tab B'), 'Recreated note must survive stale delete');

      // 3. Mở đoạn arms seek confirmation -> quick save & practice-here locked until destination confirms!
      clickNoteAction('Open clip');
      await waitFor(doc, () => commands.some(c => c.func === 'seekTo' && c.args?.[0] === 4) && byId('notes-panel').hidden);
      equal([byId('note-quick-save').disabled, byId('practice-here').disabled], [true, true]);
      byId('note-quick-save').click();
      await nextTask(60);
      expect(!(await listNotes()).some(n => n.cueId === 'cue-1'), 'Must not save old cue-1 before seek confirms');
      time(4.1);
      equal(byId('note-quick-save').disabled, false);

      // 4. Leaving for Dictation cancels in-flight Mở đoạn navigation.
      const seeksBefore = commands.filter(c => c.func === 'seekTo' && c.args?.[0] === 4).length;
      await openBook();
      clickNoteAction('Open clip');
      byId('mode-dictation').click();
      await nextTask(100);
      equal([byId('mode-dictation').getAttribute('aria-pressed'), commands.filter(c => c.func === 'seekTo' && c.args?.[0] === 4).length],
        ['true', seeksBefore]);

      // 5. Ad disables sidebar Note in Dictation; mouse mousedown on sidebar Note preserves draft focus!
      time(2.5, { isAdPlaying: true });
      byId('sidebar-note-save').click();
      await nextTask(60);
      equal([byId('sidebar-note-save').disabled, (await listNotes()).length], [true, 1]);

      time(2.5, { isAdPlaying: false, playerState: 2 });
      if (byId('learning-sidebar').hidden) byId('learning-drawer-toggle').click();
      const draft = byId('learning-draft');
      draft.value = 'My draft';
      draft.focus();
      draft.setSelectionRange(3, 5);
      const menuDown = new page.MouseEvent('mousedown', { bubbles: true, cancelable: true });
      byId('sidebar-more-toggle').dispatchEvent(menuDown);
      byId('sidebar-more-toggle').click();
      equal([menuDown.defaultPrevented, byId('sidebar-more-menu').hidden], [true, false]);
      const down = new page.MouseEvent('mousedown', { bubbles: true, cancelable: true });
      byId('sidebar-note-save').dispatchEvent(down);
      equal([down.defaultPrevented, doc.activeElement === draft, draft.selectionStart, draft.selectionEnd], [true, true, 3, 5]);
    });

    // 6. Closing a waiting Sổ ghi chú before player ready cancels the delayed ready seek!
    await library.saveStudyProgress(VIDEO_A, { mode: 'understand' });
    const seeksBeforeClose = commands.filter(c => c.func === 'seekTo' && c.args?.[0] === 4).length;
    await open(async (page) => {
      const { document: doc } = page;
      const byId = id => doc.getElementById(id);
      await waitFor(doc, () => !byId('watch-bar').hidden && byId('player-embed').firstElementChild);
      byId('notes-open').click();
      await waitFor(doc, () => !byId('notes-panel').hidden && byId('notes-list').children.length > 0);
      [...byId('notes-list').querySelectorAll('button')].find(b => b.textContent === 'Open clip').click();
      await waitFor(doc, () => byId('notes-status').textContent.includes('Waiting for player'));
      byId('notes-close').click();
      emitPlayer(page, { event: 'onReady' });
      await nextTask(80);
      equal(commands.filter(c => c.func === 'seekTo' && c.args?.[0] === 4).length, seeksBeforeClose);
    });
  }));

test('Đợt 2b.4 vá 2: giữ revision gốc khi mở lại/tải lại sổ, hủy mở đoạn khi sang Kể lại và kết thúc thông báo khi tới đích', () =>
  withStudy(async ({ library, dbName, open, emitPlayer, commands }) => {
    const secondTab = createLibrary({ indexedDB, dbName });
    await library.upsertVideo(VIDEO_A);
    await library.saveVideoSrt(VIDEO_A, parseSrt(makeSrt(['First cue.', 'Second cue.', 'Third cue.'])));
    const ep = (await library.saveEpisode(VIDEO_A, { title: 'Notes', startCueId: 'cue-1', endCueId: 'cue-3' })).activeEpisodeId;
    await library.saveStudyProgress(VIDEO_A, { mode: 'understand' });
    const ref = { episodeId: ep, srtVersion: 1, cueId: 'cue-2' };
    const { note } = await library.saveNote(VIDEO_A, ref);
    const listNotes = async () => Object.values((await library.getVideo(VIDEO_A)).notes ?? {});

    await open(async (page) => {
      const { document: doc } = page;
      const byId = id => doc.getElementById(id);
      await waitFor(doc, () => !byId('watch-bar').hidden && byId('player-embed').firstElementChild);
      emitPlayer(page, { event: 'onReady' });
      const time = (currentTime, extra = {}) => emitPlayer(page, {
        event: 'infoDelivery', info: { currentTime, duration: 50, playerState: 1, videoData: { video_id: VIDEO_A }, ...extra },
      });
      time(2.3);

      const openBook = async () => {
        byId('notes-open').click();
        await waitFor(doc, () => !byId('notes-panel').hidden && byId('notes-list').children.length > 0);
      };
      const clickNoteAction = (label) => [...byId('notes-list').querySelectorAll('button')].find(b => b.textContent === label)?.click();

      // 1. Old phrase draft keeps its original baseRevision across closing & reopening Sổ ghi chú -> conflict, no silent overwrite!
      await openBook();
      const input = byId('notes-list').querySelector('input');
      input.value = 'draft A';
      input.dispatchEvent(new page.Event('input', { bubbles: true }));
      byId('notes-close').click();
      await secondTab.updateNotePhrase(VIDEO_A, { noteKey: note.noteKey, phrase: 'fresh B' });
      await openBook();
      equal(byId('notes-list').querySelector('input').value, 'draft A');
      clickNoteAction('Save phrase');
      await waitFor(doc, () => /thay đổi ở tab khác/i.test(byId('notes-status').textContent));
      equal((await listNotes()).find(n => n.cueId === 'cue-2').phrase, 'fresh B');
      // Explicit choice: "Dùng bản mới" loads fresh B without overwriting.
      clickNoteAction('Use latest');
      equal(byId('notes-list').querySelector('input').value, 'fresh B');

      // 2. Stale delete confirmation is cancelled when a quick Note refreshes the list after B deleted & recreated cue-2.
      clickNoteAction('Delete');
      await secondTab.deleteNote(VIDEO_A, { noteKey: note.noteKey });
      await secondTab.saveNote(VIDEO_A, { ...ref, phrase: 'recreated in B' });
      byId('note-quick-save').click();
      await waitFor(doc, () => byId('note-quick-status').textContent === 'Added to Notebook');
      const staleYes = [...byId('notes-list').querySelectorAll('button')].find(b => b.textContent === 'Confirm delete');
      equal(Boolean(staleYes), false);
      expect((await listNotes()).some(n => n.phrase === 'recreated in B'), 'Recreated note in B must remain intact');

      // 3. Pending "Đang mở đoạn…" ends once arrival at 4.1s is confirmed and does not erase later Note notices.
      const cue2Item = [...byId('notes-list').children].find(li => li.textContent.includes('Second cue.'));
      [...cue2Item.querySelectorAll('button')].find(b => b.textContent === 'Open clip').click();
      await waitFor(doc, () => commands.some(c => c.func === 'seekTo' && c.args?.[0] === 4) && byId('notes-panel').hidden);
      expect(byId('note-quick-status').textContent.includes('Opening clip'), byId('note-quick-status').textContent);
      time(4.1);
      time(4.3);
      equal(byId('note-quick-save').disabled, false);
      expect(!byId('note-quick-status').textContent.includes('Opening clip'), byId('note-quick-status').textContent);
    });

    // 4. Switching to Kể lại cancels a waiting ready-seek from Mở đoạn!
    const seeksBeforeRetell = commands.filter(c => c.func === 'seekTo' && c.args?.[0] === 4).length;
    await open(async (page) => {
      const { document: doc } = page;
      const byId = id => doc.getElementById(id);
      await waitFor(doc, () => !byId('watch-bar').hidden && byId('player-embed').firstElementChild);
      byId('notes-open').click();
      await waitFor(doc, () => !byId('notes-panel').hidden && byId('notes-list').children.length > 0);
      const cue2Item = [...byId('notes-list').children].find(li => li.textContent.includes('Second cue.'));
      [...cue2Item.querySelectorAll('button')].find(b => b.textContent === 'Open clip').click();
      await waitFor(doc, () => byId('notes-status').textContent.includes('Waiting for player'));
      byId('retell-open').click();
      equal([byId('retell-panel').hidden, byId('notes-panel').hidden], [false, true]);
      emitPlayer(page, { event: 'onReady' });
      await nextTask(100);
      equal(commands.filter(c => c.func === 'seekTo' && c.args?.[0] === 4).length, seeksBeforeRetell);
    });
  }));

test('V3b: phản hồi ghi chú đến ngược thứ tự hoặc sau đổi video không hiện nhầm', async () => {
  const frame = document.createElement('iframe');
  document.body.append(frame);
  try {
    const doc = frame.contentDocument, el = id => doc.getElementById(id);
    doc.body.append(doc.importNode(document.getElementById('study-workspace'), true));
    const pending = [];
    const learning = createLearningView({ document: doc, player: { ready: true, hideCaptions() {} },
      saveProgress: async () => {}, selectEpisode: async () => {},
      noteStore: { saveNote: () => new Promise((resolve, reject) => pending.push({ resolve, reject })) } });
    const { cues } = parseSrt(makeSrt(['First.', 'Second.']));
    const ep = { id: 'ep-1', title: 'Test', startCueId: 'cue-1', endCueId: 'cue-2', srtVersion: 1 };
    const context = videoId => learning.setContext({ videoId, srt: { version: 1, cues }, episodes: [ep],
      studyProgress: { mode: 'understand', episodes: {} } }, ep, cues);
    const save = currentTime => {
      learning.observe({ type: 'telemetry', currentTime, playerState: 2, videoId: VIDEO_A, isAd: false }, true);
      el('note-quick-save').click();
    };
    context(VIDEO_A); save(2.2); save(4.2);
    pending[1].resolve({ status: 'exists' }); await Promise.resolve();
    pending[0].reject(new Error('late')); await Promise.resolve();
    equal(el('note-quick-status').textContent, 'Already in Notebook');
    save(2.3); context(VIDEO_B); context(VIDEO_A);
    pending[2].resolve({ status: 'created' }); await Promise.resolve();
    equal([el('note-quick-status').hidden, el('restore-position').hidden], [true,true]);
  } finally { frame.remove(); }
});

test('V7a phần 1: lưu Note đủ đoạn ghép không ghi đè câu đầu, Kết thúc lượt (0 nộp / giữa bài / câu cuối / bảo toàn nháp) và phát lại dừng đúng cuối đoạn', () =>
  withStudy(async ({ library, open, emitPlayer, commands }) => {
    const srt = parseSrt(
      '1\n00:00:02,000 --> 00:00:04,000\nI was supposed to\n\n'
      + '2\n00:00:04,000 --> 00:00:06,500\npick him up.\n\n'
      + '3\n00:00:09,000 --> 00:00:12,000\nShe waited outside.\n',
    );
    await library.upsertVideo(VIDEO_A, { title: 'V7 Part 1' });
    await library.saveVideoSrt(VIDEO_A, srt);
    const savedEp = await library.saveEpisode(VIDEO_A, { title: 'Tập V7', startCueId: 'cue-1', endCueId: 'cue-3' });
    const episodeId = savedEp.activeEpisodeId;

    // Pre-existing single-cue Note on cue-1 must NOT be overwritten when saving grouped Note (cue-1 + cue-2).
    const singleNoteRes = await library.saveNote(VIDEO_A, { episodeId, srtVersion: 1, cueId: 'cue-1', phrase: 'supposed' });
    equal(singleNoteRes.status, 'created');
    const groupNoteRes = await library.saveNote(VIDEO_A, {
      episodeId, srtVersion: 1, cueId: 'grp:v1:cue-1:cue-2', cueIds: ['cue-1', 'cue-2'],
    });
    equal([groupNoteRes.status, groupNoteRes.note.en, groupNoteRes.note.startMs, groupNoteRes.note.endMs, groupNoteRes.note.cueIds],
      ['created', 'I was supposed to pick him up.', 2000, 6500, ['cue-1', 'cue-2']]);
    const videoAfterGroup = await library.getVideo(VIDEO_A);
    equal(Object.keys(videoAfterGroup.notes).length, 2);
    equal(validateNoteSourceMatch(groupNoteRes.note, videoAfterGroup).ok, true);
    // Altering cue-2 text invalidates grouped Note source match.
    const alteredVideo = {
      ...videoAfterGroup,
      srt: {
        ...videoAfterGroup.srt,
        cues: videoAfterGroup.srt.cues.map(c => c.id === 'cue-2' ? { ...c, text: 'call him back.' } : c),
      },
    };
    equal(validateNoteSourceMatch(groupNoteRes.note, alteredVideo).ok, false);

    // Delete the pre-seeded group note so we test live UI saving + session finish.
    await library.deleteNote(VIDEO_A, { noteKey: groupNoteRes.note.noteKey });
    await library.saveStudyProgress(VIDEO_A, { mode: 'dictation' });

    await open(async (page) => {
      const { document: doc } = page;
      const byId = id => doc.getElementById(id);
      await waitFor(doc, () => !byId('learning-modes').hidden && byId('player-embed').firstElementChild);
      emitPlayer(page, { event: 'onReady' });
      emitPlayer(page, { event: 'infoDelivery', info: { currentTime: 2.0, duration: 20, playerState: 2, videoData: { video_id: VIDEO_A } } });
      if (byId('learning-sidebar').hidden) byId('learning-drawer-toggle').click();

      // 1. 0 submitted segments + draft -> ⋯ → Kết thúc lượt keeps cue, draft, clock and shows guidance.
      const input = byId('learning-draft');
      input.value = 'I was supposed';
      input.dispatchEvent(new page.Event('input', { bubbles: true }));
      byId('sidebar-more-toggle').click();
      byId('sidebar-finish-session').click();
      equal([byId('session-summary').hidden, byId('session-finish-status').hidden, input.value],
        [true, false, 'I was supposed']);
      expect(byId('session-finish-status').textContent.includes('Enter'), byId('session-finish-status').textContent);

      // 2. Submit grouped item 1 correctly + save Note via sidebar -> move to item 2, type draft (no Enter), click Kết thúc.
      input.value = 'I was supposed to pick him up.';
      input.dispatchEvent(new page.Event('input', { bubbles: true }));
      input.dispatchEvent(new page.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
      byId('sidebar-more-toggle').click();
      byId('sidebar-note-save').click();

      byId('learning-next').click();
      equal([byId('learning-position').textContent, byId('learning-next-label').textContent], ['2 / 2', 'Finish']);
      input.value = 'She waited';
      input.dispatchEvent(new page.Event('input', { bubbles: true }));

      // Temporarily switch to Review then back to Dictation -> dictation session submitted list stays intact!
      byId('mode-review').click();
      byId('mode-dictation').click();
      equal(input.value, 'She waited');

      // Click Kết thúc -> awaits Note save, opens Session Summary showing grouped Note (full sentence) without skipping item 2!
      byId('learning-next').click();
      await waitFor(doc, () => !byId('session-summary').hidden && byId('session-notes-list').querySelector('.notes-item-en'));
      equal(byId('session-summary-meta').textContent, 'Checked 1 clip');
      const items = [...byId('session-notes-list').querySelectorAll('.notes-item-en')].map(el => el.textContent);
      equal(items, ['I was supposed to pick him up.']);

      // Replay Note via playback.begin -> stops cleanly at endMs (6.5s).
      const beforePlay = commands.length;
      byId('session-notes-list').querySelector('.notes-item-actions button').click();
      await waitFor(doc, () => commands.slice(beforePlay).some(c => c.func === 'seekTo'));
      const pausesBefore = commands.filter(c => c.func === 'pauseVideo').length;
      emitPlayer(page, { event: 'infoDelivery', info: { currentTime: 6.5, duration: 20, playerState: 1, videoData: { video_id: VIDEO_A } } });
      equal(commands.filter(c => c.func === 'pauseVideo').length, pausesBefore + 1);

      // Click Làm tiếp -> opens a NEW turn, returns to item 2/2 and preserves draft "She waited"!
      byId('dictation-continue').click();
      equal([byId('session-summary').hidden, byId('learning-position').textContent, input.value],
        [true, '2 / 2', 'She waited']);

      // New turn has 0 submitted -> clicking Kết thúc again shows Enter guidance (old turn does NOT leak!).
      byId('learning-next').click();
      equal([byId('session-summary').hidden, byId('session-finish-status').hidden], [true, false]);
    }, { width: 1366, height: 768 });

    // Confirm single-cue Note on cue-1 survived alongside grouped Note!
    const finalVideo = await library.getVideo(VIDEO_A);
    equal(Object.keys(finalVideo.notes).length, 2);
  }));

test('V7a phần 2: chọn từ/cụm, chốt biên khi tick, tách/khôi phục từ giữa, từ lặp và vùng bấm 44px ở 360px', () =>
  withStudy(async ({ library, open, emitPlayer }) => {
    // 1. Pure state machine tests for "I was supposed to pick him up."
    let st = createNoteSelectionState('I was supposed to pick him up.');
    st = toggleWordInState(st, 2); // supposed
    st = toggleWordInState(st, 3); // to -> "supposed to"
    equal(st.items.map(i => [i.text, i.startIndex, i.endIndex]), [['supposed to', 2, 3]]);
    const firstId = st.items[0].id;
    st = toggleGoalInState(st, firstId, 'pronunciation');
    st = toggleGoalInState(st, firstId, 'usage');
    equal([st.items[0].pronunciation, st.items[0].usage, st.items[0].locked], [true, true, true]);

    // Adjacent word "pick" (index 4) starts a SEPARATE item because "supposed to" is locked!
    st = toggleWordInState(st, 4); // pick
    st = toggleWordInState(st, 5); // him
    st = toggleWordInState(st, 6); // up -> "pick him up"
    equal(st.items.map(i => i.text), ['supposed to', 'pick him up']);
    const secondId = st.items[1].id;
    st = toggleGoalInState(st, secondId, 'usage');
    equal([st.items[0].pronunciation, st.items[0].usage, st.items[1].pronunciation, st.items[1].usage],
      [true, true, false, true]);

    // Remove last word "to" (3) -> shrinks to "supposed", preserves both ticks!
    st = toggleWordInState(st, 3);
    equal([st.items[0].text, st.items[0].pronunciation, st.items[0].usage], ['supposed', true, true]);

    // Remove middle word "him" (5) -> splits "pick him up" into unticked "pick" and "up".
    st = toggleWordInState(st, 5);
    equal(st.items.map(i => [i.text, i.pronunciation, i.usage]), [
      ['supposed', true, true],
      ['pick', false, false],
      ['up', false, false],
    ]);

    // Re-click "him" (5) immediately before any other action -> restores "pick him up" + usage tick!
    st = toggleWordInState(st, 5);
    equal(st.items.map(i => [i.text, i.pronunciation, i.usage, i.locked]), [
      ['supposed', true, true, true],
      ['pick him up', false, true, true],
    ]);

    // Untick BOTH goals on "supposed" -> boundary stays LOCKED; clicking "to" (3) starts a NEW item!
    st = toggleGoalInState(st, firstId, 'pronunciation');
    st = toggleGoalInState(st, firstId, 'usage');
    equal([st.items[0].pronunciation, st.items[0].usage, st.items[0].locked], [false, false, true]);
    st = toggleWordInState(st, 3); // "to" next to locked "supposed" -> separate item!
    equal(st.items.map(i => i.text), ['supposed', 'to', 'pick him up']);
    // Removing single-word item "to" deletes only that item.
    st = toggleWordInState(st, 3);
    equal(st.items.map(i => i.text), ['supposed', 'pick him up']);

    // Duplicate words preserve exact positions.
    let dup = createNoteSelectionState('I want to go to school.');
    dup = toggleWordInState(dup, 4); // second "to"
    equal(dup.items.map(i => [i.text, i.startIndex, i.endIndex]), [['to', 4, 4]]);

    // 2. Live UI at 360x768: word click, goal boxes >= 44x44, persistence & zero review star mutation.
    const srt = parseSrt(
      '1\n00:00:02,000 --> 00:00:04,000\nI was supposed to\n\n'
      + '2\n00:00:04,000 --> 00:00:06,500\npick him up.\n',
    );
    await library.upsertVideo(VIDEO_A, { title: 'V7 UI 360' });
    await library.saveVideoSrt(VIDEO_A, srt);
    const ep = await library.saveEpisode(VIDEO_A, { title: 'Tập 1', startCueId: 'cue-1', endCueId: 'cue-2' });
    const epId = ep.activeEpisodeId;
    await library.saveNote(VIDEO_A, {
      episodeId: epId, srtVersion: 1, cueId: 'grp:v1:cue-1:cue-2', cueIds: ['cue-1', 'cue-2'],
    });
    await library.saveStudyProgress(VIDEO_A, { mode: 'understand' });

    await open(async (page) => {
      const { document: doc } = page;
      const byId = id => doc.getElementById(id);
      await waitFor(doc, () => !byId('watch-bar').hidden && byId('player-embed').firstElementChild);
      emitPlayer(page, { event: 'onReady' });
      emitPlayer(page, { event: 'infoDelivery', info: { currentTime: 2.5, duration: 15, playerState: 2, videoData: { video_id: VIDEO_A } } });

      byId('watch-more-toggle').click();
      byId('notes-open').click();
      await waitFor(doc, () => !byId('notes-panel').hidden && byId('notes-list').querySelector('.v7-word-btn'));

      // Select "supposed to" -> tick both boxes -> verify >= 44x44 and no star toggle inside selector.
      byId('notes-list').querySelector('.v7-word-btn[data-word-index="2"]').click();
      byId('notes-list').querySelector('.v7-word-btn[data-word-index="3"]').click();
      const boxes = [...byId('notes-list').querySelectorAll('.v7-goal-box')];
      equal(boxes.length, 2);
      for (const box of boxes) {
        const r = box.getBoundingClientRect();
        expect(r.width >= 44 && r.height >= 44, `Goal box too small at 360px: ${r.width}x${r.height}`);
      }
      boxes[0].click(); // Luyện phát âm
      byId('notes-list').querySelector('.v7-goal-box[data-goal="usage"]').click(); // Luyện sử dụng
      expect(!byId('notes-list').querySelector('.v7-selector [id*="star"]'), 'No star switch inside word selector');
      expect(doc.documentElement.scrollWidth <= doc.documentElement.clientWidth + 1, 'No horizontal overflow at 360px');

      await new Promise(resolve => setTimeout(resolve, 120));
    }, { width: 360, height: 768 });

    // Confirm selections persisted in IndexedDB and review stars untouched!
    const after = await library.getVideo(VIDEO_A);
    const savedNote = Object.values(after.notes)[0];
    equal(savedNote.selections.map(s => [s.text, s.pronunciation, s.usage, s.locked]), [
      ['supposed to', true, true, true],
    ]);
    equal(after.studyProgress?.episodes?.[epId]?.review, undefined);
  }));

test('V7b phần 3: prompt tổng hợp tại máy, trần 24.000 ký tự, kiểm kho bất đồng bộ khi tab khác sửa/đổi lượt (0 clipboard write)', async () => {
  const srt = parseSrt(
    '1\n00:00:00,500 --> 00:00:02,000\nWhere were you?\n\n'
    + '2\n00:00:02,000 --> 00:00:04,000\nI was supposed to\n\n'
    + '3\n00:00:04,000 --> 00:00:06,500\npick him up.\n\n'
    + '4\n00:00:07,000 --> 00:00:09,000\nHe waited an hour.\n',
  );
  const ep = { id: 'ep-1', title: 'Tập 1', startCueId: 'cue-1', endCueId: 'cue-4', startMs: 500, endMs: 9000, srtVersion: 1 };
  const liveNote = {
    id: `${VIDEO_A}/ep-1/1/grp:v1:cue-2:cue-3`,
    noteKey: 'ep-1/1/grp:v1:cue-2:cue-3',
    revision: 'rev-1',
    videoId: VIDEO_A,
    episodeId: 'ep-1',
    episodeTitle: 'Tập 1',
    srtVersion: 1,
    cueId: 'grp:v1:cue-2:cue-3',
    cueIds: ['cue-2', 'cue-3'],
    startMs: 2000,
    endMs: 6500,
    en: 'I was supposed to pick him up.',
    selections: [
      { id: 'sel-1', startIndex: 2, endIndex: 3, text: 'supposed to', pronunciation: true, usage: true, locked: true },
      { id: 'sel-2', startIndex: 4, endIndex: 6, text: 'pick him up', pronunciation: false, usage: true, locked: true },
      { id: 'sel-3', startIndex: 0, endIndex: 0, text: 'I', pronunciation: false, usage: false, locked: false },
    ],
    createdAt: 1,
    updatedAt: 1,
  };
  const liveVideo = { videoId: VIDEO_A, title: 'Demo', srt: { ...srt, version: 1 }, episodes: [ep], notes: { [liveNote.noteKey]: liveNote } };

  // 1. Only ticked selections enter the prompt; verified contextBefore/contextAfter included; unticked excluded.
  const entries = collectV7NoteEntries([liveNote], new Map([[VIDEO_A, liveVideo]]));
  equal(entries.length, 1);
  equal(entries[0].items.map(i => [i.text, i.goals]), [
    ['supposed to', ['pronunciation', 'usage']],
    ['pick him up', ['usage']],
  ]);
  equal([entries[0].contextBefore, entries[0].contextAfter], [['Where were you?'], ['He waited an hour.']]);

  const built = buildV7NotePrompt({ entries });
  equal(built.ok, true);
  expect(built.prompt.includes('supposed to') && built.prompt.includes('pick him up'), 'Prompt must contain ticked phrases');
  expect(!built.prompt.includes('"text": "I"'), 'Unticked item must not appear in prompt');

  // Mismatched source blocks surrounding context merge while keeping saved Note readable.
  const staleVideo = { ...liveVideo, srt: { ...srt, version: 2 } };
  const staleEntries = collectV7NoteEntries([liveNote], new Map([[VIDEO_A, staleVideo]]));
  equal([staleEntries[0].sourceMatched, staleEntries[0].contextBefore, staleEntries[0].contextAfter], [false, [], []]);

  // Over 24,000 chars blocks cleanly without truncating.
  const hugeNote = { ...liveNote, en: 'word '.repeat(5200).trim() };
  const hugeEntries = collectV7NoteEntries([hugeNote], new Map());
  const hugeBuilt = buildV7NotePrompt({ entries: hugeEntries });
  equal([hugeBuilt.ok, hugeBuilt.reason, hugeBuilt.prompt], [false, 'too-long', null]);
  expect(hugeBuilt.charCount > V7_PROMPT_LIMIT, 'Expected charCount > 24000');

  // 2. Async pre-copy verification: slow getVideo + cross-tab revision change & turn switch -> 0 clipboard writes & no manual box!
  const frame = document.createElement('iframe');
  document.body.append(frame);
  try {
    const win = frame.contentWindow;
    const doc = win.document;
    const host = doc.createElement('div');
    doc.body.append(host);
    const clipboardWrites = [];
    Object.defineProperty(win.navigator, 'clipboard', {
      configurable: true,
      value: { writeText: async (text) => { clipboardWrites.push(text); } },
    });

    let deferredGet = null;
    const slowStore = {
      getVideo: () => new Promise((resolve) => { deferredGet = resolve; }),
    };
    let activeKey = 'turn-1';
    const panel = createV7NotePromptPanel({
      document: doc,
      noteStore: slowStore,
      getState: () => ({ host, key: activeKey, notes: [liveNote], videosById: new Map([[VIDEO_A, liveVideo]]) }),
    });
    panel.sync();

    // Case A: Tab B modifies revision while Tab A's getVideo is pending -> 0 clipboard writes, manual hidden, reload shown!
    doc.getElementById('v7-note-prompt-copy').click();
    deferredGet({ ...liveVideo, notes: { [liveNote.noteKey]: { ...liveNote, revision: 'rev-2' } } });
    await new Promise(r => setTimeout(r, 20));
    equal([
      clipboardWrites.length,
      doc.getElementById('v7-note-prompt-manual').hidden,
      doc.getElementById('v7-note-prompt-reload').hidden,
    ], [0, true, false]);

    // Case B: Tab A switches turn while getVideo is pending -> 0 clipboard writes, manual hidden!
    panel.sync();
    doc.getElementById('v7-note-prompt-copy').click();
    activeKey = 'turn-2';
    deferredGet(liveVideo);
    await new Promise(r => setTimeout(r, 20));
    equal([clipboardWrites.length, doc.getElementById('v7-note-prompt-manual').hidden], [0, true]);

    // Case C: Valid snapshot -> writes exact prompt to clipboard!
    panel.sync();
    doc.getElementById('v7-note-prompt-copy').click();
    deferredGet(liveVideo);
    await new Promise(r => setTimeout(r, 20));
    equal(clipboardWrites.length, 1);
    equal(clipboardWrites[0], built.prompt);
  } finally {
    frame.remove();
  }
});

test('V7b phần 4: phân tích ngữ cảnh API tùy chọn (xem trước, xác nhận, loại thiếu/trùng/thừa/sai mục đích, chống đổi lựa chọn & hai tab)', async () => {
  const srt = parseSrt(
    '1\n00:00:00,500 --> 00:00:02,000\nWhere were you?\n\n'
    + '2\n00:00:02,000 --> 00:00:04,000\nI was supposed to\n\n'
    + '3\n00:00:04,000 --> 00:00:06,500\npick him up.\n',
  );
  const ep = { id: 'ep-1', title: 'Tập 1', startCueId: 'cue-1', endCueId: 'cue-3', startMs: 500, endMs: 6500, srtVersion: 1 };
  const liveNote = {
    id: `${VIDEO_A}/ep-1/1/grp:v1:cue-2:cue-3`,
    noteKey: 'ep-1/1/grp:v1:cue-2:cue-3',
    revision: 'rev-1',
    videoId: VIDEO_A,
    episodeId: 'ep-1',
    episodeTitle: 'Tập 1',
    srtVersion: 1,
    cueId: 'grp:v1:cue-2:cue-3',
    cueIds: ['cue-2', 'cue-3'],
    startMs: 2000,
    endMs: 6500,
    en: 'I was supposed to pick him up.',
    selections: [
      { id: 'sel-1', startIndex: 2, endIndex: 3, text: 'supposed to', pronunciation: true, usage: true, locked: true },
      { id: 'sel-2', startIndex: 4, endIndex: 6, text: 'pick him up', pronunciation: false, usage: true, locked: true },
    ],
    createdAt: 1,
    updatedAt: 1,
  };
  let currentVideo = { videoId: VIDEO_A, title: 'Demo', srt: { ...srt, version: 1 }, episodes: [ep], notes: { [liveNote.noteKey]: liveNote } };
  const entries = collectV7NoteEntries([liveNote], new Map([[VIDEO_A, currentVideo]]));

  // 1. Payload excludes keys/scores/translations/full notebook and keeps only ticked items + verified context.
  const payload = buildV7NoteApiPayload(entries);
  equal(payload.notes.length, 1);
  equal(payload.notes[0].contextBefore, ['Where were you?']);
  equal(payload.notes[0].items.map(i => [i.id, i.text, i.goals]), [
    ['n1-1', 'supposed to', ['pronunciation', 'usage']],
    ['n1-2', 'pick him up', ['usage']],
  ]);

  // 2. Validator accepts exact match + valid suggestedWiderPhrase, and rejects missing/duplicate/extra/wrong-goal/fabricated.
  const validRaw = {
    items: [
      {
        id: 'n1-1',
        goals: ['pronunciation', 'usage'],
        partOfSpeech: 'cấu trúc động từ',
        commonality: 'rất thông dụng trong hội thoại',
        contextNote: 'diễn tả việc lẽ ra phải làm theo hẹn',
        practiceFocus: 'nghe lại mốc gốc để đối chiếu nối âm supposed to và đặt câu về việc bị lỡ hẹn',
        suggestedWiderPhrase: 'was supposed to',
      },
      {
        id: 'n1-2',
        goals: ['usage'],
        partOfSpeech: 'cụm động từ',
        commonality: 'rất thông dụng hằng ngày',
        contextNote: 'đón ai đó bằng xe',
        practiceFocus: 'đặt câu dùng cấu trúc pick + đại từ + up',
      },
    ],
  };
  const okCheck = validateV7NoteAnalysis(validRaw, entries);
  equal(okCheck.ok, true);
  equal(okCheck.data.get('n1-1').suggestedWiderPhrase, 'was supposed to');

  // Missing item
  equal(validateV7NoteAnalysis({ items: [validRaw.items[0]] }, entries).ok, false);
  // Duplicate item
  equal(validateV7NoteAnalysis({ items: [validRaw.items[0], validRaw.items[0]] }, entries).ok, false);
  // Extra item
  equal(validateV7NoteAnalysis({ items: [...validRaw.items, { ...validRaw.items[1], id: 'n1-3' }] }, entries).ok, false);
  // Wrong goal
  equal(validateV7NoteAnalysis({
    items: [validRaw.items[0], { ...validRaw.items[1], goals: ['pronunciation', 'usage'] }],
  }, entries).ok, false);
  // Fabricated wider phrase not in sourceSentence -> dropped while keeping rest of valid analysis
  const fabricatedCheck = validateV7NoteAnalysis({
    items: [{ ...validRaw.items[0], suggestedWiderPhrase: 'totally made up phrase' }, validRaw.items[1]],
  }, entries);
  equal(fabricatedCheck.ok, true);
  equal(fabricatedCheck.data.get('n1-1').suggestedWiderPhrase ?? null, null);
  equal(fabricatedCheck.data.get('n1-1').partOfSpeech, validRaw.items[0].partOfSpeech);

  // 3. Live controller flow: preview/cancel 0 requests, stale selection aborts, cross-tab edit blocks send & copy, valid flow copies!
  const frame = document.createElement('iframe');
  document.body.append(frame);
  try {
    const win = frame.contentWindow;
    const doc = win.document;
    const host = doc.createElement('div');
    doc.body.append(host);
    const clipboardWrites = [];
    Object.defineProperty(win.navigator, 'clipboard', {
      configurable: true,
      value: { writeText: async (text) => { clipboardWrites.push(text); } },
    });

    const listeners = new Set();
    let epoch = 1;
    let ready = true;
    const sentCalls = [];
    let pendingSend = null;
    const mockGemini = {
      getStatus: () => ({ ready, sessionEpoch: epoch }),
      subscribe: (fn) => { listeners.add(fn); return () => listeners.delete(fn); },
      sendStructured: (req) => new Promise((resolve) => {
        sentCalls.push(req);
        pendingSend = { req, resolve };
      }),
    };
    const mockStore = { getVideo: async () => currentVideo };
    let activeNotes = [liveNote];
    const promptPanel = createV7NotePromptPanel({
      document: doc,
      noteStore: mockStore,
      getState: () => ({ host, key: 'session-1', notes: activeNotes, videosById: new Map([[VIDEO_A, currentVideo]]) }),
    });
    const analysisPanel = createV7NoteAnalysis({
      document: doc,
      gemini: mockGemini,
      noteStore: mockStore,
      promptPanel,
    });
    promptPanel.sync();
    analysisPanel.sync();

    // Preview & Cancel -> 0 requests!
    doc.getElementById('v7-analysis-preview').click();
    equal([doc.getElementById('v7-analysis-confirmation').hidden, sentCalls.length], [false, 0]);
    expect(doc.getElementById('v7-analysis-data').value.includes('supposed to'), 'Preview must show exact payload');
    doc.getElementById('v7-analysis-cancel').click();
    equal([doc.getElementById('v7-analysis-confirmation').hidden, sentCalls.length], [true, 0]);

    // Cross-tab edit BEFORE Send -> aborts with 0 network requests!
    doc.getElementById('v7-analysis-preview').click();
    currentVideo = { ...currentVideo, notes: { [liveNote.noteKey]: { ...liveNote, revision: 'rev-2' } } };
    doc.getElementById('v7-analysis-send').click();
    await new Promise(r => setTimeout(r, 20));
    equal([sentCalls.length, doc.getElementById('v7-analysis-reload').hidden], [0, false]);

    // Restore rev-1, send -> double-click sends only 1 request -> changing selection mid-flight aborts controller!
    currentVideo = { ...currentVideo, notes: { [liveNote.noteKey]: liveNote } };
    doc.getElementById('v7-analysis-preview').click();
    doc.getElementById('v7-analysis-send').click();
    doc.getElementById('v7-analysis-send').click();
    await new Promise(r => setTimeout(r, 10));
    equal(sentCalls.length, 1);
    const firstSignal = sentCalls[0].signal;
    equal(firstSignal.aborted, false);
    activeNotes = [{ ...liveNote, selections: [liveNote.selections[0]] }];
    promptPanel.sync();
    analysisPanel.sync();
    equal(firstSignal.aborted, true);
    pendingSend.resolve({ ok: true, data: okCheck.data });
    await new Promise(r => setTimeout(r, 20));
    equal(doc.getElementById('v7-analysis-result').hidden, true);

    // Valid send -> produces analyzed prompt preserving original text & goals + widerPhrase suggestion, copies after async verify!
    activeNotes = [liveNote];
    promptPanel.sync();
    analysisPanel.sync();
    doc.getElementById('v7-analysis-preview').click();
    doc.getElementById('v7-analysis-send').click();
    await new Promise(r => setTimeout(r, 10));
    equal(sentCalls.length, 2);
    const validated = sentCalls[1].validate(validRaw);
    equal(validated.ok, true);
    pendingSend.resolve({ ok: true, data: validated.data });
    await new Promise(r => setTimeout(r, 20));
    equal(doc.getElementById('v7-analysis-result').hidden, false);

    // Cross-tab edit right before copying analyzed prompt -> 0 clipboard writes!
    currentVideo = { ...currentVideo, notes: { [liveNote.noteKey]: { ...liveNote, revision: 'rev-3' } } };
    doc.getElementById('v7-analysis-copy').click();
    await new Promise(r => setTimeout(r, 20));
    equal([clipboardWrites.length, doc.getElementById('v7-analysis-manual').hidden], [0, true]);

    // Valid copy -> writes exact analyzed prompt!
    currentVideo = { ...currentVideo, notes: { [liveNote.noteKey]: liveNote } };
    doc.getElementById('v7-analysis-copy').click();
    await new Promise(r => setTimeout(r, 20));
    equal(clipboardWrites.length, 1);
    expect(clipboardWrites[0].includes('"suggestedWiderPhrase": "was supposed to"'), 'Must keep wider phrase separately');
    expect(clipboardWrites[0].includes('"text": "supposed to"'), 'Must preserve learner original phrase');

    // When API is turned off, analysis panel hides while local prompt stays available!
    ready = false;
    epoch++;
    for (const fn of listeners) fn();
    equal([doc.getElementById('v7-analysis-panel').hidden, doc.getElementById('v7-note-prompt-panel').hidden], [true, false]);
  } finally {
    frame.remove();
  }
});

test('Đợt 2b.4 V7.0.1: sửa 5 lỗi đồng bộ hai tab, trùng ID, lưu cùng tab, focus bàn phím và gợi ý mở rộng', async () => {
  // 1. Unique IDs after removing ranges, reloading and middle-splitting.
  let state = createNoteSelectionState('one two three four five six seven');
  for (const idx of [0, 2, 4, 0, 2]) state = toggleWordInState(state, idx);
  state = createNoteSelectionState(state.text, serializeNoteSelections(state));
  state = toggleWordInState(state, 6);
  state = toggleGoalInState(state, state.items[1].id, 'usage');
  equal(state.items.map((i) => [i.text, i.usage]), [['five', false], ['seven', true]]);
  equal(new Set(state.items.map((i) => i.id)).size, state.items.length);

  // Middle split must also allocate unique IDs with zero collisions.
  let splitState = createNoteSelectionState('a b c d e');
  for (const idx of [0, 1, 2, 3, 4]) splitState = toggleWordInState(splitState, idx);
  splitState = toggleWordInState(splitState, 2);
  equal(new Set(splitState.items.map((i) => i.id)).size, 2);

  // 2. suggestedWiderPhrase must strictly enclose the exact selected span and add >= 1 word.
  const baseLong = { itemId: 'n1-1', goals: ['usage'], text: 'struggling to pay for', startIndex: 3, endIndex: 6 };
  const gumballLine = 'Are your parents struggling to pay for your Techno toys?';
  const shorter = validateV7NoteAnalysis({
    items: [{
      id: 'n1-1', goals: ['usage'], partOfSpeech: 'cụm động từ', commonality: 'thông dụng',
      contextNote: 'khó trả tiền', practiceFocus: 'đặt câu', suggestedWiderPhrase: 'struggling to pay',
    }],
  }, [{ note: { en: gumballLine }, items: [baseLong] }]);
  equal(shorter.ok, true);
  equal(shorter.data.get('n1-1').suggestedWiderPhrase ?? null, null);
  equal(shorter.data.get('n1-1').partOfSpeech, 'cụm động từ');

  // Repeated word: wider phrase at a different occurrence must be dropped; enclosing wider phrase kept.
  const repeatedSentence = 'Run fast, then run away quickly.';
  const firstRun = { itemId: 'n1-1', goals: ['pronunciation'], text: 'Run', startIndex: 0, endIndex: 0 };
  const wrongOcc = validateV7NoteAnalysis({
    items: [{
      id: 'n1-1', goals: ['pronunciation'], partOfSpeech: 'động từ', commonality: 'thông dụng',
      contextNote: 'chạy nhanh', practiceFocus: 'nghe lại', suggestedWiderPhrase: 'run away quickly',
    }],
  }, [{ note: { en: repeatedSentence }, items: [firstRun] }]);
  equal(wrongOcc.ok, true);
  equal(wrongOcc.data.get('n1-1').suggestedWiderPhrase ?? null, null);

  const rightOcc = validateV7NoteAnalysis({
    items: [{
      id: 'n1-1', goals: ['pronunciation'], partOfSpeech: 'động từ', commonality: 'thông dụng',
      contextNote: 'chạy nhanh', practiceFocus: 'nghe lại', suggestedWiderPhrase: 'Run fast',
    }],
  }, [{ note: { en: repeatedSentence }, items: [firstRun] }]);
  equal(rightOcc.ok, true);
  equal(rightOcc.data.get('n1-1').suggestedWiderPhrase, 'Run fast');

  // 3. Storage rejects duplicate selection IDs instead of silently dropping them,
  //    plus live UI checks: same-tab both orders, cross-tab reopen & conflict block, keyboard focus.
  await withStudy(async ({ library, open, emitPlayer, setClipboard }) => {
    const srt = parseSrt('1\n00:00:01,000 --> 00:00:04,000\nI was supposed to pick him up.\n');
    await library.upsertVideo(VIDEO_A, { title: 'V701 Video' });
    await library.saveVideoSrt(VIDEO_A, srt);
    const ep = await library.saveEpisode(VIDEO_A, { title: 'Ep 1', startCueId: 'cue-1', endCueId: 'cue-1' });
    const saved = await library.saveNote(VIDEO_A, {
      episodeId: ep.activeEpisodeId, srtVersion: 1, cueId: 'cue-1',
    });
    const noteKey = saved.note.noteKey;
    await library.saveStudyProgress(VIDEO_A, { mode: 'understand' });

    let dupFailed = false;
    try {
      await library.updateNoteSelections(VIDEO_A, {
        noteKey,
        expectedRevision: saved.note.revision,
        selections: [
          { id: 'sel-1', startIndex: 0, endIndex: 0, text: 'I', pronunciation: true, usage: false, locked: true },
          { id: 'sel-1', startIndex: 2, endIndex: 2, text: 'supposed', pronunciation: false, usage: true, locked: true },
        ],
      });
    } catch {
      dupFailed = true;
    }
    equal(dupFailed, true);

    await open(async (page) => {
      const { document: doc } = page;
      const byId = id => doc.getElementById(id);
      await waitFor(doc, () => !byId('watch-bar').hidden && byId('player-embed').firstElementChild);
      emitPlayer(page, { event: 'onReady' });
      emitPlayer(page, { event: 'infoDelivery', info: { currentTime: 1.5, duration: 20, playerState: 2, videoData: { video_id: VIDEO_A } } });
      byId('watch-more-toggle').click();
      byId('notes-open').click();
      await waitFor(doc, () => !byId('notes-panel').hidden && Boolean(byId('notes-list').querySelector('.v7-word-btn')));

      const panel = byId('notes-list');
      // 3a. Keyboard focus stays on word button after click/activation.
      const word2 = panel.querySelector('.v7-word-btn[data-word-index="2"]');
      word2.focus();
      word2.click();
      equal(doc.activeElement?.dataset?.wordIndex, '2');

      // 3b. Same tab Order A (selection first, then phrase draft -> save phrase).
      const phraseInput = panel.querySelector('.notes-phrase-row input');
      phraseInput.value = 'reverse order';
      phraseInput.dispatchEvent(new Event('input', { bubbles: true }));
      panel.querySelector('.v7-goal-box[data-goal="usage"]').click();
      let live = null;
      for (let i = 0; i < 60; i++) {
        await new Promise((r) => setTimeout(r, 15));
        live = (await library.getVideo(VIDEO_A)).notes[noteKey];
        if (live.selections?.[0]?.usage) break;
      }
      equal(live.selections?.[0]?.usage, true);
      panel.querySelector('.notes-phrase-row button').click();
      await waitFor(doc, () => byId('notes-status').textContent.includes('Saved target phrase'));
      live = (await library.getVideo(VIDEO_A)).notes[noteKey];
      equal([live.phrase, live.selections?.[0]?.usage], ['reverse order', true]);

      // 3c. Same tab Order B (save phrase first, then edit selection).
      const phraseInput2 = panel.querySelector('.notes-phrase-row input');
      phraseInput2.value = 'forward order';
      phraseInput2.dispatchEvent(new Event('input', { bubbles: true }));
      panel.querySelector('.notes-phrase-row button').click();
      await waitFor(doc, () => byId('notes-status').textContent.includes('Saved target phrase'));
      panel.querySelector('.v7-goal-box[data-goal="pronunciation"]').click();
      for (let i = 0; i < 60; i++) {
        await new Promise((r) => setTimeout(r, 15));
        live = (await library.getVideo(VIDEO_A)).notes[noteKey];
        if (live.selections?.[0]?.pronunciation) break;
      }
      equal([live.phrase, live.selections?.[0]?.pronunciation, live.selections?.[0]?.usage], ['forward order', true, true]);

      // 3d. Close -> Tab B edits to "pick" -> reopen shows "pick" AND copies "pick".
      let copied = '';
      setClipboard(async (text) => { copied = text; });
      byId('notes-close').click();
      await library.updateNoteSelections(VIDEO_A, {
        noteKey,
        expectedRevision: live.revision,
        selections: [{ id: 'sel-99', startIndex: 4, endIndex: 4, text: 'pick', pronunciation: false, usage: true, locked: true }],
      });
      byId('watch-more-toggle').click();
      byId('notes-open').click();
      await waitFor(doc, () => !byId('notes-panel').hidden && Boolean(byId('v7-note-prompt-copy')));
      const shown = [...panel.querySelectorAll('.v7-word-btn[data-selected="true"]')].map((el) => el.textContent).join(' ');
      byId('v7-note-prompt-copy').click();
      for (let i = 0; !copied && i < 40; i++) await new Promise((r) => setTimeout(r, 15));
      equal({ shown, copied: copied.match(/"text"\s*:\s*"([^"]+)"/)?.[1] }, { shown: 'pick', copied: 'pick' });

      // 3e. Conflicting draft blocks copy until reloaded (0 clipboard writes).
      const latestAfter = (await library.getVideo(VIDEO_A)).notes[noteKey];
      await library.updateNoteSelections(VIDEO_A, {
        noteKey,
        expectedRevision: latestAfter.revision,
        selections: [{ id: 'sel-100', startIndex: 5, endIndex: 5, text: 'him', pronunciation: true, usage: false, locked: true }],
      });
      copied = '';
      panel.querySelector('.v7-word-btn[data-word-index="2"]').click();
      await waitFor(doc, () => byId('notes-status').textContent.includes('tab khác'));
      equal(byId('v7-note-prompt-copy').disabled, true);
      equal(byId('v7-note-prompt-reload').hidden, false);
      equal(copied, '');
    }, { width: 360, height: 768 });
  });
});

test('Đợt 2b.4 V7.1: bút tô đầu danh sách không dấu ✓, kéo chuột, chạm 2 điểm, Cả đoạn, ×, thu gọn ⋯ và thanh bám đáy', async () => {
  // 1. Pure range, whole-segment & remove state transitions.
  let st = createNoteSelectionState('Are your parents struggling to pay for your Techno toys?');
  const r1 = applyRangeInState(st, 3, 7, { pronunciation: true, usage: false });
  equal([r1.status, r1.changed, r1.state.items.length], ['created', true, 1]);
  equal([r1.state.items[0].text, r1.state.items[0].pronunciation, r1.state.items[0].usage], ['struggling to pay for your', true, false]);
  st = r1.state;

  // Re-painting exact same range with same goal never unticks; with other goal merges into both.
  const rSame = applyRangeInState(st, 3, 7, { pronunciation: true, usage: false });
  equal([rSame.status, rSame.changed], ['unchanged', false]);
  const rMerge = applyRangeInState(st, 3, 7, { pronunciation: false, usage: true });
  equal([rMerge.status, rMerge.changed, rMerge.state.items[0].pronunciation, rMerge.state.items[0].usage], ['merged', true, true, true]);
  st = rMerge.state;

  // Crossing an existing phrase preserves boundaries untouched & reports overlap.
  const rOverlap = applyRangeInState(st, 1, 4, { pronunciation: true, usage: false });
  equal([rOverlap.status, rOverlap.changed, rOverlap.state.items.length], ['overlap', false, 1]);
  expect(rOverlap.message.includes('overlaps an existing phrase'), rOverlap.message);

  // Cả đoạn refuses when sub-phrases exist; after × removes sub-phrase, Cả đoạn selects whole segment in 1 step!
  const rWholeBlocked = selectWholeNoteInState(st, { pronunciation: true, usage: true });
  equal([rWholeBlocked.status, rWholeBlocked.changed], ['overlap', false]);
  st = removeSelectionInState(st, st.items[0].id);
  equal(st.items.length, 0);
  const rWhole = selectWholeNoteInState(st, { pronunciation: true, usage: true });
  equal([rWhole.status, rWhole.changed, rWhole.state.items.length], ['created', true, 1]);
  equal([rWhole.state.items[0].startIndex, rWhole.state.items[0].endIndex], [0, 9]);
  equal([rWhole.state.items[0].pronunciation, rWhole.state.items[0].usage], [true, true]);

  // 2. Live UI across 360x768: shared top brush bar, no ✓, mouse drag (1 write), touch 2-tap & cancel,
  //    Cả đoạn, ×, collapsed ⋯ disclosure, sticky footer, and Session Summary other-notes link!
  await withStudy(async ({ library, open, emitPlayer, setClipboard }) => {
    const srt = parseSrt(
      '1\n00:00:02,000 --> 00:00:05,000\nAre your parents struggling to pay for your toys?\n\n'
      + '2\n00:00:05,000 --> 00:00:08,000\nMake them apply for the gold card today.\n',
    );
    await library.upsertVideo(VIDEO_A, { title: 'V71 Gumball Test' });
    await library.saveVideoSrt(VIDEO_A, srt);
    const ep = await library.saveEpisode(VIDEO_A, { title: 'Tập 1', startCueId: 'cue-1', endCueId: 'cue-2' });
    const epId = ep.activeEpisodeId;
    await library.saveNote(VIDEO_A, { episodeId: epId, srtVersion: 1, cueId: 'cue-1' });
    await library.saveNote(VIDEO_A, { episodeId: epId, srtVersion: 1, cueId: 'cue-2' });
    await library.saveStudyProgress(VIDEO_A, { mode: 'understand' });

    await open(async (page) => {
      const { document: doc } = page;
      const byId = id => doc.getElementById(id);
      await waitFor(doc, () => !byId('watch-bar').hidden && byId('player-embed').firstElementChild);
      emitPlayer(page, { event: 'onReady' });
      emitPlayer(page, { event: 'infoDelivery', info: { currentTime: 2.5, duration: 20, playerState: 2, videoData: { video_id: VIDEO_A } } });

      byId('watch-more-toggle').click();
      byId('notes-open').click();
      await waitFor(doc, () => !byId('notes-panel').hidden && byId('notes-list').querySelectorAll('.notes-item').length === 2);

      // Shared brush bar at top: 2 independent buttons, zero ✓, both can be toggled on simultaneously.
      const brushHost = byId('v7-notes-brush-host');
      equal(brushHost.hidden, false);
      const pronBrush = () => brushHost.querySelector('[data-brush-goal="pronunciation"]');
      const usageBrush = () => brushHost.querySelector('[data-brush-goal="usage"]');
      expect(!pronBrush().textContent.includes('✓') && !usageBrush().textContent.includes('✓'), 'Brush buttons must not render ✓');
      pronBrush().click();
      equal([pronBrush().getAttribute('aria-pressed'), usageBrush().getAttribute('aria-pressed')], ['true', 'false']);
      usageBrush().click();
      equal([pronBrush().getAttribute('aria-pressed'), usageBrush().getAttribute('aria-pressed')], ['true', 'true']);

      // Verify secondary actions are tucked inside collapsed ⋯ disclosure by default.
      const cards = () => [...byId('notes-list').querySelectorAll('.notes-item')];
      const moreDisclosure = cards()[0].querySelector('.notes-more-disclosure');
      equal(Boolean(moreDisclosure) && moreDisclosure.open === false, true);

      // Turn off usage brush so only pronunciation is active, then mouse-drag across words 3..6 on cue-1 Note (1 single commit!).
      usageBrush().click();
      equal([pronBrush().getAttribute('aria-pressed'), usageBrush().getAttribute('aria-pressed')], ['true', 'false']);
      const cardFor = (substr) => cards().find((c) => c.querySelector('.notes-item-en')?.textContent.includes(substr));
      const noteCue1 = cardFor('struggling to pay');
      noteCue1.scrollIntoView({ block: 'center' });
      const w3 = noteCue1.querySelector('.v7-word-btn[data-word-index="3"]');
      const w6 = noteCue1.querySelector('.v7-word-btn[data-word-index="6"]');
      const r3 = w3.getBoundingClientRect();
      const r6 = w6.getBoundingClientRect();
      w3.dispatchEvent(new page.PointerEvent('pointerdown', { bubbles: true, button: 0, pointerId: 11, pointerType: 'mouse', clientX: r3.left + 4, clientY: r3.top + 4 }));
      page.dispatchEvent(new page.PointerEvent('pointermove', { bubbles: true, pointerId: 11, pointerType: 'mouse', clientX: r6.left + 4, clientY: r6.top + 4 }));
      equal(w6.dataset.dragPreview, 'pronunciation');
      page.dispatchEvent(new page.PointerEvent('pointerup', { bubbles: true, pointerId: 11, pointerType: 'mouse', clientX: r6.left + 4, clientY: r6.top + 4 }));

      await waitFor(doc, () => cardFor('struggling to pay').querySelectorAll('.v7-phrase-row').length === 1);
      const phraseRow = cardFor('struggling to pay').querySelector('.v7-phrase-row');
      equal(phraseRow.querySelector('.v7-phrase-label').textContent, 'struggling to pay for');
      expect(!phraseRow.textContent.includes('✓'), 'Goal boxes must not render ✓');
      equal(phraseRow.dataset.goals, 'pronunciation');

      // Touch 2-tap on cue-2 Note: tap word 0 -> arm anchor -> Escape cancels without writing!
      const n2w0 = () => cardFor('Make them apply').querySelector('.v7-word-btn[data-word-index="0"]');
      const n2w2 = () => cardFor('Make them apply').querySelector('.v7-word-btn[data-word-index="2"]');
      n2w0().dispatchEvent(new page.PointerEvent('pointerdown', { bubbles: true, pointerId: 21, pointerType: 'touch', clientX: 10, clientY: 10 }));
      n2w0().dispatchEvent(new page.PointerEvent('pointerup', { bubbles: true, pointerId: 21, pointerType: 'touch', clientX: 10, clientY: 10 }));
      equal(n2w0().dataset.anchor, 'true');
      byId('notes-panel').dispatchEvent(new page.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      equal(n2w0().dataset.anchor, undefined);
      equal(cardFor('Make them apply').querySelectorAll('.v7-phrase-row').length, 0);

      // Touch 2-tap on cue-2 Note: tap word 0 then word 2 -> commits "Make them apply" with pronunciation!
      n2w0().dispatchEvent(new page.PointerEvent('pointerdown', { bubbles: true, pointerId: 22, pointerType: 'touch', clientX: 10, clientY: 10 }));
      n2w0().dispatchEvent(new page.PointerEvent('pointerup', { bubbles: true, pointerId: 22, pointerType: 'touch', clientX: 10, clientY: 10 }));
      n2w2().dispatchEvent(new page.PointerEvent('pointerdown', { bubbles: true, pointerId: 23, pointerType: 'touch', clientX: 20, clientY: 10 }));
      n2w2().dispatchEvent(new page.PointerEvent('pointerup', { bubbles: true, pointerId: 23, pointerType: 'touch', clientX: 20, clientY: 10 }));
      await waitFor(doc, () => cardFor('Make them apply').querySelectorAll('.v7-phrase-row').length === 1);
      equal(cardFor('Make them apply').querySelector('.v7-phrase-label').textContent, 'Make them apply');

      // × removes only that phrase; then Cả đoạn selects the whole cue-2 Note in 1 click!
      cardFor('Make them apply').querySelector('.v7-phrase-remove').click();
      equal(cardFor('Make them apply').querySelectorAll('.v7-phrase-row').length, 0);
      cardFor('Make them apply').querySelector('[data-note-action="select-whole"]').click();
      await waitFor(doc, () => cardFor('Make them apply').querySelectorAll('.v7-phrase-row').length === 1);
      equal(cardFor('Make them apply').querySelector('.v7-phrase-label').textContent, 'Make them apply for the gold card today');

      // Sticky bottom bar + zero horizontal overflow + >= 44px controls at 360x768.
      equal(page.getComputedStyle(byId('v7-notes-prompt-host')).position, 'sticky');
      expect(doc.documentElement.scrollWidth <= doc.documentElement.clientWidth + 1, 'No horizontal overflow at 360px');
      for (const btn of [pronBrush(), usageBrush(), cardFor('struggling to pay').querySelector('.v7-phrase-remove'), cardFor('struggling to pay').querySelector('[data-note-action="select-whole"]')]) {
        const rect = btn.getBoundingClientRect();
        expect(rect.width >= 44 && rect.height >= 44, `Control too small: ${btn.textContent} ${rect.width}x${rect.height}`);
      }

      // Close Sổ ghi chú -> switch to Dictation -> submit ONLY cue-2 -> Finish session ->
      // verify Session Summary shows cue-2 Note + separate other-notes link for cue-1 (NOT in session prompt)!
      byId('notes-close').click();
      byId('mode-dictation').click();
      await waitFor(doc, () => !byId('learning-drawer').hidden);
      // Move to cue-2 (skip cue-1) -> submit cue-2 -> finish!
      byId('learning-next').click();
      byId('dictation-confirm-yes').click();
      await waitFor(doc, () => byId('learning-position').textContent.includes('2 / 2'));
      byId('learning-draft').value = 'Make them apply for the gold card today.';
      byId('learning-draft').dispatchEvent(new page.KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      await waitFor(doc, () => !byId('dictation-feedback').hidden);
      byId('sidebar-more-toggle').click();
      byId('sidebar-finish-session').click();
      await waitFor(doc, () => !byId('session-summary').hidden && !byId('session-other-notes-row').hidden);
      equal(byId('session-notes-list').querySelectorAll('.notes-item').length, 1);
      expect(byId('session-other-notes-text').textContent.includes('1 more note'), byId('session-other-notes-text').textContent);

      // Copy prompt from Session Summary -> contains ONLY cue-2, NEVER cue-1!
      let copied = '';
      setClipboard(async (text) => { copied = text; });
      byId('v7-note-prompt-copy').click();
      for (let i = 0; !copied && i < 40; i++) await new Promise((r) => setTimeout(r, 15));
      expect(copied.includes('"totalSelectedItems": 1'), 'Session prompt must have exactly 1 selected item');
      expect(copied.includes('"text": "Make them apply for the gold card today"'), 'Must include checked session note item');
      expect(!copied.includes('"text": "struggling to pay for"'), 'Must NOT auto-include unsubmitted episode note item');

      // Clicking "Mở Sổ ghi chú" from other-notes row opens Sổ ghi chú in Xem hiểu cleanly.
      byId('session-other-notes-open').click();
      await waitFor(doc, () => !byId('notes-panel').hidden);
      equal(byId('notes-list').querySelectorAll('.notes-item').length, 2);
    }, { width: 360, height: 768 });
  });
});

test('Đợt 2b.4 V7.1 vá: chép/xem trước AI khi đang lưu chậm, cuộn nhiều lần hủy kéo, pointercancel cảm ứng và báo chồng lấn ở Tổng kết Nghe chép/Ôn tập', async () => {
  // 1. Copy during slow IndexedDB write + clipboard reject fallback + scroll twice cancels drag + touch pointercancel.
  await withStudy(async ({ library, open, emitPlayer, setClipboard }) => {
    const srt = parseSrt(
      '1\n00:00:02,000 --> 00:00:05,000\nAre your parents struggling to pay for your toys?\n\n'
      + '2\n00:00:05,000 --> 00:00:08,000\nMake them apply for the gold card today.\n',
    );
    await library.upsertVideo(VIDEO_A, { title: 'V71 Fix Video' });
    await library.saveVideoSrt(VIDEO_A, srt);
    const ep = await library.saveEpisode(VIDEO_A, { title: 'Tập 1', startCueId: 'cue-1', endCueId: 'cue-2' });
    const epId = ep.activeEpisodeId;
    await library.saveNote(VIDEO_A, { episodeId: epId, srtVersion: 1, cueId: 'cue-1' });
    await library.saveNote(VIDEO_A, { episodeId: epId, srtVersion: 1, cueId: 'cue-2' });
    await library.saveStudyProgress(VIDEO_A, { mode: 'understand' });

    await open(async (page) => {
      const { document: doc } = page;
      const byId = id => doc.getElementById(id);
      await waitFor(doc, () => !byId('watch-bar').hidden && byId('player-embed').firstElementChild);
      emitPlayer(page, { event: 'onReady' });
      emitPlayer(page, { event: 'infoDelivery', info: { currentTime: 2.5, duration: 20, playerState: 2, videoData: { video_id: VIDEO_A } } });

      byId('watch-more-toggle').click();
      byId('notes-open').click();
      await waitFor(doc, () => !byId('notes-panel').hidden && byId('notes-list').querySelectorAll('.notes-item').length === 2);

      // 1a. Activate usage brush -> scroll multiple times (both scrollTop & event) -> drag + scroll cancels with 0 writes!
      byId('v7-notes-brush-host').querySelector('[data-brush-goal="usage"]').click();
      const panel = byId('notes-panel');
      const word = (i) => byId('notes-list').querySelector(`.v7-word-btn[data-word-index="${i}"]`);
      const mousePtr = (type, i) => word(i).dispatchEvent(new page.PointerEvent(type, { pointerId: 31, pointerType: 'mouse', button: 0, bubbles: true }));
      panel.scrollTop = 40;
      panel.dispatchEvent(new page.Event('scroll'));
      await new Promise((r) => setTimeout(r, 40));
      mousePtr('pointerdown', 2);
      panel.scrollTop = 0;
      panel.dispatchEvent(new page.Event('scroll'));
      await new Promise((r) => setTimeout(r, 40));
      mousePtr('pointerup', 2);
      await new Promise((r) => setTimeout(r, 120));
      equal(Object.values((await library.getVideo(VIDEO_A)).notes).flatMap((n) => n.selections ?? []), []);

      // 1b. Touch pointercancel on 2nd touch clears first anchor; next tap starts clean new anchor.
      const touchPtr = (type, i, id) => word(i).dispatchEvent(new page.PointerEvent(type, { pointerId: id, pointerType: 'touch', button: 0, bubbles: true }));
      touchPtr('pointerdown', 1, 41);
      touchPtr('pointerup', 1, 41);
      equal(word(1).dataset.anchor, 'true');
      touchPtr('pointerdown', 3, 42);
      touchPtr('pointercancel', 3, 42);
      equal(word(1).dataset.anchor ?? null, null);
      touchPtr('pointerdown', 4, 43);
      touchPtr('pointerup', 4, 43);
      equal(word(4).dataset.anchor, 'true');
      byId('v7-notes-brush-host').querySelector('.v7-anchor-cancel').click();
      equal(word(4).dataset.anchor ?? null, null);

      // 1c. Copy during slow IndexedDB write (180ms lag): 1 click -> 1 clipboard write + exact status!
      let writes = [];
      setClipboard(async (text) => { writes.push(text); });
      const txProto = page.IDBTransaction.prototype;
      const origAdd = txProto.addEventListener;
      const origDesc = Object.getOwnPropertyDescriptor(txProto, 'oncomplete');
      let lagMs = 180;
      txProto.addEventListener = function (type, handler, ...args) {
        if (lagMs > 0 && type === 'complete' && this.mode === 'readwrite') {
          return origAdd.call(this, type, (...ev) => setTimeout(() => handler.apply(this, ev), lagMs), ...args);
        }
        return origAdd.call(this, type, handler, ...args);
      };
      Object.defineProperty(txProto, 'oncomplete', {
        ...origDesc,
        set(handler) {
          return origDesc.set.call(
            this,
            lagMs > 0 && this.mode === 'readwrite' && handler
              ? (...ev) => setTimeout(() => handler.apply(this, ev), lagMs)
              : handler,
          );
        },
      });
      try {
        byId('notes-list').querySelector('[data-note-action="select-whole"]').click();
        await new Promise((r) => setTimeout(r, 60));
        byId('v7-note-prompt-copy').click();
        await waitFor(doc, () => writes.length === 1 && byId('v7-note-prompt-status').textContent === 'Copied notes prompt.');
        equal(writes.length, 1);

        // Clipboard rejection during slow write -> reveals manual copy fallback after verifying DB!
        setClipboard(async () => { throw new Error('denied'); });
        byId('notes-list').querySelector('.v7-phrase-remove').click();
        await new Promise((r) => setTimeout(r, 260));
        byId('notes-list').querySelector('[data-note-action="select-whole"]').click();
        await new Promise((r) => setTimeout(r, 60));
        byId('v7-note-prompt-copy').click();
        await new Promise((r) => setTimeout(r, 450));
        expect(
          !byId('v7-note-prompt-manual').hidden && byId('v7-note-prompt-manual').value.includes('"totalSelectedItems": 1'),
          `Manual copy missing: hidden=${byId('v7-note-prompt-manual').hidden}, status=${byId('v7-note-prompt-status').textContent}, panelHidden=${byId('v7-note-prompt-panel').hidden}, disabled=${byId('v7-note-prompt-copy').disabled}`,
        );
      } finally {
        lagMs = 0;
        txProto.addEventListener = origAdd;
        Object.defineProperty(txProto, 'oncomplete', origDesc);
      }

      // 1d. Overlap warning in Tổng kết lượt (Nghe chép) persists and clears after valid action!
      byId('notes-close').click();
      byId('mode-dictation').click();
      await waitFor(doc, () => !byId('learning-drawer').hidden);
      byId('learning-next').click();
      byId('dictation-confirm-yes').click();
      await waitFor(doc, () => byId('learning-position').textContent.includes('2 / 2'));
      byId('learning-draft').value = 'Make them apply for the gold card today.';
      byId('learning-draft').dispatchEvent(new page.KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      await waitFor(doc, () => !byId('dictation-feedback').hidden);
      byId('cue-star-toggle').click();
      byId('sidebar-more-toggle').click();
      byId('sidebar-finish-session').click();
      await waitFor(doc, () => !byId('session-summary').hidden && byId('session-notes-list').querySelectorAll('.notes-item').length === 1);

      // Clear previous whole-note selection first, select 1 word, then click Cả đoạn -> warning must stay visible!
      const sList = byId('session-notes-list');
      sList.querySelector('.v7-phrase-remove')?.click();
      // Turn off brush so clicking word 2 selects single word "apply"
      byId('v7-session-brush-host').querySelector('[data-brush-goal="usage"]').click();
      sList.querySelector('.v7-word-btn[data-word-index="2"]').click();
      sList.querySelector('[data-note-action="select-whole"]').click();
      equal(byId('session-notes-status').hidden, false);
      expect(byId('session-notes-status').textContent.includes('custom phrases'), byId('session-notes-status').textContent);
      // Next valid action (remove phrase) clears the overlap warning!
      sList.querySelector('.v7-phrase-remove').click();
      equal(byId('session-notes-status').hidden, true);

      // 1e. Same overlap warning check in Tổng kết lượt (Ôn tập)!
      byId('mode-review').click();
      await waitFor(doc, () => !byId('review-listen-box').hidden || !byId('dictation-input-wrap').hidden);
      if (!byId('review-listen-box').hidden) byId('review-ready-input').click();
      byId('learning-draft').value = 'Make them apply for the gold card today.';
      byId('learning-draft').dispatchEvent(new page.KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      await waitFor(doc, () => !byId('dictation-feedback').hidden);
      byId('sidebar-more-toggle').click();
      byId('sidebar-finish-session').click();
      await waitFor(doc, () => !byId('session-summary').hidden && byId('session-summary-heading').textContent.includes('Review') && byId('session-notes-list').querySelectorAll('.notes-item').length === 1);
      byId('session-notes-list').querySelector('.v7-word-btn[data-word-index="2"]').click();
      byId('session-notes-list').querySelector('[data-note-action="select-whole"]').click();
      equal(byId('session-notes-status').hidden, false);
      expect(byId('session-notes-status').textContent.includes('custom phrases'), byId('session-notes-status').textContent);
      byId('session-notes-list').querySelector('.v7-phrase-remove').click();
      equal(byId('session-notes-status').hidden, true);
    }, { width: 360, height: 768 });
  });

  // 2. Google AI preview & send survive same-tab slow-save revision advance, never auto-sending before confirm.
  const frame = document.createElement('iframe');
  document.body.append(frame);
  try {
    const win = frame.contentWindow;
    const doc = win.document;
    const host = doc.createElement('div');
    doc.body.append(host);
    let rev = 'rev-1';
    let resolvePendingSave = null;
    const pendingPromise = new Promise((r) => { resolvePendingSave = r; });
    const makeNote = (r) => ({
      id: `${VIDEO_A}/ep-1/1/cue-1`,
      noteKey: 'ep-1/1/cue-1',
      revision: r,
      videoId: VIDEO_A,
      episodeId: 'ep-1',
      srtVersion: 1,
      cueId: 'cue-1',
      startMs: 1000,
      endMs: 4000,
      en: 'I was supposed to pick him up.',
      selections: [{ id: 'sel-1', startIndex: 2, endIndex: 3, text: 'supposed to', pronunciation: true, usage: false, locked: true }],
    });
    const noteStore = {
      getVideo: async () => ({ videoId: VIDEO_A, notes: { 'ep-1/1/cue-1': makeNote(rev) } }),
    };
    const sent = [];
    const gemini = {
      getStatus: () => ({ ready: true, sessionEpoch: 1 }),
      subscribe: () => () => {},
      sendStructured: async (req) => {
        sent.push(req);
        return {
          ok: true,
          data: new Map([['n1-1', { partOfSpeech: 'cấu trúc', commonality: 'thông dụng', contextNote: 'dự định', practiceFocus: 'nghe lại' }]]),
        };
      },
    };
    const promptPanel = createV7NotePromptPanel({
      document: doc,
      noteStore,
      waitForPending: async () => { await pendingPromise; },
      getState: () => ({ host, key: 'notes-panel:ep-1:1', notes: [makeNote(rev)] }),
    });
    const analysisPanel = createV7NoteAnalysis({ document: doc, gemini, noteStore, promptPanel });
    promptPanel.sync();
    analysisPanel.sync();

    // Open preview while save is still pending -> 0 API calls!
    doc.getElementById('v7-analysis-preview').click();
    equal(doc.getElementById('v7-analysis-confirmation').hidden, false);
    equal(sent.length, 0);

    // Same-tab save finishes and advances revision from rev-1 -> rev-2 while preview is open!
    rev = 'rev-2';
    promptPanel.sync();
    analysisPanel.sync();
    // Preview MUST stay open and STILL 0 API calls until user clicks confirm!
    equal(doc.getElementById('v7-analysis-confirmation').hidden, false);
    equal(sent.length, 0);

    // Now user explicitly clicks confirm -> awaits pending, verifies rev-2 in DB, sends 1 API call!
    resolvePendingSave();
    doc.getElementById('v7-analysis-send').click();
    await new Promise((r) => setTimeout(r, 40));
    equal(sent.length, 1);
    equal(doc.getElementById('v7-analysis-result').hidden, false);
  } finally {
    frame.remove();
  }
});

test('Đợt 2b.4 V7.1 mục 12: Tổng kết Nghe chép và Ôn tập dùng đúng sessionNotesItems sau khi Sổ đóng và tab khác đổi Note', async () => {
  await withStudy(async ({ library, open, emitPlayer, setClipboard }) => {
    const srt = parseSrt(
      '1\n00:00:02,000 --> 00:00:05,000\nAre your parents struggling to pay for your toys?\n\n'
      + '2\n00:00:05,000 --> 00:00:08,000\nMake them apply for the gold card today.\n',
    );
    await library.upsertVideo(VIDEO_A, { title: 'V71 Summary Sync Video' });
    await library.saveVideoSrt(VIDEO_A, srt);
    const ep = await library.saveEpisode(VIDEO_A, { title: 'Tập 1', startCueId: 'cue-1', endCueId: 'cue-2' });
    const epId = ep.activeEpisodeId;
    await library.saveNote(VIDEO_A, { episodeId: epId, srtVersion: 1, cueId: 'cue-1' });
    const savedCue2 = await library.saveNote(VIDEO_A, { episodeId: epId, srtVersion: 1, cueId: 'cue-2' });
    const noteKey = savedCue2.note.noteKey;
    await library.saveStudyProgress(VIDEO_A, { mode: 'understand' });

    await open(async (page) => {
      const { document: doc } = page;
      const byId = id => doc.getElementById(id);
      await waitFor(doc, () => !byId('watch-bar').hidden && byId('player-embed').firstElementChild);
      emitPlayer(page, { event: 'onReady' });
      emitPlayer(page, { event: 'infoDelivery', info: { currentTime: 2.5, duration: 20, playerState: 2, videoData: { video_id: VIDEO_A } } });

      // 1. Open and close Sổ ghi chú (populates stale notesItems with initial revision).
      byId('watch-more-toggle').click();
      byId('notes-open').click();
      await waitFor(doc, () => !byId('notes-panel').hidden && byId('notes-list').querySelectorAll('.notes-item').length === 2);
      byId('notes-close').click();

      // 2. Tab B edits cue-2 Note to "apply" (pronunciation: true) BEFORE A finishes Dictation.
      const beforeDict = (await library.getVideo(VIDEO_A)).notes[noteKey];
      await library.updateNoteSelections(VIDEO_A, {
        noteKey,
        expectedRevision: beforeDict.revision,
        selections: [{ id: 'sel-b1', startIndex: 2, endIndex: 2, text: 'apply', pronunciation: true, usage: false, locked: true }],
      });

      // 3. Dictation Summary: first click on usage succeeds, saves both goals & copies 1 exact prompt.
      byId('mode-dictation').click();
      await waitFor(doc, () => !byId('learning-drawer').hidden);
      byId('learning-next').click();
      byId('dictation-confirm-yes').click();
      await waitFor(doc, () => byId('learning-position').textContent.includes('2 / 2'));
      byId('learning-draft').value = 'Make them apply for the gold card today.';
      byId('learning-draft').dispatchEvent(new page.KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      await waitFor(doc, () => !byId('dictation-feedback').hidden);
      byId('cue-star-toggle').click();
      byId('sidebar-more-toggle').click();
      byId('sidebar-finish-session').click();
      await waitFor(doc, () => !byId('session-summary').hidden && byId('session-notes-list').querySelector('.v7-phrase-label')?.textContent === 'apply');

      const sList = byId('session-notes-list');
      sList.querySelector('[data-goal="usage"]').click();
      let live = null;
      for (let i = 0; i < 60; i++) {
        await new Promise((r) => setTimeout(r, 15));
        live = (await library.getVideo(VIDEO_A)).notes[noteKey];
        if (live.selections?.[0]?.usage === true) break;
      }
      equal(live.selections.map((s) => [s.text, s.pronunciation, s.usage]), [['apply', true, true]]);
      equal(byId('session-notes-status').hidden, true);

      let writes = [];
      setClipboard(async (text) => { writes.push(text); });
      byId('v7-note-prompt-copy').click();
      await waitFor(doc, () => writes.length === 1);
      expect(writes[0].includes('"text": "apply"') && writes[0].includes('"pronunciation"') && writes[0].includes('"usage"'), 'Dictation summary prompt mismatch');

      // 4. Real Tab B conflict AFTER Dictation Summary opened -> blocks overwrite & stale copy; Reload allows editing new version!
      await library.updateNoteSelections(VIDEO_A, {
        noteKey,
        expectedRevision: live.revision,
        selections: [{ ...live.selections[0], text: 'them', startIndex: 1, endIndex: 1, pronunciation: true, usage: false }],
      });
      sList.querySelector('[data-goal="usage"]').click();
      await waitFor(doc, () => !byId('v7-note-prompt-reload').hidden);
      byId('v7-note-prompt-copy').click();
      equal(writes.length, 1);
      equal((await library.getVideo(VIDEO_A)).notes[noteKey].selections[0].text, 'them');

      // Reload resolves conflict and lets user toggle usage on "them"!
      byId('v7-note-prompt-reload').click();
      await waitFor(doc, () => sList.querySelector('.v7-phrase-label')?.textContent === 'them' && byId('v7-note-prompt-reload').hidden);
      sList.querySelector('[data-goal="usage"]').click();
      for (let i = 0; i < 60; i++) {
        await new Promise((r) => setTimeout(r, 15));
        live = (await library.getVideo(VIDEO_A)).notes[noteKey];
        if (live.selections?.[0]?.usage === true) break;
      }
      await new Promise((r) => setTimeout(r, 40));
      equal(live.selections.map((s) => [s.text, s.pronunciation, s.usage]), [['them', true, true]]);

      // 5. Same check in Review (Ôn tập) Summary after Tab B edits again before Finish!
      await library.updateNoteSelections(VIDEO_A, {
        noteKey,
        expectedRevision: live.revision,
        selections: [{ id: 'sel-b2', startIndex: 5, endIndex: 6, text: 'gold card', pronunciation: true, usage: false, locked: true }],
      });
      byId('mode-review').click();
      await waitFor(doc, () => !byId('review-listen-box').hidden || !byId('dictation-input-wrap').hidden);
      if (!byId('review-listen-box').hidden) byId('review-ready-input').click();
      byId('learning-draft').value = 'Make them apply for the gold card today.';
      byId('learning-draft').dispatchEvent(new page.KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      await waitFor(doc, () => !byId('dictation-feedback').hidden);
      byId('sidebar-more-toggle').click();
      byId('sidebar-finish-session').click();
      await waitFor(doc, () => !byId('session-summary').hidden && byId('session-summary-heading').textContent.includes('Review') && sList.querySelectorAll('.notes-item').length === 1);
      equal(sList.querySelector('.v7-phrase-label')?.textContent, 'gold card');

      sList.querySelector('[data-goal="usage"]').click();
      for (let i = 0; i < 60; i++) {
        await new Promise((r) => setTimeout(r, 15));
        live = (await library.getVideo(VIDEO_A)).notes[noteKey];
        if (live.selections?.[0]?.usage === true) break;
      }
      equal(live.selections.map((s) => [s.text, s.pronunciation, s.usage]), [['gold card', true, true]]);
      byId('v7-note-prompt-copy').click();
      await waitFor(doc, () => writes.length === 2);
      expect(writes[1].includes('"text": "gold card"') && writes[1].includes('"usage"'), 'Review summary prompt mismatch');
    }, { width: 360, height: 768 });
  });
});
