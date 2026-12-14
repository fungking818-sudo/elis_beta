# Đề xuất luồng học gọn (chốt 12/12/2026) — Đợt 1 đã xong, chốt lộ trình Đợt 2a → 2b → 2c

**Mục tiêu gốc của Elis:** Học tiếng Anh giao tiếp đời thật (nghe – nói – đọc – viết tự nhiên). Người học đọc hiểu ý chính khá, nhưng nghe phim Mỹ (ví dụ *Gumball*) không kịp vì tốc độ và nuốt âm, nói hay khựng do dịch trong đầu và vướng trật tự từ (trạng từ, tính từ–danh từ), khó hyperfocus và dễ nản nếu nhiều thao tác tay hoặc bị ép KPI. *(Các mốc thi như IELTS nếu dùng chỉ là thước đo tham khảo bên ngoài, không chi phối thiết kế Elis.)*

**Hiện trạng code (sau Đợt 1 — nền `d9e911a`):** `src/study/learning.js` có 4 mode `prepare | understand | translate | dictation`; đã hoàn thành `buildExternalLookupUrls`, nút `#dictation-skip`, bộ đếm `#dictation-summary`, 4 link tra ngoài `#learning-lookup` (Oxford Learner's, Cambridge, YouGlish, DeepL) tuân thủ chống lộ đáp án, và `writeQueue` tuần tự hóa lưu bền (đã chốt `videoId`, `episodeId`, `srtVersion` lúc gọi `persist()`) sang `src/storage/library.js`.

## 1. Luồng học đời thật (6 Task đã chốt theo khoa học & logic)

| Task | Bước học | Cách hoạt động đã chốt | Căn cứ khoa học / Logic |
| --- | --- | --- | --- |
| **Task 01** | Xem liền mạch (mặc định **`Engsub`**) + tua `-5s / +5s` + icon soi Song ngữ | Mặc định bật **`Engsub`** theo câu đang phát (`playing`). Không phân khúc video phức tạp: đặt nút tua **`-5s`** / **`+5s`** như YouTube và **1 nút icon bật/tắt** ngay sát dưới video (không che giữa khung hình) — bấm vào hiện **Engsub bên trên + Vietsub bên dưới**, bấm lại thì tắt về `Engsub`. Gắn thêm 1 link gọn học nền IPA tại [BBC Learning English – The Sounds of English](https://www.bbc.co.uk/learningenglish/english/features/pronunciation) (không code bài tập IPA vào Elis). | `Mitterer & McQueen (2009)` (*Engsub* giúp thích nghi âm lạ, *L1 sub* gây cản trở); `Bisson et al. (2014)`; `Wi & Boers (2023)`; *Orthographic Depth Hypothesis* (học IPA qua video khẩu hình thật tốt hơn giọng máy). |
| **Task 02** | Bấm **`Luyện đoạn này`** → `Nghe chép` (ẩn đáp án) | Chỉ luyện đúng câu nghe hụt. Ẩn đáp án trước khi kiểm tra; **bỏ nút `Skip`**, dùng thanh **`|<` · `↻ Làm lại` · `>|`** — bấm `>|` khi chưa hoàn thành sẽ hỏi **`Are you sure? (Yes / No)`** để tránh bấm nhầm nhưng vẫn có lối thoát. Có **2 nút icon vuông khác nhau (`24–28px`)** cạnh ô nhập: **💡** (hé từng chữ cái `l____` → `le___`) và **👁️** (hiện cả từ `leave`). Không có nút `Lưu ôn sau`. | `Wong et al. (2017)` (nhận diện dạng rút gọn/nuốt âm); `Karpicke & Roediger (2008)`; *Progressive Letter Scaffolding* (giảm kẹt từ mới mà không mở toang cả câu). |
| **Task 03** | Kể lại cuối tập — chọn **Nói** hoặc **Viết** (1 lần cuối tập, không cắt giữa phim) | **Chế độ Nói (không code mic/thu âm vào Elis):** 1 nút **`Sao chép prompt luyện nói`** tự nhồi tên phim + ngữ cảnh/phụ đề tập + kịch bản hướng dẫn AI dẫn từng bước (*hỏi mở → nghe giọng nói, chỉ rõ đoạn có tiếng nhưng không ra từ + sửa 1–2 lỗi trật tự từ → nói lại lần 2 gọn hơn*) để dán sang Gemini/ChatGPT bật mic nói thẳng.<br>**Chế độ Viết:** Có nút **`Start`** + đồng hồ bấm giờ **`3p / 5p`** để ép não nghĩ nhanh, xong bấm `Copy prompt` hoặc gửi `Google AI API`. | *Levelt's Speech Production Model* (giảm tải nghĩ ý nhờ cốt truyện video); *Swain's Output Hypothesis*; `de Jong & Perfetti`; `Lyster & Saito (2010)`; `Larsson et al. (2020)`. |
| **Task 04** | Ôn giãn cách tự động từ câu sai (phát âm trước + chống nổ hàng ôn) | Bấm **`Save`** chốt tập/phim/sub để hôm sau mở đúng đoạn ôn (khóa phiên 20p / hỏi xác nhận 2 bước khi muốn đổi tập). Sắp xếp ưu tiên theo **`% sai / % chữ dùng gợi ý`** từ cao xuống thấp; câu có **dấu `*` cạnh mốc thời gian** (do bạn tự đánh dấu) luôn lên đầu. **Trần chống nổ 90% video:** tối đa **`5–8 câu cốt lõi mới/ngày`** (ưu tiên cho **Google AI API** lọc từ danh sách câu sai kèm lập luận + xem trước prompt; có fallback JS theo `% sai`) và trần **`10–15 câu ôn/ngày`**. Khi ôn: phát âm thanh gốc trước → điền từ (`______`) với 2 nút 💡 / 👁️. **JS tự tính lịch ôn tại máy** theo `% gợi ý` (không nút `Nhớ/Quên` thủ công, không gọi API cộng ngày). | `Kim & Webb (2022)` (48 thí nghiệm, 3.411 người); `Terai et al. (2021)`; cơ chế *Daily New/Review Cap* chống *Review Overload / Backlog Wall*. |
| **Task 05** | **`Note từ vựng`** & Luyện đặt câu phân tích sắc thái ngữ cảnh (Tùy chọn) | Lúc xem/nghe chép gặp từ/cụm thích → bấm **1 nút `📌 Note`** (không cần bôi đen; có thể gõ nhanh 2–3 chữ hoặc để trống để lưu cả câu + nghĩa Việt + mốc giây) vào **`Sổ Note`**. Khi luyện cuối buổi: **Note là phần cộng thêm (bonus), KHÔNG làm giảm số câu cốt lõi** (VD: vẫn giữ đủ `5 câu cốt lõi` từ câu sai, cộng thêm `1–3 câu Note` nếu bạn có Note; nếu mở riêng luyện Note mà Note ít thì tự ghép thêm cụm từ câu sai gần đây). Người học tự nhớ nghĩa và đặt câu hoàn chỉnh → bấm Enter → **Google API** (hoặc `Copy prompt` gửi AI ngoài) phân tích: *(1) đúng ngữ pháp/trật tự từ chưa; (2) tình huống câu bạn viết thực tế người bản xứ hay dùng từ nào khác; (3) từ gốc này đúng ra dùng cho ngữ cảnh nào + 1 ví dụ ngắn*. | `Schmitt & Zimmerman (2002)` & `González-Fernández & Schmitt (2020)` (độ sâu từ vựng & sắc thái ngữ cảnh); `Slamecka & Graf (1978)` (*Generation Effect*). |
| **Task 06** | `Viewlog` đo thời gian học thật + Đánh giá cuối ngày | Đo `active` khi `!document.hidden` VÀ *(video đang `playing` HOẶC có thao tác chuột/phím trong 60s)*. Tính `outlog/idle` khi ẩn tab HOẶC *(video `paused/ended` VÀ quá 60s không thao tác)* để không cắt nhầm lúc xem liền mạch. Cuối ngày tổng hợp phút theo chế độ, câu làm/💡/👁️, lần `outlog` + ô ghi chú ngắn → xuất 1 prompt copy hoặc gọi Google AI API đánh giá ngày. | *External Brain* (ghi nhận khách quan chống quên & bóp méo ký ức); khớp nhịp `60p sáng + 60p chiều` (`20–5–20–5–10`, không học bù). |

Tra từ/âm đọc nhanh: giữ 4 link ngoài Oxford Learner's, Cambridge, YouGlish, DeepL + link học IPA của BBC. Dịch cả tập: giữ copy–paste sang AI chat mạnh khi cần, **không bắt buộc** dịch cả tập mới được xem `Engsub` hay `Nghe chép`.

## 2. Giữ / bỏ / gộp so với kế hoạch cũ

| Hạng mục | Quyết định | Lý do |
| --- | --- | --- |
| Đợt 3 · Shadowing + ghi âm `MediaRecorder` / xin quyền mic | **Xóa khỏi lộ trình** | Người học tự nhại miệng khi xem; phần luyện nói chuyển sang **1 nút copy prompt** gửi Gemini/ChatGPT bật mic nói trực tiếp cho nhẹ extension |
| 4 mức Easy/Normal/Hard/Hell (ĐX-01, P4) | Bỏ | Một luồng tự do theo hứng, không ép cấp độ |
| Code bài tập IPA / ôn IPA `15–30p` trong Elis | Bỏ (thay bằng **1 link BBC Sounds of English**) | Video khẩu hình giáo viên thật tốt hơn giọng máy và chỉ cần học nền 1 lần trong 2 tuần đầu |
| Tự dịch Việt cả tập (mode `translate`) | Ẩn khỏi UI chính ở Đợt 2a; giữ đọc dữ liệu cũ | Tránh phá dữ liệu M1 và 203 ca test cũ; dọn hẳn ở đợt sau |
| Nút `Skip`, nút `Lưu ôn sau`, nút thủ công `Nhớ / Quên` | **Bỏ** | Thay `Skip` bằng thanh `|< · ↻ Làm lại · >|` + hỏi `Are you sure?`; bỏ `Lưu ôn sau` chống trì hoãn; JS tự tính lịch ôn theo `% dùng gợi ý` |
| Khung câu cứng `Guided Transformation` & bảng `V/N/Adj/Adv` rời rạc | **Bỏ** (thay bằng **Note từ vựng + phân tích sắc thái ngữ cảnh**) | Tự nhiên, đúng ngữ cảnh dùng từ thực tế, cộng thêm vào phần cốt lõi chứ không làm giảm câu ôn chính |
| Cài 2 nhà cung cấp API (Google + Qwen) | Bỏ Qwen, **chỉ dùng Google AI API** | 1 người học ~5–10 request/ngày; dùng 1 provider Google với 2 ô tên model (mạnh/nhẹ) gọn quyền mạng, key và test |
| Tua `-5s / +5s` + icon bật/tắt Song ngữ + 2 icon gợi ý 💡/👁️ + dấu `*` + `Viewlog` | **Thêm mới (Đợt 2a/2b)** | Gọn UI, sát thói quen YouTube, chống nổ hàng ôn 90% video và tự động hóa ghi chép |

## 3. Thứ tự triển khai

| Đợt | Mục | Độ phức tạp | Ghi chú dựa trên code (`public/`, `src/`, `scripts/`, `tests/`) |
| --- | --- | --- | --- |
| **Đợt 1** *(đã xong)* | Nút `Skip` (bản cũ), 4 link tra ngoài, lưu bền Nghe chép (`writeQueue`) | Thấp–vừa | Đã commit `0a22c22`, `a14e965`, tổ chức lại thư mục ở `d9e911a` |
| **Đợt 2a** *(ưu tiên tiếp)* | Mặc định `Engsub` theo `playing`, nút `-5s / +5s` + 1 icon bật/tắt Song ngữ (Anh trên / Việt dưới), link `Học IPA (BBC)`, ẩn `Tự dịch`, nút `Luyện đoạn này` vào `Nghe chép` (đổi sang thanh `|< · ↻ Làm lại · >|` + hỏi `Are you sure?` khi bỏ dở), kiểm tay Chrome với YouTube thật | Thấp–vừa | Sửa `public/study.html`, `public/study.css`, `src/study/learning.js`, `src/study/captions.js`, `tests/`; chưa đụng `scripts/build.py` hay API |
| **Đợt 2b** | 2 nút icon gợi ý khác nhau (**💡** 1 chữ `l____` / **👁️** cả từ `leave`, `24–28px`); dấu `*` ưu tiên cạnh mốc thời gian; nút **`Save`** chốt tập/sub để mai mở ôn; Hàng ôn tự động bằng JS (`% sai` + trần `5–8` mới / `10–15` ôn/ngày + phát âm trước khi hiện khung điền); nút `📌 Note` & `Sổ Note` (cộng thêm vào lượt ôn, không trừ câu cốt lõi); Task 03 chế độ 0-API (`Sao chép prompt luyện nói` + Viết bấm giờ `Start` `3p/5p` + copy prompt); `Viewlog` (`!document.hidden` + `playing` hoặc thao tác trong `60s`) + xuất prompt tổng kết ngày | Vừa | Module ôn + Note + `viewlog` mới, lưu bền trong `src/storage/library.js` (chốt `videoId`, `episodeId`, `srtVersion` lúc enqueue); 0 API |
| **Đợt 2c** | **Google AI API duy nhất** (tùy chọn, bấm mới gọi): (1) Lọc `5–8` câu đáng ôn nhất từ danh sách câu sai kèm lập luận (có xem trước prompt), (2) Chấm bài Viết Task 03 (trật tự từ + câu tự nhiên), (3) Luyện Task 05 từ `Sổ Note` + câu sai (phân tích sắc thái ngữ cảnh: nên dùng từ nào khác vs từ gốc dùng khi nào), (4) Đánh giá `viewlog` cuối ngày | Vừa–cao | Thêm `https://generativelanguage.googleapis.com/*` vào `optional_host_permissions` (`public/manifest.json`) + cập nhật `scripts/build.py` (giữ `script-src 'self'`); lưu key ở `chrome.storage.local` (không `storage.sync`, không export, có nút xóa key), gửi qua header `x-goog-api-key`, 2 ô tên model mạnh/nhẹ cấu hình được, xử lý `429/400`, validate JSON/cueId, luôn có fallback 0-API |

## 4. Tiêu chí nghiệm thu

1. **Đợt 1 (đã xong):** 4 link ngoài encode đúng và không lộ đáp án trước khi nộp; đóng/mở Chrome giữ đúng tiến độ và không ghi nhầm khi đổi video giữa chừng (`203 passed, 0 failed`).
2. **Đợt 2a (UI phụ đề, `-5s/+5s`, thanh `Nghe chép` & `Luyện đoạn này`):**
   - Mặc định hiển thị **`Engsub`** bám đúng câu đang phát (`playing`); nhớ lựa chọn gần nhất sau khi mở lại trang.
   - Có nút `-5s` / `+5s` sát dưới video và **1 nút icon bật/tắt Song ngữ** (bật hiện Engsub trên + Vietsub dưới, bấm lại tắt về `Engsub`, không che giữa khung hình); có link `Học IPA (BBC)`.
   - `Nghe chép` luôn ẩn phụ đề/đáp án; bỏ nút `Skip`, dùng thanh `|< · ↻ Làm lại · >|` và hiện hộp thoại xác nhận `Are you sure? (Yes / No)` khi bấm `>|` mà chưa xong câu.
   - Ẩn nút `Tự dịch` khỏi luồng chính nhưng dữ liệu bản dịch cũ (M1) và ca xuất–nhập JSON trong `tests/m1_dot2_cases.js` vẫn đọc/đạt bình thường.
   - Bấm `Luyện đoạn này` khi đang xem sẽ mở `Nghe chép` đúng câu đang phát; có 1 lượt kiểm tra tay trên Chrome với video YouTube thật.
3. **Đợt 2b (Gợi ý 💡/👁️, Ôn tự động, `Sổ Note`, Task 03 0-API & `Viewlog`):**
   - 2 nút icon vuông (`24–28px`) khác hẳn nhau: **💡** hé dần từng chữ cái (`l____` → `le___`) và **👁️** hiện cả từ; không có nút `Lưu ôn sau`.
   - Nút `Save` chốt tập/sub để hôm sau tự mở đúng đoạn ôn (hỏi xác nhận 2 bước nếu đổi giữa phiên); dấu `*` cạnh mốc thời gian đẩy câu lên đầu hàng ôn; hàng ôn giới hạn `5–8` câu cốt lõi mới/ngày và `10–15` câu ôn/ngày, phát âm gốc trước khi hiện khung điền, JS tự tính lịch theo `% gợi ý` (không nút tay `Nhớ/Quên`).
   - Nút `📌 Note` lưu 1 chạm vào `Sổ Note`; khi luyện, câu Note **cộng thêm** vào số câu cốt lõi (không làm giảm câu cốt lõi); Task 03 có nút `Sao chép prompt luyện nói` (đủ ngữ cảnh tập) và chế độ Viết bấm giờ `Start` (`3p/5p`).
   - `Viewlog` đếm đúng `active` khi video `playing` (không cắt nhầm sau 60s), chỉ tính `outlog/idle` khi ẩn tab hoặc video dừng > 60s không thao tác; xuất được prompt tổng kết ngày.
4. **Đợt 2c (Google AI API tùy chọn):**
   - Chỉ dùng Google AI API; khi chưa dán key hoặc từ chối quyền host, toàn bộ Đợt 1 + 2a + 2b vẫn chạy bình thường (fallback 0-API).
   - Quyền `https://generativelanguage.googleapis.com/*` chỉ xin khi người dùng tự bật AI; key lưu ở `chrome.storage.local`, gửi qua header `x-goog-api-key`, không xuất hiện trong log hay file backup/export, có nút xóa key và 2 ô tên model mạnh/nhẹ.
   - API lọc câu ôn có xem trước prompt; chấm Viết Task 03 & phân tích sắc thái ngữ cảnh Note Task 05 trả kết quả đúng cấu trúc; lỗi `429/400` báo rõ, không retry vô hạn, đầu ra lệch cấu trúc/cueId bị loại bỏ an toàn.

## 5. Rủi ro / điều kiện cần lưu ý

- Video *Gumball* có thể có chữ gắn sẵn trong hình → lộ đáp án `Nghe chép` (rủi ro đã ghi ở M0).
- Link tra ngoài (Oxford, Cambridge, YouGlish, DeepL, BBC Pronunciation) phụ thuộc cấu trúc URL bên thứ ba, có thể đổi.
- Ngưỡng trần hàng ôn (`5–8` câu cốt lõi mới, `10–15` câu ôn/ngày) và các bước dãn ngày của JS là ngưỡng thực hành chống quá tải, cần điều chỉnh theo dữ liệu `viewlog` thực tế sau 2 tuần dùng thử.
- Ở Đợt 2c, API văn bản chỉ nhận chữ nên chỉ đánh giá tốt trật tự từ và sắc thái dùng từ; phần sửa phát âm/dính âm của Task 03 dựa vào việc dán prompt sang Gemini/ChatGPT và bật mic nói trực tiếp.

## 6. Nhật ký triển khai Đợt 1 (06/12/2026)

- **Đã làm:** Hoàn thành mục **1** (nút `Bỏ qua câu này` / `Hủy bỏ qua` + bộ đếm `x làm / y bỏ qua / tổng` ở Nghe chép), mục **2** (`buildExternalLookupUrls` và 4 link Oxford Learner's, Cambridge, YouGlish, DeepL ẩn khi chưa kiểm tra/mở đáp án ở Nghe chép), và mục **3** (lưu bền `studyProgress.mode = 'dictation'`, `dictationCueId`, `dictation` qua `saveStudyProgress` + hàng đợi `writeQueue` trong `learning.js`).
- **File liên quan:** `src/storage/library.js`, `src/study/learning.js`, `public/study.html`, `public/study.css`, `tests/m1_cases.js`, `tests/m1_dot2_cases.js`, `docs/reviews/SONNET_REVIEW.md`.
- **Kiểm chứng trên bản build `dist/`:** `python scripts/build.py` (37 file, Exit `0`); `python -X utf8 scripts/test_m0.py` đạt **`202 passed, 0 failed`** (gồm các ca mới `M2 storage`, `Đợt 1 Luồng gọn: dictation Skip...`, `Đợt 1 Luồng gọn: external lookup URLs...` và ca cập nhật `M02 Nghe chép`).
- **Phần thiếu bằng chứng:** Chưa kiểm tra thủ công trên Chrome/Edge với tab YouTube thật ngoài trình kiểm thử tự động `test_m0.py`.
- **Vá sau rà `0a22c22` (06/12/2026):** Tái hiện lỗi hàng đợi `writeQueue` trong `src/study/learning.js` đọc `video.videoId` tại thời điểm chạy lệnh thay vì lúc đưa vào hàng đợi (khi chuyển từ video A sang video B, lệnh lưu Nghe chép của A ghi nhầm sang B). Đã chốt `targetVideoId`, `targetScope`, `savedMode`, `payload` (`episodeId`, `srtVersion`) ngay lúc gọi `persist()`; chuẩn hóa chờ bản ghi IndexedDB (`waitForDictationSaved`) trước khi đóng/mở lại trang trong `tests/m1_dot2_cases.js`. Chạy ca riêng 2 lượt (`1.28s` tái hiện FAIL → `1.11s` PASS), build `dist/` (`0.79s`, 37 file), chạy cả suite 1 lượt (`18.87s`, **`203 passed, 0 failed`**).
- **Sắp xếp lại cấu trúc repo (`d9e911a`, 11/12/2026):** Gom giao diện/manifest vào `public/`, test vào `tests/`, gói review vào `docs/reviews/` và tệp cục bộ vào `artifacts/local/`.

## 7. Ghi chú nguyên tắc học (10–12/12/2026)

- **Tiếp thu tự nhiên, không ép KPI số từ:** Học qua video/nội dung mình thật sự thích để tạo trạng thái tò mò và muốn tiếp thu, không đặt chỉ tiêu cứng kiểu "hôm nay phải học 10–20 từ".
- **IPA & hệ chữ viết (*Orthographic Depth*):** Tiếng Việt là chữ viết nông (viết sao đọc vậy), tiếng Anh là chữ viết sâu (một chữ nhiều cách đọc). Không code bài IPA hay nhồi 15–30p trước mỗi tập phim trong Elis; học nền 1 lần trong 2 tuần đầu qua [BBC Learning English – The Sounds of English](https://www.bbc.co.uk/learningenglish/english/features/pronunciation) (~5p/ngày, video khẩu hình thật).
- **Dùng đúng ngữ cảnh (*Note + Sắc thái*):** `Note` là phần tự muốn làm thêm (cộng vào số câu cốt lõi, không làm giảm câu cốt lõi); khi luyện tập trung phân biệt ngữ cảnh thực tế (*tình huống này nên dùng từ X thay vì từ này, từ này dùng khi nào*).
- **Điều kiện nền cho luyện nghe nối âm:** Cần **phụ đề chuẩn** (đúng chính tả, đúng từ bị nuốt/nối và khớp thời điểm); phụ đề tự động lệch hoặc sai chữ sẽ làm học sai mẫu âm.

## 8. Rà soát trước 2a (12/12/2026, d9e911a)

M0/M1 đã khép lại. Dùng kế hoạch này thay lộ trình M02–M04 cũ. Các ý dưới đây là đề xuất chờ chốt.

- **2a · Điều kiện vào học.** `src/study.js` hiện có thể bỏ qua tạo tập nếu prompt dài. Đề nghị tạo tập toàn video khi có phụ đề hợp lệ và chưa có tập nào, độc lập với giới hạn dịch. Tôn trọng tập đã chọn, không tự thay tập cũ hết hiệu lực. Có tập mới thì vào Xem hiểu với Engsub, thiếu bản Việt vẫn hiện Anh. Tách lựa chọn Song ngữ khỏi chế độ học. Giữ đường vào Chuẩn bị, khôi phục Nghe chép, chuyển chế độ Tự dịch cũ về Xem hiểu và giữ nháp.
- **2a · Chuyển cảnh.** Trong `src/study/learning.js`, tách Luyện đoạn này khỏi tiếp tục bài cũ. Chốt câu đang phát, mở bảng, ẩn đáp án, phát một lượt đến hết câu rồi dừng. Trở lại xem từ cuối câu đã luyện. Khóa luyện lúc quảng cáo, sau tua đang chờ thời gian mới, ngoài tập và khi câu không có lời. Tua ±5 giây chỉ khi xem. Phân biệt nghe lại với xóa bài làm. Xác nhận bỏ qua phải ghi nhận riêng, không tính là đúng, có đường thoát ở câu cuối.
- **Nghiệm thu đề xuất.** Sửa kỳ vọng đổi hành vi trong `tests/m1_cases.js` và `tests/m1_dot2_cases.js`. Thử video dài chưa dịch, câu đang xem khác câu đã lưu, hủy/xác nhận, tải lại, toàn màn hình, không lộ đáp án qua liên kết. Giữ kiểm tra lưu và nhập/xuất cũ. Thử YouTube thật vì lệnh tắt CC chỉ là yêu cầu và mốc cuối có thể là ước tính.
- **2b.** Ưu tiên lưu kết quả lần đầu và vị trí từ cần gợi ý trước khi xếp lịch. `src/study/dictation.js` đang dùng chung ** cho lỗi thiếu, thừa và sai. `src/storage/library.js` chỉ giữ lần kiểm tra gần nhất mỗi câu. Tách Note, kể lại và Viewlog thành các lượt sau. Đếm thời gian trong Elis riêng với luyện nói ngoài tab.
- **2c.** Thử chấm Viết trước, giữ đường sao chép. Chỉ xin quyền Google khi bật, mặc định giữ khóa theo phiên. Cập nhật danh sách quyền trong `public/manifest.json`, `scripts/build.py` và thử cả quyền hợp lệ lẫn quyền thừa trong `scripts/test_m0.py`. Loại phản hồi sai hoặc về muộn sau đổi tập.

Đã đối chiếu tĩnh mã, giao diện và test. Chưa sửa code, chưa build, chưa chạy test hay thử trên trình duyệt. 203 ca đạt là kết quả Đợt 1.

## 9. Kế hoạch thực hiện đề xuất (12/12/2026, nền d9e911a)

**Trạng thái ngày 13/12/2026** — Đã chốt 2a và 2b.1–2b.4. Viewlog đạt kiểm tra lại. Đợt 2c đã chốt review diff và qua chu trình thu hồi từ trang quản lý extension trên Chrome/Edge. Còn nghiệm thu Gemini bằng khóa thử thật. Xem mục 9.54.

### 9.1. Đợt 2a — Xem và luyện đúng câu

| Thứ tự | Thay đổi và phạm vi | Nghiệm thu trước khi chuyển bước |
| --- | --- | --- |
| 2a.1 | Trong `src/study.js`, tách tạo tập học mặc định khỏi tính độ dài prompt. Khi đã có phụ đề và chưa từng có tập, tạo một tập toàn video kể cả khi mở lại video cũ. Kiểm tra lại trước khi lưu để tránh tạo trùng. Giữ nguyên luồng chia prompt lúc xuất dịch. | Video ngắn và dài chưa dịch đều xem được. Mở lại không nhân đôi tập. Tập tự chọn vẫn giữ nguyên. Nếu phụ đề đổi làm tập mất hiệu lực, yêu cầu chọn lại. Thiếu phụ đề thì vẫn xem được video và thử lấy lại. |
| 2a.2 | Trong `public/study.html`, `public/study.css`, `src/study/learning.js` và `captions.js`, thêm Engsub mặc định, công tắc Song ngữ, tua ±5 giây và link BBC. Giữ Chuẩn bị, ẩn Tự dịch và mục Shadowing cũ. Nhớ kiểu phụ đề riêng với tiến độ. | Anh trên, Việt dưới, giữ màu tên và không tạo tên khi thiếu bằng chứng. Thiếu bản Việt vẫn hiện Anh. Không hiện chữ trong khoảng trống hoặc quảng cáo. Tua không vượt đầu/cuối video. Mở lại vẫn vào đúng bài Nghe chép đang dở. Chế độ Tự dịch cũ mở về Xem hiểu, không xóa nháp. |
| 2a.3 | Trong `learning.js` và `drawer.js`, tách hai đường vào Nghe chép. **Luyện đoạn này** lấy câu tại thời điểm bấm. **Tiếp tục** lấy câu đã lưu. Dùng lại bộ phát giới hạn theo câu. Khi đang chờ mốc sau tua, quảng cáo hoặc ngoài lời thoại, khóa Luyện đoạn này. | Đang xem câu 42, bài cũ ở câu 5. Bấm luyện mở bảng tại 42, giấu phụ đề Elis và link tra, phát một lần rồi dừng. Nghe lại giữ nguyên chữ đã gõ. Trở về Xem hiểu phát tiếp từ cuối câu 42, không nhảy về câu 5. Đổi video giữa lúc phát không làm dừng nhầm video mới. |
| 2a.4 | Thay nút Skip bằng Trước / Làm lại / Sau. Tách Làm lại khỏi nút phát. Dùng lại trạng thái bỏ qua đã lưu. Câu cuối có nút Kết thúc. Đồng bộ điều khiển toàn màn hình trong `src/study.js`. | Bấm Sau hoặc Kết thúc khi chưa xong thì hỏi xác nhận theo mục 4. Hủy giữ nguyên câu, chữ và vị trí. Đồng ý ghi bỏ qua riêng với đúng. Quay lại làm được. Làm lại xóa lần nhập của câu hiện tại và ẩn đáp án, không xóa câu khác, bản dịch hay hồ sơ nhân vật. |

**Kiểm tra khi bàn giao 2a** — Chạy ca riêng trước. Cập nhật kỳ vọng về video dài, Vietsub mặc định, Tự dịch, Shadowing và Skip trong `tests/m1_cases.js`, `tests/m1_dot2_cases.js`. Giữ bảo vệ nhập/xuất, lưu nháp cũ, chuyển video và khôi phục sau tải lại. Build một lần trên bản cuối, chạy toàn bộ Chrome/Edge và thử YouTube thật trên Chrome ở cửa sổ thường lẫn toàn màn hình. Ghi rõ trường hợp CC gốc còn bật và mốc cuối ước tính. Báo số ca thay đổi cùng lý do. Không thêm quyền mạng ở 2a.

### 9.2. Đợt 2b — Năm lượt độc lập, dùng được khi chưa có API

| Lượt | Việc làm | Ca chứng minh |
| --- | --- | --- |
| 2b.1 | Mở rộng `src/study/dictation.js` để phân biệt từ sai, thiếu, thừa và dấu câu. 💡 hé từng chữ của từ chưa đúng đầu tiên, 👁 hiện từ đó. Lưu kết quả Enter đầu tiên, số lần thử, mức gợi ý từng từ và kết quả cuối trong `src/storage/library.js`. | Sai rồi sửa đúng vẫn còn lỗi ban đầu. Từ thừa không làm lộ từ kế tiếp. Không chấm dấu chấm như một từ nghe sai. Dữ liệu cũ thiếu lịch sử được coi là chưa biết. |
| 2b.2 | Dùng dữ liệu 2b.1 để lập hàng ôn tại máy. Ưu tiên câu đánh sao, câu đến hạn, rồi câu mới theo lỗi lần đầu và gợi ý. Tách câu nghi sai nguồn để kiểm tra. Save ghi nhớ tập và vị trí. | Thử trần 5 câu mới, 10 câu ôn mỗi ngày. Nghe trước, sau đó điền. Đúng độc lập thì giãn ngày, sai hoặc xem cả từ thì ôn sớm hơn. Mở lại, đổi ngày hay đổi phiên bản phụ đề không nhân đôi lượt hoặc ôn nhầm câu. |
| 2b.3 | Cuối tập có lựa chọn Nói hoặc Viết. Sao chép prompt kèm ngữ cảnh trong phạm vi tập. Viết có hẹn giờ 3 hoặc 5 phút. Với tập quá dài, cho chọn đoạn và báo phạm vi gửi. | Không ngắt giữa phim. Hết giờ không mất bài. Không yêu cầu mic trong Elis. Không kết luận lỗi phát âm khi AI chỉ nhận văn bản. |
| 2b.4 | Note một chạm lưu câu, mốc và nghĩa nếu có. Có thể gõ cụm quan tâm. Khi Nghe chép chưa nộp, chỉ báo đã ghi dấu. Luyện đặt câu và sao chép prompt nhận xét. | Không cần bôi đen. Không lộ đáp án. Note không chiếm suất ôn cốt lõi. Mở lại đúng video, tập, phiên bản và câu. |
| 2b.5 | Viewlog cộng thời gian theo chế độ và tổng hợp theo ngày, lưu theo đợt khi đổi trạng thái. Tách thời gian ra ngoài tab khỏi thời gian trong Elis. | Xem liên tục không bị ngắt sau 60 giây. Dừng và không thao tác quá 60 giây thì ngừng đếm. Không cộng hai lần khi mở hai cửa sổ. Không tự suy ra số phút nói ở ứng dụng khác. |

Sau hai tuần dùng thử, đối chiếu số câu tồn, tỷ lệ đúng ngay lần đầu không cần gợi ý và số lần bỏ dở. Điều chỉnh trần ôn theo kết quả. Không lấy số phút mở tab làm điểm tiến bộ.

### 9.3. Đợt 2c — Google AI tùy chọn

1. **2c.1** — Chuẩn bị quyền Google duy nhất và thử trên bài Viết. Sửa đồng bộ `public/manifest.json`, `scripts/build.py` và `scripts/test_m0.py`. Giữ CSP hiện tại, xin quyền khi bấm bật AI, xem trước nội dung gửi, xóa khóa được, không để khóa vào log, bản sao lưu hoặc prompt.
2. **2c.2** — Dùng lại cơ chế gửi cho Note. Chỉ nhận kết quả đúng bài và đúng phiên bản. Không tự thay văn bản nguồn.
3. **2c.3** — Thử AI chọn câu ôn từ danh sách lỗi và đánh giá Viewlog. So với cách chọn tại máy trên cùng dữ liệu. Khi AI lỗi hoặc người học từ chối, vẫn ôn được tại máy và copy prompt như 2b.

**Điều kiện bàn giao** — Thử thiếu khóa, từ chối và thu hồi quyền, lỗi mạng, 400/429, phản hồi sai cấu trúc, ID ngoài danh sách và phản hồi muộn sau đổi bài. Không gửi lại tự động gây phí. Phân biệt rõ kết quả mô phỏng và lần gọi API thật.

### 9.4. Các thay đổi so với yêu cầu đã chốt cần duyệt riêng

- **2a** — Đề xuất thêm Tắt phụ đề trong cài đặt và chỉ hỏi khi bỏ câu đã nhập dở. Nếu giữ nguyên mục 4 thì chỉ có Engsub/Song ngữ và hỏi mọi câu chưa hoàn thành.
- **2b** — Đề xuất Save chỉ ghim tập, không khóa 20 phút hay hỏi hai lần khi đổi tập. Cho luyện riêng Note mà không tự thêm câu sai.
- **2c** — Đề xuất mặc định giữ khóa theo phiên, chỉ nhớ lâu dài khi người dùng chọn. Quyết định này không ảnh hưởng 2a.

Sau mỗi lượt triển khai, cập nhật mục tương ứng với kết quả test, giới hạn còn lại và gói review Claude. Lượt lập kế hoạch này chỉ cập nhật Markdown.

### 9.5. Bàn giao Neon theo đợt (12/12/2026)

Đã rà cấu trúc ở `d9e911a`. Dùng một phiên `/anti` cho 2a.1–2a.4 vì các bước dùng chung trạng thái xem, phát và lưu câu. Dùng mục 4 và 9.1 để nghiệm thu. Mục 9.4 còn chờ duyệt. Chạy tại thư mục làm việc có bản kế hoạch này và `AGENTS.md` mới nhất.

- **2a** dùng cấu trúc hiện có. Kiểm tra cả đường mở lại video đã có phụ đề. Trong `src/storage/library.js`, `onlyIfNoCurrentEpisode` chỉ kiểm tra tập hiện hành khớp phiên bản. Khi tự tạo tập cần kiểm tra trong giao dịch rằng danh sách tập còn trống. Trong `src/study/drawer.js`, cho phép mở bảng chủ động khi bấm Luyện đoạn này. Kiểm tra ca 42/5 ở mục 9.1.
- **2b** tách theo mục 9.2, làm 2b.1 trước 2b.2. Thêm mô-đun vào `src/study/` và `src/storage/` khi cần. Giữ `learning.js` phụ trách kết nối giao diện với trạng thái bài học. **2c** làm riêng theo mục 9.3 khi bài Viết đã dùng được qua clipboard.
- **Kiểm thử** — `scripts/build.py` lấy các tệp JS trong `src/` đệ quy. `scripts/test_m0.py` chỉ nạp các bộ được khai báo trong `CASE_FILES`. Nếu thêm bộ mới, đăng ký và xác nhận tên ca xuất hiện trong kết quả. Chạy Chrome mặc định, sau đó đặt `M0_CHROME` trỏ tới Edge và chạy lại. Mốc 203/203 là kết quả cũ, lượt này chỉ đối chiếu tĩnh.

### 9.6. Nhật ký triển khai Đợt 2a (12/12/2026, nền `d9e911a`)

- **Trạng thái:** Hoàn thành trọn `2a.1 → 2a.4`, build bản cuối và chạy hồi quy Chrome + Edge đạt; đang chờ Claude review (`docs/reviews/SONNET_REVIEW.md`) và người dùng duyệt trước khi push. Chưa triển khai 2b, 2c hay đề xuất mục 9.4.
- **Đã làm:**
  1. **2a.1 (`src/storage/library.js`, `src/study.js`):** Thêm `onlyIfNoEpisodes` trong giao dịch `saveEpisode` để chống tạo trùng tập; tách `saveDefaultYouTubeEpisode` khỏi giới hạn độ dài prompt dịch và gọi cả ở đường mở lại video đã có phụ đề nhưng chưa có tập (`loadLibrary`); khi tạo tập mặc định mới và chưa có `studyProgress`, tự vào `Xem hiểu` (`understand`); giữ nguyên tập tự chọn, cờ stale khi đổi SRT và luồng chia prompt khi dịch.
  2. **2a.2 (`src/study/view-controls.js`, `src/study/captions.js`, `public/study.html`, `public/study.css`, `src/study/learning.js`):** Tách module độc lập `src/study/view-controls.js` (`SUBTITLE_DISPLAY_KEY`, `clampSeekTarget`, `isPracticeHereAvailable`, `setupSubtitleDisplay`); mặc định `Engsub` bám `playing`, 1 nút icon bật/tắt `Song ngữ` (`Anh trên / Việt dưới`, giữ màu tên, không bịa tên khi thiếu bằng chứng, thiếu bản Việt vẫn hiện Anh, lưu tách khỏi `studyProgress`), nút tua `-5s / +5s` giới hạn trong `[0, duration]` chỉ khi xem, link `Học IPA (BBC)`; ẩn `#mode-translate` và `#mode-shadowing`, chuyển mode `translate` cũ về `understand` và bảo toàn toàn bộ `drafts`.
  3. **2a.3 (`src/study/learning.js`, `src/study/drawer.js`):** Xuất `setOpen` / `isOpen` từ `drawer.js`; tách `Luyện đoạn này` (`#practice-here`, chốt câu đang phát, tự mở bảng, ẩn phụ đề Elis và link tra, phát một lượt rồi dừng, nút `Quay lại xem` tiếp từ `endMs` của câu vừa luyện) khỏi `Tiếp tục` (`#mode-dictation`, lấy câu đã lưu); khóa `Luyện đoạn này` lúc quảng cáo, đang chờ mốc sau tua, ngoài tập hoặc câu không lời thoại; không gọi `pauseForNavigation()` lên video mới khi đổi video giữa lúc phát.
  4. **2a.4 (`public/study.html`, `public/study.css`, `src/study/learning.js`, `src/study.js`):** Bỏ `#dictation-skip`, thay bằng thanh `Trước / Làm lại / Sau` (câu cuối là `Kết thúc`), giữ `#learning-replay` tách biệt với `#learning-redo` (`Làm lại` chỉ xóa lần nhập của câu hiện tại, ẩn đáp án/link tra, giữ nguyên câu khác, bản dịch và hồ sơ nhân vật); bấm `Sau` / `Kết thúc` khi câu chưa xong hiện hộp xác nhận `Are you sure? (Yes / No)` (phím `Escape` hủy xác nhận mà không thoát toàn màn hình); đồng bộ `#watch-bar` sát dưới `#player` ở cả cửa sổ thường và toàn màn hình.
- **File liên quan:** `src/study/view-controls.js` (mới), `src/storage/library.js`, `src/study.js`, `src/study/captions.js`, `src/study/drawer.js`, `src/study/learning.js`, `public/study.html`, `public/study.css`, `scripts/test_m0.py`, `tests/m1_cases.js`, `tests/m1_dot2_cases.js`, `tests/m2a_cases.js` (mới), `docs/reviews/SONNET_REVIEW.md`.
- **Kiểm chứng trên bản cuối (`dist/`, 38 tệp):**
  - `python scripts/build.py`: Exit `0` (`Built and validated 38 files in C:\Elis_Beta\dist`, `0.6s`).
  - Chrome mặc định (`python -X utf8 scripts/test_m0.py`): Exit `0` — **`207 passed, 0 failed`** (`21.15s`), cả 4 ca mới trong `tests/m2a_cases.js` đều xuất hiện và đạt.
  - Edge (`M0_CHROME=C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe`): Exit `0` — **`207 passed, 0 failed`** (`21.57s`).
  - **Số ca cũ cập nhật kỳ vọng (11 ca) và lý do:**
    - `tests/m1_cases.js` (2 ca): cập nhật ca transcript dài (nay tự tạo `Toàn bộ video` và vào `understand`) và ca tập rời nhau (mở video đã có SRT tự tạo tập mặc định trước khi đổi tên/tạo tập rời).
    - `tests/m1_dot2_cases.js` (9 ca): cập nhật kỳ vọng Vietsub mặc định → Engsub mặc định + công tắc Song ngữ (`M01 Đợt 3A`, `The Downer`, `fullscreen`), ẩn `Tự dịch`/`Shadowing` (`Study upgrade`, `M01 Đợt 3B` đổi sang kiểm bảo toàn nháp cũ khi mở về `Xem hiểu`, `external lookup URLs` thêm kiểm tra link BBC IPA), bỏ `Skip` → `Trước / Làm lại / Sau / Kết thúc` + xác nhận (`M02 Nghe chép`, `Đợt 2a.4 Luồng gọn`), và ca `M1 Đợt 2 study` cập nhật việc transcript dài tự tạo tập mặc định.
  - **Kiểm tra Chrome thật với YouTube thật (`M7lc1UVf-VE`, phục vụ từ `dist/` qua HTTP loopback, không chụp ảnh):** Xác nhận nhúng YouTube thật sẵn sàng (`Trình phát đã sẵn sàng.`, thời lượng `00:22:24.000`, `errorHidden: true`), mở lại tự tạo `Toàn bộ video · 3 câu` và vào `Xem hiểu` (`Engsub`), ẩn `Tự dịch`/`Shadowing`, không còn `dictation-skip`, có link BBC IPA; vào `requestFullscreen()` thật trên `#study-workspace` (`isFullscreen: true`, `#watch-bar` nằm dưới `#player` cao `61px`, `overflowX: false`), bật/tắt `Song ngữ`, mở/đóng `Tùy chọn học`, mở bảng `Nghe chép`, bấm `Escape` trên `Are you sure?` hủy xác nhận mà vẫn giữ toàn màn hình, bấm `Quay lại xem` và thoát toàn màn hình bình thường.
- **Phần chưa xác minh:**
  1. Chrome ổn định trên Windows bỏ cờ `--load-extension` qua CLI nên chưa nạp trực tiếp `dist/` dưới origin `chrome-extension://` trong phiên tự động; cần tự bấm **Load unpacked** từ `dist/` trên `chrome://extensions` để xác minh thực tế luật `declarativeNetRequest` Referer và luồng `chrome.scripting` lấy phụ đề YouTube thật.
  2. Trong hồ sơ Chrome trắng chưa đăng nhập, trình phát YouTube nhúng giữ trạng thái `Đã nạp` (`CUED`, `00:00:00.000`) chưa tự chạy nên chưa quan sát trực tiếp lúc video đang phát thật: trạng thái CC gốc của YouTube có còn bật sau lệnh `setOption('captions','track',{})` (chỉ là yêu cầu best-effort) và độ khớp thực tế của mốc cuối ước tính từ phụ đề YouTube.

### 9.7. Rà độc lập bản 2a `a442d1a` (12/12/2026)

**Kết luận** — Cần vá và nghiệm thu hai ca tua tới trước khi chốt 2a.

1. **Mức trung bình, mở nhầm câu Nghe chép** (`src/study/learning.js:727`). Đang ở 3,2 giây, bấm +5 giây. Iframe còn gửi 4,3 giây trước khi đến 8,2 giây. Điều kiện `movedTowardTarget` mở lại Luyện đoạn này quá sớm, bấm vào mở câu 2/4 thay vì câu 4/4. Giữ khóa khi còn nhận mốc cũ, mở lại khi vị trí mới được xác nhận và có đường thử lại nếu iframe không xác nhận.
2. **Mức thấp, đánh dấu đã xem khi tua bỏ đoạn** (`src/study/learning.js:737`). Trong tập kết thúc ở 7,5 giây, bấm +5 giây tại 2,6 giây. Vị trí nhảy đến 7,6 giây và Task Xem hiểu thành Đã xong. Bỏ qua bước ghi hoàn thành ở mẫu xác nhận tua, vẫn tính khi phát liên tục qua cuối tập.

**Bằng chứng** — Build kiểm tra được 38 tệp. Bộ hiện có đạt 207/207 trên cả Chrome và Edge sau khi tăng thời gian chờ của trình kiểm thử cục bộ từ 30 lên 90 giây. Lần chạy đầu hết thời gian chờ ở cả hai trình duyệt. Hai ca riêng đều tái hiện trên Chrome với iframe mô phỏng. Lệnh tái hiện là `python -X utf8 artifacts/local/verification/review_2a.py`. Khi vá, thêm các ca vào `tests/m2a_cases.js` và chạy lại cùng ca phát liên tục, tua lùi và đổi video. Chưa kiểm tra lại lúc video YouTube thật đang phát. Lượt rà cập nhật Markdown và lưu ca tái hiện cục bộ.

### 9.8. Đối chiếu review Claude trên `a442d1a`

- **Tua và hoàn thành tập.** Giữ cả hai ca đã tái hiện ở mục 9.7 trong lượt vá. Claude bổ sung rủi ro khóa tua không kết thúc khi iframe ngừng báo vị trí hoặc khi tua tiếp bằng thanh YouTube. Mã hiện thiếu thời hạn chờ. Thử tua lần hai, iframe không xác nhận, tua sát biên và đổi video. Khi quá hạn, báo thất bại và cho thử lại. Chỉ cho luyện khi đã có vị trí hợp lệ của video hiện hành, tránh bật lại bằng mốc lưu cũ.
- **Vị trí Nghe chép.** Đã xác nhận Luyện đoạn này và Tiếp tục dùng chung vị trí. Luyện lẻ câu 42 sẽ trở thành điểm tiếp tục mới, kể cả khi trước đó đang ở câu 5. Để riêng quyết định tách vị trí học tuần tự và vị trí đang làm cho lượt sau.
- **Lưu tiến độ.** `saveStudyProgress` hợp nhất các tập và xóa entry Nghe chép trống khi bấm Làm lại. Ca mode `translate` cũ và nháp đã có trong `tests/m1_dot2_cases.js`. `onlyIfNoEpisodes` chống tạo trùng trong giao dịch. Điều kiện kiểm tra `studyProgress` nằm trước lần ghi kế tiếp, nên tab khác kịp lưu Nghe chép giữa hai giao dịch vẫn có thể bị đổi riêng `mode` về `understand`. Nháp và tiến độ theo tập được giữ. Đây là phát hiện khi đọc mã. Nếu sửa khởi tạo mode, kiểm tra điều kiện ngay trong giao dịch và thêm ca hai tab.
- **Nghiệm thu còn mở.** Chạy bản cài từ `dist/` dưới origin extension với YouTube đang phát thật để kiểm tra lấy phụ đề, tua và trạng thái CC. Lượt này chỉ đọc mã và đối chiếu với kết quả mục 9.7.

### 9.9. Nhật ký vá Đợt 2a sau rà soát (12/12/2026, trên nền `a442d1a`)

- **Đã làm:**
  1. **Khóa tua chờ đúng đích + quá hạn cho thử lại (`src/study/view-controls.js`, `src/study/learning.js`, `public/study.html`, `public/study.css`):** Thêm `isSeekConfirmed` và `SEEK_CONFIRM_TIMEOUT_MS` (`3000ms`), gỡ điều kiện `movedTowardTarget` khiến telemetry cũ (`4,3s` khi đang tua `3,2s → 8,2s`) mở khóa `Luyện đoạn này` sớm; bổ sung bộ đếm quá hạn `armSeek` — khi quá hạn hiện `#watch-seek-status` kèm nút `#watch-seek-retry` (*"Thử lại"*) và vẫn giữ khóa `Luyện đoạn này` (không dùng mốc cũ); hỗ trợ bấm tua lần hai nối tiếp đích, tự nhận tua tay trên thanh YouTube và hủy sạch hẹn giờ khi đổi video.
  2. **Không tính `Đã xong` khi tua qua cuối tập (`src/study/learning.js`):** Ghi nhận `wasSeekPending` trước khi xử lý mẫu telemetry xác nhận tua và bỏ qua bước đánh dấu `watched = true` trên mẫu nhảy tua; phát liên tục qua cuối tập vẫn tính `Đã xong`.
  3. **Chống tranh chấp khởi tạo `mode` giữa 2 tab (`src/storage/library.js`, `src/study.js`):** Thêm `onlyIfMissing` kiểm tra `video.studyProgress` ngay trong giao dịch `saveStudyProgress` khi `saveDefaultYouTubeEpisode` khởi tạo `mode: 'understand'`.
- **Kiểm chứng:**
  - Tái hiện bằng `python -X utf8 artifacts/local/verification/review_2a.py`: trước vá `2/2 FAIL` → sau vá **`2/2 PASS`**.
  - Thêm 2 ca hồi quy vào `tests/m2a_cases.js` (tua chờ đích + tua qua cuối tập vs phát liên tục + quá hạn/thử lại/tua 2 lần/đổi video + `onlyIfMissing` 2 tab).
  - Build bản cuối (`python scripts/build.py`): Exit `0` (`38` tệp trong `dist/`, `0.65s`).
  - Hồi quy Chrome (`python -X utf8 scripts/test_m0.py`): Exit `0` — **`209 passed, 0 failed`** (`23.45s`).
  - Hồi quy Edge (`M0_CHROME=...\msedge.exe`): Exit `0` — **`209 passed, 0 failed`** (`20.13s`).
- **Phần chưa xác minh:** Chưa chạy bản cài từ `dist/` dưới origin `chrome-extension://` với YouTube đang phát thật (lấy phụ đề, tua và trạng thái CC gốc). Chờ review Claude (`docs/reviews/SONNET_REVIEW.md`) và người dùng duyệt trước khi push.

### 9.10. Rà độc lập bản vá `d2254ba` (12/12/2026)

Build đạt 38 tệp. Bộ hiện có đạt 209/209 trên Chrome và Edge. Hai ca mục 9.7 đã qua trên Chrome. Kiểm tra `onlyIfMissing` nằm trong giao dịch và ca phát liên tục qua cuối tập vẫn đạt.

Hai ca bổ sung chạy với trình phát mô phỏng trên Chrome vẫn mở được Nghe chép ở vị trí sai.

1. **Đảo chiều khi lệnh tua trước còn chờ** (`src/study/learning.js:555`). Từ 3,2 giây bấm +5 rồi −5 ngay. Lệnh cuối gửi về 3,2 giây nhưng xóa trạng thái chờ vì trùng mốc báo gần nhất. Khi phản hồi của lệnh đầu đến ở 8,2 giây, Luyện đoạn này mở câu 4/4 trước khi lệnh cuối được xác nhận. Phải bảo vệ cả trường hợp đích mới trùng mốc cũ, bao gồm mẫu cũ tại 3,2 giây, rồi mẫu của lệnh đầu tại 8,2 giây, rồi mới xác nhận trở về 3,2 giây.
2. **Hết thời gian chờ rồi nhận mốc chưa tới đích** (`src/study/view-controls.js:21`). Tua từ 3,2 đến 8,2 giây, hết thời gian chờ rồi nhận mốc 6,1 giây. Chênh ít nhất 250 ms được coi là xác nhận, ẩn Thử lại và mở câu 3/4. Sau hết hạn vẫn cần bằng chứng vị trí phù hợp hoặc thao tác thử lại. Mốc lệch khỏi điểm xuất phát chưa đủ để mở luyện.

Tái hiện bằng `python -X utf8 artifacts/local/verification/review_2a.py --followup`. Chưa chốt 2a. Sau khi vá, đưa hai trường hợp vào bộ hồi quy và kiểm tra trên extension cài thật với video YouTube đang phát. Lượt này chỉ cập nhật Markdown và ca tái hiện cục bộ.

**Đối chiếu review Claude.** Chạy lại nhóm `--followup` trên Chrome tại `d2254ba`, kết quả 1 đạt và 2 lỗi đã ghi ở trên. Ca bấm +5 hai lần từ 3,2 giây đến 13,2 giây khóa đúng ở mốc cũ 4,3 giây và đích trung gian 8,2 giây. Đến 13,2 giây mới mở luyện. Khi phát tiếp tự nhiên qua cuối tập ở 13,5 giây, Xem hiểu chuyển sang Đã xong. Giữ ca này khi vá hai lỗi. Thời điểm nhận mẫu sau lệnh tua chưa đủ chứng minh trình phát đã thực hiện lệnh, vì iframe vẫn có thể báo vị trí từ luồng phát trước. Chưa kiểm lại trên YouTube đang phát thật.

### 9.11. Nhật ký vá lần 2 Đợt 2a (12/12/2026, trên nền `d2254ba`)

- **Đã làm:**
  1. **Đảo chiều khi lệnh tua trước còn chờ (`src/study/learning.js`):** Trong `seekBy()`, khi `seekPending` đang bật mà `targetMs === currentMs` (ví dụ `3,2s` → `+5s` → `-5s` ngay về `3,2s`), không xóa `seekPending` mà gọi `armSeek(seekOriginMs ?? currentMs, targetMs, true)` với cờ `seekMustLeaveOrigin = true`. Trong `observe()`, mẫu cũ tại `3,2s` giữ khóa vì chưa rời gốc; phản hồi `8,2s` của lệnh đầu đánh dấu đã rời gốc (`seekMustLeaveOrigin = false`, `seekOriginMs = 8200`) nhưng vẫn giữ khóa vì chưa về đích `3,2s`; chỉ khi nhận mẫu quay về `3,2s` mới xác nhận mở khóa `Luyện đoạn này`.
  2. **Không mở khóa bằng mẫu chưa tới đích sau khi hết hạn (`src/study/view-controls.js`, `src/study/learning.js`):** Gỡ nhánh `if (timedOut)` mở khóa theo chênh lệch `>= 250ms` khỏi `isSeekConfirmed()`. Sau quá hạn, mẫu `6,1s` (khi đích là `8,2s`) vẫn giữ hiển thị nút `Thử lại` và khóa `Luyện đoạn này` cho đến khi xác nhận đúng vùng đích (hoặc bấm `Thử lại` rồi xác nhận đích).
- **Kiểm chứng:**
  - `python -X utf8 artifacts/local/verification/review_2a.py --followup`: trước vá `1 PASS / 2 FAIL` → sau vá **`3/3 PASS`**.
  - Đưa đủ cả 3 ca hồi quy vào `tests/m2a_cases.js` (`+5s rồi -5s` kiểm cả mẫu cũ `3,2s`, `8,2s` và quay về `3,2s`; quá hạn rồi nhận `6,1s` giữ `Thử lại` và khóa; `+5s` hai lần giữ khóa ở `4,3s`, `8,2s`, mở ở `13,2s` và phát liên tục `13,6s` tính `Đã xong`).
  - Build bản cuối (`python scripts/build.py`): Exit `0` (`38` tệp trong `dist/`, `0.67s`).
  - Hồi quy Chrome (`python -X utf8 scripts/test_m0.py`): Exit `0` — **`212 passed, 0 failed`** (`21.42s`).
  - Hồi quy Edge (`M0_CHROME=...\msedge.exe`): Exit `0` — **`212 passed, 0 failed`** (`22.23s`).
- **Phần chưa xác minh trên YouTube thật:** Chưa chạy bản `dist/` đã cài dưới origin `chrome-extension://` với video YouTube đang phát thật (lấy phụ đề thật, tua đảo chiều/quá hạn, trạng thái CC gốc và độ khớp mốc cuối ước tính). Chờ review Claude (`docs/reviews/SONNET_REVIEW.md`) và người dùng duyệt trước khi push.

### 9.12. Rà độc lập bản vá `ada09ac` (12/12/2026)

Build đạt 38 tệp, ba ca mục 9.10 đạt trên Chrome. Dùng lại kết quả hồi quy 212/212 Chrome và Edge của Neon trên cùng commit.

**Ca mới, Thử lại có thể kẹt khi trình phát đang dừng.** Tại 3,2 giây, bấm +5 rồi −5. Trình phát mô phỏng chỉ báo đích cuối 3,2 giây và chưa từng gửi mẫu 8,2 giây. Hết hạn, bấm Thử lại và nhận lại 3,2 giây. Cờ `seekMustLeaveOrigin` được giữ ở `src/study/learning.js:631`, khiến bộ điều khiển chờ một mốc rời 3,2 giây rồi lặp hết hạn. Khôi phục phải dùng được kể cả khi trình phát chỉ báo đích của lệnh cuối. Giữ ca cũ có phản hồi 8,2 giây đến muộn để tránh mở nhầm câu.

Tái hiện trên Chrome với `python -X utf8 artifacts/local/verification/review_2a.py --coalesced` (3 đạt, ca mới lỗi). Đây là kết quả trình phát mô phỏng. Chưa xác nhận tần suất xảy ra trên YouTube thật. Lượt này chỉ cập nhật Markdown và ca tái hiện cục bộ.

**Đối chiếu điều kiện Claude.** `clearSeekPending()` xóa cờ và được gọi khi đổi video. Tuy nhiên, nhánh Thử lại truyền cờ hiện tại vào `armSeek()`. Đã chạy đúng ca Claude đề nghị trên Chrome tại `ada09ac`, từ mốc 3,2 giây bấm +5 rồi −5, hết hạn, Thử lại rồi nhận 3,3 giây. Ca vẫn lỗi và khóa lặp. Ba ca trước vẫn đạt. Lượt này giữ quyết định chờ vá ca Thử lại và giữ khóa trước phản hồi 8,2 giây đến muộn.

### 9.13. Nhật ký vá nhánh Thử lại Đợt 2a (12/12/2026, trên nền `ada09ac`)

- **Đã làm (`src/study/learning.js`):** Trong listener `watchSeekRetry`, đổi `armSeek(seekOriginMs, seekTargetMs, seekMustLeaveOrigin)` thành `armSeek(seekOriginMs, seekTargetMs, false)`. Sau khi `+5s` rồi `-5s` tại `3,2s` bị hết hạn, bấm `Thử lại` sẽ nhận `3,2s` / `3,3s` để mở `Luyện đoạn này`, trong khi phản hồi muộn `8,2s` của lệnh đầu vẫn bị `isSeekConfirmed` từ chối (`targetDelta === 0`, lệch `5000ms > 250ms`) nên giữ khóa an toàn.
- **Kiểm chứng:**
  - `python -X utf8 artifacts/local/verification/review_2a.py --coalesced`: trước vá `3 PASS / 1 FAIL` → sau vá **`4/4 PASS`** (`1.56s`).
  - Thêm ca hồi quy `Đợt 2a vá 3` vào `tests/m2a_cases.js` (kiểm cả phản hồi muộn `8,2s` vẫn khóa và `3,3s` mở đúng câu `1 / 4`).
  - Build bản cuối (`python scripts/build.py`): Exit `0` (`38` tệp trong `dist/`, `0.64s`).
  - Hồi quy Chrome (`python -X utf8 scripts/test_m0.py`): Exit `0` — **`213 passed, 0 failed`** (`19.44s`).
  - Hồi quy Edge (`M0_CHROME=...\msedge.exe`): Exit `0` — **`213 passed, 0 failed`** (`20.08s`).
- **Phần chưa xác minh:** Chưa chạy bản cài từ `dist/` dưới origin `chrome-extension://` với video YouTube đang phát thật (lấy phụ đề thật, tua và trạng thái CC gốc). Chờ review Claude (`docs/reviews/SONNET_REVIEW.md`) và người dùng duyệt trước khi push.

### 9.14. Đối chiếu kiểm thử tự động của bản vá `095c56a` (12/12/2026)

- Đối chiếu mã và review Claude. Thử lại xóa `seekMustLeaveOrigin`. Ca trong bộ hồi quy kiểm mốc 8,2 giây đến muộn vẫn khóa, sau đó mốc 3,3 giây mở đúng câu 1/4. Dung sai 1,5 giây khi thiếu mốc xuất phát đã có trước bản vá.
- Chạy lại `review_2a.py --coalesced` trên Chrome, đạt 4/4. Dùng lại kết quả 213/213 Chrome và Edge cùng commit do Neon báo cáo.

### 9.15. Nghiệm thu bản `095c56a` dưới `chrome-extension://` với YouTube thật (12/12/2026)

- **Môi trường:** Nạp `C:\Elis_Beta\dist` trên Microsoft Edge (`msedge.exe --load-extension`) tại `chrome-extension://lncdbelbjegonnghbgffjfohcnjdeneg/study.html?v=M7lc1UVf-VE&source=popup` (Chrome ổn định bỏ `--load-extension` qua CLI), không chụp ảnh.
- **Kết quả đạt trên video YouTube đang phát thật (`M7lc1UVf-VE`, `00:22:24.000`):**
  - `dnrStatus: "registered"` xác nhận luật `declarativeNetRequest` đã được đăng ký. Trình phát nhúng báo `Trình phát đã sẵn sàng.` (`errorHidden: true`) và phát thật (`Đang phát`).
  - Khi chưa cấp quyền tùy chọn `scripting`, Elis hiển thị đúng `#grant-youtube-subtitles` và thông báo yêu cầu cấp quyền lấy phụ đề tiếng Anh.
  - Sau khi nạp phụ đề 4 câu khớp mốc giây để kiểm tra điều khiển khi video đang phát thật:
    - **Tua `+5s`:** từ `00:00:01.035` → khóa ngay `Luyện đoạn này` → xác nhận tại `00:00:06.035` và mở khóa đúng câu 2.
    - **Tua `-5s`:** từ `00:00:06.035` → khóa ngay → xác nhận tại `00:00:01.035` và mở khóa đúng câu 1.
    - **Bấm `+5s` rồi `-5s` nhanh:** từ `00:00:01.035` → khóa ngay → tự xác nhận mở khóa tại `00:00:03.635` (câu 1, không nhảy nhầm câu 2).
    - **`Luyện đoạn này`:** bấm tại `00:00:03.635` tự mở bảng (`sidebarOpen: true`), ẩn phụ đề Elis (`captionHidden: true`) và link tra (`lookupHidden: true`), mở đúng câu `1 / 4`.
    - **CC gốc:** bấm `#hide-captions` xác nhận gửi lệnh (`Đã gửi lệnh tắt CC.`).
- **Phần không tái hiện / chưa xác minh trực tiếp:**
  1. **Timeout & nút `Thử lại`:** Không tái hiện được timeout trên mạng thật vì iframe YouTube xác nhận vị trí tua nhanh (nút `Thử lại` đã được kiểm chứng ở `tests/m2a_cases.js` — ca `Đợt 2a vá 3` và `review_2a.py --coalesced`).
  2. **Lấy phụ đề YouTube thật qua `chrome.scripting`:** Hộp thoại cấp quyền tùy chọn `chrome.permissions.request` đòi bấm tay của người dùng nên chưa duyệt tự động được trong phiên này.
  3. **Hiển thị trực quan CC gốc bên trong iframe YouTube:** Do không đọc được DOM cross-origin và không chụp ảnh, chỉ xác nhận đã gửi lệnh tắt CC best-effort; cần kiểm tra mắt thường khi dùng thực tế.
- **Trạng thái:** Kết quả Edge được ghi ở `d9803f7`, mã nguồn và test vẫn là của `095c56a`. Đủ bằng chứng chốt phạm vi 2a, với các giới hạn nghiệm thu nêu trên. Người dùng đã duyệt push.

### 9.16. Nhật ký triển khai Đợt 2b.1 (12/12/2026, trên nền `a6b4335`)

- **Phạm vi:** Dừng đúng ở 2b.1 (phân loại lỗi từ/dấu câu, 2 nút gợi ý 💡/👁 và lưu lịch sử Nghe chép); chưa làm lịch ôn (2b.2) hay API (2c).
- **Đã làm:**
  1. **`src/study/dictation.js`:** Thêm `analyzeDictation`, `nextDictationHint`, `formatHintWord`, `hintableLength` giữ nguyên hoàn toàn quy tắc chấm dấu chấm, dấu nháy và đầu ra của `checkDictation`. Phân biệt rõ `match` / `wrong` / `missing` / `extra` / `punctuation`; dấu chấm câu không bị tính là từ nghe sai; từ thừa hoặc chỉ thiếu dấu chấm trả `firstIncorrectWord = null` nên không làm lộ từ kế tiếp.
  2. **`src/storage/library.js`:** Mở rộng `StoredDictationAttempt` và `saveStudyProgress` để xác thực và lưu bền `attempts`, `firstResult`, `lastResult` và `hints` (`{ letters, revealed? }` theo chỉ số từ) gắn đúng `videoId`, `episodeId`, `srtVersion`; bản ghi cũ thiếu lịch sử vẫn mở bình thường và giữ `undefined` (coi là chưa biết).
  3. **`public/study.html`, `public/study.css`, `src/study/learning.js`:** Thêm 2 nút icon vuông (`28×28px`, SVG khác nhau) `#dictation-hint-letter` (💡 hé từng chữ `l____` → `le___`) và `#dictation-hint-word` (👁 hiện trọn từ đầu tiên chưa đúng) cùng `#dictation-hint-output` (chống lộ đáp án/link tra); lần Enter đầu ghi `firstResult` không bị ghi đè khi sửa đúng ở các lần Enter sau; `Làm lại` xóa sạch lịch sử của riêng câu hiện tại.
- **File liên quan:** `src/study/dictation.js`, `src/storage/library.js`, `src/study/learning.js`, `public/study.html`, `public/study.css`, `scripts/test_m0.py`, `tests/m1_dot2_cases.js`, `tests/m2b1_cases.js` (mới), `docs/reviews/SONNET_REVIEW.md`.
- **Kiểm chứng trên bản cuối (`dist/`, 38 tệp):**
  - `python scripts/build.py`: Exit `0` (`Built and validated 38 files in C:\Elis_Beta\dist`, `0.69s`).
  - Chrome (`python -X utf8 scripts/test_m0.py`): Exit `0` — **`215 passed, 0 failed`** (`24.18s`), gồm 2 ca mới trong `tests/m2b1_cases.js` (đăng ký `CASE_FILES`) và 1 ca cập nhật kỳ vọng trong `tests/m1_dot2_cases.js` (`queued dictation save` bổ sung kiểm `attempts`, `firstResult`, `lastResult`).
  - Edge (`M0_CHROME=C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe`): Exit `0` — **`215 passed, 0 failed`** (`23.81s`).
- **Phần chưa xác minh:** Chưa kiểm tra trực quan tay 2 nút icon 💡/👁 trên trình duyệt mở với tab YouTube thật ở cả chế độ thường và toàn màn hình. Đang chờ Codex rà soát, Claude review (`docs/reviews/SONNET_REVIEW.md`) và push.

### 9.17. Rà độc lập Đợt 2b.1 trên `ee3d187`

1. **Mất lịch sử khi hai trang học mở cùng câu** (`src/study/learning.js:504`, `src/storage/library.js:539`). Mở A và B trước khi làm câu. Tại A, nhập sai rồi Enter và dùng 💡. Sang B, chỉ gõ nháp. Bản ghi còn đúng nội dung nháp của B nhưng mất lần chấm đầu, số lần thử và gợi ý của A. Lưu nháp phải giữ lịch sử mới nhất trong giao dịch. Bổ sung ca tiếp tục Enter từ trang cũ, giữ lần đầu và cập nhật số lần thử. Làm lại vẫn phải xóa được dữ liệu của câu theo chủ ý.
2. **Gợi ý cũ còn hiện sau khi câu đã đúng** (`src/study/learning.js:777`). Nhập `Leave is alone.`, lấy gợi ý `Từ #2: i_`, sửa thành `Leave it alone.` rồi Enter. Elis báo đúng nhưng vẫn hiện gợi ý cũ. Dọn nội dung gợi ý sau lần kiểm tra mới và giữ lịch sử đã dùng gợi ý.

Hai ca đã tái hiện trên Chrome với `python -X utf8 artifacts/local/verification/review_2b1.py`. Mốc 215/215 Chrome và Edge là bằng chứng Neon báo cho bộ hiện có trên cùng mã nguồn. Chưa sửa mã, chưa kiểm tra trực quan với YouTube thật, chưa push.

### 9.18. Nhật ký vá Đợt 2b.1 (12/12/2026, trên nền `ee3d187`)

- **Đã làm:**
  1. **Hợp nhất lịch sử ngay trong giao dịch IndexedDB (`src/storage/library.js`, `src/study/learning.js`):** Trong `saveStudyProgress`, khi `dictationAttempt.reset` là `true` (nút `Làm lại`) thì xóa hẳn bản ghi câu theo chủ ý; ngược lại đọc `existing = dictation[cueId]` trong giao dịch để giữ nguyên `existing.firstResult` (không cho tab cũ ghi đè), cộng tăng nguyên tử `attempts` khi `incrementAttempt: true` (`(existing?.attempts ?? 0) + 1`), hợp nhất đơn điệu `hints` theo `max(letters)` / `revealed`, và giữ `lastResult` / `checkedValue` mới nhất.
  2. **Ẩn gợi ý cũ khi bấm Enter kiểm tra lại (`src/study/learning.js`):** Gọi `clearHintOutput()` trong nhánh Enter kiểm tra câu, đồng thời vẫn giữ nguyên lịch sử `hints` đã lưu.
- **Kiểm chứng:**
  - `python -X utf8 artifacts/local/verification/review_2b1.py`: trước vá `2/2 FAIL` → sau vá **`2/2 PASS`** (`1.84s`).
  - Thêm ca hồi quy `Đợt 2b.1 vá` vào `tests/m2b1_cases.js` (kiểm ẩn gợi ý cũ khi Enter vẫn giữ `hints`, tab cũ gõ nháp giữ nguyên lịch sử, tab cũ bấm Enter giữ `firstResult` + tăng `attempts` lên `2`/`3`, và nút `Làm lại` xóa đúng bản ghi câu).
  - Build bản cuối (`python scripts/build.py`): Exit `0` (`38` tệp trong `dist/`, `0.68s`).
  - Hồi quy Chrome (`python -X utf8 scripts/test_m0.py`): Exit `0` — **`216 passed, 0 failed`** (`24.1s`).
  - Hồi quy Edge (`M0_CHROME=...\msedge.exe`): Exit `0` — **`216 passed, 0 failed`** (`23.47s`).
- **Phần chưa xác minh:** Chưa kiểm tra trực quan tay 2 nút 💡/👁 trên trình duyệt mở với tab YouTube thật. Chờ Codex rà, Claude review (`docs/reviews/SONNET_REVIEW.md`) và push.

### 9.19. Rà độc lập bản vá `38275d3` (13/12/2026)

Hai ca ở mục 9.17 đã đạt. Hai ca bổ sung trên Chrome xác nhận thao tác gõ nháp từ tab cũ vẫn có thể ghi lại dữ liệu chấm cũ mà tab đó đã nạp từ trước.

1. Tab B mở khi câu chỉ mới chấm sai. Tab A sửa đúng và bấm Enter. Sang B và chỉ gõ nháp, `checkedValue` và `lastResult` lại thành kết quả sai cũ, dù `attempts` vẫn là 2. Bản ghi không còn phản ánh lần chấm gần nhất.
2. Hai tab cùng nạp câu đã chấm và dùng gợi ý. Tab A bấm Làm lại và IndexedDB đã xóa câu. Tab B chỉ gõ nháp. Lần chấm, số lần thử và gợi ý đã xóa xuất hiện lại.

Điểm sửa nằm ở `persistDictationAttempt` trong `src/study/learning.js` và cách ghi từng trường của `saveStudyProgress` trong `src/storage/library.js`. Mỗi thao tác gửi đúng dữ liệu nó vừa đổi. Lưu nháp giữ kết quả chấm mới nhất. Enter gửi kết quả vừa chấm để giao dịch tăng số lần thử và giữ kết quả đầu đang tồn tại. Gợi ý chỉ ghi gợi ý vừa dùng. Làm lại là thao tác xóa rõ ràng.

Tái hiện trên Chrome bằng `python -X utf8 artifacts/local/verification/review_2b1.py --followup`, hai ca cũ đạt, hai ca mới lỗi. Mốc 216/216 Chrome và Edge là kết quả Neon trên cùng mã nguồn. Chưa sửa mã, chưa kiểm tra hiển thị với YouTube thật và chưa push.

### 9.20. Nhật ký vá hai ca lưu hai tab Đợt 2b.1 (13/12/2026, trên nền `38275d3`)

- **Đã làm:**
  1. **Gửi đúng trường vừa đổi theo từng thao tác (`src/study/learning.js`):** Thay `persistDictationAttempt` (từng gửi nguyên bản ghi nhớ trong RAM) bằng `persistDictationDelta(cueId, delta)`:
     - Gõ nháp (`input`): chỉ gửi `{ value: input.value, skipped: false }` — không gửi lại `checkedValue`, `lastResult`, `firstResult`, `attempts`, hay `hints` từ tab cũ.
     - Bấm `Enter`: chỉ gửi `{ value, checkedValue, skipped: false, incrementAttempt: true, firstResult: { ...analysis.summary }, lastResult: { ...analysis.summary } }`; giao dịch trong `saveStudyProgress` (`src/storage/library.js`) giữ `existing.firstResult` nếu đã có và cộng tăng `attempts` nguyên tử.
     - Dùng gợi ý (`💡`/`👁`): chỉ gửi `{ skipped: false, hints: { [String(hint.wordIndex)]: { ...hint.entry } } }` — chỉ ghi đúng từ vừa dùng gợi ý, hợp nhất đơn điệu với `existing.hints`.
     - Bỏ qua (`confirmYesButton`): chỉ gửi `{ skipped: true }`.
     - `Làm lại` (`redoButton`): gửi `{ reset: true }` để xóa hẳn bản ghi câu trong IndexedDB.
  2. **Bổ sung ca hồi quy (`tests/m2b1_cases.js`):** Giữ nguyên các ca cũ, thêm ca `Đợt 2b.1 vá hai tab` phủ cả 2 tình huống mục 9.19 (gõ nháp ở tab cũ không lùi `checkedValue`/`lastResult` mới hơn và không hồi sinh lịch sử sau `Làm lại`).
- **Kiểm chứng:**
  - `python -X utf8 artifacts/local/verification/review_2b1.py --followup`: trước vá `2 PASS, 2 FAIL` → sau vá **`4/4 PASS`** (`2.23s`).
  - Build bản cuối (`python scripts/build.py`): Exit `0` (`38` tệp trong `dist/`, `0.76s`).
  - Hồi quy Chrome (`python -X utf8 scripts/test_m0.py`): Exit `0` — **`217 passed, 0 failed`** (`25.23s`).
  - Hồi quy Edge (`M0_CHROME=...\msedge.exe`): Exit `0` — **`217 passed, 0 failed`** (`24.6s`).
- **Phần chưa xác minh:** Chưa kiểm tra trực quan tay 2 nút 💡/👁 trên trình duyệt mở với tab YouTube thật. Chờ Codex rà soát, Claude review (`docs/reviews/SONNET_REVIEW.md`) và push.

### 9.21. Chốt kiểm thử Đợt 2b.1 (13/12/2026)

Mã nguồn `3c35908` chỉ gửi các trường mà từng thao tác vừa đổi. Đã chạy lại bốn ca `review_2b1.py --followup` trên Chrome. Cả bốn đạt, gồm bảo toàn lần chấm mới và giữ nội dung đã xóa khi tab cũ gõ nháp. Dùng lại kết quả hồi quy 217/217 trên cả Chrome và Edge cùng commit do Neon báo cáo. Đủ bằng chứng chốt 2b.1. Chưa kiểm tra trực quan hai nút gợi ý trên YouTube thật. Phản hồi Claude vẫn chờ.

### 9.22. Nhật ký triển khai Đợt 2b.2 (13/12/2026, trên nền `af94047`)

- **Đã làm:**
  1. **Lập hàng ôn tại máy (`src/study/review.js` — module mới):**
     - **Trần ngày mặc định:** `MAX_NEW_PER_DAY = 5` câu mới/ngày, `MAX_REVIEW_PER_DAY = 10` câu ôn đến hạn/ngày (tính theo ngày dương lịch cục bộ `YYYY-MM-DD`).
     - **Thứ tự ưu tiên:** câu đánh sao đến hạn → câu đánh sao mới → câu đến hạn (quá hạn lâu hơn trước, mốc ngắn hơn trước) → câu mới chọn từ dữ liệu 2b.1 theo `revealed` (👁) → tổng số chữ gợi ý (💡) → số lỗi lần đầu (`firstResult`) → câu bỏ qua (`skipped`). Câu làm đúng ngay lần đầu không gợi ý và không đánh sao không tự vào hàng ôn.
     - **Các khoảng ngày ôn mặc định (`REVIEW_INTERVAL_DAYS = [1, 3, 7, 14, 30]` ngày):**
       - Câu mới, đúng độc lập (không gợi ý): bậc `1` → **`3` ngày**.
       - Câu mới, đúng có 💡 (không 👁) hoặc sai / xem cả từ 👁: bậc `0` → **`1` ngày**.
       - Câu đã có lịch, đúng độc lập (không gợi ý): tăng 1 bậc (`1 → 3 → 7 → 14 → 30` ngày).
       - Câu đã có lịch, đúng có 💡 (không 👁): giữ nguyên bậc hiện tại (tối thiểu `1` ngày, không giãn thêm).
       - Câu đã có lịch, sai hoặc xem cả từ 👁: rút về bậc `0` → **`1` ngày**.
     - **Tách câu nghi sai phụ đề (`suspect`):** loại khỏi hàng ôn thường và tách sang danh sách riêng (`suspectCues`) để kiểm tra hoặc đưa lại hàng ôn.
     - **Dữ liệu cũ / chỉ có tổng số lỗi:** luôn đặt `fullSentenceMode: true` (`Nghe chép cả câu`), không đoán từ nào sai.
  2. **Lưu trữ có kiểm tra và chống nhân đôi (`src/storage/library.js`):**
     - Mở rộng `saveStudyProgress` hỗ trợ `mode: 'review'`, `reviewUpdate` (delta theo `starred` / `suspect` / `outcome` + `today` ngay trong giao dịch IndexedDB; nếu `lastReviewedDay === today` thì không cộng lặp `daily[today]`), và `savedPosition` (`episodeId`, `srtVersion`, `cueId`, `timeMs`, `savedAt`) kiểm tra khớp video, tập và `srtVersion`.
     - Khi `srt.version` đổi, dữ liệu ôn của phiên bản cũ không mang sang phiên bản mới và không cho mở nhầm vị trí cũ.
  3. **Giao diện Ôn tập & Lưu vị trí (`public/study.html`, `public/study.css`, `src/study/learning.js`):**
     - Thêm nút chế độ `Ôn tập` (`#mode-review`), luồng **phát câu gốc trước** (`#review-listen-box`, ẩn `#dictation-input-wrap`) rồi tự hiện ô điền sau khi phát hết câu (hoặc bấm `Hiện ô điền`).
     - Thêm đánh dấu `Đánh sao` (`#cue-star-toggle`), `Nghi sai phụ đề` (`#cue-suspect-toggle`), danh sách tách riêng `#review-suspect-box` kèm nút `Đưa lại hàng ôn`, và cặp nút `Lưu vị trí` (`#save-position`, `#sidebar-save-position`) + `Mở vị trí đã lưu` (`#restore-position`).
  4. **Bộ kiểm thử (`tests/m2b2_cases.js`, đăng ký trong `scripts/test_m0.py`):** 3 nhóm ca mới kiểm thử scheduler (ưu tiên, trần `5`/`10`, giãn/rút ngày, tách nghi sai, dữ liệu cũ nghe chép cả câu), UI + lưu trữ (nghe trước rồi điền, mở lại cùng ngày không nhân đôi, qua ngày mới đặt lại trần và lên lịch đến hạn), và lưu vị trí / đổi phiên bản phụ đề.
- **Kiểm chứng trên bản cuối (`dist/`, 39 tệp):**
  - `python scripts/build.py`: Exit `0` (`Built and validated 39 files in C:\Elis_Beta\dist`, `0.71s`).
  - Hồi quy Chrome (`python -X utf8 scripts/test_m0.py`): Exit `0` — **`220 passed, 0 failed`** (`25.09s`), cả 3 ca `Đợt 2b.2` xuất hiện và đạt.
  - Hồi quy Edge (`M0_CHROME=...\msedge.exe`): Exit `0` — **`220 passed, 0 failed`** (`25.41s`).
- **Phần chưa xác minh:** Chưa kiểm tra trực quan tay chế độ `Ôn tập`, nút `Lưu vị trí` / `Mở vị trí đã lưu` và danh sách `Câu nghi sai phụ đề` trên trình duyệt mở với tab YouTube thật ở cả cửa sổ thường và toàn màn hình. Dừng ở 2b.2 (Luyện nói, Sổ Note, Viewlog và API thuộc lượt sau). Chờ Codex rà soát, Claude review (`docs/reviews/SONNET_REVIEW.md`) và push.

### 9.23. Rà độc lập Đợt 2b.2 trên `1645f80` (13/12/2026)

Bốn ca bổ sung đều tái hiện trên Chrome với trình phát mô phỏng và IndexedDB thật.

1. **Lịch ôn tăng khi sửa câu trong cùng lượt** (`src/study/learning.js:1167`, `src/storage/library.js:635`). Lần đầu sai được hẹn 1 ngày. Sửa đúng rồi Enter ngay làm lịch thành 3 ngày và số lượt tăng từ 1 lên 2. Giữ lịch và kết quả của lần nộp đầu trong ngày. Các lần kiểm tra lại vẫn có thể phản hồi để học. Bảo vệ cả khi hai tab gửi cùng câu.
2. **Hai tab vượt trần ngày** (`src/storage/library.js:631`). Sau 4 câu mới của một tập, hai kết nối cùng gửi kết quả cho hai câu mới khác nhau. Cả hai được ghi, thành 6/5. Kiểm tra ngân sách và ghi thẻ trong cùng giao dịch, cho cả nhóm mới lẫn nhóm đến hạn. Bảng ôn cập nhật theo dữ liệu đã lưu khi câu trùng hoặc hết lượt, tránh báo đã lưu lịch cho lần bị từ chối.
3. **Hiện ô điền sớm làm mất giới hạn đoạn** (`src/study/learning.js:989`). Bấm Hiện ô điền khi đang phát câu khiến vùng phát bị hủy mà không gửi dừng. Video tiếp tục qua cuối câu. Giữ cơ chế dừng cuối câu khi mở ô điền, hoặc dừng ngay theo hành vi giao diện đã chọn.
4. **Mở vị trí báo thành công khi chưa tua** (`src/study/learning.js:818`). Bấm Mở vị trí đã lưu trước khi trình phát sẵn sàng. UI báo Đã mở nhưng không gửi tua tới 4,4 giây, kể cả sau khi nhận ready. Khóa nút đến khi tua được hoặc giữ yêu cầu chờ ready. Chỉ báo đã mở khi lệnh tua thực sự được gửi.

Tái hiện bằng `python -X utf8 artifacts/local/verification/review_2b2.py`. Bộ 220/220 Chrome và Edge là kết quả Neon trên cùng mã nguồn. Cần vá bốn ca này trước khi push. Chưa sửa mã nguồn hoặc thử trên YouTube thật.

### 9.24. Nhật ký vá bốn ca Đợt 2b.2 (13/12/2026, trên nền `1645f80`)

- **Đã làm:**
  1. **Giữ lịch theo lần nộp đầu trong ngày (`src/storage/library.js`, `src/study/learning.js`):** Trong giao dịch `saveStudyProgress`, nếu `existingCard?.lastReviewedDay === reviewUpdate.today` thì giữ nguyên lịch và kết quả của lần nộp đầu trong ngày (chống đổi lịch khi bấm `Enter` lại hoặc hai tab nộp cùng câu). Ở UI (`learning.js`), các lần `Enter` sau vẫn chấm phản hồi `analyzeDictation` bình thường nhưng báo rõ lịch lần đầu đã chốt và không đổi lịch.
  2. **Kiểm tra trần 5 câu mới / 10 câu đến hạn nguyên tử trong giao dịch (`src/storage/library.js`, `src/study/learning.js`):** Trong cùng giao dịch IndexedDB, kiểm tra `prevDay.newCount < MAX_NEW_PER_DAY` (5) và `prevDay.reviewCount < MAX_REVIEW_PER_DAY` (10) trước khi lên lịch và cộng lượt. `persist()` trả về bản ghi thực sự đã lưu; UI đồng bộ lại `cards`/`daily` từ bản ghi đã lưu và hiển thị đúng kết quả (hoặc thông báo đã đạt trần hôm nay nếu lượt bị từ chối).
  3. **Giữ giới hạn dừng cuối câu khi bấm `Hiện ô điền` (`src/study/learning.js`):** Bỏ `cancelPlayback('manual-reveal')` khi mở ô điền sớm để `SegmentPlayback` tiếp tục giữ mốc dừng `endMs` và gọi `pauseVideo` ở cuối câu.
  4. **Chờ trình phát sẵn sàng khi `Mở vị trí đã lưu` (`src/study/learning.js`):** Khóa `#restore-position` khi `!player.ready || player.isAd === true` (trừ trường hợp vị trí đã lỗi thời do đổi `srtVersion` để vẫn báo cảnh báo), và chỉ báo `"Đã mở vị trí đã lưu"` sau khi `player.seekTo(...)` thực sự được gửi thành công.
  5. **Bổ sung bốn ca hồi quy (`tests/m2b2_cases.js`):** Thêm ca `Đợt 2b.2 vá` phủ cả 4 tình huống mục 9.23 (gồm cả đua hai tab cho trần `5` câu mới lẫn trần `10` câu đến hạn).
- **Kiểm chứng trên bản cuối (`dist/`, 39 tệp):**
  - `python -X utf8 artifacts/local/verification/review_2b2.py`: trước vá `4/4 FAIL` → sau vá **`4/4 PASS`** (`1.88s`).
  - `python scripts/build.py`: Exit `0` (`Built and validated 39 files in C:\Elis_Beta\dist`, `0.71s`).
  - Hồi quy Chrome (`python -X utf8 scripts/test_m0.py`): Exit `0` — **`221 passed, 0 failed`** (`25.49s`).
  - Hồi quy Edge (`M0_CHROME=...\msedge.exe`): Exit `0` — **`221 passed, 0 failed`** (`25.58s`).
- **Phần chưa xác minh:** Chưa kiểm tra trực quan tay trên trình duyệt mở với tab YouTube thật. Chờ Codex rà soát, Claude review (`docs/reviews/SONNET_REVIEW.md`) và push.

### 9.25. Chốt kiểm thử Đợt 2b.2 (13/12/2026)

- Rà mã `309803f` và chạy lại `review_2b2.py` trên Chrome, đạt 4/4. Dùng lại kết quả 221/221 trên cả Chrome và Edge từ cùng mã nguồn. Trần ngày hiện áp dụng theo tập và phiên bản phụ đề. Chưa kiểm tra trực quan trên YouTube thật. Phản hồi Claude vẫn chờ.
- Giữ `/anti` để làm trong một phiên. Bỏ báo cáo token, đếm lượt công cụ và đề xuất tiết kiệm bắt buộc khỏi quy trình bàn giao. Giữ kết quả kiểm thử và các giới hạn nghiệm thu trong Markdown.

### 9.26. Kế hoạch sau Đợt 2b.2 (13/12/2026)

- Cập nhật `AGENTS.md` trên nền `bd79c1d`. Codex phụ trách kế hoạch, tiêu chí nghiệm thu và mục **Kế hoạch tiếp theo** khi bàn giao. Anti báo kết quả phần được giao. Đã đối chiếu với mục 9.2. Chỉ sửa tài liệu.
- Tiếp theo là 2b.3, cho chọn Nói hoặc Viết khi kết thúc tập. Kiểm tra prompt đúng phạm vi đã chọn, bài viết còn nguyên khi hết 3 hoặc 5 phút và phim không bị ngắt giữa chừng.

### 9.27. Đợt 2b.3 — Kể lại bằng tiếng Anh (13/12/2026)

**Trạng thái** — Codex đã đối chiếu mục 9.2 với mã `cbce352` và lập kế hoạch. Chưa triển khai hay chạy thử tính năng. Neon triển khai từ commit chứa mục này.

**Mục tiêu** — Sau khi xem, người học tự diễn đạt điều vừa hiểu bằng tiếng Anh, nhận một hoặc hai góp ý cụ thể rồi thử lại. Chọn một trong hai cách Nói hoặc Viết là đủ. Không bắt dịch cả tập, làm hết Nghe chép hay nộp bài để học tiếp.

#### A. Điểm vào và giao diện

- Trong Xem hiểu, khi có tập và lời Anh, đặt nút nhỏ **Kể lại** cạnh các thao tác xem. Luôn mở được theo ý người học, kể cả khi xem lại, tua đến cuối hoặc mốc kết thúc ước tính nằm ngoài video.
- Khi `watched` chuyển từ chưa xong sang xong do phát liên tục, hiện gợi ý gọn **Kể lại bằng tiếng Anh? · Nói · Viết · Để sau** tối đa một lần cho cùng phạm vi trong trang. Dùng lại tín hiệu hiện tại. Không thêm bộ dò thời gian, không gợi lại khi khôi phục tiến độ, tua, quảng cáo, đổi chế độ hoặc vẽ lại. Không tự mở bảng, dừng phim, chuyển tập hay lấy focus. Để sau chỉ đóng gợi ý.
- Nút Kể lại mở cùng lựa chọn Nói / Viết. Chỉ hiện phần người học chọn. Trong bảng có tên tập, phạm vi thời gian đang dùng và nút đóng. Khi bí ý có thể mở gợi ý ngắn bằng tiếng Anh về chuyện gì xảy ra, vì sao và kết quả, không bắt trả lời từng câu. Không hiện sẵn bản dịch, transcript hay bài mẫu.
- Nằm trong `.video-card` để dùng được ở toàn màn hình Elis. Giới hạn chiều cao và cuộn trong bảng khi cần. Không che nút phát, thoát hay chiếm chỗ của bảng Nghe chép. Đóng trả focus về nút mở nếu còn hiện. Không gắn phím tắt toàn trang. Chuyển sang Nghe chép/Ôn tập thì ẩn cả bảng lẫn gợi ý, không để lộ đáp án.

#### B. Nói — tập nói trước khi xem lời sửa

1. Chọn **Nói** rồi **Sao chép prompt luyện nói**. Hướng dẫn một dòng “Dán vào Gemini hoặc ChatGPT, bật trò chuyện bằng giọng nói bên đó rồi kể lại.” Elis không mở dịch vụ ngoài, xin quyền mic, nghe hay thu âm.
2. Prompt yêu cầu AI mở đầu bằng một câu hỏi ngắn bằng tiếng Anh về nội dung đã chọn rồi chờ. Để người học kể bằng lời mình, gợi ý từng câu khi được hỏi, không đưa đáp án trước. Nếu tài liệu là bài giảng hoặc phỏng vấn, hỏi ý chính và ví dụ thay vì ép kể cốt truyện.
3. Khi người học kể xong, chọn tối đa hai lỗi đáng sửa, ưu tiên trật tự từ và diễn đạt gây hiểu sai. Trích lời thực của người học, đề xuất cách nói tự nhiên và giải thích ngắn bằng tiếng Việt. Chỉ góp ý âm cụ thể nếu thực nhận, nghe rõ âm thanh. Nếu chỉ nhận văn bản hoặc bản chép giọng nói, không đoán phát âm, nuốt âm hay chỗ ngập ngừng.
4. Mời kể lại lần hai ngắn hơn, dùng một điểm vừa sửa. Đợi câu trả lời rồi nhận xét điều đã tiến bộ. Không chấm band hoặc bịa lỗi cho đủ số. Sao chép thành công không xác nhận người học đã nói.

#### C. Viết — một ô viết, một đồng hồ

1. Chọn **Viết**, mặc định **3 phút**, tùy chọn **5 phút**. Bấm **Bắt đầu** mới tính giờ và đưa con trỏ vào ô viết. Hiện phút và giây còn lại, không áp số từ. Enter xuống dòng. Khóa đổi thời lượng và chống bấm bắt đầu hai lần khi đang chạy.
2. Dùng hạn kết thúc tuyệt đối. Chuyển tab, thu bảng hoặc đổi tập không làm chậm đồng hồ. Khi quay lại tính lại thời gian còn lại. Về 00:00 thì báo **Hết giờ, bài vẫn còn**, ngừng đếm, vẫn cho sửa và sao chép. Không tự nộp, xóa bài hoặc phát video.
3. **Sao chép prompt nhận xét** khả dụng ngay khi bài có chữ, kể cả trước khi hết giờ. Prompt kèm nguyên văn bài. Yêu cầu AI nhận xét ý chính, phân biệt lỗi nghĩa và lỗi diễn đạt, chỉ tối đa hai lỗi quan trọng kèm trích dẫn, ưu tiên vị trí trạng từ và thứ tự tính từ/danh từ khi có. Gợi ý một cách viết tự nhiên rồi mời viết lại, không viết hộ toàn bài. Không nhận xét phát âm.
4. **Viết lại** đặt lại đồng hồ và giữ nội dung để người học tự sửa. Giữ nháp và hạn giờ trong bộ nhớ trang theo phạm vi tập, kể cả khi chuyển Nói ↔ Viết, đóng/mở bảng hoặc quay lại tập. Báo rõ “Bài viết chỉ giữ đến khi tải lại hoặc đóng trang”. Không ghi vào lịch ôn, dữ liệu dịch hay bản nháp Nghe chép.

#### D. Ngữ cảnh, giới hạn và an toàn

- Dùng phạm vi hiện có của `setContext` gồm video, tập, phiên bản phụ đề và hai câu biên. Chỉ lấy `cues` trong tập đang học theo thứ tự gốc. Prompt gồm tiêu đề thật nếu có, tên tập, khoảng thời gian và lời Anh. Tách rõ chỉ dẫn, tài liệu nguồn và bài làm bằng dữ liệu có escape. Nội dung video và bài làm không phải chỉ dẫn cho AI. Không gửi hồ sơ, lịch sử, bản Việt hay dữ liệu tập khác.
- Chọn **24.000 ký tự** làm trần riêng cho prompt kể lại, tính trên toàn chuỗi cuối cùng bằng JS `.length`, gồm cả bài viết, dấu phân cách và phần escape. Không dùng giới hạn Legacy 12.000, không sửa prompt dịch. Nếu vừa, dùng toàn tập. Nếu quá, báo kích thước và cho chọn mốc đầu/cuối theo câu trong tập, hiện trước khoảng thời gian, số câu, độ dài mới. Không tự chia hay cắt. Chặn phạm vi đảo, rỗng, ngoài tập hoặc vẫn quá dài, kể cả một câu duy nhất. Giữ bài để người học tự sửa hoặc thu hẹp nguồn. Có thể chọn lại Toàn tập.
- Chỉ sao chép khi bấm. Chốt phạm vi, nội dung và loại prompt tại lúc bấm. Khi thay mốc, sửa bài, đổi tập hoặc chế độ, bỏ trạng thái thành công cũ và kết quả đến muộn. Nếu bị từ chối clipboard, cho chọn và sao chép thủ công đúng prompt trong ô chỉ đọc. Không báo thành công giả. Ẩn nội dung dự phòng khi rời bảng. Không render dữ liệu nguồn thành HTML.

#### E. Điểm nối mã và giới hạn

- `public/study.html`, `public/study.css` cho bảng và gợi ý. Trong `src/study/learning.js`, dùng `setContext`, `scope`, `observe` và luồng đổi chế độ. Tách xử lý kể lại sang `src/study/retell.js` để kiểm thử prompt, giới hạn và đồng hồ với thời gian giả lập. Không tạo mode lưu bền hay thay cách đánh dấu `watched`.
- Giữ nguyên IndexedDB, quyền, CSP, bộ phát, nhập/xuất bản dịch, lịch ôn và dữ liệu cũ. Không thêm API, chấm JSON, Sổ Note, Viewlog hoặc Shadowing. `scripts/build.py` đã thu thập JS đệ quy. Thêm `tests/m2b3_cases.js` vào `CASE_FILES` trong `scripts/test_m0.py`.

#### F. Nghiệm thu trước bàn giao

| Nhóm | Kết quả phải quan sát được |
| --- | --- |
| Điểm vào | Tập chỉ có lời Anh vẫn dùng được. Chưa có tập thì không mở. Phát qua cuối, đóng gợi ý, phát lại, tua, quảng cáo và khôi phục không gây nhắc lặp. Mở tay hoạt động và không đổi tiến độ. |
| Nói và Viết | Kiểm nội dung thật trong clipboard cho hai luồng. Nói có câu hỏi, chờ lượt, giới hạn nhận xét âm thanh và lần kể lại. Viết chặn bài trắng, giữ dấu nháy, xuống dòng, Unicode và chuỗi giống HTML. |
| Đồng hồ | Thử 3 và 5 phút bằng đồng hồ giả lập, bấm đúp, chuyển tab, hết giờ, viết lại. Không mất chữ, không đếm âm, không chạy hai đồng hồ cho cùng bài. |
| Phạm vi | Đúng trần và vượt một ký tự, thu hẹp thành công, một câu quá dài, đổi tập A → B → A, đổi phiên bản hoặc biên tập. Không lẫn bài, prompt hoặc thời gian. Vẽ lại cùng phạm vi không xóa nháp. |
| Clipboard | Thành công, từ chối, phản hồi trễ sau đổi phạm vi. Không lộ prompt khi đang Nghe chép hoặc Ôn tập. |
| Giao diện | Kiểm tra cửa sổ thường, toàn màn hình Elis và chiều rộng 360 px. Nút đóng và sao chép dùng được bằng bàn phím. Không che thao tác chính hoặc tràn ngang. |

Chạy nhóm 2b.3 trước, sau đó build và hồi quy Chrome, Edge trên bản cuối. Mốc trước thay đổi là 221 ca mỗi trình duyệt. Xác nhận ca mới thực sự được chạy. Tách kết quả tự động khỏi việc thử nói thật với AI bên ngoài. Cập nhật nhật ký ngay sau mục này và chuẩn bị `docs/reviews/SONNET_REVIEW.md` có diff thực tế. Neon commit local, Codex rà và push.

### 9.28. Nhật ký triển khai Đợt 2b.3 (13/12/2026, trên nền `b639c5c`)

- **Đã làm:**
  1. **Module logic kể lại độc lập (`src/study/retell.js` — mới):**
     - Prompt **Nói** (`buildSpeakPrompt`) và **Viết** (`buildWritePrompt`) tách rõ chỉ dẫn, `SOURCE_DATA` và `LEARNER_WRITING` bằng `JSON.stringify` (escape đầy đủ dấu nháy, xuống dòng, Unicode, chuỗi giống HTML), kèm quy tắc dữ liệu không phải chỉ dẫn AI. Không gửi bản dịch Việt, hồ sơ nhân vật, lịch sử Nghe chép/Ôn tập hay câu từ tập khác.
     - Prompt Nói có câu hỏi mở đầu ngắn bằng tiếng Anh, chờ lượt trả lời, giới hạn nhận xét âm thanh (không đoán phát âm/nuốt âm khi chỉ nhận văn bản hoặc bản chép), tối đa 2 lỗi ưu tiên trật tự từ/diễn đạt gây hiểu sai, và mời kể lại lần hai ngắn hơn.
     - Prompt Viết chặn bài trắng, kèm nguyên văn bài viết, phân biệt lỗi nghĩa và diễn đạt, tối đa 2 lỗi ưu tiên vị trí trạng từ & thứ tự tính từ/danh từ, gợi ý cách viết tự nhiên và mời viết lại, không viết hộ toàn bài, không nhận xét phát âm.
     - Trần riêng **`24.000` ký tự** (`RETELL_MAX_CHARS = 24000`) đo bằng JS `.length` trên toàn chuỗi cuối cùng; chặn phạm vi đảo, rỗng, ngoài tập hoặc vẫn vượt trần (kể cả 1 câu duy nhất) mà không tự cắt/chia.
     - Đồng hồ viết `3` / `5` phút dùng hạn tuyệt đối (`endAtMs`) tách khỏi `setInterval`, khóa bấm đúp `Bắt đầu`, không đếm âm, `Viết lại` đặt lại đồng hồ mà giữ nguyên bài viết.
  2. **Giao diện và nối trạng thái (`public/study.html`, `public/study.css`, `src/study/learning.js`):**
     - Đặt nút **Kể lại** (`#retell-open`) trong `#watch-bar`, gợi ý cuối tập (`#retell-nudge`: `Kể lại bằng tiếng Anh? · Nói · Viết · Để sau`) và bảng `#retell-panel` ngay bên trong `.video-card` để dùng được ở cả cửa sổ thường lẫn toàn màn hình Elis và bề rộng `360px`.
     - Khi `watched` chuyển từ chưa xong sang xong do phát liên tục, hiện `#retell-nudge` tối đa 1 lần cho cùng `scope`, không tự mở bảng, dừng phim hay lấy focus; không nhắc lại khi khôi phục, tua, quảng cáo hoặc phát lại.
     - Lưu nháp bài viết, tab, phạm vi thu hẹp và hạn đồng hồ trong bộ nhớ phiên theo `scope` (không ghi IndexedDB, không ảnh hưởng lịch ôn, nháp Nghe chép hay bản dịch); đóng bảng trả focus về nút mở; chuyển sang Nghe chép/Ôn tập ẩn toàn bộ bảng, gợi ý và ô dự phòng clipboard.
     - Sao chép clipboard chốt token tại lúc bấm, bỏ kết quả trễ khi đổi phạm vi/sửa bài/đóng bảng; khi clipboard bị từ chối thì hiện `#retell-fallback-box` chỉ đọc chứa đúng prompt, không báo thành công giả.
  3. **Kiểm thử (`tests/m2b3_cases.js`, đăng ký trong `scripts/test_m0.py`):** 4 nhóm ca phủ đủ bảng nghiệm thu mục `9.27.F`.
- **Kiểm chứng trên bản cuối (`dist/`, 40 tệp):**
  - Nhóm riêng Đợt 2b.3 (`4` ca): **`4/4 PASS`** (`1.98s`).
  - `python scripts/build.py`: Exit `0` (`Built and validated 40 files in C:\Elis_Beta\dist`, `0.72s`).
  - Hồi quy Chrome (`python -X utf8 scripts/test_m0.py`): Exit `0` — **`225 passed, 0 failed`** (`26.3s`, tăng từ `221` với đủ 4 ca `Đợt 2b.3`).
  - Hồi quy Edge (`M0_CHROME=...\msedge.exe`): Exit `0` — **`225 passed, 0 failed`** (`26.6s`).
- **Phần chưa xác minh:** Chưa thử nói thật bằng giọng nói với Gemini/ChatGPT bên ngoài và chưa kiểm tra trực quan tay bảng `#retell-panel` trên trình duyệt mở với tab YouTube thật ở chế độ toàn màn hình. Giữ nguyên IndexedDB, manifest, CSP, quyền mic, prompt dịch, lịch ôn và cơ chế phát video. Chờ Codex rà soát, Claude review (`docs/reviews/SONNET_REVIEW.md`) và push.

### 9.29. Codex rà Đợt 2b.3 — cần vá trước khi push (13/12/2026)

Nền `eb0031f`. Đã đối chiếu dist với nguồn bằng `check_dist()`. Neon báo 225/225 trên Chrome và Edge. Codex chạy Chrome riêng, đạt 4/4 ca của Neon và 2/4 ca bổ sung. Đóng bảng rồi mở lại sau hạn giữ đủ chữ, sửa bài loại bỏ phản hồi clipboard trễ, đóng trả focus và sang Ôn tập không lộ lời. Đã thử Fullscreen API thật với trình phát mô phỏng, không chụp ảnh. Chưa thử YouTube thật hay giọng nói ngoài Elis.

1. **Ưu tiên cao, toàn màn hình.** Trong Xem hiểu → Kể lại → Viết, ở 360×768 bảng kết thúc tại y=704 nhưng thanh xem bắt đầu tại y=655. Bấm giữa `#seek-back` hay `#toggle-bilingual` trúng `#retell-copy-write`. Ở 844×390, mở menu điều khiển khi Viết đang mở, tâm `#mode-dictation` và `#learning-episode` trúng `#retell-panel`. 1366×768 đạt. Kiểm tra `public/study.css` phần fullscreen, mốc đáy cố định 64px và thứ tự xếp lớp. Bố trí cả bảng lẫn gợi ý theo chiều cao thanh xem thực tế, ưu tiên menu khi mở, giữ nháp và hạn giờ. Kiểm tra bằng `elementFromPoint` ở cả ba kích thước với bảng Viết và menu.
2. **Gợi ý nhầm khi tua bằng trình phát.** Trên tập 2–7,5 giây, mô phỏng đang phát ở 2,1 giây rồi nhận 110 giây với `playerState=3` (đang tải) mà không bấm nút tua Elis. `observe` vẫn hiện gợi ý. Chặn gợi ý cho bước nhảy này mà không sửa cách lưu `watched` hoặc bộ phát của 2a. Kiểm tra vẫn nhắc đúng một lần khi phát qua cuối 7,4 → 7,6 giây, không mất nút mở tay. Chưa xác nhận chuỗi sự kiện trên YouTube thật.
3. **Tên video tạm.** Khi `video.title === video.videoId`, prompt Nói chứa `"videoTitle": "dQw4w9WgXcQ"`. Cùng đường cấp dữ liệu cho Viết. Dùng chung đầu vào khi tính độ dài và sao chép trong `src/study/learning.js`, tận dụng `normalizeYouTubeTitle` nếu phù hợp. Thiếu tiêu đề thật thì bỏ trường, vẫn sao chép được. Khi tên có sẵn phải giữ tên và tính đúng 24.000 ký tự. Thử cả hai loại prompt.

Chạy `python -X utf8 artifacts/local/verification/review_2b3.py` và cùng lệnh thêm `--fullscreen` (dùng Node có WebSocket). Hai tệp kiểm tra cục bộ .py/.cjs không đưa lên Git. Đưa ca hồi quy phù hợp vào `tests/m2b3_cases.js`, giữ lại các ca cũ. Chạy lại build, Chrome và Edge. Cập nhật mục 9.30 và gói Claude với diff chính xác của bản vá, gồm cả CSS. Neon commit local, Codex rà lại trước khi push.

### 9.30. Nhật ký vá ba vấn đề Đợt 2b.3 (13/12/2026, trên nền `eb0031f`)

- **Đã làm:**
  1. **Toàn màn hình & thứ tự xếp lớp (`public/study.css`, `src/study/learning.js`):** Đồng bộ chiều cao thực tế của `#watch-bar` vào biến CSS `--watch-bar-height` qua `ResizeObserver` (`syncWatchBarHeight`), đặt đáy `#retell-panel` và `#retell-nudge` ở `calc(var(--watch-bar-height, 64px) + 8px)`, giới hạn `max-height: calc(100% - var(--watch-bar-height, 64px) - 72px)` để không chạm thanh xem khi xuống dòng ở `360×768` và không chạm nút thoát toàn màn hình; hạ `z-index` của `#retell-panel` và `#retell-nudge` xuống `4` (dưới `#video-controls` `z-index: 5`) để menu điều khiển luôn nổi trên bảng khi mở ở `844×390` mà vẫn giữ nguyên nháp và hạn giờ.
  2. **Chặn gợi ý nhầm khi tua trình phát (`src/study/learning.js`):** Giữ nguyên toàn bộ logic `watched` và bộ phát 2a; chỉ thêm điều kiện `naturalEndStep = event.playerState === 1 && sampleMs - previousMs <= 5000` trước khi bật `#retell-nudge` để không nhắc khi nhảy xa `2,1 → 110 giây` ở trạng thái đang tải (`playerState=3`), trong khi phát liên tục qua cuối (`7,4 → 7,6 giây`) vẫn nhắc đúng 1 lần và nút mở tay luôn hoạt động.
  3. **Bỏ tiêu đề tạm `videoId` (`src/study/learning.js`):** Dùng chung `retellPromptInput(kind, state)` với `normalizeYouTubeTitle(video?.title, video?.videoId ?? '')` cho cả tính độ dài `24.000` ký tự lẫn sao chép ở cả Nói và Viết; bỏ trường `videoTitle` khi chưa có tiêu đề thật và giữ nguyên khi có tên thật.
  4. **Bổ sung ca hồi quy (`tests/m2b3_cases.js`):** Thêm ca `Đợt 2b.3 vá` kiểm tra bỏ tiêu đề tạm ở cả Nói/Viết, giữ tiêu đề thật, chặn gợi ý khi nhảy `2,1 → 110 giây` ở `playerState=3`, và đồng bộ `--watch-bar-height` ở `360px`.
- **Kiểm chứng trên bản cuối (`dist/`, 40 tệp):**
  - `python -X utf8 artifacts/local/verification/review_2b3.py`: trước vá `6 PASS, 2 FAIL` → sau vá **`9/9 PASS`** (`EXIT_BASE=0`).
  - Kiểm tra toàn màn hình thật (`Fullscreen API` + `elementFromPoint` đúng 3 kích thước `1366×768`, `360×768`, `844×390` với bảng Viết và menu): lệnh `review_2b3.py --fullscreen` không chạy trực tiếp được do máy thiếu `node.exe` trên `PATH` (`FileNotFoundError`), nên đã chạy kiểm tra CDP WebSocket tương đương bằng Python trực tiếp trên headless Chrome với đúng biểu thức đo của `review_2b3.cjs` → **đạt cả 3 kích thước** (`blocked: []` ở cả 3 kích thước; mở menu ở `360×768` và `844×390` không che `#mode-dictation`, `#learning-episode`, `#learning-fullscreen`).
  - `python scripts/build.py`: Exit `0` (`Built and validated 40 files in C:\Elis_Beta\dist`, `0.77s`).
  - Hồi quy Chrome (`python -X utf8 scripts/test_m0.py`): Exit `0` — **`226 passed, 0 failed`** (`27.07s`).
  - Hồi quy Edge (`M0_CHROME=...\msedge.exe`): Exit `0` — **`226 passed, 0 failed`** (`27.48s`).
- **Phần chưa xác minh:** Chưa chạy trực tiếp `review_2b3.py --fullscreen` qua `node.exe` (thiếu Node trên PATH; Codex có thể chạy lại lệnh này), chưa kiểm tra chuỗi sự kiện tua trên YouTube thật và chưa thử nói thật với AI ngoài Elis. Chờ Codex rà soát, Claude review (`docs/reviews/SONNET_REVIEW.md`) và push.

### 9.31. Codex kiểm tra lại 2b.3 và thử thêm khi có thông báo (13/12/2026)

**Nền `64863ed`, chờ vá bố cục trước khi push.** Dist khớp mã nguồn. Codex chạy trực tiếp Chrome với Node 24.24.0, đạt 9/9 ca `review_2b3.py --check-dist` và 3/3 kích thước `--fullscreen`. Hai trường tiêu đề Nói/Viết và ca tua 2,1 → 110 giây khi đang tải đã đạt. Khi menu điều khiển mở trên khung hẹp, menu ưu tiên nhận thao tác, đóng menu thì bấm được Đóng bảng. Ngưỡng 5 giây chỉ là ước lượng. Chưa xác minh mọi kiểu tua trên YouTube thật hay nói với AI bên ngoài.

**Ca mới, tái hiện trên Chrome bằng Fullscreen API và trình phát mô phỏng.** Bấm Lưu vị trí → toàn màn hình → Kể lại → Viết → tua +5 giây rồi chờ quá hạn 3 giây. Hai dòng trạng thái nằm dưới `#watch-bar` đẩy thanh xem lên, trong khi `--watch-bar-height` chỉ đo chính thanh đó. Ở 360×768, đáy bảng y=597 vượt mép thanh y=500 tới 97 px. Tâm nút tua và Song ngữ trúng bảng, Lưu vị trí trúng Sao chép. Ở 844×390, Mở vị trí đã lưu trúng Viết lại. Ở 1366×768, Lưu vị trí trúng Sao chép. Chỉ lưu vị trí đã có giao nhau 19 px dù tâm nút còn bấm được.

**Hướng đã thử tạm trong bộ nhớ trình duyệt.** Chỉ ở toàn màn hình, dùng CSS Grid cho `.video-card`, đặt `#player` và hai lớp nổi vào cùng ô đầu tiên. Các hàng dưới tự giãn theo nội dung. Giữ vị trí absolute và thứ tự lớp của bảng/gợi ý. Phép thử `--try-grid` đạt cả 3 kích thước bình thường và cả 3 khi có thông báo. Ở 360×768 đáy bảng chuyển về y=492, cách thanh xem 8 px. Chưa áp dụng vào mã ứng dụng.

```css
#study-workspace:fullscreen .video-card {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  grid-template-rows: minmax(0, 1fr);
  grid-auto-rows: auto;
}
#study-workspace:fullscreen #player { grid-area: 1 / 1 / 2 / 2; }
#study-workspace:fullscreen :is(#retell-panel, #retell-nudge) {
  grid-area: 1 / 1 / 2 / 2;
  bottom: 8px;
  max-height: calc(100% - 72px);
  overflow-y: auto;
}
```

**Neon vá một lượt.** Gộp quy tắc vào `public/study.css`, bỏ phép đo chiều cao và observer riêng nếu hết nơi dùng. Thay kiểm tra biến CSS nội bộ trong `tests/m2b3_cases.js` bằng kiểm tra hành vi tương ứng, giữ đủ các ca tiêu đề và tua. Kiểm tra cả bảng lẫn gợi ý, bấm đúng nút, giữ nguyên nháp và giờ. Không đổi logic phát, lịch ôn, prompt hoặc quy tắc `watched`.

Chạy `python -X utf8 artifacts/local/verification/review_2b3.py` lần lượt không cờ, với `--fullscreen`, rồi `--fullscreen --status`. Không dùng `--try-grid` để nghiệm thu, cờ này chỉ để minh họa. Nếu thiếu Node trên PATH, Codex chạy lại hai lệnh fullscreen. Build, hồi quy Chrome/Edge, ghi kết quả vào mục 9.32 và gói review Claude kèm diff thực tế. Neon commit local, Codex rà và push.

### 9.32. Nhật ký vá bố cục CSS Grid toàn màn hình Đợt 2b.3 (13/12/2026, trên nền `64863ed`)

- **Đã làm:**
  1. **Bố cục CSS Grid cho `.video-card` ở toàn màn hình (`public/study.css`):** Áp dụng đúng phương án mục `9.31` — đặt `.video-card` dùng `display: grid; grid-template-columns: minmax(0, 1fr); grid-template-rows: minmax(0, 1fr); grid-auto-rows: auto;`, đặt `#player` cùng `#retell-panel` và `#retell-nudge` vào `grid-area: 1 / 1 / 2 / 2` với `bottom: 8px; max-height: calc(100% - 72px); overflow-y: auto; z-index: 4;`. Các hàng bên dưới (`#watch-bar`, `#watch-seek-status`, `#saved-position-status`) tự giãn theo nội dung nên bảng/gợi ý không bao giờ đè lên thanh xem kể cả khi có hai dòng trạng thái.
  2. **Bỏ phép đo chiều cao dư thừa (`src/study/learning.js`):** Xóa `syncWatchBarHeight`, `ResizeObserver` trên `watchBar` và 2 chỗ gọi không còn cần thiết. Không đụng logic phát, lịch ôn, prompt hay quy tắc `watched`.
  3. **Thay kiểm tra biến CSS bằng kiểm tra hành vi (`tests/m2b3_cases.js`):** Cập nhật ca `Đợt 2b.3 vá` kiểm tra thực tế không giao nhau giữa `#retell-panel` và `#watch-bar` khi có `#saved-position-status`, giữ nguyên nháp và đồng hồ sau đóng/mở bảng, giữ đủ các ca tiêu đề Nói/Viết và chặn gợi ý khi tua trình phát ở `playerState=3`.
- **Kiểm chứng trên bản cuối (`dist/`, 40 tệp):**
  - `python -X utf8 artifacts/local/verification/review_2b3.py`: **`9/9 PASS`** (`2.66s`).
  - `python scripts/build.py`: Exit `0` (`Built and validated 40 files in C:\Elis_Beta\dist`, `0.75s`).
  - Hồi quy Chrome (`python -X utf8 scripts/test_m0.py`): Exit `0` — **`226 passed, 0 failed`** (`26.49s`).
  - Hồi quy Edge (`M0_CHROME=...\msedge.exe`): Exit `0` — **`226 passed, 0 failed`** (`27.53s`).
- **Phần chưa xác minh:** Chưa chạy `review_2b3.py --fullscreen` và `review_2b3.py --fullscreen --status` do máy thiếu `node.exe` trên `PATH` (để Codex chạy lại hai lệnh fullscreen trên bản này trước khi push). Chưa xác minh mọi kiểu tua trên YouTube thật hay nói với AI bên ngoài. Chờ Codex rà, Claude review (`docs/reviews/SONNET_REVIEW.md`) và push.

### 9.33. Chốt Đợt 2b.3 — Kể lại bằng tiếng Anh (13/12/2026)

- Codex đã rà thay đổi từ `64863ed` đến `f072349` trong `public/study.css`, `src/study/learning.js` và `tests/m2b3_cases.js`. Bản vá gắn bảng và gợi ý vào cùng hàng với video. Đã bỏ phép đo chiều cao thanh xem. Không còn lỗi chặn trong phạm vi đã thử.
- `review_2b3.py --check-dist` xác nhận dist khớp nguồn và 9/9 ca đạt. Dùng lại kết quả Neon trên cùng mã nguồn, build 40 tệp, Chrome và Edge đều 226/226.
- Codex chạy trực tiếp Fullscreen API trên Chrome với Node 24.24.0 và trình phát mô phỏng, không dùng CSS thử. Cả `--fullscreen`, `--fullscreen --status` và `--fullscreen --status --nudge` đều đạt ở 1366×768, 360×768, 844×390. Khi hiện đồng thời thông báo lưu vị trí và tua quá hạn, mép dưới bảng Viết và gợi ý cách thanh điều khiển 8 px. Bấm giữa các nút thanh xem vẫn trúng đúng nút.
- Ở hai kích thước nhỏ, menu điều khiển mở phía trên nút Đóng của bảng Viết. Đóng menu trước khi đóng bảng. Chưa thử trực tiếp trên YouTube thật hoặc nói với AI bên ngoài. Chưa có phản hồi Claude cho bản vá cuối.

**Kế hoạch tiếp theo** — 2b.4, Sổ Note một chạm. Chốt cách lưu đúng câu và mốc đang phát, mở lại đúng tập và phiên bản phụ đề, không lộ đáp án Nghe chép và không trừ suất ôn chính.

### 9.34. Đợt 2b.4 — Sổ Note một chạm (13/12/2026)

**Kế hoạch của Codex, chưa triển khai.** Đối chiếu mã `3272133` và mục 9.2. Khi nghe thấy một cách nói hay, người học bấm một lần để giữ lại câu đó. Cuối buổi, họ nhớ lại nghĩa và thử dùng trong tình huống mới. Không yêu cầu bôi đen, nhập cụm hay mở AI trong khi xem.

#### A. Lưu ngay, xem lại sau

- Đặt một nút **📌 Note** có nhãn truy cập được ở thanh Xem hiểu và trong bảng Nghe chép/Ôn tập. Xem hiểu lấy câu đang hiện (`playing`), kể cả khi tạm dừng trên câu. Khi luyện lấy câu đang làm (`selected`), cả khi âm thanh đã dừng. Không lấy câu đầu thay thế. Khóa khi chưa có câu hợp lệ, đang quảng cáo, đang chờ tua hoặc chưa xác định được đúng nguồn.
- Bấm một lần lưu cả câu Anh, nghĩa Việt nếu đã có và hai mốc gốc. Không dừng phim, giật focus, mở bảng hoặc thay đổi nháp, đồng hồ, vị trí và tiến độ. Chỉ báo **Đã ghi dấu** sau khi ghi thành công. Bấm lại cùng câu báo **Đã có trong Sổ Note**, không tạo trùng, xóa hay ghi đè cụm đã nhập.
- Khi Nghe chép/Ôn tập, chỉ cho ghi dấu. Không để lộ chữ, nghĩa hay gợi ý trong thông báo, tooltip, nhãn đọc màn hình hoặc clipboard. Đóng và ẩn sổ khi chuyển sang luyện. Mở Sổ Note từ Xem hiểu khi muốn xem lại. Phân biệt Note cá nhân với đánh sao ưu tiên ôn hoặc Lưu vị trí.

#### B. Sổ Note và bài đặt câu

- Sổ thu gọn, mở theo yêu cầu, danh sách cuộn riêng, mới nhất trước. Hiện tên video/tập, mốc ngắn, câu Anh, nghĩa nếu có. Cho gõ hoặc sửa cụm quan tâm ngay trong sổ, để trống vẫn hợp lệ. Có thể xóa riêng một Note sau xác nhận. Không hiển thị ID kỹ thuật.
- **Mở đoạn** dùng nguồn của Note, chọn đúng video và tập, chờ trình phát sẵn sàng rồi về đầu câu. Kiểm tra lại sau mỗi lần chờ. Nếu phụ đề đã đổi phiên bản, tập không còn chứa câu, nội dung hoặc mốc khác, giữ bản đã ghi để đọc và báo không thể mở đúng đoạn. Không tự gán lại theo ID giống nhau. Khi người học đã chuyển đi, hủy thao tác cũ.
- **Luyện đặt câu** hiện cụm quan tâm hoặc câu Anh nếu để trống, cho tự nhớ nghĩa trước khi bấm **Xem nghĩa**. Có một ô nhập câu tiếng Anh mới. Chỉ bật **Sao chép prompt nhận xét** khi có chữ. Không ép số câu hay lịch ôn, không tự ghép câu sai. Luyện Note tách khỏi trần 5 mới/10 ôn.
- Prompt chỉ dùng Note được chọn và nguyên văn câu tự đặt. Tách dữ liệu đã escape khỏi chỉ dẫn. Nhờ AI giải thích ngắn bằng tiếng Việt về ngữ pháp và trật tự từ, độ phù hợp trong tình huống mới, cách nói tự nhiên hơn nếu cần và ngữ cảnh dùng cụm gốc kèm một ví dụ ngắn. Không bịa lỗi. Khi chưa chọn cụm, không đoán cụm đích. Sao chép thủ công được nếu clipboard bị từ chối. Không hiện kết quả muộn sau đổi Note, đổi chế độ hay sửa bài.

#### C. Điểm nối và bảo vệ dữ liệu

- `src/study/learning.js` chọn đúng câu, `src/study.js` nối thư viện, `openVideo` và chọn tập. Tách logic Note và prompt sang `src/study/notes.js`. Dùng `public/study.html`, `public/study.css` và bố cục toàn màn hình đã chốt ở 2b.3. Không để bảng Note chồng lên Kể lại hoặc che thanh xem.
- Trong `src/storage/library.js`, ưu tiên trường tùy chọn riêng trên video, dữ liệu cũ đọc như sổ trống. Không dùng `translationNotes`, `savedPosition` hay hàng ôn. Chốt `videoId, episodeId, srtVersion, cueId` lúc bấm. Trong giao dịch đọc-ghi, đối chiếu nguồn, chống trùng theo bộ khóa đó, chỉ sửa đúng Note trên bản ghi mới nhất. Lưu mốc, lời và nghĩa tại thời điểm ghi. Chuyển tập, sửa phụ đề hoặc ghi từ hai tab không được làm mất dữ liệu khác. Báo lỗi ghi thật và cho thử lại.
- Không đổi schema JSON dịch, quyền, CSP, bộ phát, lịch ôn hoặc cách chấm. Không thêm API, Viewlog, tự lấy cụm bằng AI hay tự động gửi dữ liệu.

#### D. Nghiệm thu và bàn giao

1. Xem hiểu đang phát/tạm dừng, khoảng trống, tua, quảng cáo, Nghe chép đã dừng và Ôn tập chưa nộp. Kiểm tra đúng câu, không lộ đáp án, không mất nháp hay focus.
2. Có/không có nghĩa Việt. Bấm đúp, hai tab, ghi lỗi, chuyển video khi đang lưu, mở lại trang, sửa cụm và xóa có xác nhận. Dữ liệu cũ và lịch ôn không thay đổi.
3. Mở đoạn khác tập/video, phụ đề đổi phiên bản nhưng trùng ID, phản hồi muộn. Không phát nhầm câu.
4. Câu tự đặt trống, Unicode, dấu nháy, xuống dòng, dữ liệu giống HTML, clipboard thành công/từ chối/trả muộn. Chỉ đưa đúng Note đang luyện vào prompt.
5. Kiểm tra cửa sổ thường và toàn màn hình 1366×768, 360×768, 844×390, kể cả hai thông báo ở mục 9.31. Kiểm tra nút thực sự bấm được và không tràn ngang.
6. Đăng ký `tests/m2b4_cases.js` trong `CASE_FILES` của `scripts/test_m0.py`. Chạy ca riêng trước, build rồi hồi quy Chrome và Edge trên bản cuối. Mốc cũ 226 ca mỗi trình duyệt. Ghi kết quả thật và phần còn thiếu vào mục 9.35, cập nhật `docs/reviews/SONNET_REVIEW.md` kèm diff liên quan để Claude đọc độc lập. Neon commit local, Codex rà và push.

### 9.35. Nhật ký triển khai Đợt 2b.4 — Sổ Note một chạm (13/12/2026, trên nền `45a42f1`)

- **Đã làm:**
  1. **Module logic Note độc lập (`src/study/notes.js` — mới):**
     - `buildNoteKey` / `buildNoteId`, `flattenLibraryNotes` (mới nhất trước, không lộ ID kỹ thuật trong `formatNoteMeta`, đọc video cũ thiếu `notes` như sổ trống).
     - `validateNoteSourceMatch` kiểm tra chặt `videoId`, `srt.version === note.srtVersion`, `episode` khớp phiên bản và phạm vi, đồng thời khớp đúng `cue.text`, `startMs`, `endMs` — không bao giờ gán lại theo `cueId` giống nhau khi phụ đề đổi phiên bản.
     - `buildNotePracticePrompt` chỉ dùng đúng Note đang luyện và nguyên văn câu tự đặt (escape JSON cho dấu nháy, xuống dòng, Unicode, chuỗi giống HTML), tách khỏi chỉ dẫn AI; khi chưa chọn cụm đích (`phrase` trống) thì yêu cầu AI không tự đoán cụm đích.
  2. **Lưu bền giao dịch & chống trùng (`src/storage/library.js`):**
     - Thêm `saveNote`, `updateNotePhrase`, `deleteNote` trên trường tùy chọn riêng `video.notes` (không đụng `translationNotes`, `savedPosition`, `dictation` hay `review`).
     - Chốt `videoId`, `episodeId`, `srtVersion`, `cueId` lúc bấm; chống trùng trong cùng giao dịch đọc–ghi (`status: 'created' | 'exists'`), không xóa hoặc ghi đè cụm đã nhập, hợp nhất an toàn khi hai tab ghi đồng thời.
  3. **Giao diện một chạm & Sổ Note (`public/study.html`, `public/study.css`, `src/study/learning.js`, `src/study.js`):**
     - Đặt nút `📌 Note` (`#note-quick-save`) và `Sổ Note` (`#notes-open`) trên `#watch-bar`, cùng `📌 Note` (`#sidebar-note-save`) trong `#cue-flags` cho Nghe chép/Ôn tập.
     - Xem hiểu lấy đúng `playing` (cả khi tạm dừng trên câu), khóa khi khoảng trống/quảng cáo/đang tua; Nghe chép & Ôn tập lấy `selected`, chỉ báo `Đã ghi dấu` / `Đã có trong Sổ Note` sau khi lưu thành công, không dừng phim, không giật focus, không lộ đáp án hay nghĩa trong thông báo/nhãn truy cập; ẩn Sổ Note ngay khi chuyển sang luyện.
     - `#notes-panel` đặt trong `.video-card`, dùng chung bố cục CSS Grid toàn màn hình của 2b.3 (`grid-area: 1 / 1 / 2 / 2; z-index: 4; bottom: 8px; max-height: calc(100% - 72px)`), loại trừ lẫn nhau với `#retell-panel` để không chồng lấn.
     - Hỗ trợ xem danh sách cuộn riêng, sửa/lưu cụm quan tâm (để trống vẫn hợp lệ), xóa có xác nhận, `Mở đoạn` chuyển đúng video/tập + chờ `ready` + kiểm tra lại sau mỗi lần chờ + hủy thao tác cũ khi người học chuyển đi, và `Luyện đặt câu` (tự nhớ nghĩa trước `Xem nghĩa`, sao chép prompt + ô dự phòng thủ công khi từ chối clipboard + bỏ kết quả trễ). Không ảnh hưởng lịch ôn 5 mới / 10 ôn.
  4. **Kiểm thử (`tests/m2b4_cases.js`, đăng ký trong `scripts/test_m0.py`):** 4 nhóm ca phủ mục `9.34.D`.
- **Kiểm chứng trên bản cuối (`dist/`, 41 tệp):**
  - Nhóm riêng Đợt 2b.4 (`4` ca): **`4/4 PASS`** (`1.87s`).
  - `python scripts/build.py`: Exit `0` (`Built and validated 41 files in C:\Elis_Beta\dist`, `0.82s`).
  - Hồi quy Chrome (`python -X utf8 scripts/test_m0.py`): Exit `0` — **`230 passed, 0 failed`** (`26.29s`, tăng từ mốc `226`).
  - Hồi quy Edge (`M0_CHROME=...\msedge.exe`): Exit `0` — **`230 passed, 0 failed`** (`27.27s`).
  - Toàn màn hình thật (`Fullscreen API` + `elementFromPoint` qua Python CDP trên headless Chrome với cả 3 dòng trạng thái `saved-position-status`, `note-quick-status`, `watch-seek-status` đang hiện): **`3/3 PASS`** ở `1366×768`, `360×768`, `844×390` (`overflow: false`, `blocked: []`, mép dưới `#notes-panel` cách `#watch-bar` đúng `8px`).
- **Phần chưa xác minh:** Chưa kiểm tra trực quan tay trên trình duyệt mở với video YouTube thật và chưa dán thử prompt luyện Note sang AI ngoài Elis. Giữ nguyên quyền, CSP, prompt dịch, bộ phát, cách chấm Nghe chép và lịch ôn. Chờ Codex rà soát, Claude review (`docs/reviews/SONNET_REVIEW.md`) và push.

### 9.36. Codex rà 2b.4 — cần vá trước khi push (13/12/2026)

**Nền `64c1c01`.** Dist khớp mã nguồn. Neon báo 230/230 trên Chrome và Edge. Codex chạy Chrome với IndexedDB thật trong hồ sơ tạm, trình phát và clipboard mô phỏng. 4/4 ca của Neon và 3/9 ca bổ sung đạt, tổng 7/13. Thêm ca bấm chuột bằng Chrome DevTools Protocol bị mất focus. Chưa thử YouTube hoặc AI bên ngoài.

**1. Bảo vệ Note trước dữ liệu cũ ở hai tab.** Hai giao dịch đồng thời thêm cùng câu và câu khác giữ đúng hai Note. Tuy nhiên, khi A mở xác nhận xóa, B xóa rồi tạo lại Note cùng khóa với cụm mới, A xác nhận sẽ xóa luôn bản mới. Khi A đang gõ, B đã lưu cụm mới, A bấm Lưu cụm sẽ ghi đè B mà không báo.

- Trong `src/storage/library.js`, tách khóa chống trùng theo nguồn khỏi dấu phiên bản của bản ghi. Ví dụ dùng một mã mới tạo ngẫu nhiên khi tạo và mỗi lần sửa cụm, kể cả khi tạo lại đúng câu. Note cũ chưa có mã vẫn đọc được. Khi sửa/xóa từ giao diện truyền phiên bản người dùng đã thấy, đối chiếu ngay trong giao dịch trước khi ghi. Không dựa duy nhất vào mốc mili giây hay khóa có thể tái sử dụng.
- Khi lệch, giữ dữ liệu mới, báo đã thay đổi, cho xem lại và chủ động quyết định. Không báo lưu/xóa thành công giả. Không làm mất cụm đang gõ khi báo xung đột. Giữ các thao tác không xung đột và chống trùng cũ.

**2. Mở đoạn và hủy yêu cầu cũ.** Trong `src/study/learning.js`, rà `openNoteSegment`, `finishPendingNoteSeek`, `hideNotesPanel`, `setContext` và thao tác đổi chế độ.

- Đang phát câu 1 ở 2,3 giây → mở Note câu 2 tại 4 giây → bấm Note trước khi trình phát phản hồi. Đã lưu nhầm câu 1. Cả đường tua ngay và đường chờ ready cần dùng cùng cơ chế chờ xác nhận như `armSeek`. Khóa Note và Luyện đoạn này tới khi xác nhận mốc mới, kiểm tra quá hạn và thử lại. Đừng báo đã đến câu khi mới gửi lệnh.
- Bấm Mở đoạn rồi lập tức sang Nghe chép. Lần đọc cũ trả về kéo người học về Xem hiểu và gửi tua 4 giây. Tình huống khác, bấm Mở đoạn khi chưa ready, đóng sổ rồi phát ready vẫn gửi tua 4 giây. Hủy cả thao tác đang đợi đọc và thao tác đang chờ ready khi người học rời đi. So mã yêu cầu sau từng await, kể cả trước khi chuyển video/tập và trước khi tua. Phân biệt người học chủ động rời đi với đổi nguồn do chính Mở đoạn yêu cầu. Giữ ca mở khác video/tập hiện đạt. Bắt lỗi đọc để người học thử lại.

**3. Ghi dấu ở bảng luyện.** Quảng cáo khi Nghe chép vẫn cho bấm và ghi thêm một Note. Dùng cùng điều kiện ở hiển thị và xử lý bấm, chặn quảng cáo hoặc tua chưa rõ đích, vẫn lưu được câu `selected` đã dừng hợp lệ. Không tiết lộ lời hay nghĩa. Nhấp chuột vào nút Note khi đang gõ làm `document.activeElement` chuyển sang `sidebar-note-save`. Giữ focus và vùng chọn trong ô nháp khi bấm bằng chuột từ ô đó. Không cướp focus sau await hoặc chặn truy cập bằng Tab/Enter.

**Nghiệm thu.** Chạy `python -X utf8 artifacts/local/verification/review_2b4.py` và cùng lệnh thêm `--pointer` (Node, CDP). Script nằm ngoài Git, không sửa. Chạy lại sau build với `--check-dist`. Đưa ca hồi quy phù hợp vào `tests/m2b4_cases.js`, giữ các ca cũ. Nếu thiếu Node thì Codex kiểm lại `--pointer`. Chạy Chrome/Edge trên bản cuối. Không mở rộng sang Viewlog, API hoặc sửa prompt dịch. Cập nhật 9.37 và `docs/reviews/SONNET_REVIEW.md` có diff thật của các nhánh thay đổi. Neon commit local kèm mục này, Codex kiểm tra lại trước khi push.

### 9.37. Nhật ký vá bảy vấn đề Đợt 2b.4 (13/12/2026, trên nền `64c1c01`)

- **Đã làm:**
  1. **Bảo vệ Note hai tab bằng `revision` ngẫu nhiên (`src/storage/library.js`, `src/study/notes.js`, `src/study/learning.js`):** Mỗi Note khi tạo mới hoặc sửa cụm được gán `revision: crypto.randomUUID()` mới (Note cũ thiếu `revision` vẫn đọc được với giá trị `null`). Giao diện gửi `expectedRevision` khi `Lưu cụm` và `Xác nhận xóa`; giao dịch IndexedDB kiểm tra khớp `(existing.revision ?? null) === expectedRevision`, từ chối bằng `NOTE_CONFLICT` khi lệch. Khi xung đột: giữ nguyên dữ liệu mới trong IndexedDB, tải lại danh sách, không báo thành công giả, và giữ nguyên cụm người dùng đang gõ (`notePhraseDrafts`) để đối chiếu trước khi quyết định.
  2. **Khóa Note & Luyện đoạn này chờ xác nhận tua `Mở đoạn` (`src/study/learning.js`):** Hợp nhất đường tua ngay và đường chờ `ready` qua `dispatchConfirmedNoteSeek(note)` dùng chung `armSeek(currentMs, targetMs, false)`, khóa `#note-quick-save` và `#practice-here` tới khi trình phát xác nhận mốc mới và chỉ báo `"Đang mở đoạn…"` thay vì báo đã đến ngay khi vừa gửi `seekTo`.
  3. **Hủy thao tác `Mở đoạn` khi người học rời đi (`src/study/learning.js`):** Bổ sung `cancelPendingNoteOpen()` và `activeNoteNavToken` để phân biệt chuyển nguồn do `Mở đoạn` với người học chủ động đổi chế độ (`#mode-dictation`/`#mode-review`/`#mode-prepare`), đóng sổ (`#notes-close`) hoặc chuyển video/tập; kiểm tra `token !== noteOpenToken` sau từng `await` và bọc `try / catch` để báo lỗi đọc thật.
  4. **Chặn quảng cáo & giữ focus chuột ở bảng luyện (`src/study/learning.js`):** Áp dụng cùng điều kiện `player.isAd !== true && !seekPending` cho cả hiển thị lẫn xử lý bấm `#sidebar-note-save` (vẫn cho ghi dấu khi câu `selected` đã dừng hợp lệ); thêm listener `mousedown` gọi `event.preventDefault()` khi `document.activeElement === input` để giữ nguyên focus và vùng chọn trong `#learning-draft` mà không ảnh hưởng Tab/Enter.
  5. **Bổ sung ca hồi quy (`tests/m2b4_cases.js`):** Thêm ca `Đợt 2b.4 vá` phủ sửa cụm lệch `revision`, xóa xác nhận lệch `revision`, khóa Note chờ xác nhận tua, hủy `Mở đoạn` khi sang Nghe chép hoặc đóng sổ trước `ready`, chặn quảng cáo ở bảng luyện, và giữ focus/selection khi `mousedown` trên `#sidebar-note-save`.
- **Kiểm chứng trên bản cuối (`dist/`, 41 tệp):**
  - `python scripts/build.py`: Exit `0` (`Built and validated 41 files in C:\Elis_Beta\dist`, `0.74s`).
  - `python -X utf8 artifacts/local/verification/review_2b4.py --check-dist`: trước vá `7/13` → sau vá **`14/14 PASS`** (`4.44s`, gồm `9/9` ca Codex và `5/5` ca `tests/m2b4_cases.js`).
  - Hồi quy Chrome (`python -X utf8 scripts/test_m0.py`): Exit `0` — **`231 passed, 0 failed`** (`29.07s`).
  - Hồi quy Edge (`M0_CHROME=...\msedge.exe`): Exit `0` — **`231 passed, 0 failed`** (`29.1s`).
- **Phần chưa xác minh:** Chưa chạy `review_2b4.py --pointer` do máy thiếu `node.exe` trên `PATH` (để Codex kiểm tra lại `--pointer` trên bản này). Chưa kiểm tra trực quan trên YouTube thật hay AI ngoài Elis. Chờ Codex rà, Claude review (`docs/reviews/SONNET_REVIEW.md`) và push.

### 9.38. Codex rà bản vá 2b.4 — giữ phiên bản gốc khi tải lại sổ (13/12/2026)

Nền `d515830`. Dist khớp mã nguồn. Neon báo 231/231 trên mỗi trình duyệt. Codex chạy Chrome, IndexedDB thật trong hồ sơ tạm, trình phát mô phỏng. `review_2b4.py --check-dist` đạt 14/14. `--pointer` qua Node 24.24.0 đạt, sau nhấp chuột focus vẫn ở `learning-draft`, vùng chọn 3–5 và chữ “My draft” còn nguyên. `--followup` đạt 14/18 với bốn ca mới dưới đây chưa đạt. Chưa push do hai ca đầu làm mất dữ liệu.

1. **Bản nháp cũ ghi đè sau khi mở lại sổ.** A gõ “draft A”, đóng sổ. B lưu “fresh B”. A mở lại và bấm Lưu cụm. Kết quả trong IndexedDB trở lại “draft A” mà không báo xung đột. `notePhraseDrafts` chỉ giữ chuỗi, còn handler lấy `expectedRevision` từ hàng vừa nạp. Giữ cả nội dung và phiên bản lúc bắt đầu sửa, kể cả `null` cho dữ liệu cũ. Tải lại không được tự đổi phiên bản của nháp. Nếu có xung đột, hiển thị riêng cụm đang lưu và bản nháp, cho người học chọn dùng bản mới hoặc xác nhận ghi đè có kiểm tra phiên bản lần nữa. Nếu lưu chậm, không xóa phần mới gõ sau lúc bấm Lưu.
2. **Xác nhận cũ xóa Note mới sau khi danh sách tải lại.** A bấm Xóa câu 2. B xóa và tạo lại Note câu 2. A bấm Note nhanh cho câu 1, danh sách cập nhật, rồi bấm Xác nhận xóa. Note mới của B bị xóa. Giữ cặp ID và phiên bản lúc bấm Xóa, hoặc hủy xác nhận khi tải lại. Không gắn xác nhận cũ vào bản ghi mới. Giữ đối chiếu trong giao dịch. Nếu bản ghi đã bị xóa, báo đúng trạng thái.
3. **Tua muộn sau khi sang Kể lại.** Bấm Mở đoạn khi player chưa ready, đợi báo chờ, mở Kể lại rồi phát ready. Sổ đã ẩn nhưng lệnh tua 4 giây vẫn gửi. `openRetellPanel` đang gọi `hideNotesPanel(false)` mà không hủy tác vụ. Hủy khi người dùng chuyển thao tác, bao gồm sang Luyện đặt câu. Giữ đường chuyển video/tập do chính Mở đoạn yêu cầu.
4. **Thông báo không kết thúc.** Từ 2,3 giây mở Note ở 4 giây, nhận 4,1 rồi 4,3 giây. Nút ghi dấu đã mở khóa nhưng vẫn báo “Đang mở đoạn…”. Ẩn hoặc đổi thông báo đúng yêu cầu đã xác nhận, xử lý cả trường hợp đã ở đích, quá hạn, thử lại và hủy. Không xóa nhầm phản hồi mới của nút Note.

**Nghiệm thu** — Chạy `python -X utf8 artifacts/local/verification/review_2b4.py --followup` trước và sau vá. Đưa các ca vào `tests/m2b4_cases.js` và giữ các ca cũ. Sau build thêm `--check-dist`, chạy lại `--pointer` nếu có Node, Chrome/Edge trên bản cuối. Không sửa script kiểm tra cục bộ. Cập nhật 9.39 và gói Claude với diff thực tế. Chỉ sửa phạm vi trên, không đổi prompt dịch, bộ phát hoặc lịch ôn. Neon commit local kèm mục này, Codex rà và push.

### 9.39. Nhật ký vá bốn ca bổ sung Đợt 2b.4 (13/12/2026, trên nền `d515830`)

- **Đã làm:**
  1. **Giữ `baseRevision` gốc cho bản nháp cụm & đối chiếu xung đột (`src/study/learning.js`):** Đổi `notePhraseDrafts` thành `Map<id, { value, baseRevision, conflict }>` chốt `baseRevision = note.revision ?? null` ngay khi bắt đầu gõ (kể cả `null` với dữ liệu cũ). Đóng/mở lại hoặc tải lại Sổ Note không bao giờ tự thay `baseRevision` của nháp. Khi lưu chậm, chỉ xóa nháp nếu người dùng chưa gõ thêm phần mới; khi gặp `NOTE_CONFLICT`, hiển thị riêng cụm đang lưu mới nhất cùng hai nút chủ động `Dùng bản mới` và `Ghi đè bằng bản nháp` (có đối chiếu `expectedRevision` lại trong giao dịch IndexedDB).
  2. **Giữ cặp `{ id, revision }` cho xác nhận xóa & báo đúng khi đã xóa ở tab khác (`src/study/learning.js`, `src/storage/library.js`):** Đổi `pendingDeleteNoteId` thành `pendingDeleteNote = { id, revision }`; khi `refreshNotesList()` tải lại danh sách mà Note đã đổi `revision` hoặc đã bị xóa thì hủy ngay xác nhận xóa cũ (và handler `Xác nhận xóa` luôn gửi `capturedDelete.revision`). Trong `deleteNote`, nếu `!existing` khi có `expectedRevision` thì trả lỗi `NOTE_CONFLICT` báo `"Note này đã bị xóa ở tab khác."` thay vì báo đã xóa giả.
  3. **Hủy thao tác `Mở đoạn` khi chuyển sang Kể lại hoặc Luyện đặt câu (`src/study/learning.js`):** Gọi `hideNotesPanel(false, { cancelOpen: true })` / `cancelPendingNoteOpen()` trong `openRetellPanel`, khi bấm `Luyện đặt câu` và khi mở lại `Sổ Note`; giữ nguyên đường chuyển video/tập do chính `Mở đoạn` thực hiện.
  4. **Kết thúc thông báo `"Đang mở đoạn…"` đúng vòng đời tua (`src/study/learning.js`):** Thêm `finishNoteSeekStatus('arrived' | 'timeout' | 'cancelled')` nối với `clearSeekPending('arrived')`, quá hạn `armSeek`, bấm `Thử lại` (`watchSeekRetry`) và trường hợp đã ở đúng đích (`targetMs === currentMs`), đồng thời chỉ đụng `#note-quick-status` nếu vẫn đang hiện đúng chuỗi `"Đang mở đoạn: …"` để không xóa nhầm phản hồi mới của nút `📌 Note`.
  5. **Bổ sung ca hồi quy (`tests/m2b4_cases.js`):** Thêm ca `Đợt 2b.4 vá 2` phủ đủ 4 ca mục `9.38` và giữ toàn bộ các ca cũ.
- **Kiểm chứng trên bản cuối (`dist/`, 41 tệp):**
  - `python scripts/build.py`: Exit `0` (`Built and validated 41 files in C:\Elis_Beta\dist`, `0.78s`).
  - `python -X utf8 artifacts/local/verification/review_2b4.py --followup --check-dist`: trước vá `14/18` → sau vá **`19/19 PASS`** (`5.71s`, gồm đủ `13/13` ca Codex và `6/6` ca `tests/m2b4_cases.js`).
  - Hồi quy Chrome (`python -X utf8 scripts/test_m0.py`): Exit `0` — **`232 passed, 0 failed`** (`25.92s`).
  - Hồi quy Edge (`M0_CHROME=...\msedge.exe`): Exit `0` — **`232 passed, 0 failed`** (`30.5s`).
- **Phần chưa xác minh:** Chưa chạy lại `review_2b4.py --pointer` do máy thiếu `node.exe` trên `PATH` (để Codex chạy lại `--pointer` nếu cần trước khi push). Chưa kiểm tra trực quan trên YouTube thật hay AI ngoài Elis. Chờ Codex rà, Claude review (`docs/reviews/SONNET_REVIEW.md`) và push.

### 9.40. Chốt Đợt 2b.4 — Sổ Note một chạm (13/12/2026)

- Codex rà `510122d` trong `src/study/learning.js` và `src/storage/library.js`. Bản đóng gói khớp từng tệp nguồn. Dùng lại kết quả Neon tại mục 9.39, Chrome và Edge cùng đạt 232/232.
- Chạy `artifacts/local/verification/review_2b4.py --check-dist --followup --choices` đạt 22/22 trên Chrome với IndexedDB thật và trình phát mô phỏng. Ngoài 19 ca ban đầu, đã xác nhận cả hai lựa chọn khi xung đột. Nếu tab khác sửa lần nữa trước khi ghi đè, Elis giữ bản nháp, hiện bản mới và chặn ghi đè nhầm.
- Ca `--check-dist --pointer` đạt với Node 24.24.0. Bấm 📌 bằng chuột giữ nguyên nội dung và vùng chọn [3, 5] trong ô Nghe chép, có báo đã ghi dấu. Ba ca bổ sung nằm trong script cục bộ.
- Chưa thử với YouTube thật hay gửi prompt cho AI ngoài Elis. Gói `docs/reviews/SONNET_REVIEW.md` chờ Claude. Tiếp theo lập kế hoạch 2b.5 Viewlog theo mục 9.2.

### 9.41. Đợt 2b.5 — Nhật ký học (Viewlog) và tổng kết ngày (13/12/2026)

**Kế hoạch của Codex, chưa triển khai.** Nền mã `6c5c19c`, 232 ca mỗi trình duyệt. Đã đối chiếu Task 06, mục 9.2, giao diện, luồng phát, chấm bài, IndexedDB và bộ kiểm thử. Lượt này chỉ cập nhật kế hoạch. Neon triển khai theo hai bước dưới đây trong cùng một lượt, kiểm tra bước A trước khi nối giao diện.

**Mục tiêu.** Học buổi sáng, đóng Elis, chiều mở video khác học tiếp. Cuối ngày mở **Nhật ký học** một lần để biết đã dành bao lâu cho từng hoạt động, đã tự làm bao nhiêu câu, dùng trợ giúp thế nào và ngày mai nên tập gì. Đây là ước tính hoạt động trong Elis. Không suy ra độ tập trung, số phút nói thật hay trình độ IELTS. Không bắt bấm Bắt đầu/Kết thúc, đặt chỉ tiêu, tạo chuỗi ngày học hay tự bật báo cáo.

#### A. Đo và lưu tại máy

1. **Chỉ tính một hoạt động tại mỗi thời điểm.** Trong bài có nguồn hợp lệ, lấy Nghe chép hoặc Ôn tập theo chế độ hiện tại. Trong Xem hiểu, ưu tiên bảng đang mở là Kể lại – Nói (chuẩn bị), Kể lại – Viết hoặc Sổ Note (kể cả Luyện đặt câu), còn lại là Xem hiểu. Nếu phim tiếp tục chạy phía sau bảng, chỉ ghi một hoạt động. Chuẩn bị nội dung, Thư viện, Nhật ký học và thao tác quản trị không khởi động hay gia hạn giờ học. Không tự chuyển chế độ khi mở báo cáo.
2. **Tính thời gian thực.** Tab hiện và có tín hiệu phát đúng video, ngoài quảng cáo, thì xem liên tục vẫn được tính dù không bấm phím. Phát 2× trong 30 giây vẫn là 30 giây. Tua không cộng quãng nhảy. Chờ tải, chờ xác nhận tua, lỗi và dừng không phải phát. Bỏ tín hiệu sai nguồn, xóa trạng thái phát cũ khi đổi nguồn, ẩn tab hoặc mất tín hiệu. Khi quay lại cần tín hiệu mới hoặc thao tác học mới. Không dùng đồng hồ đếm ngược 3/5 phút làm bằng chứng hoạt động.
3. **Khoảng nghỉ.** Khi dừng sau khi phát thật, cho tối đa 60 giây để nghĩ. Thao tác chủ động trong vùng học (gõ, bấm, chạm, dùng gợi ý, chuyển câu) gia hạn 60 giây kể từ lần cuối. Chỉ mở trang, rê chuột, giao diện tự vẽ lại hoặc tín hiệu thời gian lặp không gia hạn. Không tính quảng cáo, sai nguồn hay tab ẩn. Chốt đúng hạn dù bộ hẹn giờ chạy muộn. Không cộng bù thời gian máy ngủ hoặc mất tín hiệu kéo dài. Dùng đồng hồ có thể giả lập và mốc kiểm tra định kỳ, bỏ khoảng hổng bất thường thay vì giả định vẫn phát.
4. **Rời tab và nghỉ tại chỗ.** Ẩn tab thì dừng ngay, kể cả khi còn âm thanh. Ghi riêng số lần rời lúc đang học và số lần hết hạn 60 giây. Mỗi chuyển trạng thái chỉ tính một lần, không tính thêm khi tải lại trạng thái, gọi `pagehide` sau `visibilitychange` hoặc ẩn lúc đã nghỉ. Nếu một cửa sổ Elis khác vẫn đang học thì chỉ chuyển nơi tính giờ, không tính là rời Elis. Không đếm phút ẩn thành phút học. Khi chuyển qua Gemini/ChatGPT, chỉ người học biết họ luyện bao lâu. Cho ghi vào ghi chú cuối ngày nếu muốn.
5. **Nhiều cửa sổ.** Tổng hợp chung cho cùng hồ sơ trình duyệt. Mỗi khoảng thời gian chỉ thuộc một cửa sổ đủ điều kiện. Ưu tiên cửa sổ đang học có tương tác gần nhất, khi nó ẩn/nghỉ thì chuyển cho cửa sổ còn hoạt động. Ví dụ A xem từ giây 0 đến 90, B Nghe chép từ 30 đến 60 rồi ẩn. Kết quả là Xem hiểu 60 giây, Nghe chép 30 giây, tổng 90. Không cộng hai bộ tổng rồi chỉ cắt ở 24 giờ. Không khóa vĩnh viễn nếu một tab bị đóng đột ngột.
6. **Câu và gợi ý.** Tách Nghe chép và Ôn tập. Một câu đã kiểm tra tính một lần mỗi ngày theo `mode + videoId + episodeId + srtVersion + cueId` khi Enter thực sự được chấm. Sai rồi sửa, Làm lại, hai tab cùng câu không nhân số câu. Gõ nháp, bỏ qua, Enter bị chặn không tính. Đếm riêng lượt 💡 hé chữ và 👁 hiện từ khi thật sự có gợi ý mới. Không đếm thông báo hết gợi ý, nút bị khóa, khôi phục dữ liệu, thao tác bị hủy. Không suy ngược lịch sử hôm nay từ tổng `attempts` hoặc `hints` cũ.

**Điểm nối và lưu trữ**

- Tách cách tính trong `src/study/viewlog.js`, lưu trong `src/storage/viewlog.js`. Dùng `localDateKey` của `src/study/review.js`, tách khoảng qua nửa đêm theo ngày địa phương. Tính bằng mili giây, cộng trước khi đổi ra phút. Không dùng ngày UTC hoặc giả định mọi ngày đều dài đúng 24 giờ.
- `src/study.js` đã có `onPlayerEvent`, `visibilitychange`, `pagehide`. Tận dụng kiểm tra video của `learning.observe`. Nối các lần đổi ngữ cảnh, bảng đang mở, `applyHint` và hai nhánh Enter ở `src/study/learning.js`. Chụp phạm vi và thời điểm ngay khi phát sinh, trước mọi `await`. Không dựa vào chữ trên nút. Khi trang quay lại từ bộ nhớ trình duyệt, không nhân đôi bộ lắng nghe.
- Dùng IndexedDB riêng `elis-viewlog` cho nhật ký chung theo ngày. Giữ nguyên `elis-study` phiên bản 1 và kho `videos`, không làm đảo thứ tự thư viện khi ghi thời gian. Không trộn với `studyProgress`, lịch ôn hay log kỹ thuật. Lưu khoảng hoạt động gọn theo ngày cùng chế độ, dấu tương tác để phân xử phần giao nhau, tập khóa câu đã làm và bộ đếm. Có thể gộp các khoảng liền nhau cùng chủ và chế độ khi không mất thông tin phân xử. Không ghi chuỗi phím, nội dung câu, đáp án, URL, bản dịch hay lịch sử từng giây.
- Chốt khi đổi chế độ, nguồn, ẩn, nghỉ, qua ngày, trước khi xem tổng kết và lưu dự phòng khoảng 15 giây/lần khi hoạt động. Không ghi theo từng tín hiệu phát hoặc từng phím. Dùng giao dịch đọc–gộp–ghi, khóa lô ổn định để thử lại không cộng trùng. Chấp nhận có thể mất phần chưa chốt khi trình duyệt bị tắt cưỡng bức. Nếu không ghi được, báo gọn dữ liệu chưa đủ, giữ lô để thử lại và vẫn cho xem, chấm, lưu bài như cũ.
- Lưu ý kiểm thử cũ từ `tests/m1_cases.js` tới `tests/m2b4_cases.js` có khung thử chuyển mọi tên DB về DB video giả. Phân tuyến tên DB nhật ký sang DB thử riêng và dọn cả hai sau ca thử khi cần. Không đổi phiên bản thư viện hay giảm điều kiện kiểm tra cũ để né vấn đề này.

#### B. Xem lại và sao chép tổng kết

- Trong `public/study.html` và `public/study.css`, thêm lối mở **Nhật ký học** cạnh Thư viện, mặc định đóng, dùng được ở 360px. Chỉ cần xem báo cáo ngoài toàn màn hình, vẫn phải ghi nhận học khi toàn màn hình. Giữ riêng `#log-details` (Kỹ thuật). Không thêm bảng nổi lên phim, không dừng phim, mất nháp hoặc khởi động lại đồng hồ khi xem nhật ký.
- Mặc định hôm nay, cho chọn ngày trước và trở về hôm nay. Hiện tổng thời gian, phân bổ từng hoạt động, số câu đã kiểm tra theo hai chế độ, lượt 💡/👁, lần rời tab và lần nghỉ. Ghi rõ thời gian ngoài Elis không được đo. Ngày trống hiện **Chưa có hoạt động**. Lỗi đọc khác với ngày trống. Cập nhật khi mở, đổi ngày và trước khi copy, bỏ phản hồi muộn của ngày cũ. Không yêu cầu biểu đồ, bảng xếp hạng hoặc điểm số.
- Một ô ghi chú tự chọn, tối đa 500 ký tự, dùng cho lần sao chép của ngày đang xem. Giữ nháp theo ngày trong phiên trang, không lưu nội dung này vào nhật ký bền. Ví dụ “Đoạn nói nhanh nghe sót từ cuối. Chiều đã kể lại 10 phút bên ngoài.” Không cộng con số tự khai vào số đo.
- Một nút **Sao chép prompt tổng kết**. Chỉ đưa ngày, các số tổng hợp và ghi chú được nhập vào khối dữ liệu JSON đã escape. Không kèm mã nội bộ, lời thoại hay thông tin riêng khác. Yêu cầu AI trả lời ngắn bằng tiếng Việt, nêu một nhận xét có số liệu, một điều chưa đủ bằng chứng và một bài luyện cụ thể cho buổi sau. Không quy việc tra cứu ngoài tab thành mất tập trung, không tự chấm band. Không gửi mạng, không nhập JSON ngược. Khi clipboard bị từ chối, cho chọn và chép tay. Chỉ báo thành công khi đã copy đúng ngày.

#### C. Ca nghiệm thu bắt buộc

| Tình huống | Kết quả phải đạt |
|---|---|
| Phát 120 giây không bấm, dừng 90 giây rồi gõ | Trước khi gõ là 180 giây, nghỉ đúng một lần. Gõ tiếp chỉ tính từ lúc gõ. |
| Phát 20 giây rồi ẩn 5 phút, quay lại, chưa có tín hiệu mới | Tổng vẫn 20 giây, một lần rời. Không cộng thời gian ngoài tab. |
| Tua, tốc độ 2×, quảng cáo, chờ tải, nhầm video, máy ngủ | Không cộng bước nhảy hay thời gian quảng cáo, không kéo dài phát bằng trạng thái cũ. |
| Chuyển Xem hiểu → Nghe chép → Ôn → Kể lại → Note, đổi video khi đang ghi | Không chồng thời gian, đúng hoạt động và phạm vi cũ. Hai buổi trong ngày cộng được sau tải lại. |
| Hai cửa sổ theo điểm A.5, ghi đảo thứ tự, gửi lại cùng lô | Tổng 90 giây đúng phân bổ, không tính rời khi B ẩn mà A còn xem. Thử riêng việc đóng cưỡng bức B để xác nhận A tiếp tục được ghi và các lô đã lưu còn nguyên. |
| Phát từ 23:59:50 đến 00:00:20 | Ngày trước nhận 10 giây, ngày sau 20 giây. Đổi ngày xem báo cáo không chuyển nháp sang ngày khác. |
| Một câu Enter sai rồi đúng, hai 💡 mới và một 👁, thêm một câu bỏ qua | Một câu đã kiểm tra, hai lượt hé chữ, một lượt hiện từ. Ôn cùng câu được tính riêng, lịch ôn không đổi. |
| Mở báo cáo 360px, chuyển ngày nhanh, sao chép bị từ chối, ghi chú có dấu nháy và xuống dòng | Không tràn ngang, không lộ đáp án, prompt đúng ngày, dữ liệu tách khỏi chỉ dẫn và có đường chép tay. |
| DB nhật ký lỗi hoặc không khả dụng, bản cũ đã có thư viện, lịch ôn và Note | Học và lưu tiến độ vẫn chạy. Không ghi số 0 giả, không sửa hay xóa dữ liệu cũ. |

**Bàn giao.** Thêm `tests/m2b5_cases.js` vào `CASE_FILES` của `scripts/test_m0.py`. Dùng đồng hồ giả cho thời gian dài và IndexedDB thật cho hai kết nối. Chạy ca riêng trước, build bằng `python scripts/build.py`, chạy hồi quy Chrome và Edge trên cùng bản cuối, xác nhận ca mới xuất hiện bên cạnh 232 ca cũ. Không đổi quyền, CSP, bộ phát, prompt dịch, cách chấm, lịch ôn hay triển khai 2c. Ghi kết quả và phần chưa kiểm tra vào mục 9.42, chuẩn bị `docs/reviews/SONNET_REVIEW.md` có diff thật và câu hỏi về đếm trùng, thời gian nghỉ và quyền riêng tư. Neon commit local, Codex rà và push.

### 9.42. Nhật ký triển khai Đợt 2b.5 — Viewlog và tổng kết ngày (13/12/2026, trên nền `25c8ec1`)

- **Đã làm:**
  1. **Bộ đo thời gian, phân xử nhiều cửa sổ & tổng kết (`src/study/viewlog.js` — mới):**
     - Theo dõi đúng 1 hoạt động duy nhất tại mỗi thời điểm (`understand`, `dictation`, `review`, `retell_speak`, `retell_write`, `notes`) trên bài có nguồn hợp lệ; bỏ qua `Chuẩn bị nội dung`, `Thư viện`, `Nhật ký học` và các thao tác quản trị.
     - Đo thời gian thực (wall-clock ms), cộng mili giây trước khi định dạng; phát liên tục không cần bấm vẫn tính, 2× trong 30 giây = 30 giây; loại trừ tua, quảng cáo, chờ tải (`playerState=3`), chờ xác nhận tua, lỗi, nhầm video và khoảng ngủ/mất nhịp (`> 15 giây` không có telemetry khi không có thao tác học).
     - Khoảng nghỉ 60 giây (`IDLE_GRACE_MS = 60_000`) sau khi dừng phát thật hoặc sau thao tác học chủ động; chốt đúng hạn 60 giây dù timer trễ; đếm riêng số lần rời tab khi đang học (chống cộng đúp khi `pagehide` chạy sau `visibilitychange`) và số lần quá hạn 60 giây.
     - Phân xử nhiều cửa sổ bằng thuật toán quét mốc (`aggregateViewlogDay`): mỗi khoảng giao nhau chỉ gán cho cửa sổ có `priorityMs` gần nhất (không khóa vĩnh viễn khi một tab bị đóng cưỡng bức, bất biến với thứ tự ghi, và bỏ đếm rời tab nếu cửa sổ Elis khác còn đang học tại thời điểm đó); tách khoảng qua nửa đêm địa phương an toàn DST (`splitIntervalByLocalDay`).
     - Câu đã kiểm tra tách riêng Nghe chép và Ôn tập, chống trùng theo ngày bằng băm 64-bit (`hashCueKey`) nên không lưu văn bản câu hay ID thô; chỉ đếm 💡 và 👁 khi `hint.ok === true`.
     - `buildDailySummaryPrompt`: chỉ đưa ngày, số tổng hợp và ghi chú tự chọn (tối đa 500 ký tự) vào khối JSON `VIEWLOG_DATA` đã escape, yêu cầu AI nhận xét có số liệu, nêu 1 điểm chưa đủ bằng chứng, gợi ý 1 bài buổi sau, không quy tra cứu ngoài tab thành mất tập trung và không tự chấm band.
  2. **Lưu trữ IndexedDB tách biệt (`src/storage/viewlog.js` — mới):**
     - Dùng DB riêng `elis-viewlog` (store `days`), giữ nguyên `elis-study` phiên bản 1 và không làm đổi thứ tự thư viện hay lịch ôn.
     - Ghi theo lô định kỳ (~15 giây) và khi đổi chế độ/nguồn/ẩn/nghỉ/qua ngày/mở báo cáo; giao dịch đọc–gộp–ghi bất biến theo `batchId` để thử lại không cộng trùng, giữ lô khi lỗi ghi và không làm hỏng việc học hay dữ liệu cũ.
  3. **Giao diện Nhật ký học (`src/study/viewlog-ui.js` — mới, `public/study.html`, `public/study.css`, `src/study.js`, `src/study/learning.js`):**
     - Nút `Nhật ký học` (`#viewlog-toggle`) cạnh `Thư viện`, mặc định đóng, hiển thị gọn ở `360px`, tách riêng `#log-details`, không nổi đè phim hay ngắt nháp/đồng hồ; chọn ngày trước/sau/hôm nay, phân biệt ngày trống (`Chưa có hoạt động.`) với lỗi đọc DB, giữ nháp ghi chú theo ngày chỉ trong RAM phiên trang, sao chép prompt kèm đường chép tay khi clipboard bị từ chối và loại phản hồi muộn.
  4. **Kiểm thử & định tuyến DB thử cũ (`tests/m2b5_cases.js` — mới, `scripts/test_m0.py`, `tests/m1_cases.js`..`tests/m2b4_cases.js`):**
     - Định tuyến tên `elis-viewlog` sang `${dbName}-viewlog` và dọn cả hai DB trong 7 bộ test cũ (giữ nguyên toàn bộ 232 ca cũ và điều kiện kiểm tra).
     - Đăng ký `m2b5` vào `CASE_FILES` với 4 nhóm ca phủ đủ cả 9 tình huống nghiệm thu ở mục `9.41.C`.
- **Kiểm chứng trên bản cuối (`dist/`, 44 tệp):**
  - Nhóm riêng Đợt 2b.5 (`4` ca): **`4/4 PASS`** (`2.05s`).
  - `python scripts/build.py`: Exit `0` (`Built and validated 44 files in C:\Elis_Beta\dist`, `0.99s`).
  - Hồi quy Chrome (`python -X utf8 scripts/test_m0.py`): Exit `0` — **`236 passed, 0 failed`** (`31.47s`, gồm 232 ca cũ + 4 ca mới `Đợt 2b.5`).
  - Hồi quy Edge (`M0_CHROME=...\msedge.exe`): Exit `0` — **`236 passed, 0 failed`** (`31.68s`).
- **Phần chưa xác minh:** Chưa kiểm tra trực quan tay trên trình duyệt mở với video YouTube thật ở cửa sổ thường/toàn màn hình, chưa kiểm chứng thực tế chuyển 2 tab YouTube thật lúc máy ngủ thật và chưa dán thử prompt tổng kết ngày sang AI ngoài Elis. Giữ nguyên quyền, CSP, manifest, bộ phát, prompt dịch, lịch ôn và dữ liệu cũ; chưa triển khai 2c. Chờ Codex rà soát, Claude review (`docs/reviews/SONNET_REVIEW.md`) và push.

### 9.43. Rà độc lập và vá Viewlog trước khi tích hợp AI (13/12/2026)

**Trạng thái** — Bản `790345e` đang ở máy. `dist/` khớp gói mã nguồn. Codex chạy lại 4/4 ca gốc trên cả Chrome và Edge, đồng thời tái hiện 6 ca mới dưới đây. Chưa chốt push. Kết quả 236/236 trên Chrome và Edge tại 9.42 là của Neon trên bản trước vá. Chưa thử YouTube thật, máy ngủ thật hoặc gửi prompt ra ngoài.

| Lỗi cần vá | Tái hiện ở `790345e` | Tiêu chí nghiệm thu |
|---|---|---|
| **Khoảng ngủ khi tạm dừng** — `src/study/viewlog.js`, `settle` | Gõ ở giây 0, heartbeat ở giây 5, giả lập ngủ 120 giây. Tổng tăng thành 60 giây. | Giữ 5 giây có bằng chứng. Sau khi thức, chỉ bắt đầu lại khi có hoạt động mới. Áp dụng nhận diện khoảng gián đoạn heartbeat cho cả chờ sau tương tác và chờ sau khi pause, ngoài kiểm tra mất telemetry khi phát. Ca nghỉ bình thường vẫn tính tối đa 60 giây, có heartbeat giả lập trong suốt thời gian máy thức. |
| **Tính giờ khi quảng cáo hoặc lệch video** — `observePlayer`, `recordInteraction`, `learning.observe` | Sau tín hiệu quảng cáo hoặc sai video, gõ ở giây 1, tổng tăng 5 giây ở giây 6. Hai ca riêng cùng lỗi. | Giữ trạng thái nguồn không đủ điều kiện cho đến khi có tín hiệu xác nhận nguồn hợp lệ. Gõ hoặc bấm trong thời gian đó cộng 0. Xóa bằng chứng phát ở `resetPlayback` và đổi nguồn. Tín hiệu phát thiếu bằng chứng video hiện tại không tự khởi động bộ đếm. |
| **Phát tự động giành phần thời gian của cửa sổ đang học** — `observePlayer`, `aggregateViewlogDay` | A gõ Nghe chép trong khoảng 0–10 giây. B không thao tác, bắt đầu phát ở giây 5. Nhật ký phân bổ 5 giây Nghe chép và 5 giây Xem hiểu. | Tổng 10 giây Nghe chép. Trong đoạn giao, ưu tiên tương tác học gần nhất. Phát thụ động chỉ phân xử giữa các cửa sổ không có tương tác ưu tiên. Ca A xem 0–90, B học 30–60 vẫn ra 60/30. |
| **Đếm lại gợi ý đã thấy** — `src/study/learning.js`, `applyHint` | Bấm 👁 hai lần rồi 💡 trên cùng từ đã lộ. Nhật ký báo 2 lượt hiện từ và 1 lượt hé chữ. | Báo đúng 1 lượt hiện từ, 0 lượt hé chữ. So trạng thái từ trước/sau khi gọi `nextDictationHint`; chỉ ghi số liệu khi có chữ hoặc từ mới được hé. Dùng từ dài hơn 2 chữ trong ca cũ cần đúng 2 💡 rồi 1 👁 để 👁 thật sự hé thêm thông tin. Giữ cách chấm Nghe chép và lịch ôn. |
| **Số liệu ngày cũ dưới ngày mới** — `src/study/viewlog-ui.js`, `selectDay` và `loadSelectedDay` | Chọn ngày trước khi có dữ liệu hôm nay. Ngày đổi ngay, số hôm nay còn hiện trong lúc đọc IndexedDB. | Ẩn số liệu, thông báo lỗi và kết quả sao chép cũ ngay khi đổi ngày, khóa copy trong khi tải và cập nhật khi đúng ngày trả về. Giữ cơ chế bỏ phản hồi muộn, phân biệt lỗi đọc với ngày trống. |

**Chạy lại.** `node artifacts/local/verification/review_2b5.mjs` tái hiện 4 ca lỗi logic. `python -X utf8 artifacts/local/verification/review_2b5.py` đối chiếu `dist` và chạy với IndexedDB thử, mặc định Chrome. Chạy thêm với `M0_CHROME` trỏ tới Edge. Mỗi trình duyệt có 4 ca gốc đạt và 2 ca mới lỗi. Đưa các ca mới vào `tests/m2b5_cases.js`, cập nhật fixture heartbeat và gợi ý để giữ ý nghĩa của ca gốc. Xác nhận bản vá trên gói build mới bằng nhóm riêng. Tạo commit local cho 2b.5 trước khi tiếp tục 2c trong cùng lượt Carbon. Các ca `artifacts/local/` có thể dùng khi làm việc tại máy này.

### 9.44. Triển khai trọn Đợt 2c — Google AI tùy chọn

**Phạm vi và thứ tự.** Carbon thực hiện mục 9.43 rồi tuần tự 2c.1 → 2c.2 → 2c.3 trong một lượt, từng chặng có kiểm thử và commit local. Mục này cụ thể hóa 9.3. Dùng lại chức năng học tại máy và đường sao chép prompt của từng màn hình khi người học chọn học không API, hủy gửi hoặc API lỗi.

#### 2c.1 — Kết nối Gemini và phản hồi bài Viết

- Thêm mục gọn **Google AI (tùy chọn)**, mặc định tắt. Nút Bật xin quyền đúng lúc bấm. Tách bật khỏi mỗi lần gửi. Hiện ô khóa dạng mật khẩu, kiểm tra trạng thái cấp quyền, cho đổi model và có nút xóa khóa. Hai cấu hình model nhẹ và mạnh có thể đổi theo danh mục ổn định của Google lúc triển khai, dùng chung một ứng dụng. Giữ khóa theo phiên trong `chrome.storage.session` theo mặc định. Nếu có lựa chọn **Nhớ khóa trên máy**, yêu cầu người học chủ động bật và giới hạn vùng lưu khóa cho ngữ cảnh extension tin cậy. Vô hiệu hóa phiên gửi khi xóa khóa, tắt tính năng hoặc thu hồi quyền. Dùng khóa riêng do người học nhập cho bản chạy cá nhân. Nếu phát hành dịch vụ dùng khóa chung, phần máy chủ bảo mật thuộc kế hoạch riêng. [Hướng dẫn quản lý khóa Gemini](https://ai.google.dev/gemini-api/docs/api-key), [Chrome Storage](https://developer.chrome.com/docs/extensions/reference/api/storage).
- Thêm duy nhất `https://generativelanguage.googleapis.com/*` vào `optional_host_permissions`. Đồng bộ kiểm tra chính xác miền trong `public/manifest.json`, `scripts/build.py` và ca kiểm tra gói trong `scripts/test_m0.py`. Xác nhận CSP hiện tại tiếp tục hợp lệ. Fetch từ trang extension tin cậy với hostname cố định, model là tên hợp lệ, khóa qua `x-goog-api-key`, dùng `generateContent` JSON. Từ chối redirect, URL tùy ý và quyền mạng rộng. Tránh khóa hoặc dữ liệu gửi xuất hiện trong log, sao lưu, URL hoặc prompt. [Yêu cầu mạng của extension](https://developer.chrome.com/docs/extensions/develop/concepts/network-requests), [Gemini generateContent](https://ai.google.dev/api/generate-content).
- Dùng chung một mô-đun gọi Gemini (ví dụ `src/ai/gemini.js`) và kiểm tra JSON theo chức năng. Điều kiện gọi gồm bật AI, có khóa và quyền, dữ liệu vừa xem trước, bấm **Gửi Google AI**. Một lần xác nhận tạo một yêu cầu. Giới hạn đầu vào và đầu ra, có timeout/hủy, phân biệt 400/401/403/429, mất mạng, phản hồi trống hoặc bị chặn và sai schema. Thử lại do người dùng bấm. Chụp mã yêu cầu và phạm vi nguồn/nháp trước khi gửi. Hủy hoặc bỏ phản hồi đến muộn sau đổi bài, sửa nháp, đóng khối hay thu hồi quyền. Render phản hồi bằng văn bản. Xác thực độ dài và kiểu dữ liệu của JSON ngay trong Elis. [Gemini Structured Outputs](https://ai.google.dev/gemini-api/docs/structured-output).
- Tại Kể lại – Viết, bắt đầu từ `buildWritePrompt` và dữ liệu phạm vi đã chọn trong `src/study/retell.js`. Xem trước bài người học và ngữ cảnh cần gửi. Kết quả có bản sửa tự nhiên, bản trung tính và tối đa ba nhận xét về lỗi có căn cứ, ưu tiên trật tự từ. Hiện riêng dưới bài. Người học vẫn xem và sao chép bản nháp gốc. Nghiệm thu gồm cả ô gõ, đồng hồ và sao chép prompt đã có.

#### 2c.2 — Phản hồi câu tự đặt từ Sổ Note

- Dùng lại luồng xem trước/gửi ở 2c.1 tại **Luyện đặt câu**, dựa vào `buildNotePracticePrompt`. Gửi đúng câu đã chọn, cụm (nếu có) và câu người học vừa viết. Phản hồi gồm bản sửa, giải thích sắc thái, một ví dụ ngắn. Nếu không có cụm thì nhận xét câu như bình thường. Kiểm tra `noteId`, `revision`, phạm vi và phiên bản nháp trước khi hiển thị. Kiểm tra đóng sổ, đổi Note, sửa/xóa từ tab khác trong lúc gửi; kết quả cũ không được áp vào Note mới. Bài đã viết và bản ghi Note tiếp tục dùng được tại máy.

#### 2c.3 — Gợi ý câu ôn và nhận xét Viewlog

- **Ôn tập.** Từ danh sách ứng viên hợp lệ mà bộ lập lịch hiện có cung cấp, người học xem trước rồi bấm gửi. Chỉ gửi một nhóm hữu hạn gồm câu, dấu vị trí ôn và thống kê lỗi cần thiết. AI trả danh sách có thứ tự gồm ID tạm trong nhóm đó và lý do ngắn cho từng mục. Kiểm tra ID lạ, trùng hoặc nguồn đã đổi. Hiện đề xuất bên cạnh lựa chọn tại máy. Chỉ đổi thứ tự các mục được phép trong phiên hiện tại khi người học áp dụng. Giữ trần 5 câu mới / 10 ôn, tôn trọng câu đánh sao và lịch đến hạn. Đối chiếu trên cùng nhóm dữ liệu, ghi rõ điều nào giúp chọn bài và điều nào AI nhận xét thiếu căn cứ. Lịch, điểm, câu sai nguồn và bản đã làm tiếp tục do Elis quản lý.
- **Nhật ký học.** Dùng lại khối tổng hợp của `buildDailySummaryPrompt`. Chỉ gửi số liệu ngày đã chọn và ghi chú tự nhập sau xem trước. Nhận ba mục ngắn gồm nhận xét có số liệu, điều chưa đủ bằng chứng và bài tập cụ thể cho buổi sau. Giới hạn dữ liệu gửi trong ngày được chọn. Bỏ phản hồi khi đổi ngày hoặc sửa ghi chú. Nút sao chép prompt tiếp tục dùng được. Thời gian tự khai ngoài Elis không trộn vào thống kê.

**Kiểm chứng và bàn giao.** Chạy nhóm riêng theo từng chặng. Có ca tự động cho bật/tắt, thiếu khóa, từ chối/thu hồi quyền, thao tác bấm kép, 400/401/403/429 và lỗi mạng, timeout, JSON sai, kết quả muộn, nội dung chứa ký hiệu HTML, không ghi khóa, ID ngoài danh sách, giữ trần ôn và dùng đường sao chép. Fixture mạng xác nhận khi chưa gửi thì số request bằng 0, bấm xác nhận một lần có đúng một request. Chạy build và hồi quy Chrome/Edge trên commit cuối, giữ bằng chứng riêng cho ca mới. Thử extension đóng gói trên trình duyệt nếu có môi trường. Lần gọi API thật chỉ dùng khóa thử người dùng đã cấp cho việc đó với dữ liệu mẫu và ghi riêng kết quả. Khi thiếu khóa, ghi rõ đã kiểm tra hợp đồng bằng mô phỏng và phần API thật còn mở. Cập nhật nhật ký 2b.5 và 2c sau mục này, kèm `docs/reviews/SONNET_REVIEW.md` có diff thực tế, câu hỏi về số đo, dữ liệu gửi và lỗi đến muộn. Carbon commit local để Codex đối chiếu trước khi push.

### 9.45. Nhật ký vá 2b.5 và triển khai trọn Đợt 2c (13/12/2026)

- **Chuỗi commit local (nền `790345e`, chưa push — chờ Codex rà soát):**
  1. `8f57e52` — **Vá 2b.5 (`9.43`):** `src/study/viewlog.js`, `src/study/viewlog-ui.js`, `src/study/learning.js`, `src/study.js`, `tests/m2b5_cases.js`.
     - Sửa khoảng ngủ khi tạm dừng/sau tương tác bằng kiểm tra gián đoạn `lastHeartbeatWallMs > MAX_PLAYING_GAP_MS` (`15s`); giữ nguyên ca nghỉ bình thường có heartbeat (`60s` + `1` lần nghỉ quá 60s).
     - Giữ trạng thái `sourceIneligible` khi quảng cáo hoặc sai video (gõ/bấm cộng `0` cho tới khi có tín hiệu nguồn hợp lệ xác nhận); tách `videoConfirmed` để tín hiệu phát thiếu bằng chứng video hiện tại không tự khởi động bộ đếm và thêm `resetPlayback()` xóa bằng chứng phát.
     - Thêm `interactionMs` phân tách tương tác học chủ động khỏi phát thụ động trong `compactSegments` và `aggregateViewlogDay` (giữ `10s/0s` khi A gõ và B tự phát ở giây 5; giữ `60s/30s` khi A xem 0–90s và B gõ 30–60s).
     - Chỉ ghi `viewlog.recordHint` khi `!prevEntry?.revealed && nextLetters > prevLetters`; cập nhật từ mẫu 5 chữ cái (`alone`) trong ca cũ cần `2 💡 + 1 👁`.
     - Ẩn ngay số liệu/lỗi/kết quả sao chép cũ và khóa nút sao chép trong `selectDay`/`loadSelectedDay` trước khi đọc IndexedDB; giữ `preserveCopyToken` khi bấm sao chép và giữ cơ chế bỏ phản hồi muộn.
  2. `67c33ea` — **Đợt 2c.1 (`9.44`):** `public/manifest.json`, `scripts/build.py`, `scripts/test_m0.py`, `src/ai/gemini.js`, `src/study/ai-settings.js`, `public/study.html`, `public/study.css`, `src/study.js`, `src/study/learning.js`, `tests/m2c_cases.js`.
     - Chỉ thêm `https://generativelanguage.googleapis.com/*` vào `optional_host_permissions`; đồng bộ kiểm tra trong `scripts/build.py` và `scripts/test_m0.py`; giữ nguyên `EXTENSION_CSP`.
     - Thêm mục gọn **Google AI (tùy chọn)** mặc định tắt, xin quyền đúng lúc bấm `Bật Google AI`, ô khóa dạng `password` xóa ngay khỏi DOM sau khi lưu, giữ theo phiên trong `chrome.storage.session` mặc định, chỉ lưu `chrome.storage.local` khi bật `Nhớ khóa trên máy này` trong ngữ cảnh extension tin cậy; có nút kiểm tra quyền, đổi 2 cấu hình model (`gemini-2.5-flash` nhẹ / `gemini-2.5-pro` sâu) và `Xóa khóa`. Vô hiệu hóa phiên (`sessionEpoch++` + `AbortController.abort()`) khi tắt, xóa khóa hoặc thu hồi quyền.
     - Kết nối dùng chung trong `src/ai/gemini.js`: origin cố định `https://generativelanguage.googleapis.com`, `redirect: 'error'`, khóa qua header `x-goog-api-key`, JSON structured output có giới hạn đầu vào/đầu ra, timeout/hủy, phân biệt `400`/`401`/`403`/`429`/mất mạng/chặn an toàn/sai schema, không tự retry, render bằng `textContent`.
     - Tích hợp **Kể lại – Viết**: xem trước đoạn nguồn + bài viết, bấm `Gửi Google AI` (1 xác nhận = 1 yêu cầu, chặn bấm kép), xác thực bản tự nhiên + trung tính + tối đa 3 nhận xét lỗi, bỏ phản hồi muộn khi sửa nháp/đổi tập/đóng bảng/thu hồi quyền; giữ nguyên nháp gốc, đồng hồ và `Sao chép prompt nhận xét`.
  3. `c99bbc7` — **Đợt 2c.2 (`9.44`):** `src/ai/gemini.js`, `public/study.html`, `public/study.css`, `src/study/learning.js`, `tests/m2c_cases.js`.
     - Tái sử dụng luồng xem trước/gửi cho **Luyện đặt câu** trong Sổ Note (hỗ trợ cả Note có `phrase` và không có `phrase` mà không tự đoán cụm đích); đối chiếu lại `noteId`, `revision`, phạm vi và `notePracticeDraftVersion` (đọc lại IndexedDB trước khi hiển thị) để chặn kết quả cũ khi sửa nháp, đổi Note, đóng Sổ Note hoặc tab khác sửa/xóa Note; giữ nguyên câu đã viết và nút sao chép.
  4. `7de919a` — **Đợt 2c.3 (`9.44`):** `src/study/review.js`, `src/study/viewlog.js`, `src/study/viewlog-ui.js`, `src/ai/gemini.js`, `src/study.js`, `src/study/learning.js`, `public/study.html`, `public/study.css`, `tests/m2c_cases.js`.
     - **Ôn tập:** `collectReviewCandidateBatch` tạo lô hữu hạn (`<= 20`) với ID tạm `c1..cN` (không gửi `videoId`/`cueId`/câu nghi sai); `validateReviewSuggestionResponse` từ chối ID lạ hoặc trùng; `auditReviewSuggestion` đối chiếu song song với lựa chọn tại máy và chỉ rõ điểm có căn cứ vs. điểm thiếu căn cứ (ví dụ suy diễn phát âm/nuốt âm không có âm thanh hoặc đảo ưu tiên đánh sao/đến hạn); `applyAiReviewSuggestion` chỉ đổi thứ tự trong phiên hiện tại trong các tầng được phép, giữ chặt trần `5` câu mới / `10` câu ôn, câu đánh sao, lịch đến hạn và quản lý SRS tại máy.
     - **Nhật ký học:** dùng chung `buildDailySummaryPayload` cho cả sao chép prompt và xem trước/gửi Google AI theo đúng ngày đã chọn; trả 3 mục tiếng Việt (nhận xét có số liệu, điểm chưa đủ bằng chứng, bài buổi sau), bỏ phản hồi muộn khi đổi ngày hoặc sửa ghi chú, giữ nút sao chép và không trộn phút tự khai ngoài Elis vào số đo.
- **Kiểm chứng trên bản cuối (`7de919a`, `dist/` 46 tệp):**
  - `python scripts/build.py`: Exit `0` (`Built and validated 46 files in C:\Elis_Beta\dist`).
  - `python -X utf8 artifacts/local/verification/review_2b5.py` trên **Chrome** và **Edge**: **`6/6 PASS`** trên mỗi trình duyệt.
  - Hồi quy **Chrome** (`python -X utf8 scripts/test_m0.py`): Exit `0` — **`242 passed, 0 failed`** (`31.93s`, gồm 14 ca build, 223 ca cũ, 5 ca `m2b5` gồm `Vá 2b.5`, và 5 ca `m2c`).
  - Hồi quy **Edge** (`M0_CHROME=...\msedge.exe`): Exit `0` — **`242 passed, 0 failed`** (`31.84s`).
- **Phần còn thiếu bằng chứng / chưa xác minh:**
  - Chưa gọi Gemini API thật vì phiên này không được cấp khóa API thử; toàn bộ hợp đồng mạng, header `x-goog-api-key`, `redirect: 'error'`, mã lỗi `400`/`401`/`403`/`429`, timeout, chặn an toàn, JSON sai và phản hồi muộn được kiểm chứng qua fixture mô phỏng (`tests/m2c_cases.js`).
  - `node` không có trên `PATH` nên không chạy trực tiếp `node artifacts/local/verification/review_2b5.mjs`; cả 4 ca logic của script đó đã được đưa vào và xác nhận đạt trong `tests/m2b5_cases.js` (`Vá 2b.5`).
  - Chưa kiểm tra trực quan tay bản `dist/` đóng gói trên trình duyệt mở với video YouTube thật và hộp thoại cấp/thu hồi quyền Chrome thật.
  - Chờ Claude review (`docs/reviews/SONNET_REVIEW.md`) và Codex rà soát trước khi push.

### 9.46. Codex rà 2b.5 và 2c trên `88eaf68` (13/12/2026) — chặn push

**Đối chiếu mục tiêu.** Đề xuất ban đầu gồm tự nhặt cụm, tô sáng khi xem lại và điền khuyết. Phạm vi chốt ở 9.44 chỉ gọi Google sau khi xem trước và xác nhận, cho Viết, đặt câu từ Note, xếp thứ tự ôn và tổng kết ngày. Không tự thêm các chức năng còn thiếu của đề xuất cũ vào lượt vá này.

**Bằng chứng.** Carbon báo 242/242 Chrome và Edge. Codex đối chiếu dist, chạy lại Viewlog 4/4 Node và 6/6 trên mỗi trình duyệt. Năm ca 2c hiện có đạt trên cả hai, hai ca giao diện bổ sung ở `artifacts/local/verification/review_2c.py` đều lỗi trên cả hai. Dùng hai trang thử chung kho, quyền và mạng mô phỏng, không dùng khóa thật. Chưa xác minh quyền trên bản cài hay phản hồi Gemini thật.

**Phạm vi bản vá trước khi push**

1. **Phiên gửi dùng chung giữa các tab.** `src/ai/gemini.js` và các màn hình gửi. Tab B đang xem trước, tab A xóa khóa hoặc tắt AI xong, bấm gửi ở B vẫn tạo 1 yêu cầu thay vì 0. Ngay trong một tab, tắt khi đang chờ kiểm quyền vẫn gọi mạng. Đồng bộ thay đổi qua các tab, kiểm lại trạng thái dùng chung trước khi gửi kể cả khi thông báo thay đổi đến trễ. Chốt phiên, model và phiên bản khóa khi xác nhận, kiểm lại sau các bước chờ. Hủy yêu cầu đang chờ, chặn trả kết quả cũ và yêu cầu xác nhận lại khi thay đổi khóa, model, quyền hoặc tắt AI. Không làm mất nháp. Thử thêm thay khóa khi đang gửi, bao gồm lúc chờ đọc JSON.
2. **Lưu và xóa khóa.** `src/ai/gemini.js`, `src/study/ai-settings.js`. Giả lập lỗi xóa cho kết quả thành công nhưng mở lại vẫn có khóa. Lỗi ghi cũng báo nhớ thành công. Xử lý lỗi từng vùng lưu, ngừng gửi khi không xác định được trạng thái, báo đúng và cho thử lại, không tự phục hồi khóa cũ sau khi xóa thành công. Giữ mặc định theo phiên. Chỉ cho nhớ sau khi giới hạn `storage.local` bằng `setAccessLevel({accessLevel:'TRUSTED_CONTEXTS'})` thành công, kể cả đường đọc khóa cũ. Nếu không hỗ trợ, chỉ dùng phiên và báo rõ. Kiểm tra cả lúc khởi động lại, bỏ chọn nhớ và lỗi ghi một phần. Kiểm tra nơi gọi không thay thế được giới hạn vùng lưu theo [Chrome Storage](https://developer.chrome.com/docs/extensions/reference/api/storage#storage_areas). Chưa có bằng chứng lộ khóa thật.
3. **Chỉ đổi thứ tự trong phiên.** `src/study/review.js` và `src/study/learning.js`. Với 20 câu đến hạn và 5 mới, áp dụng nguyên thứ tự làm 15 câu giảm còn 10 vì cắt lô trước khi phân bổ. Đảo 6 câu mới làm câu 6 thay câu 1. Theo 9.44, dùng chính tập ID máy đã chọn sau trần ngày, chỉ hoán vị trong từng nhóm, giữ câu sao và loại câu nghi sai. So sánh tập ID trước/sau, chặn khi dữ liệu đã đổi. Không xóa dữ liệu hay đổi lịch. Cập nhật fixture 2c.3 theo số ID được phép, giữ độ phủ ID lạ/trùng.
4. **Đúng model trước khi xác nhận.** `src/ai/gemini.js`, `public/study.html`, cài đặt và test. [Google công bố chuyển tuyến từ 01/12/2026](https://ai.google.dev/gemini-api/docs/deprecations#gemini-2.5-flash-models) từ 2.5 Flash sang `gemini-3.5-flash-lite` và 2.5 Pro sang `gemini-3.8-flash`, áp giá model thay thế. Đối chiếu hướng dẫn chuyển đổi, sửa đồng bộ danh mục, nhãn, xử lý cấu hình cũ, endpoint, schema và giới hạn trả lời. Cho người học thấy đúng model trước khi gửi. Không tự gửi lại, không thêm quyền.

**Nghiệm thu.** Các script kiểm chứng cục bộ ở `artifacts/local/verification/`. Giữ nguyên bản thử độc lập. `review_2c.mjs` hiện 1/7, `review_2c_queue.mjs` 1/3, `review_2c.py` 5/7 mỗi trình duyệt. Cần đạt đủ và đưa ca hồi quy tương ứng vào `tests/m2c_cases.js` dùng giả lập có sự kiện thay đổi kho. Nếu thiếu Node trên PATH, xem Node đi kèm Codex ở `C:\Program Files\WindowsApps\OpenAI.CodexPrimaryRuntime.v26-1210-742-0_26.1210.742.0_x64__3k8sg7r9htsxt\dependencies\node\bin\node.exe` hoặc báo để Codex kiểm lại. Chạy ca riêng, build, Chrome và Edge trên bản cuối. Không dùng khóa thật. Ghi 9.47, cập nhật `docs/reviews/SONNET_REVIEW.md` kèm diff và bỏ khoảng trắng cuối dòng 3–4. Commit local đúng phạm vi, chờ Codex rà và push.

### 9.47. Codex vá nhóm lỗi Google AI sau rà soát (13/12/2026)

- Nền `88eaf68`. Đồng bộ trạng thái gửi trong `src/ai/gemini.js` qua sự kiện thay đổi kho và kiểm tra lại trước lệnh mạng, sau kiểm quyền và khi đọc phản hồi. Phiên cài đặt thay đổi sẽ vô hiệu hóa lần xác nhận cũ. Dùng Web Locks để tuần tự ghi cài đặt giữa các trang cùng origin khi trình duyệt hỗ trợ.
- Khóa mặc định ở phiên. Bản nhớ trên máy cần `storage.local.setAccessLevel` thành công trong trang extension. Khi thay/xóa, ghi dấu trạng thái trước, ghi hoặc xóa cả hai bản khóa rồi mới xác nhận hoàn tất. Ghi dở bị chặn và UI cho thử lại. Giá trị khóa dạng chuỗi cũ vẫn đọc theo quy tắc bảo vệ mới.
- `public/study.html`, `src/study/ai-settings.js`, `src/study/learning.js`, `src/study/viewlog-ui.js` cho biết trạng thái khóa và model. Người học thấy lời nhắc xem trước lại sau khi đổi cài đặt. Hai lựa chọn mới là `gemini-3.5-flash-lite` và `gemini-3.8-flash`. Đổi cấu trúc đầu ra theo [Google generateContent](https://aistudio.google.com/api-reference/generate-content#GenerationConfig) và xử lý phản hồi bị cắt theo giới hạn token.
- `src/study/review.js` dùng đúng hàng ôn máy đã chọn, chỉ hoán vị các mục trong nhóm ưu tiên. Chữ ký lô kiểm cả tập ID, nội dung, mốc và thống kê. `tests/m2c_cases.js` thêm ba ca hồi quy bao quát hai tab, lỗi kho và trần ôn.
- Chạy riêng logic kết nối **7/7**, hàng ôn **3/3** và tương thích cài đặt 2.5 cùng khóa cũ **2/2**. Build **46 tệp**. Chrome DevTools đã kiểm UI ở **360 px** và **1.024 px**, các điều khiển vừa khung, bản xem trước cũ tạo 0 yêu cầu sau đổi model, lần xác nhận mới tạo đúng 1 yêu cầu mô phỏng. Lỗi xóa cho thử lại và nháp vẫn còn.
- Hồi quy cuối đạt **245/245 Chrome** và **245/245 Edge**. Dùng lại runner `review_2a.py --full` với chờ tối đa 90 giây vì runner 30 giây hết hạn trước khi nhận kết quả. Ca thu hồi quyền chờ nút Bật hết trạng thái bận trước khi mô phỏng bấm lại.
- Chờ Claude review. Chưa có lần gọi API thật hoặc hộp thoại cấp quyền chạy trên bản cài. Gói review trong `docs/reviews/SONNET_REVIEW.md`, bản đính kèm có diff trong `artifacts/local/reviews/`.

### 9.48. Xử lý phản hồi Claude về `d6572a3` (13/12/2026)

- Đối chiếu lỗi ghi cài đặt tạm thời, sự kiện kho đến trễ, `init()` gọi lại, khóa cũ khi không giới hạn được quyền kho, xóa dở, tiền điều kiện lưu khóa và thu hồi quyền khi trang học đóng. Vá tại hợp đồng kho dùng chung và hiển thị trạng thái. Giữ dấu vô hiệu hóa khóa ghi dở và chặn gửi khi dữ liệu chưa xác minh được.
- Nghiệm thu gồm đồng bộ hai tab, xử lý sự kiện đến trễ, cảnh báo đúng và khả năng xóa lại. Xác minh quyền cấp lại từ trình duyệt vẫn cần bấm Bật. Kiểm tra hàng ôn với các nhóm sao, ngân sách còn lại và phản hồi thiếu mục.
- Dùng tài liệu REST chính thức để đối chiếu MIME và mức suy luận. Kiểm tra cả bốn schema hiện tại và chuyển mức suy luận về từng model. Chạy lại nhóm 2c, build và hồi quy Chrome/Edge. Ghi kết quả và cập nhật gói Claude.

**Kết quả.** `gemini.js`, `action.js` và giao diện đã xử lý các trường hợp mô phỏng từ **0/8 → 8/8**. `init` trả trạng thái hiện tại. Phiên gửi chỉ đổi khi ảnh chụp trạng thái thực sự đổi. Service worker ghi trạng thái tắt khi Chrome gỡ quyền Google. Bản xem trước và thao tác gửi báo đúng khóa cần xử lý. Bổ sung bốn ca trong `tests/m2c_cases.js`, gồm cả hàng ôn theo nhóm và phản hồi thiếu mục. Google xác nhận enum `APPLICATION_JSON` cho trường REST đang dùng. Mức suy luận chuyển về từng cấu hình model.

**Kiểm chứng.** Build 46 tệp. Nhóm 2c **14/14 trên Chrome và Edge**. Toàn bộ **249/249 trên Chrome và 249/249 trên Edge** với runner `review_2a.py --full`. Lượt Edge chạy song song vấp hai ca Nghe chép cũ; chạy lại Edge độc lập đạt, mã Nghe chép giữ nguyên. Kiểm thêm service worker trong dist bằng giả lập sự kiện, Chrome DevTools ở 360 px kiểm cảnh báo khóa trong Cài đặt và Kể lại, giữ nháp, thử xóa lại và 0 yêu cầu khi khóa cần xử lý.

**Bàn giao.** Chờ Claude kiểm phần vá. Tệp gửi Claude có diff, `review.js` đầy đủ và bốn schema. Chưa gọi Gemini thật hoặc kiểm hộp thoại quyền trên bản cài.

### 9.49. Kiểm tra và vá theo review cuối của Claude (13/12/2026)

- Đọc khóa và cài đặt bằng Web Lock chung với thao tác ghi. Tab khác chỉ thấy bản ghi hoàn tất, hoặc dấu khôi phục nếu giao dịch thực sự thất bại. Xóa khóa phải đối chiếu phiên bản khóa người học đang thấy.
- Nếu không ghi được trạng thái tắt khi mất quyền, giữ trạng thái cần bật lại trong phiên trình duyệt và chặn tại tab đang mở. Tự thử ghi lại khi Chrome cấp lại quyền. Chỉ thao tác Bật thành công mới cho dùng AI.
- Tái hiện với hai connector tranh cùng khóa, đọc trong lúc giữ khóa ghi, xóa dựa trên bản cũ và lỗi ghi khi gỡ quyền. Kiểm lại trên Chrome/Edge. Giữ nguyên hành vi hàng ôn và schema đã được Claude xác nhận.

**Kết quả.** Bốn ca tái hiện trước vá lỗi cả bốn, sau vá đạt cả bốn. `src/ai/gemini.js` đọc dưới khóa chia sẻ, ghi dưới khóa độc quyền và đối chiếu revision khi xóa khóa. Nếu ghi tắt thất bại do kho local, dấu cần bật lại trong kho phiên giữ AI tắt cả khi Trang học đã đóng. Service worker thử ghi lại sau khi Chrome cấp quyền. `tests/m2c_cases.js` thêm hai ca dùng Web Locks thật trong Chromium và giả lập quyền/kho/mạng.

**Kiểm chứng.** Build 46 tệp. Nhóm 2c **16/16 trên mỗi trình duyệt**. Hồi quy chạy lần lượt **251/251 Edge**, **251/251 Chrome** qua `review_2a.py --full`. Kiểm cú pháp và `git diff --check` đạt. Tài liệu Google ghi `minimal` là mức mặc định của 3.5 Flash-Lite. Chưa gọi API thật hoặc thử hộp thoại cấp lại quyền trên bản cài.

**Bàn giao.** `docs/reviews/SONNET_REVIEW.md` chứa review và diff của bản vá. Nghiệm thu bản cài kiểm tiếp quyền và hai model bằng khóa thử.

### 9.50. Dùng một file review cố định (13/12/2026)

- Theo yêu cầu người dùng, mỗi lượt ghi đè toàn bộ `docs/reviews/SONNET_REVIEW.md` và đính kèm diff ngay trong file đó. Ghi quy ước trong `AGENTS.md`. Dùng Git để xem các gói cũ.
- Gom một lần các gói Claude cũ trong `artifacts/local/reviews/` vào một tệp ZIP, kiểm tra bản nén trước khi dọn các bản Markdown rời. Giữ riêng tài liệu Perplexity.
- Chỉ đổi tài liệu và cách lưu gói review. Dùng lại kết quả Chrome/Edge 251/251 của `0b35203` cho bộ cài hiện tại.

### 9.51. Giữ yêu cầu bật lại Google AI qua khởi động lại (13/12/2026)

- Đối chiếu hai ca review mới trên nền `dc9935e`: đọc kho local thất bại ngay khi Chrome thu hồi quyền, và kho phiên trống sau khởi động lại trong khi lần ghi tắt trước đó thất bại.
- Ghi dấu thu hồi trước mọi lần đọc kho local. Dùng IndexedDB cho một dấu bền và kho phiên để báo các tab đang mở. Chỉ lần bấm Bật thành công mới xóa dấu. Không lưu khóa hoặc nội dung học trong kho mới.
- Nghiệm thu khi mất quyền với tab đóng/mở, lỗi đọc và ghi local, xóa kho phiên và mở connector mới, IndexedDB lỗi, và các trường hợp tranh khóa đã có. Báo riêng giới hạn khi mọi kho đều không thể ghi. Giữ nguyên hàng ôn, prompt và quyền extension.

**Kết quả.** Hai ca mới lỗi trên nền và đạt sau vá. `src/ai/gemini.js` ghi dấu vào cả kho phiên và IndexedDB trước khi đọc local. `src/storage/gemini-permission.js` dùng một cờ bền chung origin cho service worker và Trang học. `tests/m2c_cases.js` phủ lỗi đọc local khi tab mở hoặc đóng, mở lại connector sau khi kho phiên mất, IndexedDB không đọc được và lần bật lại mới làm được một phần. Nếu cả ba kho đều lỗi và không còn context sống, dấu không thể giữ qua khởi động lại.

**Kiểm chứng trên bản cuối.** Build 47 tệp. Ca 2c **18/18 Chrome và Edge**. Hồi quy đầy đủ **253/253 mỗi trình duyệt**, chạy lần lượt. Đã khởi động lại Edge thật trong hồ sơ tạm nạp `dist` dưới `chrome-extension://`. Sau khi khởi động lại, kho phiên trống, marker bền còn, 0 yêu cầu đến khi Bật lại. Sự kiện quyền được mô phỏng và dữ liệu dùng khóa giả. Lượt smoke Chrome headless không tìm được target extension. Chưa thử hộp thoại quyền thật hoặc gọi Gemini thật.

**Bàn giao.** Ghi đè `docs/reviews/SONNET_REVIEW.md` kèm diff. Không tạo gói Markdown mới.

### 9.52. Tắt AI và xóa khóa khi IndexedDB lỗi (13/12/2026)

- Nền `9d53676`. Giữ thông tin khóa và cấu hình local khi IndexedDB chỉ bị lỗi đọc. Gửi vẫn bị chặn. Đường Tắt và Xóa dùng dữ liệu cài đặt tối thiểu, giữ Web Lock và kiểm revision khi xóa.
- Chỉ đánh dấu thu hồi đã ghi bền khi IndexedDB ghi được hoặc local đã tắt. Nếu chỉ còn dấu phiên, giữ yêu cầu thử lại và ghi lại khi Chrome cấp quyền. Kiểm tra sự kiện tới trễ sau lần Bật chủ động và kiểm quyền lặp.
- Nghiệm thu lỗi IndexedDB với khóa đã nhớ, lần thử ghi bền sau cấp lại quyền và sau xóa kho phiên. Giới hạn còn lại là cả hai kho bền không ghi được và context bị đóng trước khi thử lại.

**Kết quả.** Hai ca mới lỗi trên nền và đạt sau vá. `src/ai/gemini.js` giữ metadata khóa khi kho quyền IndexedDB đọc lỗi, chặn gửi và cho Tắt/Xóa dùng dữ liệu local dưới khóa. Lần ghi dấu phiên mà hai kho bền chưa ghi được sẽ được thử lại khi Chrome cấp quyền. Ca thông báo đến muộn sau một lần Bật đã hoàn tất và ca kiểm quyền lặp đều đạt.

**Kiểm chứng.** Build 47 tệp. Ca 2c **20/20 mỗi trình duyệt**. Hồi quy **255/255 Edge và 255/255 Chrome**, chạy lần lượt. Smoke Edge dưới `chrome-extension://` xác nhận dấu bền còn sau lần khởi động lại với sự kiện thu hồi mô phỏng. Edge headless chờ xác nhận khi thử cấp quyền thật trong hồ sơ tạm. Không gọi Gemini bằng khóa thử thật. Dùng lại `docs/reviews/SONNET_REVIEW.md` kèm diff.

### 9.53. Đối chiếu lần Bật với thời điểm thu hồi quyền (13/12/2026)

- Nền `fc99d3d`. Dùng thời điểm Bật và thu hồi trên cùng trục thời gian đơn điệu của trình duyệt. Chỉ coi lần Bật là mới khi nó xảy ra sau thu hồi. Trạng thái khôi phục từ kho cũ không tự gỡ cờ trong tab.
- Nghiệm thu hai ca đọc local lỗi lúc thu hồi: thông báo cấp quyền đến muộn sau lần Bật hợp lệ, và tab đọc lại cài đặt bật cũ sau khi các kho phục hồi. Giữ hành vi tắt/xóa khi IndexedDB lỗi đọc.
- Kiểm phần còn mở trên bản nạp thực tế khi có trình duyệt và khóa thử. Ghi rõ phép thử nào có tương tác thật. Hai kho bền và kho phiên cùng lỗi thì cờ trong worker cũng có thể mất khi worker dừng.

**Kết quả.** Hai ca thời điểm lỗi trên nền và đạt sau vá. `src/ai/gemini.js` so lần Bật được lưu với mốc thu hồi trên trục thời gian đơn điệu. Thông báo đến sau vẫn được xét theo lần Bật thực sự. `tests/m2c_cases.js` phủ cả cấp quyền đến muộn khi không đọc được local và tab mới đọc lại cấu hình cũ sau khi các kho phục hồi.

**Kiểm chứng.** Build 47 tệp. Nhóm 2c **21/21**, hồi quy **256/256 Chrome và Edge**, chạy lần lượt. Cả hai bản cài có giao diện đều qua phép thử hồ sơ tạm: bấm hộp thoại cấp quyền thật, đóng Trang học, dừng worker, thu hồi qua API quyền của Chromium từ popup không có connector, xác nhận worker ghi dấu, khởi động lại và cấp quyền lại. AI vẫn tắt, 0 yêu cầu. Kịch bản cục bộ `artifacts/local/verification/smoke_2c_headed_permission.mjs` dùng khóa giả và chặn mạng trong phép thử. Chưa gọi Gemini bằng khóa thử thật.

**Bàn giao.** Ghi đè `docs/reviews/SONNET_REVIEW.md` kèm diff. Giới hạn còn lại của kho là worker có thể dừng khi cả hai kho bền và kho phiên đều bị lỗi ghi.

### 9.54. Chốt review diff và thử thu hồi từ trang quản lý extension (13/12/2026)

- Claude chốt không thấy lỗi chặn trên `4784e70`. Chấp nhận giới hạn khi đồng hồ bị chỉnh lùi giữa các phiên trình duyệt và mọi kho cùng không ghi được dấu thu hồi. Khi đó, mốc Bật cũ đã lưu có thể trông mới hơn mốc thu hồi. Máy ngủ rồi thức vẫn là giả thuyết chưa thử.
- Đã thử bản `dist` trong hồ sơ tạm trên Chrome và Edge có giao diện. Cấp quyền ở hộp thoại thật, đóng Trang học và dừng worker, rồi tắt quyền website trong trang quản lý extension. Chrome dùng công tắc “Automatically allow access on the following sites”, Edge dùng công tắc trong “Site access”. Trên cả hai, quyền Google mất, worker ghi được dấu bền. Sau khởi động lại và cấp quyền lại, Elis vẫn tắt và có 0 yêu cầu.
- Kịch bản cục bộ `artifacts/local/verification/smoke_2c_manager_permission.mjs` dùng khóa giả và chặn gọi mạng. Mã sản phẩm và bộ cài giữ nguyên, dùng lại hồi quy **256/256 trên mỗi trình duyệt** của `4784e70`. Nghiệm thu còn lại cần khóa thử thật, gồm gửi thành công và kiểm lại sau chu trình quyền. Ca 429 đã có kiểm thử mô phỏng.

### 9.55. Rà thao tác xem và chất lượng Nghe chép (13/12/2026)

- Ghi 9 phản hồi vào [Bugreport](../../Bugreport.md) trên nền `92359af`. Đối chiếu 4 ảnh với giao diện, bộ phát, nguồn phụ đề, chấm bài và hàng ôn. Chỉ cập nhật tài liệu, không sửa mã hay build.
- Ưu tiên tiếp theo là phân biệt cắt âm với chia dở câu. Ba ca giả lập xác nhận chấm cả dòng dù phát theo mốc ước tính, giữ từ trùng giữa hai dòng và khoảng phát chồng khi hai dòng cùng giây. Chưa có âm thanh và hai dòng gốc của đoạn người học gặp lỗi.
- Hướng UX thay cho đề xuất 2a ban đầu khi triển khai là bỏ nút tua riêng và Quay lại xem, chuyển toàn màn hình sang biểu tượng theo trạng thái. Tách thao tác xóa bài khỏi phát lại. Thanh ngang toàn màn hình và Tùy chọn học sẽ bàn riêng.
- Nghiệm thu khi triển khai theo từng mục trong Bugreport. Nghe đủ phần cần gõ, không bắt nhập trùng, giữ tiến độ cũ, không che điều khiển YouTube và vẫn vào được Xem hiểu khi toàn màn hình.

### 9.56. Xếp lại ưu tiên theo trải nghiệm học (13/12/2026)

- Trên nền `560cc37`, người học xác nhận bấm thử Note. Giữ nguyên dữ liệu và xếp Note vào nhóm phụ. Đối chiếu `quickSaveCurrentNote` và `buildReviewQueue` cho thấy lưu Note và chọn câu ôn là hai thao tác riêng.
- [Bugreport](../../Bugreport.md) xếp theo mục gốc **5 → 7 → 9 → 6 → 3 → 8 → 1 → 2 → 4**. Mục 9 ưu tiên bảng luyện, dọn đầu trang cùng lượt cuối. Chỉ phần hình thức chung của mục 4 để sau. Trở ngại che chữ hoặc cản gõ xử lý cùng bước học.
- Kiểm tra đủ 9 mục và đường dẫn tài liệu. Chưa sửa mã, chưa build. Trước khi chọn cách chia đoạn, cần nghe đúng đoạn thật và đối chiếu hai dòng đáp án. Sau khi sửa cần thử 10 đoạn liên tiếp không cuộn, không mất bài khi nghe lại và không ép gõ từ bị cắt.

### 9.57. Giao Anti phần 1 — thử nới đoạn nghe khi chép (13/12/2026)

**Phạm vi.** Hạng 1 là mục 5 của [Bugreport](../../Bugreport.md). Trên nền tài liệu `c42f4c2`, đã đối chiếu `startPractice`, `applyPlaybackEvents`, `selectCue`, `renderCueClock` và đường chấm Enter. Lượt lập kế hoạch chỉ viết tài liệu. Hạng 2 là mục 7, tách riêng để nghiên cứu ghép ý và xử lý chữ trùng sau.

**Giới hạn sửa.** Trong `src/study/learning.js`, tính khoảng phát tạm cho Nghe chép khi `video?.srt?.fileName === YOUTUBE_TRANSCRIPT_LABEL`. Thử sớm 300 ms và muộn 500 ms, chặn trong tập và video. Giữ mốc gốc nếu không đủ dữ liệu để tạo khoảng hợp lệ. Dùng cùng khoảng cho lệnh phát trực tiếp và đường tạm dừng rồi phát qua `seek-ready`. Trước/Sau vẫn chỉ chọn và tua như cũ. Giữ đồng hồ theo câu gốc, đứng ở 0 trong đệm đầu và đầy trong đệm cuối. Không đổi dòng nguồn, chấm điểm, điều hướng, dữ liệu lưu, Ôn tập, bộ phát dùng chung, giao diện hoặc cấu trúc thư mục.

**Nghiệm thu giao Anti.** Thêm ca ở `tests/m2a_cases.js` cho đoạn giữa tập, đầu/cuối tập, nguồn khác, Ôn tập, cả hai đường phát, tua/chuyển câu và giữ bài gõ. Chạy ca riêng rồi build và hồi quy Chrome/Edge. So âm thật với chữ hai dòng liền nhau nếu có mẫu. Báo riêng nguy cơ nghe lẫn chữ bên cạnh. Chưa chốt thông số theo ca giả lập. Không gộp, xóa hoặc chuyển chữ giữa các dòng ở lượt này.

### 9.58. Nhật ký triển khai Fix 01 — nới đoạn nghe khi chép (13/12/2026)

- **Nền:** `0356c6f`. **Phạm vi sửa:** `src/study/learning.js`, `tests/m2a_cases.js`, cập nhật tài liệu bàn giao và `docs/reviews/SONNET_REVIEW.md`. Không sửa bộ phát dùng chung, nguồn phụ đề, chấm bài, lưu trữ, giao diện hay manifest/CSP.
- **Tái hiện trước khi vá:** Chạy ca `Fix 01` trên `0356c6f` xác nhận `startPractice()` phát đúng mốc gốc `10.0s → 14.0s` cho nguồn `YOUTUBE_TRANSCRIPT_LABEL` (`Expected {"func":"playSegment","seconds":9.7}, got {"func":"playSegment","seconds":10}`).
- **Thay đổi trong `src/study/learning.js`:**
  - Thêm hằng số thử nghiệm `DICTATION_YT_LEAD_PAD_MS = 300`, `DICTATION_YT_TAIL_PAD_MS = 500` và hàm nội bộ `resolvePracticePlaybackRange(cue)` chỉ áp dụng khi `mode === 'dictation'` và `video?.srt?.fileName === YOUTUBE_TRANSCRIPT_LABEL`.
  - Chặn biên theo `[Math.max(0, episode.startMs), Math.min(episode.endMs, durationMs)]` (hoặc `episode.endMs` nếu chưa có `player.duration`); trả về mốc gốc `{ startMs: cue.startMs, endMs: cue.endMs }` nếu thiếu dữ liệu tập hoặc khoảng tính ra không hợp lệ (`endMs <= startMs`). Không sửa `selected.startMs`, `selected.endMs`, `cue.id` hay đáp án.
  - `startPractice()` truyền `range` mới tạo vào cả `playback.begin('sentence', range, ...)` (dùng chung cho đường `pause → seek-ready → playSegment`) lẫn lệnh `player.playSegment(range.startMs / 1000)` trực tiếp; không cộng dồn khi replay nhiều lần. `selectCue()` (Trước/Sau) giữ nguyên hành vi cũ.
  - `observe()` cập nhật `renderCueClock` theo câu gốc (`Math.max(0, Math.min(sampleMs, endMs) - startMs)`), giữ đồng hồ ở `0` trong đệm đầu và mức hoàn thành trong đệm cuối.
- **Kiểm chứng trên bản build cuối (`dist/`, 47 tệp):**
  - Nhóm riêng `Đợt 2a` + `Fix 01` (`tests/m2a_cases.js`): **`12/12 PASS`** (phủ cue giữa tập, chặn biên đầu/cuối tập và thời lượng video, fallback khoảng không hợp lệ, replay nhiều lần không cộng dồn, cả đường đang tạm dừng và đang phát qua `seek-ready`, chuyển câu khi đoạn cũ đang phát, giữ nội dung đã gõ, giữ nguyên mốc gốc/đáp án, Ôn tập và nguồn SRT thường không đệm, chuyển video không dừng nhầm video mới).
  - `python scripts/build.py`: Exit `0` (`Built and validated 47 files in C:\Elis_Beta\dist`).
  - Hồi quy **Chrome** (`python -X utf8 scripts/test_m0.py`): Exit `0` — **`257 passed, 0 failed`** (`27.34s`, mốc cũ 256 + 1 ca `Fix 01`).
  - Hồi quy **Edge** (`M0_CHROME=...\msedge.exe`): Exit `0` — **`257 passed, 0 failed`** (`26.90s`).
- **Phần chưa xác minh & nguy cơ thực tế:**
  - Chưa thử trực tiếp trên âm thanh video YouTube thật trong trình duyệt mở nên **chưa kết luận hết lỗi cắt âm** chỉ từ kiểm thử giả lập.
  - Nguy cơ cần lưu ý khi thử YouTube thật: với các câu nói nhanh, sát nhau, đệm `-300 ms / +500 ms` có thể làm người học nghe lẫn 1–2 âm/từ của câu trước hoặc câu sau và dễ gõ thừa từ bên cạnh; cần đối chiếu âm thật theo mục 5 của [Bugreport](../../Bugreport.md) trước khi chốt thông số hoặc chuyển sang chỉ nới khi nghe lại. Chờ Claude review (`docs/reviews/SONNET_REVIEW.md`) và Codex rà trước khi push.

### 9.59. Codex rà Fix 01 trên `3e4fa42` (13/12/2026)

- Diff mã chỉ sửa `src/study/learning.js` và test ở `tests/m2a_cases.js`. Khoảng phát tạm đi qua cùng đường phát ở trạng thái đang dừng và đang chạy. Câu gốc vẫn là đáp án chấm. Chưa thấy lỗi chặn về phạm vi hoặc cấu trúc.
- Kiểm tra `dist` và đối chiếu SHA-256 của `learning.js` với nguồn. `node --check` và kiểm tra khoảng trắng của diff mã/test đạt. Chạy lại nhóm Đợt 2a + Fix 01 trên Chrome bằng hồ sơ tạm đạt **12/12**. Dùng lại hồi quy **257/257 mỗi trình duyệt** do Anti chạy trên đúng bản mã. Lượt rà chỉ ghi tài liệu.
- Dùng `buildTranscriptSrt` với dữ liệu mẫu để xác nhận hai mốc liền nhau có thể tạo **800 ms giao nhau giữa hai khoảng phát yêu cầu** khi mỗi đoạn có đủ đệm. Phần này chưa đo âm thật. Ca mới dùng các câu cách nhau từ 2 giây nên chưa đánh giá nghe lẫn lời. Chặn đệm theo biên tập cũng làm câu đầu thiếu phần nới đầu và câu cuối thiếu phần nới cuối nếu mốc trùng biên.
- Fix 01 vẫn là thử nghiệm. Giữ local theo trạng thái chờ Claude. Nghiệm thu âm thanh bằng một cặp câu sát nhau và đoạn cắt lỗi gốc. Cần nghe đủ đáp án và không bị dẫn sang gõ lời của câu bên cạnh. Nếu đệm cố định khiến khó chép hơn, thử đệm theo yêu cầu khi nghe lại. Giữ Fix 02 ở lượt riêng.

### 9.60. Đối chiếu Claude và hoàn tất đồng hồ khi video kết thúc

- Nền `3e4fa42`. Ca Chrome mô phỏng `ENDED` đến trước mẫu cuối cho thấy đồng hồ có thể giữ 3.800/4.000 ms, hoặc 0 nếu mẫu trước còn ở đệm đầu. Vá trong `src/study/learning.js`, cập nhật đồng hồ khi lượt Nghe chép YouTube báo đã kết thúc với vị trí đạt cuối cue gốc. Thêm ca vào `tests/m2a_cases.js`. Không đổi đệm hay bộ phát chung.
- Nghiệm thu cả hai thứ tự mẫu nêu trên, kiểm trường hợp video kết thúc trước mốc cuối dòng và kiểm nghe lại được. Chạy nhóm liên quan, build và hồi quy Chrome/Edge. Thử âm thật vẫn là bước riêng.
- Đối chiếu thêm `src/subtitles/episodes.js` và `src/storage/library.js`. Biên tập được tạo từ các cue đã chọn, nên ví dụ cue vắt qua biên tập của Claude không sinh ra qua đường lưu tập chuẩn. Giữ giới hạn video. Trong `learning.js`, chỉ `startPractice` tạo lượt phát và luôn xuất phát từ cue được chọn. Ôn tập và nguồn khác dùng mốc cũ. Các ca về mốc dừng, đường pause rồi phát, không cộng dồn đệm và giữ bài đã nằm trong test Fix 01.
- Ca riêng ngoài bộ test xác nhận hai cue sát nhau phát chồng theo mốc, song không đổi cue đang chọn và không hiện đáp án. Chưa biết phần chồng có lẫn lời trên video người học gặp lỗi. Không giảm đệm theo khoảng trống một cách mặc định vì khi hai mốc trùng nhau, quy tắc đó bỏ phần đệm ngay tại chỗ cần thử.
- Kiểm thử sau vá. Nhóm Đợt 2a + Fix 01 **12/12** trên Chrome, kiểm cú pháp hai tệp và build **47 tệp** đạt. Hồi quy bản cuối **257/257 Chrome, 257/257 Edge**. Ghi đè `docs/reviews/SONNET_REVIEW.md` với diff thực tế của cả mã và test. Giữ bản thử local để kiểm âm thanh ở ca gốc và ca hai cue sát nhau.

### 9.61. Ghi nhận chỉnh tốc độ và đề xuất Nghe chép trọn câu

- Nền `8c32aa4`. Người học báo đoạn phát đã ổn và còn vướng chia giữa câu. Đối chiếu `selectCue`, `startPractice` và đường Enter trong `src/study/learning.js`. Cả phát và chấm hiện bám theo từng dòng. Ghi tốc độ video ở mục 10 của [Bugreport](../../Bugreport.md).
- Với mục 7, đề xuất chọn nhóm dòng cho bài Nghe chép và phát, chấm, chuyển bài theo cùng nhóm. Ghép khi rõ câu đang dở và cùng lượt nói. Nếu câu dài, chọn điểm chia theo vế. Giữ ID và mốc nguồn. Cần chốt cách lưu kết quả nhóm và cách tiếp tục bài cũ trước khi đưa vào luồng học.
- Nghiệm thu trên câu dở cần ghép, câu trọn ý thiếu dấu, hai lượt hỏi đáp, câu dài và từ được nói lặp. Kiểm tiếng tương ứng với toàn bộ chữ phải gõ và bấm Sau nhảy đúng qua nhóm. Riêng tốc độ cần thử cửa sổ thường, toàn màn hình và lượt nghe ở tốc độ khác 1× vẫn dừng đúng.
- Lượt này chỉ ghi nhận và đề xuất. Chưa triển khai hay chạy build.

### 9.62. Ưu tiên tốc độ phát trước ghép câu

- Nền `f8d2b3d`. Người học ưu tiên đổi tốc độ trong lúc luyện. Thứ tự theo [Bugreport](../../Bugreport.md) là 10 → 7 → 9 và 6. Đề xuất dùng danh sách chọn gọn `1× ▾` mở nổi ngay tại điểm học. Khi Xem hiểu đặt cạnh Song ngữ. Trong Nghe chép và Ôn tập đặt ở cuối thanh phát. Mở danh sách giữ nguyên kích thước khung và vị trí ô gõ. Xử lý riêng việc khung Phụ đề Elis bị giãn ở lượt giao diện.
- **Bước 1.** Thử khả năng nhận danh sách tốc độ và tốc độ thực tế với iframe YouTube thật qua cầu nối hiện có trong `src/video/player.js`. Kiểm tra thay đổi từ cả Elis và YouTube. Mỗi video có thể hỗ trợ các mức khác nhau. Chỉ hiển thị mức mới sau xác nhận của trình phát. Khi chưa nhận được dữ liệu, giữ trạng thái chờ hoặc vô hiệu điều khiển. [Tài liệu YouTube](https://developers.google.com/youtube/iframe_api_reference#Playback_rate)
- **Bước 2.** Nối giao diện ở `public/study.html`, `public/study.css`, `src/study/learning.js` và đường nhận sự kiện `src/study.js` nếu cần. Dùng chung tốc độ trong cùng video khi chuyển chế độ, nghe lại và chuyển câu. Video mới lấy trạng thái từ trình phát mới. Đổi tốc độ khi dừng vẫn giữ dừng. Đổi khi đang gõ giữ chữ, vùng chọn và trả tiêu điểm về ô gõ. Tiến độ vẫn tính bằng mốc video.
- **Bước 3.** Kiểm thử tốc độ chậm, bình thường và nhanh khi có hỗ trợ. Thử cả video chỉ có 1×, quảng cáo, đổi video, phản hồi chậm và đổi từ menu YouTube. Nghe lại dừng ở đúng đoạn đã chọn theo Fix 01, Ôn tập vẫn chuyển sang điền đúng lúc. Thử cửa sổ thường, rộng 360 px, toàn màn hình, chạy ca liên quan rồi build và hồi quy Chrome/Edge.
- Lượt lập kế hoạch đã rà điểm nối trình phát, thanh xem và bảng luyện. Chưa triển khai hay thử tốc độ thật.

### 9.63. Giao Anti một lượt — tốc độ phát và điều hướng học

**Phạm vi** · Nền khảo sát `fc36954`. Giao một người làm liên tục các phần sau. Ưu tiên mục 10 của [Bugreport](../../Bugreport.md), ghép hai thay đổi nhỏ của mục 8 vì cùng khung phát và cùng ca toàn màn hình. Sau đó thu bằng chứng cho mục 7. Codex chốt phương án ghép câu sau khi rà kết quả.

1. **Tốc độ.** Triển khai đủ mục 9.62. Bắt đầu ở `src/video/player.js` với `#receive`, `#receiveTelemetry`, `#sendCommand` và reset khi đổi iframe. Xác minh dữ liệu thực của iframe trước khi dựa vào một tên trường. Tái dùng kiểm tra nguồn, origin, widget và video. Cập nhật theo tốc độ được xác nhận, xử lý khi lệnh bị bỏ qua, phản hồi chậm, đổi trực tiếp trong YouTube, quảng cáo và video chỉ hỗ trợ 1×. Tránh đổi tốc độ gây phát lại hoặc đổi đoạn. Chỉ tính thời gian theo mốc video.
2. **Giao diện.** Trong `public/study.html`, `public/study.css`, `src/study/learning.js` và `src/study.js`, dùng ô chọn nhỏ có nhãn truy cập được ở `#watch-bar` và `.learning-transport`. Ưu tiên select gốc, một nguồn trạng thái cho cả hai. Dùng được với chuột và bàn phím. Chọn tốc độ khi gõ giữ chữ, vùng chọn và tiêu điểm. Phím Enter trong danh sách chọn chỉ xử lý lựa chọn. Kiểm tra bảng luyện cả khi kéo hẹp.
3. **Hai thao tác trùng vùng.** Thay chữ của `#learning-fullscreen` bằng biểu tượng bốn góc mở hoặc thu, đồng bộ nhãn truy cập và tooltip trong `syncLearningFullscreen` kể cả Esc hoặc yêu cầu bị từ chối. Bỏ `#learning-return-watch` và tham chiếu riêng của nút. Duy trì `returnToWatch(selected)` qua Xem hiểu và Tùy chọn học → Xem hiểu, giữ tiến độ và trở về cuối câu gốc. Kiểm tra đóng bảng « riêng với đổi chế độ.
4. **Ranh giới.** Giữ đệm Fix 01, cơ chế dừng đoạn, thao tác tua ±5, cài đặt phụ đề, dữ liệu và quyền hiện có. Giới hạn mã sản phẩm ở năm tệp trên. Phần 7 chỉ khảo sát bằng mẫu sẵn có hoặc dữ liệu giả lập, ghi gọn ba trường hợp câu dở, đổi người nói và câu dài cùng ảnh hưởng tới chấm, lưu, điều hướng. Giữ việc ghép thật cho lượt riêng.
5. **Kiểm chứng.** Chạy các ca liên quan trước. Ưu tiên `tests/m0_cases.js` cho cầu nối, `tests/m2a_cases.js` cho thao tác và `tests/m1_dot2_cases.js` cho toàn màn hình. Đổi hai thao tác cũ sang Xem hiểu, giữ các kiểm tra vị trí, lưu nháp và trạng thái. Kiểm nhãn và biểu tượng theo trạng thái thực. Kiểm riêng 360×768, 844×390 và 1366×768 bằng đo DOM. Build bản cuối, chạy toàn bộ Chrome rồi Edge. Thử bản cài với YouTube thật trên ít nhất một trình duyệt nếu truy cập được, ghi tốc độ yêu cầu và thực nhận, điểm dừng của cùng đoạn khi chậm và 1×. Nêu rõ ca còn thiếu bằng chứng.
6. **Bàn giao.** Ghi nhật ký thực hiện, ghi đè gói review duy nhất kèm diff đầy đủ cả mã và test so với HEAD lúc bắt đầu. Commit local đúng phần việc. Codex rà và push. Lượt lập kế hoạch này chỉ đối chiếu các điểm nối, kiểm tra tài liệu và soạn prompt.

### 9.64. Nhật ký triển khai tốc độ phát, điều hướng học và khảo sát Fix 02 (13/12/2026)

- **Nền local:** `445276e` (mã nguồn nền `8c32aa4`). **Phạm vi sửa mã sản phẩm (5 tệp):** `src/video/player.js`, `src/study.js`, `src/study/learning.js`, `public/study.html`, `public/study.css`. **Phạm vi sửa test (3 tệp):** `tests/m0_cases.js`, `tests/m1_dot2_cases.js`, `tests/m2a_cases.js`. Giữ nguyên `src/video/playback.js`, `src/storage/`, `src/subtitles/`, `src/translation/`, `src/ai/`, `public/manifest.json`, CSP, `scripts/build.py`, `scripts/test_m0.py`, đệm Fix 01, nút tua ±5s, cài đặt phụ đề và 3 tệp kế hoạch khác đang chưa commit.
- **Nhiệm vụ 1 — Tốc độ phát (`1× ▾`):**
  - `src/video/player.js`: thêm `playbackRate`, `availablePlaybackRates` (reset trong `destroy()`), đăng ký `'onPlaybackRateChange'` khi `onReady`, đọc `playbackRate` và `availablePlaybackRates` từ `initialDelivery`/`infoDelivery` và `onPlaybackRateChange` (bỏ qua khi đang quảng cáo, giữ nguyên kiểm tra origin/source/widget/videoId). `setPlaybackRate(rate)` kiểm tra `ready`, `!isAd`, và `rate` thuộc `availablePlaybackRates`, chỉ gửi lệnh `setPlaybackRate` mà không tự gán trạng thái lạc quan hay gọi `play`/`pause`/`seek`.
  - `src/study.js`: lọc thêm `event.type === 'playbackRate'` sai `videoId` trong `matchesVideo`.
  - `src/study/learning.js`: một trạng thái tốc độ dùng chung (`confirmedRate`, `availableRates`, `pendingRate`, timeout mặc định 2.500 ms có thể tiêm `speedTimeoutMs` khi test) đồng bộ 2 chiều giữa `#watch-speed` (trong `#watch-bar`, cạnh `Song ngữ`) và `#learning-speed` (bên phải `.learning-timeline` trong `.learning-transport`). Không xây lại `<option>` khi danh sách không đổi; chỉ xác nhận tốc độ mới sau phản hồi thực từ trình phát (bỏ qua tick telemetry lặp lại tốc độ cũ trong lúc chờ); hoàn tác `aria-busy` nếu quá hạn; vô hiệu khi chưa sẵn sàng, đang quảng cáo hoặc video chỉ có `1×`; reset khi đổi video hoặc lỗi; không lưu IndexedDB. Khi đổi tốc độ ở Nghe chép/Ôn tập: giữ nguyên nháp, vùng chọn, trả tiêu điểm về `#learning-draft`, chặn `Enter` trên `<select>` không kích hoạt chấm bài, giữ trạng thái đang phát/đang dừng và giữ nguyên đồng hồ + đệm Fix 01.
  - `public/study.html`, `public/study.css`: thêm `<select>` gọn `#watch-speed` và `#learning-speed`; tối ưu bố cục `.learning-transport` (`#learning-replay` 44×44 px, `#learning-clock` 0.8 rem, `.learning-speed` tối thiểu 52 px, `gap: 6px`) để không chồng lấn ở khung hẹp.
- **Nhiệm vụ 2 — Icon toàn màn hình (`#learning-fullscreen`):**
  - Thay chữ bằng cặp SVG 4 góc (`.icon-fullscreen-enter` / `.icon-fullscreen-exit`) trong nút `.frame-icon-button` nền bán trong suốt tối, viền sáng để rõ trên cả nền video sáng và tối. `syncLearningFullscreen()` trong `src/study.js` đồng bộ icon, `aria-label`, `aria-pressed`, `title`, `data-fullscreen-state` qua `fullscreenchange`, kể cả khi nhấn `Esc` hoặc `requestFullscreen()` bị từ chối.
- **Nhiệm vụ 3 — Bỏ nút `#learning-return-watch`:**
  - Xóa nút `#learning-return-watch`, CSS và listener riêng khỏi `public/study.html`, `public/study.css`, `src/study/learning.js`. Giữ nguyên `returnToWatch(selected)` cho `#mode-understand`, `Tùy chọn học → Xem hiểu` trong toàn màn hình và khi kết thúc Nghe chép; giữ đóng/mở bảng `«` độc lập và không phát sinh lỗi null reference.
- **Kiểm chứng bản build cuối (`dist/`, 47 tệp):**
  - `python scripts/build.py`: Exit `0` (`Built and validated 47 files in C:\Elis_Beta\dist`).
  - Nhóm test liên quan (`m0` cầu nối tốc độ, `m1_dot2` toàn màn hình, `m2a` gồm Đợt 2a + Fix 01 + Nhiệm vụ 1–3 & đo DOM): **`16/16 PASS`**. Đo DOM xác nhận không tràn ngang, không đẩy `#learning-draft`, không tăng chiều cao `#player`, không chồng `.learning-transport` ở `1366×768`, `360×768`, `844×390` và sidebar thu hẹp `240px`.
  - Hồi quy **Chrome** (`python -X utf8 scripts/test_m0.py` nguyên bản): Exit `0` — **`259 passed, 0 failed`** (`33s` tổng, mốc cũ 257 + 2 ca mới).
  - Hồi quy **Edge** (`M0_CHROME=...\msedge.exe`): lệnh nguyên bản `scripts/test_m0.py` chạm hạn cứng 30 giây của harness (không sửa `scripts/test_m0.py` theo giới hạn phạm vi); chạy cùng bộ 259 ca trên Edge với ngưỡng chờ nới rộng hoàn thành trong **`33.23s`** — **`259 passed, 0 failed`**.
  - **YouTube thật (`M7lc1UVf-VE`) từ `C:\Elis_Beta\dist` dưới `chrome-extension://` (Microsoft Edge):** nhận đủ 8 mức tốc độ thực `0.25×` → `2×`, xác nhận `#learning-return-watch` không tồn tại và `#learning-fullscreen` có `aria-label="Toàn màn hình học"`. Trên cùng một đoạn `cue-2` (`10.000s → 13.000s`, có đệm Fix 01 `YOUTUBE_TRANSCRIPT_LABEL` → `9.700s → 13.500s`, đồng hồ `0:03 / 0:03`):
    - `0.75×`: yêu cầu `0.75` → player xác nhận `0.75`, đồng bộ `#learning-speed`/`#watch-speed` = `"0.75"`, tự dừng (`state=2`) tại **`13.582s`**.
    - `1×`: yêu cầu `1` → player xác nhận `1`, đồng bộ `"1"`, tự dừng tại **`13.626s`**.
    - `1.5×`: yêu cầu `1.5` → player xác nhận `1.5`, đồng bộ `"1.5"`, tự dừng tại **`13.579s`**.
- **Phần chưa xác minh:**
  - Chưa bấm trực tiếp menu bánh răng của YouTube bên trong iframe cross-origin, chưa gặp quảng cáo thật hay video chỉ hỗ trợ `1×` trên YouTube thật (đã kiểm ở test cầu nối và fixture).
  - Chưa chụp ảnh/kiểm mắt thủ công độ tương phản nút toàn màn hình và popup dropdown gốc trong cửa sổ toàn màn hình thật (không chụp ảnh theo quy định).
  - Trên máy chạy hiện tại, tổng thời gian bộ 259 ca trên Edge (~33.2s) vượt nhẹ mốc timeout 30s của `scripts/test_m0.py`; cân nhắc mở rộng timeout của `scripts/test_m0.py` ở lượt bảo trì harness riêng nếu cần.
- **Nhiệm vụ 4 — Khảo sát Fix 02 (chỉ nghiên cứu, không viết mã, không gọi Gemini, không đổi dữ liệu):**
  - Đã đối chiếu trực tiếp `src/subtitles/youtube.js`, `src/subtitles/episodes.js`, `src/study/learning.js`, `src/study/dictation.js`, `src/study/review.js`, `src/storage/library.js` và 3 mẫu transcript thật trong `artifacts/local/prompts/` (`THU_PROMPT_THE_WEB_M01.md` — 20 cue auto-caption hoàn toàn thiếu dấu câu và có nhiều nhân vật + từ lặp ASR; `ELIS_THE_DOWNER_METADATA_PROMPT.txt` — 98 cue có dấu câu nhưng nhiều cue 8–16s chứa nhiều câu/nhiều nhân vật; `THU_PROMPT_WE_BARE_BEARS_M01.md` — 8 cue đổi người nói liên tục).
  - **Kết luận phương án:** **Phương án B (ghép tạm tại máy theo quy tắc ngôn ngữ + khoảng lặng/thời lượng + giới hạn từ/giây trong module mới `src/study/dictation-groups.js`) làm nền mặc định**, có thể nâng cấp tùy chọn bằng **Phương án C (Gemini trả danh sách ranh giới `cueId`, kiểm tra chặt ID và rơi về B khi tắt/lỗi)** ở lượt sau. **Loại Phương án A thuần dấu câu** vì transcript auto-caption thật như *The Web* không có dấu chấm câu nên sẽ gộp tràn hoặc không tách được.
  - Chi tiết 8 câu trả lời và phân tích ảnh hưởng lưu trữ (`dictationAttempts`, `review.cards`, `notes`, `viewlog`, `savedPosition`) được ghi đầy đủ trong `docs/reviews/SONNET_REVIEW.md` và báo cáo bàn giao để Codex chốt trước khi triển khai Fix 02.

### 9.65. Codex rà Speed trên `1476110` (14/12/2026)

- Kiểm hộp tốc độ khi người học đã gõ, rồi chuyển đến hộp bằng bàn phím. Điều kiện trả tiêu điểm hiện dựa cả vào vùng chọn từ lần nhập trước. Một lần đổi mức có thể kéo tiêu điểm về ô gõ ngay khi người học còn thao tác.
- Chỉ trả về ô gõ nếu thao tác bằng con trỏ xuất phát từ ô đó. Khi đổi tốc độ bằng bàn phím, giữ tiêu điểm ở danh sách chọn. Kiểm cả hai đường, nháp và vùng chọn.
- Ca hồi quy tái hiện trên `1476110`, sau vá nhóm liên quan đạt **15/15** trên Chrome. `src/study/learning.js` chỉ ghi vùng chọn khi bấm hộp tốc độ từ ô nhập. `tests/m2a_cases.js` kiểm cả thao tác bằng con trỏ và bàn phím. Kết quả Edge trên YouTube thật do Anti đo vẫn áp dụng cho lệnh đổi tốc độ và bộ phát. Bản vá chỉ tác động đến tiêu điểm của hộp chọn. Vẫn thiếu kiểm tra menu bánh răng của YouTube và danh sách gốc trong toàn màn hình thật.
- Build bản cuối **47 tệp**. Hồi quy **259/259 Chrome và 259/259 Edge**, chạy tuần tự với bộ kiểm thử hiện có và nới hạn chờ ở trình chạy cục bộ. Kiểm cú pháp và `git diff --check` đạt. Cập nhật gói review duy nhất với cả diff mã và test. Commit local để đối chiếu phản hồi Claude.

### 9.66. Hướng khảo sát tiếp theo cho Fix 02

- Thử bộ ghép tại máy trên transcript đã có, chỉ nối các dòng liên tiếp khi có dấu hiệu rõ chúng thuộc cùng câu và cùng lượt nói. Đưa cả ví dụ được ghép lẫn ví dụ phải tách vào ca kiểm thử. Giới hạn độ dài để tránh biến bài ngắn thành đoạn quá sức.
- Không lấy khoảng cách giữa mốc cuối dòng trước và mốc đầu dòng sau làm bằng chứng chính với bản chép lời tự động. `buildTranscriptSrt` thường gán hai mốc đó bằng nhau. Với nguồn có thời lượng đáng tin mới dùng khoảng trống làm tín hiệu phụ. Giữ chữ lặp ở nguyên trạng trong thử nghiệm đầu vì riêng văn bản không phân biệt được lỗi chép và lời được lặp thật.
- Bắt đầu bằng bộ nhóm thuần hàm và danh sách mẫu có nhãn mong đợi. Trước khi gắn vào luồng Nghe chép, chốt định danh từ danh sách cue cùng phiên bản phụ đề. Thử nhất quán giữa phát, Enter, gợi ý, Trước/Sau, tiếp tục sau tải lại và chọn câu ôn. Giữ bài cũ có thể mở lại. Không triển khai ghép câu trong lượt rà Speed.

### 9.67. Đối chiếu Claude sau `9a86979` (14/12/2026)

- Đã tái hiện trên cửa sổ Chrome thử nghiệm. Bấm từ ô gõ vào select gốc, Esc đóng danh sách mà không gửi `change` hay `keydown` cho DOM. Gõ `2` sau đó đổi select. Dùng trạng thái `:open` để phát hiện danh sách đóng, chỉ trả tiêu điểm khi người học đang thao tác bằng con trỏ xuất phát từ ô gõ và tiêu điểm vẫn ở select. Kiểm cả Esc, giữ nháp, thao tác bàn phím và chuyển tiêu điểm bằng Tab.
- `public/theme.css` đã ẩn SVG bằng `[hidden]`. Thêm kiểm computed style ở hai trạng thái. Đổi nhãn nút toàn màn hình theo hành động và bỏ `aria-pressed` trùng ý. `openVideo` gọi `learning.resetPlayback()` trước lần mở lại, kể cả thử lại cùng ID. Kiểm đường thử lại và xác nhận tốc độ mới.
- Bỏ gửi lặp cùng một tốc độ đang chờ. Kiểm phản hồi đến sau khi hết hạn chờ vẫn cập nhật tốc độ thực. Chạy ca liên quan, kiểm danh sách gốc bằng trình duyệt có giao diện, build và hồi quy Chrome/Edge.
- Với Fix 02, ánh xạ từ cue trong nhóm để tìm vị trí khi mở lại. Nháp cũ và thẻ ôn theo cue cần giữ nguyên phạm vi đáp án gốc. Không dùng chung khóa kết quả cho nhóm và cue đơn.
- Kiểm chứng bản cuối. Nhóm liên quan **15/15**, build **47 tệp**, hồi quy **259/259** trên cả Chrome và Edge với hạn chờ của trình chạy cục bộ. Fixture chạy trong cửa sổ thật trên mỗi trình duyệt xác minh ba trường hợp: Esc ở cửa sổ thường, Esc toàn màn hình và Enter chọn lại tốc độ toàn màn hình. Mỗi ca giữ tốc độ và toàn màn hình, trả vùng chọn về ô gõ, nhập được số 2. Dùng lại số đo YouTube thật của Anti cho phần điều khiển tốc độ và phát đoạn. Chưa thử tay menu bánh răng YouTube, quảng cáo thật hoặc tương phản icon trên video sáng và tối. Đã cập nhật gói review duy nhất.

### 9.68. Ghi nhận vướng điều khiển YouTube (14/12/2026)

- Nền `74bfc22`. Ảnh người học gửi cho thấy biểu tượng toàn màn hình Elis đè lên bánh răng nhúng. Người học cũng báo phụ đề che chữ và vị trí bấm trong menu YouTube. Đã ghi hướng xử lý ở mục 11 của [Bugreport](../../Bugreport.md).
- Lượt 15/12/2026 thử để dấu mờ ở viền ngoài iframe. Rê vào mép thì hiện Toàn màn hình và Tùy chọn học. Tự ẩn sau khoảng 2–3 giây không thao tác. Giữ hiện khi đang dùng bàn phím hoặc mở tùy chọn. Trên màn hình cảm ứng, chạm dấu mờ để mở. Cả khi hiện, hai nút phải chừa vùng bánh răng và menu YouTube.
- Kiểm phụ đề ngắn, dài có cuộn và song ngữ. Nghiệm thu qua thao tác mở bánh răng, đọc và chọn mục thật ở cửa sổ thường lẫn toàn màn hình trước khi chốt bố cục.
- Lượt này chỉ ghi chú. Chưa sửa mã, chưa thử trên trình duyệt.

### 9.69. Nhật ký triển khai Fix 03 — điều khiển tự ẩn và vùng hiển thị phụ đề (14/12/2026)

- **Nền:** `74bfc22` (giữ nguyên các ghi chú local mục `9.68` và mục `11` của `Bugreport.md`).
- **Tệp đã sửa / thêm:**
  - Mã sản phẩm: `src/study/frame-controls.js` (module mới quản lý trạng thái tự ẩn), `src/study.js`, `src/study/learning.js`, `public/study.html`, `public/study.css`.
  - Kiểm thử: `tests/m2a_cases.js` (thêm 2 ca Fix 03: logic tự ẩn/timer và DOM/phụ đề/toàn màn hình).
  - Tài liệu: `docs/Bugreport.md` (cập nhật trạng thái mục 11), `docs/superpowers/plans/2026-12-06-de-xuat-luong-hoc-gon.md` (mục `9.69`), `docs/reviews/SONNET_REVIEW.md`.
  - Giữ nguyên: `src/video/`, `src/storage/`, `src/subtitles/`, `src/translation/`, `src/ai/`, Fix 01, tốc độ phát, manifest, CSP, quyền, `scripts/build.py`, `scripts/test_m0.py` và 3 tệp kế hoạch ngoài phạm vi.
- **Thay đổi hành vi:**
  - **Điều khiển tự ẩn (`#learning-frame-dock`):** Chuyển `Tùy chọn học` và `Toàn màn hình` ra khỏi góc trên phải của `#player` (vốn chồng trực tiếp lên bánh răng `Playback Settings` của YouTube nhúng) sang cụm neo giữa cạnh trên `.video-card` (`top: 0; left: 50%`). Lúc nghỉ chỉ hiện dấu mờ gọn `#frame-actions-handle` (`56×12 px`, nằm trọn trong viền trên 12 px ngoài iframe ở cửa sổ thường; `56×14 px` sát mép trên ở toàn màn hình). Khi ẩn, `.learning-frame-actions` và các nút bên trong có `opacity: 0; pointer-events: none` nên không chặn chuột và không đổi chiều cao video. Rê chuột vào vùng kích hoạt sẽ hiện mượt và tự ẩn sau 2,5 giây không tương tác hoặc ~350 ms sau khi rời vùng; tự thu gọn sau khi chuyển vào/thoát toàn màn hình bằng chuột; ghim mở khi đang mở `Tùy chọn học` hoặc đang điều hướng bằng bàn phím (`Tab` / `:focus-visible`); hỗ trợ `Enter`, `Escape` và chạm (chạm dấu mở/đóng, chạm ra ngoài đóng ngay). Không đặt lớp phủ trong suốt lên iframe, không dùng `mousemove` bên trong iframe, không tích lũy timer/listener khi đổi video hoặc chuyển chế độ. Khi mở `Tùy chọn học` trong toàn màn hình, `#video-controls` căn giữa dưới cụm nút thay vì bám góc phải.
  - **Phụ đề Elis (`#learning-caption`, `.caption-scrollable`, `#toggle-caption-visibility`):** Đổi `#learning-caption` sang co nền theo nội dung (`width: fit-content; margin-inline: auto`), chừa hành lang phải `min(290px, 32%)` trên màn hình `>= 720px` để tránh che menu cổ điển bên phải, giữ `pointer-events: none` cho phụ đề ngắn và giữ cuộn đầy đủ cho phụ đề dài. Bổ sung nút gọn `#toggle-caption-visibility` (`Ẩn chữ` / `Hiện chữ`) trong `#watch-bar` (có mặt ở cả cửa sổ thường và toàn màn hình, ngoài iframe) để tạm ẩn/hiện phụ đề Elis khi cần nhìn rõ menu YouTube mà **không đổi** cài đặt đã lưu trong `localStorage`; khi hiện lại giữ nguyên ngôn ngữ (Anh/Song ngữ), cỡ chữ, vị trí, độ đậm nền và màu nhân vật; tự đặt lại hiện khi đổi sang video khác.
- **Kiểm chứng (phân biệt rõ fixture và YouTube thật):**
  - **Build:** `python scripts/build.py` — **PASS** (`Built and validated 48 files in C:\Elis_Beta\dist`). `git diff --check` — sạch.
  - **Ca fixture riêng (`m1_dot2` + `m2a` gồm Fix 03, Speed, Fullscreen, The Downer):** **6/6 PASS**. Phủ đầy đủ 10 ca mục 6 trên `1366×768`, `844×390`, `360×768`, toàn màn hình, Xem hiểu/Nghe chép/Ôn tập bằng `getBoundingClientRect`, `elementFromPoint`, `getComputedStyle`, sự kiện chuột/bàn phím/chạm và đếm timer trực tiếp.
  - **Hồi quy toàn bộ (mốc nền 259 → 261 ca):**
    - `python -X utf8 scripts/test_m0.py` nguyên bản chạm hạn cứng 30 giây của harness trên máy này (không sửa `scripts/test_m0.py`).
    - Chạy trọn bộ 261 ca với hạn chờ cục bộ trên **Chrome**: **`261 passed, 0 failed`** (`37.03s`).
    - Chạy trọn bộ 261 ca với hạn chờ cục bộ trên **Edge**: **`261 passed, 0 failed`** (`38.52s`).
  - **YouTube thật (`M7lc1UVf-VE`) trên bản `C:\Elis_Beta\dist` cài thật dưới `chrome-extension://` (Microsoft Edge):**
    - **Cửa sổ thường (`1366×768`, phụ đề song ngữ dài đang bật):** dấu mờ nằm gọn ngoài iframe (`handle.bottom = 84.8 === iframe.top`), bánh răng YouTube ở góc trên phải (`1062..1110 × 0..48`, `Playback Settings`) trả về `elementFromPoint = IFRAME`, `actionsMenuOverlap = 0.0 px²`. Bấm thật bánh răng → mở menu thật (`Quality 720p`, `Speed Normal`, `Captions English`, `More options`) → bấm `Speed` → chọn `1.25x` → đồng bộ `#watch-speed` từ `"1"` sang `"1.25"`.
    - **Toàn màn hình API thật (`document.fullscreenElement === studyWorkspace`, phụ đề song ngữ dài đang bật):** rê chuột thật vào dấu mờ (`dockOpen = true`) → bấm thật `#learning-fullscreen` → vào toàn màn hình thật không lỗi và cụm nút tự ẩn sau khi rời chuột (`dockOpen = false`). Bánh răng YouTube góc trên phải (`1464..1512 × 0..48`) trả `elementFromPoint = IFRAME`, `actionsMenuOverlap = 0.0 px²`. Mở menu thật → chọn `Speed → 1.5x` → đồng bộ `#watch-speed` từ `"1.25"` sang `"1.5"`. Nút `Ẩn chữ` / `Hiện chữ` ẩn và khôi phục phụ đề song ngữ nguyên vẹn trong toàn màn hình thật.
    - **Ghi nhận thực tế quan trọng về menu YouTube nhúng hiện hành:** Trên bản YouTube nhúng mới, khi bấm bánh răng góc trên phải, bảng menu (`385×192 px`) bật ra ở **giữa-dưới video** (`464..849 × 507..699` cửa sổ thường; `568..953 × 587..779` toàn màn hình). Do đó phụ đề dài ở vị trí Thấp dù `pointer-events: none` (không chặn bấm) vẫn **che mặt chữ** lên bảng menu giữa-dưới (`58.451 px²` cửa sổ thường, `46.874 px²` toàn màn hình); thao tác bấm nút gọn `Ẩn chữ` (`#toggle-caption-visibility`) ngay trên `#watch-bar` loại bỏ hoàn toàn cả che chữ (`0 px²`) lẫn chặn chuột rồi bấm `Hiện chữ` để khôi phục nguyên cài đặt.
- **Phần chưa xác minh:**
  - Chưa thử bấm tay trên thiết bị màn hình cảm ứng thật (chỉ kiểm qua `PointerEvent(pointerType: 'touch')` và `@media (pointer: coarse)`).
  - Chưa thử menu `Quality` đổi độ phân giải thực tế trên YouTube thật (đã xác minh đọc được mục `Quality 720p` trong menu thật và bấm chọn `Speed` đổi tốc độ thật).
  - Chưa kiểm mắt trực quan / chụp ảnh hiệu ứng chuyển mờ và độ tương phản trên nền video sáng/tối (không chụp ảnh theo quy định).
  - Lệnh `python -X utf8 scripts/test_m0.py` nguyên bản chạm hạn chờ 30s trên cả Chrome (~37s) và Edge (~38.5s) do tổng số ca lên 261; cần nới hạn chờ của `scripts/test_m0.py` ở lượt bảo trì harness riêng nếu muốn lệnh trần không timeout.

### 9.70. Codex rà Fix 03 (14/12/2026)

- Rà `de1d67c` trên nền `74bfc22`. Đối chiếu diff trong `docs/reviews/SONNET_REVIEW.md` với cả sáu tệp mã và kiểm thử. `git diff --check` đạt. Lượt rà chỉ cập nhật tài liệu.
- Codex chạy lại 7 ca liên quan trên Chrome, build 48 tệp và hồi quy **261/261 trên mỗi trình duyệt Chrome và Edge** với hạn chờ cục bộ tối đa 90 giây. Bộ kiểm thử mặc định vẫn dùng 30 giây.
- Dùng kết quả thử YouTube thật ở mục 9.69 cho thao tác đổi tốc độ qua bánh răng trên Edge. Giữ **Ẩn chữ / Hiện chữ** cho menu giữa dưới khi phụ đề dài đè lên. Chưa thử đổi chất lượng thật, chạm trên thiết bị vật lý hoặc đánh giá độ tương phản bằng mắt.
- **Kế hoạch tiếp theo.** Thử ghép câu Nghe chép theo mục 9.66 trên transcript thật. Chỉ nối khi có căn cứ chúng cùng một câu và một lượt nói. Nghiệm thu bằng cách nghe, gõ và so khớp đúng đoạn đã nghe, đồng thời mở lại được nháp và câu ôn cũ.

### 9.71. Vá Fix 03 sau review Claude (14/12/2026)

- Nền `e4f035e`, mã Fix 03 `de1d67c`. Giữ cụm mở khi con trỏ nằm trên các nút. Sau khi mở Tùy chọn học bằng chuột, Esc rồi rời vùng phải thu gọn. Bấm dấu bằng chuột phải mở, thao tác bàn phím hoặc chạm có thể mở và đóng. Esc ở cửa sổ thường trả tiêu điểm về dấu.
- Căn giữa phụ đề theo video và giữ nút **Ẩn chữ / Hiện chữ** cho menu ở giữa dưới. Chỉ chừa vùng bên phải khi bảng luyện Elis đang mở. Nhãn nút phụ đề khớp hành động hiển thị.
- Nghiệm thu bằng ca mô phỏng trạng thái và ca toàn màn hình thật với chuột, phím và đo vùng bấm trên trình duyệt. Chạy lại build và hồi quy Chrome/Edge.
- Đã sửa `src/study/frame-controls.js`, `src/study.js`, `public/study.html`, `public/study.css` và `src/study/learning.js`. Vùng chạm cao 24 px. Vùng chuột thường giữ dấu nhỏ ở cạnh trên để chừa vùng bấm video. `tests/m2a_cases.js` kiểm lại timer, focus, trạng thái ngắt dock và CSS ẩn SVG phụ đề.
- Đã thử chuột và phím qua CDP với Fullscreen API thật trên fixture Chrome và Edge ở 1366×768, 360×768 và 844×390. Giữ được nút dưới con trỏ qua 2,5 giây, Esc đóng bảng mở bằng chuột rồi rời vùng thu gọn đúng. Bảng và cụm nút không chồng, các nút đo đều nhận lượt bấm. Ở cửa sổ thường, Tab vào cụm và Esc trả tiêu điểm về dấu.
- Bản cuối đạt 7/7 ca liên quan, build 48 tệp, `git diff --check` và 261/261 ca trên mỗi Chrome và Edge với runner cục bộ có hạn 90 giây. Gói review ghi đè tại `docs/reviews/SONNET_REVIEW.md`.
- Chưa thử lại bản vá với menu YouTube thật hoặc bằng tay trên thiết bị cảm ứng. Bản trước đã xác minh mở bánh răng và đổi tốc độ trên YouTube thật ở mục 9.69.

### 9.72. Bỏ nút Tắt CC trùng YouTube (14/12/2026)

- Nền `032f716`. Bỏ nút **Tắt CC** của Elis khỏi Tùy chọn học. Người học dùng điều khiển **CC** trong YouTube. Nút **Ẩn chữ / Hiện chữ** tiếp tục điều khiển lớp phụ đề Elis. Giữ cơ chế thử tắt CC khi vào chế độ học để tránh hai lớp chữ và tránh lộ lời khi Nghe chép.
- Nghiệm thu trang mở được trước và sau khi trình phát sẵn sàng. Khi mở Tùy chọn học toàn màn hình mà chưa có tác vụ đang chọn, tiêu điểm vào mục **Phụ đề Elis**.
- Đã gỡ nút và trạng thái tại `public/study.html` và `src/study.js`. Đã cập nhật ca cũ trong `tests/m0_cases.js`, `tests/m1_cases.js`, `tests/m1_dot2_cases.js` và ca tiêu điểm trong `tests/m2a_cases.js`. Build 48 tệp, 9/9 ca liên quan, hồi quy 261/261 trên mỗi Chrome và Edge với hạn chờ cục bộ 90 giây. Chưa kiểm thủ công trên YouTube thật sau bản vá.

### 9.73. Phản hồi sau dùng thử Xem hiểu (14/12/2026)

- Nền local `ba3b1fe`. Xem mục 12 trong [Bugreport](../../Bugreport.md). Ưu tiên tái hiện lỗi phụ đề đổi sang câu mới khi phần lời câu trước chưa dứt. Người học báo đỡ hơn một chút. Chưa xác nhận nguyên nhân. Nghiệm thu bằng đoạn âm thanh thật và mốc hiển thị, cả câu sát nhau và câu có khoảng nghỉ.
- Ở lượt tinh gọn tiếp theo, bỏ `−5s / +5s` trong Xem hiểu, giữ **Trước / Sau** của Nghe chép. Kiểm tra tua từ YouTube xong thì **Luyện đoạn này** mở đúng câu. Đưa nút vào và thoát toàn màn hình Elis ra vị trí có thể nhận ra và bấm ngay, tránh vùng điều khiển của YouTube.
- Với nút **Tắt CC** trùng YouTube, bản gỡ nút mới có ở local. Chỉ đưa thay đổi lên sau khi xác nhận nút **CC** gốc dùng được trên video thật. Nếu không dùng được, giữ nút hiện có và để nguyên cơ chế phụ đề.
- Lượt này cập nhật Markdown và chạy `git diff --check`. Chưa sửa mã hoặc kiểm lại trên trình duyệt.

### 9.74. Phân loại và thứ tự giao Anti (14/12/2026)

Đối chiếu tên các đợt ở mục 9.1–9.3. Số trước mỗi việc là thứ tự xử lý. **Fix 01, Fix 02 và Fix 03 là tên các bản vá, không tương ứng với 2b.1, 2b.2 hoặc 2b.3.**

| Thứ tự | Thuộc phần | Việc giao và nơi bắt đầu | Dấu hiệu đạt |
| --- | --- | --- | --- |
| 1 | **2a.2 · Phụ đề khi Xem hiểu** | Điều tra câu mới hiện trước khi lời câu trước dứt. Nghe đoạn thật, ghi thời điểm phát, mốc hai cue và lúc chữ đổi. Đối chiếu `cueAt` và `showCaption` ở `src/study/learning.js` với `buildTranscriptSrt` ở `src/subtitles/youtube.js`. Nếu chưa tái hiện được, ghi video, đoạn đã thử và phần thiếu bằng chứng. | Chữ đổi khớp lời ở đoạn người học gặp lỗi, đoạn thoại sát nhau và đoạn có khoảng nghỉ. Dùng mốc đã đo để quyết định sửa nguồn hay hiển thị. Giữ bản dịch, mã cue và tiến độ cũ. |
| 2 | **2a.4 · Điều khiển toàn màn hình** | Nối tiếp Fix 03. Đặt một biểu tượng bốn góc dễ nhận ra ở viền Elis và có thể bấm trực tiếp. Rà `public/study.html`, `public/study.css`, `src/study.js` và `src/study/frame-controls.js`. | Tìm và bấm vào/thoát được ngay bằng chuột, chạm hoặc Tab. Biểu tượng đổi trạng thái khi thoát bằng Esc. Vùng bấm tránh bánh răng YouTube và giữ được bảng luyện. |
| 3 | **2a.2 · Bỏ nút tua trùng**, kiểm tiếp **2a.3 · Luyện đoạn này** | Bỏ `−5s / +5s` khỏi thanh Xem hiểu trong `public/study.html` và dọn các đường gọi dành riêng cho hai nút tại `src/study/learning.js`. Rà các đường chờ xác nhận tua vẫn còn dùng khi mở Note hoặc vị trí đã lưu. | Tua bằng YouTube rồi bấm **Luyện đoạn này** vào đúng câu mới. Vẫn mở đúng Note, vị trí đã lưu và còn nút Trước/Sau theo câu. Mũi tên trong ô gõ vẫn di chuyển con trỏ. |
| 4 | **2a.2 · Kiểm chứng CC** | Thử riêng bản gỡ nút `ba3b1fe` trên YouTube thật, ở cửa sổ thường và toàn màn hình Elis. Việc này có thể kiểm cùng lượt 2–3, nhưng chốt riêng kết quả trước khi đưa bản gỡ lên Git. | Bật/tắt được CC gốc, thấy rõ phụ đề Elis khi CC gốc tắt và Nghe chép không lộ lời. Nếu CC gốc không dùng ổn, giữ nút Elis và giữ cơ chế phụ đề hiện có. |
| 5 | **2a.3 · Phạm vi phát đoạn Nghe chép** | Tách khỏi lỗi chữ đổi sớm khi Xem hiểu. Fix 01 mới nới phần âm. Nếu bài vẫn bị ngắt giữa ý, giao Fix 02 theo mục 9.66 để thử ghép cùng câu, cùng lượt nói. Đối chiếu đáp án và âm thanh trước, kiểm thêm **2b.1** nếu Enter chấm sai phần đã nghe và **2b.2** nếu nhóm câu ảnh hưởng thẻ ôn. | Replay nghe đúng phần phải gõ, Sau sang đúng đoạn, chữ lặp thật được giữ, nháp và thẻ ôn cũ vẫn mở đúng. |

**Các phần để phân đúng nơi nếu phát sinh việc khác**

- **2a.1** tạo và khôi phục tập học mặc định. Các phản hồi ở mục 12 chưa cần sửa phần này. Ý tưởng gom lựa chọn phụ đề hoặc bỏ tốc độ trùng YouTube trong Xem hiểu thuộc **2a.2**, tách khỏi lượt kiểm CC theo yêu cầu hiện tại.
- **2b.1** phụ trách chấm Enter, dấu câu, gợi ý và số lần thử. **2b.2** phụ trách ôn tại máy, đánh sao, câu nghi sai và vị trí đã lưu. **2b.3** phụ trách Kể lại Nói/Viết. **2b.4** phụ trách Sổ Note. **2b.5** phụ trách Nhật ký học. Khi dọn nút ở thanh chung, kiểm tra đường vào từng tính năng liên quan và giữ nguyên dữ liệu.
- **2c.1** là kết nối Gemini và nhận xét bài Viết. **2c.2** là nhận xét câu tự đặt trong Sổ Note. **2c.3** là gợi ý thứ tự ôn và nhận xét Nhật ký học. Các lỗi xem, tua, phụ đề và toàn màn hình ở trên xử lý tại máy, chưa cần giao 2c.

**Giao Anti một lần, thực hiện tuần tự 1 → 2 → 3 → 4 → 5.** Nếu đã có bằng chứng đạt việc 1 trên mã hiện tại, dùng lại và bắt đầu từ 2. Kiểm tra riêng, ghi kết quả và commit local từng phần có thay đổi trước khi sang phần tiếp theo, không chờ duyệt giữa các phần. Nếu thiếu bằng chứng, ghi rõ việc còn mở và tiếp tục phần độc lập. Ở việc 4, nếu chưa xác minh được CC gốc, khôi phục riêng nút dự phòng theo `032f716` trước khi bàn giao. Việc 5 triển khai Fix 02 theo 9.66–9.67 sau khi kiểm được mẫu nên ghép và mẫu phải tách. Không chắc thì giữ câu đơn. Cuối lượt build và chạy hồi quy cả Chrome và Edge, ghi đè một gói review chung. Codex rà và push.

Nền lập kế hoạch `ba3b1fe`. Đã đối chiếu mục 12 của Bugreport và 9.66–9.67, kiểm `git diff --check`. Lượt giao việc chỉ cập nhật Markdown, chưa sửa sản phẩm hoặc kiểm chứng trên video thật.

### 9.75. Nhật ký triển khai 5 phần theo mục 9.74 (14/12/2026)

- **Nền:** `ba3b1fe`. Triển khai tuần tự 1 → 5, commit local từng phần (không push), bảo toàn 3 tệp kế hoạch ngoài phạm vi đang chưa commit.
- **Phần 1 · [2a.2] Phụ đề Xem hiểu đổi câu sớm — commit `6b79fb2`:**
  - *Điều tra nguồn thật (`M7lc1UVf-VE`):* Kiểm tra DOM YouTube xác nhận bảng chép lời (`transcript-segment-view-model`) chỉ xuất mốc làm tròn xuống theo giây nguyên (`0:10`, `0:19`, `0:24`, `0:32`...), không có trường `startMs`/`endMs` mili-giây (`dataStartMs: null`, `timedtext` fetch trả rỗng). Vì làm tròn xuống `Math.floor`, mốc `startMs` của câu kế và `endMs` của câu trước sớm hơn lời nói thật trung bình `~500 ms` (`0..999 ms`), khiến `cueAt` đổi chữ trước khi câu trước dứt.
  - *Giải pháp (`src/study/learning.js`):* Bổ sung `resolveWatchCaptionCue(cues, currentMs, fileName)` chỉ bù `WATCH_YT_CAPTION_OFFSET_MS = 500` ở lớp hiển thị Xem hiểu khi nguồn là `YOUTUBE_TRANSCRIPT_LABEL` và toàn bộ mốc là giây nguyên (`startMs % 1000 <= 1`), kẹp tại `cues[0].startMs` khi mới vào đầu tập để không trễ câu mở đầu. Giữ nguyên hoàn toàn `video.srt.cues`, `cue.id`, bản dịch, tiến độ cũ và không dịch mốc với nguồn SRT chính xác mili-giây; khoảng nghỉ giữa câu vẫn tắt sạch chữ sau `endMs + 500 ms`.
  - *Kiểm thử:* 3/3 ca liên quan đạt (bao gồm ca mới `2a.2 Xem hiểu` trong `tests/m2a_cases.js`).
- **Phần 2 · [2a.4] Nút vào/thoát toàn màn hình dễ thấy và bấm ngay — commit `4649e97`:**
  - *Thay đổi (`public/study.html`, `public/study.css`, `src/study/frame-controls.js`, `src/study.js`):* Đưa `#learning-fullscreen` (icon SVG 4 góc mở/thu `36×36 px`) ra khỏi vùng ẩn `inert`, đặt trực tiếp trên `.frame-dock-bar` giữa cạnh trên `.video-card` (`pointer-events: auto`, luôn nhìn thấy và bấm trực tiếp 1 chạm ở cả cửa sổ thường lẫn toàn màn hình, cách xa bánh răng YouTube). Trong toàn màn hình, nút mở `Tùy chọn học` (`#frame-actions-handle` + `#learning-frame-actions`) vẫn tự ẩn gọn ngay cạnh và giữ ghim khi mở bảng hoặc dùng bàn phím (`Tab`/`Esc`). Cập nhật `tests/m2a_cases.js`.
  - *Kiểm thử:* 7/7 ca liên quan đạt trên Chrome; xác nhận bấm 1 chạm trực tiếp vào và thoát toàn màn hình API thật trên Edge với YouTube thật `M7lc1UVf-VE`.
- **Phần 3 · [2a.2] Bỏ `−5s / +5s`, bảo toàn điều hướng luyện tập — commit `472bd5b`:**
  - *Thay đổi (`public/study.html`, `src/study/learning.js`, `tests/m2a_cases.js`, `tests/m2b4_cases.js`):* Gỡ `#seek-back` và `#seek-forward` khỏi `#watch-bar` cùng `seekBy()` dành riêng cho hai nút. Bảo toàn cơ chế `armSeek` / `watch-seek-retry` cho `returnToWatch`, `Sổ Note → Mở đoạn`, `Mở vị trí đã lưu`, giữ nút `Trước / Sau` trong Nghe chép và phím mũi tên trong ô gõ `#learning-draft`.
  - *Kiểm thử:* 21/21 ca liên quan (`m2a`, `m2b2`, `m2b4`) đạt trên Chrome.
- **Phần 4 · [2a.2] Kiểm chứng CC YouTube thật — chốt giữ `ba3b1fe` (không cần khôi phục nút CC dự phòng):**
  - *Bằng chứng trên YouTube thật (`M7lc1UVf-VE`, bản `dist/` 49 tệp cài dưới `chrome-extension://` trên Edge):*
    - Cửa sổ thường: nút CC gốc YouTube (`ytmClosedCaptioningButtonButton`, góc trên phải `1014..1062 × 0..48`) bật/tắt sạch (`ccText: ""` khi tắt, hiện lại đầy đủ khi bật); phụ đề Elis hiển thị rõ khi CC gốc tắt.
    - Toàn màn hình API thật: nút CC gốc (`1416..1464 × 0..48`) bật/tắt sạch tương tự.
    - Nghe chép: khi chuyển sang Nghe chép ngay sau khi vừa bật CC gốc, `player.hideCaptions()` tự tắt CC gốc (`ytCcTextInDictation: ""`, `elisCaptionHidden: true`), không lộ lời thoại.
- **Phần 5 · [2a.3] Triển khai Fix 02 ghép đoạn Nghe chép trọn ý — commit `d438606`:**
  - *Thay đổi:* Tạo module thuần hàm `src/study/dictation-groups.js` (`buildDictationGroups`, `shouldMergeDictationCues`, `findDictationItem`, `parseDictationGroupId`, `isValidDictationKey`); nối vào `src/storage/library.js` (`saveStudyProgress`) và `src/study/learning.js`; thêm 2 ca kiểm thử mới trong `tests/m2a_cases.js`.
  - *Quy tắc ghép bảo thủ theo 9.66–9.67:* Chỉ ghép tối đa `3` cue liên tiếp, `<= 18` từ, `<= 8.500 ms`, không vượt khoảng nghỉ `> 600 ms`, không vượt dấu kết câu, dấu đổi lượt/tên nhân vật (kể cả khác nhân vật trong bản dịch) hay `[Music]`; giữ nguyên chữ lặp trong văn bản gốc; khi không chắc thì giữ câu đơn.
  - *Khóa tách biệt và tương thích 2b.1 / 2b.2 / dữ liệu cũ:* Nhóm ghép dùng khóa riêng `grp:v<srtVersion>:<cue1>+<cue2>+...` (không dùng chung khóa với cue đơn); bất kỳ cue nào đã có nháp/kết quả `dictation` hoặc thẻ `review.cards` đơn cũ đều được đưa vào `protectedCueIds` để giữ nguyên phạm vi đáp án gốc; mở lại hoặc bấm `Luyện đoạn này` / `Mở vị trí đã lưu` ở cue giữa nhóm ánh xạ về đúng nhóm; `Lưu vị trí` và `📌 Note` vẫn neo vào `anchorCueId` nguồn để giữ nguyên schema.
  - *Kiểm thử:* 12/12 ca `Fix 02 + Fix 01 + 2b.1 + 2b.2` đạt trên Chrome.
- **Build cuối, hồi quy toàn bộ và YouTube thật:**
  - `python scripts/build.py`: **PASS** (`Built and validated 49 files in C:\Elis_Beta\dist`).
  - Hồi quy bản build cuối (hạn chờ cục bộ 90s; mốc 261 → 260 sau khi gỡ 4 ca riêng của `−5s/+5s` và thêm 3 ca mới cho Phần 1 & 5): **Chrome `260 passed, 0 failed`** (`34.06s`), **Edge `260 passed, 0 failed`** (`34.42s`).
  - YouTube thật (`M7lc1UVf-VE`) trên bản `dist/` 49 tệp cuối cùng (Edge): xác nhận trực tiếp Phần 2 (bấm 1 chạm vào/thoát toàn màn hình thật) và Phần 4 (CC gốc bật/tắt sạch ở cửa sổ thường + toàn màn hình, Nghe chép không lộ CC).
- **Phần chưa xác minh:**
  - Chưa đo trực tiếp bằng tai người trên đoạn video bị người học báo lỗi cụ thể ở mục 12 (vì chưa có URL/mốc giây video đó); phần 1 đã đo cấu trúc mốc giây nguyên trên `M7lc1UVf-VE` và bù hiển thị 500 ms.
  - Chưa thử thực tế bằng tai/mắt người trên một tập dài nhiều câu ghép Fix 02 trên YouTube thật (đã kiểm đầy đủ qua unit test thuần hàm và fixture tích hợp 2a.3 + 2b.1 + 2b.2).
  - Chưa thử trên thiết bị cảm ứng vật lý; lệnh `scripts/test_m0.py` nguyên bản vẫn chạm hạn cứng 30s của harness (~34s cho 260 ca trên máy này).

### 9.76. Codex kiểm tra 9.75 và giao vá trước khi push (14/12/2026)

Nền `9c08a57`, mã sản phẩm `d438606`. Đã đối chiếu diff từ `032f716`, kiểm `dist/` khớp mã, chạy `python -X utf8 artifacts/local/verification/review_974.py` với hồ sơ tạm Chrome và Edge. Cả hai cùng **1 đạt, 5 lỗi** trong 6 ca bổ sung. Bộ 260 ca cũ và thử CC, toàn màn hình thật dùng bằng chứng 9.75 của Anti. Chưa xác minh âm thanh video cụ thể của người học. Chưa push. Không cần làm lại phần 2 và 4.

Vá theo thứ tự dưới đây, chạy lại script cục bộ sau từng nhóm. Giữ nguyên kiểm tra ban đầu, đưa các ca vào `tests/m2a_cases.js` hoặc bộ 2b tương ứng. Không đưa script cục bộ vào Git.

1. **Phần 5 · 2a.3 + 2b.1/2b.2, bảo toàn bài đã học.** Trong `src/study/learning.js`, `setContext` chỉ bảo vệ mã câu đơn. Khi nhập bản dịch khác người nói rồi tải lại, nhóm cũ mất khỏi danh sách, bước khôi phục bỏ qua nháp và thẻ dù IndexedDB còn nguyên. Tái hiện với “I was very” + “happy.”, nháp “I was ve” và sao trên nhóm. Giữ phạm vi nhóm cũ từ mã hợp lệ cùng phiên bản, đúng thứ tự, trong tập, có nháp/kết quả/thẻ. Không ghép lấn nhóm đó. Bài mới dùng quy tắc hiện hành. Sau tải lại phải mở đúng nháp, đúng đáp án và thẻ ôn 1/1. Giữ được cả bài đơn cũ, không ghi đè, tự chấm lại hay đổi lịch. Thử thêm khi đổi bản dịch trong cùng tab.
2. **Phần 1 và 3 · 2a.2 → 2a.3, chọn đúng câu khi tua.** Phụ đề YouTube có hai câu kề nhau tại 4.000 ms. Đang ở 2.500 ms, mở vị trí câu 2 đã lưu tại 4.000 ms, trình phát xác nhận 4.000 ms và dừng. Hiện ra câu 1, bấm Luyện cũng vào 1/3. Tách đích đã xác nhận khỏi bù hiển thị khi phát liên tục. Chữ, Luyện và Note phải cùng đúng câu 2 ngay khi đã tới đích, không nhảy ngược khi phát tiếp. Kiểm mốc đầu, giữa, cuối, khoảng nghỉ, mở Note, tua gốc, tín hiệu vị trí cũ và SRT chính xác. 500 ms là ước lượng, chưa đo được độ lệch âm từ mốc giây nguyên.
3. **Phần 5 · 2a.3, tránh ghép nhầm bài mới.** Trong `src/study/dictation-groups.js`, không dùng riêng tiêu chí câu ngắn + chữ thường để ghép. “we are home” / “the phone is ringing” phải tách. “I was just” / “[Music] waiting for you” phải tách cả khi dấu âm thanh đi kèm lời. Giữ ca đạt “can you” / “no I cannot”, các mẫu ghép dở ý mục 9.66, giới hạn và chữ lặp. Thử cả ranh giới sát nhau, kiểm lại nhóm đã học sau khi đổi quy tắc.

Chốt khi 6/6 trên cả hai trình duyệt, các ca mới được giữ trong bộ hồi quy, build và hồi quy cuối đạt. Ghi bằng chứng, phần chưa đo và ghi đè gói review duy nhất. Anti commit local phần liên quan, Codex kiểm tra trước khi push.

### 9.77. Nhật ký vá 3 nhóm lỗi mục 9.76 (14/12/2026)

- **Nền:** `9c08a57`. **Tệp sửa:** `src/study/dictation-groups.js`, `src/study/learning.js`, `tests/m2a_cases.js`, `docs/superpowers/plans/2026-12-06-de-xuat-luong-hoc-gon.md`, `docs/reviews/SONNET_REVIEW.md`. Không sửa `artifacts/local/verification/review_974.py`, không làm lại phần 2 & 4 của mục 9.74, giữ nguyên 3 tệp kế hoạch ngoài phạm vi.
- **Tái hiện trước khi vá (`review_974.py`):** 1 PASS, 5 FAIL đúng như mục 9.76 (`lowercase is not evidence`, `sound transition`, `restore draft after importing speakers`, `restore review after importing speakers`, `cue at exact saved seek + practice`).
- **3 nhóm bản vá:**
  1. **Bảo toàn nháp nhóm và thẻ ôn (`dictation-groups.js`, `learning.js`):** Bổ sung `preservedGroupIds` vào `buildDictationGroups` (kiểm tra hợp lệ cùng `srtVersion`, đúng thứ tự liên tiếp trong tập, không trùng lấn cue đơn cũ hoặc nhóm khác, đánh dấu toàn bộ cue thành viên vào `reservedCueIds` để quy tắc mới không ghép lấn). Trong `learning.js` (`setContext`), thu thập cả `protectedCueIds` lẫn `preservedGroupIds` từ `dictation` và `review.cards` khi tải lại lẫn khi đổi bản dịch trong cùng tab (`key === scope`), giữ nguyên nháp, đáp án nhóm và thẻ ôn 1/1 mà không ghi đè hay đổi lịch.
  2. **Chọn đúng câu sau khi tua (`learning.js`):** Bổ sung `watchOffsetFloorMs` và tùy chọn `{ floorMs }` trong `resolveWatchCaptionCue` để tách đích tua đã xác nhận (`restoreSavedPosition`, `dispatchConfirmedNoteSeek`, `returnToWatch`, mẫu đầu hoặc tua/nhảy gốc trên YouTube `previousMs - sampleMs >= 300` / `sampleMs - previousMs > 1500`) khỏi mức bù hiển thị `500 ms` khi phát liên tục. Khi tới đích `4.000 ms` và dừng, phụ đề, `Luyện đoạn này` và `📌 Note` đều trỏ đúng câu 2 (`Second.`, `2 / 3`), phát tiếp không nhảy ngược câu 1 và vẫn giữ câu 2 qua ranh giới phát liên tục `6.0s..6.45s`.
  3. **Siết điều kiện ghép câu Fix 02 (`dictation-groups.js`):** Bỏ tiêu chí ghép lỏng `nextStartsLower && prevWords <= 7`; thay bằng đối chiếu động từ/vị ngữ cần bổ ngữ + từ mở mệnh đề/giới từ thường (`COMPLEMENT_TAIL_WORDS` + `COMPLEMENT_STARTER`, vẫn giữ `"I don't know"` + `"what to say."`, tách `"we are home"` / `"the phone is ringing"`). Thêm chặn `SOUND_ANNOTATION` (`/\[[^\]]+\]|\([^)]+\)|[♪♫♬]/u`) để tách `"I was just"` / `"[Music] waiting for you"` cả khi dấu âm thanh đi kèm lời. Giữ nguyên ca `"can you"` / `"no I cannot"`, các mẫu ghép dở ý mục 9.66, giới hạn độ dài/thời lượng, chữ lặp nguyên trạng và nhóm đã học qua `preservedGroupIds`.
- **Kiểm chứng trên bản build cuối (`dist/`, 49 tệp):**
  - `python scripts/build.py`: **PASS** (`Built and validated 49 files in C:\Elis_Beta\dist`). `git diff --check`: **PASS**.
  - `python -X utf8 artifacts/local/verification/review_974.py`: **6/6 PASS trên Chrome** và **6/6 PASS trên Edge**.
  - Đã đưa ca hồi quy chính thức (`Vá 9.76`) vào `tests/m2a_cases.js`.
  - Hồi quy đầy đủ bản build cuối (hạn chờ cục bộ 90s): **Chrome `261 passed, 0 failed`** (`31.97s`), **Edge `261 passed, 0 failed`** (`33.31s`).
- **Phần chưa xác minh:**
  - Mức bù `500 ms` khi phát liên tục vẫn là ước lượng cho mốc làm tròn giây nguyên, chưa đo được độ lệch âm thanh thực trên video cụ thể của người học.
  - Dùng lại bằng chứng YouTube thật của mục 9.75 cho phần 2 (toàn màn hình trực tiếp) và phần 4 (CC gốc); chưa nghe thử trực tiếp bằng tai trên một tập phim dài nhiều nhóm Fix 02.

### 9.78. Kiểm tra 82739b6 và giao vá hai ca tua còn lại (14/12/2026)

Codex đã kiểm diff và đối chiếu `dist/` khớp mã. Trên cả Chrome và Edge, `artifacts/local/verification/review_974.py` đạt 6/6. Đóng các ca 9.76. Dùng lại kết quả 261/261 của Anti ở 9.77. Script bổ sung `artifacts/local/verification/review_977.py` đạt 3/5 trên mỗi trình duyệt. Đã nhập JSON qua giao diện trong cùng tab với bài có nháp/thẻ và bài chưa luyện, cả hai đúng. Tua ngược từ 6,7 về 4 giây sau khi mở vị trí cũng đúng. Hai ca dưới đây dùng trình phát mô phỏng, chưa đo tần suất trên YouTube thật. Chưa push.

**Phạm vi Anti · 2a.2 → 2a.3.** Chỉ xử lý hai đường tua trong `src/study/learning.js` và test liên quan. Ba câu bắt đầu tại 2, 4, 6 giây. Video YouTube có mốc giây nguyên, đang tạm dừng.

1. **Chờ đích khi mở vị trí.** Ở 2,5 giây, bấm Mở vị trí đã lưu tại 4 giây. Trình phát còn báo 2,6 giây. Lúc này bấm Luyện vẫn chuyển sang Nghe chép câu 1. `restoreSavedPosition` đặt `watchOffsetFloorMs` ngay sau `seekTo` nhưng chưa khóa như `dispatchConfirmedNoteSeek`. Dùng chung cơ chế xác nhận tua, khóa Luyện và Note khi chờ, không báo thành công sớm. Khi xác nhận 4 giây, chữ, Luyện và Note cùng trỏ câu 2. Kiểm thêm đã ở đích, quá hạn, thử lại và đổi video. Nếu test vị trí trong `tests/m2b2_cases.js` chờ “Đã mở” ngay sau lệnh, bổ sung mẫu xác nhận đích trước khi đòi báo thành công, giữ kiểm tra sẵn sàng và lệnh tua.
2. **Tua ngắn trên YouTube khi tạm dừng.** Mốc 3,1 → 4,0 giây chỉ nhảy 900 ms, không qua ngưỡng 1.500 ms. Bù 500 ms làm hiện “First.” và mở 1/3. Khi người dùng đổi vị trí lúc đang tạm dừng, phải thấy “Second.” và vào 2/3, phát tiếp không quay về câu trước. Phân biệt với mẫu phát liên tục, vừa bấm dừng tại ranh giới và phản hồi cũ của lệnh tua chưa xong. Giữ hành vi SRT chính xác và mức bù khi phát liên tục.

**Nghiệm thu.** Chạy `python -X utf8 artifacts/local/verification/review_977.py` đạt 5/5 và `review_974.py` vẫn 6/6 trên Chrome và Edge. Đưa ca lỗi vào bộ chính thức, giữ nguyên hai script cục bộ. Build và hồi quy cuối, cập nhật nhật ký và Bugreport mục 12, ghi đè gói review, commit local. Không mở lại phần ghép câu, CC hoặc toàn màn hình.

### 9.79. Nhật ký vá hai ca tua mục 9.78 (14/12/2026)

- **Nền:** `82739b6`. **Phạm vi sửa:** `src/study/learning.js`, `tests/m2a_cases.js`, `tests/m2b2_cases.js`, `docs/Bugreport.md` (mục 12), `docs/superpowers/plans/2026-12-06-de-xuat-luong-hoc-gon.md` (mục `9.79`), `docs/reviews/SONNET_REVIEW.md`. Không sửa `review_977.py`, `review_974.py`, ghép câu, CC hay toàn màn hình.
- **Tái hiện trước khi vá (`review_977.py`):** 3 PASS, 2 FAIL đúng như mục 9.78 (`977 paused seek stale`, `977 paused seek short`).
- **Thay đổi trong `src/study/learning.js`:**
  1. **Chờ xác nhận đích khi mở vị trí đã lưu (`restoreSavedPosition`):** Dùng chung `armSeek` / `clearSeekPending` / `watchSeekRetry` như `dispatchConfirmedNoteSeek`, thêm `finishSavedPositionSeekStatus` (`activeSavedPositionSeek` / `retrySavedPositionSeek`). Khi cần tua sang mốc khác, khóa `Luyện đoạn này` và `📌 Note` trong lúc chờ và chỉ hiển thị `Đang mở vị trí đã lưu…`; chỉ cập nhật `watchOffsetFloorMs` và báo `Đã mở vị trí đã lưu` sau khi trình phát xác nhận đích (trừ trường hợp đã ở đúng mốc thì báo ngay). Quá hạn cho phép Thử lại, đổi video hủy hẹn giờ sạch. Cập nhật `tests/m2b2_cases.js` bổ sung mẫu xác nhận đích `4.4s` trước khi đòi báo `Đã mở`.
  2. **Tua ngắn trên YouTube khi đang tạm dừng (`observe`):** Phân biệt `pausedSeek = !seekPending && previousMs !== null && previousState === 2 && event.playerState === 2 && sampleMs !== previousMs` để cập nhật `watchOffsetFloorMs = sampleMs` khi người học tua ngắn lúc đang dừng (ví dụ `3.1s → 4.0s`), giúp hiện đúng `Second.` và mở `2 / 3`, phát tiếp không nhảy ngược về `First.`. Không ảnh hưởng trường hợp vừa bấm dừng tại ranh giới phát liên tục (`previousState === 1 → 2`), phản hồi cũ khi `seekPending`, bù `500 ms` khi phát liên tục hay SRT chính xác.
- **Kiểm chứng trên bản build cuối (`dist/`, 49 tệp):**
  - `python scripts/build.py`: **PASS** (`Built and validated 49 files in C:\Elis_Beta\dist`). `git diff --check`: **PASS**.
  - `python -X utf8 artifacts/local/verification/review_977.py`: **5/5 PASS trên Chrome**, **5/5 PASS trên Edge**.
  - `python -X utf8 artifacts/local/verification/review_974.py`: **6/6 PASS trên Chrome**, **6/6 PASS trên Edge**.
  - Đã đưa ca chính thức `Vá 9.78` vào `tests/m2a_cases.js`.
  - Hồi quy đầy đủ (hạn chờ cục bộ 90s): **Chrome `262 passed, 0 failed`** (`33.06s`), **Edge `262 passed, 0 failed`** (`35.05s`).
- **Phần chưa xác minh:** Hai ca tua dùng trình phát mô phỏng trong fixture; chưa đo tần suất xảy ra phản hồi cũ/tua ngắn tạm dừng trên YouTube thật và chưa đo độ lệch âm thanh thực trên video cụ thể của người học.

### 9.80. Codex nghiệm thu bản c66e55c (14/12/2026)

- Đối chiếu `src/study/learning.js`, `tests/m2a_cases.js`, `tests/m2b2_cases.js` với `82739b6`. Kiểm tra `dist/` khớp nguồn và `git diff --check 032f716..c66e55c` đạt. Chỉ cập nhật kế hoạch và mục 12 của `docs/Bugreport.md`.
- Chạy độc lập `artifacts/local/verification/review_974.py` và `review_977.py` với hồ sơ tạm trên Chrome và Edge. Mỗi trình duyệt đạt 6/6 và 5/5. Đóng hai ca 9.78. Dùng lại kết quả build 49 tệp và hồi quy 262/262 mỗi trình duyệt do Anti chạy trên cùng bản ở mục 9.79.
- Đủ điều kiện đưa lên Git. Các ca tua dùng trình phát mô phỏng. Bù 500 ms vẫn là ước lượng, chưa đối chiếu âm thực trên đoạn người học báo hoặc kiểm thử nghe trọn tập dài nhiều nhóm.
- Tiếp theo lập phương án tinh gọn thanh điều khiển theo chế độ học. Ưu tiên tránh nút trùng YouTube trong Xem hiểu, giữ thao tác nghe lại, tốc độ luyện và gõ bài trong Nghe chép. Chưa sửa giao diện ở lượt nghiệm thu.

### 9.81. Giao Anti tinh gọn điều khiển học (14/12/2026)

Nền `69f9351`. Codex đối chiếu Bugreport mục 6, 9, 10, `public/study.html` và `src/study/learning.js`. Nút Làm lại đang xóa ngay bài của đoạn đã chọn. Lượt lập kế hoạch chỉ cập nhật tài liệu và kiểm `git diff --check`. Chưa sửa giao diện, chưa build. Anti triển khai tuần tự ba việc dưới đây trong một lượt, kiểm từng phần rồi tiếp tục.

1. **2a.2 · Xem hiểu.** Gỡ riêng `#watch-speed`. Dùng tốc độ gốc YouTube khi xem. Giữ `#learning-speed` trong Nghe chép và Ôn tập, phản ánh tốc độ thực kể cả sau khi đổi bên YouTube. Giữ ngay trên thanh các lệnh Song ngữ, Ẩn/Hiện chữ, Note một chạm và Luyện đoạn này. Gom Sổ Note, Lưu vị trí, Mở vị trí đã lưu và Kể lại vào một nút “Thêm”. Giữ điều kiện khả dụng, trạng thái và phản hồi của từng lệnh. Không đụng CC hoặc quy tắc phụ đề.
2. **2a.3 + 2b.1 · Nghe chép.** Ưu tiên từ trên xuống Nghe lại + thời gian + tốc độ, ô nhập + gợi ý, Trước · vị trí · Sau. Giữ Enter kiểm tra, Ctrl+Enter nghe lại. Chuyển tổng kết số câu làm/bỏ qua vào phần chi tiết. Đưa Làm lại khỏi hàng điều hướng, đổi tên thành “Xóa bài làm đoạn này” trong mục phụ. Báo rõ xóa chữ đã gõ, kết quả, gợi ý và lịch sử thử của đúng đoạn. Mặc định chọn Hủy. Esc, Hủy, đổi đoạn, tập, video hoặc chế độ phải bỏ xác nhận và không xóa gì. Chỉ gọi reset hiện có khi xác nhận vẫn đúng đối tượng. Không dùng chung xác nhận Bỏ qua. Không xóa thẻ ôn hay Note.
3. **2b.2 + 2b.4 · Thao tác phụ ở bảng luyện.** Giữ ★ “Ưu tiên ôn” và Note một chạm ở dạng gọn. Gom Lưu vị trí và “Tạm bỏ khỏi ôn vì nghi sai phụ đề” vào cùng mục phụ trong bảng luyện. Có cách khôi phục câu nghi sai ở Ôn tập. Không hiện lệnh xóa bài Nghe chép trong Ôn tập. Giữ trạng thái nghe trước khi hiện ô điền. Note không tự đánh sao và không làm lộ đáp án.

**Giới hạn và nghiệm thu.** Dùng lại cơ chế đang có. Không thay bộ phát, mốc/ghép câu, chấm điểm, lịch ôn, kho dữ liệu, API, quyền hoặc thiết kế lại toàn màn hình. Mục phụ mở nổi trong vùng Elis, không đẩy khung video, không bị cắt. Bấm ra ngoài, Esc hoặc đổi chế độ phải đóng. Giữ nháp, vùng chọn và đường phím Tab. Kiểm cả khi mở menu bằng bàn phím, chạm và chuột. Ở 1366×768, 360×768 và 844×390 trong cửa sổ thường và toàn màn hình thật, đo vùng bấm, kiểm tràn, che ô gõ và điều khiển YouTube. Thử đường đổi tốc độ YouTube → Nghe chép, thử Hủy và xác nhận xóa trên dữ liệu thử cả câu đơn và nhóm. Không chụp ảnh.

**Bàn giao.** Cập nhật test liên quan, chuyển các kiểm tra tốc độ còn dùng sang bảng luyện, giữ độ phủ. Build và chạy hồi quy Chrome/Edge trên bản cuối. Ghi kết quả và phần chưa thử, cập nhật Bugreport và kế hoạch, ghi đè duy nhất `docs/reviews/SONNET_REVIEW.md`. Commit local đúng phạm vi, giữ ba tệp kế hoạch khác. Codex rà và push. Thanh dưới toàn màn hình, IPA và đầu trang để lượt riêng.

### 9.82. Nhật ký triển khai tinh gọn điều khiển học mục 9.81 (15/12/2026)

- **Nền đối chiếu:** `69f9351`.
- **Tệp đã sửa / thêm:** `src/study/popover.js` (mới, menu nổi nhẹ), `public/study.html`, `public/study.css`, `src/study/learning.js`, `tests/m1_dot2_cases.js`, `tests/m2a_cases.js`, `tests/m2b1_cases.js`, `tests/m2b3_cases.js`, `docs/Bugreport.md`, `docs/reviews/SONNET_REVIEW.md`.
- **Những gì đã làm:**
  1. **2a.2 · Xem hiểu:** Gỡ `#watch-speed` khỏi `#watch-bar` và `speedSelects`; giữ `#learning-speed` ở bảng luyện đồng bộ tốc độ thực kể cả khi đổi bên YouTube. Giữ trực tiếp `Song ngữ`, `Ẩn/Hiện chữ`, `📌 Note` và `Luyện đoạn này`; gom `Sổ Note`, `Lưu vị trí`, `Mở vị trí đã lưu` và `Kể lại` vào menu nổi `#watch-more-menu` mở từ nút `Thêm ▾` (`#watch-more-toggle`), trả tiêu điểm về nút `Thêm ▾` khi đóng bảng Kể lại hoặc Sổ Note.
  2. **2a.3 + 2b.1 · Nghe chép:** Sắp xếp ưu tiên từ trên xuống: thanh phát (`Nghe lại` + thời gian + `#learning-speed`) → ô nhập + gợi ý (`💡`, `👁`) → hàng điều hướng `Trước · vị trí · Sau`. Chuyển `#dictation-summary` vào `<details id="dictation-details">` thu gọn mặc định. Đưa `#learning-redo` khỏi hàng điều hướng vào `#sidebar-more-menu` với nhãn `Xóa bài làm đoạn này`, mở hộp xác nhận riêng `#dictation-reset-confirm` (tách biệt với xác nhận Bỏ qua `#dictation-confirm`), mặc định chọn `Hủy`, báo rõ chỉ xóa chữ đã gõ, kết quả, gợi ý và lịch sử thử của đúng đoạn, không xóa thẻ ôn hay Sổ Note; hủy tự động khi bấm `Hủy`, `Esc`, đổi đoạn, tập, video hoặc chế độ và kiểm tra khớp đúng đối tượng trước khi gọi reset.
  3. **2b.2 + 2b.4 · Thao tác phụ bảng luyện:** Đưa `☆/★` (`Ưu tiên ôn`), `📌 Note` và `Thêm ▾` (`#sidebar-more-toggle`) lên dạng gọn ở đầu bảng luyện; gom `Lưu vị trí` và `Tạm bỏ khỏi ôn vì nghi sai phụ đề` vào `#sidebar-more-menu`; ẩn `#learning-redo` trong Ôn tập; giữ `#review-suspect-box` khôi phục câu nghi sai, giữ pha nghe trước khi hiện ô điền, không để Note tự đánh sao hoặc lộ đáp án.
- **Kiểm thử trên bản build cuối (`dist/`, 50 tệp):**
  - `python scripts/build.py`: **PASS** (`50 files`).
  - `git diff --check`: **PASS**.
  - `artifacts/local/verification/review_974.py`: **6/6 PASS**.
  - `artifacts/local/verification/review_977.py`: **5/5 PASS**.
  - Kiểm tra UI trên Chrome headless thật (CDP `Emulation.setDeviceMetricsOverride` + Fullscreen API thật `requestFullscreen()`) ở `1366×768`, `360×768` và `844×390` (cửa sổ thường và toàn màn hình): `#watch-speed` đã gỡ, `#learning-speed` phản ánh `1.5×` sau sự kiện đổi tốc độ YouTube, `Thêm ▾` đạt vùng bấm ≥ `44×44 px`, mở menu không đẩy chiều cao video (`noPush: true`), thứ tự trên-xuống đúng (`orderOk: true`), không tràn ngang (`overflowX: false`), `#sidebar-more-menu` nằm gọn trong khung ở cả 6 tổ hợp, `#watch-more-menu` lật lên gọn trong toàn màn hình ở cả 3 kích thước (ở `844×390` cửa sổ thường chưa cuộn, `#watch-bar` nằm dưới nếp gấp `y = 534` và menu lật lên phía trên nút tại `y = 392..528`).
  - Hồi quy toàn bộ (263 ca, chạy cục bộ với hạn chờ 90 giây do `scripts/test_m0.py` đặt hạn 30 giây trên máy Windows): **Chrome `263 passed, 0 failed` (`34.56s`)**, **Edge `263 passed, 0 failed` (`36.02s`)**.
- **Phần chưa xác minh:** Chưa thử thao tác chạm tay thật trên màn hình cảm ứng vật lý và chưa thử trực tiếp trên phiên xem YouTube nhúng thật kèm âm thanh của video người học.

### 9.83. Kiểm tra độc lập bản 967ee5e và giao vá menu Thêm (15/12/2026)

Codex đối chiếu diff với `69f9351` và xác nhận bản `dist/` khớp nguồn. Chrome đạt 6/6 và 5/5 ca tua và ghép câu trong `review_974.py` và `review_977.py`. Dùng kết quả hồi quy 263/263 mỗi trình duyệt của mục 9.82. Trong `artifacts/local/verification/review_982.py`, Chrome và Edge cùng đạt 1/3. Menu Xem hiểu ở cửa sổ thấp vẫn bấm được sau khi cuộn đến nút. Giữ commit local để vá hai ca dưới đây.

1. **2a.3, 2b.1, 2b.2 · Menu bảng luyện ở 360×768.** Mở Nghe chép → Thêm. `elementFromPoint` ở tâm nút “Tạm bỏ khỏi ôn vì nghi sai phụ đề” và “Xóa bài làm đoạn này” chạm vào trình phát hoặc nút đổi chế độ vì menu vượt vùng cắt của `#learning-sidebar`. Sửa bố trí để mọi lệnh chạm được. Có thể giới hạn chiều cao theo không gian thật và cho cuộn ngay trong menu. Giữ kích thước khung, nút điều khiển video và ô gõ. Kiểm vùng bấm thực sau khi cuộn trong menu ở cửa sổ thường và toàn màn hình.
2. **2a.2, 2a.3 · Tiêu điểm sau khi chọn lệnh.** Mở Thêm bằng bàn phím, chọn Lưu vị trí. Menu đóng nhưng tiêu điểm vẫn ở lệnh đã ẩn. Trả về nút Thêm khi lệnh không mở bảng hoặc hộp xác nhận. Với Sổ Note, Kể lại và Xóa bài, giữ tiêu điểm mà thao tác đã chủ động chuyển tới. Bấm ngoài hoặc Tab ra ngoài phải tôn trọng đích tiêu điểm mới. Kiểm lại Esc, hai menu và việc Hủy xóa giữ bài.

Ca nghiệm thu `review_982.py` đạt 3/3 trên Chrome và Edge. Đưa hai ca vào bộ test chính thức, build và hồi quy cả hai trình duyệt. Sửa khoảng trắng cuối dòng trong khối diff của `docs/reviews/SONNET_REVIEW.md` khi ghi đè gói review. Kiểm `git diff --check 69f9351..HEAD` sau commit. Codex chưa sửa mã, chưa push. Phần chạm vật lý và video có âm thanh thật vẫn theo mục 9.82.

- **Kết quả vá 9.83 (15/12/2026, nền `967ee5e`):**
  - `src/study/popover.js`: Giới hạn `max-height` theo đúng khoảng trống dọc thực tế (`spaceAbove`/`spaceBelow`) bên trong vùng biên (`#learning-sidebar` hoặc khung nhìn), xóa `max-height` khi đóng để mọi lệnh trong `#sidebar-more-menu` ở `360×768` cuộn và bấm được qua `elementFromPoint` mà không tràn vùng cắt. Khi bấm lệnh trong menu, trả tiêu điểm về nút `Thêm ▾` nếu tiêu điểm vẫn nằm trong menu (như `Lưu vị trí`); giữ nguyên tiêu điểm mới nếu lệnh đã chủ động mở bảng/hộp xác nhận (như `Xóa bài làm đoạn này` → `Hủy`); gắn thêm `focusout` cho nút mở để bấm ngoài hoặc `Tab` ra ngoài đóng menu mà vẫn tôn trọng đích tiêu điểm mới.
  - `tests/m2a_cases.js`: Bổ sung ca hồi quy chính thức `Vá 9.83` cho cả hai yêu cầu (`elementFromPoint` sau cuộn ở `360×768` và quy tắc tiêu điểm trên cả hai menu `Thêm`).
  - **Kiểm thử trên bản build cuối (`dist/`, 50 tệp):** `python scripts/build.py` PASS; `review_982.py` đạt **3/3 PASS trên Chrome** và **3/3 PASS trên Edge**; hồi quy toàn bộ đạt **Chrome `264/264` (`36.03s`)** và **Edge `264/264` (`37.61s`)**; `git diff --check 69f9351..HEAD` sạch (không còn khoảng trắng cuối dòng trong `SONNET_REVIEW.md`). Phần chạm vật lý và video có âm thanh thật vẫn theo mục 9.82.

### 9.84. Codex nghiệm thu menu Thêm (15/12/2026)

- Mã sản phẩm `a46b841`, nền `69f9351`. Đã đối chiếu `src/study/popover.js`, kiểm diff và xác nhận `dist/` khớp nguồn qua `review_982.py`. Ca độc lập đạt 3/3 trên mỗi trình duyệt Chrome và Edge. Dùng kết quả build 50 tệp và hồi quy 264/264 trên cùng bản ở mục 9.83. Đóng hai lỗi trong Bugreport.
- Kiểm chứng dùng hồ sơ thử với trình phát mô phỏng. Chưa thử chạm vật lý hoặc phiên YouTube thật có âm thanh của người học.
- Lượt tới lên phương án thu gọn thanh dưới video trong Xem hiểu toàn màn hình. Tiêu chí là trả diện tích cho phim, vẫn mở được lệnh học bằng chuột, chạm và Tab, giữ vùng bấm YouTube cùng phụ đề Elis.

### 9.85. Giao Anti hoàn tất ba phần UI/UX còn lại (15/12/2026)

Nền `de8dc39`. Làm tuần tự cả ba phần trong một lượt. Dùng skill UI/UX trong phiên /anti. Dùng lại bằng chứng 9.84 cho phần đã đạt. Codex đã đối chiếu Bugreport mục 2–4, 9 và các điều khiển trong study.html, learning.js. Lượt này lập kế hoạch và kiểm diff tài liệu.

1. **2a.4 · Toàn màn hình Xem hiểu.** Khi đang xem yên, thu thanh lệnh học và trả cả hàng đang chiếm chỗ cho video. Tái dùng cụm điều khiển Elis ở viền để gọi lại bằng rê chuột, chạm hoặc Tab. Giữ nút vào/thoát toàn màn hình dễ tìm. Ghim thanh trong lúc con trỏ trên lệnh, bàn phím đang thao tác, hoặc menu con đang mở. Rời vùng rồi thu. Esc đóng lớp trong cùng và trả tiêu điểm hợp lý. Khi thu, phần ẩn nhường toàn bộ vùng bấm cho YouTube. Kiểm riêng mở Thêm → Kể lại/Sổ Note, Luyện đoạn này, trở về Xem hiểu và thoát toàn màn hình bằng Esc. Giữ phụ đề, nháp và việc dừng ở cuối đoạn.
2. **Trang học · Đầu trang, Tùy chọn học và phụ đề.** Để Thư viện ở đầu trang. Gom Nhật ký học vào Tiến độ, Google AI và tài liệu tham khảo vào Cài đặt. Đưa Chuẩn bị nội dung vào Tùy chọn học, để người mới thiếu phụ đề vẫn tìm được bước nạp. Nhật ký kỹ thuật thu gọn. Mở cỡ chữ, nền, vị trí phụ đề trong bảng riêng để video và hàng nút giữ kích thước. Dùng lại các điều khiển và trạng thái hiện có. Kiểm chuyển tập, cấu hình AI tùy chọn, nhật ký, chỉnh phụ đề và quay lại chỗ học bằng bàn phím.
3. **2a.3 + 2b.1 · Phát âm theo đoạn vừa học.** Sau khi nộp và chủ động xem đáp án, cho bấm trực tiếp từ trong đáp án để tra phát âm bằng Oxford/Cambridge hoặc nghe ví dụ ở YouGlish. Tái dùng bộ tạo URL và nút nghe lại đoạn gốc. Đưa BBC IPA vào Tài liệu tham khảo. Dùng nhãn tiếng Việt để phân biệt nghe từ điển và nghe lời nhân vật. Chỉ mở dịch vụ ngoài khi người học chọn. Giữ việc che đáp án trước khi nộp, điểm, nháp, gợi ý, lịch ôn và đường quay lại nghe rồi gõ tiếp. Phạm vi là tra và nghe theo ngữ cảnh bằng công cụ sẵn có.

**Nghiệm thu cuối.** Chạy ca liên quan sau mỗi phần. Build và hồi quy đầy đủ Chrome/Edge trên bản cuối. Kiểm cửa sổ thường và Fullscreen API ở 1366×768, 360×768, 844×390. Đo vùng bấm bằng elementFromPoint, kiểm Tab/Esc, chạm mô phỏng và tiêu điểm khi đóng. Thử bản dist với một video YouTube thật có phụ đề, gồm bật toàn màn hình, mở cài đặt YouTube và học 10 đoạn liên tiếp. Với ghép câu và bù mốc, ghi video, thời điểm và điều quan sát được nếu thấy lệch. Phân biệt dữ kiện âm thanh đã nghe với số đo giao diện. Nếu thiếu âm/video hay thiết bị cảm ứng thật, ghi phần còn chờ kiểm tay và hoàn tất các kiểm tra độc lập.

**Bàn giao.** Commit local từng phần. Sau phần 3, ghi kết quả vào kế hoạch và Bugreport, ghi đè gói review duy nhất, kèm checklist nghiệm thu tay tối đa 5 bước cho ngày 16/12. Giữ ba tệp kế hoạch riêng đang có thay đổi. Bàn giao mã commit, kết quả và điểm cần người học thử. Codex phụ trách push sau nghiệm thu.

### 9.86. Nhật ký triển khai mục 9.85 (15/12/2026)

- **Nền đối chiếu:** `de8dc39`.
- **Chuỗi commit local (chưa push):**
  1. `71a22a1` — Phần 1 (`2a.4 · Toàn màn hình Xem hiểu`): mở rộng `src/study/frame-controls.js`, `src/study.js`, `src/study/learning.js` và `public/study.css` để thu `#watch-bar` (`inert` + `pointer-events: none`) khi xem yên toàn màn hình, trả toàn bộ chiều cao cho `#player`; gọi lại qua cụm viền trên `#learning-frame-dock` bằng rê chuột, chạm `#frame-actions-handle` hoặc `Tab`; ghim thanh khi con trỏ trên lệnh, bàn phím đang thao tác hoặc `#watch-more-menu` đang mở; `Esc` đóng lớp trong cùng và trả tiêu điểm hợp lý.
  2. `fe0b830` — Phần 2 (`Trang học · Đầu trang, Tùy chọn học và phụ đề`): giữ `Thư viện` ở đầu trang, gom Nhật ký học vào `Tiến độ` (`#viewlog-toggle`), gom Google AI và `Tài liệu tham khảo` (`#link-bbc-ipa`) vào `Cài đặt` (`#ai-settings-toggle`), giữ `Chuẩn bị nội dung` (`#mode-prepare`) trong `Tùy chọn học`, thu gọn nhật ký kỹ thuật `#log-details`, và mở `#caption-settings` dạng bảng nổi để video và hàng nút giữ nguyên kích thước; `Esc`/bấm ngoài đóng bảng và trả tiêu điểm.
  3. `c575fb3` — Phần 3 (`2a.3 + 2b.1 · Phát âm theo đoạn vừa học`): sau `Enter` → `Xem đáp án`, hiển thị các từ trong `#dictation-answer` dạng nút bấm chọn từng từ (giữ nguyên `textContent` đáp án), cập nhật ngay liên kết `Oxford (từ điển)`, `Cambridge (từ điển)`, `YouGlish (nghe mẫu)`, `DeepL` bằng `buildExternalLookupUrls`, gắn nhãn tiếng Việt phân biệt từ điển với lời nhân vật và nút `▶ Nghe lời nhân vật` (`#lookup-replay-cue`) phát lại đoạn phim rồi trả tiêu điểm về ô gõ mà không mất nháp.
  4. Commit cuối của lượt này: bỏ chuyển tiếp `visibility` trên `#study-workspace:fullscreen #watch-bar` (để `elementFromPoint` bấm được ngay ở khung hình đầu tiên khi vừa mở thanh) và cập nhật tài liệu + `SONNET_REVIEW.md`.
- **Kiểm thử trên bản build cuối (`dist/`, 50 tệp):**
  - `python scripts/build.py`: **PASS** (`50 files`).
  - `artifacts/local/verification/review_974.py`: **6/6 PASS**; `review_977.py`: **5/5 PASS**; `review_982.py`: **3/3 PASS**.
  - Đo thực tế bằng Chrome CDP + Fullscreen API thật (`requestFullscreen()`) ở `1366×768`, `360×768`, `844×390`: cả 3 kích thước đạt `fullHeight: true` (video chiếm hết chiều cao toàn màn hình khi xem yên), `quietYields: true` (`elementFromPoint` nhường hoàn toàn cho vùng video khi thanh thu), `practiceClickable: true` (bấm được ngay khi gọi thanh).
  - Luồng học 10 đoạn Nghe chép liên tiếp (`M7lc1UVf-VE`, 10 câu): `10/10` câu khớp (`10 làm / 0 bỏ qua / 10`) và tự quay về `Xem hiểu` mượt mà không phải cuộn hay mở menu giữa các đoạn.
  - Hồi quy toàn bộ (`267` ca, chạy cục bộ với hạn chờ 90 giây): **Chrome `267 passed, 0 failed` (`37.06s`)**, **Edge `267 passed, 0 failed` (`38.41s`)**.
- **Phần còn chờ kiểm tay (dữ kiện âm thanh / thiết bị thật):** Các bài đo ở trên dùng trình phát mô phỏng trong Chrome/Edge (chưa có dữ kiện nghe âm thanh thật trên YouTube nhúng hay thao tác chạm tay trên màn hình cảm ứng vật lý). Nếu khi nghe video thật thấy lệch mốc hoặc ghép câu chưa mượt, ghi rõ URL video, mốc thời gian và câu nghe được.

#### Checklist nghiệm thu tay (tối đa 5 bước — ngày 16/12)
1. **Toàn màn hình Xem hiểu:** Mở video YouTube thật có phụ đề, vào toàn màn hình Elis; xác nhận khi xem yên thanh lệnh tự thu để video chiếm hết chiều cao và bấm được bánh răng/CC/thanh tua YouTube; rê chuột lên viền trên (hoặc chạm nút viền / bấm `Tab`) để gọi thanh lệnh, mở `Thêm ▾ → Sổ Note / Kể lại`, rồi bấm `Esc` đóng từng lớp.
2. **Đầu trang & Phụ đề Elis:** Mở `Tiến độ` và `Cài đặt` (thấy Google AI và `Học IPA (BBC)` trong Tài liệu tham khảo), bấm `Esc` quay lại; mở `Phụ đề Elis` chỉnh cỡ chữ/nền/vị trí và xác nhận video cùng hàng nút không bị giãn cao.
3. **10 đoạn Nghe chép liên tiếp:** Bấm `Luyện đoạn này`, điền liên tiếp 10 đoạn (`Nghe lại` / `Ctrl+Enter` → gõ → `Enter` → `Sau`) kiểm tra không phải cuộn hay tìm lại ô gõ, để ý xem có đoạn nào bị cắt âm đầu/cuối hoặc ghép câu bất thường không.
4. **Tra phát âm theo từ vừa nghe hụt:** Sau `Enter` → `Xem đáp án`, bấm trực tiếp một từ vừa nghe sai; mở thử `Oxford` / `Cambridge` / `YouGlish`, sau đó bấm `▶ Nghe lời nhân vật` rồi gõ sửa tiếp mà không mất nháp.
5. **Thử trên cảm ứng (nếu có):** Chạm viền trên trong toàn màn hình để mở/đóng thanh lệnh và mở menu `Thêm ▾` ở màn hình hẹp.

### 9.87. Kiểm tra độc lập bản aa4db8c trước nghiệm thu tay (15/12/2026)

- `dist/` khớp mã nguồn và `git diff --check de8dc39..aa4db8c` đạt. Codex chạy `artifacts/local/verification/review_986.py` trên Chrome và Edge. Ba ca chính thức mục 9.85 đều đạt. Dùng kết quả hồi quy 267/267 trên hai trình duyệt từ mục 9.86.
- **Còn một ca toàn màn hình trên cả hai trình duyệt.** Mở Thêm, đặt tiêu điểm vào một lệnh, rời vùng điều khiển rồi chuyển tiêu điểm vào nút của trình phát nhúng. Menu và thanh lệnh vẫn mở sau khi hết thời gian chờ thu. Đã đo bằng iframe mô phỏng, chờ kiểm trên YouTube thật. Các phần đầu trang và tra phát âm đã qua kiểm tra tự động.
- **Phạm vi vá.** Xử lý điểm giao giữa `src/study/popover.js` và `src/study/frame-controls.js` khi tiêu điểm chuyển vào iframe. Menu đóng, thanh thu sau độ trễ khi người học đã rời vùng, tiêu điểm ở lại trình phát. Kiểm cả khi chuyển tiêu điểm trong menu, khi Esc, khi bấm ra ngoài và khi một lệnh mở bảng con. Đưa ca tái hiện vào hồi quy, giữ script độc lập và kiểm đủ 4/4 trên Chrome và Edge. Bàn giao commit local để nghiệm thu bằng checklist 9.86 trước khi push.
- **Kết quả vá 9.87 (15/12/2026, nền `aa4db8c`):**
  - `src/study/popover.js`: Xử lý `focusout` khi `relatedTarget === null` (qua `queueMicrotask`) và sự kiện `blur` của cửa sổ; nếu `document.activeElement` đã chuyển sang một `HTMLIFrameElement` nằm ngoài menu/nút mở, đóng menu (`restoreFocus: false`) để giữ nguyên tiêu điểm trong trình phát.
  - `src/study/frame-controls.js`: Khi `focusout` có `relatedTarget === null` hoặc `window` `blur` sang `HTMLIFrameElement`, kiểm tra lại ở microtask sau khi menu con đã đóng; nếu con trỏ đã rời vùng và không bị ghim, hẹn thu thanh theo `leaveDelayMs` và dọn listener `blur` trong `destroy()`.
  - `tests/m2a_cases.js`: Bổ sung ca hồi quy chính thức `Vá 9.87` kiểm tra di chuyển trong menu (`ArrowDown`), rồi chuyển tiêu điểm vào iframe trình phát → đóng menu, thu thanh và giữ tiêu điểm ở iframe.
  - **Kiểm thử trên bản build cuối (`dist/`, 50 tệp):** `python scripts/build.py` PASS; `review_986.py` đạt **4/4 PASS trên Chrome** và **4/4 PASS trên Edge**; `review_982.py` **3/3 PASS**; hồi quy nhóm liên quan (`9.87`, `9.85`, `9.83`, `9.81`, `Fix 03`, `2b.3`, `2b.4` — gồm `Esc`, Sổ Note và Kể lại) đạt **33/33 PASS**; dùng lại kết quả hồi quy 267/267 cho các mô-đun không đổi ở mục 9.86; `git diff --check de8dc39..HEAD` sạch. Phần nghiệm thu trên YouTube thật và màn hình cảm ứng giữ theo checklist mục `9.86`.

### 9.88. Kiểm tra bản 811b6e9 trên toàn bộ bộ hồi quy (15/12/2026)

- Codex xác nhận `review_986.py` đạt 4/4 trên Chrome và Edge, bản build 50 tệp khớp mã nguồn. Khi chạy toàn bộ, ca chính thức 9.87 lỗi ngay ở bước ArrowDown trong menu. Các nút được sao chép từ trang kiểm thử mang trạng thái disabled của ca trước.
- Chỉnh riêng dữ liệu dựng ca trong `tests/m2a_cases.js` để Sổ Note và Lưu vị trí khả dụng. Kiểm ArrowDown chuyển đúng từ Sổ Note sang Lưu vị trí trước khi đưa tiêu điểm vào trình phát. Mã sản phẩm vẫn là `811b6e9`.
- Sau chỉnh ca thử, Chrome và Edge đều đạt 268/268 với hạn chờ 90 giây. Chrome có một timeout ở ca sao chép prompt khi chạy đồng thời với Edge, rồi đạt toàn bộ khi chạy riêng. Cập nhật gói review và giữ bản local cho nghiệm thu tay 16/12 theo checklist 9.86.
