# Elis M1 (M01) — Một tập học được

Trạng thái ngày 03/12/2026 · Đã triển khai và kiểm chứng xong [Đợt 1](../../m1-dot-1-thu-vien-srt.md), [luồng dịch qua clipboard của Đợt 2 và phần chỉnh giao diện Đợt 2](../../m1-dot-2-prompt-json.md) (bao gồm các chỉnh sửa sau review Claude Sonnet 5.5 và PERXI; `124/124` test Chrome & Edge đạt cùng vòng thao tác clipboard `1366×768` / `360×768` trên `dist/`). Đang dừng ở **Điểm dừng 2** chờ người dùng nghiệm thu thực tế trên trình duyệt với AI thật và video YouTube thật trước khi sang Đợt 3.

**Cách cập nhật kế hoạch.** Mỗi khi lập hoặc điều chỉnh kế hoạch trong cùng đợt, ghi mục tiêu, thay đổi đã chốt và tiêu chí nghiệm thu vào đúng mục của đợt trong file này trước khi giao code. Khi bàn giao, cập nhật trạng thái theo bằng chứng và dẫn tới kết quả kiểm thử.

**Kết quả cần đạt.** Người học mở Elis, lưu một video, nạp SRT tiếng Anh, chọn một tập, sao chép prompt cho AI, dán JSON trả về và xem Vietsub đúng lời. Sau đó người học chuyển sang tự dịch, thấy Engsub và ô nhập ở sidebar, rồi đóng và mở lại vẫn còn nháp.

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

### Chỉnh giao diện Đợt 2

- Khi mở video chưa có SRT, hiện ô **Dán phụ đề tiếng Anh có mốc thời gian** và nút **Lưu phụ đề** đầu cột công cụ. **Chọn file SRT** là lựa chọn phụ. Gập hai bước **Chọn tập** và **Dịch với AI**, ghi điều kiện để mở; khi người dùng tự mở một bước đang khóa, ẩn toàn bộ form/nút bên trong (`#step-episode-body` / `#step-translate-body`) và chỉ hiển thị một câu giải thích điều kiện mở. Nút `.primary:disabled` (như **Lưu tập**, **Sao chép prompt dịch** khi khóa) dùng nền/viền/chữ trung tính thay vì xanh mờ, để chỉ CTA đang bật mới nổi màu xanh chính. Hiện danh sách câu khi tập có câu để nghe lại.
- Khi đã lưu tập, tóm tắt hai bước đầu bằng số câu và tên tập thực tế, mở bước dịch; chuyển focus bàn phím sang tiêu đề bước vừa mở nếu thao tác tự gập bước đang chứa focus, và không ép gập Bước 1 nếu ô dán SRT đang có nháp chưa lưu. Cho mở lại từng bước và giữ văn bản đang nhập khi chỉ gập hoặc mở.
- Xếp các thao tác dịch theo thứ tự ghi chú xưng hô (tùy chọn), sao chép prompt (gập mặc định hộp **Xem prompt vừa tạo** sau khi sao chép thành công, tự mở khi bị chặn clipboard), **Dán kết quả từ AI**, **Kiểm tra**, xem trước, **Lưu bản dịch**. Giữ lựa chọn phần prompt và xác nhận ghi đè. Đánh dấu hộp **Câu còn thiếu** bằng viền cảnh báo (không dùng chữ đỏ dài), đặt nút **Sao chép prompt bổ sung** ngay trong hộp câu thiếu và đổi nhãn nút lưu thành **Lưu phần hợp lệ (thiếu N câu)** khi còn câu thiếu. Lỗi nhập hiện cạnh nút **Kiểm tra** và giữ nội dung đã dán.
- Đưa **Thư viện** lên đầu trang, gập **Nhật ký đo** mặc định (kèm gợi ý mở ở cuối trang bên trong hộp lỗi phát) và đổi nhãn nút thành **Sao chép log kỹ thuật**. Đặt nút phụ một chiều **Tắt CC** và thông báo lỗi phát cạnh video. Dùng bảng màu sáng/tối của Elis (`theme.css` đạt WCAG AA cho chữ phụ `--text-secondary`: `5.15:1` sáng trên nền thẻ / `5.7:1` nền chính; `6.48:1` tối trên nền thẻ / `7.26:1` nền chính). Giữ một tab học và phát liên tục khi thao tác trên panel; giữ nguyên trình phát chưa ghim ở Đợt 2 (cân nhắc thu nhỏ khung video ở Đợt 3).
- **Nghiệm thu giao diện.** Ở 1366×768, zoom 100%, chụp các trạng thái trên cùng bản build: (A) video đã sẵn sàng và chưa có SRT với ô dán đã mở khóa nhìn thấy ngay; (B1) giao diện sáng ngay sau khi lưu tập để thấy dòng tóm tắt Bước 1–2; (B) tập đã kiểm tra JSON hợp lệ còn thiếu câu để thấy hộp câu thiếu, nút bổ sung và nút `Lưu phần hợp lệ (thiếu N câu)`. Ghi vị trí nút lưu và lúc nào phải cuộn. Thử cửa sổ hẹp để kiểm tra cuộn ngang. Thử thiếu câu, trùng mã, xác nhận ghi đè, chuyển focus khi gập bước, gập/mở khi đang nhập và mở lại sau khi lưu. Đối chiếu Chrome/Edge, ghi riêng test tự động và thao tác thật.

## Đợt 3 · Xem hiểu, tự dịch và học tiếp

1. **Xem hiểu** hiện Vietsub sát mép dưới bên trong khung video theo mốc SRT. Đồng bộ khi người học tua, tạm dừng và phát lại. Câu chưa dịch có trạng thái rõ ràng.
2. **Tự dịch** hiện Engsub sát mép dưới bên trong khung video. Sidebar bên phải hiện mốc, câu Anh và ô điền tiếng Việt theo từng câu. Trong lúc làm, ẩn Vietsub, nghĩa từ, cách đọc và IPA. Cho tua tới câu bằng sidebar.
3. Tự lưu nháp theo video, tập và câu. Khôi phục tập, chế độ, câu đang làm và bản nháp khi mở lại. Chỉ hiện **Đã lưu** khi dữ liệu đã ghi thành công.
4. **Nguyên tắc giao diện theo nghiên cứu (Đợt 3):**
   - Khung phụ đề sát mép dưới bên trong video tối đa 2 dòng ngắn trên nền đen bán trong suốt (`rgba(0,0,0,0.7–0.8)`), cỡ chữ co giãn theo khung hình (khoảng `clamp(15px, 2.2vw, 20px)`).
   - Mỗi chế độ chỉ hiển thị đúng một ngôn ngữ phụ đề (Redundancy Principle): **Xem hiểu** chỉ hiện Vietsub trong video; **Tự dịch** chỉ hiện Engsub trong video, ẩn hoàn toàn Vietsub, nghĩa từ, cách đọc và IPA ở sidebar cho tới khi người học tự nhập đáp án hoặc bấm bỏ qua (Retrieval Practice).
   - Sidebar **Tự dịch** đặt ô nhập gọn theo từng câu ngay cạnh video (Spatial Contiguity), báo trạng thái lưu theo thời gian thực (**Đã lưu nháp** / **Đã lưu** chỉ sau khi ghi thành công), tô sáng câu đang phát (Signaling) nhưng tạm dừng tự cuộn khi người học đang gõ, và giữ focus trong ô nhập khi bấm **Nghe lại** (kèm phím tắt nghe lại).

**Điểm dừng 3.** Dùng video YouTube thật có hai tập. Đi hết luồng chọn B → lấy JSON từ AI → dán → xem Vietsub đúng câu → tự dịch → mở lại đúng nháp. Đối chiếu Chrome và Edge. Kiểm tra tab M0, **Tắt CC** và phát liền mạch vẫn dùng được.

## Prompt hiện hành cho Anti · Chỉnh giao diện Đợt 2

```text
Tại C:\Elis_Beta, Neon High triển khai mục “Chỉnh giao diện Đợt 2” trong kế hoạch M01 này. Mỗi khi chốt hoặc sửa kế hoạch trong cùng đợt, Neon cập nhật trực tiếp mục của đợt trước khi giao code. Nếu các tiêu chí đã có, tham chiếu chúng trong brief và chỉ bổ sung phần thay đổi.

Neon dùng hai skill Anti ngay đầu lượt.

- agy-orchestrator để điều phối, giao phạm vi cho Sol và đối chiếu kết quả với tiêu chí nghiệm thu.
- ui-ux-pro-max để chuyển bản review giao diện thành yêu cầu cụ thể trong brief. Rà thứ tự thao tác, độ nổi của nút chính, bảng màu sáng/tối và bố cục hẹp theo mục “Chỉnh giao diện Đợt 2”.

Sau khi Sol trả bản sửa, Neon đọc git diff. Dùng understand-diff nếu cần lần theo ảnh hưởng giữa panel, trình phát và dữ liệu lưu. Dùng skill chrome-devtools để kiểm tra DOM, console, thao tác và chụp ảnh nếu Chrome DevTools MCP kết nối được với bản build. Nếu kết nối thất bại, tiếp tục bộ test repo và các ca có thể kiểm tra trên trình duyệt, ghi phần còn thiếu bằng chứng. Context7 dành cho API thư viện cần tra, Firecrawl dành cho tài liệu chính thức công khai cần đọc. Chỉ báo đã dùng skill hoặc MCP khi thực sự nạp hoặc gọi thành công.

Kiểm tra nhánh và diff hiện có. Gọi codex exec với gpt-6.2-sol, reasoning high và $codex-62-sol. Sol phụ trách toàn bộ code và test. Mỗi job, kể cả vá sau review, dùng session mới. Brief gọn gồm file/hàm liên quan, tiêu chí và lệnh test. Hai bên đọc chung diff trong repo. Nếu CLI bị chặn, xuất SOL_BRIEF.md. Đợt này bỏ Swarm và các worker trung gian.

Sol build và chạy test logic liên quan. Neon kiểm tra diff, chạy bộ test repo trên Chrome/Edge và thử luồng clipboard trên bản build cuối. Dùng tiêu chí và hai ảnh ở mục nghiệm thu giao diện. Ghi rõ kết quả đo được và phần chưa kiểm chứng.

Khi có diff và log của cùng bản sửa, xuất SONNET_REVIEW.md đủ để tôi copy sang Sonnet 5.5, kèm đường dẫn hai ảnh. Báo “Chờ bạn dán phản hồi Sonnet”. Tôi tự chuyển nội dung hai chiều. Không gọi /browser hoặc Sonnet trong Anti. Neon xác minh phản hồi, gom các lỗi có căn cứ giao Sol và chạy lại test bị ảnh hưởng.

Cập nhật trạng thái trong kế hoạch và kết quả trong Markdown bàn giao. Commit, push đúng file của đợt. Báo file đã sửa, kết quả test và review, mục còn mở, mã commit và trạng thái push. Nếu log có thống kê token, ghi một dòng mỗi job. Nếu còn dang dở, cập nhật HANDOFF.md. Dừng ở Đợt 2 để tôi nghiệm thu.
```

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
