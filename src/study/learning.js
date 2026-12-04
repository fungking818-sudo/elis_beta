import { SegmentPlayback } from '../video/playback.js';
import { checkDictation } from './dictation.js';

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

function shortTime(ms) {
  const seconds = Math.floor(ms / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

export function createLearningView({ document, player, saveProgress, selectEpisode }) {
  const byId = id => document.getElementById(id);
  const modes = byId('learning-modes');
  const workspace = modes.closest('.workspace');
  const episodeSelect = byId('learning-episode');
  const caption = byId('learning-caption');
  const captionStatus = byId('learning-caption-status');
  const sidebar = byId('learning-sidebar');
  const sidebarHeading = byId('learning-heading');
  const cuePicker = byId('learning-cue-picker');
  const list = byId('learning-cues');
  const input = byId('learning-draft');
  const inputLabel = byId('learning-input-label');
  const source = byId('learning-source');
  const saveStatus = byId('learning-save-status');
  const previousButton = byId('learning-previous');
  const replayButton = byId('learning-replay');
  const nextButton = byId('learning-next');
  const position = byId('learning-position');
  const feedback = byId('dictation-feedback');
  const feedbackStatus = byId('dictation-status');
  const words = byId('dictation-words');
  const showAnswer = byId('dictation-show-answer');
  const answer = byId('dictation-answer');
  const playback = new SegmentPlayback();
  const buttons = new Map();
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
  let drafts = {};

  function showCaption() {
    if (currentMs !== renderedTime) {
      renderedTime = currentMs;
      const next = currentMs === null ? null : cueAt(cues, currentMs);
      if (next !== playing) {
        buttons.get(playing?.id)?.classList.remove('is-playing');
        playing = next;
        const button = buttons.get(playing?.id);
        button?.classList.add('is-playing');
        if (mode === 'translate' && button && document.activeElement !== input && !list.contains(document.activeElement)) {
          const row = button.getBoundingClientRect();
          const bounds = list.getBoundingClientRect();
          if (row.top < bounds.top) list.scrollTop += row.top - bounds.top;
          else if (row.bottom > bounds.bottom) list.scrollTop += row.bottom - bounds.bottom;
        }
      }
    }
    const vi = playing && episode && video?.translations?.[episode.id]?.lines?.[playing.id]?.vi;
    const text = mode === 'understand' ? vi : mode === 'translate' ? playing?.text : '';
    if (caption.textContent !== (text ?? '')) caption.textContent = text ?? '';
    caption.hidden = !text;
    captionStatus.hidden = !(mode === 'understand' && playing && !vi);
  }

  function renderMode() {
    const dictating = mode === 'dictation';
    workspace.dataset.learningMode = cues.length ? mode : 'prepare';
    modes.hidden = !cues.length;
    sidebar.hidden = (mode !== 'translate' && !dictating) || !cues.length;
    sidebarHeading.textContent = dictating ? 'Nghe chép' : 'Tự dịch';
    cuePicker.hidden = dictating;
    source.hidden = dictating;
    inputLabel.textContent = dictating ? 'Gõ tiếng Anh, rồi bấm Enter' : 'Bản dịch của bạn';
    input.setAttribute('aria-describedby', dictating ? 'dictation-status' : 'learning-source');
    input.enterKeyHint = dictating ? 'done' : 'enter';
    for (const [value, button] of modeButtons) button.setAttribute('aria-pressed', String(value === mode));
    renderEditor();
    showCaption();
  }

  function renderSelected(cue) {
    buttons.get(selected?.id)?.removeAttribute('aria-current');
    selected = cue;
    buttons.get(selected?.id)?.setAttribute('aria-current', 'true');
    if (mode === 'dictation') dictationPositions.set(scope, cue?.id);
    else translationCue = cue?.id;
    renderEditor();
  }

  function renderEditor() {
    const dictating = mode === 'dictation';
    const value = (dictating ? currentAttempt()?.value : drafts[selected?.id]) ?? '';
    source.textContent = dictating ? '' : selected?.text ?? '';
    if (input.value !== value) input.value = value;
    renderSaveStatus();
    renderDictationResult();
    const index = cues.indexOf(selected);
    previousButton.disabled = index <= 0;
    nextButton.disabled = index < 0 || index >= cues.length - 1;
    replayButton.disabled = !player.ready || player.isAd === true || !selected;
    position.textContent = index < 0 ? '' : `${index + 1}/${cues.length}`;
  }

  function renderSaveStatus() {
    const status = mode === 'translate'
      ? draftWrites.get(selected?.id)?.status ?? (input.value ? 'Đã lưu nháp' : '') : '';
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
  }

  function setContext(nextVideo, nextEpisode, nextCues) {
    const videoChanged = video?.videoId !== nextVideo?.videoId;
    if (videoChanged) mode = nextVideo?.studyProgress?.mode ?? 'prepare';
    video = nextVideo;
    episode = nextEpisode;
    const key = nextCues.length ? `${video.videoId}/${episode.id}/${episode.srtVersion}/${episode.startCueId}/${episode.endCueId}` : '';
    if (key !== scope) {
      scope = key;
      playback.cancel('scope-change');
      cues = nextCues;
      renderedTime = undefined;
      playing = null;
      const saved = video?.studyProgress?.episodes?.[episode?.id];
      const resume = saved?.srtVersion === episode?.srtVersion ? saved : undefined;
      drafts = { ...resume?.drafts };
      draftWrites.clear();
      buttons.clear();
      list.replaceChildren(...cues.map((cue, index) => {
        const row = document.createElement('li');
        const button = document.createElement('button');
        button.type = 'button';
        button.dataset.cueId = cue.id;
        button.textContent = `Câu ${index + 1} · ${shortTime(cue.startMs)}`;
        button.addEventListener('click', () => selectCue(cue));
        buttons.set(cue.id, button);
        row.append(button);
        return row;
      }));
      translationCue = resume?.cueId;
      const cueId = mode === 'dictation' ? dictationPositions.get(scope) : translationCue;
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

  async function persist(change, draft = false) {
    const attempt = draft ? { status: 'Đang lưu…' } : null;
    const context = change.cueId ? { episodeId: episode.id, srtVersion: episode.srtVersion } : {};
    if (attempt) {
      draftWrites.set(change.cueId, attempt);
      renderSaveStatus();
    }
    try {
      await saveProgress(video.videoId, { ...context, ...change });
      if (attempt) attempt.status = 'Đã lưu nháp';
    } catch {
      if (attempt) attempt.status = 'Chưa lưu được. Hãy thử lại.';
    }
    if (attempt && draftWrites.get(change.cueId) === attempt && selected?.id === change.cueId) renderSaveStatus();
  }

  function selectCue(cue) {
    if (!cue) return;
    if (playback.cancel('manual-seek') && player.ready && !player.isAd) player.pause();
    renderSelected(cue);
    if (player.ready && !player.isAd) player.seekTo(cue.startMs / 1000);
    if (mode === 'translate') void persist({ cueId: cue.id });
  }

  function replay() {
    if (replayButton.disabled || !selected || !player.playSegment(selected.startMs / 1000)) return;
    playback.begin('sentence', selected, currentMs, performance.now());
    input.focus({ preventScroll: true });
  }

  for (const [value, button] of modeButtons) button.addEventListener('click', () => {
    if (mode === value) return;
    const switchingExercise = mode === 'dictation' || value === 'dictation';
    mode = value;
    playback.cancel('mode-change');
    if (mode !== 'prepare') player.hideCaptions();
    if (switchingExercise) {
      const cueId = mode === 'dictation' ? dictationPositions.get(scope) ?? translationCue : translationCue;
      renderSelected(cues.find(cue => cue.id === cueId) ?? cues[0]);
    }
    renderMode();
    if (mode !== 'dictation') void persist({ mode });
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
      updateAttempt({ value: input.value, revealed: false });
      if (!answer.hidden) renderDictationResult();
      return;
    }
    drafts[selected.id] = input.value;
    void persist({ cueId: selected.id, draft: input.value }, true);
  });
  previousButton.addEventListener('click', () => selectCue(cues[cues.indexOf(selected) - 1]));
  replayButton.addEventListener('click', replay);
  nextButton.addEventListener('click', () => selectCue(cues[cues.indexOf(selected) + 1]));
  showAnswer.addEventListener('click', () => {
    updateAttempt({ revealed: !currentAttempt()?.revealed });
    renderDictationResult();
  });
  input.addEventListener('keydown', event => {
    if (event.key !== 'Enter' || event.isComposing) return;
    if (event.ctrlKey) {
      event.preventDefault();
      replay();
    } else if (mode === 'dictation' && selected) {
      event.preventDefault();
      updateAttempt({ value: input.value, result: checkDictation(selected.text, input.value), revealed: false });
      renderDictationResult();
    }
  });

  function resetPlayback() {
    currentMs = null;
    playback.cancel('reset');
    replayButton.disabled = true;
    showCaption();
  }

  /** @param {PlayerEvent} event */
  function observe(event, matchesVideo = true) {
    if (event.type === 'ready' && mode !== 'prepare') player.hideCaptions();
    if (event.type === 'error' || !matchesVideo) {
      resetPlayback();
      return;
    }
    replayButton.disabled = !player.ready || player.isAd === true || !selected;
    if (event.type !== 'telemetry' && event.type !== 'state') return;
    const sampleMs = event.type === 'telemetry' && event.currentTime !== null ? Math.round(event.currentTime * 1000) : null;
    if (event.isAd || event.playerState === 0) currentMs = null;
    else if (sampleMs !== null) currentMs = sampleMs;
    const events = playback.observe(playback.playbackToken, {
      currentMs: sampleMs, state: event.playerState, isAd: event.isAd,
    }, performance.now());
    if (events.some(event => event.type === 'stop-requested')) player.pause();
    showCaption();
  }

  return { setContext, observe, resetPlayback };
}
