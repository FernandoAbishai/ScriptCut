import type { ProjectExportOptions } from '../types/project';

export function oneOf<const T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return allowed.includes(value as T) ? (value as T) : fallback;
}

export function normalizeCaptionStyle(style: ProjectExportOptions['captionStyle'] | undefined) {
  if (!style || typeof style !== 'object') return undefined;
  return {
    fontName: typeof style.fontName === 'string' ? style.fontName : 'Arial',
    fontSize: finiteNumber(style.fontSize, 48),
    fontColor: typeof style.fontColor === 'string' ? style.fontColor : '#ffffff',
    backgroundColor: typeof style.backgroundColor === 'string' ? style.backgroundColor : '#000000',
    position: oneOf(style.position, ['bottom', 'top', 'center'], 'bottom'),
    bold: typeof style.bold === 'boolean' ? style.bold : true,
    preset: style.preset ? oneOf(style.preset, ['clean', 'creator', 'karaoke'], 'clean') : undefined,
    highlightColor: typeof style.highlightColor === 'string' ? style.highlightColor : undefined,
    wordsPerLine: Number.isInteger(style.wordsPerLine) ? style.wordsPerLine : undefined,
    animation: oneOf(style.animation, ['none', 'pop', 'karaoke'], style.preset === 'karaoke' ? 'karaoke' : 'none'),
  };
}

function finiteNumber(value: unknown, fallback: number) {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}
