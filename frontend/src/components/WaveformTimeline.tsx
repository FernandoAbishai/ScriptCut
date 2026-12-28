import { useRef, useEffect, useCallback, useState, useMemo } from 'react';
import { useEditorStore } from '../store/editorStore';
import { formatTimecode } from '../utils/chapters';
import { BookmarkPlus, ZoomIn, ZoomOut, AlertTriangle, LocateFixed } from 'lucide-react';
import { getPreviewDuration } from '../utils/playback';

export default function WaveformTimeline({ onChapter }: { onChapter: () => void }) {
  const waveCanvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [audioError, setAudioError] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const [peaks, setPeaks] = useState<number[]>([]);
  const chapters = useEditorStore((s) => s.chapters);
  const [followPlayhead, setFollowPlayhead] = useState(true);

  const videoUrl = useEditorStore((s) => s.videoUrl);
  const videoPath = useEditorStore((s) => s.videoPath);
  const duration = useEditorStore((s) => s.duration);
  const words = useEditorStore((s) => s.words);
  const deletedRanges = useEditorStore((s) => s.deletedRanges);
  const editOperations = useEditorStore((s) => s.editOperations);
  const selectedWordIndices = useEditorStore((s) => s.selectedWordIndices);
  const currentTime = useEditorStore((s) => s.currentTime);
  const requestSeek = useEditorStore((s) => s.requestSeek);
  const setSelectedWordIndices = useEditorStore((s) => s.setSelectedWordIndices);

  const dragStartTimeRef = useRef<number | null>(null);
  const dragMovedRef = useRef(false);
  const manualScrollPauseUntilRef = useRef(0);
  const previewDuration = useMemo(() => getPreviewDuration(duration, deletedRanges, true), [duration, deletedRanges]);

  useEffect(() => {
    setAudioError(null);
    setPeaks([]);
    if (!videoUrl || !videoPath || !Number.isFinite(duration) || duration <= 0) return;
    const controller = new AbortController();
    const load = async () => {
      try {
        const url = new URL(videoUrl);
        url.pathname = '/audio/waveform';
        url.searchParams.set('duration', String(duration));
        const response = await fetch(url, { signal: controller.signal });
        if (!response.ok) throw new Error('No decodable audio track');
        const data = await response.json();
        if (!Array.isArray(data.peaks) || data.peaks.length === 0) throw new Error('No waveform data');
        if (!controller.signal.aborted) setPeaks(data.peaks);
      } catch {
        if (!controller.signal.aborted) setAudioError('Waveform unavailable');
      }
    };
    void load();
    return () => controller.abort();
  }, [duration, videoPath, videoUrl]);

  const drawStaticWaveform = useCallback(() => {
    const canvas = waveCanvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const { width, height } = canvas.getBoundingClientRect();
    if (!width || !height) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 16000 / width);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.scale(dpr, dpr);
    if (duration <= 0 || !Number.isFinite(duration)) return;

    const rulerHeight = 21;
    const plotHeight = Math.max(0, height - rulerHeight);
    const center = rulerHeight + plotHeight / 2;
    const px = (time: number) => time * width / duration;
    const tick = [0.1, 0.25, 0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 900, 1800, 3600, 7200, 14400]
      .find((spacing) => px(spacing) >= 86) ?? 21600;
    ctx.font = '10px ui-monospace, monospace';
    ctx.fillStyle = '#151720';
    ctx.fillRect(0, rulerHeight, width, plotHeight);
    for (let i = 0; i * tick / 4 < duration; i++) {
      const time = i * tick / 4;
      const x = Math.round(px(time));
      const major = i % 4 === 0;
      if (major) {
        ctx.fillStyle = '#a3a9bc';
        ctx.fillText(formatTimecode(time, tick < 1), x + 5, 13);
      }
      ctx.fillStyle = major ? '#383c4b' : '#313443';
      ctx.fillRect(x, major ? 7 : 16, 1, major ? height - 7 : 5);
    }

    ctx.fillStyle = peaks.length ? '#959bc9' : '#43485c';
    for (let x = 0; x < width; x += 2.5) {
      const start = Math.floor(x / width * peaks.length);
      const end = Math.min(peaks.length, Math.ceil((x + 2.5) / width * peaks.length));
      let peak = 0;
      for (let sample = start; sample < end; sample++) peak = Math.max(peak, peaks[sample]);
      const size = Math.max(1.5, Math.sqrt(peak / 255) * (plotHeight - 8));
      ctx.fillRect(x, center - size / 2, 1.7, size);
    }

    const drawRegion = (start: number, end: number, color: string, edge: string) => {
      const x = px(start);
      const span = Math.max(2, px(end - start));
      ctx.fillStyle = color;
      ctx.fillRect(x, rulerHeight, span, plotHeight);
      ctx.fillStyle = edge;
      ctx.fillRect(x, rulerHeight, span, 2);
      ctx.fillRect(x, rulerHeight, 1, plotHeight);
      ctx.fillRect(x + span - 1, rulerHeight, 1, plotHeight);
    };
    for (const { kind, start, end } of editOperations) {
      if (kind === 'delete' || kind === 'speaker-label') continue;
      const color = kind === 'mute' ? '#a28aff' : kind === 'room-tone' ? '#eeb056' : '#92b8c9';
      drawRegion(start, end, color + '40', color);
    }
    for (const { start, end } of deletedRanges) drawRegion(start, end, '#7b263e90', '#ff8697');
    for (const { start, end } of getSelectedTimeRanges(words, selectedWordIndices)) {
      drawRegion(start, end, '#7955ef60', '#c9b7ff');
    }
  }, [duration, peaks, editOperations, deletedRanges, words, selectedWordIndices]);

  useEffect(() => {
    const canvas = waveCanvasRef.current;
    if (!canvas) return;
    const observer = new ResizeObserver(drawStaticWaveform);
    observer.observe(canvas);
    drawStaticWaveform();
    return () => observer.disconnect();
  }, [drawStaticWaveform]);

  useEffect(() => {
    if (!followPlayhead || dragStartTimeRef.current !== null) return;
    if (Date.now() < manualScrollPauseUntilRef.current) return;
    const container = containerRef.current?.querySelector('[data-timeline-scroll="true"]');
    const canvas = waveCanvasRef.current;
    if (!(container instanceof HTMLDivElement) || !canvas || duration <= 0) return;

    const playheadX = (currentTime / duration) * canvas.getBoundingClientRect().width;
    const viewStart = container.scrollLeft;
    const viewEnd = viewStart + container.clientWidth;
    const margin = Math.min(120, container.clientWidth * 0.25);

    if (playheadX < viewStart + margin || playheadX > viewEnd - margin) {
      container.scrollTo({
        left: Math.max(0, playheadX - container.clientWidth * 0.45),
        behavior: 'auto',
      });
    }
  }, [currentTime, duration, followPlayhead, zoom]);

  const timeFromPointer = useCallback(
    (e: React.MouseEvent<HTMLCanvasElement>) => {
      if (!waveCanvasRef.current || duration === 0) return;
      const rect = waveCanvasRef.current.getBoundingClientRect();
      const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
      return ratio * duration;
    },
    [duration],
  );

  const selectWordsForTimeRange = useCallback(
    (startTime: number, endTime: number) => {
      if (words.length === 0) return;
      const start = Math.min(startTime, endTime);
      const end = Math.max(startTime, endTime);
      const indices = [];
      for (let index = 0; index < words.length; index++) {
        const word = words[index];
        if (word.end >= start && word.start <= end) indices.push(index);
      }
      setSelectedWordIndices(indices);
    },
    [setSelectedWordIndices, words],
  );

  const handleMouseDown = useCallback(
    (e: React.MouseEvent<HTMLCanvasElement>) => {
      const rawTime = timeFromPointer(e);
      if (rawTime === undefined) return;
      if (e.button !== 0) return;
      dragStartTimeRef.current = rawTime;
      dragMovedRef.current = false;
      manualScrollPauseUntilRef.current = Date.now() + 1200;
    },
    [timeFromPointer],
  );

  const handleMouseMove = useCallback(
    (e: React.MouseEvent<HTMLCanvasElement>) => {
      if (dragStartTimeRef.current === null) return;
      const rawTime = timeFromPointer(e);
      if (rawTime === undefined) return;
      if (Math.abs(rawTime - dragStartTimeRef.current) < 0.05) return;
      dragMovedRef.current = true;
      selectWordsForTimeRange(dragStartTimeRef.current, rawTime);
    },
    [selectWordsForTimeRange, timeFromPointer],
  );

  const handleMouseUp = useCallback(
    (e: React.MouseEvent<HTMLCanvasElement>) => {
      const rawTime = timeFromPointer(e);
      const startTime = dragStartTimeRef.current;
      dragStartTimeRef.current = null;
      if (rawTime === undefined || startTime === null) return;

      if (dragMovedRef.current) {
        selectWordsForTimeRange(startTime, rawTime);
        const direction = rawTime < currentTime ? 'backward' : 'forward';
        requestSeek(Math.min(startTime, rawTime), direction, false);
        dragMovedRef.current = false;
        return;
      }

      const direction = rawTime < currentTime ? 'backward' : 'forward';
      requestSeek(rawTime, direction, false);
    },
    [currentTime, requestSeek, selectWordsForTimeRange, timeFromPointer],
  );

  if (!videoUrl) {
    return (
      <div className="w-full h-full flex items-center justify-center text-editor-text-muted text-xs" role="status" aria-live="polite">
        Load a video to see the waveform
      </div>
    );
  }

  return (
    <div ref={containerRef} className="w-full h-full flex flex-col">
      <div className="flex shrink-0 items-center justify-between px-3 py-1">
        <div className="flex items-center gap-3">
          <span className="text-xs font-semibold text-editor-text">Timeline</span>
          <span className="timeline-source">Source {formatTimecode(currentTime, true)}</span>
          {deletedRanges.length > 0 && (
            <span className="timeline-saved">{(duration - previewDuration).toFixed(1)}s cut</span>
          )}
          <button type="button" className="studio-quiet timeline-add" aria-label="Add chapter" title="Add chapter (M)"
            disabled={!words.length || duration <= 0} onClick={onChapter}><BookmarkPlus size={14} /> Chapter <kbd>M</kbd></button>
        </div>
        <div className="flex items-center gap-1">
          <span className="timeline-zoom">{zoom}×</span>
          <button
            type="button"
            onClick={() => setFollowPlayhead((current) => !current)}
            className={`rounded p-1 ${followPlayhead ? 'text-editor-accent' : 'text-editor-text-muted'} hover:text-editor-text`}
            title={followPlayhead ? 'Following playhead' : 'Follow playhead'}
            aria-label={followPlayhead ? 'Stop following playhead' : 'Follow playhead'}
            aria-pressed={followPlayhead}
          >
            <LocateFixed className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setZoom((current) => Math.max(1, current - 0.5))}
            disabled={zoom <= 1}
            className="rounded p-1 text-editor-text-muted hover:bg-editor-surface hover:text-editor-text"
            title="Zoom out"
            aria-label="Zoom out"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setZoom((current) => Math.min(8, current + 0.5))}
            className="rounded p-1 text-editor-text-muted hover:bg-editor-surface hover:text-editor-text"
            disabled={zoom >= 8}
            title="Zoom in"
            aria-label="Zoom in"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
      <div
        className="flex-1 relative overflow-x-auto"
        role="group"
        aria-label="Waveform timeline. Drag across the waveform to select transcript words or click to seek."
        data-timeline-scroll="true"
        onScroll={() => {
          manualScrollPauseUntilRef.current = Date.now() + 900;
        }}
      >
        <div className="relative h-full min-w-full" style={{ width: `${zoom * 100}%` }}>
          <canvas
            ref={waveCanvasRef}
            aria-label="Interactive waveform timeline"
            className="absolute inset-0 h-full w-full cursor-crosshair"
            onMouseDown={handleMouseDown}
            onMouseMove={handleMouseMove}
            onMouseUp={handleMouseUp}
            onMouseLeave={() => {
              dragStartTimeRef.current = null;
              dragMovedRef.current = false;
            }}
          />
          <div className="timeline-playhead" style={{ left: (duration ? currentTime / duration * 100 : 0) + '%' }} />
          {duration > 0 && chapters.filter((chapter) => chapter.time < duration).map((chapter) => (
            <button key={chapter.id} className="chapter-flag" type="button" title={chapter.title}
              aria-label={'Go to chapter ' + chapter.title}
              style={{ left: chapter.time / duration * 100 + '%' }} onClick={() => requestSeek(chapter.time)} />
          ))}
        </div>
        {audioError && (
          <div className="pointer-events-none absolute inset-x-3 top-2 flex items-center gap-1.5 rounded bg-editor-bg/80 px-2 py-1 text-[10px] text-editor-text-muted" role="status" aria-live="polite">
            <AlertTriangle className="w-3.5 h-3.5 text-yellow-500" />
            <span>{audioError}. ScriptCut couldn’t draw the audio waveform. You can still edit with the transcript and video preview.</span>
          </div>
        )}
      </div>
    </div>
  );
}

function getSelectedTimeRanges(words: Array<{ start: number; end: number }>, selectedWordIndices: number[]) {
  const sorted = [...new Set(selectedWordIndices)]
    .filter((index) => index >= 0 && index < words.length)
    .sort((a, b) => a - b);
  if (sorted.length === 0) return [];

  const ranges: Array<{ start: number; end: number }> = [];
  let start = sorted[0];
  let previous = sorted[0];

  const flush = () => {
    ranges.push({ start: words[start].start, end: words[previous].end });
  };

  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i] === previous + 1) {
      previous = sorted[i];
      continue;
    }
    flush();
    start = sorted[i];
    previous = sorted[i];
  }
  flush();
  return ranges;
}
