# SONNET REVIEW — Nhóm Subtitle (Vietsub / Engsub / Song ngữ) trên watch-bar

- **Trạng thái:** Chờ review
- **Commit nền:** `2a635a5` (nhánh `codex/elis-study-ui-draft`)
- **Mục kế hoạch:** Mục 14 trong `docs/superpowers/plans/2026-12-15-elis-giao-dien-hoc.md`
- **Phạm vi sửa:** `public/study.html`, `public/study.css`, `src/study/view-controls.js`, `src/study/learning.js`, `tests/m1_dot2_cases.js`, `tests/m2a_cases.js`.

## Tiêu chí nghiệm thu

1. Thay nút `Song ngữ` đơn bằng nhóm `Subtitle` gồm 3 nút `Vietsub` / `Engsub` / `Song ngữ` chọn trực tiếp 1 chạm.
2. Lưu bền lựa chọn `vi | en | bilingual` trong `localStorage` (`elis:subtitle-display:1`); chế độ `Vietsub` hiển thị riêng tiếng Việt và báo `#learning-caption-status` nếu tập chưa có bản dịch.
3. Không tràn ngang ở `360×768`, `844×390`, `1366×768` (thường + toàn màn hình thật), mọi nút chính `>= 44px`.

## Tóm tắt kiểm thử (trên `dist/` cuối)

- `python scripts/build.py`: **55/55 file hợp lệ**.
- `verify_v71_layout.mjs` (Brave): **6/6 PASS**.
- `ui_checks_local.py all --dist`: **299/299 PASS** trên **Brave**, **Chrome** và **Edge**.
- **Chưa xác minh:** Thao tác bấm tay trực tiếp trên YouTube thật ở bản cài `dist/`.

## Câu hỏi cần review

1. Khi người học tạm ẩn phụ đề qua `Ẩn chữ phụ đề Elis` rồi bấm lại đúng nút chế độ đang chọn (`Vietsub` / `Engsub` / `Song ngữ`), hành vi tự hiện lại phụ đề có tự nhiên không?
2. Ở `360px`, việc ẩn nhãn chữ `Subtitle` và giữ nguyên chữ `Vietsub / Engsub / Song ngữ` có đủ gọn và rõ không?

## Diff thực tế (so với `2a635a5`)

```diff
diff --git a/public/study.css b/public/study.css
index 4cec149..626881d 100644
--- a/public/study.css
+++ b/public/study.css
@@ -431,6 +431,42 @@ summary:focus-visible { outline: 3px solid var(--focus); outline-offset: 2px; }
   font-weight: 650;
   box-shadow: 0 2px 10px color-mix(in srgb, var(--action-primary) 26%, transparent);
 }
+.watch-subtitle-group {
+  display: inline-flex;
+  align-items: center;
+  gap: 3px;
+  padding: 2px 3px;
+  border: 1px solid var(--card-border);
+  border-radius: 11px;
+  background: color-mix(in srgb, var(--background-primary) 72%, var(--surface-elevated));
+  max-width: 100%;
+}
+.watch-subtitle-label {
+  padding-inline: 7px 4px;
+  font-size: .78rem;
+  font-weight: 650;
+  color: var(--text-secondary);
+  white-space: nowrap;
+}
+.watch-subtitle-option {
+  min-width: 44px;
+  min-height: 44px;
+  padding: 4px 10px;
+  border-color: transparent;
+  border-radius: 8px;
+  background: transparent;
+  font-size: .84rem;
+  font-weight: 600;
+  white-space: nowrap;
+}
+.watch-subtitle-option:hover:not(:disabled):not([aria-pressed="true"]) {
+  background: var(--accent-soft);
+  border-color: color-mix(in srgb, var(--focus) 45%, transparent);
+}
+@media (max-width: 620px) {
+  .watch-subtitle-label { display: none; }
+  .watch-subtitle-option { padding-inline: 8px; font-size: .8rem; }
+}
 .watch-seek-status {
   justify-content: space-between;
   margin-top: 6px;
diff --git a/public/study.html b/public/study.html
index dcc5b19..3c94413 100644
--- a/public/study.html
+++ b/public/study.html
@@ -315,14 +315,12 @@
         </div>
         <div id="watch-bar" class="watch-bar" role="toolbar" aria-label="Điều khiển khi xem" hidden>
           <button id="practice-here" class="watch-button watch-action primary" type="button" aria-label="Luyện đoạn này" title="Luyện đoạn này" disabled><svg class="ui-icon" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.9" aria-hidden="true"><path d="M3 15v-3a9 9 0 0 1 18 0v3"/><rect x="3" y="12" width="5" height="9" rx="2"/><rect x="16" y="12" width="5" height="9" rx="2"/></svg><span>Luyện đoạn này</span></button>
-          <button id="toggle-bilingual" class="watch-button watch-action watch-icon-button" type="button" aria-pressed="false" aria-label="Song ngữ" title="Song ngữ">
-            <svg class="ui-icon" viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
-              <rect x="2.5" y="3.5" width="15" height="13" rx="2.5"/>
-              <path d="M5.5 8.5h9"/>
-              <path d="M5.5 12h6.5"/>
-            </svg>
-            <span>Song ngữ</span>
-          </button>
+          <div id="subtitle-mode-group" class="watch-subtitle-group" role="group" aria-label="Subtitle">
+            <span class="watch-subtitle-label" aria-hidden="true">Subtitle</span>
+            <button id="subtitle-mode-vi" class="watch-button watch-icon-button watch-subtitle-option" type="button" data-subtitle-mode="vi" aria-pressed="false" aria-label="Vietsub" title="Vietsub">Vietsub</button>
+            <button id="subtitle-mode-en" class="watch-button watch-icon-button watch-subtitle-option" type="button" data-subtitle-mode="en" aria-pressed="true" aria-label="Engsub" title="Engsub">Engsub</button>
+            <button id="toggle-bilingual" class="watch-button watch-icon-button watch-subtitle-option" type="button" data-subtitle-mode="bilingual" aria-pressed="false" aria-label="Song ngữ" title="Song ngữ">Song ngữ</button>
+          </div>
           <button id="save-position" class="watch-button watch-action" type="button" aria-label="Lưu vị trí" title="Lưu vị trí"><svg class="ui-icon" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.9" aria-hidden="true"><path d="M6 4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v17l-6-4-6 4z"/></svg><span>Lưu vị trí</span></button>
           <div class="popover-wrap watch-more-wrap">
             <button id="watch-more-toggle" class="watch-button watch-action" type="button" aria-label="Thêm" title="Thêm" aria-haspopup="true" aria-expanded="false" aria-controls="watch-more-menu"><svg class="ui-icon" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.9" aria-hidden="true"><circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/></svg><span>Thêm</span></button>
diff --git a/src/study/learning.js b/src/study/learning.js
index 8a17f72..e4f4fd3 100644
--- a/src/study/learning.js
+++ b/src/study/learning.js
@@ -124,6 +124,7 @@ export function createLearningView({
   const watchSeekMessage = byId('watch-seek-message');
   const watchSeekRetry = byId('watch-seek-retry');
   const bilingualButton = byId('toggle-bilingual');
+  const subtitleModeButtons = [byId('subtitle-mode-vi'), byId('subtitle-mode-en'), bilingualButton].filter(Boolean);
   const captionVisibilityButton = byId('toggle-caption-visibility');
   const captionVisibilityLabel = byId('toggle-caption-visibility-label');
   const watchMoreToggle = byId('watch-more-toggle');
@@ -437,6 +438,7 @@ export function createLearningView({
   } });
   const subtitleDisplay = setupSubtitleDisplay({
     button: bilingualButton,
+    buttons: subtitleModeButtons,
     isHidden: () => captionTemporarilyHidden,
     onChange: () => {
       captionTemporarilyHidden = false;
@@ -2530,11 +2532,11 @@ export function createLearningView({
         : resolveWatchCaptionCue(cues, currentMs, video?.srt?.fileName, { floorMs: watchOffsetFloorMs });
     }
     const translation = episode && video?.translations?.[episode.id];
-    const bilingual = subtitleDisplay.isBilingual();
+    const subtitleMode = subtitleDisplay.mode;
     const showing = mode === 'understand' && canShowVideo && !player.isAd && Boolean(playing) && !captionTemporarilyHidden;
     const vi = showing ? translation?.lines?.[playing.id]?.vi : undefined;
-    const language = bilingual ? 'bilingual' : 'en';
-    const text = showing ? playing.text ?? '' : '';
+    const language = subtitleMode;
+    const text = showing ? (language === 'vi' ? (vi ?? '') : (playing.text ?? '')) : '';
     const registry = translation?.characterRegistry;
     const colorNames = captionSettings.colorNames;
     if (renderedCaption?.text !== text || renderedCaption.language !== language || renderedCaption.vi !== vi
@@ -2545,7 +2547,7 @@ export function createLearningView({
       caption.scrollTop = 0;
       updateCaptionOverflow();
     }
-    captionStatus.hidden = !(showing && bilingual && !vi?.trim());
+    captionStatus.hidden = !(showing && (language === 'bilingual' || language === 'vi') && !vi?.trim());
     renderWatchBar();
   }

diff --git a/src/study/view-controls.js b/src/study/view-controls.js
index 667e09c..0e9840f 100644
--- a/src/study/view-controls.js
+++ b/src/study/view-controls.js
@@ -5,7 +5,7 @@ export const SEEK_STEP_MS = 5000;
 export const SEEK_CONFIRM_TIMEOUT_MS = 3000;
 export const BBC_IPA_URL = 'https://www.bbc.co.uk/learningenglish/english/features/pronunciation';

-/** @typedef {'en' | 'bilingual'} SubtitleDisplayMode */
+/** @typedef {'vi' | 'en' | 'bilingual'} SubtitleDisplayMode */

 /**
  * Check whether a telemetry timestamp confirms a pending seek (or an explicit manual scrub
@@ -68,26 +68,36 @@ export function isPracticeHereAvailable({ mode, cues, playing, canShowVideo, isA

 /** @param {unknown} value @returns {SubtitleDisplayMode} */
 function normalizeSubtitleDisplay(value) {
-  return value === 'bilingual' ? 'bilingual' : 'en';
+  if (value === 'vi' || value === 'bilingual') return value;
+  return 'en';
 }

 /**
- * Persist and toggle the watching subtitle display preference (Engsub default vs Song ngữ)
+ * Persist and switch the watching subtitle display preference (Vietsub / Engsub / Song ngữ)
  * separately from per-video study progress.
- * @param {{button: HTMLButtonElement, storage?: Pick<Storage, 'getItem' | 'setItem'> | null,
+ * @param {{button?: HTMLButtonElement | null, buttons?: HTMLButtonElement[],
+ *   storage?: Pick<Storage, 'getItem' | 'setItem'> | null,
  *   isHidden?: () => boolean, onChange?: (mode: SubtitleDisplayMode) => void}} options
  */
-export function setupSubtitleDisplay({ button, storage, isHidden, onChange }) {
+export function setupSubtitleDisplay({ button = null, buttons, storage, isHidden, onChange }) {
+  const modeButtons = Array.isArray(buttons) && buttons.length
+    ? buttons.filter(Boolean)
+    : (button ? [button] : []);
+  const multiMode = modeButtons.length > 1;
   let store = storage;
   let mode = /** @type {SubtitleDisplayMode} */ ('en');
   try {
-    if (store === undefined) store = button.ownerDocument.defaultView?.localStorage;
+    if (store === undefined) store = modeButtons[0]?.ownerDocument.defaultView?.localStorage;
     mode = normalizeSubtitleDisplay(store?.getItem(SUBTITLE_DISPLAY_KEY));
   } catch { /* A blocked or corrupt preference store falls back to Engsub. */ }

   function render() {
-    button.setAttribute('aria-pressed', String(mode === 'bilingual' && !isHidden?.()));
-    button.dataset.subtitleDisplay = mode;
+    const hidden = Boolean(isHidden?.());
+    for (const item of modeButtons) {
+      const targetMode = normalizeSubtitleDisplay(item.dataset.subtitleMode || 'bilingual');
+      item.setAttribute('aria-pressed', String(mode === targetMode && !hidden));
+      item.dataset.subtitleDisplay = mode;
+    }
   }

   /** @param {SubtitleDisplayMode} next */
@@ -101,10 +111,19 @@ export function setupSubtitleDisplay({ button, storage, isHidden, onChange }) {
   }

   render();
-  button.addEventListener('click', () => {
-    if (isHidden?.() && mode === 'bilingual') onChange?.(mode);
-    else setMode(mode === 'bilingual' ? 'en' : 'bilingual');
-  });
+  for (const item of modeButtons) {
+    item.addEventListener('click', () => {
+      const targetMode = normalizeSubtitleDisplay(item.dataset.subtitleMode || 'bilingual');
+      if (multiMode) {
+        if (isHidden?.() && mode === targetMode) onChange?.(mode);
+        else setMode(targetMode);
+      } else if (isHidden?.() && mode === 'bilingual') {
+        onChange?.(mode);
+      } else {
+        setMode(mode === 'bilingual' ? 'en' : 'bilingual');
+      }
+    });
+  }

   return {
     get mode() { return mode; },
diff --git a/tests/m1_dot2_cases.js b/tests/m1_dot2_cases.js
index 5dc7b85..b0533dd 100644
--- a/tests/m1_dot2_cases.js
+++ b/tests/m1_dot2_cases.js
@@ -235,8 +235,11 @@ test('M01 Đợt 3A: Engsub default and bilingual toggle follow content time, ga
       equal(overlay.hidden, true);
       time(6.2, { isAd: false });
       equal([overlay.hidden, overlay.querySelector('.caption-vi')?.textContent], [false, 'Câu đầu tập B.']);
-      bilingual.click();
-      equal([bilingual.getAttribute('aria-pressed'), overlay.textContent], ['false', ENGLISH[2]]);
+      byId('subtitle-mode-vi').click();
+      equal([byId('subtitle-mode-vi').getAttribute('aria-pressed'), overlay.textContent], ['true', 'Câu đầu tập B.']);
+      byId('subtitle-mode-en').click();
+      equal([bilingual.getAttribute('aria-pressed'), byId('subtitle-mode-en').getAttribute('aria-pressed'), overlay.textContent],
+        ['false', 'true', ENGLISH[2]]);
       time(6.3, { videoData: { video_id: OTHER_VIDEO } });
       equal(overlay.hidden, true);
     });
@@ -285,7 +288,9 @@ test('Study corrections: switching watch and dictation in fullscreen keeps capti
       byId('toggle-bilingual').click();
       equal([caption.querySelector('.caption-en')?.textContent, caption.querySelector('.caption-vi')?.textContent],
         [`Anais · Darwin\n${english}`, vietnamese]);
-      byId('toggle-bilingual').click();
+      byId('subtitle-mode-vi').click();
+      equal([caption.textContent, byId('subtitle-mode-vi').getAttribute('aria-pressed')], [vietnamese, 'true']);
+      byId('subtitle-mode-en').click();
       byId('practice-here').click();
       equal([byId('learning-sidebar').hidden, caption.hidden, byId('learning-position').textContent], [false, true, '2 / 3']);
       equal(byId('learning-clock').textContent, '0:00 / 0:02');
@@ -405,7 +410,7 @@ test('Study corrections: The Downer shows both named turns without truncating th
         expect(overlay.scrollHeight > overlay.clientHeight && overlay.tabIndex === 0, 'A long caption at 150% must be keyboard-scrollable');
       } finally {
         setText(page, 'caption-size', savedSize);
-        byId('toggle-bilingual').click();
+        byId('subtitle-mode-en').click();
       }
       byId('mode-dictation').click();
       equal([overlay.hidden, byId('learning-source').textContent], [true, '']);
diff --git a/tests/m2a_cases.js b/tests/m2a_cases.js
index 6faca4a..232fd22 100644
--- a/tests/m2a_cases.js
+++ b/tests/m2a_cases.js
@@ -174,7 +174,12 @@ test('Đợt 2a.2: ±5s seek clamps to video bounds, bilingual toggle persists i
         emitPlayer(page, { event: 'infoDelivery', info: { currentTime: 4.5, duration: 6, playerState: 1, videoData: { video_id: VIDEO_A } } });
         equal([byId('practice-here').disabled, byId('learning-caption').textContent], [false, 'Second line.']);

-        // Toggle bilingual -> persists in localStorage independently of IndexedDB.
+        // Switch Vietsub / Engsub / Song ngữ -> persists in localStorage independently of IndexedDB.
+        byId('subtitle-mode-vi').click();
+        equal([byId('subtitle-mode-vi').getAttribute('aria-pressed'), byId('subtitle-mode-en').getAttribute('aria-pressed'),
+          byId('toggle-bilingual').getAttribute('aria-pressed'), page.localStorage.getItem(SUBTITLE_DISPLAY_KEY),
+          byId('learning-caption').hidden, byId('learning-caption-status').hidden],
+          ['true', 'false', 'false', 'vi', true, false]);
         byId('toggle-bilingual').click();
         equal(byId('toggle-bilingual').getAttribute('aria-pressed'), 'true');
         equal(page.localStorage.getItem(SUBTITLE_DISPLAY_KEY), 'bilingual');
@@ -224,8 +229,9 @@ test('V2.2: direct bilingual restores hidden captions in either language without
             el('learning-caption').textContent, el('learning-caption-status').hidden,
             el('watch-more-menu').hidden], ['true', false, 'Hello.', false, true]);
         }
-        button.click();
-        equal([button.getAttribute('aria-pressed'), el('learning-caption-status').hidden], ['false', true]);
+        el('subtitle-mode-en').click();
+        equal([button.getAttribute('aria-pressed'), el('subtitle-mode-en').getAttribute('aria-pressed'),
+          el('learning-caption-status').hidden], ['false', 'true', true]);
         equal(commands.length, count);
       });
     } finally {
@@ -267,7 +273,9 @@ test('V2.2: fullscreen keeps one centered handle in dictation, review and withou
           equal(el('player-embed').firstElementChild === frame, true);
         };
         if (videoId === VIDEO_A) {
-          equal(el('practice-here').nextElementSibling === el('toggle-bilingual'), true);
+          equal(el('practice-here').nextElementSibling === el('subtitle-mode-group'), true);
+          equal([el('subtitle-mode-vi'), el('subtitle-mode-en'), el('toggle-bilingual')]
+            .every(btn => el('subtitle-mode-group').contains(btn)), true);
           for (const mode of ['dictation', 'review']) {
             el('mode-' + mode).click();
             checkPanel();
@@ -1632,7 +1640,7 @@ test('Fix 03 DOM & phụ đề: không che bánh răng YouTube, ẩn không ch
         byId('caption-opacity').dispatchEvent(new page.Event('input', { bubbles: true }));
         byId('caption-placement').value = savedPlacement;
         byId('caption-placement').dispatchEvent(new page.Event('change', { bubbles: true }));
-        if (byId('toggle-bilingual').getAttribute('aria-pressed') === 'true') byId('toggle-bilingual').click();
+        if (byId('toggle-bilingual').getAttribute('aria-pressed') === 'true') byId('subtitle-mode-en').click();
       }

       // Fullscreen enter, Study Options pinned open, Escape closes menu then exits fullscreen cleanly.
@@ -2127,7 +2135,7 @@ test('Mục 9.81: tinh gọn Xem hiểu (Thêm), bố cục Nghe chép + xác nh

       // Core actions are one click away. Secondary commands stay in More.
       equal(byId('watch-speed'), null);
-      for (const id of ['toggle-bilingual', 'save-position', 'watch-more-toggle', 'practice-here']) {
+      for (const id of ['subtitle-mode-vi', 'subtitle-mode-en', 'toggle-bilingual', 'save-position', 'watch-more-toggle', 'practice-here']) {
         expect(byId('watch-bar').contains(byId(id)) && !byId('watch-more-menu').contains(byId(id)), `${id} must be directly on watch-bar`);
       }
       for (const id of ['toggle-caption-visibility', 'note-quick-save', 'notes-open', 'restore-position', 'retell-open', 'watch-continue', 'watch-review']) {
```