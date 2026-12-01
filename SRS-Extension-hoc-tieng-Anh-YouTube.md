# Đặc tả yêu cầu phần mềm

## Extension học tiếng Anh từ YouTube

Bản 0.1 để duyệt   /   01 tháng 12 năm 2026

Người học chọn video mình thích, chia thành các tập ngắn rồi luyện theo câu thoại. Với một video dài vài giờ, họ có thể chuẩn bị phụ đề cho một tập hôm nay và quay lại đúng câu đang học vào hôm sau.

### Phạm vi và cách đọc

Người dùng chính là người Việt tự học tiếng Anh. Extension quản lý video, phụ đề, bài làm và tiến độ. Người học chọn dịch vụ AI bên ngoài, tự sao chép yêu cầu sang dịch vụ đó rồi dán kết quả về trang học.

YC là hành vi người dùng đã yêu cầu trong trao đổi. ĐX là phương án cần duyệt, gồm cả quy tắc chi tiết để xử lý lỗi. NT là tình huống nghiệm thu. Các tiêu chí tham chiếu ĐX chỉ trở thành cam kết sau khi phương án được duyệt.

### Một buổi học điển hình

| Bước | Người học thực hiện | Kết quả cần thấy |
| --- | --- | --- |
| Chuẩn bị | Lưu link, nạp SRT Anh và nhập các mốc tập. | Thư viện có một video với nhiều tập chọn độc lập. |
| Dịch cảnh | Chọn một tập, sao chép prompt và phụ đề, nhập bản dịch AI trả về. | Vietsub gắn đúng câu và đúng thời gian trong video. |
| Luyện tập | Chọn mức, làm các nhiệm vụ được giao và nộp bài. | Có thể nộp cả khi còn câu trống hoặc quay lại điền tiếp. |
| Ôn lại | Dán kết quả chấm vào mục Điểm, mở lại lỗi cần ôn. | Xem điểm, lời sửa và trở lại câu thoại tương ứng. |

### Các phần cần duyệt

Mục 2–4 mô tả yêu cầu đã chốt. Mục 5 nêu phương án triển khai, gồm cả định dạng JSON. Mục 6–7 dùng để đối chiếu hành vi khi gặp lỗi và nghiệm thu sản phẩm.

## 2. Video, tập học và phụ đề

**YC-01   Chọn video.** Người học được tự chọn video trên YouTube hoặc dán và lưu link trước. Khi bấm biểu tượng extension, trang học HTML mở ra. Trang học cần cho phép dùng lại video đã lưu mà không phải dán link lần nữa.

**YC-02   Chọn phần cần học.** Một video có nhiều tập do người học đặt mốc bắt đầu và kết thúc. Khoảng 5–15 phút là ví dụ về độ dài một tập. Các tập có thể cách nhau. Khi chọn tập, trình phát bắt đầu ở mốc tương ứng và dừng ở cuối tập.

**YC-03   Tạo prompt theo tập.** Extension nhận SRT Anh của video và tự chọn lời thoại theo mốc tập. Nút “Sao chép prompt dịch” cung cấp cả chỉ dẫn dịch và phần phụ đề cần dịch trong một lần sao chép. Người học không phải tự cắt video hay chia file SRT.

**YC-04   Giữ ngữ cảnh của cảnh phim.** Prompt yêu cầu dịch các câu liền mạch, giữ nghĩa và cách xưng hô theo thông tin về người nói, người nghe. Extension cần nhận lại bản dịch theo từng câu, ghép với Engsub và mốc gốc để hiển thị Vietsub.

**YC-05   Học tiếp.** Lưu tiến độ riêng theo video và tập. Khi quay lại, người học mở được đúng tập, nhiệm vụ, câu đang làm và phần đã nhập. Tập đã chuẩn bị có thể học ngay cả khi những tập khác chưa có bản dịch.

### Ví dụ xác định phạm vi

Một video dài 03:00:00 có tập A từ 00:12:30 đến 00:22:00 và tập B từ 00:35:10 đến 00:47:20. Khi người học chọn dịch tập B, prompt chứa các câu thuộc tập B. Tập A giữ nguyên dữ liệu và trạng thái học.

### Thuật ngữ dùng trong giao diện

“Tập” là đoạn do người học chọn trong video. “Câu” là mục lời thoại có mốc bắt đầu và kết thúc trong SRT. “Phần dịch” là nhóm câu gửi trong một lần sao chép khi một tập có nhiều lời thoại.

## 3. Bốn nhiệm vụ và quyền xem gợi ý

**YC-06   Chọn mức.** Trang học có bốn mức, từ Easy đến Hell. Mức được chọn quyết định các nhiệm vụ cần làm. Bảng phân bổ cụ thể là phương án ĐX-01.

| Nhiệm vụ | Phụ đề dưới video | Tương tác của người học |
| --- | --- | --- |
| YC-07<br>1. Xem hiểu | Hiện bản Việt theo lời đang phát. | Xem cảnh để hiểu nội dung và quan hệ giữa các nhân vật. |
| YC-08<br>2. Tự dịch | Hiện tiếng Anh. Ẩn bản Việt, nghĩa từ, cách đọc và IPA trong khi làm bài. | Sidebar bên phải hiện mốc, câu Anh và ô để điền tiếng Việt ngay dưới câu. Lưu câu trả lời theo từng mốc. |
| YC-09<br>3. Nghe chép | Ẩn cả Engsub lẫn Vietsub. Sidebar cũng ẩn lời gốc trong lúc làm. | Nghe lại đoạn thoại, nhập câu bằng tiếng Anh và nộp. Đối chiếu lời gốc sau khi nộp. |
| YC-10<br>4. Shadowing | Hiện Engsub. Rê chuột vào từ để xem nghĩa trong cảnh. Bấm đúp để xem IPA và nghe phát âm. | Nghe câu gốc, ghi âm khi nói theo, nghe lại và nhận góp ý nêu chỗ cần sửa. Phương pháp đánh giá giọng còn chờ duyệt. |

### Một câu qua bốn lượt học

Với “How have you been?”, lượt 1 có thể hiện “Dạo này em thế nào?” nếu phù hợp với quan hệ nhân vật. Lượt 2 chỉ hiện câu Anh và ô dịch trống. Lượt 3 chỉ phát lời thoại và mở ô nghe chép. Lượt 4 hiện lại câu Anh để người học tra từ, nghe mẫu và thu âm.

### Ranh giới của phần gợi ý

Ở nhiệm vụ 2, quy tắc ẩn nghĩa và cách đọc áp dụng cho cả phụ đề dưới video lẫn mọi từ trong sidebar. Ở nhiệm vụ 3, mọi thao tác tra từ hay hiển thị câu mẫu đều phải chờ tới khi người học nộp bài.

## 4. Nộp bài, chấm điểm và ôn lỗi

**YC-11   Nộp khi còn câu trống.** Áp dụng cho tự dịch và nghe chép. Khi bấm “Nộp bài”, nếu còn câu trống, hộp thoại liệt kê câu và mốc chưa hoàn thành. “Quay lại” đưa người học tới ô cần điền. “Vẫn nộp” lưu cả phần đã làm và đánh dấu câu bỏ trống.

**YC-12   Chuyển nhiệm vụ.** Nếu đã điền hết, nộp ngay. Sau khi nộp, chuyển sang nhiệm vụ kế tiếp của mức đã chọn. Nếu vừa hoàn thành nhiệm vụ cuối, mở phần kết quả. Người học được tiếp tục học trong khi chờ kết quả chấm từ AI.

**YC-13   Sao chép prompt chấm bài.** Sau khi nộp bài tự dịch hoặc nghe chép, người học sao chép được prompt cho lần nộp đó. Prompt cần có câu gốc, ngữ cảnh, câu trả lời hoặc trạng thái bỏ trống, cùng yêu cầu AI cho điểm, chỉ ra lỗi và đề xuất cách sửa.

**YC-14   Dán kết quả vào mục Điểm.** Trang HTML có nơi dán phản hồi của AI. Khi nhận kết quả hợp lệ, extension tự lưu điểm và nhận xét vào đúng bài. Người học có thể mở lại kết quả sau khi đóng trang.

**YC-15   Ôn lỗi với AI tùy chọn.** Lưu từng lỗi cùng câu gốc, câu người học viết, lời sửa, tập và mốc thời gian. Người học có thể sao chép các lỗi muốn ôn rồi dán vào AI họ chọn để hỏi thêm.

### Ví dụ về thông báo và phản hồi

“Bạn còn 2 câu chưa hoàn thành: câu 4 ở 00:35:48 và câu 7 ở 00:36:12.” Hai nút hành động là “Quay lại” và “Vẫn nộp”. Với bài có nhiều câu trống, danh sách phải cho phép tìm đúng ô cần sửa.

Ví dụ nhận xét cho câu “How have you been?” khi người học viết “Bạn đã ở đâu?”: “Câu này hỏi thăm tình hình gần đây. Bản dịch của bạn chuyển sang hỏi địa điểm. Có thể dịch là ‘Dạo này bạn thế nào?’”. Prompt chấm tự dịch cần chấp nhận nhiều cách diễn đạt giữ đúng nghĩa trong cảnh.

## 5. Phương án đề xuất để duyệt

**ĐX-01   Phân bổ bốn mức.** Easy: xem hiểu và tự dịch hai câu do người học chọn (hoặc toàn bộ nếu tập có ít hơn hai câu). Normal: xem hiểu và tự dịch toàn tập. Hard: thêm nghe chép. Hell: thêm shadowing. Chỉ tính câu trống trong phạm vi bài đã giao.

**ĐX-02   Nền tảng và nguồn phụ đề.** Ưu tiên Chrome trên máy tính. Trang HTML nhúng video là nơi học chính. Có thể chọn “Dùng video đang mở” bên cạnh ô dán link. Khi video chặn nhúng, cho mở lại trên YouTube. Học đồng bộ đầy đủ ngay trên trang YouTube cần duyệt phạm vi riêng. Bản đầu nhận SRT do người học cung cấp.

**ĐX-03   Chia phần và gắn mã câu.** Lưu thời gian tuyệt đối theo video. Nếu mốc tập cắt ngang câu, cho xem trước và chọn lấy trọn câu. Khi prompt vượt ngân sách ký tự cấu hình, chia theo ranh giới câu, hiển thị phần n/N. Cho nhập ghi chú nhân vật và quan hệ làm ngữ cảnh. Khi thiếu căn cứ, để trống nhãn người nói.

**ĐX-04   Trao đổi JSON với AI.** Prompt kèm mẫu JSON và các mã cần trả về. Mã tập và phần dịch xác định nơi nhập. Mã lần nộp xác định bài cần chấm. Thời gian gốc do extension quản lý. Hai ví dụ dưới đây minh họa một câu trong mỗi phản hồi.

Bản dịch

```json
{
  "episodeId": "e2",
  "part": 1,
  "lines": [
    {
      "id": "c142",
      "vi": "Dạo này bạn thế nào?"
    }
  ]
}
```

Bài chấm

```json
{
  "attemptId": "a7",
  "score": 6,
  "maxScore": 10,
  "items": [
    {
      "id": "c142",
      "feedback": "Câu gốc hỏi thăm tình hình.",
      "suggestion": "Dạo này bạn thế nào?",
      "hasError": true
    }
  ]
}
```

**ĐX-05   Quy tắc chấm.** Đề xuất thang 10. Báo riêng số câu đã trả lời trên tổng số câu được giao. Cách tính điểm câu bỏ trống và trọng số lỗi cần duyệt trước khi dùng điểm để so sánh các lần học.

**ĐX-06   Ghi âm và đánh giá giọng.** Trước mắt thu âm theo câu và nghe luân phiên với mẫu. Muốn trả góp ý tự động về phát âm cần chọn công cụ nhận âm thanh, phạm vi đánh giá và cách gửi bản ghi. Hai chức năng nghe lại và chấm giọng có tiêu chí nghiệm thu riêng.

## 6. Lỗi, khôi phục và lưu dữ liệu

Các cách xử lý dưới đây là phương án đề xuất (ĐX-07). Mục tiêu là người học biết cần sửa gì và giữ được phần đã làm.

| Tình huống | Hành vi cần kiểm tra |
| --- | --- |
| Link sai, video riêng tư hoặc chặn nhúng | Chỉ rõ video không phát được. Cho sửa link hoặc mở trên YouTube khi phù hợp. Giữ tập, bài làm và kết quả đã có. |
| Mốc tập sai hoặc đoạn không có lời | Chỉ rõ mốc lỗi nếu thời điểm đầu ≥ cuối hoặc vượt độ dài đã biết. Nếu đoạn trống, cho chọn lại mốc hoặc nạp đúng SRT trước khi tạo prompt. |
| Thiếu SRT, file sai hoặc lệch thời gian | Vẫn cho lưu video và mốc tập. Báo mục SRT lỗi nếu đọc được vị trí lỗi. Cho nghe thử một câu để người học phát hiện lệch thời gian trước khi dịch. |
| JSON hỏng, sai tập, sai lần nộp hoặc mã lạ | Báo lỗi cụ thể trước khi ghi. Dữ liệu đã lưu được bảo toàn. Đưa lại mẫu đúng để người học yêu cầu AI xuất lại. |
| JSON dịch thiếu câu hoặc dán hai lần | Lưu các câu hợp lệ, hiện số câu còn thiếu và cho tạo prompt bổ sung. Dán lại cùng kết quả không tạo bản sao. Nếu bản dịch khác bản đã lưu, cho xem trước khi thay. |
| Từ thiếu IPA, mic bị từ chối hoặc chấm giọng lỗi | Báo rõ tác vụ nào chưa dùng được. Cho nghe lại câu gốc. Nếu đã thu thành công, giữ bản ghi để nghe hoặc thử chấm lại. |
| Đóng tab hoặc bộ nhớ đầy | Tự lưu nháp sau khi ngừng gõ và khi chuyển câu. Chỉ báo “Đã lưu” sau khi ghi thành công. Nếu lỗi, giữ nội dung trên màn hình và cho sao chép trước khi rời trang. |

### Lưu trữ và quyền truy cập đề xuất (ĐX-08)

Lưu cục bộ phụ đề, nháp, lần nộp, kết quả và bản thu theo video/tập/câu. Xin quyền mic khi người học bấm ghi âm. Với luồng AI thủ công, chỉ đưa nội dung vào clipboard khi người học bấm sao chép. Nếu chọn dịch vụ chấm giọng trực tuyến, cho người học biết bản thu nào sẽ được gửi và chủ động chọn gửi.

## 7. Tiêu chí nghiệm thu

Dùng một video thử có hai tập rời nhau, SRT khớp video, một đoạn có nhiều lời, hai câu để trống và một bản thu mẫu. NT-01 đến NT-09 kiểm tra sản phẩm sau khi triển khai.

**NT-01   Chọn phim và học tiếp (YC-01, 02, 05).** Lưu link một lần, thêm hai tập và mở tập B. Video phát đúng hai mốc B. Đóng trang giữa lúc làm bài rồi mở “Học tiếp”. Kiểm tra đúng tập, nhiệm vụ, câu và bản nháp.

**NT-02   Dịch từng tập (YC-03, 04, ĐX-03, 04).** Tạo prompt cho tập B. Đối chiếu mã câu với SRT theo mốc đã duyệt. Không có lời ngoài tập. Nhập lần lượt các phần, kể cả khi thiếu một câu. Nhập bổ sung rồi kiểm tra Vietsub xuất hiện đúng mốc.

**NT-03   Mức học và phụ đề (YC-06 đến 09).** Chọn lần lượt bốn mức, đối chiếu danh sách nhiệm vụ đã duyệt. Lượt 1 thấy Vietsub. Lượt 2 thấy Engsub ở dưới và ô dịch ở sidebar. Rê chuột và bấm đúp ở cả hai nơi đều không lộ gợi ý. Lượt 3 nghe được âm thanh và không thấy lời mẫu.

**NT-04   Nộp thiếu và nộp đủ (YC-11, 12).** Thử ở cả tự dịch và nghe chép. Bỏ trống hai câu, kể cả ô chỉ có khoảng trắng. Kiểm tra số câu, mốc và cả hai nút. Bài đủ câu nộp thẳng. Cả hai đường nộp thành công đều đến đúng nhiệm vụ kế hoặc kết quả cuối.

**NT-05   Chấm và ôn lại (YC-13 đến 15).** Sao chép prompt sau khi nộp, dán phản hồi có điểm và một lỗi. Mở lại trang, kiểm tra điểm đúng lần nộp và lỗi đúng câu. Sao chép lỗi sang văn bản thuần và kiểm tra đủ ngữ cảnh để hỏi AI khác.

**NT-06   Shadowing (YC-10, ĐX-06).** Kiểm tra Engsub, nghĩa khi rê, IPA và âm mẫu khi bấm đúp. Thu và nghe lại đúng câu. Với bản có chấm giọng, dùng hai bản thu có khác biệt đã biết để đối chiếu vị trí và nội dung góp ý với bộ mẫu đã duyệt.

**NT-07   Nhập lỗi và thử lại (ĐX-04, 07).** Dán JSON sai tập, hỏng cú pháp, rồi dán một kết quả đúng hai lần. Kết quả cũ còn nguyên sau lỗi và số bản ghi không tăng khi nhập lặp.

**NT-08   Điều kiện thiếu (ĐX-02, 07, 08).** Thử video chặn nhúng, tập chưa có SRT, SRT lỗi, từ thiếu IPA, mic bị từ chối và thao tác lưu thất bại. Đối chiếu từng thông báo và khả năng khôi phục với mục 6.

**NT-09   Tách dữ liệu giữa các bài (YC-05, 14, 15).** Làm cùng một câu ở hai nhiệm vụ rồi nộp lại một nhiệm vụ. Kiểm tra từng bản trả lời, điểm và lỗi bám đúng nhiệm vụ và lần nộp sau khi tải lại trang.
