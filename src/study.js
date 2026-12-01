// @ts-check

import { ensureEmbedRefererRules } from './extension/embed-referer.js';
import { classifyPlayerError } from './video/errors.js';
import { SegmentPlayback } from './video/playback.js';
import { YouTubePlayer } from './video/player.js';
import { formatTime, validateRanges } from './video/time.js';
import { parseVideoInput } from './video/url.js';

const PAUSE_CONFIRMATION_TIMEOUT_MS = 4000;
const SEEK_CONFIRMATION_TIMEOUT_MS = 10000;
const EMPTY_STUDY_MESSAGE = 'Mở popup Elis để nạp video';

/** @param {string} id */
function element(id) {
  const found = document.getElementById(id);
  if (!found) throw new Error(`Thiếu thành phần giao diện #${id}.`);
  return found;
}

const original = /** @type {HTMLAnchorElement} */ (element('open-original'));
const toggle = /** @type {HTMLButtonElement} */ (element('toggle-play'));
const hardsubs = /** @type {HTMLInputElement} */ (element('mark-hardsubs'));
const logOutput = /** @type {HTMLTextAreaElement} */ (element('log-output'));
const playerStatus = element('player-status');
const captionsStatus = element('captions-status');
const playback = new SegmentPlayback();
const player = new YouTubePlayer(element('player'), onPlayerEvent);
const readyControls = ['play-episode', 'play-sentence', 'hide-captions'].map(
  (id) => /** @type {HTMLButtonElement} */ (element(id)),
);
const timeFields = ['episode-start', 'episode-end', 'sentence-start', 'sentence-end'].map(
  (id) => /** @type {HTMLInputElement} */ (element(id)),
);
const measurementIds = ['target-range', 'actual-start', 'actual-pause', 'actual-resume', 'stop-trigger', 'actual-stop', 'start-wait'];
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
/** @type {number | null} */
let pauseConfirmation = null;
/** @type {number | null} */
let seekConfirmation = null;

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

/** @param {{field: string, message: string} | null} issue @param {boolean} [focus] */
function showRangeError(issue, focus = false) {
  const output = element('range-error');
  output.textContent = issue?.message ?? '';
  output.hidden = issue === null;
  for (const field of timeFields) {
    if (field.id === issue?.field) {
      field.setAttribute('aria-invalid', 'true');
      if (focus) field.focus();
    } else {
      field.removeAttribute('aria-invalid');
    }
  }
}

function renderTransport() {
  const ready = player.ready && !reportedAnotherVideo;
  const moving = player.playerState === 1 || player.playerState === 3;
  for (const button of readyControls) button.disabled = !ready;
  toggle.disabled = !ready || playback.transportLocked || playback.range === null;
  toggle.textContent = moving ? 'Tạm dừng' : 'Tiếp tục';
  write('position', displayTime(toMilliseconds(player.currentTime)));
  write('duration', displayTime(toMilliseconds(player.duration)));
  write('transport-state', stateLabels.get(player.playerState ?? NaN) ?? '—');
}

function clearPauseConfirmation() {
  if (pauseConfirmation === null) return;
  window.clearTimeout(pauseConfirmation);
  pauseConfirmation = null;
}

function clearSeekConfirmation() {
  if (seekConfirmation === null) return;
  window.clearTimeout(seekConfirmation);
  seekConfirmation = null;
}

/** @param {string} reason */
function cancelPlayback(reason) {
  clearPauseConfirmation();
  clearSeekConfirmation();
  const cancelled = playback.cancel(reason);
  if (cancelled) record(cancelled);
}

/** @param {string} videoId */
function notifyStudyTabState(videoId) {
  try {
    void globalThis.chrome?.runtime?.sendMessage?.({
      type: 'elis:register-study-tab',
      videoId,
      lastVisibleAt,
    })?.catch?.(() => {});
  } catch {
    // Ignore missing extension runtime in standalone test fixtures.
  }
}

/** @param {string} id @param {string} source @param {boolean} [privacy] */
export async function openVideo(id, source, privacy = false) {
  const request = ++openRequest;
  cancelPlayback('video-changed');
  player.destroy();
  if (requestedVideoId !== id) hardsubs.checked = false;
  requestedVideoId = id;
  launchSource = source;
  markIfVisible(false);
  notifyStudyTabState(id);
  const nextUrl = new URL(location.href);
  nextUrl.search = new URLSearchParams({ v: id, source }).toString();
  history.replaceState(null, '', nextUrl);
  privacyEnhanced = privacy;
  reportedVideoId = '';
  reportedAnotherVideo = false;
  showStatus(playerStatus, 'Đang kết nối với trình phát YouTube…');
  showStatus(captionsStatus, 'Nếu còn phụ đề gốc, hãy tắt CC trong trình phát trước khi nghe chép.');
  element('player-error-box').hidden = true;
  original.hidden = true;
  original.removeAttribute('href');
  element('retry-privacy').hidden = true;
  hardsubs.disabled = false;
  element('hardsubs-warning').hidden = !hardsubs.checked;
  write('video-id', id);
  for (const measure of [...measurementIds, 'iframe-wait']) write(measure, '—');
  showRangeError(null);
  renderTransport();

  const dnr = await ensureEmbedRefererRules();
  if (request !== openRequest) return;

  record({ type: 'dnr-status', status: dnr.status, ...(dnr.error ? { error: dnr.error } : {}) });
  openedAt = performance.now();
  player.open(id, { privacyEnhanced: privacy });
  record({ type: 'open' });
}

/** @param {import('./video/playback.js').SegmentKind} kind */
function playRange(kind) {
  if (!player.ready || reportedAnotherVideo) return;
  const [episodeStart, episodeEnd, sentenceStart, sentenceEnd] = timeFields;
  const result = validateRanges(
    { start: episodeStart.value, end: episodeEnd.value },
    { start: sentenceStart.value, end: sentenceEnd.value },
    toMilliseconds(player.duration),
  );
  if (!result.ok) {
    showRangeError(result, true);
    record({ type: 'invalid-range', field: result.field, message: result.message });
    return;
  }

  showRangeError(null);
  const range = result.ranges[kind];
  const pauseBeforeSeek = player.playerState === 1 || player.playerState === 3;
  clearPauseConfirmation();
  clearSeekConfirmation();
  const { events } = playback.begin(kind, range, toMilliseconds(player.currentTime), performance.now(), pauseBeforeSeek);
  for (const event of events) record(event);
  for (const measure of measurementIds) write(measure, '—');
  write('target-range', `${kind === 'episode' ? 'Tập' : 'Câu'} ${formatTime(range.startMs)} → ${formatTime(range.endMs)}`);
  if (pauseBeforeSeek) {
    pauseForPlayback('Đang tạm dừng đoạn đang phát để chuyển mốc…');
  } else {
    seekAndPlay(range.startMs);
  }
  renderTransport();
}

/** @param {string} status */
function pauseForPlayback(status) {
  if (!player.pause()) {
    showCommandFailure();
    return;
  }
  showStatus(playerStatus, status);
  const token = playback.playbackToken;
  // The pause command has already been sent. This only handles a missing acknowledgment.
  pauseConfirmation = window.setTimeout(() => {
    if (token !== playback.playbackToken || !playback.transportLocked) return;
    cancelPlayback('pause-confirmation-timeout');
    showStatus(playerStatus, 'YouTube chưa xác nhận tạm dừng. Hãy thử phát lại đoạn hoặc nạp lại video.', 'warning');
    renderTransport();
  }, PAUSE_CONFIRMATION_TIMEOUT_MS);
}

/** @param {number} startMs */
function seekAndPlay(startMs) {
  showStatus(playerStatus, 'Đang tua và chờ trình phát báo vị trí bắt đầu…');
  if (!player.playSegment(startMs / 1000)) {
    showCommandFailure();
    return;
  }

  const token = playback.playbackToken;
  // Only watch for the start confirmation. Segment stops follow content-time samples.
  const confirmation = window.setTimeout(() => {
    if (seekConfirmation !== confirmation || token !== playback.playbackToken) return;
    cancelPlayback('seek-confirmation-timeout');
    showStatus(playerStatus, 'YouTube chưa xác nhận phát sau khi tua. Hãy thử phát lại đoạn hoặc nạp lại video.', 'warning');
    renderTransport();
  }, SEEK_CONFIRMATION_TIMEOUT_MS);
  seekConfirmation = confirmation;
}

function showCommandFailure() {
  cancelPlayback('command-failed');
  showStatus(playerStatus, 'Chưa gửi được lệnh điều khiển. Hãy nạp lại video.', 'error');
}

/** @param {import('./video/playback.js').PlaybackEvent} event */
function applyPlaybackEvent(event) {
  record(event);
  const time = displayTime(event.currentMs ?? null);
  const delta = event.deltaMs === undefined ? '' : ` (${event.deltaMs > 0 ? '+' : ''}${event.deltaMs} ms)`;

  switch (event.type) {
    case 'seek-ready':
      clearPauseConfirmation();
      if (event.startMs !== undefined && event.playbackToken === playback.playbackToken) seekAndPlay(event.startMs);
      break;
    case 'started':
      clearSeekConfirmation();
      write('actual-start', time + delta);
      write('start-wait', `${event.waitMs} ms`);
      showStatus(playerStatus, event.kind === 'episode' ? 'Đang phát tập.' : 'Đang phát câu.', 'success');
      break;
    case 'paused':
      clearSeekConfirmation();
      write('actual-pause', time);
      showStatus(playerStatus, 'Đã tạm dừng.', 'success');
      break;
    case 'resumed':
      write('actual-resume', time);
      showStatus(playerStatus, 'Đã tiếp tục.', 'success');
      break;
    case 'stop-requested':
      write('stop-trigger', time + delta);
      if (event.playbackToken === playback.playbackToken) {
        pauseForPlayback('Đã gửi lệnh dừng, đang chờ YouTube xác nhận.');
      }
      break;
    case 'stopped':
      clearPauseConfirmation();
      write('actual-stop', time + delta);
      showStatus(playerStatus, 'Đã tự dừng ở cuối đoạn.', 'success');
      break;
    case 'ended':
      clearSeekConfirmation();
      write('actual-stop', `${time}${delta} · video kết thúc`);
      showStatus(playerStatus, 'Video đã kết thúc.', 'success');
      break;
  }
}

/** @param {Extract<import('./video/player.js').PlayerEvent, {type: 'error'}>} event */
function showPlayerError(event) {
  cancelPlayback('player-error');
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
    write('iframe-wait', `${waitMs} ms`);
    record({ type: 'ready', waitMs });
  } else if (event.type === 'error') {
    showPlayerError(event);
  } else if (event.type === 'autoplayBlocked') {
    showStatus(playerStatus, 'Chrome đã chặn lệnh phát. Bấm phát trong khung YouTube rồi thử lại đoạn.', 'warning');
    record({ type: 'autoplay-blocked' });
  } else if (event.type === 'state') {
    // PAUSED and ENDED can acknowledge a pause without a fresh content-time sample.
    const currentTime = event.playerState === 2 || event.playerState === 0 ? event.currentTime : null;
    observePlayback(toMilliseconds(currentTime), event.playerState, event.isAd);
  } else if (event.type === 'telemetry') {
    if (!event.isAd) validatePlaybackVideo(event);
    observePlayback(toMilliseconds(event.currentTime), event.playerState, event.isAd);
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
    cancelPlayback('different-video');
    record({ type: 'different-video', reportedVideoId: event.videoId });
    write('video-id', event.videoId);
    showStatus(playerStatus, 'YouTube đã chuyển sang video khác. Hãy nạp lại video để đo.', 'warning');
  }
  const durationMs = toMilliseconds(event.duration);
  if (playback.range && durationMs !== null && playback.range.endMs > durationMs) {
    cancelPlayback('outside-duration');
    player.pause();
    showStatus(playerStatus, `Mốc cuối đoạn vượt thời lượng ${formatTime(durationMs)}. Hãy sửa mốc rồi thử lại.`, 'warning');
  }
}

/** @param {number | null} currentMs @param {number | null} state @param {boolean | null} isAd */
function observePlayback(currentMs, state, isAd) {
  const events = playback.observe(playback.playbackToken, { currentMs, state, isAd }, performance.now());
  for (const measurement of events) applyPlaybackEvent(measurement);
}

for (const field of timeFields) field.addEventListener('input', () => showRangeError(null));
element('retry-privacy').addEventListener('click', () => {
  void openVideo(requestedVideoId, launchSource, true);
});
original.addEventListener('click', () => record({ type: 'open-original', url: original.href }));
element('play-episode').addEventListener('click', () => playRange('episode'));
element('play-sentence').addEventListener('click', () => playRange('sentence'));
toggle.addEventListener('click', () => {
  if (toggle.disabled) return;
  const pause = player.playerState === 1 || player.playerState === 3;
  const action = pause ? 'pause' : 'resume';
  if (!(pause ? player.pause() : player.play())) return;
  playback.requestTransport(action);
  record({ type: `${action}-requested`, playbackToken: playback.playbackToken,
    currentMs: toMilliseconds(player.currentTime) });
});
element('hide-captions').addEventListener('click', () => {
  if (!player.hideCaptions()) return;
  showStatus(captionsStatus, 'Đã gửi yêu cầu ẩn CC. Kiểm tra hình ảnh và tắt CC trong trình phát nếu chữ vẫn hiện.', 'success');
  record({ type: 'hide-captions-requested', currentMs: toMilliseconds(player.currentTime) });
});
hardsubs.addEventListener('change', () => {
  element('hardsubs-warning').hidden = !hardsubs.checked;
  record({ type: 'hardsubs-marked', marked: hardsubs.checked, currentMs: toMilliseconds(player.currentTime) });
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
    showStatus(playerStatus, `${EMPTY_STUDY_MESSAGE} (${video.message})`, 'warning');
    record({ type: 'invalid-link', message: video.message });
  }
} else {
  notifyStudyTabState('');
  showStatus(playerStatus, EMPTY_STUDY_MESSAGE);
}
