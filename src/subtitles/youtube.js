import { isVideoId, parseVideoInput } from '../video/url.js';

export const YOUTUBE_TRANSCRIPT_LABEL = 'YouTube transcript · estimated end times';
export const YOUTUBE_TRANSCRIPT_PERMISSIONS = {
  permissions: ['scripting'],
  origins: ['https://www.youtube.com/*'],
};

export const YOUTUBE_TRANSCRIPT_PERMISSION_MESSAGE = 'Permission for youtube.com is required to fetch the English transcript automatically.';
const LOAD_ERROR = 'Could not load the YouTube video to fetch its transcript.';
const TRANSCRIPT_UNAVAILABLE = 'Could not read the English transcript from YouTube.';
const WRONG_VIDEO = 'The YouTube tab navigated to another video or has not loaded the right video yet.';
const STALE = 'This subtitle request was superseded by a newer one.';

/** @typedef {{ok: false, code: string, message: string}} TranscriptFailure */
/**
 * @typedef {{ok: true, parsed: import('./srt.js').ParsedSrt, fileName: string, title?: string}
 *   | TranscriptFailure} TranscriptResult
 */

export async function hasYouTubeTranscriptPermission(chromeApi) {
  return Boolean(await chromeApi?.permissions?.contains(YOUTUBE_TRANSCRIPT_PERMISSIONS));
}

export async function requestYouTubeTranscriptPermission(chromeApi) {
  return Boolean(await chromeApi?.permissions?.request(YOUTUBE_TRANSCRIPT_PERMISSIONS));
}

/**
 * @param {unknown} rawLines
 * @param {number} durationMs
 * @returns {{ok: true, cues: import('./srt.js').Cue[], durationMs: number} | {ok: false, message: string}}
 */
export function buildTranscriptSrt(rawLines, durationMs) {
  const lines = [];
  for (const row of Array.isArray(rawLines) ? rawLines : []) {
    const startMs = row?.start_ms;
    if (!Number.isSafeInteger(startMs) || startMs < 0 || startMs >= Number.MAX_SAFE_INTEGER) continue;
    const text = typeof row.text === 'string' ? row.text.replace(/\s+/gu, ' ').trim() : '';
    if (!text) continue;
    const spoken = text.replace(/\[[^\]]*\]|\([^)]*\)/g, '').trim();
    lines.push({ startMs, text: !/^[♪♫♬]/u.test(spoken) && /[\p{L}\p{N}]/u.test(spoken) ? text : '' });
  }
  lines.sort((a, b) => a.startMs - b.startMs);

  const nextStartByTime = new Map();
  for (let i = 1; i < lines.length; i++) {
    const previousStart = lines[i - 1].startMs;
    if (lines[i].startMs > previousStart) nextStartByTime.set(previousStart, lines[i].startMs);
  }

  const cues = [];
  let sourceStartMs = -1;
  const textsAtStart = new Set();
  for (const { startMs, text } of lines) {
    if (!text) continue;
    if (startMs !== sourceStartMs) {
      sourceStartMs = startMs;
      textsAtStart.clear();
    }
    if (textsAtStart.has(text)) continue;
    textsAtStart.add(text);
    const previous = cues.at(-1);
    const adjustedStart = previous ? Math.max(startMs, previous.startMs + 1) : startMs;
    if (adjustedStart >= Number.MAX_SAFE_INTEGER) {
      return { ok: false, message: 'YouTube transcript contains invalid timestamps.' };
    }
    // Keep source boundaries around sound-only rows and distinct captions at the same second.
    const estimatedEnd = Math.min(startMs + 4500, Number.MAX_SAFE_INTEGER);
    const videoEnd = Number.isSafeInteger(durationMs) && durationMs > 0 ? durationMs : estimatedEnd;
    const sourceEnd = nextStartByTime.get(startMs) ?? Math.min(videoEnd, estimatedEnd);
    const endMs = Math.max(adjustedStart + 1, sourceEnd);
    const index = cues.length + 1;
    cues.push({ id: `cue-${index}`, index, startMs: adjustedStart, endMs, text });
  }
  const last = cues.at(-1);
  if (!last) return { ok: false, message: 'YouTube transcript has no valid dialogue lines.' };
  return { ok: true, cues, durationMs: last.endMs };
}

// These two functions are serialized by executeScript and use only page-local data.
async function readPlayerMetadata(expected) {
  for (let attempt = 0; attempt < 16; attempt++) {
    if (new URL(location.href).searchParams.get('v') !== expected) return null;
    const current = document.querySelector('#movie_player')?.getPlayerResponse?.();
    const response = current?.videoDetails?.videoId === expected ? current : window.ytInitialPlayerResponse;
    if (response?.videoDetails?.videoId === expected) {
      const tracks = response.captions?.playerCaptionsTracklistRenderer?.captionTracks;
      const englishTracks = Array.isArray(tracks) ? tracks.filter(track => /^en(?:-|$)/i.test(track?.languageCode)) : [];
      return {
        id: expected,
        title: response.videoDetails.title,
        lengthSeconds: Number(response.videoDetails.lengthSeconds),
        playabilityStatus: response.playabilityStatus?.status,
        hasEnglishCaptions: englishTracks.length > 0,
        englishOnly: englishTracks.length > 0 && englishTracks.length === tracks.length,
      };
    }
    await new Promise(resolve => setTimeout(resolve, 200));
  }
  return null;
}

async function readEnglishTranscript(expected, lengthSeconds) {
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
  const isVisible = node => Boolean(node?.getClientRects().length);
  const currentVideoId = () => location.pathname === '/watch' ? new URL(location.href).searchParams.get('v') : null;
  const watchingExpectedVideo = () => currentVideoId() === expected && !Array.from(document.querySelectorAll(
    'ytd-watch-flexy[video-id]:not([hidden])',
  )).some(page => isVisible(page) && page.getAttribute('video-id') !== expected);
  const english = /\benglish\b|tiếng anh/i;
  const panel = () => Array.from(document.querySelectorAll('ytd-engagement-panel-section-list-renderer'))
    .find(node => isVisible(node) && !node.hidden && node.getAttribute('visibility') !== 'ENGAGEMENT_PANEL_VISIBILITY_HIDDEN'
      && ((node.getAttribute('target-id') ?? '').includes('transcript')
        || Boolean(node.querySelector('ytd-transcript-segment-renderer, transcript-segment-view-model'))));
  const visibleTranscript = element => Array.from(element.querySelectorAll(
    'ytd-transcript-segment-renderer, transcript-segment-view-model',
  )).filter(isVisible).flatMap(row => {
    const timestamp = row.querySelector('.segment-timestamp, .ytwTranscriptSegmentViewModelTimestamp')?.textContent?.trim();
    const text = row.querySelector('.segment-text, .ytAttributedStringHost')?.textContent?.trim();
    if (!timestamp || !/^\d+(?::[0-5]\d){1,2}$/.test(timestamp) || !text) return [];
    const start_ms = timestamp.split(':').reduce((total, part) => total * 60 + Number(part), 0) * 1000;
    return [{ start_ms, text }];
  });

  const durationMs = Math.floor(lengthSeconds * 1000);
  const result = (lines = [], englishConfirmed = false) => {
    if (!watchingExpectedVideo()) return { id: null, rows: [] };
    const rows = lines.map((row, index) => ({
      ...row,
      end_ms: lines[index + 1]?.start_ms ?? Math.min(durationMs || row.start_ms + 4500, row.start_ms + 4500),
    }));
    return { id: expected, rows, englishConfirmed };
  };
  const languageDropdown = footer => footer?.querySelector('#dropdown-trigger, .yt-dropdown-menu button, button[aria-haspopup]');

  const expand = document.querySelector('#description-inline-expander #expand');
  let expandedDescription = false;
  let openedTranscript = false;
  let openedMenu = false;
  let previousRows = '';
  let unlabeledRows = [];
  let unlabeledAttempts = 0;
  try {
    if (!panel() && isVisible(expand) && watchingExpectedVideo()) {
      expand.click();
      expandedDescription = true;
    }
    for (let attempt = 0; !panel() && attempt < 30 && watchingExpectedVideo(); attempt++) {
      const trigger = Array.from(document.querySelectorAll(
        'ytd-video-description-transcript-section-renderer button, ytd-structured-description-content-renderer button, button',
      )).find(node => isVisible(node) && !node.disabled && (
        /show transcript|hiện bản chép lời|mở bản chép lời/i.test(`${node.textContent} ${node.getAttribute('aria-label') ?? ''}`) ||
        node.closest('ytd-video-description-transcript-section-renderer')
      ));
      if (trigger) {
        trigger.click();
        openedTranscript = true;
        break;
      }
      await wait(200);
    }
    if (!openedTranscript && !panel()) return result();

    for (let attempt = 0; attempt < 40 && watchingExpectedVideo(); attempt++) {
      const element = panel();
      const rows = element ? visibleTranscript(element) : [];
      if (rows.length) {
        const footer = element.querySelector('ytd-transcript-footer-renderer');
        const selected = footer?.querySelector('[aria-selected="true"], tp-yt-paper-item.iron-selected');
        const label = footer?.querySelector('#label-text')?.textContent?.trim() || selected?.textContent?.trim();
        const dropdown = languageDropdown(footer);
        const options = [...(footer?.querySelectorAll('tp-yt-paper-item, [role="option"]') ?? [])];
        unlabeledRows = label ? [] : rows;
        if (english.test(label ?? '') && (!previousRows || JSON.stringify(rows) !== previousRows)) {
          return result(rows, true);
        }
        unlabeledAttempts = !label && !dropdown && !options.length ? unlabeledAttempts + 1 : 0;
        if (unlabeledAttempts >= 5) return result(rows, true);
        if (!previousRows) {
          const englishOption = options.find(option => english.test(option.textContent ?? ''));
          if (englishOption && (isVisible(englishOption) || !dropdown)) {
            previousRows = JSON.stringify(rows);
            englishOption.click();
            openedMenu = false;
          } else if (dropdown && !openedMenu) {
            dropdown.click();
            openedMenu = true;
          }
        }
      }
      await wait(200);
    }
    return result(unlabeledRows, Boolean(unlabeledRows.length));
  } finally {
    if (watchingExpectedVideo()) {
      const element = panel();
      if (openedTranscript) {
        element?.querySelector('#visibility-button button, button[aria-label*="Close" i], button[aria-label*="Đóng" i]')?.click();
      } else if (openedMenu) {
        languageDropdown(element?.querySelector('ytd-transcript-footer-renderer'))?.click();
      }
      if (expandedDescription) document.querySelector('#description-inline-expander #collapse')?.click();
    }
  }
}

/** @returns {TranscriptFailure} */
function failure(code, message) {
  return { ok: false, code, message };
}

async function waitForTab(chrome, tab, isCurrent) {
  for (let attempt = 0; attempt < 75 && isCurrent(); attempt++) {
    if (tab.status === 'complete') return true;
    await new Promise(resolve => setTimeout(resolve, 200));
    if (!isCurrent()) break;
    tab = await chrome.tabs.get(tab.id);
  }
  return false;
}

/** @returns {Promise<TranscriptResult>} */
async function readTabTranscript(chrome, tabId, videoId, isCurrent) {
  const [{ result: meta } = {}] = await chrome.scripting.executeScript({
    target: { tabId }, world: 'MAIN', args: [videoId], func: readPlayerMetadata,
  });
  if (!isCurrent()) return failure('stale', STALE);
  if (meta?.id !== videoId) return failure('wrong-video', WRONG_VIDEO);
  if (meta.playabilityStatus && meta.playabilityStatus !== 'OK') return failure('load-error', LOAD_ERROR);
  if (!meta.hasEnglishCaptions) {
    return failure('missing-english-captions', 'This YouTube video has no English subtitles.');
  }

  let transcript;
  try {
    [{ result: transcript } = {}] = await chrome.scripting.executeScript({
      target: { tabId }, args: [videoId, meta.lengthSeconds], func: readEnglishTranscript,
    });
  } catch {
    return failure('transcript-unavailable', TRANSCRIPT_UNAVAILABLE);
  }
  if (!isCurrent()) return failure('stale', STALE);
  if (!transcript) return failure('transcript-unavailable', TRANSCRIPT_UNAVAILABLE);
  if (transcript.id !== videoId) return failure('wrong-video', WRONG_VIDEO);
  if (transcript.rows?.length && !transcript.englishConfirmed && !meta.englishOnly) {
    return failure('transcript-unavailable', TRANSCRIPT_UNAVAILABLE);
  }
  const parsed = buildTranscriptSrt(transcript.rows, Math.floor(meta.lengthSeconds * 1000));
  if (!parsed.ok) return failure('transcript-unavailable', parsed.message);
  return {
    ok: true,
    parsed: { ...parsed, cueCount: parsed.cues.length },
    fileName: YOUTUBE_TRANSCRIPT_LABEL,
    title: meta.title,
  };
}

/**
 * @param {string} videoId
 * @param {{chrome: any, isCurrent?: () => boolean}} options
 * @returns {Promise<TranscriptResult>}
 */
export async function fetchYouTubeEnglishTranscript(videoId, { chrome, isCurrent = () => true }) {
  if (!isVideoId(videoId)) return failure('wrong-video', WRONG_VIDEO);
  let temporaryTabId;
  let result;
  try {
    if (!isCurrent()) return failure('stale', STALE);
    if (!await hasYouTubeTranscriptPermission(chrome)) {
      return failure('permission-required', YOUTUBE_TRANSCRIPT_PERMISSION_MESSAGE);
    }
    if (!isCurrent()) return failure('stale', STALE);
    const tabs = await chrome.tabs.query({ url: YOUTUBE_TRANSCRIPT_PERMISSIONS.origins[0] });
    if (!isCurrent()) return failure('stale', STALE);
    // The transcript lives on the watch page, even for IDs entered as Shorts or embed links.
    let tab = tabs.find(candidate => Number.isInteger(candidate.id) && candidate.url?.startsWith('https://www.youtube.com/watch?') &&
      parseVideoInput(candidate.url).videoId === videoId);
    if (!tab) {
      tab = await chrome.tabs.create({ url: `https://www.youtube.com/watch?v=${videoId}`, active: false });
      temporaryTabId = tab.id;
    }
    if (!Number.isInteger(tab.id) || !await waitForTab(chrome, tab, isCurrent)) {
      result = failure('load-error', LOAD_ERROR);
    } else {
      if (!isCurrent()) return failure('stale', STALE);
      result = await readTabTranscript(chrome, tab.id, videoId, isCurrent);
    }
  } catch {
    result = failure('load-error', LOAD_ERROR);
  } finally {
    if (temporaryTabId !== undefined) {
      try {
        await chrome.tabs.remove(temporaryTabId);
      } catch {
        // The temporary tab may already have been closed by the user.
      }
    }
  }
  return isCurrent() ? result : failure('stale', STALE);
}
