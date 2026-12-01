# Kế hoạch triển khai extension học tiếng Anh từ YouTube

**Mục tiêu:** Người học lưu một video dài, chọn một tập, chuẩn bị phụ đề cho riêng tập đó và luyện từng câu. Khi quay lại, họ tiếp tục đúng bài đang làm và có thể xem lại lỗi từ các lần nộp trước.

**Đặc tả đi kèm:** [SRS 0.1 bằng tiếng Việt](../../../SRS-Extension-hoc-tieng-Anh-YouTube.md). Bản kế hoạch ngày 01/12/2026 dùng các mã YC, ĐX và NT của SRS để theo dõi phạm vi. Workspace hiện có tài liệu đặc tả. Các đường dẫn mã nguồn, lựa chọn công nghệ và mốc dưới đây là phương án triển khai.

**Kiến trúc đề xuất:** Chrome Manifest V3, trang học HTML và TypeScript đóng gói cùng extension. Trang học quản lý giao diện và tiến độ. Một mô-đun điều khiển video cung cấp thao tác phát, tua, dừng và đọc thời gian. IndexedDB lưu bài học và bản ghi âm trên máy. Trao đổi với AI bằng sao chép prompt và dán JSON. Chọn giải pháp chấm giọng sau khi thử với bản thu thật.

## 1. Các mốc bàn giao

| Mốc | Người học dùng được gì? | Điều kiện chuyển mốc |
| --- | --- | --- |
| M0 · Thử phần khó nhất | Từ biểu tượng extension, mở video thật, phát lại một câu và dừng ở cuối tập. | Kiểm chứng đường phát trên Chrome, điều khiển được mốc và xác định cách xử lý phụ đề gốc. |
| M1 · Một tập học được | Lưu video, nạp SRT Anh, chia tập, dịch riêng tập B, xem Vietsub, tự dịch và mở lại đúng câu. | Một người tự làm hết luồng rồi đóng và mở lại Chrome thành công. |
| M2 · Bản thử nghiệm phần viết | Làm nghe chép, nộp thiếu hoặc đủ, gửi bài cho AI, nhập điểm, ôn lỗi. | Hoàn thành một lần nộp thật từ đầu đến cuối. Điểm và lỗi gắn đúng lần nộp. |
| M3 · Luyện nói | Hiện Engsub, tra nghĩa, xem IPA, nghe cách đọc từ, thu và nghe lại từng câu. | Kiểm tra bằng micro thật, kể cả từ thiếu dữ liệu và khi người dùng từ chối quyền mic. |
| M4 · Bản đủ phạm vi | Thêm nhận xét giọng ở cấp độ đã duyệt và đóng gói extension để dùng thử. | Chạy đủ bộ NT-01 đến NT-09, xác nhận phạm vi chấm giọng và kiểm tra bản đóng gói. |

Ưu tiên M1 trước khi đầu tư vào từ điển hoặc chấm phát âm. Đây là mốc sớm nhất để biết việc nhập SRT, sao chép prompt và học từng câu có thuận tiện với một video người học thực sự thích hay không.

## 2. Các quyết định cần chốt đúng thời điểm

| Trước khi làm | Phương án để thử | Kết quả cần có |
| --- | --- | --- |
| Đường phát video (M0, ĐX-02) | Trang HTML là giao diện chính. Thử điều khiển video nhúng từ bản extension đóng gói. Nếu cần một trang phát HTTPS riêng hoặc cần điều khiển tab YouTube, đo tác động đến quyền, hosting và giao diện. | Một đường phát đã chạy trên Chrome thật. Nếu buộc phải đổi phạm vi hoặc thêm hosting, trình phương án ở cuối M0. |
| Chia tập và phần dịch (M1, ĐX-03/04) | Dùng mốc tuyệt đối của video và mã câu ổn định. Cho xem trước câu cắt ngang biên. Chia prompt theo dung lượng ký tự sau khi tính cả chỉ dẫn và ngữ cảnh. | Một bộ SRT mẫu kèm danh sách mã câu mong đợi của từng tập và phần. Ghi rõ giới hạn mặc định có thể điều chỉnh. |
| Mức học và điểm (M2, ĐX-01/05) | Easy dịch hai câu đã chọn, Normal dịch cả tập, Hard thêm nghe chép, Hell thêm shadowing. Hiển thị điểm cùng số câu đã làm trên số câu được giao. | Duyệt bảng mức, thang điểm, cách tính câu trống và cách xử lý trường hợp bỏ trống cả bài. |
| Nguồn tra từ (M3) | Dùng ngữ cảnh câu để giải nghĩa. Chọn nguồn IPA và âm mẫu có thể sử dụng trong sản phẩm. | Thử một từ đa nghĩa, một từ biến hình và một tên riêng không có trong từ điển. |
| Chấm giọng (M4, ĐX-06/08) | Thử công cụ nhận âm thanh với bản thu đúng, thiếu từ và sai âm. Xác định dữ liệu gửi đi, chi phí và cách xin phép cho mỗi lần gửi. | Duyệt loại phản hồi, bộ mẫu và ngưỡng đạt. Nếu chưa đạt, M3 vẫn có thể phát hành dưới nhãn bản luyện thu âm. YC-10 còn mở ở phần chấm tự động. |

## 3. Thành phần và dữ liệu

| Vị trí mã dự kiến | Trách nhiệm |
| --- | --- |
| `public/manifest.json`, `src/extension/action.ts`, `src/study.ts` | Mở trang học từ biểu tượng, nhận link/tab hiện tại và khôi phục bài. |
| `src/video/player.ts`, `src/library/episodes.ts` | Điều khiển video và quản lý các đoạn của một phim. Tách lỗi trình phát khỏi dữ liệu đã lưu. |
| `src/subtitles/srt.ts`, `src/subtitles/translation.ts` | Đọc SRT, gắn mã, chọn câu theo mốc, tạo prompt dịch và kiểm tra kết quả nhập. |
| `src/data/store.ts`, `src/practice/session.ts`, `src/practice/view.ts` | Giao dịch lưu cục bộ, nháp, nhiệm vụ, bộ quy tắc hiển thị và điều hướng sidebar. |
| `src/review/grading.ts`, `src/review/mistakes.ts` | Lập prompt theo lần nộp, nhập điểm và xuất lỗi đã chọn. |
| `src/speaking/lookup.ts`, `src/speaking/record.ts`, `src/speaking/assessment.ts` | Nghĩa, IPA, âm mẫu của từ, bản thu của người học và kết quả đánh giá giọng. |

**Khóa và vòng đời dữ liệu.** Mỗi video có một mã YouTube. Tập có mã riêng, mốc đầu/cuối tính bằng mili giây và danh sách câu. Mỗi câu có mã gắn với bản SRT đã nhập. Mỗi lượt học lưu tập, mức, nhiệm vụ, danh sách câu được giao và câu hiện tại. Khi nộp, tạo bản chụp câu trả lời có `attemptId`. Điểm và lỗi tham chiếu lần nộp này. Làm lại bài tạo lần nộp mới. Mỗi bản thu gắn với câu và lượt luyện nói.

**Quy ước tích hợp.** Prompt dịch nhận mã tập, số phần và các câu có mã. Phản hồi trả bản Việt theo mã câu. Prompt chấm nhận mã lần nộp, câu gốc, ngữ cảnh, nội dung đã điền và trạng thái bỏ trống. Dùng hai mẫu JSON tại mục 5 của SRS làm dữ liệu thử. Kiểm tra kiểu dữ liệu, mã thuộc phạm vi, mã trùng và điểm trong thang đã duyệt trước khi ghi. Khi thay file SRT, cho xem trước ảnh hưởng và giữ phiên bản cũ cho các lần nộp đã lưu.

## 4. Thứ tự triển khai và nghiệm thu từng phần

Các mục dưới đây là công việc của giai đoạn triển khai. Với từng mục, tạo dữ liệu thử, xác nhận trường hợp cần xử lý, triển khai, rồi chạy lại trên bản build. Đề xuất dùng Vitest cho xử lý dữ liệu và Playwright cho kiểm thử giao diện. Dùng Chrome thật cho hành vi phụ thuộc YouTube, clipboard và micro.

### P0. Kiểm chứng đường phát từ extension → M0

- [ ] Tạo manifest tối thiểu, trang HTML và mô-đun player. Chốt giao diện nội bộ gồm mở video, đọc vị trí, phát đoạn, tạm dừng và nhận sự kiện lỗi. Kiểm tra CSP ngay từ bản thử. Trang extension có giới hạn nguồn script, còn ví dụ IFrame API của YouTube tải script từ xa. [Chrome Extension CSP](https://developer.chrome.com/docs/extensions/reference/manifest/content-security-policy) · [YouTube IFrame Player API](https://developers.google.com/youtube/iframe_api_reference).
- [ ] Thử video cho nhúng, video chặn nhúng, tài khoản đang bật CC và video có chữ gắn sẵn trong hình. Ghi khả năng kiểm soát CC; với chữ nằm trong hình, cho người học biết trước khi dùng bài nghe chép.
- [ ] **Đạt khi** bấm icon từ YouTube hoặc dán link đều mở đúng video; phát lại được một câu; đến cuối tập thì dừng. Video lỗi có nguyên nhân và nút mở trên YouTube. Ghi sai lệch thời gian quan sát được, dùng kết quả để thống nhất dung sai nghiệm thu.

### P1. Thư viện, tập và SRT → nền cho M1

- [ ] Sau P0, làm `episodes.ts`, `srt.ts` và `store.ts`. Cho lưu link trước khi có SRT. Chuẩn hóa URL để hai link trỏ cùng video mở cùng mục thư viện. Kiểm tra mốc đầu nhỏ hơn mốc cuối và nằm trong thời lượng khi đã biết.
- [ ] Nhập SRT UTF-8 có hoặc không có BOM, hỗ trợ dòng thoại nhiều hàng và mốc qua một giờ. Lưu thời gian nguyên theo mili giây. Đoạn mặc định dùng khoảng từ đầu đến trước cuối; xem trước các câu cắt ngang và lưu lựa chọn biên cho cả player lẫn bộ tạo prompt.
- [ ] **Đạt khi** video thử dài ba giờ chứa hai tập rời nhau; chọn tập B hiển thị đúng câu và cho nghe thử. File lỗi chỉ ra vị trí, đoạn không có thoại cho chọn lại mốc, dữ liệu cũ vẫn mở được. Bao phủ YC-01, YC-02 và phần chuẩn bị của NT-01, NT-08.

### P2. Dịch theo tập và nhập lại từng phần → M1

- [ ] Sau P1, làm `translation.ts`. Tạo prompt từ câu của tập đã chọn, ghi chú người nói nếu có, và hướng dẫn AI trả JSON. Chia phần ở ranh giới câu. Nếu riêng một câu vượt giới hạn, báo rõ câu cần xử lý.
- [ ] Kiểm tra JSON dán về trước khi ghi. Khi thiếu câu, lưu phần hợp lệ, đếm câu còn thiếu và cho sao chép prompt bổ sung. Khi người học dán lại bản dịch đã sửa, hiển thị phần thay đổi trước khi ghi đè.
- [ ] **Đạt khi** dịch tập B thành hai phần, nhập ngược thứ tự và nhập lặp một phần vẫn ra đúng bộ câu. Dán nhầm tập hoặc mã lạ phải giữ nguyên dữ liệu. Phát tập B thấy Vietsub đúng mốc. Đối chiếu YC-03, YC-04, YC-07, NT-02 và NT-07.

### P3. Sidebar tự dịch và học tiếp → hoàn tất M1

- [ ] Sau P1 và P2, làm `session.ts` và `view.ts`. Lượt xem hiểu hiện Vietsub dưới video. Lượt tự dịch hiện Engsub dưới video và câu Anh, mốc, ô nhập Việt ở sidebar. Nút nghe lại từng câu dùng cùng mốc với phụ đề.
- [ ] Dùng một bảng quyền hiển thị cho cả hai vùng. Ở tự dịch, loại nghĩa, IPA và âm mẫu khỏi các thao tác rê, bấm đúp và bàn phím. Ghi nháp sau khi gõ và trước khi đổi câu. Cập nhật nháp và vị trí trong cùng giao dịch; phát hiện bản cũ khi hai tab sửa cùng bài.
- [ ] **Đạt khi** gõ nửa câu ở tập B, chuyển câu rồi đóng và mở lại vẫn thấy đúng nháp và vị trí cuối. Thử hai tab và mô phỏng bộ nhớ đầy; trạng thái “Đã lưu” phải phản ánh kết quả ghi thực tế. Đối chiếu YC-05, YC-08, NT-01, NT-03 và NT-08.

### P4. Bốn mức, nghe chép và nộp bài → M2

- [ ] Sau P3 và quyết định về mức, bổ sung nhiệm vụ vào `session.ts`. Chốt danh sách câu được giao khi bắt đầu lượt. Ở nghe chép, ẩn cả hai ngôn ngữ và tắt mọi gợi ý trong lúc làm.
- [ ] Áp dụng cùng quy tắc nộp cho tự dịch và nghe chép. Câu chỉ có khoảng trắng được tính là trống. Hiện danh sách mốc và hai nút **Quay lại**, **Vẫn nộp**. Lưu bản chụp lần nộp và tiến độ mới trong một giao dịch trước khi chuyển nhiệm vụ.
- [ ] **Đạt khi** nộp đủ, thiếu hai câu, trống toàn bài và bấm nộp hai lần đều cho đúng số lần nộp. **Quay lại** đặt con trỏ đúng ô. Nhiệm vụ cuối đưa tới kết quả. Kiểm tra YC-06, YC-09, YC-11, YC-12, NT-03 và NT-04.

### P5. Chấm thủ công qua AI và sổ lỗi → hoàn tất M2

- [ ] Sau P4, làm `grading.ts` và `mistakes.ts`. Tạo prompt từ bản chụp lần nộp. Với tự dịch, yêu cầu xét nghĩa theo cảnh và chấp nhận cách diễn đạt tương đương. Với nghe chép, chỉ ra cụm thiếu, thừa hoặc nghe nhầm.
- [ ] Người học dán phản hồi vào **Điểm**. Kiểm tra mã lần nộp, điểm và mã câu, rồi lưu điểm, nhận xét và liên kết lỗi cùng lúc. Cho chọn nhiều lỗi, sao chép câu gốc, bài làm, lời sửa và mốc để hỏi AI khác.
- [ ] **Đạt khi** làm lại cùng câu hai lần, chấm lần cũ sau lần mới và đóng/mở Chrome: kết quả từng lần vẫn đúng. Thử JSON hỏng, nhầm bài, nhập lặp. Đối chiếu YC-13, YC-14, YC-15, NT-05, NT-07, NT-09.

### P6. Shadowing, từ điển và bản thu → M3

- [ ] Sau P3, có thể làm nhánh này song song với P4–P5. Để tích hợp vào mức Hell, dùng thứ tự nhiệm vụ từ P4. Trong `lookup.ts`, gắn tương tác vào từ trong Engsub. Rê để xem nghĩa theo cảnh, bấm đúp để thấy IPA và nghe phát âm. Cho nghe lại cả câu bằng player.
- [ ] Trong `record.ts`, chỉ xin mic khi bấm ghi, dừng phát câu mẫu trước khi thu, cho nghe mẫu/bản thu luân phiên và thu lại. Giữ bản thu trước cho đến khi bản mới lưu thành công.
- [ ] **Đạt khi** thu thật hai câu, tải lại trang và nghe đúng bản thu của mỗi câu. Từ thiếu IPA, mic bị từ chối, mic ngắt giữa chừng đều có trạng thái rõ. Quay lại tự dịch vẫn ẩn trợ giúp. Đối chiếu phần thu và tra từ của YC-10, NT-06, NT-08.

### P7. Đánh giá giọng và phát hành thử → M4

- [ ] Sau P6 và quyết định về công cụ đánh giá, làm `assessment.ts`. Hiển thị dữ liệu sẽ gửi, nhận sự đồng ý và gắn kết quả vào đúng bản thu. Nếu dịch vụ cần khóa bí mật, chốt phương án vận hành phía máy chủ trước khi tích hợp. Lỗi dịch vụ cho phép nghe lại bản thu và thử lại.
- [ ] Kiểm chứng phản hồi với bộ mẫu phát âm đã duyệt. Người học phải xác định được chỗ cần sửa rồi thu lại để so sánh. Kiểm tra trường hợp thiếu tiếng, lẫn tạp âm và dịch vụ không đủ căn cứ để chấm. Hoàn tất phần nhận xét tự động của YC-10 và NT-06.
- [ ] Đóng gói từ checkout sạch, nạp bản build vào hồ sơ Chrome mới rồi thử cập nhật trên hồ sơ đã có dữ liệu. Chạy đủ chín tình huống nghiệm thu trong SRS. Bàn giao gói cài thử, cách nạp và danh sách giới hạn đã quan sát. Phát hành lên Chrome Web Store là quyết định riêng sau đợt dùng thử.

## 5. Kiểm tra trước khi giao bản dùng thử

| Bộ kiểm tra | Dữ liệu và điều kiện đạt |
| --- | --- |
| Dữ liệu và nhập lặp | SRT có tiếng Việt sau dịch, dấu câu, dòng kép, hai tập rời nhau, biên chạm nhau, JSON thiếu/sai/lặp. Khớp từng mã câu và mốc đã xác định trước. |
| Giao diện theo nhiệm vụ | Thử từng mức bằng chuột và bàn phím. Kiểm tra riêng ba nơi có thể lộ lời: player, phụ đề của extension và sidebar. |
| Khôi phục và cô lập | Hai tab, hai tập, hai nhiệm vụ, hai lần nộp cùng câu. Thử đóng/mở, lỗi ghi và nâng phiên bản dữ liệu. Không mất bản đã lưu và không gắn điểm nhầm bài. |
| Tương tác thực tế | Dùng bản đã đóng gói, một video dài, một AI do người học chọn và micro thật. Dịch một tập, chấm một bài và sao chép lại một lỗi sang cuộc trò chuyện AI mới. |

**Lệnh dự kiến khi có mã nguồn:** `npm run test` cho kiểm thử dữ liệu, `npm run test:e2e` cho giao diện và `npm run build` để tạo gói thử. Mỗi mốc ghi lại phiên bản Chrome, dữ liệu mẫu, kết quả và lỗi còn mở. Các ô việc ở trên phản ánh kế hoạch, chưa biểu thị phần mềm đã triển khai.
