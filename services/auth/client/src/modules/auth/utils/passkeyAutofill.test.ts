import { describe, expect, it } from 'vitest';
import { isEmbeddedChromium } from './passkeyAutofill';

const brands = (...names: string[]) => names.map((brand) => ({ brand }));

describe('isEmbeddedChromium', () => {
  it('recognises Chromium that names no browser', () => {
    expect(isEmbeddedChromium(brands('Not:A-Brand', 'Chromium'))).toBe(true);
    expect(isEmbeddedChromium(brands('Chromium', 'Not)A;Brand'))).toBe(true);
  });

  it.each(['Google Chrome', 'Microsoft Edge', 'Brave', 'Opera'])(
    'leaves %s alone',
    (browser) => {
      expect(
        isEmbeddedChromium(brands('Not:A-Brand', 'Chromium', browser)),
      ).toBe(false);
    },
  );

  it('leaves browsers without client hints alone', () => {
    expect(isEmbeddedChromium(undefined)).toBe(false);
    expect(isEmbeddedChromium([])).toBe(false);
  });
});
