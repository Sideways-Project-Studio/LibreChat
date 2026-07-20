import type { ChatCategory, FeelingScore } from './types';

export const CHAT_CATEGORIES: ChatCategory[] = [
  'Learning & Curiosity',
  'Work & Productivity',
  'Personal & Reflection',
  'Creation & Play',
];

export const CATEGORY_EMOJI: Record<ChatCategory, string> = {
  'Learning & Curiosity': '🧠',
  'Work & Productivity': '🛠️',
  'Personal & Reflection': '🌙',
  'Creation & Play': '⚡',
};

export function categoryEmoji(category: string | undefined | null): string {
  if (!category) {
    return '';
  }
  return CATEGORY_EMOJI[category as ChatCategory] ?? '';
}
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
    return 'bg-primary';
  }
  if (value >= 0.5) {
    return 'bg-primary/70';
  }
  if (value > -0.5) {
    return 'bg-muted-foreground';
  }
  if (value > -1.5) {
    return 'bg-text-warning';
  }
  return 'bg-surface-destructive';
}

export function feelingBadgeClass(value: FeelingScore | number): string {
  const rounded = Math.round(value) as FeelingScore;
  switch (rounded) {
    case 2:
      return 'bg-primary/15 text-primary';
    case 1:
      return 'bg-primary/10 text-primary/90';
    case 0:
      return 'bg-surface-tertiary text-text-secondary';
    case -1:
      return 'bg-text-warning/15 text-text-warning';
    case -2:
      return 'bg-surface-destructive/15 text-text-destructive';
    default:
      return 'bg-surface-tertiary text-text-secondary';
  }
}

export function categoryBadgeClass(category: string | undefined | null): string {
  switch (category) {
    case 'Learning & Curiosity':
      return 'bg-primary/15 text-primary';
    case 'Work & Productivity':
      return 'bg-surface-tertiary text-text-primary';
    case 'Personal & Reflection':
      return 'bg-text-warning/15 text-text-warning';
    case 'Creation & Play':
      return 'bg-green-500/15 text-green-700 dark:text-green-400';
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

/** Calendar date YYYY-MM-DD in the given IANA timezone (defaults to Australia/Sydney). */
export function formatLocalDate(
  timeZone = 'Australia/Sydney',
  date: Date = new Date(),
): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

export function formatDisplayDateTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }
  return date.toLocaleString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function formatChartTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }
  return date.toLocaleTimeString(undefined, {
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function feelingHeightPercent(value: number): number {
  return ((value + 2) / 4) * 100;
}

export function stripAnsi(value: string | null | undefined): string {
  return (value ?? '').replace(/\u001b\[[0-9;]*m/g, '');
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
