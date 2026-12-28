export interface Word {
  word: string;
  start: number;
  end: number;
  confidence: number;
  speaker?: string;
}

export interface Segment {
  id: number;
  start: number;
  end: number;
  text: string;
  words: Word[];
  speaker?: string;
  globalStartIndex: number;
}

export interface TimeRange {
  start: number;
  end: number;
}

export interface Chapter {
  id: string;
  time: number;
  title: string;
}

export interface DeletedRange extends TimeRange {
  id: string;
  wordIndices: number[];
}

export type EditOperationKind = 'delete' | 'mute' | 'caption-only' | 'speaker-label' | 'room-tone';

export interface EditOperation extends TimeRange {
  id: string;
  kind: EditOperationKind;
  wordIndices: number[];
  speakerLabel?: string;
  originalSpeaker?: string;
}

export interface ProjectFile {
  app?: 'ScriptCut' | string;
  schema?: 'scriptcut.project.v1' | string;
  version: 1;
  appVersion?: string;
  videoPath: string;
  words: Word[];
  segments: Segment[];
  deletedRanges: DeletedRange[];
  chapters?: Chapter[];
  editOperations?: EditOperation[];
  exportOptions?: ProjectExportOptions;
  aiWorkspace?: ProjectAIWorkspace;
  language: string;
  createdAt: string;
  modifiedAt: string;
}

export interface ProjectAIWorkspace {
  customFillerWords?: string;
  fillerResult?: FillerWordResult | null;
  fillerDecisions?: Record<number, FillerReviewDecision>;
  editPlanInstruction?: string;
  editPlanResult?: EditPlanResult | null;
  editPlanDecisions?: Record<string, EditPlanReviewDecision>;
  clipSuggestions?: ClipSuggestion[];
  clipDrafts?: ClipDraft[];
  clipReviewDecisions?: Record<string, ClipReviewDecision>;
}

export interface TranscriptionResult {
  words: Word[];
  segments: Segment[];
  language: string;
  engine?: string;
  model?: string;
}

export interface ExportOptions {
  outputPath: string;
  preset: 'source' | 'youtube-shorts' | 'tiktok-reels' | 'podcast-square';
  mode: 'fast' | 'reencode';
  resolution: '720p' | '1080p' | '4k';
  aspectRatio: 'source' | 'vertical' | 'square';
  reframe?: ReframeOptions;
  format: 'mp4' | 'mov' | 'webm';
  enhanceAudio: boolean;
  captions: 'none' | 'burn-in' | 'sidecar';
  captionStyle?: CaptionStyle;
  backgroundRemoval?: BackgroundRemovalOptions;
}

export type ProjectExportOptions = Omit<ExportOptions, 'outputPath'>;

export interface BackgroundRemovalOptions {
  enabled: boolean;
  replacement: 'blur' | 'color' | 'image';
  color: string;
  imagePath?: string;
}

export interface ReframeOptions {
  x: number;
  y: number;
}

export interface CaptionStyle {
  fontName: string;
  fontSize: number;
  fontColor: string;
  backgroundColor: string;
  position: 'bottom' | 'top' | 'center';
  bold: boolean;
  preset?: 'clean' | 'creator' | 'karaoke';
  highlightColor?: string;
  wordsPerLine?: number;
  animation?: 'none' | 'pop' | 'karaoke';
}

export type AIProvider = 'ollama' | 'openai' | 'claude' | '9router';

export interface AIProviderConfig {
  provider: AIProvider;
  apiKey?: string;
  baseUrl?: string;
  model: string;
}

export interface FillerWordResult {
  wordIndices: number[];
  fillerWords: Array<{ index: number; word: string; reason: string; confidence?: number }>;
}

export type FillerReviewDecision = 'accepted' | 'rejected';

export interface EditPlanSuggestion {
  id: string;
  action: 'delete';
  startWordIndex: number;
  endWordIndex: number;
  startTime: number;
  endTime: number;
  text: string;
  reason: string;
  confidence?: number;
}

export interface EditPlanResult {
  summary: string;
  suggestions: EditPlanSuggestion[];
  directorClip?: ClipSuggestion;
  directorPackage?: {
    hook?: string;
    title?: string;
    caption?: string;
    description?: string;
    hashtags?: string[];
  };
  directorNotes?: string[];
}

export type EditPlanReviewDecision = 'accepted' | 'rejected';

export type ClipReviewDecision = 'approved' | 'skipped';

export interface ClipSuggestion {
  id?: string;
  rank?: number;
  title: string;
  startWordIndex: number;
  endWordIndex: number;
  startTime: number;
  endTime: number;
  duration?: number;
  reason: string;
}

export type ClipDraftStatus = 'suggested' | 'draft' | 'packaged' | 'exporting' | 'exported' | 'failed';
export type ClipPlatform = 'shorts' | 'generic';

export interface ClipDraft extends ClipSuggestion {
  id: string;
  status?: ClipDraftStatus;
  platform?: ClipPlatform;
  exportDirectory?: string;
  exportPath?: string;
  srtPath?: string;
  exportWarnings?: string[];
  exportedAt?: string;
  lastError?: string;
  format: ExportOptions['format'];
  resolution: ExportOptions['resolution'];
  aspectRatio: ExportOptions['aspectRatio'];
  reframe?: ReframeOptions;
  enhanceAudio?: boolean;
  captions?: ExportOptions['captions'];
  captionStyle?: CaptionStyle;
  backgroundRemoval?: BackgroundRemovalOptions;
  hook?: string;
  titleSuggestions?: string[];
  description?: string;
  caption?: string;
  hashtags?: string[];
  hookFrameTime?: number;
  hookFrameLabel?: string;
  thumbnailText?: string;
  source?: 'ai' | 'speaker-turn' | 'transcript-selection' | 'ai-director' | 'local' | 'chapter';
  speaker?: string;
}
