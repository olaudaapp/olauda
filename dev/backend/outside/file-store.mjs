/* Uploaded and seeded files on disk, as Cloudinary would keep them. */
import {
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import path from 'node:path';

const IMAGE_TYPES = [
  [Buffer.from([0xff, 0xd8, 0xff]), 'image/jpeg'],
  [Buffer.from([0x89, 0x50, 0x4e, 0x47]), 'image/png'],
  [Buffer.from('GIF8'), 'image/gif'],
  [Buffer.from('%PDF-'), 'application/pdf'],
  [Buffer.from('<svg'), 'image/svg+xml'],
];

export function contentTypeOf(bytes) {
  if (bytes.subarray(0, 4).equals(Buffer.from('RIFF'))) return 'image/webp';
  const known = IMAGE_TYPES.find(([magic]) =>
    bytes.subarray(0, magic.length).equals(magic),
  );
  return known?.[1] ?? 'application/octet-stream';
}

export class FileStore {
  #root;

  constructor(stateDir) {
    this.#root = path.join(stateDir, 'files');
  }

  #path(publicId) {
    // Public IDs come from the servers alone, yet none may leave the folder.
    const file = path.resolve(this.#root, publicId);
    if (!file.startsWith(this.#root + path.sep)) {
      throw new Error(`Bad public ID: ${publicId}`);
    }
    return file;
  }

  /** `pages` are drawings of a PDF's pages, which nothing here can render. */
  put(publicId, bytes, { pages } = {}) {
    const file = this.#path(publicId);
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, bytes);
    if (pages) writeFileSync(`${file}.pages`, JSON.stringify(pages));
  }

  get(publicId) {
    const file = this.#path(publicId);
    if (!existsSync(file)) return null;
    const pages = `${file}.pages`;
    return {
      bytes: readFileSync(file),
      pages: existsSync(pages) ? JSON.parse(readFileSync(pages, 'utf8')) : null,
    };
  }

  delete(publicId) {
    const file = this.#path(publicId);
    const existed = existsSync(file);
    rmSync(file, { force: true });
    rmSync(`${file}.pages`, { force: true });
    return existed;
  }

  clear() {
    rmSync(this.#root, { recursive: true, force: true });
  }
}
