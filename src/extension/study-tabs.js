// @ts-check

import { isVideoId, parseVideoInput } from '../video/url.js';
import { ensureEmbedRefererRules } from './embed-referer.js';

/** @typedef {{videoId: string, lastVisibleAt?: number, documentId?: string, pending?: boolean, pendingAt?: number}} StudyState */
/** @typedef {{ok: true} | {ok: false, message: string}} OpenResult */
/** @typedef {{videoId: string, input: string, result: Promise<OpenResult>}} PendingOpen */
/** @typedef {chrome.tabs.Tab & {pendingUrl?: string}} QueryTab */

const STUDY_STATE_TIMEOUT_MS = 1000;
const PENDING_TTL_MS = 15000;
const STUDY_TABS_KEY = 'elis:studyTabs';

/** @type {PendingOpen | undefined} */
let pendingOpen;
/** @type {Map<string, StudyState>} */
const fallbackStudyTabs = new Map();
let registryQueue = Promise.resolve();

/** @param {string | undefined} url */
export function isStudyUrl(url) {
  const base = chrome.runtime.getURL('study.html');
  return typeof url === 'string' && (url === base || url.startsWith(base + '?') || url.startsWith(base + '#'));
}

/** @param {StudyState} state @returns {StudyState} */
function normalizeStudyState(state) {
  /** @type {StudyState} */
  const normalized = { videoId: state.videoId };
  if (typeof state.lastVisibleAt === 'number' && Number.isFinite(state.lastVisibleAt)) {
    normalized.lastVisibleAt = state.lastVisibleAt;
  }
  if (typeof state.documentId === 'string') normalized.documentId = state.documentId;
  if (state.pending === true) {
    normalized.pending = true;
    if (Number.isFinite(state.pendingAt)) normalized.pendingAt = state.pendingAt;
  }
  return normalized;
}

/** @returns {Promise<Record<string, StudyState>>} */
async function loadStudyTabs() {
  const session = globalThis.chrome?.storage?.session;
  if (!session?.get) return Object.fromEntries(fallbackStudyTabs);
  const data = await session.get(STUDY_TABS_KEY);
  const raw = data?.[STUDY_TABS_KEY];
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  /** @type {Record<string, StudyState>} */
  const registry = {};
  for (const [key, entry] of Object.entries(raw)) {
    if (entry && typeof entry === 'object' && (entry.videoId === '' || isVideoId(entry.videoId))) {
      registry[key] = normalizeStudyState(/** @type {StudyState} */ (entry));
    }
  }
  return registry;
}

/** @param {Record<string, StudyState>} registry */
async function saveStudyTabs(registry) {
  const session = globalThis.chrome?.storage?.session;
  if (!session?.set) {
    fallbackStudyTabs.clear();
    for (const [key, value] of Object.entries(registry)) fallbackStudyTabs.set(key, value);
    return;
  }
  await session.set({ [STUDY_TABS_KEY]: registry });
}

/**
 * Serialize reads and mutations of the session study-tab registry.
 * @template T
 * @param {(registry: Record<string, StudyState>) => T} mutator
 * @returns {Promise<T>}
 */
function withStudyTabs(mutator) {
  const task = registryQueue.then(async () => {
    const registry = await loadStudyTabs();
    const before = JSON.stringify(registry);
    const result = mutator(registry);
    if (JSON.stringify(registry) !== before) await saveStudyTabs(registry);
    return result;
  });
  registryQueue = task.then(() => {}, () => {});
  return task;
}

/** @param {StudyState | undefined} entry */
function isPending(entry, now = Date.now()) {
  return Boolean(entry?.pending && (typeof entry.pendingAt !== 'number' || now - entry.pendingAt < PENDING_TTL_MS));
}

/** @param {number} tabId @param {StudyState} state @param {string | null} pageVideoId */
export function registerStudyTab(tabId, state, pageVideoId) {
  if (typeof tabId !== 'number') return Promise.resolve();
  return withStudyTabs((registry) => {
    const current = registry[String(tabId)];
    // A previous study document can still send focus events while the next one loads.
    if (current && isPending(current) && (current.videoId !== pageVideoId || current.documentId === state.documentId)) return;
    registry[String(tabId)] = normalizeStudyState(state);
  }).catch(() => {});
}

/** @param {number} tabId @param {string} [documentId] */
export function forgetStudyTab(tabId, documentId) {
  if (typeof tabId !== 'number') return Promise.resolve();
  return withStudyTabs((registry) => {
    const current = registry[String(tabId)];
    if (documentId !== undefined && (isPending(current) || current?.documentId !== documentId)) return;
    delete registry[String(tabId)];
  }).catch(() => {});
}

/** @param {number} tabId @returns {Promise<StudyState | undefined>} */
async function readStudyState(tabId) {
  let timeoutId;
  const timeout = new Promise((resolve) => {
    timeoutId = setTimeout(() => resolve(undefined), STUDY_STATE_TIMEOUT_MS);
  });
  try {
    const state = await Promise.race([
      chrome.tabs.sendMessage(tabId, { type: 'elis:get-study-state' }),
      timeout,
    ]);
    if (state?.videoId === '' || isVideoId(state?.videoId)) return state;
  } catch {
    // A loading or discarded study tab may not have a message listener yet.
  } finally {
    clearTimeout(timeoutId);
  }

  return undefined;
}

/** @param {string} videoId */
async function openStudyTab(videoId) {
  const targetUrl = chrome.runtime.getURL('study.html') + '?v=' + videoId + '&source=popup';

  /** @type {Map<number, string>} */
  const contextUrls = new Map();
  /** @type {Map<number, string>} */
  const contextDocIds = new Map();
  /** @type {Set<number>} */
  const otherContextIds = new Set();
  const hasContexts = typeof chrome.runtime?.getContexts === 'function';
  if (hasContexts) {
    const contexts = await chrome.runtime.getContexts({ contextTypes: ['TAB'] });
    for (const ctx of contexts) {
      if (typeof ctx.tabId !== 'number' || ctx.tabId < 0 || (ctx.frameId !== undefined && ctx.frameId !== 0)) continue;
      if (ctx.documentUrl && isStudyUrl(ctx.documentUrl)) {
        contextUrls.set(ctx.tabId, ctx.documentUrl);
        if (typeof ctx.documentId === 'string') contextDocIds.set(ctx.tabId, ctx.documentId);
        otherContextIds.delete(ctx.tabId);
      } else if (ctx.documentUrl && !contextUrls.has(ctx.tabId)) {
        otherContextIds.add(ctx.tabId);
      }
    }
  }

  const allTabs = /** @type {QueryTab[]} */ (await chrome.tabs.query({}));
  /** @type {Map<number, QueryTab>} */
  const tabById = new Map();
  /** @type {Set<number>} */
  const candidateIds = new Set();

  for (const tab of allTabs) {
    if (typeof tab.id !== 'number') continue;
    tabById.set(tab.id, tab);
    if (isStudyUrl(tab.url) || isStudyUrl(tab.pendingUrl)) {
      candidateIds.add(tab.id);
    }
  }
  for (const tabId of contextUrls.keys()) {
    if (tabById.has(tabId)) candidateIds.add(tabId);
  }

  const registry = await withStudyTabs((entries) => {
    for (const key of Object.keys(entries)) {
      if (!tabById.has(Number(key))) delete entries[key];
    }
    return { ...entries };
  });
  for (const key of Object.keys(registry)) {
    const id = Number(key);
    if (tabById.has(id)) candidateIds.add(id);
  }

  /** @type {Set<number>} */
  const staleIds = new Set();
  const resolved = await Promise.all([...candidateIds].map(async (id) => {
    const tab = tabById.get(id);
    if (!tab) return null;
    const tabUrl = tab.pendingUrl || tab.url;
    const candidateUrl = tabUrl || contextUrls.get(id);
    const navigatedAway = otherContextIds.has(id)
      || (candidateUrl && !isStudyUrl(candidateUrl));
    if (navigatedAway) {
      staleIds.add(id);
      return null;
    }

    const cached = registry[String(id)];
    if (cached && isPending(cached)) return { id, tab, state: cached };
    const live = await readStudyState(id);
    const contextDocId = contextDocIds.get(id);
    if (!live && !tabUrl && !tab.discarded && hasContexts && cached?.documentId
      && contextDocId !== cached.documentId) {
      staleIds.add(id);
      return null;
    }
    const expired = cached?.pending === true;
    // getContexts can still describe the URL from before in-page navigation.
    const sameDoc = !expired && cached?.documentId && cached.documentId === contextDocId;
    const urlVideoId = candidateUrl ? new URL(candidateUrl).searchParams.get('v') : null;
    const useUrl = candidateUrl && (!sameDoc || tabUrl);
    const fallback = useUrl || expired
      ? { ...cached, videoId: isVideoId(urlVideoId) ? urlVideoId : '' }
      : cached;
    const observed = live ?? fallback;
    const state = expired && observed
      ? normalizeStudyState({ ...observed, documentId: contextDocId ?? observed.documentId ?? cached.documentId, pending: false })
      : observed;
    return state ? { id, tab, state } : null;
  }));

  const matching = resolved.filter((match) => match !== null);
  matching.sort((a, b) => (b.tab.lastAccessed ?? 0) - (a.tab.lastAccessed ?? 0)
    || (b.state.lastVisibleAt ?? 0) - (a.state.lastVisibleAt ?? 0)
    || Number(Boolean(b.tab.active)) - Number(Boolean(a.tab.active))
    || b.id - a.id);

  if (staleIds.size > 0) {
    await withStudyTabs((entries) => {
      for (const staleId of staleIds) delete entries[String(staleId)];
    });
  }

  const existing = matching[0];
  if (existing) {
    await chrome.windows.update(/** @type {number} */ (existing.tab.windowId), { focused: true });
    const key = String(existing.id);
    if (existing.state.videoId === videoId) {
      await chrome.tabs.update(existing.id, { active: true });
      await withStudyTabs((entries) => {
        const current = entries[key];
        if (!current || (current.pending && !isPending(current) && !existing.state.pending)) entries[key] = existing.state;
      });
      return;
    }

    await ensureEmbedRefererRules();
    const previous = await withStudyTabs((entries) => {
      const current = entries[key];
      const state = !current || (current.pending && !isPending(current)) ? existing.state : current;
      entries[key] = { ...state, videoId, pending: true, pendingAt: Date.now() };
      return state;
    });
    try {
      await chrome.tabs.update(existing.id, { active: true, url: targetUrl });
    } catch (error) {
      await withStudyTabs((entries) => {
        if (entries[key]?.pending && entries[key].videoId === videoId) entries[key] = previous;
      });
      throw error;
    }
    return;
  }

  await ensureEmbedRefererRules();
  const created = await chrome.tabs.create({ url: targetUrl });
  if (typeof created?.id === 'number') {
    await withStudyTabs((entries) => {
      entries[String(created.id)] ??= { videoId };
    });
  }
}

/** @param {string} videoId @param {string} input */
function beginOpen(videoId, input) {
  const previous = pendingOpen?.result ?? Promise.resolve();
  /** @type {PendingOpen} */
  const pending = {
    videoId,
    input,
    result: previous.then(() => openStudyTab(videoId)).then(async () => {
      // A duplicate submission may arrive even while the previous input is being saved.
      let saved;
      do {
        saved = pending.input;
        try {
          await chrome.storage.local.set({ 'elis:lastSubmittedInput': saved });
        } catch (error) {
          console.warn('Could not save the last submitted study input.', error);
        }
      } while (saved !== pending.input);
      return /** @type {const} */ ({ ok: true });
    }).catch(() => ({ ok: false, message: 'Could not open Elis 0.2. Please try again.' })).finally(() => {
      if (pendingOpen === pending) pendingOpen = undefined;
    }),
  };
  pendingOpen = pending;
  return pending;
}

/** @param {unknown} rawInput @returns {Promise<OpenResult>} */
export function openOrReuseStudyTab(rawInput) {
  const input = typeof rawInput === 'string' ? rawInput.trim() : '';
  const video = parseVideoInput(input);
  if (!video.ok) return Promise.resolve(video);

  if (pendingOpen?.videoId !== video.videoId) return beginOpen(video.videoId, input).result;
  pendingOpen.input = input;
  return pendingOpen.result;
}
