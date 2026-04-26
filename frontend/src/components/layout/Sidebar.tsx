import { useChatStore } from '@/stores/chatStore';
import { Plus, Trash2, MessageSquare, ChevronLeft, Database } from 'lucide-react';

export default function Sidebar() {
  const {
    conversations,
    currentConversationId,
    createConversation,
    selectConversation,
    deleteConversation,
    toggleSidebar,
    toggleKnowledge,
    knowledgeBases,
    getCurrentConversation,
    updateConversation,
  } = useChatStore();

  const currentConversation = getCurrentConversation();

  const handleDelete = (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    if (confirm('Delete this conversation?')) {
      deleteConversation(id);
    }
  };

  const formatDate = (timestamp: number) => {
    const date = new Date(timestamp);
    const now = new Date();
    const diff = now.getTime() - date.getTime();
    const days = Math.floor(diff / (1000 * 60 * 60 * 24));

    if (days === 0) {
      return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    } else if (days === 1) {
      return 'Yesterday';
    } else if (days < 7) {
      return date.toLocaleDateString([], { weekday: 'short' });
    } else {
      return date.toLocaleDateString([], { month: 'short', day: 'numeric' });
    }
  };

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="flex items-center justify-between p-4 border-b border-[var(--color-border)]">
        <h2 className="text-sm font-semibold text-[var(--color-text-secondary)] uppercase tracking-wider">
          Conversations
        </h2>
        <div className="flex items-center gap-1">
          <button
            onClick={() => createConversation()}
            className="p-1.5 rounded-lg hover:bg-[var(--color-surface-hover)] text-[var(--color-text-secondary)] hover:text-[var(--color-text)] transition-colors"
            title="New Chat"
          >
            <Plus size={18} />
          </button>
          <button
            onClick={toggleSidebar}
            className="p-1.5 rounded-lg hover:bg-[var(--color-surface-hover)] text-[var(--color-text-secondary)] hover:text-[var(--color-text)] transition-colors lg:hidden"
          >
            <ChevronLeft size={18} />
          </button>
        </div>
      </div>

      {/* Conversation List */}
      <div className="flex-1 overflow-y-auto p-2 space-y-1">
        {conversations.length === 0 ? (
          <div className="text-center py-8 text-[var(--color-text-muted)] text-sm">
            No conversations yet
          </div>
        ) : (
          conversations.map((conversation) => (
            <div
              key={conversation.id}
              onClick={() => selectConversation(conversation.id)}
              className={`sidebar-item group ${
                conversation.id === currentConversationId ? 'active' : ''
              }`}
            >
              <MessageSquare size={16} className="shrink-0" />
              <div className="flex-1 min-w-0">
                <p className="truncate font-medium">{conversation.title}</p>
                <p className="text-xs text-[var(--color-text-muted)]">
                  {conversation.messages.length} messages · {formatDate(conversation.updatedAt)}
                </p>
              </div>
              <button
                onClick={(e) => handleDelete(e, conversation.id)}
                className="opacity-0 group-hover:opacity-100 p-1 rounded hover:bg-red-500/20 hover:text-red-400 text-[var(--color-text-muted)] transition-all"
              >
                <Trash2 size={14} />
              </button>
            </div>
          ))
        )}
      </div>

      {/* Knowledge Bases */}
      <div className="border-t border-[var(--color-border)] p-3 space-y-2">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-semibold text-[var(--color-text-secondary)] uppercase tracking-wider">
            Knowledge
          </h3>
          <button
            onClick={toggleKnowledge}
            className="p-1 rounded-md hover:bg-[var(--color-surface-hover)] text-[var(--color-text-muted)] hover:text-[var(--color-text)] transition-colors"
            title="Manage Knowledge Bases"
          >
            <Database size={14} />
          </button>
        </div>

        {knowledgeBases.length === 0 ? (
          <p className="text-xs text-[var(--color-text-muted)] px-1">
            No knowledge bases yet
          </p>
        ) : (
          <div className="space-y-1">
            <select
              value={currentConversation?.knowledgeBaseId || ''}
              onChange={(e) => {
                if (currentConversation) {
                  updateConversation(currentConversation.id, {
                    knowledgeBaseId: e.target.value || undefined,
                  });
                }
              }}
              disabled={!currentConversation}
              className="w-full text-xs bg-[var(--color-bg)] border border-[var(--color-border)] rounded-lg px-2 py-1.5 text-[var(--color-text)] outline-none focus:ring-1 focus:ring-[var(--color-accent)] disabled:opacity-50"
            >
              <option value="">No knowledge base</option>
              {knowledgeBases.map((base) => (
                <option key={base.id} value={base.id}>
                  {base.name}
                </option>
              ))}
            </select>
            {currentConversation?.knowledgeBaseId && (
              <p className="text-[10px] text-[var(--color-accent)] px-1">
                Using: {knowledgeBases.find((b) => b.id === currentConversation.knowledgeBaseId)?.name}
              </p>
            )}
          </div>
        )}
      </div>

      {/* Footer */}
      <div className="p-4 border-t border-[var(--color-border)]">
        <button
          onClick={() => createConversation()}
          className="w-full btn-primary flex items-center justify-center gap-2"
        >
          <Plus size={18} />
          New Chat
        </button>
      </div>
    </div>
  );
}
