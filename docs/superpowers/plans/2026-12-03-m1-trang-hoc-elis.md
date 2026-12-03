# Elis M1 (M01) — Một tập học được

Trạng thái ngày 03/12/2026 · Đã hoàn tất [Đợt 1](../../m1-dot-1-thu-vien-srt.md), [Đợt 2](../../m1-dot-2-prompt-json.md), [bổ sung tự nạp Bản chép lời YouTube](../../m1-dot-2-prompt-json.md) (`05b1a28`/`694cd15`) và **Bản vá trước Đợt 3 · Ô link popup và khung cuộn** (`32c93d7`). Bản vá đạt **`134/134`** trên Chrome và Edge. Claude chốt bản vá với **0 lỗi chặn**. Trước **Đợt 3** còn ca nghiệm thu tay dùng video thật và JSON từ AI thật trên Edge.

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

### Kiểm chứng đọc cảnh phim

- Theo kết quả Gemini do người dùng gửi, lượt chỉ có transcript và lượt dán link YouTube đều dựa trên văn bản. Lượt đính kèm clip *The Joy* trả được chi tiết hình và tiếng ở khoảng 00:22–00:30. Kết quả nhận diện Anais nói với Richard, còn `them` chỉ Gumball và Darwin. Cách xưng **con** và gọi **hai anh ấy** phù hợp với cách hiểu cảnh đó. Đây là kết quả của một clip do người dùng thử.
- Khi triển khai đọc cảnh, dùng thông tin nhận diện theo từng lượt thoại. Nhãn hiển thị trên phụ đề chỉ dùng **tên nhân vật và lời thoại**, chẳng hạn **Anais** và câu nói của Anais. Mô tả ngoại hình hoặc hành động chỉ dùng làm căn cứ nhận diện, tách khỏi phụ đề và dữ liệu bản dịch. Một mã phụ đề có nhiều người nói thì mỗi lượt có thể mang tên riêng khi đã nhận diện được.
- **Bản sửa trong luồng dịch hiện tại.** Dán thông tin đã xác định từ clip vào **Ghi chú xưng hô và ngữ cảnh**. Prompt yêu cầu AI dùng thông tin đó để dịch như thoại phim, viết mỗi lượt trên một dòng và dùng mẫu `Tên: lời thoại` khi biết tên. Các lượt trong cùng một mã câu vẫn nằm trong một trường `vi`. Khi dán JSON mới, Elis bỏ phần trong ngoặc sau nhãn tên dạng `Tên (mô tả):` và giữ phần trong ngoặc thuộc lời thoại.
- **Kiểm tra.** Hai ca prompt và nhập JSON phát hiện thiếu hướng dẫn hoặc còn mô tả ở bản cũ. Sau khi sửa, 7/7 ca Node chọn lọc đạt, cùng `node --check` và `git diff --check`. Ca giao diện và bản dịch AI thật chờ build của Neon. [Gói review Claude](../../../SONNET_REVIEW_M01_prompt_context.md)
- **Neon build & nghiệm thu cuối (`C:\Elis_Beta\dist`):**
  - Build `python scripts/build.py` đóng gói hợp lệ `22` tệp trong `C:\Elis_Beta\dist`.
  - Cập nhật `scripts/m1_dot2_cases.js` (`checkPrompt` khớp đúng dòng `^cue-id$` và kiểm tra ID/text trong `LỜI THOẠI CẦN DỊCH` để không đụng `Việt đã lưu`; sửa dòng 914 bỏ `supplement.hidden` sang kiểm tra `copy.disabled` và `#copy-missing-prompt === null`).
  - Bộ test tự động (`python scripts/test_m0.py`): **Chrome `142/142 passed`** và **Edge `142/142 passed`** (gồm các ca popup `activeTab` mở một chạm từ YouTube và giữ tab cũ không sinh trùng).
  - Kiểm tra unpacked `C:\Elis_Beta\dist` qua CDP trên Chrome và Edge (`0` lỗi console): gọi `elis:open-study` cho video `M7lc1UVf-VE` mở đúng `1` tab `study.html?v=M7lc1UVf-VE&source=popup`; gọi lại khi quay về tab YouTube tái sử dụng đúng tab ID đó (`679269466` trên Chrome, `139581378` trên Edge), không sinh tab trùng; trên `study.html` chỉ có `1` nút `#copy-translation-prompt` (**Sao chép prompt**), không còn `#copy-missing-prompt`.
  - **Còn thiếu (cần thao tác tay):** bấm trực tiếp icon thanh công cụ OS trên tab YouTube thật để xác nhận cấp `activeTab` ngoài fixture, và chạy thử bản dịch AI thật + rà soát theo `SONNET_REVIEW_M01_prompt_context.md` / `SONNET_REVIEW_M01_popup_2A.md`.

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
