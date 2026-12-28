import type { DeletedRange, EditOperation } from '../types/project';

export type SeekDirection = 'forward' | 'backward';
type TimeRange = Pick<DeletedRange, 'start' | 'end'>;

export interface PlaybackTimeState {
  sourceTime: number;
  previewTime: number;
  sourceDuration: number;
  previewDuration: number;
  progress: number;
}

// Construct once for a timeline revision. Playback only needs a binary search
// through the cuts, even when the project contains thousands of edits.
export function createPlaybackClock(duration: number, ranges: TimeRange[], previewCuts: boolean) {
  const sourceDuration = Math.max(0, Number.isFinite(duration) ? duration : 0);
  let removed = 0;
  const cuts = (previewCuts ? normalizeDeletedRanges(sourceDuration, ranges) : []).map((range) => {
    const editedStart = range.start - removed;
    removed += range.end - range.start;
    return { ...range, editedStart, removed };
  });
  const previewDuration = Math.max(0, sourceDuration - removed);

  function currentCut(time: number, edited = false) {
    let left = 0;
    let right = cuts.length;
    while (left < right) {
      const mid = Math.floor((left + right) / 2);
      const start = edited ? cuts[mid].editedStart : cuts[mid].start;
      if (start <= time) left = mid + 1;
      else right = mid;
    }
    return cuts[left - 1];
  }

  function seek(time: number, direction: SeekDirection) {
    const bounded = clamp(time, 0, sourceDuration);
    const cut = currentCut(bounded);
    if (!cut || bounded >= cut.end) return bounded;
    return direction === 'backward' ? cut.start : cut.end;
  }

  function toSource(time: number) {
    const bounded = clamp(time, 0, previewDuration);
    const cut = currentCut(bounded, true);
    // A boundary shared by two kept spans starts playback on the right.
    return Math.min(sourceDuration, cut ? cut.end + (bounded - cut.editedStart) : bounded);
  }

  function at(time: number): PlaybackTimeState {
    const sourceTime = clamp(time, 0, sourceDuration);
    const cut = currentCut(sourceTime);
    const previewTime = cut ? Math.max(cut.editedStart, sourceTime - cut.removed) : sourceTime;
    return {
      sourceTime, previewTime, sourceDuration, previewDuration,
      progress: previewDuration > 0 ? clamp(previewTime / previewDuration, 0, 1) : 0,
    };
  }

  return { at, seek, toSource, previewDuration };
}

export function getPlayableSeekTime(
  time: number,
  deletedRanges: TimeRange[],
  previewCuts: boolean,
  direction: SeekDirection,
) {
  return createPlaybackClock(Number.MAX_SAFE_INTEGER, deletedRanges, previewCuts).seek(time, direction);
}

export function getPreviewDuration(sourceDuration: number, deletedRanges: TimeRange[], previewCuts: boolean) {
  return createPlaybackClock(sourceDuration, deletedRanges, previewCuts).previewDuration;
}

export function getPlaybackTimeState(
  sourceTime: number, sourceDuration: number, deletedRanges: TimeRange[], previewCuts: boolean,
) {
  return createPlaybackClock(sourceDuration, deletedRanges, previewCuts).at(sourceTime);
}

export function sourceToPreviewTime(
  sourceTime: number, sourceDuration: number, deletedRanges: TimeRange[], previewCuts: boolean,
) {
  return getPlaybackTimeState(sourceTime, sourceDuration, deletedRanges, previewCuts).previewTime;
}

export function previewToSourceTime(
  previewTime: number, sourceDuration: number, deletedRanges: TimeRange[], previewCuts: boolean,
) {
  return createPlaybackClock(sourceDuration, deletedRanges, previewCuts).toSource(previewTime);
}

export function getPlayableSegments(sourceDuration: number, deletedRanges: TimeRange[]) {
  const merged = normalizeDeletedRanges(sourceDuration, deletedRanges);
  const segments: TimeRange[] = [];
  let cursor = 0;

  for (const range of merged) {
    if (range.start > cursor) segments.push({ start: cursor, end: range.start });
    cursor = Math.max(cursor, range.end);
  }

  if (cursor < sourceDuration) segments.push({ start: cursor, end: sourceDuration });
  return segments;
}

function normalizeDeletedRanges(sourceDuration: number, deletedRanges: TimeRange[]) {
  const sorted = deletedRanges
    .map((range) => ({
      start: clamp(range.start, 0, sourceDuration),
      end: clamp(range.end, 0, sourceDuration),
    }))
    .filter((range) => range.end > range.start)
    .sort((a, b) => a.start - b.start);

  const merged: TimeRange[] = [];
  for (const range of sorted) {
    const previous = merged[merged.length - 1];
    if (!previous || range.start > previous.end) {
      merged.push(range);
    } else {
      previous.end = Math.max(previous.end, range.end);
    }
  }
  return merged;
}

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, Number.isFinite(value) ? value : min));
}

export type PreviewAudioLayer = 'normal' | 'mute' | 'room-tone';

export function getPreviewAudioLayer(
  time: number,
  editOperations: Array<Pick<EditOperation, 'kind' | 'start' | 'end'>>,
  previewCuts: boolean,
): PreviewAudioLayer {
  if (!previewCuts) return 'normal';

  const active = editOperations.find(
    (operation) =>
      (operation.kind === 'mute' || operation.kind === 'room-tone') &&
      time >= operation.start &&
      time < operation.end,
  );

  if (!active) return 'normal';
  return active.kind === 'room-tone' ? 'room-tone' : 'mute';
}
