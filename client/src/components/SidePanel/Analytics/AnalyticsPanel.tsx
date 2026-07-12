import { useLocalize } from '~/hooks';
import { AnalyticsDashboard } from '~/components/Analytics';

export default function AnalyticsPanel() {
  const localize = useLocalize();

  return (
    <div className="flex h-auto w-full flex-col overflow-y-auto px-2 pb-3 pt-2">
      <AnalyticsDashboard
        standalone={false}
        enableQuests
        dataUrl="/api/analytics/chat-analysis"
        exportDataUrl="/api/analytics/chats-by-day"
        questsApiBase="/api/analytics/quests"
        title={localize('com_ui_analytics')}
      />
    </div>
  );
}
