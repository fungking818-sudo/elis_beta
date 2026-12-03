// @ts-check

import { ensureEmbedRefererRules } from './extension/embed-referer.js';
import { listVideos, renameVideo, saveEpisode, saveVideoSrt, selectEpisode, upsertVideo } from './storage/library.js';
import { getBoundaryPreview, getEpisodeCues } from './subtitles/episodes.js';
import { MAX_SRT_BYTES, parseSrt } from './subtitles/srt.js';
import { classifyPlayerError } from './video/errors.js';
import { YouTubePlayer } from './video/player.js';
import { formatTime } from './video/time.js';
import { parseVideoInput } from './video/url.js';

const EMPTY_STUDY_MESSAGE = 'Mở popup Elis để nạp video';

/** @param {string} id */
function element(id) {
  const found = document.getElementById(id);
  if (!found) throw new Error(`Thiếu thành phần giao diện #${id}.`);
  return found;
}

const original = /** @type {HTMLAnchorElement} */ (element('open-original'));
const captionsButton = /** @type {HTMLButtonElement} */ (element('hide-captions'));
const logOutput = /** @type {HTMLTextAreaElement} */ (element('log-output'));
const playerStatus = element('player-status');
const captionsStatus = element('captions-status');
const playerEmbed = element('player-embed');
const player = new YouTubePlayer(playerEmbed, onPlayerEvent);
const emptyGuide = element('empty-guide');
const srtFile = /** @type {HTMLInputElement} */ (element('srt-file'));
const videoTitle = /** @type {HTMLInputElement} */ (element('video-title'));
const episodeTitle = /** @type {HTMLInputElement} */ (element('episode-title'));
const episodeStart = /** @type {HTMLSelectElement} */ (element('episode-start'));
const episodeEnd = /** @type {HTMLSelectElement} */ (element('episode-end'));
const episodeFields = /** @type {HTMLFieldSetElement} */ (element('episode-fields'));
const newEpisodeButton = /** @type {HTMLButtonElement} */ (element('new-episode'));
const saveEpisodeButton = /** @type {HTMLButtonElement} */ (element('save-episode'));
const stateLabels = new Map([
  [-1, 'Chưa phát'], [0, 'Hết video'], [1, 'Đang phát'], [2, 'Đã tạm dừng'], [3, 'Đang tải'], [5, 'Đã nạp'],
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
/** @typedef {import('./storage/library.js').Video} Video */
/** @typedef {import('./storage/library.js').Episode} Episode */
/** @typedef {import('./subtitles/srt.js').Cue} Cue */
/** @type {Video | null} */
let savedVideo = null;
/** @type {Video[]} */
let libraryVideos = [];
let editEpisodeId = '';
let saving = false;
let canReplayCue = false;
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
  captionsButton.disabled = !player.ready;
  const canReplay = player.ready && !reportedAnotherVideo;
  if (canReplayCue !== canReplay) {
    canReplayCue = canReplay;
    for (const button of element('cue-list').querySelectorAll('button')) button.disabled = !canReplay;
  }
  write('position', displayTime(toMilliseconds(player.currentTime)));
  write('duration', displayTime(toMilliseconds(player.duration)));
  write('transport-state', stateLabels.get(player.playerState ?? NaN) ?? '—');
}

/** @param {string} id @param {string} message */
function showInlineError(id, message) {
  const output = element(id);
  output.textContent = message;
  output.hidden = !message;
  if (id === 'srt-error') {
    if (message) srtFile.setAttribute('aria-invalid', 'true');
    else srtFile.removeAttribute('aria-invalid');
  }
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

function renderLibrary() {
  const list = element('video-library');
  const focusedId = list.contains(document.activeElement)
    ? /** @type {HTMLElement} */ (document.activeElement).dataset.videoId : undefined;
  list.replaceChildren(...libraryVideos.map((video) => {
    const details = [video.title !== video.videoId ? video.videoId : '',
      `${video.srt?.cueCount ?? 0} câu · ${video.episodes.length} tập`].filter(Boolean).join(' · ');
    const { item, button } = choiceButton(video.title, details, video.videoId === requestedVideoId);
    button.dataset.videoId = video.videoId;
    button.addEventListener('click', () => { void openVideo(video.videoId, 'library'); });
    return item;
  }));
  if (focusedId) list.querySelector(`button[data-video-id="${focusedId}"]`)?.focus();
  element('library-empty').hidden = libraryVideos.length > 0;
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
  summary.textContent = `${result.cueCount} câu · ${formatTime(result.startMs)} → ${formatTime(result.endMs)}`;
  preview.replaceChildren(summary, previewBoundary('Đầu tập', result.startCues), previewBoundary('Cuối tập', result.endCues));
}

/** @param {Episode | undefined} episode */
function editEpisode(episode) {
  const cues = savedVideo?.srt?.cues ?? [];
  const stale = episode && episode.srtVersion !== savedVideo?.srt?.version;
  editEpisodeId = episode?.id ?? '';
  const number = episode ? (savedVideo?.episodes.indexOf(episode) ?? 0) + 1 : (savedVideo?.episodes.length ?? 0) + 1;
  episodeTitle.placeholder = `Tập ${number}`;
  episodeTitle.value = episode?.title ?? '';
  episodeStart.value = episode?.startCueId ?? cues[0]?.id ?? '';
  episodeEnd.value = episode?.endCueId ?? cues.at(-1)?.id ?? '';
  const warning = element('episode-stale');
  warning.hidden = !stale;
  warning.textContent = stale
    ? `Mốc tập đã lưu là ${formatTime(episode.startMs)} → ${formatTime(episode.endMs)}. Chọn lại hai câu trong SRT mới và lưu tập.`
    : '';
  renderEpisodePreview();
}

/** @param {Episode | undefined} episode */
function renderCueList(episode) {
  const cues = getEpisodeCues(savedVideo?.srt, episode);
  write('cue-empty', cues.length ? '' : episode ? 'Chọn và lưu lại phạm vi tập để xem các câu.' : 'Lưu một tập để xem các câu.');
  const list = element('cue-list');
  list.replaceChildren(...cues.map((cue) => {
    const item = document.createElement('li');
    item.dataset.cueId = cue.id;
    const row = document.createElement('div');
    row.className = 'row';
    const time = document.createElement('span');
    time.className = 'secondary';
    time.textContent = `${cue.id} · ${cueTime(cue)}`;
    const replay = document.createElement('button');
    replay.type = 'button';
    replay.textContent = 'Nghe lại';
    replay.setAttribute('aria-label', `Nghe lại câu ${cue.index} lúc ${formatTime(cue.startMs)}`);
    replay.disabled = !canReplayCue;
    replay.addEventListener('click', () => {
      if (!reportedAnotherVideo && player.seekTo(cue.startMs / 1000)) player.play();
    });
    row.append(time, replay);
    item.append(row, cueText(cue));
    return item;
  }));
}

function syncStudyControls() {
  srtFile.disabled = !savedVideo || saving;
  episodeFields.disabled = !savedVideo?.srt || saving;
  newEpisodeButton.disabled = episodeFields.disabled;
  videoTitle.disabled = saving;
  /** @type {HTMLButtonElement} */ (element('video-title-form').querySelector('button')).disabled = saving;
  for (const button of element('episode-list').querySelectorAll('button')) button.disabled = saving;
}

function renderSavedVideo() {
  const srt = savedVideo?.srt;
  write('srt-status', srt
    ? `${srt.fileName} · v${srt.version} · ${srt.cueCount} câu · ${formatTime(srt.durationMs)}`
    : savedVideo ? 'Chưa có phụ đề SRT.' : 'Đang đọc dữ liệu video…');
  const options = (srt?.cues ?? []).map((cue) => new Option(
    `${cue.id} · ${formatTime(cue.startMs)} · ${cue.text.replace(/\s+/g, ' ').trim().slice(0, 85)}`, cue.id,
  ));
  episodeStart.replaceChildren(...options);
  episodeEnd.replaceChildren(...options.map((option) => option.cloneNode(true)));
  const active = savedVideo?.episodes.find((episode) => episode.id === savedVideo?.activeEpisodeId);
  element('episode-list').replaceChildren(...(savedVideo?.episodes ?? []).map((episode) => {
    const details = episode.srtVersion === srt?.version
      ? `${formatTime(episode.startMs)} → ${formatTime(episode.endMs)}` : 'Cần chọn lại phạm vi';
    const { item, button } = choiceButton(episode.title, details, episode === active);
    button.addEventListener('click', () => {
      if (episode.id === savedVideo?.activeEpisodeId) editEpisode(episode);
      else void updateStudyVideo('episode-error', (id) => selectEpisode(id, episode.id));
    });
    return item;
  }));
  editEpisode(active);
  renderCueList(active);
  syncStudyControls();
}

/** @param {number} request @param {string} [id] */
async function loadLibrary(request, id) {
  try {
    let openError = '';
    const video = id ? await upsertVideo(`https://www.youtube.com/watch?v=${id}`).catch((error) => {
      openError = error instanceof Error ? error.message : 'Không thể lưu video. Hãy thử lại.';
      return null;
    }) : null;
    if (request !== openRequest) return;
    const videos = await listVideos();
    if (request !== openRequest) return;
    libraryVideos = videos;
    savedVideo = video;
    renderLibrary();
    if (video) {
      element('video-title-form').hidden = false;
      videoTitle.value = video.title;
      renderSavedVideo();
    }
    if (openError) {
      write('srt-status', 'Chưa thể đọc dữ liệu đã lưu.');
      showInlineError('library-error', openError);
    }
  } catch {
    if (request !== openRequest) return;
    if (id) write('srt-status', 'Chưa thể đọc dữ liệu đã lưu.');
    showInlineError('library-error', 'Không thể tải thư viện video. Hãy mở lại video để thử lại.');
  }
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
  saving = true;
  syncStudyControls();
  showInlineError(errorId, '');
  try {
    const video = await writeVideo(id, isCurrent);
    if (!isCurrent() || !video) return;
    savedVideo = video;
    const offset = libraryVideos.findIndex(({ videoId }) => videoId === id);
    if (offset >= 0) libraryVideos[offset] = video;
    renderLibrary();
    if (errorId === 'library-error') videoTitle.value = video.title;
    else renderSavedVideo();
  } catch (error) {
    if (isCurrent()) showInlineError(errorId, error instanceof Error ? error.message : 'Không thể lưu. Hãy thử lại.');
    else console.error('Lỗi lưu thư viện sau khi đổi video:', error);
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
  if (source === 'library' && id === requestedVideoId && savedVideo && !privacy
    && !reportedAnotherVideo && element('player-error-box').hidden) return;
  const request = ++openRequest;
  player.destroy();
  requestedVideoId = id;
  launchSource = source;
  markIfVisible(false);
  const nextUrl = new URL(location.href);
  nextUrl.search = new URLSearchParams({ v: id, source }).toString();
  history.replaceState(null, '', nextUrl);
  notifyStudyTabState(id);
  privacyEnhanced = privacy;
  reportedVideoId = '';
  reportedAnotherVideo = false;
  showStatus(playerStatus, 'Đang kết nối với trình phát YouTube…');
  showStatus(captionsStatus, '');
  element('player-error-box').hidden = true;
  original.hidden = true;
  original.removeAttribute('href');
  element('retry-privacy').hidden = true;
  write('video-id', id);
  renderTransport();

  emptyGuide.hidden = true;
  playerEmbed.hidden = false;
  element('study-tools-for-video').hidden = false;
  element('cue-card').hidden = false;
  element('video-title-form').hidden = true;
  srtFile.value = '';
  savedVideo = null;
  saving = false;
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
    ? 'Trang học chưa nhận được tín hiệu sẵn sàng. Kiểm tra kết nối và Console hoặc Network của Chrome. '
      + 'Nếu khung YouTube hiện mã 153 mà không gửi onError, ghi nhận lỗi tích hợp (Referer) cho Điểm dừng A và giữ T05 ở trạng thái Thiếu bằng chứng.'
    : error.message;
  showStatus(playerStatus, 'Trình phát báo lỗi.', 'error');
  write('player-error', [event.code === null ? null : `Mã ${event.code}.`, message, event.detail].filter(Boolean).join(' '));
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
    showStatus(playerStatus, 'Trình phát đã sẵn sàng.', 'success');
    record({ type: 'ready', waitMs });
  } else if (event.type === 'error') {
    showPlayerError(event);
  } else if (event.type === 'autoplayBlocked') {
    showStatus(playerStatus, 'Hãy bấm phát trong khung YouTube.', 'warning');
    record({ type: 'autoplay-blocked' });
  } else if (event.type === 'telemetry' && !event.isAd) {
    validatePlaybackVideo(event);
  }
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
    showStatus(playerStatus, 'YouTube đã chuyển sang video khác.', 'warning');
  }
}

element('video-title-form').addEventListener('submit', (event) => {
  event.preventDefault();
  void updateStudyVideo('library-error', (id) => renameVideo(id, videoTitle.value));
});
srtFile.addEventListener('change', () => {
  const file = srtFile.files?.[0];
  srtFile.value = '';
  if (!file) return;
  void updateStudyVideo('srt-error', async (id, isCurrent) => {
    if (Number.isFinite(file.size) && file.size > MAX_SRT_BYTES) {
      throw new Error('Tệp SRT vượt quá giới hạn 2 MB. Hãy chọn tệp nhỏ hơn.');
    }
    let bytes;
    try {
      bytes = new Uint8Array(await file.arrayBuffer());
    } catch {
      throw new Error('Không thể đọc tệp SRT. Hãy chọn lại tệp.');
    }
    if (!isCurrent()) return null;
    const parsed = parseSrt(bytes);
    if (!parsed.ok) throw new Error(parsed.message);
    return saveVideoSrt(id, parsed, { fileName: file.name });
  });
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
element('retry-privacy').addEventListener('click', () => {
  void openVideo(requestedVideoId, launchSource, true);
});
original.addEventListener('click', () => record({ type: 'open-original', url: original.href }));
captionsButton.addEventListener('click', () => {
  if (!player.hideCaptions()) return;
  showStatus(captionsStatus, 'Đã gửi lệnh tắt CC.');
  record({ type: 'hide-captions-requested', currentMs: toMilliseconds(player.currentTime) });
});
element('copy-log').addEventListener('click', async () => {
  const status = element('copy-status');
  try {
    await navigator.clipboard.writeText(logOutput.value);
    showStatus(status, 'Đã sao chép nhật ký JSON.', 'success');
  } catch {
    logOutput.focus();
    logOutput.select();
    showStatus(status, 'Nhấn Ctrl+C để sao chép phần nhật ký đã chọn.', 'warning');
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
