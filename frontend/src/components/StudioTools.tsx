import { useRef, useState } from 'react';
import { Redo2, Undo2 } from 'lucide-react';
import { useStore } from 'zustand';
import { useEditorStore } from '../store/editorStore';
import { useAIStore } from '../store/aiStore';
import { moveEditorHistory } from '../hooks/useKeyboardShortcuts';
import CreatorDialog from './CreatorDialog';

export function HistoryControls() {
  const canUndo = useStore(useEditorStore.temporal, (s) => s.pastStates.length > 0);
  const canRedo = useStore(useEditorStore.temporal, (s) => s.futureStates.length > 0);
  const blocked = useAIStore((s) => s.clipDrafts.some((draft) => draft.status === 'exporting'));
  return (
    <div role="group" aria-label="Edit history" className="studio-history">
      <button className="studio-icon" title="Undo (⌘Z)" aria-label="Undo" disabled={!canUndo || blocked} onClick={() => moveEditorHistory('undo')}>
        <Undo2 size={16} />
      </button>
      <button className="studio-icon" title="Redo (⇧⌘Z)" aria-label="Redo" disabled={!canRedo || blocked} onClick={() => moveEditorHistory('redo')}>
        <Redo2 size={16} />
      </button>
    </div>
  );
}

export function CorrectWordDialog({ index, onClose }: { index: number; onClose: () => void }) {
  const words = useEditorStore((state) => state.words);
  const correctWord = useEditorStore((state) => state.correctWord);
  const blocked = useAIStore((s) => s.clipDrafts.some((draft) => draft.status === 'exporting'));
  const original = words[index]?.word.trim();
  const [text, setText] = useState(original ?? '');
  const [all, setAll] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const count = words.filter((word) => word.word.trim() === original).length;
  const unchanged = !text.trim() || text.trim() === original;
  return (
    <CreatorDialog open title="Correct transcript" onClose={onClose} initialFocusRef={inputRef}
      description="Update the transcript and captions. The recording and word timing stay the same.">
      <form onSubmit={(event) => {
        event.preventDefault();
        if (blocked || unchanged) return;
        correctWord(index, text, all);
        onClose();
      }}>
        <label className="studio-label" htmlFor="word-correction">Corrected text</label>
        <input id="word-correction" className="studio-input" ref={inputRef} value={text} maxLength={100}
          onFocus={(event) => event.target.select()} onChange={(event) => setText(event.target.value)} />
        {count > 1 && (
          <label className="mt-3 flex items-start gap-2 text-sm">
            <input type="checkbox" checked={all} className="mt-1" onChange={(event) => setAll(event.target.checked)} />
            Replace all {count} exact matches of “{original}”
          </label>
        )}
        <div className="studio-dialog-actions">
          <button type="button" className="studio-quiet" onClick={onClose}>Cancel</button>
          <button className="studio-primary" disabled={blocked || unchanged}>{all ? 'Replace all' : 'Apply correction'}</button>
        </div>
      </form>
    </CreatorDialog>
  );
}

export function ShortcutDialog({ onClose }: { onClose: () => void }) {
  const mod = navigator.platform.startsWith('Mac') ? '⌘' : 'Ctrl + ';
  const keys = [
    ['Space', 'Play or pause'],
    ['J / K / L', 'Back 2 seconds, pause and reset speed, speed up'],
    ['← / →', 'Seek 5 seconds or select adjacent words in the transcript'],
    ['[ / ]', 'Go to the start or end'],
    ['Shift + ← / →', 'Extend the transcript selection'],
    ['Enter', 'Correct one selected word'],
    ['Delete', 'Cut selected words'],
    [mod + 'F', 'Find in transcript'],
    ['M', 'Add a chapter at the playhead'],
    [mod + 'Z', 'Undo'],
    [mod + 'Shift + Z', 'Redo'],
    [mod + 'S', 'Save project'],
    [mod + 'E', 'Export full video'],
    ['?', 'Keyboard shortcuts'],
  ];
  return (
    <CreatorDialog open title="Keyboard shortcuts" onClose={onClose}>
      <dl className="shortcut-list">
        {keys.map(([key, action]) => (
          <div key={key}><dt>{action}</dt><dd><kbd>{key}</kbd></dd></div>
        ))}
      </dl>
      <div className="studio-dialog-actions"><button className="studio-primary" onClick={onClose}>Done</button></div>
    </CreatorDialog>
  );
}
