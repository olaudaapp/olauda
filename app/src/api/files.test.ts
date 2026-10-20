import { describe, expect, it } from 'vitest';
import { previewUrl, viewablePdfUrl, type StoredFile } from './files';

const file = (overrides: Partial<StoredFile>): StoredFile => ({
  publicId: 'tasks/abc',
  resourceType: 'image',
  format: 'jpg',
  ...overrides,
});

const document = (overrides: Partial<StoredFile> = {}) =>
  file({
    publicId: 'tasks/doc.docx',
    resourceType: 'raw',
    format: 'docx',
    ...overrides,
  });

describe('viewablePdfUrl', () => {
  it('shows a PDF itself', () => {
    expect(viewablePdfUrl(file({ format: 'pdf' }))).toMatch(
      /\/image\/upload\/tasks\/abc\.pdf$/,
    );
  });

  it('shows an office document as the PDF it was converted to', () => {
    expect(viewablePdfUrl(document({ pdfPublicId: 'tasks/pdf' }))).toMatch(
      /\/image\/upload\/tasks\/pdf\.pdf$/,
    );
  });

  it('has nothing to show for images and unconverted documents', () => {
    expect(viewablePdfUrl(file({}))).toBeNull();
    expect(viewablePdfUrl(document())).toBeNull();
  });
});

describe('previewUrl', () => {
  it('cuts a document preview from the first page of its PDF', () => {
    const url = previewUrl(
      document({ pdfPublicId: 'tasks/pdf', thumbnailPublicId: 'tasks/thumb' }),
    );
    expect(url).toMatch(/,pg_1\/tasks\/pdf$/);
  });

  it('falls back to the preview a document carries', () => {
    const url = previewUrl(document({ thumbnailPublicId: 'tasks/thumb' }));
    expect(url).toMatch(/c_fill\/tasks\/thumb$/);
  });

  it('has no preview for a document with neither', () => {
    expect(previewUrl(document())).toBeNull();
  });
});
