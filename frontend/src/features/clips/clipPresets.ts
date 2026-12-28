import type { ClipDraft } from '../../types/project';
import { normalizeCaptionStyle, oneOf } from '../../utils/presentationSettings';

export const CLIP_PRESET_KEY = 'scriptcut.clip-presets.v1';
export type ClipSettings = Pick<ClipDraft, 'aspectRatio' | 'captions' | 'captionStyle' | 'format' | 'resolution' | 'enhanceAudio'>;
export type ClipPreset = { name: string; settings: ClipSettings };

// Deliberately allowlist presentation options. Offsets, source times, paths,
// background assets and publishing text belong to the individual clip.
export function clipSettings(draft: ClipSettings): ClipSettings {
  return {
    aspectRatio: oneOf(draft.aspectRatio, ['source', 'vertical', 'square'], 'vertical'),
    format: oneOf(draft.format, ['mp4', 'mov', 'webm'], 'mp4'),
    resolution: oneOf(draft.resolution, ['720p', '1080p', '4k'], '1080p'),
    enhanceAudio: draft.enhanceAudio === true,
    captions: oneOf(draft.captions, ['none', 'sidecar', 'burn-in'], 'none'),
    captionStyle: normalizeCaptionStyle(draft.captionStyle),
  };
}

export function parseClipPresets(raw: string | null): ClipPreset[] {
  if (!raw) return [];
  try {
    const entries = JSON.parse(raw);
    if (!Array.isArray(entries)) return [];
    const presets = new Map<string, ClipPreset>();
    for (const entry of entries) {
      if (!entry?.settings || typeof entry.settings !== 'object' || typeof entry.name !== 'string') continue;
      const name = entry.name.trim().slice(0, 48);
      if (name) presets.set(name.toLowerCase(), { name, settings: clipSettings(entry.settings) });
    }
    return Array.from(presets.values());
  } catch {
    return [];
  }
}

export function matchDraftSettings(drafts: ClipDraft[], sourceId: string) {
  const source = drafts.find((draft) => draft.id === sourceId);
  if (!source || (source.status || 'draft') !== 'draft') return drafts;
  return drafts.map((draft) =>
    draft.id === sourceId || (draft.status || 'draft') !== 'draft'
      ? draft
      : { ...draft, ...clipSettings(source) },
  );
}
