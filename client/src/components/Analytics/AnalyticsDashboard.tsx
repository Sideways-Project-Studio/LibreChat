import { useMemo, useRef, useState } from 'react';
import DayPanel from './DayPanel';
import FeelingTimeline from './FeelingTimeline';
import FeelingLineChart from './FeelingLineChart';
import StatCard from './StatCard';
import FeelingBadge from './FeelingBadge';
import QuestPanel, { type QuestPanelHandle } from './QuestPanel';
import { DashboardButton, DashboardSpinner } from './ui';
import { useAnalysisData } from './useAnalysisData';
import { useChatExport } from './useChatExport';
import { useExportDays } from './useExportDays';
import {
  categoryBadgeClass,
  formatDisplayDate,
  formatFeeling,
  formatLocalDate,
  formatTokenCount,
  formatUsd,
} from './utils';
import type { ChatAnalysisExport } from './types';

export type AnalyticsDashboardProps = {
  dataUrl?: string;
  exportDataUrl?: string;
  chatDaysUrl?: string;
  questsApiBase?: string;
  initialData?: ChatAnalysisExport;
  standalone?: boolean;
  enableQuests?: boolean;
  devMode?: boolean;
  timezone?: string;
};

export default function AnalyticsDashboard({
  dataUrl,
  exportDataUrl = '/data/chats-by-day.json',
  chatDaysUrl = '/api/analytics/chat-days',
  questsApiBase = '/api/quests',
  initialData,
  standalone = false,
  enableQuests = false,
  devMode = false,
  timezone = 'Australia/Sydney',
}: AnalyticsDashboardProps) {
  const questPanelRef = useRef<QuestPanelHandle>(null);
  const { data, isLoading, error, reload } = useAnalysisData({
    dataUrl,
    initialData,
  });
  const {
    getMessages,
    isLoading: messagesLoading,
    refresh: refreshChatExport,
  } = useChatExport(exportDataUrl);
  const {
    dates: chatDates,
    isLoading: chatDaysLoading,
    refresh: refreshChatDays,
  } = useExportDays(enableQuests ? chatDaysUrl : undefined);

  const sortedDays = useMemo(
    () =>
      data?.days
        ? [...data.days].sort((left, right) => right.date.localeCompare(left.date))
        : [],
    [data],
  );

  const analysisDates = useMemo(() => sortedDays.map((day) => day.date), [sortedDays]);
  const availableDates = useMemo(() => {
    const dates = new Set([...chatDates, ...analysisDates]);
    return [...dates].sort((left, right) => right.localeCompare(left));
  }, [analysisDates, chatDates]);

  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const activeDate = selectedDate ?? availableDates[0] ?? analysisDates[0] ?? null;
  const activeDay = sortedDays.find((day) => day.date === activeDate) ?? null;
  const hasAnalysis = sortedDays.length > 0;
  const today = formatLocalDate(timezone);

  const refreshAll = () => {
    void reload();
    void refreshChatExport();
    void refreshChatDays();
  };

  const selectDate = (date: string) => {
    setSelectedDate(date);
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
        {enableQuests ? (
          <QuestPanel
            ref={questPanelRef}
            questsApiBase={questsApiBase}
            defaultTimezone={timezone}
            onQuestComplete={refreshAll}
            showHistory={devMode}
          />
        ) : null}

        {enableQuests ? (
          <section className="rounded-xl border border-border-medium bg-surface-secondary p-4">
            {chatDaysLoading && availableDates.length === 0 ? (
              <div className="flex items-center gap-2 text-sm text-text-secondary">
                <DashboardSpinner />
                Checking chat history...
              </div>
            ) : availableDates.length > 0 ? (
              <div className="flex flex-wrap items-end gap-2">
                <label className="flex min-w-[12rem] flex-col gap-1 text-sm">
                  <span className="text-text-secondary">Day</span>
                  <select
                    value={activeDate ?? ''}
                    onChange={(event) => selectDate(event.target.value)}
                    className="rounded-lg border border-border-medium bg-surface-primary px-3 py-2 text-text-primary focus:outline-none focus:ring-2 focus:ring-primary"
                  >
                    {availableDates.map((date) => (
                      <option key={date} value={date}>
                        {formatDisplayDate(date)}
                        {date === today ? ' · today' : ''}
                        {analysisDates.includes(date) ? '' : ' · not analyzed'}
                      </option>
                    ))}
                  </select>
                </label>
                <DashboardButton
                  type="button"
                  variant="primary"
                  onClick={() => {
                    void questPanelRef.current?.analyzeToday(timezone);
                  }}
                >
                  Analyze today
                </DashboardButton>
                <DashboardButton
                  type="button"
                  disabled={!activeDate}
                  onClick={() => {
                    if (!activeDate) {
                      return;
                    }
                    void questPanelRef.current?.analyzeDay(activeDate);
                  }}
                >
                  Analyze this day
                </DashboardButton>
                {devMode && activeDay ? (
                  <DashboardButton
                    type="button"
                    disabled={!activeDate}
                    onClick={() => {
                      if (!activeDate) {
                        return;
                      }
                      void questPanelRef.current?.clearDay(activeDate);
                    }}
                  >
                    Clear analysis
                  </DashboardButton>
                ) : null}
                {devMode ? (
                  <DashboardButton type="button" onClick={() => void refreshChatDays()}>
                    Refresh days
                  </DashboardButton>
                ) : null}
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-3">
                <p className="text-sm text-text-secondary">
                  No chat history found for your account yet.
                </p>
                <DashboardButton
                  type="button"
                  variant="primary"
                  onClick={() => {
                    void questPanelRef.current?.analyzeToday(timezone);
                  }}
                >
                  Analyze today
                </DashboardButton>
                {devMode ? (
                  <DashboardButton type="button" onClick={() => void refreshChatDays()}>
                    Refresh days
                  </DashboardButton>
                ) : null}
              </div>
            )}
          </section>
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
          </div>
        ) : null}

        {!isLoading && !error && !hasAnalysis && availableDates.length === 0 ? (
          <div className="rounded-xl border border-border-medium bg-surface-secondary p-4 text-sm text-text-secondary">
            No analysis yet. Once you have chats, click Analyze today.
          </div>
        ) : null}

        {hasAnalysis ? (
          <>
            {devMode ? (
              <section className="grid gap-3 sm:grid-cols-2">
                <StatCard
                  label="Analyzed segments"
                  value={`${data?.stats?.analyzedSegments ?? 0}/${data?.stats?.conversationSegments ?? 0}`}
                  hint={`${data?.stats?.daySummaries ?? 0} day summaries`}
                />
                <StatCard
                  label="Overall mood"
                  value={formatFeeling(data?.feelingStats?.average)}
                  hint={
                    data?.feelingStats
                      ? `range ${data.feelingStats.min} to ${data.feelingStats.max}`
                      : undefined
                  }
                />
                <StatCard
                  label="Analysis tokens"
                  value={formatTokenCount(data?.metaSummary?.usage?.totalTokens)}
                  hint={`${formatTokenCount(data?.metaSummary?.usage?.promptTokens)} prompt`}
                />
                <StatCard
                  label="Analysis cost"
                  value={formatUsd(data?.metaSummary?.usage?.costUsd)}
                  hint={data?.metaSummary?.model ? `model ${data.metaSummary.model}` : undefined}
                />
              </section>
            ) : null}

            {data?.metaSummary?.summary ? (
              <section className="rounded-xl border border-border-medium bg-surface-secondary p-4">
                <div className="mb-3 flex flex-wrap items-center gap-2">
                  <h2 className="text-base font-semibold text-text-primary">Period overview</h2>
                  {data.metaSummary.summary.feeling != null ? (
                    <FeelingBadge value={data.metaSummary.summary.feeling} />
                  ) : null}
                  {data.metaSummary.summary.dominant_categories?.map((category) => (
                    <span
                      key={category}
                      className={`rounded-full px-2.5 py-1 text-xs font-medium ${categoryBadgeClass(category)}`}
                    >
                      {category}
                    </span>
                  ))}
                </div>
                {data.metaSummary.summary.overview ? (
                  <p className="text-sm leading-6 text-text-secondary">
                    {data.metaSummary.summary.overview}
                  </p>
                ) : null}
              </section>
            ) : null}

            <FeelingLineChart days={sortedDays} onSelectDate={selectDate} />

            <FeelingTimeline
              days={sortedDays}
              selectedDate={activeDate}
              onSelectDate={selectDate}
            />

            {activeDay ? (
              <DayPanel
                day={activeDay}
                getMessages={getMessages}
                messagesLoading={messagesLoading}
              />
            ) : activeDate ? (
              <div className="rounded-xl border border-border-medium bg-surface-secondary p-4 text-sm text-text-secondary">
                {formatDisplayDate(activeDate)} has exported chats but no analysis yet. Click{' '}
                <span className="font-medium text-text-primary">Analyze this day</span> above.
              </div>
            ) : null}
          </>
        ) : null}
      </div>
    </main>
  );
}
