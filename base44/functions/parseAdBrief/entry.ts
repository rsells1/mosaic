import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { BRIEF_SCHEMA, briefPrompt, direct, normaliseBrief, parseResult } from '../../shared/studioDirector.ts';

// Reads an uploaded brief (PDF, image, doc) or pasted text back into fields, so
// the composer fills itself in the moment a brief is dropped on it.
export default async function (req) {
  try {
    const data = await req.json().catch(() => ({}));
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch(() => null);
    if (!user) return Response.json({ error: 'Sign in to read a brief.' }, { status: 401 });

    const text = String(data.text || '').slice(0, 20000);
    const files = (Array.isArray(data.file_urls) ? data.file_urls : [])
      .map((url) => String(url || ''))
      .filter((url) => /^https?:\/\//.test(url))
      .slice(0, 5);

    if (!text.trim() && files.length === 0) {
      return Response.json({ error: 'Upload a brief or paste one in.' }, { status: 400 });
    }

    const client = base44.asServiceRole;
    let raw = {};
    try {
      raw = (await direct(client, { prompt: briefPrompt(text), schema: BRIEF_SCHEMA, fileUrls: files })).out;
    } catch (error) {
      raw = {};
    }

    // A document type the language model cannot open (a .docx, say) is read
    // by the file extractor instead.
    if (!raw?.audience && !raw?.key_messages?.length && files.length) {
      for (const url of files) {
        try {
          const extracted = await client.integrations.Core.ExtractDataFromUploadedFile({
            file_url: url,
            json_schema: BRIEF_SCHEMA,
          });
          const output = parseResult(extracted?.output || extracted);
          if (output && (output.audience || output.key_messages?.length)) {
            raw = output;
            break;
          }
        } catch (error) {
          // Try the next file.
        }
      }
    }

    const brief = normaliseBrief(raw);
    if (!brief.audience && brief.key_messages.length === 0 && !brief.product) {
      return Response.json(
        { error: 'That brief could not be read. Paste the text in, or upload a PDF.' },
        { status: 422 }
      );
    }
    return Response.json({ brief });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}
