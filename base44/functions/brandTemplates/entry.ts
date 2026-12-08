import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { importFigma, readTemplate, templatesOf } from '../../shared/brandTemplates.ts';
import { storeFile } from '../../shared/fal.ts';

// A brand kit's ad templates.
//   action "read":  the director reads templates (the ones named, or every one
//                   not read yet) into a layout system, saved on the template
//   action "figma": exports the frames of a Figma link as templates. The
//                   user's access token is used for this request only and is
//                   never stored or logged.
const READ_AT_ONCE = 6;

export default async function (req) {
  try {
    const data = await req.json().catch(() => ({}));
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch(() => null);
    if (!user) return Response.json({ error: 'Sign in to edit brand kits.' }, { status: 401 });

    const brand = await base44.entities.Brand.get(String(data.brand_id || '')).catch(() => null);
    if (!brand || (brand.created_by_id && brand.created_by_id !== user.id)) {
      return Response.json({ error: 'Brand kit not found.' }, { status: 404 });
    }
    const client = base44.asServiceRole;
    const save = async (templates) => {
      // Templates added or removed while this ran are kept as the kit has them now.
      const latest = await base44.entities.Brand.get(brand.id).catch(() => brand);
      const byId = new Map(templates.map((template) => [template.id, template]));
      const merged = (Array.isArray(latest.templates) ? latest.templates : []).map((template) => byId.get(template.id) || template);
      const fresh = templates.filter((template) => !merged.some((item) => item.id === template.id));
      const next = [...merged, ...fresh];
      await base44.entities.Brand.update(brand.id, { templates: next });
      return next;
    };

    if (data.action === 'figma') {
      const token = String(data.token || '').trim() || Deno.env.get('FIGMA_TOKEN') || '';
      const made = await importFigma({
        url: String(data.url || ''),
        token,
        store: (url, name) => storeFile(client, url, name, 'png'),
      });
      const stamp = Date.now().toString(36);
      const templates = made.map((template, index) => ({
        ...template,
        id: `tpl_${stamp}${index}`,
        status: 'reading',
        added_at: new Date().toISOString(),
      }));
      const next = await save(templates);
      return Response.json({ templates: next, added: templates.map((template) => template.id) });
    }

    if (data.action === 'read') {
      const wanted = Array.isArray(data.template_ids) ? data.template_ids.map(String) : [];
      const all = templatesOf(brand);
      const todo = (wanted.length ? all.filter((template) => wanted.includes(template.id)) : all.filter((template) => !template.spec?.layout))
        .slice(0, READ_AT_ONCE);
      const done = await Promise.all(
        todo.map(async (template) => {
          try {
            return { ...template, spec: await readTemplate(client, template), status: 'ready' };
          } catch (error) {
            return { ...template, status: 'failed', error: String(error?.message || 'Could not read it').slice(0, 200) };
          }
        })
      );
      const next = done.length ? await save(done) : brand.templates || [];
      const left = templatesOf({ templates: next }).filter((template) => !template.spec?.layout && template.status !== 'failed').length;
      return Response.json({ templates: next, read: done.map((template) => template.id), left });
    }

    return Response.json({ error: 'Unknown action.' }, { status: 400 });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}
