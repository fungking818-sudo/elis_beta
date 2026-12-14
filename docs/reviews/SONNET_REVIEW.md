# Gói review Claude — Tinh gọn điều khiển học (Mục 9.81)

- **Trạng thái:** Chờ review Claude.
- **Ngày:** 15/12/2026
- **Commit nền:** `69f9351`
- **Bản build kiểm tra:** `dist/` (50 tệp, khớp nguồn sau `python scripts/build.py`)

## 1. Phạm vi & tiêu chí nghiệm thu (Mục 9.81)

1. **2a.2 · Xem hiểu:** Gỡ `#watch-speed`, giữ `#learning-speed` ở bảng luyện (đồng bộ cả khi đổi tốc độ từ YouTube). Giữ trực tiếp trên `#watch-bar`: `Song ngữ`, `Ẩn/Hiện chữ`, `📌 Note`, `Luyện đoạn này` và nút `Thêm ▾` gom `Sổ Note`, `Lưu vị trí`, `Mở vị trí đã lưu`, `Kể lại`.
2. **2a.3 + 2b.1 · Nghe chép:** Ưu tiên từ trên xuống: thanh phát (`Nghe lại` + thời gian + `#learning-speed`) → ô nhập + gợi ý → `Trước · vị trí · Sau`. Đưa tổng kết số câu làm/bỏ qua vào `<details id="dictation-details">`. Đưa `Làm lại` khỏi hàng điều hướng vào mục phụ bảng luyện với tên `Xóa bài làm đoạn này`, mở hộp xác nhận riêng `#dictation-reset-confirm` (không dùng chung với `#dictation-confirm`), mặc định chọn `Hủy`, báo rõ phạm vi xóa, tự hủy khi bấm `Hủy`/`Esc`/đổi đoạn/tập/video/chế độ, kiểm tra đúng đối tượng trước khi reset, không xóa thẻ ôn hay Note.
3. **2b.2 + 2b.4 · Thao tác phụ bảng luyện:** Giữ gọn `☆/★` (`Ưu tiên ôn`) và `📌 Note` ở đầu bảng luyện; gom `Lưu vị trí` và `Tạm bỏ khỏi ôn vì nghi sai phụ đề` vào mục phụ `#sidebar-more-menu`; ẩn lệnh xóa bài trong Ôn tập; giữ khôi phục câu nghi sai (`#review-suspect-box`) và pha nghe trước khi hiện ô điền; Note không tự đánh sao và không lộ đáp án.

## 2. Tóm tắt kiểm thử

- `python scripts/build.py`: **PASS** (`50 files`).
- `git diff --check`: **PASS**.
- `python -X utf8 artifacts/local/verification/review_974.py`: **6/6 PASS**.
- `python -X utf8 artifacts/local/verification/review_977.py`: **5/5 PASS**.
- Kiểm tra UI trên Chrome thật (CDP + Fullscreen API thật `requestFullscreen()`) ở `1366×768`, `360×768`, `844×390` (cửa sổ thường & toàn màn hình): `#watch-speed` đã gỡ, `#learning-speed` = `1.5×` sau đổi bên YouTube, `Thêm ▾` ≥ `44×44 px`, mở menu không đổi chiều cao video, thứ tự Nghe chép đúng, không tràn ngang, `#sidebar-more-menu` và `#watch-more-menu` không bị cắt.
- Full regression suite (263 ca, hạn chờ 90 giây cục bộ):
  - **Chrome:** `263 passed, 0 failed` (`34.56s`)
  - **Edge:** `263 passed, 0 failed` (`36.02s`)
- **Chưa xác minh:** Thao tác chạm tay vật lý trên màn hình cảm ứng thật và phiên xem YouTube nhúng có âm thanh thật trên video cụ thể của người học.

## 3. Câu hỏi review cho Claude

1. Cơ chế định vị và đóng mở của `src/study/popover.js` (`pointerdown`, `click`, `focusout`, `Escape`, `ArrowUp/ArrowDown`, lật hướng `up`/`down` + dịch ngang `--popover-shift-x`) có góc cạnh nào dễ gây đóng nhầm hoặc kẹt tiêu điểm trên chuột, cảm ứng hoặc bàn phím không?
2. Hộp xác nhận xóa bài `#dictation-reset-confirm` (tách khỏi `#dictation-confirm`, kiểm tra khớp `videoId` / `episodeId` / `scope` / `cueId`) có lỗ hổng nào khiến người học xóa nhầm đoạn khác hoặc mất thẻ ôn / Sổ Note không?
3. Bố cục mới của `#watch-bar` và `#learning-sidebar` có xung đột nào với toàn màn hình Elis, thanh cuộn sidebar hoặc các chế độ Xem hiểu / Nghe chép / Ôn tập không?

## 4. Tệp mới: `src/study/popover.js`

```javascript
/**
 * Lightweight floating popover menu for compact Elis control groups.
 * Handles mouse, touch, keyboard (Tab / Arrow / Escape), outside dismiss,
 * and viewport/container clamping without pushing layout.
 */

export function createPopoverMenu({
  document,
  toggle,
  menu,
  getBoundary,
  preferUp = () => false,
  onBeforeOpen = null,
}) {
  if (!toggle || !menu) {
    return {
      isOpen: () => false,
      open: () => {},
      close: () => false,
      reposition: () => {},
    };
  }

  let openedByKeyboard = false;

  function visibleItems() {
    return [...menu.querySelectorAll('button')].filter((btn) => !btn.hidden && !btn.disabled);
  }

  function isOpen() {
    return !menu.hidden;
  }

  function reposition() {
    if (menu.hidden) return;
    const win = document.defaultView;
    const vw = win?.innerWidth ?? 1366;
    const vh = win?.innerHeight ?? 768;
    const boundaryEl = typeof getBoundary === 'function' ? getBoundary() : null;
    const bRect = boundaryEl?.getBoundingClientRect?.();
    const minLeft = bRect && bRect.width > 0 ? Math.max(6, bRect.left + 6) : 6;
    const maxRight = bRect && bRect.width > 0 ? Math.min(vw - 6, bRect.right - 6) : vw - 6;
    const minTop = bRect && bRect.height > 0 ? Math.max(6, bRect.top + 6) : 6;
    const maxBottom = bRect && bRect.height > 0 ? Math.min(vh - 6, bRect.bottom - 6) : vh - 6;

    menu.dataset.align = 'end';
    menu.style.setProperty('--popover-shift-x', '0px');

    const toggleRect = toggle.getBoundingClientRect();
    const wantUp = Boolean(preferUp());
    menu.dataset.placement = wantUp ? 'up' : 'down';

    let rect = menu.getBoundingClientRect();
    if (!wantUp && rect.bottom > maxBottom && toggleRect.top - minTop > maxBottom - toggleRect.bottom) {
      menu.dataset.placement = 'up';
      rect = menu.getBoundingClientRect();
    } else if (wantUp && rect.top < minTop && maxBottom - toggleRect.bottom > toggleRect.top - minTop) {
      menu.dataset.placement = 'down';
      rect = menu.getBoundingClientRect();
    }

    if (rect.left < minLeft) {
      menu.dataset.align = 'start';
      rect = menu.getBoundingClientRect();
    }
    let shiftX = 0;
    if (rect.right > maxRight) shiftX -= (rect.right - maxRight);
    if (rect.left + shiftX < minLeft) shiftX += (minLeft - (rect.left + shiftX));
    if (Math.abs(shiftX) >= 0.5) {
      menu.style.setProperty('--popover-shift-x', `${Math.round(shiftX)}px`);
    }
  }

  function open({ focusFirst = false } = {}) {
    if (toggle.disabled) return;
    onBeforeOpen?.();
    menu.hidden = false;
    toggle.setAttribute('aria-expanded', 'true');
    reposition();
    if (focusFirst) {
      const first = visibleItems()[0];
      first?.focus({ preventScroll: true });
    }
  }

  function close({ restoreFocus = false } = {}) {
    if (menu.hidden) return false;
    menu.hidden = true;
    menu.style.removeProperty('--popover-shift-x');
    toggle.setAttribute('aria-expanded', 'false');
    if (restoreFocus && !toggle.hidden && !toggle.disabled) {
      toggle.focus({ preventScroll: true });
    }
    return true;
  }

  toggle.addEventListener('pointerdown', () => {
    openedByKeyboard = false;
  });

  toggle.addEventListener('keydown', (event) => {
    if (event.isComposing) return;
    if (event.key === 'Enter' || event.key === ' ') {
      openedByKeyboard = true;
      return;
    }
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      openedByKeyboard = true;
      open({ focusFirst: true });
      return;
    }
    if (event.key === 'Escape' && isOpen()) {
      event.preventDefault();
      event.stopPropagation();
      close({ restoreFocus: true });
    }
  });

  toggle.addEventListener('click', () => {
    if (isOpen()) {
      close({ restoreFocus: false });
    } else {
      const shouldFocusFirst = openedByKeyboard;
      openedByKeyboard = false;
      open({ focusFirst: shouldFocusFirst });
    }
  });

  menu.addEventListener('keydown', (event) => {
    if (event.isComposing) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      close({ restoreFocus: true });
      return;
    }
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      const items = visibleItems();
      if (!items.length) return;
      event.preventDefault();
      const idx = items.indexOf(document.activeElement);
      const delta = event.key === 'ArrowDown' ? 1 : -1;
      const next = items[(idx + delta + items.length) % items.length];
      next?.focus({ preventScroll: true });
    }
  });

  menu.addEventListener('click', (event) => {
    const btn = event.target?.closest?.('button');
    if (btn && !btn.disabled) close({ restoreFocus: false });
  });

  menu.addEventListener('focusout', (event) => {
    const next = event.relatedTarget;
    if (!next) return;
    if (!menu.contains(next) && !toggle.contains(next)) {
      close({ restoreFocus: false });
    }
  });

  function handleOutside(event) {
    if (!isOpen()) return;
    const target = event.target;
    if (target instanceof document.defaultView.Node && (menu.contains(target) || toggle.contains(target))) return;
    close({ restoreFocus: false });
  }

  document.addEventListener('pointerdown', handleOutside, true);
  document.addEventListener('click', handleOutside, true);
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !event.isComposing && isOpen()) {
      event.preventDefault();
      close({ restoreFocus: true });
    }
  });
  document.defaultView?.addEventListener('resize', () => {
    if (isOpen()) reposition();
  });

  return { isOpen, open, close, reposition };
}

```

## 5. Diff thực tế (mã nguồn & giao diện so với `69f9351`)

```diff
diff --git a/public/study.css b/public/study.css
index c9d32cd..838dad2 100644
--- a/public/study.css
+++ b/public/study.css
@@ -395,12 +395,6 @@ summary:focus-visible { outline: 3px solid var(--focus); outline-offset: 2px; }
   padding: 4px;
   font-size: .82rem;
 }
-.watch-button.speed-select {
-  min-width: 64px;
-  min-height: 44px;
-  padding: 6px 8px;
-  font-size: .9rem;
-}
 .speed-select:disabled {
   opacity: .62;
   cursor: default;
@@ -421,12 +415,13 @@ summary:focus-visible { outline: 3px solid var(--focus); outline-offset: 2px; }
   border-radius: 8px;
   background: var(--background-primary);
 }
-.dictation-confirm p { font-weight: 600; font-size: .9rem; }
+.dictation-reset-confirm { border-color: var(--status-error); }
+.dictation-confirm p { font-weight: 600; font-size: .88rem; margin: 0; }
 .dictation-confirm button { min-height: 36px; padding: 4px 12px; font-size: .86rem; }
+.danger-button { border-color: var(--status-error); color: var(--status-error); }
 .learning-navigate {
-  display: flex;
-  flex-wrap: wrap;
-  justify-content: space-between;
+  display: grid;
+  grid-template-columns: auto minmax(0, 1fr) auto;
   align-items: center;
   gap: 6px;
   padding-top: 8px;
@@ -439,13 +434,13 @@ summary:focus-visible { outline: 3px solid var(--focus); outline-offset: 2px; }
   gap: 5px;
   min-width: 44px;
   min-height: 38px;
-  padding: 6px 8px;
+  padding: 6px 10px;
   border-color: var(--card-border);
   background: var(--background-primary);
   font-size: .84rem;
 }
 #learning-next[data-action="finish"] .learning-icon { display: none; }
-#learning-position { margin-inline-start: auto; font-size: .84rem; }
+#learning-position { text-align: center; font-size: .84rem; }
 #learning-clock { font-size: .8rem; }
 #learning-position, #learning-clock { font-variant-numeric: tabular-nums; white-space: nowrap; }
 #learning-progress { width: 100%; accent-color: var(--focus); }
@@ -494,7 +489,17 @@ summary:focus-visible { outline: 3px solid var(--focus); outline-offset: 2px; }
 .learning-icon::before { content: ""; border-block: 6px solid transparent; border-left: 10px solid currentColor; }
 .learning-icon--step::after { content: ""; inline-size: 2px; block-size: 12px; background: currentColor; }
 .learning-icon--previous { transform: scaleX(-1); }
-#dictation-actions { justify-content: space-between; }
+.dictation-details {
+  padding-top: 4px;
+  font-size: .82rem;
+}
+.dictation-details summary {
+  cursor: pointer;
+  color: var(--text-secondary);
+  font-weight: 600;
+  padding: 2px 0;
+}
+#dictation-actions { justify-content: space-between; margin-top: 4px; }
 #dictation-summary { font-size: .8rem; font-variant-numeric: tabular-nums; }
 .learning-lookup { display: flex; flex-wrap: wrap; gap: 6px; }
 .learning-lookup a {
@@ -519,9 +524,80 @@ summary:focus-visible { outline: 3px solid var(--focus); outline-offset: 2px; }
 .review-banner { display: grid; gap: 4px; padding: 8px 10px; border: 1px solid var(--card-border); border-radius: 8px; background: var(--background-primary); }
 .review-banner p { margin: 0; font-size: .88rem; }
 .review-meta { font-weight: 600; color: var(--text-primary); }
-.cue-flags { gap: 6px; flex-wrap: wrap; }
-.cue-flags button { font-size: .82rem; padding: 4px 8px; }
+.cue-flags { gap: 4px; flex-wrap: nowrap; align-items: center; }
+.sidebar-compact-btn {
+  display: inline-flex;
+  align-items: center;
+  justify-content: center;
+  min-width: 34px;
+  min-height: 34px;
+  padding: 4px 8px;
+  font-size: .8rem;
+  white-space: nowrap;
+}
 .cue-flags button[aria-pressed="true"] { border-color: var(--focus); font-weight: 650; }
+.sidebar-note-status { font-size: .8rem; }
+.popover-wrap { position: relative; display: inline-flex; }
+.popover-menu {
+  position: absolute;
+  z-index: 8;
+  inset-block-start: calc(100% + 6px);
+  inset-inline-end: 0;
+  min-width: 196px;
+  max-width: min(260px, calc(100vw - 20px));
+  max-height: min(60vh, 280px);
+  overflow-y: auto;
+  display: grid;
+  gap: 4px;
+  padding: 6px;
+  border: 1px solid var(--card-border);
+  border-radius: 10px;
+  background: var(--background-secondary);
+  box-shadow: 0 8px 20px rgb(0 0 0 / 22%);
+  transform: translateX(var(--popover-shift-x, 0px));
+}
+.popover-menu[hidden] { display: none; }
+.popover-menu[data-placement="up"] {
+  inset-block-start: auto;
+  inset-block-end: calc(100% + 6px);
+}
+.popover-menu[data-align="start"] {
+  inset-inline-start: 0;
+  inset-inline-end: auto;
+}
+.sidebar-more-menu {
+  min-width: 210px;
+  max-width: min(250px, calc(100vw - 64px));
+}
+.popover-item {
+  display: flex;
+  align-items: center;
+  width: 100%;
+  min-height: 38px;
+  padding: 6px 10px;
+  border: 1px solid transparent;
+  border-radius: 7px;
+  background: transparent;
+  color: var(--text-primary);
+  text-align: start;
+  font-size: .86rem;
+  white-space: normal;
+  line-height: 1.3;
+}
+.popover-item:hover:not(:disabled) {
+  border-color: var(--card-border);
+  background: var(--background-primary);
+}
+.popover-item[aria-pressed="true"] {
+  border-color: var(--focus);
+  font-weight: 650;
+}
+.popover-item-danger {
+  color: var(--status-error);
+}
+.popover-item-danger:hover:not(:disabled) {
+  border-color: var(--status-error);
+}
 .review-listen-box { display: grid; gap: 8px; padding: 10px; border: 1px dashed var(--card-border); border-radius: 8px; background: var(--background-primary); }
 .review-listen-box p { margin: 0; font-size: .9rem; }
 .review-listen-box button { justify-self: start; }
diff --git a/public/study.html b/public/study.html
index 3e3113c..37b2dd5 100644
--- a/public/study.html
+++ b/public/study.html
@@ -171,8 +171,21 @@
                 aria-valuemin="240" aria-valuemax="480" aria-valuenow="320"></div>
               <div class="learning-sidebar-header">
                 <h2 id="learning-heading">Nghe chép</h2>
+                <div id="cue-flags" class="row cue-flags" role="group" aria-label="Đánh dấu và thao tác phụ" hidden>
+                  <button id="cue-star-toggle" class="sidebar-compact-btn" type="button" aria-pressed="false" aria-label="Ưu tiên ôn" title="Ưu tiên ôn">☆</button>
+                  <button id="sidebar-note-save" class="sidebar-compact-btn" type="button" disabled aria-label="Ghi dấu câu đang luyện vào Sổ Note" title="Ghi dấu câu đang luyện vào Sổ Note">📌 Note</button>
+                  <div class="popover-wrap sidebar-more-wrap">
+                    <button id="sidebar-more-toggle" class="sidebar-compact-btn" type="button" aria-haspopup="true" aria-expanded="false" aria-controls="sidebar-more-menu" title="Thao tác phụ">Thêm ▾</button>
+                    <div id="sidebar-more-menu" class="popover-menu sidebar-more-menu" role="group" aria-label="Thao tác phụ cho đoạn đang luyện" hidden>
+                      <button id="sidebar-save-position" class="popover-item" type="button" title="Lưu vị trí câu này để mở lại">Lưu vị trí</button>
+                      <button id="cue-suspect-toggle" class="popover-item" type="button" aria-pressed="false" title="Tách câu nghi sai phụ đề khỏi hàng ôn thường">Tạm bỏ khỏi ôn vì nghi sai phụ đề</button>
+                      <button id="learning-redo" class="popover-item popover-item-danger" type="button" title="Xóa bài làm của đoạn này">Xóa bài làm đoạn này</button>
+                    </div>
+                  </div>
+                </div>
               </div>
               <div class="tool-form">
+                <span id="sidebar-note-status" class="secondary sidebar-note-status" role="status" hidden></span>
                 <div id="review-banner" class="review-banner" hidden>
                   <p id="review-queue-status" class="secondary" role="status"></p>
                   <p id="review-item-meta" class="review-meta" hidden></p>
@@ -213,13 +226,6 @@
                     </section>
                   </div>
                 </div>
-                <div id="cue-flags" class="row cue-flags" role="group" aria-label="Đánh dấu câu" hidden>
-                  <button id="cue-star-toggle" type="button" aria-pressed="false" title="Đánh sao ưu tiên ôn">☆ Đánh sao</button>
-                  <button id="cue-suspect-toggle" type="button" aria-pressed="false" title="Tách câu nghi sai phụ đề khỏi hàng ôn thường">Nghi sai phụ đề</button>
-                  <button id="sidebar-note-save" type="button" disabled aria-label="Ghi dấu câu đang luyện vào Sổ Note" title="Ghi dấu câu đang luyện vào Sổ Note">📌 Note</button>
-                  <button id="sidebar-save-position" type="button" title="Lưu vị trí câu này để mở lại">Lưu vị trí</button>
-                  <span id="sidebar-note-status" class="secondary" role="status" hidden></span>
-                </div>
                 <div class="learning-transport" role="group" aria-label="Phát đoạn luyện tập">
                   <button id="learning-replay" class="learning-icon-button primary" type="button" aria-label="Nghe lại" aria-keyshortcuts="Control+Enter" title="Nghe lại (Ctrl+Enter)"><span class="learning-icon" aria-hidden="true"></span></button>
                   <div class="learning-timeline">
@@ -261,9 +267,6 @@
                     <span id="learning-enter-hint" class="secondary" hidden><kbd>Enter</kbd> để kiểm tra</span>
                   </div>
                 </div>
-                <div id="dictation-actions" class="row" hidden>
-                  <span id="dictation-summary" class="secondary" role="status"></span>
-                </div>
                 <section id="dictation-feedback" hidden>
                   <p id="dictation-status" role="status"></p>
                   <p id="review-outcome-status" class="review-outcome" role="status" hidden></p>
@@ -284,24 +287,30 @@
                     <button id="dictation-confirm-no" class="primary" type="button">No</button>
                   </div>
                 </div>
+                <div id="dictation-reset-confirm" class="dictation-confirm dictation-reset-confirm" role="alertdialog" aria-labelledby="dictation-reset-confirm-text" hidden>
+                  <p id="dictation-reset-confirm-text"></p>
+                  <div class="row">
+                    <button id="dictation-reset-confirm-no" class="primary" type="button">Hủy</button>
+                    <button id="dictation-reset-confirm-yes" class="danger-button" type="button">Xóa bài làm đoạn này</button>
+                  </div>
+                </div>
                 <div class="learning-navigate" role="group" aria-label="Điều hướng câu luyện tập">
                   <button id="learning-previous" class="learning-nav-button" type="button" aria-label="Câu trước" title="Câu trước">
                     <span class="learning-icon learning-icon--step learning-icon--previous" aria-hidden="true"></span>
                     <span>Trước</span>
                   </button>
-                  <button id="learning-redo" class="learning-nav-button" type="button" aria-label="Làm lại câu này" title="Làm lại câu này">
-                    <svg class="ui-icon" viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
-                      <path d="M4 9a6 6 0 1 1 1.6 4.1"/>
-                      <path d="M4 4.5V9h4.5"/>
-                    </svg>
-                    <span>Làm lại</span>
-                  </button>
+                  <span id="learning-position"></span>
                   <button id="learning-next" class="learning-nav-button" type="button" aria-label="Câu sau" title="Câu sau" data-action="next">
                     <span id="learning-next-label">Sau</span>
                     <span class="learning-icon learning-icon--step" aria-hidden="true"></span>
                   </button>
-                  <span id="learning-position"></span>
                 </div>
+                <details id="dictation-details" class="dictation-details" hidden>
+                  <summary>Chi tiết tiến độ</summary>
+                  <div id="dictation-actions" class="row">
+                    <span id="dictation-summary" class="secondary" role="status"></span>
+                  </div>
+                </details>
                 <details id="review-suspect-box" class="review-suspect-box" hidden>
                   <summary id="review-suspect-summary">Câu nghi sai phụ đề (0)</summary>
                   <ul id="review-suspect-list" class="choice-list" aria-label="Danh sách câu nghi sai phụ đề"></ul>
@@ -332,16 +341,18 @@
               </svg>
               <span id="toggle-caption-visibility-label">Ẩn chữ</span>
             </button>
-            <select id="watch-speed" class="watch-button speed-select" aria-label="Tốc độ phát video" title="Chờ trình phát xác nhận tốc độ" disabled>
-              <option value="1">1×</option>
-            </select>
           </div>
           <div class="watch-bar-group">
             <button id="note-quick-save" class="watch-button" type="button" disabled aria-label="Ghi dấu câu đang phát vào Sổ Note" title="Ghi dấu câu đang phát vào Sổ Note">📌 Note</button>
-            <button id="notes-open" class="watch-button" type="button" title="Mở Sổ Note">Sổ Note</button>
-            <button id="save-position" class="watch-button" type="button" title="Lưu tập và câu đang xem để mở lại">Lưu vị trí</button>
-            <button id="restore-position" class="watch-button" type="button" hidden>Mở vị trí đã lưu</button>
-            <button id="retell-open" class="watch-button" type="button" disabled title="Kể lại nội dung tập bằng tiếng Anh">Kể lại</button>
+            <div class="popover-wrap watch-more-wrap">
+              <button id="watch-more-toggle" class="watch-button" type="button" aria-haspopup="true" aria-expanded="false" aria-controls="watch-more-menu" title="Thêm thao tác">Thêm ▾</button>
+              <div id="watch-more-menu" class="popover-menu watch-more-menu" role="group" aria-label="Thao tác bổ sung khi xem" hidden>
+                <button id="notes-open" class="popover-item" type="button" title="Mở Sổ Note">Sổ Note</button>
+                <button id="save-position" class="popover-item" type="button" title="Lưu tập và câu đang xem để mở lại">Lưu vị trí</button>
+                <button id="restore-position" class="popover-item" type="button" hidden>Mở vị trí đã lưu</button>
+                <button id="retell-open" class="popover-item" type="button" disabled title="Kể lại nội dung tập bằng tiếng Anh">Kể lại</button>
+              </div>
+            </div>
             <button id="practice-here" class="watch-button primary" type="button" disabled>Luyện đoạn này</button>
           </div>
         </div>
diff --git a/src/study/learning.js b/src/study/learning.js
index cd4f3e1..36e7831 100644
--- a/src/study/learning.js
+++ b/src/study/learning.js
@@ -6,6 +6,7 @@ import { renderLearningCaption, setupCaptionSettings } from './captions.js';
 import { analyzeDictation, checkDictation, nextDictationHint } from './dictation.js';
 import { buildDictationGroups, findDictationItem, parseDictationGroupId } from './dictation-groups.js';
 import { createPracticeDrawer } from './drawer.js';
+import { createPopoverMenu } from './popover.js';
 import {
   applyAiReviewSuggestion, auditReviewSuggestion, buildReviewQueue, classifyReviewOutcome,
   collectReviewCandidateBatch, isValidDateKey, localDateKey, MAX_NEW_PER_DAY, MAX_REVIEW_PER_DAY,
@@ -120,7 +121,8 @@ export function createLearningView({
   const bilingualButton = byId('toggle-bilingual');
   const captionVisibilityButton = byId('toggle-caption-visibility');
   const captionVisibilityLabel = byId('toggle-caption-visibility-label');
-  const watchSpeedSelect = /** @type {HTMLSelectElement | null} */ (byId('watch-speed'));
+  const watchMoreToggle = byId('watch-more-toggle');
+  const watchMoreMenuEl = byId('watch-more-menu');
   const practiceHereButton = byId('practice-here');
   const savePositionButton = byId('save-position');
   const restorePositionButton = byId('restore-position');
@@ -224,6 +226,8 @@ export function createLearningView({
   const cueFlags = byId('cue-flags');
   const cueStarToggle = byId('cue-star-toggle');
   const cueSuspectToggle = byId('cue-suspect-toggle');
+  const sidebarMoreToggle = byId('sidebar-more-toggle');
+  const sidebarMoreMenuEl = byId('sidebar-more-menu');
   const sidebarSavePositionButton = byId('sidebar-save-position');
   const reviewListenBox = byId('review-listen-box');
   const reviewReadyInputButton = byId('review-ready-input');
@@ -250,6 +254,7 @@ export function createLearningView({
   const words = byId('dictation-words');
   const showAnswer = byId('dictation-show-answer');
   const answer = byId('dictation-answer');
+  const dictationDetails = byId('dictation-details');
   const dictationActions = byId('dictation-actions');
   const dictationSummary = byId('dictation-summary');
   const dictationHints = byId('dictation-hints');
@@ -259,6 +264,10 @@ export function createLearningView({
   const confirmBox = byId('dictation-confirm');
   const confirmYesButton = byId('dictation-confirm-yes');
   const confirmNoButton = byId('dictation-confirm-no');
+  const resetConfirmBox = byId('dictation-reset-confirm');
+  const resetConfirmText = byId('dictation-reset-confirm-text');
+  const resetConfirmYesButton = byId('dictation-reset-confirm-yes');
+  const resetConfirmNoButton = byId('dictation-reset-confirm-no');
   const lookupNav = byId('learning-lookup');
   const lookupLinks = {
     oxford: byId('lookup-oxford'),
@@ -371,9 +380,27 @@ export function createLearningView({
   let pendingRate = null;
   let pendingRateTimer = null;
   let draftSelectionForSpeedPointer = null;
-  const speedSelects = [watchSpeedSelect, learningSpeedSelect].filter(Boolean);
+  const speedSelects = [learningSpeedSelect].filter(Boolean);
   /** @type {'next' | 'finish' | null} */
   let pendingConfirmAction = null;
+  /** @type {{videoId: string | null, episodeId: string | null, scope: string, cueId: string} | null} */
+  let pendingResetTarget = null;
+  const watchMoreMenu = createPopoverMenu({
+    document,
+    toggle: watchMoreToggle,
+    menu: watchMoreMenuEl,
+    getBoundary: () => document.fullscreenElement || document.documentElement,
+    preferUp: () => Boolean(document.fullscreenElement),
+    onBeforeOpen: () => sidebarMoreMenu.close(),
+  });
+  const sidebarMoreMenu = createPopoverMenu({
+    document,
+    toggle: sidebarMoreToggle,
+    menu: sidebarMoreMenuEl,
+    getBoundary: () => byId('learning-sidebar') || document.documentElement,
+    preferUp: () => false,
+    onBeforeOpen: () => watchMoreMenu.close(),
+  });
   let dictationItems = [];
   let spokenCues = [];
   let spokenSet = new Set();
@@ -1934,6 +1961,7 @@ export function createLearningView({
   }
 
   function openConfirm(action) {
+    closeResetConfirm();
     pendingConfirmAction = action;
     confirmBox.hidden = false;
     confirmNoButton.focus({ preventScroll: true });
@@ -1946,6 +1974,39 @@ export function createLearningView({
     if (restoreFocus && wasOpen) nextButton.focus({ preventScroll: true });
   }
 
+  function openResetConfirm() {
+    if (mode !== 'dictation' || !selected) return;
+    closeConfirm();
+    sidebarMoreMenu.close();
+    pendingResetTarget = {
+      videoId: video?.videoId ?? null,
+      episodeId: episode?.id ?? null,
+      scope,
+      cueId: selected.id,
+    };
+    const posLabel = cuePosition?.textContent?.trim() || selected.id;
+    if (resetConfirmText) {
+      resetConfirmText.textContent = `Xóa bài làm đoạn ${posLabel}? Sẽ xóa chữ đã gõ, kết quả chấm, gợi ý và lịch sử thử của riêng đoạn này. Không xóa thẻ ôn hay Sổ Note.`;
+    }
+    if (resetConfirmBox) {
+      resetConfirmBox.hidden = false;
+      resetConfirmNoButton?.focus({ preventScroll: true });
+    }
+  }
+
+  function closeResetConfirm(restoreFocus = false) {
+    const wasOpen = Boolean(resetConfirmBox && !resetConfirmBox.hidden);
+    pendingResetTarget = null;
+    if (resetConfirmBox) resetConfirmBox.hidden = true;
+    if (restoreFocus && wasOpen) {
+      if (sidebarMoreToggle && !sidebarMoreToggle.hidden && !sidebarMoreToggle.disabled) {
+        sidebarMoreToggle.focus({ preventScroll: true });
+      } else if (!input.hidden && !input.disabled) {
+        input.focus({ preventScroll: true });
+      }
+    }
+  }
+
   function armSeek(originMs, targetMs, mustLeaveOrigin = false) {
     finishNoteSeekStatus('cancelled');
     finishSavedPositionSeekStatus('cancelled');
@@ -2188,6 +2249,10 @@ export function createLearningView({
   }
 
   function renderMode() {
+    watchMoreMenu.close();
+    sidebarMoreMenu.close();
+    closeConfirm();
+    closeResetConfirm();
     const dictating = mode === 'dictation';
     const reviewing = mode === 'review';
     const practicing = dictating || reviewing;
@@ -2224,6 +2289,8 @@ export function createLearningView({
 
   function renderSelected(cue) {
     closeConfirm();
+    closeResetConfirm();
+    sidebarMoreMenu.close();
     clearHintOutput();
     selected = cue ?? null;
     if (mode === 'dictation' && selected) dictationPositions.set(scope, selected.id);
@@ -2265,14 +2332,20 @@ export function createLearningView({
     if (!cueFlags) return;
     const show = practicesCue() && Boolean(selected);
     cueFlags.hidden = !show;
-    if (!show) return;
+    if (!show) {
+      sidebarMoreMenu.close();
+      return;
+    }
     const card = currentReviewState().cards[selected.id];
     const starred = Boolean(card?.starred);
     const suspect = Boolean(card?.suspect);
     cueStarToggle.setAttribute('aria-pressed', String(starred));
-    cueStarToggle.textContent = starred ? '★ Đã đánh sao' : '☆ Đánh sao';
+    cueStarToggle.textContent = starred ? '★' : '☆';
+    cueStarToggle.setAttribute('aria-label', starred ? 'Bỏ ưu tiên ôn' : 'Ưu tiên ôn');
+    cueStarToggle.title = starred ? 'Đã ưu tiên ôn' : 'Ưu tiên ôn';
     cueSuspectToggle.setAttribute('aria-pressed', String(suspect));
-    cueSuspectToggle.textContent = suspect ? 'Đã tách (nghi sai)' : 'Nghi sai phụ đề';
+    cueSuspectToggle.textContent = suspect ? 'Bỏ đánh dấu nghi sai phụ đề' : 'Tạm bỏ khỏi ôn vì nghi sai phụ đề';
+    if (sidebarMoreToggle) sidebarMoreToggle.disabled = !selected;
     renderSavedPositionControls();
     renderNoteButtons();
   }
@@ -2321,6 +2394,7 @@ export function createLearningView({
       const isLast = !hasItem || reviewIndex >= reviewQueue.length - 1;
       cuePosition.textContent = hasItem ? `${reviewIndex + 1} / ${reviewQueue.length}` : '0 / 0';
       previousButton.disabled = !hasItem || reviewIndex <= 0;
+      redoButton.hidden = true;
       redoButton.disabled = true;
       nextButton.disabled = !hasItem;
       nextButton.dataset.action = isLast ? 'finish' : 'next';
@@ -2333,6 +2407,7 @@ export function createLearningView({
     const index = dictationItems.indexOf(selected);
     const isLast = index >= 0 && index >= dictationItems.length - 1;
     previousButton.disabled = index <= 0;
+    redoButton.hidden = !dictating;
     redoButton.disabled = !selected || !dictating;
     nextButton.disabled = index < 0;
     nextButton.dataset.action = isLast ? 'finish' : 'next';
@@ -2389,7 +2464,8 @@ export function createLearningView({
     const dictating = mode === 'dictation';
     const reviewing = mode === 'review';
     const practicing = dictating || reviewing;
-    dictationActions.hidden = !dictating || !cues.length;
+    if (dictationDetails) dictationDetails.hidden = !dictating || !cues.length;
+    if (dictationActions) dictationActions.hidden = !dictating || !cues.length;
     const canHint = practicing && Boolean(selected) && spokenSet.has(selected.id) && (!reviewing || reviewPhase === 'input');
     if (dictationHints) dictationHints.hidden = !practicing || !cues.length || (reviewing && reviewPhase !== 'input');
     if (hintLetterButton) hintLetterButton.disabled = !canHint;
@@ -2450,6 +2526,10 @@ export function createLearningView({
     savedPosition = nextVideo?.studyProgress?.savedPosition ?? null;
     const key = nextCues.length ? `${video.videoId}/${episode.id}/${episode.srtVersion}/${episode.startCueId}/${episode.endCueId}` : '';
     if (videoChanged) {
+      watchMoreMenu.close();
+      sidebarMoreMenu.close();
+      closeConfirm();
+      closeResetConfirm();
       cancelPlayback('video-change');
       navigationPausePending = false;
       clearSeekPending();
@@ -2475,11 +2555,14 @@ export function createLearningView({
       }
     }
     if (key !== scope) {
+      watchMoreMenu.close();
+      sidebarMoreMenu.close();
       invalidateRetellAi({ clearResult: false, closePreview: true });
       invalidateNotePracticeAi({ clearResult: true, closePreview: true });
       invalidateReviewAi({ clearResult: true, closePreview: true });
       scope = key;
       closeConfirm();
+      closeResetConfirm();
       clearSeekPending();
       if (activeNoteNavToken === null && pendingNoteSeek
         && (pendingNoteSeek.note.videoId !== video?.videoId || pendingNoteSeek.note.episodeId !== episode?.id)) {
@@ -2969,9 +3052,9 @@ export function createLearningView({
   savePositionButton?.addEventListener('click', saveCurrentPosition);
   sidebarSavePositionButton?.addEventListener('click', saveCurrentPosition);
   restorePositionButton?.addEventListener('click', () => { void restoreSavedPosition(); });
-  retellOpenButton?.addEventListener('click', () => openRetellPanel(null, retellOpenButton));
-  retellNudgeSpeak?.addEventListener('click', () => openRetellPanel('speak', retellOpenButton));
-  retellNudgeWrite?.addEventListener('click', () => openRetellPanel('write', retellOpenButton));
+  retellOpenButton?.addEventListener('click', () => openRetellPanel(null, watchMoreToggle ?? retellOpenButton));
+  retellNudgeSpeak?.addEventListener('click', () => openRetellPanel('speak', watchMoreToggle ?? retellOpenButton));
+  retellNudgeWrite?.addEventListener('click', () => openRetellPanel('write', watchMoreToggle ?? retellOpenButton));
   retellNudgeLater?.addEventListener('click', () => {
     if (retellNudge) retellNudge.hidden = true;
   });
@@ -3075,7 +3158,7 @@ export function createLearningView({
     if (document.activeElement === input) event.preventDefault();
   });
   sidebarNoteSaveButton?.addEventListener('click', () => { void quickSaveCurrentNote('sidebar'); });
-  notesOpenButton?.addEventListener('click', () => { void openNotesPanel(notesOpenButton); });
+  notesOpenButton?.addEventListener('click', () => { void openNotesPanel(watchMoreToggle ?? notesOpenButton); });
   notesCloseButton?.addEventListener('click', () => hideNotesPanel(true, { cancelOpen: true }));
   notesPracticeBackButton?.addEventListener('click', () => {
     invalidateNotePracticeAi({ clearResult: true, closePreview: true });
@@ -3148,6 +3231,7 @@ export function createLearningView({
     }
     if (mode !== 'dictation') return;
     closeConfirm();
+    closeResetConfirm();
     updateAttempt({ value: input.value, revealed: false, skipped: false });
     persistDictationDelta(selected.id, { value: input.value, skipped: false });
     if (!answer.hidden) renderDictationResult();
@@ -3163,12 +3247,14 @@ export function createLearningView({
   });
   replayButton.addEventListener('click', () => {
     closeConfirm();
+    closeResetConfirm();
     replay();
   });
   function applyHint(kind) {
     if (!practicesCue() || !selected || !spokenSet.has(selected.id)) return;
     if (mode === 'review' && (reviewPhase !== 'input' || !reviewTurn)) return;
     closeConfirm();
+    closeResetConfirm();
     const prevHints = mode === 'review' ? reviewTurn.hints : currentAttempt()?.hints ?? {};
     const hint = nextDictationHint(selected.text, input.value, prevHints, kind);
     if (!hint.ok) {
@@ -3217,9 +3303,20 @@ export function createLearningView({
   hintWordButton?.addEventListener('click', () => applyHint('word'));
 
   redoButton.addEventListener('click', () => {
-    closeConfirm();
+    openResetConfirm();
+  });
+  resetConfirmNoButton?.addEventListener('click', () => closeResetConfirm(true));
+  resetConfirmYesButton?.addEventListener('click', () => {
+    const target = pendingResetTarget;
+    closeResetConfirm();
+    if (!target || mode !== 'dictation' || !selected) return;
+    if (
+      (video?.videoId ?? null) !== target.videoId
+      || (episode?.id ?? null) !== target.episodeId
+      || scope !== target.scope
+      || selected.id !== target.cueId
+    ) return;
     clearHintOutput();
-    if (mode !== 'dictation' || !selected) return;
     const cueId = selected.id;
     dictationAttempts.get(scope)?.delete(cueId);
     persistDictationDelta(cueId, { reset: true });
@@ -3228,6 +3325,13 @@ export function createLearningView({
     renderTasks();
     input.focus({ preventScroll: true });
   });
+  resetConfirmBox?.addEventListener('keydown', (event) => {
+    if (event.key === 'Escape' && !event.isComposing) {
+      event.preventDefault();
+      event.stopPropagation();
+      closeResetConfirm(true);
+    }
+  });
   nextButton.addEventListener('click', () => {
     if (mode === 'review') {
       if (!selected) return;
@@ -3286,10 +3390,17 @@ export function createLearningView({
     if (!lookupNav.hidden) renderLookupLinks();
   });
   input.addEventListener('keydown', event => {
-    if (event.key === 'Escape' && !confirmBox.hidden && !event.isComposing) {
-      event.preventDefault();
-      closeConfirm(true);
-      return;
+    if (event.key === 'Escape' && !event.isComposing) {
+      if (resetConfirmBox && !resetConfirmBox.hidden) {
+        event.preventDefault();
+        closeResetConfirm(true);
+        return;
+      }
+      if (!confirmBox.hidden) {
+        event.preventDefault();
+        closeConfirm(true);
+        return;
+      }
     }
     if (event.key !== 'Enter' || event.isComposing) return;
     if (event.ctrlKey) {

```

## 6. Diff thực tế (kiểm thử so với `69f9351`)

```diff
diff --git a/tests/m1_dot2_cases.js b/tests/m1_dot2_cases.js
index 1f66465..ac37c01 100644
--- a/tests/m1_dot2_cases.js
+++ b/tests/m1_dot2_cases.js
@@ -2973,10 +2973,13 @@ test('Đợt 2a.4 Luồng gọn: Trước / Làm lại / Sau / Kết thúc confi
       input.dispatchEvent(new page.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
       equal([byId('dictation-summary').textContent, byId('mode-dictation').dataset.taskState],
         ['2 làm / 1 bỏ qua / 3', 'done']);
-      // Làm lại clears only cue 2 and hides feedback/answer/lookup without touching cue 1 or cue 3.
+      // Xóa bài làm đoạn này clears only cue 2 after confirmation, without touching cue 1 or cue 3.
       byId('dictation-show-answer').click();
       equal(byId('dictation-answer').hidden, false);
+      byId('sidebar-more-toggle').click();
       byId('learning-redo').click();
+      equal(byId('dictation-reset-confirm').hidden, false);
+      byId('dictation-reset-confirm-yes').click();
       equal([input.value, byId('dictation-feedback').hidden, byId('dictation-answer').hidden, byId('learning-lookup').hidden,
         byId('dictation-summary').textContent, byId('mode-dictation').dataset.taskState],
         ['', true, true, true, '1 làm / 1 bỏ qua / 3', 'active']);
diff --git a/tests/m2a_cases.js b/tests/m2a_cases.js
index 8ee974b..84f59b8 100644
--- a/tests/m2a_cases.js
+++ b/tests/m2a_cases.js
@@ -353,13 +353,16 @@ test('Đợt 2a.4: Làm lại clears only current cue without affecting translat
       equal([byId('dictation-confirm').hidden, doc.fullscreenElement === workspace, byId('learning-position').textContent],
         [true, true, '2 / 2']);
 
-      // Type wrong answer on cue 2, reveal answer, then click Làm lại -> clears only cue 2.
+      // Type wrong answer on cue 2, reveal answer, then confirm Xóa bài làm đoạn này -> clears only cue 2.
       input.value = 'Wrong text';
       input.dispatchEvent(new page.Event('input', { bubbles: true }));
       input.dispatchEvent(new page.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
       byId('dictation-show-answer').click();
       equal(byId('dictation-answer').hidden, false);
+      byId('sidebar-more-toggle').click();
       byId('learning-redo').click();
+      equal(byId('dictation-reset-confirm').hidden, false);
+      byId('dictation-reset-confirm-yes').click();
       equal([input.value, byId('dictation-answer').hidden, byId('dictation-summary').textContent],
         ['', true, '1 làm / 0 bỏ qua / 2']);
 
@@ -778,13 +781,13 @@ test('Nhiệm vụ 1–3 & bố cục DOM: tốc độ hai chiều, giữ nháp/
       await waitFor(doc, () => !byId('watch-bar').hidden && byId('player-embed').firstElementChild);
       equal(byId('learning-return-watch'), null);
 
-      const watchSpeed = byId('watch-speed');
+      equal(byId('watch-speed'), null);
       const learningSpeed = byId('learning-speed');
-      expect(Boolean(watchSpeed && learningSpeed), 'Both speed selects must exist');
-      equal([watchSpeed.disabled, learningSpeed.disabled], [true, true]);
+      expect(Boolean(learningSpeed), 'Learning speed select must exist');
+      equal(learningSpeed.disabled, true);
 
       emitPlayer(page, { event: 'onReady' });
-      // Video supporting only 1x keeps speed controls disabled.
+      // Video supporting only 1x keeps speed control disabled.
       emitPlayer(page, {
         event: 'initialDelivery',
         info: {
@@ -796,9 +799,9 @@ test('Nhiệm vụ 1–3 & bố cục DOM: tốc độ hai chiều, giữ nháp/
           videoData: { video_id: VIDEO_A },
         },
       });
-      equal([watchSpeed.disabled, learningSpeed.disabled, watchSpeed.value, learningSpeed.value], [true, true, '1', '1']);
+      equal([learningSpeed.disabled, learningSpeed.value], [true, '1']);
 
-      // Full rate list arrives -> both selects enable and show exact player options.
+      // Full rate list arrives -> learning speed enables and shows exact player options.
       emitPlayer(page, {
         event: 'infoDelivery',
         info: {
@@ -810,48 +813,47 @@ test('Nhiệm vụ 1–3 & bố cục DOM: tốc độ hai chiều, giữ nháp/
           videoData: { video_id: VIDEO_A },
         },
       });
-      equal([watchSpeed.disabled, learningSpeed.disabled], [false, false]);
-      equal([...watchSpeed.options].map(o => o.textContent), ['0.25×', '0.5×', '0.75×', '1×', '1.25×', '1.5×', '1.75×', '2×']);
+      equal(learningSpeed.disabled, false);
+      equal([...learningSpeed.options].map(o => o.textContent), ['0.25×', '0.5×', '0.75×', '1×', '1.25×', '1.5×', '1.75×', '2×']);
 
       // Request 0.75x while paused -> sends ONLY setPlaybackRate(0.75) (stays paused!), keeps confirmed '1' until player confirms.
       const beforeRateCmd = commands.length;
-      watchSpeed.value = '0.75';
-      watchSpeed.dispatchEvent(new page.Event('change', { bubbles: true }));
+      learningSpeed.value = '0.75';
+      learningSpeed.dispatchEvent(new page.Event('change', { bubbles: true }));
       const rateCmds = commands.slice(beforeRateCmd);
       equal(rateCmds.map(c => [c.func, c.args]), [['setPlaybackRate', [0.75]]]);
-      equal([watchSpeed.value, learningSpeed.value, watchSpeed.getAttribute('aria-busy')], ['1', '1', 'true']);
+      equal([learningSpeed.value, learningSpeed.getAttribute('aria-busy')], ['1', 'true']);
 
       // Periodic telemetry repeating old rate 1 keeps pending until player confirms 0.75.
       emitPlayer(page, {
         event: 'infoDelivery',
         info: { currentTime: 2.5, duration: 30, playerState: 2, playbackRate: 1, videoData: { video_id: VIDEO_A } },
       });
-      equal([watchSpeed.value, watchSpeed.getAttribute('aria-busy')], ['1', 'true']);
+      equal([learningSpeed.value, learningSpeed.getAttribute('aria-busy')], ['1', 'true']);
 
-      // Player confirms 0.75 via onPlaybackRateChange -> BOTH controls sync to 0.75.
+      // Player confirms 0.75 via onPlaybackRateChange -> control syncs to 0.75.
       emitPlayer(page, { event: 'onPlaybackRateChange', info: 0.75 });
-      equal([watchSpeed.value, learningSpeed.value, watchSpeed.getAttribute('aria-busy'), learningSpeed.getAttribute('aria-busy')],
-        ['0.75', '0.75', 'false', 'false']);
+      equal([learningSpeed.value, learningSpeed.getAttribute('aria-busy')], ['0.75', 'false']);
 
       // Changing speed while playing sends ONLY setPlaybackRate (does NOT pause!).
       emitPlayer(page, { event: 'infoDelivery', info: { currentTime: 3.0, duration: 30, playerState: 1, playbackRate: 0.75, videoData: { video_id: VIDEO_A } } });
       const beforePlayingRate = commands.length;
-      watchSpeed.value = '1.25';
-      watchSpeed.dispatchEvent(new page.Event('change', { bubbles: true }));
+      learningSpeed.value = '1.25';
+      learningSpeed.dispatchEvent(new page.Event('change', { bubbles: true }));
       equal(commands.slice(beforePlayingRate).map(c => [c.func, c.args]), [['setPlaybackRate', [1.25]]]);
       emitPlayer(page, { event: 'onPlaybackRateChange', info: 1.25 });
-      equal([watchSpeed.value, learningSpeed.value], ['1.25', '1.25']);
+      equal(learningSpeed.value, '1.25');
 
-      // Native YouTube menu change to 1.5x syncs both Elis controls without sending commands back.
+      // Native YouTube menu change to 1.5x in Xem hiểu syncs learning-speed without sending commands back.
       const beforeNative = commands.length;
       emitPlayer(page, { event: 'onPlaybackRateChange', info: 1.5 });
-      equal([watchSpeed.value, learningSpeed.value, commands.length], ['1.5', '1.5', beforeNative]);
+      equal([learningSpeed.value, commands.length], ['1.5', beforeNative]);
 
-      // Ad disables controls and preserves confirmed 1.5x when ad ends.
+      // Ad disables control and preserves confirmed 1.5x when ad ends.
       emitPlayer(page, { event: 'infoDelivery', info: { isAdPlaying: true, playbackRate: 1 } });
-      equal([watchSpeed.disabled, learningSpeed.disabled], [true, true]);
+      equal(learningSpeed.disabled, true);
       emitPlayer(page, { event: 'infoDelivery', info: { isAdPlaying: false, currentTime: 2.6, playerState: 1, videoData: { video_id: VIDEO_A } } });
-      equal([watchSpeed.disabled, learningSpeed.disabled, watchSpeed.value, learningSpeed.value], [false, false, '1.5', '1.5']);
+      equal([learningSpeed.disabled, learningSpeed.value], [false, '1.5']);
 
       // Switch to Nghe chép -> keeps 1.5x, drawer opens/closes independently.
       byId('mode-dictation').click();
@@ -878,7 +880,7 @@ test('Nhiệm vụ 1–3 & bố cục DOM: tốc độ hai chiều, giữ nháp/
       equal(commands.slice(beforeDictRate).map(c => [c.func, c.args]), [['setPlaybackRate', [0.5]]]);
       equal([draft.value, doc.activeElement === draft, draft.selectionStart, draft.selectionEnd], ["Today I'm very", true, 6, 9]);
       emitPlayer(page, { event: 'onPlaybackRateChange', info: 0.5 });
-      equal([watchSpeed.value, learningSpeed.value], ['0.5', '0.5']);
+      equal(learningSpeed.value, '0.5');
 
       // The native picker can close without sending change or a DOM key event.
       const nativeMatches = learningSpeed.matches.bind(learningSpeed);
@@ -930,7 +932,7 @@ test('Nhiệm vụ 1–3 & bố cục DOM: tốc độ hai chiều, giữ nháp/
       const beforeBack = commands.length;
       byId('mode-understand').click();
       equal(commands.slice(beforeBack).find(c => c.func === 'seekTo')?.args, [14, true]);
-      equal(watchSpeed.value, '0.5');
+      equal(learningSpeed.value, '0.5');
 
       // DOM layout checks across 1366x768, 360x768, 844x390 and narrow 240px sidebar.
       for (const [width, height] of [[1366, 768], [360, 768], [844, 390]]) {
@@ -939,8 +941,8 @@ test('Nhiệm vụ 1–3 & bố cục DOM: tốc độ hai chiều, giữ nháp/
         if (byId('mode-understand').getAttribute('aria-pressed') !== 'true') byId('mode-understand').click();
         expect(doc.documentElement.scrollWidth <= doc.documentElement.clientWidth + 1,
           `Horizontal overflow at ${width}x${height}: ${doc.documentElement.scrollWidth} > ${doc.documentElement.clientWidth}`);
-        const watchSpeedRect = watchSpeed.getBoundingClientRect();
-        expect(watchSpeedRect.width > 0 && watchSpeedRect.height > 0, `watch-speed visible at ${width}x${height}`);
+        const watchMoreRect = byId('watch-more-toggle').getBoundingClientRect();
+        expect(watchMoreRect.width > 0 && watchMoreRect.height > 0, `watch-more-toggle visible at ${width}x${height}`);
         const fsRect = byId('learning-fullscreen').getBoundingClientRect();
         expect(fsRect.width >= 32 && fsRect.width <= 48 && fsRect.height >= 32 && fsRect.height <= 48,
           `Fullscreen icon button compact at ${width}x${height}: ${fsRect.width}x${fsRect.height}`);
@@ -973,11 +975,11 @@ test('Nhiệm vụ 1–3 & bố cục DOM: tốc độ hai chiều, giữ nháp/
       await waitFor(doc, () => byId('player-embed').firstElementChild !== originalEmbed
         && Boolean(byId('player-embed').firstElementChild));
       emitPlayer(page, { event: 'onReady' }, 'https://www.youtube-nocookie.com');
-      equal([watchSpeed.disabled, learningSpeed.disabled, watchSpeed.value, learningSpeed.value], [true, true, '1', '1']);
+      equal([learningSpeed.disabled, learningSpeed.value], [true, '1']);
       emitPlayer(page, { event: 'infoDelivery', info: {
         playbackRate: 1, availablePlaybackRates: [0.5, 1], videoData: { video_id: VIDEO_A },
       } }, 'https://www.youtube-nocookie.com');
-      equal([watchSpeed.disabled, learningSpeed.disabled, watchSpeed.value, learningSpeed.value], [false, false, '1', '1']);
+      equal([learningSpeed.disabled, learningSpeed.value], [false, '1']);
     }, { width: 1366, height: 768 });
 
     // Speed must NOT be persisted in IndexedDB.
@@ -1003,21 +1005,21 @@ test('Nhiệm vụ 1–3 & bố cục DOM: tốc độ hai chiều, giữ nháp/
       const ep = { id: 'ep-1', title: 'A', startCueId: 'cue-1', endCueId: 'cue-3', startMs: 2000, endMs: 20000, srtVersion: 1 };
       learning.setContext({ videoId: VIDEO_A, srt: { version: 1, cues: ytSrt.cues }, episodes: [ep], studyProgress: { mode: 'understand', episodes: {} } }, ep, ytSrt.cues);
       learning.observe({ type: 'telemetry', currentTime: 2.5, duration: 30, playerState: 2, playbackRate: 1, availablePlaybackRates: [0.5, 1, 1.5], videoId: VIDEO_A, isAd: false }, true);
-      byId('watch-speed').value = '1.5';
-      byId('watch-speed').dispatchEvent(new Event('change', { bubbles: true }));
-      equal([byId('watch-speed').value, byId('watch-speed').getAttribute('aria-busy')], ['1', 'true']);
-      byId('watch-speed').value = '1.5';
-      byId('watch-speed').dispatchEvent(new Event('change', { bubbles: true }));
+      byId('learning-speed').value = '1.5';
+      byId('learning-speed').dispatchEvent(new Event('change', { bubbles: true }));
+      equal([byId('learning-speed').value, byId('learning-speed').getAttribute('aria-busy')], ['1', 'true']);
+      byId('learning-speed').value = '1.5';
+      byId('learning-speed').dispatchEvent(new Event('change', { bubbles: true }));
       equal(speedCommands, [1.5]);
       await new Promise(resolve => setTimeout(resolve, 35));
-      equal([byId('watch-speed').value, byId('watch-speed').getAttribute('aria-busy')], ['1', 'false']);
+      equal([byId('learning-speed').value, byId('learning-speed').getAttribute('aria-busy')], ['1', 'false']);
       learning.observe({ type: 'playbackRate', playbackRate: 1.5, availablePlaybackRates: [0.5, 1, 1.5], videoId: VIDEO_A, isAd: false }, true);
-      equal([byId('watch-speed').value, byId('learning-speed').value, byId('watch-speed').getAttribute('aria-busy')],
-        ['1.5', '1.5', 'false']);
+      equal([byId('learning-speed').value, byId('learning-speed').getAttribute('aria-busy')],
+        ['1.5', 'false']);
 
-      // Wrong video resets speed controls cleanly.
+      // Wrong video resets speed control cleanly.
       learning.observe({ type: 'playbackRate', playbackRate: 1.5, availablePlaybackRates: [1, 1.5], videoId: VIDEO_B, isAd: false }, false);
-      equal([byId('watch-speed').disabled, byId('learning-speed').disabled], [true, true]);
+      equal(byId('learning-speed').disabled, true);
     } finally {
       frame.remove();
     }
@@ -1833,3 +1835,184 @@ test('Vá 9.78: mở vị trí chờ xác nhận đích (khóa Luyện/Note, đ
       frame.remove();
     }
   }));
+
+test('Mục 9.81: tinh gọn Xem hiểu (Thêm), bố cục Nghe chép + xác nhận xóa câu đơn/nhóm, mục phụ bảng luyện và đo layout', () =>
+  withStudy(async ({ library, open, emitPlayer }) => {
+    // 3 cues: cue-1 + cue-2 merge into a Fix 02 group, cue-3 is a standalone cue.
+    const ytSrt = parseSrt(
+      '1\n00:00:02,000 --> 00:00:04,000\nIf I had known\n\n'
+      + '2\n00:00:04,000 --> 00:00:06,500\nyou were coming.\n\n'
+      + '3\n00:00:09,000 --> 00:00:12,000\nWe waited for you.\n',
+    );
+    ytSrt.sourceLabel = YOUTUBE_TRANSCRIPT_LABEL;
+    await library.upsertVideo(VIDEO_A, { title: 'Video 981' });
+    await library.saveVideoSrt(VIDEO_A, ytSrt);
+    const saved = await library.saveEpisode(VIDEO_A, { title: 'Tập 1', startCueId: 'cue-1', endCueId: 'cue-3' });
+    const episodeId = saved.activeEpisodeId;
+    await library.saveStudyProgress(VIDEO_A, { mode: 'understand' });
+
+    await open(async (page) => {
+      const { document: doc } = page;
+      const byId = id => doc.getElementById(id);
+      const hostFrame = [...document.querySelectorAll('iframe')].find(f => f.contentWindow === page);
+      await waitFor(doc, () => !byId('watch-bar').hidden && byId('player-embed').firstElementChild);
+
+      // Part 1: #watch-speed removed; direct watch-bar commands preserved; 4 secondary commands inside #watch-more-menu.
+      equal(byId('watch-speed'), null);
+      for (const id of ['toggle-bilingual', 'toggle-caption-visibility', 'note-quick-save', 'watch-more-toggle', 'practice-here']) {
+        expect(byId('watch-bar').contains(byId(id)) && !byId('watch-more-menu').contains(byId(id)), `${id} must be directly on watch-bar`);
+      }
+      for (const id of ['notes-open', 'save-position', 'restore-position', 'retell-open']) {
+        expect(byId('watch-more-menu').contains(byId(id)), `${id} must be inside watch-more-menu`);
+      }
+
+      emitPlayer(page, { event: 'onReady' });
+      emitPlayer(page, {
+        event: 'initialDelivery',
+        info: {
+          currentTime: 2.5, duration: 20, playerState: 2,
+          playbackRate: 1, availablePlaybackRates: [0.5, 0.75, 1, 1.25, 1.5],
+          videoData: { video_id: VIDEO_A },
+        },
+      });
+      // Native YouTube speed change in Xem hiểu syncs into #learning-speed.
+      emitPlayer(page, { event: 'onPlaybackRateChange', info: 1.5 });
+
+      // Open/close #watch-more-menu via click, outside click, keyboard ArrowDown & Escape, without pushing video height.
+      const playerH0 = byId('player').getBoundingClientRect().height;
+      byId('watch-more-toggle').click();
+      equal([byId('watch-more-menu').hidden, byId('watch-more-toggle').getAttribute('aria-expanded')], [false, 'true']);
+      equal(Math.round(byId('player').getBoundingClientRect().height), Math.round(playerH0));
+      byId('player').dispatchEvent(new page.PointerEvent('pointerdown', { bubbles: true }));
+      equal([byId('watch-more-menu').hidden, byId('watch-more-toggle').getAttribute('aria-expanded')], [true, 'false']);
+
+      byId('watch-more-toggle').focus();
+      byId('watch-more-toggle').dispatchEvent(new page.KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }));
+      equal([byId('watch-more-menu').hidden, byId('watch-more-menu').contains(doc.activeElement)], [false, true]);
+      doc.activeElement.dispatchEvent(new page.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
+      equal([byId('watch-more-menu').hidden, doc.activeElement === byId('watch-more-toggle')], [true, true]);
+
+      // Enter Nghe chép -> #learning-speed reflects 1.5x from YouTube.
+      byId('practice-here').click();
+      equal([byId('mode-dictation').getAttribute('aria-pressed'), byId('learning-speed').value], ['true', '1.5']);
+      equal(byId('watch-more-menu').hidden, true);
+
+      // Part 2: Priority order top-to-bottom: transport -> input -> navigate (Trước · pos · Sau), summary in collapsed <details>.
+      const transport = doc.querySelector('.learning-transport');
+      const input = byId('learning-draft');
+      const nav = doc.querySelector('.learning-navigate');
+      expect(transport.getBoundingClientRect().bottom <= input.getBoundingClientRect().top + 2, 'Transport must precede input');
+      expect(input.getBoundingClientRect().bottom <= nav.getBoundingClientRect().top + 2, 'Input must precede navigation');
+      equal(nav.contains(byId('learning-redo')), false);
+      expect(byId('sidebar-more-menu').contains(byId('learning-redo')), 'learning-redo must be inside sidebar-more-menu');
+      equal([byId('dictation-details').hidden, byId('dictation-details').open], [false, false]);
+      equal(byId('learning-position').textContent, '1 / 2'); // Item 1 is merged group (cue-1 + cue-2), Item 2 is single cue-3.
+
+      // Star + Note on grouped item 1, type + check + hint -> test reset confirmation & cancellation.
+      byId('cue-star-toggle').click();
+      equal([byId('cue-star-toggle').getAttribute('aria-pressed'), byId('cue-star-toggle').textContent], ['true', '★']);
+      byId('sidebar-note-save').click();
+      await waitFor(doc, () => (byId('sidebar-note-status').textContent || '').includes('Đã ghi dấu'));
+      equal(byId('dictation-answer').hidden, true); // Note never reveals answer!
+
+      input.focus();
+      input.value = 'If I had';
+      input.dispatchEvent(new page.Event('input', { bubbles: true }));
+      input.dispatchEvent(new page.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
+      byId('dictation-hint-letter').click();
+      equal(byId('dictation-hint-output').hidden, false);
+
+      // Open Xóa bài làm đoạn này -> default focus Hủy, separate from Skip confirm.
+      byId('sidebar-more-toggle').click();
+      byId('learning-redo').click();
+      equal([
+        byId('dictation-reset-confirm').hidden,
+        byId('dictation-confirm').hidden,
+        doc.activeElement === byId('dictation-reset-confirm-no'),
+      ], [false, true, true]);
+      expect(byId('dictation-reset-confirm-text').textContent.includes('chữ đã gõ'), byId('dictation-reset-confirm-text').textContent);
+
+      // Cancel via Hủy -> keeps draft & result.
+      byId('dictation-reset-confirm-no').click();
+      equal([byId('dictation-reset-confirm').hidden, input.value, byId('dictation-feedback').hidden], [true, 'If I had', false]);
+
+      // Cancel via Escape -> keeps draft & result.
+      byId('sidebar-more-toggle').click();
+      byId('learning-redo').click();
+      byId('dictation-reset-confirm-no').dispatchEvent(new page.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
+      equal([byId('dictation-reset-confirm').hidden, input.value], [true, 'If I had']);
+
+      // Switching segment cancels reset confirm without deleting item 1.
+      byId('sidebar-more-toggle').click();
+      byId('learning-redo').click();
+      byId('learning-next').click(); // Opens Skip confirm -> closes reset confirm!
+      equal([byId('dictation-reset-confirm').hidden, byId('dictation-confirm').hidden], [true, false]);
+      byId('dictation-confirm-no').click();
+
+      // Switching mode cancels reset confirm without deleting item 1.
+      byId('sidebar-more-toggle').click();
+      byId('learning-redo').click();
+      byId('mode-understand').click();
+      equal(byId('dictation-reset-confirm').hidden, true);
+      byId('mode-dictation').click();
+      equal(input.value, 'If I had');
+
+      // Confirm reset on grouped item 1 -> clears ONLY dictation of item 1, preserves star & Note!
+      byId('sidebar-more-toggle').click();
+      byId('learning-redo').click();
+      byId('dictation-reset-confirm-yes').click();
+      equal([input.value, byId('dictation-feedback').hidden, byId('dictation-hint-output').hidden], ['', true, true]);
+      equal(byId('cue-star-toggle').getAttribute('aria-pressed'), 'true'); // Review star untouched!
+
+      // Move to single cue item 2 -> type, check, cancel then confirm reset -> clears single cue cleanly.
+      byId('learning-next').click();
+      byId('dictation-confirm-yes').click();
+      equal(byId('learning-position').textContent, '2 / 2');
+      input.value = 'We waited';
+      input.dispatchEvent(new page.Event('input', { bubbles: true }));
+      input.dispatchEvent(new page.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
+      byId('sidebar-more-toggle').click();
+      byId('learning-redo').click();
+      byId('dictation-reset-confirm-yes').click();
+      equal([input.value, byId('dictation-feedback').hidden], ['', true]);
+
+      // Part 3: Suspect toggle in sidebar-more-menu + restore in Ôn tập + no reset in Ôn tập + listen-first preserved.
+      byId('sidebar-more-toggle').click();
+      byId('cue-suspect-toggle').click();
+      equal(byId('cue-suspect-toggle').getAttribute('aria-pressed'), 'true');
+      byId('mode-review').click();
+      equal([byId('learning-redo').hidden, byId('review-suspect-box').hidden], [true, false]);
+      // Restore suspect cue in Ôn tập.
+      byId('review-suspect-list').querySelector('button').click();
+      equal(byId('review-suspect-box').hidden, true);
+      // Listen-first phase preserved when review queue has an item (item 1 is starred!).
+      equal([byId('review-listen-box').hidden, byId('dictation-input-wrap').hidden], [false, true]);
+
+      // Layout measurements across 1366x768, 360x768, 844x390 with popovers open in normal mode.
+      for (const [width, height] of [[1366, 768], [360, 768], [844, 390]]) {
+        hostFrame.style.width = `${width}px`;
+        hostFrame.style.height = `${height}px`;
+        byId('mode-understand').click();
+        byId('watch-more-toggle').click();
+        const wmRect = byId('watch-more-menu').getBoundingClientRect();
+        expect(wmRect.width > 0 && wmRect.left >= 0 && wmRect.right <= width + 1,
+          `watch-more-menu clipped at ${width}x${height}: [${wmRect.left}, ${wmRect.right}]`);
+        byId('watch-more-toggle').click();
+
+        byId('mode-dictation').click();
+        if (byId('learning-sidebar').hidden) byId('learning-drawer-toggle').click();
+        byId('sidebar-more-toggle').click();
+        const smRect = byId('sidebar-more-menu').getBoundingClientRect();
+        expect(smRect.width > 0 && smRect.left >= 0 && smRect.right <= width + 1,
+          `sidebar-more-menu clipped at ${width}x${height}: [${smRect.left}, ${smRect.right}]`);
+        byId('sidebar-more-toggle').click();
+        expect(doc.documentElement.scrollWidth <= doc.documentElement.clientWidth + 1,
+          `Horizontal overflow at ${width}x${height}`);
+      }
+      await new Promise(resolve => setTimeout(resolve, 60));
+    }, { width: 1366, height: 768 });
+
+    // Confirm Note was NOT deleted by dictation reset!
+    const storedAfter = await library.getVideo(VIDEO_A);
+    expect(Object.keys(storedAfter.notes ?? {}).length >= 1, 'Notes must survive dictation reset');
+  }));
diff --git a/tests/m2b1_cases.js b/tests/m2b1_cases.js
index cb82cf3..1793538 100644
--- a/tests/m2b1_cases.js
+++ b/tests/m2b1_cases.js
@@ -308,8 +308,10 @@ test('Đợt 2b.1 vá: Enter hides obsolete hint while preserving hint history,
         equal(entryOf(afterThirdEnter)?.hints, { '1': { letters: 1 } });
         equal(entryOf(afterThirdEnter)?.firstResult?.wrongWords, 1);
 
-        // Làm lại intentionally resets the cue entry in IndexedDB.
+        // Xóa bài làm đoạn này intentionally resets the cue entry in IndexedDB after confirmation.
+        a.byId('sidebar-more-toggle').click();
         a.byId('learning-redo').click();
+        a.byId('dictation-reset-confirm-yes').click();
         await waitForSaved(library, VIDEO_A, v => entryOf(v) === undefined);
       });
     });
@@ -380,9 +382,11 @@ test('Đợt 2b.1 vá hai tab: gõ nháp ở tab cũ không ghi đè kết quả
         equal(entryOf(afterDraft)?.attempts, 2);
         equal(entryOf(afterDraft)?.hints, { '1': { letters: 1 } });
 
-        // Case 2: Tab A clicks Làm lại (deletes cue-1) -> Tab B (still holding stale history) types a draft.
+        // Case 2: Tab A confirms Xóa bài làm đoạn này (deletes cue-1) -> Tab B (still holding stale history) types a draft.
         // Tab B must save ONLY { value: 'Leave it' } and NOT resurrect checkedValue/attempts/firstResult/lastResult/hints!
+        a.byId('sidebar-more-toggle').click();
         a.byId('learning-redo').click();
+        a.byId('dictation-reset-confirm-yes').click();
         await waitForSaved(library, VIDEO_A, v => entryOf(v) === undefined);
 
         b.type('Leave it');
diff --git a/tests/m2b3_cases.js b/tests/m2b3_cases.js
index 2e277ed..a4ee742 100644
--- a/tests/m2b3_cases.js
+++ b/tests/m2b3_cases.js
@@ -198,13 +198,14 @@ test('Đợt 2b.3 điểm vào & gợi ý cuối tập: chỉ nhắc 1 lần khi
 
       // Manual open works before watched and does NOT mark watched.
       equal(byId('retell-open').disabled, false);
+      byId('watch-more-toggle').click();
       byId('retell-open').click();
       equal(byId('retell-panel').hidden, false);
       byId('retell-copy-speak').click();
       await waitFor(doc, () => byId('retell-copy-status').textContent.includes('Đã sao chép'));
       expect(copied[0].includes('We solved the puzzle.'), 'Speak prompt should contain English source');
       byId('retell-close').click();
-      equal([byId('retell-panel').hidden, doc.activeElement === byId('retell-open')], [true, true]);
+      equal([byId('retell-panel').hidden, doc.activeElement === byId('watch-more-toggle')], [true, true]);
       equal(byId('mode-understand').dataset.taskState, 'active'); // still not marked watched!
 
       // Continuous play across end of episode (endMs = 5500) -> nudge appears ONCE without opening panel or stealing focus.

```
