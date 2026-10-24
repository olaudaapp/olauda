import { describe, expect, it } from 'vitest';
import { rankedBrowsers } from './clientStats';

describe('rankedBrowsers', () => {
  it('puts the most used first and other browsers last', () => {
    expect(
      rankedBrowsers([
        { browser: 'other', opens: 90 },
        { browser: 'chrome', opens: 40 },
        { browser: 'safari', opens: 60 },
        { browser: 'firefox', opens: 5 },
      ]).map(({ browser }) => browser),
    ).toEqual(['safari', 'chrome', 'firefox', 'other']);
  });

  it('leaves out browsers nobody used', () => {
    expect(
      rankedBrowsers([
        { browser: 'chrome', opens: 3 },
        { browser: 'opera', opens: 0 },
      ]),
    ).toEqual([{ browser: 'chrome', opens: 3 }]);
  });
});
