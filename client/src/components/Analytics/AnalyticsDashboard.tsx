import { useMemo, useRef, useState, type ChangeEvent } from 'react';
import { BarChart3, RefreshCw, Upload } from 'lucide-react';
import DayPanel from './DayPanel';
import FeelingTimeline from './FeelingTimeline';
import FeelingLineChart from './FeelingLineChart';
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
  exportDataUrl?: string;
  questsApiBase?: string;
  initialData?: ChatAnalysisExport;
  standalone?: boolean;
  title?: string;
  enableQuests?: boolean;
};

export default function AnalyticsDashboard({
  dataUrl,
  exportDataUrl = '/data/chats-by-day.json',
  questsApiBase = '/api/quests',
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
  const {
    getMessages,
    isLoading: messagesLoading,
    refresh: refreshChatExport,
  } = useChatExport(exportDataUrl);

  const sortedDays = useMemo(
    () =>
      data?.days
        ? [...data.days].sort((left, right) => right.date.localeCompare(left.date))
        : [],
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
    <main
      className={
        standalone
          ? 'min-h-full bg-surface-primary text-text-primary'
          : 'bg-transparent text-text-primary'
      }
    >
      <div
        className={
          standalone
            ? 'mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-8 md:px-6'
            : 'flex w-full flex-col gap-4'
        }
      >
        <header className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="mb-1 flex items-center gap-2 text-text-secondary">
              <BarChart3 className="h-4 w-4" aria-hidden="true" />
              <span className="text-sm font-medium">
                {standalone ? 'LibreChat Analytics v1' : title}
              </span>
            </div>
            {standalone ? (
              <>
                <h1 className="text-3xl font-bold tracking-tight text-text-primary">{title}</h1>
                <p className="mt-2 max-w-2xl text-sm text-text-secondary">
                  Mood, topics, and usage insights from exported chat analysis.
                </p>
              </>
            ) : (
              <p className="text-sm text-text-secondary">
                Mood, topics, and usage from your chat analysis.
              </p>
            )}
            {sourceLabel ? (
              <p className="mt-2 text-xs text-text-secondary">Source: {sourceLabel}</p>
            ) : null}
          </div>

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
        </header>

        {enableQuests ? (
          <QuestPanel
            ref={questPanelRef}
            focusDate={activeDate}
            exportDataUrl={exportDataUrl}
            questsApiBase={questsApiBase}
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
          <div className="rounded-xl border border-border-destructive bg-surface-destructive/10 p-4 text-sm text-text-destructive">
            {error}
            <p className="mt-2 text-text-secondary">
              Click <span className="font-medium text-text-primary">Export all</span> in the quest
              runner, then analyze a day.
            </p>
          </div>
        ) : null}

        {!isLoading && !error && (!data || (data.days?.length ?? 0) === 0) ? (
          <div className="rounded-xl border border-border-medium bg-surface-secondary p-4 text-sm text-text-secondary">
            No analysis for your account yet. Click{' '}
            <span className="font-medium text-text-primary">Export all</span>, then pick a day and
            analyze.
          </div>
        ) : null}

        {data && (data.days?.length ?? 0) > 0 ? (
          <>
            <section className="grid gap-3 sm:grid-cols-2">
              <StatCard
                label="Analyzed segments"
                value={`${data.stats?.analyzedSegments ?? 0}/${data.stats?.conversationSegments ?? 0}`}
                hint={`${data.stats?.daySummaries ?? 0} day summaries`}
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
              <section className="rounded-xl border border-border-medium bg-surface-secondary p-4">
                <div className="mb-3 flex flex-wrap items-center gap-2">
                  <h2 className="text-base font-semibold text-text-primary">Period overview</h2>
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

            <FeelingLineChart days={sortedDays} onSelectDate={setSelectedDate} />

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
                onClearDay={
                  enableQuests
                    ? (date) => {
                        setSelectedDate(date);
                        void questPanelRef.current?.clearDay(date);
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
