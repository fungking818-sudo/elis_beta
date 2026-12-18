import { YOUTUBE_TRANSCRIPT_LABEL } from '../subtitles/youtube.js';
import { SegmentPlayback } from '../video/playback.js';
import { formatTime } from '../video/time.js';
import { normalizeYouTubeTitle } from '../video/url.js';
import { renderLearningCaption, setupCaptionSettings } from './captions.js';
import { buildDictationFeedbackPrompt, buildReviewFeedbackPrompt, createFeedbackCopy, reviewPromptGroups } from './dictation-prompt.js';
import { analyzeDictation, checkDictation, nextDictationHint } from './dictation.js';
import { buildDictationGroups, findDictationItem, parseDictationGroupId } from './dictation-groups.js';
import { createPracticeDrawer } from './drawer.js';
import { createPopoverMenu } from './popover.js';
import {
  applyAiReviewSuggestion, auditReviewSuggestion, buildReviewQueue, classifyReviewOutcome,
  collectReviewCandidateBatch, isValidDateKey, localDateKey, MAX_NEW_PER_DAY, MAX_REVIEW_PER_DAY,
} from './review.js';
import {
  buildNotePracticeAiPayload, buildReviewSuggestionAiPayload, buildWriteRetellAiPayload,
  validateNotePracticeResponse, validateReviewSuggestionResponse, validateWriteRetellResponse,
} from '../ai/gemini.js';
import {
  collectLessonMistakes, createRetellTimerState, evaluateRetellPrompt, formatRetellClock, formatTimerClock,
  readRetellTimer, resetRetellTimer, resolveRetellRange, startRetellTimer,
} from './retell.js';
import {
  buildNotePracticePrompt, flattenLibraryNotes, formatNoteMeta, validateNoteSourceMatch,
} from './notes.js';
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
  const retellAiPreviewButton = byId('retell-ai-preview-btn');
  const retellAiPreviewBox = byId('retell-ai-preview-box');
  const retellAiPreviewMeta = byId('retell-ai-preview-meta');
  const retellAiPreviewText = byId('retell-ai-preview-text');
  const retellAiSendButton = byId('retell-ai-send');
  const retellAiCancelButton = byId('retell-ai-cancel');
  const retellAiStatus = byId('retell-ai-status');
  const retellAiResultBox = byId('retell-ai-result');
  const retellAiNatural = byId('retell-ai-natural');
  const retellAiNeutral = byId('retell-ai-neutral');
  const retellAiNotes = byId('retell-ai-notes');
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
  const notesPracticeAiPreviewButton = byId('notes-practice-ai-preview-btn');
  const notesPracticeAiPreviewBox = byId('notes-practice-ai-preview-box');
  const notesPracticeAiPreviewMeta = byId('notes-practice-ai-preview-meta');
  const notesPracticeAiPreviewText = byId('notes-practice-ai-preview-text');
  const notesPracticeAiSendButton = byId('notes-practice-ai-send');
  const notesPracticeAiCancelButton = byId('notes-practice-ai-cancel');
  const notesPracticeAiStatus = byId('notes-practice-ai-status');
  const notesPracticeAiResultBox = byId('notes-practice-ai-result');
  const notesPracticeAiRevised = byId('notes-practice-ai-revised');
  const notesPracticeAiNuance = byId('notes-practice-ai-nuance');
  const notesPracticeAiExample = byId('notes-practice-ai-example');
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
  const reviewAiSection = byId('review-ai-section');
  const reviewAiPreviewButton = byId('review-ai-preview-btn');
  const reviewAiPreviewBox = byId('review-ai-preview-box');
  const reviewAiPreviewMeta = byId('review-ai-preview-meta');
  const reviewAiPreviewText = byId('review-ai-preview-text');
  const reviewAiSendButton = byId('review-ai-send');
  const reviewAiCancelButton = byId('review-ai-cancel');
  const reviewAiStatus = byId('review-ai-status');
  const reviewAiResultBox = byId('review-ai-result');
  const reviewAiLocalList = byId('review-ai-local-list');
  const reviewAiSuggestedList = byId('review-ai-suggested-list');
  const reviewAiGroundedList = byId('review-ai-grounded');
  const reviewAiUngroundedList = byId('review-ai-ungrounded');
  const reviewAiApplyButton = byId('review-ai-apply');
  const cueFlags = byId('cue-flags');
  const cueStarToggle = byId('cue-star-toggle');
  const cueSuspectToggle = byId('cue-suspect-toggle');
  const sidebarMoreToggle = byId('sidebar-more-toggle');
  const sidebarMoreMenuEl = byId('sidebar-more-menu');
  const sidebarSavePositionButton = byId('sidebar-save-position');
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
  let reviewSnapshot = null;
  let reviewAiToken = 0;
  /** @type {AbortController | null} */
  let reviewAiAbort = null;
  let reviewAiState = {
    previewOpen: false,
    previewSignature: '',
    previewEpoch: -1,
    previewText: '',
    batch: /** @type {ReturnType<typeof collectReviewCandidateBatch> | null} */ (null),
    sending: false,
    statusText: '',
    statusError: false,
    suggestion: /** @type {{
      batch: ReturnType<typeof collectReviewCandidateBatch>,
      orderedItems: Array<{tempId: string, reasonVi: string}>,
      audit: ReturnType<typeof auditReviewSuggestion>,
      applied: boolean,
    } | null} */ (null),
  };
  let retellOpen = false;
  let retellOpener = null;
  let retellTimerInterval = null;
  let retellCopyToken = 0;
  let retellAiToken = 0;
  /** @type {AbortController | null} */
  let retellAiAbort = null;
  let notesOpen = false;
  let notesOpener = null;
  let notesItems = [];
  let activePracticeNoteId = null;
  let practiceMeaningRevealed = false;
  /** @type {{id: string, revision: string | null} | null} */
  let pendingDeleteNote = null;
  /** @type {Map<string, {value: string, baseRevision: string | null, conflict?: {latestPhrase: string, latestRevision: string | null, deleted?: boolean}}>} */
  const notePhraseDrafts = new Map();
  let noteSaveToken = 0;
  let noteCopyToken = 0;
  let noteOpenToken = 0;
  let notePracticeDraftVersion = 0;
  let notePracticeAiToken = 0;
  /** @type {AbortController | null} */
  let notePracticeAiAbort = null;
  let notePracticeAiState = {
    previewOpen: false,
    previewSnapshotKey: '',
    previewEpoch: -1,
    previewText: '',
    sending: false,
    statusText: '',
    statusError: false,
    result: null,
  };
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
    const action = hidden ? 'Hiện chữ' : 'Ẩn chữ';
    captionVisibilityButton.setAttribute('aria-label', `${action} phụ đề Elis`);
    captionVisibilityButton.title = hidden
      ? 'Hiện lại phụ đề Elis theo cài đặt đã lưu'
      : 'Tạm ẩn phụ đề Elis (giữ nguyên cài đặt đã lưu)';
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
        aiPreviewOpen: false,
        aiPreviewSnapshotKey: '',
        aiPreviewEpoch: -1,
        aiPreviewText: '',
        aiSending: false,
        aiStatusText: '',
        aiStatusError: false,
        aiResult: null,
      });
    }
    return retellStates.get(scope);
  }

  function retellWriteSnapshotKey(state, range) {
    if (!range?.ok) return '';
    return `${scope}::${range.startCueId}::${range.endCueId}::${state.writing}`;
  }

  function invalidateRetellAi({ clearResult = true, closePreview = true, statusText = '', isError = false } = {}) {
    retellAiToken += 1;
    if (retellAiAbort) {
      try {
        retellAiAbort.abort();
      } catch {
        // Ignore already-aborted controller.
      }
      retellAiAbort = null;
    }
    if (!scope || !retellStates.has(scope)) return;
    const state = retellStates.get(scope);
    state.aiSending = false;
    if (closePreview) {
      state.aiPreviewOpen = false;
      state.aiPreviewSnapshotKey = '';
      state.aiPreviewText = '';
    }
    if (clearResult) {
      state.aiResult = null;
    }
    state.aiStatusText = statusText;
    state.aiStatusError = isError;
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
    stopRetellTimerInterval();
    clearRetellCopyFeedback();
    invalidateRetellAi({ clearResult: false, closePreview: true });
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
      new Option(`Câu ${index + 1} (${formatRetellClock(cue.startMs)})`, cue.id));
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
    const pendingText = `Đang mở đoạn: ${label}…`;
    activeNoteSeekLabel = null;
    if (kind === 'timeout') {
      retryNoteSeekLabel = label;
    } else {
      retryNoteSeekLabel = null;
    }
    if (!noteQuickStatus || noteQuickStatus.textContent !== pendingText) return;
    if (kind === 'arrived') {
      noteQuickStatus.textContent = `Đã mở đoạn: ${label}.`;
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
    const pendingText = `Đang mở vị trí đã lưu: ${pending.label}…`;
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
        savedPositionStatus.textContent = `Đã mở vị trí đã lưu: ${pending.label}.`;
        savedPositionStatus.hidden = false;
      }
      return;
    }
    if (savedPositionStatus && savedPositionStatus.textContent === pendingText) {
      savedPositionStatus.textContent = '';
      savedPositionStatus.hidden = true;
    }
  }

  function notePracticeSnapshotKey(note, sentence) {
    if (!note) return '';
    return `${scope}::${note.id}::${note.revision ?? ''}::${notePracticeDraftVersion}::${sentence}`;
  }

  function invalidateNotePracticeAi({ clearResult = true, closePreview = true, statusText = '', isError = false } = {}) {
    notePracticeAiToken += 1;
    if (notePracticeAiAbort) {
      try {
        notePracticeAiAbort.abort();
      } catch {
        // Ignore already-aborted controller.
      }
      notePracticeAiAbort = null;
    }
    notePracticeAiState.sending = false;
    if (closePreview) {
      notePracticeAiState.previewOpen = false;
      notePracticeAiState.previewSnapshotKey = '';
      notePracticeAiState.previewText = '';
    }
    if (clearResult) {
      notePracticeAiState.result = null;
    }
    notePracticeAiState.statusText = statusText;
    notePracticeAiState.statusError = isError;
  }

  function hideNotesPanel(restoreFocus = false, { cancelOpen = false } = {}) {
    const wasOpen = notesOpen;
    notesOpen = false;
    activePracticeNoteId = null;
    practiceMeaningRevealed = false;
    pendingDeleteNote = null;
    if (cancelOpen) cancelPendingNoteOpen();
    invalidateNotePracticeAi({ clearResult: true, closePreview: true });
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
    notesItems = flattenLibraryNotes(videos);
    if (pendingDeleteNote) {
      const current = notesItems.find(item => item.id === pendingDeleteNote.id);
      if (!current || (current.revision ?? null) !== pendingDeleteNote.revision) {
        pendingDeleteNote = null;
        if (notesOpen) {
          setNotesBanner(current
            ? 'Ghi chú đã thay đổi hoặc được tạo lại ở tab khác — đã hủy xác nhận xóa cũ.'
            : 'Ghi chú này đã bị xóa ở tab khác.');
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
    notesPracticeRevealButton.textContent = practiceMeaningRevealed ? 'Ẩn nghĩa' : 'Xem nghĩa';
    notesPracticeMeaning.hidden = !practiceMeaningRevealed;
    notesPracticeMeaning.replaceChildren();
    if (practiceMeaningRevealed) {
      if (hasPhrase) {
        const ctx = document.createElement('p');
        ctx.textContent = `Câu gốc: ${active.en}`;
        notesPracticeMeaning.append(ctx);
      }
      const meaning = document.createElement('p');
      meaning.textContent = active.vi?.trim() ? active.vi.trim() : 'Ghi chú này chưa có bản dịch Việt.';
      notesPracticeMeaning.append(meaning);
    }
    const hasSentence = Boolean(notesPracticeInput.value.trim());
    notesPracticeCopyButton.disabled = !hasSentence;
    if (notesPracticeAiPreviewButton) {
      notesPracticeAiPreviewButton.disabled = !hasSentence || notePracticeAiState.sending;
    }
    if (notesPracticeAiPreviewBox) {
      const showPreview = notePracticeAiState.previewOpen && hasSentence;
      notesPracticeAiPreviewBox.hidden = !showPreview;
      if (showPreview) {
        const aiStatus = gemini?.getStatus?.();
        if (notesPracticeAiPreviewMeta) {
          notesPracticeAiPreviewMeta.textContent = aiStatus?.storageMessage || (aiStatus?.ready && aiStatus.sessionEpoch !== notePracticeAiState.previewEpoch
            ? 'Cài đặt AI đã đổi. Hãy bấm Xem trước lại.'
            : aiStatus?.ready
            ? `Model: ${aiStatus.model} · Bấm Gửi Google AI để tạo đúng 1 yêu cầu.`
            : 'Chưa bật hoặc chưa nhập khóa Google AI — bạn có thể bật ở mục Google AI (tùy chọn) hoặc dùng Sao chép prompt nhận xét.');
        }
        if (notesPracticeAiPreviewText && notesPracticeAiPreviewText.value !== notePracticeAiState.previewText) {
          notesPracticeAiPreviewText.value = notePracticeAiState.previewText;
        }
        if (notesPracticeAiSendButton) {
          notesPracticeAiSendButton.disabled = notePracticeAiState.sending;
        }
      }
    }
    if (notesPracticeAiStatus) {
      const showStatus = Boolean(notePracticeAiState.statusText);
      notesPracticeAiStatus.hidden = !showStatus;
      notesPracticeAiStatus.textContent = showStatus ? notePracticeAiState.statusText : '';
      notesPracticeAiStatus.classList.toggle('error', Boolean(showStatus && notePracticeAiState.statusError));
      notesPracticeAiStatus.classList.toggle('secondary', !notePracticeAiState.statusError);
    }
    if (notesPracticeAiResultBox) {
      const showResult = Boolean(notePracticeAiState.result);
      notesPracticeAiResultBox.hidden = !showResult;
      if (showResult && notePracticeAiState.result) {
        if (notesPracticeAiRevised) notesPracticeAiRevised.textContent = notePracticeAiState.result.revisedSentence;
        if (notesPracticeAiNuance) notesPracticeAiNuance.textContent = notePracticeAiState.result.nuanceVi;
        if (notesPracticeAiExample) notesPracticeAiExample.textContent = notePracticeAiState.result.exampleSentence;
      }
    }
  }

  function openNotePracticeAiPreview() {
    if (!notesOpen || mode !== 'understand' || !activePracticeNoteId || notePracticeAiState.sending) return;
    const active = notesItems.find(item => item.id === activePracticeNoteId);
    const check = buildNotePracticePrompt({ note: active, sentence: notesPracticeInput.value });
    if (!active || !check.ok) {
      notePracticeAiState.previewOpen = false;
      notePracticeAiState.statusText = check.message;
      notePracticeAiState.statusError = true;
      renderNotesPractice();
      return;
    }
    const built = buildNotePracticeAiPayload({ note: active, sentence: notesPracticeInput.value });
    notePracticeAiState.previewOpen = true;
    notePracticeAiState.previewEpoch = gemini?.getStatus().sessionEpoch ?? -1;
    notePracticeAiState.previewSnapshotKey = notePracticeSnapshotKey(active, notesPracticeInput.value);
    notePracticeAiState.previewText = built.previewText;
    notePracticeAiState.statusText = '';
    notePracticeAiState.statusError = false;
    renderNotesPractice();
  }

  async function sendNotePracticeAi() {
    if (!notesOpen || mode !== 'understand' || !activePracticeNoteId) return;
    if (notePracticeAiState.sending || notePracticeAiAbort) return;
    const active = notesItems.find(item => item.id === activePracticeNoteId);
    const sentenceSnapshot = notesPracticeInput.value;
    const check = buildNotePracticePrompt({ note: active, sentence: sentenceSnapshot });
    if (!active || !check.ok) {
      notePracticeAiState.statusText = check.message;
      notePracticeAiState.statusError = true;
      renderNotesPractice();
      return;
    }
    const snapKey = notePracticeSnapshotKey(active, sentenceSnapshot);
    if (!notePracticeAiState.previewOpen || notePracticeAiState.previewSnapshotKey !== snapKey) {
      notePracticeAiState.statusText = 'Hãy bấm Xem trước gửi Google AI để kiểm tra dữ liệu trước khi gửi.';
      notePracticeAiState.statusError = true;
      renderNotesPractice();
      return;
    }
    if (!gemini) {
      notePracticeAiState.statusText = 'Chưa cấu hình Google AI. Bạn vẫn có thể dùng Sao chép prompt nhận xét.';
      notePracticeAiState.statusError = true;
      renderNotesPractice();
      return;
    }

    const capturedScope = scope;
    const capturedNoteId = active.id;
    const capturedVideoId = active.videoId;
    const capturedNoteKey = active.noteKey;
    const capturedRevision = active.revision ?? null;
    const capturedDraftVersion = notePracticeDraftVersion;
    const built = buildNotePracticeAiPayload({ note: active, sentence: sentenceSnapshot });
    const token = ++notePracticeAiToken;
    const controller = new AbortController();
    notePracticeAiAbort = controller;
    notePracticeAiState.sending = true;
    notePracticeAiState.statusText = 'Đang gửi tới Google AI…';
    notePracticeAiState.statusError = false;
    renderNotesPractice();

    const res = await gemini.sendStructured({
      systemInstruction: built.systemInstruction,
      userText: built.userText,
      responseSchema: built.responseSchema,
      validate: validateNotePracticeResponse,
      expectedEpoch: notePracticeAiState.previewEpoch,
      signal: controller.signal,
    });

    if (notePracticeAiAbort === controller) {
      notePracticeAiAbort = null;
    }
    if (token !== notePracticeAiToken || !notesOpen || mode !== 'understand'
      || scope !== capturedScope || activePracticeNoteId !== capturedNoteId
      || notePracticeDraftVersion !== capturedDraftVersion
      || notesPracticeInput.value !== sentenceSnapshot) {
      return;
    }

    // Verify note still exists with the exact revision in IndexedDB (protects against cross-tab edit/delete).
    if (noteStore?.getVideo) {
      let latestVideo = null;
      try {
        latestVideo = await noteStore.getVideo(capturedVideoId);
      } catch {
        latestVideo = null;
      }
      if (token !== notePracticeAiToken || !notesOpen || mode !== 'understand'
        || scope !== capturedScope || activePracticeNoteId !== capturedNoteId
        || notePracticeDraftVersion !== capturedDraftVersion
        || notesPracticeInput.value !== sentenceSnapshot) {
        return;
      }
      const latestEntry = latestVideo?.notes?.[capturedNoteKey];
      if (!latestEntry) {
        notePracticeAiState.sending = false;
        notePracticeAiState.previewOpen = false;
        notePracticeAiState.result = null;
        notePracticeAiState.statusText = 'Ghi chú này đã bị xóa ở tab khác trong lúc chờ phản hồi — kết quả cũ đã bỏ qua. Câu bạn viết vẫn giữ nguyên.';
        notePracticeAiState.statusError = true;
        renderNotesPractice();
        return;
      }
      if ((latestEntry.revision ?? null) !== capturedRevision) {
        await refreshNotesList();
        if (token !== notePracticeAiToken || !notesOpen || mode !== 'understand' || activePracticeNoteId !== capturedNoteId) {
          return;
        }
        notePracticeAiState.sending = false;
        notePracticeAiState.previewOpen = false;
        notePracticeAiState.result = null;
        notePracticeAiState.statusText = 'Ghi chú đã được cập nhật ở tab khác trong lúc gửi — đã bỏ qua phản hồi cũ. Hãy xem trước lại với bản mới.';
        notePracticeAiState.statusError = true;
        renderNotesPractice();
        return;
      }
    }

    notePracticeAiState.sending = false;
    if (res.ok) {
      notePracticeAiState.result = res.data;
      notePracticeAiState.previewOpen = false;
      notePracticeAiState.statusText = `Đã nhận phản hồi từ Google AI (${res.model}).`;
      notePracticeAiState.statusError = false;
    } else if (res.stale) {
      notePracticeAiState.statusText = `Đã hủy phiên gửi. ${res.message}`;
      notePracticeAiState.statusError = true;
    } else {
      notePracticeAiState.statusText = res.message;
      notePracticeAiState.statusError = true;
    }
    renderNotesPractice();
  }

  function renderNotesPanel() {
    if (!notesPanel) return;
    if (mode !== 'understand') {
      hideNotesPanel(false);
      return;
    }
    notesPanel.hidden = !notesOpen;
    if (!notesOpen) return;
    if (notesCount) notesCount.textContent = notesItems.length ? `(${notesItems.length})` : '';
    if (activePracticeNoteId) {
      renderNotesPractice();
      return;
    }
    notesPracticeView.hidden = true;
    notesListView.hidden = false;
    notesEmpty.hidden = notesItems.length > 0;
    notesList.replaceChildren(...notesItems.map((note) => {
      const li = document.createElement('li');
      li.className = 'notes-item';
      const meta = document.createElement('p');
      meta.className = 'notes-item-meta';
      meta.textContent = formatNoteMeta(note);
      const en = document.createElement('p');
      en.className = 'notes-item-en';
      en.textContent = note.en;
      li.append(meta, en);
      if (note.vi?.trim()) {
        const vi = document.createElement('p');
        vi.className = 'notes-item-vi';
        vi.textContent = note.vi.trim();
        li.append(vi);
      }
      const phraseRow = document.createElement('div');
      phraseRow.className = 'notes-phrase-row';
      const draftEntry = notePhraseDrafts.get(note.id);
      const phraseInput = document.createElement('input');
      phraseInput.type = 'text';
      phraseInput.value = draftEntry ? draftEntry.value : (note.phrase ?? '');
      phraseInput.placeholder = 'Cụm quan tâm (tùy chọn)…';
      phraseInput.setAttribute('aria-label', 'Cụm quan tâm');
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
      const savePhraseWithRevision = async (expectedRevision, triggerButton) => {
        if (!noteStore) return;
        const draftValue = phraseInput.value;
        if (triggerButton) triggerButton.disabled = true;
        try {
          const savedVideo = await noteStore.updateNotePhrase(note.videoId, {
            noteKey: note.noteKey,
            phrase: draftValue,
            expectedRevision,
          });
          const latestDraft = notePhraseDrafts.get(note.id);
          const nextRevision = savedVideo?.notes?.[note.noteKey]?.revision ?? null;
          if (!latestDraft || latestDraft.value === draftValue) {
            notePhraseDrafts.delete(note.id);
          } else {
            notePhraseDrafts.set(note.id, { value: latestDraft.value, baseRevision: nextRevision });
          }
          await refreshNotesList();
          setNotesBanner('Đã lưu cụm quan tâm.');
          renderNotesPanel();
        } catch (error) {
          if (error?.code === 'NOTE_CONFLICT') {
            await refreshNotesList();
            const latestNote = notesItems.find(item => item.id === note.id);
            const currentDraft = notePhraseDrafts.get(note.id);
            const preservedValue = currentDraft ? currentDraft.value : draftValue;
            const preservedBase = currentDraft ? currentDraft.baseRevision : expectedRevision;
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
              ? `${error.message} Bản đang lưu: "${latestNote.phrase || '(trống)'}". Cụm bạn đang gõ vẫn được giữ.`
              : error.message);
            renderNotesPanel();
          } else {
            setNotesBanner('Chưa lưu được cụm quan tâm. Hãy thử lại.');
            if (triggerButton) triggerButton.disabled = false;
          }
        }
      };
      const savePhraseButton = document.createElement('button');
      savePhraseButton.type = 'button';
      savePhraseButton.textContent = 'Lưu cụm';
      savePhraseButton.addEventListener('click', () => {
        const currentDraft = notePhraseDrafts.get(note.id);
        const expectedRevision = currentDraft ? currentDraft.baseRevision : (note.revision ?? null);
        void savePhraseWithRevision(expectedRevision, savePhraseButton);
      });
      phraseRow.append(phraseInput, savePhraseButton);
      li.append(phraseRow);

      if (draftEntry?.conflict) {
        const conflictBox = document.createElement('div');
        conflictBox.className = 'notes-delete-confirm';
        conflictBox.setAttribute('role', 'status');
        const info = document.createElement('span');
        info.textContent = `Bản mới nhất: ${note.phrase ? `"${note.phrase}"` : '(trống)'}`;
        const useLatest = document.createElement('button');
        useLatest.type = 'button';
        useLatest.textContent = 'Dùng bản mới';
        useLatest.addEventListener('click', () => {
          notePhraseDrafts.delete(note.id);
          setNotesBanner('Đã nạp bản cụm mới nhất.');
          renderNotesPanel();
        });
        const overwrite = document.createElement('button');
        overwrite.type = 'button';
        overwrite.textContent = 'Ghi đè bằng bản nháp';
        overwrite.addEventListener('click', () => {
          void savePhraseWithRevision(note.revision ?? null, overwrite);
        });
        conflictBox.append(info, useLatest, overwrite);
        li.append(conflictBox);
      }

      const actions = document.createElement('div');
      actions.className = 'notes-item-actions';
      const openBtn = document.createElement('button');
      openBtn.type = 'button';
      openBtn.textContent = 'Mở đoạn';
      openBtn.addEventListener('click', () => { void openNoteSegment(note); });
      const practiceBtn = document.createElement('button');
      practiceBtn.type = 'button';
      practiceBtn.textContent = 'Luyện đặt câu';
      practiceBtn.addEventListener('click', () => {
        cancelPendingNoteOpen();
        invalidateNotePracticeAi({ clearResult: true, closePreview: true });
        notePracticeDraftVersion += 1;
        activePracticeNoteId = note.id;
        practiceMeaningRevealed = false;
        notesPracticeInput.value = '';
        clearNotePracticeCopyFeedback();
        setNotesBanner('');
        renderNotesPanel();
      });
      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.textContent = 'Xóa';
      delBtn.addEventListener('click', () => {
        pendingDeleteNote = { id: note.id, revision: note.revision ?? null };
        renderNotesPanel();
      });
      actions.append(openBtn, practiceBtn, delBtn);
      li.append(actions);

      if (pendingDeleteNote && pendingDeleteNote.id === note.id) {
        const capturedDelete = { ...pendingDeleteNote };
        const confirmRow = document.createElement('div');
        confirmRow.className = 'notes-delete-confirm';
        confirmRow.setAttribute('role', 'alertdialog');
        const label = document.createElement('span');
        label.textContent = 'Xóa ghi chú này?';
        const yes = document.createElement('button');
        yes.type = 'button';
        yes.textContent = 'Xác nhận xóa';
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
            await refreshNotesList();
            setNotesBanner('Đã xóa ghi chú.');
            renderNotesPanel();
          } catch (error) {
            pendingDeleteNote = null;
            if (error?.code === 'NOTE_CONFLICT') {
              await refreshNotesList();
              setNotesBanner(error.message);
              renderNotesPanel();
            } else {
              setNotesBanner('Chưa xóa được ghi chú. Hãy thử lại.');
              yes.disabled = false;
            }
          }
        });
        const cancel = document.createElement('button');
        cancel.type = 'button';
        cancel.textContent = 'Hủy';
        cancel.addEventListener('click', () => {
          pendingDeleteNote = null;
          renderNotesPanel();
        });
        confirmRow.append(label, yes, cancel);
        li.append(confirmRow);
      }
      return li;
    }));
  }

  async function openNotesPanel(opener) {
    if (mode !== 'understand' || !noteStore || !notesPanel) return;
    if (retellOpen) hideRetellSurface(false);
    cancelPendingNoteOpen();
    notesOpen = true;
    notesOpener = opener ?? notesOpenButton;
    activePracticeNoteId = null;
    practiceMeaningRevealed = false;
    pendingDeleteNote = null;
    invalidateNotePracticeAi({ clearResult: true, closePreview: true });
    clearNotePracticeCopyFeedback();
    setNotesBanner('');
    try {
      await refreshNotesList();
    } catch {
      setNotesBanner('Không đọc được Sổ ghi chú. Hãy thử lại.');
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
    const targetCueId = targetCue.anchorCueId ?? targetCue.id;
    const targetScope = scope;
    const targetMode = mode;
    const token = ++noteSaveToken;
    const stillHere = () => token === noteSaveToken && targetScope === scope && mode === targetMode
      && (isWatch || selected === targetCue);
    const statusEl = isWatch ? noteQuickStatus : sidebarNoteStatus;
    statusEl.hidden = true;
    try {
      const res = await noteStore.saveNote(targetVideoId, {
        episodeId: targetEpisodeId,
        srtVersion: targetSrtVersion,
        cueId: targetCueId,
      });
      if (token !== noteSaveToken) return;
      if (notesOpen && mode === 'understand') {
        await refreshNotesList();
        renderNotesPanel();
      }
      if (statusEl && stillHere()) {
        statusEl.textContent = res.status === 'exists' ? 'Đã có trong Sổ ghi chú' : 'Đã thêm vào Sổ ghi chú';
        statusEl.hidden = false;
      }
    } catch {
      if (token !== noteSaveToken) return;
      if (statusEl && stillHere()) {
        statusEl.textContent = 'Chưa lưu được ghi chú. Hãy thử lại.';
        statusEl.hidden = false;
      }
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
        noteQuickStatus.textContent = `Đã mở đoạn: ${label}.`;
        noteQuickStatus.hidden = false;
      }
      return true;
    }
    armSeek(currentMs, targetMs, false);
    activeNoteSeekLabel = label;
    retryNoteSeekLabel = null;
    if (noteQuickStatus) {
      noteQuickStatus.textContent = `Đang mở đoạn: ${label}…`;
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
      if (pending.token === noteOpenToken) setNotesBanner('Không đọc được dữ liệu để mở đoạn. Hãy thử lại.');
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
      setNotesBanner('Đang chờ trình phát sẵn sàng để mở đoạn…');
    } catch {
      if (token === noteOpenToken && mode === 'understand') {
        setNotesBanner('Không đọc được dữ liệu để mở đoạn. Hãy thử lại.');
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
      notesPracticeStatus.textContent = 'Đã sao chép prompt nhận xét ghi chú.';
      notesPracticeStatus.hidden = false;
    } catch {
      if (token !== noteCopyToken || !notesOpen || mode !== 'understand' || activePracticeNoteId !== targetNoteId) return;
      notesPracticeStatus.textContent = 'Không thể tự sao chép vào clipboard. Hãy chọn và sao chép thủ công bên dưới.';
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
    retellTimerStatus.textContent = isExpired ? 'Hết giờ, bài vẫn còn.' : '';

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
    retellRangeToggle.textContent = showRangeBox ? 'Thu gọn đoạn' : 'Chọn đoạn';
    retellRangeBox.hidden = !showRangeBox;
    retellRangeFullButton.disabled = range.ok && range.isFullEpisode;

    const metaRangeText = range.ok ? `${range.timeLabel} · ${range.cueCount} câu` : 'Phạm vi không hợp lệ';
    retellMeta.textContent = [request.videoTitle, episode.title, metaRangeText].filter(Boolean).join(' · ');

    if (showRangeBox) {
      const hasRangeWarning = evalResult.reason === 'too-long' || evalResult.reason === 'reversed' || evalResult.reason === 'out-of-range';
      retellRangeWarning.hidden = !hasRangeWarning;
      retellRangeWarning.textContent = hasRangeWarning ? evalResult.message : '';
      if (range.ok) {
        const lengthInfo = evalResult.length > 0
          ? ` · ${evalResult.length.toLocaleString('vi-VN')} / ${evalResult.maxChars.toLocaleString('vi-VN')} ký tự`
          : '';
        retellRangePreview.textContent = `${range.timeLabel} · ${range.cueCount} câu${lengthInfo}`;
      } else {
        retellRangePreview.textContent = '';
      }
    }

    if (isLesson) {
      byId('lesson-writing-option').hidden = !request.hasWriting;
      byId('lesson-errors-option').hidden = !request.mistakeCount;
      byId('lesson-errors-label').textContent = `Kèm ${request.mistakeCount} đoạn Nghe chép còn sai`;
    }
    retellCopyLessonButton.disabled = !isLesson || !evalResult.ok;
    retellCopySpeakButton.disabled = state.tab !== 'speak' || !evalResult.ok;
    retellCopyWriteButton.disabled = !isWrite || !evalResult.ok;
    if (retellAiPreviewButton) {
      retellAiPreviewButton.disabled = !isWrite || !evalResult.ok || state.aiSending;
    }
    if (retellAiPreviewBox) {
      const showPreview = isWrite && state.aiPreviewOpen && evalResult.ok;
      retellAiPreviewBox.hidden = !showPreview;
      if (showPreview) {
        const aiStatus = gemini?.getStatus?.();
        if (retellAiPreviewMeta) {
          retellAiPreviewMeta.textContent = aiStatus?.storageMessage || (aiStatus?.ready && aiStatus.sessionEpoch !== state.aiPreviewEpoch
            ? 'Cài đặt AI đã đổi. Hãy bấm Xem trước lại.'
            : aiStatus?.ready
            ? `Model: ${aiStatus.model} · Bấm Gửi Google AI để tạo đúng 1 yêu cầu.`
            : 'Chưa bật hoặc chưa nhập khóa Google AI — bạn có thể bật ở mục Google AI (tùy chọn) hoặc dùng Sao chép prompt nhận xét.');
        }
        if (retellAiPreviewText && retellAiPreviewText.value !== state.aiPreviewText) {
          retellAiPreviewText.value = state.aiPreviewText;
        }
        if (retellAiSendButton) retellAiSendButton.disabled = state.aiSending;
      }
    }
    if (retellAiStatus) {
      const showStatus = isWrite && Boolean(state.aiStatusText);
      retellAiStatus.hidden = !showStatus;
      retellAiStatus.textContent = showStatus ? state.aiStatusText : '';
      retellAiStatus.classList.toggle('error', Boolean(showStatus && state.aiStatusError));
      retellAiStatus.classList.toggle('secondary', !state.aiStatusError);
    }
    if (retellAiResultBox) {
      const showResult = isWrite && Boolean(state.aiResult);
      retellAiResultBox.hidden = !showResult;
      if (showResult && state.aiResult) {
        if (retellAiNatural) retellAiNatural.textContent = state.aiResult.naturalRewrite;
        if (retellAiNeutral) retellAiNeutral.textContent = state.aiResult.neutralRewrite;
        if (retellAiNotes) {
          if (!state.aiResult.notes.length) {
            const li = document.createElement('li');
            li.textContent = 'Không ghi nhận lỗi trọng tâm cần sửa.';
            retellAiNotes.replaceChildren(li);
          } else {
            retellAiNotes.replaceChildren(...state.aiResult.notes.map((note) => {
              const li = document.createElement('li');
              const quoteLine = document.createElement('p');
              const quoteStrong = document.createElement('strong');
              quoteStrong.textContent = `Trích bài viết: "${note.quote}" → "${note.suggestion}"`;
              quoteLine.append(quoteStrong);
              const expLine = document.createElement('p');
              expLine.textContent = note.explanationVi;
              li.append(quoteLine, expLine);
              return li;
            }));
          }
        }
      }
    }
    syncRetellTimerInterval(state);
  }

  function openRetellAiPreview() {
    if (!retellOpen || mode !== 'understand' || !episode || !cues.length) return;
    const state = currentRetellState();
    if (state.tab !== 'write' || state.aiSending) return;
    const inputData = retellPromptInput('write', state);
    const evalResult = evaluateRetellPrompt(inputData);
    if (!evalResult.ok || !evalResult.range) {
      if (evalResult.reason === 'too-long') state.rangeOpen = true;
      state.aiPreviewOpen = false;
      state.aiStatusText = evalResult.message;
      state.aiStatusError = true;
      renderRetell();
      return;
    }
    const built = buildWriteRetellAiPayload({
      videoTitle: inputData.videoTitle,
      episodeTitle: inputData.episodeTitle,
      range: evalResult.range,
      writing: state.writing,
    });
    state.aiPreviewOpen = true;
    state.aiPreviewEpoch = gemini?.getStatus().sessionEpoch ?? -1;
    state.aiPreviewSnapshotKey = retellWriteSnapshotKey(state, evalResult.range);
    state.aiPreviewText = built.previewText;
    state.aiStatusText = '';
    state.aiStatusError = false;
    renderRetell();
  }

  async function sendRetellAi() {
    if (!retellOpen || mode !== 'understand' || !episode || !cues.length) return;
    const state = currentRetellState();
    if (state.tab !== 'write' || state.aiSending || retellAiAbort) return;
    const inputData = retellPromptInput('write', state);
    const evalResult = evaluateRetellPrompt(inputData);
    if (!evalResult.ok || !evalResult.range) {
      state.aiStatusText = evalResult.message;
      state.aiStatusError = true;
      renderRetell();
      return;
    }
    const snapKey = retellWriteSnapshotKey(state, evalResult.range);
    if (!state.aiPreviewOpen || state.aiPreviewSnapshotKey !== snapKey) {
      state.aiStatusText = 'Hãy bấm Xem trước gửi Google AI để kiểm tra dữ liệu trước khi gửi.';
      state.aiStatusError = true;
      renderRetell();
      return;
    }
    if (!gemini) {
      state.aiStatusText = 'Chưa cấu hình Google AI. Bạn vẫn có thể dùng Sao chép prompt nhận xét.';
      state.aiStatusError = true;
      renderRetell();
      return;
    }

    const built = buildWriteRetellAiPayload({
      videoTitle: inputData.videoTitle,
      episodeTitle: inputData.episodeTitle,
      range: evalResult.range,
      writing: state.writing,
    });
    const token = ++retellAiToken;
    const targetScope = scope;
    const controller = new AbortController();
    retellAiAbort = controller;
    state.aiSending = true;
    state.aiStatusText = 'Đang gửi tới Google AI…';
    state.aiStatusError = false;
    renderRetell();

    const res = await gemini.sendStructured({
      systemInstruction: built.systemInstruction,
      userText: built.userText,
      responseSchema: built.responseSchema,
      validate: validateWriteRetellResponse,
      expectedEpoch: state.aiPreviewEpoch,
      signal: controller.signal,
    });

    if (retellAiAbort === controller) {
      retellAiAbort = null;
    }
    if (token !== retellAiToken || targetScope !== scope || !retellOpen || mode !== 'understand') {
      return;
    }
    const latestState = currentRetellState();
    const latestRange = resolveRetellRange(cues, latestState.startCueId, latestState.endCueId);
    if (latestState.tab !== 'write' || retellWriteSnapshotKey(latestState, latestRange) !== snapKey) {
      latestState.aiSending = false;
      return;
    }
    latestState.aiSending = false;
    if (res.ok) {
      latestState.aiResult = res.data;
      latestState.aiPreviewOpen = false;
      latestState.aiStatusText = `Đã nhận phản hồi từ Google AI (${res.model}). Bản nháp gốc của bạn vẫn giữ nguyên.`;
      latestState.aiStatusError = false;
    } else if (res.stale) {
      latestState.aiStatusText = `Đã hủy phiên gửi. ${res.message}`;
      latestState.aiStatusError = true;
    } else {
      latestState.aiStatusText = res.message;
      latestState.aiStatusError = true;
    }
    renderRetell();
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
        lesson: 'Đã sao chép buổi học.',
        speak: 'Đã sao chép prompt luyện nói.',
        write: 'Đã sao chép prompt nhận xét.',
      }[kind];
      retellCopyStatus.hidden = false;
    } catch {
      if (token !== retellCopyToken || targetScope !== scope || !retellOpen || mode !== 'understand') return;
      retellCopyStatus.textContent = 'Không thể tự sao chép vào clipboard. Hãy chọn và sao chép thủ công bên dưới.';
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
    reviewSnapshot = dictationItems.length
      ? buildReviewQueue({
        cues: dictationItems,
        dictation: dictationRecordForReview(),
        review: currentReviewState(),
        today: getTodayKey(),
      })
      : { queue: [], dueTotal: 0, newTotal: 0, dueDoneToday: 0, newDoneToday: 0, maxReview: 10, maxNew: 5, suspectCues: [] };
    return reviewSnapshot;
  }

  function resetReviewAnswers() {
    reviewLesson.checked = false;
    reviewAnswers.clear();
    reviewDay = getTodayKey();
    reviewFinished = false;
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
        new Option(count === 1 ? 'Câu ' + start : 'Câu ' + start + '–' + (start + count - 1), String(i))));
    }
    const { count, prompt } = groups[summaryRange.selectedIndex];
    summaryCopy.render({
      key: JSON.stringify([scope, day, summaryRange.selectedIndex]),
      label: groups.length > 1 ? 'Vượt 24.000 ký tự · Chọn nhóm câu' : 'Lượt ôn vừa xong',
      action: 'Sao chép tổng kết ' + count + ' câu',
      prompt, valid: () => day === getTodayKey(),
    });
  }

  summaryRange.addEventListener('change', renderReviewSummary);
  reviewContinue.addEventListener('click', () => {
    if (mode !== 'review' || !reviewFinished) return;
    resetReviewAnswers();
    loadReviewQueue();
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

  function invalidateReviewAi({ clearResult = true, closePreview = true, statusText = '', isError = false } = {}) {
    reviewAiToken += 1;
    if (reviewAiAbort) {
      try {
        reviewAiAbort.abort();
      } catch {
        // Ignore already-aborted controller.
      }
      reviewAiAbort = null;
    }
    reviewAiState.sending = false;
    if (closePreview) {
      reviewAiState.previewOpen = false;
      reviewAiState.previewSignature = '';
      reviewAiState.previewText = '';
      reviewAiState.batch = null;
    }
    if (clearResult) {
      reviewAiState.suggestion = null;
    }
    reviewAiState.statusText = statusText;
    reviewAiState.statusError = isError;
  }

  function currentReviewCandidateBatch() {
    if (!dictationItems.length) return null;
    return collectReviewCandidateBatch({
      cues: dictationItems,
      dictation: dictationRecordForReview(),
      review: currentReviewState(),
      today: getTodayKey(),
    });
  }

  function renderReviewAi() {
    if (!reviewAiSection) return;
    const reviewing = mode === 'review';
    const batch = reviewing ? currentReviewCandidateBatch() : null;
    const hasCandidates = Boolean(batch && batch.candidates.length > 0);
    reviewAiPreviewButton.hidden = !reviewing || !hasCandidates || !gemini?.getStatus?.()?.ready;
    reviewAiSection.hidden = !reviewing || (!reviewAiState.previewOpen && !reviewAiState.statusText && !reviewAiState.suggestion);
    reviewAiPreviewButton.disabled = reviewAiPreviewButton.hidden || reviewAiState.sending;
    if (reviewAiPreviewBox) {
      const showPreview = reviewAiState.previewOpen && hasCandidates;
      reviewAiPreviewBox.hidden = !showPreview;
      if (showPreview) {
        const st = gemini?.getStatus?.();
        if (reviewAiPreviewMeta) {
          reviewAiPreviewMeta.textContent = st?.storageMessage || (st?.ready && st.sessionEpoch !== reviewAiState.previewEpoch
            ? 'Cài đặt AI đã đổi. Hãy bấm Xem trước lại.'
            : st?.ready
            ? `Model: ${st.model} · Gửi ${reviewAiState.batch?.candidates.length ?? 0} ứng viên hợp lệ với ID tạm (giữ trần ${MAX_REVIEW_PER_DAY} ôn / ${MAX_NEW_PER_DAY} mới).`
            : 'Chưa bật hoặc chưa nhập khóa Google AI — bạn vẫn có thể ôn theo thứ tự tại máy.');
        }
        if (reviewAiPreviewText && reviewAiPreviewText.value !== reviewAiState.previewText) {
          reviewAiPreviewText.value = reviewAiState.previewText;
        }
        if (reviewAiSendButton) reviewAiSendButton.disabled = reviewAiState.sending;
      }
    }
    if (reviewAiStatus) {
      const showStatus = Boolean(reviewAiState.statusText);
      reviewAiStatus.hidden = !showStatus;
      reviewAiStatus.textContent = showStatus ? reviewAiState.statusText : '';
      reviewAiStatus.classList.toggle('error', Boolean(showStatus && reviewAiState.statusError));
      reviewAiStatus.classList.toggle('secondary', !reviewAiState.statusError);
    }
    if (reviewAiResultBox) {
      const suggestion = reviewAiState.suggestion;
      reviewAiResultBox.hidden = !suggestion;
      if (suggestion) {
        const byTempId = new Map(suggestion.batch.candidates.map(c => [c.tempId, c]));
        if (reviewAiLocalList) {
          reviewAiLocalList.replaceChildren(...suggestion.batch.localQueue.map((item, idx) => {
            const li = document.createElement('li');
            const badge = `${item.starred ? '★ ' : ''}${item.kind === 'due' ? 'Đến hạn' : 'Mới'}`;
            li.textContent = `${idx + 1}. [${badge}] ${item.cue.text}`;
            return li;
          }));
        }
        if (reviewAiSuggestedList) {
          reviewAiSuggestedList.replaceChildren(...suggestion.orderedItems.map((entry, idx) => {
            const cand = byTempId.get(entry.tempId);
            const li = document.createElement('li');
            const title = document.createElement('strong');
            const badge = cand ? `${cand.stats.starred ? '★ ' : ''}${cand.stats.kind === 'due' ? 'Đến hạn' : 'Mới'}` : entry.tempId;
            title.textContent = `${idx + 1}. [${badge}] ${cand?.item.cue.text ?? entry.tempId}`;
            const reason = document.createElement('p');
            reason.textContent = entry.reasonVi;
            li.append(title, reason);
            return li;
          }));
        }
        if (reviewAiGroundedList) {
          reviewAiGroundedList.replaceChildren(...suggestion.audit.helpful.map((text) => {
            const li = document.createElement('li');
            li.textContent = text;
            return li;
          }));
        }
        if (reviewAiUngroundedList) {
          reviewAiUngroundedList.replaceChildren(...suggestion.audit.ungrounded.map((text) => {
            const li = document.createElement('li');
            li.textContent = text;
            return li;
          }));
        }
        if (reviewAiApplyButton) {
          reviewAiApplyButton.disabled = suggestion.applied || !suggestion.audit.appliedQueue.length;
          reviewAiApplyButton.textContent = suggestion.applied
            ? 'Đã áp dụng cho phiên này'
            : 'Áp dụng thứ tự cho phiên này';
        }
      }
    }
  }

  function openReviewAiPreview() {
    if (mode !== 'review' || reviewAiState.sending) return;
    const batch = currentReviewCandidateBatch();
    if (!batch || !batch.candidates.length) {
      reviewAiState.previewOpen = false;
      reviewAiState.statusText = 'Hiện không có câu ứng viên hợp lệ để gợi ý.';
      reviewAiState.statusError = true;
      renderReviewAi();
      return;
    }
    const built = buildReviewSuggestionAiPayload(batch);
    reviewAiState.previewOpen = true;
    reviewAiState.previewEpoch = gemini?.getStatus().sessionEpoch ?? -1;
    reviewAiState.previewSignature = `${scope}::${batch.signature}`;
    reviewAiState.previewText = built.previewText;
    reviewAiState.batch = batch;
    reviewAiState.statusText = '';
    reviewAiState.statusError = false;
    renderReviewAi();
  }

  async function sendReviewAi() {
    if (mode !== 'review' || reviewAiState.sending || reviewAiAbort) return;
    const batch = currentReviewCandidateBatch();
    const currentSig = batch ? `${scope}::${batch.signature}` : '';
    if (!batch || !batch.candidates.length) {
      reviewAiState.statusText = 'Hiện không có câu ứng viên hợp lệ để gửi.';
      reviewAiState.statusError = true;
      renderReviewAi();
      return;
    }
    if (!reviewAiState.previewOpen || reviewAiState.previewSignature !== currentSig) {
      reviewAiState.statusText = 'Danh sách ứng viên đã đổi — hãy bấm Xem trước gợi ý câu ôn trước khi gửi.';
      reviewAiState.statusError = true;
      renderReviewAi();
      return;
    }
    if (!gemini) {
      reviewAiState.statusText = 'Chưa cấu hình Google AI. Bạn vẫn có thể ôn theo thứ tự tại máy.';
      reviewAiState.statusError = true;
      renderReviewAi();
      return;
    }

    const built = buildReviewSuggestionAiPayload(batch);
    const capturedScope = scope;
    const capturedSig = currentSig;
    const token = ++reviewAiToken;
    const controller = new AbortController();
    reviewAiAbort = controller;
    reviewAiState.sending = true;
    reviewAiState.statusText = 'Đang lấy gợi ý thứ tự câu ôn từ Google AI…';
    reviewAiState.statusError = false;
    renderReviewAi();

    const res = await gemini.sendStructured({
      systemInstruction: built.systemInstruction,
      userText: built.userText,
      responseSchema: built.responseSchema,
      validate: (raw) => validateReviewSuggestionResponse(raw, batch.validTempIds),
      expectedEpoch: reviewAiState.previewEpoch,
      signal: controller.signal,
    });

    if (reviewAiAbort === controller) reviewAiAbort = null;
    if (token !== reviewAiToken || mode !== 'review' || scope !== capturedScope) {
      return;
    }
    const latestBatch = currentReviewCandidateBatch();
    const latestSig = latestBatch ? `${scope}::${latestBatch.signature}` : '';
    if (latestSig !== capturedSig) {
      reviewAiState.sending = false;
      reviewAiState.previewOpen = false;
      reviewAiState.suggestion = null;
      reviewAiState.statusText = 'Nguồn hoặc trạng thái câu ôn đã thay đổi trong lúc chờ — đã bỏ qua gợi ý cũ.';
      reviewAiState.statusError = true;
      renderReviewAi();
      return;
    }

    reviewAiState.sending = false;
    if (res.ok) {
      const audit = auditReviewSuggestion({ batch, orderedItems: res.data.orderedItems });
      reviewAiState.suggestion = {
        batch,
        orderedItems: res.data.orderedItems,
        audit,
        applied: false,
      };
      reviewAiState.previewOpen = false;
      reviewAiState.statusText = `Đã đối chiếu gợi ý từ Google AI (${res.model}). Bấm "Áp dụng thứ tự cho phiên này" nếu muốn dùng.`;
      reviewAiState.statusError = false;
    } else if (res.stale) {
      reviewAiState.statusText = 'Đã hủy phiên gửi Google AI do thay đổi khóa, quyền hoặc cấu hình.';
      reviewAiState.statusError = true;
    } else {
      reviewAiState.statusText = res.message;
      reviewAiState.statusError = true;
    }
    renderReviewAi();
  }

  function applyReviewAiOrder() {
    if (mode !== 'review' || !reviewAiState.suggestion) return;
    const freshBatch = currentReviewCandidateBatch();
    if (!freshBatch || `${scope}::${freshBatch.signature}` !== `${scope}::${reviewAiState.suggestion.batch.signature}`) {
      invalidateReviewAi({
        clearResult: true,
        closePreview: true,
        statusText: 'Danh sách câu ôn đã thay đổi — hãy xem trước và gợi ý lại.',
        isError: true,
      });
      renderReviewAi();
      return;
    }
    const reordered = applyAiReviewSuggestion({
      batch: freshBatch,
      orderedItems: reviewAiState.suggestion.orderedItems,
    });
    reviewQueue = reordered;
    reviewAiState.suggestion.applied = true;
    reviewAiState.statusText = 'Đã áp dụng thứ tự gợi ý cho phiên ôn hiện tại (lịch, điểm và trần 5 mới / 10 ôn vẫn do Elis quản lý).';
    reviewAiState.statusError = false;
    if (reviewQueue.length) enterReviewItem(0, false);
    else enterReviewItem(-1, false);
    renderReviewAi();
  }

  function loadReviewQueue(autoPlay = true, finish = false) {
    invalidateReviewAi({ clearResult: true, closePreview: true });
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
      const label = hasPos ? `Mở lại vị trí · ${formatRetellClock(savedPosition.timeMs)}` : 'Mở lại vị trí';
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
      resetConfirmText.textContent = `Xóa bài làm đoạn ${posLabel}? Sẽ xóa chữ đã gõ, kết quả chấm, gợi ý và lịch sử thử của riêng đoạn này. Không xóa thẻ ôn hay Sổ ghi chú.`;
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
      ? 'Không đổi tốc độ trong lúc phát quảng cáo'
      : (!player.ready || confirmedRate === null)
        ? 'Chờ trình phát xác nhận tốc độ'
        : rates.length <= 1
          ? `Video này chỉ hỗ trợ tốc độ ${formatPlaybackRate(rates[0])}`
          : isPending
            ? `Đang chờ trình phát đổi sang ${formatPlaybackRate(pendingRate)}…`
            : `Tốc độ phát: ${formatPlaybackRate(confirmedRate)}`;
    const ariaLabel = confirmedRate !== null
      ? `Tốc độ phát video (${formatPlaybackRate(confirmedRate)})`
      : 'Tốc độ phát video';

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
    const bilingual = subtitleDisplay.isBilingual();
    const showing = mode === 'understand' && canShowVideo && !player.isAd && Boolean(playing) && !captionTemporarilyHidden;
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
    if (watchBar.hidden === watching) {
      watchBar.hidden = !watching;
      watchBar.dispatchEvent(new document.defaultView.Event('watchvisibilitychange'));
    }
    const showTimeout = watching && seekPending && seekTimedOut;
    if (watchSeekStatus) {
      watchSeekStatus.hidden = !showTimeout;
      if (showTimeout && watchSeekMessage) {
        watchSeekMessage.textContent = 'Chưa nhận được vị trí mới sau khi tua. Hãy thử lại.';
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
      button.querySelector('.task-state').textContent = { done: 'Đã xong', active: 'Đang làm', missing: 'Còn thiếu' }[state];
    }
    const reviewButton = modeButtons.get('review');
    if (reviewButton) {
      const snap = refreshReviewSnapshot();
      const count = snap.queue.length;
      watchReview.hidden = !count && !snap.suspectCues.length;
      watchReview.textContent = count ? `Ôn hôm nay · ${count} câu` : 'Xem câu nghi sai';
      watchContinue.textContent = dictationPositions.has(scope) ? 'Tiếp tục bài dở' : 'Nghe chép theo thứ tự';
      const state = count === 0 ? 'done' : mode === 'review' ? 'active' : 'missing';
      reviewButton.dataset.taskState = state;
      reviewButton.querySelector('.task-state').textContent = count > 0 ? `${count} câu` : 'Đã xong';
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
    practiceReturn.textContent = reviewing && reviewOrigin?.cueId ? 'Về bài' : 'Về phim';
    modes.hidden = !cues.length;
    drawer.setAvailable(practicing && cues.length > 0);
    source.hidden = true;
    source.textContent = '';
    inputLabel.textContent = 'Lời thoại tiếng Anh';
    input.placeholder = 'Gõ những gì bạn nghe được…';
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
    reviewSuspectSummary.textContent = `Câu nghi sai phụ đề (${suspectCues.length})`;
    reviewSuspectList.replaceChildren(...suspectCues.map((cue) => {
      const item = document.createElement('li');
      const text = document.createElement('span');
      text.textContent = `${cue.id}: ${cue.text}`;
      const restore = document.createElement('button');
      restore.type = 'button';
      restore.textContent = 'Đưa lại hàng ôn';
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
    cueStarToggle.textContent = starred ? '★ Đã ưu tiên' : '☆ Ưu tiên ôn';
    cueStarToggle.title = starred ? 'Bỏ ưu tiên ôn' : 'Ưu tiên khi đến lượt ôn';
    cueSuspectToggle.setAttribute('aria-pressed', String(suspect));
    cueSuspectToggle.textContent = suspect ? 'Bỏ đánh dấu nghi sai phụ đề' : 'Tạm bỏ khỏi ôn vì nghi sai phụ đề';
    if (sidebarMoreToggle) sidebarMoreToggle.disabled = !selected;
    renderSavedPositionControls();
    renderNoteButtons();
  }

  function renderEditor() {
    const dictating = mode === 'dictation';
    const reviewing = mode === 'review';
    const single = dictating && quickPractice;
    sidebarHeading.textContent = reviewing ? 'Ôn tập'
      : single && selected ? 'Đoạn ' + (dictationItems.indexOf(selected) + 1) : 'Nghe chép';
    navigation.hidden = single || !selected;
    sequentialButton.hidden = !single || !selected;
    transport.hidden = !selected;
    const snap = reviewing ? refreshReviewSnapshot() : null;
    if (reviewBanner) {
      reviewBanner.hidden = !reviewing;
      if (reviewing && snap) {
        reviewQueueStatus.textContent = `Ôn hôm nay: ${snap.dueDoneToday}/${snap.maxReview} ôn · ${snap.newDoneToday}/${snap.maxNew} mới · Còn ${reviewQueue.length} câu`;
        const hasItem = Boolean(selected && reviewTurn);
        reviewEmpty.hidden = hasItem || reviewFinished;
        renderReviewSummary();
        reviewItemMeta.hidden = !hasItem;
        if (hasItem) {
          reviewItemMeta.textContent = [
            reviewTurn.starred ? '★ Đánh sao' : null,
            reviewTurn.kind === 'due' ? 'Đến hạn' : 'Câu mới',
            'Nghe chép cả câu',
          ].filter(Boolean).join(' · ');
        }
      }
      renderReviewAi();
    }
    if (reviewListenBox && dictationInputWrap) {
      if (reviewing) {
        const hasItem = Boolean(selected && reviewTurn);
        reviewListenBox.hidden = !hasItem || reviewPhase !== 'listen';
        dictationInputWrap.hidden = !hasItem || reviewPhase !== 'input';
      } else {
        reviewListenBox.hidden = true;
        dictationInputWrap.hidden = false;
      }
    }
    if (snap) renderSuspectList(snap.suspectCues);
    else if (reviewSuspectBox) reviewSuspectBox.hidden = true;
    renderCueFlags();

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
      nextLabel.textContent = isLast ? 'Kết thúc' : 'Sau';
      nextButton.setAttribute('aria-label', isLast ? 'Kết thúc' : 'Câu sau');
      nextButton.title = isLast ? 'Kết thúc' : 'Câu sau';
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
    } else if (mode === 'review') {
      status = draftWrites.get(`review:${selected?.id}`)?.status ?? '';
    }
    if (mode === 'dictation' && status) {
      if (status === 'Đang lưu…') status = 'Đang lưu nháp…';
      else if (status === 'Đã lưu') status = 'Đã lưu nháp';
    }
    saveStatus.hidden = !status;
    saveStatus.dataset.error = String(status.startsWith('Chưa lưu'));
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
        lookupContextLabel.textContent = `Tra từ điển cho “${term}” (khác nối/nuốt âm trong phim — bấm Nghe lời nhân vật để đối chiếu):`;
      } else if (active?.revealed) {
        lookupContextLabel.textContent = 'Bấm một từ trong đáp án để tra phát âm từ điển, hoặc nghe lại lời nhân vật:';
      } else {
        lookupContextLabel.textContent = 'Tra từ điển / nghe mẫu ngoài, hoặc nghe lại lời nhân vật:';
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
      btn.title = `Chọn “${cleanWord}” để tra Oxford, Cambridge hoặc YouGlish`;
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
    dictationSummary.textContent = `${doneCount} làm / ${skipCount} bỏ qua / ${spokenCues.length}`;
    renderLookupLinks();
  }

  function gradedResult({ tokens, expectedCount, complete, summary }) {
    return { tokens, expectedCount, complete, summary };
  }

  function reviewLessonPrompt() {
    const mistakes = collectLessonMistakes(cues, dictationItems, episode.srtVersion, id => {
      const row = reviewAnswers.get(id);
      if (!row || row.suspect || row.edited || row.last.analysis.complete) return;
      return row.last.answer;
    });
    byId('review-lesson-option').hidden = !mistakes.length;
    byId('review-lesson-label').textContent = `Buổi học với ${mistakes.length} đoạn ôn còn sai`;
    if (!mistakes.length) reviewLesson.checked = false;
    if (!reviewLesson.checked) return null;

    // Rebuild from the reviewed IDs, never the interval between them.
    const ids = new Set(mistakes.flatMap(entry => entry.cueIds));
    return evaluateRetellPrompt({
      kind: 'lesson',
      videoTitle: normalizeYouTubeTitle(video?.title, video?.videoId ?? ''),
      episodeTitle: episode.title,
      cues: cues.filter(cue => ids.has(cue.id)),
      mistakes,
    });
  }

  reviewLesson.addEventListener('change', renderCheckedPrompt);

  function renderCheckedPrompt() {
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
          action: 'Sao chép buổi học',
          label: 'Chỉ kèm lời Anh và bài đã kiểm của các đoạn còn sai',
          prompt: lesson.prompt,
          overflow: 'Buổi học vượt 24.000 ký tự. Bỏ chọn để chép riêng câu này.',
          valid: () => day === getTodayKey(),
        });
      }
      return checkedCopy.render({
        key: JSON.stringify([scope, mode, item.id, day]),
        action: 'Hỏi AI về câu này',
        label: 'Sao chép prompt · ' + formatRetellClock(item.startMs) + '–' + formatRetellClock(item.endMs),
        prompt: buildReviewFeedbackPrompt(reviewPromptData([row])),
        valid: () => day === getTodayKey(),
      });
    }
    const analysis = analyzeDictation(item.text, attempt.checkedValue);
    const suspect = currentReviewState().cards[item.id]?.suspect;
    checkedCopy.render({
      key: JSON.stringify([scope, mode, item.id]),
      action: 'Sao chép prompt hỏi AI',
      label: `Nghe chép · ${item.cueIds?.length ?? 1} câu · ${formatRetellClock(item.startMs)}–${formatRetellClock(item.endMs)}`,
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
      token.setAttribute('aria-label', matched ? `Đúng: ${text}` : onlyPeriods ? 'Sai dấu chấm' : 'Từ sai, thiếu hoặc thừa');
      return token;
    }));
    feedbackStatus.textContent = !result ? '' : !result.expectedCount ? 'Đoạn này chưa có lời thoại để đối chiếu.'
      : result.complete ? 'Khớp câu tiếng Anh.'
      : onlyPeriods ? 'Đúng từ. Kiểm tra lại dấu chấm.' : 'Nghe lại và sửa các chỗ có dấu **.';
    if (reviewOutcomeStatus) {
      const outcomeText = mode === 'review' ? (reviewTurn?.outcomeText ?? '') : '';
      reviewOutcomeStatus.textContent = outcomeText;
      reviewOutcomeStatus.hidden = !outcomeText;
    }
    showAnswer.hidden = !result?.expectedCount;
    const revealed = !showAnswer.hidden && active?.revealed;
    showAnswer.setAttribute('aria-expanded', String(Boolean(revealed)));
    showAnswer.textContent = revealed ? 'Ẩn đáp án' : 'Xem đáp án';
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
      invalidateRetellAi({ clearResult: false, closePreview: true });
      invalidateNotePracticeAi({ clearResult: true, closePreview: true });
      invalidateReviewAi({ clearResult: true, closePreview: true });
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
    const attempt = trackKey ? { status: 'Đang lưu…' } : null;
    if (attempt) {
      draftWrites.set(trackKey, attempt);
      renderSaveStatus();
    }
    try {
      const write = writeQueue.then(() => saveProgress(targetVideoId, payload, { isCurrent }));
      writeQueue = write.catch(() => {});
      const saved = await write;
      if (attempt) attempt.status = 'Đã lưu';
      if (attempt && targetScope === scope && draftWrites.get(trackKey) === attempt && selected && trackKey === `${mode}:${selected.id}`) {
        renderSaveStatus();
      }
      return saved;
    } catch {
      if (attempt) attempt.status = 'Chưa lưu được. Hãy thử lại.';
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
          priorityStatus.textContent = 'Chưa lưu được ưu tiên ôn. Hãy thử lại.';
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
      invalidateReviewAi({ clearResult: true, closePreview: true });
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
      savedPositionStatus.textContent = 'Đang lưu vị trí…';
      savedPositionStatus.hidden = false;
    }
    const saved = await persist({ savedPosition: position }, null, isCurrent);
    if (!isCurrent()) return;
    const confirmed = saved?.studyProgress?.savedPosition;
    if (!confirmed || saved.videoId !== video.videoId ||
        !Object.entries(position).every(([key, value]) => confirmed[key] === value)) {
      if (savedPositionStatus) savedPositionStatus.textContent = 'Chưa lưu được vị trí. Hãy thử lại.';
      return;
    }
    savedPosition = confirmed;
    renderSavedPositionControls();
    if (savedPositionStatus) {
      savedPositionStatus.textContent = `Đã lưu vị trí · ${formatRetellClock(confirmed.timeMs)}`;
      savedPositionStatus.hidden = false;
    }
  }

  async function restoreSavedPosition() {
    if (!savedPosition || !video) return;
    if (!video.srt || savedPosition.srtVersion !== video.srt.version) {
      if (savedPositionStatus) {
        savedPositionStatus.textContent = 'Phụ đề đã đổi sang phiên bản mới. Vị trí đã lưu không còn khớp.';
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
        savedPositionStatus.textContent = 'Câu đã lưu không còn nằm trong phạm vi tập hiện tại.';
        savedPositionStatus.hidden = false;
      }
      return;
    }
    const seekMs = savedPosition.timeMs ?? targetCue.startMs;
    if (!player.ready || player.isAd === true || !player.seekTo(seekMs / 1000)) return;
    const label = `${episode?.title ?? ''} · Câu ${cues.indexOf(targetCue) + 1}`;
    if (currentMs !== null && seekMs === currentMs) {
      activeSavedPositionSeek = null;
      retrySavedPositionSeek = null;
      watchOffsetFloorMs = seekMs;
      renderedTime = undefined;
      renderSelected(findDictationItem(dictationItems, targetCue.id) ?? targetCue);
      if (savedPositionStatus) {
        savedPositionStatus.textContent = `Đã mở vị trí đã lưu: ${label}.`;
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
      savedPositionStatus.textContent = `Đang mở vị trí đã lưu: ${label}…`;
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
          noteQuickStatus.textContent = `Đang mở đoạn: ${retryNoteLabel}…`;
          noteQuickStatus.hidden = false;
        }
      } else if (retrySaved) {
        activeSavedPositionSeek = retrySaved;
        if (savedPositionStatus) {
          savedPositionStatus.textContent = `Đang mở vị trí đã lưu: ${retrySaved.label}…`;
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
      if (state.tab === 'write') invalidateRetellAi({ clearResult: false, closePreview: true });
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
    invalidateRetellAi({ clearResult: true, closePreview: true });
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
    invalidateRetellAi({ clearResult: true, closePreview: true });
    clearRetellCopyFeedback();
    renderRetell();
  });
  retellEndSelect?.addEventListener('change', () => {
    const state = currentRetellState();
    resetLessonOptions();
    state.endCueId = retellEndSelect.value || null;
    state.rangeOpen = true;
    invalidateRetellAi({ clearResult: true, closePreview: true });
    clearRetellCopyFeedback();
    renderRetell();
  });
  retellRangeFullButton?.addEventListener('click', () => {
    const state = currentRetellState();
    resetLessonOptions();
    state.startCueId = null;
    state.endCueId = null;
    invalidateRetellAi({ clearResult: true, closePreview: true });
    clearRetellCopyFeedback();
    renderRetell();
  });
  retellCopyLessonButton.addEventListener('click', () => { void copyRetellPrompt('lesson'); });
  retellCopySpeakButton?.addEventListener('click', () => { void copyRetellPrompt('speak'); });
  retellCopyWriteButton?.addEventListener('click', () => { void copyRetellPrompt('write'); });
  retellAiPreviewButton?.addEventListener('click', openRetellAiPreview);
  retellAiSendButton?.addEventListener('click', () => { void sendRetellAi(); });
  retellAiCancelButton?.addEventListener('click', () => {
    invalidateRetellAi({ clearResult: false, closePreview: true });
    renderRetell();
  });
  gemini?.subscribe?.(() => {
    if (retellOpen && mode === 'understand') renderRetell();
    if (notesOpen && mode === 'understand' && activePracticeNoteId) renderNotesPractice();
    if (mode === 'review') renderReviewAi();
  });
  reviewAiPreviewButton?.addEventListener('click', openReviewAiPreview);
  reviewAiSendButton?.addEventListener('click', () => { void sendReviewAi(); });
  reviewAiCancelButton?.addEventListener('click', () => {
    invalidateReviewAi({ clearResult: false, closePreview: true });
    renderReviewAi();
  });
  reviewAiApplyButton?.addEventListener('click', applyReviewAiOrder);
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
    invalidateNotePracticeAi({ clearResult: true, closePreview: true });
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
    notePracticeDraftVersion += 1;
    invalidateNotePracticeAi({ clearResult: true, closePreview: true });
    clearNotePracticeCopyFeedback();
    renderNotesPractice();
  });
  notesPracticeCopyButton?.addEventListener('click', () => { void copyNotePracticePrompt(); });
  notesPracticeAiPreviewButton?.addEventListener('click', openNotePracticeAiPreview);
  notesPracticeAiSendButton?.addEventListener('click', () => { void sendNotePracticeAi(); });
  notesPracticeAiCancelButton?.addEventListener('click', () => {
    invalidateNotePracticeAi({ clearResult: false, closePreview: true });
    renderNotesPractice();
  });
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
    const prevEntry = prevHints?.[String(hint.wordIndex)];
    const prevLetters = Number.isInteger(prevEntry?.letters) && prevEntry.letters > 0 ? prevEntry.letters : 0;
    const nextLetters = Number.isInteger(hint.entry?.letters) && hint.entry.letters > 0 ? hint.entry.letters : 0;
    const revealedNewInfo = !prevEntry?.revealed && nextLetters > prevLetters;
    if (hintOutput) {
      hintOutput.textContent = `Từ #${hint.wordNumber}: ${hint.hintText}`;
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
    const cueId = selected.id;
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
    if (mode === 'review') {
      if (!selected) return;
      if (reviewIndex < reviewQueue.length - 1) {
        enterReviewItem(reviewIndex + 1, true);
      } else {
        loadReviewQueue(false, true);
        renderTasks();
      }
      return;
    }
    if (mode !== 'dictation' || !selected) return;
    const index = dictationItems.indexOf(selected);
    const isLast = index >= dictationItems.length - 1;
    if (isCueCompleted(selected)) {
      closeConfirm();
      if (isLast) returnToWatch(selected);
      else {
        selectCue(dictationItems[index + 1]);
        input.focus();
      }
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
        targetTurn.outcomeText = `Đã chốt lịch ôn lần đầu hôm nay (${existingCard.intervalDays} ngày · ${existingCard.nextDueDay}). Lần kiểm tra lại không đổi lịch.`;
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
            targetTurn.outcomeText = `Đúng độc lập · Hẹn ôn lại sau ${storedCard.intervalDays} ngày (${storedCard.nextDueDay}).`;
          } else if (storedCard.lastOutcome === 'hint') {
            targetTurn.outcomeText = `Đúng có gợi ý chữ cái · Giữ mốc ôn sau ${storedCard.intervalDays} ngày (${storedCard.nextDueDay}).`;
          } else {
            targetTurn.outcomeText = `Chưa khớp hoặc đã xem cả từ · Ôn sớm lại sau ${storedCard.intervalDays} ngày (${storedCard.nextDueDay}).`;
          }
        } else {
          targetTurn.outcomeText = `Đã đạt trần ôn hôm nay (${storedToday.reviewCount}/${MAX_REVIEW_PER_DAY} ôn · ${storedToday.newCount}/${MAX_NEW_PER_DAY} mới). Lượt này chưa ghi vào lịch.`;
        }
        renderEditor();
        renderTasks();
      });
    } else if (mode === 'dictation' && selected) {
      event.preventDefault();
      closeConfirm();
      clearHintOutput();
      const prev = currentAttempt();
      const analysis = analyzeDictation(selected.text, input.value);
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
    if (!event.isAd && !navigationPausePending && !playback.range && event.playerState === 1 && previousState !== 1) startPractice();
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
