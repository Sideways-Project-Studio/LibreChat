import { useMemo, useState } from 'react';
import { feelingHeightPercent, formatDisplayDate } from './utils';
import type { AnalysisDay, FeelingScore } from './types';

type FeelingLineChartProps = {
  days: AnalysisDay[];
  onSelectDate?: (date: string) => void;
};

type FeelingPoint = {
  id: string;
  date: string;
  title: string;
  feeling: FeelingScore | number;
  at: string;
};

const Y_TICKS = [-2, -1, 0, 1, 2] as const;
const CHART_WIDTH = 720;
const CHART_HEIGHT = 220;
const PAD = { top: 16, right: 16, bottom: 36, left: 36 };

function buildPoints(days: AnalysisDay[]): FeelingPoint[] {
  const points: FeelingPoint[] = [];

  for (const day of days ?? []) {
    for (const conversation of day.conversations ?? []) {
      const feeling = conversation.analysis?.feeling;
      if (feeling == null || Number.isNaN(feeling)) {
        continue;
      }

      points.push({
        id: `${day.date}:${conversation.conversationId}`,
        date: day.date,
        title: conversation.title,
        feeling,
        at: conversation.lastMessageAt || conversation.firstMessageAt || `${day.date}T12:00:00`,
      });
    }
  }

  return points.sort((left, right) => left.at.localeCompare(right.at));
}

function xForIndex(index: number, count: number): number {
  if (count <= 1) {
    return PAD.left + (CHART_WIDTH - PAD.left - PAD.right) / 2;
  }
  const plotWidth = CHART_WIDTH - PAD.left - PAD.right;
  return PAD.left + (index / (count - 1)) * plotWidth;
}

function yForFeeling(feeling: number): number {
  const plotHeight = CHART_HEIGHT - PAD.top - PAD.bottom;
  return PAD.top + plotHeight * (1 - feelingHeightPercent(feeling) / 100);
}

export default function FeelingLineChart({ days, onSelectDate }: FeelingLineChartProps) {
  const [hoverId, setHoverId] = useState<string | null>(null);
  const points = useMemo(() => buildPoints(days), [days]);

  if (points.length === 0) {
    return (
      <div className="rounded-xl border border-border-medium bg-surface-secondary p-6 text-sm text-text-secondary">
        No conversation feeling scores yet. Run the analyzer to populate the line chart.
      </div>
    );
  }

  const linePath = points
    .map((point, index) => {
      const command = index === 0 ? 'M' : 'L';
      return `${command} ${xForIndex(index, points.length)} ${yForFeeling(point.feeling)}`;
    })
    .join(' ');

  const zeroY = yForFeeling(0);
  const hovered = points.find((point) => point.id === hoverId) ?? null;
  const dateTicks = points.filter((_, index) => {
    if (points.length <= 8) {
      return true;
    }
    const step = Math.ceil(points.length / 6);
    return index % step === 0 || index === points.length - 1;
  });

  return (
    <section className="rounded-xl border border-border-medium bg-surface-secondary p-5">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-text-primary">Mood by conversation</h2>
          <p className="text-sm text-text-secondary">
            Feeling line across all analyzed chats (−2 to +2)
          </p>
        </div>
        <span className="text-xs text-text-secondary">{points.length} conversations</span>
      </div>

      <div className="w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`}
          className="h-56 w-full min-w-[28rem]"
          role="img"
          aria-label="Feeling score line chart for all conversations"
        >
          {Y_TICKS.map((tick) => {
            const y = yForFeeling(tick);
            return (
              <g key={tick}>
                <line
                  x1={PAD.left}
                  x2={CHART_WIDTH - PAD.right}
                  y1={y}
                  y2={y}
                  className="stroke-border-medium"
                  strokeWidth={tick === 0 ? 1.5 : 1}
                  strokeDasharray={tick === 0 ? undefined : '4 4'}
                />
                <text
                  x={PAD.left - 8}
                  y={y + 3}
                  textAnchor="end"
                  className="fill-text-secondary text-[10px]"
                >
                  {tick > 0 ? `+${tick}` : tick}
                </text>
              </g>
            );
          })}

          <line
            x1={PAD.left}
            x2={CHART_WIDTH - PAD.right}
            y1={zeroY}
            y2={zeroY}
            className="stroke-text-secondary/40"
            strokeWidth={1}
          />

          <path d={linePath} fill="none" className="stroke-primary" strokeWidth={2.5} />

          {points.map((point, index) => {
            const x = xForIndex(index, points.length);
            const y = yForFeeling(point.feeling);
            const isHovered = hoverId === point.id;
            return (
              <g key={point.id}>
                <circle
                  cx={x}
                  cy={y}
                  r={isHovered ? 5.5 : 3.5}
                  className="fill-primary stroke-surface-secondary"
                  strokeWidth={2}
                />
                <circle
                  cx={x}
                  cy={y}
                  r={12}
                  className="fill-transparent"
                  onMouseEnter={() => setHoverId(point.id)}
                  onMouseLeave={() => setHoverId(null)}
                  onClick={() => onSelectDate?.(point.date)}
                  style={{ cursor: onSelectDate ? 'pointer' : 'default' }}
                >
                  <title>
                    {point.title} · {point.feeling > 0 ? `+${point.feeling}` : point.feeling} ·{' '}
                    {point.date}
                  </title>
                </circle>
              </g>
            );
          })}

          {dateTicks.map((point) => {
            const index = points.findIndex((item) => item.id === point.id);
            return (
              <text
                key={`tick-${point.id}`}
                x={xForIndex(index, points.length)}
                y={CHART_HEIGHT - 10}
                textAnchor="middle"
                className="fill-text-secondary text-[9px]"
              >
                {point.date.slice(5)}
              </text>
            );
          })}
        </svg>
      </div>

      {hovered ? (
        <p className="mt-2 text-sm text-text-secondary">
          <span className="font-medium text-text-primary">{hovered.title}</span>
          {' · '}
          {hovered.feeling > 0 ? `+${hovered.feeling}` : hovered.feeling}
          {' · '}
          {formatDisplayDate(hovered.date)}
        </p>
      ) : (
        <p className="mt-2 text-sm text-text-secondary">
          Hover a point for the conversation title. Click to select that day.
        </p>
      )}
    </section>
  );
}
