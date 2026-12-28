import { create } from 'zustand';
import { temporal } from 'zundo';
import { normalizeChapters } from '../utils/chapters';
import type { Chapter, Word, Segment, DeletedRange, EditOperation, EditOperationKind, ProjectExportOptions, TranscriptionResult } from '../types/project';
import type { ClipPresentationPreview } from '../utils/clipPresentation';
import { useAIStore } from './aiStore';
import { invalidateClipDraftsForTimelineChange } from '../utils/clipDrafts';
import { collectEditIds, createUniqueEditId, normalizeLoadedEditIds } from '../utils/editIds';
import { getPlayableSegments } from '../utils/playback';
import { editorHistoryEqual, partializeEditorHistory, type EditorHistoryState } from '../utils/editorHistory';

interface EditorState {
  videoPath: string | null;
  videoUrl: string | null;
  words: Word[];
  segments: Segment[];
  chapters: Chapter[];
  deletedRanges: DeletedRange[];
  editOperations: EditOperation[];
  exportOptions: ProjectExportOptions;
  language: string;
  projectCreatedAt: string;
  projectModifiedAt: string;

  currentTime: number;
  activeWordIndex: number;
  duration: number;
  isPlaying: boolean;
  seekRequest: {
    id: number;
    time: number;
    direction: 'forward' | 'backward';
    play: boolean;
  } | null;
  previewRangeEnd: number | null;
  previewSourceRange: boolean;
  previewCuts: boolean;
  previewAspectRatio: 'source' | 'vertical' | 'square';
  clipPresentationPreview: ClipPresentationPreview | null;

  selectedWordIndices: number[];
  hoveredWordIndex: number | null;

  isTranscribing: boolean;
  transcriptionProgress: number;
  isExporting: boolean;
  exportProgress: number;

  backendUrl: string;
}

interface EditorActions {
  setBackendUrl: (url: string) => void;
  loadVideo: (path: string, videoUrl: string) => void;
  setTranscription: (result: TranscriptionResult) => void;
  setCurrentTime: (time: number) => void;
  setDuration: (duration: number) => void;
  setIsPlaying: (playing: boolean) => void;
  requestSeek: (time: number, direction?: 'forward' | 'backward', play?: boolean) => void;
  requestPreviewRange: (start: number, end: number, source?: boolean) => void;
  clearPreviewRange: () => void;
  setPreviewCuts: (enabled: boolean) => void;
  setPreviewAspectRatio: (aspectRatio: EditorState['previewAspectRatio']) => void;
  setClipPresentationPreview: (preview: ClipPresentationPreview) => void;
  clearClipPresentationPreview: () => void;
  setExportOptions: (options: ProjectExportOptions | ((current: ProjectExportOptions) => ProjectExportOptions)) => void;
  setSelectedWordIndices: (indices: number[]) => void;
  setHoveredWordIndex: (index: number | null) => void;
  saveChapter: (chapter: Chapter) => boolean;
  removeChapter: (id: string) => void;
  correctWord: (index: number, text: string, all?: boolean) => void;
  deleteSelectedWords: () => void;
  muteSelectedWords: () => void;
  replaceSelectedWordsWithRoomTone: () => void;
  hideSelectedWordsFromCaptions: () => void;
  deleteWordRange: (startIndex: number, endIndex: number) => void;
  deleteWordIndices: (indices: number[]) => void;
  addEditOperation: (kind: EditOperationKind, indices: number[]) => void;
  renameSpeaker: (speaker: string, label: string) => void;
  selectSpeakerWords: (speaker: string) => void;
  deleteSpeakerWords: (speaker: string) => void;
  restoreRange: (rangeId: string) => void;
  restoreEditOperation: (operationId: string) => void;
  setTranscribing: (active: boolean, progress?: number) => void;
  setExporting: (active: boolean, progress?: number) => void;
  getKeepSegments: () => Array<{ start: number; end: number }>;
  getMutedRanges: () => Array<{ start: number; end: number; kind: 'mute' | 'room-tone' }>;
  getCaptionHiddenIndices: () => number[];
  getWordAtTime: (time: number) => number;
  loadProject: (projectData: ProjectData, videoUrl: string) => void;
  reset: () => void;
}

interface ProjectData {
  videoPath: string;
  words?: Word[];
  segments?: Segment[];
  chapters?: Chapter[];
  deletedRanges?: DeletedRange[];
  editOperations?: EditOperation[];
  exportOptions?: ProjectExportOptions;
  language?: string;
  createdAt?: string;
  modifiedAt?: string;
}

const initialState: EditorState = {
  videoPath: null,
  videoUrl: null,
  words: [],
  segments: [],
  chapters: [],
  deletedRanges: [],
  editOperations: [],
  exportOptions: {
    preset: 'source',
    mode: 'fast',
    resolution: '1080p',
    aspectRatio: 'source',
    reframe: {
      x: 50,
      y: 50,
    },
    format: 'mp4',
    enhanceAudio: false,
    captions: 'none',
    captionStyle: {
      preset: 'clean',
      fontName: 'Arial',
      fontSize: 48,
      fontColor: '#ffffff',
      backgroundColor: '#000000',
      position: 'bottom',
      bold: true,
      wordsPerLine: 8,
    },
    backgroundRemoval: {
      enabled: false,
      replacement: 'blur',
      color: '#111827',
    },
  },
  language: '',
  projectCreatedAt: '',
  projectModifiedAt: '',
  currentTime: 0,
  activeWordIndex: -1,
  duration: 0,
  isPlaying: false,
  seekRequest: null,
  previewRangeEnd: null,
  previewSourceRange: false,
  previewCuts: true,
  previewAspectRatio: 'source',
  clipPresentationPreview: null,
  selectedWordIndices: [],
  hoveredWordIndex: null,
  isTranscribing: false,
  transcriptionProgress: 0,
  isExporting: false,
  exportProgress: 0,
  backendUrl: 'http://localhost:8642',
};

export function isClipTimelineMutationBlocked() {
  return useAIStore.getState().clipDrafts.some((draft) => draft.status === 'exporting');
}

export function invalidateClipPreparationForTimelineChange() {
  const aiState = useAIStore.getState();
  const nextDrafts = invalidateClipDraftsForTimelineChange(aiState.clipDrafts);
  if (nextDrafts !== aiState.clipDrafts) aiState.setClipDrafts(nextDrafts);
}

export const useEditorStore = create<EditorState & EditorActions>()(
  temporal<EditorState & EditorActions, [], [], EditorHistoryState>(
    (set, get) => ({
      ...initialState,

      setBackendUrl: (url) => set({ backendUrl: url }),

      loadVideo: (path, videoUrl) => {
        const backend = get().backendUrl;
        set({
          ...initialState,
          backendUrl: backend,
          videoPath: path,
          videoUrl,
        });
        useEditorStore.temporal.getState().clear();
      },

      setTranscription: (result) => {
        let globalIdx = 0;
        const annotatedSegments = result.segments.map((seg) => {
          const annotated = { ...seg, globalStartIndex: globalIdx };
          globalIdx += seg.words.length;
          return annotated;
        });
        set({
          words: result.words,
          segments: annotatedSegments,
          chapters: [],
          language: result.language,
          activeWordIndex: getWordIndexAtTime(result.words, get().currentTime),
          deletedRanges: [],
          editOperations: [],
          selectedWordIndices: [],
          projectCreatedAt: new Date().toISOString(),
          projectModifiedAt: new Date().toISOString(),
        });
        useEditorStore.temporal.getState().clear();
      },

      setCurrentTime: (time) =>
        set((state) => {
          const activeWordIndex = getWordIndexAtTime(state.words, time);
          if (activeWordIndex === state.activeWordIndex) return { currentTime: time };
          return { currentTime: time, activeWordIndex };
        }),
      setDuration: (duration) => set({ duration }),
      setIsPlaying: (playing) => set({ isPlaying: playing }),
      requestSeek: (time, direction = 'forward', play = false) =>
        set((state) => ({
          previewRangeEnd: null,
          previewSourceRange: false,
          seekRequest: {
            id: (state.seekRequest?.id ?? 0) + 1,
            time,
            direction,
            play,
          },
        })),
      requestPreviewRange: (start, end, source = false) =>
        set((state) => ({
          previewRangeEnd: Math.max(start, end),
          previewSourceRange: source,
          seekRequest: {
            id: (state.seekRequest?.id ?? 0) + 1,
            time: start,
            direction: 'forward',
            play: true,
          },
        })),
      clearPreviewRange: () => set({ previewRangeEnd: null, previewSourceRange: false }),
      setPreviewCuts: (enabled) => set({ previewCuts: enabled }),
      setPreviewAspectRatio: (aspectRatio) => set({ previewAspectRatio: aspectRatio }),
      setClipPresentationPreview: (preview) => set({ clipPresentationPreview: preview }),
      clearClipPresentationPreview: () => set({ clipPresentationPreview: null }),
      setExportOptions: (options) =>
        set((state) => ({
          exportOptions: typeof options === 'function' ? options(state.exportOptions) : options,
        })),
      setSelectedWordIndices: (indices) => set({ selectedWordIndices: indices }),
      setHoveredWordIndex: (index) => set({ hoveredWordIndex: index }),

      saveChapter: (chapter) => {
        const { chapters, duration } = get();
        const [next] = normalizeChapters([chapter]);
        if (!next || Math.round(next.time * 1000) >= Math.round(duration * 1000) ||
          chapters.some((entry) => entry.id !== next.id && entry.time === next.time)) return false;
        const others = chapters.filter((entry) => entry.id !== next.id);
        set({ chapters: [...others, next].sort((a, b) => a.time - b.time) });
        return true;
      },
      removeChapter: (id) => set((state) => ({
        chapters: state.chapters.filter((entry) => entry.id !== id),
      })),

      // A correction keeps the original timing slot, speaker, and all word indices.
      correctWord: (index, text, all = false) => {
        const { words, segments } = get();
        const original = words[index]?.word;
        const replacement = text.replace(/\s+/g, ' ').trim();
        if (!original || !replacement || replacement.length > 100 || replacement === original.trim()
          || isClipTimelineMutationBlocked()) return;
        const nextWords = words.map((word, i) =>
          i === index || (all && word.word.trim() === original.trim())
            ? { ...word, word: replacement } : word);
        const nextSegments = segments.map((segment) => {
          const first = segment.globalStartIndex;
          if (!segment.words.some((_, offset) => nextWords[first + offset] !== words[first + offset])) return segment;
          const updated = segment.words.map((word, offset) => nextWords[first + offset] ?? word);
          return { ...segment, words: updated, text: updated.map((word) => word.word.trim()).join(' ') };
        });
        set({ words: nextWords, segments: nextSegments });
        invalidateClipPreparationForTimelineChange();
      },

      deleteSelectedWords: () => {
        const { selectedWordIndices, deleteWordIndices } = get();
        deleteWordIndices(selectedWordIndices);
      },

      muteSelectedWords: () => {
        const { selectedWordIndices, addEditOperation } = get();
        addEditOperation('mute', selectedWordIndices);
      },

      replaceSelectedWordsWithRoomTone: () => {
        const { selectedWordIndices, addEditOperation } = get();
        addEditOperation('room-tone', selectedWordIndices);
      },

      hideSelectedWordsFromCaptions: () => {
        const { selectedWordIndices, addEditOperation } = get();
        addEditOperation('caption-only', selectedWordIndices);
      },

      deleteWordRange: (startIndex, endIndex) => {
        if (!Number.isInteger(startIndex) || !Number.isInteger(endIndex) || startIndex < 0
          || endIndex >= get().words.length || endIndex < startIndex) return;
        get().deleteWordIndices(Array.from({ length: endIndex - startIndex + 1 }, (_, offset) => startIndex + offset));
      },

      deleteWordIndices: (indices) => {
        const { words, deletedRanges, editOperations } = get();
        if (indices.length === 0) return;
        if (isClipTimelineMutationBlocked()) return;

        const alreadyCut = new Set(deletedRanges.flatMap((range) => range.wordIndices));
        const sorted = [...new Set(indices)]
          .filter((index) => Number.isInteger(index) && index >= 0 && index < words.length)
          .sort((a, b) => a - b);
        if (sorted.length === 0) return;

        const ranges: DeletedRange[] = [];
        const usedIds = collectEditIds(deletedRanges, editOperations);
        let start = sorted[0];
        let prev = sorted[0];

        const flush = () => {
          // Group the requested selection first. A previous cut inside a
          // phrase must not leave the pauses on either side in the edit.
          const wordIndices = Array.from({ length: prev - start + 1 }, (_, i) => start + i);
          if (wordIndices.every((index) => alreadyCut.has(index))) return;
          const id = createUniqueEditId('dr', usedIds);
          usedIds.add(id);
          ranges.push({
            id,
            start: words[start].start,
            end: wordIndices.reduce((latest, index) => Math.max(latest, words[index].end), words[prev].end),
            wordIndices,
          });
        };

        for (let i = 1; i < sorted.length; i++) {
          if (sorted[i] === prev + 1) {
            prev = sorted[i];
          } else {
            flush();
            start = sorted[i];
            prev = sorted[i];
          }
        }
        flush();
        if (ranges.length === 0) return;

        set({
          deletedRanges: [...deletedRanges, ...ranges],
          editOperations: [...editOperations, ...ranges.map(deletedRangeToOperation)],
          selectedWordIndices: [],
        });
        invalidateClipPreparationForTimelineChange();
      },

      addEditOperation: (kind, indices) => {
        const { words, deletedRanges, editOperations } = get();
        if (indices.length === 0) return;
        if (
          (kind === 'mute' || kind === 'room-tone' || kind === 'caption-only' || kind === 'delete') &&
          isClipTimelineMutationBlocked()
        ) return;

        const sorted = [...new Set(indices)]
          .filter((index) => Number.isInteger(index) && index >= 0 && index < words.length)
          .sort((a, b) => a - b);
        if (sorted.length === 0) return;

        const ranges: EditOperation[] = [];
        const usedIds = collectEditIds(deletedRanges, editOperations);
        let start = sorted[0];
        let prev = sorted[0];

        const flush = () => {
          const id = createUniqueEditId('op', usedIds);
          usedIds.add(id);
          ranges.push({
            id,
            kind,
            start: words[start].start,
            end: words[prev].end,
            wordIndices: Array.from({ length: prev - start + 1 }, (_, i) => start + i),
          });
        };

        for (let i = 1; i < sorted.length; i++) {
          if (sorted[i] === prev + 1) {
            prev = sorted[i];
          } else {
            flush();
            start = sorted[i];
            prev = sorted[i];
          }
        }
        flush();

        set({
          editOperations: [...editOperations, ...ranges],
          selectedWordIndices: [],
        });
        if (kind === 'mute' || kind === 'room-tone' || kind === 'caption-only' || kind === 'delete') {
          invalidateClipPreparationForTimelineChange();
        }
      },

      renameSpeaker: (speaker, label) => {
        const { words, segments, deletedRanges, editOperations } = get();
        const nextLabel = label.trim();
        if (!nextLabel || nextLabel === speaker) return;
        const wordIndices = words
          .map((word, index) => (word.speaker === speaker ? index : -1))
          .filter((index) => index >= 0);
        if (wordIndices.length === 0) return;
        const firstWord = words[wordIndices[0]];
        const lastWord = words[wordIndices[wordIndices.length - 1]];
        const usedIds = collectEditIds(deletedRanges, editOperations);
        const operation: EditOperation = {
          id: createUniqueEditId('op', usedIds),
          kind: 'speaker-label',
          start: firstWord.start,
          end: lastWord.end,
          wordIndices,
          originalSpeaker: speaker,
          speakerLabel: nextLabel,
        };

        set({
          words: words.map((word) =>
            word.speaker === speaker ? { ...word, speaker: nextLabel } : word,
          ),
          segments: segments.map((segment) => ({
            ...segment,
            speaker: segment.speaker === speaker ? nextLabel : segment.speaker,
            words: segment.words.map((word) =>
              word.speaker === speaker ? { ...word, speaker: nextLabel } : word,
            ),
          })),
          editOperations: [...editOperations, operation],
        });
      },

      selectSpeakerWords: (speaker) => {
        const { words } = get();
        set({
          selectedWordIndices: words
            .map((word, index) => (word.speaker === speaker ? index : -1))
            .filter((index) => index >= 0),
        });
      },

      deleteSpeakerWords: (speaker) => {
        const { words, deleteWordIndices } = get();
        deleteWordIndices(
          words
            .map((word, index) => (word.speaker === speaker ? index : -1))
            .filter((index) => index >= 0),
        );
      },

      restoreRange: (rangeId) => {
        const { deletedRanges, editOperations } = get();
        if (!deletedRanges.some((range) => range.id === rangeId)) return;
        if (isClipTimelineMutationBlocked()) return;
        set({
          deletedRanges: deletedRanges.filter((r) => r.id !== rangeId),
          editOperations: editOperations.filter((operation) => operation.id !== rangeId),
        });
        invalidateClipPreparationForTimelineChange();
      },

      restoreEditOperation: (operationId) => {
        const { editOperations, words, segments } = get();
        const operation = editOperations.find((candidate) => candidate.id === operationId);
        if (!operation) return;

        const outputAffecting =
          operation.kind === 'delete' ||
          operation.kind === 'mute' ||
          operation.kind === 'room-tone' ||
          operation.kind === 'caption-only';
        if (outputAffecting && isClipTimelineMutationBlocked()) return;

        if (operation.kind === 'delete') {
          set({
            deletedRanges: get().deletedRanges.filter((range) => range.id !== operationId),
            editOperations: editOperations.filter((candidate) => candidate.id !== operationId),
          });
          invalidateClipPreparationForTimelineChange();
          return;
        }

        if (operation.kind === 'speaker-label' && operation.originalSpeaker) {
          const affected = new Set(operation.wordIndices);
          set({
            words: words.map((word, index) =>
              affected.has(index) ? { ...word, speaker: operation.originalSpeaker } : word,
            ),
            segments: segments.map((segment) => {
              const startIndex = segment.globalStartIndex ?? 0;
              const nextWords = segment.words.map((word, localIndex) =>
                affected.has(startIndex + localIndex)
                  ? { ...word, speaker: operation.originalSpeaker }
                  : word,
              );
              return {
                ...segment,
                speaker:
                  nextWords.length > 0 && nextWords.every((word) => word.speaker === operation.originalSpeaker)
                    ? operation.originalSpeaker
                    : segment.speaker,
                words: nextWords,
              };
            }),
            editOperations: editOperations.filter((candidate) => candidate.id !== operationId),
          });
          return;
        }

        set({ editOperations: editOperations.filter((operation) => operation.id !== operationId) });
        if (outputAffecting) invalidateClipPreparationForTimelineChange();
      },

      setTranscribing: (active, progress) =>
        set({
          isTranscribing: active,
          transcriptionProgress: progress ?? (active ? 0 : 100),
        }),

      setExporting: (active, progress) =>
        set({
          isExporting: active,
          exportProgress: progress ?? (active ? 0 : 100),
        }),

      getKeepSegments: () => {
        const { deletedRanges, duration } = get();
        return getPlayableSegments(duration, deletedRanges);
      },

      getMutedRanges: () =>
        get()
          .editOperations.filter((operation) => operation.kind === 'mute' || operation.kind === 'room-tone')
          .map((operation) => ({
            start: operation.start,
            end: operation.end,
            kind: operation.kind as 'mute' | 'room-tone',
          })),

      getCaptionHiddenIndices: () => {
        const hidden = new Set<number>();
        for (const operation of get().editOperations) {
          if (operation.kind !== 'caption-only') continue;
          for (const index of operation.wordIndices) hidden.add(index);
        }
        return [...hidden];
      },

      getWordAtTime: (time) => {
        return getWordIndexAtTime(get().words, time);
      },

      loadProject: (data, videoUrl) => {
        const backend = get().backendUrl;
        const normalizedEdits = normalizeLoadedEditIds(
          data.deletedRanges || [],
          data.editOperations || [],
        );

        let globalIdx = 0;
        const annotatedSegments = (data.segments || []).map((seg: Segment) => {
          const annotated = { ...seg, globalStartIndex: globalIdx };
          globalIdx += seg.words.length;
          return annotated;
        });

        set({
          ...initialState,
          backendUrl: backend,
          videoPath: data.videoPath,
          videoUrl,
          words: data.words || [],
          segments: annotatedSegments,
          chapters: normalizeChapters(data.chapters),
          deletedRanges: normalizedEdits.deletedRanges,
          editOperations: normalizedEdits.editOperations,
          exportOptions: mergeExportOptions(data.exportOptions),
          language: data.language || '',
          activeWordIndex: getWordIndexAtTime(data.words || [], 0),
          projectCreatedAt: data.createdAt || '',
          projectModifiedAt: data.modifiedAt || '',
        });
        useEditorStore.temporal.getState().clear();
      },

      reset: () => {
        set({ ...initialState, backendUrl: get().backendUrl });
        useEditorStore.temporal.getState().clear();
      },
    }),
    {
      limit: 100,
      partialize: partializeEditorHistory,
      equality: editorHistoryEqual,
    },
  ),
);

function deletedRangeToOperation(range: DeletedRange): EditOperation {
  return {
    id: range.id,
    kind: 'delete',
    start: range.start,
    end: range.end,
    wordIndices: range.wordIndices,
  };
}

function getWordIndexAtTime(words: Word[], time: number) {
  if (words.length === 0) return -1;

  let lo = 0;
  let hi = words.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >>> 1;
    const word = words[mid];
    if (word.end < time) lo = mid + 1;
    else if (word.start > time) hi = mid - 1;
    else return mid;
  }

  const previous = hi >= 0 ? hi : -1;
  const next = lo < words.length ? lo : -1;
  const previousDistance = previous >= 0 ? Math.abs(time - words[previous].end) : Number.POSITIVE_INFINITY;
  const nextDistance = next >= 0 ? Math.abs(words[next].start - time) : Number.POSITIVE_INFINITY;
  const nearestDistance = Math.min(previousDistance, nextDistance);

  if (nearestDistance > 0.35) return -1;
  return previousDistance <= nextDistance ? previous : next;
}

function mergeExportOptions(options?: ProjectExportOptions): ProjectExportOptions {
  const defaults = initialState.exportOptions;
  return {
    ...defaults,
    ...options,
    reframe: {
      x: options?.reframe?.x ?? defaults.reframe?.x ?? 50,
      y: options?.reframe?.y ?? defaults.reframe?.y ?? 50,
    },
    captionStyle: {
      fontName: defaults.captionStyle?.fontName ?? 'Arial',
      fontSize: defaults.captionStyle?.fontSize ?? 48,
      fontColor: defaults.captionStyle?.fontColor ?? '#ffffff',
      backgroundColor: defaults.captionStyle?.backgroundColor ?? '#000000',
      position: defaults.captionStyle?.position ?? 'bottom',
      bold: defaults.captionStyle?.bold ?? true,
      wordsPerLine: defaults.captionStyle?.wordsPerLine ?? 8,
      ...options?.captionStyle,
    },
    backgroundRemoval: {
      enabled: defaults.backgroundRemoval?.enabled ?? false,
      replacement: defaults.backgroundRemoval?.replacement ?? 'blur',
      color: defaults.backgroundRemoval?.color ?? '#111827',
      ...options?.backgroundRemoval,
    },
  };
}
