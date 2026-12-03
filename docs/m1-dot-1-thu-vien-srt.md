# Elis M1 Đợt 1 — Trang học, thư viện video và SRT

## Hành vi đã triển khai

- Đổi tiêu đề trang học (`<title>`, `<h1>`) thành **Trang học Elis** và tên extension trong `public/manifest.json` thành **Elis**. Trạng thái trống giữ hướng dẫn **Mở popup Elis để nạp video**; khi đã mở video, ẩn hướng dẫn trống và ưu tiên phần trình phát, thư viện và phụ đề.
- Lưu video theo YouTube ID trong IndexedDB (`src/storage/library.js`, DB `elis-study`), tự gộp các dạng link đầy đủ, `youtu.be`, `shorts`, `live` và raw ID thành đúng một mục thư viện, lưu được trước khi có SRT, cho sửa tên video và mở lại từ thư viện ngay trong một tab học mặc định (`history.replaceState` cập nhật trước khi gửi `pageUrl` về service worker).
- Nạp tệp SRT tiếng Anh UTF-8 (`src/subtitles/srt.js`): xử lý UTF-8 BOM, xuống dòng CRLF/LF/CR, câu nhiều dòng, mốc qua một giờ (kể cả `100:...`), tọa độ SubRip cuối dòng thời gian và gán mã ổn định `cue-N` cùng mốc mili giây tuyệt đối.
- Từ chối tệp rỗng, sai UTF-8/UTF-16, thiếu dòng trống giữa các khối, mốc bắt đầu đi lùi hoặc mốc đầu không nhỏ hơn mốc cuối kèm thông báo đúng khối và dòng; giao dịch IndexedDB hoàn nguyên an toàn để bảo toàn toàn bộ dữ liệu cũ.
- Tạo, sửa và chuyển nhiều tập rời nhau trên cùng video theo **Câu đầu** / **Câu cuối** (`src/subtitles/episodes.js`), xem trước số câu, tổng mốc thời gian và câu chạm biên trước khi lưu. Khi thay SRT mới, chỉ cập nhật mốc cho tập đang ở phiên bản ngay trước nếu giữ nguyên lời thoại ở cả hai câu biên; tập cần rà soát giữ nguyên trạng thái stale qua các lần nhập tiếp theo và hiển thị mốc đã lưu để người học chọn lại.
- Danh sách câu chỉ hiển thị các câu thuộc tập đang chọn; nút **Nghe lại** tua đến đầu câu và phát tiếp liền mạch, giữ **Tắt CC**, rule chống lỗi `153` và một tab học của M0.

## Review Claude Web (`Sonnet 5.5 Medium`)

- Phiên review hai lượt tại `https://claude.ai/chat/5c4903d2-f5d4-404d-8994-1df29968e548` (tài khoản `tien654`) trên `SONNET_REVIEW.md` và `W_TAB_FILES.md`.
- Các điểm đã đối chiếu và sửa xong qua Codex 6.2 Sol High (`task-950`, `thread_id 01a23a1e-ff04-7d70-ac28-03b97a550aec`):
  - `B1`: bắt lỗi thiếu dòng trống giữa hai khối SRT (vẫn giữ câu thoại chỉ có số hợp lệ).
  - `B2`: khóa sticky stale (`episode.srtVersion === previousSrt.version`) và đối chiếu lời thoại hai câu biên khi thay SRT; hiển thị khoảng thời gian cũ ở `#episode-stale`.
  - `B3`: yêu cầu mốc bắt đầu cue không lùi và `startMs < endMs` ở phạm vi tập (vẫn cho phép cue chồng lấn hợp lệ).
  - `B4` & `B5`: bắt UTF-16 BOM và UTF-8 `fatal: true` trả lỗi rõ khối/dòng, đồng thời nhận tọa độ SubRip cuối dòng timing.
  - `S1`: map thông báo riêng cho `QuotaExceededError`, đóng kết nối khi `onversionchange`, ghi log lỗi nếu ghi DB lỗi sau khi đổi video.
  - `T1` & `T2`: dùng bản đăng ký `registry` đúng `documentId` khi `getContexts().documentUrl` giữ URL cũ lúc `readStudyState` timeout, và thêm hạn dùng 15 giây (`pendingAt`) cho trạng thái `pending`.

## Kiểm chứng

- `python scripts/build.py`: thoát `0`, đóng gói và kiểm tra 19 tệp trong `dist/` (`icacls C:\Elis_Beta\dist` giữ nguyên ACL kế thừa).
- `python -X utf8 scripts/test_m0.py` (Chrome `158.0.8127.91`, sandbox bật): thoát `0`, **101 passed, 0 failed**.
- `M0_CHROME="C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe" python -X utf8 scripts/test_m0.py` (Edge `158.0.4370.45`, sandbox bật): thoát `0`, **101 passed, 0 failed**.
- Playwright headless với bản `dist/` unpacked trên Chrome và Edge: xác nhận gộp URL/ID thành 1 mục thư viện, giữ 1 tab khi đổi video từ thư viện (`pageUrl` cập nhật dù `sender.url` giữ URL gốc), nhận tọa độ SRT và giữ trạng thái tập stale sau reload.
- Chụp kiểm chứng giao diện Light/Dark trên Chrome headless ở `1280×900` không tràn ngang.
- Chưa kết nối được `chrome-devtools` MCP trong phiên này; thao tác bấm biểu tượng Elis trên thanh công cụ thật và phát video YouTube trực tuyến dài trên 1 giờ thuộc **Kiểm tra thủ công / Thiếu bằng chứng** trước khi chốt **Điểm dừng 1**.

## Tạo bản cài thử

```powershell
python scripts/build.py
python -X utf8 scripts/test_m0.py
```

Nạp hoặc **Reload** thư mục `dist/` trên Chrome và Edge để nghiệm thu **Điểm dừng 1**.
