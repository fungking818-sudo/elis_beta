# Gói review Claude — Vá đóng menu Thêm & thu thanh khi tiêu điểm vào iframe (Mục 9.87)

- **Trạng thái:** Chờ review Claude.
- **Ngày:** 15/12/2026
- **Commit nền:** `aa4db8c` (chuỗi từ `de8dc39`)
- **Bản build kiểm tra:** `dist/` (50 tệp, khớp nguồn sau `python scripts/build.py`)

## 1. Phạm vi & tiêu chí nghiệm thu (Mục 9.87)

Khi người học mở `Thêm`, đặt tiêu điểm vào một lệnh, rời vùng điều khiển rồi chuyển tiêu điểm vào trình phát nhúng (`<iframe>`):
- `src/study/popover.js` đóng menu (`restoreFocus: false`) khi `focusout` (`relatedTarget === null`) hoặc `window.blur` cho thấy `document.activeElement` đã chuyển sang `HTMLIFrameElement`.
- `src/study/frame-controls.js` kiểm tra lại ở microtask sau khi menu đóng và hẹn thu thanh theo `leaveDelayMs` khi con trỏ đã rời vùng, giữ nguyên tiêu điểm ở iframe trình phát.
- Không ảnh hưởng tới di chuyển trong menu (`ArrowDown`/`ArrowUp`), `Esc`, bấm ra ngoài hay mở `Sổ Note`/`Kể lại`.

## 2. Tóm tắt kiểm thử

- `python scripts/build.py`: **PASS** (`50 files`).
- `python -X utf8 artifacts/local/verification/review_986.py`: **4/4 PASS trên Chrome** và **4/4 PASS trên Edge**.
- `python -X utf8 artifacts/local/verification/review_982.py`: **3/3 PASS**.
- Hồi quy nhóm liên quan (`9.87`, `9.85`, `9.83`, `9.81`, `Fix 03`, `2b.3`, `2b.4` — gồm `Esc`, Sổ Note và Kể lại): **33/33 PASS**.
- Codex chạy toàn bộ trên bản `811b6e9` sau khi khởi tạo lại trạng thái nút trong ca 9.87. Chrome và Edge đều đạt **268/268**. Chrome từng timeout ở ca sao chép prompt khi chạy đồng thời với Edge, sau đó đạt toàn bộ khi chạy riêng.
- **Chưa xác minh:** YouTube nhúng thật có âm thanh và thiết bị cảm ứng vật lý (theo checklist mục `9.86`).

## 3. Câu hỏi review cho Claude

1. Dùng `queueMicrotask` + `window.blur` kiểm `active instanceof HTMLIFrameElement` ở cả `popover.js` và `frame-controls.js` có góc cạnh nào trên trình duyệt khác origin hoặc khi cửa sổ trình duyệt mất focus (Alt+Tab) trong lúc đang mở menu không?
2. Thứ tự microtask giữa `popover.js` và `frame-controls.js` có phụ thuộc vào thứ tự đăng ký listener không (trong trường hợp `frame-controls` chạy microtask trước `popover`)?

## 4. Diff thực tế (so với `aa4db8c`)

```diff
warning: in the working copy of 'tests/m2a_cases.js', LF will be replaced by CRLF the next time Git touches it
diff --git a/src/study/frame-controls.js b/src/study/frame-controls.js
index e188815..17f2812 100644
--- a/src/study/frame-controls.js
+++ b/src/study/frame-controls.js
@@ -39,6 +39,7 @@ export function createFrameControls({
   const win = document.defaultView;
   const NodeCtor = win?.Node ?? Node;
   const HtmlElementCtor = win?.HTMLElement ?? HTMLElement;
+  const IframeCtor = win?.HTMLIFrameElement ?? HTMLIFrameElement;
   const safeHideDelay = Number.isFinite(hideDelayMs) && hideDelayMs > 0 ? hideDelayMs : DEFAULT_HIDE_DELAY_MS;
   const safeLeaveDelay = Number.isFinite(leaveDelayMs) && leaveDelayMs >= 0 ? leaveDelayMs : DEFAULT_LEAVE_DELAY_MS;

@@ -239,10 +240,20 @@ export function createFrameControls({
       || (pinned && videoControls.contains(next))
     )) return;
     keyboardActive = false;
-    if (pinned || isWatchSubmenuOpen()) {
+    if (pinned) {
       render();
       return;
     }
+    if (isWatchSubmenuOpen()) {
+      render();
+      if (!next) {
+        queueMicrotask(() => {
+          if (destroyed || pinned || keyboardActive || hoveringActions || isWatchSubmenuOpen()) return;
+          if (open) scheduleHide(pointerInside ? safeHideDelay : safeLeaveDelay);
+        });
+      }
+      return;
+    }
     if (pointerInside) {
       render();
       scheduleHide(safeHideDelay);
@@ -251,6 +262,19 @@ export function createFrameControls({
     }
   }

+  function onWindowBlur() {
+    if (destroyed || !isFullscreen()) return;
+    const active = document.activeElement;
+    if (!(active instanceof IframeCtor)) return;
+    keyboardActive = false;
+    hoveringActions = false;
+    pointerInside = false;
+    queueMicrotask(() => {
+      if (destroyed || pinned || keyboardActive || hoveringActions || isWatchSubmenuOpen()) return;
+      if (open) scheduleHide(safeLeaveDelay);
+    });
+  }
+
   /** @param {PointerEvent} event */
   function onDocumentPointerDown(event) {
     recentPointerInput = true;
@@ -312,6 +336,7 @@ export function createFrameControls({
   handle.addEventListener('click', onHandleClick);
   document.addEventListener('pointerdown', onDocumentPointerDown, true);
   document.addEventListener('keydown', onDocumentKeyDown, true);
+  win?.addEventListener('blur', onWindowBlur);

   render();

@@ -341,6 +366,7 @@ export function createFrameControls({
       handle.removeEventListener('click', onHandleClick);
       document.removeEventListener('pointerdown', onDocumentPointerDown, true);
       document.removeEventListener('keydown', onDocumentKeyDown, true);
+      win?.removeEventListener('blur', onWindowBlur);
     },
   };
 }
diff --git a/src/study/popover.js b/src/study/popover.js
index 10179a3..f4a28c0 100644
--- a/src/study/popover.js
+++ b/src/study/popover.js
@@ -164,16 +164,32 @@ export function createPopoverMenu({
     close({ restoreFocus: focusStayedInMenu });
   });

+  const win = document.defaultView;
+  const IframeCtor = win?.HTMLIFrameElement ?? HTMLIFrameElement;
+
+  function dismissIfFocusedInIframe() {
+    if (!isOpen()) return;
+    const active = document.activeElement;
+    if (active && (menu.contains(active) || toggle.contains(active))) return;
+    if (active instanceof IframeCtor) {
+      close({ restoreFocus: false });
+    }
+  }
+
   function handleFocusOut(event) {
     if (!isOpen()) return;
     const next = event.relatedTarget;
-    if (!next) return;
+    if (!next) {
+      queueMicrotask(dismissIfFocusedInIframe);
+      return;
+    }
     if (!menu.contains(next) && !toggle.contains(next)) {
       close({ restoreFocus: false });
     }
   }
   toggle.addEventListener('focusout', handleFocusOut);
   menu.addEventListener('focusout', handleFocusOut);
+  win?.addEventListener('blur', dismissIfFocusedInIframe);

   function handleOutside(event) {
     if (!isOpen()) return;
diff --git a/tests/m2a_cases.js b/tests/m2a_cases.js
index b7b2781..1e7e825 100644
--- a/tests/m2a_cases.js
+++ b/tests/m2a_cases.js
@@ -1,6 +1,7 @@
 import { createLibrary } from '../src/storage/library.js';
 import { buildDictationGroups, findDictationItem, isValidDictationKey, parseDictationGroupId } from '../src/study/dictation-groups.js';
 import { createFrameControls } from '../src/study/frame-controls.js';
+import { createPopoverMenu } from '../src/study/popover.js';
 import { createLearningView, resolveWatchCaptionCue } from '../src/study/learning.js';
 import { clampSeekTarget, SUBTITLE_DISPLAY_KEY } from '../src/study/view-controls.js';
 import { parseSrt } from '../src/subtitles/srt.js';
@@ -2268,3 +2269,64 @@ test('Mục 9.85 phần 3: bấm từ trong đáp án để tra Oxford/Cambridge
       expect(byId('lookup-oxford').href.includes('q=Today%20I%27m%20very%20happy.'), byId('lookup-oxford').href);
     }, { width: 1366, height: 768 });
   }));
+
+test('Vá 9.87: tiêu điểm chuyển từ menu Thêm vào iframe trình phát sẽ đóng menu, thu thanh theo độ trễ và giữ tiêu điểm ở trình phát', async () => {
+  const host = document.createElement('iframe');
+  document.body.append(host);
+  try {
+    const win = host.contentWindow;
+    const view = win.document;
+    view.body.append(view.importNode(document.getElementById('study-workspace'), true));
+    const el = id => view.getElementById(id);
+    const watch = el('watch-bar');
+    watch.hidden = false;
+    const menu = el('watch-more-menu');
+    const bar = createFrameControls({
+      document: view,
+      dock: el('learning-frame-dock'),
+      handle: el('frame-actions-handle'),
+      panel: el('learning-frame-actions'),
+      videoControls: el('video-controls'),
+      watchBar: watch,
+      isFullscreen: () => true,
+      hideDelayMs: 40,
+      leaveDelayMs: 25,
+    });
+    createPopoverMenu({ document: view, toggle: el('watch-more-toggle'), menu });
+
+    // This fixture has an available episode and Note store. Other tests may leave these
+    // controls disabled in the workspace that was cloned above.
+    const noteAction = el('notes-open');
+    const saveAction = el('save-position');
+    noteAction.disabled = false;
+    saveAction.disabled = false;
+    const player = view.createElement('iframe');
+    player.srcdoc = '<button>Player action</button>';
+    const loaded = new Promise(resolve => player.addEventListener('load', resolve, { once: true }));
+    el('player-embed').hidden = false;
+    el('player-embed').append(player);
+    await loaded;
+
+    bar.setAvailable(true, { actions: true });
+    const pointer = (target, type) => target.dispatchEvent(new win.PointerEvent(type, { pointerType: 'mouse' }));
+    pointer(el('learning-frame-dock'), 'pointerenter');
+    pointer(watch, 'pointerenter');
+    el('watch-more-toggle').focus();
+    el('watch-more-toggle').click();
+    noteAction.focus();
+    equal(view.activeElement === noteAction, true);
+    noteAction.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }));
+    equal([menu.hidden, view.activeElement === saveAction], [false, true]);
+
+    // Leave controls and move focus into player iframe -> menu closes, watchBar collapses after delay, focus stays in player!
+    pointer(watch, 'pointerleave');
+    pointer(el('learning-frame-dock'), 'pointerleave');
+    player.contentDocument.querySelector('button').focus();
+    equal(view.activeElement === player, true);
+    await new Promise(resolve => setTimeout(resolve, 100));
+    equal([menu.hidden, watch.inert, view.activeElement === player], [true, true, true]);
+    bar.destroy();
+  } finally {
+    host.remove();
+  }
+});
```
