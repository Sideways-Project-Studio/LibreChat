export type FeelingScore = -2 | -1 | 0 | 1 | 2;

export type ChatCategory =
  | 'Learning & Curiosity'
  | 'Work & Productivity'
  | 'Personal & Reflection'
  | 'Creation & Play';

export type ExportMessage = {
  messageId: string;
  role: string;
  sender?: string | null;
  text: string;
  createdAt?: string | null;
  model?: string | null;
  endpoint?: string | null;
};

export type ExportConversation = {
  conversationId: string;
  title: string;
  messages: ExportMessage[];
  messageCount: number;
};

export type ChatDayExport = {
  date: string;
  conversations: ExportConversation[];
};

export type ChatsByDayExport = {
  days: ChatDayExport[];
};

export type ConversationAnalysis = {
  summary: string;
  category?: ChatCategory | string;
  feeling?: FeelingScore | null;
  topics?: string[];
  intent?: string;
  resolved?: boolean;
  quality_score?: number;
  sentiment?: string;
  action_items?: string[];
  tags?: string[];
  prompt_quality?: number;
  notes?: string;
};

export type FeelingStats = {
  average: number;
  min: FeelingScore;
  max: FeelingScore;
  count: number;
};

export type UsageTotals = {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  costUsd: number;
  requests: {
    conversationAnalyses: number;
    daySummaries: number;
    metaSummary: number;
    total: number;
  };
};

export type AnalyzedConversation = {
  conversationId: string;
  title: string;
  messageCount: number;
  firstMessageAt: string | null;
  lastMessageAt: string | null;
  analysis: ConversationAnalysis | null;
  error: string | null;
};

export type DaySummary = {
  summary?: string;
  feeling?: FeelingScore | null;
  themes?: string[];
  dominant_category?: ChatCategory | string;
  dominant_intent?: string;
  highlights?: string[];
  action_items?: string[];
  notes?: string;
};

export type AnalysisDay = {
  date: string;
  conversationCount: number;
  messageCount: number;
  conversations: AnalyzedConversation[];
  daySummary: DaySummary | null;
  daySummaryError: string | null;
  feelingStats: FeelingStats | null;
};

export type MetaSummary = {
  model: string;
  provider: string;
  updatedAt: string | null;
  usage: UsageTotals | null;
  thisRun: UsageTotals | null;
  summary: {
    overview?: string;
    feeling?: FeelingScore | null;
    themes?: string[];
    dominant_categories?: Array<ChatCategory | string>;
    dominant_intents?: string[];
    highlights?: string[];
    recurring_topics?: string[];
    action_items?: string[];
    notes?: string;
  } | null;
  error: string | null;
};

export type ChatAnalysisExport = {
  analyzedAt: string | null;
  model: string;
  rubricVersion: string;
  sourceExport: {
    exportedAt: string;
    timezone: string;
  };
  stats: {
    conversationSegments: number;
    analyzedSegments: number;
    failedSegments: number;
    daySummaries: number;
  };
  feelingStats: FeelingStats | null;
  metaSummary: MetaSummary | null;
  days: AnalysisDay[];
};
