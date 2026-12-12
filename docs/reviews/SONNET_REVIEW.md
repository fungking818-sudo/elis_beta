Hãy review bản vá nhánh `Thử lại` (mục `9.12`) trên nền `ada09ac` dưới đây và **trả lời ngắn gọn ngay trong chat (KHÔNG tạo artifact)**.
Nếu còn lỗi chặn, ghi mỗi lỗi 1 dòng theo mẫu: `vị trí · tác động · cách kiểm tra`. Nếu 0 lỗi chặn, xác nhận chốt Đợt 2a để người dùng duyệt push.

# Elis — Gói review: Vá nhánh Thử lại sau đảo chiều +5s/−5s (nền `ada09ac`)

**Trạng thái:** Đang chờ review Claude (đã commit local, chưa push).

## 1. Diff cốt lõi (`src/study/learning.js`)

```diff
--- a/src/study/learning.js
+++ b/src/study/learning.js
@@ -628,7 +628,7 @@ export function createLearningView(...) {
   watchSeekRetry?.addEventListener('click', () => {
     if (mode !== 'understand' || !seekPending || seekTargetMs === null || !player.ready || player.isAd === true) return;
-    if (player.seekTo(seekTargetMs / 1000)) armSeek(seekOriginMs, seekTargetMs, seekMustLeaveOrigin);
+    if (player.seekTo(seekTargetMs / 1000)) armSeek(seekOriginMs, seekTargetMs, false);
   });
```

- Khi bấm `Thử lại` sau hết hạn: `seekMustLeaveOrigin` về `false` nên mẫu đích cuối `3,2s` / `3,3s` (trong vùng dung sai `<= 250ms` quanh `3,2s`) mở khóa `Luyện đoạn này` bình thường.
- Nếu phản hồi `8,2s` của lệnh `+5s` đầu tiên đến muộn sau khi bấm `Thử lại`, `isSeekConfirmed(8200, 3200, 3200)` trả `false` (`targetDelta === 0`, lệch `5000ms > 250ms`), tiếp tục giữ khóa đến khi nhận `3,2s` / `3,3s`.

## 2. Kết quả kiểm thử
- **`python -X utf8 artifacts/local/verification/review_2a.py --coalesced`:** trước vá `3 PASS / 1 FAIL` → sau vá **`4/4 PASS`** (`1.56s`).
- **Ca hồi quy mới (`tests/m2a_cases.js`):** `Đợt 2a vá 3: retry recovers on final target (3.3s) after coalesced +5s/-5s while still rejecting late 8.2s`.
- **Build cuối (`python scripts/build.py`):** Exit `0` (`38` tệp trong `dist/`, `0.64s`).
- **Chrome (`python -X utf8 scripts/test_m0.py`):** Exit `0` — **`213 passed, 0 failed`** (`19.44s`).
- **Edge (`M0_CHROME=...\msedge.exe`):** Exit `0` — **`213 passed, 0 failed`** (`20.08s`).
- **Chưa xác minh:** Bản cài `dist/` dưới origin `chrome-extension://` với video YouTube đang phát thật (lấy phụ đề thật, tua và trạng thái CC gốc).
