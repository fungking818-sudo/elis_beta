# Hướng dẫn làm việc với Elis

- Đọc mục kế hoạch Markdown của đợt đang làm. Khi chốt hoặc đổi yêu cầu, cập nhật mục đó và tiêu chí nghiệm thu trước khi giao code.
- Neon chọn một người triển khai cho mỗi phần code/test. Việc nhỏ đã rõ file, hành vi và ca kiểm tra thì Neon xử lý trực tiếp hoặc giao Hydrogen. Việc lớn, chạm nhiều luồng hoặc cần san hạn mức thì giao một job mới cho Sol High. Nếu việc nhỏ phát sinh phạm vi lớn hơn, Neon chốt lại phần còn lại trước khi bàn giao.
- Khi Neon đã chốt một phạm vi vừa và rõ, giao Sol một job để sửa và chạy test logic trong cùng phiên. Mặc định Sol tự làm. Chỉ dùng agent con khi có phần việc độc lập cụ thể đáng tách.
- Viết brief ngắn gồm commit nền, hành vi cần đạt, tên hàm/test, helper có thể dùng lại và ca nghiệm thu. Tìm theo tên trong repo, đọc phần liên quan trước rồi mở rộng khi cần. Neon đối chiếu diff và kết quả test bàn giao.
- Gom các lỗi đã xác minh vào một lượt vá khi có thể. Dùng lại kết quả kiểm tra khi biết rõ bản build và thay đổi sau đó không ảnh hưởng tới ca đó. Chạy lại các ca chịu ảnh hưởng và những kiểm tra bắt buộc của đợt.
- Ví dụ với prompt dịch, brief chỉ tới `buildTranslationPrompt`, phần lưu/lấy tập trong `src/storage/library.js` và ca xuất–nhập JSON trong `scripts/m1_dot2_cases.js`. Có thể dẫn lại bằng chứng tự nạp phụ đề của `05b1a28` cho những ca vẫn áp dụng sau thay đổi.
- Khi giao Sol, Sol chạy test logic của phần sửa. Neon phụ trách build để nghiệm thu và kiểm tra trình duyệt trên bản cuối. Hai bên dùng chung kết quả theo bản build.
- Sau mỗi lượt hoàn thành, kể cả vá nhỏ hoặc chỉ xác minh, cập nhật đúng mục Markdown của đợt trước khi báo xong. Ghi ngắn việc đã làm, file liên quan, phiên bản đã kiểm tra, ca đã chạy, kết quả và phần thiếu bằng chứng. Khi có commit cho thay đổi, đưa cập nhật Markdown vào cùng commit. Báo cáo cuối dẫn tới mục đã cập nhật.
- Cuối mỗi lượt, gửi `TOKEN_REPORT` theo job. Ghi người thực hiện, việc đã làm, input, cached input, output, số lần gọi công cụ, số agent con (kể cả 0 nếu đã biết) và lý do phải làm lại. Cached input đã nằm trong input. Nếu Anti hoặc worker thiếu số liệu token, ghi “không có số liệu” và báo thời gian, số lượt vá, kết quả test quan sát được.
- Nếu thấy cơ hội tiết kiệm cho lượt sau, kết thúc báo cáo bằng một đề xuất cụ thể dựa trên việc vừa quan sát. Nêu bước nào tốn công hoặc bị lặp, lần sau đổi gì và có thể so lại bằng số liệu nào.
