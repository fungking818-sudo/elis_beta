# Claude review · Elis 2c sau kiểm tra độc lập

Chờ Claude review. Nền bản vá `88eaf68`. Phạm vi theo mục 9.46–9.47 của kế hoạch học gọn.

## Hành vi cần đạt

- Tab B đã mở xem trước. Tab A xóa khóa, tắt AI hoặc đổi cấu hình. B yêu cầu người học xem trước lại và chặn gửi theo phiên cũ, kể cả khi thay đổi xảy ra trong lúc chờ kiểm quyền hoặc đọc phản hồi.
- Chỉ dùng kho lâu dài sau khi Chrome giới hạn quyền truy cập. Xóa kho lỗi phải hiện lỗi và cho thử lại. Ghi khóa dở dang phải khóa phiên, kể cả mở tab mới. Khóa và dữ liệu gửi chỉ đi qua luồng người học xác nhận.
- AI xếp thứ tự các câu Elis đã chọn sau trần ngày, giữ nhóm ưu tiên, thời hạn và tập ID. Ca 20 đến hạn và 5 mới vẫn giữ 15 câu. Ca 6 mới giữ chính 5 câu đã chọn.
- Danh mục Google AI dùng `gemini-3.5-flash-lite` và `gemini-3.8-flash`. Cấu hình 2.5 cũ vẫn mở đúng lựa chọn. Phần xem trước hiển thị model thật. `generateContent` dùng JSON schema theo `responseFormat`, báo rõ nếu phản hồi bị cắt.

## Câu hỏi review

1. Với `readSharedState`, `changeSettings`, `storeKey` và `sendStructured`, có khe hở nào làm yêu cầu từ phiên cũ đi tiếp khi sự kiện kho đến muộn, hoặc làm chìa khóa cũ hoạt động lại sau khi ghi/xóa dở? Xét cả hai tab, đọc body chậm và lỗi ở từng lần ghi.
2. Cả bốn màn hình có so đúng phiên xem trước trước khi gửi? Khi hủy, nháp còn nguyên và thông báo có chỉ đúng thao tác để gửi lại? Có đường nào cho người dùng hiểu nhầm đã xóa khóa?
3. Khi áp dụng một gợi ý thiếu mục hoặc cố trộn các nhóm ưu tiên, bộ ôn có giữ đủ tập ID ban đầu và kết quả tại máy?
4. Đối chiếu trường REST `generationConfig.responseFormat` và các mức suy luận với [tài liệu generateContent](https://aistudio.google.com/api-reference/generate-content#GenerationConfig) và [hướng dẫn chuyển lên 3.8 Flash](https://aistudio.google.com/docs/whats-new-gemini-3.8#migrate-to-gemini-3-8-flash). Chỉ ra vấn đề có thể tái hiện khi gọi API thật.

## Kiểm chứng

- `review_2c.mjs` 7/7 và `review_2c_queue.mjs` 3/3. Build 46 tệp. Hồi quy 245/245 trên Chrome và Edge, dùng runner hiện có với thời gian chờ 90 giây.
- Chrome DevTools kiểm giao diện 360 và 1.024 px với khóa thử và phản hồi mô phỏng. Kiểm kích thước, ô khóa mật khẩu, đổi model và xem trước lại, xóa thất bại rồi thử lại, giữ bản nháp và đếm yêu cầu.
- Chưa gọi Gemini thật, chưa kiểm hộp thoại cấp quyền bằng bản cài trên hồ sơ người dùng. Kiểm thử dùng dữ liệu giả. Kết quả hồi quy theo mục 9.47.

Bản gửi Claude ở `C:\Elis_Beta\artifacts\local\reviews\ELIS_2C_CODEX_CLAUDE.md` chứa nội dung này và diff từ nền. Vui lòng báo lỗi theo vị trí, tác động và cách tái hiện.
