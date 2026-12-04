import { normalizeYouTubeTitle } from './url.js';

/** @param {string} videoId */
export async function fetchYouTubeVideoTitle(videoId) {
  const endpoint = new URL('https://www.youtube.com/oembed');
  endpoint.search = new URLSearchParams({ url: `https://www.youtube.com/watch?v=${videoId}`, format: 'json' }).toString();
  const response = await fetch(endpoint, { credentials: 'omit', signal: AbortSignal.timeout(5000) });
  if (!response.ok) return '';
  const data = await response.json();
  const source = typeof data?.html === 'string' ? /\bsrc="([^"]+)"/.exec(data.html)?.[1] : undefined;
  if (!source) return '';
  const embed = new URL(source);
  if (embed.origin !== endpoint.origin || embed.pathname !== `/embed/${videoId}`) return '';
  return normalizeYouTubeTitle(data.title, videoId);
}
