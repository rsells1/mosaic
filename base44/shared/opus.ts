import { secrets } from 'base44:runtime';

// The director runs on Opus through the user's own API key. Structured answers
// come back through one forced tool call, so the JSON always matches the schema.
export const OPUS_MODEL = 'claude-opus-5-5';

const IMAGE = /\.(png|jpe?g|webp|gif)(\?|$)/i;

export async function askOpus({ prompt, schema, fileUrls = [], maxTokens = 16000 }) {
  const key = secrets.get('ANTHROPIC_API_KEY');
  if (!key) throw new Error('ANTHROPIC_API_KEY is not set');

  const images = fileUrls.filter((url) => /^https:\/\//.test(url) && IMAGE.test(url));
  // A file Opus cannot be handed by link (a PDF, a private file) goes the other way.
  if (images.length !== fileUrls.length) throw new Error('files Opus cannot read by link');

  const content = [
    ...images.map((url) => ({ type: 'image', source: { type: 'url', url } })),
    { type: 'text', text: prompt },
  ];

  const body = {
    model: OPUS_MODEL,
    max_tokens: maxTokens,
    messages: [{ role: 'user', content }],
    ...(schema
      ? {
          tools: [{ name: 'answer', description: 'Return the answer.', input_schema: schema }],
          tool_choice: { type: 'tool', name: 'answer' },
        }
      : {}),
  };

  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'x-api-key': key,
      'anthropic-version': '2023-06-01',
      'content-type': 'application/json',
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(240000),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error?.message || `Opus returned ${res.status}`);

  const blocks = Array.isArray(data.content) ? data.content : [];
  if (schema) {
    const tool = blocks.find((block) => block.type === 'tool_use');
    if (!tool) throw new Error('Opus returned no answer');
    return tool.input;
  }
  return blocks.filter((block) => block.type === 'text').map((block) => block.text).join('');
}