# Đề xuất luồng học gọn (06/12/2026) — Đợt 1 đã xong (chờ review)

Người học: đọc khá, nghe phim Mỹ (Gumball) không kịp vì nuốt âm, nói khựng do dịch trong đầu. Trọng tâm: cụm/câu.

**Hiện trạng code (cập nhật sau Đợt 1):** `src/study/learning.js` có 4 mode `prepare | understand | translate | dictation`; thêm `buildExternalLookupUrls`, nút `#dictation-skip` (`Bỏ qua câu này` / `Hủy bỏ qua`), bộ đếm `#dictation-summary` (`x làm / y bỏ qua / tổng`), 4 link tra ngoài `#learning-lookup` (Oxford Learner's, Cambridge, YouGlish, DeepL) tuân thủ chống lộ đáp án, và `writeQueue` tuần tự hóa lưu bền sang `src/storage/library.js` (`studyProgress.mode`, `dictationCueId`, `dictation`). Còn lại cho đợt sau: mục 4 (ẩn `translate`, ô tóm tắt tùy chọn), mục 5 (ôn giãn cách 2 chiều), mục 6 (shadowing + ghi âm).

## 1. Luồng mới cho 1 cảnh (4 bước)

| # | Bước | Mục đích | Bằng chứng |
| --- | --- | --- | --- |
| 1 | Xem Vietsub | Hiểu cốt truyện trước để dồn sức cho âm thanh | Wi & Boers 2023 (10.1002/tesq.3243); Yuan & Tang 2025 (10.1111/bjep.12740) |
| 2 | Xem Engsub, tóm 1–2 câu (tuỳ chọn, ô tự do) | Nối nghĩa với chữ Anh; kể lại giữa 2 lần xem thay cho "lượt 4" | Nguyen & Boers 2019 (10.1002/tesq.441) |
| 3 | Nghe chép trọn câu (có nút Skip) | Tập nhận diện nuốt âm, reduced forms; Skip tránh kẹt câu quá khó | Wong et al. 2017 (10.1002/tesq.273); phản hồi so từ: Lyster & Saito 2010 (10.1017/S0272263109990520) |
| 4 | Shadowing câu đã chép (tắt chữ ở lượt cuối) | Giảm khựng khi nói, bám nhịp tự nhiên | Whitworth & Rose 2025 (10.1080/29984475.2025.2546827) |

Sau buổi: câu đã Skip/sai vào hàng **ôn giãn cách**, thẻ Anh→Việt rồi Việt→Anh (Kim & Webb 2022, 10.1111/lang.12479; Terai et al. 2021, 10.1017/S0272263121000346). Tra từ/IPA: link ngoài Oxford Learner's, Cambridge, YouGlish, DeepL.

## 2. Giữ / bỏ / gộp so với M2–M4

| Hạng mục kế hoạch cũ | Quyết định | Lý do |
| --- | --- | --- |
| 4 mức Easy/Normal/Hard/Hell (ĐX-01, P4) | Bỏ | Người dùng đã chốt; một luồng cố định đơn giản hơn |
| Tự dịch Việt cả tập (mode `translate`) | Bỏ bắt buộc; đổi thành ô tóm tắt tuỳ chọn ở bước 2 | Đã chốt bỏ; giữ chỗ cho kể lại ngắn |
| Xem Vietsub (`understand`) | Giữ | Có bằng chứng, code đã có |
| Nghe chép (`dictation`) | Giữ + thêm Skip | Đã chốt; code đã có `checkDictation` |
| Nộp bài thiếu/đủ, **Quay lại/Vẫn nộp** (P4) | Gộp: câu Skip = trống, không cần hộp thoại nộp riêng | Bớt một màn hình |
| Chấm qua AI + sổ lỗi (P5) | Gộp thành "sổ câu sai" = nguồn ôn giãn cách; prompt AI để sau | Nghe chép so từ tại chỗ đã đủ phản hồi |
| Bước nhặt 3–5 chunks riêng | Bỏ | Người dùng thấy không quan trọng; câu sai/Skip tự là cụm cần học |
| Lượt 4 (chip 5W1H, luật 2 giây, kể lại 2 lần, AI hỏi đáp) | Bỏ; thay bằng ô tóm tắt tuỳ chọn bước 2 | Người dùng thấy phức tạp |
| Từ điển, IPA, âm mẫu trong app (P6 `lookup`) | Bỏ; thay link ngoài | Đã chốt |
| Shadowing + ghi âm (P6 `record`) | Giữ, bản tối giản: thu/nghe lại/so mẫu | Có bằng chứng; không cần chấm |
| Chấm giọng tự động (P7) | Hoãn | Chi phí, quyền riêng tư, chưa duyệt công cụ |

## 3. Thứ tự triển khai

| Ưu tiên | Mục | Độ phức tạp | Ghi chú dựa trên code |
| --- | --- | --- | --- |
| 1 | Nút Skip trong nghe chép | Thấp | Thêm trạng thái `skipped` vào attempt trong `learning.js`; tính "done" cho mode khi mọi câu đã làm hoặc Skip |
| 2 | Link tra ngoài cho câu/từ đang chọn | Thấp | Chỉ dựng URL (encode câu); không phụ thuộc player |
| 3 | Lưu bền kết quả nghe chép (nếu đúng là chưa lưu) | Vừa | Hiện là `Map`; dùng lại lối lưu tiến độ `saveProgress`/`src/storage/library.js` |
| 4 | Gọn luồng: ẩn `translate`, đổi thành ô tóm tắt tuỳ chọn ở bước Engsub | Thấp–vừa | Sửa danh sách mode + `renderMode`; giữ dữ liệu cũ đọc được |
| 5 | Ôn giãn cách 2 chiều từ câu sai/Skip | Vừa | Module mới + lưu lịch ôn; khoảng mặc định 1–3–7 ngày (cần chốt) |
| 6 | Shadowing + ghi âm | Cao | Mic, MediaRecorder, IndexedDB blob, tạm dừng player khi thu |

## 4. Tiêu chí nghiệm thu

1. **Skip:** Skip 2 câu → con trỏ sang câu kế; bộ đếm ghi "x làm / y bỏ qua / tổng"; mode nghe chép thành done khi không còn câu chưa xử lý; Skip không lộ đáp án trừ khi bấm xem.
2. **Link ngoài:** 4 link mở tab mới đúng câu/từ; ký tự `'`, `?`, dấu nháy được encode; không có tra cứu trong mode nghe chép trước khi nộp câu đó.
3. **Lưu bền:** chép nửa tập, đóng/mở Chrome thấy đúng câu đã chép/Skip và vị trí.
4. **Luồng gọn:** chỉ còn 3–4 nút bước; dữ liệu bản dịch cũ (M1) vẫn mở được; ca xuất–nhập JSON trong `scripts/m1_dot2_cases.js` vẫn đạt.
5. **Ôn giãn cách:** câu sai/Skip xuất hiện trong hàng ôn đúng hạn; thẻ Anh→Việt trước, Việt→Anh sau; đánh "nhớ" dời hạn, "quên" đặt lại.
6. **Shadowing:** xin mic chỉ khi bấm thu; từ chối mic có thông báo; thu 2 câu, tải lại vẫn nghe đúng bản thu từng câu; bản cũ giữ đến khi bản mới lưu xong.

## 5. Rủi ro / chưa có bằng chứng

- Chưa có bằng chứng Skip thủ công tốt hơn/tệ hơn lọc tự động; theo dõi tỉ lệ Skip.
- Ô tóm tắt tuỳ chọn là phiên bản nhẹ của Nguyen & Boers 2019 (nghiên cứu dùng kể lại có cấu trúc); hiệu quả bản rút gọn chưa được kiểm chứng.
- Khoảng ôn 1–3–7 ngày là giả định, không lấy trực tiếp từ Kim & Webb 2022.
- Video Gumball có thể có chữ gắn trong hình → lộ đáp án nghe chép (rủi ro đã ghi ở M0).
- Chưa xác minh `dictationAttempts` có được lưu ở nơi khác hay không; cần đọc `study.js`/`library.js` trước khi làm mục 3.
- Link ngoài phụ thuộc cấu trúc URL bên thứ ba, có thể đổi.

## 6. Nhật ký triển khai Đợt 1 (06/12/2026)

- **Đã làm:** Hoàn thành mục **1** (nút `Bỏ qua câu này` / `Hủy bỏ qua` + bộ đếm `x làm / y bỏ qua / tổng` ở Nghe chép), mục **2** (`buildExternalLookupUrls` và 4 link Oxford Learner's, Cambridge, YouGlish, DeepL ẩn khi chưa kiểm tra/mở đáp án ở Nghe chép), và mục **3** (lưu bền `studyProgress.mode = 'dictation'`, `dictationCueId`, `dictation` qua `saveStudyProgress` + hàng đợi `writeQueue` trong `learning.js`).
- **File liên quan:** `src/storage/library.js`, `src/study/learning.js`, `study.html`, `study.css`, `scripts/m1_cases.js`, `scripts/m1_dot2_cases.js`, `SONNET_REVIEW.md`.
- **Kiểm chứng trên bản build `dist/`:** `python scripts/build.py` (37 file, Exit `0`); `python -X utf8 scripts/test_m0.py` đạt **`202 passed, 0 failed`** (gồm các ca mới `M2 storage`, `Đợt 1 Luồng gọn: dictation Skip...`, `Đợt 1 Luồng gọn: external lookup URLs...` và ca cập nhật `M02 Nghe chép`).
- **Phần thiếu bằng chứng:** Chưa kiểm tra thủ công trên Chrome/Edge với tab YouTube thật ngoài trình kiểm thử tự động `test_m0.py`.
- **Vá sau rà `0a22c22` (06/12/2026):** Tái hiện lỗi hàng đợi `writeQueue` trong `src/study/learning.js` đọc `video.videoId` tại thời điểm chạy lệnh thay vì lúc đưa vào hàng đợi (khi chuyển từ video A sang video B, lệnh lưu Nghe chép của A ghi nhầm sang B). Đã chốt `targetVideoId`, `targetScope`, `savedMode`, `payload` (`episodeId`, `srtVersion`) ngay lúc gọi `persist()`; chuẩn hóa chờ bản ghi IndexedDB (`waitForDictationSaved`) trước khi đóng/mở lại trang trong `scripts/m1_dot2_cases.js`. Chạy ca riêng 2 lượt (`1.28s` tái hiện FAIL → `1.11s` PASS), build `dist/` (`0.79s`, 37 file), chạy cả suite 1 lượt (`18.87s`, **`203 passed, 0 failed`**).
- **Còn lại cho đợt sau:** Mục 4 (ẩn `translate`, ô tóm tắt tùy chọn), mục 5 (ôn giãn cách 2 chiều), mục 6 (shadowing + ghi âm).
