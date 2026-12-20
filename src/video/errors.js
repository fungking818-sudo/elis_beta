// @ts-check

/** @param {number | null} code */
export function classifyPlayerError(code) {
  switch (code) {
    case 101:
    case 150:
      return { kind: 'embed-blocked', message: 'The video owner disabled playback in embedded players.' };
    case 153:
      return { kind: 'integration', message: 'Integration error: YouTube did not receive a valid client Referer.' };
    case 2:
      return { kind: 'invalid-parameter', message: 'YouTube rejected the video parameter.' };
    case 5:
      return { kind: 'html5', message: 'The YouTube HTML5 player could not play this video.' };
    case 100:
      return { kind: 'unavailable', message: 'This video does not exist, was removed, or is private.' };
    default:
      return { kind: 'unknown', message: 'Elis could not control this video in the embedded player.' };
  }
}
