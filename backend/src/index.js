const express = require('express');
const cors = require('cors');
const { ChromaClient } = require('chromadb');
const multer = require('multer');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3002;

// Middleware
app.use(cors());
app.use(express.json());

// File upload config
const uploadDir = path.join(__dirname, '../../data/uploads');
if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadDir),
  filename: (req, file, cb) => {
    const uniqueName = Date.now() + '-' + Math.random().toString(36).substring(2, 8);
    cb(null, uniqueName + path.extname(file.originalname));
  },
});

const upload = multer({ storage });

// In-memory storage for knowledge bases metadata
const knowledgeBases = new Map();
const knowledgeFiles = new Map();
const uploadedFiles = new Map();

// Token usage tracking
const tokenUsageStats = new Map(); // conversationId -> aggregated token stats

// In-memory storage for token usage events
const tokenUsageLog = [];

// Extract token usage from SSE response
function extractTokenUsage(fullResponse) {
  try {
    // Parse the last SSE data block which contains usage info
    const lines = fullResponse.split('\n');
    for (let i = lines.length - 1; i >= 0; i--) {
      const line = lines[i];
      if (line.startsWith('data: ')) {
        const data = line.slice(6).trim();
        if (data === '[DONE]') continue;
        try {
          const parsed = JSON.parse(data);
          if (parsed.usage) {
            return {
              promptTokens: parsed.usage.prompt_tokens || 0,
              completionTokens: parsed.usage.completion_tokens || 0,
              totalTokens: parsed.usage.total_tokens || 0,
            };
          }
        } catch {
          // Not valid JSON, skip
        }
      }
    }
    return null;
  } catch {
    return null;
  }
}

// Global ChromaDB client (recreated per request when path changes)
function getChromaClient(persistDir = './data/chromadb') {
  return new ChromaClient({
    path: `file://${path.resolve(persistDir)}`,
  });
}

// ===== OPENAI PROXY =====

app.post('/api/v1/chat/completions', async (req, res) => {
  try {
    const { apiUrl, apiKey, model, temperature, max_tokens, messages, stream } = req.body;

    if (!apiUrl || !apiKey || !model) {
      return res.status(400).json({ error: { message: 'Missing API configuration' } });
    }

    const url = `${apiUrl.replace(/\/$/, '')}/chat/completions`;
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages,
        temperature,
        max_tokens,
        stream: true,
      }),
    });

    if (!response.ok) {
      const errorData = await response.text();
      return res.status(response.status).json({
        error: { message: `Proxy error: ${response.statusText}. ${errorData}` },
      });
    }

    // Stream the response
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let fullResponse = '';

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      const chunk = decoder.decode(value, { stream: true });
      fullResponse += chunk;
      res.write(chunk);
    }
    res.end();

    // Parse token usage from the final SSE message
    const tokenUsage = extractTokenUsage(fullResponse);
    if (tokenUsage) {
      const usageEntry = {
        timestamp: Date.now(),
        conversationId: req.body.conversationId || 'unknown',
        model,
        promptTokens: tokenUsage.promptTokens,
        completionTokens: tokenUsage.completionTokens,
        totalTokens: tokenUsage.totalTokens,
      };
      tokenUsageLog.push(usageEntry);
      console.log(`Token usage: ${usageEntry.totalTokens} tokens (${usageEntry.promptTokens} prompt, ${usageEntry.completionTokens} completion) for model ${model}`);
    }
  } catch (error) {
    console.error('Proxy error:', error);
    res.status(500).json({
      error: { message: error.message || 'Internal server error' },
    });
  }
});

app.post('/api/v1/models', async (req, res) => {
  try {
    const { apiUrl, apiKey } = req.body;
    if (!apiUrl || !apiKey) {
      return res.status(400).json({ error: { message: 'Missing API configuration' } });
    }

    const url = `${apiUrl.replace(/\/$/, '')}/models`;
    const response = await fetch(url, {
      headers: {
        'Authorization': `Bearer ${apiKey}`,
      },
    });

    if (!response.ok) {
      return res.status(response.status).json({
        error: { message: `Failed to fetch models: ${response.statusText}` },
      });
    }

    const data = await response.json();
    const models = data.data?.map((m) => m.id) || [];
    res.json({ models });
  } catch (error) {
    console.error('Models error:', error);
    res.status(500).json({ error: { message: error.message } });
  }
});

// ===== FILE UPLOADS =====

app.post('/api/files/upload', upload.array('files', 5), (req, res) => {
  try {
    const files = req.files || [];
    const result = files.map((f) => {
      const fileInfo = {
        id: f.filename,
        originalName: f.originalname,
        size: f.size,
        mimeType: f.mimetype,
        uploadedAt: Date.now(),
      };
      uploadedFiles.set(f.filename, fileInfo);
      return fileInfo;
    });
    res.json({ files: result });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.get('/api/files', (req, res) => {
  const files = Array.from(uploadedFiles.values());
  res.json({ files });
});

app.delete('/api/files/:id', (req, res) => {
  const { id } = req.params;
  const fileInfo = uploadedFiles.get(id);
  if (fileInfo) {
    const filePath = path.join(uploadDir, id);
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
    uploadedFiles.delete(id);
  }
  res.json({ success: true });
});

// ===== KNOWLEDGE BASES =====

function chunkText(text, chunkSize = 500, overlap = 50) {
  const chunks = [];
  let start = 0;
  while (start < text.length) {
    const end = Math.min(start + chunkSize, text.length);
    chunks.push(text.slice(start, end));
    start += chunkSize - overlap;
    if (start >= text.length) break;
    // Don't create tiny chunks at the end
    if (text.length - start < chunkSize * 0.3) {
      chunks[chunks.length - 1] = text.slice(chunks.length > 0 ? start - (chunkSize - overlap) : 0);
      break;
    }
  }
  return chunks;
}

async function getEmbeddings(texts, apiUrl, apiKey, model) {
  const url = `${apiUrl.replace(/\/$/, '')}/embeddings`;
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${apiKey}`,
    },
    body: JSON.stringify({ model, input: texts }),
  });

  if (!response.ok) {
    const err = await response.text();
    throw new Error(`Embedding failed: ${response.status} ${err}`);
  }

  const data = await response.json();
  return data.data.map((d) => d.embedding);
}

app.get('/api/knowledge', async (req, res) => {
  const { chromaDir } = req.query;
  try {
    const client = getChromaClient(chromaDir || './data/chromadb');
    // Get all collections to list knowledge bases
    const collections = await client.listCollections();
    const bases = [];

    for (const colName of collections) {
      const kb = knowledgeBases.get(colName);
      if (kb) {
        const files = knowledgeFiles.get(colName) || [];
        const totalChunks = files.reduce((s, f) => s + (f.chunkCount || 0), 0);
        bases.push({
          ...kb,
          documentCount: totalChunks,
          files: files,
        });
      }
    }

    res.json({ bases });
  } catch (error) {
    console.error('List knowledge bases error:', error);
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/knowledge', async (req, res) => {
  const { name, description, chromaDir } = req.body;
  if (!name || !name.trim()) {
    return res.status(400).json({ error: 'Name is required' });
  }

  const id = name.trim().toLowerCase().replace(/[^a-z0-9]/g, '_') + '_' + Date.now();

  try {
    const client = getChromaClient(chromaDir || './data/chromadb');
    await client.getOrCreateCollection({
      name: id,
      metadata: { name: name.trim(), description: description || '', createdAt: Date.now() },
    });

    const kb = {
      id,
      name: name.trim(),
      description: description || '',
      documentCount: 0,
      files: [],
    };

    knowledgeBases.set(id, kb);
    knowledgeFiles.set(id, []);
    res.json(kb);
  } catch (error) {
    console.error('Create knowledge base error:', error);
    res.status(500).json({ error: error.message });
  }
});

app.delete('/api/knowledge/:id', async (req, res) => {
  const { id } = req.params;
  const { chromaDir } = req.query;

  try {
    const client = getChromaClient(chromaDir || './data/chromadb');
    await client.deleteCollection({ name: id });
    knowledgeBases.delete(id);
    knowledgeFiles.delete(id);
    res.json({ success: true });
  } catch (error) {
    console.error('Delete knowledge base error:', error);
    // Even if Chroma throws, clean up our state
    knowledgeBases.delete(id);
    knowledgeFiles.delete(id);
    res.json({ success: true });
  }
});

app.post('/api/knowledge/:id/files', upload.single('file'), async (req, res) => {
  const { id } = req.params;
  const { apiUrl, apiKey, embeddingModel } = req.body;
  const file = req.file;

  if (!file) return res.status(400).json({ error: 'No file uploaded' });
  if (!apiUrl || !apiKey) {
    return res.status(400).json({ error: 'API URL and Key are required for embeddings' });
  }

  try {
    // Read file content
    let text = '';
    if (file.mimetype === 'application/pdf') {
      text = `[PDF file: ${file.originalname}]`; // Simplified; in production use pdf-parse
    } else {
      text = fs.readFileSync(file.path, 'utf-8');
    }

    // Chunk the text
    const chunks = chunkText(text, 500, 50);
    if (chunks.length === 0) {
      return res.status(400).json({ error: 'File is empty or could not be parsed' });
    }

    // Get embeddings
    const embeddings = await getEmbeddings(chunks, apiUrl, apiKey, embeddingModel || 'text-embedding-3-small');

    // Store in ChromaDB
    const client = getChromaClient();
    const collection = await client.getCollection({ name: id });

    const ids = chunks.map((_, i) => `${id}_chunk_${Date.now()}_${i}`);
    const metadatas = chunks.map((chunk, i) => ({
      source: file.originalname,
      chunkIndex: i,
      fileId: file.filename,
    }));

    await collection.add({
      ids,
      embeddings,
      documents: chunks,
      metadatas,
    });

    // Update metadata
    const fileInfo = {
      id: file.filename,
      originalName: file.originalname,
      size: file.size,
      chunkCount: chunks.length,
    };

    const files = knowledgeFiles.get(id) || [];
    files.push(fileInfo);
    knowledgeFiles.set(id, files);

    const kb = knowledgeBases.get(id);
    if (kb) {
      kb.documentCount = (kb.documentCount || 0) + chunks.length;
      kb.files = files;
      knowledgeBases.set(id, kb);
    }

    res.json({ file: fileInfo, chunks: chunks.length });
  } catch (error) {
    console.error('Upload to knowledge base error:', error);
    res.status(500).json({ error: error.message });
  }
});

app.delete('/api/knowledge/:baseId/files/:fileId', async (req, res) => {
  const { baseId, fileId } = req.params;

  try {
    const client = getChromaClient();
    const collection = await client.getCollection({ name: baseId });

    // Find all chunks with this fileId
    const results = await collection.get({
      where: { fileId: { $eq: fileId } },
    });

    if (results.ids.length > 0) {
      await collection.delete({ ids: results.ids });
    }

    // Update metadata
    const files = (knowledgeFiles.get(baseId) || []).filter((f) => f.id !== fileId);
    knowledgeFiles.set(baseId, files);

    const kb = knowledgeBases.get(baseId);
    if (kb) {
      kb.files = files;
      kb.documentCount = files.reduce((s, f) => s + (f.chunkCount || 0), 0);
      knowledgeBases.set(baseId, kb);
    }

    res.json({ success: true });
  } catch (error) {
    console.error('Delete file from knowledge base error:', error);
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/knowledge/:id/query', async (req, res) => {
  const { id } = req.params;
  const { query, apiUrl, apiKey, embeddingModel, topK = 5 } = req.body;

  if (!query) return res.status(400).json({ error: 'Query is required' });
  if (!apiUrl || !apiKey) {
    return res.status(400).json({ error: 'API URL and Key are required' });
  }

  try {
    const [queryEmbedding] = await getEmbeddings([query], apiUrl, apiKey, embeddingModel || 'text-embedding-3-small');

    const client = getChromaClient();
    const collection = await client.getCollection({ name: id });

    const results = await collection.query({
      queryEmbeddings: [queryEmbedding],
      nResults: Math.min(topK, 20),
      include: ['documents', 'distances'],
    });

    const formatted = [];
    if (results.documents[0]) {
      for (let i = 0; i < results.documents[0].length; i++) {
        formatted.push({
          text: results.documents[0][i],
          score: 1 - (results.distances?.[0]?.[i] || 0),
        });
      }
    }

    res.json({ results: formatted });
  } catch (error) {
    console.error('Query knowledge base error:', error);
    res.status(500).json({ error: error.message });
  }
});

// Health check
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Token usage tracking endpoints
app.get('/api/token-usage', (req, res) => {
  try {
    const { period = 'all', conversationId } = req.query;

    let filtered = [...tokenUsageLog];

    if (conversationId) {
      filtered = filtered.filter((e) => e.conversationId === conversationId);
    }

    if (period === 'today') {
      const todayStart = new Date();
      todayStart.setHours(0, 0, 0, 0);
      filtered = filtered.filter((e) => e.timestamp >= todayStart.getTime());
    } else if (period === 'week') {
      const weekStart = new Date();
      weekStart.setDate(weekStart.getDate() - 7);
      filtered = filtered.filter((e) => e.timestamp >= weekStart.getTime());
    }

    const promptTokens = filtered.reduce((sum, e) => sum + e.promptTokens, 0);
    const completionTokens = filtered.reduce((sum, e) => sum + e.completionTokens, 0);
    const totalTokens = filtered.reduce((sum, e) => sum + e.totalTokens, 0);

    // Per-model breakdown
    const modelBreakdown = {};
    filtered.forEach((entry) => {
      if (!modelBreakdown[entry.model]) {
        modelBreakdown[entry.model] = { promptTokens: 0, completionTokens: 0, totalTokens: 0, requestCount: 0 };
      }
      modelBreakdown[entry.model].promptTokens += entry.promptTokens;
      modelBreakdown[entry.model].completionTokens += entry.completionTokens;
      modelBreakdown[entry.model].totalTokens += entry.totalTokens;
      modelBreakdown[entry.model].requestCount += 1;
    });

    res.json({
      summary: { promptTokens, completionTokens, totalTokens, requestCount: filtered.length },
      modelBreakdown,
      history: filtered.slice(-100), // last 100 entries
    });
  } catch (error) {
    console.error('Token usage error:', error);
    res.status(500).json({ error: error.message });
  }
});

app.delete('/api/token-usage', (req, res) => {
  tokenUsageLog.length = 0;
  tokenUsageStats.clear();
  res.json({ success: true });
});

app.listen(PORT, () => {
  console.log(`AIUI Backend running on port ${PORT}`);
  console.log(`Upload directory: ${uploadDir}`);
});
