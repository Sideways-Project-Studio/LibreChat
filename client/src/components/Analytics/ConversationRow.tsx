import { useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import ChatTranscript from './ChatTranscript';
import FeelingBadge from './FeelingBadge';
import { categoryBadgeClass } from './utils';
import type { AnalyzedConversation, ExportMessage } from './types';

type ConversationRowProps = {
  conversation: AnalyzedConversation;
  messages?: ExportMessage[] | null;
  messagesLoading?: boolean;
};

export default function ConversationRow({
  conversation,
  messages = null,
  messagesLoading = false,
}: ConversationRowProps) {
  const [isOpen, setIsOpen] = useState(false);
  const analysis = conversation.analysis;

  return (
    <article className="rounded-xl border border-border-medium bg-surface-primary">
      <button
        type="button"
        onClick={() => setIsOpen((open) => !open)}
        className="flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-surface-hover"
        aria-expanded={isOpen}
      >
        {isOpen ? (
          <ChevronDown className="mt-0.5 h-4 w-4 shrink-0 text-text-secondary" />
        ) : (
          <ChevronRight className="mt-0.5 h-4 w-4 shrink-0 text-text-secondary" />
        )}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-medium text-text-primary">{conversation.title}</h3>
            <FeelingBadge value={analysis?.feeling} />
            {analysis?.category ? (
              <span
                className={`rounded-full px-2 py-0.5 text-xs font-medium ${categoryBadgeClass(analysis.category)}`}
              >
                {analysis.category}
              </span>
            ) : null}
            {analysis?.intent ? (
              <span className="rounded-full bg-surface-tertiary px-2 py-0.5 text-xs text-text-secondary">
                {analysis.intent}
              </span>
            ) : null}
          </div>
          <p
            className={`mt-1 text-sm text-text-secondary ${isOpen ? 'leading-6' : 'line-clamp-2'}`}
          >
            {analysis?.summary || conversation.error || 'Not analyzed yet'}
          </p>
          <p className="mt-1 text-xs text-text-secondary">
            {conversation.messageCount} messages
            {analysis?.quality_score != null ? ` · quality ${analysis.quality_score}/5` : ''}
            {!isOpen ? ' · click to expand' : ''}
          </p>
        </div>
      </button>

      {isOpen ? (
        <div className="space-y-4 border-t border-border-medium px-4 py-4 text-sm">
          {analysis?.topics && analysis.topics.length > 0 ? (
            <div>
              <p className="mb-2 font-medium text-text-primary">Topics</p>
              <div className="flex flex-wrap gap-2">
                {analysis.topics.map((topic) => (
                  <span
                    key={topic}
                    className="rounded-full bg-surface-tertiary px-2.5 py-1 text-xs text-text-secondary"
                  >
                    {topic}
                  </span>
                ))}
              </div>
            </div>
          ) : null}

          {analysis?.tags && analysis.tags.length > 0 ? (
            <div>
              <p className="mb-2 font-medium text-text-primary">Tags</p>
              <div className="flex flex-wrap gap-2">
                {analysis.tags.map((tag) => (
                  <span
                    key={tag}
                    className="rounded-full border border-border-medium px-2.5 py-1 text-xs text-text-secondary"
                  >
                    #{tag}
                  </span>
                ))}
              </div>
            </div>
          ) : null}

          {analysis?.action_items && analysis.action_items.length > 0 ? (
            <div>
              <p className="mb-2 font-medium text-text-primary">Action items</p>
              <ul className="list-disc space-y-1 pl-5 text-text-secondary">
                {analysis.action_items.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>
          ) : null}

          {analysis?.notes ? (
            <div>
              <p className="mb-2 font-medium text-text-primary">Notes</p>
              <p className="text-text-secondary">{analysis.notes}</p>
            </div>
          ) : null}

          <div>
            <p className="mb-2 font-medium text-text-primary">Chat</p>
            <ChatTranscript messages={messages} isLoading={messagesLoading} />
          </div>
        </div>
      ) : null}
    </article>
  );
}
