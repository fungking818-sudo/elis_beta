# Gói Review Claude — Elis: Vá 3 nhóm lỗi mục 9.76

- **Trạng thái:** Chờ review (đã commit local, chưa push).
- **Commit nền:** `9c08a57`.
- **Tài liệu đối chiếu:** `docs/superpowers/plans/2026-12-06-de-xuat-luong-hoc-gon.md` (mục `9.76`, `9.77`).
- **Phạm vi sửa:** `src/study/dictation-groups.js`, `src/study/learning.js`, `tests/m2a_cases.js`, cập nhật kế hoạch mục `9.77` và gói review này. Không sửa `artifacts/local/verification/review_974.py`, không làm lại phần 2 và 4 của mục `9.74`, giữ nguyên 3 tệp kế hoạch ngoài phạm vi.

```text
src/study/dictation-groups.js |  59 ++++++++++++++++++++--
 src/study/learning.js         |  71 +++++++++++++++++++++++---
 tests/m2a_cases.js            | 114 ++++++++++++++++++++++++++++++++++++++++++
 3 files changed, 232 insertions(+), 12 deletions(-)
```

## 1. Tóm tắt 3 nhóm vá theo tiêu chí nghiệm thu mục 9.76

1. **Bảo toàn nháp nhóm và thẻ ôn (`src/study/dictation-groups.js`, `src/study/learning.js`):**
   - `buildDictationGroups` nhận thêm `preservedGroupIds`, kiểm tra hợp lệ (`isValidDictationKey` cùng `srtVersion`, đúng thứ tự liên tiếp, trong tập, không đụng cue đơn cũ hay nhóm đã bảo toàn khác) và đưa toàn bộ cue thành viên vào `reservedCueIds` để không bị ghép lấn.
   - `setContext` trong `learning.js` thu thập cả `protectedCueIds` lẫn `preservedGroupIds` từ `dictation` và `review.cards` khi tải lại lẫn khi đổi bản dịch trong cùng tab (`key === scope`), giữ nguyên nháp, đáp án nhóm và thẻ ôn 1/1 mà không ghi đè, tự chấm lại hay đổi lịch.
2. **Chọn đúng câu sau khi tua (`src/study/learning.js`):**
   - Tách đích tua đã xác nhận (`watchOffsetFloorMs`, truyền qua `{ floorMs }` vào `resolveWatchCaptionCue`) khỏi mức bù hiển thị `500 ms` khi phát liên tục.
   - Cập nhật `watchOffsetFloorMs` tại `restoreSavedPosition`, `dispatchConfirmedNoteSeek`, `returnToWatch`, mẫu telemetry đầu và các cú tua/nhảy gốc trên YouTube (`previousMs - sampleMs >= 300` hoặc `sampleMs - previousMs > 1500`), xóa khi đổi video/tập/quảng cáo/hết video.
   - Khi mở vị trí câu 2 tại `4.000 ms` và dừng: chữ, `Luyện đoạn này` (`2 / 3`) và `📌 Note` đều đúng câu 2, phát tiếp không nhảy ngược câu 1 và vẫn giữ câu 2 qua ranh giới phát liên tục `6.0s..6.45s`.
3. **Siết điều kiện ghép câu Fix 02 (`src/study/dictation-groups.js`):**
   - Bỏ điều kiện ghép lỏng `nextStartsLower && prevWords <= 7`, thay bằng `COMPLEMENT_TAIL_WORDS` + `COMPLEMENT_STARTER` (tách `"we are home"` / `"the phone is ringing"`, giữ `"I don't know"` + `"what to say."`).
   - Thêm chặn `SOUND_ANNOTATION` (`/\[[^\]]+\]|\([^)]+\)|[♪♫♬]/u`) để tách `"I was just"` / `"[Music] waiting for you"` cả khi dấu âm thanh đi kèm lời.
   - Giữ ca `"can you"` / `"no I cannot"`, các mẫu dở ý mục `9.66`, giới hạn độ dài/thời lượng, chữ lặp nguyên trạng và nhóm đã học qua `preservedGroupIds`.

## 2. Kết quả kiểm chứng

| Hạng mục | Kết quả | Chi tiết |
| --- | --- | --- |
| `python scripts/build.py` | **PASS** | `Built and validated 49 files in C:\Elis_Beta\dist` |
| `git diff --check` | **PASS** | Không có lỗi khoảng trắng/xung đột. |
| `python -X utf8 artifacts/local/verification/review_974.py` (Chrome) | **6/6 PASS** | Toàn bộ 6 ca mục `9.76` đều PASS. |
| `python -X utf8 artifacts/local/verification/review_974.py` (Edge) | **6/6 PASS** | Toàn bộ 6 ca mục `9.76` đều PASS. |
| Hồi quy đầy đủ **Chrome** (bản build cuối, hạn chờ cục bộ 90s) | **261/261 PASS** | `31.97s` (gồm ca chính thức `Vá 9.76` mới trong `tests/m2a_cases.js`). |
| Hồi quy đầy đủ **Edge** (bản build cuối, hạn chờ cục bộ 90s) | **261/261 PASS** | `33.31s`. |

### Phần chưa xác minh
- Mức bù `500 ms` khi phát liên tục vẫn là ước lượng cho mốc giây nguyên, chưa đo trực tiếp độ lệch âm thanh trên video cụ thể của người học.
- Dùng lại bằng chứng YouTube thật ở mục `9.75` cho phần 2 và 4; chưa nghe đối chiếu bằng tai trên một tập phim dài có nhiều nhóm ghép Fix 02.

## 3. Câu hỏi cụ thể nhờ Claude rà soát

1. Trong `src/study/learning.js` (`observe`), ngưỡng nhảy gốc `previousMs - sampleMs >= 300 || sampleMs - previousMs > 1500` để cập nhật `watchOffsetFloorMs` có điểm mù nào khi trình phát bị giật/lag > 1,5 giây lúc phát liên tục hay khi tua lùi nhỏ < 300 ms không?
2. Trong `src/study/dictation-groups.js`, việc kiểm tra `preservedGroupIds` theo thứ tự xuất hiện của khóa trong `resume.dictation` và `resume.review.cards` đã đủ an toàn trước mọi dữ liệu cũ chưa (vì mỗi nhóm đã lưu hợp lệ trong cùng `srtVersion` vốn không chồng lấn)?

## 4. Diff đầy đủ mã nguồn và kiểm thử so với `9c08a57`

```diff
diff --git a/src/study/dictation-groups.js b/src/study/dictation-groups.js
index df22949..c8304b3 100644
--- a/src/study/dictation-groups.js
+++ b/src/study/dictation-groups.js
@@ -13,9 +13,19 @@ const GROUP_ID_PATTERN = /^grp:v(\d+):([^+]+(?:\+[^+]+)+)$/;
 const TERMINAL_PUNCTUATION = /[.!?…]["'”’)\]]*$/u;
 const DIALOGUE_MARKER = /^(?:>>|--?|[–—])[ \t]+(?=\S)/u;
 const SPEAKER_PREFIX = /^[\p{L}\p{N}_ .-]{1,24}:[ \t]+\S/u;
+const SOUND_ANNOTATION = /\[[^\]]+\]|\([^)]+\)|[♪♫♬]/u;
 const NEW_TURN_STARTER = /^(?:hey|wait|whoa|oh|well|yeah|yep|yes|no|nope|nah|okay|ok|sorry|excuse|listen|look|actually|anyway)\b/iu;
 const SUBORDINATOR_START = /^(?:if|when|whenever|while|because|although|though|since|unless|until|before|after|whether)\b/iu;
 const CLAUSE_SUBJECT_START = /^(?:i|i'm|i've|i'll|i'd|you|you're|you've|you'll|you'd|we|we're|we've|we'll|we'd|they|they're|they've|they'll|they'd|he|he's|he'd|he'll|she|she's|she'd|she'll|it|it's|it'll|there|there's|that|this|these|those)\b/iu;
+const COMPLEMENT_STARTER = /^(?:what|where|when|why|how|who|whom|whose|which|whether|if|that|to|because|before|after|until|unless|while|although|though|since|about|for|of|with|from|into|onto)\b/u;
+const COMPLEMENT_TAIL_WORDS = new Set([
+  'know', 'knew', 'think', 'thought', 'believe', 'believed', 'hope', 'hoped', 'wish', 'wished',
+  'mean', 'meant', 'say', 'said', 'tell', 'told', 'ask', 'asked', 'wonder', 'wondered',
+  'see', 'saw', 'hear', 'heard', 'feel', 'felt', 'remember', 'remembered', 'forget', 'forgot',
+  'guess', 'suppose', 'realize', 'realized', 'understand', 'understood',
+  'want', 'wanted', 'need', 'needed', 'try', 'tried', 'trying', 'going', 'gonna', 'wanna', 'gotta',
+  'supposed', 'able', 'ready', 'afraid', 'sure', 'glad',
+]);
 const DANGLING_END_WORDS = new Set([
   'a', 'an', 'the', 'my', 'your', 'his', 'her', 'its', 'our', 'their', 'this', 'that', 'these', 'those',
   'to', 'of', 'in', 'on', 'at', 'for', 'with', 'from', 'by', 'about', 'into', 'onto', 'over', 'under',
@@ -146,8 +156,9 @@ export function shouldMergeDictationCues(groupCues, nextCue, options = {}) {
   const nextWords = countWords(nextText);
   if (!prevWords || !nextWords) return false;

-  // Never merge across speaker markers, multi-line turns, or different speakers in translations.
+  // Never merge across speaker markers, multi-line turns, sound/music cues, or different speakers in translations.
   if (hasSpeakerOrTurnBreak(prevText) || hasSpeakerOrTurnBreak(nextText)) return false;
+  if (SOUND_ANNOTATION.test(prevText) || SOUND_ANNOTATION.test(nextText)) return false;
   if (options.translations?.lines) {
     const prevSpeakers = translationSpeakersForCue(options.translations.lines[prevCue.id]?.vi, options.translations.characterRegistry);
     const nextSpeakers = translationSpeakersForCue(options.translations.lines[nextCue.id]?.vi, options.translations.characterRegistry);
@@ -185,8 +196,8 @@ export function shouldMergeDictationCues(groupCues, nextCue, options = {}) {
     if (danglingTail && prevWords <= 9) return true;
   }

-  // Signal 2: Short incomplete fragment continuing into lowercase next line (e.g. "I don't know" + "what to say.").
-  if (nextStartsLower && prevWords <= 7) {
+  // Signal 2: Complement-taking verb/predicate continuing into a lowercase complementizer/wh-clause (e.g. "I don't know" + "what to say.").
+  if (nextStartsLower && COMPLEMENT_TAIL_WORDS.has(tailWord) && COMPLEMENT_STARTER.test(nextText)) {
     return true;
   }

@@ -206,6 +217,7 @@ export function shouldMergeDictationCues(groupCues, nextCue, options = {}) {
  * @param {{
  *   srtVersion?: number,
  *   protectedCueIds?: Iterable<string>,
+ *   preservedGroupIds?: Iterable<string>,
  *   translations?: {lines?: Record<string, {vi?: string}>, characterRegistry?: Record<string, unknown>},
  * }} [options]
  * @returns {DictationItem[]}
@@ -215,14 +227,53 @@ export function buildDictationGroups(cues, options = {}) {
   const srtVersion = Number.isSafeInteger(options.srtVersion) && options.srtVersion >= 1 ? options.srtVersion : 1;
   const protectedCueIds = options.protectedCueIds ? new Set(options.protectedCueIds) : new Set();

+  /** @type {Map<number, {id: string, cueIds: string[]}>} */
+  const preservedByStart = new Map();
+  const reservedCueIds = new Set(protectedCueIds);
+  if (options.preservedGroupIds) {
+    const indexById = new Map(cues.map((cue, idx) => [cue.id, idx]));
+    for (const groupId of options.preservedGroupIds) {
+      if (!isValidDictationKey(groupId, cues, srtVersion)) continue;
+      const parsed = parseDictationGroupId(groupId);
+      if (!parsed) continue;
+      if (parsed.cueIds.some(id => reservedCueIds.has(id))) continue;
+      const firstIndex = indexById.get(parsed.cueIds[0]);
+      if (firstIndex === undefined) continue;
+      preservedByStart.set(firstIndex, { id: groupId, cueIds: parsed.cueIds });
+      for (const id of parsed.cueIds) reservedCueIds.add(id);
+    }
+  }
+
   /** @type {DictationItem[]} */
   const items = [];
   let i = 0;
   while (i < cues.length) {
+    const preserved = preservedByStart.get(i);
+    if (preserved) {
+      const groupCues = cues.slice(i, i + preserved.cueIds.length);
+      const first = groupCues[0];
+      const last = groupCues[groupCues.length - 1];
+      items.push({
+        id: preserved.id,
+        index: items.length + 1,
+        anchorCueId: first.id,
+        cueIds: [...preserved.cueIds],
+        isGroup: true,
+        startMs: first.startMs,
+        endMs: last.endMs,
+        text: groupCues.map(c => normalizeText(c.text)).join(' '),
+      });
+      i += preserved.cueIds.length;
+      continue;
+    }
+
     const groupCues = [cues[i]];
     while (i + groupCues.length < cues.length) {
       const candidate = cues[i + groupCues.length];
-      if (!shouldMergeDictationCues(groupCues, candidate, { protectedCueIds, translations: options.translations })) {
+      if (!shouldMergeDictationCues(groupCues, candidate, {
+        protectedCueIds: reservedCueIds,
+        translations: options.translations,
+      })) {
         break;
       }
       groupCues.push(candidate);
diff --git a/src/study/learning.js b/src/study/learning.js
index 8163cd6..3ec2332 100644
--- a/src/study/learning.js
+++ b/src/study/learning.js
@@ -4,7 +4,7 @@ import { formatTime } from '../video/time.js';
 import { normalizeYouTubeTitle } from '../video/url.js';
 import { renderLearningCaption, setupCaptionSettings } from './captions.js';
 import { analyzeDictation, checkDictation, nextDictationHint } from './dictation.js';
-import { buildDictationGroups, findDictationItem } from './dictation-groups.js';
+import { buildDictationGroups, findDictationItem, parseDictationGroupId } from './dictation-groups.js';
 import { createPracticeDrawer } from './drawer.js';
 import {
   applyAiReviewSuggestion, auditReviewSuggestion, buildReviewQueue, classifyReviewOutcome,
@@ -63,14 +63,20 @@ function hasWholeSecondYouTubeTimestamps(cues, fileName) {

 /**
  * Compensate for whole-second floor truncation in YouTube transcript timestamps
- * during Watch mode so captions do not jump to the next line before speech finishes.
+ * during continuous Watch playback so captions do not jump before speech finishes,
+ * while never shifting backward behind an explicit confirmed seek target (`floorMs`).
+ * @param {Cue[]} cues
+ * @param {number | null} currentMs
+ * @param {string | undefined} fileName
+ * @param {{floorMs?: number | null}} [options]
  */
-export function resolveWatchCaptionCue(cues, currentMs, fileName) {
+export function resolveWatchCaptionCue(cues, currentMs, fileName, options = {}) {
   if (currentMs === null || !Array.isArray(cues) || !cues.length) return null;
   if (!hasWholeSecondYouTubeTimestamps(cues, fileName)) return cueAt(cues, currentMs);
   const firstStart = cues[0].startMs;
-  const shiftedMs = currentMs >= firstStart
-    ? Math.max(firstStart, currentMs - WATCH_YT_CAPTION_OFFSET_MS)
+  const minMs = Number.isFinite(options.floorMs) ? Math.max(firstStart, /** @type {number} */ (options.floorMs)) : firstStart;
+  const shiftedMs = currentMs >= minMs
+    ? Math.max(minMs, currentMs - WATCH_YT_CAPTION_OFFSET_MS)
     : currentMs;
   return cueAt(cues, shiftedMs);
 }
@@ -342,6 +348,7 @@ export function createLearningView({
   let pendingNoteSeek = null;
   let activeNoteSeekLabel = null;
   let retryNoteSeekLabel = null;
+  let watchOffsetFloorMs = null;
   let renderedTime;
   let currentMs = null;
   let canShowVideo = false;
@@ -1153,6 +1160,8 @@ export function createLearningView({
   function dispatchConfirmedNoteSeek(note) {
     const targetMs = note.startMs;
     if (!player.ready || player.isAd === true || !player.seekTo(targetMs / 1000)) return false;
+    watchOffsetFloorMs = targetMs;
+    renderedTime = undefined;
     const label = formatNoteMeta(note);
     hideNotesPanel(false);
     if (currentMs !== null && targetMs === currentMs) {
@@ -2069,7 +2078,9 @@ export function createLearningView({
   function showCaption() {
     if (currentMs !== renderedTime) {
       renderedTime = currentMs;
-      playing = currentMs === null ? null : resolveWatchCaptionCue(cues, currentMs, video?.srt?.fileName);
+      playing = currentMs === null
+        ? null
+        : resolveWatchCaptionCue(cues, currentMs, video?.srt?.fileName, { floorMs: watchOffsetFloorMs });
     }
     const translation = episode && video?.translations?.[episode.id];
     const bilingual = subtitleDisplay.isBilingual();
@@ -2392,6 +2403,7 @@ export function createLearningView({

   function setContext(nextVideo, nextEpisode, nextCues) {
     const videoChanged = video?.videoId !== nextVideo?.videoId;
+    const prevTranslationRef = episode ? video?.translations?.[episode.id] : undefined;
     const nextSavedMode = normalizeMode(nextVideo?.studyProgress?.mode);
     if (videoChanged || (!cues.length && nextCues.length > 0 && mode === 'prepare' && nextSavedMode !== 'prepare')) {
       mode = nextSavedMode;
@@ -2410,6 +2422,7 @@ export function createLearningView({
         renderCaptionVisibilityButton();
       }
       currentMs = null;
+      watchOffsetFloorMs = null;
       renderedTime = undefined;
       playing = null;
       if (savedPositionStatus) {
@@ -2453,15 +2466,19 @@ export function createLearningView({
       draftWrites.clear();
       const sourceCueIds = new Set(cues.map(cue => cue.id));
       const protectedCueIds = new Set();
+      const preservedGroupIds = new Set();
       for (const id of Object.keys(resume?.dictation ?? {})) {
         if (sourceCueIds.has(id)) protectedCueIds.add(id);
+        else if (parseDictationGroupId(id)) preservedGroupIds.add(id);
       }
       for (const id of Object.keys(resume?.review?.cards ?? {})) {
         if (sourceCueIds.has(id)) protectedCueIds.add(id);
+        else if (parseDictationGroupId(id)) preservedGroupIds.add(id);
       }
       dictationItems = buildDictationGroups(cues, {
         srtVersion: episode?.srtVersion ?? 1,
         protectedCueIds,
+        preservedGroupIds,
         translations: episode ? video?.translations?.[episode.id] : undefined,
       });
       spokenSourceSet = new Set(cues.filter(cue => checkDictation(cue.text, '').expectedCount).map(cue => cue.id));
@@ -2504,6 +2521,34 @@ export function createLearningView({
         const cueId = dictationPositions.get(scope);
         renderSelected(findDictationItem(dictationItems, cueId) ?? dictationItems[0]);
       }
+    } else if (cues.length && episode && video?.translations?.[episode.id] !== prevTranslationRef) {
+      // Same-tab translation update: keep every practiced single cue and merged group intact,
+      // while refreshing unpracticed cues against the new speaker information.
+      const sourceCueIds = new Set(cues.map(cue => cue.id));
+      const protectedCueIds = new Set();
+      const preservedGroupIds = new Set();
+      const saved = video?.studyProgress?.episodes?.[episode.id];
+      const resume = saved?.srtVersion === episode.srtVersion ? saved : undefined;
+      for (const id of [
+        ...Object.keys(resume?.dictation ?? {}),
+        ...Object.keys(resume?.review?.cards ?? {}),
+        ...(dictationAttempts.get(scope)?.keys() ?? []),
+        ...Object.keys(currentReviewState().cards ?? {}),
+      ]) {
+        if (sourceCueIds.has(id)) protectedCueIds.add(id);
+        else if (parseDictationGroupId(id)) preservedGroupIds.add(id);
+      }
+      dictationItems = buildDictationGroups(cues, {
+        srtVersion: episode.srtVersion,
+        protectedCueIds,
+        preservedGroupIds,
+        translations: video.translations?.[episode.id],
+      });
+      spokenCues = dictationItems.filter(item => checkDictation(item.text, '').expectedCount).map(item => item.id);
+      spokenSet = new Set(spokenCues);
+      if (selected) {
+        selected = findDictationItem(dictationItems, selected.id) ?? findDictationItem(dictationItems, selected.anchorCueId) ?? dictationItems[0] ?? null;
+      }
     }
     if (video?.srt) {
       episodeSelect.replaceChildren(...video.episodes.filter(item => item.srtVersion === video.srt.version)
@@ -2641,6 +2686,8 @@ export function createLearningView({
     }
     const seekMs = savedPosition.timeMs ?? targetCue.startMs;
     if (!player.ready || player.isAd === true || !player.seekTo(seekMs / 1000)) return;
+    watchOffsetFloorMs = seekMs;
+    renderedTime = undefined;
     renderSelected(findDictationItem(dictationItems, targetCue.id) ?? targetCue);
     if (savedPositionStatus) {
       savedPositionStatus.textContent = `Đã mở vị trí đã lưu: ${episode?.title ?? ''} · Câu ${cues.indexOf(targetCue) + 1}.`;
@@ -2766,6 +2813,8 @@ export function createLearningView({
     if (wasDictating && resumeCue && player.ready && !player.isAd) {
       const durationMs = player.duration !== null && player.duration > 0 ? Math.round(player.duration * 1000) : null;
       const resumeMs = durationMs ? Math.min(resumeCue.endMs, durationMs) : resumeCue.endMs;
+      watchOffsetFloorMs = resumeMs;
+      renderedTime = undefined;
       if (player.playSegment(resumeMs / 1000) && resumeMs !== currentMs) {
         armSeek(currentMs, resumeMs);
       }
@@ -3302,6 +3351,7 @@ export function createLearningView({
   function resetPlayback() {
     viewlog?.resetPlayback?.();
     currentMs = null;
+    watchOffsetFloorMs = null;
     canShowVideo = false;
     closeConfirm();
     clearSeekPending();
@@ -3346,9 +3396,14 @@ export function createLearningView({
     if (event.playerState !== null && !event.isAd) lastPlayerState = event.playerState;
     if (!event.isAd && (event.playerState === 0 || event.playerState === 2)) navigationPausePending = false;
     const wasSeekPending = seekPending;
-    if (event.isAd || event.playerState === 0) currentMs = null;
-    else if (sampleMs !== null) {
+    if (event.isAd || event.playerState === 0) {
+      currentMs = null;
+      watchOffsetFloorMs = null;
+    } else if (sampleMs !== null) {
       currentMs = sampleMs;
+      if (previousMs === null || previousMs - sampleMs >= 300 || sampleMs - previousMs > 1500) {
+        watchOffsetFloorMs = sampleMs;
+      }
       if (seekPending) {
         if (seekMustLeaveOrigin) {
           if (seekOriginMs !== null && Math.abs(sampleMs - seekOriginMs) >= 1000) {
diff --git a/tests/m2a_cases.js b/tests/m2a_cases.js
index 56c759b..dabb5ae 100644
--- a/tests/m2a_cases.js
+++ b/tests/m2a_cases.js
@@ -1625,3 +1625,117 @@ test('Fix 02 tích hợp 2a.3 + 2b.1 + 2b.2: phát trọn đoạn, Enter/💡/
         `Legacy single-cue review must still grade against original cue-2 text: got "${byId('review-outcome-status').textContent}"`);
     });
   }));
+
+test('Vá 9.76: siết điều kiện ghép câu, bảo toàn nhóm đã học khi đổi bản dịch (cùng tab & tải lại) và chọn đúng câu sau khi tua', () =>
+  withStudy(async ({ library, open, emitPlayer }) => {
+    // 1. Tightened Fix 02 rules: reject loose lowercase, reply after auxiliary, and sound annotation with words;
+    //    keep preserved learned groups intact even after stricter rules.
+    for (const pair of [
+      ['we are home', 'the phone is ringing'],
+      ['can you', 'no I cannot'],
+      ['I was just', '[Music] waiting for you'],
+    ]) {
+      const cues = parseSrt(makeSrt(pair)).cues;
+      equal(buildDictationGroups(cues).map(it => it.id), ['cue-1', 'cue-2']);
+    }
+    const alreadyLearned = buildDictationGroups(
+      parseSrt(makeSrt(['we are home', 'the phone is ringing', 'and then we left.'])).cues,
+      { srtVersion: 1, preservedGroupIds: ['grp:v1:cue-1+cue-2'] },
+    );
+    equal(alreadyLearned.map(it => it.id), ['grp:v1:cue-1+cue-2', 'cue-3']);
+
+    // 2. Preserving learned group draft & review card across speaker-splitting translation import (reload + same tab).
+    await library.upsertVideo(VIDEO_A);
+    await library.saveVideoSrt(VIDEO_A, parseSrt(makeSrt(['I was very', 'happy.', 'Then I left.'])));
+    const { activeEpisodeId: epA } = await library.saveEpisode(VIDEO_A, { title: 'Preserve Group', startCueId: 'cue-1', endCueId: 'cue-3' });
+    const grpId = 'grp:v1:cue-1+cue-2';
+    await library.saveStudyProgress(VIDEO_A, {
+      episodeId: epA,
+      srtVersion: 1,
+      mode: 'dictation',
+      dictationCueId: grpId,
+      dictationAttempt: { cueId: grpId, value: 'I was ve' },
+      reviewUpdate: { cueId: grpId, starred: true },
+    });
+    const exp = await library.createTranslationExport(VIDEO_A, { episodeId: epA, schemaVersion: 2 });
+    await library.saveEpisodeTranslations(VIDEO_A, {
+      episodeId: epA,
+      rawText: JSON.stringify({
+        episodeId: epA,
+        exportId: exp.translationExports.at(-1).exportId,
+        part: 1,
+        characters: {
+          Anais: { role: 'Main', pronouns: 'em', color: '#A8D5FF' },
+          Darwin: { role: 'Main', pronouns: 'anh', color: '#FFD5AA' },
+        },
+        lines: [
+          { id: 'cue-1', vi: 'Anais: Em đã rất' },
+          { id: 'cue-2', vi: 'Darwin: vui.' },
+          { id: 'cue-3', vi: 'Darwin: Rồi em đi.' },
+        ],
+      }),
+    });
+    await open(async (page) => {
+      const doc = page.document;
+      const byId = id => doc.getElementById(id);
+      await waitFor(doc, () => !byId('learning-modes').hidden && byId('player-embed').firstElementChild);
+      if (byId('learning-sidebar').hidden) byId('learning-drawer-toggle').click();
+      equal([byId('learning-position').textContent, byId('learning-draft').value], ['1 / 2', 'I was ve']);
+      byId('mode-review').click();
+      equal(byId('learning-position').textContent, '1 / 1');
+    });
+
+    // 3. Confirmed saved-position seek, native scrub, continuous play without jumping backward, and exact SRT.
+    await library.upsertVideo(VIDEO_B);
+    const ytAdjacent = parseSrt([
+      '1\n00:00:02,000 --> 00:00:04,000\nFirst.',
+      '2\n00:00:04,000 --> 00:00:06,000\nSecond.',
+      '3\n00:00:06,000 --> 00:00:08,000\nThird.',
+    ].join('\n\n'));
+    await library.saveVideoSrt(VIDEO_B, ytAdjacent, { fileName: YOUTUBE_TRANSCRIPT_LABEL });
+    const { activeEpisodeId: epB } = await library.saveEpisode(VIDEO_B, { title: 'Seek Target', startCueId: 'cue-1', endCueId: 'cue-3' });
+    await library.saveStudyProgress(VIDEO_B, {
+      episodeId: epB,
+      srtVersion: 1,
+      mode: 'understand',
+      cueId: 'cue-2',
+      savedPosition: { episodeId: epB, srtVersion: 1, cueId: 'cue-2', timeMs: 4000 },
+    });
+    await open(async (page) => {
+      const doc = page.document;
+      const byId = id => doc.getElementById(id);
+      await waitFor(doc, () => !byId('learning-modes').hidden && byId('player-embed').firstElementChild);
+      byId('library-toggle').click();
+      const btnB = [...byId('video-library').querySelectorAll('button')].find(b => b.textContent.includes(VIDEO_B));
+      btnB.click();
+      await waitFor(doc, () => byId('video-id').textContent === VIDEO_B && !byId('watch-bar').hidden);
+      emitPlayer(page, { event: 'onReady' });
+      const time = (t, playerState = 2) => emitPlayer(page, {
+        event: 'infoDelivery',
+        info: { currentTime: t, duration: 12, playerState, videoData: { video_id: VIDEO_B } },
+      });
+      time(2.5, 2);
+      byId('restore-position').click();
+      // Stale tick before destination confirms, then exact 4.0s confirmation -> caption, Note & Luyện đoạn này all target cue-2!
+      time(2.6, 2);
+      time(4.0, 2);
+      equal(byId('learning-caption').textContent, 'Second.');
+      // Continuing playback forward from 4.0s never jumps backward to cue-1, and holds cue-2 across continuous boundary 6.2s -> cue-3 at 6.5s.
+      time(4.2, 1);
+      equal(byId('learning-caption').textContent, 'Second.');
+      time(5.8, 1);
+      time(6.2, 1);
+      equal(byId('learning-caption').textContent, 'Second.');
+      time(6.5, 1);
+      equal(byId('learning-caption').textContent, 'Third.');
+      // Native YouTube backward scrub to 4.0s lands immediately on cue-2 and practice-here opens 2 / 3.
+      time(4.0, 2);
+      equal(byId('learning-caption').textContent, 'Second.');
+      byId('note-quick-save').click();
+      await waitFor(doc, () => byId('note-quick-status').textContent === 'Đã ghi dấu');
+      byId('practice-here').click();
+      equal(byId('learning-position').textContent, '2 / 3');
+    });
+    const savedNotes = (await library.getVideo(VIDEO_B)).notes ?? {};
+    expect(Boolean(savedNotes[`${epB}/1/cue-2`]), 'Quick Note at confirmed seek 4.0s must save cue-2');
+  }));
```
