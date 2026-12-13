# Gói Review Claude — Elis: Tốc độ phát + Điều hướng học + Khảo sát Fix 02

- **Trạng thái** · Đã đối chiếu phản hồi Claude về `9a86979`. Bản hiện tại có các thay đổi ghi ở mục 9.67 của kế hoạch.
- **Commit nền local:** `445276e` (mã nguồn nền `8c32aa4`).
- **Kế hoạch đối chiếu:** `docs/superpowers/plans/2026-12-06-de-xuat-luong-hoc-gon.md` (mục 9.62, 9.63, 9.64) và `docs/Bugreport.md` (mục 7, 8, 10).
- **Phạm vi sửa:**
  - Mã sản phẩm (5 tệp): `src/video/player.js`, `src/study.js`, `src/study/learning.js`, `public/study.html`, `public/study.css`
  - Kiểm thử (3 tệp): `tests/m0_cases.js`, `tests/m1_dot2_cases.js`, `tests/m2a_cases.js`
  - Tài liệu (2 tệp): `docs/superpowers/plans/2026-12-06-de-xuat-luong-hoc-gon.md`, `docs/reviews/SONNET_REVIEW.md`
  - **Không sửa:** `src/video/playback.js`, `src/storage/`, `src/subtitles/`, `src/translation/`, `src/ai/`, `public/manifest.json`, CSP, `scripts/build.py`, `scripts/test_m0.py`, nút tua ±5s, cài đặt phụ đề và 3 tệp kế hoạch khác đang chưa commit.

```text
 public/study.css       |  68 +++++++++++-
 public/study.html      |  22 +++-
 src/study.js           |  14 ++-
 src/study/learning.js  | 198 +++++++++++++++++++++++++++++++++-
 src/video/player.js    |  61 ++++++++++-
 tests/m0_cases.js      |  57 ++++++++++
 tests/m1_dot2_cases.js |  40 ++++++-
 tests/m2a_cases.js     | 284 +++++++++++++++++++++++++++++++++++++++++++++++--
 8 files changed, 721 insertions(+), 23 deletions(-)
```

## 1. Tóm tắt thay đổi theo tiêu chí nghiệm thu

### Nhiệm vụ 1 — Tốc độ video (`1× ▾`)
- **Cầu nối (`src/video/player.js`, `src/study.js`):**
  - Thêm trạng thái `#playbackRate` và `#availablePlaybackRates` (reset trong `destroy()`), đăng ký `'onPlaybackRateChange'` khi `onReady`, cập nhật từ `initialDelivery` / `infoDelivery` và `onPlaybackRateChange`, bỏ qua sự kiện khi đang phát quảng cáo (`#isAd`).
  - `setPlaybackRate(rate)` kiểm tra `ready`, `!isAd` và `rate` nằm trong `#availablePlaybackRates`; chỉ gửi lệnh `setPlaybackRate`, không gán trước giá trị lạc quan và không phát/tạm dừng/tua.
  - `src/study.js` lọc thêm `event.type === 'playbackRate'` sai `videoId` trong `matchesVideo`.
- **Giao diện & trải nghiệm (`public/study.html`, `public/study.css`, `src/study/learning.js`):**
  - Thêm hai `<select>` gốc gọn `#watch-speed` (trong `#watch-bar`, cạnh `Song ngữ`) và `#learning-speed` (bên phải `.learning-timeline` trong `.learning-transport`), dùng chung một nguồn trạng thái tốc độ trong `learning.js`.
  - Chỉ xác nhận tốc độ sau phản hồi thực từ trình phát; bỏ qua tick `telemetry` lặp lại tốc độ cũ trong lúc chờ phản hồi (`pendingRate`); tự hoàn tác `aria-busy` nếu quá hạn (`speedTimeoutMs = 2500`, có thể tiêm khi test).
  - Vô hiệu hóa khi chưa sẵn sàng, đang quảng cáo hoặc video chỉ hỗ trợ `1×`; reset khi đổi video hoặc lỗi; không lưu tốc độ vào IndexedDB.
  - Giữ trạng thái phát/dừng khi đổi tốc độ; giữ tốc độ khi Replay, Trước/Sau, đổi chế độ trong cùng video; giữ nguyên `#learning-draft`, vùng chọn và trả tiêu điểm về ô nhập; chặn `Enter` trên `<select>` không kích hoạt chấm bài; đồng hồ và điểm dừng giữ theo mốc video gốc + đệm Fix 01 (`-300 ms / +500 ms`).
  - Tối ưu `.learning-transport` (`#learning-replay` 44×44 px, `#learning-clock` 0.8 rem, `.learning-speed` min-width 52 px, `gap: 6px`) để không chồng lấn ngay cả khi khung `360×768` và sidebar thu hẹp `240px`.

### Nhiệm vụ 2 — Icon toàn màn hình (`#learning-fullscreen`)
- Thay chữ trên `#learning-fullscreen` bằng hai SVG 4 góc (`.icon-fullscreen-enter` / `.icon-fullscreen-exit`) trong `.frame-icon-button` nền tối bán trong suốt viền sáng để rõ trên cả video sáng và tối.
- `syncLearningFullscreen()` trong `src/study.js` đồng bộ icon, `aria-label`, `aria-pressed`, `title`, `data-fullscreen-state` qua `fullscreenchange`, kể cả nhấn `Esc` và khi `requestFullscreen()` bị từ chối.

### Nhiệm vụ 3 — Bỏ nút `Quay lại xem` (`#learning-return-watch`)
- Xóa nút `#learning-return-watch`, CSS và listener riêng; giữ nguyên `returnToWatch(selected)` cho `#mode-understand`, `Tùy chọn học → Xem hiểu` trong toàn màn hình và lúc kết thúc Nghe chép; đóng/mở sidebar `«` hoạt động độc lập, không lỗi null reference.

## 2. Kết quả build, kiểm thử và bằng chứng YouTube thật

| Hạng mục | Kết quả | Chi tiết |
| --- | --- | --- |
| `python scripts/build.py` | **PASS** | `Built and validated 47 files in C:\Elis_Beta\dist` |
| Nhóm liên quan (`m0` speed + `m1_dot2` fullscreen + `m2a` Đợt 2a/Fix 01/NV 1–3 & DOM) | **16/16 PASS** | Đo DOM không tràn ngang, không chồng `.learning-transport`, không tăng chiều cao `#player`, không đẩy `#learning-draft` tại `1366×768`, `360×768`, `844×390` và sidebar `240px`. |
| Hồi quy **Chrome** (`python -X utf8 scripts/test_m0.py` nguyên bản) | **259/259 PASS** | Exit `0`, tổng thời gian `33s` (mốc cũ 257 + 2 ca mới). |
| Hồi quy **Edge** (`M0_CHROME=...\msedge.exe`) | **259/259 PASS** *(nới timeout)* | Lệnh nguyên bản `scripts/test_m0.py` chạm hạn cứng 30s của harness trên máy này (không sửa `scripts/test_m0.py` theo giới hạn phạm vi). Chạy cùng bộ 259 ca với ngưỡng chờ nới rộng trên Edge: **`259 passed, 0 failed`** trong **`33.23s`**. |
| **YouTube thật (`M7lc1UVf-VE`)** từ `dist/` dưới `chrome-extension://` (Edge) | **PASS** | Nhận đủ 8 mức `0.25×`–`2×`, `#learning-return-watch === null`, `#learning-fullscreen` có `aria-label="Toàn màn hình học"`. Trên cùng đoạn `cue-2` (`10.0s→13.0s`, đệm Fix 01 `9.7s→13.5s`, đồng hồ `0:03 / 0:03`):<br>• `0.75×`: yêu cầu `0.75` → xác nhận `0.75` (đồng bộ cả 2 select), dừng tại **`13.582s`** (`state=2`).<br>• `1×`: yêu cầu `1` → xác nhận `1`, dừng tại **`13.626s`** (`state=2`).<br>• `1.5×`: yêu cầu `1.5` → xác nhận `1.5`, dừng tại **`13.579s`** (`state=2`). |

### Phần chưa xác minh
- Chưa bấm trực tiếp menu bánh răng của YouTube bên trong iframe cross-origin, chưa gặp quảng cáo thật hoặc video YouTube thật chỉ hỗ trợ `1×` (đã phủ bằng unit test cầu nối và fixture).
- Chưa đánh giá trực quan độ tương phản icon trên nền phim sáng và tối. Đã kiểm hộp chọn gốc và tiêu điểm trong toàn màn hình thật bằng fixture có giao diện, xem mục 9.67.
- `scripts/test_m0.py` nguyên bản trên Edge chạm hạn cứng 30s (vì toàn bộ 259 ca chạy mất ~33.2s trên Edge ở máy này).

## 3. Tóm tắt khảo sát Fix 02 (chỉ nghiên cứu, chưa viết mã)

### Mẫu dữ liệu đã đối chiếu
- **Mẫu thật có sẵn trong dự án:**
  1. `artifacts/local/prompts/THU_PROMPT_THE_WEB_M01.md` (*The Amazing World of Gumball — The Web*, 20 cue auto-caption YouTube): **hoàn toàn thiếu dấu câu**, có nhiều nhân vật chung 1 cue (`cue-1`, `cue-2`, `cue-16`, `cue-18`) và lỗi lặp âm ASR (`"were were're"`, `"an an ER"`).
  2. `artifacts/local/prompts/ELIS_THE_DOWNER_METADATA_PROMPT.txt` (*The Downer*, 98 cue): có dấu câu nhưng nhiều cue dài `8–16s` đã chứa 2–3 nhân vật hoặc nhiều câu (`cue-4`, `cue-5`, `cue-18`), đồng thời có câu bị cắt ngang giữa cue (`cue-27` `"...and now for the"` → `cue-28` `"weather well today..."`).
  3. `artifacts/local/prompts/THU_PROMPT_WE_BARE_BEARS_M01.md` (*We Bare Bears — Burrito*, 8 cue): hội thoại đổi người nói liên tục, câu ngắn và ngắt lời.
- **Dữ liệu mô phỏng (chưa đo âm thật):** các ca cue ngắn 2–4 giây chia câu điều kiện như `cue-1: If I had known / cue-2: you were coming / cue-3: I would have waited for you.`

### Đánh giá 3 phương án và trả lời 8 câu hỏi
- **Phương án A (chỉ ghép theo dấu câu):** Loại. Gãy hoàn toàn trên auto-caption thiếu dấu câu (*The Web* sẽ bị gộp thành một khối khổng lồ không chép nổi) và dễ gộp nhầm hai nhân vật không có dấu kết thúc.
- **Phương án B (ghép theo quy tắc ngôn ngữ + khoảng lặng + thời lượng/số từ tại máy):** Phù hợp nhất làm nền mặc định ngoại tuyến, xác định, 0 chi phí API, bảo vệ skeleton.
- **Phương án C (Gemini đề xuất ranh giới nhóm bằng danh sách `cueId`):** Chỉ nên làm lớp nâng cấp tùy chọn sau khi B đã chạy ổn (dùng lại kết nối 2c, xác thực nghiêm danh sách ID liên tiếp không bỏ sót/trùng, rơi về B khi tắt AI hoặc lỗi).

1. **Phù hợp kiến trúc nhất:** **Phương án B làm lõi mặc định**, tùy chọn nâng cấp **Phương án C** sau (có fallback về B).
2. **Nhóm câu luyện tạm thời giữ nguyên phụ đề/bản dịch/ID gốc?** **Có.** Tạo đối tượng ảo chỉ dùng trong lớp luyện Nghe chép (`{ groupId, anchorCueId: cueIds[0], cueIds, startMs, endMs, text }`); tuyệt đối không sửa `video.srt.cues`, `cue.id`, `translations`, hay biên tập `episode`.
3. **Nhiều nhân vật trong cùng câu/cue:** Dừng ghép khi thấy chuyển nhân vật từ `translations` (`speaker`/`character`) nếu đã có bản dịch, hoặc ký hiệu hội thoại (`- `, `>>`, dấu `:` đổi vai), hoặc khoảng lặng giữa hai cue vượt ngưỡng (ví dụ `> 500–700 ms`). Với 1 cue gốc đã chứa 2 người nói (*The Downer* `cue-4`, *The Web* `cue-1`), giữ nguyên cue đó như 1 đơn vị không gộp thêm với cue kế tiếp.
4. **Transcript thiếu dấu câu:** Dùng bộ tín hiệu kết hợp của Phương án B: khoảng lặng giữa hai cue (`next.startMs - prev.endMs`), khởi đầu mệnh đề/lời nói mới, trần thời lượng (`~6–8s`) và trần số từ (`~14–18` từ). Không bao giờ gộp vô hạn khi thiếu dấu câu.
5. **Câu dài & từ bị lặp:**
   - *Câu dài:* Chặn trần cứng theo thời lượng (`<= 7–8s`) và số từ (`<= 16–18` từ); nếu cue đơn lẻ đã dài (*The Downer* 12–16s) thì không gộp thêm (ưu tiên điểm cắt theo vế/liên từ nếu sau này cần tách).
   - *Từ bị lặp:* Giữ nguyên trong `cue.text` gốc; nếu là lặp biên ASR chồng cue, kiểm tra trùng hậu tố/tiền tố 1–3 từ ở đúng ranh giới ghép (`cueA` kết thúc bằng `"to the"` và `cueB` mở bằng `"to the"`) trước khi nối chuỗi — không tự xóa từ bên trong câu nếu chưa có âm thanh đối chiếu để tránh sai lệch với lời thật.
6. **Ảnh hưởng tới chấm bài, gợi ý, lưu nháp, Note, lịch ôn, Viewlog và tiến độ cũ:**
   - *Chấm bài & gợi ý (`dictation.js`):* Hoạt động thẳng trên chuỗi `group.text` đã nối, tương thích cấu trúc `hints` theo `wordIndex`.
   - *Lưu nháp & `dictationAttempts` (`library.js` `saveStudyProgress`):* Hiện khóa 1:1 theo `cueId` đơn và kiểm `hasCue(cueId)`. Nếu neo nhóm vào `anchorCueId = cueIds[0]`, cần bổ sung trường tùy chọn `groupedCueIds` (hoặc lưu tách bảng `dictationGroups`) để phân biệt bài cũ (1 cue) với bài nhóm (nhiều cue) khi mở lại; nếu không, bài cũ đã làm `cue-1` sẽ bị chấm lệch khi ghép thành `cue-1 + cue-2`.
   - *Note & Viewlog:* Giữ nguyên gắn theo `anchorCueId` (hoặc `cueId` thật đang phát ở Xem hiểu) và mốc `startMs`/`endMs`; không đổi `hashCueKey` hay schema Note/Viewlog hiện có.
   - *Lịch ôn (`review.js`):* `review.cards` đang khóa 1:1 theo `cueId`. Cần quyết định trước khi code: lưu `groupedCueIds` để Ôn tập phát đúng nhóm khi thẻ sinh từ bài nhóm, tránh lệch ngữ cảnh giữa Nghe chép và Ôn tập.
   - *Tiến độ cũ:* Bản ghi cũ thiếu `groupedCueIds` vẫn mở an toàn và giữ nguyên kết quả/trạng thái cũ.
7. **File nên sửa / giữ nguyên khi triển khai Fix 02:**
   - *Tạo mới:* `src/study/dictation-groups.js` (thuần hàm tạo nhóm tạm, tách hoàn toàn khỏi DOM và IndexedDB).
   - *Sửa tối thiểu:* `src/study/learning.js` (điều hướng Trước/Sau, phát, chấm và hiển thị theo nhóm trong Nghe chép), `src/storage/library.js` (trường tùy chọn `groupedCueIds` tương thích ngược), `src/study/review.js` (nếu đồng bộ khoảng phát nhóm khi ôn).
   - *Giữ nguyên:* `src/subtitles/youtube.js`, `src/subtitles/episodes.js`, `src/subtitles/srt.js`, `src/translation/`, `src/video/player.js`, `src/video/playback.js`, `src/study/dictation.js` (trừ khi bổ sung lọc lặp biên), `src/study/notes.js`, `src/study/viewlog.js`.
8. **Có cần module riêng để bảo vệ skeleton không?** **Có, bắt buộc tách `src/study/dictation-groups.js`** để `learning.js` không phình thêm logic ngôn ngữ/thời gian, dễ unit-test độc lập trên mẫu transcript thật (*The Web*, *The Downer*, *Burrito*) và dễ cắm thêm Phương án C tùy chọn sau này.

## 4. Câu hỏi cụ thể nhờ Claude rà soát

1. Trong `src/study/learning.js` (`syncSpeedFromPlayer`), khi `pendingRate !== null`, một sự kiện `telemetry` lặp lại `confirmedRate` cũ sẽ bị giữ trạng thái chờ cho đến khi nhận `onPlaybackRateChange`, tốc độ thực đổi, hoặc hết hạn `2500ms`. Có tình huống biên nào trên YouTube IFrame mà trình phát âm thầm từ chối lệnh cần hoàn tác sớm hơn `2500ms` không?
2. Trong `src/study/learning.js`, kiểm vòng đời `draftSelectionForSpeedPointer`. Có đường nào làm mất tiêu điểm của danh sách khi dùng bàn phím hoặc quên trả tiêu điểm về ô gõ sau khi chọn bằng chuột không?
3. Ở `src/video/player.js`, việc cập nhật `#isAd` trước khi kiểm `if (!this.#isAd)` trong `#receiveTelemetry` đã đủ an toàn để vừa chặn tốc độ quảng cáo vừa đọc lại tốc độ video ngay khi thoát quảng cáo trong cùng gói `infoDelivery` chưa?
4. Với Fix 02, hướng neo nhóm tạm vào `anchorCueId = cueIds[0]` kèm `groupedCueIds` tùy chọn có điểm mù nào khi mở lại tập cũ vốn đã có bản ghi `dictation` ở `cue-2` (nằm giữa nhóm) không?

## Codex đối chiếu trên nền 1476110

- Tái hiện mất tiêu điểm khi chỉnh tốc độ bằng bàn phím sau khi đã nhập nháp. Mã cũ trả tiêu điểm về ô gõ vì còn dữ liệu vùng chọn. Bản vá giữ tiêu điểm tại danh sách khi dùng bàn phím và trở về ô gõ khi chọn bằng con trỏ xuất phát từ ô đó. Test kiểm cả hai đường.
- Lỗi tái hiện trước vá. Nhóm liên quan sau vá đạt 15/15 trên Chrome. Build 47 tệp và hồi quy 259/259 trên từng trình duyệt Chrome, Edge. Số đo video thật phía trên do Anti thực hiện trên 1476110, dùng lại cho đường đổi tốc độ và dừng đoạn. Bản vá mới chỉ đổi xử lý tiêu điểm.
- Nếu rà thêm, kiểm luồng Tab, chọn bằng phím mũi tên và chọn bằng chuột khi đang gõ. Phần menu tốc độ gốc trong toàn màn hình thật vẫn cần thử mắt.
- Với Fix 02, dùng mẫu có nhãn để thử ghép cục bộ. Ở bản chép lời YouTube, mốc cuối dòng trước thường chính là mốc đầu dòng sau nên khoảng trống tính từ hai mốc đó không đại diện cho khoảng lặng. Giữ nguyên chữ lặp khi chưa đối chiếu âm thanh.

## Đối chiếu phản hồi Claude về 9a86979

- Lỗi Esc tái hiện trong Chrome có giao diện. Hộp tốc độ gốc đóng mà không gửi `change` hay `keydown` vào DOM. Nhánh theo dõi `:open` chỉ chạy khi mở hộp bằng chuột từ ô gõ. Nếu danh sách đóng mà tiêu điểm vẫn ở hộp chọn, Elis trả đúng vùng chọn về bài. Chuyển sang phần tử khác sẽ hủy thao tác trả tiêu điểm.
- Đã thử Chrome và Edge có giao diện với fixture Elis. Esc trong cửa sổ thường, Esc toàn màn hình và Enter chọn lại tốc độ hiện tại trong toàn màn hình đều trả đúng vùng chọn. Gõ số `2` vào bài mà không phát lệnh đổi tốc độ. Trạng thái toàn màn hình được giữ nguyên khi đóng hộp chọn.
- CSS `[hidden]` áp dụng được cho SVG. Bổ sung kiểm kiểu hiển thị thực của cả hai biểu tượng. Nút dùng nhãn hành động theo trạng thái, bỏ `aria-pressed` dư.
- Kiểm đường thử lại cùng ID qua iframe riêng tư. `openVideo` luôn reset playback và tốc độ trước khi khởi tạo iframe mới. Sau khi trình phát mới xác nhận, cả hai ô tốc độ dùng dữ liệu mới.
- Lệnh trùng mức đang chờ được bỏ qua. Ca kiểm thử xác nhận phản hồi muộn sau hết hạn vẫn cập nhật tốc độ. Các phím liên tiếp dựa trên mức đã xác nhận.
- Fix 02 sẽ cần ánh xạ vị trí từ cue thành viên. Nháp và lịch ôn cũ theo cue cần giữ đáp án gốc. Phần này mới ở bước thiết kế.
- Bản cuối đạt 15/15 ca liên quan, build 47 tệp, hồi quy 259/259 Chrome và 259/259 Edge. Mục 9.67 lưu kết quả kiểm trên cửa sổ thật và phần còn thiếu.

## 5. Diff đầy đủ mã sản phẩm và kiểm thử so với `445276e`

```diff
diff --git a/public/study.css b/public/study.css
index 22f7f7b..ecc88c8 100644
--- a/public/study.css
+++ b/public/study.css
@@ -115,8 +115,32 @@ summary:focus-visible { outline: 3px solid var(--focus); outline-offset: 2px; }
   z-index: 4;
   inset: 8px 8px auto auto;
   display: flex;
+  align-items: center;
   gap: 6px;
 }
+.frame-icon-button {
+  display: inline-flex;
+  align-items: center;
+  justify-content: center;
+  width: 36px;
+  height: 36px;
+  min-width: 36px;
+  min-height: 36px;
+  padding: 0;
+  border: 1px solid rgb(255 255 255 / 35%);
+  border-radius: 8px;
+  background: rgb(15 23 42 / 78%);
+  color: #F8FAFC;
+  box-shadow: 0 2px 8px rgb(0 0 0 / 35%);
+}
+.frame-icon-button:hover:not(:disabled) {
+  background: rgb(15 23 42 / 92%);
+  border-color: rgb(255 255 255 / 65%);
+}
+.frame-icon-button:focus-visible {
+  outline: 2px solid var(--focus);
+  outline-offset: 2px;
+}
 #learning-fullscreen:disabled { visibility: hidden; }
 .video-card { display: flex; flex-direction: column; }
 #video-controls { display: grid; gap: 8px; margin-top: 8px; }
@@ -203,7 +227,6 @@ summary:focus-visible { outline: 3px solid var(--focus); outline-offset: 2px; }
   justify-content: space-between;
   gap: 8px;
 }
-#learning-return-watch { min-height: 36px; padding: 4px 10px; font-size: .84rem; }
 #learning-drawer {
   position: absolute;
   z-index: 2;
@@ -239,12 +262,46 @@ summary:focus-visible { outline: 3px solid var(--focus); outline-offset: 2px; }
 #learning-sidebar .tool-form { gap: 8px; }
 .learning-transport {
   display: grid;
-  grid-template-columns: auto minmax(0, 1fr);
+  grid-template-columns: auto minmax(0, 1fr) auto;
   align-items: center;
-  gap: 12px;
+  gap: 6px;
+  min-width: 0;
+}
+.learning-timeline { display: grid; gap: 4px; min-width: 0; }
+.speed-select {
+  width: auto;
+  min-width: 54px;
+  max-width: 82px;
+  min-height: 38px;
+  padding: 4px 5px;
+  border: 1px solid var(--card-border);
+  border-radius: 8px;
+  background: var(--background-primary);
+  color: var(--text-primary);
+  font: inherit;
+  font-size: .84rem;
+  font-variant-numeric: tabular-nums;
+  cursor: pointer;
+}
+.learning-speed {
+  min-width: 52px;
+  padding: 4px;
+  font-size: .82rem;
+}
+.watch-button.speed-select {
+  min-width: 64px;
+  min-height: 44px;
+  padding: 6px 8px;
+  font-size: .9rem;
+}
+.speed-select:disabled {
+  opacity: .62;
+  cursor: default;
+}
+.speed-select[aria-busy="true"] {
+  border-color: var(--focus);
 }
-.learning-timeline { display: grid; gap: 4px; }
-#learning-replay { min-width: 52px; min-height: 52px; border-radius: 12px; }
+#learning-replay { min-width: 44px; min-height: 44px; border-radius: 10px; }
 .learning-input-footer { display: flex; justify-content: space-between; font-size: .78rem; }
 .learning-input-footer:not(:has(> :not([hidden]))) { display: none; }
 #learning-enter-hint { margin-inline-start: auto; }
@@ -282,6 +339,7 @@ summary:focus-visible { outline: 3px solid var(--focus); outline-offset: 2px; }
 }
 #learning-next[data-action="finish"] .learning-icon { display: none; }
 #learning-position { margin-inline-start: auto; font-size: .84rem; }
+#learning-clock { font-size: .8rem; }
 #learning-position, #learning-clock { font-variant-numeric: tabular-nums; white-space: nowrap; }
 #learning-progress { width: 100%; accent-color: var(--focus); }
 .visually-hidden { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
diff --git a/public/study.html b/public/study.html
index 08ad892..2e2a9f2 100644
--- a/public/study.html
+++ b/public/study.html
@@ -139,7 +139,20 @@
           <div id="player-embed" hidden></div>
           <div class="learning-frame-actions">
             <button id="fullscreen-controls-toggle" type="button" aria-expanded="false" aria-controls="video-controls" hidden>Tùy chọn học</button>
-            <button id="learning-fullscreen" type="button" disabled>Toàn màn hình học</button>
+            <button id="learning-fullscreen" class="frame-icon-button" type="button" disabled aria-label="Toàn màn hình học" title="Toàn màn hình học" data-fullscreen-state="off">
+              <svg class="ui-icon icon-fullscreen-enter" viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
+                <path d="M3.5 7.5V3.5h4"/>
+                <path d="M12.5 3.5h4v4"/>
+                <path d="M16.5 12.5v4h-4"/>
+                <path d="M7.5 16.5h-4v-4"/>
+              </svg>
+              <svg class="ui-icon icon-fullscreen-exit" viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" hidden>
+                <path d="M7.5 3.5v4h-4"/>
+                <path d="M12.5 3.5v4h4"/>
+                <path d="M16.5 12.5h-4v4"/>
+                <path d="M3.5 12.5h4v4"/>
+              </svg>
+            </button>
           </div>
           <p id="learning-caption" tabindex="-1" hidden></p>
           <div id="learning-drawer" hidden>
@@ -151,7 +164,6 @@
                 aria-valuemin="240" aria-valuemax="480" aria-valuenow="320"></div>
               <div class="learning-sidebar-header">
                 <h2 id="learning-heading">Nghe chép</h2>
-                <button id="learning-return-watch" type="button" hidden>Quay lại xem</button>
               </div>
               <div class="tool-form">
                 <div id="review-banner" class="review-banner" hidden>
@@ -207,6 +219,9 @@
                     <span id="learning-clock">0:00 / 0:00</span>
                     <progress id="learning-progress" value="0" aria-label="Tiến độ phát đoạn"></progress>
                   </div>
+                  <select id="learning-speed" class="speed-select learning-speed" aria-label="Tốc độ phát video" title="Chờ trình phát xác nhận tốc độ" disabled>
+                    <option value="1">1×</option>
+                  </select>
                 </div>
                 <p id="learning-source" class="cue-text"></p>
                 <label id="learning-input-label" class="visually-hidden" for="learning-draft">Bản dịch của bạn</label>
@@ -300,6 +315,9 @@
               </svg>
               <span>Song ngữ</span>
             </button>
+            <select id="watch-speed" class="watch-button speed-select" aria-label="Tốc độ phát video" title="Chờ trình phát xác nhận tốc độ" disabled>
+              <option value="1">1×</option>
+            </select>
           </div>
           <div class="watch-bar-group">
             <button id="note-quick-save" class="watch-button" type="button" disabled aria-label="Ghi dấu câu đang phát vào Sổ Note" title="Ghi dấu câu đang phát vào Sổ Note">📌 Note</button>
diff --git a/src/study.js b/src/study.js
index 07f5a6c..cc72f4d 100644
--- a/src/study.js
+++ b/src/study.js
@@ -221,7 +221,13 @@ function renderTransport() {
 function syncLearningFullscreen() {
   const active = document.fullscreenElement === studyWorkspace;
   const label = active ? 'Thoát toàn màn hình' : 'Toàn màn hình học';
-  if (learningFullscreen.textContent !== label) learningFullscreen.textContent = label;
+  learningFullscreen.dataset.fullscreenState = active ? 'on' : 'off';
+  learningFullscreen.setAttribute('aria-label', label);
+  learningFullscreen.title = label;
+  const enterIcon = learningFullscreen.querySelector('.icon-fullscreen-enter');
+  const exitIcon = learningFullscreen.querySelector('.icon-fullscreen-exit');
+  if (enterIcon instanceof SVGElement) enterIcon.toggleAttribute('hidden', active);
+  if (exitIcon instanceof SVGElement) exitIcon.toggleAttribute('hidden', !active);
   learningFullscreen.disabled = !active && (!document.fullscreenEnabled || !player.ready);
   if (fullscreenControlsToggle.hidden === active) {
     fullscreenControlsToggle.hidden = !active;
@@ -256,6 +262,8 @@ learningFullscreen.addEventListener('click', async () => {
     else await studyWorkspace.requestFullscreen();
   } catch {
     showInlineError('learning-fullscreen-error', 'Trình duyệt chưa cho chuyển chế độ toàn màn hình.');
+  } finally {
+    syncLearningFullscreen();
   }
 });
 studyWorkspace.addEventListener('keydown', (event) => {
@@ -1427,7 +1435,9 @@ function onPlayerEvent(event) {
       void savePlayerTitle(event.videoId, event.videoTitle);
     }
   }
-  const matchesVideo = !reportedAnotherVideo && (event.type !== 'telemetry' || event.videoId === requestedVideoId);
+  const matchesVideo = !reportedAnotherVideo
+    && (event.type !== 'telemetry' || event.videoId === requestedVideoId)
+    && (event.type !== 'playbackRate' || !event.videoId || event.videoId === requestedVideoId);
   const videoConfirmed = !reportedAnotherVideo && (
     event.type === 'telemetry'
       ? event.videoId === requestedVideoId
diff --git a/src/study/learning.js b/src/study/learning.js
index 27e914a..9c55865 100644
--- a/src/study/learning.js
+++ b/src/study/learning.js
@@ -33,6 +33,11 @@ import {

 const DICTATION_YT_LEAD_PAD_MS = 300;
 const DICTATION_YT_TAIL_PAD_MS = 500;
+const SPEED_CONFIRM_TIMEOUT_MS = 2500;
+
+function formatPlaybackRate(rate) {
+  return `${Number(rate)}×`;
+}

 /** The most recently started active cue wins if source cues overlap. */
 export function cueAt(cues, currentMs) {
@@ -70,7 +75,11 @@ function clockTime(milliseconds) {
   return formatTime(milliseconds).split('.')[0].replace(/^00:0?/u, '');
 }

-export function createLearningView({ document, player, saveProgress, selectEpisode, noteStore, viewlog, gemini, seekTimeoutMs = SEEK_CONFIRM_TIMEOUT_MS }) {
+export function createLearningView({
+  document, player, saveProgress, selectEpisode, noteStore, viewlog, gemini,
+  seekTimeoutMs = SEEK_CONFIRM_TIMEOUT_MS,
+  speedTimeoutMs = SPEED_CONFIRM_TIMEOUT_MS,
+}) {
   const byId = id => document.getElementById(id);
   const modes = byId('learning-modes');
   const workspace = modes.closest('.workspace');
@@ -84,6 +93,7 @@ export function createLearningView({ document, player, saveProgress, selectEpiso
   const seekBackButton = byId('seek-back');
   const seekForwardButton = byId('seek-forward');
   const bilingualButton = byId('toggle-bilingual');
+  const watchSpeedSelect = /** @type {HTMLSelectElement | null} */ (byId('watch-speed'));
   const practiceHereButton = byId('practice-here');
   const savePositionButton = byId('save-position');
   const restorePositionButton = byId('restore-position');
@@ -165,7 +175,7 @@ export function createLearningView({ document, player, saveProgress, selectEpiso
   const notesPracticeFallbackText = byId('notes-practice-fallback-text');
   const drawer = createPracticeDrawer(document);
   const sidebarHeading = byId('learning-heading');
-  const returnWatchButton = byId('learning-return-watch');
+  const learningSpeedSelect = /** @type {HTMLSelectElement | null} */ (byId('learning-speed'));
   const reviewBanner = byId('review-banner');
   const reviewQueueStatus = byId('review-queue-status');
   const reviewItemMeta = byId('review-item-meta');
@@ -321,6 +331,15 @@ export function createLearningView({ document, player, saveProgress, selectEpiso
   let seekOriginMs = null;
   let seekTargetMs = null;
   let seekTimer = null;
+  /** @type {number | null} */
+  let confirmedRate = null;
+  /** @type {number[]} */
+  let availableRates = [];
+  /** @type {number | null} */
+  let pendingRate = null;
+  let pendingRateTimer = null;
+  let draftSelectionForSpeedPointer = null;
+  const speedSelects = [watchSpeedSelect, learningSpeedSelect].filter(Boolean);
   /** @type {'next' | 'finish' | null} */
   let pendingConfirmAction = null;
   let spokenCues = [];
@@ -1864,6 +1883,134 @@ export function createLearningView({ document, player, saveProgress, selectEpiso
     });
   }

+  function clearPendingSpeed() {
+    document.defaultView.clearTimeout(pendingRateTimer);
+    pendingRateTimer = null;
+    pendingRate = null;
+  }
+
+  function resetSpeedState() {
+    clearPendingSpeed();
+    confirmedRate = null;
+    availableRates = [];
+    renderSpeedControls();
+  }
+
+  function renderSpeedControls() {
+    const isAd = player.isAd === true;
+    const ready = Boolean(player.ready && !isAd && confirmedRate !== null);
+    const rates = availableRates.length
+      ? availableRates
+      : (confirmedRate !== null ? [confirmedRate] : [1]);
+    const optionsKey = rates.join(',');
+    const canChange = ready && rates.length > 1;
+    const isPending = canChange && pendingRate !== null;
+    const valueText = confirmedRate !== null ? String(confirmedRate) : '1';
+    const title = isAd
+      ? 'Không đổi tốc độ trong lúc phát quảng cáo'
+      : (!player.ready || confirmedRate === null)
+        ? 'Chờ trình phát xác nhận tốc độ'
+        : rates.length <= 1
+          ? `Video này chỉ hỗ trợ tốc độ ${formatPlaybackRate(rates[0])}`
+          : isPending
+            ? `Đang chờ trình phát đổi sang ${formatPlaybackRate(pendingRate)}…`
+            : `Tốc độ phát: ${formatPlaybackRate(confirmedRate)}`;
+    const ariaLabel = confirmedRate !== null
+      ? `Tốc độ phát video (${formatPlaybackRate(confirmedRate)})`
+      : 'Tốc độ phát video';
+
+    for (const select of speedSelects) {
+      if (select.dataset.ratesKey !== optionsKey) {
+        select.replaceChildren(...rates.map(rate => new Option(formatPlaybackRate(rate), String(rate))));
+        select.dataset.ratesKey = optionsKey;
+      }
+      if (select.value !== valueText) select.value = valueText;
+      select.disabled = !canChange;
+      select.setAttribute('aria-busy', String(isPending));
+      select.setAttribute('aria-label', ariaLabel);
+      select.title = title;
+      if (isPending) select.dataset.pendingRate = String(pendingRate);
+      else delete select.dataset.pendingRate;
+    }
+  }
+
+  function syncSpeedFromPlayer(event) {
+    if (event?.isAd === true || player.isAd === true) {
+      clearPendingSpeed();
+      renderSpeedControls();
+      return;
+    }
+    const incomingRates = Array.isArray(event?.availablePlaybackRates) && event.availablePlaybackRates.length
+      ? event.availablePlaybackRates
+      : (Array.isArray(player.availablePlaybackRates) && player.availablePlaybackRates.length ? player.availablePlaybackRates : null);
+    if (incomingRates) {
+      const merged = new Set(incomingRates.filter(r => typeof r === 'number' && Number.isFinite(r) && r > 0));
+      if (confirmedRate !== null && !pendingRate && event?.playbackRate === undefined) merged.add(confirmedRate);
+      availableRates = [...merged].sort((a, b) => a - b);
+    }
+
+    const incomingRate = typeof event?.playbackRate === 'number' && Number.isFinite(event.playbackRate)
+      ? event.playbackRate
+      : (event?.type === 'ready' && typeof player.playbackRate === 'number' ? player.playbackRate : null);
+
+    if (incomingRate !== null) {
+      if (confirmedRate === null) {
+        confirmedRate = incomingRate;
+        clearPendingSpeed();
+      } else if (pendingRate !== null) {
+        // Explicit onPlaybackRateChange or any real change resolves pending; stale telemetry repeating old rate keeps waiting.
+        if (event?.type === 'playbackRate' || incomingRate === pendingRate || incomingRate !== confirmedRate) {
+          confirmedRate = incomingRate;
+          clearPendingSpeed();
+        }
+      } else if (incomingRate !== confirmedRate) {
+        confirmedRate = incomingRate;
+      }
+      if (!availableRates.includes(confirmedRate)) {
+        availableRates = [...new Set([...availableRates, confirmedRate])].sort((a, b) => a - b);
+      }
+    }
+    renderSpeedControls();
+  }
+
+  function requestPlaybackRate(requestedRate, sourceSelect) {
+    if (!Number.isFinite(requestedRate) || confirmedRate === null || !player.ready || player.isAd === true) {
+      renderSpeedControls();
+      return false;
+    }
+    if (availableRates.length <= 1 || !availableRates.includes(requestedRate)) {
+      renderSpeedControls();
+      return false;
+    }
+    if (requestedRate === pendingRate) {
+      renderSpeedControls();
+      return true;
+    }
+    if (requestedRate === confirmedRate) {
+      clearPendingSpeed();
+      renderSpeedControls();
+      return true;
+    }
+    clearPendingSpeed();
+    if (typeof player.setPlaybackRate !== 'function' || !player.setPlaybackRate(requestedRate)) {
+      renderSpeedControls();
+      return false;
+    }
+    pendingRate = requestedRate;
+    pendingRateTimer = document.defaultView.setTimeout(() => {
+      pendingRateTimer = null;
+      if (pendingRate === null) return;
+      pendingRate = null;
+      renderSpeedControls();
+    }, speedTimeoutMs);
+    // Keep displaying the confirmed rate until the player acknowledges the new rate.
+    if (sourceSelect && sourceSelect.value !== String(confirmedRate)) {
+      sourceSelect.value = String(confirmedRate);
+    }
+    renderSpeedControls();
+    return true;
+  }
+
   function clearSeekPending(reason = 'cancelled') {
     finishNoteSeekStatus(reason === 'arrived' ? 'arrived' : 'cancelled');
     document.defaultView.clearTimeout(seekTimer);
@@ -1959,7 +2106,6 @@ export function createLearningView({ document, player, saveProgress, selectEpiso
     modes.hidden = !cues.length;
     drawer.setAvailable(practicing && cues.length > 0);
     sidebarHeading.textContent = reviewing ? 'Ôn tập' : 'Nghe chép';
-    returnWatchButton.hidden = !practicing || !cues.length;
     source.hidden = true;
     source.textContent = '';
     inputLabel.textContent = 'Lời thoại tiếng Anh';
@@ -2217,6 +2363,7 @@ export function createLearningView({ document, player, saveProgress, selectEpiso
       cancelPlayback('video-change');
       navigationPausePending = false;
       clearSeekPending();
+      resetSpeedState();
       currentMs = null;
       renderedTime = undefined;
       playing = null;
@@ -2627,7 +2774,46 @@ export function createLearningView({ document, player, saveProgress, selectEpiso
     }
   });
   practiceHereButton.addEventListener('click', practiceHere);
-  returnWatchButton.addEventListener('click', () => returnToWatch(selected));
+  function restoreDraftAfterSpeed() {
+    const selection = draftSelectionForSpeedPointer;
+    draftSelectionForSpeedPointer = null;
+    if (!selection || document.activeElement !== learningSpeedSelect
+      || !practicesCue() || dictationInputWrap?.hidden || input.disabled) return;
+    input.focus({ preventScroll: true });
+    input.setSelectionRange(selection.start, selection.end, selection.direction);
+  }
+  learningSpeedSelect?.addEventListener('pointerdown', () => {
+    draftSelectionForSpeedPointer = document.activeElement === input
+      ? { start: input.selectionStart, end: input.selectionEnd, direction: input.selectionDirection ?? 'none' }
+      : null;
+  });
+  learningSpeedSelect?.addEventListener('click', () => {
+    const selection = draftSelectionForSpeedPointer;
+    const win = document.defaultView;
+    if (!selection || !win.CSS.supports('selector(:open)') || !learningSpeedSelect.matches(':open')) return;
+    // Dismissing the browser picker without a change does not dispatch a close event.
+    function checkPicker() {
+      if (draftSelectionForSpeedPointer !== selection) return;
+      if (learningSpeedSelect.matches(':open')) win.requestAnimationFrame(checkPicker);
+      else restoreDraftAfterSpeed();
+    }
+    win.requestAnimationFrame(checkPicker);
+  });
+  learningSpeedSelect?.addEventListener('blur', () => {
+    draftSelectionForSpeedPointer = null;
+  });
+  for (const speedSelect of speedSelects) {
+    speedSelect.addEventListener('keydown', (event) => {
+      if (speedSelect === learningSpeedSelect) draftSelectionForSpeedPointer = null;
+      if (event.key === 'Enter') event.stopPropagation();
+    });
+    speedSelect.addEventListener('change', () => {
+      viewlog?.recordInteraction();
+      const requested = Number(speedSelect.value);
+      requestPlaybackRate(requested, speedSelect);
+      if (speedSelect === learningSpeedSelect) restoreDraftAfterSpeed();
+    });
+  }
   savePositionButton?.addEventListener('click', saveCurrentPosition);
   sidebarSavePositionButton?.addEventListener('click', saveCurrentPosition);
   restorePositionButton?.addEventListener('click', () => { void restoreSavedPosition(); });
@@ -3077,6 +3263,7 @@ export function createLearningView({ document, player, saveProgress, selectEpiso
     closeConfirm();
     clearSeekPending();
     cancelPlayback('reset');
+    resetSpeedState();
     lastPlayerState = null;
     navigationPausePending = false;
     replayButton.disabled = true;
@@ -3100,6 +3287,9 @@ export function createLearningView({ document, player, saveProgress, selectEpiso
     }
     canShowVideo = player.ready;
     replayButton.disabled = !player.ready || player.isAd === true || !selected;
+    if (event.type === 'ready' || event.type === 'telemetry' || event.type === 'playbackRate') {
+      syncSpeedFromPlayer(event);
+    }
     if (pendingNoteSeek && player.ready && player.isAd !== true) {
       void finishPendingNoteSeek();
     }
diff --git a/src/video/player.js b/src/video/player.js
index 7a96be0..9a23a5f 100644
--- a/src/video/player.js
+++ b/src/video/player.js
@@ -14,9 +14,12 @@ let nextWidgetId = 0;
 /**
  * @typedef {{type: 'ready'} | {type: 'autoplayBlocked'}
  *  | {type: 'state', playerState: number, currentTime: number | null, isAd: boolean | null}
+ *  | {type: 'playbackRate', playbackRate: number, availablePlaybackRates: number[] | null,
+ *     videoId: string | null, isAd: boolean | null}
  *  | {type: 'error', code: number | null, reason: 'youtube' | 'handshake-timeout' | 'playability', detail?: string}
  *  | {type: 'telemetry', currentTime: number | null, duration: number | null,
- *     playerState: number | null, videoId: string | null, videoTitle?: string, isAd: boolean | null}} PlayerEvent
+ *     playerState: number | null, playbackRate: number | null, availablePlaybackRates: number[] | null,
+ *     videoId: string | null, videoTitle?: string, isAd: boolean | null}} PlayerEvent
  */

 /** @param {unknown} value @returns {Record<string, unknown> | null} */
@@ -41,6 +44,25 @@ function asErrorCode(value) {
   return typeof code === 'number' && Number.isSafeInteger(code) && code > 0 ? code : null;
 }

+/** @param {unknown} value */
+function asPlaybackRate(value) {
+  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0.1 || value > 4) return null;
+  return Number(value.toFixed(4));
+}
+
+/** @param {unknown} value @returns {number[] | null} */
+function asPlaybackRates(value) {
+  if (!Array.isArray(value)) return null;
+  /** @type {Set<number>} */
+  const unique = new Set();
+  for (const item of value) {
+    const rate = asPlaybackRate(item);
+    if (rate !== null) unique.add(rate);
+  }
+  if (!unique.size) return null;
+  return [...unique].sort((a, b) => a - b);
+}
+
 /** @param {unknown} data */
 function unpackMessage(data) {
   if (typeof data !== 'string') return asRecord(data);
@@ -68,6 +90,10 @@ export class YouTubePlayer {
   #duration = null;
   /** @type {number | null} */
   #playerState = null;
+  /** @type {number | null} */
+  #playbackRate = null;
+  /** @type {number[] | null} */
+  #availablePlaybackRates = null;
   /** @type {string | null} */
   #videoId = null;
   /** @type {boolean | null} */
@@ -83,6 +109,8 @@ export class YouTubePlayer {
   get currentTime() { return this.#currentTime; }
   get duration() { return this.#duration; }
   get playerState() { return this.#playerState; }
+  get playbackRate() { return this.#playbackRate; }
+  get availablePlaybackRates() { return this.#availablePlaybackRates ? [...this.#availablePlaybackRates] : null; }
   get isAd() { return this.#isAd; }

   /** @param {string} videoId @param {{privacyEnhanced?: boolean}} [options] */
@@ -132,6 +160,8 @@ export class YouTubePlayer {
     this.#currentTime = null;
     this.#duration = null;
     this.#playerState = null;
+    this.#playbackRate = null;
+    this.#availablePlaybackRates = null;
     this.#videoId = null;
     this.#isAd = null;
   }
@@ -160,6 +190,14 @@ export class YouTubePlayer {
     return this.#ready && this.#sendCommand('setOption', ['captions', 'track', {}]);
   }

+  /** @param {number} rate */
+  setPlaybackRate(rate) {
+    const valid = asPlaybackRate(rate);
+    if (!this.#ready || this.#isAd === true || valid === null) return false;
+    if (this.#availablePlaybackRates && !this.#availablePlaybackRates.includes(valid)) return false;
+    return this.#sendCommand('setPlaybackRate', [valid]);
+  }
+
   #stopHandshake() {
     if (this.#handshake === null) return;
     window.clearInterval(this.#handshake);
@@ -201,7 +239,7 @@ export class YouTubePlayer {
         if (this.#ready) return;
         this.#ready = true;
         this.#stopHandshake();
-        for (const name of ['onStateChange', 'onError', 'onAutoplayBlocked']) {
+        for (const name of ['onStateChange', 'onPlaybackRateChange', 'onError', 'onAutoplayBlocked']) {
           this.#sendCommand('addEventListener', [name]);
         }
         this.onEvent({ type: 'ready' });
@@ -217,6 +255,19 @@ export class YouTubePlayer {
         this.onEvent({ type: 'state', playerState, currentTime: this.#currentTime, isAd: this.#isAd });
         break;
       }
+      case 'onPlaybackRateChange': {
+        const playbackRate = asPlaybackRate(message.info);
+        if (playbackRate === null) return;
+        if (!this.#isAd) this.#playbackRate = playbackRate;
+        this.onEvent({
+          type: 'playbackRate',
+          playbackRate,
+          availablePlaybackRates: this.#availablePlaybackRates ? [...this.#availablePlaybackRates] : null,
+          videoId: this.#videoId,
+          isAd: this.#isAd,
+        });
+        break;
+      }
       case 'onAutoplayBlocked':
         this.onEvent({ type: 'autoplayBlocked' });
         break;
@@ -261,9 +312,15 @@ export class YouTubePlayer {
     if (currentTime !== null) this.#currentTime = currentTime;
     const duration = this.#isAd ? null : asTime(info.duration);
     if (duration !== null && duration > 0) this.#duration = duration;
+    const playbackRate = this.#isAd ? null : asPlaybackRate(info.playbackRate);
+    if (playbackRate !== null) this.#playbackRate = playbackRate;
+    const availablePlaybackRates = this.#isAd ? null : asPlaybackRates(info.availablePlaybackRates);
+    if (availablePlaybackRates !== null) this.#availablePlaybackRates = availablePlaybackRates;

     this.onEvent({
       type: 'telemetry', currentTime, duration: this.#duration, playerState: this.#playerState,
+      playbackRate: this.#playbackRate,
+      availablePlaybackRates: this.#availablePlaybackRates ? [...this.#availablePlaybackRates] : null,
       videoId: this.#videoId, isAd: this.#isAd, ...(videoTitle ? { videoTitle } : {}),
     });
   }
diff --git a/tests/m0_cases.js b/tests/m0_cases.js
index 4da63f3..eae4e6e 100644
--- a/tests/m0_cases.js
+++ b/tests/m0_cases.js
@@ -1576,6 +1576,63 @@ test('Bridge: state events carry the current ad flag and keep cached content tim
   });
 });

+test('Bridge: synchronizes playback rates two-way, validates commands, ignores ads and resets on video switch', () => {
+  return withPlayer(({ player, outbound, receive, events, load }) => {
+    player.open(VIDEO_ID);
+    load();
+    equal(player.playbackRate, null);
+    equal(player.availablePlaybackRates, null);
+    // Cannot set rate before player is ready.
+    equal(player.setPlaybackRate(0.75), false);
+
+    receive({ event: 'onReady', id: outbound[0].id, channel: 'widget' });
+    equal(outbound.some(c => c.func === 'addEventListener' && c.args?.[0] === 'onPlaybackRateChange'), true);
+
+    receive({
+      event: 'initialDelivery',
+      id: outbound[0].id,
+      channel: 'widget',
+      info: {
+        videoData: { video_id: VIDEO_ID },
+        playbackRate: 1,
+        availablePlaybackRates: [2, 0.5, 1, 0.75, 1.5, 0.25, 1.25, 1.75, 'bad', 1],
+      },
+    });
+    equal(player.playbackRate, 1);
+    sequence(player.availablePlaybackRates, [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2]);
+
+    // Unsupported rate is rejected; valid rate sends ONLY setPlaybackRate without optimistic mutation or play/pause.
+    equal(player.setPlaybackRate(1.1), false);
+    const beforeSet = outbound.length;
+    equal(player.setPlaybackRate(0.75), true);
+    sequence(outbound.slice(beforeSet).map(c => [c.func, c.args]), [['setPlaybackRate', [0.75]]]);
+    equal(player.playbackRate, 1);
+
+    // Wrong origin / widget ID onPlaybackRateChange is ignored; matching event confirms rate.
+    receive({ event: 'onPlaybackRateChange', info: 0.75, id: outbound[0].id }, PRIVACY_ORIGIN);
+    receive({ event: 'onPlaybackRateChange', info: 0.75, id: outbound[0].id + 1 });
+    equal(player.playbackRate, 1);
+    receive({ event: 'onPlaybackRateChange', info: 0.75, id: outbound[0].id, channel: 'widget' });
+    equal(player.playbackRate, 0.75);
+    equal(events.at(-1).type, 'playbackRate');
+    equal(events.at(-1).playbackRate, 0.75);
+
+    // Ad blocks setPlaybackRate and does not overwrite confirmed content speed or available rates.
+    receive({ event: 'infoDelivery', info: { isAdPlaying: true, playbackRate: 2, availablePlaybackRates: [1] } });
+    equal(player.isAd, true);
+    equal(player.playbackRate, 0.75);
+    sequence(player.availablePlaybackRates, [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2]);
+    equal(player.setPlaybackRate(1), false);
+    receive({ event: 'onPlaybackRateChange', info: 2 });
+    equal(player.playbackRate, 0.75);
+
+    // Opening a new video resets playback rate state completely.
+    player.open(OTHER_VIDEO_ID);
+    equal(player.playbackRate, null);
+    equal(player.availablePlaybackRates, null);
+  });
+});
+
 test('Study: has no video-form and shows "Mở popup Elis để nạp video" when empty', async () => {
   await withFixturePage('/study.html', (study) => {
     const doc = study.document;
diff --git a/tests/m1_dot2_cases.js b/tests/m1_dot2_cases.js
index 0f96414..b15b57e 100644
--- a/tests/m1_dot2_cases.js
+++ b/tests/m1_dot2_cases.js
@@ -300,10 +300,46 @@ test('Study corrections: switching watch and dictation in fullscreen keeps capti
       byId('learning-draft').value = 'Câu đang làm';
       expect(active?.contains(byId('learning-caption')) && active.contains(byId('learning-sidebar')) && active.contains(byId('watch-bar')),
         'Fullscreen must contain the whole study area');
-      equal([button.textContent, byId('learning-sidebar').hidden], ['Thoát toàn màn hình', false]);
+      const enterIcon = button.querySelector('.icon-fullscreen-enter');
+      const exitIcon = button.querySelector('.icon-fullscreen-exit');
+      equal([
+        button.getAttribute('aria-label'),
+        button.title,
+        button.hasAttribute('aria-pressed'),
+        button.dataset.fullscreenState,
+        enterIcon?.hasAttribute('hidden'),
+        exitIcon?.hasAttribute('hidden'),
+        page.getComputedStyle(enterIcon).display === 'none',
+        page.getComputedStyle(exitIcon).display === 'none',
+        byId('learning-sidebar').hidden,
+      ], ['Thoát toàn màn hình', 'Thoát toàn màn hình', false, 'on', true, false, true, false, false]);
       byId('learning-draft').dispatchEvent(new page.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
-      equal([doc.fullscreenElement, button.textContent, byId('learning-draft').value], [null, 'Toàn màn hình học', 'Câu đang làm']);
+      equal([
+        doc.fullscreenElement,
+        button.getAttribute('aria-label'),
+        button.title,
+        button.hasAttribute('aria-pressed'),
+        button.dataset.fullscreenState,
+        enterIcon?.hasAttribute('hidden'),
+        exitIcon?.hasAttribute('hidden'),
+        page.getComputedStyle(enterIcon).display === 'none',
+        page.getComputedStyle(exitIcon).display === 'none',
+        byId('learning-draft').value,
+      ], [null, 'Toàn màn hình học', 'Toàn màn hình học', false, 'off', false, true, false, true, 'Câu đang làm']);
       equal([controlsToggle.hidden, controls.hidden], [true, false]);
+
+      // Rejected fullscreen request shows error and keeps icon/accessibility state synchronized.
+      const originalRequest = workspace.requestFullscreen;
+      workspace.requestFullscreen = async () => { throw new Error('blocked'); };
+      button.click();
+      await waitFor(doc, () => !byId('learning-fullscreen-error').hidden);
+      equal([
+        button.getAttribute('aria-label'),
+        button.dataset.fullscreenState,
+        enterIcon?.hasAttribute('hidden'),
+        exitIcon?.hasAttribute('hidden'),
+      ], ['Toàn màn hình học', 'off', false, true]);
+      workspace.requestFullscreen = originalRequest;
       time(8.5);
       button.click();
       controlsToggle.click();
diff --git a/tests/m2a_cases.js b/tests/m2a_cases.js
index 741a55f..5daa806 100644
--- a/tests/m2a_cases.js
+++ b/tests/m2a_cases.js
@@ -82,10 +82,10 @@ function withStudy(callback, transcriptOptions) {
     };
     const open = (action, options = { width: 1100 }, videoId = VIDEO_A) =>
       withFixturePage(`/study-fixture.html?v=${videoId}&source=popup`, action, options);
-    function emitPlayer(page, data) {
+    function emitPlayer(page, data, origin = 'https://www.youtube.com') {
       const event = new page.Event('message');
       Object.defineProperties(event, {
-        origin: { value: 'https://www.youtube.com' },
+        origin: { value: origin },
         source: { value: page.document.querySelector('#player-embed').firstElementChild.contentWindow },
         data: { value: JSON.stringify(data) },
       });
@@ -269,9 +269,10 @@ test('Đợt 2a.3: Luyện đoạn này opens cue 42 while Tiếp tục keeps cu
       byId('learning-replay').click();
       equal(input.value, 'Cue number 42');

-      // Returning to Xem hiểu resumes from end of cue 42 (85.5s), NOT jumping back to cue 5.
+      // Returning to Xem hiểu via mode-understand resumes from end of cue 42 (85.5s), NOT jumping back to cue 5.
+      equal(byId('learning-return-watch'), null);
       const beforeReturn = commands.length;
-      byId('learning-return-watch').click();
+      byId('mode-understand').click();
       equal([byId('mode-understand').getAttribute('aria-pressed'), byId('learning-drawer').hidden], ['true', true]);
       const returnSeek = commands.slice(beforeReturn).find(c => c.func === 'seekTo');
       equal(returnSeek?.args, [85.5, true]);
@@ -409,8 +410,8 @@ test('Đợt 2a vá: forward seek waits for destination, does not mark watched o
       byId('practice-here').click();
       equal(byId('learning-position').textContent, '4 / 4');

-      // Return to watch and verify forward seek past episode end (9.5s) does NOT mark watch task done.
-      byId('learning-return-watch').click();
+      // Return to watch via mode-understand and verify forward seek past episode end (9.5s) does NOT mark watch task done.
+      byId('mode-understand').click();
       time(9.5);
       time(4.6);
       equal(byId('mode-understand').dataset.taskState, 'active');
@@ -850,3 +851,274 @@ test('Fix 01: Nghe chép phụ đề YouTube ước tính nới đệm -300ms/+5
     equal(events.filter(e => e.func === 'pause').length, pausesBeforeSwitch);
   });
 });
+
+test('Nhiệm vụ 1–3 & bố cục DOM: tốc độ hai chiều, giữ nháp/vùng chọn/focus, Enter không chấm, Fix 01, không lưu DB, bỏ Quay lại xem và đo DOM 1366/360/844 + sidebar 240px', () =>
+  withStudy(async ({ library, open, emitPlayer, commands }) => {
+    await library.upsertVideo(VIDEO_A);
+    const ytSrt = parseSrt([
+      '1\n00:00:02,000 --> 00:00:04,000\nFirst line.',
+      '2\n00:00:10,000 --> 00:00:14,000\nToday I\'m very happy.',
+      '3\n00:00:16,000 --> 00:00:20,000\nFinal line.',
+    ].join('\n\n'));
+    await library.saveVideoSrt(VIDEO_A, ytSrt, { fileName: YOUTUBE_TRANSCRIPT_LABEL });
+    const saved = await library.saveEpisode(VIDEO_A, { title: 'Tập Speed', startCueId: 'cue-1', endCueId: 'cue-3' });
+    await library.saveStudyProgress(VIDEO_A, {
+      mode: 'understand',
+      episodeId: saved.activeEpisodeId,
+      srtVersion: 1,
+      dictationCueId: 'cue-2',
+      reviewUpdate: { cueId: 'cue-2', starred: true },
+    });
+
+    await open(async (page) => {
+      const { document: doc } = page;
+      const byId = id => doc.getElementById(id);
+      const hostFrame = [...document.querySelectorAll('iframe')].find(f => f.contentWindow === page);
+      expect(Boolean(hostFrame), 'Fixture host iframe must exist');
+      await waitFor(doc, () => !byId('watch-bar').hidden && byId('player-embed').firstElementChild);
+      equal(byId('learning-return-watch'), null);
+
+      const watchSpeed = byId('watch-speed');
+      const learningSpeed = byId('learning-speed');
+      expect(Boolean(watchSpeed && learningSpeed), 'Both speed selects must exist');
+      equal([watchSpeed.disabled, learningSpeed.disabled], [true, true]);
+
+      emitPlayer(page, { event: 'onReady' });
+      // Video supporting only 1x keeps speed controls disabled.
+      emitPlayer(page, {
+        event: 'initialDelivery',
+        info: {
+          currentTime: 2.5,
+          duration: 30,
+          playerState: 2,
+          playbackRate: 1,
+          availablePlaybackRates: [1],
+          videoData: { video_id: VIDEO_A },
+        },
+      });
+      equal([watchSpeed.disabled, learningSpeed.disabled, watchSpeed.value, learningSpeed.value], [true, true, '1', '1']);
+
+      // Full rate list arrives -> both selects enable and show exact player options.
+      emitPlayer(page, {
+        event: 'infoDelivery',
+        info: {
+          currentTime: 2.5,
+          duration: 30,
+          playerState: 2,
+          playbackRate: 1,
+          availablePlaybackRates: [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2],
+          videoData: { video_id: VIDEO_A },
+        },
+      });
+      equal([watchSpeed.disabled, learningSpeed.disabled], [false, false]);
+      equal([...watchSpeed.options].map(o => o.textContent), ['0.25×', '0.5×', '0.75×', '1×', '1.25×', '1.5×', '1.75×', '2×']);
+
+      // Request 0.75x while paused -> sends ONLY setPlaybackRate(0.75) (stays paused!), keeps confirmed '1' until player confirms.
+      const beforeRateCmd = commands.length;
+      watchSpeed.value = '0.75';
+      watchSpeed.dispatchEvent(new page.Event('change', { bubbles: true }));
+      const rateCmds = commands.slice(beforeRateCmd);
+      equal(rateCmds.map(c => [c.func, c.args]), [['setPlaybackRate', [0.75]]]);
+      equal([watchSpeed.value, learningSpeed.value, watchSpeed.getAttribute('aria-busy')], ['1', '1', 'true']);
+
+      // Periodic telemetry repeating old rate 1 keeps pending until player confirms 0.75.
+      emitPlayer(page, {
+        event: 'infoDelivery',
+        info: { currentTime: 2.5, duration: 30, playerState: 2, playbackRate: 1, videoData: { video_id: VIDEO_A } },
+      });
+      equal([watchSpeed.value, watchSpeed.getAttribute('aria-busy')], ['1', 'true']);
+
+      // Player confirms 0.75 via onPlaybackRateChange -> BOTH controls sync to 0.75.
+      emitPlayer(page, { event: 'onPlaybackRateChange', info: 0.75 });
+      equal([watchSpeed.value, learningSpeed.value, watchSpeed.getAttribute('aria-busy'), learningSpeed.getAttribute('aria-busy')],
+        ['0.75', '0.75', 'false', 'false']);
+
+      // Changing speed while playing sends ONLY setPlaybackRate (does NOT pause!).
+      emitPlayer(page, { event: 'infoDelivery', info: { currentTime: 3.0, duration: 30, playerState: 1, playbackRate: 0.75, videoData: { video_id: VIDEO_A } } });
+      const beforePlayingRate = commands.length;
+      watchSpeed.value = '1.25';
+      watchSpeed.dispatchEvent(new page.Event('change', { bubbles: true }));
+      equal(commands.slice(beforePlayingRate).map(c => [c.func, c.args]), [['setPlaybackRate', [1.25]]]);
+      emitPlayer(page, { event: 'onPlaybackRateChange', info: 1.25 });
+      equal([watchSpeed.value, learningSpeed.value], ['1.25', '1.25']);
+
+      // Native YouTube menu change to 1.5x syncs both Elis controls without sending commands back.
+      const beforeNative = commands.length;
+      emitPlayer(page, { event: 'onPlaybackRateChange', info: 1.5 });
+      equal([watchSpeed.value, learningSpeed.value, commands.length], ['1.5', '1.5', beforeNative]);
+
+      // Ad disables controls and preserves confirmed 1.5x when ad ends.
+      emitPlayer(page, { event: 'infoDelivery', info: { isAdPlaying: true, playbackRate: 1 } });
+      equal([watchSpeed.disabled, learningSpeed.disabled], [true, true]);
+      emitPlayer(page, { event: 'infoDelivery', info: { isAdPlaying: false, currentTime: 2.6, playerState: 1, videoData: { video_id: VIDEO_A } } });
+      equal([watchSpeed.disabled, learningSpeed.disabled, watchSpeed.value, learningSpeed.value], [false, false, '1.5', '1.5']);
+
+      // Switch to Nghe chép -> keeps 1.5x, drawer opens/closes independently.
+      byId('mode-dictation').click();
+      byId('learning-drawer-toggle').click();
+      equal([byId('learning-sidebar').hidden, learningSpeed.value], [false, '1.5']);
+      byId('learning-drawer-toggle').click();
+      equal([byId('learning-sidebar').hidden, byId('mode-dictation').getAttribute('aria-pressed')], [true, 'true']);
+      byId('learning-drawer-toggle').click();
+      equal(byId('learning-sidebar').hidden, false);
+
+      // Typing & selecting text in draft -> changing speed to 0.5x preserves text, selection, returns focus, and Enter on select does NOT grade!
+      const draft = byId('learning-draft');
+      draft.focus();
+      draft.value = "Today I'm very";
+      draft.dispatchEvent(new page.Event('input', { bubbles: true }));
+      draft.setSelectionRange(6, 9);
+
+      learningSpeed.dispatchEvent(new page.PointerEvent('pointerdown', { bubbles: true }));
+      learningSpeed.focus();
+
+      const beforeDictRate = commands.length;
+      learningSpeed.value = '0.5';
+      learningSpeed.dispatchEvent(new page.Event('change', { bubbles: true }));
+      equal(commands.slice(beforeDictRate).map(c => [c.func, c.args]), [['setPlaybackRate', [0.5]]]);
+      equal([draft.value, doc.activeElement === draft, draft.selectionStart, draft.selectionEnd], ["Today I'm very", true, 6, 9]);
+      emitPlayer(page, { event: 'onPlaybackRateChange', info: 0.5 });
+      equal([watchSpeed.value, learningSpeed.value], ['0.5', '0.5']);
+
+      // The native picker can close without sending change or a DOM key event.
+      const nativeMatches = learningSpeed.matches.bind(learningSpeed);
+      let pickerOpen = false;
+      learningSpeed.matches = selector => selector === ':open' ? pickerOpen : nativeMatches(selector);
+      learningSpeed.dispatchEvent(new page.PointerEvent('pointerdown', { bubbles: true }));
+      learningSpeed.focus();
+      pickerOpen = true;
+      learningSpeed.click();
+      const beforeDismiss = commands.length;
+      pickerOpen = false;
+      await new Promise(resolve => page.requestAnimationFrame(resolve));
+      equal([doc.activeElement === draft, draft.value, draft.selectionStart, draft.selectionEnd, commands.length],
+        [true, "Today I'm very", 6, 9, beforeDismiss]);
+      delete learningSpeed.matches;
+
+      // Keyboard users must stay in the select after changing one step.
+      learningSpeed.focus();
+      learningSpeed.dispatchEvent(new page.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
+      equal(byId('dictation-feedback').hidden, true);
+      learningSpeed.dispatchEvent(new page.KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
+      learningSpeed.value = '0.75';
+      learningSpeed.dispatchEvent(new page.Event('change', { bubbles: true }));
+      emitPlayer(page, { event: 'onPlaybackRateChange', info: 0.75 });
+      equal([doc.activeElement === learningSpeed, draft.value, draft.selectionStart, draft.selectionEnd],
+        [true, "Today I'm very", 6, 9]);
+      emitPlayer(page, { event: 'onPlaybackRateChange', info: 0.5 });
+
+      // Replay at 0.5x keeps 0.5x and stops at Fix 01 padded range (9.7s -> 14.5s) with clock on original 10s -> 14s!
+      emitPlayer(page, { event: 'onStateChange', info: 2 });
+      const beforeReplay = commands.length;
+      byId('learning-replay').click();
+      equal(commands.slice(beforeReplay).find(c => c.func === 'seekTo')?.args, [9.7, true]);
+      emitPlayer(page, { event: 'infoDelivery', info: { currentTime: 9.8, duration: 30, playerState: 1, playbackRate: 0.5, videoData: { video_id: VIDEO_A } } });
+      equal([byId('learning-clock').textContent, Number(byId('learning-progress').value)], ['0:00 / 0:04', 0]);
+      emitPlayer(page, { event: 'infoDelivery', info: { currentTime: 14.2, duration: 30, playerState: 1, playbackRate: 0.5, videoData: { video_id: VIDEO_A } } });
+      equal([byId('learning-clock').textContent, Number(byId('learning-progress').value)], ['0:04 / 0:04', 4000]);
+      const pausesBeforeEnd = commands.filter(c => c.func === 'pauseVideo').length;
+      emitPlayer(page, { event: 'infoDelivery', info: { currentTime: 14.5, duration: 30, playerState: 1, playbackRate: 0.5, videoData: { video_id: VIDEO_A } } });
+      equal(commands.filter(c => c.func === 'pauseVideo').length, pausesBeforeEnd + 1);
+      emitPlayer(page, { event: 'onStateChange', info: 2 });
+      equal(learningSpeed.value, '0.5');
+
+      // Switch to Review keeps 0.5x; return to Xem hiểu keeps draft & seeks to original cue end (14s).
+      byId('mode-review').click();
+      equal(learningSpeed.value, '0.5');
+      byId('mode-dictation').click();
+      equal(draft.value, "Today I'm very");
+      const beforeBack = commands.length;
+      byId('mode-understand').click();
+      equal(commands.slice(beforeBack).find(c => c.func === 'seekTo')?.args, [14, true]);
+      equal(watchSpeed.value, '0.5');
+
+      // DOM layout checks across 1366x768, 360x768, 844x390 and narrow 240px sidebar.
+      for (const [width, height] of [[1366, 768], [360, 768], [844, 390]]) {
+        hostFrame.style.width = `${width}px`;
+        hostFrame.style.height = `${height}px`;
+        if (byId('mode-understand').getAttribute('aria-pressed') !== 'true') byId('mode-understand').click();
+        expect(doc.documentElement.scrollWidth <= doc.documentElement.clientWidth + 1,
+          `Horizontal overflow at ${width}x${height}: ${doc.documentElement.scrollWidth} > ${doc.documentElement.clientWidth}`);
+        const watchSpeedRect = watchSpeed.getBoundingClientRect();
+        expect(watchSpeedRect.width > 0 && watchSpeedRect.height > 0, `watch-speed visible at ${width}x${height}`);
+        const fsRect = byId('learning-fullscreen').getBoundingClientRect();
+        expect(fsRect.width >= 32 && fsRect.width <= 48 && fsRect.height >= 32 && fsRect.height <= 48,
+          `Fullscreen icon button compact at ${width}x${height}: ${fsRect.width}x${fsRect.height}`);
+
+        byId('mode-dictation').click();
+        if (byId('learning-sidebar').hidden) byId('learning-drawer-toggle').click();
+        const sidebar = byId('learning-sidebar');
+        sidebar.style.setProperty('--drawer-width', '240px');
+        const playerHeightBefore = byId('player').getBoundingClientRect().height;
+        const draftTopBefore = draft.getBoundingClientRect().top;
+        const replayRect = byId('learning-replay').getBoundingClientRect();
+        const clockRect = byId('learning-clock').getBoundingClientRect();
+        const speedRect = learningSpeed.getBoundingClientRect();
+        expect(speedRect.width > 0 && replayRect.right <= clockRect.left + 1 && clockRect.right <= speedRect.left + 1,
+          `Transport layout overlap at ${width}x${height}: replay=${replayRect.right}, clock=${clockRect.left}-${clockRect.right}, speed=${speedRect.left}`);
+        expect(sidebar.scrollWidth <= sidebar.clientWidth + 1,
+          `Sidebar horizontal overflow at 240px (${width}x${height}): ${sidebar.scrollWidth} > ${sidebar.clientWidth}`);
+        learningSpeed.value = '0.75';
+        learningSpeed.dispatchEvent(new page.Event('change', { bubbles: true }));
+        emitPlayer(page, { event: 'onPlaybackRateChange', info: 0.75 });
+        equal(Math.round(byId('player').getBoundingClientRect().height), Math.round(playerHeightBefore));
+        equal(Math.round(draft.getBoundingClientRect().top), Math.round(draftTopBefore));
+        emitPlayer(page, { event: 'onPlaybackRateChange', info: 0.5 });
+      }
+
+      // Retry the same video in a new iframe. Its old speed must not carry over.
+      const originalEmbed = byId('player-embed').firstElementChild;
+      emitPlayer(page, { event: 'onError', info: 153 });
+      byId('retry-privacy').click();
+      await waitFor(doc, () => byId('player-embed').firstElementChild !== originalEmbed
+        && Boolean(byId('player-embed').firstElementChild));
+      emitPlayer(page, { event: 'onReady' }, 'https://www.youtube-nocookie.com');
+      equal([watchSpeed.disabled, learningSpeed.disabled, watchSpeed.value, learningSpeed.value], [true, true, '1', '1']);
+      emitPlayer(page, { event: 'infoDelivery', info: {
+        playbackRate: 1, availablePlaybackRates: [0.5, 1], videoData: { video_id: VIDEO_A },
+      } }, 'https://www.youtube-nocookie.com');
+      equal([watchSpeed.disabled, learningSpeed.disabled, watchSpeed.value, learningSpeed.value], [false, false, '1', '1']);
+    }, { width: 1366, height: 768 });
+
+    // Speed must NOT be persisted in IndexedDB.
+    const stored = await library.getVideo(VIDEO_A);
+    expect(!JSON.stringify(stored).includes('playbackRate'), 'Playback speed must not be stored in IndexedDB');
+
+    // Ignored command timeout rolls back pending indicator and wrong video / video switch resets speed controls.
+    const frame = document.createElement('iframe');
+    document.body.append(frame);
+    try {
+      const doc = frame.contentWindow.document;
+      doc.body.append(doc.importNode(document.getElementById('study-workspace'), true));
+      const byId = id => doc.getElementById(id);
+      const speedCommands = [];
+      const stubPlayer = {
+        ready: true, isAd: false, playerState: 2, duration: 30, playbackRate: 1, availablePlaybackRates: [0.5, 1, 1.5],
+        hideCaptions() {}, pause() { return true; }, seekTo() { return true; }, playSegment() { return true; },
+        setPlaybackRate(rate) { speedCommands.push(rate); return true; },
+      };
+      const learning = createLearningView({
+        document: doc, player: stubPlayer, saveProgress: async () => {}, selectEpisode: async () => {}, speedTimeoutMs: 20,
+      });
+      const ep = { id: 'ep-1', title: 'A', startCueId: 'cue-1', endCueId: 'cue-3', startMs: 2000, endMs: 20000, srtVersion: 1 };
+      learning.setContext({ videoId: VIDEO_A, srt: { version: 1, cues: ytSrt.cues }, episodes: [ep], studyProgress: { mode: 'understand', episodes: {} } }, ep, ytSrt.cues);
+      learning.observe({ type: 'telemetry', currentTime: 2.5, duration: 30, playerState: 2, playbackRate: 1, availablePlaybackRates: [0.5, 1, 1.5], videoId: VIDEO_A, isAd: false }, true);
+      byId('watch-speed').value = '1.5';
+      byId('watch-speed').dispatchEvent(new Event('change', { bubbles: true }));
+      equal([byId('watch-speed').value, byId('watch-speed').getAttribute('aria-busy')], ['1', 'true']);
+      byId('watch-speed').value = '1.5';
+      byId('watch-speed').dispatchEvent(new Event('change', { bubbles: true }));
+      equal(speedCommands, [1.5]);
+      await new Promise(resolve => setTimeout(resolve, 35));
+      equal([byId('watch-speed').value, byId('watch-speed').getAttribute('aria-busy')], ['1', 'false']);
+      learning.observe({ type: 'playbackRate', playbackRate: 1.5, availablePlaybackRates: [0.5, 1, 1.5], videoId: VIDEO_A, isAd: false }, true);
+      equal([byId('watch-speed').value, byId('learning-speed').value, byId('watch-speed').getAttribute('aria-busy')],
+        ['1.5', '1.5', 'false']);
+
+      // Wrong video resets speed controls cleanly.
+      learning.observe({ type: 'playbackRate', playbackRate: 1.5, availablePlaybackRates: [1, 1.5], videoId: VIDEO_B, isAd: false }, false);
+      equal([byId('watch-speed').disabled, byId('learning-speed').disabled], [true, true]);
+    } finally {
+      frame.remove();
+    }
+  }));
```
