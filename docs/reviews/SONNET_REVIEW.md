Hãy review triển khai **Đợt 2b.1** trên nền `a6b4335` dưới đây và **trả lời ngắn gọn ngay trong chat (KHÔNG tạo artifact)**.
Nếu còn lỗi chặn, ghi mỗi lỗi 1 dòng theo mẫu: `vị trí · tác động · cách kiểm tra`. Nếu 0 lỗi chặn, xác nhận chốt để Codex rà và push.

# Elis — Gói review: Triển khai Đợt 2b.1 (nền `a6b4335`)

**Trạng thái:** Đang chờ review Claude / Codex rà và push (đã commit local, chưa push). Dừng đúng phạm vi 2b.1 — chưa làm lịch ôn (2b.2) hay API (2c).

## 1. Tóm tắt thay đổi
1. **`src/study/dictation.js`:**
   - Thêm `analyzeDictation(expected, answer)`, `nextDictationHint(expected, answer, currentHints, kind)`, `formatHintWord(word, revealedLetters)`, `hintableLength(word)`; `checkDictation` gọi lại `analyzeDictation` và giữ nguyên cấu trúc trả về `{ tokens, expectedCount, complete }` cùng quy tắc dấu chấm / dấu nháy hiện tại.
   - Phân loại từng vị trí thành `match` / `wrong` / `missing` / `extra` / `punctuation`; dấu chấm (`.`) không bao giờ vào danh sách `words` hay được tính là từ nghe sai; nếu chỉ có từ thừa hoặc lỗi dấu chấm thì `firstIncorrectWord === null` nên 💡/👁 không làm lộ từ kế tiếp.
2. **`src/storage/library.js`:**
   - Mở rộng `saveStudyProgress` xác thực và lưu `attempts`, `firstResult`, `lastResult`, `hints` trong `studyProgress.episodes[episodeId].dictation[cueId]` (khớp `videoId`, `episodeId`, `srtVersion`).
   - Dữ liệu cũ không có các trường lịch sử vẫn nạp hợp lệ và giữ nguyên `undefined` (chưa biết).
3. **`public/study.html`, `public/study.css`, `src/study/learning.js`:**
   - Thêm 2 nút icon vuông (`28×28px`, SVG riêng biệt) `#dictation-hint-letter` (💡) và `#dictation-hint-word` (👁) cạnh `#learning-draft`, cùng `#dictation-hint-output` (không lộ `#dictation-answer` hay `#learning-lookup`).
   - Lần Enter đầu tiên ghi `firstResult` (bảo toàn qua các lần sửa đúng sau); mỗi lần Enter tăng `attempts` và cập nhật `lastResult`; `Làm lại` xóa sạch lịch sử của riêng câu hiện tại.

## 2. Kết quả kiểm thử
- **Build cuối (`python scripts/build.py`):** Exit `0` (`Built and validated 38 files in C:\Elis_Beta\dist`, `0.69s`).
- **Chrome (`python -X utf8 scripts/test_m0.py`):** Exit `0` — **`215 passed, 0 failed`** (`24.18s`), gồm 2 ca mới trong `tests/m2b1_cases.js` (đã đăng ký `CASE_FILES`) và 1 ca cập nhật trong `tests/m1_dot2_cases.js` (bổ sung kiểm `attempts`/`firstResult`/`lastResult`).
- **Edge (`M0_CHROME=...\msedge.exe`):** Exit `0` — **`215 passed, 0 failed`** (`23.81s`).
- **Chưa xác minh:** Chưa kiểm tra trực quan tay 2 nút 💡/👁 trên Chrome/Edge với tab YouTube thật ở chế độ thường và toàn màn hình.

## 3. Câu hỏi cần Claude rà kỹ
1. Trong `analyzeDictation`, trường hợp DP ghép 1 dấu `.` nguồn với 1 từ thừa gõ vào (substitution `source[row] === '.' && typedRaw[column] !== '.'`) được tách thành `punctuationErrors++` + `extraWords++` thay vì `wrongWords++` — cách phân tách này đã khớp yêu cầu *"không chấm dấu chấm như một từ nghe sai"* và *"từ thừa không làm lộ từ kế tiếp"* chưa?
2. Khi người học gõ chữ (`input` event) sau khi đã bấm 💡 hoặc Enter, `learning.js` gửi kèm toàn bộ `attempts`, `firstResult`, `lastResult`, `hints` trong `persistDictationAttempt` để không xóa mất lịch sử — có rủi ro xung đột nào với `Làm lại` hoặc dữ liệu cũ thiếu lịch sử không?
