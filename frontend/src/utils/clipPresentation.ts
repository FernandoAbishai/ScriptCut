import { createPlaybackClock } from './playback';
import type {
  CaptionStyle,
  ClipDraft,
  ClipSuggestion,
  DeletedRange,
  EditOperation,
  ReframeOptions,
  Word,
} from '../types/project';

export const ASS_PREVIEW_REFERENCE_HEIGHT = 1080;
export const DEFAULT_CAPTION_WORDS_PER_LINE = 8;
export const DEFAULT_REFRAME = { x: 50, y: 50 } as const;

export type ClipPresentationAspectRatio = 'source' | 'vertical' | 'square';
export type ClipPresentationCaptions = 'none' | 'burn-in' | 'sidecar';

export type ClipPresentationPreview = {
  key: string;
  draftId?: string;
  startWordIndex: number;
  endWordIndex: number;
  startTime?: number;
  endTime?: number;
  aspectRatio: ClipPresentationAspectRatio;
  reframe: ReframeOptions;
  captions: ClipPresentationCaptions;
  captionStyle?: CaptionStyle;
};

export type ClipPresentationSource = Pick<
  ClipSuggestion,
  'startWordIndex' | 'endWordIndex'
> & Partial<Pick<ClipDraft, 'id' | 'startTime' | 'endTime' | 'aspectRatio' | 'reframe' | 'captions' | 'captionStyle'>>;

export type ClipPresentationDefaults = Pick<
  ClipPresentationPreview,
  'aspectRatio' | 'reframe' | 'captions' | 'captionStyle'
>;

export type ClipCaptionWord = Word & {
  sourceIndex: number;
  editedStart?: number;
  editedEnd?: number;
};

export type ClipCaptionChunk = {
  words: ClipCaptionWord[];
  start: number;
  end: number;
};

export function clampReframe(reframe?: Partial<ReframeOptions> | null): ReframeOptions {
  return {
    x: clampPercent(reframe?.x, DEFAULT_REFRAME.x),
    y: clampPercent(reframe?.y, DEFAULT_REFRAME.y),
  };
}

export function getClipFramePreviewStyle(
  aspectRatio: ClipPresentationAspectRatio,
  reframe?: Partial<ReframeOptions> | null,
) {
  const position = clampReframe(reframe);
  return {
    objectFit: aspectRatio === 'source' ? 'contain' as const : 'cover' as const,
    objectPosition: aspectRatio === 'source' ? '50% 50%' : `${position.x}% ${position.y}%`,
  };
}

export function getCapturedSourceAspectRatio(videoWidth: number, videoHeight: number) {
  if (!Number.isFinite(videoWidth) || !Number.isFinite(videoHeight) || videoWidth <= 0 || videoHeight <= 0) {
    return null;
  }
  return videoWidth / videoHeight;
}

export function buildClipPresentationPreview(
  key: string,
  clip: ClipPresentationSource,
  defaults: ClipPresentationDefaults,
): ClipPresentationPreview {
  const aspectRatio = isAspectRatio(clip.aspectRatio) ? clip.aspectRatio : defaults.aspectRatio;
  const captions = isCaptionMode(clip.captions) ? clip.captions : defaults.captions;

  return {
    key,
    draftId: clip.id,
    startWordIndex: clip.startWordIndex,
    endWordIndex: clip.endWordIndex,
    startTime: clip.startTime,
    endTime: clip.endTime,
    aspectRatio,
    reframe: clampReframe(clip.reframe || defaults.reframe),
    captions,
    captionStyle: clip.captionStyle || defaults.captionStyle,
  };
}

export function updateClipPresentationPreviewForDraft(
  preview: ClipPresentationPreview | null,
  draft: ClipDraft,
) {
  if (!preview || preview.draftId !== draft.id) return preview;
  return buildClipPresentationPreview(preview.key, draft, {
    aspectRatio: preview.aspectRatio,
    reframe: preview.reframe,
    captions: preview.captions,
    captionStyle: preview.captionStyle,
  });
}

export function getVisibleClipCaptionWords(
  words: Word[],
  preview: Pick<ClipPresentationPreview, 'startWordIndex' | 'endWordIndex' | 'startTime' | 'endTime'>,
  deletedRanges: DeletedRange[] = [],
  editOperations: EditOperation[] = [],
): ClipCaptionWord[] {
  if (words.length === 0) return [];

  const start = Math.max(0, Math.floor(preview.startWordIndex));
  const end = Math.min(words.length - 1, Math.floor(preview.endWordIndex));
  if (end < start) return [];

  const deleted = new Set<number>();
  for (const range of deletedRanges) {
    for (const index of range.wordIndices || []) deleted.add(index);
  }
  const hidden = new Set<number>();
  for (const operation of editOperations) {
    if (operation.kind === 'delete') {
      for (const index of operation.wordIndices || []) deleted.add(index);
    }
    if (operation.kind === 'caption-only') {
      for (const index of operation.wordIndices || []) hidden.add(index);
    }
  }

  // Keep source time for the player. Measure pauses and caption length
  // on the same edited clock used for playback and subtitle export.
  const limit = preview.endTime ?? words.slice(start, end + 1).reduce((time, word) =>
    Number.isFinite(word.end) ? Math.max(time, word.end) : time, 0);
  const clock = createPlaybackClock(limit, deletedRanges, true);
  const project = (time: number) => Math.round(clock.at(time).previewTime * 1000) / 1000;
  const visible: ClipCaptionWord[] = [];
  for (let sourceIndex = start; sourceIndex <= end; sourceIndex++) {
    if (deleted.has(sourceIndex) || hidden.has(sourceIndex)) continue;
    const word = words[sourceIndex];
    if (!word || !Number.isFinite(word.start) || !Number.isFinite(word.end) || word.end <= word.start) continue;
    const from = Math.max(preview.startTime ?? 0, word.start);
    const to = Math.min(limit, word.end);
    const editedStart = project(from);
    const editedEnd = project(to);
    if (editedEnd <= editedStart) continue;
    visible.push({ ...word, sourceIndex, start: from, end: to, editedStart, editedEnd });
  }
  return visible;
}

export function chunkClipCaptionWords(
  words: ClipCaptionWord[],
  style?: CaptionStyle | null,
): ClipCaptionChunk[] {
  const wordsPerLine = getCaptionWordsPerLine(style);
  const chunks: ClipCaptionChunk[] = [];
  let length = 0;
  for (const word of words) {
    const text = word.word.replace(/\s+/g, ' ').trim();
    if (!text || word.end <= word.start) continue;
    const chunk = chunks[chunks.length - 1];
    const previous = chunk?.words[chunk.words.length - 1];
    if (!chunk || !previous || chunk.words.length >= wordsPerLine || length + text.length >= 44
      || (word.editedStart ?? word.start) - (previous.editedEnd ?? previous.end) > 0.65
      || (word.editedEnd ?? word.end) - (chunk.words[0].editedStart ?? chunk.start) > 4.5
      || previous.speaker !== word.speaker || /[.!?…。！？]["')”’»]*$/u.test(previous.word.trim())) {
      chunks.push({ words: [word], start: word.start, end: word.end });
      length = text.length;
    } else {
      chunk.words.push(word);
      chunk.end = Math.max(chunk.end, word.end);
      length += 1 + text.length;
    }
  }
  return chunks;
}

export function getActiveCaptionChunks(chunks: ClipCaptionChunk[], time: number) {
  if (!Number.isFinite(time)) return [];
  return chunks.filter((chunk) => time >= chunk.start && time < chunk.end);
}

export function getActiveKaraokeWord(chunk: ClipCaptionChunk | null, time: number) {
  if (!chunk || !Number.isFinite(time)) return null;
  return chunk.words.find((word) => time >= word.start && time < word.end)
    || (time === chunk.end ? chunk.words[chunk.words.length - 1] : null);
}

export function getCaptionPreviewGeometry(style: CaptionStyle, frameHeight: number) {
  const height = Number.isFinite(frameHeight) && frameHeight > 0
    ? frameHeight
    : ASS_PREVIEW_REFERENCE_HEIGHT;
  const scale = height / ASS_PREVIEW_REFERENCE_HEIGHT;
  const fontSize = getCaptionFontSize(style) * scale;
  const marginV = (style.position === 'top' ? 60 : 80) * scale;

  return {
    fontSize,
    marginV,
    position: style.position,
  };
}

export function getCaptionWordsPerLine(style?: CaptionStyle | null) {
  const value = style?.wordsPerLine;
  return Number.isFinite(value) && Number(value) > 0
    ? Math.max(1, Math.floor(Number(value)))
    : DEFAULT_CAPTION_WORDS_PER_LINE;
}

export function getCaptionFontSize(style: CaptionStyle) {
  return Number.isFinite(style.fontSize) && style.fontSize > 0 ? style.fontSize : 48;
}

export function getEffectiveCaptionAnimation(style: CaptionStyle): NonNullable<CaptionStyle['animation']> {
  if (style.animation === 'pop' || style.animation === 'karaoke') return style.animation;
  return style.preset === 'karaoke' ? 'karaoke' : 'none';
}

function clampPercent(value: unknown, fallback: number) {
  const numeric = typeof value === 'number' || (typeof value === 'string' && value.trim() !== '')
    ? Number(value)
    : Number.NaN;
  if (!Number.isFinite(numeric)) return fallback;
  return Math.max(0, Math.min(100, numeric));
}

function isAspectRatio(value: unknown): value is ClipPresentationAspectRatio {
  return value === 'source' || value === 'vertical' || value === 'square';
}

function isCaptionMode(value: unknown): value is ClipPresentationCaptions {
  return value === 'none' || value === 'burn-in' || value === 'sidecar';
}
