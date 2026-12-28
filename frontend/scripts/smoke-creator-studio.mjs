import console from 'node:console';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createServer } from 'vite';
import { URL, fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const product = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url)));
const storage = new Map();
Object.defineProperty(globalThis, 'localStorage', {
  value: {
    getItem: (key) => storage.get(key) ?? null,
    setItem: (key, value) => storage.set(key, value),
    removeItem: (key) => storage.delete(key),
  },
});
globalThis.window = { localStorage: globalThis.localStorage };

// Use the real stores, module graph and product identity, without a browser or a listening port.
const server = await createServer({
  root, logLevel: 'error', server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true },
});
try {
  const load = (name) => server.ssrLoadModule('/src/' + name + '.ts');
  const { useEditorStore: editor } = await load('store/editorStore');
  const { useAIStore: ai } = await load('store/aiStore');
  const { createProjectSnapshot, parseProjectFile, serializeProjectFile } = await load('hooks/useProjectAutosave');
  const { getChapterEntries, getEmbeddedChapters, formatChapterList, chapterToClip, normalizeChapters } = await load('utils/chapters');
  const { buildEditedText } = await load('utils/textDelivery');
  const { findLocalMoments } = await load('features/clips/localMoments');
  const { findTranscriptMatches } = await load('utils/transcriptSearch');
  const { clipSettings, matchDraftSettings, parseClipPresets } = await load('features/clips/clipPresets');
  const source = {
    id: 'first', title: 'private', format: 'mov', aspectRatio: 'square', resolution: '720p',
    captions: 'burn-in', enhanceAudio: true, captionStyle: { preset: 'karaoke', fileCapability: 'private' },
    exportPath: 'private', backgroundRemoval: { imagePath: 'private' }, reframe: { x: 20, y: 50 },
  };
  const target = { id: 'second', title: 'Keep this', status: 'draft', reframe: { x: 80, y: 32 }, startTime: 13, endTime: 19 };
  const unchanged = ['suggested', 'exporting', 'packaged', 'failed', 'exported'].map((status) => ({ id: status, status }));
  const styles = parseClipPresets(JSON.stringify([null, {}, { name: '  Clip  ', settings: source }]));
  assert.deepEqual(parseClipPresets('bad'), []);
  assert.deepEqual(parseClipPresets('{}'), []);
  assert.equal(styles.length, 1);
  assert.equal(styles[0].name, 'Clip');
  assert.equal(styles[0].settings.captionStyle.animation, 'karaoke');
  assert.doesNotMatch(JSON.stringify(styles), /private|exportPath|imagePath|reframe|fileCapability/);
  const applied = matchDraftSettings([source, target, ...unchanged], source.id);
  assert.equal(applied[0], source);
  assert.deepEqual(applied[1], { ...target, ...clipSettings(source) });
  assert.deepEqual(applied.slice(2), unchanged);
  assert.deepEqual(matchDraftSettings([target, ...unchanged], 'exporting'), [target, ...unchanged]);
  assert.equal(clipSettings({format: 'invalid'}).format, 'mp4');
  const state = editor.getState;
  const words = ['Esta', 'decisión', 'importa.', '¡Hola!', 'café', 'otra', 'vez.', 'café'].map((word, i) => ({
    word, start: i, end: i + 1, confidence: 1, speaker: i === 0 || i === 2 ? 'A' : 'B',
  }));
  const segments = [0, 4].map((n) => ({
    id: n, start: n, end: n + 4, words: words.slice(n, n + 4), text: words.slice(n, n + 4).map((w) => w.word).join(' '),
  }));
  const spaced = words.slice(0, 3).map((word, i) => ({ ...word, start: i * 2, end: i * 2 + 1 }));
  state().loadVideo('spaced.mp4', 'file:///spaced.mp4');
  state().setDuration(5);
  state().setTranscription({ words: spaced, segments: [], language: 'es' });
  state().deleteWordRange(1, 1);
  state().setSelectedWordIndices([0, 1, 2]);
  state().deleteSelectedWords();
  assert.deepEqual(state().getKeepSegments(), []);
  editor.temporal.getState().undo();
  assert.deepEqual(state().getKeepSegments(), [{ start: 0, end: 2 }, { start: 3, end: 5 }]);
  state().deleteWordRange(0, 2);
  assert.deepEqual(state().getKeepSegments(), []);
  state().loadVideo('interview.mp4', 'file:///interview.mp4');
  state().setDuration(8);
  state().setTranscription({ words, segments, language: 'es' });
  state().selectSpeakerWords('A');
  state().deleteSelectedWords();
  assert.deepEqual(state().deletedRanges.map((r) => r.wordIndices), [[0], [2]]);
  assert.deepEqual(state().getKeepSegments(), [{ start: 1, end: 2 }, { start: 3, end: 8 }]);
  state().deleteWordIndices([0, 2, -1, 1.5, 500]);
  assert.equal(state().deletedRanges.length, 2);
  editor.temporal.getState().undo();
  assert.deepEqual(state().deletedRanges, [], 'all selected speaker turns undo together');
  editor.temporal.getState().redo();
  assert.equal(findTranscriptMatches(words, 'decision').length, 1);
  assert.equal(findTranscriptMatches([{ word: '東京' }], '東京').length, 1);
  ai.getState().setClipDrafts([{ id: 'draft', status: 'exporting' }]);
  state().correctWord(4, 'té', true);
  assert.equal(state().words[4].word, 'café');
  ai.getState().setClipDrafts([{ id: 'draft', status: 'packaged' }]);
  state().correctWord(4, '  té   verde ', true);
  assert.equal(ai.getState().clipDrafts[0].status, 'draft');
  assert.equal(state().words[4].word, 'té verde');
  assert.deepEqual(state().words[7], { ...words[7], word: 'té verde' });
  assert.equal(state().segments[1].text, 'té verde otra vez. té verde');
  editor.temporal.getState().undo();
  assert.equal(state().words[7].word, 'café');
  editor.temporal.getState().redo();
  ai.getState().setClipDrafts([]);
  state().setSelectedWordIndices([5]);
  state().hideSelectedWordsFromCaptions();
  const first = { id: '1', time: 1, title: 'Inicio' };
  const hidden = { id: '2', time: 2.25, title: 'Inside a cut' };
  const last = { id: '3', time: 4.5, title: 'Capítulo final' };
  for (const entry of [last, hidden, first]) state().saveChapter(entry);
  assert.deepEqual(normalizeChapters([first, first, null, { ...last, time: Infinity }, { ...last, title: '' }]), [first]);
  const entries = getChapterEntries(state().chapters, 8, state().deletedRanges);
  assert.deepEqual(entries.map((entry) => entry.editedTime), [0, null, 2.5]);
  assert.deepEqual(getEmbeddedChapters(entries), [
    { start_ms: 0, title: 'Inicio' }, { start_ms: 2500, title: 'Capítulo final' },
  ]);
  assert.equal(formatChapterList(entries), '00:00 Inicio\n00:02 Capítulo final');
  assert.equal(chapterToClip(entries[0], words, new Set([0, 2])).endTime, 4.5);
  assert.equal(chapterToClip(entries[1], words, new Set([0, 2])), null);
  assert.equal(formatChapterList(getChapterEntries([last], 8, [])), '00:00 Intro\n00:04 Capítulo final');
  assert.equal(state().saveChapter({ ...first, time: 8 }), false);
  assert.equal(state().saveChapter({ ...first, id: 'conflict' }), false);
  const tooShort = getChapterEntries([{ ...last, time: 10 }], 10.0004, []);
  assert.equal(tooShort[0].editedTime, null);
  assert.deepEqual(getEmbeddedChapters(tooShort), []);
  state().removeChapter(first.id);
  editor.temporal.getState().undo();
  const saved = parseProjectFile(serializeProjectFile(createProjectSnapshot()));
  assert.deepEqual(saved.chapters, [first, hidden, last]);
  assert.equal(saved.appVersion, product.version);
  state().loadProject(saved, 'file:///interview.mp4');
  assert.equal(state().segments[1].words[0].word, 'té verde');
  assert.deepEqual(state().chapters, saved.chapters);
  assert.equal(editor.temporal.getState().pastStates.length, 0);
  const overlap = buildEditedText(
    [{ word: 'Long', start: 0, end: 3 }, { word: 'Cut', start: 1, end: 2 }],
    [], 3, [{ start: 1, end: 2, wordIndices: [1] }], [],
  );
  assert.equal(overlap.transcript, 'Long');
  assert.match(overlap.srt, /00:00:00,000 --> 00:00:02,000/);
  assert.match(overlap.vtt, /00:00:00\.000 --> 00:00:02\.000/);
  const simultaneous = buildEditedText([
    { word: 'Long', start: 0, end: 3, speaker: 'A' }, { word: 'Short', start: 0.25, end: 0.75, speaker: 'B' },
    { word: 'Removed', start: 1, end: 2, speaker: 'B' }, { word: 'Later', start: 2, end: 4, speaker: 'C' },
  ], [], 4, [{ start: 1, end: 2, wordIndices: [2] }], []);
  assert.match(simultaneous.srt, /00:00:00,250 --> 00:00:00,750\nShort/);
  assert.match(simultaneous.srt, /00:00:01,000 --> 00:00:03,000\nLater/);
  assert.match(simultaneous.vtt, /00:00:00\.000 --> 00:00:02\.000\nLong/);
  const files = buildEditedText(saved.words, saved.segments, 8, saved.deletedRanges, saved.editOperations);
  for (const content of Object.values(files)) {
    assert.doesNotMatch(content, /Esta|importa|otra/);
    assert.match(content, /té verde/);
  }
  assert.match(files.srt, /^1\n00:00:00,000 --> 00:00:01,000\ndecisión/);
  assert.match(files.vtt, /^WEBVTT\n\n00:00:00.000 --> 00:00:01.000/);
  assert.deepEqual(buildEditedText(words, segments, 8, [{ start: 0, end: 8, wordIndices: [] }], []),
    { transcript: '', srt: '', vtt: '' });
  const { getDefaultExportPath, safeFileStem } = await load('utils/mediaFilename');
  assert.equal(getDefaultExportPath('/demos.mp4/entrevista', 'wav'), '/demos.mp4/entrevista_edited.wav');
  assert.equal(getDefaultExportPath('/voz en español.m4a', 'mp4'), '/voz en español_edited.mp4');
  assert.equal(safeFileStem('   .../ ', 'clip'), 'clip');
  assert.equal(safeFileStem('La edicio\u0301n', 'clip'), 'La_edición');
  const { buildClipOutputPath, buildClipBatchManifest } = await load('features/clips/clipExportFiles');
  assert.equal(buildClipOutputPath('/pruebas', 'La edición: mañana', 'mp4', 'test'), '/pruebas/La_edición_mañana_test.mp4');
  const manifest = buildClipBatchManifest({
    videoPath: saved.videoPath, words: saved.words, hiddenIndices: new Set([5]),
    deletedRanges: saved.deletedRanges, plannedDraftIds: ['first'], remainingDraftIds: [], stopped: false,
    results: [{ draft: { ...source, startTime: 0, endTime: 8, startWordIndex: 0, endWordIndex: 7 }, outputPath: 'clip.mp4' }],
  });
  assert.doesNotMatch(manifest.clips[0].transcript, /Esta|importa|otra/);
  assert.equal(manifest.clips[0].duration, 6);
  const legacy = parseProjectFile(JSON.stringify({ ...saved, chapters: undefined, appVersion: '0.1.0' }));
  assert.deepEqual(legacy.chapters, []);
  const recording = Array.from({ length: 400 }, (_, i) => ({
    word: 'palabra' + i + (i % 10 === 9 ? '.' : ''), start: i, end: i + 1, confidence: 1,
  }));
  for (const target of [15, 30, 60]) {
    const deleted = [{ start: 0, end: 10, wordIndices: Array.from({ length: 10 }, (_, i) => i) }];
    const picks = findLocalMoments(recording, deleted, [], target);
    assert.equal(picks.length, 5);
    for (const [index, pick] of picks.entries()) {
      assert.ok(pick.startTime >= 10 && pick.duration <= target * 1.3);
      if (index) assert.ok(pick.startTime >= picks[index - 1].endTime);
    }
    for (const next of findLocalMoments(recording, deleted, picks, target)) {
      assert.ok(picks.every((pick) => pick.endTime <= next.startTime || next.endTime <= pick.startTime));
    }
  }
  assert.deepEqual(findLocalMoments([], [], [], 30), []);
  assert.deepEqual(findLocalMoments(words, [{ start: 0, end: 8, wordIndices: [] }], [], 15), []);
  console.log('Creator studio checks passed');
} finally {
  await server.close();
}
