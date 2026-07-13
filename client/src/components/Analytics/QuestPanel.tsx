import { forwardRef, useEffect, useImperativeHandle, useState } from 'react';
import { Eraser, Play, Square, Swords } from 'lucide-react';
import { DashboardButton, DashboardSpinner } from './ui';
import { useExportDays } from './useExportDays';
import { useQuestRunner } from './useQuestRunner';
import { formatDisplayDate, parseQuestLogSummary, stripAnsi } from './utils';
import type { AnalyticsQuest, CreateQuestPayload, QuestType } from './quest-types';

export type QuestPanelHandle = {
  analyzeDay: (date: string) => Promise<void>;
  clearDay: (date: string) => Promise<void>;
};

type QuestPanelProps = {
  onQuestComplete?: () => void;
  defaultModel?: string;
  focusDate?: string | null;
  exportDataUrl?: string;
  questsApiBase?: string;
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
    focusDate = null,
    exportDataUrl = '/data/chats-by-day.json',
    questsApiBase = '/api/quests',
  },
  ref,
) {
  const [model, setModel] = useState(defaultModel);
  const [analyzeDate, setAnalyzeDate] = useState<string>('');
  const [actionError, setActionError] = useState<string | null>(null);
  const [isStarting, setIsStarting] = useState<QuestType | null>(null);
  const [isClearing, setIsClearing] = useState(false);

  const { dates, refresh: refreshExportDays } = useExportDays(exportDataUrl);
  const { quests, activeQuest, isLoading, error, startQuest, cancelQuest, clearDay } = useQuestRunner({
    apiBase: questsApiBase,
    onQuestComplete: () => {
      refreshExportDays();
      onQuestComplete?.();
    },
  });

  useEffect(() => {
    if (focusDate) {
      setAnalyzeDate(focusDate);
    }
  }, [focusDate]);

  useEffect(() => {
    if (!analyzeDate && dates.length > 0) {
      setAnalyzeDate(focusDate ?? dates[0]);
    }
  }, [analyzeDate, dates, focusDate]);

  const selectedDate = analyzeDate || null;

  const runQuest = async (type: QuestType, dateOverride?: string | null) => {
    setActionError(null);
    const questDate = dateOverride === undefined ? selectedDate : dateOverride || null;

    if ((type === 'analyze' || type === 'full') && !questDate) {
      setActionError('Select a day first — analysis is scoped to one day at a time.');
      return;
    }

    setIsStarting(type);
    const payload: Omit<CreateQuestPayload, 'type'> = { model };

    if (type === 'export') {
      if (questDate) {
        payload.date = questDate;
      }
    } else {
      payload.date = questDate;
    }

    try {
      await startQuest(type, payload);
    } catch (startError) {
      setActionError(startError instanceof Error ? startError.message : 'Failed to start quest');
    } finally {
      setIsStarting(null);
    }
  };

  const runAnalyzeAll = async () => {
    const confirmed = window.confirm(
      'Analyze all remaining conversation segments across every day? This can take several minutes and use API credits.',
    );
    if (!confirmed) {
      return;
    }

    setActionError(null);
    setIsStarting('analyze');
    try {
      await startQuest('analyze', { model });
    } catch (startError) {
      setActionError(startError instanceof Error ? startError.message : 'Failed to start quest');
    } finally {
      setIsStarting(null);
    }
  };

  const runClearDay = async (dateOverride?: string) => {
    const dateToClear = dateOverride ?? selectedDate;
    if (!dateToClear) {
      setActionError('Select a day first.');
      return;
    }

    const confirmed = window.confirm(
      `Clear analysis for ${formatDisplayDate(dateToClear)}? Conversation mood scores and the day summary will be removed so you can re-analyze.`,
    );
    if (!confirmed) {
      return;
    }

    setActionError(null);
    setIsClearing(true);
    try {
      await clearDay(dateToClear);
      onQuestComplete?.();
    } catch (clearError) {
      setActionError(clearError instanceof Error ? clearError.message : 'Failed to clear day');
    } finally {
      setIsClearing(false);
    }
  };

  useImperativeHandle(ref, () => ({
    analyzeDay: async (date: string) => {
      setAnalyzeDate(date);
      await runQuest('analyze', date);
    },
    clearDay: async (date: string) => {
      setAnalyzeDate(date);
      await runClearDay(date);
    },
  }));

  const isBusy = Boolean(activeQuest && ['queued', 'running'].includes(activeQuest.status));

  return (
    <section className="rounded-xl border border-border-medium bg-surface-secondary p-5">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="mb-1 flex items-center gap-2 text-text-secondary">
            <Swords className="h-4 w-4" aria-hidden="true" />
            <span className="text-sm font-medium">Quest runner</span>
          </div>
          <h2 className="text-lg font-semibold text-text-primary">Run analysis locally</h2>
          <p className="mt-1 max-w-2xl text-sm text-text-secondary">
            Pick a day, then analyze. Use the mood chart or dropdown to choose the day. Only that
            day&apos;s conversations will be sent to the model.
          </p>
        </div>
      </div>

      <div className="mb-4 grid gap-3 md:grid-cols-2">
        <label className="flex flex-col gap-1 text-sm">
          <span className="text-text-secondary">Day to analyze</span>
          {dates.length > 0 ? (
            <select
              value={analyzeDate}
              onChange={(event) => setAnalyzeDate(event.target.value)}
              className="rounded-lg border border-border-medium bg-black px-3 py-2 text-text-primary focus:outline-none focus:ring-2 focus:ring-primary"
            >
              <option value="" disabled>
                Select a day…
              </option>
              {dates.map((date) => (
                <option key={date} value={date}>
                  {formatDisplayDate(date)}
                </option>
              ))}
            </select>
          ) : (
            <input
              type="date"
              value={analyzeDate}
              onChange={(event) => setAnalyzeDate(event.target.value)}
              className="rounded-lg border border-border-medium bg-black px-3 py-2 text-text-primary focus:outline-none focus:ring-2 focus:ring-primary"
            />
          )}
          {dates.length === 0 ? (
            <span className="text-xs text-text-secondary">
              No exported days yet — click Export all first, or type a date.
            </span>
          ) : null}
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span className="text-text-secondary">Model</span>
          <input
            value={model}
            onChange={(event) => setModel(event.target.value)}
            className="rounded-lg border border-border-medium bg-black px-3 py-2 text-text-primary focus:outline-none focus:ring-2 focus:ring-primary"
            placeholder="openai/gpt-4o-mini"
          />
        </label>
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <DashboardButton
          type="button"
          variant="primary"
          disabled={!selectedDate || isBusy || isStarting != null || isClearing}
          onClick={() => void runQuest('full')}
        >
          {isStarting === 'full' ? <DashboardSpinner /> : <Play className="h-4 w-4" />}
          Analyze selected day
        </DashboardButton>
        <DashboardButton
          type="button"
          disabled={isBusy || isStarting != null || isClearing}
          onClick={() => void runQuest('export')}
        >
          {selectedDate ? 'Export this day' : 'Export all'}
        </DashboardButton>
        <DashboardButton
          type="button"
          variant="primary"
          disabled={!selectedDate || isBusy || isStarting != null || isClearing}
          onClick={() => void runQuest('analyze')}
        >
          {isStarting === 'analyze' ? <DashboardSpinner /> : <Play className="h-4 w-4" />}
          Analyze this day
        </DashboardButton>
        <DashboardButton
          type="button"
          disabled={!selectedDate || isBusy || isStarting != null || isClearing}
          onClick={() => void runClearDay()}
        >
          {isClearing ? <DashboardSpinner /> : <Eraser className="h-4 w-4" />}
          Clear selected day
        </DashboardButton>
        <DashboardButton
          type="button"
          disabled={isBusy || isStarting != null || isClearing}
          onClick={() => void runAnalyzeAll()}
        >
          Analyze all remaining
        </DashboardButton>
        {selectedDate ? (
          <span className="self-center text-xs font-medium text-primary">
            Scope: {formatDisplayDate(selectedDate)} only
          </span>
        ) : (
          <span className="self-center text-xs text-text-secondary">Select a day to enable analysis</span>
        )}
        {isBusy ? (
          <DashboardButton type="button" onClick={() => void cancelQuest()}>
            <Square className="h-4 w-4" />
            Cancel
          </DashboardButton>
        ) : null}
      </div>

      {error || actionError ? (
        <div className="mb-4 rounded-lg border border-border-destructive bg-surface-destructive/10 px-3 py-2 text-sm text-text-destructive">
          {actionError || error}
        </div>
      ) : null}

      {activeQuest ? (
        <div className="mb-4 rounded-lg border border-border-medium bg-surface-primary p-4">
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <span className="font-medium text-text-primary">
              {questLabel(activeQuest.type, activeQuest.date)}
            </span>
            <span className={`text-sm capitalize ${statusClass(activeQuest.status)}`}>{activeQuest.status}</span>
            {activeQuest.status === 'running' ? <DashboardSpinner /> : null}
          </div>
          {activeQuest.date ? (
            <p className="mb-2 text-xs font-medium text-primary">
              Date filter: {activeQuest.date}
              {(() => {
                const summary = parseQuestLogSummary(activeQuest.logs);
                return summary.pendingSegments != null ? ` · ${summary.pendingSegments} pending segment(s)` : '';
              })()}
            </p>
          ) : (
            <p className="mb-2 text-xs text-text-warning">
              No date filter — analyzing all remaining segments
            </p>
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

      <div>
        <h3 className="mb-2 text-sm font-medium text-text-primary">Recent quests</h3>
        {isLoading ? (
          <div className="flex items-center gap-2 text-sm text-text-secondary">
            <DashboardSpinner />
            Loading quest history...
          </div>
        ) : (quests ?? []).length === 0 ? (
          <p className="text-sm text-text-secondary">No quests yet. Run a quest to get started.</p>
        ) : (
          <div className="space-y-2">
            {(quests ?? []).slice(0, 8).map((quest) => (
              <div
                key={quest.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border-medium bg-surface-primary px-3 py-2 text-sm"
              >
                <div className="min-w-0">
                  <span className="font-medium text-text-primary">{questLabel(quest.type, quest.date)}</span>
                  <span className="ml-2 text-text-secondary">
                    {new Date(quest.createdAt).toLocaleString()}
                  </span>
                </div>
                <span className={`capitalize ${statusClass(quest.status)}`}>{quest.status}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
});

export default QuestPanel;
