import { createRoot } from 'react-dom/client';
import { AnalyticsDashboard } from '~/components/Analytics';
import '~/style.css';

const rootElement = document.getElementById('root');

if (!rootElement) {
  throw new Error('Root element not found');
}

const theme = localStorage.getItem('color-theme');
document.documentElement.classList.add(theme === 'light' ? 'light' : 'dark');

createRoot(rootElement).render(
  <AnalyticsDashboard
    standalone
    enableQuests
    dataUrl="/data/chat-analysis.json"
    exportDataUrl="/data/chats-by-day.json"
    questsApiBase="/api/quests"
    title="Chat Analytics Preview"
  />,
);
