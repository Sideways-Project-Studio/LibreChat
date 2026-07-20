import { useRecoilValue } from 'recoil';
import { AnalyticsDashboard } from '~/components/Analytics';
import store from '~/store';

export default function AnalyticsPanel() {
  const devMode = useRecoilValue(store.devMode);

  return (
    <div className="flex h-auto w-full flex-col overflow-y-auto px-2 pb-3 pt-2">
      <AnalyticsDashboard
        standalone={false}
        enableQuests
        devMode={devMode}
        dataUrl="/api/analytics/chat-analysis"
        exportDataUrl="/api/analytics/chats-by-day"
        questsApiBase="/api/analytics/quests"
      />
    </div>
  );
}
