# SONNET_REVIEW — Vá bảy vấn đề Đợt 2b.4 mục 9.36 (trên nền `64c1c01`)

**Trạng thái:** Chờ review (đã commit local, chưa push — Codex chạy lại `--pointer` và push).  
**Phạm vi:** Vá cả 7 vấn đề mục `9.36` trong `docs/superpowers/plans/2026-12-06-de-xuat-luong-hoc-gon.md`. Không sửa script kiểm tra của Codex, không mở rộng phạm vi.

---

## 1. Diff thực tế các nhánh thay đổi

### `src/storage/library.js` — `revision` ngẫu nhiên & kiểm tra `expectedRevision` trong giao dịch

```diff
--- a/src/storage/library.js
+++ b/src/storage/library.js
@@ -917,6 +917,19 @@
+  function newNoteRevision() {
+    return typeof crypto?.randomUUID === 'function'
+      ? crypto.randomUUID()
+      : `rev-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
+  }
+  function noteConflictError(message) {
+    const error = new Error(message);
+    error.code = 'NOTE_CONFLICT';
+    return error;
+  }
...
-      const note = { id: ..., noteKey, videoId: ... };
+      const note = { id: ..., noteKey, revision: newNoteRevision(), videoId: ... };
...
-  function updateNotePhrase(videoId, { noteKey, phrase }) {
+  function updateNotePhrase(videoId, { noteKey, phrase, expectedRevision }) {
     return changeSavedVideo(videoId, (video) => {
       const existing = video.notes?.[noteKey];
-      if (!existing) throw new Error('Không tìm thấy Note này trong sổ.');
+      if (!existing) {
+        throw expectedRevision !== undefined
+          ? noteConflictError('Note này đã bị xóa ở tab khác.')
+          : new Error('Không tìm thấy Note này trong sổ.');
+      }
+      if (expectedRevision !== undefined && (existing.revision ?? null) !== expectedRevision) {
+        throw noteConflictError('Note đã thay đổi ở tab khác. Hãy xem bản mới trước khi lưu.');
+      }
-      const updated = { ...existing, updatedAt: Date.now() };
+      const updated = { ...existing, revision: newNoteRevision(), updatedAt: Date.now() };
...
-  function deleteNote(videoId, { noteKey }) {
+  function deleteNote(videoId, { noteKey, expectedRevision }) {
     return changeSavedVideo(videoId, (video) => {
       const existing = video.notes?.[noteKey];
       if (!existing) return undefined;
+      if (expectedRevision !== undefined && (existing.revision ?? null) !== expectedRevision) {
+        throw noteConflictError('Note đã thay đổi hoặc được tạo lại ở tab khác. Hãy xem lại trước khi xóa.');
+      }
```

### `src/study/learning.js` — Chờ xác nhận tua `armSeek`, hủy mở khi rời đi, chặn quảng cáo & giữ focus chuột

```diff
--- a/src/study/learning.js
+++ b/src/study/learning.js
@@ -470,6 +470,11 @@
+  function cancelPendingNoteOpen() {
+    noteOpenToken++;
+    activeNoteNavToken = null;
+    pendingNoteSeek = null;
+  }
...
-    const canSidebarNote = practicesCue() && Boolean(episode) && Boolean(selected) && Boolean(noteStore);
+    const canSidebarNote = practicesCue() && Boolean(episode) && Boolean(selected) && Boolean(noteStore)
+      && player.isAd !== true && !seekPending;
...
+  function dispatchConfirmedNoteSeek(note) {
+    const targetMs = note.startMs;
+    if (!player.ready || player.isAd === true || !player.seekTo(targetMs / 1000)) return false;
+    if (currentMs === null || targetMs !== currentMs) {
+      armSeek(currentMs, targetMs, false);
+    }
+    hideNotesPanel(false);
+    if (noteQuickStatus) {
+      noteQuickStatus.textContent = `Đang mở đoạn: ${formatNoteMeta(note)}…`;
+      noteQuickStatus.hidden = false;
+    }
+    return true;
+  }
...
+  sidebarNoteSaveButton?.addEventListener('mousedown', (event) => {
+    if (document.activeElement === input) event.preventDefault();
+  });
+  notesCloseButton?.addEventListener('click', () => hideNotesPanel(true, { cancelOpen: true }));
```

---

## 2. Kết quả kiểm thử

| Kiểm tra | Kết quả | Thời gian |
|---|---|---|
| `python scripts/build.py` | **Exit 0** (`41` tệp trong `dist/`) | `0.74s` |
| `python -X utf8 artifacts/local/verification/review_2b4.py --check-dist` | **14/14 PASS** (trước vá `7/13`) | `4.44s` |
| Hồi quy Chrome (`python -X utf8 scripts/test_m0.py`) | **231 passed, 0 failed** | `29.07s` |
| Hồi quy Edge (`M0_CHROME=...\msedge.exe`) | **231 passed, 0 failed** | `29.1s` |

- **Chưa xác minh:** Chưa chạy `review_2b4.py --pointer` do máy thiếu `node.exe` trên `PATH` (để Codex kiểm lại `--pointer`). Chưa kiểm tra trực quan trên YouTube thật hay AI ngoài Elis.

---

## 3. Câu hỏi cần Claude rà nhanh

1. Khi người dùng sửa cụm ở Tab A bị xung đột `NOTE_CONFLICT` với Tab B, Tab A lưu tạm giá trị đang gõ vào `notePhraseDrafts` và tải lại danh sách Note mới (có `revision` mới của Tab B). Nếu sau đó người dùng quyết định bấm `Lưu cụm` lần nữa với giá trị đang gõ đó, nó sẽ gửi `expectedRevision` mới của Tab B và ghi đè theo chủ ý người dùng — luồng xác nhận lại này đã đủ rõ hay cần hiển thị thêm dòng cụm hiện lưu của Tab B ngay cạnh ô nhập?
2. Trong `openNoteSegment`, khi chuyển sang video khác (`await noteStore.openVideo(...)`), `activeNoteNavToken` giữ không cho `renderMode()` tự hủy chính thao tác đang chạy trong lúc `study.js` tạm nạp `savedVideo = null`, trong khi bấm nút đổi chế độ (`modeButtons`) vẫn gọi thẳng `cancelPendingNoteOpen()`. Còn đường rời đi nào khác (ví dụ bấm chọn tập trong `#learning-episode` ngay lúc `openVideo` đang chạy) cần kiểm tra thêm không?
