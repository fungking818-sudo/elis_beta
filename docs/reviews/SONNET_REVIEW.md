# Gói Review Claude — Elis V7.0.1 → V7.1 (Chọn nhanh Sổ Note & Tổng kết lượt)

> **Trạng thái:** Chờ review (chưa push — nhánh `codex/elis-study-ui-draft`, nền `fd05eef`).
>
> **Khung rà nhanh theo mục 5 kế hoạch:**
> Rà Elis bản V7.0.1 (`2ee7aa5`) + V7.1 (commit ngay sau) so với `fd05eef`, chỉ xét Sổ Note và Tổng kết lượt (V7.0.1 sửa 5 lỗi đồng bộ/ID/focus/gợi ý mở rộng và V7.1 bút tô đầu danh sách, kéo chuột, chạm 2 điểm, Cả đoạn, ×, thu gọn ⋯, thanh đáy bám sát). Người học B1 đang chọn cụm dài ở `1366×768`, `844×390`, `360×768` (thường & toàn màn hình Brave). Chỉ ra tối đa ba vấn đề ảnh hưởng việc học, xếp theo nguy cơ mất bài, lộ đáp án, sai đoạn rồi mới đến số lần bấm.

## 1. Commit nền & phạm vi thay đổi

- **Commit nền:** `fd05eef` (`docs: record V7 review and color-only goal buttons`)
- **Commit local 1 (V7.0.1):** `2ee7aa5` — `fix(notes): resolve V7.0.1 selection sync, unique IDs, focus, and wider phrase validation`
- **Commit local 2 (V7.1):** commit liền sau `2ee7aa5` (gồm mã V7.1 + cập nhật kế hoạch + gói review này)
- **Thống kê diff từ `fd05eef`:**
  - `public/study.css` (+306/-75 và bỏ cuộn lồng nhau `.notes-list` + chỉnh sticky bar)
  - `public/study.html` (+6)
  - `src/storage/library.js` (+6/-3)
  - `src/study/learning.js` (+470/-91)
  - `src/study/note-analysis.js` (+54/-11)
  - `src/study/note-prompt.js` (+129/-11)
  - `src/study/note-selection.js` (+493/-22)
  - `tests/m2b4_cases.js` (+320/-10)
- **Không đụng tới:** IndexedDB schema, manifest, CSP, quyền mạng, khóa API, prompt dịch, Character Registry, lịch ôn (`★` & hạn ôn), nháp bài học và 4 tệp kế hoạch khác đang có trong `docs/superpowers/plans/`.

## 2. Tiêu chí nghiệm thu đã đối chiếu

### Phần 1 — V7.0.1
- [x] Chặn chép nhầm khi tab khác sửa Note (đóng/mở lại không có nháp xung đột tự nạp bản mới; có xung đột thì giữ nháp, chặn chép, chặn ô chép tay và chặn gửi API; chờ ghi cùng tab hoàn tất trước khi kiểm kho và so trực tiếp `liveNote.selections`).
- [x] Cấp ID cụm không trùng (`allocateSelectionId`) sau xóa, tải lại và tách giữa cụm; `normalizeNoteSelections` báo lỗi thay vì âm thầm bỏ mục trùng.
- [x] Lưu cùng tab hai chiều (`Lưu cụm` → chọn từ và ngược lại) tuần tự trên hàng đợi theo Note và đồng bộ `baseRevision`, vẫn giữ bắt xung đột hai tab thật.
- [x] Giữ tiêu điểm bàn phím (`focus({ preventScroll: true })`) và vị trí cuộn sau khi kích hoạt nút từ/ô mục đích ở cả Sổ ghi chú và Tổng kết lượt.
- [x] `suggestedWiderPhrase` chỉ giữ khi bao trọn đúng `[startIndex, endIndex]` trong câu gốc và dài hơn ít nhất 1 từ (kể cả câu có từ lặp); bỏ gợi ý sai nhưng vẫn giữ phần phân tích hợp lệ.
- [x] `artifacts/local/verification/review_v7_codex.py` đạt **6/6 PASS** (không sửa script của Codex).

### Phần 2 — V7.1
- [x] Hai ô độc lập **Luyện phát âm** / **Luyện sử dụng** trong một thanh dùng chung đầu danh sách; **bỏ hoàn toàn dấu `✓`**, chỉ đổi màu nền + viền khi bật (`aria-pressed="true"`), cho bật đồng thời cả hai hoặc tắt cả hai để bấm từng từ như V7a.
- [x] Kéo chuột tạo trọn cụm với xem trước trực tiếp (`data-drag-preview`), chỉ ghi IndexedDB 1 lần khi thả; hủy sạch khi Esc, `blur`, `pointercancel` hoặc đóng bảng.
- [x] Chạm 2 điểm trên cảm ứng (chạm từ đầu đánh dấu tạm → chạm từ cuối chốt, chạm lại cùng từ lấy 1 từ); cuộn dọc, Esc, `pointercancel`, đóng bảng hoặc đổi bút hủy phần tạm mà không ghi nhầm; **không khóa cuộn dọc** (`touch-action: pan-y`).
- [x] Nút **Cả đoạn** trên từng Note cạnh **Nghe lại**; nút `×` xóa đúng 1 cụm; tô trùng cụm chỉ cộng mục đích còn thiếu và không bỏ tick; cắt ngang hoặc phủ nhiều cụm giữ nguyên ranh giới cũ và báo ngắn (kể cả **Cả đoạn**).
- [x] Gom thao tác phụ (`Cụm quan tâm` đã thêm `id`/`name`, `Lưu cụm`, `Luyện đặt câu`, `Xóa`) vào `<details class="notes-more-disclosure">` `⋯` (tự mở khi có nháp, xung đột hoặc xác nhận xóa).
- [x] Thanh V7b bám đáy (`position: sticky`), đếm tách mục đích (`N mục · X phát âm · Y sử dụng`), bỏ thanh cuộn lồng nhau của `.notes-list` để thanh bám đáy không che Note cuối ở `360×768` và `844×390`.
- [x] Dòng riêng tại Tổng kết lượt báo số Note khác cùng tập (`Mở Sổ ghi chú`), không tự đưa vào prompt lượt, không lộ đáp án đang luyện.

## 3. Tóm tắt kiểm thử trên bản build cuối (`dist/`, 55 tệp)

- `python scripts/build.py`: **PASS** (`55 files`).
- `artifacts/local/verification/review_v7_codex.py`:
  - **Brave:** `6/6 PASS`
  - **Chrome:** `6/6 PASS`
  - **Edge:** `6/6 PASS`
- Hồi quy đầy đủ `artifacts/local/verification/ui_checks_local.py all --dist` (**297 ca**, +2 ca mới V7.0.1 & V7.1):
  - **Brave:** `297 passed, 0 failed`
  - **Chrome:** `297 passed, 0 failed`
  - **Edge:** `297 passed, 0 failed`
- Kiểm tra bố cục thực tế trên **Brave** (cửa sổ thường & `requestFullscreen()` thật) ở `1366×768`, `844×390`, `360×768` (3 Note mẫu có cụm đã chọn): **6/6 PASS** — `hasCheckmark: false`, `overflowX: false`, mọi nút chính `≥ 44×44 px`, `position: sticky`, Note cuối cùng hoàn toàn nằm phía trên thanh bám đáy (`lastBottom < hostTop`) và bấm được qua `elementFromPoint`.
- `git diff --check`: **PASS**.

## 4. Diff trọng tâm

### `public/study.html` & `src/storage/library.js`
```diff
diff --git a/public/study.html b/public/study.html
@@ -221,7 +221,12 @@
                   <p id="session-notes-status" class="secondary" role="status" hidden></p>
                   <p id="session-notes-empty" class="secondary" hidden>Chưa có ghi chú nào trong các đoạn đã kiểm của lượt này.</p>
+                  <div id="v7-session-brush-host" class="v7-brush-host" hidden></div>
                   <ul id="session-notes-list" class="v7-notes-list" aria-label="Ghi chú trong lượt vừa làm"></ul>
+                  <div id="session-other-notes-row" class="v7-other-notes-row" hidden>
+                    <span id="session-other-notes-text" class="secondary"></span>
+                    <button id="session-other-notes-open" type="button">Mở Sổ ghi chú</button>
+                  </div>
                   <div id="v7-session-prompt-host" class="v7-prompt-host"></div>
@@ -455,6 +460,7 @@
           <div id="notes-list-view" class="tool-form">
             <p id="notes-empty" class="secondary" hidden>Chưa có ghi chú. Chọn Ghi chú trong Thêm để lưu một câu.</p>
+            <div id="v7-notes-brush-host" class="v7-brush-host" hidden></div>
             <ul id="notes-list" class="notes-list" aria-label="Danh sách ghi chú đã lưu"></ul>
             <div id="v7-notes-prompt-host" class="v7-prompt-host"></div>
           </div>

diff --git a/src/storage/library.js b/src/storage/library.js
@@ -965,10 +965,13 @@
-      if (seen.has(item.id)) continue;
-      seen.add(item.id);
+      const cleanId = item.id.trim();
+      if (seen.has(cleanId)) {
+        throw new Error('Mã mục từ chọn bị trùng.');
+      }
+      seen.add(cleanId);
       clean.push({
-        id: item.id,
+        id: cleanId,
```

### `src/study/note-analysis.js` (kiểm tra vị trí `suggestedWiderPhrase`)
```diff
+function resolveValidWiderPhrase(sentence, startIndex, endIndex, candidate) {
+  if (typeof candidate !== 'string') return undefined;
+  const trimmed = candidate.trim();
+  if (!trimmed || trimmed.length > 140) return undefined;
+  if (!Number.isInteger(startIndex) || !Number.isInteger(endIndex) || startIndex < 0 || endIndex < startIndex) {
+    return undefined;
+  }
+  const { wordTokens: sentWords } = tokenizeNoteSentence(sentence);
+  const { wordTokens: candWords } = tokenizeNoteSentence(trimmed);
+  const selectedCount = endIndex - startIndex + 1;
+  if (endIndex >= sentWords.length || candWords.length <= selectedCount) return undefined;
+  const spanLen = candWords.length;
+  const minStart = Math.max(0, endIndex - spanLen + 1);
+  const maxStart = Math.min(startIndex, sentWords.length - spanLen);
+  for (let s = minStart; s <= maxStart; s++) {
+    const e = s + spanLen - 1;
+    if (s > startIndex || e < endIndex || (s === startIndex && e === endIndex)) continue;
+    let matches = true;
+    for (let k = 0; k < spanLen; k++) {
+      if (sentWords[s + k].word.toLowerCase() !== candWords[k].word.toLowerCase()) {
+        matches = false;
+        break;
+      }
+    }
+    if (matches) return trimmed;
+  }
+  return undefined;
+}
```

### `src/study/note-prompt.js` (chờ ghi cùng tab, chặn xung đột & kiểm `liveNote.selections`)
```diff
+    const samePendingCopy = awaitingPendingCopy
+      && awaitingPendingCopy.key === state.key
+      && awaitingPendingCopy.itemsSig === entriesItemsSig(entries);
+    if (!samePendingCopy) {
+      generation++;
+      copying = false;
+      awaitingPendingCopy = null;
+      clearFeedback();
+    }
```
- `verifyNotesSnapshot` đối chiếu cả `liveNote.revision`, `en`/`startMs`/`endMs`/`srtVersion` lẫn từng mục `liveNote.selections` trước khi cho ghi clipboard hoặc hiện ô chép tay.
- `runVerifiedCopy` và `sendBtn` trong `note-analysis.js` đều chờ `waitForPending(entries)` và chặn nếu `conflictMessage` đang bật.

### `src/study/note-selection.js` & `src/study/learning.js` (V7.0.1 + V7.1)
- `allocateSelectionId(usedIds, startSeq)` đảm bảo ID duy nhất tuyệt đối ở `createNoteSelectionState`, `toggleWordInState` (tạo mới & tách giữa) và `applyRangeInState` / `selectWholeNoteInState`.
- `applyRangeInState(state, start, end, brush)` cộng mục đích khi trùng khít, từ chối an toàn kèm thông báo khi cắt ngang/phủ nhiều cụm.
- `createV7BrushBar` + Pointer Events trong `buildNoteSelectionFragment`: chuột kéo mượt 1 nét (ghi 1 lần khi thả), cảm ứng chạm 2 điểm hủy khi cuộn dọc/Esc/đổi bút/đóng bảng, bàn phím kích hoạt từng từ hoặc dùng nút **Cả đoạn** / `×`.
- `captureNoteListFocus` / `restoreNoteListFocus` giữ đúng phần tử đang focus và `scrollTop` sau mọi lần re-render danh sách Note.
- `noteSelectionDrafts` theo dõi `{ state, baseRevision, dirty, pendingCount, conflict }` và dùng chung hàng đợi `noteSelectionQueues` với `savePhraseWithRevision` để đồng bộ `baseRevision` hai chiều trong cùng tab.

## 5. Phần chưa xác minh

- Chưa thử chạm tay trực tiếp trên thiết bị cảm ứng vật lý (đã kiểm qua `PointerEvent({ pointerType: 'touch' })` mô phỏng và đo kích thước nút trên Brave).
- Chưa gọi lại Gemini API thật trên bản V7.1 (đã kiểm thật với `gemini-3.5-flash-lite` HTTP 200 ở `f12cc82`, bản V7.1 không đổi định dạng request, quyền hay luồng xác nhận API).
- Chưa kiểm lại nguyên nhân YouTube HTML5 `Mã 5` khi phát video nền dài dưới Brave Shields.

## 6. Câu hỏi cụ thể cho Claude

1. Khi người học vừa bấm `Cả đoạn` hoặc kéo chuột chọn cụm rồi bấm ngay **Sao chép prompt** trong lúc IndexedDB đang ghi (`awaitingPendingCopy`), có tình huống nào `noteSelectionQueues` ghi đè hoặc bỏ sót kiểm tra xung đột tab khác không?
2. Trên màn hình cảm ứng thật hoặc bàn phím, cơ chế chạm 2 điểm (`v7PendingAnchor` hủy khi `scroll` / `Escape` / `pointercancel` / đổi bút) có điểm mù nào khiến người dùng vô tình chốt nhầm hoặc khó nhận biết đang có điểm đầu tạm không?
3. Việc gom `Cụm quan tâm`, `Lưu cụm`, `Luyện đặt câu`, `Xóa` vào `<details class="notes-more-disclosure">` `⋯` và bỏ thanh cuộn lồng nhau của `.notes-list` có gây bất tiện khi danh sách có 10+ Note dài ở `844×390` fullscreen không?
