# Review Claude · Fix 03 sau phản hồi

Đang chờ review. Nền e4f035e, mã tính năng gốc de1d67c. Đối chiếu mục 9.71 trong docs/superpowers/plans/2026-12-06-de-xuat-luong-hoc-gon.md.

- Cụm nút phải hiện khi chuột đứng trên các nút, tự thu gọn khi rời vùng sau khi đóng Tùy chọn học mở bằng chuột. Bấm dấu bằng chuột giữ cụm mở. Thao tác Tab, Enter và Escape giữ được đường điều hướng. Các nút đã thu gọn nằm ngoài thứ tự Tab.
- Phụ đề căn giữa. Khi bảng luyện Elis mở trong bố cục rộng, phụ đề chừa vùng bên phải cho bảng. Nút Ẩn chữ và Hiện chữ giữ cấu hình phụ đề và có nhãn truy cập khớp chữ hiển thị.
- Vùng chạm cao 24 px. Khoảng cách giữa cụm nút và bảng Tùy chọn học tính theo chiều cao dấu. Giữ dấu nhỏ ở cửa sổ dùng chuột để tránh đè thêm lên video.
- Bản cuối đạt 7/7 ca liên quan, build 48 tệp và hồi quy 261/261 trên từng Chrome, Edge với runner cục bộ có hạn 90 giây. Fixture có chuột, bàn phím qua CDP và Fullscreen API thật đạt ở 1366×768, 360×768 và 844×390 trên hai trình duyệt. Kiểm vùng nhận chuột, đứng yên quá 2,5 giây, bấm tùy chọn rồi Esc và rời vùng, Tab và Esc ở cửa sổ thường. SVG ẩn được kiểm bằng computed style.
- Chưa thử lại menu YouTube thật hoặc thiết bị cảm ứng vật lý trên bản vá. Kết quả YouTube thật trước bản vá nằm ở mục 9.69.

## Câu hỏi review

1. Có đường nào đóng Tùy chọn học làm mất đường Tab trở lại cụm nút, hoặc giữ cụm mở sau khi rời chuột?
2. Vòng đời pointerenter, pointerleave và việc đặt inert có đường nào làm mất lượt bấm giữa lúc con trỏ đứng trên nút?
3. Có bố cục nào bảng Tùy chọn học che lại cụm nút hoặc phụ đề không còn cuộn được? Với mỗi lỗi, nêu thao tác tái hiện, file và tác động.

## Diff mã và test so với e4f035e

```diff
diff --git a/public/study.css b/public/study.css
index 92d5091..df10fec 100644
--- a/public/study.css
+++ b/public/study.css
@@ -162,8 +162,8 @@ summary:focus-visible { outline: 3px solid var(--focus); outline-offset: 2px; }
   .frame-actions-handle {
     width: 68px;
     min-width: 68px;
-    height: 22px;
-    min-height: 22px;
+    height: 24px;
+    min-height: 24px;
   }
 }
 .learning-frame-actions {
@@ -263,12 +263,12 @@ summary:focus-visible { outline: 3px solid var(--focus); outline-offset: 2px; }
 #player #learning-caption[data-placement="high"] { inset: 4% 12px auto 12px; }
 @media (min-width: 720px) {
   #player #learning-caption {
-    inset: auto min(290px, 32%) max(56px, 10%) 20px;
-    max-width: calc(100% - min(290px, 32%) - 20px);
+    inset: auto 20px max(56px, 10%) 20px;
+    max-width: calc(100% - 40px);
     max-height: min(68%, calc(100% - 76px));
   }
   #player #learning-caption[data-placement="high"] {
-    inset: max(20px, 4%) min(290px, 32%) auto 20px;
+    inset: max(20px, 4%) 20px auto 20px;
   }
 }
 #player .caption-line { display: block; }
@@ -707,6 +707,8 @@ summary:focus-visible { outline: 3px solid var(--focus); outline-offset: 2px; }
 #study-workspace:fullscreen > :not(.video-card),
 #study-workspace:fullscreen :is(#player-status, #mode-prepare) { display: none; }
 #study-workspace:fullscreen .video-card {
+  --frame-handle-height: 14px;
+  --study-options-top: calc(var(--frame-handle-height) + 54px);
   position: relative;
   display: grid;
   grid-template-columns: minmax(0, 1fr);
@@ -761,19 +763,22 @@ summary:focus-visible { outline: 3px solid var(--focus); outline-offset: 2px; }
   box-shadow: 0 8px 24px #0008;
 }
 #study-workspace:fullscreen .frame-actions-handle {
-  height: 14px;
-  min-height: 14px;
+  height: var(--frame-handle-height);
+  min-height: var(--frame-handle-height);
   background: rgb(15 23 42 / 52%);
 }
+@media (pointer: coarse) {
+  #study-workspace:fullscreen .video-card { --frame-handle-height: 24px; }
+}
 #study-workspace:fullscreen #learning-caption[data-placement="high"] { inset-block-start: max(62px, 4%); }
 #study-workspace:fullscreen #learning-drawer { inset-block-start: max(54px, 6%); }
 #study-workspace:fullscreen #video-controls {
   position: absolute;
   z-index: 5;
-  inset: 62px auto auto 50%;
+  inset: var(--study-options-top) auto auto 50%;
   transform: translateX(-50%);
   width: min(480px, calc(100% - 24px));
-  max-height: calc(100% - 76px);
+  max-height: calc(100% - var(--study-options-top) - 12px);
   margin: 0;
   overflow: auto;
   padding: 12px;
@@ -794,8 +799,8 @@ summary:focus-visible { outline: 3px solid var(--focus); outline-offset: 2px; }
 }
 @media (min-width: 760px) {
   #study-workspace:fullscreen #player:has(#learning-drawer-toggle[aria-expanded="true"]) #learning-caption {
-    inset-inline-end: max(min(290px, 32%), calc(var(--drawer-width, 320px) + 48px));
-    max-width: calc(100% - max(min(290px, 32%), calc(var(--drawer-width, 320px) + 48px)) - 20px);
+    inset-inline-end: calc(var(--drawer-width, 320px) + 48px);
+    max-width: calc(100% - var(--drawer-width, 320px) - 68px);
   }
 }
 .telemetry { display: flex; flex-wrap: wrap; gap: 6px 16px; color: var(--text-secondary); font-size: .92rem; }
diff --git a/public/study.html b/public/study.html
index da3beb1..c638790 100644
--- a/public/study.html
+++ b/public/study.html
@@ -135,10 +135,10 @@
     <div id="study-workspace" class="workspace">
       <section class="card video-card" aria-label="Video YouTube">
         <div id="learning-frame-dock" class="learning-frame-dock" data-available="false" data-open="false">
-          <button id="frame-actions-handle" class="frame-actions-handle" type="button" disabled aria-label="Hiện điều khiển khung video" aria-expanded="false" aria-controls="learning-frame-actions" title="Điều khiển khung video">
+          <button id="frame-actions-handle" class="frame-actions-handle" type="button" disabled aria-label="Điều khiển khung video" aria-expanded="false" aria-controls="learning-frame-actions" title="Điều khiển khung video">
             <span class="frame-actions-pill" aria-hidden="true"></span>
           </button>
-          <div id="learning-frame-actions" class="learning-frame-actions">
+          <div id="learning-frame-actions" class="learning-frame-actions" inert>
             <button id="fullscreen-controls-toggle" type="button" aria-expanded="false" aria-controls="video-controls" hidden>Tùy chọn học</button>
             <button id="learning-fullscreen" class="frame-icon-button" type="button" disabled aria-label="Toàn màn hình học" title="Toàn màn hình học" data-fullscreen-state="off">
               <svg class="ui-icon icon-fullscreen-enter" viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
@@ -320,7 +320,7 @@
               </svg>
               <span>Song ngữ</span>
             </button>
-            <button id="toggle-caption-visibility" class="watch-button watch-icon-button" type="button" aria-pressed="false" aria-label="Tạm ẩn phụ đề Elis" title="Tạm ẩn phụ đề Elis (giữ nguyên cài đặt đã lưu)">
+            <button id="toggle-caption-visibility" class="watch-button watch-icon-button" type="button" aria-label="Ẩn chữ phụ đề Elis" title="Tạm ẩn phụ đề Elis (giữ nguyên cài đặt đã lưu)">
               <svg class="ui-icon icon-caption-visible" viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                 <path d="M2 10s3.2-5 8-5 8 5 8 5-3.2 5-8 5-8-5-8-5Z"/>
                 <circle cx="10" cy="10" r="2.2"/>
diff --git a/src/study.js b/src/study.js
index 92d10ff..846b435 100644
--- a/src/study.js
+++ b/src/study.js
@@ -70,8 +70,6 @@ const frameControls = createFrameControls({
   panel: element('learning-frame-actions'),
   videoControls,
   isFullscreen: () => document.fullscreenElement === studyWorkspace,
-  ...(typeof studyWindow.__elisFrameHideDelayMs === 'number' ? { hideDelayMs: studyWindow.__elisFrameHideDelayMs } : {}),
-  ...(typeof studyWindow.__elisFrameLeaveDelayMs === 'number' ? { leaveDelayMs: studyWindow.__elisFrameLeaveDelayMs } : {}),
 });
 const logOutput = /** @type {HTMLTextAreaElement} */ (element('log-output'));
 const playerStatus = element('player-status');
diff --git a/src/study/frame-controls.js b/src/study/frame-controls.js
index 8d192cc..14219da 100644
--- a/src/study/frame-controls.js
+++ b/src/study/frame-controls.js
@@ -44,6 +44,7 @@ export function createFrameControls({
   let open = false;
   let pinned = false;
   let pointerInside = false;
+  let hoveringActions = false;
   let keyboardActive = false;
   let recentPointerInput = false;
   /** @type {number | null} */
@@ -68,17 +69,17 @@ export function createFrameControls({
     dock.dataset.available = String(available);
     dock.dataset.open = String(effectiveOpen);
     handle.disabled = !available;
+    panel.inert = !effectiveOpen;
     handle.setAttribute('aria-expanded', String(effectiveOpen));
-    handle.setAttribute('aria-label', effectiveOpen ? 'Ẩn điều khiển khung video' : 'Hiện điều khiển khung video');
   }

   function scheduleHide(delay) {
     clearTimer();
-    if (destroyed || !available || !open || pinned || keyboardActive) return;
+    if (destroyed || !available || !open || pinned || keyboardActive || hoveringActions) return;
     if (!win) return;
     hideTimer = win.setTimeout(() => {
       hideTimer = null;
-      if (destroyed || pinned || keyboardActive) return;
+      if (destroyed || pinned || keyboardActive || hoveringActions) return;
       open = false;
       pointerInside = false;
       render();
@@ -102,6 +103,7 @@ export function createFrameControls({
     }
     open = false;
     pointerInside = false;
+    hoveringActions = false;
     render();
   }

@@ -112,6 +114,7 @@ export function createFrameControls({
       open = false;
       pinned = false;
       pointerInside = false;
+      hoveringActions = false;
       keyboardActive = false;
     }
     render();
@@ -125,7 +128,7 @@ export function createFrameControls({
       render();
       return;
     }
-    keyboardActive = hasActiveFocus() && isKeyboardFocus(document.activeElement);
+    keyboardActive = keyboardActive && hasActiveFocus();
     render();
     if (!pinned && open && !keyboardActive) {
       scheduleHide(pointerInside ? safeHideDelay : safeLeaveDelay);
@@ -135,8 +138,9 @@ export function createFrameControls({
   function reset() {
     clearTimer();
     pointerInside = false;
+    hoveringActions = false;
     if (!pinned) {
-      keyboardActive = hasActiveFocus() && isKeyboardFocus(document.activeElement);
+      keyboardActive = keyboardActive && hasActiveFocus();
       if (!keyboardActive) open = false;
     }
     render();
@@ -144,14 +148,14 @@ export function createFrameControls({

   /** @param {PointerEvent} event */
   function onDockPointerEnter(event) {
-    if (!available || event.pointerType === 'touch') return;
+    if (!available || event.pointerType !== 'mouse') return;
     pointerInside = true;
     show({ autoHide: true });
   }

   /** @param {PointerEvent} event */
   function onDockPointerMove(event) {
-    if (!available || event.pointerType === 'touch') return;
+    if (!available || event.pointerType !== 'mouse') return;
     pointerInside = true;
     if (!open) show({ autoHide: true });
     else if (!pinned && !keyboardActive) scheduleHide(safeHideDelay);
@@ -159,11 +163,26 @@ export function createFrameControls({

   /** @param {PointerEvent} event */
   function onDockPointerLeave(event) {
-    if (event.pointerType === 'touch') return;
+    if (event.pointerType !== 'mouse') return;
     pointerInside = false;
+    hoveringActions = false;
     if (open && !pinned && !keyboardActive) scheduleHide(safeLeaveDelay);
   }

+  /** @param {PointerEvent} event */
+  function onActionsPointerEnter(event) {
+    if (!available || !open || event.pointerType !== 'mouse') return;
+    hoveringActions = true;
+    clearTimer();
+  }
+
+  /** @param {PointerEvent} event */
+  function onActionsPointerLeave(event) {
+    if (event.pointerType !== 'mouse') return;
+    hoveringActions = false;
+    scheduleHide(pointerInside ? safeHideDelay : safeLeaveDelay);
+  }
+
   /** @param {MouseEvent} event */
   function onHandleMouseDown(event) {
     if (document.activeElement instanceof HtmlElementCtor && document.activeElement.id === 'learning-draft') {
@@ -175,7 +194,8 @@ export function createFrameControls({
   function onHandleClick(event) {
     if (!available) return;
     const keyboardClick = event.detail === 0;
-    if (open && !pinned) {
+    const mouseClick = 'pointerType' in event && event.pointerType === 'mouse';
+    if (open && !pinned && !mouseClick) {
       keyboardActive = false;
       hide({ force: true });
       return;
@@ -184,24 +204,11 @@ export function createFrameControls({
     show({ autoHide: !keyboardClick });
   }

-  function isKeyboardFocus(active) {
-    if (!recentPointerInput) return true;
-    try {
-      return active instanceof HtmlElementCtor && active.matches(':focus-visible');
-    } catch {
-      return false;
-    }
-  }
-
   function onFocusIn() {
     if (!available) return;
     if (!hasActiveFocus()) return;
-    const active = document.activeElement;
-    if (!isKeyboardFocus(active)) return;
-    keyboardActive = true;
-    clearTimer();
-    open = true;
-    render();
+    keyboardActive = !recentPointerInput;
+    if (keyboardActive) show({ autoHide: false });
   }

   /** @param {FocusEvent} event */
@@ -234,8 +241,11 @@ export function createFrameControls({
     hide({ force: true });
   }

-  function onDocumentKeyDown() {
-    recentPointerInput = false;
+  /** @param {KeyboardEvent} event */
+  function onDocumentKeyDown(event) {
+    // Tab can move focus into the dock. Escape may only restore the focus
+    // that opened Study Options, so keep its original input modality.
+    if (event.key === 'Tab') recentPointerInput = false;
   }

   /** @param {KeyboardEvent} event */
@@ -244,16 +254,16 @@ export function createFrameControls({
     if (pinned || isFullscreen()) return;
     if (!open) return;
     event.preventDefault();
+    handle.focus({ preventScroll: true });
     keyboardActive = false;
     hide({ force: true });
-    if (document.activeElement instanceof HtmlElementCtor && dock.contains(document.activeElement)) {
-      document.activeElement.blur();
-    }
   }

   dock.addEventListener('pointerenter', onDockPointerEnter);
   dock.addEventListener('pointermove', onDockPointerMove);
   dock.addEventListener('pointerleave', onDockPointerLeave);
+  panel.addEventListener('pointerenter', onActionsPointerEnter);
+  panel.addEventListener('pointerleave', onActionsPointerLeave);
   dock.addEventListener('focusin', onFocusIn);
   dock.addEventListener('focusout', onFocusOut);
   dock.addEventListener('keydown', onDockKeyDown);
@@ -269,16 +279,15 @@ export function createFrameControls({
   return {
     setAvailable,
     setPinned,
-    show,
-    hide,
     reset,
-    isOpen: () => available && (open || pinned || keyboardActive),
     destroy() {
       destroyed = true;
       clearTimer();
       dock.removeEventListener('pointerenter', onDockPointerEnter);
       dock.removeEventListener('pointermove', onDockPointerMove);
       dock.removeEventListener('pointerleave', onDockPointerLeave);
+      panel.removeEventListener('pointerenter', onActionsPointerEnter);
+      panel.removeEventListener('pointerleave', onActionsPointerLeave);
       dock.removeEventListener('focusin', onFocusIn);
       dock.removeEventListener('focusout', onFocusOut);
       dock.removeEventListener('keydown', onDockKeyDown);
diff --git a/src/study/learning.js b/src/study/learning.js
index c2b91a1..80e6ffa 100644
--- a/src/study/learning.js
+++ b/src/study/learning.js
@@ -363,8 +363,8 @@ export function createLearningView({
   function renderCaptionVisibilityButton() {
     if (!captionVisibilityButton) return;
     const hidden = captionTemporarilyHidden;
-    captionVisibilityButton.setAttribute('aria-pressed', String(hidden));
-    captionVisibilityButton.setAttribute('aria-label', hidden ? 'Hiện lại phụ đề Elis' : 'Tạm ẩn phụ đề Elis');
+    const action = hidden ? 'Hiện chữ' : 'Ẩn chữ';
+    captionVisibilityButton.setAttribute('aria-label', `${action} phụ đề Elis`);
     captionVisibilityButton.title = hidden
       ? 'Hiện lại phụ đề Elis theo cài đặt đã lưu'
       : 'Tạm ẩn phụ đề Elis (giữ nguyên cài đặt đã lưu)';
@@ -372,7 +372,7 @@ export function createLearningView({
     const hiddenIcon = captionVisibilityButton.querySelector('.icon-caption-hidden');
     if (visibleIcon instanceof SVGElement) visibleIcon.toggleAttribute('hidden', hidden);
     if (hiddenIcon instanceof SVGElement) hiddenIcon.toggleAttribute('hidden', !hidden);
-    if (captionVisibilityLabel) captionVisibilityLabel.textContent = hidden ? 'Hiện chữ' : 'Ẩn chữ';
+    if (captionVisibilityLabel) captionVisibilityLabel.textContent = action;
   }
   captionVisibilityButton?.addEventListener('click', () => {
     captionTemporarilyHidden = !captionTemporarilyHidden;
diff --git a/tests/m2a_cases.js b/tests/m2a_cases.js
index c50c55c..3bb8bd6 100644
--- a/tests/m2a_cases.js
+++ b/tests/m2a_cases.js
@@ -1181,12 +1181,18 @@ test('Fix 03 logic: điều khiển tự ẩn, ghim Tùy chọn học, chạm, b
     await new Promise(resolve => realSetTimeout(resolve, 65));
     equal([dock.dataset.open, activeTimers.size], ['false', 0]);

-    // Hover then leave auto-hides quickly.
+    // A mouse click on the handle keeps the hover-open dock open.
     dock.dispatchEvent(new win.PointerEvent('pointerenter', { pointerType: 'mouse', bubbles: false }));
+    handle.dispatchEvent(new win.PointerEvent('click', { pointerType: 'mouse', detail: 1, bubbles: true }));
     equal(dock.dataset.open, 'true');
+    panel.dispatchEvent(new win.PointerEvent('pointerenter', { pointerType: 'mouse' }));
+    fsBtn.dispatchEvent(new win.PointerEvent('pointermove', { pointerType: 'mouse', bubbles: true }));
+    await new Promise(resolve => realSetTimeout(resolve, 65));
+    equal([dock.dataset.open, panel.inert, activeTimers.size], ['true', false, 0]);
+    panel.dispatchEvent(new win.PointerEvent('pointerleave', { pointerType: 'mouse' }));
     dock.dispatchEvent(new win.PointerEvent('pointerleave', { pointerType: 'mouse', bubbles: false }));
     await new Promise(resolve => realSetTimeout(resolve, 35));
-    equal(dock.dataset.open, 'false');
+    equal([dock.dataset.open, panel.inert], ['false', true]);

     // Pinned Study Options prevents auto-hide even after pointerleave and outside pointerdown.
     inFullscreen = true;
@@ -1204,6 +1210,7 @@ test('Fix 03 logic: điều khiển tự ẩn, ghim Tùy chọn học, chạm, b
     // Keyboard focus (Tab) keeps dock open indefinitely; Enter toggles; Escape collapses when not fullscreen.
     inFullscreen = false;
     win.focus();
+    doc.body.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Tab', bubbles: true }));
     handle.focus();
     if (doc.activeElement !== handle) {
       dock.dispatchEvent(new win.FocusEvent('focusin', { bubbles: true }));
@@ -1215,8 +1222,28 @@ test('Fix 03 logic: điều khiển tự ẩn, ghim Tùy chọn học, chạm, b
     equal(dock.dataset.open, 'false');
     handle.dispatchEvent(new win.MouseEvent('click', { bubbles: true, detail: 0 }));
     equal(dock.dataset.open, 'true');
-    handle.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
-    equal(dock.dataset.open, 'false');
+    fsBtn.focus();
+    fsBtn.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
+    equal([dock.dataset.open, doc.activeElement === handle], ['false', true]);
+
+    // Escape restores a mouse-opened Options button without pinning the dock.
+    inFullscreen = true;
+    dock.dispatchEvent(new win.PointerEvent('pointerenter', { pointerType: 'mouse' }));
+    controlsToggle.dispatchEvent(new win.PointerEvent('pointerdown', { pointerType: 'mouse', bubbles: true }));
+    controlsToggle.focus();
+    controller.setPinned(true);
+    videoControls.hidden = false;
+    const optionsButton = byId('mode-understand');
+    byId('learning-modes').hidden = false;
+    optionsButton.focus();
+    optionsButton.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
+    videoControls.hidden = true;
+    controller.setPinned(false);
+    controlsToggle.focus();
+    dock.dispatchEvent(new win.PointerEvent('pointerleave', { pointerType: 'mouse' }));
+    await new Promise(resolve => realSetTimeout(resolve, 35));
+    equal([dock.dataset.open, panel.inert, activeTimers.size], ['false', true, 0]);
+    inFullscreen = false;

     // Touch tap opens and auto-hides; outside tap collapses immediately.
     handle.dispatchEvent(new win.PointerEvent('pointerenter', { pointerType: 'touch', bubbles: false }));
@@ -1226,6 +1253,18 @@ test('Fix 03 logic: điều khiển tự ẩn, ghim Tùy chọn học, chạm, b
     doc.body.dispatchEvent(new win.PointerEvent('pointerdown', { pointerType: 'touch', bubbles: true }));
     equal(dock.dataset.open, 'false');

+    controller.setPinned(true);
+    controller.setAvailable(false);
+    equal([dock.dataset.open, handle.disabled, activeTimers.size], ['false', true, 0]);
+    controller.setAvailable(true);
+    equal([dock.dataset.open, panel.inert], ['false', true]);
+
+    doc.body.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Tab', bubbles: true }));
+    handle.focus();
+    equal(dock.dataset.open, 'true');
+    handle.dispatchEvent(new win.FocusEvent('focusout', { bubbles: true, relatedTarget: null }));
+    equal([dock.dataset.open, activeTimers.size], ['false', 0]);
+
     // Repeated video-switch resets do not accumulate timers.
     for (let i = 0; i < 5; i++) {
       dock.dispatchEvent(new win.PointerEvent('pointerenter', { pointerType: 'mouse', bubbles: false }));
@@ -1345,12 +1384,12 @@ test('Fix 03 DOM & phụ đề: không che bánh răng YouTube, ẩn không ch
       const shortCapRect = caption.getBoundingClientRect();
       expect(shortCapRect.width < playerRect.width * 0.45,
         `Short caption should shrink to content: width=${shortCapRect.width}, player=${playerRect.width}`);
-      expect(shortCapRect.right <= playerRect.right - 250,
-        `Short caption must clear right YouTube menu zone: caption.right=${shortCapRect.right}, player.right=${playerRect.right}`);
+      const center = rect => rect.left + rect.width / 2;
+      expect(Math.abs(center(shortCapRect) - center(playerRect)) <= 1, 'Short caption must be centered');
       const hitMenuShort = doc.elementFromPoint(playerRect.right - 80, playerRect.bottom - 90);
       expect(!caption.contains(hitMenuShort), `Short caption must not block YouTube menu zone: got #${hitMenuShort?.id}`);

-      // Long Bilingual caption at 1366x768 reserves right-side YouTube menu corridor AND keeps saved settings across temp hide/show.
+      // The bilingual caption is centered and keeps its settings across temporary hide/show.
       const savedSize = byId('caption-size').value;
       const savedOpacity = byId('caption-opacity').value;
       const savedPlacement = byId('caption-placement').value;
@@ -1366,33 +1405,34 @@ test('Fix 03 DOM & phụ đề: không che bánh răng YouTube, ẩn không ch

         const storedBeforeHide = page.localStorage.getItem('elis:caption-settings:1');
         const longCapRect = caption.getBoundingClientRect();
-        expect(longCapRect.right <= playerRect.right - Math.min(290, playerRect.width * 0.32) + 2,
-          `Long caption at 1366px must reserve YouTube right menu zone: caption.right=${longCapRect.right}, player.right=${playerRect.right}`);
-        const hitMenuLong = doc.elementFromPoint(playerRect.right - 80, longCapRect.top + Math.min(40, longCapRect.height / 2));
-        expect(!caption.contains(hitMenuLong), `Long caption must not cover or block YouTube right zone: got #${hitMenuLong?.id}`);
+        expect(Math.abs(center(longCapRect) - center(playerRect)) <= 1, 'Long caption must be centered');

         // Temporary hide removes both visual cover and pointer blocking without touching saved settings.
         captionToggle.click();
         equal([
           caption.hidden,
           caption.classList.contains('caption-scrollable'),
-          captionToggle.getAttribute('aria-pressed'),
+          captionToggle.getAttribute('aria-label'),
+          page.getComputedStyle(captionToggle.querySelector('.icon-caption-visible')).display,
+          page.getComputedStyle(captionToggle.querySelector('.icon-caption-hidden')).display === 'none',
           page.localStorage.getItem('elis:caption-settings:1'),
           byId('toggle-bilingual').getAttribute('aria-pressed'),
-        ], [true, false, 'true', storedBeforeHide, 'true']);
+        ], [true, false, 'Hiện chữ phụ đề Elis', 'none', false, storedBeforeHide, 'true']);

         // Show again restores exact language, scale, opacity, placement, and character colors.
         captionToggle.click();
         equal([
           caption.hidden,
-          captionToggle.getAttribute('aria-pressed'),
+          captionToggle.getAttribute('aria-label'),
+          page.getComputedStyle(captionToggle.querySelector('.icon-caption-visible')).display === 'none',
+          page.getComputedStyle(captionToggle.querySelector('.icon-caption-hidden')).display,
           caption.dataset.placement,
           caption.style.getPropertyValue('--caption-scale'),
           caption.style.getPropertyValue('--caption-opacity'),
           Boolean(caption.querySelector('.caption-en') && caption.querySelector('.caption-vi')),
           [...caption.querySelectorAll('.subtitle-speaker')].slice(0, 2).map(s => s.style.color),
           page.localStorage.getItem('elis:caption-settings:1'),
-        ], [false, 'false', 'high', '1.25', '0.55', true, ['rgb(238, 167, 203)', 'rgb(253, 162, 103)'], storedBeforeHide]);
+        ], [false, 'Ẩn chữ phụ đề Elis', false, 'none', 'high', '1.25', '0.55', true, ['rgb(238, 167, 203)', 'rgb(253, 162, 103)'], storedBeforeHide]);

         // Test 360x768 & 844x390 layout: zero horizontal overflow, actions stay clear of right gear, long caption scrolls at 360px.
         for (const [width, height] of [[844, 390], [360, 768]]) {
@@ -1404,11 +1444,8 @@ test('Fix 03 DOM & phụ đề: không che bánh răng YouTube, ẩn không ch
           const aRect = actions.getBoundingClientRect();
           expect(aRect.right < pRect.right - 56,
             `Actions must stay clear of right gear at ${width}x${height}: actions.right=${aRect.right}, player.right=${pRect.right}`);
-          if (width === 844) {
-            const cRect = caption.getBoundingClientRect();
-            expect(cRect.right <= pRect.right - Math.min(290, pRect.width * 0.32) + 2,
-              `Long caption at 844x390 must reserve right menu corridor: caption.right=${cRect.right}, player.right=${pRect.right}`);
-          }
+          expect(Math.abs(center(caption.getBoundingClientRect()) - center(pRect)) <= 1,
+            `Caption must be centered at ${width}x${height}`);
           if (width === 360) {
             byId('caption-size').value = '150';
             byId('caption-size').dispatchEvent(new page.Event('change', { bubbles: true }));
@@ -1465,12 +1502,12 @@ test('Fix 03 DOM & phụ đề: không che bánh răng YouTube, ẩn không ch
       // Switching video resets temporary caption hide state and collapses dock.
       byId('mode-understand').click();
       captionToggle.click();
-      equal(captionToggle.getAttribute('aria-pressed'), 'true');
+      equal(captionToggle.getAttribute('aria-label'), 'Hiện chữ phụ đề Elis');
       byId('library-toggle').click();
       const videoBBtn = [...byId('video-library').querySelectorAll('button')].find(b => b.textContent.includes(VIDEO_B));
       expect(Boolean(videoBBtn), 'Video B library button must exist');
       videoBBtn.click();
       await waitFor(doc, () => byId('video-id').textContent === VIDEO_B && !byId('watch-bar').hidden);
-      equal([captionToggle.getAttribute('aria-pressed'), dock.dataset.open], ['false', 'false']);
+      equal([captionToggle.getAttribute('aria-label'), dock.dataset.open], ['Ẩn chữ phụ đề Elis', 'false']);
     }, { width: 1366, height: 768 });
   }));
```
