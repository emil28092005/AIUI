import { useState, useEffect, useCallback } from 'react';
import { X, Plus, Trash2, Upload, BookOpen, FileText, Database, ChevronDown, ChevronUp, FolderOpen, AlertCircle, RefreshCw, FolderSearch } from 'lucide-react';
import { useChatStore } from '@/stores/chatStore';

interface FileResult {
  id: string;
  originalName: string;
  size: number;
  chunkCount?: number;
}

const SKIP_DIRS = /node_modules|\.git|\.next|\.vscode|\.idea|dist|build|__pycache__|\.cache|\.venv|venv|env|target|\.turbo/i;
const MAX_FILES = 50;

function shouldSkip(file: File): boolean {
  const parts = file.webkitRelativePath?.split('/') || [];
  for (const part of parts) {
    if (part.startsWith('.') || SKIP_DIRS.test(part)) return true;
  }
  return false;
}

export default function KnowledgePanel() {
  const { settings, toggleKnowledge, isKnowledgeOpen, setKnowledgeBases, knowledgeBases, removeKnowledgeBase } = useChatStore();
  const [newName, setNewName] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newChromaDir, setNewChromaDir] = useState('/data/chromadb');
  const [isCreating, setIsCreating] = useState(false);
  const [expandedBase, setExpandedBase] = useState<string | null>(null);
  const [uploadingBase, setUploadingBase] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [folderLoading, setFolderLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isBackendReady, setIsBackendReady] = useState(true);

  const loadBases = useCallback(async () => {
    try {
      setError(null);
      const res = await fetch('/api/knowledge');
      if (!res.ok) {
        if (res.status === 500) {
          setIsBackendReady(false);
          throw new Error('Knowledge service not available. Make sure ChromaDB is running.');
        }
        throw new Error('Failed to load');
      }
      setIsBackendReady(true);
      const data = await res.json();
      setKnowledgeBases(data.bases || []);
    } catch (err: any) {
      console.error('Failed to load knowledge bases:', err);
      setError(err.message || 'Could not connect to knowledge base service.');
      setKnowledgeBases([]);
    }
  }, [setKnowledgeBases]);

  useEffect(() => {
    if (isKnowledgeOpen) loadBases();
  }, [isKnowledgeOpen, loadBases]);

  const handleCreate = async () => {
    if (!newName.trim()) return;
    setLoading(true);
    try {
      const res = await fetch('/api/knowledge', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: newName.trim(), description: newDesc.trim(), chromaDir: newChromaDir.trim() || '/data/chromadb' }),
      });
      const base = await res.json();
      if (base.error) throw new Error(base.error);
      setKnowledgeBases([...knowledgeBases, base]);
      setNewName('');
      setNewDesc('');
      setNewChromaDir('/data/chromadb');
      setIsCreating(false);
    } catch (err: any) {
      setError(err.message || 'Failed to create knowledge base');
    } finally {
      setLoading(false);
    }
  };

  const openCreateFolderPicker = () => {
    const input = document.createElement('input');
    input.type = 'file';
    // @ts-ignore
    input.webkitdirectory = true;
    input.multiple = true;
    input.onchange = (e) => {
      const target = e.target as HTMLInputElement;
      if (target.files?.length) {
        const allFiles = Array.from(target.files).filter(f => !shouldSkip(f));
        handleCreateFromFiles(allFiles);
      }
    };
    input.click();
  };

  const handleCreateFromFiles = async (files: File[]) => {
    if (!files.length) return;
    setFolderLoading(true);
    setError(null);

    try {
      const folderName = files[0].webkitRelativePath?.split('/')[0] || 'New Knowledge Base';
      const res = await fetch('/api/knowledge', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: folderName, description: `From folder with ${files.length} files`, chromaDir: '/data/chromadb' }),
      });
      const base = await res.json();
      if (base.error) throw new Error(base.error);

      for (const file of files.slice(0, MAX_FILES)) {
        const form = new FormData();
        form.append('file', file);
        form.append('apiUrl', settings.apiUrl);
        form.append('apiKey', settings.apiKey);
        form.append('embeddingModel', settings.embeddingModel);
        try {
          await fetch(`/api/knowledge/${base.id}/files`, { method: 'POST', body: form });
        } catch { /* ignore single failures */ }
      }

      await loadBases();
    } catch (err: any) {
      setError(err.message || 'Folder upload failed');
    } finally {
      setFolderLoading(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Delete this knowledge base?')) return;
    try {
      await fetch(`/api/knowledge/${id}`, { method: 'DELETE' });
      removeKnowledgeBase(id);
    } catch (err) {
      setError('Failed to delete knowledge base');
    }
  };

  const openFilePicker = (baseId: string) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.multiple = true;
    input.onchange = (e) => {
      const target = e.target as HTMLInputElement;
      if (target.files?.length) {
        handleUploadFiles(baseId, Array.from(target.files));
      }
    };
    input.click();
  };

  const openFolderPicker = (baseId: string) => {
    const input = document.createElement('input');
    input.type = 'file';
    // @ts-ignore
    input.webkitdirectory = true;
    input.multiple = true;
    input.onchange = (e) => {
      const target = e.target as HTMLInputElement;
      if (target.files?.length) {
        const allFiles = Array.from(target.files).filter(f => !shouldSkip(f));
        handleUploadFiles(baseId, allFiles);
      }
    };
    input.click();
  };

  const handleUploadFiles = async (baseId: string, files: File[]) => {
    if (!files.length) return;
    setUploadingBase(baseId);
    setError(null);

    for (const file of files.slice(0, MAX_FILES)) {
      const form = new FormData();
      form.append('file', file);
      form.append('apiUrl', settings.apiUrl);
      form.append('apiKey', settings.apiKey);
      form.append('embeddingModel', settings.embeddingModel);
      try {
        await fetch(`/api/knowledge/${baseId}/files`, { method: 'POST', body: form });
      } catch { /* ignore */ }
    }

    setUploadingBase(null);
    await loadBases();
  };

  const handleScanLocalFolder = async (baseId: string) => {
    const folderPath = prompt('Enter absolute folder path on server to scan:');
    if (!folderPath) return;
    setUploadingBase(baseId);
    setError(null);
    try {
      const res = await fetch(`/api/knowledge/${baseId}/scan`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ folderPath, apiUrl: settings.apiUrl, apiKey: settings.apiKey, embeddingModel: settings.embeddingModel }),
      });
      if (!res.ok) throw new Error('Scan failed');
      await loadBases();
    } catch (err: any) {
      setError(err.message || 'Failed to scan folder');
    } finally {
      setUploadingBase(null);
    }
  };

  const handleDeleteFile = async (baseId: string, fileId: string) => {
    try {
      await fetch(`/api/knowledge/${baseId}/files/${fileId}`, { method: 'DELETE' });
      const updated = knowledgeBases.map((b) =>
        b.id === baseId
          ? {
              ...b,
              files: b.files.filter((f: any) => f.id !== fileId),
              documentCount: b.files.filter((f: any) => f.id !== fileId).reduce((s: number, f: any) => s + (f.chunkCount || 0), 0),
            }
          : b
      );
      setKnowledgeBases(updated);
    } catch (err) {
      setError('Failed to delete file');
    }
  };

  if (!isKnowledgeOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={toggleKnowledge} />
      <div className="relative bg-[var(--color-surface)] border border-[var(--color-border)] rounded-2xl w-full max-w-2xl max-h-[85vh] overflow-hidden shadow-2xl flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b border-[var(--color-border)] shrink-0">
          <div className="flex items-center gap-2.5">
            <Database size={20} className="text-[var(--color-accent)]" />
            <h2 className="text-lg font-semibold text-[var(--color-text)]">Knowledge Bases</h2>
          </div>
          <div className="flex items-center gap-1">
            <button
              onClick={loadBases}
              className="p-2 rounded-lg hover:bg-[var(--color-surface-hover)] text-[var(--color-text-secondary)] hover:text-[var(--color-text)] transition-colors"
              title="Refresh"
            >
              <RefreshCw size={16} />
            </button>
            <button
              onClick={toggleKnowledge}
              className="p-2 rounded-lg hover:bg-[var(--color-surface-hover)] text-[var(--color-text-secondary)] hover:text-[var(--color-text)] transition-colors"
            >
              <X size={20} />
            </button>
          </div>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {error && (
            <div className="flex items-center gap-2 px-4 py-3 rounded-lg bg-red-500/10 border border-red-500/20 text-red-400 text-sm">
              <AlertCircle size={16} />
              {error}
              <button onClick={() => setError(null)} className="ml-auto text-red-400 hover:text-red-300">
                <X size={14} />
              </button>
            </div>
          )}

          {!isCreating && isBackendReady && (
            <div className="flex gap-2">
              <button
                onClick={() => setIsCreating(true)}
                className="flex-1 flex items-center justify-center gap-2 px-4 py-3 rounded-xl border-2 border-dashed border-[var(--color-border)] text-[var(--color-text-muted)] hover:border-[var(--color-accent)] hover:text-[var(--color-accent)] transition-colors"
              >
                <Plus size={18} />
                <span className="text-sm font-medium">Create empty base</span>
              </button>
              <button
                onClick={openCreateFolderPicker}
                disabled={folderLoading}
                className="flex-1 flex items-center justify-center gap-2 px-4 py-3 rounded-xl border-2 border-dashed border-[var(--color-border)] text-[var(--color-text-muted)] hover:border-green-500 hover:text-green-500 transition-colors disabled:opacity-50"
              >
                {folderLoading ? (
                  <span className="text-sm font-medium animate-pulse">Processing...</span>
                ) : (
                  <>
                    <FolderOpen size={18} />
                    <span className="text-sm font-medium">Create from folder</span>
                  </>
                )}
              </button>
            </div>
          )}

          {isCreating && (
            <div className="space-y-3 p-4 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)]">
              <input
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Name"
                className="input-field"
              />
              <input
                type="text"
                value={newDesc}
                onChange={(e) => setNewDesc(e.target.value)}
                placeholder="Description (optional)"
                className="input-field"
              />
              <div className="space-y-1">
                <label className="text-xs text-[var(--color-text-muted)]">ChromaDB path</label>
                <input
                  type="text"
                  value={newChromaDir}
                  onChange={(e) => setNewChromaDir(e.target.value)}
                  placeholder="/data/chromadb"
                  className="input-field text-sm"
                />
                <p className="text-[10px] text-[var(--color-text-muted)]">
                  Path inside the ChromaDB container where this base will be stored
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  onClick={handleCreate}
                  disabled={loading || !newName.trim()}
                  className="btn-primary flex-1"
                >
                  {loading ? 'Creating...' : 'Create'}
                </button>
                <button
                  onClick={() => { setIsCreating(false); setNewName(''); setNewDesc(''); setNewChromaDir('/data/chromadb'); }}
                  className="px-4 py-2 rounded-lg text-[var(--color-text-secondary)] hover:text-[var(--color-text)] hover:bg-[var(--color-surface-hover)] transition-colors"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          {!isBackendReady && (
            <div className="text-center py-12 text-[var(--color-text-muted)]">
              <AlertCircle size={40} className="mx-auto mb-3 opacity-40" />
              <p className="text-sm">Knowledge base service unavailable</p>
              <p className="text-xs mt-1">Make sure ChromaDB is running</p>
              <button
                onClick={loadBases}
                className="mt-4 px-4 py-2 rounded-lg bg-[var(--color-accent)] text-white text-sm hover:bg-[var(--color-accent-hover)] transition-colors"
              >
                Retry
              </button>
            </div>
          )}

          {isBackendReady && knowledgeBases.length === 0 ? (
            <div className="text-center py-12 text-[var(--color-text-muted)]">
              <BookOpen size={40} className="mx-auto mb-3 opacity-40" />
              <p className="text-sm">No knowledge bases yet</p>
              <p className="text-xs mt-1">Create one to start adding documents</p>
            </div>
          ) : isBackendReady && (
            <div className="space-y-3">
              {knowledgeBases.map((base) => (
                <div
                  key={base.id}
                  className="rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] overflow-hidden"
                >
                  <div className="flex items-center justify-between px-4 py-3">
                    <button
                      onClick={() => setExpandedBase(expandedBase === base.id ? null : base.id)}
                      className="flex items-center gap-2 text-left flex-1 min-w-0"
                    >
                      {expandedBase === base.id ? (
                        <ChevronUp size={16} className="text-[var(--color-text-muted)] shrink-0" />
                      ) : (
                        <ChevronDown size={16} className="text-[var(--color-text-muted)] shrink-0" />
                      )}
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-[var(--color-text)] truncate">
                          {base.name}
                        </p>
                        <p className="text-xs text-[var(--color-text-muted)]">
                          {base.documentCount || 0} chunks · {base.files?.length || 0} files
                          {base.chromaDir ? ` · ${base.chromaDir}` : ''}
                        </p>
                      </div>
                    </button>
                    <button
                      onClick={() => handleDelete(base.id)}
                      className="p-1.5 rounded-lg text-[var(--color-text-muted)] hover:text-red-400 hover:bg-red-500/10 transition-colors shrink-0"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>

                  {expandedBase === base.id && (
                    <div className="px-4 pb-4 border-t border-[var(--color-border)] pt-3 space-y-3">
                      {base.description && (
                        <p className="text-xs text-[var(--color-text-muted)]">{base.description}</p>
                      )}
                      <p className="text-[10px] text-[var(--color-text-muted)] font-mono">
                        ChromaDB: {base.chromaDir || '/data/chromadb'}
                      </p>

                      {base.files && base.files.length > 0 && (
                        <div className="space-y-1.5">
                          {base.files.map((file: any) => (
                            <div
                              key={file.id}
                              className="flex items-center justify-between px-3 py-2 rounded-lg bg-[var(--color-surface)] text-xs"
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <FileText size={12} className="text-[var(--color-text-secondary)] shrink-0" />
                                <span className="text-[var(--color-text)] truncate">
                                  {file.originalName}
                                </span>
                                <span className="text-[var(--color-text-muted)] shrink-0">
                                  ({file.chunkCount || 0} chunks)
                                </span>
                              </div>
                              <button
                                onClick={() => handleDeleteFile(base.id, file.id)}
                                className="p-1 rounded text-[var(--color-text-muted)] hover:text-red-400 transition-colors shrink-0"
                              >
                                <Trash2 size={12} />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}

                      <div className="flex gap-2 flex-wrap">
                        <button
                          onClick={() => openFilePicker(base.id)}
                          disabled={uploadingBase === base.id}
                          className="flex-1 min-w-[80px] flex items-center justify-center gap-2 px-3 py-2 rounded-lg border border-dashed border-[var(--color-border)] text-xs text-[var(--color-text-muted)] hover:border-[var(--color-accent)] hover:text-[var(--color-accent)] transition-colors disabled:opacity-50"
                        >
                          <Upload size={14} />
                          <span>Upload file</span>
                        </button>
                        <button
                          onClick={() => openFolderPicker(base.id)}
                          disabled={uploadingBase === base.id}
                          className="flex-1 min-w-[80px] flex items-center justify-center gap-2 px-3 py-2 rounded-lg border border-dashed border-[var(--color-border)] text-xs text-[var(--color-text-muted)] hover:border-green-500 hover:text-green-500 transition-colors disabled:opacity-50"
                        >
                          <FolderOpen size={14} />
                          <span>Upload folder</span>
                        </button>
                        <button
                          onClick={() => handleScanLocalFolder(base.id)}
                          disabled={uploadingBase === base.id}
                          className="flex-1 min-w-[80px] flex items-center justify-center gap-2 px-3 py-2 rounded-lg border border-dashed border-[var(--color-border)] text-xs text-[var(--color-text-muted)] hover:border-blue-500 hover:text-blue-500 transition-colors disabled:opacity-50"
                        >
                          <FolderSearch size={14} />
                          <span>Scan server</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
