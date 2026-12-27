/*
 * Cloudinary: stores what the API uploads and delivers it. Signatures are
 * checked as the real one does. Pictures are delivered as they are, without
 * resizing; a PDF's pages are drawn, not rendered.
 */
import { createHash } from 'node:crypto';
import { contentTypeOf } from './file-store.mjs';
import { readForm, sendJson } from './http.mjs';

export const modes = {
  works: 'Works',
  slow: 'Slow',
  refuses: 'Refuses uploads',
  down: 'Unreachable',
};

const SECRET = 'local';
const A4 = { width: 595, height: 842 };

export function imageSize(bytes) {
  switch (contentTypeOf(bytes)) {
    case 'image/png':
      return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
    case 'image/webp':
      return webpSize(bytes);
    case 'image/jpeg':
      return jpegSize(bytes);
    default:
      return {};
  }
}

function webpSize(bytes) {
  switch (bytes.toString('latin1', 12, 16)) {
    case 'VP8X':
      return {
        width: bytes.readUIntLE(24, 3) + 1,
        height: bytes.readUIntLE(27, 3) + 1,
      };
    case 'VP8L': {
      const bits = bytes.readUInt32LE(21);
      return {
        width: (bits & 0x3fff) + 1,
        height: ((bits >>> 14) & 0x3fff) + 1,
      };
    }
    default:
      return {
        width: bytes.readUInt16LE(26) & 0x3fff,
        height: bytes.readUInt16LE(28) & 0x3fff,
      };
  }
}

function jpegSize(bytes) {
  for (let at = 2; at + 9 < bytes.length;) {
    const marker = bytes[at + 1];
    const isFrame =
      marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker);
    if (isFrame) {
      return {
        height: bytes.readUInt16BE(at + 5),
        width: bytes.readUInt16BE(at + 7),
      };
    }
    at += 2 + bytes.readUInt16BE(at + 2);
  }
  return {};
}

function pdfPageCount(bytes) {
  const pages = bytes.toString('latin1').match(/\/Type\s*\/Page(?![a-zA-Z])/g);
  // Newer PDFs keep their pages in compressed objects.
  return pages?.length ?? 1;
}

function measure(bytes) {
  return contentTypeOf(bytes) === 'application/pdf'
    ? { ...A4, pages: pdfPageCount(bytes) }
    : imageSize(bytes);
}

function signed(form) {
  const params = [...form.entries()]
    .filter(([name]) => !['api_key', 'signature', 'file'].includes(name))
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([name, value]) => `${name}=${value.replaceAll('&', '%26')}`)
    .join('&');
  const expected = createHash('sha256')
    .update(params + SECRET)
    .digest('hex');
  return form.get('signature') === expected;
}

export function deliverySignature(signedPath) {
  return createHash('sha1')
    .update(signedPath + SECRET)
    .digest('base64url')
    .slice(0, 8);
}

function drawnPage(number) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 595 842"><rect width="595" height="842" fill="#fff"/><text x="297" y="400" text-anchor="middle" font-family="sans-serif" font-size="26" fill="#333">Page ${number}</text><text x="297" y="436" text-anchor="middle" font-family="sans-serif" font-size="15" fill="#777">The local stack does not render uploaded PDFs</text></svg>`;
}

async function api(request, response, route, store) {
  const [, method] = /^\/v1_1\/local\/(?:image|raw)\/(\w+)$/.exec(route) ?? [];
  const form = await readForm(request);
  const refuse = (status, message) =>
    sendJson(response, status, { error: { message } });
  if (!signed(form)) return refuse(401, 'Invalid Signature');

  const publicId = form.get('public_id');
  if (method === 'upload') {
    const bytes = Buffer.from(await form.get('file').arrayBuffer());
    store.put(publicId, bytes);
    return sendJson(response, 200, { public_id: publicId, ...measure(bytes) });
  }
  if (method === 'destroy') {
    const result = store.delete(publicId) ? 'ok' : 'not found';
    return sendJson(response, 200, { result });
  }
  return refuse(404, 'Unknown method');
}

function deliver(response, route, store) {
  const [, type, signature, signedPath] =
    /^\/local\/(image|raw)\/upload\/s--(.{8})--\/(.+)$/.exec(route) ?? [];
  const send = (status, body, contentType) =>
    response
      .writeHead(status, {
        'content-type': contentType,
        // The app fetches files from its own origin to save them.
        'access-control-allow-origin': '*',
        'cache-control': 'private, max-age=60',
      })
      .end(body);

  if (!signedPath || deliverySignature(signedPath) !== signature) {
    return send(401, 'Invalid signature', 'text/plain');
  }
  const [, transformation, source] = /^(?:((?:[a-z]+_[^/,]+,?)+)\/)?(.+)$/.exec(
    signedPath,
  );
  const publicId =
    type === 'image' && !transformation ? source.replace(/\.\w+$/, '') : source;
  const file = store.get(publicId);
  if (!file) return send(404, 'Not found', 'text/plain');

  const contentType = contentTypeOf(file.bytes);
  if (transformation && contentType === 'application/pdf') {
    const page = Number(/pg_(\d+)/.exec(transformation)?.[1] ?? 1);
    const drawing = file.pages?.[page - 1] ?? drawnPage(page);
    return send(200, drawing, 'image/svg+xml');
  }
  return send(200, file.bytes, contentType);
}

export function handle({ request, response, path: route, mode, store }) {
  if (route.startsWith('/files/')) {
    return deliver(response, route.slice('/files'.length), store);
  }
  if (mode === 'refuses') {
    return sendJson(response, 400, {
      error: { message: 'Invalid image file' },
    });
  }
  return api(request, response, route.slice('/api'.length), store);
}
