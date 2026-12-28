import type { ClipSuggestion, DeletedRange, Word } from '../../types/project';
import { getPlayableSegments } from '../../utils/playback';

type Phrase = {
  first: number;
  last: number;
  start: number;
  end: number;
  sentenceEnd: boolean;
  startsCleanly: boolean;
  block: number;
};

function getPhrases(words: Word[], cuts: DeletedRange[], target: number) {
  const phrases: Phrase[] = [];
  const kept = getPlayableSegments(words[words.length - 1]?.end ?? 0, cuts);
  const deleted = new Set(cuts.flatMap((cut) => cut.wordIndices));
  let span = 0;
  let offset = 0;
  let block = 0;
  let previousSpeaker: string | undefined;
  for (let index = 0; index < words.length; index++) {
    const word = words[index];
    if (deleted.has(index) || !word.word.trim() || !(word.end > word.start)) continue;
    while (kept[span] && kept[span].end <= word.start) {
      offset += kept[span].end - kept[span].start;
      span++;
    }
    const range = kept[span];
    if (!range || word.start < range.start || word.end > range.end) continue;
    const start = offset + word.start - range.start;
    const end = offset + word.end - range.start;
    const previous = phrases[phrases.length - 1];
    const gap = previous ? start - previous.end : 0;
    if (gap > 2.5) block++;
    const boundary = !previous || previous.sentenceEnd || gap >= 0.55 || previousSpeaker !== word.speaker;
    const sentenceEnd = /[.!?…。！？]["')”’»]*$/u.test(word.word.trim());
    // Bound phrase length for unpunctuated transcripts as well.
    if (boundary || previous.last !== index - 1 || end - previous.start > target / 2) {
      phrases.push({ first: index, last: index, start, end, sentenceEnd, startsCleanly: boundary, block });
    } else {
      previous.last = index;
      previous.end = end;
      previous.sentenceEnd = sentenceEnd;
    }
    previousSpeaker = word.speaker;
  }
  return phrases;
}

function overlaps(a: ClipSuggestion, b: ClipSuggestion) {
  return a.startTime < b.endTime && b.startTime < a.endTime;
}

// A structural pass over local word timings. No provider or topic model.
// Score the best window starting at each phrase, then keep disjoint picks.
export function findLocalMoments(
  words: Word[], cuts: DeletedRange[], existing: ClipSuggestion[], target: 15 | 30 | 60,
): ClipSuggestion[] {
  const phrases = getPhrases(words, cuts, target);
  const candidates: { score: number; moment: ClipSuggestion }[] = [];
  const total = phrases[phrases.length - 1]?.end - phrases[0]?.start;
  const minimum = Math.min(target * 0.55, total * 0.85);
  for (let i = 0; i < phrases.length; i++) {
    const first = phrases[i];
    let best: { score: number; moment: ClipSuggestion } | undefined;
    for (let j = i; j < Math.min(phrases.length, i + 120); j++) {
      const last = phrases[j];
      const duration = last.end - first.start;
      if (first.block !== last.block || duration > target * 1.3) break;
      if (duration < Math.max(1, minimum) || last.last - first.first < 2) continue;
      const complete = last.sentenceEnd || !phrases[j + 1] || phrases[j + 1].block !== first.block;
      const score = (first.startsCleanly ? 0.32 : 0) + (complete ? 0.38 : 0)
        - Math.abs(duration - target) / target;
      if (best && best.score >= score) continue;
      const moment = {
        startWordIndex: first.first, endWordIndex: last.last,
        startTime: words[first.first].start, endTime: words[last.last].end,
        duration: Math.round(duration * 1000) / 1000,
        title: words.slice(first.first, Math.min(first.last + 1, first.first + 8))
          .map((word) => word.word.trim()).join(' '),
        reason: (complete ? 'Ends at a sentence or pause' : 'Timed to the transcript') +
          ' · ' + target + 's target, on device',
      };
      if (!existing.some((other) => overlaps(moment, other))) best = { score, moment };
    }
    if (best) candidates.push(best);
  }
  const selected: ClipSuggestion[] = [];
  for (const { moment } of candidates.sort((a, b) => b.score - a.score || a.moment.startTime - b.moment.startTime)) {
    if (selected.some((other) => overlaps(moment, other))) continue;
    selected.push(moment);
    if (selected.length === 5) break;
  }
  return selected.sort((a, b) => a.startTime - b.startTime);
}
