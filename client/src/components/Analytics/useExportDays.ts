import { useCallback, useEffect, useState } from 'react';

type ExportDaysResponse = {
  days?: Array<{ date: string }>;
};

export function useExportDays(dataUrl = '/data/chats-by-day.json') {
  const [dates, setDates] = useState<string[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const refresh = useCallback(async () => {
    setIsLoading(true);
    try {
      const response = await fetch(dataUrl);
      if (!response.ok) {
        setDates([]);
        return;
      }
      const payload = (await response.json()) as ExportDaysResponse;
      const nextDates = (payload.days ?? [])
        .map((day) => day.date)
        .sort((left, right) => right.localeCompare(left));
      setDates(nextDates);
    } catch {
      setDates([]);
    } finally {
      setIsLoading(false);
    }
  }, [dataUrl]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return { dates, isLoading, refresh };
}
