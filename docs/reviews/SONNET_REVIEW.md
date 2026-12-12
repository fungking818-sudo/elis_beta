Hãy review bản vá **Đợt 2b.1** (mục `9.17`) trên nền `ee3d187` dưới đây và **trả lời ngắn gọn ngay trong chat (KHÔNG tạo artifact)**.
Nếu còn lỗi chặn, ghi mỗi lỗi 1 dòng theo mẫu: `vị trí · tác động · cách kiểm tra`. Nếu 0 lỗi chặn, xác nhận chốt để Codex rà và push.

# Elis — Gói review: Bản vá Đợt 2b.1 (nền `ee3d187`)

**Trạng thái:** Đang chờ review Claude / Codex rà và push (đã commit local, chưa push).

## 1. Tóm tắt thay đổi
1. **Hợp nhất lịch sử trong giao dịch IndexedDB (`src/storage/library.js`, `src/study/learning.js`):**
   - Bổ sung 2 cờ xác thực kiểu boolean `reset` và `incrementAttempt` cho `dictationAttempt`:
     - `reset: true` (từ nút `Làm lại`) xóa sạch `dictation[cueId]` theo chủ ý.
     - Ghi thường (gõ nháp, bấm 💡/👁, bỏ qua, hoặc Enter): đọc `existing = dictation[cueId]` ngay trong giao dịch để bảo toàn `existing.firstResult`, tăng nguyên tử `attempts = (existing?.attempts ?? 0) + 1` khi `incrementAttempt: true`, hợp nhất đơn điệu `hints` theo `Math.max(prev.letters, next.letters)` và `prev.revealed || next.revealed`, giữ `lastResult` / `checkedValue` mới nhất; bản ghi cũ không có lịch sử vẫn giữ `undefined`.
2. **Ẩn gợi ý cũ khi bấm Enter kiểm tra (`src/study/learning.js`):**
   - Gọi `clearHintOutput()` khi bấm Enter kiểm tra câu để ẩn `#dictation-hint-output` cũ mà vẫn bảo toàn lịch sử `hints` đã lưu.

## 2. Kết quả kiểm thử
- **`python -X utf8 artifacts/local/verification/review_2b1.py`:** trước vá `2/2 FAIL` → sau vá **`2/2 PASS`** (`1.84s`).
- **Ca hồi quy mới (`tests/m2b1_cases.js`):** `Đợt 2b.1 vá: Enter hides obsolete hint while preserving hint history, two-tab draft/Enter merges history, and Làm lại resets cue`.
- **Build cuối (`python scripts/build.py`):** Exit `0` (`38` tệp trong `dist/`, `0.68s`).
- **Chrome (`python -X utf8 scripts/test_m0.py`):** Exit `0` — **`216 passed, 0 failed`** (`24.1s`).
- **Edge (`M0_CHROME=...\msedge.exe`):** Exit `0` — **`216 passed, 0 failed`** (`23.47s`).
- **Chưa xác minh:** Kiểm tra trực quan tay 2 nút 💡/👁 trên trình duyệt mở với tab YouTube thật.
