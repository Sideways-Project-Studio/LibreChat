import { useMemo } from 'react';
import { useAnalysisData } from '~/components/Analytics/useAnalysisData';
import { CHAT_CATEGORIES } from '~/components/Analytics/utils';

type UseConversationCategoryMapResult = {
  categoryByConvoId: Map<string, string>;
  categoryOrder: string[];
  isLoading: boolean;
};

/**
 * Builds conversationId → analysis category from the user's chat-analysis export.
 * When a conversation appears on multiple days, the newest day's category wins.
 */
export default function useConversationCategoryMap(): UseConversationCategoryMapResult {
  const { data, isLoading } = useAnalysisData({
    dataUrl: '/api/analytics/chat-analysis',
  });

  const categoryByConvoId = useMemo(() => {
    const map = new Map<string, string>();
    const days = data?.days ?? [];

    for (let i = days.length - 1; i >= 0; i--) {
      const day = days[i];
      for (const conversation of day.conversations) {
        const category = conversation.analysis?.category;
        if (!conversation.conversationId || !category) {
          continue;
        }
        map.set(conversation.conversationId, category);
      }
    }

    return map;
  }, [data]);

  return {
    categoryByConvoId,
    categoryOrder: CHAT_CATEGORIES,
    isLoading,
  };
}
