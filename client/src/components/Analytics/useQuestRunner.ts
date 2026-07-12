import { useCallback, useEffect, useRef, useState } from 'react';
import type { AnalyticsQuest, CreateQuestPayload, QuestListResponse, QuestType } from './quest-types';

type UseQuestRunnerOptions = {
  apiBase?: string;
  pollMs?: number;
  onQuestComplete?: (quest: AnalyticsQuest) => void;
};

type UseQuestRunnerResult = {
  quests: AnalyticsQuest[];
  activeQuest: AnalyticsQuest | null;
  isLoading: boolean;
  error: string | null;
  startQuest: (type: QuestType, options?: Omit<CreateQuestPayload, 'type'>) => Promise<void>;
  cancelQuest: () => Promise<void>;
  refresh: () => Promise<void>;
};

export function useQuestRunner({
  apiBase = '/api/quests',
  pollMs = 2000,
  onQuestComplete,
}: UseQuestRunnerOptions = {}): UseQuestRunnerResult {
  const [quests, setQuests] = useState<AnalyticsQuest[]>([]);
  const [activeQuest, setActiveQuest] = useState<AnalyticsQuest | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const previousActiveIdRef = useRef<string | null>(null);

  const refresh = useCallback(async () => {
    setError(null);
    try {
      const response = await fetch(apiBase);
      if (!response.ok) {
        throw new Error(`Failed to load quests (${response.status})`);
      }
      const payload = (await response.json()) as QuestListResponse;
      setQuests(payload.quests);

      const previousActiveId = previousActiveIdRef.current;
      const nextActive = payload.active;
      setActiveQuest(nextActive);

      if (previousActiveId && !nextActive) {
        const finishedQuest = payload.quests.find((quest) => quest.id === previousActiveId);
        if (finishedQuest?.status === 'completed') {
          onQuestComplete?.(finishedQuest);
        }
      }

      previousActiveIdRef.current = nextActive?.id ?? null;
    } catch (refreshError) {
      setError(refreshError instanceof Error ? refreshError.message : 'Failed to load quests');
    } finally {
      setIsLoading(false);
    }
  }, [apiBase, onQuestComplete]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    if (!activeQuest) {
      return;
    }

    const timer = window.setInterval(() => {
      void refresh();
    }, pollMs);

    return () => window.clearInterval(timer);
  }, [activeQuest, pollMs, refresh]);

  const startQuest = useCallback(
    async (type: QuestType, options: Omit<CreateQuestPayload, 'type'> = {}) => {
      setError(null);
      const response = await fetch(apiBase, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type, ...options }),
      });

      if (!response.ok) {
        const payload = (await response.json()) as { error?: string };
        throw new Error(payload.error || `Failed to start quest (${response.status})`);
      }

      await refresh();
    },
    [apiBase, refresh],
  );

  const cancelQuest = useCallback(async () => {
    const response = await fetch(`${apiBase}/active/cancel`, { method: 'POST' });
    if (!response.ok) {
      throw new Error(`Failed to cancel quest (${response.status})`);
    }
    await refresh();
  }, [apiBase, refresh]);

  return {
    quests,
    activeQuest,
    isLoading,
    error,
    startQuest,
    cancelQuest,
    refresh,
  };
}
