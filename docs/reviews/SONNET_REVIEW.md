# Gói review Claude — Hoàn tất 3 phần UI/UX còn lại (Mục 9.85)

- **Trạng thái:** Chờ review Claude.
- **Ngày:** 15/12/2026
- **Commit nền:** `de8dc39`
- **Chuỗi commit local (chưa push):**
  - `71a22a1` — Phần 1: Toàn màn hình Xem hiểu thu thanh lệnh trả chiều cao video.
  - `fe0b830` — Phần 2: Đầu trang Thư viện / Tiến độ / Cài đặt (kèm BBC IPA) và bảng nổi Phụ đề Elis.
  - `c575fb3` — Phần 3: Bấm từ trong đáp án để tra phát âm Oxford/Cambridge/YouGlish và nghe lại lời nhân vật.
  - Commit cuối: bỏ `visibility` transition trên `#study-workspace:fullscreen #watch-bar` (để bấm được ngay ở khung hình đầu tiên) + cập nhật tài liệu & gói review.
- **Bản build kiểm tra:** `dist/` (50 tệp, khớp nguồn sau `python scripts/build.py`).

## 1. Tóm tắt kiểm thử

- `python scripts/build.py`: **PASS** (`50 files`).
- `artifacts/local/verification/review_974.py`: **6/6 PASS**.
- `artifacts/local/verification/review_977.py`: **5/5 PASS**.
- `artifacts/local/verification/review_982.py`: **3/3 PASS**.
- Đo thực tế bằng Chrome CDP + Fullscreen API thật (`requestFullscreen()`) ở `1366×768`, `360×768`, `844×390`: cả 3 kích thước đạt `fullHeight: true`, `quietYields: true`, `practiceClickable: true`.
- Luồng học 10 đoạn Nghe chép liên tiếp (`M7lc1UVf-VE`, 10 câu): `10/10` câu khớp (`10 làm / 0 bỏ qua / 10`), tự trở về `Xem hiểu`.
- Hồi quy toàn bộ (267 ca, hạn chờ 90 giây cục bộ):
  - **Chrome:** `267 passed, 0 failed` (`37.06s`)
  - **Edge:** `267 passed, 0 failed` (`38.41s`)
- **Phần còn chờ kiểm tay:** Nghe âm thanh YouTube nhúng thật trên video cụ thể của người học (đối chiếu bù mốc/ghép câu bằng tai) và thao tác chạm tay trên màn hình cảm ứng vật lý.

## 2. Checklist nghiệm thu tay cho ngày 16/12 (5 bước)

1. Mở video YouTube thật có phụ đề, vào toàn màn hình Elis; kiểm tra khi xem yên thanh lệnh tự thu trả hết chiều cao video và bấm được bánh răng/CC/thanh tua YouTube; gọi lại thanh bằng rê chuột/chạm/`Tab`, mở `Thêm ▾ → Sổ Note / Kể lại`, rồi bấm `Esc` đóng từng lớp.
2. Mở `Tiến độ` và `Cài đặt` (thấy Google AI + `Học IPA (BBC)`), bấm `Esc` quay lại; mở `Phụ đề Elis` chỉnh cỡ chữ/nền/vị trí, xác nhận video và hàng nút giữ nguyên chiều cao.
3. Vào `Luyện đoạn này`, điền liên tiếp 10 đoạn (`Nghe lại` / `Ctrl+Enter` → gõ → `Enter` → `Sau`) kiểm tra không phải cuộn hay tìm lại ô gõ và ghi chú nếu có đoạn bị cắt âm/ghép câu lệch.
4. Sau `Enter` → `Xem đáp án`, bấm một từ vừa nghe hụt để mở `Oxford` / `Cambridge` / `YouGlish`, rồi bấm `▶ Nghe lời nhân vật` và gõ tiếp không mất nháp.
5. Nếu có thiết bị cảm ứng: chạm viền trên trong toàn màn hình để mở/đóng thanh lệnh và mở menu `Thêm ▾` ở màn hình hẹp.

## 3. Câu hỏi review cho Claude

1. Khi thu `#watch-bar` trong toàn màn hình (`frame-controls.js` + `study.css`), có tình huống nào thanh bị tự đóng sớm khi người dùng di chuột giữa `#learning-frame-dock` và `#watch-bar` hoặc khi mở `#watch-more-menu` / `Sổ Note` / `Kể lại` không?
2. Bảng nổi `#caption-settings > .tool-form` (`position: absolute` ở cửa sổ thường, `position: static` trong `#video-controls` toàn màn hình) có nguy cơ bị che hoặc tràn ngang ở `360×768` không?
3. Tokenize `#dictation-answer` thành `.answer-word-btn` (giữ nguyên `textContent` và vẫn hỗ trợ bôi đen cụm từ qua `selectionchange`) có ảnh hưởng đến thao tác copy, chọn cụm nhiều từ hoặc anti-spoiler không?

## 4. Diff thực tế (mã nguồn & giao diện so với `de8dc39`)

```diff
diff --git a/public/study.css b/public/study.css
index 838dad2..fe5408e 100644
--- a/public/study.css
+++ b/public/study.css
@@ -454,7 +454,52 @@ summary:focus-visible { outline: 3px solid var(--focus); outline-offset: 2px; }
   .task-button[data-task-state="done"] .task-state { color: var(--status-success); }
   .task-button[data-task-state="missing"] .task-state { color: #F7CE58; }
 }
-#caption-settings > .tool-form { padding: 8px; }
+#caption-settings {
+  position: relative;
+}
+#caption-settings > summary {
+  display: inline-flex;
+  align-items: center;
+  min-height: 44px;
+  padding: 6px 12px;
+  border: 1px solid var(--card-border);
+  border-radius: 8px;
+  background: var(--background-primary);
+  cursor: pointer;
+  list-style: none;
+}
+#caption-settings > summary::-webkit-details-marker { display: none; }
+#caption-settings > .tool-form {
+  position: absolute;
+  z-index: 7;
+  inset-block-start: calc(100% + 6px);
+  inset-inline-start: 0;
+  min-width: 240px;
+  max-width: min(300px, calc(100vw - 24px));
+  padding: 10px;
+  border: 1px solid var(--card-border);
+  border-radius: 10px;
+  background: var(--background-secondary);
+  box-shadow: 0 8px 20px rgb(0 0 0 / 22%);
+}
+#study-workspace:fullscreen #video-controls #caption-settings > .tool-form {
+  position: static;
+  margin-top: 6px;
+  min-width: 0;
+  max-width: none;
+  box-shadow: none;
+}
+.settings-subsection {
+  margin-top: 12px;
+  padding-top: 10px;
+  border-top: 1px solid var(--card-border);
+  display: grid;
+  gap: 6px;
+}
+.settings-subsection h3 { margin: 0; font-size: .95rem; }
+.settings-subsection p { margin: 0; }
+.card.log:not([open]) { padding: 8px 14px; }
+.card.log > summary { cursor: pointer; font-weight: 600; color: var(--text-secondary); }
 #learning-draft { field-sizing: content; min-height: 5.5rem; max-height: 10rem; }
 .dictation-input-row {
   display: grid;
@@ -501,8 +546,11 @@ summary:focus-visible { outline: 3px solid var(--focus); outline-offset: 2px; }
 }
 #dictation-actions { justify-content: space-between; margin-top: 4px; }
 #dictation-summary { font-size: .8rem; font-variant-numeric: tabular-nums; }
-.learning-lookup { display: flex; flex-wrap: wrap; gap: 6px; }
-.learning-lookup a {
+.learning-lookup { display: grid; gap: 6px; }
+.lookup-context-label { margin: 0; font-size: .78rem; line-height: 1.35; }
+.lookup-links-row { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
+.learning-lookup a,
+.lookup-replay-btn {
   display: inline-flex;
   align-items: center;
   min-height: 32px;
@@ -514,7 +562,35 @@ summary:focus-visible { outline: 3px solid var(--focus); outline-offset: 2px; }
   background: var(--background-primary);
   text-decoration: none;
 }
-.learning-lookup a:hover { border-color: var(--focus); }
+.learning-lookup a:hover,
+.lookup-replay-btn:hover:not(:disabled) { border-color: var(--focus); }
+.answer-word-btn {
+  display: inline;
+  min-width: 0;
+  min-height: 0;
+  padding: 1px 3px;
+  margin: 0;
+  border: 1px solid transparent;
+  border-radius: 4px;
+  background: transparent;
+  color: inherit;
+  font: inherit;
+  line-height: inherit;
+  text-decoration: underline dotted var(--card-border);
+  text-underline-offset: 3px;
+  cursor: pointer;
+}
+.answer-word-btn:hover,
+.answer-word-btn:focus-visible {
+  border-color: var(--focus);
+  background: var(--background-primary);
+}
+.answer-word-btn[aria-pressed="true"] {
+  border-color: var(--focus);
+  background: var(--background-primary);
+  font-weight: 700;
+  text-decoration: none;
+}
 #dictation-feedback { display: grid; gap: 8px; }
 #dictation-feedback button { justify-self: start; }
 #dictation-words { display: flex; flex-wrap: wrap; gap: 4px 8px; list-style: none; padding: 0; margin: 0; }
@@ -809,16 +885,38 @@ summary:focus-visible { outline: 3px solid var(--focus); outline-offset: 2px; }
   background: #000;
 }
 #study-workspace:fullscreen #watch-bar {
-  margin-top: 0;
-  border-width: 1px 0 0;
-  border-radius: 0;
-  padding: 8px 12px;
+  grid-area: 1 / 1 / 2 / 2;
+  position: absolute;
+  z-index: 4;
+  inset: 96px 12px auto 12px;
+  width: fit-content;
+  max-width: calc(100% - 24px);
+  margin: 0 auto;
+  padding: 6px 10px;
+  border: 1px solid var(--card-border);
+  border-radius: 10px;
   background: var(--background-secondary);
+  box-shadow: 0 8px 20px #0006;
+  opacity: 0;
+  pointer-events: none;
+  transform: translateY(-6px);
+  transition: opacity 150ms ease, transform 150ms ease;
+}
+#study-workspace:fullscreen #watch-bar[data-fs-open="true"] {
+  opacity: 1;
+  pointer-events: auto;
+  transform: translateY(0);
 }
 #study-workspace:fullscreen #watch-seek-status {
-  margin-top: 0;
-  border-width: 1px 0 0;
-  border-radius: 0;
+  grid-area: 1 / 1 / 2 / 2;
+  position: absolute;
+  z-index: 4;
+  inset: auto 12px 12px 12px;
+  width: fit-content;
+  max-width: calc(100% - 24px);
+  margin: 0 auto;
+  border: 1px solid var(--status-warning);
+  border-radius: 8px;
   padding: 6px 12px;
   background: var(--background-secondary);
 }
diff --git a/public/study.html b/public/study.html
index 37b2dd5..efcbdc8 100644
--- a/public/study.html
+++ b/public/study.html
@@ -14,8 +14,8 @@
       <h1>Trang học Elis</h1>
       <div class="row header-actions">
         <button id="library-toggle" type="button" aria-expanded="true" aria-controls="library-panel">Thư viện</button>
-        <button id="viewlog-toggle" type="button" aria-expanded="false" aria-controls="viewlog-panel">Nhật ký học</button>
-        <button id="ai-settings-toggle" type="button" aria-expanded="false" aria-controls="ai-settings-panel">Google AI (tùy chọn)</button>
+        <button id="viewlog-toggle" type="button" aria-expanded="false" aria-controls="viewlog-panel">Tiến độ</button>
+        <button id="ai-settings-toggle" type="button" aria-expanded="false" aria-controls="ai-settings-panel">Cài đặt</button>
       </div>
     </header>
     <section id="library-panel" class="card tool-card" aria-labelledby="library-heading">
@@ -33,7 +33,7 @@
     </section>
     <section id="viewlog-panel" class="card tool-card" aria-labelledby="viewlog-heading" hidden>
       <div class="viewlog-header">
-        <h2 id="viewlog-heading">Nhật ký học</h2>
+        <h2 id="viewlog-heading">Tiến độ &amp; Nhật ký học</h2>
         <div class="row viewlog-date-controls" role="group" aria-label="Chọn ngày nhật ký">
           <button id="viewlog-prev-day" type="button" aria-label="Ngày trước">‹ Ngày trước</button>
           <input id="viewlog-date" type="date" aria-label="Chọn ngày xem nhật ký">
@@ -102,9 +102,10 @@
     </section>
     <section id="ai-settings-panel" class="card tool-card" aria-labelledby="ai-settings-heading" hidden>
       <div class="viewlog-header">
-        <h2 id="ai-settings-heading">Google AI (tùy chọn)</h2>
+        <h2 id="ai-settings-heading">Cài đặt</h2>
         <span id="ai-status-badge" class="secondary" role="status">Đang tắt</span>
       </div>
+      <h3>Google AI (tùy chọn)</h3>
       <p class="secondary">Chỉ kết nối tới generativelanguage.googleapis.com khi bạn đã bật, xem trước nội dung và bấm Gửi Google AI. Khóa riêng gửi qua header, không ghi vào URL, log hay bản sao lưu.</p>
       <div class="row">
         <button id="ai-enable-toggle" class="primary" type="button" aria-pressed="false">Bật Google AI</button>
@@ -131,6 +132,13 @@
         </select>
         <p id="ai-settings-feedback" class="secondary" role="status" hidden></p>
       </div>
+      <section id="reference-materials" class="settings-subsection" aria-labelledby="reference-heading">
+        <h3 id="reference-heading">Tài liệu tham khảo</h3>
+        <p class="secondary">Dùng khi muốn tự ôn thêm quy tắc phát âm chung ngoài đoạn phim hiện tại.</p>
+        <div class="row">
+          <a id="link-bbc-ipa" class="button" href="https://www.bbc.co.uk/learningenglish/english/features/pronunciation" target="_blank" rel="noopener noreferrer">Học IPA (BBC)</a>
+        </div>
+      </section>
     </section>
     <div id="study-workspace" class="workspace">
       <section class="card video-card" aria-label="Video YouTube">
@@ -274,11 +282,15 @@
                   <button id="dictation-show-answer" type="button" aria-expanded="false" aria-controls="dictation-answer">Xem đáp án</button>
                   <p id="dictation-answer" class="cue-text" hidden></p>
                 </section>
-                <nav id="learning-lookup" class="learning-lookup" aria-label="Tra cứu ngoài" hidden>
-                  <a id="lookup-oxford" target="_blank" rel="noopener noreferrer">Oxford</a>
-                  <a id="lookup-cambridge" target="_blank" rel="noopener noreferrer">Cambridge</a>
-                  <a id="lookup-youglish" target="_blank" rel="noopener noreferrer">YouGlish</a>
-                  <a id="lookup-deepl" target="_blank" rel="noopener noreferrer">DeepL</a>
+                <nav id="learning-lookup" class="learning-lookup" aria-label="Tra cứu phát âm và nghĩa ngoài" hidden>
+                  <p id="lookup-context-label" class="lookup-context-label secondary"></p>
+                  <div class="lookup-links-row">
+                    <a id="lookup-oxford" target="_blank" rel="noopener noreferrer">Oxford (từ điển)</a>
+                    <a id="lookup-cambridge" target="_blank" rel="noopener noreferrer">Cambridge (từ điển)</a>
+                    <a id="lookup-youglish" target="_blank" rel="noopener noreferrer">YouGlish (nghe mẫu)</a>
+                    <a id="lookup-deepl" target="_blank" rel="noopener noreferrer">DeepL</a>
+                    <button id="lookup-replay-cue" type="button" class="lookup-replay-btn">▶ Nghe lời nhân vật</button>
+                  </div>
                 </nav>
                 <div id="dictation-confirm" class="dictation-confirm" role="alertdialog" aria-labelledby="dictation-confirm-text" hidden>
                   <p id="dictation-confirm-text">Are you sure?</p>
@@ -531,8 +543,7 @@
           </div>
           <div class="row captions">
             <button id="mode-prepare" type="button" aria-pressed="true">Chuẩn bị nội dung</button>
-            <a id="link-bbc-ipa" class="button" href="https://www.bbc.co.uk/learningenglish/english/features/pronunciation" target="_blank" rel="noopener noreferrer">Học IPA (BBC)</a>
-            <details id="caption-settings">
+            <details id="caption-settings" class="caption-settings-popover">
               <summary>Phụ đề Elis</summary>
               <div class="tool-form">
                 <label for="caption-size">Cỡ chữ</label>
diff --git a/src/study.js b/src/study.js
index ce580b6..083739f 100644
--- a/src/study.js
+++ b/src/study.js
@@ -68,6 +68,7 @@ const frameControls = createFrameControls({
   handle: button('frame-actions-handle'),
   panel: element('learning-frame-actions'),
   videoControls,
+  watchBar: element('watch-bar'),
   isFullscreen: () => document.fullscreenElement === studyWorkspace,
 });
 const logOutput = /** @type {HTMLTextAreaElement} */ (element('log-output'));
@@ -287,6 +288,35 @@ studyWorkspace.addEventListener('keydown', (event) => {
   }
 });

+const captionSettingsDetails = document.getElementById('caption-settings');
+if (captionSettingsDetails instanceof HTMLDetailsElement) {
+  captionSettingsDetails.addEventListener('keydown', (event) => {
+    if (event.key === 'Escape' && captionSettingsDetails.open && !event.isComposing) {
+      event.preventDefault();
+      event.stopPropagation();
+      captionSettingsDetails.open = false;
+      const summary = captionSettingsDetails.querySelector('summary');
+      if (summary instanceof HTMLElement) summary.focus({ preventScroll: true });
+    }
+  });
+  document.addEventListener('pointerdown', (event) => {
+    if (!captionSettingsDetails.open) return;
+    if (event.target instanceof Node && captionSettingsDetails.contains(event.target)) return;
+    captionSettingsDetails.open = false;
+  }, true);
+}
+for (const [panelId, toggleId] of [['viewlog-panel', 'viewlog-toggle'], ['ai-settings-panel', 'ai-settings-toggle']]) {
+  const panelEl = document.getElementById(panelId);
+  const toggleEl = document.getElementById(toggleId);
+  panelEl?.addEventListener('keydown', (event) => {
+    if (event.key === 'Escape' && !panelEl.hidden && !event.isComposing) {
+      event.preventDefault();
+      toggleEl?.click();
+      toggleEl?.focus({ preventScroll: true });
+    }
+  });
+}
+
 /** @param {string} id @param {string} message */
 function showInlineError(id, message) {
   const output = element(id);
diff --git a/src/study/frame-controls.js b/src/study/frame-controls.js
index 078af50..e188815 100644
--- a/src/study/frame-controls.js
+++ b/src/study/frame-controls.js
@@ -19,6 +19,7 @@ const DEFAULT_LEAVE_DELAY_MS = 350;
  *   handle: HTMLButtonElement,
  *   panel: HTMLElement,
  *   videoControls: HTMLElement,
+ *   watchBar?: HTMLElement | null,
  *   isFullscreen?: () => boolean,
  *   hideDelayMs?: number,
  *   leaveDelayMs?: number,
@@ -30,6 +31,7 @@ export function createFrameControls({
   handle,
   panel,
   videoControls,
+  watchBar = null,
   isFullscreen = () => false,
   hideDelayMs = DEFAULT_HIDE_DELAY_MS,
   leaveDelayMs = DEFAULT_LEAVE_DELAY_MS,
@@ -59,15 +61,22 @@ export function createFrameControls({
     }
   }

+  function isWatchSubmenuOpen() {
+    return Boolean(isFullscreen() && watchBar && !watchBar.hidden && watchBar.querySelector('.popover-menu:not([hidden])'));
+  }
+
   function hasActiveFocus() {
     const active = document.activeElement;
     if (!(active instanceof NodeCtor)) return false;
-    return dock.contains(active) || (pinned && videoControls.contains(active));
+    return dock.contains(active)
+      || (isFullscreen() && Boolean(watchBar && !watchBar.hidden && watchBar.contains(active)))
+      || (pinned && videoControls.contains(active));
   }

   function render() {
     const canOpen = available && hasActions;
-    const effectiveOpen = canOpen && (open || pinned || keyboardActive);
+    const submenuOpen = isWatchSubmenuOpen();
+    const effectiveOpen = canOpen && (open || pinned || keyboardActive || submenuOpen);
     dock.dataset.available = String(available);
     dock.dataset.hasActions = String(canOpen);
     dock.dataset.open = String(effectiveOpen);
@@ -75,15 +84,20 @@ export function createFrameControls({
     handle.disabled = !canOpen;
     panel.inert = !effectiveOpen;
     handle.setAttribute('aria-expanded', String(effectiveOpen));
+    if (watchBar) {
+      const fs = Boolean(isFullscreen());
+      watchBar.dataset.fsOpen = String(effectiveOpen);
+      watchBar.inert = fs && !effectiveOpen;
+    }
   }

   function scheduleHide(delay) {
     clearTimer();
-    if (destroyed || !available || !hasActions || !open || pinned || keyboardActive || hoveringActions) return;
+    if (destroyed || !available || !hasActions || !open || pinned || keyboardActive || hoveringActions || isWatchSubmenuOpen()) return;
     if (!win) return;
     hideTimer = win.setTimeout(() => {
       hideTimer = null;
-      if (destroyed || pinned || keyboardActive || hoveringActions) return;
+      if (destroyed || pinned || keyboardActive || hoveringActions || isWatchSubmenuOpen()) return;
       open = false;
       pointerInside = false;
       render();
@@ -219,9 +233,13 @@ export function createFrameControls({
   /** @param {FocusEvent} event */
   function onFocusOut(event) {
     const next = event.relatedTarget;
-    if (next instanceof NodeCtor && (dock.contains(next) || (pinned && videoControls.contains(next)))) return;
+    if (next instanceof NodeCtor && (
+      dock.contains(next)
+      || (isFullscreen() && Boolean(watchBar && watchBar.contains(next)))
+      || (pinned && videoControls.contains(next))
+    )) return;
     keyboardActive = false;
-    if (pinned) {
+    if (pinned || isWatchSubmenuOpen()) {
       render();
       return;
     }
@@ -238,14 +256,25 @@ export function createFrameControls({
     recentPointerInput = true;
     if (!open || pinned) return;
     const target = event.target;
-    if (target instanceof NodeCtor && (dock.contains(target) || videoControls.contains(target))) {
-      if (!keyboardActive) scheduleHide(safeHideDelay);
+    if (target instanceof NodeCtor && (dock.contains(target) || videoControls.contains(target) || (isFullscreen() && Boolean(watchBar?.contains(target))))) {
+      if (!keyboardActive && !isWatchSubmenuOpen()) scheduleHide(safeHideDelay);
       return;
     }
     keyboardActive = false;
     hide({ force: true });
   }

+  /** @param {KeyboardEvent} event */
+  function onWatchBarKeyDown(event) {
+    if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing) return;
+    if (!isFullscreen() || pinned || isWatchSubmenuOpen()) return;
+    if (!open) return;
+    event.preventDefault();
+    handle.focus({ preventScroll: true });
+    keyboardActive = false;
+    hide({ force: true });
+  }
+
   /** @param {KeyboardEvent} event */
   function onDocumentKeyDown(event) {
     // Tab can move focus into the dock. Escape may only restore the focus
@@ -274,6 +303,11 @@ export function createFrameControls({
   dock.addEventListener('keydown', onDockKeyDown);
   videoControls.addEventListener('focusin', onFocusIn);
   videoControls.addEventListener('focusout', onFocusOut);
+  watchBar?.addEventListener('pointerenter', onActionsPointerEnter);
+  watchBar?.addEventListener('pointerleave', onActionsPointerLeave);
+  watchBar?.addEventListener('focusin', onFocusIn);
+  watchBar?.addEventListener('focusout', onFocusOut);
+  watchBar?.addEventListener('keydown', onWatchBarKeyDown);
   dock.addEventListener('mousedown', onDockMouseDown);
   handle.addEventListener('click', onHandleClick);
   document.addEventListener('pointerdown', onDocumentPointerDown, true);
@@ -298,6 +332,11 @@ export function createFrameControls({
       dock.removeEventListener('keydown', onDockKeyDown);
       videoControls.removeEventListener('focusin', onFocusIn);
       videoControls.removeEventListener('focusout', onFocusOut);
+      watchBar?.removeEventListener('pointerenter', onActionsPointerEnter);
+      watchBar?.removeEventListener('pointerleave', onActionsPointerLeave);
+      watchBar?.removeEventListener('focusin', onFocusIn);
+      watchBar?.removeEventListener('focusout', onFocusOut);
+      watchBar?.removeEventListener('keydown', onWatchBarKeyDown);
       dock.removeEventListener('mousedown', onDockMouseDown);
       handle.removeEventListener('click', onHandleClick);
       document.removeEventListener('pointerdown', onDocumentPointerDown, true);
diff --git a/src/study/learning.js b/src/study/learning.js
index 36e7831..89117a0 100644
--- a/src/study/learning.js
+++ b/src/study/learning.js
@@ -269,12 +269,15 @@ export function createLearningView({
   const resetConfirmYesButton = byId('dictation-reset-confirm-yes');
   const resetConfirmNoButton = byId('dictation-reset-confirm-no');
   const lookupNav = byId('learning-lookup');
+  const lookupContextLabel = byId('lookup-context-label');
+  const lookupReplayButton = byId('lookup-replay-cue');
   const lookupLinks = {
     oxford: byId('lookup-oxford'),
     cambridge: byId('lookup-cambridge'),
     youglish: byId('lookup-youglish'),
     deepl: byId('lookup-deepl'),
   };
+  let selectedAnswerWord = '';
   const playback = new SegmentPlayback();
   const draftWrites = new Map();
   const dictationAttempts = new Map();
@@ -390,7 +393,7 @@ export function createLearningView({
     toggle: watchMoreToggle,
     menu: watchMoreMenuEl,
     getBoundary: () => document.fullscreenElement || document.documentElement,
-    preferUp: () => Boolean(document.fullscreenElement),
+    preferUp: () => false,
     onBeforeOpen: () => sidebarMoreMenu.close(),
   });
   const sidebarMoreMenu = createPopoverMenu({
@@ -544,8 +547,11 @@ export function createLearningView({
     invalidateRetellAi({ clearResult: false, closePreview: true });
     if (retellPanel) retellPanel.hidden = true;
     if (retellNudge && mode !== 'understand') retellNudge.hidden = true;
-    if (restoreFocus && wasOpen && retellOpener && retellOpener.isConnected && !retellOpener.hidden && !retellOpener.disabled) {
-      retellOpener.focus({ preventScroll: true });
+    if (restoreFocus && wasOpen) {
+      const target = retellOpener && retellOpener.isConnected && !retellOpener.hidden && !retellOpener.disabled && !retellOpener.closest?.('[inert]')
+        ? retellOpener
+        : byId('frame-actions-handle');
+      if (target && !target.hidden && !target.disabled) target.focus({ preventScroll: true });
     }
     if (!retellOpen) retellOpener = null;
     syncViewlogActivity();
@@ -702,8 +708,11 @@ export function createLearningView({
     clearNotePracticeCopyFeedback();
     setNotesBanner('');
     if (notesPanel) notesPanel.hidden = true;
-    if (restoreFocus && wasOpen && notesOpener && notesOpener.isConnected && !notesOpener.hidden && !notesOpener.disabled) {
-      notesOpener.focus({ preventScroll: true });
+    if (restoreFocus && wasOpen) {
+      const target = notesOpener && notesOpener.isConnected && !notesOpener.hidden && !notesOpener.disabled && !notesOpener.closest?.('[inert]')
+        ? notesOpener
+        : byId('frame-actions-handle');
+      if (target && !target.hidden && !target.disabled) target.focus({ preventScroll: true });
     }
     if (!notesOpen) notesOpener = null;
     syncViewlogActivity();
@@ -2292,6 +2301,7 @@ export function createLearningView({
     closeResetConfirm();
     sidebarMoreMenu.close();
     clearHintOutput();
+    selectedAnswerWord = '';
     selected = cue ?? null;
     if (mode === 'dictation' && selected) dictationPositions.set(scope, selected.id);
     cuePosition.textContent = mode === 'review'
@@ -2442,9 +2452,11 @@ export function createLearningView({
   function selectedLookupText() {
     const selection = document.defaultView?.getSelection?.();
     const text = selection?.toString().trim();
-    if (!text) return selected?.text ?? '';
-    const inAllowed = node => Boolean(node && answer.contains(node));
-    if (inAllowed(selection.anchorNode) && inAllowed(selection.focusNode)) return text;
+    if (text) {
+      const inAllowed = node => Boolean(node && answer.contains(node));
+      if (inAllowed(selection.anchorNode) && inAllowed(selection.focusNode)) return text;
+    }
+    if (selectedAnswerWord) return selectedAnswerWord;
     return selected?.text ?? '';
   }

@@ -2452,14 +2464,68 @@ export function createLearningView({
     const active = mode === 'review' ? reviewTurn : currentAttempt();
     const allowed = practicesCue() && Boolean(selected?.text?.trim())
       && (Boolean(active?.result) || Boolean(active?.revealed));
-    const urls = allowed ? buildExternalLookupUrls(selectedLookupText()) : null;
+    const term = allowed ? selectedLookupText() : '';
+    const urls = allowed ? buildExternalLookupUrls(term) : null;
     lookupNav.hidden = !urls;
+    if (lookupContextLabel) {
+      if (!urls) {
+        lookupContextLabel.textContent = '';
+      } else if (selectedAnswerWord || term !== (selected?.text ?? '')) {
+        lookupContextLabel.textContent = `Tra từ điển cho “${term}” (khác nối/nuốt âm trong phim — bấm Nghe lời nhân vật để đối chiếu):`;
+      } else if (active?.revealed) {
+        lookupContextLabel.textContent = 'Bấm một từ trong đáp án để tra phát âm từ điển, hoặc nghe lại lời nhân vật:';
+      } else {
+        lookupContextLabel.textContent = 'Tra từ điển / nghe mẫu ngoài, hoặc nghe lại lời nhân vật:';
+      }
+    }
+    if (lookupReplayButton) {
+      lookupReplayButton.disabled = !player.ready || player.isAd === true || !selected;
+    }
     for (const [key, link] of Object.entries(lookupLinks)) {
       if (urls) link.href = urls[key];
       else link.removeAttribute('href');
     }
   }

+  function renderAnswerWords(revealed) {
+    answer.hidden = !revealed;
+    if (!revealed || !selected) {
+      selectedAnswerWord = '';
+      answer.replaceChildren();
+      return;
+    }
+    const parts = selected.text.split(/(\s+)/);
+    const nodes = [];
+    for (const part of parts) {
+      if (!part) continue;
+      if (/^\s+$/.test(part)) {
+        nodes.push(document.createTextNode(part));
+        continue;
+      }
+      const cleanWord = part.replace(/^[^\p{L}\p{N}'’]+|[^\p{L}\p{N}'’]+$/gu, '');
+      if (!cleanWord) {
+        nodes.push(document.createTextNode(part));
+        continue;
+      }
+      const btn = document.createElement('button');
+      btn.type = 'button';
+      btn.className = 'answer-word-btn';
+      btn.dataset.word = cleanWord;
+      btn.setAttribute('aria-pressed', String(selectedAnswerWord === cleanWord));
+      btn.title = `Chọn “${cleanWord}” để tra Oxford, Cambridge hoặc YouGlish`;
+      btn.textContent = part;
+      btn.addEventListener('click', () => {
+        selectedAnswerWord = selectedAnswerWord === cleanWord ? '' : cleanWord;
+        for (const el of answer.querySelectorAll('.answer-word-btn')) {
+          el.setAttribute('aria-pressed', String(el.dataset.word === selectedAnswerWord));
+        }
+        renderLookupLinks();
+      });
+      nodes.push(btn);
+    }
+    answer.replaceChildren(...nodes);
+  }
+
   function renderDictationControls() {
     const dictating = mode === 'dictation';
     const reviewing = mode === 'review';
@@ -2509,8 +2575,7 @@ export function createLearningView({
     const revealed = !showAnswer.hidden && active?.revealed;
     showAnswer.setAttribute('aria-expanded', String(Boolean(revealed)));
     showAnswer.textContent = revealed ? 'Ẩn đáp án' : 'Xem đáp án';
-    answer.hidden = !revealed;
-    answer.textContent = revealed && selected ? selected.text : '';
+    renderAnswerWords(Boolean(revealed));
     renderDictationControls();
   }

@@ -3376,6 +3441,12 @@ export function createLearningView({
       closeConfirm(true);
     }
   });
+  lookupReplayButton?.addEventListener('click', () => {
+    closeConfirm();
+    closeResetConfirm();
+    replay();
+    if (!dictationInputWrap?.hidden && !input.disabled) input.focus({ preventScroll: true });
+  });
   showAnswer.addEventListener('click', () => {
     if (mode === 'review') {
       if (!reviewTurn) return;
```

## 5. Diff thực tế (kiểm thử so với `de8dc39`)

```diff
diff --git a/tests/m2a_cases.js b/tests/m2a_cases.js
index 61f694b..b7b2781 100644
--- a/tests/m2a_cases.js
+++ b/tests/m2a_cases.js
@@ -2073,6 +2073,7 @@ test('Vá 9.83: elementFromPoint mọi lệnh trong menu bảng luyện ở 360
     }, { width: 1366, height: 768 });

     // Case 2: Every item in #sidebar-more-menu is clickable via elementFromPoint at 360x768 after scrolling inside menu.
+    await library.saveStudyProgress(VIDEO_A, { mode: 'understand' });
     await open(async (page) => {
       const { document: doc } = page;
       const byId = id => doc.getElementById(id);
@@ -2096,3 +2097,174 @@ test('Vá 9.83: elementFromPoint mọi lệnh trong menu bảng luyện ở 360
       }
     }, { width: 360, height: 768 });
   }));
+
+test('Mục 9.85 phần 1: toàn màn hình Xem hiểu thu thanh lệnh trả chiều cao video, gọi bằng rê chuột/chạm/Tab, ghim khi chọn và Esc đúng lớp', async () => {
+  const frame = document.createElement('iframe');
+  document.body.append(frame);
+  try {
+    const win = frame.contentWindow;
+    const doc = win.document;
+    doc.body.append(doc.importNode(document.getElementById('study-workspace'), true));
+    const byId = id => doc.getElementById(id);
+    const dock = byId('learning-frame-dock');
+    const handle = byId('frame-actions-handle');
+    const panel = byId('learning-frame-actions');
+    const videoControls = byId('video-controls');
+    const watchBar = byId('watch-bar');
+    const watchMoreMenu = byId('watch-more-menu');
+    watchBar.hidden = false;
+
+    let inFs = true;
+    const fc = createFrameControls({
+      document: doc,
+      dock,
+      handle,
+      panel,
+      videoControls,
+      watchBar,
+      isFullscreen: () => inFs,
+      hideDelayMs: 40,
+      leaveDelayMs: 25,
+    });
+    fc.setAvailable(true, { actions: true });
+
+    // Quiet fullscreen: watchBar collapsed and inert.
+    equal([dock.dataset.open, watchBar.dataset.fsOpen, watchBar.inert], ['false', 'false', true]);
+
+    // Hover dock -> reveals watchBar; moving pointer onto watchBar pins it past hideDelayMs.
+    dock.dispatchEvent(new win.PointerEvent('pointerenter', { pointerType: 'mouse', bubbles: true }));
+    equal([dock.dataset.open, watchBar.dataset.fsOpen, watchBar.inert], ['true', 'true', false]);
+    watchBar.dispatchEvent(new win.PointerEvent('pointerenter', { pointerType: 'mouse', bubbles: true }));
+    await new Promise(r => setTimeout(r, 70));
+    equal([dock.dataset.open, watchBar.dataset.fsOpen], ['true', 'true']);
+
+    // Open submenu inside watchBar -> leaving pointer keeps bar pinned while submenu is open.
+    watchMoreMenu.hidden = false;
+    watchBar.dispatchEvent(new win.PointerEvent('pointerleave', { pointerType: 'mouse', bubbles: true }));
+    dock.dispatchEvent(new win.PointerEvent('pointerleave', { pointerType: 'mouse', bubbles: true }));
+    await new Promise(r => setTimeout(r, 60));
+    equal([dock.dataset.open, watchBar.dataset.fsOpen], ['true', 'true']);
+
+    // Close submenu -> leaving collapses watchBar after leaveDelayMs.
+    watchMoreMenu.hidden = true;
+    watchBar.dispatchEvent(new win.PointerEvent('pointerleave', { pointerType: 'mouse', bubbles: true }));
+    await new Promise(r => setTimeout(r, 60));
+    equal([dock.dataset.open, watchBar.dataset.fsOpen, watchBar.inert], ['false', 'false', true]);
+
+    // Touch tap on handle opens watchBar; Escape inside watchBar closes watchBar & returns focus to handle.
+    handle.click();
+    equal([watchBar.dataset.fsOpen, watchBar.inert], ['true', false]);
+    byId('watch-more-toggle').focus();
+    const esc = new win.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
+    byId('watch-more-toggle').dispatchEvent(esc);
+    equal([esc.defaultPrevented, watchBar.dataset.fsOpen, watchBar.inert, doc.activeElement === handle], [true, 'false', true, true]);
+
+    // Exit fullscreen -> watchBar is never inert in normal window.
+    inFs = false;
+    fc.setAvailable(true, { actions: false });
+    equal(watchBar.inert, false);
+    fc.destroy();
+  } finally {
+    frame.remove();
+  }
+});
+
+test('Mục 9.85 phần 2: đầu trang Thư viện / Tiến độ / Cài đặt (kèm BBC IPA), mở Phụ đề Elis nổi giữ kích thước hàng nút & video', () =>
+  withStudy(async ({ library, open, emitPlayer }) => {
+    await library.upsertVideo(VIDEO_A, { title: 'Video 985-2' });
+    await library.saveVideoSrt(VIDEO_A, parseSrt(makeSrt(['First sentence.', 'Second sentence.'])));
+    await library.saveEpisode(VIDEO_A, { title: 'Tập 1', startCueId: 'cue-1', endCueId: 'cue-2' });
+    await library.saveStudyProgress(VIDEO_A, { mode: 'understand' });
+
+    await open(async (page) => {
+      const { document: doc } = page;
+      const byId = id => doc.getElementById(id);
+      await waitFor(doc, () => !byId('watch-bar').hidden && byId('player-embed').firstElementChild);
+
+      // Header structure: Thư viện, Tiến độ, Cài đặt.
+      expect(byId('library-toggle').textContent.trim().startsWith('Thư viện'), byId('library-toggle').textContent);
+      equal(byId('viewlog-toggle').textContent.trim(), 'Tiến độ');
+      equal(byId('ai-settings-toggle').textContent.trim(), 'Cài đặt');
+
+      // BBC IPA lives inside Cài đặt -> Tài liệu tham khảo, NOT in #video-controls.
+      expect(byId('ai-settings-panel').contains(byId('link-bbc-ipa')), 'BBC IPA must be inside ai-settings-panel');
+      equal(byId('video-controls').contains(byId('link-bbc-ipa')), false);
+      equal(byId('log-details').open, false);
+
+      // Open Tiến độ & Cài đặt via buttons, Escape closes and returns focus.
+      byId('viewlog-toggle').click();
+      equal(byId('viewlog-panel').hidden, false);
+      byId('viewlog-panel').dispatchEvent(new page.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
+      equal([byId('viewlog-panel').hidden, doc.activeElement === byId('viewlog-toggle')], [true, true]);
+
+      byId('ai-settings-toggle').click();
+      equal(byId('ai-settings-panel').hidden, false);
+      byId('ai-settings-panel').dispatchEvent(new page.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
+      equal([byId('ai-settings-panel').hidden, doc.activeElement === byId('ai-settings-toggle')], [true, true]);
+
+      // Opening #caption-settings popover does NOT change #player height or #mode-prepare height!
+      const playerH0 = byId('player').getBoundingClientRect().height;
+      const prepH0 = byId('mode-prepare').getBoundingClientRect().height;
+      const capDetails = byId('caption-settings');
+      capDetails.open = true;
+      equal(Math.round(byId('player').getBoundingClientRect().height), Math.round(playerH0));
+      equal(Math.round(byId('mode-prepare').getBoundingClientRect().height), Math.round(prepH0));
+
+      // Escape inside #caption-settings closes it and returns focus to summary.
+      byId('caption-size').focus();
+      byId('caption-size').dispatchEvent(new page.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
+      equal([capDetails.open, doc.activeElement === capDetails.querySelector('summary')], [false, true]);
+    }, { width: 1366, height: 768 });
+  }));
+
+test('Mục 9.85 phần 3: bấm từ trong đáp án để tra Oxford/Cambridge/YouGlish, nghe lại lời nhân vật không mất nháp và che trước khi nộp', () =>
+  withStudy(async ({ library, open, emitPlayer, commands }) => {
+    await library.upsertVideo(VIDEO_A, { title: 'Video 985-3' });
+    await library.saveVideoSrt(VIDEO_A, parseSrt(makeSrt(["Today I'm very happy.", 'See you soon.'])));
+    await library.saveEpisode(VIDEO_A, { title: 'Tập 1', startCueId: 'cue-1', endCueId: 'cue-2' });
+    await library.saveStudyProgress(VIDEO_A, { mode: 'dictation' });
+
+    await open(async (page) => {
+      const { document: doc } = page;
+      const byId = id => doc.getElementById(id);
+      await waitFor(doc, () => !byId('learning-modes').hidden && byId('player-embed').firstElementChild);
+      emitPlayer(page, { event: 'onReady' });
+      emitPlayer(page, { event: 'infoDelivery', info: { currentTime: 2.0, duration: 12, playerState: 2, videoData: { video_id: VIDEO_A } } });
+      if (byId('learning-sidebar').hidden) byId('learning-drawer-toggle').click();
+
+      // Anti-spoiler before Enter: answer & lookup stay hidden.
+      equal([byId('dictation-answer').hidden, byId('learning-lookup').hidden], [true, true]);
+
+      // Submit incomplete draft -> reveal answer -> click "happy." word chip.
+      const input = byId('learning-draft');
+      input.value = "Today I'm very";
+      input.dispatchEvent(new page.Event('input', { bubbles: true }));
+      input.dispatchEvent(new page.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
+      equal([byId('dictation-answer').hidden, byId('learning-lookup').hidden], [true, false]);
+
+      byId('dictation-show-answer').click();
+      equal(byId('dictation-answer').hidden, false);
+      equal(byId('dictation-answer').textContent, "Today I'm very happy.");
+      const wordBtns = [...byId('dictation-answer').querySelectorAll('.answer-word-btn')];
+      const happyBtn = wordBtns.find(b => b.dataset.word === 'happy');
+      expect(Boolean(happyBtn), 'Expected clickable word button for happy');
+
+      happyBtn.click();
+      equal(happyBtn.getAttribute('aria-pressed'), 'true');
+      expect(byId('lookup-oxford').href.includes('q=happy'), byId('lookup-oxford').href);
+      expect(byId('lookup-cambridge').href.includes('q=happy'), byId('lookup-cambridge').href);
+      expect(byId('lookup-youglish').href.includes('/happy/'), byId('lookup-youglish').href);
+      expect(byId('lookup-context-label').textContent.includes('happy'), byId('lookup-context-label').textContent);
+
+      // Clicking "Nghe lời nhân vật" replays the cue and returns focus to draft without losing typed text!
+      const beforeReplay = commands.length;
+      byId('lookup-replay-cue').click();
+      expect(commands.slice(beforeReplay).some(c => c.func === 'seekTo'), 'Expected seekTo on replay');
+      equal([input.value, doc.activeElement === input], ["Today I'm very", true]);
+
+      // Clicking the same word again toggles back to whole-sentence lookup.
+      happyBtn.click();
+      equal(happyBtn.getAttribute('aria-pressed'), 'false');
+      expect(byId('lookup-oxford').href.includes('q=Today%20I%27m%20very%20happy.'), byId('lookup-oxford').href);
+    }, { width: 1366, height: 768 });
+  }));
```
