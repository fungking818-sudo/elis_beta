# Claude review · Tắt hoặc xóa khóa khi kho quyền lỗi

Nền `9d53676`. Phạm vi theo mục 9.52.

## Kết quả đối chiếu

- Khi IndexedDB không đọc được, trạng thái vẫn giữ thông tin cài đặt và khóa đọc từ local. Gửi trả `storage-unavailable`. Tắt và Xóa dùng riêng dữ liệu cài đặt tối thiểu dưới Web Lock độc quyền. Xóa vẫn kiểm tra revision để giữ khóa mới ở tab khác.
- Chỉ coi thu hồi đã ghi bền khi IndexedDB ghi được hoặc local đã tắt. Dấu phiên còn thì service worker thử ghi lại khi Chrome cấp quyền. Nếu cả hai kho bền lỗi và trình duyệt đóng trước khi ghi lại thành công, dấu phiên có thể mất.
- Bài kiểm tra bao phủ kiểm quyền lặp mà không ghi dấu liên tục, và thông báo cấp quyền đến muộn sau Bật chủ động. Mã lần Bật giúp nhận ra một lần bật mới hơn sự kiện thu hồi chưa ghi được.

## Kiểm thử

- Hai ca mới lỗi trên nền và đạt sau vá. Nhóm 2c **20/20** và hồi quy **255/255** trên mỗi trình duyệt. Build **47 tệp**.
- Edge khởi động lại thực sự với bản `dist` trong hồ sơ tạm. Kho phiên trống, dấu bền còn, AI vẫn tắt. Ca này mô phỏng sự kiện quyền. Phép thử với quyền thật dừng ở bước Edge headless chờ xác nhận cấp quyền. Chưa gọi Gemini bằng khóa thử thật.

Nếu còn lỗi, nêu vị trí, tác động và cách tái hiện.

## Diff từ 9d53676

````diff
diff --git a/src/ai/gemini.js b/src/ai/gemini.js
index 351f0fb..1c17375 100644
--- a/src/ai/gemini.js
+++ b/src/ai/gemini.js
@@ -62,27 +62,35 @@ function withSettingsLock(locks, callback, mode = 'exclusive') {
   return locks ? locks.request(GEMINI_SETTINGS_LOCK, { mode }, callback) : callback();
 }

-async function persistDisabledSetting(chromeApi) {
-  const local = chromeApi.storage.local;
-  const current = (await local.get(SETTINGS_STORAGE_KEY))[SETTINGS_STORAGE_KEY];
-  if (current?.enabled === true) {
-    await local.set({
+async function readGeminiSettings(chromeApi) {
+  const current = (await chromeApi.storage.local.get(SETTINGS_STORAGE_KEY))[SETTINGS_STORAGE_KEY];
+  return isPlainObject(current) ? current : {};
+}
+
+async function persistDisabledSetting(chromeApi, current) {
+  if (current.enabled === true) {
+    await chromeApi.storage.local.set({
       [SETTINGS_STORAGE_KEY]: { ...current, enabled: false, settingsRevision: globalThis.crypto.randomUUID() },
     });
   }
 }

 async function recordPermissionRevocation(chromeApi, revocationStore) {
-  // Record the loss before touching local settings. The two marks can survive
-  // independently, and the session write notifies other open study tabs.
-  const marks = await Promise.allSettled([
+  // The session mark wakes open tabs, while IndexedDB and local survive a restart.
+  const [durableMark] = await Promise.allSettled([
     Promise.resolve().then(() => revocationStore.markRevoked()),
     Promise.resolve().then(() => chromeApi.storage.session.set({ [PERMISSION_REENABLE_KEY]: true })),
   ]);
+  let current;
   try {
-    await persistDisabledSetting(chromeApi);
-  } catch (error) {
-    if (marks.every(result => result.status === 'rejected')) throw error;
+    current = await readGeminiSettings(chromeApi);
+    await persistDisabledSetting(chromeApi, current);
+    return { recordedDurably: true };
+  } catch {
+    return {
+      recordedDurably: durableMark.status === 'fulfilled',
+      observedActivation: current && { revision: current.activationRevision },
+    };
   }
 }

@@ -92,25 +100,36 @@ export function registerGeminiPermissionRevocation(
   locks = globalThis.navigator?.locks,
   revocationStore = createGeminiPermissionStore(),
 ) {
-  let unrecorded = false;
-  function recordLoss(origins, retry = false) {
-    if (!(origins ?? []).includes(GEMINI_ORIGIN_PATTERN)) return;
-    if (!retry) unrecorded = true;
+  let pendingLoss = null;
+  async function recordLoss() {
+    const result = await recordPermissionRevocation(chromeApi, revocationStore);
+    pendingLoss = result.recordedDurably ? null : result;
+  }
+  chromeApi?.permissions?.onRemoved?.addListener?.((removed) => {
+    if (!(removed?.origins ?? []).includes(GEMINI_ORIGIN_PATTERN)) return;
+    void withSettingsLock(locks, recordLoss).catch(() => {});
+  });
+  chromeApi?.permissions?.onAdded?.addListener?.((added) => {
+    if (!(added?.origins ?? []).includes(GEMINI_ORIGIN_PATTERN)) return;
     void withSettingsLock(locks, async () => {
-      if (!retry || unrecorded) {
-        await recordPermissionRevocation(chromeApi, revocationStore);
-        unrecorded = false;
-        return;
-      }
       const session = chromeApi.storage.session;
-      const markedForSession = (await session.get(PERMISSION_REENABLE_KEY))[PERMISSION_REENABLE_KEY] === true;
-      if (markedForSession || await revocationStore.needsEnable()) await persistDisabledSetting(chromeApi);
+      const sessionMarked = (await session.get(PERMISSION_REENABLE_KEY))[PERMISSION_REENABLE_KEY] === true;
+      if (pendingLoss && !sessionMarked && pendingLoss.observedActivation) {
+        const current = await readGeminiSettings(chromeApi);
+        // A late grant notification can arrive after an explicit enable completed.
+        if (current.activationRevision !== pendingLoss.observedActivation.revision) {
+          pendingLoss = null;
+        }
+      }
+      if (sessionMarked || pendingLoss) {
+        await recordLoss();
+      } else if (await revocationStore.needsEnable()) {
+        await persistDisabledSetting(chromeApi, await readGeminiSettings(chromeApi));
+      }
     }).catch(() => {
-      // If every store failed, keep the loss in this worker and retry on re-grant.
+      // An unsuccessful retry leaves any existing marks and the in-memory retry intact.
     });
-  }
-  chromeApi?.permissions?.onRemoved?.addListener?.((removed) => recordLoss(removed?.origins));
-  chromeApi?.permissions?.onAdded?.addListener?.((added) => recordLoss(added?.origins, true));
+  });
 }

 /** @param {unknown} modelId */
@@ -619,6 +638,7 @@ export function createGeminiConnector({
   let permissionGranted = false;
   let permissionVersion = 0;
   let permissionLossVersion = 0;
+  let handledMissingPermission = false;
   let requiresEnable = false;
   let revocationUnrecorded = false;
   let enabling = false;
@@ -657,6 +677,7 @@ export function createGeminiConnector({
   let settings = {};
   let trustedPersistenceAvailable = false;
   let syncingFailed = false;
+  let permissionStoreUnavailable = false;
   let pendingChanges = 0;
   let mutationQueue = Promise.resolve();
   let syncQueue = Promise.resolve(false);
@@ -697,12 +718,20 @@ export function createGeminiConnector({
       }
     }
     const markedForSession = await readStorage(session, PERMISSION_REENABLE_KEY) === true;
-    const reenable = markedForSession || (next.enabled === true && await revocationStore.needsEnable());
+    let reenable = markedForSession;
+    let unavailable = false;
+    if (!reenable && next.enabled === true) {
+      try {
+        reenable = await revocationStore.needsEnable();
+      } catch {
+        unavailable = true;
+      }
+    }
     if (!locks) {
       const after = await readStorage(local, SETTINGS_STORAGE_KEY);
       if (JSON.stringify(stored) !== JSON.stringify(after)) throw new Error('Settings changed while reading');
     }
-    return { settings: next, key, reenable };
+    return { settings: next, key, reenable, permissionStoreUnavailable: unavailable };
   }

   function useSharedState(state) {
@@ -710,11 +739,17 @@ export function createGeminiConnector({
     const nextModel = normalizeGeminiModel(next.model);
     const nextEnabled = next.enabled === true;
     const nextRemember = next.rememberKey === true && trustedPersistenceAvailable;
-    const changed = syncingFailed || enabled !== nextEnabled || model !== nextModel
+    const changed = syncingFailed || permissionStoreUnavailable !== state.permissionStoreUnavailable
+      || enabled !== nextEnabled || model !== nextModel
       || requiresEnable !== state.reenable
       || memoryKey !== state.key || rememberKey !== nextRemember
       || settings.keyRevision !== next.keyRevision || settings.settingsRevision !== next.settingsRevision;
+    if (typeof next.activationRevision === 'string' && next.activationRevision !== settings.activationRevision
+      && !state.reenable && !state.permissionStoreUnavailable) {
+      revocationUnrecorded = false;
+    }
     syncingFailed = false;
+    permissionStoreUnavailable = state.permissionStoreUnavailable;
     settings = next;
     enabled = nextEnabled;
     requiresEnable = state.reenable;
@@ -733,7 +768,7 @@ export function createGeminiConnector({
         const state = await withSettingsLock(locks, readSharedState, 'shared');
         if (epoch !== sessionEpoch || pendingChanges) return false;
         if (useSharedState(state)) notify();
-        return true;
+        return !permissionStoreUnavailable;
       } catch {
         if (epoch !== sessionEpoch || pendingChanges) return false;
         if (!syncingFailed) {
@@ -770,6 +805,7 @@ export function createGeminiConnector({
       if (!(added?.origins ?? []).includes(GEMINI_ORIGIN_PATTERN)) return;
       permissionVersion += 1;
       permissionGranted = true;
+      handledMissingPermission = false;
       notify();
     });

@@ -794,14 +830,15 @@ export function createGeminiConnector({
       rememberKey,
       hasKey: Boolean(memoryKey),
       keyCleanupPending: keyCleanupPending(),
-      storageUnavailable: syncingFailed,
-      storageMessage: syncingFailed ? GEMINI_STORAGE_UNAVAILABLE_MESSAGE
+      storageUnavailable: syncingFailed || permissionStoreUnavailable,
+      storageMessage: syncingFailed || permissionStoreUnavailable ? GEMINI_STORAGE_UNAVAILABLE_MESSAGE
         : keyCleanupPending() ? GEMINI_KEY_CLEANUP_MESSAGE : '',
       permissionGranted,
       trustedPersistenceAvailable,
       sessionEpoch,
       busy: pendingChanges > 0,
-      ready: active && Boolean(memoryKey) && !pendingChanges && !syncingFailed && !keyCleanupPending(),
+      ready: active && Boolean(memoryKey) && !pendingChanges
+        && !syncingFailed && !permissionStoreUnavailable && !keyCleanupPending(),
     };
   }

@@ -812,7 +849,10 @@ export function createGeminiConnector({
     const granted = await hasGeminiPermission(chromeApi);
     if (enabling || version !== permissionVersion) return permissionGranted;
     if (!granted) await markPermissionLost();
-    else permissionGranted = true;
+    else {
+      permissionGranted = true;
+      handledMissingPermission = false;
+    }
     notify();
     return permissionGranted;
   }
@@ -824,15 +864,17 @@ export function createGeminiConnector({
     permissionGranted = false;
     // On startup, a known disabled installation may never have granted permission.
     const settingsUnknown = syncingFailed && typeof local?.get === 'function';
-    if (!(observedRevocation || wasGranted || enabled || enabling || settingsUnknown)) {
+    const knownLoss = handledMissingPermission && requiresEnable && !observedRevocation && !wasGranted && !enabling;
+    if (knownLoss || !(observedRevocation || wasGranted || enabled || enabling || settingsUnknown)) {
       notify();
       return;
     }
+    handledMissingPermission = true;
     revocationUnrecorded = true;
     await runSettingsMutation(async () => {
-      await recordPermissionRevocation(chromeApi, revocationStore);
-      revocationUnrecorded = false;
-      return { ok: true };
+      const result = await recordPermissionRevocation(chromeApi, revocationStore);
+      revocationUnrecorded = !result.recordedDurably;
+      return { ok: result.recordedDurably };
     }, 'Google AI cần được bật lại sau khi quyền bị thu hồi.');
   }

@@ -882,6 +924,7 @@ export function createGeminiConnector({
       return { ok: false, message: 'Cài đặt Google AI đã thay đổi. Hãy thử bật lại.' };
     }
     permissionGranted = granted;
+    if (granted) handledMissingPermission = false;
     if (!granted) {
       notify();
       return {
@@ -890,15 +933,17 @@ export function createGeminiConnector({
         message: 'Chưa cấp quyền kết nối generativelanguage.googleapis.com. Bạn vẫn có thể học tại máy hoặc sao chép prompt.',
       };
     }
-    return changeSettings(async ({ settings: current, reenable }) => {
+    return changeSettings(async ({ settings: current, reenable, permissionStoreUnavailable }) => {
+      if (permissionStoreUnavailable) {
+        return { ok: false, message: GEMINI_STORAGE_UNAVAILABLE_MESSAGE };
+      }
       if (lossVersion !== permissionLossVersion) {
         return { ok: false, message: 'Quyền Google AI đã thay đổi. Hãy bấm Bật lại.' };
       }
       // Keep the durable mark until all other writes succeed.
       await revocationStore.markRevoked();
-      if (current.enabled !== true || reenable || revocationUnrecorded) {
-        await writeSettings({ ...current, enabled: true, settingsRevision: globalThis.crypto.randomUUID() });
-      }
+      const activationRevision = globalThis.crypto.randomUUID();
+      await writeSettings({ ...current, enabled: true, settingsRevision: activationRevision, activationRevision });
       if (reenable) await session.remove(PERMISSION_REENABLE_KEY);
       if (lossVersion !== permissionLossVersion) {
         return { ok: false, message: 'Quyền Google AI đã thay đổi. Hãy bấm Bật lại.' };
@@ -910,7 +955,8 @@ export function createGeminiConnector({
   }

   function disable() {
-    return changeSettings(async ({ settings: current }) => {
+    return runSettingsMutation(async () => {
+      const current = await readGeminiSettings(chromeApi);
       if (current.enabled === true) {
         await writeSettings({ ...current, enabled: false, settingsRevision: globalThis.crypto.randomUUID() });
       }
@@ -987,7 +1033,8 @@ export function createGeminiConnector({

   function clearKey() {
     const observedRevision = settings.keyRevision;
-    return changeSettings(async ({ settings: current }) => {
+    return runSettingsMutation(async () => {
+      const current = await readGeminiSettings(chromeApi);
       if (current.keyRevision !== observedRevision) {
         return { ok: false, message: 'Khóa đã đổi ở tab khác. Hãy kiểm tra và bấm Xóa khóa lần nữa nếu cần.' };
       }
@@ -1032,7 +1079,7 @@ export function createGeminiConnector({
       message: 'Phiên Google AI đã thay đổi. Hãy xem trước nội dung rồi xác nhận lại.',
     };
     const synced = await syncState();
-    if (!synced && syncingFailed) {
+    if (!synced && (syncingFailed || permissionStoreUnavailable)) {
       return { ok: false, code: 'storage-unavailable', message: GEMINI_STORAGE_UNAVAILABLE_MESSAGE };
     }
     if (!synced || signal?.aborted) return staleResult;
diff --git a/tests/m2c_cases.js b/tests/m2c_cases.js
index 8190507..67f419b 100644
--- a/tests/m2c_cases.js
+++ b/tests/m2c_cases.js
@@ -1594,3 +1594,139 @@ test('Đợt 2c.review: dấu thu hồi bền qua khởi động lại khi local
     await deleteDb(dbName);
   }
 });
+
+test('Đợt 2c.review: lỗi đọc IndexedDB vẫn tắt được AI và xóa được khóa', async () => {
+  const settingsKey = 'elis_google_ai_settings_v1';
+  const localKey = 'elis_google_ai_remembered_key_v1';
+  const sessionKey = 'elis_google_ai_api_key_v1';
+  for (const action of ['disable', 'clearKey']) {
+    const local = createMemoryStorageArea();
+    const session = createMemoryStorageArea();
+    let mark = false;
+    let failRead = false;
+    const revocationStore = {
+      async needsEnable() {
+        if (failRead) throw new Error('Cannot read IndexedDB');
+        return mark;
+      },
+      async markRevoked() { mark = true; },
+      async clear() { mark = false; },
+    };
+    const create = () => createGeminiConnector({
+      window: /** @type {any} */ ({ location: { protocol: 'chrome-extension:' }, navigator }),
+      chromeApi: { storage: { local, session }, permissions: { contains: async () => true } },
+      revocationStore,
+    });
+    const a = create();
+    await a.init();
+    await a.enable();
+    await a.setApiKey(SECRET_KEY, { remember: true });
+    failRead = true;
+
+    const b = create();
+    const status = await b.init();
+    equal([status.storageUnavailable, status.ready], [true, false]);
+    const sent = await b.sendStructured({
+      systemInstruction: 'Rule', userText: '{}', responseSchema: { type: 'OBJECT' },
+      validate: validateWriteRetellResponse,
+    });
+    equal(sent.code, 'storage-unavailable');
+    equal((await b[action]()).ok, true);
+    equal(status.hasKey, true);
+    if (action === 'disable') {
+      equal(local.raw.get(settingsKey).enabled, false);
+      equal(local.raw.has(localKey), true);
+    } else {
+      equal([local.raw.has(localKey), session.raw.has(sessionKey)], [false, false]);
+    }
+  }
+});
+
+test('Đợt 2c.review: ghi lại dấu bền khi trước đó chỉ lưu được ở phiên', async () => {
+  const { registerGeminiPermissionRevocation } = await import('../src/ai/gemini.js');
+  const settingsKey = 'elis_google_ai_settings_v1';
+  const sessionMarker = 'elis_google_ai_permission_reenable_v1';
+  const local = createMemoryStorageArea();
+  const session = createMemoryStorageArea();
+  const removed = new Set();
+  const added = new Set();
+  const scopes = [GEMINI_ORIGIN_PATTERN];
+  let granted = true;
+  let mark = false;
+  let failMark = false;
+  let writes = 0;
+  const revocationStore = {
+    async needsEnable() { return mark; },
+    async markRevoked() {
+      writes++;
+      if (failMark) throw new Error('Cannot write to IndexedDB');
+      mark = true;
+    },
+    async clear() { mark = false; },
+  };
+  const chromeApi = {
+    storage: { local, session },
+    permissions: {
+      contains: async () => granted,
+      onRemoved: { addListener: fn => removed.add(fn) },
+      onAdded: { addListener: fn => added.add(fn) },
+    },
+  };
+  const create = () => createGeminiConnector({
+    window: /** @type {any} */ ({ location: { protocol: 'chrome-extension:' }, navigator }),
+    chromeApi, revocationStore,
+  });
+  const drain = () => navigator.locks.request('elis-gemini-settings', () => {});
+  const a = create();
+  await a.init();
+  await a.enable();
+  await a.setApiKey(SECRET_KEY, { remember: true });
+  const set = local.set;
+  local.set = async input => {
+    if (input[settingsKey]?.enabled === false) throw new Error('Cannot persist disabled setting');
+    await set(input);
+  };
+  removed.clear();
+  added.clear();
+  registerGeminiPermissionRevocation(chromeApi, navigator.locks, revocationStore);
+  failMark = true;
+  granted = false;
+  removed.forEach(fn => fn({ origins: scopes }));
+  await drain();
+  equal([mark, session.raw.get(sessionMarker)], [false, true]);
+
+  const b = create();
+  await b.init();
+  const priorWrites = writes;
+  await b.refreshPermission();
+  await b.refreshPermission();
+  const repeatedWrites = writes - priorWrites;
+
+  failMark = false;
+  granted = true;
+  added.forEach(fn => fn({ origins: scopes }));
+  await drain();
+  equal([mark, local.raw.get(settingsKey).enabled, repeatedWrites], [true, true, 0]);
+  session.raw.clear();
+  equal((await create().init()).enabled, false);
+
+  // All writes fail on a later revoke. A delayed grant event must not undo a newer explicit enable.
+  await b.enable();
+  removed.clear();
+  added.clear();
+  registerGeminiPermissionRevocation(chromeApi, navigator.locks, revocationStore);
+  failMark = true;
+  const setSession = session.set;
+  session.set = async () => { throw new Error('Cannot write the session mark'); };
+  granted = false;
+  removed.forEach(fn => fn({ origins: scopes }));
+  await drain();
+  equal([mark, session.raw.has(sessionMarker)], [false, false]);
+  failMark = false;
+  session.set = setSession;
+  granted = true;
+  equal((await b.enable()).ok, true);
+  added.forEach(fn => fn({ origins: scopes }));
+  await drain();
+  equal([mark, session.raw.has(sessionMarker), (await create().init()).ready], [false, false, true]);
+});
````
