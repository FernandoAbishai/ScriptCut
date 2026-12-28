import { useMemo, useState } from 'react';
import { Copy, Download, FolderOpen } from 'lucide-react';
import { useEditorStore } from '../store/editorStore';
import { formatChapterList } from '../utils/chapters';
import { buildEditedText, saveTextDelivery, TEXT_FORMATS, type TextFormat } from '../utils/textDelivery';
import { useChapterEntries } from './ChaptersPanel';
import CreatorDialog from './CreatorDialog';

export default function TextDeliveryDialog({ initial, onClose }: { initial: TextFormat; onClose: () => void }) {
  const words = useEditorStore((state) => state.words);
  const segments = useEditorStore((state) => state.segments);
  const cuts = useEditorStore((state) => state.deletedRanges);
  const operations = useEditorStore((state) => state.editOperations);
  const duration = useEditorStore((state) => state.duration);
  const videoPath = useEditorStore((state) => state.videoPath);
  const entries = useChapterEntries();
  const [format, setFormat] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [saved, setSaved] = useState('');
  const files = useMemo(() => ({
    ...buildEditedText(words, segments, duration, cuts, operations),
    chapters: formatChapterList(entries),
  }), [words, segments, duration, cuts, operations, entries]);
  const content = files[format];

  async function deliver(copy: boolean) {
    if (busy || !videoPath || !content) return;
    setBusy(true);
    setSaved('');
    setMessage('');
    try {
      if (copy) {
        await navigator.clipboard.writeText(content);
        setMessage('Copied to clipboard.');
      } else {
        const path = await saveTextDelivery(videoPath, format, content);
        if (path) {
          setSaved(path);
          setMessage('Saved ' + path.split(/[\\/]/).pop());
        }
      }
    } catch (error) {
      setMessage(copy ? 'Couldn’t copy. Select the preview text and copy it manually.'
        : 'Couldn’t save the file. ' + (error instanceof Error ? error.message : 'Try another folder.'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <CreatorDialog open title="Export text" onClose={busy ? undefined : onClose}
      description="Save text and timing from the edited video without rendering it again.">
      <div className="studio-segments" role="group" aria-label="Text format">
        {(Object.keys(TEXT_FORMATS) as TextFormat[]).map((key) => (
          <button type="button" key={key} disabled={busy} aria-pressed={format === key}
            onClick={() => { setFormat(key); setMessage(''); setSaved(''); }}>
            {key === 'chapters' ? 'Chapters' : TEXT_FORMATS[key].extension.toUpperCase()}
          </button>
        ))}
      </div>
      <p className="studio-help">
        {format === 'chapters'
          ? 'Edited time, rounded down to seconds. A later first chapter adds an Intro at 00:00.'
          : 'Cuts and hidden caption words are omitted. Muted words remain in the text.'}
      </p>
      {content ? (
        <textarea readOnly aria-label={TEXT_FORMATS[format].label + ' preview'} className="studio-input text-file-preview"
          value={content} onFocus={(event) => event.target.select()} />
      ) : (
        <p className="studio-help">{format === 'chapters' ? 'Add a chapter outside a cut to get started.' : 'No visible words in this edit.'}</p>
      )}
      {message && (
        <div className="mt-3 flex flex-wrap items-center gap-1 break-all text-xs" role="status">
          {message}
          {saved && window.electronAPI && (
            <button className="studio-quiet" onClick={() => void window.electronAPI?.revealPath(saved)}><FolderOpen size={14} /> Reveal in Finder</button>
          )}
        </div>
      )}
      <div className="studio-dialog-actions">
        <button type="button" className="studio-quiet mr-auto" disabled={busy} onClick={onClose}>Close</button>
        <button type="button" className="studio-quiet" disabled={busy || !content} onClick={() => void deliver(true)}>
          <Copy size={14} /> Copy
        </button>
        <button type="button" className="studio-primary" disabled={busy || !content} onClick={() => void deliver(false)}>
          <Download size={14} /> Save .{TEXT_FORMATS[format].extension}
        </button>
      </div>
    </CreatorDialog>
  );
}
