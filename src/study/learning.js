import { SegmentPlayback } from '../video/playback.js';
import { formatTime } from '../video/time.js';
import { renderLearningCaption, setupCaptionSettings } from './captions.js';
import { analyzeDictation, checkDictation, nextDictationHint } from './dictation.js';
import { createPracticeDrawer } from './drawer.js';
import {
  clampSeekTarget, isPracticeHereAvailable, isSeekConfirmed, SEEK_CONFIRM_TIMEOUT_MS, SEEK_STEP_MS, setupSubtitleDisplay,
} from './view-controls.js';

/** @typedef {import('../subtitles/srt.js').Cue} Cue */
/** @typedef {import('../storage/library.js').Video} Video */
/** @typedef {import('../storage/library.js').Episode} Episode */
/** @typedef {import('../video/player.js').PlayerEvent} PlayerEvent */
/** @typedef {'prepare' | 'understand' | 'dictation'} Mode */

/** The most recently started active cue wins if source cues overlap. */
export function cueAt(cues, currentMs) {
  let start = 0;
  let end = cues.length;
  while (start < end) {
    const middle = Math.floor((start + end) / 2);
    if (cues[middle].startMs <= currentMs) start = middle + 1;
    else end = middle;
  }
  for (let i = start - 1; i >= 0; i--) {
    if (currentMs < cues[i].endMs) return cues[i];
  }
  return null;
}

export function buildExternalLookupUrls(rawQuery) {
  const text = typeof rawQuery === 'string' ? rawQuery.replace(/\s+/gu, ' ').trim() : '';
  if (!text) return null;
  const query = encodeURIComponent(text);
  return {
    oxford: `https://www.oxfordlearnersdictionaries.com/search/english/?q=${query}`,
    cambridge: `https://dictionary.cambridge.org/search/direct/?datasetsearch=english&q=${query}`,
    youglish: `https://youglish.com/pronounce/${query}/english`,
    deepl: `https://www.deepl.com/translator#en/vi/${query}`,
  };
}

function normalizeMode(value) {
  if (value === 'translate') return 'understand';
  return value === 'understand' || value === 'dictation' ? value : 'prepare';
}

function clockTime(milliseconds) {
  return formatTime(milliseconds).split('.')[0].replace(/^00:0?/u, '');
}

export function createLearningView({ document, player, saveProgress, selectEpisode, seekTimeoutMs = SEEK_CONFIRM_TIMEOUT_MS }) {
  const byId = id => document.getElementById(id);
  const modes = byId('learning-modes');
  const workspace = modes.closest('.workspace');
  const episodeSelect = byId('learning-episode');
  const caption = byId('learning-caption');
  const captionStatus = byId('learning-caption-status');
  const watchBar = byId('watch-bar');
  const watchSeekStatus = byId('watch-seek-status');
  const watchSeekMessage = byId('watch-seek-message');
  const watchSeekRetry = byId('watch-seek-retry');
  const seekBackButton = byId('seek-back');
  const seekForwardButton = byId('seek-forward');
  const bilingualButton = byId('toggle-bilingual');
  const practiceHereButton = byId('practice-here');
  const drawer = createPracticeDrawer(document);
  const sidebarHeading = byId('learning-heading');
  const returnWatchButton = byId('learning-return-watch');
  const input = byId('learning-draft');
  const inputLabel = byId('learning-input-label');
  const enterHint = byId('learning-enter-hint');
  const source = byId('learning-source');
  const saveStatus = byId('learning-save-status');
  const previousButton = byId('learning-previous');
  const redoButton = byId('learning-redo');
  const replayButton = byId('learning-replay');
  const nextButton = byId('learning-next');
  const nextLabel = byId('learning-next-label');
  const cuePosition = byId('learning-position');
  const cueClock = byId('learning-clock');
  const cueProgress = byId('learning-progress');
  const feedback = byId('dictation-feedback');
  const feedbackStatus = byId('dictation-status');
  const words = byId('dictation-words');
  const showAnswer = byId('dictation-show-answer');
  const answer = byId('dictation-answer');
  const dictationActions = byId('dictation-actions');
  const dictationSummary = byId('dictation-summary');
  const dictationHints = byId('dictation-hints');
  const hintLetterButton = byId('dictation-hint-letter');
  const hintWordButton = byId('dictation-hint-word');
  const hintOutput = byId('dictation-hint-output');
  const confirmBox = byId('dictation-confirm');
  const confirmYesButton = byId('dictation-confirm-yes');
  const confirmNoButton = byId('dictation-confirm-no');
  const lookupNav = byId('learning-lookup');
  const lookupLinks = {
    oxford: byId('lookup-oxford'),
    cambridge: byId('lookup-cambridge'),
    youglish: byId('lookup-youglish'),
    deepl: byId('lookup-deepl'),
  };
  const playback = new SegmentPlayback();
  const draftWrites = new Map();
  const dictationAttempts = new Map();
  const dictationPositions = new Map();
  const modeButtons = new Map(['prepare', 'understand', 'dictation'].map(name => [name, byId(`mode-${name}`)]));
  /** @type {Mode} */
  let mode = 'prepare';
  /** @type {Video | null} */
  let video = null;
  /** @type {Episode | undefined} */
  let episode;
  /** @type {Cue[]} */
  let cues = [];
  let scope = '';
  let selected = null;
  let playing = null;
  let renderedTime;
  let currentMs = null;
  let canShowVideo = false;
  let waitingForCueStart = false;
  let seekPending = false;
  let seekTimedOut = false;
  let seekMustLeaveOrigin = false;
  let seekOriginMs = null;
  let seekTargetMs = null;
  let seekTimer = null;
  /** @type {'next' | 'finish' | null} */
  let pendingConfirmAction = null;
  let spokenCues = [];
  let spokenSet = new Set();
  let watched = false;
  let lastPlayerState = null;
  let navigationPausePending = false;
  let watchdog;
  let renderedCaption;
  let writeQueue = Promise.resolve();
  const captionSettings = setupCaptionSettings({ controls: byId('caption-settings'), caption, onChange: () => {
    showCaption();
    updateCaptionOverflow();
  } });
  const subtitleDisplay = setupSubtitleDisplay({ button: bilingualButton, onChange: () => {
    showCaption();
  } });
  new document.defaultView.ResizeObserver(updateCaptionOverflow).observe(caption);

  const practicesCue = () => mode === 'dictation';

  function isCueCompleted(cue) {
    if (!cue || !spokenSet.has(cue.id)) return true;
    const attempt = dictationAttempts.get(scope)?.get(cue.id);
    return Boolean(attempt?.result?.complete && attempt.value === attempt.checkedValue && !attempt?.skipped);
  }

  function openConfirm(action) {
    pendingConfirmAction = action;
    confirmBox.hidden = false;
    confirmNoButton.focus({ preventScroll: true });
  }

  function closeConfirm(restoreFocus = false) {
    const wasOpen = !confirmBox.hidden;
    pendingConfirmAction = null;
    confirmBox.hidden = true;
    if (restoreFocus && wasOpen) nextButton.focus({ preventScroll: true });
  }

  function armSeek(originMs, targetMs, mustLeaveOrigin = false) {
    document.defaultView.clearTimeout(seekTimer);
    seekPending = true;
    seekTimedOut = false;
    seekMustLeaveOrigin = mustLeaveOrigin;
    seekOriginMs = originMs;
    seekTargetMs = targetMs;
    seekTimer = document.defaultView.setTimeout(() => {
      seekTimer = null;
      if (!seekPending) return;
      seekTimedOut = true;
      renderWatchBar();
    }, seekTimeoutMs);
    renderWatchBar();
  }

  function clearSeekPending() {
    document.defaultView.clearTimeout(seekTimer);
    seekTimer = null;
    seekPending = false;
    seekTimedOut = false;
    seekMustLeaveOrigin = false;
    seekOriginMs = null;
    seekTargetMs = null;
  }

  function showCaption() {
    if (currentMs !== renderedTime) {
      renderedTime = currentMs;
      playing = currentMs === null ? null : cueAt(cues, currentMs);
    }
    const translation = episode && video?.translations?.[episode.id];
    const bilingual = subtitleDisplay.isBilingual();
    const showing = mode === 'understand' && canShowVideo && !player.isAd && Boolean(playing);
    const vi = showing ? translation?.lines?.[playing.id]?.vi : undefined;
    const language = bilingual ? 'bilingual' : 'en';
    const text = showing ? playing.text ?? '' : '';
    const registry = translation?.characterRegistry;
    const colorNames = captionSettings.colorNames;
    if (renderedCaption?.text !== text || renderedCaption.language !== language || renderedCaption.vi !== vi
      || renderedCaption.registry !== registry || renderedCaption.colorNames !== colorNames) {
      renderedCaption = { text, language, vi, registry, colorNames };
      renderLearningCaption(caption, renderedCaption);
      caption.hidden = !text.trim();
      caption.scrollTop = 0;
      updateCaptionOverflow();
    }
    captionStatus.hidden = !(showing && bilingual && !vi?.trim());
    renderWatchBar();
  }

  function updateCaptionOverflow() {
    const scrollable = !caption.hidden && caption.scrollHeight > caption.clientHeight + 1;
    caption.classList.toggle('caption-scrollable', scrollable);
    caption.tabIndex = scrollable ? 0 : -1;
  }

  function renderWatchBar() {
    const watching = mode === 'understand' && cues.length > 0;
    watchBar.hidden = !watching;
    const showTimeout = watching && seekPending && seekTimedOut;
    if (watchSeekStatus) {
      watchSeekStatus.hidden = !showTimeout;
      if (showTimeout && watchSeekMessage) {
        watchSeekMessage.textContent = 'Chưa nhận được vị trí mới sau khi tua. Hãy thử lại.';
      }
    }
    const canSeek = watching && canShowVideo && player.ready && player.isAd !== true && currentMs !== null;
    seekBackButton.disabled = !canSeek;
    seekForwardButton.disabled = !canSeek;
    practiceHereButton.disabled = !isPracticeHereAvailable({
      mode, cues, playing, canShowVideo: canShowVideo && player.ready, isAd: player.isAd, seekPending, spokenSet,
    });
  }

  function renderTasks() {
    const finished = {
      understand: watched,
      dictation: spokenCues.length > 0 && spokenCues.every(id => {
        const attempt = dictationAttempts.get(scope)?.get(id);
        return Boolean(attempt?.skipped || (attempt?.result?.complete && attempt.value === attempt.checkedValue));
      }),
    };
    for (const name of ['understand', 'dictation']) {
      const button = modeButtons.get(name);
      const state = finished[name] ? 'done' : mode === name ? 'active' : 'missing';
      button.dataset.taskState = state;
      button.querySelector('.task-state').textContent = { done: 'Đã xong', active: 'Đang làm', missing: 'Còn thiếu' }[state];
    }
  }

  function renderMode() {
    const dictating = mode === 'dictation';
    workspace.dataset.learningMode = cues.length ? mode : 'prepare';
    modes.hidden = !cues.length;
    drawer.setAvailable(dictating && cues.length > 0);
    sidebarHeading.textContent = 'Nghe chép';
    returnWatchButton.hidden = !dictating || !cues.length;
    source.hidden = true;
    source.textContent = '';
    inputLabel.textContent = 'Lời thoại tiếng Anh';
    input.placeholder = 'Gõ những gì bạn nghe được…';
    enterHint.hidden = !dictating;
    input.setAttribute('aria-describedby', 'learning-enter-hint dictation-status');
    input.enterKeyHint = 'done';
    for (const [value, button] of modeButtons) button.setAttribute('aria-pressed', String(value === mode));
    renderEditor();
    renderTasks();
    showCaption();
  }

  function clearHintOutput() {
    if (!hintOutput) return;
    hintOutput.hidden = true;
    hintOutput.textContent = '';
  }

  function renderSelected(cue) {
    closeConfirm();
    clearHintOutput();
    selected = cue ?? null;
    if (mode === 'dictation' && selected) dictationPositions.set(scope, selected.id);
    cuePosition.textContent = selected ? `${cues.indexOf(selected) + 1} / ${cues.length}` : '';
    renderCueClock(0);
    renderEditor();
    showCaption();
  }

  function renderCueClock(elapsedMs) {
    const duration = selected ? selected.endMs - selected.startMs : 0;
    cueProgress.max = duration || 1;
    cueProgress.value = elapsedMs;
    const total = Math.ceil(duration / 1000) * 1000;
    const label = `${clockTime(elapsedMs === duration ? total : elapsedMs)} / ${clockTime(total)}`;
    if (cueClock.textContent !== label) cueClock.textContent = label;
  }

  function renderEditor() {
    const dictating = mode === 'dictation';
    const value = (dictating ? currentAttempt()?.value : '') ?? '';
    if (input.value !== value) input.value = value;
    renderSaveStatus();
    renderDictationResult();
    const index = cues.indexOf(selected);
    const isLast = index >= 0 && index >= cues.length - 1;
    previousButton.disabled = index <= 0;
    redoButton.disabled = !selected || !dictating;
    nextButton.disabled = index < 0;
    nextButton.dataset.action = isLast ? 'finish' : 'next';
    nextLabel.textContent = isLast ? 'Kết thúc' : 'Sau';
    nextButton.setAttribute('aria-label', isLast ? 'Kết thúc' : 'Câu sau');
    nextButton.title = isLast ? 'Kết thúc' : 'Câu sau';
    replayButton.disabled = !player.ready || player.isAd === true || !selected;
  }

  function renderSaveStatus() {
    let status = '';
    if (mode === 'dictation') {
      const attempt = currentAttempt();
      status = draftWrites.get(`dictation:${selected?.id}`)?.status
        ?? (attempt?.value || attempt?.checkedValue !== undefined || attempt?.skipped ? 'Đã lưu' : '');
    }
    saveStatus.hidden = !status;
    saveStatus.textContent = status;
  }

  function currentAttempt() {
    return dictationAttempts.get(scope)?.get(selected?.id);
  }

  function updateAttempt(change) {
    if (!dictationAttempts.has(scope)) dictationAttempts.set(scope, new Map());
    dictationAttempts.get(scope).set(selected.id, { ...currentAttempt(), ...change });
  }

  function selectedLookupText() {
    const selection = document.defaultView?.getSelection?.();
    const text = selection?.toString().trim();
    if (!text) return selected?.text ?? '';
    const inAllowed = node => Boolean(node && answer.contains(node));
    if (inAllowed(selection.anchorNode) && inAllowed(selection.focusNode)) return text;
    return selected?.text ?? '';
  }

  function renderLookupLinks() {
    const attempt = currentAttempt();
    const allowed = mode === 'dictation' && Boolean(selected?.text?.trim())
      && (Boolean(attempt?.result) || Boolean(attempt?.revealed));
    const urls = allowed ? buildExternalLookupUrls(selectedLookupText()) : null;
    lookupNav.hidden = !urls;
    for (const [key, link] of Object.entries(lookupLinks)) {
      if (urls) link.href = urls[key];
      else link.removeAttribute('href');
    }
  }

  function renderDictationControls() {
    const dictating = mode === 'dictation';
    dictationActions.hidden = !dictating || !cues.length;
    const canHint = dictating && Boolean(selected) && spokenSet.has(selected.id);
    if (dictationHints) dictationHints.hidden = !dictating || !cues.length;
    if (hintLetterButton) hintLetterButton.disabled = !canHint;
    if (hintWordButton) hintWordButton.disabled = !canHint;
    if (!dictating || !cues.length) {
      clearHintOutput();
      renderLookupLinks();
      return;
    }
    const scopedAttempts = dictationAttempts.get(scope);
    let doneCount = 0;
    let skipCount = 0;
    for (const id of spokenCues) {
      const item = scopedAttempts?.get(id);
      if (item?.skipped) skipCount++;
      else if (item?.result?.complete && item.value === item.checkedValue) doneCount++;
    }
    dictationSummary.textContent = `${doneCount} làm / ${skipCount} bỏ qua / ${spokenCues.length}`;
    renderLookupLinks();
  }

  function renderDictationResult() {
    const attempt = mode === 'dictation' ? currentAttempt() : undefined;
    const result = attempt?.result;
    feedback.hidden = !result;
    words.replaceChildren(...(result?.tokens ?? []).map(({ text, matched }) => {
      const token = document.createElement('li');
      token.textContent = text;
      token.classList.toggle('dictation-match', matched);
      token.setAttribute('aria-label', matched ? `Đúng: ${text}` : 'Từ sai, thiếu hoặc thừa');
      return token;
    }));
    feedbackStatus.textContent = !result ? '' : !result.expectedCount ? 'Đoạn này chưa có lời thoại để đối chiếu.'
      : result.complete ? 'Khớp câu tiếng Anh.' : 'Nghe lại và sửa các chỗ có dấu **.';
    showAnswer.hidden = !result?.expectedCount;
    const revealed = !showAnswer.hidden && attempt?.revealed;
    showAnswer.setAttribute('aria-expanded', String(Boolean(revealed)));
    showAnswer.textContent = revealed ? 'Ẩn đáp án' : 'Xem đáp án';
    answer.hidden = !revealed;
    answer.textContent = revealed ? selected.text : '';
    renderDictationControls();
  }

  function setContext(nextVideo, nextEpisode, nextCues) {
    const videoChanged = video?.videoId !== nextVideo?.videoId;
    const nextSavedMode = normalizeMode(nextVideo?.studyProgress?.mode);
    if (videoChanged || (!cues.length && nextCues.length > 0 && mode === 'prepare' && nextSavedMode !== 'prepare')) {
      mode = nextSavedMode;
    }
    video = nextVideo;
    episode = nextEpisode;
    const key = nextCues.length ? `${video.videoId}/${episode.id}/${episode.srtVersion}/${episode.startCueId}/${episode.endCueId}` : '';
    if (videoChanged) {
      cancelPlayback('video-change');
      navigationPausePending = false;
      clearSeekPending();
      currentMs = null;
      renderedTime = undefined;
      playing = null;
    }
    if (key !== scope) {
      scope = key;
      closeConfirm();
      clearSeekPending();
      if (!videoChanged && cancelPlayback('scope-change')) pauseForNavigation();
      cues = nextCues;
      spokenCues = cues.filter(cue => checkDictation(cue.text, '').expectedCount).map(cue => cue.id);
      spokenSet = new Set(spokenCues);
      renderedTime = undefined;
      playing = null;
      const saved = video?.studyProgress?.episodes?.[episode?.id];
      const resume = saved?.srtVersion === episode?.srtVersion ? saved : undefined;
      watched = !!resume?.watchedRange && resume.watchedRange === `${episode.startCueId}:${episode.endCueId}`;
      draftWrites.clear();
      const restoredDictation = new Map();
      for (const [id, item] of Object.entries(resume?.dictation ?? {})) {
        const cue = cues.find(entry => entry.id === id);
        if (!cue || !item) continue;
        const checkedValue = item.checkedValue;
        const result = checkedValue !== undefined ? checkDictation(cue.text, checkedValue) : undefined;
        restoredDictation.set(id, {
          value: item.value ?? '',
          ...(checkedValue !== undefined ? { checkedValue } : {}),
          ...(result ? { result } : {}),
          skipped: Boolean(item.skipped),
          ...(item.attempts !== undefined ? { attempts: item.attempts } : {}),
          ...(item.firstResult ? { firstResult: { ...item.firstResult } } : {}),
          ...(item.lastResult ? { lastResult: { ...item.lastResult } } : {}),
          ...(item.hints ? { hints: Object.fromEntries(Object.entries(item.hints).map(([k, v]) => [k, { ...v }])) } : {}),
          revealed: false,
        });
      }
      dictationAttempts.set(scope, restoredDictation);
      if (resume?.dictationCueId) dictationPositions.set(scope, resume.dictationCueId);
      else dictationPositions.delete(scope);
      const cueId = dictationPositions.get(scope);
      renderSelected(cues.find(cue => cue.id === cueId) ?? cues[0]);
    }
    if (video?.srt) {
      episodeSelect.replaceChildren(...video.episodes.filter(item => item.srtVersion === video.srt.version)
        .map(item => new Option(item.title, item.id)));
      episodeSelect.value = episode?.id ?? '';
    }
    if (videoChanged && mode !== 'prepare' && cues.length) player.hideCaptions();
    renderMode();
  }

  async function persist(change, trackKey = null) {
    if (!video) return;
    const targetVideoId = video.videoId;
    const targetScope = scope;
    const needsEpisode = Boolean(change.cueId || change.watched || change.dictationCueId || change.dictationAttempt);
    if (needsEpisode && !episode) return;
    const payload = needsEpisode ? { episodeId: episode.id, srtVersion: episode.srtVersion, ...change } : { ...change };
    const attempt = trackKey ? { status: 'Đang lưu…' } : null;
    if (attempt) {
      draftWrites.set(trackKey, attempt);
      renderSaveStatus();
    }
    try {
      const write = writeQueue.then(
        () => saveProgress(targetVideoId, payload),
        () => saveProgress(targetVideoId, payload),
      );
      writeQueue = write.catch(() => {});
      await write;
      if (attempt) attempt.status = 'Đã lưu';
    } catch {
      if (attempt) attempt.status = 'Chưa lưu được. Hãy thử lại.';
    }
    if (attempt && targetScope === scope && draftWrites.get(trackKey) === attempt && selected && trackKey === `${mode}:${selected.id}`) {
      renderSaveStatus();
    }
  }

  function persistDictationAttempt(cueId, overrideAttempt, { incrementAttempt = false, reset = false } = {}) {
    if (!episode || !video) return;
    if (reset) {
      void persist({
        dictationCueId: cueId,
        dictationAttempt: { cueId, reset: true },
      }, `dictation:${cueId}`);
      return;
    }
    const attempt = overrideAttempt ?? dictationAttempts.get(scope)?.get(cueId);
    if (!attempt) return;
    void persist({
      dictationCueId: cueId,
      dictationAttempt: {
        cueId,
        value: attempt.value ?? '',
        ...(attempt.checkedValue !== undefined ? { checkedValue: attempt.checkedValue } : {}),
        skipped: Boolean(attempt.skipped),
        ...(incrementAttempt ? { incrementAttempt: true } : attempt.attempts ? { attempts: attempt.attempts } : {}),
        ...(attempt.firstResult ? { firstResult: { ...attempt.firstResult } } : {}),
        ...(attempt.lastResult ? { lastResult: { ...attempt.lastResult } } : {}),
        ...(attempt.hints && Object.keys(attempt.hints).length ? {
          hints: Object.fromEntries(Object.entries(attempt.hints).map(([k, v]) => [k, { ...v }])),
        } : {}),
      },
    }, `dictation:${cueId}`);
  }

  function selectCue(cue) {
    if (!cue) return;
    closeConfirm();
    const running = cancelPlayback('manual-seek');
    if (running || [1, 3].includes(player.playerState)) pauseForNavigation();
    renderSelected(cue);
    if (player.ready && !player.isAd) player.seekTo(cue.startMs / 1000);
    if (mode === 'dictation') void persist({ dictationCueId: cue.id });
  }

  function replay() {
    if (replayButton.disabled || !startPractice()) return;
    input.focus({ preventScroll: true });
  }

  function cancelPlayback(reason) {
    document.defaultView.clearInterval(watchdog);
    waitingForCueStart = false;
    return playback.cancel(reason);
  }

  function pauseForNavigation() {
    if (player.ready && !player.isAd && player.pause()) navigationPausePending = true;
  }

  function applyPlaybackEvents(events) {
    for (const event of events) {
      if (event.type === 'seek-ready' && !player.playSegment(event.startMs / 1000)) cancelPlayback('seek-failed');
      if (event.type === 'started') waitingForCueStart = false;
      if (event.type === 'stop-requested') player.pause();
    }
    if (!playback.range) document.defaultView.clearInterval(watchdog);
  }

  function startPractice() {
    if (!practicesCue() || !selected || !player.ready || player.isAd) return false;
    const pausing = navigationPausePending || [1, 3].includes(player.playerState);
    navigationPausePending = false;
    cancelPlayback('replaced');
    const { playbackToken } = playback.begin('sentence', selected, currentMs, performance.now(), pausing);
    const sent = pausing ? player.pause() : player.playSegment(selected.startMs / 1000);
    if (!sent) {
      cancelPlayback('start-failed');
      return false;
    }
    waitingForCueStart = true;
    renderCueClock(0);
    watchdog = document.defaultView.setInterval(() => {
      if (!player.isAd) applyPlaybackEvents(playback.checkTimeout(playbackToken, performance.now()));
    }, 250);
    return true;
  }

  function seekBy(deltaMs) {
    if (mode !== 'understand' || !canShowVideo || !player.ready || player.isAd === true || currentMs === null) return;
    const durationMs = player.duration !== null && player.duration > 0 ? Math.round(player.duration * 1000) : null;
    const baseMs = seekPending && !seekTimedOut && seekTargetMs !== null ? seekTargetMs : currentMs;
    const targetMs = clampSeekTarget(baseMs, deltaMs, durationMs);
    if (targetMs === null) return;
    if (!player.seekTo(targetMs / 1000)) return;
    if (targetMs !== currentMs) {
      armSeek(seekPending ? seekOriginMs : currentMs, targetMs, false);
    } else if (seekPending) {
      // A reversed seek returning to the current position must still wait for any in-flight earlier seek to settle.
      armSeek(seekOriginMs ?? currentMs, targetMs, true);
    }
  }

  function practiceHere() {
    if (practiceHereButton.disabled || !playing || !spokenSet.has(playing.id)) return;
    const targetCue = playing;
    closeConfirm();
    clearSeekPending();
    mode = 'dictation';
    cancelPlayback('mode-change');
    player.hideCaptions();
    renderSelected(targetCue);
    renderMode();
    drawer.setOpen(true);
    startPractice();
    input.focus({ preventScroll: true });
    void persist({ mode: 'dictation', dictationCueId: targetCue.id });
  }

  function returnToWatch(resumeCue = selected) {
    closeConfirm();
    clearSeekPending();
    const wasDictating = mode === 'dictation';
    mode = 'understand';
    cancelPlayback('mode-change');
    navigationPausePending = false;
    player.hideCaptions();
    renderMode();
    void persist({ mode: 'understand' });
    if (wasDictating && resumeCue && player.ready && !player.isAd) {
      const durationMs = player.duration !== null && player.duration > 0 ? Math.round(player.duration * 1000) : null;
      const resumeMs = durationMs ? Math.min(resumeCue.endMs, durationMs) : resumeCue.endMs;
      if (player.playSegment(resumeMs / 1000) && resumeMs !== currentMs) {
        armSeek(currentMs, resumeMs);
      }
    }
  }

  for (const [value, button] of modeButtons) button.addEventListener('click', () => {
    if (mode === value) return;
    if (value === 'understand') {
      returnToWatch(selected);
      return;
    }
    closeConfirm();
    clearSeekPending();
    const wasPracticing = practicesCue();
    mode = value;
    const running = cancelPlayback('mode-change');
    if (running || (wasPracticing || practicesCue()) && [1, 3].includes(player.playerState)) pauseForNavigation();
    if (mode !== 'prepare') player.hideCaptions();
    if (mode === 'dictation') {
      const cueId = dictationPositions.get(scope);
      renderSelected(cues.find(cue => cue.id === cueId) ?? cues[0]);
    }
    renderMode();
    if (mode === 'dictation') {
      const targetId = dictationPositions.get(scope) ?? selected?.id;
      void persist(targetId ? { mode, dictationCueId: targetId } : { mode });
    } else {
      void persist({ mode });
    }
  });

  seekBackButton.addEventListener('click', () => seekBy(-SEEK_STEP_MS));
  seekForwardButton.addEventListener('click', () => seekBy(SEEK_STEP_MS));
  watchSeekRetry?.addEventListener('click', () => {
    if (mode !== 'understand' || !seekPending || seekTargetMs === null || !player.ready || player.isAd === true) return;
    if (player.seekTo(seekTargetMs / 1000)) armSeek(seekOriginMs, seekTargetMs, false);
  });
  practiceHereButton.addEventListener('click', practiceHere);
  returnWatchButton.addEventListener('click', () => returnToWatch(selected));

  episodeSelect.addEventListener('change', async () => {
    episodeSelect.disabled = true;
    await selectEpisode(episodeSelect.value);
    episodeSelect.disabled = false;
    episodeSelect.value = episode?.id ?? '';
  });
  input.addEventListener('input', () => {
    if (!selected || mode !== 'dictation') return;
    closeConfirm();
    updateAttempt({ value: input.value, revealed: false, skipped: false });
    persistDictationAttempt(selected.id);
    if (!answer.hidden) renderDictationResult();
    else renderDictationControls();
    renderTasks();
  });
  previousButton.addEventListener('click', () => selectCue(cues[cues.indexOf(selected) - 1]));
  replayButton.addEventListener('click', () => {
    closeConfirm();
    replay();
  });
  function applyHint(kind) {
    if (mode !== 'dictation' || !selected || !spokenSet.has(selected.id)) return;
    closeConfirm();
    const prev = currentAttempt();
    const hint = nextDictationHint(selected.text, input.value, prev?.hints ?? {}, kind);
    if (!hint.ok) {
      if (hintOutput) {
        const messages = {
          complete: 'Câu đã khớp hoàn toàn.',
          'extra-only': 'Có từ thừa — không có từ nghe sai để gợi ý.',
          'punctuation-only': 'Chỉ thiếu dấu chấm câu — không có từ nghe sai để gợi ý.',
          'no-spoken-words': 'Đoạn này chưa có lời thoại để gợi ý.',
        };
        hintOutput.textContent = messages[hint.reason] ?? '';
        hintOutput.hidden = !hintOutput.textContent;
      }
      return;
    }
    if (hintOutput) {
      hintOutput.textContent = `Từ #${hint.wordNumber}: ${hint.hintText}`;
      hintOutput.hidden = false;
    }
    updateAttempt({ value: input.value, hints: hint.hints, skipped: false });
    persistDictationAttempt(selected.id);
    renderSaveStatus();
    renderTasks();
    input.focus({ preventScroll: true });
  }

  hintLetterButton?.addEventListener('click', () => applyHint('letter'));
  hintWordButton?.addEventListener('click', () => applyHint('word'));

  redoButton.addEventListener('click', () => {
    closeConfirm();
    clearHintOutput();
    if (mode !== 'dictation' || !selected) return;
    const cueId = selected.id;
    dictationAttempts.get(scope)?.delete(cueId);
    persistDictationAttempt(cueId, undefined, { reset: true });
    input.value = '';
    renderEditor();
    renderTasks();
    input.focus({ preventScroll: true });
  });
  nextButton.addEventListener('click', () => {
    if (mode !== 'dictation' || !selected) return;
    const index = cues.indexOf(selected);
    const isLast = index >= cues.length - 1;
    if (isCueCompleted(selected)) {
      closeConfirm();
      if (isLast) returnToWatch(selected);
      else selectCue(cues[index + 1]);
      return;
    }
    openConfirm(isLast ? 'finish' : 'next');
  });
  confirmNoButton.addEventListener('click', () => closeConfirm(true));
  confirmYesButton.addEventListener('click', () => {
    const action = pendingConfirmAction;
    closeConfirm();
    if (mode !== 'dictation' || !selected || !action) return;
    const skippedCue = selected;
    const index = cues.indexOf(skippedCue);
    if (spokenSet.has(skippedCue.id)) {
      updateAttempt({ skipped: true, revealed: false });
      persistDictationAttempt(skippedCue.id);
    }
    renderTasks();
    renderDictationControls();
    if (action === 'finish' || index >= cues.length - 1) returnToWatch(skippedCue);
    else selectCue(cues[index + 1]);
  });
  confirmBox.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !event.isComposing) {
      event.preventDefault();
      closeConfirm(true);
    }
  });
  showAnswer.addEventListener('click', () => {
    updateAttempt({ revealed: !currentAttempt()?.revealed });
    renderDictationResult();
  });
  document.addEventListener('selectionchange', () => {
    if (!lookupNav.hidden) renderLookupLinks();
  });
  input.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !confirmBox.hidden && !event.isComposing) {
      event.preventDefault();
      closeConfirm(true);
      return;
    }
    if (event.key !== 'Enter' || event.isComposing) return;
    if (event.ctrlKey) {
      event.preventDefault();
      replay();
    } else if (mode === 'dictation' && selected) {
      event.preventDefault();
      closeConfirm();
      clearHintOutput();
      const prev = currentAttempt();
      const analysis = analyzeDictation(selected.text, input.value);
      const nextAttempts = (prev?.attempts ?? 0) + 1;
      const firstResult = prev?.firstResult ?? analysis.summary;
      updateAttempt({
        value: input.value,
        checkedValue: input.value,
        result: { tokens: analysis.tokens, expectedCount: analysis.expectedCount, complete: analysis.complete },
        attempts: nextAttempts,
        firstResult,
        lastResult: analysis.summary,
        revealed: false,
        skipped: false,
      });
      persistDictationAttempt(selected.id, undefined, { incrementAttempt: true });
      renderDictationResult();
      renderTasks();
    }
  });

  function resetPlayback() {
    currentMs = null;
    canShowVideo = false;
    closeConfirm();
    clearSeekPending();
    cancelPlayback('reset');
    lastPlayerState = null;
    navigationPausePending = false;
    replayButton.disabled = true;
    renderCueClock(0);
    showCaption();
  }

  /** @param {PlayerEvent} event */
  function observe(event, matchesVideo = true) {
    if (event.type === 'ready' && mode !== 'prepare') player.hideCaptions();
    if (event.type === 'error' || !matchesVideo) {
      resetPlayback();
      return;
    }
    canShowVideo = player.ready;
    replayButton.disabled = !player.ready || player.isAd === true || !selected;
    if (event.type !== 'telemetry' && event.type !== 'state') {
      renderWatchBar();
      return;
    }
    const sampleMs = event.type === 'telemetry' && event.currentTime !== null ? Math.round(event.currentTime * 1000) : null;
    const previousMs = currentMs;
    const previousState = lastPlayerState;
    if (event.playerState !== null && !event.isAd) lastPlayerState = event.playerState;
    if (!event.isAd && (event.playerState === 0 || event.playerState === 2)) navigationPausePending = false;
    const wasSeekPending = seekPending;
    if (event.isAd || event.playerState === 0) currentMs = null;
    else if (sampleMs !== null) {
      currentMs = sampleMs;
      if (seekPending) {
        if (seekMustLeaveOrigin) {
          if (seekOriginMs !== null && Math.abs(sampleMs - seekOriginMs) >= 1000) {
            seekMustLeaveOrigin = false;
            seekOriginMs = sampleMs;
          }
        } else if (isSeekConfirmed(sampleMs, seekOriginMs, seekTargetMs)) {
          clearSeekPending();
        }
      }
    }
    if (!event.isAd && !navigationPausePending && !playback.range && event.playerState === 1 && previousState !== 1) startPractice();
    if (mode === 'understand' && !watched && !wasSeekPending && cues.length && !event.isAd && previousState === 1
      && previousMs >= episode.startMs && previousMs < episode.endMs && sampleMs >= episode.endMs) {
      watched = true;
      renderTasks();
      void persist({ watched: true });
    }
    applyPlaybackEvents(playback.observe(playback.playbackToken, {
      currentMs: sampleMs, state: event.playerState, isAd: event.isAd,
    }, performance.now()));
    if (practicesCue() && selected && !event.isAd && !waitingForCueStart && sampleMs !== null) {
      const { startMs, endMs } = selected;
      const crossedEnd = previousMs !== null && previousMs >= startMs && previousMs <= endMs && sampleMs > endMs;
      if ((sampleMs >= startMs && sampleMs <= endMs) || crossedEnd) {
        renderCueClock(Math.min(sampleMs, endMs) - startMs);
      }
    }
    showCaption();
  }

  return { setContext, observe, resetPlayback };
}
