const fetch = require('node-fetch');

export interface OllamaChatRequest {
  model: string;
  messages: { role: 'user' | 'assistant'; content: string }[];
  stream?: boolean;
}

export interface OllamaChatResponse {
  message: { role: 'assistant'; content: string };
}

export async function ollamaChat(
  req: OllamaChatRequest,
  baseUrl: string = 'http://localhost:11434'
): Promise<OllamaChatResponse> {
  const res = await fetch(`${baseUrl}/api/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(req),
  });
  if (!res.ok) {
    throw new Error(`Ollama API error: ${res.status} ${res.statusText}`);
  }
  let text = await res.text();
  // Ollama API may return JSONL (one JSON per line, streaming)
  try {
    // If only one line, parse as JSON
    if (!text.includes('\n')) {
      return JSON.parse(text);
    }
    // Otherwise, parse all lines and collect assistant content
    const lines = text.split(/\r?\n/).filter(Boolean);
    let lastMessage = '';
    for (const line of lines) {
      try {
        const obj = JSON.parse(line);
        if (obj.message && obj.message.content) {
          lastMessage += obj.message.content;
        }
      } catch {}
    }
    return { message: { role: 'assistant', content: lastMessage } };
  } catch (e) {
    throw new Error('Ollama API returned invalid JSON or JSONL. Raw response: ' + text.slice(0, 300));
  }
}
