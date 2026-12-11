# Sắp xếp cấu trúc dự án Elis

**Nền kiểm tra.** `a14e965`. Bản sửa này tập trung vào vị trí tệp và đường dẫn phục vụ build/test. Mốc nghiệm thu là gói cài đặt trùng từng tệp và từng byte, cùng kết quả kiểm thử trình duyệt.

- Gom HTML, CSS và manifest vào `public/`. Giữ các mô-đun JavaScript theo nhóm nghiệp vụ trong `src/`. Build vẫn đặt đúng tệp ở các đường dẫn đã dùng trong `dist/`.
- Để lệnh build và chạy bộ kiểm thử ở `scripts/`. Chuyển ba bộ ca JavaScript vào `tests/`. Máy chủ kiểm thử lấy các tài nguyên chạy từ cùng danh sách đóng gói, để build và test dùng chung đường dẫn nguồn.
- Đưa gói review hiện tại vào `docs/reviews/`. Giữ đặc tả và hướng dẫn ở các điểm vào quen thuộc. Gom prompt mẫu, gói review cũ, log, ảnh, bản vá, bản nén và ghi chú rời vào các nhóm trong `artifacts/local/`. Các tệp cục bộ được giữ nguyên nội dung và nằm ngoài Git.
- Đối chiếu SHA-256 của toàn bộ gói `dist/` trước/sau, chạy bộ ca Chrome và Edge, kiểm tra tài liệu trỏ đúng thư mục mới. Giữ riêng các sửa đổi tài liệu đã có trước lượt này.

**Đã thực hiện.** Cập nhật `scripts/build.py`, `scripts/test_m0.py`, `README.md` và chỉ dẫn trong `AGENTS.md`. Đã đối chiếu nội dung từng tệp được chuyển, gồm 9 tệp trong Git và 51 tệp cục bộ. Danh sách đường dẫn cũ và mới lưu ở `artifacts/local/verification/file-moves.json`. Hai tài liệu có sửa đổi từ trước vẫn nằm ngoài commit này.

**Kết quả kiểm tra.** `dist/` có 37 tệp và trùng bản nền ở cả đường dẫn lẫn SHA-256. Chrome và Edge đều đạt `203/203`; Edge cần chạy lại với 90 giây chờ kết quả fixture tại máy này. Liên kết trong README hợp lệ và Git bỏ qua `dist/`, `artifacts/local/`, `__pycache__/`. Đã chuẩn bị gói review trong `docs/reviews/`, đang chờ review độc lập.
