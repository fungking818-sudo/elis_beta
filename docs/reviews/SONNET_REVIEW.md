# Elis V4 · Nghe chép và Ôn tập

**Chờ Claude review** · Nhánh `codex/elis-study-ui-draft` · Nền `0445a5a`.

Rà tối đa ba lỗi ảnh hưởng trực tiếp người học. Cho biết tệp, cách tái hiện, tác động và ca kiểm tra. Tách lỗi đã xác nhận khỏi suy đoán. Giữ phạm vi V4. V3b và V5 chưa triển khai.

## Điều kiện nghiệm thu

- Mở bài / Thu gọn dùng một nút. Lưu vị trí, Thu gọn, Nghe lại và tốc độ ở trước ô nhập. Khi luyện lẻ chỉ hiện số đoạn. Chọn Thêm → Luyện từ đây mới chuyển sang bài tuần tự.
- Trong ô gõ, Enter chấm một lần, Ctrl+Enter nghe lại. Không có nút nộp hoặc dòng nhắc thường trực. Không chấm khi đang ghép chữ, giữ Enter hay ở menu. Ôn tập bắt đầu bằng nghe, giữ ô nhập riêng và lịch ôn hiện có.
- Gợi ý phân biệt hé chữ và hiện từ. Ghi chú và Ưu tiên ôn chuyển từ Thêm sang kết quả khi đã chấm. Đảm bảo không lộ lời, không đánh dấu nhầm hoặc làm mất nháp, vùng chọn và điểm học tuần tự.

## Bằng chứng và giới hạn

- `public/study.html`, `public/study.css` và `src/study/drawer.js` dùng chung một nút Mở bài / Thu gọn. Đến hết ô gõ chỉ còn ba nút và bộ chọn tốc độ. `src/study/learning.js` tách Luyện lẻ khỏi Luyện từ đây, chuyển hai lệnh đánh dấu theo kết quả và giữ nháp khi ghi lỗi. Không đổi thuật toán chấm, lịch ôn, lưu trữ, API hoặc nút kiểm JSON.
- Trước sửa, Brave đếm 8 nút trong vùng đo, ba ca đầu thất bại. Đã tái hiện và vá thêm lỗi Enter khi chuột mở Thêm mà ô nhập vẫn giữ tiêu điểm. Nhóm kiểm cuối đạt 10/10. Cập nhật `tests/m1_dot2_cases.js`, `m2a_cases.js`, `m2b1_cases.js`, `m2b2_cases.js` và `m2b4_cases.js` trong cùng thư mục. Build 50 tệp. Chạy đồng thời ba trình duyệt vượt hạn 240 giây, chưa có kết quả ở lượt đó. Chạy lại tuần tự `ui_checks_local.py all --dist` đạt 280/280 trên từng trình duyệt Brave, Chrome, Edge. Đã thử ghi nháp lỗi khi thay nguồn ở tab khác, chấm câu đơn và nhóm, gợi ý, chặn giữ Enter, thao tác menu và khôi phục nháp.
- Brave toàn màn hình thật với trình phát mô phỏng ở 1366×768, 360×768 và 844×390. Đã kiểm vùng bấm, thứ tự Tab, Enter, Ctrl+Enter, phím mũi tên, Ôn tập, thu/mở và ra/vào toàn màn hình khi đang gõ. Ô gõ tương ứng 290×88, 330×88 và 290×64 px. Qua 10 đoạn tuần tự ở 844×390, có cuộn tới Sau trong ngăn, không đổi iframe, kết thúc về phim.
- Brave cài `dist/` ở hồ sơ riêng, YouTube thật `M7lc1UVf-VE` tắt tiếng với hai đoạn SRT tiếng Anh mẫu. Đã kiểm Song ngữ khi thiếu bản Việt, Luyện, gõ và sửa vị trí con trỏ, Enter báo riêng dấu chấm, thu/mở, dừng cuối đoạn, Về phim, Ôn nghe trước, ô trống độc lập và hé chữ. Sau lượt này chỉ chỉnh chặn Enter khi mở menu và trả tiêu điểm sau bỏ qua. Đã kiểm lại bằng bộ hồi quy và Brave toàn màn hình mô phỏng. Dùng lại phép thử CC và tốc độ của V2.2.
- Chưa thử cảm ứng và bàn phím ảo vật lý, chưa nghe đối chiếu âm thật. Tua tay khi YouTube dừng vẫn có thể cần phát tiếp để cập nhật mốc như V2.2. Chưa có đánh giá trực quan của người học.
- **Điểm dừng** — Thử một đoạn từ Xem hiểu, dùng Gợi ý, gõ và nhấn Enter, rồi thử **Thêm → Luyện từ đây**. Khi xác nhận ô gõ và điều hướng dễ dùng, tiếp tục V3b, sau đó V5.

## Câu hỏi

1. Khi chuyển luyện lẻ → Ôn → Về bài, rồi nghe lại hoặc đổi tập, có thao tác nào ghi đè điểm học tuần tự trước khi chọn Luyện từ đây?
2. Khi menu mở bằng chuột hoặc bàn phím, Enter, Esc và Tab có làm nộp nhầm, mất vùng chọn hay kẹt tiêu điểm khi đổi vị trí các lệnh?
3. Khi ghi nháp chậm, thay nguồn, gập ngăn hoặc đổi kích thước, có thể báo lưu sai, lộ lời hoặc không tới được lệnh cuối ở màn hình thấp không?

## Diff thực tế so với `0445a5a`

```diff
diff --git a/public/study.css b/public/study.css
index 4784f57..442fb73 100644
--- a/public/study.css
+++ b/public/study.css
@@ -384,13 +384,55 @@ summary:focus-visible { outline: 3px solid var(--focus); outline-offset: 2px; }
 }
 .watch-seek-status button { min-height: 36px; padding: 4px 10px; font-size: .84rem; }
 .ui-icon { flex: none; display: block; }
-.learning-sidebar-header {
+.learning-sidebar-header, .practice-actions, #result-actions {
   display: flex;
-  flex-wrap: wrap;
   align-items: center;
-  justify-content: space-between;
-  gap: 8px;
+  gap: 4px;
+}
+#learning-heading, #practice-return { margin: 0 auto 0 0; }
+#learning-heading { font-size: 1rem; font-weight: 600; }
+#learning-drawer-toggle, #sidebar-save-position, #sidebar-more-toggle {
+  position: relative;
+  display: inline-grid;
+  place-items: center;
+  padding: 0;
+  min-width: 44px;
+  min-height: 44px;
+}
+#learning-drawer-toggle[aria-expanded="true"] .drawer-chevron {
+  transform: translateX(17px) scaleX(-1);
+}
+#learning-drawer-toggle:focus-visible::after {
+  content: attr(aria-label);
+  position: absolute;
+  inset: 50% calc(100% + 6px) auto auto;
+  transform: translateY(-50%);
+  color: var(--text-primary);
+  background: var(--background-primary);
+  border-radius: 6px;
+  font-size: .82rem;
+  padding: 5px 8px;
+  white-space: nowrap;
+}
+.learning-sidebar-header button, .practice-actions > button, .practice-actions .popover-wrap > button {
+  border-color: transparent;
+  background: transparent;
+  border-radius: 10px;
+}
+.practice-actions > button, #hint-toggle {
+  min-height: 44px;
+  padding: 4px 9px;
+  font-size: .9rem;
+}
+.learning-sidebar-header button:is(:hover, :focus-visible),
+.practice-actions > button:is(:hover, :focus-visible),
+.practice-actions .popover-wrap > button:is(:hover, :focus-visible, [aria-expanded="true"]) {
+  background: var(--background-primary);
+  color: var(--action-primary);
 }
+#result-actions { flex-wrap: wrap; }
+#result-actions button { width: auto; color: var(--action-primary); padding-inline: 7px; }
+#cue-star-toggle[aria-pressed="true"] { color: var(--status-warning); }
 #learning-drawer {
   position: absolute;
   z-index: 2;
@@ -401,16 +443,16 @@ summary:focus-visible { outline: 3px solid var(--focus); outline-offset: 2px; }
   pointer-events: none;
 }
 #learning-drawer > * { pointer-events: auto; }
-#learning-drawer-toggle { min-width: 38px; padding-inline: 6px; font-size: 1.3rem; }
+#learning-drawer > #learning-drawer-toggle { border-radius: 12px 0 0 12px; }
 #learning-sidebar {
   position: relative;
   align-content: start;
   width: min(var(--drawer-width, 320px), calc(100vw - 92px));
-  max-width: calc(100% - 38px);
+  max-width: 100%;
   max-height: 100%;
   overflow: auto;
-  padding: 12px 12px 12px 18px;
-  gap: 10px;
+  padding: 6px 12px 10px 16px;
+  gap: 5px;
   border-top-right-radius: 0;
   border-bottom-right-radius: 0;
 }
@@ -423,7 +465,16 @@ summary:focus-visible { outline: 3px solid var(--focus); outline-offset: 2px; }
   touch-action: none;
 }
 #learning-drawer-resize:is(:hover, :focus-visible) { border-color: var(--focus); }
-#learning-sidebar .tool-form { gap: 8px; }
+#learning-sidebar .tool-form { gap: 6px; }
+#learning-sidebar .tool-form > * { min-width: 0; }
+#learning-sidebar .popover-menu { min-width: min(210px, 96cqi); max-width: min(250px, 96cqi); }
+#learning-sidebar #dictation-hints { min-width: min(164px, 96cqi); }
+#learning-sidebar .popover-item { min-height: 40px; }
+@media (max-height: 440px) {
+  #learning-sidebar { padding-block: 3px; gap: 2px; }
+  #learning-sidebar .tool-form { gap: 3px; }
+  #learning-sidebar #learning-draft { min-height: 4rem; max-height: 5rem; }
+}
 .learning-transport {
   display: grid;
   grid-template-columns: auto minmax(0, 1fr) auto;
@@ -460,10 +511,13 @@ summary:focus-visible { outline: 3px solid var(--focus); outline-offset: 2px; }
   border-color: var(--focus);
 }
 #learning-replay { min-width: 44px; min-height: 44px; border-radius: 10px; }
-.learning-input-footer { display: flex; justify-content: space-between; font-size: .78rem; }
-.learning-input-footer:not(:has(> :not([hidden]))) { display: none; }
-#learning-enter-hint { margin-inline-start: auto; }
-#learning-enter-hint kbd { padding-inline: 4px; border: 1px solid var(--card-border); border-radius: 4px; }
+.learning-input-footer {
+  min-height: 1.25rem;
+  padding-top: 2px;
+  font-size: .78rem;
+  text-align: end;
+}
+#learning-save-status[data-error="true"] { color: var(--status-error); }
 .dictation-confirm {
   display: grid;
   gap: 8px;
@@ -557,27 +611,15 @@ summary:focus-visible { outline: 3px solid var(--focus); outline-offset: 2px; }
 .settings-subsection p { margin: 0; }
 .card.log:not([open]) { padding: 8px 14px; }
 .card.log > summary { cursor: pointer; font-weight: 600; color: var(--text-secondary); }
-#learning-draft { field-sizing: content; min-height: 5.5rem; max-height: 10rem; }
-.dictation-input-row {
-  display: grid;
-  grid-template-columns: minmax(0, 1fr) auto;
-  gap: 6px;
-  align-items: start;
-}
-.dictation-hints {
-  display: grid;
-  gap: 6px;
-}
-.hint-icon-button {
-  width: 28px;
-  height: 28px;
-  min-width: 28px;
-  min-height: 28px;
-  padding: 0;
-  display: inline-grid;
-  place-items: center;
-  border-radius: 6px;
-  background: var(--background-primary);
+#learning-draft {
+  display: block;
+  width: 100%;
+  field-sizing: content;
+  min-height: 5.5rem;
+  max-height: 9rem;
+  padding: 11px;
+  line-height: 1.45;
+  border-radius: 10px;
 }
 .dictation-hint-output {
   padding: 4px 8px;
@@ -657,18 +699,6 @@ summary:focus-visible { outline: 3px solid var(--focus); outline-offset: 2px; }
 .review-banner { display: grid; gap: 4px; padding: 8px 10px; border: 1px solid var(--card-border); border-radius: 8px; background: var(--background-primary); }
 .review-banner p { margin: 0; font-size: .88rem; }
 .review-meta { font-weight: 600; color: var(--text-primary); }
-.cue-flags { gap: 4px; flex-wrap: nowrap; align-items: center; }
-.sidebar-compact-btn {
-  display: inline-flex;
-  align-items: center;
-  justify-content: center;
-  min-width: 34px;
-  min-height: 34px;
-  padding: 4px 8px;
-  font-size: .8rem;
-  white-space: nowrap;
-}
-.cue-flags button[aria-pressed="true"] { border-color: var(--focus); font-weight: 650; }
 .sidebar-note-status { font-size: .8rem; }
 .popover-wrap { position: relative; display: inline-flex; }
 .popover-menu {
@@ -961,15 +991,11 @@ summary:focus-visible { outline: 3px solid var(--focus); outline-offset: 2px; }
   padding: 6px 10px;
 }
 #watch-more-menu { min-width: min(230px, calc(100vw - 24px)); }
-#learning-fullscreen, #sidebar-save-position { min-width: 44px; min-height: 44px; }
-#cue-flags .sidebar-compact-btn { gap: 4px; min-height: 44px; }
-#practice-return { min-height: 36px; padding: 4px 10px; }
+#learning-fullscreen { min-width: 44px; min-height: 44px; }
 #learning-sidebar { container-type: inline-size; }
-@container (max-width: 275px) {
-  #cue-flags .sidebar-compact-btn span { display: none; }
-  #cue-flags .sidebar-compact-btn { width: 44px; padding: 0; }
-  #sidebar-more-toggle::before { content: '⋯'; font-size: 1.2rem; }
-  #cue-flags { flex-wrap: wrap; }
+@container (max-width: 240px) {
+  #practice-return, #hint-toggle, .learning-nav-button { padding-inline: 4px; font-size: .8rem; }
+  #learning-position { font-size: .76rem; }
 }
 @media (max-width: 620px) {
   #watch-bar .watch-action { padding-inline: 9px; }
diff --git a/public/study.html b/public/study.html
index 7c203e3..6bce4ae 100644
--- a/public/study.html
+++ b/public/study.html
@@ -173,70 +173,22 @@
           <div id="player-embed" hidden></div>
           <p id="learning-caption" tabindex="-1" hidden></p>
           <div id="learning-drawer" hidden>
-            <button id="learning-drawer-toggle" type="button" aria-label="Mở bảng bài tập" aria-expanded="false"
-              aria-controls="learning-sidebar" title="Mở bảng bài tập">«</button>
+            <button id="learning-drawer-toggle" type="button" aria-label="Mở bài" aria-expanded="false"
+              aria-controls="learning-sidebar" title="Mở bài">
+              <svg class="ui-icon" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
+                <rect x="2" y="4" width="20" height="16" rx="3"/><path d="M15 4v16"/>
+                <path class="drawer-chevron" d="m10 9-3 3 3 3"/>
+              </svg>
+            </button>
             <section id="learning-sidebar" class="card tool-card" aria-labelledby="learning-heading" hidden>
               <div id="learning-drawer-resize" role="separator" aria-label="Chỉnh độ rộng bảng bài tập"
                 aria-orientation="vertical" aria-controls="learning-sidebar" tabindex="0"
                 aria-valuemin="240" aria-valuemax="480" aria-valuenow="320"></div>
               <div class="learning-sidebar-header">
                 <h2 id="learning-heading">Nghe chép</h2>
-                <button id="practice-return" type="button">Về phim</button>
-                <div id="cue-flags" class="row cue-flags" role="group" aria-label="Đánh dấu và thao tác phụ" hidden>
-                  <button id="sidebar-save-position" class="sidebar-compact-btn" type="button" title="Lưu vị trí" aria-label="Lưu vị trí"><svg class="ui-icon" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.9" aria-hidden="true"><path d="M6 4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v17l-6-4-6 4z"/></svg><span>Lưu vị trí</span></button>
-                  <button id="cue-star-toggle" class="sidebar-compact-btn" type="button" aria-pressed="false" aria-label="Ưu tiên ôn" title="Ưu tiên ôn">☆</button>
-                  <button id="sidebar-note-save" class="sidebar-compact-btn" type="button" disabled aria-label="Ghi chú câu này" title="Ghi chú câu này">📌<span>Note</span></button>
-                  <div class="popover-wrap sidebar-more-wrap">
-                    <button id="sidebar-more-toggle" class="sidebar-compact-btn" type="button" aria-haspopup="true" aria-expanded="false" aria-controls="sidebar-more-menu" title="Thao tác phụ" aria-label="Thêm"><span>Thêm</span> ▾</button>
-                    <div id="sidebar-more-menu" class="popover-menu sidebar-more-menu" role="group" aria-label="Thao tác phụ cho đoạn đang luyện" hidden>
-                      <button id="cue-suspect-toggle" class="popover-item" type="button" aria-pressed="false" title="Tách câu nghi sai phụ đề khỏi hàng ôn thường">Tạm bỏ khỏi ôn vì nghi sai phụ đề</button>
-                      <button id="learning-redo" class="popover-item popover-item-danger" type="button" title="Xóa bài làm của đoạn này">Xóa bài làm đoạn này</button>
-                    </div>
-                  </div>
-                </div>
+                <button id="sidebar-save-position" type="button" title="Lưu vị trí" aria-label="Lưu vị trí"><svg class="ui-icon" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.9" aria-hidden="true"><path d="M6 4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v17l-6-4-6 4z"/></svg></button>
               </div>
               <div class="tool-form">
-                <span id="sidebar-note-status" class="secondary sidebar-note-status" role="status" hidden></span>
-                <div id="review-banner" class="review-banner" hidden>
-                  <p id="review-queue-status" class="secondary" role="status"></p>
-                  <p id="review-item-meta" class="review-meta" hidden></p>
-                  <p id="review-empty" class="secondary" hidden>Hôm nay không còn câu cần ôn.</p>
-                  <div id="review-ai-section" class="review-ai-section tool-form" hidden>
-                    <button id="review-ai-preview-btn" type="button" disabled>Xem trước gợi ý câu ôn (Google AI)</button>
-                    <div id="review-ai-preview-box" class="ai-preview-box tool-form" hidden>
-                      <p id="review-ai-preview-meta" class="secondary"></p>
-                      <label for="review-ai-preview-text">Xem trước ứng viên gửi Google AI (chỉ ID tạm, lời câu và thống kê lỗi):</label>
-                      <textarea id="review-ai-preview-text" rows="5" spellcheck="false" readonly></textarea>
-                      <div class="row">
-                        <button id="review-ai-send" class="primary" type="button">Gửi Google AI</button>
-                        <button id="review-ai-cancel" type="button">Đóng xem trước</button>
-                      </div>
-                    </div>
-                    <p id="review-ai-status" class="secondary" role="status" hidden></p>
-                    <section id="review-ai-result" class="ai-result-box tool-form" aria-label="So sánh gợi ý câu ôn với lịch tại máy" hidden>
-                      <h3>Đối chiếu thứ tự ôn</h3>
-                      <div class="review-ai-compare">
-                        <div class="ai-result-block">
-                          <strong>Lựa chọn tại máy (Elis)</strong>
-                          <ol id="review-ai-local-list" class="ai-notes-list"></ol>
-                        </div>
-                        <div class="ai-result-block">
-                          <strong>Đề xuất Google AI</strong>
-                          <ol id="review-ai-suggested-list" class="ai-notes-list"></ol>
-                        </div>
-                      </div>
-                      <div class="ai-result-block">
-                        <strong>Điểm hữu ích có căn cứ</strong>
-                        <ul id="review-ai-grounded" class="ai-notes-list"></ul>
-                      </div>
-                      <div class="ai-result-block">
-                        <strong>Điểm thiếu căn cứ / giới hạn áp dụng</strong>
-                        <ul id="review-ai-ungrounded" class="ai-notes-list"></ul>
-                      </div>
-                      <button id="review-ai-apply" class="primary" type="button">Áp dụng thứ tự cho phiên này</button>
-                    </section>
-                  </div>
-                </div>
                 <div class="learning-transport" role="group" aria-label="Phát đoạn luyện tập">
                   <button id="learning-replay" class="learning-icon-button primary" type="button" aria-label="Nghe lại" aria-keyshortcuts="Control+Enter" title="Nghe lại (Ctrl+Enter)"><span class="learning-icon" aria-hidden="true"></span></button>
                   <div class="learning-timeline">
@@ -254,34 +206,40 @@
                   <button id="review-ready-input" type="button">Hiện ô điền</button>
                 </div>
                 <div id="dictation-input-wrap">
-                  <div class="dictation-input-row">
-                    <textarea id="learning-draft" rows="3" placeholder="Viết bản dịch của bạn…" aria-describedby="learning-source"></textarea>
-                    <div id="dictation-hints" class="dictation-hints" role="group" aria-label="Gợi ý từng từ" hidden>
-                      <button id="dictation-hint-letter" class="hint-icon-button" type="button" aria-label="Gợi ý từng chữ cái" title="Gợi ý từng chữ cái (💡)">
-                        <svg class="ui-icon" viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
-                          <path d="M7.5 14h5"/>
-                          <path d="M8.5 16.5h3"/>
-                          <path d="M10 3a5 5 0 0 0-3.2 8.8c.6.5 1 1.3 1.2 2.2h4c.2-.9.6-1.7 1.2-2.2A5 5 0 0 0 10 3Z"/>
-                        </svg>
-                      </button>
-                      <button id="dictation-hint-word" class="hint-icon-button" type="button" aria-label="Hiện cả từ" title="Hiện cả từ (👁)">
-                        <svg class="ui-icon" viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
-                          <path d="M2 10s3.2-5 8-5 8 5 8 5-3.2 5-8 5-8-5-8-5Z"/>
-                          <circle cx="10" cy="10" r="2.2"/>
-                        </svg>
-                      </button>
-                    </div>
-                  </div>
-                  <p id="dictation-hint-output" class="dictation-hint-output" role="status" hidden></p>
+                  <textarea id="learning-draft" rows="3" placeholder="Gõ những gì bạn nghe được…" aria-describedby="dictation-status" aria-keyshortcuts="Enter Control+Enter"></textarea>
                   <div class="learning-input-footer">
                     <span id="learning-save-status" class="secondary" role="status" hidden></span>
-                    <span id="learning-enter-hint" class="secondary" hidden><kbd>Enter</kbd> để kiểm tra</span>
                   </div>
                 </div>
+                <div class="practice-actions">
+                  <button id="practice-return" type="button">Về phim</button>
+                  <div class="popover-wrap" id="hint-actions" hidden>
+                    <button id="hint-toggle" type="button" aria-controls="dictation-hints" aria-expanded="false">Gợi ý</button>
+                    <div id="dictation-hints" class="popover-menu" role="group" aria-label="Gợi ý từng từ" hidden>
+                      <button id="dictation-hint-letter" class="popover-item" type="button">Hé một chữ cái</button>
+                      <button id="dictation-hint-word" class="popover-item" type="button">Hiện cả từ</button>
+                    </div>
+                  </div>
+                  <div id="cue-flags" class="popover-wrap" hidden>
+                    <button id="sidebar-more-toggle" type="button" aria-expanded="false" aria-controls="sidebar-more-menu" title="Thêm" aria-label="Thêm">
+                      <svg class="ui-icon" width="21" height="21" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg>
+                    </button>
+                    <div id="sidebar-more-menu" class="popover-menu sidebar-more-menu" role="group" aria-label="Thao tác phụ cho đoạn đang luyện" hidden>
+                      <button id="sidebar-note-save" class="popover-item" type="button" aria-label="Ghi chú câu này" disabled>Ghi chú</button>
+                      <button id="cue-star-toggle" class="popover-item" type="button" aria-pressed="false">Ưu tiên ôn</button>
+                      <button id="practice-sequential" class="popover-item" type="button" hidden>Luyện từ đây</button>
+                      <button id="cue-suspect-toggle" class="popover-item" type="button" aria-pressed="false">Tạm bỏ khỏi ôn vì nghi sai phụ đề</button>
+                      <button id="learning-redo" class="popover-item popover-item-danger" type="button">Xóa bài làm đoạn này</button>
+                    </div>
+                  </div>
+                </div>
+                <p id="dictation-hint-output" class="dictation-hint-output" role="status" hidden></p>
+                <span id="sidebar-note-status" class="secondary sidebar-note-status" role="status" hidden></span>
                 <section id="dictation-feedback" hidden>
                   <p id="dictation-status" role="status"></p>
                   <p id="review-outcome-status" class="review-outcome" role="status" hidden></p>
                   <ul id="dictation-words" aria-label="Kết quả theo từ"></ul>
+                  <div id="result-actions"></div>
                   <button id="dictation-show-answer" type="button" aria-expanded="false" aria-controls="dictation-answer">Xem đáp án</button>
                   <p id="dictation-answer" class="cue-text" hidden></p>
                 </section>
@@ -326,6 +284,46 @@
                     <span id="dictation-summary" class="secondary" role="status"></span>
                   </div>
                 </details>
+                <div id="review-banner" class="review-banner" hidden>
+                  <p id="review-queue-status" class="secondary" role="status"></p>
+                  <p id="review-item-meta" class="review-meta" hidden></p>
+                  <p id="review-empty" class="secondary" hidden>Hôm nay không còn câu cần ôn.</p>
+                  <div id="review-ai-section" class="review-ai-section tool-form" hidden>
+                    <button id="review-ai-preview-btn" type="button" disabled>Xem trước gợi ý câu ôn (Google AI)</button>
+                    <div id="review-ai-preview-box" class="ai-preview-box tool-form" hidden>
+                      <p id="review-ai-preview-meta" class="secondary"></p>
+                      <label for="review-ai-preview-text">Xem trước ứng viên gửi Google AI (chỉ ID tạm, lời câu và thống kê lỗi):</label>
+                      <textarea id="review-ai-preview-text" rows="5" spellcheck="false" readonly></textarea>
+                      <div class="row">
+                        <button id="review-ai-send" class="primary" type="button">Gửi Google AI</button>
+                        <button id="review-ai-cancel" type="button">Đóng xem trước</button>
+                      </div>
+                    </div>
+                    <p id="review-ai-status" class="secondary" role="status" hidden></p>
+                    <section id="review-ai-result" class="ai-result-box tool-form" aria-label="So sánh gợi ý câu ôn với lịch tại máy" hidden>
+                      <h3>Đối chiếu thứ tự ôn</h3>
+                      <div class="review-ai-compare">
+                        <div class="ai-result-block">
+                          <strong>Lựa chọn tại máy (Elis)</strong>
+                          <ol id="review-ai-local-list" class="ai-notes-list"></ol>
+                        </div>
+                        <div class="ai-result-block">
+                          <strong>Đề xuất Google AI</strong>
+                          <ol id="review-ai-suggested-list" class="ai-notes-list"></ol>
+                        </div>
+                      </div>
+                      <div class="ai-result-block">
+                        <strong>Điểm hữu ích có căn cứ</strong>
+                        <ul id="review-ai-grounded" class="ai-notes-list"></ul>
+                      </div>
+                      <div class="ai-result-block">
+                        <strong>Điểm thiếu căn cứ / giới hạn áp dụng</strong>
+                        <ul id="review-ai-ungrounded" class="ai-notes-list"></ul>
+                      </div>
+                      <button id="review-ai-apply" class="primary" type="button">Áp dụng thứ tự cho phiên này</button>
+                    </section>
+                  </div>
+                </div>
                 <details id="review-suspect-box" class="review-suspect-box" hidden>
                   <summary id="review-suspect-summary">Câu nghi sai phụ đề (0)</summary>
                   <ul id="review-suspect-list" class="choice-list" aria-label="Danh sách câu nghi sai phụ đề"></ul>
diff --git a/src/study/drawer.js b/src/study/drawer.js
index 8a3156d..e78a7df 100644
--- a/src/study/drawer.js
+++ b/src/study/drawer.js
@@ -7,6 +7,7 @@ export function createPracticeDrawer(document) {
   const drawer = document.getElementById('learning-drawer');
   const toggle = document.getElementById('learning-drawer-toggle');
   const panel = document.getElementById('learning-sidebar');
+  const header = panel.querySelector('.learning-sidebar-header');
   const resizeHandle = document.getElementById('learning-drawer-resize');
   const player = document.getElementById('player');
   let preferredWidth = DEFAULT_WIDTH;
@@ -27,13 +28,16 @@ export function createPracticeDrawer(document) {
   }

   function setOpen(open) {
+    const refocus = document.activeElement === toggle;
+    const host = open ? header : drawer;
+    if (toggle.parentElement !== host) host.append(toggle);
     panel.hidden = !open;
-    toggle.textContent = open ? '»' : '«';
-    const label = open ? 'Gập bảng bài tập' : 'Mở bảng bài tập';
+    const label = open ? 'Thu gọn' : 'Mở bài';
     toggle.setAttribute('aria-label', label);
     toggle.setAttribute('aria-expanded', String(open));
     toggle.title = label;
     if (open) renderWidth();
+    if (refocus) toggle.focus({ preventScroll: true });
   }

   function setAvailable(available) {
diff --git a/src/study/learning.js b/src/study/learning.js
index 9d6ea23..63cb51e 100644
--- a/src/study/learning.js
+++ b/src/study/learning.js
@@ -241,7 +241,11 @@ export function createLearningView({
   const reviewSuspectList = byId('review-suspect-list');
   const input = byId('learning-draft');
   const inputLabel = byId('learning-input-label');
-  const enterHint = byId('learning-enter-hint');
+  const navigation = byId('learning-sidebar').querySelector('.learning-navigate');
+  const transport = byId('learning-sidebar').querySelector('.learning-transport');
+  const sequentialButton = byId('practice-sequential');
+  const resultActions = byId('result-actions');
+  const hintActions = byId('hint-actions');
   const source = byId('learning-source');
   const saveStatus = byId('learning-save-status');
   const previousButton = byId('learning-previous');
@@ -409,7 +413,18 @@ export function createLearningView({
     menu: sidebarMoreMenuEl,
     getBoundary: () => byId('learning-sidebar') || document.documentElement,
     preferUp: () => false,
-    onBeforeOpen: () => watchMoreMenu.close(),
+    onBeforeOpen: () => {
+      watchMoreMenu.close();
+      hintMenu.close();
+    },
+  });
+  const hintMenu = createPopoverMenu({
+    document,
+    toggle: byId('hint-toggle'),
+    menu: dictationHints,
+    getBoundary: () => byId('learning-sidebar'),
+    preferUp: () => true,
+    onBeforeOpen: () => sidebarMoreMenu.close(),
   });
   let dictationItems = [];
   let spokenCues = [];
@@ -1228,13 +1243,13 @@ export function createLearningView({
         await refreshNotesList();
         renderNotesPanel();
       }
-      if (statusEl && targetScope === scope) {
+      if (statusEl && targetScope === scope && (isWatch || selected === targetCue)) {
         statusEl.textContent = res.status === 'exists' ? 'Đã có trong Sổ Note' : 'Đã ghi dấu';
         statusEl.hidden = false;
       }
     } catch {
       if (token !== noteSaveToken) return;
-      if (statusEl && targetScope === scope) {
+      if (statusEl && targetScope === scope && (isWatch || selected === targetCue)) {
         statusEl.textContent = 'Chưa ghi dấu được. Hãy thử lại.';
         statusEl.hidden = false;
       }
@@ -2292,13 +2307,11 @@ export function createLearningView({
     practiceReturn.textContent = reviewing && reviewOrigin?.cueId ? 'Về bài' : 'Về phim';
     modes.hidden = !cues.length;
     drawer.setAvailable(practicing && cues.length > 0);
-    sidebarHeading.textContent = reviewing ? 'Ôn tập' : 'Nghe chép';
     source.hidden = true;
     source.textContent = '';
     inputLabel.textContent = 'Lời thoại tiếng Anh';
     input.placeholder = 'Gõ những gì bạn nghe được…';
-    enterHint.hidden = !practicing;
-    input.setAttribute('aria-describedby', 'learning-enter-hint dictation-status');
+    hintMenu.close();
     input.enterKeyHint = 'done';
     for (const [value, button] of modeButtons) button.setAttribute('aria-pressed', String(value === mode));
     if (mode !== 'understand') {
@@ -2324,8 +2337,10 @@ export function createLearningView({
     closeConfirm();
     closeResetConfirm();
     sidebarMoreMenu.close();
+    hintMenu.close();
     clearHintOutput();
     selectedAnswerWord = '';
+    sidebarNoteStatus.hidden = true;
     selected = cue ?? null;
     if (mode === 'dictation' && !quickPractice && selected) dictationPositions.set(scope, selected.id);
     cuePosition.textContent = mode === 'review'
@@ -2366,6 +2381,7 @@ export function createLearningView({
     if (!cueFlags) return;
     const show = practicesCue() && Boolean(selected);
     cueFlags.hidden = !show;
+    sidebarSavePositionButton.hidden = !show;
     if (!show) {
       sidebarMoreMenu.close();
       return;
@@ -2374,8 +2390,7 @@ export function createLearningView({
     const starred = Boolean(card?.starred);
     const suspect = Boolean(card?.suspect);
     cueStarToggle.setAttribute('aria-pressed', String(starred));
-    cueStarToggle.textContent = starred ? '★' : '☆';
-    cueStarToggle.setAttribute('aria-label', starred ? 'Bỏ ưu tiên ôn' : 'Ưu tiên ôn');
+    cueStarToggle.textContent = starred ? 'Bỏ ưu tiên ôn' : 'Ưu tiên ôn';
     cueStarToggle.title = starred ? 'Đã ưu tiên ôn' : 'Ưu tiên ôn';
     cueSuspectToggle.setAttribute('aria-pressed', String(suspect));
     cueSuspectToggle.textContent = suspect ? 'Bỏ đánh dấu nghi sai phụ đề' : 'Tạm bỏ khỏi ôn vì nghi sai phụ đề';
@@ -2387,6 +2402,12 @@ export function createLearningView({
   function renderEditor() {
     const dictating = mode === 'dictation';
     const reviewing = mode === 'review';
+    const single = dictating && quickPractice;
+    sidebarHeading.textContent = reviewing ? 'Ôn tập'
+      : single && selected ? 'Đoạn ' + (dictationItems.indexOf(selected) + 1) : 'Nghe chép';
+    navigation.hidden = single || !selected;
+    sequentialButton.hidden = !single || !selected;
+    transport.hidden = !selected;
     const snap = reviewing ? refreshReviewSnapshot() : null;
     if (reviewBanner) {
       reviewBanner.hidden = !reviewing;
@@ -2460,7 +2481,12 @@ export function createLearningView({
     } else if (mode === 'review') {
       status = draftWrites.get(`review:${selected?.id}`)?.status ?? '';
     }
+    if (mode === 'dictation' && status) {
+      if (status === 'Đang lưu…') status = 'Đang lưu nháp…';
+      else if (status === 'Đã lưu') status = 'Đã lưu nháp';
+    }
     saveStatus.hidden = !status;
+    saveStatus.dataset.error = String(status.startsWith('Chưa lưu'));
     saveStatus.textContent = status;
   }

@@ -2554,10 +2580,11 @@ export function createLearningView({
     const dictating = mode === 'dictation';
     const reviewing = mode === 'review';
     const practicing = dictating || reviewing;
-    if (dictationDetails) dictationDetails.hidden = !dictating || !cues.length;
+    if (dictationDetails) dictationDetails.hidden = !dictating || quickPractice || !cues.length;
     if (dictationActions) dictationActions.hidden = !dictating || !cues.length;
     const canHint = practicing && Boolean(selected) && spokenSet.has(selected.id) && (!reviewing || reviewPhase === 'input');
-    if (dictationHints) dictationHints.hidden = !practicing || !cues.length || (reviewing && reviewPhase !== 'input');
+    hintActions.hidden = !canHint;
+    if (!canHint) hintMenu.close();
     if (hintLetterButton) hintLetterButton.disabled = !canHint;
     if (hintWordButton) hintWordButton.disabled = !canHint;
     if (!dictating || !cues.length) {
@@ -2577,19 +2604,33 @@ export function createLearningView({
     renderLookupLinks();
   }

+  function gradedResult({ tokens, expectedCount, complete, summary }) {
+    return { tokens, expectedCount, complete, summary };
+  }
+
   function renderDictationResult() {
     const active = mode === 'dictation' ? currentAttempt() : mode === 'review' ? reviewTurn : undefined;
     const result = active?.result;
     feedback.hidden = !result;
+    // Move the same controls, keeping handlers, selection and pending writes intact.
+    const actionsHost = result ? resultActions : sidebarMoreMenuEl;
+    if (sidebarNoteSaveButton.parentElement !== actionsHost) {
+      sidebarMoreMenu.close();
+      actionsHost.prepend(sidebarNoteSaveButton, cueStarToggle);
+    }
+    const summary = result?.summary;
+    const onlyPeriods = summary?.punctuationErrors > 0
+      && !summary.wrongWords && !summary.missingWords && !summary.extraWords;
     words.replaceChildren(...(result?.tokens ?? []).map(({ text, matched }) => {
       const token = document.createElement('li');
       token.textContent = text;
       token.classList.toggle('dictation-match', matched);
-      token.setAttribute('aria-label', matched ? `Đúng: ${text}` : 'Từ sai, thiếu hoặc thừa');
+      token.setAttribute('aria-label', matched ? `Đúng: ${text}` : onlyPeriods ? 'Sai dấu chấm' : 'Từ sai, thiếu hoặc thừa');
       return token;
     }));
     feedbackStatus.textContent = !result ? '' : !result.expectedCount ? 'Đoạn này chưa có lời thoại để đối chiếu.'
-      : result.complete ? 'Khớp câu tiếng Anh.' : 'Nghe lại và sửa các chỗ có dấu **.';
+      : result.complete ? 'Khớp câu tiếng Anh.'
+      : onlyPeriods ? 'Đúng từ. Kiểm tra lại dấu chấm.' : 'Nghe lại và sửa các chỗ có dấu **.';
     if (reviewOutcomeStatus) {
       const outcomeText = mode === 'review' ? (reviewTurn?.outcomeText ?? '') : '';
       reviewOutcomeStatus.textContent = outcomeText;
@@ -2705,7 +2746,7 @@ export function createLearningView({
         const cue = dictationItems.find(entry => entry.id === id);
         if (!cue || !item) continue;
         const checkedValue = item.checkedValue;
-        const result = checkedValue !== undefined ? checkDictation(cue.text, checkedValue) : undefined;
+        const result = checkedValue !== undefined ? gradedResult(analyzeDictation(cue.text, checkedValue)) : undefined;
         restoredDictation.set(id, {
           value: item.value ?? '',
           ...(checkedValue !== undefined ? { checkedValue } : {}),
@@ -3288,9 +3329,12 @@ export function createLearningView({
   });
   reviewAiApplyButton?.addEventListener('click', applyReviewAiOrder);
   noteQuickSaveButton?.addEventListener('click', () => { void quickSaveCurrentNote('watch'); });
-  sidebarNoteSaveButton?.addEventListener('mousedown', (event) => {
-    if (document.activeElement === input) event.preventDefault();
-  });
+  // Keeping focus in the draft preserves its selection for quick mouse actions.
+  for (const button of [sidebarMoreToggle, sidebarNoteSaveButton, cueStarToggle]) {
+    button.addEventListener('mousedown', event => {
+      if (document.activeElement === input) event.preventDefault();
+    });
+  }
   sidebarNoteSaveButton?.addEventListener('click', () => { void quickSaveCurrentNote('sidebar'); });
   notesOpenButton?.addEventListener('click', () => { void openNotesPanel(watchMoreToggle ?? notesOpenButton); });
   notesCloseButton?.addEventListener('click', () => hideNotesPanel(true, { cancelOpen: true }));
@@ -3372,12 +3416,22 @@ export function createLearningView({
     else renderDictationControls();
     renderTasks();
   });
+  sequentialButton.addEventListener('click', () => {
+    if (mode !== 'dictation' || !quickPractice || !selected) return;
+    quickPractice = false;
+    dictationPositions.set(scope, selected.id);
+    void persist({ dictationCueId: selected.id });
+    renderEditor();
+    input.focus({ preventScroll: true });
+  });
   previousButton.addEventListener('click', () => {
+    if (navigation.hidden) return;
     if (mode === 'review') {
       if (reviewIndex > 0) enterReviewItem(reviewIndex - 1, true);
       return;
     }
     selectCue(dictationItems[dictationItems.indexOf(selected) - 1]);
+    input.focus();
   });
   replayButton.addEventListener('click', () => {
     closeConfirm();
@@ -3467,6 +3521,7 @@ export function createLearningView({
     }
   });
   nextButton.addEventListener('click', () => {
+    if (navigation.hidden) return;
     if (mode === 'review') {
       if (!selected) return;
       if (reviewIndex < reviewQueue.length - 1) {
@@ -3483,7 +3538,10 @@ export function createLearningView({
     if (isCueCompleted(selected)) {
       closeConfirm();
       if (isLast) returnToWatch(selected);
-      else selectCue(dictationItems[index + 1]);
+      else {
+        selectCue(dictationItems[index + 1]);
+        input.focus();
+      }
       return;
     }
     openConfirm(isLast ? 'finish' : 'next');
@@ -3502,7 +3560,10 @@ export function createLearningView({
     renderTasks();
     renderDictationControls();
     if (action === 'finish' || index >= dictationItems.length - 1) returnToWatch(skippedCue);
-    else selectCue(dictationItems[index + 1]);
+    else {
+      selectCue(dictationItems[index + 1]);
+      input.focus();
+    }
   });
   confirmBox.addEventListener('keydown', event => {
     if (event.key === 'Escape' && !event.isComposing) {
@@ -3542,7 +3603,12 @@ export function createLearningView({
         return;
       }
     }
-    if (event.key !== 'Enter' || event.isComposing) return;
+    if (event.key !== 'Enter' || event.isComposing || event.keyCode === 229) return;
+    // Opening More by mouse can deliberately leave focus and the selection here.
+    if (event.repeat || sidebarMoreMenu.isOpen() || hintMenu.isOpen()) {
+      event.preventDefault();
+      return;
+    }
     if (event.ctrlKey) {
       event.preventDefault();
       replay();
@@ -3575,7 +3641,7 @@ export function createLearningView({
       const existingCard = state.cards[targetCue.id];
       targetTurn.value = input.value;
       targetTurn.checkedValue = input.value;
-      targetTurn.result = { tokens: analysis.tokens, expectedCount: analysis.expectedCount, complete: analysis.complete };
+      targetTurn.result = gradedResult(analysis);
       targetTurn.revealed = false;
       if (existingCard?.lastReviewedDay === today) {
         targetTurn.submitted = true;
@@ -3639,7 +3705,7 @@ export function createLearningView({
       updateAttempt({
         value: input.value,
         checkedValue: input.value,
-        result: { tokens: analysis.tokens, expectedCount: analysis.expectedCount, complete: analysis.complete },
+        result: gradedResult(analysis),
         attempts: nextAttempts,
         firstResult,
         lastResult: analysis.summary,
diff --git a/tests/m1_dot2_cases.js b/tests/m1_dot2_cases.js
index a32e4af..5dc7b85 100644
--- a/tests/m1_dot2_cases.js
+++ b/tests/m1_dot2_cases.js
@@ -153,7 +153,7 @@ test('Study upgrade: compact drawer, task states and caption settings', () =>
       input.value = ENGLISH[2];
       input.dispatchEvent(new page.Event('input', { bubbles: true }));
       input.dispatchEvent(new page.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
-      await waitFor(doc, () => byId('learning-save-status').textContent === 'Đã lưu');
+      await waitFor(doc, () => byId('learning-save-status').textContent === 'Đã lưu nháp');
       toggle.click();
       toggle.click();
       equal([input.value, byId('learning-sidebar').hidden], [ENGLISH[2], false]);
@@ -353,7 +353,7 @@ test('Study corrections: switching watch and dictation in fullscreen keeps capti
       const previous = byId('learning-previous');
       expect(replay.compareDocumentPosition(input) & page.Node.DOCUMENT_POSITION_FOLLOWING, 'Replay must precede the editor');
       expect(input.compareDocumentPosition(previous) & page.Node.DOCUMENT_POSITION_FOLLOWING, 'Navigation must follow the editor');
-      equal([input.placeholder, byId('learning-enter-hint').hidden, replay.classList.contains('primary')], ['Gõ những gì bạn nghe được…', false, true]);
+      equal([input.placeholder, byId('learning-enter-hint'), replay.classList.contains('primary')], ['Gõ những gì bạn nghe được…', null, true]);
       // Practising the second cue from the film did not advance the sequential exercise.
       equal(byId('learning-position').textContent, '1 / 3');
       byId('learning-next').click();
@@ -466,7 +466,7 @@ test('M02 Nghe chép: step controls select only episode cues, Enter checks and p
       equal([next.disabled, byId('learning-next-label').textContent, next.dataset.action], [false, 'Kết thúc', 'finish']);
       enter(ENGLISH[4]);
       equal(mode.dataset.taskState, 'done');
-      await waitFor(doc, () => byId('learning-save-status').textContent === 'Đã lưu');
+      await waitFor(doc, () => byId('learning-save-status').textContent === 'Đã lưu nháp');
       previous.click();
       previous.click();
       equal(input.value, 'only episode B opens here.');
diff --git a/tests/m2a_cases.js b/tests/m2a_cases.js
index d3b1c63..2433278 100644
--- a/tests/m2a_cases.js
+++ b/tests/m2a_cases.js
@@ -663,6 +663,8 @@ test('Đợt 2a vá: forward seek waits for destination, does not mark watched o
       const arrowEvent = new page.KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true, cancelable: true });
       draft.dispatchEvent(arrowEvent);
       equal(arrowEvent.defaultPrevented, false);
+      byId('sidebar-more-toggle').click();
+      byId('practice-sequential').click();
       byId('learning-previous').click();
       equal(byId('learning-position').textContent, '3 / 4');
       byId('learning-next').click();
@@ -724,6 +726,8 @@ test('Đợt 2a vá: returnToWatch seek timeout offers retry without using stale
       emit(2.5);
       equal(byId('practice-here').disabled, false);
       byId('practice-here').click();
+      byId('sidebar-more-toggle').click();
+      byId('practice-sequential').click();
       byId('learning-next').click();
       byId('dictation-confirm-yes').click();
       byId('learning-next').click();
@@ -1834,6 +1838,8 @@ test('Fix 02 tích hợp 2a.3 + 2b.1 + 2b.2: phát trọn đoạn, Enter/💡/
       draft.dispatchEvent(new page.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
       equal(byId('dictation-feedback').hidden, false);

+      byId('sidebar-more-toggle').click();
+      byId('practice-sequential').click();
       // Complete the merged sentence -> Sau jumps directly to cue-4 (position 2 / 2)!
       draft.value = 'If I had known you were coming I would have waited for you.';
       draft.dispatchEvent(new page.Event('input', { bubbles: true }));
@@ -2157,6 +2163,8 @@ test('Mục 9.81: tinh gọn Xem hiểu (Thêm), bố cục Nghe chép + xác nh
       equal([byId('mode-dictation').getAttribute('aria-pressed'), byId('learning-speed').value], ['true', '1.5']);
       equal(byId('watch-more-menu').hidden, true);

+      byId('sidebar-more-toggle').click();
+      byId('practice-sequential').click();
       // Part 2: Priority order top-to-bottom: transport -> input -> navigate (Trước · pos · Sau), summary in collapsed <details>.
       const transport = doc.querySelector('.learning-transport');
       const input = byId('learning-draft');
@@ -2170,7 +2178,7 @@ test('Mục 9.81: tinh gọn Xem hiểu (Thêm), bố cục Nghe chép + xác nh

       // Star + Note on grouped item 1, type + check + hint -> test reset confirmation & cancellation.
       byId('cue-star-toggle').click();
-      equal([byId('cue-star-toggle').getAttribute('aria-pressed'), byId('cue-star-toggle').textContent], ['true', '★']);
+      equal([byId('cue-star-toggle').getAttribute('aria-pressed'), byId('cue-star-toggle').textContent], ['true', 'Bỏ ưu tiên ôn']);
       byId('sidebar-note-save').click();
       await waitFor(doc, () => (byId('sidebar-note-status').textContent || '').includes('Đã ghi dấu'));
       equal(byId('dictation-answer').hidden, true); // Note never reveals answer!
@@ -2604,3 +2612,45 @@ test('Vá 9.87: tiêu điểm chuyển từ menu Thêm vào iframe trình phát
     host.remove();
   }
 });
+
+test('V4: luyện lẻ gọn, thu/mở đúng một nút, không mất nháp và chỉ chuyển tuần tự khi yêu cầu', () =>
+  withStudy(async ({ library, open, emitPlayer }) => {
+    await library.upsertVideo(VIDEO_A);
+    await library.saveVideoSrt(VIDEO_A, parseSrt(makeSrt(['Hello world.', 'Second line.'])));
+    await library.saveEpisode(VIDEO_A, { title: 'V4', startCueId: 'cue-1', endCueId: 'cue-2' });
+    for (const [width, height] of [[360, 768], [844, 390]]) {
+      await library.saveStudyProgress(VIDEO_A, { mode: 'understand' });
+      await open(async page => {
+        const doc = page.document, el = id => doc.getElementById(id);
+        await waitFor(doc, () => !el('watch-bar').hidden && el('player-embed').firstElementChild);
+        emitPlayer(page, { event: 'onReady' });
+        emitPlayer(page, { event: 'initialDelivery', info: { currentTime: 2.5, playerState: 2,
+          duration: 12, availablePlaybackRates: [1, 1.5], playbackRate: 1, videoData: { video_id: VIDEO_A } } });
+        el('practice-here').click();
+        const panel = el('learning-sidebar'), input = el('learning-draft'), toggle = el('learning-drawer-toggle');
+        const before = [...panel.querySelectorAll('button,select,textarea')].filter(node =>
+          node.getClientRects().length && node.getBoundingClientRect().top < input.getBoundingClientRect().bottom);
+        equal(before.map(n => n.id), ['sidebar-save-position', 'learning-drawer-toggle', 'learning-replay', 'learning-speed', 'learning-draft']);
+        equal([el('learning-enter-hint'), toggle.getAttribute('aria-label'), el('learning-heading').textContent], [null, 'Thu gọn', 'Đoạn 1']);
+        equal([doc.querySelector('.learning-navigate').hidden, el('dictation-details').hidden], [true, true]);
+        expect(input.clientWidth >= panel.clientWidth - 42 && panel.scrollWidth <= panel.clientWidth, 'Use full typing width');
+        const top = input.getBoundingClientRect().top;
+        input.value = 'Hello';
+        input.dispatchEvent(new page.Event('input', { bubbles: true }));
+        await waitFor(doc, () => el('learning-save-status').textContent === 'Đã lưu nháp');
+        equal(input.getBoundingClientRect().top, top);
+        toggle.click();
+        equal([panel.hidden, toggle.getAttribute('aria-label'), toggle.getClientRects().length], [true, 'Mở bài', 1]);
+        toggle.click();
+        equal([panel.hidden, input.value, doc.querySelectorAll('#learning-drawer-toggle').length], [false, 'Hello', 1]);
+        el('learning-next').click();
+        equal(el('dictation-confirm').hidden, true);
+        el('sidebar-more-toggle').click();
+        for (const id of ['sidebar-note-save', 'cue-star-toggle', 'practice-sequential']) {
+          expect(el('sidebar-more-menu').contains(el(id)) && el(id).getClientRects().length, id);
+        }
+        el('practice-sequential').click();
+        equal([doc.querySelector('.learning-navigate').hidden, input.value, el('learning-position').textContent], [false, 'Hello', '1 / 2']);
+      }, { width, height });
+    }
+  }));
diff --git a/tests/m2b1_cases.js b/tests/m2b1_cases.js
index c48082e..74a6549 100644
--- a/tests/m2b1_cases.js
+++ b/tests/m2b1_cases.js
@@ -233,6 +233,7 @@ test('Đợt 2b.1 UI & storage: 💡/👁 persist hints, first Enter error survi
       const hintWord = byId('dictation-hint-word');
       const hintOut = byId('dictation-hint-output');
       const input = byId('learning-draft');
+      byId('hint-toggle').click();
       equal([byId('dictation-hints').hidden, hintLetter.disabled, hintWord.disabled], [false, false, false]);

       // Progressive 💡 hints and 👁 full-word hint do NOT reveal full answer or lookup links.
@@ -432,3 +433,69 @@ test('Đợt 2b.1 vá hai tab: gõ nháp ở tab cũ không ghi đè kết quả
       });
     });
   }));
+
+test('V4: Enter kiểm đúng một lần, phân biệt dấu chấm, giữ nháp và không lộ đáp án khi xin gợi ý', () =>
+  withStudy(async ({ library, open, emitPlayer }) => {
+    await library.upsertVideo(VIDEO_A);
+    await library.saveVideoSrt(VIDEO_A, parseSrt(makeSrt(['Hello world.'])));
+    const { activeEpisodeId: episodeId } = await library.saveEpisode(VIDEO_A, { title: 'V4', startCueId: 'cue-1', endCueId: 'cue-1' });
+    await library.saveStudyProgress(VIDEO_A, { mode: 'dictation', episodeId, srtVersion: 1, dictationCueId: 'cue-1' });
+    await open(async page => {
+      const doc = page.document, el = id => doc.getElementById(id), input = el('learning-draft');
+      await waitFor(doc, () => !el('learning-modes').hidden && el('player-embed').firstElementChild);
+      emitPlayer(page, { event: 'onReady' });
+      if (el('learning-sidebar').hidden) el('learning-drawer-toggle').click();
+      const key = (node, props = {}) => node.dispatchEvent(new page.KeyboardEvent('keydown', {
+        key: 'Enter', bubbles: true, cancelable: true, ...props }));
+      input.focus();
+      el('sidebar-more-toggle').click();
+      key(input);
+      equal(el('dictation-feedback').hidden, true);
+      if (!el('sidebar-more-menu').hidden) el('sidebar-more-toggle').click();
+      key(input, { isComposing: true });
+      key(input, { ctrlKey: true });
+      key(input, { repeat: true });
+      equal(el('dictation-feedback').hidden, true);
+      el('hint-toggle').click();
+      equal([el('dictation-hints').hidden, el('dictation-hint-letter').textContent.trim(), el('dictation-hint-word').textContent.trim()],
+        [false, 'Hé một chữ cái', 'Hiện cả từ']);
+      key(el('dictation-hint-letter'));
+      el('dictation-hint-letter').click();
+      equal([el('dictation-hints').hidden, el('dictation-feedback').hidden, doc.activeElement === input], [true, true, true]);
+      input.value = 'Hello world';
+      input.dispatchEvent(new page.Event('input', { bubbles: true }));
+      key(input);
+      key(input, { repeat: true });
+      expect(el('dictation-status').textContent.includes('dấu chấm'), el('dictation-status').textContent);
+      for (const id of ['sidebar-note-save', 'cue-star-toggle']) {
+        expect(el('dictation-feedback').contains(el(id)) && doc.querySelectorAll('#' + id).length === 1, id);
+      }
+      equal([doc.activeElement === input, el('dictation-answer').hidden], [true, true]);
+      input.value = 'Hello world.';
+      input.dispatchEvent(new page.Event('input', { bubbles: true }));
+      key(input, { ctrlKey: true });
+      await waitFor(doc, () => el('learning-save-status').textContent === 'Đã lưu nháp');
+      const attempt = (await library.getVideo(VIDEO_A)).studyProgress.episodes[episodeId].dictation['cue-1'];
+      equal([attempt.attempts, attempt.value, attempt.checkedValue, attempt.firstResult.punctuationErrors], [1, 'Hello world.', 'Hello world', 1]);
+    });
+  }));
+
+test('V4: lỗi lưu nháp do đổi nguồn ở tab khác vẫn giữ chữ, báo lỗi và không ghi sang nguồn mới', () =>
+  withStudy(async ({ library, open }) => {
+    await library.upsertVideo(VIDEO_A);
+    await library.saveVideoSrt(VIDEO_A, parseSrt(makeSrt(['First sentence.'])));
+    const { activeEpisodeId: episodeId } = await library.saveEpisode(VIDEO_A, { title: 'V4', startCueId: 'cue-1', endCueId: 'cue-1' });
+    await library.saveStudyProgress(VIDEO_A, { mode: 'dictation', episodeId, srtVersion: 1, dictationCueId: 'cue-1' });
+    await open(async page => {
+      const doc = page.document, el = id => doc.getElementById(id);
+      await waitFor(doc, () => !el('learning-modes').hidden && el('player-embed').firstElementChild);
+      el('learning-drawer-toggle').click();
+      await library.saveVideoSrt(VIDEO_A, parseSrt(makeSrt(['Replacement.'])));
+      const input = el('learning-draft');
+      input.value = 'My original draft';
+      input.dispatchEvent(new page.Event('input', { bubbles: true }));
+      await waitFor(doc, () => el('learning-save-status').dataset.error === 'true');
+      equal([input.value, el('learning-save-status').hidden], ['My original draft', false]);
+      expect(!JSON.stringify((await library.getVideo(VIDEO_A)).studyProgress).includes('My original draft'), 'Wrote to replaced source');
+    });
+  }));
diff --git a/tests/m2b2_cases.js b/tests/m2b2_cases.js
index 5eb9c45..abb169f 100644
--- a/tests/m2b2_cases.js
+++ b/tests/m2b2_cases.js
@@ -291,6 +291,11 @@ test('Đợt 2b.2 UI & lưu trữ: nghe trước rồi điền, giãn/rút ngày
       emitPlayer(page, { event: 'infoDelivery', info: { currentTime: 3.6, duration: 10, playerState: 1, videoData: { video_id: VIDEO_A } } });
       equal([byId('review-listen-box').hidden, byId('dictation-input-wrap').hidden], [true, false]);

+      // V4: never carry the dictation draft or a stale hint into review.
+      equal([byId('learning-draft').value, byId('learning-enter-hint'), byId('dictation-hints').hidden], ['', null, true]);
+      byId('hint-toggle').click();
+      equal(byId('dictation-hints').hidden, false);
+      byId('hint-toggle').click();
       // Cue 1: independent pass (no hints) -> stage 1, 3 days (2026-12-16).
       const input = byId('learning-draft');
       input.value = 'Leave it alone.';
diff --git a/tests/m2b4_cases.js b/tests/m2b4_cases.js
index 67c5085..8c2e291 100644
--- a/tests/m2b4_cases.js
+++ b/tests/m2b4_cases.js
@@ -445,6 +445,10 @@ test('Đợt 2b.4 vá: revision chống ghi đè/xóa nhầm hai tab, khóa Note
       draft.value = 'My draft';
       draft.focus();
       draft.setSelectionRange(3, 5);
+      const menuDown = new page.MouseEvent('mousedown', { bubbles: true, cancelable: true });
+      byId('sidebar-more-toggle').dispatchEvent(menuDown);
+      byId('sidebar-more-toggle').click();
+      equal([menuDown.defaultPrevented, byId('sidebar-more-menu').hidden], [true, false]);
       const down = new page.MouseEvent('mousedown', { bubbles: true, cancelable: true });
       byId('sidebar-note-save').dispatchEvent(down);
       equal([down.defaultPrevented, doc.activeElement === draft, draft.selectionStart, draft.selectionEnd], [true, true, 3, 5]);
```
