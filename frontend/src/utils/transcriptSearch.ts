import type { Word } from '../types/project';

export type TranscriptSearchMatch = {
  startIndex: number;
  endIndex: number;
  text: string;
};

export function findTranscriptMatches(words: Word[], query: string): TranscriptSearchMatch[] {
  const terms = normalizeQuery(query);
  if (words.length === 0 || terms.length === 0) return [];

  // A correction may put several spoken terms in a single timed slot.
  // Search terms independently and return selectable slots to the editor.
  const tokens: { text: string; slot: number }[] = [];
  words.forEach(({ word }, slot) => {
    for (const text of normalizeQuery(word)) tokens.push({ text, slot });
  });
  const matches: TranscriptSearchMatch[] = [];
  for (let i = 0; i + terms.length <= tokens.length; i++) {
    const matched = terms.length === 1
      ? tokens[i].text.includes(terms[0])
      : terms.every((term, offset) => tokens[i + offset].text === term);
    if (!matched) continue;

    const startIndex = tokens[i].slot;
    const endIndex = tokens[i + terms.length - 1].slot;
    const previous = matches[matches.length - 1];
    if (previous?.startIndex === startIndex && previous.endIndex === endIndex) continue;
    matches.push({
      startIndex,
      endIndex,
      text: words.slice(startIndex, endIndex + 1).map((word) => word.word).join(' '),
    });
  }

  return matches;
}

function normalizeQuery(query: string) {
  return query
    .trim()
    .split(/\s+/)
    .map(normalizeToken)
    .filter(Boolean);
}

function normalizeToken(token: string) {
  return token.toLowerCase().normalize('NFD').replace(/[^\p{L}\p{N}]+/gu, '');
}
