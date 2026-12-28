import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const require = createRequire(import.meta.url);
const ts = require('typescript');
const __dirname = dirname(fileURLToPath(import.meta.url));
const sourcePath = resolve(__dirname, '../src/utils/playback.ts');
const source = readFileSync(sourcePath, 'utf8');
const panelSource = readFileSync(resolve(__dirname, '../src/components/AIPanel.tsx'), 'utf8');
const editorStoreSource = readFileSync(resolve(__dirname, '../src/store/editorStore.ts'), 'utf8');
const videoSyncSource = readFileSync(resolve(__dirname, '../src/hooks/useVideoSync.ts'), 'utf8');
const compiled = ts.transpileModule(source, {
  compilerOptions: {
    module: ts.ModuleKind.CommonJS,
    target: ts.ScriptTarget.ES2020,
  },
});
const module = { exports: {} };
const run = new Function('exports', 'module', 'require', compiled.outputText);
run(module.exports, module, require);

const {
  getPlaybackTimeState,
  getPlayableSeekTime,
  getPlayableSegments,
  getPreviewDuration,
  previewToSourceTime,
  sourceToPreviewTime,
} = module.exports;

const deletedRanges = [
  { start: 5, end: 8 },
  { start: 14, end: 16 },
];

assert.deepEqual(getPlayableSegments(20, []), [{ start: 0, end: 20 }]);
assert.deepEqual(getPlayableSegments(20, [{ start: 0, end: 1.02 }]), [{ start: 1.02, end: 20 }]);
assert.deepEqual(getPlayableSegments(20, [
  { start: 7, end: 10 },
  { start: 5, end: 8 },
  { start: 18, end: 25 },
]), [{ start: 0, end: 5 }, { start: 10, end: 18 }]);
assert.match(editorStoreSource, /return getPlayableSegments\(duration, deletedRanges\)/);
assert.equal(getPreviewDuration(20, deletedRanges, true), 15);
assert.equal(sourceToPreviewTime(10, 20, deletedRanges, true), 7);
assert.equal(previewToSourceTime(7, 20, deletedRanges, true), 10);

assert.equal(getPlayableSeekTime(6, deletedRanges, true, 'forward'), 8);
assert.equal(getPlayableSeekTime(6, deletedRanges, true, 'backward'), 5);

const overlap = [{ start: 7, end: 10 }, { start: 5, end: 8 }, { start: 10, end: 12 }];
assert.equal(getPlayableSeekTime(6, overlap, true, 'forward'), 12);
assert.equal(getPlayableSeekTime(11, overlap, true, 'backward'), 5);
assert.equal(previewToSourceTime(5, 20, overlap, true), 12);
assert.equal(previewToSourceTime(0, 20, [{start: 0, end: 1}], true), 1);
assert.equal(getPlaybackTimeState(10, 20, overlap, true).previewTime, 5);
assert.equal(getPlaybackTimeState(2, 10, [{start: 0, end: 10}], true).progress, 0);
assert.equal(getPlaybackTimeState(100, 10, [], true).progress, 1);

const state = getPlaybackTimeState(17, 20, deletedRanges, true);
assert.equal(state.sourceTime, 17);
assert.equal(state.previewTime, 12);
assert.equal(state.previewDuration, 15);
assert.equal(state.sourceDuration, 20);
assert.ok(Math.abs(state.progress - 0.8) < 0.0001);

const originalState = getPlaybackTimeState(17, 20, deletedRanges, false);
assert.equal(originalState.previewTime, 17);
assert.equal(originalState.previewDuration, 20);

assert.match(panelSource, /requestPreviewRange\(previewRange\.start, previewRange\.end\)/);
assert.doesNotMatch(panelSource, /requestSeek\(clip\.startTime/);
assert.match(panelSource, /const activeReviewPreviewKey =\s*isPlaying && previewRangeEnd !== null \? activeClipPreviewKey : null/);
assert.match(panelSource, /activePreviewKey=\{activeReviewPreviewKey\}/);
assert.doesNotMatch(panelSource, /activePreviewKey=\{activeClipPreviewKey\}/);
assert.match(editorStoreSource, /requestPreviewRange: \(start, end, source = false\)/);
assert.match(editorStoreSource, /previewRangeEnd: Math\.max\(start, end\)/);
assert.match(editorStoreSource, /previewSourceRange: source/);
assert.match(videoSyncSource, /s\.previewCuts && !s\.previewSourceRange/);
assert.match(editorStoreSource, /play: true/);
assert.match(editorStoreSource, /requestSeek: \(time, direction = 'forward', play = false\)/);
assert.match(editorStoreSource, /previewRangeEnd: null/);
assert.match(videoSyncSource, /previewRangeEnd !== null && t >= previewRangeEnd/);
assert.match(videoSyncSource, /clearPreviewRange\(\);/);
assert.match(videoSyncSource, /video\.pause\(\);/);
assert.doesNotMatch(panelSource, /setTimeout\([^\n]*previewRangeEnd/);
