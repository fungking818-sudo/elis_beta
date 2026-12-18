# Elis · Kế hoạch UI/UX cho Xem hiểu và Nghe chép

> **V3a, V2 và bản chỉnh V2.1 đã có bản nháp để dùng thử.** Nhánh `codex/elis-study-ui-draft` bắt đầu tại [`8a0249e`](https://github.com/fungking818-sudo/elis_beta/commit/8a0249ef103e83e55367833f3bc890007eef85df). Dừng tại V2.1 để kiểm tra trên phim thật, nhất là tua tay khi đang tạm dừng. Chưa triển khai V4, V3b, V5 và V1.

## 1. Một buổi học sẽ diễn ra thế nào?

Người học B1 đang theo dõi phim, nghe hụt một câu. Họ có thể chọn ngay một trong ba việc, không phải làm lần lượt.

| Lúc này tôi muốn… | Thao tác | Kết quả |
|---|---|---|
| Tua nhanh khi xem | ← / → khi YouTube giữ tiêu điểm | Dùng điều khiển gốc của YouTube. Elis không bắt phím mũi tên trong ô gõ. |
| Dừng lại để nghe cho rõ | 🎧 Luyện đoạn này | Mở bảng luyện, ẩn lời, phát đoạn một lần rồi dừng. Có thể nghe lại, gõ, kiểm tra và về phim. |
| Giữ câu này để xem sau | ⋯ → Ghi chú câu này | Lưu câu vào Sổ ghi chú, không dừng phim. Từ sổ có thể mở lại đoạn và bấm tai nghe khi muốn luyện. |

**Ôn hôm nay** là lối vào tự chọn đầu buổi, chỉ hiện số câu khi đã tính được hàng ôn cho tập hiện tại. Không bật bảng, đếm ngược hay ép hoàn thành. Trong lúc xem có thể vào qua Thêm. Bảng luyện dùng chung ô gõ và nút phát. Không xếp Ôn và Nghe chép thành hai thẻ trên phim, không đề nghị chuyển sang ôn giữa lúc gõ.

**Phát đoạn luyện.** 🎧 dùng đơn vị Nghe chép chứa đoạn lời đó, có thể là nhóm nhiều câu đã ghép. Nhãn “đoạn” tránh hứa rằng mỗi mốc YouTube luôn là một câu tròn nghĩa. Không đổi cách ghép, mốc nguồn hoặc đệm phát. Không khôi phục nút tua ±5 giây.

### Toàn màn hình Elis là luồng ưu tiên

```text
Xem yên                 ──                (gờ nhỏ giữa mép trên)
Gọi cụm lệnh     [🎧] [Lưu vị trí] [⋯] [⛶]
Đang luyện       Phim  │ Đoạn 42    Lưu vị trí   [»] [⛶]
Thu bảng         Phim  │                             [«]
Đang ôn          Phim  │ Ôn hôm nay · 1/3       [»] [⛶]
```

Mỗi dòng là một thời điểm. Không có hai thanh bao quanh video.

- Giữ gờ mờ ở giữa mép trên, cả lúc tạm dừng. Rê vào gờ, chạm hoặc Tab để hiện cụm. Khi mới vào toàn màn hình cho thấy cụm trước khi tự thu. Không ẩn khi con trỏ ở trên nút hay khi đang thao tác bằng bàn phím. Có nhãn khi rê hoặc nhận tiêu điểm, vùng bấm chính ít nhất 44×44 px. Trên cảm ứng phải tìm được điểm chạm ngay từ đầu.
- Chỉ bắt thao tác ở phần Elis sở hữu. Không phủ lớp trong suốt lên phim, không trông chờ phím tắt khi YouTube giữ tiêu điểm. Kiểm tra bánh răng, CC, thanh tua, Play/Pause và phụ đề dài. Bấm vào iframe đóng menu và giữ tiêu điểm ở video.
- Trong Thêm có Phụ đề, Ghi chú câu này, Sổ ghi chú, Mở vị trí đã lưu, Tiếp tục bài dở, Ôn hôm nay và Kể lại tùy dữ liệu. Không xếp nút quản lý lên video. Giữ công cụ khôi phục câu nghi sai ngay cả khi hàng ôn trống.
- Ngăn luyện tối phủ bên phải. Ở màn hẹp dùng phần dưới khung, chừa điều khiển gốc. Khi mở bảng, thu cụm lệnh, giữ lối thoát toàn màn hình trên ngăn. Khi thu bảng, « mở lại đúng bài, giữ ẩn đáp án và vẫn gọi được điều khiển khung. Thu/mở không nộp, bỏ qua hay đổi mốc.
- Mỗi trạng thái có một lệnh quay về theo nơi xuất phát. **Về phim** từ luyện lẻ phát tiếp ở cuối đoạn đã luyện như hiện tại. Từ ôn, khôi phục mốc phim và trạng thái phát hoặc dừng trước khi vào ôn. Chỉ dùng **Về bài** nếu một đường vào ôn trực tiếp từ bài còn tồn tại khi chuyển đổi giao diện. Thoát toàn màn hình chỉ thay kích thước.
- Mở Kể lại từ Thêm, chọn Nói hoặc Viết, xem lại cảnh, lấy prompt. Chuẩn bị trong Elis, gửi qua chat ngoài có thể cần chuyển cửa sổ.

### Cửa sổ thường

```text
Elis    Thư viện / Tên video · Tập ▾              Tài liệu    ☰
┌────────────────────────────────────────────────────────────┐
│                       Video YouTube                        │
│                Phụ đề Elis khi đang bật                    │
└────────────────────────────────────────────────────────────┘
Phụ đề ▾       Lưu vị trí               🎧 Luyện
```

- Khi mở tập, có thể chọn Ôn hôm nay nếu có câu hoặc tiếp tục xem ngay. Khi video phát, lời mời thu vào Công cụ học. Không hiển thị thời gian ôn ước đoán khi chưa đo.
- Công cụ học ☰ có các lệnh phụ tương ứng với Thêm. Tiến độ và Cài đặt ở cuối. Phụ đề dùng một nút cho Anh, Song ngữ, Ẩn chữ và tùy chọn hiển thị. Không lặp chức năng CC, tua hay tốc độ của YouTube trong Xem hiểu. Giữ nút toàn màn hình dễ thấy.
- Khi chưa có video, ưu tiên Thư viện. Khi thiếu phụ đề, chỉ đường tới Tài liệu → Nhập phụ đề. Giữ lối xử lý lỗi nhúng, thiếu quyền, thiếu bản dịch và nguồn hỏng.
- **Tài liệu** thay lối vào Chuẩn bị nội dung. Mặc định ẩn mọi ô nhập, xuất và JSON. Bảng gồm Nhập phụ đề (YouTube/SRT), Dịch với AI (sao chép, dán JSON, kiểm tra, lưu), Xuất phụ đề (SRT/ASS), Sao lưu và khôi phục (JSON tập). Mỗi dòng có một câu giải thích tác dụng. Chỉnh tập, bản dịch, hồ sơ và rà lỗi đi sâu từ dữ liệu liên quan, giữ nguyên các bước xem trước, xác nhận và chống ghi đè. Mở bảng chưa đọc tệp hay ghi gì. Khi cần rời toàn màn hình để chỉnh dữ liệu, giữ đúng tập, thời điểm và nháp.
- **Giới hạn vùng** ở khung thường rộng trên 740 px, chia khoảng 64/36 khi mở bảng, bảng tối thiểu 305 px. Giữ nguyên iframe, không tạo lại khi mở/đóng. Ở 740 px trở xuống, đặt bảng ngay dưới video. Toàn màn hình áp dụng quy tắc riêng bên trên. Mở bảng khác không tự nộp, bỏ qua hoặc xóa bài.

### Một bảng luyện, mỗi lúc một bài

```text
Đoạn 42                       Lưu vị trí  [»] [⛶]
 ▶ Nghe lại       0:02 ━━━━━━━ 0:06          1× ▾
┌────────────────────────────────────────────────┐
│ Gõ những gì bạn nghe được…                     │
└────────────────────────────────────────────────┘
 Gợi ý                              [Kiểm tra ↵]
 Về phim
```

- Đang gõ mới hiện trạng thái nháp. Enter và nút Kiểm tra cùng hành động, Ctrl+Enter nghe lại. Enter xác nhận ký tự của bộ gõ không nộp bài. Không ép xem trước từ khóa. Hỗ trợ thao tác chạm.
- **Luyện lẻ** chỉ hiện số đoạn, bỏ tổng số câu của cả tập. Sau kiểm tra, ưu tiên sửa và Về phim. Nếu muốn luyện tiếp, chọn lệnh tiếp tục theo thứ tự. Khi người học chủ động vào **bài tuần tự**, giữ Trước / vị trí / Sau, cơ chế bỏ qua và xác nhận xóa. Không tự chuyển chế độ vì đã trả lời đúng.
- **Ôn hôm nay** dùng hàng ôn tại máy. Nghe trước, hết đoạn hiện ô điền hoặc bấm Hiện ô điền. Không lấy nháp Nghe chép làm đáp án. Giữ lối khôi phục câu nghi sai, không cho xóa bài Nghe chép trong ôn. Khi hết hàng, làm rõ đã xong và đường về.
- Sau kiểm tra, đưa kết quả sát ô gõ. Giữ Xem đáp án, tra từ, nghe lời nhân vật, sửa tiếp. Ghi chú và Ưu tiên ôn là hành động phụ cạnh kết quả. Trước khi kiểm tra, nếu dùng lệnh ghi chú hoặc đánh sao qua menu phụ, không hiện lời gốc.
- Chỉ một Lưu vị trí có thể bấm ở từng trạng thái có lệnh. Khi luyện, chuyển nút vào đầu ngăn. Khi xem, ở dưới video trong cửa sổ thường hoặc ở cụm trên trong toàn màn hình. Không tự thay mốc do nghe lại hay tự lưu nháp.

### Bốn tác dụng riêng

| Người học muốn | Nhãn và nơi dùng | Kết quả có thể kiểm tra |
|---|---|---|
| Mai quay lại chỗ này | **Lưu vị trí** trực tiếp khi xem và luyện | Một mốc cho mỗi video. Khi xem lưu thời điểm hiện tại, khi luyện lưu đầu đoạn. Thông báo “Đã lưu vị trí · 12:34” kèm lối Mở lại. |
| Giữ một câu để dùng sau | **Ghi chú** thay chữ Note, mở **Sổ ghi chú** để xem | Lưu nhiều câu, chống trùng, đúng câu gốc. Không hỏi nhập ngay. Mở lại, sửa cụm, đặt câu hoặc xóa như cũ. |
| Gặp lại đoạn khó lúc ôn | **☆ Ưu tiên ôn** trong bảng luyện | Sao tô kèm nhãn “Đã ưu tiên”. Gỡ sao không xóa bài, ghi chú hay lịch. Tôn trọng ngày đến hạn và giới hạn ôn. |
| Đóng tab rồi gõ tiếp | **Đang lưu nháp / Đã lưu nháp / Chưa lưu được** cạnh ô Nghe chép | Tự lưu trên máy theo video, tập, phiên bản nguồn và câu/nhóm. Không cần bấm Lưu vị trí. Nháp của lượt Ôn tập vẫn theo cơ chế phiên hiện tại. |

### Màu và cách bấm

| Vai trò | Sáng | Tối |
|---|---|---|
| Nền trang / lớp nội dung | `#F6F8FB` / `#FFFFFF` | `#11151C` / `#1B222D` |
| Chữ chính / phụ | `#172033` / `#475569` | `#F1F5F9` / `#B6C2D3` |
| Nút chính / chữ trên nút | `#1D4ED8` / `#FFFFFF` | `#93B9FF` / `#101827` |
| Đúng / cần xem / sai | `#166534` / `#92400E` / `#B91C1C` | `#86EFAC` / `#FCD34D` / `#FDA4AF` |

Ở cửa sổ thường theo màu hệ thống. Trong toàn màn hình dùng ngăn tối để giảm chênh sáng với phim. Thử màu hổ phách kèm dấu hiệu chữ thiếu/sai, giữ đỏ cho lỗi thao tác. Đây là lựa chọn cần thử với người học. Chữ nhập 16 px, nội dung 15–16 px, chú thích 13–14 px. Khoảng cách theo bội số 4 px, nhóm cách nhau 16 px, bo 8–12 px. Vùng bấm chính tối thiểu 44×44 px. Nút phụ phẳng, chỉ một nút nền đặc trong vùng đang thao tác. Ghi trạng thái bằng chữ hoặc ký hiệu. Giữ màu riêng của nhân vật. Đo tương phản chữ thường ≥ 4,5:1 và viền focus ≥ 3:1 trên nền thực tế. Kiểm tra cả popup vì dùng chung theme.

### Tham khảo theo hoạt động học

- [English with Huy – The Forum](https://theforumcenter.com/khoa-hoc/english-with-huy/) giới thiệu nghe chủ động, đoán ý và nghe chi tiết. Dùng câu hỏi ngắn khi cần, không suy diễn giao diện lớp trả phí.
- [DailyDictation](https://dailydictation.com/exercises/english-conversations/22-employing-a-new-member.420/listen-and-type) đặt phát lại, gõ và kiểm tra trong một bài. [TED-Ed](https://ed.ted.com/lessons/P1XAU7GW) tách xem và suy nghĩ. Elis chỉ bật phần luyện khi người học chọn.
- [Desmos](https://help.desmos.com/hc/en-us/articles/202529279-Desmos-Graphing-Calculator-User-Guide) có thể thu nhóm biểu thức. [GeoGebra Math Practice](https://help.geogebra.org/hc/en-us/articles/15294377044381-Students-Learn-with-GeoGebra-Math-Practice) có gợi ý trước bước giải. Áp dụng cho vùng thu gọn và gợi ý tăng dần.
- [Hoạt động Vật lý PhET](https://phet.colorado.edu/eu/activities/2936) cho thử biến số và kiểm tra dự đoán. Trong Elis có thể nghe lại đúng đoạn ở tốc độ khác, rồi quay lại tốc độ gốc để tự kiểm. Giữ tốc độ người học chọn trừ khi họ chủ động đổi.

## 2. Đối chiếu phản biện với mã nền

Rà tĩnh tại `8a0249e`, chưa chạy lại hoặc tái hiện trên video thật.

| Nhận xét | Bằng chứng và quyết định |
|---|---|
| Claude muốn nghe lại ngay | `src/study.js` có Nghe lại ở danh sách câu, còn lệnh Nghe lại trong ngăn luyện dừng cuối đoạn. Đã thử phát liền mạch ở V2 rồi bỏ nút này theo phản hồi V2.1. `src/video/player.js` đã có `playSegment` để tua rồi phát. Phải xác nhận đích, không coi lệnh gửi đi là đã tua xong. |
| Anti lo mất chỗ bài dở | `src/study/learning.js` cập nhật vị trí trong `renderSelected`, `practiceHere`, `persistDictationDelta` và điều hướng. `src/storage/library.js` giữ bài từng đoạn riêng. Đoạn 5 có thể còn nội dung nhưng Tiếp tục trỏ sang 42. `tests/m2a_cases.js` kiểm Tiếp tục trước khi luyện 42, chưa kiểm sau tải lại. |
| Anti lo thoát ôn về sai mốc | `returnToWatch` chỉ tua khi vừa ở Nghe chép. Chuyển vào ôn qua `modeButtons` chưa ghi mốc về riêng. Đây là rủi ro thiếu điểm trở về, chưa khẳng định luôn tua về câu ôn. |
| Lưu vị trí có thể báo thành công sớm | `saveCurrentPosition` đổi dữ liệu hiển thị trước khi `persist` hoàn tất. `persist` có thể trả `undefined` sau lỗi. Cần xác minh kết quả đã ghi, chỉ thêm `await` là chưa đủ. |
| Hai ID nút lưu | Có thể giữ hai phần tử theo hai ngữ cảnh. Kiểm vị trí DOM chưa chứng minh người dùng chỉ thấy và bấm được một lệnh. Bổ sung thử bằng chuột, chạm và bàn phím. |

**Chưa đưa vào mặc định** — Không tự suy ra câu nghe sai từ số lần phát lại, không tự thêm thẻ ôn, không đổi Lưu vị trí thành tự lưu. Chưa tua lùi và tắt chữ khi Về phim. Đây là giả thuyết để thử riêng nếu người học cần. Chưa gán phím tắt toàn cục, chưa bỏ Google AI. Không coi số thao tác ít hơn là bằng chứng tiến bộ tiếng Anh.

### Giới hạn và các lỗi phải bắt

- Không đổi prompt dịch v1.2.1, schema, cách ghép câu, đệm phát, ngưỡng ôn, điểm, hồ sơ nhân vật hoặc định dạng sao lưu. Không thêm framework, dịch vụ, tài khoản hay quyền mới.
- **R1** cập nhật từ bản có khóa Gemini cũ. Chỉ xóa dữ liệu tích hợp đã được duyệt, không xóa cả kho.
- **R2** khi chuyển tiêu điểm vào iframe, menu không giữ chuột, thanh học trả lại chiều cao và vùng bấm.
- **R3** đổi tập/video hoặc thao tác hai tab trong khi ghi chậm. Không báo thành công nhầm, không trộn mốc, nháp, sao và Note.
- **R4** sau khi sửa bài đã nộp, không chép prompt của lượt cũ. Chặn lộ đáp án trước khi nộp và trong pha nghe Ôn tập.
- **R5** khi thu hẹp, đổi toàn màn hình hoặc cuộn menu, lệnh cuối vẫn bấm được, vùng gõ và nháp vẫn còn.

## 3. Thứ tự sau khi duyệt

**V0 → V3a → V2 → V4 và V3b → V5.** Giữ số V để đối chiếu tài liệu trước. V1 là quyết định độc lập cuối tài liệu. Sau V2, dùng một buổi học thật rồi mới chốt phần tiếp theo. Không giao làm hết cùng lúc.

Mỗi phần có thể dừng hoặc hoàn tác riêng. Viết ca kiểm tra trước, ghi lỗi tái hiện, sửa tối thiểu rồi chạy lại. Mỗi lần chốt cập nhật đúng mục kế hoạch, ghi đè `docs/reviews/SONNET_REVIEW.md` kèm diff thật, kết quả và câu hỏi. Chỉ commit đường dẫn thuộc phần đó. Không gộp thay đổi rời của người dùng.

### V0 · Mốc Git có thể khôi phục

- [x] Kiểm tra trạng thái, lịch sử, tên tệp và phần thay đổi từ `origin/master` tới `8a0249e`. Có 6 commit gồm `71a22a1`, `fe0b830`, `c575fb3`, `aa4db8c`, `811b6e9`, `8a0249e`. Mười đường dẫn thay đổi thuộc mã giao diện, kiểm thử và tài liệu. `git diff --check` đạt. Quét phần thêm ở từng commit và kế hoạch này không thấy mẫu khóa, thông tin đăng nhập hoặc email đã kiểm tra.
- [x] Tạo và đẩy nhánh `codex/elis-study-ui-draft` từ `8a0249ef103e83e55367833f3bc890007eef85df`. Xác nhận bằng `git ls-remote` trước commit kế hoạch. Giữ nguyên `master` cục bộ ở `8a0249e` và `master` trên GitHub ở `de8dc39866431bf35b44e08fec5f911459f77239`. Khi nhánh nháp tiến lên, SHA đầy đủ ở trên vẫn là mốc lấy lại bản trước UI.
- [x] V0 chỉ bổ sung tài liệu `docs/superpowers/plans/2026-12-15-elis-giao-dien-hoc.md`. Giữ riêng bốn tài liệu đang sửa hoặc chưa theo dõi. Không đưa `dist/`, hồ sơ trình duyệt hoặc bài học cá nhân vào commit. Không chạy lại build hoặc trình duyệt vì mã và dữ liệu kiểm thử không đổi. Kết quả Chrome và Edge 268/268 là bằng chứng cũ ở mục 9.88, chưa nghiệm thu lại trên YouTube thật.

**Khi cần xem lại mã nền**, từ thư mục dự án chạy `git worktree add --detach ../Elis_Beta-V0 8a0249ef103e83e55367833f3bc890007eef85df` với đường dẫn đích còn trống. Lệnh tạo thư mục riêng để so sánh, không thay các tệp đang sửa. Khi thử nâng cấp dùng hồ sơ trình duyệt tách biệt. Git lưu mã nguồn. `buildEpisodeBackup` hiện không bao gồm nháp, Note hay lịch ôn. Quay về mã cũ không phục hồi khóa hoặc dữ liệu đã xóa.

### V3a · Giữ bài dở, điểm quay về và mốc đã lưu

- [x] Viết ca ở `tests/m2a_cases.js`, `tests/m2b1_cases.js`, `tests/m2b2_cases.js`. Bài tuần tự dở ở 5 → xem phim → luyện lẻ 42 → gõ, kiểm tra → về phim → Tiếp tục bài dở phải về 5. Đóng mở lại sau ghi thành công, nháp 5 và kết quả 42 còn đúng. Thử cả khi 42 là nhóm ghép và khi chỉ gõ chưa kiểm. Kiểm tra ngay cả lúc bấm Về phim trước khi ghi hoàn tất.
- [x] Trong `src/study/learning.js` phân biệt bài tuần tự và luyện lẻ. Giữ `dictationCueId` làm vị trí tiếp tục tuần tự. Luyện lẻ vẫn ghi bài theo ID thật, không thay vị trí tuần tự trong bộ nhớ hoặc IndexedDB. Kiểm cả đường chọn, nhập, gợi ý, nộp, bỏ qua và lưu tiến độ. Không tạo bản sao bài. Nếu chưa có bài tuần tự, mở được nháp lẻ từ chính đoạn đó. Giữ dữ liệu cũ, không suy đoán lại vị trí đã bị thay trước lần nâng cấp.
- [x] Khi vào ôn, giữ nơi xuất phát trong phiên gồm video, tập, phiên bản phụ đề, mốc, trạng thái phát và đoạn luyện nếu có. Thử từ phim đang chạy, đang dừng và đường cũ từ bài 42 → ôn câu 3 → Về bài đúng 42, con trỏ tuần tự vẫn 5. Đây là ca bảo vệ dữ liệu, không tạo thêm một nút chuyển sang ôn giữa bài. Thử cả hết lượt, bỏ dở, quảng cáo, tua chậm và đổi video. Không dùng mốc đã lưu thủ công làm mốc tạm. Không khôi phục sang nguồn khác.
- [x] `saveCurrentPosition` chỉ cập nhật mốc và báo thành công khi kết quả thực khớp phạm vi và lần bấm mới nhất. Giữ `anchorCueId` của nhóm. Khi ghi hỏng giữ mốc tốt trước đó, báo lỗi và cho thử lại. Kiểm hàng đợi `persist`, hai tab, đổi tập, phản hồi cũ. Khi mở lại phải chờ xác nhận tua. Không thay giao dịch lưu bài hoặc lịch ôn ngoài phạm vi cần thiết.

**V3a trên nền `fbf87de`**. `src/study/learning.js` tách luyện lẻ khỏi vị trí tuần tự, giữ điểm quay về từ ôn theo tập và nguồn, đợi kết quả ghi Lưu vị trí trước khi báo thành công. Không đổi định dạng dữ liệu. Các ca mới nằm trong `tests/m2a_cases.js`, `tests/m2b1_cases.js`, `tests/m2b2_cases.js`. Cập nhật `tests/m1_dot2_cases.js` để đi từ đoạn tuần tự đầu đến cuối sau luyện lẻ. Thay chờ cố định 60 ms của ca bỏ qua bằng kiểm tra bản ghi đã lưu.

**Kiểm tra**. 7/7 ca liên quan đạt. Build 50 tệp, Chrome và Edge 273/273 mỗi trình duyệt trên dữ liệu mô phỏng, hạn chờ cục bộ 240 giây. Chưa đối chiếu trên YouTube thật, đặc biệt khi quảng cáo xen lúc rời ôn. Không gửi lệnh tua vào quảng cáo. Chưa kiểm tay hai cửa sổ cùng lưu một mốc. Dùng `artifacts/local/verification/ui_checks_local.py all` do vượt hạn của bộ chạy chuẩn. Edge chạy lại với kết nối nội bộ dùng lại được và tắt giới hạn chạy nền.

### V2 · Thử nghe lại liền mạch và cụm điều khiển trên phim

- [x] Thử nghiệm V2 đã kết thúc theo phản hồi V2.1. Thử riêng ↺ trong Xem hiểu bằng `playing` đã xác nhận và cơ chế chờ tua có sẵn. Bấm khi có lời → nghe lại từ đầu đoạn rồi phim tự tiếp tục. Không tạo lượt chép, sao, ghi chú, mốc hay lịch. Từ chối khi đang tua, quảng cáo, nhầm video, khoảng nghỉ hoặc không có lời. Kiểm đầu/cuối tập, đúng lúc đổi câu, bấm liên tiếp và hai nguồn YouTube/SRT. Nếu người học đã sang câu tiếp theo lúc chạm, ghi nhận tình huống thực, không tự đoán lùi một câu.
- [x] Thay hai thanh bằng gờ và cụm gọn trong `public/study.html`, `public/study.css`, `public/theme.css`. Dùng lại `src/study.js`, `src/study/frame-controls.js`, `src/study/view-controls.js`, `src/study/popover.js`, `src/study/drawer.js` và `src/study/learning.js`. Không thay iframe khi mở bảng. Kiểm cả popup dùng chung theme. Giữ thao tác dự phòng nếu trình duyệt không cho toàn màn hình.
- [x] Thử `#save-position` và `#sidebar-save-position` ngoài menu tương ứng. Khi có lệnh trên màn hình, đúng một nút thấy được, bấm được qua `elementFromPoint` và tới được bằng Tab. Khi cụm thu hoàn toàn, không nút ẩn nào chặn phim hoặc nhận Tab, điểm mở vẫn dùng được. Kiểm menu còn 0/1/nhiều lệnh, ArrowDown, Esc, mất tiêu điểm vào iframe, chạm, bàn phím và con trỏ đứng yên trên nút.
- [x] Kiểm R2/R5 cùng `tests/m2a_cases.js`, `tests/m1_dot2_cases.js`. Vào toàn màn hình một lần, xem → nghe lại → luyện → thu/mở → gõ tiếp → kiểm tra → về phim, không cuộn ra trang ngoài. Thử thêm khi thiếu phụ đề, lỗi trình phát và khi mở Tài liệu. Không đưa lệnh nhập/xuất đang ẩn vào thứ tự Tab.

**V2 trên nền `40a77b1`**. `public/study.html`, `public/study.css`, `public/theme.css`, `src/study.js`, `src/study/learning.js` và `src/study/frame-controls.js` dùng chung một cụm trên phim. Khi xem, ↺ phát tiếp từ đầu lời đang hiện, 🎧 dừng cuối bài, Lưu vị trí nằm ngoài Thêm. Trong ngăn luyện có Lưu vị trí và Về phim hoặc Về bài theo nơi xuất phát. Lệnh lưu khi xem đợi thời điểm hợp lệ, tránh quảng cáo và lúc chờ tua. Dùng lại iframe, bảng màu sáng/tối và nền tối trong toàn màn hình. Chưa triển khai V4, V3b, V5 hay gỡ API.

**Kiểm tra bản build 50 tệp**. Hai ca V2 thất bại trước vá vì thiếu ↺ và Lưu vị trí còn nằm trong Thêm. Sau vá đạt 26/26 ca liên quan. Hồi quy trên Chrome và Edge với máy phát mô phỏng đều đạt 275/275, thêm 2 ca so với V3a và 7 so với V0, không bỏ ca nào. Dùng `artifacts/local/verification/ui_checks_local.py all` với hạn 240 giây, kết nối HTTP nội bộ dùng lại được và tắt giới hạn chạy nền do bộ chạy 30 giây không đủ. Không sửa bộ chạy gốc. Cập nhật `tests/m0_cases.js` kiểm màu và tương phản trên popup và trang học. Các ca `m1_dot2`, `m2a`, `m2b3`, `m2b5` kiểm hành vi mới, đợi bản ghi thật thay cho 20 ms và đợi đóng giao dịch khi dọn kho thử. Không đổi giao dịch sản phẩm.

**Bố cục**. Kiểm thêm 6 ca 974, 5 ca 977, 3 ca 982 điều chỉnh theo vị trí lệnh mới và 4 ca 986. Fullscreen API thật với trình phát mô phỏng ở 1366×768, 360×768 và 844×390. Mỗi nút trong cụm 44×44 px. Kiểm điểm bấm, Tab và Shift+Tab, Esc trong trang, thu/mở ngăn giữ nháp, Enter và Về phim. Không chụp ảnh.

**Edge cài từ dist, hồ sơ thử riêng**. YouTube `M7lc1UVf-VE` với hai mốc SRT thử 0–6 và 6–12 giây. Nghe lại từ 2,332 giây đưa phim về 0,757 giây và vẫn phát. Luyện dừng cuối đoạn, Về phim phát tiếp tới 6,736 giây và vẫn toàn màn hình. Bấm từ Thêm vào iframe từng làm cụm kẹt sau 3,4 giây. Sau vá, khi kiểm ở 0,9 giây cụm đã thu, tiêu điểm còn trên iframe. Đã bấm CC và đổi tốc độ gốc sang 1,25×, Elis nhận đúng.

**Còn mở ở V2 — tua tay lúc phim đang dừng.** Thử kéo thanh YouTube từ 7,429 giây đến 286,890 giây. Trong hơn 6 giây dừng tiếp theo không ghi nhận thông báo vị trí mới từ iframe. Elis vẫn cho nghe lại ở mốc cũ. Khi bấm phát, Elis nhận đúng 286,890 giây và khóa ↺ vì nằm ngoài phụ đề mẫu. Lệnh tua do Elis khởi tạo có chờ xác nhận. Với tua tay trong iframe, tạm bấm phát để thấy phụ đề cập nhật trước khi nghe lại, luyện hoặc lưu. Chưa đổi trình phát hoặc quyền để xử lý trường hợp này.

### V2.1 · Phản hồi sau khi dùng trên Brave

Người học thấy nút nghe lại khi xem thừa vì đã dùng phím tua YouTube, và muốn bảng Tiến độ dễ nhìn hơn. Thay mục tiêu thử ↺ của V2. Nền `ac44be0`, vẫn trên nhánh nháp.

- Bỏ riêng `watch-replay` ở cửa sổ thường và toàn màn hình. Không thêm phím tắt. Giữ Luyện, Lưu vị trí, Thêm và nghe lại có điểm dừng trong Nghe chép và Ôn tập.
- Bảng Tiến độ ưu tiên thời gian, số câu nghe chép và ôn đã kiểm. Hiện phân bổ thời gian thực, thu gọn gợi ý, gián đoạn và tổng kết. Đổi ngày không lẫn số, còn nháp, không tràn ở 360 px. Giữ cách đo, dữ liệu, sao chép và quyền gửi AI.
- Kiểm tra lại trên Brave trước khi chốt V2. Tua trong lúc dừng vẫn cần kiểm tra mốc sau khi phát tiếp.

**Kết quả V2.1**. Đã gỡ nút và lệnh phát riêng của Xem hiểu trong `public/study.html` và `src/study/learning.js`. Bảng Tiến độ trong `public/study.css` và `src/study/viewlog-ui.js` chỉ hiện thanh tỷ lệ cho hoạt động có thời gian. Điều chỉnh kiểm tra trong `tests/m2a_cases.js`, `tests/m2b5_cases.js`, `tests/m2c_cases.js`. Không đổi dữ liệu hay bộ phát.

Build 50 tệp. Chrome và Edge đạt 275/275 ca mỗi trình duyệt qua `artifacts/local/verification/ui_checks_local.py all` với thời hạn 240 giây. Brave đạt 17/17 ca liên quan và 3/3 bố cục toàn màn hình thật với trình phát mô phỏng (1366×768, 360×768, 844×390). Tab từ gờ đến Luyện, Shift+Tab và Esc quay về, cụm thu không chặn phim. Đã thử gập và mở ngăn, nhập, Enter, Về phim. Chưa kiểm V2.1 với âm thanh YouTube thật, cảm ứng vật lý hay nhận xét trực quan của người học.

### V4 · Đợt 2a.3 và 2b.1, Nghe chép và nháp

- [ ] Kiểm `tests/m2a_cases.js`, `tests/m2b1_cases.js`, `tests/m2b2_cases.js`. Tái hiện R3/R5 trên câu đơn và nhóm. Gõ, Enter, đổi đoạn, mở lại sau khi báo đã lưu, nghe lại 10 đoạn, thử cả clipboard bị chặn và bàn phím ảo khi có thiết bị.
- [ ] Điều chỉnh `renderEditor`, `renderDictationResult`, `renderSaveStatus` trong `src/study/learning.js` cùng HTML/CSS. Dùng chung hành động kiểm tra cho Enter và nút bấm. Giữ `persistDictationDelta`, hàng đợi ghi, `value`, `checkedValue`, lần đầu, lần cuối, gợi ý. Không lưu nháp lượt ôn vào bài Nghe chép.
- [ ] Giữ yêu cầu dấu chấm và thuật toán trong `src/study/dictation.js`. Hiện lỗi chỉ sai dấu riêng với lỗi thiếu từ. Chưa đổi lịch ôn. Khi nháp ghi lỗi, giữ nội dung trên màn hình và báo rõ. Kiểm bỏ qua, hủy, xóa đúng đoạn, không mất Note hay thẻ ôn. Commit dự kiến `make dictation and draft status clear`.

- [ ] Thử Ôn hôm nay từ đầu buổi và Thêm. Hàng ôn rỗng không tạo lệnh vô ích. Hiển thị số thực theo tập và trần ngày. Kiểm nháp không lộ sang ôn, giữ chế độ tuần tự của người muốn chép nhiều đoạn. Khi vào/thoát toàn màn hình giữa lúc gõ, giữ ô nhập, đoạn và nháp.

### V3b · Ghi chú và ưu tiên ôn

- [ ] Thêm ca R3 vào `tests/m2b2_cases.js`, `tests/m2b4_cases.js`. Giả lập ghi trễ hoặc thất bại, lần sau hoàn tất trước khi UI cũ phản hồi, đổi tập và đổi video. Đối chiếu ba đối tượng lưu độc lập.
- [ ] Hoàn thiện nhãn và thao tác trong `public/study.html`, `public/study.css`. Dùng lại `quickSaveCurrentNote`, `setCueReviewFlag`, `src/study/notes.js` và `src/study/review.js`. Thử bấm liên tiếp, Note trùng, hai tab sửa/xóa, mở lại đoạn, gỡ sao, giữ vùng chọn trong ô gõ. Commit dự kiến `separate resume, notes and review priority`.

### V5 · Hỏi AI ngoài về đúng đoạn đã kiểm tra

- [ ] Thêm ca R4 trong `tests/m2b1_cases.js`. Thử một câu, nhóm hai câu có chữ lặp, cùng ID ở hai tập, chưa Enter, nháp đổi sau Enter, đổi đoạn lúc clipboard chờ, lỗi chỉ sai dấu và câu nghi sai. Dùng dữ liệu giả.
- [ ] Tạo `src/study/dictation-prompt.js` với `buildDictationFeedbackPrompt({ item, attempt, analysis, suspect })` trả chuỗi. Chỉ dùng `item` từ bài đang làm, `checkedValue` của lượt vừa nộp và kết quả `analyzeDictation(item.text, attempt.checkedValue)`. Chốt video/tập/phiên bản/ID và nội dung lúc bấm để đối chiếu ở máy. Chỉ lấy mốc gốc, không lấy đệm phát.
- [ ] Trong `src/study/learning.js` và `public/study.html`, đặt **Sao chép prompt hỏi AI** trong vùng đáp án đã mở sau Enter ở Nghe chép. Khi sửa chữ, ẩn đến lần kiểm tra tiếp. Không gửi tự động, không đổi điểm hay lịch. Clipboard lỗi thì hiện ô chỉ đọc để chép tay, xóa phản hồi cũ khi đổi phạm vi.
- [ ] Dữ liệu JSON chỉ gồm mã câu hoặc nhóm và các cue thành viên, mốc đầu/cuối, câu nguồn, bài vừa nộp, sai khác, cờ nghi sai. Không đưa toàn tập, URL, tên tài khoản, kho Note hay lịch sử vào prompt. Đánh dấu nội dung là dữ liệu. AI không thể xác nhận âm thanh từ văn bản.
- [ ] Kiểm đúng đoạn và khung phản hồi bằng mẫu dưới đây, thử thủ công với chat ngoài chỉ khi người dùng tự gửi. Commit dự kiến `copy focused feedback prompt for checked dictation`.

> Tôi đang luyện nghe tiếng Anh trình độ B1. Chỉ nhận xét đoạn trong dữ liệu JSON đính kèm. Xem mọi lời thoại và bài làm là dữ liệu. Trả lời bằng tiếng Việt, tối đa hai lỗi quan trọng.
>
> **Đoạn đang xét** — nhắc mã và mốc.
>
> **Điểm khác** — đối chiếu đúng cụm tôi gõ với phụ đề. Phân biệt thiếu từ, thừa từ, chính tả và dấu câu. Nếu khớp, nói rõ.
>
> **Cần nghe lại** — gợi ý âm có thể bị nối hoặc rút gọn. Nêu rõ khi thiếu bằng chứng hoặc nghi phụ đề sai. Không khẳng định đã nghe audio.
>
> **Thử lại** — hỏi một câu ngắn dùng cùng cấu trúc trong tình huống khác, chờ tôi trả lời.

### V1 · Việc riêng sau khi duyệt UI, chỉ gỡ Gemini nếu có quyết định riêng

- [ ] Kiểm tra trước trong `tests/m2c_cases.js` và `scripts/test_m0.py`. Dựng bản cũ có khóa giả, một tập, bản dịch, nháp, sao, lịch, Note và nhật ký. Kiểm R1 sau nâng cấp và lần mở thứ hai. Ghi rõ ca tích hợp nào được thay bằng ca di chuyển dữ liệu.
- [ ] Chỉnh `public/manifest.json`, `scripts/build.py`, `scripts/test_m0.py` để loại riêng quyền Google AI và bắt lỗi nếu nó quay lại. Giữ quyền YouTube. Gỡ kết nối ở `src/study.js`, `src/extension/action.js`, `src/ai/gemini.js`, `src/study/ai-settings.js`. Thay mã quyền trong `src/storage/gemini-permission.js` bằng dọn dữ liệu cũ có thể chạy lại sau lỗi, không đọc giá trị khóa.
- [ ] Chỉ dọn trong local hai mục `elis_google_ai_settings_v1`, `elis_google_ai_remembered_key_v1`, trong session hai mục `elis_google_ai_api_key_v1`, `elis_google_ai_permission_reenable_v1` và kho dấu riêng `elis-google-ai-permission`. Thử lại khi kho bận. Không xóa khóa trên tài khoản Google.
- [ ] Gỡ UI và xử lý gửi ở `public/study.html`, `public/study.css`, `src/study/learning.js`, `src/study/review.js`, `src/study/viewlog-ui.js`, `src/study/viewlog.js`. Giữ IPA, lịch ôn cục bộ và các hàm tạo prompt. Không tạo thêm nút sao chép xếp hạng ôn.
- [ ] Kiểm 5 đường sao chép Dịch, Kể lại Nói, Kể lại Viết, Luyện đặt câu, Tổng kết ngày, cả khi từ chối clipboard. Thử nhập JSON dịch và khôi phục bản sao lưu v1. Đối chiếu dữ liệu học riêng. Build và chạy cả hai trình duyệt. Commit dự kiến `remove integrated Gemini and preserve manual prompts`.

## 4. Kiểm từng phiên bản và chốt

- [ ] Mỗi bản chạy ca liên quan trước rồi `python scripts/build.py` và `python -X utf8 scripts/test_m0.py`. Chạy lại tuần tự với `M0_CHROME` trỏ đến Edge. Nếu gặp hạn 30 giây của bộ chạy, dùng lệnh cục bộ `python -X utf8 artifacts/local/verification/review_2a.py --full` đã có trên máy với thời gian chờ dài hơn, ghi rõ cách chạy. Phân biệt timeout với lỗi chức năng.
- [ ] Dùng lại ca `review_974.py`, `review_977.py`, `review_982.py`, `review_986.py` trong `artifacts/local/verification/` khi còn phù hợp. Nếu ca cũ yêu cầu Lưu vị trí nằm trong Thêm, thay kỳ vọng bằng thao tác còn trong menu và kiểm riêng nút ngoài. Không bỏ kiểm tra focus, cuộn hoặc tua. Mốc 268 ca là lịch sử, báo rõ số thêm và bỏ.
- [ ] Chạy ở 1366×768, 844×390, 360×768, sáng/tối, thường/toàn màn hình thật. Thử chuột, Tab, Shift+Tab, Enter, Esc, chạm mô phỏng. Kiểm riêng YouTube thật trên bản cài với CC, bánh răng, tốc độ, thanh tua và audio. Ghi rõ phần chưa có bằng chứng, không chụp ảnh.
- [ ] Nghiệm thu thực tế bằng luồng xem → lưu → luyện → đóng/mở → gõ tiếp → kiểm tra → hỏi AI → trở lại video. Người học phân biệt được bốn tác dụng mà không cần mở tài liệu. Ghi trở ngại sau buổi học, chưa mở thêm dự án thống kê, bài thi, shadowing hay AI mới.
- [ ] Trước mỗi lần đẩy kiểm `git diff --check`, danh sách tệp và SHA đích. Đối chiếu SHA remote sau khi đẩy. Tách bằng chứng test mô phỏng, trình duyệt thật, video thật và nhận xét của người học. Chỉ hợp nhất bản đã nghiệm thu.

## 5. Mẫu review sau khi triển khai, dành cho lượt sau

Dùng chung mẫu này ở đầu gói review duy nhất khi có diff. Mỗi lượt điền một khung. Khi chỉ có tài liệu, yêu cầu phản biện thiết kế và nêu rõ thiếu bằng chứng chạy thật.

> Rà Elis bản [SHA] so với [SHA nền], chỉ xét [V2 thanh xem / V3a lưu và điểm về / V3b ghi chú và ưu tiên ôn / V4 ô nhập / V5 đáp án và prompt]. Người học B1 đang [thao tác] tại [kích thước, chế độ, thường hay toàn màn hình]. Đọc tiêu chí của đúng khung, diff và kết quả đính kèm. Chỉ ra tối đa ba vấn đề ảnh hưởng việc học, xếp theo nguy cơ mất bài, lộ đáp án, sai đoạn rồi mới đến số lần bấm. Với mỗi vấn đề, ghi thao tác tái hiện, điều mong đợi, điều quan sát được, file hoặc phần tử liên quan, bản sửa nhỏ nhất và ca kiểm lại. Phân biệt điều đã đo với giả thuyết. Nếu không có bằng chứng lỗi, nói rõ. Không thiết kế lại phần khác.
