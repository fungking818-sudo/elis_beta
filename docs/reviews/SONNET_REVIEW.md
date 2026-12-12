Hãy review bản vá Đợt 2a trên nền `a442d1a` dưới đây và **trả lời ngắn gọn ngay trong chat (KHÔNG tạo artifact)**.
Nếu còn lỗi chặn, ghi mỗi lỗi 1 dòng theo mẫu: `vị trí · tác động · cách kiểm tra`. Nếu 0 lỗi chặn, xác nhận chốt để người dùng duyệt push.

# Elis — Gói review: Bản vá Đợt 2a (trên nền `a442d1a`)

**Trạng thái:** Đang chờ review Claude (đã commit local, chưa push). Sửa 2 lỗi tái hiện từ mục `9.7` + bổ sung quá hạn/thử lại và `onlyIfMissing` theo mục `9.8`.

## 1. Tóm tắt bản vá
1. **Chờ đúng đích khi tua & quá hạn cho thử lại (`src/study/view-controls.js`, `src/study/learning.js`, `public/study.html`, `public/study.css`):**
   - Thay điều kiện `movedTowardTarget` bằng `isSeekConfirmed(sampleMs, originMs, targetMs, timedOut)`: yêu cầu `sampleMs` nằm trong vùng dung sai `Math.min(1500, Math.max(250, targetDelta / 2))` quanh `targetMs` (hoặc nhận diện tua tay trên YouTube khi nhảy ngược chiều `>= 1500ms` hoặc vượt đích `> targetDelta + 1500ms`), không mở khóa sớm khi nhận telemetry cũ giữa `origin` và `target` (như `4.3s` khi tua `3.2s → 8.2s`).
   - Thêm hẹn giờ quá hạn `SEEK_CONFIRM_TIMEOUT_MS = 3000` (`armSeek`): nếu iframe không xác nhận vị trí mới trong 3 giây, đặt `seekTimedOut = true`, hiện `#watch-seek-status` kèm nút `#watch-seek-retry` (*"Thử lại"*), **vẫn khóa `#practice-here`** (không dùng mốc cũ).
   - Bấm tua lần hai khi đang chờ sẽ nối tiếp đích mới và đặt lại hẹn giờ; đổi video hủy sạch `seekTimer` và ẩn thông báo quá hạn.
2. **Không đánh dấu `Đã xong` khi tua qua cuối tập (`src/study/learning.js`):**
   - Lưu `const wasSeekPending = seekPending;` trước khi xác nhận tua và thêm `!wasSeekPending` vào điều kiện đặt `watched = true`; phát liên tục qua cuối tập vẫn tính `Đã xong`.
3. **Bảo vệ khởi tạo `mode` trong giao dịch (`src/storage/library.js`, `src/study.js`):**
   - Thêm tùy chọn `onlyIfMissing` cho `saveStudyProgress` kiểm tra `if (onlyIfMissing && video.studyProgress) return;` ngay trong giao dịch IndexedDB để không ghi đè `mode` nếu tab khác kịp lưu Nghe chép giữa hai giao dịch.

## 2. Kết quả kiểm thử
- **`python -X utf8 artifacts/local/verification/review_2a.py`:** trước vá `2/2 FAIL` → sau vá **`2/2 PASS`**.
- **Ca hồi quy mới trong `tests/m2a_cases.js`:** thêm 2 ca (`Đợt 2a vá: forward seek waits for destination...` và `Đợt 2a vá: seek timeout offers retry...`).
- **Build cuối (`python scripts/build.py`):** Exit `0` (`Built and validated 38 files in C:\Elis_Beta\dist`, `0.65s`).
- **Chrome (`python -X utf8 scripts/test_m0.py`):** Exit `0` — **`209 passed, 0 failed`** (`23.45s`).
- **Edge (`M0_CHROME=...\msedge.exe`):** Exit `0` — **`209 passed, 0 failed`** (`20.13s`).
- **Chưa xác minh:** Chạy trực tiếp bản `dist/` dưới origin `chrome-extension://` với YouTube đang phát thật (lấy phụ đề, tua và trạng thái CC gốc).

## 3. Câu hỏi cần Claude rà kỹ
1. Khi `seekTimedOut === true`, `isSeekConfirmed` mở khóa khi nhận `sampleMs` khác `originMs` ít nhất `250ms` — nếu luồng cũ vẫn tiếp tục trôi tự nhiên sau 3 giây quá hạn, nhánh này có thể mở khóa theo vị trí mới của video hiện hành một cách hợp lệ hay nên chỉ mở khóa khi bấm `Thử lại` / tua mới?
2. Khi `seekBy` được gọi 2 lần liên tiếp nhanh (`3.2s → 8.2s → 13.2s`), việc giữ `seekOriginMs = 3200` và cập nhật `seekTargetMs = 13200` đã an toàn với `isSeekConfirmed` chưa?
