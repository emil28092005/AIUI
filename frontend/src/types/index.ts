export interface Message {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  timestamp: number;
  isStreaming?: boolean;
  error?: string;
  files?: UploadedFile[];
  thinkContent?: string;
}

export interface Conversation {
  id: string;
  title: string;
  messages: Message[];
  createdAt: number;
  updatedAt: number;
  model?: string;
  knowledgeBaseIds?: string[];
}

export interface ChatSettings {
  apiUrl: string;
  apiKey: string;
  model: string;
  temperature: number;
  maxTokens: number;
  systemPrompt: string;
  chromaDir: string;
  embeddingModel: string;
}

export interface UploadedFile {
  id: string;
  originalName: string;
  size: number;
  mimeType: string;
  uploadedAt: number;
}

export interface KnowledgeBase {
  id: string;
  name: string;
  description: string;
  chromaDir: string;
  files: KnowledgeFile[];
  documentCount: number;
  createdAt: number;
}

export interface KnowledgeFile {
  id: string;
  originalName: string;
  size: number;
  mimeType: string;
  chunkCount: number;
  uploadedAt: number;
}

export interface OpenAIMessage {
  role: 'user' | 'assistant' | 'system';
  content: string;
}

export interface OpenAIStreamChunk {
  id: string;
  object: string;
  created: number;
  model: string;
  choices: Array<{
    index: number;
    delta: {
      role?: string;
      content?: string;
    };
    finish_reason: string | null;
  }>;
}
