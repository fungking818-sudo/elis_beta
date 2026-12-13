# Review Fix 01 — khoảng phát và đồng hồ Nghe chép

**Trạng thái** · Claude đã phản hồi về `3e4fa42`. Codex đã đối chiếu với mã và vá đồng hồ. Gói này chứa diff đầy đủ gồm mã và test để kiểm lại nếu cần.

**Nền Fix 01** · `0356c6f`. **Nền vá đồng hồ** · `3e4fa42`. Phạm vi sản phẩm chỉ trong `src/study/learning.js`.

## Kết quả đối chiếu

- Hai dòng liền nhau có thể phát chồng 800 ms. Đã kiểm với mốc giả 14,0 giây. Trong ca này, video tiếp tục qua mốc gốc đến 14,5 và đoạn được chọn không đổi. Chưa đo mức lẫn lời trên âm thanh thật. Giữ đệm thử 300/500 ms để so trên video thật trước khi chốt.
- Tập hợp lệ lấy mốc từ câu đầu đến mốc kết thúc lớn nhất của các câu trong tập. Ví dụ cue nằm ngoài biên tập của Claude dùng mốc không khớp dữ liệu chuẩn. Vẫn cần giữ giới hạn thời lượng video khi đã biết.
- `SegmentPlayback` trong màn hình này chỉ nhận khoảng phát của câu được chọn. Ôn tập và SRT khác nhận mốc gốc. Kiểm test bên dưới, mục 4 và 5.
- Ca cuối video cho thấy `onStateChange(ENDED)` có thể đến trước mẫu cuối. `currentMs` bị xóa, sau đó `playback.range` kết thúc. Đồng hồ từng giữ 3.800/4.000 ms hoặc 0. Bản vá cập nhật đồng hồ khi sự kiện kết thúc của lượt Nghe chép YouTube xác nhận mốc đã đạt cuối câu. Nếu mẫu cuối còn thiếu thì không báo đầy.

## Kiểm thử và câu hỏi

- Trước vá, ca Chrome mô phỏng xác nhận đồng hồ dừng ở 3.800 hoặc 0. Sau vá, nhóm Đợt 2a + Fix 01 đạt 12/12. Test dưới đây chứa đủ ba nhánh kết thúc, gồm video kết thúc sớm hơn mốc dòng và Nghe lại sau khi kết thúc.
- Build 47 tệp, hồi quy bản cuối 257/257 trên từng trình duyệt Chrome và Edge. Chi tiết ở mục 9.60 của kế hoạch. Fixture xác nhận luồng lệnh và trạng thái. Chất lượng âm thanh vẫn cần nghiệm thu trên đoạn thật.
- Nếu rà tiếp, chỉ báo lỗi tái hiện được về sự kiện `ended`, biên tập hoặc tác động tới mode khác. Khi xem phạm vi test, đọc cả diff `tests/m2a_cases.js`.

## Diff từ nền 0356c6f

```diff
diff --git a/src/study/learning.js b/src/study/learning.js
index e249894..27e914a 100644
--- a/src/study/learning.js
+++ b/src/study/learning.js
@@ -1,3 +1,4 @@
+import { YOUTUBE_TRANSCRIPT_LABEL } from '../subtitles/youtube.js';
 import { SegmentPlayback } from '../video/playback.js';
 import { formatTime } from '../video/time.js';
 import { normalizeYouTubeTitle } from '../video/url.js';
@@ -30,6 +31,9 @@ import {
 /** @typedef {import('../video/player.js').PlayerEvent} PlayerEvent */
 /** @typedef {'prepare' | 'understand' | 'dictation' | 'review'} Mode */

+const DICTATION_YT_LEAD_PAD_MS = 300;
+const DICTATION_YT_TAIL_PAD_MS = 500;
+
 /** The most recently started active cue wins if source cues overlap. */
 export function cueAt(cues, currentMs) {
   let start = 0;
@@ -2467,6 +2471,10 @@ export function createLearningView({ document, player, saveProgress, selectEpiso
     for (const event of events) {
       if (event.type === 'seek-ready' && !player.playSegment(event.startMs / 1000)) cancelPlayback('seek-failed');
       if (event.type === 'started') waitingForCueStart = false;
+      if (event.type === 'ended' && selected && usesYouTubeDictationPadding()
+        && typeof event.currentMs === 'number' && event.currentMs >= selected.endMs) {
+        renderCueClock(selected.endMs - selected.startMs);
+      }
       if (event.type === 'stop-requested') {
         player.pause();
         stopped = true;
@@ -2480,13 +2488,36 @@ export function createLearningView({ document, player, saveProgress, selectEpiso
     }
   }

+  function usesYouTubeDictationPadding() {
+    return mode === 'dictation' && video?.srt?.fileName === YOUTUBE_TRANSCRIPT_LABEL;
+  }
+
+  function resolvePracticePlaybackRange(cue) {
+    const fallback = { startMs: cue.startMs, endMs: cue.endMs };
+    if (!usesYouTubeDictationPadding()) return fallback;
+    if (!Number.isFinite(cue.startMs) || !Number.isFinite(cue.endMs) || cue.endMs <= cue.startMs) return fallback;
+    if (!episode || !Number.isFinite(episode.startMs) || !Number.isFinite(episode.endMs) || episode.endMs <= episode.startMs) {
+      return fallback;
+    }
+    const minStartMs = Math.max(0, episode.startMs);
+    const durationMs = Number.isFinite(player.duration) && player.duration > 0
+      ? Math.round(player.duration * 1000)
+      : null;
+    const maxEndMs = durationMs !== null ? Math.min(episode.endMs, durationMs) : episode.endMs;
+    const startMs = Math.max(minStartMs, cue.startMs - DICTATION_YT_LEAD_PAD_MS);
+    const endMs = Math.min(maxEndMs, cue.endMs + DICTATION_YT_TAIL_PAD_MS);
+    if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) return fallback;
+    return { startMs, endMs };
+  }
+
   function startPractice() {
     if (!practicesCue() || !selected || !player.ready || player.isAd) return false;
     const pausing = navigationPausePending || [1, 3].includes(player.playerState);
     navigationPausePending = false;
     cancelPlayback('replaced');
-    const { playbackToken } = playback.begin('sentence', selected, currentMs, performance.now(), pausing);
-    const sent = pausing ? player.pause() : player.playSegment(selected.startMs / 1000);
+    const range = resolvePracticePlaybackRange(selected);
+    const { playbackToken } = playback.begin('sentence', range, currentMs, performance.now(), pausing);
+    const sent = pausing ? player.pause() : player.playSegment(range.startMs / 1000);
     if (!sent) {
       cancelPlayback('start-failed');
       return false;
@@ -3113,9 +3144,13 @@ export function createLearningView({ document, player, saveProgress, selectEpiso
     }, performance.now()));
     if (practicesCue() && selected && !event.isAd && !waitingForCueStart && sampleMs !== null) {
       const { startMs, endMs } = selected;
-      const crossedEnd = previousMs !== null && previousMs >= startMs && previousMs <= endMs && sampleMs > endMs;
-      if ((sampleMs >= startMs && sampleMs <= endMs) || crossedEnd) {
-        renderCueClock(Math.min(sampleMs, endMs) - startMs);
+      const activeRange = playback.range;
+      const windowStartMs = activeRange ? Math.min(startMs, activeRange.startMs) : startMs;
+      const windowEndMs = activeRange ? Math.max(endMs, activeRange.endMs) : endMs;
+      const inWindow = sampleMs >= windowStartMs && sampleMs <= windowEndMs;
+      const crossedEnd = previousMs !== null && previousMs >= windowStartMs && previousMs <= windowEndMs && sampleMs > windowEndMs;
+      if (inWindow || crossedEnd) {
+        renderCueClock(Math.max(0, Math.min(sampleMs, endMs) - startMs));
       }
     }
     showCaption();
diff --git a/tests/m2a_cases.js b/tests/m2a_cases.js
index 7cccc72..741a55f 100644
--- a/tests/m2a_cases.js
+++ b/tests/m2a_cases.js
@@ -2,6 +2,7 @@ import { createLibrary } from '../src/storage/library.js';
 import { createLearningView } from '../src/study/learning.js';
 import { clampSeekTarget, SUBTITLE_DISPLAY_KEY } from '../src/study/view-controls.js';
 import { parseSrt } from '../src/subtitles/srt.js';
+import { YOUTUBE_TRANSCRIPT_LABEL } from '../src/subtitles/youtube.js';
 import { formatTime } from '../src/video/time.js';
 import { withFixturePage } from './m0_cases.js';
 import { createTranscriptFixture } from './m1_cases.js';
@@ -596,3 +597,256 @@ test('Đợt 2a vá 3: retry recovers on final target (3.3s) after coalesced +5s
     byId('practice-here').click();
     equal(byId('learning-position').textContent, '1 / 4');
   }));
+
+test('Fix 01: Nghe chép phụ đề YouTube ước tính nới đệm -300ms/+500ms, chặn biên, giữ đồng hồ/đáp án/nháp, không ảnh hưởng Ôn tập hay nguồn khác', () => {
+  function runDictationHarness({ fileName, mode = 'dictation', duration = 30, cueRanges, initialPlayerState = 2 }, callback) {
+    const frame = document.createElement('iframe');
+    document.body.append(frame);
+    try {
+      const doc = frame.contentWindow.document;
+      doc.body.append(doc.importNode(document.getElementById('study-workspace'), true));
+      const byId = id => doc.getElementById(id);
+      const events = [];
+      const player = {
+        ready: true,
+        isAd: false,
+        playerState: initialPlayerState,
+        duration,
+        hideCaptions() {},
+        pause() { events.push({ func: 'pause' }); return true; },
+        seekTo(seconds) { events.push({ func: 'seekTo', seconds }); return true; },
+        playSegment(seconds) { events.push({ func: 'playSegment', seconds }); return true; },
+      };
+      const view = createLearningView({
+        document: doc,
+        player,
+        saveProgress: async () => {},
+        selectEpisode: async () => {},
+      });
+      const cues = cueRanges.map(([startMs, endMs, text], index) => ({
+        id: `cue-${index + 1}`,
+        startMs,
+        endMs,
+        text,
+      }));
+      const episode = {
+        id: 'ep-1',
+        title: 'Tập 1',
+        startCueId: cues[0].id,
+        endCueId: cues.at(-1).id,
+        startMs: cues[0].startMs,
+        endMs: cues.at(-1).endMs,
+        srtVersion: 1,
+      };
+      const studyProgress = {
+        mode,
+        episodes: {
+          'ep-1': {
+            srtVersion: 1,
+            dictationCueId: cues[1]?.id ?? cues[0].id,
+            review: {
+              cards: {
+                'cue-2': { starred: true },
+              },
+              daily: {},
+            },
+          },
+        },
+      };
+      view.setContext({
+        videoId: VIDEO_A,
+        srt: { version: 1, fileName, cues },
+        episodes: [episode],
+        studyProgress,
+      }, episode, cues);
+      const emit = (currentTime, playerState = 1) => {
+        player.playerState = playerState;
+        view.observe({
+          type: 'telemetry',
+          currentTime,
+          duration: player.duration,
+          playerState,
+          videoId: VIDEO_A,
+          isAd: false,
+        }, true);
+      };
+      const emitState = (playerState) => {
+        player.playerState = playerState;
+        view.observe({ type: 'state', playerState, currentTime: null, isAd: false }, true);
+      };
+      return callback({ byId, events, player, view, cues, episode, emit, emitState });
+    } finally {
+      frame.remove();
+    }
+  }
+
+  const baseRanges = [
+    [2000, 4000, 'First line.'],
+    [10000, 14000, "Today I'm very happy."],
+    [16000, 20000, 'Final line.'],
+  ];
+
+  // 1. Mid-episode cue with YouTube estimated transcript: padded 9.7 -> 14.5, clock follows original 10 -> 14,
+  //    multiple replays do not accumulate padding, draft preserved, original cue & grading untouched.
+  runDictationHarness({ fileName: YOUTUBE_TRANSCRIPT_LABEL, cueRanges: baseRanges, initialPlayerState: 2 }, ({ byId, events, cues, emit, emitState }) => {
+    const midCue = cues[1];
+    byId('learning-drawer-toggle').click();
+    const input = byId('learning-draft');
+    input.value = "Today I'm very";
+    input.dispatchEvent(new Event('input', { bubbles: true }));
+
+    // Direct play (paused): seeks to 9.7s, holds clock at 0 during lead pad (9.8s), advances inside cue (12.0s),
+    // does NOT pause at 14.0s or 14.4s, holds full clock during tail pad (14.2s), and pauses once at 14.5s.
+    byId('learning-replay').click();
+    equal(events.at(-1), { func: 'playSegment', seconds: 9.7 });
+    equal(input.value, "Today I'm very");
+
+    emit(9.8, 1);
+    equal([byId('learning-clock').textContent, Number(byId('learning-progress').value)], ['0:00 / 0:04', 0]);
+    emit(12.0, 1);
+    equal([byId('learning-clock').textContent, Number(byId('learning-progress').value)], ['0:02 / 0:04', 2000]);
+    const pausesBeforeOrigEnd = events.filter(e => e.func === 'pause').length;
+    emit(14.0, 1);
+    emit(14.2, 1);
+    emit(14.4, 1);
+    equal(events.filter(e => e.func === 'pause').length, pausesBeforeOrigEnd);
+    equal([byId('learning-clock').textContent, Number(byId('learning-progress').value)], ['0:04 / 0:04', 4000]);
+    emit(14.5, 1);
+    equal(events.filter(e => e.func === 'pause').length, pausesBeforeOrigEnd + 1);
+    emitState(2);
+
+    // Replay 3 times (including while playing -> pause -> seek-ready -> playSegment): never accumulates padding!
+    byId('learning-replay').click();
+    equal(events.at(-1), { func: 'playSegment', seconds: 9.7 });
+    emit(10.5, 1);
+    const beforePlayingReplay = events.length;
+    byId('learning-replay').click();
+    equal(events[beforePlayingReplay], { func: 'pause' });
+    emitState(2);
+    equal(events.at(-1), { func: 'playSegment', seconds: 9.7 });
+    emit(10.2, 1);
+    emit(14.5, 1);
+    emitState(2);
+
+    // Original cue timestamps, cueId, and dictation grading remain unchanged.
+    equal([midCue.id, midCue.startMs, midCue.endMs, midCue.text], ['cue-2', 10000, 14000, "Today I'm very happy."]);
+    equal(input.value, "Today I'm very");
+    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
+    expect(!byId('dictation-status').textContent.includes('Khớp'), 'Incomplete answer must still fail');
+    input.value = "Today I'm very happy.";
+    input.dispatchEvent(new Event('input', { bubbles: true }));
+    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
+    expect(byId('dictation-status').textContent.includes('Khớp'), 'Exact original answer must pass');
+
+    // Switching cue while previous padded cue is playing cancels old run and seeks to exact next cue start.
+    byId('learning-replay').click();
+    emit(10.5, 1);
+    const beforeNext = events.length;
+    byId('learning-next').click();
+    equal(byId('learning-position').textContent, '3 / 3');
+    equal(events.slice(beforeNext).some(e => e.func === 'seekTo' && e.seconds === 16), true);
+    const pausesAfterNext = events.filter(e => e.func === 'pause').length;
+    emit(14.5, 1); // Old stop time must not trigger pause after switching cue!
+    equal(events.filter(e => e.func === 'pause').length, pausesAfterNext);
+  });
+
+  // 2. First cue and last cue clamp to episode bounds, and tail clamps to video duration.
+  runDictationHarness({ fileName: YOUTUBE_TRANSCRIPT_LABEL, cueRanges: baseRanges, duration: 30, initialPlayerState: 2 }, ({ byId, events, emit, emitState }) => {
+    // Move to first cue (2000..4000, episode.startMs = 2000) -> start clamps at 2.0, end pads to 4.5.
+    byId('learning-previous').click();
+    equal(byId('learning-position').textContent, '1 / 3');
+    events.length = 0;
+    byId('learning-replay').click();
+    equal(events.at(-1), { func: 'playSegment', seconds: 2 });
+    emit(2.2, 1);
+    emit(4.4, 1);
+    equal(events.filter(e => e.func === 'pause').length, 0);
+    emit(4.5, 1);
+    equal(events.filter(e => e.func === 'pause').length, 1);
+    emitState(2);
+
+    // Move to last cue (16000..20000, episode.endMs = 20000) -> start pads to 15.7, end clamps at 20.0.
+    byId('learning-next').click();
+    byId('dictation-confirm-yes').click();
+    byId('learning-next').click();
+    byId('dictation-confirm-yes').click();
+    equal(byId('learning-position').textContent, '3 / 3');
+    events.length = 0;
+    byId('learning-replay').click();
+    equal(events.at(-1), { func: 'playSegment', seconds: 15.7 });
+    emit(16.0, 1);
+    emit(19.9, 1);
+    equal(events.filter(e => e.func === 'pause').length, 0);
+    emit(20.0, 1);
+    equal(events.filter(e => e.func === 'pause').length, 1);
+  });
+
+  // 3. Video duration shorter than cue.endMs + 500ms clamps tail to duration (14.2s).
+  runDictationHarness({ fileName: YOUTUBE_TRANSCRIPT_LABEL, cueRanges: baseRanges, duration: 14.2, initialPlayerState: 2 }, ({ byId, events, emit }) => {
+    byId('learning-replay').click();
+    equal(events.at(-1), { func: 'playSegment', seconds: 9.7 });
+    emit(10.0, 1);
+    emit(14.1, 1);
+    equal(events.filter(e => e.func === 'pause').length, 0);
+    emit(14.2, 1);
+    equal(events.filter(e => e.func === 'pause').length, 1);
+  });
+
+  // 3b. Invalid/degenerate bounds (video duration shorter than cue start) falls back to original cue range (10.0 -> 14.0).
+  runDictationHarness({ fileName: YOUTUBE_TRANSCRIPT_LABEL, cueRanges: baseRanges, duration: 5, initialPlayerState: 2 }, ({ byId, events, emit }) => {
+    byId('learning-replay').click();
+    equal(events.at(-1), { func: 'playSegment', seconds: 10 });
+    emit(10.2, 1);
+    emit(14.0, 1);
+    equal(events.filter(e => e.func === 'pause').length, 1);
+  });
+
+  // 4. Non-YouTube subtitle source in Dictation keeps exact original range (10.0 -> 14.0).
+  runDictationHarness({ fileName: 'manual.srt', cueRanges: baseRanges, initialPlayerState: 2 }, ({ byId, events, emit }) => {
+    byId('learning-replay').click();
+    equal(events.at(-1), { func: 'playSegment', seconds: 10 });
+    emit(10.2, 1);
+    emit(14.0, 1);
+    equal(events.filter(e => e.func === 'pause').length, 1);
+  });
+
+  // 5. Review mode with YouTube estimated transcript keeps exact original range (10.0 -> 14.0).
+  runDictationHarness({ fileName: YOUTUBE_TRANSCRIPT_LABEL, mode: 'review', cueRanges: baseRanges, initialPlayerState: 2 }, ({ byId, events, emit }) => {
+    byId('learning-replay').click();
+    equal(events.at(-1), { func: 'playSegment', seconds: 10 });
+    emit(10.2, 1);
+    emit(14.0, 1);
+    equal(events.filter(e => e.func === 'pause').length, 1);
+  });
+
+  // 6. YouTube may send the ended state before the final position, with no sample at the stop point.
+  const lastCueRanges = baseRanges.slice(0, 2);
+  for (const [lastPlayingTime, endedTime, expectedProgress] of [
+    [13.8, 14.1, 4000],
+    [9.8, 14.1, 4000],
+    [13.8, 13.9, 3900],
+  ]) {
+    runDictationHarness({ fileName: YOUTUBE_TRANSCRIPT_LABEL, cueRanges: lastCueRanges, duration: null },
+      ({ byId, events, emit, emitState }) => {
+        byId('learning-replay').click();
+        emit(lastPlayingTime);
+        emitState(0);
+        emit(endedTime, 0);
+        equal(byId('learning-progress').value, expectedProgress);
+        equal(events.filter(event => event.func === 'pause').length, 0);
+        byId('learning-replay').click();
+        equal(events.at(-1), { func: 'playSegment', seconds: 9.7 });
+      });
+  }
+
+  // 7. Switching video while padded dictation is running must NOT pause newly opened video B.
+  runDictationHarness({ fileName: YOUTUBE_TRANSCRIPT_LABEL, cueRanges: baseRanges, initialPlayerState: 2 }, ({ byId, events, view, emit }) => {
+    byId('learning-replay').click();
+    emit(10.5, 1);
+    const pausesBeforeSwitch = events.filter(e => e.func === 'pause').length;
+    const cuesB = [{ id: 'cue-1', startMs: 1000, endMs: 3000, text: 'Beta one.' }];
+    const epB = { id: 'ep-b', title: 'B', startCueId: 'cue-1', endCueId: 'cue-1', startMs: 1000, endMs: 3000, srtVersion: 1 };
+    view.setContext({ videoId: VIDEO_B, srt: { version: 1, fileName: YOUTUBE_TRANSCRIPT_LABEL, cues: cuesB }, episodes: [epB], studyProgress: { mode: 'understand', episodes: {} } }, epB, cuesB);
+    equal(events.filter(e => e.func === 'pause').length, pausesBeforeSwitch);
+  });
+});
```
