# SONNET_REVIEW — Triển khai Đợt 2b.3: Kể lại bằng tiếng Anh (trên nền `b639c5c`)

**Trạng thái:** Chờ review (đã commit local, chưa push — Codex rà và push).  
**Phạm vi:** Triển khai trọn mục `9.27` trong `docs/superpowers/plans/2026-12-06-de-xuat-luong-hoc-gon.md`. Không thay đổi IndexedDB, `manifest.json`, CSP, quyền mic, prompt dịch, lịch ôn hay cơ chế phát video.

---

## 1. Tệp thay đổi & diff thực tế

- `src/study/retell.js` *(mới, 224 dòng)* — Toàn bộ logic thuần: `evaluateRetellPrompt`, `buildSpeakPrompt`, `buildWritePrompt`, `resolveRetellRange`, `createRetellTimerState`, `startRetellTimer`, `readRetellTimer`, `resetRetellTimer`, `formatTimerClock` (`RETELL_MAX_CHARS = 24000`).
- `public/study.html` *(+68 dòng)* — Nút `#retell-open` trong `#watch-bar`, gợi ý `#retell-nudge` và bảng `#retell-panel` đặt trong `.video-card`.
- `public/study.css` *(+76 dòng)* — Kiểu gọn đồng bộ cửa sổ thường, `360px` và `#study-workspace:fullscreen`.
- `src/study/learning.js` *(+337/-1 dòng)* — Kết nối trạng thái theo `scope` trong RAM, đồng hồ hạn tuyệt đối, gợi ý cuối tập 1 lần, clipboard + fallback, ẩn khi sang Nghe chép/Ôn tập.
- `tests/m2b3_cases.js` *(mới, 309 dòng)* & `scripts/test_m0.py` *(+1/-1 dòng)* — Đăng ký `m2b3` vào `CASE_FILES`.

### Diff chính trong `src/study/learning.js`

```diff
--- a/src/study/learning.js
+++ b/src/study/learning.js
@@ -1,6 +1,10 @@
 import {
   buildReviewQueue, classifyReviewOutcome, isValidDateKey, localDateKey,
   MAX_NEW_PER_DAY, MAX_REVIEW_PER_DAY,
 } from './review.js';
+import {
+  createRetellTimerState, evaluateRetellPrompt, formatRetellClock, formatTimerClock,
+  readRetellTimer, resetRetellTimer, resolveRetellRange, startRetellTimer,
+} from './retell.js';
@@ -645,8 +645,12 @@
     if (key !== scope) {
       scope = key;
       closeConfirm();
       clearSeekPending();
+      stopRetellTimerInterval();
+      clearRetellCopyFeedback();
+      if (retellNudge) retellNudge.hidden = true;
       if (!videoChanged && cancelPlayback('scope-change')) pauseForNavigation();
       cues = nextCues;
+      syncRetellRangeOptions();
@@ -1304,6 +1304,10 @@
     if (mode === 'understand' && !watched && !wasSeekPending && cues.length && !event.isAd && previousState === 1
       && previousMs >= episode.startMs && previousMs < episode.endMs && sampleMs >= episode.endMs) {
       watched = true;
       renderTasks();
       void persist({ watched: true });
+      if (retellNudge && !retellNudgedScopes.has(scope) && !retellOpen) {
+        retellNudgedScopes.add(scope);
+        retellNudge.hidden = false;
+      }
     }
```

### Trích đoạn lõi trong `src/study/retell.js`

```js
export const RETELL_MAX_CHARS = 24000;

export function evaluateRetellPrompt({ kind, cues, videoTitle = '', episodeTitle = '', startCueId = null, endCueId = null, writing = '', maxChars = RETELL_MAX_CHARS }) {
  const range = resolveRetellRange(cues, startCueId, endCueId);
  if (!range.ok) return { ok: false, reason: range.reason, message: range.message, length: 0, maxChars, range: null, prompt: null };
  if (kind === 'write' && (!writing || !writing.trim())) {
    return { ok: false, reason: 'empty-writing', message: 'Hãy viết ít nhất một câu bằng tiếng Anh trước khi sao chép prompt nhận xét.', length: 0, maxChars, range, prompt: null };
  }
  const prompt = kind === 'write'
    ? buildWritePrompt({ videoTitle, episodeTitle, range, writing })
    : buildSpeakPrompt({ videoTitle, episodeTitle, range });
  const length = prompt.length;
  if (length > maxChars) {
    return { ok: false, reason: 'too-long', message: `Prompt dài ${length.toLocaleString('vi-VN')} / ${maxChars.toLocaleString('vi-VN')} ký tự...`, length, maxChars, overBy: length - maxChars, range, prompt: null };
  }
  return { ok: true, reason: 'ok', message: '', length, maxChars, range, prompt };
}
```

---

## 2. Nghiệm thu mục `9.27.F` & kết quả kiểm thử

| Kiểm tra | Kết quả | Thời gian |
|---|---|---|
| Nhóm riêng Đợt 2b.3 (`tests/m2b3_cases.js`, 4 ca) | **4/4 PASS** | `1.98s` |
| `python scripts/build.py` | **Exit 0** (`40` tệp trong `dist/`) | `0.72s` |
| Hồi quy Chrome (`python -X utf8 scripts/test_m0.py`) | **225 passed, 0 failed** (mốc cũ 221) | `26.3s` |
| Hồi quy Edge (`M0_CHROME=...\msedge.exe`) | **225 passed, 0 failed** (mốc cũ 221) | `26.6s` |

- **Đã phủ trong tự động:** Điểm vào (chỉ lời Anh, chưa có tập, nhắc đúng 1 lần khi phát qua cuối, không nhắc lại khi tua/quảng cáo/khôi phục, mở tay không đổi tiến độ), Nói/Viết (nội dung clipboard thật, escape JSON dấu nháy/xuống dòng/Unicode/HTML-like), Đồng hồ (3 & 5 phút giả lập, bấm đúp, chuyển tập/tab, hết giờ `00:00` giữ bài, `Viết lại`), Phạm vi (đúng `24.000` và `24.001` ký tự, 1 câu quá dài, đảo/ngoài tập, thu hẹp & `Toàn tập`, đổi tập `A→B→A`), Clipboard (thành công, từ chối hiện fallback, phản hồi trễ sau đổi chế độ/phạm vi, ẩn khi sang Nghe chép/Ôn tập), Giao diện (`360px` không tràn ngang, trả focus về nút mở, nằm trong `.video-card`).
- **Chưa xác minh:** Chưa thử nói thật bằng giọng nói với Gemini/ChatGPT bên ngoài và chưa kiểm tra trực quan tay bảng `#retell-panel` ở toàn màn hình trên YouTube thật.

---

## 3. Câu hỏi cần Claude rà nhanh

1. Khi người dùng đang ở bảng `#retell-panel` (chế độ `Viết`), rồi đổi `episode` trên `#learning-episode` từ Tập A sang Tập B: hiện bảng vẫn mở và chuyển sang trạng thái của Tập B (giữ nguyên nháp + hạn đồng hồ của Tập A trong `retellStates`). Hành vi này hay việc tự đóng bảng khi đổi tập sẽ ít gây nhầm lẫn hơn?
2. Khi prompt ở tab `Nói` vừa đủ dưới `24.000` ký tự, rồi người dùng chuyển sang tab `Viết` và gõ bài làm vượt `24.000` ký tự: `#retell-range-box` tự mở để cho thu hẹp đoạn nguồn hoặc sửa bài. Khi người dùng rút gọn bài viết xuống dưới `24.000` ký tự thì `#retell-range-box` vẫn giữ mở cho tiện kiểm tra (trừ khi bấm `Toàn tập` hoặc đóng bảng). Cách giữ mở này đã hợp lý chưa?
