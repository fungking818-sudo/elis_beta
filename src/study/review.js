// @ts-check

/**
 * Local spaced-repetition review queue and scheduler (Đợt 2b.2).
 *
 * Default daily caps:
 * - MAX_NEW_PER_DAY = 5 new cues/day
 * - MAX_REVIEW_PER_DAY = 10 due review cues/day
 *
 * Default interval ladder (days): [1, 3, 7, 14, 30]
 * - New cue, independent pass (no hints): stage 1 -> 3 days
 * - New cue, pass with letter hint (💡) or fail / full-word reveal (👁): stage 0 -> 1 day
 * - Scheduled cue, independent pass (no hints): stage + 1 (1 -> 3 -> 7 -> 14 -> 30 days)
 * - Scheduled cue, pass with letter hint (💡, no 👁): hold current stage (min 1 day, does not expand)
 * - Scheduled cue, fail or full-word reveal (👁): reset to stage 0 -> 1 day
 */

export const MAX_NEW_PER_DAY = 5;
export const MAX_REVIEW_PER_DAY = 10;
export const MAX_REVIEW_AI_CANDIDATES = 20;
export const REVIEW_INTERVAL_DAYS = Object.freeze([1, 3, 7, 14, 30]);

const DATE_KEY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

/** @param {Date} [date] */
export function localDateKey(date = new Date()) {
  const year = String(date.getFullYear()).padStart(4, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/** @param {unknown} value */
export function isValidDateKey(value) {
  if (typeof value !== 'string') return false;
  const match = DATE_KEY_PATTERN.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const check = new Date(Date.UTC(year, month - 1, day));
  return check.getUTCFullYear() === year && check.getUTCMonth() === month - 1 && check.getUTCDate() === day;
}

/** @param {string} dateKey @param {number} days */
export function addDays(dateKey, days) {
  if (!isValidDateKey(dateKey) || !Number.isSafeInteger(days)) {
    throw new Error('Ngày ôn tập không hợp lệ.');
  }
  const [year, month, day] = dateKey.split('-').map(Number);
  const next = new Date(Date.UTC(year, month - 1, day + days));
  return `${String(next.getUTCFullYear()).padStart(4, '0')}-${String(next.getUTCMonth() + 1).padStart(2, '0')}-${String(next.getUTCDate()).padStart(2, '0')}`;
}

/**
 * @param {{complete: boolean, usedLetterHint?: boolean, usedWordReveal?: boolean}} input
 * @returns {'pass' | 'hint' | 'fail'}
 */
export function classifyReviewOutcome({ complete, usedLetterHint = false, usedWordReveal = false }) {
  if (!complete || usedWordReveal) return 'fail';
  if (usedLetterHint) return 'hint';
  return 'pass';
}

/**
 * @param {import('../storage/library.js').StoredReviewCard | undefined} card
 * @param {{outcome: 'pass' | 'hint' | 'fail', today: string}} input
 * @returns {import('../storage/library.js').StoredReviewCard}
 */
export function scheduleReviewCard(card, { outcome, today }) {
  if (!isValidDateKey(today)) throw new Error('Ngày ôn tập không hợp lệ.');
  const isNew = typeof card?.stage !== 'number' || !card?.nextDueDay;
  const currentStage = isNew ? -1 : Math.max(0, Math.min(card.stage, REVIEW_INTERVAL_DAYS.length - 1));
  let nextStage;
  if (outcome === 'fail') {
    nextStage = 0;
  } else if (outcome === 'hint') {
    nextStage = isNew ? 0 : currentStage;
  } else {
    nextStage = isNew ? 1 : Math.min(currentStage + 1, REVIEW_INTERVAL_DAYS.length - 1);
  }
  const intervalDays = REVIEW_INTERVAL_DAYS[nextStage];
  const nextDueDay = addDays(today, intervalDays);
  return {
    ...(card?.starred ? { starred: true } : {}),
    ...(card?.suspect ? { suspect: true } : {}),
    stage: nextStage,
    intervalDays,
    nextDueDay,
    lastReviewedDay: today,
    reviewCount: (card?.reviewCount ?? 0) + 1,
    lastOutcome: outcome,
  };
}

/** @param {Record<string, {letters: number, revealed?: boolean}> | undefined} hints */
export function summarizeHints(hints) {
  let revealedCount = 0;
  let totalLetters = 0;
  for (const entry of Object.values(hints ?? {})) {
    if (!entry) continue;
    if (entry.revealed) revealedCount++;
    totalLetters += entry.letters ?? 0;
  }
  return { revealedCount, totalLetters, usedHints: revealedCount > 0 || totalLetters > 0 };
}

/** @param {import('../storage/library.js').DictationResultSummary | undefined} summary */
export function countSummaryErrors(summary) {
  if (!summary) return 0;
  return (summary.wrongWords ?? 0) + (summary.missingWords ?? 0)
    + (summary.extraWords ?? 0) + (summary.punctuationErrors ?? 0);
}

/**
 * Legacy or summary-only records lack per-word error indices.
 * Never guess which word was wrong — always fall back to full-sentence dictation.
 * @param {import('../storage/library.js').StoredDictationAttempt | undefined} attempt
 */
export function isLegacySummaryOnly(attempt) {
  if (!attempt) return true;
  return !Array.isArray(/** @type {any} */ (attempt).wrongWordIndices);
}

/**
 * @param {import('../storage/library.js').StoredDictationAttempt | undefined} attempt
 * @param {import('../storage/library.js').StoredReviewCard | undefined} card
 */
export function isEligibleNewReviewCandidate(attempt, card) {
  if (card?.suspect) return false;
  if (card?.nextDueDay) return false;
  if (card?.starred) return true;
  if (!attempt) return false;
  if (attempt.skipped) return true;
  if (summarizeHints(attempt.hints).usedHints) return true;
  if (attempt.firstResult) {
    return !attempt.firstResult.complete || countSummaryErrors(attempt.firstResult) > 0;
  }
  return false;
}

/**
 * @typedef {{
 *   cue: import('../subtitles/srt.js').Cue,
 *   kind: 'due' | 'new',
 *   starred: boolean,
 *   fullSentenceMode: true,
 *   legacySummaryOnly: boolean,
 *   card?: import('../storage/library.js').StoredReviewCard,
 *   attempt?: import('../storage/library.js').StoredDictationAttempt,
 * }} ReviewQueueItem
 */

/**
 * Build today's local review queue for an episode.
 * Priority: starred due -> starred new -> due -> new.
 * Suspect cues (nghi sai phụ đề) are separated out of the normal queue.
 *
 * @param {{
 *   cues: import('../subtitles/srt.js').Cue[],
 *   dictation?: Record<string, import('../storage/library.js').StoredDictationAttempt>,
 *   review?: import('../storage/library.js').StudyEpisodeReview,
 *   today: string,
 *   maxNew?: number,
 *   maxReview?: number,
 * }} input
 */
export function buildReviewQueue({
  cues,
  dictation = {},
  review,
  today,
  maxNew = MAX_NEW_PER_DAY,
  maxReview = MAX_REVIEW_PER_DAY,
}) {
  const cards = review?.cards ?? {};
  const todayStats = review?.daily?.[today] ?? { newCount: 0, reviewCount: 0 };
  const newDoneToday = todayStats.newCount ?? 0;
  const reviewDoneToday = todayStats.reviewCount ?? 0;
  const dueBudget = Math.max(0, maxReview - reviewDoneToday);
  const newBudget = Math.max(0, maxNew - newDoneToday);

  /** @type {import('../subtitles/srt.js').Cue[]} */
  const suspectCues = [];
  /** @type {Array<ReviewQueueItem & {order: number, dueDay: string, intervalDays: number}>} */
  const dueCandidates = [];
  /** @type {Array<ReviewQueueItem & {order: number, revealedCount: number, totalLetters: number, firstErrors: number, skipped: number}>} */
  const newCandidates = [];

  for (const [order, cue] of cues.entries()) {
    const card = cards[cue.id];
    const attempt = dictation[cue.id];
    if (card?.suspect) {
      suspectCues.push(cue);
      continue;
    }
    if (card?.lastReviewedDay === today) continue;

    if (card?.nextDueDay) {
      if (card.nextDueDay <= today) {
        dueCandidates.push({
          cue,
          kind: 'due',
          starred: Boolean(card.starred),
          fullSentenceMode: true,
          legacySummaryOnly: isLegacySummaryOnly(attempt),
          card,
          attempt,
          order,
          dueDay: card.nextDueDay,
          intervalDays: card.intervalDays ?? REVIEW_INTERVAL_DAYS[0],
        });
      }
      continue;
    }

    if (isEligibleNewReviewCandidate(attempt, card)) {
      const hintStats = summarizeHints(attempt?.hints);
      newCandidates.push({
        cue,
        kind: 'new',
        starred: Boolean(card?.starred),
        fullSentenceMode: true,
        legacySummaryOnly: isLegacySummaryOnly(attempt),
        card,
        attempt,
        order,
        revealedCount: hintStats.revealedCount,
        totalLetters: hintStats.totalLetters,
        firstErrors: countSummaryErrors(attempt?.firstResult),
        skipped: attempt?.skipped ? 1 : 0,
      });
    }
  }

  dueCandidates.sort((a, b) =>
    Number(b.starred) - Number(a.starred)
    || a.dueDay.localeCompare(b.dueDay)
    || a.intervalDays - b.intervalDays
    || a.order - b.order);

  newCandidates.sort((a, b) =>
    Number(b.starred) - Number(a.starred)
    || b.revealedCount - a.revealedCount
    || b.totalLetters - a.totalLetters
    || b.firstErrors - a.firstErrors
    || b.skipped - a.skipped
    || a.order - b.order);

  const selectedDue = dueCandidates.slice(0, dueBudget);
  const selectedNew = newCandidates.slice(0, newBudget);

  /** @type {ReviewQueueItem[]} */
  const queue = [
    ...selectedDue.filter(item => item.starred),
    ...selectedNew.filter(item => item.starred),
    ...selectedDue.filter(item => !item.starred),
    ...selectedNew.filter(item => !item.starred),
  ].map(({ cue, kind, starred, fullSentenceMode, legacySummaryOnly, card, attempt }) => ({
    cue, kind, starred, fullSentenceMode, legacySummaryOnly, card, attempt,
  }));

  return {
    queue,
    dueTotal: dueCandidates.length,
    newTotal: newCandidates.length,
    dueDoneToday: reviewDoneToday,
    newDoneToday,
    maxReview,
    maxNew,
    suspectCues,
  };
}

/**
 * Collect a bounded finite batch of eligible review candidates (non-suspect, not reviewed today)
 * with temporary batch IDs (`c1`..`cN`) for optional Google AI ranking suggestions.
 * Never includes videoId, episodeId, cueId, translations, or suspect cues in the AI payload.
 *
 * @param {{
 *   cues: import('../subtitles/srt.js').Cue[],
 *   dictation?: Record<string, import('../storage/library.js').StoredDictationAttempt>,
 *   review?: import('../storage/library.js').StudyEpisodeReview,
 *   today: string,
 *   maxNew?: number,
 *   maxReview?: number,
 *   maxBatchSize?: number,
 * }} input
 */
export function collectReviewCandidateBatch({
  cues,
  dictation = {},
  review,
  today,
  maxNew = MAX_NEW_PER_DAY,
  maxReview = MAX_REVIEW_PER_DAY,
  maxBatchSize = MAX_REVIEW_AI_CANDIDATES,
}) {
  const local = buildReviewQueue({ cues, dictation, review, today, maxNew, maxReview });
  const localQueue = local.queue;
  const dueBudget = Math.max(0, maxReview - local.dueDoneToday);
  const newBudget = Math.max(0, maxNew - local.newDoneToday);
  const candidates = localQueue.slice(0, Math.max(1, maxBatchSize)).map((item, idx) => {
    const hints = summarizeHints(item.attempt?.hints);
    return {
      tempId: `c${idx + 1}`,
      item,
      stats: {
        kind: item.kind,
        starred: item.starred,
        stage: typeof item.card?.stage === 'number' ? item.card.stage : null,
        firstAttemptErrors: countSummaryErrors(item.attempt?.firstResult),
        letterHintsUsed: hints.totalLetters,
        wordRevealsUsed: hints.revealedCount,
        skipped: Boolean(item.attempt?.skipped),
        attempts: item.attempt?.attempts ?? 0,
      },
    };
  });

  const signature = JSON.stringify({
    today,
    dueBudget,
    newBudget,
    queue: localQueue.map(({ cue, kind, starred }) => [
      cue.id, cue.text, cue.startMs, cue.endMs, kind, starred,
    ]),
    stats: candidates.map(({ stats }) => stats),
  });

  return {
    today,
    dueBudget,
    newBudget,
    candidates,
    validTempIds: candidates.map(c => c.tempId),
    localQueue,
    signature,
  };
}

/** @param {Pick<ReviewQueueItem, 'kind' | 'starred'>} item */
function reviewTier(item) {
  if (item.starred) return item.kind === 'due' ? 0 : 1;
  return item.kind === 'due' ? 2 : 3;
}

/**
 * Rank the selected queue within its priority tiers. Cues the AI did not rank
 * keep their local order within each tier.
 *
 * @param {{
 *   batch: ReturnType<typeof collectReviewCandidateBatch>,
 *   orderedItems: Array<{tempId: string, reasonVi: string}>,
 * }} input
 */
export function applyAiReviewSuggestion({ batch, orderedItems }) {
  const cueIdsByTempId = new Map(batch.candidates.map(({ tempId, item }) => [tempId, item.cue.id]));
  const ranks = new Map();
  for (const [rank, { tempId }] of orderedItems.entries()) {
    const cueId = cueIdsByTempId.get(tempId);
    if (cueId !== undefined && !ranks.has(cueId)) ranks.set(cueId, rank);
  }

  const rankOf = (item) => ranks.get(item.cue.id) ?? orderedItems.length;
  return batch.localQueue.slice().sort((a, b) =>
    reviewTier(a) - reviewTier(b) || rankOf(a) - rankOf(b));
}

const AUDIO_CLAIM_PATTERN = /(phát âm|nuốt âm|nối âm|giọng đọc|ngữ điệu|trọng âm âm thanh|nghe không rõ giọng|pronunciation|accent|connected speech)/iu;
const ERROR_CLAIM_PATTERN = /(nhiều lỗi|sai nhiều|nghe sai|gõ sai|dùng gợi ý|lộ từ)/iu;

/**
 * Audit AI's candidate ordering & reasons against the local scheduler's measured data
 * so the learner sees clearly what is data-backed and what lacks evidence or was clamped by Elis.
 *
 * @param {{
 *   batch: ReturnType<typeof collectReviewCandidateBatch>,
 *   orderedItems: Array<{tempId: string, reasonVi: string}>,
 * }} input
 */
export function auditReviewSuggestion({ batch, orderedItems }) {
  const byId = new Map(batch.candidates.map(c => [c.tempId, c]));
  const appliedQueue = applyAiReviewSuggestion({ batch, orderedItems });
  const localIds = batch.localQueue.map(i => i.cue.id);
  const appliedIds = appliedQueue.map(i => i.cue.id);
  const reorderedCount = appliedIds.filter((id, idx) => localIds[idx] !== id).length;

  /** @type {string[]} */
  const helpful = [];
  /** @type {string[]} */
  const ungrounded = [];

  let groundedCount = 0;
  let audioClaims = 0;
  let zeroErrorClaims = 0;
  let tierViolations = 0;

  let maxTierSeen = -1;
  for (const item of orderedItems) {
    const cand = byId.get(item.tempId);
    if (!cand) continue;
    const t = reviewTier(cand.stats);
    if (t < maxTierSeen) tierViolations++;
    else maxTierSeen = t;

    const hasMeasuredEvidence = cand.stats.firstAttemptErrors > 0
      || cand.stats.wordRevealsUsed > 0
      || cand.stats.letterHintsUsed > 0
      || cand.stats.skipped
      || cand.stats.starred
      || cand.stats.kind === 'due';
    if (hasMeasuredEvidence) groundedCount++;

    if (AUDIO_CLAIM_PATTERN.test(item.reasonVi)) {
      audioClaims++;
    }
    if (ERROR_CLAIM_PATTERN.test(item.reasonVi)
      && cand.stats.firstAttemptErrors === 0
      && cand.stats.wordRevealsUsed === 0
      && cand.stats.letterHintsUsed === 0
      && !cand.stats.skipped) {
      zeroErrorClaims++;
    }
  }

  helpful.push(`Có ${groundedCount}/${orderedItems.length} mục gắn với dữ liệu lỗi/gợi ý/đánh sao hoặc lịch đến hạn tại máy.`);
  if (reorderedCount > 0) {
    helpful.push(`Khi áp dụng, Elis chỉ đổi vị trí ${reorderedCount} mục trong các nhóm được phép (giữ nguyên trần ${batch.dueBudget} ôn / ${batch.newBudget} mới còn lại hôm nay).`);
  } else {
    helpful.push('Thứ tự sau khi giữ ưu tiên đánh sao và lịch đến hạn khớp với danh sách tại máy.');
  }

  if (audioClaims > 0) {
    ungrounded.push(`AI nhắc tới phát âm/nối âm ở ${audioClaims} mục dù Elis không gửi tệp âm thanh — nhận xét này thiếu căn cứ.`);
  }
  if (zeroErrorClaims > 0) {
    ungrounded.push(`AI nêu lỗi nghe/gợi ý ở ${zeroErrorClaims} mục chưa ghi nhận lỗi hoặc gợi ý nào tại máy.`);
  }
  if (tierViolations > 0) {
    ungrounded.push('AI xếp câu mới hoặc câu thường lên trước câu đánh sao/đến hạn — Elis đã giữ nguyên ưu tiên đánh sao và lịch đến hạn.');
  }
  if (!ungrounded.length) {
    ungrounded.push('Không phát hiện nhận xét vượt quá dữ liệu chữ và thống kê lỗi đã gửi; lịch ôn và điểm vẫn do Elis quản lý tại máy.');
  }

  return {
    appliedQueue,
    helpful,
    ungrounded,
  };
}
