import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const require = createRequire(import.meta.url);
const ts = require('typescript');
const __dirname = dirname(fileURLToPath(import.meta.url));
const readSource = (relativePath) => readFileSync(resolve(__dirname, relativePath), 'utf8');

const panelSource = readSource('../src/components/AIPanel.tsx');
const cardSource = readSource('../src/features/clips/ClipDraftCard.tsx');
const headerSource = readSource('../src/features/clips/ClipWorkspaceHeader.tsx');
const findStageSource = readSource('../src/features/clips/ClipFindStage.tsx');
const prepareExportSource = readSource('../src/features/clips/ClipPrepareExportControls.tsx');
const clipDraftModelSource = readSource('../src/features/clips/clipDraftModel.ts');
const clipExportFilesSource = readSource('../src/features/clips/clipExportFiles.ts');
const clipExportControllerSource = readSource('../src/features/clips/useClipExportController.ts');
const reviewActionsSource = readSource('../src/features/clips/useClipReviewActions.ts');
const exportDialogSource = readSource('../src/components/ExportDialog.tsx');
const reviewSource = readSource('../src/features/clips/ClipReviewWorkspace.tsx');
const appSource = readSource('../src/App.tsx');
const transcriptSource = readSource('../src/components/TranscriptEditor.tsx');
const workspaceSource = readSource('../src/utils/clipWorkspace.ts');
const autosaveSource = readSource('../src/hooks/useProjectAutosave.ts');
const clipDraftsSource = readSource('../src/utils/clipDrafts.ts');
const projectTypeSource = readSource('../src/types/project.ts');
const projectSchemaSource = readSource('../../shared/project-schema.json');

assert.match(panelSource, /export default function AIPanel\(\{ mode = 'general', onClose, draftToPrepare, onDraftClip, clipExportController, aiJobController \}/);
assert.match(panelSource, /import ClipDraftCard from '\.\.\/features\/clips\/ClipDraftCard'/);
assert.match(panelSource, /import ClipReviewWorkspace from '\.\.\/features\/clips\/ClipReviewWorkspace'/);
assert.match(panelSource, /import ClipFindStage from '\.\.\/features\/clips\/ClipFindStage'/);
assert.match(panelSource, /import ClipPrepareExportControls from '\.\.\/features\/clips\/ClipPrepareExportControls'/);
assert.match(panelSource, /import ClipWorkspaceHeader from '\.\.\/features\/clips\/ClipWorkspaceHeader'/);
assert.match(panelSource, /import \{ useClipReviewActions \} from '\.\.\/features\/clips\/useClipReviewActions'/);
assert.match(appSource, /import \{ useClipExportController \} from '\.\/features\/clips\/useClipExportController'/);
assert.match(appSource, /clipExportController=\{clipExportController\}/);
assert.match(panelSource, /<ClipDraftCard/);
assert.match(panelSource, /<ClipFindStage/);
assert.match(panelSource, /<ClipPrepareExportControls/);
assert.match(panelSource, /<ClipWorkspaceHeader/);
assert.doesNotMatch(panelSource, /function ClipDraftCard\(/);
assert.match(cardSource, /export default function ClipDraftCard\(/);
assert.doesNotMatch(cardSource, /useAIStore|useEditorStore/, 'clip draft card must stay store-agnostic');
assert.doesNotMatch(cardSource, /fetch\(|\/jobs\//, 'clip draft card must not own backend job orchestration');
assert.match(cardSource, /onExport: \(\) => void/);
assert.match(cardSource, /onPreview: \(\) => void/);
assert.doesNotMatch(reviewSource, /useAIStore|useEditorStore|fetch\(/, 'clip review workspace must stay presentational');
assert.doesNotMatch(headerSource, /useAIStore|useEditorStore|fetch\(/, 'clip workspace header must stay presentational');
assert.doesNotMatch(findStageSource, /useAIStore|useEditorStore|fetch\(/, 'clip find stage must stay presentational');
assert.doesNotMatch(prepareExportSource, /useAIStore|useEditorStore|fetch\(|localStorage/, 'clip prepare/export controls must stay presentational');
assert.match(panelSource, /from '\.\.\/features\/clips\/clipDraftModel'/);
assert.match(clipDraftModelSource, /export function createShortsClipDraft\(/);
assert.match(clipDraftModelSource, /export function appendDiscoveredClipDrafts\(/);
assert.match(clipDraftModelSource, /export function appendTranscriptSelectionClipDraft\(/);
assert.doesNotMatch(clipDraftModelSource, /useAIStore|useEditorStore|fetch\(|localStorage/, 'clip draft domain helpers must stay pure');
assert.match(panelSource, /from '\.\.\/features\/clips\/clipExportFiles'/);
assert.match(clipExportFilesSource, /export function buildClipOutputPath\(/);
assert.match(clipExportFilesSource, /export function buildClipBatchManifest\(/);
assert.match(clipExportFilesSource, /export async function writeClipBatchManifest\(/);
assert.doesNotMatch(clipExportFilesSource, /useAIStore|useEditorStore|fetch\(|localStorage|window\.electronAPI/, 'clip export file service must receive side effects as dependencies');
assert.doesNotMatch(reviewActionsSource, /useAIStore|useEditorStore|fetch\(|localStorage/, 'clip review actions must receive workspace mutations as dependencies');
assert.match(reviewActionsSource, /isSameClipRange\(draft, clip\)/);
assert.match(panelSource, /getInitialClipWorkspaceStage\(clipDrafts, clipSuggestions, clipReviewDecisions\)/);
assert.match(panelSource, /setActiveTab\('clips'\);\s+setShowSecondaryTools\(false\);\s+setClipStage\('prepare'\);\s+setActiveClipDraftId\(draftToPrepare\)/);
assert.match(panelSource, /ref=\{draftToPrepare === draft.id \? preparedDraftRef : undefined\}/);
assert.match(findStageSource, /Find moments with AI/);
assert.match(findStageSource, />Choose moments<\/h3>/);
assert.match(findStageSource, /Draft from the transcript/);
assert.match(findStageSource, /Draft selected clip/);
assert.match(findStageSource, /selectedWordCount/);
assert.match(findStageSource, /Optional AI discovery/);
assert.ok(
  findStageSource.indexOf('Draft from the transcript') < findStageSource.indexOf('Find moments with AI'),
  'manual transcript clipping must be presented before optional AI discovery',
);
assert.match(reviewSource, /Preview each moment/);
assert.match(reviewSource, /Prepare approved clips/);
assert.match(reviewSource, /Find more moments/);
assert.match(reviewSource, /Skipped/);
assert.match(reviewSource, /Restore/);
assert.match(reviewSource, /Skip/);
assert.doesNotMatch(reviewSource, /Remove/);
assert.match(prepareExportSource, /Export (Ready Clips|all ready clips)/);
assert.match(panelSource, /setClipStage\(discovery\.stage\)/);
assert.match(panelSource, /setClipStage\('prepare'\)/);
assert.match(prepareExportSource, /Prepare \{preparableDraftCount\} ready/);
assert.match(panelSource, /status: 'packaged'/);
assert.match(panelSource, /appendDiscoveredClipDrafts/);
assert.match(panelSource, /status: 'draft'/);
assert.match(reviewActionsSource, /['"]speaker-turn['"]/);
assert.match(panelSource, /source: 'ai-director'/);
assert.match(panelSource, /updateClipDraft\(id, \{ status: 'draft', lastError: undefined \}\)/);
assert.match(panelSource, /const pendingReviewItems = useMemo/);
assert.match(headerSource, /label: 'Review', count: pendingReviewCount/);
assert.match(headerSource, /label: 'Prepare', count: queueSummary\.prepare/);
assert.match(headerSource, /label="Exporting"/);
assert.match(headerSource, /label="Retry"/);
assert.match(headerSource, /label="Failed"/);
assert.match(headerSource, /label="Exported"/);
assert.match(panelSource, /removeMatchingClipSuggestions/);
assert.match(reviewActionsSource, /createClipDraft\(clip, 'ai', undefined, false\)/);
assert.match(panelSource, /requestPreviewRange\(previewRange\.start, previewRange\.end\)/);
assert.doesNotMatch(panelSource, /requestSeek\(clip\.startTime/);
assert.match(panelSource, /getClipPreviewRange\(clip\)/);
assert.match(panelSource, /isPlaying,\s*previewRangeEnd,/);
assert.match(panelSource, /const activeReviewPreviewKey =\s*isPlaying && previewRangeEnd !== null \? activeClipPreviewKey : null/);
assert.match(panelSource, /activePreviewKey=\{activeReviewPreviewKey\}/);
assert.doesNotMatch(panelSource, /activePreviewKey=\{activeClipPreviewKey\}/);
assert.doesNotMatch(panelSource, /clipQueueSummary\.suggested === 0/);
assert.match(clipDraftModelSource, /'transcript-selection'/);
assert.match(transcriptSource, /onDraftClip\(selectionSummary\)/);
assert.match(panelSource, /onDraftClip\(transcriptSelectionSummary\)/);
assert.match(appSource, /appendTranscriptSelectionClipDraft\(clipDrafts, selection\)/);
assert.match(appSource, /setDraftToPrepare\(next\[next.length - 1\]\.id\)/);
assert.match(panelSource, /type ClipDiscoveryResult/);
assert.match(panelSource, /requestedCount\?: number/);
assert.match(panelSource, /returnedCount\?: number/);
assert.match(panelSource, /shortfall\?: number/);
assert.match(panelSource, /applyClipDiscoveryResult/);
assert.match(panelSource, /readClipDiscoveryResult/);
assert.match(workspaceSource, /stage: clips\.length > 0 \? 'review' : 'find'/);
assert.match(panelSource, /invalid or overlapping moments instead of filling the queue with weaker clips/);
assert.match(panelSource, /couldn\\'t find a reliable clip suggestion/);
assert.doesNotMatch(panelSource, /min_duration:\s*30/);
assert.doesNotMatch(panelSource, /max_duration:\s*90/);
assert.match(autosaveSource, /clip-\$\{clip\.startWordIndex\}-\$\{clip\.endWordIndex\}/);
assert.match(autosaveSource, /rank: Number\.isInteger\(clip\.rank\)/);
assert.match(clipDraftsSource, /duration >= 15 && duration <= 60/);
assert.match(clipDraftsSource, /Keep social clips between about 15 and 60 seconds/);
assert.match(projectTypeSource, /id\?: string/);
assert.match(projectTypeSource, /rank\?: number/);
assert.match(projectTypeSource, /duration\?: number/);
assert.match(projectSchemaSource, /"duration": \{ "type": "number", "minimum": 0 \}/);
assert.match(projectTypeSource, /clipReviewDecisions\?: Record<string, ClipReviewDecision>/);
assert.match(projectTypeSource, /export type ClipReviewDecision = 'approved' \| 'skipped'/);
assert.match(projectSchemaSource, /"clipReviewDecisions":/);
assert.match(autosaveSource, /normalizeClipReviewDecisions\(workspace\.clipReviewDecisions\)/);
assert.match(autosaveSource, /clipReviewDecisions: aiState\.clipReviewDecisions/);
assert.match(panelSource, /validateClipDraftForExport\(draft, words, videoPath\)/);
assert.match(clipExportControllerSource, /getClipBatchExportCandidates\(clipDrafts, words, videoPath\)/);
assert.match(
  clipExportControllerSource,
  /const clipWords = buildClipExportCaptionWords\([\s\S]*?body: JSON\.stringify\(\{[\s\S]*?word_timeline: 'export',[\s\S]*?words: captions !== 'none' \? clipWords : undefined,/,
  'clip workspace marks pre-projected caption words as export timeline',
);
assert.doesNotMatch(exportDialogSource, /word_timeline:/, 'main export relies on the source timeline default');
assert.match(panelSource, /\/jobs\/ai\/clip-metadata/);
assert.doesNotMatch(panelSource, /Shorts Queue/);
assert.doesNotMatch(panelSource, /AI Suggestions/);
assert.doesNotMatch(panelSource, /handleExportSuggestedClip/);
assert.match(appSource, /label=\{clipExportRunning \? 'Exporting clips…' : editorWorkflow === 'short' \? 'Create Clips' : 'AI Tools'\}/);
assert.match(appSource, /<AIPanel\s+key=\{workspaceRevision\}\s+mode=\{editorWorkflow === 'short' \? 'clips' : 'general'\}/);

const compiled = ts.transpileModule(workspaceSource, {
  compilerOptions: {
    module: ts.ModuleKind.CommonJS,
    target: ts.ScriptTarget.ES2020,
  },
});
const module = { exports: {} };
new Function('exports', 'module', 'require', compiled.outputText)(module.exports, module, require);

const {
  getInitialClipWorkspaceStage,
  getClipQueueSummary,
  getClipPreviewRange,
  getClipReviewKey,
  getPendingReviewItems,
  getSkippedReviewItems,
  getReviewCounts,
  getUnmatchedLegacyClipSuggestions,
  isClipDraftInStage,
  normalizeClipReviewDecisions,
  readClipDiscoveryResult,
  removeMatchingClipSuggestions,
} = module.exports;

const suggestion = {
  title: 'Strong opening',
  startWordIndex: 0,
  endWordIndex: 4,
  startTime: 0,
  endTime: 18,
  reason: 'Clear hook',
};
const matchingDraft = { ...suggestion, id: 'clip_1', status: 'suggested', format: 'mp4', resolution: '1080p', aspectRatio: 'vertical' };
const approvedDraft = { ...matchingDraft, id: 'clip_2', status: 'draft' };
const packagedDraft = { ...matchingDraft, id: 'clip_prepared', status: 'packaged' };
const exportedDraft = { ...matchingDraft, id: 'clip_3', status: 'exported' };
const manualDraft = { ...matchingDraft, id: 'clip_4', status: 'draft', source: 'speaker-turn' };
const unmatchedSuggestion = { ...suggestion, startWordIndex: 5, endWordIndex: 9 };

const skipped = { [getClipReviewKey(unmatchedSuggestion)]: 'skipped' };
assert.equal(getInitialClipWorkspaceStage([approvedDraft], [unmatchedSuggestion], skipped), 'prepare');
assert.equal(getInitialClipWorkspaceStage([packagedDraft], [unmatchedSuggestion], skipped), 'export');
assert.equal(getInitialClipWorkspaceStage([], [unmatchedSuggestion], skipped), 'review');
assert.equal(getInitialClipWorkspaceStage([], []), 'find');
const rankedDiscovery = readClipDiscoveryResult({
  clips: [
    { ...suggestion, id: 'clip-10-20', rank: 2 },
    { ...suggestion, id: 'clip-0-4', rank: 1 },
  ],
  requestedCount: 5,
});
assert.equal(rankedDiscovery.stage, 'review');
assert.equal(rankedDiscovery.requestedCount, 5);
assert.equal(rankedDiscovery.returnedCount, 2);
assert.equal(rankedDiscovery.shortfall, 3);
assert.deepEqual(rankedDiscovery.clips.map((clip) => clip.id), ['clip-10-20', 'clip-0-4']);
const emptyDiscovery = readClipDiscoveryResult({ clips: [], requestedCount: 5 });
assert.equal(emptyDiscovery.stage, 'find');
assert.equal(emptyDiscovery.returnedCount, 0);
assert.equal(emptyDiscovery.shortfall, 5);
assert.equal(getInitialClipWorkspaceStage([matchingDraft], []), 'review');
assert.equal(getInitialClipWorkspaceStage([approvedDraft], []), 'prepare');
assert.equal(getInitialClipWorkspaceStage([manualDraft], []), 'prepare');
assert.equal(getInitialClipWorkspaceStage([packagedDraft], []), 'export');
assert.equal(getInitialClipWorkspaceStage([approvedDraft, packagedDraft], []), 'prepare');
assert.equal(getInitialClipWorkspaceStage([exportedDraft], []), 'export');
assert.equal(getInitialClipWorkspaceStage([approvedDraft], [suggestion]), 'prepare');
assert.deepEqual(
  getUnmatchedLegacyClipSuggestions([suggestion, unmatchedSuggestion], [matchingDraft]),
  [unmatchedSuggestion],
);
assert.deepEqual(
  removeMatchingClipSuggestions([suggestion, unmatchedSuggestion], matchingDraft),
  [unmatchedSuggestion],
);
assert.equal(getClipReviewKey({ startWordIndex: 0, endWordIndex: 4 }), 'clip-0-4');
assert.deepEqual(getClipPreviewRange(suggestion), { start: 0, end: 18 });
assert.equal(getClipPreviewRange({ startTime: 0, endTime: 0 }), null);
assert.equal(getClipPreviewRange({ startTime: Number.NaN, endTime: 18 }), null);
assert.equal(getClipPreviewRange({ startTime: 0, endTime: Number.POSITIVE_INFINITY }), null);

const fiveSuggestions = Array.from({ length: 5 }, (_, index) => ({
  ...suggestion,
  title: `Moment ${index + 1}`,
  startWordIndex: index * 5,
  endWordIndex: index * 5 + 4,
  startTime: index * 20,
  endTime: index * 20 + 18,
}));
const fiveSuggestedDrafts = fiveSuggestions.map((clip, index) => ({
  ...clip,
  id: `clip-${index}`,
  status: 'suggested',
  format: 'mp4',
  resolution: '1080p',
  aspectRatio: 'vertical',
}));
const decisions = {};
assert.equal(getPendingReviewItems(fiveSuggestedDrafts, fiveSuggestions, decisions).length, 5);
decisions[getClipReviewKey(fiveSuggestions[0])] = 'approved';
assert.equal(getPendingReviewItems(fiveSuggestedDrafts, fiveSuggestions, decisions).length, 4);
decisions[getClipReviewKey(fiveSuggestions[1])] = 'skipped';
assert.equal(getPendingReviewItems(fiveSuggestedDrafts, fiveSuggestions, decisions).length, 3);
assert.equal(getSkippedReviewItems(fiveSuggestedDrafts, fiveSuggestions, decisions).length, 1);
assert.deepEqual(getReviewCounts(fiveSuggestedDrafts, fiveSuggestions, decisions), { pending: 3, skipped: 1, approved: 1 });
delete decisions[getClipReviewKey(fiveSuggestions[1])];
assert.equal(getPendingReviewItems(fiveSuggestedDrafts, fiveSuggestions, decisions).length, 4);
assert.equal(getPendingReviewItems(fiveSuggestedDrafts, fiveSuggestions, { [getClipReviewKey(fiveSuggestions[1])]: 'skipped' }).length, 4);
assert.equal(fiveSuggestedDrafts[1].status, 'suggested');
assert.deepEqual(normalizeClipReviewDecisions(undefined), {});
assert.deepEqual(
  normalizeClipReviewDecisions({ good: 'approved', skipped: 'skipped', bad: 'rejected', empty: '' }),
  { good: 'approved', skipped: 'skipped' },
);
assert.equal(getPendingReviewItems([], [suggestion], {}).length, 1);
assert.equal(getPendingReviewItems([approvedDraft], [suggestion], {}).length, 0);
assert.equal(getPendingReviewItems([], [suggestion], { [getClipReviewKey(suggestion)]: 'skipped' }).length, 0);
assert.equal(getSkippedReviewItems([], [suggestion], { [getClipReviewKey(suggestion)]: 'skipped' }).length, 1);
assert.equal(isClipDraftInStage(matchingDraft, 'review'), true);
assert.equal(isClipDraftInStage(approvedDraft, 'prepare'), true);
assert.equal(isClipDraftInStage(packagedDraft, 'prepare'), false);
assert.equal(isClipDraftInStage(packagedDraft, 'export'), true);
assert.equal(isClipDraftInStage({ ...approvedDraft, status: 'exporting' }, 'prepare'), false);
assert.equal(isClipDraftInStage({ ...approvedDraft, status: 'failed' }, 'prepare'), false);
assert.equal(isClipDraftInStage({ ...approvedDraft, status: 'failed' }, 'export'), true);
assert.equal(isClipDraftInStage(exportedDraft, 'export'), true);
assert.equal(isClipDraftInStage(approvedDraft, 'export'), false);
assert.equal(isClipDraftInStage(matchingDraft, 'export'), false);
const queueSummary = getClipQueueSummary(
  [
    { ...matchingDraft, id: 'suggested-1', status: 'suggested' },
    { ...approvedDraft, id: 'draft-1', status: 'draft' },
    { ...approvedDraft, id: 'packaged-1', status: 'packaged' },
    { ...approvedDraft, id: 'exporting-1', status: 'exporting' },
    { ...exportedDraft, id: 'exported-1', status: 'exported' },
    { ...approvedDraft, id: 'failed-retryable', status: 'failed' },
    { ...approvedDraft, id: 'failed-invalid', status: 'failed' },
  ],
  new Set(['failed-retryable']),
);
assert.deepEqual(queueSummary, { suggested: 1, prepare: 1, exporting: 1, retry: 1, exported: 1, failed: 2 });
assert.match(clipExportControllerSource, /getClipBatchExportCandidates/);
assert.match(panelSource, /updateClipDraft\(id, \{ status: 'draft', lastError: undefined \}\)/);
assert.match(transcriptSource, /Draft clip/);
assert.match(prepareExportSource, /Export (Ready Clips|all ready clips)/);
assert.match(panelSource, /\/jobs\/ai\/clip-metadata/);
