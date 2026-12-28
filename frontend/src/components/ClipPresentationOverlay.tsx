import { useEffect, useMemo, useState, type RefObject } from 'react';
import type { DeletedRange, EditOperation, Word } from '../types/project';
import {
  ASS_PREVIEW_REFERENCE_HEIGHT,
  chunkClipCaptionWords,
  getActiveCaptionChunks,
  getActiveKaraokeWord,
  getCaptionPreviewGeometry,
  getEffectiveCaptionAnimation,
  getVisibleClipCaptionWords,
  type ClipPresentationPreview,
} from '../utils/clipPresentation';

export type BurnInCapability = 'available' | 'unavailable' | 'unknown';

export interface ClipPresentationOverlayProps {
  preview: ClipPresentationPreview;
  words: Word[];
  deletedRanges: DeletedRange[];
  editOperations: EditOperation[];
  currentTime: number;
  frameRef: RefObject<HTMLDivElement | null>;
}

export function ClipPreviewStatus({ preview, burnInCapability }: {
  preview: ClipPresentationPreview;
  burnInCapability: BurnInCapability;
}) {
  const frame = preview.aspectRatio === 'vertical' ? '9:16' : preview.aspectRatio === 'square' ? '1:1' : 'Source';
  const fallback = preview.captions === 'burn-in' && burnInCapability === 'unavailable';
  const detail = preview.captions === 'none' ? 'No captions'
    : preview.captions === 'sidecar' ? 'SRT sidecar'
    : fallback ? 'Burn-in unavailable · SRT on export'
    : burnInCapability === 'unknown' ? 'Burn-in support unknown'
    : 'Burn-in captions';
  return (
    <div role="status" className="flex flex-wrap justify-between gap-x-2 pt-1.5 text-[11px] text-editor-text-muted">
      <strong className="font-medium text-editor-text">{frame} preview</strong>
      <span className={fallback ? 'text-editor-warning' : undefined}
        title={fallback ? "Burn-in captions aren't available on this setup. Export will include an SRT caption file instead." : undefined}>
        {detail}
      </span>
    </div>
  );
}

export default function ClipPresentationOverlay({
  preview,
  words,
  deletedRanges,
  editOperations,
  currentTime,
  frameRef,
}: ClipPresentationOverlayProps) {
  const [frameHeight, setFrameHeight] = useState(ASS_PREVIEW_REFERENCE_HEIGHT);
  const style = preview.captionStyle;
  const visibleWords = useMemo(
    () => getVisibleClipCaptionWords(words, preview, deletedRanges, editOperations),
    [deletedRanges, editOperations, preview, words],
  );
  const chunks = useMemo(() => chunkClipCaptionWords(visibleWords, style), [style, visibleWords]);
  const activeChunks = getActiveCaptionChunks(chunks, currentTime);
  const animation = style ? getEffectiveCaptionAnimation(style) : 'none';
  const geometry = style ? getCaptionPreviewGeometry(style, frameHeight) : null;

  useEffect(() => {
    const frame = frameRef.current;
    if (!frame) return;

    const measure = () => {
      const height = frame.getBoundingClientRect().height;
      if (height > 0) setFrameHeight(height);
    };
    measure();

    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(frame);
    return () => observer.disconnect();
  }, [frameRef]);

  if (preview.captions !== 'burn-in') return null;

  return (
    <div className="pointer-events-none absolute inset-0" aria-label="Clip caption preview">
      {style && activeChunks.length > 0 && geometry && (
        <div
          className="absolute inset-x-0 flex flex-col items-center gap-1 px-2"
          style={getCaptionPositionStyle(style.position, geometry.marginV)}
        >
          {activeChunks.map((activeChunk) => {
            const activeWord = animation === 'karaoke' ? getActiveKaraokeWord(activeChunk, currentTime) : null;
            return (
              <div
                key={`${activeChunk.words[0].sourceIndex}-${activeChunk.start}-${activeChunk.end}-${animation}`}
                className={`max-w-[88%] rounded px-2 py-1 text-center leading-tight ${animation === 'pop' ? 'clip-caption-pop' : ''}`}
                style={{
                  color: style.fontColor,
                  backgroundColor: style.backgroundColor,
                  fontFamily: style.fontName,
                  fontSize: `${geometry.fontSize}px`,
                  fontWeight: style.bold ? 800 : 500,
                }}
              >
                {activeChunk.words.map((word) => (
                  <span
                    key={`${word.sourceIndex}-${word.start}`}
                    style={{ color: word.sourceIndex === activeWord?.sourceIndex ? style.highlightColor || style.fontColor : undefined }}
                  >
                    {word.word}{' '}
                  </span>
                ))}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function getCaptionPositionStyle(position: NonNullable<ClipPresentationPreview['captionStyle']>['position'], marginV: number) {
  if (position === 'top') return { top: `${marginV}px` };
  if (position === 'center') return { top: '50%', transform: 'translateY(-50%)' };
  return { bottom: `${marginV}px` };
}
