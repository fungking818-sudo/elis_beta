# Hướng dẫn làm việc với Elis

- Đọc mục kế hoạch Markdown của đợt đang làm. Khi chốt hoặc đổi yêu cầu, cập nhật mục đó và tiêu chí nghiệm thu trước khi giao code.
- Neon chọn một người triển khai cho mỗi phần code/test. Việc nhỏ đã rõ file, hành vi và ca kiểm tra thì Neon xử lý trực tiếp hoặc giao Hydrogen. Việc lớn, chạm nhiều luồng hoặc cần san hạn mức thì giao một job mới cho Sol High. Nếu việc nhỏ phát sinh phạm vi lớn hơn, Neon chốt lại phần còn lại trước khi bàn giao.
- Viết brief ngắn gồm commit nền, hành vi cần đạt, tên hàm/test, helper có thể dùng lại và ca nghiệm thu. Tìm theo tên trong repo, đọc phần liên quan trước rồi mở rộng khi cần. Neon đối chiếu diff và kết quả test bàn giao.
- Gom các lỗi đã xác minh vào một lượt vá khi có thể. Dùng lại kết quả kiểm tra khi biết rõ bản build và thay đổi sau đó không ảnh hưởng tới ca đó. Chạy lại các ca chịu ảnh hưởng và những kiểm tra bắt buộc của đợt.
- Khi giao Sol, Sol chạy test logic của phần sửa. Neon phụ trách build để nghiệm thu và kiểm tra trình duyệt trên bản cuối. Hai bên dùng chung kết quả theo bản build.
- Sau mỗi lượt hoàn thành, kể cả vá nhỏ hoặc chỉ xác minh, cập nhật đúng mục Markdown của đợt trước khi báo xong. Ghi ngắn việc đã làm, file liên quan, phiên bản đã kiểm tra, ca đã chạy, kết quả và phần thiếu bằng chứng. Khi có commit cho thay đổi, đưa cập nhật Markdown vào cùng commit. Báo cáo cuối dẫn tới mục đã cập nhật.
- Khi bàn giao cho người dùng tối ưu lượt sau, gửi `TOKEN_REPORT` theo job. Ghi người thực hiện, việc đã làm, input, cached input, output, số lần gọi công cụ và lý do chạy lại nếu đo được. Cached input đã nằm trong input. Khi Hydrogen hoặc công cụ khác thiếu usage, ghi “không có số liệu” và kèm thời gian, số lượt làm lại, kết quả test nếu có.
