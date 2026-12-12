# SONNET_REVIEW — Triển khai Đợt 2b.2 (trên nền `af94047`)

**Trạng thái:** Chờ review (đã commit local, chưa push — Codex rà và push).  
**Phạm vi:** Đợt 2b.2 theo mục `9.2` trong `docs/superpowers/plans/2026-12-06-de-xuat-luong-hoc-gon.md`. Dừng ở 2b.2 (chưa làm Luyện nói, Sổ Note, Viewlog, API).

---

## 1. Thiết kế lịch ôn & khoảng ngày mặc định (`src/study/review.js`)

| Tham số | Giá trị mặc định | Ghi chú |
|---|---|---|
| Trần câu mới / ngày | `MAX_NEW_PER_DAY = 5` | Chọn từ dữ liệu 2b.1 theo thứ tự: `★` → đã dùng 👁 → tổng số chữ 💡 → số lỗi `firstResult` → `skipped`. |
| Trần câu ôn đến hạn / ngày | `MAX_REVIEW_PER_DAY = 10` | Ưu tiên `★` → quá hạn lâu nhất → mốc ngày ngắn hơn → thứ tự câu. |
| Thang khoảng ngày | `[1, 3, 7, 14, 30]` ngày | Tính theo ngày dương lịch cục bộ (`YYYY-MM-DD`), cộng ngày theo UTC tránh lệch DST. |
| Câu mới — đúng độc lập (0 gợi ý) | `stage 1` → **`3` ngày** | Giãn ngày ngay khi tự nghe chép đúng không gợi ý. |
| Câu mới — có 💡 hoặc sai / 👁 | `stage 0` → **`1` ngày** | Ôn lại ngay ngày hôm sau. |
| Câu đến hạn — đúng độc lập | `stage + 1` (`1→3→7→14→30`) | Giãn dần từng bậc. |
| Câu đến hạn — đúng có 💡 (không 👁) | Giữ nguyên `stage` | Không giãn thêm, không tụt về 1 ngày nếu đang ở bậc cao. |
| Câu đến hạn — sai hoặc dùng 👁 | Reset `stage 0` → **`1` ngày** | Rút ngắn để ôn sớm hơn. |
| Dữ liệu cũ thiếu vị trí từ sai | `fullSentenceMode: true` | Luôn cho **nghe chép cả câu**, không đoán từ nào sai. |

---

## 2. File thay đổi chính

- **`src/study/review.js` (mới):** `buildReviewQueue`, `scheduleReviewCard`, `classifyReviewOutcome`, `addDays`, `localDateKey`, `isLegacySummaryOnly`.
- **`src/storage/library.js`:** Mở rộng `saveStudyProgress` cho `mode: 'review'`, `reviewUpdate` (delta `starred` / `suspect` / `outcome` + `today` ngay trong giao dịch IndexedDB; kiểm `existingCard?.lastReviewedDay === today` để chống cộng lặp `daily[today]`) và `savedPosition` (`episodeId`, `srtVersion`, `cueId`, `timeMs`, `savedAt`) kiểm tra khớp `srt.version`.
- **`src/study/learning.js`:** Chế độ `Ôn tập` phát câu gốc trước (`reviewPhase = 'listen'`, ẩn `#dictation-input-wrap`) rồi tự mở ô điền khi `SegmentPlayback` phát `stop-requested` (hoặc bấm `Hiện ô điền`); đánh dấu `Đánh sao`, `Nghi sai phụ đề` tách danh sách riêng; `Lưu vị trí` / `Mở vị trí đã lưu` kiểm tra đổi `srtVersion`.
- **`public/study.html`, `public/study.css`:** Nút `#mode-review`, `#save-position`, `#restore-position`, `#cue-star-toggle`, `#cue-suspect-toggle`, `#review-banner`, `#review-listen-box`, `#review-suspect-box`.
- **`tests/m2b2_cases.js` (mới) & `scripts/test_m0.py`:** Đăng ký `m2b2` vào `CASE_FILES`.

---

## 3. Kết quả kiểm thử

| Kiểm tra | Kết quả | Thời gian |
|---|---|---|
| `python scripts/build.py` | **Exit 0** (`39` tệp trong `dist/`) | `0.71s` |
| Hồi quy Chrome (`python -X utf8 scripts/test_m0.py`) | **220 passed, 0 failed** (gồm 3 ca mới `Đợt 2b.2`) | `25.09s` |
| Hồi quy Edge (`M0_CHROME=...\msedge.exe`) | **220 passed, 0 failed** (gồm 3 ca mới `Đợt 2b.2`) | `25.41s` |

- **Chưa xác minh:** Chưa kiểm tra trực quan tay giao diện `Ôn tập`, `Lưu vị trí` và `Câu nghi sai phụ đề` trên trình duyệt mở với tab YouTube thật.

---

## 4. Câu hỏi cần Claude rà nhanh

1. Khi người học bấm `Enter` 2 lần liên tiếp trên cùng một câu trong chế độ `Ôn tập` (ví dụ lần 1 sai → `1` ngày, rồi sửa lại cho đúng và bấm `Enter` lại trong cùng phiên hôm đó): hiện `saveStudyProgress` không cộng lặp `daily[today]`, nhưng sẽ ghi đè `nextCard` bằng kết quả lần bấm sau (`pass` → `3` ngày). Có nên khóa lịch ôn theo kết quả lần `Enter` đầu tiên trong buổi ôn đó không?
2. Khi người học đang ở `Ôn tập` mà mở 2 tab cùng lúc: việc `reviewUpdate` chỉ ghi theo delta (`starred` / `suspect` / `outcome`) đã đủ an toàn hay còn cạnh biên nào khi cả hai tab cùng hoàn thành câu cuối chạm trần `5` mới / `10` ôn?
3. Với `savedPosition` lưu ở mức `video.studyProgress.savedPosition` (một vị trí ghim mỗi video), khi `srtVersion` đổi thì giữ nguyên cảnh báo `"Phụ đề đã đổi sang phiên bản mới"` hay nên cho thêm nút xóa vị trí cũ?
