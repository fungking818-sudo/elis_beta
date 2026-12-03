// @ts-check

import { ensureEmbedRefererRules } from './extension/embed-referer.js';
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
const player = new YouTubePlayer(element('player'), onPlayerEvent);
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
  write('position', displayTime(toMilliseconds(player.currentTime)));
  write('duration', displayTime(toMilliseconds(player.duration)));
  write('transport-state', stateLabels.get(player.playerState ?? NaN) ?? '—');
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
  player.destroy();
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
  showStatus(captionsStatus, '');
  element('player-error-box').hidden = true;
  original.hidden = true;
  original.removeAttribute('href');
  element('retry-privacy').hidden = true;
  write('video-id', id);
  renderTransport();

  const dnr = await ensureEmbedRefererRules();
  if (request !== openRequest) return;

  record({ type: 'dnr-status', status: dnr.status, ...(dnr.error ? { error: dnr.error } : {}) });
  openedAt = performance.now();
  player.open(id, { privacyEnhanced: privacy });
  record({ type: 'open' });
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
    showStatus(playerStatus, `${EMPTY_STUDY_MESSAGE} (${video.message})`, 'warning');
    record({ type: 'invalid-link', message: video.message });
  }
} else {
  notifyStudyTabState('');
  showStatus(playerStatus, EMPTY_STUDY_MESSAGE);
}
