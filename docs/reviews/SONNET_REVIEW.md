# SONNET_REVIEW — Vá hai ca lưu hai tab Đợt 2b.1 (trên nền `38275d3`)

**Trạng thái** — Codex đã rà `3c35908` và chạy lại bốn ca riêng trên Chrome, cả bốn đạt. Chờ phản hồi Claude.
**Phạm vi:** Sửa theo mục `9.19` trong `docs/superpowers/plans/2026-12-06-de-xuat-luong-hoc-gon.md`.

---

## 1. Nguyên nhân & thay đổi

Trước bản vá, `persistDictationAttempt` trong `src/study/learning.js` đọc toàn bộ bản ghi nhớ trong RAM (`attempt`) rồi gửi kèm cả `checkedValue`, `lastResult`, `firstResult`, `attempts`, `hints` ở mọi lần gõ nháp (`input`). Khi hai tab mở cùng một câu:
1. Tab B giữ kết quả chấm sai cũ, Tab A chấm đúng mới hơn, sang Tab B gõ nháp → Tab B gửi lại `checkedValue`/`lastResult` cũ và lùi kết quả mới nhất của Tab A.
2. Tab A bấm `Làm lại` (xóa câu khỏi IndexedDB), sang Tab B gõ nháp → Tab B gửi lại toàn bộ lịch sử cũ trong RAM và làm hồi sinh bản ghi đã xóa.

`saveStudyProgress` trong `src/storage/library.js` đã hỗ trợ hợp nhất theo từng trường (`existing` + delta) trong giao dịch IndexedDB, nên bản vá thay `persistDictationAttempt` bằng `persistDictationDelta(cueId, delta)` trong `src/study/learning.js` để mỗi thao tác chỉ gửi đúng phần nó vừa đổi:

```diff
--- a/src/study/learning.js
+++ b/src/study/learning.js
@@ -501,31 +501,12 @@ export function createLearningController({
-  function persistDictationAttempt(cueId, overrideAttempt, { incrementAttempt = false, reset = false } = {}) {
+  function persistDictationDelta(cueId, delta) {
     if (!episode || !video) return;
-    if (reset) {
-      void persist({
-        dictationCueId: cueId,
-        dictationAttempt: { cueId, reset: true },
-      }, `dictation:${cueId}`);
-      return;
-    }
-    const attempt = overrideAttempt ?? dictationAttempts.get(scope)?.get(cueId);
-    if (!attempt) return;
     void persist({
       dictationCueId: cueId,
-      dictationAttempt: {
-        cueId,
-        value: attempt.value ?? '',
-        ...(attempt.checkedValue !== undefined ? { checkedValue: attempt.checkedValue } : {}),
-        skipped: Boolean(attempt.skipped),
-        ...(incrementAttempt ? { incrementAttempt: true } : attempt.attempts ? { attempts: attempt.attempts } : {}),
-        ...(attempt.firstResult ? { firstResult: { ...attempt.firstResult } } : {}),
-        ...(attempt.lastResult ? { lastResult: { ...attempt.lastResult } } : {}),
-        ...(attempt.hints && Object.keys(attempt.hints).length ? {
-          hints: Object.fromEntries(Object.entries(attempt.hints).map(([k, v]) => [k, { ...v }])),
-        } : {}),
-      },
+      dictationAttempt: { cueId, ...delta },
     }, `dictation:${cueId}`);
   }
```

5 điểm gọi trong `src/study/learning.js`:
- `input` (gõ nháp): `persistDictationDelta(selected.id, { value: input.value, skipped: false })`
- `applyHint` (`💡` / `👁`): `persistDictationDelta(selected.id, { skipped: false, hints: { [String(hint.wordIndex)]: { ...hint.entry } } })`
- `Enter` (chấm câu): `persistDictationDelta(selected.id, { value: input.value, checkedValue: input.value, skipped: false, incrementAttempt: true, firstResult: { ...analysis.summary }, lastResult: { ...analysis.summary } })`
- `confirmYesButton` (bỏ qua): `persistDictationDelta(skippedCue.id, { skipped: true })`
- `redoButton` (`Làm lại`): `persistDictationDelta(cueId, { reset: true })`

---

## 2. Tiêu chí nghiệm thu & kết quả kiểm thử

| Kiểm tra | Kết quả | Thời gian |
|---|---|---|
| `python -X utf8 artifacts/local/verification/review_2b1.py --followup` (4 ca: 2 cũ + 2 mới) | **4/4 PASS** (trước vá 2 PASS, 2 FAIL) | `2.23s` |
| `python scripts/build.py` | **Exit 0** (`38` tệp trong `dist/`) | `0.76s` |
| Hồi quy Chrome (`python -X utf8 scripts/test_m0.py`) | **217 passed, 0 failed** | `25.23s` |
| Hồi quy Edge (`M0_CHROME=...\msedge.exe`) | **217 passed, 0 failed** | `24.6s` |

- Đã giữ nguyên các ca cũ và thêm ca `Đợt 2b.1 vá hai tab` vào `tests/m2b1_cases.js`.
- **Chưa xác minh:** Chưa kiểm tra trực quan tay 2 nút 💡/👁 trên trình duyệt mở với tab YouTube thật.

---

## 3. Câu hỏi cần Claude rà nhanh

1. Khi một tab cũ bấm `💡`/`👁` sau khi tab khác vừa gõ nháp mới hơn, việc chỉ gửi `{ skipped: false, hints: { [wordIndex]: entry } }` (không gửi `value`) có tạo cạnh biên nào với trạng thái hiển thị hoặc dữ liệu lưu trong `saveStudyProgress` không?
2. Khi một tab cũ bấm `Enter` sau khi tab khác đã bấm `Làm lại`, việc gửi `firstResult` và `incrementAttempt: true` sẽ khởi tạo lại `attempts = 1` và `firstResult = analysis.summary` từ trạng thái trống — hành vi này đã hợp lý chưa?
