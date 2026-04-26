import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { Conversation, Message, ChatSettings, KnowledgeBase } from '@/types';

interface ChatState {
  conversations: Conversation[];
  currentConversationId: string | null;
  isSidebarOpen: boolean;
  isSettingsOpen: boolean;
  isKnowledgeOpen: boolean;
  isLoading: boolean;
  settings: ChatSettings;
  knowledgeBases: KnowledgeBase[];

  // Actions
  createConversation: () => string;
  selectConversation: (id: string) => void;
  deleteConversation: (id: string) => void;
  updateConversationTitle: (id: string, title: string) => void;
  addMessage: (conversationId: string, message: Message) => void;
  updateMessage: (conversationId: string, messageId: string, updates: Partial<Message>) => void;
  updateConversation: (conversationId: string, updates: Partial<Conversation>) => void;
  toggleSidebar: () => void;
  closeSettings: () => void;
  toggleSettings: () => void;
  toggleKnowledge: () => void;
  setLoading: (loading: boolean) => void;
  updateSettings: (settings: Partial<ChatSettings>) => void;
  getCurrentConversation: () => Conversation | undefined;
  setKnowledgeBases: (bases: KnowledgeBase[]) => void;
  addKnowledgeBase: (base: KnowledgeBase) => void;
  removeKnowledgeBase: (id: string) => void;
}

const generateId = () => Date.now().toString(36) + Math.random().toString(36).substr(2);

const defaultSettings: ChatSettings = {
  apiUrl: '',
  apiKey: '',
  model: '',
  temperature: 0.7,
  maxTokens: 4096,
  systemPrompt: 'You are a helpful assistant.',
  chromaDir: './data/chromadb',
  embeddingModel: 'text-embedding-3-small',
};

export const useChatStore = create<ChatState>()(
  persist(
    (set, get) => ({
      conversations: [],
      currentConversationId: null,
      isSidebarOpen: true,
      isSettingsOpen: false,
      isKnowledgeOpen: false,
      isLoading: false,
      settings: defaultSettings,
      knowledgeBases: [],

      createConversation: () => {
        const id = generateId();
        const newConversation: Conversation = {
          id,
          title: 'New Chat',
          messages: [],
          createdAt: Date.now(),
          updatedAt: Date.now(),
        };
        set((state) => ({
          conversations: [newConversation, ...state.conversations],
          currentConversationId: id,
        }));
        return id;
      },

      selectConversation: (id) => {
        set({ currentConversationId: id });
      },

      deleteConversation: (id) => {
        set((state) => {
          const newConversations = state.conversations.filter((c) => c.id !== id);
          const newCurrentId =
            state.currentConversationId === id
              ? newConversations[0]?.id || null
              : state.currentConversationId;
          return {
            conversations: newConversations,
            currentConversationId: newCurrentId,
          };
        });
      },

      updateConversationTitle: (id, title) => {
        set((state) => ({
          conversations: state.conversations.map((c) =>
            c.id === id ? { ...c, title, updatedAt: Date.now() } : c
          ),
        }));
      },

      addMessage: (conversationId, message) => {
        set((state) => ({
          conversations: state.conversations.map((c) =>
            c.id === conversationId
              ? {
                  ...c,
                  messages: [...c.messages, message],
                  updatedAt: Date.now(),
                  title:
                    c.title === 'New Chat' && message.role === 'user'
                      ? message.content.slice(0, 50) + (message.content.length > 50 ? '...' : '')
                      : c.title,
                }
              : c
          ),
        }));
      },

      updateMessage: (conversationId, messageId, updates) => {
        set((state) => ({
          conversations: state.conversations.map((c) =>
            c.id === conversationId
              ? {
                  ...c,
                  messages: c.messages.map((m) =>
                    m.id === messageId ? { ...m, ...updates } : m
                  ),
                }
              : c
          ),
        }));
      },

      updateConversation: (conversationId, updates) => {
        set((state) => ({
          conversations: state.conversations.map((c) =>
            c.id === conversationId ? { ...c, ...updates, updatedAt: Date.now() } : c
          ),
        }));
      },

      toggleSidebar: () => {
        set((state) => ({ isSidebarOpen: !state.isSidebarOpen }));
      },

      closeSettings: () => {
        set({ isSettingsOpen: false });
      },

      toggleSettings: () => {
        set((state) => ({ isSettingsOpen: !state.isSettingsOpen }));
      },

      toggleKnowledge: () => {
        set((state) => ({ isKnowledgeOpen: !state.isKnowledgeOpen }));
      },

      setLoading: (loading) => {
        set({ isLoading: loading });
      },

      updateSettings: (newSettings) => {
        set((state) => ({
          settings: { ...state.settings, ...newSettings },
        }));
      },

      getCurrentConversation: () => {
        const { conversations, currentConversationId } = get();
        return conversations.find((c) => c.id === currentConversationId);
      },

      setKnowledgeBases: (bases) => {
        set({ knowledgeBases: bases });
      },

      addKnowledgeBase: (base) => {
        set((state) => ({ knowledgeBases: [...state.knowledgeBases, base] }));
      },

      removeKnowledgeBase: (id) => {
        set((state) => ({
          knowledgeBases: state.knowledgeBases.filter((b) => b.id !== id),
        }));
      },
    }),
    {
      name: 'aiui-chat-storage',
      partialize: (state) => ({
        conversations: state.conversations,
        currentConversationId: state.currentConversationId,
        settings: state.settings,
        isSidebarOpen: state.isSidebarOpen,
        knowledgeBases: state.knowledgeBases,
      }),
    }
  )
);
