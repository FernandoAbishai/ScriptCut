import type { ClipQueueSummary, ClipWorkspaceStage } from '../../utils/clipWorkspace';

type ClipWorkspaceHeaderProps = {
  stage: ClipWorkspaceStage;
  pendingReviewCount: number;
  readyCount: number;
  queueSummary: ClipQueueSummary;
  hasDrafts: boolean;
  onStageChange: (stage: ClipWorkspaceStage) => void;
};

export default function ClipWorkspaceHeader({
  stage,
  pendingReviewCount,
  readyCount,
  queueSummary,
  hasDrafts,
  onStageChange,
}: ClipWorkspaceHeaderProps) {
  return (
    <div className="clip-stage-bar">
      <div className="grid grid-cols-4 gap-1 studio-segments" aria-label="Clip workspace stages">
        {([
          { stage: 'find', label: 'Find' },
          { stage: 'review', label: 'Review', count: pendingReviewCount },
          { stage: 'prepare', label: 'Prepare', count: queueSummary.prepare },
          { stage: 'export', label: 'Export', count: readyCount },
        ] as Array<{ stage: ClipWorkspaceStage; label: string; count?: number }>).map(({ stage: targetStage, label, count }) => (
          <button
            key={targetStage}
            type="button"
            aria-pressed={stage === targetStage}
            onClick={() => onStageChange(targetStage)}
            className={`rounded px-1.5 py-1.5 text-xs font-medium ${
              stage === targetStage
                ? 'bg-editor-accent/20 text-editor-text'
                : 'bg-editor-surface text-editor-text-muted hover:text-editor-text'
            }`}
          >
            {label}{count ? ' ' + count : ''}
          </button>
        ))}
      </div>

      {hasDrafts && (queueSummary.exporting + queueSummary.failed + queueSummary.exported > 0) && (
        <div className="flex flex-wrap gap-1 pt-2 text-center text-[11px]">
          <QueueStat label="Exporting" value={queueSummary.exporting} />
          <QueueStat label="Retry" value={queueSummary.retry} warning={queueSummary.retry > 0} />
          <QueueStat label="Failed" value={queueSummary.failed} warning={queueSummary.failed > 0} />
          <QueueStat label="Exported" value={queueSummary.exported} />
        </div>
      )}
    </div>
  );
}

function QueueStat({ label, value, warning = false }: { label: string; value: number; warning?: boolean }) {
  if (!value) return null;
  return (
    <div className={`flex items-center gap-1 rounded bg-editor-surface px-1.5 py-1 ${warning ? 'text-editor-warning' : 'text-editor-text-muted'}`}>
      <div className="text-xs font-semibold text-editor-text">{value}</div>
      <div>{label}</div>
    </div>
  );
}
