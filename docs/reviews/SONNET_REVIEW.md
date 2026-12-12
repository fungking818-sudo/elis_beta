Hãy review bản vá lần 2 của Đợt 2a trên nền `d2254ba` dưới đây và **trả lời ngắn gọn ngay trong chat (KHÔNG tạo artifact)**.
Nếu còn lỗi chặn, ghi mỗi lỗi 1 dòng theo mẫu: `vị trí · tác động · cách kiểm tra`. Nếu 0 lỗi chặn, xác nhận chốt Đợt 2a để người dùng duyệt push.

# Elis — Gói review: Bản vá lần 2 Đợt 2a (trên nền `d2254ba`)

**Trạng thái:** Đang chờ review Claude (đã commit local, chưa push). Xử lý 2 lỗi tái hiện tại mục `9.10` bằng `review_2a.py --followup` và giữ nguyên ca `+5s` hai lần.

## 1. Diff cốt lõi

```diff
--- a/src/study/view-controls.js
+++ b/src/study/view-controls.js
@@ -16,9 +16,7 @@ export const BBC_IPA_URL = 'https://www.bbc.co.uk/learningenglish/english/featur
-export function isSeekConfirmed(sampleMs, originMs, targetMs, timedOut = false) {
+export function isSeekConfirmed(sampleMs, originMs, targetMs) {
   if (!Number.isFinite(sampleMs) || sampleMs < 0) return false;
   if (targetMs === null) return true;
-  if (timedOut) return originMs === null || Math.abs(sampleMs - originMs) >= 250;
   const targetDelta = originMs !== null ? Math.abs(targetMs - originMs) : Infinity;

--- a/src/study/learning.js
+++ b/src/study/learning.js
@@ -117,6 +117,7 @@ export function createLearningView(...) {
   let seekPending = false;
   let seekTimedOut = false;
+  let seekMustLeaveOrigin = false;
...
-  function armSeek(originMs, targetMs) {
+  function armSeek(originMs, targetMs, mustLeaveOrigin = false) {
     document.defaultView.clearTimeout(seekTimer);
     seekPending = true;
     seekTimedOut = false;
+    seekMustLeaveOrigin = mustLeaveOrigin;
...
   function seekBy(deltaMs) {
     ...
     if (targetMs !== currentMs) {
-      armSeek(seekPending ? seekOriginMs : currentMs, targetMs);
+      armSeek(seekPending ? seekOriginMs : currentMs, targetMs, false);
     } else if (seekPending) {
-      clearSeekPending();
-      renderWatchBar();
+      armSeek(seekOriginMs ?? currentMs, targetMs, true);
     }
   }
...
     if (event.isAd || event.playerState === 0) currentMs = null;
     else if (sampleMs !== null) {
       currentMs = sampleMs;
-      if (seekPending && isSeekConfirmed(sampleMs, seekOriginMs, seekTargetMs, seekTimedOut)) {
-        clearSeekPending();
+      if (seekPending) {
+        if (seekMustLeaveOrigin) {
+          if (seekOriginMs !== null && Math.abs(sampleMs - seekOriginMs) >= 1000) {
+            seekMustLeaveOrigin = false;
+            seekOriginMs = sampleMs;
+          }
+        } else if (isSeekConfirmed(sampleMs, seekOriginMs, seekTargetMs)) {
+          clearSeekPending();
+        }
       }
     }
```

## 2. Kết quả kiểm thử
- **`python -X utf8 artifacts/local/verification/review_2a.py --followup`:** trước vá `1 PASS / 2 FAIL` → sau vá **`3/3 PASS`**.
- **Ca hồi quy mới đưa vào `tests/m2a_cases.js` (3 ca):**
  1. `Đợt 2a vá 2: reversing a pending seek (+5s then -5s)...` (kiểm cả mẫu cũ `3.2s`, phản hồi lệnh đầu `8.2s`, chỉ mở khi quay về `3.2s`).
  2. `Đợt 2a vá 2: unconfirmed movement after timeout...` (kiểm `6.1s` sau quá hạn vẫn giữ `Thử lại` và khóa `#practice-here`, bấm `Thử lại` + `8.2s` mới mở).
  3. `Đợt 2a vá 2: double forward seek (+5s twice)...` (khóa ở `4.3s` và `8.2s`, mở ở `13.2s`, phát liên tục qua `13.6s` tính `Đã xong`).
- **Build cuối (`python scripts/build.py`):** Exit `0` (`Built and validated 38 files in C:\Elis_Beta\dist`, `0.67s`).
- **Chrome (`python -X utf8 scripts/test_m0.py`):** Exit `0` — **`212 passed, 0 failed`** (`21.42s`).
- **Edge (`M0_CHROME=...\msedge.exe`):** Exit `0` — **`212 passed, 0 failed`** (`22.23s`).
- **Chưa xác minh trên YouTube thật:** Bản cài `dist/` dưới origin `chrome-extension://` với video YouTube đang phát thật (lấy phụ đề thật, tua đảo chiều/quá hạn, trạng thái CC gốc và mốc cuối ước tính).

## 3. Câu hỏi cần Claude rà kỹ
1. Khi đảo chiều `+5s` rồi `-5s` mà iframe hủy lệnh đầu nên không bao giờ phát ra `8.2s` (chỉ tiếp tục phát từ `3.2s → 4.3s`), `seekMustLeaveOrigin` chỉ tắt ở `4.3s` (cách `3.2s` >= 1s) rồi `isSeekConfirmed` giữ khóa đến khi quá hạn hiện `Thử lại` (hoặc người dùng bấm `Thử lại` về `3.2s`) — hành vi an toàn đóng (fail-closed) này có ổn không?
2. Có còn khe hở nào giữa `seekMustLeaveOrigin`, `watchSeekRetry` và `isSeekConfirmed` không?
