// @ts-check

// A seek can land at a nearby keyframe, and telemetry can arrive after playback starts.
const START_SAMPLE_WINDOW_MS = 1500;
const PLAYING = 1;
const PAUSED = 2;
const ENDED = 0;

/** @typedef {import('./time.js').TimeRange} TimeRange */
/** @typedef {'episode' | 'sentence'} SegmentKind */
/** @typedef {{currentMs: number | null, state: number | null, isAd?: boolean | null}} Sample */
/** @typedef {{type: string, playbackToken: number, kind: SegmentKind, currentMs?: number,
 *   startMs?: number, endMs?: number, deltaMs?: number, waitMs?: number, reason?: string}} PlaybackEvent */
/** @typedef {{token: number, kind: SegmentKind, range: TimeRange, requestedAt: number,
 *   beforeSeekMs: number | null, lastMs: number | null, phase: 'arming' | 'seeking' | 'playing' | 'stopping',
 *   transport: 'pause' | 'resume' | null}} PlaybackRun */

export class SegmentPlayback {
  #playbackToken = 0;
  /** @type {PlaybackRun | null} */
  #run = null;

  get playbackToken() { return this.#playbackToken; }
  get range() { return this.#run?.range ?? null; }
  get transportLocked() { return this.#run?.phase === 'arming' || this.#run?.phase === 'stopping'; }

  /** @param {SegmentKind} kind @param {TimeRange} range @param {number | null} beforeSeekMs
   *  @param {number} now @param {boolean} [pauseBeforeSeek] */
  begin(kind, range, beforeSeekMs, now, pauseBeforeSeek = false) {
    const replaced = this.cancel('replaced');
    /** @type {PlaybackRun} */
    const run = {
      token: this.#playbackToken, kind, range: { ...range }, requestedAt: now, beforeSeekMs, lastMs: null,
      phase: pauseBeforeSeek ? 'arming' : 'seeking', transport: null,
    };
    this.#run = run;
    const requested = this.#event(run, 'requested', { startMs: range.startMs, endMs: range.endMs });
    return { playbackToken: run.token, events: replaced ? [replaced, requested] : [requested] };
  }

  /** @param {string} reason */
  cancel(reason) {
    const run = this.#run;
    this.#playbackToken += 1;
    this.#run = null;
    return run ? this.#event(run, 'cancelled', { reason }) : null;
  }

  /** @param {'pause' | 'resume'} action */
  requestTransport(action) {
    if (this.#run && !this.transportLocked) this.#run.transport = action;
  }

  /**
   * @param {number} playbackToken
   * @param {Sample} sample
   * @param {number} now Used only to measure the wait for playback.
   * @returns {PlaybackEvent[]}
   */
  observe(playbackToken, { currentMs, state, isAd }, now) {
    const run = this.#run;
    if (!run || run.token !== playbackToken || isAd) return [];

    const { startMs, endMs } = run.range;
    if (run.phase === 'arming') {
      if (state !== PAUSED && state !== ENDED) return [];
      // Wait for the previous playback to stop before accepting time from the new seek.
      run.phase = 'seeking';
      run.beforeSeekMs = currentMs ?? run.beforeSeekMs;
      run.requestedAt = now;
      return [this.#event(run, 'seek-ready', { startMs })];
    }

    if (currentMs !== null) run.lastMs = currentMs;
    if (run.phase === 'stopping') {
      if (state !== PAUSED && state !== ENDED) return [];
      this.#run = null;
      const stoppedMs = currentMs ?? run.lastMs;
      const measurement = stoppedMs === null ? {} : { currentMs: stoppedMs, deltaMs: stoppedMs - endMs };
      return [this.#event(run, 'stopped', measurement)];
    }
    if (currentMs === null) return [];

    const events = [];
    if ((run.transport === 'pause' && state === PAUSED) || (run.transport === 'resume' && state === PLAYING)) {
      events.push(this.#event(run, run.transport === 'pause' ? 'paused' : 'resumed', { currentMs }));
      run.transport = null;
    }

    if (run.phase === 'seeking') {
      const nearTarget = Math.abs(currentMs - startMs) <= START_SAMPLE_WINDOW_MS;
      const repeatsOldPosition = currentMs === run.beforeSeekMs && Math.abs(currentMs - startMs) > 250;
      if (state !== PLAYING || !nearTarget || repeatsOldPosition) return events;
      run.phase = 'playing';
      events.push(this.#event(run, 'started', {
        currentMs, deltaMs: currentMs - startMs, waitMs: Math.max(0, Math.round(now - run.requestedAt)),
      }));
    }

    if (state === ENDED) {
      this.#run = null;
      events.push(this.#event(run, 'ended', { currentMs, deltaMs: currentMs - endMs }));
    } else if (state === PLAYING && currentMs >= endMs) {
      run.phase = 'stopping';
      events.push(this.#event(run, 'stop-requested', { currentMs, deltaMs: currentMs - endMs }));
    }
    return events;
  }

  /** @param {PlaybackRun} run @param {string} type @param {Partial<PlaybackEvent>} [measurements] */
  #event(run, type, measurements = {}) {
    return { type, playbackToken: run.token, kind: run.kind, ...measurements };
  }
}
