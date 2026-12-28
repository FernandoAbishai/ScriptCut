import { useEffect } from 'react';
import {
  invalidateClipPreparationForTimelineChange,
  isClipTimelineMutationBlocked,
  useEditorStore,
} from '../store/editorStore';
import { getClipTimelineExportFingerprint } from '../utils/clipDrafts';
import { createProjectSnapshot, serializeProjectFile } from './useProjectAutosave';

import { getPlaybackTimeState, previewToSourceTime } from '../utils/playback';

type Shortcuts = {
  onHelp: () => void;
  onSave: () => void;
  onChapter: () => void;
  onFind: () => void;
};

export function moveEditorHistory(direction: 'undo' | 'redo') {
  if (isClipTimelineMutationBlocked()) return;
  const before = useEditorStore.getState();
  useEditorStore.temporal.getState()[direction]();
  const after = useEditorStore.getState();
  const textChanged = before.words !== after.words &&
    before.words.some((word, index) => word.word !== after.words[index]?.word);
  if (textChanged || getClipTimelineExportFingerprint(before.deletedRanges, before.editOperations)
    !== getClipTimelineExportFingerprint(after.deletedRanges, after.editOperations)) {
    invalidateClipPreparationForTimelineChange();
  }
}

export function useKeyboardShortcuts({ onHelp, onSave, onChapter, onFind }: Shortcuts) {
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (document.querySelector('[role="dialog"][aria-modal="true"]')) return;
      if (e.defaultPrevented || e.altKey || e.isComposing) return;
      const state = useEditorStore.getState();
      const target = e.target instanceof HTMLElement ? e.target : null;
      const key = e.key.toLowerCase();
      const command = e.ctrlKey || e.metaKey;
      if (command && state.words.length && (key === 's' || key === 'f')) {
        e.preventDefault();
        if (!e.repeat) (key === 's' ? onSave : onFind)();
        return;
      }
      if (target?.closest('input, textarea, select') || target?.isContentEditable) return;
      if (key === ' ' && target?.closest('button, summary, [role="button"]')) return;
      if (key === '?' && !command) {
        e.preventDefault();
        onHelp();
        return;
      }
      if (!state.videoPath) return;
      const video = document.querySelector('video');
      if (command) {
        if (key === 'z') {
          e.preventDefault();
          moveEditorHistory(e.shiftKey ? 'redo' : 'undo');
        } else if (key === 'e') {
          e.preventDefault();
          document.querySelector<HTMLButtonElement>('[data-export-action="full-video-export"]')?.click();
        }
        return;
      }
      const seekBy = (delta: number) => {
        const { currentTime, duration, deletedRanges, previewCuts } = state;
        const time = getPlaybackTimeState(currentTime, duration, deletedRanges, previewCuts);
        const sourceTime = previewToSourceTime(time.previewTime + delta, duration, deletedRanges, previewCuts);
        state.requestSeek(sourceTime, delta < 0 ? 'backward' : 'forward');
      };
      switch (true) {
        case key === 'm' && !!state.words.length:
          e.preventDefault();
          if (!e.repeat) onChapter();
          return;
        case key === 'delete' || key === 'backspace':
          if (state.selectedWordIndices.length > 0) {
            e.preventDefault();
            state.deleteSelectedWords();
          }
          return;
        case key === ' ':
          e.preventDefault();
          if (video && !e.repeat) {
            if (video.paused) void video.play().catch(() => {});
            else video.pause();
          }
          return;
        case key === 'j':
          e.preventDefault();
          seekBy(-2);
          return;
        case key === 'k':
          e.preventDefault();
          if (video) {
            video.pause();
            video.playbackRate = 1;
          }
          return;
        case key === 'l':
          e.preventDefault();
          if (video && !e.repeat) {
            video.playbackRate = Math.min(4, video.playbackRate + 0.5);
            if (video.paused) void video.play().catch(() => {});
          }
          return;
        case key === 'arrowleft' || key === 'arrowright':
          e.preventDefault();
          seekBy(key === 'arrowleft' ? -5 : 5);
          return;
        case key === '[' || key === ']':
          e.preventDefault();
          state.requestSeek(key === '[' ? 0 : state.duration);
          return;
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [onHelp, onSave, onChapter, onFind]);
}

export async function saveProject() {
  const state = useEditorStore.getState();
  if (!state.videoPath || state.words.length === 0) return null;

  try {
    const projectData = createProjectSnapshot();
    if (!projectData) return null;

    const defaultPath = state.videoPath.replace(/\.[^.\\/]+$/, '.scriptcut');
    const savePath = defaultPath === state.videoPath ? defaultPath + '.scriptcut' : defaultPath;
    const defaultName = savePath.split(/[\\/]/).pop() || 'project.scriptcut';

    if (window.electronAPI?.saveFile && window.electronAPI?.writeProjectFile) {
      const outputPath = await window.electronAPI.saveFile({
        defaultPath: savePath,
        filters: [{ name: 'ScriptCut Project', extensions: ['scriptcut', 'aive', 'cutscript'] }],
      });
      if (!outputPath) return null;
      await window.electronAPI.writeProjectFile(outputPath, serializeProjectFile(projectData));
      return outputPath;
    }

    const blob = new Blob([serializeProjectFile(projectData)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = defaultName;
    a.click();
    URL.revokeObjectURL(url);
    return defaultName;
  } catch (err) {
    console.error('Failed to save project:', err);
    throw err;
  }
}
