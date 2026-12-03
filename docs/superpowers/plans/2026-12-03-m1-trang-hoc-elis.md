# Elis M1 (M01) — Một tập học được

Trạng thái ngày 03/12/2026 · Kế hoạch giao việc. Bản M0 hiện tại dùng tiêu đề “Thử trình phát YouTube”. Các mục dưới đây sẽ được triển khai khi giao M1.

**Kết quả cần đạt.** Người học mở Elis, lưu một video, nạp SRT tiếng Anh, chọn một tập, sao chép prompt cho AI, dán JSON trả về và xem Vietsub đúng lời. Sau đó người học chuyển sang tự dịch, thấy Engsub và ô nhập ở sidebar, rồi đóng và mở lại vẫn còn nháp.

**Nền triển khai.** Dùng extension Manifest V3, HTML/CSS và ES modules JavaScript hiện có. Tái sử dụng bộ phân tích link và trình phát M0. Dự kiến dùng IndexedDB để lưu video, tập, phiên bản SRT, bản dịch và nháp trên máy. Giữ quy trình build và test Python hiện có.

Tham chiếu [SRS tiếng Việt](../../../SRS-Extension-hoc-tieng-Anh-YouTube.md) · [kế hoạch tổng thể](2026-12-01-ke-hoach-trien-khai.md) · [bàn giao M0](../../m0-mot-tab-hoc.md).

## Quyết định giao diện và phạm vi

- Đề xuất `<h1>` là **Trang học Elis**, tiêu đề tab là **Trang học Elis**, tên ở trình quản lý extension là **Elis**. Dùng hướng dẫn **Mở popup Elis để nạp video** trong trạng thái trống hiện có. Khi đã có video, dành chỗ cho nội dung học. Sửa nhãn và mô tả ở mã nguồn `study.html` và `public/manifest.json`, rồi build lại `dist`.
- Bảng nhập mốc thử của M0 đã được gỡ. Trong M1, mốc từng câu lấy từ SRT. Người học chọn phạm vi tập theo các câu có sẵn. Nếu bổ sung AI gợi ý biên tập, dùng mã câu đầu/cuối để xác định phạm vi trên SRT và cho người học xác nhận trước khi lưu.
- Chọn tập giới hạn danh sách câu và nội dung gửi AI. Video vẫn phát liền mạch qua mọi cảnh. Chọn một câu hoặc bấm **Nghe lại** có thể tua đến câu theo thao tác của người học. Giữ nút **Tắt CC** cho phụ đề YouTube.
- Trao đổi với AI bằng clipboard. Người học bấm **Sao chép prompt dịch**, gửi cho AI họ chọn, rồi **dán văn bản JSON trực tiếp** vào Elis và bấm **Kiểm tra**. File SRT là đầu vào riêng.
- M1 gồm **Xem hiểu** và **Tự dịch**. Các bước nghe chép, chấm điểm và sổ lỗi thuộc M2. Tra từ, IPA, shadowing và ghi âm thuộc M3.

## Đợt 1 · Tên trang, thư viện và SRT

1. Đổi các nhãn của trang học và extension theo phần trên. Kiểm tra cả trang trống lẫn trang có video.
2. Lưu video theo YouTube ID, dùng lại từ thư viện mà không phải dán link nữa. Một video vẫn lưu được trước khi có SRT. Giữ một tab học mặc định như M0.
3. Nạp SRT UTF-8, xử lý BOM, dòng thoại nhiều hàng và mốc qua một giờ. Giữ thời gian tuyệt đối theo mili giây, phiên bản SRT và mã ổn định của từng câu.
4. Cho tạo và đổi tập theo câu đầu/cuối, xem trước phạm vi và các câu chạm biên. Nếu chưa có phụ đề hoặc file sai, hiển thị lỗi và bảo toàn dữ liệu đã lưu.

**Điểm dừng 1.** Build chạy. Mở cùng một video bằng link đầy đủ và link rút gọn chỉ có một mục thư viện. Một SRT mẫu dài trên một giờ có hai tập rời nhau. Mở lại extension vẫn thấy video, tập và đúng danh sách câu. SRT sai báo vị trí có thể sửa.

## Đợt 2 · Sao chép prompt và dán JSON

1. Chọn tập B rồi sao chép prompt gồm đúng các câu của B, mã câu, mốc gốc, hướng dẫn dịch theo ngữ cảnh và ghi chú xưng hô nếu có. Chia phần ở ranh giới câu khi vượt giới hạn. Lưu phạm vi câu và phiên bản SRT gắn với mỗi lượt xuất.
2. Dùng hợp đồng tối thiểu dưới đây. `exportId` nhận diện lượt xuất tương ứng với phiên bản SRT và phạm vi đã chọn. AI dịch trường `vi` và giữ nguyên các mã. Elis lấy mốc từ SRT đã lưu.

```json
{
  "exportId": "exp-01",
  "episodeId": "ep-b",
  "part": 1,
  "lines": [{ "id": "cue-142", "vi": "Dạo này bạn thế nào?" }]
}
```

3. Kiểm tra trước khi lưu. JSON hỏng, sai lượt xuất, sai tập, mã câu lạ hoặc trùng mã trong cùng một phản hồi phải báo rõ và giữ bản cũ. Nếu chỉ thiếu một số câu, cho xem trước phần hợp lệ và số câu thiếu, rồi tạo prompt bổ sung. Dán lại cùng kết quả không nhân bản. Nội dung đã dịch nếu thay đổi cần có xác nhận ghi đè.

**Điểm dừng 2.** Dịch đúng tập B qua một AI do người dùng chọn. Dán trực tiếp hai phần theo thứ tự ngược vẫn ghép đúng. Thử JSON sai cú pháp, sai tập, phản hồi từ phiên bản SRT cũ và dán lặp. Tập A giữ nguyên.

## Đợt 3 · Xem hiểu, tự dịch và học tiếp

1. **Xem hiểu** hiện Vietsub dưới video theo mốc SRT. Đồng bộ khi người học tua, tạm dừng và phát lại. Câu chưa dịch có trạng thái rõ ràng.
2. **Tự dịch** hiện Engsub dưới video. Sidebar bên phải hiện mốc, câu Anh và ô điền tiếng Việt theo từng câu. Trong lúc làm, ẩn Vietsub, nghĩa từ, cách đọc và IPA. Cho tua tới câu bằng sidebar.
3. Tự lưu nháp theo video, tập và câu. Khôi phục tập, chế độ, câu đang làm và bản nháp khi mở lại. Chỉ hiện **Đã lưu** khi dữ liệu đã ghi thành công.

**Điểm dừng 3.** Dùng video YouTube thật có hai tập. Đi hết luồng chọn B → lấy JSON từ AI → dán → xem Vietsub đúng câu → tự dịch → mở lại đúng nháp. Đối chiếu Chrome và Edge. Kiểm tra tab M0, **Tắt CC** và phát liền mạch vẫn dùng được.

## Prompt dán vào Anti

```text
Neon High phụ trách M1 của Elis. Đọc kế hoạch 2026-12-03-m1-trang-hoc-elis.md và SRS trong repo. Dùng ba điểm dừng trong kế hoạch, bắt đầu Đợt 1. Sau mỗi đợt trả bằng chứng và chờ tôi nghiệm thu trước khi làm tiếp.

Giao Hydrogen làm người duy nhất sửa code và chạy test. Neon đọc diff và xác minh bản build. Nếu cần review độc lập ở đợt nhập JSON và lưu dữ liệu, chỉ dùng Sonnet 5.5 qua /browser trên Claude Web sau khi có diff và log test của cùng bản sửa.

Ưu tiên đổi tên màn hình thành “Trang học Elis”, lưu video theo YouTube ID, nạp SRT Anh và chọn tập theo câu. Dùng luồng clipboard để gửi prompt cho AI rồi dán trực tiếp văn bản JSON trong Đợt 2. Mốc hiển thị dùng SRT gốc. Video tiếp tục qua mọi cảnh. Không đưa lại bảng nhập mốc thử M0.

Trước mỗi lần bàn giao, chạy build và test hiện có, thêm ca hồi quy phù hợp với đợt đang làm, và kiểm tra từ bản dist trên Chrome/Edge khi cần bằng chứng trình duyệt. Cập nhật Markdown với hành vi đã triển khai và phần còn thiếu. Báo file đã sửa, lệnh và kết quả test, ca người dùng có thể tự thử, commit và trạng thái push. Nếu đợt chưa hoàn tất, cập nhật HANDOFF.md với lỗi cụ thể và bước tiếp theo.
```
