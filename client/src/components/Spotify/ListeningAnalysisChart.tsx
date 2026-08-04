import { useMemo, useState } from 'react';
import type { SpotifyListen } from 'librechat-data-provider';
import { useLocalize } from '~/hooks';

type VibeLabel = NonNullable<NonNullable<SpotifyListen['vibe']>['summary']>['label'];

type AnalysisPoint = {
  id: string;
  listen: SpotifyListen;
  timeMs: number;
  tempo: number;
  energy: number;
  positivity: number;
  vibe?: VibeLabel;
};

type AnalysisSummary = {
  listenCount: number;
  metricCount: number;
  averageTempo: number | null;
  averageEnergy: number | null;
  dominantVibe: VibeLabel | null;
  minimumTempo: number | null;
  maximumTempo: number | null;
};

type ListeningAnalysisChartProps = {
  listens: SpotifyListen[];
  start: string;
  end: string;
  limited: boolean;
};

const CHART_WIDTH = 760;
const STRIP_HEIGHT = 112;
const CHART_HEIGHT = STRIP_HEIGHT * 3 + 42;
const PAD = { top: 12, right: 18, bottom: 34, left: 58 };
const VIBE_LABELS: VibeLabel[] = ['happy', 'calm', 'intense', 'melancholic'];

function buildAnalysis(listens: SpotifyListen[]): {
  points: AnalysisPoint[];
  summary: AnalysisSummary;
} {
  const points: AnalysisPoint[] = [];
  const vibeCounts = new Map<VibeLabel, number>();
  let tempoTotal = 0;
  let energyTotal = 0;
  let minimumTempo = Number.POSITIVE_INFINITY;
  let maximumTempo = Number.NEGATIVE_INFINITY;

  for (const listen of listens) {
    const metrics = listen.vibe?.metrics;
    const timeMs = new Date(listen.playedAt).getTime();
    if (!metrics || Number.isNaN(timeMs)) {
      continue;
    }
    const vibe = listen.vibe?.summary?.label;
    if (vibe) {
      vibeCounts.set(vibe, (vibeCounts.get(vibe) ?? 0) + 1);
    }
    tempoTotal += metrics.tempo;
    energyTotal += metrics.energy;
    minimumTempo = Math.min(minimumTempo, metrics.tempo);
    maximumTempo = Math.max(maximumTempo, metrics.tempo);
    points.push({
      id: listen._id,
      listen,
      timeMs,
      tempo: metrics.tempo,
      energy: metrics.energy,
      positivity: metrics.valence,
      vibe,
    });
  }

  const dominantVibe =
    VIBE_LABELS.reduce<{ label: VibeLabel | null; count: number }>(
      (current, label) => {
        const count = vibeCounts.get(label) ?? 0;
        return count > current.count ? { label, count } : current;
      },
      { label: null, count: 0 },
    ).label ?? null;

  return {
    points,
    summary: {
      listenCount: listens.length,
      metricCount: points.length,
      averageTempo: points.length > 0 ? tempoTotal / points.length : null,
      averageEnergy: points.length > 0 ? energyTotal / points.length : null,
      dominantVibe,
      minimumTempo: points.length > 0 ? minimumTempo : null,
      maximumTempo: points.length > 0 ? maximumTempo : null,
    },
  };
}

function vibeClass(vibe?: VibeLabel): string {
  if (vibe === 'happy') {
    return 'fill-amber-400';
  }
  if (vibe === 'calm') {
    return 'fill-sky-400';
  }
  if (vibe === 'intense') {
    return 'fill-rose-500';
  }
  if (vibe === 'melancholic') {
    return 'fill-indigo-400';
  }
  return 'fill-text-secondary';
}

function xForTime(timeMs: number, startMs: number, endMs: number): number {
  const plotWidth = CHART_WIDTH - PAD.left - PAD.right;
  return PAD.left + ((timeMs - startMs) / (endMs - startMs)) * plotWidth;
}

function yForValue(value: number, min: number, max: number, stripIndex: number): number {
  const plotTop = PAD.top + stripIndex * STRIP_HEIGHT;
  const plotHeight = STRIP_HEIGHT - 28;
  if (max <= min) {
    return plotTop + plotHeight / 2;
  }
  return plotTop + (1 - (value - min) / (max - min)) * plotHeight;
}

function pathFor(
  points: AnalysisPoint[],
  value: (point: AnalysisPoint) => number,
  min: number,
  max: number,
  stripIndex: number,
  startMs: number,
  endMs: number,
): string {
  return points
    .map((point, index) => {
      const command = index === 0 ? 'M' : 'L';
      return `${command} ${xForTime(point.timeMs, startMs, endMs)} ${yForValue(
        value(point),
        min,
        max,
        stripIndex,
      )}`;
    })
    .join(' ');
}

function formatVibe(
  vibe: VibeLabel | null | undefined,
  localize: ReturnType<typeof useLocalize>,
): string {
  if (vibe === 'happy') {
    return localize('com_spotify_vibe_happy');
  }
  if (vibe === 'calm') {
    return localize('com_spotify_vibe_calm');
  }
  if (vibe === 'intense') {
    return localize('com_spotify_vibe_intense');
  }
  if (vibe === 'melancholic') {
    return localize('com_spotify_vibe_melancholic');
  }
  return localize('com_spotify_analysis_unavailable');
}

export default function ListeningAnalysisChart({
  listens,
  start,
  end,
  limited,
}: ListeningAnalysisChartProps) {
  const localize = useLocalize();
  const [activeId, setActiveId] = useState<string | null>(null);
  const { points, summary } = useMemo(() => buildAnalysis(listens), [listens]);
  const startMs = new Date(start).getTime();
  const endMs = new Date(end).getTime();
  const tempoMin =
    summary.minimumTempo == null ? 0 : Math.floor(summary.minimumTempo / 10) * 10 - 10;
  const tempoMax =
    summary.maximumTempo == null ? 200 : Math.ceil(summary.maximumTempo / 10) * 10 + 10;
  const active = points.find((point) => point.id === activeId) ?? null;
  const timeTicks = Array.from(
    { length: 7 },
    (_, index) => startMs + ((endMs - startMs) * index) / 6,
  );
  const strips = [
    {
      key: 'tempo',
      label: localize('com_spotify_chart_tempo'),
      min: tempoMin,
      max: tempoMax,
      value: (point: AnalysisPoint) => point.tempo,
      className: 'stroke-green-500',
    },
    {
      key: 'energy',
      label: localize('com_spotify_chart_energy'),
      min: 0,
      max: 1,
      value: (point: AnalysisPoint) => point.energy,
      className: 'stroke-orange-500',
    },
    {
      key: 'positivity',
      label: localize('com_spotify_chart_positivity'),
      min: 0,
      max: 1,
      value: (point: AnalysisPoint) => point.positivity,
      className: 'stroke-purple-500',
    },
  ] as const;

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <SummaryCard
          label={localize('com_spotify_analysis_listens')}
          value={String(summary.listenCount)}
        />
        <SummaryCard
          label={localize('com_spotify_analysis_average_bpm')}
          value={
            summary.averageTempo == null
              ? localize('com_spotify_analysis_unavailable')
              : String(Math.round(summary.averageTempo))
          }
        />
        <SummaryCard
          label={localize('com_spotify_analysis_average_energy')}
          value={
            summary.averageEnergy == null
              ? localize('com_spotify_analysis_unavailable')
              : `${Math.round(summary.averageEnergy * 100)}%`
          }
        />
        <SummaryCard
          label={localize('com_spotify_analysis_dominant_vibe')}
          value={formatVibe(summary.dominantVibe, localize)}
        />
      </div>

      {points.length === 0 ? (
        <p className="rounded-xl border border-border-medium bg-surface-secondary p-5 text-sm text-text-secondary">
          {localize('com_spotify_analysis_no_metrics')}
        </p>
      ) : (
        <div className="rounded-xl border border-border-medium bg-surface-secondary p-4">
          <div className="w-full overflow-x-auto">
            <svg
              viewBox={`0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`}
              className="h-auto w-full min-w-[36rem]"
              role="group"
              aria-label={localize('com_spotify_analysis_chart_label')}
            >
              {strips.map((strip, stripIndex) => {
                const top = PAD.top + stripIndex * STRIP_HEIGHT;
                const bottom = top + STRIP_HEIGHT - 28;
                return (
                  <g key={strip.key}>
                    <text
                      x={PAD.left - 10}
                      y={top + 10}
                      textAnchor="end"
                      className="fill-text-primary text-[10px] font-medium"
                    >
                      {strip.label}
                    </text>
                    <text
                      x={PAD.left - 10}
                      y={top + 24}
                      textAnchor="end"
                      className="fill-text-secondary text-[8px]"
                    >
                      {strip.key === 'tempo' ? Math.round(strip.max) : '100%'}
                    </text>
                    <text
                      x={PAD.left - 10}
                      y={bottom}
                      textAnchor="end"
                      className="fill-text-secondary text-[8px]"
                    >
                      {strip.key === 'tempo' ? Math.round(strip.min) : '0%'}
                    </text>
                    <line
                      x1={PAD.left}
                      x2={CHART_WIDTH - PAD.right}
                      y1={top}
                      y2={top}
                      className="stroke-border-medium"
                      strokeDasharray="4 4"
                    />
                    <line
                      x1={PAD.left}
                      x2={CHART_WIDTH - PAD.right}
                      y1={bottom}
                      y2={bottom}
                      className="stroke-border-medium"
                    />
                    <path
                      d={pathFor(
                        points,
                        strip.value,
                        strip.min,
                        strip.max,
                        stripIndex,
                        startMs,
                        endMs,
                      )}
                      fill="none"
                      className={strip.className}
                      strokeWidth={2}
                    />
                    {points.map((point) => {
                      const x = xForTime(point.timeMs, startMs, endMs);
                      const y = yForValue(strip.value(point), strip.min, strip.max, stripIndex);
                      const isActive = point.id === activeId;
                      const artist = point.listen.artists.map((item) => item.name).join(', ');
                      return (
                        <circle
                          key={`${strip.key}-${point.id}`}
                          cx={x}
                          cy={y}
                          r={isActive ? 5 : 3.5}
                          tabIndex={0}
                          role="img"
                          aria-label={`${point.listen.trackName}, ${artist}, ${new Date(
                            point.listen.playedAt,
                          ).toLocaleTimeString()}`}
                          className={`${vibeClass(point.vibe)} stroke-surface-secondary outline-none focus:stroke-text-primary`}
                          strokeWidth={2}
                          onMouseEnter={() => setActiveId(point.id)}
                          onMouseLeave={() => setActiveId(null)}
                          onFocus={() => setActiveId(point.id)}
                          onBlur={() => setActiveId(null)}
                        />
                      );
                    })}
                  </g>
                );
              })}

              {timeTicks.map((tickMs) => (
                <text
                  key={tickMs}
                  x={xForTime(tickMs, startMs, endMs)}
                  y={CHART_HEIGHT - 8}
                  textAnchor="middle"
                  className="fill-text-secondary text-[9px]"
                >
                  {new Date(tickMs).toLocaleTimeString(undefined, {
                    hour: 'numeric',
                    minute: '2-digit',
                  })}
                </text>
              ))}
            </svg>
          </div>

          <div className="mt-3 flex flex-wrap gap-3 text-xs text-text-secondary">
            {VIBE_LABELS.map((vibe) => (
              <span key={vibe} className="inline-flex items-center gap-1.5">
                <svg aria-hidden="true" className="h-2.5 w-2.5">
                  <circle cx="5" cy="5" r="4" className={vibeClass(vibe)} />
                </svg>
                {formatVibe(vibe, localize)}
              </span>
            ))}
          </div>

          {active ? (
            <p className="mt-3 text-sm text-text-secondary" aria-live="polite">
              <span className="font-medium text-text-primary">{active.listen.trackName}</span>
              {' · '}
              {active.listen.artists.map((artist) => artist.name).join(', ')}
              {' · '}
              {new Date(active.listen.playedAt).toLocaleTimeString(undefined, {
                hour: 'numeric',
                minute: '2-digit',
              })}
              {' · '}
              {Math.round(active.tempo)} BPM
              {' · '}
              {localize('com_spotify_vibe_energy', {
                value: Math.round(active.energy * 100),
              })}
              {' · '}
              {localize('com_spotify_vibe_positivity', {
                value: Math.round(active.positivity * 100),
              })}
              {' · '}
              {formatVibe(active.vibe, localize)}
            </p>
          ) : (
            <p className="mt-3 text-sm text-text-secondary">
              {localize('com_spotify_analysis_chart_hint')}
            </p>
          )}
        </div>
      )}

      {summary.metricCount < summary.listenCount && (
        <p className="text-xs text-text-secondary">
          {localize('com_spotify_analysis_missing_metrics', {
            count: summary.listenCount - summary.metricCount,
          })}
        </p>
      )}
      {limited && (
        <p className="text-xs text-amber-700 dark:text-amber-400">
          {localize('com_spotify_analysis_limit')}
        </p>
      )}
    </div>
  );
}

function SummaryCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-border-medium bg-surface-secondary p-4">
      <p className="text-xs text-text-secondary">{label}</p>
      <p className="mt-1 text-xl font-semibold text-text-primary">{value}</p>
    </div>
  );
}
