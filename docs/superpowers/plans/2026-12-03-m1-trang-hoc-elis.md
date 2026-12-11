# Elis M1 (M01) — Một tập học được

**Trạng thái ngày 05/12/2026.** Đã chốt triển khai M01 ở bản mã `ba38f2f` trên `origin/master`. Hoàn tất [Đợt 1](../../m1-dot-1-thu-vien-srt.md), [Đợt 2](../../m1-dot-2-prompt-json.md), tự nạp bản chép lời YouTube và Đợt 3. Bản build có 37 tệp, Chrome và Edge đều đạt `199/199`. Xem mục **Tổng kết M01** để biết phạm vi và bằng chứng của bản cuối.

Áp dụng [quy tắc làm việc của Elis](../../../AGENTS.md) và ghi các quyết định riêng của M01 vào đúng mục trong file này.

**Kết quả cần đạt.** Người học nạp link YouTube. Elis tự lấy và lưu phụ đề tiếng Anh. Trong luồng dịch, người học sao chép prompt sang AI và dán JSON AI trả về vào Elis. Có thể chọn tập khi cần đổi phạm vi. Khi chuyển sang tự dịch, người học thấy Engsub và ô nhập ở sidebar, rồi đóng và mở lại vẫn còn nháp.

**Nền triển khai.** Dùng extension Manifest V3, HTML/CSS và ES modules JavaScript hiện có. Tái sử dụng bộ phân tích link và trình phát M0. Dự kiến dùng IndexedDB để lưu video, tập, phiên bản SRT, bản dịch và nháp trên máy. Giữ quy trình build và test Python hiện có.

Tham chiếu [SRS tiếng Việt](../../../SRS-Extension-hoc-tieng-Anh-YouTube.md) · [kế hoạch tổng thể](2026-12-01-ke-hoach-trien-khai.md) · [bàn giao M0](../../m0-mot-tab-hoc.md).

## Quyết định giao diện và phạm vi

- Đề xuất `<h1>` là **Trang học Elis**, tiêu đề tab là **Trang học Elis**, tên ở trình quản lý extension là **Elis**. Dùng hướng dẫn **Mở popup Elis để nạp video** trong trạng thái trống hiện có. Khi đã có video, dành chỗ cho nội dung học. Sửa nhãn và mô tả ở mã nguồn `study.html` và `public/manifest.json`, rồi build lại `dist`.
- Bảng nhập mốc thử của M0 đã được gỡ. Trong M1, mốc từng câu lấy từ phụ đề tiếng Anh đã lưu. Người học chọn phạm vi tập theo các câu có sẵn. Nếu bổ sung AI gợi ý biên tập, dùng mã câu đầu/cuối để xác định phạm vi và cho người học xác nhận trước khi lưu.
- Chọn tập giới hạn danh sách câu và nội dung gửi AI. Video vẫn phát liền mạch qua mọi cảnh. Chọn một câu hoặc bấm **Nghe lại** có thể tua đến câu theo thao tác của người học. Giữ nút **Tắt CC** cho phụ đề YouTube.
- Giao diện dịch tập trung vào **Sao chép prompt dịch** và **Dán kết quả từ AI**. Elis tự nạp phụ đề Anh. Người học gửi prompt đã sao chép cho AI họ chọn, rồi dán JSON trả về để kiểm tra và lưu.
- M1 gồm **Xem hiểu** và **Tự dịch**. Các bước nghe chép, chấm điểm và sổ lỗi thuộc M2. Tra từ, IPA, shadowing và ghi âm thuộc M3.

## Đợt 1 · Tên trang, thư viện và SRT

1. Đổi các nhãn của trang học và extension theo phần trên. Kiểm tra cả trang trống lẫn trang có video.
2. Lưu video theo YouTube ID, dùng lại từ thư viện mà không phải dán link nữa. Một video vẫn lưu được trước khi có SRT. Giữ một tab học mặc định như M0.
3. Nạp SRT UTF-8, xử lý BOM, dòng thoại nhiều hàng và mốc qua một giờ. Giữ thời gian tuyệt đối theo mili giây, phiên bản SRT và mã ổn định của từng câu.
4. Cho tạo và đổi tập theo câu đầu/cuối, xem trước phạm vi và các câu chạm biên. Nếu chưa có phụ đề hoặc file sai, hiển thị lỗi và bảo toàn dữ liệu đã lưu.

**Điểm dừng 1.** Build chạy. Mở cùng một video bằng link đầy đủ và link rút gọn chỉ có một mục thư viện. Một SRT mẫu dài trên một giờ có hai tập rời nhau. Mở lại extension vẫn thấy video, tập và đúng danh sách câu. SRT sai báo vị trí có thể sửa.

## Đợt 2 · Sao chép prompt và dán JSON

1. Chọn tập B rồi sao chép prompt gồm đúng các câu của B, mã câu, mốc gốc, hướng dẫn dịch theo ngữ cảnh và ghi chú xưng hô nếu có. Chia phần ở ranh giới câu khi vượt giới hạn. Lưu phạm vi câu và phiên bản SRT gắn với mỗi lượt xuất.
   - Prompt yêu cầu dùng các câu liền kề để hiểu lời đáp, giữ đủ lượt thoại trong cùng trường `vi` nếu một mã câu gộp nhiều người nói, và giữ đúng vai của đại từ. Cách xưng hô theo quan hệ nhân vật cần dựa vào lời thoại hoặc ghi chú. Khi thiếu căn cứ, dùng cách gọi trung tính.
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

**Lượt nghiệm thu tay còn lại.** Gộp vào ca đi hết luồng tự nạp phụ đề ở mục bổ sung bên dưới. Trên Edge, mở video YouTube thật, chờ Elis tự lấy phụ đề, sao chép prompt sang AI do người dùng chọn, dán JSON thật, kiểm tra, lưu và mở lại. Ghi bản build và kết quả vào bàn giao Đợt 2.

### Chỉnh giao diện Đợt 2

Phần này ghi lại giao diện của bản Đợt 2 đã bàn giao. Luồng phụ đề và thao tác trên trang học ở bản kế tiếp áp dụng mục **Bổ sung M01 trước Đợt 3**.

- Khi mở video chưa có SRT, hiện ô **Dán phụ đề tiếng Anh có mốc thời gian** và nút **Lưu phụ đề** đầu cột công cụ. **Chọn file SRT** là lựa chọn phụ. Gập hai bước **Chọn tập** và **Dịch với AI**, ghi điều kiện để mở; khi người dùng tự mở một bước đang khóa, ẩn toàn bộ form/nút bên trong (`#step-episode-body` / `#step-translate-body`) và chỉ hiển thị một câu giải thích điều kiện mở. Nút `.primary:disabled` (như **Lưu tập**, **Sao chép prompt dịch** khi khóa) dùng nền/viền/chữ trung tính thay vì xanh mờ, để chỉ CTA đang bật mới nổi màu xanh chính. Hiện danh sách câu khi tập có câu để nghe lại.
- Khi đã lưu tập, tóm tắt hai bước đầu bằng số câu và tên tập thực tế, mở bước dịch; chuyển focus bàn phím sang tiêu đề bước vừa mở nếu thao tác tự gập bước đang chứa focus, và không ép gập Bước 1 nếu ô dán SRT đang có nháp chưa lưu. Cho mở lại từng bước và giữ văn bản đang nhập khi chỉ gập hoặc mở.
- Xếp các thao tác dịch theo thứ tự ghi chú xưng hô (tùy chọn), sao chép prompt (gập mặc định hộp **Xem prompt vừa tạo** sau khi sao chép thành công, tự mở khi bị chặn clipboard), **Dán kết quả từ AI**, **Kiểm tra**, xem trước, **Lưu bản dịch**. Giữ lựa chọn phần prompt và xác nhận ghi đè. Đánh dấu hộp **Câu còn thiếu** bằng viền cảnh báo (không dùng chữ đỏ dài), đặt nút **Sao chép prompt bổ sung** ngay trong hộp câu thiếu và đổi nhãn nút lưu thành **Lưu phần hợp lệ (thiếu N câu)** khi còn câu thiếu. Lỗi nhập hiện cạnh nút **Kiểm tra** và giữ nội dung đã dán.
- Đưa **Thư viện** lên đầu trang, gập **Nhật ký đo** mặc định (kèm gợi ý mở ở cuối trang bên trong hộp lỗi phát) và đổi nhãn nút thành **Sao chép log kỹ thuật**. Đặt nút phụ một chiều **Tắt CC** và thông báo lỗi phát cạnh video. Dùng bảng màu sáng/tối của Elis (`theme.css` đạt WCAG AA cho chữ phụ `--text-secondary`: `5.15:1` sáng trên nền thẻ / `5.7:1` nền chính; `6.48:1` tối trên nền thẻ / `7.26:1` nền chính). Giữ một tab học và phát liên tục khi thao tác trên panel; giữ nguyên trình phát chưa ghim ở Đợt 2 (cân nhắc thu nhỏ khung video ở Đợt 3).
- Khi bản xem trước có câu thiếu, hiện nút sao chép prompt bổ sung trong hộp câu thiếu. Khi đóng bản xem trước và tập còn câu cần dịch, hiện lại nút ở hàng thao tác. Bổ sung test hồi quy cho cả ba tình huống thoát từ bản xem trước thiếu 1 câu: (A) sửa thành JSON hỏng rồi bấm **Kiểm tra**, (B) chuyển sang tập khác còn câu chưa dịch, và (C) lưu phiên bản SRT mới (tạo prompt bổ sung dùng câu của phiên bản mới, hoặc khóa dịch khi tập cũ hết hiệu lực rồi mở lại sau khi chọn tập hợp lệ). Kiểm tra form khóa bằng bố cục thực tế trong trình duyệt sau khi mở rộng Bước 2–3.
- **Đối chiếu Perplexity trên 3 ảnh `b8de1a1` (`1366×768`):** Ba ảnh mới xác nhận màn hình chưa có SRT vừa gọn khung nhìn, màn hình đã chọn tập trước khi dán JSON hiện đúng một CTA xanh (`Sao chép prompt dịch`), còn khi mở xem trước thiếu câu cần cuộn `scrollY = 404px` để thấy đồng thời `Sao chép prompt bổ sung (1 câu)` và `Lưu phần hợp lệ (thiếu 1 câu)` (mất `332px` phía trên video). Nhận xét từ bản cũ về trùng nút bổ sung hoặc nhiều nút xanh đã hết hiệu lực. Chưa đổi bố cục, màu nút hay gập **Thư viện** trong Đợt 2; còn thiếu ảnh `b8de1a1` cho chế độ sáng, khung `360×768`, Bước 2–3 mở lúc khóa và bảng đối chiếu ghi đè.
- **Nghiệm thu giao diện.** Ở 1366×768, zoom 100%, chụp các trạng thái trên cùng bản build: (A) video đã sẵn sàng và chưa có SRT với ô dán đã mở khóa nhìn thấy ngay; (B1) giao diện sáng ngay sau khi lưu tập để thấy dòng tóm tắt Bước 1–2; (B) tập đã kiểm tra JSON hợp lệ còn thiếu câu để thấy hộp câu thiếu, nút bổ sung và nút `Lưu phần hợp lệ (thiếu N câu)`. Ghi vị trí nút lưu và lúc nào phải cuộn. Thử cửa sổ hẹp để kiểm tra cuộn ngang. Thử thiếu câu, trùng mã, xác nhận ghi đè, chuyển focus khi gập bước, gập/mở khi đang nhập và mở lại sau khi lưu. Đối chiếu Chrome/Edge, ghi riêng test tự động và thao tác thật.

## Bổ sung M01 trước Đợt 3 · Lấy phụ đề tiếng Anh từ YouTube

**Trạng thái.** Đã triển khai, vá lỗi panel thực tế trên YouTube và kiểm chứng trên Chrome & Edge (nền `533ad37`, dùng lại bằng chứng nguồn tại `f2f840f`). Còn nghiệm thu tay trên Edge (bấm hộp thoại cấp quyền hệ điều hành + video thật + JSON AI thật) trước khi chốt sang Đợt 3.

1. Người học nạp link YouTube từ popup Elis.
2. Elis dùng phụ đề đã lưu cho đúng video. Nếu chưa có, Elis tự thử lấy phụ đề Anh khi có quyền và báo đang lấy, đã lấy được hoặc lý do chưa lấy được. Nếu cần quyền lần đầu, hiển thị thao tác cấp quyền và tự tiếp tục ngay khi người dùng đồng ý.
3. Elis tự lưu lời thoại và mốc tuyệt đối theo video. Với Bản chép lời, ghi rõ mốc kết thúc là ước tính.
4. Nếu thiếu phụ đề Anh, thiếu quyền hoặc lấy thất bại, hiện đúng lý do và thao tác **Thử lại** khi có thể. Người học vẫn xem được video và dữ liệu cũ được bảo toàn. Bỏ ô dán, nút lưu phụ đề thủ công và nút chọn file SRT khỏi giao diện học, kể cả khi lấy thất bại.
5. Khi có phụ đề, dùng tập đang chọn nếu còn hợp lệ. Nếu chưa có tập và phụ đề vừa một prompt theo giới hạn hiện có, dùng toàn bộ đoạn làm phạm vi mặc định. Với video dài, cho chọn phạm vi khi cần. Hiện **Sao chép prompt dịch** và **Dán kết quả từ AI**. Ô dán nhận JSON Claude hoặc AI khác trả về. Dùng bước kiểm tra và lưu của Đợt 2 để bảo vệ bản dịch đã lưu.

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

**Phạm vi tích hợp Elis.**

- **Nguồn đã kiểm chứng.** Tích hợp Bản chép lời trước. Tham khảo `readYoutubePlayerMeta` trong `C:\english-ext\web-bridge.js` và `visibleTranscript` / `ensureEnglishTranscript` trong `C:\english-ext\youtube-content.js`. Dùng lại tab YouTube đúng video khi có. Xác minh `videoId` lúc đọc và trước khi lưu để kết quả đến muộn sau khi chuyển video được loại bỏ. JSON3 và `textTracks` đã trả 0 câu trên hai video thử, để ngoài lượt triển khai này.
- **Quyền.** Neon kiểm tra quyền tối thiểu cần trên Chrome và Edge. Chỉ yêu cầu quyền còn thiếu qua thao tác của người dùng và giới hạn vào YouTube. Nếu quyền bị từ chối, báo lý do và giữ trình phát dùng được.
- **Lưu và dịch.** Chuẩn hóa lời thoại thành cue có mốc mili giây hợp lệ, lưu qua `saveVideoSrt` trong `src/storage/library.js` và hiển thị **Bản chép lời YouTube · mốc kết thúc ước tính**. Dùng lại các cue, tập và bản dịch đã lưu. SRT vẫn có thể là định dạng nội bộ của bộ lưu và dữ liệu kiểm thử. Giao diện người học dùng dữ liệu lấy tự động và ô dán JSON.
- **Giao việc.** Neon giao một job Sol High theo `AGENTS.md`. Brief dẫn tới hai hàm lấy bản chép lời ở bản tham chiếu, `saveVideoSrt`, Bước 1–3 trong `study.html` / `src/study.js` và các test bị ảnh hưởng. Dùng lại kết quả thử tại `f2f840f` để bắt đầu triển khai, rồi chạy ca tích hợp trên bản Elis mới.

**Ca nghiệm thu trước khi sang Đợt 3.**

- **Lấy được phụ đề.** Nạp video thật có phụ đề Anh và xác nhận số câu xuất hiện sau khi Elis tự lấy. Bấm **Nghe lại** vài câu và đối chiếu mốc bắt đầu với bản chép lời. Kiểm tra nhãn ước tính, mở lại để xác nhận dùng dữ liệu đã lưu và chuyển video trong cùng tab để kiểm tra đúng lời thoại.
- **Chưa lấy được.** Thử thiếu phụ đề Anh, lỗi lấy nguồn và từ chối quyền. Kiểm tra thông báo, video vẫn xem được và dữ liệu cũ được giữ. Kiểm tra ô dán/chọn SRT đã được gỡ ở cả trạng thái lấy được và chưa lấy được.
- **Đi hết luồng.** Trên Edge, dùng video thật để tự lấy phụ đề, sao chép prompt, dán JSON từ AI thật, lưu và mở lại đúng bản dịch. Thử đoạn ngắn dùng phạm vi mặc định và video dài cho chọn tập. Gộp với lượt nghiệm thu tay còn mở của Điểm dừng 2.
- **Ca fixture.** Kiểm tra trạng thái đang lấy, tự lưu và mở Bước 3 với tập **Toàn bộ video**, mở Bước 2 với video dài, mở lại phụ đề đã lưu, cấp hoặc từ chối quyền, lỗi nguồn và thử lại. Loại dữ liệu sai video hoặc phản hồi cũ khi đổi video. Kiểm tra không ghi đè phụ đề do phiên khác đã lưu trong lúc chờ và dọn tab YouTube tạm.
- **Gói extension.** Bắt buộc đúng quyền tùy chọn `scripting` và `https://www.youtube.com/*`. Từ chối gói chứa các ID nhập SRT thủ công trong trang học. Kiểm tra lại màu và focus theo theme ở hai chế độ sáng và tối.

**Bàn giao triển khai & kiểm chứng M01.**

- `src/subtitles/youtube.js`: đọc `#movie_player?.getPlayerResponse()` đối chiếu đúng `videoId`, mở rộng/đọc Bản chép lời tiếng Anh qua DOM (`ytd-transcript-segment-renderer, transcript-segment-view-model`), tái dùng tab `/watch` đúng video (tạo tab `/watch` tạm cho link Shorts/embed rồi đóng sau khi đọc), chuẩn hóa cue với mốc kết thúc ước tính qua `buildTranscriptSrt`. Trong kiểm chứng Chrome có giao diện trên `dist/`, Neon phát hiện panel YouTube mới (`PAmodern_transcript_view`) bỏ `target-id*="transcript"` khi mở và không có `<ytd-transcript-footer-renderer>`, đã vá trực tiếp bộ chọn `panel()` và `unlabeledAttempts` trong `src/subtitles/youtube.js`.
- `src/study.js`, `study.html`, `study.css`: chuyển Bước 1 sang tự nạp phụ đề khi chưa có dữ liệu (cấp quyền `#grant-youtube-subtitles`, thử lại `#fetch-youtube-subtitles`), gỡ bỏ hoàn toàn `#srt-paste`, `#srt-file`, `#save-pasted-srt`, hiển thị `Bản chép lời YouTube · mốc kết thúc ước tính`, tự tạo tập mặc định **Toàn bộ video** để mở thẳng Bước 3 khi vừa một prompt (hoặc mở Bước 2 khi video dài).
- `src/storage/library.js`: thêm khóa giao dịch `onlyIfMissing`, `onlyIfNoCurrentEpisode`, `isCurrent` để bảo toàn dữ liệu khi chuyển video hoặc có phiên khác ghi trước.
- `public/manifest.json`, `scripts/build.py`, `scripts/test_m0.py`, `scripts/m1_cases.js`, `scripts/m1_dot2_cases.js`: thêm `optional_permissions: ["scripting"]` và `optional_host_permissions: ["https://www.youtube.com/*"]`, kiểm tra từ chối các ID nhập SRT thủ công, cập nhật & bổ sung bộ test fixture YouTube.
- **Kết quả kiểm chứng bản cuối (`m1_dot2_ui_unit_test.log`, sandbox bật):**
  - `python scripts/build.py`: Exit `0`, đóng gói và xác thực **22 tệp** trong `C:\Elis_Beta\dist` (`icacls` Exit `0`).
  - **Chrome `158.0.8127.91`** (`python -X utf8 scripts/test_m0.py`): **`135 passed, 0 failed`**.
  - **Edge `158.0.4370.45`** (`M0_CHROME` trỏ Edge): **`135 passed, 0 failed`**.
  - **Chrome có giao diện trên `C:\Elis_Beta\dist`:** Mở `study.html?v=aircAruvnKk&source=popup` xác nhận không có `#srt-paste`/`#srt-file`/`#save-pasted-srt`, hiện nút cấp quyền `#grant-youtube-subtitles`, `0` lỗi console; chạy hàm trích xuất của `dist/src/subtitles/youtube.js` trên YouTube thật (`Ks-_Mh1QhMc` `169` dòng → chuyển SPA cùng tab sang `aircAruvnKk` `129` dòng, chặn ID cũ `Ks-_Mh1QhMc`), lưu qua `buildTranscriptSrt` + `saveVideoSrt` và mở lại `study.html` hiển thị `Bản chép lời YouTube · mốc kết thúc ước tính · v1 · 129 câu · 00:18:29.500`.
- **Còn thiếu bằng chứng để chốt Điểm dừng 2 (chưa giao Sol làm Đợt 3):** Đã dùng lại bằng chứng tự lấy phụ đề trên Edge của người dùng (và bằng chứng `05b1a28`); hiện còn thiếu ca đi hết luồng trên **Edge** với video thật: **Sao chép prompt dịch → gửi Claude (hoặc AI thật) → dán JSON trả về → Kiểm tra & Lưu → mở lại** (thử video ngắn dùng phạm vi mặc định và video dài chọn tập).
- **Lượt vá nhỏ nhãn nút (trên nền `e750905`, `0` job Sol):** Neon sửa trực tiếp `#grant-youtube-subtitles` từ `Cấp quyền lấy phụ đề YouTube` thành **Lấy phụ đề** trong `study.html` và cập nhật assertion trong `scripts/m1_cases.js` & `scripts/m1_dot2_cases.js`; build lại `dist/` (`22` tệp) và chạy lại bộ test **Chrome `135/135`** & **Edge `135/135`** (`m1_dot2_ui_unit_test.log`).

**TOKEN_REPORT M01 (bản bổ sung trước Đợt 3)**
- `task-1800` (`01a23bcb-9b28-7940-8875-755499c2ddbe`, nền `533ad37`) | Tích hợp tự lấy Bản chép lời YouTube & gỡ UI nhập SRT | session mới (`3` agent con nội bộ) | `2967750` input (`2845952` cached, `121798` không cache) | `17291` output | `42` tool calls | đạt kiểm tra tĩnh (`node --check`, `git diff --check`)
- Neon (lượt `e750905`) | Đổi nhãn `#grant-youtube-subtitles` → **Lấy phụ đề** (`study.html`, `m1_cases.js`, `m1_dot2_cases.js`), build `22` tệp, chạy Chrome/Edge `135/135`; giữ Điểm dừng 2 chờ ca copy prompt → Claude → dán JSON → lưu → mở lại trước khi giao Đợt 3 | không có số liệu | `0` agent con | 1 lượt sửa nhỏ | đạt `135/135` Chrome & Edge

### Bản vá trước Đợt 3 · Ô link popup và khung cuộn

- Mỗi lần mở popup, ô link bắt đầu trống, kể cả khi đang xem video vừa nạp, một video YouTube khác hoặc đang ở trang học. Người dùng dán link mới, bấm Enter hoặc **Mở trang học**. Giữ link vừa nhập khi gửi thất bại để sửa và thử lại. Trước khi vá, tái hiện ca nạp video A, chuyển sang B rồi mở popup trên Chrome hoặc Edge thật. `prefill()` trong `src/popup.js` hiện tự điền URL từ tab khi ID khác video vừa nạp. Kiểm tra URL thực tế trong ca tái hiện để phân biệt tự điền video B với việc link A còn sót.
- **Danh sách câu của tập đang chọn** và **Xem trước bản dịch** có giới hạn chiều cao theo cửa sổ và cuộn dọc bên trong. Giữ tiêu đề, tóm tắt, xác nhận ghi đè khi có và nút **Lưu bản dịch** hoặc **Lưu phần hợp lệ** ngoài vùng cuộn danh sách. Người học vẫn cuộn được tới câu cuối và thao tác bằng bàn phím. Các hộp danh sách câu thiếu và câu ghi đè cũng cần giới hạn chiều cao nếu danh sách dài.
- Nghiệm thu popup khi mở cùng video, đổi video trong cùng tab, đổi qua tab YouTube khác và mở ở trang học. Dán link mới rồi Enter phải mở đúng video trong một tab học. Nghiệm thu giao diện với bản dịch khoảng 64 câu trên màn hình thường và cửa sổ hẹp. Cuộn tới câu cuối trong hai khung, kiểm tra nút lưu vẫn ngoài vùng cuộn và xác nhận ghi đè vẫn bắt buộc khi có xung đột. Kiểm tra bàn phím và lưu rồi mở lại.
- Sau khi có diff, test và ảnh của cùng bản sửa, Neon tạo `SONNET_REVIEW.md` theo `AGENTS.md` để người dùng chuyển tay sang Claude. Câu hỏi review tập trung vào nguồn link trong popup, lỗi cuộn trên màn hình hẹp, khả năng bấm lưu và điều kiện ghi đè.
- **Kết quả tái hiện trước vá (`6642132` `dist/`):** Mở video A (`M7lc1UVf-VE`), submit A (`elis:lastSubmittedInput` lưu link A), chuyển cùng tab YouTube sang video B (`aircAruvnKk`), mở popup → `prefill()` trong `src/popup.js` tự điền URL **video B** (`https://www.youtube.com/watch?v=aircAruvnKk`), không phải sót link A.
- **Triển khai & kiểm chứng bản sửa (nền `6642132`):**
  - Sol (`task-1973`, `01a23c56-98e7-7ec0-8fcf-5b6a37b2d15d`, session mới, `0` agent con, `23` tool calls; `730,240` input gồm `675,584` cached / `54,656` không cache, `11,769` output) sửa `src/popup.js`, `src/study.js`, `study.html`, `study.css`, `scripts/m0_cases.js` và `scripts/m1_dot2_cases.js`.
  - Neon sửa thêm `study.css` nâng `#translation-missing-cues, #translation-conflicts` từ `min(26vh, 220px)` lên `min(36vh, 280px)` để ca xung đột 64 câu ở `360px` hiển thị trọn vẹn thẻ cuối khi cuộn đáy; đóng gói `dist/` (`22` tệp, `icacls` Exit `0`) và chạy đạt **`134 passed, 0 failed`** trên cả **Chrome `158.0.8127.91`** và **Edge `158.0.4370.45`** (`m1_dot2_ui_unit_test.log`).
  - **Chrome thật trên `C:\Elis_Beta\dist` (`0` lỗi console):** Popup trống ở mọi trạng thái (ban đầu trên A, sau chuyển A → B, trên `study.html`), gửi sai giữ link để sửa, dán B + Enter mở đúng 1 tab học; danh sách 64 câu & xem trước 63 câu xung đột/thiếu `cue-64` cuộn độc lập trên `1366×768` (`ui_shot_scroll_desktop.png`) và `360×768` (`ui_shot_scroll_narrow.png`), `#overwrite-confirm-row` và `#save-translation` nằm ngoài khung cuộn, tích ghi đè → lưu → tải lại giữ đủ dữ liệu.
- **Trạng thái review Claude.** Sonnet 5.5 chốt `32c93d7` với **0 lỗi chặn**. Phần đánh giá cửa sổ hẹp dựa trên CSS và kết quả test. Các góp ý nhẹ đã ghi trong [bàn giao Đợt 2](../../m1-dot-2-prompt-json.md). Điểm dừng 2 còn ca tay trên Edge `Sao chép prompt dịch → Claude / AI thật → dán JSON → lưu → mở lại`.

- **Sửa cảnh báo quyền YouTube trùng.** Bỏ `optional_host_permissions` vì cùng origin đã được khai báo trong quyền host bắt buộc. Giữ `scripting` là quyền tùy chọn, cập nhật kiểm tra build. Edge unpacked trong profile thử riêng báo 0 cảnh báo cài đặt, API xin quyền hiện có hoạt động sau thao tác bấm. Chrome và Edge đạt 134/134 test. [Bàn giao](../../m1-dot-2-prompt-json.md#8-xử-lý-cảnh-báo-quyền-youtube-khai-báo-trùng)

### Cải tiến prompt dịch theo ngữ cảnh

Bổ sung trước Đợt 3 nhằm sửa lỗi AI tự bịa quan hệ vai vế hoặc hiểu nhầm đại từ (ví dụ `"Not me, them!"` bị dịch thành `"Không phải bố, tụi con cơ!"` thay vì giữ nghĩa trung tính/đại từ ngôi ba `"các anh ấy"` / `"họ"`). Thực hiện đúng một lượt cho Codex (Sol), chạy test logic trước khi Neon build và nghiệm thu trình duyệt.

1. **A2 — Sửa luật dịch trong `buildTranslationPrompt` (`src/translation/prompt.js`) & `placeholder` cho `#translation-notes` (`study.html`) (ưu tiên 1):**
   - Đổi hướng dẫn chung thành *"dịch sát nghĩa, tự nhiên, không thêm thông tin hay quan hệ không có trong câu gốc"*.
   - Thêm quy tắc người nói & đại từ: *"SRT không ghi người nói. Nếu không chắc, dùng xưng hô trung tính (tôi/bạn) hoặc lược chủ ngữ; chỉ dùng bố/mẹ/con/anh/chị/em khi lời thoại hoặc ghi chú nêu rõ"*; *"they/them chỉ người thứ ba dịch là họ/bọn họ/các anh ấy, không đổi thành ngôi thứ nhất"*; *"tự xác định nhân vật và quan hệ trong đầu trước khi dịch (không in ra), giữ nhất quán xuyên suốt phần"* (nhắc chú ý dấu `"-"` đổi người nói khi xuất hiện trong cue).
   - Thêm 1 ví dụ minh họa `2–3` câu trung tính tách biệt (ghi rõ *"Ví dụ minh họa cách giữ đại từ, KHÔNG thuộc dữ liệu"*, khác câu thật để AI không chép lại) và nhắc ngay trước danh sách câu: *"lines có đúng N phần tử, id thuộc danh sách sau"*.
   - Đặt `placeholder` gợi ý cụ thể cho `#translation-notes` trong `study.html` (ví dụ: *"Ví dụ: A nói với B; 'them' là các anh ấy; xưng tôi–bạn hoặc anh–em."*). Giữ nguyên cơ chế lưu `episode.translationNotes` hiện có trong `src/storage/library.js`.
2. **A3 — Ngữ cảnh lân cận cho `isSupplement` và `Phần 2+` (`src/translation/prompt.js`, `src/study.js`, `src/storage/library.js`):**
   - Khi xuất bổ sung (`cueIds` trong `copyPromptPart`) hoặc từ `part > 1`, kèm `2–3` câu liền trước và liền sau (gộp các cửa sổ giao nhau nếu các câu thiếu nằm rải rác).
   - Với câu tham khảo phía trước đã có bản dịch lưu (`currentTranslationLines`), kèm cả bản dịch Việt đã lưu để giữ xưng hô; **không gắn `cue-N`** cho câu tham khảo mà đặt nhãn `[trước 1]`, `[sau 1]` trong khối riêng `"NGỮ CẢNH THAM KHẢO — KHÔNG DỊCH, KHÔNG ĐƯA VÀO JSON"`.
   - Giữ nguyên `partRecord.cueIds` trong `inspectTranslationImport` (`src/translation/import.js`) chỉ chứa các câu cần dịch; tính cả phần ngữ cảnh lân cận vào `overheadChars` khi gọi `splitCuesIntoParts` ở `partsFor` (`src/storage/library.js`) và `saveDefaultYouTubeEpisode` (`src/study.js`) để không vượt ngưỡng `DEFAULT_PROMPT_CHAR_LIMIT = 12000`.
3. **A1 — Tự lưu tên video thật & truyền vào prompt (`src/study.js`, `src/translation/prompt.js`, `src/storage/library.js`) (ưu tiên thấp):**
   - Sau khi `autoImportYouTubeSubtitles` lấy được `result.title`, chỉ cập nhật tên video khi `video.title === video.videoId` (không ghi đè tên người dùng đã tự đặt).
   - Truyền `videoTitle` cắt gọn tối đa ~`150` ký tự và bọc như dữ liệu (không phải chỉ dẫn) trong `buildTranslationPrompt`, đồng thời tính đồng bộ vào `overheadChars` ở `partsFor` và `saveDefaultYouTubeEpisode`.
4. **Ngoài phạm vi (bỏ / hoãn):** Bỏ `shortDescription` (B5 — dễ lẫn quảng cáo/link và chèn chỉ dẫn lạ); hoãn nút tóm tắt nhân vật hai lượt (B4) và trường `flags` sang sau M01.
5. **Kiểm tra & nghiệm thu:**
   - Thêm test đơn vị trong `scripts/m1_dot2_cases.js`: luật prompt mới, ví dụ minh họa không đè ID thật, câu `[trước N]`/`[sau N]` (kèm bản Việt đã lưu) không lọt vào `partRecord.cueIds`, gộp cửa sổ giao nhau cho câu thiếu rải rác, và biên `12000` ký tự khi `splitCuesIntoParts` cộng `overheadChars`.
   - Thêm test trong `scripts/m1_cases.js`: `autoImportYouTubeSubtitles` chỉ đặt `title` khi `video.title === video.videoId`.
   - Chạy kiểm tra cú pháp (`node --check`), `git diff --check`, chạy test logic, build (`python scripts/build.py`) & test trình duyệt Chrome/Edge bởi Neon, và thử mẫu prompt mới trên ~`10` cụm thoại khó (bao gồm `"Not me, them!"`) trước khi chốt.

**Bàn giao triển khai trên nền `3831726`.** Prompt đặt ví dụ, tiêu đề video và ngữ cảnh ở ngoài danh sách cần dịch. Phần bổ sung và Phần 2 trở đi lấy hai câu lân cận mỗi phía trong tập, gộp các đoạn trùng và dùng bản Việt còn khớp lời gốc. Đoạn tham khảo dài có thể được rút gọn hoặc lược bớt để giữ trần 12.000 ký tự. Nếu phần bắt buộc của một câu vượt trần, Elis báo lỗi để chọn lại phạm vi hoặc rút ghi chú. Tiêu đề YouTube được lưu cùng phụ đề trong một giao dịch khi tên đang là ID video.

**Kiểm tra logic.** Đạt `node --check`, `git diff --check` và 6/6 ca chọn lọc trên Node. Các ca lưu dữ liệu dùng bộ giả lập IndexedDB trong bộ nhớ. Neon phụ trách build, fixture Chrome/Edge, ca sao chép từng phần sau khi lưu bản dịch và thử prompt với AI thật. Review Claude đang chờ theo `SONNET_REVIEW_M01_prompt_context.md`.

### Một nút sao chép prompt

Bước dịch giữ một nút **Sao chép prompt**. Elis tự chọn phần còn thiếu đầu tiên. Bấm lại trước khi lưu sẽ lấy lại phần đang làm. Sau khi kiểm tra JSON thiếu câu, nút ưu tiên các câu thiếu của bản xem trước. Sau khi lưu, nút lấy phần chưa dịch tiếp theo. Số phần chỉ xuất hiện trong trạng thái sao chép. Mỗi prompt vẫn giữ giới hạn 12.000 ký tự, cùng mã xuất và định dạng JSON tương ứng.

Khi tập đã dịch xong, vẫn có thể dùng cùng nút để dịch lại. Trong lượt dịch lại, xác nhận một phần qua thao tác lưu hoặc kiểm tra bản trả về hoàn toàn trùng bản đã lưu sẽ chuyển sang phần tiếp theo.

Trên nền `3831726`, đã sửa `study.html`, `src/study.js`, `src/translation/prompt.js` và các ca liên quan trong `scripts/m1_dot2_cases.js`. Kiểm tra cú pháp, `git diff --check` và 8 ca logic chọn lọc trên Node đạt. Ca giao diện nhiều phần, bản xem trước thiếu câu, clipboard bị chặn và dịch lại đã có trong bộ test để Neon chạy khi build trên Chrome/Edge. Review chờ theo `SONNET_REVIEW_M01_prompt_context.md`.

Đối chiếu bản đang bàn giao: `study.html` của mã nguồn có một nút, còn `dist/study.html` vẫn chứa các nút dịch và bổ sung của bản cũ. Neon cần build lại từ workspace có bản sửa, sau đó Reload Elis và mở lại trang học để nghiệm thu.

### Mở trang học từ video đang xem

Giữ popup và các quyền hiện có. Khi người dùng bấm icon Elis, popup đọc URL tab hiện tại qua `activeTab`. Nếu đó là link video mà Elis hỗ trợ, gửi qua `elis:open-study` và đóng popup khi mở hoặc đưa tab học cũ lên thành công. Nếu không đọc được URL, đang ở trang không phải video, hoặc mở tự động thất bại, vẫn dùng được ô dán link. Ô nhập không tự điền từ URL tab hay link đã lưu. Nếu người dùng bắt đầu nhập trước khi tra xong URL, giữ thao tác nhập tay của họ.

Nghiệm thu link watch, Shorts, live và link rút gọn, chuyển video trong cùng tab, mở lại đúng tab học cũ và giữ mốc phát, trang chủ YouTube và trang ngoài YouTube, lỗi mạng gửi yêu cầu và thao tác gửi lặp. Anti phụ trách build bản cài, nghiệm thu extension đã nạp trên Chrome/Edge và đẩy Git.

**Bàn giao trên nền `3831726`.** Đã sửa `src/popup.js` và cập nhật fixture trong `scripts/m0_cases.js`. `node --check`, `git diff --check` và 9/9 ca popup trên Node với DOM/API Chromium giả lập đã đạt. Fixture Chrome/Edge trong môi trường Codex hết thời gian chờ, kể cả khi chỉ chạy nhóm popup. Bản cài trong `dist` chờ Anti build và nghiệm thu. Gói review Claude nằm ở `SONNET_REVIEW_M01_popup_2A.md`.

Phần dịch theo ngữ cảnh xử lý riêng. Mẫu Gumball–Darwin có nhiều lượt nói trong cùng một cue và bản dịch đổi giữa “cậu” với “tôi”. Dùng thông tin quan hệ anh em đã biết để nghiệm thu xưng hô khi đổi người nói.

Trên `2467f87`, người dùng gửi lại cue 00:29–00:33 với hai tên nhân vật nhưng cả hai lượt vẫn dùng “cậu”. Chưa có prompt gửi thực tế, ghi chú lúc xuất, clip của cảnh này hoặc kết quả cũ để chấm đối chiếu. Gói rà soát cục bộ gồm `SONNET_REVIEW_M01_xung_ho.md` và `PERPLEXITY_REVIEW_M01_xung_ho.md`. Giữ cảnh này làm mẫu kiểm chứng chất lượng bản dịch.

#### Đối chiếu review và nguồn gốc

- Xưng hô Việt phụ thuộc vào quan hệ, tuổi tương đối và sắc thái trong cảnh. Biết hai nhân vật là anh em chưa đủ để ép cặp “anh–em”. Có thể lược đại từ khi người nghe vẫn hiểu câu hỏi đang chuyển qua người kia. [Nghiên cứu thực nghiệm về xưng hô và dịch Việt](https://rune.une.edu.au/entities/publication/8d369b85-034e-4c75-a948-006a986f66cc).
- Nghiên cứu trên phụ đề Anh–Nga cho thấy ngữ cảnh có thể cải thiện dịch đại từ. Kết quả đó là cơ sở để thử ngữ cảnh trong Elis. Hiệu quả của cửa sổ ±2 cue và tác động của bản Việt đã lưu cần đo trên ca Elis. Hướng dẫn Netflix coi xuống dòng là cách thể hiện hai lượt đã biết, còn việc xác định đúng người nói cần căn cứ riêng. [Voita và cộng sự, ACL 2018](https://aclanthology.org/P18-1117/) · [Netflix Vietnamese Timed Text Style Guide, mục Dual Speakers](https://partnerhelp.netflixstudios.com/hc/en-us/articles/220447048-Vietnamese-Timed-Text-Style-Guide).
- Gemini Apps có hỗ trợ đính kèm video. Gemini API có đầu vào YouTube công khai ở dạng preview và phân tích cả âm thanh lẫn hình ảnh. Đây là hai đường dùng cần kiểm tra riêng với phiên đang sử dụng. Tài liệu mô tả khả năng đưa video vào phân tích. Độ chính xác nhận diện từng lượt trong cảnh 00:29–00:47 vẫn cần đối chiếu với clip. [Gemini Apps Help](https://support.google.com/gemini/answer/14903178) · [Gemini API Video Understanding](https://aistudio.google.com/docs/video-understanding).
- Kiểm tra mã trên nền `2467f87`: `formatTranslationContext` có thể đưa nguyên lời Việt đã lưu kèm nhãn người nói vào prompt bổ sung hoặc phần sau, nếu nguồn câu còn khớp và đủ chỗ. Khớp nguồn chỉ xác nhận câu Anh tương ứng, chưa xác minh bản Việt. Cần xem prompt gốc trước khi quy lỗi ca này cho đoạn tham khảo. Khi thử vá, tách riêng phương án đánh dấu bản Việt là tham khảo khỏi phương án bỏ nhãn ở phần tham khảo. Tiêu đề chỉ gợi phim hoặc dàn nhân vật. Dùng tên cho một lượt cụ thể khi transcript có nhãn đáng tin, ghi chú đã xác nhận hoặc clip cho thấy căn cứ. Hai lượt cùng cue giữ nguyên ID và chỉ ngắt dòng khi xác định được ranh giới.
- Phép thử đầu tiên dùng đúng ba cue 00:29–00:47, cùng model, mỗi lượt chat mới. A để trống ghi chú. B thêm thông tin đã xác nhận về quan hệ và đánh dấu câu chưa rõ người nói. C dùng clip nếu có để xác nhận từng lượt trước khi dịch. Mỗi điều kiện chạy một lần trước, lặp thêm nếu kết quả dao động. Nếu có bản cũ gốc, giữ thêm làm mốc so sánh. Chấm gán lượt theo clip hoặc ghi chú đã xác nhận, xưng hô theo cảnh, độ tự nhiên, giữ nghĩa và “KAC” khi chưa xác minh, và JSON qua **Kiểm tra**. Kết quả lặp lại chỉ phản ánh độ ổn định. Lượt này đã tra nguồn và đối chiếu mã, chờ prompt gốc và clip để chạy thử thực tế.

#### Dùng chung cho nhiều phim và loại video

- Dùng chung một mẫu prompt. Mỗi lần sao chép, Elis điền dữ liệu của video và tập hiện tại gồm tiêu đề nếu có, các cue cần dịch, mốc và lời thoại lân cận khi có ích. Với phim, ưu tiên quan hệ và sắc thái trong cảnh. Với phỏng vấn hoặc bài giảng, giữ phong cách hội thoại và thuật ngữ phù hợp. Tên nhân vật hay cách gọi trong một phim chỉ xuất hiện khi có trong dữ liệu của phim đó.
- Luồng mặc định vẫn là **Sao chép prompt → Dán JSON → Kiểm tra và lưu**. Ô ghi chú hiện có của từng tập là tùy chọn, dành cho cảnh AI khó hiểu. Có thể ghi ai nói với ai, quan hệ, cách gọi, hoặc thuật ngữ cần giữ nếu đã xác nhận. Khi thiếu dữ kiện, chọn câu tiếng Việt tự nhiên và lược đại từ nếu vẫn rõ nghĩa. Chỉ gắn tên người nói khi có căn cứ cho từng lượt.
- Ghi chú chung lưu theo video để dùng lại qua nhiều tập. Ghi chú của cảnh có thể điều chỉnh cách gọi trong chính cảnh đó. Chuyển video thì nạp đúng ghi chú của video mới. Người học bấm lưu để xác nhận ghi chú dùng lại. Clip là đầu vào bổ sung cho cảnh khó và có thể chuyển thành ghi chú trong luồng copy/paste.
- Nghiệm thu tối thiểu một cảnh hoạt hình, một cảnh phim có quan hệ khác và một video phỏng vấn hoặc bài giảng. Dịch khi để trống ghi chú, rồi thử ghi chú chỉ cho một cảnh. Kiểm tra cách gọi của cảnh này không lọt sang video khác, người nói chưa rõ không bị gán tên, thuật ngữ còn nguyên và JSON giữ đúng ID để nạp được. Gumball–Darwin là một mẫu nghiệm thu của nhóm hoạt hình.

Triển khai trên nền `2467f87`. Bước dịch có mục gập **Ghi chú chung của video** với nút lưu riêng. Dùng ghi chú đã lưu cho mọi tập của đúng video đó. Ghi chú trong tập ưu tiên khi khác ghi chú chung trong phạm vi cảnh. Khi đổi ghi chú chung, prompt kế tiếp lấy dữ liệu mới. JSON tạo từ prompt cũ vẫn nạp được nếu tập và phiên bản phụ đề còn hợp lệ. Kiểm tra cả lưu lại, xóa ghi chú, đổi tập, đổi video và giới hạn 12.000 ký tự.

**Kiểm chứng bản sửa.** Mã thay đổi ở `study.html`, `src/study.js`, `src/storage/library.js` và `src/translation/prompt.js`. Đã build 22 tệp vào `dist`. Bộ test tự động đạt **145/145 trên Chrome** và **145/145 trên Edge**, gồm ca lưu ghi chú, sao chép, đổi tập, đổi video và mở lại. Còn chờ dịch bằng AI thật trên các video mẫu và nhận xét Claude qua gói cục bộ `SONNET_REVIEW_M01_video_notes.md`.

**Đối chiếu đầu vào và đầu ra thật trên `dd4dfbe`.** Prompt của video `bUGudiyGMl4` chứa 85 cue trong một phần. Trường tên video chỉ có ID, không có link hoặc hai khối ghi chú. Transcript chứa tên được gọi trong lời thoại và gợi quan hệ anh em ở cue 17. Các cue không có nhãn người nói của nguồn. JSON trả đủ 85 ID theo thứ tự, có “cậu” ở 41 cue, gán tên cho nhiều lượt chưa đối chiếu với clip và đổi giữa “tôi” với “tớ” trong cùng đoạn đối đáp quanh cue 48–53. Cue 12 và 76 có câu Anh khó hiểu từ nguồn. Bằng chứng xác nhận lỗi chất lượng lời dịch xuất hiện trước khi nhập JSON. Việc chọn xưng hô phù hợp và tách đúng lượt vẫn cần đối chiếu với âm thanh/hình ảnh hoặc ghi chú đã xác nhận. Lượt này chỉ chẩn đoán.

#### Thử thay hướng dẫn dịch với JSON hiện tại

- Review Claude đề xuất thử sửa prompt trước. Mã hiện tại đã có hướng dẫn dùng ngữ cảnh, lược đại từ và chỉ gắn tên có căn cứ. Bản B cần nói cụ thể hơn: tên được gọi trong lời thoại chưa xác nhận người đang nói. Câu hỏi nối tiếp như “What's yours?” là dấu hiệu cần xem xét, chưa đủ để chốt đổi lượt. Khi ranh giới rõ nhưng tên chưa rõ, dùng gạch đầu dòng trong cùng `vi`. Với nguồn đáng ngờ, giữ phần nghĩa hiểu được, không biến suy đoán thành lời thoại chắc chắn.
- Chọn xưng hô nhất quán theo từng cặp nói–nghe và cho phép đổi khi cảnh có căn cứ. Đếm lỗi theo clip hoặc ghi chú đã xác nhận. Số lần dùng “cậu” chỉ là chỉ số quan sát.
- So A từ `dd4dfbe` với B trên cùng model, cùng dữ liệu đầu vào và ghi chú, mỗi lượt chat mới. Thử trước một cảnh hoạt hình, một cảnh phim người đóng, một đoạn phỏng vấn hoặc bài giảng. Chấm tách lượt và tên, xưng hô, độ tự nhiên, giữ nghĩa và JSON nạp được. B cần giảm lỗi đã xác nhận, giữ độ tự nhiên và tránh tăng lỗi nghĩa. Giữ nguyên mã cue, mốc gốc và giới hạn 12.000 ký tự.
- `inspectTranslationImport` hiện chỉ sử dụng `id` và `vi` của mỗi dòng. Thử cờ là một nhánh sau vì cần xác thực và hiển thị cờ trong bản xem trước. Chưa thay schema hoặc triển khai `flags`, `speaker`, `conf` trong lượt thử prompt.

- Phân công lượt này: Anti khảo sát ngắn `buildTranslationPrompt` và các ca test hiện có, rồi gửi trong chat câu chữ B đề xuất, các ca cần chạy và dữ liệu còn thiếu. Codex tiếp nhận kế hoạch để triển khai và kiểm thử. Anti chưa cần sửa code, build, gọi thêm model hay tạo file.

**Bản thử B ngày 04/12/2026.** Đã cập nhật `buildTranslationPrompt` và các assertion trong `scripts/m1_dot2_cases.js`. Ví dụ dùng dấu gạch và không gán tên. Với 85 cue của `bUGudiyGMl4`, bản A tái tạo khớp prompt gốc, dài 9.858 ký tự. Bản B dài 10.068 ký tự và giữ nguyên toàn bộ khối ID, mốc và lời thoại gốc. Build 22 tệp. Kiểm tra logic chọn lọc 10/10 và bộ test Chrome/Edge 145/145 mỗi trình duyệt. Gói thử A/B cục bộ nằm ở `SONNET_REVIEW_M01_prompt_B.md`. Chưa chấm chất lượng với AI thật. Còn thiếu clip hoặc bảng lượt nói đã xác nhận cho video hoạt hình, cùng đoạn SRT thật của phim người đóng và phỏng vấn hoặc bài giảng.

**Chẩn đoán trên `d15d812`.** Tệp prompt có câu chữ bản B. Trong tệp kết quả gửi kèm, cue 1–84 trùng tiếng Việt của JSON cũ, cue 85 chỉ còn tiếng Anh. Cần JSON AI mới trước khi dán, tổng kết sau **Kiểm tra** và nội dung sau **Lưu bản dịch** để phân biệt lỗi dịch với dữ liệu hiển thị. Gói chẩn đoán cục bộ gửi Claude nằm ở `SONNET_REVIEW_M01_chan_doan_ban_dich.md`.

**Đối chiếu review Claude.** Đã chạy 85 cue của ca báo lỗi qua bộ nhập và lưu hiện hành với IndexedDB giả lập trong bộ nhớ. Dán JSON cũ cho 85 câu giữ nguyên. Thêm dấu thử vào cue 1 và 85 cho đúng 2 thay đổi. Cần xác nhận ghi đè, rồi cả hai thay đổi còn đúng khi đọc lại. Với bản dán thiếu cue 85, câu 85 đã lưu vẫn còn. `exportId` được dùng lại khi phạm vi, ghi chú và danh sách phần vẫn khớp, nên ID giống nhau chưa chứng minh đã dán bản cũ. Kết quả xác nhận đường dữ liệu trong phép thử cục bộ. Lần người dùng báo vẫn thiếu JSON nguyên văn từ AI để xác định nguyên nhân. Chưa đổi mã nguồn.

**Lần thử tiếp theo.** JSON mới có đủ 85 ID theo thứ tự, cả 85 trường `vi` khác JSON cũ. Cue 1 đã bỏ nhãn tên và vẫn dùng “cậu”. Người dùng báo tổng kết **Thêm mới 85 · Giữ nguyên 0 · Thay đổi 0 · Thiếu 0**. Elis nhận đủ nội dung và chưa thấy bản Việt đã lưu cho các cue này trong tập đang mở. Chưa có kết quả sau **Lưu bản dịch** và mở lại. Chưa xác định tệp hiển thị cũ được lấy ở đâu.

**Kiểm tra lại với tệp thứ hai.** Hai JSON mới cùng đủ 85 ID, cùng thông tin xuất, chỉ khác `cue-60` ở đầu câu (“Mà này” thành “Mà thế”). Tổng kết **Thêm mới 0 · Giữ nguyên 84 · Thay đổi 1 · Thiếu 0** khớp với chênh lệch đó. Cả 85 cue đều có bản Việt đã lưu ở lần kiểm tra này. Nội dung xưng hô còn cần đánh giá từ đầu ra AI và ngữ cảnh cảnh phim.

**Lượt thử sau khi đề xuất ghi chú cảnh.** JSON mới khác 9/85 câu so với đầu ra ngay trước, gồm cue 1–3. Cue 1 đổi thành “Động tác nhảy đỉnh nhất là gì? Còn cậu thì sao?”. Bản dịch lược một đại từ và vẫn dùng “cậu” ở câu đáp. Chưa có prompt đầy đủ của lượt này để kiểm tra ghi chú đã thực sự đi cùng yêu cầu. Nếu cần chốt cách gọi khác, đối chiếu ai nói với ai trong đoạn 00:29–00:47 trước khi thử lại ba cue.

### Kiểm chứng đọc cảnh phim

- Theo kết quả Gemini do người dùng gửi, lượt chỉ có transcript và lượt dán link YouTube đều dựa trên văn bản. Lượt đính kèm clip *The Joy* trả được chi tiết hình và tiếng ở khoảng 00:22–00:30. Kết quả nhận diện Anais nói với Richard, còn `them` chỉ Gumball và Darwin. Cách xưng **con** và gọi **hai anh ấy** phù hợp với cách hiểu cảnh đó. Đây là kết quả của một clip do người dùng thử.
- Khi triển khai đọc cảnh, dùng thông tin nhận diện theo từng lượt thoại. Nhãn hiển thị trên phụ đề chỉ dùng **tên nhân vật và lời thoại**, chẳng hạn **Anais** và câu nói của Anais. Mô tả ngoại hình hoặc hành động chỉ dùng làm căn cứ nhận diện, tách khỏi phụ đề và dữ liệu bản dịch. Một mã phụ đề có nhiều người nói thì mỗi lượt có thể mang tên riêng khi đã nhận diện được.
- **Bản sửa trong luồng dịch hiện tại.** Dán thông tin đã xác định từ clip vào **Ghi chú xưng hô và ngữ cảnh**. Prompt yêu cầu AI dùng thông tin đó để dịch như thoại phim, viết mỗi lượt trên một dòng và dùng mẫu `Tên: lời thoại` khi biết tên. Các lượt trong cùng một mã câu vẫn nằm trong một trường `vi`. Khi dán JSON mới, Elis bỏ phần trong ngoặc sau nhãn tên dạng `Tên (mô tả):` và giữ phần trong ngoặc thuộc lời thoại.
- **Kiểm tra.** Hai ca prompt và nhập JSON phát hiện thiếu hướng dẫn hoặc còn mô tả ở bản cũ. Sau khi sửa, 7/7 ca Node chọn lọc đạt, cùng `node --check` và `git diff --check`. Ca giao diện và bản dịch AI thật chờ build của Neon. Gói review Claude lưu cục bộ tại `artifacts/local/reviews/SONNET_REVIEW_M01_prompt_context.md`.
- **Neon build & nghiệm thu cuối (`C:\Elis_Beta\dist`):**
  - Build `python scripts/build.py` đóng gói hợp lệ `22` tệp trong `C:\Elis_Beta\dist`.
  - Cập nhật `scripts/m1_dot2_cases.js` (`checkPrompt` khớp đúng dòng `^cue-id$` và kiểm tra ID/text trong `LỜI THOẠI CẦN DỊCH` để không đụng `Việt đã lưu`; sửa dòng 914 bỏ `supplement.hidden` sang kiểm tra `copy.disabled` và `#copy-missing-prompt === null`).
  - Bộ test tự động (`python scripts/test_m0.py`): **Chrome `142/142 passed`** và **Edge `142/142 passed`** (gồm các ca popup `activeTab` mở một chạm từ YouTube và giữ tab cũ không sinh trùng).
  - Kiểm tra unpacked `C:\Elis_Beta\dist` qua CDP trên Chrome và Edge (`0` lỗi console): gọi `elis:open-study` cho video `M7lc1UVf-VE` mở đúng `1` tab `study.html?v=M7lc1UVf-VE&source=popup`; gọi lại khi quay về tab YouTube tái sử dụng đúng tab ID đó (`679269466` trên Chrome, `139581378` trên Edge), không sinh tab trùng; trên `study.html` chỉ có `1` nút `#copy-translation-prompt` (**Sao chép prompt**), không còn `#copy-missing-prompt`.
  - **Còn thiếu (cần thao tác tay):** bấm trực tiếp icon thanh công cụ OS trên tab YouTube thật để xác nhận cấp `activeTab` ngoài fixture, và chạy thử bản dịch AI thật + rà soát theo `SONNET_REVIEW_M01_prompt_context.md` / `SONNET_REVIEW_M01_popup_2A.md`.

### Rà hai bản handoff phân vai và tô màu · 04/12/2026

**Phạm vi lần rà.** Đối chiếu hai tài liệu người dùng gửi với mã Elis ở `d15d812`. Bản **MASTER HANDOFF** dùng làm tài liệu tham chiếu về prompt v1.2.1, các ca lỗi và Patch Mode. Bản **HANDOFF PROMPT** dùng làm bản bàn giao kỹ thuật gọn hơn. Các mục triển khai trong hai tài liệu là đề xuất cần đối chiếu với Elis. Điểm model là kết quả được báo trên hai tập Gumball và một số lượt được chấm, chưa xác nhận ưu thế trên thể loại khác.

| Hạng mục | Elis hiện có | Điều chỉnh trước khi đưa đề xuất vào Elis |
| --- | --- | --- |
| Tạo prompt | `buildTranslationPrompt`, chia theo trần 12.000 ký tự, tự chọn phần kế tiếp, ghi chú theo video và tập | Chạy thử một bản gọn từ v1.2.1 với link video, phạm vi mốc và ghi chú đã xác nhận. Chỉ liệt kê đúng tập ID yêu cầu. Dải đầu–cuối trong bản handoff ngắn có thể lẫn ID khi hiệu đính các cue rời nhau. Chiều dài ước tính khi thay riêng placeholder thoại bằng 85 cue thật là 16.930 ký tự (master) và 16.395 ký tự (bản ngắn). Chia theo ngân sách ký tự, sau đó mới thử preset theo số cue. |
| Nhập và lưu | `inspectTranslationImport`, `createTranslationExport` và `saveEpisodeTranslations` xác thực metadata, phát hiện ID thừa/trùng, cho lưu phần hợp lệ khi thiếu và yêu cầu xác nhận ghi đè | Giữ cách lưu từng phần của luồng dịch thường. Nếu có chế độ hiệu đính cue đã chọn, có thể yêu cầu đúng toàn bộ tập ID đã chọn. Lưu lại trạng thái từng cue lúc xuất bản hiệu đính để phát hiện bản dịch đã thay đổi trước khi áp dụng. |
| Nhân vật và xưng hô | Lưu chuỗi `vi` và hiển thị ở danh sách cue. Ghi chú đã có hai phạm vi. JSON hiện chưa có bảng nhân vật được lưu | Nếu thử `characters`, coi là metadata tùy chọn và phân biệt AI đề xuất với dữ liệu người dùng xác nhận. Giữ tên theo từng lượt trong cue có nhiều người. Chỉ gắn danh tính khi có căn cứ, dùng nhãn chưa rõ hoặc câu thoại không nhãn tùy chế độ. Quan hệ anh em là dữ kiện để xét xưng hô theo người nghe và cảnh. |
| Màu tên và hiển thị | Lời dịch hiện hiển thị bằng văn bản. Overlay Vietsub bên trong khung video nằm ở Đợt 3 | Khi thêm bảng nhân vật, thử màu tên tại danh sách cue hoặc bản xem trước. Giữ tên dưới dạng chữ, màu chỉ hỗ trợ nhận biết. Tính độ tương phản trên nền thực tế và giữ màu đã được người dùng xác nhận khi đổi phần. [W3C về tương phản](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html) · [W3C về sử dụng màu](https://www.w3.org/WAI/WCAG22/Understanding/use-of-color.html). |

1. **Thử chất lượng trước.** Dùng cùng model, dữ liệu và phạm vi để so prompt B với phiên bản thử ngày này. Một ca Gumball và thêm một phim khác hoặc phỏng vấn/bài giảng. So trên các lượt đã xác nhận, có đoạn nhiều người, nguồn nghe chép lỗi và lời hát hoặc âm thanh nếu nguồn có. Chấm riêng đủ ý, đúng lượt/người nghe, xưng hô, tự nhiên và đủ ID. Link video là thông tin tham chiếu. Chỉ ghi đã đối chiếu clip khi thực sự có tín hiệu hình/tiếng để kiểm tra. Google có đầu vào YouTube công khai cho Gemini API, còn thao tác dán link vào từng chatbot cần thử riêng. [Google Video Understanding](https://aistudio.google.com/docs/video-understanding#youtube).
2. **Hiệu đính một số cue đã dịch.** Nếu phép thử xác định được cách cấp ngữ cảnh có ích, thêm khả năng chọn đúng cue cần sửa. Dùng lại khả năng xuất danh sách `cueIds`, bộ xem trước và kiểm tra ghi đè hiện tại. Luồng nghiệm thu gồm sửa cue không liền nhau, từ chối ID ngoài danh sách, giữ mốc cũ và giữ bản đã sửa sau lúc tạo yêu cầu.
3. **Sau đó thử bảng nhân vật và màu tên.** Hỗ trợ đọc JSON cũ, dùng lại tên/màu đã xác nhận qua các phần của cùng video và giữ kiểu chữ mặc định cho nội dung. Gộp bí danh, khóa nâng cao, sửa trực tiếp chi tiết và xuất SRT/ASS là các đề xuất cần chốt sau khi kiểm chứng nhu cầu. Bộ overlay Đợt 3 có thể dùng lại phần hiển thị tên khi sẵn sàng.

Lượt này đã khảo sát và đo kích thước mẫu prompt. Chưa chạy lại AI bằng prompt v1.2.1 và chưa sửa mã nguồn. Còn thiếu JSON thô của các lượt được chấm trong hai handoff, bảng lượt nói đã xác nhận và mẫu ngoài Gumball để chấm tính tổng quát.

Đã chuẩn bị phép thử nhanh cục bộ trong `THU_PROMPT_HANDOFF_M01.md`. Mẫu A lấy từ hướng dẫn Elis ở `d15d812`, mẫu B rút nguyên tắc ngữ cảnh và giữ lời thoại từ handoff. Hai mẫu có cùng link, ghi chú, 5 cue gốc (00:29–01:06) và JSON như nhau. Chạy cùng một model, mỗi mẫu một chat mới. Chờ hai JSON thô để chấm, sau đó thử thêm nội dung khác nếu có cải thiện.

**Kết quả A/B · The Bros, 5 cue.** Cả bốn đầu ra Claude và Gemini Công việc đủ ID theo thứ tự và giữ đúng metadata thử. Claude B tránh được “bên đó” của A, chọn “cậu/tớ” và không gắn tên. Gemini B gọn hơn ở cue 1–3, dùng “anh/em”, nhưng lược bớt nhịp nhấn lặp của cue 5. Gemini báo đã dùng transcript ngoài cho cả A và B. Bản chép lời cộng đồng ghi nhận Gumball hỏi rồi Darwin hỏi ngược ở cue 1, tên điệu nhảy Cossack ở cue 2, Penny cảm ơn rồi Darwin hỏi ở cue 4 và Gumball mở lời ở cue 5, khớp các nhãn Gemini cho đoạn này. Cue 3 ghi nhận cả hai nhân vật cười, nên không mặc định ghép tiếng cười với người vừa nói. Đây là đối chiếu theo transcript, chưa kiểm âm trực tiếp. [Bản chép lời cộng đồng The Bros](https://theamazingworldofgumball.fandom.com/wiki/The_Bros/Transcript).

**Quyết định thử tiếp.** Giữ B làm ứng viên. Tách chất lượng câu Việt khỏi khả năng tra được nguồn xác nhận người nói, và tách cả hai khỏi lựa chọn xưng hô theo bản địa hóa. Cùng một model, thử B trên đoạn ngoài Gumball với và không có thông tin người nói/cách gọi đã xác nhận. Sau đó mới chọn phần nào đưa vào Elis. Dòng ghi chú âm thanh giữ dạng ngoặc vuông. Cách đặt cùng dòng hoặc tách dòng tùy nguồn và trình bày, tránh gán nhầm âm thanh cho nhân vật. Chưa đổi mã nguồn.

**Ca bổ sung The Web.** Đã soạn hai prompt trong `THU_PROMPT_THE_WEB_M01.md` từ 20 cue người dùng gửi (00:01–02:40). Hai mẫu có cùng dữ liệu và JSON. Mẫu B thêm ngữ cảnh từ bản chép lời cộng đồng. Đánh giá riêng việc phân vai qua cue, bảo toàn lời hát và chơi chữ thuật ngữ máy tính. Chờ JSON của Gemini/Claude. Đây là cảnh khác trong cùng loạt Gumball, vẫn còn thiếu phép thử ngoài loạt phim. [Bản chép lời cộng đồng The Web](https://theamazingworldofgumball.fandom.com/wiki/The_Web/Transcript).

**Đối chiếu lượt thử The Web.** Hai JSON Gemini người dùng dán giống nhau ở 20/20 cue. Nhận xét về B nói đã thêm tên và khôi phục “đi bỏ phiếu”, nhưng các thay đổi đó không xuất hiện trong JSON dán. Chưa xác định model trả trùng hay lúc sao chép bị lấy lại bản A. Claude B chạy trong chat đã biết cả hai mẫu và tiêu chí, dùng để xem lỗi định tính. Bản Claude có thêm “họ đi bầu cử” ở cue 5 và một số nhãn ở cue 1–2, 16–20. Cue 11–14 vẫn có câu khó hiểu. Thử tiếp chỉ một lượt Gemini B trong chat mới với `exportId` thử riêng `the-web-b-check` và lấy JSON trực tiếp từ chat. Đối chiếu cue 2, 5 và 18 trước khi kết luận. Mã thử riêng chỉ dùng chẩn đoán trong chat. Chưa đổi mã nguồn.

**Kết quả Gemini B có mã thử.** Đủ 20 cue đúng thứ tự. Cue 2 gắn đúng theo transcript tham khảo ba lượt Tiếp viên → John → Phil. Cue 5 khôi phục ý “họ đi bỏ phiếu”, nhưng dồn lượt của Darwin vào dòng Gumball. Cue 4 cũng gom lời Darwin về những người trưởng thành vào dòng Gumball và gán lời tiếp theo của Gumball cho Darwin. Cue 18 đã phân biệt bốn người nói và giữ từ tiếng Anh. Ghi chú tiếng Việt “lùi lại” cho `back up` và “tài xế” cho `driver` mới thể hiện cách nhân vật hiểu nhầm. Muốn giữ trọn trò đùa thì cần làm rõ cả nghĩa máy tính là sao lưu và trình điều khiển. Các cue hát có đoạn dùng một nhãn Gumball dù transcript ghi hai người cùng hát. Đây là tín hiệu ngữ cảnh cụ thể giúp khôi phục nội dung và một số lượt. Vẫn cần đối chiếu từng lượt và thử ngoài Gumball trước khi áp dụng rộng. [Bản chép lời cộng đồng The Web](https://theamazingworldofgumball.fandom.com/wiki/The_Web/Transcript).

**Ca ngoài Gumball · We Bare Bears, tập Burrito.** Dùng dữ liệu người học gửi cho video `PKYTAuAaoqU`, chọn `cue-23`–`cue-30` (03:22–04:20). Đã tạo `THU_PROMPT_WE_BARE_BEARS_M01.md`. A chỉ có transcript, B thêm bảng lượt đã đối chiếu với transcript cộng đồng. Mỗi mẫu có mã thử riêng. Chấm cue 23 và 29 để xem có giữ đủ bốn lượt và gán đúng người, cue 28 để kiểm tra SFX và lời bị ngắt, cue 30 để kiểm tra câu đùa. Chờ JSON thực tế. Chưa đổi mã nguồn. [Video Cartoon Network](https://www.youtube.com/watch?v=PKYTAuAaoqU) · [Transcript cộng đồng Burrito](https://webarebears.fandom.com/wiki/Burrito/Transcript).

**Kết quả Gemini A/B · Burrito.** Cả hai đủ 8 ID và đúng mã thử. Cue 23 và 29 đều giữ bốn lượt và các con số trong hội thoại. Mẫu B gắn nhãn đúng theo transcript tham khảo, vẫn giữ đoạn ngắt và tiếng rít mic ở cue 28. Cue 30 phân biệt rõ lượt Panda giải thích và Grizz phản ứng. Mẫu B dùng anh–em trong lời thoại giữa hai gấu; đây là lựa chọn bản địa hóa hợp tình huống hơn mẫu A theo đánh giá của lượt thử, cần tách khỏi việc xác nhận đúng người nói. Cue 26 thu hẹp ý “chúng ta có giữ nó không” thành hỏi riêng Grizz, nên nhãn đúng vẫn cần chấm độ giữ nghĩa. Kết quả hai loạt hoạt hình ủng hộ thử ghi chú theo lượt cho cảnh khó. Chưa đánh giá trên phim người đóng hoặc phỏng vấn. Chưa đổi mã nguồn.

**Công cụ kiểm tra Chrome.** Đã cài Chrome DevTools MCP 1.15.0 và đăng ký `chrome-devtools` trong Codex. Kiểm tra trực tiếp bằng giao thức MCP thấy 33 công cụ, liệt kê được tab `about:blank` trên Chrome headless với profile tạm và đọc được cây trợ năng qua `take_snapshot`. Tắt gửi số liệu sử dụng và gửi URL từ trace. Cần khởi động lại Codex để nạp cấu hình vào phiên làm việc. Chưa dùng MCP chạy Elis trong lượt này. [Chrome DevTools MCP](https://github.com/ChromeDevTools/chrome-devtools-mcp) · [Thiết lập MCP cho Codex](https://learn.chatgpt.com/docs/extend/mcp?surface=cli).

**Kiểm tra Codex Desktop.** Ảnh `/mcp` của người dùng chưa có Chrome DevTools. Tệp cấu hình Windows đã có `chrome-devtools` từ 09:19 ngày 04/12. Tiến trình Desktop và tiến trình Codex đang thấy khởi chạy khoảng 07:29, trước lần đăng ký. Cần bấm **Restart** ở **Settings → MCP servers**, hoặc thoát hẳn ứng dụng rồi mở lại để kiểm tra danh sách. Chưa xác minh kết nối từ phiên Desktop mới.

Đã đối chiếu lại manifest gói cài: tên `chrome-devtools-mcp`, phiên bản `1.15.0` và trang dự án thuộc `ChromeDevTools/chrome-devtools-mcp`. Mục Codex trỏ tới đúng tệp thực thi của gói này. Phiên đang mở vẫn chưa liệt kê công cụ Chrome DevTools.

**Kết nối đã xác minh sau khi nạp phiên mới.** Công cụ `mcp__chrome_devtools` đã được cấp trực tiếp cho phiên làm việc. Gọi `list_pages` thành công, trả trang `1: about:blank`; `take_snapshot` cũng thành công. Menu `/mcp` phía người dùng vẫn được báo chưa thấy mục tương ứng. Kết nối công cụ phía tác vụ đã hoạt động.

### Hiệu đính các câu đã dịch · Phạm vi triển khai

- Chọn các câu đã có tiếng Việt trong danh sách của tập. Nút sao chép ở Bước 3 dùng lựa chọn này để xuất prompt hiệu đính, kèm bản Việt đang lưu, ghi chú và câu lân cận. Có thể chọn các câu không liền nhau và bỏ chọn để trở về luồng dịch thường.
- Dán JSON theo mẫu cũ. Mỗi phần hiệu đính phải đủ mã câu được yêu cầu, không nhận mã ngoài phạm vi. Xem trước và xác nhận ghi đè trước khi lưu. Giữ mốc gốc và các câu không được chọn. Từ chối yêu cầu cũ nếu phạm vi tập, phiên bản phụ đề hoặc bản dịch của phần đó đã đổi.
- Kiểm tra chọn câu, sao chép, xem trước, lưu, mở lại và đổi tập trên Chrome. Chạy lại bộ kiểm thử nhập một phần của luồng dịch thường để kiểm tra tương thích.

**Kết quả triển khai ngày 04/12/2026.** Trên nền `d15d812`, `study.html`, `study.css` và `src/study.js` thêm lựa chọn hiệu đính trong danh sách câu. `src/translation/prompt.js` thêm bản Việt đang lưu vào gói yêu cầu, giữ giới hạn 12.000 ký tự mỗi phần. `src/storage/library.js` và `src/translation/import.js` kiểm tra phạm vi và bản lưu gốc của các câu được chọn trước khi ghi. `scripts/m1_dot2_cases.js` bổ sung hai ca hồi quy.

**Kiểm chứng.** Build kiểm tra đủ 22 tệp. Chrome qua Chrome DevTools MCP và Edge đều đạt 147/147 trên bộ kiểm thử Elis, dùng trang học phục vụ tại máy và IndexedDB. Hai ca mới bao phủ hai câu không liền nhau, từ chối ID ngoài phần hoặc JSON thiếu, giữ mốc, bảo vệ thay đổi sau khi xuất, giữ câu ngoài lựa chọn, và lưu rồi mở lại. Phép thử dùng JSON mẫu. Cần chạy riêng với kết quả do Gemini trả về để chấm độ đúng của bản dịch. Chờ Claude review.

**Phạm vi sau review Claude.** Kiểm tra JSON hiệu đính trên bản mới nhất trong thư viện. Trước khi sao chép lại một phần hiệu đính, đối chiếu bản Việt của riêng phần đó với bản lưu. Khi đã đổi, tạo prompt mới. Khi lỗi lưu tạm thời, giữ nguyên phần đang làm. Kiểm thử thêm thao tác đổi lựa chọn, nhập đủ hai phần, xác thực sau thay đổi từ tab khác và sao chép lại sau khi lưu bị từ chối.

**Đối chiếu review và bản sửa.** Trên `cc75aaa`, đổi ô chọn đã gọi `clearCopiedTranslationPrompt` và xóa `translationRedo`. Ca hồi quy xác nhận prompt dùng danh sách mới. Ca hai tab tái hiện lỗi khác: nút **Kiểm tra** vẫn mở xem trước theo dữ liệu cũ. `src/study.js` đọc lại IndexedDB trước khi xem trước bản hiệu đính và trước khi sao chép lại phần đang chờ. `src/translation/import.js` dùng chung phép đối chiếu bản lưu theo từng phần. Lần lưu tiếp tục kiểm tra trong giao dịch. Lỗi lưu tạm thời giữ phần đang làm, còn phần đã lỗi thời được thay khi bấm sao chép. Lịch sử yêu cầu hiện tích lũy theo video và chưa có chính sách dọn.

**Kiểm chứng sau review.** Build 22 tệp. Chrome qua Chrome DevTools MCP và Edge đều đạt 149/149. Các ca trong `scripts/m1_dot2_cases.js` kiểm tra thay đổi trước lúc xem trước, thay đổi sau lúc xem trước, sao chép lại ở cả hai tình huống, chuyển lựa chọn, lưu phần đầu và xác thực phần sau giữ nguyên. Nhánh kiểm tra ID trùng, ngoài tập và sai mã đã có trong bộ nhập hiện hành. Chờ review lại bản vá.

**Mẫu Gemini người dùng gửi.** Hàm đọc JSON của Elis đọc được `exp-01`, `ep-1`, phần 1, gồm 73 ID liên tiếp từ `cue-1` đến `cue-73`, không có ID trùng hay bản Việt trống. Chưa có bản ghi xuất tương ứng để đối chiếu phạm vi trong IndexedDB và chưa chấm bản dịch theo từng câu nguồn.

**Phạm vi review tiếp theo.** Kiểm thử lần sao chép đầu và sao chép lại ngay sau khi tab khác lưu, trước khi bấm Kiểm tra. Nếu mã lượt xuất chưa có trong dữ liệu của tab, đọc lại thư viện một lần để kiểm tra JSON tạo ở tab khác cùng video và tập. Mã lạ vẫn phải báo lỗi.

**Kết quả review tiếp theo.** Trên `d1098d6`, ca sao chép đầu và sao chép lại đều lấy đúng bản Việt vừa lưu ở tab khác. Lần đầu đọc dữ liệu trong giao dịch tạo lượt xuất. Lần sao chép lại kiểm tra phần đang chờ và dùng lượt xuất mới khi câu đã đổi. Trong lúc lưu, `syncTranslationControls` khóa cả nút **Sao chép** và **Kiểm tra**. Ca dán JSON của lượt xuất do tab khác tạo thất bại trên mã cũ. Bản vá trong `src/study.js` và `src/translation/import.js` đọc lại thư viện một lần khi chưa tìm thấy mã. Nếu mã vẫn lạ hoặc sai phạm vi, bước kiểm tra tiếp tục báo lỗi.

**Kiểm chứng.** Build 22 tệp, Chrome qua Chrome DevTools MCP và Edge đều đạt 151/151. Hai ca mới trong `scripts/m1_dot2_cases.js` khóa hành vi sao chép và dán JSON giữa các tab, gồm cả trường hợp mã lạ. Gói diff chờ Claude xem lại.

### Job 1 · Bộ kiểm tra v2 và hồ sơ nhân vật

- Nền `f0bb55a`, baseline Chrome và Edge 151/151. Dùng mẫu JSON đã chốt cho Prompt v1.2.1 với `characters` là bảng theo tên, mỗi mục gồm `role`, `pronouns`, `color`. Phiên bản schema nằm trong lượt xuất lưu nội bộ. Luồng tạo prompt hiện hành vẫn dùng Legacy, gồm cả dịch bổ sung và hiệu đính nhiều phần.
- Strict Part và Strict Patch kiểm đúng ID và thứ tự từ phần trong lượt xuất. Cleaner v2 nhận đúng một đối tượng payload hợp lệ trong văn bản, giữ nguyên Cleaner Legacy. Bộ kiểm tra trả cảnh báo riêng với lỗi chặn.
- Hồ sơ nhân vật thuộc từng tập, ghi cùng bản dịch trong transaction hiện có của IndexedDB v1. Giữ hồ sơ đã lưu và trường khóa, chỉ thêm hồ sơ đề xuất mới khi có nhãn khớp. Khi nguồn thay đổi, giữ dữ liệu đã xác nhận và đánh dấu hồ sơ cần rà. Giữ nguyên prompt đang dùng, màu hiển thị và phạm vi giao diện.

**Kết quả Job 1.** `src/translation/characters.js` xác thực bảng nhân vật, đọc nhãn đầu lượt và tính phần cập nhật registry. `src/translation/import.js` phân chế độ bằng schema của lượt xuất đã lưu, kiểm ID của từng phần và báo lỗi khi có nhiều payload. `src/storage/library.js` kiểm tra lại bản dịch và xung đột registry trước khi ghi cả hai trong cùng giao dịch. Khi đổi SRT hoặc biên tập, registry vẫn giữ theo tập và phát cảnh báo cần rà ở lần nhập v2 sau. `src/translation/prompt.js` tránh tái sử dụng lượt v2 cho prompt Legacy. `src/study.js` chuyển dữ liệu xung đột đã xem trước vào lần lưu. Các đề xuất mới có trạng thái chưa xác nhận. Giá trị đã lưu được giữ nếu AI đề xuất khác.

**Kiểm chứng Job 1.** Bốn ca trong `scripts/m1_dot2_cases.js` bao phủ Legacy và phiên bản lạ, Cleaner/Strict Part với JSON lồng và dữ liệu sai, Strict Patch nhiều phần, cùng các ca registry-only, hai lượt lưu đồng thời, khóa sau xem trước, nhập lại và migration. Baseline 151/151. Bản cuối Chrome 155/155 và Edge 155/155, đều exit 0. Build xác minh 23 tệp. Luồng v2 được kích hoạt trong kiểm thử bằng metadata lượt xuất. Prompt v1.2.1 và giao diện màu chờ Job 2 trở đi. Chờ nghiệm thu bằng gói review.

**Job 1 Fix sau review `93e4f1f`.** Chấp nhận `part` dạng chuỗi số nguyên dương an toàn trong Strict, giữ quy tắc Legacy. Tách cảnh báo thiếu key ở payload khỏi cảnh báo nhân vật chưa biết, và trả thống kê theo phần. Cleaner ưu tiên đọc code fence độc lập và từ chối nhiều payload hoặc khối lồng.

**Kết quả Job 1 Fix.** Đã xử lý finding 01, 02, 05 và 06 trong `src/translation/import.js` và `src/translation/characters.js`. `qualitySummary` đếm câu có bản dịch hợp lệ, câu thiếu, hồ sơ được khai báo hoặc thêm mới, màu và cảnh báo. Số thiếu key đếm theo cặp câu–nhãn người nói. Nhãn chưa biết có thể đồng thời thiếu key. Khi phần giải thích hở ngoặc và JSON nằm trong code fence độc lập, Cleaner vẫn đọc được. Nếu đầu vào thiếu ranh giới rõ, người dùng có thể dán lại một JSON thuần.

**Kiểm chứng Job 1 Fix.** Ba nhóm hồi quy mới trong `scripts/m1_dot2_cases.js` tái hiện lỗi trên `93e4f1f` và đều đạt sau vá. Các nhóm cũng kiểm tra Legacy nhập một phần khi có lượt v2, giữ hồ sơ cũ khi vai vế/xưng hô chưa khóa, bảo vệ màu và xưng hô đã khóa, giữ dữ liệu khi lỗi cứng và từ chối JSON lồng hoặc nhiều payload. Chrome và Edge đều 158/158, exit 0. Build xác minh 23 tệp, exit 0. Chờ review lại.

**Điều kiện trước khi bật v2 ở Job 2.** Xem trước phải hiển thị cảnh báo và từng xung đột hồ sơ, gồm tên, trường, giá trị đang lưu, đề xuất AI, trạng thái khóa và giá trị sẽ được giữ. Dữ liệu xung đột backend chuyển sang lần lưu hiện chỉ là ảnh chụp của lần kiểm tra để phát hiện cập nhật đồng thời. Hồ sơ cũ được giữ dù trường chưa khóa. Job 4 bổ sung thao tác chấp nhận hoặc từ chối từng thay đổi. Job 1 chỉ hỗ trợ cập nhật registry do thêm hồ sơ mới, kể cả khi lời dịch giữ nguyên.

### Triển khai liên tục Job 2–6

- Nền `14c23c9`, baseline Chrome 158/158. Sau mỗi Job chạy kiểm thử và build, cập nhật mục này, commit riêng rồi mới chuyển tiếp.
- **Job 2 · Prompt và nhập.** Gắn mẫu v1.2.1 đã chốt vào lựa chọn mới ở Bước 3. Chỉ lượt tạo bằng mẫu này mang schema v2. Chia theo preset hoặc giới hạn ký tự, gửi tối đa năm cue trước và sau, cùng bảng nhân vật hiện có. Xem trước hiển thị số liệu, cảnh báo, giá trị hiện tại và đề xuất trước khi lưu. Kiểm tra tái sử dụng lượt xuất và JSON hợp lệ duy nhất.
- **Job 3 · Hiển thị.** Một parser cho lượt thoại, SFX và dòng nối. Tên và bí danh đã xác nhận dùng màu hồ sơ ở danh sách và xem trước. Kiểm tra reset qua cue, giữ người nói qua SFX, và nhập nội dung HTML như văn bản.
- **Job 4 · Hồ sơ nhân vật.** Thêm/sửa/khóa/xác nhận theo tập, xử lý đề xuất, hợp nhất theo nhãn và hoàn tác có bảo vệ khi tab khác đã cập nhật. Kiểm tra Hex, khoảng cách OKLab và tương phản nền.
- **Job 5 · Chất lượng và chỉnh nhanh.** Gắn cảnh báo vào đúng cue, tách lỗi chặn với dấu hiệu cần rà. Sửa lượt và nhân vật, tách/gộp lượt, đổi SFX, hoàn tác/khôi phục và dùng lại lựa chọn Patch. Kiểm tra ID, mốc và tiếng Anh gốc giữ nguyên.
- **Job 6 · Xuất và khôi phục.** SRT sạch hoặc tô tên, ASS thoát ký tự và chỉ dựng màu đã xác thực, JSON sao lưu bản dịch/hồ sơ/khóa. Kiểm tra vòng xuất–khôi phục, an toàn dữ liệu, Chrome/Edge, build và giao diện khung hẹp.

**Job 2.** Tích hợp nguyên văn mẫu v1.2.1 với lựa chọn dịch theo nhân vật ở Bước 3. Preset chỉ định số câu tối đa, giới hạn ký tự có thể tạo thêm phần. Mỗi phần dùng registry của tập, có tối đa năm cue mỗi phía. Bước xem trước v2 hiển thị số liệu nhập và giá trị nhân vật được giữ hoặc đề xuất. Chrome 159/159, build 24 tệp. Ca UI kiểm tra chia phần, dùng tiếp registry, cùng lượt xuất và chuyển lại Legacy.

**Job 3.** Parser chung giữ người nói qua SFX trong một cue, nhận bí danh của hồ sơ đã xác nhận và reset khi sang cue khác. Danh sách câu, xem trước và so sánh ghi đè chỉ tô vùng tên. Nội dung gốc của bản dịch được dựng bằng text node. Chrome 160/160, build 25 tệp.

**Job 4.** Hồ sơ theo tập có thêm, sửa, xác nhận, bí danh, bốn khóa, hợp nhất và hoàn tác gần nhất. Chấp nhận hoặc bỏ đề xuất khi xem trước; trường bị khóa được giữ. Hợp nhất thay nhãn tại đầu lượt và giữ nguyên chữ trong lời thoại/SFX. Cảnh báo dùng ngưỡng khoảng cách OKLab 0,08 do dự án chọn và tỷ lệ tương phản 4,5:1 với nền đang dùng. Chrome 162/162, build 28 tệp, gồm ca hẹp 360px và tránh hoàn tác lên dữ liệu nguồn đã đổi. [W3C OKLab](https://www.w3.org/TR/css-color-4/) · [W3C WCAG](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html).

**Job 5.** Bảng rà phân biệt lỗi nhập chặn ở Bước 3 và dấu hiệu cần xem lại. Cảnh báo cho nhãn thiếu/không rõ, nhãn lặp ngay hoặc qua SFX, đoạn nghi rút gọn, lời hát, SFX và xưng hô có căn cứ. Nút cảnh báo dẫn đến câu tương ứng. Hộp chỉnh nhanh sửa bản Việt, gán người nói, tách/gộp lượt, đổi thoại/SFX, thêm nhân vật, hoàn tác và khôi phục bản trước khi chỉnh. ID, mốc và nguồn Anh giữ nguyên. Chrome 163/163, build 30 tệp.

**Job 6.** Mục Xuất phụ đề và sao lưu có SRT thường, SRT tùy chọn tô tên, ASS tô tên và JSON backup tập. SRT giữ mốc mili giây, ASS làm tròn ra ngoài đến 1/100 giây để giữ vùng hiển thị và dùng thứ tự màu BGR. Hai định dạng chỉ xuất cue có bản dịch. ASS bảo vệ dấu gạch chéo và dùng ngoặc nhọn toàn chiều rộng để văn bản không thành lệnh định dạng. Màu SRT tùy mức hỗ trợ của trình phát. [libass](https://github.com/libass/libass/wiki/Libass%27-ASS-Extensions) · [mpv](https://github.com/mpv-player/mpv/blob/master/sub/sd_ass.c).

JSON lưu nguồn, phạm vi tập, bản dịch, ghi chú, hồ sơ và khóa. Có thể khôi phục trên cùng video khi thư viện chưa có nguồn, hoặc gộp khi nội dung nguồn và mốc trùng. Mặc định bổ sung phần thiếu. Chọn ghi đè chỉ thay bản dịch trùng và trường chưa khóa, có kiểm tra lại dữ liệu trong giao dịch. Lượt xuất AI đang chờ và lịch sử hoàn tác cấp tập nằm ngoài bản sao lưu. Có hỗ trợ bản ghi video Legacy qua tập đang chọn.

**Nghiệm thu cuối.** Chrome 165/165, Edge 165/165, cả hai exit 0. Build xác minh 32 tệp, exit 0. Ca giao diện 360px đã tải backup thử và khôi phục bằng JSON dán. Ca lưu trữ kiểm tra phục hồi trên thư viện mới, giữ màu đã khóa, từ chối nguồn khác và đọc dữ liệu Legacy. Các ca trình duyệt dùng dữ liệu thử trên máy. Kiểm chứng chất lượng dịch AI và phát video YouTube thực tế của bản này còn để người dùng nghiệm thu.

### Final Fix · Gia cố trước phát hành

- Nền `3a906eb`, baseline Chrome 165/165. Giữ nguyên quy tắc dịch v1.2.1 và khuyến nghị AI. Bổ sung thông tin tên chuẩn, hồ sơ và bí danh đã xác nhận, khóa và yêu cầu xưng hô vào dữ liệu tham khảo của prompt. Cảnh báo khi nguồn đã đổi.
- Tính ngân sách hồ sơ và ngữ cảnh khi chia phần. Giữ mặc định 12.000 ký tự của Elis và cho chọn mức cao hơn. Hiển thị phần bị lược, số phần thực tế khi chọn Toàn tập và cho phép tạo lượt mới. Lượt cũ còn dùng để nhập JSON đang chờ.
- Đổi tên/hợp nhất cập nhật cả nhãn hiện tại và snapshot bản Việt trước chỉnh. Kiểm tra hoàn tác, khôi phục từ backup và bảo toàn nội dung ngoài nhãn. Cleaner từ chối nhiều payload khi đoạn thừa che ranh giới.
- Rà xác nhận hoàn tác cấp tập, thông báo xuất cue đã dịch, phạm vi JSON backup, cùng các ca khóa, mốc, ASS và cạnh tranh giữa tab. Phân biệt kết quả fixture với smoke test YouTube và AI thật.

**Kết quả Final Fix.** Cả bốn finding đã được xử lý. Prompt Part và Patch mang metadata khóa trong dữ liệu tham khảo; JSON AI vẫn giữ schema v2 đã chốt. Khi chia phần Elis tính đủ hồ sơ đã xác nhận/khóa, dành ngân sách cho ngữ cảnh và hồ sơ còn lại, và báo phần bị lược. Giới hạn nội bộ mặc định 12.000 ký tự; có thêm mức 18.000 và 24.000. Khi chọn Toàn tập mà vẫn chia, giao diện báo số phần. Lượt mới giữ nguyên lượt cũ và JSON cũ vẫn kiểm tra được.

Đổi tên/hợp nhất sửa nhãn trong bản Việt hiện tại và snapshot trước khi chỉnh. Hoàn tác khôi phục cùng registry. Không suy diễn tên cho snapshot cũ nếu thiếu ánh xạ. Undo được ghi rõ là lần sửa gần nhất của cả tập. Bản sao lưu lấy đúng tập và không chứa lượt xuất đang chờ hoặc lịch sử hoàn tác cấp tập. SRT/ASS có thông báo chỉ xuất câu đã dịch. Nhãn Chưa rõ dùng chữ mặc định nhất quán giữa trang học và các định dạng xuất màu.

**Kiểm chứng.** Chrome và Edge đều đạt 169/169; build 32 tệp; các lệnh exit 0. Bốn nhóm hồi quy kiểm tra khóa, hồ sơ 5/15/30 mục, thiếu ngân sách/đổi preset, Cleaner, đổi tên/hợp nhất, backup/undo và thay nguồn. Hai smoke test bằng Chrome DevTools đọc 68 và 99 dòng transcript tiếng Anh công khai rồi chuẩn hóa thành 64 và 85 cue. Trên fixture Elis, cả hai qua tạo Part 1 và Part 2, nhập JSON mẫu, khóa xưng hô, tô tên, Quick Edit, tạo Patch, SRT/ASS và backup/restore. Chrome mở được trang nhưng video không bắt đầu phát trong phiên thử. Chất lượng bản dịch từ AI thật và phát video nhúng trong extension cài đặt còn cần nghiệm thu. [The Joy](https://www.youtube.com/watch?v=FJKEt9DgFTk) · [The Bros](https://www.youtube.com/watch?v=bUGudiyGMl4).

### Đơn giản hóa sao chép prompt AI

- Mặc định Bước 3 dùng Dịch theo nhân vật v1.2.1, Toàn tập và giới hạn nội bộ Elis 24.000 ký tự. Cài đặt nâng cao gập sẵn, có preset, số câu tùy chỉnh, giới hạn ký tự và Legacy.
- Toàn tập thử dựng một phần với đủ cue nguồn. Nếu nội dung bắt buộc vượt giới hạn, Elis hiển thị dung lượng cần thiết và cho người dùng chọn chia hoặc tăng giới hạn trước khi tạo lượt xuất. Preset có số câu tối đa là lựa chọn chia chủ động. Sau khi đã chọn chia, các phần còn lại tiếp tục theo cùng lượt nếu cài đặt và phạm vi vẫn khớp.
- Giữ nguyên quy tắc v1.2.1, JSON, Validator, hồ sơ nhân vật, Patch Mode và các lượt xuất cũ. Kiểm tra luồng một phần, quá giới hạn, chọn chia/tăng giới hạn, nhập JSON cũ, Chrome, Edge và build.

**Kết quả.** Bản mặc định Toàn tập chỉ tạo lượt xuất sau khi đủ chỗ cho toàn bộ cue nguồn và thông tin bắt buộc, hoặc sau khi người dùng chọn chia. Hộp quá giới hạn có mức 36.000 và 48.000 để thử lại khi phù hợp. Với hồ sơ bổ sung, Elis vẫn dùng thông báo dung lượng hiện có. Luồng chọn phạm vi tập và cấu hình Legacy cấp thư viện giữ theo hành vi cũ. Các lượt Strict/Legacy đã lưu vẫn nhập được theo metadata của lượt.

**Kiểm chứng.** Ba ca Chrome tái hiện yêu cầu chưa có trên `41122ee` và đạt sau sửa, gồm 31 cue trong một prompt, chờ xác nhận rồi tiếp tục Part 2 cùng lượt, và tăng giới hạn để thử lại nguyên tập. Ca hồi quy Final Fix vẫn kiểm tra registry lớn và giữ lượt cũ qua hộp quá giới hạn. Chrome và Edge đều 172/172, build 32 tệp, tất cả exit 0. Chạy bộ tạo prompt trên transcript đã thu ở Final Fix cho The Joy (64 cue) và The Bros (85 cue) lần lượt dùng 17.561 và 18.665 ký tự khi chưa có hồ sơ, vừa một phần ở mức mặc định.

### Khảo sát nguồn phụ đề và tiêu đề · The Downer

- Nền `29daf70`. Chrome DevTools xác nhận tiêu đề đầy đủ từ player, kênh Cartoon Network UK, 711 giây, đúng một track `English` (`.en`), không có ASR được liệt kê. Bản chép lời qua `src/subtitles/youtube.js` cho 98 cue khớp SHA-256 với các cue đã lưu trong IndexedDB Edge. Cả 5 lỗi mẫu đã có ở nguồn (cue 45, 48, 54, 62, 76). Timedtext gốc và JSON3 đều trả HTTP 200 với nội dung rỗng ở lần thử.
- IndexedDB của `ml1V0P3VOyM` có `title` bằng ID từ bản ghi có phụ đề sớm nhất còn đọc được tới lúc tạo `exp-05` (v1.2.1). `src/study.js` bỏ qua tự nạp khi có phụ đề, còn `src/translation/prompt-v121.js` bỏ dòng tên nếu tiêu đề bằng ID. Chưa có bằng chứng về lý do lần lưu phụ đề ban đầu thiếu tên. Phạm vi sửa đề xuất là bổ sung tiêu đề riêng cho bản ghi dùng ID; giữ tên tự đặt, phụ đề, bản dịch và JSON. Lượt này chỉ khảo sát, chưa build hay chạy hồi quy.

### Bổ sung tiêu đề từ trình phát nhúng

- Ưu tiên metadata nhận qua kênh của iframe hiện tại. Khi iframe chưa cung cấp tên, thử một yêu cầu oEmbed từ cùng host YouTube đã cấp quyền, xác nhận ID trong URL nhúng trả về. `src/video/player.js`, `src/video/metadata.js` và `src/study.js` chỉ chuyển tiêu đề hợp lệ của video hiện tại. `src/storage/library.js` kiểm tra lại `title === videoId` trong transaction và cập nhật tên trên bản ghi gốc, giữ tên tự đặt và dữ liệu học. Người dùng vẫn có thể sao chép prompt khi chưa lấy được metadata.
- Nghiệm thu video mới hoặc đã có phụ đề, tên tự đặt, đổi tên từ tab khác, phản hồi cũ/sai ID và giá trị không hợp lệ. Kiểm tra cùng dữ liệu 98 cue của The Downer, prompt v1.2.1 đủ tên và nằm trong giới hạn Toàn tập 24.000 ký tự. Không đổi quyền, giao diện, bộ nạp phụ đề hay schema.
- Kiểm tra bản `dist` trên Edge headless với bản sao bản ghi The Downer từ hồ sơ thực tế, giữ nguyên dữ liệu học khi bổ sung tên. Nút sao chép tạo `exp-05`, một phần, 98 cue, 22.441 ký tự, đủ tiêu đề. Không gửi prompt mẫu sang AI.
- Build đóng gói 33 tệp. Chrome `158.0.8127.91` và Edge `158.0.4370.45` đều đạt 177/177 ca. Đã rà tình huống metadata đến muộn, sai ID, lỗi và tên người dùng thay đổi bên tab khác. Đang chờ review độc lập qua Claude.
- Anti rà `dd4dfbe..6c82231`, tập trung `41122ee..6c82231`, và báo 0 lỗi chặn. Đối chiếu `src/study.js`: sao chép trước khi nhận tên có thể tạo prompt thiếu tiêu đề. Một giây là thời gian chờ trước yêu cầu oEmbed, chưa gồm thời gian mạng và lưu. Sau khi tên đã lưu, sao chép lại sẽ tính tên vào ngân sách. Giữ hành vi dịch khi thiếu metadata. Dùng lại bằng chứng 177/177 ở cùng commit. Edge đã kiểm tra xuất prompt trên extension thật trong hồ sơ riêng. Chất lượng JSON từ AI thật và phát video chưa được nghiệm thu trong lượt này.

### Rà bố cục trang chuẩn bị bản dịch

- Đo bản `6c82231` trên Edge headless bằng 98 cue mô phỏng. Ở `1366×768`, video `718×404`, danh sách bắt đầu tại `y=651`, nút Lưu sau khi kiểm tra nằm tại `y=1145`. Ở `360×768`, Sao chép bắt đầu tại `y=788`, Lưu tại `y=1461`, không tràn ngang. Hồ sơ, Rà chất lượng, Xuất và Nhật ký đã gập mặc định. Đo khung hẹp cả hai chế độ màu, dùng lại bằng chứng hồi quy ở commit hiện tại, chưa đo phát video hay làm nghiên cứu người dùng.
- Đề xuất P0 trước Đợt 3: đưa tiêu đề video, tập và tiến độ lên vùng dễ thấy; giữ luồng Sao chép → Dán → Kiểm tra → Lưu; đặt tóm tắt và thao tác Lưu cạnh nhau, giữ xác nhận ghi đè; gom lối vào công cụ phụ. Giữ bảng màu hiện tại khi chưa có bằng chứng cần thay. Nghiệm thu ở `1366×768` và `360×768` với tập 98 cue, bàn phím và hai chế độ màu. P1 mới xét tìm/lọc và theo câu đang phát. Chưa chốt bố cục hay giao code.

## Đợt 3 · Xem hiểu, tự dịch và học tiếp

1. **Xem hiểu** hiện Vietsub sát mép dưới bên trong khung video theo mốc SRT. Đồng bộ khi người học tua, tạm dừng và phát lại. Câu chưa dịch có trạng thái rõ ràng.
2. **Tự dịch** hiện Engsub sát mép dưới bên trong khung video. Sidebar bên phải hiện mốc, câu Anh và ô điền tiếng Việt theo từng câu. Trong lúc làm, ẩn Vietsub, nghĩa từ, cách đọc và IPA. Cho tua tới câu bằng sidebar.
3. Tự lưu nháp theo video, tập và câu. Khôi phục tập, chế độ, câu đang làm và bản nháp khi mở lại. Chỉ hiện **Đã lưu** khi dữ liệu đã ghi thành công.
4. **Nguyên tắc giao diện theo nghiên cứu (Đợt 3):**
   - Khung phụ đề sát mép dưới bên trong video tối đa 2 dòng ngắn trên nền đen bán trong suốt (`rgba(0,0,0,0.7–0.8)`), cỡ chữ co giãn theo khung hình (khoảng `clamp(15px, 2.2vw, 20px)`).
   - Mỗi chế độ chỉ hiển thị đúng một ngôn ngữ phụ đề (Redundancy Principle): **Xem hiểu** chỉ hiện Vietsub trong video; **Tự dịch** chỉ hiện Engsub trong video, ẩn hoàn toàn Vietsub, nghĩa từ, cách đọc và IPA ở sidebar cho tới khi người học tự nhập đáp án hoặc bấm bỏ qua (Retrieval Practice).
   - Sidebar **Tự dịch** đặt ô nhập gọn theo từng câu ngay cạnh video (Spatial Contiguity), báo trạng thái lưu theo thời gian thực (**Đã lưu nháp** / **Đã lưu** chỉ sau khi ghi thành công), tô sáng câu đang phát (Signaling) nhưng tạm dừng tự cuộn khi người học đang gõ, và giữ focus trong ô nhập khi bấm **Nghe lại** (kèm phím tắt nghe lại).

**Điểm dừng 3.** Dùng video YouTube thật có hai tập. Đi hết luồng chọn B → lấy JSON từ AI → dán → xem Vietsub đúng câu → tự dịch → mở lại đúng nháp. Đối chiếu Chrome và Edge. Kiểm tra tab M0, **Tắt CC** và phát liền mạch vẫn dùng được.

### Kế hoạch triển khai Đợt 3 · nền `6c82231`

- 3A. Thêm chuyển chế độ **Chuẩn bị**, **Xem hiểu**, **Tự dịch** vào Trang học. `src/study/learning.js` và `study.html`/`study.css` dựng phụ đề bên trong khung video từ thời gian nội dung mà player đã báo. Xem hiểu chỉ hiện bản Việt của tập hiện tại; gặp đoạn trống thì video phát tiếp, câu thiếu bản dịch có thông báo riêng. Nghiệm thu tua tới/lùi, tạm dừng, phát tiếp, các đoạn trống và video không khớp ID.
- 3B. Dùng cùng bộ đồng bộ cho tiếng Anh và đánh dấu câu đang phát. Sidebar có danh sách mốc, ô dịch cho câu đang chọn và **Nghe lại** theo phạm vi câu. Tạm ngừng tự cuộn khi đang nhập hoặc đã chọn câu khác. `src/storage/library.js` lưu tiến độ riêng theo video, tập và phiên bản phụ đề trong transaction hiện có. Nghiệm thu đổi câu/tập, tải lại đúng chế độ và bản nháp, không ghép nháp vào nguồn đã đổi, giữ nguyên bản dịch mẫu, dùng bàn phím và khung hẹp.
- Phạm vi lượt này giữ lại luồng chuẩn bị và JSON v1.2.1. Cải tổ P0, chỉnh vị trí phụ đề, nộp/chấm bài, nghe chép và shadowing dùng đợt riêng. Ca tích hợp ở Điểm dừng 3 ghi rõ bằng chứng player thật và bằng chứng JSON từ AI thật.

**Bàn giao Đợt 3.** Ba chế độ dùng cùng player. Xem hiểu và Tự dịch hiển thị phụ đề theo thời gian nội dung trong khung Trang học. Danh sách Tự dịch đánh dấu câu đang phát, tạm dừng tự cuộn khi đang nhập hoặc duyệt danh sách. Nút Nghe lại và `Ctrl+Enter` trong ô nhập phát theo phạm vi câu, rồi giữ focus. Nháp và câu đang làm tách theo tập, không dùng lại khi phiên bản SRT đã đổi. Chờ review độc lập.

**Kiểm chứng.** `scripts/build.py` đóng gói 34 tệp. Chrome và Edge đạt 181/181 ca. Bốn ca mới phủ mốc và khoảng trống, tạm dừng, quảng cáo, sai video, lỗi phạm vi lưu, hai tab, đổi tập và khôi phục nháp. Trên `dist` thật trong hồ sơ riêng của cả hai trình duyệt, chọn Tập B của *The Web*, sao chép prompt, nhập lại nguyên văn ba bản dịch Claude đã cung cấp trước đó với thông tin lượt xuất mới, kiểm tra và lưu. Player YouTube thật hiện đúng Engsub và Vietsub ở `00:20.000`. Mở lại đúng Tập B, cue-4 và nháp. Nút Tắt CC vẫn dùng được. Không gửi một yêu cầu mới sang Claude. Phụ đề Elis nằm trong khung trang học, toàn màn hình riêng của iframe YouTube nằm ngoài phép thử. [Video thử](https://www.youtube.com/watch?v=VsMwXrE0KbA).

### Vá toàn màn hình Đợt 3

- Nút **Toàn màn hình Elis** mở cả vùng học. Xem hiểu giữ Vietsub. Tự dịch giữ Engsub, danh sách câu và ô nháp. Chuẩn bị mở video và điều khiển. Bố cục hẹp xếp sidebar dưới video. Lối thoát trên trang và Escape cập nhật đúng trạng thái. Cùng iframe, vị trí phát và dữ liệu khi vào hoặc thoát.
- Ẩn nút toàn màn hình riêng của iframe YouTube trên Trang học. Nghiệm thu bằng player thật trên Chrome/Edge và ca trình duyệt giả lập, gồm từ chối fullscreen, khung hẹp và tiếp tục nhập nháp sau khi thoát.

**Kết quả.** `study.html` và `study.css` dùng cả vùng học làm phần tử fullscreen. `src/study.js` đồng bộ nút khi mở, thoát và khi trình duyệt từ chối. `src/video/player.js` đặt `fs=0` và bỏ quyền fullscreen riêng của iframe. Build 34 tệp. Chrome và Edge đều đạt 182/182. Bản `dist` thử với player YouTube thật trong hồ sơ riêng: phụ đề Anh và Việt hiện ở `00:20.000` trong fullscreen, sidebar Tự dịch ở bên phải tại `1366×768`, xuống dưới tại `360×768`, không tràn ngang. Thoát giữ đúng iframe và nháp. Ca giả lập phủ thoát qua sự kiện trình duyệt và yêu cầu bị từ chối. Chờ review độc lập.

### Phương án đã chốt · Toàn màn hình ưu tiên video

- Nền `79cb4d9`. Tiếp tục dùng nút **Toàn màn hình Elis** và `#study-workspace`. Trong **Xem hiểu**, khung video chiếm toàn bộ vùng hiển thị, giữ tỷ lệ gốc và Vietsub phủ ở mép dưới. Các nút của Elis nổi trên khung, tự ẩn khi không thao tác và hiện lại khi rê tới vùng điều khiển, điều hướng bằng bàn phím hoặc chạm vùng nút. Giữ lối thoát bằng nút và Escape.
- Trong **Tự dịch**, mở sidebar mặc định và cho **Thu gọn** hoặc **Mở bài tự dịch**. Khi mở, sidebar nằm bên phải ở desktop và dưới video ở khung hẹp. Khi thu gọn, video chiếm toàn màn hình và vẫn hiện Engsub. Giữ câu đang chọn, nội dung đang gõ và kết quả lưu nháp qua thao tác mở, gập và thoát. Trạng thái gập chỉ dùng trong phiên fullscreen. Không cần nạp lại iframe hoặc thêm trường lưu trữ.
- Triển khai bằng markup, CSS và điều khiển fullscreen hiện có trong `study.html`, `study.css` và `src/study.js`. Giữ bộ đồng bộ phụ đề, IndexedDB, luồng Chuẩn bị và các hành vi ngoài fullscreen. Dùng lại ca hồi quy fullscreen và mở rộng kiểm tra bố cục, gập mở, thao tác bàn phím và hiển thị nút.
- Nghiệm thu Chrome và Edge với video thật ở `1366×768` và `360×768`. Xem hiểu lấp đầy vùng hiển thị và Vietsub vẫn bám thời gian khi tua. Tự dịch giữ Engsub, sidebar khi gập không lấy chỗ và khi mở lại khôi phục đúng câu đang làm, nháp và khả năng nhập. Nút hiện lại khi thao tác, Escape thoát đúng, player không nạp lại, khung hẹp không tràn ngang. Chạy build và hồi quy trước khi bàn giao.

**Kết quả.** Build 34 tệp, Chrome và Edge đều 182/182. Thử bản `dist` với player YouTube thật trong hồ sơ riêng. Xem hiểu và Tự dịch khi gập sidebar đều lấp đầy khung; phụ đề hiện ở mốc `00:20.000`. Sidebar mở lại giữ câu và nháp ở cả `1366×768` và `360×768`. Thanh nút tự ẩn, rê góc trên bên phải khung video hiện lại. Escape từ ô nhập thoát toàn màn hình và giữ nháp vừa lưu. Đã thử lại Chrome khi lần đầu iframe YouTube trễ tín hiệu sẵn sàng. Chưa thử trên thiết bị cảm ứng thật. Chờ review độc lập.

### Điều hướng từng câu và thử Nghe chép · nền `4a25f2c`

- Tự dịch dùng một câu Anh và một hàng nhập tiếng Việt tại một thời điểm. Ba nút biểu tượng **Câu trước**, **Nghe lại**, **Câu sau** thao tác trên câu của tập hiện tại. Nút chuyển câu tua đến đầu câu tương ứng; nút **Nghe lại** phát đến cuối câu. Giữ nháp Tự dịch đã có và không chấm từng chữ tiếng Việt.
- Đây là phần Nghe chép đầu của M02. Ẩn cả hai ngôn ngữ trên video và không đưa đoạn thoại gốc vào sidebar Nghe chép. Giữ cùng ba nút. Enter kiểm tra tiếng Anh ngay tại chỗ, bỏ qua hoa/thường và dấu câu thông thường, giữ cách viết và thứ tự từ. Từ khớp có màu xanh và nhãn trợ năng; từ sai, thiếu hoặc thừa hiện `**`; tiếp tục sửa và bấm Enter. Chỉ hiện nguyên văn khi người học yêu cầu xem đáp án. Bài Nghe chép chỉ giữ trạng thái trong Trang học đang mở. Không ghi nháp bài nghe vào IndexedDB.
- Nghiệm thu câu đầu/cuối, phản hồi khi chép đúng nhưng thiếu dấu câu hoặc viết thường, từ thiếu giữa câu không làm lệch từ sau, từ chèn thừa, câu chỉ có chú thích âm thanh, phát lại theo mốc, nâng cấp dữ liệu học cũ, fullscreen và không tràn ngang trên Chrome/Edge. Các luồng nộp bài, nhận điểm AI và sổ lỗi vẫn thuộc các bước tiếp theo của M02.

**Kết quả.** Tự dịch và Nghe chép dùng chung ba nút biểu tượng và bộ phát lại theo mốc. Bộ đối chiếu trong `src/study/dictation.js` canh theo từ để câu thiếu/thừa vẫn nhận được các từ đúng phía sau. Bài Nghe chép giữ câu trả lời trong bộ nhớ của tab, không dùng giao dịch IndexedDB. Build 35 tệp, Chrome và Edge đều đạt 187/187. Thử bản `dist` với YouTube thật ở `00:20.000`: nút câu trước/sau giữ nháp Tự dịch, Enter che đúng từ thiếu, nhận chữ hoa/thường và dấu câu, fullscreen `360×768` không tràn ngang, tải lại không khôi phục bài Nghe chép. Dùng phụ đề Anh hiện có làm chuẩn, nên độ chính xác phụ thuộc nguồn. Chờ review độc lập.

### Bảy nâng cấp Trang học · nền `8f395ad`

1. Tự dịch và Nghe chép phát câu đang chọn và tự dừng theo mốc. Áp dụng cho nút ▶ của Elis và thao tác Play trong iframe khi học từng câu; đổi câu hoặc chọn chế độ không để lượt cũ chạy tiếp. Xem hiểu vẫn phát liền mạch. Kiểm tra cả mẫu thời gian đến muộn và transcript có mốc cuối ước tính.
2. Bảng `«`/`»` trượt từ mép phải, đè trên video và không co khung video. Kéo chỉnh độ rộng hoặc dùng bàn phím. Một câu, một ô và ba nút ⏮ ▶ ⏭; bỏ trình chọn câu, mốc, số đếm và tốc độ khỏi bảng. Phần trống dưới bảng dành cho phụ đề và điều khiển.
3. Dãy Task 1–4 ở dưới video. Task 1 đạt khi phát tới cuối tập trong Xem hiểu; Task 2 đạt khi điền đủ câu Việt; Task 3 đạt khi tất cả câu có lời đã đối chiếu đúng trong phiên. Xanh lá **Đã xong**, đỏ **Đang làm**, vàng **Còn thiếu**. Task 4 báo **Chưa có**. Không dùng điểm AI ở lượt này.
4. Khôi phục fullscreen gốc của YouTube, bỏ nút fullscreen Elis. Bảng và lớp phụ đề Elis dùng ở Trang học bình thường.
5. Đưa **Chuẩn bị nội dung** ra ngoài Task và chuyển **Nhật ký đo** vào mục kỹ thuật. Giữ quy trình chọn tập, chuẩn bị JSON và công cụ hỗ trợ khi player lỗi.
6. Hiện màu tên nhân vật ở Vietsub và Engsub khi có căn cứ. Dùng nhãn có sẵn hoặc một người nói duy nhất xác định được qua bản Việt cùng câu. Câu nhiều lượt chưa có ánh xạ giữ nguyên Engsub. Không đổi transcript hay prompt.
7. Thêm **Phụ đề Elis** để chỉnh cỡ chữ, độ đậm nền, vị trí cao/thấp và bật/tắt tên màu theo trình duyệt. Đổi có hiệu lực ngay, Nghe chép luôn ẩn phụ đề.

Nghiệm thu Chrome và Edge, gồm quay lại trước/sau, Play trong player, dừng ở mốc, trạng thái Task, gập/mở/kéo bảng, fullscreen gốc, tùy chọn phụ đề, nguồn nhiều lượt và bố cục 360 px. Nộp bài và chấm lại dưới 70% để sau.

**Kết quả.** Build 37 tệp, Chrome và Edge đều đạt 193/193 ca, Node kiểm tra cú pháp đạt. Bốn ca mới cho bộ phát phủ mẫu đến muộn, lần tua ngược, thiếu xác nhận tua, mất mẫu thời gian khi đang chạy và gửi lại lệnh dừng. Qua bộ kiểm thử Trang học, đổi Task/hướng phát xử lý đúng mốc, trạng thái màu và nháp theo tập. Hai ca phụ đề phủ màu tên, không ghép tên Engsub khi nhiều lượt thiếu ánh xạ, và khôi phục tùy chọn hợp lệ sau tải lại.

**Player thật.** Trong hồ sơ riêng của Chrome và Edge, nút ▶ của Elis dừng ở `18.063`/`18.267` giây (mốc cuối `18.000`); Play gốc dừng ở `27.124`/`27.113` (mốc cuối `27.000`). Phím `F` mở fullscreen của iframe gốc. Đã xác nhận bảng kéo rộng mà khung video giữ nguyên, gập/mở giữ nháp, khung `360 px` không tràn, Engsub hiện tên màu khi có căn cứ, chỉnh cỡ/vị trí áp dụng ngay, Nghe chép giữ phụ đề ẩn. Mốc kết thúc bản chép lời YouTube có thể là mốc ước tính. Chờ review độc lập.

### Sửa toàn màn hình học, dấu câu và đoạn thoại nhiều người · nền `06d8c89`

- Giữ fullscreen gốc YouTube và thêm **Toàn màn hình học** cho vùng Trang học. Xem hiểu giữ Vietsub, Tự dịch giữ Engsub cùng bảng trượt, Nghe chép giữ ô nhập nhưng vẫn ẩn lời. Vào/thoát không tạo lại iframe hay xóa bài đang làm. Kiểm tra nút thoát, Escape và khung hẹp.
- Nghe chép chấp nhận thiếu dấu nháy ở dạng rút gọn thông dụng rõ nghĩa như `im` và `dont`. Giữ phân biệt các cặp dễ nhầm như `were` và `we're`. Dấu chấm kết câu trong nguồn phải được gõ và được đối chiếu đúng vị trí. Các dấu câu thông thường khác tiếp tục được bỏ qua.
- Ca mục tiêu là cue-4 của *The Downer* (`00:35–00:44`), tiếng Anh gộp lời Anais và Darwin. Hiện màu/tên theo từng lượt khi ASR và bản Việt có căn cứ ghép lượt, giữ nguyên chữ và mốc của nguồn. Bỏ giới hạn thừa làm mất phần sau của cue dài. Không sửa prompt dịch và không tác động bộ chấm tiếng Anh từ việc thêm nhãn hiển thị.

**Đã thực hiện.** `study.html`, `study.css`, `src/study.js` và `src/study/learning.js` thêm toàn màn hình của vùng học, giữ cùng iframe và cho cuộn phụ đề khi dài hơn vùng hiển thị. `src/translation/characters.js` nhận nhãn `**Tên**:` để dùng đúng hồ sơ khi nhập JSON. `src/study/captions.js` dùng lại màu đã lưu, có màu mặc định cho nhãn được đánh dấu rõ trong bản cũ và chỉ ghép nhiều lượt tiếng Anh khi có dấu hiệu phân lượt khớp bản dịch. `src/study/dictation.js` xử lý dấu nháy và dấu chấm. Chờ review độc lập.

**Player thật.** Đã dùng bản `dist` với video `ml1V0P3VOyM` và nạp mẫu đúng lời, bản dịch và mốc `00:35–00:44` vào hồ sơ Chrome/Edge riêng. Cả hai hiện tên màu Anais và Darwin trong Xem hiểu và Tự dịch, giữ đủ lượt cuối, giữ bảng học ở khung `360 px` và giữ nháp cùng iframe sau Escape. Nghe chép ẩn phụ đề, nhận `im here. dont wait.`, báo đúng một chỗ thiếu với `im here dont wait.`. Luồng lấy transcript và bản dịch AI mới nằm ngoài ca kiểm tra này.

**Hồi quy.** Build 37 tệp, Chrome và Edge đều đạt `197/197`. `scripts/m1_cases.js` phủ dấu câu, dạng rút gọn và trường hợp thiếu căn cứ phân vai. `scripts/m1_dot2_cases.js` phủ vào/thoát toàn màn hình, câu dài ở `360 px` với cỡ chữ `150%` và phân vai Anais/Darwin. Lượt chạy cuối chỉ nới thời gian thu kết quả fixture từ 30 lên 90 giây tại máy này; các ca và khẳng định giữ nguyên. Kiểm tra cú pháp và `git diff --check` đạt.

### Giữ bài tập trong toàn màn hình và hiển thị thời gian đoạn · nền `2ae0fa4`

- Trình phát nhúng dùng nút toàn màn hình của Elis để giữ phụ đề và bảng bài tập. Kiểm tra bấm từ Task 1 rồi chuyển Task 2 và 3 bằng trình duyệt thật, đo phần chữ và nút « có nằm trong khung nhìn hay không. Task 2 giữ câu đang học khi tạm dừng, Task 3 ẩn lời.
- Xác minh Task 2 dùng tên trong bản dịch đã lưu cho câu tiếng Anh khi có căn cứ, kể cả bản dịch cũ có nhãn tên nhưng chưa lưu màu. Giữ nguyên lời nguồn để chấm Nghe chép.
- Bảng « của Task 2–3 hiển thị vị trí câu và thời gian đã phát / thời lượng của câu, kèm thanh tiến độ. Chuyển câu hoặc nghe lại đặt đồng hồ về đầu đoạn. Dữ liệu thời gian vẫn theo mốc của phụ đề gốc.

**Đã thực hiện.** `src/video/player.js`, `study.html` và `study.css` đưa nút toàn màn hình lên khung video và dùng toàn màn hình của Trang học làm đường vào duy nhất trong Elis. `src/study/learning.js` theo câu đang phát khi chuyển từ Task 1 sang Task 2, giữ phụ đề Anh theo câu được chọn khi tạm dừng, và cập nhật thời gian từ tín hiệu của trình phát, bỏ qua quảng cáo. `src/study/drawer.js` và CSS giữ chú thích cách bảng học ở khung rộng. `src/study/captions.js` nhận nhãn tên rõ trong bản dịch cũ, vẫn giữ màu hồ sơ nếu có. Chờ review độc lập.

**Player thật.** Bản `dist` chạy video `ml1V0P3VOyM` trên Chrome và Edge với phụ đề mẫu cài sẵn. Đã vào fullscreen từ Task 1, chuyển sang Task 2 và đo hộp phụ đề nằm trong khung. Hai tên Anais/Darwin lấy từ bản dịch cũ chưa có hồ sơ màu. Đồng hồ chạy tới `0:01 / 0:09`. Ở Task 3, nút « gập và mở được, phụ đề ẩn, sang câu kế hiện `3 / 3` và đặt đồng hồ về `0:00 / 0:05`. Escape giữ nguyên iframe. Ca này dùng dữ liệu mẫu, chưa chạy lại bước lấy transcript và dịch từ AI.

**Hồi quy.** Build 37 tệp. Chrome và Edge đạt `198/198` với 90 giây chờ kết quả fixture. Đã chạy lại sau khi đổi assertion của ca cầu nối iframe sang helper có sẵn. `node --check` và `git diff --check` đạt.

### Video phủ toàn màn hình và bảng luyện tập dễ thao tác · nền `5084a5d`

- Toàn màn hình ưu tiên video phủ toàn bộ vùng hiển thị, nền đen theo tỉ lệ video. Đưa điều khiển Elis vào lớp phủ mở theo yêu cầu, giữ nút thoát, phụ đề và lối mở bảng luyện tập.
- Task 2–3 xếp nút nghe lại nổi bật và đồng hồ ở trên, ô nhập lớn ở giữa, nút trước/sau và số câu ở dưới. Dùng placeholder và ghi chú Enter gọn, giữ nhãn trợ năng, nháp và thao tác bàn phím.
- Task 2 hiển thị các tên có trong bản dịch đã lưu, kể cả khi chưa ghép được tên với từng lượt Anh. Khi chưa rõ ranh giới, trình bày tên riêng khỏi lời thoại. Giữ prompt và dữ liệu JSON hiện có.

**Kết quả.** `study.html`, `study.css` và `src/study.js` đưa tùy chọn fullscreen vào lớp phủ, đóng sau khi đổi Task và giữ video suốt lúc chuyển. Bảng luyện tập có nút nghe lại màu nhấn, ô nhập tối thiểu 88 px, gợi ý Enter trong Task 3 và điều hướng ở dưới. `src/study/captions.js` hiển thị dòng tên riêng trên lớp phụ đề video Task 2 khi bản Việt có nhãn nhưng lời Anh chưa phân được lượt. Tên có căn cứ ghép lượt vẫn nằm cùng câu. `src/study/learning.js` cập nhật placeholder và mô tả trợ năng theo Task. Chờ review độc lập.

**Kiểm chứng.** Build 37 tệp, `node --check` và `git diff --check` đạt. Chrome/Edge `199/199` mỗi trình duyệt với 90 giây chờ fixture. Bản `dist` phát video `ml1V0P3VOyM` với dữ liệu mẫu. Khung iframe bằng viewport ở Chrome `762×484` và Edge `1000×760`; khung `360×768` giữ nút bảng trong tầm nhìn. Tên Anais/Darwin hiện trên video từ JSON mẫu cũ thiếu ranh giới lượt Anh. Vị trí nút nghe lại, ô nhập, điều hướng và kích thước ô được đo trên cả hai trình duyệt. Chưa kiểm tra dữ liệu IndexedDB trong hồ sơ người dùng và chưa cần tạo lượt dịch AI mới.

## Tổng kết M01

- **Mở video và chọn tập.** Popup mở video YouTube đang xem hoặc nhận link dán. Elis dùng lại tab học, lưu video trong thư viện, thử lấy bản chép lời tiếng Anh và cho chọn phạm vi học theo câu. Mốc cuối từ bản chép lời có thể là mốc ước tính.
- **Chuẩn bị bản dịch.** Sao chép prompt v1.2.1 sang AI rồi dán JSON để xem trước và lưu. Mặc định thử xuất toàn tập trong 24.000 ký tự và hỏi trước khi chia vì vượt giới hạn. Có hồ sơ và màu nhân vật, hiệu đính câu đã chọn, bộ kiểm tra nhập, xuất SRT/ASS và sao lưu/khôi phục theo tập.
- **Học theo video.** Xem hiểu chạy Vietsub theo video. Tự dịch hiện Engsub và tên có căn cứ, phát lại theo câu và tự lưu nháp trên máy. Toàn màn hình giữ phụ đề và bảng học; bảng có thời gian đoạn, tiến độ và điều hướng. Nghe chép cơ bản của M02 đã có mặt trong bản build, với Enter kiểm tra ngay và ẩn lời. Task 4 Shadowing chưa triển khai.
- **Bằng chứng chốt.** Bản mã `ba38f2f` đạt `199/199` trên từng trình duyệt Chrome và Edge; phát video thật với phụ đề mẫu, gồm ca toàn màn hình và tên nhân vật trên video. Bằng chứng này dùng dữ liệu mẫu, chưa xác nhận lại một vòng từ bản chép lời đến JSON AI thật trên hồ sơ người dùng. Lượt chốt chỉ cập nhật tài liệu và đối chiếu commit trên GitHub, dùng lại kết quả kiểm thử của cùng bản mã.

## Điều phối và bàn giao M01

- Neon High dùng `agy-orchestrator` để điều phối và `ui-ux-pro-max` khi xử lý giao diện. Đọc diff tại repo chung. Dùng `understand-diff` khi cần lần theo ảnh hưởng giữa các mô-đun. Dùng Chrome DevTools MCP khi kết nối được hoặc dùng Chrome CDP khi phù hợp. Tra Context7 hoặc Firecrawl khi cần tài liệu cụ thể.
- Áp dụng cách phân việc trong `AGENTS.md`. Khi cần Sol, dùng một job mới qua `codex exec` với `gpt-6.2-sol`, reasoning high và `$codex-62-sol`. Người triển khai chạy test logic liên quan. Neon kiểm tra thay đổi và phụ trách các ca Chrome/Edge của đợt. Nếu CLI bị chặn, lưu brief gọn trong `SOL_BRIEF.md`.
- Sau mỗi lượt sửa code hoặc giao diện, chuẩn bị `SONNET_REVIEW.md` theo `AGENTS.md`. Người dùng tự copy qua Claude và dán phản hồi về. Neon đối chiếu phản hồi với mã và test trước khi chốt hoặc giao vá.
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
