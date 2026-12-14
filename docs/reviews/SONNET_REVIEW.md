# Gói Review Claude — Elis Fix 03: Điều khiển tự ẩn & vùng hiển thị phụ đề

- **Trạng thái:** Chờ review Claude. Codex đã rà mã `de1d67c`, đối chiếu diff trong gói và chạy lại build cùng hồi quy Chrome/Edge. Xem thêm mục 9.70 của kế hoạch.
- **Commit nền:** `74bfc22`.
- **Tài liệu đối chiếu:** `docs/Bugreport.md` (mục 11) và `docs/superpowers/plans/2026-12-06-de-xuat-luong-hoc-gon.md` (mục 9.68, 9.69).
- **Phạm vi sửa / thêm:**
  - Mã sản phẩm (5 tệp): `src/study/frame-controls.js` (mới), `src/study.js`, `src/study/learning.js`, `public/study.html`, `public/study.css`.
  - Kiểm thử (1 tệp): `tests/m2a_cases.js` (thêm 2 ca Fix 03).
  - Tài liệu (3 tệp): `docs/Bugreport.md`, `docs/superpowers/plans/2026-12-06-de-xuat-luong-hoc-gon.md`, `docs/reviews/SONNET_REVIEW.md`.
  - **Không sửa:** `src/video/`, `src/storage/`, `src/subtitles/`, `src/translation/`, `src/ai/`, Fix 01, tốc độ phát, manifest, CSP, quyền, `scripts/build.py`, `scripts/test_m0.py`, và 3 tệp kế hoạch khác đang chưa commit.

```text
public/study.css            | 132 +++++++++++++++--
 public/study.html           |  25 +++-
 src/study.js                |  17 ++-
 src/study/frame-controls.js | 293 ++++++++++++++++++++++++++++++++++++
 src/study/learning.js       |  29 +++-
 tests/m2a_cases.js          | 352 ++++++++++++++++++++++++++++++++++++++++++++
 6 files changed, 830 insertions(+), 18 deletions(-)
```

## 1. Hành vi trước và sau theo tiêu chí nghiệm thu

### Phần A — Điều khiển khung video tự ẩn (`Tùy chọn học` & `Toàn màn hình`)
- **Trước:** `.learning-frame-actions` nằm cố định ở góc trên phải bên trong `#player` (`inset: 8px 8px auto auto`), đè trực tiếp lên bánh răng `Playback Settings` của YouTube nhúng và luôn hiển thị nổi trên video; `#video-controls` trong toàn màn hình cũng mở sát góc phải (`inset: 60px 8px auto auto`).
- **Sau:**
  - Chuyển sang `#learning-frame-dock` neo giữa cạnh trên `.video-card` (`top: 0; left: 50%; transform: translateX(-50%)`), giữ nguyên hai SVG 4 góc vào/thoát toàn màn hình.
  - Khi không dùng chỉ hiện dấu nhận biết nhỏ, mờ `#frame-actions-handle` (`56×12 px`, nằm trọn trong phần đệm viền 12 px bên ngoài iframe ở cửa sổ thường; `56×14 px` sát mép trên ở toàn màn hình; `@media (pointer: coarse)` mở rộng vùng chạm `68×22 px`). Không thêm thanh ngang lớn và không đổi chiều cao video.
  - Khi ẩn (`data-open="false"`), `.learning-frame-actions` và mọi phần tử con có `opacity: 0; pointer-events: none` — không chặn chuột.
  - Rê chuột vào vùng kích hoạt hiện cụm điều khiển mượt, tự ẩn sau `2500 ms` không tương tác hoặc `350 ms` sau khi rời vùng; tự ẩn ngay sau khi chuyển vào/thoát toàn màn hình bằng chuột (không bị ghim nhầm do focus chuột).
  - Ghim mở khi đang mở `Tùy chọn học` (`setPinned(true)`) hoặc đang điều hướng bàn phím (`Tab` / `:focus-visible`). Hỗ trợ `Tab`, `Enter`, `Escape` và chạm (chạm dấu mở/đóng, chạm ra ngoài đóng ngay).
  - Không đặt lớp bắt chuột trong suốt phủ lên iframe; không phụ thuộc `mousemove` trong iframe YouTube khác origin; `reset()`/`destroy()` dọn sạch timer không tích lũy khi đổi video/chế độ.
  - Khi mở `Tùy chọn học` trong toàn màn hình, `#video-controls` căn giữa dưới cụm nút (`inset: 62px auto auto 50%; transform: translateX(-50%)`).

### Phần B — Phụ đề Elis (`#learning-caption`, `.caption-scrollable`, `#toggle-caption-visibility`)
- **Trước:** `#player #learning-caption` dùng `inset: auto 8% 9%` trải rộng cố định 84% chiều ngang video kể cả với phụ đề ngắn 2–3 từ; khi dài có `.caption-scrollable` (`pointer-events: auto`) dễ chặn bấm và che chữ menu YouTube.
- **Sau:**
  - Thu gọn nền phụ đề theo nội dung (`width: fit-content; margin-inline: auto`), giữ `pointer-events: none` cho phụ đề ngắn và giữ cuộn đầy đủ (`overflow-y: auto`, `tabIndex = 0`) cho phụ đề dài.
  - Trên màn hình rộng (`>= 720px`), chừa hành lang phải `min(290px, 32%)` để không che/chặn vùng menu YouTube bên phải.
  - Bổ sung nút gọn `#toggle-caption-visibility` (`Ẩn chữ` / `Hiện chữ`) trên `#watch-bar` (có mặt ở cả cửa sổ thường và toàn màn hình, ngoài iframe). Tạm ẩn/hiện phụ đề chỉ dùng trạng thái bộ nhớ phiên, **không thay đổi** cài đặt đã lưu trong `localStorage`; khi hiện lại giữ nguyên ngôn ngữ (Anh / Song ngữ), cỡ chữ, vị trí, độ đậm nền và màu nhân vật; tự đặt lại hiện khi chuyển video khác.

## 2. Kết quả kiểm thử (phân biệt rõ fixture và YouTube thật)

| Loại kiểm thử | Kết quả | Chi tiết |
| --- | --- | --- |
| `python scripts/build.py` | **PASS** | `Built and validated 48 files in C:\Elis_Beta\dist` |
| `git diff --check` | **PASS** | Không có lỗi khoảng trắng/xung đột. |
| **Fixture — ca riêng Fix 03 & toàn màn hình** (`m1_dot2` + `m2a`) | **6/6 PASS** | Phủ 10 ca mục 6 trên `1366×768`, `844×390`, `360×768`, toàn màn hình, Xem hiểu/Nghe chép/Ôn tập bằng `getBoundingClientRect`, `elementFromPoint`, `getComputedStyle`, `PointerEvent`/`KeyboardEvent` và đếm timer trực tiếp. |
| **Fixture — hồi quy toàn bộ Chrome** (`scripts/test_m0.py`, mốc nền 259 → 261) | **261/261 PASS** *(hạn chờ cục bộ)* | Lệnh nguyên bản chạm hạn cứng 30s của `scripts/test_m0.py` trên máy này (không sửa `scripts/test_m0.py`). Chạy trọn bộ 261 ca với hạn chờ cục bộ trên Chrome: **`261 passed, 0 failed`** (`37.03s`). |
| **Fixture — hồi quy toàn bộ Edge** (`M0_CHROME=...\msedge.exe`, 261 ca) | **261/261 PASS** *(hạn chờ cục bộ)* | Chạy trọn bộ 261 ca trên Edge với hạn chờ cục bộ: **`261 passed, 0 failed`** (`38.52s`). |
| **YouTube thật (`M7lc1UVf-VE`) — cửa sổ thường** (`dist/` cài dưới `chrome-extension://` trên Edge, `1366×768`) | **PASS** | Dấu mờ ở viền ngoài (`handle.bottom = 84.8 === iframe.top`). Bánh răng YouTube thật góc trên phải (`1062..1110 × 0..48`, `Playback Settings`): `elementFromPoint = IFRAME`, `actionsMenuOverlap = 0.0 px²`. Bấm thật bánh răng → mở menu thật (`Quality 720p`, `Speed Normal`, `Captions English`, `More options`) → bấm `Speed` → chọn `1.25x` → `#watch-speed` đổi `"1" → "1.25"`. |
| **YouTube thật (`M7lc1UVf-VE`) — toàn màn hình API thật** (`dist/` dưới `chrome-extension://` trên Edge) | **PASS** | Rê chuột thật vào dấu mờ (`dockOpen = true`) → bấm thật `#learning-fullscreen` → `document.fullscreenElement === studyWorkspace`, không lỗi, tự ẩn khi rời chuột (`dockOpen = false`). Bánh răng góc trên phải (`1464..1512 × 0..48`): `elementFromPoint = IFRAME`, `actionsMenuOverlap = 0.0 px²`. Mở menu thật → chọn `Speed → 1.5x` → `#watch-speed` đổi `"1.25" → "1.5"`. Nút `Ẩn chữ` / `Hiện chữ` ẩn và khôi phục phụ đề song ngữ nguyên vẹn. |

### Ghi nhận thực tế về menu YouTube nhúng và phần chưa xác minh
- **Quan sát thật về menu YouTube nhúng:** Trên giao diện YouTube nhúng bản mới, khi bấm bánh răng góc trên phải, bảng menu (`385×192 px`) mở ra ở **giữa-dưới video** (`464..849 × 507..699` cửa sổ thường; `568..953 × 587..779` toàn màn hình). Vì vậy với phụ đề song ngữ dài đặt ở vị trí Thấp, dù `pointer-events: none` cho phép bấm xuyên qua, **mặt chữ phụ đề vẫn chồng thị giác** lên bảng menu giữa-dưới (`58.451 px²` cửa sổ thường, `46.874 px²` toàn màn hình). Khi bấm nút gọn `Ẩn chữ` (`#toggle-caption-visibility`) trên `#watch-bar`, vùng chồng giảm ngay về **`0 px²`** (hết cả che chữ lẫn chặn chuột) mà không đổi cài đặt đã lưu.
- **Chưa xác minh:**
  1. Thao tác chạm tay trên màn hình cảm ứng vật lý (mới kiểm qua `PointerEvent(pointerType: 'touch')` và CSS `@media (pointer: coarse)`).
  2. Bấm đổi thực tế độ phân giải trong mục `Quality` của YouTube thật (đã xác minh đọc được `Quality 720p` trong menu thật và bấm đổi `Speed` thật ở cả cửa sổ thường lẫn toàn màn hình).
  3. Kiểm mắt trực quan / chụp ảnh hiệu ứng mờ và độ tương phản trên nền video sáng và tối (không chụp ảnh theo quy định).
  4. Lệnh `python -X utf8 scripts/test_m0.py` nguyên bản vượt hạn cứng 30s của harness (~37–38,5s cho 261 ca trên máy này).

## 3. Câu hỏi cụ thể nhờ Claude rà soát

1. Trong `src/study/frame-controls.js`, cơ chế phân biệt focus bàn phím (`isKeyboardFocus`: dựa vào `recentPointerInput` + `:focus-visible`) có điểm mù nào trên trình duyệt khi người dùng bấm nút bằng chuột rồi ngay sau đó bấm `Tab` để di chuyển sang nút kế tiếp không? (Lưu ý: `document` `keydown` capture đặt lại `recentPointerInput = false` trước khi `focusin` của nút kế tiếp chạy.)
2. Với việc YouTube nhúng hiện hành mở bảng Settings (`385×192 px`) ở **giữa-dưới video**, có nên giữ hành lang phải `min(290px, 32%)` trên `>= 720px` (phục vụ bản embed menu bên phải và giữ khoảng thở phải) kết hợp nút tạm `Ẩn chữ` trên `#watch-bar`, hay nên căn phụ đề giữa toàn chiều rộng `width: fit-content; max-width: calc(100% - 40px)` rồi để người học dùng `Ẩn chữ` khi mở menu YouTube?
3. Nút `#toggle-caption-visibility` hiện đặt trong `#watch-bar` (chỉ có trong chế độ `Xem hiểu`, vì `Nghe chép`/`Ôn tập` vốn luôn ẩn `#learning-caption`). Có trường hợp nào phụ đề Elis hiển thị ngoài chế độ `Xem hiểu` cần lối tạm ẩn khác không?
4. Trong `public/study.css`, ở chế độ thường `#frame-actions-handle` cao `12px` nằm trọn trong phần `padding: 12px` trên `.video-card` (0 px đè lên iframe). Ở toàn màn hình (`padding: 0`), nó cao `14px` sát `top: 0` giữa màn hình. Kích thước và vị trí này có cân bằng tốt giữa độ gọn lúc xem và độ dễ trỏ chuột để hiện nút chưa?

## 4. Diff đầy đủ mã nguồn và test so với `74bfc22`

```diff
diff --git a/public/study.css b/public/study.css
index ecc88c8..92d5091 100644
--- a/public/study.css
+++ b/public/study.css
@@ -110,13 +110,101 @@ summary:focus-visible { outline: 3px solid var(--focus); outline-offset: 2px; }
 .player > p { padding: 12px; text-align: center; }
 #player-embed { width: 100%; height: 100%; min-height: 0; }
 .player iframe { display: block; width: 100%; height: 100%; border: 0; }
-.learning-frame-actions {
+.learning-frame-dock {
   position: absolute;
-  z-index: 4;
-  inset: 8px 8px auto auto;
+  z-index: 6;
+  inset: 0 auto auto 50%;
+  transform: translateX(-50%);
+  display: flex;
+  flex-direction: column;
+  align-items: center;
+  pointer-events: none;
+}
+.learning-frame-dock[data-available="false"] {
+  opacity: 0;
+  pointer-events: none;
+}
+.learning-frame-dock[data-available="false"] * { pointer-events: none; }
+.frame-actions-handle {
+  display: inline-flex;
+  align-items: center;
+  justify-content: center;
+  width: 56px;
+  min-width: 56px;
+  height: 12px;
+  min-height: 12px;
+  padding: 0;
+  border: 0;
+  border-radius: 0 0 8px 8px;
+  background: rgb(15 23 42 / 34%);
+  opacity: .55;
+  cursor: pointer;
+  pointer-events: auto;
+  transition: opacity 160ms ease, background-color 160ms ease;
+}
+.frame-actions-handle:is(:hover, :focus-visible),
+.learning-frame-dock[data-open="true"] .frame-actions-handle {
+  opacity: .92;
+  background: rgb(15 23 42 / 78%);
+}
+.frame-actions-handle:focus-visible {
+  outline: 2px solid var(--focus);
+  outline-offset: 2px;
+}
+.frame-actions-pill {
+  display: block;
+  width: 26px;
+  height: 3px;
+  border-radius: 999px;
+  background: rgb(248 250 252 / 82%);
+}
+@media (pointer: coarse) {
+  .frame-actions-handle {
+    width: 68px;
+    min-width: 68px;
+    height: 22px;
+    min-height: 22px;
+  }
+}
+.learning-frame-actions {
   display: flex;
   align-items: center;
   gap: 6px;
+  margin-top: 4px;
+  padding: 4px 6px;
+  border: 1px solid rgb(255 255 255 / 26%);
+  border-radius: 10px;
+  background: rgb(15 23 42 / 82%);
+  box-shadow: 0 4px 14px rgb(0 0 0 / 35%);
+  opacity: 0;
+  transform: translateY(-6px);
+  pointer-events: none;
+  transition: opacity 180ms ease, transform 180ms ease;
+}
+.learning-frame-dock[data-open="false"] .learning-frame-actions,
+.learning-frame-dock[data-open="false"] .learning-frame-actions * {
+  pointer-events: none;
+}
+.learning-frame-dock[data-open="true"] {
+  pointer-events: auto;
+}
+.learning-frame-dock[data-open="true"] .learning-frame-actions {
+  opacity: 1;
+  transform: translateY(0);
+  pointer-events: auto;
+}
+#fullscreen-controls-toggle {
+  min-height: 36px;
+  padding: 4px 10px;
+  border: 1px solid rgb(255 255 255 / 35%);
+  border-radius: 8px;
+  background: rgb(30 41 59 / 90%);
+  color: #F8FAFC;
+  font-size: .86rem;
+}
+#fullscreen-controls-toggle:hover:not(:disabled) {
+  background: rgb(30 41 59 / 100%);
+  border-color: rgb(255 255 255 / 65%);
 }
 .frame-icon-button {
   display: inline-flex;
@@ -142,7 +230,7 @@ summary:focus-visible { outline: 3px solid var(--focus); outline-offset: 2px; }
   outline-offset: 2px;
 }
 #learning-fullscreen:disabled { visibility: hidden; }
-.video-card { display: flex; flex-direction: column; }
+.video-card { position: relative; display: flex; flex-direction: column; }
 #video-controls { display: grid; gap: 8px; margin-top: 8px; }

 .learning-modes { display: flex; justify-content: space-between; flex-wrap: wrap; gap: 8px; margin-bottom: 12px; }
@@ -156,8 +244,11 @@ summary:focus-visible { outline: 3px solid var(--focus); outline-offset: 2px; }
 #player #learning-caption {
   position: absolute;
   z-index: 1;
-  inset: auto 8% 9%;
-  max-height: 82%;
+  inset: auto 12px max(48px, 10%) 12px;
+  width: fit-content;
+  max-width: calc(100% - 24px);
+  margin-inline: auto;
+  max-height: min(68%, calc(100% - 64px));
   overflow-y: auto;
   padding: .25em .55em;
   border-radius: 4px;
@@ -169,7 +260,17 @@ summary:focus-visible { outline: 3px solid var(--focus); outline-offset: 2px; }
   pointer-events: none;
 }
 #player #learning-caption.caption-scrollable { pointer-events: auto; overscroll-behavior: contain; }
-#player #learning-caption[data-placement="high"] { inset: 4% 8% auto; }
+#player #learning-caption[data-placement="high"] { inset: 4% 12px auto 12px; }
+@media (min-width: 720px) {
+  #player #learning-caption {
+    inset: auto min(290px, 32%) max(56px, 10%) 20px;
+    max-width: calc(100% - min(290px, 32%) - 20px);
+    max-height: min(68%, calc(100% - 76px));
+  }
+  #player #learning-caption[data-placement="high"] {
+    inset: max(20px, 4%) min(290px, 32%) auto 20px;
+  }
+}
 #player .caption-line { display: block; }
 #player .caption-vi {
   margin-top: .22em;
@@ -659,14 +760,20 @@ summary:focus-visible { outline: 3px solid var(--focus); outline-offset: 2px; }
   margin-inline-start: auto;
   box-shadow: 0 8px 24px #0008;
 }
-#study-workspace:fullscreen #learning-caption[data-placement="high"] { inset-block-start: max(58px, 4%); }
+#study-workspace:fullscreen .frame-actions-handle {
+  height: 14px;
+  min-height: 14px;
+  background: rgb(15 23 42 / 52%);
+}
+#study-workspace:fullscreen #learning-caption[data-placement="high"] { inset-block-start: max(62px, 4%); }
 #study-workspace:fullscreen #learning-drawer { inset-block-start: max(54px, 6%); }
 #study-workspace:fullscreen #video-controls {
   position: absolute;
   z-index: 5;
-  inset: 60px 8px auto auto;
-  width: min(480px, 100% - 16px);
-  max-height: calc(100% - 72px);
+  inset: 62px auto auto 50%;
+  transform: translateX(-50%);
+  width: min(480px, calc(100% - 24px));
+  max-height: calc(100% - 76px);
   margin: 0;
   overflow: auto;
   padding: 12px;
@@ -687,7 +794,8 @@ summary:focus-visible { outline: 3px solid var(--focus); outline-offset: 2px; }
 }
 @media (min-width: 760px) {
   #study-workspace:fullscreen #player:has(#learning-drawer-toggle[aria-expanded="true"]) #learning-caption {
-    inset-inline-end: calc(var(--drawer-width, 320px) + 48px);
+    inset-inline-end: max(min(290px, 32%), calc(var(--drawer-width, 320px) + 48px));
+    max-width: calc(100% - max(min(290px, 32%), calc(var(--drawer-width, 320px) + 48px)) - 20px);
   }
 }
 .telemetry { display: flex; flex-wrap: wrap; gap: 6px 16px; color: var(--text-secondary); font-size: .92rem; }
diff --git a/public/study.html b/public/study.html
index 2e2a9f2..da3beb1 100644
--- a/public/study.html
+++ b/public/study.html
@@ -134,10 +134,11 @@
     </section>
     <div id="study-workspace" class="workspace">
       <section class="card video-card" aria-label="Video YouTube">
-        <div id="player" class="player">
-          <p id="empty-guide">Mở popup Elis để nạp video</p>
-          <div id="player-embed" hidden></div>
-          <div class="learning-frame-actions">
+        <div id="learning-frame-dock" class="learning-frame-dock" data-available="false" data-open="false">
+          <button id="frame-actions-handle" class="frame-actions-handle" type="button" disabled aria-label="Hiện điều khiển khung video" aria-expanded="false" aria-controls="learning-frame-actions" title="Điều khiển khung video">
+            <span class="frame-actions-pill" aria-hidden="true"></span>
+          </button>
+          <div id="learning-frame-actions" class="learning-frame-actions">
             <button id="fullscreen-controls-toggle" type="button" aria-expanded="false" aria-controls="video-controls" hidden>Tùy chọn học</button>
             <button id="learning-fullscreen" class="frame-icon-button" type="button" disabled aria-label="Toàn màn hình học" title="Toàn màn hình học" data-fullscreen-state="off">
               <svg class="ui-icon icon-fullscreen-enter" viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
@@ -154,6 +155,10 @@
               </svg>
             </button>
           </div>
+        </div>
+        <div id="player" class="player">
+          <p id="empty-guide">Mở popup Elis để nạp video</p>
+          <div id="player-embed" hidden></div>
           <p id="learning-caption" tabindex="-1" hidden></p>
           <div id="learning-drawer" hidden>
             <button id="learning-drawer-toggle" type="button" aria-label="Mở bảng bài tập" aria-expanded="false"
@@ -315,6 +320,18 @@
               </svg>
               <span>Song ngữ</span>
             </button>
+            <button id="toggle-caption-visibility" class="watch-button watch-icon-button" type="button" aria-pressed="false" aria-label="Tạm ẩn phụ đề Elis" title="Tạm ẩn phụ đề Elis (giữ nguyên cài đặt đã lưu)">
+              <svg class="ui-icon icon-caption-visible" viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
+                <path d="M2 10s3.2-5 8-5 8 5 8 5-3.2 5-8 5-8-5-8-5Z"/>
+                <circle cx="10" cy="10" r="2.2"/>
+              </svg>
+              <svg class="ui-icon icon-caption-hidden" viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" hidden>
+                <path d="M3 3l14 14"/>
+                <path d="M10.6 5.1A8.4 8.4 0 0 1 18 10s-1.5 2.4-4 3.8"/>
+                <path d="M6.4 6.5C3.8 7.9 2 10 2 10s3.2 5 8 5c1.1 0 2.1-.2 3-.6"/>
+              </svg>
+              <span id="toggle-caption-visibility-label">Ẩn chữ</span>
+            </button>
             <select id="watch-speed" class="watch-button speed-select" aria-label="Tốc độ phát video" title="Chờ trình phát xác nhận tốc độ" disabled>
               <option value="1">1×</option>
             </select>
diff --git a/src/study.js b/src/study.js
index cc72f4d..92d10ff 100644
--- a/src/study.js
+++ b/src/study.js
@@ -17,6 +17,7 @@ import { inspectTranslationImport, revisionPartMatches } from './translation/imp
 import { appendSubtitle } from './study/captions.js';
 import { renderCharacterManager } from './study/character-manager.js';
 import { createAiSettingsController } from './study/ai-settings.js';
+import { createFrameControls } from './study/frame-controls.js';
 import { createLearningView } from './study/learning.js';
 import { createQuickEditor } from './study/quick-edit.js';
 import { createViewlogController } from './study/viewlog-ui.js';
@@ -61,12 +62,22 @@ const learningFullscreen = button('learning-fullscreen');
 const fullscreenControlsToggle = button('fullscreen-controls-toggle');
 const videoControls = element('video-controls');
 const studyWorkspace = element('study-workspace');
+const studyWindow = /** @type {any} */ (window);
+const frameControls = createFrameControls({
+  document,
+  dock: element('learning-frame-dock'),
+  handle: button('frame-actions-handle'),
+  panel: element('learning-frame-actions'),
+  videoControls,
+  isFullscreen: () => document.fullscreenElement === studyWorkspace,
+  ...(typeof studyWindow.__elisFrameHideDelayMs === 'number' ? { hideDelayMs: studyWindow.__elisFrameHideDelayMs } : {}),
+  ...(typeof studyWindow.__elisFrameLeaveDelayMs === 'number' ? { leaveDelayMs: studyWindow.__elisFrameLeaveDelayMs } : {}),
+});
 const logOutput = /** @type {HTMLTextAreaElement} */ (element('log-output'));
 const playerStatus = element('player-status');
 const captionsStatus = element('captions-status');
 const playerEmbed = element('player-embed');
 const player = new YouTubePlayer(playerEmbed, onPlayerEvent);
-const studyWindow = /** @type {any} */ (window);
 const gemini = createGeminiConnector({
   window,
   chromeApi: globalThis.chrome,
@@ -229,15 +240,18 @@ function syncLearningFullscreen() {
   if (enterIcon instanceof SVGElement) enterIcon.toggleAttribute('hidden', active);
   if (exitIcon instanceof SVGElement) exitIcon.toggleAttribute('hidden', !active);
   learningFullscreen.disabled = !active && (!document.fullscreenEnabled || !player.ready);
+  frameControls.setAvailable(active || !learningFullscreen.disabled);
   if (fullscreenControlsToggle.hidden === active) {
     fullscreenControlsToggle.hidden = !active;
     setFullscreenControlsOpen(false);
+    frameControls.reset();
   }
 }

 function setFullscreenControlsOpen(open) {
   fullscreenControlsToggle.setAttribute('aria-expanded', String(open));
   videoControls.hidden = !fullscreenControlsToggle.hidden && !open;
+  frameControls.setPinned(!fullscreenControlsToggle.hidden && open);
 }

 document.addEventListener('fullscreenchange', syncLearningFullscreen);
@@ -1359,6 +1373,7 @@ export async function openVideo(id, source, privacy = false) {
   const request = ++openRequest;
   player.destroy();
   learning.resetPlayback();
+  frameControls.reset();
   requestedVideoId = id;
   embeddedVideoTitle = '';
   launchSource = source;
diff --git a/src/study/frame-controls.js b/src/study/frame-controls.js
new file mode 100644
index 0000000..8d192cc
--- /dev/null
+++ b/src/study/frame-controls.js
@@ -0,0 +1,293 @@
+// @ts-check
+
+const DEFAULT_HIDE_DELAY_MS = 2500;
+const DEFAULT_LEAVE_DELAY_MS = 350;
+
+/**
+ * Auto-hide controller for the Elis video frame controls dock
+ * (#learning-frame-dock: faint top-edge handle + Fullscreen / Study Options buttons).
+ *
+ * Designed strictly outside the cross-origin YouTube iframe:
+ * - Never relies on mousemove inside the iframe.
+ * - Never covers the iframe with an invisible hit-testing layer.
+ * - Keeps actions open while Study Options is pinned or keyboard focus is inside.
+ * - Cleans up all timers on reset() and destroy().
+ *
+ * @param {{
+ *   document: Document,
+ *   dock: HTMLElement,
+ *   handle: HTMLButtonElement,
+ *   panel: HTMLElement,
+ *   videoControls: HTMLElement,
+ *   isFullscreen?: () => boolean,
+ *   hideDelayMs?: number,
+ *   leaveDelayMs?: number,
+ * }} options
+ */
+export function createFrameControls({
+  document,
+  dock,
+  handle,
+  panel,
+  videoControls,
+  isFullscreen = () => false,
+  hideDelayMs = DEFAULT_HIDE_DELAY_MS,
+  leaveDelayMs = DEFAULT_LEAVE_DELAY_MS,
+}) {
+  const win = document.defaultView;
+  const NodeCtor = win?.Node ?? Node;
+  const HtmlElementCtor = win?.HTMLElement ?? HTMLElement;
+  const safeHideDelay = Number.isFinite(hideDelayMs) && hideDelayMs > 0 ? hideDelayMs : DEFAULT_HIDE_DELAY_MS;
+  const safeLeaveDelay = Number.isFinite(leaveDelayMs) && leaveDelayMs >= 0 ? leaveDelayMs : DEFAULT_LEAVE_DELAY_MS;
+
+  let available = false;
+  let open = false;
+  let pinned = false;
+  let pointerInside = false;
+  let keyboardActive = false;
+  let recentPointerInput = false;
+  /** @type {number | null} */
+  let hideTimer = null;
+  let destroyed = false;
+
+  function clearTimer() {
+    if (hideTimer !== null) {
+      win?.clearTimeout(hideTimer);
+      hideTimer = null;
+    }
+  }
+
+  function hasActiveFocus() {
+    const active = document.activeElement;
+    if (!(active instanceof NodeCtor)) return false;
+    return dock.contains(active) || (pinned && videoControls.contains(active));
+  }
+
+  function render() {
+    const effectiveOpen = available && (open || pinned || keyboardActive);
+    dock.dataset.available = String(available);
+    dock.dataset.open = String(effectiveOpen);
+    handle.disabled = !available;
+    handle.setAttribute('aria-expanded', String(effectiveOpen));
+    handle.setAttribute('aria-label', effectiveOpen ? 'Ẩn điều khiển khung video' : 'Hiện điều khiển khung video');
+  }
+
+  function scheduleHide(delay) {
+    clearTimer();
+    if (destroyed || !available || !open || pinned || keyboardActive) return;
+    if (!win) return;
+    hideTimer = win.setTimeout(() => {
+      hideTimer = null;
+      if (destroyed || pinned || keyboardActive) return;
+      open = false;
+      pointerInside = false;
+      render();
+    }, delay);
+  }
+
+  function show({ autoHide = true } = {}) {
+    if (destroyed || !available) return;
+    open = true;
+    render();
+    if (autoHide && !pinned && !keyboardActive) scheduleHide(safeHideDelay);
+    else clearTimer();
+  }
+
+  function hide({ force = false } = {}) {
+    clearTimer();
+    if (destroyed) return;
+    if (!force && (pinned || keyboardActive)) {
+      render();
+      return;
+    }
+    open = false;
+    pointerInside = false;
+    render();
+  }
+
+  function setAvailable(next) {
+    available = Boolean(next);
+    if (!available) {
+      clearTimer();
+      open = false;
+      pinned = false;
+      pointerInside = false;
+      keyboardActive = false;
+    }
+    render();
+  }
+
+  function setPinned(next) {
+    pinned = Boolean(next);
+    if (pinned && available) {
+      clearTimer();
+      open = true;
+      render();
+      return;
+    }
+    keyboardActive = hasActiveFocus() && isKeyboardFocus(document.activeElement);
+    render();
+    if (!pinned && open && !keyboardActive) {
+      scheduleHide(pointerInside ? safeHideDelay : safeLeaveDelay);
+    }
+  }
+
+  function reset() {
+    clearTimer();
+    pointerInside = false;
+    if (!pinned) {
+      keyboardActive = hasActiveFocus() && isKeyboardFocus(document.activeElement);
+      if (!keyboardActive) open = false;
+    }
+    render();
+  }
+
+  /** @param {PointerEvent} event */
+  function onDockPointerEnter(event) {
+    if (!available || event.pointerType === 'touch') return;
+    pointerInside = true;
+    show({ autoHide: true });
+  }
+
+  /** @param {PointerEvent} event */
+  function onDockPointerMove(event) {
+    if (!available || event.pointerType === 'touch') return;
+    pointerInside = true;
+    if (!open) show({ autoHide: true });
+    else if (!pinned && !keyboardActive) scheduleHide(safeHideDelay);
+  }
+
+  /** @param {PointerEvent} event */
+  function onDockPointerLeave(event) {
+    if (event.pointerType === 'touch') return;
+    pointerInside = false;
+    if (open && !pinned && !keyboardActive) scheduleHide(safeLeaveDelay);
+  }
+
+  /** @param {MouseEvent} event */
+  function onHandleMouseDown(event) {
+    if (document.activeElement instanceof HtmlElementCtor && document.activeElement.id === 'learning-draft') {
+      event.preventDefault();
+    }
+  }
+
+  /** @param {MouseEvent} event */
+  function onHandleClick(event) {
+    if (!available) return;
+    const keyboardClick = event.detail === 0;
+    if (open && !pinned) {
+      keyboardActive = false;
+      hide({ force: true });
+      return;
+    }
+    if (keyboardClick) keyboardActive = true;
+    show({ autoHide: !keyboardClick });
+  }
+
+  function isKeyboardFocus(active) {
+    if (!recentPointerInput) return true;
+    try {
+      return active instanceof HtmlElementCtor && active.matches(':focus-visible');
+    } catch {
+      return false;
+    }
+  }
+
+  function onFocusIn() {
+    if (!available) return;
+    if (!hasActiveFocus()) return;
+    const active = document.activeElement;
+    if (!isKeyboardFocus(active)) return;
+    keyboardActive = true;
+    clearTimer();
+    open = true;
+    render();
+  }
+
+  /** @param {FocusEvent} event */
+  function onFocusOut(event) {
+    const next = event.relatedTarget;
+    if (next instanceof NodeCtor && (dock.contains(next) || (pinned && videoControls.contains(next)))) return;
+    keyboardActive = false;
+    if (pinned) {
+      render();
+      return;
+    }
+    if (pointerInside) {
+      render();
+      scheduleHide(safeHideDelay);
+    } else {
+      hide({ force: true });
+    }
+  }
+
+  /** @param {PointerEvent} event */
+  function onDocumentPointerDown(event) {
+    recentPointerInput = true;
+    if (!open || pinned) return;
+    const target = event.target;
+    if (target instanceof NodeCtor && (dock.contains(target) || videoControls.contains(target))) {
+      if (!keyboardActive) scheduleHide(safeHideDelay);
+      return;
+    }
+    keyboardActive = false;
+    hide({ force: true });
+  }
+
+  function onDocumentKeyDown() {
+    recentPointerInput = false;
+  }
+
+  /** @param {KeyboardEvent} event */
+  function onDockKeyDown(event) {
+    if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing) return;
+    if (pinned || isFullscreen()) return;
+    if (!open) return;
+    event.preventDefault();
+    keyboardActive = false;
+    hide({ force: true });
+    if (document.activeElement instanceof HtmlElementCtor && dock.contains(document.activeElement)) {
+      document.activeElement.blur();
+    }
+  }
+
+  dock.addEventListener('pointerenter', onDockPointerEnter);
+  dock.addEventListener('pointermove', onDockPointerMove);
+  dock.addEventListener('pointerleave', onDockPointerLeave);
+  dock.addEventListener('focusin', onFocusIn);
+  dock.addEventListener('focusout', onFocusOut);
+  dock.addEventListener('keydown', onDockKeyDown);
+  videoControls.addEventListener('focusin', onFocusIn);
+  videoControls.addEventListener('focusout', onFocusOut);
+  handle.addEventListener('mousedown', onHandleMouseDown);
+  handle.addEventListener('click', onHandleClick);
+  document.addEventListener('pointerdown', onDocumentPointerDown, true);
+  document.addEventListener('keydown', onDocumentKeyDown, true);
+
+  render();
+
+  return {
+    setAvailable,
+    setPinned,
+    show,
+    hide,
+    reset,
+    isOpen: () => available && (open || pinned || keyboardActive),
+    destroy() {
+      destroyed = true;
+      clearTimer();
+      dock.removeEventListener('pointerenter', onDockPointerEnter);
+      dock.removeEventListener('pointermove', onDockPointerMove);
+      dock.removeEventListener('pointerleave', onDockPointerLeave);
+      dock.removeEventListener('focusin', onFocusIn);
+      dock.removeEventListener('focusout', onFocusOut);
+      dock.removeEventListener('keydown', onDockKeyDown);
+      videoControls.removeEventListener('focusin', onFocusIn);
+      videoControls.removeEventListener('focusout', onFocusOut);
+      handle.removeEventListener('mousedown', onHandleMouseDown);
+      handle.removeEventListener('click', onHandleClick);
+      document.removeEventListener('pointerdown', onDocumentPointerDown, true);
+      document.removeEventListener('keydown', onDocumentKeyDown, true);
+    },
+  };
+}
diff --git a/src/study/learning.js b/src/study/learning.js
index 9c55865..c2b91a1 100644
--- a/src/study/learning.js
+++ b/src/study/learning.js
@@ -93,6 +93,8 @@ export function createLearningView({
   const seekBackButton = byId('seek-back');
   const seekForwardButton = byId('seek-forward');
   const bilingualButton = byId('toggle-bilingual');
+  const captionVisibilityButton = byId('toggle-caption-visibility');
+  const captionVisibilityLabel = byId('toggle-caption-visibility-label');
   const watchSpeedSelect = /** @type {HTMLSelectElement | null} */ (byId('watch-speed'));
   const practiceHereButton = byId('practice-here');
   const savePositionButton = byId('save-position');
@@ -349,6 +351,7 @@ export function createLearningView({
   let navigationPausePending = false;
   let watchdog;
   let renderedCaption;
+  let captionTemporarilyHidden = false;
   let writeQueue = Promise.resolve();
   const captionSettings = setupCaptionSettings({ controls: byId('caption-settings'), caption, onChange: () => {
     showCaption();
@@ -357,6 +360,26 @@ export function createLearningView({
   const subtitleDisplay = setupSubtitleDisplay({ button: bilingualButton, onChange: () => {
     showCaption();
   } });
+  function renderCaptionVisibilityButton() {
+    if (!captionVisibilityButton) return;
+    const hidden = captionTemporarilyHidden;
+    captionVisibilityButton.setAttribute('aria-pressed', String(hidden));
+    captionVisibilityButton.setAttribute('aria-label', hidden ? 'Hiện lại phụ đề Elis' : 'Tạm ẩn phụ đề Elis');
+    captionVisibilityButton.title = hidden
+      ? 'Hiện lại phụ đề Elis theo cài đặt đã lưu'
+      : 'Tạm ẩn phụ đề Elis (giữ nguyên cài đặt đã lưu)';
+    const visibleIcon = captionVisibilityButton.querySelector('.icon-caption-visible');
+    const hiddenIcon = captionVisibilityButton.querySelector('.icon-caption-hidden');
+    if (visibleIcon instanceof SVGElement) visibleIcon.toggleAttribute('hidden', hidden);
+    if (hiddenIcon instanceof SVGElement) hiddenIcon.toggleAttribute('hidden', !hidden);
+    if (captionVisibilityLabel) captionVisibilityLabel.textContent = hidden ? 'Hiện chữ' : 'Ẩn chữ';
+  }
+  captionVisibilityButton?.addEventListener('click', () => {
+    captionTemporarilyHidden = !captionTemporarilyHidden;
+    renderCaptionVisibilityButton();
+    showCaption();
+  });
+  renderCaptionVisibilityButton();
   new document.defaultView.ResizeObserver(updateCaptionOverflow).observe(caption);

   const practicesCue = () => mode === 'dictation' || mode === 'review';
@@ -2029,7 +2052,7 @@ export function createLearningView({
     }
     const translation = episode && video?.translations?.[episode.id];
     const bilingual = subtitleDisplay.isBilingual();
-    const showing = mode === 'understand' && canShowVideo && !player.isAd && Boolean(playing);
+    const showing = mode === 'understand' && canShowVideo && !player.isAd && Boolean(playing) && !captionTemporarilyHidden;
     const vi = showing ? translation?.lines?.[playing.id]?.vi : undefined;
     const language = bilingual ? 'bilingual' : 'en';
     const text = showing ? playing.text ?? '' : '';
@@ -2364,6 +2387,10 @@ export function createLearningView({
       navigationPausePending = false;
       clearSeekPending();
       resetSpeedState();
+      if (captionTemporarilyHidden) {
+        captionTemporarilyHidden = false;
+        renderCaptionVisibilityButton();
+      }
       currentMs = null;
       renderedTime = undefined;
       playing = null;
diff --git a/tests/m2a_cases.js b/tests/m2a_cases.js
index 5daa806..c50c55c 100644
--- a/tests/m2a_cases.js
+++ b/tests/m2a_cases.js
@@ -1,4 +1,5 @@
 import { createLibrary } from '../src/storage/library.js';
+import { createFrameControls } from '../src/study/frame-controls.js';
 import { createLearningView } from '../src/study/learning.js';
 import { clampSeekTarget, SUBTITLE_DISPLAY_KEY } from '../src/study/view-controls.js';
 import { parseSrt } from '../src/subtitles/srt.js';
@@ -1122,3 +1123,354 @@ test('Nhiệm vụ 1–3 & bố cục DOM: tốc độ hai chiều, giữ nháp/
       frame.remove();
     }
   }));
+
+test('Fix 03 logic: điều khiển tự ẩn, ghim Tùy chọn học, chạm, bàn phím (Tab/Enter/Escape) và không tích lũy timer khi đổi video', async () => {
+  const frame = document.createElement('iframe');
+  document.body.append(frame);
+  try {
+    const win = frame.contentWindow;
+    const doc = win.document;
+    doc.body.append(doc.importNode(document.getElementById('study-workspace'), true));
+    const byId = id => doc.getElementById(id);
+
+    const activeTimers = new Set();
+    const realSetTimeout = win.setTimeout.bind(win);
+    const realClearTimeout = win.clearTimeout.bind(win);
+    win.setTimeout = (fn, delay) => {
+      const id = realSetTimeout(() => {
+        activeTimers.delete(id);
+        fn();
+      }, delay);
+      activeTimers.add(id);
+      return id;
+    };
+    win.clearTimeout = (id) => {
+      activeTimers.delete(id);
+      realClearTimeout(id);
+    };
+
+    const dock = byId('learning-frame-dock');
+    const handle = byId('frame-actions-handle');
+    const panel = byId('learning-frame-actions');
+    const fsBtn = byId('learning-fullscreen');
+    const controlsToggle = byId('fullscreen-controls-toggle');
+    const videoControls = byId('video-controls');
+    let inFullscreen = false;
+
+    const controller = createFrameControls({
+      document: doc,
+      dock,
+      handle,
+      panel,
+      videoControls,
+      isFullscreen: () => inFullscreen,
+      hideDelayMs: 40,
+      leaveDelayMs: 15,
+    });
+
+    // Disabled/unavailable before player ready.
+    equal([dock.dataset.available, dock.dataset.open, handle.disabled], ['false', 'false', true]);
+    controller.setAvailable(true);
+    fsBtn.disabled = false;
+    equal([dock.dataset.available, dock.dataset.open, handle.disabled], ['true', 'false', false]);
+
+    // Hover reveals and auto-hides after inactivity.
+    dock.dispatchEvent(new win.PointerEvent('pointerenter', { pointerType: 'mouse', bubbles: false }));
+    equal([dock.dataset.open, handle.getAttribute('aria-expanded')], ['true', 'true']);
+    expect(activeTimers.size <= 1, `Expected at most 1 active timer, got ${activeTimers.size}`);
+    await new Promise(resolve => realSetTimeout(resolve, 65));
+    equal([dock.dataset.open, activeTimers.size], ['false', 0]);
+
+    // Hover then leave auto-hides quickly.
+    dock.dispatchEvent(new win.PointerEvent('pointerenter', { pointerType: 'mouse', bubbles: false }));
+    equal(dock.dataset.open, 'true');
+    dock.dispatchEvent(new win.PointerEvent('pointerleave', { pointerType: 'mouse', bubbles: false }));
+    await new Promise(resolve => realSetTimeout(resolve, 35));
+    equal(dock.dataset.open, 'false');
+
+    // Pinned Study Options prevents auto-hide even after pointerleave and outside pointerdown.
+    inFullscreen = true;
+    controlsToggle.hidden = false;
+    controller.setPinned(true);
+    equal(dock.dataset.open, 'true');
+    dock.dispatchEvent(new win.PointerEvent('pointerleave', { pointerType: 'mouse', bubbles: false }));
+    doc.body.dispatchEvent(new win.PointerEvent('pointerdown', { pointerType: 'mouse', bubbles: true }));
+    await new Promise(resolve => realSetTimeout(resolve, 60));
+    equal(dock.dataset.open, 'true');
+    controller.setPinned(false);
+    await new Promise(resolve => realSetTimeout(resolve, 35));
+    equal(dock.dataset.open, 'false');
+
+    // Keyboard focus (Tab) keeps dock open indefinitely; Enter toggles; Escape collapses when not fullscreen.
+    inFullscreen = false;
+    win.focus();
+    handle.focus();
+    if (doc.activeElement !== handle) {
+      dock.dispatchEvent(new win.FocusEvent('focusin', { bubbles: true }));
+    }
+    equal(dock.dataset.open, 'true');
+    await new Promise(resolve => realSetTimeout(resolve, 60));
+    equal(dock.dataset.open, 'true');
+    handle.dispatchEvent(new win.MouseEvent('click', { bubbles: true, detail: 0 }));
+    equal(dock.dataset.open, 'false');
+    handle.dispatchEvent(new win.MouseEvent('click', { bubbles: true, detail: 0 }));
+    equal(dock.dataset.open, 'true');
+    handle.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
+    equal(dock.dataset.open, 'false');
+
+    // Touch tap opens and auto-hides; outside tap collapses immediately.
+    handle.dispatchEvent(new win.PointerEvent('pointerenter', { pointerType: 'touch', bubbles: false }));
+    equal(dock.dataset.open, 'false');
+    handle.dispatchEvent(new win.MouseEvent('click', { bubbles: true, detail: 1 }));
+    equal(dock.dataset.open, 'true');
+    doc.body.dispatchEvent(new win.PointerEvent('pointerdown', { pointerType: 'touch', bubbles: true }));
+    equal(dock.dataset.open, 'false');
+
+    // Repeated video-switch resets do not accumulate timers.
+    for (let i = 0; i < 5; i++) {
+      dock.dispatchEvent(new win.PointerEvent('pointerenter', { pointerType: 'mouse', bubbles: false }));
+      controller.reset();
+    }
+    equal([dock.dataset.open, activeTimers.size], ['false', 0]);
+
+    controller.destroy();
+    equal(activeTimers.size, 0);
+  } finally {
+    frame.remove();
+  }
+});
+
+test('Fix 03 DOM & phụ đề: không che bánh răng YouTube, ẩn không chặn chuột, co nền phụ đề, tạm ẩn/hiện giữ cài đặt, giữ nháp/focus và không đổi chiều cao video ở 1366/360/844 + toàn màn hình', () =>
+  withStudy(async ({ library, open, emitPlayer }) => {
+    const longEn = "He said he'd teach me the finger touch heart disintegrating move so I could use it on that kid who pushed me off the seesaw. Hey, I asked first and he said we'd practice wheelbarrow racing for the county fair.";
+    const longVi = '**Anais**: Anh ấy bảo sẽ dạy em tuyệt chiêu điểm huyệt phá tim để em xử đứa đã đẩy em khỏi cầu bập bênh.\n**Darwin**: Này, em nhờ trước mà! Anh ấy hứa sẽ tập đua xe cút kít với em để thi ở hội chợ quận!';
+    await library.upsertVideo(VIDEO_A);
+    await library.saveVideoSrt(VIDEO_A, parseSrt([
+      '1\n00:00:02,000 --> 00:00:05,000\nHello world.',
+      `2\n00:00:06,000 --> 00:00:12,000\n${longEn}`,
+      '3\n00:00:14,000 --> 00:00:18,000\nFinal line.',
+    ].join('\n\n')));
+    const savedA = await library.saveEpisode(VIDEO_A, { title: 'Tập Fix 03', startCueId: 'cue-1', endCueId: 'cue-3' });
+    const exported = await library.createTranslationExport(VIDEO_A, { episodeId: savedA.activeEpisodeId, schemaVersion: 2 });
+    await library.saveEpisodeTranslations(VIDEO_A, {
+      episodeId: savedA.activeEpisodeId,
+      rawText: JSON.stringify({
+        schemaVersion: 2,
+        exportId: exported.translationExports.at(-1).exportId,
+        videoId: VIDEO_A,
+        episodeId: savedA.activeEpisodeId,
+        srtVersion: 1,
+        part: 1,
+        totalParts: 1,
+        characters: {
+          Anais: { role: '', pronouns: '', color: '#EEA7CB' },
+          Darwin: { role: '', pronouns: '', color: '#FDA267' },
+        },
+        lines: [
+          { id: 'cue-1', vi: 'Xin chào thế giới.' },
+          { id: 'cue-2', vi: longVi },
+          { id: 'cue-3', vi: 'Câu cuối.' },
+        ],
+      }),
+    });
+
+    await library.upsertVideo(VIDEO_B);
+    await library.saveVideoSrt(VIDEO_B, parseSrt('1\n00:00:01,000 --> 00:00:04,000\nSecond video caption.'));
+    const savedB = await library.saveEpisode(VIDEO_B, { title: 'Tập B', startCueId: 'cue-1', endCueId: 'cue-1' });
+    await library.saveStudyProgress(VIDEO_B, { mode: 'understand', episodeId: savedB.activeEpisodeId, srtVersion: 1, cueId: 'cue-1' });
+
+    await open(async (page) => {
+      const { document: doc } = page;
+      const byId = id => doc.getElementById(id);
+      const hostFrame = [...document.querySelectorAll('iframe')].find(f => f.contentWindow === page);
+      expect(Boolean(hostFrame), 'Fixture host iframe must exist');
+      await waitFor(doc, () => !byId('learning-modes').hidden && byId('player-embed').firstElementChild);
+
+      const workspace = byId('study-workspace');
+      let fsActive = null;
+      Object.defineProperties(doc, {
+        fullscreenElement: { get: () => fsActive, configurable: true },
+        fullscreenEnabled: { value: true, configurable: true },
+      });
+      const setFs = (el) => {
+        fsActive = el;
+        doc.dispatchEvent(new page.Event('fullscreenchange'));
+      };
+      workspace.requestFullscreen = async () => setFs(workspace);
+      doc.exitFullscreen = async () => setFs(null);
+
+      emitPlayer(page, { event: 'onReady' });
+      byId('mode-understand').click();
+
+      const dock = byId('learning-frame-dock');
+      const handle = byId('frame-actions-handle');
+      const actions = byId('learning-frame-actions');
+      const fsBtn = byId('learning-fullscreen');
+      const controlsToggle = byId('fullscreen-controls-toggle');
+      const videoControls = byId('video-controls');
+      const player = byId('player');
+      const caption = byId('learning-caption');
+      const captionToggle = byId('toggle-caption-visibility');
+
+      // 1 & 2. Hidden controls must not block pointer events (elementFromPoint passes through to player/iframe).
+      equal([dock.dataset.available, dock.dataset.open], ['true', 'false']);
+      equal(page.getComputedStyle(actions).pointerEvents, 'none');
+      equal(page.getComputedStyle(fsBtn).pointerEvents, 'none');
+      const playerHeightHidden = player.getBoundingClientRect().height;
+      const hiddenFsRect = fsBtn.getBoundingClientRect();
+      const hitWhenHidden = doc.elementFromPoint(hiddenFsRect.left + hiddenFsRect.width / 2, hiddenFsRect.top + hiddenFsRect.height / 2);
+      expect(!actions.contains(hitWhenHidden), `Hidden fullscreen button must not intercept pointer: got #${hitWhenHidden?.id}`);
+
+      // Faint edge handle sits in outer top border of .video-card in normal mode, completely outside YouTube top-right gear.
+      const handleRect = handle.getBoundingClientRect();
+      const playerRect = player.getBoundingClientRect();
+      expect(handleRect.bottom <= playerRect.top + 2, `Idle handle should stay in outer border: handle.bottom=${handleRect.bottom}, player.top=${playerRect.top}`);
+      expect(handleRect.right < playerRect.right - 100, `Idle handle must stay away from top-right gear: handle.right=${handleRect.right}, player.right=${playerRect.right}`);
+
+      // Hovering dock reveals controls smoothly without changing player height, and stays clear of YouTube gear/menu.
+      dock.dispatchEvent(new page.PointerEvent('pointerenter', { pointerType: 'mouse', bubbles: false }));
+      equal(dock.dataset.open, 'true');
+      equal(page.getComputedStyle(actions).pointerEvents, 'auto');
+      equal(Math.round(player.getBoundingClientRect().height), Math.round(playerHeightHidden));
+      const openActionsRect = actions.getBoundingClientRect();
+      expect(openActionsRect.right < playerRect.right - 200,
+        `Revealed actions must stay clear of YouTube top-right gear at 1366px: actions.right=${openActionsRect.right}, player.right=${playerRect.right}`);
+      expect(openActionsRect.bottom < playerRect.bottom - 100,
+        `Revealed actions must stay clear of YouTube bottom-right menu: actions.bottom=${openActionsRect.bottom}, player.bottom=${playerRect.bottom}`);
+
+      // Short English caption shrinks tightly to content and does not block clicks anywhere.
+      emitPlayer(page, { event: 'infoDelivery', info: { currentTime: 3.0, playerState: 1, videoData: { video_id: VIDEO_A } } });
+      equal([caption.hidden, caption.textContent, caption.classList.contains('caption-scrollable')], [false, 'Hello world.', false]);
+      equal(page.getComputedStyle(caption).pointerEvents, 'none');
+      const shortCapRect = caption.getBoundingClientRect();
+      expect(shortCapRect.width < playerRect.width * 0.45,
+        `Short caption should shrink to content: width=${shortCapRect.width}, player=${playerRect.width}`);
+      expect(shortCapRect.right <= playerRect.right - 250,
+        `Short caption must clear right YouTube menu zone: caption.right=${shortCapRect.right}, player.right=${playerRect.right}`);
+      const hitMenuShort = doc.elementFromPoint(playerRect.right - 80, playerRect.bottom - 90);
+      expect(!caption.contains(hitMenuShort), `Short caption must not block YouTube menu zone: got #${hitMenuShort?.id}`);
+
+      // Long Bilingual caption at 1366x768 reserves right-side YouTube menu corridor AND keeps saved settings across temp hide/show.
+      const savedSize = byId('caption-size').value;
+      const savedOpacity = byId('caption-opacity').value;
+      const savedPlacement = byId('caption-placement').value;
+      try {
+        byId('caption-size').value = '125';
+        byId('caption-size').dispatchEvent(new page.Event('change', { bubbles: true }));
+        byId('caption-opacity').value = '55';
+        byId('caption-opacity').dispatchEvent(new page.Event('input', { bubbles: true }));
+        byId('caption-placement').value = 'high';
+        byId('caption-placement').dispatchEvent(new page.Event('change', { bubbles: true }));
+        byId('toggle-bilingual').click();
+        emitPlayer(page, { event: 'infoDelivery', info: { currentTime: 8.0, playerState: 1, videoData: { video_id: VIDEO_A } } });
+
+        const storedBeforeHide = page.localStorage.getItem('elis:caption-settings:1');
+        const longCapRect = caption.getBoundingClientRect();
+        expect(longCapRect.right <= playerRect.right - Math.min(290, playerRect.width * 0.32) + 2,
+          `Long caption at 1366px must reserve YouTube right menu zone: caption.right=${longCapRect.right}, player.right=${playerRect.right}`);
+        const hitMenuLong = doc.elementFromPoint(playerRect.right - 80, longCapRect.top + Math.min(40, longCapRect.height / 2));
+        expect(!caption.contains(hitMenuLong), `Long caption must not cover or block YouTube right zone: got #${hitMenuLong?.id}`);
+
+        // Temporary hide removes both visual cover and pointer blocking without touching saved settings.
+        captionToggle.click();
+        equal([
+          caption.hidden,
+          caption.classList.contains('caption-scrollable'),
+          captionToggle.getAttribute('aria-pressed'),
+          page.localStorage.getItem('elis:caption-settings:1'),
+          byId('toggle-bilingual').getAttribute('aria-pressed'),
+        ], [true, false, 'true', storedBeforeHide, 'true']);
+
+        // Show again restores exact language, scale, opacity, placement, and character colors.
+        captionToggle.click();
+        equal([
+          caption.hidden,
+          captionToggle.getAttribute('aria-pressed'),
+          caption.dataset.placement,
+          caption.style.getPropertyValue('--caption-scale'),
+          caption.style.getPropertyValue('--caption-opacity'),
+          Boolean(caption.querySelector('.caption-en') && caption.querySelector('.caption-vi')),
+          [...caption.querySelectorAll('.subtitle-speaker')].slice(0, 2).map(s => s.style.color),
+          page.localStorage.getItem('elis:caption-settings:1'),
+        ], [false, 'false', 'high', '1.25', '0.55', true, ['rgb(238, 167, 203)', 'rgb(253, 162, 103)'], storedBeforeHide]);
+
+        // Test 360x768 & 844x390 layout: zero horizontal overflow, actions stay clear of right gear, long caption scrolls at 360px.
+        for (const [width, height] of [[844, 390], [360, 768]]) {
+          hostFrame.style.width = `${width}px`;
+          hostFrame.style.height = `${height}px`;
+          expect(doc.documentElement.scrollWidth <= doc.documentElement.clientWidth + 1,
+            `Horizontal overflow at ${width}x${height}: ${doc.documentElement.scrollWidth} > ${doc.documentElement.clientWidth}`);
+          const pRect = player.getBoundingClientRect();
+          const aRect = actions.getBoundingClientRect();
+          expect(aRect.right < pRect.right - 56,
+            `Actions must stay clear of right gear at ${width}x${height}: actions.right=${aRect.right}, player.right=${pRect.right}`);
+          if (width === 844) {
+            const cRect = caption.getBoundingClientRect();
+            expect(cRect.right <= pRect.right - Math.min(290, pRect.width * 0.32) + 2,
+              `Long caption at 844x390 must reserve right menu corridor: caption.right=${cRect.right}, player.right=${pRect.right}`);
+          }
+          if (width === 360) {
+            byId('caption-size').value = '150';
+            byId('caption-size').dispatchEvent(new page.Event('change', { bubbles: true }));
+            expect(caption.scrollHeight > caption.clientHeight && caption.classList.contains('caption-scrollable'),
+              'Long caption at 360x768 150% must stay scrollable');
+            captionToggle.click();
+            equal([caption.hidden, caption.classList.contains('caption-scrollable')], [true, false]);
+            captionToggle.click();
+            equal(caption.hidden, false);
+          }
+        }
+      } finally {
+        hostFrame.style.width = '1366px';
+        hostFrame.style.height = '768px';
+        byId('caption-size').value = savedSize;
+        byId('caption-size').dispatchEvent(new page.Event('change', { bubbles: true }));
+        byId('caption-opacity').value = savedOpacity;
+        byId('caption-opacity').dispatchEvent(new page.Event('input', { bubbles: true }));
+        byId('caption-placement').value = savedPlacement;
+        byId('caption-placement').dispatchEvent(new page.Event('change', { bubbles: true }));
+        if (byId('toggle-bilingual').getAttribute('aria-pressed') === 'true') byId('toggle-bilingual').click();
+      }
+
+      // Fullscreen enter, Study Options pinned open, Escape closes menu then exits fullscreen cleanly.
+      fsBtn.click();
+      equal([doc.fullscreenElement === workspace, controlsToggle.hidden], [true, false]);
+      controlsToggle.click();
+      equal([videoControls.hidden, dock.dataset.open], [false, 'true']);
+      workspace.dispatchEvent(new page.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
+      equal([videoControls.hidden, doc.fullscreenElement === workspace, doc.activeElement === controlsToggle], [true, true, true]);
+      workspace.dispatchEvent(new page.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
+      equal(doc.fullscreenElement, null);
+
+      // Dictation & Review: hovering/toggling handle preserves draft text, selection, focus, and player height.
+      byId('mode-dictation').click();
+      if (byId('learning-sidebar').hidden) byId('learning-drawer-toggle').click();
+      const draft = byId('learning-draft');
+      draft.focus();
+      draft.value = 'Hello world';
+      draft.dispatchEvent(new page.Event('input', { bubbles: true }));
+      draft.setSelectionRange(2, 7);
+      const dictPlayerHeight = player.getBoundingClientRect().height;
+      dock.dispatchEvent(new page.PointerEvent('pointerenter', { pointerType: 'mouse', bubbles: false }));
+      handle.dispatchEvent(new page.MouseEvent('mousedown', { bubbles: true, cancelable: true }));
+      handle.click();
+      equal([
+        draft.value,
+        doc.activeElement === draft,
+        draft.selectionStart,
+        draft.selectionEnd,
+        Math.round(player.getBoundingClientRect().height),
+      ], ['Hello world', true, 2, 7, Math.round(dictPlayerHeight)]);
+
+      // Switching video resets temporary caption hide state and collapses dock.
+      byId('mode-understand').click();
+      captionToggle.click();
+      equal(captionToggle.getAttribute('aria-pressed'), 'true');
+      byId('library-toggle').click();
+      const videoBBtn = [...byId('video-library').querySelectorAll('button')].find(b => b.textContent.includes(VIDEO_B));
+      expect(Boolean(videoBBtn), 'Video B library button must exist');
+      videoBBtn.click();
+      await waitFor(doc, () => byId('video-id').textContent === VIDEO_B && !byId('watch-bar').hidden);
+      equal([captionToggle.getAttribute('aria-pressed'), dock.dataset.open], ['false', 'false']);
+    }, { width: 1366, height: 768 });
+  }));
```
