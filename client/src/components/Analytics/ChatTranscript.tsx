import { useState } from 'react';
import { MessagesSquare } from 'lucide-react';
import { DashboardButton } from './ui';
import type { ExportMessage } from './types';

type ChatViewMode = 'user' | 'all';

type ChatTranscriptProps = {
  messages: ExportMessage[] | null;
  isLoading?: boolean;
};

function isUserMessage(message: ExportMessage): boolean {
  return message.role === 'user' || message.sender?.toLowerCase() === 'user';
}

function formatTime(value?: string | null): string {
  if (!value) {
    return '';
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return '';
  }
  return date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
}

export default function ChatTranscript({ messages, isLoading = false }: ChatTranscriptProps) {
  const [isVisible, setIsVisible] = useState(false);
  const [mode, setMode] = useState<ChatViewMode>('user');

  if (isLoading) {
    return <p className="text-xs text-text-secondary">Loading chat transcript…</p>;
  }

  if (!messages) {
    return (
      <p className="text-xs text-text-secondary">
        Chat transcript unavailable. Run an export first.
      </p>
    );
  }

  const visibleMessages =
    mode === 'user' ? messages.filter((message) => isUserMessage(message)) : messages;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <DashboardButton type="button" onClick={() => setIsVisible((open) => !open)}>
          <MessagesSquare className="h-4 w-4" aria-hidden="true" />
          {isVisible ? 'Hide chat' : 'Show chat'}
        </DashboardButton>
        {isVisible ? (
          <>
            <DashboardButton
              type="button"
              variant={mode === 'user' ? 'primary' : 'outline'}
              onClick={() => setMode('user')}
            >
              User only
            </DashboardButton>
            <DashboardButton
              type="button"
              variant={mode === 'all' ? 'primary' : 'outline'}
              onClick={() => setMode('all')}
            >
              Full history
            </DashboardButton>
            <span className="text-xs text-text-secondary">
              {visibleMessages.length}/{messages.length} messages
            </span>
          </>
        ) : null}
      </div>

      {isVisible ? (
        <div className="max-h-96 space-y-3 overflow-y-auto rounded-lg border border-border-medium bg-surface-tertiary p-3">
          {visibleMessages.length === 0 ? (
            <p className="text-sm text-text-secondary">No messages in this view.</p>
          ) : (
            visibleMessages.map((message) => {
              const userMessage = isUserMessage(message);
              return (
                <div
                  key={message.messageId}
                  className={`rounded-lg px-3 py-2 text-sm ${
                    userMessage
                      ? 'bg-surface-primary text-text-primary'
                      : 'bg-surface-secondary text-text-secondary'
                  }`}
                >
                  <div className="mb-1 flex flex-wrap items-center gap-2 text-xs text-text-secondary">
                    <span className="font-medium text-text-primary">
                      {userMessage ? 'You' : message.sender || message.role}
                    </span>
                    {formatTime(message.createdAt) ? <span>{formatTime(message.createdAt)}</span> : null}
                    {message.model ? <span>{message.model}</span> : null}
                  </div>
                  <p className="whitespace-pre-wrap leading-6">{message.text || '(empty message)'}</p>
                </div>
              );
            })
          )}
        </div>
      ) : null}
    </div>
  );
}
