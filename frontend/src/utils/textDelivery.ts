import type { DeletedRange, EditOperation, Segment, Word } from '../types/project';
import { getPlayableSegments } from './playback';

export const TEXT_FORMATS = {
  transcript: { label: 'Edited transcript', extension: 'txt' },
  chapters: { label: 'Chapter list', extension: 'txt' },
  srt: { label: 'SubRip', extension: 'srt' },
  vtt: { label: 'WebVTT', extension: 'vtt' },
} as const;
export type TextFormat = keyof typeof TEXT_FORMATS;

type Cue = { start: number; end: number; text: string };

function cueTime(ms: number, format: 'vtt' | 'srt') {
  const seconds = Math.floor(ms / 1000);
  const parts = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60];
  return parts.map((n) => String(n).padStart(2, '0')).join(':')
    + (format === 'vtt' ? '.' : ',') + String(ms % 1000).padStart(3, '0');
}

function serializeCues(cues: Cue[], format: 'vtt' | 'srt') {
  if (!cues.length) return '';
  const body = cues.map(({ start, end, text }, index) => {
    const timing = cueTime(start, format) + ' --> ' + cueTime(end, format);
    const label = format === 'srt' ? String(index + 1) + '\n' : '';
    const escaped = text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    return label + timing + '\n' + escaped;
  }).join('\n\n');
  return (format === 'vtt' ? 'WEBVTT\n\n' : '') + body + '\n';
}

// Keep the plain text and both caption formats on the same redacted edit.
// Walk ordered words and retained spans only once, even with many cuts.
export function buildEditedText(
  words: Word[], segments: Segment[], duration: number, cuts: DeletedRange[], operations: EditOperation[],
) {
  const hidden = new Set(cuts.flatMap((range) => range.wordIndices));
  for (const operation of operations) {
    if (operation.kind === 'caption-only') {
      for (const index of operation.wordIndices) hidden.add(index);
    }
  }
  const kept = getPlayableSegments(duration, cuts);
  const breaks = new Set(segments.map((segment) => segment.globalStartIndex));
  const paragraphs: string[] = [];
  const cues: Cue[] = [];
  let startParagraph = true;
  let span = 0;
  let offset = 0;
  let cueWordCount = 0;
  let cueSpan = -1;
  let priorSpeaker: string | undefined;
  for (let index = 0; index < words.length; index++) {
    if (breaks.has(index)) startParagraph = true;
    if (hidden.has(index)) continue;
    const word = words[index];
    const text = word.word.replace(/\s+/g, ' ').trim();
    if (!text) continue;
    while (kept[span] && kept[span].end <= word.start) {
      offset += kept[span].end - kept[span].start;
      span++;
    }
    const range = kept[span];
    if (!range || word.end <= range.start) continue;
    const start = Math.round((offset + Math.max(0, word.start - range.start)) * 1000);
    // A longer, overlapping word can survive on both sides of another
    // speaker's cut. Concatenation makes its fragments contiguous in the edit.
    let endTime = offset + Math.min(range.end, word.end) - range.start;
    let lastSpan = span;
    while (kept[lastSpan + 1] && kept[lastSpan + 1].start < word.end) {
      const next = kept[++lastSpan];
      endTime += Math.min(next.end, word.end) - next.start;
    }
    const end = Math.round(endTime * 1000);
    if (startParagraph || word.speaker !== priorSpeaker) paragraphs.push(text);
    else paragraphs[paragraphs.length - 1] += ' ' + text;
    startParagraph = false;
    const previous = cues[cues.length - 1];
    const newCue = !previous || cueSpan !== span || word.speaker !== priorSpeaker || start - previous.end > 650
      || end - previous.start > 4500 || cueWordCount >= 8 || previous.text.length + text.length >= 44
      || /[.!?…。！？]["')”’»]*$/u.test(previous.text);
    priorSpeaker = word.speaker;
    if (end <= start) continue;
    // Independent speaker cues may overlap. Never push a second voice
    // behind the first one or merge it just because its line ends earlier.
    if (newCue) {
      cues.push({ start, end, text });
      cueSpan = lastSpan;
      cueWordCount = 1;
    } else {
      previous.text += ' ' + text;
      previous.end = Math.max(previous.end, end);
      cueWordCount++;
    }
  }
  return { transcript: paragraphs.join('\n\n'), srt: serializeCues(cues, 'srt'), vtt: serializeCues(cues, 'vtt') };
}

export async function saveTextDelivery(media: string, format: TextFormat, content: string) {
  const stem = (media.split(/[\\/]/).pop() || 'ScriptCut').replace(/\.[^.]+$/, '');
  const suffix = format === 'chapters' ? '-chapters' : '-edited';
  const filename = stem + suffix + '.' + TEXT_FORMATS[format].extension;
  if (window.electronAPI) return window.electronAPI.saveTextFile(filename, content);
  const link = document.createElement('a');
  const url = URL.createObjectURL(new Blob([content], { type: 'text/plain;charset=utf-8' }));
  link.href = url;
  link.download = filename;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  return filename;
}
