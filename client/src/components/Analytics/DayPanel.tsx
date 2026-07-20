import ConversationRow from './ConversationRow';
import FeelingBadge from './FeelingBadge';
import { DashboardButton } from './ui';
import { categoryBadgeClass, formatDisplayDate } from './utils';
import type { AnalysisDay, ExportMessage } from './types';

type DayPanelProps = {
  day: AnalysisDay;
  onAnalyzeDay?: (date: string) => void;
  onClearDay?: (date: string) => void;
  getMessages?: (date: string, conversationId: string) => ExportMessage[] | null;
  messagesLoading?: boolean;
};

export default function DayPanel({
  day,
  onAnalyzeDay,
  onClearDay,
  getMessages,
  messagesLoading = false,
}: DayPanelProps) {
  const conversations = Array.isArray(day.conversations) ? day.conversations : [];
  const analyzedConversations = conversations.filter((conversation) => conversation.analysis);
  const unanalyzedCount = conversations.length - analyzedConversations.length;

  return (
    <section className="space-y-4">
      <div className="rounded-xl border border-border-medium bg-surface-secondary p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-xl font-semibold text-text-primary">{formatDisplayDate(day.date)}</h2>
            <p className="mt-1 text-sm text-text-secondary">
              {day.conversationCount} conversations · {day.messageCount} messages ·{' '}
              {analyzedConversations.length} analyzed
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {onAnalyzeDay ? (
              <DashboardButton type="button" variant="primary" onClick={() => onAnalyzeDay(day.date)}>
                Analyze this day
              </DashboardButton>
            ) : null}
            {onClearDay ? (
              <DashboardButton type="button" onClick={() => onClearDay(day.date)}>
                Clear analysis
              </DashboardButton>
            ) : null}
            {day.daySummary?.dominant_category ? (
              <span
                className={`rounded-full px-2.5 py-1 text-xs font-medium ${categoryBadgeClass(day.daySummary.dominant_category)}`}
              >
                {day.daySummary.dominant_category}
              </span>
            ) : null}
            {day.daySummary?.feeling != null ? (
              <FeelingBadge value={day.daySummary.feeling} />
            ) : null}
            {day.feelingStats ? (
              <span className="text-xs text-text-secondary">
                avg {day.feelingStats.average >= 0 ? '+' : ''}
                {day.feelingStats.average}
              </span>
            ) : null}
          </div>
        </div>

        {unanalyzedCount > 0 && onAnalyzeDay ? (
          <p className="mt-3 text-sm text-text-secondary">
            {unanalyzedCount} conversation segment(s) on this day still need analysis.
          </p>
        ) : null}

        {day.daySummary?.summary ? (
          <p className="mt-4 text-sm leading-6 text-text-secondary">{day.daySummary.summary}</p>
        ) : null}

        {day.daySummary?.themes && day.daySummary.themes.length > 0 ? (
          <div className="mt-4 flex flex-wrap gap-2">
            {day.daySummary.themes.map((theme) => (
              <span
                key={theme}
                className="rounded-full bg-surface-tertiary px-2.5 py-1 text-xs text-text-secondary"
              >
                {theme}
              </span>
            ))}
          </div>
        ) : null}
      </div>

      <div className="space-y-3">
        {conversations.map((conversation) => (
          <ConversationRow
            key={`${day.date}-${conversation.conversationId}`}
            conversation={conversation}
            messages={getMessages?.(day.date, conversation.conversationId) ?? null}
            messagesLoading={messagesLoading}
          />
        ))}
      </div>
    </section>
  );
}
