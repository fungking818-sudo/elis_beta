// @ts-check

const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;
const YOUTUBE_HOSTS = new Set(['youtube.com', 'www.youtube.com', 'm.youtube.com', 'music.youtube.com']);
const SHORT_HOSTS = new Set(['youtu.be', 'www.youtu.be']);
const PRIVACY_HOSTS = new Set(['youtube-nocookie.com', 'www.youtube-nocookie.com']);
const BARE_YOUTUBE = /^(?:(?:www\.|m\.|music\.)?youtube\.com|(?:www\.)?(?:youtu\.be|youtube-nocookie\.com))(?=\/|$)/i;

/** @param {unknown} value */
export function isVideoId(value) {
  return typeof value === 'string' && VIDEO_ID.test(value);
}

/** @param {unknown} value @param {string} videoId */
export function normalizeYouTubeTitle(value, videoId) {
  const title = typeof value === 'string' ? value.trim() : '';
  return title && title !== videoId && !/^youtube(?: video)?$/i.test(title) ? title : '';
}

/**
 * @param {string} input
 * @returns {{ok: true, videoId: string} | {ok: false, message: string}}
 */
export function parseVideoInput(input) {
  const value = input.trim();
  if (!value) return { ok: false, message: 'Hãy nhập link YouTube hoặc ID video.' };
  if (isVideoId(value)) return { ok: true, videoId: value };

  let url;
  try {
    url = new URL(BARE_YOUTUBE.test(value) ? `https://${value}` : value);
  } catch {
    return { ok: false, message: 'Link sai định dạng. ID video cần đúng 11 ký tự (chữ, số, dấu _ hoặc -).' };
  }

  if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password || url.port) {
    return { ok: false, message: 'Dùng link HTTP hoặc HTTPS chuẩn của YouTube.' };
  }

  let id = null;
  if (SHORT_HOSTS.has(url.hostname)) {
    id = /^\/([^/]+)\/?$/.exec(url.pathname)?.[1] ?? null;
  } else if (YOUTUBE_HOSTS.has(url.hostname) && url.pathname === '/watch') {
    const ids = url.searchParams.getAll('v');
    if (ids.length !== 1) return { ok: false, message: 'Link xem video cần đúng một tham số v.' };
    id = ids[0];
  } else if (YOUTUBE_HOSTS.has(url.hostname)) {
    id = /^\/(?:shorts|embed|live)\/([^/]+)\/?$/.exec(url.pathname)?.[1] ?? null;
  } else if (PRIVACY_HOSTS.has(url.hostname)) {
    id = /^\/embed\/([^/]+)\/?$/.exec(url.pathname)?.[1] ?? null;
  } else {
    return { ok: false, message: 'Tên miền của link phải thuộc YouTube hoặc youtu.be.' };
  }

  if (id === null) return { ok: false, message: 'Dùng link video dạng watch, youtu.be, Shorts, /live/<ID> hoặc embed.' };
  if (!isVideoId(id)) return { ok: false, message: 'ID trong link phải có đúng 11 ký tự hợp lệ.' };
  return { ok: true, videoId: id };
}
