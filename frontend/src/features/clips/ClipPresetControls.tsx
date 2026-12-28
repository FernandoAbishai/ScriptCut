import { useState } from 'react';
import { Layers, Trash2 } from 'lucide-react';
import type { ClipDraft } from '../../types/project';
import { CLIP_PRESET_KEY, clipSettings, parseClipPresets, type ClipPreset, type ClipSettings } from './clipPresets';

function readPresets() {
  try {
    return parseClipPresets(localStorage.getItem(CLIP_PRESET_KEY));
  } catch {
    return [];
  }
}

export default function ClipPresetControls({ draft, onChange, otherCount, onMatch }: {
  otherCount: number;
  onMatch: () => void;
  draft: ClipDraft;
  onChange: (settings: ClipSettings) => void;
}) {
  const [presets, setPresets] = useState(readPresets);
  const [name, setName] = useState('');
  const [selected, setSelected] = useState(presets[0]?.name ?? '');
  const [message, setMessage] = useState('');
  const [confirm, setConfirm] = useState<'match' | 'remove' | null>(null);
  const preset = presets.find((item) => item.name === selected);
  const taken = presets.some((item) => item.name.toLowerCase() === name.trim().toLowerCase());

  function save(next: ClipPreset[], notice: string) {
    try {
      localStorage.setItem(CLIP_PRESET_KEY, JSON.stringify(next));
      setPresets(next);
      setName('');
      setSelected(next[0]?.name ?? '');
      setMessage(notice);
    } catch {
      setMessage('Cannot save presets on this device. Your clip settings are unchanged.');
    }
    setConfirm(null);
  }

  return (
    <details className="clip-disclosure" onToggle={() => { setConfirm(null); setMessage(''); }}>
      <summary>Clip presets</summary>
      <div className="space-y-2">
        <p>Reuse the frame shape, captions, resolution, format and audio enhancement. Each clip keeps its own crop and timing.</p>
        {presets.length > 0 && (
          <div className="flex items-center gap-1">
            <select aria-label="Saved preset" className="studio-input flex-1" value={selected}
              onChange={(event) => { setSelected(event.currentTarget.value); setConfirm(null); setMessage(''); }}>
              {presets.map((item) => <option key={item.name}>{item.name}</option>)}
            </select>
            <button type="button" className="studio-quiet" disabled={!preset} onClick={() => {
              if (!preset) return;
              onChange(clipSettings(preset.settings));
              setConfirm(null);
              setMessage('Applied “' + preset.name + '” to this clip.');
            }}>Apply</button>
            <button type="button" className="studio-icon" aria-label="Delete saved preset" onClick={() => setConfirm('remove')}>
              <Trash2 size={14} />
            </button>
          </div>
        )}
        {confirm === 'remove' && (
          <div className="flex flex-wrap items-center gap-1">
            <button type="button" className="studio-quiet" onClick={() =>
              save(presets.filter((item) => item.name !== selected), 'Preset deleted. Existing clips are unchanged.')}>Delete preset</button>
            <button type="button" className="studio-quiet" onClick={() => setConfirm(null)}>Cancel</button>
          </div>
        )}
        <form className="flex items-center gap-1" onSubmit={(event) => {
          event.preventDefault();
          if (!name.trim() || taken) return;
          save([{ name: name.trim(), settings: clipSettings(draft) }, ...presets], 'Saved on this device.');
        }}>
          <input className="studio-input flex-1" aria-label="New preset name" maxLength={48} value={name}
            onChange={(event) => { setName(event.currentTarget.value); setMessage(''); setConfirm(null); }} placeholder="New preset name" />
          <button className="studio-quiet" disabled={taken || !name.trim()}>Save preset</button>
        </form>
        {taken && <p>Choose a different preset name.</p>}
        {otherCount > 0 && (confirm === 'match' ? (
          <div className="space-y-1">
            <p>Replace settings on {otherCount} other {otherCount === 1 ? 'draft' : 'drafts'}? Prepared clips stay unchanged.</p>
            <button className="studio-primary" type="button" onClick={() => {
              onMatch();
              setConfirm(null);
              setMessage('Copied settings to ' + otherCount + (otherCount === 1 ? ' draft.' : ' drafts.'));
            }}>Copy settings</button>
            <button type="button" className="studio-quiet" onClick={() => setConfirm(null)}>Cancel</button>
          </div>
        ) : (
          <button className="studio-quiet" type="button" onClick={() => { setConfirm('match'); setMessage(''); }}>
            <Layers size={14} /> Copy to other drafts
          </button>
        ))}
        <div role="status" className="break-words text-editor-text">{message}</div>
      </div>
    </details>
  );
}
