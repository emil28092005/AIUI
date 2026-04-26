import { useState, useEffect, useRef } from 'react';
import { X, Plus, Trash2, Upload, BookOpen, FileText, Database, ChevronDown, ChevronUp, FolderOpen, AlertCircle } from 'lucide-react';
import { useChatStore } from '@/stores/chatStore';

interface FileResult {
  id: string;
  originalName: string;
  size: number;
  chunkCount?: number;
}


export default function KnowledgePanel() {
  const { settings, toggleKnowledge, isKnowledgeOpen, setKnowledgeBases, knowledgeBases, removeKnowledgeBase } = useChatStore();
  const [newName, setNewName] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [isCreating, setIsCreating] = useState(false);
  const [expandedBase, setExpandedBase] = useState<string | null>(null);
  const [uploadingBase, setUploadingBase] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [folderLoading, setFolderLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isKnowledgeOpen) loadBases();
  }, [isKnowledgeOpen]);

  const loadBases = async () => {
    try {
      setError(null);
      const res = await fetch('/api/knowledge');
      if (!res.ok) throw new Error('Failed to load');
      const data = await res.json();
      setKnowledgeBases(data.bases || []);
    } catch (err) {
      console.error('Failed to load knowledge bases:', err);
      setError('Could not connect to knowledge base service. Is the backend running?');
      setKnowledgeBases([]);
    }
  };

  const handleCreate = async () => {
    if (!newName.trim()) return;
    setLoading(true);
    try {
      const res = await fetch('/api/knowledge', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: newName.trim(), description: newDesc.trim() }),
      });
      const base = await res.json();
      if (base.error) throw new Error(base.error);
      setKnowledgeBases([...knowledgeBases, base]);
      setNewName('');
      setNewDesc('');
      setIsCreating(false);
    } catch (err: any) {
      setError(err.message || 'Failed to create knowledge base');
    } finally {
      setLoading(false);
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

  const handleUploadFile = async (baseId: string, e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files?.[0]) return;
    const file = e.target.files[0];
    setUploadingBase(baseId);
    setError(null);

    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('apiUrl', settings.apiUrl);
      formData.append('apiKey', settings.apiKey);
      formData.append('embeddingModel', settings.embeddingModel);

      const res = await fetch(`/api/knowledge/${baseId}/files`, {
        method: 'POST',
        body: formData,
      });

      if (!res.ok) throw new Error('Upload failed');
      const data = await res.json();

      const updated = knowledgeBases.map((b) =>
        b.id === baseId
          ? { ...b, files: [...b.files, data.file], documentCount: (b.documentCount || 0) + data.chunks }
          : b
      );
      setKnowledgeBases(updated);
    } catch (err) {
      setError('Failed to upload file. Make sure API settings are configured.');
    } finally {
      setUploadingBase(null);
      e.target.value = '';
    }
  };

  const handleUploadFolder = async (baseId: string, e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    setFolderLoading(true);
    setError(null);

    // For browser folder upload, we can't get the actual folder path.
    // Instead, upload all files from the file picker using webkitdirectory.
    const formData = new FormData();
    Array.from(files).forEach((f) => formData.append('files', f));
    formData.append('apiUrl', settings.apiUrl);
    formData.append('apiKey', settings.apiKey);
    formData.append('embeddingModel', settings.embeddingModel);

    try {
      // Use a batch upload approach — upload files one by one
      const uploaded: FileResult[] = [];
      const errors: string[] = [];

      for (const file of Array.from(files)) {
        const singleForm = new FormData();
        singleForm.append('file', file);
        singleForm.append('apiUrl', settings.apiUrl);
        singleForm.append('apiKey', settings.apiKey);
        singleForm.append('embeddingModel', settings.embeddingModel);

        try {
          const res = await fetch(`/api/knowledge/${baseId}/files`, {
            method: 'POST',
            body: singleForm,
          });
          if (!res.ok) throw new Error('Failed');
          const data = await res.json();
          uploaded.push(data.file);
        } catch {
          errors.push(file.name);
        }
      }

      if (uploaded.length > 0) {
        await loadBases();
      }

      if (errors.length > 0) {
        setError(`${errors.length} files failed to upload out of ${files.length}`);
      }
    } catch (err) {
      setError('Folder upload failed');
    } finally {
      setFolderLoading(false);
      e.target.value = '';
    }
  };

  const handleDeleteFile = async (baseId: string, fileId: string) => {
    try {
      await fetch(`/api/knowledge/${baseId}/files/${fileId}`, { method: 'DELETE' });
      const updated = knowledgeBases.map((b) =>
        b.id === baseId
          ? {
              ...b,
              files: b.files.filter((f) => f.id !== fileId),
              documentCount: b.files.filter((f) => f.id !== fileId).reduce((s, f) => s + (f.chunkCount || 0), 0),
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
          <button
            onClick={toggleKnowledge}
            className="p-2 rounded-lg hover:bg-[var(--color-surface-hover)] text-[var(--color-text-secondary)] hover:text-[var(--color-text)] transition-colors"
          >
            <X size={20} />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {/* Error */}
          {error && (
            <div className="flex items-center gap-2 px-4 py-3 rounded-lg bg-red-500/10 border border-red-500/20 text-red-400 text-sm">
              <AlertCircle size={16} />
              {error}
              <button onClick={() => setError(null)} className="ml-auto text-red-400 hover:text-red-300">
                <X size={14} />
              </button>
            </div>
          )}

          {/* Create new */}
          {!isCreating ? (
            <button
              onClick={() => setIsCreating(true)}
              className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded-xl border-2 border-dashed border-[var(--color-border)] text-[var(--color-text-muted)] hover:border-[var(--color-accent)] hover:text-[var(--color-accent)] transition-colors"
            >
              <Plus size={18} />
              <span className="text-sm font-medium">Create Knowledge Base</span>
            </button>
          ) : (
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
              <div className="flex gap-2">
                <button
                  onClick={handleCreate}
                  disabled={loading || !newName.trim()}
                  className="btn-primary flex-1"
                >
                  {loading ? 'Creating...' : 'Create'}
                </button>
                <button
                  onClick={() => { setIsCreating(false); setNewName(''); setNewDesc(''); }}
                  className="px-4 py-2 rounded-lg text-[var(--color-text-secondary)] hover:text-[var(--color-text)] hover:bg-[var(--color-surface-hover)] transition-colors"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          {/* List */}
          {knowledgeBases.length === 0 ? (
            <div className="text-center py-12 text-[var(--color-text-muted)]">
              <BookOpen size={40} className="mx-auto mb-3 opacity-40" />
              <p className="text-sm">No knowledge bases yet</p>
              <p className="text-xs mt-1">Create one to start adding documents</p>
            </div>
          ) : (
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

                      {/* Files */}
                      {base.files && base.files.length > 0 && (
                        <div className="space-y-1.5">
                          {base.files.map((file) => (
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

                      {/* Upload buttons */}
                      <div className="flex gap-2">
                        <label className={`flex-1 flex items-center justify-center gap-2 px-3 py-2 rounded-lg border border-dashed border-[var(--color-border)] text-xs text-[var(--color-text-muted)] hover:border-[var(--color-accent)] hover:text-[var(--color-accent)] transition-colors cursor-pointer ${uploadingBase === base.id ? 'opacity-50' : ''}`}>
                          {uploadingBase === base.id ? (
                            <span className="animate-pulse">Processing...</span>
                          ) : (
                            <>
                              <Upload size={14} />
                              <span>Upload file</span>
                            </>
                          )}
                          <input
                            type="file"
                            ref={fileInputRef}
                            accept=".txt,.md,.pdf,.docx,.json,.csv,.js,.ts,.html,.css"
                            onChange={(e) => handleUploadFile(base.id, e)}
                            disabled={uploadingBase === base.id || folderLoading}
                            className="hidden"
                          />
                        </label>
                        <label className={`flex-1 flex items-center justify-center gap-2 px-3 py-2 rounded-lg border border-dashed border-[var(--color-border)] text-xs text-[var(--color-text-muted)] hover:border-green-500 hover:text-green-500 transition-colors cursor-pointer ${folderLoading ? 'opacity-50' : ''}`}>
                          {folderLoading ? (
                            <span className="animate-pulse">Scanning folder...</span>
                          ) : (
                            <>
                              <FolderOpen size={14} />
                              <span>Upload folder</span>
                            </>
                          )}
                          <input
                            type="file"
                            ref={folderInputRef}
                            // @ts-ignore — webkitdirectory is non-standard but widely supported
                            webkitdirectory=""
                            directory=""
                            multiple
                            onChange={(e) => handleUploadFolder(base.id, e)}
                            disabled={uploadingBase === base.id || folderLoading}
                            className="hidden"
                          />
                        </label>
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
