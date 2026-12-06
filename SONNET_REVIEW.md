Hãy review bản vá sau `0a22c22` cho hàng đợi lưu Nghe chép dưới đây và **trả lời ngắn gọn ngay trong chat (KHÔNG tạo artifact)**.
Nếu còn lỗi, chỉ ghi mỗi lỗi 1 dòng theo mẫu: `vị trí · tác động · cách kiểm tra`. Nếu 0 lỗi chặn, xác nhận chốt bản vá Đợt 1.

# Elis — Gói review: Vá hàng đợi lưu Nghe chép khi đổi video (nền 0a22c22)

## 1. Lỗi đã tái hiện & Cách sửa
- **Tái hiện trên `0a22c22`:** Trong `src/study/learning.js`, `persist()` gọi `saveProgress(video.videoId, ...)` bên trong `writeQueue.then(...)`. Khi lệnh lưu #1 của video A đang giữ hàng đợi, lệnh #2 của A nằm chờ rồi người dùng chuyển sang video B (`setContext`), lệnh #2 đọc `video.videoId` mới và ghi nhầm vào video B (`Expected "dQw4w9WgXcQ", got "M7lc1UVf-VE"`).
- **Bản vá (`src/study/learning.js`):** Chốt `targetVideoId`, `targetScope`, `savedMode` và `payload` (`episodeId`, `srtVersion`, `...change`) ngay lúc gọi `persist()` trước khi đưa vào `writeQueue`; chỉ cập nhật `renderSaveStatus()` nếu `targetScope === scope`.
- **Kiểm thử (`scripts/m1_dot2_cases.js`):** Thêm ca `Đợt 1 Luồng gọn: queued dictation save keeps video A ID and episode scope after switching to video B`; bổ sung helper `waitForDictationSaved` chờ đúng bản ghi Nghe chép lưu xong trong IndexedDB trước khi đóng và mở lại trang ở cả hai ca `M02 Nghe chép` và `dictation Skip`.

## 2. Kết quả kiểm tra & Thời gian chạy
- **Chạy riêng ca tái hiện (2 lượt):**
  - Lượt 1 (trước vá): `FAIL` (`Expected "dQw4w9WgXcQ", got "M7lc1UVf-VE"`) — `1.28s`.
  - Lượt 2 (sau vá): `PASS` (`1 passed, 0 failed`) — `1.11s`.
- **Build cuối (`python scripts/build.py`):** Exit `0` (`Built and validated 37 files in C:\Elis_Beta\dist`) — `0.79s`.
- **Chạy cả suite 1 lần trên bản cuối (`python -X utf8 scripts/test_m0.py`):** Exit `0` — **`203 passed, 0 failed`** — `18.87s`.
- Chưa kiểm tra tay trên Chrome/Edge với tab YouTube thật.

## 3. Câu hỏi cần Claude rà kỹ
1. Khi `setContext()` đổi sang tập khác của **cùng video** trong lúc `writeQueue` đang chạy, việc chốt `payload` gồm `episodeId` và `srtVersion` cùng `targetScope === scope` đã đủ cô lập trạng thái `Đã lưu` giữa hai tập chưa?
2. Nếu một lệnh lưu trong `writeQueue` ném lỗi ở tập cũ (ví dụ `srtVersion` đổi), `writeQueue = write.catch(() => {})` có đảm bảo các lệnh sau của tập mới vẫn chạy bình thường mà không làm hiện nhầm thông báo lỗi trên tập mới không?
