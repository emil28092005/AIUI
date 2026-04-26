import { useState, useEffect } from 'react';
import { X, RefreshCw, Eye, EyeOff, BarChart3 } from 'lucide-react';
import { useChatStore } from '@/stores/chatStore';
import { fetchModels } from '@/services/api';
import TokenUsagePanel from './TokenUsagePanel';

export default function SettingsModal() {
  const { settings, updateSettings, toggleSettings, closeSettings } = useChatStore();
  const [activeTab, setActiveTab] = useState<'settings' | 'tokens'>('settings');
  const [localSettings, setLocalSettings] = useState(settings);
  const [models, setModels] = useState<string[]>([]);
  const [isLoadingModels, setIsLoadingModels] = useState(false);
  const [showApiKey, setShowApiKey] = useState(false);
  const [error, setError] = useState('');

  const handleSave = () => {
    updateSettings(localSettings);
    toggleSettings();
  };

  const handleLoadModels = async () => {
    if (!localSettings.apiUrl || !localSettings.apiKey) {
      setError('Please fill in API URL and API Key first');
      return;
    }

    setError('');
    setIsLoadingModels(true);

    try {
      const modelList = await fetchModels(localSettings.apiUrl, localSettings.apiKey);
      setModels(modelList);
      if (modelList.length > 0 && !localSettings.model) {
        setLocalSettings((prev) => ({ ...prev, model: modelList[0] }));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load models');
    } finally {
      setIsLoadingModels(false);
    }
  };

  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeSettings();
    };
    document.addEventListener('keydown', handleEscape);
    return () => document.removeEventListener('keydown', handleEscape);
  }, [closeSettings]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="absolute inset-0 bg-black/60 backdrop-blur-sm"
        onClick={toggleSettings}
      />
      <div className="relative bg-[var(--color-surface)] border border-[var(--color-border)] rounded-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto shadow-2xl flex flex-col">
        {/* Header */}
        <div className="flex-shrink-0">
          <div className="flex items-center justify-between p-6 border-b border-[var(--color-border)]">
            <h2 className="text-xl font-semibold text-[var(--color-text)]">Settings</h2>
            <button
              onClick={toggleSettings}
              className="p-2 rounded-lg hover:bg-[var(--color-surface-hover)] text-[var(--color-text-secondary)] hover:text-[var(--color-text)] transition-colors"
            >
              <X size={20} />
            </button>
          </div>

          {/* Tabs */}
          <div className="flex gap-1 px-6 pb-2">
            <button
              onClick={() => setActiveTab('settings')}
              className={`flex-1 px-4 py-2 rounded-t-lg text-sm font-medium transition-colors ${
                activeTab === 'settings'
                  ? 'bg-[var(--color-bg)] text-[var(--color-text)] border-t-2 border-[var(--color-accent)]'
                  : 'text-[var(--color-text-muted)] hover:text-[var(--color-text)]'
              }`}
            >
              Configuration
            </button>
            <button
              onClick={() => setActiveTab('tokens')}
              className={`flex-1 px-4 py-2 rounded-t-lg text-sm font-medium transition-colors ${
                activeTab === 'tokens'
                  ? 'bg-[var(--color-bg)] text-[var(--color-text)] border-t-2 border-[var(--color-accent)]'
                  : 'text-[var(--color-text-muted)] hover:text-[var(--color-text)]'
              }`}
            >
              <div className="flex items-center justify-center gap-1.5">
                <BarChart3 size={14} />
                <span>Token Usage</span>
              </div>
            </button>
          </div>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto">
          {activeTab === 'settings' ? (
            <div className="p-6 space-y-5">
          {error && (
            <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/20 text-red-400 text-sm">
              {error}
            </div>
          )}

          {/* API URL */}
          <div className="space-y-2">
            <label className="text-sm font-medium text-[var(--color-text-secondary)]">
              API Base URL
            </label>
            <input
              type="text"
              value={localSettings.apiUrl}
              onChange={(e) => setLocalSettings((prev) => ({ ...prev, apiUrl: e.target.value }))}
              placeholder="https://api.openai.com/v1"
              className="input-field"
            />
            <p className="text-xs text-[var(--color-text-muted)]">
              e.g. https://api.openai.com/v1 or your local OpenAI-compatible endpoint
            </p>
          </div>

          {/* API Key */}
          <div className="space-y-2">
            <label className="text-sm font-medium text-[var(--color-text-secondary)]">
              API Key
            </label>
            <div className="relative">
              <input
                type={showApiKey ? 'text' : 'password'}
                value={localSettings.apiKey}
                onChange={(e) => setLocalSettings((prev) => ({ ...prev, apiKey: e.target.value }))}
                placeholder="sk-..."
                className="input-field pr-10"
              />
              <button
                onClick={() => setShowApiKey(!showApiKey)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)] hover:text-[var(--color-text)] transition-colors"
              >
                {showApiKey ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </div>

          {/* Model */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-sm font-medium text-[var(--color-text-secondary)]">
                Model
              </label>
              <button
                onClick={handleLoadModels}
                disabled={isLoadingModels}
                className="flex items-center gap-1.5 text-xs text-primary-400 hover:text-primary-300 transition-colors disabled:opacity-50"
              >
                <RefreshCw size={14} className={isLoadingModels ? 'animate-spin' : ''} />
                {isLoadingModels ? 'Loading...' : 'Load models'}
              </button>
            </div>
            {models.length > 0 ? (
              <select
                value={localSettings.model}
                onChange={(e) => setLocalSettings((prev) => ({ ...prev, model: e.target.value }))}
                className="input-field"
              >
                <option value="">Select a model</option>
                {models.map((model) => (
                  <option key={model} value={model}>
                    {model}
                  </option>
                ))}
              </select>
            ) : (
              <input
                type="text"
                value={localSettings.model}
                onChange={(e) => setLocalSettings((prev) => ({ ...prev, model: e.target.value }))}
                placeholder="gpt-4, claude-3-opus, etc."
                className="input-field"
              />
            )}
          </div>

          {/* Temperature */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-sm font-medium text-[var(--color-text-secondary)]">
                Temperature
              </label>
              <span className="text-xs text-[var(--color-text-muted)]">
                {localSettings.temperature}
              </span>
            </div>
            <input
              type="range"
              min="0"
              max="2"
              step="0.1"
              value={localSettings.temperature}
              onChange={(e) =>
                setLocalSettings((prev) => ({ ...prev, temperature: parseFloat(e.target.value) }))
              }
              className="w-full accent-primary-500"
            />
            <div className="flex justify-between text-xs text-[var(--color-text-muted)]">
              <span>Precise (0)</span>
              <span>Balanced (1)</span>
              <span>Creative (2)</span>
            </div>
          </div>

          {/* Max Tokens */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-sm font-medium text-[var(--color-text-secondary)]">
                Max Tokens
              </label>
              <span className="text-xs text-[var(--color-text-muted)]">
                {localSettings.maxTokens}
              </span>
            </div>
            <input
              type="range"
              min="256"
              max="8192"
              step="256"
              value={localSettings.maxTokens}
              onChange={(e) =>
                setLocalSettings((prev) => ({ ...prev, maxTokens: parseInt(e.target.value) }))
              }
              className="w-full accent-primary-500"
            />
          </div>

          {/* System Prompt */}
          <div className="space-y-2">
            <label className="text-sm font-medium text-[var(--color-text-secondary)]">
              System Prompt
            </label>
            <textarea
              value={localSettings.systemPrompt}
              onChange={(e) =>
                setLocalSettings((prev) => ({ ...prev, systemPrompt: e.target.value }))
              }
              placeholder="You are a helpful assistant."
              rows={3}
              className="input-field resize-none"
            />
          </div>

              <hr className="border-[var(--color-border)]" />

              {/* Embedding Model */}
              <div className="space-y-2">
                <label className="text-sm font-medium text-[var(--color-text-secondary)]">
                  Embedding Model
                </label>
                <input
                  type="text"
                  value={localSettings.embeddingModel}
                  onChange={(e) =>
                    setLocalSettings((prev) => ({ ...prev, embeddingModel: e.target.value }))
                  }
                  placeholder="text-embedding-3-small"
                  className="input-field"
                />
                <p className="text-xs text-[var(--color-text-muted)]">
                  Model used for knowledge base embeddings
                </p>
              </div>

              {/* ChromaDB Directory */}
              <div className="space-y-2">
                <label className="text-sm font-medium text-[var(--color-text-secondary)]">
                  ChromaDB Directory
                </label>
                <input
                  type="text"
                  value={localSettings.chromaDir}
                  onChange={(e) =>
                    setLocalSettings((prev) => ({ ...prev, chromaDir: e.target.value }))
                  }
                  placeholder="./data/chromadb"
                  className="input-field"
                />
                <p className="text-xs text-[var(--color-text-muted)]">
                  Path to ChromaDB persistent storage on the server
                </p>
              </div>
            </div>
          ) : (
            <div className="p-6">
              <TokenUsagePanel />
            </div>
          )}
        </div>

        {/* Footer */}
        {activeTab === 'settings' && (
          <div className="flex items-center justify-end gap-3 p-6 border-t border-[var(--color-border)] shrink-0">
            <button
              onClick={toggleSettings}
              className="px-4 py-2 rounded-lg text-[var(--color-text-secondary)] hover:text-[var(--color-text)] hover:bg-[var(--color-surface-hover)] transition-colors"
            >
              Cancel
            </button>
            <button onClick={handleSave} className="btn-primary">
              Save Settings
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
