// @ts-check

import { isVideoId, normalizeYouTubeTitle } from './url.js';

const YOUTUBE_ORIGIN = 'https://www.youtube.com';
const PRIVACY_ORIGIN = 'https://www.youtube-nocookie.com';
// Elis fullscreens the containing workspace so study controls stay with the video.
const EMBED_OPTIONS = 'enablejsapi=1&playsinline=1&rel=0&cc_load_policy=0&fs=0';
const HANDSHAKE_INTERVAL_MS = 250;
const HANDSHAKE_DEADLINE_MS = 15000;
const PLAYER_STATES = new Set([-1, 0, 1, 2, 3, 5]);
let nextWidgetId = 0;

/**
 * @typedef {{type: 'ready'} | {type: 'autoplayBlocked'}
 *  | {type: 'state', playerState: number, currentTime: number | null, isAd: boolean | null}
 *  | {type: 'playbackRate', playbackRate: number, availablePlaybackRates: number[] | null,
 *     videoId: string | null, isAd: boolean | null}
 *  | {type: 'error', code: number | null, reason: 'youtube' | 'handshake-timeout' | 'playability', detail?: string}
 *  | {type: 'telemetry', currentTime: number | null, duration: number | null,
 *     playerState: number | null, playbackRate: number | null, availablePlaybackRates: number[] | null,
 *     videoId: string | null, videoTitle?: string, isAd: boolean | null}} PlayerEvent
 */

/** @param {unknown} value @returns {Record<string, unknown> | null} */
function asRecord(value) {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  return /** @type {Record<string, unknown>} */ (value);
}

/** @param {unknown} value */
function asTime(value) {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null;
}

/** @param {unknown} value */
function asState(value) {
  return typeof value === 'number' && PLAYER_STATES.has(value) ? value : null;
}

/** @param {unknown} value */
function asErrorCode(value) {
  const code = typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : value;
  return typeof code === 'number' && Number.isSafeInteger(code) && code > 0 ? code : null;
}

/** @param {unknown} value */
function asPlaybackRate(value) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0.1 || value > 4) return null;
  return Number(value.toFixed(4));
}

/** @param {unknown} value @returns {number[] | null} */
function asPlaybackRates(value) {
  if (!Array.isArray(value)) return null;
  /** @type {Set<number>} */
  const unique = new Set();
  for (const item of value) {
    const rate = asPlaybackRate(item);
    if (rate !== null) unique.add(rate);
  }
  if (!unique.size) return null;
  return [...unique].sort((a, b) => a - b);
}

/** @param {unknown} data */
function unpackMessage(data) {
  if (typeof data !== 'string') return asRecord(data);
  try {
    return asRecord(JSON.parse(data));
  } catch {
    return null;
  }
}

export class YouTubePlayer {
  /** @type {HTMLIFrameElement | null} */
  #frame = null;
  #origin = YOUTUBE_ORIGIN;
  #widgetId = 0;
  /** @type {number | null} */
  #handshake = null;
  #failed = false;
  /** @type {number | null} */
  #errorCode = null;
  #ready = false;
  /** @type {number | null} */
  #currentTime = null;
  /** @type {number | null} */
  #duration = null;
  /** @type {number | null} */
  #playerState = null;
  /** @type {number | null} */
  #playbackRate = null;
  /** @type {number[] | null} */
  #availablePlaybackRates = null;
  /** @type {string | null} */
  #videoId = null;
  /** @type {boolean | null} */
  #isAd = null;

  /** @param {HTMLElement} container @param {(event: PlayerEvent) => void} onEvent */
  constructor(container, onEvent) {
    this.container = container;
    this.onEvent = onEvent;
  }

  get ready() { return this.#ready; }
  get currentTime() { return this.#currentTime; }
  get duration() { return this.#duration; }
  get playerState() { return this.#playerState; }
  get playbackRate() { return this.#playbackRate; }
  get availablePlaybackRates() { return this.#availablePlaybackRates ? [...this.#availablePlaybackRates] : null; }
  get isAd() { return this.#isAd; }

  /** @param {string} videoId @param {{privacyEnhanced?: boolean}} [options] */
  open(videoId, { privacyEnhanced = false } = {}) {
    if (!isVideoId(videoId)) throw new TypeError('ID video YouTube không hợp lệ.');
    this.destroy();
    this.#origin = privacyEnhanced ? PRIVACY_ORIGIN : YOUTUBE_ORIGIN;
    this.#widgetId = ++nextWidgetId;

    const frame = document.createElement('iframe');
    frame.title = 'Trình phát video YouTube';
    frame.referrerPolicy = 'strict-origin-when-cross-origin';
    frame.allow = 'autoplay; encrypted-media; picture-in-picture';
    frame.src = `${this.#origin}/embed/${videoId}?${EMBED_OPTIONS}`;

    this.#frame = frame;
    const deadline = performance.now() + HANDSHAKE_DEADLINE_MS;
    let frameLoaded = false;
    const listen = () => {
      if (this.#frame !== frame || this.#failed || this.#ready) return;
      if (performance.now() >= deadline) {
        this.#fail(null, 'handshake-timeout');
      } else if (frameLoaded) {
        this.#post({ event: 'listening' });
      }
    };
    frame.addEventListener('load', () => {
      if (this.#frame !== frame || this.#failed || this.#ready) return;
      frameLoaded = true;
      listen();
      // Register early to catch errors from a player that never reports readiness.
      if (!this.#failed) this.#sendCommand('addEventListener', ['onError']);
    });
    window.addEventListener('message', this.#receive);
    this.container.replaceChildren(frame);
    this.#handshake = window.setInterval(listen, HANDSHAKE_INTERVAL_MS);
  }

  destroy() {
    this.#stopHandshake();
    window.removeEventListener('message', this.#receive);
    this.#frame?.remove();
    this.#frame = null;
    this.#ready = false;
    this.#failed = false;
    this.#errorCode = null;
    this.#currentTime = null;
    this.#duration = null;
    this.#playerState = null;
    this.#playbackRate = null;
    this.#availablePlaybackRates = null;
    this.#videoId = null;
    this.#isAd = null;
  }

  /** @param {number} seconds */
  seekTo(seconds) {
    if (!this.#ready || asTime(seconds) === null) return false;
    return this.#sendCommand('seekTo', [seconds, true]);
  }

  play() {
    return this.#ready && this.#sendCommand('playVideo');
  }

  pause() {
    return this.#ready && this.#sendCommand('pauseVideo');
  }

  /** @param {number} startSeconds */
  playSegment(startSeconds) {
    return this.seekTo(startSeconds) && this.play();
  }

  hideCaptions() {
    // Track selection is a best-effort iframe command. YouTube's CC control stays available.
    return this.#ready && this.#sendCommand('setOption', ['captions', 'track', {}]);
  }

  /** @param {number} rate */
  setPlaybackRate(rate) {
    const valid = asPlaybackRate(rate);
    if (!this.#ready || this.#isAd === true || valid === null) return false;
    if (this.#availablePlaybackRates && !this.#availablePlaybackRates.includes(valid)) return false;
    return this.#sendCommand('setPlaybackRate', [valid]);
  }

  #stopHandshake() {
    if (this.#handshake === null) return;
    window.clearInterval(this.#handshake);
    this.#handshake = null;
  }

  /** @param {{event: string, func?: string, args?: unknown[]}} message */
  #post(message) {
    const frameWindow = this.#frame?.contentWindow;
    if (!frameWindow || this.#failed) return false;
    frameWindow.postMessage(JSON.stringify({ ...message, id: this.#widgetId, channel: 'widget' }), this.#origin);
    return true;
  }

  /** @param {string} func @param {unknown[]} [args] */
  #sendCommand(func, args = []) {
    return this.#post({ event: 'command', func, args });
  }

  /** @param {MessageEvent<unknown>} event */
  #receive = (event) => {
    const frameWindow = this.#frame?.contentWindow;
    if (!frameWindow || event.source !== frameWindow || event.origin !== this.#origin) return;

    const message = unpackMessage(event.data);
    if (!message || (message.channel !== undefined && message.channel !== 'widget')) return;
    if (message.id !== undefined && message.id !== this.#widgetId && message.id !== String(this.#widgetId)) return;

    if (message.event === 'onError') {
      const code = asErrorCode(message.info) ?? asErrorCode(asRecord(message.info)?.code);
      // A numeric YouTube error can arrive after a generic diagnostic.
      if (!this.#failed || (this.#errorCode === null && code !== null)) this.#fail(code, 'youtube');
      return;
    }
    if (this.#failed) return;

    switch (message.event) {
      case 'onReady':
        if (this.#ready) return;
        this.#ready = true;
        this.#stopHandshake();
        for (const name of ['onStateChange', 'onPlaybackRateChange', 'onError', 'onAutoplayBlocked']) {
          this.#sendCommand('addEventListener', [name]);
        }
        this.onEvent({ type: 'ready' });
        break;
      case 'initialDelivery':
      case 'infoDelivery':
        this.#receiveTelemetry(message.info);
        break;
      case 'onStateChange': {
        const playerState = asState(message.info);
        if (playerState === null) return;
        this.#playerState = playerState;
        this.onEvent({ type: 'state', playerState, currentTime: this.#currentTime, isAd: this.#isAd });
        break;
      }
      case 'onPlaybackRateChange': {
        const playbackRate = asPlaybackRate(message.info);
        if (playbackRate === null) return;
        if (!this.#isAd) this.#playbackRate = playbackRate;
        this.onEvent({
          type: 'playbackRate',
          playbackRate,
          availablePlaybackRates: this.#availablePlaybackRates ? [...this.#availablePlaybackRates] : null,
          videoId: this.#videoId,
          isAd: this.#isAd,
        });
        break;
      }
      case 'onAutoplayBlocked':
        this.onEvent({ type: 'autoplayBlocked' });
        break;
    }
  };

  /** @param {unknown} payload */
  #receiveTelemetry(payload) {
    const info = asRecord(payload);
    if (!info) return;

    const code = asErrorCode(info.errorCode) ?? asErrorCode(asRecord(info.error)?.code);
    if (code !== null) {
      this.#fail(code, 'youtube');
      return;
    }
    const playability = asRecord(info.playabilityStatus);
    const status = playability?.status;
    if (typeof status === 'string' && ['ERROR', 'UNPLAYABLE', 'LOGIN_REQUIRED', 'AGE_CHECK_REQUIRED'].includes(status)) {
      const detail = typeof playability?.reason === 'string' ? playability.reason : status;
      this.#fail(null, 'playability', detail);
      return;
    }

    const reportedAd = info.isAdPlaying ?? info.isAd;
    if (typeof reportedAd === 'boolean') {
      // An ad state cannot acknowledge a content pause when the ad flag clears.
      if (this.#isAd && !reportedAd) this.#playerState = null;
      this.#isAd = reportedAd;
    }
    const videoData = asRecord(info.videoData);
    const videoId = videoData?.video_id;
    let videoTitle = '';
    if (!this.#isAd && typeof videoId === 'string' && isVideoId(videoId)) {
      this.#videoId = videoId;
      videoTitle = normalizeYouTubeTitle(videoData?.title, videoId);
    }

    const playerState = asState(info.playerState);
    if (playerState !== null) this.#playerState = playerState;
    const currentTime = this.#isAd ? null : asTime(info.currentTime);
    if (currentTime !== null) this.#currentTime = currentTime;
    const duration = this.#isAd ? null : asTime(info.duration);
    if (duration !== null && duration > 0) this.#duration = duration;
    const playbackRate = this.#isAd ? null : asPlaybackRate(info.playbackRate);
    if (playbackRate !== null) this.#playbackRate = playbackRate;
    const availablePlaybackRates = this.#isAd ? null : asPlaybackRates(info.availablePlaybackRates);
    if (availablePlaybackRates !== null) this.#availablePlaybackRates = availablePlaybackRates;

    this.onEvent({
      type: 'telemetry', currentTime, duration: this.#duration, playerState: this.#playerState,
      playbackRate: this.#playbackRate,
      availablePlaybackRates: this.#availablePlaybackRates ? [...this.#availablePlaybackRates] : null,
      videoId: this.#videoId, isAd: this.#isAd, ...(videoTitle ? { videoTitle } : {}),
    });
  }

  /** @param {number | null} code @param {'youtube' | 'handshake-timeout' | 'playability'} reason @param {string} [detail] */
  #fail(code, reason, detail) {
    this.#failed = true;
    this.#errorCode = code;
    this.#ready = false;
    this.#stopHandshake();
    this.onEvent({ type: 'error', code, reason, detail });
  }
}
