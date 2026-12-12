# SONNET_REVIEW — Vá bốn ca bổ sung Đợt 2b.4 mục 9.38 (trên nền `d515830`)

**Trạng thái** — Codex đã kiểm tra bản `510122d` và chốt Đợt 2b.4. Chờ nhận xét của Claude.
**Phạm vi:** Vá trọn 4 ca mục `9.38` trong `docs/superpowers/plans/2026-12-06-de-xuat-luong-hoc-gon.md`. Không sửa prompt dịch, bộ phát, lịch ôn hay script kiểm tra cục bộ.

---

## 1. Diff thực tế các nhánh thay đổi

### `src/storage/library.js` — Báo đúng trạng thái khi Note đã bị xóa ở tab khác

```diff
--- a/src/storage/library.js
+++ b/src/storage/library.js
@@ -1028,7 +1028,12 @@
   function deleteNote(videoId, { noteKey, expectedRevision }) {
     return changeSavedVideo(videoId, (video) => {
       if (typeof noteKey !== 'string' || !noteKey) throw new Error('Mã Note không hợp lệ.');
       const existing = video.notes?.[noteKey];
-      if (!existing) return undefined;
+      if (!existing) {
+        if (expectedRevision !== undefined) {
+          throw noteConflictError('Note này đã bị xóa ở tab khác.');
+        }
+        return undefined;
+      }
       if (expectedRevision !== undefined && (existing.revision ?? null) !== expectedRevision) {
         throw noteConflictError('Note đã thay đổi hoặc được tạo lại ở tab khác. Hãy xem lại trước khi xóa.');
       }
```

### `src/study/learning.js` — Giữ `baseRevision` nháp, `{ id, revision }` xóa, hủy khi sang Kể lại/Luyện đặt câu & kết thúc thông báo tua

```diff
--- a/src/study/learning.js
+++ b/src/study/learning.js
@@ -204,8 +204,11 @@
-  let pendingDeleteNoteId = null;
-  const notePhraseDrafts = new Map();
+  let pendingDeleteNote = null;
+  const notePhraseDrafts = new Map(); // id -> { value, baseRevision, conflict? }
+  let activeNoteSeekLabel = null;
+  let retryNoteSeekLabel = null;
...
   function openRetellPanel(tab, opener) {
     if (mode !== 'understand' || !episode || !cues.length || !retellPanel) return;
-    if (notesOpen) hideNotesPanel(false);
+    if (notesOpen) hideNotesPanel(false, { cancelOpen: true });
+    else cancelPendingNoteOpen();
...
   async function refreshNotesList() {
     if (!noteStore) return [];
     const videos = await noteStore.listVideos();
     notesItems = flattenLibraryNotes(videos);
+    if (pendingDeleteNote) {
+      const current = notesItems.find(item => item.id === pendingDeleteNote.id);
+      if (!current || (current.revision ?? null) !== pendingDeleteNote.revision) {
+        pendingDeleteNote = null;
+        if (notesOpen) setNotesBanner(current ? 'Note đã thay đổi hoặc được tạo lại ở tab khác — đã hủy xác nhận xóa cũ.' : 'Note này đã bị xóa ở tab khác.');
+      }
+    }
     return notesItems;
   }
...
   // Phrase draft preserves baseRevision captured at start of editing:
   phraseInput.addEventListener('input', () => {
     const existingDraft = notePhraseDrafts.get(note.id);
     if (existingDraft) existingDraft.value = phraseInput.value;
     else notePhraseDrafts.set(note.id, { value: phraseInput.value, baseRevision: note.revision ?? null });
   });
   // Conflict renders latest phrase separately + explicit "Dùng bản mới" / "Ghi đè bằng bản nháp".
...
   // Seek status lifecycle:
   function finishNoteSeekStatus(kind) {
     if (!activeNoteSeekLabel) { if (kind !== 'timeout') retryNoteSeekLabel = null; return; }
     const label = activeNoteSeekLabel;
     const pendingText = `Đang mở đoạn: ${label}…`;
     activeNoteSeekLabel = null;
     retryNoteSeekLabel = kind === 'timeout' ? label : null;
     if (!noteQuickStatus || noteQuickStatus.textContent !== pendingText) return;
     if (kind === 'arrived') { noteQuickStatus.textContent = `Đã mở đoạn: ${label}.`; noteQuickStatus.hidden = false; }
     else { noteQuickStatus.textContent = ''; noteQuickStatus.hidden = true; }
   }
```

---

## 2. Kết quả kiểm thử

| Kiểm tra | Kết quả | Thời gian |
|---|---|---|
| `python scripts/build.py` | **Exit 0** (`41` tệp trong `dist/`) | `0.78s` |
| `python -X utf8 artifacts/local/verification/review_2b4.py --followup --check-dist` | **19/19 PASS** (trước vá `14/18`) | `5.71s` |
| Hồi quy Chrome (`python -X utf8 scripts/test_m0.py`) | **232 passed, 0 failed** | `25.92s` |
| Hồi quy Edge (`M0_CHROME=...\msedge.exe`) | **232 passed, 0 failed** | `30.5s` |

- Codex đã chạy lại trên `510122d`. Nhóm kiểm tra riêng đạt 22/22, gồm ba ca bổ sung về dùng bản mới, ghi đè có xác nhận và chặn ghi đè nếu tab khác sửa lần nữa. Ca chuột `--pointer` đạt, giữ nguyên nội dung, vị trí nhập và vùng chọn.
- Chưa kiểm tra trực quan trên YouTube thật hay AI ngoài Elis.

---

## 3. Câu hỏi cần Claude rà nhanh

1. Khi người dùng gõ cụm ở Tab A (`draft A`), đóng sổ, Tab B đổi sang `fresh B`, Tab A mở lại sổ: hiện `draft A` giữ nguyên `baseRevision` cũ nên khi bấm `Lưu cụm` sẽ bật xung đột và hiện khối `Bản mới nhất: "fresh B"` kèm 2 nút `Dùng bản mới` / `Ghi đè bằng bản nháp`. Có nên hiện sẵn khối đối chiếu đó ngay lúc mở lại sổ (trước khi bấm `Lưu cụm`) nếu phát hiện `draftEntry.baseRevision !== (note.revision ?? null)` không?
2. Khi `finishNoteSeekStatus('arrived')` đổi `"Đang mở đoạn: Notes · 00:04…"` thành `"Đã mở đoạn: Notes · 00:04."`, nó đối chiếu chính xác `noteQuickStatus.textContent === pendingText` để tránh xóa nhầm thông báo mới từ nút `📌 Note` — cạnh biên nào khác có thể xảy ra nếu người dùng bấm `Mở đoạn` liên tiếp trên 2 Note khác nhau trước khi lệnh đầu xác nhận?
