/**
 * Keep names readable in the language of the recording. Reserve room for
 * export suffixes, numbered copies and file extensions on disk.
 */
export function safeFileStem(value: string, fallback: string, limit = 48) {
  const stem = value.normalize('NFC').trim()
    .replace(/[^\p{L}\p{M}\p{N}_-]+/gu, '_')
    .replace(/^_+|_+$/g, '');
  return Array.from(stem).slice(0, limit).join('') || fallback;
}

export function getDefaultExportPath(source: string, format: string) {
  return source.replace(/\.[^.\\/]+$/, '') + '_edited.' + format;
}
