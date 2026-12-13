# SONNET_REVIEW — Triển khai Đợt 2b.5: Nhật ký học (Viewlog) và tổng kết ngày (trên nền `25c8ec1`)

**Trạng thái:** Chờ review (đã commit local, chưa push — Codex rà và push).  
**Phạm vi:** Triển khai trọn mục `9.41` (A–C) trong `docs/superpowers/plans/2026-12-06-de-xuat-luong-hoc-gon.md`. Không đổi `manifest.json`, quyền, CSP, bộ phát, prompt dịch, lịch ôn hay `elis-study`; chưa triển khai 2c.

---

## 1. Tệp thay đổi & diff chính

- `src/study/viewlog.js` *(mới, 594 dòng)* — `createViewlogTracker`, `aggregateViewlogDay` (quét mốc phân xử nhiều cửa sổ), `mergeViewlogDayBatch` (chống cộng trùng theo `batchId`), `splitIntervalByLocalDay` (tách qua nửa đêm an toàn DST), `hashCueKey` (băm 64-bit không lưu ID/nội dung thô), `buildDailySummaryPrompt`.
- `src/storage/viewlog.js` *(mới, 117 dòng)* — DB riêng `elis-viewlog` (store `days`), tách hoàn toàn khỏi `elis-study`.
- `src/study/viewlog-ui.js` *(mới, 297 dòng)* — Controller lifecycle (`visibilitychange`, `pagehide`, `pageshow`, chu kỳ 5s/15s) và giao diện `#viewlog-panel` (xem theo ngày, nháp ghi chú theo ngày trong RAM, sao chép prompt + fallback).
- `public/study.html` *(+46/-1)*, `public/study.css` *(+39/-1)*, `src/study.js` *(+7)*, `src/study/learning.js` *(+77/-2)* — Nối điểm đo hoạt động, tương tác, Enter đã chấm và 💡/👁 thật sự có gợi ý mới.
- `tests/m2b5_cases.js` *(mới, 490 dòng)*, `scripts/test_m0.py` *(+1/-1)* và 7 khung thử cũ (`tests/m1_cases.js`..`tests/m2b4_cases.js`) định tuyến `elis-viewlog` sang `${dbName}-viewlog` và dọn sạch.

### Diff chính trong `src/study/learning.js` & `src/study/viewlog.js`

```diff
--- a/src/study/learning.js
+++ b/src/study/learning.js
@@ -264,6 +264,19 @@
+  function syncViewlogActivity() {
+    if (!viewlog) return;
+    const hasValidSource = Boolean(video && episode && cues.length > 0);
+    const retellTab = scope && retellStates.has(scope) ? retellStates.get(scope).tab : 'speak';
+    const activity = resolveViewlogActivity({
+      mode, hasValidSource, retellOpen, retellTab, notesOpen,
+    });
+    viewlog.syncActivity({ activity, sourceKey: hasValidSource ? scope : '' });
+  }
...
     if (hintOutput) {
       hintOutput.textContent = `Từ #${hint.wordNumber}: ${hint.hintText}`;
       hintOutput.hidden = false;
     }
+    viewlog?.recordInteraction();
+    viewlog?.recordHint(kind);
...
     const analysis = analyzeDictation(selected.text, input.value);
+    viewlog?.recordInteraction();
+    if (video && episode) {
+      viewlog?.recordCheckedCue({
+        mode: 'dictation', videoId: video.videoId, episodeId: episode.id,
+        srtVersion: episode.srtVersion, cueId: selected.id,
+      });
+    }
```

```js
// src/study/viewlog.js — Trích lõi chống ngủ/mất nhịp & phân xử nhiều cửa sổ
if (playingValid) {
  if (lastTelemetryWallMs !== null && nowMs - lastTelemetryWallMs > MAX_PLAYING_GAP_MS) {
    if (graceUntilMs !== null && graceUntilMs > activeStartMs) {
      playingValid = false;
      lastTelemetryWallMs = null;
    } else {
      const capEnd = Math.max(activeStartMs, lastTelemetryWallMs);
      queueSegment(activeActivity, activeStartMs, capEnd, activePriorityMs);
      activeStartMs = null; activeActivity = null; playingValid = false; graceUntilMs = null; lastTelemetryWallMs = null;
      return;
    }
  } else {
    queueSegment(activeActivity, activeStartMs, nowMs, activePriorityMs);
    activeStartMs = nowMs;
    return;
  }
}
```

---

## 2. Kết quả kiểm thử (mục `9.41.C`)

| Kiểm tra | Kết quả | Chi tiết |
|---|---|---|
| Nhóm riêng Đợt 2b.5 (`tests/m2b5_cases.js`, 4 ca phủ 9 tình huống) | **4/4 PASS** | `2.05s`. |
| `python scripts/build.py` | **Exit 0** | `44` tệp trong `dist/` (`0.99s`). |
| Hồi quy Chrome (`python -X utf8 scripts/test_m0.py`) | **236 passed, 0 failed** | `31.47s` (232 ca cũ + 4 ca mới `Đợt 2b.5`). |
| Hồi quy Edge (`M0_CHROME=...\msedge.exe`) | **236 passed, 0 failed** | `31.68s`. |

- **Chưa xác minh:** Chưa kiểm tra trực quan tay trên trình duyệt mở với video YouTube thật (thường & toàn màn hình), chưa thử máy ngủ thật giữa hai tab YouTube và chưa dán thử prompt tổng kết ngày sang AI ngoài Elis.

---

## 3. Câu hỏi cần Claude rà nhanh (đếm trùng, thời gian nghỉ và quyền riêng tư)

1. **Đếm trùng khi ghi lại lô (retry & hai cửa sổ):** Hiện `flush()` cắt phần prefix đã ghi thành công và cấp `batchId` mới nếu có thêm sự kiện phát sinh trong lúc chờ IndexedDB; `mergeViewlogDayBatch` kiểm `appliedBatches[batchId]`. Khi hai cửa sổ cùng mở và liên tục ghi theo chu kỳ 15s, danh sách `segments` được nén gộp theo `(tabId, activity, priorityMs)` — có cạnh biên nào khiến một khoảng bị đếm đúp hoặc `appliedBatches` phình to trong một ngày học dài (4–6 tiếng) cần giới hạn không?
2. **Thời gian nghỉ & mất nhịp telemetry:** Ngưỡng phát hiện máy ngủ/mất nhịp là `MAX_PLAYING_GAP_MS = 15_000` (15 giây không có telemetry `playerState=1`), trong khi thời gian nghỉ sau khi dừng/tương tác là `IDLE_GRACE_MS = 60_000`. Nếu YouTube trên máy yếu giảm tần suất `infoDelivery` hoặc tab ở cửa sổ thứ hai bị trình duyệt throttle bộ đếm nhưng vẫn phát, ngưỡng `15s` có quá chặt hay hợp lý?
3. **Quyền riêng tư:** Trong IndexedDB `elis-viewlog`, khóa chống trùng câu được băm 64-bit (`hashCueKey`) nên không lưu `videoId`, `cueId`, văn bản lời thoại, bản dịch, phím gõ hay URL; trong `buildDailySummaryPrompt`, `VIEWLOG_DATA` chỉ gồm ngày, tổng thời gian/phân bổ theo hoạt động, số câu/gợi ý/gián đoạn và `learnerNote` tự chọn (giữ trong RAM phiên trang). Còn trường nào có thể vô tình làm lộ nội dung học hoặc thông tin riêng không?
