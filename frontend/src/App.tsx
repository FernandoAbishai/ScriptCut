import { lazy, Suspense, useCallback, useEffect, useState, useRef, type RefObject } from 'react';
import { useAIJobController } from './features/ai/useAIJobController';
import { useClipExportController } from './features/clips/useClipExportController';
import { useShallow } from 'zustand/react/shallow';
import ChaptersPanel, { ChapterDialog } from './components/ChaptersPanel';
import TextDeliveryDialog from './components/TextDeliveryDialog';
import { HistoryControls, ShortcutDialog } from './components/StudioTools';
import type { Chapter, ClipSuggestion } from './types/project';
import type { TextFormat } from './utils/textDelivery';
import { useEditorStore } from './store/editorStore';
import { useAIStore } from './store/aiStore';
import VideoPlayer from './components/VideoPlayer';
import { useWaveformData } from './hooks/useWaveformData';
import TranscriptEditor from './components/TranscriptEditor';
import WaveformTimeline from './components/WaveformTimeline';
import EditorTaskHeader from './components/EditorTaskHeader';
import HomeScreen, {
  FirstRunChecklist,
  type SystemChecksResponse,
  type WorkflowIntent,
} from './components/HomeScreen';
import TranscriptionStatus from './components/TranscriptionStatus';
import CreatorDialog from './components/CreatorDialog';
import CreatorNotice, { type CreatorNoticeData } from './components/CreatorNotice';
import {
  AUTOMATIC_TRANSCRIPTION_MODEL,
  type TranscriptionEngine,
  type TranscriptionEngineStatus,
} from './utils/transcriptionModels';
import { useTranscriptionController } from './features/transcription/useTranscriptionController';
import { useFullVideoExportController } from './features/export/useFullVideoExportController';
import { saveProject, useKeyboardShortcuts } from './hooks/useKeyboardShortcuts';
import {
  getAutosaveCandidatePaths,
  getAutosaveSnapshotPaths,
  createProjectSnapshot,
  listAutosaveCandidates,
  listRecentProjects,
  parseProjectFile,
  normalizeProjectFile,
  removeAutosaveCandidate,
  removeRecentProject,
  rememberRecentProject,
  useProjectAutosave,
  type AutosaveCandidate,
  type RecentProject,
} from './hooks/useProjectAutosave';
import {
  FolderOpen,
  FileText,
  Keyboard,
  House,
  Bookmark,
  Clapperboard,
  Film,
  Settings,
  Sparkles,
  Download,
  Loader2,
  Save,
  AlertTriangle,
  CheckCircle,
  LogOut,
  MoreHorizontal,
  X,
} from 'lucide-react';
import { getCoreReadiness } from './utils/homeReadiness';
import {
  getEditorTaskPresentation,
  getPostTranscriptionPanel,
  getProjectWorkflow,
  type EditorPanel,
  type EditorWorkflow,
} from './utils/editorTask';
import { getCreatorErrorPresentation } from './utils/creatorErrors';
import { resolveBackendFileUrl } from './utils/backendFile';
import { appendTranscriptSelectionClipDraft, createShortsClipDraft } from './features/clips/clipDraftModel';
import type { TranscriptSelectionSummary } from './utils/transcriptSelection';

const IS_ELECTRON = !!window.electronAPI;
const ONBOARDING_DISMISSED_KEY = 'scriptcut.onboarding.dismissed.v1';
const AIPanel = lazy(() => import('./components/AIPanel'));
const ExportDialog = lazy(() => import('./components/ExportDialog'));
const SettingsPanel = lazy(() => import('./components/SettingsPanel'));

type Panel = EditorPanel;

export default function App() {
  const {
    videoPath,
    words,
    deletedRanges,
    editOperations,
    isTranscribing,
    transcriptionProgress,
    loadVideo,
    setBackendUrl,
    setExportOptions,
    setPreviewAspectRatio,
    backendUrl,
    chapters,
    isExporting,
  } = useEditorStore(useShallow((state) => ({
    videoPath: state.videoPath,
    words: state.words,
    deletedRanges: state.deletedRanges,
    editOperations: state.editOperations,
    isTranscribing: state.isTranscribing,
    transcriptionProgress: state.transcriptionProgress,
    loadVideo: state.loadVideo,
    setBackendUrl: state.setBackendUrl,
    setExportOptions: state.setExportOptions,
    setPreviewAspectRatio: state.setPreviewAspectRatio,
    backendUrl: state.backendUrl,
    chapters: state.chapters,
    isExporting: state.isExporting,
  })));
  const aiBusy = useAIStore((state) => state.isProcessing);
  const [showHelp, setShowHelp] = useState(false);
  const [showChapters, setShowChapters] = useState(false);
  const [editChapter, setEditChapter] = useState<Chapter | null>(null);
  const [textDelivery, setTextDelivery] = useState<TextFormat | null>(null);
  const [leaveAction, setLeaveAction] = useState<'open' | 'home' | null>(null);
  const [openingMedia, setOpeningMedia] = useState(false);

  const [activePanel, setActivePanel] = useState<Panel>(null);
  const [draftToPrepare, setDraftToPrepare] = useState<string | null>(null);
  const [editorWorkflow, setEditorWorkflow] = useState<EditorWorkflow>('full-video');
  const [workspaceRevision, setWorkspaceRevision] = useState(0);
  const [showMoreMenu, setShowMoreMenu] = useState(false);
  const [showSetupDialog, setShowSetupDialog] = useState(false);
  const [isOpeningSample, setIsOpeningSample] = useState(false);
  const [showSampleGuide, setShowSampleGuide] = useState(false);
  const [transcriptionEngine, setTranscriptionEngine] = useState<TranscriptionEngine>('auto');
  const [transcriptionModel, setTranscriptionModel] = useState(AUTOMATIC_TRANSCRIPTION_MODEL);
  const [transcriptionEngineStatus, setTranscriptionEngineStatus] = useState<TranscriptionEngineStatus | null>(null);
  const [browserUploadName, setBrowserUploadName] = useState('');
  const [browserUploadError, setBrowserUploadError] = useState('');
  const [isBrowserUploading, setIsBrowserUploading] = useState(false);
  const [browserWorkflowIntent, setBrowserWorkflowIntent] = useState<WorkflowIntent>('full-video');
  const [manualSaveStatus, setManualSaveStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [recoveryCandidate, setRecoveryCandidate] = useState<AutosaveCandidate | null>(null);
  const [recoveryError, setRecoveryError] = useState('');
  const [recentProjects, setRecentProjects] = useState<RecentProject[]>([]);
  const [systemChecks, setSystemChecks] = useState<SystemChecksResponse | null>(null);
  const [systemChecksError, setSystemChecksError] = useState('');
  const [backendStartupError, setBackendStartupError] = useState('');
  const [backendReady, setBackendReady] = useState(!IS_ELECTRON);
  const [creatorNotice, setCreatorNotice] = useState<CreatorNoticeData | null>(null);
  const [autosaveRestoreRequest, setAutosaveRestoreRequest] = useState<{
    data: ReturnType<typeof parseProjectFile>;
    resolve: (restore: boolean | null) => void;
    restartLabel: string;
  } | null>(null);
  const [isCheckingSystem, setIsCheckingSystem] = useState(IS_ELECTRON);
  const [onboardingDismissed, setOnboardingDismissed] = useState(
    () => window.localStorage.getItem(ONBOARDING_DISMISSED_KEY) === 'true',
  );
  const fileInputRef = useRef<HTMLInputElement>(null);
  const moreToolsButtonRef = useRef<HTMLButtonElement>(null);
  const aiButtonRef = useRef<HTMLButtonElement>(null);
  const exportButtonRef = useRef<HTMLButtonElement>(null);

  const handleTranscriptionCompleted = useCallback((intent: WorkflowIntent | null) => {
    setActivePanel(getPostTranscriptionPanel(intent));
  }, []);
  const {
    cancelTranscription,
    clearTranscriptionError,
    invalidateTranscriptionRun,
    lastTranscriptionJobId,
    retryTranscription,
    startTranscriptionWithSettings,
    transcribeVideo,
    transcriptionError,
    transcriptionLogs,
    transcriptionMessage,
  } = useTranscriptionController<WorkflowIntent>({
    backendUrl,
    transcriptionEngine,
    transcriptionModel,
    onCompleted: handleTranscriptionCompleted,
  });
  const waveform = useWaveformData();
  const aiJobController = useAIJobController({ backendUrl });
  const clipExportController = useClipExportController({ setCreatorNotice });
  const clipExportRunning = clipExportController.exportBusy;
  const fullVideoExportController = useFullVideoExportController({ backendUrl, workspaceRevision });

  const autosave = useProjectAutosave();
  const mediaBusy = openingMedia || isExporting || clipExportRunning || aiBusy || isTranscribing
    || isBrowserUploading || manualSaveStatus === 'saving' || autosave.status === 'saving';
  const protectChanges = words.length > 0 && autosave.status !== 'saved';

  useEffect(() => {
    setShowChapters(false);
    setEditChapter(null);
    setTextDelivery(null);
    setShowMoreMenu(false);
    setLeaveAction(null);
    setManualSaveStatus('idle');
  }, [workspaceRevision]);

  useEffect(() => {
    if (!IS_ELECTRON) return;
    let canceled = false;
    let retryTimer: number | undefined;

    window.electronAPI!.getBackendUrl().then((url) => {
      if (!canceled) setBackendUrl(url);
    });

    const syncStartupStatus = async () => {
      try {
        const { backendError, backendState } = await window.electronAPI!.getStartupStatus();
        if (canceled) return;
        if (backendState === 'ready') {
          setBackendStartupError('');
          setBackendReady(true);
          return;
        }
        if (backendState === 'error' || backendError) {
          setBackendReady(false);
          setBackendStartupError(String(backendError || 'Local editing service could not start.'));
          setOnboardingDismissed(false);
          return;
        }
        retryTimer = window.setTimeout(() => void syncStartupStatus(), 250);
      } catch (error) {
        if (canceled) return;
        setBackendReady(false);
        setBackendStartupError(error instanceof Error ? error.message : String(error));
        setOnboardingDismissed(false);
      }
    };

    void syncStartupStatus();
    return () => {
      canceled = true;
      if (retryTimer !== undefined) window.clearTimeout(retryTimer);
    };
  }, [setBackendUrl]);

  useEffect(() => {
    if (!backendReady) {
      setTranscriptionEngineStatus(null);
      return;
    }
    let canceled = false;
    fetch(`${backendUrl}/transcription/engines`)
      .then((res) => (res.ok ? res.json() : null))
      .then((status: TranscriptionEngineStatus | null) => {
        if (canceled || !status) return;
        setTranscriptionEngineStatus(status);
      })
      .catch(() => {
        if (!canceled) setTranscriptionEngineStatus(null);
      });
    return () => {
      canceled = true;
    };
  }, [backendUrl, backendReady]);

  const refreshSystemChecks = useCallback(async () => {
    if (IS_ELECTRON && !backendReady) {
      setSystemChecks(null);
      setSystemChecksError('');
      setIsCheckingSystem(!backendStartupError);
      return;
    }
    setIsCheckingSystem(true);
    setSystemChecksError('');
    try {
      const res = await fetch(`${backendUrl}/system/checks`);
      if (!res.ok) throw new Error(`Setup checks failed: ${res.statusText}`);
      const data = (await res.json()) as SystemChecksResponse;
      setSystemChecks(data);
    } catch (err) {
      setSystemChecksError(err instanceof Error ? err.message : String(err));
    } finally {
      setIsCheckingSystem(false);
    }
  }, [backendStartupError, backendUrl, backendReady]);

  useEffect(() => {
    void refreshSystemChecks();
  }, [refreshSystemChecks]);

  const dismissOnboarding = () => {
    window.localStorage.setItem(ONBOARDING_DISMISSED_KEY, 'true');
    setOnboardingDismissed(true);
  };

  const showOnboarding = () => {
    window.localStorage.removeItem(ONBOARDING_DISMISSED_KEY);
    setOnboardingDismissed(false);
    void refreshSystemChecks();
  };

  useEffect(() => {
    if (!IS_ELECTRON || videoPath) return;
    const latest = listAutosaveCandidates()[0] || null;
    setRecoveryCandidate(latest);
    setRecentProjects(listRecentProjects());
    setRecoveryError('');
  }, [videoPath]);

  useEffect(() => {
    if (!showMoreMenu) return;
    const closeOnOutside = (event: PointerEvent) => {
      if (!(event.target instanceof Element) || event.target.closest('#editor-more-menu, [aria-controls="editor-more-menu"]')) return;
      setShowMoreMenu(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setShowMoreMenu(false);
      moreToolsButtonRef.current?.focus();
    };
    document.addEventListener('keydown', closeOnEscape);
    document.addEventListener('pointerdown', closeOnOutside);
    return () => {
      document.removeEventListener('keydown', closeOnEscape);
      document.removeEventListener('pointerdown', closeOnOutside);
    };
  }, [showMoreMenu]);

  const refreshRecentProjects = () => setRecentProjects(listRecentProjects());

  const rememberProject = (path: string, data: ReturnType<typeof parseProjectFile>, source: RecentProject['source']) => {
    rememberRecentProject({
      path,
      videoPath: data.videoPath,
      modifiedAt: data.modifiedAt,
      source,
    });
    refreshRecentProjects();
  };

  const restoreProject = async (data: ReturnType<typeof parseProjectFile>) => {
    const videoUrl = await resolveBackendFileUrl(backendUrl, data.videoPath);
    invalidateTranscriptionRun();
    setShowSampleGuide(false);
    setDraftToPrepare(null);
    setActivePanel(null);
    loadProjectState(data, videoUrl);
    setWorkspaceRevision((current) => current + 1);
    const workflow = getProjectWorkflow(data.aiWorkspace);
    setEditorWorkflow(workflow);
    setActivePanel(workflow === 'short' ? 'ai' : null);
  };

  const resetMediaAIWorkspaceForNewMedia = useCallback(() => {
    invalidateTranscriptionRun();
    setShowSampleGuide(false);
    setDraftToPrepare(null);
    setActivePanel(null);
    useAIStore.getState().resetMediaAIWorkspace();
    const editorState = useEditorStore.getState();
    editorState.clearClipPresentationPreview();
    editorState.setSelectedWordIndices([]);
    setWorkspaceRevision((current) => current + 1);
  }, [invalidateTranscriptionRun]);

  const handleLoadProject = async () => {
    if (!IS_ELECTRON || openingMedia || isOpeningSample) return;
    setOpeningMedia(true);
    setCreatorNotice(null);
    try {
      const projectPath = await window.electronAPI!.openProject();
      if (!projectPath) return;
      const content = await window.electronAPI!.readProjectFile(projectPath);
      const data = parseProjectFile(content);
      await restoreProject(data);
      rememberProject(projectPath, data, 'project');
    } catch (err) {
      console.error('Failed to load project:', err);
      setCreatorNotice({
        ...getCreatorErrorPresentation('project-load', err),
        actionLabel: 'Try Again',
        onAction: handleLoadProject,
        onDismiss: () => setCreatorNotice(null),
      });
    } finally {
      setOpeningMedia(false);
    }
  };

  const recoverAutosave = async (candidate: AutosaveCandidate, snapshotIndex = 0) => {
    if (!IS_ELECTRON || openingMedia || isOpeningSample) return;
    setOpeningMedia(true);
    setRecoveryError('');
    try {
      const path = getAutosaveSnapshotPaths(candidate.videoPath)[snapshotIndex] || candidate.path;
      const content = await window.electronAPI!.readProjectFile(path);
      const data = parseProjectFile(content);
      await restoreProject(data);
      rememberProject(path, data, 'autosave');
    } catch (err) {
      console.error('Failed to recover autosave:', err);
      if (snapshotIndex === 0) {
        removeAutosaveCandidate(candidate.path);
        setRecoveryCandidate(listAutosaveCandidates()[0] || null);
      }
      setRecoveryError(err instanceof Error ? err.message : String(err));
    } finally {
      setOpeningMedia(false);
    }
  };

  const handleSaveProject = async () => {
    setCreatorNotice(null);
    setManualSaveStatus('saving');
    try {
      const savedPath = await saveProject();
      setManualSaveStatus(savedPath ? 'saved' : 'idle');
      if (savedPath) {
        const snapshot = createProjectSnapshot();
        if (snapshot) rememberProject(savedPath, snapshot, 'project');
        window.setTimeout(() => setManualSaveStatus('idle'), 1800);
        if (leaveAction) continueNavigation(leaveAction);
      }
    } catch (err) {
      console.error('Failed to save project:', err);
      setManualSaveStatus('error');
      setCreatorNotice({
        ...getCreatorErrorPresentation('project-save', err),
        actionLabel: 'Try Again',
        onAction: handleSaveProject,
        onDismiss: () => setCreatorNotice(null),
      });
      window.setTimeout(() => setManualSaveStatus('idle'), 3000);
    }
  };

  const openRecentProject = async (project: RecentProject) => {
    if (!IS_ELECTRON || openingMedia || isOpeningSample) return;
    setOpeningMedia(true);
    setCreatorNotice(null);
    try {
      const content = await window.electronAPI!.readProjectFile(project.path);
      const data = parseProjectFile(content);
      await restoreProject(data);
      rememberProject(project.path, data, project.source);
    } catch (err) {
      removeRecentProject(project.path);
      refreshRecentProjects();
      setCreatorNotice({
        ...getCreatorErrorPresentation('recent-project', err),
        onDismiss: () => setCreatorNotice(null),
      });
    } finally {
      setOpeningMedia(false);
    }
  };

  const applyWorkflowIntent = useCallback((intent: WorkflowIntent) => {
    if (intent === 'short') {
      setPreviewAspectRatio('vertical');
      setExportOptions((current) => ({
        ...current,
        preset: 'youtube-shorts',
        mode: 'reencode',
        resolution: '1080p',
        aspectRatio: 'vertical',
        reframe: current.reframe || { x: 50, y: 50 },
        format: 'mp4',
        enhanceAudio: false,
        captions: 'burn-in',
        captionStyle: {
          preset: 'creator',
          fontName: current.captionStyle?.fontName || 'Arial',
          fontSize: 58,
          fontColor: current.captionStyle?.fontColor || '#ffffff',
          backgroundColor: '#111827',
          position: current.captionStyle?.position || 'bottom',
          bold: current.captionStyle?.bold ?? true,
          highlightColor: current.captionStyle?.highlightColor || '#facc15',
          wordsPerLine: 5,
          animation: 'pop',
        },
      }));
      return;
    }

    setPreviewAspectRatio('source');
    setExportOptions((current) => ({
      ...current,
      preset: 'source',
      mode: 'fast',
      aspectRatio: 'source',
      captions: 'none',
      enhanceAudio: false,
    }));
  }, [setExportOptions, setPreviewAspectRatio]);

  const handleOpenFile = async (intent: WorkflowIntent = 'full-video') => {
    if (IS_ELECTRON) {
      setOpeningMedia(true);
      try {
        const path = await window.electronAPI!.openFile();
        if (path) {
          const restored = await tryRestoreAutosave(path);
          if (restored !== false) return;
          const videoUrl = await resolveBackendFileUrl(backendUrl, path);
          resetMediaAIWorkspaceForNewMedia();
          loadVideo(path, videoUrl);
          setEditorWorkflow(intent);
          applyWorkflowIntent(intent);
          await transcribeVideo(path, intent);
        }
      } catch (error) {
        setCreatorNotice({
          tone: 'error', title: 'Couldn’t open this recording',
          message: 'Choose a supported video or audio file on this computer.',
          technicalDetails: error instanceof Error ? error.message : String(error),
          onDismiss: () => setCreatorNotice(null),
        });
      } finally {
        setOpeningMedia(false);
      }
    } else {
      setBrowserWorkflowIntent(intent);
      fileInputRef.current?.click();
    }
  };

  const handleBrowserFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    await uploadBrowserFile(file, browserWorkflowIntent);
  };

  const handleBrowserDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    await uploadBrowserFile(file, 'full-video');
  };

  const uploadBrowserFile = async (file: File, intent: WorkflowIntent) => {
    setBrowserUploadName(file.name);
    setBrowserUploadError('');
    clearTranscriptionError();
    setIsBrowserUploading(true);

    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await fetch(`${backendUrl}/media/upload`, {
        method: 'POST',
        body: formData,
      });

      if (!res.ok) {
        let detail = res.statusText;
        try {
          const errorData = await res.json();
          detail = errorData.detail || JSON.stringify(errorData);
        } catch {
          // Keep the HTTP status text when the backend response is not JSON.
        }
        throw new Error(`Upload failed: ${detail}`);
      }

      const data = (await res.json()) as {
        path: string;
        filename: string;
        size: number;
        file_capability: string;
      };
      const videoUrl = await resolveBackendFileUrl(backendUrl, data.path, data.file_capability);
      resetMediaAIWorkspaceForNewMedia();
      loadVideo(data.path, videoUrl);
      setEditorWorkflow(intent);
      applyWorkflowIntent(intent);
      await transcribeVideo(data.path, intent);
    } catch (err) {
      console.error('Browser upload error:', err);
      setBrowserUploadError(err instanceof Error ? err.message : String(err));
    } finally {
      setIsBrowserUploading(false);
    }
  };

  const tryRestoreAutosave = async (path: string, restartLabel = 'Start new transcription') => {
    if (!IS_ELECTRON) return false;

    for (const autosavePath of getAutosaveCandidatePaths(path)) {
      let data: ReturnType<typeof parseProjectFile>;
      try {
        const content = await window.electronAPI!.readProjectFile(autosavePath);
        data = parseProjectFile(content);
      } catch {
        // A legacy autosave can still be available.
        continue;
      }
      if (data.videoPath !== path || !data.words.length) continue;
      const shouldRestore = await new Promise<boolean | null>((resolve) => {
        setAutosaveRestoreRequest({ data, resolve, restartLabel });
      });
      if (shouldRestore !== true) return shouldRestore;
      // A failed restore must never fall through to a fresh transcription.
      await restoreProject(data);
      return true;
    }

    return false;
  };

  const handleOpenSampleProject = async () => {
    if (!window.electronAPI || isOpeningSample) return;
    setCreatorNotice(null);
    setIsOpeningSample(true);
    try {
      if (!backendReady) throw new Error('ScriptCut’s editing service is unavailable.');
      const project = normalizeProjectFile(await window.electronAPI.openSampleProject());
      const restored = await tryRestoreAutosave(project.videoPath, 'Start sample over');
      if (restored === null) return;
      if (!restored) {
        await restoreProject(project);
        setEditorWorkflow('full-video');
      }
      setShowSampleGuide(true);
    } catch (error) {
      setCreatorNotice({
        tone: 'error',
        title: 'Couldn’t open the sample project',
        message: 'Check Setup details, then try opening the sample again.',
        technicalDetails: error instanceof Error ? error.message : String(error),
        onDismiss: () => setCreatorNotice(null),
      });
    } finally {
      setIsOpeningSample(false);
    }
  };

  const openTranscriptClipDraft = (selection: TranscriptSelectionSummary) => {
    const { clipDrafts, setClipDrafts } = useAIStore.getState();
    const next = appendTranscriptSelectionClipDraft(clipDrafts, selection);
    setClipDrafts(next);
    setEditorWorkflow('short');
    useEditorStore.getState().setSelectedWordIndices([]);
    setDraftToPrepare(next[next.length - 1].id);
    setActivePanel('ai');
  };

  const openChapterDraft = (clip: ClipSuggestion) => {
    const draft = createShortsClipDraft(clip, crypto.randomUUID(), 'draft', 'chapter');
    useAIStore.getState().setClipDrafts((current) => [...current, draft]);
    setEditorWorkflow('short');
    setDraftToPrepare(draft.id);
    setActivePanel('ai');
  };

  const showChapterEditor = (selected?: Chapter) => {
    const { duration, currentTime, chapters } = useEditorStore.getState();
    if (!words.length || duration <= 0) return;
    const time = Math.round(Math.min(currentTime, Math.max(0, duration - 0.001)) * 1000) / 1000;
    document.querySelector('video')?.pause();
    setEditChapter(selected ?? chapters.find((chapter) => chapter.time === time)
      ?? { time, title: '', id: crypto.randomUUID() });
  };

  const goHome = () => {
    resetMediaAIWorkspaceForNewMedia();
    useEditorStore.getState().reset();
    setEditorWorkflow('full-video');
    setCreatorNotice(null);
    setBrowserUploadError('');
    setBrowserUploadName('');
  };

  const continueNavigation = (action: 'open' | 'home') => {
    setLeaveAction(null);
    if (action === 'home') goHome();
    else void handleOpenFile(currentWorkflowIntent);
  };

  const togglePanel = (panel: Panel) => {
    setDraftToPrepare(null);
    setActivePanel((prev) => (prev === panel ? null : panel));
  };

  const closePanel = () => {
    const trigger = activePanel === 'settings'
      ? moreToolsButtonRef
      : activePanel === 'export' ? exportButtonRef : aiButtonRef;
    setDraftToPrepare(null);
    setActivePanel(null);
    trigger.current?.focus();
  };

  const handleExit = () => {
    void window.electronAPI?.quit();
  };

  const coreReadiness = getCoreReadiness(systemChecks?.checks, {
    backendStartupError,
    isChecking: isCheckingSystem,
  });

  const handleStartWorkflow = async (intent: WorkflowIntent) => {
    if (coreReadiness === 'needs-setup') {
      showOnboarding();
      return;
    }
    await handleOpenFile(intent);
  };

  const taskPresentation = getEditorTaskPresentation({
    workflow: editorWorkflow,
    isTranscribing,
    hasTranscriptionError: Boolean(transcriptionError),
    wordCount: words.length,
    cutCount: deletedRanges.length,
    layerCount: editOperations.filter((operation) => operation.kind !== 'delete').length,
    activePanel,
  });

  const sidePanelLabel = activePanel === 'ai'
    ? editorWorkflow === 'short' ? 'Create Clips' : 'AI tools'
    : activePanel === 'export' ? 'Export' : 'Settings';
  const currentWorkflowIntent: WorkflowIntent = editorWorkflow === 'short' ? 'short' : 'full-video';

  const resolveAutosaveRestore = (restore: boolean | null) => {
    const request = autosaveRestoreRequest;
    setAutosaveRestoreRequest(null);
    request?.resolve(restore);
  };

  useKeyboardShortcuts({
    onChapter: showChapterEditor,
    onHelp: () => { if (videoPath) setShowHelp(true); },
    onSave: () => { if (manualSaveStatus !== 'saving') void handleSaveProject(); },
    onFind: () => {
      setShowChapters(false);
      requestAnimationFrame(() => {
        const input = document.querySelector<HTMLInputElement>('[aria-label="Search transcript"]');
        input?.focus();
        input?.select();
      });
    },
  });

  const appNotice = creatorNotice && (
    <CreatorNotice notice={creatorNotice} className="studio-toast fixed bottom-4 right-4 z-40 w-[min(28rem,calc(100vw-2rem))]" />
  );
  const autosaveRestoreDialog = (
    <CreatorDialog
      open={Boolean(autosaveRestoreRequest)}
      title="Autosaved work found"
      description="Choose whether to restore your saved changes or start over."
      onClose={() => resolveAutosaveRestore(null)}
    >
      <div className="flex justify-end gap-2">
        <button type="button" className="studio-quiet" onClick={() => resolveAutosaveRestore(null)}>Cancel</button>
        <button
          type="button"
          onClick={() => resolveAutosaveRestore(false)}
          className="rounded border border-editor-border px-3 py-2 text-xs text-editor-text-muted hover:bg-editor-surface"
        >
          {autosaveRestoreRequest?.restartLabel ?? 'Start new transcription'}
        </button>
        <button
          type="button"
          onClick={() => resolveAutosaveRestore(true)}
          className="rounded bg-editor-accent px-3 py-2 text-xs font-medium text-white hover:bg-editor-accent-hover"
        >
          Restore autosave
        </button>
      </div>
    </CreatorDialog>
  );

  if (!videoPath) {
    return (
      <>
        <HomeScreen
        isElectron={IS_ELECTRON}
        fileInputRef={fileInputRef}
        onExit={handleExit}
        onOpenWorkflow={handleStartWorkflow}
        onLoadProject={handleLoadProject}
        onOpenSample={handleOpenSampleProject}
        isOpeningSample={isOpeningSample}
        openingMedia={openingMedia}
        recoveryCandidate={recoveryCandidate}
        recoveryError={recoveryError}
        recentProjects={recentProjects}
        onRecoverAutosave={recoverAutosave}
        onDismissRecovery={() => setRecoveryCandidate(null)}
        onOpenRecentProject={openRecentProject}
        onForgetRecentProject={(path) => {
          removeRecentProject(path);
          refreshRecentProjects();
        }}
        systemChecks={systemChecks}
        systemChecksError={systemChecksError}
        backendStartupError={backendStartupError}
        isCheckingSystem={isCheckingSystem}
        onboardingDismissed={onboardingDismissed}
        onRefreshSetup={refreshSystemChecks}
        onShowSetup={showOnboarding}
        onDismissOnboarding={dismissOnboarding}
        transcriptionEngine={transcriptionEngine}
        setTranscriptionEngine={setTranscriptionEngine}
        transcriptionModel={transcriptionModel}
        setTranscriptionModel={setTranscriptionModel}
        transcriptionEngineStatus={transcriptionEngineStatus}
        browserUploadName={browserUploadName}
        browserUploadError={browserUploadError}
        isBrowserUploading={isBrowserUploading}
        onBrowserFileChange={handleBrowserFileChange}
        onBrowserDrop={handleBrowserDrop}
        />
        {appNotice}
        {autosaveRestoreDialog}
      </>
    );
  }

  return (
    <div className="editor-workspace">
      {!IS_ELECTRON && (
        <input
          ref={fileInputRef}
          type="file"
          accept=".mp4,.avi,.mov,.mkv,.webm,.m4a,.mp3,.wav,.flac,video/*,audio/*"
          className="hidden"
          onChange={handleBrowserFileChange}
        />
      )}
      <header className="workspace-topbar">
        <div className="flex min-w-0 items-center gap-2">
          <button type="button" className="studio-icon studio-home" title="Back to projects" aria-label="Back to projects"
            disabled={mediaBusy} onClick={() => protectChanges ? setLeaveAction('home') : goHome()}>
            <House size={17} />
          </button>
          <img src="./brand/scriptcut-mark.svg" alt="ScriptCut" className="h-8 w-8 shrink-0" />
          <div className="min-w-0">
            <span className="block truncate text-sm font-semibold" title={videoPath}>
              {videoPath.split(/[\\/]/).pop()}
            </span>
            <AutosaveStatus autosave={autosave} />
          </div>
        </div>
        <div className="workspace-actions">
          <HistoryControls />
          <ToolbarButton
            icon={<FolderOpen className="w-4 h-4" />}
            label="Open"
            onClick={() => protectChanges ? setLeaveAction('open') : void handleOpenFile(currentWorkflowIntent)}
            disabled={mediaBusy}
          />
          <ToolbarButton
            icon={manualSaveStatus === 'saving' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            label={
              manualSaveStatus === 'saved'
                ? 'Saved'
                : manualSaveStatus === 'error'
                  ? 'Save failed'
                  : 'Save Project'
            }
            onClick={handleSaveProject}
            disabled={words.length === 0 || manualSaveStatus === 'saving'}
          />
          <ToolbarButton
            icon={editorWorkflow === 'short' ? <Clapperboard size={16} /> : <Film size={16} />}
            label={editorWorkflow === 'short' ? 'Edit Video' : 'Create Clips'}
            onClick={() => {
              setDraftToPrepare(null);
              useEditorStore.getState().clearClipPresentationPreview();
              setPreviewAspectRatio('source');
              setEditorWorkflow(editorWorkflow === 'short' ? 'full-video' : 'short');
              setActivePanel(editorWorkflow === 'short' ? null : 'ai');
            }}
            disabled={!words.length || clipExportRunning || aiBusy}
          />
          <ToolbarButton
            icon={editorWorkflow === 'short' ? <Film className="w-4 h-4" /> : <Sparkles className="w-4 h-4" />}
            label={clipExportRunning ? 'Exporting clips…' : editorWorkflow === 'short' ? 'Create Clips' : 'AI Tools'}
            buttonRef={aiButtonRef}
            active={activePanel === 'ai'}
            onClick={() => togglePanel('ai')}
            disabled={words.length === 0}
            controls="editor-side-panel"
            expanded={activePanel === 'ai'}
          />
          <ToolbarButton
            icon={<Download className="w-4 h-4" />}
            label={editorWorkflow === 'short' ? 'Export Full Video' : 'Export'}
            active={activePanel === 'export'}
            onClick={() => togglePanel('export')}
            disabled={words.length === 0}
            controls="editor-side-panel"
            expanded={activePanel === 'export'}
            dataAction="full-video-export"
            buttonRef={exportButtonRef}
          />
          <div className="relative">
            <button
              type="button"
              ref={moreToolsButtonRef}
              onClick={() => setShowMoreMenu((current) => !current)}
              title="More tools"
              aria-label="More tools"
              aria-expanded={showMoreMenu}
              aria-controls="editor-more-menu"
              className={`flex h-8 w-8 items-center justify-center rounded-md transition-colors ${
                showMoreMenu || activePanel === 'settings'
                  ? 'bg-editor-accent text-white'
                  : 'text-editor-text-muted hover:bg-editor-surface hover:text-editor-text'
              }`}
            >
              <MoreHorizontal className="h-4 w-4" />
            </button>
            {showMoreMenu && (
              <div id="editor-more-menu" className="absolute right-0 top-10 z-30 w-52 rounded-md border border-editor-border bg-editor-surface p-1 shadow-xl">
                <button type="button" className="studio-quiet w-full" onClick={() => {
                  setShowMoreMenu(false);
                  setShowHelp(true);
                }}><Keyboard size={15} /> Keyboard shortcuts <kbd className="ml-auto">?</kbd></button>
                <button
                  type="button"
                  onClick={() => {
                    togglePanel('settings');
                    setShowMoreMenu(false);
                  }}
                  aria-expanded={activePanel === 'settings'}
                  aria-controls="editor-side-panel"
                  className="flex w-full items-center gap-2 rounded px-2 py-2 text-left text-xs text-editor-text-muted hover:bg-editor-surface hover:text-editor-text"
                >
                  <Settings className="h-3.5 w-3.5" /> Settings
                </button>
                <button
                  type="button"
                  onClick={() => {
                    showOnboarding();
                    setShowMoreMenu(false);
                    setShowSetupDialog(true);
                  }}
                  className="flex w-full items-center gap-2 rounded px-2 py-2 text-left text-xs text-editor-text-muted hover:bg-editor-surface hover:text-editor-text"
                >
                  <CheckCircle className="h-3.5 w-3.5" /> Setup check
                </button>
                {IS_ELECTRON && (
                  <button
                    type="button"
                    onClick={handleExit}
                    className="flex w-full items-center gap-2 rounded px-2 py-2 text-left text-xs text-editor-text-muted hover:bg-editor-surface hover:text-editor-text"
                  >
                    <LogOut className="h-3.5 w-3.5" /> Exit ScriptCut
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </header>

      <EditorTaskHeader presentation={taskPresentation} />
      {showSampleGuide && (
        <div className="flex shrink-0 items-start gap-2 border-b border-editor-border bg-editor-accent/10 px-4 py-2 text-xs leading-relaxed">
          <span className="min-w-0 flex-1">
            <strong className="mr-2 text-editor-text">Sample project</strong>
            <span className="text-editor-text-muted">
              {deletedRanges.length === 0
                ? 'Select “Well,” in the transcript and choose Cut.'
                : 'Play the edited preview, then choose Export to save a video.'}
            </span>
          </span>
          <button
            type="button"
            onClick={() => setShowSampleGuide(false)}
            className="rounded px-1 text-editor-text-muted hover:text-editor-text"
            aria-label="Dismiss sample guide"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      )}

      <main className="workspace-body" aria-label="Video editor"
        inert={(openingMedia || isBrowserUploading) && !isTranscribing}>
        <div className="workspace-editing">
          <div className="workspace-panes">
            <section className="workspace-preview" aria-labelledby="workspace-preview-heading">
              <h2 id="workspace-preview-heading" className="workspace-pane-heading">Preview</h2>
              <div className="min-h-0 flex-1">
                <VideoPlayer peaks={waveform.peaks} />
              </div>
            </section>

            <section className="workspace-transcript" aria-labelledby="workspace-transcript-heading">
              <div className="studio-tabs">
                <h2 id="workspace-transcript-heading" className="sr-only">{showChapters ? 'Chapters' : 'Transcript'}</h2>
                <button type="button" aria-pressed={!showChapters} onClick={() => setShowChapters(false)}>
                  <FileText size={15} /> Transcript
                </button>
                <button type="button" aria-pressed={showChapters} disabled={!words.length}
                  onClick={() => { setShowChapters(true); useEditorStore.getState().setSelectedWordIndices([]); }}>
                  <Bookmark size={15} /> Chapters {chapters.length > 0 && <span>{chapters.length}</span>}
                </button>
                <button type="button" className="ml-auto" disabled={!words.length}
                  onClick={() => setTextDelivery(showChapters ? 'chapters' : 'transcript')} title="Export text" aria-label="Export text">
                  <Download size={15} /><span className="studio-text-label">Export text</span>
                </button>
              </div>
              {isTranscribing ? (
                <TranscriptionStatus
                  isTranscribing
                  progress={transcriptionProgress}
                  message={transcriptionMessage}
                  error={transcriptionError}
                  logs={transcriptionLogs}
                  lastJobId={lastTranscriptionJobId}
                  transcriptionEngine={transcriptionEngine}
                  onEngineChange={setTranscriptionEngine}
                  transcriptionModel={transcriptionModel}
                  onModelChange={setTranscriptionModel}
                  transcriptionEngineStatus={transcriptionEngineStatus}
                  onCancel={cancelTranscription}
                  onUseAutomatic={() => {
                    setTranscriptionEngine('auto');
                    setTranscriptionModel(AUTOMATIC_TRANSCRIPTION_MODEL);
                  }}
                />
              ) : transcriptionError ? (
                <TranscriptionStatus
                  isTranscribing={false}
                  progress={transcriptionProgress}
                  message={transcriptionMessage}
                  error={transcriptionError}
                  logs={transcriptionLogs}
                  lastJobId={lastTranscriptionJobId}
                  transcriptionEngine={transcriptionEngine}
                  onEngineChange={setTranscriptionEngine}
                  transcriptionModel={transcriptionModel}
                  onModelChange={setTranscriptionModel}
                  transcriptionEngineStatus={transcriptionEngineStatus}
                  onCancel={cancelTranscription}
                  onRetry={retryTranscription}
                  onUseAutomatic={() => {
                    setTranscriptionEngine('auto');
                    setTranscriptionModel(AUTOMATIC_TRANSCRIPTION_MODEL);
                  }}
                  onStartWithSettings={startTranscriptionWithSettings}
                />
              ) : showChapters && words.length > 0 ? (
                <ChaptersPanel onEdit={showChapterEditor} onDraft={openChapterDraft} onExport={() => setTextDelivery('chapters')} />
              ) : words.length > 0 ? (
                <TranscriptEditor key={workspaceRevision} onDraftClip={openTranscriptClipDraft} />
              ) : (
                <div className="flex-1 flex flex-col items-center justify-center gap-2 px-6 text-center">
                  <div className="text-sm font-medium text-editor-text">Transcript will appear here</div>
                  <p className="max-w-sm text-xs leading-5 text-editor-text-muted">
                    Open media to transcribe it. After transcription, edit words directly to cut video and use the timeline for review.
                  </p>
                </div>
              )}
            </section>
          </div>
          <section className="workspace-timeline" aria-label="Timeline">
            <WaveformTimeline onChapter={showChapterEditor} waveform={waveform} />
          </section>
        </div>

        {activePanel && (
          <aside
            id="editor-side-panel"
            role="region"
            aria-label={sidePanelLabel}
            className="workspace-inspector"
          >
            {activePanel !== 'ai' && (
              <div className="workspace-inspector-bar">
                <h2 className="text-sm font-semibold">{sidePanelLabel}</h2>
                <button
                  type="button"
                  onClick={closePanel}
                  aria-label={'Close ' + sidePanelLabel}
                  className="start-utility-button"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            )}
            <div className="workspace-inspector-content">
              <Suspense fallback={<PanelLoading label={sidePanelLabel} />}>
                {activePanel === 'ai' && <AIPanel
                  key={workspaceRevision}
                  mode={editorWorkflow === 'short' ? 'clips' : 'general'}
                  clipExportController={clipExportController}
                  aiJobController={aiJobController}
                  onClose={closePanel}
                  draftToPrepare={draftToPrepare}
                  onDraftClip={openTranscriptClipDraft}
                />}
                {activePanel === 'export' && <ExportDialog controller={fullVideoExportController} />}
                {activePanel === 'settings' && <SettingsPanel />}
              </Suspense>
            </div>
          </aside>
        )}
      </main>
      {showHelp && <ShortcutDialog onClose={() => setShowHelp(false)} />}
      {editChapter && <ChapterDialog chapter={editChapter} onClose={() => setEditChapter(null)} />}
      {textDelivery && <TextDeliveryDialog initial={textDelivery} onClose={() => setTextDelivery(null)} />}
      <CreatorDialog open={!!leaveAction} title="Leave without saving?"
        description="This session has no current autosave. Save a project first to keep these changes."
        onClose={() => { if (manualSaveStatus !== 'saving') setLeaveAction(null); }}>
        {manualSaveStatus === 'error' && <p role="alert" className="text-sm text-editor-danger">Couldn’t save. Choose a writable location and try again.</p>}
        <div className="studio-dialog-actions">
          <button className="studio-quiet" disabled={manualSaveStatus === 'saving'} onClick={() => setLeaveAction(null)}>Cancel</button>
          <button className="studio-quiet" disabled={manualSaveStatus === 'saving'}
            onClick={() => { if (leaveAction) continueNavigation(leaveAction); }}>Leave</button>
          <button className="studio-primary" disabled={manualSaveStatus === 'saving'}
            onClick={() => void handleSaveProject()}>{manualSaveStatus === 'saving' ? 'Saving…' : 'Save Project'}</button>
        </div>
      </CreatorDialog>
      <CreatorDialog
        open={showSetupDialog}
        title="Setup check"
        onClose={() => setShowSetupDialog(false)}
        returnFocusRef={moreToolsButtonRef}
      >
        <div className="max-h-[65dvh] overflow-y-auto">
          <FirstRunChecklist
            checks={systemChecks?.checks}
            error={backendStartupError || systemChecksError}
            loading={isCheckingSystem}
            isElectron={IS_ELECTRON}
            readiness={coreReadiness}
            onRefresh={refreshSystemChecks}
            onDismiss={() => setShowSetupDialog(false)}
          />
        </div>
      </CreatorDialog>
      {appNotice}
      {autosaveRestoreDialog}
    </div>
  );
}

function PanelLoading({ label }: { label: string }) {
  return (
    <div className="flex min-h-32 items-center justify-center gap-2 px-4 text-xs text-editor-text-muted" role="status">
      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
      Loading {label.toLowerCase()}…
    </div>
  );
}

function AutosaveStatus({ autosave }: { autosave: ReturnType<typeof useProjectAutosave> }) {
  if (autosave.status === 'idle') return null;
  if (autosave.status === 'unavailable') {
    return <div className="text-[10px] text-editor-text-muted">Autosave unavailable in browser mode</div>;
  }

  const isError = autosave.status === 'error';
  const label =
    autosave.status === 'saving'
      ? 'Autosaving...'
      : isError
        ? 'Autosave failed'
        : autosave.savedAt
          ? `Autosaved ${new Date(autosave.savedAt).toLocaleTimeString()}`
          : 'Autosaved';

  return (
    <div
      className={`flex max-w-[360px] items-center gap-1 truncate text-[10px] ${
        isError ? 'text-editor-warning' : 'text-editor-text-muted'
      }`}
      title={isError ? autosave.error : autosave.path}
    >
      {isError ? <AlertTriangle className="h-3 w-3 shrink-0" /> : <Save className="h-3 w-3 shrink-0" />}
      <span className="truncate">{label}</span>
    </div>
  );
}

function loadProjectState(data: ReturnType<typeof parseProjectFile>, videoUrl: string) {
  useEditorStore.getState().loadProject(data, videoUrl);
  useAIStore.getState().loadProjectAIState(data.aiWorkspace);
}

function ToolbarButton({
  icon,
  label,
  active,
  onClick,
  disabled,
  controls,
  expanded,
  dataAction,
  buttonRef,
}: {
  icon: React.ReactNode;
  label: string;
  active?: boolean;
  onClick: () => void;
  disabled?: boolean;
  controls?: string;
  expanded?: boolean;
  dataAction?: string;
  buttonRef?: RefObject<HTMLButtonElement | null>;
}) {
  return (
    <button
      type="button"
      ref={buttonRef}
      onClick={onClick}
      disabled={disabled}
      title={label}
      aria-label={label}
      data-export-action={dataAction}
      aria-expanded={controls ? expanded ?? active ?? false : undefined}
      aria-controls={controls}
      className={'workspace-tool' + (active ? ' is-active' : '') + (dataAction ? ' workspace-tool-export' : '')}
    >
      {icon}
      <span>{label}</span>
    </button>
  );
}
