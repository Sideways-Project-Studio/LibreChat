import { useCallback, useEffect, useState } from 'react';
import { request } from 'librechat-data-provider';

type ExportDaysResponse = {
  days?: Array<{ date: string }>;
};

export function useExportDays(dataUrl?: string) {
  const [dates, setDates] = useState<string[]>([]);
  const [isLoading, setIsLoading] = useState(Boolean(dataUrl));

  const refresh = useCallback(async () => {
    if (!dataUrl) {
      setDates([]);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    try {
      const payload = await request.get<ExportDaysResponse>(dataUrl);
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
