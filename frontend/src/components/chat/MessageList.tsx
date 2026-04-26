import { useEffect, useRef } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { User, Bot, AlertCircle } from 'lucide-react';
import type { Message } from '@/types';
import ThinkBlock from './ThinkBlock';

interface MessageListProps {
  messages: Message[];
}

function parseThinkContent(content: string): { think: string | null; body: string } {
  const thinkRegex = /<think>([\s\S]*?)<\/think>/;
  const match = content.match(thinkRegex);
  if (!match) return { think: null, body: content };
  const think = match[1].trim();
  const body = content.replace(thinkRegex, '').trim();
  return { think, body };
}

interface ParsedMessage extends Omit<Message, 'thinkContent'> {
  thinkContent: string | null;
  displayContent: string;
}

export default function MessageList({ messages }: MessageListProps) {
  const bottomRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const formatTime = (timestamp: number) => {
    return new Date(timestamp).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const parsedMessages: ParsedMessage[] = messages.map((msg) => {
    if (msg.role === 'assistant') {
      const { think, body } = parseThinkContent(msg.content);
      return { ...msg, thinkContent: think, displayContent: body };
    }
    return { ...msg, thinkContent: null, displayContent: msg.content };
  });

  return (
    <div
      ref={containerRef}
      className="flex-1 overflow-y-auto p-4 space-y-6 scroll-smooth"
    >
      {messages.length === 0 ? (
        <div className="flex flex-col items-center justify-center h-full text-[var(--color-text-muted)] space-y-4">
          <Bot size={48} className="opacity-50" />
          <div className="text-center space-y-2">
            <h3 className="text-lg font-medium text-[var(--color-text)]">
              Welcome to AIUI Chat
            </h3>
            <p className="text-sm max-w-md">
              Start a conversation by typing a message below. Make sure to configure your API settings first.
            </p>
          </div>
        </div>
      ) : (
        parsedMessages.map((message) => (
          <div
            key={message.id}
            className={`flex gap-4 ${
              message.role === 'user' ? 'flex-row-reverse' : 'flex-row'
            }`}
          >
            {/* Avatar */}
            <div
              className={`shrink-0 w-8 h-8 rounded-full flex items-center justify-center ${
                message.role === 'user'
                  ? 'bg-[var(--color-user-msg)]'
                  : 'bg-[var(--color-ai-msg)] border border-[var(--color-border)]'
              }`}
            >
              {message.role === 'user' ? (
                <User size={16} className="text-white" />
              ) : (
                <Bot size={16} className="text-[var(--color-text-secondary)]" />
              )}
            </div>

            {/* Message Content */}
            <div
              className={`flex-1 max-w-[85%] lg:max-w-[75%] space-y-1 ${
                message.role === 'user' ? 'items-end' : 'items-start'
              }`}
            >
              <div
                className={`relative px-4 py-3 rounded-2xl ${
                  message.role === 'user'
                    ? 'bg-[var(--color-user-msg)] text-white rounded-br-md'
                    : 'bg-[var(--color-ai-msg)] border border-[var(--color-border)] text-[var(--color-text)] rounded-bl-md'
                }`}
              >
                {message.role === 'user' ? (
                  <div className="space-y-2">
                    {message.files && message.files.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 mb-2">
                        {message.files.map((f) => (
                          <span
                            key={f.id}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white/20 text-xs"
                          >
                            {f.originalName}
                          </span>
                        ))}
                      </div>
                    )}
                    <p className="whitespace-pre-wrap text-sm">{message.content}</p>
                  </div>
                ) : (
                  <div className="space-y-1">
                    {/* Think block */}
                    {message.thinkContent && (
                      <ThinkBlock content={message.thinkContent} />
                    )}
                    <div className="markdown-body text-sm">
                      {message.displayContent ? (
                        <ReactMarkdown remarkPlugins={[remarkGfm]}>
                          {message.displayContent}
                        </ReactMarkdown>
                      ) : message.isStreaming ? (
                        <span className="animate-pulse">▊</span>
                      ) : null}
                    </div>
                  </div>
                )}

                {message.error && (
                  <div className="flex items-center gap-2 mt-2 text-red-400 text-xs">
                    <AlertCircle size={14} />
                    <span>{message.error}</span>
                  </div>
                )}
              </div>

              <span className="text-xs text-[var(--color-text-muted)] px-1">
                {formatTime(message.timestamp)}
                {message.isStreaming && ' · typing...'}
              </span>
            </div>
          </div>
        ))
      )}
      <div ref={bottomRef} />
    </div>
  );
}
