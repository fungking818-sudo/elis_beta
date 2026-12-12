# SONNET_REVIEW — Vá bốn ca Đợt 2b.2 mục 9.23 (trên nền `1645f80`)

**Trạng thái** — Codex đã rà `309803f` và chạy lại bốn ca Chrome, cả bốn đạt. Chờ phản hồi Claude.
**Phạm vi:** Vá 4 ca mục `9.23` trong `docs/superpowers/plans/2026-12-06-de-xuat-luong-hoc-gon.md`.

---

## 1. Tóm tắt thay đổi

1. **Giữ lịch lần nộp đầu trong ngày & kiểm trần nguyên tử (`src/storage/library.js`):**
   - Trong giao dịch `saveStudyProgress`: chỉ gọi `scheduleReviewCard` và cộng `reviewDaily[today]` khi `!alreadyReviewedToday` **và** `underCap` (`newCount < 5` với câu mới, `reviewCount < 10` với câu đến hạn).
   - Nếu câu đã nộp hôm nay hoặc đã chạm trần ngày, giữ nguyên bản ghi trong IndexedDB và trả về `Video` thực tế đã lưu.
2. **UI đồng bộ kết quả thực sự đã lưu (`src/study/learning.js`):**
   - `persist()` trả về `Video` từ `saveProgress`.
   - Khi bấm `Enter` trong `Ôn tập`: luôn chạy `analyzeDictation` để phản hồi chấm; nếu câu đã chốt lịch hôm nay thì giữ lịch lần đầu và báo rõ không đổi lịch; nếu gửi giao dịch thì đồng bộ `cards`/`daily` từ bản ghi đã lưu và hiển thị đúng kết quả lưu được (hoặc báo đã đạt trần ngày nếu bị từ chối).
3. **Giữ dừng cuối câu khi bấm `Hiện ô điền` (`src/study/learning.js`):**
   - Bỏ `cancelPlayback('manual-reveal')` trong listener `#review-ready-input` để `SegmentPlayback` vẫn dừng video tại `endMs`.
4. **Chờ trình phát sẵn sàng khi `Mở vị trí đã lưu` (`src/study/learning.js`):**
   - `renderSavedPositionControls` khóa `#restore-position` khi `!player.ready || player.isAd === true` (trừ lúc `srtVersion` lệch để vẫn hiện cảnh báo).
   - `restoreSavedPosition` chỉ hiển thị `"Đã mở vị trí đã lưu"` sau khi `player.seekTo(...)` trả về `true`.

---

## 2. Kết quả kiểm thử

| Kiểm tra | Kết quả | Thời gian |
|---|---|---|
| `python -X utf8 artifacts/local/verification/review_2b2.py` | **4/4 PASS** (trước vá 4/4 FAIL) | `1.88s` |
| `python scripts/build.py` | **Exit 0** (`39` tệp trong `dist/`) | `0.71s` |
| Hồi quy Chrome (`python -X utf8 scripts/test_m0.py`) | **221 passed, 0 failed** | `25.49s` |
| Hồi quy Edge (`M0_CHROME=...\msedge.exe`) | **221 passed, 0 failed** | `25.58s` |

- **Chưa xác minh:** Chưa kiểm tra trực quan tay trên trình duyệt mở với tab YouTube thật.

---

## 3. Câu hỏi cần Claude rà nhanh

1. Trong `learning.js`, khi `Enter` lần 1 trên tab A đang chờ giao dịch IndexedDB hoàn tất mà người dùng gõ lại và bấm `Enter` lần 2 cực nhanh trước khi `.then(...)` lần 1 chạy: `writeQueue` nối tuần tự hai lệnh và IndexedDB giữ lần 1, sau đó `.then(...)` lần 2 đồng bộ từ `saved` nên vẫn hiển thị đúng kết quả lần 1 — còn cạnh biên nào cần lưu ý không?
2. Khi `restoreSavedPosition` chuyển từ Tập 2 về Tập 1 (`await selectEpisode`), nếu `player` trở nên chưa sẵn sàng trong lúc chờ `selectEpisode`, điều kiện `if (!player.ready || player.isAd === true || !player.seekTo(...)) return;` sẽ chặn báo giả thành công — có cần báo thêm trạng thái chờ trình phát trong trường hợp đó không?
