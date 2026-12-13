# Claude review · Khóa và quyền Google AI sau 76dfbab

Claude đã xác nhận hàng ôn, bốn schema và enum `APPLICATION_JSON`. Mục 9.49 xử lý các điểm còn mở về tranh khóa và ghi thất bại khi thu hồi quyền.

## Nội dung rà lại

1. `syncState` và các thao tác ghi dùng chung Web Lock trong `src/ai/gemini.js`. Bản đọc đợi lần ghi hoàn tất. Xóa khóa đối chiếu revision đã thấy và từ chối nếu tab khác vừa tạo revision mới.
2. Nếu kho local không ghi được trạng thái tắt lúc mất quyền, Elis ghi dấu cần Bật lại trong kho phiên. Tab đang mở giữ thêm cờ cục bộ nếu cả hai lần ghi đều lỗi. Service worker thử ghi lại trạng thái tắt khi Chrome trả quyền. Lần bấm Bật thành công mới xóa dấu.
3. Hai ca hồi quy trong `tests/m2c_cases.js` dùng Web Locks của trình duyệt và giả lập dữ liệu kho, mạng, quyền. Kiểm cả lần đọc trong lúc giữ khóa ghi và lệnh Xóa theo bản cũ. Nhánh mất quyền mô phỏng cả Trang học mở và mọi Trang học đóng.

## Kiểm chứng

- Kịch bản độc lập trước/sau **0/4 → 4/4**. Ca 2c chạy riêng **16/16 Chrome** và **16/16 Edge**. Build **46 tệp**.
- Schema và model giữ theo tài liệu Google. Google ghi `minimal` là chế độ mặc định của Gemini 3.5 Flash-Lite. [Hướng dẫn chuyển đổi Google](https://aistudio.google.com/docs/whats-new-gemini-3.6#migrate-to-gemini-3-5-flash-lite)
- Hồi quy **251/251 Edge** và **251/251 Chrome** khi chạy lần lượt. Bản cài chưa được thử quyền trực tiếp và chưa gọi Gemini với khóa thật.

Nếu còn phát hiện, ghi vị trí, tác động và cách tái hiện. Tệp kèm diff tại `C:\Elis_Beta\artifacts\local\reviews\ELIS_2C_FINAL_CLAUDE.md`.
