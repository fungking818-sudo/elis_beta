# Gói review Claude — Vá menu Thêm 360×768 & trả tiêu điểm (Mục 9.83)

- **Trạng thái:** Chờ review Claude.
- **Ngày:** 15/12/2026
- **Commit nền:** `967ee5e` (chuỗi từ `69f9351`)
- **Bản build kiểm tra:** `dist/` (50 tệp, khớp nguồn sau `python scripts/build.py`)

## 1. Phạm vi & tiêu chí nghiệm thu (Mục 9.83)

1. **Menu bảng luyện ở 360×768:** Giới hạn `max-height` theo không gian dọc thực bên trong `#learning-sidebar` để mọi lệnh (`Lưu vị trí`, `Tạm bỏ khỏi ôn vì nghi sai phụ đề`, `Xóa bài làm đoạn này`) cuộn và bấm được qua `elementFromPoint`, không tràn vùng cắt hay đẩy khung video / che ô gõ.
2. **Tiêu điểm sau khi chọn lệnh:** Mở `Thêm` bằng bàn phím rồi chọn `Lưu vị trí` trả tiêu điểm về nút `Thêm`; giữ tiêu điểm ở bảng/hộp xác nhận khi lệnh chủ động mở bề mặt mới (như `Xóa bài làm đoạn này` → `Hủy`); bấm ngoài hoặc `Tab` ra ngoài đóng menu và tôn trọng đích tiêu điểm mới.

## 2. Tóm tắt kiểm thử

- `python scripts/build.py`: **PASS** (`50 files`).
- `python -X utf8 artifacts/local/verification/review_982.py`: **3/3 PASS trên Chrome** và **3/3 PASS trên Edge**.
- Hồi quy toàn bộ (264 ca, gồm ca chính thức `Vá 9.83`, chạy cục bộ với hạn chờ 90 giây):
  - **Chrome:** `264 passed, 0 failed` (`36.03s`)
  - **Edge:** `264 passed, 0 failed` (`37.61s`)
- **Chưa xác minh:** Thao tác chạm tay vật lý trên màn hình cảm ứng thật và phiên xem YouTube có âm thanh thật trên video cụ thể của người học (như mục 9.82).

## 3. Câu hỏi review cho Claude

1. Tính `availHeight` và đặt/gỡ inline `max-height` trong `reposition()`/`close()` của `src/study/popover.js` có tình huống nào làm menu không cuộn được hoặc bị cắt trên khung siêu thấp không?
2. Quy tắc `focusStayedInMenu` khi bấm lệnh trong menu và `handleFocusOut` trên cả `toggle` lẫn `menu` có trường hợp nào kéo nhầm tiêu điểm hoặc không đóng menu khi chuyển tiêu điểm bằng bàn phím không?

## 4. Diff thực tế (so với `967ee5e`)

```diff
diff --git a/src/study/popover.js b/src/study/popover.js
index 7d0d98c..10179a3 100644
--- a/src/study/popover.js
+++ b/src/study/popover.js
@@ -45,20 +45,29 @@ export function createPopoverMenu({

     menu.dataset.align = 'end';
     menu.style.setProperty('--popover-shift-x', '0px');
+    menu.style.removeProperty('max-height');

     const toggleRect = toggle.getBoundingClientRect();
+    const spaceBelow = Math.max(0, maxBottom - (toggleRect.bottom + 6));
+    const spaceAbove = Math.max(0, (toggleRect.top - 6) - minTop);
     const wantUp = Boolean(preferUp());
     menu.dataset.placement = wantUp ? 'up' : 'down';

     let rect = menu.getBoundingClientRect();
-    if (!wantUp && rect.bottom > maxBottom && toggleRect.top - minTop > maxBottom - toggleRect.bottom) {
+    if (!wantUp && rect.bottom > maxBottom && spaceAbove > spaceBelow) {
       menu.dataset.placement = 'up';
       rect = menu.getBoundingClientRect();
-    } else if (wantUp && rect.top < minTop && maxBottom - toggleRect.bottom > toggleRect.top - minTop) {
+    } else if (wantUp && rect.top < minTop && spaceBelow > spaceAbove) {
       menu.dataset.placement = 'down';
       rect = menu.getBoundingClientRect();
     }

+    const availHeight = Math.floor(menu.dataset.placement === 'up' ? spaceAbove : spaceBelow);
+    if (availHeight > 0 && rect.height > availHeight) {
+      menu.style.maxHeight = `${Math.min(280, availHeight)}px`;
+      rect = menu.getBoundingClientRect();
+    }
+
     if (rect.left < minLeft) {
       menu.dataset.align = 'start';
       rect = menu.getBoundingClientRect();
@@ -87,6 +96,7 @@ export function createPopoverMenu({
     if (menu.hidden) return false;
     menu.hidden = true;
     menu.style.removeProperty('--popover-shift-x');
+    menu.style.removeProperty('max-height');
     toggle.setAttribute('aria-expanded', 'false');
     if (restoreFocus && !toggle.hidden && !toggle.disabled) {
       toggle.focus({ preventScroll: true });
@@ -148,16 +158,22 @@ export function createPopoverMenu({

   menu.addEventListener('click', (event) => {
     const btn = event.target?.closest?.('button');
-    if (btn && !btn.disabled) close({ restoreFocus: false });
+    if (!btn || btn.disabled) return;
+    const active = document.activeElement;
+    const focusStayedInMenu = Boolean(active && menu.contains(active));
+    close({ restoreFocus: focusStayedInMenu });
   });

-  menu.addEventListener('focusout', (event) => {
+  function handleFocusOut(event) {
+    if (!isOpen()) return;
     const next = event.relatedTarget;
     if (!next) return;
     if (!menu.contains(next) && !toggle.contains(next)) {
       close({ restoreFocus: false });
     }
-  });
+  }
+  toggle.addEventListener('focusout', handleFocusOut);
+  menu.addEventListener('focusout', handleFocusOut);

   function handleOutside(event) {
     if (!isOpen()) return;
diff --git a/tests/m2a_cases.js b/tests/m2a_cases.js
index 84f59b8..61f694b 100644
--- a/tests/m2a_cases.js
+++ b/tests/m2a_cases.js
@@ -2016,3 +2016,83 @@ test('Mục 9.81: tinh gọn Xem hiểu (Thêm), bố cục Nghe chép + xác nh
     const storedAfter = await library.getVideo(VIDEO_A);
     expect(Object.keys(storedAfter.notes ?? {}).length >= 1, 'Notes must survive dictation reset');
   }));
+
+test('Vá 9.83: elementFromPoint mọi lệnh trong menu bảng luyện ở 360×768 (sau cuộn) và trả tiêu điểm đúng sau Lưu vị trí / mở bảng / hộp xác nhận', () =>
+  withStudy(async ({ library, open, emitPlayer }) => {
+    await library.upsertVideo(VIDEO_A, { title: 'Video 983' });
+    await library.saveVideoSrt(VIDEO_A, parseSrt(makeSrt(['First sentence.', 'Second sentence.'])));
+    const { activeEpisodeId: episodeId } = await library.saveEpisode(VIDEO_A, { title: 'Tập 983', startCueId: 'cue-1', endCueId: 'cue-2' });
+    await library.saveStudyProgress(VIDEO_A, {
+      episodeId, srtVersion: 1, mode: 'understand', cueId: 'cue-1',
+      savedPosition: { episodeId, srtVersion: 1, cueId: 'cue-2', timeMs: 4300 },
+    });
+
+    // Case 1: Keyboard focus rules across both popovers.
+    await open(async (page) => {
+      const { document: doc } = page;
+      const byId = id => doc.getElementById(id);
+      await waitFor(doc, () => !byId('watch-bar').hidden && byId('player-embed').firstElementChild);
+      emitPlayer(page, { event: 'onReady' });
+      emitPlayer(page, { event: 'infoDelivery', info: { currentTime: 2.5, duration: 12, playerState: 2, videoData: { video_id: VIDEO_A } } });
+
+      // Watch menu -> Lưu vị trí returns focus to #watch-more-toggle.
+      byId('watch-more-toggle').focus();
+      byId('watch-more-toggle').dispatchEvent(new page.KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }));
+      byId('save-position').focus();
+      byId('save-position').click();
+      await new Promise(r => page.requestAnimationFrame(r));
+      equal([byId('watch-more-menu').hidden, doc.activeElement.id], [true, 'watch-more-toggle']);
+
+      // Tab / focusout to another control respects the new focus destination.
+      byId('watch-more-toggle').click();
+      equal(byId('watch-more-menu').hidden, false);
+      byId('practice-here').focus();
+      equal([byId('watch-more-menu').hidden, doc.activeElement.id], [true, 'practice-here']);
+
+      // Sidebar menu -> Lưu vị trí returns focus to #sidebar-more-toggle; Xóa bài keeps focus on Hủy.
+      byId('practice-here').click();
+      if (byId('learning-sidebar').hidden) byId('learning-drawer-toggle').click();
+      const draft = byId('learning-draft');
+      draft.value = 'Keep me';
+      draft.dispatchEvent(new page.Event('input', { bubbles: true }));
+
+      byId('sidebar-more-toggle').focus();
+      byId('sidebar-more-toggle').dispatchEvent(new page.KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }));
+      byId('sidebar-save-position').focus();
+      byId('sidebar-save-position').click();
+      await new Promise(r => page.requestAnimationFrame(r));
+      equal([byId('sidebar-more-menu').hidden, doc.activeElement.id], [true, 'sidebar-more-toggle']);
+
+      byId('sidebar-more-toggle').dispatchEvent(new page.KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }));
+      byId('learning-redo').focus();
+      byId('learning-redo').click();
+      equal([byId('sidebar-more-menu').hidden, byId('dictation-reset-confirm').hidden, doc.activeElement.id],
+        [true, false, 'dictation-reset-confirm-no']);
+      byId('dictation-reset-confirm-no').click();
+      equal([byId('dictation-reset-confirm').hidden, draft.value], [true, 'Keep me']);
+    }, { width: 1366, height: 768 });
+
+    // Case 2: Every item in #sidebar-more-menu is clickable via elementFromPoint at 360x768 after scrolling inside menu.
+    await open(async (page) => {
+      const { document: doc } = page;
+      const byId = id => doc.getElementById(id);
+      await waitFor(doc, () => !byId('watch-bar').hidden && byId('player-embed').firstElementChild);
+      emitPlayer(page, { event: 'onReady' });
+      emitPlayer(page, { event: 'infoDelivery', info: { currentTime: 2.5, duration: 12, playerState: 2, videoData: { video_id: VIDEO_A } } });
+      byId('practice-here').click();
+      if (byId('learning-sidebar').hidden) byId('learning-drawer-toggle').click();
+      byId('sidebar-more-toggle').scrollIntoView({ block: 'center', behavior: 'instant' });
+      await new Promise(r => page.requestAnimationFrame(r));
+      byId('sidebar-more-toggle').click();
+      const menu = byId('sidebar-more-menu');
+      for (const id of ['sidebar-save-position', 'cue-suspect-toggle', 'learning-redo']) {
+        const item = byId(id);
+        const mRect = menu.getBoundingClientRect();
+        const iRect = item.getBoundingClientRect();
+        if (iRect.bottom > mRect.bottom) menu.scrollTop += iRect.bottom - mRect.bottom + 4;
+        const b = item.getBoundingClientRect();
+        const hit = doc.elementFromPoint((b.left + b.right) / 2, (b.top + b.bottom) / 2);
+        expect(item.contains(hit), `${id} obscured by ${hit?.id || hit?.tagName}`);
+      }
+    }, { width: 360, height: 768 });
+  }));
```
