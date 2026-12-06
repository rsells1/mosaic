import { secrets } from 'base44:runtime';

// The planner and script writer run on Claude through the user's own API key —
// Sonnet, which writes campaigns as well as Opus here at well under half the price. Structured answers
// come back through an `answer` tool. This model refuses a forced tool choice,
// so the prompt asks for the call, and the reply is checked for it: a reply that
// skipped the tool is read as JSON text, or the question is asked once more.
export const OPUS_MODEL = 'claude-sonnet-5-5';

const IMAGE = /\.(png|jpe?g|webp|gif)(\?|$)/i;

function jsonIn(text) {
  const raw = String(text || '').trim();
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i)?.[1];
  const candidate = fenced || raw.slice(raw.indexOf('{'), raw.lastIndexOf('}') + 1);
  if (!candidate) return null;
  try {
    return JSON.parse(candidate);
  } catch {
    return null;
  }
}

async function call(body, key) {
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
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(data?.error?.message || `Opus returned ${res.status}`);
  return data;
}

export async function askOpus({ prompt, schema, fileUrls = [], maxTokens = 16000 }) {
  let key = '';
  try {
    key = secrets.get('ANTHROPIC_API_KEY') || '';
  } catch {
    key = '';
  }
  if (!key) throw new Error('ANTHROPIC_API_KEY is not set');

  const images = fileUrls.filter((url) => /^https:\/\//.test(url) && IMAGE.test(url));
  // A file Opus cannot be handed by link (a PDF, a private file) goes the other way.
  if (images.length !== fileUrls.length) throw new Error('files Opus cannot read by link');

  const content = [
    ...images.map((url) => ({ type: 'image', source: { type: 'url', url } })),
    {
      type: 'text',
      text: schema ? `${prompt}\n\nGive your answer by calling the \`answer\` tool once, with every field filled in.` : prompt,
    },
  ];

  const body = {
    model: OPUS_MODEL,
    max_tokens: maxTokens,
    output_config: { effort: 'medium' },
    messages: [{ role: 'user', content }],
    ...(schema
      ? { tools: [{ name: 'answer', description: 'Return the finished answer.', input_schema: schema }], tool_choice: { type: 'auto' } }
      : {}),
  };

  for (let attempt = 0; attempt < 2; attempt += 1) {
    const data = await call(body, key);
    if (data.stop_reason === 'refusal') throw new Error('Opus declined this request');
    const blocks = Array.isArray(data.content) ? data.content : [];
    const text = blocks.filter((block) => block.type === 'text').map((block) => block.text).join('');
    if (!schema) return text;

    const tool = blocks.find((block) => block.type === 'tool_use' && block.name === 'answer');
    if (tool?.input && typeof tool.input === 'object') return tool.input;
    const parsed = jsonIn(text);
    if (parsed && typeof parsed === 'object') return parsed;
    if (data.stop_reason === 'max_tokens') break;
  }
  throw new Error('Opus returned no answer');
}
