import { useCallback, useEffect, useState } from 'react';
import type { ChatsByDayExport, ExportMessage } from './types';

type UseChatExportResult = {
  isLoading: boolean;
  error: string | null;
  getMessages: (date: string, conversationId: string) => ExportMessage[] | null;
  refresh: () => Promise<void>;
};

function buildIndex(payload: ChatsByDayExport): Map<string, ExportMessage[]> {
  const index = new Map<string, ExportMessage[]>();
  for (const day of payload.days ?? []) {
    for (const conversation of day.conversations ?? []) {
      index.set(`${day.date}:${conversation.conversationId}`, conversation.messages ?? []);
    }
  }
  return index;
}

export function useChatExport(dataUrl = '/data/chats-by-day.json'): UseChatExportResult {
  const [index, setIndex] = useState<Map<string, ExportMessage[]>>(new Map());
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const response = await fetch(dataUrl);
      if (!response.ok) {
        setIndex(new Map());
        setError(`Failed to load chat export (${response.status})`);
        return;
      }
      const payload = (await response.json()) as ChatsByDayExport;
      setIndex(buildIndex(payload));
    } catch (loadError) {
      setIndex(new Map());
      setError(loadError instanceof Error ? loadError.message : 'Failed to load chat export');
    } finally {
      setIsLoading(false);
    }
  }, [dataUrl]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const getMessages = useCallback(
    (date: string, conversationId: string) => index.get(`${date}:${conversationId}`) ?? null,
    [index],
  );

  return { isLoading, error, getMessages, refresh };
}
