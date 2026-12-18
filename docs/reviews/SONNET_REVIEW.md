# Elis · V2.1 · Xem hiểu và Tiến độ trong ngày

**Chờ Claude review** · Nền `ac44be0` · Nhánh `codex/elis-study-ui-draft`.

## Tiêu chí và câu hỏi

1. Xem hiểu để YouTube xử lý thao tác tua. Khi không còn Replay, có đường nào mất tiêu điểm hay mất khả năng nghe lại trong Nghe chép và Ôn tập không?
2. Bảng Tiến độ phải hiển thị đúng thời gian và số câu đã kiểm theo ngày, không ngầm đặt mục tiêu. Kiểm ngày trống, lượt chưa tới một giây, ngày chỉ có sự kiện và bố cục 360 px.
3. Khi đóng mở phần tổng kết và đổi ngày, còn trường hợp nào trộn ghi chú, làm mất thao tác sao chép hoặc gửi nhầm ngày không?

Nêu tối đa ba vấn đề có thể tái hiện, kèm tác động và ca kiểm tra. Tách nhận định khi đọc diff khỏi kết quả chạy.

## Kiểm thử

Build 50 tệp. Chrome và Edge đạt 275/275 ca mỗi trình duyệt qua `artifacts/local/verification/ui_checks_local.py all` với thời hạn 240 giây. Brave đạt 17/17 ca liên quan và 3/3 bố cục toàn màn hình thật với trình phát mô phỏng (1366×768, 360×768, 844×390). Tab từ gờ đến Luyện, Shift+Tab và Esc quay về, cụm thu không chặn phim. Đã thử gập và mở ngăn, nhập, Enter, Về phim. Chưa kiểm V2.1 với âm thanh YouTube thật, cảm ứng vật lý hay nhận xét trực quan của người học.

## Diff sản phẩm và kiểm thử

```diff
diff --git a/public/study.css b/public/study.css
index f432128..7ee4465 100644
--- a/public/study.css
+++ b/public/study.css
@@ -18,15 +18,73 @@ h3 { font-size: .9rem; }
   gap: 8px 12px;
 }
 .viewlog-header h2 { margin: 0; }
-.viewlog-date-controls { gap: 6px; }
-.viewlog-date-controls input[type="date"] { min-width: 0; max-width: 100%; }
-.viewlog-total { margin: 0; font-size: 1rem; }
-.viewlog-columns {
+#viewlog-panel { gap: 0; padding: clamp(12px, 2vw, 24px); }
+#viewlog-toggle[aria-expanded="true"] { color: var(--action-primary); border-color: currentColor; }
+#viewlog-panel .viewlog-header { margin-bottom: 16px; }
+#viewlog-panel .viewlog-date-controls {
   display: grid;
-  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
-  gap: 12px;
+  grid-template-columns: 44px minmax(0, 1fr) 44px auto;
+  gap: 4px;
+  max-width: 100%;
+}
+#viewlog-date { width: 100%; padding-inline: 4px; }
+#viewlog-prev-day, #viewlog-next-day, #viewlog-today {
+  padding: 0 6px;
+  background: transparent;
+  border-color: transparent;
+  color: var(--action-primary);
+}
+#viewlog-prev-day, #viewlog-next-day { font-size: 1.5rem; }
+#viewlog-panel .viewlog-date-controls button:enabled:hover { background: var(--background-primary); }
+#viewlog-empty { padding: 16px 0 28px; text-align: center; }
+.viewlog-totals {
+  display: grid;
+  grid-template-columns: 1.4fr 1fr 1fr;
+  margin: 0;
+  padding-block: 16px;
+  border-radius: 10px;
+  background: color-mix(in srgb, var(--action-primary) 8%, var(--background-secondary));
+  font-variant-numeric: tabular-nums;
+}
+.viewlog-totals > div { padding-inline: clamp(12px, 2vw, 24px); }
+.viewlog-totals > div + div { border-left: 1px solid var(--card-border); }
+.viewlog-totals dt { color: var(--text-secondary); font-size: .875rem; }
+.viewlog-totals dd { font-weight: 650; font-size: clamp(1.25rem, 2.2vw, 1.75rem); margin: 2px 0 0; }
+#viewlog-total-time { color: var(--action-primary); }
+#viewlog-activities {
+  margin: 18px 0 12px;
+  padding: 0;
+  display: grid;
+  gap: 10px;
+  font-size: .94rem;
+}
+#viewlog-activities li {
+  display: grid;
+  grid-template-columns: 12rem minmax(0, 1fr) 10rem;
+  align-items: center;
+  gap: 10px;
+}
+#viewlog-activities strong { text-align: end; font-variant-numeric: tabular-nums; }
+#viewlog-activities progress {
+  appearance: none;
+  width: 100%;
+  height: 7px;
+  border-radius: 4px;
+  overflow: hidden;
+}
+#viewlog-activities progress::-webkit-progress-bar { background: var(--card-border); }
+#viewlog-activities progress::-webkit-progress-value { background: var(--action-primary); border-radius: 4px; }
+#viewlog-panel details { border-top: 1px solid var(--card-border); }
+#viewlog-panel summary { font-size: .94rem; }
+#viewlog-panel details[open] { padding-bottom: 12px; }
+@media (max-width: 680px) {
+  .viewlog-totals { grid-template-columns: repeat(2, minmax(0, 1fr)); row-gap: 12px; }
+  .viewlog-totals > div:first-child { grid-column: 1 / -1; }
+  .viewlog-totals > div:nth-child(2) { border: 0; }
+  #viewlog-activities li { grid-template-columns: 1fr auto; gap: 4px; }
+  #viewlog-activities progress { grid-row: 2; grid-column: 1 / -1; }
+  #viewlog-panel .viewlog-date-controls { width: 100%; font-size: .875rem; }
 }
-.viewlog-columns h3 { margin: 0 0 6px; }
 .viewlog-stat-list {
   display: grid;
   gap: 4px;
@@ -43,7 +101,7 @@ h3 { font-size: .9rem; }
   padding: 4px 0;
   border-bottom: 1px solid var(--card-border);
 }
-.viewlog-caveat { margin: 0; font-size: .86rem; }
+.viewlog-caveat { margin: 12px 0 16px; font-size: .86rem; }
 .viewlog-note-footer { justify-content: space-between; }
 #viewlog-note, #viewlog-fallback-text { width: 100%; box-sizing: border-box; resize: vertical; }
 .row { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
diff --git a/public/study.html b/public/study.html
index 6681843..8ff9a95 100644
--- a/public/study.html
+++ b/public/study.html
@@ -33,72 +33,74 @@
     </section>
     <section id="viewlog-panel" class="card tool-card" aria-labelledby="viewlog-heading" hidden>
       <div class="viewlog-header">
-        <h2 id="viewlog-heading">Tiến độ &amp; Nhật ký học</h2>
+        <h2 id="viewlog-heading">Tiến độ trong ngày</h2>
         <div class="row viewlog-date-controls" role="group" aria-label="Chọn ngày nhật ký">
-          <button id="viewlog-prev-day" type="button" aria-label="Ngày trước">‹ Ngày trước</button>
+          <button id="viewlog-prev-day" type="button" aria-label="Ngày trước" title="Ngày trước">‹</button>
           <input id="viewlog-date" type="date" aria-label="Chọn ngày xem nhật ký">
-          <button id="viewlog-next-day" type="button" aria-label="Ngày sau" disabled>Ngày sau ›</button>
+          <button id="viewlog-next-day" type="button" aria-label="Ngày sau" disabled title="Ngày sau">›</button>
           <button id="viewlog-today" type="button" disabled>Hôm nay</button>
         </div>
       </div>
       <p id="viewlog-sync-warning" class="warning" role="status" hidden></p>
       <p id="viewlog-error" class="error" role="alert" hidden></p>
-      <p id="viewlog-empty" class="secondary" hidden>Chưa có hoạt động.</p>
+      <p id="viewlog-empty" class="secondary" hidden>Chưa có hoạt động trong ngày này.</p>
       <div id="viewlog-metrics" class="viewlog-metrics" hidden>
-        <p class="viewlog-total">Tổng thời gian ước tính trong Elis: <strong id="viewlog-total-time">0 giây</strong></p>
-        <div class="viewlog-columns">
-          <div>
-            <h3>Theo hoạt động</h3>
-            <ul id="viewlog-activities" class="viewlog-stat-list" aria-label="Thời gian theo hoạt động"></ul>
-          </div>
-          <div>
-            <h3>Luyện tập &amp; gián đoạn</h3>
-            <ul id="viewlog-stats" class="viewlog-stat-list" aria-label="Thống kê câu, gợi ý và gián đoạn"></ul>
-          </div>
-        </div>
+        <dl class="viewlog-totals">
+          <div><dt>Thời gian học</dt><dd id="viewlog-total-time"></dd></div>
+          <div><dt>Câu nghe chép</dt><dd id="viewlog-dictation-count"></dd></div>
+          <div><dt>Câu ôn tập</dt><dd id="viewlog-review-count"></dd></div>
+        </dl>
+        <ul id="viewlog-activities" aria-label="Thời gian theo hoạt động"></ul>
+        <p class="secondary viewlog-caveat">Thời gian ước tính trong Elis. Chỉ tính những câu đã kiểm tra.</p>
+        <details id="viewlog-detail">
+          <summary>Gợi ý và gián đoạn</summary>
+          <ul id="viewlog-stats" class="viewlog-stat-list"></ul>
+        </details>
       </div>
-      <p class="secondary viewlog-caveat">Ước tính hoạt động trong Elis — thời gian luyện nói hoặc tra cứu ngoài Elis không được đo.</p>
-      <div class="tool-form">
-        <label for="viewlog-note">Ghi chú thêm cho ngày này (tùy chọn, chỉ dùng khi sao chép)</label>
-        <textarea id="viewlog-note" rows="3" maxlength="500" placeholder="Ví dụ: Đoạn nói nhanh nghe sót từ cuối. Chiều đã kể lại 10 phút bên ngoài."></textarea>
-        <div class="row viewlog-note-footer">
-          <span id="viewlog-note-count" class="secondary">0 / 500</span>
-          <div class="row">
-            <button id="viewlog-copy" class="primary" type="button">Sao chép prompt tổng kết</button>
-            <button id="viewlog-ai-preview-btn" type="button" disabled>Xem trước gửi Google AI</button>
-          </div>
-        </div>
-        <div id="viewlog-ai-preview-box" class="ai-preview-box tool-form" hidden>
-          <p id="viewlog-ai-preview-meta" class="secondary"></p>
-          <label for="viewlog-ai-preview-text">Xem trước dữ liệu gửi tới Google AI (chỉ số liệu ngày đã chọn và ghi chú):</label>
-          <textarea id="viewlog-ai-preview-text" rows="5" spellcheck="false" readonly></textarea>
-          <div class="row">
-            <button id="viewlog-ai-send" class="primary" type="button">Gửi Google AI</button>
-            <button id="viewlog-ai-cancel" type="button">Đóng xem trước</button>
-          </div>
-        </div>
-        <p id="viewlog-ai-status" class="secondary" role="status" hidden></p>
-        <section id="viewlog-ai-result" class="ai-result-box tool-form" aria-label="Nhận xét Nhật ký học từ Google AI" hidden>
-          <h3>Nhận xét Google AI</h3>
-          <div class="ai-result-block">
-            <strong>1. Nhận xét có số liệu</strong>
-            <p id="viewlog-ai-observation" class="cue-text"></p>
+      <details id="viewlog-reflection">
+        <summary>Ghi chú và tổng kết ngày</summary>
+        <div class="tool-form">
+          <label for="viewlog-note">Ghi chú kèm tổng kết (tùy chọn, chỉ giữ khi trang còn mở)</label>
+          <textarea id="viewlog-note" rows="3" maxlength="500" placeholder="Ví dụ: Đoạn nói nhanh nghe sót từ cuối. Chiều đã kể lại 10 phút bên ngoài."></textarea>
+          <div class="row viewlog-note-footer">
+            <span id="viewlog-note-count" class="secondary">0 / 500</span>
+            <div class="row">
+              <button id="viewlog-copy" class="primary" type="button">Sao chép prompt tổng kết</button>
+              <button id="viewlog-ai-preview-btn" type="button" disabled>Xem trước gửi Google AI</button>
+            </div>
           </div>
-          <div class="ai-result-block">
-            <strong>2. Điều chưa đủ bằng chứng</strong>
-            <p id="viewlog-ai-caveat" class="cue-text"></p>
+          <div id="viewlog-ai-preview-box" class="ai-preview-box tool-form" hidden>
+            <p id="viewlog-ai-preview-meta" class="secondary"></p>
+            <label for="viewlog-ai-preview-text">Xem trước dữ liệu gửi tới Google AI (chỉ số liệu ngày đã chọn và ghi chú):</label>
+            <textarea id="viewlog-ai-preview-text" rows="5" spellcheck="false" readonly></textarea>
+            <div class="row">
+              <button id="viewlog-ai-send" class="primary" type="button">Gửi Google AI</button>
+              <button id="viewlog-ai-cancel" type="button">Đóng xem trước</button>
+            </div>
           </div>
-          <div class="ai-result-block">
-            <strong>3. Bài luyện cụ thể cho buổi sau</strong>
-            <p id="viewlog-ai-next-drill" class="cue-text"></p>
+          <p id="viewlog-ai-status" class="secondary" role="status" hidden></p>
+          <section id="viewlog-ai-result" class="ai-result-box tool-form" aria-label="Nhận xét Nhật ký học từ Google AI" hidden>
+            <h3>Nhận xét Google AI</h3>
+            <div class="ai-result-block">
+              <strong>1. Nhận xét có số liệu</strong>
+              <p id="viewlog-ai-observation" class="cue-text"></p>
+            </div>
+            <div class="ai-result-block">
+              <strong>2. Điều chưa đủ bằng chứng</strong>
+              <p id="viewlog-ai-caveat" class="cue-text"></p>
+            </div>
+            <div class="ai-result-block">
+              <strong>3. Bài luyện cụ thể cho buổi sau</strong>
+              <p id="viewlog-ai-next-drill" class="cue-text"></p>
+            </div>
+          </section>
+          <p id="viewlog-copy-status" class="secondary" role="status" hidden></p>
+          <div id="viewlog-fallback-box" class="tool-form" hidden>
+            <label for="viewlog-fallback-text">Không truy cập được clipboard — chọn và sao chép thủ công:</label>
+            <textarea id="viewlog-fallback-text" rows="5" spellcheck="false" readonly></textarea>
           </div>
-        </section>
-        <p id="viewlog-copy-status" class="secondary" role="status" hidden></p>
-        <div id="viewlog-fallback-box" class="tool-form" hidden>
-          <label for="viewlog-fallback-text">Không truy cập được clipboard — chọn và sao chép thủ công:</label>
-          <textarea id="viewlog-fallback-text" rows="5" spellcheck="false" readonly></textarea>
         </div>
-      </div>
+      </details>
     </section>
     <section id="ai-settings-panel" class="card tool-card" aria-labelledby="ai-settings-heading" hidden>
       <div class="viewlog-header">
@@ -333,7 +335,6 @@
           </div>
         </div>
         <div id="watch-bar" class="watch-bar" role="toolbar" aria-label="Điều khiển khi xem" hidden>
-          <button id="watch-replay" class="watch-button watch-action" type="button" aria-label="Nghe lại" title="Nghe lại" disabled><svg class="ui-icon" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.9" aria-hidden="true"><path d="M3 11a9 9 0 1 1 2.5 7M3 5v6h6"/></svg><span>Nghe lại</span></button>
           <button id="practice-here" class="watch-button watch-action primary" type="button" aria-label="Luyện đoạn này" title="Luyện đoạn này" disabled><svg class="ui-icon" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.9" aria-hidden="true"><path d="M3 15v-3a9 9 0 0 1 18 0v3"/><rect x="3" y="12" width="5" height="9" rx="2"/><rect x="16" y="12" width="5" height="9" rx="2"/></svg><span>Luyện đoạn này</span></button>
           <button id="save-position" class="watch-button watch-action" type="button" aria-label="Lưu vị trí" title="Lưu vị trí"><svg class="ui-icon" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.9" aria-hidden="true"><path d="M6 4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v17l-6-4-6 4z"/></svg><span>Lưu vị trí</span></button>
           <div class="popover-wrap watch-more-wrap">
diff --git a/src/study/learning.js b/src/study/learning.js
index 79a4f4f..d7acf45 100644
--- a/src/study/learning.js
+++ b/src/study/learning.js
@@ -124,7 +124,6 @@ export function createLearningView({
   const watchMoreToggle = byId('watch-more-toggle');
   const watchMoreMenuEl = byId('watch-more-menu');
   const practiceHereButton = byId('practice-here');
-  const watchReplay = byId('watch-replay');
   const practiceReturn = byId('practice-return');
   const watchReview = byId('watch-review');
   const watchContinue = byId('watch-continue');
@@ -2242,7 +2241,6 @@ export function createLearningView({
     practiceHereButton.disabled = !isPracticeHereAvailable({
       mode, cues, playing, canShowVideo: canShowVideo && player.ready, isAd: player.isAd, seekPending, spokenSet: spokenSourceSet,
     });
-    watchReplay.disabled = practiceHereButton.disabled;
     if (retellOpenButton) retellOpenButton.disabled = !watching;
     renderSavedPositionControls();
     renderNoteButtons();
@@ -3126,16 +3124,6 @@ export function createLearningView({
     }
   });
   practiceHereButton.addEventListener('click', practiceHere);
-  watchReplay.addEventListener('click', () => {
-    if (watchReplay.disabled || !playing || currentMs === null || mode !== 'understand') return;
-    const target = playing.startMs;
-    // Seek and continue normally. A bounded range would stop the film after this line.
-    if (!player.playSegment(target / 1000)) return;
-    watchOffsetFloorMs = target;
-    renderedTime = undefined;
-    if (target !== currentMs) armSeek(currentMs, target);
-    else showCaption();
-  });
   watchContinue.addEventListener('click', () => {
     modeButtons.get('dictation').click();
     drawer.setOpen(true);
diff --git a/src/study/viewlog-ui.js b/src/study/viewlog-ui.js
index c709902..93c52f5 100644
--- a/src/study/viewlog-ui.js
+++ b/src/study/viewlog-ui.js
@@ -35,6 +35,8 @@ export function createViewlogController({ document, storage, gemini }) {
   const emptyBox = byId('viewlog-empty');
   const metricsBox = byId('viewlog-metrics');
   const totalTimeEl = byId('viewlog-total-time');
+  const dictationCount = byId('viewlog-dictation-count');
+  const reviewCount = byId('viewlog-review-count');
   const activitiesList = byId('viewlog-activities');
   const statsList = byId('viewlog-stats');
   const noteInput = /** @type {HTMLTextAreaElement | null} */ (byId('viewlog-note'));
@@ -303,23 +305,29 @@ export function createViewlogController({ document, storage, gemini }) {
     if (emptyBox) emptyBox.hidden = true;
     if (metricsBox) metricsBox.hidden = false;
     if (totalTimeEl) totalTimeEl.textContent = formatDurationVi(summary.totalMs);
+    if (dictationCount) dictationCount.textContent = String(summary.dictationCues);
+    if (reviewCount) reviewCount.textContent = String(summary.reviewCues);
     if (activitiesList) {
+      activitiesList.hidden = !summary.totalMs;
       activitiesList.replaceChildren(...VIEWLOG_ACTIVITIES.map((act) => {
         const li = document.createElement('li');
         const name = document.createElement('span');
         name.textContent = VIEWLOG_ACTIVITY_LABELS[act];
         const value = document.createElement('strong');
         value.textContent = formatDurationVi(summary.byActivityMs[act] ?? 0);
-        li.append(name, value);
+        const bar = document.createElement('progress');
+        bar.max = summary.totalMs || 1;
+        bar.value = summary.byActivityMs[act] ?? 0;
+        bar.setAttribute('aria-hidden', 'true');
+        li.append(name, bar, value);
+        li.hidden = !bar.value;
         return li;
       }));
     }
     if (statsList) {
       const items = [
-        ['Câu Nghe chép đã kiểm tra', String(summary.dictationCues)],
-        ['Câu Ôn tập đã kiểm tra', String(summary.reviewCues)],
-        ['Lượt hé chữ (💡)', String(summary.letterHints)],
-        ['Lượt hiện từ (👁)', String(summary.wordHints)],
+        ['Lượt hé chữ', String(summary.letterHints)],
+        ['Lượt hiện từ', String(summary.wordHints)],
         ['Lần rời tab khi đang học', String(summary.tabLeaves)],
         ['Lần nghỉ quá 60 giây', String(summary.idleTimeouts)],
       ];
diff --git a/tests/m2a_cases.js b/tests/m2a_cases.js
index 659f8c5..cfe9545 100644
--- a/tests/m2a_cases.js
+++ b/tests/m2a_cases.js
@@ -199,7 +199,7 @@ test('Đợt 2a.2: ±5s seek clamps to video bounds, bilingual toggle persists i
     }
   }));

-test('V2: replay the confirmed line and keep watching, without creating practice data', () =>
+test('V2: leave seeking to YouTube and gate practice on the current line', () =>
   withStudy(async ({ library, open, emitPlayer, commands }) => {
     for (const fileName of ['movie.srt', YOUTUBE_TRANSCRIPT_LABEL]) {
       await library.upsertVideo(VIDEO_A);
@@ -210,38 +210,30 @@ test('V2: replay the confirmed line and keep watching, without creating practice
       await open(async page => {
         const el = id => page.document.getElementById(id);
         await waitFor(page.document, () => !el('watch-bar').hidden && el('player-embed').firstElementChild);
-        const replay = el('watch-replay');
-        expect(replay && replay.disabled, 'Replay must be present and initially locked');
+        equal(el('watch-replay'), null);
+        const practice = el('practice-here');
+        expect(practice.disabled, 'Wait for a confirmed line');
         emitPlayer(page, { event: 'onReady' });
         const time = (currentTime, playerState = 1, isAd = false, video_id = VIDEO_A) =>
           emitPlayer(page, { event: 'infoDelivery', info: { videoData: { video_id }, currentTime, duration: 20, playerState, isAd } });
         time(2.9, 2);
-        equal(replay.disabled, false);
+        equal(practice.disabled, false);
         const start = commands.length;
-        replay.click();
-        replay.click();
-        equal(commands.slice(start).map(c => c.func), ['seekTo', 'playVideo']);
-        equal(commands[start].args, [2, true]);
-        equal([replay.disabled, el('practice-here').disabled, el('save-position').disabled], [true, true, true]);
-        time(2.1);
-        equal(replay.disabled, false);
-        time(3.8);
-        equal([replay.disabled, el('learning-sidebar').hidden], [true, true]);
-        equal(commands.slice(start).some(c => c.func === 'pauseVideo'), false);
+        // Same 300 ms into the caption gap, including YouTube's 500 ms offset.
+        time(fileName === YOUTUBE_TRANSCRIPT_LABEL ? 4.3 : 3.8);
+        equal([practice.disabled, el('learning-sidebar').hidden], [true, true]);
         time(4.6);
-        equal(replay.disabled, true);
+        equal(practice.disabled, true);
         time(6.5, 1, true);
-        equal([replay.disabled, el('save-position').disabled], [true, true]);
+        equal([practice.disabled, el('save-position').disabled], [true, true]);
         time(6.9);
-        equal(replay.disabled, false);
-        replay.click();
-        equal(commands.filter(c => c.func === 'seekTo').at(-1).args, [6, true]);
-        time(6.1);
+        equal(practice.disabled, false);
+        equal(commands.slice(start).filter(c => ['seekTo', 'playVideo', 'pauseVideo'].includes(c.func)), []);
         time(7.5, 0);
-        equal([replay.disabled, el('watch-bar').hidden], [true, false]);
+        equal([practice.disabled, el('watch-bar').hidden], [true, false]);
         // Another video invalidates the player until it is reopened.
         time(6.5, 1, false, VIDEO_B);
-        equal([replay.disabled, el('save-position').disabled], [true, true]);
+        equal([practice.disabled, el('save-position').disabled], [true, true]);
       });
       const after = await library.getVideo(VIDEO_A);
       equal([after.studyProgress, after.notes], [before.studyProgress, before.notes]);
@@ -2031,7 +2023,7 @@ test('Mục 9.81: tinh gọn Xem hiểu (Thêm), bố cục Nghe chép + xác nh

       // Core actions are one click away. Secondary commands stay in More.
       equal(byId('watch-speed'), null);
-      for (const id of ['watch-replay', 'save-position', 'watch-more-toggle', 'practice-here']) {
+      for (const id of ['save-position', 'watch-more-toggle', 'practice-here']) {
         expect(byId('watch-bar').contains(byId(id)) && !byId('watch-more-menu').contains(byId(id)), `${id} must be directly on watch-bar`);
       }
       for (const id of ['toggle-bilingual', 'toggle-caption-visibility', 'note-quick-save', 'notes-open', 'restore-position', 'retell-open', 'watch-continue', 'watch-review']) {
diff --git a/tests/m2b5_cases.js b/tests/m2b5_cases.js
index e566db5..60e7034 100644
--- a/tests/m2b5_cases.js
+++ b/tests/m2b5_cases.js
@@ -402,7 +402,14 @@ test('Đợt 2b.5 chuyển chế độ/bảng, câu kiểm tra & 💡/👁, hai
       time(12.2, 1);
       byId('viewlog-toggle').click();
       await waitFor(doc, () => !byId('viewlog-metrics').hidden);
-    }, { width: 1100, videoId: VIDEO_B });
+      equal([byId('viewlog-dictation-count').textContent, byId('viewlog-review-count').textContent], ['1', '1']);
+      const bars = [...doc.querySelectorAll('#viewlog-activities progress')];
+      equal(bars.length, 6);
+      equal(bars.reduce((sum, bar) => sum + bar.value, 0), bars[0].max);
+      equal([byId('viewlog-detail').open, byId('viewlog-reflection').open], [false, false]);
+      const panel = byId('viewlog-panel');
+      expect(panel.scrollWidth <= panel.clientWidth, 'Daily totals must fit the narrow panel');
+    }, { width: 360, videoId: VIDEO_B });

     const sum = await viewlogStorage.getDaySummary(today);
     equal([sum.dictationCues, sum.reviewCues, sum.letterHints, sum.wordHints], [1, 1, 2, 1]);
@@ -446,6 +453,8 @@ test('Đợt 2b.5 giao diện 360px, đổi ngày giữ nháp riêng, clipboard

       // Per-day note stays isolated when switching days.
       const trickyNote = 'Đoạn nhanh "nuốt âm"\nChiều nói 10p bên ngoài <b>raw</b>';
+      byId('viewlog-reflection').querySelector('summary').click();
+      expect(byId('viewlog-note').getBoundingClientRect().width > 0, 'Open daily note');
       byId('viewlog-note').value = trickyNote;
       byId('viewlog-note').dispatchEvent(new page.Event('input', { bubbles: true }));
       byId('viewlog-prev-day').click();
diff --git a/tests/m2c_cases.js b/tests/m2c_cases.js
index 068ec88..d058abd 100644
--- a/tests/m2c_cases.js
+++ b/tests/m2c_cases.js
@@ -919,6 +919,8 @@ test('Đợt 2c.3 Nhật ký học Google AI: chỉ gửi ngày đã chọn, kh
       equal(el('viewlog-total-time').textContent, '2 phút');

       // Preview sends ONLY selected day (todayKey) + note, zero yesterdayKey, 0 requests!
+      el('viewlog-reflection').querySelector('summary').click();
+      expect(el('viewlog-ai-preview-btn').getBoundingClientRect().width > 0, 'Show preview action');
       el('viewlog-ai-preview-btn').click();
       await waitFor(doc, () => !el('viewlog-ai-preview-box').hidden);
       const previewVal = el('viewlog-ai-preview-text').value;
```
