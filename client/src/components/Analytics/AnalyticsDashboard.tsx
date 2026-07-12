import { useMemo, useRef, useState, type ChangeEvent } from 'react';
import { BarChart3, RefreshCw, Upload } from 'lucide-react';
import DayPanel from './DayPanel';
import FeelingTimeline from './FeelingTimeline';
import StatCard from './StatCard';
import FeelingBadge from './FeelingBadge';
import QuestPanel, { type QuestPanelHandle } from './QuestPanel';
import { DashboardButton, DashboardSpinner } from './ui';
import { useAnalysisData } from './useAnalysisData';
import { useChatExport } from './useChatExport';
import { formatFeeling, formatTokenCount, formatUsd } from './utils';
import type { ChatAnalysisExport } from './types';

export type AnalyticsDashboardProps = {
  dataUrl?: string;
  initialData?: ChatAnalysisExport;
  standalone?: boolean;
  title?: string;
  enableQuests?: boolean;
};

export default function AnalyticsDashboard({
  dataUrl,
  initialData,
  standalone = false,
  title = 'Chat Analytics',
  enableQuests = false,
}: AnalyticsDashboardProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const questPanelRef = useRef<QuestPanelHandle>(null);
  const { data, isLoading, error, sourceLabel, loadFromFile, reload } = useAnalysisData({
    dataUrl,
    initialData,
  });
  const { getMessages, isLoading: messagesLoading, refresh: refreshChatExport } = useChatExport();

  const sortedDays = useMemo(
    () => (data ? [...data.days].sort((left, right) => right.date.localeCompare(left.date)) : []),
    [data],
  );

  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const activeDate = selectedDate ?? sortedDays[0]?.date ?? null;
  const activeDay = sortedDays.find((day) => day.date === activeDate) ?? null;

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }
    await loadFromFile(file);
    event.target.value = '';
  };

  return (
    <main className="min-h-screen bg-surface-primary text-text-primary">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-8 md:px-6">
        <header className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="mb-2 flex items-center gap-2 text-text-secondary">
              <BarChart3 className="h-5 w-5" aria-hidden="true" />
              <span className="text-sm font-medium">LibreChat Analytics v1</span>
            </div>
            <h1 className="text-3xl font-bold tracking-tight text-text-primary">{title}</h1>
            <p className="mt-2 max-w-2xl text-sm text-text-secondary">
              Mood, topics, and usage insights from exported chat analysis. This preview uses the
              same components planned for the main LibreChat UI.
            </p>
            {sourceLabel ? (
              <p className="mt-2 text-xs text-text-secondary">Source: {sourceLabel}</p>
            ) : null}
          </div>

          {standalone ? (
            <div className="flex flex-wrap items-center gap-2">
              {dataUrl ? (
                <DashboardButton type="button" onClick={() => void reload()}>
                  <RefreshCw className="h-4 w-4" aria-hidden="true" />
                  Reload
                </DashboardButton>
              ) : null}
              <DashboardButton type="button" variant="primary" onClick={() => fileInputRef.current?.click()}>
                <Upload className="h-4 w-4" aria-hidden="true" />
                Load JSON
              </DashboardButton>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json,.json"
                className="hidden"
                onChange={(event) => void handleFileChange(event)}
              />
            </div>
          ) : null}
        </header>

        {enableQuests ? (
          <QuestPanel
            ref={questPanelRef}
            focusDate={activeDate}
            onQuestComplete={() => {
              void reload();
              void refreshChatExport();
            }}
          />
        ) : null}

        {isLoading ? (
          <div className="flex items-center gap-3 rounded-xl border border-border-medium bg-surface-secondary p-6 text-sm text-text-secondary">
            <DashboardSpinner />
            Loading analysis data...
          </div>
        ) : null}

        {error ? (
          <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-700 dark:text-red-300">
            {error}
            {standalone ? (
              <p className="mt-2 text-text-secondary">
                Run <code className="rounded bg-surface-tertiary px-1">npm run analyze-chats-by-day</code>{' '}
                or upload <code className="rounded bg-surface-tertiary px-1">analysis/chat-analysis.json</code>.
              </p>
            ) : null}
          </div>
        ) : null}

        {data ? (
          <>
            <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <StatCard
                label="Analyzed segments"
                value={`${data.stats.analyzedSegments}/${data.stats.conversationSegments}`}
                hint={`${data.stats.daySummaries} day summaries`}
              />
              <StatCard
                label="Overall mood"
                value={formatFeeling(data.feelingStats?.average)}
                hint={
                  data.feelingStats
                    ? `range ${data.feelingStats.min} to ${data.feelingStats.max}`
                    : undefined
                }
              />
              <StatCard
                label="Analysis tokens"
                value={formatTokenCount(data.metaSummary?.usage?.totalTokens)}
                hint={`${formatTokenCount(data.metaSummary?.usage?.promptTokens)} prompt`}
              />
              <StatCard
                label="Analysis cost"
                value={formatUsd(data.metaSummary?.usage?.costUsd)}
                hint={data.metaSummary?.model ? `model ${data.metaSummary.model}` : undefined}
              />
            </section>

            {data.metaSummary?.summary ? (
              <section className="rounded-xl border border-border-medium bg-surface-secondary p-5">
                <div className="mb-3 flex flex-wrap items-center gap-2">
                  <h2 className="text-lg font-semibold text-text-primary">Period overview</h2>
                  {data.metaSummary.summary.feeling != null ? (
                    <FeelingBadge value={data.metaSummary.summary.feeling} />
                  ) : null}
                </div>
                {data.metaSummary.summary.overview ? (
                  <p className="text-sm leading-6 text-text-secondary">
                    {data.metaSummary.summary.overview}
                  </p>
                ) : null}
              </section>
            ) : null}

            <FeelingTimeline
              days={sortedDays}
              selectedDate={activeDate}
              onSelectDate={setSelectedDate}
            />

            {activeDay ? (
              <DayPanel
                day={activeDay}
                getMessages={getMessages}
                messagesLoading={messagesLoading}
                onAnalyzeDay={
                  enableQuests
                    ? (date) => {
                        setSelectedDate(date);
                        void questPanelRef.current?.analyzeDay(date);
                      }
                    : undefined
                }
              />
            ) : null}
          </>
        ) : null}
      </div>
    </main>
  );
}
