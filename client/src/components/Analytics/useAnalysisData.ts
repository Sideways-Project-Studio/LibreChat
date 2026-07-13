import { useCallback, useEffect, useState } from 'react';
import { request } from 'librechat-data-provider';
import type { ChatAnalysisExport } from './types';

type UseAnalysisDataOptions = {
  dataUrl?: string;
  initialData?: ChatAnalysisExport;
};

type UseAnalysisDataResult = {
  data: ChatAnalysisExport | null;
  isLoading: boolean;
  error: string | null;
  reload: () => Promise<void>;
};

export function useAnalysisData({
  dataUrl,
  initialData = null,
}: UseAnalysisDataOptions): UseAnalysisDataResult {
  const [data, setData] = useState<ChatAnalysisExport | null>(initialData);
  const [isLoading, setIsLoading] = useState(Boolean(dataUrl && !initialData));
  const [error, setError] = useState<string | null>(null);

  const loadFromUrl = useCallback(async () => {
    if (!dataUrl) {
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      const payload = await request.get<ChatAnalysisExport>(dataUrl);
      if (!payload || !Array.isArray(payload.days)) {
        throw new Error('Analysis data is missing a days array');
      }
      setData(payload);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Failed to load analysis data');
    } finally {
      setIsLoading(false);
    }
  }, [dataUrl]);

  useEffect(() => {
    if (dataUrl && !initialData) {
      void loadFromUrl();
    }
  }, [dataUrl, initialData, loadFromUrl]);

  return {
    data,
    isLoading,
    error,
    reload: loadFromUrl,
  };
}
