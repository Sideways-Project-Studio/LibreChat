import type { FeelingScore } from './types';

const FEELING_LABELS: Record<FeelingScore, string> = {
  [-2]: 'Very low',
  [-1]: 'Low',
  0: 'Neutral',
  1: 'Good',
  2: 'Very good',
};

export function formatFeeling(value: number | undefined | null): string {
  if (value == null || Number.isNaN(value)) {
    return '—';
  }

  const rounded = Math.round(value) as FeelingScore;
  if (rounded in FEELING_LABELS) {
    const prefix = rounded > 0 ? '+' : '';
    return `${prefix}${rounded} · ${FEELING_LABELS[rounded]}`;
  }

  return value.toFixed(2);
}

export function feelingBarClass(value: number): string {
  if (value >= 1.5) {
    return 'bg-green-500';
  }
  if (value >= 0.5) {
    return 'bg-emerald-400';
  }
  if (value > -0.5) {
    return 'bg-gray-400';
  }
  if (value > -1.5) {
    return 'bg-orange-400';
  }
  return 'bg-red-500';
}

export function feelingBadgeClass(value: FeelingScore | number): string {
  const rounded = Math.round(value) as FeelingScore;
  switch (rounded) {
    case 2:
      return 'bg-green-500/15 text-green-600 dark:text-green-300';
    case 1:
      return 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300';
    case 0:
      return 'bg-gray-500/15 text-text-secondary';
    case -1:
      return 'bg-orange-500/15 text-orange-700 dark:text-orange-300';
    case -2:
      return 'bg-red-500/15 text-red-700 dark:text-red-300';
    default:
      return 'bg-surface-tertiary text-text-secondary';
  }
}

export function formatUsd(value: number | undefined | null): string {
  if (value == null) {
    return '—';
  }
  return `$${value.toFixed(4)}`;
}

export function formatTokenCount(value: number | undefined | null): string {
  if (value == null) {
    return '—';
  }
  return value.toLocaleString('en-US');
}

export function formatDisplayDate(value: string): string {
  const date = new Date(`${value}T12:00:00`);
  if (Number.isNaN(date.getTime())) {
    return value;
  }
  return date.toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function feelingHeightPercent(value: number): number {
  return ((value + 2) / 4) * 100;
}

export function stripAnsi(value: string): string {
  return value.replace(/\u001b\[[0-9;]*m/g, '');
}

export function parseQuestLogSummary(logs: string): {
  command: string | null;
  dateFilter: string | null;
  pendingSegments: number | null;
} {
  const plain = stripAnsi(logs);
  const commandMatch = plain.match(/Command: node \S+ (.+)\n/);
  const dateMatch = plain.match(/Date filter: (\d{4}-\d{2}-\d{2})/);
  const pendingMatch = plain.match(/Pending conversation segments: (\d+)/);

  return {
    command: commandMatch?.[1] ?? null,
    dateFilter: dateMatch?.[1] ?? null,
    pendingSegments: pendingMatch ? Number(pendingMatch[1]) : null,
  };
}
