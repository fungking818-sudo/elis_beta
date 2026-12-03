# Elis M0 — Một tab học và phát video liền mạch

## Hành vi đã triển khai

- Lần nạp đầu tiên từ popup mở một tab học. Nạp lại cùng video bằng link YouTube, link rút gọn hoặc video ID sẽ đưa tab hiện có ra trước mà không tải lại trang. Vị trí phát và trạng thái phát hoặc tạm dừng được giữ trong trang.
- Khi nhập video khác, Elis nạp video mới trong cùng tab. Nếu có nhiều tab học từ bản trước, Elis chọn tab được dùng gần nhất. Khi không còn tab học hợp lệ, lần nạp tiếp theo mở một tab mới.
- Popup xóa nội dung ô nhập khi gửi thành công. Khi mở lại từ trang học, trang khác hoặc ngay trên video YouTube vừa nạp, ô nhập để trống. Nếu đang xem một video YouTube khác, popup điền sẵn link của video đó. Link không hợp lệ vẫn nằm trong ô để người dùng sửa.
- Service worker xử lý tuần tự các yêu cầu mở từ popup, kể cả khi chúng mang hai video ID khác nhau. Khi đổi video, bản ghi của tab được giữ trong lúc tài liệu mới tải. Thông báo rời trang từ tài liệu cũ không xóa bản ghi của tài liệu mới.
- Trang học dùng điều khiển của YouTube để phát, tạm dừng và tua. Đã bỏ bảng nhập mốc thủ công, các nút phát theo mốc và ô đánh dấu chữ gắn trong hình. Video phát liền mạch qua các cảnh có chữ.
- Nút **Tắt CC** gửi lệnh tắt phụ đề YouTube. Nhật ký vẫn ghi `hide-captions-requested` kèm vị trí phát. Sự kiện này xác nhận Elis đã gửi lệnh. Để xác nhận CC đã tắt, quan sát phụ đề YouTube trên hình.
- Mốc lời thoại và luồng dán JSON từ AI thuộc M1. Đợt này cập nhật giao diện và luồng phát của M0.

## Việc chuyển sang M1

- “Thử trình phát YouTube” là tiêu đề tạm của M0. Đề xuất ở đầu M1 đổi tên hiển thị thành **Trang học Elis**, đồng bộ tiêu đề tab và tên extension, rồi bỏ dòng hướng dẫn mở video khi video đã có. Xem [kế hoạch M1 và prompt giao Anti](superpowers/plans/2026-12-03-m1-trang-hoc-elis.md).

## Kiểm chứng

- Build thành công với 16 tệp trong `dist/`. Bộ test M0 đạt 78/78 trên cả Chrome và Edge headless. Ca mới dùng trình phát mô phỏng để xác nhận **Tắt CC** chỉ gửi lệnh phụ đề và vị trí phát tiếp tục tăng. Các ca cho giao diện nhập mốc đã bỏ được gỡ cùng giao diện. Bộ kiểm thử mô-đun phát theo mốc vẫn chạy.
- Kiểm tra bản `dist/` nạp dưới dạng unpacked trên Chrome 158.0.8127.38 và Edge 158.0.4370.45 headless với hồ sơ tạm. Gửi Enter qua trang popup của extension. Mở lại popup thấy ô nhập trống. Gửi lại A giữ nguyên tab và tài liệu. Chuyển sang B giữ cùng tab ID và đăng ký tài liệu mới. Đóng tab rồi gửi lại A tạo một tab mới.
- Lần kiểm tra headless xác nhận luồng mở tab. Thao tác từ icon trên thanh công cụ và phát YouTube trực tuyến thuộc phần kiểm tra thủ công.

## Tạo bản cài thử

Từ thư mục repo, chạy bằng Python 3.12 trở lên.

```powershell
python scripts/build.py
python -X utf8 scripts/test_m0.py
```

Mở trang quản lý extension của Chrome hoặc Edge và chọn thư mục `dist/` bằng **Load unpacked**. Nếu Elis đã được nạp từ thư mục đó, bấm **Reload**.
