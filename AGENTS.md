# Hướng dẫn làm việc với Elis

- Đọc mục kế hoạch Markdown của đợt đang làm. Khi chốt hoặc đổi yêu cầu, cập nhật mục đó và tiêu chí nghiệm thu trước khi triển khai.
- Trong Antigravity, dùng `/anti` khi cần quy trình tự thực hiện. Model đang chọn tự khảo sát, sửa và kiểm tra trong cùng phiên. Chỉ gọi Codex, Hydrogen, Swarm hoặc agent khác khi người dùng yêu cầu rõ cho lượt đó.
- Chốt ngắn commit nền, hành vi cần đạt và ca nghiệm thu. Tìm theo đường dẫn hoặc tên hàm/test, gom lượt đọc liên quan và mở rộng phạm vi đọc khi có lý do cụ thể.
- Gom các lỗi đã xác minh vào một lượt vá khi có thể. Dùng lại kết quả kiểm tra khi biết rõ bản build và thay đổi sau đó không ảnh hưởng tới ca đó. Chạy lại các ca chịu ảnh hưởng và những kiểm tra bắt buộc của đợt.
- Khi sửa prompt dịch, bắt đầu từ `buildTranslationPrompt`, phần lưu/lấy tập trong `src/storage/library.js` và ca xuất–nhập JSON trong `tests/m1_dot2_cases.js`. Có thể dẫn lại bằng chứng tự nạp phụ đề của `05b1a28` nếu thay đổi không ảnh hưởng tới ca đó.
- Chạy ca liên quan trước, sau đó build và kiểm tra hồi quy bắt buộc của đợt trên bản cuối. Dùng lại kết quả đã có khi thay đổi sau đó không ảnh hưởng tới ca đã chạy.
- Sau mỗi lượt hoàn thành, kể cả vá nhỏ hoặc chỉ xác minh, cập nhật đúng mục Markdown của đợt trước khi báo xong. Ghi ngắn việc đã làm, file liên quan, phiên bản đã kiểm tra, ca đã chạy, kết quả và phần thiếu bằng chứng. Khi có commit cho thay đổi, đưa cập nhật Markdown vào cùng commit.
- **Không chụp hoặc xuất ảnh** để tiết kiệm token (trừ khi người dùng yêu cầu rõ bằng lời).
- **Bàn giao ngắn gọn.** Nêu kết quả, kiểm thử, phần chưa xác minh và mã commit khi có. Dẫn tới Markdown hoặc gói review khi cần. Ghi số liệu token và công cụ theo yêu cầu riêng của người dùng.
- **Riêng Codex** chịu trách nhiệm lập và cập nhật kế hoạch Elis, chốt phạm vi, thứ tự ưu tiên, tiêu chí nghiệm thu và soạn prompt giao việc khi cần. Codex kết thúc mỗi lượt bàn giao bằng mục **Kế hoạch tiếp theo**, nêu việc ưu tiên và cách biết đã xong trong 1–3 dòng. Anti chỉ cần báo kết quả phần được giao.
- Sau mỗi lượt sửa code hoặc giao diện, **ghi đè `docs/reviews/SONNET_REVIEW.md`** bằng gói review hiện tại. Đây là file duy nhất để người dùng tự gửi Claude. Đưa commit nền, diff thực tế liên quan, tiêu chí nghiệm thu, tóm tắt test và câu hỏi cụ thể vào cùng file. Không tạo bản sao trong `artifacts/local/`, file có tên theo phiên hoặc bản lưu mới. Xem phiên bản cũ trong Git khi cần. Ghi trạng thái chờ review nếu chưa có phản hồi. Khi người dùng gửi lại, đối chiếu với code và test trước khi chốt hoặc vá tiếp.
- Đặt prompt mẫu, log, ảnh, bản vá và gói bàn giao cục bộ trong `artifacts/local/` theo nhóm. Xem `README.md` để tìm mã nguồn, lệnh chạy và tài liệu.
