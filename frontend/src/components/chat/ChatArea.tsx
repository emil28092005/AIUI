import { useRef, useCallback } from 'react';
import { useChatStore } from '@/stores/chatStore';
import { streamChatCompletion } from '@/services/api';
import type { Message } from '@/types';
import MessageList from './MessageList';
import ChatInput from './ChatInput';

interface ChatAreaProps {
  conversationId: string;
}

export default function ChatArea({ conversationId }: ChatAreaProps) {
  const {
    getCurrentConversation,
    addMessage,
    updateMessage,
    setLoading,
    settings,
  } = useChatStore();

  const abortControllerRef = useRef<AbortController | null>(null);
  const messagesRef = useRef<Message[]>([]);

  const conversation = getCurrentConversation();
  messagesRef.current = conversation?.messages || [];

  const handleSendMessage = useCallback(
    async (content: string) => {
      if (!content.trim() || !settings.apiUrl || !settings.apiKey || !settings.model) {
        return;
      }

      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }

      const userMessage: Message = {
        id: Date.now().toString(36),
        role: 'user',
        content: content.trim(),
        timestamp: Date.now(),
      };

      addMessage(conversationId, userMessage);
      setLoading(true);

      const assistantMessageId = Date.now().toString(36) + 'a';
      const assistantMessage: Message = {
        id: assistantMessageId,
        role: 'assistant',
        content: '',
        timestamp: Date.now(),
        isStreaming: true,
      };

      addMessage(conversationId, assistantMessage);

      abortControllerRef.current = new AbortController();
      let fullContent = '';

      try {
        const stream = streamChatCompletion(
          [...messagesRef.current, userMessage],
          settings.apiUrl,
          settings.apiKey,
          settings.model,
          settings.temperature,
          settings.maxTokens,
          settings.systemPrompt,
          abortControllerRef.current.signal
        );

        for await (const chunk of stream) {
          const content = chunk.choices[0]?.delta?.content;
          if (content) {
            fullContent += content;
            updateMessage(conversationId, assistantMessageId, {
              content: fullContent,
            });
          }
        }

        updateMessage(conversationId, assistantMessageId, {
          isStreaming: false,
        });
      } catch (error) {
        const errorMessage = error instanceof Error ? error.message : 'Unknown error';
        if (errorMessage.includes('aborted')) {
          updateMessage(conversationId, assistantMessageId, {
            isStreaming: false,
          });
        } else {
          updateMessage(conversationId, assistantMessageId, {
            content: fullContent || `Error: ${errorMessage}`,
            isStreaming: false,
            error: errorMessage,
          });
        }
      } finally {
        setLoading(false);
        abortControllerRef.current = null;
      }
    },
    [conversationId, settings, addMessage, updateMessage, setLoading]
  );

  const handleStop = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
  }, []);

  if (!conversation) {
    return (
      <div className="flex-1 flex items-center justify-center text-[var(--color-text-muted)]">
        Conversation not found
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col min-h-0">
      <MessageList messages={conversation.messages} />
      <ChatInput
        onSend={handleSendMessage}
        onStop={handleStop}
        disabled={!settings.apiUrl || !settings.apiKey || !settings.model}
      />
    </div>
  );
}
