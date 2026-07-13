import { useMediaQuery } from '@librechat/client';
import OpenSidebar from '~/components/Chat/Menus/OpenSidebar';
import AnalyticsDashboard from './AnalyticsDashboard';

/**
 * Full-page Analytics view — main content area beside the sidebar.
 */
export default function AnalyticsView() {
  return (
    <div className="flex h-full w-full flex-col overflow-y-auto bg-presentation">
      <MobileSidebarToggle />
      <AnalyticsDashboard
        standalone
        enableQuests
        dataUrl="/api/analytics/chat-analysis"
        exportDataUrl="/api/analytics/chats-by-day"
        questsApiBase="/api/analytics/quests"
      />
    </div>
  );
}

function MobileSidebarToggle() {
  const isSmallScreen = useMediaQuery('(max-width: 768px)');
  if (!isSmallScreen) {
    return null;
  }
  return (
    <div className="flex shrink-0 items-center px-4 pt-3">
      <OpenSidebar />
    </div>
  );
}
