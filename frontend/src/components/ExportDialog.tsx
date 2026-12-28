import { useShallow } from 'zustand/react/shallow';
import { useEffect, useRef, useState, useCallback, useMemo } from 'react';
import { useEditorStore } from '../store/editorStore';
import { Download, Loader2, Zap, Cog, Info, Monitor, Smartphone, Square, X, Image, FolderOpen, ExternalLink, RotateCcw, AlertTriangle, CheckCircle2 } from 'lucide-react';
import type { CaptionStyle, ExportOptions, ProjectExportOptions } from '../types/project';
import { useChapterEntries } from './ChaptersPanel';
import { getDefaultExportPath, safeFileStem } from '../utils/mediaFilename';
import { getPreviewDuration } from '../utils/playback';
import { formatTimecode, getEmbeddedChapters } from '../utils/chapters';
import CaptionPreview from './CaptionPreview';
import { buildBackendFileUrl } from '../utils/backendFile';
import type {
  FullVideoExportCompletion,
  FullVideoExportController,
} from '../features/export/useFullVideoExportController';

type DeliveryFormat = ExportOptions['format'] | 'wav';
type DeliveryOptions = Omit<ProjectExportOptions, 'format'> & { format: DeliveryFormat };
type ExportPreset = ExportOptions['preset'];
type CaptionPreset = NonNullable<CaptionStyle['preset']>;

interface ExportResult {
  outputPath: string;
  srtPath?: string;
  warnings: string[];
  downloadUrl?: string;
  srtDownloadUrl?: string;
}

interface ExportHistoryItem {
  outputPath: string;
  srtPath?: string;
  exportedAt: string;
  preset: ExportPreset;
  format: DeliveryFormat;
}

interface BackgroundCapabilities {
  available: boolean;
  mediapipe: boolean;
  opencv: boolean;
  rvm: boolean;
  replacements: string[];
}

interface SystemCheck {
  ok: boolean;
  label: string;
  detail: string;
}

interface SystemChecksResponse {
  checks?: Record<string, SystemCheck>;
}

type PreflightState = 'ready' | 'warning' | 'blocked';

interface ExportPreflightItem {
  label: string;
  detail: string;
  state: PreflightState;
}

const CAPTION_PRESETS: Record<CaptionPreset, CaptionStyle> = {
  clean: {
    preset: 'clean',
    fontName: 'Arial',
    fontSize: 48,
    fontColor: '#ffffff',
    backgroundColor: '#000000',
    position: 'bottom',
    bold: true,
    wordsPerLine: 8,
    animation: 'none',
  },
  creator: {
    preset: 'creator',
    fontName: 'Arial',
    fontSize: 58,
    fontColor: '#ffffff',
    backgroundColor: '#111827',
    position: 'bottom',
    bold: true,
    highlightColor: '#facc15',
    wordsPerLine: 5,
    animation: 'pop',
  },
  karaoke: {
    preset: 'karaoke',
    fontName: 'Arial',
    fontSize: 64,
    fontColor: '#facc15',
    backgroundColor: '#000000',
    position: 'center',
    bold: true,
    highlightColor: '#22c55e',
    wordsPerLine: 3,
    animation: 'karaoke',
  },
};

const EXPORT_DIRECTORY_KEY = 'scriptcut.export.directory';
const EXPORT_PATH_KEY = 'scriptcut.export.path';
const EXPORT_HISTORY_KEY = 'scriptcut.export.history.v1';
type CreatorTemplateId = 'shorts-batch' | 'caption-review' | 'podcast-square';

const CREATOR_TEMPLATES: Array<{
  id: CreatorTemplateId;
  title: string;
  desc: string;
}> = [
  { id: 'shorts-batch', title: 'Shorts Batch', desc: '9:16 MP4, captions, 1080p' },
  { id: 'caption-review', title: 'Caption Review', desc: 'Source frame with SRT sidecar' },
  { id: 'podcast-square', title: 'Podcast Clip', desc: '1:1 MP4, creator captions' },
];

function deliveryFilters(format: DeliveryFormat) {
  return [{ name: format.toUpperCase(), extensions: [format] }];
}

function getPathSeparator(path: string) {
  return path.includes('\\') ? '\\' : '/';
}

function getPathDirectory(path: string) {
  const separator = getPathSeparator(path);
  const index = path.lastIndexOf(separator);
  return index > 0 ? path.slice(0, index) : '';
}

function joinPath(directory: string, filename: string) {
  const separator = getPathSeparator(directory);
  const trimmed = directory.replace(/[\\/]+$/, '');
  return trimmed ? `${trimmed}${separator}${filename}` : filename;
}

function ensureFileExtension(filePath: string, format: DeliveryFormat) {
  if (!filePath) return filePath;
  return filePath.replace(/\.(mp4|mov|webm|wav)$/i, '') + `.${format}`;
}

function getDefaultExportFilename(videoPath: string, preset: ExportPreset, format: DeliveryFormat) {
  const sourceName = getDownloadFilename(videoPath, 'scriptcut_export').replace(/\.[^.]+$/, '');
  const presetSuffix = preset === 'source' ? 'edited' : preset.replace(/-/g, '_');
  return `${safeFileStem(sourceName, 'scriptcut_export')}_${presetSuffix}.${format}`;
}

function getDownloadFilename(path: string, fallback: string) {
  const normalized = path.replace(/\\/g, '/');
  return normalized.split('/').filter(Boolean).pop() || fallback;
}

function loadExportHistory(): ExportHistoryItem[] {
  try {
    const raw = window.localStorage.getItem(EXPORT_HISTORY_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function getExportPreflight({
  videoPath,
  duration,
  options,
  editedDuration,
  wordCount,
  backgroundCapabilities,
  isElectron,
  exportPath,
  exportDirectory,
  systemChecks,
}: {
  videoPath: string | null;
  duration: number;
  options: DeliveryOptions;
  editedDuration: number;
  wordCount: number;
  backgroundCapabilities: BackgroundCapabilities | null;
  isElectron: boolean;
  exportPath: string;
  exportDirectory: string;
  systemChecks: SystemChecksResponse | null;
}) {
  const blockers: string[] = [];
  const warnings: string[] = [];
  const items: ExportPreflightItem[] = [];

  if (!videoPath) {
    blockers.push('Open a video or audio file before exporting.');
    items.push({ label: 'Source', detail: 'No media file loaded', state: 'blocked' });
  } else if (duration <= 0) {
    blockers.push('Wait for media metadata to load before exporting.');
    items.push({ label: 'Source', detail: 'Reading media metadata', state: 'blocked' });
  } else {
    items.push({ label: 'Source', detail: getDownloadFilename(videoPath, 'Loaded media'), state: 'ready' });
  }

  if (duration > 0 && editedDuration <= 0.001) blockers.push('Restore at least one cut before exporting.');
  if (!isElectron) {
    items.push({ label: 'Destination', detail: 'Download after local render', state: 'warning' });
  } else if (exportPath) {
    items.push({ label: 'Destination', detail: 'Output filename selected', state: 'ready' });
  } else if (exportDirectory) {
    items.push({ label: 'Destination', detail: 'Export folder selected', state: 'ready' });
  } else {
    items.push({ label: 'Destination', detail: 'Choose a file in the native Save dialog', state: 'ready' });
  }

  const ffmpegCheck = systemChecks?.checks?.ffmpeg;
  if (!systemChecks) {
    items.push({ label: 'Renderer', detail: 'Checking local FFmpeg', state: 'warning' });
  } else if (!ffmpegCheck?.ok) {
    blockers.push(ffmpegCheck?.detail || 'FFmpeg is not ready for export.');
    items.push({ label: 'Renderer', detail: ffmpegCheck?.detail || 'FFmpeg unavailable', state: 'blocked' });
  } else {
    items.push({ label: 'Renderer', detail: 'FFmpeg ready', state: 'ready' });
  }

  if (options.captions === 'burn-in') {
    const captionsCheck = systemChecks?.checks?.captions;
    if (!captionsCheck) {
      items.push({ label: 'Captions', detail: 'Checking burn-in support', state: 'warning' });
    } else if (!captionsCheck.ok) {
      warnings.push('Burn-in is unavailable. Captions will be saved in a separate SRT file.');
      items.push({ label: 'Captions', detail: 'Video + .srt sidecar', state: 'warning' });
    } else {
      items.push({ label: 'Captions', detail: 'Burned into the video', state: 'ready' });
    }
  } else if (options.captions === 'sidecar') {
    items.push({ label: 'Captions', detail: 'Video + .srt sidecar', state: 'ready' });
  }

  if (options.captions !== 'none' && wordCount === 0) warnings.push('Caption export needs transcript words; this export will not include captions yet.');
  if (options.backgroundRemoval?.enabled && backgroundCapabilities && !backgroundCapabilities.available) {
    blockers.push('Background removal is enabled but MediaPipe/OpenCV is not available.');
  }
  if (!isElectron) warnings.push('Browser mode exports to a backend temp folder first, then downloads from this panel.');

  return { blockers, warnings, items, ready: blockers.length === 0 };
}

function getFriendlyExportError(message: string) {
  const lower = message.toLowerCase();
  if (lower.includes('input media file was not found')) return 'The source media file could not be found. Reopen the video and try again.';
  if (lower.includes('not readable')) return 'ScriptCut cannot read the source media file. Check file permissions or move it to a normal folder.';
  if (lower.includes('destination folder does not exist')) return 'The export folder no longer exists. Choose a new export folder.';
  if (lower.includes('not writable')) return 'ScriptCut cannot write to that export folder. Choose another folder or check permissions.';
  if (lower.includes('cannot overwrite')) return 'Choose a different export path; ScriptCut will not overwrite the source media file.';
  if (lower.includes('ffmpeg') || lower.includes('stream copy') || lower.includes('re-encode')) return 'FFmpeg could not finish the export. Retry with Re-encode or check the job log.';
  return message;
}

export default function ExportDialog({ controller }: { controller: FullVideoExportController }) {
  const {
    videoPath,
    words,
    deletedRanges,
    duration,
    isExporting,
    exportProgress,
    backendUrl,
    getKeepSegments,
    getMutedRanges,
    getCaptionHiddenIndices,
    setPreviewAspectRatio,
    exportOptions: options,
    setExportOptions,
  } = useEditorStore(useShallow((state) => ({
    videoPath: state.videoPath,
    words: state.words,
    deletedRanges: state.deletedRanges,
    duration: state.duration,
    isExporting: state.isExporting,
    exportProgress: state.exportProgress,
    backendUrl: state.backendUrl,
    getKeepSegments: state.getKeepSegments,
    getMutedRanges: state.getMutedRanges,
    getCaptionHiddenIndices: state.getCaptionHiddenIndices,
    setPreviewAspectRatio: state.setPreviewAspectRatio,
    exportOptions: state.exportOptions,
    setExportOptions: state.setExportOptions,
  })));
  const {
    acknowledgeCompletion,
    cancelExportJob,
    canRetryExport,
    exportFailure,
    exportJobId,
    exportJobStatus,
    exportLogs,
    exportMessage,
    pendingCompletion,
    retryExportJob,
    startExportJob,
    workspaceRevision,
  } = controller;

  const voiceSource = /\.(wav|flac|mp3|m4a)$/i.test(videoPath || '');
  const [audioOnly, setAudioOnly] = useState(() =>
    controller.currentFormat ? controller.currentFormat === 'wav' : voiceSource,
  );
  // Audio is a separate delivery choice. It must not rewrite saved video or clip options.
  const delivery = useMemo<DeliveryOptions>(() => audioOnly ? {
    preset: 'source', mode: 'reencode', format: 'wav', captions: 'none',
    resolution: options.resolution, aspectRatio: 'source', enhanceAudio: false,
  } : options, [audioOnly, options]);
  const hasCuts = deletedRanges.length > 0;
  const entries = useChapterEntries();
  const chapterMarkers = useMemo(() => getEmbeddedChapters(entries), [entries]);
  const [includeChapters, setIncludeChapters] = useState(false);
  const [exportError, setExportError] = useState('');
  const [exportResult, setExportResult] = useState<ExportResult | null>(null);
  const [backgroundCapabilities, setBackgroundCapabilities] = useState<BackgroundCapabilities | null>(null);
  const [systemChecks, setSystemChecks] = useState<SystemChecksResponse | null>(null);
  const [showAdvancedExport, setShowAdvancedExport] = useState(false);
  const [showExportChecks, setShowExportChecks] = useState(false);
  const [exportDirectory, setExportDirectory] = useState(() => window.localStorage.getItem(EXPORT_DIRECTORY_KEY) || '');
  // A selected filename belongs to this open export panel only. Remember a
  // chosen folder separately so another recording cannot inherit its name.
  const [exportPath, setExportPath] = useState('');
  const [exportHistory, setExportHistory] = useState<ExportHistoryItem[]>(loadExportHistory);
  const mountedRef = useRef(true);
  const visibleExportError = exportError || (exportFailure ? getFriendlyExportError(exportFailure) : '');
  const editedDuration = useMemo(() => getPreviewDuration(duration, deletedRanges, true), [duration, deletedRanges]);
  const preflight = getExportPreflight({
    videoPath,
    duration,
    options: delivery,
    editedDuration,
    wordCount: words.length,
    backgroundCapabilities,
    isElectron: !!window.electronAPI,
    exportPath,
    exportDirectory,
    systemChecks,
  });

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    let canceled = false;
    fetch(`${backendUrl}/background/capabilities`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!canceled) setBackgroundCapabilities(data);
      })
      .catch(() => {
        if (!canceled) setBackgroundCapabilities(null);
      });
    return () => {
      canceled = true;
    };
  }, [backendUrl]);

  useEffect(() => {
    let canceled = false;
    fetch(`${backendUrl}/system/checks`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data: SystemChecksResponse | null) => {
        if (!canceled) setSystemChecks(data);
      })
      .catch(() => {
        if (!canceled) setSystemChecks(null);
      });
    return () => {
      canceled = true;
    };
  }, [backendUrl]);

  const applyPreset = useCallback((preset: ExportPreset) => {
    setExportOptions((current) => {
      switch (preset) {
        case 'youtube-shorts':
        case 'tiktok-reels':
          setPreviewAspectRatio('vertical');
          return { ...current, preset, mode: 'reencode', resolution: '1080p', aspectRatio: 'vertical' };
        case 'podcast-square':
          setPreviewAspectRatio('square');
          return { ...current, preset, mode: 'reencode', resolution: '1080p', aspectRatio: 'square' };
        default:
          setPreviewAspectRatio('source');
          return { ...current, preset, aspectRatio: 'source' };
      }
    });
  }, [setExportOptions, setPreviewAspectRatio]);

  const applyCreatorTemplate = useCallback((templateId: CreatorTemplateId) => {
    setExportOptions((current) => {
      if (templateId === 'caption-review') {
        setPreviewAspectRatio('source');
        return {
          ...current,
          preset: 'source',
          mode: 'reencode',
          aspectRatio: 'source',
          resolution: '1080p',
          format: 'mp4',
          captions: 'sidecar',
          enhanceAudio: false,
          backgroundRemoval: { ...(current.backgroundRemoval || { enabled: false, replacement: 'blur', color: '#111827' }), enabled: false },
        };
      }

      if (templateId === 'podcast-square') {
        setPreviewAspectRatio('square');
        return {
          ...current,
          preset: 'podcast-square',
          mode: 'reencode',
          aspectRatio: 'square',
          resolution: '1080p',
          format: 'mp4',
          captions: 'burn-in',
          captionStyle: CAPTION_PRESETS.creator,
          enhanceAudio: false,
        };
      }

      setPreviewAspectRatio('vertical');
      return {
        ...current,
        preset: 'youtube-shorts',
        mode: 'reencode',
        aspectRatio: 'vertical',
        resolution: '1080p',
        format: 'mp4',
        captions: 'burn-in',
        captionStyle: CAPTION_PRESETS.creator,
        enhanceAudio: false,
        reframe: current.reframe || { x: 50, y: 50 },
      };
    });
  }, [setExportOptions, setPreviewAspectRatio]);

  const chooseExportDirectory = useCallback(async () => {
    const directory = await window.electronAPI?.openDirectory({
      title: 'Choose export folder',
      defaultPath: exportDirectory || (videoPath ? getPathDirectory(videoPath) : undefined),
    });
    if (!directory) return;
    setExportDirectory(directory);
    window.localStorage.setItem(EXPORT_DIRECTORY_KEY, directory);
    setExportPath('');
    window.localStorage.removeItem(EXPORT_PATH_KEY);
  }, [exportDirectory, videoPath]);

  const chooseExportPath = useCallback(async () => {
    if (!window.electronAPI || !videoPath) return;
    const selectedPath = await window.electronAPI.saveFile({
      title: delivery.format === 'wav' ? 'Save edited audio' : 'Save exported video',
      defaultPath: exportPath
        ? ensureFileExtension(exportPath, delivery.format)
        : exportDirectory
          ? joinPath(exportDirectory, getDefaultExportFilename(videoPath, delivery.preset, delivery.format))
          : getDefaultExportPath(videoPath, delivery.format),
      filters: deliveryFilters(delivery.format),
    });
    if (!selectedPath) return;
    const normalizedPath = ensureFileExtension(selectedPath, delivery.format);
    setExportPath(normalizedPath);
    setExportDirectory('');
    window.localStorage.removeItem(EXPORT_DIRECTORY_KEY);
  }, [exportDirectory, exportPath, delivery.format, delivery.preset, videoPath]);

  const rememberExport = useCallback((item: ExportHistoryItem) => {
    setExportHistory((current) => {
      const next = [
        item,
        ...current.filter((existing) => existing.outputPath !== item.outputPath),
      ].slice(0, 6);
      window.localStorage.setItem(EXPORT_HISTORY_KEY, JSON.stringify(next));
      return next;
    });
  }, []);

  const revealPath = useCallback(async (path: string) => {
    await window.electronAPI?.revealPath(path);
  }, []);

  const openPath = useCallback(async (path: string) => {
    const result = await window.electronAPI?.openPath(path);
    if (typeof result === 'string' && result) {
      setExportError(result);
    }
  }, []);

  const revealExportDirectory = useCallback(async () => {
    if (exportPath) {
      await revealPath(exportPath);
      return;
    }
    if (exportDirectory) {
      await revealPath(exportDirectory);
      return;
    }
    if (exportHistory[0]?.outputPath) {
      await revealPath(exportHistory[0].outputPath);
    }
  }, [exportDirectory, exportHistory, exportPath, revealPath]);

  const clearExportHistory = useCallback(() => {
    setExportHistory([]);
    window.localStorage.removeItem(EXPORT_HISTORY_KEY);
  }, []);

  const applyExportCompletion = useCallback((completion: FullVideoExportCompletion) => {
    if (!mountedRef.current) return;
    if (useEditorStore.getState().videoPath !== completion.context.mediaPath) return;
    if (completion.context.workspaceRevision !== workspaceRevision) return;
    const outputPath = completion.result.output_path || '';
    const srtPath = completion.result.srt_path;
    setExportResult({
      outputPath,
      srtPath,
      warnings: completion.result.warnings || [],
      downloadUrl: buildBackendFileUrl(backendUrl, outputPath, completion.result.file_capability),
      srtDownloadUrl: buildBackendFileUrl(backendUrl, srtPath, completion.result.srt_file_capability),
    });
    if (outputPath) {
      rememberExport({
        outputPath,
        srtPath,
        exportedAt: new Date().toISOString(),
        preset: completion.context.preset,
        format: completion.context.format,
      });
    }
  }, [backendUrl, rememberExport, workspaceRevision]);

  useEffect(() => {
    if (!pendingCompletion) return;
    if (pendingCompletion.completion.context.mediaPath !== videoPath) return;
    if (pendingCompletion.completion.context.workspaceRevision !== workspaceRevision) return;
    applyExportCompletion(pendingCompletion.completion);
    acknowledgeCompletion(pendingCompletion.jobId);
  }, [acknowledgeCompletion, applyExportCompletion, pendingCompletion, videoPath, workspaceRevision]);

  const startExport = useCallback(async (exportOptions: DeliveryOptions) => {
    if (!videoPath) return;

    const currentPreflight = getExportPreflight({
      videoPath,
      duration,
      options: exportOptions,
      editedDuration,
      wordCount: words.length,
      backgroundCapabilities,
      isElectron: !!window.electronAPI,
      exportPath,
      exportDirectory,
      systemChecks,
    });
    if (!currentPreflight.ready) {
      setExportError(currentPreflight.blockers.join(' '));
      return;
    }

    const outputPath = window.electronAPI
      ? exportPath
        ? ensureFileExtension(exportPath, exportOptions.format)
        : exportDirectory
          ? joinPath(exportDirectory, getDefaultExportFilename(videoPath, exportOptions.preset, exportOptions.format))
          : await window.electronAPI.saveFile({
            title: exportOptions.format === 'wav' ? 'Save edited audio' : 'Save exported video',
            defaultPath: getDefaultExportPath(videoPath, exportOptions.format),
            filters: deliveryFilters(exportOptions.format),
          })
      : undefined;
    if (window.electronAPI && !outputPath) return;
    if (useEditorStore.getState().videoPath !== videoPath) return;
    if (window.electronAPI && outputPath && !exportPath && !exportDirectory) {
      setExportPath(outputPath);
    }

    setExportError('');
    setExportResult(null);

    try {
      const keepSegments = getKeepSegments();

      const deletedSet = new Set<number>();
      for (const range of deletedRanges) {
        for (const idx of range.wordIndices) deletedSet.add(idx);
      }
      for (const idx of getCaptionHiddenIndices()) deletedSet.add(idx);

      await startExportJob({
        context: {
          mediaPath: videoPath,
          workspaceRevision,
          preset: exportOptions.preset,
          format: exportOptions.format,
        },
        body: {
          ...exportOptions,
          mode: hasCuts ? 'reencode' : exportOptions.mode,
          input_path: videoPath,
          output_path: outputPath ? ensureFileExtension(outputPath, exportOptions.format) : undefined,
          chapters: exportOptions.format !== 'wav' && includeChapters && chapterMarkers.length ? chapterMarkers : undefined,
          keep_segments: keepSegments,
          muted_ranges: getMutedRanges(),
          words: exportOptions.captions !== 'none' ? words : undefined,
          deleted_indices: exportOptions.captions !== 'none' ? [...deletedSet] : undefined,
          captionStyle: exportOptions.captions === 'burn-in' ? exportOptions.captionStyle : undefined,
        },
      });
    } catch (err) {
      console.error('Export error:', err);
      if (!mountedRef.current || useEditorStore.getState().videoPath !== videoPath) return;
      setExportError(getFriendlyExportError(err instanceof Error ? err.message : String(err)));
    }
  }, [videoPath, duration, editedDuration, hasCuts, words, backgroundCapabilities, exportDirectory, exportPath, systemChecks, getKeepSegments, getMutedRanges, getCaptionHiddenIndices, deletedRanges, startExportJob, workspaceRevision, includeChapters, chapterMarkers]);

  const handleExport = useCallback(() => {
    void startExport(delivery);
  }, [delivery, startExport]);

  const retryWithReencode = useCallback(() => {
    const nextOptions = { ...options, mode: 'reencode' as const };
    setExportOptions(nextOptions);
    void startExport(nextOptions);
  }, [options, setExportOptions, startExport]);

  const cancelExport = useCallback(async () => {
    try {
      await cancelExportJob();
    } catch (err) {
      if (!mountedRef.current) return;
      setExportError(getFriendlyExportError(err instanceof Error ? err.message : String(err)));
    }
  }, [cancelExportJob]);

  const retryExport = useCallback(async () => {
    if (!canRetryExport) return;
    setExportError('');
    setExportResult(null);
    try {
      await retryExportJob();
    } catch (err) {
      console.error('Export retry error:', err);
      if (!mountedRef.current) return;
      setExportError(getFriendlyExportError(err instanceof Error ? err.message : String(err)));
    }
  }, [canRetryExport, retryExportJob]);

  return (
    <div className="full-export-layout">
      <div className="full-export-body">
        <div className="export-duration">
          <span>Edited {audioOnly ? 'audio' : 'video'} <strong>{formatTimecode(editedDuration, true)}</strong></span>
          {hasCuts && <span>{(duration - editedDuration).toFixed(1)}s cut</span>}
          <strong>{delivery.format.toUpperCase()}</strong>
        </div>

        {(preflight.blockers.length > 0 || preflight.warnings.length > 0) && (
          <div className={`space-y-1 rounded border p-2 text-[11px] ${
            preflight.blockers.length > 0
              ? 'border-editor-warning/30 bg-editor-warning/10 text-editor-warning'
              : 'border-editor-accent/30 bg-editor-accent/10 text-editor-accent'
          }`}>
            <div className="flex items-center gap-1 font-medium">
              {preflight.blockers.length > 0 ? <AlertTriangle className="h-3.5 w-3.5" /> : <Info className="h-3.5 w-3.5" />}
              {preflight.blockers.length ? 'Before exporting' : 'Export details'}
            </div>
            {[...preflight.blockers, ...preflight.warnings].map((item) => (
              <div key={item}>{item}</div>
            ))}
          </div>
        )}

        <div className="studio-segments flex" role="group" aria-label="Export type">
          <button type="button" aria-pressed={!audioOnly} disabled={isExporting}
            onClick={() => { setAudioOnly(false); setExportResult(null); setExportError(''); }}>Video</button>
          <button type="button" aria-pressed={audioOnly} disabled={isExporting}
            onClick={() => { setAudioOnly(true); setExportResult(null); setExportError(''); }}>Audio · WAV</button>
        </div>
        {audioOnly ? (
          <p className="text-xs leading-5 text-editor-text-muted">
            Uncompressed audio at 48 kHz, 16-bit PCM. Includes cuts, mutes and room tone. Save subtitles separately with Export text.
          </p>
        ) : (
          <fieldset className="space-y-2">
            <legend className="text-xs text-editor-text-muted font-medium">Output</legend>
            {voiceSource && <p className="text-xs text-editor-text-muted">Your voice drives an animated waveform in the exported video.</p>}
            <div className="grid grid-cols-2 gap-2">
              <ModeCard
                active={options.preset === 'source'}
                onClick={() => applyPreset('source')}
                icon={<Monitor className="w-4 h-4" />}
                title="Source"
                desc={voiceSource ? "16:9 waveform" : "Original frame"}
              />
              <ModeCard
                active={options.preset === 'youtube-shorts'}
                onClick={() => applyPreset('youtube-shorts')}
                icon={<Smartphone className="w-4 h-4" />}
                title="Shorts"
                desc="9:16 vertical"
              />
              <ModeCard
                active={options.preset === 'tiktok-reels'}
                onClick={() => applyPreset('tiktok-reels')}
                icon={<Smartphone className="w-4 h-4" />}
                title="TikTok/Reels"
                desc="9:16 vertical"
              />
              <ModeCard
                active={options.preset === 'podcast-square'}
                onClick={() => applyPreset('podcast-square')}
                icon={<Square className="w-4 h-4" />}
                title="Podcast"
                desc="1:1 square"
              />
            </div>
          </fieldset>
        )}

        <fieldset className="space-y-2">
          <legend className="text-xs text-editor-text-muted font-medium">Destination</legend>
          {window.electronAPI ? (
            <div className="space-y-2 rounded border border-editor-border bg-editor-surface p-2">
              <div className="flex min-w-0 flex-col gap-2">
                <div className="min-w-0">
                  <div className="text-xs text-editor-text [overflow-wrap:anywhere]">
                    {exportPath ? ensureFileExtension(exportPath, delivery.format) : exportDirectory || 'Choose where to save the export'}
                  </div>
                  <div className="text-[11px] text-editor-text-muted [overflow-wrap:anywhere]">
                    {exportPath
                      ? 'Selected filename'
                      : exportDirectory
                      ? getDefaultExportFilename(videoPath || 'scriptcut_export', delivery.preset, delivery.format)
                      : 'Uses native Save dialog'}
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {(exportPath || exportDirectory) && (
                    <button
                      onClick={() => {
                        setExportPath('');
                        setExportDirectory('');
                        window.localStorage.removeItem(EXPORT_PATH_KEY);
                        window.localStorage.removeItem(EXPORT_DIRECTORY_KEY);
                      }}
                      className="rounded bg-editor-border px-2 py-1.5 text-[11px] text-editor-text hover:bg-editor-bg"
                    >
                      Reset
                    </button>
                  )}
                  {(exportPath || exportDirectory || exportHistory.length > 0) && (
                    <button
                      onClick={revealExportDirectory}
                      className="rounded bg-editor-border px-2 py-1.5 text-[11px] text-editor-text hover:bg-editor-bg"
                    >
                      Reveal
                    </button>
                  )}
                  <button
                    onClick={chooseExportPath}
                    className="flex items-center gap-1 rounded bg-editor-border px-2 py-1.5 text-[11px] text-editor-text hover:bg-editor-bg"
                  >
                    <Download className="h-3 w-3" />
                    Save as
                  </button>
                  <button
                    onClick={chooseExportDirectory}
                    className="flex items-center gap-1 rounded bg-editor-border px-2 py-1.5 text-[11px] text-editor-text hover:bg-editor-bg"
                    title="Choose an export folder and auto-name files"
                  >
                    <FolderOpen className="h-3 w-3" />
                    Folder
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="rounded border border-editor-border bg-editor-surface px-3 py-2 text-[11px] text-editor-text-muted">
              Browser download after the local render completes.
            </div>
          )}
        </fieldset>

        {!audioOnly && (
          <>
            <SelectField
              label="Captions"
              value={options.captions}
              onChange={(v) => setExportOptions((o) => ({ ...o, captions: v as ExportOptions['captions'] }))}
              options={[
                { value: 'none', label: 'No captions' },
                {
                  value: 'burn-in',
                  label: systemChecks?.checks?.captions?.ok === false
                    ? 'On video (SRT fallback on this computer)'
                    : 'On video',
                },
                { value: 'sidecar', label: 'Separate SRT' },
              ]}
            />

            {chapterMarkers.length > 0 && (
              <label className="flex items-start gap-2 text-xs leading-5 text-editor-text">
                <input type="checkbox" className="mt-0.5 h-4 w-4 accent-editor-accent" checked={includeChapters}
                  disabled={isExporting} onChange={(event) => setIncludeChapters(event.currentTarget.checked)} />
                <span>Embed {chapterMarkers.length} {chapterMarkers.length === 1 ? 'chapter' : 'chapters'} in video
                  <span className="block text-editor-text-muted">Players that support chapters can jump to each section.</span>
                </span>
              </label>
            )}
            <button
              type="button"
              onClick={() => setShowAdvancedExport((current) => !current)}
              aria-expanded={showAdvancedExport}
              aria-controls="advanced-export-settings"
              className="w-full rounded border border-editor-border bg-editor-surface px-3 py-2 text-left text-xs font-medium text-editor-text-muted hover:text-editor-text"
            >
              {showAdvancedExport ? 'Hide advanced export settings' : 'Advanced export settings'}
            </button>

            {showAdvancedExport && <div id="advanced-export-settings" className="space-y-4" aria-label="Advanced export settings">
              <fieldset className="space-y-2">
                <legend className="text-xs text-editor-text-muted font-medium">Creator Templates</legend>
                <div className="grid grid-cols-1 gap-2">
                  {CREATOR_TEMPLATES.map((template) => (
                    <button
                      key={template.id}
                      onClick={() => applyCreatorTemplate(template.id)}
                      className="flex items-center justify-between gap-3 rounded border border-editor-border bg-editor-surface px-3 py-2 text-left hover:border-editor-accent/60"
                    >
                      <span className="min-w-0">
                        <span className="block text-xs font-medium text-editor-text">{template.title}</span>
                        <span className="block truncate text-[10px] text-editor-text-muted">{template.desc}</span>
                      </span>
                      <RotateCcw className="h-3.5 w-3.5 shrink-0 text-editor-text-muted" />
                    </button>
                  ))}
                </div>
              </fieldset>

              <fieldset className="space-y-2">
                <legend className="text-xs text-editor-text-muted font-medium">Export Mode</legend>
                <div className="grid grid-cols-2 gap-2">
                  <ModeCard
                    active={options.mode === 'fast'}
                    onClick={() => {
                      setPreviewAspectRatio('source');
                      setExportOptions((o) => ({ ...o, mode: 'fast', preset: 'source', aspectRatio: 'source' }));
                    }}
                    icon={<Zap className="w-4 h-4" />}
                    title="Fast"
                    desc="Copy when possible"
                  />
                  <ModeCard
                    active={options.mode === 'reencode'}
                    onClick={() => setExportOptions((o) => ({ ...o, mode: 'reencode' }))}
                    icon={<Cog className="w-4 h-4" />}
                    title="Re-encode"
                    desc="Custom quality, slower"
                  />
                </div>
              </fieldset>

              {options.mode === 'reencode' && (
                <SelectField
                  label="Resolution"
                  value={options.resolution}
                  onChange={(v) => setExportOptions((o) => ({ ...o, resolution: v as ExportOptions['resolution'] }))}
                  options={[
                    { value: '720p', label: '720p (HD)' },
                    { value: '1080p', label: '1080p (Full HD)' },
                    { value: '4k', label: '4K (Ultra HD)' },
                  ]}
                />
              )}

              {options.aspectRatio !== 'source' && (
                <ReframeControls
                  value={options.reframe}
                  onChange={(reframe) => setExportOptions((o) => ({ ...o, reframe }))}
                />
              )}

              <SelectField
                label="Format"
                value={options.format}
                onChange={(v) => setExportOptions((o) => ({ ...o, format: v as ExportOptions['format'] }))}
                options={[
                  { value: 'mp4', label: 'MP4 (H.264)' },
                  { value: 'mov', label: 'MOV (QuickTime)' },
                  { value: 'webm', label: 'WebM (VP9)' },
                ]}
              />

              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={options.enhanceAudio}
                  onChange={(e) => setExportOptions((o) => ({ ...o, enhanceAudio: e.target.checked }))}
                  className="w-4 h-4 rounded bg-editor-surface border-editor-border accent-editor-accent"
                />
                <span className="text-xs">Enhance audio (Studio Sound)</span>
              </label>

              <BackgroundRemovalControls
                value={options.backgroundRemoval}
                capabilities={backgroundCapabilities}
                onChange={(backgroundRemoval) => setExportOptions((o) => ({ ...o, backgroundRemoval }))}
              />

              {options.captions === 'burn-in' && options.captionStyle && (
                <CaptionStyleControls
                  value={options.captionStyle}
                  onChange={(captionStyle) => setExportOptions((o) => ({ ...o, captionStyle }))}
                />
              )}

              {options.mode === 'fast' && !hasCuts && (
                <p className="text-[10px] text-editor-text-muted text-center">
                  Fast mode copies compatible streams. Framing, audio edits and burn-in require encoding.
                </p>
              )}
              {options.mode === 'fast' && hasCuts && (
                <div className="flex items-start gap-1.5 p-2 bg-editor-accent/10 rounded text-[10px] text-editor-accent">
                  <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  <span>
                    This edit will re-encode automatically to keep word cuts precise.
                  </span>
                </div>
              )}
              {options.aspectRatio !== 'source' && (
                <div className="flex items-start gap-1.5 p-2 bg-editor-accent/10 rounded text-[10px] text-editor-accent">
                  <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  <span>
                    Social presets crop the source into the selected frame. Use reframe to keep off-center
                    subjects inside the safe area.
                  </span>
                </div>
              )}
              {options.backgroundRemoval?.enabled && !backgroundCapabilities?.available && (
                <div className="flex items-start gap-1.5 p-2 bg-editor-warning/10 rounded text-[10px] text-editor-warning">
                  <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  <span>
                    Background removal needs local MediaPipe and OpenCV installed in the backend environment.
                  </span>
                </div>
              )}
            </div>}
          </>
        )}
        {window.electronAPI && <p className="text-xs leading-5 text-editor-text-muted">Existing files are kept. Duplicate names get a number.</p>}
        <button
          type="button"
          onClick={() => setShowExportChecks((current) => !current)}
          aria-expanded={showExportChecks}
          aria-controls="export-checks"
          className="w-full rounded border border-editor-border bg-editor-surface px-3 py-2 text-left text-xs text-editor-text-muted hover:text-editor-text"
        >
          {showExportChecks ? 'Hide export checks' : 'Export checks'}
        </button>

        {showExportChecks && <div id="export-checks" className="grid grid-cols-2 gap-2 rounded border border-editor-border bg-editor-surface p-2">
          {preflight.items.map((item) => (
            <div key={item.label} className="min-w-0 rounded bg-editor-bg px-2 py-1.5">
              <div className="flex items-center gap-1 text-[10px] font-medium text-editor-text-muted">
                {item.state === 'ready' ? (
                  <CheckCircle2 className="h-3 w-3 shrink-0 text-editor-success" />
                ) : (
                  <AlertTriangle className={`h-3 w-3 shrink-0 ${item.state === 'blocked' ? 'text-editor-danger' : 'text-editor-warning'}`} />
                )}
                {item.label}
              </div>
              <div className="mt-0.5 truncate text-[10px] text-editor-text" title={item.detail}>{item.detail}</div>
            </div>
          ))}
        </div>}

        {exportHistory.length > 0 && window.electronAPI && (
          <details className="rounded border border-editor-border bg-editor-surface p-2 text-[10px] text-editor-text-muted">
            <summary className="cursor-pointer text-editor-text">Export history</summary>
            <div className="mt-2 flex items-center justify-between gap-2">
              <span>{exportHistory.length} recent export{exportHistory.length === 1 ? '' : 's'}</span>
              <button
                onClick={clearExportHistory}
                className="rounded bg-editor-border px-2 py-1 text-[10px] text-editor-text-muted hover:bg-editor-bg"
              >
                Clear
              </button>
            </div>
            <div className="mt-2 space-y-1">
              {exportHistory.map((item) => (
                <div key={`${item.outputPath}-${item.exportedAt}`} className="flex items-center justify-between gap-2 rounded bg-editor-bg px-2 py-1">
                  <div className="min-w-0">
                    <div className="truncate text-editor-text">{getDownloadFilename(item.outputPath, 'Export')}</div>
                    <div>{new Date(item.exportedAt).toLocaleString()} · {item.preset} · {item.format.toUpperCase()}</div>
                  </div>
                  <div className="flex shrink-0 gap-1">
                    <button
                      onClick={() => openPath(item.outputPath)}
                      className="rounded bg-editor-border px-2 py-1 text-[10px] text-editor-text-muted hover:bg-editor-surface"
                    >
                      Open
                    </button>
                    <button
                      onClick={() => revealPath(item.outputPath)}
                      className="rounded bg-editor-border px-2 py-1 text-[10px] text-editor-text-muted hover:bg-editor-surface"
                    >
                      Reveal
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </details>
        )}

        {exportLogs.length > 0 && (
          <details className="rounded border border-editor-border bg-editor-surface p-2 text-[10px] text-editor-text-muted">
            <summary className="cursor-pointer text-editor-text">Job log</summary>
            <div className="mt-2 max-h-32 space-y-1 overflow-y-auto">
              {exportLogs.slice(-8).map((entry, index) => (
                <div key={`${entry.time}-${index}`} className="break-words">
                  {new Date(entry.time).toLocaleTimeString()} - {entry.message}
                </div>
              ))}
            </div>
          </details>
        )}

      </div>
      <div className="full-export-footer">
        {isExporting && (
          <div className="space-y-1">
            <div className="h-1.5 rounded-full bg-editor-border overflow-hidden">
              <div
                className="h-full rounded-full bg-editor-accent transition-all"
                style={{ width: `${Math.max(4, Math.min(100, exportProgress))}%` }}
              />
            </div>
            <p className="text-[10px] text-editor-text-muted text-center">
              {exportMessage || 'Exporting'}
            </p>
          </div>
        )}

        {visibleExportError && (
          <div role="alert" className="space-y-2 rounded bg-editor-danger/10 border border-editor-danger/30 p-2 text-[11px] text-editor-danger">
            <div>{visibleExportError}</div>
            {canRetryExport && (
              <button
                onClick={retryExport}
                className="rounded bg-editor-danger/20 px-2 py-1 text-[10px] text-editor-danger hover:bg-editor-danger/30"
              >
                Retry export
              </button>
            )}
            {!audioOnly && options.mode === 'fast' && (
              <button
                onClick={retryWithReencode}
                className="ml-2 rounded bg-editor-accent/20 px-2 py-1 text-[10px] text-editor-accent hover:bg-editor-accent/30"
              >
                Retry with Re-encode
              </button>
            )}
          </div>
        )}

        {exportResult && (
          <div role="status" className="space-y-1 rounded bg-editor-success/10 border border-editor-success/30 p-2 text-[11px] text-editor-success">
            <div>Exported to {exportResult.outputPath}</div>
            {exportResult.srtPath && <div>Captions saved to {exportResult.srtPath}</div>}
            {window.electronAPI && (
              <div className="flex flex-wrap gap-1">
                <button
                  onClick={() => openPath(exportResult.outputPath)}
                  className="inline-flex items-center gap-1 rounded bg-editor-success/20 px-2 py-1 text-[10px] text-editor-success hover:bg-editor-success/30"
                >
                  <ExternalLink className="h-3 w-3" />
                  Open file
                </button>
                <button
                  onClick={() => revealPath(exportResult.outputPath)}
                  className="inline-flex items-center gap-1 rounded bg-editor-success/20 px-2 py-1 text-[10px] text-editor-success hover:bg-editor-success/30"
                >
                  <FolderOpen className="h-3 w-3" />
                  Reveal in Finder
                </button>
              </div>
            )}
            {exportResult.downloadUrl && !window.electronAPI && (
              <a
                href={exportResult.downloadUrl}
                download={getDownloadFilename(exportResult.outputPath, `scriptcut_export.${options.format}`)}
                className="inline-flex rounded bg-editor-success/20 px-2 py-1 text-[10px] text-editor-success hover:bg-editor-success/30"
              >
                Download {exportResult.outputPath.toLowerCase().endsWith('.wav') ? 'audio' : 'video'}
              </a>
            )}
            {exportResult.srtDownloadUrl && !window.electronAPI && (
              <a
                href={exportResult.srtDownloadUrl}
                download={getDownloadFilename(exportResult.srtPath || '', 'scriptcut_export.srt')}
                className="ml-2 inline-flex rounded bg-editor-success/20 px-2 py-1 text-[10px] text-editor-success hover:bg-editor-success/30"
              >
                Download captions
              </a>
            )}
            {exportResult.warnings.map((warning) => (
              <div key={warning} className="text-editor-warning">
                {warning}
              </div>
            ))}
          </div>
        )}

        {/* Export button */}
        <div className="flex gap-2">
          <button
            onClick={handleExport}
            disabled={isExporting || !preflight.ready}
            className="flex flex-1 items-center justify-center gap-2 px-4 py-3 bg-editor-accent hover:bg-editor-accent-hover disabled:opacity-50 rounded-lg text-sm font-semibold transition-colors"
          >
            {isExporting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Exporting... {Math.round(exportProgress)}%
              </>
            ) : (
              <>
                <Download className="w-4 h-4" />
                {audioOnly ? 'Export WAV' : 'Export Video'}
              </>
            )}
          </button>
          {isExporting && exportJobId && (
            <button
              onClick={cancelExport}
              disabled={exportJobStatus === 'canceling'}
              className="flex items-center justify-center px-3 py-3 bg-editor-border text-editor-text-muted hover:bg-editor-surface rounded-lg transition-colors"
              title={exportJobStatus === 'canceling' ? 'Cancel requested' : 'Cancel export'}
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

      </div>
    </div>
  );
}

function ReframeControls({
  value,
  onChange,
}: {
  value: ExportOptions['reframe'];
  onChange: (value: NonNullable<ExportOptions['reframe']>) => void;
}) {
  const current = value ?? { x: 50, y: 50 };
  const update = (patch: Partial<NonNullable<ExportOptions['reframe']>>) =>
    onChange({ ...current, ...patch });

  return (
    <fieldset className="space-y-2 rounded border border-editor-border bg-editor-surface/60 p-2">
      <legend className="px-1 text-xs font-medium text-editor-text-muted">Reframe</legend>
      <RangeField
        label="Horizontal"
        value={current.x}
        leftLabel="Left"
        rightLabel="Right"
        onChange={(x) => update({ x })}
      />
      <RangeField
        label="Vertical"
        value={current.y}
        leftLabel="Top"
        rightLabel="Bottom"
        onChange={(y) => update({ y })}
      />
      <button
        type="button"
        onClick={() => onChange({ x: 50, y: 50 })}
        className="rounded bg-editor-border px-2 py-1 text-[10px] text-editor-text-muted hover:bg-editor-bg"
      >
        Center crop
      </button>
    </fieldset>
  );
}

function RangeField({
  label,
  value,
  leftLabel,
  rightLabel,
  onChange,
}: {
  label: string;
  value: number;
  leftLabel: string;
  rightLabel: string;
  onChange: (value: number) => void;
}) {
  return (
    <label className="block space-y-1">
      <div className="flex items-center justify-between text-[11px]">
        <span className="text-editor-text">{label}</span>
        <span className="font-mono text-editor-text-muted">{Math.round(value)}%</span>
      </div>
      <input
        type="range"
        min={0}
        max={100}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
        className="w-full accent-editor-accent"
      />
      <div className="flex justify-between text-[10px] text-editor-text-muted">
        <span>{leftLabel}</span>
        <span>{rightLabel}</span>
      </div>
    </label>
  );
}

function BackgroundRemovalControls({
  value,
  capabilities,
  onChange,
}: {
  value: ExportOptions['backgroundRemoval'];
  capabilities: BackgroundCapabilities | null;
  onChange: (value: NonNullable<ExportOptions['backgroundRemoval']>) => void;
}) {
  const current = value ?? { enabled: false, replacement: 'blur' as const, color: '#111827' };
  const update = (patch: Partial<NonNullable<ExportOptions['backgroundRemoval']>>) =>
    onChange({ ...current, ...patch });

  const chooseImage = async () => {
    const imagePath = await window.electronAPI?.openFile({
      filters: [
        { name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'webp'] },
      ],
    });
    if (imagePath) update({ imagePath, replacement: 'image' });
  };

  return (
    <fieldset className="space-y-2">
      <label className="flex items-center justify-between gap-3 cursor-pointer">
        <span className="space-y-0.5">
          <span className="block text-xs font-medium">Remove background</span>
          <span className="block text-[10px] text-editor-text-muted">
            {capabilities?.available ? 'Local person segmentation at export' : 'Requires MediaPipe + OpenCV'}
          </span>
        </span>
        <input
          type="checkbox"
          checked={current.enabled}
          onChange={(e) => update({ enabled: e.target.checked })}
          className="w-4 h-4 rounded bg-editor-surface border-editor-border accent-editor-accent"
        />
      </label>

      {current.enabled && (
        <div className="space-y-2 rounded border border-editor-border bg-editor-surface p-2">
          <SelectField
            label="Replacement"
            value={current.replacement}
            onChange={(replacement) =>
              update({ replacement: replacement as NonNullable<ExportOptions['backgroundRemoval']>['replacement'] })
            }
            options={[
              { value: 'blur', label: 'Blur source' },
              { value: 'color', label: 'Solid color' },
              { value: 'image', label: 'Image' },
            ]}
          />

          {current.replacement === 'color' && (
            <ColorField
              label="Background"
              value={current.color}
              onChange={(color) => update({ color })}
            />
          )}

          {current.replacement === 'image' && (
            <button
              onClick={chooseImage}
              className="flex w-full items-center justify-center gap-2 rounded border border-editor-border bg-editor-bg px-3 py-2 text-xs text-editor-text-muted hover:text-editor-text"
            >
              <Image className="w-3.5 h-3.5" />
              {current.imagePath ? 'Change Image' : 'Choose Image'}
            </button>
          )}

          {current.imagePath && current.replacement === 'image' && (
            <div className="truncate text-[10px] text-editor-text-muted">{current.imagePath}</div>
          )}
        </div>
      )}
    </fieldset>
  );
}

function CaptionStyleControls({
  value,
  onChange,
}: {
  value: CaptionStyle;
  onChange: (style: CaptionStyle) => void;
}) {
  const update = (patch: Partial<CaptionStyle>) => onChange({ ...value, ...patch });

  return (
    <fieldset className="space-y-3">
      <legend className="text-xs text-editor-text-muted font-medium">Caption Style</legend>
      <div className="grid grid-cols-3 gap-2">
        {Object.entries(CAPTION_PRESETS).map(([key, preset]) => (
          <button
            key={key}
            onClick={() => onChange(preset)}
            className={`rounded border px-2 py-2 text-xs transition-colors ${
              value.preset === key
                ? 'border-editor-accent bg-editor-accent/10 text-editor-accent'
                : 'border-editor-border text-editor-text-muted hover:text-editor-text'
            }`}
          >
            {key === 'clean' ? 'Clean' : key === 'creator' ? 'Creator' : 'Karaoke'}
          </button>
        ))}
      </div>

      <CaptionPreview style={value} />

      <div className="grid grid-cols-2 gap-2">
        <SelectField
          label="Position"
          value={value.position}
          onChange={(position) => update({ position: position as CaptionStyle['position'], preset: undefined })}
          options={[
            { value: 'bottom', label: 'Bottom' },
            { value: 'center', label: 'Center' },
            { value: 'top', label: 'Top' },
          ]}
        />
        <SelectField
          label="Words"
          value={String(value.wordsPerLine ?? 8)}
          onChange={(wordsPerLine) => update({ wordsPerLine: Number(wordsPerLine), preset: undefined })}
          options={[
            { value: '3', label: '3 words' },
            { value: '5', label: '5 words' },
            { value: '8', label: '8 words' },
            { value: '12', label: '12 words' },
          ]}
        />
      </div>

      <SelectField
        label="Motion"
        value={value.animation || 'none'}
        onChange={(animation) => update({ animation: animation as CaptionStyle['animation'], preset: undefined })}
        options={[
          { value: 'none', label: 'Static' },
          { value: 'pop', label: 'Pop in' },
          { value: 'karaoke', label: 'Word timed' },
        ]}
      />

      <label className="space-y-1 block">
        <span className="text-xs text-editor-text-muted font-medium">Font Size</span>
        <input
          type="range"
          min="32"
          max="84"
          value={value.fontSize}
          onChange={(e) => update({ fontSize: Number(e.target.value), preset: undefined })}
          className="w-full accent-editor-accent"
        />
        <span className="block text-[10px] text-editor-text-muted">{value.fontSize}px</span>
      </label>

      <div className="grid grid-cols-2 gap-2">
        <ColorField
          label="Text"
          value={value.fontColor}
          onChange={(fontColor) => update({ fontColor, preset: undefined })}
        />
        <ColorField
          label="Background"
          value={value.backgroundColor}
          onChange={(backgroundColor) => update({ backgroundColor, preset: undefined })}
        />
      </div>

      <label className="flex items-center gap-2 cursor-pointer">
        <input
          type="checkbox"
          checked={value.bold}
          onChange={(e) => update({ bold: e.target.checked, preset: undefined })}
          className="w-4 h-4 rounded bg-editor-surface border-editor-border accent-editor-accent"
        />
        <span className="text-xs">Bold captions</span>
      </label>
    </fieldset>
  );
}

function ColorField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <label className="space-y-1 block">
      <span className="text-xs text-editor-text-muted font-medium">{label}</span>
      <span className="flex items-center gap-2 rounded border border-editor-border bg-editor-surface px-2 py-1.5">
        <input
          type="color"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="h-5 w-5 shrink-0 cursor-pointer border-0 bg-transparent p-0"
        />
        <span className="font-mono text-[10px] text-editor-text-muted uppercase">{value}</span>
      </span>
    </label>
  );
}

function ModeCard({
  active,
  onClick,
  icon,
  title,
  desc,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  title: string;
  desc: string;
}) {
  return (
    <button
      onClick={onClick}
      aria-pressed={active}
      className={`export-mode transition-colors ${
        active
          ? 'border-editor-accent bg-editor-accent/10'
          : 'border-editor-border hover:border-editor-text-muted'
      }`}
    >
      {icon}
      <span className="text-xs font-medium">{title}</span>
      <span className="text-[10px] text-editor-text-muted">{desc}</span>
    </button>
  );
}

function SelectField({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: Array<{ value: string; label: string }>;
}) {
  return (
    <div className="space-y-1">
      <label className="text-xs text-editor-text-muted font-medium">{label}</label>
      <select
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full px-3 py-2 bg-editor-surface border border-editor-border rounded-lg text-xs text-editor-text focus:outline-none focus:border-editor-accent"
      >
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
    </div>
  );
}
