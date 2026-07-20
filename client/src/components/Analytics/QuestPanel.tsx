import { forwardRef, useImperativeHandle, useState } from 'react';
import { Square } from 'lucide-react';
import { DashboardButton, DashboardSpinner } from './ui';
import { useQuestRunner } from './useQuestRunner';
import { formatDisplayDate, formatLocalDate, parseQuestLogSummary, stripAnsi } from './utils';
import type { AnalyticsQuest, QuestType } from './quest-types';

export type QuestPanelHandle = {
  analyzeDay: (date: string) => Promise<void>;
  analyzeToday: (timeZone?: string) => Promise<void>;
  clearDay: (date: string) => Promise<void>;
  exportAll: () => Promise<void>;
};

type QuestPanelProps = {
  onQuestComplete?: () => void;
  defaultModel?: string;
  defaultTimezone?: string;
  questsApiBase?: string;
  showHistory?: boolean;
};

function questLabel(type: QuestType, date: string | null): string {
  const daySuffix = date ? ` · ${date}` : '';
  switch (type) {
    case 'export':
      return `Export chats${daySuffix}`;
    case 'analyze':
      return `Analyze chats${daySuffix}`;
    case 'full':
      return `Full quest${date ? ` · analyze ${date}` : ''}`;
    default:
      return type;
  }
}

function statusClass(status: AnalyticsQuest['status'] | 'skipped'): string {
  switch (status) {
    case 'completed':
      return 'text-primary';
    case 'failed':
      return 'text-text-destructive';
    case 'running':
      return 'text-primary';
    case 'skipped':
      return 'text-text-secondary';
    default:
      return 'text-text-secondary';
  }
}

const QuestPanel = forwardRef<QuestPanelHandle, QuestPanelProps>(function QuestPanel(
  {
    onQuestComplete,
    defaultModel = 'openai/gpt-4o-mini',
    defaultTimezone = 'Australia/Sydney',
    questsApiBase = '/api/quests',
    showHistory = false,
  },
  ref,
) {
  const [actionError, setActionError] = useState<string | null>(null);
  const [isStarting, setIsStarting] = useState(false);
  const [isClearing, setIsClearing] = useState(false);

  const { quests, pending, activeQuest, isLoading, error, startQuest, cancelQuest, clearDay } =
    useQuestRunner({
      apiBase: questsApiBase,
      onQuestComplete: () => {
        onQuestComplete?.();
      },
    });

  const isBusy = Boolean(activeQuest && ['queued', 'running'].includes(activeQuest.status));
  const pendingCount = pending.length;

  const runAnalyzeDay = async (date: string) => {
    setActionError(null);
    setIsStarting(true);
    try {
      await startQuest('analyze', { model: defaultModel, date, timezone: defaultTimezone });
    } catch (startError) {
      setActionError(startError instanceof Error ? startError.message : 'Failed to start quest');
    } finally {
      setIsStarting(false);
    }
  };

  const runAnalyzeToday = async (timeZone = defaultTimezone) => {
    await runAnalyzeDay(formatLocalDate(timeZone));
  };

  const runExportAll = async () => {
    setActionError(null);
    setIsStarting(true);
    try {
      await startQuest('export', { model: defaultModel, timezone: defaultTimezone });
    } catch (startError) {
      setActionError(startError instanceof Error ? startError.message : 'Failed to start quest');
    } finally {
      setIsStarting(false);
    }
  };

  const runClearDay = async (date: string) => {
    const confirmed = window.confirm(
      `Clear analysis for ${formatDisplayDate(date)}? Conversation mood scores and the day summary will be removed so you can re-analyze.`,
    );
    if (!confirmed) {
      return;
    }

    setActionError(null);
    setIsClearing(true);
    try {
      await clearDay(date);
      onQuestComplete?.();
    } catch (clearError) {
      setActionError(clearError instanceof Error ? clearError.message : 'Failed to clear day');
    } finally {
      setIsClearing(false);
    }
  };

  useImperativeHandle(ref, () => ({
    analyzeDay: runAnalyzeDay,
    analyzeToday: runAnalyzeToday,
    clearDay: runClearDay,
    exportAll: runExportAll,
  }));

  const showPanel =
    Boolean(activeQuest) ||
    pendingCount > 0 ||
    (showHistory && isLoading) ||
    (showHistory && (quests ?? []).length > 0) ||
    Boolean(error) ||
    Boolean(actionError);

  if (!showPanel) {
    return <div className="hidden" aria-hidden="true" />;
  }

  return (
    <section className="rounded-xl border border-border-medium bg-surface-secondary p-4">
      {error || actionError ? (
        <div className="mb-3 rounded-lg border border-border-destructive bg-surface-destructive/10 px-3 py-2 text-sm text-text-destructive">
          {actionError || error}
        </div>
      ) : null}

      {pendingCount > 0 ? (
        <p className="mb-3 text-sm text-text-secondary">
          {pendingCount === 1
            ? '1 analyze job queued behind the current run.'
            : `${pendingCount} analyze jobs queued behind the current run.`}
        </p>
      ) : null}

      {activeQuest ? (
        <div className="rounded-lg border border-border-medium bg-surface-primary p-4">
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <span className="font-medium text-text-primary">
              {questLabel(activeQuest.type, activeQuest.date)}
            </span>
            <span className={`text-sm capitalize ${statusClass(activeQuest.status)}`}>
              {activeQuest.status}
            </span>
            {activeQuest.status === 'running' || isStarting || isClearing ? (
              <DashboardSpinner />
            ) : null}
            {isBusy ? (
              <DashboardButton type="button" onClick={() => void cancelQuest()}>
                <Square className="h-4 w-4" aria-hidden="true" />
                Cancel
              </DashboardButton>
            ) : null}
          </div>
          {activeQuest.date ? (
            <p className="mb-2 text-xs font-medium text-primary">
              Date filter: {activeQuest.date}
              {(() => {
                const summary = parseQuestLogSummary(activeQuest.logs);
                return summary.pendingSegments != null
                  ? ` · ${summary.pendingSegments} pending segment(s)`
                  : '';
              })()}
            </p>
          ) : (
            <p className="mb-2 text-xs text-text-secondary">Exporting all chats</p>
          )}
          <div className="mb-3 flex flex-wrap gap-2">
            {(activeQuest.steps ?? []).map((step) => (
              <span
                key={step.name}
                className="rounded-full bg-surface-tertiary px-2.5 py-1 text-xs text-text-secondary"
              >
                {step.name}: {step.status}
              </span>
            ))}
          </div>
          {activeQuest.logs ? (
            <pre className="max-h-48 overflow-auto rounded-lg bg-surface-tertiary p-3 text-xs text-text-secondary">
              {stripAnsi(activeQuest.logs).slice(-4000)}
            </pre>
          ) : null}
        </div>
      ) : null}

      {!activeQuest && pendingCount > 0 ? (
        <div className="rounded-lg border border-border-medium bg-surface-primary p-4">
          <div className="mb-2 flex items-center gap-2">
            <span className="font-medium text-text-primary">Queued</span>
            <DashboardSpinner />
          </div>
          <ul className="space-y-1 text-sm text-text-secondary">
            {pending.slice(0, 5).map((quest) => (
              <li key={quest.id}>{questLabel(quest.type, quest.date)}</li>
            ))}
          </ul>
        </div>
      ) : null}

      {!activeQuest && showHistory && (quests ?? []).length > 0 ? (
        <div>
          <h3 className="mb-2 text-sm font-medium text-text-primary">Recent quests</h3>
          <div className="space-y-2">
            {(quests ?? []).slice(0, 3).map((quest) => (
              <div
                key={quest.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border-medium bg-surface-primary px-3 py-2 text-sm"
              >
                <div className="min-w-0">
                  <span className="font-medium text-text-primary">
                    {questLabel(quest.type, quest.date)}
                  </span>
                  <span className="ml-2 text-text-secondary">
                    {new Date(quest.createdAt).toLocaleString()}
                  </span>
                </div>
                <span className={`capitalize ${statusClass(quest.status)}`}>{quest.status}</span>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {isLoading && showHistory && !activeQuest ? (
        <div className="flex items-center gap-2 text-sm text-text-secondary">
          <DashboardSpinner />
          Loading quest history...
        </div>
      ) : null}
    </section>
  );
});

export default QuestPanel;
