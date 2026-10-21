import { describe, expect, it } from 'vitest';
import { isAcceptedFile } from './acceptedFiles';

const file = (name: string, type = '') => new File([], name, { type });

describe('isAcceptedFile', () => {
  it('takes images, PDFs and office documents', () => {
    expect(isAcceptedFile(file('a.jpg', 'image/jpeg'))).toBe(true);
    expect(isAcceptedFile(file('a.pdf', 'application/pdf'))).toBe(true);
    expect(isAcceptedFile(file('Blatt.DOCX'))).toBe(true);
  });

  it('leaves out everything else', () => {
    expect(isAcceptedFile(file('a.zip', 'application/zip'))).toBe(false);
    expect(isAcceptedFile(file('a.docm'))).toBe(false);
  });
});
