# Elis M1 Đợt 2 — Dán SRT, Sao chép Prompt dịch, Dán JSON & Giao diện 3 bước

## Hướng dẫn luồng copy/paste (không cần tải hoặc đính kèm file)

1. **Mở video & nạp phụ đề tiếng Anh có mốc thời gian (Bước 1 — Phụ đề tiếng Anh):**
   - Mở video qua popup Elis hoặc mở danh sách **Thư viện** (`#library-toggle`) ở đầu trang để chuyển giữa các video đã lưu.
   - Khi video chưa có SRT, Bước 1 mở sẵn ngay đầu cột phải với ô **Dán phụ đề tiếng Anh có mốc thời gian** (`#srt-paste`) và nút chính **Lưu phụ đề** (`#save-pasted-srt`); **Chọn file SRT** (`#srt-file`) nằm ngay bên dưới như tùy chọn phụ. Hai bước sau thu gọn kèm điều kiện mở, `#cue-card` ẩn khi chưa có câu và **Nhật ký đo** (`#log-details`) gập mặc định ở cuối trang.
   - Nếu nội dung dán bị lỗi, Elis chỉ rõ khối/dòng lỗi ở `#srt-error`, giữ nguyên phần chữ đang dán trong `#srt-paste` để sửa tại chỗ và bảo toàn dữ liệu đã lưu.
2. **Chọn tập (Bước 2 — Chọn tập):**
   - Sau khi lưu phụ đề, Bước 1 tự thu gọn thành tóm tắt (`N câu · vX`), chuyển focus bàn phím sang tiêu đề Bước 2 và tự mở Bước 2 để tạo hoặc chọn tập (ví dụ **Tập B**). Bước 1 không bị ép gập nếu ô `#srt-paste` đang có nháp chưa lưu.
3. **Sao chép prompt dịch cho AI (Bước 3 — Dịch với AI):**
   - Khi đã lưu tập hợp lệ, Bước 1–2 tự thu gọn (kèm tóm tắt số câu và tên tập thực tế) và tự mở Bước 3 theo thứ tự: **Ghi chú xưng hô và ngữ cảnh (tùy chọn)** → **Sao chép prompt dịch** (`#copy-translation-prompt`).
   - Hộp **Xem prompt vừa tạo** (`#translation-prompt-box`) gập mặc định sau khi sao chép vào clipboard thành công và tự mở sẵn văn bản bôi đen nếu trình duyệt chặn quyền clipboard.
   - Prompt chỉ lấy đúng lời thoại thuộc tập đang chọn kèm mã câu (`cue-N`), mốc gốc và ghi chú xưng hô; tự chia ở ranh giới câu khi vượt `DEFAULT_PROMPT_CHAR_LIMIT = 12000`; tái sử dụng `exportId` cũ nếu trùng phạm vi, ghi chú và phiên bản SRT.
4. **Dán kết quả JSON → Kiểm tra → Lưu:**
   - Dán phản hồi JSON từ AI (hỗ trợ JSON trần, khối ` ```json ... ``` `, `~~~json ... ~~~` hoặc tiêu đề `json` trước `{`, giới hạn 2 MB) vào **Dán kết quả từ AI** (`#translation-json-input`) rồi bấm **Kiểm tra** (`#validate-translation`). Lỗi cú pháp, mã trùng hoặc sai phạm vi hiện ngay dưới nút **Kiểm tra** và giữ nguyên văn bản đã dán.
   - Khi kiểm tra hợp lệ, xem trước tổng hợp, khung **Câu còn thiếu** (viền cảnh báo `--status-warning` kèm nút **Sao chép prompt bổ sung (N câu)** đặt ngay trong khung), bảng đối chiếu câu thay đổi (bắt buộc tích **Xác nhận ghi đè bản dịch đã lưu** `#confirm-overwrite`), và nút lưu (hiển thị **Lưu phần hợp lệ (thiếu N câu)** khi còn thiếu câu hoặc **Lưu bản dịch** khi đủ).
   - Nút **Tắt CC** là nút phụ một chiều cạnh video; khi video lỗi phát, `#player-error-box` hiển thị ngay cạnh video kèm gợi ý mở **Nhật ký đo** để sao chép bằng nút **Sao chép log kỹ thuật**. Đóng và mở lại trang vẫn giữ đủ bản dịch đã lưu dưới từng câu (`.cue-translation`) kèm nút **Nghe lại**.

## Các điểm đã sửa sau Review (`F1–F8` & Chỉnh giao diện Đợt 2)

- **Dữ liệu & Import (`F1–F8`):** Di chuyển bản dịch theo từng câu khi đổi SRT hoặc khôi phục tập `stale`; giữ nguyên bản dịch ngoài phạm vi khi thu hẹp tập; cô lập dữ liệu dịch/export hỏng qua `sanitizeVideo`; tái sử dụng `exportId` trùng; bỏ câu ngoài phạm vi tập khỏi `missingCues`; giữ preview khi lưu bận/lỗi; chuẩn hóa Unicode NFC/NFD và giới hạn 2 MB JSON.
- **Giao diện sau review Sonnet 5.5 & PERXI:** Gập mặc định `#translation-prompt-box` sau khi sao chép; làm nổi bật hộp `Câu còn thiếu` bằng `--status-warning` và đặt `#copy-preview-missing` ngay trong hộp cùng nhãn nút `Lưu phần hợp lệ (thiếu N câu)`; chuyển focus bàn phím sang `<summary>` bước mới khi bước đang chứa focus tự gập; giữ Bước 1 mở nếu `#srt-paste` đang có nháp; thêm hướng dẫn ngắn trong Bước 2–3 khi bị khóa và gợi ý mở Nhật ký đo trong `#player-error-box`. Ở vòng polish cuối Đợt 2: đổi `button.primary:disabled` sang nền/viền/chữ trung tính để chỉ CTA đang bật mới nổi màu xanh chính; ẩn toàn bộ form/nút trong `#step-episode-body` / `#step-translate-body` khi bước còn khóa (chỉ giữ một câu giải thích); cập nhật `checkTheme` đo nút chính ở trạng thái bật và bổ sung assertion trong `m1_dot2_cases.js`.
- **Nợ kỹ thuật ghi nhận (không chặn Đợt 3):** `F9` (`#translation-notes` chỉ lưu DB khi bấm sao chép prompt); xem xét video thu nhỏ (khoảng `45vh`) ở Đợt 3 khi thêm Vietsub sát mép dưới khung video và sidebar tự dịch. Độ tương phản chữ phụ (`--text-secondary`) trong `theme.css` đã kiểm chứng đạt WCAG AA (`5.15:1` trên nền thẻ / `5.7:1` trên nền chính ở chế độ sáng; `6.48:1` trên nền thẻ / `7.26:1` trên nền chính ở chế độ tối).

## Kết quả Kiểm chứng

### 1. Kiểm thử tự động bản `5f3de5e`

Anti chạy trên máy với sandbox trình duyệt bật. Kết quả suite được ghi trong `m1_dot2_ui_unit_test.log`.
- `python scripts/build.py`: **Exit `0`**, đóng gói và xác thực **21 tệp** trong `dist/` (`icacls C:\Elis_Beta\dist` **Exit `0`**).
- **Chrome `158.0.8127.91`** (`python -X utf8 scripts/test_m0.py`): **Exit `0` — `124 passed, 0 failed`** (`108` ca Đợt 0–1 + `16` ca Đợt 2 & UI; gồm cả `Theme` sáng/tối mở `<details>` cha khi kiểm `:focus-visible`).
- **Edge `158.0.4370.45`** (`M0_CHROME` trỏ Edge): **Exit `0` — `124 passed, 0 failed`**.

Job Sol `task-1568` vá hai điểm giao diện trên qua session mới. Số riêng job là 519.895 input, gồm 471.808 cached input, và 6.444 output. Anti ghi nhận một lượt triển khai cho job này.

### 2. Thao tác thật trên Chrome với bản `4e880d3`

Anti thử bản `dist` ở `1366×768` (zoom 100%) và `360×768`. Phiên kiểm tra dùng Chrome CDP để tải extension, thao tác `Ctrl+V` và bật sandbox trình duyệt.
- **Trạng thái A (`ui_shot_a_no_srt.png`, Tối, `1366×768`, `scrollY = 0`):** Trình phát sẵn sàng (`Trình phát đã sẵn sàng.`), ô `#srt-paste` (`167..264px`) và nút `#save-pasted-srt` (`270..314px`) cùng `.video-card` (`72..582px`) hiển thị trọn vẹn **không cần cuộn**, `0` lỗi console.
- **Trạng thái B1 (`ui_shot_b_summary_light.png`, Sáng, `1366×768`, `scrollY = 0`):** Ngay sau khi lưu Tập B, Bước 1 (`5 câu · v1`) và Bước 2 (`Tập B · 3 câu`) tự gập, Bước 3 mở và nhận focus bàn phím trên `<summary>`.
- **Trạng thái B (`ui_shot_b_preview.png`, Tối, `1366×768`) & Đo cuộn:** Sau khi sao chép prompt (`#translation-prompt-box` gập gọn) và dán JSON thiếu `cue-5` rồi bấm `Kiểm tra`, ở `scrollY = 0` nút `Kiểm tra` nằm gọn trên nếp gấp (`673..717px`) và `#translation-preview` bắt đầu ở `729px`; cần cuộn **`scrollY = 404px`** để thấy hết phần xem trước và nút **Lưu phần hợp lệ (thiếu 1 câu)** (`bottom = 752px`), lúc này phần trên video trôi lên `-332px` (còn `178px` mép dưới `.video-card` và danh sách câu + `Nghe lại` vẫn trong khung nhìn).
- **3 tình huống & Bền vững:** Thử trùng mã `cue-3` (báo lỗi dưới `Kiểm tra`, giữ văn bản dán), thiếu `cue-5` (lưu phần hợp lệ), ghi đè `cue-4` (đòi tích `#confirm-overwrite`); gập/mở các bước và `Thư viện` giữ nguyên nháp; đóng và mở lại tab còn nguyên bản dịch Tập B.
- **Cửa sổ hẹp `360×768`:** Không tràn ngang cả lúc mặc định lẫn khi mở rộng Bước 1 và `Thư viện`.

### 3. Bản vá cục bộ sau review `5f3de5e`

Sonnet 5.5 báo 0 lỗi chặn trên `5f3de5e`. Đã xử lý hai góp ý nhẹ trong bản sửa cục bộ.

- Kiểm tra kích thước bố cục của cả hai form khi người dùng mở Bước 2–3 lúc còn khóa. Chrome xác nhận form đã ẩn trên bản gốc nhờ quy tắc `[hidden]` của `theme.css`. Giữ quy tắc hiện có và bổ sung assertion kiểm tra bố cục vào suite.
- Chỉ hiện nút sao chép trong hộp **Câu còn thiếu** khi hộp đang mở. Sau khi lưu phần hợp lệ, nút ở hàng thao tác hiện lại nếu tập còn câu cần dịch. Assertion mới tái hiện lỗi hai nút cùng hiện trên bản gốc và đạt sau bản vá.
- Build cục bộ đóng gói 21 tệp. `scripts/test_m0.py` đạt 124/124 trên Chrome và 124/124 trên Edge. Ca dịch nhiều phần đã xác nhận vị trí nút trong hộp câu thiếu, nội dung prompt bổ sung, hộp **Xem prompt vừa tạo** đóng khi sao chép thành công và mở kèm focus khi clipboard bị chặn.

### 4. Xác minh trên `b8de1a1` & Test hồi quy A/B/C (sau `b8de1a1`)

- **Xác minh trực tiếp A/B/C trên Chrome `dist` (`b8de1a1`, từ xem trước thiếu 1 câu `cue-5` của Tập B):**
  - `b8de1a1` | **A.** Sửa ô dán thành JSON hỏng (`{"lines":[}`) rồi bấm `Kiểm tra` | `#translation-preview` ẩn, `#copy-preview-missing` ẩn, `#copy-missing-prompt` (`Sao chép prompt bổ sung (3 câu)`) hiện/bật và sao chép đúng `cue-3`, `cue-4`, `cue-5` | **Đạt**.
  - `b8de1a1` | **B.** Chuyển sang `Tập A` (chưa dịch `cue-1`, `cue-2`) | `#translation-preview` ẩn, `#copy-missing-prompt` (`Sao chép prompt bổ sung (2 câu)`) hiện/bật và sao chép đúng `cue-1`, `cue-2` | **Đạt**.
  - `b8de1a1` | **C.** Lưu SRT mới (`v2` đổi biên khóa Bước 3 → lưu lại tập `v2`; `v3` khớp biên giữ tập hoạt động) | Ở `v2` Bước 3 khóa đúng (`#step-translate-body` ẩn) rồi mở lại khi chọn tập `v2`; ở cả `v2` và `v3` `#copy-missing-prompt` sao chép đúng lời thoại phiên bản mới | **Đạt**.
- **3 ảnh `1366×768` trên `b8de1a1` (chế độ tối, sandbox bật, `0` lỗi console):**
  - `ui_shot_b8de1a1_1_no_srt.png` (`scrollY = 0`): Trình phát và Bước 1 nằm trọn khung nhìn; nút `Lưu phụ đề` bị khóa mang màu trung tính; Bước 2–3 gập gọn.
  - `ui_shot_b8de1a1_2_episode_no_json.png` (`scrollY = 0`): Tóm tắt Bước 1–2 gọn, Bước 3 mở rõ một CTA xanh (`Sao chép prompt dịch`) trước khi dán JSON — các góp ý Perplexity dựa trên ảnh cũ (nhiều nút xanh / trùng nút bổ sung) không còn áp dụng.
  - `ui_shot_b8de1a1_3_missing_preview.png` (`scrollY = 404px`): Hiện đúng một nút bổ sung trong khung **Câu còn thiếu** và nút `Lưu phần hợp lệ (thiếu 1 câu)`; ảnh xác nhận phải cuộn xuống `404px` khiến `332px` đầu `.video-card` trôi khỏi khung nhìn (là điểm duy nhất có bằng chứng từ ảnh mới, ghi nhận cho Đợt 3, chưa sửa bố cục Đợt 2). Còn thiếu ảnh `b8de1a1` cho chế độ sáng, `360×768`, Bước 2–3 mở lúc khóa và khung đối chiếu ghi đè.
- **Test hồi quy & Build cuối (sandbox bật, `m1_dot2_ui_unit_test.log`):**
  - Sol (`task-1674`, session mới `01a23b9c-c613-7f13-94c8-68a400f6bb12`, `25` tool calls; `input: 492,848`, `cached input: 447,744`, `output: 4,846`) bổ sung test `M1 Đợt 2 study: restores the missing prompt after leaving a partial preview` vào `scripts/m1_dot2_cases.js`.
  - `python scripts/build.py` (21 files) Exit `0` (`icacls` Exit `0`); **Chrome `158.0.8127.91`: `125 passed, 0 failed`**; **Edge `158.0.4370.45`: `125 passed, 0 failed`**.

### 5. Bổ sung trước Đợt 3 · Tự nạp Bản chép lời YouTube & Gỡ nhập SRT thủ công (từ nền `533ad37`)

- **Thay đổi chính:** Thêm `src/subtitles/youtube.js`, quyền tùy chọn `scripting` + `https://www.youtube.com/*` trong `public/manifest.json`, khóa ghi đồng thời trong `src/storage/library.js`; thay form dán/chọn file SRT ở `study.html`/`study.css`/`src/study.js` bằng nút **Lấy phụ đề** (`#grant-youtube-subtitles`, rút gọn từ `Cấp quyền lấy phụ đề YouTube` trên nền `e750905`) / **Thử lại**, hiển thị **Bản chép lời YouTube · mốc kết thúc ước tính**, tự tạo tập **Toàn bộ video** khi vừa một prompt (video dài mở Bước 2 Chọn tập). Neon vá thêm bộ chọn panel `PAmodern_transcript_view` không có `target-id`/footer trong `src/subtitles/youtube.js`.
- **Kiểm chứng bản cuối (`m1_dot2_ui_unit_test.log`, sandbox bật):** `python scripts/build.py` (22 files) Exit `0` (`icacls` Exit `0`); **Chrome `158.0.8127.91`: `135 passed, 0 failed`**; **Edge `158.0.4370.45`: `135 passed, 0 failed`**. Dẫn lại kiểm tra trực tiếp trên `C:\Elis_Beta\dist` từ `05b1a28` (`Ks-_Mh1QhMc` `169` dòng → chuyển cùng tab sang `aircAruvnKk` `129` dòng, lưu & mở lại dùng đúng dữ liệu, `0` lỗi console) và xác nhận lấy phụ đề trên Edge của người dùng.

### 6. Bản vá trước Đợt 3 · Ô link popup & Khung cuộn danh sách dài (nền `6642132`)

- **Tái hiện trước vá:** Nạp A (`M7lc1UVf-VE`), chuyển cùng tab sang B (`aircAruvnKk`), mở popup → `prefill()` ở `6642132` tự điền URL video B.
- **Thay đổi:** Xóa `prefill()` ở `src/popup.js` để ô link popup luôn trống khi mở (giữ link nếu gửi lỗi); giới hạn chiều cao + bật cuộn dọc độc lập (`tabindex="0"`, `:focus-visible`) cho `#cue-list` (`min(48vh, 420px)`), `#translation-preview-lines` (`min(36vh, 320px)`) và `#translation-missing-cues, #translation-conflicts` (`min(36vh, 280px)`); chuyển `#overwrite-confirm-row` và `#save-translation` ra ngoài vùng cuộn trong `#translation-save-actions` (`study.html`, `study.css`, `src/study.js`).
- **Kiểm chứng (`m1_dot2_ui_unit_test.log`, sandbox bật):** `python scripts/build.py` (22 tệp) Exit `0`; **Chrome `158.0.8127.91`** & **Edge `158.0.4370.45`** đều đạt **`134 passed, 0 failed`**; Chrome thật trên `C:\Elis_Beta\dist` (`0` lỗi console) xác nhận popup trống A → B / `study.html`, dán + Enter mở 1 tab học, 64 câu cuộn tới cuối trên `1366×768` (`ui_shot_scroll_desktop.png`) & `360×768` (`ui_shot_scroll_narrow.png`), lưu & reload giữ đủ dữ liệu.
- **Review Claude cho `32c93d7`.** Sonnet 5.5 chốt bản vá với 0 lỗi chặn. Đánh giá màn hình hẹp của Claude dựa trên CSS và báo cáo test. Hai ảnh trong gói chỉ có đường dẫn cục bộ nên Claude chưa xem được ảnh.
- **Góp ý sau review.** Đã xác nhận `src/extension/study-tabs.js` vẫn ghi `elis:lastSubmittedInput` và mã chạy không còn đọc khóa này. Có thể dọn lệnh ghi cùng test liên quan khi sửa bộ định tuyến tab. `public/manifest.json` hiện không khai báo quyền `tabs`. Ghi nhận để cân nhắc khi làm sidebar ở Đợt 3 việc cho cuộn tiếp trang khi chạm cuối danh sách ở bố cục một cột và thêm số câu vào nhãn xác nhận ghi đè.

### 7. Mục còn thiếu bằng chứng tại Điểm dừng 2
- `chrome-devtools` MCP không kết nối được trong phiên Anti này (chỉ có `context7`, `firecrawl`, `windows-mcp`; đã thay bằng Chrome CDP trực tiếp trên `C:\Elis_Beta\dist`).
- Ca đi hết luồng trên **Edge** với video YouTube thật: **Sao chép prompt dịch → gửi Claude (hoặc AI thật) → dán JSON trả về → Kiểm tra & Lưu → mở lại** (thử video ngắn mặc định và video dài chọn tập).

### 8. Xử lý cảnh báo quyền YouTube khai báo trùng

- Chrome và Edge xét quyền host theo origin, bỏ qua phần `/embed/*`. Khai báo bắt buộc `https://www.youtube.com/embed/*` đã bao phủ origin của `https://www.youtube.com/*`. Bỏ mục `optional_host_permissions` bị trùng và giữ `scripting` là quyền tùy chọn. Luồng nút **Lấy phụ đề** tiếp tục kiểm tra và yêu cầu quyền qua API hiện có. [Quy tắc host](https://developer.chrome.com/docs/extensions/develop/concepts/match-patterns) · [API permissions](https://developer.chrome.com/docs/extensions/reference/api/permissions)
- Bộ kiểm tra build từ chối đúng manifest cũ còn quyền trùng. Sau khi sửa, build thành công 22 tệp và Chrome, Edge đều đạt 134/134 test. Edge trong profile thử riêng nạp extension unpacked với 0 cảnh báo cài đặt. API thật xác nhận origin YouTube có sẵn, `scripting` chưa được cấp trước khi bấm và hàm xin quyền hiện có cấp thành công sau khi bấm.

### 9. Prompt dịch giữ đúng người được nhắc tới

- Trong cảnh Gumball người dùng báo, AI dịch `them` thành “tụi con” và tự đưa quan hệ bố/con vào lời thoại. Prompt mới trong `src/translation/prompt.js` yêu cầu đọc các câu liền kề, xử lý nhiều lượt thoại trong cùng trường `vi`, giữ đại từ ngôi thứ ba và chỉ chọn cách xưng hô theo quan hệ khi lời thoại hoặc ghi chú có căn cứ. Mã câu và hợp đồng JSON giữ nguyên.
- Test sao chép prompt thất bại với bản cũ ở yêu cầu giữ ngôi thứ ba. Sau thay đổi, build 22 tệp và Chrome, Edge đều đạt 134/134. Ca test kiểm tra prompt thực sự được sao chép và JSON vẫn nhập được. Chất lượng bản dịch của cảnh Gumball cần đối chiếu lại bằng prompt mới gửi AI thật.
