// @ts-check

import { createGeminiConnector } from './ai/gemini.js';
import { ensureEmbedRefererRules } from './extension/embed-referer.js';
import {
  acceptCharacterProposal, backfillVideoTitle, createTranslationExport, deleteNote, editCueTranslation, getVideo, listVideos, mergeCharacterProfiles,
  renameVideo, restoreEpisodeBackup, saveCharacterProfile, saveEpisode, saveEpisodeTranslations, saveNote, undoEpisodeEdit,
  saveStudyProgress, saveVideoSrt, saveVideoTranslationNotes, selectEpisode, updateNotePhrase, updateNoteSelections, upsertVideo, WholePromptTooLongError,
} from './storage/library.js';
import { getDaySummary, writeDayBatches } from './storage/viewlog.js';
import { getBoundaryPreview, getEpisodeCues } from './subtitles/episodes.js';
import {
  fetchYouTubeEnglishTranscript, hasYouTubeTranscriptPermission, requestYouTubeTranscriptPermission,
  YOUTUBE_TRANSCRIPT_LABEL, YOUTUBE_TRANSCRIPT_PERMISSION_MESSAGE,
} from './subtitles/youtube.js';
import { inspectTranslationImport, revisionPartMatches } from './translation/import.js';
import { appendSubtitle } from './study/captions.js';
import { renderCharacterManager } from './study/character-manager.js';
import { createAiSettingsController } from './study/ai-settings.js';
import { createFrameControls } from './study/frame-controls.js';
import { createLearningView } from './study/learning.js';
import { createQuickEditor } from './study/quick-edit.js';
import { createViewlogController } from './study/viewlog-ui.js';
import { inspectEpisodeQuality } from './translation/quality.js';
import { buildEpisodeBackup, MAX_BACKUP_BYTES, parseEpisodeBackup } from './storage/episode-backup.js';
import { buildVietnameseAss, buildVietnameseSrt } from './subtitles/export.js';
import { planV121Prompt, protectedPromptProfile } from './translation/prompt-v121.js';
import {
  buildTranslationPrompt, collectTranslationContext, DEFAULT_PROMPT_CHAR_LIMIT, findPendingTranslationPart,
} from './translation/prompt.js';
import { classifyPlayerError } from './video/errors.js';
import { fetchYouTubeVideoTitle } from './video/metadata.js';
import { YouTubePlayer } from './video/player.js';
import { formatTime } from './video/time.js';
import { parseVideoInput } from './video/url.js';

const EMPTY_STUDY_MESSAGE = 'Open the Elis 0.2 popup to load a video';
const FULL_VIDEO_EPISODE_TITLE = 'Full video';

/** @param {string} id */
function element(id) {
  const found = document.getElementById(id);
  if (!found) throw new Error(`Missing UI element #${id}.`);
  return found;
}

/** @param {string} id */
const button = (id) => /** @type {HTMLButtonElement} */ (element(id));
/** @param {string} id */
const textarea = (id) => /** @type {HTMLTextAreaElement} */ (element(id));
/** @param {string} id */
const details = (id) => /** @type {HTMLDetailsElement} */ (element(id));

const libraryPanel = element('library-panel');
const libraryToggle = button('library-toggle');
const stepSrt = details('step-srt');
const stepEpisode = details('step-episode');
const stepTranslate = details('step-translate');
const original = /** @type {HTMLAnchorElement} */ (element('open-original'));
const learningFullscreen = button('learning-fullscreen');
const fullscreenControlsToggle = button('fullscreen-controls-toggle');
const videoControls = element('video-controls');
const studyWorkspace = element('study-workspace');
const studyWindow = /** @type {any} */ (window);
const frameControls = createFrameControls({
  document,
  dock: element('learning-frame-dock'),
  handle: button('frame-actions-handle'),
  panel: element('learning-frame-actions'),
  videoControls,
  watchBar: element('watch-bar'),
  isFullscreen: () => document.fullscreenElement === studyWorkspace,
});
const logOutput = /** @type {HTMLTextAreaElement} */ (element('log-output'));
const playerStatus = element('player-status');
const playerEmbed = element('player-embed');
const player = new YouTubePlayer(playerEmbed, onPlayerEvent);
const gemini = createGeminiConnector({
  window,
  chromeApi: globalThis.chrome,
  fetchFn: (...args) => (typeof studyWindow.__elisAiFetch === 'function'
    ? studyWindow.__elisAiFetch(...args)
    : globalThis.fetch(...args)),
  ...(typeof studyWindow.__elisAiTimeoutMs === 'number' ? { timeoutMs: studyWindow.__elisAiTimeoutMs } : {}),
});
createAiSettingsController({ document, gemini });
const viewlog = createViewlogController({
  document,
  storage: { writeDayBatches, getDaySummary },
});
const learning = createLearningView({ document, player, saveProgress: saveStudyProgress,
  selectEpisode: (episodeId) => updateStudyVideo('episode-error', (id) => selectEpisode(id, episodeId)),
  viewlog,
  gemini,
  noteStore: {
    saveNote,
    updateNotePhrase,
    updateNoteSelections,
    deleteNote,
    listVideos,
    getVideo,
    openVideo: (videoId) => openVideo(videoId, 'note'),
  },
});
const emptyGuide = element('empty-guide');
const grantYouTubeSubtitles = button('grant-youtube-subtitles');
const fetchYouTubeSubtitles = button('fetch-youtube-subtitles');
const videoTitle = /** @type {HTMLInputElement} */ (element('video-title'));
const episodeTitle = /** @type {HTMLInputElement} */ (element('episode-title'));
const episodeStart = /** @type {HTMLSelectElement} */ (element('episode-start'));
const episodeEnd = /** @type {HTMLSelectElement} */ (element('episode-end'));
const episodeFields = /** @type {HTMLFieldSetElement} */ (element('episode-fields'));
const newEpisodeButton = /** @type {HTMLButtonElement} */ (element('new-episode'));
const saveEpisodeButton = /** @type {HTMLButtonElement} */ (element('save-episode'));
const translationNotes = textarea('translation-notes');
const videoTranslationNotes = textarea('video-translation-notes');
const saveVideoTranslationNotesButton = button('save-video-translation-notes');
const videoTranslationNotesStatus = element('video-translation-notes-status');
const translationJson = textarea('translation-json-input');
const translationPromptPreview = textarea('translation-prompt-preview');
const translationSample = textarea('translation-sample-json');
const translationPromptStatus = element('translation-prompt-status');
const translationBudgetStatus = element('translation-budget-status');
const translationSaveStatus = element('translation-save-status');
const copyTranslationPrompt = button('copy-translation-prompt');
const translationMode = /** @type {HTMLSelectElement} */ (element('translation-mode'));
const translationPreset = /** @type {HTMLSelectElement} */ (element('translation-preset'));
const translationCharLimit = /** @type {HTMLSelectElement} */ (element('translation-char-limit'));
const splitTranslationPrompt = button('split-translation-prompt');
const increaseTranslationLimit = button('increase-translation-limit');
const translationCustomCount = /** @type {HTMLInputElement} */ (element('translation-custom-count'));
const validateTranslation = button('validate-translation');
const saveTranslation = button('save-translation');
const confirmOverwrite = /** @type {HTMLInputElement} */ (element('confirm-overwrite'));
const quickEditor = createQuickEditor(/** @type {HTMLDialogElement} */ (element('quick-edit-dialog')));
const stateLabels = new Map([
  [-1, 'Unstarted'], [0, 'Ended'], [1, 'Playing'], [2, 'Paused'], [3, 'Buffering'], [5, 'Cued'],
]);

/** @type {Record<string, unknown>[]} */
const log = [];
let openRequest = 0;
let requestedVideoId = '';
let lastVisibleAt = 0;
let launchSource = '';
let privacyEnhanced = false;
let openedAt = 0;
let reportedVideoId = '';
let reportedAnotherVideo = false;
let embeddedVideoTitle = '';
/** @typedef {import('./storage/library.js').Video} Video */
/** @typedef {import('./storage/library.js').Episode} Episode */
/** @typedef {import('./subtitles/srt.js').Cue} Cue */
/** @typedef {import('./storage/library.js').TranslationExport} TranslationExport */
/** @typedef {Extract<ReturnType<typeof inspectTranslationImport>, {ok: true}>} TranslationInspection */
/** @type {Video | null} */
let savedVideo = null;
/** @type {Video[]} */
let libraryVideos = [];
let editEpisodeId = '';
let stageKey = '';
let saving = false;
/** @type {'idle' | 'checking' | 'permission' | 'requesting' | 'fetching' | 'failed'} */
let transcriptState = 'idle';
let canReplayCue = false;
let translationContext = '';
let translationEpisodeKey = '';
let notesVideoId = '';
let copyRequest = 0;
/** @type {{record: TranslationExport, part: number} | null} */
let translationRedo = null;
/** @type {{canSplit: boolean, higherLimit?: number, forceNew: boolean} | undefined} */
let translationOverflow;
/** @type {Set<string>} */
const revisionCueIds = new Set();
/** @type {Cue[]} */
let translationCues = [];
/** @type {Cue[]} */
let untranslatedCues = [];
/** @type {(TranslationInspection & {rawText: string}) | null} */
let translationInspection = null;
/** @type {Set<string>} */
const dismissedCharacterProposals = new Set();
/** @param {number | null} seconds */
function toMilliseconds(seconds) {
  if (seconds === null) return null;
  const value = Math.round(seconds * 1000);
  return Number.isSafeInteger(value) && value >= 0 ? value : null;
}

/** @param {number | null} milliseconds */
function displayTime(milliseconds) {
  return milliseconds === null ? '—' : formatTime(milliseconds);
}

/** @param {string} id @param {string} value */
function write(id, value) {
  element(id).textContent = value;
}

/** @param {HTMLElement} output @param {string} message @param {'success' | 'warning' | 'error' | ''} [status] */
function showStatus(output, message, status = '') {
  output.textContent = message;
  for (const name of ['success', 'warning', 'error']) output.classList.toggle(name, status === name);
}

/** @param {Record<string, unknown>} event */
function record(event) {
  log.push({
    timestamp: new Date().toISOString(), videoId: requestedVideoId, source: launchSource,
    embedHost: privacyEnhanced ? 'www.youtube-nocookie.com' : 'www.youtube.com', ...event,
  });
  logOutput.value = JSON.stringify(log, null, 2);
}

function renderTransport() {
  syncLearningFullscreen();
  const canReplay = player.ready && !reportedAnotherVideo;
  if (canReplayCue !== canReplay) {
    canReplayCue = canReplay;
    for (const button of element('cue-list').querySelectorAll('button')) button.disabled = !canReplay;
  }
  write('position', displayTime(toMilliseconds(player.currentTime)));
  write('duration', displayTime(toMilliseconds(player.duration)));
  write('transport-state', stateLabels.get(player.playerState ?? NaN) ?? '—');
}

// Reuse the controls and their listeners. The player itself never changes parent.
function placeWatchActions() {
  const bar = element('watch-bar');
  const fullscreen = document.fullscreenElement === studyWorkspace;
  const watching = fullscreen && !bar.hidden;
  // Keep Tab from entering the cross-origin player between the handle and its actions.
  const next = element(fullscreen ? 'player' : 'watch-seek-status');
  if (bar.nextElementSibling !== next) next.before(bar);
  // Keep the handle alone on the top edge, even when the watch row is hidden.
  const actions = element('learning-frame-actions');
  const exitHost = !fullscreen ? element('learning-frame-dock').querySelector('.frame-dock-bar')
    : watching ? bar : actions;
  const optionsHost = watching ? element('watch-more-menu') : actions;
  if (learningFullscreen.parentElement !== exitHost) exitHost.append(learningFullscreen);
  if (fullscreenControlsToggle.parentElement !== optionsHost) {
    if (watching) optionsHost.append(fullscreenControlsToggle);
    else optionsHost.prepend(fullscreenControlsToggle);
  }
}

function focusStudyOptions() {
  const button = element('watch-bar').hidden ? fullscreenControlsToggle : element('watch-more-toggle');
  button.focus({ preventScroll: true });
}

function syncLearningFullscreen() {
  const active = document.fullscreenElement === studyWorkspace;
  const label = active ? 'Exit fullscreen' : 'Enter study fullscreen';
  learningFullscreen.dataset.fullscreenState = active ? 'on' : 'off';
  learningFullscreen.setAttribute('aria-label', label);
  learningFullscreen.title = label;
  const enterIcon = learningFullscreen.querySelector('.icon-fullscreen-enter');
  const exitIcon = learningFullscreen.querySelector('.icon-fullscreen-exit');
  if (enterIcon instanceof SVGElement) enterIcon.toggleAttribute('hidden', active);
  if (exitIcon instanceof SVGElement) exitIcon.toggleAttribute('hidden', !active);
  learningFullscreen.disabled = !active && (!document.fullscreenEnabled || !player.ready);
  frameControls.setAvailable(active || !learningFullscreen.disabled, { actions: active });
  if (fullscreenControlsToggle.hidden === active) {
    const more = element('watch-more-toggle');
    if (more.getAttribute('aria-expanded') === 'true') more.click();
    fullscreenControlsToggle.hidden = !active;
    setFullscreenControlsOpen(false);
    placeWatchActions();
    frameControls.reset();
    if (active) frameControls.show();
  }
}

function setFullscreenControlsOpen(open) {
  fullscreenControlsToggle.setAttribute('aria-expanded', String(open));
  videoControls.hidden = !fullscreenControlsToggle.hidden && !open;
  frameControls.setPinned(!fullscreenControlsToggle.hidden && open);
}

document.addEventListener('fullscreenchange', syncLearningFullscreen);
element('watch-bar').addEventListener('watchvisibilitychange', () => {
  placeWatchActions();
  frameControls.reset();
});
fullscreenControlsToggle.addEventListener('click', () => {
  const open = videoControls.hidden;
  setFullscreenControlsOpen(open);
  if (open) {
    const activeTask = videoControls.querySelector('#learning-modes:not([hidden]) [aria-pressed="true"]:not([hidden])');
    const focusTarget = activeTask ?? videoControls.querySelector('#caption-settings > summary');
    if (focusTarget instanceof HTMLElement) focusTarget.focus({ preventScroll: true });
  }
});
videoControls.addEventListener('click', (event) => {
  if (fullscreenControlsToggle.hidden || !(event.target instanceof Element)
    || !event.target.closest('#learning-modes button:not(:disabled)')) return;
  setFullscreenControlsOpen(false);
  focusStudyOptions();
});
learningFullscreen.addEventListener('click', async () => {
  showInlineError('learning-fullscreen-error', '');
  try {
    if (document.fullscreenElement === studyWorkspace) await document.exitFullscreen();
    else await studyWorkspace.requestFullscreen();
  } catch {
    showInlineError('learning-fullscreen-error', 'Browser blocked entering fullscreen mode.');
  } finally {
    syncLearningFullscreen();
  }
});
studyWorkspace.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && !event.defaultPrevented && !event.isComposing && document.fullscreenElement === studyWorkspace) {
    event.preventDefault();
    if (videoControls.hidden) learningFullscreen.click();
    else {
      setFullscreenControlsOpen(false);
      focusStudyOptions();
    }
  }
});

const captionSettingsDetails = document.getElementById('caption-settings');
if (captionSettingsDetails instanceof HTMLDetailsElement) {
  captionSettingsDetails.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && captionSettingsDetails.open && !event.isComposing) {
      event.preventDefault();
      event.stopPropagation();
      captionSettingsDetails.open = false;
      const summary = captionSettingsDetails.querySelector('summary');
      if (summary instanceof HTMLElement) summary.focus({ preventScroll: true });
    }
  });
  document.addEventListener('pointerdown', (event) => {
    if (!captionSettingsDetails.open) return;
    if (event.target instanceof Node && captionSettingsDetails.contains(event.target)) return;
    captionSettingsDetails.open = false;
  }, true);
}
for (const [panelId, toggleId] of [['viewlog-panel', 'viewlog-toggle'], ['ai-settings-panel', 'ai-settings-toggle']]) {
  const panelEl = document.getElementById(panelId);
  const toggleEl = document.getElementById(toggleId);
  panelEl?.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !panelEl.hidden && !event.isComposing) {
      event.preventDefault();
      toggleEl?.click();
      toggleEl?.focus({ preventScroll: true });
    }
  });
}

/** @param {string} id @param {string} message */
function showInlineError(id, message) {
  const output = element(id);
  output.textContent = message;
  output.hidden = !message;
}

/** @param {string} title @param {string} details @param {boolean} active */
function choiceButton(title, details, active) {
  const button = document.createElement('button');
  button.type = 'button';
  if (active) button.setAttribute('aria-current', 'true');
  const name = document.createElement('strong');
  name.textContent = title;
  const summary = document.createElement('span');
  summary.className = 'secondary';
  summary.textContent = details;
  button.append(name, summary);
  const item = document.createElement('li');
  item.append(button);
  return { item, button };
}

/** @param {boolean} open */
function setLibraryOpen(open) {
  const returnFocus = !open && libraryPanel.contains(document.activeElement);
  libraryPanel.hidden = !open;
  libraryToggle.setAttribute('aria-expanded', String(open));
  if (returnFocus) libraryToggle.focus();
}

function renderLibrary() {
  const list = element('video-library');
  const focusedId = list.contains(document.activeElement)
    ? /** @type {HTMLElement} */ (document.activeElement).dataset.videoId : undefined;
  list.replaceChildren(...libraryVideos.map((video) => {
    const details = [video.title !== video.videoId ? video.videoId : '',
      `${video.srt?.cueCount ?? 0} lines · ${video.episodes.length} ep`].filter(Boolean).join(' · ');
    const { item, button } = choiceButton(video.title, details, video.videoId === requestedVideoId);
    button.dataset.videoId = video.videoId;
    button.addEventListener('click', () => { void openVideo(video.videoId, 'library'); });
    return item;
  }));
  if (focusedId) list.querySelector(`button[data-video-id="${focusedId}"]`)?.focus();
  element('library-empty').hidden = libraryVideos.length > 0;
  libraryToggle.textContent = libraryVideos.length ? `Library (${libraryVideos.length})` : 'Library';
}

/** @param {Cue} cue */
function cueTime(cue) {
  return `${formatTime(cue.startMs)} → ${formatTime(cue.endMs)}`;
}

/** @param {Cue} cue */
function cueText(cue) {
  const text = document.createElement('p');
  text.className = 'cue-text';
  text.textContent = cue.text;
  return text;
}

/** @param {string} label @param {Cue[]} cues */
function previewBoundary(label, cues) {
  const group = document.createElement('div');
  const heading = document.createElement('h3');
  heading.textContent = label;
  const list = document.createElement('ul');
  for (const cue of cues) {
    const item = document.createElement('li');
    const time = document.createElement('span');
    time.className = 'secondary';
    time.textContent = `${cue.id} · ${cueTime(cue)}`;
    item.append(time, cueText(cue));
    list.append(item);
  }
  group.append(heading, list);
  return group;
}

function renderEpisodePreview() {
  const preview = element('episode-preview');
  const result = getBoundaryPreview(savedVideo?.srt, episodeStart.value, episodeEnd.value);
  preview.hidden = !result.ok;
  saveEpisodeButton.disabled = !result.ok;
  for (const field of [episodeStart, episodeEnd]) {
    if (!result.ok && savedVideo?.srt) field.setAttribute('aria-invalid', 'true');
    else field.removeAttribute('aria-invalid');
  }
  showInlineError('episode-error', result.ok || !savedVideo?.srt ? '' : result.message);
  if (!result.ok) {
    preview.replaceChildren();
    return;
  }
  const summary = document.createElement('p');
  summary.textContent = `${result.cueCount} lines · ${formatTime(result.startMs)} → ${formatTime(result.endMs)}`;
  preview.replaceChildren(summary, previewBoundary('Episode start', result.startCues), previewBoundary('Episode end', result.endCues));
}

/** @param {Episode | undefined} episode */
function editEpisode(episode) {
  const cues = savedVideo?.srt?.cues ?? [];
  const stale = episode && episode.srtVersion !== savedVideo?.srt?.version;
  editEpisodeId = episode?.id ?? '';
  const number = episode ? (savedVideo?.episodes.indexOf(episode) ?? 0) + 1 : (savedVideo?.episodes.length ?? 0) + 1;
  episodeTitle.placeholder = `Episode ${number}`;
  episodeTitle.value = episode?.title ?? '';
  episodeStart.value = episode?.startCueId ?? cues[0]?.id ?? '';
  episodeEnd.value = episode?.endCueId ?? cues.at(-1)?.id ?? '';
  const warning = element('episode-stale');
  warning.hidden = !stale;
  warning.textContent = stale
    ? `Saved episode range was ${formatTime(episode.startMs)} → ${formatTime(episode.endMs)}. Pick two lines in the new subtitles and save.`
    : '';
  renderEpisodePreview();
}

/** @param {Episode | undefined} episode @param {Cue[]} cues */
function renderCueList(episode, cues) {
  const translations = currentTranslationLines(episode);
  element('cue-card').hidden = cues.length === 0;
  element('revision-help').hidden = !cues.some(({ id }) => translations?.[id]?.vi);
  const list = element('cue-list');
  list.replaceChildren(...cues.map((cue) => {
    const item = document.createElement('li');
    item.dataset.cueId = cue.id;
    item.tabIndex = -1;
    const row = document.createElement('div');
    row.className = 'row';
    const time = document.createElement('span');
    time.className = 'secondary';
    time.textContent = `${cue.id} · ${cueTime(cue)}`;
    const replay = document.createElement('button');
    replay.type = 'button';
    replay.textContent = 'Replay';
    replay.setAttribute('aria-label', `Replay line ${cue.index} at ${formatTime(cue.startMs)}`);
    replay.disabled = !canReplayCue;
    replay.addEventListener('click', () => {
      if (!reportedAnotherVideo && player.seekTo(cue.startMs / 1000)) player.play();
    });
    const edit = document.createElement('button');
    edit.type = 'button';
    edit.textContent = 'Edit line';
    edit.dataset.editCue = cue.id;
    edit.setAttribute('aria-label', `Edit line ${cue.index}`);
    edit.addEventListener('click', () => openQuickEdit(cue));
    row.append(time, replay, edit);
    item.append(row, cueText(cue));
    const entry = translations?.[cue.id];
    if (entry?.vi) {
      const choice = document.createElement('label');
      choice.className = 'revision-choice';
      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.checked = revisionCueIds.has(cue.id);
      checkbox.setAttribute('aria-label', `Revise line ${cue.index}`);
      checkbox.addEventListener('change', () => {
        if (checkbox.checked) revisionCueIds.add(cue.id);
        else revisionCueIds.delete(cue.id);
        clearCopiedTranslationPrompt();
        syncTranslationControls();
      });
      choice.append(checkbox, 'Revise');
      row.append(choice);
      const translation = document.createElement('p');
      translation.className = 'cue-translation';
      if (entry.sourceChanged) translation.append('(Source changed — review recommended) ');
      appendSubtitle(translation, entry.vi, savedVideo?.translations?.[episode?.id ?? '']?.characterRegistry);
      item.append(translation);
    }
    return item;
  }));
}

/** @param {Episode | undefined} episode */
function currentTranslationLines(episode) {
  if (!episode || episode.srtVersion !== savedVideo?.srt?.version) return undefined;
  return savedVideo?.translations?.[episode.id]?.lines;
}

/** @param {Video | null} [video] */
function activeEpisode(video = savedVideo) {
  return video?.episodes.find(({ id }) => id === video.activeEpisodeId);
}

function missingTranslationCues() {
  const missingCues = translationInspection?.missingCues;
  return missingCues?.length ? missingCues : untranslatedCues;
}

function syncTranslationControls() {
  const enabled = translationCues.length > 0 && !saving;
  const previewMissingCount = translationInspection?.missingCues.length ?? 0;
  translationNotes.disabled = !enabled;
  videoTranslationNotes.disabled = !enabled;
  saveVideoTranslationNotesButton.disabled = !enabled
    || videoTranslationNotes.value.trim() === (savedVideo?.translationNotes ?? '');
  copyTranslationPrompt.disabled = !enabled;
  const v121 = translationMode.value === '1.2.1';
  const custom = v121 && translationPreset.value === 'custom';
  translationMode.disabled = !enabled;
  translationPreset.disabled = !enabled || !v121;
  translationCharLimit.disabled = !enabled || !v121;
  button('rebuild-translation-prompt').disabled = !enabled || !v121;
  splitTranslationPrompt.disabled = !enabled || !translationOverflow?.canSplit;
  increaseTranslationLimit.disabled = !enabled || !translationOverflow?.higherLimit;
  translationCustomCount.disabled = !enabled || !custom;
  element('translation-presets').hidden = !v121;
  element('translation-custom-label').hidden = !custom;
  translationCustomCount.hidden = !custom;
  copyTranslationPrompt.textContent = revisionCueIds.size
    ? `Copy revision prompt (${revisionCueIds.size} lines)` : 'Copy prompt';
  translationJson.disabled = !enabled;
  validateTranslation.disabled = !enabled;
  confirmOverwrite.disabled = !enabled || !translationInspection?.requiresOverwrite;
  saveTranslation.textContent = previewMissingCount
    ? `Save valid lines (${previewMissingCount} missing)` : 'Save translation';
  saveTranslation.disabled = !enabled || !translationInspection?.hasChanges
    || translationInspection.rawText !== translationJson.value
    || (translationInspection.requiresOverwrite && !confirmOverwrite.checked);
}

/** @param {string} message @param {string} [sampleJson] */
function showTranslationError(message, sampleJson = '') {
  showInlineError('translation-error', message);
  translationSample.value = sampleJson;
  element('translation-sample-box').hidden = !sampleJson;
}

/** @param {HTMLElement} output */
function clearTranslationStatus(output) {
  output.hidden = true;
  showStatus(output, '');
}

function clearTranslationPreview() {
  translationInspection = null;
  dismissedCharacterProposals.clear();
  confirmOverwrite.checked = false;
  element('overwrite-confirm-row').hidden = true;
  element('translation-preview').hidden = true;
  renderEpisodeCharacters();
}

function clearCopiedTranslationPrompt(keepRedo = false) {
  ++copyRequest;
  if (!keepRedo) translationRedo = null;
  translationPromptPreview.value = '';
  const promptBox = details('translation-prompt-box');
  promptBox.open = false;
  promptBox.hidden = true;
  clearTranslationStatus(translationPromptStatus);
  clearTranslationStatus(translationBudgetStatus);
  clearTranslationOverflow();
}

function clearTranslationOverflow() {
  translationOverflow = undefined;
  element('translation-overflow').hidden = true;
}

/** @param {WholePromptTooLongError} error @param {boolean} forceNew */
function showTranslationOverflow(error, forceNew) {
  const higherLimits = [...translationCharLimit.options].map(({ value }) => Number(value))
    .filter((limit) => limit > error.maxChars);
  const higherLimit = higherLimits.find((limit) => limit >= error.requiredChars) ?? higherLimits.at(-1);
  translationOverflow = { canSplit: error.canSplit, higherLimit, forceNew };
  const fallback = !error.canSplit && !higherLimit ? ' Shorten notes or character profiles.' : '';
  write('translation-overflow-message', error.message + fallback);
  splitTranslationPrompt.hidden = !error.canSplit;
  increaseTranslationLimit.hidden = !higherLimit;
  if (higherLimit) increaseTranslationLimit.textContent = `Increase to ${higherLimit.toLocaleString('en-US')} chars & retry`;
  element('translation-overflow').hidden = false;
  syncTranslationControls();
}

/** @param {Episode | undefined} episode @param {Cue[]} cues */
function renderTranslationCard(episode, cues) {
  const srt = savedVideo?.srt;
  const videoId = savedVideo?.videoId ?? '';
  if (notesVideoId !== videoId) {
    notesVideoId = videoId;
    videoTranslationNotes.value = savedVideo?.translationNotes ?? '';
    details('video-translation-notes-box').open = false;
    showInlineError('video-translation-notes-error', '');
    clearTranslationStatus(videoTranslationNotesStatus);
  }
  const episodeKey = JSON.stringify([savedVideo?.videoId, episode?.id]);
  const context = JSON.stringify([episodeKey, srt?.version, episode?.srtVersion, episode?.startCueId, episode?.endCueId]);
  if (translationContext !== context) {
    revisionCueIds.clear();
    if (translationEpisodeKey !== episodeKey) translationJson.value = '';
    translationEpisodeKey = episodeKey;
    translationContext = context;
    translationNotes.value = episode?.translationNotes ?? '';
    clearTranslationPreview();
    showTranslationError('');
    clearTranslationStatus(translationSaveStatus);
    clearCopiedTranslationPrompt();
  }
  translationCues = cues;
  const lines = currentTranslationLines(episode);
  untranslatedCues = translationCues.filter(({ id }) => {
    const entry = lines?.[id];
    return !entry?.vi || entry.sourceChanged === true;
  });
}

/** @param {Episode | undefined} active @param {number} cueCount @param {Element | null} focusedBeforeSave */
function renderStudySteps(active, cueCount, focusedBeforeSave) {
  const srt = savedVideo?.srt;
  write('step-srt-summary', !srt ? 'Not loaded' : srt.fileName === YOUTUBE_TRANSCRIPT_LABEL
    ? subtitleSummary(srt) : `${srt.cueCount} lines · v${srt.version}`);
  let episodeSummary = srt ? 'No episode selected' : 'Load subtitles first';
  if (srt && active) {
    episodeSummary = `${active.title} · ${cueCount ? `${cueCount} lines` : 'Reselect range'}`;
  }
  write('step-episode-summary', episodeSummary);
  let translateSummary = srt ? 'Select an episode first' : 'Requires subtitles and an episode';
  if (cueCount) translateSummary = `Translated ${cueCount - untranslatedCues.length}/${cueCount} lines`;
  write('step-translate-summary', translateSummary);

  const hasCurrentEpisode = Boolean(active && active.srtVersion === srt?.version);
  const nextStageKey = JSON.stringify([savedVideo?.videoId, Boolean(srt), hasCurrentEpisode ? active?.id : null]);
  if (nextStageKey === stageKey) return;
  stageKey = nextStageKey;

  const nextSrt = !srt;
  const nextEpisode = Boolean(srt) && !hasCurrentEpisode;
  const nextTranslate = hasCurrentEpisode;
  const activeElement = document.activeElement;
  const focused = activeElement && activeElement !== document.body && activeElement !== document.documentElement
    ? activeElement : focusedBeforeSave;
  const closingFocusedStep = (stepSrt.open && !nextSrt && stepSrt.contains(focused))
    || (stepEpisode.open && !nextEpisode && stepEpisode.contains(focused))
    || (stepTranslate.open && !nextTranslate && stepTranslate.contains(focused));

  stepSrt.open = nextSrt;
  stepEpisode.open = nextEpisode;
  stepTranslate.open = nextTranslate;
  if (closingFocusedStep) {
    const nextStep = nextTranslate ? stepTranslate : nextEpisode ? stepEpisode : stepSrt;
    nextStep.querySelector('summary')?.focus();
  }
}

/** @param {Pick<Cue, 'id' | 'startMs' | 'endMs'>} cue @param {string[]} texts */
function translationRow(cue, texts) {
  const item = document.createElement('li');
  item.dataset.cueId = cue.id;
  const time = document.createElement('span');
  time.className = 'secondary';
  time.textContent = `${cue.id} · ${cueTime(cue)}`;
  item.append(time);
  for (const text of texts) {
    const paragraph = document.createElement('p');
    paragraph.textContent = text;
    item.append(paragraph);
  }
  return item;
}

/** @param {HTMLElement} row @param {string} vi @param {import('./translation/characters.js').CharacterRegistry} [registry]
 * @param {string} [prefix] */
function appendPreviewSubtitle(row, vi, registry, prefix = '') {
  const paragraph = document.createElement('p');
  paragraph.className = 'cue-text';
  if (prefix) paragraph.append(prefix);
  appendSubtitle(paragraph, vi, registry);
  row.append(paragraph);
}

/** @param {TranslationInspection} inspection @param {string} rawText */
function renderTranslationPreview(inspection, rawText) {
  const { added, unchanged, conflicts, missingCues, previewLines } = inspection;
  write('translation-preview-summary',
    `Added ${added.length} · Unchanged ${unchanged.length} · Changed ${conflicts.length} · Missing ${missingCues.length}`);
  element('translation-missing-box').hidden = !missingCues.length;
  element('translation-missing-cues').replaceChildren(...missingCues.map((cue) => translationRow(cue, [cue.text])));
  element('translation-conflict-box').hidden = !conflicts.length;
  element('overwrite-confirm-row').hidden = !conflicts.length;
  const registry = savedVideo?.translations?.[inspection.exportRecord.episodeId]?.characterRegistry;
  const previewRegistry = inspection.characterRegistry ?? registry;
  element('translation-conflicts').replaceChildren(...conflicts.map((line) => {
    const row = translationRow(line, [line.en]);
    appendPreviewSubtitle(row, line.currentVi, registry, 'Saved: ');
    appendPreviewSubtitle(row, line.nextVi, previewRegistry, 'New: ');
    return row;
  }));
  element('translation-preview-lines').replaceChildren(...previewLines.map((line) => {
    const row = translationRow(line, [line.en]);
    appendPreviewSubtitle(row, line.vi, previewRegistry);
    return row;
  }));
  renderImportQuality(inspection);
  translationInspection = { ...inspection, rawText };
  renderEpisodeCharacters();
  element('translation-preview').hidden = false;
}

const CHARACTER_WARNING_TEXT = {
  'missing-character-in-payload': 'Missing name in batch character table',
  'unknown-character': 'Unknown character',
  'unused-character': 'Declared but has no dialogue',
  'invalid-color': 'Invalid color; using fallback or saved color',
  'duplicate-color': 'Duplicate color',
  'unconfirmed-character': 'New unconfirmed profile',
  'character-source-changed': 'Subtitle source changed; review profile',
};
const CHARACTER_FIELD_TEXT = { name: 'Name', role: 'Role', pronouns: 'Pronouns', color: 'Color' };

/** @param {TranslationInspection} inspection */
function renderImportQuality(inspection) {
  const strict = inspection.exportRecord.schemaVersion === 2;
  element('translation-quality-box').hidden = !strict;
  if (!strict) return;
  const totals = inspection.qualitySummary;
  write('translation-quality', `Received ${totals.receivedCount}/${totals.expectedCount} lines · Missing ${totals.missingCount} · ` +
    `${totals.characterCount} characters (${totals.newCharacterCount} new) · ${totals.warningCount} warnings`);
  const item = (text) => {
    const li = document.createElement('li');
    li.textContent = text;
    return li;
  };
  element('translation-character-warnings').replaceChildren(...(inspection.characterWarnings ?? [])
    .filter(({ code }) => code !== 'locked-field' && code !== 'character-conflict')
    .map(({ code, name, cueId }) => {
      const message = [cueId, name, CHARACTER_WARNING_TEXT[code] ?? code].filter(Boolean).join(' · ');
      const row = item(cueId ? '' : message);
      if (cueId) {
        const link = document.createElement('button');
        link.type = 'button';
        link.textContent = message;
        link.addEventListener('click', () => goToCue(cueId));
        row.append(link);
      }
      return row;
    }));
  element('translation-character-conflicts').replaceChildren(...(inspection.characterConflicts ?? [])
    .map(({ code, name, field, current, proposed }) => item(`${name} · ${CHARACTER_FIELD_TEXT[field]}${code === 'locked-field' ? ' (locked)' : ''} · ` +
      `Keeping saved “${current}” · AI proposed “${proposed}”`)));
}

function currentEditScope() {
  const episode = activeEpisode();
  if (!episode || episode.srtVersion !== savedVideo?.srt?.version) return;
  const { id, srtVersion, startCueId, endCueId } = episode;
  return { episodeId: id, srtVersion, startCueId, endCueId,
    expectedUpdatedAt: savedVideo?.translations?.[id]?.updatedAt ?? 0 };
}

/** @param {(id: string, scope: import('./storage/episode-edits.js').EpisodeEditScope) => Promise<Video>} work
 * @param {string} [errorId] */
async function updateEpisodeEdit(work, errorId = 'character-error') {
  const scope = currentEditScope();
  if (!scope || saving) throw new Error('Wait for the current save or reselect an episode.');
  const updated = await updateStudyVideo(errorId, (id) => work(id, scope));
  if (!updated) throw new Error(element(errorId).textContent || 'Could not save. Check your input.');
  return updated;
}

function renderEpisodeCharacters() {
  const scope = currentEditScope();
  const card = element('character-card');
  card.hidden = !scope;
  if (!scope) return;
  const stored = savedVideo?.translations?.[scope.episodeId];
  const conflicts = (translationInspection?.characterConflicts ?? [])
    .filter((conflict) => !dismissedCharacterProposals.has(JSON.stringify(conflict)));
  renderCharacterManager(element('character-manager'), {
    episodeId: `${savedVideo?.videoId}/${scope.episodeId}`,
    registry: stored?.characterRegistry ?? {},
    conflicts, canUndo: Boolean(stored?.manualUndo && stored.manualUndo.expectedUpdatedAt === stored.updatedAt),
    background: getComputedStyle(card).getPropertyValue('--background-primary').trim(),
    onSave: (change) => updateEpisodeEdit((id, current) => saveCharacterProfile(id, current, change)),
    onMerge: (selection) => updateEpisodeEdit((id, current) => mergeCharacterProfiles(id, current, selection)),
    onUndo: () => updateEpisodeEdit((id, current) => undoEpisodeEdit(id, current)),
    onDecide: async (conflict, accept) => {
      if (accept) await updateEpisodeEdit((id, current) => acceptCharacterProposal(id, current, conflict));
      dismissedCharacterProposals.add(JSON.stringify(conflict));
      renderEpisodeCharacters();
    },
  });
}

/** @param {Cue} cue */
function openQuickEdit(cue) {
  const scope = currentEditScope();
  if (!scope || !savedVideo) return;
  const context = translationContext;
  const stored = savedVideo.translations?.[scope.episodeId];
  const entry = stored?.lines[cue.id];
  const keepScope = () => {
    if (context !== translationContext) throw new Error('Episode changed. Reopen the line.');
  };
  const editLine = (options) => {
    keepScope();
    return updateEpisodeEdit((id, current) => editCueTranslation(id, current, {
      cueId: cue.id, expectedLineAt: entry?.updatedAt, ...options,
    }));
  };
  quickEditor.open({
    cue, vi: entry?.vi ?? '', registry: stored?.characterRegistry ?? {},
    canRestore: entry?.manualOriginal !== undefined,
    canUndo: Boolean(stored?.manualUndo && stored.manualUndo.expectedUpdatedAt === stored.updatedAt),
    onSave: (vi) => editLine({ vi }), onRestore: () => editLine({ restore: true }),
    onUndo: () => {
      keepScope();
      return updateEpisodeEdit((id, current) => undoEpisodeEdit(id, current));
    },
    onAdd: async (name) => {
      keepScope();
      const video = await updateEpisodeEdit((id, current) => saveCharacterProfile(id, current, {
        name, profile: { role: '', pronouns: '', color: '#D1D5DB', confirmed: true, locks: {} },
      }));
      return video.translations?.[scope.episodeId]?.characterRegistry ?? {};
    },
  });
}

/** @param {string} cueId */
function goToCue(cueId) {
  const row = element('cue-list').querySelector(`[data-cue-id="${CSS.escape(cueId)}"]`);
  if (!row) return;
  row.scrollIntoView({ block: 'nearest' });
  if (row instanceof HTMLElement) row.focus({ preventScroll: true });
}

/** @param {Episode | undefined} episode @param {Cue[]} cues */
function renderEpisodeQuality(episode, cues) {
  element('episode-quality').hidden = !cues.length;
  if (!episode || !cues.length) return;
  const stored = savedVideo?.translations?.[episode.id];
  const quality = inspectEpisodeQuality(cues, stored?.lines ?? {}, stored?.characterRegistry ?? {});
  write('episode-quality-summary', `${quality.translatedCount}/${quality.expectedCount} translated · ` +
    `${quality.unknownCueCount} unknown-speaker · ${quality.warnings.length} warnings`);
  element('episode-quality-warnings').replaceChildren(...quality.warnings.map(({ cueId, message }) => {
    const row = document.createElement('li');
    if (!cueId) {
      row.textContent = message;
      return row;
    }
    const link = document.createElement('button');
    link.type = 'button';
    link.dataset.goCue = cueId;
    link.textContent = `${cueId} · ${message}`;
    link.addEventListener('click', () => goToCue(cueId));
    row.append(link);
    return row;
  }));
}

function syncEpisodeExport() {
  element('episode-export').hidden = !savedVideo;
  const valid = Boolean(currentEditScope());
  const stored = savedVideo?.translations?.[savedVideo.activeEpisodeId ?? ''];
  const translated = valid && translationCues.some(({ id }) => stored?.lines[id]?.vi.trim());
  button('export-srt').disabled = !translated || saving;
  button('export-ass').disabled = !translated || saving;
  button('export-backup').disabled = !valid || saving;
  button('restore-backup').disabled = !savedVideo || saving;
}

/** @param {string} filename @param {string} contents @param {string} type */
function downloadText(filename, contents, type) {
  const url = URL.createObjectURL(new Blob([contents], { type }));
  const anchor = document.createElement('a');
  anchor.download = filename;
  anchor.href = url;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** @param {'srt' | 'ass' | 'json'} format */
function exportEpisode(format) {
  const scope = currentEditScope();
  if (!scope || !savedVideo || saving) return;
  showInlineError('backup-error', '');
  const status = element('backup-status');
  status.hidden = true;
  const stored = savedVideo.translations?.[scope.episodeId];
  try {
    const colored = /** @type {HTMLInputElement} */ (element('export-srt-colored')).checked;
    const contents = format === 'json' ? buildEpisodeBackup(savedVideo, scope.episodeId)
      : format === 'srt' ? buildVietnameseSrt(translationCues, stored?.lines ?? {}, stored?.characterRegistry ?? {}, { colored })
        : buildVietnameseAss(translationCues, stored?.lines ?? {}, stored?.characterRegistry ?? {});
    if (!contents) throw new Error('This episode has no translations to export.');
    downloadText(`Elis-${savedVideo.videoId}-${scope.episodeId}.${format}`, contents,
      format === 'json' ? 'application/json' : 'text/plain;charset=utf-8');
    status.hidden = false;
    showStatus(status, 'Download ready.', 'success');
  } catch (error) {
    showInlineError('backup-error', error instanceof Error ? error.message : 'Could not export data.');
  }
}

/**
 * @param {TranslationExport} record
 * @param {number} part
 * @param {string} episodeTitle
 * @param {string} videoTitle
 * @param {boolean} isSupplement
 */
async function copyPromptPart(record, part, episodeTitle, videoTitle, isSupplement) {
  const selected = record.parts.find((entry) => entry.part === part);
  if (!selected) return;
  const cueIds = new Set(selected.cueIds);
  const totalParts = record.parts.length;
  const { exportId, episodeId, notes, videoNotes, revisionLines } = record;
  const cues = translationCues.filter(({ id }) => cueIds.has(id));
  const v121 = record.promptVersion === '1.2.1';
  const context = v121 || isSupplement || revisionLines || part > 1
    ? collectTranslationContext(translationCues, cues, currentTranslationLines(activeEpisode()), v121 ? 5 : 2) : [];
  let prompt;
  clearTranslationStatus(translationBudgetStatus);
  const data = {
    exportId, episodeId, episodeTitle, videoTitle, notes, videoNotes, part, totalParts, isSupplement,
    cues, context, revisionLines, maxChars: record.maxChars ?? DEFAULT_PROMPT_CHAR_LIMIT,
  };
  const scoped = savedVideo?.translations?.[episodeId];
  const v121Data = { ...data, videoId: savedVideo?.videoId, characterRegistry: scoped?.characterRegistry,
    characterSourceChanged: scoped?.characterSourceChanged };
  try {
    if (v121) {
      const plan = planV121Prompt(v121Data);
      prompt = plan.text;
      const notices = [];
      if (record.maxCues === undefined && totalParts > 1) {
        notices.push(`Elis split the episode into ${totalParts} parts due to the character limit.`);
      }
      if (plan.profilesIncluded < plan.profilesAvailable) {
        notices.push(`Omitted ${plan.profilesAvailable - plan.profilesIncluded} unconfirmed or unlocked profiles.`);
      }
      if (plan.contextIncluded < plan.contextAvailable || plan.referencesIncluded < plan.referencesAvailable) {
        notices.push(`Kept ${plan.contextIncluded}/${plan.contextAvailable} context lines and ${plan.referencesIncluded}/${plan.referencesAvailable} reference translations.`);
      }
      if (notices.length) {
        notices.push('You can increase the limit and start a new batch.');
        translationBudgetStatus.hidden = false;
        showStatus(translationBudgetStatus, notices.join(' '), 'warning');
      }
    } else prompt = buildTranslationPrompt(data);
  } catch (error) {
    if (v121) {
      const required = planV121Prompt({ ...v121Data, maxChars: Infinity, context: [],
        characterRegistry: Object.fromEntries(Object.entries(scoped?.characterRegistry ?? {})
          .filter(([, profile]) => protectedPromptProfile(profile))) }).text.length;
      if (required > data.maxChars) {
        showTranslationOverflow(new WholePromptTooLongError(required, data.maxChars, cues.length > 1), true);
        return false;
      }
    }
    showTranslationError(error instanceof Error ? error.message : 'Could not build translation prompt.');
    return false;
  }
  const request = ++copyRequest;
  const label = `${exportId} · Part ${part}/${totalParts}.`;
  const promptBox = details('translation-prompt-box');
  translationPromptPreview.value = prompt;
  promptBox.hidden = false;
  translationPromptStatus.hidden = false;
  showStatus(translationPromptStatus, label);
  try {
    await navigator.clipboard.writeText(prompt);
    if (request !== copyRequest) return;
    promptBox.open = false;
    showStatus(translationPromptStatus, `${label} Prompt copied.`, 'success');
  } catch {
    if (request !== copyRequest) return;
    promptBox.open = true;
    translationPromptPreview.focus();
    translationPromptPreview.select();
    showStatus(translationPromptStatus, `${label} Press Ctrl+C to copy the selected prompt.`, 'warning');
  }
}

/** @param {TranslationInspection} inspection */
function advanceTranslationRedo({ exportRecord, part, missingCues }) {
  if (!translationRedo || translationRedo.record.exportId !== exportRecord.exportId
    || translationRedo.part !== part || missingCues.length) return;
  translationRedo = part < exportRecord.parts.length ? { record: exportRecord, part: part + 1 } : null;
  if (exportRecord.revisionLines && !translationRedo) {
    revisionCueIds.clear();
    for (const checkbox of document.querySelectorAll('#cue-list input[type="checkbox"]')) {
      /** @type {HTMLInputElement} */ (checkbox).checked = false;
    }
  }
}

/** @param {{forceNew?: boolean, splitWhole?: boolean}} [options] */
async function exportTranslationPrompt({ forceNew = false, splitWhole = false } = {}) {
  const episode = activeEpisode();
  if (!episode || !savedVideo || !translationCues.length || saving) return;
  clearTranslationOverflow();
  const v121 = translationMode.value === '1.2.1';
  const promptVersion = v121 ? /** @type {const} */ ('1.2.1') : undefined;
  const preset = translationPreset.value;
  const maxCues = !v121 || preset === 'all' ? undefined
    : Number(preset === 'custom' ? translationCustomCount.value : preset);
  const maxChars = v121 ? Number(translationCharLimit.value) : undefined;
  const pending = missingTranslationCues();
  const queued = forceNew && v121 && translationRedo?.record.promptVersion === '1.2.1' ? translationRedo : undefined;
  const queuedIds = queued?.record.parts.slice(queued.part - 1).flatMap((part) => part.cueIds);
  const revisionIds = revisionCueIds.size ? queuedIds ?? [...revisionCueIds] : undefined;
  const isSupplement = !revisionIds && pending.length > 0 && pending.length < translationCues.length;
  const cueIds = revisionIds ? undefined : queuedIds ?? (isSupplement ? pending.map(({ id }) => id) : undefined);
  const notes = translationNotes.value.trim();
  const videoNotes = savedVideo.translationNotes ?? '';
  const isRedo = Boolean(revisionIds) || pending.length === 0;
  if (translationRedo && (translationRedo.record.notes !== notes
    || (translationRedo.record.videoNotes ?? '') !== videoNotes
    || translationRedo.record.promptVersion !== promptVersion || translationRedo.record.maxCues !== maxCues
    || translationRedo.record.maxChars !== maxChars)) translationRedo = null;
  const queuedPart = translationRedo?.record.parts[translationRedo.part - 1];
  const pendingIds = new Set(pending.map(({ id }) => id));
  const canContinue = isRedo || (v121 && queuedPart?.cueIds.every((id) => pendingIds.has(id)));
  let next = canContinue && !forceNew ? translationRedo : null;
  if (!next && !forceNew && cueIds && notes === (episode.translationNotes ?? '')) {
    next = findPendingTranslationPart(savedVideo.translationExports ?? [], episode, notes, cueIds, videoNotes,
      { promptVersion, maxCues, maxChars }) ?? null;
  }
  if (next && (next.record.revisionLines || next.record.promptVersion)) {
    const context = translationContext;
    const copyGeneration = copyRequest;
    const { record, part } = next;
    const target = record.parts.find((entry) => entry.part === part);
    const latest = await updateStudyVideo('translation-error', (id) => getVideo(id));
    if (!latest || context !== translationContext || copyGeneration !== copyRequest) return;
    if (!target || (latest.translationNotes ?? '') !== videoNotes
      || (record.revisionLines && !revisionPartMatches(record.revisionLines, target.cueIds, currentTranslationLines(activeEpisode())))) {
      translationRedo = null;
      next = null;
    }
  }
  if (next) {
    const { record, part } = next;
    const targetCount = record.parts.reduce((count, entry) => count + entry.cueIds.length, 0);
    showTranslationError('');
    const copied = await copyPromptPart(record, part, episode.title, savedVideo.title,
      !record.revisionLines && targetCount < translationCues.length);
    if (copied !== false || isRedo || v121) return;
  }
  const request = openRequest;
  const context = translationContext;
  const copyGeneration = copyRequest;
  /** @type {WholePromptTooLongError | undefined} */
  let overflow;
  const video = await updateStudyVideo('translation-error', async (id) => {
    try {
      return await createTranslationExport(id, { episodeId: episode.id, notes, cueIds, revisionCueIds: revisionIds,
        schemaVersion: v121 ? 2 : undefined, promptVersion, maxCues, maxChars, forceNew,
        allowSplit: !v121 || maxCues !== undefined || splitWhole });
    } catch (error) {
      if (!(error instanceof WholePromptTooLongError)) throw error;
      overflow = error;
      return null;
    }
  });
  if (overflow && request === openRequest && context === translationContext && copyGeneration === copyRequest) {
    showTranslationOverflow(overflow, forceNew);
  }
  if (!video || request !== openRequest) return;
  if (context !== translationContext) {
    showTranslationError('Episode or subtitles changed. Check the range and generate a new prompt.');
    return;
  }
  if (copyGeneration !== copyRequest) return;
  const record = video.translationExports?.at(-1);
  if (!record) return;
  const episodeTitle = activeEpisode(video)?.title ?? episode.title;
  translationNotes.value = record.notes;
  if (isRedo || (v121 && record.parts.length > 1)) translationRedo = { record, part: 1 };
  await copyPromptPart(record, 1, episodeTitle, video.title, isSupplement);
}

function syncStudyControls() {
  syncTranscriptControls();
  episodeFields.disabled = !savedVideo?.srt || saving;
  newEpisodeButton.disabled = episodeFields.disabled;
  const hasSrt = Boolean(savedVideo?.srt);
  element('step-episode-locked').hidden = hasSrt;
  element('step-episode-body').hidden = !hasSrt;
  const canTranslate = translationCues.length > 0;
  element('step-translate-locked').hidden = canTranslate;
  element('step-translate-body').hidden = !canTranslate;
  videoTitle.disabled = saving;
  /** @type {HTMLButtonElement} */ (element('video-title-form').querySelector('button')).disabled = saving;
  for (const button of element('episode-list').querySelectorAll('button')) button.disabled = saving;
  syncTranslationControls();
  syncEpisodeExport();
}

/** @param {NonNullable<Video['srt']>} srt */
function subtitleSummary(srt) {
  return `${srt.fileName} · v${srt.version} · ${srt.cueCount} lines · ${formatTime(srt.durationMs)}`;
}

function syncTranscriptControls() {
  const videoNeedsSubtitles = Boolean(savedVideo && !savedVideo.srt);
  const needsPermission = transcriptState === 'permission' || transcriptState === 'requesting';
  grantYouTubeSubtitles.hidden = !videoNeedsSubtitles || !needsPermission;
  grantYouTubeSubtitles.disabled = transcriptState === 'requesting';
  fetchYouTubeSubtitles.hidden = !videoNeedsSubtitles || needsPermission;
  fetchYouTubeSubtitles.disabled = !videoNeedsSubtitles || transcriptState !== 'failed';
  fetchYouTubeSubtitles.textContent = transcriptState === 'failed' ? 'Retry' : 'Fetch English subtitles';
}

function renderTranscriptStatus() {
  const srt = savedVideo?.srt;
  const messages = {
    idle: 'No English subtitles loaded yet.',
    checking: 'Checking YouTube subtitle permission…',
    permission: YOUTUBE_TRANSCRIPT_PERMISSION_MESSAGE,
    requesting: 'Waiting for YouTube subtitle permission…',
    fetching: 'Fetching English subtitles from YouTube…',
    failed: 'Could not fetch English subtitles.',
  };
  write('srt-status', srt ? subtitleSummary(srt)
    : savedVideo ? messages[transcriptState] : 'Loading video data…');
}

/** @param {typeof transcriptState} state @param {string} [error] */
function showTranscriptState(state, error = '') {
  transcriptState = state;
  renderTranscriptStatus();
  syncTranscriptControls();
  showInlineError('srt-error', error);
}

/** @param {boolean} [preserveEpisodeEditor] @param {Element | null} [focusedBeforeSave] */
function renderSavedVideo(preserveEpisodeEditor = false, focusedBeforeSave = null) {
  const srt = savedVideo?.srt;
  renderTranscriptStatus();
  if (!preserveEpisodeEditor) {
    const options = (srt?.cues ?? []).map((cue) => new Option(
      `${cue.id} · ${formatTime(cue.startMs)} · ${cue.text.replace(/\s+/g, ' ').trim().slice(0, 85)}`, cue.id,
    ));
    episodeStart.replaceChildren(...options);
    episodeEnd.replaceChildren(...options.map((option) => option.cloneNode(true)));
  }
  const active = activeEpisode();
  element('episode-list').replaceChildren(...(savedVideo?.episodes ?? []).map((episode) => {
    const details = episode.srtVersion === srt?.version
      ? `${formatTime(episode.startMs)} → ${formatTime(episode.endMs)}` : 'Reselect range';
    const { item, button } = choiceButton(episode.title, details, episode === active);
    button.addEventListener('click', () => {
      if (episode.id === savedVideo?.activeEpisodeId) editEpisode(episode);
      else void updateStudyVideo('episode-error', (id) => selectEpisode(id, episode.id));
    });
    return item;
  }));
  if (!preserveEpisodeEditor) editEpisode(active);
  const cues = getEpisodeCues(srt, active);
  renderTranslationCard(active, cues);
  renderCueList(active, cues);
  learning.setContext(savedVideo, active, cues);
  renderEpisodeCharacters();
  renderEpisodeQuality(active, cues);
  renderStudySteps(active, cues.length, focusedBeforeSave);
  syncStudyControls();
}

/** @param {number} request @param {string} [id] */
async function loadLibrary(request, id) {
  try {
    let openError = '';
    let video = id ? await upsertVideo(`https://www.youtube.com/watch?v=${id}`).catch((error) => {
      openError = error instanceof Error ? error.message : 'Could not save video. Please try again.';
      return null;
    }) : null;
    if (request !== openRequest) return;
    if (video?.srt && video.episodes.length === 0 && requestedVideoId === video.videoId) {
      const isCurrent = () => request === openRequest && requestedVideoId === video.videoId;
      try {
        video = await saveDefaultYouTubeEpisode(video, isCurrent);
      } catch (error) {
        if (isCurrent()) showInlineError('episode-error', error instanceof Error ? error.message : 'Could not create default episode.');
        video = await getVideo(video.videoId).catch(() => null) ?? video;
      }
      if (request !== openRequest) return;
    }
    const videos = await listVideos();
    if (request !== openRequest) return;
    libraryVideos = videos;
    savedVideo = video;
    renderLibrary();
    if (video) {
      element('video-title-form').hidden = false;
      videoTitle.value = video.title;
      renderSavedVideo();
      if (video.title === video.videoId) {
        if (embeddedVideoTitle) void savePlayerTitle(video.videoId, embeddedVideoTitle);
        else if (globalThis.chrome?.runtime?.id) void tryMetadataFallback(video.videoId, request);
      }
      if (!video.srt && requestedVideoId === video.videoId) void autoImportYouTubeSubtitles(video.videoId);
    }
    if (openError) {
      write('srt-status', 'Could not read saved data.');
      showInlineError('library-error', openError);
    }
  } catch {
    if (request !== openRequest) return;
    if (id) write('srt-status', 'Could not read saved data.');
    showInlineError('library-error', 'Could not load video library. Reopen the video to retry.');
  }
}

/** @param {string} id @param {string} title */
async function savePlayerTitle(id, title) {
  if (savedVideo?.videoId !== id || savedVideo.title !== id) return;
  const request = openRequest;
  const isCurrent = () => request === openRequest && requestedVideoId === id;
  try {
    const savedTitle = await backfillVideoTitle(id, title, isCurrent);
    if (!isCurrent() || savedVideo?.title !== id || !savedTitle || savedTitle === id) return;
    // Keep any draft or study data changed while the title was in flight.
    savedVideo = { ...savedVideo, title: savedTitle };
    if (videoTitle.value === id) videoTitle.value = savedTitle;
    libraryVideos = libraryVideos.map((entry) => entry.videoId === id ? { ...entry, title: savedTitle } : entry);
    renderLibrary();
  } catch {
    // A metadata failure must not interrupt the current study session.
  }
}

/** @param {string} id @param {number} request */
async function tryMetadataFallback(id, request) {
  const needsTitle = () => request === openRequest && savedVideo?.videoId === id
    && savedVideo.title === id && !embeddedVideoTitle;
  // Give the existing iframe a chance to provide the title before making a request.
  await new Promise((resolve) => setTimeout(resolve, 1000));
  if (!needsTitle()) return;
  const title = await fetchYouTubeVideoTitle(id).catch(() => '');
  if (title && needsTitle()) await savePlayerTitle(id, title);
}

/** @param {Video} video @param {() => boolean} isCurrent */
async function saveDefaultYouTubeEpisode(video, isCurrent) {
  const { srt } = video;
  if (!srt?.cues.length || video.episodes.length > 0) return video;
  const { cues } = srt;
  const saved = await saveEpisode(video.videoId, {
    title: FULL_VIDEO_EPISODE_TITLE, startCueId: cues[0].id, endCueId: cues[cues.length - 1].id,
    srtVersion: srt.version,
  }, { onlyIfNoEpisodes: true, isCurrent });
  if (!isCurrent() || saved.episodes.length === 0 || saved.studyProgress) return saved;
  return saveStudyProgress(video.videoId, { mode: 'understand' }, { onlyIfMissing: true, isCurrent });
}

/** @param {string} id @param {{requestPermission?: boolean}} [options] */
async function autoImportYouTubeSubtitles(id, { requestPermission = false } = {}) {
  if (savedVideo?.videoId !== id || savedVideo.srt
    || ['checking', 'requesting', 'fetching'].includes(transcriptState)) return;
  const request = openRequest;
  const isCurrent = () => request === openRequest && requestedVideoId === id;
  const focusedBeforeSave = document.activeElement;
  try {
    showTranscriptState(requestPermission ? 'requesting' : 'checking');
    const chrome = globalThis.chrome;
    const hasPermission = await (requestPermission
      ? requestYouTubeTranscriptPermission(chrome) : hasYouTubeTranscriptPermission(chrome));
    if (!isCurrent()) return;
    if (!hasPermission) {
      showTranscriptState('permission', requestPermission
        ? 'YouTube subtitle permission was not granted. You can still watch and grant permission later.' : '');
      return;
    }

    showTranscriptState('fetching');
    const result = await fetchYouTubeEnglishTranscript(id, { chrome, isCurrent });
    if (!isCurrent()) return;
    if (!result.ok) {
      if (result.code === 'permission-required') showTranscriptState('permission');
      else showTranscriptState('failed', result.message);
      return;
    }
    let video = await saveVideoSrt(id, result.parsed, {
      fileName: result.fileName, title: result.title, onlyIfMissing: true, isCurrent,
    });
    if (!isCurrent()) return;
    let episodeError = '';
    try {
      video = await saveDefaultYouTubeEpisode(video, isCurrent);
    } catch (error) {
      episodeError = error instanceof Error ? error.message : 'Could not create default episode. Select a range and save.';
      video = await getVideo(id).catch(() => null) ?? video;
    }
    if (!isCurrent()) return;
    showTranscriptState('idle');
    if (videoTitle.value === savedVideo?.title) videoTitle.value = video.title;
    applySavedVideoUpdate(video, 'srt-error', focusedBeforeSave);
    if (episodeError && !getEpisodeCues(video.srt, activeEpisode(video)).length) {
      showInlineError('episode-error', episodeError);
    }
  } catch (error) {
    if (!isCurrent()) return;
    showTranscriptState(requestPermission && transcriptState === 'requesting' ? 'permission' : 'failed',
      error instanceof Error ? error.message : 'Could not fetch English subtitles. Please try again.');
  }
}

/**
 * @param {Video} video
 * @param {string} errorId
 * @param {Element | null} focusedBeforeSave
 */
function applySavedVideoUpdate(video, errorId, focusedBeforeSave) {
  const preserveEpisodeEditor = ['library-error', 'translation-error', 'video-translation-notes-error'].includes(errorId)
    && savedVideo?.srt?.version === video.srt?.version && savedVideo?.activeEpisodeId === video.activeEpisodeId;
  savedVideo = video;
  const offset = libraryVideos.findIndex(({ videoId }) => videoId === video.videoId);
  if (offset >= 0) libraryVideos[offset] = video;
  renderLibrary();
  if (errorId === 'library-error') videoTitle.value = video.title;
  renderSavedVideo(preserveEpisodeEditor, focusedBeforeSave);
}

/**
 * @param {string} errorId
 * @param {(id: string, isCurrent: () => boolean) => Promise<Video | null>} writeVideo
 */
async function updateStudyVideo(errorId, writeVideo) {
  if (!savedVideo || saving) return;
  const request = openRequest;
  const isCurrent = () => request === openRequest;
  const id = savedVideo.videoId;
  // Disabling the save controls can blur the button before the write finishes.
  const focusedBeforeSave = document.activeElement;
  saving = true;
  syncStudyControls();
  if (errorId === 'translation-error') showTranslationError('');
  else showInlineError(errorId, '');
  try {
    const video = await writeVideo(id, isCurrent);
    if (!isCurrent() || !video) return;
    applySavedVideoUpdate(video, errorId, focusedBeforeSave);
    return video;
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Could not save. Please try again.';
    if (!isCurrent()) {
      console.error('Library save failed after switching video:', error);
    } else if (['translation-error', 'character-error', 'backup-error'].includes(errorId)) {
      const latest = await getVideo(id).catch(() => null);
      if (isCurrent()) {
        if (latest) applySavedVideoUpdate(latest, errorId, focusedBeforeSave);
        if (errorId === 'translation-error') showTranslationError(message);
        else showInlineError(errorId, message);
      }
    } else {
      showInlineError(errorId, message);
    }
  } finally {
    if (isCurrent()) {
      saving = false;
      syncStudyControls();
    }
  }
}

/** @param {string} videoId */
function notifyStudyTabState(videoId) {
  try {
    void globalThis.chrome?.runtime?.sendMessage?.({
      type: 'elis:register-study-tab',
      videoId,
      pageUrl: location.href,
      lastVisibleAt,
    })?.catch?.(() => {});
  } catch {
    // Ignore missing extension runtime in standalone test fixtures.
  }
}

/** @param {string} id @param {string} source @param {boolean} [privacy] */
export async function openVideo(id, source, privacy = false) {
  if (source === 'library' || !requestedVideoId) setLibraryOpen(false);
  if (source === 'library' && id === requestedVideoId && savedVideo && !privacy
    && !reportedAnotherVideo && element('player-error-box').hidden) return;
  const request = ++openRequest;
  player.destroy();
  learning.resetPlayback();
  frameControls.reset();
  requestedVideoId = id;
  embeddedVideoTitle = '';
  launchSource = source;
  markIfVisible(false);
  const nextUrl = new URL(location.href);
  nextUrl.search = new URLSearchParams({ v: id, source }).toString();
  history.replaceState(null, '', nextUrl);
  notifyStudyTabState(id);
  privacyEnhanced = privacy;
  reportedVideoId = '';
  reportedAnotherVideo = false;
  showStatus(playerStatus, 'Connecting to YouTube player…');
  element('player-error-box').hidden = true;
  original.hidden = true;
  original.removeAttribute('href');
  element('retry-privacy').hidden = true;
  write('video-id', id);
  renderTransport();

  emptyGuide.hidden = true;
  playerEmbed.hidden = false;
  element('video-title-form').hidden = true;
  savedVideo = null;
  saving = false;
  transcriptState = 'idle';
  showInlineError('library-error', '');
  showInlineError('srt-error', '');
  renderLibrary();
  renderSavedVideo();
  const libraryReady = loadLibrary(request, id);
  const dnr = await ensureEmbedRefererRules();
  if (request === openRequest) {
    record({ type: 'dnr-status', status: dnr.status, ...(dnr.error ? { error: dnr.error } : {}) });
    openedAt = performance.now();
    player.open(id, { privacyEnhanced: privacy });
    record({ type: 'open' });
  }
  await libraryReady;
}

/** @param {Extract<import('./video/player.js').PlayerEvent, {type: 'error'}>} event */
function showPlayerError(event) {
  const error = classifyPlayerError(event.code);
  const message = event.reason === 'handshake-timeout'
    ? 'Study page did not receive a ready signal. Check your connection and DevTools Console/Network. '
      + 'If YouTube shows error 153 without onError, this is a Referer integration error.'
    : error.message;
  showStatus(playerStatus, 'Player reported an error.', 'error');
  write('player-error', [event.code === null ? null : `Code ${event.code}.`, message, event.detail].filter(Boolean).join(' '));
  element('player-error-box').hidden = false;
  original.href = `https://www.youtube.com/watch?v=${requestedVideoId}`;
  original.hidden = false;
  element('retry-privacy').hidden = privacyEnhanced || (event.code !== 153 && event.reason !== 'handshake-timeout');
  record({ type: 'player-error', code: event.code, kind: error.kind, reason: event.reason,
    detail: event.detail, waitMs: Math.round(performance.now() - openedAt) });
}

/** @param {import('./video/player.js').PlayerEvent} event */
function onPlayerEvent(event) {
  if (event.type === 'ready') {
    const waitMs = Math.round(performance.now() - openedAt);
    showStatus(playerStatus, 'Player ready.', 'success');
    record({ type: 'ready', waitMs });
  } else if (event.type === 'error') {
    showPlayerError(event);
  } else if (event.type === 'autoplayBlocked') {
    showStatus(playerStatus, 'Click play inside the YouTube player.', 'warning');
    record({ type: 'autoplay-blocked' });
  } else if (event.type === 'telemetry' && !event.isAd) {
    validatePlaybackVideo(event);
    if (event.videoId === requestedVideoId && event.videoTitle && event.videoTitle !== embeddedVideoTitle) {
      embeddedVideoTitle = event.videoTitle;
      void savePlayerTitle(event.videoId, event.videoTitle);
    }
  }
  const matchesVideo = !reportedAnotherVideo
    && (event.type !== 'telemetry' || event.videoId === requestedVideoId)
    && (event.type !== 'playbackRate' || !event.videoId || event.videoId === requestedVideoId);
  const videoConfirmed = !reportedAnotherVideo && (
    event.type === 'telemetry'
      ? event.videoId === requestedVideoId
      : Boolean(reportedVideoId) && reportedVideoId === requestedVideoId
  );
  learning.observe(event, matchesVideo, videoConfirmed);
  renderTransport();
}

/** @param {Extract<import('./video/player.js').PlayerEvent, {type: 'telemetry'}>} event */
function validatePlaybackVideo(event) {
  if (event.videoId && event.videoId !== reportedVideoId) {
    reportedVideoId = event.videoId;
    record({ type: 'reported-video', reportedVideoId });
  }
  if (event.videoId && event.videoId !== requestedVideoId && !reportedAnotherVideo) {
    reportedAnotherVideo = true;
    notifyStudyTabState('');
    record({ type: 'different-video', reportedVideoId: event.videoId });
    write('video-id', event.videoId);
    showStatus(playerStatus, 'YouTube switched to another video.', 'warning');
  }
}

libraryToggle.addEventListener('click', () => setLibraryOpen(libraryPanel.hidden));
element('video-title-form').addEventListener('submit', (event) => {
  event.preventDefault();
  void updateStudyVideo('library-error', (id) => renameVideo(id, videoTitle.value));
});
grantYouTubeSubtitles.addEventListener('click', () => {
  void autoImportYouTubeSubtitles(requestedVideoId, { requestPermission: true });
});
fetchYouTubeSubtitles.addEventListener('click', () => {
  void autoImportYouTubeSubtitles(requestedVideoId);
});
newEpisodeButton.addEventListener('click', () => {
  editEpisode(undefined);
  episodeTitle.focus();
});
episodeStart.addEventListener('change', renderEpisodePreview);
episodeEnd.addEventListener('change', renderEpisodePreview);
element('episode-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const title = episodeTitle.value;
  const startCueId = episodeStart.value;
  const endCueId = episodeEnd.value;
  const id = editEpisodeId || undefined;
  void updateStudyVideo('episode-error', (videoId) => saveEpisode(videoId, {
    id, title, startCueId, endCueId, srtVersion: savedVideo?.srt?.version,
  }));
});
videoTranslationNotes.addEventListener('input', () => {
  showInlineError('video-translation-notes-error', '');
  clearTranslationStatus(videoTranslationNotesStatus);
  syncTranslationControls();
});
translationNotes.addEventListener('input', clearTranslationOverflow);
element('video-translation-notes-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  if (saveVideoTranslationNotesButton.disabled) return;
  const notes = videoTranslationNotes.value;
  const video = await updateStudyVideo('video-translation-notes-error', (id) => saveVideoTranslationNotes(id, notes));
  if (!video) return;
  videoTranslationNotes.value = video.translationNotes ?? '';
  clearCopiedTranslationPrompt();
  videoTranslationNotesStatus.hidden = false;
  showStatus(videoTranslationNotesStatus, video.translationNotes ? 'Saved video notes.' : 'Cleared video notes.', 'success');
  syncTranslationControls();
});
for (const field of [translationMode, translationPreset, translationCustomCount, translationCharLimit]) {
  field.addEventListener('change', () => {
    clearCopiedTranslationPrompt(field !== translationMode);
    syncTranslationControls();
  });
}
for (const format of /** @type {const} */ (['srt', 'ass', 'json'])) {
  button(format === 'json' ? 'export-backup' : `export-${format}`).addEventListener('click', () => exportEpisode(format));
}
element('restore-backup-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!savedVideo || saving) return;
  const request = openRequest;
  const file = /** @type {HTMLInputElement} */ (element('restore-backup-file'));
  const text = textarea('restore-backup-text');
  const selected = file.files?.[0];
  const status = element('backup-status');
  status.hidden = true;
  showInlineError('backup-error', '');
  try {
    if (selected && selected.size > MAX_BACKUP_BYTES) throw new Error('Backup file exceeds 20 MB.');
    const raw = text.value.trim() || (selected ? await selected.text() : '');
    if (request !== openRequest || !savedVideo || saving) return;
    const backup = parseEpisodeBackup(raw);
    const overwrite = /** @type {HTMLInputElement} */ (element('restore-backup-overwrite')).checked;
    const expectedUpdatedAt = savedVideo.translations?.[backup.episode.id]?.updatedAt ?? 0;
    const video = await updateStudyVideo('backup-error', (id) => restoreEpisodeBackup(id, raw, { overwrite, expectedUpdatedAt }));
    if (!video || request !== openRequest) return;
    text.value = '';
    file.value = '';
    /** @type {HTMLInputElement} */ (element('restore-backup-overwrite')).checked = false;
    status.hidden = false;
    showStatus(status, 'Episode restored.', 'success');
  } catch (error) {
    if (request === openRequest) showInlineError('backup-error', error instanceof Error ? error.message : 'Could not restore episode.');
  }
});
copyTranslationPrompt.addEventListener('click', () => { void exportTranslationPrompt(); });
button('rebuild-translation-prompt').addEventListener('click', () => { void exportTranslationPrompt({ forceNew: true }); });
splitTranslationPrompt.addEventListener('click', () => {
  if (!splitTranslationPrompt.disabled && translationOverflow) {
    void exportTranslationPrompt({ forceNew: translationOverflow.forceNew, splitWhole: true });
  }
});
increaseTranslationLimit.addEventListener('click', () => {
  if (increaseTranslationLimit.disabled || !translationOverflow?.higherLimit) return;
  const { forceNew, higherLimit } = translationOverflow;
  translationCharLimit.value = String(higherLimit);
  clearCopiedTranslationPrompt(true);
  void exportTranslationPrompt({ forceNew });
});
translationJson.addEventListener('input', () => {
  clearTranslationPreview();
  showTranslationError('');
  clearTranslationStatus(translationSaveStatus);
  syncTranslationControls();
});
element('translation-import-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const episode = activeEpisode();
  if (!episode || validateTranslation.disabled) return;
  clearTranslationPreview();
  clearTranslationStatus(translationSaveStatus);
  const rawText = translationJson.value;
  let result = inspectTranslationImport({ rawText, video: savedVideo, episodeId: episode.id });
  if (result.ok ? result.exportRecord.revisionLines || result.exportRecord.schemaVersion === 2 : result.missingExport) {
    const context = translationContext;
    const latest = await updateStudyVideo('translation-error', (id) => getVideo(id));
    if (!latest || context !== translationContext || rawText !== translationJson.value) return;
    result = inspectTranslationImport({ rawText, video: latest, episodeId: episode.id });
  }
  if (result.ok) {
    showTranslationError('');
    renderTranslationPreview(result, rawText);
    if (!result.hasChanges) advanceTranslationRedo(result);
  } else {
    showTranslationError(result.message, result.sampleJson);
  }
  syncTranslationControls();
});
confirmOverwrite.addEventListener('change', syncTranslationControls);
saveTranslation.addEventListener('click', async () => {
  if (!savedVideo || saving || !translationInspection || saveTranslation.disabled) return;
  const inspection = translationInspection;
  const { exportRecord, rawText, conflicts } = inspection;
  if (rawText !== translationJson.value) {
    syncTranslationControls();
    showTranslationError('JSON changed. Validate again before saving.');
    return;
  }
  const allowOverwrite = confirmOverwrite.checked;
  const request = openRequest;
  const context = translationContext;
  clearTranslationStatus(translationSaveStatus);
  const video = await updateStudyVideo('translation-error', (id) => saveEpisodeTranslations(id, {
    rawText, episodeId: exportRecord.episodeId, allowOverwrite, expectedSrtVersion: exportRecord.srtVersion,
    reviewedConflicts: conflicts, reviewedCharacterConflicts: inspection.characterConflicts,
  }));
  if (!video || request !== openRequest || context !== translationContext) return;
  advanceTranslationRedo(inspection);
  clearTranslationPreview();
  syncTranslationControls();
  translationSaveStatus.hidden = false;
  showStatus(translationSaveStatus, 'Translation saved.', 'success');
});
element('retry-privacy').addEventListener('click', () => {
  void openVideo(requestedVideoId, launchSource, true);
});
original.addEventListener('click', () => record({ type: 'open-original', url: original.href }));
element('copy-log').addEventListener('click', async () => {
  const status = element('copy-status');
  try {
    await navigator.clipboard.writeText(logOutput.value);
    showStatus(status, 'Copied JSON log.', 'success');
  } catch {
    logOutput.focus();
    logOutput.select();
    showStatus(status, 'Press Ctrl+C to copy the selected log.', 'warning');
  }
});

function markVisible(notify = true) {
  lastVisibleAt = Date.now();
  if (notify && requestedVideoId) notifyStudyTabState(reportedAnotherVideo ? '' : requestedVideoId);
}

function markIfVisible(notify = true) {
  if (!document.hidden) markVisible(notify);
}

markIfVisible();
document.addEventListener('visibilitychange', () => markIfVisible());
window.addEventListener('focus', () => markVisible());
window.addEventListener('pagehide', (event) => {
  if (event.persisted) return;
  try {
    void globalThis.chrome?.runtime?.sendMessage?.({ type: 'elis:unregister-study-tab' })?.catch?.(() => {});
  } catch {
    // Ignore missing extension runtime in standalone test fixtures.
  }
});
globalThis.chrome?.runtime?.onMessage?.addListener((message, _sender, sendResponse) => {
  if (message?.type === 'elis:get-study-state') {
    sendResponse({ videoId: reportedAnotherVideo ? '' : requestedVideoId, lastVisibleAt });
  }
});

const query = new URLSearchParams(location.search);
const launchId = query.get('v');
if (launchId !== null && launchId.trim()) {
  const video = parseVideoInput(launchId);
  if (video.ok) {
    const source = query.get('source');
    void openVideo(video.videoId, source === 'icon' || source === 'popup' ? source : 'url');
  } else {
    notifyStudyTabState('');
    void loadLibrary(openRequest);
    showStatus(playerStatus, `${EMPTY_STUDY_MESSAGE} (${video.message})`, 'warning');
    record({ type: 'invalid-link', message: video.message });
  }
} else {
  notifyStudyTabState('');
  void loadLibrary(openRequest);
  showStatus(playerStatus, EMPTY_STUDY_MESSAGE);
}
