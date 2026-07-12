import AnalyticsDashboard from './AnalyticsDashboard';

/**
 * In-app Analytics entry (also usable as a future dedicated route).
 */
export default function AnalyticsView() {
  return (
    <AnalyticsDashboard
      standalone={false}
      enableQuests
      dataUrl="/api/analytics/chat-analysis"
      exportDataUrl="/api/analytics/chats-by-day"
      questsApiBase="/api/analytics/quests"
      title="Analytics"
    />
  );
}
