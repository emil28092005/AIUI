import { useRef, useCallback } from 'react';
import { useChatStore } from '@/stores/chatStore';
import { streamChatCompletion, queryKnowledge } from '@/services/api';
import type { Message, UploadedFile } from '@/types';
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

  const buildSystemPrompt = useCallback(
    async (basePrompt: string, kbIds?: string[]): Promise<string> => {
      if (!kbIds || kbIds.length === 0 || !settings.apiUrl || !settings.apiKey) return basePrompt;
      try {
        const query = messagesRef.current
          .filter((m) => m.role === 'user')
          .slice(-1)[0]?.content || '';
        if (!query) return basePrompt;

        const allResults: Array<{ text: string; score: number }> = [];

        for (const kbId of kbIds) {
          try {
            const { results } = await queryKnowledge(
              kbId,
              query,
              settings.apiUrl,
              settings.apiKey,
              settings.embeddingModel,
              5
            );
            allResults.push(...results);
          } catch (e) {
            console.warn(`Knowledge query failed for ${kbId}:`, e);
          }
        }

        // Sort by relevance (score descending) and deduplicate
        const sorted = allResults
          .sort((a, b) => b.score - a.score)
          .slice(0, 15);

        if (sorted.length === 0) return basePrompt;

        const context = sorted
          .map((r, i) => `[${i + 1}] ${r.text}`)
          .join('\n\n');

        return `${basePrompt}\n\nRelevant context from knowledge bases:\n${context}\n\nAnswer using the context above when relevant.`;
      } catch {
        return basePrompt;
      }
    },
    [settings]
  );

  const handleSendMessage = useCallback(
    async (content: string, files: UploadedFile[] = []) => {
      if ((!content.trim() && files.length === 0) || !settings.apiUrl || !settings.apiKey || !settings.model) {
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
        files: files.length > 0 ? files : undefined,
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
        const systemPrompt = await buildSystemPrompt(
          settings.systemPrompt,
          conversation?.knowledgeBaseIds
        );

        const stream = streamChatCompletion(
          [...messagesRef.current, userMessage],
          settings.apiUrl,
          settings.apiKey,
          settings.model,
          settings.temperature,
          settings.maxTokens,
          systemPrompt,
          abortControllerRef.current.signal,
          conversationId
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
    [conversationId, settings, addMessage, updateMessage, setLoading, buildSystemPrompt, conversation?.knowledgeBaseIds]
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
