# Claude review · Thứ tự Bật và thu hồi quyền Google AI

Nền `fc99d3d`. Xem mục 9.53 của kế hoạch.

## Bản vá

- Trang học và worker dùng mốc cùng trục thời gian `performance.timeOrigin + performance.now()`. Một cấu hình đã bật cũ chỉ gỡ cờ trong bộ nhớ nếu mốc Bật thực sự sau mốc thu hồi. Worker cũng dùng quy tắc đó để bỏ qua thông báo cấp quyền trễ khi người dùng đã Bật lại hợp lệ.
- Khi thử ghi lại sau cấp quyền, đọc local lỗi vẫn không chặn lần thử ghi dấu. Giữ nguyên nhánh Tắt/Xóa khi IndexedDB lỗi đọc.
- Cả hai kho bền và kho phiên cùng từ chối ghi thì chỉ còn cờ trong context đang chạy. Nếu worker bị dừng trước lần ghi thành công, Elis có thể mất dấu.

## Kiểm chứng

- Hai ca thời điểm đều lỗi trên nền và đạt sau vá. Build **47 tệp**. Nhóm 2c **21/21**, hồi quy **256/256** ở mỗi trình duyệt.
- Đã nạp bản build trên Chrome và Edge có giao diện với hồ sơ tạm. Xác nhận quyền qua hộp thoại trình duyệt, đóng Trang học và chủ động dừng worker, thu hồi qua `chrome.permissions.remove` từ popup không chạy bộ kết nối Gemini. Worker thức lại và ghi dấu bền. Sau lần đóng/mở trình duyệt và cấp quyền lại, AI vẫn tắt và tạo 0 yêu cầu.
- Dùng khóa giả và chặn gọi mạng trong phép thử quyền. Lần gọi Gemini thật bằng khóa thử còn mở.

## Chốt vòng review

Claude chốt không thấy lỗi chặn trên `4784e70`. Giữ giới hạn đã biết khi đồng hồ bị chỉnh lùi giữa các phiên và mọi kho cùng không ghi được dấu thu hồi. Lần Bật cũ khi đó có thể trông như đến sau lần thu hồi. Chưa thử máy ngủ rồi thức.

Đã nghiệm thu thêm qua trang quản lý extension thật trên Chrome và Edge trong hồ sơ tạm. Tắt quyền website khi Trang học đóng và worker đã dừng. Google mất quyền, dấu thu hồi được ghi. Sau khởi động lại và cấp lại quyền, Elis vẫn tắt và tạo 0 yêu cầu. Dùng khóa giả và chặn gọi mạng. Còn kiểm Gemini bằng khóa thử thật.

## Diff từ fc99d3d

````diff
diff --git a/src/ai/gemini.js b/src/ai/gemini.js
index 1c17375..9677895 100644
--- a/src/ai/gemini.js
+++ b/src/ai/gemini.js
@@ -75,22 +75,27 @@ async function persistDisabledSetting(chromeApi, current) {
   }
 }

+// Convert the page and worker clocks to the same monotonic timeline.
+function permissionEventTime() {
+  return performance.timeOrigin + performance.now();
+}
+
+function activatedAfter(settings, lostAt) {
+  return typeof settings.activatedAt === 'number' && Number.isFinite(settings.activatedAt)
+    && settings.activatedAt > lostAt;
+}
+
 async function recordPermissionRevocation(chromeApi, revocationStore) {
   // The session mark wakes open tabs, while IndexedDB and local survive a restart.
   const [durableMark] = await Promise.allSettled([
     Promise.resolve().then(() => revocationStore.markRevoked()),
     Promise.resolve().then(() => chromeApi.storage.session.set({ [PERMISSION_REENABLE_KEY]: true })),
   ]);
-  let current;
   try {
-    current = await readGeminiSettings(chromeApi);
-    await persistDisabledSetting(chromeApi, current);
-    return { recordedDurably: true };
+    await persistDisabledSetting(chromeApi, await readGeminiSettings(chromeApi));
+    return true;
   } catch {
-    return {
-      recordedDurably: durableMark.status === 'fulfilled',
-      observedActivation: current && { revision: current.activationRevision },
-    };
+    return durableMark.status === 'fulfilled';
   }
 }

@@ -100,29 +105,29 @@ export function registerGeminiPermissionRevocation(
   locks = globalThis.navigator?.locks,
   revocationStore = createGeminiPermissionStore(),
 ) {
-  let pendingLoss = null;
-  async function recordLoss() {
-    const result = await recordPermissionRevocation(chromeApi, revocationStore);
-    pendingLoss = result.recordedDurably ? null : result;
+  let pendingLossAt = null;
+  async function recordLoss(lostAt) {
+    const recordedDurably = await recordPermissionRevocation(chromeApi, revocationStore);
+    pendingLossAt = recordedDurably ? null : lostAt;
   }
   chromeApi?.permissions?.onRemoved?.addListener?.((removed) => {
     if (!(removed?.origins ?? []).includes(GEMINI_ORIGIN_PATTERN)) return;
-    void withSettingsLock(locks, recordLoss).catch(() => {});
+    const lostAt = permissionEventTime();
+    void withSettingsLock(locks, () => recordLoss(lostAt)).catch(() => {});
   });
   chromeApi?.permissions?.onAdded?.addListener?.((added) => {
     if (!(added?.origins ?? []).includes(GEMINI_ORIGIN_PATTERN)) return;
     void withSettingsLock(locks, async () => {
       const session = chromeApi.storage.session;
-      const sessionMarked = (await session.get(PERMISSION_REENABLE_KEY))[PERMISSION_REENABLE_KEY] === true;
-      if (pendingLoss && !sessionMarked && pendingLoss.observedActivation) {
-        const current = await readGeminiSettings(chromeApi);
-        // A late grant notification can arrive after an explicit enable completed.
-        if (current.activationRevision !== pendingLoss.observedActivation.revision) {
-          pendingLoss = null;
-        }
+      const storedMark = await session.get(PERMISSION_REENABLE_KEY).catch(() => ({}));
+      const sessionMarked = storedMark[PERMISSION_REENABLE_KEY] === true;
+      if (pendingLossAt !== null && !sessionMarked) {
+        const current = await readGeminiSettings(chromeApi).catch(() => null);
+        // Re-grant notifications may be delivered after an explicit enable.
+        if (current && activatedAfter(current, pendingLossAt)) pendingLossAt = null;
       }
-      if (sessionMarked || pendingLoss) {
-        await recordLoss();
+      if (sessionMarked || pendingLossAt !== null) {
+        await recordLoss(pendingLossAt ?? permissionEventTime());
       } else if (await revocationStore.needsEnable()) {
         await persistDisabledSetting(chromeApi, await readGeminiSettings(chromeApi));
       }
@@ -640,7 +645,7 @@ export function createGeminiConnector({
   let permissionLossVersion = 0;
   let handledMissingPermission = false;
   let requiresEnable = false;
-  let revocationUnrecorded = false;
+  let unrecordedLossAt = null;
   let enabling = false;
   let memoryKey = '';
   let sessionEpoch = 0;
@@ -744,9 +749,9 @@ export function createGeminiConnector({
       || requiresEnable !== state.reenable
       || memoryKey !== state.key || rememberKey !== nextRemember
       || settings.keyRevision !== next.keyRevision || settings.settingsRevision !== next.settingsRevision;
-    if (typeof next.activationRevision === 'string' && next.activationRevision !== settings.activationRevision
-      && !state.reenable && !state.permissionStoreUnavailable) {
-      revocationUnrecorded = false;
+    if (unrecordedLossAt !== null && !state.reenable && !state.permissionStoreUnavailable
+      && activatedAfter(next, unrecordedLossAt)) {
+      unrecordedLossAt = null;
     }
     syncingFailed = false;
     permissionStoreUnavailable = state.permissionStoreUnavailable;
@@ -819,7 +824,7 @@ export function createGeminiConnector({
   }

   function isEnabled() {
-    return enabled && !requiresEnable && !revocationUnrecorded;
+    return enabled && !requiresEnable && unrecordedLossAt === null;
   }

   function getStatus() {
@@ -870,11 +875,12 @@ export function createGeminiConnector({
       return;
     }
     handledMissingPermission = true;
-    revocationUnrecorded = true;
+    const lostAt = observedRevocation ? permissionEventTime() : unrecordedLossAt ?? permissionEventTime();
+    unrecordedLossAt = lostAt;
     await runSettingsMutation(async () => {
-      const result = await recordPermissionRevocation(chromeApi, revocationStore);
-      revocationUnrecorded = !result.recordedDurably;
-      return { ok: result.recordedDurably };
+      const recordedDurably = await recordPermissionRevocation(chromeApi, revocationStore);
+      if (recordedDurably && unrecordedLossAt === lostAt) unrecordedLossAt = null;
+      return { ok: recordedDurably };
     }, 'Google AI cần được bật lại sau khi quyền bị thu hồi.');
   }

@@ -910,6 +916,7 @@ export function createGeminiConnector({

   /** Request permission on the user's click, before queueing the settings write. */
   async function enable() {
+    const activatedAt = permissionEventTime();
     const epoch = sessionEpoch;
     const lossVersion = permissionLossVersion;
     permissionVersion += 1;
@@ -942,14 +949,16 @@ export function createGeminiConnector({
       }
       // Keep the durable mark until all other writes succeed.
       await revocationStore.markRevoked();
-      const activationRevision = globalThis.crypto.randomUUID();
-      await writeSettings({ ...current, enabled: true, settingsRevision: activationRevision, activationRevision });
+      await writeSettings({ ...current, enabled: true, settingsRevision: globalThis.crypto.randomUUID(), activatedAt });
       if (reenable) await session.remove(PERMISSION_REENABLE_KEY);
       if (lossVersion !== permissionLossVersion) {
         return { ok: false, message: 'Quyền Google AI đã thay đổi. Hãy bấm Bật lại.' };
       }
       await revocationStore.clear();
-      revocationUnrecorded = false;
+      if (lossVersion !== permissionLossVersion) {
+        return { ok: false, message: 'Quyền Google AI đã thay đổi. Hãy bấm Bật lại.' };
+      }
+      unrecordedLossAt = null;
       return { ok: true, message: 'Đã bật Google AI. Xem trước nội dung ở từng bài rồi bấm Gửi Google AI khi cần.' };
     }, 'Chưa lưu được trạng thái bật Google AI. Hãy thử lại.');
   }
diff --git a/tests/m2c_cases.js b/tests/m2c_cases.js
index 67f419b..068ec88 100644
--- a/tests/m2c_cases.js
+++ b/tests/m2c_cases.js
@@ -1717,16 +1717,74 @@ test('Đợt 2c.review: ghi lại dấu bền khi trước đó chỉ lưu đư
   registerGeminiPermissionRevocation(chromeApi, navigator.locks, revocationStore);
   failMark = true;
   const setSession = session.set;
+  const readLocal = local.get;
   session.set = async () => { throw new Error('Cannot write the session mark'); };
+  local.get = async () => { throw new Error('Cannot read local at permission loss'); };
   granted = false;
   removed.forEach(fn => fn({ origins: scopes }));
   await drain();
   equal([mark, session.raw.has(sessionMarker)], [false, false]);
   failMark = false;
   session.set = setSession;
+  local.get = readLocal;
   granted = true;
+  await nextTask(10);
   equal((await b.enable()).ok, true);
   added.forEach(fn => fn({ origins: scopes }));
   await drain();
   equal([mark, session.raw.has(sessionMarker), (await create().init()).ready], [false, false, true]);
 });
+
+test('Đợt 2c.review: tab lỗi đọc không nhầm cấu hình bật cũ với một lần Bật mới', async () => {
+  const local = createMemoryStorageArea();
+  const session = createMemoryStorageArea();
+  let granted = true;
+  let mark = false;
+  let storageFails = false;
+  const revocationStore = {
+    async needsEnable() { return mark; },
+    async markRevoked() {
+      if (storageFails) throw new Error('IndexedDB write unavailable');
+      mark = true;
+    },
+    async clear() { mark = false; },
+  };
+  const get = local.get;
+  const set = session.set;
+  local.get = async key => {
+    if (storageFails) throw new Error('Local read unavailable at permission loss');
+    return get(key);
+  };
+  session.set = async items => {
+    if (storageFails) throw new Error('Session write unavailable at permission loss');
+    await set(items);
+  };
+  const create = () => createGeminiConnector({
+    window: /** @type {any} */ ({ location: { protocol: 'chrome-extension:' }, navigator }),
+    chromeApi: { storage: { local, session }, permissions: { contains: async () => granted } },
+    revocationStore,
+  });
+  const a = create();
+  await a.init();
+  await a.enable();
+  await a.setApiKey(SECRET_KEY, { remember: true });
+  equal(a.getStatus().ready, true);
+
+  granted = false;
+  storageFails = true;
+  const b = create();
+  equal((await b.init()).ready, false);
+  storageFails = false;
+  granted = true;
+  await b.refreshPermission();
+  equal(b.getStatus().ready, false);
+  equal((await b.sendStructured({
+    systemInstruction: 'Rule', userText: '{}', responseSchema: { type: 'OBJECT' },
+    validate: validateWriteRetellResponse,
+  })).code, 'disabled');
+
+  await nextTask(10);
+  await a.enable();
+  await b.refreshPermission();
+  equal(b.getStatus().ready, true);
+});
````
