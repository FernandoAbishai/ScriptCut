import type { Chapter, ClipSuggestion, DeletedRange, Word } from '../types/project';
import { getPlayableSegments } from './playback';

export function normalizeChapters(value: unknown): Chapter[] {
  if (!Array.isArray(value)) return [];
  const ids = new Set<string>();
  const times = new Set<number>();
  const result: Chapter[] = [];
  for (const item of value) {
    if (!item || typeof item.id !== 'string' || !item.id.trim() || ids.has(item.id)
      || !Number.isFinite(item.time) || item.time < 0 || typeof item.title !== 'string') continue;
    const title = item.title.replace(/\s+/g, ' ').trim().slice(0, 100);
    const time = Math.round(item.time * 1000) / 1000;
    if (!title || !Number.isFinite(time) || times.has(time)) continue;
    ids.add(item.id);
    times.add(time);
    result.push({ id: item.id, time, title });
  }
  return result.sort((a, b) => a.time - b.time);
}

export function formatTimecode(seconds: number, tenths = false) {
  const ticks = Math.floor(Math.max(0, Number.isFinite(seconds) ? seconds : 0) * 10 + 1e-6);
  const hours = Math.floor(ticks / 36000);
  const minutes = Math.floor(ticks / 600) % 60;
  const secs = Math.floor(ticks / 10) % 60;
  return (hours ? hours + ':' : '') + String(minutes).padStart(2, '0') + ':' +
    String(secs).padStart(2, '0') + (tenths ? '.' + ticks % 10 : '');
}

export type ChapterEntry = Chapter & {
  editedTime: number | null;
  end: number;
};

// Markers stay on the source. A cut hides its markers until restored.
// Only surviving markers delimit the next chapter in the edited program.
export function getChapterEntries(chapters: Chapter[], duration: number, cuts: DeletedRange[]): ChapterEntry[] {
  const kept = getPlayableSegments(duration, cuts);
  const durationMs = Math.round(kept.reduce((sum, span) => sum + (span.end - span.start), 0) * 1000);
  let segment = 0;
  let elapsed = 0;
  let previous: ChapterEntry | undefined;
  return chapters.map((chapter) => {
    while (kept[segment] && kept[segment].end <= chapter.time) {
      elapsed += kept[segment].end - kept[segment].start;
      segment++;
    }
    const span = kept[segment];
    const startMs = span && chapter.time >= span.start
      ? Math.round((elapsed + chapter.time - span.start) * 1000)
      : null;
    // The output container stores milliseconds. Never emit an empty chapter.
    const editedTime = startMs !== null && startMs < durationMs && previous?.editedTime !== startMs / 1000
      ? startMs / 1000 : null;
    const entry = { ...chapter, editedTime, end: duration };
    if (editedTime !== null) {
      if (previous) previous.end = chapter.time;
      previous = entry;
    }
    return entry;
  });
}

export function getEmbeddedChapters(entries: ChapterEntry[]) {
  return entries.flatMap(({ editedTime, title }) =>
    editedTime === null ? [] : [{ start_ms: Math.round(editedTime * 1000), title }],
  );
}

export function formatChapterList(entries: ChapterEntry[]) {
  const bySecond = new Map<number, string[]>();
  for (const entry of entries) {
    if (entry.editedTime === null) continue;
    const second = Math.floor(entry.editedTime);
    const titles = bySecond.get(second) ?? [];
    titles.push(entry.title);
    bySecond.set(second, titles);
  }
  const lines = Array.from(bySecond, ([seconds, titles]) => formatTimecode(seconds) + ' ' + titles.join(' / '));
  if (lines.length && !bySecond.has(0)) lines.unshift('00:00 Intro');
  return lines.join('\n');
}

export function chapterToClip(entry: ChapterEntry, words: Word[], deletedIndices: Set<number>): ClipSuggestion | null {
  if (entry.editedTime === null) return null;
  let start = -1;
  let end = -1;
  for (let index = 0; index < words.length; index++) {
    const word = words[index];
    if (word.start >= entry.end) break;
    if (word.end <= entry.time || deletedIndices.has(index)) continue;
    if (start === -1) start = index;
    end = index;
  }
  if (start === -1) return null;
  return {
    startTime: entry.time, endTime: entry.end,
    startWordIndex: start, endWordIndex: end,
    title: entry.title, reason: 'Created from a chapter',
  };
}
