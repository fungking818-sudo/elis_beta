# Elis M0 — Một tab học mặc định

## Hành vi đã triển khai

- Lần nạp đầu tiên từ popup mở một tab học. Nạp lại cùng video bằng link YouTube, link rút gọn hoặc video ID sẽ đưa tab hiện có ra trước mà không tải lại trang. Vị trí phát và trạng thái phát hoặc tạm dừng được giữ trong trang.
- Khi nhập video khác, Elis nạp video mới trong cùng tab. Nếu có nhiều tab học từ bản trước, Elis chọn tab được dùng gần nhất. Khi không còn tab học hợp lệ, lần nạp tiếp theo mở một tab mới.
- Popup tiếp tục lưu link hoặc ID hợp lệ vừa gửi thành công. Trên trang YouTube, popup ưu tiên link video đang mở.
- Service worker xử lý tuần tự các yêu cầu mở từ popup, kể cả khi chúng mang hai video ID khác nhau. Khi đổi video, bản ghi của tab được giữ trong lúc tài liệu mới tải. Thông báo rời trang từ tài liệu cũ không xóa bản ghi của tài liệu mới.

## Kiểm chứng

- Build thành công với 16 tệp trong `dist/`. Bộ test M0 đạt 81/81, gồm ca gửi hai video gần nhau, đổi video trong cùng tab, đóng rồi nạp lại và sự kiện đến muộn từ tài liệu cũ.
- Kiểm tra bản `dist/` nạp dưới dạng unpacked trên Chrome 158.0.8127.38 và Edge 158.0.4370.45 headless với hồ sơ tạm. Gửi Enter qua trang popup của extension. Gửi lại A giữ nguyên tab và tài liệu. Chuyển sang B giữ cùng tab ID và đăng ký tài liệu mới. Đóng tab rồi gửi lại A tạo một tab mới.
- Lần kiểm tra headless xác nhận luồng mở tab. Thao tác từ icon trên thanh công cụ và phát YouTube trực tuyến thuộc phần kiểm tra thủ công.

## Tạo bản cài thử

Từ thư mục repo, chạy bằng Python 3.12 trở lên.

```powershell
python scripts/build.py
python -X utf8 scripts/test_m0.py
```

Mở trang quản lý extension của Chrome hoặc Edge và chọn thư mục `dist/` bằng **Load unpacked**. Nếu Elis đã được nạp từ thư mục đó, bấm **Reload**.
