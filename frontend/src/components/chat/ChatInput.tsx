import { useState, useRef, useCallback } from 'react';
import { Send, Square, Paperclip } from 'lucide-react';
import { useChatStore } from '@/stores/chatStore';
import FileUpload from './FileUpload';
import type { UploadedFile } from '@/types';

interface ChatInputProps {
  onSend: (message: string, files: UploadedFile[]) => void;
  onStop: () => void;
  disabled?: boolean;
}

export default function ChatInput({ onSend, onStop, disabled }: ChatInputProps) {
  const [input, setInput] = useState('');
  const [files, setFiles] = useState<UploadedFile[]>([]);
  const [showUpload, setShowUpload] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const { isLoading } = useChatStore();

  const handleSubmit = useCallback(() => {
    if ((!input.trim() && files.length === 0) || isLoading) return;
    onSend(input, files);
    setInput('');
    setFiles([]);
    setShowUpload(false);
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
    }
  }, [input, isLoading, files, onSend]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  const handleInput = (e: React.FormEvent<HTMLTextAreaElement>) => {
    const target = e.currentTarget;
    target.style.height = 'auto';
    target.style.height = Math.min(target.scrollHeight, 200) + 'px';
  };

  return (
    <div className="border-t border-[var(--color-border)] bg-[var(--color-bg)] p-4">
      <div className="max-w-4xl mx-auto space-y-2">
        {disabled && (
          <div className="mb-2 text-xs text-center text-amber-400 bg-amber-400/10 rounded-lg py-2 px-3">
            Please configure API settings (URL, Key, and Model) in the settings menu to start chatting
          </div>
        )}

        {/* File upload area */}
        {showUpload && (
          <FileUpload
            files={files}
            onFilesChange={setFiles}
            disabled={disabled || isLoading}
          />
        )}

        <div className="flex items-end gap-2 bg-[var(--color-surface)] border border-[var(--color-border)] rounded-2xl p-2 focus-within:ring-2 focus-within:ring-primary-500/50 focus-within:border-primary-500 transition-all">
          <button
            onClick={() => setShowUpload(!showUpload)}
            className="p-2.5 rounded-xl text-[var(--color-text-muted)] hover:text-[var(--color-text)] hover:bg-[var(--color-surface-hover)] transition-colors shrink-0"
            title="Attach files"
          >
            <Paperclip size={18} />
          </button>

          <textarea
            ref={textareaRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            onInput={handleInput}
            placeholder={disabled ? 'Configure API settings first...' : 'Type a message...'}
            disabled={disabled || isLoading}
            rows={1}
            className="flex-1 bg-transparent border-none outline-none resize-none px-3 py-2 text-[var(--color-text)] placeholder-[var(--color-text-muted)] max-h-[200px] min-h-[40px] disabled:opacity-50"
          />

          {isLoading ? (
            <button
              onClick={onStop}
              className="p-2.5 rounded-xl bg-red-500/20 text-red-400 hover:bg-red-500/30 transition-colors shrink-0"
              title="Stop generating"
            >
              <Square size={18} fill="currentColor" />
            </button>
          ) : (
            <button
              onClick={handleSubmit}
              disabled={(!input.trim() && files.length === 0) || disabled}
              className="p-2.5 rounded-xl bg-[var(--color-accent)] text-white hover:bg-[var(--color-accent-hover)] disabled:opacity-50 disabled:cursor-not-allowed transition-colors shrink-0"
              title="Send message"
            >
              <Send size={18} />
            </button>
          )}
        </div>

        <p className="text-center text-xs text-[var(--color-text-muted)] mt-1">
          Press Enter to send, Shift+Enter for new line
        </p>
      </div>
    </div>
  );
}
