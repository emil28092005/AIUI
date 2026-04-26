import express from 'express';
import cors from 'cors';

const app = express();
const PORT = process.env.PORT || 3001;

app.use(cors());
app.use(express.json());

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok' });
});

// Proxy: list models
app.post('/api/v1/models', async (req, res) => {
  try {
    const { apiUrl, apiKey } = req.body;

    if (!apiUrl || !apiKey) {
      return res.status(400).json({ error: { message: 'apiUrl and apiKey are required' } });
    }

    const response = await fetch(`${apiUrl}/models`, {
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      return res.status(response.status).json(errorData);
    }

    const data = await response.json();
    const models = data.data?.map((m) => m.id) || [];
    res.json({ models });
  } catch (error) {
    console.error('Models fetch error:', error);
    res.status(500).json({ error: { message: error.message || 'Internal server error' } });
  }
});

// Proxy: chat completions with streaming
app.post('/api/v1/chat/completions', async (req, res) => {
  try {
    const { apiUrl, apiKey, model, temperature, max_tokens, messages, stream } = req.body;

    if (!apiUrl || !apiKey || !model) {
      return res.status(400).json({ error: { message: 'apiUrl, apiKey, and model are required' } });
    }

    const response = await fetch(`${apiUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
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
      const errorData = await response.json().catch(() => ({}));
      return res.status(response.status).json(errorData);
    }

    // Stream the response back to client
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');

    const reader = response.body.getReader();

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        res.write(Buffer.from(value));
        // Flush to ensure real-time streaming
        if (res.flush) res.flush();
      }
    } catch (err) {
      console.error('Stream read error:', err);
    } finally {
      reader.releaseLock();
    }

    res.end();
  } catch (error) {
    console.error('Chat completion error:', error);
    if (!res.headersSent) {
      res.status(500).json({ error: { message: error.message || 'Internal server error' } });
    } else {
      res.end();
    }
  }
});

app.listen(PORT, () => {
  console.log(`AIUI Backend running on http://localhost:${PORT}`);
});
