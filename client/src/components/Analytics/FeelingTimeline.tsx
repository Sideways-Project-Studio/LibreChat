import FeelingBadge from './FeelingBadge';
import { feelingBarClass, feelingHeightPercent, formatDisplayDate } from './utils';
import type { AnalysisDay } from './types';

type FeelingTimelineProps = {
  days: AnalysisDay[];
  selectedDate: string | null;
  onSelectDate: (date: string) => void;
};

function dayHasAnalysis(day: AnalysisDay): boolean {
  if (day.feelingStats || day.daySummary != null) {
    return true;
  }
  return (day.conversations ?? []).some((conversation) => conversation.analysis != null);
}

function dayMoodValue(day: AnalysisDay): number {
  if (typeof day.daySummary?.feeling === 'number') {
    return day.daySummary.feeling;
  }
  if (day.feelingStats?.average != null) {
    return day.feelingStats.average;
  }
  return 0;
}

export default function FeelingTimeline({
  days,
  selectedDate,
  onSelectDate,
}: FeelingTimelineProps) {
  const chartDays = [...(days ?? [])]
    .filter(dayHasAnalysis)
    .sort((left, right) => left.date.localeCompare(right.date));

  if (chartDays.length === 0) {
    return (
      <div className="rounded-xl border border-border-medium bg-surface-secondary p-6 text-sm text-text-secondary">
        No analyzed days yet. Run the analyzer to populate mood data.
      </div>
    );
  }

  return (
    <section className="rounded-xl border border-border-medium bg-surface-secondary p-5">
      <div className="mb-4 flex items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-text-primary">Mood by day</h2>
          <p className="text-sm text-text-secondary">
            Feeling scale from −2 to +2. Days with no emotion score show as neutral (0).
          </p>
        </div>
      </div>

      <div className="flex h-48 items-end gap-2 overflow-x-auto pb-2">
        {chartDays.map((day) => {
          const feelingValue = dayMoodValue(day);
          const isSelected = selectedDate === day.date;
          const isNeutralFallback =
            typeof day.daySummary?.feeling !== 'number' && day.feelingStats == null;

          return (
            <button
              key={day.date}
              type="button"
              onClick={() => onSelectDate(day.date)}
              className={`flex min-w-[4.5rem] flex-1 flex-col items-center gap-2 rounded-lg px-1 py-2 transition-colors ${
                isSelected ? 'bg-surface-hover' : 'hover:bg-surface-hover/70'
              }`}
              aria-pressed={isSelected}
            >
              <div className="flex h-32 w-full items-end justify-center">
                <div
                  className={`w-8 rounded-t-md transition-all ${feelingBarClass(feelingValue)} ${
                    isNeutralFallback ? 'opacity-60' : ''
                  }`}
                  style={{ height: `${Math.max(feelingHeightPercent(feelingValue), 8)}%` }}
                  title={
                    isNeutralFallback
                      ? '0 · neutral (no emotion scored)'
                      : String(feelingValue)
                  }
                />
              </div>
              <span className="text-[11px] font-medium text-text-secondary">
                {day.date.slice(5)}
              </span>
              <FeelingBadge value={feelingValue} />
            </button>
          );
        })}
      </div>

      {selectedDate ? (
        <p className="mt-3 text-sm text-text-secondary">
          Selected: {formatDisplayDate(selectedDate)}
        </p>
      ) : null}
    </section>
  );
}
