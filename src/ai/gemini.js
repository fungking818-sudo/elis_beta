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
  { id: 'gemini-3.5-flash-lite', tier: 'light', thinkingLevel: 'MINIMAL', label: 'Nhanh · gemini-3.5-flash-lite' },
  { id: 'gemini-3.8-flash', tier: 'strong', thinkingLevel: 'LOW', label: 'Sâu · gemini-3.8-flash' },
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

const GEMINI_KEY_CLEANUP_MESSAGE = 'Khóa cần xử lý. Hãy mở mục Google AI để xóa hoặc lưu lại khóa.';
const GEMINI_STORAGE_UNAVAILABLE_MESSAGE = 'Chưa đọc được cài đặt Google AI. Hãy thử lại hoặc dùng Sao chép prompt.';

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
    return { ok: false, code: 'invalid-schema', message: 'Phản hồi Google AI không hợp lệ.' };
  }
  if (payload.promptFeedback?.blockReason) {
    return {
      ok: false,
      code: 'empty-or-blocked',
      message: 'Yêu cầu bị bộ lọc an toàn của Google AI từ chối. Bạn có thể sửa lại nội dung hoặc dùng Sao chép prompt.',
    };
  }
  const candidates = Array.isArray(payload.candidates) ? payload.candidates : [];
  if (!candidates.length) {
    return {
      ok: false,
      code: 'empty-or-blocked',
      message: 'Google AI không trả về nội dung phản hồi (trống hoặc bị chặn).',
    };
  }
  const first = candidates[0];
  if (first?.finishReason && ['SAFETY', 'BLOCKLIST', 'PROHIBITED_CONTENT', 'RECITATION'].includes(first.finishReason)) {
    return {
      ok: false,
      code: 'empty-or-blocked',
      message: 'Phản hồi Google AI bị chặn theo chính sách an toàn.',
    };
  }
  const parts = Array.isArray(first?.content?.parts) ? first.content.parts : [];
  const text = parts.map((p) => (typeof p?.text === 'string' ? p.text : '')).join('').trim();
  if (!text) {
    return {
      ok: false,
      code: 'empty-or-blocked',
      message: 'Google AI trả về phản hồi trống.',
    };
  }
  if (text.length > MAX_GEMINI_OUTPUT_CHARS) {
    return {
      ok: false,
      code: 'invalid-schema',
      message: 'Phản hồi Google AI vượt quá giới hạn độ dài an toàn.',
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
    }, 'Google AI cần được bật lại sau khi quyền bị thu hồi.');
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
      return { ok: false, message: 'Cài đặt Google AI đã thay đổi. Hãy thử bật lại.' };
    }
    permissionGranted = granted;
    if (granted) handledMissingPermission = false;
    if (!granted) {
      notify();
      return {
        ok: false,
        code: 'permission-denied',
        message: 'Chưa cấp quyền kết nối generativelanguage.googleapis.com. Bạn vẫn có thể học tại máy hoặc sao chép prompt.',
      };
    }
    return changeSettings(async ({ settings: current, reenable, permissionStoreUnavailable }) => {
      if (permissionStoreUnavailable) {
        return { ok: false, message: GEMINI_STORAGE_UNAVAILABLE_MESSAGE };
      }
      if (lossVersion !== permissionLossVersion) {
        return { ok: false, message: 'Quyền Google AI đã thay đổi. Hãy bấm Bật lại.' };
      }
      // Keep the durable mark until all other writes succeed.
      await revocationStore.markRevoked();
      await writeSettings({ ...current, enabled: true, settingsRevision: globalThis.crypto.randomUUID(), activatedAt });
      if (reenable) await session.remove(PERMISSION_REENABLE_KEY);
      if (lossVersion !== permissionLossVersion) {
        return { ok: false, message: 'Quyền Google AI đã thay đổi. Hãy bấm Bật lại.' };
      }
      await revocationStore.clear();
      if (lossVersion !== permissionLossVersion) {
        return { ok: false, message: 'Quyền Google AI đã thay đổi. Hãy bấm Bật lại.' };
      }
      unrecordedLossAt = null;
      return { ok: true, message: 'Đã bật Google AI. Trong Buổi học hoặc Ôn tập, xem trước lỗi nghe rồi xác nhận gửi khi cần.' };
    }, 'Chưa lưu được trạng thái bật Google AI. Hãy thử lại.');
  }

  function disable() {
    return runSettingsMutation(async () => {
      const current = await readGeminiSettings(chromeApi);
      if (current.enabled === true) {
        await writeSettings({ ...current, enabled: false, settingsRevision: globalThis.crypto.randomUUID() });
      }
      return { ok: true, message: 'Đã tắt Google AI. Các yêu cầu đang chờ đã được hủy.' };
    }, 'Chưa lưu được trạng thái tắt Google AI trên các tab. Hãy thử lại.');
  }

  async function setModel(nextModel) {
    if (!isValidGeminiModel(nextModel)) {
      return { ok: false, message: 'Tên model Google AI không nằm trong danh mục hỗ trợ.' };
    }
    return changeSettings(async ({ settings: current }) => {
      if (current.model !== nextModel) {
        await writeSettings({ ...current, model: nextModel, settingsRevision: globalThis.crypto.randomUUID() });
      }
      return { ok: true, model: nextModel };
    }, 'Chưa lưu được model Google AI. Hãy thử lại.');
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
      return { ok: false, message: 'Hãy nhập khóa Gemini API hợp lệ, tối đa 256 ký tự và không có khoảng trắng.' };
    }
    return changeSettings(async ({ settings: current }) => {
      const wantRemember = opts.remember ?? current.rememberKey;
      const remembered = Boolean(wantRemember && trustedPersistenceAvailable);
      await storeKey(current, key, remembered);
      return {
        ok: true,
        remembered,
        message: remembered
          ? 'Đã lưu khóa và nhớ trên máy này.'
          : wantRemember
            ? 'Đã lưu khóa cho phiên hiện tại. Trình duyệt chưa cho phép giới hạn vùng lưu trên máy.'
            : 'Đã lưu khóa cho phiên trình duyệt hiện tại.',
      };
    }, 'Chưa lưu được khóa Google AI. Hãy thử lưu lại hoặc xóa bản lưu còn sót.');
  }

  async function setRememberKey(nextRemember) {
    if (nextRemember && !trustedPersistenceAvailable) {
      return { ok: false, message: 'Trình duyệt chưa cho phép giới hạn vùng lưu trên máy. Khóa chỉ giữ theo phiên.' };
    }
    const remember = Boolean(nextRemember);
    return changeSettings(async ({ settings: current, key }) => {
      await storeKey(current, key, remember);
      return {
        ok: true,
        remembered: remember,
        message: remember
          ? 'Đã bật tùy chọn nhớ khóa trên máy này.'
          : 'Đã tắt nhớ khóa trên máy. Khóa chỉ giữ theo phiên.',
      };
    }, 'Chưa thay đổi được cách lưu khóa. Hãy thử lại.');
  }

  function clearKey() {
    const observedRevision = settings.keyRevision;
    return runSettingsMutation(async () => {
      const current = await readGeminiSettings(chromeApi);
      if (current.keyRevision !== observedRevision) {
        return { ok: false, message: 'Khóa đã đổi ở tab khác. Hãy kiểm tra và bấm Xóa khóa lần nữa nếu cần.' };
      }
      await storeKey(current, '', false);
      return { ok: true, message: 'Đã xóa khóa Google AI khỏi phiên và máy này.' };
    }, 'Chưa xóa hết khóa Google AI. Hãy bấm Xóa khóa để thử lại.');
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
      message: 'Phiên Google AI đã thay đổi. Hãy xem trước nội dung rồi xác nhận lại.',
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
        message: 'Google AI đang tắt. Hãy bật ở mục Google AI (tùy chọn) hoặc dùng Sao chép prompt.',
      };
    }
    if (!memoryKey) {
      return {
        ok: false,
        code: 'missing-key',
        message: 'Chưa có khóa Gemini API. Hãy nhập khóa ở mục Google AI (tùy chọn) hoặc dùng Sao chép prompt.',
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
        message: 'Quyền kết nối generativelanguage.googleapis.com đã bị thu hồi hoặc chưa cấp. Hãy bật lại Google AI hoặc dùng Sao chép prompt.',
      };
    }
    permissionGranted = true;
    const modelConfig = GEMINI_MODELS.find(item => item.id === model);
    if (!modelConfig) {
      return {
        ok: false,
        code: 'invalid-model',
        message: 'Cấu hình model Google AI không hợp lệ.',
      };
    }
    if (typeof userText !== 'string' || !userText.trim() || userText.length > MAX_GEMINI_INPUT_CHARS) {
      return {
        ok: false,
        code: 'input-limit',
        message: `Dữ liệu gửi vượt giới hạn ${MAX_GEMINI_INPUT_CHARS.toLocaleString('vi-VN')} ký tự hoặc đang trống.`,
      };
    }

    const requestModel = model;
    const apiKeySnapshot = memoryKey;
    const endpoint = new URL(`/v1beta/models/${encodeURIComponent(requestModel)}:generateContent`, GEMINI_API_ORIGIN);
    if (endpoint.origin !== GEMINI_API_ORIGIN || endpoint.protocol !== 'https:' || endpoint.search) {
      return {
        ok: false,
        code: 'invalid-endpoint',
        message: 'Địa chỉ kết nối Google AI không hợp lệ.',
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
        return { ok: false, code: 'cancelled', stale: true, message: 'Yêu cầu đã được hủy.' };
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
          return { ok: false, code: 'http-400', status, message: 'Google AI từ chối yêu cầu (400). Hãy kiểm tra cấu hình model hoặc dữ liệu gửi.' };
        }
        if (status === 401) {
          return { ok: false, code: 'http-401', status, message: 'Khóa Gemini API không hợp lệ hoặc đã hết hiệu lực (401).' };
        }
        if (status === 403) {
          return { ok: false, code: 'http-403', status, message: 'Khóa Gemini API bị từ chối quyền truy cập (403).' };
        }
        if (status === 429) {
          return { ok: false, code: 'http-429', status, message: 'Đã chạm giới hạn lượt gọi Google AI (429). Hãy chờ một lát rồi bấm gửi lại hoặc sao chép prompt.' };
        }
        return {
          ok: false,
          code: 'http-error',
          status,
          message: `Google AI trả về mã lỗi ${status}. Hãy thử lại hoặc dùng Sao chép prompt.`,
        };
      }

      let rawBody;
      try {
        rawBody = await response.json();
      } catch {
        if (timedOut || requestEpoch !== sessionEpoch || callerAborted) throw new Error('Gemini request ended');
        return { ok: false, code: 'invalid-schema', message: 'Phản hồi từ Google AI không phải JSON hợp lệ.' };
      }

      if (timedOut) throw new Error('Gemini request timed out');
      if (!await syncState() || requestEpoch !== sessionEpoch || callerAborted) return staleResult;

      if (rawBody?.candidates?.[0]?.finishReason === 'MAX_TOKENS') {
        return { ok: false, code: 'output-limit', message: 'Phản hồi Google AI vượt giới hạn. Hãy chọn đoạn ngắn hơn hoặc dùng Sao chép prompt.' };
      }
      const extracted = extractCandidateJsonText(rawBody);
      if (!extracted.ok) {
        return { ok: false, code: extracted.code, message: extracted.message };
      }

      let parsedCandidate;
      try {
        parsedCandidate = JSON.parse(extracted.text);
      } catch {
        return { ok: false, code: 'invalid-schema', message: 'Nội dung trả về từ Google AI không đúng cú pháp JSON.' };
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
          message: 'Quá thời gian chờ phản hồi từ Google AI. Bạn có thể bấm gửi lại hoặc sao chép prompt.',
        };
      }
      if (callerAborted || requestEpoch !== sessionEpoch || controller.signal.aborted) {
        return {
          ok: false,
          code: 'cancelled',
          stale: true,
          message: 'Đã hủy yêu cầu Google AI đang chờ.',
        };
      }
      return {
        ok: false,
        code: 'network',
        message: 'Không kết nối được Google AI (mất mạng hoặc chuyển hướng bị chặn). Bạn có thể thử lại hoặc sao chép prompt.',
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
