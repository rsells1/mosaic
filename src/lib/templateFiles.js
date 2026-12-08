// Reads the files an advertiser drops in as ad templates — Photoshop (.psd),
// PDF and images — into pictures the director can look at, plus the text and
// layer boxes the source file records. Everything runs in the browser; the
// Photoshop and PDF readers load only when such a file is dropped.

const MAX_SIDE = 2048;
const MAX_PDF_PAGES = 8;

export const TEMPLATE_ACCEPT = '.psd,.pdf,image/png,image/jpeg,image/webp,application/pdf';

export function templateFormat(file) {
  const name = String(file?.name || '').toLowerCase();
  if (name.endsWith('.psd') || file?.type === 'image/vnd.adobe.photoshop') return 'psd';
  if (name.endsWith('.pdf') || file?.type === 'application/pdf') return 'pdf';
  if (/^image\/(png|jpe?g|webp)$/.test(file?.type || '') || /\.(png|jpe?g|webp)$/.test(name)) return 'image';
  return '';
}

const baseName = (file) => String(file?.name || 'Template').replace(/\.[^.]+$/, '').slice(0, 80) || 'Template';

const aspectOf = (w, h) => {
  const ratio = w / h;
  const known = [['9:16', 9 / 16], ['4:5', 0.8], ['1:1', 1], ['1.91:1', 1.91], ['16:9', 16 / 9], ['2:3', 2 / 3], ['3:4', 0.75]];
  const near = known.find(([, value]) => Math.abs(value - ratio) / value < 0.03);
  return near ? near[0] : `${Math.round(w)}:${Math.round(h)}`;
};

// A canvas scaled down so its longest side fits, as a PNG file.
async function pictureFile(source, w, h, name) {
  const scale = Math.min(1, MAX_SIDE / Math.max(w, h));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(w * scale));
  canvas.height = Math.max(1, Math.round(h * scale));
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise((resolve, reject) => canvas.toBlob((out) => (out ? resolve(out) : reject(new Error('Could not draw the template.'))), 'image/png'));
  return new File([blob], `${name.replace(/[^\w-]+/g, '-').slice(0, 60) || 'template'}.png`, { type: 'image/png' });
}

const hex = (color) =>
  color && Number.isFinite(color.r)
    ? `#${[color.r, color.g, color.b].map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('')}`
    : '';

// --- Photoshop ----------------------------------------------------------------------

function psdLayers(psd) {
  const W = psd.width;
  const H = psd.height;
  const text = [];
  const layers = [];
  const box = (layer) => ({
    x: (layer.left || 0) / W,
    y: (layer.top || 0) / H,
    w: ((layer.right || 0) - (layer.left || 0)) / W,
    h: ((layer.bottom || 0) - (layer.top || 0)) / H,
  });
  const walk = (children, depth) => {
    for (const layer of children || []) {
      if (layer.hidden) continue;
      if (layer.text?.text) {
        const style = layer.text.style || {};
        // Type set inside a transform is scaled by it.
        const scale = Array.isArray(layer.text.transform) ? Math.abs(layer.text.transform[3] || 1) : 1;
        if (text.length < 40) {
          text.push({
            text: String(layer.text.text).replace(/\r/g, '\n').trim().slice(0, 200),
            font: style.font?.name || '',
            size: Math.round((style.fontSize || 0) * scale),
            color: hex(style.fillColor),
            ...box(layer),
          });
        }
      } else if (layer.children) {
        if (depth < 1 && layers.length < 40) layers.push({ name: layer.name || 'Group', kind: 'group', ...box(layer) });
        walk(layer.children, depth + 1);
      } else if (layers.length < 40 && (layer.right || 0) > (layer.left || 0)) {
        layers.push({ name: layer.name || 'Layer', kind: layer.vectorMask || layer.vectorFill ? 'shape' : 'image', ...box(layer) });
      }
    }
  };
  walk(psd.children, 0);
  return { text, layers };
}

// The file's own composite when it was saved with one; else its visible
// layers drawn in order (blend modes and effects aside).
function psdPicture(psd) {
  if (psd.canvas) return psd.canvas;
  const canvas = document.createElement('canvas');
  canvas.width = psd.width;
  canvas.height = psd.height;
  const ctx = canvas.getContext('2d');
  const draw = (children) => {
    for (const layer of children || []) {
      if (layer.hidden) continue;
      if (layer.children) draw(layer.children);
      else if (layer.canvas) {
        ctx.globalAlpha = layer.opacity ?? 1;
        ctx.drawImage(layer.canvas, layer.left || 0, layer.top || 0);
      }
    }
  };
  draw(psd.children);
  return canvas;
}

async function readPsdFile(file) {
  const { readPsd } = await import('ag-psd');
  const psd = readPsd(await file.arrayBuffer(), { skipThumbnail: true });
  const picture = psdPicture(psd);
  return [
    {
      name: baseName(file),
      format: 'psd',
      width: psd.width,
      height: psd.height,
      aspect: aspectOf(psd.width, psd.height),
      layout: psdLayers(psd),
      picture: await pictureFile(picture, psd.width, psd.height, baseName(file)),
    },
  ];
}

// --- PDF ---------------------------------------------------------------------------------

async function readPdfFile(file) {
  const pdfjs = await import('pdfjs-dist');
  const worker = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  const pdf = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  const out = [];
  for (let n = 1; n <= Math.min(pdf.numPages, MAX_PDF_PAGES); n += 1) {
    const page = await pdf.getPage(n);
    const base = page.getViewport({ scale: 1 });
    const scale = Math.min(3, MAX_SIDE / Math.max(base.width, base.height));
    const viewport = page.getViewport({ scale });
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);
    await page.render({ canvas, canvasContext: canvas.getContext('2d'), viewport }).promise;
    const name = pdf.numPages > 1 ? `${baseName(file)} · page ${n}` : baseName(file);
    out.push({
      name,
      format: 'pdf',
      width: Math.round(base.width),
      height: Math.round(base.height),
      aspect: aspectOf(base.width, base.height),
      layout: {},
      picture: await pictureFile(canvas, canvas.width, canvas.height, name),
    });
  }
  return out;
}

// --- Images ------------------------------------------------------------------------------

async function readImageFile(file) {
  const bitmap = await createImageBitmap(file);
  const { width, height } = bitmap;
  const picture = width > MAX_SIDE || height > MAX_SIDE ? await pictureFile(bitmap, width, height, baseName(file)) : file;
  bitmap.close?.();
  return [{ name: baseName(file), format: 'image', width, height, aspect: aspectOf(width, height), layout: {}, picture }];
}

// Every template a file holds (a PDF can hold several pages), each with a
// picture File ready to upload.
export async function readTemplateFile(file) {
  const format = templateFormat(file);
  if (format === 'psd') return readPsdFile(file);
  if (format === 'pdf') return readPdfFile(file);
  if (format === 'image') return readImageFile(file);
  throw new Error(`${file?.name || 'That file'} is not a Photoshop file, PDF or image.`);
}
