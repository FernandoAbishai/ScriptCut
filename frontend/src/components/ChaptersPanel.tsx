import { useMemo, useRef, useState } from 'react';
import { BookmarkPlus, Film, ListMusic, Pencil, Play, Trash2 } from 'lucide-react';
import type { Chapter, ClipSuggestion } from '../types/project';
import { useEditorStore } from '../store/editorStore';
import { chapterToClip, formatTimecode, getChapterEntries } from '../utils/chapters';
import CreatorDialog from './CreatorDialog';

export function useChapterEntries() {
  const chapters = useEditorStore((state) => state.chapters);
  const duration = useEditorStore((state) => state.duration);
  const deletedRanges = useEditorStore((state) => state.deletedRanges);
  return useMemo(() => getChapterEntries(chapters, duration, deletedRanges), [chapters, duration, deletedRanges]);
}

export function ChapterDialog({ chapter, onClose }: { chapter: Chapter; onClose: () => void }) {
  const saveChapter = useEditorStore((state) => state.saveChapter);
  const [title, setTitle] = useState(chapter.title);
  const [invalid, setInvalid] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const adding = !chapter.title;
  return (
    <CreatorDialog open title={adding ? 'Add chapter' : 'Rename chapter'} onClose={onClose}
      description={'Source time ' + formatTimecode(chapter.time, true) + '. The chapter list follows your cuts.'}
      initialFocusRef={inputRef}>
      <form onSubmit={(event) => {
        event.preventDefault();
        if (!title.trim()) return;
        if (!saveChapter({ ...chapter, title })) {
          setInvalid(true);
          return;
        }
        onClose();
      }}>
        <label className="studio-label" htmlFor="chapter-title">Chapter title</label>
        <input ref={inputRef} autoComplete="off" className="studio-input" id="chapter-title" value={title}
          placeholder="Name this moment" onChange={(event) => setTitle(event.target.value)} maxLength={100} />
        {invalid && <p role="alert" className="mt-2 text-sm text-editor-warning">
          This time is taken or outside the recording. Close this dialog and choose another point on the timeline.
        </p>}
        <div className="studio-dialog-actions">
          <button type="button" className="studio-quiet" onClick={onClose}>Cancel</button>
          <button className="studio-primary" disabled={!title.trim()}>{adding ? 'Add chapter' : 'Save title'}</button>
        </div>
      </form>
    </CreatorDialog>
  );
}

type Props = {
  onEdit: (chapter?: Chapter) => void;
  onDraft: (clip: ClipSuggestion) => void;
  onExport: () => void;
};

export default function ChaptersPanel({ onEdit, onDraft, onExport }: Props) {
  const entries = useChapterEntries();
  const words = useEditorStore((state) => state.words);
  const cuts = useEditorStore((state) => state.deletedRanges);
  const currentTime = useEditorStore((state) => state.currentTime);
  const duration = useEditorStore((state) => state.duration);
  const requestSeek = useEditorStore((state) => state.requestSeek);
  const previewRange = useEditorStore((state) => state.requestPreviewRange);
  const removeChapter = useEditorStore((state) => state.removeChapter);
  const clearPreview = useEditorStore((state) => state.clearClipPresentationPreview);
  const deleted = useMemo(() => new Set(cuts.flatMap((range) => range.wordIndices)), [cuts]);
  const clips = useMemo(() => entries.map((entry) => chapterToClip(entry, words, deleted)), [entries, words, deleted]);
  return (
    <div className="chapter-list">
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className="studio-primary" disabled={currentTime >= duration} onClick={() => onEdit()}>
          <BookmarkPlus size={15} /> Add at {formatTimecode(currentTime, true)}
        </button>
        <button type="button" className="studio-quiet" disabled={!entries.some((entry) => entry.editedTime !== null)} onClick={onExport}>
          <ListMusic size={15} /> Chapter list
        </button>
      </div>
      <p className="studio-help">
        Press <kbd>M</kbd> to mark the playhead. Each chapter runs until the next one or the end of the recording.
      </p>
      <ol>
        {entries.map((entry, index) => {
          const clip = clips[index];
          const removed = entry.editedTime === null;
          const active = !removed && entry.time <= currentTime && currentTime < entry.end;
          return (
            <li key={entry.id} aria-current={active ? 'time' : undefined}>
              <button type="button" className="chapter-link" disabled={removed}
                onClick={() => { clearPreview(); requestSeek(entry.time); }}>
                <strong>{entry.title}</strong>
                <span>
                  {entry.editedTime === null ? 'Outside the edit' : 'Edited ' + formatTimecode(entry.editedTime, true)}
                  {' · Source ' + formatTimecode(entry.time, true)}
                </span>
              </button>
              <div className="flex items-center">
                <button type="button" className="studio-icon" aria-label={'Play chapter ' + entry.title} title="Play chapter" disabled={removed}
                  onClick={() => { clearPreview(); previewRange(entry.time, entry.end); }}><Play size={15} /></button>
                <button type="button" className="studio-icon" aria-label={'Draft clip from ' + entry.title} title="Draft clip from chapter"
                  disabled={!clip}
                  onClick={() => {
                    if (clip) onDraft(clip);
                  }}>
                  <Film size={15} />
                </button>
                <button type="button" className="studio-icon" aria-label={'Rename ' + entry.title} title="Rename chapter"
                  onClick={() => onEdit(entry)}><Pencil size={14} /></button>
                <button type="button" className="studio-icon" aria-label={'Remove ' + entry.title} title="Remove chapter"
                  onClick={() => removeChapter(entry.id)}><Trash2 size={15} /></button>
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
