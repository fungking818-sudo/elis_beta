# Elis · V2 · Nghe lại, luyện và trở về phim

**Chờ Claude review** · Nền `40a77b1` · Nhánh `codex/elis-study-ui-draft`. Đọc gói này và chỉ báo lỗi có đường tái hiện, tác động và cách kiểm tra. Phân biệt nhận định từ diff với kiểm thử đã chạy.

## Tiêu chí nghiệm thu

Trên phim đang xem, gọi cụm và bấm Nghe lại trong tối đa hai thao tác. Chỉ Luyện đoạn này phát có điểm dừng. Cụm thu phải trả vùng bấm cho YouTube. Lưu vị trí luôn nằm ngoài Thêm khi cụm hoặc ngăn mở, mỗi lúc chỉ có một nút dùng được. Nháp, tiến độ tuần tự, mốc ôn tạm và mốc lưu chủ động độc lập.

## Câu hỏi cần rà

1. Khi chuyển tập, quảng cáo, tua chậm hoặc bấm liên tiếp, còn đường nào phát hoặc lưu nhầm câu không?
2. Khi đổi chế độ hoặc rời menu vào iframe, có mất tiêu điểm, kẹt cụm hay thay iframe không? Kiểm thứ tự Tab và lối về phim tại 360×768.
3. Đối chiếu điều kiện của các ca thay đổi với hành vi mới. Có ca nào vô tình làm mất kiểm tra dữ liệu hoặc bấm lệnh thật không?

## Bằng chứng

**V2 trên nền `40a77b1`**. `public/study.html`, `public/study.css`, `public/theme.css`, `src/study.js`, `src/study/learning.js` và `src/study/frame-controls.js` dùng chung một cụm trên phim. Khi xem, ↺ phát tiếp từ đầu lời đang hiện, 🎧 dừng cuối bài, Lưu vị trí nằm ngoài Thêm. Trong ngăn luyện có Lưu vị trí và Về phim hoặc Về bài theo nơi xuất phát. Lệnh lưu khi xem đợi thời điểm hợp lệ, tránh quảng cáo và lúc chờ tua. Dùng lại iframe, bảng màu sáng/tối và nền tối trong toàn màn hình. Chưa triển khai V4, V3b, V5 hay gỡ API.

**Kiểm tra bản build 50 tệp**. Hai ca V2 thất bại trước vá vì thiếu ↺ và Lưu vị trí còn nằm trong Thêm. Sau vá đạt 26/26 ca liên quan. Hồi quy trên Chrome và Edge với máy phát mô phỏng đều đạt 275/275, thêm 2 ca so với V3a và 7 so với V0, không bỏ ca nào. Dùng `artifacts/local/verification/ui_checks_local.py all` với hạn 240 giây, kết nối HTTP nội bộ dùng lại được và tắt giới hạn chạy nền do bộ chạy 30 giây không đủ. Không sửa bộ chạy gốc. Cập nhật `tests/m0_cases.js` kiểm màu và tương phản trên popup và trang học. Các ca `m1_dot2`, `m2a`, `m2b3`, `m2b5` kiểm hành vi mới, đợi bản ghi thật thay cho 20 ms và đợi đóng giao dịch khi dọn kho thử. Không đổi giao dịch sản phẩm.

**Bố cục**. Kiểm thêm 6 ca 974, 5 ca 977, 3 ca 982 điều chỉnh theo vị trí lệnh mới và 4 ca 986. Fullscreen API thật với trình phát mô phỏng ở 1366×768, 360×768 và 844×390. Mỗi nút trong cụm 44×44 px. Kiểm điểm bấm, Tab và Shift+Tab, Esc trong trang, thu/mở ngăn giữ nháp, Enter và Về phim. Không chụp ảnh.

**Edge cài từ dist, hồ sơ thử riêng**. YouTube `M7lc1UVf-VE` với hai mốc SRT thử 0–6 và 6–12 giây. Nghe lại từ 2,332 giây đưa phim về 0,757 giây và vẫn phát. Luyện dừng cuối đoạn, Về phim phát tiếp tới 6,736 giây và vẫn toàn màn hình. Bấm từ Thêm vào iframe từng làm cụm kẹt sau 3,4 giây. Sau vá, khi kiểm ở 0,9 giây cụm đã thu, tiêu điểm còn trên iframe. Đã bấm CC và đổi tốc độ gốc sang 1,25×, Elis nhận đúng.

**Còn mở ở V2 — tua tay lúc phim đang dừng.** Thử kéo thanh YouTube từ 7,429 giây đến 286,890 giây. Trong hơn 6 giây dừng tiếp theo không ghi nhận thông báo vị trí mới từ iframe. Elis vẫn cho nghe lại ở mốc cũ. Khi bấm phát, Elis nhận đúng 286,890 giây và khóa ↺ vì nằm ngoài phụ đề mẫu. Lệnh tua do Elis khởi tạo có chờ xác nhận. Với tua tay trong iframe, tạm bấm phát để thấy phụ đề cập nhật trước khi nghe lại, luyện hoặc lưu. Chưa đổi trình phát hoặc quyền để xử lý trường hợp này.

**Chờ bạn dùng thử**. Chưa nghe đối chiếu câu thật, chưa đo trên màn cảm ứng vật lý hay chấm mức dễ tìm. Thử một đoạn phim quen, so số thao tác khi cụm đang ẩn, xác nhận nghe lại trúng đoạn và nháp còn khi gập/mở. Chưa chốt chuyển bước.

## Diff mã và kiểm thử

```diff
diff --git a/public/study.css b/public/study.css
index fe5408e..f432128 100644
--- a/public/study.css
+++ b/public/study.css
@@ -298,7 +298,6 @@ summary:focus-visible { outline: 3px solid var(--focus); outline-offset: 2px; }
   border-radius: 8px;
   background: var(--background-primary);
 }
-.watch-bar-group { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
 .watch-button {
   display: inline-flex;
   align-items: center;
@@ -884,28 +883,160 @@ summary:focus-visible { outline: 3px solid var(--focus); outline-offset: 2px; }
   border-radius: 0;
   background: #000;
 }
+/* Single watch row. Its empty bounds never intercept the embedded player. */
+.watch-bar {
+  justify-content: center;
+  gap: 6px;
+  padding: 5px;
+  border-radius: 14px;
+}
+.watch-action {
+  min-height: 44px;
+  border-radius: 10px;
+  font-weight: 600;
+  gap: 8px;
+}
+#watch-more-menu :is(.watch-button, #fullscreen-controls-toggle) {
+  justify-content: start;
+  text-align: left;
+  min-height: 40px;
+  padding: 6px 10px;
+}
+#watch-more-menu { min-width: min(230px, calc(100vw - 24px)); }
+#learning-fullscreen, #sidebar-save-position { min-width: 44px; min-height: 44px; }
+#cue-flags .sidebar-compact-btn { gap: 4px; min-height: 44px; }
+#practice-return { min-height: 36px; padding: 4px 10px; }
+#learning-sidebar { container-type: inline-size; }
+@container (max-width: 275px) {
+  #cue-flags .sidebar-compact-btn span { display: none; }
+  #cue-flags .sidebar-compact-btn { width: 44px; padding: 0; }
+  #sidebar-more-toggle::before { content: '⋯'; font-size: 1.2rem; }
+  #cue-flags { flex-wrap: wrap; }
+}
+@media (max-width: 620px) {
+  #watch-bar .watch-action { padding-inline: 9px; }
+  #watch-bar .watch-action:not(#practice-here) span { display: none; }
+}
 #study-workspace:fullscreen #watch-bar {
   grid-area: 1 / 1 / 2 / 2;
   position: absolute;
-  z-index: 4;
-  inset: 96px 12px auto 12px;
+  z-index: 5;
+  inset: 46px 0 auto;
   width: fit-content;
-  max-width: calc(100% - 24px);
+  flex-wrap: nowrap;
+  gap: 3px;
   margin: 0 auto;
-  padding: 6px 10px;
-  border: 1px solid var(--card-border);
-  border-radius: 10px;
-  background: var(--background-secondary);
-  box-shadow: 0 8px 20px #0006;
+  padding: 5px;
+  border: 1px solid #ffffff38;
+  border-radius: 16px;
+  background: rgb(17 24 39 / 95%);
+  box-shadow: 0 8px 22px #0005;
   opacity: 0;
   pointer-events: none;
-  transform: translateY(-6px);
+  transform: translateY(-5px);
   transition: opacity 150ms ease, transform 150ms ease;
 }
 #study-workspace:fullscreen #watch-bar[data-fs-open="true"] {
   opacity: 1;
   pointer-events: auto;
-  transform: translateY(0);
+  transform: none;
+}
+#study-workspace:fullscreen #watch-bar :is(.watch-action, .frame-icon-button) {
+  width: 44px;
+  height: 44px;
+  padding: 0;
+  border-radius: 11px;
+}
+#study-workspace:fullscreen #watch-bar :is(.watch-action, .frame-icon-button):not(.primary) {
+  color: #f8fafc;
+  background: transparent;
+  border-color: transparent;
+  box-shadow: none;
+}
+#study-workspace:fullscreen #watch-bar :is(.watch-action, .frame-icon-button):is(:hover,:focus-visible):not(:disabled) {
+  color: #fff;
+  background: #345ca7;
+}
+#study-workspace:fullscreen #watch-bar .watch-action span { display: none; }
+#study-workspace:fullscreen #watch-bar :is(.watch-action, .frame-icon-button):focus-visible::after {
+  content: attr(aria-label);
+  position: absolute;
+  top: calc(100% + 6px);
+  width: max-content;
+  padding: 6px 9px;
+  font-size: .85rem;
+  border-radius: 6px;
+  color: white;
+  background: #111827;
+  pointer-events: none;
+}
+#study-workspace:fullscreen .frame-actions-handle {
+  min-height: 44px;
+  width: 68px;
+  border: 0;
+  opacity: 1;
+  background: none;
+  box-shadow: none;
+}
+#study-workspace:fullscreen .frame-actions-pill {
+  width: 42px;
+  height: 5px;
+  box-shadow: 0 0 0 1px #10182899, 0 2px 6px #0008;
+  opacity: .65;
+}
+#study-workspace:fullscreen .frame-actions-handle:is(:focus-visible, :hover) .frame-actions-pill {
+  opacity: 1;
+}
+#study-workspace:fullscreen .learning-frame-actions:not(:has(button)) { display: none; }
+#study-workspace:fullscreen :is(#saved-position-status, #note-quick-status) {
+  position: absolute;
+  z-index: 4;
+  inset: 110px auto auto 12px;
+  max-width: calc(100% - 24px);
+  color: #fff;
+  background: #111827ef;
+  border-radius: 8px;
+  padding: 6px 10px;
+  pointer-events: none;
+}
+#study-workspace:fullscreen #note-quick-status { top: 158px; }
+#study-workspace:fullscreen #watch-bar:not([hidden])[data-fs-open="false"] ~ :is(#saved-position-status, #note-quick-status) {
+  visibility: hidden;
+}
+@media (max-width: 740px) {
+  .workspace:not(:fullscreen) #player:has(#learning-drawer-toggle[aria-expanded="true"]) {
+    aspect-ratio: auto;
+    grid-template-rows: auto auto;
+  }
+  .workspace:not(:fullscreen) #player:has(#learning-drawer-toggle[aria-expanded="true"]) #player-embed {
+    height: auto;
+    aspect-ratio: 16 / 9;
+    min-height: 180px;
+  }
+  .workspace:not(:fullscreen) #learning-drawer:has(#learning-drawer-toggle[aria-expanded="true"]) {
+    position: static;
+    width: 100%;
+    margin-top: 8px;
+  }
+  .workspace:not(:fullscreen) #learning-sidebar {
+    width: 100%;
+    max-height: max(310px, 55vh);
+    padding: 10px;
+    border-radius: 12px;
+  }
+  .workspace:not(:fullscreen) #learning-drawer-resize { display: none; }
+}
+@media (max-width: 740px) and (orientation: portrait) {
+  #study-workspace:fullscreen #player:has(#learning-drawer-toggle[aria-expanded="true"]) {
+    grid-template-rows: minmax(0, 1fr) minmax(0, 55%);
+  }
+  #study-workspace:fullscreen #learning-drawer:has(#learning-drawer-toggle[aria-expanded="true"]) {
+    position: static;
+    width: 100%;
+    height: 100%;
+  }
+  #study-workspace:fullscreen #learning-sidebar { width: 100%; }
+  #study-workspace:fullscreen #learning-drawer-resize { display: none; }
 }
 #study-workspace:fullscreen #watch-seek-status {
   grid-area: 1 / 1 / 2 / 2;
diff --git a/public/study.html b/public/study.html
index efcbdc8..6681843 100644
--- a/public/study.html
+++ b/public/study.html
@@ -144,7 +144,7 @@
       <section class="card video-card" aria-label="Video YouTube">
         <div id="learning-frame-dock" class="learning-frame-dock" data-available="false" data-open="false">
           <div class="frame-dock-bar">
-            <button id="frame-actions-handle" class="frame-actions-handle" type="button" disabled hidden aria-label="Điều khiển khung video" aria-expanded="false" aria-controls="learning-frame-actions" title="Mở Tùy chọn học">
+            <button id="frame-actions-handle" class="frame-actions-handle" type="button" disabled hidden aria-label="Điều khiển khung video" aria-expanded="false" aria-controls="watch-bar learning-frame-actions" title="Hiện điều khiển học">
               <span class="frame-actions-pill" aria-hidden="true"></span>
             </button>
             <button id="learning-fullscreen" class="frame-icon-button" type="button" disabled aria-label="Toàn màn hình học" title="Toàn màn hình học" data-fullscreen-state="off">
@@ -179,13 +179,14 @@
                 aria-valuemin="240" aria-valuemax="480" aria-valuenow="320"></div>
               <div class="learning-sidebar-header">
                 <h2 id="learning-heading">Nghe chép</h2>
+                <button id="practice-return" type="button">Về phim</button>
                 <div id="cue-flags" class="row cue-flags" role="group" aria-label="Đánh dấu và thao tác phụ" hidden>
+                  <button id="sidebar-save-position" class="sidebar-compact-btn" type="button" title="Lưu vị trí" aria-label="Lưu vị trí"><svg class="ui-icon" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.9" aria-hidden="true"><path d="M6 4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v17l-6-4-6 4z"/></svg><span>Lưu vị trí</span></button>
                   <button id="cue-star-toggle" class="sidebar-compact-btn" type="button" aria-pressed="false" aria-label="Ưu tiên ôn" title="Ưu tiên ôn">☆</button>
-                  <button id="sidebar-note-save" class="sidebar-compact-btn" type="button" disabled aria-label="Ghi dấu câu đang luyện vào Sổ Note" title="Ghi dấu câu đang luyện vào Sổ Note">📌 Note</button>
+                  <button id="sidebar-note-save" class="sidebar-compact-btn" type="button" disabled aria-label="Ghi chú câu này" title="Ghi chú câu này">📌<span>Note</span></button>
                   <div class="popover-wrap sidebar-more-wrap">
-                    <button id="sidebar-more-toggle" class="sidebar-compact-btn" type="button" aria-haspopup="true" aria-expanded="false" aria-controls="sidebar-more-menu" title="Thao tác phụ">Thêm ▾</button>
+                    <button id="sidebar-more-toggle" class="sidebar-compact-btn" type="button" aria-haspopup="true" aria-expanded="false" aria-controls="sidebar-more-menu" title="Thao tác phụ" aria-label="Thêm"><span>Thêm</span> ▾</button>
                     <div id="sidebar-more-menu" class="popover-menu sidebar-more-menu" role="group" aria-label="Thao tác phụ cho đoạn đang luyện" hidden>
-                      <button id="sidebar-save-position" class="popover-item" type="button" title="Lưu vị trí câu này để mở lại">Lưu vị trí</button>
                       <button id="cue-suspect-toggle" class="popover-item" type="button" aria-pressed="false" title="Tách câu nghi sai phụ đề khỏi hàng ôn thường">Tạm bỏ khỏi ôn vì nghi sai phụ đề</button>
                       <button id="learning-redo" class="popover-item popover-item-danger" type="button" title="Xóa bài làm của đoạn này">Xóa bài làm đoạn này</button>
                     </div>
@@ -332,40 +333,39 @@
           </div>
         </div>
         <div id="watch-bar" class="watch-bar" role="toolbar" aria-label="Điều khiển khi xem" hidden>
-          <div class="watch-bar-group">
-            <button id="toggle-bilingual" class="watch-button watch-icon-button" type="button" aria-pressed="false" aria-label="Bật phụ đề song ngữ (Anh trên, Việt dưới)" title="Bật phụ đề song ngữ (Anh trên, Việt dưới)">
-              <svg class="ui-icon" viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
-                <rect x="2.5" y="3.5" width="15" height="13" rx="2.5"/>
-                <path d="M5.5 8.5h9"/>
-                <path d="M5.5 12h6.5"/>
-              </svg>
-              <span>Song ngữ</span>
-            </button>
-            <button id="toggle-caption-visibility" class="watch-button watch-icon-button" type="button" aria-label="Ẩn chữ phụ đề Elis" title="Tạm ẩn phụ đề Elis (giữ nguyên cài đặt đã lưu)">
-              <svg class="ui-icon icon-caption-visible" viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
-                <path d="M2 10s3.2-5 8-5 8 5 8 5-3.2 5-8 5-8-5-8-5Z"/>
-                <circle cx="10" cy="10" r="2.2"/>
-              </svg>
-              <svg class="ui-icon icon-caption-hidden" viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" hidden>
-                <path d="M3 3l14 14"/>
-                <path d="M10.6 5.1A8.4 8.4 0 0 1 18 10s-1.5 2.4-4 3.8"/>
-                <path d="M6.4 6.5C3.8 7.9 2 10 2 10s3.2 5 8 5c1.1 0 2.1-.2 3-.6"/>
-              </svg>
-              <span id="toggle-caption-visibility-label">Ẩn chữ</span>
-            </button>
-          </div>
-          <div class="watch-bar-group">
-            <button id="note-quick-save" class="watch-button" type="button" disabled aria-label="Ghi dấu câu đang phát vào Sổ Note" title="Ghi dấu câu đang phát vào Sổ Note">📌 Note</button>
-            <div class="popover-wrap watch-more-wrap">
-              <button id="watch-more-toggle" class="watch-button" type="button" aria-haspopup="true" aria-expanded="false" aria-controls="watch-more-menu" title="Thêm thao tác">Thêm ▾</button>
-              <div id="watch-more-menu" class="popover-menu watch-more-menu" role="group" aria-label="Thao tác bổ sung khi xem" hidden>
-                <button id="notes-open" class="popover-item" type="button" title="Mở Sổ Note">Sổ Note</button>
-                <button id="save-position" class="popover-item" type="button" title="Lưu tập và câu đang xem để mở lại">Lưu vị trí</button>
-                <button id="restore-position" class="popover-item" type="button" hidden>Mở vị trí đã lưu</button>
-                <button id="retell-open" class="popover-item" type="button" disabled title="Kể lại nội dung tập bằng tiếng Anh">Kể lại</button>
-              </div>
+          <button id="watch-replay" class="watch-button watch-action" type="button" aria-label="Nghe lại" title="Nghe lại" disabled><svg class="ui-icon" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.9" aria-hidden="true"><path d="M3 11a9 9 0 1 1 2.5 7M3 5v6h6"/></svg><span>Nghe lại</span></button>
+          <button id="practice-here" class="watch-button watch-action primary" type="button" aria-label="Luyện đoạn này" title="Luyện đoạn này" disabled><svg class="ui-icon" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.9" aria-hidden="true"><path d="M3 15v-3a9 9 0 0 1 18 0v3"/><rect x="3" y="12" width="5" height="9" rx="2"/><rect x="16" y="12" width="5" height="9" rx="2"/></svg><span>Luyện đoạn này</span></button>
+          <button id="save-position" class="watch-button watch-action" type="button" aria-label="Lưu vị trí" title="Lưu vị trí"><svg class="ui-icon" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.9" aria-hidden="true"><path d="M6 4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v17l-6-4-6 4z"/></svg><span>Lưu vị trí</span></button>
+          <div class="popover-wrap watch-more-wrap">
+            <button id="watch-more-toggle" class="watch-button watch-action" type="button" aria-label="Thêm" title="Thêm" aria-haspopup="true" aria-expanded="false" aria-controls="watch-more-menu"><svg class="ui-icon" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.9" aria-hidden="true"><circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/></svg><span>Thêm</span></button>
+            <div id="watch-more-menu" class="popover-menu watch-more-menu" role="group" aria-label="Thao tác bổ sung khi xem" hidden>
+                <button id="toggle-bilingual" class="watch-button watch-icon-button" type="button" aria-pressed="false" aria-label="Bật phụ đề song ngữ (Anh trên, Việt dưới)" title="Bật phụ đề song ngữ (Anh trên, Việt dưới)">
+                  <svg class="ui-icon" viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
+                    <rect x="2.5" y="3.5" width="15" height="13" rx="2.5"/>
+                    <path d="M5.5 8.5h9"/>
+                    <path d="M5.5 12h6.5"/>
+                  </svg>
+                  <span>Song ngữ</span>
+                </button>
+                <button id="toggle-caption-visibility" class="watch-button watch-icon-button" type="button" aria-label="Ẩn chữ phụ đề Elis" title="Tạm ẩn phụ đề Elis (giữ nguyên cài đặt đã lưu)">
+                  <svg class="ui-icon icon-caption-visible" viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
+                    <path d="M2 10s3.2-5 8-5 8 5 8 5-3.2 5-8 5-8-5-8-5Z"/>
+                    <circle cx="10" cy="10" r="2.2"/>
+                  </svg>
+                  <svg class="ui-icon icon-caption-hidden" viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" hidden>
+                    <path d="M3 3l14 14"/>
+                    <path d="M10.6 5.1A8.4 8.4 0 0 1 18 10s-1.5 2.4-4 3.8"/>
+                    <path d="M6.4 6.5C3.8 7.9 2 10 2 10s3.2 5 8 5c1.1 0 2.1-.2 3-.6"/>
+                  </svg>
+                  <span id="toggle-caption-visibility-label">Ẩn chữ</span>
+                </button>
+              <button id="note-quick-save" class="popover-item" type="button" disabled>Ghi chú câu này</button>
+              <button id="notes-open" class="popover-item" type="button">Sổ ghi chú</button>
+              <button id="restore-position" class="popover-item" type="button" hidden>Mở vị trí đã lưu</button>
+              <button id="watch-continue" class="popover-item" type="button">Tiếp tục bài dở</button>
+              <button id="watch-review" class="popover-item" type="button">Ôn hôm nay</button>
+              <button id="retell-open" class="popover-item" type="button" disabled title="Kể lại nội dung tập bằng tiếng Anh">Kể lại</button>
             </div>
-            <button id="practice-here" class="watch-button primary" type="button" disabled>Luyện đoạn này</button>
           </div>
         </div>
         <div id="watch-seek-status" class="watch-seek-status row" role="status" hidden>
diff --git a/public/theme.css b/public/theme.css
index c8a337f..4106798 100644
--- a/public/theme.css
+++ b/public/theme.css
@@ -1,35 +1,36 @@
 :root {
-  color-scheme: light dark;
-  --background-primary: #FAF9F6;
-  --background-secondary: #EDEEEA;
-  --text-primary: #1F2933;
-  --text-secondary: #5B6470;
-  --action-primary: #2F6FED;
-  --action-text: #FFFFFF;
-  --focus: #2F6FED;
-  --status-success: #0F8C7F;
-  --status-warning: #C46A2B;
-  --status-error: #B3261E;
-  --control-border: #7E8893;
+  color-scheme: dark;
+  --background-primary: #11151C;
+  --background-secondary: #1B222D;
+  --text-primary: #F1F5F9;
+  --text-secondary: #B6C2D3;
+  --action-primary: #93B9FF;
+  --action-text: #101827;
+  --focus: var(--action-primary);
+  --status-success: #86EFAC;
+  --status-warning: #FCD34D;
+  --status-error: #FDA4AF;
+  --control-border: #78818C;
   --card-border: color-mix(in srgb, var(--text-secondary) 27%, transparent);
   color: var(--text-primary);
   background: var(--background-primary);
   font: 16px/1.5 system-ui, "Segoe UI", sans-serif;
 }

-@media (prefers-color-scheme: dark) {
-  :root {
-    --background-primary: #1E1F23;
-    --background-secondary: #27282D;
-    --text-primary: #E4E6E8;
-    --text-secondary: #A6ADB4;
-    --action-primary: #7FA6F5;
-    --action-text: #1E1F23;
-    --focus: #7FA6F5;
-    --status-success: #57C7B2;
-    --status-warning: #E8A468;
-    --status-error: #F08A7E;
-    --control-border: #78818C;
+/* Keep controls dark against the movie, including on light desktops. */
+@media (prefers-color-scheme: light) {
+  :root:not(:has(#study-workspace:fullscreen)) {
+    color-scheme: light;
+    --background-primary: #F6F8FB;
+    --background-secondary: #FFFFFF;
+    --text-primary: #172033;
+    --text-secondary: #475569;
+    --action-primary: #1D4ED8;
+    --action-text: #FFFFFF;
+    --status-success: #166534;
+    --status-warning: #92400E;
+    --status-error: #B91C1C;
+    --control-border: #7E8893;
   }
 }

diff --git a/src/study.js b/src/study.js
index 083739f..2fc3a95 100644
--- a/src/study.js
+++ b/src/study.js
@@ -225,6 +225,25 @@ function renderTransport() {
   write('transport-state', stateLabels.get(player.playerState ?? NaN) ?? '—');
 }

+// Reuse the controls and their listeners. The player itself never changes parent.
+function placeWatchActions() {
+  const bar = element('watch-bar');
+  const fullscreen = document.fullscreenElement === studyWorkspace;
+  const watching = fullscreen && !bar.hidden;
+  // Keep Tab from entering the cross-origin player between the handle and its actions.
+  const next = element(fullscreen ? 'player' : 'watch-seek-status');
+  if (bar.nextElementSibling !== next) next.before(bar);
+  const exitHost = watching ? bar : element('learning-frame-dock').querySelector('.frame-dock-bar');
+  const optionsHost = element(watching ? 'watch-more-menu' : 'learning-frame-actions');
+  if (learningFullscreen.parentElement !== exitHost) exitHost.append(learningFullscreen);
+  if (fullscreenControlsToggle.parentElement !== optionsHost) optionsHost.append(fullscreenControlsToggle);
+}
+
+function focusStudyOptions() {
+  const button = element('watch-bar').hidden ? fullscreenControlsToggle : element('watch-more-toggle');
+  button.focus({ preventScroll: true });
+}
+
 function syncLearningFullscreen() {
   const active = document.fullscreenElement === studyWorkspace;
   const label = active ? 'Thoát toàn màn hình' : 'Toàn màn hình học';
@@ -238,9 +257,13 @@ function syncLearningFullscreen() {
   learningFullscreen.disabled = !active && (!document.fullscreenEnabled || !player.ready);
   frameControls.setAvailable(active || !learningFullscreen.disabled, { actions: active });
   if (fullscreenControlsToggle.hidden === active) {
+    const more = element('watch-more-toggle');
+    if (more.getAttribute('aria-expanded') === 'true') more.click();
     fullscreenControlsToggle.hidden = !active;
     setFullscreenControlsOpen(false);
+    placeWatchActions();
     frameControls.reset();
+    if (active) frameControls.show();
   }
 }

@@ -251,6 +274,10 @@ function setFullscreenControlsOpen(open) {
 }

 document.addEventListener('fullscreenchange', syncLearningFullscreen);
+element('watch-bar').addEventListener('watchvisibilitychange', () => {
+  placeWatchActions();
+  frameControls.reset();
+});
 fullscreenControlsToggle.addEventListener('click', () => {
   const open = videoControls.hidden;
   setFullscreenControlsOpen(open);
@@ -264,7 +291,7 @@ videoControls.addEventListener('click', (event) => {
   if (fullscreenControlsToggle.hidden || !(event.target instanceof Element)
     || !event.target.closest('#learning-modes button:not(:disabled)')) return;
   setFullscreenControlsOpen(false);
-  fullscreenControlsToggle.focus({ preventScroll: true });
+  focusStudyOptions();
 });
 learningFullscreen.addEventListener('click', async () => {
   showInlineError('learning-fullscreen-error', '');
@@ -283,7 +310,7 @@ studyWorkspace.addEventListener('keydown', (event) => {
     if (videoControls.hidden) learningFullscreen.click();
     else {
       setFullscreenControlsOpen(false);
-      fullscreenControlsToggle.focus({ preventScroll: true });
+      focusStudyOptions();
     }
   }
 });
diff --git a/src/study/frame-controls.js b/src/study/frame-controls.js
index 17f2812..4eb1cc4 100644
--- a/src/study/frame-controls.js
+++ b/src/study/frame-controls.js
@@ -94,7 +94,7 @@ export function createFrameControls({

   function scheduleHide(delay) {
     clearTimer();
-    if (destroyed || !available || !hasActions || !open || pinned || keyboardActive || hoveringActions || isWatchSubmenuOpen()) return;
+    if (destroyed || !available || !hasActions || !open || pinned || keyboardActive || hoveringActions) return;
     if (!win) return;
     hideTimer = win.setTimeout(() => {
       hideTimer = null;
@@ -269,10 +269,8 @@ export function createFrameControls({
     keyboardActive = false;
     hoveringActions = false;
     pointerInside = false;
-    queueMicrotask(() => {
-      if (destroyed || pinned || keyboardActive || hoveringActions || isWatchSubmenuOpen()) return;
-      if (open) scheduleHide(safeLeaveDelay);
-    });
+    // The popover may close in a later blur listener. Check it when the timer fires.
+    scheduleHide(safeLeaveDelay);
   }

   /** @param {PointerEvent} event */
@@ -343,6 +341,7 @@ export function createFrameControls({
   return {
     setAvailable,
     setPinned,
+    show,
     reset,
     destroy() {
       destroyed = true;
diff --git a/src/study/learning.js b/src/study/learning.js
index 88dc374..79a4f4f 100644
--- a/src/study/learning.js
+++ b/src/study/learning.js
@@ -124,6 +124,10 @@ export function createLearningView({
   const watchMoreToggle = byId('watch-more-toggle');
   const watchMoreMenuEl = byId('watch-more-menu');
   const practiceHereButton = byId('practice-here');
+  const watchReplay = byId('watch-replay');
+  const practiceReturn = byId('practice-return');
+  const watchReview = byId('watch-review');
+  const watchContinue = byId('watch-continue');
   const savePositionButton = byId('save-position');
   const restorePositionButton = byId('restore-position');
   const savedPositionStatus = byId('saved-position-status');
@@ -1963,7 +1967,10 @@ export function createLearningView({
       const stale = hasPos && (!video?.srt || savedPosition.srtVersion !== video.srt.version);
       restorePositionButton.disabled = !hasPos || (!stale && (!player.ready || player.isAd === true));
     }
-    if (savePositionButton) savePositionButton.disabled = !episode || !cues.length;
+    if (savePositionButton) {
+      savePositionButton.disabled = !episode || !cues.length || mode !== 'understand'
+        || !canShowVideo || player.isAd || seekPending || currentMs === null;
+    }
     if (sidebarSavePositionButton) sidebarSavePositionButton.disabled = !episode || !selected;
   }

@@ -2221,7 +2228,10 @@ export function createLearningView({

   function renderWatchBar() {
     const watching = mode === 'understand' && cues.length > 0;
-    watchBar.hidden = !watching;
+    if (watchBar.hidden === watching) {
+      watchBar.hidden = !watching;
+      watchBar.dispatchEvent(new document.defaultView.Event('watchvisibilitychange'));
+    }
     const showTimeout = watching && seekPending && seekTimedOut;
     if (watchSeekStatus) {
       watchSeekStatus.hidden = !showTimeout;
@@ -2232,6 +2242,7 @@ export function createLearningView({
     practiceHereButton.disabled = !isPracticeHereAvailable({
       mode, cues, playing, canShowVideo: canShowVideo && player.ready, isAd: player.isAd, seekPending, spokenSet: spokenSourceSet,
     });
+    watchReplay.disabled = practiceHereButton.disabled;
     if (retellOpenButton) retellOpenButton.disabled = !watching;
     renderSavedPositionControls();
     renderNoteButtons();
@@ -2255,6 +2266,9 @@ export function createLearningView({
     if (reviewButton) {
       const snap = refreshReviewSnapshot();
       const count = snap.queue.length;
+      watchReview.hidden = !count && !snap.suspectCues.length;
+      watchReview.textContent = count ? `Ôn hôm nay · ${count} câu` : 'Xem câu nghi sai';
+      watchContinue.textContent = dictationPositions.has(scope) ? 'Tiếp tục bài dở' : 'Nghe chép theo thứ tự';
       const state = count === 0 ? 'done' : mode === 'review' ? 'active' : 'missing';
       reviewButton.dataset.taskState = state;
       reviewButton.querySelector('.task-state').textContent = count > 0 ? `${count} câu` : 'Đã xong';
@@ -2270,6 +2284,7 @@ export function createLearningView({
     const reviewing = mode === 'review';
     const practicing = dictating || reviewing;
     workspace.dataset.learningMode = cues.length ? mode : 'prepare';
+    practiceReturn.textContent = reviewing && reviewOrigin?.cueId ? 'Về bài' : 'Về phim';
     modes.hidden = !cues.length;
     drawer.setAvailable(practicing && cues.length > 0);
     sidebarHeading.textContent = reviewing ? 'Ôn tập' : 'Nghe chép';
@@ -3111,6 +3126,28 @@ export function createLearningView({
     }
   });
   practiceHereButton.addEventListener('click', practiceHere);
+  watchReplay.addEventListener('click', () => {
+    if (watchReplay.disabled || !playing || currentMs === null || mode !== 'understand') return;
+    const target = playing.startMs;
+    // Seek and continue normally. A bounded range would stop the film after this line.
+    if (!player.playSegment(target / 1000)) return;
+    watchOffsetFloorMs = target;
+    renderedTime = undefined;
+    if (target !== currentMs) armSeek(currentMs, target);
+    else showCaption();
+  });
+  watchContinue.addEventListener('click', () => {
+    modeButtons.get('dictation').click();
+    drawer.setOpen(true);
+    input.focus({ preventScroll: true });
+  });
+  watchReview.addEventListener('click', () => modeButtons.get('review').click());
+  practiceReturn.addEventListener('click', () => {
+    const backToExercise = mode === 'review' && reviewOrigin?.cueId;
+    modeButtons.get(backToExercise ? 'dictation' : 'understand').click();
+    if (backToExercise) input.focus({ preventScroll: true });
+    else (document.fullscreenElement ? byId('frame-actions-handle') : watchMoreToggle).focus({ preventScroll: true });
+  });
   function restoreDraftAfterSpeed() {
     const selection = draftSelectionForSpeedPointer;
     draftSelectionForSpeedPointer = null;
diff --git a/tests/m0_cases.js b/tests/m0_cases.js
index 15fde36..dffa703 100644
--- a/tests/m0_cases.js
+++ b/tests/m0_cases.js
@@ -1089,10 +1089,10 @@ test('Theme: popup fits a 360px viewport with a YouTube link over 200 characters
 });

 const PALETTES = {
-  light: ['#FAF9F6', '#EDEEEA', '#1F2933', '#5B6470', '#2F6FED', '#FFFFFF',
-    '#2F6FED', '#0F8C7F', '#C46A2B', '#B3261E'],
-  dark: ['#1E1F23', '#27282D', '#E4E6E8', '#A6ADB4', '#7FA6F5', '#1E1F23',
-    '#7FA6F5', '#57C7B2', '#E8A468', '#F08A7E'],
+  light: ['#F6F8FB', '#FFFFFF', '#172033', '#475569', '#1D4ED8', '#FFFFFF',
+    '#1D4ED8', '#166534', '#92400E', '#B91C1C'],
+  dark: ['#11151C', '#1B222D', '#F1F5F9', '#B6C2D3', '#93B9FF', '#101827',
+    '#93B9FF', '#86EFAC', '#FCD34D', '#FDA4AF'],
 };
 const THEME_TOKENS = ['background-primary', 'background-secondary', 'text-primary', 'text-secondary',
   'action-primary', 'action-text', 'focus', 'status-success', 'status-warning', 'status-error'];
@@ -1110,10 +1110,10 @@ function relativeLuminance(color) {
   return rgb[0] * 0.2126 + rgb[1] * 0.7152 + rgb[2] * 0.0722;
 }

-function checkContrast(foreground, background) {
+function checkContrast(foreground, background, minimum = 4.5) {
   const values = [relativeLuminance(foreground), relativeLuminance(background)];
   const ratio = (Math.max(...values) + 0.05) / (Math.min(...values) + 0.05);
-  if (ratio < 4.5) throw new Error(`Expected contrast ≥ 4.5:1 for ${foreground} on ${background}, got ${ratio}`);
+  if (ratio < minimum) throw new Error(`Expected contrast ≥ ${minimum}:1 for ${foreground} on ${background}, got ${ratio}`);
 }

 function visibleBackground(page, element) {
@@ -1146,6 +1146,10 @@ function checkTheme(page, scheme, hex) {
   const focusStyle = page.getComputedStyle(input);
   equal(input.matches(':focus-visible'), true);
   equal(focusStyle.outlineColor, rgb(hex[6]));
+  checkContrast(focusStyle.outlineColor, visibleBackground(page, input.parentElement), 3);
+  for (const text of [hex[2], hex[3], hex[7], hex[8], hex[9]]) {
+    for (const surface of hex.slice(0, 2)) checkContrast(rgb(text), rgb(surface));
+  }

   const error = document.getElementById('link-error') ?? document.getElementById('player-error');
   document.getElementById('player-error-box')?.removeAttribute('hidden');
diff --git a/tests/m1_dot2_cases.js b/tests/m1_dot2_cases.js
index c6e71df..a32e4af 100644
--- a/tests/m1_dot2_cases.js
+++ b/tests/m1_dot2_cases.js
@@ -345,7 +345,7 @@ test('Study corrections: switching watch and dictation in fullscreen keeps capti
       controlsToggle.click();
       equal([controlsToggle.getAttribute('aria-expanded'), controls.hidden], ['true', false]);
       byId('mode-understand').click();
-      expect(controls.hidden && doc.activeElement === controlsToggle, 'Selecting a task must close the fullscreen controls and return focus');
+      expect(controls.hidden && doc.activeElement === byId('watch-more-toggle'), 'Return focus to the visible watch row after choosing a task');
       controlsToggle.click();
       byId('mode-dictation').click();
       const replay = byId('learning-replay');
@@ -3096,8 +3096,9 @@ test('Đợt 1 Luồng gọn: queued dictation save keeps video A ID and episode
       // Switch to video B while write #1 is still holding the queue!
       learning.setContext(videoB, epB, videoB.srt.cues);
       releaseFirst();
-      await Promise.all(pendingWrites);
-      await new Promise(resolve => setTimeout(resolve, 20));
+      // The queue starts the next write only after the preceding transaction commits.
+      await waitForDictationSaved(library, VIDEO, saved =>
+        saved.studyProgress?.episodes?.[epA.id]?.dictation?.['cue-1']?.checkedValue === 'Alpha first line.');
       await Promise.all(pendingWrites);

       expect(calls.length >= 3, `Expected at least 3 queued saves, got ${calls.length}`);
diff --git a/tests/m2a_cases.js b/tests/m2a_cases.js
index 71b0076..659f8c5 100644
--- a/tests/m2a_cases.js
+++ b/tests/m2a_cases.js
@@ -199,6 +199,83 @@ test('Đợt 2a.2: ±5s seek clamps to video bounds, bilingual toggle persists i
     }
   }));

+test('V2: replay the confirmed line and keep watching, without creating practice data', () =>
+  withStudy(async ({ library, open, emitPlayer, commands }) => {
+    for (const fileName of ['movie.srt', YOUTUBE_TRANSCRIPT_LABEL]) {
+      await library.upsertVideo(VIDEO_A);
+      const video = await library.saveVideoSrt(VIDEO_A, parseSrt(makeSrt(['First.', '[Music]', 'Last.'])), { fileName });
+      if (!video.episodes.length) await library.saveEpisode(VIDEO_A, { title: 'Replay', startCueId: 'cue-1', endCueId: 'cue-3' });
+      await library.saveStudyProgress(VIDEO_A, { mode: 'understand' });
+      const before = await library.getVideo(VIDEO_A);
+      await open(async page => {
+        const el = id => page.document.getElementById(id);
+        await waitFor(page.document, () => !el('watch-bar').hidden && el('player-embed').firstElementChild);
+        const replay = el('watch-replay');
+        expect(replay && replay.disabled, 'Replay must be present and initially locked');
+        emitPlayer(page, { event: 'onReady' });
+        const time = (currentTime, playerState = 1, isAd = false, video_id = VIDEO_A) =>
+          emitPlayer(page, { event: 'infoDelivery', info: { videoData: { video_id }, currentTime, duration: 20, playerState, isAd } });
+        time(2.9, 2);
+        equal(replay.disabled, false);
+        const start = commands.length;
+        replay.click();
+        replay.click();
+        equal(commands.slice(start).map(c => c.func), ['seekTo', 'playVideo']);
+        equal(commands[start].args, [2, true]);
+        equal([replay.disabled, el('practice-here').disabled, el('save-position').disabled], [true, true, true]);
+        time(2.1);
+        equal(replay.disabled, false);
+        time(3.8);
+        equal([replay.disabled, el('learning-sidebar').hidden], [true, true]);
+        equal(commands.slice(start).some(c => c.func === 'pauseVideo'), false);
+        time(4.6);
+        equal(replay.disabled, true);
+        time(6.5, 1, true);
+        equal([replay.disabled, el('save-position').disabled], [true, true]);
+        time(6.9);
+        equal(replay.disabled, false);
+        replay.click();
+        equal(commands.filter(c => c.func === 'seekTo').at(-1).args, [6, true]);
+        time(6.1);
+        time(7.5, 0);
+        equal([replay.disabled, el('watch-bar').hidden], [true, false]);
+        // Another video invalidates the player until it is reopened.
+        time(6.5, 1, false, VIDEO_B);
+        equal([replay.disabled, el('save-position').disabled], [true, true]);
+      });
+      const after = await library.getVideo(VIDEO_A);
+      equal([after.studyProgress, after.notes], [before.studyProgress, before.notes]);
+    }
+  }));
+
+test('V2: bookmark stays direct in both modes and back returns to the same film frame', () =>
+  withStudy(async ({ library, open, emitPlayer }) => {
+    await library.upsertVideo(VIDEO_A);
+    await library.saveVideoSrt(VIDEO_A, parseSrt(makeSrt(['Hello.', 'Bye.'])));
+    await library.saveEpisode(VIDEO_A, { title: 'Study', startCueId: 'cue-1', endCueId: 'cue-2' });
+    await library.saveStudyProgress(VIDEO_A, { mode: 'understand' });
+    await open(async page => {
+      const el = id => page.document.getElementById(id);
+      await waitFor(page.document, () => !el('watch-bar').hidden && el('player-embed').firstElementChild);
+      const original = el('player-embed').firstElementChild;
+      emitPlayer(page, { event: 'onReady' });
+      emitPlayer(page, { event: 'infoDelivery', info: { videoData: { video_id: VIDEO_A }, currentTime: 2.5, playerState: 2 } });
+      const visibleSaves = () => ['save-position','sidebar-save-position'].filter(id => {
+        const b = el(id), r = b.getBoundingClientRect();
+        return !b.closest('[inert]') && !b.disabled && b.tabIndex >= 0 && r.width >= 44 && r.height >= 44
+          && b.contains(page.document.elementFromPoint(r.left + r.width/2, r.top + r.height/2));
+      });
+      equal(visibleSaves(), ['save-position']);
+      el('practice-here').click();
+      equal(visibleSaves(), ['sidebar-save-position']);
+      el('learning-drawer-toggle').click();
+      equal(visibleSaves(), []);
+      el('learning-drawer-toggle').click();
+      el('practice-return').click();
+      equal([el('watch-bar').hidden, el('player-embed').firstElementChild === original], [false, true]);
+    }, { width: 1366, height: 768 });
+  }));
+
 test('V3a: delayed saves report only the latest request and never follow an episode or video switch', async () => {
   const frame = document.createElement('iframe');
   document.body.append(frame);
@@ -1357,9 +1434,12 @@ test('Fix 03 DOM & phụ đề: không che bánh răng YouTube, ẩn không ch
       expect(fsRectNormal.bottom < playerRect.bottom - 100,
         `Fullscreen button must stay clear of YouTube bottom-right menu: fs.bottom=${fsRectNormal.bottom}, player.bottom=${playerRect.bottom}`);

-      // Entering fullscreen reveals handle for Study Options while keeping exit-fullscreen icon directly clickable; hidden Study Options does not block pointer.
+      // The initial preview teaches the entry point. A quiet dock then yields the player.
       fsBtn.click();
-      equal([doc.fullscreenElement === workspace, dock.dataset.hasActions, dock.dataset.open, handle.hidden], [true, 'true', 'false', false]);
+      equal([doc.fullscreenElement === workspace, dock.dataset.hasActions, dock.dataset.open, handle.hidden], [true, 'true', 'true', false]);
+      expect(byId('watch-bar').contains(fsBtn), 'Exit belongs to the single watch row');
+      player.dispatchEvent(new page.PointerEvent('pointerdown', { bubbles: true }));
+      equal(dock.dataset.open, 'false');
       equal(page.getComputedStyle(actions).pointerEvents, 'none');
       const hiddenActionsRect = actions.getBoundingClientRect();
       const hitHiddenActions = doc.elementFromPoint(hiddenActionsRect.left + hiddenActionsRect.width / 2, hiddenActionsRect.top + hiddenActionsRect.height / 2);
@@ -1472,7 +1552,7 @@ test('Fix 03 DOM & phụ đề: không che bánh răng YouTube, ẩn không ch
       controlsToggle.click();
       equal([videoControls.hidden, dock.dataset.open], [false, 'true']);
       workspace.dispatchEvent(new page.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
-      equal([videoControls.hidden, doc.fullscreenElement === workspace, doc.activeElement === controlsToggle], [true, true, true]);
+      equal([videoControls.hidden, doc.fullscreenElement === workspace, doc.activeElement === byId('watch-more-toggle')], [true, true, true]);
       workspace.dispatchEvent(new page.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
       equal(doc.fullscreenElement, null);

@@ -1949,12 +2029,12 @@ test('Mục 9.81: tinh gọn Xem hiểu (Thêm), bố cục Nghe chép + xác nh
       const hostFrame = [...document.querySelectorAll('iframe')].find(f => f.contentWindow === page);
       await waitFor(doc, () => !byId('watch-bar').hidden && byId('player-embed').firstElementChild);

-      // Part 1: #watch-speed removed; direct watch-bar commands preserved; 4 secondary commands inside #watch-more-menu.
+      // Core actions are one click away. Secondary commands stay in More.
       equal(byId('watch-speed'), null);
-      for (const id of ['toggle-bilingual', 'toggle-caption-visibility', 'note-quick-save', 'watch-more-toggle', 'practice-here']) {
+      for (const id of ['watch-replay', 'save-position', 'watch-more-toggle', 'practice-here']) {
         expect(byId('watch-bar').contains(byId(id)) && !byId('watch-more-menu').contains(byId(id)), `${id} must be directly on watch-bar`);
       }
-      for (const id of ['notes-open', 'save-position', 'restore-position', 'retell-open']) {
+      for (const id of ['toggle-bilingual', 'toggle-caption-visibility', 'note-quick-save', 'notes-open', 'restore-position', 'retell-open', 'watch-continue', 'watch-review']) {
         expect(byId('watch-more-menu').contains(byId(id)), `${id} must be inside watch-more-menu`);
       }

@@ -2127,11 +2207,11 @@ test('Vá 9.83: elementFromPoint mọi lệnh trong menu bảng luyện ở 360
       emitPlayer(page, { event: 'onReady' });
       emitPlayer(page, { event: 'infoDelivery', info: { currentTime: 2.5, duration: 12, playerState: 2, videoData: { video_id: VIDEO_A } } });

-      // Watch menu -> Lưu vị trí returns focus to #watch-more-toggle.
+      // Watch menu -> subtitle setting returns focus to #watch-more-toggle.
       byId('watch-more-toggle').focus();
       byId('watch-more-toggle').dispatchEvent(new page.KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }));
-      byId('save-position').focus();
-      byId('save-position').click();
+      byId('toggle-bilingual').focus();
+      byId('toggle-bilingual').click();
       await new Promise(r => page.requestAnimationFrame(r));
       equal([byId('watch-more-menu').hidden, doc.activeElement.id], [true, 'watch-more-toggle']);

@@ -2141,7 +2221,7 @@ test('Vá 9.83: elementFromPoint mọi lệnh trong menu bảng luyện ở 360
       byId('practice-here').focus();
       equal([byId('watch-more-menu').hidden, doc.activeElement.id], [true, 'practice-here']);

-      // Sidebar menu -> Lưu vị trí returns focus to #sidebar-more-toggle; Xóa bài keeps focus on Hủy.
+      // Sidebar menu -> Tạm bỏ khỏi ôn returns focus to #sidebar-more-toggle; Xóa bài keeps focus on Hủy.
       byId('practice-here').click();
       if (byId('learning-sidebar').hidden) byId('learning-drawer-toggle').click();
       const draft = byId('learning-draft');
@@ -2150,8 +2230,8 @@ test('Vá 9.83: elementFromPoint mọi lệnh trong menu bảng luyện ở 360

       byId('sidebar-more-toggle').focus();
       byId('sidebar-more-toggle').dispatchEvent(new page.KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }));
-      byId('sidebar-save-position').focus();
-      byId('sidebar-save-position').click();
+      byId('cue-suspect-toggle').focus();
+      byId('cue-suspect-toggle').click();
       await new Promise(r => page.requestAnimationFrame(r));
       equal([byId('sidebar-more-menu').hidden, doc.activeElement.id], [true, 'sidebar-more-toggle']);

@@ -2178,7 +2258,8 @@ test('Vá 9.83: elementFromPoint mọi lệnh trong menu bảng luyện ở 360
       await new Promise(r => page.requestAnimationFrame(r));
       byId('sidebar-more-toggle').click();
       const menu = byId('sidebar-more-menu');
-      for (const id of ['sidebar-save-position', 'cue-suspect-toggle', 'learning-redo']) {
+      expect(!menu.contains(byId('sidebar-save-position')), 'Save must remain outside More');
+      for (const id of ['cue-suspect-toggle', 'learning-redo']) {
         const item = byId(id);
         const mRect = menu.getBoundingClientRect();
         const iRect = item.getBoundingClientRect();
@@ -2388,9 +2469,10 @@ test('Vá 9.87: tiêu điểm chuyển từ menu Thêm vào iframe trình phát
     // This fixture has an available episode and Note store. Other tests may leave these
     // controls disabled in the workspace that was cloned above.
     const noteAction = el('notes-open');
-    const saveAction = el('save-position');
+    const nextAction = el('restore-position');
+    nextAction.hidden = false;
     noteAction.disabled = false;
-    saveAction.disabled = false;
+    nextAction.disabled = false;
     const player = view.createElement('iframe');
     player.srcdoc = '<button>Player action</button>';
     const loaded = new Promise(resolve => player.addEventListener('load', resolve, { once: true }));
@@ -2407,7 +2489,7 @@ test('Vá 9.87: tiêu điểm chuyển từ menu Thêm vào iframe trình phát
     noteAction.focus();
     equal(view.activeElement === noteAction, true);
     noteAction.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }));
-    equal([menu.hidden, view.activeElement === saveAction], [false, true]);
+    equal([menu.hidden, view.activeElement === nextAction], [false, true]);

     // Leave controls and move focus into player iframe -> menu closes, watchBar collapses after delay, focus stays in player!
     pointer(watch, 'pointerleave');
@@ -2416,6 +2498,19 @@ test('Vá 9.87: tiêu điểm chuyển từ menu Thêm vào iframe trình phát
     equal(view.activeElement === player, true);
     await new Promise(resolve => setTimeout(resolve, 100));
     equal([menu.hidden, watch.inert, view.activeElement === player], [true, true, true]);
+
+    // A native blur can run a microtask checkpoint before the popover's own listener.
+    // Focus is already inside the player, but the menu still looks open to the dock.
+    menu.hidden = false;
+    pointer(el('learning-frame-dock'), 'pointerenter');
+    win.dispatchEvent(new win.Event('blur'));
+    // dispatchEvent invokes all listeners synchronously. Keep the menu open for
+    // the first microtask to match a trusted blur between browser callbacks.
+    menu.hidden = false;
+    await Promise.resolve();
+    menu.hidden = true;
+    await new Promise(resolve => setTimeout(resolve, 100));
+    equal([watch.inert, view.activeElement === player], [true, true]);
     bar.destroy();
   } finally {
     host.remove();
diff --git a/tests/m2b3_cases.js b/tests/m2b3_cases.js
index a4ee742..b11e729 100644
--- a/tests/m2b3_cases.js
+++ b/tests/m2b3_cases.js
@@ -376,6 +376,7 @@ test('Đợt 2b.3 vá: bỏ tiêu đề tạm videoId ở cả Nói/Viết, ch
       });

       // Speak prompt omits placeholder videoId.
+      time(3, 2);
       byId('save-position').click();
       equal(byId('saved-position-status').hidden, false);
       byId('retell-open').click();
diff --git a/tests/m2b5_cases.js b/tests/m2b5_cases.js
index dc4b915..e566db5 100644
--- a/tests/m2b5_cases.js
+++ b/tests/m2b5_cases.js
@@ -50,9 +50,14 @@ function makeSrt(texts) {
 async function deleteDb(name) {
   await new Promise((resolve, reject) => {
     const req = indexedDB.deleteDatabase(name);
-    req.onsuccess = resolve;
-    req.onerror = () => reject(req.error);
-    req.onblocked = () => reject(new Error(`Database still open: ${name}`));
+    // A final readonly transaction may still be closing after its get() succeeds.
+    // The same delete request completes once it closes. Still fail on a leaked handle.
+    let timer;
+    req.onsuccess = () => { clearTimeout(timer); resolve(); };
+    req.onerror = () => { clearTimeout(timer); reject(req.error); };
+    req.onblocked = () => {
+      timer = setTimeout(() => reject(new Error(`Database still open: ${name}`)), 3000);
+    };
   });
 }

```
