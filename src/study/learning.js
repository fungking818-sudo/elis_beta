import { YOUTUBE_TRANSCRIPT_LABEL } from '../subtitles/youtube.js';
import { SegmentPlayback } from '../video/playback.js';
import { formatTime } from '../video/time.js';
import { normalizeYouTubeTitle } from '../video/url.js';
import { renderLearningCaption, setupCaptionSettings } from './captions.js';
import { createLessonAnalysis } from './lesson-analysis.js';
import { buildDictationFeedbackPrompt, buildReviewFeedbackPrompt, createFeedbackCopy, reviewPromptGroups } from './dictation-prompt.js';
import { analyzeDictation, checkDictation, nextDictationHint } from './dictation.js';
import { buildDictationGroups, findDictationItem, parseDictationGroupId } from './dictation-groups.js';
import { createPracticeDrawer } from './drawer.js';
import { createPopoverMenu } from './popover.js';
import {
  buildReviewQueue, classifyReviewOutcome,
  isValidDateKey, localDateKey, MAX_NEW_PER_DAY, MAX_REVIEW_PER_DAY,
} from './review.js';
import {
  collectLessonMistakes, createRetellTimerState, evaluateRetellPrompt, formatRetellClock, formatTimerClock,
  readRetellTimer, resetRetellTimer, resolveRetellRange, startRetellTimer,
} from './retell.js';
import {
  buildNotePracticePrompt, flattenLibraryNotes, formatNoteMeta, validateNoteSourceMatch,
} from './notes.js';
import {
  applyRangeInState, buildNoteSelectionFragment, createNoteSelectionState, createV7BrushBar,
  removeSelectionInState, selectWholeNoteInState, serializeSelections,
  toggleGoalInState, toggleWordInState,
} from './note-selection.js';
import { createV7NotePromptPanel } from './note-prompt.js';
import { createV7NoteAnalysis } from './note-analysis.js';
import { resolveViewlogActivity } from './viewlog.js';
import {
  isPracticeHereAvailable, isSeekConfirmed, SEEK_CONFIRM_TIMEOUT_MS, setupSubtitleDisplay,
} from './view-controls.js';

/** @typedef {import('../subtitles/srt.js').Cue} Cue */
/** @typedef {import('../storage/library.js').Video} Video */
/** @typedef {import('../storage/library.js').Episode} Episode */
/** @typedef {import('../video/player.js').PlayerEvent} PlayerEvent */
/** @typedef {'prepare' | 'understand' | 'dictation' | 'review'} Mode */

const DICTATION_YT_LEAD_PAD_MS = 300;
const DICTATION_YT_TAIL_PAD_MS = 500;
const WATCH_YT_CAPTION_OFFSET_MS = 500;
const SPEED_CONFIRM_TIMEOUT_MS = 2500;

function formatPlaybackRate(rate) {
  return `${Number(rate)}×`;
}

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

function hasWholeSecondYouTubeTimestamps(cues, fileName) {
  if (fileName !== YOUTUBE_TRANSCRIPT_LABEL || !Array.isArray(cues) || !cues.length) return false;
  return cues.every(cue => cue.startMs % 1000 <= 1);
}

/**
 * Compensate for whole-second floor truncation in YouTube transcript timestamps
 * during continuous Watch playback so captions do not jump before speech finishes,
 * while never shifting backward behind an explicit confirmed seek target (`floorMs`).
 * @param {Cue[]} cues
 * @param {number | null} currentMs
 * @param {string | undefined} fileName
 * @param {{floorMs?: number | null}} [options]
 */
export function resolveWatchCaptionCue(cues, currentMs, fileName, options = {}) {
  if (currentMs === null || !Array.isArray(cues) || !cues.length) return null;
  if (!hasWholeSecondYouTubeTimestamps(cues, fileName)) return cueAt(cues, currentMs);
  const firstStart = cues[0].startMs;
  const minMs = Number.isFinite(options.floorMs) ? Math.max(firstStart, /** @type {number} */ (options.floorMs)) : firstStart;
  const shiftedMs = currentMs >= minMs
    ? Math.max(minMs, currentMs - WATCH_YT_CAPTION_OFFSET_MS)
    : currentMs;
  return cueAt(cues, shiftedMs);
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
  return value === 'understand' || value === 'dictation' || value === 'review' ? value : 'prepare';
}

function clockTime(milliseconds) {
  return formatTime(milliseconds).split('.')[0].replace(/^00:0?/u, '');
}

export function createLearningView({
  document, player, saveProgress, selectEpisode, noteStore, viewlog, gemini,
  seekTimeoutMs = SEEK_CONFIRM_TIMEOUT_MS,
  speedTimeoutMs = SPEED_CONFIRM_TIMEOUT_MS,
}) {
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
  const bilingualButton = byId('toggle-bilingual');
  const subtitleModeButtons = [byId('subtitle-mode-vi'), byId('subtitle-mode-en'), bilingualButton].filter(Boolean);
  const captionVisibilityButton = byId('toggle-caption-visibility');
  const captionVisibilityLabel = byId('toggle-caption-visibility-label');
  const watchMoreToggle = byId('watch-more-toggle');
  const watchMoreMenuEl = byId('watch-more-menu');
  const practiceHereButton = byId('practice-here');
  const practiceReturn = byId('practice-return');
  const watchReview = byId('watch-review');
  const watchContinue = byId('watch-continue');
  const savePositionButton = byId('save-position');
  const restorePositionButton = byId('restore-position');
  const savedPositionStatus = byId('saved-position-status');
  const retellOpenButton = byId('retell-open');
  const retellNudge = byId('retell-nudge');
  const retellNudgeSpeak = byId('retell-nudge-speak');
  const retellNudgeWrite = byId('retell-nudge-write');
  const retellNudgeLater = byId('retell-nudge-later');
  const retellPanel = byId('retell-panel');
  const retellMeta = byId('retell-meta');
  const retellCloseButton = byId('retell-close');
  const retellTabLesson = byId('retell-tab-lesson');
  const retellLessonSection = byId('retell-lesson-section');
  const retellCopyLessonButton = byId('retell-copy-lesson');
  const lessonWriting = byId('lesson-writing');
  const lessonErrors = byId('lesson-errors');
  const reviewLesson = byId('review-lesson');
  const retellTabSpeak = byId('retell-tab-speak');
  const retellTabWrite = byId('retell-tab-write');
  const retellRangeToggle = byId('retell-range-toggle');
  const retellRangeBox = byId('retell-range-box');
  const retellRangeWarning = byId('retell-range-warning');
  const retellStartSelect = byId('retell-start');
  const retellEndSelect = byId('retell-end');
  const retellRangePreview = byId('retell-range-preview');
  const retellRangeFullButton = byId('retell-range-full');
  const retellSpeakSection = byId('retell-speak-section');
  const retellCopySpeakButton = byId('retell-copy-speak');
  const retellWriteSection = byId('retell-write-section');
  const retellDur3Button = byId('retell-dur-3');
  const retellDur5Button = byId('retell-dur-5');
  const retellTimerStartButton = byId('retell-timer-start');
  const retellTimerResetButton = byId('retell-timer-reset');
  const retellTimerClock = byId('retell-timer-clock');
  const retellTimerStatus = byId('retell-timer-status');
  const retellWritingInput = byId('retell-writing');
  const retellCopyWriteButton = byId('retell-copy-write');
  const retellCopyStatus = byId('retell-copy-status');
  const retellFallbackBox = byId('retell-fallback-box');
  const retellFallbackText = byId('retell-fallback-text');
  const noteQuickSaveButton = byId('note-quick-save');
  const notesOpenButton = byId('notes-open');
  const noteQuickStatus = byId('note-quick-status');
  const sidebarNoteSaveButton = byId('sidebar-note-save');
  const sidebarNoteStatus = byId('sidebar-note-status');
  const notesPanel = byId('notes-panel');
  const notesCount = byId('notes-count');
  const notesCloseButton = byId('notes-close');
  const notesStatus = byId('notes-status');
  const notesListView = byId('notes-list-view');
  const notesEmpty = byId('notes-empty');
  const notesList = byId('notes-list');
  const notesPracticeView = byId('notes-practice-view');
  const notesPracticeBackButton = byId('notes-practice-back');
  const notesPracticeMeta = byId('notes-practice-meta');
  const notesPracticeTarget = byId('notes-practice-target');
  const notesPracticeRevealButton = byId('notes-practice-reveal');
  const notesPracticeMeaning = byId('notes-practice-meaning');
  const notesPracticeInput = byId('notes-practice-input');
  const notesPracticeCopyButton = byId('notes-practice-copy');
  const notesPracticeStatus = byId('notes-practice-status');
  const notesPracticeFallbackBox = byId('notes-practice-fallback-box');
  const notesPracticeFallbackText = byId('notes-practice-fallback-text');
  const drawer = createPracticeDrawer(document);
  const sidebarHeading = byId('learning-heading');
  const learningSpeedSelect = /** @type {HTMLSelectElement | null} */ (byId('learning-speed'));
  const reviewBanner = byId('review-banner');
  const reviewQueueStatus = byId('review-queue-status');
  const reviewItemMeta = byId('review-item-meta');
  const reviewEmpty = byId('review-empty');
  const cueFlags = byId('cue-flags');
  const cueStarToggle = byId('cue-star-toggle');
  const cueSuspectToggle = byId('cue-suspect-toggle');
  const sidebarMoreToggle = byId('sidebar-more-toggle');
  const sidebarMoreMenuEl = byId('sidebar-more-menu');
  const sidebarFinishSessionButton = byId('sidebar-finish-session');
  const sidebarSavePositionButton = byId('sidebar-save-position');
  const sessionFinishStatus = byId('session-finish-status');
  const sessionSummaryBox = byId('session-summary');
  const sessionSummaryHeading = byId('session-summary-heading');
  const sessionSummaryMeta = byId('session-summary-meta');
  const sessionUnfinishedDraftBox = byId('session-unfinished-draft');
  const sessionUnfinishedText = byId('session-unfinished-text');
  const sessionReturnDraftButton = byId('session-return-draft');
  const sessionNotesStatus = byId('session-notes-status');
  const sessionNotesEmpty = byId('session-notes-empty');
  const v7SessionBrushHost = byId('v7-session-brush-host');
  const sessionNotesList = byId('session-notes-list');
  const sessionOtherNotesRow = byId('session-other-notes-row');
  const sessionOtherNotesText = byId('session-other-notes-text');
  const sessionOtherNotesOpen = byId('session-other-notes-open');
  const v7SessionPromptHost = byId('v7-session-prompt-host');
  const v7NotesBrushHost = byId('v7-notes-brush-host');
  const v7NotesPromptHost = byId('v7-notes-prompt-host');
  const dictationContinueButton = byId('dictation-continue');
  const sessionReturnWatchButton = byId('session-return-watch');
  const practiceActionsRow = document.querySelector('#learning-sidebar .practice-actions');
  const reviewListenBox = byId('review-listen-box');
  const reviewReadyInputButton = byId('review-ready-input');
  const dictationInputWrap = byId('dictation-input-wrap');
  const reviewOutcomeStatus = byId('review-outcome-status');
  const reviewSuspectBox = byId('review-suspect-box');
  const reviewSuspectSummary = byId('review-suspect-summary');
  const reviewSuspectList = byId('review-suspect-list');
  const input = byId('learning-draft');
  const inputLabel = byId('learning-input-label');
  const navigation = byId('learning-sidebar').querySelector('.learning-navigate');
  const transport = byId('learning-sidebar').querySelector('.learning-transport');
  const sequentialButton = byId('practice-sequential');
  const resultActions = byId('result-actions');
  const hintActions = byId('hint-actions');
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
  const summaryCopy = createFeedbackCopy(document, 'summary');
  const summaryRange = byId('summary-range');
  const reviewContinue = byId('review-continue');
  const checkedCopy = createFeedbackCopy(document, 'checked');
  const feedbackStatus = byId('dictation-status');
  const words = byId('dictation-words');
  const showAnswer = byId('dictation-show-answer');
  const answer = byId('dictation-answer');
  const dictationDetails = byId('dictation-details');
  const dictationActions = byId('dictation-actions');
  const dictationSummary = byId('dictation-summary');
  const dictationHints = byId('dictation-hints');
  const hintLetterButton = byId('dictation-hint-letter');
  const hintWordButton = byId('dictation-hint-word');
  const hintOutput = byId('dictation-hint-output');
  const confirmBox = byId('dictation-confirm');
  const confirmYesButton = byId('dictation-confirm-yes');
  const confirmNoButton = byId('dictation-confirm-no');
  const resetConfirmBox = byId('dictation-reset-confirm');
  const resetConfirmText = byId('dictation-reset-confirm-text');
  const resetConfirmYesButton = byId('dictation-reset-confirm-yes');
  const resetConfirmNoButton = byId('dictation-reset-confirm-no');
  const lookupNav = byId('learning-lookup');
  const lookupContextLabel = byId('lookup-context-label');
  const lookupReplayButton = byId('lookup-replay-cue');
  const lookupLinks = {
    oxford: byId('lookup-oxford'),
    cambridge: byId('lookup-cambridge'),
    youglish: byId('lookup-youglish'),
    deepl: byId('lookup-deepl'),
  };
  let selectedAnswerWord = '';
  const playback = new SegmentPlayback();
  const draftWrites = new Map();
  const dictationAttempts = new Map();
  const dictationPositions = new Map();
  // A one-off exercise shares the answer store, never the sequential cursor.
  let quickPractice = false;
  let reviewOrigin = null;
  let positionWrite = 0;
  const reviewStates = new Map();
  const pendingStars = new Set();
  const priorityStatus = byId('priority-status');
  const retellStates = new Map();
  const retellNudgedScopes = new Set();
  const modeButtons = new Map(['prepare', 'understand', 'dictation', 'review'].map(name => [name, byId(`mode-${name}`)]));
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
  let savedPosition = null;
  let reviewQueue = [];
  let reviewIndex = -1;
  /** @type {'listen' | 'input'} */
  let reviewPhase = 'listen';
  let reviewTurn = null;
  const reviewAnswers = new Map();
  let reviewDay = '';
  let reviewFinished = false;
  let reviewResumeState = null;
  const dictationSessionSubmitted = new Map();
  let dictationFinished = false;
  let dictationResumeState = null;
  let sessionNotesItems = [];
  let otherEpisodeNotesCount = 0;
  let sessionFinishToken = 0;
  let notesPanelSessionId = 0;
  const pendingNoteSaves = new Set();
  let lastSessionNoteError = '';
  const v7Brush = { pronunciation: false, usage: false };
  /** @type {{noteId: string, wordIndex: number, wordText: string} | null} */
  let v7PendingAnchor = null;
  /** @type {Set<() => void>} */
  const v7SelectorCleanups = new Set();
  /** @type {Set<string>} */
  const expandedNoteMoreIds = new Set();
  let noteAudioPlaybackActive = false;
  let retellOpen = false;
  let retellOpener = null;
  let retellTimerInterval = null;
  let retellCopyToken = 0;
  let notesOpen = false;
  let notesOpener = null;
  let notesItems = [];
  let activePracticeNoteId = null;
  let practiceMeaningRevealed = false;
  /** @type {{id: string, revision: string | null} | null} */
  let pendingDeleteNote = null;
  /** @type {Map<string, {value: string, baseRevision: string | null, conflict?: {latestPhrase: string, latestRevision: string | null, deleted?: boolean}}>} */
  const notePhraseDrafts = new Map();
  /** @type {Map<string, {state: import('./note-selection.js').NoteSelectionState, baseRevision: string | null, dirty: boolean, pendingCount: number, conflict?: string}>} */
  const noteSelectionDrafts = new Map();
  /** @type {Map<string, Promise<void>>} */
  const noteSelectionQueues = new Map();
  /** @type {Map<string, import('../storage/library.js').Video>} */
  const noteVideosCache = new Map();
  let onNoteSelectionsChanged = () => {};
  let noteSaveToken = 0;
  let noteCopyToken = 0;
  let noteOpenToken = 0;
  let activeNoteNavToken = null;
  let pendingNoteSeek = null;
  let activeNoteSeekLabel = null;
  let retryNoteSeekLabel = null;
  /** @type {{label: string, targetCueId: string, targetMs: number} | null} */
  let activeSavedPositionSeek = null;
  /** @type {{label: string, targetCueId: string, targetMs: number} | null} */
  let retrySavedPositionSeek = null;
  let watchOffsetFloorMs = null;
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
  /** @type {number | null} */
  let confirmedRate = null;
  /** @type {number[]} */
  let availableRates = [];
  /** @type {number | null} */
  let pendingRate = null;
  let pendingRateTimer = null;
  let draftSelectionForSpeedPointer = null;
  const speedSelects = [learningSpeedSelect].filter(Boolean);
  /** @type {'next' | 'finish' | null} */
  let pendingConfirmAction = null;
  /** @type {{videoId: string | null, episodeId: string | null, scope: string, cueId: string} | null} */
  let pendingResetTarget = null;
  const watchMoreMenu = createPopoverMenu({
    document,
    toggle: watchMoreToggle,
    menu: watchMoreMenuEl,
    getBoundary: () => document.fullscreenElement || document.documentElement,
    preferUp: () => false,
    onBeforeOpen: () => sidebarMoreMenu.close(),
  });
  const sidebarMoreMenu = createPopoverMenu({
    document,
    toggle: sidebarMoreToggle,
    menu: sidebarMoreMenuEl,
    getBoundary: () => byId('learning-sidebar') || document.documentElement,
    preferUp: () => false,
    onBeforeOpen: () => {
      watchMoreMenu.close();
      hintMenu.close();
    },
  });
  const hintMenu = createPopoverMenu({
    document,
    toggle: byId('hint-toggle'),
    menu: dictationHints,
    getBoundary: () => byId('learning-sidebar'),
    preferUp: () => true,
    onBeforeOpen: () => sidebarMoreMenu.close(),
  });
  let dictationItems = [];
  let spokenCues = [];
  let spokenSet = new Set();
  let spokenSourceSet = new Set();
  let watched = false;
  let lastPlayerState = null;
  let navigationPausePending = false;
  let watchdog;
  let renderedCaption;
  let captionTemporarilyHidden = false;
  let writeQueue = Promise.resolve();
  const captionSettings = setupCaptionSettings({ controls: byId('caption-settings'), caption, onChange: () => {
    showCaption();
    updateCaptionOverflow();
  } });
  const subtitleDisplay = setupSubtitleDisplay({
    button: bilingualButton,
    buttons: subtitleModeButtons,
    isHidden: () => captionTemporarilyHidden,
    onChange: () => {
      captionTemporarilyHidden = false;
      renderCaptionVisibilityButton();
      showCaption();
    },
  });
  function renderCaptionVisibilityButton() {
    if (!captionVisibilityButton) return;
    const hidden = captionTemporarilyHidden;
    subtitleDisplay.render();
    const action = hidden ? 'Show subtitles' : 'Hide subtitles';
    captionVisibilityButton.setAttribute('aria-label', `${action} (Elis)`);
    captionVisibilityButton.title = hidden
      ? 'Show Elis subtitles with your saved preferences'
      : 'Temporarily hide Elis subtitles (keeps saved preferences)';
    const visibleIcon = captionVisibilityButton.querySelector('.icon-caption-visible');
    const hiddenIcon = captionVisibilityButton.querySelector('.icon-caption-hidden');
    if (visibleIcon instanceof SVGElement) visibleIcon.toggleAttribute('hidden', hidden);
    if (hiddenIcon instanceof SVGElement) hiddenIcon.toggleAttribute('hidden', !hidden);
    if (captionVisibilityLabel) captionVisibilityLabel.textContent = action;
  }
  captionVisibilityButton?.addEventListener('click', () => {
    captionTemporarilyHidden = !captionTemporarilyHidden;
    renderCaptionVisibilityButton();
    showCaption();
  });
  renderCaptionVisibilityButton();
  new document.defaultView.ResizeObserver(updateCaptionOverflow).observe(caption);

  const practicesCue = () => mode === 'dictation' || mode === 'review';

  const analysisPanel = createLessonAnalysis(document, gemini, analysisSource);

  function getTodayKey() {
    const override = document.defaultView?.__elisToday;
    return isValidDateKey(override) ? override : localDateKey(new Date(getNowMs()));
  }

  function getNowMs() {
    const customNow = document.defaultView?.__elisNow;
    return typeof customNow === 'function' ? customNow() : Date.now();
  }

  function syncViewlogActivity() {
    if (!viewlog) return;
    const hasValidSource = Boolean(video && episode && cues.length > 0);
    const retellTab = scope && retellStates.has(scope) ? retellStates.get(scope).tab : 'speak';
    const activity = resolveViewlogActivity({
      mode,
      hasValidSource,
      retellOpen,
      retellTab,
      notesOpen,
    });
    viewlog.syncActivity({ activity, sourceKey: hasValidSource ? scope : '' });
  }

  function currentRetellState() {
    if (!retellStates.has(scope)) {
      retellStates.set(scope, {
        tab: 'lesson',
        writing: '',
        writingRange: null,
        timer: createRetellTimerState(3),
        startCueId: null,
        endCueId: null,
        rangeOpen: false,
      });
    }
    return retellStates.get(scope);
  }

  function stopRetellTimerInterval() {
    if (retellTimerInterval !== null) {
      document.defaultView.clearInterval(retellTimerInterval);
      retellTimerInterval = null;
    }
  }

  function clearRetellCopyFeedback() {
    retellCopyToken++;
    if (retellCopyStatus) {
      retellCopyStatus.hidden = true;
      retellCopyStatus.textContent = '';
    }
    if (retellFallbackBox) retellFallbackBox.hidden = true;
    if (retellFallbackText) retellFallbackText.value = '';
  }

  function resetLessonOptions() {
    lessonWriting.checked = false;
    lessonErrors.checked = false;
  }

  function hideRetellSurface(restoreFocus = false) {
    resetLessonOptions();
    const wasOpen = retellOpen;
    retellOpen = false;
    if (mode === 'understand') analysisPanel.clear();
    stopRetellTimerInterval();
    clearRetellCopyFeedback();
    if (retellPanel) retellPanel.hidden = true;
    if (retellNudge && mode !== 'understand') retellNudge.hidden = true;
    if (restoreFocus && wasOpen) {
      const target = retellOpener && retellOpener.isConnected && !retellOpener.hidden && !retellOpener.disabled && !retellOpener.closest?.('[inert]')
        ? retellOpener
        : byId('frame-actions-handle');
      if (target && !target.hidden && !target.disabled) target.focus({ preventScroll: true });
    }
    if (!retellOpen) retellOpener = null;
    syncViewlogActivity();
  }

  function syncRetellRangeOptions() {
    if (!retellStartSelect || !retellEndSelect) return;
    const makeOptions = () => cues.map((cue, index) =>
      new Option(`Line ${index + 1} (${formatRetellClock(cue.startMs)})`, cue.id));
    retellStartSelect.replaceChildren(...makeOptions());
    retellEndSelect.replaceChildren(...makeOptions());
  }

  function syncRetellTimerInterval(state) {
    const shouldTick = retellOpen && mode === 'understand' && state.tab === 'write' && state.timer.status === 'running';
    if (shouldTick && retellTimerInterval === null) {
      retellTimerInterval = document.defaultView.setInterval(() => {
        if (!retellOpen || mode !== 'understand') {
          stopRetellTimerInterval();
          return;
        }
        renderRetell();
      }, 250);
    } else if (!shouldTick) {
      stopRetellTimerInterval();
    }
  }

  function openRetellPanel(tab, opener) {
    if (mode !== 'understand' || !episode || !cues.length || !retellPanel) return;
    if (notesOpen) hideNotesPanel(false, { cancelOpen: true });
    else cancelPendingNoteOpen();
    const state = currentRetellState();
    state.tab = tab ?? 'lesson';
    resetLessonOptions();
    retellOpen = true;
    retellOpener = opener ?? retellOpenButton;
    if (retellNudge) retellNudge.hidden = true;
    clearRetellCopyFeedback();
    renderRetell();
    syncViewlogActivity();
  }

  function clearNotePracticeCopyFeedback() {
    noteCopyToken++;
    if (notesPracticeStatus) {
      notesPracticeStatus.hidden = true;
      notesPracticeStatus.textContent = '';
    }
    if (notesPracticeFallbackBox) notesPracticeFallbackBox.hidden = true;
    if (notesPracticeFallbackText) notesPracticeFallbackText.value = '';
  }

  function setNotesBanner(message) {
    if (!notesStatus) return;
    notesStatus.textContent = message || '';
    notesStatus.hidden = !message;
  }

  function cancelPendingNoteOpen() {
    noteOpenToken++;
    activeNoteNavToken = null;
    pendingNoteSeek = null;
  }

  function finishNoteSeekStatus(kind) {
    if (!activeNoteSeekLabel) {
      if (kind !== 'timeout') retryNoteSeekLabel = null;
      return;
    }
    const label = activeNoteSeekLabel;
    const pendingText = `Opening clip: ${label}…`;
    activeNoteSeekLabel = null;
    if (kind === 'timeout') {
      retryNoteSeekLabel = label;
    } else {
      retryNoteSeekLabel = null;
    }
    if (!noteQuickStatus || noteQuickStatus.textContent !== pendingText) return;
    if (kind === 'arrived') {
      noteQuickStatus.textContent = `Opened clip: ${label}.`;
      noteQuickStatus.hidden = false;
    } else {
      noteQuickStatus.textContent = '';
      noteQuickStatus.hidden = true;
    }
  }

  function finishSavedPositionSeekStatus(kind) {
    if (!activeSavedPositionSeek) {
      if (kind !== 'timeout') retrySavedPositionSeek = null;
      return;
    }
    const pending = activeSavedPositionSeek;
    const pendingText = `Opening saved spot: ${pending.label}…`;
    activeSavedPositionSeek = null;
    if (kind === 'timeout') {
      retrySavedPositionSeek = pending;
    } else {
      retrySavedPositionSeek = null;
    }
    if (kind === 'arrived') {
      watchOffsetFloorMs = pending.targetMs;
      renderedTime = undefined;
      const targetItem = findDictationItem(dictationItems, pending.targetCueId) ?? cues.find(c => c.id === pending.targetCueId);
      if (targetItem && mode !== 'understand') renderSelected(targetItem);
      if (savedPositionStatus && savedPositionStatus.textContent === pendingText) {
        savedPositionStatus.textContent = `Opened saved spot: ${pending.label}.`;
        savedPositionStatus.hidden = false;
      }
      return;
    }
    if (savedPositionStatus && savedPositionStatus.textContent === pendingText) {
      savedPositionStatus.textContent = '';
      savedPositionStatus.hidden = true;
    }
  }

  function cancelActiveV7Drags() {
    for (const fn of v7SelectorCleanups) {
      try { fn(); } catch { /* ignore */ }
    }
  }

  function disposeV7SelectorCleanups() {
    cancelActiveV7Drags();
    v7SelectorCleanups.clear();
  }

  function cancelV7TransientSelection(rerenderTarget = null) {
    cancelActiveV7Drags();
    if (!v7PendingAnchor) return false;
    v7PendingAnchor = null;
    if (rerenderTarget === 'notes' && mode === 'understand' && notesOpen) renderNotesPanel();
    else if (rerenderTarget === 'summary' && ((mode === 'dictation' && dictationFinished) || (mode === 'review' && reviewFinished))) {
      renderSessionSummary();
    }
    return true;
  }

  function setV7NoteStatus(statusTarget, message) {
    if (statusTarget === sessionNotesStatus) {
      lastSessionNoteError = message;
    }
    if (statusTarget) {
      statusTarget.textContent = message;
      statusTarget.hidden = !message;
    }
  }

  function hideNotesPanel(restoreFocus = false, { cancelOpen = false } = {}) {
    const wasOpen = notesOpen;
    notesOpen = false;
    notesPanelSessionId++;
    disposeV7SelectorCleanups();
    v7PendingAnchor = null;
    activePracticeNoteId = null;
    practiceMeaningRevealed = false;
    pendingDeleteNote = null;
    if (cancelOpen) cancelPendingNoteOpen();
    clearNotePracticeCopyFeedback();
    setNotesBanner('');
    if (notesPanel) notesPanel.hidden = true;
    if (restoreFocus && wasOpen) {
      const target = notesOpener && notesOpener.isConnected && !notesOpener.hidden && !notesOpener.disabled && !notesOpener.closest?.('[inert]')
        ? notesOpener
        : byId('frame-actions-handle');
      if (target && !target.hidden && !target.disabled) target.focus({ preventScroll: true });
    }
    if (!notesOpen) notesOpener = null;
    syncViewlogActivity();
  }

  function renderNoteButtons() {
    const canQuickUnderstand = mode === 'understand' && Boolean(episode) && cues.length > 0
      && Boolean(playing) && canShowVideo && player.ready && player.isAd !== true && !seekPending;
    if (noteQuickSaveButton) noteQuickSaveButton.disabled = !canQuickUnderstand || !noteStore;
    if (notesOpenButton) notesOpenButton.disabled = mode !== 'understand' || !noteStore;
    const canSidebarNote = practicesCue() && Boolean(episode) && Boolean(selected) && Boolean(noteStore)
      && player.isAd !== true && !seekPending;
    if (sidebarNoteSaveButton) sidebarNoteSaveButton.disabled = !canSidebarNote;
  }

  async function refreshNotesList() {
    if (!noteStore) return [];
    const videos = await noteStore.listVideos();
    noteVideosCache.clear();
    for (const v of videos ?? []) {
      if (v?.videoId) noteVideosCache.set(v.videoId, v);
    }
    notesItems = flattenLibraryNotes(videos);
    if (pendingDeleteNote) {
      const current = notesItems.find(item => item.id === pendingDeleteNote.id);
      if (!current || (current.revision ?? null) !== pendingDeleteNote.revision) {
        pendingDeleteNote = null;
        if (notesOpen) {
          setNotesBanner(current
            ? 'Note changed or was recreated in another tab — cancelled delete confirmation.'
            : 'This note was deleted in another tab.');
        }
      }
    }
    return notesItems;
  }

  function renderNotesPractice() {
    if (!notesPracticeView || !notesListView) return;
    const active = activePracticeNoteId ? notesItems.find(item => item.id === activePracticeNoteId) : null;
    if (!active) {
      activePracticeNoteId = null;
      notesPracticeView.hidden = true;
      notesListView.hidden = false;
      return;
    }
    notesListView.hidden = true;
    notesPracticeView.hidden = false;
    notesPracticeMeta.textContent = formatNoteMeta(active);
    const hasPhrase = Boolean(active.phrase?.trim());
    notesPracticeTarget.textContent = hasPhrase ? active.phrase.trim() : active.en;
    notesPracticeRevealButton.setAttribute('aria-expanded', String(practiceMeaningRevealed));
    notesPracticeRevealButton.textContent = practiceMeaningRevealed ? 'Hide meaning' : 'Show meaning';
    notesPracticeMeaning.hidden = !practiceMeaningRevealed;
    notesPracticeMeaning.replaceChildren();
    if (practiceMeaningRevealed) {
      if (hasPhrase) {
        const ctx = document.createElement('p');
        ctx.textContent = `Source line: ${active.en}`;
        notesPracticeMeaning.append(ctx);
      }
      const meaning = document.createElement('p');
      meaning.textContent = active.vi?.trim() ? active.vi.trim() : 'No Vietnamese translation for this note yet.';
      notesPracticeMeaning.append(meaning);
    }
    const hasSentence = Boolean(notesPracticeInput.value.trim());
    notesPracticeCopyButton.disabled = !hasSentence;
  }

  function captureNoteListFocus(container) {
    const active = document.activeElement;
    if (!container || !(active instanceof HTMLElement) || !container.contains(active)) {
      return null;
    }
    const li = active.closest('[data-note-id]');
    const noteId = li?.dataset?.noteId ?? null;
    if (!noteId) return null;
    const scrollEl = container.closest('.notes-panel, .session-summary, #learning-sidebar') || container;
    const scrollTop = scrollEl?.scrollTop ?? 0;
    if (active.dataset.wordIndex !== undefined) {
      return { kind: 'word', noteId, wordIndex: active.dataset.wordIndex, scrollEl, scrollTop };
    }
    if (active.dataset.goal && active.dataset.selectionId) {
      return {
        kind: 'goal',
        noteId,
        selectionId: active.dataset.selectionId,
        goal: active.dataset.goal,
        scrollEl,
        scrollTop,
      };
    }
    if (active.dataset.removeSelectionId) {
      return { kind: 'remove', noteId, selectionId: active.dataset.removeSelectionId, scrollEl, scrollTop };
    }
    if (active.dataset.noteAction) {
      return { kind: 'action', noteId, action: active.dataset.noteAction, scrollEl, scrollTop };
    }
    return null;
  }

  function restoreNoteListFocus(container, saved) {
    if (!container || !saved) return;
    if (saved.scrollEl && typeof saved.scrollTop === 'number') {
      saved.scrollEl.scrollTop = saved.scrollTop;
    }
    const safeNoteId = typeof CSS !== 'undefined' && CSS.escape ? CSS.escape(saved.noteId) : saved.noteId.replace(/"/g, '\\"');
    const card = container.querySelector(`[data-note-id="${safeNoteId}"]`);
    if (!card) return;
    /** @type {HTMLElement | null} */
    let target = null;
    if (saved.kind === 'word') {
      target = card.querySelector(`.v7-word-btn[data-word-index="${saved.wordIndex}"]`);
    } else if (saved.kind === 'goal') {
      target = card.querySelector(`.v7-goal-box[data-selection-id="${saved.selectionId}"][data-goal="${saved.goal}"]`);
    } else if (saved.kind === 'remove') {
      target = card.querySelector(`[data-remove-selection-id="${saved.selectionId}"]`)
        || card.querySelector('.v7-word-btn');
    } else if (saved.kind === 'action') {
      target = card.querySelector(`[data-note-action="${saved.action}"]`);
    }
    if (target instanceof HTMLElement && !target.disabled && !target.hidden) {
      target.focus({ preventScroll: true });
    }
  }

  function getSelectionStateForNote(note) {
    const existing = noteSelectionDrafts.get(note.id);
    if (existing && existing.state.text === note.en) {
      const sameRev = (existing.baseRevision ?? null) === (note.revision ?? null);
      if (existing.conflict || existing.dirty || existing.pendingCount > 0 || sameRev) {
        return existing.state;
      }
    }
    const fresh = createNoteSelectionState(note.en, note.selections);
    noteSelectionDrafts.set(note.id, {
      state: fresh,
      baseRevision: note.revision ?? null,
      dirty: false,
      pendingCount: 0,
    });
    return fresh;
  }

  function resolveNotesForV7Prompt(items) {
    let conflictMessage = '';
    const resolved = items.map((note) => {
      const entry = noteSelectionDrafts.get(note.id);
      if (entry?.conflict && !conflictMessage) {
        conflictMessage = `${entry.conflict} Reload notes before copying or analyzing.`;
      }
      if (entry && entry.state.text === note.en && (entry.dirty || entry.pendingCount > 0 || entry.conflict)) {
        return {
          ...note,
          revision: entry.baseRevision ?? note.revision,
          selections: serializeSelections(entry.state),
        };
      }
      return note;
    });
    return { notes: resolved, conflictMessage };
  }

  async function waitForPendingNoteSelections(entries) {
    const ids = [...new Set((entries ?? []).map((e) => e?.note?.id).filter(Boolean))];
    if (!ids.length) return;
    // Loop because rapid clicks may append new tasks to the per-note queue while waiting.
    for (let pass = 0; pass < 8; pass++) {
      const active = ids.map((id) => noteSelectionQueues.get(id)).filter(Boolean);
      if (!active.length) break;
      await Promise.allSettled(active);
      const stillPending = ids.some((id) => (noteSelectionDrafts.get(id)?.pendingCount ?? 0) > 0);
      if (!stillPending) break;
    }
  }

  function queueNoteSelectionPersist(note, nextState, statusTarget) {
    if (!noteStore?.updateNoteSelections) return;
    const prevEntry = noteSelectionDrafts.get(note.id);
    const expectedRevision = prevEntry?.baseRevision ?? (note.revision ?? null);
    const prevPending = prevEntry?.pendingCount ?? 0;
    const nextEntry = {
      state: nextState,
      baseRevision: expectedRevision,
      dirty: true,
      pendingCount: prevPending + 1,
      ...(prevEntry?.conflict ? { conflict: prevEntry.conflict } : {}),
    };
    noteSelectionDrafts.set(note.id, nextEntry);
    const selections = serializeSelections(nextState);
    note.selections = selections;
    notesItems = notesItems.map((n) => (n.id === note.id ? { ...n, selections } : n));
    sessionNotesItems = sessionNotesItems.map((n) => (n.id === note.id ? { ...n, selections } : n));

    const prevQueue = noteSelectionQueues.get(note.id) ?? Promise.resolve();
    const task = prevQueue.catch(() => {}).then(async () => {
      const currentEntry = noteSelectionDrafts.get(note.id);
      if (!currentEntry) return;
      if (currentEntry.conflict) {
        currentEntry.pendingCount = Math.max(0, currentEntry.pendingCount - 1);
        onNoteSelectionsChanged();
        return;
      }
      const revToUse = currentEntry.baseRevision ?? expectedRevision;
      try {
        const savedVideo = await noteStore.updateNoteSelections(note.videoId, {
          noteKey: note.noteKey,
          selections,
          expectedRevision: revToUse,
        });
        const updatedNote = savedVideo?.notes?.[note.noteKey];
        const latestEntry = noteSelectionDrafts.get(note.id);
        if (latestEntry) {
          latestEntry.pendingCount = Math.max(0, latestEntry.pendingCount - 1);
        }
        if (updatedNote) {
          note.revision = updatedNote.revision;
          const nextRev = updatedNote.revision ?? null;
          // Sync same-tab phrase draft baseRevision so saving phrase afterwards doesn't fake-conflict.
          const phraseDraft = notePhraseDrafts.get(note.id);
          if (phraseDraft && !phraseDraft.conflict && (phraseDraft.baseRevision ?? null) === (revToUse ?? null)) {
            phraseDraft.baseRevision = nextRev;
          }
          if (latestEntry) {
            latestEntry.baseRevision = nextRev;
            delete latestEntry.conflict;
            if (latestEntry.pendingCount === 0) {
              latestEntry.dirty = false;
            }
          }
          const latestSelections = latestEntry && latestEntry.pendingCount > 0
            ? serializeSelections(latestEntry.state)
            : updatedNote.selections;
          note.selections = latestSelections;
          notesItems = notesItems.map((n) => (n.id === note.id ? { ...n, revision: updatedNote.revision, selections: latestSelections } : n));
          sessionNotesItems = sessionNotesItems.map((n) => (n.id === note.id ? { ...n, revision: updatedNote.revision, selections: latestSelections } : n));
        }
        onNoteSelectionsChanged();
      } catch (error) {
        const latestEntry = noteSelectionDrafts.get(note.id);
        if (latestEntry) {
          latestEntry.pendingCount = Math.max(0, latestEntry.pendingCount - 1);
          latestEntry.dirty = true;
          if (error?.code === 'NOTE_CONFLICT') {
            latestEntry.conflict = error.message;
          }
        }
        setV7NoteStatus(
          statusTarget,
          error?.code === 'NOTE_CONFLICT'
            ? `${error.message} Your current selection was kept.`
            : 'Could not save word selection. Please try again.',
        );
        onNoteSelectionsChanged();
      }
    });
    noteSelectionQueues.set(note.id, task);
  }

  function renderV7BrushBar(host, rerenderTarget) {
    if (!host) return;
    const active = rerenderTarget === 'notes'
      ? (mode === 'understand' && notesOpen && !activePracticeNoteId && notesItems.length > 0)
      : (((mode === 'dictation' && dictationFinished) || (mode === 'review' && reviewFinished)) && sessionNotesItems.length > 0);
    host.hidden = !active;
    if (!active) {
      host.replaceChildren();
      return;
    }
    const bar = createV7BrushBar({
      document,
      brush: v7Brush,
      pendingAnchor: v7PendingAnchor,
      onToggleBrush: (goal) => {
        v7Brush[goal] = !v7Brush[goal];
        cancelV7TransientSelection();
        if (rerenderTarget === 'notes') renderNotesPanel();
        else renderSessionSummary();
        const nextBtn = host.querySelector(`[data-brush-goal="${goal}"]`);
        if (nextBtn instanceof HTMLElement) nextBtn.focus({ preventScroll: true });
      },
      onCancelAnchor: () => {
        cancelV7TransientSelection(rerenderTarget);
      },
    });
    host.replaceChildren(bar);
  }

  function resolveLiveNote(note, rerenderTarget) {
    const list = rerenderTarget === 'summary' ? sessionNotesItems : notesItems;
    return list.find((n) => n.id === note.id) ?? note;
  }

  function buildInteractiveNoteSelector(note, { statusTarget, rerender, rerenderTarget }) {
    const state = getSelectionStateForNote(note);
    return buildNoteSelectionFragment({
      document,
      note,
      state,
      brush: v7Brush,
      anchorWordIndex: v7PendingAnchor?.noteId === note.id ? v7PendingAnchor.wordIndex : null,
      registerCleanup: (fn) => { v7SelectorCleanups.add(fn); },
      onWordClick: (wordIndex) => {
        const targetNote = resolveLiveNote(note, rerenderTarget);
        v7PendingAnchor = null;
        setV7NoteStatus(statusTarget, '');
        const current = getSelectionStateForNote(targetNote);
        const next = toggleWordInState(current, wordIndex);
        targetNote.selections = serializeSelections(next);
        queueNoteSelectionPersist(targetNote, next, statusTarget);
        onNoteSelectionsChanged();
        rerender();
      },
      onTouchAnchorChange: (anchor) => {
        v7PendingAnchor = anchor ? { noteId: note.id, ...anchor } : null;
        rerender();
      },
      onRangeApply: (startIndex, endIndex) => {
        const targetNote = resolveLiveNote(note, rerenderTarget);
        v7PendingAnchor = null;
        const current = getSelectionStateForNote(targetNote);
        const res = applyRangeInState(current, startIndex, endIndex, v7Brush);
        if (res.status === 'overlap') {
          setV7NoteStatus(statusTarget, res.message);
          rerender();
          return;
        }
        if (res.changed) {
          setV7NoteStatus(statusTarget, '');
          targetNote.selections = serializeSelections(res.state);
          queueNoteSelectionPersist(targetNote, res.state, statusTarget);
          onNoteSelectionsChanged();
        }
        rerender();
      },
      onGoalClick: (itemId, goal) => {
        const targetNote = resolveLiveNote(note, rerenderTarget);
        setV7NoteStatus(statusTarget, '');
        const current = getSelectionStateForNote(targetNote);
        const next = toggleGoalInState(current, itemId, goal);
        targetNote.selections = serializeSelections(next);
        queueNoteSelectionPersist(targetNote, next, statusTarget);
        onNoteSelectionsChanged();
        rerender();
      },
      onRemoveSelection: (itemId) => {
        const targetNote = resolveLiveNote(note, rerenderTarget);
        if (v7PendingAnchor?.noteId === targetNote.id) v7PendingAnchor = null;
        setV7NoteStatus(statusTarget, '');
        const current = getSelectionStateForNote(targetNote);
        const next = removeSelectionInState(current, itemId);
        targetNote.selections = serializeSelections(next);
        queueNoteSelectionPersist(targetNote, next, statusTarget);
        onNoteSelectionsChanged();
        rerender();
      },
    });
  }

  function applyWholeNoteSelection(note, { statusTarget, rerender, rerenderTarget }) {
    const targetNote = resolveLiveNote(note, rerenderTarget);
    if (v7PendingAnchor?.noteId === targetNote.id) v7PendingAnchor = null;
    const current = getSelectionStateForNote(targetNote);
    const res = selectWholeNoteInState(current, v7Brush);
    if (res.status === 'overlap') {
      setV7NoteStatus(statusTarget, res.message);
      rerender();
      return;
    }
    if (res.changed) {
      setV7NoteStatus(statusTarget, '');
      targetNote.selections = serializeSelections(res.state);
      queueNoteSelectionPersist(targetNote, res.state, statusTarget);
      onNoteSelectionsChanged();
    }
    rerender();
  }

  const v7PromptPanel = createV7NotePromptPanel({
    document,
    noteStore,
    waitForPending: waitForPendingNoteSelections,
    getState: () => {
      if (mode === 'dictation' && dictationFinished && v7SessionPromptHost) {
        const { notes, conflictMessage } = resolveNotesForV7Prompt(sessionNotesItems);
        return {
          host: v7SessionPromptHost,
          key: `dictation-finish:${scope}:${sessionFinishToken}`,
          notes,
          videosById: noteVideosCache,
          conflictMessage,
        };
      }
      if (mode === 'review' && reviewFinished && v7SessionPromptHost) {
        const { notes, conflictMessage } = resolveNotesForV7Prompt(sessionNotesItems);
        return {
          host: v7SessionPromptHost,
          key: `review-finish:${scope}:${sessionFinishToken}`,
          notes,
          videosById: noteVideosCache,
          conflictMessage,
        };
      }
      if (mode === 'understand' && notesOpen && !activePracticeNoteId && v7NotesPromptHost) {
        const { notes, conflictMessage } = resolveNotesForV7Prompt(notesItems);
        return {
          host: v7NotesPromptHost,
          key: `notes-panel:${scope}:${notesPanelSessionId}`,
          notes,
          videosById: noteVideosCache,
          conflictMessage,
        };
      }
      return null;
    },
    onReload: async () => {
      noteSelectionDrafts.clear();
      if (mode === 'dictation' && dictationFinished) {
        lastSessionNoteError = '';
        await refreshSessionNotes('dictation', new Set(dictationSessionSubmitted.keys()));
        renderSessionSummary();
      } else if (mode === 'review' && reviewFinished) {
        lastSessionNoteError = '';
        await refreshSessionNotes('review', new Set(reviewAnswers.keys()));
        renderSessionSummary();
      } else if (mode === 'understand' && notesOpen) {
        notesPanelSessionId++;
        setNotesBanner('');
        await refreshNotesList();
        renderNotesPanel();
      }
    },
  });
  const v7AnalysisPanel = createV7NoteAnalysis({
    document,
    gemini,
    noteStore,
    promptPanel: v7PromptPanel,
    onReload: async () => {
      noteSelectionDrafts.clear();
      if (mode === 'dictation' && dictationFinished) {
        lastSessionNoteError = '';
        await refreshSessionNotes('dictation', new Set(dictationSessionSubmitted.keys()));
        renderSessionSummary();
      } else if (mode === 'review' && reviewFinished) {
        lastSessionNoteError = '';
        await refreshSessionNotes('review', new Set(reviewAnswers.keys()));
        renderSessionSummary();
      } else if (mode === 'understand' && notesOpen) {
        notesPanelSessionId++;
        setNotesBanner('');
        await refreshNotesList();
        renderNotesPanel();
      }
    },
  });
  function syncV7Panels() {
    v7PromptPanel.sync();
    v7AnalysisPanel.sync();
  }
  onNoteSelectionsChanged = () => syncV7Panels();

  function renderNotesPanel() {
    if (!notesPanel) return;
    if (mode !== 'understand') {
      hideNotesPanel(false);
      return;
    }
    notesPanel.hidden = !notesOpen;
    if (!notesOpen) {
      syncV7Panels();
      return;
    }
    if (notesCount) notesCount.textContent = notesItems.length ? `(${notesItems.length})` : '';
    if (activePracticeNoteId) {
      renderNotesPractice();
      return;
    }
    notesPracticeView.hidden = true;
    notesListView.hidden = false;
    notesEmpty.hidden = notesItems.length > 0;
    disposeV7SelectorCleanups();
    renderV7BrushBar(v7NotesBrushHost, 'notes');
    const savedFocus = captureNoteListFocus(notesList);
    notesList.replaceChildren(...notesItems.map((note, noteIndex) => {
      const li = document.createElement('li');
      li.className = 'notes-item';
      li.dataset.noteId = note.id;
      const meta = document.createElement('p');
      meta.className = 'notes-item-meta';
      meta.textContent = formatNoteMeta(note);
      const en = document.createElement('p');
      en.className = 'notes-item-en visually-hidden';
      en.textContent = note.en;
      const selector = buildInteractiveNoteSelector(note, {
        statusTarget: notesStatus,
        rerender: () => renderNotesPanel(),
        rerenderTarget: 'notes',
      });
      li.append(meta, en, selector);
      if (note.vi?.trim()) {
        const vi = document.createElement('p');
        vi.className = 'notes-item-vi';
        vi.textContent = note.vi.trim();
        li.append(vi);
      }

      const actions = document.createElement('div');
      actions.className = 'notes-item-actions';
      const wholeBtn = document.createElement('button');
      wholeBtn.type = 'button';
      wholeBtn.className = 'v7-whole-btn';
      wholeBtn.dataset.noteAction = 'select-whole';
      wholeBtn.textContent = 'Whole clip';
      wholeBtn.addEventListener('click', () => {
        applyWholeNoteSelection(note, {
          statusTarget: notesStatus,
          rerender: () => renderNotesPanel(),
          rerenderTarget: 'notes',
        });
      });
      const replayBtn = document.createElement('button');
      replayBtn.type = 'button';
      replayBtn.dataset.noteAction = 'replay';
      replayBtn.textContent = 'Replay';
      replayBtn.addEventListener('click', () => { void playNoteAudio(note, notesStatus); });
      const openBtn = document.createElement('button');
      openBtn.type = 'button';
      openBtn.dataset.noteAction = 'open';
      openBtn.textContent = 'Open clip';
      openBtn.addEventListener('click', () => { void openNoteSegment(note); });
      actions.append(replayBtn, wholeBtn, openBtn);
      li.append(actions);

      const draftEntry = notePhraseDrafts.get(note.id);
      const moreDetails = document.createElement('details');
      moreDetails.className = 'notes-more-disclosure';
      const isPendingDelete = Boolean(pendingDeleteNote && pendingDeleteNote.id === note.id);
      if (expandedNoteMoreIds.has(note.id) || Boolean(draftEntry) || isPendingDelete) {
        moreDetails.open = true;
      }
      moreDetails.addEventListener('toggle', () => {
        if (moreDetails.open) expandedNoteMoreIds.add(note.id);
        else expandedNoteMoreIds.delete(note.id);
      });
      const moreSummary = document.createElement('summary');
      moreSummary.className = 'notes-more-summary';
      moreSummary.setAttribute('aria-label', 'More actions');
      moreSummary.textContent = '⋯';
      const moreBody = document.createElement('div');
      moreBody.className = 'notes-more-body';

      const phraseRow = document.createElement('div');
      phraseRow.className = 'notes-phrase-row';
      const phraseInput = document.createElement('input');
      phraseInput.type = 'text';
      phraseInput.id = `note-phrase-input-${noteIndex}`;
      phraseInput.name = `note_phrase_${noteIndex}`;
      phraseInput.value = draftEntry ? draftEntry.value : (note.phrase ?? '');
      phraseInput.placeholder = 'Target phrase (optional)…';
      phraseInput.setAttribute('aria-label', 'Target phrase');
      phraseInput.addEventListener('input', () => {
        const existingDraft = notePhraseDrafts.get(note.id);
        if (existingDraft) {
          existingDraft.value = phraseInput.value;
        } else {
          notePhraseDrafts.set(note.id, {
            value: phraseInput.value,
            baseRevision: note.revision ?? null,
          });
        }
      });
      const savePhraseWithRevision = async (expectedRevision, triggerButton, { isOverwrite = false } = {}) => {
        if (!noteStore) return;
        const draftValue = phraseInput.value;
        if (triggerButton) triggerButton.disabled = true;
        const prevQueue = noteSelectionQueues.get(note.id) ?? Promise.resolve();
        const task = prevQueue.catch(() => {}).then(async () => {
          const latestPhraseDraft = notePhraseDrafts.get(note.id);
          const selEntryBefore = noteSelectionDrafts.get(note.id);
          let revToUse = expectedRevision;
          if (!isOverwrite) {
            if (latestPhraseDraft && !latestPhraseDraft.conflict) {
              revToUse = latestPhraseDraft.baseRevision;
            } else if (!latestPhraseDraft && selEntryBefore && !selEntryBefore.conflict) {
              revToUse = selEntryBefore.baseRevision ?? expectedRevision;
            }
          }
          try {
            const savedVideo = await noteStore.updateNotePhrase(note.videoId, {
              noteKey: note.noteKey,
              phrase: draftValue,
              expectedRevision: revToUse,
            });
            const latestDraft = notePhraseDrafts.get(note.id);
            const nextRevision = savedVideo?.notes?.[note.noteKey]?.revision ?? null;
            // Keep same-tab selection draft revision in sync so selecting words afterwards does not fake-conflict.
            const selEntryAfter = noteSelectionDrafts.get(note.id);
            if (selEntryAfter && !selEntryAfter.conflict && (selEntryAfter.baseRevision ?? null) === (revToUse ?? null)) {
              selEntryAfter.baseRevision = nextRevision;
            }
            note.revision = nextRevision;
            if (!latestDraft || latestDraft.value === draftValue) {
              notePhraseDrafts.delete(note.id);
            } else {
              notePhraseDrafts.set(note.id, { value: latestDraft.value, baseRevision: nextRevision });
            }
            await refreshNotesList();
            setNotesBanner('Saved target phrase.');
            renderNotesPanel();
          } catch (error) {
            if (error?.code === 'NOTE_CONFLICT') {
              await refreshNotesList();
              const latestNote = notesItems.find(item => item.id === note.id);
              const currentDraft = notePhraseDrafts.get(note.id);
              const preservedValue = currentDraft ? currentDraft.value : draftValue;
              const preservedBase = currentDraft ? currentDraft.baseRevision : revToUse;
              if (latestNote) {
                notePhraseDrafts.set(note.id, {
                  value: preservedValue,
                  baseRevision: preservedBase,
                  conflict: {
                    latestPhrase: latestNote.phrase ?? '',
                    latestRevision: latestNote.revision ?? null,
                  },
                });
              } else {
                notePhraseDrafts.delete(note.id);
              }
              setNotesBanner(latestNote
                ? `${error.message} Saved value: "${latestNote.phrase || '(empty)'}". Your draft was kept.`
                : error.message);
              renderNotesPanel();
            } else {
              setNotesBanner('Could not save phrase. Please try again.');
              if (triggerButton) triggerButton.disabled = false;
            }
          }
        });
        noteSelectionQueues.set(note.id, task);
        await task;
      };
      const savePhraseButton = document.createElement('button');
      savePhraseButton.type = 'button';
      savePhraseButton.textContent = 'Save phrase';
      savePhraseButton.addEventListener('click', () => {
        const currentDraft = notePhraseDrafts.get(note.id);
        const expectedRevision = currentDraft ? currentDraft.baseRevision : (note.revision ?? null);
        void savePhraseWithRevision(expectedRevision, savePhraseButton);
      });
      phraseRow.append(phraseInput, savePhraseButton);
      moreBody.append(phraseRow);

      if (draftEntry?.conflict) {
        const conflictBox = document.createElement('div');
        conflictBox.className = 'notes-delete-confirm';
        conflictBox.setAttribute('role', 'status');
        const info = document.createElement('span');
        info.textContent = `Latest saved: ${note.phrase ? `"${note.phrase}"` : '(empty)'}`;
        const useLatest = document.createElement('button');
        useLatest.type = 'button';
        useLatest.textContent = 'Use latest';
        useLatest.addEventListener('click', () => {
          notePhraseDrafts.delete(note.id);
          setNotesBanner('Loaded latest phrase.');
          renderNotesPanel();
        });
        const overwrite = document.createElement('button');
        overwrite.type = 'button';
        overwrite.textContent = 'Overwrite with draft';
        overwrite.addEventListener('click', () => {
          void savePhraseWithRevision(note.revision ?? null, overwrite, { isOverwrite: true });
        });
        conflictBox.append(info, useLatest, overwrite);
        moreBody.append(conflictBox);
      }

      const secondaryActions = document.createElement('div');
      secondaryActions.className = 'notes-more-actions';
      const practiceBtn = document.createElement('button');
      practiceBtn.type = 'button';
      practiceBtn.textContent = 'Practice sentence';
      practiceBtn.addEventListener('click', () => {
        cancelPendingNoteOpen();
        activePracticeNoteId = note.id;
        practiceMeaningRevealed = false;
        notesPracticeInput.value = '';
        clearNotePracticeCopyFeedback();
        setNotesBanner('');
        renderNotesPanel();
      });
      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.textContent = 'Delete';
      delBtn.addEventListener('click', () => {
        pendingDeleteNote = { id: note.id, revision: note.revision ?? null };
        renderNotesPanel();
      });
      secondaryActions.append(practiceBtn, delBtn);
      moreBody.append(secondaryActions);

      if (isPendingDelete) {
        const capturedDelete = { ...pendingDeleteNote };
        const confirmRow = document.createElement('div');
        confirmRow.className = 'notes-delete-confirm';
        confirmRow.setAttribute('role', 'alertdialog');
        const label = document.createElement('span');
        label.textContent = 'Delete this note?';
        const yes = document.createElement('button');
        yes.type = 'button';
        yes.textContent = 'Confirm delete';
        yes.addEventListener('click', async () => {
          if (!noteStore) return;
          yes.disabled = true;
          try {
            await noteStore.deleteNote(note.videoId, {
              noteKey: note.noteKey,
              expectedRevision: capturedDelete.revision,
            });
            pendingDeleteNote = null;
            notePhraseDrafts.delete(note.id);
            expandedNoteMoreIds.delete(note.id);
            await refreshNotesList();
            setNotesBanner('Deleted note.');
            renderNotesPanel();
          } catch (error) {
            pendingDeleteNote = null;
            if (error?.code === 'NOTE_CONFLICT') {
              await refreshNotesList();
              setNotesBanner(error.message);
              renderNotesPanel();
            } else {
              setNotesBanner('Could not delete note. Please try again.');
              yes.disabled = false;
            }
          }
        });
        const cancel = document.createElement('button');
        cancel.type = 'button';
        cancel.textContent = 'Cancel';
        cancel.addEventListener('click', () => {
          pendingDeleteNote = null;
          renderNotesPanel();
        });
        confirmRow.append(label, yes, cancel);
        moreBody.append(confirmRow);
      }

      moreDetails.append(moreSummary, moreBody);
      li.append(moreDetails);
      return li;
    }));
    restoreNoteListFocus(notesList, savedFocus);
    syncV7Panels();
  }

  async function openNotesPanel(opener) {
    if (mode !== 'understand' || !noteStore || !notesPanel) return;
    if (retellOpen) hideRetellSurface(false);
    cancelPendingNoteOpen();
    notesOpen = true;
    notesPanelSessionId++;
    notesOpener = opener ?? notesOpenButton;
    activePracticeNoteId = null;
    practiceMeaningRevealed = false;
    pendingDeleteNote = null;
    clearNotePracticeCopyFeedback();
    setNotesBanner('');
    try {
      await refreshNotesList();
    } catch {
      setNotesBanner('Could not load Notebook. Please try again.');
    }
    if (!notesOpen || mode !== 'understand') return;
    renderNotesPanel();
    syncViewlogActivity();
  }

  async function quickSaveCurrentNote(sourceArea) {
    if (!noteStore || !video || !episode) return;
    const isWatch = sourceArea === 'watch';
    const targetCue = isWatch ? playing : selected;
    if (!targetCue) return;
    if (player.isAd === true || seekPending) return;
    if (isWatch && (!canShowVideo || !player.ready)) return;
    const targetVideoId = video.videoId;
    const targetEpisodeId = episode.id;
    const targetSrtVersion = episode.srtVersion;
    const targetCueIds = Array.isArray(targetCue.cueIds) && targetCue.cueIds.length > 1
      ? [...targetCue.cueIds]
      : undefined;
    const targetCueId = targetCueIds ? targetCue.id : (targetCue.anchorCueId ?? targetCue.id);
    const targetScope = scope;
    const targetMode = mode;
    const token = ++noteSaveToken;
    const stillHere = () => token === noteSaveToken && targetScope === scope && mode === targetMode
      && (isWatch || selected === targetCue);
    const statusEl = isWatch ? noteQuickStatus : sidebarNoteStatus;
    statusEl.hidden = true;
    lastSessionNoteError = '';
    const savePromise = (async () => {
      try {
        const res = await noteStore.saveNote(targetVideoId, {
          episodeId: targetEpisodeId,
          srtVersion: targetSrtVersion,
          cueId: targetCueId,
          ...(targetCueIds ? { cueIds: targetCueIds } : {}),
        });
        if (token !== noteSaveToken) return;
        if (notesOpen && mode === 'understand') {
          await refreshNotesList();
          renderNotesPanel();
        }
        if (statusEl && stillHere()) {
          statusEl.textContent = res.status === 'exists' ? 'Already in Notebook' : 'Added to Notebook';
          statusEl.hidden = false;
        }
      } catch {
        lastSessionNoteError = 'Could not save the selected note. Please try again.';
        if (token !== noteSaveToken) return;
        if (statusEl && stillHere()) {
          statusEl.textContent = 'Could not save note. Please try again.';
          statusEl.hidden = false;
        }
      }
    })();
    pendingNoteSaves.add(savePromise);
    try {
      await savePromise;
    } finally {
      pendingNoteSaves.delete(savePromise);
    }
  }

  async function playNoteAudio(note, statusTarget) {
    if (!note || !noteStore || !player.ready || player.isAd === true) return false;
    try {
      const latestVideo = await noteStore.getVideo(note.videoId);
      const check = validateNoteSourceMatch(note, latestVideo);
      if (!check.ok) {
        if (statusTarget) {
          statusTarget.textContent = check.message;
          statusTarget.hidden = false;
        }
        return false;
      }
      if (!video || video.videoId !== note.videoId) {
        if (statusTarget) {
          statusTarget.textContent = 'Open the original video to replay this clip.';
          statusTarget.hidden = false;
        }
        return false;
      }
      const pausing = navigationPausePending || [1, 3].includes(player.playerState);
      navigationPausePending = false;
      cancelPlayback('note-replay');
      const range = { startMs: note.startMs, endMs: note.endMs };
      const { playbackToken } = playback.begin('sentence', range, currentMs, performance.now(), pausing);
      const sent = pausing ? player.pause() : player.playSegment(range.startMs / 1000);
      if (!sent) {
        cancelPlayback('start-failed');
        return false;
      }
      noteAudioPlaybackActive = true;
      waitingForCueStart = true;
      watchdog = document.defaultView.setInterval(() => {
        if (!player.isAd) applyPlaybackEvents(playback.checkTimeout(playbackToken, performance.now()));
      }, 250);
      return true;
    } catch {
      if (statusTarget) {
        statusTarget.textContent = 'Could not replay this note clip. Please try again.';
        statusTarget.hidden = false;
      }
      return false;
    }
  }

  function dispatchConfirmedNoteSeek(note) {
    const targetMs = note.startMs;
    if (!player.ready || player.isAd === true || !player.seekTo(targetMs / 1000)) return false;
    watchOffsetFloorMs = targetMs;
    renderedTime = undefined;
    const label = formatNoteMeta(note);
    hideNotesPanel(false);
    if (currentMs !== null && targetMs === currentMs) {
      activeNoteSeekLabel = null;
      retryNoteSeekLabel = null;
      if (noteQuickStatus) {
        noteQuickStatus.textContent = `Opened clip: ${label}.`;
        noteQuickStatus.hidden = false;
      }
      return true;
    }
    armSeek(currentMs, targetMs, false);
    activeNoteSeekLabel = label;
    retryNoteSeekLabel = null;
    if (noteQuickStatus) {
      noteQuickStatus.textContent = `Opening clip: ${label}…`;
      noteQuickStatus.hidden = false;
    }
    return true;
  }

  async function finishPendingNoteSeek() {
    if (!pendingNoteSeek || !noteStore || !player.ready || player.isAd === true) return;
    const pending = pendingNoteSeek;
    pendingNoteSeek = null;
    if (pending.token !== noteOpenToken || mode !== 'understand'
      || video?.videoId !== pending.note.videoId || episode?.id !== pending.note.episodeId) return;
    try {
      const latestVideo = await noteStore.getVideo(pending.note.videoId);
      if (pending.token !== noteOpenToken || mode !== 'understand'
        || video?.videoId !== pending.note.videoId || episode?.id !== pending.note.episodeId) return;
      const check = validateNoteSourceMatch(pending.note, latestVideo);
      if (!check.ok) {
        setNotesBanner(check.message);
        return;
      }
      dispatchConfirmedNoteSeek(pending.note);
    } catch {
      if (pending.token === noteOpenToken) setNotesBanner('Could not load data to open clip. Please try again.');
    }
  }

  async function openNoteSegment(note) {
    if (!noteStore || !note || mode !== 'understand') return;
    const token = ++noteOpenToken;
    activeNoteNavToken = token;
    pendingNoteSeek = null;
    setNotesBanner('');
    try {
      const initialVideo = await noteStore.getVideo(note.videoId);
      if (token !== noteOpenToken || mode !== 'understand') return;
      const initialCheck = validateNoteSourceMatch(note, initialVideo);
      if (!initialCheck.ok) {
        setNotesBanner(initialCheck.message);
        return;
      }
      if (video?.videoId !== note.videoId) {
        await noteStore.openVideo(note.videoId);
        if (token !== noteOpenToken || video?.videoId !== note.videoId) return;
      }
      const afterOpenVideo = await noteStore.getVideo(note.videoId);
      if (token !== noteOpenToken || video?.videoId !== note.videoId) return;
      const afterOpenCheck = validateNoteSourceMatch(note, afterOpenVideo);
      if (!afterOpenCheck.ok) {
        setNotesBanner(afterOpenCheck.message);
        return;
      }
      if (episode?.id !== note.episodeId) {
        await selectEpisode(note.episodeId);
        if (token !== noteOpenToken || video?.videoId !== note.videoId || episode?.id !== note.episodeId) return;
      }
      const finalVideo = await noteStore.getVideo(note.videoId);
      if (token !== noteOpenToken || video?.videoId !== note.videoId || episode?.id !== note.episodeId) return;
      const finalCheck = validateNoteSourceMatch(note, finalVideo);
      if (!finalCheck.ok) {
        setNotesBanner(finalCheck.message);
        return;
      }
      if (mode !== 'understand') {
        mode = 'understand';
        renderMode();
        void persist({ mode: 'understand' });
      }
      if (dispatchConfirmedNoteSeek(note)) return;
      pendingNoteSeek = { token, note };
      setNotesBanner('Waiting for player to open clip…');
    } catch {
      if (token === noteOpenToken && mode === 'understand') {
        setNotesBanner('Could not load data to open clip. Please try again.');
      }
    } finally {
      if (activeNoteNavToken === token) activeNoteNavToken = null;
    }
  }

  async function copyNotePracticePrompt() {
    if (!notesOpen || mode !== 'understand' || !activePracticeNoteId) return;
    const active = notesItems.find(item => item.id === activePracticeNoteId);
    const result = buildNotePracticePrompt({ note: active, sentence: notesPracticeInput.value });
    if (!result.ok || !result.prompt) {
      clearNotePracticeCopyFeedback();
      return;
    }
    const prompt = result.prompt;
    const token = ++noteCopyToken;
    const targetNoteId = active.id;
    if (notesPracticeFallbackBox) notesPracticeFallbackBox.hidden = true;
    if (notesPracticeFallbackText) notesPracticeFallbackText.value = '';
    try {
      const clipboard = document.defaultView?.navigator?.clipboard;
      if (!clipboard || typeof clipboard.writeText !== 'function') {
        throw new Error('Clipboard unavailable');
      }
      await clipboard.writeText(prompt);
      if (token !== noteCopyToken || !notesOpen || mode !== 'understand' || activePracticeNoteId !== targetNoteId) return;
      notesPracticeStatus.textContent = 'Copied sentence feedback prompt.';
      notesPracticeStatus.hidden = false;
    } catch {
      if (token !== noteCopyToken || !notesOpen || mode !== 'understand' || activePracticeNoteId !== targetNoteId) return;
      notesPracticeStatus.textContent = 'Clipboard unavailable. Select and copy manually below.';
      notesPracticeStatus.hidden = false;
      notesPracticeFallbackText.value = prompt;
      notesPracticeFallbackBox.hidden = false;
    }
  }

  function retellPromptInput(kind, state) {
    const request = {
      kind,
      cues,
      videoTitle: normalizeYouTubeTitle(video?.title, video?.videoId ?? ''),
      episodeTitle: episode?.title ?? '',
      startCueId: state.startCueId,
      endCueId: state.endCueId,
      writing: state.writing,
    };
    if (kind !== 'lesson') return request;

    const range = resolveRetellRange(cues, state.startCueId, state.endCueId);
    const hasWriting = range.ok && Boolean(state.writing.trim())
      && state.writingRange?.startCueId === range.startCueId && state.writingRange.endCueId === range.endCueId;
    const attempts = dictationAttempts.get(scope);
    const cards = currentReviewState().cards;
    const mistakes = range.ok && attempts?.size
      ? collectLessonMistakes(range.cues, dictationItems, episode.srtVersion, id => {
        const attempt = attempts.get(id);
        if (!attempt?.result?.expectedCount || attempt.result.complete || attempt.edited || attempt.skipped
            || attempt.checkedValue !== attempt.value || cards[id]?.suspect) return;
        return attempt.checkedValue;
      }) : [];
    return {
      ...request,
      writing: hasWriting && lessonWriting.checked ? state.writing : '',
      mistakes: lessonErrors.checked ? mistakes : [],
      hasWriting, mistakeCount: mistakes.length,
    };
  }

  function renderRetell() {
    if (!retellPanel) return;
    const available = mode === 'understand' && Boolean(episode) && cues.length > 0;
    if (retellOpenButton) retellOpenButton.disabled = !available;
    if (!available) {
      if (retellNudge) retellNudge.hidden = true;
      hideRetellSurface(false);
      return;
    }
    retellPanel.hidden = !retellOpen;
    if (!retellOpen) {
      stopRetellTimerInterval();
      return;
    }
    const state = currentRetellState();
    const timerRead = readRetellTimer(state.timer, getNowMs());
    state.timer = timerRead.state;
    const isWrite = state.tab === 'write';
    const isLesson = state.tab === 'lesson';
    retellTabLesson.setAttribute('aria-pressed', String(isLesson));
    retellLessonSection.hidden = !isLesson;
    byId('retell-idea-help').hidden = isLesson;
    retellTabSpeak.setAttribute('aria-pressed', String(state.tab === 'speak'));
    retellTabWrite.setAttribute('aria-pressed', String(isWrite));
    retellSpeakSection.hidden = state.tab !== 'speak';
    retellWriteSection.hidden = !isWrite;

    if (retellWritingInput.value !== state.writing) retellWritingInput.value = state.writing;
    const isRunning = state.timer.status === 'running';
    const isExpired = state.timer.status === 'expired';
    retellDur3Button.setAttribute('aria-pressed', String(state.timer.durationMinutes === 3));
    retellDur5Button.setAttribute('aria-pressed', String(state.timer.durationMinutes === 5));
    retellDur3Button.disabled = isRunning;
    retellDur5Button.disabled = isRunning;
    retellTimerStartButton.disabled = isRunning;
    retellTimerClock.textContent = formatTimerClock(timerRead.remainingMs);
    retellTimerStatus.hidden = !isExpired;
    retellTimerStatus.textContent = isExpired ? 'Time is up — your draft is still saved.' : '';

    const range = resolveRetellRange(cues, state.startCueId, state.endCueId);
    const activeStartId = state.startCueId ?? cues[0]?.id ?? '';
    const activeEndId = state.endCueId ?? cues.at(-1)?.id ?? '';
    if (retellStartSelect.value !== activeStartId) retellStartSelect.value = activeStartId;
    if (retellEndSelect.value !== activeEndId) retellEndSelect.value = activeEndId;

    const request = retellPromptInput(state.tab, state);
    const evalResult = evaluateRetellPrompt(request);
    if (evalResult.reason === 'too-long' || evalResult.reason === 'reversed' || evalResult.reason === 'out-of-range') {
      state.rangeOpen = true;
    }
    const showRangeBox = state.rangeOpen;
    retellRangeToggle.setAttribute('aria-expanded', String(showRangeBox));
    retellRangeToggle.textContent = showRangeBox ? 'Hide range' : 'Select range';
    retellRangeBox.hidden = !showRangeBox;
    retellRangeFullButton.disabled = range.ok && range.isFullEpisode;

    const metaRangeText = range.ok ? `${range.timeLabel} · ${range.cueCount} lines` : 'Invalid range';
    retellMeta.textContent = [request.videoTitle, episode.title, metaRangeText].filter(Boolean).join(' · ');

    if (showRangeBox) {
      const hasRangeWarning = evalResult.reason === 'too-long' || evalResult.reason === 'reversed' || evalResult.reason === 'out-of-range';
      retellRangeWarning.hidden = !hasRangeWarning;
      retellRangeWarning.textContent = hasRangeWarning ? evalResult.message : '';
      if (range.ok) {
        const lengthInfo = evalResult.length > 0
          ? ` · ${evalResult.length.toLocaleString('en-US')} / ${evalResult.maxChars.toLocaleString('en-US')} chars`
          : '';
        retellRangePreview.textContent = `${range.timeLabel} · ${range.cueCount} lines${lengthInfo}`;
      } else {
        retellRangePreview.textContent = '';
      }
    }

    if (isLesson) {
      byId('lesson-writing-option').hidden = !request.hasWriting;
      byId('lesson-errors-option').hidden = !request.mistakeCount;
      byId('lesson-errors-label').textContent = `Include ${request.mistakeCount} dictation clips with mistakes`;
    }
    retellCopyLessonButton.disabled = !isLesson || !evalResult.ok;
    retellCopySpeakButton.disabled = state.tab !== 'speak' || !evalResult.ok;
    retellCopyWriteButton.disabled = !isWrite || !evalResult.ok;
    syncRetellTimerInterval(state);
    analysisPanel.sync();
  }

  async function copyRetellPrompt(kind) {
    if (!retellOpen || mode !== 'understand' || !episode || !cues.length) return;
    const state = currentRetellState();
    if (state.tab !== kind) return;
    const evalResult = evaluateRetellPrompt(retellPromptInput(kind, state));
    if (!evalResult.ok || !evalResult.prompt) {
      if (evalResult.reason === 'too-long') state.rangeOpen = true;
      clearRetellCopyFeedback();
      renderRetell();
      return;
    }
    const prompt = evalResult.prompt;
    clearRetellCopyFeedback();
    const token = retellCopyToken;
    const targetScope = scope;
    try {
      const clipboard = document.defaultView?.navigator?.clipboard;
      if (!clipboard || typeof clipboard.writeText !== 'function') {
        throw new Error('Clipboard unavailable');
      }
      await clipboard.writeText(prompt);
      if (token !== retellCopyToken || targetScope !== scope || !retellOpen || mode !== 'understand') return;
      retellCopyStatus.textContent = {
        lesson: 'Copied lesson prompt.',
        speak: 'Copied speaking prompt.',
        write: 'Copied writing feedback prompt.',
      }[kind];
      retellCopyStatus.hidden = false;
    } catch {
      if (token !== retellCopyToken || targetScope !== scope || !retellOpen || mode !== 'understand') return;
      retellCopyStatus.textContent = 'Clipboard unavailable. Select and copy manually below.';
      retellCopyStatus.hidden = false;
      retellFallbackText.value = prompt;
      retellFallbackBox.hidden = false;
    }
  }

  function currentReviewState() {
    if (!reviewStates.has(scope)) reviewStates.set(scope, { cards: {}, daily: {} });
    return reviewStates.get(scope);
  }

  function dictationRecordForReview() {
    const map = dictationAttempts.get(scope);
    if (!map) return {};
    const out = {};
    for (const [id, item] of map.entries()) out[id] = item;
    return out;
  }

  function refreshReviewSnapshot() {
    return dictationItems.length
      ? buildReviewQueue({
        cues: dictationItems,
        dictation: dictationRecordForReview(),
        review: currentReviewState(),
        today: getTodayKey(),
      })
      : { queue: [], dueTotal: 0, newTotal: 0, dueDoneToday: 0, newDoneToday: 0, maxReview: 10, maxNew: 5, suspectCues: [] };
  }

  function clearSessionFinishStatus() {
    if (!sessionFinishStatus) return;
    sessionFinishStatus.hidden = true;
    sessionFinishStatus.textContent = '';
  }

  function clearDictationSession() {
    dictationSessionSubmitted.clear();
    dictationFinished = false;
    dictationResumeState = null;
    sessionNotesItems = [];
    sessionFinishToken++;
    clearSessionFinishStatus();
  }

  function resetReviewAnswers() {
    analysisPanel.clear();
    reviewLesson.checked = false;
    reviewAnswers.clear();
    reviewDay = getTodayKey();
    reviewFinished = false;
    reviewResumeState = null;
    sessionNotesItems = [];
    sessionFinishToken++;
    clearSessionFinishStatus();
    summaryRange.replaceChildren();
    summaryCopy.render(null);
    checkedCopy.render(null);
    reviewContinue.hidden = true;
  }

  function rememberReviewAnswer(item, turn, analysis, today) {
    if (today !== reviewDay) resetReviewAnswers();
    const previous = reviewAnswers.get(item.id);
    const help = turn.sawAnswer ? 'answer' : turn.usedWordReveal ? 'word' : turn.usedLetterHint ? 'letter' : 'none';
    const last = { answer: turn.checkedValue, analysis, help };
    reviewAnswers.set(item.id, {
      item, first: previous?.first ?? last, last,
      suspect: Boolean(currentReviewState().cards[item.id]?.suspect),
    });
  }

  function reviewPromptData(items) {
    return {
      videoTitle: normalizeYouTubeTitle(video?.title, video?.videoId ?? ''),
      episodeTitle: episode?.title ?? '',
      items,
    };
  }

  function renderReviewSummary() {
    const day = reviewDay;
    const finished = mode === 'review' && reviewFinished && day === getTodayKey();
    reviewContinue.hidden = !finished || !reviewQueue.length;
    if (!finished) return summaryCopy.render(null);
    const groups = reviewPromptGroups(reviewPromptData([...reviewAnswers.values()]));
    summaryRange.hidden = groups.length < 2;
    if (summaryRange.options.length !== groups.length) {
      summaryRange.replaceChildren(...groups.map(({ start, count }, i) =>
        new Option(count === 1 ? 'Line ' + start : 'Lines ' + start + '–' + (start + count - 1), String(i))));
    }
    const { count, prompt } = groups[summaryRange.selectedIndex];
    summaryCopy.render({
      key: JSON.stringify([scope, day, summaryRange.selectedIndex]),
      label: groups.length > 1 ? 'Over 24,000 chars · Choose line group' : 'Completed review session',
      action: 'Copy summary (' + count + ' lines)',
      prompt, valid: () => day === getTodayKey(),
    });
  }

  summaryRange.addEventListener('change', () => {
    renderReviewSummary();
    analysisPanel.sync();
  });
  reviewContinue.addEventListener('click', () => {
    if (mode !== 'review' || !reviewFinished) return;
    resetReviewAnswers();
    loadReviewQueue();
  });

  function renderSessionSummary() {
    if (!sessionSummaryBox) return;
    const showDictation = mode === 'dictation' && dictationFinished;
    const showReview = mode === 'review' && reviewFinished;
    const visible = showDictation || showReview;
    sessionSummaryBox.hidden = !visible;
    if (!visible) {
      disposeV7SelectorCleanups();
      v7PendingAnchor = null;
      lastSessionNoteError = '';
      renderV7BrushBar(v7SessionBrushHost, 'summary');
      if (sessionOtherNotesRow) sessionOtherNotesRow.hidden = true;
      syncV7Panels();
      return;
    }
    const submittedCount = showDictation ? dictationSessionSubmitted.size : reviewAnswers.size;
    if (sessionSummaryHeading) {
      sessionSummaryHeading.textContent = showDictation ? 'Dictation Summary' : 'Review Summary';
    }
    if (sessionSummaryMeta) {
      sessionSummaryMeta.textContent = `Checked ${submittedCount} clip${submittedCount === 1 ? '' : 's'}`;
    }
    const hasReviewDraft = showReview && Boolean(
      reviewResumeState?.turn?.value?.trim()
      && (reviewResumeState.turn.checkedValue === undefined
        || reviewResumeState.turn.value !== reviewResumeState.turn.checkedValue),
    );
    if (sessionUnfinishedDraftBox) {
      sessionUnfinishedDraftBox.hidden = !hasReviewDraft;
      if (hasReviewDraft && sessionUnfinishedText) {
        sessionUnfinishedText.textContent = 'You have an unchecked draft on the clip where you stopped. You can resume it before starting a new session.';
      }
    }
    if (dictationContinueButton) dictationContinueButton.hidden = !showDictation;
    if (sessionReturnWatchButton) sessionReturnWatchButton.hidden = !showDictation;
    if (sessionNotesStatus) {
      sessionNotesStatus.textContent = lastSessionNoteError;
      sessionNotesStatus.hidden = !lastSessionNoteError;
    }
    if (sessionNotesEmpty) sessionNotesEmpty.hidden = sessionNotesItems.length > 0;
    disposeV7SelectorCleanups();
    renderV7BrushBar(v7SessionBrushHost, 'summary');
    if (sessionNotesList) {
      const savedFocus = captureNoteListFocus(sessionNotesList);
      sessionNotesList.replaceChildren(...sessionNotesItems.map((note) => {
        const li = document.createElement('li');
        li.className = 'notes-item';
        li.dataset.noteId = note.id;
        const meta = document.createElement('p');
        meta.className = 'notes-item-meta';
        meta.textContent = formatNoteMeta(note);
        const en = document.createElement('p');
        en.className = 'notes-item-en visually-hidden';
        en.textContent = note.en;
        const selector = buildInteractiveNoteSelector(note, {
          statusTarget: sessionNotesStatus,
          rerender: () => renderSessionSummary(),
          rerenderTarget: 'summary',
        });
        const row = document.createElement('div');
        row.className = 'notes-item-actions';
        const wholeBtn = document.createElement('button');
        wholeBtn.type = 'button';
        wholeBtn.className = 'v7-whole-btn';
        wholeBtn.dataset.noteAction = 'select-whole';
        wholeBtn.textContent = 'Whole clip';
        wholeBtn.addEventListener('click', () => {
          applyWholeNoteSelection(note, {
            statusTarget: sessionNotesStatus,
            rerender: () => renderSessionSummary(),
            rerenderTarget: 'summary',
          });
        });
        const playBtn = document.createElement('button');
        playBtn.type = 'button';
        playBtn.dataset.noteAction = 'replay';
        playBtn.textContent = 'Replay';
        playBtn.addEventListener('click', () => { void playNoteAudio(note, sessionNotesStatus); });
        row.append(playBtn, wholeBtn);
        li.append(meta, en, selector, row);
        return li;
      }));
      restoreNoteListFocus(sessionNotesList, savedFocus);
    }
    if (sessionOtherNotesRow) {
      const showOther = otherEpisodeNotesCount > 0;
      sessionOtherNotesRow.hidden = !showOther;
      if (showOther && sessionOtherNotesText) {
        sessionOtherNotesText.textContent = `${otherEpisodeNotesCount} more note${otherEpisodeNotesCount === 1 ? '' : 's'} in this episode (not included in this session prompt).`;
      }
    }
    syncV7Panels();
  }

  async function refreshSessionNotes(targetMode, submittedIds) {
    if (!noteStore || !video || !episode || !submittedIds.size) {
      sessionNotesItems = [];
      otherEpisodeNotesCount = 0;
      return;
    }
    const targetVideoId = video.videoId;
    const targetEpisodeId = episode.id;
    const targetSrtVersion = episode.srtVersion;
    const targetScope = scope;
    const token = ++sessionFinishToken;
    try {
      const latestVideo = await noteStore.getVideo(targetVideoId);
      if (token !== sessionFinishToken || targetScope !== scope || mode !== targetMode) return;
      if (latestVideo?.videoId) noteVideosCache.set(latestVideo.videoId, latestVideo);
      const all = latestVideo ? flattenLibraryNotes([latestVideo]) : [];
      const inEpisode = all.filter((note) =>
        note.videoId === targetVideoId
        && note.episodeId === targetEpisodeId
        && note.srtVersion === targetSrtVersion);
      sessionNotesItems = inEpisode.filter((note) => submittedIds.has(note.cueId));
      otherEpisodeNotesCount = inEpisode.length - sessionNotesItems.length;
    } catch {
      if (token !== sessionFinishToken) return;
      sessionNotesItems = [];
      otherEpisodeNotesCount = 0;
      lastSessionNoteError = 'Could not load notes for this session.';
    }
  }

  async function finishPracticeSession() {
    closeConfirm();
    closeResetConfirm();
    sidebarMoreMenu.close();
    clearSessionFinishStatus();
    if (!practicesCue()) return;
    const targetMode = mode;
    const targetScope = scope;
    if (targetMode === 'dictation') {
      if (dictationSessionSubmitted.size === 0) {
        if (sessionFinishStatus) {
          sessionFinishStatus.textContent = 'Check at least one line with Enter to view the summary';
          sessionFinishStatus.hidden = false;
        }
        return;
      }
      dictationResumeState = {
        cueId: selected?.id ?? null,
        draftValue: input.value,
        quickPractice,
      };
      if (cancelPlayback('finish-session')) pauseForNavigation();
      if (pendingNoteSaves.size) await Promise.allSettled([...pendingNoteSaves]);
      if (targetScope !== scope || mode !== 'dictation') return;
      dictationFinished = true;
      sessionNotesItems = [];
      renderEditor();
      renderTasks();
      await refreshSessionNotes('dictation', new Set(dictationSessionSubmitted.keys()));
      if (targetScope !== scope || mode !== 'dictation' || !dictationFinished) return;
      renderSessionSummary();
      return;
    }
    if (targetMode === 'review') {
      if (reviewAnswers.size === 0) {
        if (sessionFinishStatus) {
          sessionFinishStatus.textContent = 'Check at least one line with Enter to view the summary';
          sessionFinishStatus.hidden = false;
        }
        return;
      }
      reviewResumeState = selected && reviewTurn
        ? { index: reviewIndex, cue: selected, turn: { ...reviewTurn }, phase: reviewPhase }
        : null;
      if (cancelPlayback('finish-session')) pauseForNavigation();
      if (pendingNoteSaves.size) await Promise.allSettled([...pendingNoteSaves]);
      if (targetScope !== scope || mode !== 'review') return;
      reviewQueue = refreshReviewSnapshot().queue;
      reviewFinished = true;
      reviewIndex = -1;
      reviewTurn = null;
      selected = null;
      sessionNotesItems = [];
      renderEditor();
      renderTasks();
      await refreshSessionNotes('review', new Set(reviewAnswers.keys()));
      if (targetScope !== scope || mode !== 'review' || !reviewFinished) return;
      renderSessionSummary();
    }
  }

  dictationContinueButton?.addEventListener('click', () => {
    if (mode !== 'dictation' || !dictationFinished) return;
    const resume = dictationResumeState;
    clearDictationSession();
    quickPractice = Boolean(resume?.quickPractice);
    const cue = (resume?.cueId && findDictationItem(dictationItems, resume.cueId))
      ?? selected
      ?? dictationItems[0];
    if (cue) {
      if (resume && typeof resume.draftValue === 'string') {
        const current = dictationAttempts.get(scope)?.get(cue.id);
        if ((current?.value ?? '') !== resume.draftValue) {
          if (!dictationAttempts.has(scope)) dictationAttempts.set(scope, new Map());
          dictationAttempts.get(scope).set(cue.id, { ...current, value: resume.draftValue });
        }
      }
      renderSelected(cue);
      if (resume && typeof resume.draftValue === 'string') input.value = resume.draftValue;
      input.focus({ preventScroll: true });
    } else {
      renderEditor();
    }
    renderTasks();
  });

  sessionReturnDraftButton?.addEventListener('click', () => {
    if (mode !== 'review' || !reviewFinished || !reviewResumeState) return;
    const resume = reviewResumeState;
    reviewFinished = false;
    reviewResumeState = null;
    reviewIndex = resume.index;
    selected = resume.cue;
    reviewTurn = resume.turn;
    reviewPhase = resume.phase;
    renderEditor();
    if (reviewPhase === 'input') input.focus({ preventScroll: true });
  });

  sessionReturnWatchButton?.addEventListener('click', () => {
    const resumeCue = (dictationResumeState?.cueId && findDictationItem(dictationItems, dictationResumeState.cueId))
      ?? selected;
    dictationFinished = false;
    returnToWatch(resumeCue);
  });

  sessionOtherNotesOpen?.addEventListener('click', () => {
    if (!(mode === 'dictation' && dictationFinished) && !(mode === 'review' && reviewFinished)) return;
    dictationFinished = false;
    reviewFinished = false;
    returnToWatch(null);
    void openNotesPanel(notesOpenButton);
  });

  for (const [el, target] of /** @type {const} */ ([
    [notesPanel, 'notes'],
    [sessionSummaryBox, 'summary'],
    [byId('learning-sidebar'), 'summary'],
  ])) {
    el?.addEventListener('scroll', () => {
      if (v7PendingAnchor) cancelV7TransientSelection(target);
      else cancelActiveV7Drags();
    }, { passive: true });
    el?.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && !event.isComposing && v7PendingAnchor) {
        event.preventDefault();
        event.stopPropagation();
        cancelV7TransientSelection(target);
      }
    }, true);
  }
  document.defaultView?.addEventListener('scroll', () => {
    if (!v7PendingAnchor) return;
    cancelV7TransientSelection(notesOpen ? 'notes' : 'summary');
  }, { passive: true });

  sidebarFinishSessionButton?.addEventListener('click', () => {
    void finishPracticeSession();
  });

  function enterReviewItem(index, autoPlay = true) {
    if (!reviewQueue.length || index < 0 || index >= reviewQueue.length) {
      reviewIndex = -1;
      reviewTurn = null;
      reviewPhase = 'input';
      selected = null;
      renderEditor();
      return;
    }
    reviewIndex = index;
    const item = reviewQueue[reviewIndex];
    reviewTurn = {
      cueId: item.cue.id,
      kind: item.kind,
      starred: item.starred,
      legacySummaryOnly: item.legacySummaryOnly,
      value: '',
      checkedValue: undefined,
      result: undefined,
      revealed: false,
      hints: {},
      usedLetterHint: false,
      usedWordReveal: false,
      submitted: false,
      outcomeText: '',
    };
    reviewPhase = 'listen';
    renderSelected(item.cue);
    if (autoPlay && player.ready && !player.isAd) {
      startPractice();
    }
  }

  function loadReviewQueue(autoPlay = true, finish = false) {
    const snapshot = refreshReviewSnapshot();
    reviewQueue = snapshot.queue;
    if (reviewDay !== getTodayKey()) resetReviewAnswers();
    reviewFinished = reviewAnswers.size > 0 && (finish || !reviewQueue.length);
    if (!reviewFinished && reviewQueue.length) enterReviewItem(0, autoPlay);
    else enterReviewItem(-1, false);
  }

  function renderSavedPositionControls() {
    const hasPos = Boolean(savedPosition);
    if (restorePositionButton) {
      restorePositionButton.hidden = !hasPos;
      const label = hasPos ? `Resume spot · ${formatRetellClock(savedPosition.timeMs)}` : 'Resume saved spot';
      if (restorePositionButton.textContent !== label) restorePositionButton.textContent = label;
      const stale = hasPos && (!video?.srt || savedPosition.srtVersion !== video.srt.version);
      restorePositionButton.disabled = !hasPos || (!stale && (!player.ready || player.isAd === true));
    }
    if (savePositionButton) {
      savePositionButton.disabled = !episode || !cues.length || mode !== 'understand'
        || !canShowVideo || player.isAd || seekPending || currentMs === null;
    }
    if (sidebarSavePositionButton) sidebarSavePositionButton.disabled = !episode || !selected;
  }

  function isCueCompleted(cue) {
    if (!cue || !spokenSet.has(cue.id)) return true;
    const attempt = dictationAttempts.get(scope)?.get(cue.id);
    return Boolean(attempt?.result?.complete && attempt.value === attempt.checkedValue && !attempt?.skipped);
  }

  function openConfirm(action) {
    closeResetConfirm();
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

  function openResetConfirm() {
    if (mode !== 'dictation' || !selected) return;
    closeConfirm();
    sidebarMoreMenu.close();
    pendingResetTarget = {
      videoId: video?.videoId ?? null,
      episodeId: episode?.id ?? null,
      scope,
      cueId: selected.id,
    };
    const posLabel = cuePosition?.textContent?.trim() || selected.id;
    if (resetConfirmText) {
      resetConfirmText.textContent = `Reset clip ${posLabel}? This clears your typed text, check results, hints, and attempt history for this clip only. Review cards and Notebook notes stay intact.`;
    }
    if (resetConfirmBox) {
      resetConfirmBox.hidden = false;
      resetConfirmNoButton?.focus({ preventScroll: true });
    }
  }

  function closeResetConfirm(restoreFocus = false) {
    const wasOpen = Boolean(resetConfirmBox && !resetConfirmBox.hidden);
    pendingResetTarget = null;
    if (resetConfirmBox) resetConfirmBox.hidden = true;
    if (restoreFocus && wasOpen) {
      if (sidebarMoreToggle && !sidebarMoreToggle.hidden && !sidebarMoreToggle.disabled) {
        sidebarMoreToggle.focus({ preventScroll: true });
      } else if (!input.hidden && !input.disabled) {
        input.focus({ preventScroll: true });
      }
    }
  }

  function armSeek(originMs, targetMs, mustLeaveOrigin = false) {
    finishNoteSeekStatus('cancelled');
    finishSavedPositionSeekStatus('cancelled');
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
      finishNoteSeekStatus('timeout');
      finishSavedPositionSeekStatus('timeout');
      renderWatchBar();
    }, seekTimeoutMs);
    renderWatchBar();
    viewlog?.observePlayer({
      matchesVideo: true,
      isAd: player.isAd === true,
      seekPending: true,
      playerState: player.playerState,
    });
  }

  function clearPendingSpeed() {
    document.defaultView.clearTimeout(pendingRateTimer);
    pendingRateTimer = null;
    pendingRate = null;
  }

  function resetSpeedState() {
    clearPendingSpeed();
    confirmedRate = null;
    availableRates = [];
    renderSpeedControls();
  }

  function renderSpeedControls() {
    const isAd = player.isAd === true;
    const ready = Boolean(player.ready && !isAd && confirmedRate !== null);
    const rates = availableRates.length
      ? availableRates
      : (confirmedRate !== null ? [confirmedRate] : [1]);
    const optionsKey = rates.join(',');
    const canChange = ready && rates.length > 1;
    const isPending = canChange && pendingRate !== null;
    const valueText = confirmedRate !== null ? String(confirmedRate) : '1';
    const title = isAd
      ? 'Cannot change playback speed during an ad'
      : (!player.ready || confirmedRate === null)
        ? 'Waiting for player to confirm speed'
        : rates.length <= 1
          ? `This video only supports ${formatPlaybackRate(rates[0])} speed`
          : isPending
            ? `Switching playback speed to ${formatPlaybackRate(pendingRate)}…`
            : `Playback speed: ${formatPlaybackRate(confirmedRate)}`;
    const ariaLabel = confirmedRate !== null
      ? `Playback speed (${formatPlaybackRate(confirmedRate)})`
      : 'Playback speed';

    for (const select of speedSelects) {
      if (select.dataset.ratesKey !== optionsKey) {
        select.replaceChildren(...rates.map(rate => new Option(formatPlaybackRate(rate), String(rate))));
        select.dataset.ratesKey = optionsKey;
      }
      if (select.value !== valueText) select.value = valueText;
      select.disabled = !canChange;
      select.setAttribute('aria-busy', String(isPending));
      select.setAttribute('aria-label', ariaLabel);
      select.title = title;
      if (isPending) select.dataset.pendingRate = String(pendingRate);
      else delete select.dataset.pendingRate;
    }
  }

  function syncSpeedFromPlayer(event) {
    if (event?.isAd === true || player.isAd === true) {
      clearPendingSpeed();
      renderSpeedControls();
      return;
    }
    const incomingRates = Array.isArray(event?.availablePlaybackRates) && event.availablePlaybackRates.length
      ? event.availablePlaybackRates
      : (Array.isArray(player.availablePlaybackRates) && player.availablePlaybackRates.length ? player.availablePlaybackRates : null);
    if (incomingRates) {
      const merged = new Set(incomingRates.filter(r => typeof r === 'number' && Number.isFinite(r) && r > 0));
      if (confirmedRate !== null && !pendingRate && event?.playbackRate === undefined) merged.add(confirmedRate);
      availableRates = [...merged].sort((a, b) => a - b);
    }

    const incomingRate = typeof event?.playbackRate === 'number' && Number.isFinite(event.playbackRate)
      ? event.playbackRate
      : (event?.type === 'ready' && typeof player.playbackRate === 'number' ? player.playbackRate : null);

    if (incomingRate !== null) {
      if (confirmedRate === null) {
        confirmedRate = incomingRate;
        clearPendingSpeed();
      } else if (pendingRate !== null) {
        // Explicit onPlaybackRateChange or any real change resolves pending; stale telemetry repeating old rate keeps waiting.
        if (event?.type === 'playbackRate' || incomingRate === pendingRate || incomingRate !== confirmedRate) {
          confirmedRate = incomingRate;
          clearPendingSpeed();
        }
      } else if (incomingRate !== confirmedRate) {
        confirmedRate = incomingRate;
      }
      if (!availableRates.includes(confirmedRate)) {
        availableRates = [...new Set([...availableRates, confirmedRate])].sort((a, b) => a - b);
      }
    }
    renderSpeedControls();
  }

  function requestPlaybackRate(requestedRate, sourceSelect) {
    if (!Number.isFinite(requestedRate) || confirmedRate === null || !player.ready || player.isAd === true) {
      renderSpeedControls();
      return false;
    }
    if (availableRates.length <= 1 || !availableRates.includes(requestedRate)) {
      renderSpeedControls();
      return false;
    }
    if (requestedRate === pendingRate) {
      renderSpeedControls();
      return true;
    }
    if (requestedRate === confirmedRate) {
      clearPendingSpeed();
      renderSpeedControls();
      return true;
    }
    clearPendingSpeed();
    if (typeof player.setPlaybackRate !== 'function' || !player.setPlaybackRate(requestedRate)) {
      renderSpeedControls();
      return false;
    }
    pendingRate = requestedRate;
    pendingRateTimer = document.defaultView.setTimeout(() => {
      pendingRateTimer = null;
      if (pendingRate === null) return;
      pendingRate = null;
      renderSpeedControls();
    }, speedTimeoutMs);
    // Keep displaying the confirmed rate until the player acknowledges the new rate.
    if (sourceSelect && sourceSelect.value !== String(confirmedRate)) {
      sourceSelect.value = String(confirmedRate);
    }
    renderSpeedControls();
    return true;
  }

  function clearSeekPending(reason = 'cancelled') {
    finishNoteSeekStatus(reason === 'arrived' ? 'arrived' : 'cancelled');
    finishSavedPositionSeekStatus(reason === 'arrived' ? 'arrived' : 'cancelled');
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
      playing = currentMs === null
        ? null
        : resolveWatchCaptionCue(cues, currentMs, video?.srt?.fileName, { floorMs: watchOffsetFloorMs });
    }
    const translation = episode && video?.translations?.[episode.id];
    const subtitleMode = subtitleDisplay.mode;
    const showing = mode === 'understand' && canShowVideo && !player.isAd && Boolean(playing) && !captionTemporarilyHidden;
    const vi = showing ? translation?.lines?.[playing.id]?.vi : undefined;
    const language = subtitleMode;
    const text = showing ? (language === 'vi' ? (vi ?? '') : (playing.text ?? '')) : '';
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
    captionStatus.hidden = !(showing && (language === 'bilingual' || language === 'vi') && !vi?.trim());
    renderWatchBar();
  }

  function updateCaptionOverflow() {
    const scrollable = !caption.hidden && caption.scrollHeight > caption.clientHeight + 1;
    caption.classList.toggle('caption-scrollable', scrollable);
    caption.tabIndex = scrollable ? 0 : -1;
  }

  function renderWatchBar() {
    const watching = mode === 'understand' && cues.length > 0;
    if (watchBar.hidden === watching) {
      watchBar.hidden = !watching;
      watchBar.dispatchEvent(new document.defaultView.Event('watchvisibilitychange'));
    }
    const showTimeout = watching && seekPending && seekTimedOut;
    if (watchSeekStatus) {
      watchSeekStatus.hidden = !showTimeout;
      if (showTimeout && watchSeekMessage) {
        watchSeekMessage.textContent = 'Could not confirm the new position after seeking. Please retry.';
      }
    }
    practiceHereButton.disabled = !isPracticeHereAvailable({
      mode, cues, playing, canShowVideo: canShowVideo && player.ready, isAd: player.isAd, seekPending, spokenSet: spokenSourceSet,
    });
    if (retellOpenButton) retellOpenButton.disabled = !watching;
    renderSavedPositionControls();
    renderNoteButtons();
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
      button.querySelector('.task-state').textContent = { done: 'Done', active: 'In progress', missing: 'Pending' }[state];
    }
    const reviewButton = modeButtons.get('review');
    if (reviewButton) {
      const snap = refreshReviewSnapshot();
      const count = snap.queue.length;
      watchReview.hidden = !count && !snap.suspectCues.length;
      watchReview.textContent = count ? `Today's review · ${count}` : 'View suspect lines';
      watchContinue.textContent = dictationPositions.has(scope) ? 'Resume dictation' : 'Sequential dictation';
      const state = count === 0 ? 'done' : mode === 'review' ? 'active' : 'missing';
      reviewButton.dataset.taskState = state;
      reviewButton.querySelector('.task-state').textContent = count > 0 ? `${count} due` : 'Done';
    }
  }

  function renderMode() {
    if (mode !== 'review' && (reviewAnswers.size || reviewTurn)) {
      resetReviewAnswers();
      reviewTurn = null;
    }
    watchMoreMenu.close();
    sidebarMoreMenu.close();
    closeConfirm();
    closeResetConfirm();
    const dictating = mode === 'dictation';
    const reviewing = mode === 'review';
    const practicing = dictating || reviewing;
    workspace.dataset.learningMode = cues.length ? mode : 'prepare';
    practiceReturn.textContent = reviewing && reviewOrigin?.cueId ? 'Back to lesson' : 'Back to video';
    modes.hidden = !cues.length;
    drawer.setAvailable(practicing && cues.length > 0);
    source.hidden = true;
    source.textContent = '';
    inputLabel.textContent = 'English dialogue';
    input.placeholder = 'Type what you hear… (Enter to check, Ctrl+Enter to replay)';
    hintMenu.close();
    input.enterKeyHint = 'done';
    for (const [value, button] of modeButtons) button.setAttribute('aria-pressed', String(value === mode));
    if (mode !== 'understand') {
      if (retellNudge) retellNudge.hidden = true;
      hideRetellSurface(false);
      hideNotesPanel(false, { cancelOpen: activeNoteNavToken === null });
    }
    renderEditor();
    renderTasks();
    showCaption();
    renderRetell();
    renderNoteButtons();
    syncViewlogActivity();
  }

  function clearHintOutput() {
    if (!hintOutput) return;
    hintOutput.hidden = true;
    hintOutput.textContent = '';
  }

  function renderSelected(cue) {
    closeConfirm();
    closeResetConfirm();
    sidebarMoreMenu.close();
    hintMenu.close();
    clearHintOutput();
    selectedAnswerWord = '';
    sidebarNoteStatus.hidden = true;
    priorityStatus.hidden = true;
    selected = cue ?? null;
    if (mode === 'dictation' && !quickPractice && selected) dictationPositions.set(scope, selected.id);
    cuePosition.textContent = mode === 'review'
      ? (selected && reviewQueue.length ? `${reviewIndex + 1} / ${reviewQueue.length}` : '0 / 0')
      : (selected ? `${dictationItems.indexOf(selected) + 1} / ${dictationItems.length}` : '');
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

  function renderSuspectList(suspectCues) {
    if (!reviewSuspectBox || !reviewSuspectSummary || !reviewSuspectList) return;
    reviewSuspectBox.hidden = mode !== 'review' || !suspectCues.length;
    reviewSuspectSummary.textContent = `Suspect subtitles (${suspectCues.length})`;
    reviewSuspectList.replaceChildren(...suspectCues.map((cue) => {
      const item = document.createElement('li');
      const text = document.createElement('span');
      text.textContent = `${cue.id}: ${cue.text}`;
      const restore = document.createElement('button');
      restore.type = 'button';
      restore.textContent = 'Restore to review queue';
      restore.addEventListener('click', () => setCueReviewFlag(cue.id, { suspect: false }));
      item.append(text, restore);
      return item;
    }));
  }

  function renderCueFlags() {
    if (!cueFlags) return;
    const show = practicesCue() && Boolean(selected);
    cueFlags.hidden = !show;
    sidebarSavePositionButton.hidden = !show;
    if (!show) {
      sidebarMoreMenu.close();
      return;
    }
    const card = currentReviewState().cards[selected.id];
    const starred = Boolean(card?.starred);
    const suspect = Boolean(card?.suspect);
    cueStarToggle.setAttribute('aria-pressed', String(starred));
    cueStarToggle.disabled = pendingStars.has(selected.id);
    cueStarToggle.textContent = starred ? '★ Prioritized' : '☆ Prioritize review';
    cueStarToggle.title = starred ? 'Remove review priority' : 'Prioritize in review queue';
    cueSuspectToggle.setAttribute('aria-pressed', String(suspect));
    cueSuspectToggle.textContent = suspect ? 'Remove suspect subtitle flag' : 'Exclude (suspect subtitle)';
    if (sidebarMoreToggle) sidebarMoreToggle.disabled = !selected;
    renderSavedPositionControls();
    renderNoteButtons();
  }

  function renderEditor() {
    const dictating = mode === 'dictation';
    const reviewing = mode === 'review';
    const showDictSummary = dictating && dictationFinished;
    const showReviewSummary = reviewing && reviewFinished;
    const single = dictating && quickPractice;
    sidebarHeading.textContent = reviewing ? 'Review'
      : single && selected ? 'Clip ' + (dictationItems.indexOf(selected) + 1) : 'Dictation';
    navigation.hidden = showDictSummary || single || !selected;
    sequentialButton.hidden = showDictSummary || !single || !selected;
    transport.hidden = showDictSummary || !selected;
    if (practiceActionsRow) practiceActionsRow.hidden = showDictSummary || showReviewSummary;
    const snap = reviewing ? refreshReviewSnapshot() : null;
    if (reviewBanner) {
      reviewBanner.hidden = !reviewing;
      if (reviewing && snap) {
        reviewQueueStatus.textContent = `Today: ${snap.dueDoneToday}/${snap.maxReview} due · ${snap.newDoneToday}/${snap.maxNew} new · ${reviewQueue.length} left`;
        const hasItem = Boolean(selected && reviewTurn);
        reviewEmpty.hidden = hasItem || reviewFinished;
        renderReviewSummary();
        reviewItemMeta.hidden = !hasItem;
        if (hasItem) {
          reviewItemMeta.textContent = [
            reviewTurn.starred ? '★ Starred' : null,
            reviewTurn.kind === 'due' ? 'Due' : 'New',
            'Full-line dictation',
          ].filter(Boolean).join(' · ');
        }
      }
    }
    if (reviewListenBox && dictationInputWrap) {
      if (reviewing) {
        const hasItem = Boolean(selected && reviewTurn);
        reviewListenBox.hidden = !hasItem || reviewPhase !== 'listen';
        dictationInputWrap.hidden = !hasItem || reviewPhase !== 'input';
      } else {
        reviewListenBox.hidden = true;
        dictationInputWrap.hidden = showDictSummary || !selected;
      }
    }
    if (snap) renderSuspectList(snap.suspectCues);
    else if (reviewSuspectBox) reviewSuspectBox.hidden = true;
    renderCueFlags();
    renderSessionSummary();

    if (showDictSummary) {
      feedback.hidden = true;
      lookupNav.hidden = true;
      dictationDetails.hidden = true;
      return;
    }

    const value = dictating ? (currentAttempt()?.value ?? '') : reviewing ? (reviewTurn?.value ?? '') : '';
    if (input.value !== value) input.value = value;
    renderSaveStatus();
    renderDictationResult();
    if (reviewing) {
      const hasItem = Boolean(selected && reviewTurn);
      const isLast = !hasItem || reviewIndex >= reviewQueue.length - 1;
      cuePosition.textContent = hasItem ? `${reviewIndex + 1} / ${reviewQueue.length}` : '0 / 0';
      previousButton.disabled = !hasItem || reviewIndex <= 0;
      redoButton.hidden = true;
      redoButton.disabled = true;
      nextButton.disabled = !hasItem;
      nextButton.dataset.action = isLast ? 'finish' : 'next';
      nextLabel.textContent = isLast ? 'Finish' : 'Next';
      nextButton.setAttribute('aria-label', isLast ? 'Finish' : 'Next clip');
      nextButton.title = isLast ? 'Finish' : 'Next clip';
      replayButton.disabled = !player.ready || player.isAd === true || !hasItem;
      return;
    }
    const index = dictationItems.indexOf(selected);
    const isLast = index >= 0 && index >= dictationItems.length - 1;
    previousButton.disabled = index <= 0;
    redoButton.hidden = !dictating;
    redoButton.disabled = !selected || !dictating;
    nextButton.disabled = index < 0;
    nextButton.dataset.action = isLast ? 'finish' : 'next';
    nextLabel.textContent = isLast ? 'Finish' : 'Next';
    nextButton.setAttribute('aria-label', isLast ? 'Finish' : 'Next clip');
    nextButton.title = isLast ? 'Finish' : 'Next clip';
    replayButton.disabled = !player.ready || player.isAd === true || !selected;
  }

  function renderSaveStatus() {
    let status = '';
    if (mode === 'dictation') {
      const attempt = currentAttempt();
      status = draftWrites.get(`dictation:${selected?.id}`)?.status
        ?? (attempt?.value || attempt?.checkedValue !== undefined || attempt?.skipped ? 'Saved' : '');
    } else if (mode === 'review') {
      status = draftWrites.get(`review:${selected?.id}`)?.status ?? '';
    }
    if (mode === 'dictation' && status) {
      if (status === 'Saving…') status = 'Saving draft…';
      else if (status === 'Saved') status = 'Draft saved';
    }
    saveStatus.hidden = !status;
    saveStatus.dataset.error = String(status.startsWith('Could not save'));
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
    if (text) {
      const inAllowed = node => Boolean(node && answer.contains(node));
      if (inAllowed(selection.anchorNode) && inAllowed(selection.focusNode)) return text;
    }
    if (selectedAnswerWord) return selectedAnswerWord;
    return selected?.text ?? '';
  }

  function renderLookupLinks() {
    const active = mode === 'review' ? reviewTurn : currentAttempt();
    const allowed = practicesCue() && Boolean(selected?.text?.trim())
      && (Boolean(active?.result) || Boolean(active?.revealed));
    const term = allowed ? selectedLookupText() : '';
    const urls = allowed ? buildExternalLookupUrls(term) : null;
    lookupNav.hidden = !urls;
    if (lookupContextLabel) {
      if (!urls) {
        lookupContextLabel.textContent = '';
      } else if (selectedAnswerWord || term !== (selected?.text ?? '')) {
        lookupContextLabel.textContent = `Dictionary lookup for “${term}” (compare with connected speech using Replay line):`;
      } else if (active?.revealed) {
        lookupContextLabel.textContent = 'Click any word in the answer to look up pronunciation, or replay the line:';
      } else {
        lookupContextLabel.textContent = 'Look up pronunciation externally, or replay the line:';
      }
    }
    if (lookupReplayButton) {
      lookupReplayButton.disabled = !player.ready || player.isAd === true || !selected;
    }
    for (const [key, link] of Object.entries(lookupLinks)) {
      if (urls) link.href = urls[key];
      else link.removeAttribute('href');
    }
  }

  function renderAnswerWords(revealed) {
    answer.hidden = !revealed;
    if (!revealed || !selected) {
      selectedAnswerWord = '';
      answer.replaceChildren();
      return;
    }
    const parts = selected.text.split(/(\s+)/);
    const nodes = [];
    for (const part of parts) {
      if (!part) continue;
      if (/^\s+$/.test(part)) {
        nodes.push(document.createTextNode(part));
        continue;
      }
      const cleanWord = part.replace(/^[^\p{L}\p{N}'’]+|[^\p{L}\p{N}'’]+$/gu, '');
      if (!cleanWord) {
        nodes.push(document.createTextNode(part));
        continue;
      }
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'answer-word-btn';
      btn.dataset.word = cleanWord;
      btn.setAttribute('aria-pressed', String(selectedAnswerWord === cleanWord));
      btn.title = `Select “${cleanWord}” for Oxford, Cambridge, or YouGlish`;
      btn.textContent = part;
      btn.addEventListener('click', () => {
        selectedAnswerWord = selectedAnswerWord === cleanWord ? '' : cleanWord;
        for (const el of answer.querySelectorAll('.answer-word-btn')) {
          el.setAttribute('aria-pressed', String(el.dataset.word === selectedAnswerWord));
        }
        renderLookupLinks();
      });
      nodes.push(btn);
    }
    answer.replaceChildren(...nodes);
  }

  function renderDictationControls() {
    const dictating = mode === 'dictation';
    const reviewing = mode === 'review';
    const practicing = dictating || reviewing;
    if (dictationDetails) dictationDetails.hidden = !dictating || quickPractice || !cues.length;
    if (dictationActions) dictationActions.hidden = !dictating || !cues.length;
    const canHint = practicing && Boolean(selected) && spokenSet.has(selected.id) && (!reviewing || reviewPhase === 'input');
    hintActions.hidden = !canHint;
    if (!canHint) hintMenu.close();
    if (hintLetterButton) hintLetterButton.disabled = !canHint;
    if (hintWordButton) hintWordButton.disabled = !canHint;
    if (!dictating || !cues.length) {
      if (!reviewing) clearHintOutput();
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
    dictationSummary.textContent = `${doneCount} done / ${skipCount} skipped / ${spokenCues.length}`;
    renderLookupLinks();
  }

  function gradedResult({ tokens, expectedCount, complete, summary }) {
    return { tokens, expectedCount, complete, summary };
  }

  function reviewMistakes(allowed = null) {
    return collectLessonMistakes(cues, dictationItems, episode.srtVersion, id => {
      if (allowed && !allowed.has(id)) return;
      const row = reviewAnswers.get(id);
      if (!row || row.suspect || row.edited || row.last.analysis.complete) return;
      return row.last.answer;
    });
  }

  function reviewLessonRequest(mistakes) {
    const ids = new Set(mistakes.flatMap(entry => entry.cueIds));
    return {
      kind: 'lesson',
      videoTitle: normalizeYouTubeTitle(video?.title, video?.videoId ?? ''),
      episodeTitle: episode.title,
      cues: cues.filter(cue => ids.has(cue.id)),
      mistakes,
    };
  }

  function analysisSource() {
    if (!episode || !cues.length) return null;
    if (mode === 'understand' && retellOpen && lessonErrors.checked && currentRetellState().tab === 'lesson') {
      return { host: retellLessonSection, key: scope, request: retellPromptInput('lesson', currentRetellState()) };
    }
    if (mode !== 'review' || reviewDay !== getTodayKey()) return null;
    if (reviewFinished && !byId('summary-prompt').hidden) {
      const rows = [...reviewAnswers.values()];
      const group = reviewPromptGroups(reviewPromptData(rows))[summaryRange.selectedIndex];
      if (!group) return null;
      const ids = new Set(rows.slice(group.start - 1, group.start - 1 + group.count).map(row => row.item.id));
      return { host: byId('summary-prompt'), key: [scope, reviewDay, 'summary', group.start],
        request: reviewLessonRequest(reviewMistakes(ids)) };
    }
    if (!reviewLesson.checked || !reviewTurn?.revealed || reviewTurn.edited || !selected || byId('checked-prompt').hidden) return null;
    return { host: byId('checked-prompt'), key: [scope, reviewDay, selected.id],
      request: reviewLessonRequest(reviewMistakes()) };
  }

  function reviewLessonPrompt() {
    const mistakes = reviewMistakes();
    byId('review-lesson-option').hidden = !mistakes.length;
    byId('review-lesson-label').textContent = `Lesson with ${mistakes.length} review clips needing work`;
    if (!mistakes.length) reviewLesson.checked = false;
    if (!reviewLesson.checked) return null;

    return evaluateRetellPrompt(reviewLessonRequest(mistakes));
  }

  reviewLesson.addEventListener('change', renderCheckedPrompt);

  function renderCheckedPrompt() {
    renderCheckedCopy();
    analysisPanel.sync();
  }

  function renderCheckedCopy() {
    byId('review-lesson-option').hidden = true;
    const reviewing = mode === 'review';
    const attempt = reviewing ? reviewTurn : currentAttempt();
    if ((!reviewing && mode !== 'dictation') || !selected || !attempt?.revealed || attempt.edited
        || !attempt.result?.expectedCount || attempt.value !== attempt.checkedValue) {
      reviewLesson.checked = false;
      checkedCopy.render(null);
      return;
    }
    const item = selected;
    if (reviewing) {
      const row = reviewAnswers.get(item.id);
      const day = reviewDay;
      if (!row || day !== getTodayKey()) return checkedCopy.render(null);
      const lesson = reviewLessonPrompt();
      if (lesson) {
        return checkedCopy.render({
          key: JSON.stringify([scope, mode, item.id, day, 'lesson']),
          action: 'Copy lesson prompt',
          label: 'Includes only English lines and checked answers for clips with mistakes',
          prompt: lesson.prompt,
          overflow: 'Lesson exceeds 24,000 chars. Uncheck to copy this clip only.',
          valid: () => day === getTodayKey(),
        });
      }
      return checkedCopy.render({
        key: JSON.stringify([scope, mode, item.id, day]),
        action: 'Ask AI about this clip',
        label: 'Copy prompt · ' + formatRetellClock(item.startMs) + '–' + formatRetellClock(item.endMs),
        prompt: buildReviewFeedbackPrompt(reviewPromptData([row])),
        valid: () => day === getTodayKey(),
      });
    }
    const analysis = analyzeDictation(item.text, attempt.checkedValue);
    const suspect = currentReviewState().cards[item.id]?.suspect;
    checkedCopy.render({
      key: JSON.stringify([scope, mode, item.id]),
      action: 'Copy AI question prompt',
      label: `Dictation · ${item.cueIds?.length ?? 1} line${(item.cueIds?.length ?? 1) === 1 ? '' : 's'} · ${formatRetellClock(item.startMs)}–${formatRetellClock(item.endMs)}`,
      prompt: buildDictationFeedbackPrompt({ item, attempt, analysis, suspect }),
    });
  }

  function renderDictationResult() {
    const active = mode === 'dictation' ? currentAttempt() : mode === 'review' ? reviewTurn : undefined;
    const result = active?.result;
    feedback.hidden = !result;
    // Move the same controls, keeping handlers, selection and pending writes intact.
    const actionsHost = result ? resultActions : sidebarMoreMenuEl;
    if (sidebarNoteSaveButton.parentElement !== actionsHost) {
      sidebarMoreMenu.close();
      actionsHost.prepend(sidebarNoteSaveButton, cueStarToggle);
    }
    const summary = result?.summary;
    const onlyPeriods = summary?.punctuationErrors > 0
      && !summary.wrongWords && !summary.missingWords && !summary.extraWords;
    words.replaceChildren(...(result?.tokens ?? []).map(({ text, matched }) => {
      const token = document.createElement('li');
      token.textContent = text;
      token.classList.toggle('dictation-match', matched);
      token.setAttribute('aria-label', matched ? `Correct: ${text}` : onlyPeriods ? 'Period mismatch' : 'Wrong, missing, or extra word');
      return token;
    }));
    feedbackStatus.textContent = !result ? '' : !result.expectedCount ? 'No dialogue in this clip to check.'
      : result.complete ? 'Exact match!'
      : onlyPeriods ? 'Words match. Check the periods.' : 'Listen again and fix the ** spots.';
    if (reviewOutcomeStatus) {
      const outcomeText = mode === 'review' ? (reviewTurn?.outcomeText ?? '') : '';
      reviewOutcomeStatus.textContent = outcomeText;
      reviewOutcomeStatus.hidden = !outcomeText;
    }
    showAnswer.hidden = !result?.expectedCount;
    const revealed = !showAnswer.hidden && active?.revealed;
    showAnswer.setAttribute('aria-expanded', String(Boolean(revealed)));
    showAnswer.textContent = revealed ? 'Hide answer' : 'Show answer';
    renderAnswerWords(Boolean(revealed));
    renderCheckedPrompt();
    renderDictationControls();
  }

  function setContext(nextVideo, nextEpisode, nextCues) {
    const videoChanged = video?.videoId !== nextVideo?.videoId;
    const prevTranslationRef = episode ? video?.translations?.[episode.id] : undefined;
    const nextSavedMode = normalizeMode(nextVideo?.studyProgress?.mode);
    if (videoChanged || (!cues.length && nextCues.length > 0 && mode === 'prepare' && nextSavedMode !== 'prepare')) {
      mode = nextSavedMode;
    }
    video = nextVideo;
    episode = nextEpisode;
    const storedPosition = nextVideo?.studyProgress?.savedPosition ?? null;
    if (videoChanged || !savedPosition || !storedPosition || storedPosition.savedAt >= savedPosition.savedAt) {
      savedPosition = storedPosition;
    }
    const key = nextCues.length ? `${video.videoId}/${episode.id}/${episode.srtVersion}/${episode.startCueId}/${episode.endCueId}` : '';
    if (videoChanged) {
      watchMoreMenu.close();
      sidebarMoreMenu.close();
      closeConfirm();
      closeResetConfirm();
      cancelPlayback('video-change');
      navigationPausePending = false;
      clearSeekPending();
      resetSpeedState();
      if (captionTemporarilyHidden) {
        captionTemporarilyHidden = false;
        renderCaptionVisibilityButton();
      }
      currentMs = null;
      watchOffsetFloorMs = null;
      renderedTime = undefined;
      playing = null;
      if (savedPositionStatus) {
        savedPositionStatus.hidden = true;
        savedPositionStatus.textContent = '';
      }
      if (noteQuickStatus) {
        noteQuickStatus.hidden = true;
        noteQuickStatus.textContent = '';
      }
      if (activeNoteNavToken === null && pendingNoteSeek && pendingNoteSeek.note.videoId !== nextVideo?.videoId) {
        cancelPendingNoteOpen();
      }
    }
    if (key !== scope) {
      resetLessonOptions();
      resetReviewAnswers();
      clearDictationSession();
      quickPractice = false;
      reviewOrigin = null;
      positionWrite++;
      noteSaveToken++;
      pendingStars.clear();
      priorityStatus.hidden = true;
      if (noteQuickStatus) noteQuickStatus.hidden = true;
      if (savedPositionStatus) savedPositionStatus.hidden = true;
      watchMoreMenu.close();
      sidebarMoreMenu.close();
      scope = key;
      closeConfirm();
      closeResetConfirm();
      clearSeekPending();
      if (activeNoteNavToken === null && pendingNoteSeek
        && (pendingNoteSeek.note.videoId !== video?.videoId || pendingNoteSeek.note.episodeId !== episode?.id)) {
        cancelPendingNoteOpen();
      }
      stopRetellTimerInterval();
      clearRetellCopyFeedback();
      if (sidebarNoteStatus) {
        sidebarNoteStatus.hidden = true;
        sidebarNoteStatus.textContent = '';
      }
      if (retellNudge) retellNudge.hidden = true;
      if (!videoChanged && cancelPlayback('scope-change')) pauseForNavigation();
      cues = nextCues;
      syncRetellRangeOptions();
      renderedTime = undefined;
      playing = null;
      const saved = video?.studyProgress?.episodes?.[episode?.id];
      const resume = saved?.srtVersion === episode?.srtVersion ? saved : undefined;
      watched = !!resume?.watchedRange && resume.watchedRange === `${episode.startCueId}:${episode.endCueId}`;
      draftWrites.clear();
      const sourceCueIds = new Set(cues.map(cue => cue.id));
      const protectedCueIds = new Set();
      const preservedGroupIds = new Set();
      for (const id of Object.keys(resume?.dictation ?? {})) {
        if (sourceCueIds.has(id)) protectedCueIds.add(id);
        else if (parseDictationGroupId(id)) preservedGroupIds.add(id);
      }
      for (const id of Object.keys(resume?.review?.cards ?? {})) {
        if (sourceCueIds.has(id)) protectedCueIds.add(id);
        else if (parseDictationGroupId(id)) preservedGroupIds.add(id);
      }
      dictationItems = buildDictationGroups(cues, {
        srtVersion: episode?.srtVersion ?? 1,
        protectedCueIds,
        preservedGroupIds,
        translations: episode ? video?.translations?.[episode.id] : undefined,
      });
      spokenSourceSet = new Set(cues.filter(cue => checkDictation(cue.text, '').expectedCount).map(cue => cue.id));
      spokenCues = dictationItems.filter(item => checkDictation(item.text, '').expectedCount).map(item => item.id);
      spokenSet = new Set(spokenCues);
      const restoredDictation = new Map();
      for (const [id, item] of Object.entries(resume?.dictation ?? {})) {
        const cue = dictationItems.find(entry => entry.id === id);
        if (!cue || !item) continue;
        const checkedValue = item.checkedValue;
        const result = checkedValue !== undefined ? gradedResult(analyzeDictation(cue.text, checkedValue)) : undefined;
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
      const restoredCards = {};
      for (const [id, card] of Object.entries(resume?.review?.cards ?? {})) {
        if (!dictationItems.some(entry => entry.id === id) || !card) continue;
        restoredCards[id] = { ...card };
      }
      const restoredDaily = {};
      for (const [day, counts] of Object.entries(resume?.review?.daily ?? {})) {
        if (isValidDateKey(day) && counts) restoredDaily[day] = { ...counts };
      }
      reviewStates.set(scope, { cards: restoredCards, daily: restoredDaily });
      if (resume?.dictationCueId) dictationPositions.set(scope, resume.dictationCueId);
      else dictationPositions.delete(scope);
      if (mode === 'review') {
        loadReviewQueue(false);
      } else {
        const cueId = dictationPositions.get(scope);
        renderSelected(findDictationItem(dictationItems, cueId) ?? dictationItems[0]);
      }
    } else if (cues.length && episode && video?.translations?.[episode.id] !== prevTranslationRef) {
      // Same-tab translation update: keep every practiced single cue and merged group intact,
      // while refreshing unpracticed cues against the new speaker information.
      const sourceCueIds = new Set(cues.map(cue => cue.id));
      const protectedCueIds = new Set();
      const preservedGroupIds = new Set();
      const saved = video?.studyProgress?.episodes?.[episode.id];
      const resume = saved?.srtVersion === episode.srtVersion ? saved : undefined;
      for (const id of [
        ...Object.keys(resume?.dictation ?? {}),
        ...Object.keys(resume?.review?.cards ?? {}),
        ...(dictationAttempts.get(scope)?.keys() ?? []),
        ...Object.keys(currentReviewState().cards ?? {}),
      ]) {
        if (sourceCueIds.has(id)) protectedCueIds.add(id);
        else if (parseDictationGroupId(id)) preservedGroupIds.add(id);
      }
      dictationItems = buildDictationGroups(cues, {
        srtVersion: episode.srtVersion,
        protectedCueIds,
        preservedGroupIds,
        translations: video.translations?.[episode.id],
      });
      spokenCues = dictationItems.filter(item => checkDictation(item.text, '').expectedCount).map(item => item.id);
      spokenSet = new Set(spokenCues);
      if (selected) {
        selected = findDictationItem(dictationItems, selected.id) ?? findDictationItem(dictationItems, selected.anchorCueId) ?? dictationItems[0] ?? null;
      }
    }
    if (video?.srt) {
      episodeSelect.replaceChildren(...video.episodes.filter(item => item.srtVersion === video.srt.version)
        .map(item => new Option(item.title, item.id)));
      episodeSelect.value = episode?.id ?? '';
    }
    renderSavedPositionControls();
    if (videoChanged && mode !== 'prepare' && cues.length) player.hideCaptions();
    renderMode();
  }

  async function persist(change, trackKey = null, isCurrent = undefined) {
    if (!video) return;
    const targetVideoId = video.videoId;
    const targetScope = scope;
    const needsEpisode = Boolean(change.cueId || change.watched || change.dictationCueId || change.dictationAttempt || change.reviewUpdate);
    if (needsEpisode && !episode) return;
    const payload = needsEpisode ? { episodeId: episode.id, srtVersion: episode.srtVersion, ...change } : { ...change };
    const attempt = trackKey ? { status: 'Saving…' } : null;
    if (attempt) {
      draftWrites.set(trackKey, attempt);
      renderSaveStatus();
    }
    try {
      const write = writeQueue.then(() => saveProgress(targetVideoId, payload, { isCurrent }));
      writeQueue = write.catch(() => {});
      const saved = await write;
      if (attempt) attempt.status = 'Saved';
      if (attempt && targetScope === scope && draftWrites.get(trackKey) === attempt && selected && trackKey === `${mode}:${selected.id}`) {
        renderSaveStatus();
      }
      return saved;
    } catch {
      if (attempt) attempt.status = 'Could not save. Please try again.';
    }
    if (attempt && targetScope === scope && draftWrites.get(trackKey) === attempt && selected && trackKey === `${mode}:${selected.id}`) {
      renderSaveStatus();
    }
    return undefined;
  }

  function persistDictationDelta(cueId, delta) {
    if (!episode || !video) return;
    void persist({
      ...(!quickPractice ? { dictationCueId: cueId } : {}),
      dictationAttempt: { cueId, ...delta },
    }, `dictation:${cueId}`);
  }

  async function setCueReviewFlag(cueId, patch) {
    if (!episode || !video || !cueId) return;
    const state = currentReviewState();
    if (patch.starred !== undefined) {
      if (pendingStars.has(cueId)) return;
      pendingStars.add(cueId);
      priorityStatus.hidden = true;
      renderCueFlags();
      const saved = await persist({ reviewUpdate: { cueId, starred: patch.starred } });
      // A new context may reuse the same cue ID, even after returning to this episode.
      if (state !== currentReviewState()) return;
      pendingStars.delete(cueId);
      const record = saved?.studyProgress?.episodes?.[episode.id];
      const card = record?.review?.cards?.[cueId];
      if (!saved || saved.videoId !== video.videoId || record?.srtVersion !== episode.srtVersion
          || Boolean(card?.starred) !== patch.starred) {
        if (selected?.id === cueId) {
          priorityStatus.textContent = 'Could not save review priority. Please try again.';
          priorityStatus.hidden = false;
          renderCueFlags();
        }
        return;
      }
      // Only this flag belongs to this write. A newer local action may have changed suspect.
      const updated = { ...state.cards[cueId] };
      if (patch.starred) updated.starred = true;
      else delete updated.starred;
      if (Object.keys(updated).length) state.cards[cueId] = updated;
      else delete state.cards[cueId];
    } else {
      const next = { ...state.cards[cueId] };
      if (patch.suspect) next.suspect = true;
      else delete next.suspect;
      if (Object.keys(next).length) state.cards[cueId] = next;
      else delete state.cards[cueId];
      void persist({ reviewUpdate: { cueId, ...patch } }, `review:${cueId}`);
    }
    if (mode === 'review') {
      const checked = reviewAnswers.get(cueId);
      if (checked && patch.suspect !== undefined) checked.suspect = Boolean(patch.suspect);
      if (patch.suspect === true && selected?.id === cueId) {
        loadReviewQueue(true);
      } else if (patch.suspect === false && !selected) {
        loadReviewQueue(false);
      } else {
        if (reviewTurn && reviewTurn.cueId === cueId && patch.starred !== undefined) {
          reviewTurn.starred = Boolean(patch.starred);
        }
        renderEditor();
      }
    } else {
      renderCueFlags();
      renderCheckedPrompt();
    }
    renderTasks();
  }

  async function saveCurrentPosition() {
    if (!episode || !video || !cues.length) return;
    const targetCue = (mode === 'understand' ? playing : selected) ?? cues[0];
    if (!targetCue) return;
    const sourceCueId = targetCue.anchorCueId ?? targetCue.id;
    const timeMs = mode === 'understand' && currentMs !== null ? currentMs : targetCue.startMs;
    const request = ++positionWrite;
    const targetScope = scope;
    const isCurrent = () => request === positionWrite && scope === targetScope;
    const position = {
      episodeId: episode.id,
      srtVersion: episode.srtVersion,
      cueId: sourceCueId,
      timeMs,
    };
    if (savedPositionStatus) {
      savedPositionStatus.textContent = 'Saving spot…';
      savedPositionStatus.hidden = false;
    }
    const saved = await persist({ savedPosition: position }, null, isCurrent);
    if (!isCurrent()) return;
    const confirmed = saved?.studyProgress?.savedPosition;
    if (!confirmed || saved.videoId !== video.videoId ||
        !Object.entries(position).every(([key, value]) => confirmed[key] === value)) {
      if (savedPositionStatus) savedPositionStatus.textContent = 'Could not save spot. Please try again.';
      return;
    }
    savedPosition = confirmed;
    renderSavedPositionControls();
    if (savedPositionStatus) {
      savedPositionStatus.textContent = `Saved spot · ${formatRetellClock(confirmed.timeMs)}`;
      savedPositionStatus.hidden = false;
    }
  }

  async function restoreSavedPosition() {
    if (!savedPosition || !video) return;
    if (!video.srt || savedPosition.srtVersion !== video.srt.version) {
      if (savedPositionStatus) {
        savedPositionStatus.textContent = 'Subtitles updated to a new version. Saved spot no longer matches.';
        savedPositionStatus.hidden = false;
      }
      return;
    }
    if (!player.ready || player.isAd === true) return;
    if (savedPosition.episodeId !== episode?.id) {
      await selectEpisode(savedPosition.episodeId);
    }
    const targetCue = cues.find(c => c.id === savedPosition.cueId);
    if (!targetCue) {
      if (savedPositionStatus) {
        savedPositionStatus.textContent = 'Saved line is outside the current episode range.';
        savedPositionStatus.hidden = false;
      }
      return;
    }
    const seekMs = savedPosition.timeMs ?? targetCue.startMs;
    if (!player.ready || player.isAd === true || !player.seekTo(seekMs / 1000)) return;
    const label = `${episode?.title ?? ''} · Line ${cues.indexOf(targetCue) + 1}`;
    if (currentMs !== null && seekMs === currentMs) {
      activeSavedPositionSeek = null;
      retrySavedPositionSeek = null;
      watchOffsetFloorMs = seekMs;
      renderedTime = undefined;
      renderSelected(findDictationItem(dictationItems, targetCue.id) ?? targetCue);
      if (savedPositionStatus) {
        savedPositionStatus.textContent = `Opened saved spot: ${label}.`;
        savedPositionStatus.hidden = false;
      }
      return;
    }
    armSeek(currentMs, seekMs, false);
    activeSavedPositionSeek = { label, targetCueId: targetCue.id, targetMs: seekMs };
    retrySavedPositionSeek = null;
    if (mode !== 'understand') {
      renderSelected(findDictationItem(dictationItems, targetCue.id) ?? targetCue);
    }
    if (savedPositionStatus) {
      savedPositionStatus.textContent = `Opening saved spot: ${label}…`;
      savedPositionStatus.hidden = false;
    }
  }

  function selectCue(cue) {
    if (!cue) return;
    closeConfirm();
    const running = cancelPlayback('manual-seek');
    if (running || [1, 3].includes(player.playerState)) pauseForNavigation();
    renderSelected(cue);
    if (player.ready && !player.isAd) player.seekTo(cue.startMs / 1000);
    if (mode === 'dictation' && !quickPractice) void persist({ dictationCueId: cue.id });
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
    let stopped = false;
    for (const event of events) {
      if (event.type === 'seek-ready' && !player.playSegment(event.startMs / 1000)) cancelPlayback('seek-failed');
      if (event.type === 'started') waitingForCueStart = false;
      if (event.type === 'ended' && selected && usesYouTubeDictationPadding()
        && typeof event.currentMs === 'number' && event.currentMs >= selected.endMs) {
        renderCueClock(selected.endMs - selected.startMs);
      }
      if (event.type === 'stop-requested') {
        player.pause();
        stopped = true;
      }
    }
    if (!playback.range) document.defaultView.clearInterval(watchdog);
    if (stopped && mode === 'review' && reviewPhase === 'listen') {
      reviewPhase = 'input';
      renderEditor();
      input.focus({ preventScroll: true });
    }
  }

  function usesYouTubeDictationPadding() {
    return mode === 'dictation' && video?.srt?.fileName === YOUTUBE_TRANSCRIPT_LABEL;
  }

  function resolvePracticePlaybackRange(cue) {
    const fallback = { startMs: cue.startMs, endMs: cue.endMs };
    if (!usesYouTubeDictationPadding()) return fallback;
    if (!Number.isFinite(cue.startMs) || !Number.isFinite(cue.endMs) || cue.endMs <= cue.startMs) return fallback;
    if (!episode || !Number.isFinite(episode.startMs) || !Number.isFinite(episode.endMs) || episode.endMs <= episode.startMs) {
      return fallback;
    }
    const minStartMs = Math.max(0, episode.startMs);
    const durationMs = Number.isFinite(player.duration) && player.duration > 0
      ? Math.round(player.duration * 1000)
      : null;
    const maxEndMs = durationMs !== null ? Math.min(episode.endMs, durationMs) : episode.endMs;
    const startMs = Math.max(minStartMs, cue.startMs - DICTATION_YT_LEAD_PAD_MS);
    const endMs = Math.min(maxEndMs, cue.endMs + DICTATION_YT_TAIL_PAD_MS);
    if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) return fallback;
    return { startMs, endMs };
  }

  function startPractice() {
    if (!practicesCue() || !selected || !player.ready || player.isAd) return false;
    const pausing = navigationPausePending || [1, 3].includes(player.playerState);
    navigationPausePending = false;
    cancelPlayback('replaced');
    const range = resolvePracticePlaybackRange(selected);
    const { playbackToken } = playback.begin('sentence', range, currentMs, performance.now(), pausing);
    const sent = pausing ? player.pause() : player.playSegment(range.startMs / 1000);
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

  function practiceHere() {
    if (practiceHereButton.disabled || !playing || !spokenSourceSet.has(playing.id)) return;
    const targetCue = findDictationItem(dictationItems, playing.id) ?? playing;
    closeConfirm();
    clearSeekPending();
    quickPractice = true;
    mode = 'dictation';
    cancelPlayback('mode-change');
    player.hideCaptions();
    renderSelected(targetCue);
    renderMode();
    drawer.setOpen(true);
    startPractice();
    input.focus({ preventScroll: true });
    void persist({ mode: 'dictation' });
  }

  function returnToWatch(resumeCue = selected) {
    closeConfirm();
    clearSeekPending();
    clearSessionFinishStatus();
    dictationFinished = false;
    const wasDictating = mode === 'dictation';
    const origin = mode === 'review' ? reviewOrigin : null;
    reviewOrigin = null;
    quickPractice = false;
    mode = 'understand';
    cancelPlayback('mode-change');
    navigationPausePending = false;
    player.hideCaptions();
    renderMode();
    void persist({ mode: 'understand' });
    if (origin?.timeMs != null && player.ready && !player.isAd) {
      if (!origin.playing) pauseForNavigation();
      const sent = origin.playing ? player.playSegment(origin.timeMs / 1000) : player.seekTo(origin.timeMs / 1000);
      if (sent) {
        watchOffsetFloorMs = origin.timeMs;
        renderedTime = undefined;
        if (origin.timeMs !== currentMs) armSeek(currentMs, origin.timeMs);
        else showCaption();
      }
    } else if (wasDictating && resumeCue && player.ready && !player.isAd) {
      const durationMs = player.duration !== null && player.duration > 0 ? Math.round(player.duration * 1000) : null;
      const resumeMs = durationMs ? Math.min(resumeCue.endMs, durationMs) : resumeCue.endMs;
      watchOffsetFloorMs = resumeMs;
      renderedTime = undefined;
      if (player.playSegment(resumeMs / 1000) && resumeMs !== currentMs) {
        armSeek(currentMs, resumeMs);
      }
    }
  }

  for (const [value, button] of modeButtons) button.addEventListener('click', () => {
    if (mode === value) return;
    if (value !== 'understand') cancelPendingNoteOpen();
    if (value === 'understand') {
      returnToWatch(selected);
      return;
    }
    closeConfirm();
    clearSeekPending();
    const wasPracticing = practicesCue();
    const fromReview = mode === 'review' ? reviewOrigin : null;
    reviewOrigin = value === 'review' ? {
      cueId: mode === 'dictation' ? selected?.id : null,
      quick: quickPractice,
      timeMs: mode === 'understand' && !player.isAd ? currentMs : null,
      playing: lastPlayerState === 1,
    } : null;
    mode = value;
    const running = cancelPlayback('mode-change');
    if (running || (wasPracticing || practicesCue()) && [1, 3].includes(player.playerState)) pauseForNavigation();
    if (mode !== 'prepare') player.hideCaptions();
    if (mode === 'dictation') {
      quickPractice = Boolean(fromReview?.quick);
      const cueId = fromReview?.cueId ?? dictationPositions.get(scope);
      renderSelected(findDictationItem(dictationItems, cueId) ?? dictationItems[0]);
      if (fromReview?.cueId) drawer.setOpen(true);
    } else if (mode === 'review') {
      loadReviewQueue(true);
      drawer.setOpen(true);
    }
    renderMode();
    if (mode === 'dictation' && !quickPractice) {
      const targetId = dictationPositions.get(scope) ?? selected?.id;
      void persist(targetId ? { mode, dictationCueId: targetId } : { mode });
    } else {
      void persist({ mode });
    }
  });

  watchSeekRetry?.addEventListener('click', () => {
    if (mode !== 'understand' || !seekPending || seekTargetMs === null || !player.ready || player.isAd === true) return;
    const retryNoteLabel = retryNoteSeekLabel;
    const retrySaved = retrySavedPositionSeek;
    if (player.seekTo(seekTargetMs / 1000)) {
      armSeek(seekOriginMs, seekTargetMs, false);
      if (retryNoteLabel) {
        activeNoteSeekLabel = retryNoteLabel;
        if (noteQuickStatus) {
          noteQuickStatus.textContent = `Opening clip: ${retryNoteLabel}…`;
          noteQuickStatus.hidden = false;
        }
      } else if (retrySaved) {
        activeSavedPositionSeek = retrySaved;
        if (savedPositionStatus) {
          savedPositionStatus.textContent = `Opening saved spot: ${retrySaved.label}…`;
          savedPositionStatus.hidden = false;
        }
      }
    }
  });
  practiceHereButton.addEventListener('click', practiceHere);
  watchContinue.addEventListener('click', () => {
    modeButtons.get('dictation').click();
    drawer.setOpen(true);
    input.focus({ preventScroll: true });
  });
  watchReview.addEventListener('click', () => modeButtons.get('review').click());
  practiceReturn.addEventListener('click', () => {
    const backToExercise = mode === 'review' && reviewOrigin?.cueId;
    modeButtons.get(backToExercise ? 'dictation' : 'understand').click();
    if (backToExercise) input.focus({ preventScroll: true });
    else (document.fullscreenElement ? byId('frame-actions-handle') : watchMoreToggle).focus({ preventScroll: true });
  });
  function restoreDraftAfterSpeed() {
    const selection = draftSelectionForSpeedPointer;
    draftSelectionForSpeedPointer = null;
    if (!selection || document.activeElement !== learningSpeedSelect
      || !practicesCue() || dictationInputWrap?.hidden || input.disabled) return;
    input.focus({ preventScroll: true });
    input.setSelectionRange(selection.start, selection.end, selection.direction);
  }
  learningSpeedSelect?.addEventListener('pointerdown', () => {
    draftSelectionForSpeedPointer = document.activeElement === input
      ? { start: input.selectionStart, end: input.selectionEnd, direction: input.selectionDirection ?? 'none' }
      : null;
  });
  learningSpeedSelect?.addEventListener('click', () => {
    const selection = draftSelectionForSpeedPointer;
    const win = document.defaultView;
    if (!selection || !win.CSS.supports('selector(:open)') || !learningSpeedSelect.matches(':open')) return;
    // Dismissing the browser picker without a change does not dispatch a close event.
    function checkPicker() {
      if (draftSelectionForSpeedPointer !== selection) return;
      if (learningSpeedSelect.matches(':open')) win.requestAnimationFrame(checkPicker);
      else restoreDraftAfterSpeed();
    }
    win.requestAnimationFrame(checkPicker);
  });
  learningSpeedSelect?.addEventListener('blur', () => {
    draftSelectionForSpeedPointer = null;
  });
  for (const speedSelect of speedSelects) {
    speedSelect.addEventListener('keydown', (event) => {
      if (speedSelect === learningSpeedSelect) draftSelectionForSpeedPointer = null;
      if (event.key === 'Enter') event.stopPropagation();
    });
    speedSelect.addEventListener('change', () => {
      viewlog?.recordInteraction();
      const requested = Number(speedSelect.value);
      requestPlaybackRate(requested, speedSelect);
      if (speedSelect === learningSpeedSelect) restoreDraftAfterSpeed();
    });
  }
  savePositionButton?.addEventListener('click', saveCurrentPosition);
  sidebarSavePositionButton?.addEventListener('click', saveCurrentPosition);
  restorePositionButton?.addEventListener('click', () => { void restoreSavedPosition(); });
  retellOpenButton?.addEventListener('click', () => openRetellPanel(null, watchMoreToggle ?? retellOpenButton));
  retellNudgeSpeak?.addEventListener('click', () => openRetellPanel('speak', watchMoreToggle ?? retellOpenButton));
  retellNudgeWrite?.addEventListener('click', () => openRetellPanel('write', watchMoreToggle ?? retellOpenButton));
  retellNudgeLater?.addEventListener('click', () => {
    if (retellNudge) retellNudge.hidden = true;
  });
  retellCloseButton?.addEventListener('click', () => hideRetellSurface(true));
  for (const [tab, button] of [['lesson', retellTabLesson], ['speak', retellTabSpeak], ['write', retellTabWrite]]) {
    button.addEventListener('click', () => {
      const state = currentRetellState();
      if (state.tab === tab) return;
      state.tab = tab;
      resetLessonOptions();
      clearRetellCopyFeedback();
      renderRetell();
      syncViewlogActivity();
    });
  }
  for (const option of [lessonWriting, lessonErrors]) {
    option.addEventListener('change', () => {
      clearRetellCopyFeedback();
      renderRetell();
    });
  }
  retellDur3Button?.addEventListener('click', () => {
    const state = currentRetellState();
    if (state.timer.status === 'running') return;
    state.timer = createRetellTimerState(3);
    renderRetell();
  });
  retellDur5Button?.addEventListener('click', () => {
    const state = currentRetellState();
    if (state.timer.status === 'running') return;
    state.timer = createRetellTimerState(5);
    renderRetell();
  });
  retellTimerStartButton?.addEventListener('click', () => {
    const state = currentRetellState();
    if (state.timer.status === 'running') return;
    state.timer = startRetellTimer(state.timer, getNowMs());
    renderRetell();
    retellWritingInput?.focus({ preventScroll: true });
  });
  retellTimerResetButton?.addEventListener('click', () => {
    const state = currentRetellState();
    state.timer = resetRetellTimer(state.timer);
    clearRetellCopyFeedback();
    renderRetell();
  });
  retellWritingInput?.addEventListener('input', () => {
    viewlog?.recordInteraction();
    const state = currentRetellState();
    state.writing = retellWritingInput.value;
    const range = resolveRetellRange(cues, state.startCueId, state.endCueId);
    state.writingRange = range.ok ? { startCueId: range.startCueId, endCueId: range.endCueId } : null;
    resetLessonOptions();
    clearRetellCopyFeedback();
    renderRetell();
  });
  retellRangeToggle.addEventListener('click', () => {
    const state = currentRetellState();
    state.rangeOpen = !state.rangeOpen;
    renderRetell();
  });
  retellStartSelect?.addEventListener('change', () => {
    const state = currentRetellState();
    resetLessonOptions();
    state.startCueId = retellStartSelect.value || null;
    state.rangeOpen = true;
    clearRetellCopyFeedback();
    renderRetell();
  });
  retellEndSelect?.addEventListener('change', () => {
    const state = currentRetellState();
    resetLessonOptions();
    state.endCueId = retellEndSelect.value || null;
    state.rangeOpen = true;
    clearRetellCopyFeedback();
    renderRetell();
  });
  retellRangeFullButton?.addEventListener('click', () => {
    const state = currentRetellState();
    resetLessonOptions();
    state.startCueId = null;
    state.endCueId = null;
    clearRetellCopyFeedback();
    renderRetell();
  });
  retellCopyLessonButton.addEventListener('click', () => { void copyRetellPrompt('lesson'); });
  retellCopySpeakButton?.addEventListener('click', () => { void copyRetellPrompt('speak'); });
  retellCopyWriteButton?.addEventListener('click', () => { void copyRetellPrompt('write'); });
  noteQuickSaveButton?.addEventListener('click', () => { void quickSaveCurrentNote('watch'); });
  // Keeping focus in the draft preserves its selection for quick mouse actions.
  for (const button of [sidebarMoreToggle, sidebarNoteSaveButton, cueStarToggle]) {
    button.addEventListener('mousedown', event => {
      if (document.activeElement === input) event.preventDefault();
    });
  }
  sidebarNoteSaveButton?.addEventListener('click', () => { void quickSaveCurrentNote('sidebar'); });
  notesOpenButton?.addEventListener('click', () => { void openNotesPanel(watchMoreToggle ?? notesOpenButton); });
  notesCloseButton?.addEventListener('click', () => hideNotesPanel(true, { cancelOpen: true }));
  notesPracticeBackButton?.addEventListener('click', () => {
    activePracticeNoteId = null;
    practiceMeaningRevealed = false;
    clearNotePracticeCopyFeedback();
    renderNotesPanel();
  });
  notesPracticeRevealButton?.addEventListener('click', () => {
    practiceMeaningRevealed = !practiceMeaningRevealed;
    renderNotesPractice();
  });
  notesPracticeInput?.addEventListener('input', () => {
    viewlog?.recordInteraction();
    clearNotePracticeCopyFeedback();
    renderNotesPractice();
  });
  notesPracticeCopyButton?.addEventListener('click', () => { void copyNotePracticePrompt(); });
  for (const area of [watchBar, byId('learning-sidebar'), retellPanel, notesPanel]) {
    area?.addEventListener('click', (event) => {
      if (event.target?.closest?.('button:not(:disabled), input, textarea, select, summary')) {
        viewlog?.recordInteraction();
      }
    });
  }
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && retellOpen && mode === 'understand') renderRetell();
  });
  cueStarToggle?.addEventListener('click', () => {
    if (!selected) return;
    const current = Boolean(currentReviewState().cards[selected.id]?.starred);
    setCueReviewFlag(selected.id, { starred: !current });
  });
  cueSuspectToggle?.addEventListener('click', () => {
    if (!selected) return;
    const current = Boolean(currentReviewState().cards[selected.id]?.suspect);
    setCueReviewFlag(selected.id, { suspect: !current });
  });
  reviewReadyInputButton?.addEventListener('click', () => {
    if (mode !== 'review' || reviewPhase !== 'listen') return;
    reviewPhase = 'input';
    renderEditor();
    input.focus({ preventScroll: true });
  });

  episodeSelect.addEventListener('change', async () => {
    episodeSelect.disabled = true;
    await selectEpisode(episodeSelect.value);
    episodeSelect.disabled = false;
    episodeSelect.value = episode?.id ?? '';
  });
  input.addEventListener('input', () => {
    if (!selected) return;
    clearSessionFinishStatus();
    viewlog?.recordInteraction();
    if (mode === 'review') {
      if (!reviewTurn) return;
      reviewTurn.value = input.value;
      reviewTurn.edited = true;
      const previous = reviewAnswers.get(selected.id);
      if (previous) previous.edited = true;
      reviewTurn.revealed = false;
      if (!answer.hidden) renderDictationResult();
      else renderDictationControls();
      return;
    }
    if (mode !== 'dictation') return;
    closeConfirm();
    closeResetConfirm();
    updateAttempt({ value: input.value, revealed: false, skipped: false, edited: true });
    persistDictationDelta(selected.id, { value: input.value, skipped: false });
    if (!answer.hidden) renderDictationResult();
    else renderDictationControls();
    renderTasks();
  });
  sequentialButton.addEventListener('click', () => {
    if (mode !== 'dictation' || !quickPractice || !selected) return;
    quickPractice = false;
    dictationPositions.set(scope, selected.id);
    void persist({ dictationCueId: selected.id });
    renderEditor();
    input.focus({ preventScroll: true });
  });
  previousButton.addEventListener('click', () => {
    if (navigation.hidden) return;
    if (mode === 'review') {
      if (reviewIndex > 0) enterReviewItem(reviewIndex - 1, true);
      return;
    }
    selectCue(dictationItems[dictationItems.indexOf(selected) - 1]);
    input.focus();
  });
  replayButton.addEventListener('click', () => {
    closeConfirm();
    closeResetConfirm();
    replay();
  });
  function applyHint(kind) {
    if (!practicesCue() || !selected || !spokenSet.has(selected.id)) return;
    if (mode === 'review' && (reviewPhase !== 'input' || !reviewTurn)) return;
    closeConfirm();
    closeResetConfirm();
    const prevHints = mode === 'review' ? reviewTurn.hints : currentAttempt()?.hints ?? {};
    const hint = nextDictationHint(selected.text, input.value, prevHints, kind);
    if (!hint.ok) {
      if (hintOutput) {
        const messages = {
          complete: 'Exact match already.',
          'extra-only': 'Extra words only — no missed word to hint.',
          'punctuation-only': 'Punctuation only — no missed word to hint.',
          'no-spoken-words': 'No dialogue in this clip to hint.',
        };
        hintOutput.textContent = messages[hint.reason] ?? '';
        hintOutput.hidden = !hintOutput.textContent;
      }
      return;
    }
    const prevEntry = prevHints?.[String(hint.wordIndex)];
    const prevLetters = Number.isInteger(prevEntry?.letters) && prevEntry.letters > 0 ? prevEntry.letters : 0;
    const nextLetters = Number.isInteger(hint.entry?.letters) && hint.entry.letters > 0 ? hint.entry.letters : 0;
    const revealedNewInfo = !prevEntry?.revealed && nextLetters > prevLetters;
    if (hintOutput) {
      hintOutput.textContent = `Word #${hint.wordNumber}: ${hint.hintText}`;
      hintOutput.hidden = false;
    }
    viewlog?.recordInteraction();
    if (revealedNewInfo) {
      viewlog?.recordHint(kind);
    }
    if (mode === 'review') {
      reviewTurn.hints = hint.hints;
      if (kind === 'word' || hint.entry?.revealed) reviewTurn.usedWordReveal = true;
      else reviewTurn.usedLetterHint = true;
      input.focus({ preventScroll: true });
      return;
    }
    updateAttempt({ value: input.value, hints: hint.hints, skipped: false });
    persistDictationDelta(selected.id, {
      skipped: false,
      hints: { [String(hint.wordIndex)]: { ...hint.entry } },
    });
    renderSaveStatus();
    renderTasks();
    input.focus({ preventScroll: true });
  }

  hintLetterButton?.addEventListener('click', () => applyHint('letter'));
  hintWordButton?.addEventListener('click', () => applyHint('word'));

  redoButton.addEventListener('click', () => {
    openResetConfirm();
  });
  resetConfirmNoButton?.addEventListener('click', () => closeResetConfirm(true));
  resetConfirmYesButton?.addEventListener('click', () => {
    const target = pendingResetTarget;
    closeResetConfirm();
    if (!target || mode !== 'dictation' || !selected) return;
    if (
      (video?.videoId ?? null) !== target.videoId
      || (episode?.id ?? null) !== target.episodeId
      || scope !== target.scope
      || selected.id !== target.cueId
    ) return;
    clearHintOutput();
    clearSessionFinishStatus();
    const cueId = selected.id;
    dictationSessionSubmitted.delete(cueId);
    dictationAttempts.get(scope)?.delete(cueId);
    persistDictationDelta(cueId, { reset: true });
    input.value = '';
    renderEditor();
    renderTasks();
    input.focus({ preventScroll: true });
  });
  resetConfirmBox?.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !event.isComposing) {
      event.preventDefault();
      event.stopPropagation();
      closeResetConfirm(true);
    }
  });
  nextButton.addEventListener('click', () => {
    if (navigation.hidden) return;
    clearSessionFinishStatus();
    if (mode === 'review') {
      if (!selected) return;
      if (reviewIndex < reviewQueue.length - 1) {
        enterReviewItem(reviewIndex + 1, true);
      } else {
        void finishPracticeSession();
      }
      return;
    }
    if (mode !== 'dictation' || !selected) return;
    const index = dictationItems.indexOf(selected);
    const isLast = index >= dictationItems.length - 1;
    if (isLast) {
      void finishPracticeSession();
      return;
    }
    if (isCueCompleted(selected)) {
      closeConfirm();
      selectCue(dictationItems[index + 1]);
      input.focus();
      return;
    }
    openConfirm('next');
  });
  confirmNoButton.addEventListener('click', () => closeConfirm(true));
  confirmYesButton.addEventListener('click', () => {
    const action = pendingConfirmAction;
    closeConfirm();
    if (mode !== 'dictation' || !selected || !action) return;
    const skippedCue = selected;
    const index = dictationItems.indexOf(skippedCue);
    if (spokenSet.has(skippedCue.id)) {
      updateAttempt({ skipped: true, revealed: false });
      persistDictationDelta(skippedCue.id, { skipped: true });
    }
    renderTasks();
    renderDictationControls();
    if (action === 'finish' || index >= dictationItems.length - 1) returnToWatch(skippedCue);
    else {
      selectCue(dictationItems[index + 1]);
      input.focus();
    }
  });
  confirmBox.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !event.isComposing) {
      event.preventDefault();
      closeConfirm(true);
    }
  });
  lookupReplayButton?.addEventListener('click', () => {
    closeConfirm();
    closeResetConfirm();
    replay();
    if (!dictationInputWrap?.hidden && !input.disabled) input.focus({ preventScroll: true });
  });
  showAnswer.addEventListener('click', () => {
    if (mode === 'review') {
      if (!reviewTurn) return;
      reviewTurn.revealed = !reviewTurn.revealed;
      if (reviewTurn.revealed) reviewTurn.sawAnswer = true;
      renderDictationResult();
      return;
    }
    updateAttempt({ revealed: !currentAttempt()?.revealed });
    renderDictationResult();
  });
  document.addEventListener('selectionchange', () => {
    if (!lookupNav.hidden) renderLookupLinks();
  });
  input.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !event.isComposing) {
      if (resetConfirmBox && !resetConfirmBox.hidden) {
        event.preventDefault();
        closeResetConfirm(true);
        return;
      }
      if (!confirmBox.hidden) {
        event.preventDefault();
        closeConfirm(true);
        return;
      }
    }
    if (event.key !== 'Enter' || event.isComposing || event.keyCode === 229) return;
    // Opening More by mouse can deliberately leave focus and the selection here.
    if (event.repeat || sidebarMoreMenu.isOpen() || hintMenu.isOpen()) {
      event.preventDefault();
      return;
    }
    if (event.ctrlKey) {
      event.preventDefault();
      replay();
    } else if (mode === 'review' && selected && reviewTurn && reviewPhase === 'input') {
      event.preventDefault();
      closeConfirm();
      clearHintOutput();
      clearSessionFinishStatus();
      const targetCue = selected;
      const targetTurn = reviewTurn;
      const targetScope = scope;
      const targetEpisodeId = episode?.id;
      const analysis = analyzeDictation(targetCue.text, input.value);
      viewlog?.recordInteraction();
      if (video && episode) {
        viewlog?.recordCheckedCue({
          mode: 'review',
          videoId: video.videoId,
          episodeId: episode.id,
          srtVersion: episode.srtVersion,
          cueId: targetCue.id,
        });
      }
      const outcome = classifyReviewOutcome({
        complete: analysis.complete,
        usedLetterHint: targetTurn.usedLetterHint,
        usedWordReveal: targetTurn.usedWordReveal,
      });
      const today = getTodayKey();
      const state = currentReviewState();
      const existingCard = state.cards[targetCue.id];
      targetTurn.value = input.value;
      targetTurn.checkedValue = input.value;
      targetTurn.result = gradedResult(analysis);
      targetTurn.revealed = false;
      targetTurn.edited = false;
      if (targetTurn.result.expectedCount) rememberReviewAnswer(targetCue, targetTurn, analysis, today);
      if (existingCard?.lastReviewedDay === today) {
        targetTurn.submitted = true;
        targetTurn.outcomeText = `Schedule locked from first check today (${existingCard.intervalDays}d · ${existingCard.nextDueDay}). Re-checking keeps the schedule.`;
        renderEditor();
        renderTasks();
        return;
      }
      targetTurn.outcomeText = '';
      renderEditor();
      renderTasks();
      void persist({
        reviewUpdate: { cueId: targetCue.id, outcome, today },
      }, `review:${targetCue.id}`).then((saved) => {
        if (!saved || targetScope !== scope || !targetEpisodeId) return;
        const storedReview = saved.studyProgress?.episodes?.[targetEpisodeId]?.review;
        if (storedReview) {
          const nextState = currentReviewState();
          nextState.cards = Object.fromEntries(Object.entries(storedReview.cards ?? {}).map(([k, v]) => [k, { ...v }]));
          nextState.daily = Object.fromEntries(Object.entries(storedReview.daily ?? {}).map(([k, v]) => [k, { ...v }]));
        }
        const storedCard = storedReview?.cards?.[targetCue.id];
        const storedToday = storedReview?.daily?.[today] ?? { newCount: 0, reviewCount: 0 };
        if (reviewTurn !== targetTurn) {
          if (mode === 'review' && reviewFinished) {
            reviewQueue = refreshReviewSnapshot().queue;
            renderEditor();
          }
          renderTasks();
          return;
        }
        if (storedCard?.lastReviewedDay === today) {
          targetTurn.submitted = true;
          if (storedCard.lastOutcome === 'pass') {
            targetTurn.outcomeText = `Correct without hints · Next review in ${storedCard.intervalDays}d (${storedCard.nextDueDay}).`;
          } else if (storedCard.lastOutcome === 'hint') {
            targetTurn.outcomeText = `Correct with letter hint · Next review in ${storedCard.intervalDays}d (${storedCard.nextDueDay}).`;
          } else {
            targetTurn.outcomeText = `Needs practice · Review again in ${storedCard.intervalDays}d (${storedCard.nextDueDay}).`;
          }
        } else {
          targetTurn.outcomeText = `Daily limit reached (${storedToday.reviewCount}/${MAX_REVIEW_PER_DAY} due · ${storedToday.newCount}/${MAX_NEW_PER_DAY} new). Not added to schedule.`;
        }
        renderEditor();
        renderTasks();
      });
    } else if (mode === 'dictation' && selected) {
      event.preventDefault();
      closeConfirm();
      clearHintOutput();
      clearSessionFinishStatus();
      const prev = currentAttempt();
      const analysis = analyzeDictation(selected.text, input.value);
      if (analysis.expectedCount > 0) {
        dictationSessionSubmitted.set(selected.id, {
          scope,
          itemId: selected.id,
          cueIds: selected.cueIds ? [...selected.cueIds] : [selected.id],
          checkedValue: input.value,
          complete: analysis.complete,
        });
      }
      viewlog?.recordInteraction();
      if (video && episode) {
        viewlog?.recordCheckedCue({
          mode: 'dictation',
          videoId: video.videoId,
          episodeId: episode.id,
          srtVersion: episode.srtVersion,
          cueId: selected.id,
        });
      }
      const nextAttempts = (prev?.attempts ?? 0) + 1;
      const firstResult = prev?.firstResult ?? analysis.summary;
      updateAttempt({
        value: input.value,
        checkedValue: input.value,
        result: gradedResult(analysis),
        edited: false,
        attempts: nextAttempts,
        firstResult,
        lastResult: analysis.summary,
        revealed: false,
        skipped: false,
      });
      persistDictationDelta(selected.id, {
        value: input.value,
        checkedValue: input.value,
        skipped: false,
        incrementAttempt: true,
        firstResult: { ...analysis.summary },
        lastResult: { ...analysis.summary },
      });
      renderDictationResult();
      renderTasks();
    }
  });

  function resetPlayback() {
    viewlog?.resetPlayback?.();
    currentMs = null;
    watchOffsetFloorMs = null;
    canShowVideo = false;
    closeConfirm();
    clearSeekPending();
    cancelPlayback('reset');
    resetSpeedState();
    lastPlayerState = null;
    navigationPausePending = false;
    replayButton.disabled = true;
    renderCueClock(0);
    showCaption();
  }

  /** @param {PlayerEvent} event @param {boolean} [matchesVideo] @param {boolean} [videoConfirmed] */
  function observe(event, matchesVideo = true, videoConfirmed = matchesVideo) {
    if (event.type === 'ready' && mode !== 'prepare') player.hideCaptions();
    if (event.type === 'error' || !matchesVideo) {
      viewlog?.observePlayer({
        matchesVideo: false,
        videoConfirmed: false,
        isAd: Boolean(event.isAd),
        seekPending: false,
        playerState: -1,
      });
      resetPlayback();
      return;
    }
    canShowVideo = player.ready;
    replayButton.disabled = !player.ready || player.isAd === true || !selected;
    if (event.type === 'ready' || event.type === 'telemetry' || event.type === 'playbackRate') {
      syncSpeedFromPlayer(event);
    }
    if (pendingNoteSeek && player.ready && player.isAd !== true) {
      void finishPendingNoteSeek();
    }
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
    if (event.isAd || event.playerState === 0) {
      currentMs = null;
      watchOffsetFloorMs = null;
    } else if (sampleMs !== null) {
      currentMs = sampleMs;
      const pausedSeek = !seekPending && previousMs !== null && previousState === 2
        && event.playerState === 2 && sampleMs !== previousMs;
      if (previousMs === null || pausedSeek || (!seekPending && (previousMs - sampleMs >= 300 || sampleMs - previousMs > 1500))) {
        watchOffsetFloorMs = sampleMs;
      }
      if (seekPending) {
        if (seekMustLeaveOrigin) {
          if (seekOriginMs !== null && Math.abs(sampleMs - seekOriginMs) >= 1000) {
            seekMustLeaveOrigin = false;
            seekOriginMs = sampleMs;
          }
        } else if (isSeekConfirmed(sampleMs, seekOriginMs, seekTargetMs)) {
          clearSeekPending('arrived');
        }
      }
    }
    if (!event.isAd && !navigationPausePending && !playback.range && !dictationFinished && !reviewFinished && event.playerState === 1 && previousState !== 1) startPractice();
    if (mode === 'understand' && !watched && !wasSeekPending && cues.length && !event.isAd && previousState === 1
      && previousMs >= episode.startMs && previousMs < episode.endMs && sampleMs >= episode.endMs) {
      watched = true;
      renderTasks();
      void persist({ watched: true });
      const naturalEndStep = event.playerState === 1 && sampleMs - previousMs <= 5000;
      if (naturalEndStep && retellNudge && !retellNudgedScopes.has(scope) && !retellOpen) {
        retellNudgedScopes.add(scope);
        retellNudge.hidden = false;
      }
    }
    applyPlaybackEvents(playback.observe(playback.playbackToken, {
      currentMs: sampleMs, state: event.playerState, isAd: event.isAd,
    }, performance.now()));
    if (practicesCue() && selected && !event.isAd && !waitingForCueStart && sampleMs !== null) {
      const { startMs, endMs } = selected;
      const activeRange = playback.range;
      const windowStartMs = activeRange ? Math.min(startMs, activeRange.startMs) : startMs;
      const windowEndMs = activeRange ? Math.max(endMs, activeRange.endMs) : endMs;
      const inWindow = sampleMs >= windowStartMs && sampleMs <= windowEndMs;
      const crossedEnd = previousMs !== null && previousMs >= windowStartMs && previousMs <= windowEndMs && sampleMs > windowEndMs;
      if (inWindow || crossedEnd) {
        renderCueClock(Math.max(0, Math.min(sampleMs, endMs) - startMs));
      }
    }
    showCaption();
    viewlog?.observePlayer({
      matchesVideo,
      videoConfirmed,
      isAd: Boolean(event.isAd ?? player.isAd),
      seekPending,
      playerState: event.playerState,
      isTelemetry: event.type === 'telemetry',
    });
  }

  return { setContext, observe, resetPlayback };
}
