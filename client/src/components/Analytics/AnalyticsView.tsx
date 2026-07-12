import AnalyticsDashboard from './AnalyticsDashboard';

/**
 * Future LibreChat route entry point.
 * Wire this into `client/src/routes/index.tsx` as a lazy route when ready.
 */
export default function AnalyticsView() {
  return <AnalyticsDashboard dataUrl="/api/analytics/chat-analysis" standalone={false} />;
}
