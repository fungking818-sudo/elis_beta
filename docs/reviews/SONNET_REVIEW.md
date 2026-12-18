# Elis V2.2 · Gờ toàn màn hình và Song ngữ

**Chờ Claude review** · Nhánh `codex/elis-study-ui-draft` · Nền `0f724f7`.

Rà diff bên dưới, ưu tiên lỗi tái hiện được. Nêu tệp, thao tác, tác động và ca kiểm tra. Tách điều đã chứng minh khỏi giả thuyết. V4 thu gọn ô nhập thuộc lượt sau.

## Tiêu chí nghiệm thu

- Toàn màn hình khi luyện chỉ còn một gờ giữa lúc nghỉ. Rê, chạm hoặc Tab mở Tùy chọn học và Thoát dưới gờ. Không có nút trùng, không chặn video khi thu. Cửa sổ thường vẫn vào toàn màn hình trực tiếp.
- Khi xem, Song ngữ nằm ngay sau Luyện. Bấm một lần sau khi tạm ẩn phải hiện lại phụ đề song ngữ nếu có, giữ tiếng Anh khi thiếu bản Việt. Không lộ lời trong lúc luyện, không đổi CC YouTube.
- Ở 360 px, 5 nút toàn màn hình nằm trên một hàng, mỗi vùng bấm từ 44×44 px. Giữ iframe, nháp và đường thoát khi đổi chế độ.

## Kiểm chứng

- Đã sửa các tệp trong danh sách trên. Trước vá, tâm gờ lệch 25 px khi luyện và 3/4 ca kiểm tra ban đầu thất bại. Sau vá, Brave đạt 13/13 ca liên quan. Build `dist/` gồm 50 tệp. Hồi quy trên bản này đạt 277/277 mỗi trình duyệt Brave, Chrome và Edge với `ui_checks_local.py all --dist`. Brave đạt thêm 18/18 ca từ `review_974.py`, `review_977.py`, `ui_v22_982.py` (chỉnh ca tiêu điểm sang lệnh Ẩn chữ) và `review_986.py`.
- Brave toàn màn hình thật với trình phát mô phỏng ở 1366×768, 360×768 và 844×390. Năm nút Xem hiểu nằm một hàng, vùng bấm 44×44 px. Khi Nghe chép và Ôn tập, gờ và cụm nút cùng nằm giữa, lệch 0 px. Đã thử rê, Tab, chạm mô phỏng, gập/mở và đổi chế độ 10 lần mỗi kích thước. Đã kiểm tra hiển thị bản Việt bằng dữ liệu mẫu.
- Brave cài `dist/` trong hồ sơ riêng, YouTube `M7lc1UVf-VE` tắt tiếng với hai đoạn SRT tiếng Anh mẫu. Đã thử vào/thoát toàn màn hình, Song ngữ khi thiếu bản Việt, mở bài, gập/mở, dừng cuối đoạn, về phim, đóng Thêm khi bấm vào video, CC gốc và tốc độ 1,25×.
- **Còn mở** — Kéo thanh tua YouTube khi đang dừng đến 268,732 giây, Elis vẫn nhận 7,782 giây cho tới lúc phát tiếp. Khi gặp tình huống này, phát lại trước khi luyện hoặc lưu vị trí. Chưa thử cảm ứng vật lý hoặc đối chiếu tiếng phim với bản dịch thật của người học.
- **Điểm dừng** — Người học xem phim trên Brave, chuyển Song ngữ ngay cạnh Luyện, rồi mở Nghe chép và Ôn tập toàn màn hình. Xác nhận gờ dễ tìm và cụm nút không lệch trước khi làm V4.

## Câu hỏi

1. Khi đang luyện hoặc chưa có phụ đề, có chuỗi Tab, Esc, gập ngăn hoặc đổi chế độ nào làm mất đường thoát hay chuyển tiêu điểm vào phần tử đã ẩn?
2. Khi chuyển giữa tạm ẩn, chỉ tiếng Anh và song ngữ, trạng thái nút có lệch với lựa chọn của người học, đặc biệt khi thiếu bản Việt hoặc kho tùy chọn bị chặn?
3. Việc di chuyển các nút có gây trùng thao tác hoặc nhảy tiêu điểm khi đổi chế độ liên tiếp không?

## Diff mã sản phẩm và kiểm thử so với `0f724f7`

```diff
diff --git a/public/study.css b/public/study.css
index 7ee4465..4784f57 100644
--- a/public/study.css
+++ b/public/study.css
@@ -922,7 +922,7 @@ summary:focus-visible { outline: 3px solid var(--focus); outline-offset: 2px; }
 #study-workspace:fullscreen > :not(.video-card),
 #study-workspace:fullscreen :is(#player-status, #mode-prepare) { display: none; }
 #study-workspace:fullscreen .video-card {
-  --study-options-top: 98px;
+  --study-options-top: 112px;
   position: relative;
   display: grid;
   grid-template-columns: minmax(0, 1fr);
@@ -1015,6 +1015,22 @@ summary:focus-visible { outline: 3px solid var(--focus); outline-offset: 2px; }
   color: #fff;
   background: #345ca7;
 }
+#study-workspace:fullscreen #watch-bar #toggle-bilingual[aria-pressed="true"] {
+  color: var(--action-primary);
+  background: #243c60;
+  border-color: currentColor;
+}
+#study-workspace:fullscreen #learning-frame-actions {
+  margin-top: 2px;
+  padding: 5px;
+  gap: 3px;
+  border-radius: 16px;
+  background: rgb(17 24 39 / 95%);
+}
+#study-workspace:fullscreen #learning-frame-actions > button {
+  min-height: 44px;
+  border-radius: 11px;
+}
 #study-workspace:fullscreen #watch-bar .watch-action span { display: none; }
 #study-workspace:fullscreen #watch-bar :is(.watch-action, .frame-icon-button):focus-visible::after {
   content: attr(aria-label);
diff --git a/public/study.html b/public/study.html
index 8ff9a95..7c203e3 100644
--- a/public/study.html
+++ b/public/study.html
@@ -336,18 +336,18 @@
         </div>
         <div id="watch-bar" class="watch-bar" role="toolbar" aria-label="Điều khiển khi xem" hidden>
           <button id="practice-here" class="watch-button watch-action primary" type="button" aria-label="Luyện đoạn này" title="Luyện đoạn này" disabled><svg class="ui-icon" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.9" aria-hidden="true"><path d="M3 15v-3a9 9 0 0 1 18 0v3"/><rect x="3" y="12" width="5" height="9" rx="2"/><rect x="16" y="12" width="5" height="9" rx="2"/></svg><span>Luyện đoạn này</span></button>
+          <button id="toggle-bilingual" class="watch-button watch-action watch-icon-button" type="button" aria-pressed="false" aria-label="Song ngữ" title="Song ngữ">
+            <svg class="ui-icon" viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
+              <rect x="2.5" y="3.5" width="15" height="13" rx="2.5"/>
+              <path d="M5.5 8.5h9"/>
+              <path d="M5.5 12h6.5"/>
+            </svg>
+            <span>Song ngữ</span>
+          </button>
           <button id="save-position" class="watch-button watch-action" type="button" aria-label="Lưu vị trí" title="Lưu vị trí"><svg class="ui-icon" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.9" aria-hidden="true"><path d="M6 4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v17l-6-4-6 4z"/></svg><span>Lưu vị trí</span></button>
           <div class="popover-wrap watch-more-wrap">
             <button id="watch-more-toggle" class="watch-button watch-action" type="button" aria-label="Thêm" title="Thêm" aria-haspopup="true" aria-expanded="false" aria-controls="watch-more-menu"><svg class="ui-icon" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.9" aria-hidden="true"><circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/></svg><span>Thêm</span></button>
             <div id="watch-more-menu" class="popover-menu watch-more-menu" role="group" aria-label="Thao tác bổ sung khi xem" hidden>
-                <button id="toggle-bilingual" class="watch-button watch-icon-button" type="button" aria-pressed="false" aria-label="Bật phụ đề song ngữ (Anh trên, Việt dưới)" title="Bật phụ đề song ngữ (Anh trên, Việt dưới)">
-                  <svg class="ui-icon" viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
-                    <rect x="2.5" y="3.5" width="15" height="13" rx="2.5"/>
-                    <path d="M5.5 8.5h9"/>
-                    <path d="M5.5 12h6.5"/>
-                  </svg>
-                  <span>Song ngữ</span>
-                </button>
                 <button id="toggle-caption-visibility" class="watch-button watch-icon-button" type="button" aria-label="Ẩn chữ phụ đề Elis" title="Tạm ẩn phụ đề Elis (giữ nguyên cài đặt đã lưu)">
                   <svg class="ui-icon icon-caption-visible" viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                     <path d="M2 10s3.2-5 8-5 8 5 8 5-3.2 5-8 5-8-5-8-5Z"/>
diff --git a/src/study.js b/src/study.js
index 2fc3a95..85749f5 100644
--- a/src/study.js
+++ b/src/study.js
@@ -233,10 +233,16 @@ function placeWatchActions() {
   // Keep Tab from entering the cross-origin player between the handle and its actions.
   const next = element(fullscreen ? 'player' : 'watch-seek-status');
   if (bar.nextElementSibling !== next) next.before(bar);
-  const exitHost = watching ? bar : element('learning-frame-dock').querySelector('.frame-dock-bar');
-  const optionsHost = element(watching ? 'watch-more-menu' : 'learning-frame-actions');
+  // Keep the handle alone on the top edge, even when the watch row is hidden.
+  const actions = element('learning-frame-actions');
+  const exitHost = !fullscreen ? element('learning-frame-dock').querySelector('.frame-dock-bar')
+    : watching ? bar : actions;
+  const optionsHost = watching ? element('watch-more-menu') : actions;
   if (learningFullscreen.parentElement !== exitHost) exitHost.append(learningFullscreen);
-  if (fullscreenControlsToggle.parentElement !== optionsHost) optionsHost.append(fullscreenControlsToggle);
+  if (fullscreenControlsToggle.parentElement !== optionsHost) {
+    if (watching) optionsHost.append(fullscreenControlsToggle);
+    else optionsHost.prepend(fullscreenControlsToggle);
+  }
 }

 function focusStudyOptions() {
diff --git a/src/study/frame-controls.js b/src/study/frame-controls.js
index 4eb1cc4..95ea8b4 100644
--- a/src/study/frame-controls.js
+++ b/src/study/frame-controls.js
@@ -307,7 +307,7 @@ export function createFrameControls({
   /** @param {KeyboardEvent} event */
   function onDockKeyDown(event) {
     if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing) return;
-    if (pinned || isFullscreen()) return;
+    if (pinned || (isFullscreen() && watchBar && !watchBar.hidden)) return;
     if (!open) return;
     event.preventDefault();
     handle.focus({ preventScroll: true });
diff --git a/src/study/learning.js b/src/study/learning.js
index d7acf45..9d6ea23 100644
--- a/src/study/learning.js
+++ b/src/study/learning.js
@@ -426,12 +426,19 @@ export function createLearningView({
     showCaption();
     updateCaptionOverflow();
   } });
-  const subtitleDisplay = setupSubtitleDisplay({ button: bilingualButton, onChange: () => {
-    showCaption();
-  } });
+  const subtitleDisplay = setupSubtitleDisplay({
+    button: bilingualButton,
+    isHidden: () => captionTemporarilyHidden,
+    onChange: () => {
+      captionTemporarilyHidden = false;
+      renderCaptionVisibilityButton();
+      showCaption();
+    },
+  });
   function renderCaptionVisibilityButton() {
     if (!captionVisibilityButton) return;
     const hidden = captionTemporarilyHidden;
+    subtitleDisplay.render();
     const action = hidden ? 'Hiện chữ' : 'Ẩn chữ';
     captionVisibilityButton.setAttribute('aria-label', `${action} phụ đề Elis`);
     captionVisibilityButton.title = hidden
diff --git a/src/study/view-controls.js b/src/study/view-controls.js
index 18f18b5..667e09c 100644
--- a/src/study/view-controls.js
+++ b/src/study/view-controls.js
@@ -75,9 +75,9 @@ function normalizeSubtitleDisplay(value) {
  * Persist and toggle the watching subtitle display preference (Engsub default vs Song ngữ)
  * separately from per-video study progress.
  * @param {{button: HTMLButtonElement, storage?: Pick<Storage, 'getItem' | 'setItem'> | null,
- *   onChange?: (mode: SubtitleDisplayMode) => void}} options
+ *   isHidden?: () => boolean, onChange?: (mode: SubtitleDisplayMode) => void}} options
  */
-export function setupSubtitleDisplay({ button, storage, onChange }) {
+export function setupSubtitleDisplay({ button, storage, isHidden, onChange }) {
   let store = storage;
   let mode = /** @type {SubtitleDisplayMode} */ ('en');
   try {
@@ -86,11 +86,7 @@ export function setupSubtitleDisplay({ button, storage, onChange }) {
   } catch { /* A blocked or corrupt preference store falls back to Engsub. */ }

   function render() {
-    const bilingual = mode === 'bilingual';
-    button.setAttribute('aria-pressed', String(bilingual));
-    const label = bilingual ? 'Tắt phụ đề song ngữ (về Engsub)' : 'Bật phụ đề song ngữ (Anh trên, Việt dưới)';
-    button.setAttribute('aria-label', label);
-    button.title = label;
+    button.setAttribute('aria-pressed', String(mode === 'bilingual' && !isHidden?.()));
     button.dataset.subtitleDisplay = mode;
   }

@@ -105,11 +101,15 @@ export function setupSubtitleDisplay({ button, storage, onChange }) {
   }

   render();
-  button.addEventListener('click', () => setMode(mode === 'bilingual' ? 'en' : 'bilingual'));
+  button.addEventListener('click', () => {
+    if (isHidden?.() && mode === 'bilingual') onChange?.(mode);
+    else setMode(mode === 'bilingual' ? 'en' : 'bilingual');
+  });

   return {
     get mode() { return mode; },
     isBilingual() { return mode === 'bilingual'; },
+    render,
     setMode,
   };
 }
diff --git a/tests/m2a_cases.js b/tests/m2a_cases.js
index cfe9545..d3b1c63 100644
--- a/tests/m2a_cases.js
+++ b/tests/m2a_cases.js
@@ -199,6 +199,101 @@ test('Đợt 2a.2: ±5s seek clamps to video bounds, bilingual toggle persists i
     }
   }));

+test('V2.2: direct bilingual restores hidden captions in either language without opening More', () =>
+  withStudy(async ({ library, open, emitPlayer, commands }) => {
+    await library.upsertVideo(VIDEO_A);
+    await library.saveVideoSrt(VIDEO_A, parseSrt(makeSrt(['Hello.', 'Bye.'])));
+    await library.saveEpisode(VIDEO_A, { title: 'Film', startCueId: 'cue-1', endCueId: 'cue-2' });
+    await library.saveStudyProgress(VIDEO_A, { mode: 'understand' });
+    const previous = window.localStorage.getItem(SUBTITLE_DISPLAY_KEY);
+    try {
+      window.localStorage.removeItem(SUBTITLE_DISPLAY_KEY);
+      await open(async page => {
+        const el = id => page.document.getElementById(id);
+        await waitFor(page.document, () => !el('watch-bar').hidden && el('player-embed').firstElementChild);
+        emitPlayer(page, { event: 'onReady' });
+        emitPlayer(page, { event: 'infoDelivery', info: { currentTime: 2.4, playerState: 2, videoData: { video_id: VIDEO_A } } });
+        const button = el('toggle-bilingual');
+        const count = commands.length;
+        for (const active of ['false', 'true']) {
+          equal(button.getAttribute('aria-pressed'), active);
+          el('toggle-caption-visibility').click();
+          equal(el('learning-caption').hidden, true);
+          button.click();
+          equal([button.getAttribute('aria-pressed'), el('learning-caption').hidden,
+            el('learning-caption').textContent, el('learning-caption-status').hidden,
+            el('watch-more-menu').hidden], ['true', false, 'Hello.', false, true]);
+        }
+        button.click();
+        equal([button.getAttribute('aria-pressed'), el('learning-caption-status').hidden], ['false', true]);
+        equal(commands.length, count);
+      });
+    } finally {
+      if (previous === null) window.localStorage.removeItem(SUBTITLE_DISPLAY_KEY);
+      else window.localStorage.setItem(SUBTITLE_DISPLAY_KEY, previous);
+    }
+  }));
+
+test('V2.2: fullscreen keeps one centered handle in dictation, review and without subtitles', () =>
+  withStudy(async ({ library, open, emitPlayer }) => {
+    await library.upsertVideo(VIDEO_A);
+    await library.saveVideoSrt(VIDEO_A, parseSrt(makeSrt(['Hello.', 'Bye.'])));
+    await library.saveEpisode(VIDEO_A, { title: 'Film', startCueId: 'cue-1', endCueId: 'cue-2' });
+    await library.saveStudyProgress(VIDEO_A, { mode: 'understand' });
+    for (const videoId of [VIDEO_A, VIDEO_B]) {
+      await open(async page => {
+        const doc = page.document;
+        const el = id => doc.getElementById(id);
+        await waitFor(doc, () => el('player-embed').firstElementChild && (videoId === VIDEO_A
+          ? !el('watch-bar').hidden : !el('grant-youtube-subtitles').hidden));
+        const frame = el('player-embed').firstElementChild;
+        const workspace = el('study-workspace');
+        const exit = el('learning-fullscreen');
+        const handle = el('frame-actions-handle');
+        const panel = el('learning-frame-actions');
+        const bar = el('watch-bar');
+        const host = exit.parentElement;
+        let active = null;
+        Object.defineProperties(doc, { fullscreenElement: { get: () => active }, fullscreenEnabled: { value: true } });
+        const change = node => { active = node; doc.dispatchEvent(new page.Event('fullscreenchange')); };
+        workspace.requestFullscreen = async () => change(workspace);
+        doc.exitFullscreen = async () => change(null);
+        emitPlayer(page, { event: 'onReady' });
+        exit.click();
+        const checkPanel = () => {
+          equal([active === workspace, handle.hidden, exit.parentElement === panel,
+            el('fullscreen-controls-toggle').parentElement === panel, bar.hidden], [true, false, true, true, true]);
+          equal([...handle.parentElement.children].filter(b => !b.hidden).length, 1);
+          equal(el('player-embed').firstElementChild === frame, true);
+        };
+        if (videoId === VIDEO_A) {
+          equal(el('practice-here').nextElementSibling === el('toggle-bilingual'), true);
+          for (const mode of ['dictation', 'review']) {
+            el('mode-' + mode).click();
+            checkPanel();
+            if (mode === 'dictation') {
+              el('learning-drawer-toggle').click();
+              checkPanel();
+              el('learning-drawer-toggle').click();
+            }
+            el('learning-drawer-toggle').focus();
+            doc.dispatchEvent(new page.KeyboardEvent('keydown', { key: 'Tab', bubbles: true }));
+            handle.focus();
+            expect(!panel.inert, `Keyboard opens ${mode} actions from ${doc.activeElement.id}`);
+            exit.focus();
+            exit.dispatchEvent(new page.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
+            equal([active === workspace, panel.inert, doc.activeElement === handle], [true, true, true]);
+            el('practice-return').click();
+            equal([exit.parentElement === bar, bar.hidden], [true, false]);
+          }
+        } else checkPanel();
+        handle.dispatchEvent(new page.PointerEvent('pointerenter', { pointerType: 'mouse' }));
+        exit.click();
+        equal([active, exit.parentElement === host, handle.hidden], [null, true, true]);
+      }, { width: 360, height: 768 }, videoId);
+    }
+  }));
+
 test('V2: leave seeking to YouTube and gate practice on the current line', () =>
   withStudy(async ({ library, open, emitPlayer, commands }) => {
     for (const fileName of ['movie.srt', YOUTUBE_TRANSCRIPT_LABEL]) {
@@ -1481,7 +1576,8 @@ test('Fix 03 DOM & phụ đề: không che bánh răng YouTube, ẩn không ch
           page.getComputedStyle(captionToggle.querySelector('.icon-caption-hidden')).display === 'none',
           page.localStorage.getItem('elis:caption-settings:1'),
           byId('toggle-bilingual').getAttribute('aria-pressed'),
-        ], [true, false, 'Hiện chữ phụ đề Elis', 'none', false, storedBeforeHide, 'true']);
+        ], [true, false, 'Hiện chữ phụ đề Elis', 'none', false, storedBeforeHide, 'false']);
+        equal(page.localStorage.getItem(SUBTITLE_DISPLAY_KEY), 'bilingual');

         // Show again restores exact language, scale, opacity, placement, and character colors.
         captionToggle.click();
@@ -2023,10 +2119,10 @@ test('Mục 9.81: tinh gọn Xem hiểu (Thêm), bố cục Nghe chép + xác nh

       // Core actions are one click away. Secondary commands stay in More.
       equal(byId('watch-speed'), null);
-      for (const id of ['save-position', 'watch-more-toggle', 'practice-here']) {
+      for (const id of ['toggle-bilingual', 'save-position', 'watch-more-toggle', 'practice-here']) {
         expect(byId('watch-bar').contains(byId(id)) && !byId('watch-more-menu').contains(byId(id)), `${id} must be directly on watch-bar`);
       }
-      for (const id of ['toggle-bilingual', 'toggle-caption-visibility', 'note-quick-save', 'notes-open', 'restore-position', 'retell-open', 'watch-continue', 'watch-review']) {
+      for (const id of ['toggle-caption-visibility', 'note-quick-save', 'notes-open', 'restore-position', 'retell-open', 'watch-continue', 'watch-review']) {
         expect(byId('watch-more-menu').contains(byId(id)), `${id} must be inside watch-more-menu`);
       }

@@ -2202,8 +2298,8 @@ test('Vá 9.83: elementFromPoint mọi lệnh trong menu bảng luyện ở 360
       // Watch menu -> subtitle setting returns focus to #watch-more-toggle.
       byId('watch-more-toggle').focus();
       byId('watch-more-toggle').dispatchEvent(new page.KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }));
-      byId('toggle-bilingual').focus();
-      byId('toggle-bilingual').click();
+      byId('toggle-caption-visibility').focus();
+      byId('toggle-caption-visibility').click();
       await new Promise(r => page.requestAnimationFrame(r));
       equal([byId('watch-more-menu').hidden, doc.activeElement.id], [true, 'watch-more-toggle']);

```
