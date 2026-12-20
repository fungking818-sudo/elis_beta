import { createLibrary } from '../src/storage/library.js';
import { buildExternalLookupUrls, createLearningView } from '../src/study/learning.js';
import { parseSrt } from '../src/subtitles/srt.js';
import { YOUTUBE_TRANSCRIPT_LABEL } from '../src/subtitles/youtube.js';
import { inspectTranslationImport, MAX_TRANSLATION_JSON_BYTES, parseTranslationJsonText } from '../src/translation/import.js';
import {
  buildTranslationPrompt, collectTranslationContext, DEFAULT_PROMPT_CHAR_LIMIT, findPendingTranslationPart, splitCuesIntoParts,
} from '../src/translation/prompt.js';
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
    const clipboard = { writes: [], blocked: false };
    const transcript = createTranscriptFixture(transcriptOptions);
    const commands = [];
    window.setupM0Study = (study) => {
      const openStudyDb = study.indexedDB.open.bind(study.indexedDB);
      Object.defineProperty(study, 'indexedDB', {
        value: { open: (name, version) => openStudyDb(name === 'elis-viewlog' ? `${dbName}-viewlog` : dbName, version) },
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
        if (tag === 'iframe') Object.defineProperty(element, 'contentWindow', {
          value: { postMessage(data) { commands.push(JSON.parse(data)); } },
        });
        return element;
      };
    };
    const open = (action, options = { width: 1100 }) =>
      withFixturePage(`/study-fixture.html?v=${VIDEO}&source=popup`, action, options);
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
      await callback({ library, dbName, open, clipboard, transcript, commands, emitPlayer });
    } finally {
      delete window.setupM0Study;
    }
  });
}

test('Study upgrade: compact drawer, task states and caption settings', () =>
  withStudy(async ({ library, open, emitPlayer, commands }) => {
    await loadTwoEpisodes(library);
    await open(async (page) => {
      const { document: doc } = page;
      const byId = id => doc.getElementById(id);
      const toggle = byId('learning-drawer-toggle');
      expect(toggle, 'Missing the learning drawer');
      await waitFor(doc, () => !byId('learning-modes').hidden && byId('player-embed').firstElementChild);
      emitPlayer(page, { event: 'onReady' });
      expect(!byId('toggle-fullscreen'), 'Elis fullscreen button should be removed');
      equal(byId('mode-understand').dataset.taskState, 'missing');
      equal([byId('mode-translate').hidden, byId('mode-shadowing').hidden], [true, true]);
      byId('mode-dictation').click();
      equal(byId('mode-dictation').dataset.taskState, 'active');
      const frame = byId('player-embed').firstElementChild;
      const width = byId('player').getBoundingClientRect().width;
      equal(toggle.getAttribute('aria-expanded'), 'false');
      toggle.click();
      expect(byId('player').contains(byId('learning-sidebar')), 'The drawer must overlay the player');
      equal([toggle.getAttribute('aria-expanded'), byId('player').getBoundingClientRect().width], ['true', width]);
      const input = byId('learning-draft');
      input.value = ENGLISH[2];
      input.dispatchEvent(new page.Event('input', { bubbles: true }));
      input.dispatchEvent(new page.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
      await waitFor(doc, () => byId('learning-save-status').textContent === 'Draft saved');
      toggle.click();
      toggle.click();
      equal([input.value, byId('learning-sidebar').hidden], [ENGLISH[2], false]);
      expect(byId('player-embed').firstElementChild === frame, 'Toggling reloaded the player');
      expect(!byId('learning-cue-picker'), 'Drawer must not show a timestamp list');
      const resize = byId('learning-drawer-resize');
      expect(resize, 'Missing resize handle');
      const before = resize.getAttribute('aria-valuenow');
      resize.dispatchEvent(new page.KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true, cancelable: true }));
      expect(Number(resize.getAttribute('aria-valuenow')) > Number(before), 'Resize should enlarge the drawer');
      for (const text of [ENGLISH[3], ENGLISH[4]]) {
        byId('learning-next').click();
        input.value = text;
        input.dispatchEvent(new page.Event('input', { bubbles: true }));
        input.dispatchEvent(new page.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
      }
      equal(byId('mode-dictation').dataset.taskState, 'done');
      byId('learning-previous').click();
      byId('learning-previous').click();
      const commandCount = name => commands.filter(command => command.func === name).length;
      const time = currentTime => emitPlayer(page, { event: 'infoDelivery', info: {
        currentTime, playerState: 1, videoData: { video_id: VIDEO },
      } });
      const beforePlay = commandCount('pauseVideo');
      time(6.2);
      equal(commandCount('pauseVideo'), beforePlay + 1);
      emitPlayer(page, { event: 'onStateChange', info: 2 });
      expect(commands.some(command => command.func === 'playVideo'), 'Native Play did not restart the selected cue');
      time(7.8);
      equal(commandCount('pauseVideo'), beforePlay + 2);
      emitPlayer(page, { event: 'onStateChange', info: 2 });
      byId('mode-understand').click();
      const beforeWatch = commandCount('pauseVideo');
      time(11.5);
      time(11.7);
      equal([commandCount('pauseVideo'), byId('mode-understand').dataset.taskState], [beforeWatch, 'done']);
      byId('mode-prepare').click();
      equal(byId('learning-drawer').hidden, true);
      equal(byId('log-heading').textContent, 'Technical');
    });
  }));

test('M01 Đợt 3A: Engsub default and bilingual toggle follow content time, gaps, seek and pause in the selected episode', () =>
  withStudy(async ({ library, open, emitPlayer }) => {
    const { episodeB } = await loadTwoEpisodes(library);
    const video = await library.createTranslationExport(VIDEO, { episodeId: episodeB });
    const { exportId } = video.translationExports.at(-1);
    await library.saveEpisodeTranslations(VIDEO, { episodeId: episodeB, rawText: JSON.stringify({
      exportId, episodeId: episodeB, part: 1, lines: [{ id: 'cue-3', vi: 'Câu đầu tập B.' }],
    }) });
    await open(async (page) => {
      const { document: doc } = page;
      const byId = id => doc.getElementById(id);
      expect(byId('learning-modes'), 'Missing study modes');
      await waitFor(doc, () => !byId('learning-modes').hidden && byId('player-embed').firstElementChild);
      const time = (currentTime, extra = {}) => emitPlayer(page, { event: 'infoDelivery', info: {
        videoData: { video_id: VIDEO }, currentTime, playerState: 1, ...extra,
      } });
      emitPlayer(page, { event: 'onReady' });
      byId('mode-understand').click();
      const overlay = byId('learning-caption');
      const bilingual = byId('toggle-bilingual');
      expect(overlay.closest('#player'), 'Caption must be inside the player');
      equal(bilingual.getAttribute('aria-pressed'), 'false');
      time(6.2);
      equal([overlay.hidden, overlay.textContent, byId('learning-caption-status').hidden], [false, ENGLISH[2], true]);
      bilingual.click();
      equal(bilingual.getAttribute('aria-pressed'), 'true');
      equal(overlay.querySelector('.caption-en')?.textContent, ENGLISH[2]);
      equal(overlay.querySelector('.caption-vi')?.textContent, 'Câu đầu tập B.');
      time(6.3, { playerState: 2 });
      equal(overlay.querySelector('.caption-vi')?.textContent, 'Câu đầu tập B.');
      time(7.8);
      equal([overlay.hidden, byId('learning-caption-status').hidden], [true, true]);
      time(8.2);
      equal([overlay.hidden, overlay.querySelector('.caption-en')?.textContent, overlay.querySelector('.caption-vi'),
        byId('learning-caption-status').hidden], [false, ENGLISH[3], null, false]);
      time(6.2, { isAd: true });
      equal(overlay.hidden, true);
      time(6.2, { isAd: false });
      equal([overlay.hidden, overlay.querySelector('.caption-vi')?.textContent], [false, 'Câu đầu tập B.']);
      byId('subtitle-mode-vi').click();
      equal([byId('subtitle-mode-vi').getAttribute('aria-pressed'), overlay.textContent], ['true', 'Câu đầu tập B.']);
      byId('subtitle-mode-en').click();
      equal([bilingual.getAttribute('aria-pressed'), byId('subtitle-mode-en').getAttribute('aria-pressed'), overlay.textContent],
        ['false', 'true', ENGLISH[2]]);
      time(6.3, { videoData: { video_id: OTHER_VIDEO } });
      equal(overlay.hidden, true);
    });
  }));

test('Study corrections: switching watch and dictation in fullscreen keeps captions, watch-bar, drawer and cue clock', () =>
  withStudy(async ({ library, open, emitPlayer }) => {
    const english = 'Someone asked first. Does anyone remember?';
    const vietnamese = 'Anais: Có người nhờ trước.\nDarwin: Có ai còn nhớ không?';
    const { episodeB } = await loadTwoEpisodes(library, makeSrt([...ENGLISH.slice(0, 3), english, ENGLISH[4]]));
    const seeded = await library.createTranslationExport(VIDEO, { episodeId: episodeB });
    await library.saveEpisodeTranslations(VIDEO, { episodeId: episodeB, rawText: JSON.stringify(
      payload(seeded.translationExports.at(-1), 1, [line('cue-4', vietnamese)]),
    ) });
    await open(async (page) => {
      const { document: doc } = page;
      const byId = id => doc.getElementById(id);
      const button = byId('learning-fullscreen');
      expect(button, 'Missing learning fullscreen control');
      await waitFor(doc, () => !byId('learning-modes').hidden && byId('player-embed').firstElementChild);
      const frame = byId('player-embed').firstElementChild;
      const workspace = byId('study-workspace');
      let active;
      Object.defineProperties(doc, {
        fullscreenElement: { get: () => active ?? null }, fullscreenEnabled: { value: true },
      });
      const fullscreen = element => {
        active = element;
        doc.dispatchEvent(new page.Event('fullscreenchange'));
      };
      workspace.requestFullscreen = async () => fullscreen(workspace);
      doc.exitFullscreen = async () => fullscreen(null);
      emitPlayer(page, { event: 'onReady' });
      const time = (currentTime, playerState = 2, isAd = false) => emitPlayer(page, { event: 'infoDelivery', info: {
        videoData: { video_id: VIDEO }, currentTime, playerState, isAd,
      } });
      byId('mode-understand').click();
      button.click();
      const controlsToggle = byId('fullscreen-controls-toggle');
      const controls = byId('video-controls');
      equal([controlsToggle.hidden, controls.hidden, byId('watch-bar').hidden], [false, true, false]);
      time(8.5);
      const caption = byId('learning-caption');
      equal([caption.hidden, caption.textContent], [false, `Anais · Darwin\n${english}`]);
      equal(caption.querySelector('.subtitle-speaker-list')?.textContent, 'Anais · Darwin');
      byId('toggle-bilingual').click();
      equal([caption.querySelector('.caption-en')?.textContent, caption.querySelector('.caption-vi')?.textContent],
        [`Anais · Darwin\n${english}`, vietnamese]);
      byId('subtitle-mode-vi').click();
      equal([caption.textContent, byId('subtitle-mode-vi').getAttribute('aria-pressed')], [vietnamese, 'true']);
      byId('subtitle-mode-en').click();
      byId('practice-here').click();
      equal([byId('learning-sidebar').hidden, caption.hidden, byId('learning-position').textContent], [false, true, '2 / 3']);
      equal(byId('learning-clock').textContent, '0:00 / 0:02');
      const progress = byId('learning-progress');
      time(8.3, 1);
      time(9.25, 1);
      equal([byId('learning-clock').textContent, progress.value, progress.max], ['0:01 / 0:02', 1125, 1500]);
      time(9.75, 1);
      equal([progress.value, caption.hidden], [1500, true]);
      time(1, 1, true);
      equal([progress.value, caption.hidden], [1500, true]);
      byId('learning-draft').value = 'Câu đang làm';
      expect(active?.contains(byId('learning-caption')) && active.contains(byId('learning-sidebar')) && active.contains(byId('watch-bar')),
        'Fullscreen must contain the whole study area');
      const enterIcon = button.querySelector('.icon-fullscreen-enter');
      const exitIcon = button.querySelector('.icon-fullscreen-exit');
      equal([
        button.getAttribute('aria-label'),
        button.title,
        button.hasAttribute('aria-pressed'),
        button.dataset.fullscreenState,
        enterIcon?.hasAttribute('hidden'),
        exitIcon?.hasAttribute('hidden'),
        page.getComputedStyle(enterIcon).display === 'none',
        page.getComputedStyle(exitIcon).display === 'none',
        byId('learning-sidebar').hidden,
      ], ['Exit fullscreen', 'Exit fullscreen', false, 'on', true, false, true, false, false]);
      byId('learning-draft').dispatchEvent(new page.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      equal([
        doc.fullscreenElement,
        button.getAttribute('aria-label'),
        button.title,
        button.hasAttribute('aria-pressed'),
        button.dataset.fullscreenState,
        enterIcon?.hasAttribute('hidden'),
        exitIcon?.hasAttribute('hidden'),
        page.getComputedStyle(enterIcon).display === 'none',
        page.getComputedStyle(exitIcon).display === 'none',
        byId('learning-draft').value,
      ], [null, 'Enter study fullscreen', 'Enter study fullscreen', false, 'off', false, true, false, true, 'Câu đang làm']);
      equal([controlsToggle.hidden, controls.hidden], [true, false]);

      // Rejected fullscreen request shows error and keeps icon/accessibility state synchronized.
      const originalRequest = workspace.requestFullscreen;
      workspace.requestFullscreen = async () => { throw new Error('blocked'); };
      button.click();
      await waitFor(doc, () => !byId('learning-fullscreen-error').hidden);
      equal([
        button.getAttribute('aria-label'),
        button.dataset.fullscreenState,
        enterIcon?.hasAttribute('hidden'),
        exitIcon?.hasAttribute('hidden'),
      ], ['Enter study fullscreen', 'off', false, true]);
      workspace.requestFullscreen = originalRequest;
      time(8.5);
      button.click();
      controlsToggle.click();
      equal([controlsToggle.getAttribute('aria-expanded'), controls.hidden], ['true', false]);
      byId('mode-understand').click();
      expect(controls.hidden && doc.activeElement === byId('watch-more-toggle'), 'Return focus to the visible watch row after choosing a task');
      controlsToggle.click();
      byId('mode-dictation').click();
      const replay = byId('learning-replay');
      const input = byId('learning-draft');
      const previous = byId('learning-previous');
      expect(replay.compareDocumentPosition(input) & page.Node.DOCUMENT_POSITION_FOLLOWING, 'Replay must precede the editor');
      expect(input.compareDocumentPosition(previous) & page.Node.DOCUMENT_POSITION_FOLLOWING, 'Navigation must follow the editor');
      equal([input.placeholder, byId('learning-enter-hint'), replay.classList.contains('primary')], ['Type what you hear… (Enter to check, Ctrl+Enter to replay)', null, true]);
      // Practising the second cue from the film did not advance the sequential exercise.
      equal(byId('learning-position').textContent, '1 / 3');
      byId('learning-next').click();
      equal(byId('dictation-confirm').hidden, false);
      byId('dictation-confirm-yes').click();
      equal(byId('learning-position').textContent, '2 / 3');
      byId('learning-next').click();
      equal(byId('dictation-confirm').hidden, false);
      byId('dictation-confirm-yes').click();
      equal([byId('learning-clock').textContent, byId('learning-position').textContent, progress.value], ['0:00 / 0:02', '3 / 3', 0]);
      expect(byId('player-embed').firstElementChild === frame, 'Fullscreen recreated the YouTube iframe');
    });
  }));

test('Study corrections: The Downer shows both named turns without truncating the caption', () =>
  withStudy(async ({ library, open, emitPlayer }) => {
    const english = "He said he'd teach me the finger touch heart disintegrating move so I could use it on that kid who pushed me off the seesaw. Hey, I asked first and he said we'd practice wheelbarrow racing for the county fair.";
    const vietnamese = '**Anais**: Anh ấy bảo sẽ dạy em tuyệt chiêu điểm huyệt phá tim để em xử đứa đã đẩy em khỏi cầu bập bênh.\n**Darwin**: Này, em nhờ trước mà! Anh ấy hứa sẽ tập đua xe cút kít với em để thi ở hội chợ quận!';
    const { episodeB, video } = await loadTwoEpisodes(library, makeSrt([...ENGLISH.slice(0, 2), english, ...ENGLISH.slice(3)]));
    const seeded = await library.createTranslationExport(VIDEO, { episodeId: episodeB, schemaVersion: 2 });
    await library.saveEpisodeTranslations(VIDEO, { episodeId: episodeB, rawText: JSON.stringify({
      ...payload(seeded.translationExports.at(-1), 1, [line('cue-3', vietnamese), line('cue-4'), line('cue-5')]),
      characters: {
        Anais: { role: '', pronouns: '', color: '#EEA7CB' },
        Darwin: { role: '', pronouns: '', color: '#FDA267' },
      },
    }) });
    await open(async (page) => {
      const { document: doc } = page;
      const byId = id => doc.getElementById(id);
      await waitFor(doc, () => !byId('learning-modes').hidden && byId('player-embed').firstElementChild);
      emitPlayer(page, { event: 'onReady' });
      byId('mode-understand').click();
      emitPlayer(page, { event: 'infoDelivery', info: { currentTime: 6.3, playerState: 1, videoData: { video_id: VIDEO } } });
      const overlay = byId('learning-caption');
      const names = node => [...node.querySelectorAll('.subtitle-speaker')].map(span => span.textContent);
      const expectedEn = `Anais: ${english.replace(' Hey,', '\nDarwin: Hey,')}`;
      equal([overlay.hidden, names(overlay), overlay.textContent], [false, ['Anais', 'Darwin'], expectedEn]);
      equal([...overlay.querySelectorAll('.subtitle-speaker')].map(span => span.style.color), ['rgb(238, 167, 203)', 'rgb(253, 162, 103)']);
      equal(page.getComputedStyle(overlay).webkitLineClamp, 'none');
      equal(page.getComputedStyle(overlay).overflowY, 'auto');
      byId('toggle-bilingual').click();
      equal(overlay.querySelector('.caption-en')?.textContent, expectedEn);
      equal(overlay.querySelector('.caption-vi')?.textContent, vietnamese.replaceAll('**', ''));
      equal(names(overlay), ['Anais', 'Darwin', 'Anais', 'Darwin']);
      const savedSize = byId('caption-size').value;
      try {
        setText(page, 'caption-size', '150');
        expect(overlay.scrollHeight > overlay.clientHeight && overlay.tabIndex === 0, 'A long caption at 150% must be keyboard-scrollable');
      } finally {
        setText(page, 'caption-size', savedSize);
        byId('subtitle-mode-en').click();
      }
      byId('mode-dictation').click();
      equal([overlay.hidden, byId('learning-source').textContent], [true, '']);
    }, { width: 360 });
    equal((await library.getVideo(VIDEO)).srt, video.srt);
  }));

async function waitForDictationSaved(library, videoId, check, timeoutMs = 2000) {
  const deadline = performance.now() + timeoutMs;
  while (performance.now() < deadline) {
    const saved = await library.getVideo(videoId);
    if (check(saved)) return saved;
    await new Promise(resolve => setTimeout(resolve, 25));
  }
  throw new Error(`Timed out waiting for saved dictation state on ${videoId}`);
}

test('M02 Nghe chép: step controls select only episode cues, Enter checks and persists progress across reload', () =>
  withStudy(async ({ library, open, emitPlayer, commands }) => {
    const { episodeB } = await loadTwoEpisodes(library);
    const before = await library.getVideo(VIDEO);
    await open(async (page) => {
      const { document: doc } = page;
      const byId = id => doc.getElementById(id);
      const mode = byId('mode-dictation');
      expect(mode, 'Missing Nghe chép mode');
      await waitFor(doc, () => !byId('learning-modes').hidden && byId('player-embed').firstElementChild);
      emitPlayer(page, { event: 'onReady' });
      mode.click();
      byId('learning-drawer-toggle').click();
      const input = byId('learning-draft');
      const next = byId('learning-next');
      const previous = byId('learning-previous');
      equal([previous.disabled, next.disabled], [true, false]);
      emitPlayer(page, { event: 'infoDelivery', info: {
        videoData: { video_id: VIDEO }, currentTime: 6.25, playerState: 1,
      } });
      equal([byId('learning-caption').hidden, byId('learning-source').textContent], [true, '']);
      const enter = text => {
        input.value = text;
        input.dispatchEvent(new page.Event('input', { bubbles: true }));
        input.dispatchEvent(new page.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
      };
      enter('only B opens HERE');
      const results = () => [...byId('dictation-words').children].map(word => word.textContent);
      equal(results(), ['Only', '**', 'B', 'opens', 'here', '**']);
      equal(byId('dictation-words').querySelectorAll('.dictation-match').length, 4);
      enter('only episode B opens here.');
      equal(byId('dictation-words').querySelectorAll('.dictation-match').length, 6);
      next.click();
      expect(commands.some(command => command.func === 'seekTo' && command.args[0] === 8.125), 'Next did not seek to the next cue');
      previous.click();
      expect(commands.some(command => command.func === 'seekTo' && command.args[0] === 6.125), 'Previous did not seek to the previous cue');
      next.click();
      equal(input.value, '');
      enter(ENGLISH[3]);
      next.click();
      equal([next.disabled, byId('learning-next-label').textContent, next.dataset.action], [false, 'Finish', 'finish']);
      enter(ENGLISH[4]);
      equal(mode.dataset.taskState, 'done');
      await waitFor(doc, () => byId('learning-save-status').textContent === 'Draft saved');
      previous.click();
      previous.click();
      equal(input.value, 'only episode B opens here.');
      equal(byId('dictation-words').querySelectorAll('.dictation-match').length, 6);
      byId('dictation-show-answer').click();
      equal(byId('dictation-answer').textContent, ENGLISH[2]);
      await waitForDictationSaved(library, VIDEO, saved => {
        const ep = saved?.studyProgress?.episodes?.[episodeB];
        return saved?.studyProgress?.mode === 'dictation'
          && ep?.dictationCueId === 'cue-3'
          && ep?.dictation?.['cue-3']?.checkedValue === 'only episode B opens here.'
          && ep?.dictation?.['cue-4']?.checkedValue === ENGLISH[3]
          && ep?.dictation?.['cue-5']?.checkedValue === ENGLISH[4];
      });
    }, { width: 360, height: 768 });
    const after = await library.getVideo(VIDEO);
    equal([after.activeEpisodeId, after.translations], [episodeB, before.translations]);
    equal(after.studyProgress.mode, 'dictation');
    equal(after.studyProgress.episodes[episodeB].dictationCueId, 'cue-3');
    await open(async ({ document: doc }) => {
      const get = id => doc.getElementById(id);
      await waitFor(doc, () => !get('learning-modes').hidden);
      await waitFor(doc, () => get('mode-dictation').getAttribute('aria-pressed') === 'true');
      equal(get('mode-dictation').dataset.taskState, 'done');
      equal([get('learning-draft').value, get('dictation-feedback').hidden], ['only episode B opens here.', false]);
      equal(get('dictation-summary').textContent, '3 done / 0 skipped / 3');
    });
  }));

test('M01 Đợt 3B: legacy translate mode opens in Xem hiểu with Engsub without deleting saved drafts', () =>
  withStudy(async ({ library, open, emitPlayer }) => {
    const { episodeA, episodeB } = await loadTwoEpisodes(library);
    await library.saveStudyProgress(VIDEO, {
      mode: 'translate', episodeId: episodeB, srtVersion: 1, cueId: 'cue-4', draft: 'Bản nháp riêng.',
    });
    await open(async (page) => {
      const { document: doc } = page;
      const byId = id => doc.getElementById(id);
      await waitFor(doc, () => !byId('learning-modes').hidden && byId('player-embed').firstElementChild);
      emitPlayer(page, { event: 'onReady' });
      equal(byId('mode-translate').hidden, true);
      equal(byId('mode-understand').getAttribute('aria-pressed'), 'true');
      equal(byId('learning-drawer').hidden, true);
      emitPlayer(page, { event: 'infoDelivery', info: {
        videoData: { video_id: VIDEO }, currentTime: 8.25, playerState: 1,
      } });
      equal(byId('learning-caption').textContent, ENGLISH[3]);
      equal(page.getComputedStyle(byId('cue-card')).display, 'none');
      expect(doc.documentElement.scrollWidth <= page.innerWidth, 'Study view overflows the narrow layout');
      const select = byId('learning-episode');
      select.value = episodeA;
      select.dispatchEvent(new page.Event('change', { bubbles: true }));
      await waitFor(doc, () => !select.disabled && select.value === episodeA);
      select.value = episodeB;
      select.dispatchEvent(new page.Event('change', { bubbles: true }));
      await waitFor(doc, () => !select.disabled && select.value === episodeB);
      emitPlayer(page, { event: 'infoDelivery', info: {
        videoData: { video_id: VIDEO }, currentTime: 11.5, playerState: 1,
      } });
      emitPlayer(page, { event: 'infoDelivery', info: {
        videoData: { video_id: VIDEO }, currentTime: 11.7, playerState: 1,
      } });
      await waitForDictationSaved(library, VIDEO, saved => Boolean(saved?.studyProgress?.episodes?.[episodeB]?.watchedRange));
    }, { width: 360, height: 768 });
    const saved = await library.getVideo(VIDEO);
    equal(saved.activeEpisodeId, episodeB);
    equal(saved.studyProgress.episodes[episodeB].drafts['cue-4'], 'Bản nháp riêng.');
  }));

function withLegacyStudy(callback, transcriptOptions) {
  return withStudy(({ open, ...fixture }) => callback({
    ...fixture,
    open: (action, options) => open((page) => {
      const mode = page.document.getElementById('translation-mode');
      mode.value = '';
      mode.dispatchEvent(new page.Event('change', { bubbles: true }));
      return action(page);
    }, options),
  }), transcriptOptions);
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
  const targetList = text.split('\n\nLỜI THOẠI CẦN DỊCH')[1];
  expect(targetList, 'Prompt is missing the target list');
  for (const cue of srt.cues) {
    const included = partRecord.cueIds.includes(cue.id);
    equal(new RegExp(`^${cue.id}$`, 'm').test(text), included);
    equal(new RegExp(`\\b${cue.id}\\b`).test(targetList), included);
    equal(targetList.includes(cue.text), included);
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
  withLegacyStudy(async ({ library, open, clipboard, transcript }) => {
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
      equal(summaries(), ['Not loaded', 'Load subtitles first', 'Requires subtitles and an episode']);
      equal([cueCard.hidden, byId('log-details').open], [true, false]);
      equal(byId('copy-log').textContent, 'Copy technical log');
      equal(grant.textContent, 'Get subtitles');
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
      await waitFor(doc, () => !byId('copy-translation-prompt').disabled);
      equal(openSteps(), [false, false, true]);
      const subtitleSummary = `${YOUTUBE_TRANSCRIPT_LABEL} · v1 · 5 lines · 00:00:14.500`;
      equal(summaries(), [subtitleSummary, 'Full video · 5 lines', 'Translated 0/5 lines']);
      equal(byId('mode-understand').getAttribute('aria-pressed'), 'true');
      byId('mode-prepare').click();
      steps[1].open = true;
      equal([episodeLocked.hidden, translateLocked.hidden], [true, true]);
      equal([episodeBody.hidden, translateBody.hidden], [false, false]);
      equal(cueCard.hidden, false);

      setText(page, 'episode-title', 'Hội thoại buổi sáng');
      saveEpisode.focus();
      expect(doc.activeElement === saveEpisode, 'The episode save button must have focus before saving');
      saveEpisode.click();
      const copy = byId('copy-translation-prompt');
      await waitFor(doc, () => summaries()[1] === 'Hội thoại buổi sáng · 5 lines');
      steps[1].open = false;
      equal(openSteps(), [false, false, true]);
      equal(summaries(), [subtitleSummary, 'Hội thoại buổi sáng · 5 lines', 'Translated 0/5 lines']);
      equal(translateLocked.hidden, true);
      equal(translateBody.hidden, false);
      equal(cueCard.hidden, false);
      equal(cueCard.querySelectorAll('.cue-text').length, 5);
      equal(copy.textContent, 'Copy prompt');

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

test('M1 context prompt: separates examples and bounds the video title as data', () => {
  const [cue] = parseSrt(makeSrt(['They need a ride.'])).cues;
  const videoTitle = 'Film "\n' + '🎬'.repeat(155) + ' end of title';
  const prompt = buildTranslationPrompt({
    exportId: 'exp-01', episodeId: 'ep-1', episodeTitle: 'A', cues: [cue],
    part: 1, totalParts: 1, videoTitle,
  });
  const titleLine = prompt.split('\n').find((line) => line.startsWith('Tên video (dữ liệu): '));
  expect(titleLine, 'Prompt must identify the title as data');
  const title = JSON.parse(titleLine.slice('Tên video (dữ liệu): '.length));
  equal(Array.from(title).length, 150);
  expect(title.startsWith('Film " ') && !title.includes('\n'), 'Title must stay on one line');
  expect(/they\/them[^\n]*ngôi thứ ba/u.test(prompt), 'Keep they/them in the third person');
  const example = prompt.match(/VÍ DỤ MINH HỌA — KHÔNG THUỘC DỮ LIỆU\n([^\n]+)\n([^\n]+)\n/u);
  equal(example?.slice(1), ['- Đến lượt ai rồi?', '- Tới lượt mình.']);
  expect(prompt.includes('Tên: lời thoại') && prompt.includes('ngữ cảnh đọc từ clip'),
    'Use the supplied film context and keep only the name in the speaker label');
  expect(prompt.includes('lines có đúng 1 phần tử'), 'Require an exact JSON line count');
  equal(prompt.match(/^cue-\d+$/gm), ['cue-1']);
  expect(prompt.lastIndexOf('Chỉ đưa') > prompt.indexOf(cue.text), 'Remind the model of scope after the list');
});

test('M1 context prompt: supports film, interviews and lessons with optional scoped notes', () => {
  const [cue] = parseSrt(makeSrt(['That is how it works.'])).cues;
  const metadata = { exportId: 'exp-1', episodeId: 'ep-1', episodeTitle: 'A', part: 1, totalParts: 1, cues: [cue] };
  const noNotes = buildTranslationPrompt(metadata);
  expect(noNotes.includes('phỏng vấn') && noNotes.includes('bài giảng'), 'Prompt must cover nonfiction too');
  expect(noNotes.includes('Chỉ ghi Tên: lời thoại khi có căn cứ cho chính lượt đó'), 'Require evidence for speaker labels');
  expect(noNotes.includes('Tên được gọi trong lời thoại chưa xác nhận người đang nói')
    && noNotes.includes('chỉ là dấu hiệu cần xem xét'), 'Separate addressing and follow-up questions from speaker evidence');
  expect(noNotes.includes('Giữ xưng hô nhất quán theo từng cặp nói–nghe')
    && noNotes.includes('lược đại từ nếu vẫn rõ nghĩa'), 'Keep pronouns consistent for each pair');
  expect(noNotes.includes('giữ phần nghĩa hiểu được')
    && noNotes.includes('không biến suy đoán thành lời thoại chắc chắn'), 'Keep unclear source dialogue uncertain');
  expect(noNotes.includes('xuống dòng cho từng lượt trong cùng trường vi')
    && noNotes.includes('dùng dấu - khi chưa rõ tên'), 'Mark confirmed turns without inventing a name');
  expect(!noNotes.includes('Ghi chú chung của video') && !noNotes.includes('Ghi chú của tập đang dịch'),
    'A video must work without notes');
  const combined = buildTranslationPrompt({ ...metadata, videoNotes: 'Giữ “ring buffer”.', notes: 'Đây là đoạn hỏi đáp.' });
  expect(combined.includes('Ghi chú chung của video') && combined.includes('Giữ “ring buffer”.')
    && combined.includes('Ghi chú của tập đang dịch') && combined.includes('Đây là đoạn hỏi đáp.')
    && combined.includes('ưu tiên ghi chú của tập'), 'Distinguish shared and scene-level notes');
  equal(combined.match(/^cue-\d+$/gm), ['cue-1']);
});

test('M1 context storage: shares notes across episodes of one video and retains previous exports', () =>
  withLibrary(async (library) => {
    const { episodeA, episodeB } = await loadTwoEpisodes(library);
    await library.upsertVideo(OTHER_VIDEO);
    const previous = (await library.createTranslationExport(VIDEO, { episodeId: episodeB, notes: NOTES }))
      .translationExports.at(-1);
    equal(previous.videoNotes, undefined);

    const shared = 'Hai vai chính là anh em. Giữ mã KAC.';
    await library.saveVideoTranslationNotes(VIDEO, `  ${shared}  `);
    equal((await library.getVideo(VIDEO)).translationNotes, shared);
    equal((await library.getVideo(OTHER_VIDEO)).translationNotes, undefined);
    for (const episodeId of [episodeA, episodeB]) {
      const video = await library.createTranslationExport(VIDEO, { episodeId, notes: NOTES });
      const record = video.translationExports.at(-1);
      equal([record.videoNotes, record.notes], [shared, NOTES]);
      expect(record.exportId !== previous.exportId, 'A prompt must reflect the saved notes for its video');
      const episode = video.episodes.find(({ id }) => id === episodeId);
      equal(findPendingTranslationPart(video.translationExports, episode, NOTES,
        record.parts[0].cueIds, shared).record.exportId, record.exportId);
      equal(findPendingTranslationPart([record], episode, NOTES, record.parts[0].cueIds, 'Notes changed'), undefined);
    }

    await library.saveEpisodeTranslations(VIDEO, {
      episodeId: episodeB, rawText: JSON.stringify(payload(previous, 1, [line('cue-3')])),
    });
    await library.saveVideoTranslationNotes(VIDEO, '  ');
    const cleared = await library.createTranslationExport(VIDEO, { episodeId: episodeB, notes: NOTES });
    equal(cleared.translationNotes, '');
    equal(cleared.translationExports.at(-1).videoNotes, undefined);
    equal(cleared.translations[episodeB].lines['cue-3'].vi, line('cue-3').vi);
  }));

test('M1 study: saved video notes appear in copied prompts and stay with their video', () =>
  withLegacyStudy(async ({ library, open, clipboard }) => {
    await loadTwoEpisodes(library);
    await library.upsertVideo(OTHER_VIDEO, { title: 'Bài giảng' });
    await library.saveVideoSrt(OTHER_VIDEO, parseSrt(SRT));
    await library.saveEpisode(OTHER_VIDEO, A);
    const shared = 'Dùng tên riêng của người nói khi đã xác nhận.';
    await open(async (page) => {
      const { document: doc } = page;
      const byId = (id) => doc.getElementById(id);
      const copy = byId('copy-translation-prompt');
      const save = byId('save-video-translation-notes');
      const notesBox = byId('video-translation-notes-box');
      const status = byId('video-translation-notes-status');
      const form = byId('video-translation-notes-form');
      const videoNotes = byId('video-translation-notes');
      await waitFor(doc, () => !copy.disabled);
      equal([notesBox.open, videoNotes.value, save.disabled], [false, '', true]);
      notesBox.open = true;
      setText(page, videoNotes.id, shared);
      copy.click();
      await waitFor(doc, () => clipboard.writes.length === 1 && !save.disabled);
      expect(!clipboard.writes[0].includes(shared), 'Unsaved notes must not be sent');
      form.requestSubmit();
      await waitFor(doc, () => !status.hidden && save.disabled && !copy.disabled);
      equal((await library.getVideo(VIDEO)).translationNotes, shared);
      setText(page, 'translation-notes', NOTES);
      copy.click();
      await waitFor(doc, () => clipboard.writes.length === 2 && !copy.disabled);
      expect(clipboard.writes[1].includes(shared) && clipboard.writes[1].includes(NOTES), 'Prompt needs both scopes');
      getEpisodeButton(doc, A.title).click();
      await waitFor(doc, () => getEpisodeButton(doc, A.title)?.getAttribute('aria-current') === 'true' && !copy.disabled);
      copy.click();
      await waitFor(doc, () => clipboard.writes.length === 3 && !copy.disabled);
      expect(clipboard.writes[2].includes(shared) && !clipboard.writes[2].includes(NOTES), 'Episode notes must stay local');
      doc.querySelector(`[data-video-id="${OTHER_VIDEO}"]`).click();
      await waitFor(doc, () => byId('video-title').value === 'Bài giảng' && !copy.disabled);
      equal([videoNotes.value, notesBox.open], ['', false]);
      copy.click();
      await waitFor(doc, () => clipboard.writes.length === 4 && !copy.disabled);
      expect(!clipboard.writes[3].includes(shared), 'Notes must not leak to a different video');
    });
    await open(async ({ document: doc }) => {
      const input = doc.getElementById('video-translation-notes');
      await waitFor(doc, () => !input.disabled);
      equal(input.value, shared);
    });
  }));

test('M1 context import: removes descriptions from speaker labels and preserves each spoken turn', () => {
  const { cues } = parseSrt(makeSrt(['Wait! Let me help.']));
  const episode = { id: 'ep-1', startCueId: 'cue-1', endCueId: 'cue-1', srtVersion: 1 };
  const record = { exportId: 'exp-1', episodeId: episode.id, srtVersion: 1, parts: [{ part: 1, cueIds: ['cue-1'] }] };
  const vi = 'Anais (cô em gái thỏ hồng nhỏ): Khoan đã!\n' +
    'Richard (bố): Để bố giúp (thật đấy).\nKhông đâu (chắc vậy): Mình đợi nhé.';
  const result = inspectTranslationImport({
    video: { srt: { cues, version: 1 }, episodes: [episode], translationExports: [record] },
    episodeId: episode.id, rawText: JSON.stringify(payload(record, 1, [line('cue-1', vi)])),
  });
  expect(result.ok, result.message);
  equal(result.previewLines[0].vi,
    'Anais: Khoan đã!\nRichard: Để bố giúp (thật đấy).\nKhông đâu (chắc vậy): Mình đợi nhé.');
});

test('M1 context queue: resumes the first pending part and excludes already translated cues', () => {
  const episode = { id: 'ep-01', srtVersion: 2, startCueId: 'cue-1', endCueId: 'cue-5' };
  const record = {
    ...episode, episodeId: episode.id, exportId: 'exp-01', notes: NOTES, createdAt: 0,
    parts: [
      { part: 1, cueIds: ['cue-1', 'cue-2'] },
      { part: 2, cueIds: ['cue-3', 'cue-4'] },
      { part: 3, cueIds: ['cue-5'] },
    ],
  };
  const oldVersion = { ...record, srtVersion: 1 };
  const otherBounds = { ...record, endCueId: 'cue-4' };
  const records = [record, oldVersion, otherBounds];
  const pending = ['cue-3', 'cue-4', 'cue-5'];
  const next = findPendingTranslationPart(records, episode, NOTES, pending);
  expect(next.record === record, 'Only an export for the current revision and boundaries may be reused');
  equal(next.part, 2);
  equal(findPendingTranslationPart(records, episode, NOTES, pending), next);
  equal(findPendingTranslationPart(records, episode, NOTES, ['cue-5']).part, 3);
  equal(findPendingTranslationPart(records, episode, NOTES, ['cue-4', 'cue-5']), undefined);
  equal(findPendingTranslationPart(records, episode, 'Updated notes', pending), undefined);
});

test('M1 context prompt: merges overlapping windows and separates saved context from JSON targets', () => {
  const cues = parseSrt(makeSrt(Array.from({ length: 9 }, (_, index) => `Sentence number ${index + 1}.`))).cues;
  const targets = [cues[2], cues[5]];
  const context = collectTranslationContext(cues, targets, {
    'cue-2': { vi: 'Bản Việt đã lưu.' },
    'cue-7': { vi: 'Bản Việt đã cũ.', sourceChanged: true },
  });
  equal(context.map(({ side, text }) => [side, text]), [
    ['trước', cues[0].text], ['trước', cues[1].text], ['sau', cues[3].text],
    ['trước', cues[4].text], ['sau', cues[6].text], ['sau', cues[7].text],
  ]);
  const prompt = buildTranslationPrompt({
    exportId: 'exp-1', episodeId: 'ep-1', episodeTitle: 'A', part: 1, totalParts: 1,
    cues: targets, context, isSupplement: true,
  });
  const contextText = prompt.split('NGỮ CẢNH THAM KHẢO')[1].split('LỜI THOẠI CẦN DỊCH')[0];
  equal(contextText.match(/\[(?:trước|sau) \d+\]/gu),
    ['[trước 1]', '[trước 2]', '[sau 1]', '[trước 3]', '[sau 2]', '[sau 3]']);
  expect(contextText.includes('Việt đã lưu: Bản Việt đã lưu.'), 'Keep the confirmed Vietnamese wording');
  expect(!contextText.includes('Bản Việt đã cũ.') && !/cue-\d+/u.test(contextText),
    'Context must not contain stale translations or cue labels');
  equal(prompt.match(/^cue-\d+$/gm), ['cue-3', 'cue-6']);
  expect(prompt.includes('lines có đúng 2 phần tử'), 'Context must not count as target lines');

  const metadata = { exportId: 'exp-1', episodeId: 'ep-1', episodeTitle: 'A', videoTitle: 'T'.repeat(150),
    part: 2, totalParts: 2 };
  const base = buildTranslationPrompt({ ...metadata, cues: [targets[0]] }).length;
  const exactCue = { ...targets[0], text: targets[0].text + 'x'.repeat(DEFAULT_PROMPT_CHAR_LIMIT - base) };
  const exact = buildTranslationPrompt({
    ...metadata, cues: [exactCue], context, maxChars: DEFAULT_PROMPT_CHAR_LIMIT,
  });
  equal(exact.length, DEFAULT_PROMPT_CHAR_LIMIT);
  expect(exact.includes(exactCue.text) && !exact.includes('[trước 1]'),
    'Drop optional context before exceeding the limit or cutting a target cue');
});

test('M1 context storage: measures context and title within 12000 chars and rejects context IDs on import', () =>
  withLibrary(async (library) => {
    const texts = Array.from({ length: 8 }, (_, index) =>
      `Sentence ${index + 1}. ` + (index === 1 || index === 4 ? 'a'.repeat(4900) : 'b'.repeat(480)));
    const videoTitle = 'T'.repeat(150);
    await library.upsertVideo(VIDEO, { title: videoTitle });
    const { srt } = await library.saveVideoSrt(VIDEO, parseSrt(makeSrt(texts)));
    const saved = await library.saveEpisode(VIDEO, { title: 'A', startCueId: 'cue-1', endCueId: 'cue-8' });
    const episodeId = saved.activeEpisodeId;
    const record = (await library.createTranslationExport(VIDEO, {
      episodeId, cueIds: ['cue-2', 'cue-5'],
    })).translationExports.at(-1);
    equal(record.parts.map(({ cueIds }) => cueIds), [['cue-2'], ['cue-5']]);
    for (const { part, cueIds } of record.parts) {
      const cues = srt.cues.filter(({ id }) => cueIds.includes(id));
      const context = collectTranslationContext(srt.cues, cues);
      const meta = { exportId: record.exportId, episodeId, episodeTitle: 'A', videoTitle,
        part, totalParts: record.parts.length, cues, isSupplement: true };
      const prompt = buildTranslationPrompt({ ...meta, context, maxChars: DEFAULT_PROMPT_CHAR_LIMIT });
      expect(prompt.length <= DEFAULT_PROMPT_CHAR_LIMIT && prompt.includes('[sau 1]'),
        'Each part must fit the limit and keep some optional context');
      equal(prompt.match(/^cue-\d+$/gm), cueIds);
    }
    await rejects(() => library.saveEpisodeTranslations(VIDEO, {
      episodeId, rawText: JSON.stringify(payload(record, 1, [line('cue-1')])),
    }), /ngoài phần/i);

    const oversized = await library.saveVideoSrt(VIDEO, parseSrt(makeSrt(['x'.repeat(DEFAULT_PROMPT_CHAR_LIMIT)])));
    const single = await library.saveEpisode(VIDEO, { title: 'B', startCueId: 'cue-1', endCueId: 'cue-1' });
    equal(oversized.srt.cueCount, 1);
    await rejects(() => library.createTranslationExport(VIDEO, { episodeId: single.activeEpisodeId }), /quá dài/i);
  }));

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
  withLegacyStudy(async ({ library, open, clipboard }) => {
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
      equal(doc.querySelectorAll('#step-translate button[id^="copy-"]').length, 1);
      equal(doc.getElementById('translation-parts'), null);
      const save = doc.getElementById('save-translation');
      await waitFor(doc, () => getEpisodeButton(doc, A.title)?.getAttribute('aria-current') === 'true' && !copy.disabled);
      doc.getElementById('step-episode').open = true;
      getEpisodeButton(doc, B.title).click();
      await waitFor(doc, () => getEpisodeButton(doc, B.title)?.getAttribute('aria-current') === 'true' && !copy.disabled);
      equal(doc.getElementById('step-srt').open, false);
      expect(summary.textContent.includes('Translated 0/5 lines'), summary.textContent);
      setText(page, 'translation-notes', `  ${NOTES}  `);
      copy.click();
      await waitFor(doc, () => clipboard.writes.length === 1
        && /exp-02.*Part 1\/3.*copied/i.test(status.textContent));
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

      promptBox.open = true;
      copy.click();
      await waitFor(doc, () => clipboard.writes.length === 2 && /exp-02.*Part 1\/3.*copied/i.test(status.textContent));
      equal(clipboard.writes[1], clipboard.writes[0]);
      equal(promptBox.open, false);
      equal(prompt.value, clipboard.writes[1]);
      clipboard.blocked = true;
      copy.click();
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
        [1, ['cue-3', 'cue-4'], 'cue-4'],
        [2, ['cue-5', 'cue-6'], 'cue-5'],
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
          equal(doc.querySelectorAll('#step-translate button[id^="copy-"]').length, 1);
          equal(copy.disabled, false);
          equal(save.textContent, 'Save valid lines (1 missing)');
          const writesBeforeSupplement = clipboard.writes.length;
          copy.click();
          equal(copy.disabled, true);
          await waitFor(doc, () => clipboard.writes.length === writesBeforeSupplement + 1);
          const supplemental = (await library.getVideo(VIDEO)).translationExports.at(-1);
          equal(supplemental.parts[0].cueIds, ['cue-4']);
          checkPrompt(clipboard.writes.at(-1), supplemental, supplemental.parts[0], exported.srt, NOTES);
        } else {
          equal(save.textContent, 'Save translation');
        }
        await saveInStudy(doc, nextCueId, line(nextCueId).vi);
        if (nextCueId === 'cue-4') {
          const writesBeforeNext = clipboard.writes.length;
          copy.click();
          await waitFor(doc, () => clipboard.writes.length === writesBeforeNext + 1
            && /exp-02.*Part 2\/3.*copied/i.test(status.textContent));
          checkPrompt(clipboard.writes.at(-1), exportB, exportB.parts[1], exported.srt, NOTES);
          expect(clipboard.writes.at(-1).includes('[trước 1]') && clipboard.writes.at(-1).includes(LONG_EPISODE[3]),
            'Part 2 must include neighboring English lines without adding them to JSON');
        }
      }

      const after = await library.getVideo(VIDEO);
      equal(after.translations[episodeA], savedA.translations[episodeA]);
      expectedTranslations = after.translations[episodeB];
      equal(Object.keys(expectedTranslations.lines).sort(), ['cue-3', 'cue-4', 'cue-5', 'cue-6', 'cue-7']);
      expect(summary.textContent.includes('Translated 5/5 lines'), summary.textContent);

      const writesBeforeRedo = clipboard.writes.length;
      copy.click();
      await waitFor(doc, () => clipboard.writes.length === writesBeforeRedo + 1
        && /Part 1\/\d+.*copied/i.test(status.textContent));
      const redo = (await library.getVideo(VIDEO)).translationExports.at(-1);
      const first = redo.parts[0];
      checkPrompt(clipboard.writes.at(-1), redo, first, exported.srt, NOTES);
      validateInStudy(page, JSON.stringify(payload(redo, first.part, first.cueIds.map((id) => line(id)))));
      equal(save.disabled, true);
      copy.click();
      await waitFor(doc, () => clipboard.writes.length === writesBeforeRedo + 2
        && /Part 2\/\d+.*copied/i.test(status.textContent));
      checkPrompt(clipboard.writes.at(-1), redo, redo.parts[1], exported.srt, NOTES);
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
  withLegacyStudy(async ({ library, open, clipboard }) => {
    const { episodeB } = await loadTwoEpisodes(library);
    await library.upsertVideo(OTHER_VIDEO);
    const revisedVi = 'Lời dịch mới của câu thứ tư.';
    let revised;
    await open(async (page) => {
      const { document: doc } = page;
      const copy = doc.getElementById('copy-translation-prompt');
      const status = doc.getElementById('translation-prompt-status');
      const counts = doc.getElementById('translation-preview-summary');
      const missing = doc.getElementById('translation-missing-cues');
      const conflicts = doc.getElementById('translation-conflicts');
      const confirm = doc.getElementById('confirm-overwrite');
      const save = doc.getElementById('save-translation');
      await waitFor(doc, () => !copy.disabled);
      copy.click();
      await waitFor(doc, () => clipboard.writes.length === 1 && /exp-01.*Part 1\/1/i.test(status.textContent));
      const exported = await library.getVideo(VIDEO);
      const whole = exported.translationExports.at(-1);
      const partialText = JSON.stringify(payload(whole, 1, [line('cue-3'), line('cue-4', '  ')]));
      const preview = validateInStudy(page, partialText);
      equal(preview.hidden, false);
      expect(/Added 1.*Unchanged 0.*Changed 0.*Missing 2/i.test(counts.textContent), counts.textContent);
      checkIds(missing, ['cue-4', 'cue-5']);
      for (const cue of exported.srt.cues.slice(3)) {
        expect(missing.textContent.includes(cue.id) && missing.textContent.includes(cue.text), 'Missing list lacks original cues');
      }
      await saveInStudy(doc, 'cue-3', line('cue-3').vi);
      equal(copy.disabled, false);
      copy.click();
      await waitFor(doc, () => clipboard.writes.length === 2 && /exp-02.*Part 1\/1/i.test(status.textContent));
      const supplemental = await library.getVideo(VIDEO);
      const supplement = supplemental.translationExports.at(-1);
      equal(supplement.parts[0].cueIds, ['cue-4', 'cue-5']);
      checkPrompt(clipboard.writes[1], supplement, supplement.parts[0], supplemental.srt);
      expect(clipboard.writes[1].includes(`[trước 1] ${ENGLISH[2]}\nViệt đã lưu: ${line('cue-3').vi}`),
        'Supplementary prompt must include the saved Vietnamese from its preceding cue');
      const full = payload(supplement, 1, [line('cue-4'), line('cue-5')]);
      const fullText = JSON.stringify(full);
      validateInStudy(page, fullText);
      await saveInStudy(doc, 'cue-5', line('cue-5').vi);
      equal(copy.disabled, false);

      const before = await library.getVideo(VIDEO);
      const repeated = inspectTranslationImport({ rawText: fullText, video: before, episodeId: episodeB });
      equal([repeated.ok, repeated.hasChanges, repeated.requiresOverwrite], [true, false, false]);
      validateInStudy(page, fullText);
      equal(save.disabled, true);
      expect(/Unchanged 2.*Changed 0/i.test(counts.textContent), counts.textContent);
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
      await waitFor(doc, () => summary.textContent === 'Translated 2/2 lines');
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
      await waitFor(doc, () => summary.textContent === 'Translated 3/3 lines');
      equal(cueTranslation(doc, 'cue-5'), line('cue-5').vi);
      equal((await library.getVideo(VIDEO)).translations[episodeB], complete.translations[episodeB]);
    });
  }));

test('M1 Đợt 2 study: migrates each translation, marks changed English and saves only its supplemental translation', () =>
  withLegacyStudy(async ({ library, open, clipboard }) => {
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
      const copy = doc.getElementById('copy-translation-prompt');
      await waitFor(doc, () => summary.textContent === 'Translated 4/5 lines');
      equal(copy.disabled, false);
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
      expect(warning.includes('Source changed') && warning.includes(changed.vi), warning);
      equal(doc.querySelector('#cue-list [data-cue-id="cue-5"] .cue-text').textContent, changedEn);
      copy.click();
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
      equal([summary.textContent, copy.disabled, doc.getElementById('copy-missing-prompt')],
        ['Translated 5/5 lines', false, null]);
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
  withLegacyStudy(async ({ library, dbName, open, clipboard }) => {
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

test('M1 revision storage: accepts only the chosen cues and rejects changes after export', () =>
  withLibrary(async (library) => {
    const { episodeB } = await loadTwoEpisodes(library);
    const base = (await library.createTranslationExport(VIDEO, { episodeId: episodeB })).translationExports.at(-1);
    const raw = (record, lines) => JSON.stringify(payload(record, 1, lines));
    await library.saveEpisodeTranslations(VIDEO, {
      episodeId: episodeB, rawText: raw(base, ['cue-3', 'cue-4', 'cue-5'].map((id) => line(id))),
    });
    const video = await library.createTranslationExport(VIDEO, {
      episodeId: episodeB, revisionCueIds: ['cue-5', 'cue-3'],
    });
    const revision = video.translationExports.at(-1);
    expect(revision.exportId !== base.exportId, 'Revision must use a separate export');
    equal(revision.parts[0].cueIds, ['cue-3', 'cue-5']);
    const edited = [line('cue-3', 'Bản hiệu đính đầu'), line('cue-5', 'Bản hiệu đính cuối')];
    const inspect = (lines, currentVideo = video) =>
      inspectTranslationImport({ rawText: raw(revision, lines), episodeId: episodeB, video: currentVideo });
    equal(inspect([...edited, line('cue-4')]).ok, false);
    equal(inspect(edited.slice(0, 1)).ok, false);
    equal(inspect([edited[0], line('cue-5', ' ')]).ok, false);
    const preview = inspect(edited);
    equal(preview.conflicts.map(({ id, startMs, endMs }) => ({ id, startMs, endMs })),
      [video.srt.cues[2], video.srt.cues[4]].map(({ id, startMs, endMs }) => ({ id, startMs, endMs })));
    const save = { episodeId: episodeB, rawText: raw(revision, edited), reviewedConflicts: preview.conflicts };
    await rejects(() => library.saveEpisodeTranslations(VIDEO, save), /xác nhận ghi đè/i);
    const outside = await library.saveEpisodeTranslations(VIDEO, {
      episodeId: episodeB, rawText: raw(base, [line('cue-4', 'Bản lưu từ tab khác')]), allowOverwrite: true,
    });
    const applied = await library.saveEpisodeTranslations(VIDEO, { ...save, allowOverwrite: true });
    equal(applied.translations[episodeB].lines['cue-4'], outside.translations[episodeB].lines['cue-4']);
    equal(applied.translations[episodeB].lines['cue-5'].vi, edited[1].vi);
    equal(inspect(edited, applied).ok, false);
    await rejects(() => library.saveEpisodeTranslations(VIDEO, { ...save, allowOverwrite: true }), /thay đổi.*tạo prompt/i);
  }));

test('M1 revision study: copies a targeted prompt, previews and saves revisions, and clears selection on switching episodes', () =>
  withLegacyStudy(async ({ library, open, clipboard }) => {
    const { episodeB } = await loadTwoEpisodes(library);
    const base = (await library.createTranslationExport(VIDEO, { episodeId: episodeB })).translationExports.at(-1);
    await library.saveEpisodeTranslations(VIDEO, {
      episodeId: episodeB, rawText: JSON.stringify(payload(base, 1, ['cue-3', 'cue-5'].map((id) => line(id)))),
    });
    const revisedVi = 'Bản hiệu đính đầu.';
    await open(async (page) => {
      const { document: doc } = page;
      const choice = (id) => doc.querySelector(`#cue-list [data-cue-id="${id}"] input[type="checkbox"]`);
      const copy = doc.getElementById('copy-translation-prompt');
      await waitFor(doc, () => choice('cue-3') && !copy.disabled);
      equal(choice('cue-4'), null);
      choice('cue-5').click();
      choice('cue-3').click();
      equal(copy.textContent, 'Copy revision prompt (2 lines)');
      setText(page, 'translation-notes', NOTES);
      copy.click();
      await waitFor(doc, () => clipboard.writes.length === 1);
      const video = await library.getVideo(VIDEO);
      const record = video.translationExports.at(-1);
      equal(record.parts[0].cueIds, ['cue-3', 'cue-5']);
      const [combined] = clipboard.writes;
      checkPrompt(combined, record, record.parts[0], video.srt, NOTES);
      for (const word of ['Hiệu đính', 'Việt đang lưu: "Bản dịch cue-3"', ENGLISH[3]]) {
        expect(combined.includes(word), `Missing revision content: ${word}`);
      }
      const edited = [line('cue-3', revisedVi), line('cue-5')];
      const preview = validateInStudy(page, JSON.stringify(payload(record, 1, edited)));
      await waitFor(doc, () => !preview.hidden);
      const save = doc.getElementById('save-translation');
      equal(save.disabled, true);
      doc.getElementById('confirm-overwrite').click();
      await saveInStudy(doc, 'cue-3', revisedVi);
      equal([choice('cue-3').checked, choice('cue-5').checked], [false, false]);
      equal([copy.textContent, cueTranslation(doc, 'cue-4')], ['Copy prompt', undefined]);

      choice('cue-5').click();
      doc.getElementById('step-episode').open = true;
      getEpisodeButton(doc, A.title).click();
      await waitFor(doc, () => getEpisodeButton(doc, A.title).getAttribute('aria-current') === 'true' && !copy.disabled);
      equal(copy.textContent, 'Copy prompt');
      getEpisodeButton(doc, B.title).click();
      await waitFor(doc, () => choice('cue-5') && !copy.disabled);
      equal(choice('cue-5').checked, false);
    });
    await open(async ({ document: doc }) => {
      await waitFor(doc, () => cueTranslation(doc, 'cue-3') === revisedVi);
      equal(cueTranslation(doc, 'cue-4'), undefined);
    });
  }));

test('M1 revision study: reads current translations before validation and refreshes a stale prompt after either check or save', () =>
  withLegacyStudy(async ({ library, open, clipboard }) => {
    const { episodeB } = await loadTwoEpisodes(library);
    const base = (await library.createTranslationExport(VIDEO, { episodeId: episodeB })).translationExports.at(-1);
    const replace = (vi) => library.saveEpisodeTranslations(VIDEO, {
      episodeId: episodeB, rawText: JSON.stringify(payload(base, 1, [line('cue-3', vi)])), allowOverwrite: true,
    });
    await replace('Bản ban đầu');
    await open(async (page) => {
      const { document: doc } = page;
      const copy = doc.getElementById('copy-translation-prompt');
      const choice = () => doc.querySelector('#cue-list [data-cue-id="cue-3"] input[type="checkbox"]');
      const error = doc.getElementById('translation-error');
      const preview = doc.getElementById('translation-preview');
      await waitFor(doc, () => choice() && !copy.disabled);
      choice().click();
      const copyRevision = async (expectedVi) => {
        const index = clipboard.writes.length;
        copy.click();
        await waitFor(doc, () => clipboard.writes.length > index);
        const prompt = clipboard.writes[index];
        expect(prompt.includes(`Việt đang lưu: "${expectedVi}"`), 'Prompt uses an old Vietnamese snapshot');
        const video = await library.getVideo(VIDEO);
        return video.translationExports.at(-1);
      };
      const resultFor = (record) => JSON.stringify(payload(record, 1, [line('cue-3', 'Đề xuất hiệu đính')]));
      const stale = await copyRevision('Bản ban đầu');
      await replace('Đổi trước khi kiểm tra');
      validateInStudy(page, resultFor(stale));
      await waitFor(doc, () => !copy.disabled);
      equal([preview.hidden, error.hidden], [true, false]);
      expect(error.textContent.includes('đã thay đổi'), error.textContent);
      const current = await copyRevision('Đổi trước khi kiểm tra');
      expect(current.exportId !== stale.exportId, 'The stale request must be replaced');

      validateInStudy(page, resultFor(current));
      await waitFor(doc, () => !preview.hidden);
      await replace('Đổi sau khi xem trước');
      doc.getElementById('confirm-overwrite').click();
      doc.getElementById('save-translation').click();
      await waitFor(doc, () => !error.hidden && !copy.disabled);
      const latest = await copyRevision('Đổi sau khi xem trước');
      expect(latest.exportId !== current.exportId, 'Saving a stale request must preserve the newer translation');
      equal((await library.getVideo(VIDEO)).translations[episodeB].lines['cue-3'].vi, 'Đổi sau khi xem trước');
    });
  }));

test('M1 revision study: copies current lines on first export and recopy without a prior validation', () =>
  withLegacyStudy(async ({ library, open, clipboard }) => {
    const { episodeB } = await loadTwoEpisodes(library);
    const base = (await library.createTranslationExport(VIDEO, { episodeId: episodeB })).translationExports.at(-1);
    const replace = (vi) => library.saveEpisodeTranslations(VIDEO, {
      episodeId: episodeB, rawText: JSON.stringify(payload(base, 1, [line('cue-3', vi)])), allowOverwrite: true,
    });
    await replace('Bản lúc mở trang');
    await open(async ({ document: doc }) => {
      const copy = doc.getElementById('copy-translation-prompt');
      const choice = () => doc.querySelector('#cue-list [data-cue-id="cue-3"] input[type="checkbox"]');
      await waitFor(doc, () => choice() && !copy.disabled);
      const copyRevision = async (expectedVi) => {
        const index = clipboard.writes.length;
        copy.click();
        await waitFor(doc, () => clipboard.writes.length > index);
        const prompt = clipboard.writes[index];
        const record = (await library.getVideo(VIDEO)).translationExports.at(-1);
        equal(record.revisionLines['cue-3'].vi, expectedVi);
        expect(prompt.includes(`Việt đang lưu: "${expectedVi}"`), 'Prompt uses an old Vietnamese snapshot');
        return record.exportId;
      };
      await replace('Bản mới trước lần sao chép đầu');
      choice().click();
      const firstId = await copyRevision('Bản mới trước lần sao chép đầu');
      await replace('Bản mới trước lần sao chép lại');
      const nextId = await copyRevision('Bản mới trước lần sao chép lại');
      expect(firstId !== nextId, 'Recopying a stale request must use a new export ID');
    });
  }));

test('M1 revision study: recognizes an export from another tab and still rejects an unknown ID', () =>
  withStudy(async ({ library, open }) => {
    const { episodeB } = await loadTwoEpisodes(library);
    const base = (await library.createTranslationExport(VIDEO, { episodeId: episodeB })).translationExports.at(-1);
    await library.saveEpisodeTranslations(VIDEO, {
      episodeId: episodeB, rawText: JSON.stringify(payload(base, 1, [line('cue-3', 'Bản đã lưu')])),
    });
    await open(async (page) => {
      const { document: doc } = page;
      const validate = doc.getElementById('validate-translation');
      const error = doc.getElementById('translation-error');
      await waitFor(doc, () => !validate.disabled);
      const video = await library.createTranslationExport(VIDEO, {
        episodeId: episodeB, revisionCueIds: ['cue-3'],
      });
      const record = video.translationExports.at(-1);
      const changed = 'Bản hiệu đính từ tab kia';
      const raw = (exportId) => JSON.stringify({ ...payload(record, 1, [line('cue-3', changed)]), exportId });
      const preview = validateInStudy(page, raw(record.exportId));
      await waitFor(doc, () => !validate.disabled);
      equal([preview.hidden, error.hidden], [false, true]);
      doc.getElementById('confirm-overwrite').click();
      await saveInStudy(doc, 'cue-3', changed);
      validateInStudy(page, raw('exp-missing'));
      await waitFor(doc, () => !validate.disabled);
      equal([preview.hidden, error.hidden], [true, false]);
      expect(error.textContent.includes('exp-missing'), error.textContent);
    });
  }));

test('M1 revision study: changes selection and continues a multipart revision after saving its first part', () =>
  withLegacyStudy(async ({ library, open, clipboard }) => {
    const { episodeB } = await loadTwoEpisodes(library);
    const base = (await library.createTranslationExport(VIDEO, { episodeId: episodeB })).translationExports.at(-1);
    const original = base.parts[0].cueIds.map((id) => line(id, `${id} nguyên bản ${'a'.repeat(4000)}`));
    await library.saveEpisodeTranslations(VIDEO, {
      episodeId: episodeB, rawText: JSON.stringify(payload(base, 1, original)),
    });
    await open(async (page) => {
      const { document: doc } = page;
      const copy = doc.getElementById('copy-translation-prompt');
      const preview = doc.getElementById('translation-preview');
      const choice = (id) => doc.querySelector(`#cue-list [data-cue-id="${id}"] input[type="checkbox"]`);
      await waitFor(doc, () => choice('cue-3') && !copy.disabled);
      const copyPart = async () => {
        const index = clipboard.writes.length;
        copy.click();
        await waitFor(doc, () => clipboard.writes.length > index);
        const prompt = clipboard.writes[index];
        expect(prompt.length <= DEFAULT_PROMPT_CHAR_LIMIT, 'Revision prompt exceeds its character budget');
        return prompt;
      };
      choice('cue-3').click();
      choice('cue-5').click();
      await copyPart();
      choice('cue-5').click();
      choice('cue-4').click();
      const switched = await copyPart();
      expect(!/^cue-5$/m.test(switched), 'Deselected cue remains a translation target');
      choice('cue-5').click();
      const first = await copyPart();
      const current = await library.getVideo(VIDEO);
      const record = current.translationExports.at(-1);
      equal(record.parts.length, 2);
      equal(record.parts.flatMap(({ cueIds }) => cueIds), base.parts[0].cueIds);
      checkPrompt(first, record, record.parts[0], current.srt);
      const edits = record.parts[0].cueIds.map((id) => line(id, `Đã sửa ${id}`));
      validateInStudy(page, JSON.stringify(payload(record, 1, edits)));
      await waitFor(doc, () => !preview.hidden);
      doc.getElementById('confirm-overwrite').click();
      await saveInStudy(doc, edits[0].id, edits[0].vi);
      const second = await copyPart();
      checkPrompt(second, record, record.parts[1], current.srt);
      const unchanged = original.filter(({ id }) => record.parts[1].cueIds.includes(id));
      validateInStudy(page, JSON.stringify(payload(record, 2, unchanged)));
      await waitFor(doc, () => !preview.hidden);
      equal([doc.getElementById('save-translation').disabled, copy.textContent], [true, 'Copy prompt']);
    });
  }));

test('M1 job 1 schema: preserves legacy exports and rejects unknown stored versions', () =>
  withLibrary(async (library, dbName) => {
    const { episodeB } = await loadTwoEpisodes(library);
    const old = await library.createTranslationExport(VIDEO, { episodeId: episodeB });
    const record = old.translationExports.at(-1);
    equal(record.schemaVersion, undefined);
    const rawText = JSON.stringify(payload(record, 1, [line('cue-3', 'Minh (nhân vật): Chào nhé.')]));
    const inspect = (video) => inspectTranslationImport({ rawText, video, episodeId: episodeB });
    const legacy = inspect(old);
    equal([legacy.ok, legacy.previewLines[0].vi, legacy.missingCues.length], [true, 'Minh: Chào nhé.', 2]);
    const strict = (await library.createTranslationExport(VIDEO, { episodeId: episodeB, schemaVersion: 2 }))
      .translationExports.at(-1);
    const normal = await library.createTranslationExport(VIDEO, { episodeId: episodeB });
    equal(normal.translationExports.at(-1).exportId, record.exportId);
    equal(findPendingTranslationPart([strict], normal.episodes.find(({ id }) => id === episodeB), '', strict.parts[0].cueIds), undefined);
    equal(inspectTranslationImport({ rawText: JSON.stringify(payload(strict, 1, [line('cue-3')])), video: normal,
      episodeId: episodeB }).ok, false);
    await accessStoredVideo(dbName, (video) => { video.translationExports.at(-1).schemaVersion = 99; });
    expect(/schema/i.test(inspect(await library.getVideo(VIDEO)).message), 'Unsupported schema was accepted');
  }));

test('M1 job 1 strict part: extracts one complete payload, preserves labels, and validates ID order and keys', () =>
  withLibrary(async (library) => {
    const { episodeB } = await loadTwoEpisodes(library);
    const video = await library.createTranslationExport(VIDEO, { episodeId: episodeB, schemaVersion: 2 });
    const record = video.translationExports.at(-1);
    equal(record.schemaVersion, 2);
    const lines = [
      line('cue-3', '[Nhạc: mở đầu]\nBé (nhỏ): Nó bảo \\"{ok}\\" đấy.'),
      line('cue-4', '[Tiếng hô: chạy đi!]\nNgười lạ: Ừ.'),
      line('cue-5', 'Anh Ba: Cảm ơn.'),
    ];
    const profile = (color) => ({ role: 'Bạn bè', pronouns: 'xưng tớ', color });
    const data = {
      ...payload(record, 1, lines),
      characters: { 'Bé (nhỏ)': profile('#446688'), 'Anh Ba': profile('#446688'), 'Chưa gặp': profile('url(test)') },
    };
    const raw = JSON.stringify(data);
    const inspect = (rawText) => inspectTranslationImport({ rawText, video, episodeId: episodeB });
    const parsed = inspect(`Một ví dụ {"demo":{"nested":true}}.\n\`\`\`json\n${raw}\n\`\`\`\nHết.`);
    expect(parsed.ok, parsed.message);
    equal(parsed.previewLines.map(({ vi }) => vi), lines.map(({ vi }) => vi));
    const codes = parsed.characterWarnings.map(({ code }) => code);
    for (const code of ['missing-character-in-payload', 'unknown-character', 'unused-character', 'duplicate-color',
      'invalid-color', 'unconfirmed-character']) {
      expect(codes.includes(code), `Missing warning: ${code}`);
    }
    equal(parsed.characterWarnings.filter(({ code }) => code === 'unknown-character').map(({ name }) => name), ['Người lạ']);
    equal(inspect(`${raw}\n${raw}`).ok, false);
    equal(inspect(JSON.stringify({ nested: data })).ok, false);
    equal(inspect(JSON.stringify({ ...data, characters: [] })).ok, false);
    for (const field of ['__proto__', 'constructor', 'prototype']) {
      equal(inspect(raw.replace('"characters":{', `"characters":{"${field}":{},`)).ok, false);
    }
    for (const next of [[lines[1], lines[0], lines[2]], lines.slice(0, 2), [...lines, line('cue-1')],
      [lines[0], lines[0], lines[2]], [line('cue-3', ' '), ...lines.slice(1)], [line('cue-3', 4), ...lines.slice(1)]]) {
      equal(inspect(JSON.stringify({ ...data, lines: next })).ok, false);
    }
    const saved = await library.saveEpisodeTranslations(VIDEO, { episodeId: episodeB, rawText: raw });
    const repeated = inspectTranslationImport({ rawText: raw, video: saved, episodeId: episodeB });
    equal([repeated.hasChanges, repeated.characterWarnings.filter(({ code }) => code === 'duplicate-color').length],
      [false, 2]);
  }));

test('M1 job 1 strict patch: validates each part and preserves the other part', () =>
  withLibrary(async (library) => {
    const { episodeB } = await loadTwoEpisodes(library);
    const old = (await library.createTranslationExport(VIDEO, { episodeId: episodeB })).translationExports.at(-1);
    const original = ['cue-3', 'cue-4', 'cue-5'].map((id) => line(id, `${id} ${'a'.repeat(1400)}`));
    await library.saveEpisodeTranslations(VIDEO, { episodeId: episodeB, rawText: JSON.stringify(payload(old, 1, original)) });
    const options = { episodeId: episodeB, schemaVersion: 2, revisionCueIds: ['cue-5', 'cue-3'], maxChars: 3300 };
    const before = await library.createTranslationExport(VIDEO, options);
    const record = before.translationExports.at(-1);
    equal(record.parts.map(({ cueIds }) => cueIds), [['cue-3'], ['cue-5']]);
    const raw = (part, lines) => JSON.stringify({ ...payload(record, part, lines), characters: {} });
    const all = [line('cue-3', 'Bản đầu'), line('cue-5', 'Bản cuối')];
    const inspect = (rawText, video) => inspectTranslationImport({ rawText, video, episodeId: episodeB });
    equal(inspect(raw(1, all), before).ok, false);
    const first = await library.saveEpisodeTranslations(VIDEO, {
      episodeId: episodeB, rawText: raw(1, all.slice(0, 1)), allowOverwrite: true,
    });
    equal(inspect(raw(1, all.slice(0, 1)), first).ok, false);
    equal(inspect(raw(2, all.slice(1)), first).ok, true);
    const saved = await library.saveEpisodeTranslations(VIDEO, {
      episodeId: episodeB, rawText: raw(2, all.slice(1)), allowOverwrite: true,
    });
    equal(saved.translations[episodeB].lines['cue-4'], before.translations[episodeB].lines['cue-4']);
    equal(saved.srt, before.srt);
  }));

test('M1 job 1 registry: merges concurrent additions, rejects a new locked conflict, and keeps source history', () =>
  withLibrary(async (library, dbName) => {
    const { episodeB } = await loadTwoEpisodes(library);
    const seeded = await library.createTranslationExport(VIDEO, { episodeId: episodeB, schemaVersion: 2 });
    const record = seeded.translationExports.at(-1);
    const lines = [line('cue-3', 'Minh: Chào.\nLan: Chào.'), line('cue-4', 'Tiếp tục nhé.'), line('cue-5', 'Được.')];
    const profile = (role, color = '#446688') => ({ role, pronouns: 'xưng tớ', color });
    const raw = (characters, selected = lines) => JSON.stringify({ ...payload(record, 1, selected), characters });
    const save = (rawText, options = {}) => library.saveEpisodeTranslations(VIDEO, { episodeId: episodeB, rawText, ...options });
    await save(raw({}));
    const untouchedLines = (await library.getVideo(VIDEO)).translations[episodeB].lines;
    const minh = raw({ Minh: profile('Bạn cùng lớp', 'url(test)') });
    const lan = raw({ Lan: profile('Bạn cùng lớp', '#667788') });
    await Promise.all([save(minh), save(lan)]);
    const current = await library.getVideo(VIDEO);
    const registry = current.translations[episodeB].characterRegistry;
    equal(Object.keys(registry).sort(), ['Lan', 'Minh']);
    equal([registry.Minh.color, registry.Minh.confirmed], ['#D1D5DB', false]);
    equal(current.translations[episodeB].lines, untouchedLines);
    equal(await save(minh), current);

    const changed = raw({ Minh: profile('Anh trai') }, [line('cue-3', 'Minh: Câu sửa.'), ...lines.slice(1)]);
    const preview = inspectTranslationImport({ rawText: changed, video: current, episodeId: episodeB });
    expect(preview.ok, preview.message);
    await accessStoredVideo(dbName, (video) => {
      const minh = video.translations[episodeB].characterRegistry.Minh;
      minh.locks.role = true;
      minh.confirmed = true;
    });
    const locked = await library.getVideo(VIDEO);
    await rejects(() => save(changed, {
      allowOverwrite: true, reviewedConflicts: preview.conflicts, reviewedCharacterConflicts: preview.characterConflicts,
    }), /hồ sơ nhân vật.*kiểm tra lại/i);
    equal(await library.getVideo(VIDEO), locked);
    const reviewed = inspectTranslationImport({ rawText: changed, video: locked, episodeId: episodeB });
    const saved = await save(changed, {
      allowOverwrite: true, reviewedConflicts: reviewed.conflicts, reviewedCharacterConflicts: reviewed.characterConflicts,
    });
    equal(saved.translations[episodeB].characterRegistry.Minh.role, 'Bạn cùng lớp');
    equal(saved.translations[episodeB].characterRegistry.Lan, registry.Lan);
    const source = makeSrt(ENGLISH.map((text, index) => index === 3 ? `Đổi nguồn: ${text}` : text));
    const migrated = await library.saveVideoSrt(VIDEO, parseSrt(source));
    equal(migrated.translations[episodeB].characterRegistry, saved.translations[episodeB].characterRegistry);
    equal(migrated.translations[episodeB].characterSourceChanged, true);
    const afterMigration = await library.createTranslationExport(VIDEO, { episodeId: episodeB, schemaVersion: 2 });
    const newRecord = afterMigration.translationExports.at(-1);
    const newJson = JSON.stringify({ ...payload(newRecord, 1, lines), characters: {} });
    const newPreview = inspectTranslationImport({ rawText: newJson, video: afterMigration, episodeId: episodeB });
    expect(newPreview.characterWarnings.some(({ code }) => code === 'character-source-changed'), 'Missing source review warning');
    const narrowed = await library.saveEpisode(VIDEO, { id: episodeB, ...B, endCueId: 'cue-4' });
    equal(narrowed.translations[episodeB].characterRegistry, saved.translations[episodeB].characterRegistry);
    const rejected = inspectTranslationImport({ rawText: newJson, video: narrowed, episodeId: episodeB });
    expect(!rejected.ok && /phạm vi tập đã thay đổi/i.test(rejected.message), 'Old strict export used after changing range');
  }));

test('M1 job 1 fix: normalizes safe part strings only for Strict and keeps Legacy partial import', () =>
  withLibrary(async (library) => {
    const { episodeB } = await loadTwoEpisodes(library);
    const old = (await library.createTranslationExport(VIDEO, { episodeId: episodeB })).translationExports.at(-1);
    const video = await library.createTranslationExport(VIDEO, { episodeId: episodeB, schemaVersion: 2 });
    const strict = video.translationExports.at(-1);
    const lines = ['cue-3', 'cue-4', 'cue-5'].map((id) => line(id));
    const inspect = (data) => inspectTranslationImport({ rawText: JSON.stringify(data), video, episodeId: episodeB });
    const strictResult = inspect({ ...payload(strict, '1', lines), characters: {} });
    equal([strictResult.ok, strictResult.part], [true, 1]);
    for (const part of [true, '', ' ', '1\n', '-1', '1.0', '1e0', '0', '2', '9007199254740992', -1, 1.5]) {
      equal(inspect({ ...payload(strict, part, lines), characters: {} }).ok, false);
    }
    equal(inspect(payload(old, '1', lines.slice(0, 1))).ok, false);
    const rawText = JSON.stringify(payload(old, 1, lines.slice(0, 1)));
    const partial = inspect(JSON.parse(rawText));
    equal([partial.ok, partial.qualitySummary.receivedCount, partial.qualitySummary.missingCount], [true, 1, 2]);
    const saved = await library.saveEpisodeTranslations(VIDEO, { rawText, episodeId: episodeB });
    equal(Object.keys(saved.translations[episodeB].lines), ['cue-3']);
  }));

test('M1 job 1 fix: reports payload keys and quality counts while preserving existing character profiles', () =>
  withLibrary(async (library, dbName) => {
    const { episodeB } = await loadTwoEpisodes(library);
    const seeded = await library.createTranslationExport(VIDEO, { episodeId: episodeB, schemaVersion: 2 });
    const record = seeded.translationExports.at(-1);
    const lines = [line('cue-3', 'Minh: Chào.\nNgười lạ: Ừ.'), line('cue-4', 'Lan: Chào.'), line('cue-5', 'Được.')];
    const profile = (role, pronouns, color) => ({ role, pronouns, color });
    const old = profile('Bạn học', 'xưng tớ', '#D1D5DB');
    const data = (characters, rows = lines) => JSON.stringify({ ...payload(record, 1, rows), characters });
    const save = (rawText) => library.saveEpisodeTranslations(VIDEO, { rawText, episodeId: episodeB });
    const seed = await save(data({ Minh: old }));
    const inspect = (rawText, video = seed) => inspectTranslationImport({ rawText, video, episodeId: episodeB });
    const proposed = profile('Anh trai', 'xưng anh', '#112233');
    const update = data({ Minh: proposed });
    const conservative = inspect(update);
    equal([conservative.ok, conservative.hasChanges, conservative.characterRegistry.Minh.role,
      conservative.characterRegistry.Minh.pronouns], [true, false, old.role, old.pronouns]);
    equal(conservative.characterConflicts.map(({ field }) => field), ['role', 'pronouns']);
    equal(await save(update), seed);

    const next = data({ Lan: profile('Bạn', 'xưng tớ', 'bad'), Dư: old });
    const result = inspect(next);
    equal(result.characterWarnings.filter(({ code }) => code === 'missing-character-in-payload').map(({ name }) => name),
      ['Minh', 'Người lạ']);
    equal(result.characterWarnings.filter(({ code }) => code === 'unknown-character').map(({ name }) => name), ['Người lạ']);
    equal(result.characterRegistry.Minh, seed.translations[episodeB].characterRegistry.Minh);
    equal(result.qualitySummary, { expectedCount: 3, receivedCount: 3, missingCount: 0, characterCount: 2,
      newCharacterCount: 1, missingCharacterKeyCount: 2, unusedCharacterCount: 1, duplicateColorCount: 2,
      invalidColorCount: 1, characterConflictCount: 0, warningCount: 8 });

    await accessStoredVideo(dbName, (video) => {
      video.translations[episodeB].characterRegistry.Minh.locks = { color: true, pronouns: true };
    });
    const locked = await library.getVideo(VIDEO);
    const reviewed = inspect(update, locked);
    equal(reviewed.characterConflicts.filter(({ code }) => code === 'locked-field').map(({ field }) => field),
      ['pronouns', 'color']);
    equal(reviewed.qualitySummary.characterConflictCount, 3);
    equal(await save(update), locked);
    await rejects(() => save(data({ Minh: proposed }, [line('cue-3', 'Minh: Đã sửa.')])), /chưa đủ/i);
    equal(await library.getVideo(VIDEO), locked);
  }));

test('M1 job 1 fix: an independent JSON fence survives unbalanced prose and ambiguous input is rejected', () =>
  withLibrary(async (library) => {
    const { episodeB } = await loadTwoEpisodes(library);
    const video = await library.createTranslationExport(VIDEO, { episodeId: episodeB, schemaVersion: 2 });
    const record = video.translationExports.at(-1);
    const lines = ['cue-3', 'cue-4', 'cue-5'].map((id) => line(id, 'Nội dung có dấu ngoặc [và ngoặc {kép}]'));
    const raw = JSON.stringify({ ...payload(record, 1, lines), characters: {} });
    const fence = (body) => `~~~json\n${body}\n~~~`;
    const inspect = (rawText) => inspectTranslationImport({ rawText, video, episodeId: episodeB });
    expect(inspect(`Kết quả (ghi chú [chưa hoàn tất\n${fence(raw)}`).ok, 'Independent JSON fence was lost');
    equal(inspect(`Ghi chú [chưa đóng\n${raw}`).ok, false);
    equal(inspect(`Ghi chú\n${fence(`{"wrapper":${raw}}`)}`).ok, false);
    equal(inspect(`Ghi chú\n${fence(`{"wrapper":${raw}`)}`).ok, false);
    const ambiguous = inspect(`${fence(raw)}\nMột kết quả khác\n${raw}`);
    expect(!ambiguous.ok && ambiguous.message.includes('nhiều khối JSON'), 'Multiple payloads must be rejected');
    equal(inspect(`${fence(raw)}\n${fence(raw)}`).ok, false);
    equal(inspect(`{"wrapper":\n${fence(raw)}`).ok, false);
  }));

test('Elis simple prompt: copies a complete episode with more than 25 short cues from the default settings', () =>
  withStudy(async ({ library, open, clipboard }) => {
    const source = ENGLISH.slice(0, 2).concat(Array.from({ length: 31 }, (_, i) => `Line ${i + 1} in this episode.`));
    const { episodeB } = await loadTwoEpisodes(library, makeSrt(source), { ...B, endCueId: 'cue-33' });
    await open(async (page) => {
      const doc = page.document;
      const byId = (id) => doc.getElementById(id);
      const copy = byId('copy-translation-prompt');
      await waitFor(doc, () => !copy.disabled);
      const advanced = byId('translation-advanced');
      expect(advanced && !advanced.open, 'Advanced settings must be closed initially');
      const controls = ['translation-mode', 'translation-preset', 'translation-char-limit'].map(byId);
      expect(controls.every((control) => advanced.contains(control)), 'Prompt options belong in Advanced settings');
      equal(controls.map(({ value }) => value), ['1.2.1', 'all', '24000']);
      copy.click();
      await waitFor(doc, () => clipboard.writes.length === 1);
      const record = (await library.getVideo(VIDEO)).translationExports.at(-1);
      equal([record.schemaVersion, record.promptVersion, record.episodeId, record.maxChars, record.parts.length],
        [2, '1.2.1', episodeB, 24000, 1]);
      equal(record.parts[0].cueIds, Array.from({ length: 31 }, (_, i) => `cue-${i + 3}`));
      for (const cue of source.slice(2)) expect(clipboard.writes[0].includes(cue), `Source cue was lost: ${cue}`);
      expect(clipboard.writes[0].length <= 24000, 'Whole prompt exceeded its character limit');
    });
  }));

test('Elis simple prompt: waits for permission to split and continues the approved export', () =>
  withStudy(async ({ library, open, clipboard }) => {
    const source = ENGLISH.map((text, i) => i < 2 ? text : `${text} ${'x'.repeat(6200)}`);
    const { episodeB } = await loadTwoEpisodes(library, makeSrt(source));
    await open(async (page) => {
      const doc = page.document;
      const byId = (id) => doc.getElementById(id);
      const copy = byId('copy-translation-prompt');
      await waitFor(doc, () => !copy.disabled);
      copy.click();
      await waitFor(doc, () => byId('translation-overflow') && !byId('translation-overflow').hidden);
      equal(clipboard.writes.length, 0);
      equal((await library.getVideo(VIDEO)).translationExports ?? [], []);
      byId('split-translation-prompt').click();
      await waitFor(doc, () => clipboard.writes.length === 1);
      const record = (await library.getVideo(VIDEO)).translationExports.at(-1);
      expect(record.parts.length > 1, 'The user-approved split must produce multiple parts');
      equal(record.parts.flatMap(({ cueIds }) => cueIds), ['cue-3', 'cue-4', 'cue-5']);
      expect(byId('translation-overflow').hidden, 'Prompt succeeded but the overflow actions are still visible');
      copy.click();
      await waitFor(doc, () => clipboard.writes.length === 2);
      equal(clipboard.writes[1], clipboard.writes[0]);
      const first = record.parts[0].cueIds;
      const preview = validateInStudy(page, JSON.stringify({ ...payload(record, 1, first.map((id) => line(id))),
        characters: {} }));
      await waitFor(doc, () => !preview.hidden);
      await saveInStudy(doc, first[0], line(first[0]).vi);
      copy.click();
      await waitFor(doc, () => clipboard.writes.length === 3);
      const latest = (await library.getVideo(VIDEO)).translationExports;
      equal(latest.map(({ exportId }) => exportId), [record.exportId]);
      expect(clipboard.writes[2].includes(record.exportId) && clipboard.writes[2].includes('Phần 2/'),
        'Following part must use the approved export');
    });
  }));

test('Elis simple prompt: increasing the limit retries the whole episode without splitting', () =>
  withStudy(async ({ library, open, clipboard }) => {
    const source = ENGLISH.map((text, i) => i < 2 ? text : `${text} ${'y'.repeat(6200)}`);
    await loadTwoEpisodes(library, makeSrt(source));
    await open(async (page) => {
      const doc = page.document;
      const byId = (id) => doc.getElementById(id);
      const copy = byId('copy-translation-prompt');
      await waitFor(doc, () => !copy.disabled);
      copy.click();
      await waitFor(doc, () => byId('translation-overflow') && !byId('translation-overflow').hidden);
      equal(clipboard.writes.length, 0);
      byId('increase-translation-limit').click();
      await waitFor(doc, () => clipboard.writes.length === 1);
      const records = (await library.getVideo(VIDEO)).translationExports;
      equal(records.length, 1);
      const [record] = records;
      expect(record.maxChars > 24000, 'The retry did not raise the character limit');
      equal([Number(byId('translation-char-limit').value), byId('translation-preset').value], [record.maxChars, 'all']);
      equal(record.parts.map(({ cueIds }) => cueIds), [['cue-3', 'cue-4', 'cue-5']]);
      for (const cue of source.slice(2)) expect(clipboard.writes[0].includes(cue), 'The retry truncated a source cue');
    });
  }));

test('Elis job 2 study: creates Strict parts from the v1.2.1 preset and preserves the Legacy option', () =>
  withStudy(async ({ library, open, clipboard }) => {
    const { episodeB } = await loadTwoEpisodes(library);
    await open(async (page) => {
      const doc = page.document;
      const byId = (id) => doc.getElementById(id);
      const copy = byId('copy-translation-prompt');
      await waitFor(doc, () => !copy.disabled);
      const choose = (id, value) => {
        const field = byId(id);
        field.value = value;
        field.dispatchEvent(new page.Event('change', { bubbles: true }));
      };
      choose('translation-mode', '1.2.1');
      choose('translation-preset', 'custom');
      choose('translation-char-limit', '12000');
      byId('translation-custom-count').value = '2';
      copy.click();
      await waitFor(doc, () => clipboard.writes.length === 1);
      const record = (await library.getVideo(VIDEO)).translationExports.at(-1);
      equal([record.schemaVersion, record.promptVersion, record.parts.map(({ cueIds }) => cueIds)],
        [2, '1.2.1', [['cue-3', 'cue-4'], ['cue-5']]]);
      const first = clipboard.writes[0];
      for (const value of ['# VAI TRÒ', `https://www.youtube.com/watch?v=${VIDEO}`, 'cue-3, cue-4',
        '# NGỮ CẢNH PHẦN SAU', 'characters']) expect(first.includes(value), `Missing prompt value: ${value}`);
      expect(first.length <= DEFAULT_PROMPT_CHAR_LIMIT, 'Prompt exceeded the character limit');
      const lines = [line('cue-3', 'Minh: Chào.'), line('cue-4', 'Tiếp nhé.')];
      const characters = { Minh: { role: 'Bạn học', pronouns: 'xưng tớ', color: '#38BDF8' } };
      const raw = JSON.stringify({ ...payload(record, 1, lines), characters });
      const preview = validateInStudy(page, raw);
      await waitFor(doc, () => !preview.hidden);
      expect(byId('translation-quality').textContent.includes('2/2'), 'Quality summary is missing');
      await saveInStudy(doc, 'cue-3', lines[0].vi);
      copy.click();
      await waitFor(doc, () => clipboard.writes.length === 2);
      expect(clipboard.writes[1].includes(record.exportId) && clipboard.writes[1].includes('Bạn học'),
        'Following part must use the same export and current characters');
      choose('translation-mode', '');
      copy.click();
      await waitFor(doc, () => clipboard.writes.length === 3);
      const legacy = (await library.getVideo(VIDEO)).translationExports.at(-1);
      equal([legacy.schemaVersion, legacy.episodeId], [undefined, episodeB]);
    });
  }));

test('Elis job 3 study: colors only canonical names and confirmed aliases while preserving subtitle text', () =>
  withStudy(async ({ library, dbName, open }) => {
    const { parseSubtitleTurns } = await import('../src/translation/subtitle-turns.js');
    const { episodeB } = await loadTwoEpisodes(library);
    const video = await library.createTranslationExport(VIDEO, { episodeId: episodeB, schemaVersion: 2 });
    const record = video.translationExports.at(-1);
    const dangerous = 'Minh: <em>Giữ nguyên chữ</em>\n[Nhạc: đoạn mở đầu]\nNối tiếp.\nBạn M: Ừ.';
    const lines = [line('cue-3', dangerous), line('cue-4', 'Cue mới'), line('cue-5', 'Được.')];
    const chars = { Minh: { role: 'Bạn', pronouns: 'tớ', color: '#38BDF8' } };
    const rawText = JSON.stringify({ ...payload(record, 1, lines), characters: chars });
    await library.saveEpisodeTranslations(VIDEO, { episodeId: episodeB, rawText });
    await accessStoredVideo(dbName, (stored) => {
      Object.assign(stored.translations[episodeB].characterRegistry.Minh, { confirmed: true, aliases: ['Bạn M'] });
    });
    const registry = (await library.getVideo(VIDEO)).translations[episodeB].characterRegistry;
    equal(parseSubtitleTurns(dangerous, registry).map(({ kind, speaker }) => [kind, speaker ?? null]),
      [['speech', 'Minh'], ['sfx', null], ['continuation', 'Minh'], ['speech', 'Minh']]);
    equal(parseSubtitleTurns('Cue mới', registry)[0].speaker, undefined);
    await open(async (page) => {
      const doc = page.document;
      const subtitle = () => doc.querySelector('#cue-list [data-cue-id="cue-3"] .cue-translation');
      await waitFor(doc, subtitle);
      const value = subtitle();
      equal(value.textContent, dangerous);
      equal([...value.querySelectorAll('.subtitle-speaker')].map((node) => node.textContent), ['Minh', 'Bạn M']);
      equal(value.querySelector('em'), null);
      const preview = validateInStudy(page, rawText);
      await waitFor(doc, () => !preview.hidden);
      equal([...preview.querySelectorAll('#translation-preview-lines .subtitle-speaker')].map((node) => node.textContent),
        ['Minh', 'Bạn M']);
    });
  }));

test('Elis job 4 storage: protects locks, rewrites only speaker labels on merge, and undoes on the same source', () =>
  withLibrary(async (library) => {
    const { episodeB } = await loadTwoEpisodes(library);
    const seeded = await library.createTranslationExport(VIDEO, { episodeId: episodeB, schemaVersion: 2 });
    const record = seeded.translationExports.at(-1);
    const lines = [line('cue-3', 'Lan: Nhắc Lan và Minh.\n[Nhạc: Lan]\nMinh: Ừ.'), line('cue-4'), line('cue-5')];
    const profile = { role: 'Bạn', pronouns: 'xưng tớ', color: '#38BDF8' };
    const initial = await library.saveEpisodeTranslations(VIDEO, { episodeId: episodeB,
      rawText: JSON.stringify({ ...payload(record, 1, lines), characters: { Lan: profile, Minh: profile } }) });
    const scope = (video) => {
      const ep = video.episodes.find(({ id }) => id === episodeB);
      return { episodeId: episodeB, srtVersion: ep.srtVersion, startCueId: ep.startCueId, endCueId: ep.endCueId,
        expectedUpdatedAt: video.translations[episodeB].updatedAt };
    };
    const registry = (video) => video.translations[episodeB].characterRegistry;
    const locked = await library.saveCharacterProfile(VIDEO, scope(initial), {
      name: 'Lan', previousName: 'Lan', profile: { ...registry(initial).Lan, confirmed: true, aliases: ['Bạn L'], locks: { role: true } },
    });
    await rejects(() => library.acceptCharacterProposal(VIDEO, scope(locked),
      { name: 'Lan', field: 'role', current: 'Bạn', proposed: 'Chị', code: 'locked-field' }), /khóa/i);
    await rejects(() => library.mergeCharacterProfiles(VIDEO, scope(initial), { from: 'Lan', to: 'Minh' }), /đã thay đổi/i);
    const merged = await library.mergeCharacterProfiles(VIDEO, scope(locked), { from: 'Lan', to: 'Minh' });
    equal(Object.keys(registry(merged)), ['Minh']);
    equal(registry(merged).Minh.aliases, ['Lan', 'Bạn L']);
    equal(registry(merged).Minh.locks.role, true);
    equal(merged.translations[episodeB].lines['cue-3'].vi, 'Minh: Nhắc Lan và Minh.\n[Nhạc: Lan]\nMinh: Ừ.');
    const undone = await library.undoEpisodeEdit(VIDEO, scope(merged));
    equal(registry(undone), registry(locked));
    equal(undone.translations[episodeB].lines['cue-3'].vi, lines[0].vi);
    equal(undone.srt, initial.srt);
  }));

test('Elis job 4 study: saves a new character and exposes contrast and undo in a narrow layout', () =>
  withStudy(async ({ library, open }) => {
    const { episodeB } = await loadTwoEpisodes(library);
    const { characterContrast, inspectCharacterColor } = await import('../src/translation/character-colors.js');
    equal(characterContrast('#000000', '#FFFFFF'), 21);
    const color = inspectCharacterColor('#111111', { Minh: { color: '#121212' } }, { background: '#000000' });
    expect(color.valid && color.nearby.length === 1 && color.contrast < 4.5, 'Expected color warnings');
    await open(async (page) => {
      const doc = page.document;
      const choose = () => doc.getElementById('character-select');
      await waitFor(doc, choose);
      doc.getElementById('character-card').open = true;
      setText(page, 'character-name', 'Linh');
      setText(page, 'character-role', 'Bạn học');
      setText(page, 'character-color', '#2878A8');
      doc.getElementById('character-save').click();
      await waitFor(doc, () => [...choose().options].some(({ value }) => value === 'Linh'));
      const stored = (await library.getVideo(VIDEO)).translations[episodeB];
      equal(stored.characterRegistry.Linh.role, 'Bạn học');
      expect(doc.documentElement.scrollWidth <= doc.documentElement.clientWidth,
        'Character manager overflows the narrow page');
      doc.getElementById('character-undo').click();
      await waitFor(doc, () => ![...choose().options].some(({ value }) => value === 'Linh'));
    }, { width: 360, scheme: 'dark' });
  }));

test('Elis job 5: edits a turn, restores its original, and keeps the source and other cues', () =>
  withStudy(async ({ library, open }) => {
    const { episodeB } = await loadTwoEpisodes(library);
    const seeded = await library.createTranslationExport(VIDEO, { episodeId: episodeB, schemaVersion: 2 });
    const record = seeded.translationExports.at(-1);
    const lines = [line('cue-3', 'Minh: Chào.\n[Tiếng gõ]\nMinh: Đi nào.'), line('cue-4', 'Chưa rõ: Ừ.'), line('cue-5', 'Được.')];
    const profile = { role: 'Bạn', pronouns: 'tớ', color: '#38BDF8' };
    const saved = await library.saveEpisodeTranslations(VIDEO, { episodeId: episodeB, rawText: JSON.stringify({
      ...payload(record, 1, lines), characters: { Minh: profile, 'Chưa rõ': profile },
    }) });
    await open(async (page) => {
      const doc = page.document;
      const edit = () => doc.querySelector('#cue-list [data-cue-id="cue-3"] [data-edit-cue]');
      await waitFor(doc, edit);
      const quality = doc.getElementById('episode-quality');
      expect(quality.textContent.includes('unknown-speaker'), 'Quality summary should report unknown speakers');
      const jump = quality.querySelector('[data-go-cue="cue-3"]');
      expect(jump, 'Quality warning should link to its cue');
      jump.click();
      equal(doc.activeElement.dataset.cueId, 'cue-3');
      edit().click();
      const dialog = doc.getElementById('quick-edit-dialog');
      equal(dialog.open, true);
      const text = setText(page, 'quick-edit-text', 'Minh: Chào bạn.');
      const splitAt = text.value.indexOf(' bạn');
      text.setSelectionRange(splitAt, splitAt);
      doc.getElementById('quick-edit-split').click();
      equal(text.value, 'Minh: Chào\n bạn.');
      doc.getElementById('quick-edit-merge').click();
      equal(text.value, 'Minh: Chào bạn.');
      doc.getElementById('quick-edit-save').click();
      await waitFor(doc, () => !dialog.open && cueTranslation(doc, 'cue-3') === 'Minh: Chào bạn.');
      edit().click();
      doc.getElementById('quick-edit-restore').click();
      await waitFor(doc, () => cueTranslation(doc, 'cue-3') === lines[0].vi);
      const current = await library.getVideo(VIDEO);
      equal(current.srt, saved.srt);
      equal(current.translations[episodeB].lines['cue-4'], saved.translations[episodeB].lines['cue-4']);
    });
  }));

test('Elis job 6: exports subtitles and restores a backup without replacing mismatched source or locked fields', () =>
  withLibrary(async (library) => {
    const { buildEpisodeBackup } = await import('../src/storage/episode-backup.js');
    const { buildVietnameseSrt, buildVietnameseAss } = await import('../src/subtitles/export.js');
    const { episodeB } = await loadTwoEpisodes(library);
    const seeded = await library.createTranslationExport(VIDEO, { episodeId: episodeB, schemaVersion: 2 });
    const record = seeded.translationExports.at(-1);
    const profile = { role: 'Bạn', pronouns: 'tớ', color: '#38BDF8' };
    const lines = [line('cue-3', 'Minh: <img> {\\pos(0,0)}\n[Nhạc: mở đầu]'), line('cue-4', 'Chào.'), line('cue-5', 'Được.')];
    const translated = await library.saveEpisodeTranslations(VIDEO, { episodeId: episodeB, rawText: JSON.stringify({
      ...payload(record, 1, lines), characters: { Minh: profile },
    }) });
    const ep = translated.episodes.find(({ id }) => id === episodeB);
    const current = translated.translations[episodeB];
    const cues = translated.srt.cues.slice(2);
    const plain = buildVietnameseSrt(cues, current.lines, current.characterRegistry);
    const colored = buildVietnameseSrt(cues, current.lines, current.characterRegistry, { colored: true });
    const ass = buildVietnameseAss(cues, current.lines, current.characterRegistry);
    expect(plain.includes(formatTime(cues[0].startMs).replace('.', ',')) && plain.includes('[Nhạc: mở đầu]'),
      'SRT must keep timing and sound effects');
    expect(!plain.includes('<font') && colored.includes('<font') && !colored.includes('<img>'), 'Invalid SRT markup');
    expect(ass.includes('F8BD38') && !ass.includes('{\\pos') && ass.includes('\\N'), 'Unsafe ASS markup or color');

    const rawText = buildEpisodeBackup(translated, episodeB);
    const scope = { episodeId: episodeB, srtVersion: ep.srtVersion, startCueId: ep.startCueId, endCueId: ep.endCueId,
      expectedUpdatedAt: current.updatedAt };
    const changed = await library.saveCharacterProfile(VIDEO, scope, {
      name: 'Minh', previousName: 'Minh',
      profile: { ...current.characterRegistry.Minh, color: '#224466', locks: { color: true } },
    });
    const restored = await library.restoreEpisodeBackup(VIDEO, rawText, {
      overwrite: true, expectedUpdatedAt: changed.translations[episodeB].updatedAt,
    });
    equal(restored.translations[episodeB].characterRegistry.Minh.color, '#224466');
    equal(restored.translations[episodeB].characterRegistry.Minh.locks.color, true);
    const tampered = JSON.parse(rawText);
    tampered.srt.cues[2].text = 'Nguồn khác';
    await rejects(() => library.restoreEpisodeBackup(VIDEO, JSON.stringify(tampered)), /nguồn|phụ đề/i);
    equal(await library.getVideo(VIDEO), restored);
    await withLibrary(async (freshLibrary) => {
      await freshLibrary.upsertVideo(VIDEO);
      const fresh = await freshLibrary.restoreEpisodeBackup(VIDEO, rawText);
      equal(fresh.srt, translated.srt);
      equal(fresh.translations[episodeB].lines['cue-3'].vi, lines[0].vi);
      equal(fresh.translations[episodeB].characterRegistry, current.characterRegistry);
      const legacy = await freshLibrary.restoreEpisodeBackup(VIDEO, JSON.stringify({ ...translated,
        translations: { [episodeB]: { ...current, characterRegistry: undefined } },
      }));
      equal(legacy.translations[episodeB].characterRegistry, fresh.translations[episodeB].characterRegistry);
    });
  }));

test('Elis job 6 study: downloads backup and restores pasted JSON in a narrow layout', () =>
  withStudy(async ({ library, dbName, open }) => {
    const { buildEpisodeBackup } = await import('../src/storage/episode-backup.js');
    const { episodeB } = await loadTwoEpisodes(library);
    const video = await library.createTranslationExport(VIDEO, { episodeId: episodeB });
    const record = video.translationExports.at(-1);
    const saved = await library.saveEpisodeTranslations(VIDEO, { episodeId: episodeB,
      rawText: JSON.stringify(payload(record, 1, [line('cue-3', 'Câu khôi phục.'), line('cue-4')])) });
    const backupText = buildEpisodeBackup(saved, episodeB);
    await accessStoredVideo(dbName, (stored) => { delete stored.translations[episodeB].lines['cue-3']; });
    await open(async (page) => {
      const doc = page.document;
      const byId = (id) => doc.getElementById(id);
      await waitFor(doc, () => !byId('export-backup').disabled);
      byId('episode-export').open = true;
      const downloads = [];
      const objects = new Map();
      page.URL.createObjectURL = (blob) => {
        const url = `blob:fixture/${objects.size + 1}`;
        objects.set(url, blob);
        return url;
      };
      page.HTMLAnchorElement.prototype.click = function () { downloads.push({ filename: this.download, blob: objects.get(this.href) }); };
      byId('export-backup').click();
      equal(downloads[0].filename, `Elis-${VIDEO}-${episodeB}.json`);
      const downloaded = JSON.parse(await downloads[0].blob.text());
      equal(downloaded.episode.id, episodeB);
      setText(page, 'restore-backup-text', backupText);
      byId('restore-backup').click();
      await waitFor(doc, () => cueTranslation(doc, 'cue-3') === 'Câu khôi phục.' && !byId('backup-status').hidden);
      expect(doc.documentElement.scrollWidth <= doc.documentElement.clientWidth, 'Backup controls overflow the page');
    }, { width: 360, scheme: 'light' });
  }));

test('Elis release prompt: preserves locked registry data in Part and Patch and measures omitted context', async () => {
  const { planV121Prompt } = await import('../src/translation/prompt-v121.js');
  const cues = parseSrt(SRT).cues.slice(2);
  const base = { exportId: 'exp-01', episodeId: 'ep-2', episodeTitle: 'Tập', part: 2, totalParts: 3, cues };
  const minh = { role: 'Anh trai của Lan', pronouns: 'Với Lan, xưng anh, gọi em.', color: '#38BDF8',
    confirmed: true, aliases: ['Anh Minh'], locks: { pronouns: true } };
  const registry = { Minh: minh, 'Người thử': { ...minh, confirmed: false, aliases: ['Tên chưa xác nhận'], locks: {} } };
  const context = Array.from({ length: 10 }, (_, i) => ({
    side: i < 5 ? 'trước' : 'sau',
    text: `${i} ${'c'.repeat(1000)}`,
    vi: 'b'.repeat(300),
  }));
  for (const revisionLines of [undefined, { 'cue-3': { vi: 'Minh: Câu đã lưu.' } }]) {
    const result = planV121Prompt({ ...base, context, revisionLines, characterRegistry: registry, characterSourceChanged: true,
      maxChars: DEFAULT_PROMPT_CHAR_LIMIT });
    for (const fragment of ['Với Lan, xưng anh, gọi em.', 'Anh Minh', 'đã khóa', 'xưng hô', 'nguồn mới']) {
      expect(result.text.includes(fragment), `Missing reference detail: ${fragment}`);
    }
    expect(!result.text.includes('Tên chưa xác nhận'), 'Unconfirmed alias must not become a reference');
    expect(result.text.length <= DEFAULT_PROMPT_CHAR_LIMIT && result.contextIncluded < result.contextAvailable,
      'Context must be bounded and measured');
    expect(result.text.includes(cues.at(-1).text), 'Target cues must not be truncated');
  }
  for (const count of [5, 15, 30]) {
    const entries = Object.fromEntries(Array.from({ length: count }, (_, i) => [`Người ${i + 1}`, {
      ...minh, role: minh.role + 'a'.repeat(140), aliases: [],
    }]));
    const plan = planV121Prompt({ ...base, characterRegistry: entries, maxChars: 24000 });
    equal([plan.profilesAvailable, plan.profilesIncluded], [count, count]);
    expect(plan.text.length <= 24000, 'Large registry exceeds the limit');
  }
  const optional = Object.fromEntries(Array.from({ length: 30 }, (_, i) => [`Người ${i + 1}`, {
    ...minh, confirmed: false, locks: {}, aliases: [], role: 'd'.repeat(150),
  }]));
  const limited = planV121Prompt({ ...base, context, characterRegistry: { Minh: minh, ...optional }, maxChars: 12000 });
  expect(limited.profilesIncluded < limited.profilesAvailable && limited.text.includes('Anh Minh'),
    'Optional entries may be omitted, but locked or confirmed entries must remain');
});

test('Elis release study: rebuilds a budget-limited export after registry growth without changing the old export', () =>
  withStudy(async ({ library, dbName, open, clipboard }) => {
    const source = makeSrt(ENGLISH.map((text, i) => i < 2 ? text : `${text} ${'x'.repeat(1400)}`));
    const { episodeB } = await loadTwoEpisodes(library, source);
    await open(async (page) => {
      const doc = page.document;
      const byId = (id) => doc.getElementById(id);
      await waitFor(doc, () => !byId('copy-translation-prompt').disabled);
      const choose = (id, value) => {
        const input = byId(id);
        input.value = value;
        input.dispatchEvent(new page.Event('change', { bubbles: true }));
      };
      choose('translation-mode', '1.2.1');
      choose('translation-preset', 'all');
      choose('translation-char-limit', '12000');
      byId('copy-translation-prompt').click();
      await waitFor(doc, () => !byId('translation-overflow').hidden);
      equal(clipboard.writes.length, 0);
      byId('split-translation-prompt').click();
      await waitFor(doc, () => clipboard.writes.length === 1);
      expect(/split.*parts/i.test(byId('translation-budget-status').textContent), 'Whole-episode split must explain its reason');
      const initial = (await library.getVideo(VIDEO)).translationExports.at(-1);
      const first = initial.parts[0];
      expect(initial.parts.length > 1, 'Long cues should require more than one part');
      const raw = JSON.stringify({ ...payload(initial, 1, first.cueIds.map((id) => line(id))), characters: {} });
      const preview = validateInStudy(page, raw);
      await waitFor(doc, () => !preview.hidden);
      await saveInStudy(doc, first.cueIds[0], line(first.cueIds[0]).vi);
      await accessStoredVideo(dbName, (stored) => {
        stored.translations[episodeB].characterRegistry = {
          Minh: { role: 'r'.repeat(3800), pronouns: 'Với Lan, xưng anh, gọi em.', color: '#38BDF8',
            confirmed: true, aliases: [], locks: { role: true, pronouns: true } },
        };
      });
      byId('copy-translation-prompt').click();
      await waitFor(doc, () => !byId('translation-overflow').hidden);
      equal(clipboard.writes.length, 1);
      expect(byId('translation-overflow-message').textContent.includes('vượt giới hạn')
        && !byId('increase-translation-limit').disabled, 'Oversized protected data must offer reconfiguration');
      choose('translation-char-limit', '24000');
      byId('rebuild-translation-prompt').click();
      await waitFor(doc, () => clipboard.writes.length === 2);
      const latest = await library.getVideo(VIDEO);
      const rebuilt = latest.translationExports.at(-1);
      expect(rebuilt.exportId !== initial.exportId && rebuilt.maxChars === 24000, 'Rebuild must create a new bounded export');
      equal(rebuilt.parts.flatMap(({ cueIds }) => cueIds), initial.parts.slice(1).flatMap(({ cueIds }) => cueIds));
      equal(latest.translationExports.find(({ exportId }) => exportId === initial.exportId), initial);
      expect(clipboard.writes[1].includes('Với Lan, xưng anh, gọi em.'), 'New registry should be copied');
      equal(inspectTranslationImport({ rawText: raw, video: latest, episodeId: episodeB }).ok, true);
      choose('translation-preset', 'custom');
      choose('translation-custom-count', '1');
      byId('rebuild-translation-prompt').click();
      await waitFor(doc, () => clipboard.writes.length === 3);
      const preset = (await library.getVideo(VIDEO)).translationExports.at(-1);
      expect(preset.exportId !== rebuilt.exportId && preset.maxCues === 1, 'Preset changes must produce a new export');
      expect(preset.parts.every(({ cueIds }) => cueIds.length === 1), 'Custom preset was not applied');
    });
  }));

test('Elis release cleaner: rejects a second payload hidden in unbalanced prose after a fence', () =>
  withLibrary(async (library) => {
    const { episodeB } = await loadTwoEpisodes(library);
    const video = await library.createTranslationExport(VIDEO, { episodeId: episodeB, schemaVersion: 2 });
    const record = video.translationExports.at(-1);
    const raw = JSON.stringify({ ...payload(record, 1, ['cue-3', 'cue-4', 'cue-5'].map((id) => line(id))),
      characters: {} });
    const inspect = (rawText) => inspectTranslationImport({ rawText, video, episodeId: episodeB });
    equal(inspect(`~~~json\n${raw}\n~~~\nGhi chú [đang mở\n${raw}`).ok, false);
    equal(inspect(`Ghi chú [đang mở\n~~~json\n${raw}\n~~~`).ok, true);
    equal(inspect(`~~~json\n${raw}\n~~~\nGhi chú [đang mở`).ok, true);
  }));

test('Elis release history: keeps original speaker labels through rename, merge, undo and backup recovery', () =>
  withLibrary(async (library) => {
    const { buildEpisodeBackup } = await import('../src/storage/episode-backup.js');
    const { episodeB } = await loadTwoEpisodes(library);
    const seeded = await library.createTranslationExport(VIDEO, { episodeId: episodeB, schemaVersion: 2 });
    const record = seeded.translationExports.at(-1);
    const profile = { role: 'Bạn', pronouns: 'tớ', color: '#38BDF8' };
    const original = 'Minh: Chào Minh.\n[Nhạc: Minh]';
    const edited = 'Minh: Đợi Minh nhé.';
    let video = await library.saveEpisodeTranslations(VIDEO, { episodeId: episodeB,
      rawText: JSON.stringify({ ...payload(record, 1, [line('cue-3', original), line('cue-4', 'Lan: Ừ.'), line('cue-5')]),
        characters: { Minh: profile, Lan: profile } }) });
    const scope = (source) => {
      const ep = source.episodes.find(({ id }) => id === episodeB);
      return { episodeId: episodeB, srtVersion: ep.srtVersion, startCueId: ep.startCueId, endCueId: ep.endCueId,
        expectedUpdatedAt: source.translations[episodeB].updatedAt };
    };
    const entry = (source) => source.translations[episodeB].lines['cue-3'];
    const edit = (source, options) => library.editCueTranslation(VIDEO, scope(source), {
      cueId: 'cue-3', expectedLineAt: entry(source).updatedAt, ...options,
    });
    video = await edit(video, { vi: edited });
    const rename = (source) => library.saveCharacterProfile(VIDEO, scope(source), {
      name: 'Anh Minh', previousName: 'Minh', profile: source.translations[episodeB].characterRegistry.Minh,
    });
    let renamed = await rename(video);
    equal(entry(renamed).manualOriginal.vi, 'Anh Minh: Chào Minh.\n[Nhạc: Minh]');
    const undone = await library.undoEpisodeEdit(VIDEO, scope(renamed));
    equal([entry(undone).vi, entry(undone).manualOriginal.vi], [edited, original]);
    renamed = await rename(undone);
    await withLibrary(async (fresh) => {
      await fresh.upsertVideo(VIDEO);
      const back = await fresh.restoreEpisodeBackup(VIDEO, buildEpisodeBackup(renamed, episodeB));
      const restored = await fresh.editCueTranslation(VIDEO, scope(back), {
        cueId: 'cue-3', restore: true, expectedLineAt: entry(back).updatedAt,
      });
      equal(entry(restored).vi, 'Anh Minh: Chào Minh.\n[Nhạc: Minh]');
    });
    const renamedRestore = await edit(renamed, { restore: true });
    equal(entry(renamedRestore).vi, 'Anh Minh: Chào Minh.\n[Nhạc: Minh]');
    const changed = await edit(renamedRestore, { vi: 'Anh Minh: Đợi Minh nhé.' });
    const merge = (source) => library.mergeCharacterProfiles(VIDEO, scope(source), { from: 'Anh Minh', to: 'Lan' });
    const merged = await merge(changed);
    const undoMerge = await library.undoEpisodeEdit(VIDEO, scope(merged));
    equal(entry(undoMerge).manualOriginal.vi, 'Anh Minh: Chào Minh.\n[Nhạc: Minh]');
    const restored = await edit(await merge(undoMerge), { restore: true });
    equal(entry(restored).vi, 'Lan: Chào Minh.\n[Nhạc: Minh]');
    equal(restored.srt, seeded.srt);
    const editedAgain = await edit(restored, { vi: 'Lan: Bản chỉnh trên nguồn cũ.' });
    const replacedSource = await library.saveVideoSrt(VIDEO,
      parseSrt(makeSrt(ENGLISH.map((text, index) => index === 3 ? `Nguồn mới. ${text}` : text))));
    expect(Boolean(entry(editedAgain).manualOriginal) && entry(replacedSource).manualOriginal === undefined,
      'Source migration must drop a stale manual restore snapshot');
    await rejects(() => edit(replacedSource, { restore: true }), /chưa có bản dịch trước khi chỉnh/i);
  }));

test('M1 Đợt 2 responsive: prompt and import preview fit narrow and wide layouts', () =>
  withLegacyStudy(async ({ library, open, clipboard }) => {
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
        await waitFor(doc, () => clipboard.writes.length > pastWrites && /copied/i.test(status.textContent));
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
        await waitFor(doc, () => doc.getElementById('step-translate-summary').textContent === 'Translated 64/64 lines');
        checkIds(doc.getElementById('cue-list'), cueIds);
        equal(cueIds.map((id) => cueTranslation(doc, id)), revised.map(({ vi }) => vi));
      }, viewport);
    });
  }
});

test('M1 Đợt 2 study: restores the missing prompt after leaving a partial preview', () =>
  withLegacyStudy(async ({ library, open, clipboard }) => {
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
      const copy = byId('copy-translation-prompt');
      const translateBody = byId('step-translate-body');
      const visible = (node) => node.getClientRects().length > 0;
      const episodeIsActive = ({ title }, cueCount) =>
        getEpisodeButton(doc, title)?.getAttribute('aria-current') === 'true'
        && byId('step-translate-summary').textContent === `Translated 0/${cueCount} lines`;

      const openMissingPreview = (record) => {
        validateInStudy(page, JSON.stringify(payload(record, 1, [line('cue-3'), line('cue-4')])));
        equal([preview.hidden, visible(copy), copy.disabled], [false, true, false]);
        checkIds(byId('translation-missing-cues'), ['cue-5']);
      };
      const checkRestoredPrompt = () => {
        equal([preview.hidden, visible(copy), copy.disabled], [true, true, false]);
      };
      const copyMissing = async (episodeId, srtVersion, cueIds, texts = ENGLISH) => {
        const writeCount = clipboard.writes.length;
        copy.click();
        await waitFor(doc, () => clipboard.writes.length === writeCount + 1);
        const current = await library.getVideo(VIDEO);
        const record = current.translationExports.at(-1);
        equal([record.episodeId, record.srtVersion, record.parts[0].cueIds], [episodeId, srtVersion, cueIds]);
        equal(current.srt.cues.map(({ text }) => text), texts);
        checkPrompt(clipboard.writes[writeCount], record, record.parts[0], current.srt);
        return record;
      };
      await action({ page, doc, byId, preview, copy, translateBody, visible, episodeIsActive,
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
    await withPage(async ({ page, doc, byId, preview, translateBody, copy, visible,
      openMissingPreview, checkRestoredPrompt, copyMissing }) => {
      await waitFor(doc, () => byId('srt-status').textContent.includes('v2'));
      byId('step-translate').open = true;
      equal([preview.hidden, translateBody.hidden, copy.disabled, visible(copy)],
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

test('Đợt 2a.4 Luồng gọn: Trước / Làm lại / Sau / Kết thúc confirm unfinished skip, keep data isolated and persist across reload', () =>
  withStudy(async ({ library, open, emitPlayer }) => {
    const { episodeB } = await loadTwoEpisodes(library);
    await open(async (page) => {
      const { document: doc } = page;
      const byId = id => doc.getElementById(id);
      await waitFor(doc, () => !byId('learning-modes').hidden && byId('player-embed').firstElementChild);
      emitPlayer(page, { event: 'onReady' });
      byId('mode-dictation').click();
      byId('learning-drawer-toggle').click();

      const summary = byId('dictation-summary');
      const answer = byId('dictation-answer');
      const lookup = byId('learning-lookup');
      const confirm = byId('dictation-confirm');
      const next = byId('learning-next');
      const input = byId('learning-draft');
      equal([byId('dictation-skip'), byId('dictation-actions').hidden, summary.textContent, confirm.hidden],
        [null, false, '0 done / 0 skipped / 3', true]);

      // Clicking Sau on unfinished cue asks confirmation; No keeps cue, text and position.
      input.value = 'half typed';
      input.dispatchEvent(new page.Event('input', { bubbles: true }));
      next.click();
      equal([confirm.hidden, byId('dictation-confirm-text').textContent], [false, 'Are you sure?']);
      byId('dictation-confirm-no').click();
      equal([confirm.hidden, byId('learning-position').textContent, input.value, summary.textContent],
        [true, '1 / 3', 'half typed', '0 done / 0 skipped / 3']);

      // Confirming Yes records skipped separately from done and advances without revealing answer or lookup links.
      next.click();
      byId('dictation-confirm-yes').click();
      equal([byId('learning-position').textContent, summary.textContent, answer.hidden, lookup.hidden],
        ['2 / 3', '0 done / 1 skipped / 3', true, true]);

      // Skip cue 2 via confirmation -> advances to cue 3 (last cue shows Kết thúc).
      next.click();
      byId('dictation-confirm-yes').click();
      equal([byId('learning-position').textContent, summary.textContent, answer.hidden, lookup.hidden],
        ['3 / 3', '0 done / 2 skipped / 3', true, true]);
      equal([byId('learning-next-label').textContent, next.dataset.action, byId('mode-dictation').dataset.taskState],
        ['Finish', 'finish', 'active']);

      // Complete cue 3 -> mode becomes done; summary reads 1 done / 2 skipped / 3.
      input.value = ENGLISH[4];
      input.dispatchEvent(new page.Event('input', { bubbles: true }));
      input.dispatchEvent(new page.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
      equal([summary.textContent, byId('mode-dictation').dataset.taskState], ['1 done / 2 skipped / 3', 'done']);
      await waitForDictationSaved(library, VIDEO, saved => {
        const ep = saved?.studyProgress?.episodes?.[episodeB];
        return saved?.studyProgress?.mode === 'dictation'
          && ep?.dictationCueId === 'cue-5'
          && ep?.dictation?.['cue-3']?.skipped === true
          && ep?.dictation?.['cue-4']?.skipped === true
          && ep?.dictation?.['cue-5']?.checkedValue === ENGLISH[4];
      });
    });

    await open(async (page) => {
      const { document: doc } = page;
      const byId = id => doc.getElementById(id);
      await waitFor(doc, () => !byId('learning-modes').hidden && byId('mode-dictation').getAttribute('aria-pressed') === 'true');
      equal([byId('learning-position').textContent, byId('dictation-summary').textContent, byId('mode-dictation').dataset.taskState],
        ['3 / 3', '1 done / 2 skipped / 3', 'done']);
      // Return to skipped cue 2 and complete it -> skipped turns into done.
      byId('learning-previous').click();
      equal([byId('learning-position').textContent, byId('dictation-answer').hidden], ['2 / 3', true]);
      const input = byId('learning-draft');
      input.value = ENGLISH[3];
      input.dispatchEvent(new page.Event('input', { bubbles: true }));
      input.dispatchEvent(new page.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
      equal([byId('dictation-summary').textContent, byId('mode-dictation').dataset.taskState],
        ['2 done / 1 skipped / 3', 'done']);
      // Xóa bài làm đoạn này clears only cue 2 after confirmation, without touching cue 1 or cue 3.
      byId('dictation-show-answer').click();
      equal(byId('dictation-answer').hidden, false);
      byId('sidebar-more-toggle').click();
      byId('learning-redo').click();
      equal(byId('dictation-reset-confirm').hidden, false);
      byId('dictation-reset-confirm-yes').click();
      equal([input.value, byId('dictation-feedback').hidden, byId('dictation-answer').hidden, byId('learning-lookup').hidden,
        byId('dictation-summary').textContent, byId('mode-dictation').dataset.taskState],
        ['', true, true, true, '1 done / 1 skipped / 3', 'active']);
    });
  }));

test('Đợt 1 Luồng gọn: external lookup URLs encode special characters, obey anti-spoiler rules and expose BBC IPA link', () =>
  withStudy(async ({ library, open, emitPlayer }) => {
    const specialCue = `Why'd he say "what?"`;
    const urls = buildExternalLookupUrls(`  ${specialCue}  `);
    const encoded = encodeURIComponent(specialCue);
    equal(urls, {
      oxford: `https://www.oxfordlearnersdictionaries.com/search/english/?q=${encoded}`,
      cambridge: `https://dictionary.cambridge.org/search/direct/?datasetsearch=english&q=${encoded}`,
      youglish: `https://youglish.com/pronounce/${encoded}/english`,
      deepl: `https://www.deepl.com/translator#en/vi/${encoded}`,
    });
    equal(buildExternalLookupUrls('   '), null);

    await loadTwoEpisodes(library, makeSrt([...ENGLISH.slice(0, 2), specialCue, ...ENGLISH.slice(3)]));
    await open(async (page) => {
      const { document: doc } = page;
      const byId = id => doc.getElementById(id);
      await waitFor(doc, () => !byId('learning-modes').hidden && byId('player-embed').firstElementChild);
      emitPlayer(page, { event: 'onReady' });

      const bbc = byId('link-bbc-ipa');
      equal([bbc.getAttribute('href'), bbc.getAttribute('target')],
        ['https://www.bbc.co.uk/learningenglish/english/features/pronunciation', '_blank']);

      const lookup = byId('learning-lookup');
      const ids = ['lookup-oxford', 'lookup-cambridge', 'lookup-youglish', 'lookup-deepl'];

      // Watching mode hides dictation lookup links.
      byId('mode-understand').click();
      equal(lookup.hidden, true);

      // Dictation mode hides lookup links until the user checks or reveals the answer.
      byId('mode-dictation').click();
      equal(lookup.hidden, true);
      for (const id of ids) equal(byId(id).hasAttribute('href'), false);

      const input = byId('learning-draft');
      input.value = 'wrong guess';
      input.dispatchEvent(new page.Event('input', { bubbles: true }));
      input.dispatchEvent(new page.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
      equal(lookup.hidden, false);
      for (const id of ids) {
        const link = byId(id);
        equal(link.getAttribute('target'), '_blank');
        expect(link.getAttribute('href').includes(encoded), `${id} must encode special characters`);
      }
      equal(byId('lookup-youglish').getAttribute('href'), `https://youglish.com/pronounce/${encoded}/english`);
    });
  }));

test('Đợt 1 Luồng gọn: queued dictation save keeps video A ID and episode scope after switching to video B', () =>
  withLibrary(async (library) => {
    const srtA = parseSrt(makeSrt(['Alpha first line.', 'Alpha second line.']));
    const srtB = parseSrt(makeSrt(['Beta first line.', 'Beta second line.']));
    await library.upsertVideo(VIDEO);
    await library.saveVideoSrt(VIDEO, srtA);
    const videoA = await library.saveEpisode(VIDEO, { title: 'Tập A', startCueId: 'cue-1', endCueId: 'cue-2' });
    await library.upsertVideo(OTHER_VIDEO);
    await library.saveVideoSrt(OTHER_VIDEO, srtB);
    const videoB = await library.saveEpisode(OTHER_VIDEO, { title: 'Tập B', startCueId: 'cue-1', endCueId: 'cue-2' });

    const frame = document.createElement('iframe');
    document.body.append(frame);
    try {
      const win = frame.contentWindow;
      const doc = win.document;
      doc.body.append(doc.importNode(document.getElementById('study-workspace'), true));
      const calls = [];
      let releaseFirst;
      const firstBlocked = new Promise(resolve => { releaseFirst = resolve; });
      const pendingWrites = [];
      const saveProgress = (videoId, change) => {
        calls.push({ videoId, change });
        const index = calls.length;
        const promise = (async () => {
          if (index === 1) await firstBlocked;
          return library.saveStudyProgress(videoId, change);
        })();
        pendingWrites.push(promise);
        return promise;
      };
      const stubPlayer = {
        ready: false, isAd: false, playerState: -1,
        hideCaptions() {}, pause() { return false; }, seekTo() {}, playSegment() { return false; },
      };
      const learning = createLearningView({
        document: doc,
        player: stubPlayer,
        saveProgress,
        selectEpisode: async () => {},
      });

      const epA = videoA.episodes[0];
      const epB = videoB.episodes[0];
      learning.setContext(videoA, epA, videoA.srt.cues);
      doc.getElementById('mode-dictation').click(); // write #1 blocked on firstBlocked
      const input = doc.getElementById('learning-draft');
      input.value = 'Alpha first line.';
      input.dispatchEvent(new win.Event('input', { bubbles: true })); // write #2 queued
      input.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })); // write #3 queued

      // Switch to video B while write #1 is still holding the queue!
      learning.setContext(videoB, epB, videoB.srt.cues);
      releaseFirst();
      // The queue starts the next write only after the preceding transaction commits.
      await waitForDictationSaved(library, VIDEO, saved =>
        saved.studyProgress?.episodes?.[epA.id]?.dictation?.['cue-1']?.checkedValue === 'Alpha first line.');
      await Promise.all(pendingWrites);

      expect(calls.length >= 3, `Expected at least 3 queued saves, got ${calls.length}`);
      for (const call of calls) equal(call.videoId, VIDEO);

      const savedA = await library.getVideo(VIDEO);
      const savedB = await library.getVideo(OTHER_VIDEO);
      equal(savedA.studyProgress?.mode, 'dictation');
      equal(savedA.studyProgress?.episodes?.[epA.id]?.dictation?.['cue-1'], {
        value: 'Alpha first line.',
        checkedValue: 'Alpha first line.',
        attempts: 1,
        firstResult: {
          expectedWords: 3, matchedWords: 3, wrongWords: 0, missingWords: 0,
          extraWords: 0, punctuationErrors: 0, complete: true,
        },
        lastResult: {
          expectedWords: 3, matchedWords: 3, wrongWords: 0, missingWords: 0,
          extraWords: 0, punctuationErrors: 0, complete: true,
        },
      });
      equal(savedB.studyProgress, undefined);
    } finally {
      frame.remove();
    }
  }));
