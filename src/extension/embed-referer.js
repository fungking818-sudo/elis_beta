// @ts-check

/** @typedef {{status: 'registered' | 'unavailable' | 'failed', error?: string}} EmbedRefererStatus */

/** @type {Promise<EmbedRefererStatus> | null} */
let pendingUpdate = null;

/** @param {typeof chrome.declarativeNetRequest} dnr @param {string} extensionId
 * @returns {Promise<EmbedRefererStatus>} */
async function updateEmbedRefererRules(dnr, extensionId) {
  /** @type {chrome.declarativeNetRequest.Rule[]} */
  const addRules = [
    { id: 1, urlFilter: '|https://www.youtube.com/embed/' },
    { id: 2, urlFilter: '|https://www.youtube-nocookie.com/embed/' },
  ].map(({ id, urlFilter }) => ({
    id,
    action: {
      type: 'modifyHeaders',
      requestHeaders: [{ header: 'Referer', operation: 'set', value: `https://${extensionId}.chromiumapp.org/` }],
    },
    condition: {
      urlFilter,
      isUrlFilterCaseSensitive: true,
      resourceTypes: ['sub_frame'],
      initiatorDomains: [extensionId],
    },
  }));

  try {
    await dnr.updateDynamicRules({ removeRuleIds: [1, 2], addRules });
    return { status: 'registered' };
  } catch (error) {
    console.warn('[Elis] Không đăng ký được quy tắc DNR cho Referer của iframe YouTube.', error);
    return { status: 'failed', error: error instanceof Error ? error.message : String(error) };
  }
}

/** @returns {Promise<EmbedRefererStatus>} */
export async function ensureEmbedRefererRules() {
  const dnr = globalThis.chrome?.declarativeNetRequest;
  const extensionId = globalThis.chrome?.runtime?.id;
  if (!dnr?.updateDynamicRules || !extensionId) return { status: 'unavailable' };

  pendingUpdate ??= updateEmbedRefererRules(dnr, extensionId).finally(() => {
    pendingUpdate = null;
  });
  return pendingUpdate;
}
