import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { fileURLToPath, URL } from 'node:url';

const server = await createServer({
  root: fileURLToPath(new URL('..', import.meta.url)), logLevel: 'error',
  server: { middlewareMode: true, hmr: false, watch: null }, optimizeDeps: { noDiscovery: true },
});
const hooks = await server.ssrLoadModule('/src/utils/hookFrames.ts').finally(() => server.close());

const {
  buildHookFrameCandidates,
  formatHookFrameBrief,
  getHookFrameText,
  getSelectedHookFrame,
  safeHookFrameFilename,
} = hooks;

const draft = {
  id: 'clip_1',
  title: 'The impossible moment!',
  hook: 'You will not believe this',
  reason: 'Strong visual moment',
  startWordIndex: 0,
  endWordIndex: 8,
  startTime: 10,
  endTime: 40,
  status: 'packaged',
  platform: 'shorts',
  format: 'mp4',
  resolution: '1080p',
  aspectRatio: 'vertical',
  reframe: { x: 50, y: 45 },
  caption: 'Watch the full turn.',
};

assert.equal(getHookFrameText(draft), 'You will not believe this');
assert.equal(safeHookFrameFilename('Bad title!!!'), 'Bad_title');

assert.equal(safeHookFrameFilename('../Episodio nº 2: edición / 東京'), 'Episodio_nº_2_edición_東京');

const frames = buildHookFrameCandidates(draft);
assert.equal(frames.length, 4);
assert.equal(frames[0].time, 11.8);
assert.equal(frames[1].time, 16.6);
assert.equal(frames.every((frame) => frame.warnings.length === 0), true);

const selected = getSelectedHookFrame({ ...draft, hookFrameTime: 25.2 });
assert.equal(selected.label, 'Midpoint');
assert.match(formatHookFrameBrief(draft, selected), /Safe frame center: 50% \/ 45%/);

const warnings = buildHookFrameCandidates({ ...draft, hook: '', title: '', thumbnailText: '', aspectRatio: 'source' });
assert.equal(warnings[0].warnings.length, 2);
