import type { Message, OpenAIMessage, OpenAIStreamChunk, KnowledgeBase } from '@/types';

export async function* streamChatCompletion(
  messages: Message[],
  apiUrl: string,
  apiKey: string,
  model: string,
  temperature: number,
  maxTokens: number,
  systemPrompt: string,
  abortSignal: AbortSignal,
  conversationId?: string
): AsyncGenerator<OpenAIStreamChunk, void, unknown> {
  const formattedMessages: OpenAIMessage[] = [
    { role: 'system', content: systemPrompt },
    ...messages.map((m) => ({ role: m.role, content: m.content }) as OpenAIMessage),
  ];

  const response = await fetch('/api/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      apiUrl,
      apiKey,
      model,
      temperature,
      max_tokens: maxTokens,
      messages: formattedMessages,
      stream: true,
      conversationId,
    }),
    signal: abortSignal,
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.error?.message || `HTTP error! status: ${response.status}`);
  }

  const reader = response.body?.getReader();
  if (!reader) {
    throw new Error('No response body');
  }

  const decoder = new TextDecoder();
  let buffer = '';

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed || trimmed === 'data: [DONE]') continue;
        if (trimmed.startsWith('data: ')) {
          try {
            const data: OpenAIStreamChunk = JSON.parse(trimmed.slice(6));
            yield data;
          } catch {
            // Ignore parse errors for incomplete chunks
          }
        }
      }
    }
  } finally {
    reader.releaseLock();
  }
}

export async function fetchModels(
  apiUrl: string,
  apiKey: string
): Promise<string[]> {
  const response = await fetch('/api/v1/models', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ apiUrl, apiKey }),
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.error?.message || `HTTP error! status: ${response.status}`);
  }

  const data = await response.json();
  return data.models || [];
}

// ===== FILES =====

export async function uploadFiles(files: FileList): Promise<{ files: Array<{ id: string; originalName: string; size: number; mimeType: string; uploadedAt: number }> }> {
  const formData = new FormData();
  for (const file of files) {
    formData.append('files', file);
  }

  const response = await fetch('/api/files/upload', {
    method: 'POST',
    body: formData,
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.error || `Upload failed: ${response.status}`);
  }

  return response.json();
}

export async function listFiles(): Promise<{ files: Array<{ id: string; originalName: string; size: number; uploadedAt: number }> }> {
  const response = await fetch('/api/files');
  if (!response.ok) throw new Error('Failed to list files');
  return response.json();
}

export async function deleteFile(id: string): Promise<void> {
  const response = await fetch(`/api/files/${id}`, { method: 'DELETE' });
  if (!response.ok) throw new Error('Failed to delete file');
}

// ===== KNOWLEDGE BASES =====

export async function listKnowledgeBases(): Promise<{ bases: KnowledgeBase[] }> {
  const response = await fetch('/api/knowledge');
  if (!response.ok) throw new Error('Failed to list knowledge bases');
  return response.json();
}

export async function createKnowledgeBase(name: string, description?: string): Promise<KnowledgeBase> {
  const response = await fetch('/api/knowledge', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, description }),
  });
  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.error || 'Failed to create knowledge base');
  }
  return response.json();
}

export async function deleteKnowledgeBase(id: string): Promise<void> {
  const response = await fetch(`/api/knowledge/${id}`, { method: 'DELETE' });
  if (!response.ok) throw new Error('Failed to delete knowledge base');
}

export async function uploadFileToKnowledge(
  baseId: string,
  file: File,
  apiUrl: string,
  apiKey: string,
  embeddingModel: string
): Promise<{ file: { id: string; originalName: string; size: number; chunkCount: number }; chunks: number }> {
  const formData = new FormData();
  formData.append('file', file);
  formData.append('apiUrl', apiUrl);
  formData.append('apiKey', apiKey);
  formData.append('embeddingModel', embeddingModel);

  const response = await fetch(`/api/knowledge/${baseId}/files`, {
    method: 'POST',
    body: formData,
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.error || 'Failed to upload file to knowledge base');
  }

  return response.json();
}

export async function deleteFileFromKnowledge(baseId: string, fileId: string): Promise<void> {
  const response = await fetch(`/api/knowledge/${baseId}/files/${fileId}`, { method: 'DELETE' });
  if (!response.ok) throw new Error('Failed to delete file from knowledge base');
}

export async function queryKnowledge(
  baseId: string,
  query: string,
  apiUrl: string,
  apiKey: string,
  embeddingModel: string,
  topK = 5
): Promise<{ results: Array<{ text: string; score: number }> }> {
  const response = await fetch(`/api/knowledge/${baseId}/query`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ query, apiUrl, apiKey, embeddingModel, topK }),
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.error || 'Failed to query knowledge base');
  }

  return response.json();
}
