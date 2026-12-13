# Claude review · Dấu thu hồi Google AI bền qua khởi động lại

Nền bản vá `dc9935e`. Phạm vi theo mục 9.51.

## Hành vi đã kiểm

- Worker lẫn Trang học ghi dấu thu hồi vào IndexedDB và kho phiên trước khi đọc local. Nếu đọc local thất bại, trang mở sau vẫn cần Bật AI lại. IndexedDB chỉ giữ một cờ, không chứa khóa hay dữ liệu học.
- Khi local không ghi được trạng thái tắt và kho phiên trống, dấu bền vẫn chặn gửi. Khi thử Bật, dấu bền được giữ cho tới khi các bước lưu và dọn dấu phiên đã thành công. Kho bền không đọc được khi cấu hình local vẫn bật thì chặn gửi.
- Nếu cả IndexedDB, local và kho phiên đều từ chối ghi, context còn chạy giữ cờ và worker thử lại khi cấp quyền. Nếu mọi context đóng, Elis không có cách khôi phục một sự kiện chưa từng được lưu.

## Kiểm chứng

- Hai ca mới đều lỗi trên nền. Bản vá đạt **18/18 ca 2c** và **253/253 ca hồi quy** ở mỗi trình duyệt. Build **47 tệp**.
- Trên Edge nạp `dist` với hồ sơ tạm, đã đóng hẳn rồi mở lại trình duyệt ở origin `chrome-extension://`. Kho phiên trống, IndexedDB còn dấu, 0 yêu cầu trước khi bấm Bật lại. Dùng sự kiện thu hồi mô phỏng và khóa giả. Lượt smoke Chrome không tìm thấy target extension trong hồ sơ headless.
- Chưa nghiệm thu hộp thoại quyền trực tiếp hoặc gọi Gemini bằng khóa thử thật. Chrome xác nhận trang extension và worker dùng chung kho theo origin. [Tài liệu Chrome](https://developer.chrome.com/docs/extensions/develop/concepts/storage-and-cookies#storage)

## Phạm vi review

Kiểm lại thứ tự ghi dấu khi lỗi đọc/ghi, dọn dấu khi người dùng bật lại và cách giữ cờ khi đọc IndexedDB thất bại. Nếu có phát hiện, nêu vị trí, tác động và cách tái hiện. Hàng ôn và schema đã được rà ở vòng trước.

## Diff từ dc9935e

````diff
diff --git a/src/ai/gemini.js b/src/ai/gemini.js
index 1d4e455..351f0fb 100644
--- a/src/ai/gemini.js
+++ b/src/ai/gemini.js
@@ -1,5 +1,7 @@
 // @ts-check

+import { createGeminiPermissionStore } from '../storage/gemini-permission.js';
+
 /**
  * Shared optional Google AI (Gemini) connector and local JSON validators (Đợt 2c).
  *
@@ -60,29 +62,51 @@ function withSettingsLock(locks, callback, mode = 'exclusive') {
   return locks ? locks.request(GEMINI_SETTINGS_LOCK, { mode }, callback) : callback();
 }

-async function turnOffAfterPermissionLoss(chromeApi, current) {
-  if (current?.enabled !== true) return;
-  try {
-    await chromeApi.storage.local.set({
+async function persistDisabledSetting(chromeApi) {
+  const local = chromeApi.storage.local;
+  const current = (await local.get(SETTINGS_STORAGE_KEY))[SETTINGS_STORAGE_KEY];
+  if (current?.enabled === true) {
+    await local.set({
       [SETTINGS_STORAGE_KEY]: { ...current, enabled: false, settingsRevision: globalThis.crypto.randomUUID() },
     });
-  } catch {
-    // Keep re-granting a browser permission separate from explicitly enabling AI.
-    await chromeApi.storage.session.set({ [PERMISSION_REENABLE_KEY]: true });
+  }
+}
+
+async function recordPermissionRevocation(chromeApi, revocationStore) {
+  // Record the loss before touching local settings. The two marks can survive
+  // independently, and the session write notifies other open study tabs.
+  const marks = await Promise.allSettled([
+    Promise.resolve().then(() => revocationStore.markRevoked()),
+    Promise.resolve().then(() => chromeApi.storage.session.set({ [PERMISSION_REENABLE_KEY]: true })),
+  ]);
+  try {
+    await persistDisabledSetting(chromeApi);
+  } catch (error) {
+    if (marks.every(result => result.status === 'rejected')) throw error;
   }
 }

 /** Handle optional permission removal even when all study tabs are closed. */
-export function registerGeminiPermissionRevocation(chromeApi, locks = globalThis.navigator?.locks) {
+export function registerGeminiPermissionRevocation(
+  chromeApi,
+  locks = globalThis.navigator?.locks,
+  revocationStore = createGeminiPermissionStore(),
+) {
+  let unrecorded = false;
   function recordLoss(origins, retry = false) {
     if (!(origins ?? []).includes(GEMINI_ORIGIN_PATTERN)) return;
+    if (!retry) unrecorded = true;
     void withSettingsLock(locks, async () => {
-      const { local, session } = chromeApi.storage;
-      if (retry && (await session.get(PERMISSION_REENABLE_KEY))[PERMISSION_REENABLE_KEY] !== true) return;
-      const current = (await local.get(SETTINGS_STORAGE_KEY))[SETTINGS_STORAGE_KEY];
-      await turnOffAfterPermissionLoss(chromeApi, current);
+      if (!retry || unrecorded) {
+        await recordPermissionRevocation(chromeApi, revocationStore);
+        unrecorded = false;
+        return;
+      }
+      const session = chromeApi.storage.session;
+      const markedForSession = (await session.get(PERMISSION_REENABLE_KEY))[PERMISSION_REENABLE_KEY] === true;
+      if (markedForSession || await revocationStore.needsEnable()) await persistDisabledSetting(chromeApi);
     }).catch(() => {
-      // Chrome blocks the lost permission. Study tabs also keep a latch until explicit re-enable.
+      // If every store failed, keep the loss in this worker and retry on re-grant.
     });
   }
   chromeApi?.permissions?.onRemoved?.addListener?.((removed) => recordLoss(removed?.origins));
@@ -579,6 +603,7 @@ function extractCandidateJsonText(payload) {
  *   chromeApi?: any,
  *   fetchFn?: typeof fetch,
  *   timeoutMs?: number,
+ *   revocationStore?: ReturnType<typeof createGeminiPermissionStore>,
  * }} [options]
  */
 export function createGeminiConnector({
@@ -586,6 +611,7 @@ export function createGeminiConnector({
   chromeApi = /** @type {any} */ (globalThis).chrome,
   fetchFn = (...args) => globalThis.fetch(...args),
   timeoutMs = DEFAULT_GEMINI_TIMEOUT_MS,
+  revocationStore = createGeminiPermissionStore({ indexedDB: win?.indexedDB ?? globalThis.indexedDB }),
 } = {}) {
   let enabled = false;
   let model = DEFAULT_GEMINI_MODEL;
@@ -670,7 +696,8 @@ export function createGeminiConnector({
         key = readKey(await readStorage(local, LOCAL_KEY_STORAGE_KEY), next.keyRevision);
       }
     }
-    const reenable = await readStorage(session, PERMISSION_REENABLE_KEY) === true;
+    const markedForSession = await readStorage(session, PERMISSION_REENABLE_KEY) === true;
+    const reenable = markedForSession || (next.enabled === true && await revocationStore.needsEnable());
     if (!locks) {
       const after = await readStorage(local, SETTINGS_STORAGE_KEY);
       if (JSON.stringify(stored) !== JSON.stringify(after)) throw new Error('Settings changed while reading');
@@ -736,7 +763,7 @@ export function createGeminiConnector({

     chromeApi?.permissions?.onRemoved?.addListener?.((removed) => {
       if (!(removed?.origins ?? []).includes(GEMINI_ORIGIN_PATTERN)) return;
-      void markPermissionLost();
+      void markPermissionLost(true);
     });

     chromeApi?.permissions?.onAdded?.addListener?.((added) => {
@@ -790,20 +817,20 @@ export function createGeminiConnector({
     return permissionGranted;
   }

-  async function markPermissionLost() {
+  async function markPermissionLost(observedRevocation = false) {
     permissionVersion += 1;
     permissionLossVersion += 1;
     const wasGranted = permissionGranted;
     permissionGranted = false;
-    // An initial "not granted" observation has no active request to invalidate.
-    if (wasGranted || enabled || enabling) invalidateActiveSession();
-    if (!enabled || requiresEnable) {
+    // On startup, a known disabled installation may never have granted permission.
+    const settingsUnknown = syncingFailed && typeof local?.get === 'function';
+    if (!(observedRevocation || wasGranted || enabled || enabling || settingsUnknown)) {
       notify();
       return;
     }
     revocationUnrecorded = true;
-    await changeSettings(async ({ settings: current }) => {
-      await turnOffAfterPermissionLoss(chromeApi, current);
+    await runSettingsMutation(async () => {
+      await recordPermissionRevocation(chromeApi, revocationStore);
       revocationUnrecorded = false;
       return { ok: true };
     }, 'Google AI cần được bật lại sau khi quyền bị thu hồi.');
@@ -816,16 +843,16 @@ export function createGeminiConnector({
   // Use the same lock in all study tabs. A credential change marks settings before touching
   // either copy of the key so a failed or interrupted write cannot reactivate an older key.
   function changeSettings(update, failureMessage) {
+    return runSettingsMutation(async () => update(await readSharedState()), failureMessage);
+  }
+
+  function runSettingsMutation(mutate, failureMessage) {
     ++pendingChanges;
     invalidateActiveSession();
     notify();
     const run = async () => {
       try {
-        const perform = async () => {
-          const state = await readSharedState();
-          return update(state);
-        };
-        return await withSettingsLock(locks, perform);
+        return await withSettingsLock(locks, mutate);
       } catch {
         return { ok: false, message: failureMessage };
       } finally {
@@ -867,10 +894,16 @@ export function createGeminiConnector({
       if (lossVersion !== permissionLossVersion) {
         return { ok: false, message: 'Quyền Google AI đã thay đổi. Hãy bấm Bật lại.' };
       }
+      // Keep the durable mark until all other writes succeed.
+      await revocationStore.markRevoked();
       if (current.enabled !== true || reenable || revocationUnrecorded) {
         await writeSettings({ ...current, enabled: true, settingsRevision: globalThis.crypto.randomUUID() });
       }
       if (reenable) await session.remove(PERMISSION_REENABLE_KEY);
+      if (lossVersion !== permissionLossVersion) {
+        return { ok: false, message: 'Quyền Google AI đã thay đổi. Hãy bấm Bật lại.' };
+      }
+      await revocationStore.clear();
       revocationUnrecorded = false;
       return { ok: true, message: 'Đã bật Google AI. Xem trước nội dung ở từng bài rồi bấm Gửi Google AI khi cần.' };
     }, 'Chưa lưu được trạng thái bật Google AI. Hãy thử lại.');
diff --git a/src/storage/gemini-permission.js b/src/storage/gemini-permission.js
new file mode 100644
index 0000000..204e93a
--- /dev/null
+++ b/src/storage/gemini-permission.js
@@ -0,0 +1,62 @@
+// @ts-check
+
+// Stores only the requirement to explicitly enable Google AI again.
+export const GEMINI_PERMISSION_DB_NAME = 'elis-google-ai-permission';
+const STORE = 'permission';
+const KEY = 'reenable';
+
+export function createGeminiPermissionStore({
+  indexedDB = globalThis.indexedDB,
+  dbName = GEMINI_PERMISSION_DB_NAME,
+} = {}) {
+  /** @returns {Promise<IDBDatabase>} */
+  function connect() {
+    return new Promise((resolve, reject) => {
+      const request = indexedDB.open(dbName, 1);
+      let blocked = false;
+      request.onupgradeneeded = () => {
+        request.result.createObjectStore(STORE);
+      };
+      request.onblocked = () => {
+        blocked = true;
+        reject(new Error('Google AI permission storage is blocked'));
+      };
+      request.onerror = () => reject(request.error);
+      request.onsuccess = () => {
+        if (blocked) request.result.close();
+        else resolve(request.result);
+      };
+    });
+  }
+
+  /**
+   * @param {IDBTransactionMode} mode
+   * @param {(store: IDBObjectStore) => IDBRequest} run
+   */
+  async function transact(mode, run) {
+    const db = await connect();
+    try {
+      return await new Promise((resolve, reject) => {
+        const options = mode === 'readwrite' ? { durability: /** @type {const} */ ('strict') } : undefined;
+        const tx = db.transaction(STORE, mode, options);
+        const request = run(tx.objectStore(STORE));
+        tx.oncomplete = () => resolve(request.result);
+        tx.onabort = () => reject(tx.error ?? new Error('Google AI permission storage transaction aborted'));
+      });
+    } finally {
+      db.close();
+    }
+  }
+
+  return {
+    async needsEnable() {
+      return await transact('readonly', store => store.get(KEY)) === true;
+    },
+    async markRevoked() {
+      await transact('readwrite', store => store.put(true, KEY));
+    },
+    async clear() {
+      await transact('readwrite', store => store.delete(KEY));
+    },
+  };
+}
diff --git a/tests/m2c_cases.js b/tests/m2c_cases.js
index 33a5841..8190507 100644
--- a/tests/m2c_cases.js
+++ b/tests/m2c_cases.js
@@ -2,6 +2,7 @@ import { createGeminiConnector, GEMINI_API_ORIGIN, GEMINI_ORIGIN_PATTERN, valida
 import { buildEpisodeBackup } from '../src/storage/episode-backup.js';
 import { createLibrary } from '../src/storage/library.js';
 import { createViewlogStorage } from '../src/storage/viewlog.js';
+import { GEMINI_PERMISSION_DB_NAME } from '../src/storage/gemini-permission.js';
 import { parseSrt } from '../src/subtitles/srt.js';
 import { formatTime } from '../src/video/time.js';
 import { withFixturePage } from './m0_cases.js';
@@ -117,6 +118,7 @@ async function withAiEnv(callback, { trustedExtension = true, timeoutMs = 80 } =
   const baseName = `elis-m2c-${crypto.randomUUID()}`;
   const studyDbName = baseName;
   const viewlogDbName = `${baseName}-viewlog`;
+  const permissionDbName = `${baseName}-permission`;
   const library = createLibrary({ indexedDB, dbName: studyDbName });
   const viewlogStorage = createViewlogStorage({ indexedDB, dbName: viewlogDbName });
   const transcript = createTranscriptFixture();
@@ -157,7 +159,11 @@ async function withAiEnv(callback, { trustedExtension = true, timeoutMs = 80 } =
     const openNative = study.indexedDB.open.bind(study.indexedDB);
     Object.defineProperty(study, 'indexedDB', {
       value: {
-        open: (name, version) => openNative(name === 'elis-viewlog' ? viewlogDbName : studyDbName, version),
+        open: (name, version) => {
+          const dbName = name === GEMINI_PERMISSION_DB_NAME ? permissionDbName
+            : name === 'elis-viewlog' ? viewlogDbName : studyDbName;
+          return openNative(dbName, version);
+        },
       },
     });
     Object.defineProperty(study.navigator, 'clipboard', {
@@ -252,6 +258,7 @@ async function withAiEnv(callback, { trustedExtension = true, timeoutMs = 80 } =
     delete window.setupM0Study;
     await deleteDb(studyDbName);
     await deleteDb(viewlogDbName);
+    await deleteDb(permissionDbName);
   }
 }

@@ -302,8 +309,8 @@ test('Đợt 2c.1 kết nối Gemini: khóa theo phiên/nhớ có điều kiện
     },
   });
   await connector.init();
-  await connector.enable();
-  await connector.setApiKey(SECRET_KEY, { remember: true });
+  equal((await connector.enable()).ok, true);
+  equal((await connector.setApiKey(SECRET_KEY, { remember: true })).ok, true);
   expect(JSON.stringify([...trustedLocal.raw.entries()]).includes(SECRET_KEY),
     'Trusted extension opt-in writes remembered key to storage.local');

@@ -1436,3 +1443,154 @@ test('Đợt 2c.review: quyền được cấp lại vẫn tắt khi lần ghi l
   equal((await b.enable()).ok, true);
   equal([b.getStatus().ready, session.raw.has(revocationKey)], [true, false]);
 });
+
+test('Đợt 2c.review: thu hồi vẫn được ghi nhận khi đọc local lỗi cả ở worker lẫn tab', async () => {
+  const { createGeminiPermissionStore } = await import('../src/storage/gemini-permission.js');
+  const { registerGeminiPermissionRevocation } = await import('../src/ai/gemini.js');
+  const scopes = [GEMINI_ORIGIN_PATTERN];
+  const settingsKey = 'elis_google_ai_settings_v1';
+  const sessionMarker = 'elis_google_ai_permission_reenable_v1';
+
+  for (const studyOpen of [false, true]) {
+    const dbName = 'elis-test-revoke-read-' + crypto.randomUUID();
+    const revocationStore = createGeminiPermissionStore({ indexedDB, dbName });
+    const local = createMemoryStorageArea();
+    const session = createMemoryStorageArea();
+    const removed = new Set();
+    let granted = true;
+    const chromeApi = {
+      storage: { local, session },
+      permissions: {
+        contains: async () => granted,
+        onRemoved: { addListener: fn => removed.add(fn) },
+      },
+    };
+    const create = () => createGeminiConnector({
+      window: /** @type {any} */ ({ location: { protocol: 'chrome-extension:' }, navigator }),
+      chromeApi, revocationStore,
+    });
+    try {
+      const a = create();
+      await a.init();
+      await a.enable();
+      await a.setApiKey(SECRET_KEY, { remember: true });
+      equal(a.getStatus().ready, true);
+      if (!studyOpen) {
+        removed.clear();
+        registerGeminiPermissionRevocation(chromeApi, navigator.locks, revocationStore);
+      }
+
+      const get = local.get;
+      const flagsBeforeFailedRead = [];
+      local.get = async (key) => {
+        if (key === settingsKey) {
+          flagsBeforeFailedRead.push([session.raw.get(sessionMarker), await revocationStore.needsEnable()]);
+          throw new Error('Local read failed on revoke');
+        }
+        return get(key);
+      };
+      granted = false;
+      removed.forEach(fn => fn({ origins: scopes }));
+      // A page handler queues its mutation in a microtask before acquiring the lock.
+      await nextTask();
+      await navigator.locks.request('elis-gemini-settings', () => {});
+      local.get = get;
+
+      granted = true;
+      const reopened = create();
+      const state = await reopened.init();
+      equal(state.ready, false);
+      equal(flagsBeforeFailedRead[0], [true, true]);
+      equal((await reopened.enable()).ok, true);
+      equal([await revocationStore.needsEnable(), session.raw.has(sessionMarker)], [false, false]);
+    } finally {
+      await deleteDb(dbName);
+    }
+  }
+});
+
+test('Đợt 2c.review: dấu thu hồi bền qua khởi động lại khi local và session lỗi', async () => {
+  const { createGeminiPermissionStore } = await import('../src/storage/gemini-permission.js');
+  const { registerGeminiPermissionRevocation } = await import('../src/ai/gemini.js');
+  const dbName = 'elis-test-revoke-restart-' + crypto.randomUUID();
+  const settingsKey = 'elis_google_ai_settings_v1';
+  const local = createMemoryStorageArea();
+  const session = createMemoryStorageArea();
+  const removed = new Set();
+  const added = new Set();
+  let granted = true;
+  let fetches = 0;
+  const chromeApi = {
+    storage: { local, session },
+    permissions: {
+      contains: async () => granted,
+      onRemoved: { addListener: fn => removed.add(fn) },
+      onAdded: { addListener: fn => added.add(fn) },
+    },
+  };
+  const openDurable = () => createGeminiPermissionStore({ indexedDB, dbName });
+  const create = (revocationStore = openDurable()) => createGeminiConnector({
+    window: /** @type {any} */ ({ location: { protocol: 'chrome-extension:' }, navigator }),
+    chromeApi, revocationStore,
+    fetchFn: async () => { fetches++; return makeGeminiHttpResponse(429, {}); },
+  });
+  try {
+    const a = create();
+    await a.init();
+    await a.enable();
+    await a.setApiKey(SECRET_KEY, { remember: true });
+    equal(a.getStatus().ready, true);
+
+    removed.clear();
+    added.clear();
+    registerGeminiPermissionRevocation(chromeApi, navigator.locks, openDurable());
+    const setLocal = local.set;
+    local.set = async input => {
+      if (input[settingsKey]?.enabled === false) throw new Error('Local disable write failed');
+      await setLocal(input);
+    };
+    const setSession = session.set;
+    session.set = async () => { throw new Error('Session write failed'); };
+    granted = false;
+    removed.forEach(fn => fn({ origins: [GEMINI_ORIGIN_PATTERN] }));
+    await navigator.locks.request('elis-gemini-settings', () => {});
+
+    // Drop all in-memory browser and worker state, preserving local and IndexedDB.
+    session.raw.clear();
+    session.set = setSession;
+    removed.clear();
+    added.clear();
+    registerGeminiPermissionRevocation(chromeApi, navigator.locks, openDurable());
+    granted = true;
+    added.forEach(fn => fn({ origins: [GEMINI_ORIGIN_PATTERN] }));
+    const b = create();
+    equal((await b.init()).ready, false);
+    equal(await openDurable().needsEnable(), true);
+    equal(local.raw.get(settingsKey).enabled, true);
+    const send = connector => connector.sendStructured({
+      systemInstruction: 'Rule', userText: '{}', responseSchema: { type: 'OBJECT' },
+      validate: validateWriteRetellResponse,
+    });
+    equal([(await send(b)).code, fetches], ['disabled', 0]);
+
+    const inaccessible = create({
+      ...openDurable(),
+      async needsEnable() { throw new Error('IndexedDB is unavailable'); },
+    });
+    equal((await inaccessible.init()).storageUnavailable, true);
+    equal([(await send(inaccessible)).code, fetches], ['storage-unavailable', 0]);
+
+    local.set = setLocal;
+    const removeSession = session.remove;
+    session.remove = async () => { throw new Error('Cannot clear the session mark'); };
+    equal((await b.enable()).ok, false);
+    session.raw.clear();
+    equal((await create().init()).ready, false);
+    equal(await openDurable().needsEnable(), true);
+    session.remove = removeSession;
+    equal((await b.enable()).ok, true);
+    equal([b.getStatus().ready, await openDurable().needsEnable()], [true, false]);
+  } finally {
+    await deleteDb(dbName);
+  }
+});
````
