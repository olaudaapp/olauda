import { describe, expect, it } from 'vitest';
import type { StoredFile, StoredPdf } from '@/api/files';
import {
  aspectRatio,
  downloadUrl,
  isZoomable,
  readablePdf,
  withWholePreview,
} from './taskFiles';

const pdf: StoredPdf = {
  downloadUrl: 'https://cdn/doc.pdf',
  previewUrl: 'https://cdn/pg_1/doc',
  pageUrls: ['https://cdn/pg_1/doc'],
  pagesOmitted: false,
};

const image: StoredFile = {
  kind: 'image',
  url: 'https://cdn/full/photo',
  previewUrl: 'https://cdn/tile/photo',
};

type Conversion = Extract<StoredFile, { kind: 'document' }>['conversion'];

const document = (conversion: Conversion) =>
  ({
    kind: 'document',
    format: 'docx',
    downloadUrl: 'https://cdn/raw/doc.docx',
    name: 'Blatt.docx',
    conversion,
  }) satisfies StoredFile;

describe('readablePdf', () => {
  it('reads a PDF as itself', () => {
    const file: StoredFile = { kind: 'pdf', ...pdf };
    expect(readablePdf(file)?.downloadUrl).toBe(pdf.downloadUrl);
  });

  it('reads a converted document as its PDF', () => {
    expect(readablePdf(document({ status: 'ready', pdf }))).toBe(pdf);
  });

  it('has nothing to read for images and unconverted documents', () => {
    expect(readablePdf(image)).toBeNull();
    expect(readablePdf(document({ status: 'pending' }))).toBeNull();
    expect(readablePdf(document({ status: 'failed' }))).toBeNull();
  });
});

describe('downloadUrl', () => {
  it('saves images at full size and documents as they were uploaded', () => {
    expect(downloadUrl(image)).toBe(image.url);
    expect(downloadUrl(document({ status: 'pending' }))).toBe(
      'https://cdn/raw/doc.docx',
    );
  });
});

describe('isZoomable', () => {
  it('zooms images only', () => {
    expect(isZoomable(image)).toBe(true);
    expect(isZoomable(document({ status: 'ready', pdf }))).toBe(false);
    expect(isZoomable(undefined)).toBe(false);
  });
});

describe('withWholePreview', () => {
  it('shows an image, a PDF and a converted document uncut', () => {
    expect(withWholePreview(image).previewUrl).toBe(image.url);
    const shown: StoredFile[] = [
      { kind: 'pdf', ...pdf },
      document({ status: 'ready', pdf }),
    ];
    for (const file of shown)
      expect(withWholePreview(file).previewUrl).toBe(pdf.pageUrls[0]);
  });

  it('leaves a document that is not converted as it is', () => {
    const pending = document({ status: 'pending' });
    expect(withWholePreview(pending)).toBe(pending);
  });
});

describe('aspectRatio', () => {
  it('comes from the image or the first page', () => {
    expect(aspectRatio({ ...image, width: 1200, height: 900 })).toBeCloseTo(
      4 / 3,
    );
    const sized = { ...pdf, width: 600, height: 800 };
    expect(aspectRatio(document({ status: 'ready', pdf: sized }))).toBe(0.75);
  });

  it('is unknown without a recorded size', () => {
    expect(aspectRatio(image)).toBeNull();
    expect(aspectRatio(document({ status: 'pending' }))).toBeNull();
  });
});
