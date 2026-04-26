import { useState, useCallback } from 'react';
import { Upload, X, FileText, FileImage, File, FolderOpen } from 'lucide-react';
import type { UploadedFile } from '@/types';

interface FileUploadProps {
  files: UploadedFile[];
  onFilesChange: (files: UploadedFile[]) => void;
  disabled?: boolean;
}

const SKIP_DIRS = /node_modules|\.git|\.next|\.vscode|\.idea|dist|build|__pycache__|\.cache|\.venv|venv|env|target|\.turbo/i;
const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10MB
const MAX_FILES = 50;

function shouldSkip(file: File): boolean {
  // Skip hidden directories by checking webkitRelativePath
  const parts = file.webkitRelativePath?.split('/') || [];
  for (const part of parts) {
    if (part.startsWith('.') || SKIP_DIRS.test(part)) return true;
  }
  return false;
}

export default function FileUpload({ files, onFilesChange, disabled }: FileUploadProps) {
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [progress, setProgress] = useState<{ current: number; total: number } | null>(null);

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    if (!disabled) setIsDragging(true);
  }, [disabled]);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  }, []);

  const handleDrop = useCallback(async (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (disabled) return;

    const droppedFiles = Array.from(e.dataTransfer.files);
    if (droppedFiles.length === 0) return;
    await uploadFiles(droppedFiles);
  }, [disabled]);

  const openFilePicker = () => {
    const input = document.createElement('input');
    input.type = 'file';
    input.multiple = true;
    input.onchange = (e) => {
      const target = e.target as HTMLInputElement;
      if (target.files?.length) {
        uploadFiles(Array.from(target.files));
      }
    };
    input.click();
  };

  const openFolderPicker = () => {
    const input = document.createElement('input');
    input.type = 'file';
    // @ts-ignore
    input.webkitdirectory = true;
    input.multiple = true;
    input.onchange = (e) => {
      const target = e.target as HTMLInputElement;
      if (target.files?.length) {
        const allFiles = Array.from(target.files);
        const filtered = allFiles.filter((f) => !shouldSkip(f));
        if (filtered.length > MAX_FILES) {
          alert(`Too many files. Maximum ${MAX_FILES} allowed. Got ${filtered.length}`);
          uploadFiles(filtered.slice(0, MAX_FILES));
        } else {
          uploadFiles(filtered);
        }
      }
    };
    input.click();
  };

  const uploadFiles = async (fileList: File[]) => {
    if (fileList.length === 0) return;
    setIsUploading(true);
    setProgress({ current: 0, total: fileList.length });

    try {
      const result: UploadedFile[] = [];

      for (let i = 0; i < fileList.length; i++) {
        const file = fileList[i];
        setProgress({ current: i + 1, total: fileList.length });

        if (file.size > MAX_FILE_SIZE) {
          console.warn(`Skipping ${file.name}: ${(file.size / 1024 / 1024).toFixed(1)}MB > ${MAX_FILE_SIZE / 1024 / 1024}MB limit`);
          continue;
        }

        const formData = new FormData();
        formData.append('files', file);

        const response = await fetch('/api/files/upload', {
          method: 'POST',
          body: formData,
        });

        if (!response.ok) throw new Error('Upload failed');
        const data = await response.json();
        result.push(...data.files);
      }

      onFilesChange([...files, ...result]);
    } catch (err) {
      console.error('Upload error:', err);
      alert('Failed to upload files');
    } finally {
      setIsUploading(false);
      setProgress(null);
    }
  };

  const removeFile = (id: string) => {
    onFilesChange(files.filter((f) => f.id !== id));
  };

  const getFileIcon = (mimeType: string) => {
    if (mimeType.startsWith('image/')) return <FileImage size={14} />;
    if (mimeType === 'application/pdf' || mimeType.includes('document')) return <FileText size={14} />;
    return <File size={14} />;
  };

  const formatSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  return (
    <div className="space-y-2">
      {/* Attached files */}
      {files.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {files.map((file) => (
            <div
              key={file.id}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[var(--color-surface)] border border-[var(--color-border)] text-xs"
            >
              <span className="text-[var(--color-text-secondary)]">
                {getFileIcon(file.mimeType)}
              </span>
              <span className="text-[var(--color-text)] max-w-[120px] truncate">
                {file.originalName}
              </span>
              <span className="text-[var(--color-text-muted)]">
                {formatSize(file.size)}
              </span>
              <button
                onClick={() => removeFile(file.id)}
                className="ml-1 text-[var(--color-text-muted)] hover:text-red-400 transition-colors"
              >
                <X size={12} />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Buttons row */}
      <div className="flex gap-2">
        <button
          onClick={openFilePicker}
          disabled={disabled || isUploading}
          className="flex-1 flex items-center justify-center gap-2 px-3 py-2 rounded-lg border border-[var(--color-border)] text-xs text-[var(--color-text-muted)] hover:text-[var(--color-text)] hover:bg-[var(--color-surface-hover)] transition-colors disabled:opacity-50"
        >
          <Upload size={14} />
          <span>Select files</span>
        </button>
        <button
          onClick={openFolderPicker}
          disabled={disabled || isUploading}
          className="flex-1 flex items-center justify-center gap-2 px-3 py-2 rounded-lg border border-[var(--color-border)] text-xs text-[var(--color-text-muted)] hover:text-[var(--color-text)] hover:bg-[var(--color-surface-hover)] transition-colors disabled:opacity-50"
        >
          <FolderOpen size={14} />
          <span>Select folder</span>
        </button>
      </div>

      {/* Drop zone */}
      <div
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={`w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg border border-dashed text-xs transition-all
          ${isDragging
            ? 'border-[var(--color-accent)] bg-[var(--color-accent)]/10 text-[var(--color-accent)]'
            : 'border-[var(--color-border)] text-[var(--color-text-muted)]'
          }
          ${disabled ? 'opacity-50' : ''}
        `}
      >
        {isUploading && progress ? (
          <span className="animate-pulse">Uploading {progress.current}/{progress.total}...</span>
        ) : isUploading ? (
          <span className="animate-pulse">Uploading...</span>
        ) : (
          <>
            <Upload size={14} />
            <span>Or drop files here</span>
          </>
        )}
      </div>
    </div>
  );
}
