export type QuestType = 'export' | 'analyze' | 'full';

export type QuestStatus = 'queued' | 'running' | 'completed' | 'failed';

export type QuestSource = 'manual' | 'nightly';

export type QuestStep = {
  name: QuestType | 'export' | 'analyze';
  status: QuestStatus | 'queued' | 'skipped';
  startedAt?: string;
  completedAt?: string;
  durationMs?: number;
  error?: string;
};

export type AnalyticsQuest = {
  id: string;
  type: QuestType;
  status: QuestStatus;
  createdAt: string;
  startedAt: string | null;
  completedAt: string | null;
  model: string;
  timezone: string;
  date: string | null;
  user: string | null;
  source?: QuestSource;
  dedupeKey?: string;
  steps: QuestStep[];
  outputs: {
    export: string;
    analysis: string;
  } | null;
  logs: string;
  error: string | null;
};

export type QuestListResponse = {
  active: AnalyticsQuest | null;
  pending?: AnalyticsQuest[];
  quests: AnalyticsQuest[];
};

export type CreateQuestPayload = {
  type: QuestType;
  model?: string;
  timezone?: string;
  date?: string | null;
  user?: string | null;
  source?: QuestSource;
};
