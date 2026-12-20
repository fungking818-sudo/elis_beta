// @ts-check

import { createGeminiPermissionStore } from '../storage/gemini-permission.js';

/**
 * Shared optional Google AI (Gemini) connector and local JSON validators (Đợt 2c).
 *
 * Security & privacy invariants:
 * - Fixed origin https://generativelanguage.googleapis.com (HTTPS only, redirect: 'error').
 * - Model ID validated against explicit allowlist + strict pattern.
 * - API key sent ONLY in `x-goog-api-key` header; never in URL, logs, prompts, or backups.
 * - API keys stay in `chrome.storage.session` by default. Remembered keys use
 *   `chrome.storage.local` after restricting its access to trusted contexts.
 * - Zero network requests until learner previews payload and explicitly confirms send.
 * - Active requests abort and session epoch increments on disable, key removal, or permission revoke.
 */

export const GEMINI_API_ORIGIN = 'https://generativelanguage.googleapis.com';
export const GEMINI_ORIGIN_PATTERN = 'https://generativelanguage.googleapis.com/*';
export const GEMINI_PERMISSIONS = Object.freeze({
  origins: [GEMINI_ORIGIN_PATTERN],
});

export const GEMINI_MODELS = Object.freeze([
  { id: 'gemini-3.5-flash-lite', tier: 'light', thinkingLevel: 'MINIMAL', label: 'Fast · gemini-3.5-flash-lite' },
  { id: 'gemini-3.8-flash', tier: 'strong', thinkingLevel: 'LOW', label: 'Deep · gemini-3.8-flash' },
]);

export const DEFAULT_GEMINI_MODEL = GEMINI_MODELS[0].id;
function normalizeGeminiModel(modelId) {
  if (modelId === 'gemini-2.5-pro') return GEMINI_MODELS[1].id;
  return isValidGeminiModel(modelId) ? modelId : DEFAULT_GEMINI_MODEL;
}

function toJsonSchema(schema) {
  const { type, properties, items, ...rest } = schema;
  return {
    ...rest,
    ...(typeof type === 'string' && { type: type.toLowerCase() }),
    ...(properties && { properties: Object.fromEntries(
      Object.entries(properties).map(([key, value]) => [key, toJsonSchema(value)]),
    ) }),
    ...(items && { items: toJsonSchema(items) }),
  };
}

export const MAX_GEMINI_INPUT_CHARS = 24_000;
export const MAX_GEMINI_OUTPUT_CHARS = 12_000;
export const DEFAULT_GEMINI_TIMEOUT_MS = 20_000;

const MODEL_ID_PATTERN = /^[a-z0-9][a-z0-9.-]{1,63}$/;
const SETTINGS_STORAGE_KEY = 'elis_google_ai_settings_v1';
const SESSION_KEY_STORAGE_KEY = 'elis_google_ai_api_key_v1';
const LOCAL_KEY_STORAGE_KEY = 'elis_google_ai_remembered_key_v1';
const GEMINI_SETTINGS_LOCK = 'elis-gemini-settings';
const PERMISSION_REENABLE_KEY = 'elis_google_ai_permission_reenable_v1';

const GEMINI_KEY_CLEANUP_MESSAGE = 'API key needs attention. Open Settings to clear or re-save your key.';
const GEMINI_STORAGE_UNAVAILABLE_MESSAGE = 'Could not read Google AI settings. Try again or use Copy prompt.';

function withSettingsLock(locks, callback, mode = 'exclusive') {
  return locks ? locks.request(GEMINI_SETTINGS_LOCK, { mode }, callback) : callback();
}

async function readGeminiSettings(chromeApi) {
  const current = (await chromeApi.storage.local.get(SETTINGS_STORAGE_KEY))[SETTINGS_STORAGE_KEY];
  return isPlainObject(current) ? current : {};
}

async function persistDisabledSetting(chromeApi, current) {
  if (current.enabled === true) {
    await chromeApi.storage.local.set({
      [SETTINGS_STORAGE_KEY]: { ...current, enabled: false, settingsRevision: globalThis.crypto.randomUUID() },
    });
  }
}

// Convert the page and worker clocks to the same monotonic timeline.
function permissionEventTime() {
  return performance.timeOrigin + performance.now();
}

function activatedAfter(settings, lostAt) {
  return typeof settings.activatedAt === 'number' && Number.isFinite(settings.activatedAt)
    && settings.activatedAt > lostAt;
}

async function recordPermissionRevocation(chromeApi, revocationStore) {
  // The session mark wakes open tabs, while IndexedDB and local survive a restart.
  const [durableMark] = await Promise.allSettled([
    Promise.resolve().then(() => revocationStore.markRevoked()),
    Promise.resolve().then(() => chromeApi.storage.session.set({ [PERMISSION_REENABLE_KEY]: true })),
  ]);
  try {
    await persistDisabledSetting(chromeApi, await readGeminiSettings(chromeApi));
    return true;
  } catch {
    return durableMark.status === 'fulfilled';
  }
}

/** Handle optional permission removal even when all study tabs are closed. */
export function registerGeminiPermissionRevocation(
  chromeApi,
  locks = globalThis.navigator?.locks,
  revocationStore = createGeminiPermissionStore(),
) {
  let pendingLossAt = null;
  async function recordLoss(lostAt) {
    const recordedDurably = await recordPermissionRevocation(chromeApi, revocationStore);
    pendingLossAt = recordedDurably ? null : lostAt;
  }
  chromeApi?.permissions?.onRemoved?.addListener?.((removed) => {
    if (!(removed?.origins ?? []).includes(GEMINI_ORIGIN_PATTERN)) return;
    const lostAt = permissionEventTime();
    void withSettingsLock(locks, () => recordLoss(lostAt)).catch(() => {});
  });
  chromeApi?.permissions?.onAdded?.addListener?.((added) => {
    if (!(added?.origins ?? []).includes(GEMINI_ORIGIN_PATTERN)) return;
    void withSettingsLock(locks, async () => {
      const session = chromeApi.storage.session;
      const storedMark = await session.get(PERMISSION_REENABLE_KEY).catch(() => ({}));
      const sessionMarked = storedMark[PERMISSION_REENABLE_KEY] === true;
      if (pendingLossAt !== null && !sessionMarked) {
        const current = await readGeminiSettings(chromeApi).catch(() => null);
        // Re-grant notifications may be delivered after an explicit enable.
        if (current && activatedAfter(current, pendingLossAt)) pendingLossAt = null;
      }
      if (sessionMarked || pendingLossAt !== null) {
        await recordLoss(pendingLossAt ?? permissionEventTime());
      } else if (await revocationStore.needsEnable()) {
        await persistDisabledSetting(chromeApi, await readGeminiSettings(chromeApi));
      }
    }).catch(() => {
      // An unsuccessful retry leaves any existing marks and the in-memory retry intact.
    });
  });
}

/** @param {unknown} modelId */
export function isValidGeminiModel(modelId) {
  return typeof modelId === 'string'
    && MODEL_ID_PATTERN.test(modelId)
    && GEMINI_MODELS.some(item => item.id === modelId);
}

/** @param {any} chromeApi */
export async function hasGeminiPermission(chromeApi) {
  try {
    return Boolean(await chromeApi?.permissions?.contains?.(GEMINI_PERMISSIONS));
  } catch {
    return false;
  }
}

/** @param {any} chromeApi */
export async function requestGeminiPermission(chromeApi) {
  try {
    return Boolean(await chromeApi?.permissions?.request?.(GEMINI_PERMISSIONS));
  } catch {
    return false;
  }
}

/**
 * Verify whether persistent local storage of an API key is running in a trusted extension page.
 * @param {Window | null | undefined} win
 * @param {any} chromeApi
 */
export function isTrustedExtensionContext(win, chromeApi) {
  return Boolean(chromeApi?.storage?.local && win?.location?.protocol === 'chrome-extension:');
}

function isPlainObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

/**
 * Extract candidate JSON text safely from a Gemini generateContent response body.
 * @param {any} payload
 */
function extractCandidateJsonText(payload) {
  if (!isPlainObject(payload)) {
    return { ok: false, code: 'invalid-schema', message: 'Invalid Google AI response.' };
  }
  if (payload.promptFeedback?.blockReason) {
    return {
      ok: false,
      code: 'empty-or-blocked',
      message: 'Request blocked by Google AI safety filters. Edit the input or use Copy prompt.',
    };
  }
  const candidates = Array.isArray(payload.candidates) ? payload.candidates : [];
  if (!candidates.length) {
    return {
      ok: false,
      code: 'empty-or-blocked',
      message: 'Google AI returned no content (empty or blocked).',
    };
  }
  const first = candidates[0];
  if (first?.finishReason && ['SAFETY', 'BLOCKLIST', 'PROHIBITED_CONTENT', 'RECITATION'].includes(first.finishReason)) {
    return {
      ok: false,
      code: 'empty-or-blocked',
      message: 'Google AI response was blocked by safety policies.',
    };
  }
  const parts = Array.isArray(first?.content?.parts) ? first.content.parts : [];
  const text = parts.map((p) => (typeof p?.text === 'string' ? p.text : '')).join('').trim();
  if (!text) {
    return {
      ok: false,
      code: 'empty-or-blocked',
      message: 'Google AI returned an empty response.',
    };
  }
  if (text.length > MAX_GEMINI_OUTPUT_CHARS) {
    return {
      ok: false,
      code: 'invalid-schema',
      message: 'Google AI response exceeded the safe length limit.',
    };
  }
  return { ok: true, text };
}

/**
 * Create a single shared Google AI connector instance for the Study page.
 *
 * @param {{
 *   window?: Window | null,
 *   chromeApi?: any,
 *   fetchFn?: typeof fetch,
 *   timeoutMs?: number,
 *   revocationStore?: ReturnType<typeof createGeminiPermissionStore>,
 * }} [options]
 */
export function createGeminiConnector({
  window: win = globalThis.window ?? null,
  chromeApi = /** @type {any} */ (globalThis).chrome,
  fetchFn = (...args) => globalThis.fetch(...args),
  timeoutMs = DEFAULT_GEMINI_TIMEOUT_MS,
  revocationStore = createGeminiPermissionStore({ indexedDB: win?.indexedDB ?? globalThis.indexedDB }),
} = {}) {
  let enabled = false;
  let model = DEFAULT_GEMINI_MODEL;
  let rememberKey = false;
  let permissionGranted = false;
  let permissionVersion = 0;
  let permissionLossVersion = 0;
  let handledMissingPermission = false;
  let requiresEnable = false;
  let unrecordedLossAt = null;
  let enabling = false;
  let memoryKey = '';
  let sessionEpoch = 0;

  /** @type {Set<AbortController>} */
  const activeControllers = new Set();
  /** @type {Set<() => void>} */
  const listeners = new Set();

  function notify() {
    for (const fn of listeners) {
      try {
        fn();
      } catch {
        // Keep other UI subscribers running cleanly.
      }
    }
  }

  function invalidateActiveSession() {
    sessionEpoch += 1;
    for (const controller of activeControllers) {
      try {
        controller.abort();
      } catch {
        // Ignore abort errors on already-settled controllers.
      }
    }
    activeControllers.clear();
  }

  const local = chromeApi?.storage?.local;
  const session = chromeApi?.storage?.session;
  let settings = {};
  let trustedPersistenceAvailable = false;
  let syncingFailed = false;
  let permissionStoreUnavailable = false;
  let pendingChanges = 0;
  let mutationQueue = Promise.resolve();
  let syncQueue = Promise.resolve(false);
  let initPromise;

  async function readStorage(area, key) {
    return (await area.get(key))?.[key];
  }

  async function restrictLocalAccess() {
    if (!isTrustedExtensionContext(win, chromeApi)) return;
    try {
      await local.setAccessLevel({ accessLevel: 'TRUSTED_CONTEXTS' });
      trustedPersistenceAvailable = true;
    } catch {
      trustedPersistenceAvailable = false;
    }
  }

  function readKey(record, revision) {
    if (revision === undefined && typeof record === 'string') return record.trim();
    if (typeof revision === 'string' && record?.revision === revision && typeof record.key === 'string') {
      return record.key;
    }
    return '';
  }

  const locks = win?.navigator?.locks;

  async function readSharedState() {
    const stored = await readStorage(local, SETTINGS_STORAGE_KEY);
    const next = isPlainObject(stored) ? stored : {};
    let key = '';
    if (next.keyRevision !== null) {
      key = readKey(await readStorage(session, SESSION_KEY_STORAGE_KEY), next.keyRevision);
      if (!key && next.rememberKey && trustedPersistenceAvailable) {
        key = readKey(await readStorage(local, LOCAL_KEY_STORAGE_KEY), next.keyRevision);
      }
    }
    const markedForSession = await readStorage(session, PERMISSION_REENABLE_KEY) === true;
    let reenable = markedForSession;
    let unavailable = false;
    if (!reenable && next.enabled === true) {
      try {
        reenable = await revocationStore.needsEnable();
      } catch {
        unavailable = true;
      }
    }
    if (!locks) {
      const after = await readStorage(local, SETTINGS_STORAGE_KEY);
      if (JSON.stringify(stored) !== JSON.stringify(after)) throw new Error('Settings changed while reading');
    }
    return { settings: next, key, reenable, permissionStoreUnavailable: unavailable };
  }

  function useSharedState(state) {
    const next = state.settings;
    const nextModel = normalizeGeminiModel(next.model);
    const nextEnabled = next.enabled === true;
    const nextRemember = next.rememberKey === true && trustedPersistenceAvailable;
    const changed = syncingFailed || permissionStoreUnavailable !== state.permissionStoreUnavailable
      || enabled !== nextEnabled || model !== nextModel
      || requiresEnable !== state.reenable
      || memoryKey !== state.key || rememberKey !== nextRemember
      || settings.keyRevision !== next.keyRevision || settings.settingsRevision !== next.settingsRevision;
    if (unrecordedLossAt !== null && !state.reenable && !state.permissionStoreUnavailable
      && activatedAfter(next, unrecordedLossAt)) {
      unrecordedLossAt = null;
    }
    syncingFailed = false;
    permissionStoreUnavailable = state.permissionStoreUnavailable;
    settings = next;
    enabled = nextEnabled;
    requiresEnable = state.reenable;
    model = nextModel;
    memoryKey = state.key;
    rememberKey = nextRemember;
    if (changed) invalidateActiveSession();
    return changed;
  }

  function syncState() {
    const task = syncQueue.then(async () => {
      if (pendingChanges) return false;
      const epoch = sessionEpoch;
      try {
        const state = await withSettingsLock(locks, readSharedState, 'shared');
        if (epoch !== sessionEpoch || pendingChanges) return false;
        if (useSharedState(state)) notify();
        return !permissionStoreUnavailable;
      } catch {
        if (epoch !== sessionEpoch || pendingChanges) return false;
        if (!syncingFailed) {
          syncingFailed = true;
          memoryKey = '';
          invalidateActiveSession();
          notify();
        }
        return false;
      }
    });
    syncQueue = task;
    return task;
  }

  async function init() {
    await (initPromise ??= initialize());
    return getStatus();
  }

  async function initialize() {
    chromeApi?.storage?.onChanged?.addListener?.((changes, area) => {
      const changed = (area === 'local' && (SETTINGS_STORAGE_KEY in changes || LOCAL_KEY_STORAGE_KEY in changes))
        || (area === 'session' && (SESSION_KEY_STORAGE_KEY in changes || PERMISSION_REENABLE_KEY in changes));
      if (changed && !pendingChanges) void syncState();
    });

    chromeApi?.permissions?.onRemoved?.addListener?.((removed) => {
      if (!(removed?.origins ?? []).includes(GEMINI_ORIGIN_PATTERN)) return;
      void markPermissionLost(true);
    });

    chromeApi?.permissions?.onAdded?.addListener?.((added) => {
      if (!(added?.origins ?? []).includes(GEMINI_ORIGIN_PATTERN)) return;
      permissionVersion += 1;
      permissionGranted = true;
      handledMissingPermission = false;
      notify();
    });

    await restrictLocalAccess();
    await refreshPermission();
  }

  function keyCleanupPending() {
    return settings.keyRevision === null
      || (settings.rememberKey === true && !trustedPersistenceAvailable);
  }

  function isEnabled() {
    return enabled && !requiresEnable && unrecordedLossAt === null;
  }

  function getStatus() {
    const active = isEnabled() && permissionGranted;
    return {
      enabled: active,
      model,
      rememberKey,
      hasKey: Boolean(memoryKey),
      keyCleanupPending: keyCleanupPending(),
      storageUnavailable: syncingFailed || permissionStoreUnavailable,
      storageMessage: syncingFailed || permissionStoreUnavailable ? GEMINI_STORAGE_UNAVAILABLE_MESSAGE
        : keyCleanupPending() ? GEMINI_KEY_CLEANUP_MESSAGE : '',
      permissionGranted,
      trustedPersistenceAvailable,
      sessionEpoch,
      busy: pendingChanges > 0,
      ready: active && Boolean(memoryKey) && !pendingChanges
        && !syncingFailed && !permissionStoreUnavailable && !keyCleanupPending(),
    };
  }

  async function refreshPermission() {
    const version = permissionVersion;
    await syncState();
    if (enabling || version !== permissionVersion) return permissionGranted;
    const granted = await hasGeminiPermission(chromeApi);
    if (enabling || version !== permissionVersion) return permissionGranted;
    if (!granted) await markPermissionLost();
    else {
      permissionGranted = true;
      handledMissingPermission = false;
    }
    notify();
    return permissionGranted;
  }

  async function markPermissionLost(observedRevocation = false) {
    permissionVersion += 1;
    permissionLossVersion += 1;
    const wasGranted = permissionGranted;
    permissionGranted = false;
    // On startup, a known disabled installation may never have granted permission.
    const settingsUnknown = syncingFailed && typeof local?.get === 'function';
    const knownLoss = handledMissingPermission && requiresEnable && !observedRevocation && !wasGranted && !enabling;
    if (knownLoss || !(observedRevocation || wasGranted || enabled || enabling || settingsUnknown)) {
      notify();
      return;
    }
    handledMissingPermission = true;
    const lostAt = observedRevocation ? permissionEventTime() : unrecordedLossAt ?? permissionEventTime();
    unrecordedLossAt = lostAt;
    await runSettingsMutation(async () => {
      const recordedDurably = await recordPermissionRevocation(chromeApi, revocationStore);
      if (recordedDurably && unrecordedLossAt === lostAt) unrecordedLossAt = null;
      return { ok: recordedDurably };
    }, 'Google AI must be re-enabled after permission was revoked.');
  }

  async function writeSettings(next) {
    await local.set({ [SETTINGS_STORAGE_KEY]: next });
  }

  // Use the same lock in all study tabs. A credential change marks settings before touching
  // either copy of the key so a failed or interrupted write cannot reactivate an older key.
  function changeSettings(update, failureMessage) {
    return runSettingsMutation(async () => update(await readSharedState()), failureMessage);
  }

  function runSettingsMutation(mutate, failureMessage) {
    ++pendingChanges;
    invalidateActiveSession();
    notify();
    const run = async () => {
      try {
        return await withSettingsLock(locks, mutate);
      } catch {
        return { ok: false, message: failureMessage };
      } finally {
        --pendingChanges;
        if (!pendingChanges) await syncState();
        notify();
      }
    };
    const task = mutationQueue.then(run);
    mutationQueue = task.then(() => {});
    return task;
  }

  /** Request permission on the user's click, before queueing the settings write. */
  async function enable() {
    const activatedAt = permissionEventTime();
    const epoch = sessionEpoch;
    const lossVersion = permissionLossVersion;
    permissionVersion += 1;
    enabling = true;
    let granted;
    try {
      granted = (await hasGeminiPermission(chromeApi)) || (await requestGeminiPermission(chromeApi));
    } finally {
      enabling = false;
    }
    if (epoch !== sessionEpoch || pendingChanges) {
      return { ok: false, message: 'Google AI settings changed. Please try enabling again.' };
    }
    permissionGranted = granted;
    if (granted) handledMissingPermission = false;
    if (!granted) {
      notify();
      return {
        ok: false,
        code: 'permission-denied',
        message: 'Permission for generativelanguage.googleapis.com was not granted. You can still study offline or copy prompts.',
      };
    }
    return changeSettings(async ({ settings: current, reenable, permissionStoreUnavailable }) => {
      if (permissionStoreUnavailable) {
        return { ok: false, message: GEMINI_STORAGE_UNAVAILABLE_MESSAGE };
      }
      if (lossVersion !== permissionLossVersion) {
        return { ok: false, message: 'Google AI permission changed. Click Enable again.' };
      }
      // Keep the durable mark until all other writes succeed.
      await revocationStore.markRevoked();
      await writeSettings({ ...current, enabled: true, settingsRevision: globalThis.crypto.randomUUID(), activatedAt });
      if (reenable) await session.remove(PERMISSION_REENABLE_KEY);
      if (lossVersion !== permissionLossVersion) {
        return { ok: false, message: 'Google AI permission changed. Click Enable again.' };
      }
      await revocationStore.clear();
      if (lossVersion !== permissionLossVersion) {
        return { ok: false, message: 'Google AI permission changed. Click Enable again.' };
      }
      unrecordedLossAt = null;
      return { ok: true, message: 'Google AI enabled. In Lesson or Review, preview listening errors and confirm before sending.' };
    }, 'Could not save Google AI enabled state. Please try again.');
  }

  function disable() {
    return runSettingsMutation(async () => {
      const current = await readGeminiSettings(chromeApi);
      if (current.enabled === true) {
        await writeSettings({ ...current, enabled: false, settingsRevision: globalThis.crypto.randomUUID() });
      }
      return { ok: true, message: 'Google AI disabled. Pending requests were cancelled.' };
    }, 'Could not save Google AI disabled state across tabs. Please try again.');
  }

  async function setModel(nextModel) {
    if (!isValidGeminiModel(nextModel)) {
      return { ok: false, message: 'Selected Google AI model is not supported.' };
    }
    return changeSettings(async ({ settings: current }) => {
      if (current.model !== nextModel) {
        await writeSettings({ ...current, model: nextModel, settingsRevision: globalThis.crypto.randomUUID() });
      }
      return { ok: true, model: nextModel };
    }, 'Could not save Google AI model. Please try again.');
  }

  async function storeKey(current, key, remember) {
    const sessionAction = key ? 'set' : 'remove';
    const localAction = key && remember ? 'set' : 'remove';
    if (typeof session?.[sessionAction] !== 'function' || typeof local?.[localAction] !== 'function') {
      throw new Error('Required key storage is unavailable');
    }
    const revision = globalThis.crypto.randomUUID();
    const record = { revision, key };
    await writeSettings({ ...current, rememberKey: false, keyRevision: null });
    if (key) await session.set({ [SESSION_KEY_STORAGE_KEY]: record });
    else await session.remove(SESSION_KEY_STORAGE_KEY);

    if (key && remember) await local.set({ [LOCAL_KEY_STORAGE_KEY]: record });
    else await local.remove(LOCAL_KEY_STORAGE_KEY);
    await writeSettings({ ...current, rememberKey: remember, keyRevision: revision });
  }

  async function setApiKey(rawKey, opts = {}) {
    const key = typeof rawKey === 'string' ? rawKey.trim() : '';
    if (!key || key.length > 256 || /\s/u.test(key)) {
      return { ok: false, message: 'Enter a valid Gemini API key (max 256 characters, no spaces).' };
    }
    return changeSettings(async ({ settings: current }) => {
      const wantRemember = opts.remember ?? current.rememberKey;
      const remembered = Boolean(wantRemember && trustedPersistenceAvailable);
      await storeKey(current, key, remembered);
      return {
        ok: true,
        remembered,
        message: remembered
          ? 'Key saved and remembered on this device.'
          : wantRemember
            ? 'Key saved for this session. This browser does not allow restricted local storage.'
            : 'Key saved for this browser session.',
      };
    }, 'Could not save Google AI key. Try saving again or clear any leftover key.');
  }

  async function setRememberKey(nextRemember) {
    if (nextRemember && !trustedPersistenceAvailable) {
      return { ok: false, message: 'This browser only supports session storage for API keys.' };
    }
    const remember = Boolean(nextRemember);
    return changeSettings(async ({ settings: current, key }) => {
      await storeKey(current, key, remember);
      return {
        ok: true,
        remembered: remember,
        message: remember
          ? 'Remember key on this device enabled.'
          : 'Remember key disabled. Key is kept for this session only.',
      };
    }, 'Could not update key storage preference. Please try again.');
  }

  function clearKey() {
    const observedRevision = settings.keyRevision;
    return runSettingsMutation(async () => {
      const current = await readGeminiSettings(chromeApi);
      if (current.keyRevision !== observedRevision) {
        return { ok: false, message: 'Key changed in another tab. Check and click Clear key again if needed.' };
      }
      await storeKey(current, '', false);
      return { ok: true, message: 'Cleared Google AI key from this session and device.' };
    }, 'Could not clear Google AI key completely. Click Clear key to retry.');
  }

  /**
   * Execute a single user-confirmed structured JSON request to Gemini.
   * Caller MUST enforce preview-before-send and pass `validate` for local JSON verification.
   *
   * @template T
   * @param {{
   *   systemInstruction: string,
   *   userText: string,
   *   responseSchema: Record<string, unknown>,
   *   validate: (parsed: unknown) => {ok: true, data: T} | {ok: false, message: string},
   *   signal?: AbortSignal,
   *   expectedEpoch?: number,
   *   maxOutputTokens?: number,
   * }} request
   * @returns {Promise<
   *   | {ok: true, data: T, model: string, epoch: number}
   *   | {ok: false, code: string, status?: number, stale?: boolean, message: string}
   * >}
   */
  async function sendStructured({
    systemInstruction,
    userText,
    responseSchema,
    validate,
    signal,
    expectedEpoch = sessionEpoch,
    maxOutputTokens = 4096,
  }) {
    const requestEpoch = sessionEpoch;
    const staleResult = {
      ok: false,
      code: 'cancelled',
      stale: true,
      message: 'Google AI session changed. Preview the content and confirm again.',
    };
    const synced = await syncState();
    if (!synced && (syncingFailed || permissionStoreUnavailable)) {
      return { ok: false, code: 'storage-unavailable', message: GEMINI_STORAGE_UNAVAILABLE_MESSAGE };
    }
    if (!synced || signal?.aborted) return staleResult;
    if (keyCleanupPending()) {
      return { ok: false, code: 'key-cleanup', message: GEMINI_KEY_CLEANUP_MESSAGE };
    }
    if (sessionEpoch !== requestEpoch) return staleResult;
    if (!isEnabled()) {
      return {
        ok: false,
        code: 'disabled',
        message: 'Google AI is off. Enable it in Settings or use Copy prompt.',
      };
    }
    if (!memoryKey) {
      return {
        ok: false,
        code: 'missing-key',
        message: 'No Gemini API key set. Add your key in Settings or use Copy prompt.',
      };
    }
    if (requestEpoch !== expectedEpoch) return staleResult;
    const granted = await hasGeminiPermission(chromeApi);
    if (!await syncState() || sessionEpoch !== requestEpoch || signal?.aborted) return staleResult;
    if (!granted) {
      await markPermissionLost();
      return {
        ok: false,
        code: 'permission-revoked',
        message: 'Permission for generativelanguage.googleapis.com was revoked or not granted. Re-enable Google AI or use Copy prompt.',
      };
    }
    permissionGranted = true;
    const modelConfig = GEMINI_MODELS.find(item => item.id === model);
    if (!modelConfig) {
      return {
        ok: false,
        code: 'invalid-model',
        message: 'Invalid Google AI model configuration.',
      };
    }
    if (typeof userText !== 'string' || !userText.trim() || userText.length > MAX_GEMINI_INPUT_CHARS) {
      return {
        ok: false,
        code: 'input-limit',
        message: `Input is empty or exceeds the ${MAX_GEMINI_INPUT_CHARS.toLocaleString('en-US')}-character limit.`,
      };
    }

    const requestModel = model;
    const apiKeySnapshot = memoryKey;
    const endpoint = new URL(`/v1beta/models/${encodeURIComponent(requestModel)}:generateContent`, GEMINI_API_ORIGIN);
    if (endpoint.origin !== GEMINI_API_ORIGIN || endpoint.protocol !== 'https:' || endpoint.search) {
      return {
        ok: false,
        code: 'invalid-endpoint',
        message: 'Invalid Google AI endpoint URL.',
      };
    }

    const controller = new AbortController();
    activeControllers.add(controller);
    let timedOut = false;
    let callerAborted = false;

    const onCallerAbort = () => {
      callerAborted = true;
      controller.abort();
    };
    if (signal) {
      if (signal.aborted) {
        activeControllers.delete(controller);
        return { ok: false, code: 'cancelled', stale: true, message: 'Request cancelled.' };
      }
      signal.addEventListener('abort', onCallerAbort, { once: true });
    }

    const timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, timeoutMs);

    try {
      const response = await fetchFn(endpoint.toString(), {
        method: 'POST',
        redirect: 'error',
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKeySnapshot,
        },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{ text: systemInstruction }],
          },
          contents: [
            {
              role: 'user',
              parts: [{ text: userText }],
            },
          ],
          generationConfig: {
            responseFormat: { text: { mimeType: 'APPLICATION_JSON', schema: toJsonSchema(responseSchema) } },
            maxOutputTokens,
            thinkingConfig: { thinkingLevel: modelConfig.thinkingLevel },
          },
        }),
      });

      if (timedOut) throw new Error('Gemini request timed out');
      if (!await syncState() || requestEpoch !== sessionEpoch || callerAborted) return staleResult;

      if (!response.ok) {
        const status = response.status;
        if (status === 400) {
          return { ok: false, code: 'http-400', status, message: 'Google AI rejected the request (400). Check the model or input.' };
        }
        if (status === 401) {
          return { ok: false, code: 'http-401', status, message: 'Gemini API key is invalid or expired (401).' };
        }
        if (status === 403) {
          return { ok: false, code: 'http-403', status, message: 'Gemini API key was denied access (403).' };
        }
        if (status === 429) {
          return { ok: false, code: 'http-429', status, message: 'Google AI rate limit reached (429). Wait a moment and retry, or copy the prompt.' };
        }
        return {
          ok: false,
          code: 'http-error',
          status,
          message: `Google AI returned error ${status}. Try again or use Copy prompt.`,
        };
      }

      let rawBody;
      try {
        rawBody = await response.json();
      } catch {
        if (timedOut || requestEpoch !== sessionEpoch || callerAborted) throw new Error('Gemini request ended');
        return { ok: false, code: 'invalid-schema', message: 'Google AI response was not valid JSON.' };
      }

      if (timedOut) throw new Error('Gemini request timed out');
      if (!await syncState() || requestEpoch !== sessionEpoch || callerAborted) return staleResult;

      if (rawBody?.candidates?.[0]?.finishReason === 'MAX_TOKENS') {
        return { ok: false, code: 'output-limit', message: 'Google AI response exceeded the limit. Select a shorter range or use Copy prompt.' };
      }
      const extracted = extractCandidateJsonText(rawBody);
      if (!extracted.ok) {
        return { ok: false, code: extracted.code, message: extracted.message };
      }

      let parsedCandidate;
      try {
        parsedCandidate = JSON.parse(extracted.text);
      } catch {
        return { ok: false, code: 'invalid-schema', message: 'Google AI returned malformed JSON.' };
      }

      const checked = validate(parsedCandidate);
      if (!checked.ok) {
        return { ok: false, code: 'invalid-schema', message: checked.message };
      }

      return {
        ok: true,
        data: checked.data,
        model: requestModel,
        epoch: requestEpoch,
      };
    } catch {
      if (timedOut) {
        return {
          ok: false,
          code: 'timeout',
          message: 'Google AI request timed out. Retry or use Copy prompt.',
        };
      }
      if (callerAborted || requestEpoch !== sessionEpoch || controller.signal.aborted) {
        return {
          ok: false,
          code: 'cancelled',
          stale: true,
          message: 'Cancelled pending Google AI request.',
        };
      }
      return {
        ok: false,
        code: 'network',
        message: 'Could not connect to Google AI (offline or blocked redirect). Try again or use Copy prompt.',
      };
    } finally {
      clearTimeout(timer);
      if (signal) signal.removeEventListener('abort', onCallerAbort);
      activeControllers.delete(controller);
    }
  }

  /** @param {() => void} listener */
  function subscribe(listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  }

  return {
    init,
    getStatus,
    refreshPermission,
    enable,
    disable,
    setModel,
    setApiKey,
    setRememberKey,
    clearKey,
    sendStructured,
    subscribe,
  };
}
