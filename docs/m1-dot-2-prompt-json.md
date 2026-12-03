# Elis M1 Đợt 2 — Dán SRT, Sao chép Prompt dịch và Dán JSON

## Hướng dẫn luồng copy/paste (không cần tải hoặc đính kèm file)

1. **Mở video & nạp phụ đề tiếng Anh có mốc thời gian:**
   - Mở video qua popup Elis như Đợt 1.
   - Dán trực tiếp nội dung SRT có timestamp vào ô **Hoặc dán nội dung SRT có mốc thời gian** (`#srt-paste`) rồi bấm **Lưu SRT đã dán** (`#save-pasted-srt`), hoặc chọn file SRT qua `#srt-file` như cũ (cả hai đường đều dùng chung bộ phân tích `parseSrt`, giới hạn **2 MB** và sinh cùng danh sách câu + mốc mili giây).
   - Nếu nội dung dán bị lỗi, Elis chỉ rõ khối/dòng lỗi ở `#srt-error`, giữ nguyên phần chữ đang dán trong `#srt-paste` để sửa tại chỗ và bảo toàn dữ liệu đã lưu.
2. **Chọn tập & chuẩn bị ngữ cảnh dịch:**
   - Tạo hoặc chọn tập cần dịch (ví dụ **Tập B**). Ở khối **Dịch tập với AI** (`#translation-card`), nhập thêm **Ghi chú xưng hô và ngữ cảnh** (`#translation-notes`) nếu cần.
3. **Sao chép prompt dịch cho AI:**
   - Bấm **Sao chép prompt dịch tập** (`#copy-translation-prompt`). Prompt chỉ lấy đúng lời thoại thuộc tập đang chọn kèm mã câu (`cue-N`), mốc gốc và ghi chú xưng hô.
   - Nếu tập vượt giới hạn ký tự cấu hình (`DEFAULT_PROMPT_CHAR_LIMIT = 12000`), Elis tự chia thành nhiều phần ở ranh giới câu (`Phần 1/N`, `Phần 2/N`, ...), hiển thị các nút chuyển phần ở `#translation-parts` và bản xem trước dự phòng để Ctrl+C nếu trình duyệt chặn quyền clipboard.
   - Prompt gắn mã nhận diện lượt xuất (`exportId`, `episodeId`, `part`) theo đúng phiên bản SRT hiện hành và yêu cầu AI trả JSON ngay trong khung chat. Bấm lại với cùng phạm vi, ghi chú và phiên bản SRT sẽ tái sử dụng `exportId` cũ.
4. **Dán kết quả JSON → Kiểm tra → Lưu:**
   - Dán phản hồi JSON từ AI (chấp nhận JSON thuần, khối ` ```json ... ``` `, `~~~json ... ~~~` hoặc tiêu đề `json` ngay trước `{`, giới hạn 2 MB) vào `#translation-json-input` và bấm **Kiểm tra** (`#validate-translation`).
   - Xem trước tổng hợp (`Thêm mới`, `Giữ nguyên`, `Thay đổi`, `Thiếu`), danh sách câu gắn mốc SRT gốc (mọi mốc AI tự chèn bị bỏ qua), danh sách câu thiếu và bảng đối chiếu câu thay đổi (nếu ghi đè bản dịch cũ cần tích **Xác nhận ghi đè bản dịch đã lưu** `#confirm-overwrite`), rồi bấm **Lưu bản dịch** (`#save-translation`).
   - Dán nhiều phần theo thứ tự ngược (`Phần 2` trước `Phần 1`) vẫn ghép đúng câu vào tập; dán lặp cùng nội dung không tạo bản sao (chuẩn hóa Unicode NFC); nếu thiếu câu có thể lưu phần hợp lệ trước rồi bấm **Sao chép prompt bổ sung** (`#copy-missing-prompt`) cho các câu còn thiếu.
   - Đóng và mở lại trang học Elis để đọc lại toàn bộ bản dịch đã lưu dưới từng câu (`.cue-translation`).

## Các điểm đã sửa sau Review Sonnet 5.5 (`F1–F8`)

- **F1 (Cao):** Di chuyển bản dịch theo từng câu trong `src/storage/library.js` (`saveVideoSrt` & `saveEpisode`) khi SRT mới hoặc khi khôi phục tập `stale`; câu còn nguyên lời gốc giữ bản dịch hiện hành, câu đổi lời gốc giữ bản dịch cũ kèm đánh dấu `sourceChanged` (`(Lời gốc đã đổi — nên kiểm tra lại)`) và đưa vào prompt bổ sung; `inspectTranslationImport` và `saveEpisodeTranslations` luôn đối chiếu với `stored.lines` hiện có thay vì xóa ngầm.
- **F2 (Trung bình):** Thu hẹp phạm vi tập trong `saveEpisode` không xóa bản dịch các câu ngoài phạm vi; mở rộng lại phạm vi sẽ khôi phục đầy đủ bản dịch đã lưu.
- **F3 (Trung bình):** Bổ sung `sanitizeVideo` trong `src/storage/library.js` để cô lập/bỏ qua riêng các mục hỏng trong `translationExports`, `translations` hoặc `translationNotes` mà không làm khóa video, SRT hay tập.
- **F4–F8:** Tái sử dụng bản ghi `translationExports` trùng thông số; loại bỏ câu ngoài phạm vi tập hiện tại khỏi `missingCues` (`src/translation/import.js`); chỉ xóa bản xem trước khi `saveEpisodeTranslations` lưu thành công (`src/study.js`); đếm tổng số câu còn thiếu của tập trên nút `#copy-missing-prompt` sau khi lưu; hỗ trợ bọc `~~~`, tiêu đề `json\n`, giới hạn 2 MB JSON và chuẩn hóa NFC/NFD.
- **Nợ kỹ thuật ghi nhận (chưa sửa trong đợt này):** `F9` (`#translation-notes` chỉ được lưu khi bấm sao chép prompt; gõ xong mà đổi tập ngay trước khi bấm sao chép sẽ chưa lưu nháp).

## Kết quả Kiểm chứng

### 1. Kiểm thử tự động (chạy trực tiếp trên máy với sandbox bật, `C:\Elis_Beta\m1_dot2_unit_test.log`)
- `python scripts/build.py`: **Exit `0`**, đóng gói và xác thực **21 tệp** trong `dist/` (`icacls C:\Elis_Beta\dist` **Exit `0`**).
- **Chrome `158.0.8127.91`** (`python -X utf8 scripts/test_m0.py`): **Exit `0` — `123 passed, 0 failed`** (`108` ca Đợt 0–1 + `15` ca Đợt 2 trong `scripts/m1_dot2_cases.js`).
- **Edge `158.0.4370.45`** (`M0_CHROME` trỏ Edge): **Exit `0` — `123 passed, 0 failed`**.

### 2. Vòng thao tác clipboard thật trên bản `dist` (CDP `Extensions.loadUnpacked`, `headless=new`, sandbox bật)
- Nạp bản `dist` vào Chrome (`lncdbelbjegonnghbgffjfohcnjdeneg`) → dán SRT 5 câu bằng **`native Ctrl+V`** vào `#srt-paste` → bấm `#save-pasted-srt` lưu đủ 5 câu.
- Tạo Tập A (`cue-1..2`) & Tập B (`cue-3..5`), nhập ghi chú cho Tập B, bấm `#copy-translation-prompt`, đọc lại clipboard thật (`navigator.clipboard.readText()`) xác nhận có `exp-01`, `ep-2`, ghi chú và chỉ chứa câu của Tập B.
- Dán JSON lỗi `{bad json` bằng `native Ctrl+V` → bị từ chối rõ ràng và giữ nguyên dữ liệu cũ.
- Dán JSON hợp lệ Tập B bằng `native Ctrl+V` → **Kiểm tra** → **Lưu bản dịch** → đóng tab và mở lại trang học trong cùng profile → bản dịch Tập B còn nguyên, Tập A vẫn `0` bản dịch.

### 3. Mục còn thiếu bằng chứng (nghiệm thu tay tại Điểm dừng 2)
- Gửi prompt thật sang một dịch vụ AI (ChatGPT/Claude/Gemini...) và dán lại JSON thật từ câu trả lời.
- Kiểm tra trực quan có giao diện trên **Edge** unpacked cùng một **video YouTube thật**.
