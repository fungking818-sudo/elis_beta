# Elis M1 (M01) — Một tập học được

Trạng thái ngày 03/12/2026 · Đã triển khai [Đợt 1](../../m1-dot-1-thu-vien-srt.md) và [Đợt 2](../../m1-dot-2-prompt-json.md). Bản `4e880d3` có ảnh/thao tác clipboard đầu; bản `5f3de5e` và `b8de1a1` hoàn thiện polish giao diện và nhận xét Sonnet 5.5 (`0` lỗi chặn). Trên `b8de1a1`, Neon đã xác minh thực tế 3 ca A/B/C về nút **Sao chép prompt bổ sung** (đều đạt trên Chrome `dist`), chụp lại 3 ảnh `1366×768` mới (`ui_shot_b8de1a1_1_no_srt.png`, `ui_shot_b8de1a1_2_episode_no_json.png`, `ui_shot_b8de1a1_3_missing_preview.png`) để đối chiếu góp ý Perplexity (chưa đổi bố cục/màu/Thư viện theo phỏng đoán), và Sol (`task-1674`) đã bổ sung test hồi quy A/B/C vào `scripts/m1_dot2_cases.js`; bản build cuối đạt **125/125** test tự động trên cả Chrome và Edge. **Điểm dừng 2** còn nghiệm thu tay với Edge, video YouTube thật và kết quả từ AI thật trước khi sang Đợt 3.

Áp dụng [quy tắc làm việc của Elis](../../../AGENTS.md) và ghi các quyết định riêng của M01 vào đúng mục trong file này.

**Kết quả cần đạt.** Người học mở Elis và nạp link YouTube. Elis thử lấy phụ đề tiếng Anh và lưu lời thoại với mốc gốc. Khi chưa lấy được, người học dán phụ đề có mốc thời gian. Sau đó người học chọn tập, sao chép prompt cho AI, dán JSON trả về và xem Vietsub đúng lời. Khi chuyển sang tự dịch, người học thấy Engsub và ô nhập ở sidebar, rồi đóng và mở lại vẫn còn nháp.

**Nền triển khai.** Dùng extension Manifest V3, HTML/CSS và ES modules JavaScript hiện có. Tái sử dụng bộ phân tích link và trình phát M0. Dự kiến dùng IndexedDB để lưu video, tập, phiên bản SRT, bản dịch và nháp trên máy. Giữ quy trình build và test Python hiện có.

Tham chiếu [SRS tiếng Việt](../../../SRS-Extension-hoc-tieng-Anh-YouTube.md) · [kế hoạch tổng thể](2026-12-01-ke-hoach-trien-khai.md) · [bàn giao M0](../../m0-mot-tab-hoc.md).

## Quyết định giao diện và phạm vi

- Đề xuất `<h1>` là **Trang học Elis**, tiêu đề tab là **Trang học Elis**, tên ở trình quản lý extension là **Elis**. Dùng hướng dẫn **Mở popup Elis để nạp video** trong trạng thái trống hiện có. Khi đã có video, dành chỗ cho nội dung học. Sửa nhãn và mô tả ở mã nguồn `study.html` và `public/manifest.json`, rồi build lại `dist`.
- Bảng nhập mốc thử của M0 đã được gỡ. Trong M1, mốc từng câu lấy từ SRT. Người học chọn phạm vi tập theo các câu có sẵn. Nếu bổ sung AI gợi ý biên tập, dùng mã câu đầu/cuối để xác định phạm vi trên SRT và cho người học xác nhận trước khi lưu.
- Chọn tập giới hạn danh sách câu và nội dung gửi AI. Video vẫn phát liền mạch qua mọi cảnh. Chọn một câu hoặc bấm **Nghe lại** có thể tua đến câu theo thao tác của người học. Giữ nút **Tắt CC** cho phụ đề YouTube.
- Người học dán phụ đề SRT tiếng Anh có mốc thời gian hoặc chọn file SRT, bấm **Sao chép prompt dịch**, gửi cho AI họ chọn, rồi dán kết quả JSON vào Elis và bấm **Kiểm tra**.
- M1 gồm **Xem hiểu** và **Tự dịch**. Các bước nghe chép, chấm điểm và sổ lỗi thuộc M2. Tra từ, IPA, shadowing và ghi âm thuộc M3.

## Đợt 1 · Tên trang, thư viện và SRT

1. Đổi các nhãn của trang học và extension theo phần trên. Kiểm tra cả trang trống lẫn trang có video.
2. Lưu video theo YouTube ID, dùng lại từ thư viện mà không phải dán link nữa. Một video vẫn lưu được trước khi có SRT. Giữ một tab học mặc định như M0.
3. Nạp SRT UTF-8, xử lý BOM, dòng thoại nhiều hàng và mốc qua một giờ. Giữ thời gian tuyệt đối theo mili giây, phiên bản SRT và mã ổn định của từng câu.
4. Cho tạo và đổi tập theo câu đầu/cuối, xem trước phạm vi và các câu chạm biên. Nếu chưa có phụ đề hoặc file sai, hiển thị lỗi và bảo toàn dữ liệu đã lưu.

**Điểm dừng 1.** Build chạy. Mở cùng một video bằng link đầy đủ và link rút gọn chỉ có một mục thư viện. Một SRT mẫu dài trên một giờ có hai tập rời nhau. Mở lại extension vẫn thấy video, tập và đúng danh sách câu. SRT sai báo vị trí có thể sửa.

## Đợt 2 · Sao chép prompt và dán JSON

1. Chọn tập B rồi sao chép prompt gồm đúng các câu của B, mã câu, mốc gốc, hướng dẫn dịch theo ngữ cảnh và ghi chú xưng hô nếu có. Chia phần ở ranh giới câu khi vượt giới hạn. Lưu phạm vi câu và phiên bản SRT gắn với mỗi lượt xuất.
2. Dùng hợp đồng tối thiểu dưới đây. `exportId` nhận diện lượt xuất tương ứng với phiên bản SRT và phạm vi đã chọn. AI dịch trường `vi` và giữ nguyên các mã. Elis lấy mốc từ SRT đã lưu.

```json
{
  "exportId": "exp-01",
  "episodeId": "ep-b",
  "part": 1,
  "lines": [{ "id": "cue-142", "vi": "Dạo này bạn thế nào?" }]
}
```

3. Kiểm tra trước khi lưu. JSON hỏng, sai lượt xuất, sai tập, mã câu lạ hoặc trùng mã trong cùng một phản hồi phải báo rõ và giữ bản cũ. Nếu chỉ thiếu một số câu, cho xem trước phần hợp lệ và số câu thiếu, rồi tạo prompt bổ sung. Dán lại cùng kết quả không nhân bản. Nội dung đã dịch nếu thay đổi cần có xác nhận ghi đè.

**Điểm dừng 2.** Dịch đúng tập B qua một AI do người dùng chọn. Dán trực tiếp hai phần theo thứ tự ngược vẫn ghép đúng. Thử JSON sai cú pháp, sai tập, phản hồi từ phiên bản SRT cũ và dán lặp. Tập A giữ nguyên.

**Lượt nghiệm thu tay còn lại.** Trên Edge, mở video YouTube thật và kiểm tra nút chính lúc bị khóa, Bước 2–3 khi mở lúc chưa đủ điều kiện, rồi dán SRT và chọn tập. Sao chép prompt sang AI do người dùng chọn, dán JSON thật về Elis, kiểm tra, lưu và mở lại để xác nhận bản dịch. Ghi bản build và kết quả vào bàn giao Đợt 2.

### Chỉnh giao diện Đợt 2

- Khi mở video chưa có SRT, hiện ô **Dán phụ đề tiếng Anh có mốc thời gian** và nút **Lưu phụ đề** đầu cột công cụ. **Chọn file SRT** là lựa chọn phụ. Gập hai bước **Chọn tập** và **Dịch với AI**, ghi điều kiện để mở; khi người dùng tự mở một bước đang khóa, ẩn toàn bộ form/nút bên trong (`#step-episode-body` / `#step-translate-body`) và chỉ hiển thị một câu giải thích điều kiện mở. Nút `.primary:disabled` (như **Lưu tập**, **Sao chép prompt dịch** khi khóa) dùng nền/viền/chữ trung tính thay vì xanh mờ, để chỉ CTA đang bật mới nổi màu xanh chính. Hiện danh sách câu khi tập có câu để nghe lại.
- Khi đã lưu tập, tóm tắt hai bước đầu bằng số câu và tên tập thực tế, mở bước dịch; chuyển focus bàn phím sang tiêu đề bước vừa mở nếu thao tác tự gập bước đang chứa focus, và không ép gập Bước 1 nếu ô dán SRT đang có nháp chưa lưu. Cho mở lại từng bước và giữ văn bản đang nhập khi chỉ gập hoặc mở.
- Xếp các thao tác dịch theo thứ tự ghi chú xưng hô (tùy chọn), sao chép prompt (gập mặc định hộp **Xem prompt vừa tạo** sau khi sao chép thành công, tự mở khi bị chặn clipboard), **Dán kết quả từ AI**, **Kiểm tra**, xem trước, **Lưu bản dịch**. Giữ lựa chọn phần prompt và xác nhận ghi đè. Đánh dấu hộp **Câu còn thiếu** bằng viền cảnh báo (không dùng chữ đỏ dài), đặt nút **Sao chép prompt bổ sung** ngay trong hộp câu thiếu và đổi nhãn nút lưu thành **Lưu phần hợp lệ (thiếu N câu)** khi còn câu thiếu. Lỗi nhập hiện cạnh nút **Kiểm tra** và giữ nội dung đã dán.
- Đưa **Thư viện** lên đầu trang, gập **Nhật ký đo** mặc định (kèm gợi ý mở ở cuối trang bên trong hộp lỗi phát) và đổi nhãn nút thành **Sao chép log kỹ thuật**. Đặt nút phụ một chiều **Tắt CC** và thông báo lỗi phát cạnh video. Dùng bảng màu sáng/tối của Elis (`theme.css` đạt WCAG AA cho chữ phụ `--text-secondary`: `5.15:1` sáng trên nền thẻ / `5.7:1` nền chính; `6.48:1` tối trên nền thẻ / `7.26:1` nền chính). Giữ một tab học và phát liên tục khi thao tác trên panel; giữ nguyên trình phát chưa ghim ở Đợt 2 (cân nhắc thu nhỏ khung video ở Đợt 3).
- Khi bản xem trước có câu thiếu, hiện nút sao chép prompt bổ sung trong hộp câu thiếu. Khi đóng bản xem trước và tập còn câu cần dịch, hiện lại nút ở hàng thao tác. Bổ sung test hồi quy cho cả ba tình huống thoát từ bản xem trước thiếu 1 câu: (A) sửa thành JSON hỏng rồi bấm **Kiểm tra**, (B) chuyển sang tập khác còn câu chưa dịch, và (C) lưu phiên bản SRT mới (tạo prompt bổ sung dùng câu của phiên bản mới, hoặc khóa dịch khi tập cũ hết hiệu lực rồi mở lại sau khi chọn tập hợp lệ). Kiểm tra form khóa bằng bố cục thực tế trong trình duyệt sau khi mở rộng Bước 2–3.
- **Đối chiếu Perplexity trên 3 ảnh `b8de1a1` (`1366×768`):** Ba ảnh mới xác nhận màn hình chưa có SRT vừa gọn khung nhìn, màn hình đã chọn tập trước khi dán JSON hiện đúng một CTA xanh (`Sao chép prompt dịch`), còn khi mở xem trước thiếu câu cần cuộn `scrollY = 404px` để thấy đồng thời `Sao chép prompt bổ sung (1 câu)` và `Lưu phần hợp lệ (thiếu 1 câu)` (mất `332px` phía trên video). Nhận xét từ bản cũ về trùng nút bổ sung hoặc nhiều nút xanh đã hết hiệu lực. Chưa đổi bố cục, màu nút hay gập **Thư viện** trong Đợt 2; còn thiếu ảnh `b8de1a1` cho chế độ sáng, khung `360×768`, Bước 2–3 mở lúc khóa và bảng đối chiếu ghi đè.
- **Nghiệm thu giao diện.** Ở 1366×768, zoom 100%, chụp các trạng thái trên cùng bản build: (A) video đã sẵn sàng và chưa có SRT với ô dán đã mở khóa nhìn thấy ngay; (B1) giao diện sáng ngay sau khi lưu tập để thấy dòng tóm tắt Bước 1–2; (B) tập đã kiểm tra JSON hợp lệ còn thiếu câu để thấy hộp câu thiếu, nút bổ sung và nút `Lưu phần hợp lệ (thiếu N câu)`. Ghi vị trí nút lưu và lúc nào phải cuộn. Thử cửa sổ hẹp để kiểm tra cuộn ngang. Thử thiếu câu, trùng mã, xác nhận ghi đè, chuyển focus khi gập bước, gập/mở khi đang nhập và mở lại sau khi lưu. Đối chiếu Chrome/Edge, ghi riêng test tự động và thao tác thật.

## Bổ sung M01 trước Đợt 3 · Lấy phụ đề tiếng Anh từ YouTube

**Trạng thái.** Đã kiểm chứng thực tế cơ chế của `C:\english-ext\web-bridge.js`, `C:\english-ext\youtube-content.js` và `C:\english-ext\player.js` trên **Chrome thường có giao diện (`headed`)** (nạp `C:\english-ext` và giữ **Điểm dừng 2**, chưa viết code vào Elis). Đã tìm ra nhánh hoạt động qua **Bản chép lời (`transcript-segment-view-model`)**; sẵn sàng chốt đề xuất tích hợp trước khi giao Sol nếu bạn đồng ý cấp `optional_permissions` (`scripting`) + `optional_host_permissions` (`https://www.youtube.com/*`).

1. Người học nạp link YouTube từ popup Elis.
2. Khi video chưa có phụ đề tiếng Anh đã lưu, Elis thử lấy phụ đề và báo đang tìm, đã lấy được hoặc lý do chưa lấy được.
3. Khi lấy được, tự lưu lời thoại tiếng Anh cùng mốc đầu và cuối gốc (hoặc ghi rõ mốc cuối ước tính khi lấy từ Bản chép lời) theo thời gian tuyệt đối của video. Dùng lại dữ liệu đã lưu khi mở lại video.
4. Khi chưa lấy được hoặc thiếu mốc cần thiết, mở đường dán phụ đề có mốc thời gian để người học tiếp tục. Giữ dữ liệu đã lưu nếu lần lấy gặp lỗi.
5. Chọn tập, sao chép prompt sang AI, rồi dán JSON bản dịch về Elis để kiểm tra và lưu như Đợt 2.

**Kiểm chứng nguồn trước khi giao code (`C:\english-ext` trên Chrome thường có giao diện):**
- **Hai video đã thử trong cùng một tab:**
  1. `Ks-_Mh1QhMc` (*Your Body Language May Shape Who You Are | Amy Cuddy | TED*, `1263s`, 54 track gồm `en` thủ công & ASR).
  2. `aircAruvnKk` (*But what is a neural network? | Deep learning chapter 1*, `1120s`, 31 track gồm `en` thủ công & ASR) — chuyển từ `Ks-_Mh1QhMc` sang ngay trong **cùng tab** qua điều hướng SPA `yt-navigate`.
- **Kết quả từng nhánh (giống nhau trên cả 2 video):**
  - **JSON3 (`readTimedCaptions` → `/api/timedtext?fmt=json3`):** `HTTP 200` nhưng **`0` event / `0` câu** ở cả 2 video.
  - **Phụ đề đã nạp trong trình phát (`video.textTracks` / `nativeEnglishCaptions`):** `tracks: []` (`0` câu) ở cả 2 video.
  - **Bản chép lời (`ensureEnglishTranscript` / `visibleTranscript`, khớp thẻ `transcript-segment-view-model`):** **Đạt trên cả 2 video**, tự mở panel rồi đóng lại gọn:
    - `Ks-_Mh1QhMc` (dù đang hiện pre-roll ad `adShowing: true`, `allowAdWithMeta: true` vẫn đọc được `lengthSeconds = 1263`): **`169` dòng gốc → `168` câu sau lọc** (`0:00` `"Translator: Joseph Geni Reviewer: Morton Bast"`, `0:15` `"So I want to start by offering you a free no-tech life hack..."`, `0:28` `"But before I give it away..."`, cuối `20:40` `"They need their bodies, privacy and two minutes... Thank you."`).
    - `aircAruvnKk` (sau chuyển video cùng tab): **`129` dòng gốc → `129` câu** (`0:04` `"This is a 3. It's sloppily written..."`, `0:14` `"And I want you to take a moment..."`, cuối `18:25` `"All right thank you Lisha."`).
- **Mốc cuối gốc hay ước tính:** Bản chép lời YouTube chỉ trả mốc bắt đầu theo giây (`start_ms`), nên **`end_ms` là ước tính** (`lines[i + 1]?.start_ms` hoặc `min(durationMs, start_ms + 4500)` với câu cuối). JSON3/`textTracks` mới có mốc cuối gốc nhưng đều trả 0 câu ở 2 video thử nghiệm.
- **Đổi video ngay trong cùng tab (`videoId`):** Sau chuyển SPA sang `aircAruvnKk`, `window.ytInitialPlayerResponse.videoDetails.videoId` vẫn giữ ID cũ `Ks-_Mh1QhMc`, còn URL (`?v=aircAruvnKk`), `ytd-watch-flexy[video-id]` và `#movie_player.getPlayerResponse().videoDetails.videoId` đều cập nhật đúng `aircAruvnKk`. Nhờ `readYoutubePlayerMeta` kiểm tra `videoDetails.videoId === expected`, dữ liệu lấy đúng video mới không bị lệch.

**Đề xuất tích hợp vào Elis (trước bước 2 · Chọn tập):**
- **Quyền mở rộng tùy chọn (opt-in theo thao tác bấm):** Thêm `optional_permissions: ["scripting"]` và `optional_host_permissions: ["https://www.youtube.com/*"]` (giữ nguyên `permissions` / `host_permissions` mặc định hiện tại để không phá kiểm tra manifest M0/M1; cập nhật rule test nếu cho phép `optional_*`). Nếu người dùng từ chối cấp quyền, báo lý do và giữ nguyên ô dán/chọn file SRT.
- **Thứ tự thử nguồn phụ đề tiếng Anh:** Khi mở video chưa có SRT (hoặc bấm nút **Lấy phụ đề từ YouTube** ở Bước 1): tìm/mở tab `youtube.com/watch?v=<id>`, đối chiếu nghiêm `videoId` (`URL` + `ytd-watch-flexy[video-id]` + `#movie_player.getPlayerResponse()`), thử **JSON3** → **`video.textTracks`** → **Bản chép lời (`ytd-transcript-segment-renderer, transcript-segment-view-model`)**.
- **Lưu dữ liệu & đánh dấu độ chính xác mốc:** Chuyển kết quả thành cue nối tiếp (`dialogueOnly`, giữ mốc ms hợp lệ; không âm thầm bỏ dòng trùng mốc đầu nếu xử lý được hoặc giữ `end_ms > start_ms`), gọi `saveVideoSrt` để lưu vào IndexedDB ngay trước **Chọn tập**. Ghi rõ trạng thái ở Bước 1: nguồn lấy được (ví dụ `Bản chép lời YouTube · mốc kết thúc ước tính` hoặc `JSON3 · mốc gốc`), giữ nguyên dữ liệu cũ nếu lần lấy gặp lỗi và mở sẵn ô dán SRT/file SRT làm đường dự phòng. Giữ nguyên hoàn toàn luồng **Chọn tập → Sao chép prompt dịch → Dán JSON → Kiểm tra → Lưu** cho Vietsub. [YouTube Help](https://support.google.com/youtube/answer/15930243?hl=en) · [YouTube Data API](https://developers.google.com/youtube/data/reference/rest/v3/captions/download)

**Ca nghiệm thu trước khi sang Đợt 3.**

- **Lấy được phụ đề.** Nạp một video thật có phụ đề Anh. Kiểm tra lời thoại và mốc đầu/cuối với nguồn, chọn vài câu để nghe lại. Mở lại video và xác nhận dùng đúng dữ liệu đã lưu.
- **Chưa lấy được.** Thử video thiếu phụ đề Anh và lỗi lấy nguồn. Kiểm tra thông báo, ô dán vẫn dùng được và dữ liệu đã lưu được bảo toàn. Dán SRT Anh hợp lệ và kiểm tra chọn tập.
- **Đi hết luồng.** Trên Edge, dùng video thật và phụ đề đã nạp để chọn tập, gửi prompt sang AI thật, dán JSON trả về, lưu và mở lại đúng tập. Gộp lượt này với nghiệm thu tay còn mở của Điểm dừng 2.

## Đợt 3 · Xem hiểu, tự dịch và học tiếp

1. **Xem hiểu** hiện Vietsub sát mép dưới bên trong khung video theo mốc SRT. Đồng bộ khi người học tua, tạm dừng và phát lại. Câu chưa dịch có trạng thái rõ ràng.
2. **Tự dịch** hiện Engsub sát mép dưới bên trong khung video. Sidebar bên phải hiện mốc, câu Anh và ô điền tiếng Việt theo từng câu. Trong lúc làm, ẩn Vietsub, nghĩa từ, cách đọc và IPA. Cho tua tới câu bằng sidebar.
3. Tự lưu nháp theo video, tập và câu. Khôi phục tập, chế độ, câu đang làm và bản nháp khi mở lại. Chỉ hiện **Đã lưu** khi dữ liệu đã ghi thành công.
4. **Nguyên tắc giao diện theo nghiên cứu (Đợt 3):**
   - Khung phụ đề sát mép dưới bên trong video tối đa 2 dòng ngắn trên nền đen bán trong suốt (`rgba(0,0,0,0.7–0.8)`), cỡ chữ co giãn theo khung hình (khoảng `clamp(15px, 2.2vw, 20px)`).
   - Mỗi chế độ chỉ hiển thị đúng một ngôn ngữ phụ đề (Redundancy Principle): **Xem hiểu** chỉ hiện Vietsub trong video; **Tự dịch** chỉ hiện Engsub trong video, ẩn hoàn toàn Vietsub, nghĩa từ, cách đọc và IPA ở sidebar cho tới khi người học tự nhập đáp án hoặc bấm bỏ qua (Retrieval Practice).
   - Sidebar **Tự dịch** đặt ô nhập gọn theo từng câu ngay cạnh video (Spatial Contiguity), báo trạng thái lưu theo thời gian thực (**Đã lưu nháp** / **Đã lưu** chỉ sau khi ghi thành công), tô sáng câu đang phát (Signaling) nhưng tạm dừng tự cuộn khi người học đang gõ, và giữ focus trong ô nhập khi bấm **Nghe lại** (kèm phím tắt nghe lại).

**Điểm dừng 3.** Dùng video YouTube thật có hai tập. Đi hết luồng chọn B → lấy JSON từ AI → dán → xem Vietsub đúng câu → tự dịch → mở lại đúng nháp. Đối chiếu Chrome và Edge. Kiểm tra tab M0, **Tắt CC** và phát liền mạch vẫn dùng được.

## Điều phối và bàn giao M01

- Neon High dùng `agy-orchestrator` để điều phối và `ui-ux-pro-max` khi xử lý giao diện. Đọc diff tại repo chung. Dùng `understand-diff` khi cần lần theo ảnh hưởng giữa các mô-đun. Dùng Chrome DevTools MCP khi kết nối được hoặc dùng Chrome CDP khi phù hợp. Tra Context7 hoặc Firecrawl khi cần tài liệu cụ thể.
- Áp dụng cách phân việc trong `AGENTS.md`. Khi cần Sol, dùng một job mới qua `codex exec` với `gpt-6.2-sol`, reasoning high và `$codex-62-sol`. Người triển khai chạy test logic liên quan. Neon kiểm tra thay đổi và phụ trách các ca Chrome/Edge của đợt. Nếu CLI bị chặn, lưu brief gọn trong `SOL_BRIEF.md`.
- Khi có mục cần Sonnet 5.5 rà, chuẩn bị `SONNET_REVIEW.md` ngắn gồm tiêu chí, diff liên quan, kết quả test của bản đang review và câu hỏi. Người dùng tự copy qua Claude và dán phản hồi về. Yêu cầu trả lời ngắn trong chat. Neon đối chiếu phản hồi với mã trước khi giao vá.
- Khi bàn giao, cập nhật mục của đợt và gửi `TOKEN_REPORT` theo `AGENTS.md`. Với job Sol, thêm mã job, session mới hay resume và ghi rõ usage theo job hay tích lũy. Khi dừng giữa chừng, ghi bước tiếp theo và bằng chứng còn thiếu trong `HANDOFF.md`.

## Prompt Đợt 1 đã dùng (lưu tham khảo)

```text
Triển khai M1 Đợt 1 của Elis tại C:\Elis_Beta. Neon High dùng skill agy-orchestrator, đọc SRS và kế hoạch 2026-12-03-m1-trang-hoc-elis.md. Kiểm tra git status và commit nền. Chỉ triển khai Đợt 1 rồi bàn giao để tôi nghiệm thu.

1. Giao code cho Codex
Neon chốt brief và tiêu chí nghiệm thu. Gọi Codex CLI bằng codex exec trong repo, chọn gpt-6.2-sol, reasoning high, sandbox workspace-write, và đưa tên skill $codex-62-sol vào brief. Sol là người duy nhất sửa code và test. Ghi mã task/session, theo dõi đến khi Sol trả diff và log test. Nếu CLI không chạy được, báo lỗi cụ thể và xuất SOL_BRIEF.md để tôi chuyển tay. Nếu đang dùng /swarm, ghi trên Board rằng Sol chạy qua Codex CLI.

2. Hành vi và ca nghiệm thu
- Tiêu đề trang và tab là “Trang học Elis”, tên extension là “Elis”. Hướng dẫn mở popup xuất hiện ở trạng thái trống.
- Lưu video từ popup và mở lại từ thư viện. Nhập link đầy đủ, link youtu.be và ID của cùng video phải cho đúng một mục thư viện. Vẫn lưu được video trước khi có SRT.
- Nạp SRT tiếng Anh UTF-8, kể cả BOM, câu nhiều dòng và timestamp qua một giờ. Lưu phiên bản SRT, mã câu ổn định và mốc mili giây. Cho chọn câu đầu/cuối để tạo tập và xem trước lời thuộc tập.
- Thử hai tập rời nhau trên cùng video, đóng rồi mở lại và kiểm tra danh sách câu từng tập. Nạp SRT lỗi phải báo vị trí lỗi và bảo toàn dữ liệu trước đó. Kiểm tra lại một tab học mặc định, Tắt CC và phát liền mạch.
- Sao chép prompt dịch và dán JSON là Đợt 2. Vietsub và sidebar tự dịch là Đợt 3. Chờ tôi duyệt Đợt 1 trước khi chuyển đợt.

3. Skills và MCP
Neon dùng ui-ux-pro-max cho giao diện thư viện, nhập SRT và chọn tập, theo bảng màu sáng/tối hiện có. Dùng git diff để rà thay đổi, thêm understand-diff nếu cần lần theo ảnh hưởng giữa các mô-đun. Dùng Context7 khi cần tra API, Firecrawl khi cần đọc một trang tài liệu chính thức công khai. Dùng chrome-devtools nếu phiên Anti có tool hoạt động để kiểm tra DOM, console và thao tác trên bản dist. Chỉ báo đã dùng MCP khi có kết quả thực tế. Nếu DevTools không kết nối, tiếp tục bằng bộ kiểm thử repo và ghi rõ ca trình duyệt nào còn thiếu bằng chứng.

4. Review bắt buộc bằng Claude Web
Khi có diff và log test của cùng bản sửa, Neon dùng /browser mở claude.ai trong trình duyệt tích hợp, tạo chat và xác nhận model hiển thị là Sonnet 5.5. Chỉ dùng đường Claude Web cho bước này. Chuẩn bị SONNET_REVIEW.md gồm tiêu chí Đợt 1, phiên bản đang review, diff hoặc file liên quan, log test và câu hỏi. Nhờ Sonnet tập trung vào mất dữ liệu khi SRT lỗi, sai mốc/mã câu, trùng video, hồi quy player và các ca test còn thiếu. Neon đối chiếu từng phát hiện với code, giao Sol sửa điểm đã xác nhận và chạy lại test.

5. Nếu Claude Web hết lượt giữa chừng
Lưu ngay vào SONNET_REVIEW.md phần đã rà, phát hiện đã nhận, mục còn mở và bước kế tiếp. Báo ngay trong chat Anti “Claude Web đã hết lượt ở [mục]. Tôi đã lưu SONNET_REVIEW.md. Bạn đổi tài khoản trong trình duyệt tích hợp rồi nhắn continue.” Tạm dừng bước Claude để tôi tự đổi tài khoản. Khi tôi nhắn continue, xác nhận lại Sonnet 5.5, mở chat mới nếu cần và gửi bản bàn giao mới nhất để rà tiếp. Nếu vướng đăng nhập, xác minh, thiếu model hoặc không đọc được phản hồi, báo đúng nguyên nhân và giữ gói review.

6. Bàn giao
Neon kiểm tra diff cuối, chạy build và bộ test repo, đối chiếu từng ca với bằng chứng Chrome/Edge. Cập nhật Markdown, commit đúng file của đợt và push GitHub. Báo mã task Sol, file đã sửa, lệnh và kết quả test, kết quả Claude, ca chưa xác minh, commit và trạng thái push. Nếu còn dang dở, cập nhật HANDOFF.md để tôi gửi lại ChatGPT nghiệm thu.
```
