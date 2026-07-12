import { useMemo, useState } from 'react';
import {
  feelingHeightPercent,
  formatDisplayDate,
  formatDisplayDateTime,
} from './utils';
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
  timeMs: number;
};

const Y_TICKS = [-2, -1, 0, 1, 2] as const;
const CHART_WIDTH = 720;
const CHART_HEIGHT = 240;
const PAD = { top: 16, right: 16, bottom: 48, left: 36 };
const MIN_SPAN_MS = 60 * 60 * 1000;

function buildPoints(days: AnalysisDay[]): FeelingPoint[] {
  const points: FeelingPoint[] = [];

  for (const day of days ?? []) {
    for (const conversation of day.conversations ?? []) {
      const feeling = conversation.analysis?.feeling;
      if (feeling == null || Number.isNaN(feeling)) {
        continue;
      }

      const at =
        conversation.firstMessageAt ||
        conversation.lastMessageAt ||
        `${day.date}T12:00:00`;
      const timeMs = new Date(at).getTime();
      if (Number.isNaN(timeMs)) {
        continue;
      }

      points.push({
        id: `${day.date}:${conversation.conversationId}`,
        date: day.date,
        title: conversation.title,
        feeling,
        at,
        timeMs,
      });
    }
  }

  return points.sort((left, right) => left.timeMs - right.timeMs || left.id.localeCompare(right.id));
}

function xForTime(timeMs: number, minMs: number, maxMs: number): number {
  const plotWidth = CHART_WIDTH - PAD.left - PAD.right;
  if (maxMs <= minMs) {
    return PAD.left + plotWidth / 2;
  }
  return PAD.left + ((timeMs - minMs) / (maxMs - minMs)) * plotWidth;
}

function yForFeeling(feeling: number): number {
  const plotHeight = CHART_HEIGHT - PAD.top - PAD.bottom;
  return PAD.top + plotHeight * (1 - feelingHeightPercent(feeling) / 100);
}

function buildTimeTicks(minMs: number, maxMs: number, points: FeelingPoint[]): number[] {
  const span = Math.max(maxMs - minMs, MIN_SPAN_MS);
  const dayMs = 24 * 60 * 60 * 1000;
  const uniqueDays = new Set(points.map((point) => point.date));

  if (uniqueDays.size > 1 && span >= dayMs) {
    const ticks: number[] = [];
    const start = new Date(minMs);
    start.setHours(0, 0, 0, 0);
    for (let cursor = start.getTime(); cursor <= maxMs + dayMs; cursor += dayMs) {
      if (cursor >= minMs - dayMs / 4 && cursor <= maxMs + dayMs / 4) {
        ticks.push(cursor);
      }
    }
    if (ticks.length >= 2) {
      return ticks;
    }
  }

  const targetCount = Math.min(6, Math.max(points.length, 2));
  const step = span / (targetCount - 1);
  return Array.from({ length: targetCount }, (_, index) => minMs + index * step);
}

function formatAxisTick(timeMs: number, multiDay: boolean): string {
  const date = new Date(timeMs);
  if (multiDay) {
    return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  }
  return date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
}

export default function FeelingLineChart({ days, onSelectDate }: FeelingLineChartProps) {
  const [hoverId, setHoverId] = useState<string | null>(null);
  const points = useMemo(() => buildPoints(days), [days]);

  const { minMs, maxMs, multiDay, timeTicks } = useMemo(() => {
    if (points.length === 0) {
      return { minMs: 0, maxMs: 0, multiDay: false, timeTicks: [] as number[] };
    }

    const rawMin = points[0].timeMs;
    const rawMax = points[points.length - 1].timeMs;
    const span = Math.max(rawMax - rawMin, MIN_SPAN_MS);
    const pad = span * 0.04;
    const nextMin = rawMin - pad;
    const nextMax = rawMin + span + pad;
    const nextMultiDay = new Set(points.map((point) => point.date)).size > 1;

    return {
      minMs: nextMin,
      maxMs: nextMax,
      multiDay: nextMultiDay,
      timeTicks: buildTimeTicks(nextMin, nextMax, points),
    };
  }, [points]);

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
      return `${command} ${xForTime(point.timeMs, minMs, maxMs)} ${yForFeeling(point.feeling)}`;
    })
    .join(' ');

  const zeroY = yForFeeling(0);
  const hovered = points.find((point) => point.id === hoverId) ?? null;

  return (
    <section className="rounded-xl border border-border-medium bg-surface-secondary p-5">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-text-primary">Mood by conversation</h2>
          <p className="text-sm text-text-secondary">
            Each emotional chat plotted by timestamp (−2 to +2). Factual chats with no mood are
            skipped.
          </p>
        </div>
        <span className="text-xs text-text-secondary">{points.length} conversations</span>
      </div>

      <div className="w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`}
          className="h-60 w-full min-w-[28rem]"
          role="img"
          aria-label="Feeling score line chart for conversations over time"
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

          {points.map((point) => {
            const x = xForTime(point.timeMs, minMs, maxMs);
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
                    {formatDisplayDateTime(point.at)}
                  </title>
                </circle>
              </g>
            );
          })}

          {timeTicks.map((tickMs) => (
            <text
              key={`tick-${tickMs}`}
              x={xForTime(tickMs, minMs, maxMs)}
              y={CHART_HEIGHT - 18}
              textAnchor="middle"
              className="fill-text-secondary text-[9px]"
            >
              {formatAxisTick(tickMs, multiDay)}
            </text>
          ))}

          {!multiDay && points.length > 0 ? (
            <text
              x={(PAD.left + CHART_WIDTH - PAD.right) / 2}
              y={CHART_HEIGHT - 4}
              textAnchor="middle"
              className="fill-text-secondary text-[9px]"
            >
              {formatDisplayDate(points[0].date)}
            </text>
          ) : null}
        </svg>
      </div>

      {hovered ? (
        <p className="mt-2 text-sm text-text-secondary">
          <span className="font-medium text-text-primary">{hovered.title}</span>
          {' · '}
          {hovered.feeling > 0 ? `+${hovered.feeling}` : hovered.feeling}
          {' · '}
          {formatDisplayDateTime(hovered.at)}
        </p>
      ) : (
        <p className="mt-2 text-sm text-text-secondary">
          Hover a point for title and timestamp. Click to select that day.
        </p>
      )}
    </section>
  );
}
