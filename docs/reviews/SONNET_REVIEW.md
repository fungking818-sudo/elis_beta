# Claude review · Elis 2c sau vòng phản hồi

Chờ Claude kiểm tra lại. Nền bản vá `d6572a3`, kế hoạch ở mục 9.48.

## Các điểm đã đối chiếu

- Ghi cài đặt thất bại trước khi chạm vào khóa giữ cấu hình hữu hiệu đọc lại từ kho. Lỗi đọc hiển thị riêng và tạm chặn gửi. Lần gọi lại `init()` trả trạng thái hiện tại.
- Đọc kho theo thứ tự. Sự kiện đến muộn có cùng trạng thái giữ phiên đang chạy. Quay về cùng cài đặt sau khi đã tắt/bật vẫn có mã phiên cài đặt khác và bản xem trước cũ bị chặn.
- Lỗi giới hạn truy cập kho của khóa từng được nhớ và lỗi ghi/xóa dở có trạng thái xử lý khóa. Cả bốn bản xem trước và thao tác Gửi đều báo trạng thái này. Xóa lại được trong cài đặt. Kiểm tra API kho và tạo UUID trước khi vô hiệu bản khóa đang dùng.
- Service worker trong `src/extension/action.js` ghi trạng thái tắt khi Chrome báo thu hồi quyền Google, kể cả khi không có Trang học mở. Trang học kiểm quyền khi vào, khi làm mới cài đặt và trước khi gửi.
- Hàng ôn đã theo bốn nhóm ưu tiên từ `buildReviewQueue`. Hàm trả đủ số câu mới và ôn đã làm trong ngày. Bộ kiểm thử bao phủ gợi ý rỗng, gợi ý thiếu mục, có sao, câu nghi sai, ngân sách còn lại và giới hạn lô nhỏ.
- Tài liệu REST v1beta xác nhận `responseFormat.text.mimeType = APPLICATION_JSON`. Cấu hình `thinkingLevel` đi theo từng model. Bốn schema hiện tại dùng `type`, `properties`, `items`, `required` và đều được chuyển đúng. [REST generateContent](https://aistudio.google.com/api-reference/generate-content#GenerationConfig), [Flash-Lite](https://aistudio.google.com/docs/whats-new-gemini-3.6#migrate-to-gemini-3-5-flash-lite), [3.8 Flash](https://aistudio.google.com/docs/whats-new-gemini-3.8#migrate-to-gemini-3-8-flash).

## Câu hỏi cần rà lại

1. Kiểm tra hai tab nhận sự kiện kho muộn cùng lúc người học bấm Gửi hoặc đổi cài đặt. Tập trung vào `syncState`, `storeKey` và `markPermissionLost`.
2. Tình huống Chrome thu hồi quyền rồi cấp lại khi mọi Trang học đã đóng. Kiểm tra phối hợp giữa service worker và lần mở lại trang học.
3. Xem mã hàng ôn và schema đính kèm để khép hai điểm thiếu ngữ cảnh ở vòng trước. Nếu còn lỗi, nêu vị trí, tác động và cách tái hiện.

## Kiểm thử

- Ca mô phỏng phản hồi Claude từ 0/8 lên 8/8. Nhóm 2c đạt 14/14 trên mỗi trình duyệt. Build 46 tệp.
- Chrome DevTools xác nhận ở 360 px rằng lỗi xóa khóa hiện cùng cảnh báo trong Cài đặt và Kể lại, cho xóa lại, giữ nháp và phát sinh 0 yêu cầu.
- Hồi quy đạt 249/249 trên Chrome và 249/249 trên Edge. Edge đạt khi chạy riêng sau lượt song song rớt hai ca Nghe chép cũ. Phần API thật và hộp thoại quyền trên bản cài vẫn chờ nghiệm thu trực tiếp. Gói có diff và mã đối chiếu tại `C:\Elis_Beta\artifacts\local\reviews\ELIS_2C_FOLLOWUP_CLAUDE.md`.
