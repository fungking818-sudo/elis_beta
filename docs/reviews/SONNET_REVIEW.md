# SONNET_REVIEW — Triển khai Đợt 2b.4: Sổ Note một chạm (trên nền `45a42f1`)

**Trạng thái:** Chờ review (đã commit local, chưa push — Codex rà và push).  
**Phạm vi:** Triển khai trọn mục `9.34` (A–D) trong `docs/superpowers/plans/2026-12-06-de-xuat-luong-hoc-gon.md`. Không thay quyền, CSP, prompt dịch, bộ phát, cách chấm Nghe chép hay lịch ôn cốt lõi.

---

## 1. Tệp thay đổi & diff chính

- `src/study/notes.js` *(mới, 181 dòng)* — `buildNoteKey`, `buildNoteId`, `formatNoteTime`, `formatNoteMeta`, `flattenLibraryNotes`, `validateNoteSourceMatch`, `buildNotePracticePrompt`.
- `src/storage/library.js` *(+91/-1 dòng)* — Thêm `saveNote` (chống trùng theo `episodeId/srtVersion/cueId` trong giao dịch, không ghi đè cụm đã nhập), `updateNotePhrase`, `deleteNote` trên trường tùy chọn `video.notes`.
- `src/study.js` *(+11/-3 dòng)* — Truyền `noteStore` (`saveNote`, `updateNotePhrase`, `deleteNote`, `listVideos`, `getVideo`, `openVideo`) vào `createLearningView`.
- `src/study/learning.js` *(+440/-6 dòng)* — Nút ghi dấu 1 chạm (`#note-quick-save`, `#sidebar-note-save`), Sổ Note (`#notes-panel`), `Mở đoạn` có kiểm tra nguồn lại sau mỗi lần chờ và hủy thao tác cũ khi chuyển đi, `Luyện đặt câu` + clipboard fallback.
- `public/study.html` *(+39 dòng)* & `public/study.css` *(+73/-3 dòng)* — Tận dụng bố cục CSS Grid toàn màn hình của 2b.3 (`#study-workspace:fullscreen :is(#retell-panel, #retell-nudge, #notes-panel)`).
- `tests/m2b4_cases.js` *(mới, 349 dòng)* & `scripts/test_m0.py` *(+1/-1 dòng)* — Đăng ký `m2b4` vào `CASE_FILES`.

### Diff chính trong `public/study.css` & `src/storage/library.js`

```diff
--- a/public/study.css
+++ b/public/study.css
@@ -435,19 +435,19 @@
-#study-workspace:fullscreen :is(#retell-panel, #retell-nudge) {
+#study-workspace:fullscreen :is(#retell-panel, #retell-nudge, #notes-panel) {
   grid-area: 1 / 1 / 2 / 2;
   position: absolute;
   z-index: 4;
   bottom: 8px;
   max-height: calc(100% - 72px);
   overflow-y: auto;
   margin-top: 0;
   background: var(--background-secondary);
 }
-#study-workspace:fullscreen #retell-panel {
+#study-workspace:fullscreen :is(#retell-panel, #notes-panel) {
   inset-inline: 12px;
   width: min(520px, calc(100% - 24px));
   margin-inline-start: auto;
   box-shadow: 0 8px 24px #0008;
 }
```

```js
// src/storage/library.js — saveNote (trích lõi chống trùng trong giao dịch)
const noteKey = buildNoteKey({ episodeId: episode.id, srtVersion: srt.version, cueId: cue.id });
const existing = video.notes?.[noteKey];
if (existing) {
  outcome = { status: 'exists', note: existing };
  return undefined;
}
// Lưu mới: giữ chính xác startMs, endMs, en, vi (nếu có) và videoTitle đã normalize
return { notes: { ...video.notes, [noteKey]: note } };
```

---

## 2. Kết quả kiểm thử (mục `9.34.D`)

| Kiểm tra | Kết quả | Chi tiết |
|---|---|---|
| Nhóm riêng Đợt 2b.4 (`tests/m2b4_cases.js`, 4 ca) | **4/4 PASS** | `1.87s`. |
| `python scripts/build.py` | **Exit 0** | `41` tệp trong `dist/` (`0.82s`). |
| Hồi quy Chrome (`scripts/test_m0.py`) | **230 passed, 0 failed** | `26.29s` (tăng từ mốc `226`). |
| Hồi quy Edge (`M0_CHROME=...\msedge.exe`) | **230 passed, 0 failed** | `27.27s`. |
| Toàn màn hình thật (`Fullscreen API` + `elementFromPoint`, 3 kích thước + 3 dòng trạng thái) | **3/3 PASS** | `1366×768`, `360×768`, `844×390`: `overflow: false`, `blocked: []`, đáy `#notes-panel` cách `#watch-bar` đúng `8px`. |

- **Chưa xác minh:** Chưa kiểm tra trực quan tay trên trình duyệt mở với video YouTube thật và chưa dán thử prompt luyện Note sang AI ngoài Elis.

---

## 3. Câu hỏi cần Claude rà nhanh

1. Trong `openNoteSegment(note)` (`src/study/learning.js`), khi Note thuộc video khác và trình phát chưa `ready`, hàm đặt `pendingNoteSeek = { token, note }` và thực hiện tua trong `finishPendingNoteSeek()` khi `observe` nhận `ready`. Nếu người dùng chuyển sang `episode` khác trong cùng video đó trước khi `ready` tới, `setContext` có cần hủy thêm `pendingNoteSeek` khi `episode.id !== pendingNoteSeek.note.episodeId` không? (Hiện `finishPendingNoteSeek()` đã kiểm tra `episode?.id !== pending.note.episodeId` nên không tua nhầm, nhưng hủy sớm ở `setContext` có sạch hơn không?)
2. Trong `quickSaveCurrentNote`, nếu người dùng bấm nhanh `📌 Note` 2 lần liên tiếp (click 1 đang chờ IndexedDB, click 2 chạy tiếp), `noteSaveToken` sẽ chỉ hiển thị kết quả của lần bấm sau (`Đã có trong Sổ Note`) và giao dịch IndexedDB chống trùng an toàn — có cần giữ trạng thái `"Đã ghi dấu"` nếu click 1 vừa tạo mới không?
