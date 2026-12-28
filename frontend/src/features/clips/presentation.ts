import type { CaptionStyle } from '../../types/project';

export const CLIP_CAPTION_PRESETS: Record<NonNullable<CaptionStyle['preset']>, CaptionStyle> = {
  clean: {
    preset: 'clean',
    fontName: 'Arial',
    fontSize: 48,
    fontColor: '#ffffff',
    backgroundColor: '#000000',
    position: 'bottom',
    bold: true,
    wordsPerLine: 8,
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
  },
};

export function formatClipTime(seconds: number) {
  if (!Number.isFinite(seconds)) return '--:--';
  const ms = Math.max(0, Math.round(seconds * 1000));
  const minutes = Math.floor(ms / 60000);
  const whole = String(Math.floor(ms / 1000) % 60).padStart(2, '0');
  const fraction = String(ms % 1000).padStart(3, '0').replace(/0+$/, '');
  return String(minutes) + ':' + whole + (fraction ? '.' + fraction : '');
}
