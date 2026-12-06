import { SegmentPlayback } from '../video/playback.js';
import { formatTime } from '../video/time.js';
import { renderLearningCaption, setupCaptionSettings } from './captions.js';
import { checkDictation } from './dictation.js';
import { createPracticeDrawer } from './drawer.js';

/** @typedef {import('../subtitles/srt.js').Cue} Cue */
/** @typedef {import('../storage/library.js').Video} Video */
/** @typedef {import('../storage/library.js').Episode} Episode */
/** @typedef {import('../video/player.js').PlayerEvent} PlayerEvent */
/** @typedef {'prepare' | 'understand' | 'translate' | 'dictation'} Mode */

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

function clockTime(milliseconds) {
  return formatTime(milliseconds).split('.')[0].replace(/^00:0?/u, '');
}

export function createLearningView({ document, player, saveProgress, selectEpisode }) {
  const byId = id => document.getElementById(id);
  const modes = byId('learning-modes');
  const workspace = modes.closest('.workspace');
  const episodeSelect = byId('learning-episode');
  const caption = byId('learning-caption');
  const captionStatus = byId('learning-caption-status');
  const drawer = createPracticeDrawer(document);
  const sidebarHeading = byId('learning-heading');
  const input = byId('learning-draft');
  const inputLabel = byId('learning-input-label');
  const enterHint = byId('learning-enter-hint');
  const source = byId('learning-source');
  const saveStatus = byId('learning-save-status');
  const previousButton = byId('learning-previous');
  const replayButton = byId('learning-replay');
  const nextButton = byId('learning-next');
  const cuePosition = byId('learning-position');
  const cueClock = byId('learning-clock');
  const cueProgress = byId('learning-progress');
  const feedback = byId('dictation-feedback');
  const feedbackStatus = byId('dictation-status');
  const words = byId('dictation-words');
  const showAnswer = byId('dictation-show-answer');
  const answer = byId('dictation-answer');
  const dictationActions = byId('dictation-actions');
  const skipButton = byId('dictation-skip');
  const dictationSummary = byId('dictation-summary');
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
  const modeButtons = new Map(['prepare', 'understand', 'translate', 'dictation'].map(mode => [mode, byId(`mode-${mode}`)]));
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
  let translationCue;
  let playing = null;
  let renderedTime;
  let currentMs = null;
  let canShowVideo = false;
  let waitingForCueStart = false;
  let drafts = {};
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
    renderSource();
    updateCaptionOverflow();
  } });
  new document.defaultView.ResizeObserver(updateCaptionOverflow).observe(caption);

  const practicesCue = () => mode === 'translate' || mode === 'dictation';

  function showCaption() {
    if (currentMs !== renderedTime) {
      renderedTime = currentMs;
      playing = currentMs === null ? null : cueAt(cues, currentMs);
    }
    const translation = episode && video?.translations?.[episode.id];
    const cue = mode === 'translate' ? selected : playing;
    const vi = cue ? translation?.lines?.[cue.id]?.vi : undefined;
    const language = mode === 'understand' ? 'vi' : 'en';
    const text = canShowVideo && !player.isAd
      ? (mode === 'understand' ? vi : mode === 'translate' ? cue?.text : '') ?? '' : '';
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
    captionStatus.hidden = !(mode === 'understand' && playing && !vi);
  }

  function updateCaptionOverflow() {
    const scrollable = !caption.hidden && caption.scrollHeight > caption.clientHeight + 1;
    caption.classList.toggle('caption-scrollable', scrollable);
    caption.tabIndex = scrollable ? 0 : -1;
  }

  function renderTasks() {
    const finished = {
      understand: watched,
      translate: cues.length > 0 && cues.every(cue => !!drafts[cue.id]?.trim()),
      dictation: spokenCues.length > 0 && spokenCues.every(id => {
        const attempt = dictationAttempts.get(scope)?.get(id);
        return Boolean(attempt?.skipped || (attempt?.result?.complete && attempt.value === attempt.checkedValue));
      }),
    };
    for (const name of ['understand', 'translate', 'dictation']) {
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
    drawer.setAvailable(practicesCue() && cues.length > 0);
    sidebarHeading.textContent = dictating ? 'Nghe chép' : 'Tự dịch';
    source.hidden = dictating;
    inputLabel.textContent = dictating ? 'Lời thoại tiếng Anh' : 'Bản dịch của bạn';
    input.placeholder = dictating ? 'Gõ những gì bạn nghe được…' : 'Viết bản dịch của bạn…';
    enterHint.hidden = !dictating;
    input.setAttribute('aria-describedby', dictating ? 'learning-enter-hint dictation-status' : 'learning-source');
    input.enterKeyHint = dictating ? 'done' : 'enter';
    for (const [value, button] of modeButtons) button.setAttribute('aria-pressed', String(value === mode));
    renderEditor();
    renderTasks();
    showCaption();
  }

  function renderSelected(cue) {
    selected = cue;
    if (mode === 'dictation') dictationPositions.set(scope, cue?.id);
    else translationCue = cue?.id;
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
    const value = (dictating ? currentAttempt()?.value : drafts[selected?.id]) ?? '';
    renderSource();
    if (input.value !== value) input.value = value;
    renderSaveStatus();
    renderDictationResult();
    const index = cues.indexOf(selected);
    previousButton.disabled = index <= 0;
    nextButton.disabled = index < 0 || index >= cues.length - 1;
    replayButton.disabled = !player.ready || player.isAd === true || !selected;
  }

  function renderSource() {
    const translation = episode && video?.translations?.[episode.id];
    renderLearningCaption(source, {
      language: 'en',
      text: mode === 'translate' ? selected?.text ?? '' : '',
      vi: selected ? translation?.lines?.[selected.id]?.vi : undefined,
      registry: translation?.characterRegistry,
      colorNames: captionSettings.colorNames,
    });
  }

  function renderSaveStatus() {
    let status = '';
    if (mode === 'translate') {
      status = draftWrites.get(`translate:${selected?.id}`)?.status ?? (input.value ? 'Đã lưu nháp' : '');
    } else if (mode === 'dictation') {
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
    const inAllowed = node => Boolean(node && (source.contains(node) || answer.contains(node)));
    if (inAllowed(selection.anchorNode) && inAllowed(selection.focusNode)) return text;
    return selected?.text ?? '';
  }

  function renderLookupLinks() {
    const attempt = currentAttempt();
    const allowed = Boolean(selected?.text?.trim()) && (
      mode === 'translate'
      || (mode === 'dictation' && (Boolean(attempt?.result) || Boolean(attempt?.revealed)))
    );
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
    if (!dictating || !cues.length) {
      renderLookupLinks();
      return;
    }
    const attempt = currentAttempt();
    const canSkip = Boolean(selected) && spokenSet.has(selected.id);
    skipButton.hidden = !canSkip;
    skipButton.textContent = attempt?.skipped ? 'Hủy bỏ qua' : 'Bỏ qua câu này';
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
    if (videoChanged) mode = nextVideo?.studyProgress?.mode ?? 'prepare';
    video = nextVideo;
    episode = nextEpisode;
    const key = nextCues.length ? `${video.videoId}/${episode.id}/${episode.srtVersion}/${episode.startCueId}/${episode.endCueId}` : '';
    if (key !== scope) {
      scope = key;
      if (cancelPlayback('scope-change')) pauseForNavigation();
      cues = nextCues;
      spokenCues = cues.filter(cue => checkDictation(cue.text, '').expectedCount).map(cue => cue.id);
      spokenSet = new Set(spokenCues);
      renderedTime = undefined;
      playing = null;
      const saved = video?.studyProgress?.episodes?.[episode?.id];
      const resume = saved?.srtVersion === episode?.srtVersion ? saved : undefined;
      watched = !!resume?.watchedRange && resume.watchedRange === `${episode.startCueId}:${episode.endCueId}`;
      drafts = { ...resume?.drafts };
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
          revealed: false,
        });
      }
      dictationAttempts.set(scope, restoredDictation);
      if (resume?.dictationCueId) dictationPositions.set(scope, resume.dictationCueId);
      else dictationPositions.delete(scope);
      translationCue = resume?.cueId;
      const cueId = mode === 'dictation' ? dictationPositions.get(scope) ?? translationCue : translationCue;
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
    const savedMode = mode;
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
      if (attempt) attempt.status = savedMode === 'dictation' ? 'Đã lưu' : 'Đã lưu nháp';
    } catch {
      if (attempt) attempt.status = 'Chưa lưu được. Hãy thử lại.';
    }
    if (attempt && targetScope === scope && draftWrites.get(trackKey) === attempt && selected && trackKey === `${mode}:${selected.id}`) {
      renderSaveStatus();
    }
  }

  function persistDictationAttempt(cueId) {
    const attempt = dictationAttempts.get(scope)?.get(cueId);
    if (!episode || !video || !attempt) return;
    void persist({
      dictationCueId: cueId,
      dictationAttempt: {
        cueId,
        value: attempt.value ?? '',
        ...(attempt.checkedValue !== undefined ? { checkedValue: attempt.checkedValue } : {}),
        skipped: Boolean(attempt.skipped),
      },
    }, `dictation:${cueId}`);
  }

  function selectCue(cue) {
    if (!cue) return;
    const running = cancelPlayback('manual-seek');
    if (running || [1, 3].includes(player.playerState)) pauseForNavigation();
    renderSelected(cue);
    if (player.ready && !player.isAd) player.seekTo(cue.startMs / 1000);
    if (mode === 'translate') void persist({ cueId: cue.id });
    else if (mode === 'dictation') void persist({ dictationCueId: cue.id });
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

  for (const [value, button] of modeButtons) button.addEventListener('click', () => {
    if (mode === value) return;
    const wasPracticing = practicesCue();
    const currentCue = mode === 'understand' && value === 'translate' ? playing : null;
    const switchingExercise = mode === 'dictation' || value === 'dictation';
    mode = value;
    const running = cancelPlayback('mode-change');
    if (running || (wasPracticing || practicesCue()) && [1, 3].includes(player.playerState)) pauseForNavigation();
    if (mode !== 'prepare') player.hideCaptions();
    if (currentCue) {
      renderSelected(currentCue);
    } else if (switchingExercise) {
      const cueId = mode === 'dictation' ? dictationPositions.get(scope) ?? translationCue : translationCue;
      renderSelected(cues.find(cue => cue.id === cueId) ?? cues[0]);
    }
    renderMode();
    if (mode === 'dictation') {
      const targetId = dictationPositions.get(scope) ?? selected?.id;
      void persist(targetId ? { mode, dictationCueId: targetId } : { mode });
    } else {
      void persist(currentCue ? { mode, cueId: currentCue.id } : { mode });
    }
  });
  episodeSelect.addEventListener('change', async () => {
    episodeSelect.disabled = true;
    await selectEpisode(episodeSelect.value);
    episodeSelect.disabled = false;
    episodeSelect.value = episode?.id ?? '';
  });
  input.addEventListener('input', () => {
    if (!selected) return;
    if (mode === 'dictation') {
      updateAttempt({ value: input.value, revealed: false, skipped: false });
      persistDictationAttempt(selected.id);
      if (!answer.hidden) renderDictationResult();
      else renderDictationControls();
      renderTasks();
      return;
    }
    drafts[selected.id] = input.value;
    void persist({ cueId: selected.id, draft: input.value }, `translate:${selected.id}`);
    renderTasks();
  });
  previousButton.addEventListener('click', () => selectCue(cues[cues.indexOf(selected) - 1]));
  replayButton.addEventListener('click', replay);
  nextButton.addEventListener('click', () => selectCue(cues[cues.indexOf(selected) + 1]));
  skipButton.addEventListener('click', () => {
    if (mode !== 'dictation' || !selected || !spokenSet.has(selected.id)) return;
    const wasSkipped = Boolean(currentAttempt()?.skipped);
    if (wasSkipped) {
      updateAttempt({ skipped: false });
      persistDictationAttempt(selected.id);
      renderDictationResult();
      renderSaveStatus();
      renderTasks();
      return;
    }
    const index = cues.indexOf(selected);
    const skippedId = selected.id;
    updateAttempt({ skipped: true, revealed: false });
    persistDictationAttempt(skippedId);
    renderTasks();
    if (index >= 0 && index < cues.length - 1) selectCue(cues[index + 1]);
    else {
      renderDictationResult();
      renderSaveStatus();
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
    if (event.key !== 'Enter' || event.isComposing) return;
    if (event.ctrlKey) {
      event.preventDefault();
      replay();
    } else if (mode === 'dictation' && selected) {
      event.preventDefault();
      updateAttempt({ value: input.value, checkedValue: input.value, result: checkDictation(selected.text, input.value), revealed: false, skipped: false });
      persistDictationAttempt(selected.id);
      renderDictationResult();
      renderTasks();
    }
  });

  function resetPlayback() {
    currentMs = null;
    canShowVideo = false;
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
    if (event.type !== 'telemetry' && event.type !== 'state') return;
    const sampleMs = event.type === 'telemetry' && event.currentTime !== null ? Math.round(event.currentTime * 1000) : null;
    const previousMs = currentMs;
    const previousState = lastPlayerState;
    if (event.playerState !== null && !event.isAd) lastPlayerState = event.playerState;
    if (!event.isAd && (event.playerState === 0 || event.playerState === 2)) navigationPausePending = false;
    if (event.isAd || event.playerState === 0) currentMs = null;
    else if (sampleMs !== null) currentMs = sampleMs;
    if (!event.isAd && !navigationPausePending && !playback.range && event.playerState === 1 && previousState !== 1) startPractice();
    if (mode === 'understand' && !watched && cues.length && !event.isAd && previousState === 1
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
