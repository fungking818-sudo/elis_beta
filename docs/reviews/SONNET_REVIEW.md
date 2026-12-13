# Claude review · Khóa và quyền Google AI sau 76dfbab

Claude đã xác nhận hàng ôn, bốn schema và enum `APPLICATION_JSON`. Mục 9.49 xử lý các điểm còn mở về tranh khóa và ghi thất bại khi thu hồi quyền.

## Nội dung rà lại

1. `syncState` và các thao tác ghi dùng chung Web Lock trong `src/ai/gemini.js`. Bản đọc đợi lần ghi hoàn tất. Xóa khóa đối chiếu revision đã thấy và từ chối nếu tab khác vừa tạo revision mới.
2. Nếu kho local không ghi được trạng thái tắt lúc mất quyền, Elis ghi dấu cần Bật lại trong kho phiên. Tab đang mở giữ thêm cờ cục bộ nếu cả hai lần ghi đều lỗi. Service worker thử ghi lại trạng thái tắt khi Chrome trả quyền. Lần bấm Bật thành công mới xóa dấu.
3. Hai ca hồi quy trong `tests/m2c_cases.js` dùng Web Locks của trình duyệt và giả lập dữ liệu kho, mạng, quyền. Kiểm cả lần đọc trong lúc giữ khóa ghi và lệnh Xóa theo bản cũ. Nhánh mất quyền mô phỏng cả Trang học mở và mọi Trang học đóng.

## Kiểm chứng

- Kịch bản độc lập trước/sau **0/4 → 4/4**. Ca 2c chạy riêng **16/16 Chrome** và **16/16 Edge**. Build **46 tệp**.
- Schema và model giữ theo tài liệu Google. Google ghi `minimal` là chế độ mặc định của Gemini 3.5 Flash-Lite. [Hướng dẫn chuyển đổi Google](https://aistudio.google.com/docs/whats-new-gemini-3.6#migrate-to-gemini-3-5-flash-lite)
- Hồi quy **251/251 Edge** và **251/251 Chrome** khi chạy lần lượt. Bản cài chưa được thử quyền trực tiếp và chưa gọi Gemini với khóa thật.

Nếu còn phát hiện, ghi vị trí, tác động và cách tái hiện.

Commit bản vá 0b35203 đã push lên origin/master.

## Diff từ 76dfbab

````diff
diff --git a/src/ai/gemini.js b/src/ai/gemini.js
index b9bdc47..1d4e455 100644
--- a/src/ai/gemini.js
+++ b/src/ai/gemini.js
@@ -51,30 +51,42 @@ const SETTINGS_STORAGE_KEY = 'elis_google_ai_settings_v1';
 const SESSION_KEY_STORAGE_KEY = 'elis_google_ai_api_key_v1';
 const LOCAL_KEY_STORAGE_KEY = 'elis_google_ai_remembered_key_v1';
 const GEMINI_SETTINGS_LOCK = 'elis-gemini-settings';
+const PERMISSION_REENABLE_KEY = 'elis_google_ai_permission_reenable_v1';

 const GEMINI_KEY_CLEANUP_MESSAGE = 'Khóa cần xử lý. Hãy mở mục Google AI để xóa hoặc lưu lại khóa.';
 const GEMINI_STORAGE_UNAVAILABLE_MESSAGE = 'Chưa đọc được cài đặt Google AI. Hãy thử lại hoặc dùng Sao chép prompt.';

-function withSettingsLock(locks, callback) {
-  return locks ? locks.request(GEMINI_SETTINGS_LOCK, callback) : callback();
+function withSettingsLock(locks, callback, mode = 'exclusive') {
+  return locks ? locks.request(GEMINI_SETTINGS_LOCK, { mode }, callback) : callback();
+}
+
+async function turnOffAfterPermissionLoss(chromeApi, current) {
+  if (current?.enabled !== true) return;
+  try {
+    await chromeApi.storage.local.set({
+      [SETTINGS_STORAGE_KEY]: { ...current, enabled: false, settingsRevision: globalThis.crypto.randomUUID() },
+    });
+  } catch {
+    // Keep re-granting a browser permission separate from explicitly enabling AI.
+    await chromeApi.storage.session.set({ [PERMISSION_REENABLE_KEY]: true });
+  }
 }

 /** Handle optional permission removal even when all study tabs are closed. */
 export function registerGeminiPermissionRevocation(chromeApi, locks = globalThis.navigator?.locks) {
-  chromeApi?.permissions?.onRemoved?.addListener?.((removed) => {
-    if (!(removed?.origins ?? []).includes(GEMINI_ORIGIN_PATTERN)) return;
+  function recordLoss(origins, retry = false) {
+    if (!(origins ?? []).includes(GEMINI_ORIGIN_PATTERN)) return;
     void withSettingsLock(locks, async () => {
-      const local = chromeApi.storage.local;
+      const { local, session } = chromeApi.storage;
+      if (retry && (await session.get(PERMISSION_REENABLE_KEY))[PERMISSION_REENABLE_KEY] !== true) return;
       const current = (await local.get(SETTINGS_STORAGE_KEY))[SETTINGS_STORAGE_KEY];
-      if (current?.enabled === true) {
-        await local.set({
-          [SETTINGS_STORAGE_KEY]: { ...current, enabled: false, settingsRevision: globalThis.crypto.randomUUID() },
-        });
-      }
+      await turnOffAfterPermissionLoss(chromeApi, current);
     }).catch(() => {
-      // The browser has already blocked network access. Study tabs recheck it on startup.
+      // Chrome blocks the lost permission. Study tabs also keep a latch until explicit re-enable.
     });
-  });
+  }
+  chromeApi?.permissions?.onRemoved?.addListener?.((removed) => recordLoss(removed?.origins));
+  chromeApi?.permissions?.onAdded?.addListener?.((added) => recordLoss(added?.origins, true));
 }

 /** @param {unknown} modelId */
@@ -580,6 +592,9 @@ export function createGeminiConnector({
   let rememberKey = false;
   let permissionGranted = false;
   let permissionVersion = 0;
+  let permissionLossVersion = 0;
+  let requiresEnable = false;
+  let revocationUnrecorded = false;
   let enabling = false;
   let memoryKey = '';
   let sessionEpoch = 0;
@@ -643,6 +658,8 @@ export function createGeminiConnector({
     return '';
   }

+  const locks = win?.navigator?.locks;
+
   async function readSharedState() {
     const stored = await readStorage(local, SETTINGS_STORAGE_KEY);
     const next = isPlainObject(stored) ? stored : {};
@@ -653,9 +670,12 @@ export function createGeminiConnector({
         key = readKey(await readStorage(local, LOCAL_KEY_STORAGE_KEY), next.keyRevision);
       }
     }
-    const after = await readStorage(local, SETTINGS_STORAGE_KEY);
-    if (JSON.stringify(stored) !== JSON.stringify(after)) throw new Error('Settings changed while reading');
-    return { settings: next, key };
+    const reenable = await readStorage(session, PERMISSION_REENABLE_KEY) === true;
+    if (!locks) {
+      const after = await readStorage(local, SETTINGS_STORAGE_KEY);
+      if (JSON.stringify(stored) !== JSON.stringify(after)) throw new Error('Settings changed while reading');
+    }
+    return { settings: next, key, reenable };
   }

   function useSharedState(state) {
@@ -664,11 +684,13 @@ export function createGeminiConnector({
     const nextEnabled = next.enabled === true;
     const nextRemember = next.rememberKey === true && trustedPersistenceAvailable;
     const changed = syncingFailed || enabled !== nextEnabled || model !== nextModel
+      || requiresEnable !== state.reenable
       || memoryKey !== state.key || rememberKey !== nextRemember
       || settings.keyRevision !== next.keyRevision || settings.settingsRevision !== next.settingsRevision;
     syncingFailed = false;
     settings = next;
     enabled = nextEnabled;
+    requiresEnable = state.reenable;
     model = nextModel;
     memoryKey = state.key;
     rememberKey = nextRemember;
@@ -681,7 +703,7 @@ export function createGeminiConnector({
       if (pendingChanges) return false;
       const epoch = sessionEpoch;
       try {
-        const state = await readSharedState();
+        const state = await withSettingsLock(locks, readSharedState, 'shared');
         if (epoch !== sessionEpoch || pendingChanges) return false;
         if (useSharedState(state)) notify();
         return true;
@@ -708,7 +730,7 @@ export function createGeminiConnector({
   async function initialize() {
     chromeApi?.storage?.onChanged?.addListener?.((changes, area) => {
       const changed = (area === 'local' && (SETTINGS_STORAGE_KEY in changes || LOCAL_KEY_STORAGE_KEY in changes))
-        || (area === 'session' && SESSION_KEY_STORAGE_KEY in changes);
+        || (area === 'session' && (SESSION_KEY_STORAGE_KEY in changes || PERMISSION_REENABLE_KEY in changes));
       if (changed && !pendingChanges) void syncState();
     });

@@ -733,9 +755,14 @@ export function createGeminiConnector({
       || (settings.rememberKey === true && !trustedPersistenceAvailable);
   }

+  function isEnabled() {
+    return enabled && !requiresEnable && !revocationUnrecorded;
+  }
+
   function getStatus() {
+    const active = isEnabled() && permissionGranted;
     return {
-      enabled: enabled && permissionGranted,
+      enabled: active,
       model,
       rememberKey,
       hasKey: Boolean(memoryKey),
@@ -747,7 +774,7 @@ export function createGeminiConnector({
       trustedPersistenceAvailable,
       sessionEpoch,
       busy: pendingChanges > 0,
-      ready: enabled && Boolean(memoryKey) && permissionGranted && !pendingChanges && !syncingFailed && !keyCleanupPending(),
+      ready: active && Boolean(memoryKey) && !pendingChanges && !syncingFailed && !keyCleanupPending(),
     };
   }

@@ -765,12 +792,21 @@ export function createGeminiConnector({

   async function markPermissionLost() {
     permissionVersion += 1;
+    permissionLossVersion += 1;
     const wasGranted = permissionGranted;
     permissionGranted = false;
     // An initial "not granted" observation has no active request to invalidate.
     if (wasGranted || enabled || enabling) invalidateActiveSession();
-    notify();
-    if (enabled) await disable();
+    if (!enabled || requiresEnable) {
+      notify();
+      return;
+    }
+    revocationUnrecorded = true;
+    await changeSettings(async ({ settings: current }) => {
+      await turnOffAfterPermissionLoss(chromeApi, current);
+      revocationUnrecorded = false;
+      return { ok: true };
+    }, 'Google AI cần được bật lại sau khi quyền bị thu hồi.');
   }

   async function writeSettings(next) {
@@ -789,7 +825,7 @@ export function createGeminiConnector({
           const state = await readSharedState();
           return update(state);
         };
-        return await withSettingsLock(win?.navigator?.locks, perform);
+        return await withSettingsLock(locks, perform);
       } catch {
         return { ok: false, message: failureMessage };
       } finally {
@@ -806,6 +842,7 @@ export function createGeminiConnector({
   /** Request permission on the user's click, before queueing the settings write. */
   async function enable() {
     const epoch = sessionEpoch;
+    const lossVersion = permissionLossVersion;
     permissionVersion += 1;
     enabling = true;
     let granted;
@@ -826,10 +863,15 @@ export function createGeminiConnector({
         message: 'Chưa cấp quyền kết nối generativelanguage.googleapis.com. Bạn vẫn có thể học tại máy hoặc sao chép prompt.',
       };
     }
-    return changeSettings(async ({ settings: current }) => {
-      if (current.enabled !== true) {
+    return changeSettings(async ({ settings: current, reenable }) => {
+      if (lossVersion !== permissionLossVersion) {
+        return { ok: false, message: 'Quyền Google AI đã thay đổi. Hãy bấm Bật lại.' };
+      }
+      if (current.enabled !== true || reenable || revocationUnrecorded) {
         await writeSettings({ ...current, enabled: true, settingsRevision: globalThis.crypto.randomUUID() });
       }
+      if (reenable) await session.remove(PERMISSION_REENABLE_KEY);
+      revocationUnrecorded = false;
       return { ok: true, message: 'Đã bật Google AI. Xem trước nội dung ở từng bài rồi bấm Gửi Google AI khi cần.' };
     }, 'Chưa lưu được trạng thái bật Google AI. Hãy thử lại.');
   }
@@ -911,7 +953,11 @@ export function createGeminiConnector({
   }

   function clearKey() {
+    const observedRevision = settings.keyRevision;
     return changeSettings(async ({ settings: current }) => {
+      if (current.keyRevision !== observedRevision) {
+        return { ok: false, message: 'Khóa đã đổi ở tab khác. Hãy kiểm tra và bấm Xóa khóa lần nữa nếu cần.' };
+      }
       await storeKey(current, '', false);
       return { ok: true, message: 'Đã xóa khóa Google AI khỏi phiên và máy này.' };
     }, 'Chưa xóa hết khóa Google AI. Hãy bấm Xóa khóa để thử lại.');
@@ -961,7 +1007,7 @@ export function createGeminiConnector({
       return { ok: false, code: 'key-cleanup', message: GEMINI_KEY_CLEANUP_MESSAGE };
     }
     if (sessionEpoch !== requestEpoch) return staleResult;
-    if (!enabled) {
+    if (!isEnabled()) {
       return {
         ok: false,
         code: 'disabled',
diff --git a/tests/m2c_cases.js b/tests/m2c_cases.js
index 9328e05..33a5841 100644
--- a/tests/m2c_cases.js
+++ b/tests/m2c_cases.js
@@ -1296,3 +1296,143 @@ test('Đợt 2c.review: thu hồi và cấp lại quyền vẫn cần bật AI',
   await missingAtStartup.enable();
   equal(missingAtStartup.getStatus().ready, true);
 });
+
+test('Đợt 2c.review: hai tab cùng Web Lock không đọc dở hoặc xóa nhầm khóa mới', async () => {
+  const settingsKey = 'elis_google_ai_settings_v1';
+  const sessionKey = 'elis_google_ai_api_key_v1';
+  const subscriptions = new Set();
+  const notify = (changes, area) => queueMicrotask(() => subscriptions.forEach(fn => fn(changes, area)));
+  const local = createMemoryStorageArea('local', notify);
+  const session = createMemoryStorageArea('session', notify);
+  const chromeApi = {
+    storage: { local, session, onChanged: { addListener: fn => subscriptions.add(fn) } },
+    permissions: { contains: async () => true },
+  };
+  let fetches = 0;
+  expect(Boolean(navigator.locks), 'Exercise real Web Locks on the loopback test origin');
+  const create = () => createGeminiConnector({
+    window: /** @type {any} */ ({ location: { protocol: 'chrome-extension:' }, navigator }),
+    chromeApi,
+    fetchFn: async () => { fetches++; return makeGeminiHttpResponse(429, {}); },
+  });
+  const a = create();
+  await a.init();
+  await a.enable();
+  await a.setApiKey(SECRET_KEY, { remember: true });
+  const b = create();
+  await b.init();
+
+  const set = local.set;
+  async function pauseWrite(key, whilePaused) {
+    let reached, release;
+    const entered = new Promise(resolve => { reached = resolve; });
+    const held = new Promise(resolve => { release = resolve; });
+    local.set = async input => {
+      if (typeof input[settingsKey]?.keyRevision === 'string') {
+        reached();
+        await held;
+      }
+      await set(input);
+    };
+    const write = a.setApiKey(key, { remember: true });
+    await entered;
+    try {
+      await whilePaused();
+    } finally {
+      release();
+      try {
+        equal((await write).ok, true);
+      } finally {
+        local.set = set;
+      }
+    }
+  }
+
+  let sendSettled = false;
+  let send;
+  await pauseWrite('mock-new-key', async () => {
+    send = b.sendStructured({
+      systemInstruction: 'Rule', userText: '{}', responseSchema: { type: 'OBJECT' },
+      validate: validateWriteRetellResponse,
+    }).then(result => { sendSettled = true; return result; });
+    await nextTask(30);
+    equal([sendSettled, b.getStatus().keyCleanupPending, b.getStatus().storageUnavailable, fetches],
+      [false, false, false, 0]);
+  });
+  equal((await send).code, 'cancelled');
+  equal(b.getStatus().ready, true);
+
+  let clear;
+  await pauseWrite('mock-newer-key', async () => {
+    clear = b.clearKey();
+  });
+  equal((await clear).ok, false);
+  equal(session.raw.get(sessionKey).key, 'mock-newer-key');
+});
+
+test('Đợt 2c.review: quyền được cấp lại vẫn tắt khi lần ghi lúc thu hồi lỗi', async () => {
+  const { registerGeminiPermissionRevocation } = await import('../src/ai/gemini.js');
+  const settingsKey = 'elis_google_ai_settings_v1';
+  const revocationKey = 'elis_google_ai_permission_reenable_v1';
+  const removed = new Set();
+  const added = new Set();
+  const local = createMemoryStorageArea();
+  const session = createMemoryStorageArea();
+  let granted = true;
+  let failDisable = true;
+  let fetches = 0;
+  const chromeApi = {
+    storage: { local, session },
+    permissions: {
+      contains: async () => granted,
+      onRemoved: { addListener: fn => removed.add(fn) },
+      onAdded: { addListener: fn => added.add(fn) },
+    },
+  };
+  const set = local.set;
+  local.set = async input => {
+    if (failDisable && input[settingsKey]?.enabled === false) throw new Error('Disable write failed');
+    await set(input);
+  };
+  const create = () => createGeminiConnector({
+    window: /** @type {any} */ ({ location: { protocol: 'chrome-extension:' }, navigator }),
+    chromeApi,
+    fetchFn: async () => { fetches++; return makeGeminiHttpResponse(429, {}); },
+  });
+  const a = create();
+  await a.init();
+  await a.enable();
+  await a.setApiKey(SECRET_KEY);
+  granted = false;
+  removed.forEach(fn => fn({ origins: [GEMINI_ORIGIN_PATTERN] }));
+  await waitFor(document, () => session.raw.get(revocationKey) === true && !a.getStatus().busy);
+  granted = true;
+  added.forEach(fn => fn({ origins: [GEMINI_ORIGIN_PATTERN] }));
+  equal(a.getStatus().ready, false);
+  const send = (connector) => connector.sendStructured({
+    systemInstruction: 'Rule', userText: '{}', responseSchema: { type: 'OBJECT' },
+    validate: validateWriteRetellResponse,
+  });
+  equal((await send(a)).code, 'disabled');
+
+  // Simulate closing the study UI, removing permission, then reopening after re-grant.
+  await a.enable();
+  removed.clear();
+  added.clear();
+  registerGeminiPermissionRevocation(chromeApi, navigator.locks);
+  granted = false;
+  removed.forEach(fn => fn({ origins: [GEMINI_ORIGIN_PATTERN] }));
+  await waitFor(document, () => session.raw.get(revocationKey) === true);
+  equal(local.raw.get(settingsKey).enabled, true);
+
+  failDisable = false;
+  granted = true;
+  added.forEach(fn => fn({ origins: [GEMINI_ORIGIN_PATTERN] }));
+  const b = create();
+  equal((await b.init()).ready, false);
+  equal((await send(b)).code, 'disabled');
+  equal([local.raw.get(settingsKey).enabled, fetches], [false, 0]);
+
+  equal((await b.enable()).ok, true);
+  equal([b.getStatus().ready, session.raw.has(revocationKey)], [true, false]);
+});
````
