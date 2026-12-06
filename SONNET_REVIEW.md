Hãy review bản triển khai **Đợt 1 · Luồng học gọn** (trước khi làm tiếp mục 4–6) và **trả lời ngắn gọn ngay trong chat (KHÔNG tạo artifact)**.
Nếu còn lỗi, chỉ ghi mỗi lỗi 1 dòng theo mẫu: `vị trí · tác động · cách kiểm tra`. Nếu 0 lỗi chặn, xác nhận chốt Đợt 1.

# Elis — Gói review: Đợt 1 Luồng học gọn (Skip, Link tra ngoài, Lưu bền Nghe chép)

## 1. Phạm vi & Tiêu chí nghiệm thu Đợt 1
Theo [2026-12-06-de-xuat-luong-hoc-gon.md](file:///c:/Elis_Beta/docs/superpowers/plans/2026-12-06-de-xuat-luong-hoc-gon.md):
- **Lưu bền Nghe chép (`src/storage/library.js`, `src/study/learning.js`):**
  - `saveStudyProgress` chấp nhận `mode: 'dictation'`, `dictationCueId`, `dictationAttempt` (`value`, `checkedValue`, `skipped`), kiểm tra `srtVersion` và phạm vi `cue` của tập; xóa entry khi rỗng để giữ tương thích schema cũ.
  - `learning.js` khôi phục `dictationAttempts`, `dictationCueId`, `mode: 'dictation'` khi nạp lại; dùng hàng đợi `writeQueue` tuần tự hóa mọi lần gọi `saveProgress` để tránh `input` ghi đè `Enter` hoặc mất thứ tự `dictationCueId` khi bấm chuyển câu liên tiếp.
- **Nút Skip & Bộ đếm (`study.html`, `study.css`, `src/study/learning.js`):**
  - Nút `#dictation-skip` (`Bỏ qua câu này` / `Hủy bỏ qua`) chuyển sang câu kế tiếp khi bấm bỏ qua (nếu chưa ở câu cuối), không mở `#dictation-answer` và không mở link tra ngoài.
  - `#dictation-summary` hiển thị `x làm / y bỏ qua / tổng` (đếm trên `spokenCues`). `mode-dictation` chuyển `done` khi mọi câu trong `spokenCues` đã khớp đầy đủ hoặc `skipped`.
- **4 Link tra cứu ngoài (`buildExternalLookupUrls`):**
  - Oxford Learner's, Cambridge, YouGlish, DeepL mở tab mới (`target="_blank" rel="noopener noreferrer"`), encode ký tự đặc biệt (`'`, `?`, `"`).
  - Chống lộ đáp án ở `dictation`: ẩn và gỡ `href` hoàn toàn khi câu chưa kiểm tra (`Enter`) và chưa bấm `Xem đáp án`. Nếu người học bôi đen chữ trong `#learning-source` hoặc `#dictation-answer`, ưu tiên từ/cụm đang chọn; ngược lại dùng toàn bộ câu hiện tại.

## 2. File đã sửa & tóm tắt diff
- `src/storage/library.js`: mở rộng `StudyMode`, `StudyEpisodeProgress`, `StudyProgressChange` và `saveStudyProgress` (validation + merge `dictation`).
- `src/study/learning.js`: thêm `buildExternalLookupUrls`, `writeQueue`, khôi phục trạng thái nghe chép trong `setContext`, xử lý `skipButton`, `renderDictationControls`, `renderLookupLinks`, và gọi `persist` khi nhập/kiểm tra/bỏ qua/chuyển câu/đổi mode.
- `study.html` & `study.css`: thêm `#dictation-actions` (`#dictation-skip`, `#dictation-summary`) và `#learning-lookup` (`#lookup-oxford`, `#lookup-cambridge`, `#lookup-youglish`, `#lookup-deepl`).
- `scripts/m1_cases.js` & `scripts/m1_dot2_cases.js`: thêm unit test `M2 storage`, cập nhật ca `M02 Nghe chép` kiểm tra lưu bền qua reload, thêm 2 ca UI cho Skip + bộ đếm + chống lộ đáp án + encode URL.

## 3. Kết quả kiểm tra trên bản build
- `python scripts/build.py`: **Exit `0`** (`Built and validated 37 files in C:\Elis_Beta\dist`).
- `python -X utf8 scripts/test_m0.py`: **Exit `0` — `202 passed, 0 failed`** (chạy đầy đủ sau lần sửa cuối, gồm toàn bộ ca M0/M1 cũ + 3 ca mới/cập nhật cho Đợt 1).
- Chưa chạy kiểm tra tay trên trình duyệt Chrome/Edge với video YouTube thật.

## 4. Câu hỏi cần Claude rà kỹ
1. Trong `src/study/learning.js` (`skipButton` click gọi `persistDictationAttempt(skippedId)` rồi `selectCue(cues[index + 1])`), nhờ `writeQueue` các giao dịch chạy tuần tự, nhưng nếu người học bấm Skip liên tục rồi đóng tab ngay trước khi `selectCue` ghi xong `dictationCueId`, có rủi ro lệch `dictationCueId` hay UX chỉ báo `Đã lưu` không?
2. Khi người học quay lại câu đã `skipped` và gõ `input` rồi bấm `Enter`, việc xóa `skipped: false` và giữ `checkedValue` cũ (cho tới khi bấm `Enter` lại) có gây trạng thái `taskState` lệch ở trường hợp biên nào không?
3. Với `selectionchange` trong `learning.js` (`selectedLookupText()`), kiểm tra `source.contains(anchor) && source.contains(focus)` (hoặc `answer`) đã đủ chặn rò rỉ vùng chọn ngoài đáp án chưa?
