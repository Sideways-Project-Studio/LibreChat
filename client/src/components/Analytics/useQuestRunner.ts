import { useCallback, useEffect, useRef, useState } from 'react';
import { request } from 'librechat-data-provider';
import type { AnalyticsQuest, CreateQuestPayload, QuestListResponse, QuestType } from './quest-types';

type UseQuestRunnerOptions = {
  apiBase?: string;
  pollMs?: number;
  onQuestComplete?: (quest: AnalyticsQuest) => void;
};

type UseQuestRunnerResult = {
  quests: AnalyticsQuest[];
  pending: AnalyticsQuest[];
  activeQuest: AnalyticsQuest | null;
  isLoading: boolean;
  error: string | null;
  startQuest: (type: QuestType, options?: Omit<CreateQuestPayload, 'type'>) => Promise<void>;
  cancelQuest: () => Promise<void>;
  clearDay: (date: string) => Promise<{ date: string; clearedConversations: number }>;
  refresh: () => Promise<void>;
};

export function useQuestRunner({
  apiBase = '/api/quests',
  pollMs = 2000,
  onQuestComplete,
}: UseQuestRunnerOptions = {}): UseQuestRunnerResult {
  const [quests, setQuests] = useState<AnalyticsQuest[]>([]);
  const [pending, setPending] = useState<AnalyticsQuest[]>([]);
  const [activeQuest, setActiveQuest] = useState<AnalyticsQuest | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const previousActiveIdRef = useRef<string | null>(null);

  const refresh = useCallback(async () => {
    setError(null);
    try {
      const payload = await request.get<QuestListResponse>(apiBase);
      const nextQuests = Array.isArray(payload?.quests) ? payload.quests : [];
      const nextPending = Array.isArray(payload?.pending) ? payload.pending : [];
      setQuests(nextQuests);
      setPending(nextPending);

      const previousActiveId = previousActiveIdRef.current;
      const nextActive = payload?.active ?? null;
      setActiveQuest(nextActive);

      if (previousActiveId && !nextActive) {
        const finishedQuest = nextQuests.find((quest) => quest.id === previousActiveId);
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

  const shouldPoll = Boolean(activeQuest) || pending.length > 0;

  useEffect(() => {
    if (!shouldPoll) {
      return;
    }

    const timer = window.setInterval(() => {
      void refresh();
    }, pollMs);

    return () => window.clearInterval(timer);
  }, [shouldPoll, pollMs, refresh]);

  const startQuest = useCallback(
    async (type: QuestType, options: Omit<CreateQuestPayload, 'type'> = {}) => {
      setError(null);
      try {
        await request.post(apiBase, { type, ...options });
        await refresh();
      } catch (startError) {
        const message =
          startError instanceof Error ? startError.message : `Failed to start quest`;
        throw new Error(message);
      }
    },
    [apiBase, refresh],
  );

  const cancelQuest = useCallback(async () => {
    await request.post(`${apiBase}/active/cancel`);
    await refresh();
  }, [apiBase, refresh]);

  const clearDay = useCallback(
    async (date: string) => {
      setError(null);
      try {
        const result = await request.post<{ date: string; clearedConversations: number }>(
          `${apiBase}/clear-day`,
          { date },
        );
        return result;
      } catch (clearError) {
        const message =
          clearError instanceof Error ? clearError.message : 'Failed to clear day analysis';
        throw new Error(message);
      }
    },
    [apiBase],
  );

  return {
    quests,
    pending,
    activeQuest,
    isLoading,
    error,
    startQuest,
    cancelQuest,
    clearDay,
    refresh,
  };
}
